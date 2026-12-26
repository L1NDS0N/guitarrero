// As falas da tela de torneios (#109). Só texto e contas, sem tela nem relógio. Igual a Cup.java, conferido por tests/cup_test.mjs.
const PHASE = { 1: 'Final', 2: 'Semifinal', 4: 'Quartas', 8: 'Oitavas' };
/** Nome da fase, pelo número de partidas dela. */
export const phaseName = matches => PHASE[matches] ?? 'Primeira fase';
/** Quanto falta: "2 h 05 min" ou "3:07". Arredonda para cima, e nunca é negativo. */
export function clock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), two = n => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)} h ${two(Math.floor(s / 60) % 60)} min` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
const crowd = n => (n === 1 ? '1 pessoa' : `${n} pessoas`);
/** Todas as fases: as já sorteadas e, vazias, as que faltam. */
export function phases(c) {
  const all = [...c.rounds];
  for (let n = all.length ? all[all.length - 1].length / 2 : 0; n >= 1; n /= 2) all.push(Array.from({ length: n }, () => null));
  return all;
}
/** info: mensagem "cups"; c: mensagem "cup", ou null; now: hora do servidor; hour(ms): a hora no relógio da pessoa. -> { title, say, more } */
export function words(info, c, now, hour) {
  const next = info.list.find(t => t > now), soon = next === undefined ? '' : `O próximo começa às ${hour(next)}, em ${clock(next - now)}. A inscrição abre ${Math.round(info.open / 60000)} minutos antes.`;
  if (!c) return { title: 'Torneios', say: soon, more: '' };
  const title = `Torneio das ${hour(c.at)}`, me = c.you >= 0 ? c.people[c.you] : null, n = c.people.length;
  if (c.phase === 'aberto') {
    const lack = info.min - n, left = clock(c.at - now);
    return { title, say: me ? `Você está dentro! Começa em ${left}. Fique nesta tela.` : `Inscrições abertas! Começa em ${left}.`, more: `${n ? `${crowd(n)} na roda.` : 'Ninguém entrou ainda.'}${lack > 0 && n ? ` Falta ${lack === 1 ? 'mais uma' : `mais ${lack}`} para o torneio valer.` : ''}` };
  }
  if (c.phase === 'fim') {
    if (c.few) return { title, say: `Faltou gente desta vez: são precisas ${crowd(info.min)}.`, more: soon };
    const won = me?.place === 1, first = c.people.find(p => p.place === 1);
    return { title, say: won ? 'Você venceu o torneio!' : `${first.name} venceu o torneio!`, more: me ? `${won ? 'Você ganhou' : `Você ficou em ${me.place}º lugar e ganhou`} ${me.points === 1 ? '1 ponto' : `${me.points} pontos`} no ranking.` : soon };
  }
  const round = c.rounds[c.rounds.length - 1], name = phaseName(round.length), rest = c.next > 0, wait = rest ? `${name} em ${clock(c.next - now)}` : `${name} valendo`, mine = round.find(m => m.a === c.you || m.b === c.you);
  const out = me && (me.out || me.place > 0);
  if (!me || out || !mine) return { title, say: `${out && me.place ? `Você ficou em ${me.place}º lugar. ` : ''}${wait}!`, more: 'Veja os placares das partidas até a final.' };
  if (mine.b === null) return { title, say: `${wait}!`, more: 'Desta vez você passa direto. Sua próxima partida é na fase seguinte.' };
  if (mine.w === c.you) return { title, say: 'Você passou! Agora é esperar as outras partidas.', more: 'Veja os placares enquanto isso.' };
  return { title, say: `${wait}: você e ${c.people[mine.a === c.you ? mine.b : mine.a].name}!`, more: 'Não saia desta tela.' };
}
