package br.guitarrero;

import java.util.Arrays;

/** A segunda voz (#205): enquanto a pessoa canta afinado, a voz da gravação ganha outra, em terça, no acorde da hora. Sai da faixa separada da voz, nunca do microfone. Igual a web/js/coro.js, amostra por amostra. */
final class Coro {
    private static final int[] MAJOR = {0, 2, 4, 5, 7, 9, 11}, PC = {9, 11, 0, 2, 4, 5, 7};      // PC: de A a G
    private static final int HIGH = 71;                     // melodia que passa daqui, no meio da música, ganha a segunda voz por baixo
    private Coro() { }

    /** As notas de um acorde, de 0 a 11; vazio se o nome não se entende. */
    static int[] tones(String n) {
        if (n.isEmpty() || n.charAt(0) < 'A' || n.charAt(0) > 'G') return new int[0];
        char k = n.length() > 1 ? n.charAt(1) : ' ';
        int root = PC[n.charAt(0) - 'A'] + (k == '#' ? 1 : k == 'b' ? 11 : 0);
        int[] l;
        switch (n.substring(k == '#' || k == 'b' ? 2 : 1)) {
            case "": l = new int[] {0, 4, 7}; break;
            case "m": l = new int[] {0, 3, 7}; break;
            case "5": l = new int[] {0, 7}; break;
            case "7": l = new int[] {0, 4, 7, 10}; break;
            case "m7": l = new int[] {0, 3, 7, 10}; break;
            case "7M": l = new int[] {0, 4, 7, 11}; break;
            case "dim": l = new int[] {0, 3, 6}; break;
            default: return new int[0];
        }
        for (int i = 0; i < l.length; i++) l[i] = (root + l[i]) % 12;
        return l;
    }
    private static boolean in(int[] l, int v) { for (int x : l) if (x == v) return true; return false; }

    /** De quantos semitons é a segunda voz em cada trecho da melodia; 0: nenhuma. melody: {ms, duração, altura}. */
    static int[] second(int[][] melody, Chords c) {
        double[] sum = new double[12];
        int[] tall = new int[melody.length], out = new int[melody.length];
        int many = 0, key = 0, at = -1;
        for (int[] n : melody) if (n[2] > 0) { sum[n[2] % 12] += n[1]; tall[many++] = n[2]; }
        Arrays.sort(tall, 0, many);
        for (int i = 0; i < c.ms.length; i++) for (int p : tones(c.name[i])) sum[p] += 0.25 * Math.min(4000, (i + 1 < c.ms.length ? c.ms[i + 1] : c.ms[i] + 2000) - c.ms[i]);
        double best = -1;
        for (int k = 0; k < 12; k++) { double s = 0; for (int v : MAJOR) s += sum[(k + v) % 12]; if (s > best) { best = s; key = k; } }       // a escala que mais cobre a música
        int dir = many > 0 && tall[many >> 1] > HIGH ? -1 : 1;
        for (int i = 0; i < melody.length; i++) {
            int[] n = melody[i];
            if (n[2] == 0) continue;                        // falado: ninguém faz terça
            while (at + 1 < c.ms.length && c.ms[at + 1] <= n[0] + n[1] / 2.0) at++;
            int[] now = at < 0 ? new int[0] : tones(c.name[at]);
            double top = -1e9;
            for (int by = 3; by <= 5; by++) {
                int p = (n[2] + dir * by + 120) % 12;
                boolean own = in(now, p), rub = !own && (in(now, (p + 1) % 12) || in(now, (p + 11) % 12));
                double v = (own ? 3 : 0) + (in(MAJOR, (p - key + 12) % 12) ? 2 : 0) - (rub ? 1.5 : 0) - (by == 5 ? 0.75 : 0);
                if (v > top) { top = v; out[i] = dir * by; }
            }
        }
        return out;
    }

    private static final double GRAIN = 0.04, SEEK = 0.012, KEEP = 0.12, IN = 0.08, OUT = 0.3, SLOW = 5000;      // segundos: cada pedaço do som, onde se procura a emenda, o que fica guardado, entrar e sair; taxa em que se procura
    static final double LOUD = 0.75;                        // quanto a segunda voz soa perto da primeira

    /** Muda o tom de uma voz, uma amostra por vez, com pedaços emendados onde a onda é igual. O que sai é só a segunda voz. */
    static final class Choir {
        private final double rate;
        private final double[] ring;
        private final int by, half, g;
        private int at, n, next;
        private boolean want;
        private double ratio = 1, a, b, w;
        Choir(double rate) {
            this.rate = rate; ring = new double[(int) Math.ceil(KEEP * rate) + 4];
            by = (int) Math.max(1, Math.round(rate / SLOW)); half = (int) Math.round(GRAIN * rate / 2); g = 2 * half;
        }
        /** semi: de quantos semitons; 0 cala, aos poucos. */
        void set(int semi) { want = semi != 0; if (want) next = semi; }
        private double read(double late) {
            int size = ring.length;
            double p = at - late - 1 + size;
            int k = (int) Math.floor(p);
            double f = p - k;
            return ring[k % size] * (1 - f) + ring[(k + 1) % size] * f;
        }
        /** Um pedaço novo: começa onde o som mais se parece com o que o pedaço de antes está tocando. */
        private void cut() {
            int seek = (int) Math.floor(SEEK * rate / by), m = half / by, win = 0;
            ratio = Math.pow(2, next / 12.0);
            double least = Math.max(0, (ratio - 1) * g) + 2, best = -2;       // subindo o tom, o pedaço corre mais que o som e não pode passar dele
            for (int s = 0; s <= seek; s++) {
                double ab = 0, aa = 1e-9, bb = 1e-9;
                for (int i = 0; i < m; i += 2) { double u = read(a + i * by), v = read(least + (s + i) * by); ab += u * v; aa += u * u; bb += v * v; }
                double like = ab / Math.sqrt(aa * bb);
                if (like > best + 1e-6) { best = like; win = s; }
            }
            b = a; a = least + win * by;
        }
        double step(double s) {
            int size = ring.length;
            ring[at] = s; at = (at + 1) % size;
            if (!want && w <= 0) { n = 0; return 0; }
            if (n == 0) cut();
            w = Math.max(0, Math.min(1, w + (want ? 1 / IN : -1 / OUT) / rate));
            double k = 0.5 - 0.5 * Math.cos(Math.PI * n / half), y = read(a) * k + read(b) * (1 - k);
            a = Math.max(0, a + 1 - ratio); b = Math.max(0, Math.min(size - 3, b + 1 - ratio));
            n = (n + 1) % half;
            return y * w * w * (3 - 2 * w) * LOUD;
        }
    }
}
