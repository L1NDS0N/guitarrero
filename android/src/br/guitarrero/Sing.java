package br.guitarrero;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Cantar durante a música (#76): a melodia, e a voz do microfone virando acerto e erro. Sem guardar som. Igual a web/js/sing.js, conferido por roteiro.
 * O microfone escreve numa linha, a tela julga e desenha noutra.
 */
final class Sing {
    private static final double[] WIDE = {2.5, 2, 1.5, 1}, NEED = {0.25, 0.35, 0.45, 0.55};
    private static final int EDGE = 80, LATE = 600, WORTH = 250, TALK = -38, BASES = 64, KEEP = 4000;
    static final int QUIET = -50, LEAK = -40, GUESS = 60;

    /** As notas para Rules, uma por trecho da melodia {ms, duração, altura}. bar: por batida, se abre compasso. */
    static Rules.Note[] sheet(int[][] melody, int[] beats, boolean[] bar) {
        int[] spot = new int[melody.length + 1];
        for (int i = 0, b = 0, n = 0; i < melody.length; i++) {
            for (; b < beats.length && (!bar[b] || beats[b] <= melody[i][0] + 1); b++) if (bar[b]) n++;
            spot[i] = n >= 4 && n % 4 == 0 ? n : -1;
        }
        spot[melody.length] = -2;
        Rules.Note[] out = new Rules.Note[melody.length];
        for (int i = 0; i < out.length; i++) out[i] = new Rules.Note(melody[i][0], 0, spot[i] < 0 ? 0 : 2 | (spot[i + 1] == spot[i] ? 0 : 4), 1);
        return out;
    }

    static final class Bit {
        final int ms, end, tall;
        double tuned;
        int st;
        final List<double[]> lit = new ArrayList<>();       // os pedaços afinados, para acender
        Bit(int[] n) { ms = n[0]; end = n[0] + n[1]; tall = n[2]; }
    }
    final Bit[] notes;
    final int diff, lag;
    private final int least;
    private int i, near;
    private double heard = -1e9, fed;
    final ArrayDeque<double[]> trail = new ArrayDeque<>();  // {ms, altura na oitava da melodia, afinada?}; NaN: calada
    private Pitch pitch;
    private final List<Double> bases = new ArrayList<>();
    private final Tape.Longs out = new Tape.Longs();

    Sing(int[][] melody, int diff, int lag, int least) {
        this.diff = diff; this.lag = lag; this.least = least;
        notes = new Bit[melody.length];
        for (int k = 0; k < notes.length; k++) notes[k] = new Bit(melody[k]);
    }
    /** Parou de ouvir: ao voltar, a hora se acerta de novo. */
    synchronized void rest() { pitch = null; fed = 0; bases.clear(); }
    /** n amostras de -1 a 1; at: em que ponto da música, em ms, a última chegou. */
    synchronized void listen(float[] pcm, int n, int rate, double at) {
        if (pitch == null) pitch = new Pitch(rate);
        fed += n * 1000.0 / rate;
        bases.add(at - fed);
        if (bases.size() > BASES) bases.remove(0);
        Double[] all = bases.toArray(new Double[0]);
        Arrays.sort(all);
        final double base = all[all.length >> 1] - lag;
        pitch.feed(pcm, n, (ms, note, db) -> hear(base + ms, note, db));
    }
    private boolean fits(Bit n, double note, double db) { return n.tall > 0 ? Math.abs(Pitch.off(note, n.tall)) <= WIDE[diff] : db >= TALK; }
    /** Uma leitura da voz no ponto ms da música, com o atraso já descontado. */
    synchronized void hear(double ms, double note, double db) {
        if (ms <= heard) return;
        double dt = Math.min(20, ms - heard);
        if (db < least) note = Double.NaN;
        heard = ms;
        while (near + 1 < notes.length && notes[near + 1].ms - ms < ms - notes[near].end) near++;
        boolean good = false;
        Bit inside = null;
        for (int k = i; k < notes.length && notes[k].ms <= ms; k++) if (ms < notes[k].end && fits(notes[k], note, db)) { inside = notes[k]; break; }
        for (int k = i; k < notes.length && notes[k].ms - EDGE <= ms; k++) {
            Bit n = notes[k];
            if (inside != null ? n != inside : ms > n.end + EDGE || !fits(n, note, db)) continue;       // a folga é de quem entra cedo ou tarde: a vizinha bem cantada não vale por esta
            good = true; n.tuned += dt;
            double a = Math.max(n.ms, ms - dt), b = Math.min(n.end, ms);
            double[] last = n.lit.isEmpty() ? null : n.lit.get(n.lit.size() - 1);
            if (b > a) { if (last != null && a - last[1] < 25) last[1] = b; else n.lit.add(new double[] {a, b}); }
        }
        int to = near < notes.length ? notes[near].tall : 0;
        trail.add(new double[] {ms, to > 0 ? to + Pitch.off(note, to) : Double.NaN, good ? 1 : 0});
        while (trail.peek()[0] < ms - KEEP) trail.poll();
    }
    /** Julga o que já passou e conta em play. all: acabou a música, julga o resto com o que se ouviu. */
    synchronized void step(double now, Rules play, boolean all) {
        long t = (long) Math.floor(now);
        out.n = 0;
        for (; i < notes.length; i++) {
            Bit n = notes[i];
            int len = n.end - n.ms;
            if (!all && heard < n.end + EDGE && now < n.end + lag + LATE) break;
            n.st = n.tuned >= len * NEED[diff] ? 1 : 2;
            play.notes[i].worth = 1 + (int) Math.floor(Math.min(n.tuned, len) / WORTH);      // afinado por mais tempo, mais ouro
            out.add(t); out.add(n.st == 1 ? Tape.HIT : Tape.MISS); out.add(i);
        }
        if (play.spOn && play.sp <= 0) { out.add(t); out.add(Tape.DARK); out.add(0); }
        out.add(t); out.add(-1); out.add(0);                // -1: só faz o tempo andar
        play.replay(t, out, 0);
    }
    double heard() { return heard; }
    /** Cantoria: ninguém julga. Cada trecho acende com a hora, e a partida só anda. */
    synchronized void guide(double now, Rules play) {
        for (int k = i; k < notes.length && notes[k].ms < now; k++) { Bit n = notes[k]; n.lit.clear(); n.lit.add(new double[] {n.ms, Math.min(n.end, now)}); }
        while (i < notes.length && notes[i].end <= now) i++;
        long t = (long) Math.floor(now);
        out.n = 0; out.add(t); out.add(-1); out.add(0);
        play.replay(t, out, 0);
    }
    /** Canta sozinho, na nota: o robô. */
    synchronized void robot(double now) {
        for (double ms = Math.max(heard + 10, now - 200); ms <= now; ms += 10) {
            int tall = 0;
            for (Bit n : notes) if (n.end > ms) { tall = n.tall; break; }
            hear(ms, tall > 0 ? tall : 60, -20);
        }
    }

    /** Por onde a tela anda: da nota mais grave à mais aguda da música, com folga, e uma oitava pelo menos. */
    static float[] range(int[][] melody) {
        List<Integer> l = new ArrayList<>();
        for (int[] n : melody) if (n[2] > 0) l.add(n[2]);
        java.util.Collections.sort(l);
        int out = l.size() / 50;
        float lo = (l.isEmpty() ? 60 : l.get(out)) - 2, hi = (l.isEmpty() ? 60 : l.get(l.size() - 1 - out)) + 2;
        if (hi - lo < 14) { float c = (hi + lo) / 2; lo = c - 7; hi = c + 7; }
        return new float[] {lo, hi};
    }
}
