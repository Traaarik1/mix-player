// Тема «Караоке»: главный на экране текст. У каждой строки своя раскладка, шрифт и размер, одинаковых подряд нет.
// Спетое слово светлое, остальные бледные, текущее закрашивается по мере пения. Текст тянут пальцем, и песня едет за ним.
import more from './kstyles.js';
import { weave } from './cloth.js';
import { pairOf, fallback, seen, css, colorOf } from './tone.js';
const F = {
  tall: ['"K Sofia"', 900, .7, .02, 1], wide: ['"K Unb"', 800, .73, .2], ital: ['"K Play"', 700, .74, .24, 0, 'italic'], hand: ['"K Cav"', 700, .66, .3],
  slab: ['"K Dela"', 400, .8, .2], dots: ['"K Hand"', 600, .62, .16, 1], brush: ['"K Lob"', 400, .74, .24], thin: ['"K Unb"', 300, .73, .2], text: ['Onest', 700, .7, .2],
  mono1: ['"K mono1"', 400, .7, .1, 1], press: ['"K press"', 400, .8, .1], pacif: ['"K pacif"', 400, .8, .35], amat: ['"K amat"', 700, .75, .1, 1], poir: ['"K poir"', 400, .7, .25], marck: ['"K marck"', 400, .65, .3], jet: ['"K jet"', 700, .73, .22], corm: ['"K corm"', 500, .63, .28, 0, 'italic'],
  wet: ['"K wet"', 400, .7, .2], glit: ['"K glit"', 400, .7, .2], bals: ['"K bals"', 700, .72, .22], ramp: ['"K ramp"', 400, .8, .2], tekt: ['"K tekt"', 800, .7, .2, 1], yes: ['"K yes"', 400, .7, .25], stal: ['"K stal"', 400, .75, .1], shan: ['"K shan"', 700, .72, .24], russo: ['"K russo"', 400, .7, .2], kelly: ['"K kelly"', 400, .7, .2], bub: ['"K bub"', 400, .7, .2], comf: ['"K comf"', 700, .75, .22], neu: ['"K neu"', 400, .7, .25], train: ['"K train"', 400, .8, .1],
}; // [семейство, жирность, высота букв, хвосты вниз, заглавными, наклон]
let cx = document.createElement('canvas').getContext('2d');
const font = (k, s) => `${F[k][5] || ''} ${F[k][1]} ${s}px ${F[k][0]}, Onest, sans-serif`;
const up = (k, t) => F[k][4] ? t.toUpperCase() : t;
const wide = (k, t) => { /* ширина при размере 1px */ cx.font = font(k, 100); return cx.measureText(up(k, t)).width / 100; };
const sum = a => a.reduce((x, y) => x + y, 0), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// слова по строкам, чтобы самая длинная строка была как можно короче
function split(ws, n) {
  const N = ws.length; n = Math.min(n, N); let T = [...Array(n + 1)].map(() => Array(N + 1).fill(1e9)), C = [...Array(n + 1)].map(() => Array(N + 1).fill(0)); T[0][0] = 0;
  for (let r = 1; r <= n; r++) for (let j = r; j <= N; j++) for (let i = r - 1; i < j; i++) { const c = Math.max(T[r - 1][i], sum(ws.slice(i, j)) + .28 * (j - i - 1)); if (c < T[r][j]) { T[r][j] = c; C[r][j] = i; } }
  const out = []; for (let r = n, j = N; r; r--) { out.unshift([C[r][j], j]); j = C[r][j]; } return out;
}
// ровный абзац: подбираем число строк, при котором буквы самые крупные
function para(L, k, W, H, lh, max, al, pad = 0) {
  const w = L.map(x => wide(k, x.w) + pad), sp = wide(k, 'n n') - wide(k, 'nn'); let b = null;
  for (let n = 1; n <= Math.min(9, w.length); n++) { const rows = split(w, n), m = Math.max(...rows.map(([i, j]) => sum(w.slice(i, j)) + sp * (j - i - 1))), fs = Math.min(W / m, H / (n * lh), max); if (!b || fs > b.fs * 1.02) b = { fs, rows }; }
  const { fs, rows } = b, out = [];
  rows.forEach(([i, j], r) => { const rw = (sum(w.slice(i, j)) + sp * (j - i - 1)) * fs; let x = al === 'c' ? (W - rw) / 2 : al === 'r' ? W - rw : 0; for (let q = i; q < j; q++) { out.push({ i: q, x, y: r * lh * fs, fs, w: w[q] * fs }); x += (w[q] + sp) * fs; } });
  return { ws: out, h: rows.length * lh * fs, fs };
}
// ---------- раскладки: (слова, ширина, высота, случайное число) → места слов ----------
const S = {
  // высота слова: сколько его поют
  hold: { k: 'tall', ok: n => n >= 2 && n <= 9, f(L, W, H) {
    const w = L.map(x => wide('tall', x.w)), rows = split(w, L.length <= 4 && W < H ? L.length : Math.max(2, Math.round(L.length / (W > H ? 2.6 : 1.7)))), g = 10;
    let hs = rows.map(([i, j]) => { const rw = sum(w.slice(i, j)) + .2 * (j - i - 1), n = W / rw * F.tall[2]; return clamp(sum(L.slice(i, j).map(x => x.d)) * H / (sum(L.map(x => x.d)) || 1), n * .62, n * 2.6); });
    const z = Math.min(1, (H - g * (rows.length - 1)) / sum(hs)); hs = hs.map(h => h * z); let y = (H - sum(hs) - g * (rows.length - 1)) / 2; const out = [];
    rows.forEach(([i, j], r) => { const rw = sum(w.slice(i, j)) + .2 * (j - i - 1), fs = hs[r] / F.tall[2], sx = W / (rw * fs); let x = 0; for (let q = i; q < j; q++) { out.push({ i: q, x, y: y - fs * .15, fs, sx, w: w[q] * fs * sx, h: hs[r], cap: 1 }); x += (w[q] + .2) * fs * sx; } y += hs[r] + g; });
    return out; } },
  // лесенка: каждое слово ниже и правее
  stairs: { k: 'wide', ok: (n, m) => n >= 2 && n <= 6 && m <= 12, f(L, W, H) {
    const w = L.map(x => wide('wide', x.w)), fs = Math.min(W * .86 / Math.max(...w), H / (L.length * 1.16), Math.max(92, W * .11)), h = L.length * 1.16 * fs, y0 = (H - h) / 2;
    return w.map((v, i) => ({ i, x: (W - v * fs) * (L.length > 1 ? i / (L.length - 1) : 0), y: y0 + i * 1.16 * fs, fs, w: v * fs })); } },
  // спокойная строка с засечками по центру
  quote: { k: 'ital', ok: n => n >= 3, f(L, W, H) { const p = para(L, 'ital', W, H * .82, 1.2, Math.max(76, W * .1), 'c'); return p.ws.map(a => ({ ...a, y: a.y + (H - p.h) / 2 })); } },
  // от руки, с наклоном
  note: { k: 'hand', rot: -6, ok: n => n >= 2, f(L, W, H) { const p = para(L, 'hand', W * .94, H * .74, .98, 112, 'l'); return p.ws.map(a => ({ ...a, x: a.x + W * .03, y: a.y + (H - p.h) / 2 })); } },
  // плиты: каждая строка на всю ширину, слово в своей плашке
  slabs: { k: 'slab', box: 1, ok: (n, m) => n >= 2 && n <= 9, f(L, W, H) {
    const pad = .5, w = L.map(x => wide('slab', x.w) + pad), g = 6; let best;
    for (let n = 1; n <= Math.min(7, w.length); n++) { const rows = split(w, n), f = rows.map(([i, j]) => Math.min((W - g * (j - i - 1)) / sum(w.slice(i, j)), 96)), h = sum(f) * 1.34 + g * (n - 1), a = h > H ? -h : h; if (!best || a > best.a) best = { rows, f, h, a }; }
    const z = Math.min(1, H / best.h); let y = (H - best.h * z) / 2; const out = [];
    best.rows.forEach(([i, j], r) => { const fs = best.f[r] * z, ex = ((W - g * (j - i - 1)) - sum(w.slice(i, j)) * fs) / (j - i); let x = 0; for (let q = i; q < j; q++) { const bw = w[q] * fs + ex; out.push({ i: q, x, y, fs, w: bw, bh: fs * 1.34 }); x += bw + g; } y += fs * 1.34 + g; }); return out; } },
  // первое слово стоит вдоль края, остальные рядом
  spine: { k: 'wide', ok: (n, m, L) => n >= 3 && n <= 8 && L[0].w.length >= 3 && L[0].w.length <= 11, f(L, W, H) {
    const a = wide('wide', L[0].w), fs = Math.min(H * .94 / a, W * .3), side = fs * 1.12, p = para(L.slice(1), 'wide', W - side - 12, H * .94, 1.18, Math.max(78, W * .1), 'l'), hh = Math.max(p.h, a * fs), y0 = (H - hh) / 2;
    return [{ i: 0, x: 0, y: y0 + a * fs, fs, w: a * fs, rot: -90 }, ...p.ws.map(b => ({ ...b, i: b.i + 1, x: b.x + side + 12, y: b.y + y0 + hh - p.h }))]; } },
  // огоньки табло, выключка по левому краю
  board: { k: 'dots', ok: n => n >= 2, f(L, W, H) { const p = para(L, 'dots', W, H * .9, L.some(x => /[ÁÉÍÓÚÑÜЙЁ]/i.test(x.w)) ? .98 : .84, 150, 'l'); return p.ws.map(a => ({ ...a, y: a.y + (H - p.h) / 2 })); } },
  // короткая строка звучит эхом: одна живая, остальные контуром
  echo: { k: 'tall', short: 1, ok: (n, m, L) => n <= 4 && sum(L.map(x => x.w.length)) <= 17, f(L, W, H) {
    const w = L.map(x => wide('tall', x.w)), rw = sum(w) + .2 * (w.length - 1), fs = Math.min(W / rw, H / .8 / 2), n = clamp(Math.floor(H / (fs * .8)), 2, 6), sx = Math.min(1.9, W / (rw * fs)), y0 = (H - n * fs * .8) / 2, out = [], live = n > 3 ? 1 : 0;
    for (let r = 0; r < n; r++) { let x = (W - rw * fs * sx) / 2; for (let q = 0; q < w.length; q++) { out.push({ i: q, x, y: y0 + r * fs * .8 - fs * .1, fs, sx, w: w[q] * fs * sx, ghost: r !== live, cap: 1 }); x += (w[q] + .2) * fs * sx; } } return out; } },
  // тихая мелкая строка внизу большого пустого поля
  hush: { k: 'thin', ok: n => n >= 3, f(L, W, H) { const p = para(L, 'thin', W * .82, H * .5, 1.36, Math.max(30, W * .05), 'l'); return p.ws.map(a => ({ ...a, y: a.y + H - p.h - H * .08 })); } },
  // кисть: слова то крупнее, то мельче
  swing: { k: 'brush', ok: n => n >= 2 && n <= 8, f(L, W, H) {
    const w = L.map(x => wide('brush', x.w)), rows = split(w, clamp(Math.round(L.length / (W > H ? 2.4 : 1.5)), 2, 5)); let y = 0; const out = [], mx = [1, .56, .82, .5, .95];
    rows.forEach(([i, j], r) => { const rw = sum(w.slice(i, j)) + .24 * (j - i - 1), fs = Math.min(W / rw * (r % 2 ? .66 : 1), 190 * mx[r % 5]); let x = r % 2 ? W - rw * fs : 0; for (let q = i; q < j; q++) { out.push({ i: q, x, y, fs, w: w[q] * fs }); x += (w[q] + .24) * fs; } y += fs * 1.12; });
    const z = Math.min(1, H / y); return out.map(a => ({ ...a, x: a.x * z + W * (1 - z) / 2, y: a.y * z + (H - y * z) / 2, fs: a.fs * z, w: a.w * z })); } },
};
// ---------- ещё десять: здесь меняется не только шрифт, но и то, как показано текущее слово ----------
// extra(сцена, места, слова, {W, H, on, prev}) дорисовывает своё и возвращает движения [элемент, кадры] по времени строки
const mid = p => p.x + p.w / 2, div = (cls, css = '') => { const e = document.createElement('div'); e.className = cls; e.style.cssText = css; return e; };
const spans = ws => { const t0 = ws[0].t, all = ws.at(-1).t - t0 + ws.at(-1).d * .92, at = t => clamp((t - t0) / all, 0, 1); return ws.map(x => [at(x.t), at(x.t + x.d * .92)]); };
const MIX = ['slab', 'tall', 'ital', 'wide', 'dots', 'text'];
Object.assign(S, {
  // бегущая лента: поющееся слово всегда посередине, соседние ряды едут навстречу
  tape: { k: 'tall', ok: (n, m) => n >= 3 && m <= 11, f(L, W, H) {
    const w = L.map(x => wide('tall', x.w)), fs = Math.min(W * .94 / Math.max(...w), H * .62), n = clamp(Math.floor(H / (fs * .86)), 1, 5), rows = n % 2 ? n : n - 1, y0 = (H - rows * fs * .86) / 2, out = [];
    for (let q = 0; q < rows; q++) { let x = 0; for (let i = 0; i < w.length; i++) { out.push({ i, x, y: y0 + q * fs * .86 - fs * .07, fs, w: w[i] * fs, ghost: q !== (rows - 1) / 2, row: q }); x += (w[i] + .22) * fs; } } return out; },
    extra(el, P, ws, { W, on }) { const T = spans(ws), res = [], els = [...el.children], by = {}; P.forEach((p, n) => (by[p.row] ??= []).push([p, els[n]]));
      for (const row of Object.values(by)) { const b = div('ktape'); el.append(b); for (const [, e] of row) b.append(e); const live = !row[0][0].ghost, X = row.map(([p]) => W / 2 - mid(p)), go = live ? X : X.map((_, i) => X[X.length - 1 - i]); b.style.transform = `translateX(${go[0]}px)`;
        if (on) { const kf = []; go.forEach((x, i) => { kf.push({ offset: T[i][0], transform: `translateX(${x}px)` }); const n = T[i + 1]?.[0]; if (n != null) kf.push({ offset: Math.max(T[i][0], n - Math.min(.09, (n - T[i][0]) * .4)), transform: `translateX(${x}px)`, easing: 'ease-in-out' }); }); if (kf.at(-1).offset < 1) kf.push({ ...kf.at(-1), offset: 1 }); res.push([b, kf]); } }
      return res; } },
  // по одному слову на весь экран, вся строка мелко внизу
  flash: { k: 'wide', ok: (n, m) => n >= 2 && n <= 7 && m <= 12, f(L, W, H) {
    const p = para(L, 'text', W, H * .2, 1.3, Math.max(20, W * .034), 'c'), top = H - p.h - H * .05;
    return [...L.map((x, i) => { const v = wide('wide', x.w), fs = Math.min(W / v, H * .5, W * .46); return { i, x: (W - v * fs) / 2, y: (top - fs) / 2, fs, w: v * fs, cls: 'kone' }; }), ...p.ws.map(a => ({ ...a, k: 'text', y: a.y + top }))]; },
    extra(el, P, ws, { on }) { const T = spans(ws), e = [...el.querySelectorAll('.kone')]; e[0].style.opacity = 1; if (!on || e.length < 2) return [];
      return e.map((x, i) => { const a = T[i][0], b = T[i + 1]?.[0] ?? 1, k = []; if (i) k.push({ offset: 0, opacity: 0 }, { offset: a, opacity: 0 }); k.push({ offset: a, opacity: 1 }, { offset: b, opacity: 1 }); if (T[i + 1]) k.push({ offset: b, opacity: 0 }, { offset: 1, opacity: 0 }); return [x, k]; }); } },
  // титры уходят вдаль, текущая строка приближается
  crawl: { k: 'tall', ok: n => n >= 5, f(L, W, H) { const p = para(L, 'tall', W * .96, H * (W > H ? .74 : 1.1), .94, W * .3, 'c'); return p.ws.map(a => ({ ...a, x: a.x + W * .02, y: a.y + H - p.h })); } },
  // буквы, вырезанные из разных журналов
  ransom: { k: 'mix', box: 1, ok: (n, m, L) => m <= 10 && n <= 7 && sum(L.map(x => x.w.length)) <= 34, f(L, W, H) {
    const w = L.map(x => [...x.w].length * .84); let b = null; for (let n = 1; n <= Math.min(7, w.length); n++) { const rows = split(w, n), m = Math.max(...rows.map(([i, j]) => sum(w.slice(i, j)) + .4 * (j - i - 1))), fs = Math.min(W * .96 / m, H * .94 / (n * 1.3), 120); if (!b || fs > b.fs) b = { fs, rows }; }
    const { fs, rows } = b, y0 = (H - rows.length * 1.3 * fs) / 2, out = [];
    rows.forEach(([i, j], r) => { let x = (W - (sum(w.slice(i, j)) + .4 * (j - i - 1)) * fs) / 2; for (let q = i; q < j; q++) { const cs = [...L[q].w]; cs.forEach((ch, n) => { const z = q * 5 + n * 3 + n * n, k = MIX[z % MIX.length], big = z % 4 !== 1, s = big ? ch.toUpperCase() : ch.toLowerCase(), g = Math.min(.74, .7 / Math.max(.5, wide(k, s))); out.push({ i: q, t: s, k, a: n / cs.length, b: (n + 1) / cs.length, x: x + .02 * fs, y: y0 + r * 1.3 * fs + (z % 3 - 1) * fs * .05, fs: g * fs, w: .8 * fs, bh: fs * (1.06 + z % 3 * .05), rot: (z * 7 % 11) - 5, cls: 'kcut kv' + z % 3 }); x += .84 * fs; }); x += .4 * fs; } }); return out; } },
  // переписка: прошлая строка слева, эту пишут прямо сейчас
  chat: { k: 'text', ok: n => n >= 2, f(L, W, H) { const p = para(L, 'text', W * .72, H * .6, 1.24, Math.max(34, W * .06), 'l'), w = Math.max(...p.ws.map(a => a.x + a.w)), pad = p.fs * .62; return p.ws.map(a => ({ ...a, x: a.x + W - w - pad, y: a.y + (H - p.h) / 2 + H * .06 + p.fs * .12, bub: [W - w - pad * 2, (H - p.h) / 2 + H * .06 - pad * .8, w + pad * 2, p.h + pad * 1.6] })); },
    extra(el, P, ws, { H, prev }) { const [x, y, w, h] = P[0].bub, fs = P[0].fs; el.prepend(div('kbub', `left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${fs * .75}px ${fs * .75}px ${fs * .16}px ${fs * .75}px`));
      if (prev) { const o = div('kbub kold', `left:0;bottom:${H - y + 12}px;font-size:${Math.max(16, fs * .56)}px;border-radius:${fs * .6}px ${fs * .6}px ${fs * .6}px ${fs * .14}px`), s = document.createElement('span'); s.textContent = prev; o.append(s); el.prepend(o); } return []; } },
  // мячик скачет по словам
  ball: { k: 'hand', ok: n => n >= 3 && n <= 12, f(L, W, H) { const p = para(L, 'hand', W * .96, H * .92, 1.6, Math.max(84, W * .11), 'c'); return p.ws.map(a => ({ ...a, x: a.x + W * .02, y: a.y + (H - p.h) / 2 + p.fs * .5 })); },
    extra(el, P, ws, { on }) { const T = spans(ws), s = P[0].fs * .24, at = p => [mid(p) - s / 2, p.y + P[0].fs * .1 - s], tr = ([x, y]) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`, b = div('kball', `width:${s}px;height:${s}px;transform:${tr(at(P[0]))}`); el.append(b); if (!on) return []; const kf = [];
      P.forEach((p, i) => { const a = at(p), n = P[i + 1]; kf.push({ offset: T[i][0], transform: tr(a), easing: 'cubic-bezier(.2,.7,.5,1)' }); if (n) { const c = at(n), o = (T[i][0] + T[i + 1][0]) / 2; kf.push({ offset: o, transform: tr([(a[0] + c[0]) / 2, Math.min(a[1], c[1]) - P[0].fs * .42]), easing: 'cubic-bezier(.5,0,.8,.3)' }); } else kf.push({ offset: 1, transform: tr(a) }); }); return [[b, kf]]; } },
  // конспект: по строке идёт маркер
  marker: { k: 'text', ok: n => n >= 4, f(L, W, H) { const p = para(L, 'text', W * .94, H * .86, 1.34, Math.max(46, W * .078), 'l'); return p.ws.map((a, n) => ({ ...a, x: a.x + W * .02, y: a.y + (H - p.h) / 2, cls: n % 2 ? 'km2' : '' })); } },
  // нарастание: каждое слово крупнее прошлого
  grow: { k: 'ital', ok: (n, m, L) => n >= 3 && n <= 6 && L.at(-1).w.length <= 11, f(L, W, H) { const w = L.map(x => wide('ital', x.w)), n = L.length; let fs = w.map((v, i) => 1.42 ** i); const z = Math.min(...fs.map((f, i) => W * .98 / (w[i] * f)), H * .98 / (sum(fs) * 1.02)); fs = fs.map(f => Math.max(f * z, Math.min(24, W * .98 / Math.max(...w)))); let y = (H - sum(fs) * 1.02) / 2;
    return fs.map((f, i) => { const o = { i, x: i / Math.max(1, n - 1) * (W * .98 - w[i] * f) * .5, y, fs: f, w: w[i] * f }; y += f * 1.02; return o; }); } },
  // буквы качаются на волне
  surf: { k: 'wide', ok: (n, m) => n >= 2 && m <= 13, f(L, W, H) { const p = para(L, 'wide', W * .96, H * .84, 1.72, Math.max(58, W * .085), 'c'), fs = p.fs, len = Math.min(W, fs * 9), am = fs * .3, out = [];
    for (const a of p.ws) { const cs = [...L[a.i].w]; cs.forEach((ch, n) => { const x = a.x + wide('wide', cs.slice(0, n).join('')) * fs, w = wide('wide', ch) * fs, u = (x + w / 2) / len * Math.PI * 2 + a.y / fs; out.push({ i: a.i, t: ch, a: n / cs.length, b: (n + 1) / cs.length, x: x + W * .02, y: a.y + (H - p.h) / 2 + fs * .36 + Math.sin(u) * am, fs, w, rot: Math.atan(Math.cos(u) * am * Math.PI * 2 / len) * 57.3, cls: 'kmid' }); }); } return out; } },
  // краска стекает сверху вниз, буквы под ней меняют цвет
  flood: { k: 'slab', nofill: 1, ok: (n, m) => n >= 2 && n <= 6 && m <= 12, f(L, W, H) { const w = L.map(x => wide('slab', x.w)), rh = Math.min(H / L.length, W * .4), y0 = (H - rh * L.length) / 2; return w.map((v, i) => { const fs = Math.min(W * .98 / v, rh * .84), sx = Math.min(1.35, W * .98 / (v * fs)); return { i, x: (W - v * fs * sx) / 2, y: y0 + rh * i + (rh - fs) / 2, fs, sx, w: v * fs * sx, rh, y0 }; }); },
    extra(el, P, ws, { H, on }) { const T = spans(ws), f = div('kflood'); for (const e of [...el.children]) f.append(e.cloneNode(true)); el.append(f); if (!on) return []; const { rh, y0 } = P[0], cl = y => ({ clipPath: `inset(0 -60px ${(H - y).toFixed(1)}px -60px)` }), kf = [];
      P.forEach((p, i) => { kf.push({ offset: T[i][0], ...cl(i ? y0 + rh * i : 0) }); kf.push({ offset: T[i][1], ...cl(i === P.length - 1 ? H : y0 + rh * (i + 1)) }); }); if (kf.at(-1).offset < 1) kf.push({ ...kf.at(-1), offset: 1 }); return [[f, kf]]; } },
});
// ---------- ещё тридцать: act это движение слова в тот миг, когда его поют ----------
const PA = (k, o = {}) => ({ k, act: o.act, rot: o.rot, ok: o.ok || (n => n >= 2), f(L, W, H) { const p = para(L, k, W * (o.w || 1), H * (o.h || .94), o.lh || 1.15, Math.max(o.max || 90, W * (o.mw || .12)), o.al || 'l'); return p.ws.map(a => ({ ...a, x: a.x + W * (1 - (o.w || 1)) / 2, y: a.y + (H - p.h) / 2 })); } });
// слово на строку: размеры общие, места решает put
const ROWS = (k, W, H, L, lh, part = 1) => { const w = L.map(x => wide(k, x.w)), fs = Math.min(W * part / Math.max(...w), H / (L.length * lh), Math.max(130, W * .16)); return { w, fs, y: i => (H - fs * lh * L.length) / 2 + i * fs * lh + fs * (lh - 1) / 2 }; };
const letters = (p, L, k, fn) => p.flatMap(a => { const cs = [...up(k, L[a.i].w)]; return cs.map((ch, n) => ({ ...a, t: ch, a: n / cs.length, b: (n + 1) / cs.length, x: a.x + wide(k, cs.slice(0, n).join('')) * a.fs, w: wide(k, ch) * a.fs, cls: 'kmid', ...fn?.(n, cs) })); });
const few = (a, b, m = 12) => (n, x) => n >= a && n <= b && x <= m;
const rect = (cls, x, y, w, h, css = '') => div(cls, `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;${css}`);
const rowsOf = P => Object.values(P.reduce((m, p) => ((m[Math.round(p.y)] ??= []).push(p), m), {}));
const neg = el => { const f = div('kneg'); for (const e of [...el.children]) f.append(e.cloneNode(true)); el.append(f); return f; }; // копия строки в обратных цветах
const jump = (T, F) => { const kf = []; F.forEach((s, i) => { kf.push({ offset: T[i][0], ...s }); const n = T[i + 1]?.[0]; kf.push({ offset: n == null ? 1 : Math.max(T[i][0], n - Math.min(.05, (n - T[i][0]) * .4)), ...s, easing: 'ease-in-out' }); }); return kf; };
const caret = (el, P, ws, on, cls) => { const e = div('kcaret ' + cls, `width:${P[0].fs * .5}px;height:${P[0].fs * .95}px;transform:translate(${P[0].x}px,${P[0].y}px)`); el.append(e); if (!on) return []; const T = spans(ws), kf = []; P.forEach((p, i) => { const n = [...ws[p.i].w].length; for (let q = 0; q <= n; q++) { const o = T[i][0] + (T[i][1] - T[i][0]) * q / n; kf.push({ offset: Math.min(1, o), transform: `translate(${(p.x + p.w * q / n).toFixed(1)}px,${p.y.toFixed(1)}px)`, easing: 'steps(1, end)' }); } }); if (kf.at(-1).offset < 1) kf.push({ ...kf.at(-1), offset: 1 }); return [[e, kf]]; };
const shake = (el, ws, on, d) => on ? [[el, spans(ws).flatMap(([a, b]) => { const s = Math.min(.05, (b - a) * .5); return [[0, 0, 0], [.25, d, -d], [.5, -d, d * .6], [.75, d * .5, d], [1, 0, 0]].map(([k, x, y]) => ({ offset: Math.min(1, a + s * k), translate: `${x}px ${y}px` })); })]] : [];
Object.assign(S, {
  mirror: { k: 'corm', act: 'fade', ok: n => n >= 2, f(L, W, H) { const p = para(L, 'corm', W, H * .5, 1.02, Math.max(84, W * .13), 'c'); return p.ws.map(a => ({ ...a, y: a.y + H * .54 - p.h })); }, extra(el, P, ws, { H }) { const m = div('kmir', `transform-origin:0 ${H * .55}px`); for (const e of [...el.children]) { const n = e.cloneNode(true); n.querySelector('.kfill')?.remove(); n.removeAttribute('data-i'); m.append(n); } el.append(m); return []; } },
  poles: { k: 'mono1', act: 'drop', ok: few(2, 5, 9), f(L, W, H) { const m = Math.max(...L.map(x => [...x.w].length)), cw = W / L.length, fs = Math.min(H * .98 / (m * .92), cw / .98, 110), g = Math.min(cw, fs * 1.5), x0 = (W - g * L.length) / 2; return L.flatMap((x, i) => { const cs = [...x.w.toUpperCase()], y0 = (H - m * .92 * fs) / 2 + (i % 2) * (m - cs.length) * .92 * fs; return cs.map((ch, n) => { const w = wide('mono1', ch) * fs; return { i, t: ch, a: n / cs.length, b: (n + 1) / cs.length, x: x0 + g * i + (g - w) / 2, y: y0 + n * .92 * fs, fs, w }; }); }); } },
  orbit: { k: 'yes', ks: ['yes', 'text'], ok: (n, m, L) => n >= 4 && m <= 12 && sum(L.map(x => x.w.length)) <= 60, f(L, W, H) { const R = Math.min(W, H) / 2 * .99, tw = sum(L.map(x => wide('text', x.w))) + .5 * L.length, fs = clamp(R * 5.6 / tw, 15, R * .2), r = R - fs * .6, sp = Math.min(.5 + (Math.PI * 2 * r / fs - tw) / L.length, 1.6), cx0 = W / 2, cy = H / 2, out = [], all = tw + (sp - .5) * L.length; let u = -Math.PI / 2 - all * fs / r / 2;
    L.forEach((x, i) => { const v = wide('yes', x.w), f = Math.min((r - fs) * 1.72 / v, R * .56); out.push({ i, x: cx0 - v * f / 2, y: cy - f * .55, fs: f, w: v * f, cls: 'kone' }); });
    L.forEach((x, i) => { const cs = [...x.w]; cs.forEach((ch, n) => { const w = wide('text', ch) * fs, an = u + w / r / 2; out.push({ i, t: ch, k: 'text', a: n / cs.length, b: (n + 1) / cs.length, x: cx0 + Math.cos(an) * r - w / 2, y: cy + Math.sin(an) * r - fs / 2, fs, w, rot: an * 57.2958 + 90, cls: 'kturn' }); u += w / r; }); u += sp * fs / r; }); return out; }, extra(...a) { return S.flash.extra(...a); } },
  slope: { k: 'tekt', act: 'slide', ok: few(2, 6), f(L, W, H) { const R = ROWS('tekt', W, H * .74, L, 1.02, .8); return L.map((x, i) => ({ i, x: W * .08 + (W * .84 - R.w[i] * R.fs) * (i % 2 ? .75 : .25), y: H * .13 + R.y(i), fs: R.fs, w: R.w[i] * R.fs })); } },
  tiles: { k: 'kelly', act: 'flip', box: 1, ok: few(2, 7, 9), f(L, W, H) { const m = Math.max(...L.map(x => [...x.w].length)), c = Math.min(W / m, H / L.length, 96), x0 = (W - c * m) / 2, y0 = (H - c * L.length) / 2; return L.flatMap((x, i) => { const cs = [...x.w.toUpperCase()], o = i % 2 ? m - cs.length : 0; return cs.map((ch, n) => ({ i, t: ch, a: n / cs.length, b: (n + 1) / cs.length, x: x0 + (n + o) * c + 1.5, y: y0 + i * c + 1.5, fs: c * .72, w: c - 3, bh: c - 3, cls: 'ktile' })); }); } },
  pong: { k: 'stal', act: 'slide', ok: few(2, 7, 11), f(L, W, H) { const R = ROWS('stal', W, H * .96, L, 1.3, .86); return L.map((x, i) => ({ i, x: i % 2 ? W - R.w[i] * R.fs : 0, y: R.y(i), fs: R.fs, w: R.w[i] * R.fs })); } },
  hall: { k: 'tall', act: 'snap', ok: few(3, 6, 11), f(L, W, H) { const two = W > H * 1.3, n = two ? Math.ceil(L.length / 2) : L.length, rh = Math.min(H / n, W * .34), y0 = (H - rh * n) / 2; return L.map((x, i) => { const alone = !two || (i === L.length - 1 && !(i % 2)), cw = alone ? W * .97 : W * .485, v = wide('tall', x.w), fs = Math.min(rh * 1.06, cw / v), sx = Math.min(two ? 2.4 : 1.5, cw / (v * fs)), w = v * fs * sx; return { i, x: i % 2 ? W - w : 0, y: y0 + rh * (two ? i >> 1 : i) + (rh - fs) / 2, fs, sx, w, cls: i % 2 ? 'kwr' : 'kwl' }; }); } },
  torch: { k: 'wide', ok: n => n >= 3, f(L, W, H) { const p = para(L, 'wide', W * .94, H * .8, 1.5, Math.max(54, W * .075), 'l'); return p.ws.map(a => ({ ...a, x: a.x + W * .03, y: a.y + (H - p.h) / 2 + p.fs * .25 })); }, extra(el, P, ws, { on }) { const f = neg(el), c = P.map(p => ({ clipPath: `circle(${Math.max(p.w * .56, p.fs * .85).toFixed(1)}px at ${(mid(p)).toFixed(1)}px ${(p.y + p.fs * .52).toFixed(1)}px)` })); f.style.clipPath = c[0].clipPath; return on ? [[f, jump(spans(ws), c)]] : []; } },
  frame: { k: 'neu', act: 'snap', ok: n => n >= 3, f(L, W, H) { const p = para(L, 'neu', W * .94, H * .9, 1.28, Math.max(84, W * .11), 'c'); return p.ws.map(a => ({ ...a, x: a.x + W * .03, y: a.y + (H - p.h) / 2 + p.fs * .14, W, H })); }, extra(el, P, ws, { W, H, on }) { const f = neg(el), c = P.map(p => ({ clipPath: `inset(${(p.y - p.fs * .06).toFixed(1)}px ${(W - p.x - p.w - p.fs * .14).toFixed(1)}px ${(H - p.y - p.fs * 1.1).toFixed(1)}px ${(p.x - p.fs * .14).toFixed(1)}px)` })); f.style.clipPath = c[0].clipPath; return on ? [[f, jump(spans(ws), c)]] : []; } },
  list: { k: 'yes', ok: few(3, 8, 13), f(L, W, H) { const R = ROWS('yes', W, H * .98, L, 1.22, .8); return L.map((x, i) => ({ i, x: W * .18, y: R.y(i), fs: R.fs, w: R.w[i] * R.fs })); }, extra(el, P) { P.forEach((p, i) => { const e = div('knum', `left:0;top:${p.y}px;height:${p.fs}px;font-size:${clamp(p.fs * .36, 13, 30)}px`); e.textContent = i + 1; el.append(e); }); return []; } },
  initial: { k: 'corm', ks: ['corm', 'yes'], ok: (n, m, L) => n >= 4 && /^\p{L}{2}/u.test(L[0].w), f(L, W, H) { const c = L[0].w[0].toUpperCase(), v = wide('yes', c), f0 = Math.min(W * .4 / v, H * .72, 300), w0 = v * f0, x0 = w0 + W * .04, p = para([{ w: L[0].w.slice(1) }, ...L.slice(1)], 'corm', W - x0, H * .9, 1.06, Math.max(66, W * .085), 'l'), y0 = (H - Math.max(p.h, f0)) / 2, k = 1 / L[0].w.length;
    return [{ i: 0, t: c, k: 'yes', a: 0, b: k, x: 0, y: y0, fs: f0, w: w0 }, ...p.ws.map(a => ({ ...a, ...(a.i ? {} : { t: L[0].w.slice(1), a: k, b: 1 }), x: a.x + x0, y: a.y + y0 + Math.max(0, (f0 - p.h) / 2) }))]; } },
  extrude: { ...PA('russo', { lh: 1.12, w: .93, al: 'c', ok: few(2, 8), mw: .15, max: 104 }) },
  poster: { k: 'mix2', ks: ['slab', 'tall', 'ital', 'mono1', 'brush'], ok: (n, m) => n >= 4 && n <= 10 && m <= 13, f(L, W, H) { const K = ['slab', 'tall', 'ital', 'mono1', 'brush'], rows = split(L.map(x => x.w.length + 0), clamp(Math.round(L.length / 1.6), 2, 5)); let y = 0; const out = []; rows.forEach(([i, j], q) => { const k = K[(q + L.length) % 5], w = L.slice(i, j).map(x => wide(k, x.w)), rw = sum(w) + .28 * (j - i - 1), fs = Math.min(W / rw, H * .42), sx = Math.min(1.25, W / (rw * fs)); let x = (W - rw * fs * sx) / 2; for (let n = i; n < j; n++) { out.push({ i: n, k, x, y, fs, sx, w: w[n - i] * fs * sx }); x += (w[n - i] + .28) * fs * sx; } y += fs * 1.02; });
    const z = Math.min(1, H / y); return out.map(a => ({ ...a, x: a.x * z + W * (1 - z) / 2, y: a.y * z + (H - y * z) / 2, fs: a.fs * z, w: a.w * z })); } },
  search: { k: 'text', act: 'type', ok: (n, m, L) => n >= 2 && sum(L.map(x => x.w.length + 1)) <= 25, f(L, W, H) { const w = L.map(x => wide('text', x.w)), sp = .28, rw = sum(w) + sp * (w.length - 1), fs = Math.min((W - 8) / (rw + 2.9), 58); let x = (W - (rw + 2.9) * fs) / 2 + fs * 1.9; return w.map((v, i) => { const o = { i, x, y: H * .42 - fs / 2, fs, w: v * fs, bw: (rw + 2.9) * fs }; x += (v + sp) * fs; return o; }); }, extra(el, P, ws, { W, H, on, prev }) { const fs = P[0].fs, x = (W - P[0].bw) / 2, b = rect('kpill', x, H * .42 - fs * 1.05, P[0].bw, fs * 2.1); b.innerHTML = `<svg viewBox="0 0 24 24" style="width:${fs * .9}px;left:${fs * .62}px"><path d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5 21 21" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>`; el.prepend(b); if (prev) { const s = div('kwas', `left:${x + fs * 1.9}px;top:${H * .42 + fs * 1.5}px;max-width:${W - x - fs * 2}px;font-size:${clamp(fs * .6, 15, 26)}px`); s.textContent = prev; el.append(s); } return caret(el, P, ws, on, 'kthin'); } },
  caption: { k: 'comf', act: 'pop', neg: 1, ok: n => n >= 2, f(L, W, H) { const p = para(L, 'comf', W * .88, H * .8, 1.5, Math.max(52, W * .075), 'c'); return p.ws.map(a => ({ ...a, x: a.x + W * .06, y: a.y + (H - p.h) / 2 + p.fs * .25 })); }, extra(el, P) { for (const q of rowsOf(P)) { const f = q[0].fs, x = q[0].x - f * .36, e = q.at(-1); el.prepend(rect('kbub', x, q[0].y - f * .22, e.x + e.w + f * .36 - x, f * 1.46, `border-radius:${f * .3}px`)); } return []; } },
  term: { k: 'jet', act: 'type', ok: n => n >= 3, f(L, W, H) { const p = para([{ w: '>' }, ...L], 'jet', W, H * .8, 1.36, Math.max(40, W * .055), 'l'); return p.ws.slice(1).map(a => ({ ...a, i: a.i - 1, y: a.y + (H - p.h) / 2 })); }, extra(el, P, ws, { on }) { const e = div('kwas', `left:0;top:${P[0].y}px;font:${font('jet', P[0].fs).replace(/"/g, "'")};line-height:1`); e.textContent = '>'; el.append(e); return caret(el, P, ws, on, ''); } },
  reel: { k: 'shan', act: 'rise', ok: few(3, 12, 12), f(L, W, H) { const w = L.map(x => wide('shan', x.w)), fs = Math.min(W * .96 / Math.max(...w), H * .3, 150); return L.map((x, i) => ({ i, x: (W - w[i] * fs) / 2, y: H / 2 - fs / 2 + i * fs * 1.12, fs, w: w[i] * fs })); }, extra(el, P, ws, { on }) { const b = div('kreel'); b.append(...el.children); el.append(b); return on ? [[b, jump(spans(ws), P.map(p => ({ transform: `translateY(${(P[0].y - p.y).toFixed(1)}px)` })))]] : []; } },
  scream: { k: 'mono1', act: 'stamp', short: 1, ok: few(1, 4, 9), f(L, W, H) { const w = L.map(x => wide('mono1', x.w)), g = H / L.length; let f = w.map(v => Math.min(W / v, g * 1.2, H * .6)); let y = (H - sum(f) * .84) / 2; return f.map((fs, i) => { const sy = 1, o = { i, x: (W - w[i] * fs) / 2, y: y - fs * .1, fs, w: w[i] * fs * sy }; y += fs * .84; return o; }); }, extra(el, P, ws, { on }) { return shake(el, ws, on, 7); } },
  whisper: { ...PA('poir', { act: 'fade', al: 'c', lh: 1.5, w: .86, h: .7, max: 40, mw: .058 }) },
  ink: { ...PA('marck', { lh: 1.05, max: 96, mw: .13 }) },
  pixel: { ...PA('press', { act: 'type', lh: 1.7, max: 44, mw: .055, ok: few(2, 9, 13) }) },
  chalk: { ...PA('amat', { act: 'rise', al: 'c', lh: .98, max: 190, mw: .24 }) },
  neon: { ...PA('pacif', { act: 'pop', al: 'c', lh: 1.36, rot: -7, w: .92, h: .82, max: 96, mw: .13 }) },
  drip: { ...PA('wet', { act: 'drop', al: 'c', lh: 1.04, max: 130, mw: .17, ok: few(2, 8) }) },
  glitch: { ...PA('glit', { act: 'snap', lh: 1.08, max: 104, mw: .14 }), extra(el, P, ws, { on }) { return shake(el, ws, on, 3); } },
  jelly: { k: 'bals', act: 'pop', ok: (n, m, L) => n >= 2 && m <= 11 && sum(L.map(x => x.w.length)) <= 36, f(L, W, H) { const p = para(L, 'bals', W * .95, H * .9, 1.12, Math.max(96, W * .13), 'c'); return letters(p.ws.map(a => ({ ...a, x: a.x + W * .025, y: a.y + (H - p.h) / 2 })), L, 'bals', n => ({ rot: (n % 3 - 1) * 7 })); } },
  blocks: { k: 'ramp', act: 'drop', ok: few(2, 6, 11), f(L, W, H) { const R = ROWS('ramp', W, H * .96, L, 1.12, .9), n = L.length; return L.map((x, i) => ({ i, x: (W - R.w[i] * R.fs) * (1 - i / (n - 1)), y: R.y(i), fs: R.fs, w: R.w[i] * R.fs })); } },
  bubble: { ...PA('bub', { act: 'pop', al: 'r', lh: 1.1, max: 100, mw: .14 }) },
  rails: { ...PA('train', { act: 'rise', al: 'c', lh: 1.1, max: 96, mw: .13, ok: few(2, 8) }) },
  deco: { k: 'poir', act: 'wipe', ok: few(3, 10, 13), f(L, W, H) { const w = L.map(x => wide('poir', x.w)), rows = split(w, clamp(Math.round(L.length / 1.5), 2, 6)); let y = 0; const out = []; rows.forEach(([i, j]) => { const rw = sum(w.slice(i, j)) + .3 * (j - i - 1), fs = Math.min(W / rw, H * .4); let x = (W - rw * fs) / 2; for (let q = i; q < j; q++) { out.push({ i: q, x, y, fs, w: w[q] * fs }); x += (w[q] + .3) * fs; } y += fs * 1.06; }); const z = Math.min(1, H * .98 / y); return out.map(a => ({ ...a, x: a.x * z + W * (1 - z) / 2, y: a.y * z + (H - y * z) / 2, fs: a.fs * z, w: a.w * z })); } },
});
// как поющееся слово появляется: [кадры, наибольшая длина в секундах, плавность]
const ON = { clipPath: 'inset(-40% -8% -40% -8%)' }, NO = { clipPath: 'none' };
const ACT = {
  // box: слово на плашке. У остальных блок шире слова на .35em с каждой стороны, поэтому заливка начинается от самой буквы
  wipe: (n, box) => [[{ clipPath: box ? 'inset(-40% 108% -40% -8%)' : 'inset(-40% calc(100% - .3em) -40% -8%)' }, ...(box ? [] : [{ clipPath: 'inset(-40% .3em -40% -8%)', offset: .96 }]), ON]], type: (n, box) => [[{ clipPath: box ? 'inset(-40% 100% -40% 0)' : 'inset(-40% calc(100% - .35em) -40% 0)' }, { clipPath: box ? 'inset(-40% 0% -40% 0)' : 'inset(-40% .35em -40% 0)' }], 9, `steps(${n}, jump-start)`],
  rise: (n, box) => [[{ clipPath: box ? 'inset(108% -8% -40% -8%)' : 'inset(calc(100% - .3em) -8% -40% -8%)' }, ON], .5], fade: () => [[{ ...NO, opacity: 0 }, { ...NO, opacity: 1 }]], snap: () => [[{ ...NO, opacity: 0 }, { ...NO, opacity: 1 }], .05],
  stamp: () => [[{ ...NO, opacity: 0, transform: 'scale(1.7)' }, { ...NO, opacity: 1, transform: 'scale(.95)', offset: .6 }, { ...NO, opacity: 1, transform: 'none' }], .22, 'ease-in'],
  // слово наливается сверху вниз на своём месте: раньше оно падало с соседней строки, и на миг буквы двоились
  drop: (n, box) => box ? [[{ ...NO, opacity: 0, transform: 'translateY(-14%)' }, { ...NO, opacity: 1, transform: 'translateY(4%)', offset: .65 }, { ...NO, opacity: 1, transform: 'none' }], .3, 'ease-in'] : [[{ clipPath: 'inset(-40% -8% 100% -8%)' }, ON], .34, 'ease-in'],
  pop: () => [[{ ...NO, opacity: 0, transform: 'scale(.6)' }, { ...NO, opacity: 1, transform: 'scale(1.14)', offset: .55 }, { ...NO, opacity: 1, transform: 'none' }], .28, 'ease-out'],
  slide: () => [[{ ...NO, opacity: 0, transform: 'translateX(-.7em)' }, { ...NO, opacity: 1, transform: 'none' }], .24, 'cubic-bezier(.2,.8,.3,1)'], flip: () => [[{ ...NO, opacity: 0, transform: 'perspective(300px) rotateX(-90deg)' }, { ...NO, opacity: 1, transform: 'none' }], .22, 'ease-out'],
};
// к какой строке вид подходит: [громкость, скорость слов], от 0 до 1
const MOOD = { hold: [.9, .3], stairs: [.55, .4], quote: [.3, .3], note: [.2, .4], slabs: [.8, .5], spine: [.6, .3], board: [.45, .7], echo: [.9, .2], hush: [.05, .3], swing: [.6, .5], tape: [.6, .9], flash: [.75, .8], crawl: [.7, .5], ransom: [.75, .6], chat: [.35, .6], ball: [.5, .5], marker: [.35, .7], grow: [.65, .2], surf: [.4, .3], flood: [.85, .5],
  mirror: [.1, .1], poles: [.65, .4], orbit: [.4, .4], slope: [.8, .8], tiles: [.5, .7], pong: [.7, .8], hall: [.75, .9], torch: [.25, .4], frame: [.55, .9], list: [.4, .8], initial: [.15, .3], extrude: [.9, .4], poster: [.8, .6], search: [.2, .5], caption: [.5, .95], term: [.3, 1], reel: [.55, .7], scream: [1, .5], whisper: [0, .2], ink: [.2, .2], pixel: [.5, .8], chalk: [.45, .5], neon: [.6, .2], drip: [.85, .3], glitch: [.9, .9], jelly: [.7, .4], blocks: [.7, .3], bubble: [.65, .6], rails: [.45, .3], deco: [.1, .2] };
// ещё сто пятьдесят видов лежат отдельно: устройство то же
const K2 = more({ F, wide, up, para, split, ROWS, letters, sum, clamp, mid, div, rect, spans, jump, neg, rowsOf, shake, font }); Object.assign(F, K2.FONTS); Object.assign(S, K2.S); Object.assign(ACT, K2.ACT);
for (const [n, s] of Object.entries(K2.S)) MOOD[n] = s.md;
const NAMES = Object.keys(S), INV = new Set([...Object.keys(K2.S).filter(n => K2.S[n].inv), 'slabs', 'echo', 'quote', 'flash', 'ransom', 'crawl', 'scream', 'extrude', 'glitch', 'hall', 'mirror', 'term', 'poster', 'pixel']); // эти раскладки умеют меняться цветами с фоном
// ---------- шрифты: первые четыре есть всегда, остальные грузятся заранее, за несколько строк до своей очереди ----------
const ready = new Set(['tall', 'wide', 'thin', 'text']), asked = {};
const fontsOf = n => S[n].ks || (n === 'ransom' ? MIX : [S[n].k]), has = n => fontsOf(n).every(k => ready.has(k));
function want(n) { for (const k of n ? fontsOf(n) : []) { if (ready.has(k) || Date.now() - (asked[k] || 0) < 20000) continue; asked[k] = Date.now(); document.fonts.load(font(k, 40), 'АаAañ').then(f => { if (f.length) { ready.add(k); cx = document.createElement('canvas').getContext('2d'); } }).catch(() => {}); } }
// шрифт не успел или нет интернета: берём самый похожий по настроению вид из готовых
function stand(n, ws, prev) { if (has(n)) return n; const m = Math.max(...ws.map(x => x.w.length)), [e, s] = MOOD[n], can = NAMES.filter(x => x !== prev && has(x) && S[x].ok(ws.length, m, ws)); return can.sort((a, b) => Math.abs(MOOD[a][0] - e) + Math.abs(MOOD[a][1] - s) - Math.abs(MOOD[b][0] - e) - Math.abs(MOOD[b][1] - s))[0] || 'echo'; } // эти раскладки умеют меняться цветами с фоном

let shown = '', loud = false, c, box, head, live = -9, sceneOf = [], mode = '', anims = [], tone = null, trackId = null, ro = null, drag = null, look = 0, mini = '', loadKey = '';
let sung = [], loudRaf = 0, an = null, src = null, buf = null, top = .05, big = 0, word = null, room = 1;
// режим «меньше движения» и облегчённый: без видов, где едет вся строка
const MOVING = new Set(['camera', 'marquee', 'spiral', 'wallpaper', 'focus', 'train', 'carriage', 'parallax', 'tower']);
const root = document.documentElement, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('lite');
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const seed = s => { let n = 2166136261; for (const x of String(s)) n = Math.imul(n ^ x.charCodeAt(0), 16777619); return () => ((n = Math.imul(n ^ n >>> 15, 2246822507) ^ Math.imul(n ^ n >>> 13, 3266489909)) >>> 0) / 4294967296; };
const lines = () => { const l = c.lyr(); return l?.synced?.length ? apart(l.synced) : null; };
// две строки с одним временем (дуэт, бэк-вокал): делим промежуток до следующей, чтобы на сцену вышли обе
const spread = new WeakMap();
function apart(L) {
  let R = spread.get(L); if (R) return R; R = L;
  for (let i = 0; i < L.length; i++) {
    let j = i; while (j + 1 < L.length && L[j + 1].t - L[i].t < .02) j++;
    if (j > i) { if (R === L) R = L.slice(); const end = Math.min(L[j + 1]?.t ?? L[i].t + 4, L[i].t + 8), n = j - i + 1; for (let k = i + 1; k <= j; k++) if (!L[k].words) R[k] = { ...L[k], t: L[i].t + (end - L[i].t) * (k - i) / n }; i = j; }
  }
  spread.set(L, R); return R;
}
const wordsOf = (L, i) => { let at = 0; const ws = c.wordTimes(L, i).map(w => ({ ...w, t: at = Math.max(at, w.t) })), end = Math.min(L[i + 1]?.t ?? 1e9, ws[ws.length - 1].t + 2.2); return ws.map((w, k) => ({ w: w.w.trim(), t: w.t, d: Math.max(.12, (ws[k + 1]?.t ?? end) - w.t) })).filter(x => x.w); };
// настроение строк: громкость этого места в песне, скорость слов, повтор (припев), крик или подпевка в скобках
function moods(L) {
  const pk = [...(c.engine.track?.peaks || '')].map(Number), dur = c.engine.duration || 0, norm = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), cnt = {};
  for (const l of L) if (l.text) cnt[norm(l.text)] = (cnt[norm(l.text)] || 0) + 1;
  const raw = L.map((l, i) => { if (!l.text) return null; const ws = wordsOf(L, i), end = ws.at(-1).t + ws.at(-1).d, a = Math.floor(l.t / dur * pk.length), b = Math.max(a + 1, Math.ceil(end / dur * pk.length)), part = dur && pk.length ? pk.slice(a, b) : []; return { v: part.length ? sum(part) / part.length : null, cps: l.text.length / Math.max(.6, end - l.t) }; });
  const vs = raw.filter(x => x?.v != null).map(x => x.v).sort((a, b) => a - b), rank = v => vs.length < 2 || vs[0] === vs.at(-1) ? .5 : (vs.findIndex(x => x >= v) + (vs.length - 1 - [...vs].reverse().findIndex(x => x <= v))) / 2 / (vs.length - 1);
  return raw.map((x, i) => { if (!x) return null; const s = L[i].text, caps = s.length > 3 && s === s.toUpperCase() && s !== s.toLowerCase(); return { e: clamp((x.v == null ? .45 : rank(x.v) * .75 + .1) + (cnt[norm(s)] > 1 ? .2 : 0) + (/!/.test(s) || caps ? .25 : 0) - (/^\s*[([]/.test(s) ? .35 : 0), 0, 1), s: clamp((x.cps - 6) / 14, 0, 1) }; });
}
// вид строки: подходит по длине и настроению, давно не показывался, шрифт не как у двух прошлых. Одна и та же песня всегда выглядит одинаково
function plan(L) {
  const r = seed(trackId), out = [], used = Object.fromEntries(NAMES.map(n => [n, 0])), M = moods(L), quiet = calm(), fits = (n, ws, m) => S[n].ok(ws.length, m, ws) && !(quiet && MOVING.has(n));
  for (let i = 0; i < L.length; i++) {
    if (!L[i].text) { out.push(null); continue; }
    const ws = L[i].text.split(/\s+/).filter(Boolean).map(w => ({ w })), m = Math.max(...ws.map(x => x.w.length)), last = out.filter(Boolean).slice(-30);
    let can = NAMES.filter(n => fits(n, ws, m) && !last.slice(-2).some(b => S[b.n].k === S[n].k) && !last.some(b => b.n === n));
    for (const k of [9, 4, 1]) if (!can.length) can = NAMES.filter(n => fits(n, ws, m) && !last.slice(-k).some(b => b.n === n)); if (!can.length) can = [last.at(-1)?.n === 'echo' ? 'hold' : 'echo'];
    const q = M[i], cost = Object.fromEntries(can.map(n => [n, Math.abs(q.e - MOOD[n][0]) * 1.6 + Math.abs(q.s - MOOD[n][1]) * .9 + used[n] * .6 - (S[n].short && ws.length <= 3 ? .4 : 0) + r() * .35])), pick = can.sort((a, b) => cost[a] - cost[b])[0]; used[pick]++;
    const long = (L[i + 1]?.t ?? 1e9) - L[i].t > 1.4; out.push({ n: pick, inv: long && INV.has(pick) && !last.at(-1)?.inv && r() < .6 });
  }
  return out;
}
const esc = s => s.replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]);
function draw(ws, sc, state, prev = '') { // state: 'on' поётся, 'pre' ещё впереди, 'title' название
  const W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
  { const n = stand(sc.n, ws, shown); if (n !== sc.n) sc = { n, inv: sc.inv && INV.has(n) }; shown = sc.n; }
  const s = S[sc.n], k = s.k, P = s.f(ws, W, H, 0), el = document.createElement('div'); el.className = 'kscene k-' + sc.n + (s.neg ? ' kdark' : ''); if (s.rot) el.style.rotate = s.rot + 'deg';
  el.innerHTML = P.map(p => { const kk = p.k || k, t = esc(p.t || up(kk, ws[p.i].w)), st = `left:${p.x.toFixed(1)}px;top:${p.y.toFixed(1)}px;font:${font(kk, p.fs.toFixed(2)).replace(/"/g, "'")};${p.sx && Math.abs(p.sx - 1) > .01 ? `--sx:${p.sx.toFixed(4)};` : ''}${p.rot ? `--ro:${p.rot}deg;` : ''}${p.bh ? `width:${p.w.toFixed(1)}px;height:${p.bh.toFixed(1)}px;` : ''}--n:${p.i}`;
    return p.ghost ? `<span class="kw kghost" aria-hidden="true" style="${st}">${t}</span>` : `<span class="kw${s.box ? ' kbox' : ''} ${p.cls || ''}" data-i="${p.i}" data-a="${p.a ?? 0}" data-b="${p.b ?? 1}" style="${st}"><i>${t}</i><i class="kfill" aria-hidden="true">${t}</i></span>`; }).join('');
  for (const o of box.querySelectorAll('.kscene')) { if (calm() || o.classList.contains('kout')) o.remove(); else { o.classList.add('kout'); setTimeout(() => o.remove(), 220); } }
  c.$('#full').classList.toggle('kinv', !!sc.inv); box.append(el); if (W >= 620 && !s.extra && !s.rot && !MOVING.has(sc.n)) grow(el, W, H); if (!calm() && state !== 'pre') el.classList.add('kin'); anims = []; sung = []; word = null;
  const more = s.extra?.(el, P, ws, { W, H, on: state === 'on', prev }) || [];
  if (state !== 'on') { if (state === 'title') el.classList.add('kall'); return; }
  const t0 = ws[0].t; // одна шкала на строку: у ещё не спетых слов задержка, отрицательное время play() сбросил бы в начало
  const all = ws.at(-1).t - t0 + ws.at(-1).d * .92; for (const [e, kf] of more) { let o = 0; for (const k of kf) if (k.offset != null) o = k.offset = Math.min(1, Math.max(o, k.offset)); const a = e.animate(kf, { duration: all * 1000, fill: 'both' }); a.pause(); anims.push([a, t0, all * 1000]); }
  if (!s.nofill) for (const b of el.querySelectorAll('.kw[data-i]')) { const o = ws[+b.dataset.i], A = +b.dataset.a, x = { t: o.t + o.d * .92 * A, d: o.d * (+b.dataset.b - A) }; const [kf, max = 9, ease = 'linear'] = ACT[calm() ? 'wipe' : s.act || 'wipe']([...b.textContent].length / 2, b.classList.contains('kbox')), dd = Math.min(x.d * .92, max); const a = b.querySelector('.kfill').animate(kf, { delay: (x.t - t0) * 1000, duration: dd * 1000, easing: ease, fill: 'both' }); a.pause(); anims.push([a, t0, (x.t - t0 + dd) * 1000]); if (state === 'on' && !A && +b.dataset.b === 1) sung.push([b, x.t, x.t + x.d]); }
}
function sync(pos) { const run = document.body.classList.contains('playing') && !drag, sp = c.speed(); for (const [a, t, end] of anims) { const want = clamp((pos - t) * 1000, 0, end); if (Math.abs((a.currentTime ?? -1e9) - want) > 160 || !run || want === end) a.currentTime = want; if (a.playbackRate !== sp) a.playbackRate = sp; if (run && want < end) { if (a.playState !== 'running') a.play(); } else if (a.playState === 'running') a.pause(); } }
// чем громче песня в этот миг, тем крупнее слово, которое сейчас поют
function swell() {
  loudRaf = 0; if (!box || calm() || !sung.length || !document.body.classList.contains('playing')) return ease(); const e = c.engine;
  if (!an && e.ctx && e.bus) { an = e.ctx.createAnalyser(); an.fftSize = 1024; src = e.bus; src.connect(an); buf = new Float32Array(1024); }
  if (an) {
    an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < 1024; i += 2) s += buf[i] * buf[i]; s = Math.sqrt(s / 512); top = Math.max(s, top * .9995, .02);
    const want = clamp((s / top - .4) / .5, 0, 1); big += (want - big) * (want > big ? .3 : .09);
    const p = e.position, now = drag ? null : sung.find(([, a, b]) => p >= a - .03 && p < b)?.[0] || null;
    if (now !== word) { ease(); word = now; if (word) { const r = word.getBoundingClientRect(), o = box.getBoundingClientRect(); room = clamp(1 + 2 * Math.min(r.left - o.left, o.right - r.right) / (r.width || 1), 1.05, 1.16); word.style.transition = 'none'; word.style.zIndex = 2; word.style.willChange = 'transform'; } }
    if (word) word.style.transform = `translate(50%, 50%) scale(${(1 + (room - 1) * big).toFixed(4)}) translate(-50%, -50%)`;
  }
  loudRaf = requestAnimationFrame(swell);
}
function ease() { if (!word) return; const w = word; word = null; w.style.transition = 'transform .35s cubic-bezier(.2, .8, .3, 1)'; w.style.transform = 'translate(50%, 50%) scale(1) translate(-50%, -50%)'; w.style.zIndex = w.style.willChange = ''; }
function title() { const t = c.engine.track; if (!t) return; const key = 'title' + t.id + t.title; if (mode === key) return; mode = key; live = -9; const ws = (t.title || 'Без названия').split(/\s+/).filter(Boolean).slice(0, 9).map((w, i) => ({ w, t: i, d: 1 })), r = seed(t.id + 't');
  const can = ['hold', 'slabs', 'board', 'swing', 'note', 'echo'].filter(n => (want(n), has(n)) && S[n].ok(ws.length, 1, ws)); draw(ws, { n: can[Math.floor(r() * can.length)] || 'hold' }, 'title'); c.part('kprev').textContent = ''; }
// почему вместо строчек стоит название
function why() { const l = c.lyr(), s = !l ? '' : l.synced?.length ? (l.from === 'lastwave' ? 'Текст: Lastwave Lyrics, clashgram.org' : '') : l.instrumental ? 'Здесь только музыка, слов нет' : l.plain ? 'Текста с привязкой ко времени пока нет' : 'Текст этой песни пока не нашёлся', e = c.part('knxt'); if (e.textContent !== s) e.textContent = s; }
const near = (L, i, s) => { for (i += s; L[i]; i += s) if (L[i].text) return L[i].text; return ''; };
function setMini(s) { if (s === mini) return; mini = s; const e = c.$('#npArtist'), t = c.engine.track; if (e && t) e.textContent = s || t.artist || ''; }

// строка давно допета, а до следующей далеко: это проигрыш, хоть в тексте он и не отмечен
let restAt = -1, restEnd = 0;
const rest = (L, i, pos) => { if (restAt !== i || L !== rest.L) { restAt = i; rest.L = L; const w = wordsOf(L, i).at(-1), nx = L[i + 1]?.t ?? 1e9; restEnd = w && nx - (w.t + w.d) > 6 ? w.t + w.d + 2.5 : 1e9; } return pos > restEnd; };
export function tick(pos, dur, force) {
  if (!box || !c.engine.track) return; const L = lines();
  if (!L) { setMini(''); title(); why(); return; }
  if (live < 0) loud = !!c.engine.track.peaks; const key = trackId + loud + L.length + (L[0]?.text || '') + L[L.length - 1].t; if (key !== loadKey) { loadKey = key; sceneOf = plan(L); for (const x of sceneOf.filter(Boolean).slice(0, 5)) want(x.n); live = -9; mode = ''; }
  let i = -1; for (let k = 0; k < L.length && L[k].t <= pos + .12; k++) i = k;
  setMini(i >= 0 ? L[i].text || '' : '');
  // до первой строки и на проигрыше заранее показываем, что будут петь дальше
  let pre = false; if (i < 0 || !L[i].text || rest(L, i, pos)) { let n = i + 1; while (L[n] && !L[n].text) n++; if (!L[n] || L[n].t - pos > 9) { title(); why(); return; } i = n; pre = true; }
  const m = i + (pre ? 'pre' : 'on'); if (m !== mode || force) {
    const same = mode === i + 'pre' && !pre; mode = m; live = i; for (let q = i; q < i + 6; q++) want(sceneOf[q]?.n); draw(wordsOf(L, i), sceneOf[i], pre ? 'pre' : 'on', near(L, i, -1)); if (same) box.lastElementChild?.classList.remove('kin');
    c.part('kprev').textContent = near(L, i, -1); c.part('knxt').textContent = near(L, i, 1);
  }
  sync(pos); if (!loudRaf && sung.length && document.body.classList.contains('playing') && !calm()) loudRaf = requestAnimationFrame(swell);
}
export function state() { if (box && c.engine.track && !drag) tick(c.engine.position, c.engine.duration); }
function paintTone(q) {
  // чёрно-белая обложка: почти чёрный фон, а не серый
  q = q[1] < .1 && q[2] < .5 ? [q[0], q[1], .085] : [q[0], q[1] < .08 ? q[1] : clamp(q[1] * 1.15, .3, .86), q[2] < .24 ? .24 : q[2]]; const m = pairOf(q, 7, q[2] < .1 ? .08 : .16, .84), k = Math.min(.8, q[1]);
  for (const [a, v] of Object.entries({ '--kb': m.bg, '--ki': m.ink, '--kd': css(q[0], k * .75, .11), '--kd2': css(q[0], k * .7, .18), '--kl': css(q[0], Math.min(.85, q[1] * 1.2), .8) })) root.style.setProperty(a, v); tone = q; pair = [m.bg, m.ink]; clothSoon();
}
// ---------- обложка в ткани фона: два полотна, обычное и для строк-вспышек, где фон и буквы меняются местами ----------
let pair = null, pic = null, picOf = '', cloth = null, clothT = 0, clothKey = '';
function clothSoon() { clearTimeout(clothT); clothT = setTimeout(spin, 60); }
async function takePic(id, img, my) { // копия через fetch: иначе браузер не даёт читать точки обложки с чужого сайта
  for (let i = 0; i < 60 && !img.getAttribute('src'); i++) await new Promise(f => setTimeout(f, 50));
  const src = img.src, key = id + src; if (!src || key === picOf) return; let bm = null; try { bm = await createImageBitmap(await fetch(src).then(x => x.blob())); } catch {}
  if (my !== look || !box) { bm?.close?.(); return; } pic?.close?.(); pic = bm; picOf = bm ? key : ''; clothSoon();
}
function spin() {
  const F = c?.$('#full'); if (!box || !F) return; if (!pic || !pair) { cloth?.forEach(x => x.remove()); cloth = null; clothKey = ''; F.classList.remove('kwoven'); return; }
  const W = F.clientWidth, H = F.clientHeight, key = [picOf, W, H, ...pair].join(); if (!W || !H || key === clothKey) return; clothKey = key;
  if (!cloth) { cloth = [0, 1].map(i => { const e = document.createElement('canvas'); e.className = 'kcloth' + (i ? ' kcl2' : ''); e.setAttribute('aria-hidden', 'true'); return e; }); F.prepend(...cloth); }
  try { weave(cloth[0], pic, W, H, pair[0], pair[1]); weave(cloth[1], pic, W, H, pair[1], pair[0]); F.classList.add('kwoven'); } catch { pic = null; spin(); }
}
// на широком экране короткая строка не теряется посередине: увеличиваем её, пока есть место
function grow(el, W, H) {
  let a = 1e9, b = 1e9, x = -1e9, y = -1e9; const o = box.getBoundingClientRect(); for (const w of el.querySelectorAll('.kw')) { const r = w.getBoundingClientRect(); a = Math.min(a, r.left); b = Math.min(b, r.top); x = Math.max(x, r.right); y = Math.max(y, r.bottom); }
  const z = Math.min(1.7, W * .93 / (x - a), H * .94 / (y - b)); if (!(z > 1.06)) return;
  el.style.transformOrigin = `${(a + x) / 2 - o.left}px ${(b + y) / 2 - o.top}px`; el.style.transform = `translate(${(W - a - x) / 2 + o.left}px, ${(H - b - y) / 2 + o.top}px) scale(${z.toFixed(3)})`;
}
export function track(t) {
  if (!box) return; const id = t?.id || null; c.$('#full').classList.toggle('kempty', !t); if (!t) { box.innerHTML = ''; mode = ''; trackId = null; return; }
  if (id !== trackId) { trackId = id; mode = ''; mini = ''; loadKey = ''; if (drag?.rows) c.commit(null); drag = null; box.style.translate = ''; closeList(); c.loadLyrics(); }
  else { mini = ''; }
  const ck = [t.id, !!t.cover, t.art].join('|'); if (head.dataset.k !== ck) { head.dataset.k = ck; head.innerHTML = c.coverHTML(t); c.hydrateIn(head, true); }
  const img = head.querySelector('img'), my = ++look; if (img) takePic(id, img, my); else { pic?.close?.(); pic = null; picOf = ''; } paintTone(seen.get(id) || fallback(t)); if (img && !seen.has(id)) colorOf(id, img).then(q => { if (q && my === look && box) paintTone(q); });
  tick(c.engine.position, c.engine.duration, true);
}

// ---------- текст тянут пальцем: вверх дальше, вниз назад; вбок листает песни ----------
let list = null; const STEP = 66;
function closeList() { list?.remove(); list = null; c?.$('#full')?.classList.remove('kscrub'); }
function openList(L) {
  list = document.createElement('div'); list.className = 'klist'; const rows = L.map((l, i) => [l, i]).filter(([l]) => l.text);
  list.innerHTML = `<div class="kbar"></div><div class="kroll">${rows.map(([l]) => `<p><time>${fmt(l.t)}</time><span>${esc(l.text)}</span></p>`).join('')}</div>`; box.append(list); c.$('#full').classList.add('kscrub'); return rows;
}
function down(e) { if (e.button || drag || !c.engine.track) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ax: '', t: Date.now() }; }
function move(e) {
  if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.ax) { if (Math.hypot(dx, dy) < 9) return; drag.ax = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; box.setPointerCapture(e.pointerId); const L = lines(); if (drag.ax === 'y' && L) { drag.rows = openList(L); let k = 0; const pos = c.engine.position; drag.rows.forEach(([l], n) => { if (l.t <= pos + .12) k = n; }); drag.k0 = k; } }
  if (drag.ax === 'x') { box.style.translate = dx * .6 + 'px 0'; return; }
  if (!drag.rows) return; const f = clamp(drag.k0 - dy / STEP, 0, drag.rows.length - 1), k = Math.round(f); list.querySelector('.kroll').style.translate = `0 ${-f * STEP}px`;
  if (k !== drag.k) { list.querySelectorAll('p').forEach((p, n) => p.classList.toggle('on', n === k)); drag.k = k; c.preview(drag.rows[k][0].t); }
}
let tapAt = 0;
function drop(e, cancel) {
  if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; box.style.translate = '';
  if (d.ax === 'y') { closeList(); if (d.rows) { c.commit(cancel || d.k == null || d.k === d.k0 ? null : Math.max(0, d.rows[d.k][0].t - .05)); mode = ''; tick(c.engine.position, c.engine.duration, true); } else if (!cancel && e.clientY - d.y > 130) c.$('#closeFull').click(); return; } // текста нет: тянуть нечего, значит, человек закрывает плеер
  if (d.ax === 'x') { const dx = e.clientX - d.x; if (!cancel && Math.abs(dx) > 60) c[dx < 0 ? 'next' : 'prev'](); return; }
  if (!cancel) { const n = Date.now(); if (n - tapAt < 340) { tapAt = 0; c.like(box); } else tapAt = n; }
}
export function on(ctx) {
  c = ctx; box = c.part('stage'); head = c.part('cover'); if (!box) return; mode = ''; trackId = null; mini = ''; loadKey = ''; live = -9;
  box.onpointerdown = down; box.onpointermove = move; box.onpointerup = e => drop(e); box.onpointercancel = e => drop(e, true);
  let w = 0, h = 0; ro = new ResizeObserver(() => { clothSoon(); if (Math.abs(box.clientWidth - w) + Math.abs(box.clientHeight - h) < 2) return; w = box.clientWidth; h = box.clientHeight; if (c.engine.track) { mode = ''; tick(c.engine.position, c.engine.duration, true); } }); ro.observe(box); ro.observe(c.$('#full'));
  // раскладка считается по ширине букв, поэтому ждём стили темы, потом шрифты, и пересчитываем
  const st = document.getElementById('skinCss'), mine = box; new Promise(f => { if (!st || st.sheet) f(); else { st.addEventListener('load', f, { once: true }); st.addEventListener('error', f, { once: true }); } }).then(() => Promise.all([...ready].map(k => document.fonts.load(font(k, 40), 'АаAañ').catch(() => {})))).then(() => { if (box !== mine) return; cx = document.createElement('canvas').getContext('2d'); /* старый холст помнит запасной шрифт */ if (c.engine.track) { mode = ''; tick(c.engine.position, c.engine.duration, true); } });
}
export function off() {
  cancelAnimationFrame(loudRaf); loudRaf = 0; try { an && src?.disconnect(an); } catch {} an = src = word = null; sung = [];
  ro?.disconnect(); closeList(); if (drag && c) { drag = null; c.commit(null); } setMini(''); c?.$('#full')?.classList.remove('kinv', 'kempty', 'kwoven'); clearTimeout(clothT); cloth?.forEach(e => e.remove()); pic?.close?.(); cloth = pic = pair = null; picOf = clothKey = ''; box = null; ro = null; anims = []; look++;
  for (const k of ['--kb', '--ki', '--kd', '--kd2', '--kl']) root.style.removeProperty(k);
}
