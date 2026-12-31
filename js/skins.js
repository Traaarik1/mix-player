// Темы оформления: меняют расположение и форму, а не только цвета.
// Кнопки остаются теми же самыми элементами (со всеми обработчиками), тема лишь переставляет их в свою разметку,
// поэтому функции работают одинаково в любой теме. Стили темы лежат в css/skin-<имя>.css и грузятся, только когда она включена.
// <i data-slot="#id" data-off="старый класс" data-on="новый класс"> — сюда переедет элемент; data-when="pmode" — только на компьютере.
import * as vinyl from './vinyl.js';
import * as vinylPhone from './vinyl-phone.js';
import * as karaoke from './karaoke.js';
import * as slice from './slice.js';
import * as cut from './cut.js';
const heart = 'M12 20S4 15 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15 12 20 12 20Z';
const line = b => `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${b}</g>`;
const solid = d => `<path fill="currentColor" stroke="none" d="${d}"/>`;
const THIN = {
  play: '<path d="M6 3.5v17L21 12z"/>', pause: '<path d="M5 4h5v16H5zM14 4h5v16h-5z"/>',
  next: '<path d="M5 5v14l11-7zM16.5 5H19v14h-2.5z"/>', prev: '<path d="M19 5v14L8 12zM5 5h2.5v14H5z"/>',
  heart: `<path d="${heart}"/>`, 'heart-o': line(`<path d="${heart}"/>`),
  shuffle: line('<path d="M3 7h4l9 10h5M3 17h4l2.5-2.8M13.5 9.8 16 7h5M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5"/>'),
  repeat: line('<path d="M4 11V9a3 3 0 0 1 3-3h12M16.5 3.5 19 6l-2.5 2.5M20 13v2a3 3 0 0 1-3 3H5M7.5 20.5 5 18l2.5-2.5"/>'),
  eq: line('<path d="M6 4v5M6 13v7M12 4v9M12 17v3M18 4v3M18 11v9M4 11h4M10 15h4M16 9h4"/>'),
  plus: line('<path d="M12 5v14M5 12h14"/>'), queue: line('<path d="M4 6h16M4 12h16M4 18h8"/>' + solid('m16 15 5 3-5 3z')),
  mini: line('<path d="M3 5h18v14H3z"/>' + solid('M12 12h7v5h-7z')), down: line('<path d="m6 9 6 6 6-6"/>'),
};

export const SKINS = {
  '': { name: 'Основная' },
  classic: { name: 'Классическая' }, // те же кнопки и стили, но главный экран — библиотека, а плеер открывается по нажатию (setLayout в app.js)
  vinyl: {
    name: 'Вертушка', icons: THIN, mod: vinyl, ownBg: true, rowH: 70, nowExtra: 38, foot: '.vfoot',
    phone: { mod: vinylPhone, player: `<div class="vdeck" data-sk="deck"></div>
      <div class="vinfo"><div class="vname"><i data-slot="#fTitle" data-off="ftitle" data-on="vt"></i><i data-slot="#fArtist" data-off="fartist" data-on="vw"></i></div>
        <div class="vmove" aria-hidden="true"><b data-sk="vtime"></b><span data-sk="vdiff"></span></div>
        <i data-slot="#lyPeek" data-off="lypeek" data-on="vpeek"></i>
        <div class="vclock"><i data-slot=".full [data-pos]"></i><i data-slot="#fMix" data-off="mixchip" data-on="vmix"></i><i data-slot=".full [data-dur]"></i></div></div>
      <div class="vctl"><button class="vgo" data-act="toggle" title="Играть / пауза"><svg><use data-sk="icon" href="#i-play"/></svg></button><button class="ib" data-act="prev" title="Назад"><svg><use href="#i-prev"/></svg></button><button class="ib" data-act="next" title="Дальше"><svg><use href="#i-next"/></svg></button>
        <button class="vnext" data-act="next" title="Включить следующий"><span class="vtxt"><b data-sk="ntitle"></b><small><span data-sk="nartist"></span><span data-sk="nin"></span></small></span><span class="vslv" data-sk="ncover"></span></button></div>
      <div class="vfoot"><i data-slot="#fLike"></i><i data-slot="#fAdd" data-off="btn" data-on="ib"></i><i data-slot=".full .fadd [data-act=lyrics]"></i><i data-slot="#fQueue"></i><i data-slot="#fEq"></i><i data-slot="#fSleep"></i><button class="ib" data-foot="shuffle" data-act="shuffle" title="Перемешивать"><svg><use href="#i-shuffle"/></svg></button><button class="ib" data-foot="repeat" data-act="repeat" title="Повторять"><svg><use href="#i-repeat"/></svg></button><i data-slot="#miniBtn" data-when="pmode"></i></div>
      <div class="vvol" data-when="pmode"><span class="vknob" data-sk="knob"><i data-slot="#vol" data-when="pmode"></i></span><small>Громкость</small></div>` }, // на телефоне простой проигрыватель без корпуса и ручек
    player: `<div class="vdeck" data-sk="deck"></div><div class="vbar"><label data-when="mob"><span class="vk" data-k="bass" role="slider" tabindex="0" aria-label="Бас"><b></b></span><small>Бас</small></label><label data-when="mob"><span class="vk" data-k="mid" role="slider" tabindex="0" aria-label="Середина"><b></b></span><small>Середина</small></label><label data-when="mob"><span class="vk" data-k="high" role="slider" tabindex="0" aria-label="Верха"><b></b></span><small>Верха</small></label></div><div class="vspks" aria-hidden="true"><div class="vspk"></div><div class="vspk"></div></div>
      <div class="vamp" data-when="pmode"><div class="vvu"><svg viewBox="0 0 120 64" aria-hidden="true"><g data-vu></g></svg></div><div class="vvu"><svg viewBox="0 0 120 64" aria-hidden="true"><g data-vu></g></svg></div><i class="vled"></i><label class="vt3 vbass"><span class="vk" data-k="bass" role="slider" tabindex="0" aria-label="Бас"><b></b></span><small>Бас</small></label><label class="vt3 vmid"><span class="vk" data-k="mid" role="slider" tabindex="0" aria-label="Середина"><b></b></span><small>Середина</small></label><label class="vt3 vhigh"><span class="vk" data-k="high" role="slider" tabindex="0" aria-label="Верха"><b></b></span><small>Верха</small></label><label class="vt3 vvolume"><span class="vk" data-k="vol"><b></b><i data-slot="#vol" data-when="pmode"></i></span><small>Громкость</small></label></div>
      <button class="vstart" data-act="toggle" data-when="pmode" title="Играть / пауза"><small>Пуск<br>Стоп</small></button><span class="vlogo" data-when="pmode" aria-hidden="true"><b>Mix</b>Stereo</span>
      <div class="vpult" data-when="pmode" data-sk="pult"><span class="vxc" data-sk="xa"></span><div class="vxw"><small data-sk="xsay"></small><div class="vxf" role="slider" tabindex="0" aria-label="Кроссфейдер" aria-valuemin="0" aria-valuemax="100" title="Веди вправо: песня перейдёт в следующую"><i></i><span class="vgrip2"><canvas></canvas><canvas></canvas></span></div></div><span class="vxc" data-sk="xb"></span>
        <button class="vpd vpnow" data-act="mixNow"><i></i><small>Свести сейчас</small></button><label class="vpk"><span class="vk" data-k="cf" role="slider" tabindex="0" aria-label="Длина перехода"><b></b></span><small data-sk="cfsay"></small></label>
        <div class="vpads"><button class="vpd vp2" data-act="mixTrim"><i></i><small>Умный микс</small></button><button class="vpd vp2" data-act="mixNorm"><i></i><small>Ровный звук</small></button><button class="vpd" data-act="eqp:Ровно"><i></i><small>Ровно</small></button><button class="vpd" data-act="eqp:Басы"><i></i><small>Басы</small></button><button class="vpd" data-act="eqp:Вокал"><i></i><small>Вокал</small></button><button class="vpd" data-act="eqp:Рэп"><i></i><small>Рэп</small></button></div></div>
      <div class="vinfo"><div class="vname"><i data-slot="#fTitle" data-off="ftitle" data-on="vt"></i><i data-slot="#fArtist" data-off="fartist" data-on="vw"></i></div>
        <div class="vmove" aria-hidden="true"><b data-sk="vtime"></b><span data-sk="vdiff"></span></div>
        <i data-slot="#lyPeek" data-off="lypeek" data-on="vpeek"></i>
        <div class="vclock"><i data-slot=".full [data-pos]"></i><i data-slot="#fMix" data-off="mixchip" data-on="vmix"></i><i data-slot=".full [data-dur]"></i></div></div>
      <div class="vctl"><button class="vgo" data-act="toggle" title="Играть / пауза"><svg><use data-sk="icon" href="#i-play"/></svg></button><button class="ib" data-act="prev" title="Назад"><svg><use href="#i-prev"/></svg></button><button class="ib" data-act="next" title="Дальше"><svg><use href="#i-next"/></svg></button>
        <button class="vnext" data-act="next" title="Включить следующий"><span class="vtxt"><b data-sk="ntitle"></b><small><span data-sk="nartist"></span><span data-sk="nin"></span></small></span><span class="vslv" data-sk="ncover"></span></button></div>
      <div class="vfoot"><i data-slot="#fLike"></i><i data-slot="#fAdd" data-off="btn" data-on="ib"></i><i data-slot=".full .fadd [data-act=lyrics]"></i><i data-slot="#fQueue"></i><i data-slot="#fEq"></i><i data-slot="#fSleep"></i><button class="ib" data-foot="shuffle" data-act="shuffle" title="Перемешивать"><svg><use href="#i-shuffle"/></svg></button><button class="ib" data-foot="repeat" data-act="repeat" title="Повторять"><svg><use href="#i-repeat"/></svg></button><i data-slot="#miniBtn" data-when="pmode"></i></div>
      <div class="vfade" data-when="pmode" role="slider" tabindex="0" aria-label="Скорость"><i></i><span class="vgrip"><canvas></canvas><canvas></canvas></span><small>Скорость</small></div>`,
  },
  karaoke: {
    name: 'Караоке', icons: THIN, mod: karaoke, ownBg: true, rowH: 70, foot: '.kfoot',
    player: `<div class="khead"><span class="kcov" data-sk="cover"></span><div class="kname"><i data-slot="#fTitle" data-off="ftitle" data-on="kt"></i><i data-slot="#fArtist" data-off="fartist" data-on="ka"></i></div></div>
      <p class="kline" data-sk="kprev" aria-hidden="true"></p>
      <div class="kstage" data-sk="stage"></div>
      <p class="kline knext" data-sk="knxt" aria-hidden="true"></p>
      <div class="kprog"><i data-slot=".full .prog"></i></div>
      <div class="kctl"><button class="ib" data-act="prev" title="Назад"><svg><use href="#i-prev"/></svg></button><button class="kgo" data-act="toggle" title="Играть / пауза"><svg><use data-sk="icon" href="#i-play"/></svg></button><button class="ib" data-act="next" title="Дальше"><svg><use href="#i-next"/></svg></button><i data-slot="#fMix" data-off="mixchip" data-on="kmix"></i>
        <button class="kafter" data-act="next" title="Включить следующий"><span class="kan"><b data-sk="ntitle"></b><small data-sk="nin"></small></span><span class="kac" data-sk="ncover"></span></button></div>
      <div class="kfoot"><i data-slot="#fLike"></i><i data-slot="#fAdd" data-off="btn" data-on="ib"></i><i data-slot=".full .fadd [data-act=lyrics]"></i><i data-slot="#fQueue"></i><i data-slot="#fEq"></i><i data-slot="#fSleep"></i><button class="ib" data-foot="shuffle" data-act="shuffle" title="Перемешивать"><svg><use href="#i-shuffle"/></svg></button><button class="ib" data-foot="repeat" data-act="repeat" title="Повторять"><svg><use href="#i-repeat"/></svg></button><i data-slot="#miniBtn" data-when="pmode"></i><span class="kvol" data-when="pmode"><i data-slot="#vol" data-when="pmode"></i></span></div>`,
  },
  slice: {
    name: 'Срез', icons: THIN, mod: slice, ownBg: true, foot: '.sfoot', toneNow: true,
    player: `<div class="sbox" data-sk="slices"><canvas aria-hidden="true"></canvas><div class="slab"><b data-sk="sname"></b><span data-sk="shz"></span><button data-sk="sreset" hidden>Сбросить</button></div><div class="shzs" aria-hidden="true"><span>60</span><span>150</span><span>400</span><span>1к</span><span>2,4к</span><span>6к</span><span>15к</span></div></div>
      <div class="shead"><i data-slot="#lyPeek" data-off="lypeek" data-on="speek"></i><div class="stw"><i data-slot="#fTitle" data-off="ftitle" data-on="st"></i><div class="stcut" data-sk="stcut" aria-hidden="true"></div></div><div class="sline"><i data-slot="#fArtist" data-off="fartist" data-on="swho"></i><i data-slot="#fMix" data-off="mixchip" data-on="smix"></i><div class="stime"><i data-slot=".full [data-pos]"></i><i data-slot=".full [data-dur]"></i></div></div></div>
      <i data-slot=".full [data-seek]" data-off="track" data-on="strk"></i>
      <div class="skeys"><button class="ib" data-foot="shuffle" data-act="shuffle" title="Перемешивать"><svg><use href="#i-shuffle"/></svg></button><button data-act="prev" title="Назад"><svg><use href="#i-prev"/></svg></button><button class="splay" data-act="toggle" title="Играть / пауза"><span class="scut" data-sk="scut" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><svg><use data-sk="icon" href="#i-play"/></svg></button><button data-act="next" title="Включить следующий"><svg><use href="#i-next"/></svg></button><button class="ib" data-foot="repeat" data-act="repeat" title="Повторять"><svg><use href="#i-repeat"/></svg></button></div>
      <div class="sfoot"><i data-slot="#fLike"></i><i data-slot="#fAdd" data-off="btn" data-on="ib"></i><i data-slot=".full .fadd [data-act=lyrics]"></i><i data-slot="#fQueue"></i><i data-slot="#fEq"></i><i data-slot="#fSleep"></i><i data-slot="#miniBtn" data-when="pmode"></i></div>
      <div class="svol" data-when="pmode"><i data-slot="#vol" data-when="pmode"></i></div>`,
  },
  cut: {
    name: 'Разрез', icons: THIN, mod: cut, ownBg: true, foot: '.xfoot', toneNow: true,
    player: `<div class="xbox" data-sk="cutbox"><canvas aria-hidden="true"></canvas></div>
      <div class="xhead"><i data-slot="#lyPeek" data-off="lypeek" data-on="xpeek"></i><i data-slot="#fTitle" data-off="ftitle" data-on="xt"></i><div class="xline"><i data-slot="#fArtist" data-off="fartist" data-on="xwho"></i><i data-slot="#fMix" data-off="mixchip" data-on="xmix"></i><div class="xtime"><i data-slot=".full [data-pos]"></i><i data-slot=".full [data-dur]"></i></div></div></div>
      <i data-slot=".full [data-seek]" data-off="track" data-on="xtrk"></i>
      <div class="xkeys"><button class="ib" data-foot="shuffle" data-act="shuffle" title="Перемешивать"><svg><use href="#i-shuffle"/></svg></button><button data-act="prev" title="Назад"><svg><use href="#i-prev"/></svg></button><button class="xplay" data-act="toggle" title="Играть / пауза"><i aria-hidden="true"></i><i aria-hidden="true"></i><svg><use data-sk="icon" href="#i-play"/></svg></button><button data-act="next" title="Включить следующий"><svg><use href="#i-next"/></svg></button><button class="ib" data-foot="repeat" data-act="repeat" title="Повторять"><svg><use href="#i-repeat"/></svg></button></div>
      <div class="xfoot"><i data-slot="#fLike"></i><i data-slot="#fAdd" data-off="btn" data-on="ib"></i><i data-slot=".full .fadd [data-act=lyrics]"></i><i data-slot="#fQueue"></i><i data-slot="#fEq"></i><i data-slot="#fSleep"></i><i data-slot="#miniBtn" data-when="pmode"></i></div>
      <div class="xvol" data-when="pmode"><i data-slot="#vol" data-when="pmode"></i></div>`,
  },
};

// нижняя полоска темы: какие кнопки в ней стоят и в каком порядке, выбирает человек (Настройки → «Нижняя полоска плеера»)
export const FOOT = { like: ['#fLike', 'Любимое'], add: ['#fAdd', 'Добавить'], text: ['[data-act=lyrics]', 'Текст'], queue: ['#fQueue', 'Очередь'], eq: ['#fEq', 'Эквалайзер'], shuffle: ['[data-foot=shuffle]', 'Перемешивание'], repeat: ['[data-foot=repeat]', 'Повтор'], sleep: ['#fSleep', 'Таймер сна'], mini: ['#miniBtn', 'Мини-плеер'] };
export const FOOT_DEF = ['like', 'add', 'text', 'queue', 'eq', 'shuffle', 'repeat', 'mini'];
export function paintFoot(ids) {
  const box = on && SKINS[on].foot && $('#full ' + SKINS[on].foot); if (!box) return;
  for (const [k, [sel]] of Object.entries(FOOT)) { const el = box.querySelector(sel); if (!el) continue; const i = ids.indexOf(k); el.classList.toggle('footoff', i < 0); el.style.order = i < 0 ? '' : i; }
}
const $ = s => document.querySelector(s);
let ctx = null;
export const setSkinCtx = x => { ctx = x; };
export const skinCall = (fn, ...a) => { try { return mod?.[fn]?.(...a); } catch (e) { console.error(e); } };
let on = '', mod = null, moved = [], frame = [], oldIcons = [];
export const skin = () => on ? SKINS[on] : null; // null — основная тема
export const part = name => document.querySelector(`[data-sk="${name}"]`);

export function skinOff() {
  skinCall('off');
  for (const el of document.querySelectorAll('#full .footoff, #full [style*="order"]')) { el.classList.remove('footoff'); el.style.order = ''; }
  for (const { el, mark, cls } of moved.reverse()) {
    mark.replaceWith(el);
    for (const c of cls.on) el.classList.remove(c);
    for (const c of cls.off) el.classList.add(c);
  }
  for (const n of frame) n.remove();
  for (const [s, html] of oldIcons) s.innerHTML = html;
  moved = []; frame = []; oldIcons = []; on = ''; mod = null;
  delete document.documentElement.dataset.skin;
}
export function skinOn(id) {
  skinOff();
  const s = { ...SKINS[id], ...(document.body.classList.contains('pmode') ? {} : SKINS[id]?.phone) }; if (!s?.player) { styles(''); return; }
  on = id; mod = s.mod; document.documentElement.dataset.skin = id; styles(id);
  const box = document.createElement('template'), pmode = document.body.classList.contains('pmode'); box.innerHTML = s.player;
  frame = [...box.content.children].filter(n => !n.dataset.slot);
  const slots = [...box.content.querySelectorAll('[data-slot]')];
  $('#full').append(box.content);
  for (const slot of slots) {
    const el = !slot.dataset.when || (slot.dataset.when === 'pmode') === pmode ? $(slot.dataset.slot) : null;
    if (!el) { slot.remove(); continue; }
    const cls = { on: (slot.dataset.on || '').split(' ').filter(c => c && !el.classList.contains(c)), off: (slot.dataset.off || '').split(' ').filter(c => c && el.classList.contains(c)) };
    const mark = document.createComment('skin'); el.replaceWith(mark); slot.replaceWith(el);
    el.classList.remove(...cls.off); el.classList.add(...cls.on);
    moved.push({ el, mark, cls });
  }
  if (!pmode) for (const n of frame) if (n.dataset?.when === 'pmode') n.hidden = true;
  for (const [k, html] of Object.entries(s.icons || {})) { const sy = document.getElementById('i-' + k); if (sy) { oldIcons.push([sy, sy.innerHTML]); sy.innerHTML = html; } }
  skinCall('on', { ...ctx, $, part });
}
// стили темы: одна ссылка, её же заранее ставит boot.js, чтобы при запуске не мелькал другой вид
function styles(id) {
  const old = $('#skinCss'), href = id && `css/skin-${id}.css`;
  if (old?.getAttribute('href') === href) return;
  old?.remove();
  if (href) { const l = document.createElement('link'); l.id = 'skinCss'; l.rel = 'stylesheet'; l.href = href; document.head.append(l); }
}
