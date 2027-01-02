// Виджет Mix на рабочем столе Windows (папка mix-widget рядом с mix-player). Программа слушает только этот компьютер,
// Mix сам к ней подключается: шлёт песню, обложку, тему и текст, получает кнопки и перемотку. В интернет ничего не уходит.
// На localhost связь включена сразу, на сайте — после открытия из самого виджета (адрес с #desk): иначе браузер зря спрашивал бы разрешение.
import { cropOf } from './fit.js';
const URL_ = 'ws://127.0.0.1:47613/', KEY = 'mixDesk', CMDS = ['toggle', 'next', 'prev', 'seek'];
let x = null, ws = null, wait = 2000, retry = 0, track = '', lyrics = null, sent = '', sentPos = 0, sentAt = 0, soon = 0, tok = 0;
const local = () => /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const wanted = () => { try { const v = localStorage.getItem(KEY); return v === '1' || v !== '0' && local() && /Windows/.test(navigator.userAgent); } catch { return false; } };
const put = o => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); };

// команда из виджета: только из списка, секунды в пределах песни
export function deskCmd(text, dur) {
  let d; try { d = JSON.parse(text); } catch { return null; }
  if (!d || !CMDS.includes(d.c)) return null;
  if (d.c !== 'seek') return { c: d.c };
  return Number.isFinite(d.p) && dur > 0 ? { c: 'seek', p: Math.max(0, Math.min(dur - .5, d.p)) } : null;
}
async function cover(t, my) { // картинку отдаём целиком: обложки из файлов есть только внутри Mix
  let url = '', data = ''; try { url = await x.art(t); } catch {}
  if (url) try {
    const bm = await createImageBitmap(await fetch(url).then(r => r.blob())), m = Math.min(bm.width, bm.height), q = cropOf(bm, bm.width, bm.height), cv = document.createElement('canvas'); // без рамок и полей, как в самом Mix
    const [sx, sy, k] = q ? [q.x * bm.width, q.y * bm.height, q.s] : [(bm.width - m) / 2, (bm.height - m) / 2, m];
    cv.width = cv.height = Math.min(640, Math.round(k)); cv.getContext('2d').drawImage(bm, sx, sy, k, k, 0, 0, cv.width, cv.width); bm.close?.(); data = cv.toDataURL('image/jpeg', .88);
  } catch { if (/^https:/.test(url)) data = url; }
  if (my === tok) put({ m: 'cover', id: t.id, src: data });
}
function push(force) {
  if (ws?.readyState !== 1) return; const e = x.engine, t = e.track, now = Date.now(), pos = t ? e.position : 0, on = !!t && !e.paused, n = t && x.after?.();
  const st = { m: 'state', theme: x.theme(), on, id: t?.id || '', t: t?.title || '', a: t?.artist || '', d: t ? e.duration || t.duration || 0 : 0, rate: x.speed(), peaks: t?.peaks || '', nt: n?.title || '', na: n?.artist || '', lang: x.lang(), rnd: x.random() };
  const key = JSON.stringify(st), due = Math.abs(pos - (sentPos + (on ? (now - sentAt) / 1000 * st.rate : 0))) > .35 || now - sentAt > 15000; // перемотка или давно не сверялись
  if (force || key !== sent || due) { sent = key; sentPos = pos; sentAt = now; put({ ...st, p: pos }); }
  const ck = t ? [t.id, !!t.cover, t.art].join('|') : ''; if (force || ck !== track) { track = ck; const my = ++tok; if (t) cover(t, my); }
  const l = t && x.lyr() || null; if (force || l !== lyrics) { lyrics = l; const L = l?.synced?.length ? l.synced : null; put({ m: 'lyr', id: t?.id || '', synced: L && L.map((r, i) => ({ t: r.t, text: r.text || '', words: x.wordTimes(L, i).map(w => ({ t: w.t, w: w.w })) })), plain: !!l?.plain, instrumental: !!l?.instrumental, from: l?.from || '' }); }
}
function later() { clearTimeout(soon); soon = setTimeout(push, 60); }
function open() {
  clearTimeout(retry); if (!wanted() || ws) return; let w; try { w = ws = new WebSocket(URL_); } catch { ws = null; return; }
  w.onopen = () => { wait = 2000; push(true); };
  w.onmessage = async e => { const d = deskCmd(e.data, x.engine.duration); if (!d) return; try { await (d.c === 'seek' ? x.engine.track && x.engine.seek(d.p) : x[d.c]()); } catch {} later(); };
  w.onclose = () => { if (w !== ws) return; ws = null; if (wanted()) { retry = setTimeout(open, wait); wait = Math.min(wait * 1.6, 20000); } }; // виджет могли включить позже Mix
}
export function deskStart(ctx) {
  x = ctx; if (location.hash === '#desk') { try { localStorage.setItem(KEY, '1'); } catch {} history.replaceState(null, '', location.pathname + location.search); }
  addEventListener('storage', e => { if (e.key === KEY) { wait = 2000; open(); } }); // включили в другой вкладке
  for (const ev of ['track', 'state']) x.engine.addEventListener(ev, later); setInterval(push, 1000); open();
}
