// O leitor de mãos inteiro, sem navegador: os dois trabalhadores de verdade, cada um com a sua mão, e a imagem em cada formato e giro em que uma câmera a entrega.
import fs from 'node:fs';
import assert from 'node:assert';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { Worker } from 'node:worker_threads';
import { gaps, PRESS, FREE } from '../web/js/hands.js';
const root = new URL('../', import.meta.url), read = f => fs.readFileSync(new URL(f, root)), AT = 'web/assets/mao/';
assert.strictEqual(read(`${AT}olho.sum`).toString().trim(), crypto.createHash('sha256').update(read('shared/mao/mao.c')).digest('hex'), 'mao.c mudou: rode tools/build_mao.sh');
for (const [f, { size, sha }] of Object.entries(JSON.parse(read(`${AT}arquivos.json`)))) assert(read(AT + f).length === size && crypto.createHash('sha256').update(read(AT + f)).digest('hex') === sha, `${f} não bate com arquivos.json`);
const camera = read('web/js/camera.js').toString();
for (const [k, f] of [['net', 'mao.net'], ['fine', 'fina.net']]) assert(camera.includes(`${k}: ${read(AT + f).length}`), `tamanho de ${f} em camera.js`);

const W = 640, H = 480, sheet = execFileSync('ffmpeg', ['-v', 'error', '-i', new URL('tests/maos/gestos.webp', root).pathname, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 28 }), SW = 200 * 8;
/** Como a câmera de mentira do E2E: a mão esquerda da pessoa à direita da imagem, sem espelho. rows e cols: qual mão e qual quadro do beliscão. */
const scene = (rows, cols) => {
  const o = Buffer.alloc(W * H * 4, 255);
  rows.forEach((row, side) => {
    if (row === null) return;
    for (let y = 0; y < H; y++) for (let x = 0; x < 320; x++) sheet.copy(o, (y * W + (W - 1 - (side * 320 + x))) * 4, ((row * 300 + (y / 1.6 | 0)) * SW + cols[side] * 200 + (x / 1.6 | 0)) * 4, ((row * 300 + (y / 1.6 | 0)) * SW + cols[side] * 200 + (x / 1.6 | 0)) * 4 + 4);
  });
  return o;
};
const spin = (p, turn) => {                                  // como o sensor a guardaria, para ficar em pé depois de girada
  if (!turn) return [p, W, H];
  const w = turn === 180 ? W : H, h = turn === 180 ? H : W, o = Buffer.alloc(p.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [a, b] = turn === 90 ? [y, W - 1 - x] : turn === 180 ? [W - 1 - x, H - 1 - y] : [H - 1 - y, x]; p.copy(o, (b * w + a) * 4, (y * W + x) * 4, (y * W + x) * 4 + 4); }
  return [o, w, h];
};
function frame(rgba, format, turn) {
  const [p, w, h] = spin(rgba, turn), n = w * h, o = Buffer.alloc(format === 'RGBA' ? n * 4 : n * 3 / 2);
  if (format === 'RGBA') p.copy(o);
  else for (let i = 0; i < n; i++) {
    const [r, g, b] = [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]], x = i % w, y = i / w | 0;
    o[i] = 16 + 0.257 * r + 0.504 * g + 0.098 * b;
    if (x % 2 || y % 2) continue;
    const c = (y / 2) * w / 2 + x / 2, u = 128 - 0.148 * r - 0.291 * g + 0.439 * b, v = 128 + 0.439 * r - 0.368 * g - 0.071 * b;
    if (format === 'NV12') { o[n + c * 2] = u; o[n + c * 2 + 1] = v; } else { o[n + c] = u; o[n + n / 4 + c] = v; }
  }
  return { bytes: new Uint8Array(o), format, w, h, turn, planes: format === 'RGBA' ? [[0, w * 4]] : format === 'NV12' ? [[0, w], [n, w]] : [[0, w], [n, w / 2], [n + n / 4, w / 2]] };
}
const SHIM = `const { parentPort } = require('node:worker_threads'); globalThis.postMessage = m => parentPort.postMessage(m); let onmessage;
parentPort.on('message', data => {
  const i = data.image;
  if (i) data.image = { format: i.format, rotation: i.turn, visibleRect: { width: i.w, height: i.h }, displayWidth: i.turn % 180 ? i.h : i.w, displayHeight: i.turn % 180 ? i.w : i.h, allocationSize: () => i.bytes.length, close() { },
    async copyTo(to) { to.set(i.bytes); return i.planes.map(([offset, stride]) => ({ offset, stride })); } };
  onmessage({ data });
});\n`;
const fast = read(`${AT}olho-rapido.wasm`), module = new WebAssembly.Module(WebAssembly.validate(fast) ? fast : read(`${AT}olho.wasm`)), buf = f => { const b = read(AT + f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const eyes = [0, 1].map(side => {
  const w = new Worker(SHIM + read('web/js/hand-worker.js'), { eval: true }), ask = m => new Promise((ok, no) => { w.once('message', d => (d.error ? no(new Error(d.error)) : ok(d))); w.postMessage(m); });
  return { w, ask, side };
});
const ready = await Promise.all(eyes.map(e => e.ask({ module, eye: new URL('web/js/olho.js', root).href, net: buf('mao.net'), side: e.side })));
let t = 1000;
const see = (image, more = {}) => { t += 33; return Promise.all(eyes.map(e => e.ask({ t, image, other: null, ...more }))); };

const open = scene([0, 3], [0, 0]), shut = scene([0, 3], [7, 7]), mid = h => (h[0][0] + h[5][0] + h[17][0]) / 3;
let first = null;
for (const format of ['RGBA', 'I420', 'NV12']) for (const turn of [0, 90, 180, 270]) {      // as duas mãos juntas, abertas e beliscando
  for (const [what, press] of [[open, false], [shut, true]]) {
    const image = frame(what, format, turn);
    let got;
    for (let i = 0; i < 4; i++) got = await see(image, { lose: !i });
    got.forEach(({ hand }, side) => {
      assert(hand, `${format} girada ${turn}: a mão ${side} não foi lida`);
      assert(Math.abs(mid(hand) - (side ? 0.75 : 0.25)) < 0.15, `${format} ${turn}: a mão ${side} está em ${mid(hand)}`);
      const near = gaps(hand, W / H)[0];
      assert(press ? near < PRESS : near > FREE, `${format} girada ${turn}, mão ${side}: beliscão ${near.toFixed(2)}`);
    });
    first ??= got.map(g => g.hand);
    if (!press) got.forEach((g, s) => g.hand.forEach((p, i) => assert(Math.hypot(p[0] - first[s][i][0], p[1] - first[s][i][1]) < 0.02, `${format} ${turn}: ponto ${i} fora`)));
  }
}
// Uma mão só: o outro lado não a rouba, nem inventa
for (const only of [0, 1]) { const image = frame(scene([only ? null : 0, only ? 3 : null], [0, 0]), 'I420', 0); let got; for (let i = 0; i < 3; i++) got = await see(image, { lose: !i }); assert(got[only].hand && !got[1 - only].hand, `só a mão ${only}`); }
// Velocidade: as duas ao mesmo tempo, já achadas
const image = frame(open, 'I420', 0); await see(image);
const N = 60, start = performance.now(), took = [];
for (let i = 0; i < N; i++) took.push(...(await see(image)).map(d => d.ms));
const each = took.sort((a, b) => a - b)[N], rate = N * 1000 / (performance.now() - start);
await eyes[0].ask({ t: t += 33, image, other: null }); eyes.forEach(e => e.w.postMessage({ tune: true, fine: buf('fina.net') }));
assert((await see(image)).every(d => d.hand), 'com a rede de Libras');
eyes.forEach(e => e.w.terminate());
console.log(`OLHO OK: duas mãos juntas em 3 formatos e 4 giros; ${each.toFixed(1)} ms por mão, ${rate.toFixed(0)} pares por segundo neste computador (aquecido em ${ready.map(r => r.ready.toFixed(0)).join(' e ')} ms)`);
