package br.guitarrero;

/** A moldura das telas de destino (#192): a barra do Início ao lado, Voltar e o título no alto, e o resto livre para a tela. Em pé, a barra é uma fileira no alto. É a classe .destino da web. */
final class Stall {
    private static final int SHADE = 0x9e0d0a16;
    float x, y, w, h;                                       // o que sobra para a tela
    boolean tall;

    /** here: o destino de agora, no nome do Início; null: veio de uma partida ou de uma música, e não há barra. */
    Stall(Game g, Art a, float vw, String title, String here, float most) {
        tall = g.upright();
        float lift = g.lift(), wide = tall ? 340 : Math.min(vw, most), rail = tall || here == null ? 0 : wide >= 740 ? 140 : Steps.RAIL, x0 = (vw - wide) / 2, top = tall ? -lift : 0;
        a.rect(0, -lift, vw, 360 + 2 * lift, SHADE);
        x = x0 + (tall ? 0 : rail + 10); w = tall ? wide : wide - rail - 20;
        float hy = tall ? top + (here == null ? 8 : 62) : 6;
        g.loose("Voltar", x, hy, 86, Buttons.LEAST, false, false, g::stepBack);
        a.text(title, x + (w + 86) / 2, hy + Buttons.LEAST / 2, a.shrink(new String[] {title}, 25, w - 200 > 160 ? w - 190 : w - 100), Buttons.EMBER, 0, true, true);
        y = hy + Buttons.LEAST + 8; h = (tall ? 360 + lift : 360) - 8 - y;
        this.rail = rail; this.top = top; this.x0 = x0; this.here = here;
    }
    private final float rail, top, x0;
    private final String here;
    /** Por último: no controle, a barra vem depois do que a tela tem. */
    void rail(Game g, float vw) { if (here != null) g.steps.rail(vw, tall, x0, top, rail, g.doors(), here, () -> { }); }
}
