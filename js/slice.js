// «Срез»: обложка нарезана на полосы, каждую тянет вверх своя частота. Потянул полосу пальцем, и это эквалайзер.
import { cropOf } from './fit.js';
let c = null, box = null, cv = null, g = null, an = null, buf = null, raf = 0, ro = null, W = 0, H = 0, N = 0, lev = [], pic = null, was = null, swap = 1, token = 0, last = 0;
let eq = 0, eqOn = false, eqT = 0, band = -1, drag = null, tap = 0, G = [], shown = [];
const F = [60, 150, 400, 1000, 2400, 6000, 15000], NAMES = ['Глубокий бас', 'Бас', 'Низкая середина', 'Середина', 'Голос', 'Чёткость', 'Воздух'];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function on(ctx) {
  c = ctx; box = c.part('slices'); cv = box.querySelector('canvas'); g = cv.getContext('2d'); G = c.eq(); shown = G.slice();
  ro = new ResizeObserver(() => requestAnimationFrame(size)); ro.observe(box); size();
  box.addEventListener('pointerdown', down); for (const t of ['touchstart', 'touchmove', 'touchend']) box.addEventListener(t, e => e.stopPropagation(), { passive: true });
  c.part('sreset').addEventListener('pointerdown', e => e.stopPropagation());
  c.part('sreset').addEventListener('click', e => { e.stopPropagation(); G = G.map(() => 0); c.setEq(G); band = -1; words(); hold(); });
  title = c.$('#fTitle'); eye = new MutationObserver(slab); eye.observe(title, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['data-len'] }); slab(); keys();
  track(c.engine.track);
}
export function off() { cancelAnimationFrame(raf); raf = 0; clearTimeout(eqT); ro?.disconnect(); eye?.disconnect(); eye = title = null; lines = []; icons = []; document.getElementById('full')?.style.removeProperty('--slats'); try { an?.disconnect(); src?.disconnect(an); } catch {} document.getElementById('full')?.classList.remove('seq'); c = box = cv = g = an = pic = was = null; eq = 0; eqOn = false; drag = null; cut = []; token++; }
export function state() { wake(); }
// ---------- тот же нож по названию, кнопкам и перемотке ----------
let title = null, eye = null, lines = [], icons = [];
function slab() { // название: семь ломтиков одного и того же текста, каждый чуть сдвинут своей частотой
  const b = c?.part('stcut'); if (!b || !title) return; b.dataset.len = title.dataset.len || ''; b.replaceChildren(...Array.from({ length: 7 }, (_, i) => { const e = document.createElement('span'); e.className = 'st'; e.dataset.len = title.dataset.len || ''; e.textContent = title.textContent; e.style.clipPath = `inset(-20% ${(100 - (i + 1) * 100 / 7).toFixed(2)}% -20% ${(i * 100 / 7).toFixed(2)}%)`; return e; })); lines = [...b.children]; wake();
}
function keys() { icons = []; for (const s of c.$('#full').querySelectorAll('.skeys > button:not(.splay, .ib) svg')) { const p = document.createElement('span'); p.className = 'skcut'; for (let i = 0; i < 3; i++) { const k = s.cloneNode(true); k.style.clipPath = `inset(-20% ${[66, 34, -5][i]}% -20% ${[-5, 36, 68][i]}%)`; p.append(k); } s.after(p); icons.push([...p.children]); } }
let barsW = 0;
function bars(t) { barsW = W; const P = [...(t?.peaks || '45678765434567876543')].map(Number), n = Math.round(clamp(W / 8, 44, 120)), w = 1000 / n; let s = ''; for (let i = 0; i < n; i++) { const h = 24 + (P[Math.floor(i / n * P.length)] || 4) / 9 * 76; s += `<rect x='${(i * w).toFixed(1)}' y='${(100 - h).toFixed(1)}' width='${(w * .66).toFixed(1)}' height='${h.toFixed(1)}'/>`; } c.$('#full').style.setProperty('--slats', `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1000 100' preserveAspectRatio='none'>" + s + '</svg>')}")`); }

// ---------- картинка ----------
export async function track(t) {
  bars(t); const my = ++token, next = await art(t); if (my !== token || !c) return;
  if (pic && t && !calm()) { was = pic; swap = 0; } pic = next; wake();
}
async function art(t) {
  const S = 600, p = document.createElement('canvas'); p.width = p.height = S; const x = p.getContext('2d'), u = t ? await c.art(t) : '';
  if (u) try { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u; await im.decode(); const m = Math.min(im.width, im.height), f = cropOf(im), d = f ? f.s : m; x.drawImage(im, f ? f.x * im.width : (im.width - m) / 2, f ? f.y * im.height : (im.height - m) / 2, d, d, 0, 0, S, S); return p; } catch {}
  const h = t ? c.hue(t) : 24, q = x.createLinearGradient(0, 0, S * .4, S); q.addColorStop(0, `hsl(${h} 42% 38%)`); q.addColorStop(1, `hsl(${h} 46% 13%)`); x.fillStyle = q; x.fillRect(0, 0, S, S);
  if (t) { x.fillStyle = `hsl(${h} 60% 78%)`; x.font = '700 380px Onest, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText([...(t.artist || t.title || '♪').trim()][0].toUpperCase(), S / 2, S / 2 + 20); }
  return p;
}
function size() { if (!box) return; const k = Math.min(1.5, devicePixelRatio || 1); W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; cv.width = Math.round(W * k); cv.height = Math.round(H * k); g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); N = Math.round(clamp(W / 11, 35, 63) / 7) * 7; if (lev.length !== N) lev = Array(N).fill(0); if (barsW !== W) bars(c.engine.track); draw(); wake(); }

// ---------- звук ----------
let src = null;
function listen() {
  const e = c.engine; if (!e.ctx || !e.filters) return false;
  if (!an) { an = e.ctx.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = .72; src = e.filters.at(-1); src.connect(an); buf = new Uint8Array(an.frequencyBinCount); } // после эквалайзера: поднял бас, и полосы баса тянутся сильнее
  an.getByteFrequencyData(buf); return true;
}
function level(i) { // частоты слева направо, каждая октава одинаковой ширины
  const hz = j => 45 * Math.pow(14000 / 45, j / N), bin = c.engine.ctx.sampleRate / an.fftSize, a = Math.max(1, hz(i) / bin), b = Math.max(a + 1, hz(i + 1) / bin); let m = 0;
  for (let j = a | 0; j < b; j++) m = Math.max(m, buf[j] || 0);
  return Math.pow(clamp((m / 255 * (1 + .4 * i / N) - .42) / .55, 0, 1), 1.25);
}

// волна по обложке: соседние полосы тянутся вместе, а каждый удар баса пускает гребень слева направо
let wv = [], crest = [], low = 0, hitAt = 0;
function wave(t, dt, play) {
  let b = 0; if (play) { const m = Math.ceil(170 * an.fftSize / c.engine.ctx.sampleRate); for (let j = 2; j < m; j++) b += (buf[j] / 255) ** 2 / (m - 2); }
  if (play && b > .12 && b > low * 1.13 && t - hitAt > 260) { hitAt = t; crest.push({ t: 0, a: clamp(.28 + (b - low) * 2, .3, .6) }); if (crest.length > 4) crest.shift(); }
  low += (b - low) * (1 - Math.pow(.93, dt / 16)); for (const q of crest) q.t += dt / 950; crest = crest.filter(q => q.t < 1.15);
  for (let i = 0; i < N; i++) {
    let s = 0, w = 0; for (let d = -3; d <= 3; d++) { const v = lev[i + d]; if (v == null) continue; const k = [1, .8, .45, .18][Math.abs(d)]; s += v * k; w += k; }
    s = s / w * .75 + lev[i] * .25; for (const q of crest) { const x = (i / N - q.t) / .085; s += q.a * (1 - q.t * .75) * Math.exp(-x * x); } wv[i] = Math.min(1.1, s);
  }
}
// ---------- рисуем ----------
const busy = () => swap < 1 || Math.abs(eq - (eqOn ? 1 : 0)) > .003 || shown.some((v, i) => Math.abs(v - G[i]) > .03) || crest.length > 0 || lev.some(v => v > .004);
function wake() { if (!raf && c && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
document.addEventListener('visibilitychange', () => { if (c) wake(); });
function frame(t) {
  raf = 0; if (!c) return; if (last && t - last < 13) { raf = requestAnimationFrame(frame); return; } // на 180 Гц рисуем каждый третий кадр
  const dt = last ? Math.min(50, t - last) : 16; last = t; const play = !c.engine.paused && !calm() && document.getElementById('full').classList.contains('open') && listen();
  const up = 1 - Math.pow(.82, dt / 16), dn = 1 - Math.pow(.93, dt / 16);
  for (let i = 0; i < N; i++) { const v = play ? level(i) : 0; lev[i] += (v - lev[i]) * (v > lev[i] ? up : dn); }
  wave(t, dt, play); if (eqOn && !drag) { const q = c.eq(); if (q.some((v, i) => v !== G[i])) { G = q.slice(); words(); } } // звук поменяли в окне «Эквалайзер»
  swap = Math.min(1, swap + dt / 900); if (swap === 1) was = null;
  eq += ((eqOn ? 1 : 0) - eq) * (calm() ? 1 : 1 - Math.pow(.85, dt / 16)); shown = shown.map((v, i) => v + (G[i] - v) * (1 - Math.pow(.7, dt / 16)));
  draw(); if (play || busy()) raf = requestAnimationFrame(frame);
}
function draw() {
  if (!g || !W || !pic) return; g.clearRect(0, 0, W, H); knife();
  const hb = Math.min(W, H * .8), S = pic.width, sh = S * hb / W, sy = (S - sh) / 2, keep = .36, room = H / hb; // нижняя треть картинки стоит на месте, тянется то, что выше
  for (let i = 0; i < N; i++) {
    const x0 = Math.round(i * W / N), x1 = Math.round((i + 1) * W / N), sx = i * S / N, sw = S / N, b = i * 7 / N | 0;
    const live = 1 + (wv[i] || 0) * .62, hand = 1 + shown[b] / 12 * .42, k = lerp(live, hand, eq), p = clamp(swap * 1.7 - i / N * .7, 0, 1), e = p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
    if (was && e < 1) col(was, x0, x1 - x0, sx, sw, sy, sh, hb, keep, k, -e * H * 1.02);
    if (!was || e > 0) col(pic, x0, x1 - x0, sx, sw, sy, sh, hb, keep, k, was ? (1 - e) * H * 1.02 : 0);
  }
  if (eq < .99) { g.globalAlpha = 1 - eq; const w = W / N; for (let i = 0; i < N; i++) { const x0 = Math.round(i * W / N), hi = (i ? wv[i - 1] || 0 : 0) - (wv[i] || 0), sh = clamp(.16 + hi * 1.1, .1, .62), q = g.createLinearGradient(x0, 0, x0 + w, 0); q.addColorStop(0, `rgb(0 0 0 / ${sh})`); q.addColorStop(.42, 'rgb(0 0 0 / 0)'); q.addColorStop(.8, 'rgb(255 255 255 / 0)'); q.addColorStop(1, `rgb(255 255 255 / ${clamp(.1 - hi * .3, .05, .26)})`); g.fillStyle = q; g.fillRect(x0, 0, w + 1, H); } g.globalAlpha = 1; }
  // тонкие разрезы
  g.fillStyle = `rgb(0 0 0 / ${.2 * (1 - eq)})`; if (eq < .99) for (let i = 1; i < N; i++) if (i % (N / 7)) g.fillRect(Math.round(i * W / N), 0, 1, H);
  g.fillStyle = 'rgb(0 0 0 / .3)'; for (let i = 1; i < 7; i++) g.fillRect(Math.round(i * W / 7), 0, 1, H);
  if (eq > .01) { const w = W / 7; g.globalAlpha = eq; g.fillStyle = 'rgb(0 0 0 / .22)'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 7; i++) { const y = barY(i), on = i === band; g.fillStyle = on ? '#fff' : 'rgb(255 255 255 / .82)'; g.fillRect(i * w + w * .16, y - (on ? 3 : 2), w * .68, on ? 6 : 4); }
    g.globalAlpha = 1; }
}
// круг «Играть» разрезан так же, как обложка: каждую дольку двигает своя частота, на паузе они сходятся в целый круг
let cut = [];
const PART = [[0, 1], [1, 2], [2, 5], [5, 6], [6, 7]]; // середина шире и цельная: на ней стоит значок
function knife() { const L = b => { let m = 0; for (let i = b * N / 7; i < (b + 1) * N / 7; i++) m += lev[i]; return clamp(m / N * 7 * 1.4, 0, 1); }; lines.forEach((e, b) => { e.style.translate = `0 ${((b % 2 ? 1 : -1) * (.012 + L(b) * .032)).toFixed(3)}em`; }); icons.forEach(k => k.forEach((e, i) => { e.style.translate = `0 ${((i % 2 ? 1 : -1) * (3 + L(i * 3) * 4)).toFixed(1)}%`; })); if (!cut.length) cut = [...c.part('scut').children]; const n = N / 7; cut.forEach((e, b) => { const [p, q] = PART[b]; let m = 0; for (let i = p * n; i < q * n; i++) m += lev[i]; const y = ((b % 2 ? 1 : -1) * clamp(m / n / (q - p) * 1.5, 0, 1) * (b === 2 ? 4 : 9)).toFixed(1); if (e.y !== y) { e.y = y; e.style.transform = `translateY(${y}%)`; } }); }
const barY = i => { const hb = Math.min(W, H * .8); return H - hb * (.62 + shown[i] / 12 * .2); };
function col(im, x, w, sx, sw, sy, sh, hb, keep, k, dy) {
  const low = hb * keep, top = hb * (1 - keep) * k, y = H - low - top + dy;
  if (y > dy) g.drawImage(im, sx, sy, sw, 2, x, dy, w, y - dy + 1); // над полосой её же верхний край
  g.drawImage(im, sx, sy, sw, sh * (1 - keep), x, y, w, top + .5); g.drawImage(im, sx, sy + sh * (1 - keep), sw, sh * keep, x, H - low + dy, w, low);
}

// ---------- эквалайзер пальцем ----------
const db = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v)) + ' ' + c.word('дБ');
function words() { const i = band; c.part('sname').textContent = i < 0 ? c.word('Эквалайзер') : c.word(NAMES[i]) + ' ' + db(G[i]); c.part('shz').textContent = i < 0 ? c.word('Тяни полосы вверх и вниз') : F[i] < 1000 ? F[i] + ' ' + c.word('Гц') : String(F[i] / 1000).replace('.', document.documentElement.lang === 'en' ? '.' : ',') + ' ' + c.word('кГц'); c.part('sreset').hidden = !G.some(v => Math.round(v)); }
function open(v) { if (eqOn !== v) { eqOn = v; if (v) { G = c.eq(); words(); } document.getElementById('full').classList.toggle('seq', v); } wake(); }
function hold() { clearTimeout(eqT); eqT = setTimeout(() => { if (c && !drag) { band = -1; open(false); } }, 3500); }
function down(e) {
  if (e.button || drag) return; e.stopPropagation(); const r = box.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, id = e.pointerId; G = c.eq(); const from = G.slice(), pull = e.pointerType !== 'mouse' && !eqOn; let ax = '', held = 0; const t0 = e.timeStamp; // пальцем эквалайзер крутим только после долгого нажатия: иначе любой свайп по обложке портил бы звук
  drag = {}; const wasOn = eqOn; // открытый эквалайзер нажатие закрывает, паузу при этом не ставим
  if (pull) held = setTimeout(() => { if (!c || ax) return; held = -1; band = -1; open(true); hold(); navigator.vibrate?.(12); }, 420);
  const move = e => { if (e.pointerId !== id) return; const dx = e.clientX - x0, dy = e.clientY - y0;
    if (!ax && held !== -1 && Math.hypot(dx, dy) > 8) { clearTimeout(held); ax = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x'; if (ax === 'y' && !pull) { try { box.setPointerCapture(id); } catch {} band = clamp((x0 - r.left) / r.width * 7 | 0, 0, 6); open(true); clearTimeout(eqT); } }
    if (ax !== 'y' || pull) return; e.preventDefault(); const d = -dy / (H * .3) * 12; // соседние тянутся следом
    G = from.map((v, i) => clamp(Math.round(v + d * ([1, .35, .1][Math.abs(i - band)] || 0)), -12, 12)); c.setEq(G); words(); wake(); };
  const up = e => { if (e.pointerId !== id) return; removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); drag = null; if (held !== -1) clearTimeout(held); if (!c) return;
    const dx = e.clientX - x0; if (ax === 'y') { if (!pull) hold(); else if ((e.clientY - y0 > 90 || (e.clientY - y0 > 40 && (e.clientY - y0) / Math.max(1, e.timeStamp - t0) > .7)) && e.type !== 'pointercancel') c.close(); return; } if (e.type === 'pointercancel' || held === -1) return;
    if (ax === 'x') { if (Math.abs(dx) > 60) dx < 0 ? c.next() : c.prev(); return; }
    if (e.timeStamp - tap < 320) { tap = 0; c.like(box); open(false); return; } tap = e.timeStamp; if (wasOn) { band = -1; open(false); } };
  addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
