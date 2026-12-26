// Страница песни по ссылке. Весь трек играет официальный плеер YouTube, отрывок отдаёт Deezer. Файла из чужого Telegram здесь нет.
import { drawRays, drawDisc, toneOf, unpack, even } from './disc.js';
const p = new URLSearchParams(location.hash.slice(1)), $ = id => document.getElementById(id), title = (p.get('t') || 'Песня').slice(0, 200), artist = (p.get('a') || '').slice(0, 200), dz = /^\d+$/.test(p.get('d') || '') ? p.get('d') : '', yt = /^[\w-]{11}$/.test(p.get('y') || '') ? p.get('y') : '', ring = unpack(p.get('w')) || even();
const EN = !/^(ru|uk|be|kk)/i.test(navigator.language || 'ru'), L = (r, e) => EN ? e : r; if (EN) { document.documentElement.lang = 'en'; $('full').textContent = 'Play the full song'; $('find').textContent = 'Find the full song on YouTube'; $('play').textContent = '30-second preview'; $('disc').setAttribute('aria-label', 'Play the preview'); $('mix').textContent = 'Sent from Mix, a free player for your own music'; }
const root = document.documentElement, q = encodeURIComponent((artist + ' ' + title).trim()); let tone = toneOf(null), audio = null;
$('title').textContent = title; $('artist').textContent = artist; document.title = title + (artist ? ', ' + artist : '');
{ const h = $('title'); let s = innerWidth < 900 ? 60 : 76; while (s > 30 && (h.scrollWidth > h.clientWidth + 1 || h.scrollHeight > s * 3.3 || title.split(/\s+/).some(w => { const c = document.createElement('canvas').getContext('2d'); c.font = `800 ${s}px "K Unb"`; return c.measureText(w).width * .96 > h.clientWidth; }))) h.style.fontSize = (s -= 2) + 'px'; }
// лучи: пройденная часть отрывка светлая
function rays() { const g = $('cv').getContext('2d'); g.clearRect(0, 0, 1000, 1000); drawRays(g, 500, 500, 360, ring, tone.ray, 0, .34); const k = audio && audio.duration ? audio.currentTime / audio.duration : 0; if (k > 0) { g.save(); g.beginPath(); g.moveTo(500, 500); g.arc(500, 500, 720, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); g.closePath(); g.clip(); drawRays(g, 500, 500, 360, ring, tone.ink, 0, .34); g.restore(); } }
function paint(img) { tone = toneOf(img); root.style.setProperty('--b', tone.bg); root.style.setProperty('--i', tone.ink); rays(); drawDisc($('rot').getContext('2d'), 360, 360, 358, img, tone.bg); }
paint(null);
const link = (n, u) => { let a = $('links').querySelector(`[data-n="${n}"]`); if (!a) { a = document.createElement('a'); a.dataset.n = n; a.target = '_blank'; a.rel = 'noopener'; a.textContent = n; $('links').append(a); } a.href = u; };
link('Spotify', 'https://open.spotify.com/search/' + q); link(L('Яндекс Музыка', 'Yandex Music'), 'https://music.yandex.ru/search?text=' + q); link('Apple Music', 'https://music.apple.com/search?term=' + q); link('SoundCloud', 'https://soundcloud.com/search?q=' + q); link('Deezer', dz ? 'https://www.deezer.com/track/' + dz : 'https://www.deezer.com/search/' + q);
if (yt) { $('full').hidden = false; $('full').onclick = () => {
  audio?.pause(); const f = document.createElement('iframe'); f.src = `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&playsinline=1&rel=0`; f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.title = title; $('video').replaceChildren(f); $('video').hidden = false; document.body.classList.add('vid', 'on'); $('full').hidden = $('play').hidden = true;
  $('note').hidden = false; $('note').replaceChildren(L('Не играет? ', 'Not playing? '), Object.assign(document.createElement('a'), { href: 'https://www.youtube.com/watch?v=' + yt, target: '_blank', rel: 'noopener', textContent: L('Открыть в YouTube', 'Open in YouTube'), style: 'color:inherit' }));
}; } else { $('find').hidden = false; $('find').href = 'https://www.youtube.com/results?search_query=' + q; }
const jsonp = path => new Promise((ok, no) => { const cb = 'dz' + Math.random().toString(36).slice(2), s = document.createElement('script'), end = () => { window[cb] = () => {}; s.remove(); }; const t = setTimeout(() => { end(); no(Error('timeout')); }, 9000); window[cb] = d => { clearTimeout(t); end(); ok(d); }; s.onerror = () => { clearTimeout(t); end(); no(Error('net')); }; s.src = `https://api.deezer.com/${path}?output=jsonp&callback=${cb}`; document.head.append(s); });
const low = s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/\s*[([](feat|ft|with).*?[)\]]/g, '').trim();
fetch(`https://itunes.apple.com/search?media=music&entity=song&limit=5&term=${q}`).then(r => r.json()).then(j => { const x = j.results.find(s => low(s.trackName) === low(title) && low(s.artistName).includes(low(artist).split(/[,&]/)[0].trim())); if (x) link('Apple Music', x.trackViewUrl); }).catch(() => {});
if (dz) try {
  const d = await jsonp('track/' + dz), src = d.album?.cover_xl || d.album?.cover_big;
  if (src) { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src; await im.decode(); paint(im); }
  if (d.preview) {
    audio = new Audio(d.preview); const b = $('play'); b.hidden = false; let raf = 0; const loop = () => { rays(); if (!audio.paused) raf = requestAnimationFrame(loop); };
    const st = () => { document.body.classList.toggle('on', !audio.paused || document.body.classList.contains('vid')); b.textContent = audio.paused ? L('Отрывок 30 секунд', '30-second preview') : L('Пауза', 'Pause'); cancelAnimationFrame(raf); loop(); }; audio.onplay = audio.onpause = audio.onended = st;
    b.onclick = $('disc').onclick = () => { if (document.body.classList.contains('vid')) return; audio.paused ? audio.play().catch(() => {}) : audio.pause(); };
  }
} catch {}
