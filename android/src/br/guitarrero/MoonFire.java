package br.guitarrero;

/** O fogo que as luas do toque acendem (#164): labaredas subindo pelos trilhos da esteira. Laranja, pequeno; verde, médio; roxo, o verde junto com a garrafa, o mais forte. O azul é o de sempre, da garrafa.
 *  Só brilho. Quem diz qual está aceso é Moons. Igual a web/js/moonfire.js. */
final class MoonFire {
    private static final int[] RGB = {-1, 0xff8228, 0x3ceb50, -1, 0xb046ff}, TALL = {0, 56, 76, 0, 140}, N = {0, 4, 5, 0, 9};
    private static final float[] REACH = {0, 0.30f, 0.46f, 0, 1}, TINT = {0, 0.07f, 0.12f, 0, 0.24f};
    private static final float WAVE = 620;                  // ms do clarão que corre a esteira quando o fogo pega
    private final Art a;
    private final Board b;
    MoonFire(Art a, Board b) { this.a = a; this.b = b; }

    /** A cor do fogo na mesa, no trilho e na fogueira do fundo, ou -1 no azul e sem fogo. */
    static int hue(int kind) { return RGB[kind]; }

    /** half: do meio da esteira ao trilho. age: ms desde que pegou; heat: de 0 a 1, quanto está aceso. */
    void draw(int kind, double age, float heat, double now, float half) {
        if (RGB[kind] < 0 || heat <= 0) return;
        int rgb = RGB[kind], n = b.detail > 1 ? (N[kind] + 1) / 2 : N[kind];
        float far = REACH[kind];
        b.trap(-half, half, 0.8f, Board.zAt(1), Art.alpha(rgb, TINT[kind] * heat));
        if (!b.still && age < WAVE) { float q = (float) age / WAVE, z = 1 + Board.DEPTH * far * q; b.trap(-half, half, z, z + 0.16f * z, Art.alpha(rgb, 0.55f * (1 - q))); }
        for (int j = n - 1; j >= 0; j--) for (int s = -1; s < 2; s += 2) {      // de trás para a frente, mais juntas lá longe
            float k = j / (float) n, z = 0.94f + Board.DEPTH * far * k * (0.45f + 0.55f * k), beat = b.still ? 1 : (float) (0.86 + 0.14 * Math.sin(now / 83 + j * 2.1 + s));
            float h = TALL[kind] * heat * beat * (j % 2 == 1 ? 0.78f : 1) / z, w = h * 0.72f, x = b.cx + s * (half + 5) / z, y = b.yAt(z) - 4 / z;
            int i = (int) ((b.still ? j * 3 : (long) (now / 62 + j * 3 + (s > 0 ? 5 : 0))) & 7);
            a.glow(x, y - h * 0.25f, h * 0.62f, rgb, 0.34f * heat);
            float al = 0.92f * Math.min(1, heat * 1.4f);
            if (kind == Moons.ORANGE) a.light("FLAME" + i, x - w / 2, y - h, w, h, al); else a.dyed(kind == Moons.GREEN, i, x - w / 2, y - h, w, h, al);
            if (!b.still && b.detail < 2) for (int e = 0; e < 2; e++) {      // brasas da cor do fogo
                double q = now / (620 + 90 * e) + j * 0.37 + e * 0.5 + (s > 0 ? 0.21 : 0);
                float t = (float) (q - Math.floor(q));
                a.glow(x + (float) Math.sin(j * 2.4 + t * 5 + e) * 13 / z, y - h * (0.5f + t * 0.9f), (1 - t) * 6 / z + 1, rgb, (1 - t) * heat);
            }
        }
    }
}
