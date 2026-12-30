package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONException;

/** O som de cada gesto (#207): a seta puxa a nota, a lua abre o wah ou dá a volta, o slide escorrega, a ligada estala, e o fogo azul mergulha. Só na faixa separada
 *  do instrumento, antes da pedaleira, e só no som. Igual a web/js/gesto.js, amostra por amostra, conferido por tests/gesto_test.mjs. Quem toca é Blend. */
final class Gesto {
    /** Os gestos. OPEN e SHUT: a gravação já tem o bend ou o slide naquele ponto, e o gesto realça em vez de dobrar por cima. */
    static final int UP = 1, DOWN = 2, LEFT = 3, RIGHT = 4, HALF = 5, FULL = 6, RISE = 7, FALL = 8, TIE = 9, DIVE = 10, OPEN = 11, SHUT = 12;
    private static final double TAU = 2 * Math.PI, IN = 0.015, LEVEL = 0.12, KEEP = 0.12, LOOK = 0.045, WAIT = 2.5;       // segundos: entrar e sair; a medida do volume; o que fica guardado; o que se olha para achar o tom; o máximo de uma lua parada
    private static final double MORE = 1.45;                // o instrumento vem à frente durante o gesto
    private static final int EVERY = 16;                    // de quantas em quantas amostras se refazem as contas caras

    private static double clamp(double x, double a, double b) { return x < a ? a : x > b ? b : x; }
    private static double ease(double x) { double v = clamp(x, 0, 1); return v * v * (3 - 2 * v); }

    /** O efeito, uma amostra por vez. l e r: o quanto do instrumento vai para cada lado. */
    static final class Sound {
        double l, r;
        private final double rate;
        private final double[] ring;
        private int at, kind, next, n;
        private double t, len, nextLen, w, span = 1, p, step, left = 1, right = 1, late, slip, g, q, h, s1, s2, dull, back, a, z, in, got, gain = 1, vol = 1, pos, to;
        private boolean out, won;
        Sound(double rate) { this.rate = rate; ring = new double[(int) Math.ceil(KEEP * rate) + 4]; }
        boolean idle() { return kind == 0; }
        /** Começa um gesto, que tem len segundos até a próxima nota. Um de cada vez: o de antes sai primeiro, e a ligada não interrompe ninguém. */
        void start(int kind, double len) {
            if (kind == TIE && this.kind != 0) return;
            to = 0; won = false;
            if (this.kind == 0) go(kind, len); else { next = kind; nextLen = len; out = true; }
        }
        /** Quanto da volta o dedo já deu, de 0 a 1; won: a lua valeu, e o som termina a volta. */
        void turn(double part, boolean won) { to = Math.max(to, won ? 1 : part); this.won |= won; }
        /** O gesto escapou. */
        void cut() { out = true; next = 0; }
        private void go(int kind, double len) {
            this.kind = kind; this.len = len; t = w = p = pos = late = slip = s1 = s2 = a = z = in = got = 0; n = 0;
            out = false; gain = vol = left = right = 1;
            if (kind <= DOWN || kind >= RISE && kind <= FALL || kind == DIVE) span = cycle();
        }
        /** A janela que muda o tom: um número inteiro de ciclos da nota, para as duas leituras somarem certo. O tom é achado aqui, no som que acabou de passar. */
        private double cycle() {
            int by = Math.max(1, (int) Math.round(rate / 11025)), size = ring.length;
            double hz = rate / by;
            int n = (int) Math.floor(LOOK * hz), low = (int) Math.floor(hz / 500), top = (int) Math.ceil(hz / 41), all = n + top + 1;
            double[] x = new double[all], like = new double[top + 2];
            for (int i = 0; i < all; i++) { double s = 0; for (int k = 0; k < by; k++) s += ring[(at - (all - i) * by + k + size * 2) % size]; x[i] = s; }
            double best = 0;
            for (int g = low - 1; g <= top + 1; g++) {
                double s = 0, a = 1e-9, b = 1e-9;
                for (int i = top + 1; i < all; i++) { s += x[i] * x[i - g]; a += x[i] * x[i]; b += x[i - g] * x[i - g]; }
                like[g] = s / Math.sqrt(a * b); if (g >= low && g <= top) best = Math.max(best, like[g]);
            }
            double cycle = 0.01 * hz;                       // chiado ou silêncio: qualquer janela serve
            if (best > 0.3) for (int g = low; g <= top; g++) if (like[g] > 0.9 * best && like[g] >= like[g - 1] && like[g] >= like[g + 1]) {      // o primeiro pico alto; os outros são oitavas dele
                double bend = like[g - 1] - 2 * like[g] + like[g + 1];
                cycle = g + (bend < 0 ? (like[g - 1] - like[g + 1]) / bend / 2 : 0); break;
            }
            return Math.max(1, Math.floor(LOOK * hz / cycle)) * cycle * by;
        }
        private double read(double late) {
            int size = ring.length;
            double p = at - clamp(late, 0, size - 3) - 1 + size;
            int k = (int) Math.floor(p);
            double f = p - k;
            return ring[k % size] * (1 - f) + ring[(k + 1) % size] * f;
        }
        /** As contas caras: como está o gesto neste instante. */
        private void shape() {
            int k = kind;
            double semi = 0, hz = 0, res = 3, side = 0, lag = 0, end = len;
            if (k == UP) semi = 2 * ease(t / 0.14) + 0.35 * ease((t - 0.22) / 0.2) * Math.sin(TAU * 5.5 * t);
            else if (k == DOWN) { end = Math.min(len, 0.75); semi = -5 * (ease(t / (0.35 * end)) - ease((t - 0.55 * end) / (0.45 * end))); }
            else if (k == RISE || k == FALL) { end = 0.24; semi = (k == RISE ? -4 : 4) * (1 - ease(t / 0.22)); }
            else if (k == DIVE) { end = 0.75; semi = -12 * Math.pow(clamp(t / 0.6, 0, 1), 1.3); vol = 1 - 0.7 * ease((t - 0.5) / 0.2); }
            else if (k == LEFT || k == RIGHT) {             // o lado e, para quem ouve num alto-falante só, o tom que cede enquanto a nota passa
                end = Math.max(len, 0.45); double go = ease(t / 0.18) - ease((t - end + 0.22) / 0.22);
                side = (k == LEFT ? -0.95 : 0.95) * go; lag = 0.008 * go * rate;
            } else if (k == OPEN || k == SHUT) { end = Math.min(len, 0.45); double go = ease(t / end); hz = 450 * Math.pow(2, 2.7 * (k == OPEN ? go : 1 - go)); }
            else if (k == HALF) { hz = 380 * Math.pow(2, 2.8 * Math.sin(Math.PI * pos)); res = 4.5; end = WAIT; }
            else if (k == FULL) {
                double th = TAU * pos; end = WAIT; back = 0.5 - 0.5 * Math.cos(th);
                lag = 0.01 * back * rate; side = 0.95 * Math.sin(th); vol = 1 - 0.4 * back; dull = 1 - Math.exp(-TAU * 900 / rate);
            } else { end = 0.12; g = 1 - Math.exp(-TAU * 1100 / rate); }
            slip = (lag - late) / EVERY;                    // o atraso anda a cada amostra: aos degraus, chiaria
            step = semi != 0 ? (1 - Math.pow(2, semi / 12)) / span : 0;
            if (hz != 0) { g = Math.tan(Math.PI * Math.min(hz, rate * 0.4) / rate); q = 1 / res; h = 1 / (1 + g * (g + q)); }
            double a = (side + 1) * Math.PI / 4; left = Math.cos(a) * Math.sqrt(2); right = Math.sin(a) * Math.sqrt(2);
            if (t >= end || won && pos >= 1) out = true;
        }
        void step(double s) {
            int size = ring.length;
            ring[at] = s; at = (at + 1) % size;
            if (kind == 0) { l = r = s; return; }
            int k = kind;
            if (k == HALF || k == FULL) pos = Math.min(to, pos + 1 / ((k == HALF ? 0.45 : 0.8) * rate));       // o som segue o dedo, sem pular
            if (n == 0) shape();
            n = (n + 1) % EVERY; t += 1 / rate;
            w += (out ? -1 : 1) / (IN * rate);
            if (w >= 1) w = 1;
            double y;
            if (k == TIE) {                                 // o ataque: só o agudo da nota, que some em centésimos
                a += (s - a) * g; z += (s - a - z) * 0.7;
                y = s + z * 4 * Math.exp(-t / 0.045);
            } else if (k == HALF || k >= OPEN) {
                double v1 = h * (s1 + g * (s - s2)), v2 = s2 + g * v1;
                s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
                y = v1 * q * 0.82 + s * 0.18;
                double u = 1 / Math.min(LEVEL * rate, t * rate);       // no volume de quem entrou
                in += (s * s - in) * u; got += (y * y - got) * u;
                gain += (clamp(Math.sqrt((in + 1e-8) / (got + 1e-8)), 0.5, 6) - gain) * Math.min(1, 200 / rate);
                y *= gain * MORE;
            } else if (k == LEFT || k == RIGHT || k == FULL) {
                y = read(late += slip);
                if (k == FULL) { a += (y - a) * dull; z += (a - z) * dull; y += (z - y) * 0.8 * back; }
                y *= MORE * vol;
            } else {
                p += step; p -= Math.floor(p);
                double o = p < 0.5 ? p + 0.5 : p - 0.5, c = Math.sin(Math.PI * p), d = Math.sin(Math.PI * o);
                y = (read(p * span) * c * c + read(o * span) * d * d) * MORE * vol;
            }
            l = s + (y * left - s) * w; r = s + (y * right - s) * w;
            if (out && w <= 0) { l = r = s; kind = 0; if (next != 0) { int k2 = next; next = 0; go(k2, nextLen); } }
        }
    }

    private static final double SHORT = 0.26, LONG = 1.4, LATE = 0.08;       // segundos de um gesto; o som só muda uns 80 ms depois do dedo
    /** Quem ouve falar dos gestos: br.guitarrero.Sound, ou o teste. */
    interface Out { void gesture(int kind, double len); void turn(double part, boolean won); void cut(); }
    /** Quem percebe os gestos que valeram, a cada quadro, e os conta ao som. all: as notas do Expert, para nenhum gesto entrar na nota seguinte; moves: o que a gravação já faz, ou null. */
    static final class Watch {
        private final int[] all; private final int[][] moves;
        private int i; private boolean blue; private Moons.Moon moon, won;
        Watch(JSONArray expert, int[][] moves) throws JSONException { all = new int[expert.length()]; for (int k = 0; k < all.length; k++) all[k] = expert.getJSONArray(k).getInt(0); this.moves = moves; }
        private double len(double now) { while (i < all.length && all[i] < now + 60) i++; return clamp(((i < all.length ? all[i] : 1e9) - now) / 1000 - LATE, SHORT, LONG); }
        private boolean real(Rules.Note n) { if (moves != null) for (int[] m : moves) if (m[2] != 3 && Math.abs((n.from != null ? m[1] : m[0]) - n.ms) <= 3) return true; return false; }
        /** O gesto da nota, ou 0. */
        private int kind(Rules.Note n) {
            if (n.tie > 0) return TIE;
            if (n.from != null) { boolean up = n.mask > n.from.mask; return real(n) ? up ? OPEN : SHUT : up ? RISE : FALL; }
            if (n.pull == null) return 0;
            int d = n.pull[0] == 2 || n.pull[1] == 2 ? UP : n.pull[0] == 4 || n.pull[1] == 4 ? DOWN : 0;
            if (d != 0) return real(n) ? d == UP ? OPEN : SHUT : d;
            int s = n.pull[0] != 0 ? 0 : 1;
            return (n.pull[s] == 1) == (s == 0) ? RIGHT : LEFT;
        }
        void step(double now, Rules play, Moons moons, Out out) {
            if (play.spOn && !blue) out.gesture(DIVE, 1);
            else if (play.gest != null) { int k = kind(play.gest); if (k != 0) out.gesture(k, len(now)); }
            blue = play.spOn; play.gest = null;
            Moons.Moon done = moons.won != won ? moons.won : null, m = moons.hand() != null ? moons.hand() : done;
            boolean on = m != null && (done != null || moons.part() > 0.05);
            won = moons.won;
            if (on && moon != m) { moon = m; out.gesture(m.kind == 2 ? FULL : HALF, WAIT); }
            if (on) out.turn(done != null ? 1 : moons.part(), done != null); else if (moon != null && m == null) out.cut();
            if (done != null || m == null) moon = null;
        }
    }
}
