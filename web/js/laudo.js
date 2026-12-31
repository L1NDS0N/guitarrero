// Os registros escondidos dos gestos (#263): cinco toques no título da tela, e um botão copia tudo. Só números do leitor: nada de conta, nome, música ou imagem, e nada sai do aparelho sozinho.
// O Android mostra a mesma tela, na página, e manda em base o que só ele sabe: o aparelho e a última partida (Eyes.report, no mesmo formato).
import { FPS, SIZES } from './eye.js';
import { lagOf } from './air.js';
const one = v => Math.round(v * 10) / 10, two = v => Math.round(v * 100) / 100, part = (n, all) => `${all ? Math.round(n * 100 / all) : 0}%`;
/** O que se conta de cada mão. n: leituras; seen: com mão; ms, pix e trip somam o tempo de quem já a seguia: ler, preparar a imagem e a volta inteira; hunts e huntMs, o de procurar. */
export const tally = () => ({ n: 0, seen: 0, ms: 0, pix: 0, trip: 0, follows: 0, hunts: 0, huntMs: 0 });
export function count(c, { hand, ms, pix, hunt }, trip) {
  c.n++; if (hand) c.seen++;
  if (!(ms > 0)) return;                                     // sem mão e fora da hora de procurar: a imagem nem foi lida
  if (hunt) { c.hunts++; c.huntMs += ms; } else { c.follows++; c.ms += ms; c.pix += pix; c.trip += trip; }
}
const side = (e, k) => { const c = e.tally, f = c.follows || 1; return ` mão ${k + 1}: ${one(e.rate)}/s; seguir ${one(c.ms / f)} ms (imagem ${one(c.pix / f)}), volta ${one(c.trip / f)}; procurar ${one(c.huntMs / (c.hunts || 1))} ms, ${c.hunts}x; vista em ${part(c.seen, c.n)} de ${c.n}`; };
/** Até onde o reconhecimento do braço chegou (Arm.told). */
export function armLine(a) {
  const c = a.told, all = c.none + c.one + c.two;
  return ` braço: nenhuma mão ${part(c.none, all)}, uma ${part(c.one, all)}, duas ${part(c.two, all)}; ponta mais perto ${c.near < 99 ? two(c.near) : 'não medida'}; tremor ${c.still < 9 ? two(c.still) : 'não medido'}; aprendeu ${c.learned}x; toques ${c.hits}; agora ${a.known ? a.rested ? 'pousado' : 'com a aula' : 'sem jeito aprendido'}`;
}
export function report(m, base = 'No navegador\n' + (globalThis.navigator?.userAgent ?? '') + `\n${globalThis.navigator?.hardwareConcurrency ?? '?'} núcleos`) {
  const c = m.camera, v = c.video, l = [`GUITARRÊRO, registros dos gestos`, base, `jeito ${m.mode}, ${m.lanes} cores; câmera pedida ${FPS[c.eye[0]] || 'auto'}/s ${SIZES[c.eye[1]].join('x')}; tempo ${m.fix} ms`];
  if (v) l.push(`ajuste, na página: câmera ${v.videoWidth}x${v.videoHeight} a ${one(c.fps)}/s${c.format ? ` ${c.format}` : ''}; espera ${c.ages.length ? lagOf(c.ages, m.fix) : '?'} ms`, ...c.eyes.map(side)); else l.push('ajuste, na página: câmera desligada');
  if (m.arm) l.push(armLine(m.hands));
  return l.join('\n');
}
