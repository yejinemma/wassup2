import { SIZES, PALETTES, LAYOUTS, render, VIDEO_SECONDS, STATIC_T } from './templates.js';

const $ = (id) => document.getElementById(id);

const HOOKS = [
  '지금 가장 핫한 아이템',
  '오늘만 이 가격!',
  'MD가 강력 추천해요',
  '품절 전에 서두르세요',
  '이 가격 실화인가요?',
  '후기로 증명된 베스트',
  '한정 수량 특가',
  '선물하기 딱 좋은 아이템',
  '매일 손이 가는 데일리템',
  '요즘 다들 이거 써요',
  '재구매율 1위의 비결',
  '한 번 쓰면 계속 찾게 돼요',
];
const CTAS = ['지금 구매하기', '자세히 보기', '할인 받기', '바로 만나보기', '특가 확인하기', '장바구니 담기'];

const state = {
  product: { title: '', brand: '', price: null, originalPrice: null, description: '' },
  img: null,
  copy: { headline: '나만의 광고를 만들어 보세요', sub: '상품 URL을 넣으면 자동으로 채워져요', cta: '지금 구매하기' },
  size: 'square',
  layout: 'clean',
  palette: 'coral',
  playing: false,
};

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// 쇼핑몰 제목에서 [무료배송], (1+1), " - 스토어명" 같은 꼬리표를 걷어내기
function shortTitle(title) {
  let t = (title || '')
    .replace(/\[[^\]]*\]|【[^】]*】|\([^)]*\)/g, ' ')
    .split(/\s[|:\-–—]\s/)[0]
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length > 30) {
    const cut = t.slice(0, 30);
    t = cut.slice(0, cut.lastIndexOf(' ') > 12 ? cut.lastIndexOf(' ') : 30);
  }
  return t;
}

function generateCopy() {
  const p = state.product;
  const name = shortTitle(p.title);
  const hasDiscount = p.originalPrice && p.price && p.originalPrice > p.price;
  const pct = hasDiscount ? Math.round((1 - p.price / p.originalPrice) * 100) : 0;
  const hook = pct && Math.random() < 0.5 ? `지금 ${pct}% 할인 중!` : pick(HOOKS);
  // 절반은 상품명을 크게, 절반은 후킹 문구를 크게
  if (name && Math.random() < 0.6) {
    state.copy = { headline: name, sub: hook, cta: pick(CTAS) };
  } else {
    state.copy = { headline: hook, sub: name || p.description.slice(0, 40), cta: pick(CTAS) };
  }
  syncCopyInputs();
}

function syncCopyInputs() {
  $('fHeadline').value = state.copy.headline;
  $('fSub').value = state.copy.sub;
  $('fCta').value = state.copy.cta;
}

function syncProductInputs() {
  const p = state.product;
  $('fTitle').value = p.title || '';
  $('fPrice').value = p.price ?? '';
  $('fOriginal').value = p.originalPrice ?? '';
  $('fBrand').value = p.brand || '';
}

function sceneData() {
  return {
    img: state.img,
    brand: state.product.brand,
    headline: state.copy.headline,
    sub: state.copy.sub,
    price: state.product.price,
    originalPrice: state.product.originalPrice,
    cta: state.copy.cta,
  };
}

const currentSize = () => SIZES.find((s) => s.id === state.size);

// ---------- 그리기 ----------
const preview = $('preview');

function drawPreview(T = STATIC_T, animated = false) {
  const { w, h } = currentSize();
  if (preview.width !== w || preview.height !== h) {
    preview.width = w;
    preview.height = h;
  }
  const ctx = preview.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  render(ctx, w, h, sceneData(), state.layout, state.palette, T, animated);
}

function drawThumbs() {
  const { w, h } = currentSize();
  const data = sceneData();
  document.querySelectorAll('#layoutGrid canvas').forEach((c) => {
    const tw = 240;
    const th = Math.round((tw * h) / w);
    c.width = tw;
    c.height = th;
    const ctx = c.getContext('2d');
    ctx.setTransform(tw / w, 0, 0, th / h, 0, 0);
    render(ctx, w, h, data, c.dataset.layout, state.palette);
  });
}

let thumbTimer;
function refresh({ thumbs = true } = {}) {
  if (!state.playing) drawPreview();
  if (thumbs) {
    clearTimeout(thumbTimer);
    thumbTimer = setTimeout(drawThumbs, 120);
  }
}

// ---------- UI 구성 ----------
function buildUI() {
  const tabs = $('sizeTabs');
  SIZES.forEach((s) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.role = 'tab';
    b.textContent = s.name;
    b.dataset.size = s.id;
    b.onclick = () => {
      state.size = s.id;
      updatePressed();
      refresh();
    };
    tabs.append(b);
  });

  const grid = $('layoutGrid');
  LAYOUTS.forEach((l) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.layout = l.id;
    const c = document.createElement('canvas');
    c.dataset.layout = l.id;
    b.append(c, l.name);
    b.onclick = () => {
      state.layout = l.id;
      updatePressed();
      refresh({ thumbs: false });
    };
    grid.append(b);
  });

  const pg = $('paletteGrid');
  PALETTES.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = p.name;
    b.setAttribute('aria-label', p.name);
    b.dataset.palette = p.id;
    b.innerHTML = `<span style="background:${p.bg}"></span><span style="background:${p.accent}"></span>`;
    b.onclick = () => {
      state.palette = p.id;
      updatePressed();
      refresh();
    };
    pg.append(b);
  });

  $('comboCount').textContent = `${LAYOUTS.length * PALETTES.length * SIZES.length}가지 조합`;
  updatePressed();
}

function updatePressed() {
  document.querySelectorAll('#sizeTabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.size === state.size));
  document.querySelectorAll('#layoutGrid button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.layout === state.layout));
  document.querySelectorAll('#paletteGrid button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.palette === state.palette));
}

function setStatus(msg, error = false) {
  const el = $('status');
  el.textContent = msg;
  el.classList.toggle('error', error);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지를 불러오지 못했습니다.'));
    img.src = src;
  });
}

// ---------- 상품 URL 불러오기 ----------
$('urlForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = $('urlInput').value.trim();
  const btn = $('fetchBtn');
  btn.disabled = true;
  setStatus('상품 페이지를 분석하는 중…');
  try {
    const res = await fetch(`/api/scrape?url=${encodeURIComponent(url)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '분석에 실패했습니다.');
    state.product = { ...state.product, ...data, description: data.description || '' };
    syncProductInputs();
    generateCopy();
    state.img = null;
    if (data.image) {
      try {
        state.img = await loadImage(`/api/image?url=${encodeURIComponent(data.image)}`);
      } catch {
        setStatus('상품 정보는 가져왔지만 이미지는 못 가져왔어요. 왼쪽에서 이미지를 직접 올려 주세요.', true);
        refresh();
        return;
      }
    }
    const missing = [!data.title && '상품명', !data.price && '가격', !data.image && '이미지'].filter(Boolean);
    setStatus(
      missing.length
        ? `불러왔어요. ${missing.join(', ')}은(는) 찾지 못해서 직접 입력해 주세요.`
        : '완성! 오른쪽에서 템플릿과 색상을 골라 보세요.',
      missing.length > 0,
    );
    refresh();
  } catch (err) {
    setStatus(`${err.message} 상품 정보를 왼쪽에 직접 입력해도 만들 수 있어요.`, true);
  } finally {
    btn.disabled = false;
  }
});

// ---------- 입력값 반영 ----------
const num = (v) => (v === '' ? null : Number(v));
const bind = (id, fn) => $(id).addEventListener('input', (e) => {
  fn(e.target.value);
  refresh();
});
bind('fTitle', (v) => (state.product.title = v));
bind('fPrice', (v) => (state.product.price = num(v)));
bind('fOriginal', (v) => (state.product.originalPrice = num(v)));
bind('fBrand', (v) => (state.product.brand = v));
bind('fHeadline', (v) => (state.copy.headline = v));
bind('fSub', (v) => (state.copy.sub = v));
bind('fCta', (v) => (state.copy.cta = v));

$('fImage').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  state.img = await loadImage(URL.createObjectURL(file));
  refresh();
});

$('rerollBtn').onclick = () => {
  generateCopy();
  refresh();
};

$('randomBtn').onclick = () => {
  state.layout = pick(LAYOUTS).id;
  state.palette = pick(PALETTES).id;
  updatePressed();
  refresh();
};

// ---------- 내보내기 ----------
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function renderToBlob(size) {
  const c = document.createElement('canvas');
  c.width = size.w;
  c.height = size.h;
  render(c.getContext('2d'), size.w, size.h, sceneData(), state.layout, state.palette);
  return new Promise((r) => c.toBlob(r, 'image/png'));
}

$('pngBtn').onclick = async () => {
  const s = currentSize();
  download(await renderToBlob(s), `snapad-${state.layout}-${s.id}.png`);
};

$('allPngBtn').onclick = async () => {
  for (const s of SIZES) {
    download(await renderToBlob(s), `snapad-${state.layout}-${s.id}.png`);
    await new Promise((r) => setTimeout(r, 300));
  }
};

$('playBtn').onclick = () => {
  if (state.playing) return;
  state.playing = true;
  const start = performance.now();
  const tick = (now) => {
    const T = (now - start) / 1000;
    drawPreview(Math.min(T, VIDEO_SECONDS), true);
    if (T < VIDEO_SECONDS) requestAnimationFrame(tick);
    else {
      state.playing = false;
      drawPreview();
    }
  };
  requestAnimationFrame(tick);
};

function pickMime() {
  const types = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  return types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
}

$('videoBtn').onclick = async () => {
  const mime = pickMime();
  const vs = $('videoStatus');
  if (!mime) {
    vs.textContent = '이 브라우저는 영상 녹화를 지원하지 않아요. 최신 크롬이나 엣지를 사용해 주세요.';
    return;
  }
  const btn = $('videoBtn');
  btn.disabled = true;
  const s = currentSize();
  const c = document.createElement('canvas');
  c.width = s.w;
  c.height = s.h;
  const ctx = c.getContext('2d');
  const data = sceneData();
  render(ctx, s.w, s.h, data, state.layout, state.palette, 0, true);

  const stream = c.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => (rec.onstop = r));
  rec.start(250);

  state.playing = true;
  const start = performance.now();
  await new Promise((resolve) => {
    const tick = (now) => {
      const T = (now - start) / 1000;
      render(ctx, s.w, s.h, data, state.layout, state.palette, Math.min(T, VIDEO_SECONDS), true);
      drawPreview(Math.min(T, VIDEO_SECONDS), true);
      vs.textContent = `영상 녹화 중… ${Math.min(100, Math.round((T / VIDEO_SECONDS) * 100))}% (이 탭을 띄워 둔 채로 기다려 주세요)`;
      if (T < VIDEO_SECONDS + 0.2) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
  rec.stop();
  await done;
  state.playing = false;
  drawPreview();
  const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
  download(new Blob(chunks, { type: mime.split(';')[0] }), `snapad-${state.layout}-${s.id}.${ext}`);
  vs.textContent = `영상을 저장했어요 (${ext.toUpperCase()}).`;
  btn.disabled = false;
};

// ---------- 시작 ----------
buildUI();
syncCopyInputs();
refresh();
// 웹폰트가 늦게 도착하면 다시 그리기
document.fonts?.ready.then(() => refresh());
document.fonts?.load('800 40px Pretendard').then(() => refresh()).catch(() => {});
