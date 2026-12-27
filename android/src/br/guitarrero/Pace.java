package br.guitarrero;

/** O perfil gráfico Automático: mede o ritmo dos quadros e troca de perfil sem susto. Igual a web/js/pace.js, conferido por roteiro: o porquê de cada conta está lá. */
final class Pace {
    static final int LEVELS = 4;                            // 0 Alto, 1 Médio, 2 Leve, 3 Mínimo
    static final int MENU = 0, WAIT = 1, FLOW = 2, PLAZA = 3;        // onde o jogo está: menu, partida sem nota na esteira, com nota, na praça da entrada
    private static final double SLOW = 25, GASP = 40, CHOKE = 66, FINE = 20;
    volatile int level;
    int fails;
    private final double[] ms = new double[256];
    private int n, bad, good, skip = 1, was = MENU, from = -1;       // from e start: perfil e quadro de quando ficou lento
    private double sum, start;
    private boolean climbed, tired, done;

    Pace(int level, int fails) { this.level = level; this.fails = fails; }
    void rest() { n = 0; sum = 0; }
    boolean frame(double dt, int mood) {
        if (mood != was) {
            boolean late = !done && was == FLOW && bad >= 4;
            was = mood; rest(); good = 0; from = -1;
            if (late) return fall(1);
            if (mood != FLOW) bad = 0;
        }
        if (done || dt <= 0) return false;
        ms[n++] = dt; sum += dt;
        if (n < ms.length && (sum < 1000 || n < 8)) return false;
        java.util.Arrays.sort(ms, 0, n);
        double mid = ms[n >> 1];
        rest();
        if (skip > 0) { skip--; return false; }
        if (mid <= (mood == PLAZA ? CHOKE : SLOW)) {
            bad = 0; from = -1;
            good = mid <= FINE ? good + 1 : 0;
            if (climbed && good >= 20) { climbed = false; fails = 0; }
            if (mood != MENU || level == 0 || climbed || tired || fails >= 3 || good < 8) return false;
            level--; climbed = true; good = 0; skip = 1;
            return true;
        }
        good = 0; bad++;
        if (from < 0) { from = level; start = mid; }
        if (level == LEVELS - 1) {
            if (mood == FLOW || bad < 4 || from == level || mid < start * 0.9) return false;
            level = from; done = true;
            return true;
        }
        if (mid > CHOKE ? bad < 2 : mood == FLOW ? bad < 6 || mid <= GASP : bad < 4) return false;
        return fall(mid > CHOKE ? 2 : 1);
    }
    private boolean fall(int by) {
        bad = 0; skip = 1;
        if (level == LEVELS - 1) return false;
        if (climbed) { fails++; climbed = false; tired = true; }
        level = Math.min(LEVELS - 1, level + by);
        return true;
    }
}
