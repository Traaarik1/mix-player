// Всё, что можно понять о песне по написанному: чистим имена, отделяем версию (live, slowed, remix…), сравниваем «та же ли это песня».
// Только чистые функции, без сети. Границы слов — свои: \b в JavaScript не видит кириллицу.
import { normKey, soundKey, artistParts } from './wave.js';

const L = '(^|[^\\p{L}\\p{N}])', R = '(?=$|[^\\p{L}\\p{N}])';
const words = src => new RegExp(L + '(?:' + src + ')' + R, 'giu');
const has = src => { const re = new RegExp(L + '(?:' + src + ')' + R, 'iu'); return s => re.test(String(s || '')); };

// ---------- мусор ----------
const SITE = /https?:\/\/\S+|(?:www|t)\.[\w-]+(?:\.\w+)*\/?\S*|@[\w.]+|[\w-]+\.(?:fm|ru|net|com|org|su|cc|io|online|site|pro|info|top|club|xyz|biz|tv|ua|kz|mobi|name|music)(?![\p{L}\p{N}])[^\s)\]]*/giu;
// сильный мусор выдаёт скобку с первого слова, слабый — только если кроме него в скобке ничего нет: «(Music)» — мусор, «(This Is Music)» — название
const strong = has('official|lyrics?|visuali[sz]er|clip|клип|видеоклип|hd|hq|4k|kbps|mp3|flac|wav|скачать|бесплатно|премьера|тикток\\p{L}*|tik ?tok|тик ?ток\\p{L}*|bass ?boosted|mood video|music video');
const WEAK = words('music|музыка|video|видео|audio|аудио|трек|track|новинка|хит|хиты|топ|текст|new|новый|год|года|\\d{2,4}');
const noisy = x => strong(x) || !String(x).replace(WEAK, '$1').replace(WEAK, '$1').replace(/[^\p{L}\p{N}]+/gu, '');
const NOISE_TAIL = words('\\d{2,3} ?kbps|kbps|mp3|flac|скачать|бесплатно|official (?:music )?(?:video|audio)|lyric video|music video|премьера (?:клипа|песни|трека)(?:,? ?20\\d\\d)?');
const PROD = /[([](?:prod|produced|прод)\.?[^)\]]*[)\]]?|\s(?:prod|прод)\.?\s(?:by\s)?.*$/giu;
// то же издание другими словами: на «та ли это песня» не влияет
const EDITION = has('remaster\\p{L}*|ремастер\\p{L}*|explicit|clean|album version|single version|original(?: mix| version)?|radio (?:edit|version|mix)|bonus(?: track)?|deluxe|version|edit|from .*|из .*|ost|soundtrack|саундтрек|\\d{4}');

// ---------- версия записи ----------
const KINDS = [
  ['live', 'live|лайв|концерт\\p{L}*|жив(?:ой|ая|ое|ьём|ьем)|вживую|unplugged'],
  ['acoustic', 'acoustic|акустик\\p{L}*|акустич\\p{L}*'],
  ['sped', 'sped ?up|speed ?up|nightcore|ускорен\\p{L}*'],
  ['slowed', 'slowed(?: down)?|замедлен\\p{L}*|reverb|daycore|chopped'],
  ['inst', 'instrumental|инструментал\\p{L}*|минус(?:овка)?|karaoke|караоке|backing track'],
  ['remix', 'remix|rmx|ремикс|mash ?up|мэшап|мешап|bootleg|flip|rework|refix|club mix|dub mix|vip mix|extended(?: mix)?|mix'],
  ['cover', 'cover|кавер|tribute|made famous by|in the style of'],
  ['demo', 'demo|демо|rehearsals?|репетици\\p{L}*'],
  ['alt', 'taylor.s version|8d(?: audio)?|reprise|orchestral|piano|a ?cappella|акапелла|alternat\\p{L}*'],
].map(([k, src]) => [k, has(src)]);
// без скобок версию узнаём только по однозначным словам в самом конце: «Live Forever» и «Cover Me» — это названия
const TAIL = new RegExp('^(.+?\\S)\\s+((?:\\p{L}+\\s+)?(?:remix|rmx|ремикс|mash ?up|bootleg)|(?:sped ?up|speed ?up|nightcore|slowed)(?:\\s*(?:\\+|&|and|n)?\\s*reverb)?|instrumental|karaoke|караоке)$', 'iu');
const ORIGINAL = has('original mix|radio (?:mix|edit)|album mix');

// «Kosandra (Sped Up) [prod. X] feat. Y» → { base: 'Kosandra', tag: 'Sped Up', kinds: ['sped'] }
export function splitVersion(title) {
  let s = String(title || '').replace(PROD, ' '), tags = [];
  const kindsOf = x => ORIGINAL(x) ? [] : KINDS.filter(([, t]) => t(x)).map(([k]) => k);
  s = s.replace(/[([]([^)\]]*)[)\]]/g, (all, x) => { if (/^\s*(?:feat|ft)\b/i.test(x)) return ' '; if (kindsOf(x).length) { tags.push(x.trim()); return ' '; } return EDITION(x) || noisy(x) ? ' ' : all; });
  s = s.replace(/\s(?:feat|ft)\.?\s.*$/i, ' ').replace(/\s+/g, ' ').trim();
  const dash = /^(.+?\S)\s+[-–—]\s+(.+)$/.exec(s); // «Song - Live at Wembley», «Song - 2011 Remaster»
  if (dash && (kindsOf(dash[2]).length || EDITION(dash[2]))) { if (kindsOf(dash[2]).length) tags.push(dash[2]); s = dash[1]; }
  const tail = TAIL.exec(s);
  if (tail) { s = tail[1]; tags.push(tail[2]); }
  const tag = tags.join(', ');
  return { base: s.replace(/[\s,–—-]+$/, '').trim() || String(title || '').trim(), tag, kinds: [...new Set(kindsOf(tag))].sort() };
}

const key = s => soundKey(normKey(s));
// чей ремикс: «Izzamuzzic Remix» и «Slowed Remix» — разные записи
const remixer = tag => key(String(tag).replace(words('remix|rmx|ремикс|mix|extended|club|edit|version|official|by|от'), ' '));
export function sameVersion(a, b) {
  const x = splitVersion(a), y = splitVersion(b);
  if (x.kinds.join() !== y.kinds.join()) return false;
  if (!x.kinds.includes('remix')) return true;
  const p = remixer(x.tag), q = remixer(y.tag);
  return p === q || !!p && !!q && (p.includes(q) || q.includes(p)); // «(ремикс)» без имени — ещё не «Too Happy House Mix»
}

// ---------- сравнение ----------
export function near(a, b) { // одна опечатка в длинном слове
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false;
  let i = 0, j = 0, miss = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++miss > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return miss + (a.length - i) + (b.length - j) <= 1;
}
export const titleKey = title => key(splitVersion(title).base);
export function sameTitle(a, b) {
  const x = titleKey(a), y = titleKey(b);
  return !!x && (x === y || near(x, y) && x.replace(/\D/g, '') === y.replace(/\D/g, ''));
}
const ROLE = /^(?:the|группа|гр|виа|dj|mc|мс)\s+/i;
const NAMES = /\s+(?:и|and|vs|with|x|х)\s+/i;
// все имена из строки «A, B & C feat. D»
export function namesOf(artist) {
  const out = new Map();
  for (const p of artistParts(artist)) for (const n of [p.name, ...String(p.name).split(NAMES)]) { const k = key(n.replace(ROLE, '')); if (k && !out.has(k)) out.set(k, n.trim()); }
  return out;
}
// Кого вписывать в поиск: на «Aarne, Toxi$, Big Baby Tape» каталоги не отвечают, песня записана на одного из них. Дуэт («HammAli & Navai») сначала ищем целиком
export function askNames(artist) {
  const full = String(artist || ''), one = [...namesOf(full).values()].filter(n => n !== full).slice(0, 2);
  return /[,;]/.test(full) ? [...one, full] : [full, ...one];
}
// Гости, подписанные в самом названии: «Windows (feat. Big Baby Tape)» → «Big Baby Tape». Если артист не указан, это единственная зацепка
export const guestOf = title => cleanTag(/(?:^|[\s([])(?:feat|ft)\.?\s+([^)\]]+)/i.exec(String(title || ''))?.[1] || '');
// «Гуф» в базах бывает подписан «Guf», а поиск там буквы не переводит: для запроса пишем имя латиницей. null, если переводить нечего
const LAT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i', ї: 'i', є: 'e', ґ: 'g' };
export const toLatin = s => { const a = String(s || ''), b = a.toLowerCase().replace(/[а-яёіїєґ]/g, c => LAT[c]); return b === a.toLowerCase() ? null : b; };
export function sameArtist(a, b) {
  const x = [...namesOf(a).keys()], y = [...namesOf(b).keys()];
  if (x.some(p => y.some(q => p === q || near(p, q)))) return true;
  const p = glued(a), q = glued(b); // «Yung Trappa ЛСП» и «YUNG TRAPPA feat. ЛСП»: те же имена, только без разделителя
  return !!p && p === q;
}
const glued = s => key(String(s || '').replace(/(^|\s)(?:feat|ft)\.?(?=\s)|[,;&/]/gi, ' '));
// Та же запись: название, хотя бы один артист, та же версия и (если известна) близкая длительность
export function sameSong(a, b, gap = 12) {
  return sameTitle(a.title, b.title) && sameArtist(a.artist, b.artist) && sameVersion(a.title, b.title)
    && !(a.duration && b.duration && Math.abs(a.duration - b.duration) > gap);
}

// ---------- чистка имён ----------
const brackets = s => s.replace(/[([]([^)\]]*)[)\]]/g, (all, x) => !splitVersion(`x (${x})`).kinds.length && noisy(x) ? ' ' : all);
const tidy = s => s.replace(/[([{]\s*[)\]}]|[([{]\s*$/g, ' ').replace(/\s+/g, ' ').replace(/^[\s|/\-–—•·.,_]+|[\s|/\-–—•·,_]+$/g, '').trim();

// Имя файла без мусора, который дописывают каналы и сайты
export function cleanName(s) {
  let x = String(s || '').replace(/\.(mp3|m4a|aac|flac|wav|ogg|opus)$/i, '').replace(/[_+]/g, ' ').replace(SITE, ' ').replace(PROD, ' ');
  x = brackets(x).replace(NOISE_TAIL, '$1');
  x = x.replace(/^\s*(?:\d{1,3}\s*[.\-_)]\s*(?=\S)|0\d\s+(?=\p{L}))/u, '');
  return tidy(x);
}
// Реклама каналов внутри названия и артиста: «Трек [@newcloudrl]», «Артист | t.me/канал»
export function cleanTag(s) {
  let x = String(s || '').replace(/[([{][^)\]}]*(?:@|t\.me|telegram|телеграм|vk\.com|\.ru|\.com)[^)\]}]*[)\]}]?/gi, ' ').replace(SITE, ' ');
  return tidy(brackets(x).replace(NOISE_TAIL, '$1'));
}
// Несколько артистов в теге пишут через «/», «;» или нулевой байт: «Aarne/Toxi$» → «Aarne, Toxi$». Короткие куски — это одно имя: AC/DC
export const joinArtists = s => String(s || '').split(/\s*[;\0|•\\]\s*/).flatMap(p => /^[^/]{3,}(?:\/[^/]{3,})+$/.test(p) ? p.split('/') : [p]).map(p => p.trim()).filter(Boolean).join(', ');
// Альбом, вписанный в скобки у артиста: «Кузнецкий Сквад (Кузнецкий Тейп)». Без явного слова не трогаем: в скобках бывает и второй артист
const ALBUMISH = has('\\p{L}*тейп|mixtape|альбом|album|ep|lp');
export function splitArtist(s) {
  let album = '';
  const bare = cleanTag(s).replace(/\s*[([]([^)\]]+)[)\]]\s*$/, (all, x) => { if (!ALBUMISH(x)) return all; album = x.replace(/^\s*(?:альбом|album)\s*:?\s*/i, '').trim(); return ''; });
  const seen = new Set(), names = joinArtists(bare).split(', ').filter(n => { const k = key(n); if (k && seen.has(k)) return false; seen.add(k); return true; });
  return { artist: names.join(', '), album };
}
export const cleanArtist = s => splitArtist(s).artist;
// Название без номера трека («7.Рич Форевер 2»), без артиста, который уже подписан рядом, и без гостя, который уже есть среди артистов
export function cleanTitle(title, artist = '') {
  const was = cleanTag(title) || String(title || '').trim();
  let s = was.replace(/^\d{1,2}\s*[.)]\s*(?=\p{L}{2})/u, '').replace(/^0\d\s+[-–—]\s+(?=\p{L})/u, '');
  if (!artist) return s || was;
  const d = /^(.+?\S)\s+[-–—]\s+(\S.*)$/.exec(s);
  if (d && [...namesOf(d[1]).keys()].every(k => [...namesOf(artist).keys()].includes(k)) && !splitVersion('x (' + d[2] + ')').kinds.length) s = d[2];
  s = s.replace(/\s*[([]\s*(?:feat|ft)\.?\s+([^)\]]+)[)\]]/i, (all, x) => artistParts(x).length && artistParts(x).every(p => sameArtist(p.name, artist)) ? '' : all).trim();
  return s || was;
}
// «01. Кино - Группа крови (muzmo.ru).mp3» → { artist: 'Кино', title: 'Группа крови' }
export function parseFileName(name) {
  const raw = String(name || '').replace(/\.[^.]{1,5}$/, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const base = cleanName(raw) || raw, parts = base.split(/\s+[-–—]\s+/);
  return parts.length > 1 ? { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() } : { artist: '', title: base };
}

const JUNK_WORD = new Set(['track', 'audio', 'music', 'song', 'voice', 'unknown', 'new', 'file', 'трек', 'аудио', 'музыка', 'песня', 'неизвестен', 'неизвестный', 'исполнитель', 'artist', 'album', 'альбом']);
// track_0042, audio_2024-01-05: искать по такому имени бессмысленно
export const isJunkName = s => !(s || '').toLowerCase().split(/[^\p{L}]+/u).filter(w => w && !JUNK_WORD.has(w)).length;

const isCyr = x => /[а-яё]/i.test(x);
// Как записать песню, которую нашли в каталоге: пишем как в каталоге, но не теряем того, что знал файл, —
// второго артиста, пометку версии и кириллицу («Сектор Газа», а не «Sektor Gaza»)
export function officialName(own, c) {
  const v = splitVersion(own.title), cv = splitVersion(c.title);
  let title = String(c.title || '').replace(PROD, ' ').replace(/\s+/g, ' ').trim();
  title = title.replace(/\s*[([]([^)\]]*)[)\]]/g, (all, x) => noisy(x) && !cv.tag.includes(x.trim()) ? '' : all).trim() || c.title;
  title = title.replace(/\s*[([](?:[^)\]]*\b(?:remaster\w*|explicit|album version|single version|original mix)\b[^)\]]*)[)\]]/gi, '').replace(/\s+[-–—]\s+(?:\d{4}\s+)?(?:digital\s+)?remaster\w*(?:\s+(?:version|\d{4}))*$/i, '').trim() || c.title;
  const same = x => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), mineT = cleanTag(own.title);
  if (isCyr(v.base) && !isCyr(cv.base) && sameTitle(own.title, c.title) || same(mineT) === same(title) && /\p{Lu}/u.test(mineT) && /\p{Ll}/u.test(mineT)) title = mineT;
  else if (v.kinds.length && !cv.kinds.length) title = `${cv.base} (${v.tag})`;
  // гость, подписанный в файле, а в каталоге пропущенный: «На мазе (feat. kizaru)»
  const guest = mineT.match(/[([]\s*(?:feat|ft)\.?\s+([^)\]]+)[)\]]/i);
  if (guest && !/\b(?:feat|ft)\b/i.test(title) && !artistParts(guest[1]).every(p => sameArtist(p.name, c.artist))) title += ' ' + guest[0];
  const mine = own.artist ? cleanTag(own.artist) : '';
  if (!mine || !sameArtist(mine, c.artist)) return { title, artist: c.artist };
  const theirs = [...namesOf(c.artist).keys()], lost = [...namesOf(mine).keys()].some(k => !theirs.some(q => q === k || near(q, k)));
  const keep = isCyr(mine) && !isCyr(c.artist) || !isCyr(mine) && isCyr(c.artist) && isCyr(own.title) // в каталоге записано латиницей, или артист нарочно пишет себя так: t.A.T.u.
    || lost && sameTitle(own.title, c.title) && artistParts(mine).length > artistParts(c.artist).length // в файле указаны все участники
    || mine.toLowerCase() === c.artist.toLowerCase() && mine !== mine.toLowerCase(); // разница только в больших буквах: MACAN, а не Macan
  return { title, artist: keep ? mine : c.artist };
}

// ---------- альбомы ----------
// «After Hours (Deluxe)», «After Hours [Explicit]» и «After Hours - Single» → один ключ
export function albumKeyOf(name) {
  const bare = String(name || '').replace(/\s+[-–—]\s+(?:single|ep|сингл)$/i, '')
    .replace(/\s*[([][^)\]]*(?:deluxe|remaster|edition|expanded|explicit|clean|bonus|anniversary|version|издани|ремастер|feat|ft\.|prod)[^)\]]*[)\]]/giu, ' ')
    .replace(/\s+[-–—]\s+(?:deluxe|remaster|expanded|\d+(?:th|st|nd|rd) anniversary).*$/i, ' ');
  return key(bare.replace(/[()[\]]/g, ' ')) || key(name);
}
export const albumName = name => String(name || '').replace(/\s+[-–—]\s+(?:Single|EP)$/i, '').replace(/\s*[([](?:Explicit|Clean|(?:\d{4} )?(?:Digital )?Remaster(?:ed)?(?: Version| Edition)?(?: \d{4})?)[)\]]/gi, '').trim();

const COMPILE = has('greatest hits|the best|best of|very best|the hits|hits|лучш(?:ее|ие)|сборник|коллекци\\p{L}*|platinum collection|anthology|антологи\\p{L}*|essentials?|the singles|the highlights|избранн\\p{L}*|хит(?:ы|ов)|новинки|playlist|плейлист|полное собрание|полная дискография|box ?set|megamix|главные песни|top \\d+|\\d+ (?:hits|songs|хитов|песен)|tribute|workout|чарт|now that.s');
// эти слова бывают и у обычных альбомов: сборник — только если песен много
const MAYBE = has('collection|platinum|gold|highlights|легенд[аы]|выпуск|золот\\p{L}*|vol\\.? ?\\d+|volume \\d+|party|radio|радио|classics?|immortal|ultimate|complete');
const FILM = has('cast recording|soundtrack|саундтрек|ost|motion picture|original score|music from|songs from|из (?:фильма|сериала)|к фильму|музыка к');
const LIVE = has('live|unplugged|концерт\\p{L}*|in concert|tour|вживую|live at');
const VARIOUS = /^(?:various artists?|разные (?:артисты|исполнители)|verschiedene|va|сборник)/i;
const TRASH = /youtube|flac|mp3|kbps|\.(?:ru|com|net|org)\b|t\.me|vk\.|@|unnamed|unknown|неизвест|untitled|single$|^music$|^музыка$|^telegram|^russian$|official (?:music )?video|soundcloud|spotify|сайт/i;
export const trashAlbum = (name, artist = '') => { const s = cleanTag(name); return !s || TRASH.test(s) || !!artist && key(s) === key(artist) && /[«»"]|^\s*группа/i.test(name); };

// Что это за релиз: 'album' | 'ep' | 'single' | 'film' | 'compile' | 'live'
export function albumKind(c) {
  const name = c.album || '', type = String(c.type || '').toLowerCase();
  if (VARIOUS.test(c.albumArtist || '')) return FILM(name) ? 'film' : 'compile';
  if (type.startsWith('compil') || (c.total || 0) > 40 && !isReissue(name)) return 'compile';
  if (/\s[-–—]\s+single$/i.test(name) || type === 'single') return 'single';
  if (/\s[-–—]\s+ep$/i.test(name) || type === 'ep') return 'ep';
  if (FILM(name)) return 'film';
  if (COMPILE(name) || (c.total || 0) > 15 && MAYBE(name)) return 'compile';
  if (LIVE(name)) return 'live';
  if (c.total && c.total <= 3) return 'single';
  return 'album';
}
const TIER = { album: 5, ep: 4, film: 3.5, single: 3, live: 2, compile: 1 };
const REISSUE = /deluxe|remaster|expanded|anniversary|bonus|edition|издани|ремастер|explicit/i;
export const isReissue = name => REISSUE.test(name || '');

// Из всех релизов одной записи выбираем тот, где песня вышла на самом деле: студийный альбом важнее сингла, сборник — в последнюю очередь.
// Среди альбомов решает популярность: даты в каталогах — это часто даты переизданий («Sehnsucht» 1997 года там 2018-го).
// want: { title, artist, duration, album } — album здесь подсказка из самого файла
export function rankReleases(list, want = {}) {
  const hint = want.album && !trashAlbum(want.album, want.artist) ? albumKeyOf(want.album) : '';
  const wantLive = splitVersion(want.title || '').kinds.includes('live');
  const max = f => Math.max(1, ...list.map(c => c[f] || 0)), maxRank = max('rank'), maxFans = max('fans');
  const groups = new Map(); // «After Hours» и «After Hours (Deluxe)» — один альбом
  for (const c of list) {
    if (!c.album) continue;
    const k = albumKeyOf(c.album), kind = c.kind || albumKind(c);
    const pop = c.rank ? (c.rank / maxRank + (c.fans ?? 0) / maxFans) / 2 : .5;
    let s = (kind === 'live' && wantLive ? 5.5 : TIER[kind]) + pop;
    const guest = !!c.albumArtist && !sameArtist(c.albumArtist, want.artist || c.artist), told = !!hint && k === hint && kind !== 'single' && !(kind === 'compile' && guest);
    if (told) s += 5; // так записано в самом файле, и каталог это подтверждает
    if (!c.kind && kind === 'album' && c.rank && pop < .12) s -= 3.6; // «альбом», о котором никто не знает, рядом с хитами — самодельный сборник
    if (c.unknown) s -= 1.2; // в официальной дискографии такого нет
    if (guest && !VARIOUS.test(c.albumArtist)) s -= 1.5;
    if ((c.total || 0) > 18) s -= .1;
    const gap = want.duration && c.duration ? Math.abs(want.duration - c.duration) : 0;
    if (gap > 4) s -= Math.min(1.4, gap / 15);
    const g = groups.get(k) || groups.set(k, { key: k, s: -9, first: '', hint: false, list: [] }).get(k);
    if (told) g.hint = true;
    g.list.push({ ...c, kind }); g.s = Math.max(g.s, s);
    if (c.first && (!g.first || c.first < g.first)) g.first = c.first;
  }
  const out = [...groups.values()], kindOf = g => g.list[0].kind;
  for (const kind of new Set(out.map(kindOf))) { // самый ранний из альбомов — ещё один довод в его пользу
    const same = out.filter(g => kindOf(g) === kind && g.first).sort((x, y) => x.first.localeCompare(y.first));
    if (same.length > 1 && same[0].first.slice(0, 4) < same[1].first.slice(0, 4)) same[0].s += .15;
  }
  // внутри альбома: обычное издание раньше переизданий, с номером в каталоге — раньше безымянных
  for (const g of out) g.list.sort((x, y) => isReissue(x.album) - isReissue(y.album) || !!y.albumId - !!x.albumId || (y.rank || 0) - (x.rank || 0));
  return out.sort((x, y) => y.s - x.s);
}
