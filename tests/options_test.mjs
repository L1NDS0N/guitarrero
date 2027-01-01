// Opções (#45): assuntos, nomes, legendas e desenhos iguais na web e no Android. Lê os dois códigos, sem navegador nem aparelho.
import assert from 'node:assert';
import fs from 'node:fs';
import { SUBJECTS, OTHERS, PICTURES, NOW, LATER, LATE, QUIET, OUTSIDE, SHUT } from '../web/js/options.js';

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), java = read('android/src/br/guitarrero/OptionsScreen.java'), game = read('android/src/br/guitarrero/Game.java');
const lists = s => [...s.matchAll(/\{("[^{}]*")\}/g)].map(m => JSON.parse(`[${m[1]}]`)), part = (s, name) => { const a = s.indexOf(`${name} = `); assert(a > 0, name); return s.slice(a, s.indexOf(';\n', a)).replace(/;\s+\/\/.*$/, ''); };
const all = Function('touch', 'navigator', `return ${/const OPTIONS = (\[[\s\S]*?\n\]);/.exec(read('web/js/main.js'))[1]}`)(true, { vibrate: true }), sorted = l => [...l].sort((a, b) => (a[0] < b[0] ? -1 : 1));
assert(all.length > 10);
assert.deepStrictEqual(sorted(lists(part(game, 'String[][] OPTIONS'))), sorted(all), 'OPTIONS diferente na web e no Android');
assert.deepStrictEqual(lists(part(java, 'SUBJECTS')), SUBJECTS.map(([, name, l]) => [name, ...l]));
assert.deepStrictEqual(lists(part(java, 'OTHERS')), OTHERS);
const names = (from, to) => [...java.slice(java.indexOf(from), java.indexOf(to, java.indexOf(from))).matchAll(/"(\w+)"/g)].map(m => m[1]);
assert.deepStrictEqual(names('PICTURES = ', ';'), PICTURES); assert.deepStrictEqual(names('LATE = ', 'QUIET'), LATE); assert.deepStrictEqual(names('QUIET = ', ';'), QUIET);
assert.deepStrictEqual(names('OUTSIDE = ', ';'), OUTSIDE); assert(java.includes(`"${SHUT}"`));
assert(java.includes(`"${NOW}"`) && java.includes(`"${LATER}"`));
const { TOOLS } = await import('../web/js/vida.js'); assert.deepStrictEqual(lists(part(read('android/src/br/guitarrero/LifeScreen.java'), 'TOOLS')), TOOLS, 'Personalizar, na página da pessoa');
const keys = SUBJECTS.flatMap(s => s[2]);
for (const [k, name, help] of [...all, ...OTHERS]) assert(name.length <= 27 && help.length <= 98 && /[.!?]$/.test(help), `${k}: nome ou legenda comprida demais para a tela`);
assert.strictEqual(new Set(keys).size, keys.length); for (const [k] of OTHERS) assert(keys.includes(k), k); for (const k of PICTURES) assert(keys.includes(k), k);
console.log(`  ok   opções: ${all.length + OTHERS.length} ajustes em ${SUBJECTS.length} assuntos, iguais na web e no Android`);
