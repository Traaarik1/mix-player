// Цвет обложки для тем оформления: главный цвет и подходящий к нему цвет текста
const lin = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
const lum = ([r, g, b]) => .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b);
const ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
const rgb = (h, s, l) => { const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4)]; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const css = (h, s, l) => `hsl(${h.toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%)`;
const DARK = [23, 18, 16], LIGHT = [255, 250, 243];
// самый заметный цвет: занимает много места, а яркий ценится дороже серого
export function mainColor(img) {
  const N = 28, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N).data, bins = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const k = (d[i] >> 5) << 6 | (d[i + 1] >> 5) << 3 | d[i + 2] >> 5, sat = (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255;
    const b = bins.get(k) || [0, 0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; b[4] += .35 + sat * 1.6; bins.set(k, b);
  }
  const all = [...bins.values()].sort((x, y) => y[4] - x[4]), main = hsl(all[0]);
  if (main[2] > .17) return main;
  // обложка почти чёрная: берём цвет её яркого пятна и делаем его тёмным, иначе все такие песни были бы одинаково серыми
  const spot = all.map(b => [hsl(b), b[3]]).filter(([q, n]) => q[1] > .28 && q[2] > .2 && q[2] < .85 && n >= 9).sort((x, y) => y[1] * y[0][1] - x[1] * x[0][1])[0];
  return spot ? [spot[0][0], Math.min(.62, spot[0][1]), .2] : main;
}
function hsl(b) {
  const q = [b[0] / b[3], b[1] / b[3], b[2] / b[3]].map(v => v / 255);
  const mx = Math.max(...q), mn = Math.min(...q), l = (mx + mn) / 2, e = mx - mn;
  const s = e ? e / (1 - Math.abs(2 * l - 1)) : 0; let h = !e ? 0 : mx === q[0] ? ((q[1] - q[2]) / e) % 6 : mx === q[1] ? (q[2] - q[0]) / e + 2 : (q[0] - q[1]) / e + 4;
  h = (h * 60 + 360) % 360;
  return [h, e < .06 ? s * .5 : Math.min(s, .82), l];
}
// фон и цвет текста к нему: светлоту сдвигаем, пока текст не станет читаться с запасом
export function pairOf([h, s, l], need = 7.5, lo = .13, hi = .86) {
  l = clamp(l, lo, hi); const dark = lum(rgb(h, s, l)) > .27, ink = dark ? DARK : LIGHT, li = lum(ink);
  while (l > lo && l < hi + .06 && ratio(lum(rgb(h, s, l)), li) < need) l += dark ? .01 : -.01;
  return { h, s, l, dark, bg: css(h, s, l), ink: `rgb(${ink})` };
}
export const fallback = t => { const s = t?.title + (t?.artist || ''); let n = 7; for (const c of s) n = (n * 31 + c.charCodeAt(0)) >>> 0; return [n % 360, .42, .3]; };
export const seen = new Map();                            // цвета корешков по песням
// цвет по самой картинке; обложку с чужого сайта читаем через копию, иначе браузер не даёт её цвет
export async function colorOf(id, img) {
  for (let i = 0; i < 60 && !img.getAttribute('src'); i++) await new Promise(r => setTimeout(r, 50));
  try { const bm = await createImageBitmap(await fetch(img.src).then(r => r.blob())), q = mainColor(bm); bm.close?.(); seen.set(id, q); return q; } catch { return null; }
}
