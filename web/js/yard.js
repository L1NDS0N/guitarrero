// O quintal é o cenário do PS1 (src/scene.c) em WebAssembly: ele diz onde fica cada figura e a placa de vídeo pinta
// com os desenhos em alta. Sem WebGL 2, o próprio WebAssembly pinta como no console, em 240 linhas.
// A largura acompanha a tela: 683 pontos em 16:9, mais em celular comprido, até a cortina. Ver shared/cena.
import { W, H, side, tall, sheet, atlas, cut, small, detail, setDetail } from './art.js';
import { PARTS } from './band.js';

const SH = 240, TICK = 1000 / 60, MAXP = 3000;
const SMALL = 0.92, DOWN = 84, SKY = [2, 3, 14];         // tela em pé: o quintal de sempre atrás do começo da esteira, um pouco menor; o céu por cima (OVER), o breu por baixo
let sw = 0, cena, view, back, image, gl, main, wood, uvs, last = 0, owed = 0, cost = 0;

const VS = `#version 300 es
in vec2 pos; in vec2 uv; in vec4 tone; in float deep; uniform vec2 size; out vec2 t; out vec4 k;
void main() { t = uv; k = tone; gl_Position = vec4((pos / size * 2. - 1.) * vec2(1, -1) * deep, 0, deep); }`;
// tone.a: 1 cobre, 0 soma, .5 meio a meio. O ruído de meio tom evita faixas no céu; nos perfis leves ele sai, porque a conta pesa em cada ponto.
const FS = grain => `#version 300 es
precision mediump float; precision highp int; in highp vec2 t; in vec4 k; uniform sampler2D art; out vec4 o;
void main() { vec4 c = texture(art, t); ${grain ? 'float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - .5;' : 'const float n = 0.;'}
  o = vec4(c.rgb * k.rgb + n * c.a * k.a / 170., c.a * k.a); }`;

function texture(img, repeat) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  if (repeat) {
    const far = gl.getExtension('EXT_texture_filter_anisotropic');
    if (far) gl.texParameterf(gl.TEXTURE_2D, far.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  } else {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);          // a folga entre os desenhos só cobre duas reduções
    for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE);
  }
  return t;
}

function setupGL() {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS(detail < 2)]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const size = gl.getUniformLocation(prog, 'size'), at = n => gl.getAttribLocation(prog, n);
  // Um conjunto de vértices para o cenário (8 números: x, y, u, v, cor) e outro para a madeira (mais a distância)
  const mesh = (floats, deep, quads) => {
    const vao = gl.createVertexArray(), buf = gl.createBuffer(), idx = new Uint16Array(quads * 6), b = floats * 4;
    for (let i = 0; i < quads; i++) idx.set([0, 1, 2, 1, 3, 2].map(j => i * 4 + j), i * 6);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, quads * 4 * b, gl.DYNAMIC_DRAW);
    [['pos', 2, 0], ['uv', 2, 8], ['tone', 4, 16]].forEach(([n, k, o]) => { gl.enableVertexAttribArray(at(n)); gl.vertexAttribPointer(at(n), k, gl.FLOAT, false, b, o); });
    if (deep) { gl.enableVertexAttribArray(at('deep')); gl.vertexAttribPointer(at('deep'), 1, gl.FLOAT, false, b, 32); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    return { vao, buf };
  };
  main = { ...mesh(8, false, MAXP), tex: texture(sheet), size };
  wood = { ...mesh(9, true, 5), tex: texture(cut('DECK'), true) };
  gl.vertexAttrib1f(at('deep'), 1);
  if (fair) { fair = null; there = 0; cena.venue(0); venue(place); }
}

// O lugar da festa: a Feira e a Encruzilhada têm folha própria (tools/feira.py e encruzilhada.py), que só vem quando o lugar é escolhido. Sem placa de vídeo, ou sem a folha, a cena fica no quintal.
export const PLACES = ['Quintal', 'Feira', 'Encruzilhada'];
const SHEETS = [null, 'feira', 'encruzilhada'], OVER = [SKY, [50, 48, 83], [44, 45, 88]];      // a folha de cada um, e a cor do céu lá no alto, para a tela em pé
let place = 0, fair = null, there = 0, inside = false;                       // there: de que lugar é a folha aberta
export async function venue(n) {
  place = n;
  if (!gl) return;
  if (n && there !== n) try {
    const img = new Image();
    img.src = `assets/${SHEETS[n]}.webp`;
    await img.decode();
    if (place === n && there !== n) { if (fair) gl.deleteTexture(fair); fair = texture(img); there = n; }      // quem trocou de ideia no caminho não fica com a folha errada
  } catch (e) { console.warn(SHEETS[n], e); }
  cena.venue(place && there === place && !inside ? place : 0);
  if (!place && fair) { gl.deleteTexture(fair); fair = null; there = 0; }
  owed = Math.max(1, owed);
}

// Há placa de vídeo? force: usa a placa mesmo quando o navegador só tem uma de mentira, feita em software e lenta (nas fotos dos testes)
export function gpu(canvas, force) {
  forced = force;
  gl = context(canvas);
  if (!gl) small();
  return !!gl;
}
let forced = false;
function context(canvas) {
  const g = canvas.getContext('webgl2', { alpha: false, antialias: !detail, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !forced });
  if (!g || g.getParameter(g.MAX_TEXTURE_SIZE) < 4096) return null;
  const info = !forced && g.getExtension('WEBGL_debug_renderer_info');
  return !forced && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER)) ? null : g;
}
/** Troca o perfil gráfico. A suavização das beiradas só se escolhe ao criar a tela, por isso o quintal ganha uma nova. */
export function regraph(d) {
  if (d === detail) return;
  setDetail(d);
  if (!main) return;
  const old = gl, was = old.canvas, now = was.cloneNode(), g = context(now);
  if (!g) return;                                           // sem outra tela, segue com a que já está aí
  gl = g;
  setupGL();
  guard(now);
  owed = 6;
  was.replaceWith(now);
  old.getExtension('WEBGL_lose_context')?.loseContext();
}
function guard(canvas) {                                    // celular que troca de aplicativo perde a placa e devolve depois
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { if (gl.canvas === canvas) setupGL(); });
}

export async function loadYard(canvas) {
  const get = f => fetch(`assets/${f}`).then(r => r.arrayBuffer());
  const [code, pak] = await Promise.all([get('cena.wasm'), gl ? null : get('TEX.PAK')]);      // as texturas do disco só servem a quem pinta como ele
  cena = (await WebAssembly.instantiate(code)).instance.exports;
  if (pak) new Uint8Array(cena.memory.buffer).set(new Uint8Array(pak), cena.pak_at());
  cena.init();
  if (gl) {
    uvs = new Float32Array(cena.memory.buffer, cena.rect_at(), (atlas.ids.length + 1) * 4);
    [...atlas.ids, 'WHITE'].forEach((n, i) => { const p = atlas.pos[n]; if (p) uvs.set([p[0] / atlas.w, p[1] / atlas.h, p[2] / atlas.w, p[3] / atlas.h], i * 4); });
    setupGL();
    guard(canvas);
    return;
  }
  canvas.remove();
  back = new OffscreenCanvas(683, SH);
  view = back.getContext('2d', { alpha: false });
}
function widen(w) {
  sw = w;
  cena.width(w);
  if (gl) return;
  back.width = w;
  image = new ImageData(new Uint8ClampedArray(cena.memory.buffer, cena.out_at(), w * SH * 4), w, SH);
}

// s: {beat, mult, star, scared, menu, fail, solo, sing, lead, voice, lamp, near, fire}; voice: a abertura da boca (gape em acts.js); near e gaze: o quanto a câmera chega perto, e de quê (lens.js); fire: a cor que as luas dão à fogueira (moons.js)
export function drawYard(c, t, s) {
  owed = Math.min(6, owed + Math.max(0, t - last) / TICK);
  last = t;
  const wide = Math.round(683 * (1 + 2 * side() / W)), up = tall(), at = up ? [(W - 640 * SMALL) / 2, DOWN, 640 * SMALL, 360 * SMALL] : [-side(), 0, W + 2 * side(), H];
  if (wide !== sw) { widen(wide); owed = Math.max(1, owed); }
  const every = Math.max(cost > 7 ? 2 : 1, [1, 1, 2, 3][detail]);      // aparelho lento ou perfil leve: o cenário a 30 ou 20 por segundo, as notas a 60
  if (owed >= every - 0.2) {
    const dt = Math.max(1, Math.round(owed)), t0 = performance.now();
    owed -= dt;
    cena.closeup(4096 + (s.near ?? 0)); cena.gaze(s.gaze ?? 0); cena.flame(s.fire ?? 0);
    cena.draw(dt, s.fail ? 0 : s.mult, Math.round(s.beat * 4096) & 0xffffff, !!s.star | !!s.scared << 1 | !s.menu << 2 | !!s.fail << 3 | !!s.solo << 4 | !!s.sing << 5 | !!s.menu << 6 | !!s.lead << 7 | (s.voice ?? -1) + 1 << 8, s.lamp ?? 0);
    if (gl) {
      main.n = cena.list(); main.fair = cena.fair();         // as primeiras figuras são da folha do lugar
      gl.bindBuffer(gl.ARRAY_BUFFER, main.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(cena.memory.buffer, cena.vtx_at(), main.n * 32));
    } else { cena.paint(); view.putImageData(image, 0, 0); }
    cost += (performance.now() - t0 - cost) / 30;
  }
  if (!gl) {
    if (up) { c.fillStyle = `rgb(${SKY})`; c.fillRect(0, 0, W, H); }
    c.drawImage(back, ...at);
    if (!up) return;
    const g = c.createLinearGradient(0, at[1] + at[3] - 90, 0, at[1] + at[3]);
    g.addColorStop(0, 'rgba(9,7,9,0)'); g.addColorStop(1, 'rgb(9,7,9)');
    c.fillStyle = g; c.fillRect(0, at[1] + at[3] - 90, W, H);
    return;
  }
  const dot = gl.drawingBufferWidth / (W + 2 * side());
  if (up) { gl.clearColor(...(main.fair && fair ? OVER[there] : SKY).map(v => v / 255), 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  if (up) gl.viewport(Math.round(at[0] * dot), Math.round((H - at[1] - at[3]) * dot), Math.round(at[2] * dot), Math.round(at[3] * dot));
  else gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.uniform2f(main.size, sw, SH);
  gl.bindVertexArray(main.vao);
  if (main.fair && fair) { gl.bindTexture(gl.TEXTURE_2D, fair); gl.drawElements(gl.TRIANGLES, main.fair * 6, gl.UNSIGNED_SHORT, 0); }
  gl.bindTexture(gl.TEXTURE_2D, main.tex);
  gl.drawElements(gl.TRIANGLES, (main.n - main.fair) * 6, gl.UNSIGNED_SHORT, main.fair * 12);
  if (!up) return;
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  night(at[1] + at[3] - 90, at[1] + at[3]);
}
/** Embaixo do quintal, na tela em pé: o breu do chão, que começa em from e fecha em to. */
function night(from, to) {
  const [x, y, w, h] = atlas.pos.WHITE, u = (x + w / 2) / atlas.w, v = (y + h / 2) / atlas.h, d = new Float32Array(72);      // um ponto branco do atlas, para pintar cor pura
  [[from, 0], [to, 1], [to, 1], [H, 1]].forEach(([y0, k], i) => { for (const j of [0, 1]) d.set([j * W, y0, u, v, k * 9 / 255, k * 7 / 255, k * 9 / 255, k, 1], (i * 2 + j) * 9); });
  gl.uniform2f(main.size, W, H);
  gl.bindVertexArray(wood.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, wood.buf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
  gl.drawElements(gl.TRIANGLES, 12, gl.UNSIGNED_SHORT, 0);
}

// Tábuas da esteira e os dois trilhos, em perspectiva de verdade. at(x, z, altura) -> ponto na tela; falso sem WebGL.
export const RAIL = [13, 7];                                // largura e altura do trilho
export function drawWood(at, half, near, far, v) {
  if (!gl) return false;
  const d = new Float32Array(180), e = half + RAIL[0], h = RAIL[1];      // [x, altura, x, altura, u, u, luz]: tábua, lado de dentro e topo de cada trilho
  [[-half, 0, half, 0, 0.002, 0.873, 1], [-half, h, -half, 0, 0.92, 0.88, 0.4], [half, 0, half, h, 0.88, 0.92, 0.55], [-e, h, -half, h, 0.88, 0.995, 1], [half, h, e, h, 0.88, 0.995, 1]].forEach(([x0, h0, x1, h1, u0, u1, k], i) => {
    [[x0, far, u0, h0], [x1, far, u1, h1], [x0, near, u0, h0], [x1, near, u1, h1]].forEach(([x, z, u, y], j) => { const [px, py] = at(x, z, y); d.set([px + side(), py, u, v(z), k, k, k, 1, z], (i * 4 + j) * 9); });
  });
  gl.uniform2f(main.size, W + 2 * side(), H);
  gl.bindVertexArray(wood.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, wood.buf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
  gl.bindTexture(gl.TEXTURE_2D, wood.tex);
  gl.drawElements(gl.TRIANGLES, 30, gl.UNSIGNED_SHORT, 0);
  return true;
}
export const yardCost = () => cost;
export const yardGL = () => !!gl;

// Quem vai para o microfone: o músico do instrumento (os nomes de PARTS). calm: já no lugar, sem ir aos pulinhos. Vale até a próxima chamada.
export const front = (part, calm) => cena.lead(Math.max(0, Object.keys(PARTS).indexOf(part)), calm ? 1 : 0);

// Os dois músicos da sala de duas pessoas (duo.js): 0 o daqui, 1 o da outra pessoa. tags: onde pendurar o nome de cada um
export const duet = {
  pair: (mine, other, seat, duel) => cena.pair(...[mine, other].map(p => Math.max(0, Object.keys(PARTS).indexOf(p))), seat, duel ? 1 : 0),
  mood: (k, bits) => cena.mood(k, bits),
  cast: (k, power) => cena.cast(k, power),
  tags: () => { const [ax, ay, bx, by] = new Float32Array(cena.memory.buffer, cena.tag_at(), 4); return [[ax, ay], [bx, by]].map(([x, y]) => [x * across() - side(), y * down]); },
};

// Quem está onde (shared/cena/web.c), na medida da tela de W x H: o número é o lugar do nome em shared/quintal.json
const across = () => (W + 2 * side()) / (sw || 683), down = H / SH;
export const crowd = {
  at: (x, y) => cena.who_at(Math.round((x + side()) / across()), Math.round(y / down)),
  glow: who => cena.glow(who),
  ring(on) { cena.ring(on ? 1 : 0); inside = on; cena.venue(!on && place && there === place ? place : 0); },      // a roda de conversa (#251): sempre no quintal, só com quem entrou
  guest: (seat, face, bits, now) => cena.guest(seat, face, bits, now ? 1 : 0),      // face: o rosto, na ordem de nomes.json, ou -1; bits: 1 fala, 2 pensa
  poke: (who, near) => cena.poke(who, near),                  // near: 0 a câmera fica parada, 1 chega perto, 2 chega perto e põe no meio
  box(who) {                                                // [x, y, largura, altura]; null: não está na tela
    const [x, y, w, h] = new Float32Array(cena.memory.buffer, cena.box_at() + who * 16, 4);
    return w > 0 ? [x * across() - side(), y * down, w * across(), h * down] : null;
  },
};
