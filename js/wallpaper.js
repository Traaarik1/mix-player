// Тема «Обои»: на каждый трек из его обложки рисуется авторская картина.
// Четыре стиля — полутон, мозаика, афиша, ризограф. Рисуем один раз на трек (дёшево для батареи),
// живость даёт медленный дрейф слоя в CSS. Никаких градиентов: только точки, плитки, типографика и сама обложка.
export const ART_STYLES = [['auto', 'Каждый трек свой'], ['frame', 'Кадр'], ['duotone', 'Дуотон'], ['wall', 'Стена'], ['halftone', 'Полутон'], ['mosaic', 'Мозаика'], ['poster', 'Афиша'], ['riso', 'Ризограф']];

const loadImg = src => new Promise(ok => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const rng = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
// цвет из CSS-переменной в [r,g,b]
const rgbOf = (() => { const c = document.createElement('canvas').getContext('2d'); return s => { c.fillStyle = '#000'; c.fillStyle = s || '#888'; const h = c.fillStyle; if (h[0] === '#') return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const m = h.match(/\d+(\.\d+)?/g) || [136, 136, 136]; return m.slice(0, 3).map(Number); }; })();
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const rgb = (c, a = 1) => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0} / ${a})`;
const shade = (c, k) => c.map(v => Math.max(0, Math.min(255, v * k)));
const lum = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

// обложку раскладываем в сетку: цвет и яркость каждой клетки
function sample(im, cols, rows) {
  const c = document.createElement('canvas'); c.width = cols; c.height = rows;
  const g = c.getContext('2d', { willReadFrequently: true });
  const s = Math.min(im.width / cols, im.height / rows), sw = cols * s, sh = rows * s;
  g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, 0, 0, cols, rows);
  return g.getImageData(0, 0, cols, rows).data;
}

function paintHalftone(g, W, H, im, pal, R) {
  const bg = shade(pal[0], .16); g.fillStyle = rgb(bg); g.fillRect(0, 0, W, H);
  const step = Math.max(14, Math.round(W / 70)), cols = Math.ceil(W / step) + 4, rows = Math.ceil(H / step) + 4, d = sample(im, cols, rows);
  g.save(); g.translate(W / 2, H / 2); g.rotate((R() - .5) * .5); g.translate(-W / 2 - step * 2, -H / 2 - step * 2);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = (y * cols + x) * 4, L = lum(d[i], d[i + 1], d[i + 2]), r = step * .5 * Math.sqrt(L) * 1.05;
    if (r < .6) continue;
    g.fillStyle = rgb([d[i], d[i + 1], d[i + 2]].map(v => Math.min(255, v * 1.15)));
    g.beginPath(); g.arc(x * step + (y % 2) * step / 2, y * step, r, 0, 7); g.fill();
  }
  g.restore();
}

function paintMosaic(g, W, H, im, pal, R) {
  g.fillStyle = rgb(shade(pal[0], .1)); g.fillRect(0, 0, W, H);
  const step = Math.max(28, Math.round(W / (26 + R() * 14))), gap = Math.max(2, step * .08), cols = Math.ceil(W / step), rows = Math.ceil(H / step), d = sample(im, cols, rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = (y * cols + x) * 4; g.fillStyle = rgb([d[i], d[i + 1], d[i + 2]]);
    const sz = step - gap, rr = sz * (R() < .12 ? .5 : .18);
    g.beginPath(); g.roundRect(x * step + gap / 2, y * step + gap / 2, sz, sz, rr); g.fill();
  }
}

function paintPoster(g, W, H, im, pal, R, title) {
  const ink = shade(pal[0], .12), hi = pal[1] || pal[0];
  g.fillStyle = rgb(ink); g.fillRect(0, 0, W, H);
  // обложка крупно справа, двухцветная (тени — фон, света — акцент), как трафаретная печать
  const S = Math.min(H * 1.05, W * .62), x0 = W - S * .92, y0 = (H - S) / 2;
  const c = document.createElement('canvas'), n = 360; c.width = c.height = n; const cg = c.getContext('2d', { willReadFrequently: true });
  const s = Math.min(im.width, im.height); cg.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, n, n);
  const px = cg.getImageData(0, 0, n, n), p = px.data, lo = shade(pal[0], .35);
  for (let i = 0; i < p.length; i += 4) { const L = lum(p[i], p[i + 1], p[i + 2]), t = L < .28 ? 0 : L < .55 ? .55 : 1; for (let k = 0; k < 3; k++) p[i + k] = lo[k] + (hi[k] - lo[k]) * t; }
  cg.putImageData(px, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(c, x0, y0, S, S);
  // название трека огромными контурными строками слева
  const word = (title || 'MIX').toUpperCase(), fs = Math.round(H / 5.2);
  g.font = `700 ${fs}px Unbounded, system-ui, sans-serif`; g.textBaseline = 'top'; g.lineWidth = Math.max(1.5, fs / 70);
  for (let k = 0, y = -fs * .2; y < H; k++, y += fs * .95) {
    const off = -((k * fs * 1.7) % (W * .5));
    g.strokeStyle = rgb(hi, k % 3 === 1 ? .9 : .28); g.strokeText((word + '  ').repeat(6), off, y);
    if (k % 3 === 1) { g.fillStyle = rgb(hi, .9); g.fillText(word, W * .04, y); }
  }
}

function paintRiso(g, W, H, im, pal, R) {
  const paper = [236, 230, 218]; g.fillStyle = rgb(shade(pal[0], .14)); g.fillRect(0, 0, W, H);
  const inks = [pal[0], pal[1] || [255, 80, 120], pal[2] || [40, 120, 255]].map(c => c.map(v => Math.min(255, v * 1.25)));
  const step = Math.max(10, Math.round(W / 110)), cols = Math.ceil(W / step) + 6, rows = Math.ceil(H / step) + 6, d = sample(im, cols, rows);
  g.globalCompositeOperation = 'screen';
  inks.slice(0, 2).forEach((ink, layer) => {
    const ang = layer ? .26 : -.18, dx = (R() - .5) * step * 2.4, dy = (R() - .5) * step * 2.4; // «сбитая приводка» как у ризографа
    g.save(); g.translate(W / 2 + dx, H / 2 + dy); g.rotate(ang); g.translate(-W / 2 - step * 3, -H / 2 - step * 3); g.fillStyle = rgb(ink, .85);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4, ch = layer ? d[i] / 255 : (d[i + 1] + d[i + 2]) / 510, r = step * .55 * Math.sqrt(ch);
      if (r < .5) continue; g.beginPath(); g.arc(x * step, y * step, r, 0, 7); g.fill();
    }
    g.restore();
  });
  g.globalCompositeOperation = 'source-over';
  // зерно бумаги
  const R2 = rng(7); g.fillStyle = rgb(paper, .05);
  for (let k = 0; k < W * H / 900; k++) g.fillRect(R2() * W, R2() * H, 1.2, 1.2);
}

// «Кадр»: обложка на весь экран, чёткая, как в Apple Music; снизу ровная тень под кнопки
function paintFrame(g, W, H, im) {
  const k = Math.max(W / im.width, H / im.height) * 1.04, w = im.width * k, h = im.height * k;
  g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
  g.fillStyle = 'rgb(0 0 0 / .28)'; g.fillRect(0, 0, W, H);
}
// «Дуотон»: тени обложки — тёмным цветом, света — ярким, как обложки плейлистов Spotify 2015
function paintDuotone(g, W, H, im, pal) {
  const c = document.createElement('canvas'), n = 512; c.width = c.height = n; const cg = c.getContext('2d', { willReadFrequently: true });
  const s = Math.min(im.width, im.height); cg.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, n, n);
  const px = cg.getImageData(0, 0, n, n), p = px.data, lo = shade(pal[0], .22), hi = (pal[1] || pal[0]).map(v => Math.min(255, v * 1.35 + 30));
  for (let i = 0; i < p.length; i += 4) { const L = Math.pow(lum(p[i], p[i + 1], p[i + 2]), .9); for (let q = 0; q < 3; q++) p[i + q] = lo[q] + (hi[q] - lo[q]) * L; }
  cg.putImageData(px, 0, 0);
  const k = Math.max(W, H) * 1.04; g.drawImage(c, (W - k) / 2, (H - k) / 2, k, k);
}
// «Стена»: обложка повторяется плиткой со сдвигом рядов, как стена пластинок в магазине
function paintWall(g, W, H, im, pal) {
  g.fillStyle = rgb(shade(pal[0], .08)); g.fillRect(0, 0, W, H);
  const S = Math.round(Math.max(W, H) / 5.2), gap = Math.round(S * .06), s = Math.min(im.width, im.height);
  for (let y = -S, row = 0; y < H + S; y += S + gap, row++) for (let x = -S + (row % 2) * (S + gap) / 2; x < W + S; x += S + gap) {
    g.globalAlpha = .55 + ((x * 7 + y * 13) % 5) / 12; g.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, x, y, S, S);
  }
  g.globalAlpha = 1; g.fillStyle = 'rgb(0 0 0 / .35)'; g.fillRect(0, 0, W, H);
}

const PAINT = { frame: paintFrame, duotone: paintDuotone, wall: paintWall, halftone: paintHalftone, mosaic: paintMosaic, poster: paintPoster, riso: paintRiso };

export function init({ getTheme, getStyle }) {
  const box = document.createElement('div'); box.className = 'fxart'; box.setAttribute('aria-hidden', 'true');
  const cv = document.createElement('canvas'); box.append(cv);
  let key = '', busy = false;
  const place = () => { const host = document.querySelector('#full.open') ? document.querySelector('#fullbg') : document.querySelector('#fx'); if (host && box.parentElement !== host) host.prepend(box); };
  const tick = async () => {
    if (getTheme() !== 'art') { if (key) { key = ''; box.remove(); document.body.classList.remove('hasart'); } return; }
    place(); document.body.classList.add('hasart');
    const src = document.querySelector('.np-cover img')?.src || '', title = document.querySelector('#fTitle')?.textContent || '';
    const w = Math.round(box.clientWidth || innerWidth), h = Math.round(box.clientHeight || innerHeight);
    let style = getStyle() || 'auto'; if (style === 'auto') style = ART_STYLES[1 + hash(src || title) % (ART_STYLES.length - 1)][0];
    const k = [src, title, style, w, h, cssVar('--c1')].join('|');
    if (busy || k === key || !w || !h) return;
    busy = true;
    try {
      const im = src ? await loadImg(src) : null;
      if (!im) { key = k; busy = false; return; }
      const dpr = Math.min(1.5, devicePixelRatio || 1); cv.width = w * dpr; cv.height = h * dpr;
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pal = ['--c1', '--c2', '--c3'].map(n => rgbOf(cssVar(n)));
      PAINT[style](g, w, h, im, pal, rng(hash(src)), title);
      box.dataset.style = style; box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
      key = k;
    } catch (e) { console.warn('обои', e); key = k; }
    busy = false;
  };
  setInterval(tick, 700); addEventListener('resize', () => { key = ''; }); tick();
}
