// O conjunto de botões (#192): as mesmas cores na web e no Android, com contraste para ler, e o toque rente a um botão miúdo
import assert from 'node:assert';
import fs from 'node:fs';
import { nearest } from '../web/js/press.js';

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const css = read('web/css/style.css'), java = read('android/src/br/guitarrero/Buttons.java'), art = read('android/src/br/guitarrero/Art.java');
const web = n => css.match(new RegExp(`--${n}: (#[0-9a-f]{6});`))[1], app = (n, s = java) => `#${s.match(new RegExp(`\\b${n} = 0xff([0-9a-f]{6})`))[1]}`;
for (const [a, b, s] of [['lacre', 'SEAL'], ['lacre-fundo', 'DEEP'], ['barro', 'CLAY'], ['filete', 'EDGE'], ['cinza', 'OFF'], ['cinza-letra', 'OFF_INK'], ['brasa', 'EMBER'], ['tinta', 'INK', art], ['cal', 'CREAM', art]]) assert.equal(web(a), app(b, s), a);

const light = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const read4 = [['cal', 'lacre'], ['cal', 'lacre-fundo'], ['tinta', 'barro']].map(([a, b]) => { const r = ratio(web(a), web(b)); assert(r >= 4.5, `${a} em ${b}: ${r.toFixed(1)}`); return r; });
for (const [a, b] of [['lacre', 'papel-cor'], ['tinta', 'papel-cor'], ['barro', 'noite']]) assert(ratio(web(a), web(b)) >= 3, `${a} contra ${b}`);

const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const l = [box(0, 0, 100, 30), box(0, 34, 100, 30), box(200, 0, 100, 60)];
assert.equal(nearest(50, -8, l), 0); assert.equal(nearest(50, -10, l), -1);       // 30 de altura: 9 de folga para cada lado
assert.equal(nearest(50, 31, l), 0); assert.equal(nearest(50, 33, l), 1);         // entre dois, o mais perto
assert.equal(nearest(103, 10, l), -1); assert.equal(nearest(250, 63, l), -1);     // quem já tem 48 não cresce
console.log(`  ok   botões: as mesmas cores na web e no Android, letra a ${Math.min(...read4).toFixed(1)} para 1 ou mais, e o toque rente vale no mais perto`);
