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
    static final class Sack {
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
    /** Marcas da música (moves no arquivo das notas, #152): o que a mão do guitarrista fez, {saída, chegada, gesto, semitons}. A que vai da nota a até a b, ou null. Sem marcas no arquivo (null), vale o sorteio. */
    static final int SLIDE = 1, BEND = 2, TIED = 3;
    static int[] told(int[][] moves, int how, Rules.Note a, Rules.Note b) {
        if (moves != null) for (int[] m : moves) if (m[2] == how && Math.abs(m[0] - a.ms) <= 3 && Math.abs(m[1] - b.ms) <= 3) return m;
        return null;
    }
    /** Para onde vai a altura desta nota enquanto ela soa: a corda puxada, ou o slide que sai dela. */
    private static int[] went(int[][] moves, Rules.Note n) {
        for (int[] m : moves) if (m[2] != TIED && Math.abs(m[0] - n.ms) <= 3) return m;
        return null;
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
    static Rules.Note[] fit(Rules.Note[] notes, int lanes, int diff, boolean split, boolean easy) { return fit(notes, lanes, diff, split, easy, false, false, null); }
    /** flat: sem seta nenhuma, para a sala que joga sem elas; a combinação continua em dois botões. pins: o dedo aperta o próprio pino, e só a combinação de três ou mais sai do lugar.
     *  moves: as marcas da música; com elas, a seta em nota solta só vem onde a altura anda (bend, ou slide que não coube nos dedos), e aponta para onde ela vai. */
    static Rules.Note[] fit(Rules.Note[] notes, int lanes, int diff, boolean split, boolean easy, boolean flat, boolean pins, int[][] moves) {
        boolean real = moves != null && diff > 1;
        int left = lanes + 1 >> 1, last = -8000, seed = diff * 8 + lanes;
        for (Rules.Note n : notes) seed = ((seed ^ n.ms - notes[0].ms) * 16777619 ^ n.mask) * 16777619;
        Sack thumb = new Sack(seed, 0, 0, 1, 1), way = new Sack(seed + 1, IN, UP, OUT, DOWN), alone = new Sack(seed + 2, IN, UP, OUT, DOWN), both = new Sack(seed + 3, 0, 1, 2, 3, 4, 5, 6, 7), five = new Sack(seed + 4, 0, 1, 2, 3);
        int[] end = {-1, -1};
        Rules.Note[] who = {null, null};
        for (int i = 0; i < notes.length; i++) {
            Rules.Note n = notes[i];
            int c = n.worth = Integer.bitCount(n.mask), a = Integer.numberOfTrailingZeros(n.mask), b = 31 - Integer.numberOfLeadingZeros(n.mask);
            if (split && !pins || c > 2) {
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
            } else if ((diff < 2 ? easy : split) && c == 1 && (real || n.sus == 0) && n.ms - last >= (real ? 800 : diff < 2 ? 8000 : 5000) && (!real || went(moves, n) != null) && room(notes, i, s, lanes, diff, end[s])) {
                n.pull = new int[2];
                n.pull[s] = !real ? alone.draw() : went(moves, n)[3] > 0 ? UP : DOWN;
                n.soft = true;
                last = n.ms;
            }
            for (int l : new int[] {a, b}) { int t = side(l, lanes); end[t] = n.ms + n.sus; who[t] = n; }
        }
        return notes;
    }

    /** O que a tela fez com as notas, num número só: vai nos lotes da plateia (Tape.k), igual a touchOf em web/js/tape.js. FAIR: sala com ou sem setas, nada que só o toque tenha. */
    static final int TOUCH = 1, SPLIT = 2, EASY = 4, MOONS = 8, PINS = 16, FLAT = 32, NO_SLIDE = 64, NO_TIE = 128, FAIR = 256, AIR = 512, ALL = 1023;
    static void dress(Rules.Note[] notes, int lanes, int diff, int k, int[] beats, boolean[] bar, int[][] moves, int[][] climax) {
        if ((k & TOUCH) == 0) return;
        if ((k & AIR) != 0) { air(notes, lanes, diff); return; }
        fit(notes, lanes, diff, (k & SPLIT) != 0, (k & EASY) != 0, (k & FLAT) != 0, (k & PINS) != 0, moves);
        if ((k & SPLIT) == 0 || diff < 2) return;
        if ((k & MOONS) != 0) Moons.orbit(notes, beats, bar, lanes, diff, climax);
        if ((k & (FAIR | NO_SLIDE)) == 0) glides(notes, lanes, moves);
        if ((k & (FAIR | NO_TIE)) == 0) ties(notes, lanes, moves);
    }

    /** Com a mão na frente da câmera: no máximo uma nota de cada lado, e nada de arrastar. */
    static Rules.Note[] air(Rules.Note[] notes, int lanes, int diff) {
        for (Rules.Note n : fit(notes, lanes, diff, true, false)) { n.pull = null; n.soft = false; }
        return notes;
    }

    /** Slide (#126): uma nota só, que muda de trilho. O dedo aperta a primeira, segura e vai arrastando até o botão vizinho, sem apertar de novo; a chegada é a nota seguinte da música, que passa para esse vizinho.
     *  Depois de fit() e Moons.orbit(), só com os polegares, no Difícil e no Expert. Põe to na primeira e from na chegada, uma apontando para a outra.
     *  Com as marcas da música, só onde a guitarra escorrega de verdade, por mais perto que um esteja do outro, desde que o dedo consiga; sem elas, onde cabe, de vez em quando. */
    private static final int GLIDE_MIN = 280, GLIDE_MAX = 1500, GLIDES = 3500, REAL = 170, REST = 200;      // ms entre a saída e a chegada; ms entre dois slides; e, com as marcas, o mínimo de cada um
    /** Por onde o slide anda, de 0 (na saída) a 1 (na chegada): fica, atravessa e chega. k: quanto do tempo já foi. */
    static double bend(double k) { double q = Math.min(1, Math.max(0, (k - 0.35) / 0.5)); return q * q * (3 - 2 * q); }
    private static boolean alone(Rules.Note n) { return (n.mask & n.mask - 1) == 0 && n.worth <= 1 && n.pull == null && n.moon == 0 && (n.flags & ~1) == 0; }
    static int lane(Rules.Note n) { return 31 - Integer.numberOfLeadingZeros(n.mask); }
    private static boolean uses(Rules.Note n, int side, int lanes) { for (int l = 0; l < lanes; l++) if ((n.mask >> l & 1) != 0 && side(l, lanes) == side) return true; return false; }
    private static boolean firm(Rules.Note n, int[][] moves) { return n.pull != null && !(moves != null && n.soft); }      // seta que o slide não tira
    private static boolean free(Rules.Note n, int[][] moves) { return (n.mask & n.mask - 1) == 0 && n.worth <= 1 && !firm(n, moves) && n.moon == 0 && (n.flags & ~1) == 0; }
    private static boolean two(Rules.Note n) { return Integer.bitCount(n.mask) == 2 && n.worth == 2 && n.pull == null && n.moon == 0 && (n.flags & ~1) == 0; }
    static void glides(Rules.Note[] notes, int lanes, int[][] moves) {
        int left = lanes + 1 >> 1;
        int[] rest = {-1000000000, -1000000000};
        double last = -1e9, busy = -1e9;                    // até quando o polegar de cada lado está preso; fim do último slide; da última seta ou lua
        for (int i = 0; i < notes.length; i++) {
            Rules.Note a = notes[i], b = i + 1 < notes.length ? notes[i + 1] : null, after = i + 2 < notes.length ? notes[i + 2] : null;
            int[] mark = b == null ? null : told(moves, SLIDE, a, b);
            if (mark != null && two(a) && two(b) && left > 1 && lanes - left > 1 && a.from == null && a.ms - last >= REST && b.ms - a.ms >= REAL && a.ms - busy >= 300 && b.ms - a.ms <= GLIDE_MAX && a.ms + a.sus <= b.ms) {      // acorde (#250): os dois polegares andam juntos, para o mesmo lado
                boolean up = mark[3] > 0;
                int[] l = {-1, -1};
                for (int k = lanes - 1; k >= 0; k--) if ((a.mask >> k & 1) != 0) l[side(k, lanes)] = k;
                boolean both = l[0] >= 0 && l[1] >= 0;
                for (int s = 0; s < 2; s++) l[s] = up ? Math.min(l[s], (s == 1 ? lanes : left) - 2) : Math.max(l[s], s == 1 ? left + 1 : 1);
                if (both && !(after != null && after.ms < b.ms + Math.max(250, b.sus + 100)) && a.ms - Math.max(rest[0], rest[1]) >= 200) {
                    for (Rules.Note n : notes) if (n.soft && n.ms > a.ms - 300 && n.ms < b.ms + 300) { n.pull = null; n.soft = false; }
                    a.mask = 1 << l[0] | 1 << l[1]; b.mask = up ? a.mask << 1 : a.mask >> 1; a.to = b; b.from = a; last = b.ms;
                }
            }
            if (b != null && (moves != null ? mark != null && a.from == null && a.ms - last >= REST && b.ms - a.ms >= REAL : a.mask != b.mask && a.ms - last >= GLIDES && b.ms - a.ms >= GLIDE_MIN)
                && free(a, moves) && free(b, moves) && a.ms - busy >= 300 && b.ms - a.ms <= GLIDE_MAX && a.ms + a.sus <= b.ms) {
                int own = side(lane(a), lanes);
                boolean late = after != null && (firm(after, moves) || after.moon > 0) && after.ms < b.ms + 300;
                for (int k = 0; k < (mark != null ? 2 : 1); k++) {        // slide de verdade: se o polegar daquele lado não tem folga, vai o outro
                    int s = k == 0 ? own : 1 - own, l = k == 0 ? lane(a) : s == 1 ? left : left - 1, way = mark != null ? Integer.signum(mark[3]) : side(lane(b), lanes) == s ? Integer.signum(lane(b) - l) : s == 1 ? -1 : 1;
                    int to = near(l + way, s, lanes) ? l + way : near(l - way, s, lanes) ? l - way : -1;
                    Rules.Note next = null;
                    for (int q = i + 2; q < Math.min(notes.length, i + 40) && next == null; q++) if (uses(notes[q], s, lanes)) next = notes[q];
                    if (late || to < 0 || a.ms - rest[s] < 200 || next != null && next.ms < b.ms + Math.max(250, b.sus + 100)) continue;
                    if (mark != null) for (Rules.Note n : notes) if (n.soft && n.ms > a.ms - 300 && n.ms < b.ms + 300) { n.pull = null; n.soft = false; }      // o slide vale mais que a seta
                    a.mask = 1 << l; b.mask = 1 << to; a.to = b; b.from = a; last = b.ms;
                    break;
                }
            }
            for (int t = 0; t < 2; t++) if (uses(a, t, lanes)) rest[t] = a.ms + a.sus;
            if (firm(a, moves) || a.moon > 0) busy = Math.max(a.ms, a.till);
        }
    }
    /** Notas ligadas (#127), uma em cada mão. HAMMER: segura a primeira e bate na segunda, sem soltar. PULL: aperta as duas e solta a primeira, e a segunda soa sem aperto novo. Quando a música sobe é um; quando desce, o outro.
     *  Depois de glides(): to e from são os mesmos, e tie, na segunda nota, diz qual é. No PULL a primeira nota ganha os dois botões, mas continua valendo uma. */
    static final int HAMMER = 1, PULL = 2;
    private static final int TIE_MIN = 150, TIE_MAX = 460, TIES = 2500, NEXT = 900;     // ms entre as duas; ms entre uma ligada e outra; e, com as marcas da música, o mínimo
    /** Aonde chega, no slide, o dedo que está na pista l; -1 se dali não sai nenhum. O slide de um acorde (#250) tem dois caminhos, na mesma ordem dos dois lados. */
    static int goal(Rules.Note b, int l) {
        if (l < 0 || (b.from.mask >> l & 1) == 0) return -1;
        int m = b.mask;
        for (int k = Integer.bitCount(b.from.mask & (1 << l) - 1); k > 0; k--) m &= m - 1;
        return m == 0 ? -1 : Integer.numberOfTrailingZeros(m);
    }
    /** Pista de onde a ligação sai: no PULL, a que se solta. */
    static int source(Rules.Note b) { return 31 - Integer.numberOfLeadingZeros(b.from.mask & ~b.mask); }
    private static boolean busy(Rules.Note n) { return n.pull != null || n.moon > 0 || n.to != null || n.from != null; }
    static void ties(Rules.Note[] notes, int lanes, int[][] moves) {
        int left = lanes + 1 >> 1;
        int[] rest = {-1000000000, -1000000000};
        double last = -1e9, free = -1e9;                    // última ligada; último gesto de outro tipo
        for (int i = 0; i < notes.length; i++) {
            Rules.Note a = notes[i], b = i + 1 < notes.length ? notes[i + 1] : null;
            int[] mark = b == null ? null : told(moves, TIED, a, b);
            if (b != null && (moves != null ? mark != null : a.mask != b.mask) && alone(a) && alone(b) && !busy(a) && !busy(b) && b.ms - a.ms >= TIE_MIN && b.ms - a.ms <= TIE_MAX && a.ms + a.sus <= b.ms
                && a.ms - Math.max(rest[0], rest[1]) >= 150 && a.ms - last >= (mark != null ? NEXT : TIES) && a.ms - free >= 300) {
                int s = side(lane(a), lanes);
                boolean ok = i + 2 >= notes.length || notes[i + 2].ms >= b.ms + Math.max(180, b.sus + 100);
                for (int k = i + 2; k < Math.min(notes.length, i + 40) && ok; k++) ok = !(busy(notes[k]) && notes[k].ms < b.ms + 300);
                if (ok) {
                    boolean up = mark != null ? mark[3] > 0 : b.mask > a.mask;
                    if (side(lane(b), lanes) == s) b.mask = 1 << (s == 1 ? left - 1 : left);
                    a.to = b; b.from = a; b.tie = up ? HAMMER : PULL;
                    if (!up) a.mask |= b.mask;
                    last = b.ms;
                }
            }
            for (int t = 0; t < 2; t++) if (uses(a, t, lanes)) rest[t] = a.ms + a.sus;
            if (busy(a) && (a.to == null || a.to.tie == 0) && a.tie == 0) free = Math.max(a.ms, a.till);
        }
    }
    private static boolean near(int l, int side, int lanes) { return l >= 0 && l < lanes && side(l, lanes) == side; }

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
    /** A volta do dedo (luas no toque): soma o quanto o rumo dele virou, em radianos, para cada lado. Não importa onde fica o centro nem o tamanho da roda; ir e voltar não é girar.
     *  TURNS: com folga, porque o polegar cobre o botão: 115 graus na meia-lua e 285 na inteira. */
    static final double[] TURNS = {0, 2, 5};
    static final class Curl {
        private double x, y, dir = Double.NaN, way, sum, lo, hi;
        Curl(double x, double y) { this.x = x; this.y = y; }
        double add(double nx, double ny) {
            double dx = nx - x, dy = ny - y, d = Math.hypot(dx, dy);
            if (d < 7) return turned();                     // tremor do dedo não tem rumo
            double a = Math.atan2(dy, dx), gap = Double.isNaN(dir) ? 0 : a - dir, t = gap - (gap > Math.PI ? 2 * Math.PI : gap < -Math.PI ? -2 * Math.PI : 0);
            if (Math.abs(t) < 2.2) { sum += t; lo = Math.min(lo, sum); hi = Math.max(hi, sum); } else sum = lo = hi = 0;
            dir = a; x = nx; y = ny; way += d;
            return turned();
        }
        /** O que girou mais: positivo, como o relógio; negativo, ao contrário. Quem errou o lado e voltou começa a contar da virada. */
        double turned() { double a = sum - lo, b = hi - sum; return a >= b ? a : -b; }
        private int far(double s) { return (s >= TURNS[1] && way >= 45 ? 1 : 0) | (s >= TURNS[2] && way >= 90 ? 2 : 0); }
        /** Quatro bits: meia volta e volta inteira como o relógio, e as duas ao contrário. spin os põe no lugar de cada lado. */
        int did() { return far(sum - lo) | far(hi - sum) << 2; }
    }
    /** Bits da volta para Rules.step: como o relógio, do 8º em diante; ao contrário, do 18º, porque do 12º ao 17º são os do slide. */
    static int spin(int side, int did) { return (did & 3) << 8 + side * 2 | did >> 2 << 18 + side * 2; }
}
