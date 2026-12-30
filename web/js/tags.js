// O que o arquivo diz da música (artista, álbum, gênero, ano) e a aba em que ela cai sozinha. Só conta, sem tela. Igual a Tags.java, conferido por tests/tags_test.mjs.
export const HOME = 'Minhas músicas';
export const ORDERS = { artista: 'Artista', genero: 'Gênero', aba: 'Não organizar' };
const ID3 = 'Blues|Classic Rock|Country|Dance|Disco|Funk|Grunge|Hip-Hop|Jazz|Metal|New Age|Oldies|Other|Pop|R&B|Rap|Reggae|Rock|Techno|Industrial|Alternative|Ska|Death Metal|Pranks|Soundtrack|Euro-Techno|Ambient|Trip-Hop|Vocal|Jazz+Funk|Fusion|Trance|Classical|Instrumental|Acid|House|Game|Sound Clip|Gospel|Noise|Alternative Rock|Bass|Soul|Punk|Space|Meditative|Instrumental Pop|Instrumental Rock|Ethnic|Gothic|Darkwave|Techno-Industrial|Electronic|Pop-Folk|Eurodance|Dream|Southern Rock|Comedy|Cult|Gangsta|Top 40|Christian Rap|Pop/Funk|Jungle|Native American|Cabaret|New Wave|Psychedelic|Rave|Showtunes|Trailer|Lo-Fi|Tribal|Acid Punk|Acid Jazz|Polka|Retro|Musical|Rock & Roll|Hard Rock'.split('|');
// Gêneros parecidos na mesma aba: vale o primeiro que aparecer no texto, sem acento e em minúsculas
const FAMILY = [['sertanej|caipira|moda de viola', 'Sertanejo'], ['forro|baiao|xote|xaxado|piseiro|pe de serra', 'Forró'], ['samba|pagode|chor(o|inho)', 'Samba'], ['mpb|bossa|brasil|brazil', 'MPB'], ['gospel|christian|worship|louvor|crista', 'Gospel'],
  ['\\brap|trap|hip.?hop|gangsta', 'Rap'], ['metal', 'Metal'], ['punk|hardcore', 'Punk'], ['rock|grunge|alternativ|indie', 'Rock'], ['reggae|\\bska\\b', 'Reggae'], ['blues', 'Blues'], ['jazz', 'Jazz'], ['funk', 'Funk'], ['soul|r ?& ?b', 'Soul'],
  ['eletron|electro|techno|house|trance|dance|dubstep', 'Eletrônica'], ['country', 'Country'], ['classic|orquestr|opera', 'Clássica'], ['soundtrack|trilha', 'Trilha sonora'], ['pop', 'Pop'], ['^(other|outros?|unknown|genre|misc)', '']].map(([r, n]) => [new RegExp(r), n]);

const seven = (b, i) => (b[i] & 127) << 21 | (b[i + 1] & 127) << 14 | (b[i + 2] & 127) << 7 | b[i + 3] & 127;
const big = (b, i) => (b[i] * 2 ** 24 + (b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3])) || 0;
const little = (b, i) => ((b[i] | b[i + 1] << 8 | b[i + 2] << 16) + b[i + 3] * 2 ** 24) || 0;
const word = (b, i, n) => { let s = ''; for (let k = i; k < i + n && k < b.length; k++) s += String.fromCharCode(b[k]); return s; };
const LONG = 4096, DEEP = 8;                               // bytes de um texto que se leem: a ficha guarda 60 letras; caixas uma dentro da outra: o nome fica na quarta
const text = (b, a, z, set) => new TextDecoder(set).decode(b.subarray(a, Math.min(z, a + LONG, b.length)));
const neat = (s, n) => s.replace(/^\ufeff/, '').split('\0')[0].replace(/\s+/g, ' ').trim().slice(0, n).trim();

function put(out, key, s) {
  s = neat(s, key === 'genre' ? 30 : 60);
  if (key === 'year') s = /\d{4}/.exec(s)?.[0] ?? '';
  if (key === 'genre') { const n = /^\(?(\d+)\)?/.exec(s); if (n) s = s.slice(n[0].length).trim() || ID3[n[1]] || ''; }
  if (s && !out[key]) out[key] = s;
}
/** A capa no quadro do MP3: depois do tipo e da descrição, que acaba em zero (em dois, no UTF-16). */
function drawing(b, a, z, old) {
  const e = b[a++], wide = e === 1 || e === 2 ? 2 : 1;
  if (old) a += 3; else { while (a < z && b[a]) a++; a++; }
  for (a++; a < z && (b[a] || wide === 2 && b[a + 1]);) a += wide;
  return [a + wide, z];
}
function id3(b, out) {
  const v = b[3], end = Math.min(b.length, 10 + seven(b, 6)), size = v === 2 ? 6 : 10;
  let i = 10;
  if (b[5] & 64) i += v === 4 ? seven(b, 10) : big(b, 10) + 4;
  while (i + size < end && b[i]) {
    const id = word(b, i, v === 2 ? 3 : 4), n = v === 2 ? b[i + 3] << 16 | b[i + 4] << 8 | b[i + 5] : v === 4 ? seven(b, i + 4) : big(b, i + 4), a = i + size;
    const key = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TALB: 'album', TAL: 'album', TCON: 'genre', TCO: 'genre', TYER: 'year', TYE: 'year', TDRC: 'year' }[id];
    if (a + n > end) break;
    const odd = v === 4 ? b[i + 9] & 15 : v === 3 ? b[i + 9] & 192 : 0, skip = v === 4 && odd === 1 ? 4 : 0;       // quadro comprimido ou com bytes trocados: sem capa
    if (id === (v === 2 ? 'PIC' : 'APIC') && !(b[5] & 128) && (!odd || skip)) out.pic ??= drawing(b, a + skip, a + n, v === 2);
    if (key && n > 1) { const e = b[a]; put(out, key, text(b, a + 1, a + n, e === 3 ? 'utf-8' : e === 0 ? 'windows-1252' : e === 2 || b[a + 1] === 0xfe ? 'utf-16be' : 'utf-16le')); }
    i = a + n;
  }
  return end;
}
function notes(b, i, end, out) {                            // comentários do Vorbis: OGG, Opus e FLAC
  i += 4 + little(b, i);
  let n = little(b, i);
  for (i += 4; n-- > 0 && i + 4 <= end;) {
    const len = little(b, i), a = i + 4;
    if (a + len > end) break;
    const s = len < 4096 ? text(b, a, a + len, 'utf-8') : '', at = s.indexOf('='), key = { title: 'title', artist: 'artist', album: 'album', genre: 'genre', date: 'year', year: 'year' }[s.slice(0, Math.max(0, at)).toLowerCase()];
    if (key) put(out, key, s.slice(at + 1));
    i = a + len;
  }
}
function ogg(b, out) {                                      // o segundo pacote, juntado das páginas
  const parts = [];
  let at = 0, i = 0, size = 0;
  while (at < 2 && word(b, i, 4) === 'OggS' && size < 1 << 20) {
    const n = b[i + 26];
    let p = i + 27 + n;
    for (let k = 0; k < n && at < 2; k++) { const len = b[i + 27 + k]; if (at === 1) { parts.push(b.subarray(p, p + len)); size += len; } p += len; if (len < 255) at++; }
    i = p;
  }
  const all = new Uint8Array(size);
  let o = 0;
  for (const x of parts) { all.set(x, o); o += x.length; }
  const skip = word(all, 0, 8) === 'OpusTags' ? 8 : word(all, 1, 6) === 'vorbis' ? 7 : 0;
  if (skip) notes(all, skip, all.length, out);
}
function flac(b, i, out) {
  for (i += 4; i + 4 < b.length;) {
    const kind = b[i], n = b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3];
    if ((kind & 127) === 4) notes(b, i + 4, Math.min(b.length, i + 4 + n), out);
    if ((kind & 127) === 6) { let a = i + 8; a += 4 + big(b, a); a += 4 + big(b, a) + 16; out.pic ??= [a + 4, a + 4 + big(b, a)]; }       // tipo, formato, descrição, medidas e a imagem
    if (kind & 128) return;
    i += 4 + n;
  }
}
function mp4(b, i, end, out, path, deep = 0) {
  if (deep > DEEP) return;
  while (i + 8 <= end) {
    const id = word(b, i + 4, 4);
    let n = big(b, i), head = 8;
    if (n === 1) { n = big(b, i + 8) * 2 ** 32 + big(b, i + 12); head = 16; }
    if (n === 0) n = end - i;
    if (n < head || i + n > end) return;
    const a = i + head, z = i + n;
    if (['moov', 'udta', 'ilst'].includes(id)) mp4(b, a, z, out, id, deep + 1);
    else if (id === 'meta') mp4(b, a + 4, z, out, id, deep + 1);
    else if (path === 'ilst' && word(b, a + 4, 4) === 'data') {
      const key = { '\xa9nam': 'title', '\xa9ART': 'artist', '\xa9alb': 'album', '\xa9gen': 'genre', '\xa9day': 'year' }[id];
      if (key) put(out, key, text(b, a + 16, Math.min(z, a + big(b, a)), 'utf-8'));
      if (id === 'covr') out.pic ??= [a + 16, a + big(b, a)];
      if (id === 'gnre' && b[a + 17]) put(out, 'genre', ID3[b[a + 17] - 1] ?? '');
    }
    i = z;
  }
}

/** Onde está a imagem da capa no arquivo, [começo, fim], ou null. Só JPEG e PNG, até 8 MB; a do OGG, que vem em texto, não. */
export function cover(b) {
  const [a, z] = walk(b).pic ?? [0, 0], id = big(b, a);
  return z <= b.length && z - a > 100 && z - a < 8e6 && (id >>> 8 === 0xffd8ff || id === 0x89504e47) ? [a, z] : null;
}
/** bytes: o arquivo inteiro; name: o nome dele, que vale quando faltam as etiquetas ("Artista - Música"). */
export function read(b, name) {
  const { pic, ...out } = walk(b), [a, ...rest] = name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').split(' - ');
  put(out, 'title', rest.length ? rest.join(' - ') : a);
  if (rest.length) put(out, 'artist', a);
  return out;
}
function walk(b) {
  const out = { title: '', artist: '', album: '', genre: '', year: '' };
  try {
    let i = word(b, 0, 3) === 'ID3' ? id3(b, out) : 0;
    if (word(b, i, 4) === 'fLaC') flac(b, i, out);
    else if (word(b, i, 4) === 'OggS') ogg(b, out);
    else if (word(b, 4, 4) === 'ftyp') mp4(b, 0, b.length, out, '');
    i = b.length - 128;
    if (i > 0 && word(b, i, 3) === 'TAG') { [['title', 3, 30], ['artist', 33, 30], ['album', 63, 30], ['year', 93, 4]].forEach(([k, at, n]) => put(out, k, text(b, i + at, i + at + n, 'windows-1252'))); put(out, 'genre', ID3[b[i + 127]] ?? ''); }
  } catch { /* etiqueta estragada: fica o que deu para ler */ }
  return out;
}

/* ------------------------------------------------ em que aba */

const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Grafias parecidas dão a mesma chave: acento, maiúscula, pontuação e o "The" não contam. */
export const fold = s => plain(s).replace(/^the /, '').replace(/[^\p{L}\p{N}]/gu, '');
/** O artista principal: sem os convidados. */
export const lead = s => s.split(/\s*;\s*|,?\s+\(?(?:feat|ft|featuring)\b/i)[0].trim() || s.trim();
export function family(s) { const p = plain(s); for (const [r, n] of FAMILY) if (r.test(p)) return n; return s.trim(); }

/**
 * Aba de cada música. A que a pessoa pôs numa aba dela fica lá; as outras vão para a do artista ou do gênero, se ele tem duas ou mais.
 * songs: [{ tab, artist, genre }]; by: chave de ORDERS.
 */
export function places(songs, by) {
  const free = s => s.tab === HOME, name = s => (by === 'artista' ? lead(s.artist ?? '') : by === 'genero' ? family(s.genre ?? '') : '').slice(0, 30).trim(), all = new Map();
  for (const s of songs) if (free(s)) {
    const n = name(s), k = fold(n);
    if (!k) continue;
    const x = all.get(k) ?? all.set(k, { n: 0, names: new Map() }).get(k);
    x.n++; x.names.set(n, (x.names.get(n) ?? 0) + 1);
  }
  return songs.map(s => {
    const x = free(s) ? all.get(fold(name(s))) : null;
    if (!x || x.n < 2) return s.tab;
    let best = '';                                          // a grafia que mais aparece; empate, a que veio antes
    for (const [n, c] of x.names) if (!best || c > x.names.get(best)) best = n;
    return best;
  });
}
