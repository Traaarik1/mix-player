// Карточки итогов года и ссылка на страницу песни. Сам звук никуда не отправляется.
import { pairOf } from './tone.js';
export const songLink = (site, t) => site + 'song.html#' + new URLSearchParams({ t: t.title || '', a: t.artist || '', ...(t.dzId ? { d: t.dzId } : {}), ...(t.yt ? { y: t.yt } : {}), ...(t.w ? { w: t.w } : {}) }).toString().replace(/\+/g, '%20');

export function lines(g, text, max, n) { // перенос по словам, последняя строка с многоточием
  const out = ['']; for (const w of String(text).split(/\s+/)) { const s = out.at(-1), x = s ? s + ' ' + w : w; if (!s || g.measureText(x).width <= max) out[out.length - 1] = x; else out.push(w); }
  const r = out.slice(0, n); let e = r.at(-1); const cut = out.length > n; while (e.length > 1 && g.measureText(e + (cut ? '…' : '')).width > max) e = e.slice(0, -1); r[r.length - 1] = out.length > n || e !== r.at(-1) ? e.trimEnd() + '…' : e; return r;
}
// карточка одной сторис: крупная цифра или имя; list — карточка всего года
export async function yearCard({ tone, img, over, big, under, artists, songs, facts, year }) {
  await Promise.all(['700 90px "K Onest"', '500 50px "K Onest"', '800 50px "K Unb"'].map(f => document.fonts.load(f, 'АаAa').catch(() => {})));
  const W = 1080, H = 1920, P = 90, S = W - P * 2, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), m = pairOf(tone || [24, .6, .42], 6.2, .2, .74);
  g.fillStyle = m.bg; g.fillRect(0, 0, W, H);
  const pic = (y, h) => { const k = Math.max(S / img.naturalWidth, h / img.naturalHeight), sw = S / k, sh = h / k; g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) * .22, sw, sh, P, y, S, h); };
  const bigFont = (s, max, fs) => { do { g.font = `800 ${fs}px "K Unb", sans-serif`; fs -= 6; } while (fs > 60 && Math.max(...s.split(' ').map(w => g.measureText(w).width)) > max); return fs + 6; };
  let y;
  if (artists) {
    const h = img ? 760 : 0; if (img) pic(180, h); g.fillStyle = m.ink; y = img ? 1080 : 420; g.font = '800 130px "K Unb", sans-serif'; g.fillText(year, P - 6, y);
    y += 100; const col = (x, head, list) => { g.font = '500 36px Onest, "K Onest", sans-serif'; g.fillText(head, x, y); g.font = '700 42px Onest, "K Onest", sans-serif'; list.forEach((s, i) => g.fillText(lines(g, s, 420, 1)[0], x, y + 62 + i * 60)); };
    col(P, artists[0], artists[1]); col(P + 470, songs[0], songs[1]); y += 440; facts.forEach(([h2, v], i) => { const x = P + i * 470; g.font = '500 36px Onest, "K Onest", sans-serif'; g.fillText(h2, x, y); g.font = '700 50px Onest, "K Onest", sans-serif'; lines(g, v, 430, 2).forEach((s, k) => g.fillText(s, x, y + 62 + k * 56)); });
  } else {
    // сначала меряем текст, картинке достаётся остальное: так подписи не налезают друг на друга и на «Mix»
    const F1 = '600 64px Onest, "K Onest", sans-serif', F3 = '500 54px Onest, "K Onest", sans-serif'; g.font = F1; const A = lines(g, over, S, 2);
    const fs = bigFont(big, S, 210), F2 = `800 ${fs}px "K Unb", sans-serif`; g.font = F2; const B = lines(g, big, S, 3); g.font = F3; const C = lines(g, under, S, 4);
    const need = 120 + (A.length - 1) * 76 + fs * .8 + 48 + (B.length - 1) * fs * 1.02 + fs * .24 + 66 + (C.length - 1) * 70, h = Math.min(900, H - 230 - 180 - need);
    g.fillStyle = m.ink; if (img) pic(180, h); g.fillStyle = m.ink; y = img ? 180 + h + 120 : 780;
    g.font = F1; A.forEach((s, k) => g.fillText(s, P, y + k * 76)); y += (A.length - 1) * 76 + 48 + fs * .8;
    g.font = F2; B.forEach((s, k) => g.fillText(s, P - 6, y + k * fs * 1.02)); y += (B.length - 1) * fs * 1.02 + fs * .24 + 66;
    g.font = F3; C.forEach((s, k) => g.fillText(s, P, y + k * 70));
  }
  g.fillStyle = m.ink; g.font = '800 46px "K Unb", sans-serif'; g.fillText('Mix', P, H - 110); return c;
}
