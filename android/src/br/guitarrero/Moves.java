package br.guitarrero;

import java.util.ArrayList;
import java.util.List;

/** Manobras do manche (#22): puxada, fole, empurrão e, no Expert, abre o fole. Só com um controle de manche em uso.
 *  Errar só perde o bônus: nem a nota nem a sequência mudam. Valer enche um pouco a garrafa, por qualquer um dos manches (Rules.trick).
 *  Igual a web/js/tricks.js, conferido por tests/moves_test.mjs. */
final class Moves {
    static final int LEAN = 1, PUMP = 2, FLICK = 3, WIDE = 4;               // puxada, fole, empurrão, abre o fole
    static final int SHOW = 900;                            // ms antes da nota em que o aviso ao lado da esteira aparece
    private static final int[] BARS = {16, 12, 8, 6};       // por dificuldade, uma manobra a cada tantos compassos
    private static final int APART = 4000, LONG = 600, BEFORE = 900, AFTER = 1700;       // ms entre duas; nota longa; folga até a lua que vem e desde a que passou
    private static final int OPEN = 250, SHUT = 400, KEEP = 250, REST = 500, TIMES = 3;  // ms antes da nota em que o empurrão já vale, e depois; quanto segurar de lado; o resto do gesto; idas do fole
    private static final double FAR = 0.6;                  // quanto o manche anda para valer

    /** dir: -1 esquerda, 1 direita, 0 os dois para fora; beat: ms de uma ida do fole. */
    static final class Move { final Rules.Note n; final int kind, dir; final double beat; Move(Rules.Note n, int kind, int dir, double beat) { this.n = n; this.kind = kind; this.dir = dir; this.beat = beat; } }

    private static int top(Rules.Note n) { return 31 - Integer.numberOfLeadingZeros(n.mask); }
    /** Uma ida do fole: a batida, ou o dobro ou a metade dela, para caber na mão. */
    private static double sway(int[] beats, int ms) {
        int b = 0;
        while (b + 2 < beats.length && beats[b + 1] <= ms) b++;
        double s = beats.length > 1 ? beats[b + 1] - beats[b] : 500;
        while (s > 0 && s < 300) s *= 2;
        while (s > 600) s /= 2;
        return s;
    }
    /** Para onde a melodia vai depois da nota; se ela não sai do lugar, para onde vinha, ou para fora. */
    private static int way(Rules.Note[] notes, int i, int lanes) {
        int n = top(notes[i]), d = i + 1 < notes.length ? top(notes[i + 1]) - n : 0;
        if (d == 0 && i > 0) d = n - top(notes[i - 1]);
        return d != 0 ? Integer.signum(d) : n * 2 < lanes - 1 ? -1 : 1;
    }
    /** A manobra que cabe na nota i, ou 0; was: a anterior, porque fole e dois manches não vêm duas vezes seguidas. O polegar direito aperta o laranja e o roxo: perto deles, nada que peça os dois manches. */
    private static int fit(Rules.Note[] notes, int i, int[] beats, int lanes, int diff, int was) {
        Rules.Note n = notes[i];
        int gap = i + 1 < notes.length ? notes[i + 1].ms - n.ms : 1000000000, len = Math.min(n.sus, gap), many = Integer.bitCount(n.mask);
        if (n.pull != null || n.moon > 0 || n.to != null || n.from != null || (n.flags & ~1) != 0) return 0;
        if (len >= LONG) {
            if (diff > 2 && was != WIDE && many == 2) {
                boolean busy = false;
                if (lanes > 4) for (Rules.Note o : notes) busy |= o.mask >> 4 != 0 && o.ms > n.ms - 400 && o.ms < n.ms + len + 400;
                if (!busy) return WIDE;
            }
            return diff > 1 && was != PUMP && len >= 2 * sway(beats, n.ms) + 350 && (gap > 100000000 || top(notes[i + 1]) == top(n)) ? PUMP : LEAN;      // a melodia fica: fole; anda: puxada
        }
        return diff > 0 && many == 1 && n.sus == 0 && gap >= 300 && (i == 0 || n.ms - notes[i - 1].ms >= 180) ? FLICK : 0;
    }
    private static boolean clear(Rules.Note n, List<Moons.Moon> moons) {
        for (Moons.Moon m : moons) if (m.n.ms > n.ms - AFTER && m.n.ms < n.ms + n.sus + BEFORE) return false;
        return true;
    }
    /** Uma por trecho: de preferência diferente da anterior e em nota longa; entre as iguais, a última, na virada da frase. bar: por batida, se abre compasso. */
    static List<Move> pick(Rules.Note[] notes, int[] beats, boolean[] bar, int lanes, int diff, List<Moons.Moon> moons) {
        List<Move> out = new ArrayList<>();
        List<Integer> bars = new ArrayList<>();
        for (int i = 0; i < beats.length; i++) if (bar[i]) bars.add(beats[i]);
        int last = -APART, was = 0;
        for (int b = 0, i = 0; b < bars.size(); b += BARS[diff]) {
            int end = b + BARS[diff] < bars.size() ? bars.get(b + BARS[diff]) : 1000000000, best = -1, kind = 0, high = -1;
            for (; i < notes.length && notes[i].ms < end; i++) {
                int k = notes[i].ms - last < APART ? 0 : fit(notes, i, beats, lanes, diff, was), rank = (k != was ? 2 : 0) + (k != FLICK ? 1 : 0);
                if (k == 0 || rank < high || !clear(notes[i], moons)) continue;
                high = rank; best = i; kind = k;
            }
            if (best < 0) continue;
            Rules.Note n = notes[best];
            out.add(new Move(n, kind, kind == WIDE ? 0 : way(notes, best, lanes), sway(beats, n.ms))); last = n.ms + n.sus; was = kind;
        }
        return out;
    }

    final Rules.Note[] notes;
    final List<Move> list;
    boolean on;                                             // o manche está em uso e a opção, ligada
    int i, count;
    final double[] x = {0, 0};                              // onde estão os manches
    Move last;                                              // a última que passou
    double lastAt = -1e9;
    boolean lastOk;
    double part;                                            // de 0 a 1, quanto já foi
    private double at;
    private int side, swings;
    private final boolean[] free = {false, false};

    /** moons: as luas da mesma partida, que podem estar desligadas; a manobra fica longe delas. */
    Moves(Rules.Note[] notes, Moons moons, int[] beats, boolean[] bar, int lanes, int diff) { this.notes = notes; list = pick(notes, beats, bar, lanes, diff, moons.list); }

    private void clear() { at = part = side = swings = 0; free[0] = free[1] = false; }
    Move next() { return on && i < list.size() ? list.get(i) : null; }
    /** A manobra desta nota, para a esteira, ou null. */
    Move of(Rules.Note n) {
        if (on) for (int k = i; k < list.size(); k++) if (list.get(k).n == n) return list.get(k);
        return null;
    }
    /** O manche é da manobra. */
    boolean busy(double now) { Move m = next(); return on && lastOk && now - lastAt < REST || m != null && now > m.n.ms - OPEN - 300 && now < m.n.ms + Math.max(m.n.sus, SHUT); }
    /** Manche k (0 esquerdo, 1 direito), de -1 a 1, só de um lado para o outro. */
    void stick(int k, double v) { x[k] = v; }

    /** Depois das regras, a cada quadro; hold: as notas longas na mão. Devolve a manobra que acabou de valer, ou null. */
    Move step(double now, Rules.Note[] hold) {
        if (i >= list.size()) return null;
        Move m = list.get(i);
        Rules.Note n = m.n;
        if (now < n.ms - OPEN) { clear(); return null; }
        int a = x[0] > FAR ? 1 : x[0] < -FAR ? -1 : 0, b = x[1] > FAR ? 1 : x[1] < -FAR ? -1 : 0;
        boolean sounds = false;
        if (n.st == 1) for (Rules.Note h : hold) sounds |= h == n;
        if (m.kind == FLICK) { for (int k = 0; k < 2; k++) if ((k == 0 ? a : b) != m.dir) free[k] = true; else if (free[k]) part = 1; }      // já estava empurrado antes: não vale
        else if (sounds && m.kind == PUMP) {
            int s = a != 0 ? a : b;
            double gap = now - at;
            if (s != 0 && s != side) { swings = side != 0 && gap >= m.beat * 0.5 && gap <= m.beat * 1.7 ? swings + 1 : 1; side = s; at = now; }      // fora do ritmo, a conta recomeça
            part = swings / (double) TIMES;
        } else if (sounds) {
            boolean yes = m.kind == WIDE ? a < 0 && b > 0 : a == m.dir || b == m.dir;
            if (!yes) side = 0; else if (side == 0) { side = 1; at = now; }
            part = yes ? Math.min(1, (now - at) / KEEP) : 0;
        }
        boolean ok = on && part >= 1 && n.st == 1;
        if (!ok && n.st != 2 && (m.kind == FLICK ? now <= n.ms + SHUT : n.st == 0 || sounds)) return null;
        last = m; lastAt = now; lastOk = ok; i++; clear();
        if (ok) count++;
        return ok ? m : null;
    }
}
