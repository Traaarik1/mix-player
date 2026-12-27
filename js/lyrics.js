// Тексты песен из LRCLIB, а чего там нет, из Lastwave Lyrics (оба бесплатно, без ключа). Синхронный текст приходит в формате LRC.
// На одну песню там десятки записей от разных людей: с таймкодами и без, от других версий, с переводом вместо текста, со сдвигом на пару секунд.
// Поэтому берём не первую попавшуюся, а ту, что подходит по длине и с временем которой согласны остальные.
import { splitVersion, sameArtist, sameTitle, sameVersion, askNames, guestOf, toLatin } from './names.js';

const API = 'https://lrclib.net/api';

// LRCLIB под нагрузкой иногда отвечает 503 — пробуем ещё пару раз
async function get(path, params) {
  for (let i = 0; ; i++) {
    const r = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(12000) });
    if (r.ok) return [].concat(await r.json() || []);
    if (r.status === 404) return [];
    if (r.status !== 503 && r.status !== 429 || i === 2) throw new Error('lrclib ' + r.status);
    await new Promise(res => setTimeout(res, 1200 * (i + 1)));
  }
}

// Lastwave Lyrics: отвечает в том же виде, что и LRCLIB. По их правилам программа называет себя, а рядом с текстом стоит ссылка на них
async function lastwave(title, artist, duration) {
  const r = await fetch('https://clashgram.org/api/get?' + new URLSearchParams({ track_name: title, artist_name: artist, ...(duration ? { duration: Math.round(duration) } : {}) }), { headers: { 'X-Client-ID': 'Mix' }, signal: AbortSignal.timeout(8000) });
  if (r.status === 404) return []; if (!r.ok) throw new Error('lastwave ' + r.status);
  const x = await r.json(); return x?.trackName ? [{ ...x, id: 'lw' + x.id, from: 'lastwave' }] : [];
}

export function parseLRC(lrc) {
  const out = [], shift = +(/^\s*\[offset:\s*([+-]?\d+)\s*\]/im.exec(lrc)?.[1] || 0) / 1000; // «[offset:+500]» — показывать на полсекунды раньше
  for (const line of lrc.split(/\r?\n/)) {
    const stamps = [...line.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
    if (!stamps.length) continue;
    const body = line.replace(/\[[^\]]*\]/g, '');
    // расширенный LRC: <мм:сс.xx> перед каждым словом — точное время слов
    const wt = [...body.matchAll(/<(\d+):(\d+(?:\.\d+)?)>\s*([^<]*)/g)].map(m => ({ t: Math.max(0, +m[1] * 60 + parseFloat(m[2]) - shift), w: m[3].trim() })).filter(x => x.w);
    const text = body.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    for (const s of stamps) out.push({ t: Math.max(0, +s[1] * 60 + parseFloat(s[2].replace(':', '.')) - shift), text, ...(wt.length && stamps.length === 1 ? { words: wt } : {}) });
  }
  return out.sort((a, b) => a.t - b.t);
}

// ---------- выбор записи ----------
const flat = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
const cyr = s => { const a = (String(s).match(/[а-яё]/gi) || []).length, b = (String(s).match(/[a-z]/gi) || []).length; return a + b < 20 ? null : a > b * .5; };
const mid = a => a.sort((x, y) => x - y)[a.length >> 1];

// Насколько время строк в a отличается от b: типичный сдвиг и доля совпавших строк. Одинаковые строки (припев) сопоставляем по порядку
export function compareTimes(a, b) {
  const at = new Map(), seen = new Map(), d = [];
  for (const l of b) { const k = flat(l.text); if (k.length > 3) (at.get(k) || at.set(k, []).get(k)).push(l.t); }
  let na = 0; const nb = b.filter(l => flat(l.text).length > 3).length;
  for (const l of a) {
    const k = flat(l.text); if (k.length <= 3) continue; na++;
    const i = seen.get(k) || 0, t = at.get(k)?.[i]; seen.set(k, i + 1);
    if (t != null) d.push(l.t - t);
  }
  const min = Math.min(na, nb), share = min ? d.length / min : 0;
  if (d.length < Math.min(4, min) || share < .3 || !d.length) return null; // другой текст: перевод, латиница, иная разбивка строк
  const shift = mid(d), off = mid(d.map(x => Math.abs(x)));
  return { shift, off, share };
}

const bare = s => splitVersion(s).base.replace(/\s*[([][^)\]]*[)\]]/g, '').trim() || s;

// запись LRCLIB → { x, dur, lines, plain }; чужие песни отсеиваем
function readRecord(x, want) {
  let name = String(x.trackName || '');
  const dash = /^(.+?)\s+[-–—]\s+(.+)$/.exec(name);
  if (dash && sameArtist(dash[1], want.artist || x.artistName)) name = dash[2]; // «Miyagi - Kosandra» в поле названия
  if (want.artist && !sameArtist(x.artistName, want.artist)) return null;
  if (!sameTitle(name, want.title) && !sameTitle(bare(name), bare(want.title))) return null;
  const lines = x.syncedLyrics ? parseLRC(x.syncedLyrics) : [], said = lines.filter(l => l.text);
  let dur = +x.duration || 0;
  if (dur && said.length && said.at(-1).t > dur + 2) dur = 0; // текст длиннее песни: длина вписана наугад
  const plain = String(x.plainLyrics || '').trim() || said.map(l => l.text).join('\n');
  return { x, name, dur, lines: said.length > 1 && said.at(-1).t > said[0].t ? lines : null, plain, cyr: cyr(plain) };
}

// Артист не подписан. Одного названия мало: «Windows» есть у двух десятков групп, и чужой текст хуже, чем никакого.
// Верим записям с гостем из названия и близкой длиной, а без гостя — только если почти все записи с таким названием, в том числе нашей длины, у одного артиста
function trusted(recs, title, D) {
  if (!D) return [];
  const guest = guestOf(title), gap = r => r.dur ? Math.abs(r.dur - D) : 99;
  if (guest) return recs.filter(r => sameArtist(r.x.artistName, guest) && gap(r) <= 6);
  const near = recs.filter(r => gap(r) <= 2), by = r => recs.filter(x => sameArtist(x.x.artistName, r.x.artistName));
  const his = near.map(by).reduce((a, b) => b.length > a.length ? b : a, []), nearHis = near.filter(r => his.includes(r));
  if (!his.length || nearHis.length < near.length * .75) return [];
  const short = bare(title).split(/\s+/).length < 2;
  return his.length >= (short ? 3 : 1) && his.length >= recs.length * (short ? .8 : .6) ? his : [];
}

// чем ближе длина записи к длине нашего файла, тем больше ей веры. Числа подобраны на 600 записях: tests/lyr-eval.mjs
const closeness = gap => gap <= .6 ? 1.5 : gap <= 1.1 ? 1 : gap <= 2.1 ? .5 : gap <= 3.1 ? .2 : gap <= 6 ? .1 : .05;

// Из записей одной версии выбираем ту, чьё время подтверждают другие. duration — длина нашего файла
function vote(recs, duration) {
  const groups = new Map(); // копии одной записи под разными альбомами — почти один голос
  const list = recs.map(r => {
    const gap = duration && r.dur ? Math.abs(r.dur - duration) : duration ? 4 : 1, sig = r.lines.slice(0, 12).map(l => Math.round(l.t * 5)).join();
    const same = groups.get(sig) || groups.set(sig, []).get(sig), e = { ...r, gap, w: closeness(gap), same };
    same.push(e); return e;
  });
  let best = null;
  for (const same of groups.values()) {
    const a = same.reduce((x, y) => y.gap < x.gap ? y : x);
    let yes = 0, all = 0, votes = 0; const lens = [];
    for (const other of groups.values()) {
      const c = other === same ? { off: 0 } : compareTimes(a.lines, other[0].lines), ok = c ? Math.max(0, Math.min(1, (1.3 - c.off) / .8)) : 0;
      const w = other.reduce((n, e) => n + e.w, 0) / Math.sqrt(other.length);
      all += w; yes += w * ok; if (ok > .5) { votes += other.length; lens.push(...other.map(e => e.dur).filter(Boolean)); }
    }
    const score = yes + a.w * .5;
    if (!best || score > best.score) best = { ...a, score, trust: yes / all, votes, spread: lens.length ? Math.max(...lens) - Math.min(...lens) : 0 };
  }
  return best;
}

// Самая частая длина среди записей — длина оригинала
function usualLength(recs) {
  let best = 0, n = 0;
  for (const r of recs) { const k = r.dur ? recs.filter(q => q.dur && Math.abs(q.dur - r.dur) <= 1).length : 0; if (k > n) { n = k; best = r.dur; } }
  return best;
}
const stretch = (lines, k) => lines.map(l => ({ ...l, t: l.t * k, ...(l.words ? { words: l.words.map(w => ({ ...w, t: w.t * k })) } : {}) }));

const src = x => x.from ? { from: x.from } : {};
// list — записи LRCLIB, want: { title, artist, duration } → { synced, plain, sure } | { instrumental } | null
export function pickLyrics(list, want) {
  const D = +want.duration || 0, mine = splitVersion(want.title).kinds, ids = new Set();
  let recs = list.filter(x => x && !ids.has(x.id) && ids.add(x.id)).map(x => readRecord(x, want)).filter(Boolean);
  if (!want.artist) recs = trusted(recs, want.title, D);
  // перевод или запись латиницей вместо настоящего текста: оставляем ту азбуку, на которой записей больше
  const c = recs.filter(r => r.cyr).length, l = recs.filter(r => r.cyr === false).length;
  if (c && l) { const ru = c * 2 >= l; recs = recs.filter(r => r.cyr == null || r.cyr === ru); }
  const own = recs.filter(r => sameVersion(r.name, want.title)), timed = own.filter(r => r.lines);
  const slow = mine.includes('slowed'), fast = mine.includes('sped');
  const near = timed.filter(r => !D || r.dur && Math.abs(r.dur - D) <= 6);
  if (near.length) { const b = vote(timed, D); return { synced: b.lines, plain: b.plain, ...src(b.x), sure: b.gap <= 2.1 && b.votes > 2 && b.trust >= .6 }; }
  // Нужной длины нет, но записи разной длины поют в одно и то же время: значит, отличается только хвост песни, и время подойдёт. У slowed другая длина — это другая скорость
  if (timed.length > 2 && slow === fast) { const b = vote(timed, 0); if (b.votes > 2 && b.trust >= .7 && b.spread >= 5 && D > b.lines.findLast(l => l.text).t) return { synced: b.lines, plain: b.plain, sure: false }; }
  // замедленная или ускоренная версия: слова те же, а время растянуто во столько раз, во сколько отличается длина
  if (D && slow !== fast && mine.length === 1) {
    const orig = recs.filter(r => r.lines && !splitVersion(r.name).kinds.length), len = usualLength(orig), k = len && D / len;
    if (k && (slow ? k > 1.03 && k < 1.7 : k > .55 && k < .97)) { const b = vote(orig.filter(r => Math.abs(r.dur - len) <= 2), len); return { synced: stretch(b.lines, k), plain: b.plain, sure: false }; }
  }
  if (timed.some(r => !r.dur)) { const b = vote(timed.filter(r => !r.dur), D); return { synced: b.lines, plain: b.plain, sure: false }; } // длина записи неизвестна: лучше, чем ничего
  // времени нет: отдаём слова, лучше из той же версии и той же длины
  const words = r => r.plain.length > 20, gap = r => D && r.dur ? Math.abs(r.dur - D) : 99;
  const text = (own.some(words) ? own : recs).filter(words).sort((a, b) => gap(a) - gap(b))[0];
  if (mine.includes('inst') || !text && own.some(r => r.x.instrumental)) return { instrumental: true };
  return text ? { synced: null, plain: text.plain, ...src(text.x), sure: false } : null;
}

// Возвращает { synced, plain } | { instrumental } | { none }. partial — часть запросов не ответила, стоит спросить ещё раз.
// textOnly — нужны только слова (поиск по строчке): хватит первого ответа
export async function findLyrics({ title, artist, duration }, { textOnly = false } = {}) {
  const file = !artist && /^(.{2,40}?)\s+[-–—]\s+(\S.*)$/.exec(title || ''); if (file) { artist = file[1].trim(); title = file[2]; } // «Yung Trappa - Мягкие Губы» целиком в названии
  const v = splitVersion(title), who = artist || guestOf(title) ? askNames(artist || guestOf(title)) : [''], list = []; let failed = 0, asked = 0;
  const ask = (path, params) => { asked++; return get(path, params).then(l => { list.push(...l); }, e => { failed++; console.warn('lyrics', e.message); }); };
  const other = !artist ? [] : [[toLatin(who[0]), v.base], [who[0], toLatin(v.base)], [toLatin(who[0]), toLatin(v.base)]].filter(x => x[0] && x[1]).map(x => x.join(' '));
  const want = { title, artist, duration }, enough = p => p && (p.instrumental || p.sure || textOnly && p.plain), done = p => { const { sure, ...out } = p; return out; };
  const steps = [
    // поиск отдаёт не больше 20 записей, и нужной длины среди них может не быть: её спрашиваем отдельно
    () => Promise.all([ask('search', { track_name: v.base, ...(who[0] ? { artist_name: who[0] } : {}) }), !textOnly && who[0] && duration ? ask('get', { track_name: v.base, artist_name: who[0], duration: Math.round(duration) }) : null]),
    () => ask('search', { q: `${who[0]} ${v.base}${v.tag ? ' ' + v.tag : ''}`.trim() }),
    ...(v.tag ? [() => ask('search', { q: `${who[0]} ${v.base}`.trim() })] : []),
    ...who.slice(1).map(a => () => ask('search', { track_name: v.base, artist_name: a })),
    // только что добавленную запись LRCLIB находит не по любому запросу: пробуем ещё «название артист», но только если текста со временем пока нет
    ...(who[0] ? who.slice(0, 2).map(a => () => best?.synced ? null : ask('search', { q: `${v.base} ${a}` })) : []),
    // запись под другим написанием: «Guf» вместо «Гуф», «Zvezda» вместо «Звезда». Чужое отсеет сверка артиста, она буквы сравнивает по звучанию
    ...(artist ? [() => best ? null : ask('search', { q: v.base }), ...other.map(q => () => best ? null : ask('search', { q })), () => best ? null : ask('search', { q: who[0] })] : []),
  ];
  let best = null;
  for (const step of steps) { await step(); best = pickLyrics(list, want); if (enough(best)) return done(best); }
  if (failed === asked) throw new Error('lrclib не отвечает');
  const part = failed ? { partial: true } : {};
  // пустая китайская заглушка «песня без слов» текстом не считается
  if (artist && !best?.synced && !best?.instrumental && !(textOnly && best)) try { list.push(...(await lastwave(v.base, who[0], duration)).filter(x => !/纯音乐/.test(x.plainLyrics || ''))); best = pickLyrics(list, want); } catch (e) { console.warn('lyrics', e.message); }
  if (best) return { ...done(best), ...part };
  // запасной бесплатный источник: lyrics.ovh (только текст, без таймингов)
  if (artist) try {
    const o = await fetch(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(v.base)}`, { signal: AbortSignal.timeout(8000) });
    if (o.ok) { const j = await o.json(); const txt = (j.lyrics || '').replace(/^Paroles de la chanson.*\n/, '').trim(); if (txt.length > 40) return { synced: null, plain: txt, ...part }; }
  } catch {}
  return { none: true, ...part };
}
