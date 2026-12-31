// Пульт «Вертушки» на компьютере: кроссфейдер ведёт две песни сразу, кнопки меняют те же настройки, что и окно «Переход».
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let c = null, box = null, fad = null, drag = null, raf = 0, ab = null, at = 0, tok = 0, starting = false, eye = null, seenA = '', seenB = '';
const put = v => { at = clamp(v, 0, 1); fad.style.setProperty('--x', at.toFixed(4)); fad.setAttribute('aria-valuenow', Math.round(at * 100)); };
const glide = v => { fad.classList.add('vglide'); put(v); clearTimeout(fad.tm); fad.tm = setTimeout(() => fad?.classList.remove('vglide'), 420); };

function cover(name, t) {
  const key = t ? [t.id, !!t.cover, t.art].join() : ''; if ((name === 'xa' ? seenA : seenB) === key) return; if (name === 'xa') seenA = key; else seenB = key;
  const e = c.part(name); e.innerHTML = t ? c.coverHTML(t) : ''; e.title = t ? [t.title, t.artist].filter(Boolean).join(' · ') : ''; if (t) c.hydrateIn(e, true);
}
export function sync() {
  if (!c) return; const e = c.engine, x = e.xf, m = !x && !e.paused ? e.mix : null, to = x ? x.d.track : m ? m.to : c.after?.();
  cover('xa', m ? m.from : e.track); cover('xb', to);
  const s = c.part('xsay'), txt = to ? c.word(x || m ? 'Сводится с' : 'Дальше:') + ' ' + (to.title || '') : c.word('Дальше ничего нет'); if (s.textContent !== txt) s.textContent = txt;
  const o = c.mixer(); for (const b of box.querySelectorAll('.vpd')) { const a = b.dataset.act, on = a === 'mixNow' ? !!(m || x) : a === 'mixTrim' ? o.trim : a === 'mixNorm' ? o.norm : a === 'eqp:' + o.eq; b.classList.toggle('on', on); if (a !== 'mixNow') b.setAttribute('aria-pressed', on); }
  if (m && !raf) raf = requestAnimationFrame(auto);
  if (!x && !m && !drag && !starting && at) glide(0);
}
// обычный переход идёт сам: ручка едет вместе с ним
function auto() { raf = 0; const m = c?.engine.mix; if (!m || c.engine.xf || drag) { if (c) sync(); return; } fad.classList.remove('vglide'); put(m.p); raf = requestAnimationFrame(auto); }

async function lead(v) {
  put(v); const e = c.engine; if (e.xf) { e.xfSet(at); return; } if (starting || at < .02) return;
  starting = true; const my = ++tok, ok = await e.xfStart().catch(() => false); if (my !== tok || !c) return; starting = false;
  if (ok) e.xfSet(at); else { drag = null; glide(0); c.say(e.paused ? 'Включи песню, и сведёшь её со следующей' : 'Пока не с чем сводить'); }
}
function settle() { const e = c.engine; if (starting) { setTimeout(() => c && !drag && settle(), 80); return; } if (!e.xf) { if (at) glide(0); return; } if (at > .97) e.xfDone(); else if (at < .03) e.xfCancel(); sync(); }
function down(e) {
  if (e.button || drag || !e.isPrimary) return; e.preventDefault(); e.stopPropagation(); c.$('#full').classList.add('vptr'); fad.focus({ preventScroll: true }); fad.setPointerCapture(e.pointerId); fad.classList.remove('vglide'); fad.classList.add('vheld');
  drag = { id: e.pointerId, x: e.clientX, v: at, w: fad.querySelector('i').getBoundingClientRect().width };
}
function move(e) { if (!drag || e.pointerId !== drag.id) return; e.stopPropagation(); lead(clamp(drag.v + (e.clientX - drag.x) / drag.w, 0, 1)); }
function up(e) { if (e.pointerId !== drag?.id && drag) return; fad.classList.remove('vheld'); if (!drag) return; drag = null; e.stopPropagation(); settle(); }
async function key(e) { const s = { ArrowRight: .05, ArrowUp: .05, ArrowLeft: -.05, ArrowDown: -.05 }[e.key]; if (!s || e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopPropagation(); c.$('#full').classList.remove('vptr'); await lead(at + s); if (at > .97 || at < .03) settle(); }
export function on(ctx) {
  box = ctx.part('pult'); if (!box || !matchMedia('(min-width: 1000px)').matches) { box = null; return; } c = ctx; fad = box.querySelector('.vxf'); at = 0; seenA = seenB = ''; ab = new AbortController(); const o = { signal: ab.signal };
  fad.addEventListener('pointerdown', down, o); fad.addEventListener('pointermove', move, o); for (const n of ['pointerup', 'pointercancel']) fad.addEventListener(n, up, o); fad.addEventListener('keydown', key, o);
  for (const n of ['input', 'click', 'change']) document.addEventListener(n, () => setTimeout(sync), o); eye = setInterval(sync, 1000); put(0); sync();
}
export function off() { if (!c) return; if (c.engine.xf) c.engine.xfCancel(); ab.abort(); clearInterval(eye); cancelAnimationFrame(raf); raf = 0; tok++; starting = false; drag = null; c = box = fad = null; }
