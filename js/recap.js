// Итоги года сторисами. Считаем только по настоящей истории прослушиваний Mix, ничего не додумываем.
import { mainColor, pairOf } from './tone.js';
const DAY = 864e5, esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let EN = false; const L = (ru, en) => EN ? en : ru;
const num = n => Math.round(n).toLocaleString(EN ? 'en-US' : 'ru-RU');
export const plural = (n, a, b, c) => { const d = Math.abs(n) % 100, e = d % 10; return d > 10 && d < 20 ? c : e === 1 ? a : e > 1 && e < 5 ? b : c; };
const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONE = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dayKey = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const dm = t => { const d = new Date(t); return EN ? MONE[d.getMonth()] + ' ' + d.getDate() : d.getDate() + ' ' + MON[d.getMonth()]; };
const hm = s => { const q = Math.round(s / 60), h = Math.floor(q / 60), m = q % 60; return h ? h + L(' ч ', ' h ') + m + L(' мин', ' min') : m + L(' мин', ' min'); };

// listens: [{id, at, played, artist}], getT(id) → трек или null, artistOf(l) → {key, name}
export function buildRecap(year, listens, getT, artistOf) {
  const from = +new Date(year, 0, 1), to = +new Date(year + 1, 0, 1), a = listens.filter(l => l.at >= from && l.at < to && l.played > 0).sort((x, y) => x.at - y.at);
  if (!a.length) return null;
  const songs = new Map(), arts = new Map(), days = new Map(), hours = Array(24).fill(0); let sec = 0;
  for (const l of a) {
    sec += l.played; hours[new Date(l.at).getHours()] += l.played; const d = dayKey(l.at); days.set(d, (days.get(d) || 0) + l.played);
    const s = songs.get(l.id) || songs.set(l.id, { id: l.id, n: 0, sec: 0 }).get(l.id); s.sec += l.played; if (l.played >= 30) s.n++;
    const p = artistOf(l); if (p?.name) { const r = arts.get(p.key) || arts.set(p.key, { key: p.key, name: p.name, sec: 0, best: new Map() }).get(p.key); r.sec += l.played; r.best.set(l.id, (r.best.get(l.id) || 0) + l.played); }
  }
  const top = [...songs.values()].filter(s => getT(s.id)).sort((x, y) => y.n - x.n || y.sec - x.sec), ta = [...arts.values()].sort((x, y) => y.sec - x.sec).map(r => ({ ...r, id: [...r.best].sort((x, y) => y[1] - x[1])[0][0] }));
  const [bestDay, bestSec] = [...days].sort((x, y) => y[1] - x[1])[0], hour = hours.indexOf(Math.max(...hours));
  return { year, sec, plays: a.length, songs: songs.size, artists: arts.size, days, bestDay, bestSec, hours, hour, top, arts: ta, first: a.find(l => getT(l.id)), from: a[0].at, to: a.at(-1).at, fresh: songs.size / a.length };
}
// каким был слушатель: простые правила, рядом всегда показываем цифру, из которой это следует
export function kind(r) {
  const share = (r.arts[0]?.sec || 0) / r.sec, night = [23, 0, 1, 2, 3, 4].reduce((s, h) => s + r.hours[h], 0) / r.sec, p = x => Math.round(x * 100) + '%';
  if (share > .35) return [L('Верный фанат', 'True fan'), p(share) + L(' всего времени досталось одному артисту: ', ' of all listening went to one artist: ') + r.arts[0].name];
  if (night > .35) return [L('Ночной слушатель', 'Night listener'), p(night) + L(' музыки звучало с одиннадцати вечера до пяти утра', ' of the music played between 11 pm and 5 am')];
  if (r.fresh > .4) { const n = Math.round(r.fresh * 10); return [L('Охотник за\u00a0новым', 'New music hunter'), L(`Из каждых 10 включений ${n} ${plural(n, 'приходилось', 'приходились', 'приходились')} на новую для Mix песню`, `${n} of every 10 plays were a song new to your Mix`), n]; };
  if ((r.top[0]?.n || 0) > 40) return [L('Мастер повтора', 'Repeat master'), L('Одна песня звучала ' + r.top[0].n + ' ' + plural(r.top[0].n, 'раз', 'раза', 'раз'), 'One song played ' + r.top[0].n + ' times')];
  return [L('Свой ритм', 'Own rhythm'), L('В среднем ' + hm(r.sec / r.days.size) + ' музыки в каждый день с Mix', hm(r.sec / r.days.size) + ' of music on an average day with Mix')];
}

// ---------- сами сторис ----------
const X = '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></svg>', SHARE = '<svg viewBox="0 0 24 24"><path d="M12 15V3.500M7.500 7.500 12 3l4.500 4.500M5 12v8h14v-8"/></svg>', SND = '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/></svg>', MUTE = '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/></svg>';
// c: { cover(id) → img html, face(key, id) → img html, t(id), play(id), stop(), share(kind), save(), hydrate(box) }
export function slides(r, c) {
  EN = c.lang === 'en';
  const n = r.days.size, T = id => c.t(id) || {}, days = [], a0 = dayKey(r.from), a1 = dayKey(r.to); for (let d = a0; d <= a1 + DAY / 2; d = dayKey(d + DAY * 1.5)) days.push([d, r.days.get(d) || 0]);
  const bars = days.length > 70 ? weeks(days) : days, mx = Math.max(...bars.map(x => x[1])), hx = Math.max(...r.hours), t1 = r.top[0], ta = r.arts, [kn, kw, ten] = kind(r), pics = [...new Map(r.top.slice(0, 400).filter(s => c.key(s.id)).map(s => [c.key(s.id), s])).values()], cols = pics.length >= 42 ? 7 : pics.length >= 20 ? 5 : 3, out = [];
  const list = r.top.slice(0, 5), quiz = [ta[0], ...ta.slice(1, 4)].filter(Boolean).map((x, i) => [x, (i * 7 + r.songs) % 5]).sort((x, y) => x[1] - y[1]).map(x => x[0]);
  const first = days[0][0] > +new Date(r.year, 0, 8) ? L(', с ', ' since ') + dm(r.from) : '';
  out.push({ id: 'intro', song: list[1]?.id || t1.id, ms: 6000, html: `<div class="rfan">${pics.slice(0, 7).map((s, i) => `<b style="--i:${i - 3}">${c.cover(s.id)}</b>`).join('')}</div><h1 class="ryear">${String(r.year).split('').map((x, i) => `<i style="--i:${i}">${x}</i>`).join('')}</h1><p class="rbig">${L('Твой год в Mix', 'Your year in Mix')}${first}</p>` });
  out.push({ id: 'time', song: list[2]?.id || t1.id, ms: 8000, html: `<p class="rbig">${L('Музыка играла', 'Music played for')}</p><h2 class="rnum" data-n="${Math.round(r.sec / 60)}">${num(r.sec / 60)}</h2><p class="rbig">${L(plural(Math.round(r.sec / 60), 'минуту', 'минуты', 'минут'), 'minutes')}</p>
    <div class="rdays">${bars.map(([d, v], i) => `<i style="--v:${(v / mx).toFixed(3)};--i:${i}"${v === mx ? ' class="hot"' : ''}></i>`).join('')}</div><p class="raxis"><span>${dm(bars[0][0])}</span><span>${dm(r.to)}</span></p><p class="rnote">${L('Больше всего музыки было ', 'The biggest day was ')}${dm(r.bestDay)}: <b>${hm(r.bestSec)}</b></p>` });
  out.push({ id: 'wall', song: list[3]?.id || t1.id, ms: 7000, html: `<div class="rwall" style="--c:${cols}">${pics.slice(0, Math.min(cols * (cols === 7 ? 11 : cols === 5 ? 7 : 4), pics.length - pics.length % cols)).map((s, i) => `<b style="--i:${(i * 37) % 70}">${c.cover(s.id)}</b>`).join('')}</div><div class="rfoot"><h2 class="rnum" data-n="${r.songs}">${num(r.songs)}</h2><p class="rbig">${L(plural(r.songs, 'разная песня', 'разные песни', 'разных песен'), 'different songs')}<br>${L('и', 'and')} ${num(r.artists)} ${L(plural(r.artists, 'артист', 'артиста', 'артистов'), 'artists')}</p></div>` });
  out.push({ id: 'hour', song: list[4]?.id || t1.id, ms: 8000, html: `<p class="rbig">${L('Твой час', 'Your hour')}</p><div class="rclock">${r.hours.map((v, h) => `<i style="--a:${h * 15}deg;--v:${(v / hx).toFixed(3)};--i:${h}"${h === r.hour ? ' class="hot"' : ''}></i>`).join('')}<h2>${r.hour}:00</h2>${[0, 6, 12, 18].map(h => `<span style="--a:${h * 15}deg">${h}</span>`).join('')}</div><p class="rnote">${L(`С ${r.hour}:00 до ${(r.hour + 1) % 24}:00 набралось <b>${hm(r.hours[r.hour])}</b> музыки`, `<b>${hm(r.hours[r.hour])}</b> of music between ${r.hour}:00 and ${(r.hour + 1) % 24}:00`)}</p>` });
  if (quiz.length > 2) out.push({ id: 'quiz', song: ta[0].id, ms: 14000, html: `<p class="rbig">${L('Кто звучал дольше всех?', 'Who played the longest?')}</p><div class="rquiz">${quiz.map(x => `<button data-k="${esc(x.key)}"><span>${c.face(x.key, x.id)}</span><b>${esc(x.name)}</b></button>`).join('')}</div>`, answer: ta[0].key });
  out.push({ id: 'artist', song: ta[0].id, ms: 8000, html: `<div class="rface">${c.face(ta[0].key, ta[0].id)}</div><div class="rfoot"><p class="rbig">${L('Артист года', 'Artist of the year')}</p><h2 class="rname" data-l="${ta[0].name.length > 12 ? 's' : 'l'}">${esc(ta[0].name)}</h2><p class="rnote"><b>${hm(ta[0].sec)}</b> ${L('вместе', 'together')}</p><ol class="rnext">${ta.slice(1, 5).map((x, i) => `<li><i>${i + 2}</i><b>${esc(x.name)}</b><span>${hm(x.sec)}</span></li>`).join('')}</ol></div>` });
  out.push({ id: 'song', song: t1.id, ms: 9000, html: `<p class="rbig">${L('Песня года', 'Song of the year')}</p><div class="rone">${c.cover(t1.id)}</div><h2 class="rtitle">${esc(T(t1.id).title)}</h2><p class="rnote">${esc(T(t1.id).artist)}, <b>${t1.n} ${L(plural(t1.n, 'раз', 'раза', 'раз'), t1.n === 1 ? 'play' : 'plays')}</b></p><ol class="rtop">${list.slice(1).map((s, i) => `<li>${c.cover(s.id)}<b>${esc(T(s.id).title)}<small>${esc(T(s.id).artist)}</small></b><span>${s.n}</span></li>`).join('')}</ol>` });
  out.push({ id: 'first', song: r.first.id, ms: 7000, html: `<p class="rbig">${L('Год в Mix начался с этой песни', 'The year in Mix began with this song')}</p><div class="rpol"><div>${c.cover(r.first.id)}</div><p>${dm(r.first.at)}, ${new Date(r.first.at).toLocaleTimeString(EN ? 'en-GB' : 'ru-RU', { hour: '2-digit', minute: '2-digit' })}</p></div><h2 class="rtitle">${esc(T(r.first.id).title)}</h2><p class="rnote">${esc(T(r.first.id).artist)}</p>` });
  out.push({ id: 'kind', song: list[1]?.id || t1.id, ms: 7000, html: `<p class="rbig">${L('В этом году ты', 'This year you are a')}</p><h2 class="rkind">${kn.split(' ').map((w, i) => `<i style="--i:${i}">${esc(w)}</i>`).join('')}</h2>${ten ? `<div class="rten">${Array.from({ length: 10 }, (_, i) => `<i style="--i:${i}"${i < ten ? ' class="hot"' : ''}></i>`).join('')}</div>` : ''}<p class="rnote">${esc(kw)}</p>` });
  out.push({ id: 'end', song: t1.id, ms: 0, html: `<div class="rsum"><div class="rsumtop">${c.face(ta[0].key, ta[0].id)}<h2>${r.year}<small>${L('в Mix', 'in Mix')}</small></h2></div><div class="rcols"><div><p>${L('Артисты', 'Artists')}</p><ol>${ta.slice(0, 5).map(x => `<li>${esc(x.name)}</li>`).join('')}</ol></div><div><p>${L('Песни', 'Songs')}</p><ol>${list.map(s => `<li>${esc(T(s.id).title)}</li>`).join('')}</ol></div></div><div class="rcols rfacts"><div><p>${L('Минут', 'Minutes')}</p><b>${num(r.sec / 60)}</b></div><div><p>${L('Ты', 'You')}</p><b>${esc(kn)}</b></div></div></div><div class="racts"><button data-r="share">${L('Поделиться', 'Share')}</button><button data-r="save">${L('Плейлист «Мой ' + r.year + '»', 'Playlist “My ' + r.year + '”')}</button></div>` });
  return out;
}
// то же самое для картинки «Поделиться»
export function facts(r, c, id) {
  EN = c.lang === 'en'; const a = r.arts[0], [kn, kw] = kind(r), min = Math.round(r.sec / 60), T = x => c.t(x) || {};
  if (id === 'time') return { over: L('Музыка играла', 'Music played for'), big: num(min), under: L(plural(min, 'минуту', 'минуты', 'минут'), 'minutes') + L(' в ', ' in ') + r.year };
  if (id === 'wall') return { over: L('За год в Mix', 'My year in Mix'), big: num(r.songs), under: L(plural(r.songs, 'разная песня', 'разные песни', 'разных песен'), 'different songs') + L(' и ', ' and ') + num(r.artists) + ' ' + L(plural(r.artists, 'артист', 'артиста', 'артистов'), 'artists') };
  if (id === 'hour') return { over: L('Мой час', 'My hour'), big: r.hour + ':00', under: hm(r.hours[r.hour]) + L(' музыки за год в этот час', ' of music at this hour') };
  if (id === 'artist') return { over: L('Мой артист года', 'My artist of the year'), big: a.name, under: hm(a.sec) + L(' вместе', ' together') };
  if (id === 'song') return { over: L('Моя песня года', 'My song of the year'), big: T(r.top[0].id).title || '', under: T(r.top[0].id).artist || '' };
  if (id === 'first') return { over: L('Мой год в Mix начался с этой песни', 'My year in Mix began with this song'), big: T(r.first.id).title || '', under: T(r.first.id).artist || '' };
  if (id === 'kind') return { over: L('В этом году я', 'This year I am a'), big: kn, under: kw };
  return { year: String(r.year), artists: [L('Артисты', 'Artists'), r.arts.slice(0, 5).map(x => x.name)], songs: [L('Песни', 'Songs'), r.top.slice(0, 5).map(s => T(s.id).title)], facts: [[L('Минут', 'Minutes'), num(min)], [L('Я', 'Me'), kn]] };
}
const weeks = d => { const o = []; for (let i = 0; i < d.length; i += 7) o.push([d[i][0], d.slice(i, i + 7).reduce((s, x) => s + x[1], 0)]); return o; };

let box = null;
export function closeRecap() { box?._off?.(); box?.remove(); box = null; }
export function openRecap(r, c, at = 0) {
  closeRecap(); const S = slides(r, c); let i = -1, born = 0, t0 = 0, left = 0, raf = 0, held = false, ready = false, quiet = false, muted = false; const tones = new Map();
  const el = box = document.createElement('div'); box.className = 'recap'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', L('Итоги года', 'Year in review'));
  box.innerHTML = `<div class="rcard"><div class="rbars">${S.map(() => '<i><b></b></i>').join('')}</div><div class="rtool"><span class="rnow"></span><button data-r="snd" title="${L('Звук', 'Sound')}">${SND}</button><button data-r="share" title="${L('Поделиться', 'Share')}">${SHARE}</button><button data-r="x" title="${L('Закрыть', 'Close')}">${X}</button></div><div class="rstage"></div></div><button class="rside" data-r="prev" title="${L('Назад', 'Back')}"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button><button class="rside" data-r="next" title="${L('Дальше', 'Next')}"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>`;
  document.body.append(box); const stage = box.querySelector('.rstage'), segs = [...box.querySelectorAll('.rbars b')];
  // цвет сторис берём из обложки песни, которая сейчас звучит; соседние не должны быть одного тона
  const HUES = [14, 210, 338, 46, 262, 158, 4, 228, 88, 318];
  const tone = async n => {
    if (tones.has(n)) return tones.get(n); let q = [HUES[n % 10], .62, .42]; const src = await c.pic(S[n].song).catch(() => null);
    if (src) try { const bm = await createImageBitmap(await fetch(src).then(x => x.blob())), m = mainColor(bm); bm.close?.(); if (m[1] > .16) q = [m[0], Math.min(.86, Math.max(.52, m[1] * 1.25)), Math.min(.62, Math.max(.36, m[2]))]; } catch {}
    const p = tones.get(n - 1); if (p && Math.abs((q[0] - p[0] + 540) % 360 - 180) < 34) q = [HUES[n % 10], .62, q[2]]; if (p && Math.abs((q[0] - p[0] + 540) % 360 - 180) < 34) q[0] = (q[0] + 150) % 360; if (q[0] > 38 && q[0] < 75) q[2] = Math.max(q[2], .56); if (!tones.has(n)) tones.set(n, q); return tones.get(n);
  };
  const go = async n => {
    if (n < 0) n = 0; if (n >= S.length) return done(); const my = i = n, s = S[n]; ready = false; await Promise.race([(async () => { for (let k = 0; k <= n; k++) await tone(k); })(), new Promise(f => setTimeout(f, 1200))]); if (!tones.has(n)) tones.set(n, [HUES[n % 10], .62, .42]); if (my !== i || box !== el) return; const m = pairOf(tones.get(n), 6.2, .2, .74);
    const card = box.querySelector('.rcard'); card.style.setProperty('--rb', m.bg); card.style.setProperty('--ri', m.ink); card.style.setProperty('--rh', `hsl(${m.h} 90% ${m.dark ? 22 : 82}%)`); box.style.setProperty('--rside', `hsl(${m.h} ${m.s * 60}% 9%)`);
    stage.innerHTML = `<section class="rs rs-${s.id}">${s.html}</section>`; c.hydrate?.(stage); segs.forEach((b, k) => { b.style.transform = `scaleX(${k < n ? 1 : 0})`; });
    const t = c.t(s.song); box.querySelector('.rnow').textContent = t ? `${t.title}, ${t.artist}` : ''; sound(); left = s.ms; t0 = performance.now(); ready = true; born = t0; count();
  };
  // браузер может не дать звук без касания: тогда просим коснуться, первое касание только включает музыку
  const sound = async () => { const s = S[i]; if (muted || !c.play) return; const ok = await c.play(s.song); if (box !== el || S[i] !== s) return; quiet = ok === false; const t = typeof ok === 'string' && ok !== s.song && c.t(ok); if (t) el.querySelector('.rnow').textContent = `${t.title}, ${t.artist}`; if (quiet) el.querySelector('.rnow').textContent = L('Коснись, чтобы включить звук', 'Tap to turn the sound on'); };
  const wake = () => { if (!quiet) return false; quiet = false; c.unlock?.(); const t = c.t(S[i].song); el.querySelector('.rnow').textContent = t ? `${t.title}, ${t.artist}` : ''; return true; };
  const count = () => { const e = stage.querySelector('[data-n]'); if (!e || matchMedia('(prefers-reduced-motion: reduce)').matches) return; const to = +e.dataset.n, a = performance.now(); const f = () => { const k = Math.min(1, (performance.now() - a) / 1400); e.textContent = num(to * (1 - (1 - k) ** 4)); if (k < 1 && e.isConnected) requestAnimationFrame(f); }; f(); };
  const loop = () => { raf = requestAnimationFrame(loop); const s = S[i]; if (!ready) return; if (!s.ms || held || document.hidden || c.busy?.()) { t0 = performance.now() - (s.ms - left || 0); return; } const p = (performance.now() - t0) / s.ms; left = s.ms * (1 - p); segs[i].style.transform = `scaleX(${Math.min(1, p)})`; if (p >= 1) go(i + 1); };
  const done = () => closeRecap();
  const act = a => { if (a === 'x') done(); else if (a === 'prev') go(i - 1); else if (a === 'next') go(i + 1); else if (a === 'share') c.share?.(S[i].id, r, tones.get(i)); else if (a === 'save') c.save?.(); else if (a === 'snd') { muted = !muted; box.querySelector('[data-r=snd]').innerHTML = muted ? MUTE : SND; if (muted) c.stop?.(); else { c.unlock?.(); sound(); } } };
  box.onclick = e => { if (stage.contains(e.target) && performance.now() - born < 450) return; /* касание, которым перелистнули, не должно нажать кнопку на новой сторис */ wake(); const b = e.target.closest('[data-r]'); if (b) return act(b.dataset.r); const k = e.target.closest('[data-k]'); if (k) { const q = stage.querySelector('.rquiz'); if (q.classList.contains('ok')) return; q.classList.add('ok'); for (const x of q.children) x.classList.toggle('yes', x.dataset.k === S[i].answer); k.classList.add('mine'); left = 1800; t0 = performance.now() - (S[i].ms - 1800); return; } };
  let px = 0, pt = 0; stage.onpointerdown = e => { px = e.clientX; pt = Date.now(); held = true; }; stage.onpointercancel = () => { held = false; };
  stage.onpointerup = e => { held = false; if (e.target.closest('button')) return; if (wake() || Date.now() - pt > 350) return; const r = stage.getBoundingClientRect(), dx = e.clientX - px; if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1)); else go(i + (e.clientX - r.left < r.width * .3 ? -1 : 1)); };
  const vis = () => { if (document.hidden) c.stop?.(); else if (ready) sound(); }; document.addEventListener('visibilitychange', vis);
  const key = e => { if (c.busy?.()) return; const a = { ArrowRight: 'next', ArrowLeft: 'prev', Escape: 'x', ' ': 'hold' }[e.key]; if (!a) return; e.preventDefault(); e.stopPropagation(); wake(); if (a === 'hold') held = !held; else act(a); };
  addEventListener('keydown', key, true); box._off = () => { cancelAnimationFrame(raf); removeEventListener('keydown', key, true); document.removeEventListener('visibilitychange', vis); c.stop?.(); c.closed?.(); }; box._go = go; box._hold = v => { held = v; };
  go(at); loop(); (async () => { for (let k = 0; k < S.length; k++) await tone(k); })().catch(() => {}); return box;
}
