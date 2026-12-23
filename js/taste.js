// Совпадение вкусов: сравниваем, какую долю внимания каждый отдаёт артистам
import { creditsOf } from './wave.js';

export const MIN_ARTISTS = 5; // меньше — процент был бы случайным

// listens: {artist, played}, likes: имена артистов лайкнутых треков, shown: любимые артисты из профиля
export function artistWeights({ listens = [], likes = [], shown = [] } = {}) {
  const m = new Map();
  const add = (artist, w) => { for (const c of creditsOf(artist || '')) { if (!c.key) continue; const g = m.get(c.key) || m.set(c.key, { name: c.name, w: 0 }).get(c.key); g.w += w; } };
  for (const l of listens) if (l.played > 0) add(l.artist, l.played / 60);
  for (const a of likes) add(a, 6);   // лайк весит как пара дослушанных треков
  for (const a of shown) add(a, 15);  // выбрал в профиль сам
  return m;
}
// Косинус по корню веса: один заслушанный артист не должен решать всё
export function matchTaste(a, b) {
  const sq = m => Math.sqrt([...m.values()].reduce((s, x) => s + x.w, 0));
  const common = [...a.keys()].filter(k => b.has(k)).map(k => ({ key: k, name: a.get(k).name, w: Math.sqrt(a.get(k).w * b.get(k).w) })).sort((x, y) => y.w - x.w);
  const enough = a.size >= MIN_ARTISTS && b.size >= MIN_ARTISTS, den = sq(a) * sq(b);
  return { percent: enough && den ? Math.round(100 * common.reduce((s, x) => s + x.w, 0) / den) : null, common };
}
