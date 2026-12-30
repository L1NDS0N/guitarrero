// O Início (#192): a música de Continuar e o rosto que faz de capa. Uso: node tests/home_test.mjs [roteiro.json]; o Android repete o roteiro em HomeCheck.java.
import assert from 'node:assert';
import fs from 'node:fs';
globalThis.document ??= { querySelector: () => null, querySelectorAll: () => [] };
const { faceOf, resume } = await import('../web/js/home.js'), { groups, near } = await import('../web/js/passos.js'), { find, initial, letters, renamed, shelf } = await import('../web/js/find.js');

const ids = ['a', 'coco-do-lobisomem', 'minha-1735500000000', 'cação-é-ã', 'x'.repeat(90), 'sala~3', ''], faces = [], picks = [];
for (const id of ids) for (const n of [12, 17]) for (const artist of ['', 'Alguém']) {
  const f = faceOf(id, artist, n);
  assert(f >= 0 && f < n && (f === n - 1) === !artist, `${id}: ${f}`);      // o rádio só sem artista
  faces.push([id, artist, n, f]);
}
for (const [last, have, want] of [
  [[], ['a', 'b'], [0, false]], [['b', 'a'], ['a', 'b'], [1, true]], [['sumiu', 'a'], ['b', 'a'], [1, true]],
  [['sumiu'], ['a'], [0, false]], [['a'], [], [-1, false]], [[], [], [-1, false]],
]) { assert.deepStrictEqual(resume(last, have), want); picks.push([last, have, want[0], +want[1]]); }
// O grupo do alto: as abas da pessoa só ganham lugar quando são mais de uma (passos.js = Steps.java)
const house = { id: 'casa', name: 'Da Casa' }, a1 = { id: 'x', name: 'Festa', own: true }, a2 = { id: 'y', name: 'Roça', own: true }, tabs = [];
for (const [cats, now, names, at] of [
  [[house], 'todas', 'Todas,Da Casa,Minhas', 0], [[house], 'casa', 'Todas,Da Casa,Minhas', 1], [[house], 'minhas', 'Todas,Da Casa,Minhas', 2], [[house, a1], 'x', 'Todas,Da Casa,Minhas', 2],
  [[house, a1, a2], 'todas', 'Todas,Da Casa,Minhas,Abas', 0], [[house, a1, a2], 'y', 'Todas,Da Casa,Minhas,Roça', 3], [[house, a1, a2], 'minhas', 'Todas,Da Casa,Minhas,Abas', 2], [[], 'todas', 'Todas,Minhas', 0], [[house], 'sumiu', 'Todas,Da Casa,Minhas', 0],
]) { const [l, i] = groups(cats, now); assert.deepStrictEqual([l.map(k => k[1]).join(), i], [names, at]); tabs.push([cats.map(k => [k.id, k.name, +!!k.own]), now, l, i]); }
const row = [[0, 0, 10, 10], [20, 0, 10, 10], [40, 0, 10, 10], [18, 30, 10, 10]];
assert.deepStrictEqual([near(row, 0, 1, 0), near(row, 1, 1, 0), near(row, 2, 1, 0), near(row, 1, 0, 1), near(row, 3, 0, -1), near(row, 0, -1, 0)], [1, 2, 2, 3, 1, 0]);
// Procurar e letras (find.js = Find.java)
const songs = [['Baião do Quintal', 'Trio Fogueira'], ['Samba Lelê', 'Banda da Praça'], ['Água de Chuva', 'Banda da Praça feat. Zé'], ['O Trem', 'banda da praca'], ['T.N.T. do Sertão', 'AC/DC do Agreste'], ['99 Luas', ''], ['Ômega', 'Trio Fogueira'], ['東京', 'Ninguém'], ['Quintal do Baião', 'Sá']], list = songs.map(([title, artist]) => ({ title, artist })), finds = [];
for (const [text, want] of [
  ['ba', 'Banda da Praça:1.2.3 0 8 2 3 1'], ['BAIAO', '0 8'], ['baião', '0 8'], ['  quintal ', '8 0'], ['acdc', '4'], ['ac dc', '4'], ['tnt', '4'], ['trio', 'Trio Fogueira:0.6 0 6'], ['lelê praça', '1'], ['agua', '2'], ['99', '5'], ['東', '7'], ['zzz', ''], ['', ''], ['!?', ''], ['luas 98', ''],
]) {
  const got = find(list, text).map(r => (r.of ? `${r.artist}:${r.of.join('.')}` : r.at)).join(' ');
  assert.equal(got, want, text); finds.push([text, want]);
}
assert.equal(songs.map(s => initial(s[0])).join(''), 'BSAOT#O#Q');
const alpha = letters(songs.map(s => s[0]), ['Samba Lelê', '99 Luas', 'Sertão']);
assert.deepStrictEqual(alpha, [['#', 1], ['A', -1], ['B', -1], ['O', -1], ['Q', -1], ['S', 0], ['T', -1]]);
// Minhas Músicas: por artista e o nome trocado, com os convidados no lugar
const piles = shelf(list), stacked = piles.artists.map(p => `${p.artist}:${p.of.join('.')}`).join(' ');
assert.equal(stacked, 'Banda da Praça:2.3.1 Trio Fogueira:0.6'); assert.deepStrictEqual([...piles.alone, ...piles.artists.flatMap(p => p.of)].sort((a, b) => a - b), list.map((_, i) => i), 'música perdida na estante');
const calls = [['Banda da Praça feat. Zé', 'Banda Nova', 'Banda Nova feat. Zé'], ['banda da praca', 'Banda Nova', 'Banda Nova'], ['Ana ; Bia', ' Rosa ', 'Rosa ; Bia'], ['Ana (ft. Bia)', 'Rosa', 'Rosa (ft. Bia)'], ['Ana', '   ', 'Ana'], ['', 'Rosa', 'Rosa'], ['Ana', 'x'.repeat(70), 'x'.repeat(60)]];
for (const [a, n, want] of calls) assert.equal(renamed(a, n), want);
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ faces, picks, tabs, songs, finds, alpha, stacked, alone: piles.alone, calls }));
console.log(`  ok   início: a música de Continuar em ${picks.length} casos e a capa de ${ids.length} músicas; ${finds.length} buscas e as letras`);
