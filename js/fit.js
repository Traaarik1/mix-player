// Какой квадрат взять из обложки, которая не квадратная или нарисована с полями: кадр из видео, картинка в чёрной рамке.
// Поля срезаем, а по длинной стороне ставим квадрат туда, где на картинке главное. Ничего не растягиваем.
const N = 96;
function pixels(src, w, h) {
  const k = N / Math.max(w, h), W = Math.max(8, Math.round(w * k)), H = Math.max(8, Math.round(h * k)), c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, W, H);
  return { d: g.getImageData(0, 0, W, H).data, W, H };
}
// Сколько полос с края занято одним ровным цветом. Поле должно кончаться резким краем картинки, а не буквой на пустом фоне
function edge(px, n, len, at) {
  const c = [0, 1, 2].map(k => { const a = []; for (let i = 0; i < len; i++) a.push(px[at(0, i) + k]); return a.sort((x, y) => x - y)[len >> 1]; });
  const flat = r => { let s = 0; for (let i = 0; i < len; i++) { const p = at(r, i); if (Math.abs(px[p] - c[0]) + Math.abs(px[p + 1] - c[1]) + Math.abs(px[p + 2] - c[2]) < 42) s++; } return s / len; };
  let r = 0; while (r < n * .4 && flat(r) > .82) r++;
  return r && r < n * .4 && Math.min(flat(r), flat(r + 1)) < .45 ? r + 1 : 0; // +1: на границе цвета смешаны
}
// → { x, y, s } в долях сторон исходника (s — сторона квадрата в пикселях) или null, если обложку трогать не нужно
export function cropOf(src, w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, { frame = true } = {}) {
  if (!w || !h) return null;
  const { d, W, H } = pixels(src, w, h), at = (x, y) => (y * W + x) * 4;
  let l = 0, r = 0, t = 0, b = 0; const wide = Math.abs(w / h - 1) > .03;
  if (frame || wide) {
    l = edge(d, W, H, (n, i) => at(n, i)); r = edge(d, W, H, (n, i) => at(W - 1 - n, i));
    t = edge(d, H, W, (n, i) => at(i, n)); b = edge(d, H, W, (n, i) => at(i, H - 1 - n));
  }
  const iw = W - l - r, ih = H - t - b;
  if (!wide && !(l || r || t || b)) return null;
  if (iw < W * .3 || ih < H * .3) return null;
  const s = Math.min(iw, ih), room = Math.max(iw, ih) - s, across = iw >= ih; let best = room / 2;
  if (room > 1) {
    // заметность: контраст с соседями и насыщенный цвет; считаем по полосам вдоль длинной стороны
    const sum = new Float64Array(Math.max(iw, ih)), v = (x, y, k) => d[at(x, y) + k];
    for (let y = t + 1; y < H - b - 1; y++) for (let x = l + 1; x < W - r - 1; x++) {
      let e = 0; for (let k = 0; k < 3; k++) e += Math.abs(v(x + 1, y, k) - v(x - 1, y, k)) + Math.abs(v(x, y + 1, k) - v(x, y - 1, k));
      const mx = Math.max(v(x, y, 0), v(x, y, 1), v(x, y, 2)), mn = Math.min(v(x, y, 0), v(x, y, 1), v(x, y, 2));
      sum[across ? x - l : y - t] += Math.min(e, 260) + (mx - mn) * .35;
    }
    let top = -1;
    for (let o = 0; o <= room; o++) {
      let q = 0; for (let i = 0; i < s; i++) { const u = (i + .5) / s * 2 - 1; q += sum[o + i] * (1 - u * u * .85); } // важнее то, что у центра круга
      q *= 1 - .3 * Math.abs(o - room / 2) / (room / 2); // при равных лучше середина кадра
      if (q > top) { top = q; best = o; }
    }
  }
  return { x: (l + (across ? best : 0)) / W, y: (t + (across ? 0 : best)) / H, s: Math.floor(s / Math.max(W, H) * Math.max(w, h)) };
}
export function drawCrop(src, q, size) {
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, c = document.createElement('canvas'); c.width = c.height = Math.min(size, Math.max(64, q.s));
  const x = Math.min(q.x * w, w - q.s), y = Math.min(q.y * h, h - q.s), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(src, Math.max(0, x), Math.max(0, y), q.s, q.s, 0, 0, c.width, c.height); return c;
}

// Для круглой наклейки: подменяем только показ, адрес картинки остаётся прежним — по нему считают цвет и фон
const made = new Map();
export async function fitRound(img) {
  for (let i = 0; i < 60 && !img.getAttribute('src'); i++) await new Promise(r => setTimeout(r, 50));
  const src = img.src; if (!src) return;
  if (!made.has(src)) {
    made.set(src, (async () => {
      const bm = await createImageBitmap(await fetch(src).then(r => r.blob())), q = cropOf(bm); let u = null;
      if (q) u = URL.createObjectURL(await new Promise(r => drawCrop(bm, q, 640).toBlob(r, 'image/jpeg', .9)));
      bm.close?.(); return u;
    })().catch(() => null));
    if (made.size > 40) { const [k, p] = made.entries().next().value; made.delete(k); p.then(u => u && setTimeout(() => URL.revokeObjectURL(u), 60e3)); }
  }
  const u = await made.get(src);
  if (img.src === src) img.style.content = u ? `url("${u}")` : '';
}
