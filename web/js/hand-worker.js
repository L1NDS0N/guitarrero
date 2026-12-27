// Acha as mãos na imagem, fora da tela para o jogo não engasgar: MediaPipe Hand Landmarker (Google, Apache 2.0), até duas mãos, 21 pontos cada.
// Trabalhador clássico, e não módulo: o motor do MediaPipe se carrega com importScripts.
let mark = null;
// O motor conta o que faz pelo canal de erros; só o que é erro continua nele
const cry = console.error;
console.error = (...a) => (/^(INFO|WARNING|[IW]\d{4} )|^\s*$|Graph (successfully|finished)|OpenGL error checking/.test(String(a[0])) ? console.debug : cry)(...a);
/** Sem placa de vídeo de verdade, o caminho da GPU é o processador fazendo as contas dela: lento a ponto de travar o aparelho. */
function plain() {
  const g = new OffscreenCanvas(1, 1).getContext('webgl2'), x = g?.getExtension('WEBGL_debug_renderer_info');
  return !g || /swiftshader|llvmpipe|software|basic render/i.test(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER));
}
async function open({ bundle, loader, wasm, model }, image) {
  const { HandLandmarker } = await import(bundle), bytes = new Uint8Array(model), files = { wasmLoaderPath: loader, wasmBinaryPath: wasm };
  let best = 1e9;
  for (const delegate of plain() ? ['CPU'] : ['GPU', 'CPU']) {                   // qual é mais rápido muda de aparelho para aparelho: mede os dois
    let m = null;
    try {
      m = await HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: bytes.slice(), delegate }, runningMode: 'VIDEO', numHands: 2, canvas: new OffscreenCanvas(1, 1) });
      const took = [], end = performance.now() + 2000;     // placa muito lenta: não insiste
      for (let i = 0; i < 7 && (i < 2 || performance.now() < end); i++) { const t = performance.now(); m.detectForVideo(image, i + 1); took.push(performance.now() - t); }      // os primeiros montam os programas da placa
      const last = took.slice(-4).sort((a, b) => a - b), ms = last[last.length >> 1];
      if (ms < best) { mark?.close(); mark = m; best = ms; } else m.close();
      if (best < 14) break;
    } catch (e) { m?.close(); console.warn(`mão, ${delegate}: ${e.message ?? e}`); }
  }
  if (!mark) throw new Error('motor');
  return Math.round(best);
}
let clock = 100;                                            // o MediaPipe quer horas inteiras e sempre crescentes
onmessage = async ({ data }) => {
  try {
    if (data.files) return postMessage({ ready: await open(data.files, data.image) });
    clock = Math.max(clock + 1, Math.round(data.t));
    const { landmarks } = mark.detectForVideo(data.image, clock);
    postMessage({ t: data.t, hands: landmarks.map(h => h.map(p => [1 - p.x, p.y])) });      // já como no espelho
  } catch (e) { postMessage({ error: String(e?.message ?? e) }); }
  finally { data.image?.close(); }
};
