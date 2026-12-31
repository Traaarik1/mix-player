// Названия, исправленные вручную: слияние между устройствами. У каждого своё время, побеждает более позднее.
// local(code) → { title, artist, manual } или null, если песни на этом устройстве нет; at — отметки этого устройства.
// Файлы прежних версий идут без отметок: тогда, как раньше, решает время всего файла (fileNewer).
export function mergeRenames({ remote = {}, remoteAt = {}, at = {}, local, mine = [], fileNewer }) {
  const take = {}, times = {}, far = {}; let push = false;
  for (const code of new Set([...Object.keys(remote), ...mine])) {
    const r = remote[code], l = local(code), ra = Number(remoteAt[code]) || 0, la = Number(at[code]) || 0;
    if (!r?.title) { if (l?.manual) { push = true; if (la) times[code] = la; } continue; } // в файле этого названия нет: вернём его туда
    const name = { title: String(r.title), artist: String(r.artist || '') };
    if (!l) { far[code] = { ...name, at: ra }; continue; } // песни здесь ещё нет: храним название, чтобы не стереть его из файла
    const same = l.manual && l.title === name.title && (l.artist || '') === name.artist;
    const keep = !same && l.manual && (la !== ra ? la > ra : !la && !fileNewer);
    if (!same && !keep) take[code] = name; if (keep || (same && la > ra)) push = true;
    const t = keep ? la : same ? Math.max(la, ra) : ra; if (t) times[code] = t;
  }
  return { take, times, far, push };
}
