// Memes da sala: o que passa entre os aparelhos e a vez de tocar, sem tela nem som. Igual a Memes.java, conferido por tests/memes_test.mjs.
// Vai só título e nome do arquivo; cada aparelho toca direto do MyInstants.
export const SITE = 'https://www.myinstants.com', EVERY = 5000, MOST = 8000, SLOW = 10000, WAITING = 3, KEPT = 30;       // ms entre um e outro da mesma pessoa; de som; esperando o site; na fila; em cada lista
const FILE = /^[\p{L}\p{N}\p{M} _().,+&!@=~-]{1,116}\.mp3$/u;

/** O recado de quem mandou, conferido, ou null: só nome de arquivo da pasta de sons, nunca endereço. Igual a server/memes.js. */
export function clean(m) {
  if (!m || typeof m.f !== 'string' || typeof m.title !== 'string' || !FILE.test(m.f) || m.f.includes('..')) return null;
  const title = [...m.title.replace(/[\p{Cf}\p{Cs}]/gu, '').replace(/[\p{Z}\p{Cc}]+/gu, ' ').trim()].slice(0, 60).join('').trim();
  return title ? { f: m.f, title } : null;
}
export const url = f => `${SITE}/media/sounds/${encodeURIComponent(f)}`;

/** Um a cada EVERY ms por pessoa; quem recebe confere de novo, com folga para a variação da rede. */
export class Pace {
  constructor() { this.last = new Map(); }
  wait(who, t) { return Math.max(0, EVERY - (t - (this.last.get(who) ?? -EVERY))); }
  pass(who, t, slack = 500) { if (this.wait(who, t) > slack) return false; this.last.set(who, t); return true; }
}

/** Um som de cada vez, até MOST ms; os outros esperam, e com WAITING na fila o que chega se perde. now: o da vez, ou null. */
export class Line {
  constructor() { this.wait = []; this.now = null; this.on = null; this.from = 0; }
  push(m, t) { if (this.wait.length >= WAITING) return false; this.wait.push(m); if (!this.now) this.next(t); return true; }
  next(t) { this.now = this.wait.shift() ?? null; this.on = null; this.from = t; }
  /** O som começou a sair. */
  live(t) { this.on ??= t; }
  step(t) { if (this.now && (this.on === null ? t - this.from >= SLOW : t - this.on >= MOST)) this.next(t); }
  stop() { this.wait = []; this.now = null; }
}

/** Favoritos e recentes: o mais novo na frente, sem repetir. */
export const put = (list, m) => [m, ...list.filter(o => o.f !== m.f)].slice(0, KEPT);
/** O que veio guardado; o que não presta fica de fora. */
export const kept = l => (Array.isArray(l) ? l.map(clean).filter(Boolean).slice(0, KEPT) : []);
/** Os três da partida: favoritos, depois recentes, depois os em alta. */
export const quick = (...lists) => lists.flat().filter((m, i, l) => l.findIndex(o => o.f === m.f) === i).slice(0, 3);
