// Пластинка песни: обложка напечатана на диске, а лучи вокруг — громкость самой песни. У каждой песни форма своя.
import { mainColor, pairOf } from './tone.js';
import { cropOf } from './fit.js';
const crops = new WeakMap(); // чёрную рамку вокруг обложки на диск не печатаем
export const N = 120, A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const pack = p => p.map(v => A[Math.round(Math.max(0, Math.min(1, v)) * 63)]).join('');
export const unpack = s => /^[\w-]{120}$/.test(s || '') ? [...s].map(c => A.indexOf(c) / 63) : null;
// громкость по кругу: N чисел 0…1, растянутых между самым тихим и самым громким местом
export function ring(src) {
  if (src.length < N * 2) { const s = src; src = Array.from({ length: N * 2 }, (_, i) => { const x = i / (N * 2 - 1) * (s.length - 1), k = Math.floor(x); return s[k] + ((s[k + 1] ?? s[k]) - s[k]) * (x - k); }); }
  const o = Array.from({ length: N }, (_, i) => { const a = Math.floor(i * src.length / N), b = Math.max(a + 1, Math.floor((i + 1) * src.length / N)); let s = 0; for (let k = a; k < b; k++) s += Math.abs(src[k]); return s / (b - a); });
  const q = [...o].sort((x, y) => x - y), lo = q[Math.floor(N * .04)], hi = q[Math.floor(N * .97)] || 1; return o.map(v => Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1))));
}
// нет громкости (песня не скачана): спокойный ровный круг, а не выдуманная форма
export const even = () => Array(N).fill(.35);
export function toneOf(img) { let q = [18, .7, .45]; if (img) try { q = mainColor(img); } catch {} const grey = q[1] < .12; const m = pairOf([q[0], grey ? .04 : Math.min(.82, Math.max(.5, q[1] * 1.2)), Math.min(.6, Math.max(.3, q[2]))], 6, .16, .8);
  return { ...m, ray: grey ? (m.dark ? '#141210' : '#f4efe6') : `hsl(${(q[0] + (m.dark ? 0 : 14)) % 360} ${m.dark ? 80 : 92}% ${m.dark ? 20 : 72}%)` }; }
export function drawRays(g, x, y, R, p, color, rot = 0, len = .36) { g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = color; const w = 2 * Math.PI * R / N * .62; for (let i = 0; i < N; i++) { g.save(); g.rotate(i / N * Math.PI * 2); const h = R * (.03 + len * p[i]); g.beginPath(); g.roundRect(-w / 2, -R * 1.035 - h, w, h, w / 2); g.fill(); g.restore(); } g.restore(); }
export function drawDisc(g, x, y, R, img, bg, rot = 0) {
  g.save(); g.translate(x, y); g.save(); g.beginPath(); g.arc(0, 0, R, 0, 7); g.clip(); g.save(); g.rotate(rot);
  if (img) { const w = img.naturalWidth, h = img.naturalHeight; if (!crops.has(img)) { let q = null; try { q = cropOf(img); } catch {} crops.set(img, q); } const q = crops.get(img), k = q ? q.s : Math.min(w, h); g.drawImage(img, q ? q.x * w : (w - k) / 2, q ? q.y * h : (h - k) / 2, k, k, -R, -R, R * 2, R * 2); } else { g.fillStyle = '#1b1917'; g.fillRect(-R, -R, R * 2, R * 2); }
  g.restore(); for (let r = R * .2; r < R; r += R / 74) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.lineWidth = R / 330; g.strokeStyle = 'rgba(0,0,0,.26)'; g.stroke(); g.beginPath(); g.arc(0, 0, r + R / 300, 0, 7); g.lineWidth = R / 600; g.strokeStyle = 'rgba(255,255,255,.12)'; g.stroke(); }
  if (g.createConicGradient) { const c = g.createConicGradient(-.6, 0, 0); for (const [a, o] of [[0, 0], [.06, .34], [.13, 0], [.5, 0], [.56, .26], [.64, 0], [1, 0]]) c.addColorStop(a, `rgba(255,255,255,${o})`); g.fillStyle = c; g.fillRect(-R, -R, R * 2, R * 2); }
  g.restore(); g.lineWidth = R * .012; g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(0, 0, R - R * .006, 0, 7); g.stroke();
  g.fillStyle = bg; g.beginPath(); g.arc(0, 0, R * .035, 0, 7); g.fill(); g.restore();
}
const fonts = () => Promise.all(['800 90px "K Unb"', '600 50px "K Onest"'].map(f => document.fonts.load(f, 'АаAa').catch(() => {})));
function fit(g, text, max, maxH, top, low) { // самый крупный кегль, при котором название влезает целыми словами
  for (let s = top; s >= low; s -= 4) { g.font = `800 ${s}px "K Unb", sans-serif`; const L = ['']; for (const w of String(text).trim().split(/\s+/)) { const x = L.at(-1) ? L.at(-1) + ' ' + w : w; if (!L.at(-1) || g.measureText(x).width <= max) L[L.length - 1] = x; else L.push(w); } if (L.every(l => g.measureText(l).width <= max) && L.length * s * 1.02 <= maxH) return [s, L]; if (s - 4 < low) { const n = Math.max(1, Math.floor(maxH / (s * 1.02))), cut = L.length > n; const R = L.slice(0, n).map(l => { while (g.measureText(l).width > max) l = l.slice(0, -1); return l; }); if (cut) R[n - 1] = R[n - 1].replace(/.$/, '…'); return [s, R]; } }
}
const sign = (g, t, m, y, W) => { g.fillStyle = m.ink; g.font = '600 54px Onest, "K Onest", sans-serif'; let a = t.artist || ''; while (g.measureText(a).width > W - 330) a = a.slice(0, -1); if (a !== (t.artist || '')) a += '…'; g.fillText(a, 72, y); g.font = '800 44px "K Unb", sans-serif'; g.textAlign = 'right'; g.fillText('Mix', W - 72, y); g.textAlign = 'left'; };
export async function discCard(t, img, p) {
  await fonts(); const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), m = toneOf(img); g.fillStyle = m.bg; g.fillRect(0, 0, W, H);
  const y0 = H - 130; const [s, L] = fit(g, t.title, W - 144, 460, 230, 72), th = L.length * s * 1.02, end = y0 - 110 - th - 40, R = Math.min(480, end / 2.62), cy = end - R * 1.41;
  drawRays(g, W / 2, cy, R, p || even(), m.ray, -.2); drawDisc(g, W / 2, cy, R, img, m.bg, -.1);
  g.fillStyle = m.ink; g.font = `800 ${s}px "K Unb", sans-serif`; L.forEach((l, i) => g.fillText(l, 72 - s * .05, y0 - 110 - (L.length - 1 - i) * s * 1.02)); sign(g, t, m, y0, W); return c;
}
export async function lineCard(t, img, p, line) {
  await fonts(); const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), m = toneOf(img); g.fillStyle = m.bg; g.fillRect(0, 0, W, H);
  const R = 420; drawRays(g, W - 120, H - 190, R, p || even(), m.ray, .4); drawDisc(g, W - 120, H - 190, R, img, m.bg, .3);
  const [s, L] = fit(g, line, W - 144, 1080, 210, 66); g.fillStyle = m.ink; L.forEach((l, i) => g.fillText(l, 72 - s * .05, 170 + s * .74 + i * s * 1.04));
  g.fillStyle = m.bg; g.font = '700 50px Onest, "K Onest", sans-serif'; const w = Math.min(520, Math.max(g.measureText(t.title).width, g.measureText(t.artist || '').width)) + 60; g.beginPath(); g.roundRect(42, H - 270, w, 190, 28); g.fill(); g.fillStyle = m.ink; const cl = x => { let a = x; while (g.measureText(a).width > 520) a = a.slice(0, -1); return a === x ? a : a + '…'; }; g.fillText(cl(t.title), 72, H - 190); g.font = '600 42px Onest, "K Onest", sans-serif'; g.fillText(cl(t.artist || ''), 72, H - 125); return c;
}
