// Mix — виджет для iPhone (приложение Scriptable, бесплатно).
// Показывает текущий трек с обложкой и итоги недели, как виджет Spotify. Нажатие открывает Mix.
// Токен бота хранится только в связке ключей Scriptable (Keychain), в этом файле его нет.

const MIX_URL = 'https://traaarik1.github.io/mix-player/';
// Нажатие на виджет: iOS не даёт открыть установленное веб-приложение по ссылке напрямую.
// Обход: команда «Mix» в приложении «Команды» с действием «Открыть приложение → Mix» (если Mix там есть в списке).
// Если такой команды нет — поставь false, тогда откроется сайт Mix в Safari.
const OPEN_VIA_SHORTCUT = true;
const TAP_URL = OPEN_VIA_SHORTCUT ? 'shortcuts://run-shortcut?name=Mix' : MIX_URL;
const KEY = 'mixWidgetBot';
const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), 'mix-widget-cache.json');

const token = async () => {
  if (Keychain.contains(KEY)) return Keychain.get(KEY);
  if (config.runsInWidget) return null;
  const a = new Alert();
  a.title = 'Токен бота виджета';
  a.message = 'Вставь токен бота от @BotFather. Он сохранится только в связке ключей этого iPhone.';
  a.addSecureTextField('123456:ABC…');
  a.addAction('Сохранить'); a.addCancelAction('Отмена');
  if (await a.present() !== 0) return null;
  const t = a.textFieldValue(0).trim(); if (!t) return null;
  Keychain.set(KEY, t); return t;
};

const api = async (t, method, params = {}) => {
  const r = new Request(`https://api.telegram.org/bot${t}/${method}`);
  r.method = 'POST'; r.headers = { 'Content-Type': 'application/json' }; r.body = JSON.stringify(params);
  const j = await r.loadJSON(); if (!j.ok) throw new Error(j.description || method); return j.result;
};

// берём самую свежую правку файла mix-widget.json из канала и подтверждаем прочитанное
const fresh = async (t) => {
  const ups = await api(t, 'getUpdates', { allowed_updates: ['channel_post', 'edited_channel_post'], timeout: 0 });
  let doc = null, last = 0;
  for (const u of ups) { last = Math.max(last, u.update_id); const p = u.edited_channel_post || u.channel_post; if (p?.document?.file_name === 'mix-widget.json') doc = p.document; }
  if (last) await api(t, 'getUpdates', { offset: last + 1, timeout: 0 });
  if (!doc) return null;
  const f = await api(t, 'getFile', { file_id: doc.file_id });
  const data = await new Request(`https://api.telegram.org/file/bot${t}/${f.file_path}`).loadString();
  fm.writeString(cachePath, data);
  return JSON.parse(data);
};

const load = async () => {
  const t = await token();
  if (t) { try { const d = await fresh(t); if (d) return d; } catch (e) { console.log(e); } }
  return fm.fileExists(cachePath) ? JSON.parse(fm.readString(cachePath)) : null;
};

const coverOf = async (now) => {
  try {
    if (now?.cover) return Image.fromData(Data.fromBase64String(now.cover.split(',')[1]));
    if (now?.art) return await new Request(now.art).loadImage();
  } catch (e) {}
  return null;
};

const ago = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? 'сейчас' : m < 60 ? `${m} мин назад` : m < 1440 ? `${Math.round(m / 60)} ч назад` : `${Math.round(m / 1440)} дн назад`; };
const txt = (st, s, size, weight = 'regular', op = 1) => { const x = st.addText(s); x.font = weight === 'bold' ? Font.boldSystemFont(size) : weight === 'semibold' ? Font.semiboldSystemFont(size) : Font.systemFont(size); x.textColor = new Color('#ffffff', op); x.lineLimit = 1; return x; };

const build = async (d) => {
  const w = new ListWidget(); w.url = TAP_URL; w.refreshAfterDate = new Date(Date.now() + 10 * 60e3);
  const fam = config.widgetFamily || 'medium';
  const now = d?.now, img = await coverOf(now);
  const g = new LinearGradient(); g.colors = [new Color('#1a1320'), new Color('#0b0a0e')]; g.locations = [0, 1]; w.backgroundGradient = g;
  if (!d || !now) { w.setPadding(14, 14, 14, 14); txt(w, 'Mix', 18, 'bold'); w.addSpacer(4); txt(w, d ? 'Ничего не играет' : 'Нет данных: включи виджет в Mix → Настройки', 12, 'regular', .7).lineLimit = 3; return w; }
  const status = d.paused ? `Пауза · ${ago(d.at)}` : `Сейчас · ${ago(d.at)}`;

  if (fam === 'small') {
    if (img) { w.backgroundImage = img; const s = new LinearGradient(); s.colors = [new Color('#000', 0), new Color('#000', .75)]; s.locations = [.35, 1]; w.backgroundGradient = s; }
    w.setPadding(12, 12, 12, 12); w.addSpacer();
    txt(w, now.title, 14, 'bold'); txt(w, now.artist, 12, 'regular', .75);
    return w;
  }

  w.setPadding(14, 14, 14, 14);
  const row = w.addStack(); row.centerAlignContent();
  if (img) { const im = row.addImage(img); im.imageSize = new Size(fam === 'large' ? 120 : 108, fam === 'large' ? 120 : 108); im.cornerRadius = 12; row.addSpacer(12); }
  const col = row.addStack(); col.layoutVertically();
  txt(col, status, 11, 'semibold', .55); col.addSpacer(4);
  txt(col, now.title, 17, 'bold').lineLimit = 2; txt(col, now.artist, 13, 'regular', .75);
  col.addSpacer(8);
  if (d.week) txt(col, `${d.week.minutes} мин за неделю · ${d.week.plays} прослушиваний`, 11, 'regular', .6);

  if (fam === 'large' && d.week?.top?.length) {
    w.addSpacer(14); txt(w, 'Топ недели', 13, 'bold'); w.addSpacer(6);
    d.week.top.forEach((x, i) => { const r = w.addStack(); txt(r, `${i + 1}`, 13, 'bold', .5); r.addSpacer(8); txt(r, `${x.title} — ${x.artist}`, 13); r.addSpacer(); txt(r, `${x.n}×`, 12, 'regular', .5); w.addSpacer(4); });
    if (d.week.artist) { w.addSpacer(6); txt(w, `Исполнитель недели: ${d.week.artist}`, 12, 'regular', .65); }
  }
  w.addSpacer();
  return w;
};

const w = await build(await load());
if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
Script.complete();
