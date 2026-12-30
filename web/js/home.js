// O Início (#192): a barra de madeira com os destinos, Continuar de onde parou e os atalhos. Igual a Home.java; as contas, por tests/home_test.mjs.
import * as perfil from './perfil.js';

/** O rosto que faz de capa: sempre o mesmo para a mesma música, tirado do id dela, sem guardar nada. Sem artista, o rádio. */
export function faceOf(id, artist, n) {                       // n: quantos rostos há na folha; o último é o rádio
  if (!artist) return n - 1;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h, 31) + id.charCodeAt(i) | 0;
  return (h >>> 0) % (n - 1);
}
/** A música de Continuar: a última tocada que ainda está aqui; sem nenhuma, a primeira da lista. */
export function resume(last, ids) {
  for (const id of last) { const i = ids.indexOf(id); if (i >= 0) return [i, true]; }
  return [ids.length ? 0 : -1, false];
}

const $ = s => document.querySelector(s);
/** Os desenhos da barra e dos atalhos, tirados das folhas que o jogo já tem. pieces: as peças de vida.webp, na ordem. */
export function dressIcons(pieces) {
  document.querySelectorAll('[data-rosto]').forEach(e => perfil.wear(e, e.dataset.rosto));
  document.querySelectorAll('[data-peca]').forEach(e => {
    const i = pieces.indexOf(e.dataset.peca);
    e.classList.add('peca'); e.style.backgroundPosition = `${i % 6 * 20}% ${Math.floor(i / 6) * 25 + (e.dataset.peca === 'medalha' ? 5 : 0)}%`;
  });
}
let shown = null;
/** Põe a música no papel de Continuar. how: a linha com dificuldade, cordas e instrumento; picture(id): a capa que veio no arquivo. */
export function drawHome(s, again, how, stars, said, picture) {
  const box = $('#seguir-capa');
  $('#continuar').hidden = !s;
  if (!s) return;
  $('#seguir-titulo').textContent = again ? 'Continuar' : 'Comece por esta';
  $('#seguir-nome').textContent = s.title; $('#seguir-como').textContent = how;
  $('#seguir').setAttribute('aria-label', `Tocar ${s.title}, ${how}`);
  $('#seguir-estrelas').textContent = '★'.repeat(stars) + (stars ? '☆'.repeat(5 - stars) : '');
  $('#seguir-estrelas').setAttribute('aria-label', stars ? `${stars} de 5 estrelas` : '');
  if (said !== null) $('#dica').textContent = said;
  if (shown === s.id) return;
  shown = s.id;
  const names = perfil.faces();
  box.style.backgroundImage = ''; box.className = '';
  perfil.wear(box, names[faceOf(s.id, s.artist, names.length)]);
  if (s.own) picture(s.id).then(url => { if (url && shown === s.id) { box.className = 'capa'; box.style.backgroundImage = `url(${url})`; box.style.backgroundPosition = ''; } });
}
