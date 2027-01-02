// Личный пульт в приложении Claude: Mix шлёт туда текущую песню с очередью и слушает четыре команды.
// Включается кодом, который вставляют в поиск Mix. Код хранится только на этом устройстве: он не попадает
// в синхронизацию, в QR-код телефона, в журнал и в «Сообщить о проблеме». Нет кода — ничего не шлём и не слушаем.
const HOST = 'ntfy.hostux.net'; // общественный сервер-посредник. Меняешь здесь — меняй и в самом виджете
const KEY = 'mixRemote', CODE = /^mix-[0-9a-f]{24}$/, MAX = 4096, CMDS = ['prev', 'play', 'pause', 'next'];
let x = null, ws = null, wait = 1000, retry = 0, timer = 0, sentAt = 0, lastAt = 0, last = null, force = false, alive = 0;
const seen = [];
const code = () => { try { const c = localStorage.getItem(KEY) || ''; return CODE.test(c) ? c : ''; } catch { return ''; } };
export const remoteOn = () => !!code();

// Обложка: у Deezer хватает хеша, у iTunes адрес целиком, остальные виджет показать не может
export function coverOf(art) {
  const d = /^https:\/\/cdn-images\.dzcdn\.net\/images\/cover\/([0-9a-f]{32})\//.exec(art || ''); if (d) return d[1];
  return /^https:\/\/is[1-5]-ssl\.mzstatic\.com\/\S+$/.test(art || '') ? art : undefined;
}
// Одна строка до 4096 байт: не влезает — убираем дальние песни
export function pack(s, at) {
  const q = s.q.slice(0, 20), make = () => JSON.stringify({ v: 1, at, on: s.on, k: s.k, q }), enc = new TextEncoder();
  let body = make(); while (q.length > 1 && enc.encode(body).length > MAX) { q.pop(); body = make(); }
  return body;
}
// То же самое второй раз не шлём. На паузе время следующих песен уезжает вместе с часами, это не изменение
export function same(a, b) {
  return !!b && a.on === b.on && a.k === b.k && a.q.length === b.q.length && a.q.every((t, i) => { const o = b.q[i]; return t.t === o.t && t.a === o.a && Math.abs((t.p ?? 0) - (o.p ?? 0)) < 1000 && (!a.on || Math.abs(t.s - o.s) < 3000); });
}
async function send() {
  const c = code(); if (!c || !x) return;
  const s = x.state(); if (!s.q.length && !last || !force && same(s, last)) return; // Mix только открыт, песни ещё нет: пустым сообщением не затираем прежнее
  const forced = force; force = false; last = s; sentAt = Date.now(); lastAt = Math.max(lastAt + 1, sentAt);
  try { const r = await fetch(`https://${HOST}/${c}-s`, { method: 'POST', body: pack(s, lastAt), referrerPolicy: 'no-referrer', signal: AbortSignal.timeout?.(8000) }); if (!r.ok) throw Error(r.status); }
  catch { last = null; if (forced && Date.now() - sentAt < 3000) { force = true; later(1200); } } // ответ на команду повторяем: виджет его ждёт
}
function later(ms) { clearTimeout(timer); timer = setTimeout(send, Math.max(ms, 1000 - (Date.now() - sentAt))); }
// Сменилась песня, пауза, перемотка или очередь
export function remoteTouch() { if (x && remoteOn()) later(250); }

export function accept(m, now = Date.now()) { // сообщение сервера → команда или null
  if (m?.event !== 'message' || !m.id || seen.includes(m.id)) return null;
  seen.push(m.id); if (seen.length > 50) seen.shift();
  let d; try { d = JSON.parse(m.message); } catch { return null; }
  return d?.v === 1 && CMDS.includes(d.c) && typeof d.t === 'number' && Math.abs(now - d.t) <= 30e3 ? d.c : null;
}
function listen() {
  clearTimeout(retry); const c = code(); if (!c || !x) return;
  if (ws && ws.readyState < 2) return;
  let w; try { w = ws = new WebSocket(`wss://${HOST}/${c}-c/ws`); } catch { return again(); }
  alive = Date.now();
  w.onopen = () => { wait = 1000; alive = Date.now(); };
  w.onmessage = async e => {
    alive = Date.now(); let m; try { m = JSON.parse(e.data); } catch { return; }
    const cmd = accept(m); if (!cmd || w !== ws) return;
    try { await Promise.race([x.cmd(cmd), new Promise(r => setTimeout(r, 1200))]); } catch {}
    force = true; later(200); // отвечаем на каждую команду, даже если ничего не изменилось
  };
  w.onclose = () => { if (w === ws) { ws = null; again(); } };
}
function again() { clearTimeout(retry); if (!remoteOn()) return; retry = setTimeout(listen, wait); wait = Math.min(wait * 2, 60e3); }
function wake() { // вернулись в Mix или появилась сеть: мёртвое соединение меняем на новое
  if (!x || !remoteOn()) return;
  if (ws && Date.now() - alive > 100e3) { const w = ws; ws = null; w.close(); } // сервер подаёт голос примерно раз в 45 секунд
  if (!ws) { wait = 1000; listen(); }
}
export function remoteStart(ctx) {
  x = ctx; document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); }); addEventListener('online', wake); setInterval(wake, 30e3);
  if (remoteOn()) { listen(); force = true; later(500); }
}
// Текст из поиска. Возвращает '' — это не код, 'on' / 'off' — включили или выключили, 'part' — недописанный код: искать его не надо
export function remoteCode(text) {
  const s = String(text).trim().toLowerCase();
  if (s === 'mix-off') { const was = remoteOn(); try { localStorage.removeItem(KEY); } catch {} const w = ws; ws = null; w?.close(); clearTimeout(retry); clearTimeout(timer); return was ? 'off' : 'part'; }
  if (CODE.test(s)) { try { localStorage.setItem(KEY, s); } catch { return 'part'; } const w = ws; ws = null; w?.close(); wait = 1000; last = null; listen(); force = true; later(300); return 'on'; }
  return /^mix-[0-9a-f]{5,}$/.test(s) ? 'part' : '';
}
