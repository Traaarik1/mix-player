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

async function viaMyMemory(lines, to) {
  // пачками до ~450 символов, строки разделяем переводом строки
  const out = new Array(lines.length).fill(''), packs = []; let cur = [], len = 0;
  lines.forEach((l, i) => { if (!l.trim()) return; if (len + l.length > 450 && cur.length) { packs.push(cur); cur = []; len = 0; } cur.push(i); len += l.length + 1; });
  if (cur.length) packs.push(cur);
  for (const p of packs) {
    const q = p.map(i => lines[i]).join('\n');
    const r = await fetch(`https://api.mymemory.translated.net/get?${new URLSearchParams({ q, langpair: `autodetect|${to}` })}`, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error('mymemory ' + r.status);
    const j = await r.json(); const t = j?.responseData?.translatedText;
    if (!t || /MYMEMORY WARNING|QUERY LENGTH/i.test(t)) throw new Error('limit');
    const parts = t.split(/\n/); p.forEach((i, k) => { out[i] = (parts[k] || '').trim(); });
  }
  return out;
}

export async function translateLines(lines, to) {
  return (await viaBrowser(lines, to)) || viaMyMemory(lines, to);
}
