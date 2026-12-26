package br.guitarrero;

import java.util.ArrayList;
import java.util.TreeSet;

/** A barra do topo: a música inteira, da esquerda para a direita, só com o que já passou. Só conta; quem desenha é Hud. Igual a web/js/past.js, conferido por roteiro. */
final class Past {
    static final int COLS = 169;                            // três pontos da tela cada: menos que isso não se lê no celular
    private static final int SHORT = 60, LATE = 120, MOST = 3;       // ms de uma nota sem duração; folga ao soltar; cores por coluna
    private static final double STEP = 0.02;                // quanto cresce antes de pintar de novo
    final Rules p;
    private final int len;
    private final double full;                              // soma que enche a coluna: em música longa cabem mais notas em cada uma
    private final int[] from = new int[COLS + 1];           // primeira nota de cada coluna
    private final double[] seen = new double[COLS];         // altura já pintada
    private int i;
    private ArrayList<Rules.Note> live = new ArrayList<>();
    final TreeSet<Integer> dirty = new TreeSet<>();
    /** De sum: meia altura, de 0 a 1; quantas partes, a pista de cada uma (-1 é o erro) e até onde vai, do meio para a ponta. */
    double tall;
    int parts;
    final int[] lane = new int[MOST + 1];
    final double[] till = new double[MOST + 1];
    private final double[] ms = new double[6];

    Past(Rules p, int len) {
        this.p = p; this.len = len; full = Math.max(1000, len / (double) COLS);
        java.util.Arrays.fill(from, p.notes.length);
        for (int k = p.notes.length - 1; k >= 0; k--) from[col(p.notes[k].ms)] = k;
        for (int c = COLS - 1; c >= 0; c--) from[c] = Math.min(from[c], from[c + 1]);
    }
    int col(double at) { return (int) Math.min(COLS - 1, Math.max(0, Math.floor(at / len * COLS))); }

    /** Colunas a pintar agora, em dirty: as das notas que se resolveram e as das que ainda soam, quando crescem. */
    void step() {
        dirty.clear();
        for (; i < p.notes.length && (p.notes[i].st == 1 || p.notes[i].st == 2); i++) dirty.add(col(p.notes[i].ms));
        ArrayList<Rules.Note> was = live;
        live = new ArrayList<>(2);
        for (Rules.Note n : p.hold) if (n != null && !live.contains(n)) live.add(n);
        for (Rules.Note n : was) if (!live.contains(n)) dirty.add(col(n.ms));
        for (Rules.Note n : live) { int c = col(n.ms); sum(c); if (tall - seen[c] >= STEP) dirty.add(c); }
        for (int c : dirty) { sum(c); seen[c] = tall; }
    }

    /** Notas vizinhas caem na mesma coluna: a altura é a soma das durações, e as cores dividem a coluna do meio para as pontas, com os erros por fora. */
    void sum(int c) {
        java.util.Arrays.fill(ms, 0);
        double lost = 0, hit = 0, kept = 0, at = 0;
        for (int k = from[c]; k < from[c + 1]; k++) {
            Rules.Note n = p.notes[k];
            if (n.st != 1 && n.st != 2) continue;
            for (int l = 0; l < p.lanes; l++) if ((n.mask >> l & 1) != 0) {
                boolean on = p.hold[l] == n;
                double got = on ? p.now - n.ms : n.end == null || n.end[l] < 0 ? 0 : n.end[l] - n.ms;
                if (n.st == 2) lost += Math.max(SHORT, n.sus);
                else if (on) ms[l] += Math.max(SHORT, got);
                else if (got >= n.sus - LATE) ms[l] += Math.max(SHORT, n.sus);
                else { ms[l] += Math.max(SHORT, got); lost += n.sus - Math.max(SHORT, got); }      // soltou no meio: o resto se perde
            }
        }
        for (double v : ms) hit += v;
        parts = 0; tall = 0;
        if (hit == 0 && lost == 0) return;
        for (; parts < MOST; parts++) {
            int best = -1;
            for (int l = 0; l < p.lanes; l++) if (ms[l] > 0 && (best < 0 || ms[l] > ms[best])) best = l;
            if (best < 0) break;
            lane[parts] = best; till[parts] = ms[best]; kept += ms[best]; ms[best] = 0;
        }
        double grey = lost == 0 ? 0 : hit == 0 ? 1 : Math.min(0.7, Math.max(0.3, lost / (hit + lost)));       // um erro no meio de muitos acertos também se vê
        for (int k = 0; k < parts; k++) till[k] = at += till[k] / kept * (1 - grey);
        if (grey > 0) { lane[parts] = -1; till[parts++] = 1; }
        tall = Props.tall((hit + lost) * 1000 / full);
    }
}
