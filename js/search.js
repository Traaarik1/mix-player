// Поиск по своей музыке: «е» и «ё» одинаковы, «кизару» находит kizaru, «kino» находит «Кино», опечатки прощаются.
// Оба алфавита приводим к одной записи по звучанию, а потом сравниваем слова.
const RU = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'iu', я: 'ia', і: 'i', ї: 'i', є: 'e', ґ: 'g' };
const SPECIAL = { $: 's', '@': 'a', '€': 'e', ł: 'l', ø: 'o', ß: 'ss', æ: 'e', œ: 'e', đ: 'd', ı: 'i' };
export const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/(?<=[a-z])\p{M}+/gu, '').normalize('NFC').replace(/ё/g, 'е').replace(/(?<=\p{L})[$@€](?=\p{L}|$)|(?<=^|\s)[$@€](?=\p{L})|(?<=\p{L})[$@€]/gu, c => SPECIAL[c]).replace(/[łøßæœđı]/g, c => SPECIAL[c]).replace(/['’`´]/g, '');
const wordsOf = s => s.match(/[\p{L}\p{N}]+/gu) || [];
// слово → запись по звучанию
export function sound(w) {
  const latin = /[a-z]/.test(w);
  let s = w.replace(/[а-яёіїєґ]/g, c => RU[c]);
  if (latin) s = s.replace(/(.)\1+/g, (m, c) => c === 'o' ? 'u' : c === 'e' ? 'i' : c).replace(/tch/g, 'ch').replace(/s(?:ch|hch)/g, 'sh').replace(/zh/g, 'j').replace(/kh/g, 'h').replace(/ph/g, 'f').replace(/th/g, 't').replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c(?!h)/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks').replace(/w/g, 'v').replace(/y/g, 'i').replace(/(?<=.{3})e$/, '');
  return s.replace(/(.)\1+/g, '$1');
}
const VOWEL = /[aeiou]/, cost = c => VOWEL.test(c) ? .5 : 1;
const PAIR = new Set(['bp', 'pb', 'dt', 'td', 'gk', 'kg', 'vf', 'fv', 'zs', 'sz', 'jz', 'zj', 'gh', 'hg']);
// Сколько надо исправить в a, чтобы получилось начало слова b. Гласные путают чаще, поэтому они стоят половину
export function typos(a, b, max = 9) {
  const m = Math.min(b.length, a.length + 3); let pp = null, p = [0];
  for (let j = 1; j <= m; j++) p[j] = p[j - 1] + cost(b[j - 1]);
  for (let i = 1; i <= a.length; i++) {
    const r = [p[0] + cost(a[i - 1])]; let low = r[0];
    for (let j = 1; j <= m; j++) {
      const x = a[i - 1], y = b[j - 1], sub = x === y ? 0 : VOWEL.test(x) && VOWEL.test(y) || PAIR.has(x + y) ? .5 : 1;
      let v = Math.min(p[j - 1] + sub, p[j] + cost(x), r[j - 1] + cost(y));
      if (pp && x === b[j - 2] && a[i - 2] === y) v = Math.min(v, pp[j - 2] + .75); // соседние буквы местами
      r[j] = v; if (v < low) low = v;
    }
    if (low > max) return 99;
    pp = p; p = r;
  }
  // хвост слова можно не дописывать, но чем он длиннее, тем совпадение слабее
  let best = 99; for (let j = 1; j <= m; j++) best = Math.min(best, p[j] + (j === b.length ? 0 : .25));
  return best;
}
const allow = n => n < 4 ? 0 : n < 6 ? 1 : n < 9 ? 1.5 : 2;

// слова похожи? В коротком слове согласные должны совпасть все: иначе «дора» находит «дома»
const bones = w => w.replace(/[aeiou]/g, '');
let near = new Map(), nearFor = '';
function alike(w, x, max) {
  if (x.length < 3 || x.length < w.length - 2 || w.length < 5 && bones(w) !== bones(x)) return false;
  if (nearFor !== w) { nearFor = w; near = new Map(); }
  let v = near.get(x); if (v === undefined) near.set(x, v = typos(w, x, max) <= max); return v;
}

const memo = new Map();
function read(text) {
  let r = memo.get(text); if (r) return r;
  const plain = fold(text), w = wordsOf(plain).map(sound).filter(Boolean);
  r = { plain, w, line: ' ' + w.join(' '), glued: w.join('') };
  if (memo.size > 20000) memo.clear(); memo.set(text, r); return r;
}
// 2 — нашлось как написано или на другом алфавите, 1 — похоже, с опечаткой, 0 — нет
export function match(query, text) {
  const q = read(query), t = read(text);
  if (!q.w.length) return query.trim() && String(text).toLowerCase().includes(query.trim().toLowerCase()) ? 2 : 0;
  if (t.plain.includes(q.plain)) return 2;
  const short = w => w.length < 4; // короткое слово ищем только с начала слов: иначе «мот» есть почти везде
  if (q.w.every(w => t.line.includes(short(w) ? ' ' + w : w))) return 2;
  const g = q.glued; if (g.length > 4 && t.glued.includes(g)) return 2; // «bigbaby tape»
  if (q.w.every(w => { const max = allow(w.length); return t.line.includes(short(w) ? ' ' + w : w) || max && t.w.some(x => alike(w, x, max)); })) return 1;
  // пробел лишний или пропущен: «гонфладд» и GONE.Fludd
  if (g.length > 6 && t.w.some((x, i) => q.w.length > 1 && x.length >= g.length - 1 && typos(g, x, 1) <= 1 || t.w[i + 1] && Math.abs(x.length + t.w[i + 1].length - g.length) < 3 && typos(g, x + t.w[i + 1], 1) <= 1)) return 1;
  return 0;
}
// забыл сменить раскладку: «rbpfhe» вместо «кизару»
const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`", RUS = 'йцукенгшщзхъфывапролджэячсмитьбюё';
export function otherLayout(s) {
  s = String(s).toLowerCase(); const ru = /[а-яё]/.test(s), a = ru ? RUS : EN, b = ru ? EN : RUS;
  return [...s].map(c => { const i = a.indexOf(c); return i < 0 ? c : b[i]; }).join('');
}
// Что подошло под запрос. Точное впереди; похожее добавляем, только если точного почти нет
export function search(query, items, textOf) {
  const go = q => {
    const sure = [], alike = [];
    for (const x of items) { const m = match(q, textOf(x)); if (m) (m > 1 ? sure : alike).push(x); }
    return { sure, alike };
  };
  let r = go(query); const none = !r.sure.length && !r.alike.length;
  if (none && query.trim().length > 2) { const o = go(otherLayout(query)); if (o.sure.length) r = { sure: o.sure, alike: [] }; }
  return r.sure.length > 2 ? r.sure : [...r.sure, ...r.alike];
}
