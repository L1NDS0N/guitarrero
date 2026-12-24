// Estúdio: músicas da própria pessoa, convertidas e guardadas só neste navegador (IndexedDB). Nada é enviado.
import { RATE } from './transcribe.js';

const MAX_MB = 100, MIN_S = 15, MAX_S = 720;
const WHY = {
  curta: 'A música precisa ter pelo menos 15 segundos.', longa: 'A música passa de 12 minutos.', grande: `O arquivo passa de ${MAX_MB} MB.`,
  muda: 'Não achei batidas nesta gravação.', formato: 'O navegador não abriu este arquivo. Tente MP3, M4A, OGG ou WAV.', espaco: 'Não coube no espaço do navegador. Apague alguma música e tente de novo.',
};
export const why = code => WHY[code] ?? 'A conversão falhou. Tente de novo.';
const fail = code => Object.assign(new Error(code), { code });

/* ------------------------------------------------ guardado */

let db;
const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function store(mode, go) {
  db ??= await new Promise((ok, no) => {
    const r = indexedDB.open('guitarrero-estudio', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('songs', { keyPath: 'id' }); r.result.createObjectStore('files'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const t = db.transaction(['songs', 'files'], mode), end = new Promise((ok, no) => { t.oncomplete = ok; t.onabort = t.onerror = () => no(t.error); });
  const out = await go(t.objectStore('songs'), t.objectStore('files'));
  await end;
  return out;
}
/** Músicas do estúdio, na ordem escolhida. Cada uma: catálogo + aba (tab: nome da aba) + own. */
export const list = async () => (await store('readonly', s => done(s.getAll())).catch(() => [])).sort((a, b) => a.order - b.order);
export const save = (...songs) => store('readwrite', s => Promise.all(songs.map(x => done(s.put(x)))));
export const remove = id => store('readwrite', (s, f) => Promise.all([done(s.delete(id)), done(f.delete(id))]));
export const open = id => store('readonly', (_, f) => done(f.get(id)));      // { audio: Blob, chart }

/* ------------------------------------------------ nome e artista */

/** Tags ID3v2 (MP3); sem elas, "Artista - Música" no nome do arquivo. */
export async function names(file) {
  const [a, ...b] = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').split(' - ');
  const out = { title: (b.length ? b.join(' - ') : a).trim(), artist: b.length ? a.trim() : '' };
  try {
    const head = new DataView(await file.slice(0, 10).arrayBuffer()), seven = (d, i) => d.getUint8(i) << 21 | d.getUint8(i + 1) << 14 | d.getUint8(i + 2) << 7 | d.getUint8(i + 3);
    if (head.getUint32(0) >>> 8 !== 0x494433) return out;                       // "ID3"
    const v = head.getUint8(3), size = v === 2 ? 6 : 10, d = new DataView(await file.slice(10, 10 + Math.min(seven(head, 6), 1 << 20)).arrayBuffer());
    for (let i = 0; i + size < d.byteLength && d.getUint8(i);) {
      const id = String.fromCharCode(...new Uint8Array(d.buffer, i, v === 2 ? 3 : 4)), n = v === 2 ? d.getUint32(i + 2) & 0xffffff : v === 4 ? seven(d, i + 4) : d.getUint32(i + 4);
      const key = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist' }[id];
      if (key && n > 1 && i + size + n <= d.byteLength) {
        const enc = d.getUint8(i + size), raw = new Uint8Array(d.buffer, i + size + 1, n - 1);
        const s = new TextDecoder(enc === 3 ? 'utf-8' : enc === 0 ? 'windows-1252' : enc === 2 || raw[0] === 0xfe ? 'utf-16be' : 'utf-16le').decode(raw).replace(/^\ufeff/, '').split('\0')[0].trim();
        if (s) out[key] = s;
      }
      i += size + n;
    }
  } catch { /* tag estragada: fica o nome do arquivo */ }
  return out;
}

/* ------------------------------------------------ conversão */

async function listen(file) {                               // arquivo -> mono a 22050 Hz
  let full;
  try { full = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await file.arrayBuffer()); } catch { throw fail('formato'); }
  if (full.duration < MIN_S) throw fail('curta');
  if (full.duration > MAX_S) throw fail('longa');
  const ctx = new OfflineAudioContext(1, Math.ceil(full.duration * RATE), RATE), src = ctx.createBufferSource();
  src.buffer = full;
  src.connect(ctx.destination);
  src.start();
  return { pcm: (await ctx.startRendering()).getChannelData(0), ms: Math.round(full.duration * 1000) };
}

/** Converte e guarda. meta: { title, artist, tab, order }. Devolve a música do catálogo; erro traz .code. */
export async function convert(file, meta, lead, step) {
  if (file.size > MAX_MB * 1e6) throw fail('grande');
  const { pcm, ms } = await listen(file);
  const chart = await new Promise((ok, no) => {
    const w = new Worker(new URL('./transcribe-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => { if (data.v !== undefined) return step(data.v); w.terminate(); if (data.chart) ok(data.chart); else no(fail(data.error)); };
    w.onerror = () => { w.terminate(); no(fail('trabalhador')); };
    w.postMessage({ pcm, lead }, [pcm.buffer]);
  });
  const id = `meu-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const song = { id, own: true, src: `${file.name}|${file.size}`, length_ms: ms + lead, notes: chart.notes.map(d => d.length), ...meta };
  try {
    await store('readwrite', (s, f) => Promise.all([done(s.put(song)), done(f.put({ audio: file, chart: { ...chart, id } }, id))]));
  } catch { throw fail('espaco'); }
  navigator.storage?.persist?.().catch(() => {});           // pede ao navegador para não apagar sozinho
  return song;
}
