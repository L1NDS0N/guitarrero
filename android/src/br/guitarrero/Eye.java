package br.guitarrero;

/** Câmera dos gestos (#242): os perfis de fps, resolução e tamanho que a pessoa escolhe em Opções, e as contas do ritmo da leitura. Igual a web/js/eye.js, conferido por tests/eye_test.mjs. */
final class Eye {
    static final int[] FPS = {0, 10, 15, 20, 30, 45, 60};   // 0: automático
    static final int[][] SIZES = {{640, 480}, {480, 360}, {320, 240}};
    static final float[] ROOMS = {1, 0.74f, 0.5f, 0};       // 0: sem imagem
    static final String[][] NAMES = {{"Auto", "10", "15", "20", "30", "45", "60"}, {"Alta", "Média", "Baixa"}, {"Grande", "Média", "Pequena", "Sem"}};
    static final String[] TITLES = {"Fps da câmera", "Resolução", "Tamanho na tela"};
    static final String[][] HELP = {
        {"Lê o quanto o aparelho aguenta, sem pesar na música.", "No máximo isso por segundo. Menos pesa menos no aparelho."},
        {"A mais nítida. Boa para quem fica longe.", "Menos pontos por imagem, um pouco mais leve.", "A mais leve. Fique perto da câmera."},
        {"Cobre mais do quintal.", "Entre o medalhão e a botija.", "Só para saber se a mão está na imagem.", "A câmera lê do mesmo jeito, mas a imagem não aparece."}};
    static final String KEY = "olhar";
    private static final int[] FIRST = {0, 0, 1};
    private Eye() { }
    /** O guardado, "0 0 1", nos limites. */
    static int[] parse(String s) {
        String[] l = s.split(" ");
        int[] out = FIRST.clone();
        for (int i = 0; i < 3 && i < l.length; i++) if (l[i].matches("[0-9]") && Integer.parseInt(l[i]) < NAMES[i].length) out[i] = Integer.parseInt(l[i]);
        return out;
    }
    /** O lugar da imagem na partida: x, y, largura e altura, fora da esteira; null: sem imagem. Deitado, entre o medalhão e a botija; em pé, embaixo da letra e dos recados. O prendedor fica sempre na mesma altura. */
    static float[] spot(boolean up, int room) {
        float k = ROOMS[room];
        return k == 0 ? null : up ? new float[] {8, 268, Math.round(114 * k), Math.round(64 * k)} : new float[] {9, 134, Math.round(146 * k), Math.round(82 * k)};
    }

    private static final double EARLY = 8, SPARE = 1.4;     // ms que a câmera pode adiantar; no automático, uma leitura e o descanso dela, para o jogo também andar
    /** Deixa passar até fps imagens por segundo, no passo mais certo que a câmera permitir. */
    static final class Gate {
        private final double per;
        private double due = -1e9;
        Gate(int fps) { per = fps > 0 ? 1000.0 / fps : 0; }
        boolean take(double t) {
            if (per == 0) return true;
            if (t < due - EARLY) return false;
            due = (t - due > per ? t : due) + per;
            return true;
        }
    }
    /** No automático, quando a próxima leitura pode começar, se esta começou em t e levou ms. */
    static double rest(int fps, double t, double ms) { return fps > 0 ? t : t + ms * SPARE; }

    /** O tamanho da câmera mais perto do pedido; o de outra proporção, só se for bem mais perto. */
    static int near(int[][] sizes, int w, int h) {
        int best = 0;
        double least = 1e9;
        for (int i = 0; i < sizes.length; i++) {
            double[] s = {sizes[i][0], sizes[i][1]};
            double far = Math.abs(Math.log(s[0] * s[1] / ((double) w * h))) + (Math.abs(s[0] / s[1] - (double) w / h) > 0.02 ? 0.5 : 0);
            if (far < least) { least = far; best = i; }
        }
        return best;
    }
    /** O ritmo da câmera para n por segundo: o menor que chega lá ou, se nenhum chega, o maior; entre iguais, o que não cai no escuro. */
    static int steady(int[][] ranges, int n) {
        int best = 0;
        double least = 1e9;
        for (int i = 0; i < ranges.length; i++) {
            int lo = ranges[i][0], hi = ranges[i][1];
            double cost = (hi >= n ? hi - n : 1000 + n - hi) * 100 + hi - lo;
            if (cost < least) { least = cost; best = i; }
        }
        return best;
    }

    private static final int CALM = 1000, OFTEN = 250, LONG = 4000, SELDOM = 700;       // sem mão até a busca, que é cara, ficar mais espaçada, e de quanto em quanto; depois de mais tempo, mais ainda
    /** Vale procurar a mão nesta imagem, de t? Igual a search, em olho.js. seen: a última vez que se viu a mão; tried: a última busca. */
    static boolean search(double t, double seen, double tried) { return t - seen <= CALM || t - tried >= (t - seen > LONG ? SELDOM : OFTEN); }
}
