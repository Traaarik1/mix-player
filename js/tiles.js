// Кнопки «Моя волна» и «Рандом»: волна из обложек твоих альбомов и рулетка.
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('lite');
const N = 5, SIDE = 420;
let strips = [], key = '', phase = Math.random() * 40, last = 0, raf = 0, hooks = { playing: () => false, covered: () => false };
const seen = new Map(); // холст → виден ли он сейчас
const io = new IntersectionObserver(es => { for (const e of es) if (seen.has(e.target)) seen.set(e.target, e.isIntersecting); wake(); });
export const setTiles = h => { hooks = { ...hooks, ...h }; };

export function waveCanvas() {
  const c = document.createElement('canvas'); c.className = 'wavecv'; c.setAttribute('aria-hidden', 'true');
  seen.set(c, false); io.observe(c); return c;
}
// pics — функции, каждая отдаёт картинку (Blob). Держим пять небольших копий, оригиналы сразу отпускаем.
export async function setWaveCovers(k, pics) {
  if (k === key) return; key = k; const out = [];
  for (const get of pics) {
    try { const b = await createImageBitmap(await get()), s = Math.min(b.width, b.height), c = document.createElement('canvas'); c.width = c.height = SIDE;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, (b.width - s) / 2, (b.height - s) / 2, s, s, 0, 0, SIDE, SIDE); b.close?.(); out.push(c); } catch {}
    if (k !== key) return; if (out.length === N) break;
  }
  if (out.length < 2) { // обложек ещё нет: слои просто цветные, оттенки по цвету темы
    const hue = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--h')) || 265;
    while (out.length < N) { const i = out.length, c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 64, 64), h = hue + i * 16 - 32; q.addColorStop(0, `hsl(${h} 42% ${58 - i * 7}%)`); q.addColorStop(1, `hsl(${h + 14} 46% ${44 - i * 6}%)`); g.fillStyle = q; g.fillRect(0, 0, 64, 64); out.push(c); }
  }
  strips = out; for (const c of seen.keys()) draw(c); wake();
}
export const waveReady = () => strips.length > 1;
export function draw(cv) {
  const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || !strips.length) return;
  const d = Math.min(devicePixelRatio || 1, 2.5), W = Math.round(w * d), H = Math.round(h * d), g = cv.getContext('2d');
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const t = phase, L = Math.max(H, W * .62), step = Math.max(3, W / 90), n = N;
  const edge = (i, x) => H * i / n + Math.sin(x / L * Math.PI * 2 * (.9 + .08 * i) + i * 1.15 + t) * H * .062 + Math.sin(x / L * Math.PI * 4.2 + i * 2.1 - t * .7) * H * .018;
  g.imageSmoothingQuality = 'high'; g.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const top = new Path2D(); for (let x = -step; x <= W + step; x += step) top[x < 0 ? 'moveTo' : 'lineTo'](x, i ? edge(i, x) : -4);
    if (i) for (const [lw, a] of [[H * .1, .1], [H * .06, .15], [H * .028, .24]]) { g.strokeStyle = `rgb(0 0 0 / ${a})`; g.lineWidth = lw; g.stroke(top); } // тень на слой выше
    const band = new Path2D(top); band.lineTo(W + step, H); band.lineTo(-step, H); band.closePath();
    g.save(); g.clip(band); const im = strips[i % strips.length], y = H * (i + .5) / n - W / 2;
    g.drawImage(im, 0, Math.min(0, Math.max(H - W, y * (W > H * 1.2 ? 1 : .35))), W, W);
    if (i) { g.strokeStyle = 'rgb(255 255 255 / .26)'; g.lineWidth = Math.max(1, d * .9); g.stroke(top); }
    g.restore();
  }
}
function wake() { if (!raf && !document.hidden) raf = requestAnimationFrame(tick); }
function tick(ts) {
  raf = 0; for (const c of [...seen.keys()]) if (!c.isConnected && seen.get(c)) seen.set(c, false);
  const live = [...seen].filter(([, v]) => v).map(([c]) => c);
  if (!live.length || !strips.length || document.hidden) return;
  if (still()) { for (const c of live) draw(c); return; }
  if (ts - last > 40 && !hooks.covered()) { const dt = Math.min(.1, (ts - last) / 1000); last = ts; phase += dt * (hooks.playing() ? 1.5 : .5); for (const c of live) draw(c); }
  raf = requestAnimationFrame(tick);
}
document.addEventListener('visibilitychange', wake);

// ---------- рулетка ----------
const COLS = 9, ROWS = 8, CELL = 264, SPIN = 2900;
let sheet = null, box = null, going = null;
export function roulette() { // один и тот же элемент: список перерисовывается, а колесо крутится дальше
  if (box) return box;
  box = document.createElement('span'); box.className = 'roul'; box.innerHTML = '<img src="icons/roulette.webp" alt="" decoding="async"><canvas hidden></canvas>'; return box;
}
const warmRoulette = () => sheet ??= (async () => { const i = new Image(); i.src = 'icons/roulette-spin.webp'; await i.decode(); return i; })().catch(() => (sheet = null));
export function spin() { // отдаёт длину показа, 0 — крутить не нужно
  if (going || still() || !box) return 0;
  going = (async () => {
    const im = await Promise.race([warmRoulette(), new Promise(r => setTimeout(r, 1500))]); if (!im) return;
    const cv = box.querySelector('canvas'), img = box.querySelector('img'), g = cv.getContext('2d'); cv.width = cv.height = CELL; let shown = -1; const t0 = performance.now();
    await new Promise(done => { const stop = setTimeout(done, SPIN + 600); const f = now => { const k = Math.min(1, Math.max(0, (now - t0) / SPIN)), i = Math.min(COLS * ROWS - 1, Math.round(k * (COLS * ROWS - 1)));
      if (i !== shown) { shown = i; g.clearRect(0, 0, CELL, CELL); g.drawImage(im, i % COLS * CELL, (i / COLS | 0) * CELL, CELL, CELL, 0, 0, CELL, CELL); if (cv.hidden) { cv.hidden = false; img.style.visibility = 'hidden'; } }
      if (k < 1) requestAnimationFrame(f); else { clearTimeout(stop); done(); } }; requestAnimationFrame(f); });
    img.style.visibility = ''; cv.hidden = true; cv.width = cv.height = 0; sheet = null; // лист кадров большой, в памяти не держим
  })().finally(() => { going = null; });
  return SPIN + 300;
}
