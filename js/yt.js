// Весь трек для друга: официальное видео на YouTube. Ищем бесплатно и без ключей: Deezer даёт код записи, MusicBrainz знает её ссылки.
// Нашлось не у каждой песни, тогда ссылку вставляет сам человек.
export const ytId = s => { const m = String(s || '').trim().match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})(?![\w-])/); return m ? m[1] : null; };
export async function ytFind(dzId, jsonp) {
  if (!dzId) return null; const isrc = (await jsonp('https://api.deezer.com/track/' + dzId + '?x=1'))?.isrc; if (!/^[A-Z0-9]{12}$/.test(isrc || '')) return null;
  const r = await fetch(`https://musicbrainz.org/ws/2/isrc/${isrc}?fmt=json&inc=url-rels`, { signal: AbortSignal.timeout(9000) }); if (!r.ok) return null;
  for (const x of (await r.json()).recordings || []) for (const l of x.relations || []) { const id = /youtu/.test(l.url?.resource || '') && ytId(l.url.resource); if (id) return id; } return null;
}
// есть ли такое видео и как называется; null — нет или его нельзя включать на других сайтах
export async function ytName(id) { try { const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), { signal: AbortSignal.timeout(9000) }); return r.ok ? (await r.json()).title || '' : null; } catch { return null; } }
