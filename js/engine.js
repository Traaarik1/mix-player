import { analyzeAudio } from './wave.js';
// Аудиодвижок Mix.
// Главная идея: переход на следующий трек заранее ставится в расписание звукового потока
// (AudioBufferSourceNode.start(when) + кривые громкости). Звуковой поток не зависит от таймеров JS,
// поэтому переход отыграет точно, даже когда iOS притормаживает страницу при заблокированном экране.

export const EQ_BANDS = [60, 150, 400, 1000, 2400, 6000, 15000];
export const EQ_PRESETS = {
  'Ровно': [0, 0, 0, 0, 0, 0, 0],
  'Басы': [6, 4, 1, 0, 0, 1, 2],
  'Вокал': [-2, -1, 1, 3, 3, 1, 0],
  'Ярко': [-1, 0, 0, 1, 3, 5, 6],
  'Ночь': [2, 1, 0, -1, -2, -4, -6],
  'Рок': [5, 3, -1, -1, 1, 4, 5],
  'Поп': [-1, 1, 3, 3, 1, -1, -1],
  'Рэп': [7, 5, 1, -1, 1, 2, 3],
  'Электро': [5, 3, 0, -2, 1, 4, 4],
  'Джаз': [3, 2, -1, 1, -1, 2, 3],
  'Классика': [3, 1, 0, 0, -1, 2, 3],
  'Акустика': [3, 1, 1, 2, 2, 2, 2],
  'Подкаст': [-4, -2, 1, 4, 4, 1, -2],
};

const N = 256;
const FADE_IN = Float32Array.from({ length: N }, (_, i) => Math.sin(i / (N - 1) * Math.PI / 2));
// Переход как у диджея: бас (бочка) звучит только у одного трека, иначе два ритма сливаются в кашу
const BASS_HZ = 180, BASS_CUT = -24, SWAP = .35;
// Громкость куска буфера (по каждому 8-му сэмплу — быстро)
function loudness(buf, from, to) {
  const d = buf.getChannelData(0), sr = buf.sampleRate, a = Math.max(0, from * sr | 0), b = Math.min(d.length, to * sr | 0);
  let sum = 0, n = 0;
  for (let i = a; i < b; i += 8) { sum += d[i] * d[i]; n++; }
  return n ? Math.sqrt(sum / n) : 0;
}
// Громкость трека «на слух»: средняя по кускам 0,4 с, тишина и тихие места не считаются (как в LUFS, но без фильтра)
export function loudnessOf(buf) {
  const sr = buf.sampleRate, block = Math.round(sr * .4), chans = [...Array(Math.min(2, buf.numberOfChannels))].map((_, c) => buf.getChannelData(c));
  const n = chans[0].length, en = []; let peak = 0;
  for (let b = 0; b + block <= n; b += block) {
    let sum = 0, k = 0;
    for (let i = b; i < b + block; i += 4) for (const d of chans) { const v = d[i]; sum += v * v; k++; const a = v < 0 ? -v : v; if (a > peak) peak = a; }
    en.push(sum / k);
  }
  const db = x => 10 * Math.log10(x || 1e-12);
  let loud = en.filter(x => db(x) > -60);
  if (!loud.length) return { db: -60, peak };
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const gate = db(mean(loud)) - 10;
  loud = loud.filter(x => db(x) > gate);
  return { db: +db(mean(loud)).toFixed(1), peak: +peak.toFixed(3) };
}
export const NORM_TARGET = -11;
// Во сколько раз изменить громкость: громкие тише, тихие громче, но без перегруза
export function normGain(loud, target = NORM_TARGET) {
  if (!loud || !isFinite(loud.db)) return 1;
  const dB = Math.max(-12, Math.min(6, target - loud.db));
  const lin = 10 ** (dB / 20);
  return dB > 0 ? Math.max(1, Math.min(lin, .98 / Math.max(loud.peak, 1e-3))) : lin;
}

// Ритмы совпадают (или один ровно вдвое быстрее) — длинный переход звучит нормально
export function tempoFits(a, b) {
  if (!a || !b) return false;
  const r = Math.max(a, b) / Math.min(a, b);
  return Math.abs(r - 1) < .04 || Math.abs(r - 2) < .08;
}
// Сколько секунд реально можно накладывать: два плотных куска с разным ритмом — коротко
export function smartCf(cf, outTail, inHead, bpmA, bpmB) {
  const LOUD = .08;
  if (outTail < LOUD * .5 || inHead < LOUD * .5) return cf; // один из треков тут тихий: затухание или вступление
  if (tempoFits(bpmA, bpmB)) return Math.min(cf, 8);
  return Math.min(cf, outTail > LOUD && inHead > LOUD ? 2.5 : 4);
}
const FADE_OUT = Float32Array.from({ length: N }, (_, i) => Math.cos(i / (N - 1) * Math.PI / 2));
const scaled = (curve, k) => k === 1 ? curve : curve.map(v => v * k);
const noop = () => {};

export const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Дорожка для медиа-элемента: к ней браузер привязывает кнопки клавиатуры и экрана блокировки.
// На компьютере секунды мало: Chrome не отдаёт кнопки звуку короче 5 секунд, Firefox короче 3, а полную тишину Firefox звуком не считает.
// Поэтому там 12 секунд гула 30 Гц на −70 дБ: его не слышно. На iPhone всё как было: секунда тишины.
function silence() {
  const sr = isIOS ? 48000 : 8000, n = isIOS ? sr : sr * 12, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  [...'RIFF'].forEach((c, i) => v.setUint8(i, c.charCodeAt(0))); v.setUint32(4, 36 + n * 2, true);
  [...'WAVEfmt '].forEach((c, i) => v.setUint8(8 + i, c.charCodeAt(0))); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  [...'data'].forEach((c, i) => v.setUint8(36 + i, c.charCodeAt(0))); v.setUint32(40, n * 2, true);
  if (!isIOS) for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i / sr * 30 * 2 * Math.PI) * 10), true);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

// Декодированный трек занимает ≈23 МБ в минуту (48 кГц, стерео, float32), а iOS без предупреждения
// убивает вкладку при нехватке памяти. На телефонах держим меньше, а очень длинное декодируем с меньшей частотой.
const SMALL = isIOS || /Android/.test(navigator.userAgent) || navigator.deviceMemory <= 4;
// iOS выгружает вкладку уже около 1 ГБ всего (вместе с картинками и интерфейсом), поэтому на телефоне — максимум 2 трека в памяти
const MEM = SMALL ? { total: 240e6, one: 200e6 } : { total: 1.5e9, one: 4e9 };
const KEEP = SMALL ? 2 : 4;            // сколько треков держать декодированными, если хватает памяти
const MAX_SKIP = 100;        // сколько недоступных треков подряд можно пропустить
const DECODE_TIMEOUT = 120e3;
const RESUME_WINDOW = 3 * 60e3; // после короткого звонка доигрываем сами; позже музыка включалась бы «ни с того ни с сего»
const onCall = () => navigator.audioSession?.state === 'interrupted'; // звук забрал звонок, Siri или другое приложение
const note = text => { try { window.__mixLog?.('warn', 'Звук: ' + text); } catch {} }; // в журнал: почему музыка остановилась или пошла сама

// Маршрут звука. direct — обычный выход AudioContext: с audioSession 'playback' WebKit разрешает ему играть
// в фоне и показывает плеер на экране блокировки (webkit.org/b/261554, 275558@main, iOS 17.4+).
// stream — через <audio>: запасной путь для iOS без audioSession. Проверка на устройстве: ?route=stream|direct|auto
const ROUTE_KEY = 'mix-audio-route';
export function setAudioRoute(r) { try { r === 'auto' ? localStorage.removeItem(ROUTE_KEY) : localStorage.setItem(ROUTE_KEY, r); } catch {} }
function audioRoute() {
  let r = null;
  try {
    r = new URLSearchParams(location.search).get('route');
    if (r) setAudioRoute(r);
    r = localStorage.getItem(ROUTE_KEY);
  } catch {}
  if (r === 'stream' || r === 'direct') return r;
  return isIOS && !navigator.audioSession ? 'stream' : 'direct';
}

// Тишина в начале и конце трека (≈ −45 дБ), чтобы переход не проваливался в паузу
function silenceBounds(buf) {
  const thr = 0.0056, sr = buf.sampleRate, n = buf.length, d = n / sr;
  const chs = []; for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
  const loud = i => { for (const c of chs) if (c[i] > thr || c[i] < -thr) return true; return false; };
  let s = 0; while (s < n && !loud(s)) s++;
  if (s >= n) return { s: 0, e: d, d };
  let e = n - 1; while (e > s && !loud(e)) e--;
  return { s: Math.min(15, Math.max(0, s / sr - 0.05)), e: Math.min(d, e / sr + 0.15), d };
}

// Длительность для оценки памяти: у новых файлов она ещё неизвестна, прикидываем по размеру
function estSeconds(track, blob) {
  if (track.duration || track.bounds?.d) return track.duration || track.bounds.d;
  return blob.size * 8 / (/flac|wav|alac/i.test((blob.type || '') + (track.fileName || '')) ? 800e3 : 192e3);
}

// волна для полосы прогресса: WAVE_N столбиков, громкость 1..9 строкой
const WAVE_N = 90;
function peaksOf(buf, n = WAVE_N) {
  const d = buf.getChannelData(0), step = Math.floor(d.length / n), out = [];
  for (let i = 0; i < n; i++) { let s = 0, k = 0; const a = i * step; for (let j = a; j < a + step; j += 64) { s += d[j] * d[j]; k++; } out.push(Math.sqrt(s / (k || 1))); }
  const s = [...out].sort((a, b) => a - b), lo = s[Math.floor(n * .05)], hi = s[Math.floor(n * .97)] || 1;
  return out.map(v => Math.max(1, Math.min(9, Math.round(1 + Math.pow(Math.max(0, v - lo) / ((hi - lo) || 1), 1.4) * 8)))).join('');
}

export class Engine extends EventTarget {
  constructor({ load, getNext, onBounds }) {
    super();
    this.load = load;         // track -> Promise<Blob>
    this.getNext = getNext;   // track -> следующий трек или null
    this.onBounds = onBounds; // (track, {s, e, d}) — сохранить анализ
    this.ctx = null;
    this.cur = null; this.nxt = null; this.fade = null;
    this.tails = new Set();   // ушедшие деки, которые ещё доигрывают хвост перехода
    this.paused = true;
    this.hold = false;        // пауза от человека (или конец очереди): система не должна нас будить
    this.resumeAfter = 0;     // когда случилось прерывание, после которого надо доиграть
    this.asked = false;       // человек сам просил играть, а система не дала: можно повторить при касании
    this.quiet = false;       // громкость убрана на время прерывания
    this.breaks = 0; this.waking = false; this.lost = 0; this.hiddenAt = 0;
    this.unlocked = false;
    this.cf = 6; this.trim = true; this.skipFade = 1.5;
    this.cache = new Map(); this.sizes = new Map();
    this.decodeQ = Promise.resolve();
    this.token = 0; this.nextToken = 0; this.nextLoading = -1;
    this.lastNow = 0; this.stall = 0; this.lastKick = 0; this.kicking = false;
    this.eqGains = EQ_PRESETS['Ровно'].slice();
    this.volume = 0.8; this.fadeToken = 0;
  }

  init() {
    if (this.ctx) return;
    // тип сессии ставим до создания контекста: иначе iOS глушит звук беззвучным режимом и при блокировке
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    const ctx = this.ctx = new AudioContext({ latencyHint: 'playback' });
    this.bus = ctx.createGain();
    this.filters = EQ_BANDS.map((f, i) => {
      const b = ctx.createBiquadFilter();
      b.type = i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
      b.frequency.value = f; b.Q.value = 1.1; b.gain.value = this.eqGains[i];
      return b;
    });
    this.head = ctx.createGain(); this.head.gain.value = this.headroom(this.eqGains); // запас под эквалайзер, чтобы усиленный бас не хрипел
    this.master = ctx.createGain();
    this.master.gain.value = this.volume * this.volume;
    this.bus.connect(this.head); let node = this.head;
    for (const f of this.filters) { node.connect(f); node = f; }
    node.connect(this.master);
    this.route = audioRoute();
    if (this.route === 'stream') {
      const out = ctx.createMediaStreamDestination();
      this.master.connect(out);
      this.outEl = new Audio(); this.outEl.srcObject = out.stream; this.outEl.play().catch(noop);
      // система остановила <audio> (звонок, другое приложение)
      this.outEl.addEventListener('pause', () => { if (!this.paused && !this.waking) this.interrupted(); });
    } else {
      this.master.connect(ctx.destination);
      // Кнопки экрана блокировки и клавиатуры браузер привязывает к настоящему медиа-элементу,
      // а звук Web Audio им не считается. Поэтому рядом всегда идёт зацикленная тишина.
      if (this.route !== 'plain') { this.outEl = new Audio(silence()); this.outEl.loop = true; this.outEl.play().catch(noop); }
    }
    ctx.onstatechange = () => this.onCtxState();
    navigator.audioSession?.addEventListener?.('statechange', () => this.onSession());
    const wake = () => { this.tick(); this.recover(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.hiddenAt = Date.now(); else wake(); });
    addEventListener('pageshow', wake);
    addEventListener('focus', wake);
    // Если iOS отказал в возобновлении без жеста, любое касание вернёт звук
    for (const ev of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(ev, () => this.recover(), { capture: true, passive: true });
    setInterval(() => this.tick(), 250);
  }

  // Safari: состояние 'interrupted' (звонок, Siri, чужое приложение) есть и в новых Chrome. suspend() в нём может бросить ошибку.
  onCtxState() {
    const s = this.ctx.state;
    if (this.kicking) return;
    if (s === 'running') {
      if (this.hold) { this.ctx.suspend().catch(noop); return; } // система разбудила, а человек жал паузу
      if (this.resumeAfter) this.goOn();
      return;
    }
    if (s === 'closed' || this.waking) return;
    if (this.resumeAfter) { if (s === 'suspended' && !this.asked) { this.resumeAfter = 0; note('прерывание кончилось, система не разрешила продолжать'); } return; }
    if (this.paused) return;
    // 'interrupted' — звонок или другое приложение. 'suspended' не по нашей просьбе — вынули наушники: это пауза, само не продолжится
    if (s === 'interrupted') this.interrupted(); else this.stopped('вынули наушники или звук остановила система');
  }
  onSession() {
    if (onCall()) {
      this.breaks++;
      if (this.paused) return;
      this.interrupted();
      const mark = this.resumeAfter; // поток почему-то не остановился: снимаем песню сами, иначе она уйдёт вперёд в тишине
      setTimeout(() => { if (this.resumeAfter === mark && onCall() && this.ctx.state === 'running') this.stopped('звонок, поток не остановился'); }, 1500);
    } else if (this.resumeAfter && this.ctx.state === 'running' && !this.kicking) this.goOn();
  }
  interrupted(asked = false) {
    this.paused = true; this.resumeAfter = Date.now(); this.asked = asked;
    if (!asked) this.breaks++;
    this.quiet = true; const g = this.master.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(0, now);
    note(`${asked ? 'система не дала включить' : 'прервано'} (поток ${this.ctx.state}, сессия ${navigator.audioSession?.state || '?'}, экран ${document.hidden ? 'скрыт' : 'открыт'})`);
    this.emit('state'); this.emit('interrupted');
    // Mix свернули или погас экран, а звонка нет: звук остановился по ошибке, просим его обратно
    if (!asked && this.ctx.state === 'interrupted' && document.hidden && Date.now() - this.hiddenAt < 4000 && navigator.audioSession?.state === 'active') {
      this.asked = true; const mark = this.resumeAfter;
      for (const ms of [400, 1500, 4000]) setTimeout(() => { if (this.resumeAfter === mark && navigator.audioSession.state === 'active') this.recover(); }, ms);
    }
  }
  // Остановлено насовсем: дальше только по кнопке
  stopped(why) { note(why); return this.pause(); }
  // Система вернула звук после прерывания
  goOn() {
    if (onCall()) return; // ещё говорят по телефону
    if (Date.now() - this.resumeAfter > RESUME_WINDOW) { this.stopped('прерывание было долгим, остаёмся на паузе'); return; }
    this.resumeAfter = 0; this.asked = false; this.paused = false; this.louder();
    this.outEl?.play().catch(noop);
    note('продолжаю после прерывания');
    this.emit('state');
  }
  louder() {
    this.quiet = false; const g = this.master.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(0, now); g.linearRampToValueAtTime(this.volume * this.volume, now + .06);
  }
  // Касание или возврат в Mix. Сами продолжаем, только если человек просил играть, а система не дала.
  // После звонка, чужого видео и вынутых наушников не включаемся: иначе музыка заиграет ни с того ни с сего.
  recover() {
    if (!this.resumeAfter || !this.ctx) return;
    if (Date.now() - this.resumeAfter > RESUME_WINDOW) { this.resumeAfter = 0; return; }
    if (!this.asked || onCall()) return;
    if (this.ctx.state === 'running') { this.onCtxState(); return; }
    this.ctx.resume().catch(noop);
    this.outEl?.play().catch(noop);
  }

  decode(track) {
    let p = this.cache.get(track.id);
    if (p) { this.cache.delete(track.id); this.cache.set(track.id, p); return p; } // свежий — в конец очереди на вытеснение
    p = this.decodeNew(track);
    p.catch(() => { if (this.cache.get(track.id) === p) { this.cache.delete(track.id); this.sizes.delete(track.id); } });
    this.cache.set(track.id, p);
    return p;
  }

  // Нужен ли ещё этот трек: при быстром листании старые запросы не качаем и не распаковываем — иначе память кончается
  wanted(track) { return track.id === this.wantCur || track.id === this.wantNext; }
  stale() { return Object.assign(new Error('уже не нужен'), { code: 'stale' }); }
  async decodeNew(track) {
    if (!this.wanted(track)) throw this.stale();
    let blob = await this.load(track), ab;
    if (!this.wanted(track)) throw this.stale();
    // WebKit иногда не читает blob из IndexedDB после сна страницы: один раз берём его заново
    try { ab = await blob.arrayBuffer(); }
    catch { blob = await this.load(track); ab = await blob.arrayBuffer(); }
    // качество снижаем только если длина трека точно известна: оценка по размеру файла сильно ошибается на FLAC
    const sec = track.duration || track.bounds?.d || Math.min(estSeconds(track, blob), 900), rate = [this.ctx.sampleRate, 44100, 32000, 24000, 16000, 11025].find(r => r <= this.ctx.sampleRate && sec * r * 8 <= MEM.one); // чем длиннее запись, тем ниже частота, но не сразу вдвое: на 32 кГц разницу почти не слышно
    if (!rate) throw Object.assign(new Error('трек слишком длинный для памяти устройства'), { code: 'too-long' });
    this.sizes.set(track.id, sec * rate * 8);
    this.evict(track.id);
    let target = this.ctx;
    if (rate !== this.ctx.sampleRate) try { target = new OfflineAudioContext(2, 1, rate); } catch {}
    // По одному: параллельное декодирование роняет вкладку на iOS (webkit.org/b/227636)
    const unpack = () => {
      const run = this.decodeQ.then(() => new Promise((res, rej) => {
        if (!this.wanted(track)) { ab = null; rej(this.stale()); return; }
        const t = setTimeout(() => rej(new Error('декодирование зависло')), DECODE_TIMEOUT);
        // Safari при неудаче отдаёт пустую ошибку (null): дальше все ждут настоящую
        target.decodeAudioData(ab).then(res, e => rej(e || Object.assign(new Error('телефон не смог распаковать файл'), { code: 'decode' }))).finally(() => clearTimeout(t));
      }));
      this.decodeQ = run.catch(noop);
      return run;
    };
    let buf;
    try { buf = await unpack(); }
    catch (e) {
      if (e.code === 'stale' || !this.wanted(track)) throw e;
      // чаще всего это нехватка памяти на телефоне: отпускаем лишнее, читаем файл заново и пробуем ещё раз
      this.spare(track.id);
      ab = await (await this.load(track)).arrayBuffer();
      buf = await unpack();
    }
    this.sizes.set(track.id, buf.length * buf.numberOfChannels * 4);
    if (!track.bounds || track.bpm === undefined || !track.loud || track.peaks?.length !== WAVE_N) {
      if (track.peaks?.length !== WAVE_N) try { track.peaks = peaksOf(buf); } catch {}
      track.bounds ||= silenceBounds(buf);
      if (!track.loud) try { track.loud = loudnessOf(buf); } catch {}
      if (track.bpm === undefined) { const a = analyzeAudio(buf.getChannelData(0), buf.sampleRate); track.bpm = a.bpm; track.rms = a.rms; }
      this.onBounds?.(track, track.bounds);
    }
    this.evict(track.id);
    return buf;
  }

  // Текущий, следующий и только что запрошенный остаются всегда; остальные — пока хватает лимитов
  evict(keepId) {
    let total = 0; for (const v of this.sizes.values()) total += v;
    for (const id of [...this.cache.keys()]) {
      if (this.cache.size <= KEEP && total <= MEM.total) break;
      if (id === this.cur?.track.id || id === this.nxt?.deck.track.id || id === keepId) continue;
      this.cache.delete(id);
      total -= this.sizes.get(id) || 0; this.sizes.delete(id);
    }
  }

  // Отпустить из памяти всё, кроме того, что звучит и что нужно прямо сейчас
  spare(keepId) {
    for (const id of [...this.cache.keys()]) if (id !== this.cur?.track.id && id !== this.nxt?.deck.track.id && id !== keepId) { this.cache.delete(id); this.sizes.delete(id); }
  }

  deck(track, buf) {
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(), bass = this.ctx.createBiquadFilter(), norm = this.ctx.createGain(), tone = this.ctx.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = 20000; tone.Q.value = .5;
    bass.type = 'lowshelf'; bass.frequency.value = BASS_HZ; bass.gain.value = 0;
    norm.gain.value = this.norm ? normGain(track.loud) : 1;
    src.buffer = buf; src.connect(bass).connect(tone).connect(norm).connect(gain).connect(this.bus);
    src.playbackRate.value = this.baseRate || 1;
    const b = track.bounds || { s: 0, e: buf.duration };
    this.live ??= new Set();
    const d = { track, buf, src, gain, bass, norm, tone, rate: this.baseRate || 1, startCtx: 0, offset: 0, fadeEnd: 0, ended: false,
      end: this.trim ? Math.min(b.e, buf.duration) : buf.duration, head: this.trim ? b.s : 0 };
    src.onended = () => {
      try { gain.disconnect(); src.disconnect(); bass.disconnect(); norm.disconnect(); tone.disconnect(); } catch {}
      this.live.delete(d);
      this.tails.delete(d);
      if (this.cur !== d) { this.drop(d); return; }
      d.ended = true;
      if (this.xf) { this.xfDone(); return; } // песня кончилась посреди ручного сведения
      if (this.nxt) { this.promote(); return; }
      if (this.nextLoading === this.nextToken) return; // следующий ещё качается: заиграет сам
      this.finish();
    };
    return d;
  }

  // Очередь кончилась. Контекст ставим на паузу, чтобы перемотка не запустила звук при кнопке «пауза» на экране.
  finish() {
    // Дальше есть что играть, просто оно не успело подготовиться: поток не гасим — с погашенным экраном iPhone не даст включить его снова
    if (this.cur && this.getNext(this.cur.track)) { this.emit('ended'); return; }
    this.paused = true; this.hold = true;
    this.outEl?.pause();
    this.ctx.suspend().catch(noop);
    this.emit('ended'); this.emit('state');
  }

  // Новый трек не открылся, а старый уже заглушён: кнопка не должна показывать «играет» в тишине
  settle() {
    if (this.paused || (this.cur && !this.cur.ended)) return;
    if (this.nxt) { if (this.ctx.currentTime >= this.nxt.at) return; this.cancelNext(); } // иначе он внезапно заиграл бы по старому расписанию
    this.paused = true;
    this.outEl?.pause();
    if (this.softMode() && this.cur) { this.softPos = 0; this.hold = false; this.sleepLater(); } // как на паузе: с погашенным экраном выключенный поток уже не включить
    else { this.hold = true; this.ctx.suspend().catch(noop); }
    this.emit('state');
  }

  // iOS пускает звук только внутри жеста, а до resume() в play() идёт долгий await: будим контекст сразу.
  // Если контекст уже будили, ждём конца декодирования, иначе на паузе снова зазвучит старый трек.
  unlock() {
    this.hold = false;
    if (!this.unlocked || this.ctx.state === 'interrupted' || (this.softMode() && this.ctx.state !== 'running')) { this.unlocked = true; this.ctx.resume().catch(noop); }
    this.outEl?.play().catch(noop);
  }

  // Начать трек сейчас (по клику, «вперёд», перемотка)
  async play(track, { offset = null, fade = 0, keepPaused = false } = {}) {
    this.init();
    this.softPos = null; clearTimeout(this.softTimer);
    if (!keepPaused) this.unlock();
    // продолжаем с паузы: если браузер разрешает автозапуск, звук пошёл бы сам, хотя на экране пауза
    else if (this.paused && !this.softMode()) { this.hold = true; this.outEl?.pause(); this.ctx.suspend().catch(noop); }
    const my = ++this.token, breaks = this.breaks;
    this.pending = keepPaused ? null : { track, offset };
    this.wantCur = track.id;
    let buf;
    // новый трек грузится дольше 0,25 с — старый глушим сразу, а не ждём конца загрузки и потом ещё наложение
    const hush = setTimeout(() => {
      if (fade > 0 && my !== this.token) return;
      this.cancelNext(); // запланированный следующий не должен вступить, пока грузится выбранный
      for (const t of new Set([this.cur, ...this.tails, ...(this.live || [])])) if (t && !t.ended) this.kill(t, 0.12);
    }, fade > 0 ? 250 : 0); // скип (без перехода) — старый глушим сразу, даже при очень быстром перелистывании
    try { buf = await this.decode(track); }
    catch (e) { clearTimeout(hush); if (my !== this.token || e?.code === 'stale') return; this.pending = null; throw e; }
    clearTimeout(hush); // пока грузилось, уже переключили дальше
    if (my !== this.token) return;
    this.pending = null; this.xf = null; // выбрали песню или перемотали: ручное сведение кончилось
    this.cancelNext();
    const ctx = this.ctx, d = this.deck(track, buf), old = this.cur;
    const now = ctx.currentTime, t0 = now + 0.05;
    d.offset = Math.max(0, Math.min(offset ?? d.head, buf.duration - 0.1));
    d.startCtx = t0;
    this.live.add(d);
    d.src.start(t0, d.offset);
    const canFade = fade > 0.05 && old && !old.ended && !this.paused;
    if (canFade) {
      d.gain.gain.setValueAtTime(0, 0);
      d.gain.gain.setValueCurveAtTime(FADE_IN, t0, fade);
      d.fadeEnd = t0 + fade;
      const g = old.gain.gain, k = this.gainNow(old, now);
      try { g.cancelScheduledValues(now); g.setValueAtTime(k, now); g.setValueAtTime(k, t0); g.setValueCurveAtTime(scaled(FADE_OUT, k), t0, fade); } catch { this.kill(old, fade); }
      try { old.src.stop(t0 + fade + 0.1); } catch {}
      this.tails.add(old);
      this.fade = { from: old.track, to: track, t0, dur: fade };
    } else {
      d.gain.gain.value = 1;
      // резкая смена: всё прежнее глушим сразу, иначе при быстрых скипах треки наложатся друг на друга.
      // 20 мс на затухание только чтобы не было щелчка. Глушим вообще всё, что сейчас звучит, а не только известные хвосты
      for (const t of new Set([old, ...this.tails, ...this.live])) if (t && t !== d) this.kill(t, 0.02);
      this.fade = null;
    }
    this.cur = d;
    this.evict(track.id);
    if (!keepPaused && this.breaks === breaks) this.resume(); // пока песня грузилась, зазвонил телефон: остаёмся на паузе
    // перемотка того же трека — не новый трек (иначе история и экран обновляются на каждую перемотку)
    if (old?.track !== track) this.emit('track');
    this.emit('state');
    this.scheduleNext();
  }

  // Заглушить деку насовсем. Кривую перехода не трогаем: пока она идёт, браузер запрещает менять ту же громкость, бросает ошибку,
  // и трек оставался играть поверх нового. Поэтому затухание ведём на соседнем узле, а остановку ставим отдельно и всегда.
  kill(t, sec) {
    const now = this.ctx.currentTime, g = t.norm.gain;
    t.src.onended = () => { this.live.delete(t); this.tails.delete(t); this.drop(t); try { for (const n of [t.gain, t.src, t.bass, t.norm, t.tone]) n.disconnect(); } catch {} }; // иначе «конец трека» включил бы следующий
    try { g.cancelScheduledValues(0); g.setValueAtTime(this.norm ? normGain(t.track.loud) : 1, now); g.linearRampToValueAtTime(0, now + sec); } catch {}
    try { t.src.stop(now + sec + 0.005); } catch { try { t.src.disconnect(); } catch {} this.live.delete(t); }
    this.tails.delete(t); t.ended = true;
  }

  // Доигравшая дека больше не держит распакованный трек (десятки мегабайт), от него нужна только длина
  drop(t) { t.buf = { duration: t.buf.duration }; try { t.src.buffer = null; } catch {} }

  // Сколько сейчас громкости у деки. AudioParam.value в Firefox не отражает автоматизацию, поэтому считаем сами.
  gainNow(deck, now) {
    const f = this.fade;
    if (!f || f.to !== deck.track || now >= deck.fadeEnd) return 1;
    return Math.sin(Math.max(0, Math.min(1, (now - f.t0) / f.dur)) * Math.PI / 2);
  }

  // Заранее поставить следующий трек в расписание
  // Обёртка: сбой подготовки следующего трека не должен ронять плеер (на iPhone это всплывало баннером)
  scheduleNext() {
    return this._scheduleNext().catch(e => {
      console.warn('scheduleNext', e && (e.message || e.name) || e);
      if (this.nxt) return;
      this.nextLoading = -1;
      if (this.cur?.ended) this.finish();
    });
  }
  async _scheduleNext() {
    const cur = this.cur; if (!cur || this.pending || this.xf || this.xfWait) return; // выбранный трек ещё грузится: сначала он
    const my = ++this.nextToken;
    this.nextLoading = my;
    let next = cur.track, buf = null;
    // трек, который не открылся (нет сети, битый файл), пропускаем, а не обрываем очередь
    for (let i = 0; i < MAX_SKIP && !buf; i++) {
      next = this.getNext(next);
      if (!next || next.id === cur.track.id) break;
      this.wantNext = next.id;
      try { buf = await this.decode(next); }
      catch (e) {
        if (my !== this.nextToken) return;
        // «уже не нужен» пришло от прежнего запроса, а трек нужен снова: просим ещё раз, иначе очередь встанет
        if (e?.code === 'stale') buf = await this.decode(next).catch(noop) || null;
        else console.warn('next track', next.title, e);
      }
      if (my !== this.nextToken) return;
    }
    this.nextLoading = -1;
    if (this.cur !== cur || this.nxt || this.pending || this.xf || this.xfWait) return;
    if (!buf) { if (cur.ended) this.finish(); return; }
    const ctx = this.ctx, d = this.deck(next, buf), now = ctx.currentTime;
    const curEnd = cur.startCtx + (cur.end - cur.offset) / (cur.rate || 1); // когда в расписании кончится текущий (с учётом скорости)
    let cf = Math.max(0, Math.min(this.cf, (cur.end - cur.head) / 3, (d.end - d.head) / 3));
    if (cf > 0.05) try { const k = t => this.norm ? normGain(t.loud) : 1; // громкость уже после выравнивания
      cf = smartCf(cf, loudness(cur.buf, cur.end - cf, cur.end) * k(cur.track), loudness(buf, d.head, d.head + cf) * k(next), cur.track.bpm, next.bpm); } catch {}
    // не раньше конца ручного перехода: две кривые на одном параметре браузер не примет
    let at = Math.max(now + 0.1, (cur.fadeEnd || 0) + 0.01, curEnd - cf);
    if (!Number.isFinite(at)) at = now + 0.1; // на iPhone время деки бывает не числом — тогда склейка сразу после текущего
    if (!Number.isFinite(cf)) cf = 0;
    cf = Math.max(0, Math.min(cf, curEnd - at)); // после перемотки к концу на полный переход может не хватить
    d.offset = d.head; d.startCtx = at;
    this.live.add(d);
    d.src.start(at, d.head);
    try {
      if (cf > 0.05) {
        d.gain.gain.setValueAtTime(0, 0);
        d.gain.gain.setValueCurveAtTime(FADE_IN, at, cf);
        cur.gain.gain.setValueCurveAtTime(FADE_OUT, at, cf);
        if (cf >= 1.5) { // на середине перехода бас передаётся новому треку
          const sw = at + cf / 2 - SWAP / 2;
          d.bass.gain.setValueAtTime(BASS_CUT, 0); d.bass.gain.setValueAtTime(BASS_CUT, sw); d.bass.gain.linearRampToValueAtTime(0, sw + SWAP);
          cur.bass.gain.setValueAtTime(0, sw); cur.bass.gain.linearRampToValueAtTime(BASS_CUT, sw + SWAP);
          cur.tone.frequency.setValueAtTime(20000, at); cur.tone.frequency.exponentialRampToValueAtTime(500, at + cf);
        }
      } else {
        d.gain.gain.setValueAtTime(0, 0); d.gain.gain.setValueAtTime(1, at);
        cur.gain.gain.setValueAtTime(0, at);
      }
    } catch { // пересеклось с ещё идущим ручным переходом — ставим жёсткую склейку
      d.gain.gain.cancelScheduledValues(0); d.gain.gain.setValueAtTime(0, 0); d.gain.gain.setValueAtTime(1, at);
      cur.gain.gain.cancelScheduledValues(at); cur.gain.gain.setValueAtTime(0, at);
      cf = 0;
    }
    d.fadeEnd = at + cf;
    this.nxt = { deck: d, at, dur: cf };
    this.emit('state');
  }

  cancelNext() {
    this.nextToken++;
    const n = this.nxt; if (!n) return;
    if (this.ctx.currentTime >= n.at) { this.promote(true); return; }
    this.nxt = null;
    try { n.deck.src.stop(); } catch {}
    try { n.deck.src.disconnect(); n.deck.gain.disconnect(); } catch {}
    this.cur.gain.gain.cancelScheduledValues(n.at);
    try { this.cur.bass.gain.cancelScheduledValues(0); this.cur.bass.gain.setValueAtTime(0, this.ctx.currentTime); } catch {}
    try { this.cur.tone.frequency.cancelScheduledValues(0); this.cur.tone.frequency.setValueAtTime(20000, this.ctx.currentTime); } catch {}
  }

  // Расписанный переход начался — следующий трек становится текущим.
  // quiet: вызывающий сам сразу сменит трек, событие и новое расписание не нужны.
  promote(quiet = false) {
    const n = this.nxt; if (!n) return;
    const old = this.cur;
    this.nxt = null; this.cur = n.deck;
    if (old && !old.ended) this.tails.add(old);
    this.fade = n.dur > 0.05 ? { from: old?.track, to: n.deck.track, t0: n.at, dur: n.dur } : null;
    if (quiet) return;
    this.autoAt = performance.now(); // трек сменился сам
    this.emit('track'); this.emit('state');
    this.scheduleNext();
  }

  tick() {
    const ctx = this.ctx; if (!ctx) return;
    const now = ctx.currentTime;
    if (this.nxt && now >= this.nxt.at) this.promote();
    if (this.fade && now > this.fade.t0 + this.fade.dur + 0.1) { this.fade = null; this.emit('state'); }
    if (!this.paused && this.cur && !this.cur.ended) {
      // Дорожка для кнопок встала: возвращаем, но не сразу и не во время звонка. В WebKit play() обрывает прерывание,
      // и раньше музыка из-за этого играла поверх звонка.
      if (!this.outEl?.paused) this.lost = 0;
      else if (++this.lost >= 6 && !onCall() && ctx.state === 'running') { this.lost = 0; this.outEl.play().catch(noop); }
      // iOS иногда оставляет 'running', но время стоит (после прерывания): встряхиваем контекст
      if (ctx.state === 'running' && now === this.lastNow && !onCall()) {
        if (++this.stall >= 8 && Date.now() - this.lastKick > 10e3) {
          this.stall = 0; this.lastKick = Date.now(); this.kicking = true;
          ctx.suspend().then(() => ctx.resume()).catch(noop).finally(() => { this.kicking = false; });
        }
      } else this.stall = 0;
    }
    this.lastNow = now;
  }

  // Пересчитать следующий трек (поменялась очередь или настройки)
  refreshNext() {
    if (!this.cur || this.xf) return;
    if (this.nxt && this.ctx.currentTime >= this.nxt.at) return; // переход уже идёт
    this.cancelNext(); this.scheduleNext();
  }
  // ---------- сведение руками: следующая песня играет вместе с этой, громкость делит кроссфейдер ----------
  async xfStart() {
    const cur = this.cur, n = this.nxt; if (this.xf) return true;
    if (!cur || cur.ended || this.paused || this.pending || !n || this.fade || this.ctx.currentTime >= n.at - .2 || this.ctx.currentTime < cur.fadeEnd) return false;
    const track = n.deck.track, my = this.token; this.xfWait = true;
    let buf; try { this.cancelNext(); buf = await this.decode(track); } catch { buf = null; } finally { this.xfWait = false; }
    if (!buf || my !== this.token || this.cur !== cur || cur.ended || this.paused) { this.scheduleNext(); return false; }
    const d = this.deck(track, buf), t0 = this.ctx.currentTime + .03;
    d.offset = d.head; d.startCtx = t0; d.gain.gain.value = 0; d.bass.gain.value = BASS_CUT; this.live.add(d); d.src.start(t0, d.head);
    this.xf = { d, x: 0 }; this.emit('state'); return true;
  }
  xfSet(x) {
    const f = this.xf, c = this.cur; if (!f || !c) return; f.x = x = Math.max(0, Math.min(1, x)); const now = this.ctx.currentTime, to = (p, v) => { p.cancelScheduledValues(now); p.setTargetAtTime(v, now, .015); };
    const b = Math.max(0, Math.min(1, (x - .35) / .3)); // в середине бас переходит к новой песне
    to(c.gain.gain, Math.cos(x * Math.PI / 2)); to(f.d.gain.gain, Math.sin(x * Math.PI / 2)); to(c.bass.gain, BASS_CUT * b); to(f.d.bass.gain, BASS_CUT * (1 - b));
  }
  xfDone() {
    const f = this.xf, old = this.cur; if (!f) return; this.xfSet(1); this.xf = null; this.fade = null; this.cur = f.d; if (old && !old.ended) this.kill(old, .08);
    this.evict(f.d.track.id); this.autoAt = performance.now(); this.emit('track'); this.emit('state'); this.scheduleNext();
  }
  xfCancel() { const f = this.xf; if (!f) return; this.xfSet(0); this.xf = null; this.kill(f.d, .06); this.emit('state'); this.scheduleNext(); }
  setCrossfade(sec) { this.cf = sec; this.refreshNext(); }
  setTrim(on) { this.trim = on; }
  // Ровная громкость: меняем плавно и у того, что уже звучит
  setNorm(on) {
    this.norm = on;
    for (const d of this.live || []) try { d.norm.gain.setTargetAtTime(on ? normGain(d.track.loud) : 1, this.ctx.currentTime, .15); } catch {}
  }

  async resume() {
    this.init();
    if (this.pending) { // паузу нажали, пока трек грузился: продолжаем именно его, а не прошлый
      const p = this.pending;
      return this.play(p.track, { offset: p.offset }).catch(e => { console.warn('resume', e); this.settle(); this.emit('ended'); });
    }
    if (!this.cur) { this.emit('state'); return; } // играть нечего: кнопка не должна показывать «играет»
    this.hold = false; this.resumeAfter = 0; this.asked = false;
    try { if (navigator.audioSession?.type === 'auto') navigator.audioSession.type = 'playback'; } catch {} // без этого iOS глушит музыку в фоне
    if (this.softPos != null) { // трек сняли при паузе: ставим с того же места
      const pos = this.softPos; this.softPos = null; clearTimeout(this.softTimer);
      return this.play(this.cur.track, { offset: pos });
    }
    // очередь закончилась: «играть» запускает трек сначала, иначе контекст пошёл бы вхолостую
    if (this.cur?.ended && !this.nxt && this.nextLoading !== this.nextToken) return this.play(this.cur.track);
    this.paused = false; this.unlocked = true;
    this.fadeToken = (this.fadeToken || 0) + 1;
    this.louder();
    this.outEl?.play().catch(noop);
    this.emit('state');
    const ctx = this.ctx;
    if (ctx.state === 'running') return;
    // resume() на iOS и в браузерах с запретом автозапуска может не завершиться никогда: не ждём вечно
    const my = this.waking = {};
    await Promise.race([ctx.resume().catch(noop), new Promise(r => setTimeout(r, 1500))]);
    if (this.waking !== my) return;
    this.waking = false;
    if (!this.paused && ctx.state !== 'running') this.interrupted(true);
  }
  async pause() {
    if (!this.ctx) return;
    this.token++; // трек, который ещё загружается, не должен заиграть после паузы
    this.hold = true; this.resumeAfter = 0; this.asked = false; this.waking = false;
    this.paused = true; this.emit('state');
    // резкая остановка потока на iOS слышна как писк: сначала быстро убираем громкость
    const my = ++this.fadeToken, g = this.master.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(this.quiet ? 0 : this.volume * this.volume, now); g.linearRampToValueAtTime(0, now + .06); this.quiet = false;
    await new Promise(r => setTimeout(r, 80));
    if (my !== this.fadeToken || !this.paused) return;
    if (this.softMode()) {
      // iOS не даёт заблокированному сайту снова запустить остановленный поток, поэтому поток не останавливаем:
      // снимаем трек и запоминаем позицию. Долгая пауза всё же выключает его ради батареи.
      this.softPos = this.position;
      this.hold = false;
      this.cancelNext();
      for (const t of new Set([this.cur, ...this.tails, ...this.live])) { if (!t) continue; this.live.delete(t); t.src.onended = null; try { t.src.stop(); } catch {} }
      this.tails.clear(); this.fade = null;
      this.outEl?.pause();
      this.sleepLater();
      return;
    }
    this.outEl?.pause();
    try { await this.ctx.suspend(); } catch {}
  }
  // долгая пауза на iPhone: через 10 минут поток всё же выключаем ради батареи
  sleepLater() {
    clearTimeout(this.softTimer);
    this.softTimer = setTimeout(() => { if (this.paused && this.softPos != null) { this.hold = true; this.ctx.suspend().catch(noop); } }, 600000);
  }
  toggle() { return this.paused ? this.resume() : this.pause(); }

  // Ускоренное проигрывание при зажатой кнопке. Переход на следующий трек на это время снимается с расписания,
  // иначе он заиграл бы не вовремя.
  setRate(rate) {
    const c = this.cur; if (!c || !this.ctx) return;
    const now = this.ctx.currentTime;
    c.offset = this.position; c.startCtx = now; c.rate = rate;
    c.src.playbackRate.setValueAtTime(rate, now);
  }
  holdStart(rate) {
    if (!this.cur || this.paused || this.xf) return false;
    if (this.nxt && this.ctx.currentTime >= this.nxt.at) return false; // переход уже идёт
    this.cancelNext();
    this.setRate(rate);
    return true;
  }
  // Speed up / slowed: скорость для всех треков, тон меняется вместе со скоростью — как в оригинальных версиях
  setSpeed(r) {
    this.baseRate = r;
    for (const d of this.live || []) try { d.rate = r; if (d === this.cur) this.setRate(r); else d.src.playbackRate.value = r; } catch {}
    this.cancelNext?.(); this.scheduleNext();
  }
  holdEnd() {
    if (!this.cur) return;
    this.setRate(this.baseRate || 1);
    this.scheduleNext();
  }

  softMode() { return isIOS || /[?&]softpause/.test(location.search); }
  seek(pos) {
    if (this.softPos != null) { this.softPos = pos; this.emit('state'); return; }
    if (!this.cur) return;
    return this.play(this.cur.track, { offset: pos, keepPaused: this.paused });
  }

  get position() {
    if (this.softPos != null) return this.softPos;
    const c = this.cur; if (!c) return 0;
    return Math.max(0, Math.min(c.buf.duration, c.offset + Math.max(0, (this.ctx.currentTime - c.startCtx) * (c.rate || 1))));
  }
  get duration() { return this.cur?.buf.duration || 0; }
  get track() { return this.cur?.track || null; }
  // Где на полосе прогресса начнётся переход (секунды трека)
  get mixAt() { const n = this.nxt, c = this.cur; return n && c ? c.offset + (n.at - c.startCtx) : null; }
  get nextTrack() { return this.nxt?.deck.track || null; }
  // 0..1 — насколько далеко зашёл текущий переход (для визуала)
  get mix() {
    const f = this.fade; if (!f || !this.ctx) return null;
    const p = (this.ctx.currentTime - f.t0) / f.dur;
    return p < 0 || p > 1 ? null : { ...f, p, k: Math.sin(p * Math.PI / 2) };
  }

  setVolume(v) { this.volume = v; if (this.master && !this.quiet) this.master.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.03); }
  // Поднятые частоты выходят за предел громкости, и звук хрипит. Поэтому убавляем всё ровно на столько, на сколько эквалайзер поднимает самое громкое место
  headroom(gains) {
    if (!this.ctx || !gains.some(g => g > 0)) return 1;
    this.probe ??= EQ_BANDS.map((f, i) => { const b = this.ctx.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking'; b.frequency.value = f; b.Q.value = 1.1; return b; });
    const n = 160, freqs = Float32Array.from({ length: n }, (_, i) => 20 * 1000 ** (i / (n - 1))), mag = new Float32Array(n), ph = new Float32Array(n), all = new Float32Array(n).fill(1);
    this.probe.forEach((b, i) => { b.gain.value = gains[i]; b.getFrequencyResponse(freqs, mag, ph); for (let j = 0; j < n; j++) all[j] *= mag[j]; });
    return 1 / Math.max(1, ...all);
  }
  setEq(gains) {
    this.eqGains = gains.slice();
    this.head?.gain.setTargetAtTime(this.headroom(gains), this.ctx.currentTime, 0.05);
    this.filters?.forEach((f, i) => f.gain.setTargetAtTime(gains[i], this.ctx.currentTime, 0.05));
  }
  // АЧХ эквалайзера для рисования кривой
  eqResponse(freqs) {
    const out = new Float32Array(freqs.length);
    if (!this.filters) return out.map((_, i) => 0);
    const mag = new Float32Array(freqs.length), ph = new Float32Array(freqs.length);
    for (const f of this.filters) { f.getFrequencyResponse(freqs, mag, ph); for (let i = 0; i < out.length; i++) out[i] += 20 * Math.log10(mag[i]); }
    return out;
  }

  // Для проверки на телефоне
  diag() {
    let mem = 0; for (const v of this.sizes.values()) mem += v;
    return { route: this.route, state: this.ctx?.state, session: navigator.audioSession?.state, sessionType: navigator.audioSession?.type,
      sampleRate: this.ctx?.sampleRate, decodedMB: Math.round(mem / 1e6), paused: this.paused, resumeAfter: this.resumeAfter };
  }

  emit(type) { this.dispatchEvent(new Event(type)); }
}
