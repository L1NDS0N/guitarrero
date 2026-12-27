package br.guitarrero;

/** O que a mão fez, na hora em que fez: igual a web/js/air.js, conferido por roteiro. As regras correm lag ms atrás do som, e aí todo beliscão já chegou. */
final class Air {
    final double lag, fix;
    private final java.util.ArrayDeque<double[]> line = new java.util.ArrayDeque<>();
    private int held;
    Air(double lag, double fix) { this.lag = lag; this.fix = fix; }

    synchronized void put(double t, int held) { line.add(new double[] {t - fix, held}); }
    /** now: o mesmo relógio de put. Devolve as pistas seguradas e as apertadas agora. */
    synchronized int[] read(double now) {
        int down = 0;
        while (!line.isEmpty() && line.peek()[0] <= now - lag) { int h = (int) line.poll()[1]; down |= h & ~held; held = h; }
        return new int[] {held | down, down};
    }
}
