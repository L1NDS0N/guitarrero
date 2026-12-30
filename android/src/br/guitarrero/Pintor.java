package br.guitarrero;

import java.nio.ByteBuffer;

/** Quem pinta os botões da Oficina (#208, #210), com o motor de shared/oficina convertido em Tinta.java. Igual a web/js/pintor.js, conferido ponto a ponto. Uma linha de execução só: quem abre é quem fecha. */
final class Pintor {
    static final int[] LANES = {0x12b03a, 0xde201e, 0xf6be0e, 0x1e5cec, 0xf4700c, 0x922cdc, 0x46cdff};      // as seis pistas e o Fogo Assombrado
    static final int NEON = 1, VITRAL = 2, WAVES = 10, WAVE = 128;
    private static final int SIDE = 220, RAY = 110;
    static final int[][] FACE = {{157, 78}, {157, 147}};    // miolo inclinado e de cima: tools/oficina_art.py
    private static final int[] ORDER = {0, 1, 2, 3, 4, 7, 5, 6, 8, 9};
    private double big = 1;

    /** Uma pintura pronta: pontos 0xAARRGGBB. */
    static final class Pic { final int w, h; final int[] px; Pic(int w, int h, int[] px) { this.w = w; this.h = h; this.px = px; } }

    Pintor(byte[] data) { Tinta.data(data); }
    /** Solta os 52 MB do motor. */
    void close() { Tinta.free(); }

    /** A imagem do relevo (dez folhas cinza, em duas colunas) -> as folhas na ordem do motor. wide: largura da imagem. */
    static byte[] relief(int[] px, int wide, int w, int h) {
        byte[] out = new byte[10 * w * h];
        int col = w + w % 2;
        for (int q = 0; q < 10; q++) for (int y = 0; y < h; y++) for (int x = 0, to = (ORDER[q] * h + y) * w, at = ((q >> 1) * h + y) * wide + q % 2 * col; x < w; x++) out[to + x] = (byte) (px[at + x] >> 16);
        return out;
    }
    /** Põe o bicho no motor; as contas seguintes são dele. */
    void use(int w, int h, byte[] planes) {
        ByteBuffer m = Tinta.M.duplicate();
        m.position(Tinta.fig_at(0, w, h)); m.put(planes);
        big = 0.43 * Math.hypot(w, h) / RAY;
    }
    private static Pic cut(int at, int w, int h) {
        int[] px = new int[w * h];
        for (int i = 0; i < px.length; i++) { int v = Tinta.M.getInt(at + i * 4); px[i] = v & 0xff00ff00 | (v & 255) << 16 | v >> 16 & 255; }      // o motor guarda R, G, B, A
        return new Pic(w, h, px);
    }
    private void scene(int side, double r, double coarse) { Tinta.scene(side, side, (float) (r / big), side / 2f, side / 2f, (float) coarse); Tinta.stick(0, 0, 0, 1, 0); }
    /** {miolo inclinado, miolo de cima}. */
    Pic[] faces(int style, int rgb) {
        scene(SIDE, SIDE * 0.46, 0.62); Tinta.paint(style, 1, rgb);
        Pic[] out = new Pic[2];
        for (int i = 0; i < 2; i++) out[i] = cut(Tinta.face(FACE[i][0], FACE[i][1], style == NEON ? 2 : 1, rgb), FACE[i][0], FACE[i][1]);
        return out;
    }
    /** A onda do acerto: WAVES quadros, um embaixo do outro. */
    Pic wave(int kind, int rgb) {
        int[] px = new int[WAVE * WAVE * WAVES];
        scene(WAVE, WAVE * 0.19, 1); Tinta.field();
        for (int i = 0; i < WAVES; i++) { Tinta.wave(kind, (i + 0.5f) / WAVES, rgb); System.arraycopy(cut(Tinta.out_at(), WAVE, WAVE).px, 0, px, i * WAVE * WAVE, WAVE * WAVE); }
        return new Pic(WAVE, WAVE * WAVES, px);
    }
    /** A amostra de um estilo ou de um selo na coleção: quadrada, sem miolo. lane 0: as cores do próprio estilo. */
    Pic chip(int side, int style, int lane, int rgb) { scene(side, side * 0.47, 0.7); Tinta.paint(style, lane, rgb); return cut(Tinta.out_at(), side, side); }
}
