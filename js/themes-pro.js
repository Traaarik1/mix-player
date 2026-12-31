// Темы фона из готовых библиотек: Paper Shaders (Apache 2.0) и Vanta.js (MIT), файлы лежат в vendor/.
// Цвета берутся из обложки (--c1..--c3), на паузе анимация замедляется.
import { ShaderMount } from '../vendor/paper/shader-mount.js';
import { getShaderColorFromString } from '../vendor/paper/get-shader-color-from-string.js';
import { getShaderNoiseTexture } from '../vendor/paper/get-shader-noise-texture.js';
import { metaballsFragmentShader } from '../vendor/paper/shaders/metaballs.js';
import { meshGradientFragmentShader } from '../vendor/paper/shaders/mesh-gradient.js';
import { waterFragmentShader } from '../vendor/paper/shaders/water.js';
import { flutedGlassFragmentShader } from '../vendor/paper/shaders/fluted-glass.js';
import { grainGradientFragmentShader, GrainGradientShapes } from '../vendor/paper/shaders/grain-gradient.js';

export const PRO_THEMES = ['blobs', 'meshg', 'grain', 'halo', 'fog', 'water', 'glass'];
// темы из самой обложки: картинку чуть размываем и затемняем, чтобы текст поверх читался
const coverImg = () => new Promise(ok => {
  const src = document.querySelector('.np-cover img')?.src; if (!src) return ok(null);
  const im = new Image(); im.crossOrigin = 'anonymous';
  im.onload = () => { try { const bx = document.querySelector('.fxpro'), W = 768, H = Math.round(W * Math.max(.3, (bx?.clientHeight || innerHeight) / (bx?.clientWidth || innerWidth))); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.filter = 'blur(4px) saturate(1.3) brightness(.6)'; const k = Math.max(W / im.naturalWidth, H / im.naturalHeight) * 1.04, w = im.naturalWidth * k, h = im.naturalHeight * k; x.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); const out = new Image(); out.onload = () => ok(out); out.src = c.toDataURL('image/jpeg', .9); } catch { ok(null); } };
  im.onerror = () => ok(null); im.src = src;
});

const SIZE = { u_fit: 2, u_scale: 1, u_rotation: 0, u_originX: .5, u_originY: .5, u_offsetX: 0, u_offsetY: 0, u_worldWidth: 0, u_worldHeight: 0 };
const PAPER = {
  blobs: { frag: metaballsFragmentShader, speed: .6, u: c => ({ ...SIZE, u_colorBack: dark(c[0]), u_colors: c.map(col), u_colorsCount: c.length, u_count: 10, u_size: .55, u_scale: .7 }) },
  meshg: { frag: meshGradientFragmentShader, speed: .35, u: c => ({ ...SIZE, u_colors: [...c, mix(c[0], c[2])].map(col), u_colorsCount: 4, u_distortion: .85, u_swirl: .25, u_grainMixer: 0, u_grainOverlay: 0 }) },
  water: { img: true, frag: waterFragmentShader, speed: .6, u: c => ({ ...SIZE, u_colorBack: dark(c[0]), u_colorHighlight: [1, 1, 1, .5], u_highlights: .08, u_layering: .45, u_edges: .5, u_caustic: .12, u_waves: .35, u_size: .9 }) },
  glass: { img: true, frag: flutedGlassFragmentShader, speed: 0, u: c => ({ ...SIZE, u_colorBack: [0, 0, 0, 0], u_colorShadow: [0, 0, 0, .55], u_colorHighlight: [1, 1, 1, .25], u_size: .55, u_shadows: .3, u_highlights: .12, u_angle: 0, u_distortion: .55, u_distortionShape: 1, u_shape: 1, u_shift: 0, u_stretch: 0, u_blur: .1, u_edges: .2, u_marginLeft: 0, u_marginRight: 0, u_marginTop: 0, u_marginBottom: 0, u_grainMixer: 0, u_grainOverlay: .05 }) },
  grain: { frag: grainGradientFragmentShader, speed: .5, u: c => ({ ...SIZE, u_colorBack: dark(c[0]), u_colors: c.map(col), u_colorsCount: c.length, u_softness: .55, u_intensity: .45, u_noise: .25, u_shape: GrainGradientShapes.corners }) },
};

const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const hex = s => { const t = document.createElement('canvas').getContext('2d'); t.fillStyle = '#000'; t.fillStyle = s || '#000'; const x = t.fillStyle; if (x[0] === '#') return x; const m = x.match(/[0-9.]+/g) || [0, 0, 0]; return '#' + m.slice(0, 3).map(v => (+v | 0).toString(16).padStart(2, '0')).join(''); };
const lift = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const mx = Math.max(...v, 1), k = Math.max(1, 170 / mx); return '#' + v.map(x => Math.min(255, Math.round(x * k)).toString(16).padStart(2, '0')).join(''); };
const mix = (a, b) => '#' + [1, 3, 5].map(i => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('');
const dark = h => col('#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * .12).toString(16).padStart(2, '0')).join(''));
const col = h => getShaderColorFromString(h);
const colors = () => ['--c1', '--c2', '--c3'].map(n => lift(hex(css(n))));

const loadScript = src => new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });

export function init({ getTheme, isPaused, getBass = () => 0 }) {
  const box = document.createElement('div'); box.className = 'fxpro'; box.setAttribute('aria-hidden', 'true');
  (document.querySelector('#full.open') ? document.querySelector('#fullbg') : document.querySelector('#fx')).prepend(box);
  let imgSrc = '', glassAt = 0, glassB = 0, glassWas = 0, cur = null, mount = null, vanta = null, key = '', noise = null, busy = false;
  const stop = () => { mount?.dispose(); mount = null; vanta?.destroy(); vanta = null; box.replaceChildren(); cur = null; key = ''; };
  const start = async t => {
    busy = true; stop(); cur = t; const c = colors(); key = c.join();
    try {
      if (PAPER[t]) {
        const p = PAPER[t]; const u = p.u(c);
        if (p.img) { const im = await coverImg(); if (cur !== t) return busy = false; if (!im) throw new Error('нет обложки'); u.u_image = im; imgSrc = document.querySelector('.np-cover img')?.src; }
        else if ('u_size' in u || t === 'grain') { noise ??= getShaderNoiseTexture(); if (!noise.complete) await new Promise(r => noise.onload = r); u.u_noiseTexture = noise; }
        glassWas = 0;
        mount = new ShaderMount(box, p.frag, u, undefined, p.speed, Math.random() * 1e5, 1, 700 * 1000);
      } else {
        await loadScript('vendor/vanta/three.min.js'); await loadScript(`vendor/vanta/vanta.${t}.min.js`);
        if (cur !== t) return busy = false;
        const n = parseInt(c[0].slice(1), 16), n2 = parseInt(c[1].slice(1), 16), bg = parseInt(dark(c[0]).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).slice(0, 3).join(''), 16);
        vanta = t === 'halo'
          ? window.VANTA.HALO({ el: box, mouseControls: false, touchControls: false, gyroControls: false, baseColor: n, backgroundColor: bg, amplitudeFactor: 1.2, size: 1.4 })
          : window.VANTA.FOG({ el: box, mouseControls: false, touchControls: false, gyroControls: false, highlightColor: parseInt(lift(mix(c[0], '#ffffff')).slice(1), 16), midtoneColor: n, lowlightColor: n2, baseColor: bg, blurFactor: .6, speed: 1.2, zoom: .8 });
      }
    } catch (e) { console.warn('тема', t, e); stop(); cur = t; imgSrc = document.querySelector('.np-cover img')?.src; }
    busy = false;
  };
  let paused = null;
  // Стекло неподвижное: само покачивание рёбер выглядело как дрожание фона. На компьютере оно отвечает только басу:
  // полосы чуть расходятся и светлеют, потом плавно возвращаются. На телефоне бас не измеряется, и стекло стоит.
  const glassLoop = now => {
    requestAnimationFrame(glassLoop); if (cur !== 'glass' || !mount || document.hidden || now - glassAt < 15) return;
    const dt = Math.min(3, (now - glassAt) / 16.7), to = isPaused() ? 0 : Math.min(1, getBass()); glassAt = now;
    glassB += (to - glassB) * Math.min(1, (to > glassB ? .22 : .07) * dt); if (glassB < .004) glassB = 0;
    if (Math.abs(glassB - glassWas) < .004 && (glassB || !glassWas)) return; glassWas = glassB;
    mount.setUniforms({ u_distortion: .55 + .2 * glassB, u_highlights: .12 + .3 * glassB });
  };
  if (!matchMedia('(max-width: 900px)').matches) requestAnimationFrame(glassLoop);
  setInterval(() => {
    const t = getTheme(); const on = PRO_THEMES.includes(t);
    document.body.classList.toggle('haspro', on); box.hidden = !on;
    if (busy) return;
    if (!on) { if (cur) stop(); return; }
    if (t !== cur) return start(t);
    const c = colors(), k = c.join();
    if (PAPER[cur]?.img && document.querySelector('.np-cover img')?.src !== imgSrc) return start(cur);
    if (k !== key) {
      key = k;
      if (mount) mount.setUniforms(PAPER[cur].u(c));
      else if (vanta) cur === 'halo' ? vanta.setOptions({ baseColor: parseInt(c[0].slice(1), 16) }) : vanta.setOptions({ midtoneColor: parseInt(c[0].slice(1), 16), lowlightColor: parseInt(c[1].slice(1), 16), highlightColor: parseInt(lift(mix(c[0], '#ffffff')).slice(1), 16) });
    }
    const p = isPaused();
    if (mount && p !== paused) { paused = p; mount.setSpeed(PAPER[cur].speed * (p ? .25 : 1)); }
  }, 500);
}
