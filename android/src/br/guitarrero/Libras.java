package br.guitarrero;

/** A música tocada com letras do alfabeto manual de Libras: igual a signChart, due e LATE de web/js/libras.js, conferido por roteiro. As letras, de sign e Signs, também são as de lá: o que as define está em docs/libras.md. */
final class Libras {
    static final int LATE = 350, ENOUGH = 2;                // ms depois da nota em que o sinal ainda vale; letras que é preciso saber para tocar
    static final String[] KEYS = {"V", "E", "A", "U", "L", "O"};
    private static final String[] COLORS = {"verde", "vermelho", "amarelo", "azul", "laranja", "roxo"};
    static final String[] HOW = {
        "Indicador e médio para cima, separados. O polegar segura os outros dois.", "Os quatro dedos dobrados, com as pontas perto do polegar.", "Mão fechada, com o polegar encostado ao lado do indicador.",
        "Indicador e médio para cima, juntos. O polegar segura os outros dois.", "Indicador para cima e polegar aberto para o lado. Os outros, fechados.", "As pontas dos dedos encontram o polegar e fecham um círculo. Vire um pouco a mão de lado.",
    };
    static String color(int l) { return COLORS[l]; }
    private static final int V = 0, E = 1, A = 2, U = 3, L = 4, O = 5;
    private static double far(double[][] p, int a, int b, double wide) { return Math.hypot((p[a][0] - p[b][0]) * wide, p[a][1] - p[b][1]); }
    private static double angle(double[][] p, int a, int b, int c, int d, double wide) {
        double x = (p[b][0] - p[a][0]) * wide, y = p[b][1] - p[a][1], u = (p[d][0] - p[c][0]) * wide, v = p[d][1] - p[c][1];
        return Math.abs(Math.atan2(x * v - y * u, x * u + y * v)) * 57.3;
    }
    /** A letra que a mão mostra, ou -1. Na dúvida, nenhuma: na escolinha é melhor pedir de novo do que ensinar errado. */
    static int sign(double[][] p, double wide) {
        double size = Math.max(far(p, 0, 9, wide), far(p, 5, 17, wide) * 1.2);
        if (size == 0) size = 1;
        double[] up = new double[4], ring = new double[4], bend = new double[4];      // acima de 1, o dedo está esticado; da ponta ao polegar; da ponta à base do dedo
        boolean[] on = new boolean[4];
        double most = 0, folded = 0;
        for (int f = 0; f < 4; f++) {
            int t = 8 + 4 * f;
            up[f] = far(p, t, 0, wide) / far(p, t - 2, 0, wide); ring[f] = far(p, 4, t, wide) / size; bend[f] = far(p, t, t - 3, wide) / size;
            on[f] = up[f] > 1.12 && bend[f] > (f < 3 ? 0.62 : 0.5); most = Math.max(most, up[f]); folded = Math.max(folded, bend[f]);
        }
        double fork = angle(p, 5, 8, 9, 12, wide), tips = far(p, 8, 12, wide) / size, thumb = angle(p, 2, 4, 5, 8, wide), out = far(p, 4, 5, wide) / size, side = far(p, 4, 6, wide) / size, cross = far(p, 4, 13, wide) / size;
        if (on[0] && on[1] && !on[2] && !on[3]) return fork > 13 && tips > 0.44 ? V : fork < 11 && tips < 0.42 ? U : -1;
        if (on[0] && !on[1] && !on[2] && !on[3]) return thumb > 35 && out > 0.7 ? L : -1;
        if (on[3] && !on[0] && !on[1] && !on[2]) return -1;                            // só o mínimo para cima: é o I
        if (out > 0.68 && Math.max(ring[0], ring[1]) < 0.42 && ring[2] < 0.5 && bend[1] > 0.45) return O;      // de lado, como se faz; de frente, a câmera a confunde com o E
        if (most > 1.36) return -1;
        if (out > 0.68) return folded < 0.35 && cross < 0.4 ? E : -1;                  // o E de mão inclinada: tudo dobrado, e o polegar por baixo
        if (side < 0.45 && cross > 0.48 && ring[2] > 0.55 && ring[3] > ring[2] && most < 1.12) return A;
        if (cross < 0.44 && ring[2] < 0.72 && out < 0.66) return E;
        return -1;
    }
    /** Lê as letras no lugar das pinças. Só vale a letra vista em duas imagens seguidas, com a hora da primeira: no caminho entre uma e outra a mão passa por várias. */
    static final class Signs extends Hands {
        Signs() { super(KEYS.length); }
        @Override double touch(Side s, int k, double[][] p, double t, double wide) {
            int now = sign(p, wide);
            boolean same = now == s.maybe;
            if (!same) { s.maybe = now; s.since = t; }
            if (same || now == s.lane) { s.next = now; return s.since; }
            s.next = s.lane;
            return t;
        }
    }
    private static final int[] REST = {3400, 2600, 2000, 1700};      // ms entre um sinal e outro, por dificuldade

    /** all: as notas em 6 cordas. bar: quais batidas abrem compasso. known: pistas das letras que a pessoa já sabe. */
    static Rules.Note[] signChart(Rules.Note[] all, int[] beats, boolean[] bar, int diff, int[] known) {
        java.util.List<Rules.Note> out = new java.util.ArrayList<>();
        int i = 0, was = -1, last = -1000000000;
        for (int b = 0; b < beats.length && all.length > 0; b++) {
            int ms = beats[b];
            if (!bar[b] || ms < all[0].ms || ms > all[all.length - 1].ms || ms - last < REST[diff]) continue;
            while (i + 1 < all.length && Math.abs(all[i + 1].ms - ms) <= Math.abs(all[i].ms - ms)) i++;
            int k = Integer.numberOfTrailingZeros(all[i].mask) % known.length;
            if (k == was) k = (k + 1) % known.length;
            int mask = 1 << known[k];
            if (diff > 1 && known.length > 2 && out.size() % 4 == 3) mask |= 1 << known[(k + 1) % known.length];
            out.add(new Rules.Note(ms, 0, 0, mask));
            was = k; last = ms;
        }
        return out.toArray(new Rules.Note[0]);
    }
    /** O sinal da vez, se as mãos o mostram inteiro; senão, 0. */
    static int due(Rules p, double now, int held) {
        for (int i = p.first; i < Math.min(p.notes.length, p.first + 2); i++) {
            Rules.Note n = p.notes[i];
            if (n.st == 0 && n.ms <= now && n.ms >= now - LATE) return (held & n.mask) == n.mask ? n.mask : 0;
        }
        return 0;
    }
    /** O próximo sinal, para o quadrinho mostrar. */
    static int next(Rules p) {
        for (int i = p.first; i < Math.min(p.notes.length, p.first + 3); i++) if (p.notes[i].st == 0) return p.notes[i].mask;
        return 0;
    }
}
