// O sorteio de nomes (#83): um substantivo e um adjetivo que concorda com ele, dentro das 20 letras. node tests/nomes_test.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import { MAX, clean, draw, setNames } from '../web/js/perfil.js';

const text = fs.readFileSync(new URL('../shared/nomes.json', import.meta.url), 'utf8'), all = JSON.parse(text);
assert.strictEqual(fs.readFileSync(new URL('../web/data/nomes.json', import.meta.url), 'utf8'), text, 'web/data/nomes.json é cópia de shared/nomes.json');
const nouns = [...all.ele, ...all.ela], every = [...nouns, ...all.jeitos.map(j => j[0])];
assert.strictEqual(new Set(every).size, every.length, 'palavra repetida');
for (const [ele, ela] of all.jeitos) assert.strictEqual(ela, ele.endsWith('ão') ? `${ele.slice(0, -2)}ona` : ele.endsWith('or') ? `${ele}a` : ele.replace(/o$/, 'a'), `${ele} não concorda com ${ela}`);
const fits = (list, g) => list.map(w => all.jeitos.filter(j => `${w} ${j[g]}`.length <= MAX).length), him = fits(all.ele, 0), her = fits(all.ela, 1);
for (const [i, n] of [...him, ...her].entries()) assert(n >= 8, `${nouns[i]}: só ${n} adjetivos cabem`);
for (const [ele, ela] of all.jeitos) assert(all.ele.some(w => `${w} ${ele}`.length <= MAX) && all.ela.some(w => `${w} ${ela}`.length <= MAX), `${ele} nunca sai`);
setNames(all);
for (let i = 0, now = ''; i < 5000; i++) {
  const { name, pic } = draw(now), [who, how] = name.split(' '), g = all.ele.includes(who) ? 0 : 1;
  assert((g ? all.ela : all.ele).includes(who) && all.jeitos.some(j => j[g] === how), name);
  assert(name.length <= MAX && name !== now && clean(name) === name && all.retratos.some(r => r[0] === pic), name);
  now = name;
}
console.log(`  ok   nomes: ${[...him, ...her].reduce((a, b) => a + b)} nomes possíveis, todos concordam e cabem em ${MAX} letras`);
