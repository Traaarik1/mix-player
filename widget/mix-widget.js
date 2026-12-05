var MIX_WIDGET_VERSION = 'v5 05.12';
function or(a, b) { return a ? a : b; }
var MIX_URL = 'https://traaarik1.github.io/mix-player/';
var OPEN_VIA_SHORTCUT = true;
var TAP_URL = OPEN_VIA_SHORTCUT ? 'shortcuts://run-shortcut?name=Mix' : MIX_URL;
var KEY = 'mixWidgetBot';
var fm = FileManager.local();
var cachePath = fm.joinPath(fm.documentsDirectory(), 'mix-widget-cache.json');

function getToken() {
  if (Keychain.contains(KEY)) return Promise.resolve(Keychain.get(KEY));
  if (config.runsInWidget) return Promise.resolve(null);
  var a = new Alert();
  a.title = 'Токен бота виджета';
  a.message = 'Вставь токен бота Mix Widget от BotFather. Он сохранится только в связке ключей этого iPhone.';
  a.addSecureTextField('123456:ABC');
  a.addAction('Сохранить');
  a.addCancelAction('Отмена');
  return a.present().then(function (i) {
    if (i !== 0) return null;
    var t = a.textFieldValue(0).trim();
    if (!t) return null;
    Keychain.set(KEY, t);
    return t;
  });
}

function api(t, method, params) {
  var r = new Request('https://api.telegram.org/bot' + t + '/' + method);
  r.method = 'POST';
  r.headers = { 'Content-Type': 'application/json' };
  r.body = JSON.stringify(or(params, {}));
  return r.loadJSON().then(function (j) {
    if (!j.ok) throw new Error(or(j.description, method));
    return j.result;
  });
}

function fresh(t) {
  return api(t, 'getUpdates', { allowed_updates: ['channel_post', 'edited_channel_post'], timeout: 0 }).then(function (ups) {
    var doc = null, last = 0;
    ups.forEach(function (u) {
      if (u.update_id > last) last = u.update_id;
      var p = or(u.edited_channel_post, u.channel_post);
      if (p) { if (p.document) { if (p.document.file_name === 'mix-widget.json') doc = p.document; } }
    });
    var ack = last ? api(t, 'getUpdates', { offset: last + 1, timeout: 0 }) : Promise.resolve();
    return ack.then(function () {
      if (!doc) return null;
      return api(t, 'getFile', { file_id: doc.file_id }).then(function (f) {
        return new Request('https://api.telegram.org/file/bot' + t + '/' + f.file_path).loadString();
      }).then(function (data) {
        fm.writeString(cachePath, data);
        return JSON.parse(data);
      });
    });
  });
}

function cached() {
  return fm.fileExists(cachePath) ? JSON.parse(fm.readString(cachePath)) : null;
}

function load() {
  return getToken().then(function (t) {
    if (!t) return cached();
    return fresh(t).then(function (d) { return or(d, cached()); }, function (e) { console.log(e); return cached(); });
  });
}

function coverOf(now) {
  try {
    if (!now) return Promise.resolve(null);
    if (now.cover) return Promise.resolve(Image.fromData(Data.fromBase64String(now.cover.split(',')[1])));
    if (now.art) return new Request(now.art).loadImage().then(function (x) { return x; }, function () { return null; });
  } catch (e) {}
  return Promise.resolve(null);
}

function ago(iso) {
  var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'сейчас';
  if (m < 60) return m + ' мин назад';
  if (m < 1440) return Math.round(m / 60) + ' ч назад';
  return Math.round(m / 1440) + ' дн назад';
}

function txt(st, s, size, weight, op) {
  var x = st.addText(String(s));
  x.font = weight === 'bold' ? Font.boldSystemFont(size) : weight === 'semibold' ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  x.textColor = new Color('#ffffff', op === undefined ? 1 : op);
  x.lineLimit = 1;
  return x;
}

function build(d) {
  var now = d ? d.now : null;
  return coverOf(now).then(function (img) {
    var w = new ListWidget();
    w.url = TAP_URL;
    w.refreshAfterDate = new Date(Date.now() + 10 * 60000);
    var fam = or(config.widgetFamily, 'medium');
    var g = new LinearGradient();
    g.colors = [new Color('#1a1320'), new Color('#0b0a0e')];
    g.locations = [0, 1];
    w.backgroundGradient = g;
    if (!d ? true : !now) {
      w.setPadding(14, 14, 14, 14);
      txt(w, 'Mix ' + MIX_WIDGET_VERSION, 18, 'bold');
      w.addSpacer(4);
      txt(w, d ? 'Ничего не играет' : 'Нет данных: включи трек в Mix и подожди минуту', 12, 'regular', 0.7).lineLimit = 3;
      return w;
    }
    var status = (d.paused ? 'Пауза · ' : 'Сейчас · ') + ago(d.at);
    if (fam === 'small') {
      if (img) {
        w.backgroundImage = img;
        var s = new LinearGradient();
        s.colors = [new Color('#000000', 0), new Color('#000000', 0.75)];
        s.locations = [0.35, 1];
        w.backgroundGradient = s;
      }
      w.setPadding(12, 12, 12, 12);
      w.addSpacer();
      txt(w, now.title, 14, 'bold');
      txt(w, now.artist, 12, 'regular', 0.75);
      return w;
    }
    w.setPadding(14, 14, 14, 14);
    var row = w.addStack();
    row.centerAlignContent();
    if (img) {
      var im = row.addImage(img);
      var sz = fam === 'large' ? 120 : 108;
      im.imageSize = new Size(sz, sz);
      im.cornerRadius = 12;
      row.addSpacer(12);
    }
    var col = row.addStack();
    col.layoutVertically();
    txt(col, status, 11, 'semibold', 0.55);
    col.addSpacer(4);
    txt(col, now.title, 17, 'bold').lineLimit = 2;
    txt(col, now.artist, 13, 'regular', 0.75);
    col.addSpacer(8);
    if (d.week) txt(col, d.week.minutes + ' мин за неделю · ' + d.week.plays + ' прослушиваний', 11, 'regular', 0.6);
    var showTop = false;
    if (fam === 'large') { if (d.week) { if (d.week.top) { if (d.week.top.length) showTop = true; } } }
    if (showTop) {
      w.addSpacer(14);
      txt(w, 'Топ недели', 13, 'bold');
      w.addSpacer(6);
      d.week.top.forEach(function (x, i) {
        var r = w.addStack();
        txt(r, i + 1, 13, 'bold', 0.5);
        r.addSpacer(8);
        txt(r, x.title + ' — ' + x.artist, 13);
        r.addSpacer();
        txt(r, x.n + '×', 12, 'regular', 0.5);
        w.addSpacer(4);
      });
      if (d.week.artist) { w.addSpacer(6); txt(w, 'Исполнитель недели: ' + d.week.artist, 12, 'regular', 0.65); }
    }
    w.addSpacer();
    return w;
  });
}

load().then(build).then(function (w) {
  if (config.runsInWidget) { Script.setWidget(w); Script.complete(); return; }
  return w.presentMedium().then(function () { Script.complete(); });
}).catch(function (e) {
  console.log('Mix widget error: ' + e);
  Script.complete();
});
