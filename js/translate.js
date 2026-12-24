// Перевод текста песни. Бесплатно: сначала встроенный переводчик браузера (Chrome, работает на устройстве),
// иначе MyMemory (без ключа, ~5000 символов в день). Результат кэшируется вызывающим кодом.
const CYR = /[а-яё]/i;

// уже на нужном языке — переводить нечего
export function alreadyIn(lines, to) {
  const s = lines.join(' ');
  const cyr = (s.match(/[а-яё]/gi) || []).length, lat = (s.match(/[a-z]/gi) || []).length;
  return to === 'ru' ? cyr > lat * 2 : lat > cyr * 2;
}

async function viaBrowser(lines, to) {
  const T = globalThis.Translator; if (!T?.create) return null;
  const from = CYR.test(lines.join(' ')) ? 'ru' : 'en';
  if (from === to) return null;
  try {
    // только если модель уже на устройстве: скачивание может зависнуть надолго
    const lim = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
    if ((await lim(T.availability({ sourceLanguage: from, targetLanguage: to }), 3000)) !== 'available') return null;
    const tr = await lim(T.create({ sourceLanguage: from, targetLanguage: to }), 5000);
    const out = []; for (const l of lines) out.push(l.trim() ? await tr.translate(l) : '');
    return out;
  } catch { return null; }
}

// ошибки MyMemory приходят с кодом 200 прямо в поле перевода: показывать их под строкой нельзя
const SAME = /PLEASE SELECT TWO DISTINCT LANGUAGES/i;
const SERVICE = /PLEASE SELECT TWO DISTINCT LANGUAGES|MYMEMORY WARNING|QUERY LENGTH LIMIT|NO QUERY SPECIFIED|INVALID LANGUAGE PAIR|INVALID (SOURCE|TARGET) LANGUAGE|IS AN INVALID/i;
// сохранённый перевод годится, если в нём нет ответа об ошибке (до 25.12.2026 такие сохранялись)
export const cleanSaved = tr => Array.isArray(tr) && !tr.some(l => SERVICE.test(l || ''));

async function viaMyMemory(lines, to) {
  // пачками до ~450 символов, строки разделяем переводом строки
  const out = new Array(lines.length).fill(''), packs = [];
  // строки с русскими словами идут отдельно от остальных: иначе вся пачка определяется как русская и остаётся без перевода
  for (const cyr of [false, true]) {
    let cur = [], len = 0;
    lines.forEach((l, i) => { if (!l.trim() || CYR.test(l) !== cyr) return; if (len + l.length > 450 && cur.length) { packs.push(cur); cur = []; len = 0; } cur.push(i); len += l.length + 1; });
    if (cur.length) packs.push(cur);
  }
  for (const p of packs) {
    const q = p.map(i => lines[i]).join('\n');
    const r = await fetch(`https://api.mymemory.translated.net/get?${new URLSearchParams({ q, langpair: `autodetect|${to}` })}`, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error(r.status === 429 ? 'limit' : 'mymemory ' + r.status);
    const j = await r.json(); const t = j?.responseData?.translatedText;
    const err = `${t || ''} ${j?.responseDetails || ''}`;
    if (SAME.test(err)) continue; // строки уже на нужном языке
    if (/MYMEMORY WARNING/i.test(err) || j?.quotaFinished === true || +j?.responseStatus === 429) throw new Error('limit');
    if (!t || SERVICE.test(err) || (j.responseStatus && +j.responseStatus !== 200)) throw new Error('mymemory ' + (j?.responseStatus || 'пусто'));
    const parts = t.split(/\n/); p.forEach((i, k) => { out[i] = (parts[k] || '').trim(); });
  }
  return out;
}

export async function translateLines(lines, to) {
  return (await viaBrowser(lines, to)) || viaMyMemory(lines, to);
}
