// Disco de PS1 feito no aparelho: junta o molde do jogo (assets/ps1.pak) com as músicas escolhidas. O programa não muda: ele lê do
// disco a lista (SONGS.BIN), as notas (.CHT), a letra (.LYR) e o som (faixas de CD). Os formatos são os de tools/build_disc.py e tools/chart.py.
import { cut } from './lyrics.js';

export const LEAD = 3000, TAIL = 1000, SECTOR = 2352, MAX_SONGS = 98, CDR_MS = 74 * 60000, MAX_MS = 98 * 60000;     // LEAD: LEADIN_MS em tools/common.py
const MAX_CHART = 384 * 1024, MAX_VERSES = 146, GAP = 150, DUMMY = 300;
const fail = code => Object.assign(new Error(code), { code });

/* ------------------------------------------------ setores (Mode 2 Form 1) */

const EDC = new Uint32Array(256), F = new Uint8Array(256), B = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  let e = i;
  for (let k = 0; k < 8; k++) e = e >>> 1 ^ (e & 1 ? 0xd8018001 : 0);
  EDC[i] = e >>> 0;
  const j = i << 1 ^ (i & 0x80 ? 0x11d : 0);
  F[i] = j; B[i ^ j] = i;
}
function ecc(s, major, minor, mult, inc, to) {
  const size = major * minor;
  for (let m = 0; m < major; m++) {
    let i = (m >> 1) * mult + (m & 1), a = 0, b = 0;
    for (let n = 0; n < minor; n++) {
      const v = i < 4 ? 0 : s[12 + i];                      // no Mode 2 o endereço do setor não entra na conta
      if ((i += inc) >= size) i -= size;
      a = F[a ^ v]; b ^= v;
    }
    a = B[F[a] ^ b];
    s[to + m] = a; s[to + m + major] = a ^ b;
  }
}
const bcd = n => (n / 10 | 0) << 4 | n % 10;
const msf = lba => [(lba + 150) / 4500 | 0, ((lba + 150) / 75 | 0) % 60, (lba + 150) % 75];
/** Escreve em img o setor lba, com até 2048 bytes de data. sub: 8 dados, 9 fim de registro, 0x89 fim do arquivo, 0 enchimento, 0x20 Form 2 (sem correção). */
export function sector(img, lba, data, sub) {
  const s = img.subarray(lba * SECTOR, (lba + 1) * SECTOR);
  s.fill(255, 1, 11);
  msf(lba).forEach((v, i) => { s[12 + i] = bcd(v); });
  s[15] = 2; s[18] = s[22] = sub;
  if (data) s.set(data, 24);
  const end = sub & 0x20 ? 2348 : 2072;
  let e = 0;
  for (let i = 16; i < end; i++) e = e >>> 8 ^ EDC[(e ^ s[i]) & 255];
  new DataView(s.buffer, s.byteOffset).setUint32(end, e >>> 0, true);
  if (sub & 0x20) return;
  ecc(s, 86, 24, 2, 86, 2076);
  ecc(s, 52, 43, 86, 88, 2248);
}

/* ------------------------------------------------ sistema de arquivos (ISO 9660) */

const ascii = (s, n, pad = 32) => { const o = new Uint8Array(n).fill(pad); for (let i = 0; i < s.length && i < n; i++) o[i] = s.charCodeAt(i); return o; };
const both = (d, at, v) => { d.setUint32(at, v, true); d.setUint32(at + 4, v); };
const sectors = n => Math.ceil(n / 2048);

function record(name, lba, size, dir) {
  const id = name.length > 1 ? ascii(name, name.length) : Uint8Array.of(name.charCodeAt(0)), at = 33 + id.length + (id.length & 1 ? 0 : 1), o = new Uint8Array(at + 14), d = new DataView(o.buffer);
  o[0] = o.length;
  both(d, 2, lba); both(d, 10, size);
  o.set([126, 1, 1, 0, 0, 0, 0, dir ? 2 : 0], 18);
  o[28] = 1; o[31] = 1; o[32] = id.length;
  o.set(id, 33);
  o.set([0, 0, 0, 0, dir ? 0x8d : 0x0d, 0x55, 0x58, 0x41], at);                      // atributos XA, que o PS1 espera
  return o;
}
function directory(rows) {                                   // um registro não atravessa dois setores
  const spots = [];
  let at = 0;
  for (const r of rows) { if (at % 2048 + r.length > 2048) at = sectors(at) * 2048; spots.push(at); at += r.length; }
  const o = new Uint8Array(sectors(at) * 2048);
  rows.forEach((r, i) => o.set(r, spots[i]));
  return o;
}

/**
 * Trilha de dados. files: { name, data } na raiz e, em CHARTS, os de charts. tail(n): tamanho do disco em setores, dado o da trilha.
 * Devolve os setores prontos, sem o intervalo antes do som.
 */
export function dataTrack(files, charts, total) {
  const up = l => [...l].sort((a, b) => a.name < b.name ? -1 : 1), root = up(files), inside = up(charts);
  const table = (dirAt, big) => {
    const o = new Uint8Array(2048), d = new DataView(o.buffer);
    o[0] = 1; d.setUint32(2, 22, !big); d.setUint16(6, 1, !big);
    o[10] = 6; d.setUint32(12, dirAt, !big); d.setUint16(16, 1, !big);
    o.set(ascii('CHARTS', 6), 18);
    return o;
  };
  const chartRows = at => [record('\0', at.dir, at.dirSize, true), record('\x01', 22, 2048, true), ...inside.map(f => record(f.name + ';1', f.lba, f.data.length))];
  const dirSize = directory(chartRows({ dir: 0, dirSize: 0 })).length, dir = 23;
  let lba = dir + dirSize / 2048;
  for (const f of [...files, ...charts]) { f.lba = lba; lba += Math.max(1, sectors(f.data.length)); }
  const size = lba + DUMMY, img = new Uint8Array(size * SECTOR);
  const rootRows = [record('\0', 22, 2048, true), record('\x01', 22, 2048, true), ...up([...root, { name: 'CHARTS' }]).map(f => f.data ? record(f.name + ';1', f.lba, f.data.length) : record('CHARTS', dir, dirSize, true))];

  const pvd = new Uint8Array(2048), d = new DataView(pvd.buffer), sets = [128, 1], both16 = (at, v) => { d.setUint16(at, v, true); d.setUint16(at + 2, v); };
  pvd[0] = 1; pvd.set(ascii('CD001', 5), 1); pvd[6] = 1;
  pvd.set(ascii('PLAYSTATION', 32), 8); pvd.set(ascii('GUITARRERO', 32), 40);
  both(d, 80, total(size));
  both16(120, 1); both16(124, 1); both16(sets[0], 2048);
  both(d, 132, 24);
  d.setUint32(140, 18, true); d.setUint32(144, 19, true); d.setUint32(148, 20); d.setUint32(152, 21);
  pvd.set(record('\0', 22, 2048, true).subarray(0, 34), 156); pvd[156] = 34;
  for (const [at, n, s] of [[190, 128, 'GUITARRERO'], [318, 128, 'QUINTAL'], [446, 128, 'GUITARRERO WEB'], [574, 128, 'PLAYSTATION'], [702, 111, '']]) pvd.set(ascii(s, n), at);
  for (let i = 0; i < 4; i++) { pvd.set(ascii('0'.repeat(16), 16), 813 + i * 17); }
  pvd[881] = 1;
  pvd.set(ascii('CD-XA001', 8), 1024);

  for (let i = 0; i < 16; i++) sector(img, i, null, 0x20);
  sector(img, 16, pvd, 9);
  const end = new Uint8Array(2048); end[0] = 255; end.set(ascii('CD001', 5), 1); end[6] = 1;
  sector(img, 17, end, 0x89);
  for (let i = 0; i < 4; i++) sector(img, 18 + i, table(dir, i > 1), 0x89);
  const put = (at, data) => { const n = Math.max(1, sectors(data.length)); for (let i = 0; i < n; i++) sector(img, at + i, data.subarray(i * 2048, (i + 1) * 2048), i === n - 1 ? 0x89 : 8); };
  put(22, directory(rootRows));
  put(dir, directory(chartRows({ dir, dirSize })));
  for (const f of [...files, ...charts]) put(f.lba, f.data);
  for (let i = lba; i < size; i++) sector(img, i, null, 0);
  return img;
}

/* ------------------------------------------------ arquivos do jogo */

const EXTRA = { '‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '...', ß: 'ss', Æ: 'AE', æ: 'ae', Ø: 'O', ø: 'o', ł: 'l', Ł: 'L' };
const plain = s => s.replace(/[‘’“”–—…ßÆæØøłŁ]/g, c => EXTRA[c]).normalize('NFKD').replace(/[^\x20-\x7e\s]/g, '').split(/\s+/).filter(Boolean).join(' ');
export function latin(s, n) {                                // texto do menu: Latin-1, com zero no fim
  const o = new Uint8Array(n);
  [...s.normalize('NFC').replace(/[‘’“”–—…łŁ]/g, c => EXTRA[c])].slice(0, n - 1).forEach((c, i) => { const v = c.codePointAt(0); o[i] = v < 256 && (v > 31 && v < 127 || v > 159) ? v : 63; });
  return o;
}

/** O que cada pessoa toca no disco: [notas da primeira, as do baixo para a segunda ou null]. Sem as quatro dificuldades, o baixo não entra. */
function sides(ch) {
  const low = ch.parts?.baixo?.notes;
  return [ch.parts?.guitarra?.notes ?? ch.notes, low?.every(d => d.length) ? low : null];
}
const six = notes => [...notes.map(d => d.map(n => [n[0], n[1], n[5], n[2]])), notes[3].map(n => [n[0], n[1], n[6], n[2]])];       // as quatro dificuldades, e o Expert com seis cordas
/** Notas da web -> .CHT. shift: quanto o silêncio da largada do PS1 é maior que o das notas. */
export function chartFile(ch, length, shift) {
  const [lead, bass] = sides(ch), sets = six(lead), weigh = l => l.reduce((n, s) => n + s.length * 8, 0), rest = 112 + weigh(sets) + ch.beats.length * 4 + ch.solos.length * 8;
  let low = bass ? six(bass) : [];
  if (rest + weigh(low) > MAX_CHART) low = [];              // a primeira pessoa vem antes
  const size = rest + weigh(low);
  if (size > MAX_CHART) throw fail('notas');
  const o = new Uint8Array(size), d = new DataView(o.buffer), bars = new Set(ch.bars), t = x => Math.max(0, x + shift);
  o.set(ascii('PSXC', 4)); d.setUint16(4, 3, true); d.setUint32(8, length, true);
  let at = 112, slot = 12;
  const head = (n, where = at) => { d.setUint32(slot, where, true); d.setUint32(slot + 4, n, true); slot += 8; }, starts = [];
  const put = s => {
    starts.push(at); head(s.length);
    for (const [ms, sus, mask, fl] of s) { d.setUint32(at, t(ms), true); d.setUint16(at + 4, Math.min(65535, sus), true); o[at + 6] = mask; o[at + 7] = fl; at += 8; }
  };
  sets.forEach(put);
  head(ch.beats.length);
  ch.beats.forEach((b, i) => { d.setUint32(at, (t(b) | (bars.has(i) ? 0x80000000 : 0)) >>> 0, true); at += 4; });
  head(ch.solos.length);
  for (const [a, b] of ch.solos) { d.setUint32(at, t(a), true); d.setUint32(at + 4, t(b), true); at += 8; }
  if (low.length) { low.forEach(put); d.setUint32(108, 1, true); }
  else sets.forEach((s, i) => head(s.length, starts[i]));    // sem baixo próprio: a segunda pessoa toca a guitarra
  return o;
}

export function lyricFile(lines, shift) {
  const rows = cut(lines.map(([a, b, s]) => [a + shift, b + shift, plain(s)])).slice(0, MAX_VERSES), o = new Uint8Array(2 + rows.length * 56), d = new DataView(o.buffer);
  d.setUint16(0, rows.length, true);
  rows.forEach(([a, b, s], i) => { d.setUint32(2 + i * 56, a, true); d.setUint32(6 + i * 56, b, true); o.set(ascii(s, 48, 0), 10 + i * 56); });
  return o;
}

/** songs: { title, artist, tab, length, counts[5], bass: tem baixo próprio } na ordem do disco. As seis primeiras abas viram abas do menu. */
export function listFile(songs, title) {
  const tabs = [...new Set(songs.map(s => s.tab).filter(Boolean))].slice(0, 6), o = new Uint8Array(240 + songs.length * 96), d = new DataView(o.buffer);
  o.set(ascii('GSNG', 4)); d.setUint32(4, songs.length, true); o[8] = tabs.length;
  o.set(latin(title, 32), 16);
  tabs.forEach((n, i) => o.set(latin(n, 32), 48 + i * 32));
  songs.forEach((s, i) => {
    const at = 240 + i * 96;
    o.set(latin(s.title, 40), at); o.set(latin(s.artist, 32), at + 40);
    o[at + 72] = i + 2; o[at + 73] = s.counts.reduce((m, n, k) => m | (n ? 1 << k : 0), 0);
    d.setUint16(at + 74, s.bass ? 1 : 0, true);
    d.setUint32(at + 76, s.length, true);
    s.counts.forEach((n, k) => d.setUint16(at + 80 + k * 2, n, true));
    const k = tabs.indexOf(s.tab);
    o[at + 90] = k < 0 ? 255 : k;
  });
  return o;
}

/** O que o molde traz: { 'GUITAR.EXE': bytes, ... }. Formato: u32 quantos; cada um com nome[16] e u32 tamanho; depois os bytes. */
export function unpack(buf) {
  const d = new DataView(buf), n = d.getUint32(0, true), out = {};
  let at = 4 + n * 20;
  for (let i = 0; i < n; i++) {
    const name = String.fromCharCode(...new Uint8Array(buf, 4 + i * 20, 16)).replace(/\0+$/, ''), size = d.getUint32(20 + i * 20, true);
    out[name] = new Uint8Array(buf, at, size);
    at += size;
  }
  return out;
}

/* ------------------------------------------------ som */

/** Volume percebido (ITU-R BS.1770, com as pausas de fora) e pico. */
export function loudness(L, R) {
  const hop = 17640, sums = [];                              // 0,4 s
  let peak = 0;
  const run = x => {
    // Filtro K a 44,1 kHz: agudos realçados, graves fora
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0, sum = 0;
    for (let i = 0, k = 0; i < x.length; i++) {
      const v = x[i], p = v < 0 ? -v : v;
      if (p > peak) peak = p;
      const w = v + 1.6636551132560204 * a1 - 0.7125954280732254 * a2, y = 1.5308412300503478 * w - 2.6509799951547297 * a1 + 1.1690790799215869 * a2;
      a2 = a1; a1 = w;
      const u = y + 1.9891696736297957 * b1 - 0.9891990357870394 * b2, z = u - 2 * b1 + b2;
      b2 = b1; b1 = u;
      sum += z * z;
      if ((i + 1) % hop === 0) { sums[k] = (sums[k] ?? 0) + sum / hop; k++; sum = 0; }
    }
  };
  run(L); run(R);
  const mean = l => l.reduce((a, b) => a + b, 0) / l.length, db = v => -0.691 + 10 * Math.log10(v);
  let keep = sums.filter(v => db(v) > -70);
  if (keep.length) { const gate = db(mean(keep)) - 10; keep = keep.filter(v => db(v) > gate); }
  return { lufs: keep.length ? db(mean(keep)) : -70, peak };
}

/** Canais a 44,1 kHz -> faixa de CD em setores inteiros, com silêncio de lead ms antes e TAIL depois, no volume do disco (-15 LUFS). */
export function cdTrack(L, R, lead) {
  const { lufs, peak } = loudness(L, R), gain = Math.min(10 ** ((-15 - lufs) / 20), 8, 1.6 / Math.max(peak, 1e-6)), pre = Math.round(lead * 44.1);
  const out = new Uint8Array(Math.ceil((pre + L.length + TAIL * 44.1) * 4 / SECTOR) * SECTOR), pcm = new Int16Array(out.buffer);
  const knee = v => { const a = v < 0 ? -v : v; return a <= 0.7 ? v : (v < 0 ? -1 : 1) * (0.7 + 0.14 * Math.tanh((a - 0.7) / 0.14)); };      // teto em -1,5 dB, sem estalo
  for (let i = 0, k = pre * 2; i < L.length; i++) { pcm[k++] = Math.round(knee(L[i] * gain) * 32767); pcm[k++] = Math.round(knee(R[i] * gain) * 32767); }
  return out;
}

/* ------------------------------------------------ disco pronto */

const two = n => String(n).padStart(2, '0'), clock = s => `${two(s / 4500 | 0)}:${two((s / 75 | 0) % 60)}:${two(s % 75)}`;
export function cueSheet(name, data, tracks) {
  const rows = [`FILE "${name}.bin" BINARY`, '  TRACK 01 MODE2/2352', '    INDEX 01 00:00:00'];
  let at = data;
  tracks.forEach((n, i) => { rows.push(`  TRACK ${two(i + 2)} AUDIO`, `    INDEX 00 ${clock(at)}`, `    INDEX 01 ${clock(at + GAP)}`); at += GAP + n; });
  return rows.join('\n') + '\n';
}
export const discSectors = (data, tracks) => tracks.reduce((n, t) => n + GAP + t, data);
export const gapBytes = () => new Uint8Array(GAP * SECTOR);

/** songs: { title, artist, tab, chart, verses, lead (silêncio que as notas já contam), track (setores da faixa) }. */
export function gameFiles(pak, songs, title) {
  const charts = [], list = songs.map((s, i) => {
    const audio = Math.floor(s.track * SECTOR / 4 * 1000 / 44100), [lead, low] = sides(s.chart), last = Math.max(...[...lead, ...low ?? []].flatMap(d => d.slice(-1).map(n => n[0] + n[1]))), shift = LEAD - s.lead;
    const length = Math.min(audio, Math.max(last + shift + 2500, audio - 1500));
    const notes = chartFile(s.chart, length, shift);
    charts.push({ name: `SONG${two(i)}.CHT`, data: notes }, { name: `SONG${two(i)}.LYR`, data: lyricFile(s.verses, shift) });
    return { ...s, length, bass: !!notes[108], counts: [...lead.map(d => d.length), lead[3].length] };
  });
  const boot = 'BOOT=cdrom:\\GUITAR.EXE;1\r\nTCB=4\r\nEVENT=10\r\nSTACK=801FFFF0\r\n';
  const files = [{ name: 'SYSTEM.CNF', data: ascii(boot, boot.length) }, { name: 'GUITAR.EXE', data: pak['GUITAR.EXE'] }, { name: 'SONGS.BIN', data: listFile(list, title) }, { name: 'TEX.PAK', data: pak['TEX.PAK'] }, { name: 'SFX.PAK', data: pak['SFX.PAK'] }];
  return dataTrack(files, charts, n => discSectors(n, songs.map(s => s.track)));
}

/* ------------------------------------------------ zip sem compressão, para baixar .bin e .cue juntos */

const CRC = new Uint32Array(256).map((_, i) => { for (let k = 0; k < 8; k++) i = i >>> 1 ^ (i & 1 ? 0xedb88320 : 0); return i; });
async function crcOf(blob, step) {
  let c = -1;
  for (let at = 0; at < blob.size; at += 1 << 23) {
    const b = new Uint8Array(await blob.slice(at, at + (1 << 23)).arrayBuffer());
    for (let i = 0; i < b.length; i++) c = c >>> 8 ^ CRC[(c ^ b[i]) & 255];
    step(Math.min(1, (at + b.length) / blob.size));
  }
  return ~c >>> 0;
}
export async function zip(files, step = () => {}) {          // files: [{ name, blob }]
  const parts = [], central = [], enc = new TextEncoder();
  let at = 0;
  for (const f of files) {
    const crc = await crcOf(f.blob, f === files[0] ? step : () => {}), name = enc.encode(f.name), h = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x02014b50, true); h.setUint16(4, 20, true); h.setUint16(6, 20, true); h.setUint16(8, 0x800, true); h.setUint16(14, 0x21, true);
    h.setUint32(16, crc, true); h.setUint32(20, f.blob.size, true); h.setUint32(24, f.blob.size, true); h.setUint16(28, name.length, true); h.setUint32(42, at, true);
    const local = new Uint8Array(30);
    local.set([0x50, 0x4b, 3, 4]); local.set(new Uint8Array(h.buffer, 6, 26), 4);
    parts.push(local, name, f.blob); central.push(new Uint8Array(h.buffer), name);
    at += 30 + name.length + f.blob.size;
  }
  const size = central.reduce((n, c) => n + c.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}
/** Lê um .zip deste mesmo jeito (sem compressão): { nome: Blob }. Outro .zip não passa. */
export async function unzip(blob) {
  const tail = new DataView(await blob.slice(Math.max(0, blob.size - 22)).arrayBuffer());
  if (tail.byteLength < 22 || tail.getUint32(0, true) !== 0x06054b50) throw fail('copia');
  const at = tail.getUint32(16, true), d = new DataView(await blob.slice(at, at + tail.getUint32(12, true)).arrayBuffer()), out = {};
  for (let i = 0; i + 46 <= d.byteLength;) {
    const size = d.getUint32(i + 20, true), n = d.getUint16(i + 28, true), from = d.getUint32(i + 42, true) + 30 + n;
    if (d.getUint32(i, true) !== 0x02014b50 || d.getUint16(i + 10, true)) throw fail('copia');
    out[new TextDecoder().decode(new Uint8Array(d.buffer, i + 46, n))] = blob.slice(from, from + size);
    i += 46 + n;
  }
  return out;
}
