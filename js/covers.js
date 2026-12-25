// Поиск по каталогу iTunes (бесплатно, без ключа): обложки, правильные названия, альбомы.
import { normKey, soundKey } from './wave.js';
export const norm = s => (s || '').toLowerCase().replace(/ё/g, 'е').replace(/\(.*?\)|\[.*?\]|feat\..*$|ft\..*$/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

let last = 0;
const GAP = 3200; // iTunes позволяет ~20 запросов в минуту
async function throttle() {
  const wait = last + GAP - Date.now();
  last = Math.max(Date.now(), last + GAP);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
}

// country важен: в американском каталоге русская музыка записана латиницей или её нет вовсе
export async function searchItunes(term, limit = 10, country = 'RU') {
  await throttle();
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=${limit}&country=${country}`;
  let r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (r.status === 403 || r.status === 429) { // превысили лимит — ждём и пробуем ещё раз
    last = Date.now() + 60000;
    await new Promise(res => setTimeout(res, 60000));
    r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  }
  if (!r.ok) throw new Error('itunes ' + r.status);
  const { results = [] } = await r.json();
  return results.filter(x => x.trackName).map(x => ({
    title: x.trackName, artist: x.artistName, album: x.collectionName || '',
    art: x.artworkUrl100?.replace('100x100bb', '600x600bb') || null,
    duration: (x.trackTimeMillis || 0) / 1000, preview: x.previewUrl || null, albumArtist: x.collectionArtistName || '', released: x.releaseDate?.slice(0, 10) || '', genre: x.primaryGenreName || '', albumId: x.collectionId || null, albumTotal: x.trackCount || 0, trackNo: x.trackNumber || 0,
  }));
}

// Deezer: бесплатно, без ключа, много русской музыки. Браузеру он отвечает только через JSONP.
// Лимит — 50 запросов за 5 секунд, общий на все экраны. Ответ «слишком часто» — это не «не найдено»: ждём и спрашиваем ещё раз
let dzSeq = 0, dzNext = 0;
export async function jsonp(url) {
  for (let n = 0; ; n++) {
    const at = Math.max(Date.now(), dzNext); dzNext = at + 110;
    if (at > Date.now()) await new Promise(r => setTimeout(r, at - Date.now()));
    const j = await jsonpOnce(url);
    if (j?.error?.code !== 4 || n > 1) return j;
    dzNext = Date.now() + 5000;
  }
}
function jsonpOnce(url) {
  if (typeof document === 'undefined') return Promise.resolve(null);
  return new Promise(res => {
    const cb = '__dz' + (++dzSeq), s = document.createElement('script');
    const done = v => { clearTimeout(tm); delete globalThis[cb]; s.remove(); res(v); };
    // ответ может прийти и после таймаута: оставляем пустой приёмник, иначе опоздавший скрипт упадёт с ошибкой
    const tm = setTimeout(() => { globalThis[cb] = () => { delete globalThis[cb]; }; s.remove(); res(null); }, 8000);
    globalThis[cb] = done; s.onerror = () => done(null);
    s.src = url + '&output=jsonp&callback=' + cb;
    document.head.appendChild(s);
  });
}
// Авторы по запросу (Deezer): имя и фото
export async function searchArtists(term, limit = 6) {
  const j = await jsonp(`https://api.deezer.com/search/artist?q=${encodeURIComponent(term)}&limit=${limit}`);
  return (j?.data || []).filter(x => x.name).map(x => ({ name: x.name, pic: x.picture_medium || null, fans: x.nb_fan || 0 }));
}
export async function searchDeezer(term, limit = 10) {
  const j = await jsonp(`https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=${limit}`);
  if (!j || j.error) throw new Error('deezer не ответил'); // «нет связи», «слишком часто» и «ничего не нашлось» — разные вещи
  return (j.data || []).filter(x => x.title && x.artist?.name).map(x => ({
    title: x.title, artist: x.artist.name, album: x.album?.title || '', dzId: x.id, rank: x.rank || 0,
    art: dzArt(x.album), duration: x.duration || 0, preview: x.preview || null, released: '', genre: '', albumId: x.album?.id ? 'dz' + x.album.id : null, albumTotal: 0, trackNo: 0, from: 'deezer',
  }));
}
// У только что вышедших альбомов ссылки на обложку ещё пустые, а сама картинка уже есть: собираем адрес из её номера
export const dzArt = a => a?.cover_xl || a?.cover_big || (/^[0-9a-f]{32}$/.test(a?.md5_image || '') ? `https://cdn-images.dzcdn.net/images/cover/${a.md5_image}/1000x1000-000000-80-0-0.jpg` : null);
// Песни с новых релизов артиста. Поиск Deezer показывает свежий альбом только через несколько дней, а в списке альбомов артиста он есть сразу
const freshMemo = new Map();
export function freshTracks(artist, days = 120) {
  const k = nk(artist), old = freshMemo.get(k);
  if (!k) return Promise.resolve([]);
  if (old && Date.now() - old.at < 36e5) return old.p;
  const p = loadFresh(artist, k, days);
  freshMemo.set(k, { at: Date.now(), p }); p.catch(() => freshMemo.delete(k));
  if (freshMemo.size > 200) freshMemo.delete(freshMemo.keys().next().value);
  return p;
}
async function loadFresh(artist, k, days) {
  const need = j => { if (!j || j.error) throw new Error('deezer не ответил'); return j.data || []; };
  const who = need(await jsonp(`https://api.deezer.com/search/artist?q=${encodeURIComponent(artist)}&limit=10`)).filter(x => nk(x.name) === k).sort((a, b) => (b.nb_fan || 0) - (a.nb_fan || 0)).slice(0, 2);
  const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10), out = [];
  for (const a of who) {
    // сначала альбомы, потом синглы, новые раньше: песню ищем на альбоме, а не на сингле с него
    const fresh = need(await jsonp(`https://api.deezer.com/artist/${a.id}/albums?limit=100`)).filter(x => x.release_date >= from).sort((x, y) => (x.record_type === 'single') - (y.record_type === 'single') || (x.release_date < y.release_date ? 1 : -1)).slice(0, 6);
    for (const al of fresh) for (const x of need(await jsonp(`https://api.deezer.com/album/${al.id}/tracks?limit=100`))) out.push({
      title: x.title, artist: x.artist?.name || a.name, album: al.title, dzId: x.id, rank: x.rank || 0, art: dzArt(al), duration: x.duration || 0, preview: x.preview || null, released: al.release_date, genre: '', albumId: 'dz' + al.id, albumTotal: 0, trackNo: 0, from: 'deezer',
    });
  }
  return out;
}
// Точный поиск: артист и название по отдельности
export const findDeezer = (artist, title, limit = 25) => searchDeezer(`artist:"${String(artist).replace(/"/g, ' ')}" track:"${String(title).replace(/"/g, ' ')}"`, limit);

// Все, кто записан на песне: в поиске Deezer виден только первый
export const deezerArtists = async id => ((await jsonp(`https://api.deezer.com/track/${id}?x=1`))?.contributors || []).map(x => x.name).filter(Boolean);

// Весь трек-лист альбома: чтобы показать, каких песен не хватает
async function deezerAlbum(id) {
  const a = await jsonp(`https://api.deezer.com/album/${id}?x=1`);
  return (a?.tracks?.data || []).map((x, i) => ({
    title: x.title, artist: x.artist?.name || a.artist?.name || '', album: a.title || '', trackNo: i + 1,
    art: dzArt(a), preview: x.preview || null, duration: x.duration || 0,
  }));
}
export async function albumTracks(albumId) {
  if (String(albumId).startsWith('dz')) return deezerAlbum(String(albumId).slice(2));
  for (const country of ['RU', 'US']) {
    await throttle();
    const r = await fetch(`https://itunes.apple.com/lookup?id=${albumId}&entity=song&country=${country}`).catch(() => null);
    if (!r?.ok) continue;
    const { results = [] } = await r.json();
    const songs = results.filter(x => x.wrapperType === 'track').map(x => ({
      title: x.trackName, artist: x.artistName, album: x.collectionName || '', trackNo: x.trackNumber || 0,
      art: x.artworkUrl100?.replace('100x100bb', '600x600bb') || null, preview: x.previewUrl || null, duration: (x.trackTimeMillis || 0) / 1000,
    }));
    if (songs.length) return songs.sort((a, b) => a.trackNo - b.trackNo);
  }
  return [];
}

// Дискография артиста: его альбомы и песни из каталога iTunes
const nk = s => soundKey(normKey(s)); // Кизару = kizaru = KIZARU
// Самые популярные песни артиста (Deezer)
export async function artistTop(dzId, limit = 10) {
  const j = await jsonp(`https://api.deezer.com/artist/${dzId}/top?limit=${limit}`);
  return (j?.data || []).map(x => ({ title: x.title, artist: x.artist?.name || '', album: x.album?.title || '', art: dzArt(x.album), preview: x.preview || null, duration: x.duration || 0 }));
}
// Похожие артисты (Deezer)
export async function artistRelated(dzId, limit = 12) {
  const j = await jsonp(`https://api.deezer.com/artist/${dzId}/related?limit=${limit}`);
  return (j?.data || []).map(x => ({ name: x.name, pic: x.picture_medium || null }));
}
// Похожие песни через Deezer: похожие артисты → их популярное (у всех есть 30-секундный фрагмент)
export async function deezerSimilarTracks(name, { related = 5, per = 3 } = {}) {
  const s = await jsonp(`https://api.deezer.com/search/artist?q=${encodeURIComponent(name)}&limit=3`);
  const a = (s?.data || []).find(x => nk(x.name) === nk(name)); if (!a) return [];
  const rel = await jsonp(`https://api.deezer.com/artist/${a.id}/related?limit=${related}`);
  const out = [];
  for (const r of rel?.data || []) {
    const top = await jsonp(`https://api.deezer.com/artist/${r.id}/top?limit=${per}`);
    for (const x of top?.data || []) if (x.preview) out.push({ title: x.title, artist: x.artist?.name || r.name, album: x.album?.title || '', art: x.album?.cover_xl || null, preview: x.preview, previewUrl: x.preview, because: 'похоже на ' + a.name, seed: a.name, duration: x.duration || 0 });
  }
  return out;
}
const clean = s => nk(String(s || '').replace(/\s*[([].*?[)\]]/g, '').replace(/\s+(feat|ft)\.?\s.*$/i, '').replace(/\s+-\s+.*$/, ''));
const GENERIC = new Set(['intro', 'outro', 'interlude', 'skit', 'prologue', 'epilogue', 'untitled', 'demo'].map(nk));
// сколько совпадений нужно, чтобы поверить, что это тот же артист, а не однофамилец
const enough = ks => Math.min(2, ks.size);
const knownSet = known => new Set(known.map(clean).filter(x => x.length > 1 && !GENERIC.has(x)));
const score = (titles, ks) => new Set(titles.map(clean).filter(t => ks.has(t))).size;
async function deezerCatalog(name, known = []) {
  const s = await jsonp(`https://api.deezer.com/search/artist?q=${encodeURIComponent(name)}&limit=10`);
  const cands = (s?.data || []).filter(x => nk(x.name) === nk(name)).slice(0, 4);
  if (!cands.length) return null;
  const ks = knownSet(known);
  let a = cands[0];
  if (ks.size) {
    let best = enough(ks) - 1; a = null;
    for (const x of cands) {
      const [top, al] = await Promise.all([jsonp(`https://api.deezer.com/artist/${x.id}/top?limit=100`), jsonp(`https://api.deezer.com/artist/${x.id}/albums?limit=100`)]);
      const n = score([...(top?.data || []).map(t => t.title), ...(al?.data || []).map(t => t.title)], ks);
      if (n > best) { best = n; a = x; }
    }
    if (!a) return null; // ни у одного нет твоих песен — это не тот артист
    a.hits = best;
  }
  const j = await jsonp(`https://api.deezer.com/artist/${a.id}/albums?limit=200`);
  return { hits: a.hits || 0, name: a.name, dzId: a.id, pic: a.picture_xl || a.picture_big || null, albums: (j?.data || []).map(x => ({ date: x.release_date || '',
    id: 'dz' + x.id, name: x.title, single: x.record_type === 'single', ep: x.record_type === 'ep', total: x.nb_tracks || 0,
    year: (x.release_date || '').slice(0, 4), art: dzArt(x), artist: a.name,
  })) };
}
// Один и тот же альбом, у которого в части магазинов имя спрятали: «Опиаты Круг» и «О. Круг», вышли в один день
export function sameHidden(a, b) {
  if (!a.date || a.date !== b.date || a.single !== b.single) return false;
  const words = s => String(s).toLowerCase().split(/\s+/), x = words(a.name), y = words(b.name); let hid = 0;
  return x.length === y.length && x.every((w, i) => {
    if (w === y[i]) return true;
    const [s, l] = w.length < y[i].length ? [w, y[i]] : [y[i], w], m = /^([\p{L}]{1,2})\.$/u.exec(s);
    const ok = m ? l.startsWith(m[1]) : /\*/.test(w + y[i]) && w[0] === y[i][0] && w.length === y[i].length;
    return ok && !!++hid;
  }) && hid > 0;
}
export async function artistCatalog(name, known = []) {
  let [it, dz] = await Promise.all([itunesCatalog(name, known).catch(() => null), deezerCatalog(name, known).catch(() => null)]);
  if (!it && !dz) return null;
  if (it && dz && knownSet(known).size) { if (it.hits * 2 < dz.hits) it = null; else if (dz.hits * 2 < it.hits) dz = null; }
  const seen = new Set(), albums = [];
  for (const x of [...(it?.albums || []), ...(dz?.albums || [])]) {
    const k = nk(x.name); if (seen.has(k)) continue; seen.add(k);
    const i = albums.findIndex(y => sameHidden(x, y)); if (i < 0) { albums.push(x); continue; }
    const y = albums[i], full = x.name.length > y.name.length ? x : y; // имя полное, песни из более полного списка
    albums[i] = { ...(x.total > y.total ? x : y), name: full.name, art: full.art || x.art || y.art, alt: (full === x ? y : x).name };
  }
  return { name: it?.name || dz?.name, pic: dz?.pic || null, dzId: dz?.dzId || null, albums: albums.sort((x, y) => (y.year || '').localeCompare(x.year || '')) };
}
async function itunesCatalog(name, known = []) {
  const ks = knownSet(known);
  for (const country of ['RU', 'US']) {
    await throttle();
    const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=musicArtist&limit=5&country=${country}`).catch(() => null);
    if (!r?.ok) continue;
    const { results = [] } = await r.json();
    const cands = results.filter(x => nk(x.artistName) === nk(name));
    let a = cands[0] || null;
    if (a && ks.size) {
      let best = enough(ks) - 1; a = null;
      for (const x of cands.slice(0, 3)) {
        await throttle();
        const r3 = await fetch(`https://itunes.apple.com/lookup?id=${x.artistId}&entity=song&limit=200&country=${country}`).catch(() => null);
        const songs = r3?.ok ? (await r3.json()).results || [] : [];
        const n = score(songs.flatMap(t => [t.trackName, t.collectionName]).filter(Boolean), ks);
        if (n > best) { best = n; a = x; }
      }
      if (a) a.hits = best;
    }
    if (!a) continue;
    await throttle();
    const r2 = await fetch(`https://itunes.apple.com/lookup?id=${a.artistId}&entity=album&limit=200&country=${country}`).catch(() => null);
    const items = r2?.ok ? (await r2.json()).results || [] : [];
    const albums = items.filter(x => x.wrapperType === 'collection' && x.collectionName).map(x => ({
      id: x.collectionId, name: x.collectionName.replace(/\s+-\s+(Single|EP)$/i, ''), single: / - Single$/i.test(x.collectionName), ep: / - EP$/i.test(x.collectionName),
      total: x.trackCount || 0, year: (x.releaseDate || '').slice(0, 4), date: (x.releaseDate || '').slice(0, 10), art: x.artworkUrl100?.replace('100x100bb', '400x400bb') || null, artist: x.artistName,
    }));
    // повторы (чистая и explicit-версии) убираем, новые сверху
    const seen = new Set();
    return { hits: a.hits || 0, artistId: a.artistId, name: a.artistName, albums: albums.sort((x, y) => (y.year || '').localeCompare(x.year || '')).filter(x => { const k = nk(x.name); if (seen.has(k)) return false; seen.add(k); return true; }) };
  }
  return null;
}

export async function fetchArt(url) {
  if (!url) return null;
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  return r.ok ? r.blob() : null;
}
