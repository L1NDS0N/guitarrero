package br.guitarrero;

/** Notas para quem toca na tela: igual a web/js/thumbs.js, conferido por roteiro. */
final class Thumbs {
    static final int IN = 1, UP = 2, OUT = 3, DOWN = 4;     // para o meio da tela, para cima, para fora e para baixo
    private static final int[][] PAIRS = {{IN, IN}, {UP, UP}, {OUT, OUT}, {DOWN, DOWN}, {IN, UP}, {UP, IN}, {IN, OUT}, {OUT, IN}};      // os dois polegares; 5 notas, só os quatro primeiros
    /** Para onde a seta vai na tela. */
    static int dx(int dir, int side) { return dir == UP || dir == DOWN ? 0 : (dir == IN) == (side == 0) ? 1 : -1; }
    static int dy(int dir) { return dir == UP ? -1 : dir == DOWN ? 1 : 0; }

    static int side(int lane, int lanes) { return lane < (lanes + 1 >> 1) ? 0 : 1; }

    /** Saquinho: tira uma de cada até acabar, sem repetir a última quando dá. A semente vem das notas: a mesma música sorteia sempre igual, aqui e na web. */
    private static final class Sack {
        private final int[] all;
        private final java.util.List<Integer> bag = new java.util.ArrayList<>();
        private int x, last = -1;
        Sack(int seed, int... all) { x = seed == 0 ? 1 : seed; this.all = all; }
        int draw() {
            if (bag.isEmpty()) for (int v : all) bag.add(v);
            x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
            int k = (x >>> 8) % bag.size();
            if (bag.get(k) == last) k = (k + 1) % bag.size();
            return last = bag.remove(k);
        }
    }
    /** Nota solta com tempo para arrastar: o polegar chega descansado e não volta logo a apertar. */
    private static boolean room(Rules.Note[] notes, int i, int s, int lanes, int diff, int free) {
        int ms = notes[i].ms, next = i + 1 < notes.length ? notes[i + 1].ms - ms : 1 << 30;
        if (diff < 2) return (i == 0 || ms - notes[i - 1].ms >= 600) && next >= 600;
        if (ms - free < 250 || next < 200) return false;
        for (int k = i + 1; k < notes.length && notes[k].ms - ms < 380; k++) if ((notes[k].mask & notes[k].mask - 1) != 0 || side(Integer.numberOfTrailingZeros(notes[k].mask), lanes) == s) return false;
        return true;
    }

    /** split: "Só com os polegares", que no Difícil e no Expert traz seta também em nota solta. easy: notas de arrastar no Fácil e no Médio. */
    static Rules.Note[] fit(Rules.Note[] notes, int lanes, int diff, boolean split, boolean easy) { return fit(notes, lanes, diff, split, easy, false); }
    /** flat: sem seta nenhuma, para a sala que joga sem elas; a combinação continua em dois botões. */
    static Rules.Note[] fit(Rules.Note[] notes, int lanes, int diff, boolean split, boolean easy, boolean flat) {
        int left = lanes + 1 >> 1, last = -8000, seed = diff * 8 + lanes;
        for (Rules.Note n : notes) seed = ((seed ^ n.ms - notes[0].ms) * 16777619 ^ n.mask) * 16777619;
        Sack thumb = new Sack(seed, 0, 0, 1, 1), way = new Sack(seed + 1, IN, UP, OUT, DOWN), alone = new Sack(seed + 2, IN, UP, OUT, DOWN), both = new Sack(seed + 3, 0, 1, 2, 3, 4, 5, 6, 7), five = new Sack(seed + 4, 0, 1, 2, 3);
        int[] end = {-1, -1};
        Rules.Note[] who = {null, null};
        for (int i = 0; i < notes.length; i++) {
            Rules.Note n = notes[i];
            int c = n.worth = Integer.bitCount(n.mask), a = Integer.numberOfTrailingZeros(n.mask), b = 31 - Integer.numberOfLeadingZeros(n.mask);
            if (split || c > 2) {
                int from = side(a, lanes);
                if (c == 1) { if (n.ms < end[from] && n.ms >= end[1 - from]) a = b = from == 1 ? left - 1 : left; }      // polegar preso na nota longa: vai para o outro
                else if (from == side(b, lanes)) { if (from == 1) a = left - 1; else b = left; }
                for (int t = 0; t < 2; t++) if ((t == side(a, lanes) || t == side(b, lanes)) && n.ms < end[t]) {     // os dois presos: a longa acaba antes
                    Rules.Note h = who[t];
                    int room = n.ms - h.ms - 120;
                    h.sus = room >= 120 ? room : 0;
                    for (int k = 0; k < 2; k++) if (who[k] == h) end[k] = h.ms + h.sus;
                }
                n.mask = 1 << a | 1 << b;
            }
            int s = side(a, lanes);
            if (flat) { /* sala sem setas */ } else if (c > 2) {
                n.pull = new int[2];
                if (c > 3) n.pull = PAIRS[diff < 2 ? 0 : c > 4 ? five.draw() : both.draw()].clone();
                else { int t = thumb.draw(); n.pull[t] = diff < 2 ? IN : way.draw(); }
                last = n.ms;
            } else if ((diff < 2 ? easy : split) && c == 1 && n.sus == 0 && n.ms - last >= (diff < 2 ? 8000 : 5000) && room(notes, i, s, lanes, diff, end[s])) {
                n.pull = new int[2];
                n.pull[s] = alone.draw();
                n.soft = true;
                last = n.ms;
            }
            for (int l : new int[] {a, b}) { int t = side(l, lanes); end[t] = n.ms + n.sus; who[t] = n; }
        }
        return notes;
    }

    /** Com a mão na frente da câmera: no máximo uma nota de cada lado, e nada de arrastar. */
    static Rules.Note[] air(Rules.Note[] notes, int lanes, int diff) {
        for (Rules.Note n : fit(notes, lanes, diff, true, false)) { n.pull = null; n.soft = false; }
        return notes;
    }

    /** Arrastar de um dedo nos últimos HOLD ms -> bits para Rules.step, quatro por lado (os das voltas vêm depois, do 8º em diante, dois por lado); 0 se ainda não valeu. Na diagonal valem as duas direções.
     *  edgeX, edgeY: o dedo chegou à beira da tela, do lado e embaixo; ali não há mais para onde ir, e o caminho curto vale. */
    static final int HOLD = 300;
    static int swipe(int side, float dx, float dy, boolean edgeX, boolean edgeY) {
        float across = side == 1 ? -dx : dx;
        double far = Math.hypot(dx, dy);
        return (go(across, dy, far, IN, false) | go(-dy, across, far, UP, false) | go(-across, dy, far, OUT, edgeX) | go(dy, across, far, DOWN, edgeY)) << side * 4;
    }
    private static int go(float m, float o, double far, int dir, boolean brink) { return m > 0 && m > Math.abs(o) * 0.6f && far >= (brink ? 12 : 30) ? 1 << dir - 1 : 0; }

    /** Seta no manche: o manche apontado para onde ela vai na tela, qualquer um dos dois -> os mesmos bits. Só conta a favor: apontar para outro lado não custa nada. */
    static final int AIM = 600;                             // ms para apontar depois de apertar: com um manche só, são duas setas em seguida
    static int aim(int[] pull, double x, double y) {
        double far = Math.hypot(x, y);
        int bits = 0;
        if (far >= 0.6) for (int s = 0; s < 2; s++) if (pull[s] != 0 && x * dx(pull[s], s) + y * dy(pull[s]) >= far * 0.8) bits |= 1 << s * 4 + pull[s] - 1;
        return bits;
    }
    /** A volta do dedo (luas no toque): soma o quanto o rumo dele virou, em radianos. Não importa onde fica o centro nem o tamanho da roda; ir e voltar não é girar.
     *  TURNS: com folga, porque o polegar cobre o botão: 115 graus na meia-lua e 285 na inteira. */
    static final double[] TURNS = {0, 2, 5};
    static final class Curl {
        private double x, y, dir = Double.NaN, way;
        double sum;
        Curl(double x, double y) { this.x = x; this.y = y; }
        double add(double nx, double ny) {
            double dx = nx - x, dy = ny - y, d = Math.hypot(dx, dy);
            if (d < 7) return sum;                          // tremor do dedo não tem rumo
            double a = Math.atan2(dy, dx), gap = Double.isNaN(dir) ? 0 : a - dir, t = gap - (gap > Math.PI ? 2 * Math.PI : gap < -Math.PI ? -2 * Math.PI : 0);
            sum = Math.abs(t) < 2.2 ? sum + t : 0;
            dir = a; x = nx; y = ny; way += d;
            return sum;
        }
        /** Bits para Rules.step: 1, meia volta; 2, a volta inteira. */
        int did() { double s = Math.abs(sum); return (s >= TURNS[1] && way >= 45 ? 1 : 0) | (s >= TURNS[2] && way >= 90 ? 2 : 0); }
    }
}
