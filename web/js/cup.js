// As falas da tela de torneios (#109): o da semana e o entre amigos. Só texto e contas, sem tela nem relógio. Igual a Cup.java, conferido por tests/cup_test.mjs.
const PHASE = { 1: 'Final', 2: 'Semifinal', 4: 'Quartas', 8: 'Oitavas' };
/** Nome da fase, pelo número de partidas dela. */
export const phaseName = matches => PHASE[matches] ?? 'Primeira fase';
/** Quanto falta: "2 h 05 min" ou "3:07". Arredonda para cima, e nunca é negativo. */
export function clock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), two = n => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)} h ${two(Math.floor(s / 60) % 60)} min` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
const crowd = n => (n === 1 ? '1 pessoa' : `${n} pessoas`), some = n => (n === 1 ? '1 tentativa' : `${n} tentativas`);
/** Todas as fases: as já sorteadas e, vazias, as que faltam. */
export function phases(c) {
  const all = [...c.rounds];
  for (let n = all.length ? all[all.length - 1].length / 2 : 0; n >= 1; n /= 2) all.push(Array.from({ length: n }, () => null));
  return all;
}

/** Entre amigos. c: mensagem "cup", ou null; now: hora de quem manda na sala. -> { title, say, more } */
export function words(c, now) {
  if (!c) return { title: 'Torneio entre amigos', say: 'Abra um torneio e passe o código, ou entre com o de alguém.', more: 'A chave é sorteada, e cada partida é um duelo ao vivo.' };
  const title = `Torneio ${c.code}`, me = c.you >= 0 ? c.people[c.you] : null, n = c.people.length;
  if (c.phase === 'aberto') {
    if (!me) return { title, say: 'Vai começar outro torneio.', more: `${crowd(n)} na roda.` };
    if (c.you !== c.boss) return { title, say: `Esperando ${c.people[c.boss].name} começar.`, more: `${crowd(n)} na roda.` };
    return n < 2 ? { title, say: `Passe o código ${c.code} para a turma.`, more: `Cabem ${c.max} pessoas.` } : { title, say: `${crowd(n)} na roda. Comece quando quiser!`, more: `Quem mais vier entra com o código ${c.code}.` };
  }
  if (c.phase === 'fim') {
    const won = me?.place === 1, first = c.people.find(p => p.place === 1);
    return { title, say: won ? 'Você venceu o torneio!' : `${first.name} venceu o torneio!`, more: me && !won && me.place ? `Você ficou em ${me.place}º lugar.` : '' };
  }
  const round = c.rounds[c.rounds.length - 1], name = phaseName(round.length), rest = c.next > 0, wait = rest ? `${name} em ${clock(c.next - now)}` : `${name} valendo`, mine = round.find(m => m.a === c.you || m.b === c.you);
  const out = me && (me.out || me.place > 0);
  if (!me || out || !mine) return { title, say: `${out && me.place ? `Você ficou em ${me.place}º lugar. ` : ''}${wait}!`, more: 'Veja os placares das partidas até a final.' };
  if (mine.b === null) return { title, say: `${wait}!`, more: 'Desta vez você passa direto. Sua próxima partida é na fase seguinte.' };
  if (mine.w === c.you) return { title, say: 'Você passou! Agora é esperar as outras partidas.', more: 'Veja os placares enquanto isso.' };
  return { title, say: `${wait}: você e ${c.people[mine.a === c.you ? mine.b : mine.a].name}!`, more: 'Não saia desta tela.' };
}

/** Da semana. w: mensagem "week", ou null; hour(ms): a hora no relógio da pessoa. -> { title, say, more } */
export function weekWords(w, now, hour) {
  const title = 'Torneio da semana';
  if (!w) return { title, say: '', more: '' };
  if (w.phase === 'dias') return {
    title, say: `Toque na hora que quiser: os de hoje fecham às ${hour(w.until)}, em ${clock(w.until - now)}.`,
    more: w.you >= 0 ? 'Você já tem vaga na final de domingo!' : `${w.tries === 1 ? 'É uma tentativa só' : `Vale a melhor de ${some(w.tries)}`}. ${w.spots === w.count ? 'Quem vencer cada um vai' : `Por dia, ${crowd(w.spots)} ${w.spots === 1 ? 'vai' : 'vão'}`} para a final de domingo.`,
  };
  const me = w.you >= 0 ? w.people[w.you] : null, end = `O placar final sai às ${hour(w.end)}, em ${clock(w.end - now)}.`;
  if (w.phase === 'fim') {
    const next = `O próximo começa às ${hour(w.next)}, em ${clock(w.next - now)}.`;
    return { title, say: w.champion === null ? 'Ninguém se classificou desta vez.' : w.champion === w.you ? 'Você venceu a semana!' : `${w.people[w.champion].name} venceu a semana!`, more: next };
  }
  if (!w.rounds.length) return { title, say: end, more: w.people.length ? `Só ${w.people[0].name} se classificou desta vez.` : 'Ninguém se classificou desta vez.' };
  const t = w.turn;
  if (!t) return { title, say: end, more: me ? 'Você já jogou a sua parte. Veja a chave até a final.' : 'Hoje só joga quem se classificou durante a semana.' };
  const round = w.rounds[t.round], m = round.find(x => x.a === w.you || x.b === w.you), other = m.a === w.you ? m.b : m.a, name = phaseName(round.length), done = `O resultado sai às ${hour(w.limits[t.round])}.`;
  if (!t.left) return { title, say: `${name}: suas tentativas acabaram.`, more: done };
  if (now > t.close) return { title, say: `${name}: não dá mais tempo de começar.`, more: done };
  return { title, say: other === null ? `${name}: já é a sua vez!` : `${name}: você e ${w.people[other].name}!`, more: `Toque até as ${hour(t.close)}. Vale a melhor, e ${t.left === 1 ? 'falta' : 'faltam'} ${some(t.left)}.` };
}
/** Resultado de uma tentativa: mensagem "week-done" -> [título, linha de baixo]. */
export function doneWords(d) {
  if (!d.ok) return ['Não valeu para o torneio', d.text];
  const left = d.left ? `Você ainda tem ${some(d.left)}.` : 'Era a sua última tentativa.';
  if (!d.best) return ['Sua outra tentativa foi melhor', left];
  return [d.final ? 'Placar na chave!' : `Você está em ${d.place}º lugar!`, left];
}
/** As regras, para ler antes de tocar. */
export const rules = (w, hour) => [
  `De segunda a sábado são ${w.count} torneios por dia. Toque na hora que quiser, até as ${hour(w.midnight)}.`,
  `Em cada um você tem ${some(w.tries)}${w.tries === 1 ? '' : ', e vale a melhor'}. Começou, gastou: sair no meio ou deixar o fogo apagar não devolve.`,
  `Por dia, ${crowd(w.spots)} ${w.spots === 1 ? 'ganha' : 'ganham'} vaga na final${w.spots === w.count ? ': quem vence cada torneio' : ', começando por quem vence cada torneio'}. Se a pessoa já tem vaga, ela passa para a seguinte.`,
  `No domingo a chave anda com hora para fechar cada fase, e o placar final sai às ${hour(w.end)}.`,
  'Só dá para começar se der tempo de terminar a música antes do prazo.',
  'Empate: vale quem errou menos, depois a maior sequência, depois quem fez primeiro. Quem não joga perde; se nenhum dos dois jogar, passa quem se classificou antes.',
  `Pontos no ranking: 1 por torneio jogado, 3 por vaga e 3 por vitória na final. Quem vence a semana ganha a coroa, se pelo menos ${crowd(w.star)} se classificarem.`,
];
