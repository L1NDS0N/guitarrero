package br.guitarrero;

/** O que a mão fez, na hora em que fez: igual a web/js/air.js, conferido por roteiro. As regras correm lag ms atrás do som, e aí todo beliscão já chegou. */
final class Air {
    final double lag, fix;
    private final java.util.ArrayList<double[]> line = new java.util.ArrayList<>();
    private int held, last;
    Air(double lag, double fix) { this.lag = lag; this.fix = fix; }

    /** Cada mão tem o seu ritmo: o aviso de uma pode chegar depois do de um instante mais novo da outra, e entra no lugar dele. */
    synchronized void put(double t, int held) {
        double at = t - fix;
        int diff = held ^ last, i = line.size();
        while (i > 0 && line.get(i - 1)[0] > at) { double[] e = line.get(--i); e[1] = (int) e[1] ^ diff; }
        line.add(i, new double[] {at, (i > 0 ? (int) line.get(i - 1)[1] : this.held) ^ diff});
        last = held;
    }
    /** now: o mesmo relógio de put. Devolve as pistas seguradas e as apertadas agora. */
    synchronized int[] read(double now) {
        int down = 0;
        while (!line.isEmpty() && line.get(0)[0] <= now - lag) { int h = (int) line.remove(0)[1]; down |= h & ~held; held = h; }
        return new int[] {held | down, down};
    }
}
