package br.guitarrero;

import java.util.ArrayList;
import java.util.List;

/** Luas do manche (#22): meia-lua (meio giro) e lua cheia (a volta inteira), só com um controle de manche em uso.
 *  Só enfeitam: a nota vale o mesmo, o placar não muda, e errar o giro não custa nada. Igual a web/js/moons.js, conferido por tests/moons_test.mjs.
 *  No toque (#115), com os polegares, no Difícil e no Expert: o dedo dá a volta em torno do botão, e quem não dá perde a nota. orbit marca as notas, onde a música explode (#164); quem julga é Rules. */
final class Moons {
    static final int HALF = 1, FULL = 2, TWIN = 4;            // TWIN: as duplas, só no aviso (near)
    private static final int OPEN = 400, SOON = 1300, REST = 500, BARS = 8, APART = 4000;             // ms antes da nota em que o giro já vale, e em que sai o aviso; compassos de uma frase; ms entre duas luas
    private static final int[] SHUT = {0, 700, 1000}, GAP = {0, 300, 500};   // ms depois da nota; folga até a seguinte
    private static final double[] NEED = {0, Math.PI * 0.8, Math.PI * 1.7};  // quanto girar, com folga

    static final class Moon { final Rules.Note n; final int kind; Moon(Rules.Note n, int kind) { this.n = n; this.kind = kind; } }

    /** Com as marcas da música (moves), a lua só vem em nota que fica soando, sem outro gesto nela nem logo depois. */
    private static boolean rings(Rules.Note n, int[][] moves) {
        if (moves == null) return true;
        for (int[] m : moves) if (m[1] >= n.ms - 3 && m[0] <= n.ms + 1100) return false;
        return n.sus > 0;
    }
    /** Uma lua no fim de cada frase de 8 compassos, na última nota solta com folga em volta; depois de três meias, a cheia. bar: por batida, se abre compasso. */
    static List<Moon> pick(Rules.Note[] notes, int[] beats, boolean[] bar, int[][] moves) {
        int[] room = new int[notes.length];
        for (int i = 0; i < notes.length; i++) {
            Rules.Note n = notes[i];
            if (!rings(n, moves) || (n.mask & n.mask - 1) != 0 || n.pull != null || (n.flags & ~1) != 0 || i > 0 && n.ms - notes[i - 1].ms < 180) continue;
            int free = i + 1 < notes.length ? notes[i + 1].ms - n.ms : 1000000000;
            room[i] = free >= GAP[FULL] ? FULL : free >= GAP[HALF] ? HALF : 0;
        }
        return phrases(notes, room, beats, bar);
    }
    /** room: que lua cabe em cada nota; a cheia vem depois de três meias. */
    private static List<Moon> phrases(Rules.Note[] notes, int[] room, int[] beats, boolean[] bar) {
        List<Moon> out = new ArrayList<>();
        List<Integer> bars = new ArrayList<>();
        for (int i = 0; i < beats.length; i++) if (bar[i]) bars.add(beats[i]);
        int last = -APART, halves = 0;
        for (int b = 0, i = 0; b < bars.size(); b += BARS) {
            int end = b + BARS < bars.size() ? bars.get(b + BARS) : 1000000000, want = halves < 3 ? HALF : FULL, best = -1;
            for (; i < notes.length && notes[i].ms < end; i++) if (room[i] > 0 && notes[i].ms - last >= APART && (best < 0 || Math.min(room[i], want) >= Math.min(room[best], want))) best = i;
            if (best < 0) continue;
            int kind = Math.min(room[best], want);
            out.add(new Moon(notes[best], kind)); last = notes[best].ms; halves = kind == FULL ? 0 : halves + 1;
        }
        return out;
    }

    /* ------------------------------------------------ as luas do toque */

    /** O desenho de uma volta, num número: 1 + 2 * onde começa (0 em cima, 1 à direita, 2 embaixo, 3 à esquerda) + 1 se vai ao contrário do relógio. São as oito meias-luas de cada polegar. 0: este polegar não gira. */
    static int start(int turn) { return turn - 1 >> 1; }
    static int way(int turn) { return (turn - 1 & 1) != 0 ? -1 : 1; }
    private static final int UP_LEFT = 5, UP_RIGHT = 6;     // as que sobem de baixo, pela esquerda e pela direita: as duplas só usam estas, e a inteira é sempre UP_LEFT, um giro só de jeito
    private static final int[][] PAIRS = {{UP_LEFT, UP_RIGHT}, {UP_RIGHT, UP_LEFT}, {UP_LEFT, UP_LEFT}, {UP_RIGHT, UP_RIGHT}};      // giros opostos e iguais
    static boolean twin(Rules.Note n) { return n.turn != null && n.turn[0] > 0 && n.turn[1] > 0; }

    private static final double FULLNESS = 0.25;            // o quanto o cheio passa do resto
    private static final int SPAN = 8, DIP = 4, NEAR = 4;   // em batidas: menor trecho, a queda que não o interrompe, e o tanto de cada lado que entra na média
    /** Onde a música está mais cheia, para as notas sem climax (as da casa e as de antes do gerador 7): trechos {início, fim} em ms, pelo tanto de notas e de som seguro em volta de cada batida. */
    static int[][] peaks(Rules.Note[] notes, int[] beats) {
        int n = beats.length - 1;
        List<int[]> out = new ArrayList<>();
        if (n <= 0) return new int[0][];
        double[] full = new double[n], mean = new double[n];
        for (int b = 0, i = 0; b < n; b++) {
            while (i < notes.length && notes[i].ms < beats[b]) i++;
            for (int k = i; k < notes.length && notes[k].ms < beats[b + 1]; k++) full[b] += notes[k].worth;
        }
        for (int b = 0; b < n; b++) {
            int a = Math.max(0, b - NEAR), z = Math.min(n, b + NEAR + 1);
            double v = 0;
            for (int k = a; k < z; k++) v += full[k];
            mean[b] = v / (z - a);
        }
        double[] order = mean.clone();
        java.util.Arrays.sort(order);
        double low = order[(int) Math.floor(n * 0.2)], top = order[(int) Math.floor(n * 0.9)], line = (low + top) / 2;
        if (!(top - low > FULLNESS * top)) return new int[0][];      // toda igual: não há onde explodir
        for (int a = 0, b; a < n; a = b) {
            for (b = a + 1; b < n && mean[b] > line == mean[a] > line; b++);
            if (!(mean[a] > line)) continue;
            int[] was = out.isEmpty() ? null : out.get(out.size() - 1);
            if (was != null && a - was[1] <= DIP) was[1] = b; else out.add(new int[] {a, b});
        }
        List<int[]> ms = new ArrayList<>();
        for (int[] s : out) if (s[1] - s[0] >= SPAN) ms.add(new int[] {beats[s[0]], beats[s[1]]});
        return ms.toArray(new int[0][]);
    }
    private static int beat(int[] beats, int ms) { int b = 0; while (b + 1 < beats.length && beats[b + 1] <= ms + 1) b++; return b; }
    /** As batidas em que cabe uma lua: a entrada de cada trecho cheio, depois de 8 em 8 compassos dentro dele, e o fim dos compridos. Sem trecho nenhum, de 12 em 12 compassos, a partir do oitavo. -> {batida, 1 se é o fim} */
    private static List<int[]> places(int[][] spans, int[] beats, boolean[] bar) {
        List<int[]> out = new ArrayList<>();
        for (int[] s : spans) {
            int from = beat(beats, s[0]), to = beat(beats, s[1]);
            for (int b = from; b == from || b <= to - 16; b += 32) out.add(new int[] {b, 0});
            if (to - from >= 16) out.add(new int[] {to, 1});
        }
        if (spans.length == 0) for (int b = 0, k = 0; b < beats.length; b++) if (bar[b] && k++ % 12 == 8) out.add(new int[] {b, 0});
        return out;
    }

    private static final int[][] WAIT = {{560, 700, 1050}, {500, 620, 950}};      // Difícil e Expert: ms para dar a volta, dupla, meia e inteira
    private static final int[] MOST = {0, 1000, 1500}, ONE = {170, 150};          // o máximo que se espera pela volta; o mínimo entre duas notas do polegar que ficou sozinho
    private static final int READY = 80;                    // o polegar chega solto

    /** Quem escolhe onde as luas vão. */
    private static final class Pick {
        final Rules.Note[] notes; final int lanes, left, one;
        Pick(Rules.Note[] notes, int lanes, int one) { this.notes = notes; this.lanes = lanes; this.one = one; left = lanes + 1 >> 1; }
        static final class Fit { Rules.Note n; int s, kind; double cost, till; final List<Rules.Note> move = new ArrayList<>(); final List<Integer> to = new ArrayList<>(); }
        int side(int l) { return Thumbs.side(l, lanes); }
        boolean uses(int m, int s) { return (s == 1 ? m >> left : m & (1 << left) - 1) != 0; }
        static int low(int m) { return Integer.numberOfTrailingZeros(m); }
        static int end(Rules.Note n) { return n.ms + n.sus; }
        /** O botão do outro polegar no mesmo degrau. */
        int across(int l, int s) { return side(l) == s ? l : s == 1 ? left + Math.min(l, lanes - left - 1) : Math.min(l - left, left - 1); }
        /** O que muda para a nota i virar lua do polegar s (2: dos dois), com o tempo da volta wait, ou null se não cabe. */
        Fit fits(int i, int s, int wait) {
            Rules.Note n = notes[i];
            for (int k = i - 1, seen = 0; k >= 0 && seen < 3 && notes[k].ms > n.ms - 8000; k--) for (int t = 0; t < 2; t++) if (uses(notes[k].mask, t) && (seen >> t & 1) == 0) {
                seen |= 1 << t;
                if (end(notes[k]) > n.ms || (s == 2 || s == t) && n.ms - end(notes[k]) < READY && n.ms - notes[k].ms < 2 * READY) return null;      // polegar ainda preso, ou que mal soltou
            }
            Fit f = new Fit();
            double last = -1e9;
            int k = i + 1;
            for (; k < notes.length && notes[k].ms < n.ms + wait; k++) {
                if (s == 2 || notes[k].moon > 0 || notes[k].ms - last < one) return null;
                if (k + 1 < notes.length && end(notes[k]) > notes[k + 1].ms) return null;
                f.move.add(notes[k]); f.to.add(1 << across(low(notes[k].mask), 1 - s)); last = notes[k].ms;
            }
            if (k < notes.length && notes[k].ms - last < one && uses(notes[k].mask, 1 - s)) return null;
            while (k < notes.length && !(s != 1 && uses(notes[k].mask, 0) || s != 0 && uses(notes[k].mask, 1))) k++;
            double next = k < notes.length ? notes[k].ms : 1e9;
            if (end(n) > next) return null;
            f.till = next - 60; f.n = n; f.s = s;
            return f;
        }
    }
    /** Luas de quem toca na tela, depois de Thumbs.fit: na entrada do refrão e nas explosões (climax, do arquivo das notas; sem ele, peaks). Põe na nota moon (o tipo), turn (a volta de cada polegar) e till (até quando ela vale).
     *  Enquanto um polegar gira, as notas dele passam para o outro botão, e a combinação vira uma nota só, que vale o mesmo (worth). Nem hora, nem duração, nem pontos mudam: se para caber fosse preciso, a lua vai para outra nota. */
    static void orbit(Rules.Note[] notes, int[] beats, boolean[] bar, int lanes, int diff, int[][] climax) {
        int left = lanes + 1 >> 1, hard = diff > 2 ? 1 : 0, seed = diff * 8 + lanes;
        int[] need = WAIT[hard];
        for (Rules.Note n : notes) seed = ((seed ^ n.ms - notes[0].ms) * 16777619 ^ n.mask) * 16777619;
        Thumbs.Sack arcs = new Thumbs.Sack(seed + 5, 1, 2, 3, 4, 5, 6, 7, 8), pairs = new Thumbs.Sack(seed + 6, 0, 1, 2, 3);
        int[][] spans = climax != null && climax.length > 0 ? climax : peaks(notes, beats);
        Pick q = new Pick(notes, lanes, ONE[hard]);
        double last = -1e9;                                 // hora da última lua
        int singles = 0;                                    // quantas de um polegar só, para a inteira
        boolean twin = false;                               // se a última foi dupla
        for (int[] p : places(spans, beats, bar)) {
            int b = p[0];
            boolean close = p[1] == 1;
            int from = beats[Math.max(0, b - (close ? 4 : 1))], to = beats[Math.min(beats.length - 1, b + (close ? 1 : 7))];
            Pick.Fit best = null;
            for (int i = 0; i < notes.length; i++) {
                Rules.Note n = notes[i];
                if (n.ms < from || n.ms >= to || n.ms - last < APART || n.moon > 0) continue;
                int k = b;
                while (k > 0 && beats[k] > n.ms + 40) k--;
                while (k + 1 < beats.length && beats[k + 1] <= n.ms + 40) k++;      // a batida da nota
                boolean on = Math.abs(beats[k] - n.ms) <= 40, both = (n.mask & n.mask - 1) != 0;
                double cost = Math.abs(k - b) * (close ? 0.3 : 0.5) + (on ? bar[k] ? 0 : 0.8 : 1.6) - (n.sus >= need[HALF] ? 1 : 0) + ((n.flags & ~1) != 0 ? 0.5 : 0);
                int s = q.side(Pick.low(n.mask));
                Pick.Fit two = q.fits(i, 2, need[0]);
                if (two != null) { two.kind = HALF; two.cost = cost + (both ? 0 : 0.6) - (twin ? -2 : 3); if (best == null || two.cost < best.cost) best = two; }
                for (int t : new int[] {s, 1 - s}) for (int kind = singles % 3 == 2 ? FULL : HALF; kind >= HALF; kind--) {
                    Pick.Fit go = q.fits(i, t, need[kind]);
                    if (go == null) continue;
                    go.kind = kind; go.cost = cost + go.move.size() * 0.3 + (t == s || both ? 0 : 0.4) - (kind == FULL ? 2 : 0);
                    if (best == null || go.cost < best.cost) best = go;
                }
            }
            if (best == null) continue;
            Rules.Note n = best.n;
            int l = Pick.low(n.mask), high = 31 - Integer.numberOfLeadingZeros(n.mask), far = lanes - 1 - l, s = best.s;
            for (int i = 0; i < best.move.size(); i++) { Rules.Note o = best.move.get(i); o.mask = best.to.get(i); o.pull = null; o.soft = false; }
            twin = s == 2;
            if (twin) n.mask = 1 << l | 1 << (high != l && q.side(high) != q.side(l) ? high : q.side(far) != q.side(l) ? far : q.side(l) == 1 ? left - 1 : left);
            else n.mask = 1 << q.across(q.uses(n.mask, s) ? Pick.low(s == 1 ? n.mask >> left << left : n.mask) : l, s);
            n.pull = null; n.soft = false;
            n.moon = best.kind; n.till = Math.min(n.ms + MOST[best.kind], best.till);
            if (twin) n.turn = PAIRS[pairs.draw()].clone(); else { n.turn = new int[2]; n.turn[s] = best.kind == FULL ? UP_LEFT : arcs.draw(); singles++; }
            last = n.ms;
            for (Rules.Note o : notes) if (o.soft && o.ms >= n.ms && o.ms < n.till + 110) { o.pull = null; o.soft = false; }       // um gesto de cada vez
        }
    }

    /** O fogo que as luas acendem, do mais fraco ao mais forte; quem o desenha é MoonFire. O azul é o da garrafa; o roxo, os dois juntos. Só brilho: nenhum mexe em pontos. */
    static final int NONE = 0, ORANGE = 1, GREEN = 2, BLUE = 3, PURPLE = 4;
    private static final int[] BURN = {0, 5000, 9000};      // ms que o laranja e o verde ficam acesos

    final Rules.Note[] notes;
    final boolean touch;                                    // as do toque já vêm marcadas
    final List<Moon> list;
    boolean on;                                             // o manche está em uso; sem ele, as notas são as de sempre
    int i, count;
    double wonAt = -1e9;                                    // quando a última valeu
    Moon won;
    private final double[] at = {Double.NaN, Double.NaN}, went = {0, 0};     // por manche: ângulo de agora e quanto já girou, em radianos
    private boolean did;
    private final double[] till = {0, -1e9, -1e9};          // no toque: até quando o laranja e o verde queimam
    private boolean both, blue;                             // o verde encontrou o azul; a garrafa já estava acesa
    int fire;                                               // o fogo de agora
    double since;                                           // desde quando
    int lit, lever;                                         // só no quadro em que acontece: o fogo que acendeu; a alavanca, 1 desceu, 2 voltou, 3 escapou
    private Moon taken;                                     // a lua que está na mão

    Moons(Rules.Note[] notes, int[] beats, boolean[] bar, int lanes, int[][] moves) {
        this.notes = notes;
        List<Moon> mine = new ArrayList<>();
        for (Rules.Note n : notes) if (n.moon > 0) mine.add(new Moon(n, n.moon));
        touch = !mine.isEmpty();
        list = touch ? mine : pick(notes, beats, bar, moves);
    }

    Moon next() { return on && i < list.size() ? list.get(i) : null; }
    /** A lua desta nota, para a esteira; 0: nota comum. */
    int of(Rules.Note n) {
        if (on) for (int k = i; k < list.size(); k++) if (list.get(k).n == n) return list.get(k).kind;
        return 0;
    }
    /** Lua na linha, ou o resto do giro que acabou de valer. */
    boolean busy(double now) { Moon m = next(); return on && now - wonAt < REST || m != null && now > m.n.ms - OPEN - 300 && now < m.n.ms + SHUT[m.kind]; }
    /** A lua já está à vista na esteira: hora de dizer o que fazer. */
    int near(double now) { Moon m = next(); return m != null && m.n.ms - now < SOON && now < m.n.ms ? twin(m.n) ? TWIN : m.kind : 0; }
    /** Nota já tocada, à espera do giro. */
    Moon hand() { Moon m = next(); return m != null && m.n.st == (touch ? 3 : 1) ? m : null; }
    /** O que girou mais; negativo: para o outro lado. */
    double spun() { return Math.abs(went[1]) > Math.abs(went[0]) ? went[1] : went[0]; }
    /** De 0 a 1, quanto do giro já foi. */
    double part() {
        Moon m = next();
        if (m == null || !touch) return m == null ? 0 : did ? 1 : Math.min(1, Math.abs(spun()) / NEED[m.kind]);
        return Math.min(m.n.turn[0] > 0 ? half(0) : 1, m.n.turn[1] > 0 ? half(1) : 1);
    }
    /** No toque: quanto da volta daquele polegar já foi; para o lado errado não conta. */
    double half(int s) { Moon m = next(); return m == null || m.n.turn == null || m.n.turn[s] == 0 ? 0 : Math.min(1, Math.max(0, went[s] * way(m.n.turn[s]) / Thumbs.TURNS[m.kind])); }
    /** No toque: quanto o dedo já virou, de cada lado. */
    void curl(double left, double right) { boolean on = next() != null; went[0] = on ? left : 0; went[1] = on ? right : 0; }

    /** Posição do manche k (0 esquerdo, 1 direito), de -1 a 1; gira para qualquer lado. No meio, a conta recomeça. */
    void turn(int k, double x, double y) {
        double r = Math.hypot(x, y);
        if (r < 0.3) { at[k] = Double.NaN; went[k] = 0; return; }
        if (r < 0.5) return;
        double a = Math.atan2(y, x), gap = a - at[k];
        if (!Double.isNaN(at[k])) {
            double d = gap - (gap > Math.PI ? 2 * Math.PI : gap < -Math.PI ? -2 * Math.PI : 0);
            went[k] = Math.abs(d) < 2.4 ? went[k] + d : 0;        // pulo para o outro lado não é giro
        }
        at[k] = a;
        Moon m = next();
        if (m != null && Math.abs(went[k]) >= NEED[m.kind]) did = true;
    }
    /** Que fogo está aceso, e o que acabou de acontecer, para o som. blue: a garrafa está acesa. */
    private void burn(double now, boolean blue) {
        boolean green = now < till[GREEN];
        both = blue && (both || green);                     // o roxo dura enquanto a garrafa durar
        int f = both ? PURPLE : blue ? BLUE : green ? GREEN : now < till[ORANGE] ? ORANGE : NONE;
        lit = f > fire && f != BLUE && (!blue || this.blue) ? f : NONE; this.blue = blue;      // com a garrafa quebrando, quem uiva é o lobisomem, depois de falar (Game.star)
        if (f != fire) { fire = f; since = now; }
    }
    /** De 0 a 1, quanto o fogo está aceso: pega depressa e morre devagar. sp: quanto resta na garrafa, em ms. */
    double heat(double now, double sp) { return Math.max(0, Math.min(1, Math.min((now - since) / 260, (fire == PURPLE ? sp : (fire <= GREEN ? till[fire] : 0) - now) / 900))); }
    boolean step(double now) { return step(now, false); }
    /** Depois das regras: a lua vale quando a nota foi tocada e o giro, feito. true: acabou de valer. blue: Rules.spOn. */
    boolean step(double now, boolean blue) {
        boolean ok = turned(now);
        if (!touch) return ok;
        Moon m = hand();
        lever = ok ? 2 : taken != null && m != taken ? 3 : m != null && taken == null ? 1 : 0; taken = m;
        if (ok) { int k = twin(won.n) ? GREEN : ORANGE; till[k] = now + BURN[k]; }
        burn(now, blue);
        return ok;
    }
    private boolean turned(double now) {
        if (i >= list.size()) return false;
        Moon m = list.get(i);
        if (touch) {                                        // a nota já diz se a volta valeu
            if (m.n.st % 3 == 0) return false;
            i++;
            if (m.n.st == 1) { won = m; wonAt = now; count++; }
            return m.n.st == 1;
        }
        if (now < m.n.ms - OPEN) { went[0] = went[1] = 0; did = false; return false; }
        boolean ok = on && did && m.n.st == 1;
        if (!ok && m.n.st != 2 && now <= m.n.ms + SHUT[m.kind]) return false;
        i++; went[0] = went[1] = 0; did = false;
        if (ok) { won = m; wonAt = now; count++; }
        return ok;
    }
}
