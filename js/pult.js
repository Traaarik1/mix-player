// Пульт «Вертушки» на компьютере: следующая песня, экранчик с текстом, ручка «Переход» и кнопки. Кнопки меняют те же настройки, что и окно «Переход».
let c = null, box = null, ab = null, eye = null;
export function sync() {
  if (!c) return; const o = c.mixer();
  for (const b of box.querySelectorAll('.vpd')) { const a = b.dataset.act, on = a === 'mixTrim' ? o.trim : a === 'mixNorm' ? o.norm : a === 'eqp:' + o.eq; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
}
export function on(ctx) {
  box = ctx.part('pult'); if (!box || !matchMedia('(min-width: 1000px)').matches) { box = null; return; } c = ctx; ab = new AbortController();
  for (const n of ['input', 'click', 'change']) document.addEventListener(n, () => setTimeout(sync), { signal: ab.signal }); eye = setInterval(sync, 1000); sync();
}
export function off() { if (!c) return; ab.abort(); clearInterval(eye); c = box = null; }
