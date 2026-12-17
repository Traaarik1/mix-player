// Тема «Солнце»: солнечные блики сквозь листву на тёплой стене, как летним утром.
// Пятна света медленно колышутся (ветер), в лучах плавают пылинки. Цвет стены — из обложки, свет — тёплый.
// Движение плавное и медленное: никакой тряски. На паузе почти замирает.
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const rgbOf = (() => { const c = document.createElement('canvas').getContext('2d'); return s => { c.fillStyle = '#000'; c.fillStyle = s || '#886'; const h = c.fillStyle; if (h[0] === '#') return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return (h.match(/\d+(\.\d+)?/g) || [136, 136, 100]).slice(0, 3).map(Number); }; })();
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const rgb = (c, a = 1) => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0} / ${a})`;
const rng = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;

export function init({ getTheme, isPaused }) {
  const box = document.createElement('div'); box.className = 'fxsun'; box.setAttribute('aria-hidden', 'true');
  const cv = document.createElement('canvas'); box.append(cv);
  const g = cv.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let spots = [], motes = [], W = 0, H = 0, t = 0, last = 0, wall = [60, 45, 35], tint = [255, 214, 150];

  const place = () => { const host = document.querySelector('#full.open') ? document.querySelector('#fullbg') : document.querySelector('#fx'); if (host && box.parentElement !== host) host.prepend(box); };
  const build = () => {
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    W = box.clientWidth || innerWidth; H = box.clientHeight || innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const R = rng(7), m = Math.max(W, H);
    // блики собраны в «кроны»: кучки пятен разного размера, как свет между листьями
    spots = [];
    for (let k = 0; k < 7; k++) {
      const cx = R() * W, cy = R() * H * .9, n = 6 + (R() * 8 | 0);
      for (let i = 0; i < n; i++) spots.push({ x: cx + (R() - .5) * m * .32, y: cy + (R() - .5) * m * .22, r: m * (.018 + R() * .05), a: .35 + R() * .5, ph: R() * 6.28, sp: .6 + R() * .8, sx: 1 + R() * .5 });
    }
    motes = Array.from({ length: 34 }, () => ({ x: R() * W, y: R() * H, r: .6 + R() * 1.6, v: .15 + R() * .35, ph: R() * 6.28 }));
  };
  const colors = () => {
    const c1 = rgbOf(css('--c1')), c2 = rgbOf(css('--c2'));
    // стена — цвет обложки, приглушённый и потеплевший; свет — тёплое солнце с ноткой второго цвета
    wall = mix(mix(c1, [150, 92, 44], .55), [0, 0, 0], .22);
    tint = mix([255, 214, 140], c2, .12);
  };
  const draw = dt => {
    const paused = isPaused();
    t += dt * (paused ? .15 : 1) * (calm.matches ? 0 : 1);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = rgb(wall); g.fillRect(0, 0, W, H);
    // мягкий косой столб света из угла, как из окна
    g.save(); g.translate(W * .15, -H * .1); g.rotate(.5);
    g.fillStyle = rgb(tint, .1); g.fillRect(0, 0, W * .5, H * 1.6);
    g.fillStyle = rgb(tint, .07); g.fillRect(W * .62, 0, W * .22, H * 1.6);
    g.restore();
    g.globalCompositeOperation = 'lighter';
    const wind = Math.sin(t * .23) * .6 + Math.sin(t * .11 + 1.3) * .4; // общий порыв: все кроны качаются вместе
    for (const s of spots) {
      const sway = Math.sin(t * .5 * s.sp + s.ph) * .5 + wind;
      const x = s.x + sway * s.r * .8, y = s.y + Math.cos(t * .37 * s.sp + s.ph) * s.r * .25;
      const flick = .75 + .25 * Math.sin(t * .9 * s.sp + s.ph * 2); // листья то закрывают, то открывают солнце
      const r = s.r * (0.9 + .1 * flick);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rgb(tint, s.a * flick * .85)); gr.addColorStop(.62, rgb(tint, s.a * flick * .6)); gr.addColorStop(1, rgb(tint, 0));
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r * s.sx, r, .5, 0, 6.29); g.fill();
    }
    // пылинки в луче
    for (const p of motes) {
      const y = (p.y - t * p.v * 6) % H, yy = y < 0 ? y + H : y, x = p.x + Math.sin(t * .3 + p.ph) * 10;
      g.fillStyle = rgb(tint, .25 + .25 * Math.sin(t + p.ph)); g.beginPath(); g.arc(x, yy, p.r, 0, 6.29); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  };
  let on = false, colorKey = '';
  const loop = now => {
    requestAnimationFrame(loop);
    if (!on || document.hidden) { last = now; return; }
    if (now - last < 33) return; // 30 кадров в секунду хватает, бережём батарею
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    draw(dt);
  };
  setInterval(() => {
    const want = getTheme() === 'sun';
    if (want !== on) { on = want; document.body.classList.toggle('hassun', on); if (on) { place(); build(); colors(); } else box.remove(); }
    if (!on) return;
    place();
    if ((box.clientWidth || innerWidth) !== W || (box.clientHeight || innerHeight) !== H) build();
    const k = css('--c1') + css('--c2'); if (k !== colorKey) { colorKey = k; colors(); }
  }, 600);
  requestAnimationFrame(loop);
}
