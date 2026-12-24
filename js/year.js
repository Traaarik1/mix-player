// Итоги года: собирает данные Mix для сторис, играет отрывки, готовит карточки
import { buildRecap, openRecap, closeRecap, kind, facts } from './recap.js';
import { yearCard } from './share.js';
import { fallback } from './tone.js';
const low = s => String(s || '').trim().toLowerCase().replace(/ё/g, 'е');
export const enough = r => !!r && r.top.length >= 5 && r.arts.length >= 3 && r.sec >= 1800;
export const recapFor = (x, year) => buildRecap(year, x.listens(), x.getT, x.artistOf);
export async function startYear(x, year) {
  const r = recapFor(x, year); if (!enough(r)) return false;
  // фото артистов: берём только при точном совпадении имени, иначе остаётся обложка
  const faces = new Map(); await Promise.race([Promise.all(r.arts.slice(0, 4).map(async a => { const f = (await x.searchArtists(a.name, 5).catch(() => [])).find(p => low(p.name) === low(a.name) && p.pic && !/\/artist\/\//.test(p.pic)); if (f) faces.set(a.key, f.pic.replace(/\d+x\d+/, '1000x1000')); })), new Promise(f => setTimeout(f, 4500))]);
  const urls = new Map(), used = new Set(), own = []; let a = null, want = null, was = false, fade = 0;
  const preview = async t => { if (t.previewUrl) return t.previewUrl; const f = await x.excerpt(t).catch(() => null); return f?.preview || null; };
  const src = id => { if (!urls.has(id)) urls.set(id, (async () => { const t = x.getT(id); if (!t) return null; const b = await x.blob(id).catch(() => null); if (b) { const u = URL.createObjectURL(b); own.push(u); return { u, at: .35 }; } const p = await preview(t); return p ? { u: p, at: 0 } : null; })()); return urls.get(id); };
  const vol = v => { try { a.volume = v; } catch {} }, level = () => (x.volume() / 100) ** 2;
  const swell = (to, ms = 500) => { clearInterval(fade); if (!a) return; const v0 = a.volume, t0 = Date.now(); fade = setInterval(() => { const k = Math.min(1, (Date.now() - t0) / ms); vol(v0 + (to - v0) * k); if (k === 1) clearInterval(fade); }, 40); };
  const ctx = {
    lang: x.lang(), t: id => x.getT(id), cover: id => x.coverHTML(x.getT(id)), hydrate: b => x.hydrateIn(b, b.querySelectorAll('img[data-cid]').length < 20), key: x.coverKey, busy: x.busy,
    face: (k, id) => faces.has(k) ? `<img src="${faces.get(k)}" crossorigin="anonymous" alt="">` : x.coverHTML(x.getT(id)), pic: x.pic,
    async play(id) {
      if (want === id && a && !a.paused) return true; want = id; let s = await src(id), real = id; if (want !== id) return true;
      // у песни нет ни файла, ни отрывка: играет другая из любимых, и подпись меняется вместе с ней
      if (!s) for (const q of r.top.slice(0, 20)) { if (q.id === id || used.has(q.id)) continue; s = await src(q.id); if (want !== id) return true; if (s) { real = q.id; break; } }
      if (!s) { a?.pause(); return true; } used.add(real);
      a ||= new Audio(); a.loop = true; if (a._id !== real) { a._id = real; a.src = s.u; a.onloadedmetadata = () => { if (s.at && Number.isFinite(a.duration)) a.currentTime = a.duration * s.at; }; }
      a.onerror = async () => { if (!s.at) return; const p = await preview(x.getT(real)); if (p && want === id) { urls.set(real, Promise.resolve({ u: p, at: 0 })); a._id = null; ctx.play(id); } };
      vol(0); try { await a.play(); swell(level()); return real; } catch (e) { return e.name === 'NotAllowedError' ? false : true; }
    },
    unlock() { a ||= new Audio(); a.play().then(() => swell(level()), () => {}); },
    stop() { want = null; clearInterval(fade); a?.pause(); },
    closed() { if (a) { a.pause(); a.removeAttribute('src'); a.load(); a = null; } own.forEach(u => URL.revokeObjectURL(u)); if (was) x.engine.resume(); },
    save: () => x.savePlaylist(year, r.top.slice(0, 50).map(s => s.id)),
    share: (id, _, tone) => { const one = id === 'song' ? r.top[0].id : id === 'first' ? r.first.id : null; if (one && x.shareSong) return x.shareSong(x.getT(one)); x.shareYear(year, card(id, tone)); },
  };
  const card = async (id, tone) => { const f = facts(r, ctx, id), u = ['artist', 'end', 'intro', 'quiz'].includes(id) ? faces.get(r.arts[0].key) || await x.pic(r.arts[0].id).catch(() => null) : id === 'song' || id === 'first' ? await x.pic(id === 'song' ? r.top[0].id : r.first.id).catch(() => null) : null; return yearCard({ ...f, tone, img: u ? await x.loadImg(u) : null }); };
  if (!x.engine.paused) { was = true; x.engine.pause(); }
  openRecap(r, ctx); for (const s of r.top.slice(0, 5)) src(s.id); src(r.first.id); return true;
}
export { closeRecap };
