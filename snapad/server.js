// SnapAd 서버: 정적 파일 제공 + 상품 페이지 분석(/api/scrape) + 이미지 프록시(/api/image)
// 외부 패키지 없이 Node.js 18 이상에서 실행됩니다.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { parseProduct } from './lib/parse.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 3000;
// 로컬 테스트용: 1이면 사설 IP(localhost 등) 주소도 허용
const ALLOW_PRIVATE = process.env.ALLOW_PRIVATE === '1';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 10 || a === 127 || a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
}

// 내부망 주소로의 요청(SSRF)을 막는 검사
async function assertPublicUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    throw new HttpError(400, '올바른 URL이 아닙니다.');
  }
  if (!['http:', 'https:'].includes(u.protocol)) throw new HttpError(400, 'http(s) 주소만 사용할 수 있습니다.');
  if (ALLOW_PRIVATE) return u;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new HttpError(400, '주소를 찾을 수 없습니다.');
  if (addrs.some((a) => isPrivateIp(a.address))) throw new HttpError(400, '내부망 주소는 사용할 수 없습니다.');
  return u;
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// 리다이렉트를 직접 따라가며 단계마다 주소를 검사
async function safeFetch(raw, accept) {
  let url = raw;
  for (let i = 0; i < 5; i++) {
    const u = await assertPublicUrl(url);
    const res = await fetch(u, {
      redirect: 'manual',
      headers: { 'user-agent': UA, accept, 'accept-language': 'ko-KR,ko;q=0.9,en;q=0.8' },
      signal: AbortSignal.timeout(10000),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      url = new URL(res.headers.get('location'), u).toString();
      continue;
    }
    return { res, finalUrl: u.toString() };
  }
  throw new HttpError(502, '리다이렉트가 너무 많습니다.');
}

async function readLimited(res, limit) {
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      reader.cancel();
      throw new HttpError(413, '파일이 너무 큽니다.');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

function decodeHtml(buf, contentType) {
  let charset = /charset=([\w-]+)/i.exec(contentType || '')?.[1];
  if (!charset) {
    const head = buf.subarray(0, 4096).toString('latin1');
    charset = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  }
  try {
    return new TextDecoder(charset || 'utf-8').decode(buf);
  } catch {
    return new TextDecoder('utf-8').decode(buf);
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function handleScrape(req, res, params) {
  const target = params.get('url');
  if (!target) throw new HttpError(400, 'url 파라미터가 필요합니다.');
  const { res: r, finalUrl } = await safeFetch(target, 'text/html,application/xhtml+xml');
  if (!r.ok) throw new HttpError(502, `상품 페이지를 불러오지 못했습니다. (HTTP ${r.status})`);
  const html = decodeHtml(await readLimited(r, 5 * 1024 * 1024), r.headers.get('content-type'));
  sendJson(res, 200, parseProduct(html, finalUrl));
}

async function handleImage(req, res, params) {
  const target = params.get('url');
  if (!target) throw new HttpError(400, 'url 파라미터가 필요합니다.');
  const { res: r } = await safeFetch(target, 'image/*');
  const type = r.headers.get('content-type') || '';
  if (!r.ok || !type.startsWith('image/')) throw new HttpError(502, '이미지를 불러오지 못했습니다.');
  const buf = await readLimited(r, 15 * 1024 * 1024);
  res.writeHead(200, { 'content-type': type, 'cache-control': 'public, max-age=3600' });
  res.end(buf);
}

async function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const file = path.join(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) throw new HttpError(403, 'Forbidden');
  try {
    const data = await fs.readFile(file);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    throw new HttpError(404, 'Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost');
  try {
    if (pathname === '/api/scrape') return await handleScrape(req, res, searchParams);
    if (pathname === '/api/image') return await handleImage(req, res, searchParams);
    if (req.method !== 'GET') throw new HttpError(405, 'Method not allowed');
    return await serveStatic(req, res, pathname);
  } catch (err) {
    const status = err.status || 502;
    const message = err.status ? err.message : `요청에 실패했습니다: ${err.message}`;
    if (!res.headersSent) sendJson(res, status, { error: message });
    else res.end();
  }
});

server.listen(PORT, () => {
  console.log(`SnapAd 실행 중: http://localhost:${PORT}`);
});
