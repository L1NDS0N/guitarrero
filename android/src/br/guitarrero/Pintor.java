package br.guitarrero;

import java.nio.ByteBuffer;

/** Quem pinta os botões da Oficina (#208, #210), com o motor de shared/oficina convertido em Tinta.java. Igual a web/js/pintor.js, conferido ponto a ponto. Uma linha de execução só: quem abre é quem fecha. */
final class Pintor {
    static final int[] LANES = {0x12b03a, 0xde201e, 0xf6be0e, 0x1e5cec, 0xf4700c, 0x922cdc, 0x46cdff};      // as seis pistas e o Fogo Assombrado
    static final int NEON = 1, VITRAL = 2, LAMBE = 9, PRANCHA = 18, VHS = 19, WAVES = 10, WAVE = 128;
    private static final int SIDE = 220, RAY = 110;
    static final int[][] FACE = {{157, 78}, {157, 147}};    // miolo inclinado e de cima: tools/oficina_art.py
    private static final int[] ORDER = {0, 1, 2, 3, 4, 7, 5, 6, 8, 9};
    /** A caixa que se pinta, em pontos da folha (tools/pedais_art.py): w e h da folha inteira; x, y, W e H da parte pintada; r, o raio dos adesivos; cx e cy, o meio deles; round, o canto. */
    static final class Box { final float w, h, x, y, W, H, r, cx, cy, round; Box(float... v) { w = v[0]; h = v[1]; x = v[2]; y = v[3]; W = v[4]; H = v[5]; r = v[6]; cx = v[7]; cy = v[8]; round = v[9]; } }
    static final Box PEDAL = new Box(252, 432, 7, 11, 238, 410, 86.4f, 119, 228, 11), CABINET = new Box(420, 420, 17, 46, 386, 361, 118, 193, 214, 16);
    private static final double[] CLOTH = {29.4, 92.4, 356.6, 335.6, 193, 214, 115.5};      // a tela do alto-falante: dois cantos, o meio e o raio do cone
    private final String[] in = new String[4];              // o bicho em cada lugar do motor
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
        java.util.Arrays.fill(in, null);
        set(0, w, h, planes);
        big = 0.43 * Math.hypot(w, h) / RAY;
    }
    private static void set(int slot, int w, int h, byte[] planes) { ByteBuffer m = Tinta.M.duplicate(); m.position(Tinta.fig_at(slot, w, h)); m.put(planes); }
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
    /** Um pedal ou amplificador inteiro, sem a ferragem. list: os adesivos, do de baixo para o de cima; beasts e planes: o bicho e o relevo de cada um; k: pontos pintados por ponto da folha. */
    Pic piece(Box p, int style, java.util.List<Oficina.Sticker> list, java.util.List<Oficina.Piece> beasts, java.util.List<byte[]> planes, double k) {
        int w = (int) Math.round(p.W * k), h = (int) Math.round(p.H * k), n = list.size();
        int[] at = new int[n];
        java.util.List<String> busy = new java.util.ArrayList<>(), have = java.util.Arrays.asList(in);
        for (Oficina.Sticker a : list) busy.add(a.beast);
        for (int i = 0; i < n; i++) {
            int s = have.indexOf(list.get(i).beast);
            if (s < 0) { for (s = 0; s < in.length - 1 && in[s] != null && busy.contains(in[s]); ) s++; set(s, beasts.get(i).w, beasts.get(i).h, planes.get(i)); in[s] = list.get(i).beast; }
            at[i] = s;
        }
        Tinta.scene(w, h, (float) (p.r * k), (float) (p.cx * k), (float) (p.cy * k), 1);
        for (int i = 0; i < n; i++) { Oficina.Sticker a = list.get(i); Tinta.stick(at[i], (float) (a.x / 100.0), (float) (a.y / 100.0), (float) (a.size / 100.0), (float) (a.turn * Math.PI / 180)); }
        // Cartaz, prancha e VHS têm letras: as do maior adesivo
        int top = -1;
        for (int i = 0; i < n; i++) if (top < 0 || list.get(i).size > list.get(top).size) top = i;
        String text = top < 0 || style != LAMBE && style != PRANCHA && style != VHS ? "" : style == PRANCHA ? beasts.get(top).latin : beasts.get(top).cry;
        if (!text.isEmpty()) { int to = Tinta.words(text.length()); for (int i = 0; i < text.length(); i++) Tinta.M.put(to + i, (byte) text.charAt(i)); }
        Tinta.paint(style, 0, 0);
        if (p == CABINET) Tinta.grille((float) (CLOTH[0] * k), (float) (CLOTH[1] * k), (float) (CLOTH[2] * k), (float) (CLOTH[3] * k), (float) (CLOTH[4] * k), (float) (CLOTH[5] * k), (float) (CLOTH[6] * k), style == NEON ? 1 : 0);
        return cut(Tinta.out_at(), w, h);
    }
    /** A amostra de um estilo ou de um selo na coleção: quadrada, sem miolo. lane 0: as cores do próprio estilo. */
    Pic chip(int side, int style, int lane, int rgb) { scene(side, side * 0.47, 0.7); Tinta.paint(style, lane, rgb); return cut(Tinta.out_at(), side, side); }
}
