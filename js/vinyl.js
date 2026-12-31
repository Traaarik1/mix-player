// Тема «Вертушка»: пластинка нарезана из громкости самой песни, игла едет от края к середине.
// Песню двигают иглой или самой пластинкой. Фон и конверты берут цвет обложки.
import { fitRound } from './fit.js';
import { paintLater, shade, lin, hexLin } from './scene.js';
import * as ctl from './vctl.js';
import * as pult from './pult.js';
import { mainColor, pairOf, fallback, seen, css, colorOf } from './tone.js';
const R_OUT = .955, LAB = .3, R_IN = LAB + .055;   // всё в долях радиуса пластинки
let PX, PY, L, D, TO_C, REST; const DEG = 180 / Math.PI;
// где стоит ось иглы и длина руки: на компьютере корпус шире, на телефоне рука ближе к пластинке
function place(wide) { [PX, PY, L, REST] = wide ? [1.2, -.87, 1.5, -1] : [.893, -1.116, 1.395, -6.5]; D = Math.hypot(PX, PY); TO_C = Math.atan2(-PY, -PX); }
place(false);
const TURN = 60;                                   // один оборот пальцем двигает песню на минуту
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ringOf = p => R_OUT - (R_OUT - R_IN) * p;
const angOf = r => (TO_C - Math.acos(clamp((D * D + L * L - r * r) / (2 * D * L), -1, 1))) * DEG - 90;
const ringAt = deg => Math.sqrt(D * D + L * L - 2 * D * L * Math.cos(clamp(TO_C - (deg + 90) / DEG, 0, 1.2)));

const ready = img => img.complete && img.naturalWidth ? Promise.resolve() : new Promise((a, b) => { img.addEventListener('load', a, { once: true }); img.addEventListener('error', b, { once: true }); });
async function toneOfImg(img) { try { await ready(img); return mainColor(img); } catch { return null; } }

// ---------- пластинка ----------

let coverEye = null; // картинка сначала приходит маленькой, потом большой: подгоняем под круг каждую
const fitAll = l => { for (const m of l) for (const i of m.type === 'attributes' ? [m.target] : m.addedNodes) if (i.tagName === 'IMG') fitRound(i); };
let scene, armC, armS, sha; let c, deck, arm, discs, cur = 0, id = null, key = '', size = 0, last = 99, drag = null, tone = null, ro = null, look = 0, pad;
const root = document.documentElement;
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function aim(p) { const r = ringOf(p); setArm(angOf(r)); discs[cur].style.setProperty('--cut', (r * 100 / 1).toFixed(2) + '%'); }
function setArm(a) { arm.style.rotate = sha.style.rotate = a.toFixed(3) + 'deg'; last = a; }
function press(d) { // нарезать пластинку заново: новая песня, другой размер экрана или дождались громкости
  const t = c.engine.track; if (!t || !size) return;
  const k = [t.id, t.peaks?.length, Math.round(size), tone?.h | 0, tone?.s?.toFixed(2)].join(); if (d.dataset.k === k) return; d.dataset.k = k;
  const P = [...(t.peaks || '55555555')].map(Number), pk = new Float32Array(64).map((_, i) => { const x = i / 63 * (P.length - 1), n = Math.floor(x); return Math.max(.02, ((P[n] * (1 - x + n) + (P[n + 1] ?? P[n]) * (x - n)) - 1) / 8); });
  [...d.querySelectorAll('canvas:not(.vdust)')].forEach((x, played) => paintLater(x, { w: size * 2, h: size * 2, off: [size, size], R: size, kind: 1, played, pk, ...inks() }, () => !!deck && d.dataset.k === k));
}
function paintTone(q) {
  const m = pairOf(q), sh = [q[0], Math.min(q[1], .5) * .8]; tone = { h: q[0], s: q[1], bg: m.bg };
  const dress = () => { for (const [k, v] of Object.entries({ '--vb': m.bg, '--vi': m.ink, '--vd': css(...sh, .1), '--vd2': css(...sh, .16), '--vl': css(q[0], Math.min(.8, q[1] * 1.2), .8) })) root.style.setProperty(k, v); root.classList.toggle('vlight', m.dark); };
  if (discs) press(discs[cur]); if (!discs || !gear(dress)) dress(); // цвет надписей меняется вместе с готовой сценой
}
// цвета сцены: корпус почти чёрный с оттенком обложки, колонки и диффузоры цветнее
function inks() { const h = tone?.h || 0, s = Math.min(.62, tone?.s || 0); return { cTab: hexLin(tone?.bg || '#333'), cBody: lin(h, s * .35, .13), cSpk: lin(h, s * .3, .155), cCone: lin(h, s * .5, .3), cAcc: lin(h, Math.min(.75, s * 1.3), .62) }; }
let gearKey = '', gearN = 0, dressed = null; const LAMP = [-1.12, .66];
// отдаёт true, если сцена будет перерисована: тогда и цвета темы она поменяет сама, когда будет готова
function gear(dress) {
  if (!deck || !size) return; const full = c.$('#full'), W = full.clientWidth, H = full.clientHeight; if (!pad.offsetWidth || !pad.getClientRects().length) return; const wide = matchMedia('(min-width: 1000px)').matches, o = full.getBoundingClientRect(); if (!W || !H) return;
  if (dress && scene.dataset.ok) dressed = dress; else if (dress) dress();
  const k = [W, H, Math.round(size), tone?.h | 0, tone?.s?.toFixed(2), ...['.vamp', '.vspks', '.vbar', '.vpult', '.vpnow'].flatMap(x => { const r = c.$('#full').querySelector(x)?.getBoundingClientRect(); return r ? [r.left | 0, r.top | 0, r.width | 0] : []; }), pad.getBoundingClientRect().left | 0].join(); if (k === gearKey) { if (dress && !gearBusy) { dress(); dressed = null; } return true; } gearKey = k;
  const at = e => { const r = e?.getBoundingClientRect(); return r && r.width ? [r.left - o.left + r.width / 2, r.top - o.top + r.height / 2, r.width / 2, r.height / 2] : null; };
  const pd = at(pad), rel = b => b ? [(b[0] - pd[0]) / size, (b[1] - pd[1]) / size, b[2] / size, b[3] / size] : [0, 0, 0, 0], drv = [], sp = [...full.querySelectorAll('.vspk')].map(at).filter(Boolean).map(rel);
  for (const [x, y, w, h] of sp) { const r = w * .8, t = w * .4, two = h / w > 2.5, gap = (h * 2 - w * .95 - t * 2 - r * (two ? 4 : 2)) / (two ? 4 : 3); let q = y - h + gap + t; drv.push(x, q, t, 1); q += t + gap + r; drv.push(x, q, r, 0); if (two) drv.push(x, q + r * 2 + gap, r, 0); }
  const b = at(full.querySelector('.vbar')); const grl = [0, 0, 0, 0]; if (b && !wide) { const [x, y, w, h] = rel(b), r = h * .8; for (const e of [-1, 1]) drv.push(x + e * (w - r - 14 / size), y, r, 0);  }
  const A = rel(at(full.querySelector('.vamp'))), kn = [], vus = [...full.querySelectorAll('.vvu')].map(at).filter(Boolean).flatMap(rel); for (const e of full.querySelectorAll('.vk')) { const q = at(e); if (q) { const z = rel(q); kn.push(z[0], z[1], z[2], wide ? .14 : 0); } } while (kn.length < 20) kn.push(0); const pan = rel(at(full.querySelector('.vpult'))), pads = [...full.querySelectorAll('.vpult .vpd')].map(at).filter(Boolean).slice(0, 7).flatMap(rel); while (pads.length < 28) pads.push(0); while (vus.length < 8) vus.push(0);
  const cones = []; for (let i = 0; i < drv.length; i += 4) cones.push(drv.slice(i, i + 4));
  while (drv.length < 24) drv.push(0); while (sp.length < 2) sp.push([0, 0, 0, 0]);
  const U = { R: size, kind: 0, L, wide: wide ? 1 : 0, pv: [PX, PY], body: rel(at(deck.querySelector('.vbody'))), 'kn[0]': kn, amp: A, 'vu[0]': vus, btn: rel(at(full.querySelector('.vstart'))), lamp: LAMP, ex: -1, lit: 0, slot: rel(at(full.querySelector('.vfade i'))), pan, 'pad[0]': pads, xfs: rel(at(full.querySelector('.vxf i'))), 'spk[0]': sp.flat(), 'drv[0]': drv, grl, ...inks() };
  const my = ++gearN, live = () => my === gearN && !!deck, jobs = [], next = document.createElement('canvas'); next.className = 'vscene'; gearBusy = true;
  const later = (x, u) => { jobs.push(paintLater(x, u, live)); return x; };
  later(next, { ...U, w: W, h: H, off: [pd[0], pd[1]] });
  // вырезки той же сцены: диффузор выдвинут, лампа горит. Проявляются поверх, и свет на них настоящий
  const patch = (x, y, r, more) => { const e = document.createElement('canvas'), q = Math.ceil(r * size), X = Math.floor(pd[0] + x * size) - q, Y = Math.floor(pd[1] + y * size) - q; e.className = 'vpatch'; Object.assign(e.style, { left: X + 'px', top: Y + 'px', width: q * 2 + 'px', height: q * 2 + 'px' }); return later(e, { ...U, ...more, w: q * 2, h: q * 2, off: [pd[0] - X, pd[1] - Y] }); };
  const mv = cones.map(q => { const e = patch(q[0], q[1], q[2] * .885, { ex: 1 }); e.classList.add('vconeup'); return [e, q[3]]; }); let lampE = null; if (wide) { lampE = patch(LAMP[0] + .13, LAMP[1] - .06, .5, { lit: 1 }); lampE.classList.add('vlampon'); }
  const gp = full.querySelector('.vgrip'); let grip = () => {}; if (gp && wide) { const gw = Math.ceil(size * .2), gh = Math.ceil(size * .14), [a, b] = gp.querySelectorAll('canvas'); const x2 = later(document.createElement('canvas'), { ...U, kind: 5, w: gw, h: gh, off: [gw / 2, gh / 2] }); grip = () => { for (const x of [a, b]) Object.assign(x.style, { width: gw + 'px', height: gh + 'px', left: -gw / 2 + 'px', top: -gh / 2 + 'px' }); copy(x2, b); shade(b, a, size * .012); }; }
  const g2 = full.querySelector('.vgrip2'); let grip2 = () => {}; if (g2?.getClientRects().length) { const gw = Math.ceil(size * .17), gh = Math.ceil(size * .24), [a, b] = g2.querySelectorAll('canvas'), x2 = later(document.createElement('canvas'), { ...U, kind: 6, w: gw, h: gh, off: [gw / 2, gh / 2] }); grip2 = () => { for (const x of [a, b]) Object.assign(x.style, { width: gw + 'px', height: gh + 'px', left: -gw / 2 + 'px', top: -gh / 2 + 'px' }); copy(x2, b); shade(b, a, size * .012); }; }
  const aw = size * .6, ah = size * (L + .5), arm2 = later(document.createElement('canvas'), { w: aw, h: ah, off: [aw / 2, size * .36], R: size, kind: 2, L, wide: 0, ...inks() }), up = size * .36, soft = size * .02;
  // всё готово: меняем сцену, вырезки, руку и цвета одним кадром
  Promise.all(jobs).then(ok => {
    if (!live()) return; gearBusy = false; const good = ok[0]; full.classList.toggle('vflat', !good); next.dataset.ok = 1; scene.replaceWith(next); scene = next;
    full.querySelectorAll('.vpatch').forEach(e => e.remove()); scene.after(...mv.map(x => x[0]), ...(lampE ? [lampE] : [])); ctl.cones(mv);
    if (good) { grip(); grip2(); copy(arm2, armC); for (const x of [armC, armS]) Object.assign(x.style, { width: aw + 'px', height: ah + 'px', left: -aw / 2 + 'px', top: -up + 'px' }); shade(armC, armS, soft); }
    dressed?.(); dressed = null;
  });
  return true;
}
let gearBusy = false;
const copy = (a, b) => { b.width = a.width; b.height = a.height; b.getContext('2d').drawImage(a, 0, 0); };
const label = async d => {
  const t = c.engine.track, box = d.querySelector('.vlab'), my = ++look; box.innerHTML = t ? c.coverHTML(t) : ''; if (!t) return;
  c.hydrateIn(box, true); const img = box.querySelector('img'); if (!img) { paintTone(fallback(t)); return; }
  const old = seen.get(t.id); if (old) { paintTone(old); return; }
  // цвет обложки обычно готов за миг: ждём его, чтобы не рисовать сцену дважды
  const late = setTimeout(() => { if (my === look && deck) paintTone(fallback(t)); }, tone ? 700 : 150);
  const q = await colorOf(t.id, img); clearTimeout(late); if (my === look && deck) paintTone(q || fallback(t));
};
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('lite');

// цвет следующей песни узнаём заранее, пока играет эта
let soon = 0;
async function ahead() { for (const n of [c?.after?.(), c?.before?.()]) if (n && !seen.has(n.id)) try { const u = await c.art(n); if (u) { const i = new Image(); i.src = u; await colorOf(n.id, i); } } catch {} }
export function track(t) {
  if (!deck) return; ctl.sync(); pult.sync(); const k = t ? [t.id, !!t.cover, t.art].join() : ''; 
  deck.classList.toggle('vempty', !t);
  if (k === key) { if (t) press(discs[cur]); return; }
  const was = id, swap = id && t && t.id !== id && !calm(); key = k; id = t?.id || null;
  if (!t) { setArm(REST); return; }
  clearTimeout(soon); soon = setTimeout(ahead, 2500);
  if (!swap) { label(discs[cur]); press(discs[cur]); tick(c.engine.position, c.engine.duration, true); return; }
  // рука поднимается, старая пластинка уезжает, новая ложится, рука опускается на край
  const old = discs[cur]; cur ^= 1; const nu = discs[cur]; if (drag?.on) c.commit(null); drag = null; /* песня сменилась под пальцем: отпускаем перемотку, иначе часы замрут */ deck.classList.remove('vscrub', 'vgrab');
  deck.classList.add('vswap'); setArm(REST); clearTimeout(deck.tm);
  for (const d of discs) d.getAnimations().forEach(a => a.cancel()); old.hidden = nu.hidden = false; nu.style.setProperty('--cut', R_OUT * 100 + '%');
  nu.dataset.k = ''; label(nu); press(nu);
  const e = 'cubic-bezier(.45,.05,.25,1)', back = was === c.prevId?.();
  old.animate([{ translate: '0 0' }, { translate: `${back ? 135 : -135}% -8%` }], { duration: 620, delay: 120, easing: e, fill: 'forwards' });
  nu.animate([{ translate: `${back ? -135 : 135}% 8%` }, { translate: '0 0' }], { duration: 680, delay: 220, easing: e, fill: 'backwards' });
  deck.tm = setTimeout(() => { if (!deck) return; old.hidden = true; for (const x of old.querySelectorAll('canvas:not(.vdust)')) x.width = x.height = 0; old.dataset.k = ''; deck.classList.remove('vswap'); tick(c.engine.position, c.engine.duration, true); }, 920);
}
export function tick(pos, dur, force) {
  if (!deck || deck.classList.contains('vswap') || !c.engine.track || !dur) return;
  const p = clamp(pos / dur, 0, 1), a = angOf(ringOf(p));
  if (force || Math.abs(a - last) > .05) aim(p);
}
export function state() { if (deck && c.engine.track) press(discs[cur]); ctl.run(); pult.sync(); }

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

export function on(ctx) {
  c = ctx; deck = c.part('deck'); if (!deck) return; key = ''; id = null; cur = 0; last = 99;
  const disc = '<div class="vdisc"><canvas></canvas><canvas class="vcut"></canvas><div class="vlab"></div><canvas class="vdust"></canvas></div>';
  place(matchMedia('(min-width: 1000px)').matches); scene = document.createElement('canvas'); scene.className = 'vscene'; c.$('#full').prepend(scene); gearKey = ''; tone = null;
  deck.innerHTML = `<div class="vbody"></div><div class="vpad">${disc}${disc}<div class="vshine"></div><i class="vpin"></i></div><div class="varm vsha"><canvas></canvas></div><div class="varm vtop"><canvas></canvas></div>`;
  discs = [...deck.querySelectorAll('.vdisc')]; deck.querySelectorAll('.vdust').forEach((x, i) => ctl.dust(x, i)); discs[1].hidden = true; arm = deck.querySelector('.vtop'); sha = deck.querySelector('.vsha'); armC = arm.firstChild; armS = sha.firstChild; pad = deck.querySelector('.vpad'); setArm(REST);
  deck.onpointerdown = grab; deck.onpointermove = move; deck.onpointerup = e => drop(e); deck.onpointercancel = e => drop(e, true);
  ro = new ResizeObserver(() => { const s = pad.offsetWidth / 2; if (s && Math.abs(s - size) > 1) { size = s; place(matchMedia('(min-width: 1000px)').matches); press(discs[cur]); gear(); if (c.engine.track) tick(c.engine.position, c.engine.duration, true); else setArm(REST); } clearTimeout(ro?.tm); if (ro) ro.tm = setTimeout(() => deck && gear(), 120); }); ro.observe(pad); for (const e of c.$('#full').querySelectorAll('.vamp, .vspks, .vbar, .vpult')) ro.observe(e); ro.observe(c.$('#full')); size = pad.offsetWidth / 2;
  const np = document.querySelector('.np-cover'); coverEye = new MutationObserver(fitAll);
  for (const x of [np, ...deck.querySelectorAll('.vlab')]) if (x) coverEye.observe(x, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  const i = np?.querySelector('img'); if (i) fitRound(i);
  ctl.on(c, calm); pult.on(c);
}
export function off() {
  ctl.off(); pult.off(); c?.$('#full')?.querySelectorAll('.vpatch').forEach(e => e.remove());
  coverEye?.disconnect(); coverEye = null; for (const i of document.querySelectorAll('.np-cover img')) i.style.content = '';
  ro?.disconnect(); clearTimeout(deck?.tm); if (drag && c) c.commit(null);
  clearTimeout(soon); gearN++; gearBusy = false; dressed = null; scene?.remove(); scene = null; deck = null; discs = null; drag = null; ro = null; look++;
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
