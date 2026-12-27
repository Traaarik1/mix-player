// Обложка, вплетённая в фон «Караоке», как рисунок в ткань. Цвет каждой нитки из обложки, а яркость держится рядом с фоном, чтобы слова читались.
import { cropOf } from './fit.js';
const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, un = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - .055);
const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rgb = s => { const g = cnv(1, 1).getContext('2d'); g.fillStyle = s; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map(lin); };
const lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b, clamp = v => Math.max(0, Math.min(1, v)), soft = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const MAX = 1.08;
// четыре нитки, две сверху и две снизу: повторяем их по всему фону, это в сотни раз быстрее, чем считать каждую точку
const tiles = {};
function tile(T) {
  if (tiles[T]) return tiles[T]; const c = cnv(T * 2, T * 2), g = c.getContext('2d'), o = g.createImageData(T * 2, T * 2);
  for (let y = 0; y < T * 2; y++) for (let x = 0; x < T * 2; x++) {
    const over = (((x / T) | 0) + ((y / T) | 0)) % 2 === 0, fx = (x % T + .5) / T, fy = (y % T + .5) / T, ac = over ? fx : fy, al = over ? fy : fx;
    const f = (.52 + .62 * Math.sqrt(Math.max(0, 1 - (2 * ac - 1) ** 2))) * (.78 + .3 * Math.sin(al * Math.PI)), v = 255 * Math.min(1, f / MAX) ** (1 / 2.4), i = (y * T * 2 + x) * 4;
    o.data[i] = o.data[i + 1] = o.data[i + 2] = v; o.data[i + 3] = 255;
  }
  g.putImageData(o, 0, 0); return tiles[T] = c;
}
// на широком экране берём сам рисунок обложки, без её пустых полей
function detail(img, sx, sy, k) {
  const n = 64, g = cnv(n, n).getContext('2d', { willReadFrequently: true }); g.drawImage(img, sx, sy, k, k, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data, I = new Float32Array((n + 1) * (n + 1)); let sum = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; if (x && y && x < n - 1 && y < n - 1) { const i = (y * n + x) * 4; v = Math.abs(d[i] - d[i + 4]) + Math.abs(d[i + 1] - d[i + n * 4 + 1]) + Math.abs(d[i + 2] - d[i + 6]); if (v <= 40) v = 0; } sum += v; I[(y + 1) * (n + 1) + x + 1] = v + I[y * (n + 1) + x + 1] + I[(y + 1) * (n + 1) + x] - I[y * (n + 1) + x]; }
  const at = (x, y, s) => I[(y + s) * (n + 1) + x + s] - I[y * (n + 1) + x + s] - I[(y + s) * (n + 1) + x] + I[y * (n + 1) + x]; let best = [0, 0, n];
  for (let s = n - 2; s >= 38; s -= 2) { let ok = null; for (let y = 0; y <= n - s; y += 2) for (let x = 0; x <= n - s; x += 2) { const q = at(x, y, s); if (q > sum * .8 && (!ok || q > ok[3])) ok = [x, y, s, q]; } if (!ok) break; best = ok; }
  return [sx + best[0] / n * k, sy + best[1] / n * k, best[2] / n * k];
}
export function weave(cv, img, W, H, bg, ink) {
  const D = Math.min(2, devicePixelRatio || 1), big = W >= 620, low = H < 500, w = cv.width = Math.round(W * D), h = cv.height = Math.round(H * D), T = Math.max(3, Math.round((big ? 4.5 : 3.5) * D)), cw = Math.ceil(w / T), ch = Math.ceil(h / T);
  const B = rgb(bg), Lb = lum(...B), light = lum(...rgb(ink)) > Lb, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, q = cropOf(img, iw, ih), k0 = q ? q.s : Math.min(iw, ih); let sx = q ? q.x * iw : (iw - k0) / 2, sy = q ? q.y * ih : (ih - k0) / 2, k = k0;
  if (big) [sx, sy, k] = detail(img, sx, sy, k0);
  const s = cnv(cw, ch), g = s.getContext('2d', { willReadFrequently: true }), S = Math.max(cw, ch); g.imageSmoothingQuality = 'high'; g.drawImage(img, sx, sy, k, k, (cw - S) / 2, (ch - S) / 2, S, S);
  const px = g.getImageData(0, 0, cw, ch), d = px.data, n = cw * ch, L = new Float32Array(n), C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const r = lin(d[i * 4]), e = lin(d[i * 4 + 1]), b = lin(d[i * 4 + 2]); L[i] = lum(r, e, b); C[i * 3] = r; C[i * 3 + 1] = e; C[i * 3 + 2] = b; }
  const z = L.filter((_, i) => i % 7 === 0).sort(), a = z[z.length * .03 | 0] ** .45, b = z[z.length * .97 | 0] ** .45 || 1, base = light ? Math.max(Lb, .03) : Lb, m = light ? .35 : .74, foot = big ? 215 : 230;
  for (let i = 0; i < n; i++) {
    const l = clamp((L[i] ** .45 - a) / (b - a || 1)), t = light ? base * (.16 + (big ? 2.6 : 1.05) * l ** (big ? 1.4 : 2)) : base * (.5 + .62 * l), y = ((i / cw) | 0) / ch * H;
    // к шапке, кнопкам и нижнему краю рисунок тает: там мелкие надписи
    const f = (low ? .5 : .12 + .88 * Math.min(soft(20, 150, y), 1 - soft(H - foot, H - foot + 90, y))) * (1 - soft(H - 34, H - 6, y)), nap = MAX * (.97 + .06 * Math.sin(i % cw * 12.9 + ((i / cw) | 0) * 78.2));
    const c = [0, 1, 2].map(j => C[i * 3 + j] / (L[i] + .004) * (1 - m) + B[j] / (Lb + .004) * m), y0 = lum(...c) || 1;
    for (let j = 0; j < 3; j++) d[i * 4 + j] = un((c[j] / y0 * t * f + B[j] * (1 - f)) * nap); d[i * 4 + 3] = 255;
  }
  g.putImageData(px, 0, 0); const G = cv.getContext('2d'); G.imageSmoothingEnabled = false; G.drawImage(s, 0, 0, cw * T, ch * T); G.globalCompositeOperation = 'multiply'; G.fillStyle = G.createPattern(tile(T), 'repeat'); G.fillRect(0, 0, w, h); G.globalCompositeOperation = 'source-over';
}
