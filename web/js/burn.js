// "Baixar para PS1": escuta as músicas escolhidas, uma por vez, e entrega o disco num .zip com .bin e .cue. Nada é enviado.
import * as disc from './disc.js';

const WHY = {
  espaco: 'Faltou espaço neste aparelho. Escolha menos músicas ou libere espaço.', notas: 'Uma das músicas tem notas demais para o PS1.',
  sumiu: 'O navegador apagou uma das músicas. Ponha o arquivo de novo.', rede: 'Não consegui baixar o que falta. Confira a internet e tente de novo.',
};
export const why = code => WHY[code] ?? 'O disco não ficou pronto. Tente de novo.';
const fail = code => Object.assign(new Error(code), { code });
const RATE = 44100;

// As faixas prontas vão para o disco do aparelho; sem isso (navegação privada, navegador antigo), ficam na memória
const drawer = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('disco-ps1', { create: true });
export async function clean() { try { await (await navigator.storage.getDirectory()).removeEntry('disco-ps1', { recursive: true }); } catch { /* não havia */ } }
/** Quantos bytes ocupam as faixas que ficaram de um disco. */
export async function left() {
  let n = 0;
  try { for await (const f of (await (await navigator.storage.getDirectory()).getDirectoryHandle('disco-ps1')).values()) n += (await f.getFile()).size; } catch { /* não há */ }
  return n;
}
async function keep(name, bytes) {
  let w;
  try { w = await (await (await drawer()).getFileHandle(name, { create: true })).createWritable(); } catch { return new Blob([bytes]); }
  try { await w.write(bytes); await w.close(); } catch { throw fail('espaco'); }
  return (await (await drawer()).getFileHandle(name)).getFile();
}

async function get(url) {
  let r;
  try { r = await fetch(url); } catch { throw fail('rede'); }
  if (!r.ok) throw fail('rede');
  return r.arrayBuffer();
}

async function press(audio, lead) {                         // arquivo de som -> faixa de CD
  const ctx = new OfflineAudioContext(2, 1, RATE), b = await ctx.decodeAudioData(audio), L = b.getChannelData(0).slice(), R = b.numberOfChannels > 1 ? b.getChannelData(1).slice() : L.slice();
  if (b.numberOfChannels > 2) { const mid = b.getChannelData(2); for (let i = 0; i < L.length; i++) { L[i] += mid[i] * 0.7; R[i] += mid[i] * 0.7; } }     // centro do 5.1
  return new Promise((ok, no) => {
    const w = new Worker(new URL('./disc-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = e => { w.terminate(); ok(e.data); };
    w.onerror = () => { w.terminate(); no(fail('trabalhador')); };
    w.postMessage({ L, R, lead }, [L.buffer, R.buffer]);
  });
}

/** Tamanho estimado: { ms, bytes }. length_ms já conta o silêncio lead das notas. */
export function measure(songs, lead) {
  const ms = songs.reduce((n, s) => n + s.length_ms - lead + disc.LEAD + disc.TAIL + 2000, 0);
  return { ms, bytes: Math.round(ms * 0.075 * disc.SECTOR) + 2e6 };
}

export const plain = (s, n) => s.normalize('NFKD').replace(/[^\w ]/g, '').trim().replace(/ +/g, '_').slice(0, n) || 'Meu_Disco';

/**
 * songs: do catálogo, na ordem do disco. open(song): { audio: ArrayBuffer, chart, verses, silent (ms de silêncio que o som já traz) }.
 * Devolve { blob, name }. Guarda uma música por vez na memória.
 */
export async function burn(songs, title, lead, open, step) {
  await clean();
  const [pak, tex] = await Promise.all([get('assets/ps1.pak'), get('assets/TEX.PAK')]), parts = { ...disc.unpack(pak), 'TEX.PAK': new Uint8Array(tex) }, tracks = [], list = [];
  for (const [i, s] of songs.entries()) {
    step(`Gravando ${s.title} (${i + 1} de ${songs.length})`, i / songs.length * 0.9);
    const { audio, chart, verses, silent } = await open(s), pcm = await press(audio, disc.LEAD - silent);
    list.push({ title: s.title, artist: s.artist, tab: s.tab, chart, verses, lead, track: pcm.length / disc.SECTOR });
    tracks.push(await keep(`faixa${i}`, pcm));
  }
  step('Fechando o disco', 0.9);
  const data = disc.gameFiles(parts, list, title), gap = disc.gapBytes(), name = plain(title, 40);
  const files = [{ name: `${name}.bin`, blob: new Blob([data, ...tracks.flatMap(t => [gap, t])]) },
    { name: `${name}.cue`, blob: new Blob([disc.cueSheet(name, data.length / disc.SECTOR, list.map(s => s.track))]) }];
  return { name: `${name}.zip`, blob: await disc.zip(files, v => step('Fechando o disco', 0.9 + v * 0.1)) };
}
