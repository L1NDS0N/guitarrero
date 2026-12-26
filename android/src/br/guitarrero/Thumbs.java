package br.guitarrero;

/** Notas para quem toca na tela: igual a web/js/thumbs.js, conferido por roteiro. */
final class Thumbs {
    static final int IN = 1, UP = 2;                        // para o meio da tela e para cima; para fora não há espaço
    private static final int[][] FOUR = {{IN, IN}, {UP, UP}, {IN, UP}, {UP, IN}};

    static int side(int lane, int lanes) { return lane < (lanes + 1 >> 1) ? 0 : 1; }

    static Rules.Note[] fit(Rules.Note[] notes, int lanes, int diff, boolean split, boolean easy) {
        int left = lanes + 1 >> 1, turn = 0, last = -8000;
        int[] end = {-1, -1};
        Rules.Note[] who = {null, null};
        for (int i = 0; i < notes.length; i++) {
            Rules.Note n = notes[i];
            int c = n.worth = Integer.bitCount(n.mask), a = Integer.numberOfTrailingZeros(n.mask), b = 31 - Integer.numberOfLeadingZeros(n.mask);
            if (split || c > 2) {
                int s = side(a, lanes);
                if (c == 1) { if (n.ms < end[s] && n.ms >= end[1 - s]) a = b = s == 1 ? left - 1 : left; }      // polegar preso na nota longa: vai para o outro
                else if (s == side(b, lanes)) { if (s == 1) a = left - 1; else b = left; }
                for (int t = 0; t < 2; t++) if ((t == side(a, lanes) || t == side(b, lanes)) && n.ms < end[t]) {     // os dois presos: a longa acaba antes
                    Rules.Note h = who[t];
                    int room = n.ms - h.ms - 120;
                    h.sus = room >= 120 ? room : 0;
                    for (int k = 0; k < 2; k++) if (who[k] == h) end[k] = h.ms + h.sus;
                }
                n.mask = 1 << a | 1 << b;
            }
            if (c > 2) {
                if (c > 4) n.pull = new int[] {UP, UP};
                else if (c == 4) n.pull = FOUR[turn % 4];
                else { n.pull = new int[2]; n.pull[turn % 2] = diff > 2 && (turn & 2) != 0 ? UP : IN; }
                turn++;
            } else if (easy && diff < 2 && c == 1 && n.sus == 0 && n.ms - last >= 8000 && (i == 0 || n.ms - notes[i - 1].ms >= 600) && (i + 1 == notes.length || notes[i + 1].ms - n.ms >= 600)) {
                n.pull = new int[2];
                n.pull[side(a, lanes)] = IN;
                n.soft = true;
                last = n.ms;
            }
            for (int l : new int[] {a, b}) { int t = side(l, lanes); end[t] = n.ms + n.sus; who[t] = n; }
        }
        return notes;
    }

    /** Com a mão na frente da câmera: no máximo uma nota de cada lado, e nada de arrastar. */
    static Rules.Note[] air(Rules.Note[] notes, int lanes, int diff) {
        for (Rules.Note n : fit(notes, lanes, diff, true, false)) n.pull = null;
        return notes;
    }

    /** Arrastar de um dedo nos últimos HOLD ms -> bits para Rules.step; 0 se ainda não valeu. Na diagonal valem as duas direções. */
    static final int HOLD = 300;
    static int swipe(int side, float dx, float dy) {
        float across = side == 1 ? -dx : dx, up = -dy;
        if (Math.hypot(dx, dy) < 30) return 0;
        return ((across > 0 && across > Math.abs(up) * 0.6f ? IN : 0) | (up > 0 && up > Math.abs(across) * 0.6f ? UP : 0)) << side * 2;
    }
}
