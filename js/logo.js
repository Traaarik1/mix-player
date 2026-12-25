// Картинка в файле бывает не обложкой, а логотипом сайта, откуда его скачали. Здесь только правила, без экрана и базы.
import { albumKeyOf } from './names.js';
import { artistParts, normKey } from './wave.js';

export const FLAT = .85; // столько картинки одного цвета: логотип на фоне. Простые обложки тоже такие, поэтому одного этого признака мало
// px — точки RGBA. Какую долю картинки занимает самый частый цвет
export function flatShare(px) {
  const bins = new Map(), n = px.length / 4;
  for (let i = 0; i < px.length; i += 4) { const k = (px[i] >> 4) << 8 | (px[i + 1] >> 4) << 4 | px[i + 2] >> 4; const b = bins.get(k) || bins.set(k, [0, 0, 0, 0]).get(k); b[0]++; b[1] += px[i]; b[2] += px[i + 1]; b[3] += px[i + 2]; }
  const top = [...bins.values()].sort((a, b) => b[0] - a[0])[0]; if (!top) return 0;
  const [r, g, b] = [1, 2, 3].map(j => top[j] / top[0]);
  let same = 0;
  for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - r) + Math.abs(px[i + 1] - g) + Math.abs(px[i + 2] - b) < 36) same++;
  return same / n;
}
// { h: отпечаток файла картинки, f: доля одного цвета }
export async function lookOf(blob) {
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-1', await blob.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('');
  const bmp = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = c.height = 48;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0, 48, 48); bmp.close();
  return { h, f: +flatShare(x.getImageData(0, 0, 48, 48).data).toFixed(2) };
}
// list — треки с картинкой из файла: { artist, album, look: { h, f, site } }. known — логотипы, найденные раньше.
// Логотип, если картинка почти одноцветная и в файле записан адрес сайта, или если одна и та же картинка стоит у трёх разных артистов с разными альбомами
export function findLogos(list, known = []) {
  const by = new Map(), out = new Set(known);
  for (const t of list) if (t.look?.h) (by.get(t.look.h) || by.set(t.look.h, []).get(t.look.h)).push(t);
  for (const [h, l] of by) {
    const who = new Set(l.map(t => normKey(artistParts(t.artist)[0]?.name || '')).filter(Boolean)), albums = new Set(l.map(t => t.album ? albumKeyOf(t.album) : ''));
    if (l.some(t => t.look.site && t.look.f >= FLAT) || who.size >= 3 && (albums.size > 1 || albums.has(''))) out.add(h);
  }
  return out;
}
