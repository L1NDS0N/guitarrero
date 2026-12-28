#!/usr/bin/env node
// As imagens de tools/maos_sinteticas.py pelo leitor do jogo (web/js/olho.js), sem navegador -> tests/maos/{poses,gestos,letras}.json. À mão, com ffmpeg:
//   node tools/ler_maos.mjs fotos/ letras/ [destino]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Olho } from '../web/js/olho.js';
const [, , photos, cards, dest = new URL('../tests/maos/', import.meta.url).pathname] = process.argv, W = 640, H = 480;
const open = f => { const b = fs.readFileSync(new URL(`../web/assets/mao/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const eye = new Olho(new WebAssembly.Module(open('olho-rapido.wasm')), open('mao.net'));
const picture = f => ({ data: execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-pix_fmt', 'yuv420p', '-f', 'rawvideo', '-'], { maxBuffer: 1e7 }), kind: 0, w: W, h: H, turn: 0, planes: [[0, W], [W * H, W / 2], [W * H * 1.25, W / 2]] });
const read = (f, fresh = true) => { if (fresh) eye.box = null; eye.load(picture(f)); if (fresh) eye.see(0, 1); return eye.see(0, 1)?.map(p => p.map(v => +v.toFixed(4))) ?? null; };
const save = (name, l) => fs.writeFileSync(path.join(dest, `${name}.json`), `[\n${l.map(o => JSON.stringify(o)).join(',\n')}\n]\n`);

const poses = [], moves = [], letters = [], all = fs.readdirSync(photos);
for (const f of all.filter(f => /-\d-\d+\.jpg$/.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
  const [, pose, side, n] = /^(.*)-(\d)-(\d+)\.jpg$/.exec(f), points = read(path.join(photos, f));
  if (points) poses.push({ pose, side: +side, n: +n, points }); else console.log('sem mão:', f);
}
['pinca_indicador', 'pinca_medio', 'pinca_anelar'].forEach((name, i) => [0, 1].forEach(side => {
  const gap = JSON.parse(fs.readFileSync(path.join(photos, `${name}-${side}-seq.json`))), frames = gap.map((_, k) => read(path.join(photos, `${name}-${side}-seq${String(k).padStart(2, '0')}.jpg`), !k));
  moves.push({ finger: i + 1, side, touch: gap.indexOf(Math.min(...gap)), gap, frames });
}));
eye.use('fina', open('fina.net'));                           // Libras lê com a rede fina
for (const f of all.filter(f => /^(aberta|relaxada|5|I|R|B|W|C)-/.test(f))) { const points = read(path.join(photos, f)); if (points) letters.push({ pose: `fora: ${f.split('-')[0]}`, points }); }
const old = JSON.parse(fs.readFileSync(new URL('../tests/maos/letras.json', import.meta.url))).filter(q => !q.pose.startsWith('fora'));      // qual letra é cada imagem
const seen = {}, kinds = ['V', 'E', 'E', 'A', 'U', 'L', 'O', 'O'];      // a ordem em que letters() as faz: a segunda vez do E é o aberto, a do O é a de lado
old.forEach(q => { const k = `${q.pose}${q.side}${q.n}`, twice = seen[k] ??= q.pose === 'O' && Math.abs(q.turn) > 24 ? 1 : 0, n = (kinds.indexOf(q.pose) + twice) * 24 + q.side * 12 + q.n, f = path.join(cards, `letra-${n}.jpg`); if (fs.existsSync(f)) letters.push({ ...q, points: read(f) }); seen[k]++; });
save('poses', poses); save('gestos', moves); save('letras', letters.filter(q => q.points));
console.log(`${poses.length} poses, ${moves.length} gestos, ${letters.length} letras (${letters.filter(q => !q.points).length} sem mão)`);
