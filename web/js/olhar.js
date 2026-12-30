// Tela "Câmera dos gestos", em Opções (#242): fps, resolução e tamanho da câmera, com a imagem e a velocidade medidas ali. Igual a EyeScreen.java; os textos são de eye.js.
import { FPS, NAMES, TITLES, HELP } from './eye.js';
import { mold } from './maos.js';
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; if (tag === 'button') e.type = 'button'; return e; };
const W = 226, H = 127, K = 2;                               // a imagem, na medida da tela do Android, e pontos por medida

/** home: maos(), eye() os perfis de agora, set(perfis), closed(). Devolve open(). */
export function olhar(box, home) {
  const view = el('canvas'), c = view.getContext('2d'), say = el('p'), go = el('button', 'Ligar a câmera', 'principal'), exit = el('button', '', 'icone fechar'), rows = [];
  view.width = 256 * K; view.height = 182 * K; view.setAttribute('role', 'img'); view.setAttribute('aria-label', 'Sua mão na câmera');
  say.setAttribute('role', 'status'); exit.setAttribute('aria-label', 'Fechar'); exit.append(el('i')); exit.onclick = () => box.close();
  const title = el('h2', 'Câmera dos gestos'), frame = el('div', '', 'moldura'), left = el('section'), right = el('section');
  title.id = 'olhar-titulo';
  frame.append(view, go); left.append(frame, say);
  TITLES.forEach((name, i) => {
    const head = el('h3', name), group = el('div', '', 'opcoes'), help = el('p');
    group.setAttribute('role', 'group'); group.setAttribute('aria-label', name);
    group.append(...NAMES[i].map((n, v) => { const b = el('button', n); b.onclick = () => { const e = home.eye().slice(); e[i] = v; home.set(e); draw(); }; return b; }));
    rows.push([group, help]); right.append(head, group, help);
  });
  box.append(exit, title, left, right);

  function draw() {
    const eye = home.eye();
    rows.forEach(([group, help], i) => { [...group.children].forEach((b, v) => b.setAttribute('aria-pressed', v === eye[i])); help.textContent = HELP[i][i ? eye[i] : Math.min(1, eye[0])]; });
  }
  /** A velocidade e o que a segura, quando não é o que se escolheu. */
  function pace(cam, late) {
    const want = FPS[home.eye()[0]], l = [`Câmera: ${Math.round(cam.fps)} imagens por segundo.`, cam.rate > 0 ? `Leitura: ${Math.round(cam.rate)} por segundo, ${cam.cost} ms cada. Atraso: ${late} ms, já descontado.` : 'Mostre as mãos para medir a leitura.'];
    if (want && cam.fps > 1 && cam.fps < want * 0.8) l.push(`Aqui a câmera só faz ${Math.round(cam.fps)} por segundo. Mais luz no ambiente pode ajudar.`);
    else if (want && cam.rate > 0 && cam.rate < Math.min(want, cam.fps) * 0.75) l.push(`O aparelho não lê ${want} por segundo. Um número menor fica mais firme.`);
    return l.join(' ');
  }
  let told = 0, pic = null;
  function paint(now) {
    if (!box.open) return;
    const maos = home.maos(), cam = maos.camera;
    c.setTransform(K, 0, 0, K, 0, 0); c.clearRect(0, 0, 256, 182); c.fillStyle = '#0b0a18'; c.fillRect(15, 41, W, H);
    if (maos.live) { pic ??= Object.assign(document.createElement('canvas'), { width: W * K, height: H * K }); maos.frame(pic.getContext('2d'), W * K, H * K); c.drawImage(pic, 15, 41, W, H); }
    mold(c, 15, 41, W, H);
    go.hidden = maos.live || maos.name === 'abrindo';
    if (now > told) { told = now + 500; say.textContent = maos.live ? pace(cam, Math.round(cam.ages.slice(-60).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(60, cam.ages.length)))) : tried ? maos.say.textContent : 'Ligue para ver a velocidade neste aparelho. A imagem fica aqui: nada é gravado nem enviado.'; }
    requestAnimationFrame(paint);
  }
  let tried = false;
  go.onclick = () => { tried = true; told = 0; home.maos().start(true); };
  box.addEventListener('close', () => home.closed());
  return () => { tried = false; told = 0; draw(); box.showModal(); requestAnimationFrame(paint); };
}
