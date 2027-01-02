import * as db from './db.js';
import { mergeRenames } from './renames.js';
import { SKINS, skin, part, skinOn, skinOff, setSkinCtx, skinCall, FOOT, FOOT_DEF, paintFoot } from './skins.js';
import { hasSite, readTags } from './id3.js';
import { searchItunes, searchDeezer, searchArtists, fetchArt, albumTracks, artistCatalog, artistTop, artistRelated, jsonp, deezerSimilarTracks, findDeezer } from './covers.js';
import { Engine, EQ_BANDS, EQ_PRESETS } from './engine.js';
import { findLyrics } from './lyrics.js';
import { lyricScroller } from './lyscroll.js';
import { withTimeout, withStall, netError } from './net.js';
import { identify, findCover, fit, readings, scoreCandidate, sameName, IDENT_VER } from './identify.js';
import { search as findIn, match as fits, otherLayout } from './search.js';
import { albumKeyOf, albumName, cleanArtist, cleanName, cleanTag, cleanTitle, guestOf, splitArtist, officialName, parseFileName, sameSong, toLatin, trashAlbum } from './names.js';
import { findRelease } from './release.js';
import { applyRelease, clearAlbum, findAlbum, genreOf, groupAlbums, needsAlbum, tagAlbumOf } from './albums.js';
import { buildTaste, nextWave, artistParts, creditsOf, soloArtists, sameTrack, analyzeAudio, normKey, artistAliases } from './wave.js';
import { fetchSuggestions } from './similar.js';
import { buildDayMix, weave, mixDay, dayRng, DAY_MIX } from './daymix.js';
import { artistWeights, matchTaste } from './taste.js';
import { registerSW, artworkFor, keepAwake, needsIosInstallHint } from './pwa.js';
import { openMini, canMini } from './mini.js';
import { setupGestures, setupRowSwipe, setupEdgeBack } from './gestures.js';
import { initLive } from './live.js';
import { remoteStart, remoteTouch, remoteCode, coverOf } from './remote.js';
import { deskStart } from './desk.js';
import { setTiles, waveCanvas, setWaveCovers, waveReady, draw as drawWave, roulette, spin } from './tiles.js';
import { setLang, defaultLang, tr } from './i18n.js';
import { count, countOf, dashboard, GC } from './counter.js';
import { songLink } from './share.js';
import { checkSound, soundName, SAME, SOUND_V } from './soundcheck.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = t => !isFinite(t) || t <= 0 ? '0:00' : Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 360; };
const AUDIO_RE = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i;
const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return n + ' ' + (m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c); };
const tracksWord = n => plural(n, 'трек', 'трека', 'треков');

// ---------- состояние ----------
const tracks = new Map();   // id -> трек
const virtual = new Map();  // превью похожих треков в Волне: играют, но не лежат в библиотеке
const getT = id => tracks.get(id) || virtual.get(id);
let order = [];             // id, новые сверху
const settings = { cf: 6, trim: true, skipFade: true, vol: 80, shuffle: false, repeat: true, eq: EQ_PRESETS['Ровно'].slice(), eqPreset: 'Ровно', acoustKey: '', auddToken: '', writeChannel: true, sort: 'added-desc', waveSimilar: true, norm: true, bgTheme: 'glass' };
const lib = { likes: new Set(), playlists: [], history: [], listens: [] };
let waveFx = {};            // синхронизируется: d:* «не моё», l:* лайки подборки, listens:<устройство> история других устройств
let deviceId = '', waveSeen = [];
let waveMode = false;
let tgCfg = null;           // {apiId, apiHash, session, chatId, chatTitle, lastSync}
let view = 'all', query = '';
const navStack = []; // откуда пришли: для «назад»
let artistAll = false; // у артиста показаны все треки, а не первые 5
let queue = [], queueBase = [];
let curId = null;

let cloud = null;           // синхронизация через Telegram, создаётся после входа
// после любого изменения трека перерисовываем его строку, чтобы название было одинаковым везде
const rowDirty = new Set(); let rowFlush = 0, albumMemo = null; // albumMemo — собранные альбомы, живут до первого изменения библиотеки
const saveTrack = t => { if (t.source === 'preview' || t.gone) return Promise.resolve(); const { dlp, ...rest } = t; cloud?.schedule(); albumMemo = null;
  rowDirty.add(t.id); if (!rowFlush) rowFlush = requestAnimationFrame(() => { rowFlush = 0; for (const id of rowDirty) updateRow(id); rowDirty.clear(); });
  return db.put('tracks', t.id, rest); };
let libTimer;
const writeLib = () => { clearTimeout(libTimer); return db.put('kv', 'library', { likes: [...lib.likes], playlists: lib.playlists, history: lib.history, listens: lib.listens, wave: waveFx, profile: lib.profile }); };
const saveLib = () => { clearTimeout(libTimer); cloud?.schedule(); libTimer = setTimeout(writeLib, 300); libChanged(); };

const mixLog = () => { try { return JSON.parse(localStorage.getItem('mixLog') || '[]'); } catch { return []; } };
const logText = () => { const a = mixLog(); return a.length ? 'Mix · ' + navigator.userAgent + '\n\n' + a.map(x => new Date(x.at).toLocaleString() + ' [' + x.k + (x.n > 1 ? ' x' + x.n : '') + '] ' + x.m).join('\n') : ''; };
// «Сообщить о проблеме»: человек видит весь текст до отправки и сам выбирает, кому его послать
export const hideKeys = s => String(s).replace(/MIX1\.\S+/g, '[скрыто]').replace(/mix-[0-9a-f]{24}/gi, '[скрыто]').replace(/\b[0-9a-f]{32}\b/gi, '[скрыто]').replace(/\+?\d[\d ()-]{8,}\d/g, '[скрыто]');
async function openReport() {
  const ver = (await caches.keys().catch(() => [])).map(k => k.match(/^mix-shell-(.+)/)?.[1]).filter(Boolean).sort().pop() || 'без установки';
  const app = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const log = mixLog().slice(-10).map(x => new Date(x.at).toLocaleString() + (x.n > 1 ? ' x' + x.n : '') + ' ' + hideKeys(x.m).slice(0, 140)).join('\n');
  const info = `Версия: ${ver}\nТема: ${SKINS[settings.skin || '']?.name || 'Основная'}, ${app ? 'с иконки' : 'в браузере'}, экран ${innerWidth}×${innerHeight}\n${navigator.userAgent}${log ? '\n\nЖурнал:\n' + log : ''}`;
  const d = modal(`<h2>Сообщить о проблеме</h2><form><textarea class="inp" name="t" rows="4" aria-label="Что случилось?" placeholder="Что случилось? Например: песня остановилась, когда погас экран" required></textarea>
    <details class="repmore"><summary>Что ещё будет в сообщении</summary><pre class="logbox">${esc(info)}</pre></details>
    <p class="tgsolo">Ключей и номера телефона в сообщении нет. Отправишь его ты сам, в Telegram или другом приложении.</p>
    <div class="acts"><button type="button" class="btn" id="repCopy">Скопировать</button><button class="btn primary">Отправить</button></div></form>`);
  const f = $('form', d), text = () => 'Mix, проблема: ' + f.t.value.trim().slice(0, 800) + '\n\n' + info;
  const copy = async () => { try { await navigator.clipboard.writeText(text()); toast('Скопировано'); } catch { toast('Не получилось скопировать'); } };
  $('#repCopy', d).onclick = () => { if (f.reportValidity()) copy(); };
  f.onsubmit = async e => {
    e.preventDefault();
    if (isTouch() && navigator.share) { try { await navigator.share({ text: text() }); closeLayer(); } catch (err) { if (err.name !== 'AbortError') copy(); } return; }
    window.open('https://t.me/share/url?url=' + encodeURIComponent(SITE) + '&text=' + encodeURIComponent(text()), '_blank', 'noopener'); closeLayer();
  };
}
// ---------- «Любимое» и плейлисты живут в файле mix-library.json в канале с музыкой ----------
// Код трека — номер сообщения с ним в канале (у треков не из канала — полный id). Рядом записано «Исполнитель — Название».
// При запуске файл главнее: берём его, если он новее последней правки на этом устройстве. Правка здесь → файл обновляется через 15 с.
const LIB_FILE = 'mix-library.json';
let libEditAt = 0, libHash = '', libPushT = 0, libFileBusy = false;
const libSnap = () => JSON.stringify([[...lib.likes].sort(), lib.playlists.map(p => [p.id, p.name, p.ids, ...(p.pic ? [p.pic] : [])]), [...tracks.values()].filter(t => t.fixedBy === 'manual').map(t => [t.id, t.artist, t.title]), lib.profile?.at || 0]);
// Когда что меняли — по каждому лайку и плейлисту. Так устройства сливают изменения, а не затирают друг друга.
let libMeta = { likes: {}, pls: {}, names: {}, far: {} }, libPrev = null;
const plKey = p => JSON.stringify([p.name, p.ids, ...(p.pic ? [p.pic] : [])]);
const libState = () => ({ likes: new Set(lib.likes), pls: new Map(lib.playlists.map(p => [p.id, plKey(p)])) });
function stampLib() {
  const now = Date.now(), cur = libState();
  if (libPrev) {
    for (const id of cur.likes) if (!libPrev.likes.has(id)) libMeta.likes[id] = [1, now];
    for (const id of libPrev.likes) if (!cur.likes.has(id)) libMeta.likes[id] = [0, now];
    for (const [id, k] of cur.pls) if (libPrev.pls.get(id) !== k) libMeta.pls[id] = [0, now];
    for (const id of libPrev.pls.keys()) if (!cur.pls.has(id)) libMeta.pls[id] = [1, now];
  }
  libPrev = cur; db.put('kv', 'libMeta', libMeta);
}
const nameAt = t => { (libMeta.names ??= {})[t.id] = Date.now(); libChanged(); }; // человек исправил название: запоминаем когда и отправляем
function libChanged() {
  if (!libReady) return;
  const h = libSnap(); if (h === libHash) return;
  stampLib(); libHash = h; libEditAt = Date.now(); db.put('kv', 'libEditAt', libEditAt);
  clearTimeout(libPushT); libPushT = setTimeout(pushLibFile, 15000);
}
const codeOf = id => { const m = String(id).match(/^tg:(-?\d+):m(\d+)$/); return m && m[1] === String(tgCfg?.chatId) ? +m[2] : String(id); };
const idOf = c => typeof c === 'number' ? `tg:${tgCfg.chatId}:m${c}` : c;
function libDoc() {
  const names = {}, code = id => { const c = codeOf(id), t = tracks.get(id); if (t) names[c] = `${t.artist || '?'} — ${t.title || '?'}`; return c; };
  const likes = [...lib.likes].map(code), playlists = lib.playlists.map(p => ({ id: p.id, name: p.name, tracks: p.ids.map(code), ...(p.pic != null ? { pic: p.pic } : {}) }));
  const renamed = {}, renamedAt = {}; for (const [c, f] of Object.entries(libMeta.far || {})) { renamed[c] = { artist: f.artist, title: f.title }; if (f.at) renamedAt[c] = f.at; }
  for (const t of tracks.values()) if (t.fixedBy === 'manual') { const c = codeOf(t.id), at = libMeta.names?.[t.id]; renamed[c] = { artist: t.artist, title: t.title }; if (at) renamedAt[c] = at; else delete renamedAt[c]; }
  const dev = {}; for (const [k, v] of Object.entries(waveFx)) if (k.startsWith('listens:') && Array.isArray(v)) dev[k.slice(8)] = v;
  dev[deviceId] = lib.listens.slice(-3000).map(({ id, at, played, artist }) => ({ id, at, played, artist }));
  return { app: 'mix-library', v: 2, listens: dev, likesAt: Object.fromEntries(Object.entries(libMeta.likes).map(([id, v]) => [codeOf(id), v])), plsAt: libMeta.pls, updated: new Date(libEditAt || Date.now()).toISOString(), profile: profileDoc(), about: 'Код трека — номер сообщения с ним в этом канале. renamed — названия, исправленные вручную', likes, playlists, renamed, renamedAt, names };
}
async function libEntity() { const tg = await ensureTg(); return [tg, await tg.peer(tgCfg.chatId)]; }
async function pushLibFile() {
  if (!libReady || !tgCfg?.chatId || !tgCfg?.session || libFileBusy) return;
  libFileBusy = true;
  try { const [tg, ent] = await libEntity(); const id = await tg.putChannelDoc(ent, JSON.stringify(libDoc(), null, 1), LIB_FILE, tgCfg.libMsgId);
    if (id !== tgCfg.libMsgId) { tgCfg.libMsgId = id; db.put('kv', 'tg', tgCfg); } }
  catch (e) { console.warn('lib file', e); clearTimeout(libPushT); libPushT = setTimeout(pushLibFile, 120000); }
  finally { libFileBusy = false; }
}
async function pullLibFile() {
  if (!libReady || !tgCfg?.chatId || !tgCfg?.session) return;
  try {
    const [tg, ent] = await libEntity(), item = await tg.findChannelDoc(ent, LIB_FILE, tgCfg.libMsgId);
    if (!item) { if (lib.likes.size || lib.playlists.length) pushLibFile(); return; }
    if (item.msgId !== tgCfg.libMsgId) { tgCfg.libMsgId = item.msgId; db.put('kv', 'tg', tgCfg); }
    const doc = JSON.parse(await tg.downloadSyncDoc(item));
    if (doc?.app !== 'mix-library') return;
    const at = Date.parse(doc.updated) || 0;
    const byCode = c => tracks.get(idOf(/^\d+$/.test(c) ? +c : c)), hand = [...tracks.values()].filter(t => t.fixedBy === 'manual').map(t => String(codeOf(t.id)));
    const nm = mergeRenames({ remote: doc.renamed || {}, remoteAt: doc.renamedAt || {}, at: Object.fromEntries(Object.entries(libMeta.names || {}).map(([id, v]) => [codeOf(id), v])), mine: hand, fileNewer: at >= libEditAt,
      local: c => { const t = byCode(c); return t ? { title: t.title, artist: t.artist, manual: t.fixedBy === 'manual' } : null; } });
    for (const [c, n] of Object.entries(nm.take)) { const t = byCode(c); Object.assign(t, { ...n, fixedBy: 'manual', conf: true, verified: true, ident: { status: 'kept' } }); saveTrack(t); }
    // Слияние по каждому треку и плейлисту: побеждает более позднее изменение; без отметки времени — ничего не удаляем
    const rLikes = new Set((doc.likes || []).map(idOf)), rLA = {}; for (const [c, v] of Object.entries(doc.likesAt || {})) rLA[idOf(/^\d+$/.test(c) ? +c : c)] = v;
    for (const id of Object.keys(libMeta.likes)) if (/^\d+$/.test(id)) delete libMeta.likes[id]; // мусор от прежней ошибки разбора номеров
    const likes = new Set(), lm = {};
    for (const id of new Set([...lib.likes, ...rLikes, ...Object.keys(libMeta.likes), ...Object.keys(rLA)])) {
      const la = libMeta.likes[id]?.[1] || 0, ra = rLA[id]?.[1] || 0, lOn = lib.likes.has(id), rOn = rLikes.has(id);
      const on = la > ra ? lOn : ra > la ? rOn : (lOn || rOn);
      if (on) likes.add(id); const m = la >= ra ? libMeta.likes[id] : rLA[id]; if (m) lm[id] = m;
    }
    const rPls = new Map((doc.playlists || []).map(p => [p.id, { id: p.id || 'pl' + Math.random().toString(36).slice(2, 8), name: p.name, ids: (p.tracks || []).map(idOf), ...(p.pic != null ? { pic: safeAva(p.pic) } : {}) }])), rPA = doc.plsAt || {};
    const pls = [], pm = {};
    for (const id of new Set([...lib.playlists.map(p => p.id), ...rPls.keys(), ...Object.keys(libMeta.pls), ...Object.keys(rPA)])) {
      const la = libMeta.pls[id]?.[1] || 0, ra = rPA[id]?.[1] || 0, lp = lib.playlists.find(p => p.id === id), rp = rPls.get(id);
      const m = la >= ra ? libMeta.pls[id] : rPA[id]; if (m) pm[id] = m;
      if (m?.[0] === 1) continue; // плейлист удалён позже, чем правился
      let p = la > ra ? lp || rp : ra > la ? rp || lp : lp || rp; if (!p) continue;
      if (p.pic == null) { const pic = (p === lp ? rp : lp)?.pic; if (pic != null) p = { ...p, pic }; } // прежняя версия Mix картинку не знает: не теряем её
      pls.push(p);
    }
    let gotListens = false; for (const [d, v] of Object.entries(doc.listens || {})) if (d !== deviceId && Array.isArray(v) && JSON.stringify(waveFx['listens:' + d]) !== JSON.stringify(v)) { waveFx['listens:' + d] = v; gotListens = true; }
    const mine = (doc.listens || {})[deviceId] || [], myLast = lib.listens.at(-1)?.at || 0, needPush = myLast > (mine.at(-1)?.at || 0) || (lib.profile?.at || 0) > (doc.profile?.at || 0);
    if (takeProfile(doc.profile)) { renewTierKeys(); if (view === 'profile') setTimeout(render); }
    libMeta = { likes: lm, pls: pm, far: nm.far, names: Object.fromEntries(Object.entries(nm.times).map(([c, v]) => [byCode(c)?.id || c, v])) }; db.put('kv', 'libMeta', libMeta);
    lib.likes = likes; lib.playlists = pls; libPrev = libState(); libHash = libSnap(); libEditAt = Math.max(libEditAt, at); db.put('kv', 'libEditAt', libEditAt);
    await writeLib(); rebuildOrder?.(); render(); renderNav(); paintLike();
    const same = (a, b) => a.size === b.size && [...a].every(x => b.has(x));
    if (!same(likes, rLikes) || pls.length !== rPls.size || pls.some(p => plKey(p) !== plKey(rPls.get(p.id) || {})) || JSON.stringify(pm) !== JSON.stringify(rPA) || nm.push || needPush) pushLibFile();
    if (gotListens) render();
  } catch (e) { console.warn('lib file', e); }
}
const saveSettings = () => { cloud?.schedule(); return db.put('kv', 'settings', settings); };
const saveTg = () => db.put('kv', 'tg', tgCfg);

// ---------- обложки и цвет ----------
const coverUrls = new Map();
async function coverUrl(id) {
  if (coverUrls.has(id)) return coverUrls.get(id);
  const b = await db.get('covers', id);
  const u = b ? URL.createObjectURL(b) : null;
  coverUrls.set(id, u);
  return u;
}
const thumbUrls = new Map(), thumbReady = new Map();
let thumbChain = Promise.resolve();
function thumbUrl(id) {
  if (thumbUrls.has(id)) return thumbUrls.get(id);
  const p = (async () => {
    let b = await db.get('covers', 'th2:' + id);
    if (!b) {
      const full = await db.get('covers', id);
      if (!full) return null;
      // по одной, чтобы при быстрой прокрутке не забить процессор
      b = await (thumbChain = thumbChain.catch(() => {}).then(async () => {
        // кадр из видео раньше сплющивался в квадрат: теперь берём из него квадрат с главным
        const bmp = await createImageBitmap(full), { cropOf, drawCrop } = await import('./fit.js');
        const c = drawCrop(bmp, cropOf(bmp, bmp.width, bmp.height, { frame: false }) || { x: 0, y: 0, s: Math.min(bmp.width, bmp.height) }, 112); bmp.close?.(); db.del('covers', 'th:' + id);
        return new Promise(r => c.toBlob(r, 'image/jpeg', .8));
      })).catch(() => full);
      db.put('covers', 'th2:' + id, b);
    }
    const u = URL.createObjectURL(b);
    thumbReady.set(id, u);
    return u;
  })();
  thumbUrls.set(id, p);
  return p;
}
const lockArt = new Map(); // обложки для экрана блокировки, см. mediaMeta
async function setCover(t, blob) {
  for (const k of [...lockArt.keys()]) if (k.startsWith(t.id + ':')) lockArt.delete(k);
  await db.put('covers', t.id, blob);
  const old = coverUrls.get(t.id); if (old) URL.revokeObjectURL(old);
  coverUrls.delete(t.id);
  thumbUrls.delete(t.id); thumbReady.delete(t.id); db.del('covers', 'th2:' + t.id);
  t.cover = true; delete t.look; if (t.coverOriginal) delete t.artLogo;
  try { t.tone = await toneOf(blob); } catch {}
  await saveTrack(t);
  updateRow(t.id);
  if (t.id === curId) { paintNow(); applyTone(t); mediaMeta(t); }
}
// Самый «живой» цвет обложки — им красится фон и акценты
async function toneOf(blob) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas'); c.width = c.height = 28;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, 28, 28); bmp.close?.(); // не закрыть — iPhone держит распакованную обложку в памяти и потом выгружает Mix
  const px = g.getImageData(0, 0, 28, 28).data;
  let x = 0, y = 0, w = 0, sat = 0;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i] / 255, gg = px[i + 1] / 255, b = px[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, d = mx - mn;
    if (d < .08) continue;
    const s = d / (1 - Math.abs(2 * l - 1));
    let h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
    h *= 60;
    const wt = s * s * (1 - Math.abs(l - .5) * 1.4);
    x += Math.cos(h * Math.PI / 180) * wt; y += Math.sin(h * Math.PI / 180) * wt; w += wt; sat += s * wt;
  }
  if (!w) return [hash(blob.size + ''), 15];
  return [Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360), Math.round(Math.min(100, sat / w * 110))];
}
const toneFor = t => t?.tone || [t ? hash(t.title + t.artist) : 356, 80];
// Три главных цвета обложки — для цветных шаров на фоне
async function paletteOf(blob) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, 32, 32); bmp.close?.();
  const px = g.getImageData(0, 0, 32, 32).data, bins = [...Array(12)].map(() => ({ r: 0, g: 0, b: 0, w: 0 }));
  let col = 0, lum = 0;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i] / 255, gg = px[i + 1] / 255, b = px[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, d = mx - mn;
    lum += l;
    if (d < .12 || l < .08 || l > .9) continue; // серое, чёрное и белое на шары не годится
    const s = d / (1 - Math.abs(2 * l - 1));
    let h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
    h = (h * 60 + 360) % 360;
    const bin = bins[Math.floor(h / 30)], wt = s * s;
    col++; bin.r += px[i] * wt; bin.g += px[i + 1] * wt; bin.b += px[i + 2] * wt; bin.w += wt;
  }
  const top = bins.filter(x => x.w > .5).sort((a, b) => b.w - a.w).slice(0, 3).map(x => [x.r / x.w, x.g / x.w, x.b / x.w].map(Math.round));
  // почти нет цвета (чёрная, белая, серая обложка) — фон тоже делаем чёрно-серым
  // мало цвета, но он яркий (тёмная обложка с красным пятном) — берём это пятно
  const bestW = Math.max(0, ...bins.map(x => x.w)), vividSpot = col >= 30 && bestW / Math.max(1, col) > .3;
  if (col < 160 && !vividSpot) { const m = []; m.mono = lum / 1024; return m; }
  return top;
}
const palCache = new Map();
let lastPal = [[], [0, 0]];
function setPalette(pal, tone) {
  lastPal = [pal, tone];
  const [h, s] = tone, r = document.documentElement.style;
  // не хватило ярких цветов — добираем соседними оттенками основного
  const fill = [`hsl(${h} ${Math.max(55, s)}% 58%)`, `hsl(${(h + 40) % 360} ${Math.max(55, s)}% 55%)`, `hsl(${(h + 320) % 360} ${Math.max(50, s)}% 50%)`];
  // цвета обложки часто тёмные и тусклые: на фоне они пропадают, поэтому делаем их ярче и сочнее, сохраняя оттенок
  const vivid = ([R, G, B]) => {
    const r1 = R / 255, g1 = G / 255, b1 = B / 255, mx = Math.max(r1, g1, b1), mn = Math.min(r1, g1, b1), d = mx - mn;
    let hh = !d ? 0 : mx === r1 ? ((g1 - b1) / d) % 6 : mx === g1 ? (b1 - r1) / d + 2 : (r1 - g1) / d + 4;
    hh = Math.round((hh * 60 + 360) % 360);
    const l = (mx + mn) / 2, ss = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    return `hsl(${hh} ${Math.round(Math.max(.5, Math.min(.8, ss)) * 100)}% ${Math.round(Math.min(.52, Math.max(.42, l)) * 100)}%)`;
  };
  if (pal.mono != null) { // бесцветная обложка: чёрная → чёрное, серая → серое, белая → светло-серое
    const L = pal.mono < .22 ? [14, 9, 20] : pal.mono < .55 ? [42, 30, 52] : [66, 52, 40]; for (let i = 0; i < 3; i++) r.setProperty('--c' + (i + 1), `hsl(250 6% ${L[i]}%)`); setToneVars(250, 8); return; }
  // акцент кнопок и значков — тоже из главного цвета обложки, а не из запасного тона по названию
  if (pal[0]) { const [R, G, B] = pal[0].map(v => v / 255), mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
    let hh = !d ? 0 : mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; hh = (hh * 60 + 360) % 360;
    setToneVars(hh, Math.max(60, Math.min(100, d / (1 - Math.abs(mx + mn - 1)) * 100))); }
  for (let i = 0; i < 3; i++) r.setProperty('--c' + (i + 1), pal[i] ? vivid(pal[i]) : fill[i]);
}
// Светлоту подбираем по настоящему контрасту: у жёлтого и синего с одной и той же «яркостью» он очень разный
const hslLum = (h, s, l) => { s /= 100; l /= 100; const f = n => { const k = (n + h / 30) % 12, c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(0) + .7152 * f(8) + .0722 * f(4); };
const contrast = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
const hslFor = (h, s, l, dir, ok) => { while (l > 8 && l < 94 && !ok(hslLum(h, s, l))) l += dir; return `hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${l}%)`; };
// цвет следующей песни: тёмный для кнопки (на нём белый текст) и светлый для её начала в волне
function setNextTone(pal, tone) {
  let [h, s] = tone;
  if (pal?.mono != null) { h = 250; s = 6; }
  else if (pal?.[0]) { const [R, G, B] = pal[0].map(v => v / 255), mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
    h = !d ? 0 : mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; h = (h * 60 + 360) % 360; s = d / (1 - Math.abs(mx + mn - 1)) * 100; }
  s = s < 10 ? s : Math.max(45, Math.min(75, s));
  const r = document.documentElement.style;
  r.setProperty('--b', hslFor(h, s, 34, -1, l => contrast(l, 1) >= 5.5)); r.setProperty('--b2', hslFor(h, s, 62, 1, l => contrast(l, .01) >= 6));
}
// Цвет обложки меняется плавно (1,2 с): анимируем сами, без CSS @property — его Safari на iPhone ломал
let toneNow = null, toneAnim = 0;
function setToneVars(h, s) {
  const r = document.documentElement.style, put = (a, b) => { r.setProperty('--h', a.toFixed(1)); r.setProperty('--s', b.toFixed(1) + '%'); if (skin()) r.setProperty('--a', hslFor(a, Math.min(84, b), 64, 1, l => contrast(l, .012) >= 5.5)); };
  cancelAnimationFrame(toneAnim);
  if (!toneNow || skin()?.toneNow || matchMedia('(prefers-reduced-motion: reduce)').matches) { toneNow = [h, s]; put(h, s); return; }
  const [h0, s0] = toneNow, dh = ((h - h0 + 540) % 360) - 180, t0 = performance.now(), D = 1200; // по кругу цветов коротким путём
  const step = now => {
    const k = Math.min(1, (now - t0) / D), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    toneNow = [(h0 + dh * e + 360) % 360, s0 + (s - s0) * e]; put(...toneNow);
    if (k < 1) toneAnim = requestAnimationFrame(step);
  };
  toneAnim = requestAnimationFrame(step);
}
const applyTone = t => setToneVars(...toneFor(t));
function coverHTML(t, cls = 'cov') {
  const ch = toneFor(t)[0], letter = esc((t.artist || t.title || '♪').trim()[0]?.toUpperCase() || '♪');
  if (!t.cover && t.art) return `<img class="${cls}" src="${esc(t.art)}" alt="" decoding="async" style="--ch:${ch}">`;
  const ready = thumbReady.get(t.id);
  return t.cover ? `<img class="${cls}" data-cid="${esc(t.id)}"${ready ? ` src="${ready}"` : ''} alt="" style="--ch:${ch}">`
    : `<span class="${cls}" style="--ch:${ch}">${letter}</span>`;
}
// Подставляем картинки в только что нарисованные строки; большая нужна только в большом плеере
async function hydrate(img, big) {
  const id = img.dataset.cid;
  const u = await (big ? coverUrl(id) : thumbUrl(id));
  if (u && img.dataset.cid === id) img.src = u;
}
function hydrateIn(el, big = false) { for (const img of $$(big ? 'img[data-cid]' : 'img[data-cid]:not([src])', el)) hydrate(img, big); }

// ---------- библиотека ----------
function rebuildOrder() { creditCache = albumMemo = null; order = [...tracks.values()].sort((a, b) => b.addedAt - a.addedAt).map(t => t.id); }

let libFilter = '', artStyles = [];
const LIB_FILTERS = [['', 'Всё'], ['dl', 'Скачано'], ['new', 'Добавлено недавно'], ['old', 'Давно не слушал'], ['liked', 'Любимое']];
function libFilterIds(ids) {
  if (!libFilter) return ids;
  if (libFilter === 'dl') return ids.filter(id => tracks.get(id)?.downloaded);
  if (libFilter === 'new') { const from = Date.now() - 14 * 864e5; return ids.filter(id => (tracks.get(id)?.addedAt || 0) > from); }
  if (libFilter === 'liked') return ids.filter(id => lib.likes.has(id));
  const last = {}; for (const l of lib.listens) last[l.id] = Math.max(last[l.id] || 0, l.at || 0);
  for (const h of lib.history) last[h.id] = Math.max(last[h.id] || 0, h.at || 0);
  const from = Date.now() - 30 * 864e5; return ids.filter(id => last[id] && last[id] < from);
}
function viewIds() {
  let ids;
  if (view === 'all' || view === 'fix' || view === 'wave' || view === 'wish') ids = order;
  else if (view === 'liked') ids = order.filter(id => lib.likes.has(id));
  else if (view === 'recent') ids = [...new Set(lib.history.map(h => h.id))].filter(id => tracks.has(id)).slice(0, 500); // не больше 500, чтобы список не тормозил
  else if (view.startsWith('artist:')) { const k = view.slice(7), idx = creditIndex(); ids = order.filter(id => idx.get(id).some(p => p.key === k)); }
  else if (view === 'artists' || view === 'albums') ids = order;
  else if (view.startsWith('album:')) return (albumByKey(view.slice(6))?.ids || []).slice().sort((x, y) => (tracks.get(x).trackNo || 99) - (tracks.get(y).trackNo || 99));
  else if (view.startsWith('webartist:')) ids = [];
  else if (smartName(view)) ids = smartIds(view);
  else if (view.startsWith('collab:')) ids = order.filter(id => tracks.get(id)?.collab === view.slice(7));
  else if (view === 'news' || view === 'stats' || view === 'dups' || view === 'settings') ids = [];
  else ids = (lib.playlists.find(p => p.id === view)?.ids || []).filter(id => tracks.has(id));
  if (view === 'all') ids = libFilterIds(ids);
  if (view !== 'recent') ids = sortIds(ids);
  return query ? findIn(query, ids, id => { const t = getT(id); return t.title + ' ' + t.artist + ' ' + (t.album || ''); }) : ids; // точное сначала, похожее следом
}
const ru = (a, b) => String(a || '').localeCompare(String(b || ''), 'ru', { sensitivity: 'base', numeric: true });
function sortIds(ids) {
  if (smartName(view)) return ids; // у подборок свой порядок: «Часто слушаю» — по числу прослушиваний, «Микс дня» — как собран
  const key = settings.sort;
  // «по дате добавления» в плейлисте значит «как сложено в плейлисте»
  if (key === 'added-desc' && lib.playlists.some(p => p.id === view)) return ids;
  const plays = key === 'plays' ? lib.listens.reduce((m, l) => (m[l.id] = (m[l.id] || 0) + 1, m), {}) : null;
  const known = t => t.released || (key === 'released-old' ? '9' : ''); // без даты выхода — в конец списка
  const cmp = {
    'added-desc': (a, b) => b.addedAt - a.addedAt,
    'added-asc': (a, b) => a.addedAt - b.addedAt,
    title: (a, b) => ru(a.title, b.title),
    artist: (a, b) => ru(a.artist, b.artist) || ru(a.album, b.album) || ru(a.title, b.title),
    album: (a, b) => ru(a.album, b.album) || ru(a.title, b.title),
    'released-new': (a, b) => known(b).localeCompare(known(a)),
    'released-old': (a, b) => known(a).localeCompare(known(b)),
    duration: (a, b) => (b.duration || 0) - (a.duration || 0),
    plays: (a, b) => (plays[b.id] || 0) - (plays[a.id] || 0),
  }[key];
  return cmp ? ids.slice().sort((x, y) => cmp(tracks.get(x), tracks.get(y))) : ids;
}
const badArtist = n => n.length > 40 || /@|https?:|t\.me|\d{4,}/i.test(n) || !/[\p{L}\p{N}]/u.test(n);
// Кому принадлежит трек. «GUF, Slim» — это два автора, а не один новый.
let creditCache = null;
function creditIndex() {
  if (creditCache) return creditCache;
  const rows = [...tracks.values()], solo = soloArtists(rows), whole = {};
  for (const t of rows) { const k = artistParts(t.artist)[0]?.key; if (k) whole[k] = (whole[k] || 0) + 1; }
  creditCache = new Map(rows.map(t => {
    let c = creditsOf(t.artist, solo);
    const parts = artistParts(t.artist);
    // никто из участников не встречается сам по себе: повторяется — значит группа, разово — записываем на первого
    if (c.length === 1 && parts.length > 1 && whole[parts[0].key] < 2) c = [parts[1]];
    const tidy = p => { const name = p.name.replace(/^(?:группа|гр\.)\s+/i, '').trim(); return name === p.name ? p : { key: normKey(name), name }; };
    return [t.id, c.filter(p => !badArtist(p.name)).map(tidy)];
  }));
  // склеиваем клоны: одно имя, записанное по-разному, становится одним автором с самым частым (проверенным) написанием
  const counts = new Map();
  for (const t of rows) for (const p of creditCache.get(t.id)) {
    const c = counts.get(p.key) || counts.set(p.key, { name: p.name, n: 0, sure: 0 }).get(p.key);
    c.n++; if (t.verified || t.conf) c.sure = 1;
  }
  const alias = artistAliases(counts);
  for (const [id, list] of creditCache) {
    const seen = new Set();
    creditCache.set(id, list.map(p => { const k = alias.get(p.key) || p.key; return k === p.key ? p : { key: k, name: counts.get(k).name }; }).filter(p => !seen.has(p.key) && seen.add(p.key)));
  }
  return creditCache;
}
function artistGroups() {
  const m = new Map(), idx = creditIndex();
  // автор появляется в списке, только если он указан первым хотя бы у одного трека
  for (const id of order) {
    const t = tracks.get(id), p = idx.get(id)?.[0];
    if (!p) continue;
    const g = m.get(p.key) || m.set(p.key, { key: p.key, name: p.name, n: 0, cover: null, sample: t, sure: false }).get(p.key);
    if (t.verified && !g.sure) { g.name = p.name; g.sure = true; } // проверенное написание важнее случайного
    g.own = (g.own || 0) + 1;
  }
  // имя из одного нераспознанного файла — скорее мусор, чем автор: прячем до распознавания
  for (const [k, g] of m) if (!g.sure && g.own < 2) m.delete(k);
  // гости считаются у тех авторов, что уже есть
  for (const id of order) {
    const t = tracks.get(id);
    for (const p of idx.get(id) || []) {
      const g = m.get(p.key);
      if (g) { g.n++; if (!g.cover && t.cover) g.cover = t; }
    }
  }
  const all = [...m.values()].sort((x, y) => ru(x.name, y.name));
  return query ? findIn(query, all, g => g.name) : all;
}
function renderArtists() {
  const groups = artistGroups(), empty = $('#empty');
  $('#viewTitle').firstChild.textContent = 'Авторы';
  $('#viewSub').textContent = groups.length ? plural(groups.length, 'автор', 'автора', 'авторов') : '';
  empty.hidden = !!groups.length;
  if (!groups.length) empty.innerHTML = query ? `<h2>Никого не нашлось</h2><p>По запросу «${esc(query)}» авторов нет.</p>` : '<h2>Пока нет авторов</h2><p>Они появятся, когда в библиотеке будет музыка.</p>';
  const rows = $('#rows');
  const unsure = order.filter(id => !tracks.get(id).verified).length;
  rows.innerHTML = groups.length ? `<li class="artists">${unsure ? `<button class="artist unsure" data-view="fix"><span class="cov" style="--ch:40">?</span><b>Не распознано</b><small>${tracksWord(unsure)}</small></button>` : ''}${groups.map(g => `<button class="artist" data-view="artist:${esc(g.key)}">${coverHTML(g.cover || g.sample)}<b>${esc(g.name)}</b><small>${tracksWord(g.n)}</small></button>`).join('')}</li>` : '';
  hydrateIn(rows);
}
const norm2 = s => normKey(String(s || '').replace(/\s*[-–—]\s*(single|ep)$/i, ''));
// Все альбомы библиотеки, даже из одной песни. Какие треки складываются в один альбом — в albums.js
function allAlbums() {
  if (albumMemo) return albumMemo;
  albumMemo = groupAlbums(order.map(id => tracks.get(id)));
  for (const g of albumMemo) g.cover = g.list.find(t => t.cover) || null;
  return albumMemo;
}
const albumByKey = k => findAlbum(allAlbums(), k);
function albumGroups() {
  // одна песня без трек-листа — обычно сингл, в список не берём; но альбом, вписанный человеком, показываем всегда
  const all = allAlbums().filter(g => g.ids.length > 1 || g.total > 1 || g.list.some(t => t.albumBy)).sort((x, y) => y.ids.length - x.ids.length || ru(x.artist, y.artist));
  return query ? findIn(query, all, g => g.name + ' ' + g.artist) : all;
}
const albumsLeft = () => { let n = 0; if (hunting) for (const t of tracks.values()) if (t.renew || wantsAlbum(t)) n++; return n; };
function renderAlbums() {
  const groups = albumGroups(), empty = $('#empty');
  $('#viewTitle').firstChild.textContent = 'Альбомы';
  albumsN = groups.length; paintAlbumsSub();
  empty.hidden = !!groups.length;
  if (!groups.length) empty.innerHTML = '<h2>Альбомов пока нет</h2><p>Они соберутся сами, когда Mix распознает треки и узнает, с каких они альбомов.</p>';
  const rows = $('#rows');
  rows.innerHTML = groups.length ? `<li class="artists albums">${groups.map(g => `<button class="artist album" data-view="album:${esc(g.key)}">${coverHTML(g.cover || tracks.get(g.ids[0]))}<b>${esc(g.name)}</b><small>${esc(g.artist)}</small><em>${g.total > g.ids.length ? `есть ${g.ids.length} из ${g.total}` : g.total && g.total <= g.ids.length ? 'весь альбом' : tracksWord(g.ids.length)}</em></button>`).join('')}</li>` : '';
  hydrateIn(rows);
}
let albumsN = 0;
function paintAlbumsSub() {
  const left = albumsLeft();
  $('#viewSub').textContent = [albumsN ? plural(albumsN, 'альбом', 'альбома', 'альбомов') : '', left ? `Уточняю альбомы: осталось ${left}` : ''].filter(Boolean).join('. ');
}
// Чего не хватает в альбоме: трек-лист из каталога минус то, что есть
async function paintAlbumMissing(g) {
  const box = $('#extra'); box.innerHTML = '';
  if (!g?.albumId || !navigator.onLine) return;
  const songs = await albumTracks(g.albumId).catch(() => []);
  if (view !== 'album:' + g.key) return;
  if (!songs.length) return;
  // Весь альбом одним списком по порядку: свои треки как обычно, недостающие — серые и не играют
  const have = g.ids.map(id => tracks.get(id)), used = new Set();
  const merged = songs.map(s => { const t = have.find(x => !used.has(x) && sameTrack(s, x)); if (t) used.add(t); return { s, t }; });
  const rest = have.filter(t => !used.has(t)); // свои треки, которых нет в трек-листе каталога (бонусы, другие версии)
  albumMissing = merged.filter(m => !m.t).map(m => m.s);
  if (!albumMissing.length && !rest.length) return;
  let k = 0;
  const ghost = (s, n) => `<li class="row ghost" data-mi="${k++}"><span class="idx"><span class="num">${n}</span></span>${s.art ? `<img class="cov" src="${esc(s.art)}" alt="" loading="lazy">` : '<span class="cov"></span>'}
    <span class="ttl"><span class="t">${esc(s.title)}</span><span class="a">${esc(s.artist)} · нет в библиотеке</span></span><span class="alb"></span>
    <button class="ib" data-miss="wish" title="В «Хочу скачать»"><svg><use href="#i-plus"/></svg></button>${settings.musicBot ? '<button class="ib" data-miss="find" title="Найти через бота в Telegram"><svg><use href="#i-tg"/></svg></button>' : '<span></span>'}
    <span class="dur">${fmt(s.duration)}</span><span></span></li>`;
  clearList(); listFrom = -2; // список короткий: рисуем целиком, без подгрузки при прокрутке
  const rows = $('#rows');
  rows.innerHTML = merged.map((m, i) => m.t ? rowHTML(m.t, m.s.trackNo || i + 1) : ghost(m.s, m.s.trackNo || i + 1)).join('') + rest.map((t, i) => rowHTML(t, songs.length + i + 1)).join('');
  hydrateIn(rows);
  $('#empty').hidden = true;
  listSub = `есть ${have.length} из ${songs.length}` + (albumMissing.length ? ' · серых у тебя нет' : ''); paintSub();
}
function paintWebList(head, note, list, numbered = false) {
  albumMissing = list;
  $('#extra').innerHTML = `<div class="sechead"><div><b>${esc(head)}</b><small>${esc(note)}</small></div></div>
    <ul class="rows">${list.map((s, i) => `<li class="sug" data-mi="${i}"><span class="art-wrap">${s.art ? `<img src="${esc(s.art)}" alt="" loading="lazy">` : ''}${s.preview ? '<button data-wish="play" title="Послушать 30 секунд"><svg><use href="#i-play"/></svg></button>' : ''}</span><span class="ttl"><span class="t">${numbered && s.trackNo ? s.trackNo + '. ' : ''}${esc(s.title)}</span><span class="a">${esc(s.artist)}${s.album && !numbered ? ' — ' + esc(s.album) : ''}</span></span>
    <span class="acts"><button class="ib" data-miss="wish" title="В «Хочу скачать»"><svg><use href="#i-plus"/></svg></button>${settings.musicBot ? '<button class="btn primary wishfind" data-miss="find" title="Открыть бота в Telegram"><svg><use href="#i-tg"/></svg>Найти</button>' : ''}</span></li>`).join('')}</ul>`;
}
// Поиск любой песни: каталоги iTunes и Deezer, ниже своих треков
let webQ = '', webT;
function paintWebSearch() {
  clearTimeout(webT);
  const q = query;
  if (q.length < 3 || !navigator.onLine || !['all', 'wave', 'liked', 'recent', 'artists', 'albums'].includes(view)) return;
  webT = setTimeout(async () => {
    webQ = q;
    $('#extra').innerHTML = '<div class="sechead"><div><b>В интернете</b><small>Ищу…</small></div></div>';
    const ask = s => Promise.all([Promise.race([searchItunes(s, 25, 'RU').catch(() => []), new Promise(ok => setTimeout(ok, 3500, []))]), searchDeezer(s, 40).catch(() => []), searchArtists(s).catch(() => [])]), name = s => s.artist + ' ' + s.title;
    let [it, dz, ar] = await ask(q), qx = q;
    // каталог не понял запрос: пробуем другую раскладку и латиницу
    if (!findIn(q, [...it, ...dz], name).length && !findIn(q, ar, x => x.name).length) for (const s of new Set([toLatin(q), otherLayout(q)])) {
      if (!s || s === q || webQ !== q) continue; const [a, b, c] = await ask(s);
      if (findIn(s, [...a, ...b], name).length || findIn(s, c, x => x.name).length) { it = [...a, ...it]; dz = [...b, ...dz]; ar = [...c, ...ar]; qx = s; break; }
    }
    // «кизару»: песни нашлись, а сам артист в каталоге записан латиницей, берём его имя из песен
    if (!ar.some(x => fits(qx, x.name) > 1)) { const nm = [...it, ...dz].find(s => fits(qx, s.artist) > 1)?.artist || toLatin(qx); if (nm) { const more = await searchArtists(nm).catch(() => []); const sure = more.filter(x => fits(qx, x.name) > 1); ar = sure.length ? sure : ar.concat(more); } }
    if (webQ !== q || query !== q) return;
    const ly = lyricHits(q);
    const lyHTML = ly.length ? `<div class="sechead"><div><b>Найдено по тексту песни</b><small>Среди твоих треков</small></div></div><ol class="toplist">${ly.map(x => { const t = tracks.get(x.id); return `<li data-stat-play="${esc(t.id)}">${coverHTML(t)}<span class="ttl"><span class="t">${esc(t.title)} — ${esc(t.artist || '')}</span><span class="a">…${esc(x.snip)}…</span></span></li>`; }).join('')}</ol>` : '';
    const groups = artistGroups(), qk = normKey(q);
    const arts = findIn(qx, ar, x => x.name).concat(ar.filter(x => qk.includes(normKey(x.name)))).filter((x, i, a) => a.indexOf(x) === i).slice(0, 6);
    const artHTML = arts.length ? `<div class="sechead"><div><b>Авторы</b><small>Нажми — откроется вся дискография</small></div></div><ul class="rows"><li class="artists">${arts.map(x => {
      const mine = groups.find(g => g.key === normKey(x.name));
      return `<button class="artist" data-view="${mine ? 'artist:' + esc(mine.key) : 'webartist:' + esc(encodeURIComponent(x.name))}">${x.pic ? `<img class="cov" src="${esc(x.pic)}" alt="" loading="lazy" style="border-radius:50%">` : '<span class="cov">?</span>'}<b>${esc(x.name)}</b><small>${mine ? tracksWord(mine.n) + ' у тебя' : 'нет в библиотеке'}</small></button>`;
    }).join('')}</li></ul>` : '';
    const seen = new Set(), key = s => normKey(s.artist + ' ' + s.title), mine = [...tracks.values()];
    let list = [...it, ...dz].filter(s => { const k = key(s); if (seen.has(k)) return false; seen.add(k); return true; })
      .filter(s => !mine.some(t => sameTrack(s, t)));
    // выше то, где нашлись все слова запроса (Мияги = Miyagi: сравниваем в транслите)
    const fit = new Map(list.map(s => [s, fits(qx, name(s))]));
    list.sort((x, y) => fit.get(y) - fit.get(x)); list.splice(40);
    if (!list.length) { $('#extra').innerHTML = (lyHTML + artHTML) || '<div class="sechead"><div><b>В интернете</b><small>Ничего не нашлось</small></div></div>'; return; }
    paintWebList('Найдено в интернете', 'Плюс — в «Хочу скачать»', list);
    if (artHTML) $('#extra').insertAdjacentHTML('afterbegin', artHTML);
    if (lyHTML) $('#extra').insertAdjacentHTML('afterbegin', lyHTML);
  }, 500);
}
let albumMissing = [];
// Альбом из дискографии, которого нет в библиотеке
const webAlbums = new Map();
const webAlbum = key => { const w = webAlbums.get(key); return w && { key, name: w.name, artist: w.artist, ids: [], total: w.total, albumId: w.id }; };
// Карточка артиста: все его альбомы (есть X из N) и чего у тебя нет
let catFor = '';
async function paintArtistCatalog() {
  const g = view.startsWith('webartist:') ? { key: 'w' + normKey(decodeURIComponent(view.slice(10))), name: decodeURIComponent(view.slice(10)), web: true } : artistGroups().find(x => x.key === view.slice(7));
  if (!g || !navigator.onLine) return;
  const v = view; catFor = v;
  const box = $('#disc');
  const cache = await db.get('kv', 'cat4:' + g.key);
  if (!cache) box.innerHTML = '<div class="sechead"><div><b>Дискография</b><small>Ищу альбомы…</small></div></div>';
  if (view !== v || catFor !== v) return;
  if (cache?.cat?.albums.length) drawCatalog(box, g, cache.cat); // сохранённое видно сразу, свежее заменит его
  // альбом есть у тебя, а в сохранённом списке его нет: список устарел раньше срока
  const has = new Set((cache?.cat?.albums || []).flatMap(x => [x.name, x.alt]).filter(Boolean).map(albumKeyOf));
  const behind = [...tracks.values()].some(t => t.verified && t.albumId && t.album && normKey(t.albumArtist || t.artist) === normKey(g.name) && !has.has(albumKeyOf(t.album)));
  if (cache?.cat && Date.now() - cache.at < (behind ? 36e5 : 864e5) && cache.v === 2) return;
  let cat = await artistCatalog(g.name, knownFor(g.name)).catch(() => null);
  if (cache?.cat && (cat?.albums.length || 0) < cache.cat.albums.length * .7) cat = cache.cat; // один из каталогов не ответил: оставляем прежний список
  else if (cat) db.put('kv', 'cat4:' + g.key, { at: Date.now(), v: 2, cat });
  if (view !== v || catFor !== v) return;
  if (cat?.albums.length && JSON.stringify(cat) === JSON.stringify(cache?.cat)) return;
  if (!cat?.albums.length) { box.innerHTML = '<div class="sechead"><div><b>Дискография</b><small>Не нашлась в каталоге или он сейчас недоступен — открой артиста чуть позже</small></div></div>'; return; }
  drawCatalog(box, g, cat);
}
function drawCatalog(box, g, cat) {
  const idx = creditIndex(), gk = g.web ? normKey(g.name) : g.key, mine = order.map(id => tracks.get(id)).filter(t => idx.get(t.id)?.some(p => p.key === gk));
  const own = allAlbums();
  const tile = al => {
    const key = 'i' + al.id, k = albumKeyOf(al.name), k2 = al.alt ? albumKeyOf(al.alt) : k;
    webAlbums.set(key, { id: al.id, name: al.name, artist: al.artist, total: al.total });
    const have = mine.filter(t => t.album && [k, k2].includes(albumKeyOf(t.album))).length;
    const tag = al.total && have >= al.total ? 'весь альбом' : have ? (al.total ? `есть ${have} из ${al.total}` : `есть ${have}`) : al.total ? tracksWord(al.total) : 'нет в библиотеке';
    const lib = have ? own.find(g => (g.base === k || g.base === k2) && g.list.some(t => mine.includes(t))) : null;
    return `<button class="artist album${have ? '' : ' ghost'}" data-view="album:${esc(lib ? lib.key : key)}">${al.art ? `<img class="cov" src="${esc(al.art)}" alt="" loading="lazy">` : '<span class="cov">?</span>'}<b>${esc(al.name)}</b><small>${al.year}${al.single ? ' · сингл' : al.ep ? ' · EP' : ''}</small><em>${tag}</em></button>`;
  };
  const albums = cat.albums.filter(x => !x.single), singles = cat.albums.filter(x => x.single);
  document.body.classList.add('artview');
  const heroPic = cat.pic || cat.albums.find(x => x.art)?.art || mine.find(t => t.art)?.art || '';
  const years = cat.albums.map(x => +x.year).filter(Boolean), since = years.length ? Math.min(...years) : 0;
  box.innerHTML = `<div class="arthead arthero${cat.pic ? ' hasface' : ''}">${heroPic ? `<img class="ah-bg" src="${esc(heroPic)}" alt="" aria-hidden="true"><img class="ah-pic" src="${esc(heroPic)}" alt="">` : ''}<div class="ah-txt"><small class="ah-kind">Артист${since ? ' · с ' + since + ' года' : ''}</small><b>${esc(g.web ? cat.name : g.name)}</b><small>${plural(albums.length, 'альбом', 'альбома', 'альбомов')} · ${plural(singles.length, 'сингл', 'сингла', 'синглов')} · у тебя ${tracksWord(mine.length)}</small>${mine.length ? '<div class="ah-acts"><button class="btn primary" data-act="heroPlay"><svg><use href="#i-play"/></svg>Слушать</button><button class="btn" data-act="heroShuffle"><svg><use href="#i-shuffle"/></svg>Вперемешку</button></div>' : ''}</div></div>
    <div class="sechead"><div><b>Дискография: ${plural(albums.length, 'альбом', 'альбома', 'альбомов')}${singles.length ? `, ${plural(singles.length, 'сингл', 'сингла', 'синглов')}` : ''}</b><small>Нажми на альбом — увидишь, каких песен не хватает</small></div></div>
    <ul class="rows"><li class="artists albums">${albums.map(tile).join('')}</li></ul>
    ${singles.length ? `<div class="sechead"><div><b>Синглы</b></div></div><ul class="rows"><li class="artists albums">${singles.map(tile).join('')}</li></ul>` : ''}
    <div class="sechead"><div><b>Треки у тебя: ${mine.length}</b></div></div>`;
  paintArtistTop(box, cat, mine);
}
// ---------- умные плейлисты: собираются сами из прослушиваний ----------
const SMART = {
  'smart:day': 'Микс дня',
  'smart:month': 'Любимое за месяц',
  'smart:often': 'Часто слушаю',
  'smart:forgot': 'Давно не слушал',
  'smart:new': 'Новое в канале',
  'smart:repeat': 'На повторе',
  'smart:night': 'Ночное',
  'smart:unheard': 'Ещё не слушал',
  'smart:thisday': 'В этот день',
};
// Настроение — по темпу и громкости, жанры — самые частые в библиотеке
const MOODS = { 'mood:calm': 'Спокойное', 'mood:energy': 'Энергичное' };
function topGenres(n = 4) {
  const c = {};
  for (const t of tracks.values()) if (t.genre && !t.previewOnly) c[t.genre] = (c[t.genre] || 0) + 1;
  return Object.entries(c).filter(([, k]) => k >= 5).sort((a, b) => b[1] - a[1]).slice(0, n).map(([g]) => g);
}
const smartEntries = () => [...Object.entries(SMART), ...Object.entries(MOODS), ...topGenres().map(g => ['genre:' + g, g])];
const smartName = v => SMART[v] || MOODS[v] || (v.startsWith('genre:') ? v.slice(6) : null);
// Микс дня: собирается один раз в сутки (новый день с 5 утра) и до следующего утра не меняется
let dayMix = null; // { day, ids, last, fresh }
function dayIds() {
  if (!libReady) return [];
  const day = mixDay(), had = dayMix?.day === day, live = had ? dayMix.ids.filter(id => tracks.has(id)) : [];
  // пересобираем и посреди дня, если микс собрался, пока музыки почти не было
  if (!had || (live.length < DAY_MIX.SIZE && tracks.size > live.length + 5)) {
    const last = had ? dayMix.last : dayMix?.ids || [];
    const ids = buildDayMix({ library: [...tracks.values()], listens: everyListen(), likes: lib.likes, taste: currentTaste(), last });
    if (!had || ids.length > live.length) { dayMix = { day, ids, last, fresh: had ? dayMix.fresh : [] }; db.put('kv', 'dayMix', dayMix).catch(() => {}); fillDayFresh(); }
  }
  const own = dayMix.ids.filter(id => tracks.has(id)); if (!own.length) return [];
  const mine = [...tracks.values()], fresh = settings.waveSimilar && navigator.onLine ? dayMix.fresh.filter(x => !waveFx['d:' + fxKey(x.artist, x.title)] && !mine.some(t => !t.previewOnly && sameTrack(x, t))) : [];
  return weave(own, fresh.map(x => previewTrack(x).id));
}
// Пять новых от похожих артистов берём из подборки Волны, когда она готова
function fillDayFresh() {
  if (!dayMix || dayMix.fresh.length || !sug.items.length) return;
  const who = new Set(), out = [], mine = new Set([...creditIndex().values()].flat().map(p => p.key)), known = x => creditsOf(x.artist).some(c => mine.has(c.key));
  for (const x of [...sug.items].sort((a, b) => known(a) - known(b))) { // сначала артисты, которых у тебя ещё нет; ссылки Deezer живут недолго, до вечера не дотянут
    const k = normKey(x.artist); if (!x.preview || /dzcdn/.test(x.preview) || who.has(k)) continue;
    who.add(k); out.push({ artist: x.artist, title: x.title, album: x.album, art: x.art, preview: x.preview, released: x.released, because: x.because, seed: x.seed });
    if (out.length === DAY_MIX.FRESH) break;
  }
  if (!out.length) return;
  dayMix.fresh = out; db.put('kv', 'dayMix', dayMix).catch(() => {});
  if (view === 'smart:day') render();
}
// своя картинка плейлиста: маленький квадрат, хранится в самом плейлисте и вместе с ним попадает на другие устройства
const plOf = id => id.startsWith('collab:') ? (settings.collabs || []).find(c => c.id === id.slice(7)) : lib.playlists.find(p => p.id === id);
const plPic = (p, cls = 'cov') => { const s = safeAva(p?.pic); return s ? `<img class="${cls}" src="${s}" alt="">` : ''; };
async function squarePic(blob) {
  // фото с телефона бывает на 48 мегапикселей: сразу уменьшаем, чтобы не занять всю память
  const bmp = await createImageBitmap(blob, { resizeWidth: 1200, resizeQuality: 'high' }).catch(() => createImageBitmap(blob)), { cropOf, drawCrop } = await import('./fit.js');
  let q = null; try { q = cropOf(bmp, bmp.width, bmp.height, { frame: false }); } catch {}
  const s = Math.min(bmp.width, bmp.height), c = drawCrop(bmp, q || { x: (bmp.width - s) / 2 / bmp.width, y: (bmp.height - s) / 2 / bmp.height, s }, 400); bmp.close?.();
  let k = .86, d = c.toDataURL('image/jpeg', k); while (d.length > 60000 && k > .35) d = c.toDataURL('image/jpeg', k -= .1);
  if (!safeAva(d)) throw new Error('pic'); return d;
}
function setPlPic(id, pic) {
  const p = plOf(id); if (!p) return; p.pic = pic;
  if (id.startsWith('collab:')) saveSettings(); else saveLib();
  closeLayer(); render(); toast(pic ? 'Картинка плейлиста обновлена' : 'Снова обложки песен');
}
function openPlPic(id) {
  const p = plOf(id); if (!p) return;
  const own = id.startsWith('collab:') ? order.filter(x => tracks.get(x)?.collab === p.id) : p.ids, seen = new Set();
  const pics = own.map(x => tracks.get(x)).filter(t => t && (t.cover || t.art)).filter(t => { const k = albumKeyOf(t.album) ? t.artist + '|' + albumKeyOf(t.album) : t.id; return !seen.has(k) && seen.add(k); }).slice(0, 24);
  const d = modal(`<h2>Картинка плейлиста</h2><div class="acts"><button class="btn primary" data-pp="file">Выбрать своё фото</button>${plPic(p) ? '<button class="btn" data-pp="off">Вернуть обложки песен</button>' : ''}</div>
    ${pics.length ? `<p class="morenote">Или обложка песни отсюда</p><div class="plpics">${pics.map(t => `<button data-ppt="${esc(t.id)}" title="${esc(t.title)}">${coverHTML(t)}</button>`).join('')}</div>` : ''}`);
  hydrateIn(d);
  const bad = () => toast('Не получилось открыть картинку');
  d.onclick = async e => {
    const b = e.target.closest('[data-pp], [data-ppt]'); if (!b) return;
    if (b.dataset.pp === 'off') return setPlPic(id, '');
    if (b.dataset.pp === 'file') { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.onchange = async () => { if (inp.files[0]) try { setPlPic(id, await squarePic(inp.files[0])); } catch { bad(); } }; inp.click(); return; }
    const t = tracks.get(b.dataset.ppt); try { setPlPic(id, await squarePic(t.cover ? await db.get('covers', t.id) : await fetchArt(t.art))); } catch { bad(); }
  };
}
const mosaicHTML = ids => { const ts = ids.map(getT).filter(t => t && (t.cover || t.art)).slice(0, 4), t = getT(ids[0]); return ts.length === 4 ? `<span class="mosaic">${ts.map(x => coverHTML(x)).join('')}</span>` : t ? coverHTML(t) : '<span class="cov"></span>'; };
function smartIds(kind) {
  if (kind === 'smart:day') return dayIds();
  if (kind === 'mood:calm') return order.filter(id => { const t = tracks.get(id); return t.bpm && (t.bpm < 100 || (t.rms != null && t.rms < -16)) && !(t.bpm > 125); });
  if (kind === 'mood:energy') return order.filter(id => { const t = tracks.get(id); return t.bpm && t.bpm >= 118 && (t.rms == null || t.rms > -14); });
  if (kind.startsWith('genre:')) { const g = kind.slice(6); return order.filter(id => tracks.get(id).genre === g); }
  const now = Date.now(), DAY = 864e5, count = (from = 0) => {
    const m = new Map();
    for (const l of lib.listens) if (l.at >= from && tracks.has(l.id) && l.played >= 30) m.set(l.id, (m.get(l.id) || 0) + 1);
    return m;
  };
  const top = m => [...m.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  if (kind === 'smart:thisday') { // год назад, а если тогда тишина — месяц назад (±3 дня)
    for (const back of [365, 30]) { const m = new Map(), c = now - back * DAY; for (const l of lib.listens) if (Math.abs(l.at - c) < 3 * DAY && tracks.has(l.id)) m.set(l.id, (m.get(l.id) || 0) + 1); const ids = top(m); if (ids.length >= 3) return ids.slice(0, 30); }
    return [];
  }
  if (kind === 'smart:new') return order.filter(id => (tracks.get(id).addedAt || 0) > now - 14 * DAY && !tracks.get(id).previewOnly).sort((a, b) => tracks.get(b).addedAt - tracks.get(a).addedAt);
  if (kind === 'smart:month') return top(count(now - 30 * DAY)).slice(0, 50);
  if (kind === 'smart:often') { const m = count(); return top(m).filter(id => m.get(id) >= 3).slice(0, 50); }
  if (kind === 'smart:repeat') { const m = count(now - 7 * DAY); return top(m).filter(id => m.get(id) >= 3).slice(0, 30); }
  if (kind === 'smart:night') { // что ты включаешь с 22:00 до 4:00
    const m = new Map(); for (const l of lib.listens) { const h = new Date(l.at).getHours(); if ((h >= 22 || h < 4) && tracks.has(l.id) && l.played >= 30) m.set(l.id, (m.get(l.id) || 0) + 1); }
    return top(m).slice(0, 50);
  }
  if (kind === 'smart:unheard') { const heard = new Set(lib.listens.map(l => l.id)); const a = order.filter(id => !heard.has(id) && !tracks.get(id).previewOnly); const rng = dayRng(mixDay() + kind), w = new Map(a.map(id => [id, rng()])); return a.sort((x, y) => w.get(x) - w.get(y)).slice(0, 50); }
  if (kind === 'smart:forgot') {
    const all = count(), recent = count(now - 45 * DAY);
    return top(all).filter(id => all.get(id) >= 3 && !recent.has(id)).concat(order.filter(id => lib.likes.has(id) && !recent.has(id) && !all.has(id))).slice(0, 50);
  }
  return [];
}

// ---------- новинки любимых артистов ----------
let news = { at: 0, items: [] };
// названия твоих песен и альбомов этого артиста — по ним отличаем его от однофамильцев
const knownFor = name => { const k = normKey(name); return [...tracks.values()].filter(t => normKey(t.artist || '').includes(k)).flatMap(t => [t.title, t.album]).filter(Boolean).slice(0, 300); };
function favArtists(limit = 25) {
  const idx = creditIndex(), n = new Map();
  for (const id of order) for (const p of idx.get(id) || []) { const g = n.get(p.key) || n.set(p.key, { name: p.name, n: 0 }).get(p.key); g.n++; }
  for (const l of lib.listens) { const p = idx.get(l.id)?.[0]; if (p && n.has(p.key)) n.get(p.key).n += .3; } // слушаю чаще — важнее
  return [...n.values()].filter(x => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, limit);
}
let newsRunning = false;
async function newsHunt(force = false) {
  if (newsRunning || !navigator.onLine) return;
  if (!force && Date.now() - (news.at || 0) < 864e5) return; // раз в сутки
  newsRunning = true;
  try {
    const since = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10), items = [];
    for (const a of favArtists()) {
      const cat = await artistCatalog(a.name, knownFor(a.name)).catch(() => null);
      if (cat) db.put('kv', 'cat4:' + normKey(a.name), { at: Date.now(), v: 2, cat });
      for (const al of cat?.albums || []) if (al.date && al.date >= since) items.push({ ...al, who: cat.name });
    }
    const seen = new Set();
    news = { at: Date.now(), items: items.filter(x => { const k = normKey(x.who + ' ' + x.name); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60) };
    db.put('kv', 'news3', news);
    renderNav(); if (view === 'news') render();
  } finally { newsRunning = false; }
}
const newsUnseen = () => news.items.filter(x => x.date > (settings.newsSeen || '')).length;
function renderNews() {
  const empty = $('#empty'), rows = $('#rows'), items = news.items;
  $('#viewTitle').firstChild.textContent = 'Новинки';
  $('#viewSub').textContent = items.length ? 'Новые релизы твоих артистов за 4 месяца' : '';
  empty.hidden = !!items.length;
  if (!items.length) empty.innerHTML = newsRunning || !news.at ? '<h2>Ищу новинки…</h2><p>Mix смотрит дискографии артистов, которых у тебя больше всего. Это займёт пару минут.</p>' : '<h2>Новинок нет</h2><p>За последние 4 месяца у твоих артистов ничего не выходило. Mix проверяет раз в сутки.</p>';
  const seen = settings.newsSeen || '';
  rows.innerHTML = items.length ? `<li class="artists albums">${items.map(al => {
    const key = 'i' + al.id; webAlbums.set(key, { id: al.id, name: al.name, artist: al.who, total: al.total });
    return `<button class="artist album" data-view="album:${esc(key)}">${al.art ? `<img class="cov" src="${esc(al.art)}" alt="" loading="lazy">` : '<span class="cov">?</span>'}<b>${esc(al.name)}</b><small>${esc(al.who)}</small><em>${al.date > seen ? 'новое · ' : ''}${al.date.split('-').reverse().join('.')}${al.single ? ' · сингл' : al.ep ? ' · EP' : ''}</em></button>`;
  }).join('')}</li>` : '';
  if (items.length) { settings.newsSeen = items[0].date; saveSettings(); }
}

// ---------- итоги: что и сколько слушал ----------
// Прослушивания со всех устройств: свои + присланные другими через синхронизацию
function allListens() { const a = [...lib.listens]; for (const [k, v] of Object.entries(waveFx)) if (k.startsWith('listens:') && Array.isArray(v)) a.push(...v); const seen = new Set(); return a.filter(l => { const key = l.at + '|' + l.id; if (seen.has(key)) return false; seen.add(key); return true; }); }
let statsPeriod = 'month';
function renderStats() {
  const empty = $('#empty'), rows = $('#rows'), now = new Date();
  // «Месяц» начинается 1-го числа, «Год» 1 января: в новом месяце и году счёт идёт заново, история остаётся в «Всё время» и «Итогах» за год
  const from = { month: +new Date(now.getFullYear(), now.getMonth()), year: +new Date(now.getFullYear(), 0), all: 0 }[statsPeriod];
  const ls = allListens().filter(l => l.at >= from);
  $('#viewTitle').firstChild.textContent = 'Итоги';
  $('#viewSub').textContent = '';
  empty.hidden = !!ls.length;
  if (!ls.length) empty.innerHTML = statsPeriod !== 'all' && lib.listens.length ? '<h2>Счёт начался заново</h2><p>Включи музыку, и здесь появятся топы. Всё прежнее осталось во «Всё время».</p>' : '<h2>Пока нечего считать</h2><p>Слушай музыку, и здесь появятся твои топ-артисты и треки.</p>';
  const idx = creditIndex(), arts = new Map(), trs = new Map();
  let sec = 0;
  for (const l of ls) {
    sec += l.played || 0;
    const t = tracks.get(l.id), p = (t && idx.get(t.id)?.[0]) || { key: normKey(l.artist || ''), name: l.artist || 'Неизвестный артист' };
    const a = arts.get(p.key) || arts.set(p.key, { key: p.key, name: p.name, n: 0, sec: 0, t }).get(p.key); a.n++; a.sec += l.played || 0;
    if (t) { const x = trs.get(t.id) || trs.set(t.id, { t, n: 0 }).get(t.id); x.n++; }
  }
  const ta = [...arts.values()].sort((a, b) => b.sec - a.sec).slice(0, 10), tt = [...trs.values()].sort((a, b) => b.n - a.n).slice(0, 10);
  const chip = (k, n) => `<button class="chip${statsPeriod === k ? ' on' : ''}" data-act="stats:${k}">${n}</button>`;
  const lib2 = artistGroups();
  rows.innerHTML = `<li class="stats">
    <div class="presets">${chip('month', 'Месяц')}${chip('year', 'Год')}${chip('all', 'Всё время')}${yearChips()}</div>
    <div class="statnums"><div><b>${Math.round(sec / 60).toLocaleString('ru')}</b><small>минут музыки</small></div><div><b>${ls.length}</b><small>прослушиваний</small></div><div><b>${trs.size}</b><small>разных треков</small></div><div><b>${arts.size}</b><small>артистов</small></div></div>
    ${ta.length ? `<div class="sechead"><div><b>Топ артистов</b></div></div><ol class="toplist">${ta.map((a, i) => `<li${lib2.some(g => g.key === a.key) ? ` data-view="artist:${esc(a.key)}"` : ''}><span class="num">${i + 1}</span>${a.t ? coverHTML(a.t) : '<span class="cov"></span>'}<span class="ttl"><span class="t">${esc(a.name)}</span><span class="a">${Math.round(a.sec / 60)} мин · ${a.n} раз</span></span></li>`).join('')}</ol>` : ''}
    ${tt.length ? `<div class="sechead"><div><b>Топ треков</b></div></div><ol class="toplist">${tt.map((x, i) => `<li data-stat-play="${esc(x.t.id)}"><span class="num">${i + 1}</span>${coverHTML(x.t)}<span class="ttl"><span class="t">${esc(x.t.title)}</span><span class="a">${esc(x.t.artist || '')} · ${x.n} раз</span></span></li>`).join('')}</ol>` : ''}
  </li>`;
  hydrateIn(rows);
}

// ---------- шапка артиста: фото и популярное ----------
let popular = [];
async function paintArtistTop(box, cat, mine) {
  if (!cat.dzId) return;
  const top = await artistTop(cat.dzId).catch(() => []);
  if (!top.length || !box.isConnected) return;
  popular = top.map(s => ({ ...s, own: mine.find(t => sameTrack(s, t))?.id || null }));
  const html = `<div class="sechead"><div><b>Популярное</b><small>Серые — нет в библиотеке</small></div></div>
    <ul class="rows poplist">${popular.slice(0, 10).map((s, i) => `<li class="sug${s.own ? ' own' : ' ghost'}" data-pi="${i}"><span class="art-wrap">${s.art ? `<img src="${esc(s.art)}" alt="" loading="lazy">` : ''}${s.own || s.preview ? '<button data-pp title="Играть"><svg><use href="#i-play"/></svg></button>' : ''}</span>
    <span class="ttl"><span class="t">${esc(s.title)}</span><span class="a">${esc(s.album || s.artist)}${s.own ? '' : ' · нет в библиотеке'}</span></span>
    <span class="acts">${s.own ? '' : '<button class="ib" data-miss="wish" title="В «Хочу скачать»"><svg><use href="#i-plus"/></svg></button>' + (settings.musicBot ? '<button class="ib" data-miss="find" title="Найти через бота"><svg><use href="#i-tg"/></svg></button>' : '')}</span></li>`).join('')}</ul>`;
  box.querySelector('.arthead')?.insertAdjacentHTML('afterend', html);
  const rel = await artistRelated(cat.dzId).catch(() => []);
  if (!rel.length || !box.isConnected) return;
  const groups = artistGroups();
  const relHTML = `<div class="sechead"><div><b>Похожие артисты</b><small>Нажми — откроется дискография</small></div></div><ul class="rows"><li class="artists">${rel.map(x => {
    const mine = groups.find(g => g.key === normKey(x.name));
    return `<button class="artist" data-view="${mine ? 'artist:' + esc(mine.key) : 'webartist:' + esc(encodeURIComponent(x.name))}">${x.pic ? `<img class="cov" src="${esc(x.pic)}" alt="" loading="lazy" style="border-radius:50%">` : '<span class="cov">?</span>'}<b>${esc(x.name)}</b><small>${mine ? tracksWord(mine.n) + ' у тебя' : 'нет в библиотеке'}</small></button>`;
  }).join('')}</li></ul>`;
  const last = [...box.querySelectorAll(':scope > .sechead')].at(-1);
  last ? last.insertAdjacentHTML('beforebegin', relHTML) : box.insertAdjacentHTML('beforeend', relHTML);
}

// ---------- импорт плейлиста: Deezer по ссылке, Spotify через локальный сервер, любой список текстом ----------
const SITE = 'https://traaarik1.github.io/mix-player/';
const guideUrl = () => SITE + (settings.lang === 'en' ? 'guide-en.html' : 'guide.html') + (settings.refId ? '?ref=' + settings.refId : '');
// ---------- анонимные счётчики: установки, пользователи, приглашённые ----------
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
function countUsage() {
  if (!GC) return;
  if (!lsGet('mixInstalled')) { lsSet('mixInstalled', '1'); count('/install'); }
  // пользователь — тот, кто подключил свой канал; засчитываем один раз на человека
  if (tgCfg?.chatId && !settings.counted) {
    settings.counted = true; saveSettings(); count('/user');
    const ref = lsGet('mixRef');
    if (ref && ref !== settings.refId) count('/ref/' + ref);
  }
}
function parseLines(text) {
  return text.split(/\r?\n/).map(s => s.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean).map(s => {
    const m = s.split(/\s+[-–—]\s+/);
    return m.length > 1 ? { artist: m[0].trim(), title: m.slice(1).join(' - ').trim() } : { artist: '', title: s };
  }).filter(x => x.title && x.title.length < 150);
}
async function readPlaylist(src) {
  src = src.trim();
  const dz = src.match(/deezer\.com\/(?:\w{2}\/)?(playlist|album)\/(\d+)/);
  if (dz) {
    const j = await jsonp(`https://api.deezer.com/${dz[1]}/${dz[2]}?x=1`);
    const more = dz[1] === 'playlist' ? await jsonp(`https://api.deezer.com/playlist/${dz[2]}/tracks?limit=1000`) : null;
    const list = (more?.data || j?.tracks?.data || []).map(x => ({ artist: x.artist?.name || '', title: x.title, album: x.album?.title || j?.title || '', art: x.album?.cover_xl || j?.cover_xl || null, preview: x.preview || null }));
    return { name: j?.title || 'Из Deezer', list };
  }
  const sp = src.match(/open\.spotify\.com\/(?:intl-\w+\/)?(playlist|album)\/([A-Za-z0-9]+)/);
  if (sp) {
    if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) throw new Error('Spotify-ссылки читаются только в Mix на компьютере (через ярлык Mix на рабочем столе). На телефоне вставь список песен текстом.');
    const r = await fetch('/proxy?u=' + encodeURIComponent(`https://open.spotify.com/embed/${sp[1]}/${sp[2]}`));
    if (!r.ok) throw new Error('Spotify не отдал плейлист. Обнови ярлык Mix: перезапусти его');
    const html = await r.text();
    const pairs = [...html.matchAll(/"title":"((?:[^"\\]|\\.)*)","subtitle":"((?:[^"\\]|\\.)*)"/g)].map(m => ({ title: JSON.parse('"' + m[1] + '"'), artist: JSON.parse('"' + m[2] + '"') }));
    const [head, ...list] = pairs;
    return { name: head?.title || 'Из Spotify', list: list.map(x => ({ ...x, artist: x.artist.split(',')[0].trim() })) };
  }
  const am = src.match(/music\.apple\.com\/[a-z]{2}\/(?:playlist|album)\/[^?#\s]+/);
  if (am) {
    if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) throw new Error('Ссылки Apple Music читаются только в Mix на компьютере (через ярлык Mix). На телефоне вставь список песен текстом.');
    const r = await fetch('/proxy?u=' + encodeURIComponent('https://' + am[0]));
    if (!r.ok) throw new Error('Apple Music не отдал плейлист. Перезапусти ярлык Mix');
    const m = (await r.text()).match(/<script type="application\/json" id="serialized-server-data">([\s\S]*?)<\/script>/);
    const list = [];
    const walk = o => { if (!o || typeof o !== 'object') return; if (typeof o.title === 'string' && typeof o.artistName === 'string') { list.push({ artist: o.artistName.split(/,| & /)[0].trim(), title: o.title }); return; } for (const k in o) walk(o[k]); };
    try { walk(JSON.parse(m[1])); } catch {}
    return { name: 'Из Apple Music', list };
  }
  if (/^https?:\/\//.test(src)) throw new Error('Такую ссылку Mix пока не читает. Работают Deezer, Spotify и Apple Music; из другого сервиса скопируй список песен и вставь текстом');
  return { name: 'Импорт', list: parseLines(src) };
}
function openImport() {
  const d = modal(`<h2>Импорт плейлиста</h2><p>Вставь ссылку на плейлист <b>Deezer</b> или <b>Spotify</b> или просто список песен, по одной в строке: «Артист - Название». Что у тебя есть, попадёт в новый плейлист, остальное — в «Хочу скачать».</p>
    <form><textarea class="inp" name="src" rows="6" placeholder="https://open.spotify.com/playlist/...&#10;или&#10;kizaru - Дежавю&#10;Скриптонит - Положение" required></textarea>
    <div class="acts"><button type="button" class="btn" data-x>Отмена</button><button class="btn primary">Разобрать</button></div></form><div id="impRes"></div>`);
  $('[data-x]', d).onclick = closeLayer;
  $('form', d).onsubmit = async e => {
    e.preventDefault();
    const box = $('#impRes', d); box.innerHTML = '<p>Читаю…</p>';
    let pl;
    try { pl = await readPlaylist(e.target.src.value); } catch (err) { box.innerHTML = `<p style="color:#ff9fb0">${esc(err.message)}</p>`; return; }
    if (!pl.list.length) { box.innerHTML = '<p>Не нашёл ни одной песни.</p>'; return; }
    const mine = [...tracks.values()].filter(t => !t.previewOnly);
    const found = [], missing = [];
    for (const s of pl.list) { const t = mine.find(x => sameTrack(s, x)); t ? found.push(t.id) : missing.push(s); }
    box.innerHTML = `<p><b>${esc(pl.name)}</b>: ${pl.list.length} песен. У тебя есть <b>${found.length}</b>, нет <b>${missing.length}</b>.</p>
      <label class="check"><input type="checkbox" class="sw" id="impWish" checked><span>Недостающие — в «Хочу скачать»</span></label>
      <div class="acts"><button class="btn primary" id="impGo">Создать плейлист</button></div>`;
    $('#impGo', d).onclick = () => {
      const p = { id: 'pl' + Date.now().toString(36), name: pl.name, ids: [...new Set(found)] };
      lib.playlists.push(p);
      if ($('#impWish', d).checked) for (const s of missing) addWish(s);
      saveLib(); closeLayer(); view = p.id; render();
      toast(`Плейлист «${pl.name}»: ${tracksWord(p.ids.length)}` + (missing.length && $('#impWish', d)?.checked !== false ? `, в «Хочу скачать» — ${missing.length}` : ''));
    };
  };
}

// ---------- поиск по строчке из песни: тексты своих треков хранятся у себя ----------
let lyIndex = new Map(), lyDirty = 0, lyRunning = false;
const lyNorm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
async function lyricsHunt() {
  if (lyRunning || !navigator.onLine) return;
  lyRunning = true;
  try {
    for (const id of order) {
      const t = tracks.get(id);
      if (!t || t.previewOnly || lyIndex.has(id) || !t.title || (!t.verified && !t.conf)) continue;
      if (!navigator.onLine) break;
      await new Promise(r => setTimeout(r, 2500));
      let text = '';
      try { const l = await findLyrics({ title: t.title, artist: t.artist, duration: t.duration || t.bounds?.d }, { textOnly: true }); text = l?.plain || (l?.synced || []).map(x => x.text).join('\n'); } catch (e) { if (/429/.test(e.message)) { setTimeout(lyricsHunt, 10 * 60e3); break; } continue; } // LRCLIB просит подождать — пауза 10 минут
      lyIndex.set(id, lyNorm(text));
      if (++lyDirty >= 20) { lyDirty = 0; db.put('kv', 'lyidx', [...lyIndex]); }
    }
  } finally { lyRunning = false; if (lyDirty) { lyDirty = 0; db.put('kv', 'lyidx', [...lyIndex]); } }
}
function lyricHits(q) {
  const n = lyNorm(q); if (n.length < 6 || n.split(' ').length < 2) return [];
  const out = [];
  for (const [id, text] of lyIndex) { const i = text && text.indexOf(n); if (i >= 0 && tracks.has(id)) out.push({ id, snip: text.slice(Math.max(0, i - 30), i + n.length + 40) }); if (out.length >= 10) break; }
  return out;
}

// ---------- дубликаты: один и тот же трек несколько раз ----------
function dupGroups() {
  const m = new Map();
  for (const id of order) {
    const t = tracks.get(id); if (!t || t.previewOnly) continue;
    const k = (artistParts(t.artist)[0]?.key || '') + '|' + normKey(t.title);
    (m.get(k) || m.set(k, []).get(k)).push(t);
  }
  const out = [];
  for (const list of m.values()) {
    if (list.length < 2) continue;
    // разные версии (ремикс, live) обычно длиннее или короче — такие не считаем дублями
    const base = list[0].duration || list[0].bounds?.d || 0;
    const same = list.filter(t => { const d = t.duration || t.bounds?.d || 0; return !base || !d || Math.abs(d - base) <= 4; });
    if (same.length > 1) out.push(same);
  }
  return out;
}
// Убрать трек из Mix. Прослушивания остаются: в них записаны артист и название, и итоги года не меняются
function dropTrack(id, keepId) {
  const t = tracks.get(id); if (!t) return;
  t.gone = true; // фоновое распознавание могло ещё работать с ним: обратно в базу не вернёт
  db.del('blobs', id); db.del('covers', id); db.del('covers', 'th2:' + id); db.del('tracks', id); tgItems.delete(id);
  if (lib.likes.delete(id) && keepId) lib.likes.add(keepId);
  for (const p of lib.playlists) p.ids = [...new Set(p.ids.map(q => q === id ? keepId : q).filter(Boolean))];
  tracks.delete(id);
  queue = queue.filter(q => q !== id); queueBase = queueBase.filter(q => q !== id); userQueue = userQueue.filter(q => q !== id);
  if (t.source === 'tg' && tgCfg) { tgCfg.skip = [...(tgCfg.skip || []), id]; saveTg(); }
}
// То же для нескольких сразу: лайк и место в плейлисте переходят на вторую копию, если она есть
async function dropTracks(ids) {
  const twins = dupGroups(), gone = new Set(ids);
  for (const id of ids) if (id === curId) { if (order.some(x => !gone.has(x))) { queue = queue.filter(q => !gone.has(q) || q === id); userQueue = userQueue.filter(q => !gone.has(q)); await next(); } if (curId === id && !engine.paused) engine.toggle(); }
  for (const id of ids) dropTrack(id, twins.find(g => g.some(t => t.id === id))?.find(t => !gone.has(t.id))?.id);
  saveLib(); saveQueue(); engine.refreshNext(); rebuildOrder(); render(); renderTgCard();
}
const tgWhy = e => { const s = String(e?.errorMessage || e?.message || ''); return /FORBIDDEN|ADMIN_REQUIRED|WRITE/.test(s) ? 'в этом канале у тебя нет права удалять' : s === 'auth' ? 'нужно заново войти в Telegram' : s === 'busy' ? 'Mix открыт в другой вкладке, удали там' : s === 'NOT_AUDIO' ? 'под этим номером в канале не музыка' : s.startsWith('Канал') ? s : 'нет связи с Telegram'; };
function askDelete(id) {
  const t = tracks.get(id); if (!t) return;
  const chan = inCurrentChat(t) && !!tgCfg?.session;
  const d = modal(`<h2>Удалить «${esc(t.title)}»?</h2>
    <p>${chan ? `Трек пропадёт из Mix и насовсем удалится из канала «${esc(tgCfg.chatTitle || 'Telegram')}». Вернуть файл из канала будет нельзя.` : 'Трек пропадёт из Mix на этом устройстве.'} Прослушивания в итогах останутся.</p>
    <p class="morenote" id="delWhy" role="status" hidden></p>
    <div class="acts"><button class="btn" data-x>Отмена</button>${chan ? '<button class="btn" id="delMix">Только из Mix</button>' : ''}<button class="btn danger" id="delAll">${chan ? 'Удалить везде' : 'Удалить'}</button></div>`);
  const why = $('#delWhy', d), all = $('#delAll', d);
  $('[data-x]', d).onclick = closeLayer;
  const local = async () => { if (t.previewOnly) delete waveFx['w:' + fxKey(t.artist, t.title)]; await dropTracks([id]); };
  if (chan) $('#delMix', d).onclick = async () => { closeLayer(); await local(); toast('Убран из Mix. В канале трек остался'); };
  all.onclick = async () => {
    if (!chan) { closeLayer(); await local(); toast('Трек удалён'); return; }
    all.disabled = $('#delMix', d).disabled = true; why.hidden = false; why.textContent = 'Удаляю из канала…';
    try {
      if (!navigator.onLine) throw new Error('offline');
      await withTimeout((async () => { const tg = await ensureTg(); if (!tg.syncReady()) await tg.reconnect(); await tg.deleteAudio(await resolveChat(tg), t.msgId); })(), 30000, 'Telegram не отвечает');
    } catch (e) {
      console.warn('delete', e); const text = 'Не удалилось: ' + tgWhy(e) + '. Трек остался на месте';
      if (d.isConnected) { why.textContent = text; all.disabled = $('#delMix', d).disabled = false; } else toast(text);
      return;
    }
    if (d.isConnected) closeLayer();
    await local(); toast('Удалён из Mix и из канала');
  };
}
// Посты, удалённые в Telegram, убираем и из Mix. seen — что сейчас видно в канале; про остальные спрашиваем Telegram поимённо
async function sweepGone(tg, chat, seen) {
  const ask = [...tgByMsg().entries()].filter(([m]) => !seen?.has(m));
  if (!ask.length) return;
  const gone = new Set(await withTimeout(tg.missing(chat, ask.map(x => x[0])), 60000, 'Telegram не отвечает'));
  const ids = ask.filter(([m, t]) => gone.has(m) && tracks.has(t.id)).map(x => x[1].id);
  if (!ids.length) return;
  // пропало сразу очень много: канал могли очистить по ошибке, поэтому сначала спрашиваем
  if (ids.length > 25 && ids.length > tgByMsg().size / 4 && !confirm(`В канале больше нет ${tracksWord(ids.length)}. Убрать их и из Mix?`)) return;
  const one = ids.length === 1 ? tracks.get(ids[0]).title : '';
  await dropTracks(ids);
  toast(one ? `«${one}» удалён в Telegram, убрал и отсюда` : 'Удалены в Telegram, убрал и отсюда: ' + tracksWord(ids.length));
}
// Пока Mix открыт, раз в несколько минут и при возвращении в него смотрим, что изменилось в канале
let peekAt = 0, peeking = false;
async function peekChannel(gap = 5 * 6e4) {
  if (peeking || sync.running || document.hidden || !navigator.onLine || !tgCfg?.session || !tgCfg.chatId || Date.now() - peekAt < gap) return;
  peeking = true; peekAt = Date.now();
  try {
    const tg = await ensureTg(); if (!tg.syncReady()) await withTimeout(tg.reconnect(), 15000, 'Telegram не отвечает');
    const chat = await resolveChat(tg), last = await withTimeout(tg.newestAudio(chat), 20000, 'Telegram не отвечает');
    if (last && !tgByMsg().has(last) && !(tgCfg.skip || []).includes(tgId({ msgId: last }))) { peeking = false; startSync(); return; }
    await sweepGone(tg, chat, null);
  } catch (e) { console.warn('peek', e); } finally { peeking = false; }
  let again = 0; for (const t of tracks.values()) if (retryName(t)) { delete t.ident; again++; }
  if (again) identHunt(); else if (order.some(id => wantsAlbum(tracks.get(id)))) coverHunt();
}
setInterval(() => peekChannel(), 6e4);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => peekChannel(3e4), 1500); });
addEventListener('focus', () => peekChannel(3e4));
function renderDups() {
  const groups = dupGroups(), empty = $('#empty'), rows = $('#rows');
  $('#viewTitle').firstChild.textContent = 'Дубликаты';
  $('#viewSub').textContent = groups.length ? `${groups.length} повторов` : '';
  empty.hidden = !!groups.length;
  if (!groups.length) empty.innerHTML = '<h2>Дубликатов нет</h2><p>Каждый трек в библиотеке встречается один раз.</p>';
  rows.innerHTML = groups.length ? `<li class="stats"><p class="morenote">Оставь одну копию, остальные уберутся из Mix. Лайки и плейлисты перейдут на оставленную. Посты в канале не трогаются.</p>
    <div class="acts"><button class="btn primary" data-act="dupsAll">Оставить по одной во всех (${groups.length})</button></div>
    ${groups.map((g, gi) => `<div class="sechead"><div><b>${esc(g[0].artist || '')} — ${esc(g[0].title)}</b><small>${g.length} копии</small></div></div><ol class="toplist">${g.map(t => `<li><span class="num"></span>${coverHTML(t)}<span class="ttl"><span class="t">${esc(t.title)}</span><span class="a">${esc(t.fileName || '')} · ${fmt(t.duration || t.bounds?.d || 0)}${t.downloaded ? ' · скачан' : ''}</span></span><button class="btn" data-keep="${esc(t.id)}" data-g="${gi}">Оставить этот</button></li>`).join('')}</ol>`).join('')}</li>` : '';
  hydrateIn(rows);
}
// лучшая копия: скачана, подтверждена, с обложкой
const bestCopy = g => g.slice().sort((a, b) => (b.downloaded - a.downloaded) || ((b.conf ? 1 : 0) - (a.conf ? 1 : 0)) || ((b.cover ? 1 : 0) - (a.cover ? 1 : 0)))[0];

// ---------- пригласить друга: у каждого свой Telegram, свой канал и свои плейлисты ----------
async function openInvite() {
  const d = modal(`<h2>Mix для друга</h2>
    <p>У каждого свой Mix: вход через свой Telegram, своя музыка из своего канала, свои лайки и плейлисты. Твои данные он не увидит, а ты — его.</p>
    <div class="pairqr" id="invQr" style="display:flex;justify-content:center;margin:10px 0"></div>
    <p style="text-align:center"><a href="${guideUrl()}" target="_blank" rel="noopener"><b>Инструкция для друга</b></a> <button class="chip" id="invCopy">Скопировать</button></p>
    <ol><li>Открыть ссылку на телефоне в Safari → «Поделиться» → «На экран Домой».</li>
    <li>Нажать «Подключить Telegram» и войти своим номером.</li>
    <li>Ключи api_id и api_hash — бесплатно на my.telegram.org → API development tools (Mix сам покажет, как).</li>
    <li>Выбрать свой канал с музыкой.</li></ol>
    <p class="morenote">Свои плейлисты и лайки на компьютере и телефоне у тебя уже общие: они синхронизируются через «Избранное» в твоём Telegram на всех устройствах, где ты вошёл.</p>
    <div class="acts"><button class="btn primary" data-x>Готово</button></div>`);
  $('[data-x]', d).onclick = closeLayer;
  $('#invCopy', d).onclick = async () => { try { await navigator.clipboard.writeText(guideUrl()); toast('Ссылка скопирована'); } catch { toast(guideUrl()); } };
  try { await loadQr(); const q = window.qrcode(0, 'M'); q.addData(guideUrl()); q.make(); $('#invQr', d).innerHTML = q.createSvgTag({ cellSize: 5, margin: 2 }); } catch {}
}

// ---------- настройки: всё в одном месте ----------
async function paintCounts() {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v == null ? 'нет связи' : v; };
  countOf('/ref/' + settings.refId).then(n => set('invCount', n == null ? null : n === 0 ? 'пока никого — отправь ссылку другу' : plural(n, 'человек', 'человека', 'человек')));
  if (settings.owner) { countOf('/install').then(n => set('stInst', n)); countOf('/user').then(n => set('stUsers', n)); }
}
function renderSettings() {
  setTimeout(paintCounts, 0);
  const empty = $('#empty'), rows = $('#rows');
  empty.hidden = true;
  $('#viewTitle').firstChild.textContent = 'Настройки';
  $('#viewSub').textContent = '';
  const row = (attr, icon, name, note = '') => `<button class="morerow setrow" ${attr}><svg><use href="#i-${icon}"/></svg><span>${esc(name)}${note ? `<small>${esc(note)}</small>` : ''}</span></button>`;
  const sw = (id, on, name, note) => `<label class="check setrow"><input type="checkbox" class="sw" id="${id}"${on ? ' checked' : ''}><span>${esc(name)}<small>${esc(note)}</small></span></label>`;
  rows.innerHTML = `<li class="stats settings">
    <div class="sechead"><div><b>Язык</b></div></div>
    <div class="presets"><button class="chip${settings.lang !== 'en' ? ' on' : ''}" data-act="lang:ru">Русский</button><button class="chip${settings.lang === 'en' ? ' on' : ''}" data-act="lang:en">English</button></div>
    <div class="sechead"><div><b>Верхняя панель</b></div></div><p class="pfnote">Нажимай, чтобы добавить или убрать раздел. Порядок — как нажимал. «Ещё» всегда последняя.</p>
    <div class="presets">${Object.entries(TAB_OPTS).map(([k, [, n]]) => { const i = tabIds().indexOf(k); return `<button class="chip${i >= 0 ? ' on' : ''}" data-act="tabpin:${k}">${i >= 0 ? (i + 1) + '. ' : ''}<span>${n}</span></button>`; }).join('')}<button class="chip" data-act="tabpin:reset">Как было</button></div>
    ${skin()?.foot ? `<div class="sechead"><div><b>Нижняя полоска плеера</b></div></div><p class="pfnote">Нажимай, чтобы добавить или убрать кнопку. Порядок — как нажимал.</p>
    <div class="presets">${Object.entries(FOOT).filter(([k]) => k !== "mini" || canMini()).map(([k, [, n]]) => { const i = footIds().indexOf(k); return `<button class="chip${i >= 0 ? ' on' : ''}" data-act="foot:${k}">${i >= 0 ? (i + 1) + '. ' : ''}<span>${n}</span></button>`; }).join('')}<button class="chip" data-act="foot:reset">Как было</button></div>` : ''}
    <div class="sechead"><div><b>Перевод текста песен</b></div></div><p class="pfnote">Под каждой строкой — перевод. Бесплатно: встроенный переводчик браузера или MyMemory.</p>
    <div class="presets">${[['', 'Не переводить'], ['ru', 'На русский'], ['en', 'На английский']].map(([k, n]) => `<button class="chip${(settings.lyTrans || '') === k ? ' on' : ''}" data-act="lytr:${k}">${n}</button>`).join('')}</div>
    <div class="sechead"><div><b>Тема</b></div></div><p class="pfnote">Меняет весь вид: расположение, форму кнопок и шрифты. Все функции остаются.</p>
    <div class="presets">${Object.entries(SKINS).map(([k, s]) => `<button class="chip${!settings.skinRnd && (settings.skin || '') === k ? ' on' : ''}" data-act="skin:${k}">${s.name}</button>`).join('')}</div>
    <div class="presets"><button class="chip rndskin${settings.skinRnd ? ' on' : ''}" data-act="rndSkin" aria-pressed="${!!settings.skinRnd}"><svg><use href="#i-shuffle"/></svg>Случайная тема</button></div>
    <div class="sechead"${skin()?.ownBg ? ' hidden' : ''}><div><b>Фон</b></div></div>
    <div class="presets"${skin()?.ownBg ? ' hidden' : ''}>${[['glass', 'Стекло'], ['sun', 'Солнце'], ['cover', 'Живая обложка'], ['water', 'Вода']].map(([k, n]) => `<button class="chip${settings.bgTheme === k ? ' on' : ''}" data-act="bg:${k}">${n}</button>`).join('')}</div>
    <div class="sechead"${skin()?.ownBg ? ' hidden' : ''}><div><b>Смена обложки</b></div></div>
    <div class="presets"${skin()?.ownBg ? ' hidden' : ''}>${[['blur', 'Наплыв'], ['flip', 'Переворот'], ['wave', 'Волна'], ['pixels', 'Пиксели']].map(([k, n]) => `<button class="chip${(settings.coverFx || 'blur') === k ? ' on' : ''}" data-act="cfx:${k}">${n}</button>`).join('')}</div>
    <div class="sechead"><div><b>Журнал ошибок</b><small>${(() => { const n = mixLog().length; return n ? 'Записей: ' + n + ', последняя ' + new Date(mixLog().at(-1).at).toLocaleString() : 'Пусто — всё работает'; })()}</small></div></div>
    ${row('data-act="report"', 'tg', 'Сообщить о проблеме', 'Расскажи, что сломалось. Журнал приложится сам')}
    <div class="presets"><button class="chip" data-act="logShow">Показать</button><button class="chip" data-act="logCopy">Скопировать</button><button class="chip" data-act="logSend">Отправить себе в Telegram</button><button class="chip" data-act="logClear">Очистить</button></div>
    <div class="sechead"><div><b>Таймер сна</b></div></div>
    <div class="presets">${[15, 30, 60, 0].map(m => `<button class="chip" data-act="sleep:${m}">${m ? m + ' мин' : 'Выкл'}</button>`).join('')}</div>
    <div class="sechead"><div><b>Воспроизведение</b></div></div>
    ${row('data-act="setMix"', 'wave', 'Переход между треками', 'Плавный переход, срез тишины')}
    ${row('data-act="setEq"', 'eq', 'Эквалайзер', 'Частоты под твои наушники')}
    ${sw('setNorm', settings.norm !== false, 'Ровная громкость', 'Громкие треки чуть тише, тихие — громче, чтобы не крутить звук от песни к песне')}
    ${sw('setLite', !!settings.lite, 'Режим «экономия»', 'Без живого фона и анимаций: меньше памяти и заряда, для слабых телефонов')}
    ${sw('setTrim', !!settings.trim, 'Умный микс', 'Срезать тишину в начале и конце треков, чтобы на стыке не было паузы')}
    <div class="sechead"><div><b>Распознавание</b></div></div>
    ${row('data-act="acoust"', 'wand', 'Ключ AcoustID', 'Ключ AcoustID для распознавания по звуку')}
    ${row('data-act="identAll"', 'wand', 'Найти все треки', 'Заново распознать всё, что не подтверждено по звуку или тобой')}
    ${tgCfg?.chatId ? sw('writeChan', settings.writeChannel, 'Исправлять и в канале', 'Треки распознаются по звуку и по названию файла') : ''}
    <div class="sechead"><div><b>Синхронизация</b><small>Лайки, плейлисты и история общие на всех устройствах, где ты вошёл в тот же Telegram</small></div></div>
    <div class="setrow statline"><span>${!tgCfg?.session ? 'Не работает: на этом устройстве не подключён Telegram' : !cloud ? 'Запускается…' : ({ idle: 'Работает', syncing: 'Синхронизирую…', retry: 'Нет связи, повторю', offline: 'Нет связи', auth: 'Нужно войти в Telegram заново', error: 'Ошибка' })[cloudStatus?.state] || 'Запускается…'}<small>${cloudStatus?.at ? 'Последняя: ' + new Date(cloudStatus.at).toLocaleString('ru') : ''}${cloudStatus?.error ? ' · ' + esc(String(cloudStatus.error).slice(0, 80)) : ''}</small></span></div>
    ${tgCfg?.session ? row('data-act="syncNow"', 'repeat', 'Синхронизировать сейчас', 'Если на компьютере и телефоне разные лайки или плейлисты') : ''}
    <div class="sechead"><div><b>Telegram</b></div></div>
    <div class="tgcard moretg">${$('#tgcard').innerHTML}</div>
    ${tgCfg?.chatId ? row('data-act="relogin"', 'repeat', 'Войти в Telegram заново', 'Если пишет «Нет связи с Telegram», а интернет есть') : ''}
    ${row('data-act="musicBot"', 'tg', 'Музыкальный бот', settings.musicBot ? '@' + settings.musicBot : 'Укажи своего бота, и у песен появится кнопка «Найти»')}
    <div class="sechead"><div><b>Друзья</b></div></div>
    ${row('data-act="invite"', 'artist', 'Mix для друга', 'Отправь другу — там всё по шагам')}
    ${row('data-act="copyInvite"', 'copy', 'Ссылка-приглашение', guideUrl())}
    ${GC ? `<div class="setrow statline"><span>Ты пригласил<small id="invCount">считаю…</small></span></div>` : ''}
    ${GC && settings.owner ? `<div class="sechead"><div><b>Статистика Mix</b><small>Видно только тебе</small></div></div>
      <div class="statnums"><div><b id="stInst">…</b><small>установок</small></div><div><b id="stUsers">…</b><small>пользователей</small></div></div>
      ${row('data-act="openStats"', 'list', 'Подробная статистика', dashboard())}` : ''}
    <div class="sechead"><div><b>О Mix</b></div></div>
    ${row('data-act="about"', 'list', 'О Mix и поддержка', 'Вопросы, конфиденциальность, условия')}
    <div class="sechead"><div><b>Память</b></div></div>
    <div class="store">${$('#store').innerHTML}</div>
  </li>`;
}
// ---------- скачать для офлайна: плейлист, альбом, «Любимое» целиком ----------
let offlineRun = false;
async function downloadAll(ids) {
  if (offlineRun) return;
  const todo = ids.map(id => getT(id)).filter(t => t && t.source === 'tg' && !t.downloaded);
  if (!todo.length) { toast('Всё уже скачано — играет без интернета'); return; }
  offlineRun = true; let done = 0;
  try {
    for (const t of todo) {
      if (!navigator.onLine) { toast('Нет интернета, докачаю позже'); break; }
      toast(`Скачиваю для офлайна: ${done + 1} из ${todo.length}`);
      try { await downloadTrack(t); done++; } catch (e) { console.warn('offline', t.title, e); if (e.code === 'quota' || e.code === 'net') { toast(e.code === 'quota' ? e.message : 'Нет связи с Telegram, попробуй позже'); return; } }
    }
  } finally { offlineRun = false; render(); }
  toast(`Скачано для офлайна: ${tracksWord(done)}`); render();
}

// ---------- продолжить с того же места ----------
function saveResume() {
  const t = engine.track; if (!t || t.source === 'preview') return;
  db.put('kv', 'resume', { id: t.id, pos: Math.round(engine.position), queue: queue.slice(0, 400), base: queueBase.slice(0, 400), wave: waveMode, at: Date.now() });
}
async function restoreResume() {
  const r = await db.get('kv', 'resume').catch(() => null);
  if (!r || engine.track || Date.now() - r.at > 14 * 864e5) return;
  const t = getT(r.id); if (!t) return;
  queue = (r.queue || []).filter(id => getT(id)); queueBase = (r.base || []).filter(id => getT(id)); waveMode = !!r.wave;
  if (!queue.includes(r.id)) queue.unshift(r.id);
  try { await engine.play(t, { offset: r.pos || 0, keepPaused: true }); } catch {}
}

// ---------- карточки: «Сейчас слушаю» и «Итоги года» ----------
async function loadImg(src) { return new Promise(res => { if (!src) return res(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
function cardBase() {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
  const g = c.getContext('2d'), css = getComputedStyle(document.documentElement);
  const c1 = css.getPropertyValue('--c1').trim() || '#7a5cff', c2 = css.getPropertyValue('--c2').trim() || '#ff8fb8';
  const bg = g.createLinearGradient(0, 0, 1080, 1920); bg.addColorStop(0, c1); bg.addColorStop(.55, c2); bg.addColorStop(1, '#120c20');
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1920);
  g.fillStyle = 'rgba(10,6,20,.35)'; g.fillRect(0, 0, 1080, 1920);
  g.fillStyle = '#fff'; g.font = '800 44px system-ui, sans-serif'; g.fillText('Mix', 90, 1830);
  return { c, g };
}
function wrapText(g, text, x, y, max, lh, lines = 2) {
  const words = String(text).split(' '); let line = '', n = 0;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width > max && line) { g.fillText(n === lines - 1 ? line + '…' : line, x, y); y += lh; line = w; if (++n >= lines) return y; }
    else line = test;
  }
  if (line) { g.fillText(line, x, y); y += lh; }
  return y;
}
async function shareCanvas(c, name) {
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const file = new File([blob], name + '.png', { type: 'image/png' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch { return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Картинка сохранена');
}
// ---------- «Поделиться»: карточка и ссылка ----------
// o: { title, note, extra: html, card: Promise<canvas>, name, text, url: () => адрес }; возвращает окно и функцию смены карточки
function shareSheet(o) {
  const d = modal(`<h2>${esc(o.title)}</h2><div class="pfcard shcard"><span class="spin"></span></div>${o.extra || ''}${o.note ? `<p class="pfnote">${esc(o.note)}</p>` : ''}<div class="shacts"><button class="btn primary" id="shGo" disabled>Отправить</button><button class="btn" id="shLink">Только ссылка</button><button class="btn" id="shPic" disabled>Картинка</button><button class="btn" data-x>Закрыть</button></div>`);
  $('[data-x]', d).onclick = closeLayer;
  let file = null, cv = null, turn = 0; const go = $('#shGo', d), pic = $('#shPic', d);
  const copy = async () => { try { await navigator.clipboard.writeText(o.url()); toast('Ссылка скопирована'); } catch { toast(o.url()); } };
  // готовим заранее: на iPhone окно «Поделиться» открывается только сразу после нажатия
  const set = async card => {
    const my = ++turn; go.disabled = pic.disabled = true;
    try {
      const c = await card, b = await new Promise(r => c.toBlob(r, 'image/jpeg', .92)); if (my !== turn || !d.isConnected) return;
      cv = c; file = new File([b], o.name + '.jpg', { type: 'image/jpeg' }); c.setAttribute('role', 'img'); c.setAttribute('aria-label', o.text); $('.shcard', d).replaceChildren(c); pic.disabled = false;
      if (navigator.canShare?.({ files: [file] })) go.disabled = false; else go.hidden = true;
    } catch (e) { console.warn('share card', e); if (my === turn && d.isConnected) go.hidden = pic.hidden = $('.shcard', d).hidden = true; }
  };
  go.onclick = async () => { try { await navigator.share({ files: [file], text: o.text + '\n' + o.url() }); closeLayer(); } catch (e) { if (e.name !== 'AbortError') copy(); } };
  $('#shLink', d).onclick = async () => { if (navigator.share) { try { await navigator.share({ title: o.text, url: o.url() }); closeLayer(); return; } catch (e) { if (e.name === 'AbortError') return; } } copy(); };
  pic.onclick = () => shareCanvas(cv, o.name);
  if (o.card) set(o.card); return { d, set };
}
const picOf = async t => !t ? null : t.cover ? coverUrl(t.id).catch(() => null) : t.art || null;
// та же песня в Deezer: сначала точный поиск, потом обычный
async function dzFind(t) { const same = l => l.find(s => sameTrack(s, t)); return same(await findDeezer(t.artist, t.title, 5).catch(() => [])) || same(await searchDeezer(cleanTag(t.artist) + ' ' + t.title.replace(/[([].*?[)\]]/g, ''), 5).catch(() => [])) || null; }
// громкость песни по кругу: готовая волна трека, а если его нет на устройстве, то волна отрывка
async function ringOf(t, f, D) {
  if (/^\d{40,}$/.test(t.peaks || '')) return D.ring([...t.peaks].map(Number));
  if (!f?.preview) return null;
  try { const b = await (await fetch(f.preview, { signal: AbortSignal.timeout(9000) })).arrayBuffer(); return D.ring((await new OfflineAudioContext(1, 22050, 22050).decodeAudioData(b)).getChannelData(0)); } catch { return null; }
}
async function shareSong(t) {
  if (!t) { toast('Сначала включи трек'); return; }
  const info = { title: t.title, artist: t.artist, dzId: null, yt: t.yt || null, w: null };
  const { d, set } = shareSheet({ title: 'Поделиться песней', name: 'Песня', text: t.title + (t.artist ? ', ' + t.artist : ''), url: () => songLink(SITE, info),
    extra: `<div class="presets shkind"><button class="chip on" data-k="disc">Пластинка</button><button class="chip" data-k="line" hidden>Строчка</button></div><select class="inp shline" hidden aria-label="Строчка из песни"></select>
      <div class="shfull"><b>Весь трек</b><small>Ищу на YouTube…</small><form hidden><input class="inp" name="y" placeholder="Ссылка с YouTube" autocomplete="off" inputmode="url"><button class="btn">Готово</button></form><a target="_blank" rel="noopener" hidden href="https://www.youtube.com/results?search_query=${encodeURIComponent((t.artist || '') + ' ' + t.title)}">Найти на YouTube</a><button class="shother" hidden>Другая ссылка</button></div>` });
  const [D, Y, img, ly, f] = await Promise.all([import('./disc.js'), import('./yt.js'), picOf(t).then(loadImg), db.get('kv', 'ly:' + t.id).catch(() => null), dzFind(t).catch(() => null)]); if (!d.isConnected) return;
  info.dzId = f?.dzId || null; const note = $('.shfull small', d), form = $('.shfull form', d), find = $('.shfull a', d), other = $('.shother', d); other.onclick = () => { other.hidden = true; form.hidden = find.hidden = false; form.y.focus(); };
  const full = (id, name) => { info.yt = id; form.hidden = find.hidden = !!id; other.hidden = !id; note.textContent = id ? 'Друг послушает песню целиком: ' + (name || 'официальное видео на YouTube') : 'Сам не нашёл. Вставь ссылку с YouTube, и друг послушает песню целиком. Без неё будет отрывок.'; };
  const keep = id => { t.yt = id; if (tracks.has(t.id)) saveTrack(t); };
  if (info.yt) full(info.yt); else Y.ytFind(info.dzId, jsonp).catch(() => null).then(async id => { const name = id ? await Y.ytName(id) : null; if (!d.isConnected) return; if (id && name !== null) keep(id); full(name !== null ? id : null, name); });
  form.onsubmit = async e => { e.preventDefault(); const id = Y.ytId(form.y.value); if (!id) { toast('Это не ссылка на видео YouTube'); return; } note.textContent = 'Проверяю видео…'; const name = await Y.ytName(id); if (!d.isConnected) return; if (name === null) { full(null); toast('Это видео нельзя включить на другом сайте'); return; } keep(id); full(id, name); };
  const ring = await ringOf(t, f, D); if (!d.isConnected) return; if (ring) info.w = D.pack(ring);
  const all = [...new Set((ly?.synced || []).map(l => l.text).map(s => String(s || '').trim()).filter(s => s.length > 5 && s.length < 110))], sel = $('.shline', d), chips = $$('.shkind .chip', d);
  if (all.length) { chips[1].hidden = false; sel.replaceChildren(...all.map(s => Object.assign(document.createElement('option'), { textContent: s, value: s }))); if (engine.track?.id === t.id && ly.synced?.length) { const now = ly.synced.findLast(l => l.t <= engine.position && all.includes(l.text?.trim())); if (now) sel.value = now.text.trim(); } }
  let kind = 'disc'; const draw = () => set(kind === 'line' ? D.lineCard(t, img, ring, sel.value) : D.discCard(t, img, ring));
  chips.forEach(c => { c.onclick = () => { kind = c.dataset.k; chips.forEach(x => x.classList.toggle('on', x === c)); sel.hidden = kind !== 'line'; draw(); }; }); sel.onchange = draw; draw();
}
// ---------- итоги года сторисами ----------
const yearCtx = {
  lang: () => settings.lang, listens: allListens, getT: id => { const t = tracks.get(id); return t && !t.previewOnly ? t : null; },
  artistOf: l => { const t = tracks.get(l.id); return (t && creditIndex().get(t.id)?.[0]) || (l.artist ? { key: normKey(l.artist), name: l.artist } : null); },
  coverHTML: t => coverHTML(t), hydrateIn, blob: id => db.get('blobs', id), get engine() { return engine; }, volume: () => settings.vol, loadImg, searchArtists, excerpt: dzFind,
  coverKey: id => { const t = tracks.get(id); return !t || !(t.cover || t.art) ? null : t.album ? normKey(t.album) + '|' + normKey(t.artist || '') : t.art || t.id; },
  pic: id => picOf(tracks.get(id)), busy: () => !!layer.firstElementChild, shareSong,
  shareYear: (y, card) => shareSheet({ title: 'Поделиться итогами', note: 'Уйдут карточка и ссылка на Mix.', name: 'Мой ' + y + ' в Mix', text: settings.lang === 'en' ? 'My ' + y + ' in Mix' : 'Мой ' + y + ' в Mix', url: () => SITE, card }),
  savePlaylist: (y, ids) => { const id = 'year' + y, name = settings.lang === 'en' ? 'My ' + y : 'Мой ' + y; let p = lib.playlists.find(q => q.id === id); if (p) p.ids = ids; else lib.playlists.push(p = { id, name, ids }); saveLib(); renderNav(); toast('Плейлист сохранён'); },
};
// в январе «Итоги года» — это прошлый год: новый только начался
const yearNow = () => { const d = new Date(); return d.getFullYear() - (d.getMonth() ? 0 : 1); };
// годы, за которые есть что показать: если их несколько, у каждого своя кнопка
function yearChips() {
  const n = {}; for (const l of allListens()) { const y = new Date(l.at).getFullYear(); n[y] = (n[y] || 0) + 1; }
  const ys = Object.keys(n).filter(y => n[y] >= 9).sort((a, b) => b - a);
  return ys.length < 2 ? '<button class="chip" data-act="yearCard">Итоги года</button>' : ys.map(y => `<button class="chip" data-act="yearCard:${y}">Итоги ${y}</button>`).join('');
}
async function openYear(y = yearNow()) { const m = await import('./year.js'); for (const k of new Set([y, new Date().getFullYear(), y - 1])) if (await m.startYear(yearCtx, k)) return; toast('Пока мало прослушиваний для итогов'); }
// 30 декабря (или 31-го, если 30-го Mix не открывали) итоги показываются сами, один раз
async function yearAuto() {
  const d = new Date(), y = d.getFullYear();
  if (d.getMonth() !== 11 || d.getDate() < 30 || settings.yearSeen === y || document.hidden || !libReady || !engine.paused || layer.firstElementChild || document.querySelector('.recap')) return;
  const m = await import('./year.js'); if (!m.enough(m.recapFor(yearCtx, y))) return;
  settings.yearSeen = y; saveSettings(); await m.startYear(yearCtx, y);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(yearAuto, 800); });

const viewName = () => (smartName(view) || (view.startsWith('collab:') ? (settings.collabs || []).find(c => c.id === view.slice(7))?.title : null)) || ({ ...SMART, news: 'Новинки', stats: 'Итоги', dups: 'Дубликаты', settings: 'Настройки', all: 'Вся музыка', liked: 'Любимое', recent: 'Недавние', fix: 'Проверка названий', wave: 'Волна', wish: 'Хочу скачать', albums: 'Альбомы' })[view] || (view.startsWith('webartist:') ? decodeURIComponent(view.slice(10)) : view.startsWith('album:') ? (albumByKey(view.slice(6)) || webAlbum(view.slice(6)))?.name : view.startsWith('artist:') ? artistGroups().find(g => g.key === view.slice(7))?.name : lib.playlists.find(p => p.id === view)?.name) || 'Плейлист';

function rowHTML(t, n) {
  const liked = lib.likes.has(libIdOf(t));
  const dot = t.downloaded ? '' : `<span class="dl${t.dlp != null ? ' ing' : ''}" title="${t.dlp != null ? 'Скачивается' : 'Ещё не скачан'}"></span>`;
  return `<li class="row${t.id === curId ? ' on' : ''}" data-id="${esc(t.id)}">
    <span class="idx"><span class="num">${n}</span><span class="eqi"><i></i><i></i><i></i></span></span>
    ${coverHTML(t)}
    <span class="ttl"><span class="t">${dot}${esc(t.title)}${t.previewOnly || t.source === 'preview' ? '<em class="pvtag">30 с</em>' : ''}</span><span class="a">${esc(t.artist || 'Неизвестный артист')}</span></span>
    <span class="alb">${esc(t.album || '')}</span>
    <button class="like${liked ? ' on' : ''}" data-like title="${liked ? 'Убрать из любимого' : 'В любимое'}"><svg><use href="#i-heart${liked ? '' : '-o'}"/></svg></button>
    <button class="add" data-add title="Добавить в плейлист или альбом"><svg><use href="#i-plus"/></svg></button>
    <span class="dur">${fmt(t.duration)}</span>
    <button class="more" data-more title="Ещё"><svg><use href="#i-more"/></svg></button>
  </li>`;
}

let lastView;
function render() {
  creditCache = null;
  if (catFor !== view || !(view.startsWith('artist:') || view.startsWith('webartist:'))) document.body.classList.remove('artview');
  { let b = $("#backBtn"); if (!b) { b = document.createElement("button"); b.id = "backBtn"; b.className = "backbtn"; b.title = "Назад"; b.innerHTML = '<svg><use href="#i-arrow"/></svg>Назад'; b.onclick = () => history.back(); $(".head").prepend(b); } b.hidden = !navStack.length || tabIds().includes(view); }
  document.body.classList.toggle('calm', !(view === 'all' || view === 'liked' || lib.playlists.some(p => p.id === view))); // эффекты фона только во «Вся музыка», «Любимое» и плейлистах
  if (lastView !== view) { lastView = view; const m = $('#main'); m.classList.remove('vin'); void m.offsetWidth; m.classList.add('vin'); }
  // шапка плейлиста: мозаика из обложек его треков
  { const day = view === 'smart:day', co = view.startsWith('collab:') && plOf(view), pl = day ? { ids: dayIds() } : co ? { pic: co.pic, ids: viewIds() } : lib.playlists.find(p => p.id === view), head = $('.head'); let hc = $('#hcover');
    if (pl) { if (!hc) { hc = document.createElement('button'); hc.id = 'hcover'; head.prepend(hc); }
      const own = plPic(pl), ts = own ? [1] : pl.ids.map(getT).filter(Boolean).slice(0, 4);
      hc.disabled = day; if (day) { delete hc.dataset.act; hc.removeAttribute('title'); } else { hc.dataset.act = 'plPic'; hc.title = 'Сменить картинку'; }
      hc.className = 'hcover n' + ts.length; hc.innerHTML = (own || ts.map(t => coverHTML(t)).join('')) + (day ? '' : '<i class="plpen"><svg><use href="#i-pen"/></svg></i>'); }
    else hc?.remove();
    head.classList.toggle('plview', !!pl); }
  $('.head-tools').hidden = view === 'profile' || view.startsWith('friend:') || view === 'fix' || view === 'wave' || view === 'wish' || view === 'settings' || view === 'news' || view === 'stats' || view === 'dups';
  $('#addFiles').hidden = view === 'artists';
  $('.fixbar')?.remove();
  if (view !== 'all') { $('#shelf').hidden = true; $('#shelf').innerHTML = ''; }
  $('#sort').hidden = ['artists', 'recent', 'albums', 'news', 'stats', 'dups', 'settings'].includes(view) || !!smartName(view) || view === 'profile' || view.startsWith('friend:') || view.startsWith('collab:') || view.startsWith('album:');
  $('#sort').value = settings.sort;
  if (['fix', 'wave', 'wish', 'artists', 'albums'].includes(view)) { clearList(); $('#extra').innerHTML = ''; $('#disc').innerHTML = ''; }
  if (view === 'profile' || view.startsWith('friend:')) { clearList(); $('#extra').innerHTML = ''; $('#disc').innerHTML = ''; $('#shelf').hidden = true; view === 'profile' ? renderProfile() : renderFriend(view.slice(7)); renderNav(); return; }
  if (view === 'fix') { renderFix(); renderNav(); return; }
  if (view === 'wave') { renderWave(); renderNav(); return; }
  if (view === 'wish') { renderWish(); renderNav(); return; }
  if (view === 'news' || view === 'stats' || view === 'dups' || view === 'settings') { clearList(); $('#playAll').hidden = true; $('#extra').innerHTML = ''; $('#disc').innerHTML = ''; view === 'news' ? renderNews() : view === 'dups' ? renderDups() : view === 'settings' ? renderSettings() : renderStats(); renderNav(); if (view === 'news') newsHunt(); return; }
  if (view === 'artists') { $('#playAll').hidden = true; $('#extra').innerHTML = ''; renderArtists(); renderNav(); paintWebSearch(); return; }
  if (view === 'albums') { clearList(); $('#playAll').hidden = true; $('#extra').innerHTML = ''; renderAlbums(); renderNav(); paintWebSearch(); return; }
  const ids = viewIds();
  $('#viewTitle').firstChild.textContent = viewName();
  const total = ids.reduce((s, id) => s + (getT(id).duration || 0), 0);
  listSub = ids.length ? tracksWord(ids.length) + (total > 7200 ? ', ' + Math.round(total / 3600) + ' ч' : total > 60 ? ', ' + Math.round(total / 60) + ' мин' : '') : '';
  paintSub();
  $('#playAll').hidden = !ids.length; $('#playAll').lastChild.textContent = view === 'smart:day' ? 'Слушать' : 'Слушать вперемешку'; $('#playAll use').setAttribute('href', view === 'smart:day' ? '#i-play' : '#i-shuffle');
  const empty = $('#empty');
  empty.hidden = !!ids.length;
  if (!ids.length) empty.innerHTML = emptyHTML();
  const rows = $('#rows');
  const cut = view.startsWith('artist:') && !artistAll && ids.length > 6;
  listIds = cut ? ids.slice(0, 5) : ids; listFrom = -1;
  if (!view.startsWith('artist:') && !view.startsWith('webartist:')) $('#disc').innerHTML = '';
  $('#extra').innerHTML = '';
  paintWebSearch();
  { const pl = lib.playlists.find(p => p.id === view); if (pl && pl.ids.length) $('#extra').insertAdjacentHTML('beforeend', '<button class="btn showall danger" data-act="delPlaylist">Удалить плейлист</button>'); }
  { const pl = lib.playlists.find(p => p.id === view); if (pl && pl.ids.length && tgCfg?.chatId) $('#extra').insertAdjacentHTML('afterbegin', '<button class="btn showall" data-act="sharePl">Поделиться плейлистом с музыкой</button>'); }
  { const left = ids.filter(id => { const t = getT(id); return t && t.source === 'tg' && !t.downloaded; }).length;
    if (left && (view === 'liked' || view.startsWith('pl') || view.startsWith('album:') || view.startsWith('collab:') || smartName(view))) $('#extra').insertAdjacentHTML('afterbegin', `<button class="btn showall" data-act="offline">Скачать для офлайна (${left})</button>`); }
  if (view.startsWith('collab:') && navigator.onLine) { const c = (settings.collabs || []).find(x => x.id === view.slice(7)); if (c && Date.now() - (c.scanned || 0) > 60e3) { c.scanned = Date.now(); scanCollab(c).catch(() => {}); } }
  if (view.startsWith('webartist:')) { paintArtistCatalog(); $('#empty').hidden = true; $('#playAll').hidden = true; }
  if (view.startsWith('artist:')) { paintArtistCatalog(); if (cut) $('#extra').innerHTML = `<button class="btn showall" data-act="artistAll">Показать все треки (${ids.length})</button>`; }
  if (view.startsWith('album:')) { const g = albumByKey(view.slice(6)) || webAlbum(view.slice(6)); if (g) { if (g.total > ids.length) { listSub = `есть ${ids.length} из ${g.total}`; paintSub(); } paintAlbumMissing(g); } }
  renderShelf();
  paintList();
  renderNav();
}
// Полка наверху «Всей музыки»: вход в Волну и то, что слушал недавно
function renderShelf() {
  const el = $('#shelf');
  const recent = [...new Set(lib.history.map(h => h.id))].filter(id => tracks.has(id)).slice(0, 10);
  el.hidden = view !== 'all' || !!query || !tracks.size;
  if (el.hidden) { el.innerHTML = ''; return; }
  const day = dayIds();
  const chips = `<div class="libchips">${LIB_FILTERS.map(([k, n]) => `<button class="chip${libFilter === k ? ' on' : ''}" data-libf="${k}">${n}</button>`).join('')}</div>`;
  el.innerHTML = chips + `<div class="shelfrow"><button class="tile wavetile" data-view="wave"><span class="tileorb"><svg><use href="#i-wave"/></svg></span><b>Моя волна</b><small>Твоё и похожее</small></button><button class="tile wavetile rndtile" data-act="random" title="Любая из твоих песен, без алгоритмов"><span class="tileorb"></span><b>Рандом</b><small>Все песни</small></button>`
    + (day.length ? `<button class="tile pltile" data-view="smart:day">${mosaicHTML(day)}<b>Микс дня</b><small>${tracksWord(day.length)}</small></button>` : '')
    + recent.map(id => { const t = tracks.get(id); return `<button class="tile" data-play="${esc(id)}">${coverHTML(t)}<b>${esc(t.title)}</b><small>${esc(t.artist || 'Неизвестный артист')}</small></button>`; }).join('') + '</div>';
  hydrateIn(el); fillTiles(el);
}
// Волна из обложек и рулетка: холсты живут отдельно от разметки, поэтому перерисовка списка их не сбивает
const waveCv = {};
function fillTiles(root) {
  for (const [sel, k] of [['.wavetile:not(.rndtile) .tileorb', 'tile'], ['.wavebtn .wavepic', 'page']]) { const o = root.querySelector(sel); if (!o) continue; o.append(waveCv[k] ??= waveCanvas()); o.classList.toggle('haswave', waveReady()); if (waveReady()) drawWave(waveCv[k]); }
  root.querySelector('.rndtile .tileorb')?.append(roulette());
  const seenAl = new Set(), pick = [...new Set([...lib.history.slice(0, 60).map(h => h.id), ...order])].map(id => tracks.get(id)).filter(t => { if (!t || t.previewOnly || !(t.cover || t.art)) return false; const k = t.artist + '|' + (albumKeyOf(t.album) || t.id); return !seenAl.has(k) && seenAl.add(k); }).slice(0, 7);
  if ((!waveReady() || Date.now() - waveAt > 6 * 36e5 || (waveGot < 5 && pick.length > waveGot))) { waveAt = Date.now(); waveGot = pick.length; setWaveCovers(pick.map(t => t.id).join() || '0', pick.map(t => () => t.cover ? db.get('covers', t.id) : fetchArt(t.art))).then(() => { if (waveReady()) for (const o of $$('.tileorb, .wavepic')) if (o.querySelector('.wavecv')) o.classList.add('haswave'); }).catch(() => {}); }
}
let waveAt = 0, waveGot = 0;
// Виртуальный список: при тысячах треков в странице лежат только те строки, что видно на экране
let listIds = [], listFrom = -1, listTo = -1, listTick = false;
const BUFFER = 18;
function clearList() { listIds = []; listFrom = -1; const r = $('#rows'); r.style.paddingTop = r.style.paddingBottom = ''; }
function paintList() {
  const rows = $('#rows'), main = $('#main');
  if (!listIds.length) { rows.style.paddingTop = rows.style.paddingBottom = ''; if (listFrom !== -2) rows.innerHTML = ''; listFrom = -2; return; }
  const rowH = skin()?.rowH || (isPhone() ? 66 : 62), full = listFrom < 0;
  const top = rows.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
  const seenFrom = Math.floor((main.scrollTop - top) / rowH), seenTo = Math.ceil((main.scrollTop - top + main.clientHeight) / rowH);
  // пока запас строк не подходит к концу, ничего не трогаем
  if (!full && (seenFrom - 6 >= listFrom || listFrom === 0) && (seenTo + 6 <= listTo || listTo === listIds.length)) return;
  if (seenFrom >= listIds.length) { main.scrollTop = 0; listFrom = -1; paintList(); return; } // список стал короче
  const from = Math.max(0, seenFrom - BUFFER), to = Math.min(listIds.length, seenTo + BUFFER);
  const had = full ? new Map() : new Map([...rows.children].map(el => [el.dataset.id, el]));
  const box = document.createElement('template'), frag = document.createDocumentFragment();
  for (let i = from; i < to; i++) {
    const id = listIds[i];
    let el = had.get(id);
    if (!el) { box.innerHTML = rowHTML(getT(id), i + 1); el = box.content.firstElementChild; }
    frag.append(el);
  }
  listFrom = from; listTo = to;
  padList();
  rows.replaceChildren(frag);
  hydrateIn(rows);
}
// пустое место вместо строк, которых сейчас нет в странице
function padList() {
  if (listFrom < 0 || !listIds.length) return;
  const rowH = skin()?.rowH || (isPhone() ? 66 : 62), extra = nowExtra(), at = extra ? listIds.indexOf(curId) : -1, s = $('#rows').style;
  s.paddingTop = listFrom * rowH + (at >= 0 && at < listFrom ? extra : 0) + 'px';
  s.paddingBottom = (listIds.length - listTo) * rowH + (at >= listTo ? extra : 0) + 'px';
}
function emptyHTML() {
  if (query) return `<h2>Ничего не нашлось</h2><p>По запросу «${esc(query)}» треков нет. Попробуй часть названия или имя артиста.</p>`;
  if (view === 'liked') return `<h2>Здесь будет любимое</h2><p>Нажми на сердечко у трека, и он появится в этом списке.</p>`;
  if (view.startsWith('artist:')) return '<h2>Треков этого автора больше нет</h2>';
  if (view.startsWith('collab:')) return '<h2>Плейлист пока пустой</h2><p>Добавляйте треки: «⋯» у трека → «Добавить в плейлист» → этот совместный плейлист. Или просто пересылайте треки в эту группу в Telegram.</p>';
  if (smartName(view)) return '<h2>Пока пусто</h2><p>Подборка соберётся сама, когда ты послушаешь больше музыки.</p>';
  if (view.startsWith('album:')) return '<h2>Из этого альбома у тебя пока ничего нет</h2><p>Ниже весь трек-лист: плюс — в «Хочу скачать».</p>';
  if (view === 'recent') return `<h2>Ты ещё ничего не слушал</h2><p>Включи любой трек, и история появится здесь.</p>`;
  if (view !== 'all') return `<h2>Плейлист пока пустой</h2><p>Нажми «⋯» у любого трека и выбери «Добавить в плейлист».</p>
    <div class="acts"><button class="btn" data-act="delPlaylist">Удалить плейлист</button></div>`;
  return tracks.size ? '<h2>Здесь пока пусто</h2><p>Попробуй другой фильтр сверху.</p>' : welcomeHTML();
}
// Первый запуск: сначала музыка с этого устройства (работает сразу), Telegram — когда захочется её на всех устройствах
const isTouch = () => matchMedia('(pointer: coarse)').matches;
function welcomeHTML() {
  return `<div class="welcome"><h2>Твоя музыка в красивом плеере</h2>
    <p>Добавь свои треки — и слушай сразу: переходы как у диджея, тексты песен, обложки и названия Mix найдёт сам.</p>
    <button class="dropzone" data-act="files"><svg><use href="#i-plus"/></svg><b>${isTouch() ? 'Выбрать музыку' : 'Выбрать файлы'}</b><small>mp3, m4a, flac, ogg, wav</small><small>${isTouch() ? 'Из «Файлов» на телефоне' : 'или перетащи их прямо сюда'}</small></button>
    <div class="welcome-tg"><b>Музыка на всех устройствах</b>
      <p>Храни треки в своём закрытом Telegram-канале — это бесплатное облако без ограничений. Mix подтянет их и на телефон, и на компьютер, и они будут играть без интернета.</p>
      <ol class="tgsteps"><li><b>Создай закрытый канал</b><span>В Telegram: «Новое сообщение» → «Создать канал»</span></li><li><b>Кидай туда mp3</b><span>С телефона или компьютера, как обычные файлы</span></li><li><b>Подключи его здесь</b><span>Один раз, около пяти минут</span></li></ol>
      <div class="acts"><button class="btn" data-act="tg">Подключить Telegram</button></div>
      ${needsIosInstallHint() ? '<p class="tgsolo">На iPhone сначала нажми «Поделиться» → «На экран Домой» и открой Mix с этой иконки: у неё своё хранилище, и вход в Telegram нужно делать в ней.</p>' : ''}</div></div>`;
}
function updateRow(id) {
  const el = $(`.row[data-id="${CSS.escape(id)}"]`);
  if (!el) return;
  const n = el.querySelector('.num').textContent;
  el.outerHTML = rowHTML(getT(id), n);
  hydrateIn($(`.row[data-id="${CSS.escape(id)}"]`));
}
function markCurrent() {
  $$('.row.on').forEach(r => r.classList.remove('on'));
  if (curId) $(`.row[data-id="${CSS.escape(curId)}"]`)?.classList.add('on');
  placeNow(true); if (nowExtra()) padList();
}
// «Классическая»: строка играющей песни раскрывается, в ней строчка текста и волна с перемоткой
const isClassic = () => settings.skin === 'classic', nowExtra = () => isClassic() ? 46 : skin()?.nowExtra || 0;
function placeNow(fresh) {
  const row = isClassic() && curId ? $('#main .row.on') : null, was = nowEl.parentElement;
  if (was === row) return; was?.classList.remove('nowx'); if (!row) { nowEl.remove(); return; }
  row.append(nowEl); row.classList.add('nowx'); paintNowWave();
  if (fresh && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const h = row.offsetHeight; row.animate([{ height: h - 46 + 'px' }, { height: h + 'px' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' }); nowEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 }); }
}
function paintNowWave() {
  const p = engine.track?.peaks || '', key = curId + p; if (nowEl.dataset.k === key) return; nowEl.dataset.k = key;
  const n = p.length * 2 || 1, d = p ? [...p].flatMap((c, i) => [+c, (+c + +(p[i + 1] ?? c)) / 2]).map((c, i) => { const h = 8 + c * 9; return `M${i + .3} ${50 - h / 2}h.4v${h}h-.4z`; }).join('') : 'M0 47h1v6h-1z';
  for (const s of nowEl.querySelectorAll('svg')) { s.setAttribute('viewBox', `0 0 ${n} 100`); s.firstChild.setAttribute('d', d); }
}

// тема красит строки списка (например, корешки пластинок)
new MutationObserver(() => { placeNow(); skinCall('rows', $('#main'), getT); }).observe($('#main'), { childList: true, subtree: true });
const isPhone = () => matchMedia('(max-width: 900px)').matches;
// верхняя панель настраивается: какие разделы показывать — Настройки → «Верхняя панель»
const TAB_OPTS = { wave: ['wave', 'Волна'], all: ['all', 'Музыка'], artists: ['artist', 'Авторы'], liked: ['heart', 'Любимое'], albums: ['list', 'Альбомы'], recent: ['clock', 'Недавние'], news: ['wand', 'Новинки'], stats: ['eq', 'Итоги'], profile: ['artist', 'Профиль'], wish: ['wish', 'Хочу скачать'], settings: ['gear', 'Настройки'] };
const footIds = () => (settings.foot || FOOT_DEF).filter(k => FOOT[k] && (k !== 'mini' || canMini()));
const tabIds = () => (settings.tabs || ['wave', 'all', 'artists', 'liked', 'settings']).filter(k => TAB_OPTS[k]);
function renderTabs() {
  const main = tabIds();
  const on = id => view === id || (id === 'artists' && view.startsWith('artist:'));
  const tab = (id, icon, name) => `<button class="${on(id) ? 'on' : ''}" data-view="${id}"><svg><use href="#i-${icon}"/></svg><span>${name}</span></button>`;
  $('#tabs').style.gridTemplateColumns = `repeat(${main.length + 1}, 1fr)`;
  $('#tabs').innerHTML = main.map(k => tab(k, ...TAB_OPTS[k])).join('')
    + `<button class="${main.some(on) ? '' : 'on'}" data-act="more"><svg><use href="#i-more"/></svg><span>Ещё</span>${wishes().length + fixCount() ? '<i class="tabdot"></i>' : ''}</button>`;
}
function openMore() {
  const row = (attr, icon, name, n, pic = '') => `<button class="morerow" ${attr}>${pic || `<svg><use href="#i-${icon}"/></svg>`}<span>${esc(name)}</span>${n ? `<em>${n}</em>` : ''}</button>`;
  modal(`<div class="grab"></div>
    ${row('data-view="profile"', 'artist', 'Профиль')}
    <div class="morehead">Плейлисты<button data-act="newPlaylist" title="Новый плейлист"><svg><use href="#i-plus"/></svg></button></div>
    ${lib.playlists.map(p => row(`data-view="${esc(p.id)}"`, 'list', p.name, p.ids.length, plPic(p, 'plico'))).join('') || '<p class="morenote">Пока нет. Нажми плюс, чтобы создать первый.</p>'}
    ${(settings.collabs || []).map(c => row(`data-view="collab:${esc(c.id)}"`, 'artist', c.title, 0, plPic(c, 'plico'))).join('')}${row('data-act="collab"', 'plus', 'Совместный плейлист')}
    <div class="morehead">Слушать</div>
    ${row('data-view="news"', 'wave', 'Новинки', newsUnseen())}
    ${row('data-view="stats"', 'clock', 'Итоги')}
    ${smartEntries().map(([k, n]) => row(`data-view="${k}"`, 'list', n)).join('')}
    <div class="morehead">Библиотека</div>
    ${row('data-view="albums"', 'list', 'Альбомы')}
    ${row('data-view="recent"', 'clock', 'Недавние')}
    <div class="morehead">Инструменты</div>
    ${row('data-view="fix"', 'wand', 'Проверка названий', fixCount())}
    ${row('data-act="import"', 'plus', 'Импорт плейлиста')}
    ${row('data-view="dups"', 'copy', 'Дубликаты')}
    ${row('data-act="invite"', 'artist', 'Mix для друга')}
    ${row('data-view="settings"', 'eq', 'Настройки')}
    <div class="tgcard moretg">${$('#tgcard').innerHTML}</div>`);
}
// папки в боковом меню: «Подборки» и «Плейлисты» складываются по нажатию на заголовок
let navFold = {}; try { navFold = JSON.parse(localStorage.getItem('mixFold') || '{}'); } catch {}
const fold = (k, name, extra, body) => `<div class="nav-title navgrp fhead${navFold[k] ? ' shut' : ''}" data-fold="${k}"><span class="fchev"><svg><use href="#i-up"/></svg></span><span class="fname">${name}</span>${extra}</div><div class="fbody${navFold[k] ? ' shut' : ''}"><div>${body}</div></div>`;
$('#nav').addEventListener('click', e => {
  const h = e.target.closest('[data-fold]'); if (!h || e.target.closest('button')) return;
  const k = h.dataset.fold; navFold[k] = !navFold[k]; try { localStorage.setItem('mixFold', JSON.stringify(navFold)); } catch {}
  h.classList.toggle('shut', navFold[k]); h.nextElementSibling.classList.toggle('shut', navFold[k]);
});
function renderNav() {
  renderTabs();
  const item = (id, icon, name, n, pic = '') => `<button class="${view === id || (id === 'artists' && view.startsWith('artist:')) ? 'on' : ''}" data-view="${esc(id)}">${pic || `<svg><use href="#i-${icon}"/></svg>`}${esc(name)}${n != null ? `<span class="n">${n}</span>` : ''}</button>`;
  const head = name => `<div class="nav-title navgrp">${name}</div>`;
  $('#nav').innerHTML = item('profile', 'artist', (lib.profile?.name || 'Профиль')) + (settings.friends || []).map(f => item('friend:' + f.id, 'artist', f.title)).join('') + head('Слушать') + item('wave', 'wave', 'Волна')
    + item('news', 'wave', 'Новинки', newsUnseen() || null)
    + item('stats', 'clock', 'Итоги')
    + head('Библиотека') + item('all', 'all', 'Вся музыка', order.length || null)
    + item('artists', 'artist', 'Авторы')
    + item('albums', 'list', 'Альбомы')
    + item('liked', 'heart', 'Любимое', lib.likes.size || null)
    + item('recent', 'clock', 'Недавние')
    + head('Инструменты')
    + item('fix', 'wand', 'Проверка названий', fixCount() || null)
    + `<button data-act="import"><svg><use href="#i-plus"/></svg>Импорт плейлиста</button>`
    + item('dups', 'copy', 'Дубликаты')
    + `<button data-act="invite"><svg><use href="#i-artist"/></svg>Mix для друга</button>`
    + item('settings', 'eq', 'Настройки')
    + fold('sm', 'Подборки', '', smartEntries().map(([k, n]) => item(k, 'list', n)).join(''))
    + fold('pl', 'Плейлисты', `<button data-act="newPlaylist" title="Новый плейлист"><svg><use href="#i-plus"/></svg></button>`,
      (settings.collabs || []).map(c => item('collab:' + c.id, 'artist', '👥 ' + c.title, null, plPic(c, 'plico'))).join('')
      + lib.playlists.map(p => item(p.id, 'list', p.name, p.ids.length || null, plPic(p, 'plico'))).join('')
      + `<button data-act="collab"><svg><use href="#i-plus"/></svg>Совместный плейлист</button>`);
}

// ---------- очередь и плеер ----------
const engine = new Engine({
  load: loadAudio,
  getNext: t => { const id = neighbour(t.id, 1); return id ? getT(id) : null; },
  onBounds: (t, b) => { t.bounds = b; if (!t.duration) { t.duration = b.d; updateRow(t.id); } saveTrack(t); },
});
engine.cf = settings.cf;

let userQueue = [], queueAnchor = null, fromUser = null;
function neighbour(id, dir) {
  if (dir > 0 && userQueue.length) return userQueue[0];
  let i = id === fromUser ? -1 : queue.indexOf(id);
  if (i < 0) i = queue.indexOf(queueAnchor); // сейчас играет трек из ручной очереди
  if (i < 0 || !queue.length) return null;
  let j = i + dir;
  if (j >= queue.length) { if (!settings.repeat && !waveMode) return null; j = 0; }
  if (j < 0) j = settings.repeat ? queue.length - 1 : 0;
  return queue[j] === id && dir > 0 ? null : queue[j];
}
function shuffled(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
// Вперемешку, но так, чтобы треки подходили друг к другу. Первые 200 подбираем, остальные случайно: дальше всё равно редко доходят.
function smartShuffle(startId, ids) {
  // Первые 12 подбираем сразу, чтобы песня включилась без задержки, остальные понемногу, пока она играет
  const rest = ids.filter(id => id !== startId), used = new Set(), taste = currentTaste(), hist = recentIds();
  const more = (n, after) => { const got = nextWave(rest.filter(id => !used.has(id)).map(id => tracks.get(id)).filter(Boolean), taste, { count: n, after, history: hist }).map(t => t.id); for (const id of got) used.add(id); return got; };
  const q = [startId, ...more(12, tracks.get(startId))]; let k = q.length; q.push(...shuffled(rest.filter(id => !used.has(id))));
  const step = () => {
    if (queue !== q || q.length !== rest.length + 1 || used.size >= 200) return; // очередь уже другая или её поменяли руками
    const tail = q.slice(k), left = new Set(tail); if (tail.some(id => used.has(id)) || q.indexOf(curId) >= k) return;
    const got = more(12, tracks.get(q[k - 1])); if (!got.length) return; for (const id of got) left.delete(id);
    q.splice(k, q.length, ...got, ...left); k += got.length; setTimeout(step, 250);
  };
  setTimeout(step, 1500); return q;
}
let skipToken = 0;
function buildQueue(startId, ids = viewIds()) {
  queueBase = ids.slice();
  queue = settings.shuffle ? smartShuffle(startId, ids) : ids.slice();
}

// Скип и выбор трека — всегда без перехода; плавно только сам конец трека
async function playId(id, fade = 0, quiet = false) {
  const t = getT(id); if (!t) return false;
  stopPreview();
  try { await engine.play(t, { fade }); return true; }
  catch (e) { if (quiet) { console.warn('skip', t.title, e?.message || e); return false; } engine.settle(); toast(t.source === 'preview' ? 'Превью не загрузилось, проверь интернет' : t.downloaded ? 'Не получилось открыть этот файл' : 'Трек ещё не скачан, а Telegram сейчас недоступен'); console.error(e); return false; }
}
const SKIP_MAX = 300; // без связи недоступные треки отсеиваются мгновенно, поэтому можно дойти до скачанного далеко по списку
async function playFromView(id) {
  waveMode = false; buildQueue(id); if (document.body.classList.contains('pmob')) $('#full').classList.add('open');
  return playOrNext(id);
}
async function playOrNext(id) {
  if (await playId(id)) return;
  // трек не открылся (не скачан, Telegram недоступен) — молча берём следующий, который можно включить
  const my = ++skipToken; let nx = neighbour(id, 1);
  for (let i = 0; nx && nx !== id && i < SKIP_MAX; i++) { if (await playId(nx, 0, true)) { toast('Этот трек сейчас недоступен — включил следующий'); return; } if (my !== skipToken) return; nx = neighbour(nx, 1); }
}
// Трек, который не открывается (не скачан, из другого канала), пропускаем и берём следующий
let aim = null; // куда уже нажали «Дальше», пока песня грузится: следующее нажатие считается оттуда
async function next() {
  const from = aim?.tok === skipToken && aim.was === curId ? aim.id : curId, my = ++skipToken, lost = [];
  let id = curId && neighbour(from, 1), first = id;
  aim = { id, tok: my, was: curId };
  for (let i = 0; id && i < SKIP_MAX; i++) {
    if (await playId(id, 0, true)) { if (lost.length && my === skipToken) toast(lost.length > 1 ? `Пропустил ${tracksWord(lost.length)}: сейчас не открываются` : `Пропустил «${lost[0]}»: сейчас не открывается`); return; } // очередь не пересобираем: она должна оставаться такой, какой её видишь
    if (my !== skipToken) return;
    lost.push(getT(id)?.title || '?');
    if (userQueue[0] === id) { userQueue.shift(); saveQueue(); }
    id = neighbour(id, 1);
    if (id === first || id === curId) break; // круг пройден: играющую песню заново не начинаем
    aim = { id, tok: my, was: curId };
  }
  if (my === skipToken && first) { engine.settle(); toast('Дальше нет треков, которые можно включить'); }
}
const saveQueue = () => db.put('kv', 'userQueue', userQueue);
function addToQueue(id, first = false) {
  const t = getT(id); if (!t) return;
  if (!engine.track) { waveMode = false; if (!queue.length) queue = queueBase = [id]; playId(id); return; }
  userQueue = userQueue.filter(x => x !== id);
  first ? userQueue.unshift(id) : userQueue.push(id);
  saveQueue(); engine.refreshNext(); paintNext(); paintQueue();
  toast(first ? 'Сыграет следующим' : `В очереди: ${t.title}`);
}
function queueUpcoming() {
  const i = Math.max(0, queue.indexOf(curId !== fromUser && queue.includes(curId) ? curId : queueAnchor));
  return queue.slice(i + 1, i + 101).filter(id => getT(id) && !userQueue.includes(id));
}
const queueRow = (id, kind, n) => {
  const t = getT(id);
  return `<li class="qrow" data-q="${esc(id)}" data-kind="${kind}">${coverHTML(t)}<span class="ttl"><span class="t">${esc(t.title)}</span><span class="a">${esc(t.artist || 'Неизвестный артист')}</span></span>
    ${kind === 'user' && n > 0 ? '<button class="ib" data-qa="up" title="Выше"><svg><use href="#i-up"/></svg></button>' : ''}
    ${kind !== 'now' ? '<span class="qdrag" data-qa="drag" title="Перетащи, чтобы поменять порядок">≡</span>' : ''}
    <button class="ib" data-qa="del" title="Убрать из очереди"><svg><use href="#i-x"/></svg></button></li>`;
};
function queueHTML() {
  const mine = userQueue.filter(getT), next = queueUpcoming();
  const secs = [...mine, ...next].reduce((a, id) => a + (getT(id)?.duration || 0), 0), h = Math.floor(secs / 3600), m = Math.round(secs % 3600 / 60);
  return `<h3>Очередь</h3><div class="qtools"><small>${tracksWord(mine.length + next.length)}${secs ? ` · ${h ? h + ' ч ' : ''}${m} мин` : ''}</small><button class="chip" data-qa="more">+10 похожих</button><button class="chip" data-qa="mix">Перемешать дальше</button></div>${engine.track ? `<div class="qhead">Сейчас играет</div><ul class="qlist">${queueRow(engine.track.id, 'now', 0).replace(/<button[\s\S]*<\/button>/, '')}</ul>` : ''}
    ${mine.length ? `<div class="qhead">В очереди<button class="chip" data-qa="clear">Очистить</button></div><ul class="qlist">${mine.map((id, n) => queueRow(id, 'user', n)).join('')}</ul>` : '<p class="qempty">Нажми плюс у трека и выбери «В очередь».</p>'}
    ${next.length ? `<div class="qhead">Дальше по списку</div><ul class="qlist">${next.map(id => queueRow(id, 'base', 0)).join('')}</ul>` : ''}`;
}
function paintQueue() {
  const box = $('.queuepop .qbody'); if (!box) return;
  const top = box.scrollTop;
  box.innerHTML = queueHTML(); hydrateIn(box); box.scrollTop = top;
}
function openQueue() {
  if ($('.queuepop')) { dismissLayer(); return; }
  const el = popup('<div class="qbody"></div>');
  el.classList.add('queuepop');
  paintQueue();
  // перетаскивание за «≡»: меняем порядок в своей очереди или в списке дальше
  el.addEventListener('pointerdown', e => {
    const h = e.target.closest('[data-qa=drag]'); if (!h) return;
    e.preventDefault();
    const row = h.closest('.qrow'), kind = row.dataset.kind, id = row.dataset.q;
    row.classList.add('dragging');
    const move = ev => {
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.qrow');
      if (!over || over === row || over.dataset.kind !== kind) return;
      const r = over.getBoundingClientRect();
      over.parentElement.insertBefore(row, ev.clientY < r.top + r.height / 2 ? over : over.nextSibling);
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      row.classList.remove('dragging');
      const order2 = [...row.parentElement.querySelectorAll('.qrow')].map(x => x.dataset.q);
      if (kind === 'user') userQueue = order2;
      else { const i = queue.indexOf(curId !== fromUser && queue.includes(curId) ? curId : queueAnchor); const shown = new Set(order2); queue = [...queue.slice(0, i + 1), ...order2, ...queue.slice(i + 1).filter(q => !shown.has(q))]; }
      saveQueue(); engine.refreshNext(); paintNext(); paintQueue();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-qa]')?.dataset.qa, row = e.target.closest('.qrow'), id = row?.dataset.q;
    if (a === 'drag') return;
    if (a === 'clear') { userQueue = []; }
    else if (a === 'more') { // 10 треков, которые подходят к тому, что играет сейчас и стоит в очереди
      const last = getT(userQueue[userQueue.length - 1]) || engine.track, used = new Set([curId, ...userQueue].map(String));
      const add = nextWave([...tracks.values()].filter(t => !used.has(String(t.id))), currentTaste(), { count: 10, after: last, history: [...recentIds(), ...userQueue] }).map(t => t.id);
      userQueue.push(...add); toast(add.length ? `Добавил ${tracksWord(add.length)}` : 'Нечего добавить');
    } else if (a === 'mix') { // оставшееся по списку — вперемешку, но с плавными переходами
      const i = queue.indexOf(curId !== fromUser && queue.includes(curId) ? curId : queueAnchor), rest = queue.slice(i + 1);
      if (rest.length > 1) { const sm = smartShuffle(queue[i], rest); queue = [...queue.slice(0, i + 1), ...sm.slice(1)]; toast('Перемешал'); }
    }
    else if (a === 'del') {
      if (row.dataset.kind === 'user') userQueue = userQueue.filter(x => x !== id);
      else { queue = queue.filter(x => x !== id); queueBase = queueBase.filter(x => x !== id); } // порядок до перемешивания остаётся
    } else if (a === 'up') {
      const i = userQueue.indexOf(id);
      if (i > 0) [userQueue[i - 1], userQueue[i]] = [userQueue[i], userQueue[i - 1]];
    } else if (row && row.dataset.kind !== 'now') { playId(id); return; }
    else return;
    saveQueue(); engine.refreshNext(); paintNext(); paintQueue();
  });
}
const backStack = [];
let goingBack = null; // какой трек включаем кнопкой «назад»: его возврат в историю не пишем
// Одно касание даёт один переход, откуда бы он ни пришёл. И если трек сам сменился, пока палец ещё вёл, второй раз не листаем.
let touchOf = { used: 0, cur: null };
document.addEventListener('pointerdown', e => { if (e.isPrimary) touchOf = { used: 0, cur: curId }; }, true);
function claim(go, grace = 1200) {
  const now = performance.now();
  if (touchOf.used && now - touchOf.used < 700) return null; touchOf.used = now;
  if (touchOf.cur !== curId || now - (engine.autoAt || -1e9) < grace) return null;
  return go;
}
function prev() {
  if (engine.position > 3) { engine.seek(0); return; }
  const id = backStack.pop() || (curId && neighbour(curId, -1));
  if (!id) { engine.seek(0); return; }
  goingBack = id; skipToken++;
  playId(id);
}
function needTrack() { toast('Сначала выбери трек — в библиотеке или в «Волне»'); }
const EMPTY_PLAYER = () => tracks.size
  ? `<div class="emptyplayer"><b>Пока тихо</b><small>Включи любой трек или свою волну</small><div class="ep-acts"><button class="btn primary" data-act="playAllNow"><svg><use href="#i-play"/></svg>Слушать всё</button><button class="btn" data-view="wave"><svg><use href="#i-wave"/></svg>Моя волна</button></div></div>`
  : `<div class="emptyplayer"><b>Добавь свою музыку</b><small>Mix играет треки, которые есть у тебя</small><div class="ep-acts"><button class="btn primary" data-act="files"><svg><use href="#i-plus"/></svg>${isTouch() ? 'Выбрать музыку' : 'Выбрать файлы'}</button><button class="btn" data-act="tg">Подключить Telegram</button></div>${isTouch() ? '' : '<small class="ep-drop">или перетащи mp3 прямо в окно</small>'}</div>`;
function toggle() {
  if (!engine.track && view === 'wave') { startWave(); return; }
  if (!engine.track) { const ids = viewIds(); if (ids.length) playFromView(ids[0]); else needTrack(); return; }
  engine.toggle();
}

engine.addEventListener('track', () => {
  const t = engine.track;
  closeListen();
  if (t) listening = { id: t.id, played: 0 };
  if (curId && goingBack !== t?.id && curId !== t?.id) { backStack.push(curId); if (backStack.length > 100) backStack.shift(); }
  goingBack = null;
  curId = t?.id || null;
  if (t) {
    const before = userQueue.length;
    userQueue = userQueue.filter(id => id !== t.id);
    if (userQueue.length !== before) { saveQueue(); fromUser = t.id; }
    else { fromUser = null; if (queue.includes(t.id)) queueAnchor = t.id; }
  }
  if (waveMode) refillWave();
  if (previewEl && t) stopPreview();
  paintQueue();
  markCurrent(); paintNow(); applyTone(t); paintOrb();
  if (t?.source === 'preview' && !t.tone && t.art) fetchArt(t.art).then(toneOf).then(v => { t.tone = v; if (engine.track === t) applyTone(t); }).catch(() => {});
  if (t && t.source !== 'preview') { lib.history.unshift({ id: t.id, at: Date.now() }); lib.history.length = Math.min(lib.history.length, 300); saveLib(); }
  mediaMeta(t);
  if (lyricsOn) loadLyrics();
});
engine.addEventListener('state', paintState);
engine.addEventListener('track', () => { if (engine.track && engine.track.source !== 'preview' && !lsGet('mixFirstPlay')) { lsSet('mixFirstPlay', '1'); count('/first-play'); } });
engine.addEventListener('track', () => { paintWaveBars(); peekLine = -1; peekWho = ''; if (navigator.onLine && (isClassic() || $('#full').classList.contains('open'))) setTimeout(() => loadLyrics().catch(() => {}), 1200); });
engine.addEventListener('state', () => { paintWaveBars(); skinCall('state'); });
// Страховка: если следующий трек не запустился сам (не скачался, не раскодировался), пробуем дальше по очереди
engine.addEventListener('ended', () => { const id = curId, my = skipToken; if (id && neighbour(id, 1)) setTimeout(() => { if (curId === id && skipToken === my) next(); }, 300); }); // человек уже листнул сам: второй раз не надо
// Mix в фоне или экран погашен — не рисуем живой фон: iOS тогда реже выгружает плеер
document.addEventListener('visibilitychange', () => document.body.classList.toggle('bghidden', document.hidden));
engine.addEventListener('state', () => { if (engine.paused && !document.hidden) setTimeout(soundHunt, 3000); });
engine.addEventListener('ended', paintState);

// ---------- что и сколько слушал: основа вкуса для Волны ----------
let listening = null, lastTick = Date.now();
setInterval(() => {
  const now = Date.now(), dt = Math.min(now - lastTick, 65000); // таймеры в фоне редкие, но не считаем сон устройства
  lastTick = now;
  if (listening && engine.track && !engine.paused) listening.played += dt / 1000;
}, 1000);
function closeListen() {
  const l = listening; listening = null;
  const t = l && getT(l.id);
  if (!t || l.played < 3) return;
  const d = t.duration || t.bounds?.d || 0;
  lib.listens.push({ id: t.id, artist: t.artist, title: t.title, at: Date.now(), played: Math.round(l.played), playedFraction: d ? Math.min(1, l.played / d) : 0 });
  if (lib.listens.length > 10000) lib.listens.splice(0, lib.listens.length - 10000);
  saveLib();
}

// ---------- Волна ----------
const fxKey = (artist, title) => (artist + '|' + title).toLowerCase();
function currentTaste() {
  const listens = [...lib.listens], likes = [...lib.likes], dismissals = [];
  for (const [k, v] of Object.entries(waveFx)) {
    if (k.startsWith('listens:') && Array.isArray(v)) listens.push(...v);
    else if (k.startsWith('d:')) dismissals.push(v);
    else if (k.startsWith('l:') || k.startsWith('w:')) likes.push(v); // хочет скачать — значит, нравится
  }
  return buildTaste({ listens, likes, dismissals, library: [...tracks.values()] });
}
const recentIds = () => lib.history.slice(0, 40).map(h => h.id).reverse();
// без сети играть можно только уже скачанное
function waveKnobs(list) {
  const mood = settings.waveMood || '', fresh = settings.waveFresh || '';
  if (!mood && !fresh) return list;
  const plays = {}; for (const l of lib.listens) plays[l.id] = (plays[l.id] || 0) + 1;
  const out = list.filter(t => (mood !== 'calm' || (t.bpm ? t.bpm < 108 : true)) && (mood !== 'energy' || (t.bpm ? t.bpm >= 112 : true))
    && (fresh !== 'known' || (plays[t.id] || 0) >= 2 || lib.likes.has(t.id)) && (fresh !== 'new' || !(plays[t.id] >= 2)));
  return out.length >= 10 ? out : list; // слишком строго — не ломаем волну
}
const waveLibrary = () => { const all = [...tracks.values()]; return waveKnobs(navigator.onLine ? all : all.filter(t => t.downloaded)); };
// Радио: начинаем с выбранного трека, дальше Волна подбирает похожие по звучанию, темпу и жанру
function startRadio(id) {
  const t = getT(id); if (!t) return;
  const picks = nextWave(waveLibrary().filter(x => x.id !== id), currentTaste(), { count: 40, history: recentIds(), after: t });
  waveMode = true;
  queue = queueBase = [id, ...picks.map(x => x.id)];
  injectPreviews();
  playId(id);
  toast(`Радио по треку «${t.title}»`);
}
// Полный рандом: любая из своих песен, порядок ничем не подбирается
async function playRandom() {
  const list = shuffled(order.filter(id => { const t = tracks.get(id); return t && !t.collab && !t.previewOnly && t.source !== 'preview' && (navigator.onLine || t.downloaded); }));
  if (!list.length) { toast(tracks.size ? 'Без интернета включить нечего: треки ещё не скачаны' : 'Сначала добавь музыку'); return; }
  if (list[0] === curId && list.length > 1) list.push(list.shift());
  waveMode = false; queue = list.slice(); queueBase = list.slice();
  if (document.body.classList.contains('pmob')) $('#full').classList.add('open');
  if (view === 'wave') renderWave();
  await playOrNext(list[0]);
}
function startWave() {
  const library = waveLibrary();
  if (!library.length) { toast(tracks.size ? 'Без интернета волне нечего играть: треки ещё не скачаны' : 'Сначала добавь музыку'); return; }
  const picks = nextWave(library, currentTaste(), { count: 40, history: recentIds(), after: engine.track });
  if (!picks.length) { toast('Волне нечего играть: все треки отмечены как «не моё»'); return; }
  waveMode = true;
  queue = queueBase = picks.map(t => t.id);
  injectPreviews();
  playId(queue[0]);
  if (view === 'wave') renderWave();
  if (settings.waveSimilar && !sug.items.length && navigator.onLine) loadSuggestions();
}
// Волна бесконечная: подливаем новые треки, пока очередь не кончилась
function refillWave() {
  const i = queue.indexOf(curId);
  if (i < 0 || queue.length - i > 4) return;
  const keep = queue.slice(Math.max(0, i - 5));
  const more = nextWave(waveLibrary(), currentTaste(), { count: 10, history: [...recentIds(), ...keep], after: getT(keep.at(-1)) }).map(t => t.id).filter(id => !keep.includes(id));
  queue = queueBase = [...keep, ...more];
  injectPreviews();
  engine.refreshNext();
}
// Похожие треки: 30-секундные превью между своими, примерно каждый третий трек
const waveUsed = new Set();
function injectPreviews() {
  if (!settings.waveSimilar || !navigator.onLine) return;
  const fresh = sug.items.filter(s => s.preview && !waveUsed.has(fxKey(s.artist, s.title)) && !waveFx['d:' + fxKey(s.artist, s.title)]);
  if (!fresh.length) return;
  const at = Math.max(0, queue.indexOf(curId));
  const out = queue.slice(0, at + 1);
  let own = 0;
  for (const id of queue.slice(at + 1)) {
    out.push(id);
    if (getT(id)?.source === 'preview') { own = 0; continue; }
    if (++own >= 2 && fresh.length) { out.push(previewTrack(fresh.shift()).id); own = 0; }
  }
  queue = queueBase = out;
}
function previewTrack(s) {
  const key = fxKey(s.artist, s.title), id = 'pv:' + key;
  waveUsed.add(key);
  if (!virtual.has(id)) virtual.set(id, { id, source: 'preview', title: s.title, artist: s.artist, album: s.album || '', art: s.art, previewUrl: s.preview, released: s.released || '', duration: 30, downloaded: true, because: s.because, seed: s.seed, addedAt: Date.now() });
  const v = virtual.get(id); if (!v.libId && tracks.has('f:' + id)) v.libId = 'f:' + id; // уже сохранён раньше
  return v;
}
// Превью понравилось: сохраняем его в библиотеку, чтобы можно было лайкать и класть в плейлисты
async function keepPreview(v) {
  if (v.libId && tracks.has(v.libId)) return tracks.get(v.libId);
  const full = [...tracks.values()].find(x => !x.previewOnly && sameTrack(v, x));
  if (full) { v.libId = full.id; return full; } // полный трек уже есть — превью не нужно
  addWish(v);
  const blob = await (await fetch(v.previewUrl)).blob();
  const id = 'f:' + v.id, t = { id, source: 'file', fileName: `${v.artist} - ${v.title}.m4a`, title: v.title, artist: v.artist, album: v.album, released: v.released, duration: v.bounds?.d || 30, size: blob.size, mime: blob.type, downloaded: true, addedAt: Date.now(), verified: true, previewOnly: true, artChecked: true, ident: { status: 'kept', v: IDENT_VER } };
  await db.put('blobs', id, blob);
  tracks.set(id, t);
  const art = await fetchArt(v.art).catch(() => null);
  if (art) { t.coverOriginal = true; await setCover(t, art); } else await saveTrack(t);
  v.libId = id;
  rebuildOrder(); render();
  return t;
}
// ---------- Хочу скачать: превью ждёт полную версию из канала ----------
const wishes = () => Object.entries(waveFx).filter(([k]) => k.startsWith('w:')).map(([key, w]) => ({ key, ...w })).sort((a, b) => b.at - a.at);
const wishLibId = w => 'f:pv:' + fxKey(w.artist, w.title);
function addWish(s) {
  const key = 'w:' + fxKey(s.artist, s.title);
  if (!waveFx[key]) waveFx[key] = { artist: s.artist, title: s.title, album: s.album || '', art: s.art || null, preview: s.previewUrl || s.preview || null, because: s.because || '', seed: s.seed, at: Date.now() };
  saveLib(); renderNav();
}
async function dropPreviewTrack(id) {
  if (!tracks.has(id)) return;
  await Promise.all([db.del('blobs', id), db.del('covers', id), db.del('tracks', id)]);
  tracks.delete(id);
  coverUrls.delete(id);
  rebuildOrder();
}
async function removeWish(w) {
  delete waveFx[w.key];
  const id = wishLibId(w);
  lib.likes.delete(id);
  for (const p of lib.playlists) p.ids = p.ids.filter(x => x !== id);
  await dropPreviewTrack(id);
  saveLib(); render();
}
// Полная версия появилась: она занимает место превью в лайках и плейлистах, а превью исчезает
async function fulfilWish(t) {
  if (!t || t.previewOnly || !t.title) return;
  const w = wishes().find(x => sameTrack(x, t));
  if (!w) return;
  const old = wishLibId(w);
  delete waveFx[w.key];
  if (lib.likes.delete(old)) lib.likes.add(t.id);
  for (const p of lib.playlists) p.ids = [...new Set(p.ids.map(x => x === old ? t.id : x))];
  queue = queue.map(x => x === old ? t.id : x); queueBase = queueBase.map(x => x === old ? t.id : x); userQueue = userQueue.map(x => x === old ? t.id : x);
  const v = virtual.get('pv:' + fxKey(w.artist, w.title));
  if (v) v.libId = t.id;
  await dropPreviewTrack(old);
  saveLib(); render();
  toast(`Полная версия на месте: ${t.title}`);
}
async function scanWishes() {
  for (const w of wishes()) { const t = [...tracks.values()].find(x => !x.previewOnly && sameTrack(w, x)); if (t) await fulfilWish(t); }
}
const botName = s => String(s || '').trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '').replace(/[^\w]/g, '');
// «Найти»: сразу открывает выбранного музыкального бота с названием трека в поле ввода
async function findInTelegram(s) {
  if (!settings.musicBot) { askMusicBot(() => findInTelegram(s)); return; }
  const text = `${s.artist ? s.artist + ' - ' : ''}${s.title}`;
  try { await navigator.clipboard.writeText(text); } catch {} // на всякий случай название ещё и в буфере обмена
  const q = encodeURIComponent(text);
  // на телефоне сразу в приложение Telegram; на компьютере — ссылка t.me в новой вкладке (откроет Telegram Desktop или веб-версию)
  if (matchMedia('(pointer: coarse)').matches) location.href = `tg://resolve?domain=${settings.musicBot}&text=${q}`;
  else window.open(`https://t.me/${settings.musicBot}?text=${q}`, '_blank', 'noopener');
  toast('Отправь название боту, потом перешли трек в свой канал');
}
function askMusicBot(then) {
  const d = modal(`<h2>Бот для поиска музыки</h2><p>Напиши имя бота в Telegram, через которого ты находишь треки. Mix будет открывать его с уже вставленным названием песни.</p>
    <form><input class="inp" name="b" placeholder="@имя_бота" autocomplete="off" value="${settings.musicBot ? '@' + esc(settings.musicBot) : ''}">
    <div class="acts"><button type="button" class="btn" data-x>Отмена</button><button class="btn primary">Сохранить</button></div></form>`);
  $('[data-x]', d).onclick = closeLayer;
  $('form', d).onsubmit = e => {
    e.preventDefault();
    settings.musicBot = botName(e.target.b.value).slice(0, 64); // пустое имя убирает кнопку «Найти»
    saveSettings(); closeLayer(); then?.();
  };
}
function renderWish() {
  const list = wishes(), empty = $('#empty');
  $('#viewTitle').firstChild.textContent = 'Хочу скачать';
  $('#viewSub').textContent = list.length ? tracksWord(list.length) : '';
  empty.hidden = !!list.length;
  if (!list.length) empty.innerHTML = '<h2>Пока пусто</h2><p>Нажми плюс у похожего трека в Волне. Он попадёт сюда, а когда полная версия появится в твоём канале, сама заменит превью.</p>';
  $('#rows').innerHTML = list.length ? (settings.musicBot ? `<li class="sechead"><small>«Найти» откроет @${esc(settings.musicBot)} с названием трека. Перешли трек в свой канал, и Mix сам заменит превью полной версией. <button class="chip" data-act="musicBot">Сменить бота</button></small></li>` : `<li class="sechead"><small>Добавь песню файлом или в свой канал, и Mix сам заменит превью полной версией.</small></li>`) + list.map(w => `<li class="sug" data-w="${esc(w.key)}"><span class="art-wrap">${w.art ? `<img src="${esc(w.art)}" alt="" loading="lazy">` : `<span class="cov" style="--ch:${hash(w.artist)}">${esc(w.artist[0] || '?')}</span>`}${w.preview ? '<button data-wish="play" title="Послушать 30 секунд"><svg><use href="#i-play"/></svg></button>' : ''}</span>
    <span class="ttl"><span class="t">${esc(w.title)}</span><span class="a">${esc(w.artist)}${w.album ? ' — ' + esc(w.album) : ''}</span></span>
    <span class="acts">${settings.musicBot ? '<button class="btn primary wishfind" data-wish="find">Найти</button>' : ''}<button class="ib" data-wish="del" title="Убрать из списка"><svg><use href="#i-x"/></svg></button></span></li>`).join('') : '';
}
// Меню «Добавить» у играющего трека: любимое, альбом или плейлист, моя музыка
const libIdOf = t => t.source === 'preview' ? (t.libId && tracks.has(t.libId) ? t.libId : null) : t.id;
function openAddMenu(btn, t = engine.track) {
  if (!t) return;
  closeLayer();
  const id = libIdOf(t), isPv = t.source === 'preview';
  const liked = id && lib.likes.has(id);
  layer.innerHTML = `<div class="menu addmenu">
    <button data-a="like"><svg><use href="#i-heart${liked ? '' : '-o'}"/></svg>${liked ? 'Убрать из любимого' : 'В любимое'}</button>
    ${t.id !== curId ? '<button data-a="qnext"><svg><use href="#i-next"/></svg>Играть следующим</button><button data-a="qadd"><svg><use href="#i-queue"/></svg>В очередь</button>' : ''}
    ${isPv && !id ? '<button data-a="keep"><svg><use href="#i-plus"/></svg>Во все песни (пока 30 секунд)</button>' : ''}
    ${settings.musicBot && (isPv || t.previewOnly) ? '<button data-a="find"><svg><use href="#i-tg"/></svg>Найти полный трек в Telegram</button>' : ''}
    <hr><div class="menuhead">Альбом или плейлист</div>
    ${lib.playlists.map(p => `<button data-p="${esc(p.id)}"><svg><use href="#i-${id && p.ids.includes(id) ? 'check' : 'list'}"/></svg>${esc(p.name)}</button>`).join('')}
    <button data-a="new"><svg><use href="#i-plus"/></svg>Новый альбом или плейлист</button></div>`;
  const m = layer.firstElementChild, r = btn.getBoundingClientRect(), h = m.getBoundingClientRect();
  m.style.left = Math.max(12, Math.min(r.left, innerWidth - h.width - 12)) + 'px';
  m.style.top = Math.max(12, r.top - h.height - 8 > 12 ? r.top - h.height - 8 : r.bottom + 8) + 'px';
  m.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a, pid = b.dataset.p;
    closeLayer();
    if (a === 'find') { findInTelegram(t); return; }
    if (a === 'qnext' || a === 'qadd') { addToQueue(t.id, a === 'qnext'); return; }
    try {
      if (a === 'keep') { await keepPreview(t); toast('Добавлено. Полная версия заменит превью, когда появится в канале'); return; }
      const real = id ? tracks.get(id) : await keepPreview(t);
      if (a === 'like') {
        if (t.source === 'preview') { const k = 'l:' + fxKey(t.artist, t.title); if (lib.likes.has(real.id)) delete waveFx[k]; else waveFx[k] = { artist: t.artist, title: t.title, at: Date.now(), seed: t.seed }; }
        const had = lib.likes.has(real.id);
        toggleLike(real.id);
        toast(had ? 'Убрано из любимого' : 'Добавлено в любимое');
      } else if (a === 'new') { const p = await newPlaylist(real.id); if (p) toast(`Добавлено в «${p.name}»`); }
      else if (pid) {
        const p = lib.playlists.find(x => x.id === pid);
        const has = p.ids.includes(real.id);
        p.ids = has ? p.ids.filter(x => x !== real.id) : [...p.ids, real.id];
        saveLib(); renderNav(); toast(has ? `Убрано из «${p.name}»` : `Добавлено в «${p.name}»`);
      }
    } catch (err) { console.warn(err); toast('Не получилось, проверь интернет'); }
  };
}

const sug = { items: [], loading: false, at: 0 };
let sugFetching = false;
const SUG_CACHE = { get: k => db.get('kv', k), put: (k, v) => db.put('kv', k, v) };
async function loadSuggestions() {
  if (sug.loading) return;
  sug.loading = true; sugFetching = true; renderIfWave();
  try {
    const items = await fetchSuggestions(currentTaste(), [...tracks.values()], {
      cache: SUG_CACHE, seen: waveSeen, onProgress: it => { sug.items = it; renderIfWave(); },
    });
    // база шире: похожие артисты из Deezer для трёх любимых
    const extra = [];
    for (const f of favArtists(3)) extra.push(...await deezerSimilarTracks(f.name).catch(() => []));
    const mine = [...tracks.values()], seen = new Set(items.map(x => normKey(x.artist + ' ' + x.title)));
    for (const x of extra) { const k = normKey(x.artist + ' ' + x.title); if (seen.has(k) || mine.some(t => sameTrack(x, t))) continue; seen.add(k); items.push(x); }
    for (let i = items.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; if (i >= 6) [items[i], items[j < 6 ? i : j]] = [items[j < 6 ? i : j], items[i]]; } // первые 6 лучших оставляем, остальное перемешиваем
    sug.items = items; sug.at = Date.now();
    if (waveMode) { injectPreviews(); engine.refreshNext(); paintNext(); }
    fillDayFresh();
  } finally { sug.loading = false; sugFetching = false; renderIfWave(); }
}
const renderIfWave = () => { if (view === 'wave') renderWave(); };
function sugRow(s, i) {
  const liked = waveFx['l:' + fxKey(s.artist, s.title)];
  const art = s.art ? `<img src="${esc(s.art)}" alt="" loading="lazy">` : `<span class="cov" style="--ch:${hash(s.artist)}">${esc(s.artist[0] || '?')}</span>`;
  return `<li class="sug" data-i="${i}"><span class="art-wrap">${art}${s.preview ? `<button data-sug="play" title="Послушать 30 секунд"><svg><use href="#i-play"/></svg></button>` : ''}</span>
    <span class="ttl"><span class="t">${esc(s.title)}</span><span class="a">${esc(s.artist)}${s.album ? ' — ' + esc(s.album) : ''}</span><span class="why">${esc(s.because || '')}</span></span>
    <span class="acts"><button class="ib" data-sug="add" title="Добавить во все песни или в плейлист"><svg><use href="#i-plus"/></svg></button><button class="ib${liked ? ' liked' : ''}" data-sug="like" title="Нравится: будет больше такого"><svg><use href="#i-heart${liked ? '' : '-o'}"/></svg></button>
    <button class="ib" data-sug="copy" title="Скопировать название, чтобы найти и скачать"><svg><use href="#i-copy"/></svg></button>
    <button class="ib" data-sug="no" title="Не моё"><svg><use href="#i-x"/></svg></button></span></li>`;
}
function renderWave() {
  $('#viewTitle').firstChild.textContent = 'Волна';
  $('#viewSub').textContent = '';
  $('#empty').hidden = true;
  const live = waveMode && engine.track;
  const noTaste = !tracks.size;
  $('#rows').innerHTML = `<li class="wavehero" style="list-style:none">
      <div class="wavetop"><button class="wavebtn" data-act="${live ? 'toggle' : 'waveStart'}" title="${live ? 'Пауза / играть' : 'Запустить мою волну'}"><span class="wavepic"></span><span class="wavego"><i><svg><use href="#i-${live && !engine.paused ? 'pause' : 'play'}"/></svg></i><b class="orblabel">${live ? (engine.paused ? 'Продолжить' : 'Пауза') : 'Слушать волну'}</b></span></button>
      <button class="rndtile" data-act="random" title="Любая из твоих песен, без алгоритмов"><span class="tileorb"></span><b>Рандом</b></button></div>
      <div><h2>Моя волна</h2><p>${noTaste ? 'Появится, когда в библиотеке будет музыка.' : 'Бесконечный поток: твои треки вперемешку с похожими. Пропуски и лайки меняют его на ходу.'}</p>
        <div class="waveknobs">${[['waveMood','calm','Спокойнее'],['waveMood','energy','Бодрее'],['waveFresh','known','Знакомое'],['waveFresh','new','Новое для меня']].map(([k,v,n]) => `<button class="chip${settings[k] === v ? ' on' : ''}" data-knob="${k}:${v}">${n}</button>`).join('')}</div>
        <label class="wavesim"><input type="checkbox" class="sw" id="waveSim"${settings.waveSimilar ? ' checked' : ''}>Добавлять похожие (бесплатно доступно только 30 секунд)</label></div></li>`
    + forYouHTML() + `<li class="sechead"><div><b>Новое для тебя</b><small>${sug.loading ? '<span class="spin"></span>Подбираю, первый раз это около 30 секунд' : 'Похоже на то, что ты слушаешь. Нравится трек — скопируй название, найди и кинь в канал'}</small></div>
      <button class="btn" data-act="waveMore"${sug.loading || noTaste ? ' disabled' : ''}>Другая подборка</button></li>`
    + (sug.items.length ? sug.items.map(sugRow).join('')
      : sug.loading ? '<li class="skel"></li>'.repeat(6)
      : !sug.loading ? `<li class="sechead"><small>${noTaste ? 'Подборка строится по твоей музыке. Добавь треки, и она появится.' : navigator.onLine ? 'Пока ничего не нашлось. Послушай ещё немного и обнови подборку.' : 'Для подборки нужен интернет.'}</small></li>` : '');
  fillTiles($('#rows'));
}
function forYouHTML() {
  const rec = [...new Set(lib.history.map(h => h.id))].filter(id => tracks.has(id)).slice(0, 12);
  const tile = id => { const t = tracks.get(id); return `<button class="tile" data-play="${esc(id)}">${coverHTML(t)}<b>${esc(t.title)}</b><small>${esc(t.artist || 'Неизвестный артист')}</small></button>`; };
  const pls = lib.playlists.map(p => { const ts = p.ids.map(id => tracks.get(id)).filter(x => x && (x.cover || x.art)).slice(0, 4), t = tracks.get(p.ids[0]); return `<button class="tile pltile" data-view="${esc(p.id)}">${plPic(p) ? plPic(p) : ts.length >= 4 ? `<span class="mosaic">${ts.map(x => coverHTML(x)).join('')}</span>` : t ? coverHTML(t) : '<span class="cov"></span>'}<b>${esc(p.name)}</b><small>${tracksWord(p.ids.length)}</small></button>`; }).join('');
  const shelves = smartShelves(tile), day = dayIds();
  if (!rec.length && !lib.playlists.length && !shelves && !day.length) return '';
  return `<li class="sechead foryou"><div><span class="secno">01</span><b>Для тебя</b></div></li>`
    + (day.length ? `<li class="contcard daycard" data-view="smart:day">${mosaicHTML(day)}<div><small>Обновляется каждое утро</small><b>Микс дня</b><span>Забытое любимое и немного нового</span></div><button class="dayplay" data-act="dayPlay" title="Слушать микс дня"><svg><use href="#i-play"/></svg></button></li>` : '')
    + (rec[0] ? `<li class="contcard" data-play="${esc(rec[0])}">${coverHTML(tracks.get(rec[0]))}<div><small>Продолжить</small><b>${esc(tracks.get(rec[0]).title)}</b><span>${esc(tracks.get(rec[0]).artist || '')}</span></div><svg><use href="#i-play"/></svg></li>` : '')
    + (rec.length > 1 ? `<li class="fyshelf"><small>Недавние</small><div class="shelf">${rec.slice(1).map(tile).join('')}</div></li>` : '')
    + (pls ? `<li class="fyshelf"><small>Плейлисты</small><div class="shelf">${pls}</div></li>` : '')
    + shelves;
}
// Умные полки: состав считается заново при каждом показе главной, «Ещё не слушал» перемешивается раз в сутки
let shelfCache = { at: 0, html: '' };
function smartShelves(tile) {
  if (Date.now() - shelfCache.at < 60000 && shelfCache.html) return shelfCache.html;
  const kinds = ['smart:thisday', 'smart:repeat', 'smart:new', 'smart:month', 'smart:forgot', 'smart:night', 'smart:often', 'smart:unheard', 'mood:energy', 'mood:calm'];
  const html = kinds.map(k => { const ids = smartIds(k).filter(id => tracks.has(id)); return ids.length >= 3
    ? `<li class="fyshelf"><small>${esc(smartName(k))}<button class="shelfall" data-view="${k}">Все ${ids.length}</button></small><div class="shelf">${ids.slice(0, 12).map(tile).join('')}</div></li>` : ''; }).join('');
  shelfCache = { at: Date.now(), html }; return html;
}
function paintOrb() {
  const o = $('.wavebtn'); if (!o) return;
  const live = !!(waveMode && engine.track);
  o.dataset.act = live ? 'toggle' : 'waveStart';
  o.querySelector('use').setAttribute('href', live && !engine.paused ? '#i-pause' : '#i-play');
  const lb = o.querySelector('.orblabel'); if (lb) lb.textContent = live ? (engine.paused ? 'Продолжить' : 'Пауза') : 'Слушать волну';
}
function stopPreview() {
  if (!previewEl) return;
  previewEl.pause(); previewEl = null;
  mediaMeta(engine.track); // превью перехватывает экран блокировки — возвращаем текущий трек
}
function openListen() {
  let ac = null;
  const d = modal(`<h2>Что сейчас играет?</h2><div id="lsBody"></div>
    <details class="tokenbox"><summary>Свой ключ AudD (необязательно)</summary>
    <p>Без ключа распознавание работает несколько раз в день. Бесплатный ключ на <a href="https://dashboard.audd.io/" target="_blank" rel="noopener">dashboard.audd.io</a> даёт 300 распознаваний один раз.</p>
    <input class="inp" id="ldToken" autocomplete="off" placeholder="API-токен" value="${esc(settings.auddToken)}"></details>
    <div class="acts"><button class="btn" data-x>Закрыть</button></div>`);
  const body = $('#lsBody', d);
  const idle = (msg = '') => {
    body.innerHTML = `<button class="mic" id="lsGo" title="Слушать 12 секунд"><svg><use href="#i-mic"/></svg></button><p style="text-align:center">${esc(msg) || 'Поднеси телефон к музыке и нажми. Слушаю 12 секунд, плеер на это время встанет на паузу.'}</p>`;
    $('#lsGo', d).onclick = go;
  };
  const go = async () => {
    const { listen } = await import('./listen.js');
    const resume = engine.track && !engine.paused;
    if (resume) await engine.pause();
    ac = new AbortController();
    body.innerHTML = `<div class="mic on"><svg><use href="#i-mic"/></svg></div><p style="text-align:center" id="lsMsg">Слушаю…</p>`;
    try {
      const r = await listen({ token: settings.auddToken, signal: ac.signal, onState: s => { const m = $('#lsMsg', d); if (m && s === 'recognizing') m.textContent = 'Распознаю…'; } });
      if (!d.isConnected) return;
      if (!r) { idle('Не узнал. Попробуй ближе к источнику звука, на более громком месте.'); return; }
      body.innerHTML = `<div class="heard">${r.art ? `<img src="${esc(r.art)}" alt="">` : `<span class="cov" style="--ch:${hash(r.title)};width:88px;height:88px">${esc(r.title[0])}</span>`}
        <div><b>${esc(r.title)}</b><span>${esc(r.artist)}${r.album ? ' — ' + esc(r.album) : ''}</span></div></div>
        <div class="acts" style="justify-content:flex-start;margin:0"><button class="btn primary" id="lsCopy">Скопировать название</button><button class="btn" id="lsAgain">Ещё раз</button></div>`;
      $('#lsCopy', d).onclick = () => copyName(r);
      $('#lsAgain', d).onclick = go;
    } catch (e) {
      if (d.isConnected && e.code !== 'aborted') idle(e.message || 'Не получилось распознать');
    } finally {
      ac = null;
      if (resume) engine.resume();
    }
  };
  $('#ldToken', d).onchange = e => { settings.auddToken = e.target.value.trim(); saveSettings(); };
  $('[data-x]', d).onclick = () => { ac?.abort(); closeLayer(); };
  new MutationObserver((_, o) => { if (!d.isConnected) { ac?.abort(); o.disconnect(); } }).observe(layer, { childList: true });
  idle();
}
async function copyName(s) {
  const text = `${s.artist} - ${s.title}`;
  try { await navigator.clipboard.writeText(text); toast('Скопировано: ' + text); }
  catch { toast(text); }
}

// ---------- синхронизация между устройствами (через «Избранное» в Telegram) ----------
const waveForSync = () => ({ ...waveFx, ['listens:' + deviceId]: lib.listens.slice(-3000).map(({ id, at, played, artist }) => ({ id, at, played, artist })) });
let libReady = false; // пока библиотека не прочитана с диска, синхронизации нечего отдавать — иначе пустота выглядит как удаление
function getLocal() {
  if (!libReady) return {};
  return { history: lib.history, tracks: Object.fromEntries(tracks), settings, wave: waveForSync() };
}
function applyMerged(p, ch) {
  ch = { ...ch, likes: false, playlists: false };
  if (ch.likes) lib.likes = new Set(p.likes);
  if (ch.playlists) { lib.playlists = p.playlists; if (view.startsWith('pl') && !lib.playlists.some(x => x.id === view)) view = 'all'; }
  if (ch.history) lib.history = p.history;
  if (ch.wave) {
    waveFx = { ...p.wave }; delete waveFx['listens:' + deviceId];
    // другое устройство уже нашло полную версию или убрало трек из списка
    for (const t of [...tracks.values()]) if (t.previewOnly && !waveFx['w:' + fxKey(t.artist, t.title)]) dropPreviewTrack(t.id);
    setTimeout(scanWishes, 0);
  }
  if (ch.settings) {
    Object.assign(settings, p.settings);
    engine.setCrossfade(settings.cf); engine.setTrim(settings.trim); engine.setEq(settings.eq);
  }
  for (const id of ch.tracks || []) {
    const t = tracks.get(id), m = p.tracks[id];
    if (!t || !m || !m.conf) continue;
    if (t.fixedBy === 'manual' && m.fixedBy !== 'manual') continue;
    takeMeta(t, m);
    saveTrack(t);
    if (id === curId) { paintNow(); mediaMeta(t); }
  }
  if (ch.tracks?.length) coverHunt();
  render(); paintLike();
  // sync.js запишет свою копию только после этого: иначе при закрытии страницы старые данные выглядели бы как удаление
  return Promise.all([writeLib(), saveSettings()]);
}
// Название и альбом, подтверждённые на другом устройстве
function takeMeta(t, m) {
  if (t.title && !sameName(m, t)) { clearAlbum(t); t.coverOriginal = false; t.artChecked = false; } // там выяснили, что это другая песня
  const album = m.album ?? t.album ?? '';
  if (albumKeyOf(album) !== albumKeyOf(t.album)) {
    const known = t.albumV;
    clearAlbum(t);
    if (m.fixedBy === 'manual') t.albumBy = 'sync'; // альбом мог вписать человек: сами его не переправляем
    else t[known ? 'albumHint' : 'albumNear'] = album; // у нас вышло иначе — присланный проверим первым, чтобы устройства не спорили; ещё не искали — он запасной
  }
  Object.assign(t, { conf: true, title: m.title, artist: m.artist, album, verified: m.verified }, m.verified ? { ident: { status: 'done' } } : {}, m.fixedBy === 'manual' ? { fixedBy: 'manual', ident: { status: 'kept' } } : {});
  delete t.renew;
}
let cloudStatus = null;
async function initCloud() {
  if (cloud || !tgCfg?.session) return;
  while (!libReady) await new Promise(r => setTimeout(r, 300));
  const [{ createSync }, tg] = await Promise.all([import('./sync.js'), tgLib()]);
  cloud ??= createSync({ tg, getLocal, applyMerged, debounceMs: 30000, maxWaitMs: 180000, store: { get: () => db.get('kv', 'sync'), set: v => db.put('kv', 'sync', v) }, onStatus: s => { if (s.state === 'idle') s.at = Date.now(); else if (cloudStatus?.at) s.at = cloudStatus.at; cloudStatus = s; updateUsage(); } });
  cloud.push();
}

// ---------- аудио: из памяти устройства или из Telegram ----------
const downloads = new Map();
async function loadAudio(t) {
  if (t.source === 'preview') { const r = await fetch(t.previewUrl, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('preview ' + r.status); return r.blob(); }
  const b = await db.get('blobs', t.id);
  if (b) return b;
  if (t.source === 'tg') return downloadJob(t).blob; // играем сразу, не дожидаясь обложки и записи тегов
  throw new Error('нет файла');
}

// ---------- отрисовка плеера ----------
let bdUrl = '', bdFlip = 0;
// смена трека: старые шары разлетаются в стороны и гаснут, новые (уже нового цвета) вырастают в случайных местах
let orbT = 0;
function orbSwap(apply) {
  const os = $$('.orbs span'), rnd = m => ((Math.random() * 2 - 1) * m).toFixed(1);
  if (!os.length || matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(); return; }
  clearTimeout(orbT); apply(); // цвет — сразу, шары догоняют
  const dirs = os.map(() => Math.random() * Math.PI * 2);
  os.forEach((o, i) => { o.style.transition = 'translate .7s cubic-bezier(.5,0,.8,.4), opacity .6s'; o.style.translate = `${(Math.cos(dirs[i]) * 70).toFixed(1)}vmax ${(Math.sin(dirs[i]) * 70).toFixed(1)}vmax`; o.style.opacity = 0; });
  orbT = setTimeout(() => {
    os.forEach(o => { o.style.transition = 'none'; o.style.translate = `${rnd(30)}vmax ${rnd(25)}vmax`; o.style.scale = '.3'; });
    void os[0].offsetWidth;
    os.forEach((o, i) => { o.style.transition = `translate 2s cubic-bezier(.2,.8,.2,1) ${i * 90}ms, scale 1.6s cubic-bezier(.2,.8,.2,1) ${i * 90}ms, opacity 1.2s ${i * 90}ms`; o.style.translate = `${rnd(16)}vmax ${rnd(12)}vmax`; o.style.scale = ''; o.style.opacity = ''; });
  }, 650);
}
// Размытая обложка для фона без CSS-blur: Firefox при нехватке видеопамяти молча выключает фильтр, и фон становится резким.
// Ужимаем обложку до 24×24 — при растягивании она сама получается мягким цветным пятном.
const tinyCache = new Map();
function tinyBlur(url) {
  if (tinyCache.has(url)) return tinyCache.get(url);
  const p = new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d'); g.filter = 'blur(2px)'; g.drawImage(im, -2, -2, 28, 28); res(c.toDataURL()); } catch { res(url); } }; im.onerror = () => res(url); im.src = url; });
  tinyCache.set(url, p); return p;
}
async function paintBackdrop(t) {
  const url = !t ? '' : t.cover ? await coverUrl(t.id).catch(() => '') : (t.art || '');
  const stale = () => engine.track?.id !== t?.id; // пока картинка грузилась, включили другую песню
  if (url === bdUrl || stale()) return;
  // цвета шаров
  if (t) {
    let pal = palCache.get(url);
    if (!pal && url) { pal = await fetch(url).then(r => r.blob()).then(paletteOf).catch(() => []); palCache.set(url, pal); }
    if (engine.track?.id === t.id) orbSwap(() => setPalette(pal || [], toneFor(t)));
  }
  if (stale()) return; bdUrl = url; bdFlip ^= 1;
  // при смене трека шары плавно разъезжаются на новые места
  const rnd = m => ((Math.random() * 2 - 1) * m).toFixed(1);
  for (const box of $$('#backdrop, #fullbg')) {
    const [x, y] = box.children, on = bdFlip ? y : x, off = bdFlip ? x : y;
    if (url) { const u = url; tinyBlur(u).then(d => { if (bdUrl !== u) return; on.style.background = `center / cover no-repeat url("${d}")`; on.classList.toggle('raw', d === u); }); }
    on.classList.toggle('on', !!url); off.classList.remove('on');
  }
}
async function paintNow() {
  const t = engine.track;
  paintBackdrop(t);
  $('#npTitle').textContent = t ? t.title : 'Ничего не играет'; document.body.classList.toggle('noplay', !t);
  $('#npArtist').textContent = t ? (t.artist || 'Неизвестный артист') + (t.source === 'preview' ? ', превью 30 секунд' : '') : 'Выбери трек';
  $('#npLike').hidden = !t; $('#npAdd').hidden = !t;
  paintLike();
  $('#openFull').innerHTML = t ? coverHTML(t) : '';
  hydrateIn($('#openFull'), true);
  // на компьютере без трека — подсказка вместо названия (пустая карточка там не помещается)
  $('#fTitle').textContent = t?.title || (document.body.classList.contains('pmode') ? (tracks.size ? 'Выбери трек в библиотеке справа' : 'Добавь свою музыку справа') : '');
  // имя артиста ведёт на его страницу
  { const p = t && creditIndex().get(t.id)?.[0], fa = $('#fArtist'); if (p) fa.dataset.view = 'artist:' + p.key; else if (t?.artist) fa.dataset.view = 'webartist:' + encodeURIComponent(t.artist); else delete fa.dataset.view; const na = $('#npArtist'); if (fa.dataset.view) na.dataset.view = fa.dataset.view; else delete na.dataset.view; }
  $('#fArtist').textContent = t ? (t.artist || '') + (t.source === 'preview' ? (t.because ? '. ' + t.because : '') + '. Превью 30 секунд' : '') : '';
  paintMixLabel();
  document.title = t ? `${t.title} — ${t.artist || 'Mix'}` : 'Mix';
  { const f = $('#fTitle'), n = f.textContent.length; f.dataset.len = n > 24 ? 's' : n > 13 ? 'm' : 'l'; }
  { const k = part('cover'); if (k) { k.innerHTML = t ? coverHTML(t) : ''; hydrateIn(k, true); } }
  skinCall('track', t);
  paintStack();
  paintNext();
}
function paintLike() {
  const t = engine.track, id = t && libIdOf(t), on = id && lib.likes.has(id);
  for (const b of $$('#npLike, #fLike')) {
    b.classList.toggle('on', !!on);
    b.innerHTML = `<svg><use href="#i-heart${on ? '' : '-o'}"/></svg>`;
  }
}
function paintState() {
  const playing = !!engine.track && !engine.paused;
  document.body.classList.toggle('playing', playing);
  paintOrb();
  for (const b of $$('.pp[data-act=toggle]')) b.innerHTML = `<svg><use href="#i-${playing ? 'pause' : 'play'}"/></svg>`;
  if (skin()) { part('icon')?.setAttribute('href', `#i-${playing ? 'pause' : 'play'}`); const s = part('state'); if (s) s.textContent = playing ? 'Пауза' : 'Играть'; }
  for (const b of $$('[data-act=shuffle]')) b.classList.toggle('on', settings.shuffle);
  for (const b of $$('[data-act=repeat]')) b.classList.toggle('on', settings.repeat);
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
  paintNext();
}
const paintMixLabel = () => { $('#fMix').textContent = settings.cf ? `${skin() ? 'Сведение' : 'Микс'} ${settings.cf} с` : 'Без перехода'; };
function paintMixChip() {
  const text = settings.cf ? `Микс ${settings.cf} с` : 'Без перехода';
  if (text === lastChip) return;
  lastChip = text;
  $('#mixChip').textContent = text;
  $('#full').classList.toggle('nocf', !settings.cf);
  paintMixLabel();
}

let stackKey = null;
function paintStack() {
  const cur = engine.track, key = cur?.id || (tracks.size ? '-' : ''); // пустой экран разный: музыки ещё нет или трек не выбран
  if (key === stackKey) return;
  stackKey = key;
  const st = $('#stack'), fx = settings.coverFx || 'blur', old = [...st.children].filter(e => !e.classList.contains('bigheart'));
  const prev = old[old.length - 1];
  // первая обложка, плеер закрыт или «меньше движения» — без перехода
  if (!prev || !cur || !$('#full').classList.contains('open') || matchMedia('(prefers-reduced-motion: reduce)').matches) { st.innerHTML = cur ? coverHTML(cur) : EMPTY_PLAYER(); hydrateIn(st, true); return; }
  for (const e of old.slice(0, -1)) e.remove();
  st.insertAdjacentHTML('beforeend', coverHTML(cur)); hydrateIn(st, true);
  const nu = st.lastElementChild;
  // пиксели: старую обложку режем на плитки, они разлетаются с задержкой, под ними уже новая
  if (fx === 'pixels') {
    const src = prev.tagName === 'IMG' ? prev.currentSrc || prev.src : '', N = 9, box = document.createElement('div'); box.className = 'cxtiles';
    if (src) for (let i = 0; i < N * N; i++) { const t = document.createElement('i'), x = i % N, y = i / N | 0, d = Math.hypot(x - 4, y - 4) * 45 + Math.random() * 140;
      t.style.cssText = `left:${x * 100 / N}%;top:${y * 100 / N}%;width:${100 / N + .3}%;height:${100 / N + .3}%;background-image:url("${src}");background-size:${N * 100}%;background-position:${x * 100 / (N - 1)}% ${y * 100 / (N - 1)}%;animation-delay:${d}ms`; box.append(t); }
    prev.replaceWith(box); nu.classList.add('cx-in-pixels'); setTimeout(() => box.remove(), 1300); return;
  }
  // переворот: вся 3D-обложка оборачивается вокруг оси как монета, на ребре меняется картинка
  if (fx === 'flip') { nu.style.opacity = 0; st.classList.remove('cx-coin'); void st.offsetWidth; st.classList.add('cx-coin');
    setTimeout(() => { prev.remove(); nu.style.opacity = ''; }, 450); setTimeout(() => st.classList.remove('cx-coin'), 950); return; }
  prev.classList.add('cx-out-' + fx); nu.classList.add('cx-in-' + fx);
  if (fx === 'wave') {
    const r = document.createElement('span'); r.className = 'cxring'; st.append(r); setTimeout(() => r.remove(), 1000);
    // кольцо — средний яркий цвет НОВОЙ обложки (сразу из картинки, не дожидаясь смены палитры)
    const tint = () => { try { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(nu, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; let best = [0, 0, 0], bs = -1;
      for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]), sc = (mx - mn) * 2 + mx; if (sc > bs) { bs = sc; best = [d[i], d[i + 1], d[i + 2]]; } }
      r.style.setProperty('--rc', `rgb(${best})`); } catch {} };
    if (nu.tagName === 'IMG') nu.complete && nu.naturalWidth ? tint() : nu.addEventListener('load', tint, { once: true });
  }
  setTimeout(() => { prev.remove(); nu.classList.remove('cx-in-' + fx); }, 1000);
}
// следующая песня внутри темы: обложка, название и её начало в конце волны, как при сведении
let nextKey = null;
function paintSkinNext(n) {
  if (!skin()) return;
  const key = n ? [n.id, n.title, n.artist, !!n.cover, n.art, n.peaks?.length].join('|') : '';
  if (key === nextKey) return; nextKey = key; lastIn = '';
  $('#full').classList.toggle('nonext', !n);
  const put = (k, v) => { const e = part(k); if (e) e.textContent = v; };
  put('ntitle', n?.title || ''); put('nartist', n?.artist || ''); put('nin', '');
  const box = part('ncover'); if (box) { box.innerHTML = n ? coverHTML(n) : ''; hydrateIn(box, true); }
  const tail = part('tail'); if (tail) tail.innerHTML = n ? [...(n.peaks || '57463857647583647562847365').slice(0, 26)].map(c => `<i style="height:${8 + c * 10.2}%"></i>`).join('') : '';
  if (!n) return;
  setNextTone(null, toneFor(n));
  (async () => { const u = n.cover ? await coverUrl(n.id).catch(() => '') : (n.art || ''); if (!u) return;
    if (!palCache.has(u)) palCache.set(u, await fetch(u).then(r => r.blob()).then(paletteOf).catch(() => []));
    if (nextKey === key) setNextTone(palCache.get(u), toneFor(n)); })();
}
function paintNext() {
  const n = engine.nextTrack || (curId && getT(neighbour(curId, 1)));
  if (n) (async () => { const u = n.cover ? await coverUrl(n.id).catch(() => '') : (n.art || ''); if (u && !palCache.has(u)) palCache.set(u, await fetch(u).then(r => r.blob()).then(paletteOf).catch(() => [])); tinyBlur(u); })();
  paintSkinNext(n && n.id !== curId ? n : null);
  const el = $('#fNext');
  if (!n || n.id === curId) { el.innerHTML = ''; return; }
  el.innerHTML = `${coverHTML(n)}<span>Дальше<b>${esc(n.title)}${n.artist ? ' — ' + esc(n.artist) : ''}</b></span>`; el.title = 'Включить следующий';
  hydrateIn(el, true);
}

// Прогресс обновляем четыре раза в секунду и только то, что изменилось
// отпустили перемотку: держим новое место, пока звук туда не перейдёт, иначе часы и игла на миг прыгают назад
function seekFrom(p) {
  if (p == null) { dragging = null; paintProgress(); return; }
  const d = dragging = { pos: p }, end = () => { if (dragging === d) { dragging = null; paintProgress(); } };
  paintProgress(); Promise.resolve(engine.seek(p)).then(end, end); setTimeout(end, 1500);
}
let dragging = null, lastPos = '', lastDur = '', lastPct = -1, lastChip = '';
const posEls = $$('[data-pos]'), durEls = $$('[data-dur]'), fullDur = [...durEls].filter(el => el.closest('.full'));
let lastLeft = '', lastIn = '';
const seekEls = $$('[data-seek]').map(tr => [tr.querySelector('.fill'), tr.querySelector('.knob')]);
// волна как у голосовых в Telegram: только в большом плеере, один слой,
// столбики перекрашиваются по одному (не каждый кадр) — бережём слабые телефоны
const nowEl = document.createElement('div'); nowEl.className = 'nowln'; nowEl.innerHTML = '<p></p><div class="nwave"><svg preserveAspectRatio="none" aria-hidden="true"><path/></svg><svg class="nwon" preserveAspectRatio="none" aria-hidden="true"><path/></svg></div>';
const waveEl = (() => { const tr = $('.full [data-seek]'); if (!tr) return null; const w = document.createElement('div'); w.className = 'wbars'; tr.prepend(w); return w; })();
let waveFor = null, waveOn = 0;
function paintWaveBars() {
  if (nowEl.parentElement) paintNowWave();
  if (!waveEl) return;
  const p = engine.track?.peaks || '';
  if (p === waveFor) return; waveFor = p; waveOn = 0;
  waveEl.innerHTML = [...p].map(c => `<i style="height:${8 + c * 10.2}%"></i>`).join('');
  waveEl.parentElement.classList.toggle('wv', !!p);
}
function paintWaveOn(pct) {
  if (!waveEl || !waveFor) return;
  const bars = waveEl.children, k = Math.round(pct / 100 * bars.length);
  if (k === waveOn) return;
  for (let i = Math.min(k, waveOn); i < Math.max(k, waveOn); i++) bars[i]?.classList.toggle('on', i < k);
  waveOn = k;
}
function paintProgress() {
  const pos = dragging ? dragging.pos : engine.position, dur = engine.duration;
  const a = fmt(pos), b = fmt(dur), pct = dur ? Math.round(pos / dur * 1000) / 10 : 0;
  if (a !== lastPos) { lastPos = a; for (const el of posEls) el.textContent = a; }
  if (b !== lastDur) { lastDur = b; for (const el of durEls) if (!el.closest('.full')) el.textContent = b; }
  { const r = dur ? '−' + fmt(Math.max(0, dur - pos)) : fmt(0); if (r !== lastLeft) { lastLeft = r; for (const el of fullDur) el.textContent = r; } }
  if (!dragging) skinCall('tick', pos, dur);
  if (skin()) { const left = dur - pos - (settings.cf || 0), e = part('nin'), s = e && dur && left > 0 && nextKey ? (settings.lang === 'en' ? 'in ' : 'через ') + fmt(left) : ''; if (s !== lastIn) { lastIn = s; e.textContent = s; } }
  if (pct !== lastPct) {
    lastPct = pct;
    for (const [fill, knob] of seekEls) { fill.style.transform = `scaleX(${pct / 100})`; knob.style.left = pct + '%'; }
    paintWaveOn(pct); if (nowEl.parentElement) nowEl.style.setProperty('--p', pct + '%');
  }
  return pos;
}
function frame() {
  if (document.hidden) return;
  const pos = paintProgress();
  paintMixChip();
  tickLyrics(pos);
}

// перемотка перетаскиванием
for (const tr of [...$$('[data-seek]'), nowEl.lastChild]) {
  const at = e => { const r = tr.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * engine.duration; };
  tr.addEventListener('pointerdown', e => { if (!engine.track) return; tr.setPointerCapture(e.pointerId); tr.classList.add('drag'); dragging = { pos: at(e) }; });
  tr.addEventListener('pointermove', e => { if (dragging) { dragging.pos = at(e); paintProgress(); } });
  tr.addEventListener('pointerup', () => { if (!dragging) return; tr.classList.remove('drag'); seekFrom(dragging.pos); });
  tr.addEventListener('pointercancel', () => { tr.classList.remove('drag'); dragging = null; });
}
for (const n of ['pointerdown', 'touchstart', 'click']) nowEl.lastChild.addEventListener(n, e => e.stopPropagation(), { passive: true }); // волна в строке перематывает, а не включает песню заново

// ---------- всплывающие панели ----------
const layer = $('#layer');
function closeLayer() { layer.innerHTML = ''; }
function dismissLayer() {
  const el = layer.firstElementChild; if (!el) return;
  el.classList.add('closing');
  setTimeout(() => { if (layer.firstElementChild === el) closeLayer(); }, 170);
}
function popup(html, anchorRight = true) {
  closeLayer();
  layer.innerHTML = `<div class="pop">${html}</div>`; // закрывается тапом мимо окна, свайпом или Esc
  return layer.firstElementChild;
}
document.addEventListener('pointerdown', e => {
  if (e.target === layer) { dismissLayer(); return; }
  if (layer.firstElementChild && !layer.contains(e.target) && !e.target.closest('#queueBtn, #fQueue, #mixChip, #eqBtn, #fMix, #fEq, #npAdd, #fAdd, [data-add], [data-sug=add], [data-more], .modal')) closeLayer();
});

function mixCurvePath(cf) {
  const W = 320, H = 50, w = Math.max(8, cf / 12 * 200), x0 = (W - w) / 2;
  const pts = (f) => Array.from({ length: 33 }, (_, i) => { const x = i / 32; return `${(x0 + x * w).toFixed(1)},${(H - 4 - f(x) * (H - 10)).toFixed(1)}`; }).join(' L');
  const out = `M0,6 L${x0},6 L${pts(x => Math.cos(x * Math.PI / 2))} L${W},${H - 4}`;
  const inn = `M0,${H - 4} L${x0},${H - 4} L${pts(x => Math.sin(x * Math.PI / 2))} L${W},6`;
  return { out, inn };
}
const SPEEDS = [.85, 1, 1.15, 1.3]; // скорость меняют только здесь
function openMix() {
  const el = popup(`<h3>Переход между треками</h3>
    <svg class="mixviz" viewBox="0 0 320 50" preserveAspectRatio="none"><path id="cOut" stroke="var(--accent)"/><path id="cIn" stroke="var(--amber)"/></svg>
    <div class="field"><span>Длина перехода</span><input type="range" id="cf" min="0" max="12" step="1"><output id="cfOut"></output></div>
    <label class="check"><input type="checkbox" class="sw" id="trim"><span>Умный микс<small>Срезать тишину в начале и конце треков, чтобы на стыке не было паузы</small></span></label>
    <label class="check"><input type="checkbox" class="sw" id="norm"><span>Ровная громкость<small>Громкие треки чуть тише, тихие — громче, чтобы не крутить звук от песни к песне</small></span></label>
    <div class="field"><span>Скорость</span></div>
    <div class="presets speeds">${['Slowed', 'Обычная', 'Speed up', 'Быстрее'].map((n, i) => [SPEEDS[i], n]).map(([r, n]) => `<button class="chip${(settings.speed || 1) === r ? ' on' : ''}" data-act="speed:${r}">${n}</button>`).join('')}</div>`);
  const sync = () => {
    $('#cf', el).value = settings.cf; $('#cf', el).style.setProperty('--p', settings.cf / 12 * 100 + '%');
    $('#cfOut', el).textContent = settings.cf ? settings.cf + ' с' : 'выкл';
    const c = mixCurvePath(settings.cf); $('#cOut', el).setAttribute('d', c.out); $('#cIn', el).setAttribute('d', c.inn);
  };
  sync();
  $('#trim', el).checked = settings.trim; $('#norm', el).checked = settings.norm;
  $('#norm', el).onchange = e => { settings.norm = e.target.checked; engine.setNorm(settings.norm); saveSettings(); };
  $('#cf', el).oninput = e => { settings.cf = +e.target.value; sync(); saveSettings(); engine.setCrossfade(settings.cf); };
  $('#trim', el).onchange = e => { settings.trim = e.target.checked; engine.setTrim(settings.trim); saveSettings(); engine.refreshNext(); };
}

function openEq() {
  engine.init();
  const el = popup(`<h3 class="eqhead">Эквалайзер<button class="chip" data-preset="Ровно" data-reset>Сбросить</button></h3>
    <svg class="eqgraph" id="eqg" viewBox="0 0 320 110" preserveAspectRatio="none"></svg>
    <div class="eqsl">${EQ_BANDS.map((f, i) => `<label><input type="range" min="-12" max="12" step="1" data-band="${i}">${f >= 1000 ? f / 1000 + 'к' : f}</label>`).join('')}</div>
    <div class="presets">${Object.keys(EQ_PRESETS).filter(n => n !== 'Ровно').map(n => `<button class="chip" data-preset="${n}">${n}</button>`).join('')}</div>`);
  const freqs = Float32Array.from({ length: 120 }, (_, i) => 20 * Math.pow(1000, i / 119));
  const draw = () => {
    const r = engine.eqResponse(freqs);
    const y = db => 55 - db / 14 * 50;
    const d = Array.from(r, (v, i) => `${i ? 'L' : 'M'}${(i / 119 * 320).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    $('#eqg', el).innerHTML = `<line x1="0" x2="320" y1="55" y2="55" stroke="rgb(255 255 255 / .12)"/>
      <path d="${d} L320,110 L0,110 Z" fill="hsl(var(--h) var(--s) 70% / .18)"/><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>`;
    for (const s of $$('[data-band]', el)) { s.value = settings.eq[s.dataset.band]; s.style.setProperty('--p', (+s.value + 12) / 24 * 100 + '%'); }
    for (const c of $$('.presets [data-preset]', el)) c.classList.toggle('on', c.dataset.preset === settings.eqPreset);
  };
  // кривая обновляется после того, как фильтры применили новое значение
  const apply = () => { engine.setEq(settings.eq); saveSettings(); setTimeout(draw, 160); draw(); };
  el.addEventListener('input', e => { const b = e.target.dataset.band; if (b == null) return; settings.eq[b] = +e.target.value; settings.eqPreset = ''; apply(); });
  el.addEventListener('click', e => { const p = e.target.dataset.preset; if (!p) return; settings.eq = EQ_PRESETS[p].slice(); settings.eqPreset = p; apply(); });
  draw();
}

function openMenu(id, x, y) {
  const t = tracks.get(id); if (!t) return;
  closeLayer();
  const inPl = lib.playlists.find(p => p.id === view);
  layer.innerHTML = `<div class="menu">
    <button data-m="playNext">Играть следующим</button>
    <button data-m="qadd">В очередь</button>
    <button data-m="toPl">Добавить в плейлист</button>
    <button data-m="radio">Радио по этому треку</button>
    <button data-m="card">Поделиться песней</button>
    <button data-m="rename">Изменить название</button>
    ${inPl ? '<button data-m="fromPl">Убрать из плейлиста</button>' : ''}
    <hr>
    ${t.orig ? `<button data-m="orig">Вернуть исходное название: ${esc(t.orig.artist ? t.orig.artist + ' — ' : '')}${esc(t.orig.title)}</button>` : ''}
    ${t.source === 'tg' && t.downloaded ? '<button data-m="free">Удалить файл с устройства</button>' : ''}
    <button data-m="del" class="danger">Удалить трек</button></div>`;
  const m = layer.firstElementChild;
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 12) + 'px';
  m.style.top = Math.min(y, innerHeight - r.height - 12) + 'px';
  m.onclick = async e => {
    const a = e.target.dataset.m; if (!a) return;
    closeLayer();
    if (a === 'playNext' || a === 'qadd') {
      addToQueue(id, a === 'playNext');
    } else if (a === 'toPl') pickPlaylist(id);
    else if (a === 'rename') openFind(t);
    else if (a === 'radio') startRadio(id);
    else if (a === 'card') shareSong(t);
    else if (a === 'fromPl') { inPl.ids = inPl.ids.filter(q => q !== id); saveLib(); render(); }
    else if (a === 'orig') {
      // Mix ошибся: возвращаем как было и больше этот трек сам не трогаем
      t.title = t.orig.title; t.artist = t.orig.artist || ''; delete t.orig;
      clearAlbum(t);
      if (t.coverOriginal) { t.coverOriginal = false; t.cover = false; db.del('covers', t.id); db.del('covers', 'th2:' + t.id); coverUrls.delete(t.id); thumbUrls.delete(t.id); thumbReady.delete(t.id); }
      t.verified = true; t.conf = true; t.fixedBy = 'manual'; t.ident = { status: 'kept' }; nameAt(t);
      if (settings.writeChannel && inCurrentChat(t)) { t.chanPending = true; t.artChecked = true; }
      await saveTrack(t); updateRow(t.id); if (t.id === curId) { paintNow(); mediaMeta(t); }
      if (t.chanPending) chanQueue();
      toast('Название возвращено');
    }
    else if (a === 'free') { await db.del('blobs', id); t.downloaded = false; saveTrack(t); updateRow(id); toast('Файл удалён, трек скачается снова при прослушивании'); }
    else if (a === 'del') askDelete(id);
  };
}

function modal(html) {
  closeLayer();
  layer.innerHTML = `<div class="modal"><div class="dialog">${html}</div></div>`;
  const m = layer.firstElementChild;
  m.addEventListener('pointerdown', e => { if (e.target === m) dismissLayer(); });
  return m.firstElementChild;
}
function askName(title, value = '') {
  return new Promise(res => {
    const d = modal(`<h2>${esc(title)}</h2><form><input class="inp" name="n" maxlength="60" placeholder="Например, «В дорогу»" value="${esc(value)}" required><small class="inpcount">${String(value || '').length} / 60</small>
      <div class="acts"><button type="button" class="btn" data-x>Отмена</button><button class="btn primary">Сохранить</button></div></form>`);
    $('input', d).focus();
    { const inp = d.querySelector('input[name=n]'), cnt = d.querySelector('.inpcount'); inp?.addEventListener('input', () => { cnt.textContent = inp.value.length + ' / 60'; }); }
    $('[data-x]', d).onclick = () => { closeLayer(); res(null); };
    $('form', d).onsubmit = e => { e.preventDefault(); const v = $('input', d).value.trim(); closeLayer(); res(v || null); };
  });
}
async function newPlaylist(withId) {
  const name = await askName('Новый плейлист'); if (!name) return null;
  const p = { id: 'pl' + Date.now().toString(36), name, ids: withId ? [withId] : [] };
  lib.playlists.push(p); saveLib(); renderNav();
  return p;
}
// Совместный плейлист = группа (или канал) в Telegram, где вы оба. Треки в ней — это и есть плейлист.
async function scanCollab(c) {
  const tg = await ensureTg(), ent = await tg.peer(c.id);
  if (!ent) throw new Error('Группа не найдена: возможно, ты из неё вышел');
  let n = 0;
  for await (const it of tg.audioMessages(ent)) {
    const id = `tg:${c.id}:m${it.msgId}`;
    tgItems.set(id, it);
    if (tracks.has(id)) continue;
    const p = parseFileName(it.fileName || 'Без названия');
    const t = { id, source: 'tg', msgId: it.msgId, ext: { chat: c.id }, collab: c.id, from: 'collab', fileName: it.fileName, ...postName(it, p), duration: it.duration, size: it.size, mime: it.mime, downloaded: false, addedAt: it.date * 1000 };
    tracks.set(id, t); await saveTrack(t); n++;
  }
  if (n) { rebuildOrder(); if (view === 'collab:' + c.id) render(); }
  return n;
}
async function openCollab() {
  if (!tgCfg?.session) { toast('Сначала подключи Telegram'); return; }
  const d = modal(`<h2>Совместный плейлист</h2><p>Это группа в Telegram, где состоите ты и друг. Всё, что любой из вас перешлёт туда, появится в плейлисте у обоих. Создай группу в Telegram, добавь друга и выбери её здесь. Друг в своём Mix делает то же самое.</p><ul class="chats" id="colList"><li style="color:var(--mist)">Загружаю список чатов…</li></ul>`);
  try {
    const tg = await ensureTg(), list = (await tg.chats()).filter(c => !c.entity?.self && c.id !== tgCfg.chatId);
    $('#colList', d).innerHTML = list.map(c => `<li><button data-c="${esc(c.id)}"><span class="ava" style="--ch:${hash(c.title)}">${esc((c.title || '?')[0])}</span><span>${esc(c.title)}</span></button></li>`).join('') || '<li>Нет групп. Создай группу в Telegram и добавь туда друга.</li>';
    d.onclick = async e => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      const c = list.find(x => x.id === b.dataset.c), col = { id: c.id, title: c.title };
      settings.collabs = [...(settings.collabs || []).filter(x => x.id !== c.id), col]; saveSettings();
      closeLayer(); view = 'collab:' + c.id; renderNav(); render();
      toast('Загружаю треки группы…');
      scanCollab(col).then(n => toast(n ? `В плейлисте: ${tracksWord(n)}` : 'Пока пусто — перешлите туда треки')).catch(err => toast(err.message));
    };
  } catch { $('#colList', d).innerHTML = '<li>Не удалось получить список чатов. Проверь интернет и попробуй ещё раз</li>'; }
}
async function addToCollab(c, id) {
  const t = getT(id); if (!t || t.source !== 'tg') { toast('В совместный плейлист можно добавить только трек из Telegram'); return; }
  try {
    const tg = await ensureTg();
    const from = t.ext ? await tg.peer(t.ext.peer || t.ext.chat) : await resolveChat(tg);
    await tg.forward(from, [t.msgId], await tg.peer(c.id));
    toast(`Добавлено в «${c.title}»`); scanCollab(c).catch(() => {});
  } catch { toast('Не получилось добавить: проверь интернет'); }
}
function pickPlaylist(id) {
  const cols = settings.collabs || [];
  const d = modal(`<h2>Добавить в плейлист</h2><ul class="chats">${cols.map(c => `<li><button data-col="${esc(c.id)}">${plPic(c, 'ava') || `<span class="ava" style="--ch:${hash(c.title)}">👥</span>`}<span>${esc(c.title)}<small>совместный</small></span></button></li>`).join('')}${lib.playlists.map(p => `<li><button data-p="${esc(p.id)}">${plPic(p, 'ava') || `<span class="ava" style="--ch:${hash(p.name)}">${esc(p.name[0].toUpperCase())}</span>`}<span>${esc(p.name)}<small>${tracksWord(p.ids.length)}</small></span></button></li>`).join('')}
    <li><button data-p="new"><span class="ava" style="--ch:40">+</span><span>Новый плейлист</span></button></li></ul>`);
  d.onclick = async e => {
    const cb = e.target.closest('[data-col]');
    if (cb) { closeLayer(); addToCollab(cols.find(c => c.id === cb.dataset.col), id); return; }
    const b = e.target.closest('[data-p]'); if (!b) return;
    if (b.dataset.p === 'new') { const p = await newPlaylist(id); if (p) toast(`Добавлено в «${p.name}»`); return; }
    const p = lib.playlists.find(x => x.id === b.dataset.p);
    if (!p.ids.includes(id)) p.ids.push(id);
    saveLib(); closeLayer(); renderNav(); toast(`Добавлено в «${p.name}»`);
  };
}

let toastT;
function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.append(t);
    Object.assign(t.style, { position: 'fixed', left: '50%', bottom: 'calc(var(--bar-h) + 20px)', transform: 'translateX(-50%)', zIndex: 30, background: 'var(--velvet-2)',
      border: '1px solid var(--line)', padding: '11px 18px', borderRadius: '12px', fontWeight: 600, boxShadow: '0 14px 40px rgb(0 0 0 / .45)', transition: 'opacity .25s', maxWidth: '90vw', pointerEvents: 'none' }); } // невидимое уведомление не должно перехватывать нажатия
  t.textContent = msg; t.style.opacity = 1;
  clearTimeout(toastT); toastT = setTimeout(() => t.style.opacity = 0, 2600);
}

// ---------- свои файлы ----------
async function enrich(t, blob, tgItem) {
  let tags = {};
  try { tags = await readTags(blob); } catch {}
  // проверенные названия не трогаем: в файле может оставаться старый неверный тег
  if (!t.verified) {
    if (tags.title && (!t.title || t.title === t.fileTitle || cleanTag(t.fileTitle) === t.title)) t.title = cleanTag(tags.title) || t.title;
    if (tags.artist && !t.artist) { const s = splitArtist(tags.artist); t.artist = s.artist; if (s.album) t.album = s.album; }
    t.title = cleanTitle(t.title, t.artist);
    if (!t.album) t.album = tagAlbumOf(tags, t);
  }
  t.tagAlbum = tagAlbumOf(tags, t);
  if (tags.released && !t.released) t.released = tags.released;
  if (t.coverOriginal && t.cover) return saveTrack(t); // оригинальную обложку маленькой картинкой из поста не заменяем
  // у проверенного трека верна обложка из поста, а в самом файле мог остаться старый тег
  const thumb = tgItem?.hasThumb && (t.verified || !tags.cover) ? await (await import('./tg.js')).downloadThumb(tgItem) : null;
  const cover = t.verified ? thumb || tags.cover : tags.cover || thumb;
  if (cover && cover.size > 500 && !t.artLogo) { await setCover(t, cover); clearTimeout(logoTimer); logoTimer = setTimeout(dropLogos, 3000); }
  else await saveTrack(t);
}
// Как подписать песню из поста: чистые имена, без номера трека, альбом из скобок у артиста — в альбом
function postName(it, p) {
  const s = splitArtist(cleanTag(it.artist) || p.artist || '');
  return { title: cleanTitle(cleanTag(it.title) || cleanTag(p.title) || p.title, s.artist), artist: s.artist, album: s.album };
}
// Логотипы сайтов вместо обложек убираем и ищем настоящую. Сам файл не меняется
let logoTimer = 0, logoBusy = false;
async function dropLogos() {
  if (logoBusy) return;
  logoBusy = true;
  try {
    const { lookOf, findLogos, FLAT } = await import('./logo.js'), list = [];
    const mine = t => t.cover && !t.coverOriginal && t.fixedBy !== 'manual' && !t.previewOnly;
    for (const t of [...tracks.values()]) {
      if (!mine(t)) continue;
      if (!t.look) {
        const b = await db.get('covers', t.id), look = b && await lookOf(b).catch(() => null);
        if (!look || !mine(t)) continue;
        if (look.f >= FLAT) { const f = t.downloaded ? await db.get('blobs', t.id) : null, tags = f ? await readTags(f).catch(() => ({})) : {}; if (tags.site || hasSite(String(t.fileName || '').replace(/\.\w{2,4}$/, ''))) look.site = true; }
        t.look = look; await saveTrack(t);
        await new Promise(r => setTimeout(r, engine.paused ? 0 : 30));
      }
      list.push(t);
    }
    const logos = findLogos(list, settings.logos);
    if (logos.size !== (settings.logos || []).length) { settings.logos = [...logos].slice(-60); saveSettings(); }
    let n = 0;
    for (const t of list) if (mine(t) && logos.has(t.look.h)) {
      t.cover = false; t.artLogo = true; t.artChecked = false; t.artGuess = false; for (const k of ['look', 'artNone', 'tone']) delete t[k];
      const u = coverUrls.get(t.id); if (u) URL.revokeObjectURL(u);
      coverUrls.delete(t.id); thumbUrls.delete(t.id); thumbReady.delete(t.id); db.del('covers', t.id); db.del('covers', 'th2:' + t.id);
      await saveTrack(t); updateRow(t.id); n++;
      if (t.id === curId) { paintNow(); mediaMeta(t); }
    }
    if (n) coverHunt();
  } catch (e) { console.warn('logos', e); } finally { logoBusy = false; }
}
// длительность сразу при добавлении, а не только после первого прослушивания
function fileDuration(f) {
  return new Promise(res => { const a = new Audio(), u = URL.createObjectURL(f), done = d => { URL.revokeObjectURL(u); a.removeAttribute('src'); res(isFinite(d) && d > 0 ? Math.round(d) : 0); };
    a.preload = 'metadata'; a.onloadedmetadata = () => done(a.duration); a.onerror = () => done(0); setTimeout(() => done(0), 4000); a.src = u; });
}
async function addFiles(files) {
  const list = [...files].filter(f => AUDIO_RE.test(f.name));
  if (!list.length) { toast('Это не аудиофайлы'); return; }
  let added = 0, full = 0, broken = 0;
  for (const [i, f] of list.entries()) {
    const id = 'f:' + f.name + '|' + f.size;
    if (tracks.has(id)) continue;
    const p = parseFileName(f.name);
    const t = { id, source: 'file', fileName: f.name, title: p.title, fileTitle: p.title, artist: p.artist, album: '', duration: 0, size: f.size, mime: f.type, downloaded: true, addedAt: Date.now() + list.length - i };
    try { // один файл не поместился или не читается — остальные всё равно добавляем
      await db.put('blobs', id, f);
      tracks.set(id, t);
      await enrich(t, f);
      if (!t.duration) t.duration = await fileDuration(f);
      await fulfilWish(t);
      added++;
    } catch (e) {
      console.warn('addFiles', f.name, e);
      tracks.delete(id); for (const s of ['blobs', 'tracks']) await db.del(s, id).catch(() => {});
      if (/quota|space/i.test((e?.name || '') + ' ' + (e?.message || ''))) full++; else broken++;
    }
  }
  rebuildOrder(); render();
  if (!engine.track) { stackKey = null; paintStack(); paintNow(); }
  if (full || broken) toast((added ? 'Добавлено: ' + tracksWord(added) + '. ' : '') + (full ? 'Не хватило места на устройстве, не добавлено: ' : 'Не удалось прочитать, не добавлено: ') + (full + broken));
  else toast(added ? 'Добавлено: ' + tracksWord(added) + (engine.track ? '' : '. Нажми на трек, чтобы включить') : 'Эти треки уже есть');
  if (added && tgCfg?.chatId) askUpload();
  identHunt();
}

// ---------- альбом, год, жанр и обложка: ищет release.js, записывает albums.js ----------
let hunting = false, huntAgain = 0;
const artWait = new Map(), artFails = new Map(); // картинка не загрузилась: до этого времени трек не трогаем
// Обложка того же альбома уже стоит у соседа: берём её сразу, без сети
const lead = t => normKey(artistParts(t.albumArtist || t.artist || '')[0]?.name || '');
const sameAlbum = (a, b) => a.albumId && a.albumId === b.albumId || !!a.album && !!lead(a) && albumKeyOf(a.album) === albumKeyOf(b.album || '') && lead(a) === lead(b);
async function twinCover(t) {
  if (!t.album) return null;
  for (const x of tracks.values()) if (x !== t && x.cover && x.coverOriginal && x.fixedBy !== 'manual' && sameAlbum(t, x)) { const b = await db.get('covers', x.id); if (b) return b; }
  return null;
}
// Альбом у трека записан, а обложки нет: что бы ни ответил каталог, берём её у соседей по альбому
async function fillFromAlbum() {
  for (const t of [...tracks.values()]) {
    if (t.cover || t.art || !t.album || t.previewOnly) continue;
    const b = await twinCover(t); if (!b || t.cover || !tracks.has(t.id)) continue;
    t.coverOriginal = true; if (t.verified) t.artChecked = true; delete t.artNone;
    await setCover(t, b);
  }
}
// Раньше сорвавшаяся загрузка считалась ответом «обложки нет», и трек оставался с буквой. Такие ищем снова
// Картинка из файла тоже не ответ: настоящую ищем и для таких, пока каталог её не даст
const artLost = t => t.verified && t.artChecked && !(t.cover && t.coverOriginal) && !t.previewOnly && Date.now() - (t.artNone || 0) > (Date.now() - (t.addedAt || 0) < 45 * 864e5 ? 1 : 14) * 864e5;
const artHint = new Map(); // картинка от распознавания по звуку: пригодится, если в каталогах песни нет
// artChecked — «обложку уже искали»: до этого пост в канале не правим
const wantsAlbum = t => !!t && t.verified && !!t.title && !t.previewOnly && !t.renew && (t.ident?.status !== 'kept' || t.fixedBy === 'manual') && (!t.artChecked || needsAlbum(t)) && !(artWait.get(t.id) > Date.now());
async function albumFor(t) {
  const want = { artist: t.artist, title: t.title, duration: t.duration || t.bounds?.d || 0 };
  if (!t.verified) {
    // Название ещё не подтверждено: берём только картинку, и то при точном совпадении артиста и названия.
    // Название и альбом не трогаем, в канал не пишем; после проверки обложка заменится оригинальной
    t.artGuess = true;
    const rel = await findRelease(want), b = rel?.art && !t.cover ? await fetchArt(rel.art).catch(() => null) : null;
    return b ? setCover(t, b) : saveTrack(t);
  }
  if (t.tagAlbum === undefined && t.downloaded) { const blob = await db.get('blobs', t.id); if (blob) t.tagAlbum = tagAlbumOf(await readTags(blob).catch(() => ({})), t); }
  const rel = await findRelease({ ...want, album: t.albumBy ? t.album : t.albumHint || t.tagAlbum });
  if (t.title !== want.title || t.artist !== want.artist) return; // пока искали, трек переименовали — поищем уже под новым именем
  const key = tierAlbums() ? allAlbums().find(g => g.ids.includes(t.id))?.key : '', first = !t.coverOriginal;
  const moved = applyRelease(t, rel);
  let later = false; // справочник обложек занят: это не «обложки нет», спросим ещё раз
  const art = rel?.art || (first && (artHint.get(t.id) || await findCover(t.artist, t.title).catch(e => { later = e.code === 'busy'; return null; }))) || null;
  const b = (first || moved) && ((rel && await twinCover(t)) || (art && await fetchArt(art).catch(() => null))) || null;
  const lost = !b && (art || later) && (first || moved), n = lost ? (artFails.get(t.id) || 0) + (later ? .25 : 1) : 0, pause = later ? 90e3 : 30e3; // занятый справочник просит подождать минуту
  if (lost) { t.coverOriginal = false; artFails.set(t.id, n); artWait.set(t.id, Date.now() + (n < 4 ? pause : 36e5)); setTimeout(coverHunt, pause + 1e3); } // картинка есть, но не загрузилась: повторим
  else { artHint.delete(t.id); if (!b && !(t.cover && t.coverOriginal)) t.artNone = Date.now(); else delete t.artNone; }
  t.artChecked = !lost;
  if (b) {
    t.coverOriginal = true;
    // ради уточнённого альбома посты в канале заново не перезаливаем — только когда оригинальной обложки ещё не было
    if (first && settings.writeChannel && inCurrentChat(t) && t.conf) t.chanPending = true;
    await setCover(t, b);
  } else await saveTrack(t);
  if (moved && key) keepTierAlbum(key, t);
  if (moved && t.id === curId) { paintNow(); mediaMeta(t); }
  if (t.chanPending) chanQueue();
}
async function coverHunt() {
  if (hunting || !navigator.onLine) return;
  hunting = true;
  try {
    for (;;) {
      await fillFromAlbum();
      if (!navigator.onLine) break;
      // сначала треки совсем без обложки, потом перепроверка альбомов у остальных
      const list = [engine.track, ...order.map(id => tracks.get(id))].filter(x => x && tracks.has(x.id)); // играющий первым
      for (const x of list) if (artLost(x)) x.artChecked = false;
      const t = list.find(x => wantsAlbum(x) && !x.artChecked) || list.find(x => x && !x.verified && !x.cover && !x.artGuess && x.title && !x.previewOnly) || list.find(wantsAlbum);
      if (!t) break;
      try { await albumFor(t); }
      catch (e) { console.warn('release', t.title, e); clearTimeout(huntAgain); huntAgain = setTimeout(coverHunt, 120000); break; } // каталоги не отвечают — продолжим позже
      if (['albums', 'fix'].includes(view) && Date.now() - identPaint > 1500) { identPaint = Date.now(); view === 'fix' ? renderFix() : paintAlbumsSub(); }
      await new Promise(r => setTimeout(r, engine.paused ? 50 : 400)); // пока играет музыка — потише
    }
  } finally {
    hunting = false;
    if (view === 'albums' || view.startsWith('album:')) render(); else if (view === 'fix') renderFix();
  }
}

// ---------- распознавание по звуку через AudD: без ключа всего несколько раз в день, часть оставляем микрофону ----------
const AUDD_AUTO_FREE = 5;
let auddUsed = 0;
const auddCalls = () => auddUsed;
function auddAllowed() {
  if ((settings.auddOffUntil || 0) > Date.now()) return false;
  const today = new Date().toDateString();
  if (settings.auddDay !== today) { settings.auddDay = today; settings.auddCount = 0; }
  return !!settings.auddToken || settings.auddCount < AUDD_AUTO_FREE;
}
async function auddFor(blob) {
  if (!auddAllowed()) return null;
  settings.auddCount++; auddUsed++; saveSettings();
  try { return await (await import('./listen.js')).recognizeTrack(blob, { token: settings.auddToken }); }
  catch (e) {
    if (['no-token', 'quota', 'bad-token'].includes(e.code)) { settings.auddOffUntil = Date.now() + 6 * 36e5; saveSettings(); }
    console.warn('audd', e.code || e); return null;
  }
}

let tempoRunning = false;
async function tempoHunt() {
  if (tempoRunning || isPhone()) return;
  tempoRunning = true;
  try {
    for (;;) {
      const t = order.map(id => tracks.get(id)).find(x => x?.downloaded && x.bpm === undefined);
      if (!t) break;
      await new Promise(r => setTimeout(r, engine.paused ? 300 : 1500));
      try {
        const blob = await db.get('blobs', t.id);
        const buf = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await blob.arrayBuffer());
        const a = analyzeAudio(buf.getChannelData(0), buf.sampleRate);
        t.bpm = a.bpm; t.rms = a.rms;
      } catch { t.bpm = null; t.rms = null; }
      await saveTrack(t);
    }
  } finally { tempoRunning = false; }
}

// ---------- распознавание треков ----------
let identRunning = false, identPaint = 0;
// не найденное пробуем снова: недавно добавленное дважды в день (альбом мог только что выйти), остальное раз в две недели
const retryName = t => !t.verified && t.ident?.status === 'none' && (Date.now() - (t.addedAt || 0) < 45 * 864e5 ? (t.ident.fresh || 0) < 2 || Date.now() - (t.ident.at || 0) > 12 * 36e5 : Date.now() - (t.ident.at || 0) > 14 * 864e5);
// чьи песни добавлены вместе с этой: пригодится, если у неё не подписан артист
function artistsAround(t) {
  const n = new Map();
  for (const x of tracks.values()) if (x !== t && x.artist && Math.abs((x.addedAt || 0) - (t.addedAt || 0)) < 864e5) { const a = artistParts(x.artist)[0]?.name; if (a) n.set(a, (n.get(a) || 0) + 1); }
  return [...n].filter(x => x[1] >= 3).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
}
const identFails = new Map();
const identState = { done: 0, total: 0 };
const fixCount = () => { let n = 0; for (const t of tracks.values()) if (t.ident?.status === 'found' && !t.verified) n++; return n; };

async function identHunt() {
  if (identRunning || !navigator.onLine) return;
  identRunning = true;
  try {
    for (;;) {
      while (sugFetching) await new Promise(r => setTimeout(r, 1000)); // у iTunes общий лимит запросов с подборкой Волны
      await new Promise(r => setTimeout(r, engine.paused ? 50 : 250)); // пока играет музыка, чуть медленнее
      const all = [engine.track, ...order.map(id => tracks.get(id)).filter(t => t !== engine.track)].filter(t => t && tracks.has(t.id) && !t.resetName); // старое название вернётся из канала — тогда и распознаем
      const fresh = all.filter(t => !t.verified && !t.ident), redo = all.filter(t => t.renew); // сначала новые, потом названия, угаданные старым поиском
      identState.total = identState.done + fresh.length + redo.length;
      if (!fresh.length && !redo.length) {
        // Что не узнали раньше, пробуем по звуку, когда снова доступен дневной лимит AudD
        for (const t of order.map(id => tracks.get(id))) {
          if (!auddAllowed()) break;
          if (t?.verified || t?.ident?.status !== 'none' || t.ident.auddTried || !t.downloaded) continue;
          const blob = await db.get('blobs', t.id);
          const r = blob ? await auddFor(blob) : null;
          t.ident.auddTried = t.auddTried = true;
          if (r) { await acceptFix(t, { ...officialName(t, r), art: r.art || null, source: 'sound', score: .95 }); identState.fixed = (identState.fixed || 0) + 1; }
          else await saveTrack(t);
        }
        break;
      }
      const t = fresh[0] || redo[0], again = !fresh.length;
      try {
        if (again) { await recheckName(t); await saveTrack(t); coverHunt(); identState.done++; if (view === 'fix') renderFix(); else if (Date.now() - identPaint > 1500) { identPaint = Date.now(); paintSub(); } continue; }
        // на телефоне распознавание по звуку ждёт паузы: раскодировать трек во время игры — риск, что iOS выгрузит плеер
        const blob = t.downloaded && heavyOk() ? await db.get('blobs', t.id) : null; // на телефоне — только по названию
        const used = auddCalls();
        let cand = await identify(t, blob, settings.acoustKey, { audd: t.auddTried ? null : auddFor, around: t.artist ? [] : artistsAround(t) });
        // Названия нет или оно чужое: слушаем фрагменты новых песен той же длины и берём, только если звук совпал
        if (!cand && blob) {
          const { matchFresh } = await import('./soundcheck.js'), { rawPrint } = await loadMod('./audiokey.js');
          cand = await matchFresh(t, blob, t.artist ? [artistParts(t.artist)[0]?.name] : artistsAround(t), { rawPrint }).catch(() => null);
        }
        if (cand && t.soundBad && sameName(cand, t.soundBad) && cand.source !== 'sound') cand = null; // по звуку уже выяснили, что это не она
        if (cand?.from === 'acoustid' && blob) {
          const { rawPrint } = await loadMod('./audiokey.js');
          const r = await checkSound({ ...t, orig: null, caption: '', artist: cand.artist, title: cand.title, fileName: '' }, blob, { rawPrint, maxPreviews: 6 }).catch(() => ({ st: 'unknown' }));
          t.sound = { v: SOUND_V, st: r.st === 'ok' ? 'ok' : 'unknown', s: r.s ? +r.s.toFixed(2) : undefined };
          if (r.st === 'ok') cand = { ...soundName(cand, r), art: r.cand.art, source: 'sound', score: r.s, auto: true }; // каталог подтвердил звук — берём его точное название
          else cand = { ...cand, auto: false }; // не подтвердилось — только подсказка в «Проверке названий»
        }
        if (!cand) { if (auddCalls() > used) t.auddTried = true; t.ident = { status: 'none', v: IDENT_VER, fresh: blob ? 2 : 1, auddTried: !!t.auddTried, at: Date.now() }; }
        // уверены или название и так совпало — сразу ставим оригинальные название и обложку
        else if (cand.auto || sameName(cand, t)) { await acceptFix(t, cand); identState.fixed = (identState.fixed || 0) + 1; coverHunt(); }
        else t.ident = { status: 'found', cand, v: IDENT_VER };
      } catch (e) {
        if (e.code === 4) { settings.acoustKey = ''; saveSettings(); toast('AcoustID не принял ключ. Проверь его в «Проверке названий»'); continue; }
        // сбой сервиса — не приговор треку: ничего не сохраняем и продолжим через минуту. Три сбоя подряд — идём дальше, чтобы не застрять
        console.warn('identify', t.title, e);
        const n = (identFails.get(t.id) || 0) + 1; identFails.set(t.id, n);
        if (n >= 3 && navigator.onLine) { if (t.renew) delete t.renew; else t.ident = { status: 'none', v: IDENT_VER, fresh: 2, at: Date.now() }; await saveTrack(t); }
        setTimeout(identHunt, 60000);
        break;
      }
      await saveTrack(t);
      identState.done++;
      if (view === 'fix') renderFix();
      else if (Date.now() - identPaint > 1500) { identPaint = Date.now(); renderNav(); paintSub(); }
    }
  } finally {
    identRunning = false;
    if (view === 'fix') renderFix(); else { renderNav(); paintSub(); }
    coverHunt();
    soundHunt();
  }
}

// Название, которое старый поиск угадал по тексту, сверяем новым: он отличает live, slowed и ремиксы от оригинала
async function recheckName(t) {
  const src = t.orig ? { ...t, title: t.orig.title, artist: t.orig.artist || '' } : t; // ищем по тому, что было написано у файла
  const cand = await identify(src, null, '');
  delete t.renew; // только теперь: если каталоги не ответили, проверим в другой раз
  if (cand?.auto) {
    if (cand.title === t.title && cand.artist === t.artist) { t.ident = { status: 'done', v: IDENT_VER }; return; }
    await acceptFix(t, cand); identState.fixed = (identState.fixed || 0) + 1; return;
  }
  // Подтвердить не вышло. Песня та же, что написана у файла, — оставляем, только возвращаем потерянных тогда участников
  const mine = t.orig ? readings(src).find(r => fit(r, t).text) : null, n = mine && officialName(mine, t);
  if (n && (n.title !== t.title || n.artist !== t.artist)) { await acceptFix(t, { ...n, source: 'name' }); return; }
  // Если тогда поставили другую песню — возвращаем, что было, а найденное только предлагаем
  if (!t.orig || mine || !undoGuess(t)) { t.ident = { status: 'done', v: IDENT_VER }; return; }
  t.ident = cand ? { status: 'found', cand, v: IDENT_VER } : { status: 'none', v: IDENT_VER, at: Date.now() };
}

// Название, угаданное только по похожему тексту, откатываем: возвращаем то, что в канале или в файле
function undoGuess(t) {
  if (t.fixedBy === 'manual') return false;
  if (t.previewOnly || t.conf || t.ident?.status === 'kept' || ['ok', 'audd'].includes(t.sound?.st)) { if (['ok', 'audd'].includes(t.sound?.st) && !t.conf) { t.conf = true; saveTrack(t); } return false; }
  if (!t.verified && !t.ident) return false;
  if (t.orig) { t.title = t.orig.title; t.artist = t.orig.artist; delete t.orig; }
  else if (t.source === 'tg' && tgCfg?.chatId && tgCfg?.session) t.resetName = true;
  else if (t.fileName) { const p = parseFileName(t.fileName); t.title = cleanTag(p.title) || p.title || t.title; t.artist = cleanTag(p.artist) || ''; } // настоящее название возьмём из поста при следующем просмотре канала
  else if (t.fileTitle) { const p = parseFileName(t.fileName || ''); t.title = cleanTag(t.fileTitle) || t.fileTitle; t.artist = cleanTag(p.artist) || t.artist; }
  if (t.coverOriginal) { t.coverOriginal = false; t.cover = false; db.del('covers', t.id); db.del('covers', 'th2:' + t.id); }
  clearAlbum(t);
  for (const k of ['nameFrom', 'metaV', 'sound', 'soundBad', 'chanWait', 'renew', 'ident']) delete t[k];
  t.verified = false; t.artChecked = false; t.chanPending = false;
  saveTrack(t);
  return true;
}

// ---------- сверка по звуку: та ли это песня, что написана в названии ----------
let soundRunning = false;
const soundSkip = new Set();
const soundState = { done: 0, renamed: 0, bad: 0 };
const needsSound = t => t && t.downloaded && !t.previewOnly && t.source !== 'preview' && t.sound?.v !== SOUND_V && !['ok', 'audd'].includes(t.sound?.st) && t.ident?.status !== 'kept' && !t.conf;
// Телефон: распознавание по звуку не запускаем — раскодирование целых треков переполняет память iPhone. Это делает компьютер, названия приходят через синхронизацию
const heavyOk = () => !matchMedia('(pointer: coarse)').matches;
// Подгрузка модуля с повтором: после обновления сайта Firefox запоминает неудачную загрузку,
// поэтому второй раз просим тот же файл с меткой — это уже новый адрес
async function loadMod(path) {
  try { return await import(path); }
  catch (e) { await new Promise(r => setTimeout(r, 1500)); return import(path + '?r=' + Date.now()); }
}
async function soundHunt() {
  if (soundRunning || identRunning || !navigator.onLine || !heavyOk()) return;
  soundRunning = true; soundSkip.clear();
  try {
    const { rawPrint } = await loadMod('./audiokey.js');
    for (;;) {
      if (identRunning || !navigator.onLine) break;
      // на телефоне памяти мало: пока играет музыка, не раскодируем целые треки, иначе iOS выгружает плеер
      if (matchMedia('(pointer: coarse)').matches && (!engine.paused || document.hidden)) break;
      while (sugFetching) await new Promise(r => setTimeout(r, 1000));
      const t = order.map(id => tracks.get(id)).find(x => needsSound(x) && !soundSkip.has(x.id));
      if (!t) break;
      const blob = await db.get('blobs', t.id);
      if (!blob) { soundSkip.add(t.id); continue; } // файла сейчас нет на устройстве — сверим, когда скачается
      let r = { st: 'unknown' };
      await new Promise(r => setTimeout(r, engine.paused ? 200 : 1500)); // пока играет музыка — потише, чтобы не подтормаживало
      { try { r = await checkSound(t, blob, { rawPrint }); } catch (e) { console.warn('sound', t.title, e); r = { st: 'unknown' }; } }
      t.sound = { v: SOUND_V, st: r.st, s: r.s ? +r.s.toFixed(2) : undefined };
      if (r.st === 'ok') {
        const c = { ...soundName(t, r), art: r.cand.art, source: 'sound', score: r.s };
        if (c.title !== t.title || c.artist !== t.artist) { if (!sameName(c, t)) soundState.renamed++; await acceptFix(t, c); }
        else { t.verified = true; t.conf = true; t.ident = { status: 'done', v: IDENT_VER }; delete t.soundBad; delete t.renew; updateRow(t.id); }
        coverHunt();
        if (t.chanWait) { delete t.chanWait; if (settings.writeChannel && inCurrentChat(t)) { t.chanPending = true; chanQueue(); } }
        await saveTrack(t);
      } else if (r.st === 'mismatch') {
        // название не подтвердилось: пробуем «Шазам», иначе — в «Проверку названий»
        const ac = settings.acoustKey ? await identify({ ...t, title: '', artist: '', fileName: '', caption: '' }, blob, settings.acoustKey).catch(() => null) : null;
        const ok = ac?.source === 'sound' && ac.auto ? await checkSound({ ...t, orig: null, caption: '', artist: ac.artist, title: ac.title, fileName: '' }, blob, { rawPrint, maxPreviews: 6 }).catch(() => null) : null;
        if (ok?.st === 'ok') { await acceptFix(t, { ...soundName(ac, ok), art: ok.cand.art, source: 'sound', score: ok.s }); t.sound.st = 'ok'; await saveTrack(t); soundState.renamed++; } // AcoustID и каталог сошлись
        else { const au = auddAllowed() ? await auddFor(blob).catch(() => null) : null;
        if (au) { await acceptFix(t, { ...officialName(t, au), art: au.art || null, source: 'sound', score: .95 }); t.sound.st = 'audd'; await saveTrack(t); soundState.renamed++; }
        else { delete t.chanWait; t.soundBad = { title: t.title, artist: t.artist }; t.verified = false; t.ident = { status: 'none', v: IDENT_VER, at: Date.now(), soundBad: true }; soundState.bad++; await saveTrack(t); updateRow(t.id); } }
      } else await saveTrack(t);
      soundState.done++;
      if (view === 'fix') renderFix();
      else if (Date.now() - identPaint > 3000) { identPaint = Date.now(); renderNav(); }
    }
  } finally { soundRunning = false; }
}

function fixRowHTML(t) {
  const c = t.ident.cand;
  const was = `${coverHTML(t)}<span class="was"><span>${esc(t.title)}</span><span>${esc(t.artist || 'Без артиста')}</span></span><svg><use href="#i-arrow"/></svg>`;
  if (!c) return `<li class="fix" data-id="${esc(t.id)}">${was}<span class="cov new" style="--ch:${hash(t.id)}">?</span>
    <span class="is none"><span>${t.soundBad ? 'Звук не совпадает с названием' : 'Не распознан'}</span><span>Найди вручную или попробуй распознать ещё раз</span></span>
    <span class="acts"><button class="btn primary" data-fix="find">Найти</button><button class="btn" data-fix="audd" title="Точнее, но бесплатно только несколько раз в день">Как Шазам</button><button class="btn" data-fix="keep">Оставить</button></span></li>`;
  const art = c.art ? `<img class="cov new" src="${esc(c.art)}" alt="">` : `<span class="cov new" style="--ch:${hash(c.title)}">${esc(c.title[0] || '?')}</span>`;
  const tag = c.source === 'sound' ? 'По звуку' : c.source === 'manual' ? 'Выбрано вручную' : 'По названию файла';
  return `<li class="fix" data-id="${esc(t.id)}">${was}${art}
    <span class="is"><span>${esc(c.title)}</span><span>${esc(c.artist)}${c.album ? ' — ' + esc(c.album) : ''}</span><em class="tag ${c.source}">${tag}, совпадение ${Math.round(c.score * 100)}%</em></span>
    <span class="acts"><button class="btn primary" data-fix="ok">Принять</button><button class="btn" data-fix="find">Другой</button><button class="btn" data-fix="keep">Оставить</button></span></li>`;
}

// Сколько треков ещё не проверено — видно прямо над списком
let listSub = '';
function paintSub() {
  if (['fix', 'wave', 'wish', 'artists'].includes(view)) return;
  const left = identRunning ? identState.total - identState.done : 0;
  $('#viewSub').textContent = [listSub, left > 0 ? `Распознаю названия: осталось ${left}` : ''].filter(Boolean).join('. ');
}
function renderFix() {
  $('#viewTitle').firstChild.textContent = 'Проверка названий';
  const list = order.map(id => tracks.get(id)).filter(t => t && !t.verified);
  const found = list.filter(t => t.ident?.status === 'found'), none = list.filter(t => t.ident?.status === 'none');
  const auto = identState.fixed ? `Исправлено само: ${identState.fixed}. ` : '';
  const snd = [...tracks.values()], sLeft = snd.filter(needsSound).length, sOk = snd.filter(t => t.sound?.st === 'ok').length, notDl = snd.filter(t => !t.downloaded && !t.previewOnly).length;
  const albLeft = albumsLeft();
  $('#viewSub').textContent = auto + (identRunning ? `Распознаю треки: ${identState.done} из ${identState.total}.` : found.length ? `Проверь сомнительные: ${found.length}.` : '')
    + ` Сверено по звуку: ${sOk}${sLeft ? `, осталось ${sLeft}` : ''}${notDl ? `. Не скачано: ${notDl}, проверятся после скачивания` : ''}.${albLeft ? ` Уточняю альбомы: осталось ${albLeft}.` : ''}`;
  $('#playAll').hidden = true;
  let bar = $('.fixbar');
  if (!bar) { bar = document.createElement('div'); bar.className = 'fixbar'; $('#rows').before(bar); }
  const key = settings.acoustKey;
  bar.innerHTML = `<span class="note">${key ? 'Треки распознаются по звуку и по названию файла.' : 'Сейчас треки ищутся только по названию файла. По звуку получится точнее.'}</span>
    <button class="btn" data-act="acoust">${key ? 'Ключ AcoustID' : 'Включить распознавание по звуку'}</button>
    ${tgCfg?.chatId ? `<label><input type="checkbox" class="sw" id="writeChan"${settings.writeChannel ? ' checked' : ''}>Исправлять и в канале</label>` : ''}
    <button class="btn" data-act="identAll" title="Заново распознать всё, что не подтверждено по звуку или тобой">Найти все треки</button>
    ${found.length ? `<button class="btn primary" data-act="acceptAll">Принять все (${found.length})</button>` : ''}`;
  const empty = $('#empty');
  empty.hidden = !!(found.length || none.length || identRunning);
  if (!empty.hidden) empty.innerHTML = tracks.size
    ? `<h2>Все названия в порядке</h2><p>Новые треки из канала будут проверяться сами, как только скачаются.</p>`
    : `<h2>Пока нечего проверять</h2><p>Подключи Telegram-канал, и Mix проверит названия всех треков.</p>`;
  $('#rows').innerHTML = found.map(fixRowHTML).join('')
    + (none.length ? `<li class="fixhead">Не распознаны: ${none.length}</li>` + none.map(fixRowHTML).join('') : '');
  hydrateIn($('#rows'));
}

async function acceptFix(t, c) {
  if (t.fixedBy === 'manual' && c.source !== 'manual') return; // переименовал сам — Mix это больше не трогает
  const renamed = t.title !== c.title || t.artist !== c.artist, other = !sameName(c, t), picked = c.source === 'manual';
  if (renamed && !t.orig) t.orig = { title: t.title, artist: t.artist }; // чтобы можно было вернуть
  if (c.source === 'sound' || picked) t.conf = true; else delete t.conf;
  if (picked) t.fixedBy = 'manual'; else delete t.fixedBy;
  if (other) { clearAlbum(t); t.coverOriginal = false; t.artChecked = false; } // альбом, год и обложка были от другой песни
  t.title = c.title; t.artist = c.artist; if (picked) nameAt(t);
  t.verified = true; t.ident = { status: 'done', v: IDENT_VER };
  for (const k of ['nameFrom', 'renew', 'soundBad']) delete t[k];
  // Альбом сам не вписываем: у найденной записи он часто от сборника. Верный найдёт albumFor.
  // Но если человек выбрал запись из списка или вписал альбом сам — слушаемся его
  if (c.typed) { clearAlbum(t); t.album = c.album; t.albumBy = 'manual'; }
  else if (picked && c.album && c.typed === undefined) { clearAlbum(t); t.album = albumName(c.album); t.albumHint = c.album; }
  if (renamed) delete t.albumV;
  // обложку, выбранную человеком, ставим сразу; остальным оригинальную найдёт albumFor
  const b = picked && c.art ? await fetchArt(c.art).catch(() => null) : null;
  if (b) { t.coverOriginal = true; t.artChecked = true; await setCover(t, b); } else if (c.art) artHint.set(t.id, c.art);
  // В канал пишем только то, что подтверждено по звуку: название в посте может быть чужим
  if ((renamed || b) && settings.writeChannel && inCurrentChat(t)) { if (c.source === 'sound' || c.source === 'manual') { t.chanPending = true; delete t.chanWait; } else t.chanWait = true; }
  await saveTrack(t);
  updateRow(t.id);
  if (t.id === curId) { paintNow(); mediaMeta(t); if (lyricsOn) loadLyrics(true); }
  if (t.chanPending) chanQueue();
  fulfilWish(t);
  if (picked) coverHunt();
}

function openAcoust() {
  const d = modal(`<h2>Распознавание по звуку</h2>
    <p>Mix снимает с трека звуковой «отпечаток» и ищет его в открытой базе AcoustID. Так находится даже файл с названием вроде track_123.mp3. Нужен бесплатный ключ.</p>
    <ol><li>Открой <a href="https://acoustid.org/new-application" target="_blank" rel="noopener">acoustid.org/new-application</a> и войди через MusicBrainz или Google.</li>
    <li>Создай приложение: название <b>Mix</b>, версия <b>1.0</b>.</li><li>Скопируй сюда <b>API key</b>.</li></ol>
    <form><label>API key</label><input class="inp" name="k" required autocomplete="off" value="${esc(settings.acoustKey)}">
    <div class="acts"><button type="button" class="btn" data-x>Отмена</button><button class="btn primary">Сохранить</button></div></form>`);
  $('[data-x]', d).onclick = closeLayer;
  $('form', d).onsubmit = e => {
    e.preventDefault();
    settings.acoustKey = e.target.k.value.trim(); saveSettings(); closeLayer();
    for (const t of tracks.values()) if (t.ident?.status === 'none' && !t.verified) delete t.ident; // попробуем ещё раз, уже по звуку
    renderFix(); identHunt();
  };
}

let previewEl;
function openFind(t) {
  const d = modal(`<h2>Какой это трек?</h2><p>Сейчас: <b>${esc(t.title)}</b>${t.artist ? ' — ' + esc(t.artist) : ''}</p>
    <form id="fq"><input class="inp" name="q" value="${esc(cleanName(t.fileName || '') || cleanName(t.artist + ' ' + t.title))}" placeholder="Артист и название"></form>
    <ul class="results" id="fr"><li style="color:var(--mist)">Ищу…</li></ul>
    <label>Или впиши сам</label><form id="fm" class="fixform"><input class="inp" name="a" placeholder="Артист" aria-label="Артист" value="${esc(t.artist)}">
    <input class="inp" name="t" placeholder="Название" aria-label="Название" value="${esc(t.title)}" required><input class="inp" name="al" placeholder="Альбом" aria-label="Альбом" value="${esc(t.album || '')}"><button class="btn">Сохранить</button></form>`);
  let res = [], asked = 0;
  const search = async q => {
    $('#fr', d).innerHTML = '<li style="color:var(--mist)">Ищу…</li>';
    // Deezer отвечает сразу, iTunes медленнее: его находки дописываем снизу, чтобы список не прыгал под пальцем
    const n = ++asked, seen = new Set(), dur = t.duration || t.bounds?.d || 0; let left = 2, failed = 0;
    res = [];
    const add = list => {
      if (n !== asked || !d.isConnected) return;
      left--; if (!list) failed++;
      const more = (list || []).map(c => ({ c, s: scoreCandidate(q, c, dur) })).sort((x, y) => y.s - x.s).map(x => x.c).filter(c => { const k = [normKey(c.artist), c.title.toLowerCase(), albumKeyOf(c.album)].join('|'); return !seen.has(k) && seen.add(k); }), box = $('#fr', d);
      if (more.length) { if (!res.length) box.innerHTML = ''; box.insertAdjacentHTML('beforeend', found(more, res.length)); res.push(...more); }
      else if (!left && !res.length) box.innerHTML = failed === 2 ? '<li class="err">Поиск не ответил. Проверь интернет.</li>' : '<li style="color:var(--mist)">Ничего не нашлось. Попробуй короче: только артист или только название.</li>';
    };
    searchDeezer(q, 20).then(add, () => add(null)); searchItunes(q, 15).then(add, () => add(null));
  };
  const found = (list, from) => list.map((r, i) => `<li><img src="${esc(r.art || '')}" alt=""><span><b>${esc(r.title)}</b><small>${esc(r.artist)}${r.album ? ' — ' + esc(r.album) : ''}, ${fmt(r.duration)}</small></span>
      ${r.preview ? `<button class="ib" data-pv="${from + i}" title="Послушать 30 секунд"><svg><use href="#i-play"/></svg></button>` : '<span></span>'}<button class="btn" data-pick="${from + i}">Это он</button></li>`).join('');
  $('#fq', d).onsubmit = e => { e.preventDefault(); search(e.target.q.value.trim()); };
  $('#fm', d).onsubmit = async e => {
    e.preventDefault(); stopPreview(); closeLayer();
    const album = e.target.al.value.trim(); // поле альбома не тронули — он мог остаться от прежней, неверной песни: пусть Mix найдёт сам
    await acceptFix(t, { title: e.target.t.value.trim(), artist: e.target.a.value.trim(), album, typed: album !== (t.album || ''), source: 'manual', score: 1 });
    libChanged(); render(); toast('Сохранено');
  };
  $('#fr', d).onclick = async e => {
    const pv = e.target.closest('[data-pv]'), pk = e.target.closest('[data-pick]');
    if (pv) {
      const r = res[pv.dataset.pv], playing = previewEl && !previewEl.paused && previewEl.dataset.i === pv.dataset.pv;
      stopPreview(); $$('[data-pv]', d).forEach(b => b.innerHTML = '<svg><use href="#i-play"/></svg>');
      if (!playing) { stopPreview(); previewEl = new Audio(r.preview); previewEl.dataset.i = pv.dataset.pv; previewEl.volume = .7; previewEl.play().catch(() => {}); pv.innerHTML = '<svg><use href="#i-pause"/></svg>'; }
    } else if (pk) {
      stopPreview(); closeLayer();
      await acceptFix(t, { ...res[pk.dataset.pick], source: 'manual', score: 1 });
      libChanged(); render(); toast('Сохранено');
    }
  };
  new MutationObserver((_, o) => { if (!d.isConnected) { stopPreview(); o.disconnect(); } }).observe(layer, { childList: true });
  search($('#fq input', d).value);
}

// ---------- запись исправлений в канал ----------
const chan = { running: false, done: 0, total: 0, error: '' };
async function makeThumb(blob) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas'); c.width = c.height = 320;
  const s = Math.min(bmp.width, bmp.height);
  c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 320, 320); bmp.close?.();
  return new Promise(r => c.toBlob(r, 'image/jpeg', .86));
}
async function chanQueue() {
  if (chan.running || !tgCfg?.chatId) return;
  if (!settings.chanVerified && settings.chanCanary) { renderTgCard(); return; }
  Object.assign(chan, { running: true, error: '' });
  renderTgCard();
  try {
    const tg = await ensureTg(), entity = await resolveChat(tg);
    const later = new Set(); // эти посты в этот раз не получились — не мешаем остальным
    for (;;) {
      // только посты выбранного сейчас канала: номера сообщений в разных каналах совпадают
      const pending = [...tracks.values()].filter(x => x.chanPending && x.conf && x.artChecked && inCurrentChat(x) && !later.has(x.id));
      chan.total = chan.done + pending.length;
      const t = pending[0]; if (!t) break;
      renderTgCard();
      try {
        const blob = await db.get('blobs', t.id);
        if (!blob) { later.add(t.id); continue; } // файл ещё не скачан: исправление остаётся в очереди
        const cover = t.cover ? await db.get('covers', t.id) : null;
        const ext = t.fileName?.match(/\.\w{2,4}$/)?.[0] || (/mp4|m4a|aac/.test(t.mime || '') ? '.m4a' : '.mp3');
        const fileName = `${t.artist ? t.artist + ' - ' : ''}${t.title}${ext}`.replace(/[\\/:*?"<>|]/g, '');
        const thumb = cover ? await makeThumb(cover).catch(() => null) : null;
        await tg.editAudio(entity, t.msgId, { blob, fileName, mime: t.mime || blob.type || 'audio/mpeg', title: t.title, performer: t.artist, duration: t.duration || t.bounds?.d, thumb });
        t.fileName = fileName; tgItems.delete(t.id);
        t.chanPending = false; await saveTrack(t);
        chan.done++;
        // Самый первый пост — проба: человек смотрит на него в канале, и только потом идут остальные
        if (!settings.chanVerified) { settings.chanCanary = t.title; saveSettings(); break; }
      } catch (e) {
        const m = e.errorMessage || e.message || '';
        console.warn('channel edit', t.title, m);
        if (/MESSAGE_NOT_MODIFIED/.test(m)) { t.chanPending = false; await saveTrack(t); continue; }
        if (/ADMIN_REQUIRED|WRITE_FORBIDDEN|EDIT_FORBIDDEN/.test(m)) {
          chan.error = 'Нет прав редактировать посты в этом канале. Исправления сохранены только в Mix';
          for (const x of tracks.values()) if (x.chanPending && inCurrentChat(x)) { x.chanPending = false; saveTrack(x); }
          break;
        }
        if (/NOT_EDITABLE_POST|AUTHOR_REQUIRED|MESSAGE_ID_INVALID|EDIT_TIME_EXPIRED/.test(m)) {
          // этот пост нельзя править (пересланный, чужой, удалён); название останется исправленным только в Mix
          t.chanPending = false; await saveTrack(t);
          chan.skipped = (chan.skipped || 0) + 1;
          chan.error = `Постов, которые нельзя исправить в канале: ${chan.skipped}. В Mix названия верные`;
          continue;
        }
        if (e instanceof TypeError || /FLOOD|disconnect|Not connected|TIMEOUT/i.test(m) || !navigator.onLine) { chan.error = 'Telegram просит подождать, продолжу позже'; break; }
        later.add(t.id);
        chan.error = 'Часть постов обновить не вышло, попробую при следующем запуске';
      }
    }
  } catch { chan.error = 'Нет связи с Telegram, канал обновлю позже'; }
  finally { chan.running = false; renderTgCard(); }
}

// ---------- текст песни ----------
let lyricsOn = false, lyr = null, lyrFor = null, lyrLine = -1, lyLines = [], lySpans = null;
const lyView = lyricScroller($('#lyrics'), $('#lyBack'), { busy: () => !!layer.firstElementChild || !!String(getSelection()) });
const LY_V = 5, lyDur = t => t.duration || t.bounds?.d || 0; // LY_V растёт, когда подбор текста стал точнее: сохранённые тексты Mix подберёт заново
const lyNeed = t => t.artist ? 2 : 3; // в версии 3 изменился только подбор для песен без артиста: раньше им доставался текст любой песни с тем же названием
// К новым песням тексты появляются в первые дни, поэтому про недавно добавленные спрашиваем чаще
const justAdded = t => Date.now() - (t.addedAt || 0) < 30 * 864e5;
// Сохранённый текст пора спросить ещё раз: подобран по-старому или под другую длину, либо без таймкодов, а с тех пор их могли добавить
function lyStale(d, t) {
  if ((d.v || 0) < lyNeed(t) || lyDur(t) && Math.abs((d.dur || 0) - lyDur(t)) > 2) return true;
  if (!d.synced && !d.instrumental && (d.v || 0) < 5) return true; // в версии 5 имя артиста берём и из названия файла, а текст без времени не показываем: у кого времени не было, спросим сразу
  return !d.synced && !d.instrumental && Date.now() - (d.at || 0) > (d.partial ? 10 * 60e3 : justAdded(t) ? 3 * 36e5 : 4 * 864e5);
}
const lyWords = d => d?.synced ? d.synced.map(l => l.text).join('\n') : d?.plain || '';
async function loadLyrics(force) {
  const t = engine.track; if (!t) return;
  if (!force && lyrFor === t.id) return;
  lyrFor = t.id; lyr = null; paintLyrics('loading');
  const key = 'ly:' + t.id, sig = t.title + '|' + t.artist, here = () => lyrFor === t.id && t.title + '|' + t.artist === sig;
  const saved = await db.get('kv', key), old = saved?.sig === sig && (t.artist || saved.v >= 3) ? saved : null;
  if (!here()) return;
  if (old) { lyr = old; paintLyrics(); if (!navigator.onLine || !lyStale(old, t)) return; } // старый текст виден сразу, новый заменит его, когда найдётся
  else if (!navigator.onLine) { paintLyrics('offline'); lyrFor = null; return; }
  await new Promise(r => setTimeout(r, 400)); if (!here()) return; // быстро листают — лишних запросов не шлём
  let data;
  try { data = { sig, v: LY_V, at: Date.now(), dur: lyDur(t), ...await findLyrics({ title: t.title, artist: t.artist, duration: lyDur(t) }) }; }
  catch { if (!old && here()) { paintLyrics('error'); lyrFor = null; } return; } // null: при следующем открытии попробуем ещё раз
  if (old && data.partial && !data.synced) return; // сервис ответил не полностью: хуже, чем было, не делаем
  if (old && data.none && lyWords(old)) data = { ...old, v: LY_V, at: data.at, dur: data.dur }; // раньше текст был, а теперь не нашёлся: оставляем прежний
  const changed = !old || lyWords(old) !== lyWords(data) || JSON.stringify(old.synced) !== JSON.stringify(data.synced);
  if (saved && lyWords(saved) !== lyWords(data)) for (const to of ['ru', 'en']) await db.del('kv', 'tr2:' + to + ':' + t.id).catch(() => {}); // перевод хранится по номерам строк
  await db.put('kv', key, data).catch(() => {});
  if (!here()) return;
  lyr = data; if (changed || old.none) { peekLine = -4; paintLyrics(); } // -4: строки под обложкой тоже перерисовать
}
const lySrc = () => lyr?.from === 'lastwave' ? 'Текст: <a href="https://clashgram.org" target="_blank" rel="noopener">Lastwave Lyrics</a>' : 'Текст: LRCLIB';
function paintLyrics(state) {
  const el = $('#lyrics'), msg = s => `<div class="msg">${s}</div>`;
  lyrLine = -1; lySpans = null;
  if (state === 'loading') el.innerHTML = msg('Ищу текст…');
  else if (state === 'offline') el.innerHTML = msg('Текст загрузится, когда появится интернет.');
  else if (state === 'error') el.innerHTML = msg('Сервис текстов сейчас не отвечает. Попробуй чуть позже.');
  else if (!lyr || lyr.none) el.innerHTML = msg(engine.track && justAdded(engine.track) ? 'Текста этой песни пока нет в базе. Mix проверит ещё раз сам.' : 'Текста этой песни пока нет в базе.');
  else if (lyr.instrumental) el.innerHTML = msg('Это инструментальный трек, слов нет.');
  else if (!lyr.synced) el.innerHTML = msg('Текста с привязкой ко времени для этой песни пока нет. Mix проверит ещё раз сам.');
  else el.innerHTML = lyr.synced.map((l, i) => `<p data-t="${l.t}"${l.text ? '' : ' class="gap"'}>${l.text ? esc(l.text) : '•••'}</p>`).join('') + '<div class="src">Удерживай строчку, чтобы добавить её в профиль. ' + lySrc() + '</div>';
  lyLines = [...el.querySelectorAll('p')];
  lyView.reset();
  addTranslation();
}
// перевод под каждой строкой, если включён в настройках
let trFor = '';
async function addTranslation() {
  const to = settings.lyTrans, t = engine.track; if (!to || !t || !lyr || !lyr.synced) return;
  const ps = [...$('#lyrics').querySelectorAll('p')], src = lyr.synced.map(l => l.text);
  const { translateLines, alreadyIn, cleanSaved } = await import('./translate.js');
  // переводим построчно: в смешанных песнях (русский рэп с английскими строками) пропускаем только строки на нужном языке
  const need = src.map(l => l && /[a-zа-яё]/i.test(l) && !alreadyIn([l], to) ? l : '');
  if (!need.some(Boolean)) return;
  const key = 'tr2:' + to + ':' + t.id; trFor = key;
  let tr = await db.get('kv', key).catch(() => null); if (!cleanSaved(tr)) tr = null;
  if (!tr) { try { tr = await translateLines(need, to); await db.put('kv', key, tr); } catch (e) { if (trFor === key) toast(e.message === 'limit' ? 'Лимит бесплатного перевода на сегодня исчерпан' : 'Перевод сейчас недоступен'); return; } }
  if (trFor !== key || engine.track?.id !== t.id) return;
  ps.forEach((p, i) => { if (tr[i] && tr[i] !== src[i]) p.insertAdjacentHTML('beforeend', `<small class="tr">${esc(tr[i])}</small>`); });
  lyView.refresh();
}
// время каждого слова: из расширенного LRC, иначе равномерно по длине слов между строками
function wordTimes(lines, i) {
  const l = lines[i]; if (l.words) return l.words;
  if (!l.text) { const end = lines[i + 1]?.t ?? l.t + 3; return [0, 1, 2].map(k => ({ t: l.t + (end - l.t) * k / 3, w: '•' })); }
  const ws = l.text.split(/\s+/).filter(Boolean), end = Math.min(lines[i + 1]?.t ?? l.t + 4, l.t + Math.max(2, ws.length * .55));
  const tot = ws.reduce((a, w) => a + w.length + 2, 0); let acc = 0;
  return ws.map(w => { const t = l.t + (end - l.t) * acc / tot; acc += w.length + 2; return { t, w }; });
}
function tickLyrics(pos) {
  paintPeek(pos);
  if (!lyricsOn || !lyr?.synced) return;
  const lines = lyr.synced;
  let i = -1; for (let k = 0; k < lines.length && lines[k].t <= pos + .25; k++) i = k;
  const sing = () => { if (lySpans) for (const x of lySpans) x.classList.toggle('sung', +x.dataset.w <= pos + .1); };
  if (i === lyrLine) { sing(); return; }
  lyrLine = i;
  const ps = lyLines;
  ps.forEach((p, k) => { p.classList.toggle('now', k === i); p.classList.toggle('past', k < i); });
  if (i >= 0 && ps[i] && !ps[i].querySelector('i[data-w]') && !whoSings(lines[i].text)) ps[i].innerHTML = wordTimes(lines, i).map(x => `<i data-w="${x.t}">${esc(x.w)}</i>`).join(' ') + (ps[i].querySelector('small.tr')?.outerHTML || '');
  lySpans = ps[i]?.querySelectorAll('i[data-w]'); sing();
  lyView.advance();
}
let peekLine = -2;
function whoSings(text) {
  const t = engine.track, m = /^\s*[\[(]?([^\]):]{2,30})[\])]?\s*[:\-\u2014]\s+(.+)$/.exec(text || '');
  if (!t || !m) return null;
  const names = (creditIndex().get(t.id) || []).map(p => p.name || '').concat(String(t.artist || '').split(/,|&|feat\.?|ft\.?/i)).map(x => x.trim().toLowerCase()).filter(Boolean);
  const who = m[1].trim();
  return names.includes(who.toLowerCase()) ? { who, line: m[2] } : null;
}
let peekWho = '';
function paintPeek(pos) {
  const el = $('#lyPeek'); if (!el) return;
  const mine = lyrFor === engine.track?.id;
  const L = lyr?.synced && mine ? lyr.synced.filter(l => l.text) : null;
  if (!L || !L.length) { if (peekLine !== -2) { peekLine = -2; nowEl.firstChild.textContent = ''; el.innerHTML = ''; el.hidden = true; } return; }
  let i = -1; for (let k = 0; k < L.length && L[k].t <= pos + .25; k++) i = k;
  if (i === peekLine) return; peekLine = i; el.hidden = false;
  const txt = k => { const w = whoSings(L[k].text); if (w) { if (k === i) peekWho = w.who; return w.line; } return L[k].text; };
  nowEl.firstChild.textContent = i >= 0 ? txt(i) : '';
  if (i >= 0) { const w = whoSings(L[i].text); peekWho = w ? w.who : peekWho; }
  const ln = k => L[k] ? `<p data-t="${L[k].t}">${esc(txt(k))}</p>` : '<p>&nbsp;</p>';
  el.innerHTML = `${peekWho ? `<small class="lywho">${esc(peekWho)}</small>` : ''}${ln(i - 1)}<p class="now" data-t="${L[Math.max(i, 0)].t}">${i >= 0 ? esc(txt(i)) : '♪'}</p>${ln(i + 1)}`;
}
function setLyrics(on) {
  lyricsOn = on;
  $('#full').classList.toggle('ly', on);
  $('#lyrics').hidden = !on;
  for (const b of $$('[data-act=lyrics]')) b.classList.toggle('on', on);
  if (on) { $('#full').classList.add('open'); loadLyrics(); }
}
$('#lyrics').addEventListener('click', e => { if (String(getSelection())) return; const p = e.target.closest('p[data-t]'); if (p) { engine.seek(+p.dataset.t); lyView.follow(); } });
$('#lyPeek').addEventListener('click', e => { e.stopPropagation(); setLyrics(true); });
$('#full').addEventListener('click', e => { if (String(getSelection())) return; if (lyricsOn && !e.target.closest('button, a, input, select, #lyrics, #lyPeek, [data-seek], .prog, .pwave, .dialog')) setLyrics(false); });

// ---------- профиль: цитаты, тир-листы, друзья ----------
// Профиль лежит в mix-library.json в канале. Друг, у которого есть доступ к твоему каналу, читает этот же файл.
const TIERS = ['S', 'A', 'B', 'C', 'D'];
const emptyTiers = () => Object.fromEntries(TIERS.map(k => [k, []]));
function prof() {
  const p = lib.profile ||= {};
  p.quotes ||= []; p.tiers ||= {}; p.tiers.tracks ||= emptyTiers(); p.tiers.albums ||= emptyTiers();
  return p;
}
const saveProfile = () => { prof().at = Date.now(); saveLib(); };
const trackName = t => t ? `${t.artist || '?'} — ${t.title || '?'}` : '';
const normName = s => norm2(String(s || '')).replace(/\s+/g, ' ');
// Альбомы в тир-листе записаны ключами. Ключ меняется вместе с названием альбома, поэтому место в ряду переносим за ним
const tierAlbums = () => { const a = lib.profile?.tiers?.albums; return a && TIERS.some(k => a[k]?.length) ? a : null; };
function swapTierAlbum(from, to) {
  const a = tierAlbums(); let hit = false; if (!a || from === to) return false;
  for (const k of TIERS) { const i = (a[k] || []).indexOf(from); if (i < 0) continue; hit = true; if (to && !TIERS.some(q => a[q]?.includes(to))) a[k][i] = to; else a[k].splice(i, 1); }
  return hit;
}
function keepTierAlbum(key, t) { // альбом трека t сменил имя; если старого больше нет, его место занимает новый
  if (!albumByKey(key) && swapTierAlbum(key, allAlbums().find(g => g.ids.includes(t.id))?.key)) saveProfile();
}
function renewTierKeys() { // ключи старого вида («i123», «nкино|группа крови») → нынешние
  const a = tierAlbums(), groups = allAlbums(); let hit = false;
  if (a) for (const key of TIERS.flatMap(k => a[k] || [])) { const g = findAlbum(groups, key); if (g && g.key !== key) hit = swapTierAlbum(key, g.key) || hit; }
  if (hit) saveLib();
}
// Трек друга ищем у себя по «Исполнитель — Название»
function localByName(name) { const n = normName(name); if (!n) return null; for (const t of tracks.values()) if (normName(trackName(t)) === n) return t; return null; }
function profileDoc() {
  const p = prof(), names = {};
  const code = id => { const c = codeOf(id); const t = tracks.get(id); if (t) names[c] = trackName(t); return c; };
  const albums = {}; for (const k of TIERS) for (const a of p.tiers.albums[k]) { const g = albumByKey(a); if (g) albums[a] = `${g.artist} — ${g.name}`; }
  // favA/favT — выбранное вручную, showA/showT — то, что видит друг (вместе с автоподбором)
  return { name: p.name || '', bio: p.bio || '', avatar: p.avatar || '', banner: p.banner || '', hue: p.hue ?? null, order: pfOrder(p), hide: p.hide || [], at: p.at || 0,
    favA: p.favA || [], favT: (p.favT || []).map(code), showA: pfArtists(p).map(a => a.name), showT: pfTracks(p).map(t => code(t.id)),
    quotes: p.quotes.map(q => ({ ...q, id: code(q.id) })),
    tiers: { tracks: Object.fromEntries(TIERS.map(k => [k, p.tiers.tracks[k].map(code)])), albums: p.tiers.albums },
    names, albums };
}
// Блоки профиля: порядок и видимость выбирает хозяин
const PF_BLOCKS = { artists: 'Любимые артисты', tracks: 'Любимая музыка', quotes: 'Цитаты', tierT: 'Тир-лист треков', tierA: 'Тир-лист альбомов' };
const PF_HUES = [350, 22, 46, 140, 185, 220, 270, 318];
const pfList = x => (Array.isArray(x) ? x : []).filter((k, i, a) => Object.hasOwn(PF_BLOCKS, k) && a.indexOf(k) === i);
const pfOrder = p => { const o = pfList(p.order); return [...o, ...Object.keys(PF_BLOCKS).filter(k => !o.includes(k))]; };
const pfHide = p => pfList(p.hide);
const safeHue = h => PF_HUES.includes(h) ? h : null;
const everyListen = () => [...lib.listens, ...Object.entries(waveFx).filter(([k, v]) => k.startsWith('listens:') && k !== 'listens:' + deviceId && Array.isArray(v)).flatMap(([, v]) => v)];
// Все артисты библиотеки: сколько слушал, сколько треков и чья обложка
function artistStats() {
  const m = new Map(), idx = creditIndex(), sec = {};
  for (const l of everyListen()) sec[l.id] = (sec[l.id] || 0) + (l.played || 0);
  for (const t of tracks.values()) { const p = idx.get(t.id)?.[0]; if (!p || t.source === 'preview') continue;
    const g = m.get(p.key) || m.set(p.key, { key: p.key, name: p.name, n: 0, sec: 0, t: null }).get(p.key);
    g.n++; g.sec += sec[t.id] || 0; if (!g.t || (!g.t.cover && t.cover)) g.t = t; }
  return [...m.values()].sort((a, b) => b.sec - a.sec || b.n - a.n || ru(a.name, b.name));
}
function pfArtists(p) {
  const all = artistStats(); if (!p.favA?.length) return all.slice(0, 6);
  return p.favA.map(n => all.find(a => normName(a.name) === normName(n)) || { name: n, t: null });
}
function pfTracks(p) {
  if (p.favT?.length) return p.favT.map(id => tracks.get(id)).filter(Boolean);
  const n = {}; for (const l of everyListen()) n[l.id] = (n[l.id] || 0) + 1;
  return [...tracks.values()].filter(t => t.source !== 'preview' && (lib.likes.has(t.id) || n[t.id])).sort((a, b) => lib.likes.has(b.id) - lib.likes.has(a.id) || (n[b.id] || 0) - (n[a.id] || 0)).slice(0, 8);
}
function takeProfile(d) {
  if (!d || !(d.at > (prof().at || 0))) return false;
  const id = c => idOf(/^\d+$/.test(c) ? +c : c);
  lib.profile = { name: d.name || '', bio: d.bio || '', avatar: safeAva(d.avatar), banner: safeAva(d.banner), hue: safeHue(d.hue), order: pfOrder(d), hide: pfHide(d), favA: (d.favA || []).map(String), favT: (d.favT || []).map(id), at: d.at,
    quotes: (d.quotes || []).map(q => ({ ...q, id: id(q.id) })),
    tiers: { tracks: Object.fromEntries(TIERS.map(k => [k, (d.tiers?.tracks?.[k] || []).map(id)])), albums: { ...emptyTiers(), ...(d.tiers?.albums || {}) } } };
  return true;
}

// Карточки: свой профиль берёт треки из библиотеки, профиль друга — по названиям из его файла
function profCtx(friend) {
  if (!friend) return { mine: true, track: id => tracks.get(id), tname: id => trackName(tracks.get(id)), album: k => { const g = albumByKey(k); return g && { name: g.name, artist: g.artist, t: tracks.get(g.ids[0]) }; } };
  const d = friend.doc, p = d.profile || {}, names = { ...(d.names || {}), ...(p.names || {}) };
  return { mine: false, track: c => localByName(names[c]), tname: c => names[c] || '',
    album: k => { const n = (p.albums || {})[k]; if (!n) return null; const [artist, name] = n.split(' — '); const t = localByName(n) || [...tracks.values()].find(x => normName(x.album) === normName(name) && normName(x.artist).includes(normName(artist))); return { name: name || n, artist: artist || '', t }; } };
}
const miniCov = (t, label) => t ? coverHTML(t) : `<span class="cov" style="--ch:${hash(label || '?')}">${esc((label || '?').trim()[0]?.toUpperCase() || '?')}</span>`;

function quotesHTML(list, cx) {
  if (!list.length) return cx.mine ? '<p class="pfnote">Открой текст песни в большом плеере и удерживай строчку (на компьютере — правая кнопка), чтобы она появилась здесь.</p>' : '<p class="pfnote">Цитат пока нет</p>';
  return `<div class="pfquotes">${list.map((q, i) => { const t = cx.track(q.id), nm = cx.tname(q.id) || q.name || '';
    return `<div class="pfquote" data-quote="${i}" role="button" tabindex="0">${miniCov(t, nm)}<div><p>«${esc(q.text)}»</p>${q.note ? `<small class="pfqnote">${esc(q.note)}</small>` : ''}<small>${esc(nm)}</small></div>${cx.mine ? `<button class="pfx" data-qdel="${i}" title="Убрать">×</button>` : ''}</div>`; }).join('')}</div>`;
}
function tiersHTML(kind, tiers, cx) {
  return `<div class="pftiers">${TIERS.map(k => `<div class="pftier"><span class="pfrank r${k}">${k}</span><div class="pfitems">${(tiers[k] || []).map((x, i) => {
    if (kind === 'tracks') { const t = cx.track(x), nm = cx.tname(x); return `<button class="pfitem" data-tier="tracks:${k}:${i}" title="${esc(nm)}">${miniCov(t, nm)}<span>${esc(t?.title || nm.split(' — ')[1] || nm)}</span></button>`; }
    const a = cx.album(x); return a ? `<button class="pfitem" data-tier="albums:${k}:${i}" title="${esc(a.artist + ' — ' + a.name)}">${miniCov(a.t, a.name)}<span>${esc(a.name)}</span></button>` : '';
  }).join('')}${cx.mine ? `<button class="pfadd" data-tieradd="${kind}:${k}" title="Добавить">+</button>` : ''}</div></div>`).join('')}</div>`;
}
function safeAva(a) { a = String(a || ''); const m = a.match(new RegExp('^data:image.(jpeg|png|webp);base64,[A-Za-z0-9+=\\u002f]+$')); return m && a.length < 200000 ? a : ''; }
const avaHTML = (p, name, cls) => safeAva(p.avatar) ? `<img class="pfava ${cls}" src="${safeAva(p.avatar)}" alt="">` : `<span class="pfava ${cls}" style="--ch:${hash(name)}">${esc((name || '?')[0].toUpperCase())}</span>`;
function pfArtistsHTML(p, cx) {
  const list = cx.mine ? pfArtists(p) : (p.showA || []).map(name => ({ name, ...artistStats().find(a => normName(a.name) === normName(name)) }));
  if (!list.length) return `<p class="pfnote">${cx.mine ? 'Появятся, когда послушаешь музыку.' : 'Пока пусто'}</p>`;
  return `<div class="pfarts">${list.map(a => `<button class="pfart" data-view="${a.key ? 'artist:' + esc(a.key) : 'webartist:' + esc(encodeURIComponent(a.name))}">${miniCov(a.t, a.name)}<span>${esc(a.name)}</span></button>`).join('')}</div>`;
}
function pfTracksHTML(p, cx) {
  const list = cx.mine ? pfTracks(p).map(t => [t, trackName(t)]) : (p.showT || []).map(c => [cx.track(c), cx.tname(c)]).filter(x => x[1]);
  if (!list.length) return `<p class="pfnote">${cx.mine ? 'Поставь сердечко любимым трекам, и они появятся здесь.' : 'Пока пусто'}</p>`;
  return `<ol class="toplist pflikes">${list.map(([t, nm]) => `<li${t ? ` data-play="${esc(t.id)}"` : ''}>${miniCov(t, nm)}<span class="ttl"><span class="t">${esc(t?.title || nm.split(' — ')[1] || nm)}</span><span class="a">${esc(t?.artist || nm.split(' — ')[0])}${t ? '' : ' · нет у тебя'}</span></span></li>`).join('')}</ol>`;
}
// Баннер: своя картинка, а без неё — ряд обложек любимой музыки
function bannerHTML(p, cx) {
  const own = safeAva(p.banner), ts = own ? [] : (cx.mine ? pfTracks(p) : (p.showT || []).map(cx.track)).filter(t => t?.cover || t?.art).slice(0, 6);
  return `<div class="pfban${own ? ' own' : ''}">${own ? `<img src="${own}" alt="">` : ts.map(t => coverHTML(t)).join('')}${cx.mine ? `<button class="btn" data-act="pfBanner">${own ? 'Сменить баннер' : 'Поставить баннер'}</button>` : ''}</div>`;
}
// Насколько похожи вкусы. d — файл друга; у профиля по ссылке есть только его любимые артисты, поэтому там без процента
function matchHTML(p, d) {
  const nameArt = n => String(n).split(' — ')[0], names = d?.names || {};
  const me = artistWeights({ listens: everyListen(), likes: [...lib.likes].map(id => tracks.get(id)?.artist).filter(Boolean), shown: d ? prof().favA || [] : pfArtists(prof()).map(a => a.name) });
  const he = artistWeights({ listens: Object.values(d?.listens || {}).flatMap(v => Array.isArray(v) ? v : []), likes: (d?.likes || []).map(c => names[c]).filter(Boolean).map(nameArt), shown: p.showA || [] });
  const m = matchTaste(me, he), pct = d ? m.percent : null;
  if (pct == null && !m.common.length) return '';
  const st = artistStats(), list = m.common.slice(0, 8).map(c => ({ ...c, t: st.find(a => a.key === c.key)?.t }));
  return `<section class="pfmatch"><div class="sechead"><div><b>${pct == null ? 'Общие артисты' : `Совпадение ${pct}%`}</b>${pct == null ? '' : `<small>${list.length ? 'Вы оба слушаете' : 'Общих артистов пока нет'}</small>`}</div></div>${pct == null ? '' : `<div class="pfbar"><i style="width:${pct}%"></i></div>`}${list.length ? `<div class="pfarts">${list.map(a => `<button class="pfart" data-view="${st.some(x => x.key === a.key) ? 'artist:' + esc(a.key) : 'webartist:' + esc(encodeURIComponent(a.name))}">${miniCov(a.t, a.name)}<span>${esc(a.name)}</span></button>`).join('')}</div>` : ''}</section>`;
}
function profileHTML(p, cx, extra = '') {
  const name = p.name || (cx.mine ? 'Мой профиль' : 'Друг'), hue = safeHue(p.hue), hide = pfHide(p);
  const body = { artists: () => pfArtistsHTML(p, cx), tracks: () => pfTracksHTML(p, cx), quotes: () => quotesHTML(p.quotes || [], cx), tierT: () => tiersHTML('tracks', p.tiers?.tracks || {}, cx), tierA: () => tiersHTML('albums', p.tiers?.albums || {}, cx) };
  const pick = k => cx.mine && (k === 'artists' || k === 'tracks') ? `<button class="btn" data-act="pfFav:${k}">Выбрать</button>` : cx.mine && (k === 'tierT' || k === 'tierA') && TIERS.some(r => p.tiers[k === 'tierT' ? 'tracks' : 'albums'][r].length) ? `<button class="btn" data-act="pfTier:${k === 'tierT' ? 'tracks' : 'albums'}">Картинка</button>` : '';
  return `<li class="pf${hue == null ? '' : ' tint'}"${hue == null ? '' : ` style="--pfh:${hue}"`}>${bannerHTML(p, cx)}<div class="pfhead">${cx.mine ? `<button class="pfavabtn" data-act="pfAva" title="Сменить аватарку">${avaHTML(p, name, '')}<span>Фото</span></button>` : avaHTML(p, name, '')}<div class="pfwho"><h2>${esc(name)}</h2>${p.bio ? `<p>${esc(p.bio)}</p>` : ''}</div></div>
    ${cx.mine ? '<div class="pfacts"><button class="btn primary" data-act="pfShare">Поделиться</button><button class="btn" data-act="pfEdit">Изменить</button><button class="btn" data-act="pfLook">Оформление</button></div>' : cx.match || ''}
    ${pfOrder(p).filter(k => !hide.includes(k)).map(k => `<section><div class="sechead"><div><b>${PF_BLOCKS[k]}</b></div>${pick(k)}</div>${body[k]()}</section>`).join('')}${extra}</li>`;
}
let pfCx = null, pfData = null;
function renderProfile() {
  const p = prof(); pfCx = profCtx(null); pfData = p;
  $('#viewTitle').firstChild.textContent = 'Профиль'; $('#viewSub').textContent = '';
  $('#empty').hidden = true; $('#playAll').hidden = true;
  const fr = settings.friends || [];
  const friends = `<section><div class="sechead"><div><b>Друзья</b></div></div><div class="pffriends">${fr.map(f => `<button class="pffriend" data-view="friend:${esc(f.id)}">${avaHTML(friendDocs.get(f.id)?.doc?.profile || {}, f.title, 'sm')}<span>${esc(f.title)}</span></button>`).join('')}<button class="pffriend add" data-act="pfFriend"><span class="pfava sm">+</span><span>Добавить друга</span></button></div>
    <p class="pfnote">Друг виден здесь, если у тебя есть доступ к его каналу с музыкой в Telegram. Твой профиль друзья видят так же — через твой канал.</p></section>`;
  $('#rows').innerHTML = profileHTML(p, pfCx, friends); hydrateIn($('#rows'));
}
const friendDocs = new Map();
async function loadFriend(f, force) {
  if (!force && friendDocs.has(f.id)) return friendDocs.get(f.id);
  const cached = await db.get('kv', 'friend:' + f.id); if (cached && !force) friendDocs.set(f.id, cached);
  try {
    const tg = await ensureTg(), ent = await tg.peer(f.id), item = await tg.findChannelDoc(ent, LIB_FILE);
    if (!item) throw new Error('В канале друга нет файла Mix. Пусть друг откроет Mix хотя бы раз');
    const doc = JSON.parse(await tg.downloadSyncDoc(item)); if (doc?.app !== 'mix-library') throw new Error('Файл Mix не читается');
    const r = { doc, at: Date.now() }; friendDocs.set(f.id, r); db.put('kv', 'friend:' + f.id, r); return r;
  } catch (e) { if (cached) return cached; throw e; }
}
async function renderFriend(fid) {
  if (fid === 'link') { // профиль, открытый по ссылке: всё лежит в самой ссылке
    if (!sharedPf) { view = 'all'; return render(); }
    $('#viewTitle').firstChild.textContent = 'Профиль'; $('#viewSub').textContent = ''; $('#empty').hidden = true; $('#playAll').hidden = true;
    pfCx = profCtx({ doc: { profile: sharedPf } }); pfData = sharedPf; pfCx.match = matchHTML(sharedPf);
    $('#rows').innerHTML = profileHTML(sharedPf, pfCx, '<p class="pfnote">Это профиль по ссылке. Свой можно собрать в разделе «Профиль».</p><button class="btn" data-view="profile">Мой профиль</button>'); hydrateIn($('#rows')); return;
  }
  const f = (settings.friends || []).find(x => x.id === fid); if (!f) { view = 'profile'; return renderProfile(); }
  $('#viewTitle').firstChild.textContent = f.title; $('#viewSub').textContent = '';
  $('#empty').hidden = true; $('#playAll').hidden = true;
  let fr = friendDocs.get(fid);
  if (!fr) { $('#rows').innerHTML = '<li class="pf"><p class="pfnote">Загружаю профиль друга…</p></li>'; try { fr = await loadFriend(f); } catch (e) { if (view === 'friend:' + fid) $('#rows').innerHTML = `<li class="pf"><p class="pfnote">${esc(e.message || 'Нет связи с Telegram')}</p><button class="btn" data-act="pfUnfriend">Убрать из друзей</button></li>`; return; } }
  else if (Date.now() - fr.at > 5 * 60e3) loadFriend(f, true).then(() => { if (view === 'friend:' + fid) renderFriend(fid); }).catch(() => {});
  if (view !== 'friend:' + fid) return;
  const d = fr.doc, p = d.profile || {}, cx = profCtx(fr); pfCx = cx; pfData = p; cx.match = matchHTML(p, d);
  const names = d.names || {}, likes = (d.likes || []).map(c => names[c]).filter(Boolean).slice(-40).reverse();
  const top = new Map(); for (const v of Object.values(d.listens || {})) for (const l of v || []) if (l.at > Date.now() - 30 * 864e5 && l.artist) top.set(l.artist, (top.get(l.artist) || 0) + (l.played || 0));
  const ta = [...top].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const row = nm => { const t = localByName(nm); return `<li${t ? ` data-play="${esc(t.id)}"` : ''}>${miniCov(t, nm)}<span class="ttl"><span class="t">${esc(nm.split(' — ')[1] || nm)}</span><span class="a">${esc(nm.split(' — ')[0])}${t ? '' : ' · нет у тебя'}</span></span></li>`; };
  const extra = (ta.length ? `<section><div class="sechead"><div><b>Слушает за месяц</b></div></div><ol class="toplist">${ta.map(([a, s], i) => `<li><span class="num">${i + 1}</span><span class="ttl"><span class="t">${esc(a)}</span><span class="a">${Math.round(s / 60)} мин</span></span></li>`).join('')}</ol></section>` : '')
    + `<section><div class="sechead"><div><b>Любимое</b></div><small>${(d.likes || []).length}</small></div><ol class="toplist pflikes">${likes.map(row).join('') || '<p class="pfnote">Пусто</p>'}</ol></section>`
    + `<section><div class="sechead"><div><b>Плейлисты</b></div></div><div class="pffriends">${(d.playlists || []).map(pl => `<span class="pffriend"><span>${esc(pl.name)}</span><small>${tracksWord((pl.tracks || []).length)}</small></span>`).join('') || '<p class="pfnote">Нет</p>'}</div></section>`
    + `<button class="btn" data-act="pfUnfriend">Убрать из друзей</button>`;
  $('#rows').innerHTML = profileHTML(p, cx, extra); hydrateIn($('#rows'));
}

// Цитата: на экране только обложка и строчка, играет только эта строчка
let quoteStop = null;
async function playQuote(q, t) {
  const old = $('#quoteView'); old?.remove(); clearInterval(quoteStop);
  const el = document.createElement('div'); el.id = 'quoteView'; el.className = 'quoteview';
  el.innerHTML = `<div class="qvbg"></div><div class="qvbox">${t ? coverHTML(t, 'qvcov') : '<span class="qvcov"></span>'}<p>«${esc(q.text)}»</p><small>${esc(t ? trackName(t) : q.name || '')}</small>${t ? '' : '<small class="qvmiss">Этого трека нет в твоей библиотеке</small>'}<div class="qvacts">${t ? '<button class="btn" data-qv="again">Ещё раз</button>' : ''}<button class="btn" data-qv="close">Закрыть</button></div></div>`;
  document.body.append(el); hydrateIn(el, true);
  const img = $('img.qvcov', el); if (img) { const set = () => $('.qvbg', el).style.backgroundImage = `url("${img.src}")`; img.complete && img.src ? set() : img.addEventListener('load', set, { once: true }); }
  const close = () => { clearInterval(quoteStop); el.remove(); };
  const go = async () => {
    if (!t) return; clearInterval(quoteStop);
    const from = Math.max(0, (q.t ?? 0) - .15), to = q.t2 ?? (q.t != null ? q.t + 6 : 12);
    try { if (engine.track?.id === t.id) { engine.seek(from); if (engine.paused) await engine.resume(); } else await engine.play(t, { offset: from }); } catch { toast('Трек не открылся: проверь интернет'); return; }
    el.classList.add('on');
    quoteStop = setInterval(() => { if (engine.track?.id !== t.id || engine.position >= to) { clearInterval(quoteStop); el.classList.remove('on'); if (engine.track?.id === t.id && !engine.paused) engine.pause(); } }, 100);
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-qv]'); if (b?.dataset.qv === 'again') go(); else if (b?.dataset.qv === 'close' || e.target === el || e.target.classList.contains('qvbg')) close(); });
  go();
}
// Удерживать строчку текста (или правая кнопка) → цитата в профиль
function quoteFromLine(p) {
  const t = engine.track; if (!t || !p) return;
  const text = p.textContent.trim(); if (!text || text === '•••') return;
  let at = p.dataset.t != null ? +p.dataset.t : null, t2 = null;
  if (at != null) { let n = p.nextElementSibling; while (n && n.dataset.t == null) n = n.nextElementSibling; t2 = n ? +n.dataset.t : at + 6; }
  const d = modal(`<h2>Цитата в профиль</h2><p class="pfqprev">«${esc(text)}»</p><p class="pfnote">${esc(trackName(t))}</p><form><input class="inp" name="n" maxlength="120" placeholder="Подпись, необязательно"><div class="acts"><button type="button" class="btn" data-x>Отмена</button><button class="btn primary">В профиль</button></div></form>`);
  $('[data-x]', d).onclick = closeLayer;
  $('form', d).onsubmit = e => { e.preventDefault(); prof().quotes.unshift({ id: t.id, text, t: at, t2, note: $('input', d).value.trim(), at: Date.now() }); saveProfile(); closeLayer(); toast('Цитата в профиле'); if (view === 'profile') render(); };
}
{ const ly = $('#lyrics'); let hold = null, held = false, hx = 0, hy = 0;
  ly.addEventListener('pointerdown', e => { const p = e.target.closest('p'); if (!p || p.closest('.msg')) return; held = false; clearTimeout(hold); hold = setTimeout(() => { if (String(getSelection())) return; held = true; navigator.vibrate?.(15); quoteFromLine(p); }, 550); hx = e.clientX; hy = e.clientY; });
  ly.addEventListener('pointermove', e => { if (Math.abs(e.clientX - hx) + Math.abs(e.clientY - hy) > 6) clearTimeout(hold); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) ly.addEventListener(ev, () => clearTimeout(hold));
  ly.addEventListener('scroll', () => clearTimeout(hold), { passive: true });
  ly.addEventListener('click', e => { if (held) { held = false; e.stopImmediatePropagation(); } }, true);
  ly.addEventListener('contextmenu', e => { if (String(getSelection())) return; const p = e.target.closest('p'); if (p && !p.closest('.msg')) { e.preventDefault(); clearTimeout(hold); quoteFromLine(p); } }); }

// Тир-листы: «+» в ряду — выбрать трек или альбом; нажатие на карточку — переставить
function pickForTier(kind, rank) {
  const tiers = prof().tiers[kind], used = new Set(TIERS.flatMap(k => tiers[k]));
  const all = kind === 'tracks' ? [...tracks.values()].filter(t => !used.has(t.id)).sort((a, b) => (lib.likes.has(b.id) - lib.likes.has(a.id)) || trackName(a).localeCompare(trackName(b)))
    : albumGroups().filter(g => !used.has(g.key));
  const d = modal(`<h2>${kind === 'tracks' ? 'Трек' : 'Альбом'} в ряд ${rank}</h2><input class="inp" placeholder="Поиск" autocomplete="off"><ul class="chats pfpick"></ul>`);
  const paint = q => { const list = (q.trim() ? findIn(q, all, x => kind === 'tracks' ? trackName(x) : x.artist + ' ' + x.name) : all).slice(0, 60);
    $('ul', d).innerHTML = list.map(x => kind === 'tracks' ? `<li><button data-pick="${esc(x.id)}">${coverHTML(x, 'ava')}<span>${esc(x.title)}<small>${esc(x.artist)}${lib.likes.has(x.id) ? ' · ♥' : ''}</small></span></button></li>`
      : `<li><button data-pick="${esc(x.key)}">${coverHTML(tracks.get(x.ids[0]), 'ava')}<span>${esc(x.name)}<small>${esc(x.artist)}</small></span></button></li>`).join('') || '<li class="pfnote">Ничего не найдено</li>'; hydrateIn(d); };
  paint(''); const inp = $('input', d); inp.oninput = () => paint(inp.value); inp.focus();
  d.onclick = e => { const b = e.target.closest('[data-pick]'); if (!b) return; tiers[rank].push(b.dataset.pick); saveProfile(); closeLayer(); render(); };
}
function editTierItem(kind, rank, i) {
  const tiers = prof().tiers[kind], x = tiers[rank][i]; if (x == null) return;
  const nm = kind === 'tracks' ? trackName(tracks.get(x)) : (g => g ? g.artist + ' — ' + g.name : x)(albumByKey(x));
  const d = modal(`<h2>${esc(nm)}</h2><p class="pfnote">Место ${i + 1} в ряду ${rank}</p><div class="pfmove">${TIERS.map(k => `<button class="btn${k === rank ? ' primary' : ''}" data-to="${k}">${k}</button>`).join('')}</div>
    <div class="acts"><button class="btn" data-mv="-1">← Выше</button><button class="btn" data-mv="1">Ниже →</button></div><div class="acts">${kind === 'tracks' && tracks.get(x) ? '<button class="btn" data-mv="play">Слушать</button>' : ''}<button class="btn" data-mv="del">Убрать</button></div>`);
  d.onclick = e => {
    const to = e.target.closest('[data-to]')?.dataset.to, mv = e.target.closest('[data-mv]')?.dataset.mv; if (!to && !mv) return;
    if (mv === 'play') { closeLayer(); waveMode = false; buildQueue(x, [x]); playId(x); return; }
    const row = tiers[rank]; row.splice(i, 1);
    if (to) tiers[to].push(x);
    else if (mv !== 'del') { const j = Math.max(0, Math.min(row.length, i + +mv)); row.splice(j, 0, x); }
    saveProfile(); closeLayer(); render();
  };
}
async function pickAvatar() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = async () => { const f = inp.files[0]; if (!f) return;
    try { const bmp = await createImageBitmap(f), n = Math.min(bmp.width, bmp.height), c = document.createElement('canvas'); c.width = c.height = 192;
      c.getContext('2d').drawImage(bmp, (bmp.width - n) / 2, (bmp.height - n) / 2, n, n, 0, 0, 192, 192); bmp.close?.();
      prof().avatar = c.toDataURL('image/jpeg', .82); saveProfile(); render(); toast('Аватарка обновлена'); }
    catch { toast('Не получилось открыть картинку'); } };
  inp.click();
}
// Баннер 3:1; качество снижаем, пока картинка не станет достаточно лёгкой для синхронизации
async function pickBanner() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = async () => { const f = inp.files[0]; if (!f) return;
    try { const bmp = await createImageBitmap(f), W = 1200, H = 400, k = Math.max(W / bmp.width, H / bmp.height), c = document.createElement('canvas'); c.width = W; c.height = H;
      c.getContext('2d').drawImage(bmp, (W - bmp.width * k) / 2, (H - bmp.height * k) / 2, bmp.width * k, bmp.height * k); bmp.close?.();
      let q = .82, d = c.toDataURL('image/jpeg', q); while (d.length > 190000 && q > .3) d = c.toDataURL('image/jpeg', q -= .12);
      if (!safeAva(d)) throw new Error('big');
      prof().banner = d; saveProfile(); closeLayer(); render(); toast('Баннер обновлён'); }
    catch { toast('Не получилось открыть картинку'); } };
  inp.click();
}
// Оформление: цвет, порядок и видимость блоков
function editLook() {
  const p = prof(), d = modal('<h2>Оформление профиля</h2><div id="pfLookBox"></div><div class="acts"><button class="btn primary" data-x>Готово</button></div>');
  const paint = () => { const o = pfOrder(p), hide = pfHide(p);
    $('#pfLookBox', d).innerHTML = `<p class="pfnote">Цвет</p><div class="pfhues"><button class="pfhue auto${safeHue(p.hue) == null ? ' on' : ''}" data-hue="" aria-label="Как в плеере" title="Как в плеере"></button>${PF_HUES.map(h => `<button class="pfhue${p.hue === h ? ' on' : ''}" data-hue="${h}" style="--pfh:${h}" aria-label="Цвет ${h}"></button>`).join('')}</div>
      <p class="pfnote">Блоки</p><ul class="pfblocks">${o.map((k, i) => `<li><label><input type="checkbox" class="sw" data-show="${k}"${hide.includes(k) ? '' : ' checked'}><span>${PF_BLOCKS[k]}</span></label><button class="btn" data-up="${i}"${i ? '' : ' disabled'} aria-label="Выше">↑</button><button class="btn" data-down="${i}"${i < o.length - 1 ? '' : ' disabled'} aria-label="Ниже">↓</button></li>`).join('')}</ul>${p.banner ? '<button class="btn" data-nobanner>Убрать баннер</button>' : ''}`; };
  const done = () => { saveProfile(); paint(); render(); };
  paint(); $('[data-x]', d).onclick = closeLayer;
  d.addEventListener('change', e => { const k = e.target.dataset.show; if (!k) return; p.hide = e.target.checked ? pfHide(p).filter(x => x !== k) : [...pfHide(p), k]; done(); });
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-hue],[data-up],[data-down],[data-nobanner]'); if (!b || b.disabled) return;
    if (b.dataset.hue != null) { if (b.dataset.hue) p.hue = +b.dataset.hue; else delete p.hue; }
    else if (b.dataset.nobanner != null) delete p.banner;
    else { const o = pfOrder(p), i = +(b.dataset.up ?? b.dataset.down), j = b.dataset.up != null ? i - 1 : i + 1; [o[i], o[j]] = [o[j], o[i]]; p.order = o; }
    done(); });
}
// Любимое вручную: нажатие добавляет или убирает, порядок — в каком выбирал
function pickFav(kind) {
  const art = kind === 'artists', p = prof(), key = art ? 'favA' : 'favT', max = art ? 12 : 20;
  const all = art ? artistStats().map(a => ({ id: a.name, t: a.t, a: a.name, b: tracksWord(a.n) })) : [...tracks.values()].filter(t => t.source !== 'preview').sort((a, b) => (lib.likes.has(b.id) - lib.likes.has(a.id)) || trackName(a).localeCompare(trackName(b))).map(t => ({ id: t.id, t, a: t.title, b: t.artist }));
  let sel = (p[key] || []).slice();
  const d = modal(`<h2>${PF_BLOCKS[kind]}</h2><p class="pfnote" id="pfCnt"></p><input class="inp" placeholder="Поиск" autocomplete="off"><ul class="chats pfpick"></ul><div class="acts"><button class="btn" id="pfAuto">Подбирать самому</button><button class="btn primary" id="pfOk">Сохранить</button></div>`);
  const inp = $('input', d), ul = $('ul', d);
  const count = () => { $('#pfCnt', d).textContent = sel.length ? `Выбрано ${sel.length} из ${max}` : 'Ничего не выбрано: Mix подберёт по прослушиваниям'; };
  const paint = () => { const n = inp.value.trim();
    ul.innerHTML = (n ? findIn(n, all, x => x.a + ' ' + x.b) : all.slice()).sort((x, y) => sel.includes(y.id) - sel.includes(x.id)).slice(0, 60).map(x => `<li><button data-fav="${esc(x.id)}" aria-pressed="${sel.includes(x.id)}">${x.t ? coverHTML(x.t, 'ava') : ''}<span>${esc(x.a)}<small>${esc(x.b)}</small></span><i class="pfok">✓</i></button></li>`).join('') || '<li class="pfnote">Ничего не найдено</li>'; hydrateIn(d); count(); };
  paint(); inp.oninput = paint;
  ul.onclick = e => { const b = e.target.closest('[data-fav]'); if (!b) return; const id = b.dataset.fav;
    if (sel.includes(id)) sel = sel.filter(x => x !== id); else if (sel.length >= max) { toast(`Не больше ${max}`); return; } else sel.push(id);
    b.setAttribute('aria-pressed', sel.includes(id)); count(); };
  const save = v => { p[key] = v; saveProfile(); closeLayer(); render(); };
  $('#pfOk', d).onclick = () => save(sel); $('#pfAuto', d).onclick = () => save([]);
}
// Тир-лист картинкой 1080×1920: ряды S–D, обложки уменьшаются, если их много
async function tierCard(kind) {
  const p = prof(), cx = profCtx(null), c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const g = c.getContext('2d');
  await Promise.all([document.fonts.load('700 40px Unbounded', 'Аа'), document.fonts.load('500 40px Onest', 'Аа')]).catch(() => {});
  const disp = 'Unbounded, system-ui, sans-serif', txt = 'Onest, system-ui, sans-serif', COLORS = { S: '#e8b4b4', A: '#e8cfa6', B: '#e6e2a8', C: '#b7dcb0', D: '#a9c6e0' };
  const line = (str, x, y, max) => { let v = String(str); if (g.measureText(v).width > max) { while (v && g.measureText(v + '…').width > max) v = v.slice(0, -1); v = v.trimEnd() + '…'; } g.fillText(v, x, y); };
  g.fillStyle = '#141216'; g.fillRect(0, 0, 1080, 1920);
  g.fillStyle = '#fff'; g.font = `700 56px ${disp}`; g.fillText(settings.lang === 'en' ? (kind === 'tracks' ? 'Track tier list' : 'Album tier list') : PF_BLOCKS[kind === 'tracks' ? 'tierT' : 'tierA'], 60, 190);
  if (p.name) { g.fillStyle = 'rgb(255 255 255 / .6)'; g.font = `500 38px ${txt}`; line(p.name, 60, 250, 960); }
  const rows = TIERS.map(k => [k, p.tiers[kind][k].map(x => kind === 'tracks' ? (tracks.get(x) ? { t: tracks.get(x), name: tracks.get(x).title } : null) : cx.album(x)).filter(Boolean)]).filter(([, l]) => l.length);
  const top = 310, H = 1770 - top, W = 820, gap = 14, high = s => rows.reduce((h, [, l]) => h + Math.ceil(l.length / Math.floor((W + gap) / (s + gap))) * (s + 44) + 28, 0);
  let size = 190; while (size > 60 && high(size) > H) size -= 5;
  const cols = Math.floor((W + gap) / (size + gap)); let y = top;
  for (const [k, l] of rows) {
    const h = Math.ceil(l.length / cols) * (size + 44) + 8; if (y + h > 1790) break;
    g.fillStyle = COLORS[k]; g.beginPath(); g.roundRect(60, y, 110, h, 22); g.fill();
    g.fillStyle = '#111'; g.font = `700 56px ${disp}`; g.textAlign = 'center'; g.fillText(k, 115, y + h / 2 + 20); g.textAlign = 'left';
    const ims = await Promise.all(l.map(({ t }) => !t ? null : t.cover ? coverUrl(t.id).then(loadImg).catch(() => null) : loadImg(t.art)));
    l.forEach((x, i) => { const px = 200 + (i % cols) * (size + gap), py = y + Math.floor(i / cols) * (size + 44), im = ims[i];
      g.save(); g.beginPath(); g.roundRect(px, py, size, size, 16); g.clip();
      if (im) { const z = Math.max(size / im.width, size / im.height); g.drawImage(im, px + (size - im.width * z) / 2, py + (size - im.height * z) / 2, im.width * z, im.height * z); }
      else { g.fillStyle = 'rgb(255 255 255 / .12)'; g.fillRect(px, py, size, size); g.fillStyle = '#fff'; g.font = `700 ${Math.round(size * .4)}px ${disp}`; g.textAlign = 'center'; g.fillText([...(x.name || '?')][0].toUpperCase(), px + size / 2, py + size * .64); g.textAlign = 'left'; }
      g.restore(); g.fillStyle = 'rgb(255 255 255 / .8)'; g.font = `500 22px ${txt}`; line(x.name, px, py + size + 28, size); });
    y += h + 20;
  }
  g.fillStyle = 'rgb(255 255 255 / .5)'; g.font = `700 36px ${disp}`; g.fillText('Mix', 60, 1850);
  return c;
}
function shareTier(kind) {
  const d = modal(`<h2>Тир-лист картинкой</h2><div class="pfcard"><span class="spin"></span></div><div class="acts"><button class="btn" data-x>Закрыть</button><button class="btn primary" id="tierImg" disabled>Поделиться</button></div>`);
  $('[data-x]', d).onclick = closeLayer;
  // рисуем заранее: на iPhone окно «Поделиться» открывается только сразу после нажатия
  tierCard(kind).then(c => { const box = $('.pfcard', d); if (!box) return; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Тир-лист картинкой'); box.replaceChildren(c); const b = $('#tierImg', d); b.disabled = false; b.onclick = () => shareCanvas(c, 'Тир-лист Mix'); })
    .catch(e => { console.warn('tier card', e); const box = $('.pfcard', d); if (box) box.textContent = 'Картинка не получилась'; });
}
// Картинка профиля 1080×1920 для сторис и чатов
async function profileCard() {
  const p = prof(), c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const g = c.getContext('2d');
  await Promise.all([document.fonts.load('700 40px Unbounded', 'Аа'), document.fonts.load('500 40px Onest', 'Аа')]).catch(() => {});
  const disp = 'Unbounded, system-ui, sans-serif', txt = 'Onest, system-ui, sans-serif', hue = safeHue(p.hue), acc = hue == null ? '#f2efe9' : `hsl(${hue} 75% 74%)`;
  const ts = pfTracks(p), as = pfArtists(p), hide = pfHide(p);
  const pic = t => !t ? null : t.cover ? coverUrl(t.id).then(loadImg) : loadImg(t.art);
  const fill = (im, x, y, w, h, r, label) => { g.save(); g.beginPath(); g.roundRect(x, y, w, h, r); g.clip(); if (im) { const k = Math.max(w / im.width, h / im.height); g.drawImage(im, x + (w - im.width * k) / 2, y + (h - im.height * k) / 2, im.width * k, im.height * k); } else { g.fillStyle = 'rgb(255 255 255 / .1)'; g.fillRect(x, y, w, h); if (label) { g.fillStyle = acc; g.font = `700 ${Math.round(h * .4)}px ${disp}`; g.textAlign = 'center'; g.fillText([...label.trim()][0]?.toUpperCase() || '?', x + w / 2, y + h * .64); g.textAlign = 'left'; } } g.restore(); };
  const line = (str, x, y, max) => { let v = String(str); if (g.measureText(v).width > max) { while (v && g.measureText(v + '…').width > max) v = v.slice(0, -1); v = v.trimEnd() + '…'; } g.fillText(v, x, y); };
  g.fillStyle = hue == null ? '#141216' : `hsl(${hue} 22% 10%)`; g.fillRect(0, 0, 1080, 1920);
  const ban = await loadImg(safeAva(p.banner)), name = p.name || 'Мой профиль';
  if (ban) fill(ban, 0, 0, 1080, 360, 0);
  else { const ims = (await Promise.all(ts.slice(0, 3).map(pic))).filter(Boolean); if (ims.length) ims.forEach((im, i) => fill(im, i * 1080 / ims.length, 0, 1080 / ims.length + 1, 360, 0)); else { g.fillStyle = acc; g.fillRect(0, 0, 1080, 360); } }
  const ava = await loadImg(safeAva(p.avatar));
  g.fillStyle = hue == null ? '#141216' : `hsl(${hue} 22% 10%)`; g.beginPath(); g.arc(180, 370, 122, 0, 7); g.fill();
  if (ava) fill(ava, 70, 260, 220, 220, 110); else { g.fillStyle = acc; g.beginPath(); g.arc(180, 370, 110, 0, 7); g.fill(); g.fillStyle = '#141216'; g.textAlign = 'center'; g.font = `700 96px ${disp}`; g.fillText([...name][0].toUpperCase(), 180, 404); g.textAlign = 'left'; }
  g.fillStyle = '#fff'; g.font = `700 60px ${disp}`; line(name, 70, 580, 940);
  let y = 640; if (p.bio) { g.fillStyle = 'rgb(255 255 255 / .7)'; g.font = `400 36px ${txt}`; y = wrapText(g, p.bio, 70, y, 940, 48, 2); }
  y += 50; const head = t => { g.fillStyle = acc; g.font = `700 36px ${disp}`; g.fillText(t, 70, y); y += 36; };
  for (const k of pfOrder(p).filter(k => !hide.includes(k))) {
    if (k === 'artists' && as.length && y < 1500) { head('Любимые артисты'); const list = as.slice(0, 4), ims = await Promise.all(list.map(a => pic(a.t)));
      list.forEach((a, i) => { const x = 70 + i * 240; fill(ims[i], x, y, 220, 220, 110, a.name); g.fillStyle = '#fff'; g.font = `500 28px ${txt}`; g.textAlign = 'center'; line(a.name, x + 110, y + 266, 220); g.textAlign = 'left'; }); y += 350; }
    if (k === 'tracks' && ts.length && y < 1500) { head('Любимая музыка'); const list = ts.slice(0, Math.max(1, Math.min(4, Math.floor((1780 - y) / 112)))), ims = await Promise.all(list.map(pic));
      list.forEach((t, i) => { const yy = y + i * 112; fill(ims[i], 70, yy, 92, 92, 14, t.artist || t.title); g.fillStyle = '#fff'; g.font = `600 34px ${txt}`; line(t.title, 190, yy + 40, 820); g.fillStyle = 'rgb(255 255 255 / .6)'; g.font = `400 28px ${txt}`; line(t.artist || '', 190, yy + 80, 820); }); y += list.length * 112 + 62; }
    if (k === 'quotes' && p.quotes[0] && y < 1600) { const q = p.quotes[0]; head('Цитата'); g.fillStyle = '#fff'; g.font = `500 38px ${txt}`; y = wrapText(g, '«' + q.text + '»', 70, y + 30, 940, 52, 2); g.fillStyle = 'rgb(255 255 255 / .6)'; g.font = `400 28px ${txt}`; line(trackName(tracks.get(q.id)), 70, y, 940); y += 90; }
  }
  g.fillStyle = 'rgb(255 255 255 / .6)'; g.font = `700 34px ${disp}`; g.fillText('Mix', 70, 1860);
  return c;
}
// Ссылка: профиль целиком внутри адреса после «#», на сервер он не уходит. Картинки не влезают, только текст.
async function profileLink() {
  const p = prof(), names = [], albums = [], nm = id => { const n = trackName(tracks.get(id)); if (!n) return null; let i = names.indexOf(n); if (i < 0) i = names.push(n) - 1; return i; };
  const ok = x => x != null, row = (src, f, max) => TIERS.map(k => (src[k] || []).map(f).filter(ok).slice(0, max));
  const data = { v: 1, n: p.name || '', b: p.bio || '', h: p.hue ?? null, o: pfOrder(p), x: pfHide(p), a: pfArtists(p).map(a => a.name), t: pfTracks(p).map(t => nm(t.id)).filter(ok),
    q: p.quotes.slice(0, 8).map(q => [nm(q.id), q.text.slice(0, 200), q.note || '', q.t ?? null, q.t2 ?? null]).filter(q => ok(q[0])),
    T: row(p.tiers.tracks, nm, 8), A: row(p.tiers.albums, k => { const g = albumByKey(k); return g ? albums.push(`${g.artist} — ${g.name}`) - 1 : null; }, 8) };
  for (const [k, f] of [['artists', 'a'], ['tracks', 't'], ['quotes', 'q'], ['tierT', 'T'], ['tierA', 'A']]) if (data.x.includes(k)) data[f] = []; // скрытое в ссылку не кладём
  const used = new Set([...data.t, ...data.q.map(q => q[0]), ...data.T.flat()]); data.N = names.map((n, i) => used.has(i) ? n : ''); data.L = data.A.length ? albums : [];
  const buf = new Uint8Array(await new Response(new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  let bin = ''; for (const b of buf) bin += String.fromCharCode(b);
  return SITE + '#pf=' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
let sharedPf = null;
// Чужая ссылка — чужие данные: ограничиваем размер и приводим каждое поле к ожидаемому виду
async function readProfileLink(raw) {
  if (!raw || raw.length > 30000) throw new Error('size');
  const bin = Uint8Array.from(atob(raw.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const rd = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), dec = new TextDecoder(); let txt = '', n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; if ((n += value.length) > 300000) { rd.cancel(); throw new Error('size'); } txt += dec.decode(value, { stream: true }); }
  const d = JSON.parse(txt + dec.decode()), arr = (x, m) => (Array.isArray(x) ? x : []).slice(0, m), str = (x, m) => String(x ?? '').slice(0, m), num = x => Number.isFinite(x) && x >= 0 ? x : null, ix = x => Number.isInteger(x) && x >= 0 && x < 500;
  if (d?.v !== 1) throw new Error('version');
  const tier = x => Object.fromEntries(TIERS.map((k, i) => [k, arr(arr(x, 5)[i], 8).filter(ix)]));
  return { name: str(d.n, 40), bio: str(d.b, 140), hue: safeHue(d.h), order: pfOrder({ order: d.o }), hide: pfHide({ hide: d.x }), showA: arr(d.a, 12).map(x => str(x, 80)), showT: arr(d.t, 20).filter(ix),
    quotes: arr(d.q, 8).filter(q => Array.isArray(q) && ix(q[0])).map(q => ({ id: q[0], text: str(q[1], 200), note: str(q[2], 120), t: num(q[3]), t2: num(q[4]) })),
    tiers: { tracks: tier(d.T), albums: tier(d.A) }, names: Object.assign({}, arr(d.N, 500).map(x => str(x, 200))), albums: Object.assign({}, arr(d.L, 100).map(x => str(x, 200))) };
}
async function handleProfileLink() {
  if (!location.hash.startsWith('#pf=')) return;
  const raw = location.hash.slice(4); history.replaceState(null, '', location.pathname);
  try { sharedPf = await readProfileLink(raw); } catch { toast('Ссылка на профиль повреждена'); return; }
  document.body.classList.remove('libshut'); $('#full').classList.remove('open'); view = 'friend:link'; render();
}
addEventListener('hashchange', handleProfileLink);
function shareProfile() {
  const d = modal(`<h2>Поделиться профилем</h2><div class="pfcard"><span class="spin"></span></div><div class="acts"><button class="btn" data-x>Закрыть</button><button class="btn" id="pfLink">Ссылка</button><button class="btn primary" id="pfImg" disabled>Картинка</button></div><p class="pfnote">По ссылке профиль откроется у любого, без Telegram. Фото и баннер в ссылку не помещаются, они есть на картинке.</p>`);
  $('[data-x]', d).onclick = closeLayer;
  // готовим заранее: на iPhone окно «Поделиться» открывается только сразу после нажатия
  const link = profileLink(); link.catch(() => {});
  profileCard().then(c => { const box = $('.pfcard', d); if (!box) return; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Картинка профиля'); box.replaceChildren(c); const b = $('#pfImg', d); b.disabled = false; b.onclick = () => shareCanvas(c, 'Профиль Mix'); }).catch(e => { console.warn('pf card', e); const box = $('.pfcard', d); if (box) box.textContent = 'Картинка не получилась'; });
  $('#pfLink', d).onclick = async () => { let url; try { url = await link; } catch { toast('Этот браузер не умеет делать ссылку на профиль'); return; }
    try { if (navigator.share) { await navigator.share({ title: 'Мой профиль в Mix', url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована'); } catch { toast('Не получилось скопировать ссылку'); } };
}
function editProfile() {
  const p = prof();
  const d = modal(`<h2>Профиль</h2><form><input class="inp" name="n" maxlength="40" placeholder="Никнейм" value="${esc(p.name || '')}"><input class="inp" name="b" maxlength="140" placeholder="О себе, необязательно" value="${esc(p.bio || '')}"><div class="acts"><button type="button" class="btn" data-act="pfAva">Сменить фото</button>${p.avatar ? '<button type="button" class="btn" data-act="pfAvaDel">Убрать фото</button>' : ''}</div><div class="acts"><button type="button" class="btn" data-x>Отмена</button><button class="btn primary">Сохранить</button></div></form>`);
  $('[data-x]', d).onclick = closeLayer;
  $('form', d).onsubmit = e => { e.preventDefault(); p.name = d.querySelector('[name=n]').value.trim(); p.bio = d.querySelector('[name=b]').value.trim(); saveProfile(); closeLayer(); render(); };
}
async function addFriend() {
  if (!tgCfg?.session) { toast('Сначала подключи Telegram'); return; }
  const d = modal(`<h2>Добавить друга</h2><p>Выбери канал друга с музыкой. Он должен быть у тебя в Telegram: попроси у друга ссылку-приглашение на его канал.</p><ul class="chats" id="frList"><li style="color:var(--mist)">Загружаю список…</li></ul>`);
  try {
    const tg = await ensureTg(), list = (await tg.chats()).filter(c => !c.entity?.self && c.id !== tgCfg.chatId);
    $('#frList', d).innerHTML = list.map(c => `<li><button data-c="${esc(c.id)}"><span class="ava" style="--ch:${hash(c.title)}">${esc((c.title || '?')[0])}</span><span>${esc(c.title)}</span></button></li>`).join('') || '<li>Нет каналов</li>';
    d.onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; const c = list.find(x => x.id === b.dataset.c);
      settings.friends = [...(settings.friends || []).filter(x => x.id !== c.id), { id: c.id, title: c.title }]; saveSettings(); closeLayer(); view = 'friend:' + c.id; render(); };
  } catch { $('#frList', d).innerHTML = '<li>Не удалось получить список. Проверь интернет</li>'; }
}
$('#rows').addEventListener('click', e => {
  if (view !== 'profile' && !view.startsWith('friend:')) return;
  const qd = e.target.closest('[data-qdel]'); if (qd) { e.stopPropagation(); prof().quotes.splice(+qd.dataset.qdel, 1); saveProfile(); render(); return; }
  const q = e.target.closest('[data-quote]'); if (q && pfData) { const it = pfData.quotes[+q.dataset.quote]; playQuote({ ...it, name: pfCx.tname(it.id) }, pfCx.track(it.id)); return; }
  const add = e.target.closest('[data-tieradd]'); if (add) { const [k, r] = add.dataset.tieradd.split(':'); pickForTier(k, r); return; }
  const ti = e.target.closest('[data-tier]'); if (ti) { const [k, r, i] = ti.dataset.tier.split(':');
    if (pfCx?.mine) editTierItem(k, r, +i); else if (k === 'tracks') { const t = pfCx.track(pfData.tiers.tracks[r][+i]); if (t) { waveMode = false; buildQueue(t.id, [t.id]); playId(t.id); } else toast('Этого трека нет в твоей библиотеке'); } }
});

// ---------- подключить телефон: ключи и канал передаются QR-кодом, вход в Telegram каждый раз свой ----------
const SITE_URL = 'https://traaarik1.github.io/mix-player/';
// Сессию не передаём: одна сессия на двух устройствах ломается, и такой код равнялся бы доступу к аккаунту.
// После # адрес на сервер не уходит, так что ключи остаются только у тебя.
const b64 = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
const pairCode = () => 'MIX1.' + b64(JSON.stringify({ i: tgCfg.apiId, h: tgCfg.apiHash, c: tgCfg.chatId, t: tgCfg.chatTitle }));
function parsePair(text) {
  const m = String(text || '').match(/(?:MIX1\.|pair=)([\w-]+)/);
  if (!m) return null;
  try {
    const p = JSON.parse(unb64(m[1]));
    return /^\d+$/.test(p.i) && /^[0-9a-f]{32}$/i.test(p.h) ? p : null;
  } catch { return null; }
}
let pendingPair = null;
function loadQr() {
  return window.qrcode ? Promise.resolve() : new Promise((res, rej) => {
    const el = document.createElement('script'); el.src = 'vendor/qrcode/qrcode.js'; el.onload = res; el.onerror = rej; document.head.append(el);
  });
}
async function openPair() {
  const code = pairCode(), url = SITE_URL + '#pair=' + code.slice(5);
  const d = modal(`<h2>Подключить телефон</h2><div class="qrbox" id="qr"></div>
    <ol><li>Наведи камеру iPhone на код и открой ссылку.</li><li>Следуй подсказкам на телефоне: иконка на экран «Домой», затем вход.</li><li>Telegram спросит только номер и код. Лайки, плейлисты и исправленные названия приедут сами, а музыка скачается из канала.</li></ol>
    <p class="warn">В этом коде твои ключи Telegram. Сам по себе он не даёт войти в аккаунт, но никому его не показывай.</p>
    <div class="acts"><button class="btn" id="pairCopy">Скопировать код</button><button class="btn primary" data-x>Готово</button></div>`);
  $('[data-x]', d).onclick = closeLayer;
  $('#pairCopy', d).onclick = async () => { try { await navigator.clipboard.writeText(code); toast('Код скопирован'); } catch { toast('Не получилось скопировать'); } };
  try {
    await loadQr();
    const q = window.qrcode(0, 'M'); q.addData(url); q.make();
    $('#qr', d).innerHTML = q.createSvgTag({ cellSize: 4, margin: 3, scalable: true });
  } catch { $('#qr', d).textContent = 'QR-код не загрузился, воспользуйся кнопкой «Скопировать код»'; }
}
// Ссылка из QR-кода открылась на устройстве
function handlePairLink() {
  const p = parsePair(location.hash);
  if (!location.hash.startsWith('#pair=')) return;
  const code = location.hash.slice(6);
  history.replaceState(null, '', location.pathname);
  if (!p || tgCfg?.session) { if (tgCfg?.session) toast('Это устройство уже подключено'); return; }
  if (!needsIosInstallHint()) { pendingPair = p; openTg(); return; }
  const d = modal(`<h2>Почти готово</h2><p>На iPhone у приложения с иконки своё хранилище, поэтому код нужно перенести туда.</p>
    <ol><li><button class="btn primary" id="pairCopy">Скопировать код</button></li>
    <li>Нажми «Поделиться», затем <b>«На экран “Домой”»</b> и «Добавить».</li>
    <li>Открой <b>Mix с новой иконки</b>, нажми «Подключить Telegram» и вставь код.</li>
    <li>Введи номер и код из Telegram. Всё остальное подтянется само.</li></ol>
    <div class="acts"><button class="btn" data-x>Закрыть</button></div>`);
  $('[data-x]', d).onclick = closeLayer;
  $('#pairCopy', d).onclick = async e => {
    try { await navigator.clipboard.writeText('MIX1.' + code); e.target.textContent = 'Скопировано'; }
    catch { e.target.textContent = 'MIX1.' + code; e.target.style.cssText = 'white-space:normal;word-break:break-all;user-select:all;font-size:12px'; }
  };
}

// ---------- свои файлы → канал: так они появляются на телефоне ----------
const localFiles = () => [...tracks.values()].filter(t => t.source === 'file' && !t.previewOnly);
function askUpload() {
  const n = localFiles().length; if (!n || !tgCfg?.chatId) return;
  const d = modal(`<h2>Отправить в канал?</h2><p>${tracksWord(n)} есть только на этом компьютере. Если отправить их в «${esc(tgCfg.chatTitle)}», они появятся на телефоне и останутся в канале навсегда.</p>
    <div class="acts"><button class="btn" data-x>Не сейчас</button><button class="btn primary" id="upGo">Отправить</button></div>`);
  $('[data-x]', d).onclick = closeLayer;
  $('#upGo', d).onclick = () => { closeLayer(); uploadLocal(); };
}
let uploading = false;
async function uploadLocal() {
  if (uploading) return; uploading = true;
  let done = 0, failed = 0;
  try {
    const tg = await ensureTg(), entity = await resolveChat(tg);
    for (const t of localFiles()) {
      toast(`Отправляю в канал: ${done + 1} из ${localFiles().length + done}`);
      try {
        const blob = await db.get('blobs', t.id); if (!blob) continue;
        const cover = t.cover ? await db.get('covers', t.id) : null;
        const ext = t.fileName?.match(/\.\w{2,4}$/)?.[0] || '.mp3';
        const fileName = `${t.artist ? t.artist + ' - ' : ''}${t.title}${ext}`.replace(/[\\/:*?"<>|]/g, '');
        const msgId = await tg.sendAudio(entity, { blob, fileName, mime: t.mime || blob.type || 'audio/mpeg', title: t.title, performer: t.artist, duration: t.duration || t.bounds?.d, thumb: cover ? await makeThumb(cover).catch(() => null) : null });
        await moveTrack(t, { ...t, id: `tg:${tgCfg.chatId}:m${msgId}`, source: 'tg', msgId, fileName, downloaded: true });
        done++;
      } catch (e) { failed++; console.warn('upload', t.title, e); }
    }
  } catch { toast('Нет связи с Telegram, отправлю позже'); }
  finally { uploading = false; }
  if (done || failed) toast(failed ? `Отправлено ${done}, не вышло ${failed}` : `Готово: ${tracksWord(done)} теперь и на телефоне`);
}
// Трек меняет id: переносим файл, обложку, лайки, плейлисты и очередь
async function moveTrack(t, nt) {
  const [blob, cover] = await Promise.all([db.get('blobs', t.id), db.get('covers', t.id)]);
  if (blob) await db.put('blobs', nt.id, blob);
  if (cover) await db.put('covers', nt.id, cover);
  tracks.delete(t.id); tracks.set(nt.id, nt); await saveTrack(nt);
  await Promise.all([db.del('blobs', t.id), db.del('covers', t.id), db.del('tracks', t.id)]);
  const swap = x => x === t.id ? nt.id : x;
  if (lib.likes.delete(t.id)) lib.likes.add(nt.id);
  for (const p of lib.playlists) p.ids = p.ids.map(swap);
  lib.history = lib.history.map(h => ({ ...h, id: swap(h.id) }));
  queue = queue.map(swap); queueBase = queueBase.map(swap); userQueue = userQueue.map(swap);
  if (curId === t.id) curId = nt.id;
  coverUrls.delete(t.id); thumbUrls.delete(t.id); thumbReady.delete(t.id);
  saveLib(); saveQueue(); rebuildOrder(); render();
}

// ---------- Telegram ----------
let tgMod = null, tgReady = null;
const tgItems = new Map();
const sync = { running: false, stop: false, done: 0, total: 0, scanned: 0, error: '' };
const tgLib = async () => tgMod ??= await import('./tg.js');

let tgConnecting = false;
// Только одна вкладка Mix держит связь с Telegram: две вкладки с одним ключом Telegram считает взломом и отключает вход
let tgLock = null;
function holdTgLock() {
  if (tgLock) return tgLock;
  tgLock = new Promise(res => {
    if (!navigator.locks) return res(true);
    navigator.locks.request('mix-telegram', { ifAvailable: true }, lock => { res(!!lock); return lock ? new Promise(() => {}) : undefined; });
  }).then(ok => { if (!ok) tgLock = null; return ok; });
  return tgLock;
}
function ensureTg() {
  if (tgReady) return tgReady;
  tgConnecting = true;
  tgReady = (async () => {
    if (!await holdTgLock()) throw new Error('busy');
    const tg = await tgLib();
    await tg.connect(tgCfg);
    if (!await withTimeout(tg.authorized(), 20000, 'Telegram не отвечает')) throw new Error('auth');
    return tg;
  })();
  tgReady.catch(() => { tgReady = null; }).finally(() => { tgConnecting = false; });
  return tgReady;
}
// Трек из канала друга: { peer: @имя или номер канала }
async function friendItem(t) {
  const tg = await ensureTg();
  const ent = await tg.peer(t.ext.peer || t.ext.chat).catch(() => null);
  if (!ent) throw new Error('Канал друга закрытый: попроси его добавить тебя в канал или сделать канал публичным');
  const it = await tg.message(ent, t.msgId); if (!it) throw new Error('Сообщение удалено из канала');
  return it;
}
const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
async function sharePlaylist(p) {
  const own = p.ids.map(id => getT(id)).filter(t => t && t.source === 'tg' && inCurrentChat(t));
  if (!own.length) { toast('В плейлисте нет треков из твоего канала'); return; }
  let uname = null;
  try { const ent = await resolveChat(await ensureTg()); uname = ent?.username || null; } catch {}
  const data = { n: p.name, u: uname, c: tgCfg.chatId, m: own.map(t => t.msgId), t: own.map(t => [t.artist || '', t.title]) };
  const url = SITE + '?pl=' + b64u(JSON.stringify(data));
  const d = modal(`<h2>Поделиться «${esc(p.name)}»</h2>
    <p>Друг откроет ссылку в своём Mix и будет слушать полные треки прямо из твоего канала — без 30-секундных отрывков. ${tracksWord(own.length)}.</p>
    ${uname ? '' : '<p class="morenote">Твой канал закрытый: друг услышит треки, только если подписан на него. Чтобы слушали все, у кого есть ссылка: настройки канала → «Тип канала» → «Публичный».</p>'}
    <div class="acts"><button class="btn" data-x>Закрыть</button><button class="btn primary" id="plShare">Отправить ссылку</button></div>`);
  $('[data-x]', d).onclick = closeLayer;
  $('#plShare', d).onclick = async () => {
    try { if (navigator.share) { await navigator.share({ title: p.name, url }); return; } } catch { return; }
    try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована'); } catch { toast(url); }
  };
}
function importShared(raw) {
  let d; try { d = JSON.parse(unb64u(raw)); } catch { toast('Ссылка на плейлист повреждена'); return; }
  if (!d?.m?.length) return;
  const m = modal(`<h2>Плейлист «${esc(d.n)}»</h2><p>${tracksWord(d.m.length)} из канала ${d.u ? '@' + esc(d.u) : 'друга'}. Добавить в твой Mix? Полные треки будут играть из канала друга${tgCfg?.session ? '' : ' — для этого подключи свой Telegram'}.</p>
    ${tgCfg?.chatId ? '<label class="check"><input type="checkbox" class="sw" id="plCopy" checked><span>Сохранить треки в мой канал<small>Mix перешлёт их из канала друга к тебе: будут на всех твоих устройствах и не пропадут, даже если друг удалит канал</small></span></label>' : ''}
    <div class="acts"><button class="btn" data-x>Не сейчас</button><button class="btn primary" id="plAdd">Добавить</button></div>`);
  $('[data-x]', m).onclick = closeLayer;
  $('#plAdd', m).onclick = async () => {
    const copy = !!$('#plCopy', m)?.checked;
    const mine = [...tracks.values()], ids = [];
    for (let i = 0; i < d.m.length; i++) {
      const [artist, title] = d.t?.[i] || ['', 'Трек ' + (i + 1)];
      const have = mine.find(t => !t.previewOnly && sameTrack({ artist, title }, t));
      if (have) { ids.push(have.id); continue; }
      const id = `tg:${d.c}:m${d.m[i]}`;
      if (!tracks.has(id)) { const nt = { id, source: 'tg', msgId: d.m[i], ext: { peer: d.u, chat: d.c }, from: 'friend', title, artist, album: '', duration: 0, downloaded: false, verified: true, conf: true, ident: { status: 'kept' }, addedAt: Date.now() - i }; tracks.set(id, nt); await saveTrack(nt); }
      ids.push(id);
    }
    const p = { id: 'pl' + Date.now().toString(36), name: d.n, ids };
    lib.playlists.push(p); saveLib(); rebuildOrder(); closeLayer(); view = p.id; render();
    toast(`Плейлист «${d.n}» добавлен`);
    if (copy) copyShared(d).catch(err => toast(err.message || 'Не получилось переслать треки'));
  };
}
// Пересылаем треки из канала друга в свой канал и превращаем их в обычные свои треки
async function copyShared(d) {
  const tg = await ensureTg();
  const from = await tg.peer(d.u || d.c).catch(() => null);
  if (!from) throw new Error('Канал друга закрытый: попроси добавить тебя в канал или сделать его публичным');
  const to = await resolveChat(tg);
  const todo = d.m.filter(id => tracks.get(`tg:${d.c}:m${id}`)?.ext); // то, чего у тебя ещё нет
  let done = 0;
  for (let i = 0; i < todo.length; i += 50) {
    const part = todo.slice(i, i + 50);
    toast(`Сохраняю в твой канал: ${done} из ${todo.length}`);
    const got = await tg.forward(from, part, to);
    for (let j = 0; j < part.length; j++) {
      const old = tracks.get(`tg:${d.c}:m${part[j]}`), nid = got[j];
      if (!old || !nid) continue;
      const nt = { ...old, id: `tg:${tgCfg.chatId}:m${nid}`, msgId: nid, from: 'friend' }; delete nt.ext;
      await moveTrack(old, nt); done++;
    }
  }
  toast(done ? `Сохранено в твой канал: ${tracksWord(done)}` : 'Ничего не переслалось');
}
const inCurrentChat = t => t.source === 'tg' && !!tgCfg?.chatId && t.id.startsWith(`tg:${tgCfg.chatId}:`);
let chatEntity = null;
async function resolveChat(tg) {
  if (chatEntity) return chatEntity;
  const c = (await tg.chats()).find(c => c.id === tgCfg.chatId);
  if (!c) throw new Error('Канал не найден. Возможно, ты из него вышел');
  return chatEntity = c.entity;
}
// id по номеру сообщения: после исправления названия файл в посте меняется, а пост остаётся тем же
const tgId = it => `tg:${tgCfg.chatId}:m${it.msgId}`;
function tgByMsg() {
  const m = new Map(), pre = `tg:${tgCfg.chatId}:`;
  for (const t of tracks.values()) if (t.source === 'tg' && t.id.startsWith(pre)) m.set(t.msgId, t);
  return m;
}

// После сбоя связи 20 секунд не дёргаем Telegram: очередь сразу идёт к скачанным трекам, а не ждёт на каждом
const TG_REST = 20000;
let tgDownUntil = 0;
async function fetchFromTg(t) {
  if (!inCurrentChat(t) && !t.ext) throw new Error('Трек из другого канала');
  if (!navigator.onLine) throw netError('Нет интернета');
  if (Date.now() < tgDownUntil) throw netError('Нет связи с Telegram');
  for (let n = 0; ; n++) {
    try {
      const tg = await ensureTg().catch(e => { throw ['auth', 'busy'].includes(e.message) ? e : Object.assign(e, { code: 'net' }); });
      if (!tg.syncReady()) await withTimeout(tg.reconnect(), 15000, 'Telegram не отвечает');
      let it = tgItems.get(t.id);
      if (!it) {
        it = await withTimeout(t.ext ? friendItem(t) : resolveChat(tg).then(c => tg.message(c, t.msgId)), 25000, 'Telegram не отвечает');
        if (!it) throw new Error('Сообщение удалено из канала');
        tgItems.set(t.id, it);
      }
      t.dlp = 0; updateRow(t.id);
      let last = 0;
      const blob = await withStall(beat => tg.download(it, p => { beat(); t.dlp = p; if (Date.now() - last > 700) { last = Date.now(); renderTgCard(); } }), 25000);
      if (!blob?.size) throw netError('Файл пришёл пустым');
      return [blob, it];
    } catch (e) {
      const known = ['auth', 'busy'].includes(e.message) || /^(Сообщение|Канал)/.test(e.message);
      tgItems.delete(t.id); // ссылка на файл в Telegram со временем устаревает: во второй раз берём сообщение заново
      if (n || known || !navigator.onLine) { if (e.code === 'net' || e.message === 'busy' || e.message === 'auth') tgDownUntil = Date.now() + TG_REST; throw e; }
      console.warn('tg retry', e);
    }
  }
}
// blob — файл готов, можно играть; all — сохранён вместе с тегами и обложкой
function downloadJob(t) {
  if (downloads.has(t.id)) return downloads.get(t.id);
  const got = fetchFromTg(t), job = { blob: got.then(x => x[0]) };
  job.all = got.then(async ([blob, it]) => {
    try { await db.put('blobs', t.id, blob); }
    catch (e) { // места нет: трек всё равно сыграет из памяти, просто не останется на устройстве
      throw /quota/i.test((e?.name || '') + (e?.message || '')) ? Object.assign(new Error('На устройстве закончилось место для музыки'), { code: 'quota' }) : e;
    }
    t.downloaded = true; t.size = blob.size; delete t.dlp;
    await withTimeout(enrich(t, blob, it), 30000).catch(e => { console.warn('enrich', t.title, e); return saveTrack(t); });
    updateRow(t.id);
    fulfilWish(t);
    if (t.ident?.status === 'none' && settings.acoustKey) delete t.ident;
    identHunt();
  }).finally(() => { downloads.delete(t.id); delete t.dlp; updateRow(t.id); });
  job.blob.catch(() => {}); job.all.catch(e => { if (e?.code === 'quota') toast(e.message); });
  downloads.set(t.id, job);
  return job;
}
const downloadTrack = t => downloadJob(t).all;

async function startSync() {
  if (sync.running || !tgCfg?.chatId) return;
  Object.assign(sync, { running: true, stop: false, done: 0, total: 0, scanned: 0, error: '' });
  renderTgCard(); keepAwake(true);
  try {
    const tg = await ensureTg();
    initCloud().catch(e => console.warn('sync', e));
    const chat = await resolveChat(tg);
    const skip = new Set(tgCfg.skip || []);
    const needThumb = [], seen = new Set();
    const known = tgByMsg();
    let lastPaint = 0;
    for await (const it of tg.audioMessages(chat)) {
      if (sync.stop) break;
      seen.add(it.msgId);
      const old = known.get(it.msgId);
      if (old) {
        tgItems.set(old.id, it); sync.scanned++;
        if (it.caption && old.caption !== it.caption) { old.caption = it.caption; if (!old.verified && old.ident?.status === 'none') delete old.ident; saveTrack(old); } // подпись появилась — попробуем распознать заново
        if (!old.cover && it.hasThumb) needThumb.push([old, it]);
        if (old.resetName) { // вернуть название как в посте
          const p = parseFileName(it.fileName || '');
          const { title, artist } = postName(it, p); old.title = title || old.title; old.artist = artist;
          delete old.resetName; await saveTrack(old); updateRow(old.id);
        }
        continue;
      }
      const id = tgId(it);
      tgItems.set(id, it);
      sync.scanned++;
      if (skip.has(id) || tracks.has(id)) continue;
      const p = parseFileName(it.fileName || 'Без названия');
      const t = { id, source: 'tg', msgId: it.msgId, fileName: it.fileName, caption: it.caption || undefined, fileTitle: p.title, ...postName(it, p),
        duration: it.duration, size: it.size, mime: it.mime, downloaded: false, addedAt: it.date * 1000 + (it.msgId % 1000) };
      // другое устройство уже могло исправить название этого трека
      const meta = cloud?.trackMeta(id);
      if (meta?.conf && (meta.fixedBy === 'manual' || t.fixedBy !== 'manual')) takeMeta(t, meta);
      tracks.set(id, t); await saveTrack(t);
      if (Date.now() - lastPaint > 4000) { lastPaint = Date.now(); rebuildOrder(); if (view === 'all') render(); renderTgCard(); }
    }
    if (!sync.stop) { peekAt = Date.now(); await sweepGone(tg, chat, seen).catch(e => console.warn('gone', e)); }
    // картинки постов — маленькие, качаем по одной в фоне; сначала ищем в интернете, картинка поста — запасной вариант
    (async () => { for (const [t, it] of needThumb) { if (t.cover || t.artLogo || (!t.artGuess && !t.verified)) continue; const b = await tg.downloadThumb(it).catch(() => null); if (b) await setCover(t, b); } })();
    if (!sync.stop) for (const t of tracks.values()) if (t.resetName && inCurrentChat(t)) {
      const p = parseFileName(t.fileName || ''); t.title = cleanTag(p.title) || p.title || t.title; t.artist = cleanTag(p.artist) || '';
      delete t.resetName; saveTrack(t);
    }
    rebuildOrder(); render(); if (!engine.track) paintNow(); identHunt();
    const todo = order.map(id => tracks.get(id)).filter(t => t.source === 'tg' && !t.downloaded);
    sync.total = todo.length;
    let bad = 0;
    for (let i = 0; i < todo.length; i++) {
      const t = todo[i];
      if (sync.stop) break;
      try { await downloadTrack(t); bad = 0; }
      catch (e) {
        console.warn('download', t.title, e);
        if (e.code === 'quota') throw e;
        // связь пропала: ждём и пробуем тот же трек, а после третьего раза честно говорим, что связи нет
        if (e.code === 'net') { if (++bad >= 3) throw e; await new Promise(r => setTimeout(r, TG_REST + 1000)); i--; continue; }
      }
      sync.done++; renderTgCard();
    }
    tgCfg.lastSync = Date.now(); saveTg();
  } catch (e) {
    const why = String(e.errorMessage || e.message || '');
    // ключ отклонён самим Telegram (две вкладки, завершённый сеанс) — это не «нет связи», а нужен новый вход
    if (/AUTH_KEY|SESSION_REVOKED|SESSION_EXPIRED|USER_DEACTIVATED/.test(why)) e = new Error('auth');
    sync.error = e.code === 'quota' ? e.message : e.message === 'auth' ? 'Нужно войти в Telegram заново' : e.message?.startsWith('Канал') ? e.message : 'Нет связи с Telegram' + (why && why !== 'auth' ? ': ' + why.slice(0, 80) : '');
    if (e.message === 'busy') sync.error = 'Mix открыт в другой вкладке или окне — Telegram работает там. Закрой лишнюю вкладку';
    if (e.message === 'auth') { tgCfg.session = ''; saveTg(); }
    console.warn(e);
  } finally {
    sync.running = false; keepAwake(false); renderTgCard(); updateUsage(); coverHunt();
  }
}

function renderTgCard() {
  const c = $('#tgcard');
  if (!tgCfg?.session || !tgCfg.chatId) {
    c.innerHTML = `<b>Telegram</b><p>${tgCfg?.session ? 'Выбери канал с музыкой' : 'Подключи свой канал с музыкой'}</p><button class="btn primary" data-act="tg">${tgCfg?.session ? 'Выбрать канал' : 'Подключить'}</button>`;
    return;
  }
  const count = order.filter(id => tracks.get(id).source === 'tg').length;
  if (!settings.chanVerified && settings.chanCanary && !chan.running) {
    c.innerHTML = `<b>Проверь канал</b><p>Исправлен первый пост: «${esc(settings.chanCanary)}». Посмотри, что название, обложка и подпись в порядке.</p>
      <button class="btn primary" data-act="chanGo">Всё верно, дальше</button>
      <button class="btn" data-act="chanOff" style="margin-top:6px">Не трогать канал</button>`;
    return;
  }
  if (chan.running && !sync.running) {
    c.innerHTML = `<b>${esc(tgCfg.chatTitle)}</b><p>Исправляю посты в канале: ${chan.done} из ${chan.total}</p><div class="tgprog"><i style="width:${chan.total ? chan.done / chan.total * 100 : 0}%"></i></div>`;
    return;
  }
  if (sync.running) {
    const dl = sync.total ? `Скачано ${sync.done} из ${sync.total}` : `Просмотрено ${sync.scanned} сообщений`;
    const cur = [...tracks.values()].find(t => t.dlp != null);
    const pct = sync.total ? (sync.done + (cur?.dlp || 0)) / sync.total * 100 : 0;
    c.innerHTML = `<b>${esc(tgCfg.chatTitle)}</b><p>${dl}</p><div class="tgprog"><i style="width:${pct}%"></i></div><button class="btn" data-act="tgStop">Остановить</button>`;
    return;
  }
  const when = tgCfg.lastSync ? new Date(tgCfg.lastSync).toLocaleString('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  c.innerHTML = `<b>${esc(tgCfg.chatTitle)}</b><p>${sync.error ? esc(sync.error) : chan.error ? esc(chan.error) : tracksWord(count) + (when ? ', обновлено ' + when : '')}</p>
    <button class="btn" data-act="${sync.error.includes('войти') ? 'tg' : 'tgSync'}">${sync.error.includes('войти') ? 'Войти' : 'Обновить'}</button>
    ${matchMedia('(pointer: fine)').matches ? '<button class="btn pairbtn" data-act="pair">Подключить телефон</button>' : ''}
    ${localFiles().length ? `<button class="btn pairbtn" data-act="upload">Отправить в канал файлы с компьютера (${localFiles().length})</button>` : ''}`;
}

// Пошаговое подключение: ключи → телефон → код → (пароль) → выбор канала
// Ключи из текста страницы my.telegram.org: «App api_id: 1234567», «App api_hash: 32 знака»
export function parseKeys(text) {
  const t = String(text || '');
  const id = t.match(/api_id\D{0,20}?(\d{4,12})/i)?.[1] || t.match(/(?:^|\s)(\d{5,10})(?=\s|$)/)?.[1] || null;
  const hash = t.match(/api_hash\W{0,20}?([0-9a-f]{32})\b/i)?.[1] || t.match(/\b([0-9a-f]{32})\b/i)?.[1] || null;
  return { id, hash };
}
async function openTg() {
  const step = (html) => modal(html);
  const keysStep = () => new Promise(res => {
    const d = step(`<h2>Подключаем Telegram</h2>
      <div class="pairin"><b>Уже подключал Mix на компьютере?</b><span>Нажми там «Подключить телефон» и вставь код сюда.</span>
        <div class="pairrow"><input class="inp" id="pairCode" placeholder="Код с компьютера" autocomplete="off"><button type="button" class="btn" id="pairPaste">Вставить</button></div></div>
      <p>Первый раз? Mix входит в Telegram от твоего имени, как любое приложение для Telegram. Для этого Telegram выдаёт бесплатные ключи — один раз, около пяти минут. <a href="${guideUrl().split('?')[0]}#keys" target="_blank" rel="noopener">Показать с картинками</a></p>
      <ol class="keysteps"><li><b>Открой <a href="https://my.telegram.org/apps" target="_blank" rel="noopener">my.telegram.org</a></b><span>Войди по номеру телефона. Код придёт в сам Telegram, не по СМС. Сайт на английском — это нормально.</span></li>
      <li><b>Создай приложение</b><span>Если просят: App title — <code>Mix</code>, Short name — <code>mixplayer</code>, Platform — <code>Web</code>, остальное пустым → «Create application».</span></li>
      <li><b>Скопируй страницу целиком</b><span>${isTouch() ? 'Выдели весь текст и скопируй' : 'Ctrl+A, затем Ctrl+C'} — Mix сам найдёт в нём App api_id и App api_hash.</span></li></ol>
      <div class="pairrow"><textarea class="inp keypaste" id="keyPaste" rows="2" placeholder="Вставь сюда скопированное" autocomplete="off"></textarea><button type="button" class="btn" id="keyPasteBtn">Вставить</button></div>
      <form><label>api_id</label><input class="inp" name="id" inputmode="numeric" required value="${esc(tgCfg?.apiId || '')}" autocomplete="off">
      <label>api_hash</label><input class="inp" name="hash" required value="${esc(tgCfg?.apiHash || '')}" autocomplete="off">
      <p class="tgsolo">Ключи и вход хранятся только на этом устройстве, Mix никуда их не отправляет. Mix читает список чатов, выбранный канал с музыкой и свой файл синхронизации в «Избранном».</p>
      <div class="err"></div>
      <div class="acts"><button type="button" class="btn" data-x>Отмена</button><button class="btn primary">Продолжить</button></div></form>`);
    $('[data-x]', d).onclick = () => { closeLayer(); res(null); };
    $('form', d).onsubmit = e => {
      e.preventDefault();
      const id = e.target.id.value.trim(), h = e.target.hash.value.trim();
      if (!/^\d{4,12}$/.test(id)) { $('.err', d).textContent = 'api_id — это число из 5–10 цифр со страницы my.telegram.org.'; e.target.id.focus(); return; }
      if (!/^[0-9a-f]{32}$/i.test(h)) { $('.err', d).textContent = 'api_hash — строка из 32 букв и цифр. Проверь, что скопировал её целиком.'; e.target.hash.focus(); return; }
      res({ apiId: id, apiHash: h, d });
    };
    // Вставили всю страницу my.telegram.org (или просто два ключа) — достаём их сами
    const takeKeys = text => {
      const k = parseKeys(text), f = $('form', d);
      if (k.id) f.id.value = k.id; if (k.hash) f.hash.value = k.hash;
      $('.err', d).textContent = k.id && k.hash ? '' : text.trim() ? (k.id || k.hash ? 'Нашёл не всё — допиши недостающий ключ ниже.' : 'Ключи не нашлись. Скопируй страницу my.telegram.org/apps, где написано App api_id.') : '';
      if (k.id && k.hash) $('button.primary', d).focus();
    };
    $('#keyPaste', d).oninput = e => takeKeys(e.target.value);
    $('#keyPasteBtn', d).onclick = async () => { try { const t = await navigator.clipboard.readText(); $('#keyPaste', d).value = t; takeKeys(t); } catch { $('#keyPaste', d).focus(); $('.err', d).textContent = 'Нажми на поле и вставь вручную.'; } };
    const usePair = p => {
      pairChat = p;
      const f = $('form', d); f.id.value = p.i; f.hash.value = p.h;
      f.requestSubmit();
    };
    const tryCode = text => { const p = parsePair(text); if (p) usePair(p); else if (text.trim()) $('.err', d).textContent = 'Код не подошёл. Скопируй его на компьютере ещё раз.'; };
    $('#pairCode', d).oninput = e => tryCode(e.target.value);
    $('#pairPaste', d).onclick = async () => {
      try { tryCode(await navigator.clipboard.readText()); }
      catch { $('#pairCode', d).focus(); $('.err', d).textContent = 'Нажми на поле и вставь код вручную.'; }
    };
    if (pendingPair) { const p = pendingPair; pendingPair = null; usePair(p); }
  });
  const ask = (title, text, label, type = 'text') => () => new Promise((res, rej) => {
    const d = step(`<h2>${title}</h2><p>${text}</p><form><label>${label}</label><input class="inp" name="v" type="${type}" required autocomplete="off">
      <div class="err">${esc(lastErr)}</div><div class="acts"><button type="button" class="btn" data-x>Отмена</button><button class="btn primary">Продолжить</button></div></form>`);
    lastErr = '';
    $('input', d).focus();
    $('[data-x]', d).onclick = () => { cancelled = true; closeLayer(); rej(new Error('cancel')); };
    $('form', d).onsubmit = e => { e.preventDefault(); $('button.primary', d).disabled = true; $('button.primary', d).textContent = 'Проверяю…'; res(e.target.v.value.trim()); };
  });
  let lastErr = '', cancelled = false, fatal = '', pairChat = null;

  if (!tgCfg?.session) {
    const k = await keysStep(); if (!k) return;
    $('button.primary', k.d).textContent = 'Подключаюсь…';
    try {
      const tg = await tgLib();
      await tg.connect({ apiId: k.apiId, apiHash: k.apiHash });
      await tg.login({
        phone: ask('Твой номер', 'Telegram пришлёт код для входа, как при входе в новое приложение.', 'Номер телефона в формате +7…', 'tel'),
        code: ask('Код из Telegram', 'Код пришёл в чат «Telegram» в приложении.', 'Код'),
        password: ask('Облачный пароль', 'У тебя включена двухэтапная проверка. Введи облачный пароль Telegram.', 'Пароль', 'password'),
        // true останавливает вход; иначе библиотека спрашивает номер снова и снова
        onError: e => {
          const m = e.errorMessage || e.message || '';
          if (cancelled) return true;
          if (/API_ID|API_HASH/.test(m)) { fatal = 'Telegram не принял api_id или api_hash. Скопируй их с my.telegram.org ещё раз.'; return true; }
          if (/PHONE_NUMBER_BANNED|FLOOD/.test(m)) { fatal = 'Telegram временно не даёт войти: слишком много попыток. Попробуй позже.'; return true; }
          lastErr = /PHONE_CODE_INVALID/.test(m) ? 'Код не подошёл, проверь и введи снова' : /PHONE_CODE_EXPIRED/.test(m) ? 'Код устарел, введи номер заново' : /PASSWORD_HASH_INVALID/.test(m) ? 'Пароль не подошёл' : /PHONE_NUMBER_INVALID/.test(m) ? 'Номер не подошёл, введи в формате +7…' : m;
          return false;
        },
      });
      tgCfg = { ...(tgCfg || {}), apiId: k.apiId, apiHash: k.apiHash, session: tg.session() };
      await saveTg();
      tgReady = Promise.resolve(tg);
      // канал уже выбран на компьютере
      if (pairChat?.c) {
        tgCfg.chatId = pairChat.c; tgCfg.chatTitle = pairChat.t; await saveTg();
        closeLayer(); renderTgCard(); toast('Telegram подключён. Подтягиваю музыку и настройки');
        startSync();
        return;
      }
    } catch (e) {
      if (cancelled) return;
      const d = step(`<h2>Не получилось подключиться</h2><p>${esc(fatal || e.message)}</p><div class="acts"><button class="btn primary" data-x>Понятно</button></div>`);
      $('[data-x]', d).onclick = closeLayer;
      return;
    }
  }

  // выбор канала
  const d = step(`<h2>Откуда брать музыку?</h2><p>Выбери свой канал. Mix скачает из него все аудиофайлы и будет подтягивать новые.</p>
    <input class="inp" placeholder="Найти канал" id="chq"><ul class="chats" id="chl"><li style="color:var(--mist);padding:10px">Загружаю список чатов…</li></ul>`);
  let list = [];
  try { const tg = await ensureTg(); list = await tg.chats(); }
  catch { $('#chl', d).innerHTML = '<li class="err" style="padding:10px">Не удалось получить список чатов. Проверь интернет и попробуй ещё раз.</li>'; return; }
  const draw = q => $('#chl', d).innerHTML = (q.trim() ? findIn(q, list, c => c.title) : list).map(c =>
    `<li><button data-c="${esc(c.id)}"><span class="ava" style="--ch:${hash(c.title)}">${esc(c.title[0]?.toUpperCase() || '?')}</span><span>${esc(c.title)}<small>${c.isChannel ? 'Канал' : c.title === 'Избранное' ? 'Твои сохранённые сообщения' : 'Группа'}</small></span></button></li>`).join('');
  draw('');
  $('#chq', d).oninput = e => draw(e.target.value);
  $('#chl', d).onclick = e => {
    const b = e.target.closest('[data-c]'); if (!b) return;
    if (sync.running) { sync.stop = true; toast('Сначала останавливаю текущую загрузку, выбери канал ещё раз через пару секунд'); return; }
    const c = list.find(x => x.id === b.dataset.c);
    tgCfg.chatId = c.id; tgCfg.chatTitle = c.title; chatEntity = c.entity; saveTg();
    closeLayer(); renderTgCard(); startSync();
  };
}

async function updateUsage() {
  const u = await db.usage();
  const size = u?.usage ? `На устройстве: ${(u.usage / 1073741824).toFixed(u.usage > 1e10 ? 0 : 1).replace('.', ',')} ГБ` : '';
  const s = cloudStatus?.state;
  const line = !cloud ? '' : s === 'syncing' ? 'Синхронизирую…' : s === 'offline' || s === 'retry' ? 'Синхронизация позже: нет связи' : s === 'auth' ? 'Синхронизация: нужно войти в Telegram' : s === 'error' ? 'Синхронизация: обнови плеер на этом устройстве' : 'Устройства синхронизированы';
  $('#store').textContent = [size, line].filter(Boolean).join('. ');
}

// ---------- системный плеер (экран блокировки, кнопки наушников) ----------
// Обложки для экрана блокировки готовим заранее: на заблокированном iPhone страница почти спит
// и не успевает перерисовать картинку в момент смены трека
async function lockArtFor(t) {
  const k = t.id + (t.cover ? ':c' : t.art ? ':a' : ':-');
  if (lockArt.has(k)) return lockArt.get(k);
  const art = await artworkFor(t.cover ? await db.get('covers', t.id) : t.art ? await fetchArt(t.art).catch(() => null) : null);
  if (t.cover || t.art) { lockArt.set(k, art); if (lockArt.size > 24) lockArt.delete(lockArt.keys().next().value); }
  return art;
}
const setMeta = (t, artwork) => { try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist || '', album: t.album || '', artwork }); } catch {} };
async function mediaMeta(t) {
  if (!('mediaSession' in navigator) || !t) return;
  const k = t.id + (t.cover ? ':c' : t.art ? ':a' : ':-');
  // сразу: готовая обложка или хотя бы название, без ожидания
  setMeta(t, lockArt.get(k) || [{ src: new URL('icons/icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' }]);
  if (!lockArt.has(k)) { const artwork = await lockArtFor(t); if (engine.track === t) setMeta(t, artwork); }
  // и сразу готовим следующий трек
  const nx = getT(neighbour(t.id, 1)); if (nx) setTimeout(() => lockArtFor(nx).catch(() => {}), 1500);
}
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  const h = { play: () => engine.track ? engine.resume() : toggle(), pause: () => engine.pause(), nexttrack: next, previoustrack: prev, seekto: e => engine.seek(e.seekTime) };
  // iOS иногда забывает обработчики, поэтому ставим их заново при смене трека
  const bind = () => { for (const [k, f] of Object.entries(h)) try { ms.setActionHandler(k, f); } catch {} };
  bind();
  engine.addEventListener('track', bind);
  setInterval(() => { if (engine.track && engine.duration) try { ms.setPositionState({ duration: engine.duration, position: Math.min(engine.position, engine.duration), playbackRate: 1 }); } catch {} }, 2000);
}

// ---------- личный пульт в приложении Claude (js/remote.js) ----------
function remoteState() {
  const t = engine.track, now = Date.now(); const k = settings.skin || ''; if (!t) return { on: false, k, q: [] }; // k: тема, под неё рисуется и виджет
  const one = x => ({ t: (x.title || '').slice(0, 120), a: (x.artist || '').slice(0, 80), d: Math.round((x.duration || 0) * 1000), c: coverOf(x.art) });
  const pos = engine.position, rate = settings.speed || 1, cur = { ...one(t), d: Math.round((engine.duration || t.duration || 0) * 1000) };
  if (engine.paused) cur.p = Math.round(pos * 1000); else cur.s = Math.round(now - pos * 1000);
  const q = [cur], ids = new Set([t.id]), list = [...userQueue, ...queue.slice(queue.indexOf(queue.includes(t.id) && t.id !== fromUser ? t.id : queueAnchor) + 1)];
  let at = now + Math.max(0, (engine.mixAt ?? engine.duration - Math.min(settings.cf || 0, 3)) - pos) * 1000 / rate;
  for (const id of list) {
    if (q.length >= 20 || at - now > 36e5) break;
    const n = getT(id); if (!n || ids.has(id)) continue; ids.add(id);
    const head = settings.trim ? n.bounds?.s || 0 : 0, end = (settings.trim && n.bounds?.e) || n.duration || 0;
    q.push({ ...one(n), s: Math.round(at - head * 1000) }); at += Math.max(5, end - head - Math.min(settings.cf || 0, 3)) * 1000 / rate;
  }
  return { on: !engine.paused, k, q };
}
for (const ev of ['track', 'state']) engine.addEventListener(ev, remoteTouch);
setInterval(remoteTouch, 5000); // очередь меняют из многих мест: раз в 5 секунд сверяем, повторно то же самое не шлётся
remoteStart({ state: remoteState, cmd: c => c === 'play' ? (engine.paused ? (engine.track ? engine.resume() : toggle()) : 0) : c === 'pause' ? (engine.paused ? 0 : engine.pause()) : c === 'next' ? next() : prev() });

// ---------- виджет на рабочем столе Windows (js/desk.js) ----------
deskStart({ engine, toggle, next, prev, theme: () => settings.skin || '', random: () => !!settings.skinRnd, lang: () => settings.lang === 'en' ? 'en' : 'ru', speed: () => engine.baseRate || 1, wordTimes, lyr: () => engine.track && lyrFor === engine.track.id ? lyr : null,
  art: async t => (t.cover ? await coverUrl(t.id).catch(() => '') : t.art) || '', after: () => { const n = engine.nextTrack || (curId && getT(neighbour(curId, 1))); return n && n.id !== curId ? n : null; } });

// ---------- события ----------
// Зажатие кнопок, как в плеере Telegram: «вперёд» играет ускоренно и разгоняется, «назад» перематывает рывками
const HOLD_MS = 350, HOLD_RATES = [2, 3, 4];
let hold = null, skipClick = false;
function holdStart(btn) {
  if (hold || !engine.track || engine.paused) return; // второй палец прежнее удержание не затирает: иначе песня оставалась ускоренной
  const dir = btn.dataset.act;
  hold = { btn, dir, active: false, timer: setTimeout(() => {
    if (dir === 'next' && !engine.holdStart(HOLD_RATES[0])) { hold = null; return; }
    hold.active = true; hold.at = Date.now();
    btn.classList.add('holding');
    hold.tick = setInterval(holdTick, 100);
  }, HOLD_MS) };
}
// шары фона крутятся быстрее, пока зажато «вперёд»
function orbSpeed(k) { for (const el of document.querySelectorAll('.orbs, .orbs span')) for (const a of el.getAnimations()) a.playbackRate = k; }
function holdTick() {
  const t = (Date.now() - hold.at) / 1000;
  if (hold.dir === 'next') {
    const rate = HOLD_RATES[Math.min(HOLD_RATES.length - 1, Math.floor(t / 1.5))];
    if (rate !== hold.rate) { hold.rate = rate; engine.setRate(rate); orbSpeed(rate * 2); }
    paintProgress();
    // дошли до конца трека — следующий начинается обычным образом
    if (engine.position >= engine.duration - 1.5) { const h = hold; holdStop(true); h && next(); }
  } else if (Date.now() - (hold.step || 0) > 400) {
    hold.step = Date.now();
    engine.seek(Math.max(0, engine.position - (t > 3 ? 12 : 6)));
  }
}
function holdStop(ended) {
  orbSpeed(1);
  const h = hold; hold = null;
  if (!h) return;
  clearTimeout(h.timer); clearInterval(h.tick);
  h.btn.classList.remove('holding');
  if (!h.active) return;
  skipClick = true; // отпускание не должно ещё и переключить трек
  setTimeout(() => { skipClick = false; }, 400);
  if (h.dir === 'next' && !ended) engine.holdEnd();
  paintProgress();
}
for (const btn of $$('[data-act=next], [data-act=prev]')) {
  btn.addEventListener('pointerdown', () => holdStart(btn));
  btn.addEventListener('contextmenu', e => e.preventDefault()); // долгое нажатие на телефоне
}
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => holdStop());
document.addEventListener('click', e => { if (skipClick && e.target.closest('[data-act=next], [data-act=prev]')) { skipClick = false; e.stopImmediatePropagation(); } }, true);
document.addEventListener('click', async e => {
  const pl = e.target.closest('[data-play]')?.dataset.play;
  if (pl) { waveMode = false; buildQueue(pl, order); playId(pl); return; }
  if (e.target.closest('.dialog [data-view]')) closeLayer();
  if (e.target.closest('.emptyplayer [data-view], .emptyplayer [data-act]') && !document.body.classList.contains('pmob')) $('#full').classList.remove('open');
  const kn = e.target.closest('[data-knob]'); if (kn) { const [k, v] = kn.dataset.knob.split(':'); settings[k] = settings[k] === v ? '' : v; saveSettings(); if (waveMode && engine.track) { const keep = queue.slice(0, queue.indexOf(curId) + 1); queue = queueBase = [...keep, ...nextWave(waveLibrary().filter(t => !keep.includes(t.id)), currentTaste(), { count: 30, history: recentIds(), after: engine.track }).map(t => t.id)]; engine.refreshNext(); paintNext(); } renderWave(); toast('Волна подстроилась'); return; }
  const lf = e.target.closest('[data-libf]'); if (lf) { libFilter = lf.dataset.libf; render(); return; }
  const a = e.target.closest('[data-act]')?.dataset.act;
  if (a === 'heroPlay' || a === 'heroShuffle') { playAllOf(a === 'heroShuffle'); return; }
  if (!engine.track && (a === 'lyrics' || e.target.closest('#npLike, #fLike, #npAdd'))) { needTrack(); return; }
  if (a === 'toggle') toggle();
  else if (a === 'next') { if (!e.detail || claim(next, 500)) next(); } // без пальца и мыши (клавиатура) подряд можно
  else if (a === 'prev') { if (!e.detail || claim(prev, 500)) prev(); }
  else if (a === 'shuffle') {
    settings.shuffle = !settings.shuffle; saveSettings();
    if (curId && !waveMode) queue = settings.shuffle ? smartShuffle(curId, queueBase.length ? queueBase : queue) : queueBase.slice();
    engine.refreshNext(); paintState();
  } else if (a === 'repeat') { settings.repeat = !settings.repeat; saveSettings(); engine.refreshNext(); paintState(); }
  else if (a === 'waveStart') startWave();
  else if (a === 'random') playRandom();
  else if (a === 'dayPlay') { const ids = dayIds(); if (ids.length) { waveMode = false; queue = queueBase = ids; playId(ids[0]); paintState(); } }
  else if (a === 'waveMore') {
    waveSeen = [...waveSeen, ...sug.items.map(s => ({ artist: s.artist, title: s.title }))].slice(-400);
    db.put('kv', 'waveSeen', waveSeen);
    sug.items = []; loadSuggestions();
  }
  else if (a === 'listen') openListen();
  else if (a === 'import') openImport();
  else if (a === 'setMix') openMix();
  else if (a === 'offline') downloadAll(viewIds());
  else if (a === 'nowCard') shareSong(engine.track);
  else if (a === 'yearCard') openYear();
  else if (a?.startsWith('yearCard:')) openYear(+a.slice(9));
  else if (a === 'mixTrim') { settings.trim = !settings.trim; engine.setTrim(settings.trim); engine.refreshNext(); saveSettings(); }
  else if (a === 'mixNorm') { settings.norm = settings.norm === false; engine.setNorm(settings.norm); saveSettings(); }
  else if (a?.startsWith('eqp:')) { const p = a.slice(4); if (EQ_PRESETS[p]) { settings.eq = EQ_PRESETS[p].slice(); settings.eqPreset = p; engine.setEq(settings.eq); saveSettings(); } }
  else if (a?.startsWith('speed:')) { settings.speed = +a.slice(6); engine.setSpeed(settings.speed); saveSettings(); toast(settings.speed === 1 ? 'Обычная скорость' : settings.speed > 1 ? 'Speed up' : 'Slowed'); layer.querySelectorAll('[data-act^="speed:"]').forEach(b => b.classList.toggle('on', +b.dataset.act.slice(6) === settings.speed)); paintMixChip?.(); }
  else if (a === 'syncNow') { cloud ? cloud.push().then(r => { toast(r?.ok === false ? 'Синхронизация не удалась: ' + (r.error || 'нет связи') : 'Синхронизировано'); if (view === 'settings') render(); }) : (initCloud().then(() => cloud?.push()).catch(() => toast('Сначала подключи Telegram'))); }
  else if (a === 'collab') openCollab();
  else if (a === 'plPic') openPlPic(view);
  else if (a === 'sharePl') { const pl = lib.playlists.find(p => p.id === view); if (pl) sharePlaylist(pl); }
  else if (a === 'openStats') window.open(dashboard(), '_blank', 'noopener');
  else if (a === 'setEq') openEq();
  else if (a === 'about') window.open('about.html?lang=' + (document.documentElement.lang === 'en' ? 'en' : 'ru'), '_blank', 'noopener');
  else if (a === 'copyInvite') { try { await navigator.clipboard.writeText(guideUrl()); toast('Ссылка скопирована'); } catch { toast(guideUrl()); } }
  else if (a?.startsWith('cfx:')) { settings.coverFx = a.slice(4); await saveSettings(); render(); }
  else if (a === 'report') openReport();
  else if (a === 'logShow') modal(`<h2>Журнал ошибок</h2><pre class="logbox">${esc(logText() || 'Пусто')}</pre>`);
  else if (a === 'logCopy') { try { await navigator.clipboard.writeText(logText()); toast('Скопировано'); } catch { toast('Не получилось скопировать'); } }
  else if (a === 'logSend') {
    if (false) {}
    else try { const tg = await ensureTg(); await tg.sendJson(await tg.peer('me'), logText(), `mix-log-${new Date().toISOString().slice(0, 10)}.txt`); toast('Отправлено в «Избранное»'); } catch (e) { toast('Не получилось: ' + (e.message || 'нет связи')); }
  }
  else if (a === 'logClear') { try { localStorage.removeItem('mixLog'); } catch {} render(); toast('Журнал очищен'); }
  else if (a?.startsWith('sleep:')) window.setSleep(+a.slice(6));
  else if (a?.startsWith('tabpin:')) { const k = a.slice(7); let t = tabIds(); t = k === 'reset' ? null : t.includes(k) ? t.filter(x => x !== k) : t.length >= 7 ? (toast('Максимум 7 разделов'), t) : [...t, k]; if (t && !t.length) return toast('Нужен хотя бы один раздел'); settings.tabs = t || undefined; await saveSettings(); renderTabs(); render(); }
  else if (a?.startsWith('lytr:')) { settings.lyTrans = a.slice(5); await saveSettings(); render(); if (lyricsOn) paintLyrics(); }
  else if (a?.startsWith('artstyle:')) { settings.artStyle = a.slice(9); await saveSettings(); render(); }
  else if (a?.startsWith('foot:')) { const k = a.slice(5), f = footIds(); settings.foot = k === 'reset' ? undefined : f.includes(k) ? f.filter(x => x !== k) : [...f, k]; await saveSettings(); paintFoot(footIds()); render(); }
  else if (a === 'rndSkin') { // режим: каждый запуск — другая тема. Нажал ещё раз или выбрал тему сам — выключен
    settings.skinRnd = !settings.skinRnd; if (settings.skinRnd) { settings.skin = otherSkin(); settings.skinNext = otherSkin(); toast('Теперь при каждом запуске новая тема'); }
    await saveSettings(); setSkin(); }
  else if (a?.startsWith('skin:')) { settings.skin = a.slice(5); settings.skinRnd = false; await saveSettings(); setSkin(); }
  else if (a?.startsWith('bg:')) { settings.bgTheme = a.slice(3); await saveSettings(); setBgTheme(); paintCoverBg(); render(); }
  else if (a?.startsWith('lang:')) { settings.lang = a.slice(5); await saveSettings(); location.reload(); }
  else if (a === 'invite') openInvite();
  else if (a === 'pmLib') { if (pmodeOn()) document.body.classList.toggle('libshut'); else closeFull(); }
  else if (a === 'pfEdit') editProfile();
  else if (a === 'pfAva') pickAvatar();
  else if (a === 'pfBanner') pickBanner();
  else if (a === 'pfLook') editLook();
  else if (a === 'pfShare') shareProfile();
  else if (a?.startsWith('pfTier:')) shareTier(a.slice(7));
  else if (a?.startsWith('pfFav:')) pickFav(a.slice(6));
  else if (a === 'pfAvaDel') { delete prof().avatar; saveProfile(); closeLayer(); render(); }
  else if (a === 'pfFriend') addFriend();
  else if (a === 'pfUnfriend') { const id = view.slice(7); settings.friends = (settings.friends || []).filter(f => f.id !== id); saveSettings(); view = 'profile'; render(); }
  else if (a === 'dupsAll') { for (const g of dupGroups()) { const k = bestCopy(g); for (const t of g) if (t !== k) dropTrack(t.id, k.id); } saveLib(); saveQueue(); rebuildOrder(); render(); toast('Лишние копии убраны'); }
  else if (a === 'lyrics') { if (engine.track) setLyrics(!lyricsOn); }
  else if (a === 'acoust') openAcoust();
  else if (a === 'identAll') {
    let n = 0;
    for (const t of tracks.values()) {
      if (t.previewOnly || t.conf || t.fixedBy === 'manual' || t.ident?.status === 'kept') continue;
      if (t.verified && ['ok', 'audd'].includes(t.sound?.st)) continue;
      delete t.ident; delete t.sound; delete t.renew; t.verified = false; n++; saveTrack(t);
    }
    for (const t of tracks.values()) if (!t.previewOnly && t.albumV) { delete t.albumV; delete t.albumNext; saveTrack(t); } // альбомы тоже ищем заново
    soundSkip.clear(); identState.done = 0; identState.total = n;
    toast(n ? `Ищу заново: ${tracksWord(n)}. Это идёт в фоне` : 'Все названия уже подтверждены. Уточняю альбомы');
    renderFix(); identHunt(); setTimeout(soundHunt, 2000);
  }
  else if (a === 'acceptAll') {
    const list = [...tracks.values()].filter(t => t.ident?.status === 'found' && !t.verified);
    e.target.closest('button').disabled = true;
    for (const t of list) await acceptFix(t, t.ident.cand);
    render(); toast('Исправлено: ' + tracksWord(list.length));
  }
  else if (a === 'more') openMore();
  else if (a === 'pair') openPair();
  else if (a === 'upload') askUpload();
  else if (a === 'musicBot') askMusicBot(() => render());
  else if (a === 'artistAll') { artistAll = true; render(); }
  else if (a?.startsWith('stats:')) { statsPeriod = a.slice(6); render(); }
  else if (a === 'tg') openTg();
  else if (a === 'playAllNow') { const ids = order.filter(id => getT(id)); if (ids.length) { if (view !== 'all') { view = 'all'; render(); } playFromView(ids[0]); } }
  else if (a === 'relogin') { if (confirm('Войти в Telegram заново? Канал, музыка, лайки и плейлисты останутся.')) { try { (await tgLib()).logout?.(); } catch {} tgReady = null; tgCfg.session = ''; saveTg(); renderTgCard(); openTg(); } }
  else if (a === 'tgSync') startSync();
  else if (a === 'tgStop') { sync.stop = true; }
  else if (a === 'chanGo') { settings.chanVerified = true; saveSettings(); chanQueue(); }
  else if (a === 'chanOff') {
    settings.writeChannel = false; settings.chanVerified = false; settings.chanCanary = ''; saveSettings();
    for (const t of tracks.values()) if (t.chanPending) { t.chanPending = false; saveTrack(t); }
    renderTgCard(); toast('Канал больше не меняем. Названия исправляются только в Mix');
  }
  else if (a === 'files') $('#fileInput').click();
  else if (a === 'newPlaylist') { const p = await newPlaylist(); if (p) { view = p.id; render(); } }
  else if (a === 'delPlaylist') {
    const p = lib.playlists.find(x => x.id === view);
    if (p && confirm(`Удалить плейлист «${p.name}»? Треки останутся в библиотеке.`)) { lib.playlists = lib.playlists.filter(x => x !== p); view = 'all'; saveLib(); render(); }
  }
  const v = e.target.closest('[data-view]')?.dataset.view;
  if (v) {
    if (v !== view) { navStack.push({ v: view, top: $('#main').scrollTop, q: query }); if (navStack.length > 50) navStack.shift(); history.pushState({ mix: navStack.length }, ''); }
    artistAll = false;
    if (v !== view) setQuery('');
    view = v; $('#main').scrollTop = 0; render();
    const mainEl = $('#main'); mainEl.classList.remove('fadein'); void mainEl.offsetWidth; mainEl.classList.add('fadein');
    if (v === 'smart:day') fillDayFresh();
    if ((v === 'wave' || (v === 'smart:day' && settings.waveSimilar && dayMix && !dayMix.fresh.length)) && !sug.items.length && tracks.size && navigator.onLine) loadSuggestions();
  }
});
$('#disc').addEventListener('click', e => {
  const li = e.target.closest('[data-pi]'); if (!li) return;
  const s = popular[+li.dataset.pi]; if (!s) return;
  const b = e.target.closest('[data-miss]');
  if (b?.dataset.miss === 'find') { findInTelegram(s); return; }
  if (b) { addWish(s); toast('Добавлено в «Хочу скачать»'); b.disabled = true; return; }
  if (s.own) { waveMode = false; queue = queueBase = popular.filter(x => x.own).map(x => x.own); playId(s.own); }
  else if (s.preview) { waveMode = false; const v = previewTrack(s); queue = queueBase = [v.id]; playId(v.id); }
});
$('#rows').addEventListener('click', e => {
  const k = e.target.closest('[data-keep]');
  if (k) { const g = dupGroups()[+k.dataset.g]; if (g) { for (const t of g) if (t.id !== k.dataset.keep) dropTrack(t.id, k.dataset.keep); saveLib(); saveQueue(); rebuildOrder(); render(); toast('Оставлена одна копия'); } return; }
  const p = e.target.closest('[data-stat-play]'); if (!p) return;
  const ids = [...$('#rows').querySelectorAll('[data-stat-play]')].map(x => x.dataset.statPlay);
  waveMode = false; queue = queueBase = ids; playId(p.dataset.statPlay);
});
$('#extra').addEventListener('click', e => {
  const sp = e.target.closest('[data-stat-play]');
  if (sp) { waveMode = false; queue = queueBase = [...$('#extra').querySelectorAll('[data-stat-play]')].map(x => x.dataset.statPlay); playId(sp.dataset.statPlay); return; }
  const b = e.target.closest('[data-miss]'), li = e.target.closest('[data-mi]');
  const sng = li && albumMissing[+li.dataset.mi]; if (!sng) return;
  if (!b) { if (sng.preview) { waveMode = false; const v = previewTrack(sng); queue = queueBase = [v.id]; playId(v.id); } else toast('Этого трека у тебя нет. Плюс добавит его в «Хочу скачать»'); return; }
  if (b.dataset.miss === 'find') { findInTelegram(sng); return; }
  addWish(sng); toast('Добавлено в «Хочу скачать»'); b.disabled = true;
});
$('#main').addEventListener('change', e => {
  if (e.target.id === 'writeChan') { settings.writeChannel = e.target.checked; saveSettings(); }
  if (e.target.id === 'setLite') { settings.lite = e.target.checked; document.body.classList.toggle('lite', settings.lite); saveSettings(); }
  if (e.target.id === 'setNorm') { settings.norm = e.target.checked; engine.setNorm(settings.norm); saveSettings(); }
  if (e.target.id === 'setTrim') { settings.trim = e.target.checked; engine.setTrim(settings.trim); saveSettings(); engine.refreshNext(); }
  if (e.target.id === 'waveSim') {
    settings.waveSimilar = e.target.checked; saveSettings();
    if (!settings.waveSimilar && waveMode) { queue = queueBase = queue.filter(id => id === curId || getT(id)?.source !== 'preview'); engine.refreshNext(); paintNext(); }
    else if (waveMode) { injectPreviews(); engine.refreshNext(); paintNext(); }
  }
});
$('#rows').addEventListener('click', async e => {
  if ($('#rows').dataset.noclick) return;
  const gh = e.target.closest('.row.ghost');
  if (gh) {
    const sng = albumMissing[+gh.dataset.mi], b = e.target.closest('[data-miss]'); if (!sng) return;
    if (!b) toast('Этого трека у тебя нет. Плюс добавит его в «Хочу скачать»');
    else if (b.dataset.miss === 'find') findInTelegram(sng);
    else { addWish(sng); toast('Добавлено в «Хочу скачать»'); b.disabled = true; }
    return;
  }
  const fx = e.target.closest('[data-fix]');
  if (fx) {
    const t = tracks.get(fx.closest('.fix').dataset.id);
    if (fx.dataset.fix === 'ok') { fx.disabled = true; await acceptFix(t, { ...t.ident.cand, source: t.ident.cand.source === 'sound' ? 'sound' : 'manual' }); renderFix(); }
    else if (fx.dataset.fix === 'audd') {
      fx.disabled = true; fx.textContent = 'Слушаю…';
      try {
        const { recognizeTrack } = await import('./listen.js');
        const r = await recognizeTrack(await loadAudio(t), { token: settings.auddToken });
        if (r) { t.ident = { status: 'found', cand: { ...officialName(t, r), album: r.album || '', art: r.art || null, source: 'sound', score: .9 } }; await saveTrack(t); }
        else toast('Сервис тоже не узнал этот трек');
      } catch (err) { toast(err.message || 'Не получилось распознать'); }
      renderFix();
    }
    else if (fx.dataset.fix === 'keep') { t.verified = true; t.ident = { status: 'kept' }; await saveTrack(t); renderFix(); coverHunt(); }
    else openFind(t);
    return;
  }
  const wb = e.target.closest('[data-wish]');
  if (wb) {
    const w = wishes().find(x => x.key === wb.closest('.sug').dataset.w); if (!w) return;
    if (wb.dataset.wish === 'find') findInTelegram(w);
    else if (wb.dataset.wish === 'del') removeWish(w);
    else {
      waveMode = false;
      const ids = wishes().filter(x => x.preview).map(x => previewTrack(x).id);
      queue = queueBase = ids;
      playId(previewTrack(w).id);
    }
    return;
  }
  const sb = e.target.closest('[data-sug]');
  if (sb) {
    const s = sug.items[+sb.closest('.sug').dataset.i]; if (!s) return;
    const a = sb.dataset.sug, key = fxKey(s.artist, s.title);
    if (a === 'play') {
      const same = previewEl && !previewEl.paused && previewEl.src === s.preview;
      stopPreview();
      $$('[data-sug=play]').forEach(b => { b.classList.remove('on'); b.innerHTML = '<svg><use href="#i-play"/></svg>'; });
      if (!same) {
        if (engine.track && !engine.paused) engine.pause();
        stopPreview(); previewEl = new Audio(s.preview); previewEl.volume = .8; previewEl.play().catch(() => {});
        sb.classList.add('on'); sb.innerHTML = '<svg><use href="#i-pause"/></svg>';
        previewEl.onended = () => { sb.classList.remove('on'); sb.innerHTML = '<svg><use href="#i-play"/></svg>'; };
      }
    } else if (a === 'add') openAddMenu(sb, previewTrack(s));
    else if (a === 'copy') copyName(s);
    else if (a === 'like') {
      if (waveFx['l:' + key]) delete waveFx['l:' + key];
      else waveFx['l:' + key] = { artist: s.artist, title: s.title, at: Date.now(), seed: s.seed };
      saveLib(); renderWave();
    } else if (a === 'no') {
      stopPreview();
      waveFx['d:' + key] = { artist: s.artist, title: s.title, at: Date.now(), seed: s.seed };
      delete waveFx['l:' + key];
      sug.items = sug.items.filter(x => x !== s);
      saveLib(); renderWave();
    }
    return;
  }
  const row = e.target.closest('.row'); if (!row) return;
  const id = row.dataset.id;
  const pv = getT(id)?.source === 'preview' && getT(id); // новое в «Миксе дня»: ещё не в библиотеке
  if (e.target.closest('[data-like]')) { if (pv) { try { await likePreview(pv); } catch { toast('Не получилось, проверь интернет'); } } else toggleLike(id); return; }
  if (e.target.closest('[data-add]') || (pv && e.target.closest('[data-more]'))) { openAddMenu(e.target.closest('[data-add], [data-more]'), getT(id)); return; }
  if (e.target.closest('[data-more]')) { const r = e.target.closest('[data-more]').getBoundingClientRect(); openMenu(id, r.left - 180, r.bottom + 6); return; }
  playFromView(id);
});
$('#rows').addEventListener('contextmenu', e => { const row = e.target.closest('.row'); if (!row) return; e.preventDefault(); openMenu(row.dataset.id, e.clientX, e.clientY); });
async function likePreview(t) {
  const real = libIdOf(t) ? tracks.get(libIdOf(t)) : await keepPreview(t), k = 'l:' + fxKey(t.artist, t.title);
  if (lib.likes.has(real.id)) delete waveFx[k]; else waveFx[k] = { artist: t.artist, title: t.title, at: Date.now(), seed: t.seed };
  toggleLike(real.id); updateRow(t.id);
}
function toggleLike(id) {
  lib.likes.has(id) ? lib.likes.delete(id) : lib.likes.add(id);
  saveLib(); updateRow(id); paintLike(); renderNav();
  if (view === 'liked') render();
}
$('#npLike').onclick = $('#fLike').onclick = async () => {
  const t = engine.track; if (!t) return;
  try {
    if (t.source === 'preview') await likePreview(t); else toggleLike(t.id);
  } catch { toast('Не получилось, проверь интернет'); }
};
$('#miniBtn').hidden = !canMini();
$('#miniBtn').onclick = () => openMini(engine, { toggle, next, prev }, async t => t.cover ? coverUrl(t.id) : t.art || null).then(ok => { if (ok === false) toast('Браузер заблокировал окно мини-плеера. Разреши всплывающие окна для этой страницы'); });
$('#npAdd').onclick = e => openAddMenu(e.currentTarget);
$('#fAdd').onclick = e => openAddMenu(e.currentTarget);
$('#sort').onchange = e => { settings.sort = e.target.value; saveSettings(); $('#main').scrollTop = 0; render(); };
// «вперемешку» — разовое: перемешивает только эту очередь, общий режим перемешивания не трогает
function playAllOf(shuf) {
  const ids = viewIds(); if (!ids.length) return;
  waveMode = false;
  const first = shuf ? ids[Math.random() * ids.length | 0] : ids[0];
  queueBase = ids.slice(); queue = shuf ? smartShuffle(first, ids) : ids.slice();
  playId(first); paintState();
}
$('#playAll').onclick = () => playAllOf(view !== 'smart:day'); // микс дня уже собран по порядку
$('#addFiles').onclick = () => $('#fileInput').click();
$('#main').addEventListener('scroll', e => {
  if (listTick) return;
  listTick = true;
  requestAnimationFrame(() => { listTick = false; $('.head').classList.toggle('stuck', e.target.scrollTop > 8); if (listIds.length) paintList(); });
}, { passive: true });
addEventListener('resize', () => { listFrom = -1; if (listIds.length) paintList(); });
$('#fileInput').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
// поиск открывается сверху, а когда его стёрли, список возвращается на прежнее место
let qT, qFrom = null;
function setQuery(q) { clearTimeout(qT); query = q; qFrom = null; if ($('#search').value !== q) $('#search').value = q; }
$('#search').oninput = e => { clearTimeout(qT);
  const rc = remoteCode(e.target.value); // код личного пульта: в поиск и в сеть он не уходит
  if (rc) { if (rc !== 'part') { e.target.value = ''; toast(rc === 'on' ? 'Пульт подключён' : 'Пульт отключён'); } return; }
  qT = setTimeout(() => {
  const q = e.target.value.trim(), m = $('#main'); if (q === query) return; if (!query) qFrom = { view, top: m.scrollTop };
  query = q; const back = !q && qFrom?.view === view ? qFrom.top : 0; m.scrollTop = 0; render(); if (back) { m.scrollTop = back; listFrom = -1; paintList(); }
}, 120); };
$('#mixChip').onclick = () => layer.querySelector('.mixviz') ? closeLayer() : openMix();
$('#eqBtn').onclick = $('#fEq').onclick = () => layer.querySelector('.eqgraph') ? closeLayer() : openEq();
$('#queueBtn').onclick = $('#fQueue').onclick = openQueue;
$('#fMix').onclick = () => layer.querySelector('.mixviz') ? closeLayer() : openMix();
const openFull = () => { stackKey = null; paintStack(); $('#full').classList.add('open'); skinCall('state'); if (engine.track && navigator.onLine) loadLyrics().then(() => paintPeek(engine.position)).catch(() => {}); };
const closeFull = () => { $('#full').classList.remove('open'); setLyrics(false); };
$('#fArtist').addEventListener('click', () => { if ($('#fArtist').dataset.view) closeFull(); });
$('#npArtist').addEventListener('click', () => { if ($('#npArtist').dataset.view) setTimeout(closeFull, 0); });
$('.np').addEventListener('click', e => { if (isPhone() && !e.target.closest('button:not(#openFull)')) openFull(); });
setupRowSwipe($('#rows'), id => addToQueue(id), id => pickPlaylist(id));
setupGestures({ full: $('#full'), stack: $('#stack'), mini: $('#bar'), onClose: closeFull, onOpen: openFull, onNext: () => claim(next), onPrev: () => claim(prev) });
$('#vol').oninput = () => { settings.vol = +$('#vol').value; engine.setVolume(settings.vol / 100); paintVol(); saveSettings(); };
function paintVol() {
  const e = $('#vol'), b = volBtn, off = !settings.vol; e.style.setProperty('--p', settings.vol + '%'); e.title = tr('Громкость') + ' ' + settings.vol + '%';
  b.classList.toggle('mute', off); b.querySelector('use').setAttribute('href', off ? '#i-mute' : '#i-vol'); b.title = tr(off ? 'Включить звук' : 'Выключить звук');
}
// все способы менять громкость идут через сам ползунок: его слушают и ручки тем
const setVol = v => { $('#vol').value = Math.max(0, Math.min(100, Math.round(v))); $('#vol').dispatchEvent(new Event('input', { bubbles: true })); };
$('#volBtn').onclick = () => { if (settings.vol) { settings.volWas = settings.vol; setVol(0); } else setVol(settings.volWas || 60); };
for (const el of [$('#vol'), $('#volBtn')]) el.addEventListener('wheel', e => { e.preventDefault(); if (e.deltaY) setVol(settings.vol + (e.deltaY < 0 ? 5 : -5)); }, { passive: false });
$('#openFull').onclick = openFull;
$('#closeFull').onclick = () => { if (pmodeOn()) { document.body.classList.toggle('libshut'); return; } $('#full').classList.remove('open'); setLyrics(false); };
// Во всех темах, кроме «Классической», плеер — главный экран: на компьютере большой плеер всегда открыт, библиотека — панель справа
const pmodeOn = () => document.body.classList.contains('pmode') && matchMedia('(min-width: 1000px)').matches;
const libBtn = Object.assign(document.createElement('button'), { className: 'pmlib', innerHTML: '<svg><use href="#i-list"/></svg>Библиотека' }); libBtn.dataset.act = 'pmLib';
const volBtn = $('#volBtn'), pmHome = { vol: $('#vol').parentNode, mini: $('#miniBtn').parentNode, tabs: $('#tabs').parentNode, tabsNext: $('#tabs').nextSibling };
// «Классическая» на компьютере: в открытом большом плеере громкость под рукой, при закрытии она возвращается вниз
{ let was = false; new MutationObserver(() => {
  const now = isClassic() && !document.body.classList.contains('pmode') && $('#full').classList.contains('open') && matchMedia('(min-width: 901px)').matches; if (now === was) return; was = now;
  if (document.body.classList.contains('pmode') || skin()) return; (now ? $('.fextra') : pmHome.vol).append(volBtn, $('#vol'));
}).observe($('#full'), { attributes: true, attributeFilter: ['class'] }); }
setSkinCtx({ engine, coverHTML, hydrateIn,
  preview: p => { dragging = { pos: p }; paintProgress(); },
  commit: p => seekFrom(p),
  // ручки «Вертушки» и полосы «Среза»: тот же эквалайзер, что в окне «Эквалайзер»
  eq: () => settings.eq.slice(), setEq: g => { settings.eq = g.slice(); settings.eqPreset = g.some(v => v) ? '' : 'Ровно'; engine.setEq(settings.eq); saveSettings(); },
  // пульт «Вертушки»
  mixer: () => ({ cf: settings.cf, trim: !!settings.trim, norm: settings.norm !== false, eq: Object.keys(EQ_PRESETS).find(n => EQ_PRESETS[n].join() === settings.eq.join()) || '' }), setCf: v => { settings.cf = v; engine.setCrossfade(v); saveSettings(); paintMixChip?.(); }, say: s => toast(s),
  after: () => { const n = engine.nextTrack || (curId && getT(neighbour(curId, 1))); return n && n.id !== curId ? n : null; }, before: () => engine.position > 3 ? engine.track : getT(backStack.at(-1) || (curId && neighbour(curId, -1))) || engine.track, // для «Разреза»
  art: async t => (t.cover ? await coverUrl(t.id).catch(() => '') : t.art) || '', hue: t => toneFor(t)[0], word: s => settings.lang === 'en' ? tr(s) : s, // для «Среза»
  close: () => closeFull(),
  lyr: () => engine.track && lyrFor === engine.track.id ? lyr : null, wordTimes, loadLyrics: () => loadLyrics().catch(() => {}), speed: () => engine.baseRate || 1, next: () => { const go = claim(next); return go ? Promise.resolve(go()) : null; }, prev: () => { const go = claim(prev); return go ? Promise.resolve(go()) : null; }, // null: жест не принят
  prevId: () => curId && neighbour(curId, 1)?.id, // листаем назад: прежняя песня стоит следующей
  like: box => { if (!engine.track) return; if (!$('#fLike').classList.contains('on')) $('#fLike').click(); const h = document.createElement('div'); h.className = 'bigheart'; h.innerHTML = '<svg><use href="#i-heart"/></svg>'; box.append(h); setTimeout(() => h.remove(), 900); } });
function setLayout() {
  skinOff(); // тема возвращает кнопки на место, иначе раскладка их не найдёт
  const classic = settings.skin === 'classic', on = !classic && matchMedia('(min-width: 1000px)').matches;
  if (classic && document.body.classList.contains('pmode')) $('#full').classList.remove('open'); // сменил тему в настройках: остаёмся в настройках, плеер их не закрывает
  document.body.classList.toggle('pmode', on);
  // телефон: плеер — главный экран, библиотека открывается кнопкой «Библиотека» и закрывается, когда выбрал трек
  const mob = !classic && !on; const was = document.body.classList.contains('pmob');
  document.body.classList.toggle('pmob', mob); if (mob && !was) $('#full').classList.add('open');
  if (on) { $('#full').classList.add('open'); $('.fextra').append($('#miniBtn'), $('#vol')); $('.app').prepend($('#tabs')); }
  else { pmHome.mini.insertBefore($('#miniBtn'), $('#eqBtn')); pmHome.vol.append($('#vol')); pmHome.tabs.insertBefore($('#tabs'), pmHome.tabsNext); if (!engine.track && !mob) $('#full').classList.remove('open'); }
  // в «Вертушке» кнопки библиотеки нет: на компьютере панель всегда открыта, на телефоне — полоска сверху или смахнуть вниз
  if (settings.skin === 'vinyl') { libBtn.remove(); document.body.classList.remove('libshut'); } else $('#full').append(libBtn);
  skinOn(settings.skin || ''); paintFoot(footIds());
  if (settings.skin === 'vinyl' && on) volBtn.remove(); else $('#vol').before(volBtn); // в «Вертушке» громкость — ручка на усилителе
}
// Тема оформления: переставить кнопки и перерисовать всё, что от неё зависит
// любая тема, кроме нынешней и «Классической»
// Как колода карт: пока не выпадут все, ни одна не повторится
function otherSkin() {
  const all = Object.keys(SKINS).filter(k => k !== 'classic'), now = settings.skin || '';
  let left = (settings.skinDeck || []).filter(k => all.includes(k) && k !== now); if (!left.length) left = all.filter(k => k !== now);
  const k = left[Math.random() * left.length | 0]; settings.skinDeck = left.filter(x => x !== k); return k;
}
function setSkin() {
  const boot = settings.skinRnd ? settings.skinNext : settings.skin; // что boot.js покажет при следующем запуске: в режиме «Случайная тема» следующая выбрана заранее, чтобы не мелькала прежняя
  setLayout(); try { SKINS[boot]?.player ? localStorage.setItem('mixSkin', boot) : localStorage.removeItem('mixSkin'); } catch {}
  nextKey = null; lastIn = ''; if (toneNow) setToneVars(...toneNow);
  listFrom = -1; paintNow(); paintState(); render(); remoteTouch();
}
new MutationObserver(() => { if (pmodeOn() && !$('#full').classList.contains('open')) $('#full').classList.add('open'); }).observe($('#full'), { attributes: true, attributeFilter: ['class'] });
matchMedia('(min-width: 1000px)').addEventListener('change', setSkin);
setLayout();
$('.fullgrab').onclick = closeFull; // на телефоне кнопки «Свернуть» нет: тап по полоске тоже сворачивает
let dragN = 0;
addEventListener('dragenter', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { dragN++; document.body.classList.add('dropping'); } });
addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; document.body.classList.remove('dropping'); } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dragN = 0; document.body.classList.remove('dropping'); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });
addEventListener('online', () => { if (tgCfg?.chatId && !sync.running) { startSync(); chanQueue(); } identHunt(); cloud?.push(); });
addEventListener('pagehide', () => { closeListen(); writeLib(); cloud?.flush(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { writeLib(); cloud?.flush(); return; }
  if (!tgCfg?.session || !navigator.onLine || tgConnecting) return;
  // после сна телефона соединение с Telegram обычно мёртвое; поднимаем то же, загрузки не прерываем
  ensureTg().then(tg => tg.reconnect()).then(() => cloud?.pull()).catch(e => console.warn('reconnect', e));
});
let tabbed = false; // до кнопки дошли клавишей Tab, а не мышкой: тогда пробел нажимает её, иначе ставит паузу
addEventListener('pointerdown', () => { tabbed = false; }, true);
initLive({ '.rndtile': spin }); // рулетка крутится от наведения или удержания, нажатие сразу включает песню
setTiles({ playing: () => !!(engine.track && !engine.paused), covered: () => document.body.classList.contains('pmob') && $('#full').classList.contains('open') });
document.addEventListener('keydown', e => {
  if (e.code === 'Tab') tabbed = true;
  if (e.target.matches?.('input:not([type=range]), textarea')) return;
  if (e.code === 'MediaPlayPause') { e.preventDefault(); toggle(); return; }
  if (e.code === 'MediaTrackNext') { e.preventDefault(); next(); return; }
  if (e.code === 'MediaTrackPrevious') { e.preventDefault(); prev(); return; }
  // выбран ползунок, список или кнопка — клавиши нужны им, а не перемотке и паузе
  if (/^Arrow/.test(e.code) && !e.ctrlKey && !e.metaKey && e.target.matches?.('input[type=range], select, [role=slider]')) return;
  if (e.code === 'Space' && e.target.matches?.(tabbed ? 'select, button, a[href], summary, [role=button]' : 'select')) return;
  if (e.code === 'Space') { e.preventDefault(); toggle(); }
  else if (e.code === 'ArrowRight' && (e.ctrlKey || e.metaKey)) next();
  else if (e.code === 'ArrowLeft' && (e.ctrlKey || e.metaKey)) prev();
  else if (e.code === 'ArrowRight' && engine.track) engine.seek(Math.min(engine.duration - 1, engine.position + 10));
  else if (e.code === 'ArrowLeft' && engine.track) engine.seek(Math.max(0, engine.position - 10));
  else if (e.code === 'Escape') { if (layer.firstElementChild) closeLayer(); else if (lyricsOn) setLyrics(false); else closeFull(); }
});

// ---------- запуск ----------
window.__mixReady = true;
setInterval(frame, 250);
setInterval(() => soundHunt(), 5 * 60e3);
setTimeout(countUsage, 5000); setInterval(countUsage, 60e3);
setTimeout(() => { if (tgCfg?.session) initCloud().then(() => cloud?.pull?.()).catch(e => console.warn('sync', e)); }, 4000);
setTimeout(restoreResume, 1200);
setInterval(() => { if (engine.track && !engine.paused) saveResume(); }, 5000);
// Если Mix исчез, пока был на экране, и не попрощался, значит, его закрыла система. Пишем в журнал, что было перед этим
{
  const born = Date.now(), was = lsGet('mixAlive');
  if (was) window.__mixLog?.('warn', 'Mix перезапустился сам. Перед этим: ' + was);
  const mark = () => { if (document.hidden) return lsSet('mixAlive', ''); const d = engine.diag(); lsSet('mixAlive', `тема ${settings.skin || 'основная'}, фон ${settings.lite ? 'экономия' : settings.bg || 'обычный'}, ${$('#full').classList.contains('open') ? 'плеер' : 'экран ' + (/^[a-z]+$/.test(view) ? view : 'списка')}, ${engine.paused ? 'пауза' : 'играет'}${engine.mix ? ', переход' : ''}, звук ${d.decodedMB} МБ, работал ${Math.round((Date.now() - born) / 6e4)} мин${sync.running ? ', шла загрузка из Telegram' : ''}${cloudStatus?.state === 'syncing' ? ', шла синхронизация' : ''}`); };
  setInterval(mark, 2000); mark();
  document.addEventListener('visibilitychange', mark); addEventListener('pagehide', () => lsSet('mixAlive', ''));
}
addEventListener('pagehide', saveResume);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveResume(); });
setTimeout(async () => { news = await db.get('kv', 'news3').catch(() => null) || news; renderNav(); setTimeout(newsHunt, 20000); }, 1500);
setInterval(() => newsHunt(), 3 * 36e5);
setTimeout(async () => { const l = await db.get('kv', 'lyidx').catch(() => null); if (l) lyIndex = new Map(l);
  if (l && settings.lyIdxV !== 2) { for (const [id, x] of [...lyIndex]) if (!x || settings.lyIdxV !== 1 && !tracks.get(id)?.artist) lyIndex.delete(id); await db.put('kv', 'lyidx', [...lyIndex]).catch(() => {}); settings.lyIdxV = 2; saveSettings(); } // песням без артиста доставались чужие слова
  setTimeout(lyricsHunt, 30000); }, 2000);
setInterval(() => lyricsHunt(), 30 * 60e3);
function goBack() {
  const p = navStack.pop(); if (!p) return false;
  if ($('#full').classList.contains('open')) closeFull();
  artistAll = false; setQuery(p.q || ''); view = p.v; render(); $('#main').scrollTop = p.top || 0;
  return true;
}
addEventListener('popstate', () => { if (layer.firstElementChild) { closeLayer(); return; }
  if (isClassic() && $('#full').classList.contains('open')) { closeFull(); if (navStack.length) history.pushState({ mix: navStack.length }, ''); return; } // «Назад» сначала закрывает большой плеер
  goBack(); });
setupEdgeBack($('#main'), { canBack: () => navStack.length > 0 && !$('#full').classList.contains('open'), onBack: () => history.back() }); // скачались новые треки — сверим и их
async function boot() {
  // сначала рисуем интерфейс, потом читаем сохранённое — чтобы кнопки работали сразу
  render(); renderTgCard(); paintState(); paintMixChip();
  registerSW({ onUpdate: () => toast('Новая версия включится при следующем запуске'),
    // на iPhone приложение неделями не закрывается: включаем новую версию сами, когда человек вернулся после перерыва, а Mix молчит и ничего не открыто
    idle: () => engine.paused && !layer.childElementCount && !document.activeElement?.matches?.('input, textarea') });
  try {
    Object.assign(settings, await db.get('kv', 'settings') || {});
    // остались только четыре темы: всё прочее (шары, лава, обои…) переключаем на «Стекло»
    if (!['glass', 'sun', 'cover', 'water'].includes(settings.bgTheme)) { settings.bgTheme = 'glass'; settings.glassDefault = true; saveSettings?.(); }
    if (!settings.glassDefault) { settings.glassDefault = true; if (!settings.bgTheme || settings.bgTheme === 'orbs') settings.bgTheme = 'glass'; saveSettings?.(); } // основная тема теперь «Стекло», шары больше не по умолчанию
    if (settings.layout) { if (settings.layout === 'classic' && !settings.skin) settings.skin = 'classic'; delete settings.layout; saveSettings(); } // раздел «Вид» убран, классический вид стал темой
    if ('widget' in settings || 'widgetMsgId' in settings) { delete settings.widget; delete settings.widgetMsgId; saveSettings(); } // виджет из Mix убран
    if (!settings.lang) { settings.lang = defaultLang(); saveSettings(); }
    document.body.classList.toggle('lite', !!settings.lite);
    // Ручки и полосы тем легко было сдвинуть случайно, а это настоящий эквалайзер для всех песен и устройств. Один раз возвращаем ровный звук
    if (!settings.eqFix) { settings.eqFix = 1; if (SKINS[settings.skin]?.player && !Object.values(EQ_PRESETS).some(p => p.join() === settings.eq.join())) { settings.eq = EQ_PRESETS['Ровно'].slice(); settings.eqPreset = 'Ровно'; setTimeout(() => toast('Эквалайзер снова ровный: его случайно сдвинули ручки темы'), 2500); } engine.setEq(settings.eq); saveSettings(); }
    if (settings.speed && !SPEEDS.includes(settings.speed)) { settings.speed = 1; saveSettings(); } // ползунок скорости «Вертушки» убран: что им накрутили, возвращаем к обычной
    if (settings.speed && settings.speed !== 1) engine.baseRate = settings.speed;
    if (!settings.refId) { settings.refId = Math.random().toString(36).slice(2, 10); saveSettings(); }
    { const ref = new URLSearchParams(location.search).get('ref'); if (ref && /^[a-z0-9]{4,16}$/.test(ref) && !lsGet('mixRef')) lsSet('mixRef', ref); }
    if (new URLSearchParams(location.search).has('owner')) { settings.owner = true; saveSettings(); }
    setTimeout(handleProfileLink, 600);
    { const pl = new URLSearchParams(location.search).get('pl'); if (pl) setTimeout(() => { importShared(pl); history.replaceState(null, '', location.pathname); }, 1500); }
    if (settings.skinRnd) { settings.skin = settings.skinNext in SKINS && settings.skinNext !== 'classic' ? settings.skinNext : otherSkin(); settings.skinNext = otherSkin(); saveSettings(); }
    setLang(settings.lang); setSkin();
    const l = await db.get('kv', 'library');
    if (l) { lib.likes = new Set(l.likes); lib.playlists = l.playlists || []; lib.history = l.history || []; lib.listens = l.listens || []; waveFx = l.wave || {}; lib.profile = l.profile || null; }
    libReady = true; libHash = libSnap(); libEditAt = await db.get('kv', 'libEditAt') || 0; libMeta = await db.get('kv', 'libMeta') || libMeta; libPrev = libState();
    setTimeout(pullLibFile, 3000);
    waveSeen = await db.get('kv', 'waveSeen') || [];
    dayMix = await db.get('kv', 'dayMix') || null;
    userQueue = (await db.get('kv', 'userQueue') || []).filter(id => tracks.has(id) || String(id).startsWith('tg:') || String(id).startsWith('f:'));
    deviceId = await db.get('kv', 'deviceId') || Math.random().toString(36).slice(2, 10);
    db.put('kv', 'deviceId', deviceId);
    tgCfg = await db.get('kv', 'tg') || null;
    const resetFix = settings.fixReset !== 1;
    // AcoustID иногда подписывает отпечаток чужой песней: то, что подтвердил только он, сверим ещё раз с фрагментами каталогов
    const recheck = settings.acoustRecheck !== 3;
    // поиск поумнел: один раз сверяем всё, что старый угадал сам
    const redo = settings.identRedo !== IDENT_VER, retidy = settings.tidyV !== 1;
    for (const t of await db.all('tracks')) {
      if (resetFix) undoGuess(t);
      // слабое «совпало» старой сверки (меньше 0,9) тоже под сомнением: похожий бит у разных песен давал 0,75
      const weak = (t.sound?.st === 'ok' && (t.sound.v || 1) < 2 && !(t.sound.s >= .9))
        || (t.sound?.st === 'ok' && t.orig && normKey(t.orig.title) === normKey(t.title) && normKey(t.orig.artist || '') !== normKey(t.artist || '') && t.orig.artist); // сменился только артист — перепроверим
      if (recheck && t.fixedBy !== 'manual' && t.ident?.status !== 'kept' && ((t.conf && !['ok', 'audd'].includes(t.sound?.st)) || weak)) { delete t.conf; delete t.sound; saveTrack(t); }
      // старый поиск часто не находил русские треки: проверяем их заново
      if (!t.verified && t.ident && t.ident.v !== IDENT_VER) delete t.ident;
      else if (retryName(t)) delete t.ident; // каталоги пополняются
      else if (settings.guestV !== 1 && !t.verified && !t.artist && guestOf(t.title) && ['none', 'found'].includes(t.ident?.status)) delete t.ident; // артиста теперь находим и по гостю из названия
      if (redo && t.fixedBy !== 'manual' && t.ident?.status !== 'kept' && !t.previewOnly) {
        // раньше хватало похожего звука (тот же бит, концертная запись), чтобы сменить песню. Такие возвращаем и ищем заново
        if (t.orig && t.sound?.st === 'ok' && !(t.sound.s >= SAME) && !sameSong(t.orig, t, 999)) { delete t.conf; delete t.sound; undoGuess(t); }
        else if (t.verified && !t.conf) { t.renew = true; saveTrack(t); }
      }
      // «YouTube Search», «[Flac]» и адреса сайтов. У проверенных треков их заменит albumFor — вместе с местом альбома в тир-листе
      if (t.album && !wantsAlbum(t) && !t.albumBy && trashAlbum(t.album, t.artist)) { clearAlbum(t); saveTrack(t); }
      if (t.genre && genreOf(t.genre) !== t.genre) { t.genre = genreOf(t.genre); saveTrack(t); }
      // рекламу каналов убираем только из непроверенных названий: проверенные записаны так, как в каталоге
      // Песни, чей альбом нашёлся в каталоге, подписаны верно: их не трогаем. Названия, записанные руками, тоже
      if (t.fixedBy !== 'manual' && t.ident?.status !== 'kept' && !t.previewOnly && !(t.verified && t.albumId)) {
        const s = splitArtist(t.artist), title = cleanTitle(t.title, s.artist) || t.title, was = t.verified;
        if (title !== t.title || s.artist !== (t.artist || '')) {
          if (was && !t.orig) t.orig = { title: t.title, artist: t.artist };
          t.title = title; t.artist = s.artist;
          if (s.album && !t.albumBy) { if (was) t.albumHint = s.album; else t.album ||= s.album; }
          if (was) { if (!t.coverOriginal) t.artChecked = false; delete t.albumV; } else delete t.ident;
          saveTrack(t);
        } else if (retidy && !was && ['none', 'found'].includes(t.ident?.status)) delete t.ident; // правила чтения подписей стали лучше: ищем неузнанное ещё раз
      }
      tracks.set(t.id, t);
    }
    if (resetFix) { settings.fixReset = 1; saveSettings(); }
    if (retidy) { settings.tidyV = 1; saveSettings(); }
    if (recheck) { settings.acoustRecheck = 3; saveSettings(); }
    if (settings.guestV !== 1) { settings.guestV = 1; saveSettings(); }
    if (redo) { settings.identRedo = IDENT_VER; saveSettings(); }
  } catch (e) {
    window.__mixErr?.('Не открывается хранилище: ' + e.message + '. Без него плеер не сможет сохранять музыку.');
      return;
  }
  rebuildOrder();
  renewTierKeys();
  handlePairLink();
  engine.cf = settings.cf; engine.trim = settings.trim; engine.norm = settings.norm !== false; engine.eqGains = settings.eq.slice(); engine.volume = settings.vol / 100;
  $('#vol').value = settings.vol; paintVol();
  render(); renderTgCard(); paintState(); paintNow(); updateUsage();
  db.persist();
  if (tgCfg?.session && tgCfg.chatId && navigator.onLine) { startSync(); if ([...tracks.values()].some(t => t.chanPending)) chanQueue(); }
  setTimeout(yearAuto, 1200);
  fillFromAlbum().catch(e => console.warn('twins', e));
  setTimeout(dropLogos, 1500);
  identHunt();
  tempoHunt();
}
boot();

// ---------- 3D-обложка: наклон за курсором (ПК) и за наклоном телефона ----------
{
  const full = $('#full'), stack = $('#stack');
  let rx = 0, ry = 0, raf = 0, live = 0;
  const apply = () => { raf = 0; stack.style.setProperty('--rx', rx.toFixed(2) + 'deg'); stack.style.setProperty('--ry', ry.toFixed(2) + 'deg'); stack.style.setProperty('--gx', (50 + ry * 3) + '%'); stack.style.setProperty('--gy', (50 - rx * 3) + '%'); };
  // плавно догоняем цель (сглаживание), а не прыгаем к ней
  let tx = 0, ty = 0;
  const step = () => { rx += (tx - rx) * .045; ry += (ty - ry) * .045; apply(); if (Math.abs(tx - rx) + Math.abs(ty - ry) > .02) raf = requestAnimationFrame(step); };
  const set = (x, y) => { tx = Math.max(-14, Math.min(14, x)); ty = Math.max(-14, Math.min(14, y)); live = Date.now(); full.classList.add('tilting'); if (!raf) raf = requestAnimationFrame(step); };
  full.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !full.classList.contains('open')) return;
    const r = stack.getBoundingClientRect();
    set(-((e.clientY - r.top) / r.height - .5) * 24, ((e.clientX - r.left) / r.width - .5) * 24);
  });
  full.addEventListener('pointerleave', () => { set(0, 0); setTimeout(() => { if (Date.now() - live > 500) full.classList.remove('tilting'); }, 600); });
  // телефон: обложка сама медленно крутится в 3D (CSS coverSpin)

}

// смена трека: короткая анимация названия и обложки
engine.addEventListener('track', () => { const f = $('#full'); f.classList.remove('newtrk'); void f.offsetWidth; f.classList.add('newtrk'); });

// Атмосфера фона: пылинки, туман снизу, виньетка, живое зерно и сетка из точек, которая дышит на басу
{
  const fx = document.createElement('div'); fx.id = 'fx'; fx.setAttribute('aria-hidden', 'true');
  const phone = matchMedia('(max-width: 900px)').matches, n = phone ? 14 : 26;
  let motes = '';
  for (let i = 0; i < n; i++) motes += `<i style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;--d:${(14 + Math.random() * 18).toFixed(1)}s;--dl:-${(Math.random() * 30).toFixed(1)}s;--z:${(.5 + Math.random()).toFixed(2)}"></i>`;
  fx.innerHTML = `<div class="fxgrid"></div><div class="fxfog"><b></b><b></b></div><div class="fxvig"></div>`;
  $('#backdrop').after(fx);
  // бас: только на компьютере, анализатор подключается сбоку к общему выходу
  if (!phone) {
    let an = null, buf = null, lv = 0, at = 0, was = '';
    // пишем только туда, где бас виден: запись на всю страницу заставляла браузер каждый кадр пересчитывать стили всего
    const put = () => { bassNow = lv; const v = lv.toFixed(2); if (v === was) return; was = v; for (const el of eyes) el.style.setProperty('--bass', v); };
    let eyes = []; setInterval(() => { eyes = document.hidden ? [] : [fx, ...$$('.orbs')].filter(el => el.getClientRects().length); }, 700); // видимость узнаём изредка: каждый такой вопрос заставляет браузер заново считать страницу
    const tick = ts => {
      requestAnimationFrame(tick); if (ts - at < 30) return; at = ts;
      if (document.hidden || engine.paused || !engine.ctx || !engine.master) { if (lv > .005) { lv *= .82; put(); } return; }
      if (!an) { an = engine.ctx.createAnalyser(); an.fftSize = 256; an.smoothingTimeConstant = .75; engine.master.connect(an); buf = new Uint8Array(an.frequencyBinCount); }
      an.getByteFrequencyData(buf);
      let b = 0; for (let i = 1; i < 7; i++) b += buf[i]; b = b / 6 / 255;
      lv += (Math.max(0, b - .45) * 1.8 - lv) * .58;
      put();
    };
    requestAnimationFrame(tick);
  }
}

// Лава-лампа на фоне — заранее отрисованная запись (tools/lava-render.mjs): 5 фрагментов по 3 минуты, 15 минут без повторов.
// Видео в оттенках серого: яркость = материал (тёмное — жидкость, светлое — воск, самое светлое — блик).
// Здесь на видеокарте яркость превращается в цвета обложки: воск — первый цвет, жидкость — второй.
// Фрагменты идут в случайном порядке и сменяют друг друга плавным наплывом. Видео лёгкое — работает и на телефоне.
let setBgTheme = () => {}, bassNow = 0;
// темы из готовых библиотек (Paper Shaders, Vanta.js) — грузятся только когда выбраны
const PRO_BG = ['blobs', 'meshg', 'grain', 'halo', 'fog', 'water', 'glass', 'sun'];
const bgNow = () => skin()?.ownBg ? '' : settings.bgTheme; // у «Вертушки», «Караоке», «Среза» и «Разреза» свой фон: обычный под ними не виден, и рисовать его незачем
import('./sun.js').then(m => m.init({ getTheme: bgNow, isPaused: () => engine.paused })).catch(e => console.warn(e));
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) import('./themes-pro.js').then(m => m.init({ getTheme: bgNow, isPaused: () => engine.paused, getBass: () => bassNow })).catch(e => console.warn(e));
if (false) (() => { // старая лава на видео — заменена живым шейдером ниже
  const cv = document.createElement('canvas'); cv.id = 'glass'; cv.setAttribute('aria-hidden', 'true');
  const gl = cv.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return;
  $('#fx').prepend(cv);
  const lavaOn = () => settings.bgTheme === 'lava';
  setBgTheme = () => { document.body.classList.toggle('hasglass', lavaOn()); cv.hidden = !lavaOn(); if (!lavaOn()) vids.forEach(v => v.pause()); };
  new MutationObserver(() => { const open = $('#full').classList.contains('open'), home = open ? $('#fullbg') : $('#fx'); if (cv.parentNode !== home) home.prepend(cv); }).observe($('#full'), { attributes: true, attributeFilter: ['class'] });
  const CLIPS = 5, FADE = 2.5;
  const vids = [0, 1].map(() => { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('playsinline', ''); v.crossOrigin = 'anonymous'; return v; });
  let order = [], cur = 0, fadeT = -1; // fadeT ≥ 0 — идёт наплыв на второй ролик
  const nextClip = () => { if (!order.length) order = [...Array(CLIPS).keys()].sort(() => Math.random() - .5); return `media/lava/lava${order.pop() + 1}.mp4`; };
  vids[0].src = nextClip(); vids[0].currentTime = 0;
  const vs = 'attribute vec2 p;varying vec2 uv;uniform vec2 sc;void main(){uv=(vec2(p.x,-p.y)*sc+1.)*.5;gl_Position=vec4(p,0.,1.);}';
  const fs = `precision mediump float;varying vec2 uv;uniform sampler2D ta,tb;uniform float mx;uniform vec3 c1,c2;
float lum(sampler2D t,vec2 p){vec2 d=vec2(1./640.,1./360.);
  return texture2D(t,p).r*.4+(texture2D(t,p+vec2(d.x,0.)).r+texture2D(t,p-vec2(d.x,0.)).r+texture2D(t,p+vec2(0.,d.y)).r+texture2D(t,p-vec2(0.,d.y)).r)*.15;}
void main(){
  // сглаживаем запись (640×360), чтобы края воска были гладкими, а не ступеньками
  float L=mix(lum(ta,uv),lum(tb,uv),mx);
  // жидкость: глубокая и тёмная, у дна лампы чуть подсвечена
  float lamp=smoothstep(.2,1.,uv.y);
  vec3 liq=mix(c2*.03,c2*.3+.01,smoothstep(.02,.3,L))*(.75+.35*lamp);
  // воск: мягкая тень по краю → цвет обложки → неяркий блик в центре капли
  vec3 wax=mix(c1*.38,c1*.78,smoothstep(.5,.85,L));
  wax=mix(wax,mix(c1,vec3(1.),.35)*.9,smoothstep(.88,1.,L)*.6);
  vec3 col=mix(liq,wax,smoothstep(.36,.5,L));
  // виньетка: края темнее, текст в центре читается
  vec2 q=uv-.5; col*=1.-dot(q,q)*.9;
  gl_FragColor=vec4(col,1.);
}`;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn('lava shader', gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); return; }
  gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = k => gl.getUniformLocation(pr, k);
  const tex = [0, 1].map(i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([10, 10, 10, 255])); return t; });
  gl.uniform1i(U('ta'), 0); gl.uniform1i(U('tb'), 1);
  const uSc = U('sc'), uMx = U('mx'), uC1 = U('c1'), uC2 = U('c2');
  // холст: экран в половинном разрешении (картинка мягкая, больше не нужно); видео 16:9 обрезается «по cover»
  const size = () => { const q = Math.min(1, 900 / Math.max(innerWidth, innerHeight)); cv.width = Math.round(innerWidth * q); cv.height = Math.round(innerHeight * q); gl.viewport(0, 0, cv.width, cv.height);
    const a = cv.width / cv.height, va = 16 / 9; gl.uniform2f(uSc, a > va ? 1 : a / va, a > va ? va / a : 1); };
  size(); addEventListener('resize', size);
  const tmp = document.createElement('canvas').getContext('2d');
  const rgb = c => { tmp.fillStyle = '#000'; tmp.fillStyle = c; const h = tmp.fillStyle; if (h[0] === '#') return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); const m = h.match(/[\d.]+/g); return m ? m.slice(0, 3).map(v => v / 255) : [1, .3, .3]; };
  const soft = c => { const l = c[0] * .3 + c[1] * .59 + c[2] * .11; return c.map(v => Math.min(.92, v * .8 + l * .2)); };
  let c1 = [.8, .3, .3], c2 = [.5, .2, .3], tc1 = c1, tc2 = c2, colT = 0, last = 0;
  const fresh = new WeakMap(), watch = v => { if (!v.requestVideoFrameCallback) return; const cb = () => { fresh.set(v, true); v.requestVideoFrameCallback(cb); }; v.requestVideoFrameCallback(cb); };
  vids.forEach(watch);
  const up = (i, v) => { if (v.requestVideoFrameCallback && !fresh.get(v) && v.__ti === i) return; fresh.set(v, false); v.__ti = i; if (v.readyState >= 2) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v); } };
  const step = now => {
    requestAnimationFrame(step);
    if (document.body.classList.contains('hasglass') !== lavaOn()) setBgTheme();
    const full = $('#full').classList.contains('open');
    const show = !document.hidden && lavaOn() && (full || !document.body.classList.contains('calm'));
    const run = show && !engine.paused;
    const [a, b] = [vids[cur], vids[cur ^ 1]];
    if (!run) { vids.forEach(v => v.paused || v.pause()); if (!show || now - last < 1000) return; }
    else { if (a.paused) a.play().catch(() => {}); if (fadeT >= 0 && b.paused) b.play().catch(() => {}); }
    last = now; // рисуем каждый кадр экрана: иначе 24 к/с видео и 60 Гц экрана дают рывки
    // ближе к концу ролика заранее грузим следующий и плавно переходим на него
    if (fadeT < 0 && a.duration && a.currentTime > a.duration - FADE - .3) { b.src = nextClip(); b.currentTime = 0; fadeT = 0; }
    let m = 0;
    if (fadeT >= 0) { m = b.readyState >= 2 ? Math.min(1, b.currentTime / FADE) : 0; if (m >= 1 || a.ended) { a.pause(); cur ^= 1; fadeT = -1; m = 0; } }
    if (now - colT > 500) { colT = now; const cs = getComputedStyle(document.documentElement); tc1 = soft(rgb(cs.getPropertyValue('--c1').trim())); tc2 = soft(rgb(cs.getPropertyValue('--c2').trim())); }
    c1 = c1.map((v, i) => v + (tc1[i] - v) * .08); c2 = c2.map((v, i) => v + (tc2[i] - v) * .08);
    up(cur === 0 ? 0 : 1, vids[cur]); if (fadeT >= 0) up(cur === 0 ? 1 : 0, vids[cur ^ 1]);
    // ta — ролик 0, tb — ролик 1; mx — доля второго
    const shareB = cur === 0 ? m : 1 - m;
    gl.uniform1f(uMx, shareB); gl.uniform3fv(uC1, c1); gl.uniform3fv(uC2, c2);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  requestAnimationFrame(step);
  setBgTheme();
})();

// Таймер сна: тап переключает 15 → 30 → 60 → выкл; в конце громкость плавно уходит за 20 с и трек встаёт на паузу
(() => {
  const steps = [15, 30, 60, 0]; let i = 3, end = 0, tick = 0;
  const show = () => { const b = $('#fSleep'), m = end ? Math.ceil((end - Date.now()) / 60000) : 0; b.classList.toggle('on', !!end); $('#fSleepT').textContent = end ? m + '′' : ''; };
  const stop = () => { clearInterval(tick); end = 0; show(); };
  window.setSleep = m => { i = steps.indexOf(m); if (i < 0) i = 3; run(); };
  $('#fSleep').onclick = () => { i = (i + 1) % steps.length; run(); };
  const run = () => {
    clearInterval(tick);
    if (!steps[i]) { stop(); toast('Таймер сна выключен'); return; }
    end = Date.now() + steps[i] * 60000; toast(`Усну через ${steps[i]} мин`); show();
    tick = setInterval(async () => {
      const left = end - Date.now(); show();
      if (left > 20000) return;
      const v0 = engine.volume; clearInterval(tick);
      for (let k = 20; k >= 0; k--) { engine.setVolume(v0 * k / 20); await new Promise(r => setTimeout(r, 1000)); }
      await engine.pause(); engine.setVolume(v0); i = 3; stop(); toast('Спокойной ночи');
    }, 5000);
  };
})();

// Нажатие в любое свободное место плеера — пауза, ещё одно — дальше. Кнопки, перемотка, ручки, свайпы и удержание работают как раньше.
// Там, где двойное нажатие ставит лайк, ждём треть секунды: вдруг это лайк
(() => {
  const full = $('#full'), BUSY = 'button, a, input, select, textarea, label, #lyrics, #lyPeek, #fNext, #vol, [data-view], [data-seek], [data-act], .prog, .pwave, .track, .fnext, .fullgrab, .vk, .vpult, .dialog, .klist, [role=button], [role=slider]', LIKE = '#stack, .vdeck, .kstage, .sbox, .xbox';
  let d = null, wait = 0;
  full.addEventListener('pointerdown', e => {
    const again = wait; clearTimeout(wait); wait = 0;
    d = e.button || !e.isPrimary || again || e.target.closest(BUSY) || lyricsOn || layer.firstElementChild || document.querySelector('.menu, .pop') || full.classList.contains('seq') || String(getSelection()) ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, like: !!e.target.closest(LIKE) };
  }, true);
  addEventListener('pointercancel', () => { d = null; }, true);
  addEventListener('pointerup', e => {
    const s = d; if (!s || e.pointerId !== s.id) return; d = null;
    if (!engine.track || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8 || e.timeStamp - s.t > 380) return;
    if (s.like) wait = setTimeout(() => { wait = 0; toggle(); }, 330); else toggle();
  }, true);
})();

// Двойной тап по обложке в большом плеере — лайк с сердцем
(() => {
  let last = 0;
  $('#stack').addEventListener('pointerup', e => {
    const now = Date.now(); if (now - last > 320) { last = now; return; } last = 0;
    if (!engine.track) return;
    const liked = $('#fLike').classList.contains('on'); if (!liked) $('#fLike').click();
    const h = document.createElement('div'); h.className = 'bigheart'; h.innerHTML = '<svg><use href="#i-heart"/></svg>';
    $('#stack').append(h); setTimeout(() => h.remove(), 900);
  });
})();

// Текст песни — к кнопкам «В любимое / Добавить», чтобы play стоял ровно по центру ряда
{ const ly = $('.full .btns [data-act=lyrics]'), row = $('.full .fadd'); if (ly && row) row.append(ly); }

document.addEventListener('visibilitychange', () => { if (!document.hidden && libReady) pullLibFile(); });

// Тема «Живая обложка»: сама обложка, сильно размытая, медленно вращается тремя слоями (как фон в Apple Music)
const fxCover = document.createElement('div'); fxCover.className = 'fxcover'; fxCover.setAttribute('aria-hidden', 'true'); fxCover.innerHTML = '<i></i><i></i><i></i>';
$('#fx').append(fxCover);
let coverSrc = '';
function paintCoverBg() {
  const on = settings.bgTheme === 'cover'; document.body.classList.toggle('hascover', on);
  if (!on) return;
  const src = $('.np-cover img')?.src || '';
  if (src === coverSrc) return; coverSrc = src;
  fxCover.querySelectorAll('i').forEach(i => { i.style.backgroundImage = src ? `url("${src}")` : ''; });
}
new MutationObserver(paintCoverBg).observe($('.np-cover'), { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
paintCoverBg();

// Темы фона на видеокарте: «Лава-лампа», «Шары» и «Плавный градиент» — живые шейдеры 60 к/с, цвета из обложки, бас качает шары.
// Лава раньше была видео 24 к/с — отсюда рывки; теперь капли считаются каждый кадр.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) (() => {
  const cv = document.createElement('canvas'); cv.className = 'fxmesh'; cv.setAttribute('aria-hidden', 'true');
  const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) return;
  $('#fx').append(cv);
  const head = 'precision highp float;uniform vec2 r;uniform float t,bass;uniform vec3 a,b,c;';
  const SH = {
    // Лава-лампа: капли воска (метаболы) медленно всплывают и тонут, глянцевые, подсвечены снизу как лампой
    lava: head + `
float F(vec2 p){float as=r.x/r.y,f=0.;
 for(int i=0;i<9;i++){float k=float(i);
  float sp=.045+.03*fract(k*.37);
  float y=.5+.62*sin(t*sp+k*1.9);
  float x=as*(.5+.33*sin(t*sp*.7+k*2.7)+.06*sin(t*.3+k));
  float rad=.075+.06*fract(k*.618);
  rad*=1.+.25*sin(t*.2+k);
  vec2 d=p-vec2(x,y);f+=rad*rad/dot(d,d);}
 f+=.018/max(p.y+.04,.01)+.012/max(1.04-p.y,.01);
 return f;}
void main(){vec2 uv=gl_FragCoord.xy/r;vec2 p=vec2(uv.x*r.x/r.y,uv.y);
 float v=F(p);float e=1.5/r.y;
 vec2 g=vec2(F(p+vec2(e,0.))-v,F(p+vec2(0.,e))-v)/e;
 float m=smoothstep(.95,1.12,v);
 vec3 n=normalize(vec3(-g*.012,1.));
 vec3 L=normalize(vec3(-.3,-.6,.75));
 float dif=max(dot(n,L),0.),sp=pow(max(dot(reflect(-L,n),vec3(0,0,1)),0.),28.);
 float glow=pow(1.-uv.y,1.6);
 vec3 bg=mix(b*.16,b*.42,glow)+c*.05;
 vec3 wax=a*(.55+.6*dif)+a*glow*.55+sp*.55;
 float rim=smoothstep(.85,1.,v)-smoothstep(1.,1.25,v);
 vec3 col=mix(bg,wax,m)+a*rim*.35;
 col+=a*.08*smoothstep(.5,.95,v)*(1.-m);
 vec2 q=uv-.5;col*=1.-dot(q,q)*1.1;
 gl_FragColor=vec4(col,1.);}`,
    // Шары: объёмные светящиеся сферы с бликом и ореолом; дальние мягче и темнее, бас их раздувает
    orbs: head + `
void main(){vec2 uv=gl_FragCoord.xy/r;float as=r.x/r.y;vec2 p=vec2(uv.x*as,uv.y);
 vec3 col=mix(c*.06,b*.12,uv.y)+.012;
 vec3 L=normalize(vec3(-.45,.55,.7));
 for(int i=0;i<7;i++){float k=float(i),z=k/6.;
  vec3 cl=i==0||i==3||i==6?a:(i==1||i==4?b:c);
  float R=(.13+.17*z)*(1.+bass*.22*z);
  vec2 ce=vec2(as*(.5+.38*sin(t*(.05+.02*k)+k*2.3)),.5+.36*sin(t*(.043+.017*k)+k*1.3));
  vec2 d=(p-ce)/R;float l=length(d);
  float soft=mix(.22,.03,z);
  float halo=exp(-max(l-1.,0.)*3.)*(.22+.25*bass)*(.4+.6*z);
  col+=cl*halo*(1.-smoothstep(.9,1.,l));
  col+=cl*halo*.35*smoothstep(1.,1.6,l)*0.;
  float msk=1.-smoothstep(1.-soft,1.+soft*.3,l);
  if(msk>0.){float zz=sqrt(max(1.-l*l,0.));vec3 n=vec3(d,zz);
   float dif=max(dot(n,L),0.),sp=pow(max(dot(reflect(-L,n),vec3(0,0,1)),0.),40.);
   float fr=pow(1.-zz,2.5);
   vec3 s=cl*(.22+.85*dif)+cl*fr*.6+vec3(1.)*sp*(.35+.4*z);
   s*=mix(.55,1.,z);
   col=mix(col,s,msk);}
  col+=cl*exp(-max(l-1.,0.)*5.)*.12*step(1.,l);}
 vec2 q=uv-.5;col*=1.-dot(q,q)*.9;
 gl_FragColor=vec4(col,1.);}`,
    // Плавный градиент: цвета обложки перетекают друг в друга
    mesh: head + `
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 uv=gl_FragCoord.xy/r;vec2 p=uv*vec2(r.x/r.y,1.)*1.5;
 vec2 w=vec2(n(p+t*.06),n(p+vec2(5.2,1.3)-t*.05));
 float k=n(p+w*2.4+t*.035),m=n(p*1.3-w*1.8+vec2(3.,7.)-t*.025);
 vec3 col=mix(a,b,smoothstep(.15,.85,k));col=mix(col,c,smoothstep(.4,.95,m)*.75);
 col*=.75+.35*uv.y+bass*.15;vec2 q=uv-.5;col*=1.-dot(q,q)*.7;
 gl_FragColor=vec4(col,1.);}`,
  };
  const sh = (ty, src) => { const o = gl.createShader(ty); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(o)); return o; };
  const vsh = sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const progs = {};
  const prog = k => {
    if (progs[k] !== undefined) return progs[k];
    const pr = gl.createProgram(); gl.attachShader(pr, vsh); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, SH[k])); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return progs[k] = null;
    const U = {}; for (const u of ['r', 't', 'bass', 'a', 'b', 'c']) U[u] = gl.getUniformLocation(pr, u);
    return progs[k] = { pr, U, loc: gl.getAttribLocation(pr, 'p') };
  };
  const themeOf = () => skin()?.ownBg || PRO_BG.includes(settings.bgTheme) ? null : ({ lava: 'lava', mesh: 'mesh', cover: null }[settings.bgTheme] ?? (settings.bgTheme === undefined || settings.bgTheme === 'orbs' ? 'orbs' : 'orbs'));
  // качество: на телефоне и слабых — меньше пикселей; лава и шары резче, градиенту хватает половины
  const scaleOf = k => (k === 'mesh' ? .5 : .65) * (isPhone() ? .7 : 1);
  let sc = 0;
  const size = k => { const s = scaleOf(k); sc = s; cv.width = Math.round(innerWidth * s); cv.height = Math.round(innerHeight * s); gl.viewport(0, 0, cv.width, cv.height); };
  addEventListener('resize', () => { sc = 0; });
  const tmp = document.createElement('canvas').getContext('2d');
  const rgb = s => { tmp.fillStyle = '#000'; tmp.fillStyle = s || '#000'; const x = tmp.fillStyle; if (x[0] === '#') return [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16) / 255); const m = x.match(/[0-9.]+/g); return m ? m.slice(0, 3).map(v => v / 255) : [.4, .2, .3]; };
  const lift = v => { const mx = Math.max(...v, .001), k = Math.max(1, .62 / mx); return v.map(x => Math.min(1, x * k)); }; // тёмные цвета обложки делаем ярче, оттенок сохраняем
  let A = [.6, .3, .5], B = [.3, .3, .6], C = [.5, .4, .3], TA = A, TB = B, TC = C, time = Math.random() * 500, last = 0, colT = 0, bass = 0, cur = '';
  const step = now => {
    requestAnimationFrame(step); if (now - last < 13) return; // на мониторе 144–240 Гц хватает каждого второго-третьего кадра
    const k = themeOf(), on = !!k && !document.hidden;
    document.body.classList.toggle('hasmesh', !!k || PRO_BG.includes(settings.bgTheme)); document.body.classList.toggle('glorbs', k === 'orbs'); document.body.classList.toggle('gllava', k === 'lava');
    if (cv.hidden === !!k) cv.hidden = !k; if (!on) { last = now; return; }
    const P = prog(k); if (!P) return;
    if (k !== cur || !sc) { cur = k; size(k); gl.useProgram(P.pr); gl.enableVertexAttribArray(P.loc); gl.vertexAttribPointer(P.loc, 2, gl.FLOAT, false, 0, 0); gl.uniform2f(P.U.r, cv.width, cv.height); }
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    time += dt * (engine.paused ? .25 : 1); // на паузе не замирает совсем, а почти
    if (now - colT > 400) { colT = now; const cs = getComputedStyle(document.documentElement); TA = lift(rgb(cs.getPropertyValue('--c1').trim())); TB = lift(rgb(cs.getPropertyValue('--c2').trim())); TC = lift(rgb(cs.getPropertyValue('--c3').trim())); }
    const ease = 1 - Math.pow(.02, dt); A = A.map((v, i) => v + (TA[i] - v) * ease); B = B.map((v, i) => v + (TB[i] - v) * ease); C = C.map((v, i) => v + (TC[i] - v) * ease);
    const bt = bassNow; bass += (bt - bass) * .3;
    gl.uniform1f(P.U.t, time); gl.uniform1f(P.U.bass, bass); gl.uniform3fv(P.U.a, A); gl.uniform3fv(P.U.b, B); gl.uniform3fv(P.U.c, C);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  requestAnimationFrame(step);
})();

// «Живая обложка» и «Плавный градиент» в большом плеере тоже: слой переезжает за открытый плеер
new MutationObserver(() => { const open = $('#full').classList.contains('open'), home = open ? $('#fullbg') : $('#fx');
  for (const el of document.querySelectorAll('.fxcover, .fxmesh, .fxpro')) if (el.parentNode !== home) home.prepend(el); }).observe($('#full'), { attributes: true, attributeFilter: ['class'] });

// Карточка «Дальше» в большом плеере — нажимаемая: включает следующий трек
{ const fn = $('#fNext'); fn.setAttribute('role', 'button'); fn.tabIndex = 0; fn.title = 'Включить следующий';
  fn.addEventListener('click', () => { if (fn.innerHTML.trim()) next(); });
  fn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn.click(); } }); }

// без сети нескачанные треки сыграть нельзя — показываем их бледными заранее
{ const net = () => document.body.classList.toggle('offline', !navigator.onLine); addEventListener('online', net); addEventListener('offline', net); net(); }
