package br.guitarrero;

/** Mexer o celular, o manche ou as setas: inclinar devagar ondula a nota segurada; um tranco quebra a garrafa. Não muda pontos.
 *  Contas puras, iguais às de web/js/tilt.js, conferidas por tests/tilt_test.mjs. O sensor chega de outra thread. */
final class Tilt {
    static final int OFF = 0, LIGHT = 1, NORMAL = 2, STRONG = 3;        // quanto é preciso balançar
    private static final double[] PUSH = {Double.POSITIVE_INFINITY, 6, 9, 14};       // m/s² do tranco, já sem a gravidade e sem o estalo do dedo na tela
    private static final double G = 9.81;
    static final int FIRM = 0, EASY = 1, LOOSE = 2;         // quanto é preciso inclinar
    private static final double[] DEAD = {0.07, 0.04, 0.03}, FULL = {0.44, 0.23, 0.115};        // radianos: até onde é só a mão (4, 2,3 e 1,7 graus) e onde a corda chega ao máximo (25, 13 e 6,6)
    private static final int BACK = 350, REST = 400, ROUGH = 250;       // ms: para o tranco voltar, para valer outro, e sem inclinação depois dele

    volatile int sense = NORMAL, lithe = LOOSE;
    volatile boolean seen;                                  // o sensor está falando
    private int keys;
    private final double[][] sticks = new double[2][2];
    private final double[] a = new double[3], g = new double[3], q = new double[3], first = new double[3];
    private double t, firstAt, quietAt, roughAt, base, bend, now;
    private boolean armed, rough, shaken;

    Tilt() { reset(); }
    synchronized void reset() {
        seen = rough = shaken = false; armed = true;
        t = quietAt = bend = 0; roughAt = -1e9; firstAt = base = now = Double.NaN;
    }
    private static double clamp(double v, double lo, double hi) { return Math.min(hi, Math.max(lo, v)); }
    private static double ease(double dt, double ms) { return 1 - Math.exp(-dt / ms); }
    private static double size(double[] v) { return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); }

    /** Eixos do aparelho -> eixos da tela. rot: 0, 90, 180 ou 270. */
    static double[] upright(double x, double y, int rot) { return rot == 90 ? new double[] {-y, x} : rot == 180 ? new double[] {-x, -y} : rot == 270 ? new double[] {y, -x} : new double[] {x, y}; }

    /** Acelerômetro com a gravidade, em m/s², nos eixos da tela (x para a direita, y para cima, z para quem olha); at em ms. */
    synchronized void move(double x, double y, double z, double at) {
        double dt = at - t;
        t = at;
        a[0] = x; a[1] = y; a[2] = z;
        if (!seen || dt < 0 || dt > 300) { for (int i = 0; i < 3; i++) { g[i] = a[i]; q[i] = 0; } firstAt = Double.NaN; seen = true; quietAt = at; return; }
        double trust = Math.max(0.05, 1 - Math.abs(size(a) - G) / 2), slow = ease(dt, 90) * trust, quick = ease(dt, 35);       // no meio do tranco o sensor não diz onde é embaixo
        for (int i = 0; i < 3; i++) { g[i] += (a[i] - g[i]) * slow; q[i] += (a[i] - g[i] - q[i]) * quick; }
        double f = size(q), push = PUSH[sense];
        if (f >= push * 0.6) roughAt = at;
        rough = at - roughAt < ROUGH;
        if (f >= push / 2) quietAt = at;
        if (at - quietAt >= REST) armed = true;
        if (f < push) return;
        double turn = at - firstAt <= BACK ? (first[0] * q[0] + first[1] * q[1] + first[2] * q[2]) / (size(first) * f) : 1;
        if (turn < -0.5) { shaken |= armed; armed = false; firstAt = Double.NaN; }        // foi e voltou: é tranco. Girar o aparelho vai e fica
        else if (turn > 0.5) { System.arraycopy(q, 0, first, 0, 3); firstAt = at; }
    }
    /** Houve um tranco desde a última pergunta? */
    synchronized boolean take() { boolean s = shaken; shaken = false; return s; }

    /** Manche k (0 esquerdo, 1 direito), de -1 a 1. */
    synchronized void stick(int k, double x, double y) { sticks[k][0] = x; sticks[k][1] = y; }
    /** Seta: dir -1 esquerda, 1 direita. */
    synchronized void arrow(int dir, boolean down) { int b = dir < 0 ? 1 : 2; keys = down ? keys | b : keys & ~b; }

    /** Quanto o lado direito da tela desceu, em radianos; vale com o aparelho em pé ou deitado no colo. */
    private double lean() { double n = size(g); return n < 1 ? 0 : Math.asin(clamp(-g[0] / n, -1, 1)); }

    /** A cada quadro. holding: há nota longa na mão; taken: a meia-lua ou a lua cheia está pedindo o manche (#22). De -1 a 1, quanto a corda ondula. */
    synchronized double step(double at, boolean holding, boolean taken) {
        double dt = Double.isNaN(now) ? 0 : clamp(at - now, 0, 100), to = 0;
        now = at;
        if (!holding) base = Double.NaN;
        else {
            if (Double.isNaN(base) && seen) base = lean();  // cada pessoa segura de um jeito: conta de como estava quando a nota começou
            if (seen && sense != OFF && !rough) { double d = lean() - base, dead = DEAD[lithe]; to = Math.signum(d) * clamp((Math.abs(d) - dead) / (FULL[lithe] - dead), 0, 1); }
            int key = (keys >> 1) - (keys & 1);
            if (key != 0) to = key;
            if (!taken) for (double[] s : sticks) { double r = clamp((Math.sqrt(s[0] * s[0] + s[1] * s[1]) - 0.25) / 0.65, 0, 1); if (r > Math.abs(to)) to = s[0] < 0 ? -r : r; }
        }
        bend += (to - bend) * ease(dt, 50);
        if (Math.abs(bend) < 0.01 && to == 0) bend = 0;
        return bend;
    }
    /** O desenho da ondulação: para o lado, em pontos da esteira. q: 0 nos alvos, 1 no fundo. */
    static double sway(double bend, double t, double q) { return bend * Math.sin(Math.PI * q) * (10 + 8 * Math.sin(4 * Math.PI * q + t / 80)); }
}
