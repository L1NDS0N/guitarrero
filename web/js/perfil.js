// Nome e rosto de quem joga em rede: o sorteio de shared/nomes.json e a folha de tools/retratos.py. Igual a Names.java.
export const MAX = 20;                                   // letras do nome, aqui, no servidor e na sala da Wi-Fi
const COLS = 5;
let all = { retratos: [], ele: [], ela: [], jeitos: [] }, img;
export const setNames = n => { all = n; };
export const faces = () => all.retratos.map(r => r[0]);
/** Rosto desconhecido, de um aplicativo mais novo ou de quem não manda, vira o primeiro. */
const at = pic => Math.max(0, all.retratos.findIndex(r => r[0] === pic));
export const label = pic => all.retratos[at(pic)]?.[1] ?? '';
const dice = n => Math.random() * n | 0;

/** Como o servidor deixa o nome. */
export const clean = s => s.normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, MAX).trim();
/** Nome sorteado, diferente de now, e o rosto que combina com ele. */
export function draw(now = '') {
  for (;;) {
    const g = dice(2), l = g ? all.ela : all.ele, who = l[dice(l.length)], name = `${who} ${all.jeitos[dice(all.jeitos.length)][g]}`;
    if (name.length <= MAX && name !== now) return { name, pic: (all.retratos.find(r => r[1].startsWith(who)) ?? all.retratos[dice(all.retratos.length)])[0] };
  }
}
/** Nomes iguais na sala: quem chegou depois aparece com número. Só na tela; o servidor guarda o nome puro. */
export const shown = (players, i) => {
  const n = players.slice(0, i).filter(p => p.name === players[i].name).length;
  return players[i].name + (n ? ` ${n + 1}` : '');
};

/** Veste um elemento com o rosto; o tamanho vem do CSS. */
export function wear(el, pic) {
  const i = at(pic), rows = Math.ceil(all.retratos.length / COLS);
  el.classList.add('rosto');
  el.style.backgroundPosition = `${i % COLS * 100 / (COLS - 1)}% ${Math.floor(i / COLS) * 100 / (rows - 1)}%`;
  return el;
}
/** O mesmo rosto, na tela do jogo. A folha é buscada no primeiro uso; até chegar, nada aparece. */
export function face(c, pic, x, y, size) {
  if (!img) { img = new Image(); img.src = 'assets/retratos.webp'; }
  if (!img.naturalWidth) return;
  const i = at(pic), s = img.naturalWidth / COLS;
  c.drawImage(img, i % COLS * s, Math.floor(i / COLS) * s, s, s, x, y, size, size);
}
