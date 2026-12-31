// «Вертушка»: всё, что крутится и двигается само. Ручки меняют настоящие громкость, скорость и эквалайзер,
// стрелки и диффузоры идут от звука, который сейчас играет.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), q = s => c.$('#full').querySelectorAll(s);
const BANDS = { bass: [0, 1], mid: [2, 3, 4], high: [5, 6] };
let c = null, calm = () => false, raf = 0, tap = null, list = [], vu = [], ab = null, say = 0;
// ---------- значения: 0…1, серединой у тона и скорости считается «как в записи» ----------
const get = k => k === 'vol' ? c.$('#vol').value / 100 : k === 'cf' ? c.mixer().cf / 12 : k === 'speed' ? clamp((c.speed() - .7) / .6, 0, 1) : (BANDS[k].reduce((s, b) => s + c.eq()[b], 0) / BANDS[k].length + 12) / 24;
function put(k, v, snap) {
  v = clamp(v, 0, 1); if (snap && k !== 'vol' && k !== 'cf' && Math.abs(v - .5) < .018) v = .5;
  if (k === 'vol') { const e = c.$('#vol'); e.value = Math.round(v * 100); e.dispatchEvent(new Event('input', { bubbles: true })); }
  else if (k === 'cf') { c.setCf(Math.round(v * 12)); sync(); return; }
  else if (k === 'speed') c.setSpeed(Math.round((.7 + v * .6) * 100) / 100);
  else { const g = c.eq().slice(), was = get(k); for (const b of BANDS[k]) g[b] = clamp(Math.round((v === .5 ? 0 : g[b] + (v - was) * 24) * 10) / 10, -12, 12); c.setEq(g); }
  sync(); tell(k);
}
const text = k => { const v = get(k); if (k === 'vol') return Math.round(v * 100) + '%'; if (k === 'cf') return c.mixer().cf ? c.mixer().cf + (document.documentElement.lang === 'en' ? ' s' : ' с') : c.word('выкл'); if (k === 'speed') { const p = Math.round((c.speed() - 1) * 100); return (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%'; } const d = Math.round(v * 24 - 12); return (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d) + (document.documentElement.lang === 'en' ? ' dB' : ' дБ'); };
// подпись на секунду показывает число
function tell(k) { for (const e of q(k === 'speed' ? '.vfade' : `.vk[data-k="${k}"]`)) { const s = (k === 'speed' ? e : e.parentNode).querySelector('small'); s.dataset.n ??= s.textContent; s.textContent = text(k); clearTimeout(s.tm); s.tm = setTimeout(() => { s.textContent = s.dataset.n; delete s.dataset.n; }, 1100); } }
export function sync() {
  if (!c) return; for (const e of q('.vk')) { const v = get(e.dataset.k); e.style.setProperty('--turn', (v * 270 - 135).toFixed(1) + 'deg'); if (e.dataset.k !== 'vol') { e.setAttribute('aria-valuenow', Math.round(v * 100)); e.setAttribute('aria-valuetext', text(e.dataset.k)); } }
  const cs = c.part('cfsay'); if (cs) { const s = c.word('Переход') + ' ' + text('cf'); if (cs.textContent !== s) cs.textContent = s; }
  for (const e of q('.vfade')) { e.style.setProperty('--at', (get('speed') * 100).toFixed(1) + '%'); e.setAttribute('aria-valuenow', Math.round(c.speed() * 100)); e.setAttribute('aria-valuetext', text('speed')); }
  for (const e of q('.vlab > *, .vdust')) for (const a of e.getAnimations()) if (a.playbackRate !== c.speed()) a.playbackRate = c.speed();
}
// ---------- мышь, палец, колёсико, клавиши ----------
let hold = null; const keyOf = e => e.target.closest?.('.vfade') ? 'speed' : e.target.closest?.('.vk')?.dataset.k;
function down(e) {
  const k = keyOf(e); if (!k || e.button) return; const el = e.target.closest('.vk, .vfade'), r = el.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; e.preventDefault(); e.stopPropagation(); (k === 'vol' ? c.$('#vol') : el).focus({ preventScroll: true });
  c.$('#full').classList.add('vptr'); el.setPointerCapture(e.pointerId); el.classList.add('vheld'); const rail = k === 'speed' ? el.querySelector('i').getBoundingClientRect() : null;
  hold = { id: e.pointerId, k, el, v: get(k), a: Math.atan2(y, x), rim: Math.hypot(x, y) > r.width * .22, x: e.clientX, y: e.clientY, rail };
}
function move(e) {
  if (!hold || e.pointerId !== hold.id) return; e.stopPropagation(); const h = hold; let d;
  if (h.rail) d = (e.clientY - h.y) / h.rail.height;
  else if (h.rim) { const r = h.el.getBoundingClientRect(), a = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); d = ((a - h.a + Math.PI * 3) % (Math.PI * 2) - Math.PI) / (Math.PI * 1.5); h.a = a; }
  else d = (e.clientX - h.x - e.clientY + h.y) / 170;
  h.x = e.clientX; h.y = e.clientY; h.v = clamp(h.v + d, -.04, 1.04); cancelAnimationFrame(h.f); h.f = requestAnimationFrame(() => c && put(h.k, h.v, true));
}
function up(e) { if (!hold || e.pointerId !== hold.id) return; e.stopPropagation(); hold.el.classList.remove('vheld'); hold = null; }
function wheel(e) { const k = keyOf(e); if (!k) return; e.preventDefault(); put(k, get(k) + (k === 'speed' ? 1 : -1) * Math.sign(e.deltaY) * (k === 'speed' ? 1 / 60 : k === 'cf' ? 1 / 12 : .04)); }
function dbl(e) { const k = keyOf(e); if (k && k !== 'vol') { e.preventDefault(); put(k, .5); } /* у перехода середина — 6 секунд */ }
function press(e) { c.$('#full').classList.remove('vptr'); const k = keyOf(e); if (!k || e.target.id === 'vol' || e.ctrlKey || e.metaKey) return; const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (e.key === 'Home') put(k, .5); else if (s) put(k, get(k) + s * (k === 'speed' ? 1 / 60 : k === 'cf' ? 1 / 12 : 1 / 24)); else return; e.preventDefault(); e.stopPropagation(); }
// ---------- звук: отвод после эквалайзера, до громкости; на то, что слышно, не влияет ----------
function listen() {
  const x = c.engine.ctx, from = c.engine.filters?.at(-1); if (!x || !from) return null; if (tap?.x === x) return tap;
  const st = new GainNode(x, { channelCount: 2, channelCountMode: 'explicit' }), sp = x.createChannelSplitter(2), an = () => new AnalyserNode(x, { fftSize: 1024, smoothingTimeConstant: 0 });
  from.connect(st); st.connect(sp); const L = an(), Rr = an(), lo = new BiquadFilterNode(x, { type: 'lowpass', frequency: 120 }), hi = new BiquadFilterNode(x, { type: 'highpass', frequency: 5000 }), B = an(), H = an(); sp.connect(L, 0); sp.connect(Rr, 1); st.connect(lo).connect(B); st.connect(hi).connect(H);
  return tap = { x, st, from, L, R: Rr, B, H, buf: new Float32Array(1024), l: 0, r: 0, b: 0, avg: 0, h: 0, out: 0, tw: 0 };
}
const rms = (a, b, n = 1024) => { a.getFloatTimeDomainData(b); let s = 0; for (let i = 1024 - n; i < 1024; i++) s += b[i] * b[i]; return Math.sqrt(s / n); };
// как у настоящего прибора: стрелка идёт плавно и чуть запаздывает. 0 VU примерно −14 дБ
const face = v => clamp(Math.pow(v / .28, .72), 0, 1.12);
let was = 0;
function frame(now) {
  raf = 0; if (!c) return; const on = !c.engine.paused && !document.hidden, t = listen(); if (!t) return; const dt = clamp((now - was) / 1000, .001, .05); was = now;
  const l = on ? face(rms(t.L, t.buf)) : 0, r = on ? face(rms(t.R, t.buf)) : 0, k = 1 - Math.exp(-dt / .085); t.l += (l - t.l) * k; t.r += (r - t.r) * k;
  [t.l, t.r].forEach((v, i) => vu[i]?.style.setProperty('transform', `rotate(${(-46 + v * 82).toFixed(2)}deg)`));
  if (list.length) { const vol = .3 + .7 * c.$('#vol').value / 100, b = on ? rms(t.B, t.buf, 700) : 0, h = on ? rms(t.H, t.buf, 512) : 0; t.avg += (b - t.avg) * (1 - Math.exp(-dt / .7));
    // удар баса толкает диффузор наружу, потом подвес возвращает его
    const want = on ? clamp((b - t.avg * .55) / (t.avg * .9 + .035), 0, 1) * clamp(b * 9, 0, 1) * vol : 0; t.out += (want - t.out) * (1 - Math.exp(-dt / (want > t.out ? .012 : .07))); const tw = on ? clamp(h * 9, 0, 1) * vol : 0; t.tw += (tw - t.tw) * (1 - Math.exp(-dt / .025));
    for (const [e, small] of list) { const v = small ? t.tw : t.out; e.style.opacity = v.toFixed(3); e.style.transform = `scale(${(1 + v * (small ? .012 : .03)).toFixed(4)})`; } }
  if (on || t.l + t.r + t.out + t.tw > .004) raf = requestAnimationFrame(frame);
}
export function run() { if (c && !raf && !document.hidden) { was = performance.now(); raf = requestAnimationFrame(frame); } sync(); }
export function cones(l) { list = calm() ? [] : l; run(); }
// ---------- шкала прибора ----------
const pt = (a, r) => { const t = (a - 90) / 57.2958; return `${(60 + Math.cos(t) * r).toFixed(1)} ${(74 + Math.sin(t) * r).toFixed(1)}`; };
function scale(g) {
  const M = [['20', .1], ['10', .33], ['5', .58], ['3', .7], ['0', .86], ['3', 1.06]], A = v => -46 + v * 82;
  g.innerHTML = `<path class="vs1" d="M${pt(A(0), 52)}A52 52 0 0 1 ${pt(A(.86), 52)}"/><path class="vs2" d="M${pt(A(.86), 52)}A52 52 0 0 1 ${pt(A(1.12), 52)}"/>` + M.map(([n, v], i) => `<path class="${i > 3 ? 'vs2' : 'vs1'}" d="M${pt(A(v), 52)}L${pt(A(v), 57)}"/><text class="${i > 4 ? 'vsr' : ''}" transform="translate(${pt(A(v), 61.5)}) rotate(${A(v).toFixed(1)})">${n}</text>`).join('') + [.02, .18, .25, .41, .49, .64, .78, .93, 1].map(v => `<path class="${v > .86 ? 'vs2' : 'vs1'}" d="M${pt(A(v), 52)}L${pt(A(v), 54.5)}"/>`).join('') + '<text class="vsn" x="60" y="44">VU</text><g class="vneedle vnsh"><path d="M60 74V20"/></g><g class="vneedle"><path d="M60 74V18"/></g>';
  return g.querySelectorAll('.vneedle');
}
// пылинки и волосные царапины: они крутятся вместе с пластинкой, поэтому видно, что она вертится
export function dust(x, n) {
  const S = x.width = x.height = 800, g = x.getContext('2d'); let s = 11 + n * 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 9; i++) r();
  for (let i = 0; i < 70; i++) { const a = r() * 6.283, d = 400 * (.38 + r() * .56); g.fillStyle = `rgb(255 255 255 / ${(.1 + r() * .3).toFixed(2)})`; g.beginPath(); g.arc(400 + Math.cos(a) * d, 400 + Math.sin(a) * d, .5 + r() * .9, 0, 7); g.fill(); }
  for (let i = 0; i < 9; i++) { const a = r() * 6.283, d = 400 * (.42 + r() * .48); g.strokeStyle = `rgb(255 255 255 / ${(.05 + r() * .09).toFixed(2)})`; g.lineWidth = .7; g.beginPath(); g.arc(400, 400, d, a, a + .15 + r() * .5); g.stroke(); }
}
const seen = () => { if (!document.hidden) run(); };
export function on(ctx, isCalm) {
  c = ctx; calm = isCalm; const f = c.$('#full'); vu = [...q('.vvu')].map(e => scale(e.querySelector('[data-vu]'))).map(n => ({ style: { setProperty: (_, v) => n.forEach(x => { x.style.transform = v; }) } }));
  vu.forEach(v => v.style.setProperty('', 'rotate(-46deg)')); ab = new AbortController(); const o = { signal: ab.signal };
  f.addEventListener('pointerdown', down, { ...o, capture: true }); f.addEventListener('pointermove', move, { ...o, capture: true }); for (const n of ['pointerup', 'pointercancel']) f.addEventListener(n, up, { ...o, capture: true });
  f.addEventListener('wheel', wheel, { ...o, passive: false }); f.addEventListener('dblclick', dbl, o); f.addEventListener('keydown', press, o); c.$('#vol').addEventListener('input', sync, o); document.addEventListener('visibilitychange', seen, o); for (const n of ['input', 'click']) document.addEventListener(n, () => setTimeout(sync), o); /* то же самое поменяли в окне «Эквалайзер» */ sync(); setTimeout(sync, 600); run();
}
export function off() { ab?.abort(); c?.$('#full').classList.remove('vptr'); cancelAnimationFrame(raf); raf = 0; hold = null; list = []; vu = []; if (tap) { try { tap.from.disconnect(tap.st); } catch {} tap = null; } c = null; }
