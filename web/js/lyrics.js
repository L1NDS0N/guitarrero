// Letra sincronizada: a do projeto, a guardada no aparelho ou a do LRCLIB. A leitura do .lrc e a quebra dos versos
// são iguais em tools/pipeline/lyrics_baker.py e Lyrics.java (conferido em tests/lyrics_test.py e android_test.sh).
const MAX = 44, KEEP_NONE = 7 * 864e5;          // "não tem letra" vale por uma semana

export function split(text) {
  const words = text.split(/\s+/).filter(Boolean).flatMap(w => w.match(new RegExp(`.{1,${MAX}}`, 'gu')) ?? []), s = words.join(' ');
  if (!s) return [];
  for (let n = Math.ceil(s.length / MAX); n > 1; n++)
    for (let limit = Math.ceil(s.length / n); limit <= MAX; limit++) {
      const out = [''];
      for (const w of words) {
        const last = out.at(-1);
        if (last && last.length + 1 + w.length > limit) out.push(w); else out[out.length - 1] = last ? `${last} ${w}` : w;
      }
      if (out.length === n && out.every(x => x.length <= limit)) return out;
    }
  return [s];
}

export function cut(lines) {
  return lines.flatMap(([a, b, s]) => {
    const parts = split(s), total = parts.reduce((n, p) => n + p.length, 0);
    let done = 0;
    return parts.map(p => { const x = a + Math.floor((b - a) * done / total); done += p.length; return [x, a + Math.floor((b - a) * done / total), p]; });
  }).filter(x => x[1] > x[0]);
}

export function parseLrc(text, shift = 0) {
  shift -= Number(/\[offset:\s*([+-]?\d+)\s*\]/i.exec(text)?.[1] ?? 0);
  const rows = [];
  for (const line of text.split(/\r\n|\r|\n/)) {
    const m = /^\s*((?:\[\d+:\d+(?:[.:]\d{1,3})?\]\s*)+)(.*)/.exec(line);
    if (!m) continue;
    const s = m[2].replace(/<\d+:\d+(?:[.:]\d{1,3})?>/g, ' ').split(/\s+/).filter(Boolean).join(' ');
    for (const t of m[1].matchAll(/\[(\d+):(\d+)(?:[.:](\d{1,3}))?\]/g)) rows.push([t[1] * 60000 + t[2] * 1000 + Number((t[3] ?? '0').padEnd(3, '0')) + shift, s]);
  }
  rows.sort((x, y) => x[0] - y[0]);
  return rows.map(([a, s], i) => [Math.max(a, 0), Math.min(a + Math.max(4000, 160 * s.length), rows[i + 1]?.[0] ?? Infinity), s]).filter(([a, b, s]) => s && b > a);
}

const norm = s => String(s).replace(/\(.*?\)|\[.*?\]/g, ' ').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

/** O .lrc do LRCLIB para esta música, ou '' se não houver. Sem rede, dá erro. */
export async function fetchLrc(api, song, seconds) {
  const get = async (path, q) => {
    const r = await fetch(`${api}${path}?${new URLSearchParams(q)}`, { signal: AbortSignal.timeout(15000), referrerPolicy: 'no-referrer' });
    if (r.status === 400 || r.status === 404) return null;
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };
  const good = r => typeof r?.syncedLyrics === 'string' && parseLrc(r.syncedLyrics).length && norm(r.trackName) === norm(song.title) && norm(r.artistName) === norm(song.artist) && Math.abs(r.duration - seconds) <= 5;
  const q = { artist_name: song.artist, track_name: song.title };
  let r = await get('/api/get', { ...q, duration: Math.round(seconds) });
  if (!good(r)) {
    const all = await get('/api/search', q);
    r = (Array.isArray(all) ? all : []).filter(good).sort((x, y) => Math.abs(x.duration - seconds) - Math.abs(y.duration - seconds))[0];
  }
  return r?.syncedLyrics ?? '';
}

/** Do que a busca do LRCLIB devolveu, as letras desta música: { text, synced, off (s a mais ou a menos que a gravação), first (o primeiro verso) }. Com os tempos primeiro, depois a duração mais perto. */
export function found(all, song, seconds) {
  const list = [], seen = new Set();
  for (const r of Array.isArray(all) ? all : []) {
    if (norm(r?.trackName ?? '') !== norm(song.title) || norm(r.artistName ?? '') !== norm(song.artist) || !(r.duration >= 0)) continue;
    const timed = typeof r.syncedLyrics === 'string' ? parseLrc(r.syncedLyrics) : [], synced = timed.length > 0, text = synced ? r.syncedLyrics : r.plainLyrics;
    const first = synced ? timed[0][2] : typeof text === 'string' ? text.split('\n').map(x => x.trim()).find(Boolean) : '';
    if (!first || seen.has(text)) continue;
    seen.add(text);
    list.push({ text, synced, off: Math.round(r.duration - seconds), first });
  }
  return list.map((x, i) => [x, i]).sort(([a, i], [b, j]) => b.synced - a.synced || Math.abs(a.off) - Math.abs(b.off) || i - j).slice(0, 4).map(x => x[0]);
}
/** As letras achadas na internet, para a pessoa escolher (found). Sem rede, dá erro. */
export async function searchLrc(api, song, seconds) {
  const r = await fetch(`${api}/api/search?${new URLSearchParams({ artist_name: song.artist, track_name: song.title })}`, { signal: AbortSignal.timeout(15000), referrerPolicy: 'no-referrer' });
  if (r.status === 400 || r.status === 404) return [];
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return found(await r.json(), song, seconds);
}
/** Quanto a gravação daquela letra difere da nossa, por escrito. */
export const apart = off => (off ? `${Math.abs(off)} s mais ${off > 0 ? 'longa' : 'curta'}` : 'mesma duração');

// Versos em ms do jogo; lista vazia quando não há letra ou não há rede
export async function lyricsFor(api, song, chart, lead) {
  if (chart.lyrics) return cut(chart.lyrics);
  if (!norm(song.artist) || !norm(song.title)) return [];
  const key = `letra:${song.id}`;
  let old = null;
  try { old = JSON.parse(localStorage.getItem(key)); } catch { /* guardado estragado: busca de novo */ }
  if (old?.lrc || (old && Date.now() - old.at < KEEP_NONE)) return cut(parseLrc(old.lrc, lead));
  try {
    const lrc = await fetchLrc(api, song, (song.length_ms - lead) / 1000);
    try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), lrc })); } catch { /* sem espaço: só não guarda */ }
    return cut(parseLrc(lrc, lead));
  } catch { return []; }
}
