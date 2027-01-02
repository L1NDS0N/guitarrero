package br.guitarrero;

/** O que a mão fez, na hora em que fez: igual a web/js/air.js, conferido por roteiro. As regras correm lag ms atrás do som, e aí todo beliscão já chegou. */
final class Air {
    private static final double SLOWER = 0.05, FASTER = 0.02;      // quanto a espera muda por ms: as regras andam 5% mais devagar, ou 2% mais depressa, e ninguém nota
    final double fix;
    volatile double lag, want;                              // a espera de agora, e a que a leitura pede: ela muda no meio da música (#242)
    private double now = Double.NaN;
    volatile Diary diary;                                   // os registros desta partida, ou null
    private final java.util.ArrayList<double[]> line = new java.util.ArrayList<>();
    private int held, last;
    Air(double lag, double fix) { this.lag = want = lag; this.fix = fix; }

    /** Cada mão tem o seu ritmo: o aviso de uma pode chegar depois do de um instante mais novo da outra, e entra no lugar dele. */
    synchronized void put(double t, int held) {
        double at = t - fix;
        Diary d = diary;
        if (d != null) { d.press(t, held); if (at < now - lag) d.behind(now - lag - at); }
        int diff = held ^ last, i = line.size();
        while (i > 0 && line.get(i - 1)[0] > at) { double[] e = line.get(--i); e[1] = (int) e[1] ^ diff; }
        line.add(i, new double[] {at, (i > 0 ? (int) line.get(i - 1)[1] : this.held) ^ diff});
        last = held;
    }
    /** now: o mesmo relógio de put. Devolve as pistas seguradas e as apertadas agora. A espera vai aos poucos até want. */
    synchronized int[] read(double now) {
        double ms = Double.isNaN(this.now) ? 0 : Math.max(0, now - this.now);
        this.now = now;
        lag += Math.max(-ms * FASTER, Math.min(ms * SLOWER, want - lag));
        int down = 0;
        while (!line.isEmpty() && line.get(0)[0] <= now - lag) { int h = (int) line.remove(0)[1]; down |= h & ~held; held = h; }
        return new int[] {held | down, down};
    }
    /** O quanto a pessoa saiu do compasso, pelo meio das batidas: vira o fix. Com poucas, ou espalhadas demais, NaN. */
    static double fixOf(double[] offs) {
        double[] s = offs.clone();
        java.util.Arrays.sort(s);
        int n = s.length;
        return n < 5 || s[(int) (n * 0.75)] - s[(int) (n * 0.25)] > 90 ? Double.NaN : Math.min(200, Math.max(-60, Math.round(s[n >> 1])));
    }
    private static final int SPARE = 12, LEAST = 30, MOST = 400;      // ms, como em air.js
    /** Quanto esperar: cabe o atraso de 95% das imagens. ages: ms entre a imagem e a resposta. */
    static double lagOf(double[] ages, double fix) {
        double[] s = ages.clone();
        java.util.Arrays.sort(s);
        return Math.min(MOST, Math.max(LEAST, Math.round((s.length > 0 ? s[Math.min(s.length - 1, (int) (s.length * 0.95))] : 100) + fix + SPARE)));
    }
}
