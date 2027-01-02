package br.guitarrero;

import java.util.Arrays;
import java.util.Locale;

/**
 * O diário de uma partida com gestos (#291): onde o tempo vai, quando a mão se perde e por que cada nota não entrou. Vai com os registros de erro (Falls).
 * Só números do leitor: nada de imagem, nome, conta nem música. Quem lê a câmera e quem desenha escrevem aqui; é só somar, e o texto se faz no fim.
 */
final class Diary {
    private static final int MOST = 40000, PRESSES = 8000, BINS = 24, NEAR = 400, DROP = 250;       // leituras e toques guardados; trechos da linha do tempo; até onde um toque fora da hora ainda é o daquela nota; ms à espera do fim
    final Rules rules;
    final String mode;
    private final int lanes;
    private final boolean pinch;
    private final double fix;
    private volatile double shift = Double.NaN;             // do relógio do jogo à hora da música
    private double first = Double.NaN, last;                // hora da música em que se começou, e agora
    /** Uma leitura: a hora da música (já com o acerto da pessoa), e o quanto falta para o polegar encostar em cada dedo; menos de zero, sem mão. */
    private float[] at = new float[1024], gaps = new float[3072];
    private byte[] hand = new byte[1024];
    private int n;
    private final float[] when = new float[PRESSES];
    private final int[] what = new int[PRESSES];            // as pistas apertadas dali em diante
    private int m;
    private final Side[] side = {new Side(), new Side()};
    /** As partes de cada leitura, em ms. */
    private static final String[] PART = {"da câmera ao jogo, além do mínimo", "esperando a vez", "preparar a imagem", "rede da mão", "total até a resposta"};
    private final Some[] part = new Some[PART.length];
    private final Some seek = new Some(), frame = new Some(), light = new Some(), heard = new Some(), lag = new Some();
    private double lostFrame;
    private float[] hot = new float[0];
    private double blind;                                   // ms de partida sem leitor

    private static final class Side { int n, seen, gone, edge, blur; double since = Double.NaN, near; final Some out = new Some(), sure = new Some(), weak = new Some(), wide = new Some(); }
    /** Números de que se quer o do meio e o pior: depois de muitos, guarda um sim, um não. */
    static final class Some {
        private float[] v = new float[256]; private int n, every = 1, skip;
        void add(double x) {
            if (++skip < every) return;
            skip = 0;
            if (n == v.length) if (n < 4096) v = Arrays.copyOf(v, n * 2); else { for (int i = 0; i < n / 2; i++) v[i] = v[i * 2]; n /= 2; every *= 2; }
            v[n++] = (float) x;
        }
        double of(double q) { if (n == 0) return Double.NaN; float[] s = Arrays.copyOf(v, n); Arrays.sort(s); return s[Math.min(n - 1, (int) (n * q))]; }
        String line() { return n == 0 ? "?" : num(of(0.5)) + " (pior " + num(of(0.95)) + ")"; }
    }

    Diary(Rules rules, String mode, double fix) {
        this.rules = rules; this.mode = mode; lanes = rules.lanes; pinch = mode.equals(Hand.PINCH); this.fix = fix;
        for (int i = 0; i < part.length; i++) part[i] = new Some();
    }

    /* ---------------------------------------------- o que chega */

    /** A cada quadro da partida. clock: o relógio de System.nanoTime, em ms; song: a hora da música; lag: quanto as regras esperam; on: o leitor está de pé. */
    synchronized void frame(double clock, double song, double lag, double ms, boolean on) {
        if (Double.isNaN(first)) first = song;
        last = song; shift = song - clock;
        if (ms > 0 && ms < 1000) { frame.add(ms); bin(song, 0, ms); if (ms > 40) lostFrame++; if (!on) blind += ms; }
        if (on) this.lag.add(lag);
    }
    /** O aquecimento, de 0 a 6, como o Android diz; menos de zero, não diz. */
    synchronized void heat(int v) { if (v < 0) return; hot = Arrays.copyOf(hot, hot.length + 1); hot[hot.length - 1] = v; }
    /** A luz da imagem, de 0 a 255. */
    synchronized void light(double v) { light.add(v); }
    /** Uma leitura da mão k. t: quando a imagem foi feita; came, took e done: quando ela chegou ao jogo, quando a vez dela veio e quando a resposta saiu; sure: a confiança da rede; search: foi procurar a mão. p, os pontos, ou null. */
    synchronized void read(int k, double t, double came, double took, double done, double cut, double net, double sure, boolean search, double[][] p, double wide) {
        double s = t - fix + shift;
        if (Double.isNaN(s)) return;                        // a música ainda não começou
        Side d = side[k];
        d.n++;
        if (search) { seek.add(done - took); } else if (p != null) { part[0].add(came - t); part[1].add(took - came); part[2].add(cut); part[3].add(net); part[4].add(done - t); bin(s, 2, done - took); }
        bin(s, 1, 0);
        if (p != null) {
            d.seen++; d.sure.add(sure);
            if (!Double.isNaN(d.since)) { d.out.add(s - d.since); d.since = Double.NaN; }
            d.near = 1; for (double[] q : p) d.near = Math.min(d.near, Math.min(Math.min(q[0], 1 - q[0]), Math.min(q[1], 1 - q[1])));      // quanto falta para a ponta mais perto sair da imagem
            d.wide.add(Math.hypot((p[0][0] - p[9][0]) * wide, p[0][1] - p[9][1]) * 100);
        } else if (d.seen > 0 && Double.isNaN(d.since)) {
            d.gone++; d.since = s; d.weak.add(sure);
            if (d.near < 0.05) d.edge++; else d.blur++;
        }
        if (n == MOST) return;
        if (n == at.length) { at = Arrays.copyOf(at, n * 2); hand = Arrays.copyOf(hand, n * 2); gaps = Arrays.copyOf(gaps, n * 6); }
        double[] g = p == null ? null : Hands.gaps(p, wide);
        at[n] = (float) s; hand[n] = (byte) k;
        for (int i = 0; i < 3; i++) gaps[n * 3 + i] = g == null ? -1 : (float) g[i];
        n++;
    }
    /** O que está apertado mudou. t: no relógio de System.nanoTime. */
    synchronized void press(double t, int held) { double s = t - fix + shift; if (m < PRESSES && !Double.isNaN(s)) { when[m] = (float) s; what[m++] = held; } }
    /** Um aviso chegou ms depois de as regras passarem da hora dele. */
    synchronized void behind(double ms) { heard.add(ms); }

    /* A linha do tempo: por trecho, quadros, leituras e ms de cada leitura. Cheia, junta de dois em dois. */
    private double span = 5000;
    private final double[][] bins = new double[BINS][5];
    private void bin(double song, int kind, double ms) {
        if (song < first || Double.isNaN(first)) return;
        while (song - first >= span * BINS) { for (int i = 0; i < BINS; i++) for (int j = 0; j < 5; j++) bins[i][j] = i * 2 < BINS ? bins[i * 2][j] + bins[i * 2 + 1][j] : 0; span *= 2; }
        double[] b = bins[(int) ((song - first) / span)];
        if (kind == 0) { b[0]++; b[1] += ms; } else if (kind == 1) b[2]++; else { b[3]++; b[4] += ms; }
    }

    /* ---------------------------------------------- por que a nota se perdeu */

    static final int AWAY = 0, ALMOST = 1, OTHER = 2, STUCK = 3, EARLY = 4, LATE = 5, UNHEARD = 6, NONE = 7;
    private static final String[] WHY = {"sem mão na imagem", "quase encostou", "encostou outro dedo", "o dedo não tinha soltado da nota de antes", "cedo demais", "tarde demais", "na hora, mas o jogo soube depois ou faltou a outra mão", "mão à vista, sem toque"};
    /** A causa de uma pista perdida, e em got o quanto: ms fora da hora, ou a distância do polegar. */
    private int why(int ms, int lane, double[] got) {
        int w = rules.late, was = 0, bit = 1 << lane, start = 0;
        double best = NaN;
        boolean other = false;
        for (int i = 0; i < m; i++) {
            int down = what[i] & ~was;
            double off = when[i] - ms;
            if (when[i] < ms - w) start = what[i];
            if ((down & bit) != 0 && Math.abs(off) <= NEAR && !(Math.abs(best) <= Math.abs(off))) best = off;
            other |= (down & ~bit) != 0 && Math.abs(off) <= w && mine(lane, down & ~bit);
            was = what[i];
        }
        got[0] = best;
        if (Math.abs(best) <= w) return UNHEARD;
        if ((start & bit) != 0) return STUCK;
        if (other) return OTHER;
        boolean seen = false;
        double near = NaN;
        for (int i = 0; i < n; i++) {
            if (Math.abs(at[i] - ms) > w || gaps[i * 3] < 0) continue;
            if (!pinch) { seen = true; continue; }
            for (int f = 0; f < 3; f++) if (Hands.laneOf(hand[i], f, lanes) == lane) { seen = true; if (!(near <= gaps[i * 3 + f])) near = gaps[i * 3 + f]; }
        }
        if (!seen) return AWAY;
        if (!Double.isNaN(best)) return best < 0 ? EARLY : LATE;
        got[0] = near;
        return near < Hands.FREE ? ALMOST : NONE;
    }
    private static final double NaN = Double.NaN;
    /** Na pinça, só o dedo errado da mesma mão conta: a outra mão toca as notas dela. */
    private boolean mine(int lane, int down) { int left = lanes + 1 >> 1; return !pinch || (down & (lane < left ? (1 << left) - 1 : ~((1 << left) - 1))) != 0; }

    /** As causas de todas as perdidas até agora: quantas de cada, e as primeiras, uma a uma. */
    synchronized int[] causes(StringBuilder some) {
        int[] c = new int[WHY.length];
        double[] got = new double[1];
        int told = 0;
        for (Rules.Note x : rules.notes) {
            if (x.st != 2 || x.ms < first || x.ms > last - DROP && x.ms > rules.now) continue;
            for (int l = 0; l < lanes; l++) if ((x.mask >> l & 1) != 0) {
                int k = why(x.ms, l, got);
                c[k]++;
                if (some != null && told++ < 24) some.append(told == 1 ? "" : "; ").append(num(x.ms / 1000.0)).append("s p").append(l + 1).append(' ').append(SHORT[k]).append(Double.isNaN(got[0]) ? "" : k == ALMOST || k == NONE ? " " + two(got[0]) : k == EARLY || k == LATE || k == UNHEARD ? " " + Math.round(got[0]) : "");
            }
        }
        return c;
    }
    private static final String[] SHORT = {"sem mão", "quase", "outro", "preso", "cedo", "tarde", "na hora", "sem toque"};

    /** Vale a pena guardar? */
    synchronized boolean worth() { return last - first > 5000 && rules.hits + rules.misses > 0; }

    /** O texto do registro. head: o que só quem chama sabe, como o jeito e a câmera. */
    synchronized String text(String head, String eyes) {
        StringBuilder o = new StringBuilder(head);
        double secs = Math.max(1, (last - first) / 1000);
        int all = rules.hits + rules.misses;
        o.append("\nnotas: ").append(rules.hits).append(" certas de ").append(all).append(" (").append(all == 0 ? 0 : rules.hits * 100 / all).append("%), ").append(Math.round(secs)).append(" s; maior sequência ").append(rules.best);
        StringBuilder some = new StringBuilder();
        int[] c = causes(some);
        int sum = 0;
        for (int v : c) sum += v;
        o.append("\nperdidas, por pista:");
        if (sum == 0) o.append(" nenhuma");
        Integer[] by = {0, 1, 2, 3, 4, 5, 6, 7};
        Arrays.sort(by, (a, b) -> c[b] - c[a]);
        for (int k : by) if (c[k] > 0) o.append("\n  ").append(c[k]).append(" (").append(Math.round(c[k] * 100f / sum)).append("%) ").append(WHY[k]);
        Some off = new Some();
        for (Rules.Note x : rules.notes) if (x.st == 1) off.add(x.off);
        o.append("\nacertos saem em ").append(num(off.of(0.5))).append(" ms (de ").append(num(off.of(0.1))).append(" a ").append(num(off.of(0.9))).append("; menos de zero é cedo); acerto do tempo ").append(Math.round(fix)).append(" ms, espera ").append(lag.line());
        o.append("\navisos depois da hora: ").append(heard.n * heard.every).append(heard.n == 0 ? "" : ", " + heard.line() + " ms");
        if (n > 0) {
            o.append("\nonde vai o tempo de cada leitura, em ms:");
            for (int i = 0; i < part.length; i++) o.append("\n  ").append(PART[i]).append(' ').append(part[i].line());
            o.append("\n  procurar a mão ").append(seek.line()).append(", ").append(seek.n * seek.every).append(" vezes");
            for (int k = 0; k < 2; k++) {
                Side d = side[k];
                o.append("\nmão ").append(k + 1).append(": ").append(num(d.n / secs)).append(" leituras/s, à vista em ").append(d.n == 0 ? 0 : Math.round(d.seen * 100f / d.n)).append("%; perdida ").append(d.gone).append("x (").append(d.edge).append(" na beira, ").append(d.blur).append(" no meio), por ").append(d.out.line()).append(" ms; confiança ").append(two(d.sure.of(0.5))).append(", ao perder ").append(two(d.weak.of(0.5))).append("; palma ").append(num(d.wide.of(0.5))).append("% da altura");
            }
            o.append("\nluz da imagem ").append(num(light.of(0.5))).append(" de 255, a menor ").append(num(light.of(0)));
        }
        if (blind > 0) o.append("\nsem leitor por ").append(Math.round(blind)).append(" ms");
        o.append("\nquadro do jogo ").append(frame.line()).append(" ms, ").append(Math.round(lostFrame)).append(" acima de 40");
        line(o, "\na cada " + Math.round(span / 1000) + " s, leituras/s das duas mãos:", 2); line(o, "\n  ms de leitura:", 4); line(o, "\n  quadros/s:", 0);
        if (hot.length > 0) { o.append("\n  aquecimento (0 a 6):"); for (float v : hot) o.append(' ').append((int) v); }
        if (!eyes.isEmpty()) o.append("\n").append(eyes);
        if (some.length() > 0) o.append("\nprimeiras perdidas (segundo, pista, causa): ").append(some);
        return o.toString();
    }
    private void line(StringBuilder o, String title, int kind) {
        o.append(title);
        for (int i = 0; i < BINS && i * span < last - first; i++) {
            double[] b = bins[i];
            double part = Math.min(span, last - first - i * span) / 1000;
            o.append(' ').append(kind == 4 ? b[3] == 0 ? "-" : "" + Math.round(b[4] / b[3]) : part < 1 ? "-" : "" + Math.round(b[kind] / part));
        }
    }
    private static String num(double v) { return Double.isNaN(v) ? "?" : Math.abs(v) >= 100 ? "" + Math.round(v) : String.format(Locale.ROOT, "%.1f", v); }
    private static String two(double v) { return Double.isNaN(v) ? "?" : String.format(Locale.ROOT, "%.2f", v); }
}
