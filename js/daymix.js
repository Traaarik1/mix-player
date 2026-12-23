// «Микс дня»: каждое утро 25 треков — забытое любимое, привычное и немного нового. Состав держится весь день.
import { nextWave, artistParts } from './wave.js';

const DAY = 864e5;
export const DAY_MIX = { SIZE: 25, FRESH: 5, MIN: 8, FORGOT_DAYS: 30, FORGOT_SHARE: .6, PER_ARTIST: 3, MORNING: 5 };

// Новый день начинается в 5 утра: ночью слушаешь ещё вчерашний микс
export function mixDay(now = Date.now()) {
  const d = new Date(now); d.setHours(d.getHours() - DAY_MIX.MORNING);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// Случайность, одинаковая весь день
export function dayRng(seed) {
  let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// library: свои треки; listens: {id, at, played}; likes: Set; taste: из buildTaste; last: вчерашний состав — его не повторяем
export function buildDayMix({ library, listens = [], likes = new Set(), taste, last = [], now = Date.now(), size = DAY_MIX.SIZE }) {
  const own = library.filter(t => !t.previewOnly && t.source !== 'preview');
  if (own.length < DAY_MIX.MIN) return [];
  const rng = dayRng(mixDay(now)), old = new Set(last), stat = new Map();
  for (const l of listens) {
    if (!(l.played >= 30)) continue;
    const s = stat.get(l.id) || stat.set(l.id, { n: 0, at: 0 }).get(l.id); s.n++; s.at = Math.max(s.at, l.at || 0);
  }
  const lead = t => artistParts(t.artist)[0]?.key || '', perArtist = {}, picked = new Map();
  const take = (rows, count) => {
    for (const t of rows) {
      if (count <= 0) break;
      const k = lead(t); if (picked.has(t.id) || (k && (perArtist[k] || 0) >= DAY_MIX.PER_ARTIST)) continue;
      picked.set(t.id, t); if (k) perArtist[k] = (perArtist[k] || 0) + 1; count--;
    }
  };
  // nextWave сам отсеивает «не моё» и ставит рядом то, что звучит похоже
  const wave = (rows, count) => nextWave(rows, taste, { count, rng, now });
  const forgotten = t => { const s = stat.get(t.id), quiet = !s || now - s.at > DAY_MIX.FORGOT_DAYS * DAY; return quiet && (likes.has(t.id) || s?.n >= 3); };
  const freshRows = own.filter(t => !old.has(t.id)), rows = freshRows.length >= size ? freshRows : own;
  take(wave(rows.filter(forgotten), size), Math.round(size * DAY_MIX.FORGOT_SHARE));
  take(wave(rows, size * 3), size - picked.size);
  if (picked.size < Math.min(size, own.length)) take(wave(own, own.length), size - picked.size); // маленькая библиотека
  return wave([...picked.values()], picked.size).map(t => t.id);
}
// Новое ставим между своими, на каждое пятое место; всего остаётся size
export function weave(ids, fresh, size = DAY_MIX.SIZE) {
  const add = fresh.slice(0, DAY_MIX.FRESH), own = ids.slice(0, Math.max(0, size - add.length)), out = [];
  own.forEach((id, i) => { out.push(id); if ((i + 1) % 4 === 0 && add.length) out.push(add.shift()); });
  return [...out, ...add].slice(0, size);
}
