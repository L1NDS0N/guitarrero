// A câmera do quintal na partida: quando ela chega perto de quem está no microfone. Só contas; quem mexe a lente é shared/cena/web.c (closeup). Igual a Lens.java.
export const NEAR = 1024;                                   // o mais perto, em 1/4096: 1,25x
const IN = 2400, OUT = 1800, LEAST = 4000, SLACK = 250;     // ms: ir, voltar, a menor cena, e o quanto um trecho pode começar antes ou depois do compasso

/** Os planos fechados, [de, até] em ms: os solos e os solos vocais, sempre de virada a virada de compasso. Dois quase juntos viram um; o curto demais não vale a viagem. */
export function shots(chart, leads) {
  const turns = chart.bars.filter(b => b >= 0 && b < chart.beats.length).map(b => chart.beats[b]), out = [];
  const turn = ms => turns.find(t => t >= ms - SLACK) ?? 1e9;
  for (const [a, b] of [...chart.solos ?? [], ...leads].map(([a, b]) => [turn(a), turn(b)]).sort((p, q) => p[0] - q[0] || p[1] - q[1])) {
    const last = out[out.length - 1];
    if (last && a - last[1] < LEAST) last[1] = Math.max(last[1], b); else out.push([a, b]);
  }
  return out.filter(([a, b]) => b - a >= LEAST);
}
const soft = v => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
/** Quanto perto agora, de 0 a NEAR. Só depende da hora da música: pausar e voltar cai no mesmo lugar. */
export function reach(list, now) {
  let k = 0;
  for (const [a, b] of list) k = Math.max(k, soft((now - a) / IN) * (1 - soft((now - b) / OUT)));
  return Math.round(k * NEAR);
}
