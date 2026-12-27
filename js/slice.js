// «Срез»: обложка нарезана на полосы, каждую тянет вверх своя частота. Потянул полосу пальцем, и это эквалайзер.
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
  track(c.engine.track);
}
export function off() { cancelAnimationFrame(raf); raf = 0; clearTimeout(eqT); ro?.disconnect(); try { an?.disconnect(); src?.disconnect(an); } catch {} document.getElementById('full')?.classList.remove('seq'); c = box = cv = g = an = pic = was = null; eq = 0; eqOn = false; drag = null; cut = []; token++; }
export function state() { wake(); }

// ---------- картинка ----------
export async function track(t) {
  const my = ++token, next = await art(t); if (my !== token || !c) return;
  if (pic && t && !calm()) { was = pic; swap = 0; } pic = next; wake();
}
async function art(t) {
  const S = 600, p = document.createElement('canvas'); p.width = p.height = S; const x = p.getContext('2d'), u = t ? await c.art(t) : '';
  if (u) try { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u; await im.decode(); const k = Math.max(S / im.width, S / im.height), w = im.width * k, h = im.height * k; x.drawImage(im, (S - w) / 2, (S - h) / 2, w, h); return p; } catch {}
  const h = t ? c.hue(t) : 24, q = x.createLinearGradient(0, 0, S * .4, S); q.addColorStop(0, `hsl(${h} 42% 38%)`); q.addColorStop(1, `hsl(${h} 46% 13%)`); x.fillStyle = q; x.fillRect(0, 0, S, S);
  if (t) { x.fillStyle = `hsl(${h} 60% 78%)`; x.font = '700 380px Onest, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((t.artist || t.title || '♪').trim()[0].toUpperCase(), S / 2, S / 2 + 20); }
  return p;
}
function size() { if (!box) return; const k = Math.min(1.5, devicePixelRatio || 1); W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; cv.width = Math.round(W * k); cv.height = Math.round(H * k); g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); N = Math.round(clamp(W / 11, 35, 63) / 7) * 7; if (lev.length !== N) lev = Array(N).fill(0); draw(); wake(); }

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

// ---------- рисуем ----------
const busy = () => swap < 1 || Math.abs(eq - (eqOn ? 1 : 0)) > .003 || shown.some((v, i) => Math.abs(v - G[i]) > .03) || lev.some(v => v > .004);
function wake() { if (!raf && c && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
document.addEventListener('visibilitychange', () => { if (c) wake(); });
function frame(t) {
  raf = 0; if (!c) return; const dt = last ? Math.min(50, t - last) : 16; last = t; const play = !c.engine.paused && !calm() && document.getElementById('full').classList.contains('open') && listen();
  const up = 1 - Math.pow(.82, dt / 16), dn = 1 - Math.pow(.93, dt / 16);
  for (let i = 0; i < N; i++) { const v = play ? level(i) : 0; lev[i] += (v - lev[i]) * (v > lev[i] ? up : dn); }
  swap = Math.min(1, swap + dt / 900); if (swap === 1) was = null;
  eq += ((eqOn ? 1 : 0) - eq) * (calm() ? 1 : 1 - Math.pow(.85, dt / 16)); shown = shown.map((v, i) => v + (G[i] - v) * (1 - Math.pow(.7, dt / 16)));
  draw(); if (play || busy()) raf = requestAnimationFrame(frame);
}
function draw() {
  if (!g || !W || !pic) return; g.clearRect(0, 0, W, H); knife();
  const hb = Math.min(W, H * .8), S = pic.width, sh = S * hb / W, sy = (S - sh) / 2, keep = .36, room = H / hb; // нижняя треть картинки стоит на месте, тянется то, что выше
  for (let i = 0; i < N; i++) {
    const x0 = Math.round(i * W / N), x1 = Math.round((i + 1) * W / N), sx = i * S / N, sw = S / N, b = i * 7 / N | 0;
    const live = 1 + lev[i] * .62, hand = 1 + shown[b] / 12 * .42, k = lerp(live, hand, eq), p = clamp(swap * 1.7 - i / N * .7, 0, 1), e = p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
    if (was && e < 1) col(was, x0, x1 - x0, sx, sw, sy, sh, hb, keep, k, -e * H * 1.02);
    if (!was || e > 0) col(pic, x0, x1 - x0, sx, sw, sy, sh, hb, keep, k, was ? (1 - e) * H * 1.02 : 0);
  }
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
function knife() { if (!cut.length) cut = [...c.part('scut').children]; const n = N / 7; cut.forEach((e, b) => { const [p, q] = PART[b]; let m = 0; for (let i = p * n; i < q * n; i++) m += lev[i]; const y = ((b % 2 ? 1 : -1) * clamp(m / n / (q - p) * 1.5, 0, 1) * (b === 2 ? 4 : 9)).toFixed(1); if (e.y !== y) { e.y = y; e.style.transform = `translateY(${y}%)`; } }); }
const barY = i => { const hb = Math.min(W, H * .8); return H - hb * (.62 + shown[i] / 12 * .2); };
function col(im, x, w, sx, sw, sy, sh, hb, keep, k, dy) {
  const low = hb * keep, top = hb * (1 - keep) * k, y = H - low - top + dy;
  if (y > 0) g.drawImage(im, sx, sy, sw, 2, x, Math.min(0, dy), w, y - Math.min(0, dy) + 1); // над полосой её же верхний край
  g.drawImage(im, sx, sy, sw, sh * (1 - keep), x, y, w, top + .5); g.drawImage(im, sx, sy + sh * (1 - keep), sw, sh * keep, x, H - low + dy, w, low);
}

// ---------- эквалайзер пальцем ----------
const db = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v)) + ' ' + c.word('дБ');
function words() { const i = band; c.part('sname').textContent = i < 0 ? c.word('Эквалайзер') : c.word(NAMES[i]) + ' ' + db(G[i]); c.part('shz').textContent = i < 0 ? c.word('Тяни полосы вверх и вниз') : F[i] < 1000 ? F[i] + ' ' + c.word('Гц') : String(F[i] / 1000).replace('.', ',') + ' ' + c.word('кГц'); c.part('sreset').hidden = !G.some(v => Math.round(v)); }
function open(v) { if (eqOn !== v) { eqOn = v; if (v) { G = c.eq(); words(); } document.getElementById('full').classList.toggle('seq', v); } wake(); }
function hold() { clearTimeout(eqT); eqT = setTimeout(() => { if (c && !drag) { band = -1; open(false); } }, 3500); }
function down(e) {
  if (e.button || drag) return; e.stopPropagation(); const r = box.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, id = e.pointerId; G = c.eq(); const from = G.slice(), pull = e.pointerType !== 'mouse' && !eqOn; let ax = ''; // пальцем эквалайзер крутим только после тапа: иначе любой свайп по обложке портил бы звук drag = {};
  const move = e => { if (e.pointerId !== id) return; const dx = e.clientX - x0, dy = e.clientY - y0;
    if (!ax && Math.hypot(dx, dy) > 8) { ax = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x'; if (ax === 'y' && !pull) { try { box.setPointerCapture(id); } catch {} band = clamp((x0 - r.left) / r.width * 7 | 0, 0, 6); open(true); clearTimeout(eqT); } }
    if (ax !== 'y' || pull) return; e.preventDefault(); const d = -dy / (H * .3) * 12; // соседние тянутся следом
    G = from.map((v, i) => clamp(Math.round(v + d * ([1, .35, .1][Math.abs(i - band)] || 0)), -12, 12)); c.setEq(G); words(); wake(); };
  const up = e => { if (e.pointerId !== id) return; removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); drag = null; if (!c) return;
    const dx = e.clientX - x0; if (ax === 'y') { if (!pull) hold(); else if (e.clientY - y0 > 90 && e.type !== 'pointercancel') c.close(); return; } if (e.type === 'pointercancel') return;
    if (ax === 'x') { if (Math.abs(dx) > 60) dx < 0 ? c.next() : c.prev(); return; }
    if (e.timeStamp - tap < 320) { tap = 0; c.like(box); open(false); return; } tap = e.timeStamp; band = -1; open(!eqOn); if (eqOn) hold(); };
  addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
