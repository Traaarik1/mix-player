// Альбом у трека: какие треки складываются в один альбом и как записать найденный релиз. Без сети и без экрана.
import { artistParts, normKey, soundKey } from './wave.js';
import { albumKeyOf, albumKind, cleanTag, isReissue, trashAlbum } from './names.js';

export const ALBUM_V = 1; // повысить — и Mix ещё раз проверит альбомы у всей библиотеки
const DAY = 864e5;
export const ALBUM_FIELDS = ['albumArtist', 'albumId', 'albumTotal', 'trackNo'];

// ---------- один альбом — одна группа ----------
const VARIOUS = '*'; // саундтрек или сборник разных артистов
const isVarious = a => !!String(a || '').trim() && !artistParts(a).length;
const memo = new WeakMap();
// { name, who, lead }: название без «(Deluxe)», все артисты и главный из них. Считается один раз, пока подпись не изменится
function parts(t) {
  const sig = [t.album, t.albumArtist, t.artist].join('\n'), old = memo.get(t);
  if (old?.sig === sig) return old;
  const by = t.albumArtist || t.artist, who = isVarious(by) ? [VARIOUS] : [...new Set([...artistParts(by), ...artistParts(t.artist)].map(p => soundKey(p.key)))];
  const v = { sig, name: t.album ? albumKeyOf(t.album) : '', who, lead: who[0] || '' };
  memo.set(t, v);
  return v;
}
const top = (list, better = () => 0) => { const m = new Map(); for (const x of list) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || better(a[0], b[0]))[0]?.[0]; };

// Альбомы библиотеки: { key, name, artist, ids, total, albumId, list }. Издания «Deluxe» и обычное — один альбом,
// треки с гостями попадают в альбом хозяина, одноимённые альбомы разных артистов не смешиваются
export function groupAlbums(list) {
  const byName = new Map(), out = [];
  for (const t of list) {
    if (!t?.album || t.previewOnly) continue;
    const p = parts(t), same = byName.get(p.name) || byName.set(p.name, []).get(p.name);
    let g = same.find(g => p.who.length ? p.who.some(w => g.who.has(w)) : !g.who.size);
    if (!g) { g = { who: new Set(), list: [], base: p.name }; same.push(g); out.push(g); }
    for (const w of p.who) g.who.add(w);
    g.list.push(t);
  }
  for (const g of out) {
    g.ids = g.list.map(t => t.id);
    g.name = top(g.list.map(t => t.album), (a, b) => isReissue(a) - isReissue(b) || a.length - b.length);
    const by = top(g.list.map(t => t.albumArtist), (a, b) => a.length - b.length);
    g.artist = isVarious(by) ? 'Разные артисты' : by || g.list.map(t => t.artist || '').sort((a, b) => a.length - b.length)[0];
    g.albumId = top(g.list.map(t => t.albumId)) || null;
    g.total = Math.max(0, ...g.list.filter(t => !g.albumId || t.albumId === g.albumId).map(t => t.albumTotal || 0));
    g.key = 'n' + (isVarious(by) ? VARIOUS : soundKey(artistParts(g.artist)[0]?.key || '')) + '|' + g.base;
  }
  return out;
}
// Ключ из тир-листа или старой ссылки: сначала точный, потом по номеру альбома («i123») или по названию и артисту («nкино|группа крови»)
export function findAlbum(groups, key) {
  const exact = groups.find(g => g.key === key);
  if (exact || !key) return exact || null;
  if (key[0] === 'i') return groups.find(g => g.list.some(t => 'i' + t.albumId === key)) || null;
  const [lead, ...rest] = key.slice(1).split('|'), name = soundKey(rest.join('|')), who = lead === VARIOUS ? VARIOUS : soundKey(lead);
  return groups.find(g => g.base === name && (g.who.has(who) || !who)) || null;
}

// ---------- запись найденного релиза ----------
export function clearAlbum(t) {
  for (const k of [...ALBUM_FIELDS, 'genre', 'released', 'albumV', 'albumNext', 'albumBy', 'albumHint', 'albumNear']) delete t[k];
  t.album = '';
}
// Альбом из тегов файла. Мусор («muzmo.ru», «Unknown», «2019», имя артиста) подсказкой не считаем
export function tagAlbumOf(tags, t = {}) {
  const s = cleanTag(tags?.album || ''), k = normKey(s);
  if (!s || trashAlbum(s, t.artist || tags.artist) || !/\p{L}/u.test(s) || artistParts(tags.artist || t.artist).some(p => p.key === k)) return '';
  return s;
}
export const needsAlbum = (t, now = Date.now()) => t.albumV !== ALBUM_V || !!t.albumNext && now > t.albumNext;

// rel — ответ findRelease или null, если песни нет ни в одном каталоге. Возвращает true, если альбом стал другим: тогда нужна и другая обложка
// Дата в каталоге часто от переиздания («Группа крови» — 2018): из известных берём самую раннюю, при одном годе — более подробную
const earliest = (...dates) => dates.filter(d => /^(19|20)\d\d/.test(d || '')).sort((a, b) => a.slice(0, 4).localeCompare(b.slice(0, 4)) || b.length - a.length || a.localeCompare(b))[0];
export function applyRelease(t, rel, now = Date.now()) {
  const was = albumKeyOf(t.album), mine = t.albumBy === 'manual' || t.albumBy === 'sync'; // записан человеком или пришёл с другого устройства
  // что известно без каталога: ответ другого устройства, тег файла. Имя песни и «Артист - Песня» — не альбом
  const own = [t.title, `${t.artist} ${t.title}`].map(albumKeyOf);
  const told = [t.albumHint, t.tagAlbum, t.albumNear].find(a => a && !trashAlbum(a, t.artist) && albumKind({ album: a }) !== 'compile' && !own.includes(albumKeyOf(a))) || '';
  t.albumV = ALBUM_V; for (const k of ['albumNext', 'albumHint', 'albumNear']) delete t[k];
  if (rel?.unsure) t.albumNext = now + DAY / 4; // спорный случай, а справочник был занят
  const young = now - (t.addedAt || 0) < 45 * DAY; // недавно добавленное часто только что вышло
  if (!rel) t.albumNext = now + (young ? 1 : 14) * DAY; // каталоги пополняются
  else if (young && !rel.unsure && rel.kind === 'single' && now - Date.parse(rel.released || 0) < 60 * DAY) t.albumNext = now + 3 * DAY; // пока сингл, а скоро может выйти альбом
  if (rel?.genre) t.genre = genreOf(rel.genre);
  if (rel?.released) t.released = earliest(t.released, rel.released) || rel.released;
  let name = rel?.album || '';
  if (mine) name = t.album;
  else if (told && (!name || ['single', 'compile'].includes(rel.kind))) name = told; // в каталоге только сингл или сборник, а файл знает альбом
  else if (!rel && t.album && !trashAlbum(t.album, t.artist) && !own.includes(albumKeyOf(t.album))) name = t.album; // проверить не по чему — оставляем, как было
  const found = !!rel?.album && albumKeyOf(name) === albumKeyOf(rel.album);
  if (rel || name !== t.album) for (const k of ALBUM_FIELDS) delete t[k]; // каталог промолчал, а альбом прежний: что знали о нём, не забываем
  t.album = name;
  if (found) { t.albumArtist = rel.albumArtist || ''; t.albumId = rel.albumId || null; t.albumTotal = rel.albumTotal || 0; t.trackNo = rel.trackNo || 0; }
  return albumKeyOf(t.album) !== was;
}

// ---------- жанры: у iTunes и Deezer они называются по-разному ----------
const GENRES = [
  ['Рэп и хип-хоп', /rap|hip.?hop|хип.?хоп|рэп|trap|drill|grime/i],
  ['Шансон', /шансон|chanson/i],
  ['Саундтреки', /soundtrack|саундтрек|films|фильм|телепрограмм|tv|score/i],
  ['Детская музыка', /kids|children|детск/i],
  ['Метал', /metal|метал|hardcore|хардкор/i],
  ['R&B и соул', /r&b|rnb|soul|соул|funk|фанк/i],
  ['Электроника', /electro|электр|house|хаус|techno|техно|idm|dub|drum|ambient|trance|dance|танцевальн|garage|industrial|индастриал/i],
  ['Инди и альтернатива', /indie|инди|alternativ|альтернатив|new wave|новая волна/i],
  ['Рок', /rock|рок|punk|панк|grunge|гранж/i],
  ['Джаз и блюз', /jazz|джаз|blues|блюз/i],
  ['Классика', /classic|классич|классика|instrumental|инструментал/i],
  ['Регги', /reggae|регги|ska\b/i],
  ['Фолк', /folk|фолк|country|кантри|songwriter|авторы-исполнители/i],
  ['Латино', /latin|латин|brazil|бразил/i],
  ['Поп', /pop|поп|vocal/i],
];
export const genreOf = name => (GENRES.find(([, re]) => re.test(name || '')) || [name || ''])[0];
