// 광고 템플릿 엔진: 레이아웃 × 팔레트 × 사이즈 조합을 캔버스에 그립니다.
// T(초)를 바꿔 가며 그리면 애니메이션 영상 프레임이 되고, T를 크게 주면 정지 배너가 됩니다.

export const FONT = '"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
export const VIDEO_SECONDS = 6;
export const STATIC_T = 99;

export const SIZES = [
  { id: 'square', name: '피드 1:1', w: 1080, h: 1080 },
  { id: 'portrait', name: '피드 4:5', w: 1080, h: 1350 },
  { id: 'story', name: '스토리·릴스 9:16', w: 1080, h: 1920 },
  { id: 'banner', name: '배너 1200×628', w: 1200, h: 628 },
];

export const PALETTES = [
  { id: 'coral', name: '크림 코랄', bg: '#FFF6EE', bg2: '#FFE3D3', fg: '#2B1B17', accent: '#FF5A36', accentFg: '#FFFFFF' },
  { id: 'mint', name: '민트', bg: '#EFFAF6', bg2: '#CDEFE3', fg: '#10302A', accent: '#0CA678', accentFg: '#FFFFFF' },
  { id: 'lavender', name: '라벤더', bg: '#F4F1FF', bg2: '#E0D9FF', fg: '#221A44', accent: '#6C4CF5', accentFg: '#FFFFFF' },
  { id: 'gold', name: '블랙 골드', bg: '#141414', bg2: '#262626', fg: '#F6F1E7', accent: '#D4A84B', accentFg: '#141414' },
  { id: 'navy', name: '네이비', bg: '#0F1E3D', bg2: '#1B2F5C', fg: '#FFFFFF', accent: '#FFD43B', accentFg: '#0F1E3D' },
  { id: 'cherry', name: '체리', bg: '#FFF0F3', bg2: '#FFD1DC', fg: '#3A0D1A', accent: '#E5195E', accentFg: '#FFFFFF' },
  { id: 'lemon', name: '레몬', bg: '#FFFBE6', bg2: '#FFF0A8', fg: '#2D2A10', accent: '#E67700', accentFg: '#FFFFFF' },
  { id: 'sky', name: '스카이', bg: '#EEF6FF', bg2: '#CFE5FF', fg: '#0B2540', accent: '#1C7ED6', accentFg: '#FFFFFF' },
  { id: 'olive', name: '올리브', bg: '#F3F2EA', bg2: '#DEDCC8', fg: '#2A2A1E', accent: '#5C6B2E', accentFg: '#FFFFFF' },
  { id: 'neonpink', name: '핫핑크 다크', bg: '#1A0B14', bg2: '#2E1424', fg: '#FFFFFF', accent: '#FF3EA5', accentFg: '#FFFFFF' },
  { id: 'mono', name: '모노', bg: '#FFFFFF', bg2: '#EDEDED', fg: '#111111', accent: '#111111', accentFg: '#FFFFFF' },
  { id: 'terracotta', name: '테라코타', bg: '#F7EDE4', bg2: '#EBD3C1', fg: '#3B2418', accent: '#C0582F', accentFg: '#FFFFFF' },
];

// ---------- 공통 도우미 ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const appear = (T, start, dur = 0.6) => easeOut(clamp((T - start) / dur));
const font = (px, weight = 700) => `${weight} ${Math.round(px)}px ${FONT}`;

export function formatPrice(n) {
  return n ? `${Math.round(n).toLocaleString('ko-KR')}원` : '';
}

function orient(w, h) {
  if (w > h * 1.3) return 'wide';
  if (h > w * 1.3) return 'tall';
  return 'square';
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// 진입 애니메이션: 투명도 + 위로 떠오르기
function enter(ctx, p, dy, fn) {
  if (p <= 0) return;
  ctx.save();
  ctx.globalAlpha *= p;
  ctx.translate(0, (1 - p) * dy);
  fn();
  ctx.restore();
}

// 한글은 글자 단위로, 공백이 있으면 단어 단위로 줄바꿈
function wrap(ctx, text, maxW, maxLines) {
  const lines = [];
  let line = '';
  let lastSpace = -1;
  const chars = Array.from(text || '');
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const test = line + c;
    if (ctx.measureText(test).width > maxW && line) {
      if (c !== ' ' && lastSpace > 0) {
        lines.push(line.slice(0, lastSpace));
        line = line.slice(lastSpace + 1) + c;
      } else {
        lines.push(line);
        line = c === ' ' ? '' : c;
      }
      lastSpace = -1;
    } else {
      line = test;
    }
    if (c === ' ') lastSpace = line.length - 1;
  }
  if (line.trim()) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
    kept[maxLines - 1] = last.trimEnd() + '…';
    return { lines: kept, overflow: true };
  }
  return { lines: lines.map((l) => l.trim()), overflow: false };
}

// 글자 크기를 줄여 가며 maxLines 안에 맞추기
function fitWrap(ctx, text, maxW, maxLines, size, minSize, weight) {
  for (let s = size; s >= minSize; s -= 2) {
    ctx.font = font(s, weight);
    const r = wrap(ctx, text, maxW, maxLines);
    if (!r.overflow) return { ...r, size: s };
  }
  ctx.font = font(minSize, weight);
  return { ...wrap(ctx, text, maxW, maxLines), size: minSize };
}

function drawImage(ctx, img, x, y, w, h, { radius = 0, zoom = 1, mode = 'cover', pal } = {}) {
  ctx.save();
  roundRect(ctx, x, y, w, h, radius);
  ctx.clip();
  if (!img) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, pal?.bg2 || '#ddd');
    g.addColorStop(1, pal?.accent || '#999');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.font = font(Math.min(w, h) * 0.08, 700);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('상품 이미지', x + w / 2, y + h / 2);
    ctx.restore();
    return;
  }
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = (mode === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih)) * zoom;
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

// 브랜드 → 헤드라인 → 서브문구 → 가격 → 버튼 순서의 텍스트 블록.
// draw=false로 부르면 높이만 계산합니다.
function textBlock(ctx, d, x, y, w, o, draw = true) {
  const u = o.u * (o.scale || 1);
  const align = o.align || 'left';
  const ax = align === 'center' ? x + w / 2 : x;
  const T = o.T;
  const delay = o.delay || 0.3;
  let cy = y;

  ctx.textAlign = align;
  ctx.textBaseline = 'top';

  const step = (p, fn) => (draw ? enter(ctx, p, 30 * u, fn) : null);

  if (d.brand && o.showBrand !== false) {
    ctx.font = font(26 * u, 700);
    const bh = 26 * u;
    const by = cy;
    step(appear(T, delay), () => {
      ctx.fillStyle = o.muted || o.fg;
      ctx.globalAlpha *= 0.7;
      ctx.fillText(d.brand.toUpperCase(), ax, by);
    });
    cy += bh + 18 * u;
  }

  if (d.headline) {
    const r = fitWrap(ctx, d.headline, w, o.headLines || 2, (o.headSize || 74) * u, 40 * u, 800);
    const lh = r.size * 1.22;
    const hy = cy;
    step(appear(T, delay + 0.15), () => {
      ctx.font = font(r.size, 800);
      ctx.fillStyle = o.fg;
      if (o.glow) {
        ctx.shadowColor = o.glow;
        ctx.shadowBlur = 30 * u;
      }
      r.lines.forEach((l, i) => ctx.fillText(l, ax, hy + i * lh));
    });
    cy += r.lines.length * lh + 14 * u;
  }

  if (d.sub) {
    ctx.font = font(34 * u, 500);
    const r = wrap(ctx, d.sub, w, 2);
    const lh = 34 * u * 1.4;
    const sy = cy;
    step(appear(T, delay + 0.3), () => {
      ctx.font = font(34 * u, 500);
      ctx.fillStyle = o.fg;
      ctx.globalAlpha *= 0.78;
      r.lines.forEach((l, i) => ctx.fillText(l, ax, sy + i * lh));
    });
    cy += r.lines.length * lh + 22 * u;
  }

  if (d.price) {
    const py = cy;
    const priceText = formatPrice(d.price);
    const hasOrig = d.originalPrice && d.originalPrice > d.price;
    const pct = hasOrig ? Math.round((1 - d.price / d.originalPrice) * 100) : 0;
    step(appear(T, delay + 0.45), () => {
      ctx.textBaseline = 'alphabetic';
      ctx.font = font(64 * u, 800);
      const pw = ctx.measureText(priceText).width;
      let pctText = pct ? `${pct}%` : '';
      ctx.font = font(64 * u, 800);
      const pctW = pct ? ctx.measureText(pctText + ' ').width : 0;
      const total = pctW + pw;
      let sx = align === 'center' ? x + w / 2 - total / 2 : x;
      const base = py + (hasOrig ? 30 * u : 0) + 64 * u;
      if (hasOrig) {
        ctx.font = font(28 * u, 500);
        ctx.fillStyle = o.fg;
        ctx.globalAlpha *= 0.5;
        ctx.textAlign = 'left';
        const ot = formatPrice(d.originalPrice);
        const ow = ctx.measureText(ot).width;
        const ox = align === 'center' ? x + w / 2 - ow / 2 : x;
        ctx.fillText(ot, ox, py + 26 * u);
        ctx.fillRect(ox, py + 16 * u, ow, 2 * u);
        ctx.globalAlpha /= 0.5;
      }
      ctx.textAlign = 'left';
      ctx.font = font(64 * u, 800);
      if (pct) {
        ctx.fillStyle = o.priceAccent || o.accent;
        ctx.fillText(pctText, sx, base);
        sx += pctW;
      }
      ctx.fillStyle = o.fg;
      ctx.fillText(priceText, sx, base);
    });
    cy += (hasOrig ? 30 * u : 0) + 64 * u + 30 * u;
  }

  if (d.cta && o.showCta !== false) {
    ctx.font = font(34 * u, 800);
    const tw = ctx.measureText(d.cta).width;
    const bw = tw + 76 * u;
    const bh = 84 * u;
    const bx = align === 'center' ? x + w / 2 - bw / 2 : x;
    const by = cy;
    const p = appear(T, delay + 0.65);
    const pulse = o.animated && T > 2 && T < VIDEO_SECONDS ? 1 + 0.035 * Math.sin((T - 2) * Math.PI * 2) : 1;
    if (draw && p > 0) {
      ctx.save();
      ctx.globalAlpha *= p;
      ctx.translate(bx + bw / 2, by + bh / 2);
      ctx.scale((0.8 + 0.2 * p) * pulse, (0.8 + 0.2 * p) * pulse);
      ctx.fillStyle = o.accent;
      if (o.glow) {
        ctx.shadowColor = o.accent;
        ctx.shadowBlur = 40 * u;
      }
      roundRect(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = o.accentFg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.cta, 0, 2 * u);
      ctx.restore();
    }
    cy += bh;
  }

  return cy - y;
}

// 텍스트 블록을 영역 안에서 세로 가운데(또는 아래) 정렬해 그리기
function placeText(ctx, d, box, o, valign = 'middle') {
  let h = textBlock(ctx, d, box.x, 0, box.w, o, false);
  // 영역이 넉넉하면 글씨를 키우고(최대 1.3배), 넘치면 줄이기
  if (h < box.h * 0.6) {
    o = { ...o, scale: (o.scale || 1) * Math.min(1.3, (box.h * 0.75) / h) };
    h = textBlock(ctx, d, box.x, 0, box.w, o, false);
  }
  if (h > box.h) {
    o = { ...o, scale: (o.scale || 1) * Math.max(0.55, box.h / h) };
    h = textBlock(ctx, d, box.x, 0, box.w, o, false);
  }
  const y = valign === 'bottom' ? box.y + box.h - h : valign === 'top' ? box.y : box.y + (box.h - h) / 2;
  textBlock(ctx, d, box.x, y, box.w, o, true);
}

// 이미지 영역과 텍스트 영역 나누기 (가로형은 좌우, 나머지는 위아래)
function split(w, h, pad, imgRatio, gap, imageFirst = true) {
  if (orient(w, h) === 'wide') {
    const iw = (w - pad * 2 - gap) * imgRatio;
    const img = { x: pad, y: pad, w: iw, h: h - pad * 2 };
    const text = { x: pad + iw + gap, y: pad, w: w - pad * 2 - iw - gap, h: h - pad * 2 };
    if (!imageFirst) {
      text.x = pad;
      img.x = w - pad - iw;
    }
    return { img, text };
  }
  const ih = (h - pad * 2 - gap) * imgRatio;
  const img = { x: pad, y: pad, w: w - pad * 2, h: ih };
  const text = { x: pad, y: pad + ih + gap, w: w - pad * 2, h: h - pad * 2 - ih - gap };
  if (!imageFirst) {
    text.y = pad;
    img.y = h - pad - ih;
  }
  return { img, text };
}

// ---------- 레이아웃 ----------
export const LAYOUTS = [
  {
    id: 'clean',
    name: '클린 카드',
    draw(ctx, w, h, d, pal, T, u, animated) {
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);
      const o = orient(w, h);
      const pad = 64 * u;
      const r = split(w, h, pad, o === 'tall' ? 0.56 : o === 'wide' ? 0.5 : 0.5, 48 * u);
      const p = appear(T, 0, 0.8);
      enter(ctx, p, 40 * u, () =>
        drawImage(ctx, d.img, r.img.x, r.img.y, r.img.w, r.img.h, { radius: 36 * u, zoom: kenBurns(T, animated), pal }),
      );
      placeText(ctx, d, r.text, { u, T, fg: pal.fg, accent: pal.accent, accentFg: pal.accentFg, align: o === 'wide' ? 'left' : 'center', animated, headSize: o === 'square' ? 60 : 74 });
    },
  },
  {
    id: 'fullbleed',
    name: '풀 이미지',
    draw(ctx, w, h, d, pal, T, u, animated) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      drawImage(ctx, d.img, 0, 0, w, h, { zoom: kenBurns(T, animated, 0.12), pal });
      const g = ctx.createLinearGradient(0, h * 0.25, 0, h);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.45, 'rgba(0,0,0,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0.9)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const pad = 72 * u;
      const wide = orient(w, h) === 'wide';
      const box = { x: pad, y: h * (wide ? 0.25 : 0.45), w: wide ? w * 0.6 : w - pad * 2, h: h * (wide ? 0.75 : 0.55) - pad };
      placeText(ctx, d, box, { u, T, fg: '#FFFFFF', accent: pal.accent === '#111111' ? '#FFFFFF' : pal.accent, accentFg: pal.accent === '#111111' ? '#111111' : pal.accentFg, priceAccent: '#FFD43B', animated }, 'bottom');
    },
  },
  {
    id: 'split',
    name: '스플릿',
    draw(ctx, w, h, d, pal, T, u, animated) {
      const o = orient(w, h);
      const r = split(w, h, 0, o === 'tall' ? 0.55 : 0.5, 0);
      ctx.fillStyle = pal.bg2;
      ctx.fillRect(0, 0, w, h);
      drawImage(ctx, d.img, r.img.x, r.img.y, r.img.w, r.img.h, { zoom: kenBurns(T, animated), pal });
      // 경계선 강조 띠
      const p = appear(T, 0.2, 0.7);
      ctx.fillStyle = pal.accent;
      if (o === 'wide') ctx.fillRect(r.text.x, 0, 14 * u, h * p);
      else ctx.fillRect(0, r.text.y, w * p, 14 * u);
      const pad = 64 * u;
      const box = { x: r.text.x + pad, y: r.text.y + pad, w: r.text.w - pad * 2, h: r.text.h - pad * 2 };
      placeText(ctx, d, box, { u, T, fg: pal.fg, accent: pal.accent, accentFg: pal.accentFg, align: 'left', animated, headSize: o === 'square' ? 60 : 72 });
    },
  },
  {
    id: 'sale',
    name: '세일 뱃지',
    draw(ctx, w, h, d, pal, T, u, animated) {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, pal.bg);
      g.addColorStop(1, pal.bg2);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const o = orient(w, h);
      const pad = 72 * u;
      const r = split(w, h, pad, o === 'tall' ? 0.52 : 0.5, 40 * u);
      const p = appear(T, 0, 0.8);
      enter(ctx, p, 40 * u, () => {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.18)';
        ctx.shadowBlur = 50 * u;
        ctx.shadowOffsetY = 20 * u;
        ctx.fillStyle = '#FFFFFF';
        roundRect(ctx, r.img.x, r.img.y, r.img.w, r.img.h, 40 * u);
        ctx.fill();
        ctx.restore();
        const ip = 24 * u;
        drawImage(ctx, d.img, r.img.x + ip, r.img.y + ip, r.img.w - ip * 2, r.img.h - ip * 2, { radius: 24 * u, zoom: kenBurns(T, animated), mode: 'contain', pal });
      });
      // 할인율 뱃지
      const pct = d.originalPrice && d.price && d.originalPrice > d.price ? Math.round((1 - d.price / d.originalPrice) * 100) : 0;
      const label = pct ? `${pct}%` : 'HOT';
      const br = 92 * u;
      const bp = appear(T, 0.9, 0.5);
      if (bp > 0) {
        ctx.save();
        ctx.translate(r.img.x + r.img.w - br * 0.6, r.img.y + br * 0.6);
        ctx.rotate(-0.25 + (animated ? Math.sin(T * 3) * 0.04 : 0));
        ctx.scale(bp, bp);
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        // 별모양 톱니 뱃지
        const spikes = 16;
        for (let i = 0; i < spikes * 2; i++) {
          const rr = i % 2 ? br : br * 0.86;
          const a = (Math.PI * i) / spikes;
          ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = pal.accentFg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = font(pct ? 26 * u : 0, 700);
        if (pct) ctx.fillText('SALE', 0, -30 * u);
        ctx.font = font(pct ? 52 * u : 48 * u, 900);
        ctx.fillText(label, 0, pct ? 14 * u : 0);
        ctx.restore();
      }
      placeText(ctx, d, r.text, { u, T, fg: pal.fg, accent: pal.accent, accentFg: pal.accentFg, align: o === 'wide' ? 'left' : 'center', animated, headSize: o === 'square' ? 58 : 70, delay: 0.4 });
    },
  },
  {
    id: 'magazine',
    name: '매거진',
    draw(ctx, w, h, d, pal, T, u, animated) {
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);
      const inset = 28 * u;
      ctx.strokeStyle = pal.fg;
      ctx.lineWidth = 3 * u;
      ctx.globalAlpha = appear(T, 0, 1);
      ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
      ctx.globalAlpha = 1;
      const o = orient(w, h);
      const pad = 80 * u;
      const r = split(w, h, pad, o === 'tall' ? 0.5 : 0.48, 40 * u, false);
      drawImage(ctx, d.img, r.img.x, r.img.y, r.img.w, r.img.h * appear(T, 0.1, 0.9), { zoom: kenBurns(T, animated), pal });
      placeText(ctx, d, r.text, { u, T, fg: pal.fg, accent: pal.accent, accentFg: pal.accentFg, align: 'left', animated, headSize: o === 'square' ? 64 : 84, headLines: 3 }, o === 'wide' ? 'middle' : 'bottom');
    },
  },
  {
    id: 'neon',
    name: '네온 나이트',
    draw(ctx, w, h, d, pal, T, u, animated) {
      ctx.fillStyle = '#0B0B14';
      ctx.fillRect(0, 0, w, h);
      const accent = pal.accent === '#111111' ? '#7CF9FF' : pal.accent;
      const rg = ctx.createRadialGradient(w / 2, h * 0.35, 0, w / 2, h * 0.35, Math.max(w, h) * 0.7);
      rg.addColorStop(0, accent + '55');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
      const o = orient(w, h);
      const pad = 80 * u;
      const r = split(w, h, pad, o === 'tall' ? 0.5 : 0.5, 56 * u);
      const p = appear(T, 0, 0.9);
      enter(ctx, p, 60 * u, () => {
        ctx.save();
        const cx = r.img.x + r.img.w / 2;
        const cy = r.img.y + r.img.h / 2;
        ctx.translate(cx, cy);
        ctx.rotate(-0.04 + (animated ? Math.sin(T * 1.5) * 0.015 : 0));
        ctx.translate(-cx, -cy);
        ctx.shadowColor = accent;
        ctx.shadowBlur = 60 * u;
        ctx.fillStyle = accent;
        roundRect(ctx, r.img.x, r.img.y, r.img.w, r.img.h, 32 * u);
        ctx.fill();
        ctx.shadowBlur = 0;
        drawImage(ctx, d.img, r.img.x + 6 * u, r.img.y + 6 * u, r.img.w - 12 * u, r.img.h - 12 * u, { radius: 28 * u, zoom: kenBurns(T, animated), pal });
        ctx.restore();
      });
      placeText(ctx, d, r.text, { u, T, fg: '#FFFFFF', accent, accentFg: '#0B0B14', glow: accent, priceAccent: accent, align: o === 'wide' ? 'left' : 'center', animated, headSize: o === 'square' ? 58 : 72 });
    },
  },
  {
    id: 'minimal',
    name: '미니멀',
    draw(ctx, w, h, d, pal, T, u, animated) {
      ctx.fillStyle = '#FAFAF8';
      ctx.fillRect(0, 0, w, h);
      const o = orient(w, h);
      const pad = 96 * u;
      const r = split(w, h, pad, o === 'tall' ? 0.58 : 0.55, 40 * u);
      const p = appear(T, 0, 1);
      enter(ctx, p, 0, () => {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.12)';
        ctx.shadowBlur = 60 * u;
        ctx.shadowOffsetY = 30 * u;
        drawImage(ctx, d.img, r.img.x, r.img.y, r.img.w, r.img.h, { radius: 8 * u, zoom: kenBurns(T, animated, 0.05), mode: 'contain', pal });
        ctx.restore();
      });
      placeText(ctx, d, r.text, { u, T, fg: '#1A1A1A', accent: pal.accent, accentFg: pal.accentFg, align: o === 'wide' ? 'left' : 'center', animated, headSize: o === 'square' ? 50 : 60, scale: 0.92 });
    },
  },
  {
    id: 'coupon',
    name: '쿠폰 티켓',
    draw(ctx, w, h, d, pal, T, u, animated) {
      ctx.fillStyle = pal.accent;
      ctx.fillRect(0, 0, w, h);
      // 배경 사선 패턴
      ctx.save();
      ctx.globalAlpha = 0.08;
      ctx.strokeStyle = pal.accentFg;
      ctx.lineWidth = 18 * u;
      const shift = animated ? (T * 40 * u) % (70 * u) : 0;
      for (let i = -h; i < w + h; i += 70 * u) {
        ctx.beginPath();
        ctx.moveTo(i + shift, 0);
        ctx.lineTo(i + shift - h, h);
        ctx.stroke();
      }
      ctx.restore();
      const o = orient(w, h);
      const m = 60 * u;
      const card = { x: m, y: m, w: w - m * 2, h: h - m * 2 };
      const p = appear(T, 0, 0.8);
      enter(ctx, p, 60 * u, () => {
        ctx.fillStyle = pal.bg;
        roundRect(ctx, card.x, card.y, card.w, card.h, 32 * u);
        ctx.fill();
      });
      const inner = 40 * u;
      const r = split(card.w, card.h, inner, o === 'tall' ? 0.52 : 0.48, 60 * u);
      const off = (b) => ({ x: b.x + card.x, y: b.y + card.y, w: b.w, h: b.h });
      const img = off(r.img);
      const text = off(r.text);
      enter(ctx, p, 60 * u, () => {
        drawImage(ctx, d.img, img.x, img.y, img.w, img.h, { radius: 20 * u, zoom: kenBurns(T, animated), pal });
        // 절취선과 양쪽 홈
        ctx.fillStyle = pal.accent;
        ctx.strokeStyle = pal.fg;
        ctx.globalAlpha *= 0.35;
        ctx.setLineDash([14 * u, 12 * u]);
        ctx.lineWidth = 3 * u;
        ctx.beginPath();
        const notch = 26 * u;
        if (o === 'wide') {
          const lx = img.x + img.w + 30 * u;
          ctx.moveTo(lx, card.y + notch * 1.5);
          ctx.lineTo(lx, card.y + card.h - notch * 1.5);
          ctx.stroke();
          ctx.globalAlpha /= 0.35;
          ctx.beginPath();
          ctx.arc(lx, card.y, notch, 0, Math.PI * 2);
          ctx.arc(lx, card.y + card.h, notch, 0, Math.PI * 2);
        } else {
          const ly = img.y + img.h + 30 * u;
          ctx.moveTo(card.x + notch * 1.5, ly);
          ctx.lineTo(card.x + card.w - notch * 1.5, ly);
          ctx.stroke();
          ctx.globalAlpha /= 0.35;
          ctx.beginPath();
          ctx.arc(card.x, ly, notch, 0, Math.PI * 2);
          ctx.moveTo(card.x + card.w + notch, ly);
          ctx.arc(card.x + card.w, ly, notch, 0, Math.PI * 2);
        }
        ctx.setLineDash([]);
        ctx.fill();
      });
      placeText(ctx, d, text, { u, T, fg: pal.fg, accent: pal.accent, accentFg: pal.accentFg, align: o === 'wide' ? 'left' : 'center', animated, headSize: o === 'square' ? 54 : 66, delay: 0.4 });
    },
  },
];

function kenBurns(T, animated, amount = 0.08) {
  if (!animated) return 1;
  return 1 + amount * (1 - clamp(T / VIDEO_SECONDS));
}

/**
 * 한 장면을 그립니다.
 * @param ctx 캔버스 컨텍스트 (이미 원하는 배율로 scale 된 상태여도 됨)
 * @param data { img, brand, headline, sub, price, originalPrice, cta }
 * @param T 시간(초). STATIC_T면 모든 요소가 나타난 정지 화면
 */
export function render(ctx, w, h, data, layoutId, paletteId, T = STATIC_T, animated = false) {
  const layout = LAYOUTS.find((l) => l.id === layoutId) || LAYOUTS[0];
  const pal = PALETTES.find((p) => p.id === paletteId) || PALETTES[0];
  const u = Math.min(w, h) / 1080;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  layout.draw(ctx, w, h, data, pal, T, u, animated);
  ctx.restore();
}
