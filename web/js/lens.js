// A câmera do quintal na partida: quando ela chega perto, e de quê. Só contas; quem mexe a lente é shared/cena/web.c (closeup e gaze). Igual a Lens.java.
export const NEAR = 1024;                                   // o mais perto, em 1/4096: 1,25x
const IN = 2400, OUT = 1800, LEAST = 4000, SLACK = 250;     // ms: ir, voltar, a menor cena, e o quanto um trecho pode começar antes ou depois do compasso

export const CAMS = ['Parada', 'Automática', 'No músico', 'Na fogueira'];      // a escolha em Opções (cam); as duas últimas ficam num plano só
/** Os planos fechados, [de, até, de quê] em ms; de quê: 0 quem está no microfone, 1 a fogueira. Os solos e os solos vocais, sempre de virada a virada de compasso: dois quase juntos viram um; o curto demais não vale a viagem.
 *  E a fogueira, nos compassos antes de cada refrão (climax), para a cena abrir na hora em que ele entra; perto de um solo, não. */
export function shots(chart, leads) {
  const turns = chart.bars.filter(b => b >= 0 && b < chart.beats.length).map(b => chart.beats[b]), out = [];
  const turn = ms => turns.find(t => t >= ms - SLACK) ?? 1e9;
  for (const [a, b] of [...chart.solos ?? [], ...leads].map(([a, b]) => [turn(a), turn(b)]).sort((p, q) => p[0] - q[0] || p[1] - q[1])) {
    const last = out[out.length - 1];
    if (last && a - last[1] < LEAST) last[1] = Math.max(last[1], b); else out.push([a, b]);
  }
  const all = out.filter(([a, b]) => b - a >= LEAST).map(s => [...s, 0]), starts = (chart.climax ?? []).map(c => turn(c[0])).filter(b => b < 1e9);
  for (const b of starts) {
    const a = turns.filter(t => t <= b - LEAST).pop();
    if (a !== undefined && all.every(([x, y]) => a - y >= LEAST || x - b >= LEAST)) all.push([a, b, 1]);
  }
  return all.sort((p, q) => p[0] - q[0]);
}
const soft = v => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
/** Quanto perto agora, de 0 a NEAR. Só depende da hora da música: pausar e voltar cai no mesmo lugar. */
export function reach(list, now) {
  let k = 0;
  for (const [a, b] of list) k = Math.max(k, soft((now - a) / IN) * (1 - soft((now - b) / OUT)));
  return Math.round(k * NEAR);
}
/** O que a lente mostra agora, para a cena: quanto perto (near) e de quê (gaze). cam: a escolha da pessoa, em CAMS; também vale o ligado e desligado de antes. */
export function view(cam, list, now) {
  const how = Number(cam);
  if (how > 1) return { near: NEAR, gaze: how - 2 };
  return how ? { near: reach(list, now), gaze: list.filter(s => s[0] <= now).pop()?.[2] ?? 0 } : { near: 0, gaze: 0 };
}
