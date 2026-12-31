// «Разрез»: обложку режут пальцем или мышкой под любым углом, половины разъезжаются, под ними следующая песня.
// Влево, вверх и вниз режут дальше, вправо назад. Отпустил рано: разрез срастается.
import { cropOf } from './fit.js';
let c = null, box = null, cv = null, g = null, ro = null, raf = 0, W = 0, H = 0, token = 0, last = 0;
let pic = null, picId = null, drag = null, act = null, mend = null, tap = 0, wait = 0, an = null, src = null, buf = null, low = 0, beatBy = 0, need = false;
const pics = new Map();
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('lite');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function on(ctx) {
  c = ctx; box = c.part('cutbox'); cv = box.querySelector('canvas'); g = cv.getContext('2d');
  ro = new ResizeObserver(() => requestAnimationFrame(size)); ro.observe(box); size();
  box.addEventListener('pointerdown', down); box.addEventListener('pointermove', move); box.addEventListener('pointerup', e => drop(e)); box.addEventListener('pointercancel', e => drop(e, true));
  for (const t of ['touchstart', 'touchmove', 'touchend']) box.addEventListener(t, e => e.stopPropagation(), { passive: true });
  track(c.engine.track);
}
export function off() { cancelAnimationFrame(raf); raf = 0; clearTimeout(wait); ro?.disconnect(); try { src?.disconnect(an); } catch {} c = box = cv = g = an = src = pic = picId = drag = act = mend = null; pics.clear(); token++; }
export function state() { document.getElementById('full')?.style.setProperty('--open', c && !c.engine.paused ? 1 : 0); }

// ---------- картинки ----------
async function art(t) {
  const key = t ? [t.id, !!t.cover, t.art].join() : ''; if (pics.has(key)) return pics.get(key);
  const S = 1000, p = document.createElement('canvas'), x = p.getContext('2d'), u = t ? await c.art(t) : ''; p.width = p.height = S;
  const done = () => { pics.set(key, p); if (pics.size > 5) pics.delete(pics.keys().next().value); return p; };
  if (u) try { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u; await im.decode(); x.imageSmoothingQuality = 'high'; let q = null; try { q = cropOf(im); } catch {} const m = Math.min(im.width, im.height), s = q ? q.s : m; x.drawImage(im, q ? q.x * im.width : (im.width - m) / 2, q ? q.y * im.height : (im.height - m) / 2, s, s, 0, 0, S, S); return done(); } catch {}
  const h = t ? c.hue(t) : 24, q = x.createLinearGradient(0, 0, S * .4, S); q.addColorStop(0, `hsl(${h} 42% 38%)`); q.addColorStop(1, `hsl(${h} 46% 13%)`); x.fillStyle = q; x.fillRect(0, 0, S, S);
  if (t) { x.fillStyle = `hsl(${h} 60% 78%)`; x.font = '700 620px Onest, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText([...(t.artist || t.title || '♪').trim()][0].toUpperCase(), S / 2, S / 2 + 34); }
  return done();
}
export async function track(t) {
  const my = ++token, id = t?.id ?? null, was = picId, auto = performance.now() - (c.engine.autoAt || -1e9) < 400; clearTimeout(wait);
  const next = await art(t); if (my !== token || !c) return; state(); warm();
  if (act && act.id === id) { act.under = next; act.sure = true; picId = id; return wake(); }     // эту песню и открывали пальцем
  if (act) act = null; drag = null; mend = null;
  if (!pic || !t || id === was || calm()) { pic = next; picId = id; need = true; return wake(); } // та же песня с новой обложкой: резать нечего
  picId = id; const a = (Math.random() * .7 + .15) * (Math.random() < .5 ? 1 : -1), m = [W * (.42 + Math.random() * .16), H * (.4 + Math.random() * .2)];
  start(m, [Math.cos(a), Math.sin(a)], { id, name: nameOf(t), under: next, sure: true, hold: auto && !c.engine.paused, slow: auto ? 2.1 : 1 });
}
// следующая и прежняя песни ждут наготове, чтобы под разрезом сразу была картинка
function warm() { for (const t of [c.after?.(), c.before?.()]) if (t) art(t).catch(() => {}); }
function size() { if (!box) return; const k = Math.min(2, devicePixelRatio || 1); W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; cv.width = Math.round(W * k); cv.height = Math.round(H * k); g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); need = true; draw(); } // разрез не прерываем: длинное название песни меняет высоту обложки

// ---------- палец и мышь ----------
const at = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function down(e) { if (e.button || !e.isPrimary || !c.engine.track || !pic) return; if (act) { if (!act.sure || act.hold) return; pic = act.under; act = null; need = true; wake(); } // режут снова, не дожидаясь, пока половины уедут
  const p = at(e); drag = { pid: e.pointerId, from: p, to: p, t: performance.now(), live: false, w: 0 }; }
function move(e) {
  if (!drag || e.pointerId !== drag.pid) return; const p = at(e), dx = p[0] - drag.from[0], dy = p[1] - drag.from[1], l = Math.hypot(dx, dy); drag.to = p;
  if (!drag.live || l < 70) { if (l < 10) return; const go = dx > Math.abs(dy) * .8 ? 'prev' : 'next', t = go === 'next' ? c.after?.() : c.before?.();
    if (drag.live && go === drag.go) { drag.l = l; return wake(); } // сторону уточняем, пока палец рядом: по дуге он сначала уходит вниз
    if (!t) { drag = null; return; } drag.live = true; drag.go = go; drag.id = t.id; drag.name = nameOf(t); box.setPointerCapture(e.pointerId); mend = null; const d = drag; art(t).then(x => { d.under = x; wake(); }); }
  drag.l = l; wake();
}
function drop(e, cancel) {
  const d = drag; if (!d || e.pointerId !== d.pid) return; drag = null;
  if (!d.live) { if (!cancel) { const n = performance.now(); if (n - tap < 340) { tap = 0; c.like(box); } else tap = n; } return; }
  const now2 = d.go === 'next' ? c.after?.() : c.before?.(); // очередь могла поменяться, пока вели разрез
  if (now2 && now2.id !== d.id) { d.id = now2.id; d.name = nameOf(now2); art(now2).then(x => { if (act?.id === now2.id) { act.under = x; wake(); } }); }
  const v = d.l / Math.max(30, performance.now() - d.t), far = d.l > Math.min(W, H) * .32 || (v > .55 && d.l > 46);
  if (cancel || !far || !d.under) { mend = { ...d, t: 0 }; return wake(); }
  if (calm()) { c[d.go](); return; }
  const u = [(d.to[0] - d.from[0]) / d.l, (d.to[1] - d.from[1]) / d.l]; start(d.to, u, { id: d.id, name: d.name, under: d.under, tip: d.to, w: d.w, sure: d.id === picId, slow: 1 });
  const a = act, back = () => { if (c && act === a && !a.sure) { act = null; need = true; wake(); } }, r = c[d.go]();
  clearTimeout(wait); if (!r) { wait = setTimeout(back, 60); return; } r.then(() => setTimeout(back, 300), back); wait = setTimeout(back, 6000); // песня так и не сменилась: возвращаем обложку
}
// ---------- разрез ----------
// где прямая через точку m выходит за край обложки
function edge(m, u, s) { let k = 1e9; for (const i of [0, 1]) { const L = i ? H : W, d = u[i] * s; if (Math.abs(d) > 1e-4) k = Math.min(k, ((d > 0 ? L : 0) - m[i]) / d); } return [m[0] + u[0] * s * (k + 6), m[1] + u[1] * s * (k + 6)]; }
function start(m, u, more) { const A = edge(m, u, -1), B = edge(m, u, 1); act = { A, B, u, n: [-u[1], u[0]], t: 0, tip: A, w: 0, ...more }; act.d0 = Math.hypot(act.tip[0] - A[0], act.tip[1] - A[1]) / Math.hypot(B[0] - A[0], B[1] - A[1]); if (act.hold) beatBy = performance.now() + 700; wake(); }
// ждём ближайший удар баса: на нём и режем
function beat() {
  const e = c.engine; if (performance.now() > beatBy || !e.ctx || !e.bus) return true;
  if (!an) { an = e.ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0; src = e.bus; src.connect(an); buf = new Uint8Array(an.frequencyBinCount); }
  an.getByteFrequencyData(buf); let s = 0; for (let i = 1; i < 5; i++) s += buf[i]; const hit = low && s > low * 1.14 && s > 300; low = low ? low * .8 + s * .2 : s; if (hit) low = 0; return hit;
}
function wake() { if (!raf && c) { last = 0; raf = requestAnimationFrame(frame); } }
function frame(now) {
  raf = 0; if (!c) return; const dt = last ? Math.min(40, now - last) : 16; last = now;
  if (drag?.live) { const w = clamp(drag.l * .085, 0, 32); drag.w += (w - drag.w) * .35; }
  if (mend) { mend.t += dt / 260; if (mend.t >= 1) { mend = null; need = true; } }
  if (act) { if (act.hold) { if (beat()) { act.hold = false; } } else act.t += dt / act.slow; if (act.t > RUN * (1 - act.d0) + PART) { if (act.sure) { pic = act.under; act = null; need = true; } } }
  draw(); if (drag?.live || mend || act || need) raf = requestAnimationFrame(frame); need = false;
}
const RUN = 190, PART = 680;
function cover(p, dim = 0, z = 1) { const s = Math.max(W, H) * z; g.drawImage(p, (W - s) / 2, (H - s) / 2, s, s); if (dim > .004) { g.fillStyle = `rgb(0 0 0 / ${dim.toFixed(3)})`; g.fillRect(-9, -9, W + 18, H + 18); } }
const nameOf = t => t ? [t.title || '', t.artist || ''] : null;
// название песни, которая откроется: лежит вдоль разреза, под половинками обложки
function words(A, B, name, at, a) {
  if (!name || a < .01) return; let an = Math.atan2(B[1] - A[1], B[0] - A[0]); const flip = Math.abs(an) > Math.PI / 2 + .01; if (flip) an += Math.PI;
  const len = Math.hypot(B[0] - A[0], B[1] - A[1]); g.save(); g.globalAlpha = a; g.fillStyle = '#fbf6f0'; g.shadowColor = 'rgb(0 0 0 / .55)'; g.shadowBlur = 14; g.textBaseline = 'middle';
  if (at === 'slit') { g.translate(...A); g.rotate(an); g.textAlign = flip ? 'right' : 'left'; g.font = '700 24px Onest, sans-serif'; g.fillText(name.filter(Boolean).join(' · '), (flip ? -1 : 1) * Math.min(26, len * .1), 1); }
  else { const fit = (s, w, px) => { g.font = `${w} ${px}px Onest, sans-serif`; const m = g.measureText(s).width, k = Math.min(1, len * .74 / (m || 1)); g.font = `${w} ${px * k}px Onest, sans-serif`; return px * k; }, big = clamp(W * .1, 28, 72);
    g.translate((A[0] + B[0]) / 2, (A[1] + B[1]) / 2); g.rotate(an); g.textAlign = 'center'; const h = fit(name[0], 800, big); g.fillText(name[0], 0, -h * .18); fit(name[1], 600, big * .46); g.fillText(name[1], 0, h * .62); }
  g.restore();
}
function wedge(A, B, n, w) { const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; const P = new Path2D(); P.moveTo(A[0] + n[0] * w, A[1] + n[1] * w); P.quadraticCurveTo(m[0] + n[0] * w * .7, m[1] + n[1] * w * .7, B[0], B[1]); P.quadraticCurveTo(m[0] - n[0] * w * .7, m[1] - n[1] * w * .7, A[0] - n[0] * w, A[1] - n[1] * w); return P; }
// щель: под ней следующая обложка, по краям тень и светлый срез
function slit(A, B, w, under, name) {
  const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, n = [-(B[1] - A[1]) / l, (B[0] - A[0]) / l], P = wedge(A, B, n, w); if (w < .2) return;
  g.save(); const area = new Path2D(P); area.closePath(); g.clip(area); if (under) { cover(under, .42, 1.12); words(A, B, name, 'slit', 1); } else { g.fillStyle = '#0b0908'; g.fillRect(0, 0, W, H); }
  for (const [k, a] of [[18, .1], [11, .16], [6, .24], [3, .3]]) { g.lineWidth = Math.min(k, w * 1.2); g.strokeStyle = `rgb(0 0 0 / ${a})`; g.stroke(P); } g.restore();
  g.lineWidth = 1.3; g.strokeStyle = 'rgb(255 250 242 / .82)'; g.stroke(P);
}
function draw() {
  if (!g || !W || !pic) return; g.clearRect(0, 0, W, H);
  if (act && !act.hold) {
    const { A, B, n, u } = act, run = RUN * (1 - act.d0), k = run ? clamp(act.t / run, 0, 1) : 1, full = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (k < 1) { const p = act.d0 + (1 - act.d0) * k, T = [A[0] + (B[0] - A[0]) * p, A[1] + (B[1] - A[1]) * p]; cover(pic); slit(A, T, Math.max(act.w, full * p * .02), act.under, act.name); return; }
    const q = clamp((act.t - run) / PART, 0, 1), e = q < .16 ? q * .32 : .0512 + Math.pow((q - .16) / .84, 2.1) * .9488, far = Math.hypot(W, H) * .78, o = 5 + e * far, rot = .012 + e * .16;
    cover(act.under, .42 * (1 - Math.min(1, q * 1.1)), 1.12 - .12 * (1 - (1 - q) ** 3)); words(A, B, act.name, 'open', 1 - clamp((q - .62) / .38, 0, 1)); const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], L = 3000;
    for (const s of [1, -1]) {
      g.save(); g.translate(m[0] + n[0] * o * s, m[1] + n[1] * o * s); g.rotate(rot * s); g.transform(u[0], u[1], n[0], n[1], 0, 0); // теперь x идёт вдоль разреза, y поперёк
      const d = 16 + e * 70, sh = g.createLinearGradient(0, 0, 0, -s * d); sh.addColorStop(0, `rgb(0 0 0 / ${.62 - e * .3})`); sh.addColorStop(.35, `rgb(0 0 0 / ${.26 - e * .12})`); sh.addColorStop(1, 'rgb(0 0 0 / 0)'); g.fillStyle = sh; g.fillRect(-L, s > 0 ? -d : 0, L * 2, d);
      g.beginPath(); g.rect(-L, s > 0 ? 0 : -L, L * 2, L); g.clip(); g.save(); g.transform(u[0], n[0], u[1], n[1], 0, 0); g.translate(-m[0], -m[1]); cover(pic); g.restore();
      const li = g.createLinearGradient(0, 0, 0, s * 26); li.addColorStop(0, 'rgb(255 255 255 / .2)'); li.addColorStop(1, 'rgb(255 255 255 / 0)'); g.fillStyle = li; g.fillRect(-L, s > 0 ? 0 : -26, L * 2, 26); g.fillStyle = '#f3ede4'; g.fillRect(-L, s > 0 ? 0 : -2.2, L * 2, 2.2);
      g.restore();
    }
    return;
  }
  cover(pic); const d = drag?.live ? drag : mend; if (!d) return;
  const back = d === mend ? 1 - Math.pow(mend.t, .7) : 1, l = d.l || 1, u = [(d.to[0] - d.from[0]) / l, (d.to[1] - d.from[1]) / l], A = edge(d.from, u, -1); slit(A, [A[0] + (d.to[0] - A[0]) * (.4 + .6 * back), A[1] + (d.to[1] - A[1]) * (.4 + .6 * back)], d.w * back, d.under, d.name);
}
