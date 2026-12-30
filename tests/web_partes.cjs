#!/usr/bin/env node
// Os casos de web_e2e.cjs divididos entre máquinas, equilibrados pelo tempo de cada um (web_tempos.json, em segundos; caso novo conta como 40).
// node tests/web_partes.cjs pasta/   confere os web-parte-*.json de todas: cada caso rodou, uma vez só, e passou. Mostra os tempos, para acertar a tabela
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert');
const TIME = JSON.parse(fs.readFileSync(path.join(__dirname, 'web_tempos.json')));

/** Os casos da parte "2/3". O que vai sozinho ocupa as duas filas da máquina, e pesa o dobro. */
function split(all, solo, which) {
  const m = /^([1-9]\d*)\/([1-9]\d*)$/.exec(which);
  assert(m && +m[1] <= +m[2], `PARTE=${which}: era para ser como 2/3`);
  const bins = Array.from({ length: +m[2] }, () => ({ load: 0, names: [] })), cost = n => (TIME[n] ?? 40) * (n === 'contas' || solo.includes(n) ? 2 : 1);
  for (const n of [...all].sort((a, b) => cost(b) - cost(a) || all.indexOf(a) - all.indexOf(b))) {
    const b = bins.reduce((a, b) => (b.load < a.load ? b : a));
    b.load += cost(n); b.names.push(n);
  }
  return bins[m[1] - 1].names;
}

/** As telas com botão em que nenhum caso ouviu um som (#189): entre todos, passa-se por todas. As de fora não têm botão, ou tocam música ou usam o microfone. */
const SILENT = ['abertura', 'jogo', 'aula', 'cena', 'assistindo', 'afinar'];
function mute(rang, html = fs.readFileSync(path.join(__dirname, '../web/index.html'), 'utf8')) {
  const all = [...html.matchAll(/<dialog id="([^"]+)"/g)].map(m => m[1]).concat([...html.matchAll(/data-in="([^"]+)"/g)].flatMap(m => m[1].split(' ')));
  return [...new Set(all)].filter(k => !SILENT.includes(k) && !rang.includes(k));
}

/** files: [nome, { all, spent, bad }]. Erro se falta parte, se um caso ficou de fora ou rodou duas vezes, ou se algum falhou; sounds: confere também os sons em todas as telas. */
function check(files, sounds) {
  assert(files.length, 'nenhuma parte chegou');
  const total = +/-de-(\d+)\.json$/.exec(files[0][0])[1], all = files[0][1].all, ran = files.flatMap(([, f]) => Object.keys(f.spent));
  assert.deepStrictEqual(files.map(([n]) => n).sort(), Array.from({ length: total }, (_, i) => `web-parte-${i + 1}-de-${total}.json`).sort(), 'falta uma parte');
  for (const [n, f] of files) { assert.deepStrictEqual(f.all, all, `${n}: outra lista de casos`); assert.strictEqual(f.bad, 0, `${n}: ${f.bad} falhas`); }
  assert.deepStrictEqual(all.filter(n => !ran.includes(n)), [], 'casos que nenhuma máquina rodou');
  assert.deepStrictEqual(ran.filter((n, i) => ran.indexOf(n) !== i || !all.includes(n)), [], 'casos repetidos ou desconhecidos');
  const rang = files.flatMap(([, f]) => f.rang ?? []);
  if (sounds) assert.deepStrictEqual(mute(rang), [], 'telas sem conferir os sons do menu');
  return all.length;
}
module.exports = { split, check, mute };

if (require.main === module) {
  const dir = process.argv[2], files = fs.readdirSync(dir).filter(f => /^web-parte-\d+-de-\d+\.json$/.test(f)).map(f => [f, JSON.parse(fs.readFileSync(path.join(dir, f)))]);
  console.log(`WEB OK: ${check(files, true)} casos em ${files.length} máquinas`);
  console.log(JSON.stringify(Object.fromEntries(files.flatMap(([, f]) => Object.entries(f.spent)).map(([n, s]) => [n, Math.max(1, Math.round(s))])), null, 2));
}
