// Ожидание с пределом: сеть и Telegram иногда не отвечают вообще, и без предела плеер ждал бы вечно.
export const netError = msg => Object.assign(new Error(msg), { code: 'net' });
export function withTimeout(p, ms, msg = 'нет ответа') {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(netError(msg)), ms); })]).finally(() => clearTimeout(t));
}
// Долгая загрузка: время не ограничено, пока есть движение; тишина дольше idle мс — обрыв. start получает функцию «есть движение».
export function withStall(start, idle, msg = 'загрузка остановилась') {
  return new Promise((res, rej) => {
    let t, over = false;
    const end = f => v => { over = true; clearTimeout(t); f(v); };
    const beat = () => { if (over) return; clearTimeout(t); t = setTimeout(() => end(rej)(netError(msg)), idle); };
    beat(); Promise.resolve().then(() => start(beat)).then(end(res), end(rej));
  });
}
