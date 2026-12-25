// Откуда песня: альбом, его автор, год, номер трека и обложка. Как песня называется, решает identify.js, здесь — только релиз.
// Альбом берём из официальных каталогов (Deezer, iTunes), спорное решает дискография MusicBrainz. Всё бесплатно и без ключей.
import { jsonp, searchItunes, dzArt, findDeezer, freshTracks, searchDeezer } from './covers.js';
import { albumKeyOf, albumName, askNames, isReissue, near, rankReleases, sameArtist, sameSong, splitVersion, titleKey } from './names.js';

// ---------- MusicBrainz: не больше запроса в секунду ----------
let mbLast = 0, mbOff = 0;
// Перегружен — это не «ничего не нашлось»: бросаем ошибку busy, и вопрос можно задать позже
const busy = () => Object.assign(new Error('MusicBrainz занят'), { code: 'busy' });
export async function mb(path) {
  if (Date.now() < mbOff) throw busy(); // ответил «слишком часто» — минуту не спрашиваем
  const wait = mbLast + 1100 - Date.now();
  mbLast = Math.max(Date.now(), mbLast + 1100);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  const ask = () => fetch('https://musicbrainz.org/ws/2/' + path + '&fmt=json', { signal: AbortSignal.timeout(15000) });
  let r = await ask();
  if (r.status === 503) { mbLast = Date.now() + 4000; await new Promise(r => setTimeout(r, 4000)); r = await ask(); } // часто отказывает случайно: один раз переспросим
  if (r.status === 503 || r.status === 429) { mbOff = Date.now() + 60000; throw busy(); }
  return r.ok ? r.json() : null;
}
const lucene = s => '"' + String(s).replace(/["\\]/g, ' ') + '"';

const discos = new Map();
const mbKind = g => {
  const more = g['secondary-types'] || [], main = g['primary-type'];
  if (more.some(x => /Compilation|DJ-mix|Mixtape|Interview|Spokenword/.test(x)) && !(more.length === 1 && /Mixtape/.test(more[0]))) return 'compile';
  if (more.includes('Live')) return 'live';
  if (more.includes('Soundtrack')) return 'film';
  if (more.includes('Remix') || more.includes('Demo')) return 'compile';
  return main === 'Album' ? 'album' : main === 'EP' ? 'ep' : main === 'Single' ? 'single' : 'compile';
};
// Что и когда вышло у артиста: ключ альбома → { kind, first }. known — ключи альбомов, по которым узнаём, что это не однофамилец
async function loadDisco(artist, known) {
  const j = await mb(`artist?query=${encodeURIComponent(`artist:${lucene(artist)} OR alias:${lucene(artist)}`)}&limit=5`);
  if (!j) return new Map();
  for (const a of (j.artists || []).filter(x => x.score >= 60).slice(0, 3)) {
    const map = new Map();
    for (let off = 0; off < 300; off += 100) {
      const p = await mb(`release-group?artist=${a.id}&release-group-status=website-default&limit=100&offset=${off}`);
      if (!p) break;
      for (const g of p['release-groups'] || []) {
        const k = albumKeyOf(g.title), v = { kind: mbKind(g), first: g['first-release-date'] || '' }, old = map.get(k);
        if (!old || RANK[v.kind] < RANK[old.kind]) map.set(k, v); // альбом и сингл с одним именем: важнее альбом
      }
      if (off + 100 >= (p['release-group-count'] || 0)) break;
    }
    if (known.some(k => map.has(k))) return map;
  }
  return new Map();
}
const RANK = { album: 0, ep: 1, film: 2, single: 3, live: 4, compile: 5 };
async function discography(artist, known) {
  const k = titleKey(artist);
  if (!discos.has(k)) {
    const p = loadDisco(artist, known);
    discos.set(k, p);
    p.catch(() => discos.delete(k)); // не ответил — спросим в другой раз
    if (discos.size > 60) discos.delete(discos.keys().next().value);
  }
  return discos.get(k);
}

// ---------- карточка альбома Deezer: тип, дата, автор, сколько песен и какая по счёту наша ----------
const cards = new Map();
function card(id) {
  if (!cards.has(id)) {
    // в памяти держим только нужное: ответ с трек-листом бывает и на сто песен
    const p = jsonp(`https://api.deezer.com/album/${id}?x=1`).then(a => a?.id ? { type: a.record_type === 'album' ? '' : a.record_type, total: a.nb_tracks || 0, by: a.artist?.name || '', first: a.release_date || '', fans: a.fans || 0, genre: a.genres?.data?.[0]?.name || '', art: dzArt(a), songs: (a.tracks?.data || []).map(x => x.id) } : null);
    cards.set(id, p); p.then(v => { if (!v) cards.delete(id); });
    if (cards.size > 300) cards.delete(cards.keys().next().value);
  }
  return cards.get(id);
}
async function withCards(list) {
  const byAlbum = new Map();
  for (const c of list) { const k = albumKeyOf(c.album), old = byAlbum.get(k); if (!old || c.album.length < old.album.length || c.album.length === old.album.length && c.rank > old.rank) byAlbum.set(k, c); }
  const out = [];
  for (const c of [...byAlbum.values()].sort((a, b) => b.rank - a.rank).slice(0, 7)) {
    const a = await card(String(c.albumId).slice(2));
    if (!a) { out.push({ ...c, blind: true }); continue; } // карточка не пришла: не знаем, альбом это или сборник
    out.push({ ...c, type: a.type, total: a.total, albumArtist: a.by, first: a.first, fans: a.fans, trackNo: a.songs.indexOf(c.dzId) + 1, genre: a.genre, art: a.art || c.art });
  }
  return out;
}

const cyr = s => /[а-яё]/i.test(s);
const solid = g => !!g && (g.hint || ['album', 'ep', 'film'].includes(g.list[0].kind) || g.s >= 5);

// want: { artist, title, duration, album } — album: подсказка из тега самого файла
export async function findRelease(want) {
  const { artist, title } = want;
  if (!title || !artist) return null;
  const v = splitVersion(title), who = askNames(artist), textFor = a => `${a} ${v.base}${v.tag ? ' ' + v.tag : ''}`, text = textFor(who[0]);
  const same = c => sameSong(want, c, 20), alike = c => sameSong({ ...want, duration: 0 }, c);
  // длина другая (вступление из клипа, обрезанный файл), а песня та же: берём, если точного совпадения нет
  const pick = l => { const exact = l.filter(same); return exact.length ? exact : l.filter(alike); };
  // точный поиск Deezer часто показывает только сингл, обычный — и альбом: спрашиваем оба
  let down = 0, asked = 0;
  const ask = p => { asked++; return p.catch(() => { down++; return []; }); };
  const raw = [];
  for (const a of who) {
    raw.push(...await ask(findDeezer(a, v.base)), ...await ask(searchDeezer(textFor(a), 15)));
    if (raw.some(alike)) break;
  }
  const list = await withCards(pick(raw)), tunes = new Set();
  let ranked = rankReleases(list, want);
  const askItunes = async store => {
    if (tunes.has(store)) return 0;
    tunes.add(store);
    const more = pick(await ask(searchItunes(text, 25, store)));
    list.push(...more.map(c => ({ ...c, total: c.albumTotal, albumArtist: c.albumArtist || c.artist })));
    ranked = rankReleases(list, want);
    return more.length;
  };
  if (!solid(ranked[0])) for (const a of who.slice(0, 2)) { // альбом мог выйти на днях: поиск его ещё не показывает
    const more = pick(await ask(freshTracks(a)));
    if (!more.length) continue;
    raw.push(...more); list.push(...await withCards(more)); ranked = rankReleases(list, want);
    break;
  }
  if (!solid(ranked[0])) { // альбома нет, только сингл или сборник — спросим ещё и iTunes. Русское есть в российском каталоге, остальное — в американском
    for (const store of cyr(artist + title) ? ['RU', 'US'] : ['US', 'RU']) {
      const n = await askItunes(store);
      if (solid(ranked[0]) || n && store === 'RU') break;
    }
  }
  // Песня сразу на нескольких альбомах, и по популярности не ясно, на каком она вышла: спорят сборники без слова «сборник» и переиздания.
  // Кто из них настоящий, знает дискография MusicBrainz. Не ответил — берём лучшее из того, что есть, и помечаем unsure: спросим позже
  let unsure = false;
  const albumLike = g => ['album', 'film', 'ep'].includes(g.list[0].kind);
  if (ranked.length > 1 && !ranked[0].hint && albumLike(ranked[0]) && ranked.some((g, i) => i && albumLike(g) && g.s > ranked[0].s - .55)) {
    const d = await discography(who[0], ranked.map(g => g.key)).catch(() => { unsure = true; return null; });
    if (d?.size) {
      for (const c of list) { const k = d.get(albumKeyOf(c.album)); if (k) { c.kind = k.kind; c.first = k.first || c.first; } else c.unknown = true; }
      ranked = rankReleases(list, want);
    }
  }
  if (list.some(c => c.blind) && !ranked[0]?.hint) unsure = true;
  let best = ranked[0];
  if (!best && down && down === asked) throw new Error('каталоги не отвечают'); // это не «песни нет в каталогах»
  if (!best) return null;
  // Deezer пишет часть русских альбомов латиницей («Gazovaja Ataka»): берём родное написание из российского iTunes
  const native = g => g.list.find(x => cyr(x.title) || cyr(x.album));
  if (cyr(title) && !native(best)) {
    await askItunes('RU');
    const g = ranked.find(x => native(x) && (x.key === best.key || near(x.key, best.key)));
    if (g) best = { ...best, list: [native(g)] };
  }
  const c = { ...best.list[0] }, own = !c.albumArtist || sameArtist(c.albumArtist, artist);
  // песня нашлась только в юбилейном издании — а обычное тоже есть в ответе: имя, обложку и номер берём от него
  if (isReissue(c.album)) { const orig = raw.find(x => !isReissue(x.album) && albumKeyOf(x.album) === best.key && sameArtist(x.artist, artist)); if (orig) { const a = await card(String(orig.albumId).slice(2)); Object.assign(c, { album: orig.album, albumId: orig.albumId, art: orig.art, total: a?.total || c.total, trackNo: 0 }); } }
  const date = list.map(x => x.released || x.first).filter(Boolean).sort()[0] || '';
  // сингл, записанный латиницей, называется так же, как сама песня
  if (cyr(title) && !cyr(c.album) && near(albumKeyOf(c.album), albumKeyOf(title))) c.album = title;
  const res = { title: c.title, artist: c.artist, kind: c.kind, released: best.first && best.first > date ? date : best.first || date, genre: c.genre || list.find(x => x.genre)?.genre || '', art: c.art, from: c.from || 'itunes' };
  // чужой сборник («Хиты лета 2019») — не альбом песни: ни названия, ни обложки оттуда не берём
  if (unsure) res.unsure = true;
  if (c.kind === 'compile' && !own) return { ...res, album: '', art: null };
  return { ...res, album: albumName(c.album), albumArtist: own && c.albumArtist || (c.kind === 'film' ? c.albumArtist : '') || c.artist, albumId: c.albumId || null, albumTotal: c.total || 0, trackNo: c.trackNo || 0 };
}
