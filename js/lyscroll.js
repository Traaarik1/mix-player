// Прокрутка текста песни.
// Пока текст не трогают, он сам едет за поющейся строкой. Повёл пальцем или колесом — свободное чтение:
// ничего не двигаем, строки ярче, внизу кнопка «К текущей строке». Обратно — по кнопке, тапом по строке или само, когда человек дочитал.
const ANCHOR = .42;        // где по высоте окна стоит поющаяся строка
const REST_NEAR = 6000;    // текущая строка на экране: возвращаемся после такого покоя
const REST_FAR = 20000;    // ушёл читать далеко: не выдёргиваем текст из-под глаз
const EDGE = .24;          // какая часть окна сверху и снизу «заворачивается»
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const cssCurl = CSS.supports('animation-timeline: view()'); // изгиб считает сам браузер вместе с прокруткой (design.css)

export function lyricScroller(box, back, { busy = () => false } = {}) {
  let free = false, finger = false, y0 = 0, timer = 0, jump = true;
  const plain = () => !box.querySelector('p[data-t]');

  function target() {
    const p = box.querySelector('p.now');
    return p ? Math.max(0, p.offsetTop + p.offsetHeight / 2 - box.clientHeight * ANCHOR) : 0;
  }
  function follow() {
    clearTimeout(timer);
    free = false; box.classList.remove('free'); back.hidden = true;
    if (box.hidden || plain()) return;
    const top = target(), gap = Math.abs(top - box.scrollTop), slow = !jump && !calm.matches && gap < box.clientHeight * 1.5;
    jump = false;
    if (gap >= 2) box.scrollTo({ top, behavior: slow ? 'smooth' : 'instant' });
  }
  function read() {
    if (plain()) return;
    if (!free) { free = true; box.classList.add('free'); back.hidden = false; }
    wait();
  }
  function wait() {
    clearTimeout(timer);
    if (!free || finger) return;
    const off = target() - box.scrollTop, near = Math.abs(off) < box.clientHeight * .45;
    back.classList.toggle('up', off < 0); // стрелка показывает, где сейчас поют
    timer = setTimeout(() => busy() ? wait() : follow(), near ? REST_NEAR : REST_FAR);
  }

  box.addEventListener('touchstart', e => { finger = true; y0 = e.touches[0].clientY; clearTimeout(timer); }, { passive: true });
  box.addEventListener('touchmove', e => { if (Math.abs(e.touches[0].clientY - y0) > 6) read(); }, { passive: true });
  const up = e => { if (e.touches.length) return; finger = false; free ? wait() : follow(); }; // касание остановило плавный ход — доводим до строки
  box.addEventListener('touchend', up, { passive: true });
  box.addEventListener('touchcancel', up, { passive: true });
  box.addEventListener('wheel', e => { if (e.deltaY) read(); }, { passive: true });
  box.addEventListener('scroll', () => { if (free) wait(); ask(); }, { passive: true }); // инерция после пальца — это тоже чтение
  back.addEventListener('click', e => { e.stopPropagation(); follow(); });

  // Браузеры без анимаций от прокрутки: тот же изгиб сами, только у строк возле краёв. Места строк меряем один раз, а не на каждый кадр.
  let raf = 0, lines = null, bent = new Set();
  const ask = () => { if (!cssCurl && !raf) raf = requestAnimationFrame(bend); };
  function bend() {
    raf = 0;
    if (box.hidden) return;
    lines ??= calm.matches || plain() ? [] : [...box.querySelectorAll('p')].map(p => ({ p, c: p.offsetTop + p.offsetHeight / 2 }));
    const h = box.clientHeight, st = box.scrollTop, next = new Set();
    for (const { p, c } of lines) {
      const d = (c - st) / h; if (d < -.3 || d > 1.3) continue;
      const k = Math.min(1.2, d < EDGE ? (EDGE - d) / EDGE : d > 1 - EDGE ? (d - 1 + EDGE) / EDGE : 0);
      if (k <= 0) continue;
      p.style.transform = `translateY(${(Math.sign(.5 - d) * k * k * 12).toFixed(1)}px) scale(${(1 - k * .08).toFixed(3)}, ${(1 - k * k * .42).toFixed(3)})`;
      next.add(p);
    }
    for (const p of bent) if (!next.has(p)) p.style.transform = '';
    bent = next;
  }
  const measure = () => { lines = null; for (const p of bent) p.style.transform = ''; bent = new Set(); ask(); };
  // открыли текст, повернули телефон, добавился перевод под строками — встаём на место без анимации
  new ResizeObserver(() => { measure(); if (!free) { jump = true; follow(); } }).observe(box);

  return {
    follow,
    // новая поющаяся строка
    advance() { if (!free) follow(); },
    // новый текст в окне
    reset() { free = false; finger = false; jump = true; clearTimeout(timer); box.classList.remove('free'); back.hidden = true; box.scrollTop = 0; measure(); },
    // внутри строк что-то добавилось (перевод)
    refresh() { measure(); if (!free) { jump = true; follow(); } },
  };
}
