// Monta com o código da web o disco que o aplicativo vai montar em DiscCheck.java (tests/android_test.sh), e deixa pronto o Estúdio com as mesmas músicas.
//   node tests/disc_android.mjs pasta
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as disc from '../web/js/disc.js';
import { plain } from '../web/js/burn.js';
import { cut, parseLrc } from '../web/js/lyrics.js';

const out = process.argv[2], studio = `${out}/estudio`, LEAD = 2000, json = f => JSON.parse(fs.readFileSync(f));
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(`${studio}/charts`, { recursive: true });
const pcm = (f, how) => execFileSync('ffmpeg', ['-v', 'error', '-ss', '2', '-i', `tests/songs/songs/${f}.mp3`, '-t', '7.3', '-af', how, '-f', 's16le', '-ac', '2', '-ar', '44100', '-fflags', '+bitexact', '-'], { maxBuffer: 1 << 24 });
const lrc = '[offset:-120]\n[00:01.50]Verso curto\n[00:03.20]Ó meu “sertão”, onde a sanfona geme — e a zabumba responde até o dia raiar…\n[00:08]Fim';
// uma alta demais, uma quase muda, uma com a letra guardada, e uma sem nota no Fácil, que não entra
const songs = [
  { id: 'meu-disco1', title: 'Coração d’Água — ao vivo…', artist: 'João & Łukasz, Æther', tab: 'Minhas músicas', from: 'coco-do-lobisomem', how: 'volume=12dB' },
  { id: 'meu-disco2', title: 'Uma canção de nome comprido demais para o menu do PS1 日本', artist: 'Zé', tab: 'Festa de São João 🎉', from: 'frevo-do-saci', how: 'volume=-38dB', lrc },
  { id: 'meu-disco3', title: 'Xote', artist: '', tab: 'Minhas músicas', from: 'xote-da-lua-cheia', how: 'anull', lyrics: [] },
  { id: 'meu-disco4', title: 'Sem Fácil', artist: 'Zé', tab: 'Minhas músicas', from: 'coco-do-lobisomem', how: 'anull', bare: true },
].map(s => {
  const chart = json(`tests/songs/charts/${s.from}.json`), sound = pcm(s.from, s.how);
  if (s.lyrics) chart.lyrics = s.lyrics;
  if (s.lrc) delete chart.lyrics;
  if (s.bare) chart.notes[0] = [];
  fs.writeFileSync(`${studio}/charts/${s.id}.json`, JSON.stringify(chart)); fs.writeFileSync(`${studio}/${s.id}.som`, sound);
  return { ...s, chart, sound, length: Math.round(sound.length / 176.4) + LEAD, verses: s.lrc ? cut(parseLrc(s.lrc, LEAD)) : cut(chart.lyrics) };
});
fs.writeFileSync(`${out}/letra-meu-disco2.lrc`, lrc);
fs.writeFileSync(`${studio}/catalog.json`, JSON.stringify({ v: 1, lead_ms: LEAD, silence_ms: LEAD, categories: [], songs: songs.map(s => ({ id: s.id, title: s.title, artist: s.artist, category: s.tab, src: s.id, length_ms: s.length,
  notes: s.chart.notes.map(d => d.length), chart: `charts/${s.id}.json`, audio: `${s.id}.som`, gen: 1 })) }));

// a última é do jogo: o som dela já traz o silêncio; aqui, sem som nenhum
const cat = json('tests/songs/catalog.json'), house = cat.songs[0], chart = json('tests/songs/' + house.chart);
const all = [...songs.filter(s => !s.bare), { title: house.title, artist: house.artist, tab: cat.categories[0].name, chart, verses: cut(chart.lyrics), sound: Buffer.alloc(0), silent: cat.lead_ms }], title = 'Forró da Vó: São João', tracks = [];
const read = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const list = all.map(s => {
  const n = s.sound.length / 4, L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = s.sound.readInt16LE(i * 4) / 32768; R[i] = s.sound.readInt16LE(i * 4 + 2) / 32768; }
  const t = disc.cdTrack(L, R, disc.LEAD - (s.silent ?? 0));
  tracks.push(disc.gapBytes(), t);
  return { title: s.title, artist: s.artist, tab: s.tab, chart: s.chart, verses: s.verses, lead: LEAD, track: t.length / disc.SECTOR };
});
const data = disc.gameFiles({ ...disc.unpack(read('web/assets/ps1.pak')), 'TEX.PAK': new Uint8Array(read('web/assets/TEX.PAK')) }, list, title), name = plain(title, 40);
const zip = await disc.zip([{ name: `${name}.bin`, blob: new Blob([data, ...tracks]) }, { name: `${name}.cue`, blob: new Blob([disc.cueSheet(name, data.length / disc.SECTOR, list.map(s => s.track))]) }]);
fs.writeFileSync(`${out}/${name}.zip`, Buffer.from(await zip.arrayBuffer()));
