// Monta, com o mesmo código da web, um disco de PS1 com músicas do projeto e compara com o disco do computador.
//   node tests/disc_test.mjs jogo.exe pasta_do_disco_do_computador disco_do_computador.bin saida(.bin e .cue)
import assert from 'node:assert';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as disc from '../web/js/disc.js';

const root = fileURLToPath(new URL('..', import.meta.url)), [exe, work, pc, out] = process.argv.slice(2);
const read = f => { const b = fs.readFileSync(root + f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const pak = { ...disc.unpack(read('web/assets/ps1.pak')), 'TEX.PAK': new Uint8Array(read('web/assets/TEX.PAK')) };
assert.strictEqual(String.fromCharCode(...pak['GUITAR.EXE'].slice(0, 8)), 'PS-X EXE');
if (exe) pak['GUITAR.EXE'] = new Uint8Array(fs.readFileSync(exe));
const cat = JSON.parse(fs.readFileSync(root + 'tests/songs/catalog.json')), tracks = [];
const songs = cat.songs.map((s, i) => {
  const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', `${root}tests/songs/${s.audio}`, '-f', 'f32le', '-ac', '2', '-ar', '44100', '-'], { maxBuffer: 1 << 30 });
  const all = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length)), n = all.length / 2, L = new Float32Array(n), R = new Float32Array(n);
  for (let k = 0; k < n; k++) { L[k] = all[2 * k]; R[k] = all[2 * k + 1]; }
  if (!i) {                                                  // volume medido igual ao do ffmpeg
    const said = execFileSync('sh', ['-c', `ffmpeg -hide_banner -i "$1" -af ebur128 -f null - 2>&1`, 'sh', `${root}tests/songs/${s.audio}`]).toString(), want = +said.split('Summary:')[1].match(/I:\s+(-?[\d.]+)/)[1], got = disc.loudness(L, R).lufs;
    assert(Math.abs(want - got) < 0.5, `volume: ${got} e o ffmpeg diz ${want}`);
  }
  tracks.push(disc.cdTrack(L, R, disc.LEAD - cat.lead_ms));
  const chart = JSON.parse(fs.readFileSync(`${root}tests/songs/${s.chart}`));
  return { title: s.title, artist: s.artist, tab: i < 3 ? 'Forró do Quintal' : 'Minhas músicas', chart, verses: chart.lyrics ?? [], lead: cat.lead_ms, track: tracks[i].length / disc.SECTOR };
});
const data = disc.gameFiles(pak, songs, 'Meu Disco'), bin = Buffer.concat([data, ...tracks.flatMap(t => [disc.gapBytes(), t])]);
fs.writeFileSync(`${out}.bin`, bin);
fs.writeFileSync(`${out}.cue`, disc.cueSheet(out.split('/').pop(), data.length / disc.SECTOR, songs.map(s => s.track)));

// Os setores refeitos com os bytes de um disco do mkpsxiso saem iguais, com a correção de erros
const his = fs.readFileSync(pc);
let count = 0;
for (; his.readUIntBE(count * disc.SECTOR + 1, 6) === 0xffffffffffff; count++) {
  const s = his.subarray(count * disc.SECTOR, (count + 1) * disc.SECTOR), one = new Uint8Array((count + 1) * disc.SECTOR);
  disc.sector(one, count, s.subarray(24, 2072), s[18]);
  assert(Buffer.compare(one.subarray(count * disc.SECTOR), s) === 0, `setor ${count} diferente do mkpsxiso`);
}
assert(count > 400, `só ${count} setores de dados`);
const ref = fs.readdirSync(work).filter(f => f.endsWith('.CHT') || f.endsWith('.cht'));
assert(ref.length >= cat.songs.length, `notas do disco do computador em ${work}: ${ref}`);
const same = JSON.parse(fs.readFileSync(root + 'tests/songs/catalog.json')).songs.map((s, i) => {
  const mine = Buffer.from(disc.chartFile(songs[i].chart, 0, disc.LEAD - cat.lead_ms)), SETS = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11], sizes = SETS.map(k => mine.readUInt32LE(16 + k * 8));      // guitarra; batidas e solos no meio; baixo
  assert(mine[108] && sizes[5] && mine.readUInt32LE(12 + 7 * 8) !== mine.readUInt32LE(12), `${s.title}: sem a parte do baixo`);
  const plain = { ...songs[i].chart }; delete plain.parts;
  const alone = Buffer.from(disc.chartFile(plain, 0, disc.LEAD - cat.lead_ms));
  assert(!alone[108] && alone.readUInt32LE(12 + 7 * 8) === alone.readUInt32LE(12) && alone.length === mine.length - 8 * sizes.slice(5).reduce((a, n) => a + n), `${s.title}: sem baixo, a segunda pessoa toca a guitarra`);
  return ref.some(f => {
    const his = fs.readFileSync(`${work}/${f}`);
    if (!his[108] || sizes.some((n, k) => his.readUInt32LE(16 + SETS[k] * 8) !== n)) return false;
    for (let k = 0; k < 10; k++) for (let n = 0; n < sizes[k]; n++) {
      const a = mine.readUInt32LE(12 + SETS[k] * 8) + n * 8, b = his.readUInt32LE(12 + SETS[k] * 8) + n * 8;
      if (Math.abs(mine.readUInt32LE(a) - his.readUInt32LE(b)) > 1 || Math.abs(mine.readUInt16LE(a + 4) - his.readUInt16LE(b + 4)) > 1 || mine.readUInt16LE(a + 6) !== his.readUInt16LE(b + 6)) return false;
    }
    return true;
  }) ? '' : s.title;
}).filter(Boolean);
assert.deepStrictEqual(same, [], 'notas diferentes das do disco do computador');
console.log(`DISCO DA WEB: ${songs.length} músicas, ${data.length / disc.SECTOR} setores de dados, ${(bin.length / 1e6).toFixed(1)} MB, ${count} setores e notas iguais aos do computador`);
