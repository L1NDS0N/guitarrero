// A sílaba que se canta agora, acesa na letra (#10). Os versos só têm a hora de cada linha; a de cada sílaba sai da melodia da voz (melody, nas notas).
// Sem melodia não há o que acender: o verso aparece inteiro, como sempre. Só contas; Silaba.java é igual, conferido por tests/silaba_test.mjs.
const STRONG = 'aeoáàâãéêóôõíú', WEAK = 'iuüy', NASAL = ['ão', 'ãe', 'õe'], PAIR = ['ch', 'lh', 'nh'], FIRST = 'bcdfgptv';      // í e ú, com acento, nunca se juntam à vogal de antes
const EARLY = 250, REST = 1500, LEAST = 70;                 // ms: a voz pode entrar antes do verso; silêncio que encerra o verso, se já houve nota para todas; canto mínimo por sílaba

/** Onde acaba cada sílaba do texto, em letras. O espaço fica com a sílaba de antes. */
export function syllables(text) {
  const out = [], s = text.toLowerCase();
  for (let a = 0; a < s.length;) {
    let b = s.indexOf(' ', a);
    if (b < 0) b = s.length;
    const kind = i => {                                     // 0 consoante, 1 vogal, 2 vogal que começa outra sílaba
      const c = s[i], was = i > a ? s[i - 1] : '', v = STRONG.includes(c), w = WEAK.includes(c);
      if (!v && !w) return 0;
      if (c === 'u' && (was === 'q' || was === 'g') && i + 1 < b && (STRONG + WEAK).includes(s[i + 1])) return 0;      // que, gui, água
      if (!was || !kind(i - 1)) return 1;
      return v && !NASAL.includes(was + c) || w && i > a + 1 && kind(i - 2) > 0 && kind(i - 1) === 1 ? 2 : 1;
    };
    let from = -1;                                          // onde começou a vogal desta sílaba
    for (let i = a; i < b; i++) {
      const k = kind(i);
      if (!k) continue;
      if (from >= 0 && (k === 2 || !kind(i - 1))) {
        let cut = i;
        if (k !== 2) {                                      // entre duas vogais: a última consoante vai com a segunda, e com ela o par que não se separa
          cut = i - 1;
          if (s[cut] === 'u' && cut > a && (s[cut - 1] === 'q' || s[cut - 1] === 'g')) cut--;
          else if (cut > a && !kind(cut - 1) && (PAIR.includes(s[cut - 1] + s[cut]) || FIRST.includes(s[cut - 1]) && 'lr'.includes(s[cut]))) cut--;
        }
        out.push(cut); from = i;
      } else if (from < 0) from = i;
    }
    a = Math.min(s.length, b + 1); out.push(a);
  }
  return out;
}

/** A hora de cada uma das n sílabas de um verso; null se a melodia não dá para tantas. notes: [ms, duração, altura], as do verso, em ordem. */
function times(notes, n) {
  const m = notes.length, sung = [0];
  for (const x of notes) sung.push(sung[sung.length - 1] + x[1]);
  const all = sung[m];
  if (!m || !n || all < LEAST * n) return null;
  // Cada nota com uma sílaba, na ordem, o mais perto de dividir por igual o tempo cantado. Sobram notas: a sílaba se estica. Sobram sílabas: dividem a nota
  const few = m < n, a = few ? m : n, b = few ? n : m, gap = (i, j) => Math.abs(few ? sung[i] - all * j / n : sung[j] - all * i / n);
  const cost = [], from = [];
  for (let i = 0; i < a; i++) {
    cost.push(new Array(b).fill(Infinity)); from.push(new Array(b).fill(0));
    if (!i) { cost[0][0] = 0; continue; }                   // a primeira sílaba é a primeira nota
    let best = Infinity, at = 0;
    for (let j = i; j <= b - a + i; j++) {
      if (cost[i - 1][j - 1] < best) { best = cost[i - 1][j - 1]; at = j - 1; }
      cost[i][j] = best + gap(i, j); from[i][j] = at;
    }
  }
  let j = 0;
  for (let k = 0; k < b; k++) if (cost[a - 1][k] < cost[a - 1][j]) j = k;
  const pick = new Array(a);
  for (let i = a - 1; i >= 0; i--) { pick[i] = j; j = from[i][j]; }
  if (!few) return pick.map(k => notes[k][0]);
  const out = new Array(n);
  for (let i = 0; i < m; i++) { const end = i + 1 < m ? pick[i + 1] : n; for (let k = pick[i]; k < end; k++) out[k] = notes[i][0] + Math.floor(notes[i][1] * (k - pick[i]) / (end - pick[i])); }
  return out;
}

/** De cada verso, [[até que letra, ms]...], ou null para o que não acende. lines: [início, fim, texto], em ordem. */
export function light(lines, melody) {
  if (!melody?.length) return lines.map(() => null);
  let i = 0;
  return lines.map(([start, end, text], k) => {
    const ends = syllables(text), till = Math.min(end, k + 1 < lines.length ? lines[k + 1][0] - EARLY : Infinity), notes = [];
    while (i < melody.length && melody[i][0] < start - EARLY) i++;
    for (; i < melody.length && melody[i][0] < till; i++) {
      const last = notes[notes.length - 1];
      if (last && notes.length >= ends.length && melody[i][0] - last[0] - last[1] > REST) break;      // depois do silêncio já é outra coisa
      notes.push(melody[i]);
    }
    const at = times(notes, ends.length);
    return at && ends.map((e, n) => [e, at[n]]);
  });
}
/** Da linha acesa, as letras da sílaba de agora: [de, até]. As de antes já foram cantadas; [0, 0] antes da primeira. */
export function lit(row, now) {
  let n = 0;
  while (n < row.length && row[n][1] <= now) n++;
  return n ? [n > 1 ? row[n - 2][0] : 0, row[n - 1][0]] : [0, 0];
}
