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
  return s.replace(/dj/g, 'j').replace(/(.)\1+/g, '$1');
}
// Английские слова по-русски пишут на слух: «квин», «фьючер», «лайтс». Второе прочтение того же слова
const EAR = { michael: 'майкл', world: 'ворлд', wrld: 'ворлд', one: 'ван', og: 'оджи', a: 'э', of: 'оф', the: 'зе', love: 'лав', luv: 'лав', imagine: 'имеджин', dragons: 'драгонс', xxxtentacion: 'тентасьон', future: 'фьючер', blood: 'блад', young: 'янг', money: 'мани', heart: 'харт', girl: 'герл', boy: 'бой', night: 'найт', beyonce: 'бейонсе', prodigy: 'продиджи', beatles: 'битлз', eyes: 'айз', guys: 'гайз', two: 'ту', by: 'бай', my: 'май', your: 'ёр', you: 'ю' };
export function ear(w) {
  if (!/^[a-z]+$/.test(w)) return ''; if (EAR[w]) return sound(EAR[w]);
  const s = w.replace(/igh/g, 'ai').replace(/tion/g, 'shn').replace(/ture(?=s?$)/, 'cher').replace(/qu/g, 'kv').replace(/ay|ai/g, 'ei').replace(/o[wu]/g, 'au').replace(/ea/g, 'i').replace(/^wh?/, 'u').replace(/g(?=[ei])/g, 'j')
    .replace(/i([bdfgklmnprstvz])e(?=s?$)/, 'ai$1').replace(/a([bcdfgklmnprstvz])e(?=s?$)/, (m, c) => 'ei' + (c === 'c' ? 's' : c)).replace(/u([bdfgklmnprstvz])e(?=s?$)/, 'iu$1').replace(/o([bdfgklmnprstvz])e(?=s?$)/, 'ou$1');
  return s === w ? '' : sound(s);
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
  const raw = wordsOf(plain), too = raw.map(ear).filter(x => x && !w.includes(x)), at = []; let n = 0; for (const x of w) { at.push(n); n += x.length; } // at: где в слитной записи начинаются слова
  r = { plain, w, all: w.concat(too), line: ' ' + w.concat(too).join(' '), glued: w.join(''), at, first: raw.map(x => x[0]).join('') };
  if (memo.size > 20000) memo.clear(); memo.set(text, r); return r;
}
// служебные слова в запросе не обязательны: «король шут», «the weeknd», «feat»
const SMALL = new Set(['и', 'and', 'the', 'feat', 'ft', 'фит', 'песня', 'трек'].map(sound));
// 2 — нашлось как написано или на другом алфавите, 1 — похоже, с опечаткой, .5 — первые буквы («киш»), 0 — нет
export function match(query, text) {
  const q = read(query), t = read(text);
  if (!q.w.length) return query.trim() && String(text).toLowerCase().includes(query.trim().toLowerCase()) ? 2 : 0;
  if (t.plain.includes(q.plain)) return 2;
  const short = w => w.length < 4; // короткое слово ищем только с начала слов: иначе «мот» есть почти везде
  const main = q.w.filter(w => !SMALL.has(w)), need = main.length ? main : q.w;
  if (need.every(w => t.line.includes(short(w) ? ' ' + w : w))) return 2;
  const g = q.glued; if (g.length > 4 && t.glued.includes(g)) return 2; // «bigbaby tape»
  if (g.length > 1 && t.at.some((p, i) => { if (!t.glued.startsWith(g, p)) return false; const e = p + g.length; return e === t.glued.length || t.at.includes(e, i); })) return 2; // «acdc», «би2», «jayz»
  if (need.every(w => { const max = allow(w.length); return t.line.includes(short(w) ? ' ' + w : w) || max && t.all.some(x => alike(w, x, max)); })) return 1;
  // пробел лишний или пропущен: «гонфладд» и GONE.Fludd
  if (g.length > 6 && t.w.some((x, i) => q.w.length > 1 && x.length >= g.length - 1 && typos(g, x, 1) <= 1 || t.w[i + 1] && Math.abs(x.length + t.w[i + 1].length - g.length) < 3 && typos(g, x + t.w[i + 1], 1) <= 1)) return 1;
  if (g.length > 8 && q.w.length < 3 && t.at.some(p => typos(g, t.glued.slice(p, p + g.length + 1), 2) <= 2)) return 1; // «бигбейбитейп»
  if (q.w.length === 1 && q.plain.length > 2 && q.plain.length < 6 && t.first.includes(q.plain.trim())) return .5;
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
    const sure = [], alike = [], last = [];
    for (const x of items) { const m = match(q, textOf(x)); if (m) (m > 1 ? sure : m === 1 ? alike : last).push(x); }
    return { sure, alike, last };
  };
  let r = go(query); const none = !r.sure.length && !r.alike.length;
  if (none && query.trim().length > 2) { const o = go(otherLayout(query)); if (o.sure.length || o.alike.length) return o.sure.length ? o.sure : o.alike; return r.last; }
  return r.sure.length > 2 ? r.sure : [...r.sure, ...r.alike];
}
