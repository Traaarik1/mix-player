// Сверка по звуку без ключей: отпечаток своего файла сравниваем с 30-секундными фрагментами из каталогов iTunes и Deezer.
// Совпало — значит, это действительно та запись, и можно брать её название.
import { freshTracks, searchItunes, searchDeezer } from './covers.js';
import { fit, readings } from './identify.js';
import { officialName, sameArtist, splitVersion } from './names.js';

export const SOUND_V = 3; // 3: переименовать может только та же запись; похожий бит и концертная версия — больше нет
// Доля совпавших бит. Замер на 98 фрагментах из двух каталогов: та же запись — .90–1, другая версия той же песни — .55–.80, чужая песня — до .60
export const SAME = .88;
export const LIKE = .64; // та же песня в другой записи: хватает, только чтобы подтвердить то, что и так написано

const pop = x => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };

// Фрагмент — кусок из середины песни: двигаем его по всему треку и берём лучшее наложение
export function similarity(track, part) {
  if (!track?.length || !part?.length) return 0;
  const need = Math.min(part.length, 80); // хотя бы ~10 секунд общего звука
  let best = 0;
  for (let off = need - part.length; off <= track.length - need; off++) {
    let bits = 0, n = 0;
    for (let j = Math.max(0, -off), end = Math.min(part.length, track.length - off); j < end; j++) { bits += pop(track[j + off] ^ part[j]); n++; }
    if (n >= need) { const s = 1 - bits / (n * 32); if (s > best) best = s; }
  }
  return best;
}

// Что решить по сверенным фрагментам: hits — [{ c, s, ok }], где ok — «в каталоге написано то же, что и у нас»
export function verdict(hits, known) {
  const top = l => l.sort((x, y) => y.s - x.s)[0], best = top([...hits]), mine = top(hits.filter(h => h.ok));
  if (mine?.s >= SAME) return { st: 'ok', cand: mine.c, s: mine.s, same: true };
  if (best?.s >= SAME) return { st: 'ok', cand: best.c, s: best.s, same: true }; // запись узнали точно, а подписана она иначе
  if (mine?.s >= LIKE) return { st: 'ok', cand: mine.c, s: mine.s, same: false };
  // в каталоге есть ровно такая песня, но звучит она иначе — название у файла, скорее всего, неверное
  return { st: known ? 'mismatch' : 'unknown' };
}

// Как подписать трек после сверки: запись та же — как в каталоге (вместе с «Live» или без него), другая запись той же песни — оставляем, как было
export const soundName = (t, r) => r.same ? officialName({ title: splitVersion(t.title).base, artist: t.artist }, r.cand) : { title: t.title, artist: t.artist };

// t — трек, blob — его файл. Возвращает { st: 'ok', cand, s, same } | { st: 'mismatch' } | { st: 'unknown' }
export async function checkSound(t, blob, { rawPrint, maxPreviews = 30 } = {}) {
  const mine = await rawPrint(blob, 420);
  if (!mine?.length) return { st: 'unknown' };
  const src = t.orig ? { ...t, title: t.orig.title, artist: t.orig.artist } : t; // сверяем с тем, что было написано у файла
  const rs = readings(src), now = t.orig ? readings({ title: t.title, artist: t.artist, duration: t.duration }) : [], own = [...rs, ...now].filter(r => r.artist);
  const tried = new Set(), hits = [];
  let known = false;
  // Одна запись бывает подписана в каталогах по-разному («Платина — Генг» и «ДРЕЙНЕР — Генг»): из совпавших берём ту, что ближе к исходному названию
  async function tryList(r, list, take) {
    const ranked = list.filter(c => c.preview).map(c => ({ c, f: fit(r, c) })).sort((a, b) => b.f.score - a.f.score);
    for (const { c } of ranked.slice(0, take)) {
      if (tried.has(c.preview) || tried.size >= maxPreviews) continue;
      tried.add(c.preview);
      const pb = await fetch(c.preview).then(r => r.ok ? r.blob() : null).catch(() => null);
      const pf = pb ? await rawPrint(pb, 40).catch(() => null) : null;
      if (!pf?.length) continue;
      const s = similarity(mine, pf), fits = own.map(o => fit(o, c)), ok = fits.some(f => f.text);
      // студийная песня той же длины обязана совпасть; концертных записей, ремиксов и каверов у одной песни много — по ним ничего не решаем
      if (fits.some(f => f.sure) && !splitVersion(c.title).kinds.length && Math.abs((t.duration || 0) - c.duration) <= 4) known = true;
      hits.push({ c, s, ok });
      if (ok && s >= SAME) return true;
    }
    return false;
  }
  const lone = t.artist ? [{ artist: '', title: t.artist, duration: t.duration || 0, all: true }] : []; // напоследок — просто песни этого артиста
  for (const r of [...rs, ...lone]) {
    if (r.all && hits.some(h => h.s >= SAME)) break;
    const q = `${r.artist} ${r.title}`.trim(), take = r.all ? 12 : 3;
    // три каталога по очереди: Deezer (быстрый, много русского рэпа), iTunes (Россия), iTunes (США)
    for (const from of ['DZ', 'RU', 'US']) {
      let list = from === 'DZ' ? await searchDeezer(q, r.all ? 50 : 10).catch(() => []) : await searchItunes(q, r.all ? 50 : 10, from).catch(() => []);
      if (r.all) list = list.filter(c => sameArtist(c.artist, t.artist));
      if (await tryList(r, list, take)) return verdict(hits, known);
      if (tried.size >= maxPreviews || hits.some(h => h.s >= SAME)) break; // запись уже узнали, осталось найти её под своим именем
    }
    if (tried.size >= maxPreviews) break;
  }
  return verdict(hits, known);
}

// Файл без названия: ищем его среди новых песен этих артистов. Длина только сужает выбор, решает совпадение звука
export async function matchFresh(t, blob, artists, { rawPrint }) {
  let mine = null; const len = t.duration || t.bounds?.d || 0; if (!len) return null;
  for (const who of artists.filter(Boolean)) {
    const list = (await freshTracks(who).catch(() => [])).filter(c => c.preview && Math.abs(c.duration - len) <= 4).sort((a, b) => Math.abs(a.duration - len) - Math.abs(b.duration - len)).slice(0, 8);
    for (const c of list) {
      const pb = await fetch(c.preview).then(r => r.ok ? r.blob() : null).catch(() => null); if (!pb) continue;
      mine ??= await rawPrint(blob, 420); if (!mine?.length) return null;
      const pf = await rawPrint(pb, 40).catch(() => null), s = pf?.length ? similarity(mine, pf) : 0;
      if (s >= SAME) return { ...c, album: '', source: 'sound', score: s, auto: true };
    }
  }
  return null;
}
