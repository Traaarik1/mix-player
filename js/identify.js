// Определяем, что это за трек: как песня называется и кто её поёт. По звуку (AcoustID, AudD) и по написанному (каталоги).
// С какого она альбома, решает release.js; сравнение имён и чистка мусора — в names.js.
import { freshTracks, searchItunes, searchDeezer, findDeezer, deezerArtists } from './covers.js';
import { artistParts, normKey } from './wave.js';
import { askNames, cleanArtist, cleanName, cleanTag, cleanTitle, parseFileName, isJunkName, guestOf, splitVersion, sameTitle, sameArtist, sameVersion, sameSong, officialName, near } from './names.js';
import { mb } from './release.js';
export { cleanName, cleanTag, parseFileName };

export const IDENT_VER = 7; // 7: артист и название сверяются по отдельности, версии (live, slowed, remix) не путаются с оригиналом
export const AUTO_SCORE = .78; // ниже этого — не похоже на то, что написано

// Обратный транслит: skriptonit polozhenie → скриптонит положение
const CYR = [['shch', 'щ'], ['yo', 'ё'], ['zh', 'ж'], ['ch', 'ч'], ['sh', 'ш'], ['yu', 'ю'], ['ya', 'я'], ['kh', 'х'], ['ts', 'ц'], ['iy', 'ий'], ['yy', 'ый'], ['a', 'а'], ['b', 'б'], ['v', 'в'], ['g', 'г'], ['d', 'д'], ['e', 'е'], ['z', 'з'], ['i', 'и'], ['j', 'й'], ['y', 'ы'], ['k', 'к'], ['l', 'л'], ['m', 'м'], ['n', 'н'], ['o', 'о'], ['p', 'п'], ['r', 'р'], ['s', 'с'], ['t', 'т'], ['u', 'у'], ['f', 'ф'], ['h', 'х'], ['c', 'к'], ['w', 'в'], ['x', 'кс'], ['q', 'к']];
export function toCyrillic(s) {
  let out = s.toLowerCase();
  for (const [lat, cyr] of CYR) out = out.split(lat).join(cyr);
  return out;
}
const isLatin = s => /[a-z]/i.test(s) && !/[а-яё]/i.test(s);

// ---------- насколько кандидат похож на то, что написано ----------
const wordsOf = s => [...new Set(normKey(s).split(' ').filter(w => w.length > 1 || /\d/.test(w)))];
const covered = (part, of) => part.length ? part.filter(w => of.some(x => near(w, x))).length / part.length : 0;
const base = s => splitVersion(s).base;

// r: { artist, title, duration }. Артист и название сверяются отдельно: иначе «Король и Шут - Лесник» совпадает с песней Ленинграда «Король и Шут».
// Если артист неизвестен, title — строка целиком («kino gruppa krovi»), и в ней должно найтись всё: и название, и артист.
export function fit(r, c) {
  const gap = r.duration && c.duration ? Math.abs(r.duration - c.duration) : null;
  const version = sameVersion(r.title, c.title), t = wordsOf(base(c.title)), a = wordsOf(c.artist), main = wordsOf(String(c.artist).split(/\s*(?:,|;|&|\/|\sfeat\.?\s|\sft\.?\s)\s*/i)[0]);
  let title, artist;
  if (r.artist) {
    const q = wordsOf(base(r.title));
    title = sameTitle(r.title, c.title) ? 1 : Math.min(.9, (covered(t, q) + covered(q, t)) / 2);
    artist = sameArtist(r.artist, c.artist) ? 1 : Math.min(covered(a, wordsOf(r.artist)), covered(wordsOf(r.artist), a)) * .6;
  } else {
    const q = wordsOf(base(r.title)), left = covered(q, [...t, ...a]);
    title = covered(t, q); artist = Math.min(covered(main, q), left === 1 ? 1 : left * .9);
  }
  const score = title * .55 + artist * .4 + (version ? .05 : -.2) + (gap === null ? 0 : gap <= 3 ? .05 : gap > 20 ? -.3 : gap > 8 ? -.1 : 0);
  return { score: Math.max(0, Math.min(1, score)), text: title === 1 && artist === 1, sure: title === 1 && artist === 1 && version && (gap === null || gap <= 12) };
}
// То же для строки «Артист - Название»
export function scoreCandidate(query, c, duration = 0) {
  const [left, ...rest] = String(query || '').split(/\s+[-–—]\s+/), right = rest.join(' - ');
  if (!right) return fit({ artist: '', title: left, duration }, c).score;
  return Math.max(fit({ artist: left, title: right, duration }, c).score, fit({ artist: right, title: left, duration }, c).score - .05);
}
// Одинаково ли они подписаны: slowed и оригинал — не одно и то же
export const sameName = (a, b) => sameTitle(a.title, b.title) && sameVersion(a.title, b.title) && (sameArtist(a.artist, b.artist) || !a.artist && !b.artist);

// ---------- откуда берём кандидатов ----------
async function lrclib(term) {
  const r = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(term)}`, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('lrclib ' + r.status);
  const list = await r.json();
  // Эту базу заполняют люди: названиям с перепутанными полями и альбомам вроде «YouTube Search» верить нельзя, поэтому альбом отсюда не берём
  return (Array.isArray(list) ? list : []).slice(0, 20).filter(x => x.trackName && x.artistName && x.artistName.length <= 60)
    .map(x => { const artist = cleanArtist(x.artistName) || x.artistName; return { x, artist, title: cleanTitle(x.trackName, artist) }; })
    .map(({ x, artist, title }) => ({ title, artist, album: '', duration: x.duration || 0, art: null, preview: null, from: 'lrclib' }));
}
async function musicbrainz(r) {
  const q = s => '"' + s.replace(/["\\]/g, ' ') + '"';
  const j = await mb(`recording?query=${encodeURIComponent(r.artist ? `recording:${q(base(r.title))} AND artist:${q(r.artist)}` : q(r.title))}&limit=8`);
  return (j?.recordings || []).filter(x => x.score >= 80 && x.title && x['artist-credit']?.length).map(x => ({
    title: x.title, artist: x['artist-credit'].map(a => a.name + (a.joinphrase || '')).join(''),
    album: '', duration: (x.length || 0) / 1000, art: null, preview: null, released: x['first-release-date'] || '',
  }));
}

async function acoustid(fp, duration, key) {
  const body = new URLSearchParams({ client: key, meta: 'recordings compress', duration: Math.round(duration), fingerprint: fp, format: 'json' });
  const r = await fetch('https://api.acoustid.org/v2/lookup', { method: 'POST', body, signal: AbortSignal.timeout(20000) });
  const j = await r.json();
  if (j.status !== 'ok') {
    const e = new Error(j.error?.message || 'acoustid'); e.code = j.error?.code; throw e;
  }
  for (const res of (j.results || []).sort((a, b) => b.score - a.score)) {
    if (res.score < .5) break;
    const recs = (res.recordings || []).filter(x => x.title && x.artists?.length);
    const rec = recs.find(x => x.duration && Math.abs(x.duration - duration) < 5) || recs[0];
    if (rec) return { title: rec.title, artist: rec.artists.map(a => a.name + (a.joinphrase || '')).join('').trim(), score: res.score };
  }
  return null;
}

// Запасной источник обложек: MusicBrainz + Cover Art Archive (бесплатно, без ключа)
export async function findCover(artist, title) {
  const esc = s => String(s).replace(/["\\]/g, ' ');
  // «A, B» целиком там не находится: каждый артист записан отдельно, поэтому требуем всех по очереди
  const who = artistParts(artist), names = who.filter((p, i) => i || !who.slice(1).some(q => ` ${p.key} `.includes(` ${q.key} `)));
  const j = await mb(`recording?query=${encodeURIComponent(`recording:"${esc(base(title))}"` + names.map(p => ` AND artist:"${esc(p.name)}"`).join(''))}&limit=5`);
  const ids = [...new Set((j?.recordings || []).filter(x => x.score >= 90).flatMap(x => (x.releases || []).map(y => y['release-group']?.id)).filter(Boolean))].slice(0, 3);
  for (const id of ids) {
    const url = `https://coverartarchive.org/release-group/${id}/front-500`;
    if ((await fetch(url, { method: 'HEAD' }).catch(() => null))?.ok) return url;
  }
  return null;
}

// ---------- как можно прочитать подпись трека ----------
// Теги, имя файла, подпись к посту; «Название - Артист» вместо «Артист - Название»; русское, записанное латиницей
export function readings(t) {
  const duration = t.duration || t.bounds?.d || 0, out = [], seen = new Set();
  const add = (who, name, from) => {
    const artist = cleanArtist(who), title = cleanTitle(name, artist);
    put(artist, title, from);
    if (/^\d/.test(cleanTag(name)) && title !== cleanTag(name)) put(artist, cleanTag(name), from); // вдруг цифра всё-таки часть названия
  };
  const put = (artist, title, from) => {
    const k = normKey(artist) + '|' + title.toLowerCase();
    if (!title || seen.has(k) || isJunkName(artist + ' ' + title)) return;
    seen.add(k); out.push({ artist, title, duration, from });
  };
  if (t.artist && t.title) add(t.artist, t.title, 'tags');
  const f = parseFileName(t.fileName || '');
  if (f.title) add(f.artist, f.title, 'file');
  if (!t.artist && t.title) { const p = parseFileName(t.title + '.mp3'); add(p.artist, p.title, 'tags'); }
  const cap = String(t.caption || '').split('\n').map(s => cleanTag(s)).find(s => /\S\s+[-–—]\s+\S/.test(s) && s.length < 120);
  if (cap) { const p = parseFileName(cap + '.mp3'); add(p.artist, p.title, 'caption'); }
  for (const r of [...out]) if (isLatin(r.artist + r.title)) add(toCyrillic(r.artist), toCyrillic(r.title), 'cyr');
  for (const r of out.filter(r => r.artist && r.from !== 'cyr')) add(r.title, r.artist, 'swap');
  return out.slice(0, 7);
}

// t — трек, blob — его аудио, key — ключ AcoustID (может быть пустым), audd — необязательное распознавание по куску звука
export async function identify(t, blob, key, { audd, around = [] } = {}) {
  if (key && blob) {
    // отдельный файл: сбой отпечатка не должен ронять плеер; файл, который не декодируется, ищем по имени
    let fp = null, d = t.duration || 0;
    try { ({ fp, duration: d } = await (await import('./audiokey.js')).fingerprint(blob)); } catch (e) { console.warn('audiokey', e); }
    const hit = fp ? await acoustid(fp, d, key) : null;
    if (hit) return { ...hit, album: '', art: null, source: 'sound', from: 'acoustid', auto: hit.score >= .8 };
  }
  const rs = readings(t);
  let best = null, top = 0, own = null, plain = null, asked = 0, failed = 0;
  // Возвращает true, когда нашли точно ту песню, что написана: и артист, и название, и версия, и длительность
  const consider = (r, list) => {
    let hit = null;
    for (const c of list) {
      const f = fit(r, c), s = f.score - (r.from === 'swap' || r.from === 'cyr' ? .01 : 0);
      if (s > top) { best = c; top = s; own = r; }
      if (f.sure && !hit) hit = c;
      if (f.text && !plain && splitVersion(r.title).kinds.length && !splitVersion(c.title).kinds.length) plain = { r, c }; // оригинал песни, от которой у нас другая версия
    }
    if (hit) { best = hit; own = r; }
    return !!hit;
  };
  const done = (c, r, score, auto) => ({ ...c, ...officialName(r, c), album: '', source: 'name', score, auto });
  const quiet = p => p.catch(() => []);
  // Сначала быстрые каталоги по всем прочтениям, потом медленные (iTunes — 20 запросов в минуту, MusicBrainz — один в секунду)
  for (const r of rs) for (const who of askNames(r.artist)) {
    if (who && consider(r, await quiet(findDeezer(who, base(r.title))))) return done(best, r, 1, true);
    if (consider(r, await quiet(searchDeezer(`${who} ${r.title}`.trim(), 15)))) return done(best, r, 1, true);
  }
  // Артист не подписан, но в названии есть гость: «Windows (feat. Big Baby Tape)». Ищем у гостя песню с тем же названием и длиной и смотрим, с кем он её записал
  const guest = rs.some(r => r.artist && r.from !== 'swap') ? '' : guestOf(t.title);
  if (guest) for (const r of rs.filter(r => r.duration && !r.artist)) for (const who of askNames(guest)) {
    const c = [...await quiet(findDeezer(who, base(r.title))), ...await quiet(searchDeezer(`${who} ${base(r.title)}`, 15))].find(c => sameTitle(r.title, c.title) && sameVersion(r.title, c.title) && sameArtist(c.artist, who) && Math.abs(r.duration - c.duration) <= 6);
    const all = c ? await quiet(deezerArtists(c.dzId)) : [], main = all.filter(n => !sameArtist(n, guest));
    if (main.length) { const artist = [...main, ...all.filter(n => !main.includes(n))].join(', '); return done({ ...c, artist }, { ...r, artist }, .97, true); }
  }
  // Песня с только что вышедшего альбома: в поиске её ещё нет, а в списке релизов артиста уже есть
  for (const r of rs) if (r.artist && r.from !== 'swap') for (const who of askNames(r.artist).slice(0, 2)) if (consider(r, await quiet(freshTracks(who)))) return done(best, r, 1, true);
  // Артист не подписан, но рядом добавлена пачка песен одного артиста: берём, только если на его новом альбоме есть песня с тем же названием и длиной
  if (!t.artist) for (const who of around) {
    const list = await quiet(freshTracks(who));
    for (const r of rs) { const c = r.duration && !r.artist && list.find(c => sameTitle(r.title, c.title) && sameVersion(r.title, c.title) && Math.abs(r.duration - c.duration) <= 3); if (c) return done(c, { ...r, artist: c.artist }, .97, true); }
  }
  for (const r of rs) for (const who of askNames(r.artist).slice(0, 2)) {
    asked++;
    try { if (consider(r, await lrclib(`${who} ${base(r.title)}`.trim()))) return done(best, r, 1, true); } catch { failed++; }
  }
  for (const r of rs.filter(r => r.from !== 'swap').slice(0, 3)) {
    const text = `${askNames(r.artist)[0]} ${base(r.title)}`.trim();
    for (const store of isLatin(text) ? ['US', 'RU'] : ['RU']) if (consider(r, await quiet(searchItunes(text, 15, store)))) return done(best, r, 1, true);
  }
  for (const r of rs.slice(0, 2)) if (r.artist && consider(r, await quiet(musicbrainz(r)))) return done(best, r, 1, true);
  // Песня та же, но в каталогах нет именно этой версии (slowed, live, ремикс): берём верное написание и оставляем пометку версии
  if (plain) return done(plain.c, plain.r, .95, true);
  if (audd && blob) {
    const r = await audd(blob);
    if (r) return { ...officialName(t, r), album: '', art: r.art || null, preview: r.preview || null, source: 'sound', score: .95, auto: true };
  }
  if ((!best || top < .6) && asked && failed === asked) throw new Error('lrclib недоступен'); // это сбой сервиса, а не «трек не найден»
  if (guest && best && !sameArtist(best.artist, guest)) return null; // другая песня с тем же названием: гостя на ней нет
  return best && top >= .6 ? done(best, own, top, false) : null; // похоже, но не точно — только предлагаем
}
export { sameSong };
