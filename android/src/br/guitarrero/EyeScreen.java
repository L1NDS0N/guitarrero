package br.guitarrero;

/** Tela "Câmera dos gestos", em Opções (#242): fps, resolução e tamanho da câmera, com a imagem e a velocidade medidas ali, do mesmo jeito que na partida. Os textos são de Eye. */
final class EyeScreen {
    static final float UP_H = 640;
    private final Game g;
    private final Art a;
    EyeScreen(Game g, Art a) { this.g = g; this.a = a; }

    void open() { g.go(Game.Screen.EYE); if (g.hand.near() && g.hand.eyes() != null) g.hand.look(); }
    void back() { g.hand.leave(); g.go(Game.Screen.OPTIONS); }

    void draw(float vw, long t) {
        boolean tall = g.upright();
        Hand hand = g.hand;
        int[] eye = hand.eye;
        float top = g.card(tall ? 400 : 620, tall ? 600 : 344, "Câmera dos gestos"), left = vw / 2 - (tall ? 186 : 296), w = tall ? 372 : 252, px = left + (tall ? 73 : 13), py = top + (tall ? 84 : 80), pw = 226, ph = 127;
        Eyes e = hand.eyes();
        g.quadro.draw(e, px, py, pw, ph, t, false, -1);
        float y = py + ph + 34;
        if (hand.near()) {
            if (e == null) {
                g.button(hand.why != null ? "Tentar de novo" : "Ligar a câmera", px + pw / 2 - 74, py + ph / 2 - 20, 148, 40, true, false, hand::look);
                y = g.redo.text(hand.why != null ? hand.why : "Ligue para ver a velocidade neste aparelho. A imagem fica aqui: nada é gravado nem enviado.", left, y, w, 13.5f, hand.why != null ? 0xff7a1f12 : Art.INK);
            } else if (!e.live()) y = g.redo.text(hand.text, left, y, w, 14, Art.INK);
            else {
                double rate = e.rate();
                a.text("Câmera: " + Math.round(e.camera) + " imagens por segundo", left, y, 14, Art.INK, -1, false, false);
                a.text(rate > 0 ? "Leitura: " + Math.round(rate) + " por segundo, " + Math.max(1, Math.round(e.cost())) + " ms cada" : "Mostre as mãos para medir a leitura.", left, y + 19, 14, Art.INK, -1, false, false);
                if (rate > 0) a.text("Atraso: " + Math.round(e.late()) + " ms, já descontado", left, y + 38, 14, Art.INK, -1, false, false);
                String slow = slow(e, eye[0]);
                if (slow != null) g.redo.text(slow, left, y + 60, w, 13, 0xff7a1f12);
            }
        } else g.redo.text("A velocidade aparece no canto da imagem, na partida.", left, y, w, 13.5f, Art.INK);

        float x = tall ? left : left + 272, gw = tall ? 372 : 320;
        y = tall ? top + 322 : top + 56;
        for (int i = 0; i < 3; i++) {
            final int k = i;
            a.text(Eye.TITLES[i], x, y + 8, 15, Art.RED, -1, true, false);
            g.group(Eye.NAMES[i], eye[i], x, y + 18, gw, 38, v -> hand.eye(k, v));
            float ty = y + 68;
            for (String s : Intro.lines(a, Eye.HELP[i][i == 0 ? Math.min(1, eye[0]) : eye[i]], 12.5f, gw + 4)) { a.text(s, x, ty, 12.5f, 0xcc2a1510, -1, false, false); ty += 14; }
            y += 92;
        }
        g.close(vw / 2 + (tall ? 186 : 296), top + 6, this::back);
    }
    /** O que segura a velocidade, quando não é o que se escolheu. */
    private static String slow(Eyes e, int fps) {
        int want = Eye.FPS[fps];
        if (want > 0 && e.camera > 1 && e.camera < want * 0.8) return "Aqui a câmera só faz " + Math.round(e.camera) + " por segundo. Mais luz no ambiente pode ajudar.";
        if (want > 0 && e.rate() > 0 && e.rate() < Math.min(want, e.camera) * 0.75) return "O aparelho não lê " + want + " por segundo. Um número menor fica mais firme.";
        return null;
    }
}
