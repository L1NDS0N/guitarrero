// Etiquetas de cada formato, montadas aqui byte a byte, e as abas que saem delas. Com um arquivo de saída, grava o roteiro que Tags.java repete.
//   node tests/tags_test.mjs [roteiro.json]
import assert from 'node:assert';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { cover, family, fold, lead, places, read } from '../web/js/tags.js';

const B = (...x) => Buffer.concat(x.map(v => (typeof v === 'string' ? Buffer.from(v, 'latin1') : Buffer.from(v)))), be = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], le = n => be(n).reverse(), safe = n => [n >> 21 & 127, n >> 14 & 127, n >> 7 & 127, n & 127];
const u8 = s => Buffer.from(s, 'utf8'), u16 = s => B([255, 254], Buffer.from(s, 'utf16le')), noise = Buffer.from(Array.from({ length: 400 }, (_, i) => i * 73 & 255)), PIC = B([0x89], 'PNG', noise);
const tag = (v, frames, flags = 0) => { const body = B(...frames); return B('ID3', [v, 0, flags], safe(body.length), body, noise); };
const f3 = (id, enc, s) => B(id, be(s.length + 1), [0, 0, enc], s), f4 = (id, enc, s) => B(id, safe(s.length + 1), [0, 0, enc], s), f2 = (id, enc, s) => B(id, be(s.length + 1).slice(1), [enc], s);
const vorbis = l => B(le(4), 'casa', le(l.length), ...l.map(s => B(le(u8(s).length), u8(s))));
const page = packs => { const lace = [], data = []; for (const p of packs) { for (let n = p.length; ; n -= 255) { lace.push(Math.min(255, n)); if (n < 255) break; } data.push(p); } return B('OggS', Buffer.alloc(22), [lace.length], lace, ...data); };
const atom = (id, ...x) => { const b = B(...x); return B(be(b.length + 8), id, b); }, item = (id, v) => atom(id, atom('data', be(1), be(0), v)), m4a = list => B(atom('ftyp', 'M4A ', be(0)), atom('moov', atom('mvhd', noise), atom('udta', atom('meta', be(0), atom('hdlr', noise), atom('ilst', ...list)))), atom('mdat', noise));
const old = (t, a, l, y, g) => B(noise, 'TAG', ...[[t, 30], [a, 30], [l, 30], [y, 4], ['', 30]].map(([s, n]) => B(s, Buffer.alloc(n - s.length))), [g]);

export function check() {
  const FILES = [
    ['faixa 01.mp3', tag(3, [f3('TIT2', 1, u16('Coração Bobo')), f3('TPE1', 0, 'Alceu Valença'), f3('TALB', 0, 'Coração'), f3('TYER', 0, '1980'), f3('TCON', 0, '(2)')]), ['Coração Bobo', 'Alceu Valença', 'Coração', 'Country', '1980']],
    ['b.mp3', tag(4, [f4('APIC', 0, noise), f4('TIT2', 3, u8('Forró nº 1\0Outro')), f4('TPE1', 3, u8('  Zé   do Baião ')), f4('TDRC', 3, '2011-05-02'), f4('TCON', 3, u8('Forró'))]), ['Forró nº 1', 'Zé do Baião', '', 'Forró', '2011']],
    ['c.mp3', tag(2, [f2('TT2', 0, 'Antiga'), f2('TP1', 0, 'Banda'), f2('TCO', 0, '(17)Rock Pesado')]), ['Antiga', 'Banda', '', 'Rock Pesado', '']],
    ['Trio X - Só o Nome.mp3', noise, ['Só o Nome', 'Trio X', '', '', '']],
    ['so_nome.MP3', B('ID3', [3, 0, 0], safe(900000), 'TIT2', be(1 << 30), [0, 0, 0]), ['so nome', '', '', '', '']],
    ['v1.mp3', old('Um', 'Dois', 'Tr\xeas', '1999', 9), ['Um', 'Dois', 'Três', 'Metal', '1999']],
    ['d.ogg', B(page([B([1], 'vorbis', noise)]), page([B([3], 'vorbis', vorbis(['TITLE=Água', 'artist=Mar', 'COMMENT=' + 'x'.repeat(700), 'Genre=Samba-Rock', 'DATE=2003']))])), ['Água', 'Mar', '', 'Samba-Rock', '2003']],
    ['e.opus', B(page([B('OpusHead', noise.subarray(0, 11))]), page([B('OpusTags', vorbis(['title=Rio', 'album=Vale']))])), ['Rio', '', 'Vale', '', '']],
    ['f.flac', B('fLaC', [0], be(noise.length).slice(1), noise, [132], (v => B(be(v.length).slice(1), v))(vorbis(['TITLE=Sol', 'ARTIST=Lua; Estrela', 'GENRE=MPB']))), ['Sol', 'Lua; Estrela', '', 'MPB', '']],
    ['g.m4a', m4a([item('\xa9nam', u8('Pão')), item('\xa9ART', u8('Ana feat. Bia')), item('\xa9alb', u8('Mesa')), item('\xa9day', '2020-01-01T00:00:00Z'), item('gnre', [0, 18])]), ['Pão', 'Ana feat. Bia', 'Mesa', 'Rock', '2020']],
    ['A - B - C.wav', B('RIFF', noise), ['B - C', 'A', '', '', '']],
    ['longo.mp3', tag(3, [f3('TIT2', 0, 'a'.repeat(90))]), ['a'.repeat(60), '', '', '', '']],
    ['capa.mp3', tag(3, [f3('TIT2', 0, 'Capa'), B('APIC', be(PIC.length + 13), [0, 0], [0], 'image/png', [0, 3, 0], PIC)]), ['Capa', '', '', '', '']],
    ['capa16.mp3', tag(4, [B('APIC', safe(PIC.length + 18), [0, 1], safe(PIC.length + 14), [1], 'x', [0, 3, 255, 254, 65, 0, 66, 1, 0, 0], [], PIC, [0, 0])]), ['capa16', '', '', '', '']],
    ['capa2.mp3', tag(2, [B('PIC', be(PIC.length + 7).slice(1), [0], 'PNG', [3, 65, 0], PIC)]), ['capa2', '', '', '', '']],
    ['depois.flac', B('fLaC', ((v, x) => B([4], be(v.length).slice(1), v, [134], be(x.length).slice(1), x))(vorbis(['TITLE=Antes']), B(be(3), be(9), 'image/png', be(2), 'oi', be(1), be(1), be(24), be(0), be(PIC.length), PIC)), noise), ['Antes', '', '', '', '']],
    ['capa.m4a', m4a([item('\xa9nam', u8('Capa')), item('covr', PIC)]), ['Capa', '', '', '', '']],
    ['falsa.mp3', tag(3, [B('APIC', be(300), [0, 0], [0], 'image/gif', [0, 3, 0], Buffer.alloc(288, 7))]), ['falsa', '', '', '', '']],
    ['fundo.m4a', B(atom('ftyp', 'M4A ', be(0)), Array.from({ length: 9 }).reduce(x => atom('moov', x), atom('ilst', item('\xa9nam', 'Fundo')))), ['fundo', '', '', '', '']],
    ['texto.mp3', tag(3, [f3('TIT2', 0, 'Curto\0' + 'x'.repeat(70000)), f3('TPE1', 0, ' '.repeat(5000) + 'tarde')]), ['Curto', '', '', '', '']],
  ], files = FILES.map(([name, data, want]) => {
    const got = Object.values(read(data, name)), o = read(data, name);
    assert.deepStrictEqual([o.title, o.artist, o.album, o.genre, o.year], want, `${name}: ${got}`);
    const at = cover(data), pic = /^capa|^depois/.test(name);
    assert(pic ? at && data.subarray(...at).subarray(0, PIC.length).equals(PIC) : !at, `${name}: capa ${at}`);
    return { name, data: data.toString('base64'), want, cover: at };
  });
  let seed = 9;                                             // cortados e estragados: nunca quebra, e os dois lados leem o mesmo
  const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  for (const [name, data] of FILES) for (let k = 0; k < 12; k++) {
    const b = Buffer.from(data.subarray(0, k % 3 ? data.length : rnd(data.length)));
    if (k % 3) for (let j = 0; j < 3 && b.length; j++) b[rnd(Math.min(b.length, 120))] = rnd(128);
    const o = read(b, name);
    files.push({ name, data: b.toString('base64'), want: [o.title, o.artist, o.album, o.genre, o.year], cover: cover(b) });
  }
  const words = ['Os Paralamas', 'OS PARALAMAS', 'The Doors', 'Doors', 'AC/DC', 'ACDC', 'Zé Ramalho feat. Elba', 'Ze Ramalho', '', 'Sandy (ft. Lucas)', 'Hard Rock', 'Rock/Pop', 'Forró Universitário', 'Death Metal', 'Hip-Hop', 'R&B', 'Outros', 'Chorinho', 'Sertanejo', 'Trap', 'Violão Clássico', '米津玄師', 'Funk', '!!!'];
  assert.strictEqual(fold('The Doors'), fold('doors')); assert.strictEqual(fold('AC/DC'), 'acdc'); assert.strictEqual(lead('Zé Ramalho feat. Elba'), 'Zé Ramalho');
  assert.deepStrictEqual(['Hard Rock', 'Hip-Hop', 'Outros', 'Violão Clássico', 'Coco de roda'].map(family), ['Rock', 'Rap', '', 'Clássica', 'Coco de roda']);
  const H = 'Minhas músicas', S = (artist, genre = '', tab = H) => ({ artist, genre, tab }), group = [];
  assert.deepStrictEqual(places([S('AC/DC'), S('ACDC'), S('AC/DC'), S('Sozinho'), S('ACDC', '', 'Festa'), S('')], 'artista'), ['AC/DC', 'AC/DC', 'AC/DC', H, 'Festa', H]);
  assert.deepStrictEqual(places([S('a', 'Hard Rock'), S('b', 'Indie'), S('c', 'Forró')], 'genero'), ['Rock', 'Rock', H]);
  assert.deepStrictEqual(places([S('a'), S('a')], 'aba'), [H, H]);
  for (let k = 0; k < 40; k++) { const songs = Array.from({ length: 1 + rnd(12) }, () => S(words[rnd(words.length)], words[rnd(words.length)], rnd(5) ? H : 'Festa')), by = ['artista', 'genero', 'aba'][k % 3]; group.push({ by, songs, want: places(songs, by) }); }
  return { files, words: words.map(w => [w, fold(w), lead(w), family(w)]), group };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = check();
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(r));
  console.log(`  ok   etiquetas: ${r.files.length} arquivos em 6 formatos, ${r.group.length} listas organizadas`);
}
