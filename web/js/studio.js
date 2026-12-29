// Estúdio: músicas da própria pessoa, convertidas e guardadas só neste navegador (IndexedDB). Só sai daqui a que a pessoa puser no bloco de uma sala (block.js).
import { RATE, GEN } from './transcribe.js';
import { hearBand, PARTS } from './band.js';
import { CIFRA } from './cifra.js';
import { blank, check, counts, keep, mended, same as equal } from './edit.js';
import { keep as lifted } from './lift.js';
import { cover, read } from './tags.js';
import { zip, unzip } from './disc.js';

const MAX_MB = 100, MIN_S = 15, MAX_S = 720;
const WHY = {
  curta: 'A música precisa ter pelo menos 15 segundos.', longa: 'A música passa de 12 minutos.', grande: `O arquivo passa de ${MAX_MB} MB.`,
  muda: 'Não achei batidas nesta gravação.', formato: 'O navegador não abriu este arquivo. Tente MP3, M4A, OGG ou WAV.', espaco: 'Não coube no espaço do navegador. Apague alguma música e tente de novo.',
  copia: 'Este arquivo não é uma cópia das Minhas Músicas.', rede: 'Não consegui baixar o separador de instrumentos. Confira a internet e tente de novo.', ausente: 'Este instrumento quase não toca nesta gravação.', sumiu: 'O navegador apagou o som desta música. Ponha o arquivo de novo.', cancelada: 'Parado. As notas continuam as de antes.',
  faixa: 'Não consegui destacar este instrumento nesta gravação. A música toca como sempre.',
  acordes: 'Os acordes mudaram enquanto o jogo escutava. Tente de novo.', mudou: 'Outra janela trocou as notas desta música.',
  calada: 'Quase não há voz nesta gravação. Escolha outra para cantar.',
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
  const t = db.transaction(['songs', 'files'], mode), end = new Promise((ok, no) => { t.oncomplete = ok; t.onabort = t.onerror = () => no(t.error ?? fail('espaco')); });
  end.catch(() => {});                                      // quem responde é o await lá embaixo
  let out;
  try { out = await go(t.objectStore('songs'), t.objectStore('files')); } catch (e) { try { t.abort(); } catch { /* já caiu sozinha */ } throw e; }       // metade não se guarda
  await end;
  return out;
}
/**
 * Músicas do estúdio, na ordem escolhida. Cada uma: catálogo + aba (tab: nome da aba) + own, e as notas:
 * gen: número do gerador que as fez (sem ele, são de antes de haver número); hand: a pessoa mexeu nelas;
 * rev: quantas vezes já trocaram, e com isso o recorde é de um mapa só; back: há notas de antes guardadas.
 * cifra: número de quem achou os acordes (cifra.js); sem ele, são do gerador antigo.
 * part: o instrumento das notas de agora (sem ele, guitarra); parts: todos os que já têm notas. As dos outros ficam em
 * files, em parts: { baixo: { chart, gen, hand, rev, prev } }.
 * lifts: os instrumentos que têm a faixa separada guardada, para tocar mais alto. O som fica em files, em lifts: { baixo: { blob, lag } } (lift.js).
 */
export const list = async () => (await store('readonly', s => done(s.getAll())).catch(() => [])).sort((a, b) => a.order - b.order);
/** Guarda nome, artista, álbum, gênero, ano, aba e ordem. O resto da ficha é das notas, que podem ter mudado em outra janela. */
export const save = (...songs) => store('readwrite', s => Promise.all(songs.map(async ({ id, title, artist, album, genre, year, tab, order }) => { const now = await done(s.get(id)); if (now) await done(s.put({ ...now, title, artist, album, genre, year, tab, order })); })));
/** Uma ou várias, numa transação só: ou saem todas, ou nenhuma. */
export const remove = (...ids) => store('readwrite', (s, f) => Promise.all(ids.flatMap(id => [done(s.delete(id)), done(f.delete(id))])));
export const open = id => store('readonly', (_, f) => done(f.get(id)));      // { audio: Blob, chart, prev: { chart, gen, hand } }
/** Ficha e notas lidas juntas: outra janela pode ter trocado de instrumento. */
export const both = id => store('readonly', async (s, f) => ({ song: await done(s.get(id)), ...await done(f.get(id)) }));
// Os acordes são da música: os mesmos em todas as notas de v. mended: a hora de cada um que a pessoa corrigiu
function tune(v, { chords, mended = [], cifra }) {
  for (const x of [v, v.prev, ...Object.values(v.parts ?? {}).flatMap(p => [p, p.prev])]) if (x) { const { mended: _, cifra: old, ...c } = x.chart; x.chart = { ...c, chords, ...mended.length && { mended }, ...cifra && { cifra } }; }
  return v;
}
/** Guarda os acordes corrigidos pela pessoa, e quais foram: refazer não os perde, e voltar às notas de antes ou trocar de instrumento também não. */
export const saveChords = (id, chords) => store('readwrite', async (_, f) => {
  const v = await done(f.get(id)), was = new Map(v.chart.chords), had = v.chart.mended ?? [];
  await done(f.put(tune(v, { chords, mended: chords.filter(([t, n]) => had.includes(t) || (was.get(t) ?? n) !== n).map(x => x[0]), cifra: v.chart.cifra }), id));
});
const wasOf = v => (v.chart.chords?.length ? { chords: v.chart.chords, mended: v.chart.mended, beats: v.chart.beats, cifra: v.chart.cifra } : null);
const same = (v, was) => JSON.stringify(wasOf(v)) === JSON.stringify(was);      // ninguém mexeu nos acordes enquanto o jogo escutava

/** Quantos trechos tem a melodia da voz, para a ficha da música. */
const lines = chart => chart.melody?.length || undefined;
/** Põe a melodia, e a boca de quem canta, em todas as notas guardadas que não as têm: são da música, não do instrumento. */
const tuned = (v, melody, mouth) => { for (const p of [v, v.prev, ...Object.values(v.parts ?? {}).flatMap(p => [p, p.prev])]) if (p) { if (melody) p.chart.melody ??= melody; if (mouth) p.chart.mouth ??= mouth; } return v; };
/** Escuta a voz de uma música de antes de haver melodia, para cantar. As notas e os recordes ficam como estão. Devolve o que mudou na ficha. */
export async function findMelody(id, lead, step, signal) {
  const f = await open(id).catch(() => null);
  if (!f) throw fail('sumiu');
  const { charts } = await hearFile(f.audio, ['voz'], lead, step, signal, false), { melody, mouth } = charts.voz ?? {};
  if (!melody) throw fail('calada');
  return write(id, (song, v) => [tuned(v, melody, mouth), { melody: melody.length }]);
}

/* ------------------------------------------------ trocar as notas */

// make(ficha, guardado) diz o que entra: { chart, gen, hand, prev }. Tudo numa transação só: ou troca inteiro, ou nada muda.
// Devolve o que mudou na ficha. part: o instrumento a que as notas novas pertencem; se outra janela trocou de instrumento, nada muda.
async function change(id, make, part) {
  try {
    return await store('readwrite', async (s, f) => {
      const [song, v] = await Promise.all([done(s.get(id)), done(f.get(id))]);
      if (!song || !v) throw fail('sumiu');
      if (part && partOf(song) !== part) throw fail('mudou');
      const now = make(song, v);
      if (v.chart.mouth) now.chart.mouth ??= v.chart.mouth;
      if (v.chart.melody) now.chart.melody ??= v.chart.melody;                 // de antes, ou do jeito antigo, sem a banda separada
      const diff = { gen: now.gen, hand: now.hand, rev: (song.rev ?? 0) + (now.same ? 0 : 1), back: !!now.prev, notes: counts(now.chart), cifra: now.chart.cifra, melody: lines(now.chart) };
      await done(f.put({ audio: v.audio, chart: now.chart, ...now.prev && { prev: now.prev }, ...v.parts && { parts: v.parts }, ...v.lifts && { lifts: v.lifts } }, id));
      await done(s.put({ ...song, ...diff }));
      return diff;
    });
  } catch (e) { throw WHY[e.code] ? e : fail('espaco'); }
}
const current = (song, v) => (song.notes.some(n => n) ? { chart: v.chart, gen: song.gen, hand: song.hand } : v.prev);     // sem notas, não há o que guardar
/** Escuta a música de novo com o gerador de agora, no mesmo instrumento. Os acordes também, menos os que a pessoa corrigiu; a letra e as batidas que ela acertou ficam. */
export async function redo(id, lead, step, signal) {
  const f = await open(id).catch(() => null), song = (await list()).find(s => s.id === id);
  if (!f || !song) throw fail('sumiu');
  const part = partOf(song), was = wasOf(f), { charts, gen, lifts } = await hearFile(f.audio, [part], lead, step, signal, !song.notes.some(n => n), was);       // sem notas, vale também o jeito antigo
  if (!charts[part]) throw fail('ausente');
  const diff = await change(id, (song, v) => {
    const own = charts[part].cifra && same(v, was) || !v.chart.chords?.length ? charts[part] : v.chart, { chart } = tune({ chart: { ...charts[part], id, ...keep(v.chart) }, parts: v.parts }, own);      // as de antes ficam como estavam, com os acordes delas
    return { chart, gen, hand: false, prev: current(song, v) };
  }, part);
  return { ...diff, ...await saveLifts(id, lifts) };
}
/** Renova só os acordes, menos os que a pessoa corrigiu. As notas e os recordes ficam. Devolve o que mudou na ficha. */
export async function redoChords(id, lead, step, signal) {
  const { song, ...f } = await both(id).catch(() => ({}));
  if (!f.audio || !song) throw fail('sumiu');
  const part = partOf(song), was = wasOf(f), { charts: { [part]: c }, lifts } = await hearFile(f.audio, [part], lead, step, signal, false, was);
  if (!c) throw fail('ausente');
  const diff = await write(id, (song, v) => { if (!same(v, was)) throw fail('acordes'); return [tune(v, c), { cifra: c.cifra }]; });
  return { ...diff, ...!guest(song) && await saveLifts(id, lifts) };
}
/** Só a faixa do instrumento de agora, para tocar mais alto (lift.js). Notas, acordes e recordes ficam. */
export async function redoLift(id, lead, step, signal) {
  const { song, ...f } = await both(id).catch(() => ({}));
  if (!f.audio || !song) throw fail('sumiu');
  const { lifts } = await hearFile(f.audio, [partOf(song)], lead, step, signal, false), diff = await saveLifts(id, lifts);
  if (!diff.lifts) throw fail('faixa');
  return diff;
}
// Guardada à parte, depois das notas: se não couber, a música toca como sempre, e nada mais se perde
const saveLifts = (id, lifts) => (Object.keys(lifts).length ? write(id, (song, v) => [{ ...v, lifts: { ...v.lifts, ...lifts } }, { lifts: [...new Set([...song.lifts ?? [], ...Object.keys(lifts)])] }]).catch(e => { console.warn(`faixa: ${e.message}`); return {}; }) : {});
const guest = song => song.src?.startsWith('sala|');       // veio de outra pessoa: não se sabe de que instrumento são as notas
/** Falta a faixa do instrumento que se toca. */
export const flat = song => !guest(song) && !stale(song) && !song.lifts?.includes(partOf(song));
export const partOf = song => song.part ?? 'guitarra';
export const partsOf = song => (Array.isArray(song.parts) ? song.parts : song.parts ? Object.keys(song.parts) : song.notes.some(n => n) ? [partOf(song)] : []);      // nas da casa, parts traz as notas de cada um (parts.js)
/** Notas de mais instrumentos na mesma música. As de agora continuam valendo. Devolve o que mudou na ficha; missing: os que quase não tocam. */
export async function addParts(id, want, lead, step, signal) {
  const f = await open(id).catch(() => null);
  if (!f) throw fail('sumiu');
  const was = wasOf(f), { charts, lifts } = await hearFile(f.audio, want, lead, step, signal, false, was), good = want.filter(k => charts[k]);
  if (!good.length) throw fail('ausente');
  const diff = await write(id, (song, v) => {
    const now = partsOf(song), fresh = good.filter(k => !now.includes(k)), parts = { ...v.parts };
    for (const k of fresh) parts[k] = { chart: { ...charts[k], id, ...keep(v.chart) }, gen: GEN };
    const own = same(v, was) ? charts[good[0]] : v.chart;
    const melody = v.chart.melody ?? charts[good[0]].melody, mouth = v.chart.mouth ?? charts[good[0]].mouth;
    return [tuned(tune({ ...v, parts }, own), melody, mouth), { cifra: own.cifra, part: partOf(song), parts: Object.keys(PARTS).filter(k => now.includes(k) || fresh.includes(k)), melody: melody?.length }];
  });
  return { ...diff, ...await saveLifts(id, lifts), missing: want.filter(k => !charts[k]) };
}
/** Troca o instrumento que se toca. As notas do outro ficam guardadas, com o recorde delas. */
export const usePart = (id, part) => write(id, (song, v) => {
  const was = partOf(song), { [part]: next, ...rest } = v.parts ?? {};
  if (part === was) return [v, {}];
  if (!next) throw fail('sumiu');
  if (v.chart.beats.length > 1) rest[was] = { chart: v.chart, gen: song.gen, hand: song.hand, rev: song.rev, prev: v.prev };
  return [{ audio: v.audio, chart: next.chart, ...next.prev && { prev: next.prev }, parts: rest, ...v.lifts && { lifts: v.lifts } }, { part, parts: partsOf(song), gen: next.gen, hand: !!next.hand, rev: next.rev ?? 0, back: !!next.prev, notes: counts(next.chart), cifra: next.chart.cifra }];
});
async function write(id, make) {                            // troca ficha e notas juntas; make devolve [guardado, o que muda na ficha]
  try {
    return await store('readwrite', async (s, f) => {
      const [song, v] = await Promise.all([done(s.get(id)), done(f.get(id))]);
      if (!song || !v) throw fail('sumiu');
      const [now, diff] = make(song, v);
      await done(f.put(now, id));
      await done(s.put({ ...song, ...diff }));
      return diff;
    });
  } catch (e) { throw WHY[e.code] ? e : fail('espaco'); }
}
/** Volta às notas de antes, como estavam. As de agora ficam no lugar delas: dá para mudar de ideia. */
export const undo = id => change(id, (song, v) => { if (!v.prev) throw fail('sumiu'); return { ...v.prev, prev: song.notes.some(n => n) ? current(song, v) : undefined }; });
/**
 * Notas mudadas pela pessoa (edit.js). A versão guardada para voltar é a última que não era dela.
 * rev e part: os da ficha quando as notas foram abertas. Com eles só as notas são trocadas, por cima do que houver de novo no resto, e se
 * outra janela já as tiver trocado, ou estiver em outro instrumento, nada muda e o erro é 'mudou'.
 * more: o que mais mudou (edits, em edit.js): acordes, letra e batidas, que valem para todos os instrumentos. Só com isso, as notas são as mesmas e os recordes ficam.
 */
export const saveNotes = (id, chart, rev, part, more = []) => change(id, (song, v) => {
  if (rev !== undefined && rev !== (song.rev ?? 0)) throw fail('mudou');
  const set = { ...Object.fromEntries(more.map(k => [k, chart[k]])), ...more.includes('chords') && { mended: mended(chart.chords ?? [], v.chart) } }, prev = song.hand ? v.prev : current(song, v);
  for (const p of Object.values(v.parts ?? {})) Object.assign(p.chart, set);
  return { chart: rev === undefined ? { ...chart, ...set } : { ...v.chart, notes: chart.notes, ...set }, gen: song.gen, hand: true, prev, same: equal(v.chart.notes, chart.notes) };
}, part);
/** As notas são de um gerador mais velho que o de agora, ou não há nenhuma. */
export const stale = song => !song.notes.some(n => n) || (song.gen ?? 0) < GEN;
/** Os acordes são do gerador antigo. */
export const untuned = song => song.notes.some(n => n) && (song.cifra ?? 0) < CIFRA;

/* ------------------------------------------------ nome e artista */

/** { title, artist, album, genre, year } do arquivo; sem etiquetas, "Artista - Música" no nome dele. */
export const names = async (file, name = file.name) => read(new Uint8Array(file.size > MAX_MB * 1e6 ? 0 : await file.arrayBuffer().catch(() => 0)), name);
/** A capa que veio no arquivo, como endereço data:, ou null. Não se guarda à parte: o som guardado é o arquivo inteiro. */
export async function picture(id) {
  const f = await open(id).catch(() => null), b = f && new Uint8Array(await f.audio.arrayBuffer().catch(() => 0)), at = b && cover(b);
  if (!at) return null;
  const r = new FileReader();
  r.readAsDataURL(new Blob([b.subarray(...at)], { type: b[at[0]] === 0x89 ? 'image/png' : 'image/jpeg' }));
  return new Promise(ok => { r.onload = () => ok(r.result); r.onerror = () => ok(null); });
}
/** Músicas de antes de haver gênero, ou que vieram de outra pessoa: lê do som guardado, uma por vez. Nome e artista já escritos ficam. Devolve quantas mudaram. */
export async function fill(songs) {
  let n = 0;
  for (const s of songs) if (s.genre === undefined) {
    const f = await open(s.id).catch(() => null);
    if (!f) continue;
    const { artist, album, genre, year } = await names(f.audio, String(s.src ?? '').replace(/^sala\|/, '').split('|')[0]);
    Object.assign(s, { album, genre, year, artist: s.artist || artist });
    await save(s).catch(() => {}); n++;
  }
  return n;
}

/* ------------------------------------------------ conversão */

async function listen(file) {                               // arquivo -> os dois canais a 44100 Hz, e mono a 22050 Hz
  let full;
  try { full = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await file.arrayBuffer()); } catch { throw fail('formato'); }
  if (full.duration < MIN_S) throw fail('curta');
  if (full.duration > MAX_S) throw fail('longa');
  const ctx = new OfflineAudioContext(1, Math.ceil(full.duration * RATE), RATE), src = ctx.createBufferSource();
  src.buffer = full;
  src.connect(ctx.destination);
  src.start();
  const pcm = (await ctx.startRendering()).getChannelData(0), side = c => full.getChannelData(Math.min(c, full.numberOfChannels - 1)).slice();
  return { pcm, left: side(0), right: side(1), ms: Math.round(full.duration * 1000) };
}
/**
 * Arquivo -> { charts: { instrumento: notas ou null }, lifts: { instrumento: { blob, lag } }, ms, gen }. Se o separador não puder rodar e old for verdade, vale o jeito antigo,
 * que ouve a banda inteira junta: as notas saem com o número do gerador velho, e o Estúdio oferece refazer. O mesmo jeito serve quando
 * nenhum dos instrumentos pedidos toca; aí não há o que refazer.
 */
async function hearFile(file, want, lead, step, signal, old = true, was = null) {
  const { pcm, left, right, ms } = await listen(file);
  let gen = GEN;
  try {
    const lifts = {}, give = async (k, stem) => { const got = await lifted(stem, pcm); if (got) lifts[k] = got; };
    const charts = await hearBand({ mix: pcm.slice(), left, right }, want, lead, step, signal, was, give);
    if (!old || want.some(k => charts[k])) return { charts, lifts, ms, gen: GEN };
  } catch (e) { if (!old || e.code !== 'rede') throw e.code ? e : fail('trabalhador'); console.warn(`separador: ${e.message}`); gen = 1; }
  return { charts: { [want[0]]: await hear(pcm, lead, step, signal) }, lifts: {}, ms, gen };
}

async function beatsOf(file, part, lead, step, signal) {     // só para as batidas e os acordes não é preciso separar a banda
  const { pcm, ms } = await listen(file);
  return { charts: { [part]: await hear(pcm, lead, step, signal) }, lifts: {}, ms, gen: GEN };
}
const hear = (pcm, lead, step, signal) => new Promise((ok, no) => {          // som -> chart
  if (signal?.aborted) return no(fail('cancelada'));
  const w = new Worker(new URL('./transcribe-worker.js', import.meta.url), { type: 'module' });
  signal?.addEventListener('abort', () => { w.terminate(); no(fail('cancelada')); });
  w.onmessage = ({ data }) => { if (data.v !== undefined) return step(data.v); w.terminate(); if (data.chart) ok(data.chart); else no(fail(data.error)); };
  w.onerror = () => { w.terminate(); no(fail('trabalhador')); };
  w.postMessage({ pcm, lead }, [pcm.buffer]);
});

/** Converte e guarda. meta: { title, artist, tab, order }. want: instrumentos; vale o primeiro que tocar. empty: só batidas e acordes, sem notas. Devolve a música do catálogo; erro traz .code. */
export async function convert(file, meta, lead, step, empty = false, signal, want = ['guitarra']) {
  if (file.size > MAX_MB * 1e6) throw fail('grande');
  const { charts, lifts, ms, gen } = empty ? await beatsOf(file, want[0], lead, step, signal) : await hearFile(file, want, lead, step, signal), have = want.filter(k => charts[k]), part = have[0], chart = empty ? blank(charts[part]) : charts[part];
  const id = `meu-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const song = { id, own: true, src: `${file.name}|${file.size}`, length_ms: ms + lead, gen, cifra: chart.cifra, part, parts: have, notes: counts(chart), melody: lines(chart), ...meta }, parts = Object.fromEntries(have.slice(1).map(k => [k, { chart: { ...charts[k], id }, gen }]));
  try {
    await store('readwrite', (s, f) => Promise.all([done(s.put(song)), done(f.put({ audio: file, chart: { ...chart, id }, parts }, id))]));
  } catch { throw fail('espaco'); }
  navigator.storage?.persist?.().catch(() => {});           // pede ao navegador para não apagar sozinho
  return { ...song, ...await saveLifts(id, lifts) };
}

/** Guarda uma música que veio de outra pessoa (block.js), já conferida, na aba Recebidas. Devolve a música do catálogo. */
export async function receive(card, audio, chart, order) {
  const id = `meu-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const song = { id, own: true, src: `sala|${card.file}`, length_ms: card.ms, gen: GEN, notes: counts(chart), title: card.title, artist: card.artist, tab: 'Recebidas', order };
  try { await store('readwrite', (s, f) => Promise.all([done(s.put(song)), done(f.put({ audio, chart: { ...chart, id } }, id))])); } catch { throw fail('espaco'); }
  navigator.storage?.persist?.().catch(() => {});
  return song;
}

/* ------------------------------------------------ cópia de segurança */

/** Tudo do estúdio num arquivo só, para guardar ou levar para outro navegador. As faixas separadas não vão: dá para refazê-las. */
export async function backup(songs) {
  const files = [{ name: 'musicas.json', blob: new Blob([JSON.stringify({ guitarrero: 1, songs })]) }];
  for (const s of songs) {
    const f = await open(s.id);
    if (f) files.push({ name: `${s.id}.json`, blob: new Blob([JSON.stringify(f.chart)]) }, { name: `${s.id}.som`, blob: f.audio });
    if (f?.parts && Object.keys(f.parts).length) files.push({ name: `${s.id}.partes.json`, blob: new Blob([JSON.stringify(f.parts)]) });
    if (f?.prev) files.push({ name: `${s.id}.antes.json`, blob: new Blob([JSON.stringify(f.prev)]) });
  }
  return zip(files);
}
const parsed = async blob => { try { return JSON.parse(await blob.text()); } catch { return null; } };
const whole = x => (Number.isInteger(x) && x > 0 ? x : undefined);
/** Põe de volta as músicas que ainda não estão em now. Devolve as novas. */
export async function restore(file, now) {
  let all, list;
  try { all = await unzip(file); list = JSON.parse(await all['musicas.json'].text()); } catch { throw fail('copia'); }
  if (list.guitarrero !== 1 || !Array.isArray(list.songs)) throw fail('copia');
  const out = [];
  let order = now.length ? now[now.length - 1].order + 1 : 0;
  for (const s of list.songs) {
    const audio = all[`${s.id}.som`], notes = all[`${s.id}.json`];
    if (!/^meu-\w+$/.test(s.id) || !audio || !notes || now.some(x => x.id === s.id || x.src === s.src)) continue;
    const got = await parsed(notes), good = check(got), old = await parsed(all[`${s.id}.antes.json`] ?? new Blob()), prev = check(old?.chart) ? { chart: old.chart, gen: whole(old.gen), hand: !!old.hand } : undefined;
    const chart = good ? got : { v: 1, id: s.id, beats: [], bars: [], solos: [], notes: [[], [], [], []] };          // notas estragadas: a música volta sem elas, e dá para refazer
    const parts = {}, own = PARTS[s.part] ? s.part : 'guitarra';
    for (const [k, p] of Object.entries(await parsed(all[`${s.id}.partes.json`] ?? new Blob()) ?? {})) if (PARTS[k] && k !== own && check(p?.chart)) parts[k] = { chart: p.chart, gen: whole(p.gen), rev: whole(p.rev), hand: !!p.hand, ...check(p.prev?.chart) && { prev: { chart: p.prev.chart, gen: whole(p.prev.gen), hand: !!p.prev.hand } } };
    const text = (v, n) => String(v ?? '').slice(0, n);
    const song = { id: s.id, own: true, src: text(s.src, 300), length_ms: Number(s.length_ms) || 0, gen: whole(s.gen), rev: whole(s.rev), hand: !!s.hand, back: !!prev, part: own, parts: Object.keys(PARTS).filter(k => parts[k] || k === own && good), notes: counts(chart), melody: lines(chart), title: text(s.title, 60) || 'Sem nome', artist: text(s.artist, 60), ...whole(chart.cifra) && { cifra: chart.cifra }, ...typeof s.genre === 'string' && { album: text(s.album, 60), genre: text(s.genre, 30), year: text(s.year, 4) }, tab: text(s.tab, 30) || 'Minhas músicas', order: order++ };
    const sound = new Blob([await audio.arrayBuffer()]);     // solta do arquivo da cópia, que a pessoa pode apagar
    try { await store('readwrite', (a, f) => Promise.all([done(a.put(song)), done(f.put({ audio: sound, chart, ...prev && { prev }, parts }, s.id))])); } catch { throw fail('espaco'); }
    out.push(song);
  }
  return out;
}
