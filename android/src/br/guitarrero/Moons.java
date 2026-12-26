package br.guitarrero;

import java.util.ArrayList;
import java.util.List;

/** Luas do manche (#22): meia-lua (meio giro) e lua cheia (a volta inteira), só com um controle de manche em uso.
 *  Só enfeitam: a nota vale o mesmo, o placar não muda, e errar o giro não custa nada. Igual a web/js/moons.js, conferido por tests/moons_test.mjs. */
final class Moons {
    static final int HALF = 1, FULL = 2;
    private static final int OPEN = 400, REST = 500, BARS = 8, APART = 4000;             // ms antes da nota em que o giro já vale; compassos de uma frase; ms entre duas luas
    private static final int[] SHUT = {0, 700, 1000}, GAP = {0, 300, 500};   // ms depois da nota; folga até a seguinte
    private static final double[] NEED = {0, Math.PI * 0.8, Math.PI * 1.7};  // quanto girar, com folga

    static final class Moon { final Rules.Note n; final int kind; Moon(Rules.Note n, int kind) { this.n = n; this.kind = kind; } }

    /** Uma lua no fim de cada frase de 8 compassos, na última nota solta com folga em volta; depois de três meias, a cheia. bar: por batida, se abre compasso. */
    static List<Moon> pick(Rules.Note[] notes, int[] beats, boolean[] bar) {
        List<Moon> out = new ArrayList<>();
        List<Integer> bars = new ArrayList<>();
        for (int i = 0; i < beats.length; i++) if (bar[i]) bars.add(beats[i]);
        int[] room = new int[notes.length];
        for (int i = 0; i < notes.length; i++) {
            Rules.Note n = notes[i];
            if ((n.mask & n.mask - 1) != 0 || n.pull != null || (n.flags & ~1) != 0 || i > 0 && n.ms - notes[i - 1].ms < 180) continue;
            int free = i + 1 < notes.length ? notes[i + 1].ms - n.ms : 1000000000;
            room[i] = free >= GAP[FULL] ? FULL : free >= GAP[HALF] ? HALF : 0;
        }
        int last = -APART, halves = 0;
        for (int b = 0, i = 0; b < bars.size(); b += BARS) {
            int end = b + BARS < bars.size() ? bars.get(b + BARS) : 1000000000, want = halves < 3 ? HALF : FULL, best = -1;
            for (; i < notes.length && notes[i].ms < end; i++) if (room[i] > 0 && notes[i].ms - last >= APART && (best < 0 || Math.min(room[i], want) >= Math.min(room[best], want))) best = i;
            if (best < 0) continue;
            int kind = Math.min(room[best], want);
            out.add(new Moon(notes[best], kind)); last = notes[best].ms; halves = kind == FULL ? 0 : halves + 1;
        }
        return out;
    }

    final Rules.Note[] notes;
    final List<Moon> list;
    boolean on;                                             // o manche está em uso; sem ele, as notas são as de sempre
    int i, count;
    double wonAt = -1e9;                                    // quando a última valeu
    Moon won;
    private final double[] at = {Double.NaN, Double.NaN}, went = {0, 0};     // por manche: ângulo de agora e quanto já girou, em radianos
    private boolean did;

    Moons(Rules.Note[] notes, int[] beats, boolean[] bar) { this.notes = notes; list = pick(notes, beats, bar); }

    Moon next() { return on && i < list.size() ? list.get(i) : null; }
    /** A lua desta nota, para a esteira; 0: nota comum. */
    int of(Rules.Note n) {
        if (on) for (int k = i; k < list.size(); k++) if (list.get(k).n == n) return list.get(k).kind;
        return 0;
    }
    /** Lua na linha, ou o resto do giro que acabou de valer. */
    boolean busy(double now) { Moon m = next(); return on && now - wonAt < REST || m != null && now > m.n.ms - OPEN - 300 && now < m.n.ms + SHUT[m.kind]; }
    /** Nota já tocada, à espera do giro. */
    Moon hand() { Moon m = next(); return m != null && m.n.st == 1 ? m : null; }
    /** O que girou mais; negativo: para o outro lado. */
    double spun() { return Math.abs(went[1]) > Math.abs(went[0]) ? went[1] : went[0]; }
    /** De 0 a 1, quanto do giro já foi. */
    double part() { Moon m = next(); return m == null ? 0 : did ? 1 : Math.min(1, Math.abs(spun()) / NEED[m.kind]); }

    /** Posição do manche k (0 esquerdo, 1 direito), de -1 a 1; gira para qualquer lado. No meio, a conta recomeça. */
    void turn(int k, double x, double y) {
        double r = Math.hypot(x, y);
        if (r < 0.3) { at[k] = Double.NaN; went[k] = 0; return; }
        if (r < 0.5) return;
        double a = Math.atan2(y, x), gap = a - at[k];
        if (!Double.isNaN(at[k])) {
            double d = gap - (gap > Math.PI ? 2 * Math.PI : gap < -Math.PI ? -2 * Math.PI : 0);
            went[k] = Math.abs(d) < 2.4 ? went[k] + d : 0;        // pulo para o outro lado não é giro
        }
        at[k] = a;
        Moon m = next();
        if (m != null && Math.abs(went[k]) >= NEED[m.kind]) did = true;
    }
    /** Depois das regras: a lua vale quando a nota foi tocada e o giro, feito. true: acabou de valer. */
    boolean step(double now) {
        if (i >= list.size()) return false;
        Moon m = list.get(i);
        if (now < m.n.ms - OPEN) { went[0] = went[1] = 0; did = false; return false; }
        boolean ok = on && did && m.n.st == 1;
        if (!ok && m.n.st != 2 && now <= m.n.ms + SHUT[m.kind]) return false;
        i++; went[0] = went[1] = 0; did = false;
        if (ok) { won = m; wonAt = now; count++; }
        return ok;
    }
}
