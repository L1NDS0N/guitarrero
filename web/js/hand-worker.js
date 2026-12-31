// Lê a mão de um lado da imagem, fora da tela para o jogo não engasgar. São dois destes, um por mão (camera.js), cada um com o seu motor (olho.js).
// Trabalhador clássico: no Android ele vem de um endereço blob:, de onde não se importa o vizinho pelo nome.
const KIND = { I420: 0, I420A: 0, NV12: 1, RGBA: 2, RGBX: 2, BGRA: 3, BGRX: 3 };
const OVER = 0.12;                                           // quanto a mão pode passar do meio
let search, eye, side, seen = 0, tried = 0, room = new Uint8Array(0), pen = null;

/** A imagem como a câmera a fez, sem passar pela placa de vídeo; se o navegador não a entrega assim, desenhada. */
async function pixels(f) {
  const kind = KIND[f.format], turn = f.rotation ?? 0;
  if (kind !== undefined && !pen && !f.flip) {
    const { width: w, height: h } = f.visibleRect, size = f.allocationSize();
    if ((turn % 180 ? h > w : w > h) === f.displayWidth > f.displayHeight) {
      if (room.length !== size) room = new Uint8Array(size);
      const planes = await f.copyTo(room).catch(() => null);
      if (planes) return { data: room, kind, w, h, turn, planes: planes.map(p => [p.offset, p.stride]) };
    }
  }
  const W = f.displayWidth ?? f.width, H = f.displayHeight ?? f.height, k = Math.min(1, 480 / Math.max(W, H)), w = Math.round(W * k), h = Math.round(H * k);
  if (pen?.canvas.width !== w || pen.canvas.height !== h) pen = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  pen.drawImage(f, 0, 0, w, h);
  return { data: new Uint8Array(pen.getImageData(0, 0, w, h).data.buffer), kind: 2, w, h, turn: 0, planes: [[0, w * 4]] };
}
const flip = p => p && p.map(([x, y]) => [1 - x, y]);        // na tela é um espelho

onmessage = async ({ data }) => {
  try {
    if (data.module) {
      const { Olho, search: when } = await import(data.eye);
      search = when;
      eye = new Olho(data.module, data.net); side = data.side;
      if (data.fine) eye.use('fina', data.fine);
      eye.load({ data: new Uint8Array(64 * 64 * 4), kind: 2, w: 64, h: 64, turn: 0, planes: [[0, 256]] });
      let ms = 0;
      for (let i = 0; i < 4; i++) { eye.find(); const t = performance.now(); eye.points({ x: 32, y: 32, size: 64, angle: 0 }); ms = performance.now() - t; }      // aquece
      return postMessage({ ready: ms });
    }
    if ('tune' in data) return eye.use(data.tune ? 'fina' : 'leve', data.fine);
    const { t, image, other, whole } = data, from = whole || side ? 0 : 0.5, to = whole ? 1 : from + 0.5, start = performance.now();
    if (data.lose) eye.box = null;
    seen ||= t;
    const go = search(t, seen, tried);
    if (!eye.box && !go) return postMessage({ t, hand: null });
    if (!eye.box) tried = t;
    const hunt = !eye.box, form = image.format ?? 'desenhada', pic = await pixels(image), pix = performance.now() - start;
    eye.load(pic);
    let p = eye.see(from, to, flip(other), go);
    const x = p && (p[0][0] + p[5][0] + p[17][0]) / 3;
    if (p && (x < from - OVER || x > to + OVER)) p = eye.box = null;      // foi para o outro lado: agora é da outra
    if (p) seen = t;
    postMessage({ t, hand: flip(p), ms: performance.now() - start, pix, hunt, form });
  } catch (e) { postMessage({ error: String(e?.message ?? e) }); }
  finally { data.image?.close(); }
};
