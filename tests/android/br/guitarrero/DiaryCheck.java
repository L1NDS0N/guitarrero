package br.guitarrero;

/** O diário da partida com gestos (Diary, #291): uma partida inventada em que se sabe por que cada nota se perdeu. */
final class DiaryCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static final double SKEW = 7_000_000;            // o relógio do jogo não começa com a música
    /** A mão com o polegar a far da ponta do dedo f, pelo tamanho dela; as outras pontas, longe. */
    private static double[][] hand(double x, int f, double far) {
        double[][] p = new double[21][];
        for (int i = 0; i < 21; i++) p[i] = new double[] {x, 0.5};
        p[0] = new double[] {x, 0.8}; p[5] = new double[] {x - 0.05, 0.5}; p[17] = new double[] {x + 0.05, 0.5};
        for (int i = 0; i < 3; i++) p[8 + i * 4] = new double[] {x + (i - 1) * 0.06, 0.1};
        p[4] = new double[] {p[8 + f * 4][0], 0.1 + far * 0.3};
        return p;
    }
    static void run() {
        // pista 1 é do indicador esquerdo e 2 do direito, com quatro
        int left = Hands.laneOf(0, 0, 4), right = Hands.laneOf(1, 0, 4), wrong = Hands.laneOf(0, 1, 4);
        int[] want = {Diary.AWAY, Diary.ALMOST, Diary.OTHER, Diary.STUCK, Diary.EARLY, Diary.LATE, Diary.UNHEARD, Diary.NONE, -1};
        Rules.Note[] l = new Rules.Note[want.length + 1];
        for (int i = 0; i < want.length; i++) l[i] = new Rules.Note(2000 + i * 2000, 0, 0, 1 << left);
        l[want.length] = new Rules.Note(2000 + want.length * 2000, 0, 0, 1 << right);
        final Rules r = new Rules(l, 2, 4, false, null, new Rules.Events() { public void hit() { } public void miss() { } public void star() { } public void say(String s) { } public void phrase(String k) { } public void cast(String p) { } });
        r.free = false;
        double fix = 20;
        Diary d = new Diary(r, Hand.PINCH, fix);
        must(!d.worth(), "partida que nem começou não se guarda");
        int held = 0;
        for (int t = 0; t <= 24000; t += 20) {
            r.rock = 800;
            int i = Math.round((t - 2000) / 2000f), off = t - (2000 + i * 2000), why = i >= 0 && i < want.length ? want[i] : 99;
            d.frame(t + SKEW, t, 90, t == 0 ? 0 : t == 9000 ? 60 : 20, true);
            if (t % 5000 == 0) { d.heat(1 + t / 10000); d.light(90); }
            int now = held;
            if (why == Diary.OTHER) now = off >= 0 && off < 200 ? 1 << wrong : 0;
            else if (why == Diary.STUCK) now = off >= -600 && off < 300 ? 1 << left : 0;
            else if (why == Diary.EARLY) now = off >= -240 && off < -140 ? 1 << left : 0;
            else if (why == Diary.LATE) now = off >= 200 && off < 300 ? 1 << left : 0;
            else if (why == Diary.UNHEARD || why == -1) now = off >= 40 && off < 200 ? 1 << left : 0;
            else now = 0;
            if (now != held) { d.press(t + SKEW + fix, held = now); if (why == Diary.UNHEARD && now != 0) d.behind(130); }
            int judge = why == Diary.UNHEARD ? 0 : held;
            r.step(t, judge, judge & ~was); was = judge;
            if (t % 100 == 0) for (int k = 0; k < 2; k++) {
                double[][] p = k == 0 && why == Diary.AWAY && Math.abs(off) < 300 || k == 1 && t > 19000 ? null : hand(k == 0 ? 0.05 : 0.6, 0, why == Diary.ALMOST && k == 0 && Math.abs(off) < 200 ? 0.4 : 0.9);
                double at = t + SKEW + fix;
                d.read(k, at, at + 12, at + 20, at + 80, 5, 50, p == null ? 0.2 : 0.95, p == null, p, 0.75);
            }
        }
        StringBuilder some = new StringBuilder();
        int[] c = d.causes(some);
        for (int k = 0; k < 8; k++) must(c[k] == (k == Diary.AWAY ? 2 : 1), "causa " + k + ": " + c[k] + "; " + some);      // a segunda sem mão é a da direita, que saiu no fim
        String s = d.text("jeito pinca", "câmera 640x480");
        for (String x : new String[] {"1 certas de 10", "sem mão na imagem", "quase encostou", "cedo demais", "da câmera ao jogo, além do mínimo 12.0", "total até a resposta 80.0", "rede da mão 50.0", "perdida 1x (1 na beira, 0 no meio)", "perdida 1x (0 na beira, 1 no meio)", "confiança 0.95, ao perder 0.20", "luz da imagem 90.0", "aquecimento (0 a 6): 1 1 2 2 3", "1 acima de 40", "avisos depois da hora: 1", "p" + (left + 1) + " quase 0.40", "cedo -240"}) must(s.contains(x), "falta " + x + " em:\n" + s);
        must(d.worth() && s.length() < 4000, "tamanho: " + s.length());
        // uma partida comprida não cresce sem fim, e o texto sai depressa
        Rules.Note[] many = new Rules.Note[2000];
        for (int i = 0; i < many.length; i++) { many[i] = new Rules.Note(1000 + i * 300, 0, 0, 1 << i % 4); many[i].st = 2; }
        Diary big = new Diary(new Rules(many, 3, 4, false, null, null), Hand.PINCH, 0);
        for (int t = 0; t < 610000; t += 16) { big.frame(t, t, 100, 16, true); if (t % 48 == 0) for (int k = 0; k < 2; k++) big.read(k, t, t, t, t + 30, 1, 20, 0.9, false, hand(0.3, 0, 0.9), 0.75); if (t % 160 == 0) big.press(t, t / 160 % 2); }
        long from = System.nanoTime();
        String b = big.text("", "");
        long ms = (System.nanoTime() - from) / 1000000;
        must(b.length() < 5000 && ms < 3000, "partida comprida: " + b.length() + " letras em " + ms + " ms");
        System.out.println("  ok   diário da partida com gestos: as oito causas de nota perdida, tempos por etapa e linha do tempo; 10 min de música viram " + b.length() + " letras em " + ms + " ms");
        System.out.println(s.replaceAll("(?m)^", "       "));
    }
    private static int was;
}
