// O leitor de mãos nativo do Android (#242) lê os mesmos pontos que o da web, em cada formato, giro e tamanho de imagem. Precisa de clang e javac.
//   JSON=caminho.jar node tests/olho_nativo_test.mjs [vezes que a velocidade é medida]
// OUTRO='comando do java de outro processador|pasta da libmao.so' confere também as de 32 bits que vão no aplicativo (android/nativo/lib/armeabi-v7a e x86): com qemu-arm-static e um java armhf, por exemplo
import assert from 'node:assert';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { Olho } from '../web/js/olho.js';
import { gaps, PRESS, FREE } from '../web/js/hands.js';
import { W, H, scene, night, frame } from './maos/cenas.mjs';

const R = new URL('..', import.meta.url).pathname, D = `${R}build/olho`, AT = `${R}web/assets/mao/`, P = 'android/src/br/guitarrero', JAR = process.env.JSON ?? `${process.env.TOOLCHAINS ?? `${process.env.HOME}/toolchains`}/json-20240303.jar`, times = +(process.argv[2] ?? 20);
const ran = (c, ...a) => execFileSync(c, a, { cwd: R, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 }), buf = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const sum = crypto.createHash('sha256').update(fs.readFileSync(`${R}shared/mao/nativo.c`)).update(fs.readFileSync(`${R}android/nativo/mao.c`)).digest('hex');
assert.strictEqual(fs.readFileSync(`${R}android/nativo/mao.sum`, 'utf8').trim(), sum, 'mudou o leitor nativo: rode tools/build_nativo.sh');
fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D, { recursive: true });
ran('tools/build_nativo.sh', 'aqui', D);
ran('javac', '-nowarn', '--release', '17', '-encoding', 'UTF-8', '-cp', JAR, '-d', D, `${P}/Olho.java`, 'tests/android/br/guitarrero/OlhoCheck.java');

/** A mesma cena, menor: cada ponto é o meio dos que caem nele. */
const less = (p, w, h) => {
  const o = Buffer.alloc(w * h * 4, 255), kx = W / w, ky = H / h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let s = 0, n = 0;
    for (let b = Math.floor(y * ky); b < Math.max(Math.floor(y * ky) + 1, (y + 1) * ky - 1e-6); b++) for (let a = Math.floor(x * kx); a < Math.max(Math.floor(x * kx) + 1, (x + 1) * kx - 1e-6); a++) { s += p[(b * W + a) * 4 + c]; n++; }
    o[(y * w + x) * 4 + c] = s / n;
  }
  return o;
};
const shots = [];
for (const [w, h] of [[W, H], [480, 360], [320, 240], [176, 144]]) for (const format of ['I420', 'NV12']) for (const turn of w === W ? [0, 90, 180, 270] : [270]) for (const [cols, press] of [[[0, 0], false], [[3, 3], null], [[7, 7], true]]) {
  const p = scene([0, 3], cols);
  shots.push({ ...frame(w === W ? p : less(p, w, h), format, turn, w, h), press, fresh: !press && press !== null, wide: w / h, name: `${w}x${h} ${format} ${turn}` });
}
for (const [cols, press] of [[[0, 0], false], [[0, 0], null], [[7, 7], true]]) shots.push({ ...frame(night(scene([0, 3], cols)), 'NV12', 0), press, fresh: press === false, wide: W / H, name: 'pouca luz' });
fs.writeFileSync(`${D}/imagens`, Buffer.concat(shots.flatMap(s => {
  const [y, u, v] = s.planes, nv = s.format === 'NV12';
  return [Buffer.from(Int32Array.of(+s.fresh, s.bytes.length, s.w, s.h, s.turn, y[1], u[1], nv ? 2 : 1, u[0], nv ? u[0] + 1 : v[0]).buffer), Buffer.from(s.bytes)];
})));

const fast = fs.readFileSync(`${AT}olho-rapido.wasm`), module = new WebAssembly.Module(WebAssembly.validate(fast) ? fast : fs.readFileSync(`${AT}olho.wasm`)), net = buf(`${AT}mao.net`), eyes = [0, 1].map(() => new Olho(module, net));
const want = shots.flatMap(s => eyes.map((e, side) => { if (s.fresh) e.box = null; e.load({ data: s.bytes, kind: s.format === 'NV12' ? 1 : 0, w: s.w, h: s.h, turn: s.turn, planes: s.planes }); return e.see(side ? 0 : 0.5, side ? 0.5 : 1, null); }));
const speed = go => { const l = Array.from({ length: times }, () => { const t = performance.now(); go(); return performance.now() - t; }).sort((a, b) => a - b); return l[times >> 1] ?? 0; };
const box = eyes[0].box, web = [speed(() => { eyes[0].box = box; eyes[0].see(0.5, 1, null); }), speed(() => { eyes[1].box = null; eyes[1].find(0, 0.001); })];

const say = [];
const other = process.env.OUTRO?.split('|');
for (const width of other ? [4] : ['x64', 'arm64'].includes(process.arch) ? process.arch === 'arm64' ? [4, 2] : [4] : []) {
  const [java, ...first] = other ? other[0].split(' ') : ['java'];
  const got = JSON.parse(ran(java, ...first, `-Djava.library.path=${other ? other[1] : D}`, '-cp', `${D}:${JAR}`, 'br.guitarrero.OlhoCheck', `${AT}mao.net`, `${D}/imagens`, String(times), String(width)).trim().split('\n').at(-1));
  assert.strictEqual(got.width, width, 'o processador não tem as contas de 16 bits');
  let far = 0;
  want.forEach((w, i) => {
    const s = shots[i >> 1], g = got.hands[i], what = `${s.name}, mão ${i % 2}, ${width * 8} bits`;
    assert(w && g, `${what}: ${w ? '' : 'a web'} ${g ? '' : 'o nativo'} não achou a mão`);
    g.forEach((p, k) => { const d = Math.hypot((p[0] - w[k][0]) * s.wide, p[1] - w[k][1]); far = Math.max(far, d); assert(d < 0.012, `${what}: ponto ${k} a ${d.toFixed(4)} da altura da imagem`); });
    const near = gaps(g, s.wide)[0];
    if (s.press !== null) assert(s.press ? near < PRESS : near > FREE, `${what}: beliscão ${near.toFixed(2)}`);
  });
  say.push(`${other ? other[1].split('/').at(-1) : `${width * 8} bits`}: seguir ${got.ms[0].toFixed(1)} ms, procurar ${got.ms[1].toFixed(1)}, imagem da tela ${got.ms[2].toFixed(2)}, as duas mãos juntas ${got.ms[3].toFixed(1)}; ponto mais longe a ${(far * 100).toFixed(2)}% da altura`);
}
console.log(`  ok   leitor de mãos nativo, ${want.length} mãos iguais às da web (WebAssembly: seguir ${web[0].toFixed(1)} ms, procurar ${web[1].toFixed(1)}); ${say.join('; ') || 'este computador não o roda'}`);
