// Тема «Вертушка» на телефоне: пластинка нарезана из громкости самой песни, игла едет от края к середине.
// Песню двигают иглой или самой пластинкой. Фон и конверты берут цвет обложки.
import { fitRound } from './fit.js';
import { mainColor, pairOf, fallback, seen, css, colorOf } from './tone.js';
const R_OUT = .955, LAB = .3, R_IN = LAB + .055;   // всё в долях радиуса пластинки
const PX = .893, PY = -1.116, L = 1.395;           // где стоит ось иглы и длина руки
const D = Math.hypot(PX, PY), TO_C = Math.atan2(-PY, -PX), REST = -6.5, DEG = 180 / Math.PI;
const TURN = 60;                                   // один оборот пальцем двигает песню на минуту
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ringOf = p => R_OUT - (R_OUT - R_IN) * p;
const angOf = r => (TO_C - Math.acos(clamp((D * D + L * L - r * r) / (2 * D * L), -1, 1))) * DEG - 90;
const ringAt = deg => Math.sqrt(D * D + L * L - 2 * D * L * Math.cos(clamp(TO_C - (deg + 90) / DEG, 0, 1.2)));

const ready = img => img.complete && img.naturalWidth ? Promise.resolve() : new Promise((a, b) => { img.addEventListener('load', a, { once: true }); img.addEventListener('error', b, { once: true }); });
async function toneOfImg(img) { try { await ready(img); return mainColor(img); } catch { return null; } }

// ---------- пластинка ----------
function cut(canvas, peaks, h, s, bright, size) {
  const k = Math.min(2, devicePixelRatio || 1), w = Math.round(size * 2 * k); canvas.width = canvas.height = w;
  const g = canvas.getContext('2d'); g.translate(w / 2, w / 2); g.scale(w / 2, w / 2);
  const px = 1 / size, P = [...(peaks || '55555555')].map(Number), n = P.length, sat = Math.min(60, s * 100);
  if (!bright) { g.fillStyle = `hsl(${h} ${sat * .6}% 7%)`; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); }
  for (let r = R_OUT; r > R_IN; r -= 1.15 * px) {
    const t = (R_OUT - r) / (R_OUT - R_IN) * (n - 1), i = Math.floor(t), v = ((P[i] * (1 - t + i) + (P[i + 1] ?? P[i]) * (t - i)) - 1) / 8;
    const j = .82 + .36 * Math.abs(Math.sin(r * 911) * Math.sin(r * 317)), a = clamp(v * j, 0, 1);
    g.strokeStyle = bright ? `hsl(${h} ${sat}% ${20 + a * 44}%)` : `hsl(${h} ${sat * .7}% ${9 + a * 15}%)`; g.lineWidth = (.6 + a * .3) * px;
    g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
  }
  if (!bright) { g.strokeStyle = 'rgb(255 255 255/.26)'; g.lineWidth = 1.2 * px; g.beginPath(); g.arc(0, 0, 1 - px, 0, 7); g.stroke(); }
}
const ARM = `<svg viewBox="-60 -80 120 400" aria-hidden="true"><defs><linearGradient id="vArm" x1="0" x2="1"><stop offset="0" stop-color="#8b857c"/><stop offset=".42" stop-color="#fffdf8"/><stop offset="1" stop-color="#8f897f"/></linearGradient></defs>
  <g class="vshade"><path d="M0 0L17 214L0 300" /></g>
  <path d="M0 0V-38" stroke="#24201d" stroke-width="24" stroke-linecap="round"/><path d="M-11-30H11M-11-37H11" stroke="#5b544d" stroke-width="1.5"/>
  <path d="M0 0L17 214L0 300" stroke="#4d473f" stroke-width="10.500"/><path d="M0 0L17 214L0 300" stroke="#ece7de" stroke-width="7"/><path d="M-1.5 0L15.500 214L-1 299" stroke="#fff" stroke-width="1.8"/>
  <g transform="translate(17 214) rotate(11.200)"><path d="M-10 34H10L12 84Q0 94-12 84Z" fill="#1d1917" stroke="#55504a" stroke-width="1"/><path d="M12 62L25 56" stroke="#d9d3c8" stroke-width="3.500" stroke-linecap="round"/><circle cy="80" r="3.500" fill="#ff5a36"/></g>
  <circle r="21" fill="url(#vArm)"/><circle r="9" fill="#24201d"/></svg>`;

let coverEye = null; // картинка сначала приходит маленькой, потом большой: подгоняем под круг каждую
const fitAll = l => { for (const m of l) for (const i of m.type === 'attributes' ? [m.target] : m.addedNodes) if (i.tagName === 'IMG') fitRound(i); };
let c, deck, arm, discs, cur = 0, id = null, key = '', size = 0, last = 99, drag = null, tone = null, ro = null, look = 0, pad;
const root = document.documentElement;
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function aim(p) { const r = ringOf(p); setArm(angOf(r)); discs[cur].style.setProperty('--cut', (r * 100 / 1).toFixed(2) + '%'); }
function setArm(a) { arm.style.rotate = a.toFixed(3) + 'deg'; last = a; }
function press(d) { // нарезать пластинку заново: новая песня, другой размер экрана или дождались громкости
  const t = c.engine.track; if (!t || !size) return;
  const k = [t.id, t.peaks?.length, Math.round(size), tone?.h | 0, tone?.s?.toFixed(2)].join(); if (d.dataset.k === k) return; d.dataset.k = k;
  const [a, b] = d.querySelectorAll('canvas'); cut(a, t.peaks, tone?.h || 0, tone?.s || 0, false, size); cut(b, t.peaks, tone?.h || 0, tone?.s || 0, true, size);
}
function paintTone(q) {
  const m = pairOf(q), sh = [q[0], Math.min(q[1], .5) * .8]; tone = { h: q[0], s: q[1] };
  for (const [k, v] of Object.entries({ '--vb': m.bg, '--vi': m.ink, '--vd': css(...sh, .1), '--vd2': css(...sh, .16), '--vl': css(q[0], Math.min(.8, q[1] * 1.2), .8) })) root.style.setProperty(k, v);
  root.classList.toggle('vlight', m.dark); if (discs) press(discs[cur]);
}
const label = async d => {
  const t = c.engine.track, box = d.querySelector('.vlab'), my = ++look; box.innerHTML = t ? c.coverHTML(t) : ''; if (!t) return;
  c.hydrateIn(box, true); const img = box.querySelector('img'); if (!img) { paintTone(fallback(t)); return; }
  paintTone(seen.get(t.id) || fallback(t));
  const q = await colorOf(t.id, img); if (my === look && deck && q) paintTone(q);
};
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('lite');

export function track(t) {
  if (!deck) return; const k = t ? [t.id, !!t.cover, t.art].join() : ''; 
  deck.classList.toggle('vempty', !t);
  if (k === key) { if (t) press(discs[cur]); return; }
  const was = id, swap = id && t && t.id !== id && !calm(); key = k; id = t?.id || null;
  if (!t) { setArm(REST); return; }
  if (!swap) { label(discs[cur]); press(discs[cur]); tick(c.engine.position, c.engine.duration, true); return; }
  // рука поднимается, старая пластинка уезжает, новая ложится, рука опускается на край
  const old = discs[cur]; cur ^= 1; const nu = discs[cur]; if (drag?.on) c.commit(null); drag = null; /* песня сменилась под пальцем: отпускаем перемотку, иначе часы замрут */ deck.classList.remove('vscrub', 'vgrab');
  deck.classList.add('vswap'); setArm(REST); clearTimeout(deck.tm);
  for (const d of discs) d.getAnimations().forEach(a => a.cancel()); old.hidden = nu.hidden = false; nu.style.setProperty('--cut', R_OUT * 100 + '%');
  nu.dataset.k = ''; label(nu); press(nu);
  const e = 'cubic-bezier(.45,.05,.25,1)', back = was === c.prevId?.();
  old.animate([{ translate: '0 0' }, { translate: `${back ? 135 : -135}% -8%` }], { duration: 620, delay: 120, easing: e, fill: 'forwards' });
  nu.animate([{ translate: `${back ? -135 : 135}% 8%` }, { translate: '0 0' }], { duration: 680, delay: 220, easing: e, fill: 'backwards' });
  deck.tm = setTimeout(() => { if (!deck) return; old.hidden = true; for (const x of old.querySelectorAll('canvas')) x.width = x.height = 0; old.dataset.k = ''; deck.classList.remove('vswap'); tick(c.engine.position, c.engine.duration, true); }, 920);
}
export function tick(pos, dur, force) {
  if (!deck || deck.classList.contains('vswap') || !c.engine.track || !dur) return;
  const p = clamp(pos / dur, 0, 1), a = angOf(ringOf(p));
  if (force || Math.abs(a - last) > .05) aim(p);
}
export function state() { if (deck && c.engine.track) press(discs[cur]); }

// ---------- палец на пластинке и на игле ----------
function grab(e) {
  if (!c.engine.track || !c.engine.duration || deck.classList.contains('vswap') || e.button || drag) return; // второй палец не перехватывает перемотку
  const r = pad.getBoundingClientRect(), R = r.width / 2, x = (e.clientX - r.left) / R - 1, y = (e.clientY - r.top) / R - 1;
  // близко к руке берём иглу, иначе саму пластинку
  const a = (last + 90) / DEG, vx = x - PX, vy = y - PY, along = vx * Math.cos(a) + vy * Math.sin(a), off = Math.abs(-vx * Math.sin(a) + vy * Math.cos(a));
  const needle = along > .35 && along < L + .16 && off < Math.max(.13, 26 / R), dist = Math.hypot(x, y);
  if (!needle && dist > 1) return;
  e.preventDefault(); deck.setPointerCapture(e.pointerId);
  const ang = Math.atan2(vy, vx) * DEG - 90;
  drag = { needle, R, id: e.pointerId, from: c.engine.position, pos: c.engine.position, d0: last - ang, a: Math.atan2(y, x), turn: 0, r0: parseFloat(discs[cur].querySelector('.vlab').style.rotate) || 0, sx: e.clientX, sy: e.clientY, on: false };
}
function move(e) {
  if (!drag || e.pointerId !== drag.id) { if (e.pointerType === 'mouse' && !drag) hover(e); return; }
  if (!drag.on) { if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return; drag.on = true; deck.classList.add('vscrub'); deck.classList.toggle('vgrab', drag.needle); }
  const r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / drag.R - 1, y = (e.clientY - r.top) / drag.R - 1, dur = c.engine.duration;
  if (drag.needle) {
    const a = clamp(Math.atan2(y - PY, x - PX) * DEG - 90 + drag.d0, angOf(R_OUT), angOf(R_IN));
    drag.pos = clamp((R_OUT - ringAt(a)) / (R_OUT - R_IN), 0, 1) * dur;
  } else {
    const a = Math.atan2(y, x), d = ((a - drag.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; drag.a = a;
    if (Math.hypot(x, y) > .08) drag.turn += d; 
    const p = clamp(drag.from + drag.turn / (Math.PI * 2) * TURN, 0, dur); drag.pos = p; drag.turn = (p - drag.from) / TURN * Math.PI * 2; // у начала и конца песни пластинка упирается
    discs[cur].querySelector('.vlab').style.rotate = (drag.r0 + drag.turn).toFixed(4) + 'rad';
  }
  drag.pos = Math.min(drag.pos, Math.max(0, dur - .5));
  aim(drag.pos / dur); c.preview(drag.pos);
  const df = Math.round(drag.pos - drag.from); c.part('vtime').textContent = fmt(drag.pos); c.part('vdiff').textContent = (df < 0 ? '−' : '+') + fmt(Math.abs(df));
}
function drop(e, cancel) {
  if (!drag || (e && e.pointerId !== drag.id)) return; const d = drag; drag = null; deck.classList.remove('vscrub', 'vgrab');
  if (!d.on) { if (!cancel && Math.hypot(...local(e)) < 1) tap(); return; }
  c.commit(cancel ? null : d.pos); if (cancel) tick(d.from, c.engine.duration, true);
}
const local = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1]; };
function hover(e) { const [x, y] = local(e), a = (last + 90) / DEG, vx = x - PX, vy = y - PY, al = vx * Math.cos(a) + vy * Math.sin(a), of = Math.abs(-vx * Math.sin(a) + vy * Math.cos(a)); deck.classList.toggle('vhand', Math.hypot(x, y) < 1 || (al > .35 && al < L + .16 && of < .13)); }
let tapAt = 0;
function tap() { const n = Date.now(); if (n - tapAt < 340) { tapAt = 0; c.like(deck); } else tapAt = n; }
// громкость крутится ручкой: внутри настоящий ползунок, он работает и с клавиатуры
const knob = () => { const v = c.$('#vol'), k = c.part('knob'); if (v && k) k.style.setProperty('--turn', -135 + v.value * 2.7 + 'deg'); };

export function on(ctx) {
  c = ctx; deck = c.part('deck'); if (!deck) return; key = ''; id = null; cur = 0; last = 99;
  const disc = '<div class="vdisc"><canvas></canvas><canvas class="vcut"></canvas><div class="vlab"></div></div>';
  deck.innerHTML = `<div class="vplate"></div><div class="vpad">${disc}${disc}<div class="vshine"></div><i class="vpin"></i></div><div class="vbase"></div><div class="varm">${ARM}</div>`;
  discs = [...deck.querySelectorAll('.vdisc')]; discs[1].hidden = true; arm = deck.querySelector('.varm'); pad = deck.querySelector('.vpad'); setArm(REST);
  deck.onpointerdown = grab; deck.onpointermove = move; deck.onpointerup = e => drop(e); deck.onpointercancel = e => drop(e, true);
  ro = new ResizeObserver(() => { const s = pad.offsetWidth / 2; if (s && Math.abs(s - size) > 1) { size = s; press(discs[cur]); } }); ro.observe(pad); size = pad.offsetWidth / 2;
  const np = document.querySelector('.np-cover'); coverEye = new MutationObserver(fitAll);
  for (const x of [np, ...deck.querySelectorAll('.vlab')]) if (x) coverEye.observe(x, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  const i = np?.querySelector('img'); if (i) fitRound(i);
  c.$('#vol').addEventListener('input', knob); knob(); setTimeout(knob, 600);
}
export function off() {
  coverEye?.disconnect(); coverEye = null; for (const i of document.querySelectorAll('.np-cover img')) i.style.content = '';
  ro?.disconnect(); clearTimeout(deck?.tm); if (drag && c) c.commit(null); c?.$('#vol')?.removeEventListener('input', knob);
  deck = null; discs = null; drag = null; ro = null; look++;
  for (const k of ['--vb', '--vi', '--vd', '--vd2', '--vl']) root.style.removeProperty(k); root.classList.remove('vlight');
}
// ---------- корешки в библиотеке: цвет настоящей обложки ----------
const spine = (li, q) => { const m = pairOf(q, 6, .17, .8); li.style.setProperty('--sb', m.bg); li.style.setProperty('--si', m.ink); li.classList.toggle('sdark', !m.dark); };
export function rows(box, getT) {
  for (const li of box.querySelectorAll('.row:not([data-sp])')) {
    li.dataset.sp = 1; const i = li.dataset.id, q = seen.get(i); spine(li, q || fallback(getT(i))); if (q) continue;
    const img = li.querySelector('img.cov'); if (!img) continue;
    (async () => { for (let n = 0; n < 40 && !img.getAttribute('src'); n++) { await new Promise(r => setTimeout(r, 60)); if (!li.isConnected) return; }
      if (/^https?:/.test(img.src)) return; const t = await toneOfImg(img); if (t) { seen.set(i, t); if (li.isConnected) spine(li, t); } })();
  }
}
