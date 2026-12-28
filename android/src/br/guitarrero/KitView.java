package br.guitarrero;

import android.graphics.Bitmap;

/** Desenho da esteira de bateria: as peças que vêm vindo, a faixa do bumbo e os botões da tela. Igual a web/js/kitview.js; folha de tools/drums.py. */
final class KitView {
    static final int COLS = 4, LANE = 100;        // pistas das peças, que o bumbo atravessa; largura de cada uma tocando nos alvos, com a tela deitada
    private static final int NOTE = 0, BLUE = 192, PAD = 384, BAR = 640, BAR_BLUE = 768, TROUGH = 896;
    private static final float BIG = 1.2f;                  // largura do desenho da peça, com a sombra, em pistas
    static final float[][] LEFT = {{47, 311, 43}, {45, 222, 37}, {119, 268, 37}};      // bumbo, peça de fora e peça de dentro: x a contar da beira, y e raio
    private final Art a;
    private final Ember ember;
    KitView(Art a, Ember ember) { this.a = a; this.ember = ember; }

    /** Um botão por peça e dois para o bumbo, um embaixo de cada polegar: o sexto também é ele. */
    static float[][] pads(float vw) {
        float[][] p = new float[6][];
        for (int i = 0; i < 3; i++) { float[] b = LEFT[i]; p[i] = b.clone(); p[i == 0 ? 5 : 5 - i] = new float[] {vw - b[0], b[1], b[2]}; }
        return p;
    }
    private void bit(int x, int y, int w, int h, float dx, float dy, float dw, float dh, float al) { if (a.drums != null) a.part(a.drums, a.drums.getWidth() / 1280f, x, y, w, h, dx, dy, dw, dh, (int) (255 * al)); }
    /** Peça l em pé na madeira: (x, y) é o centro da base. */
    private void piece(int l, int row, float x, float y, float w, float al) { bit((l - 1) * 256, row, 256, 192, x - w / 2, y - w * 0.492f, w, w * 0.75f, al); }
    /** A faixa do bumbo, com o meio em y e half de cada lado. */
    private void bar(int row, float x, float y, float half, float al) { float w = half * 2 * 1024 / 996; bit(0, row, 1024, 128, x - w / 2, y - w * 0.062f, w, w * 0.12f, al); }
    /** O cocho onde o bumbo cai: mais alto que a faixa, para aparecer entre os alvos. */
    private void trough(float x, float SY, float half) { float w = half * 2 * 1024 / 996, h = w * 0.185f; bit(0, TROUGH, 1024, 128, x - w / 2, SY - h * 0.48f, w, h, 1); }

    void draw(Board b, Rules p, double now, double appr, float cx, float lw, float zNear, float zFar) {
        float SY = b.SY, half = lw * COLS / 2f, k = (float) Math.min(1, p.flame[0] / 220);
        for (int l = 1; l < COLS; l++) b.trap(l * lw - half - 0.8f, l * lw - half + 0.8f, zNear, zFar, 0x70d6aa78);
        boolean on = (p.held & 1) != 0;
        trough(cx, SY, half);
        if (on) a.glow(cx, SY, half * 1.15f, 20, Board.COLOR[0], 0.55f);
        for (int l = 1; l <= COLS; l++) {
            float mid = (l - 2.5f) * lw;
            boolean down = (p.held >> l & 1) != 0;
            if (down) b.trap(mid - lw * 0.44f, mid + lw * 0.44f, 1, 2.1f, Art.alpha(Board.COLOR[l], 0.22f));
            b.pin((down ? "TARGET_ON" : "TARGET") + l, cx + mid, SY, lw * 1.14f, 1);
        }
        int end = p.first;
        while (end < p.notes.length && Board.zAt((p.notes[end].ms - now) / appr) <= zFar) end++;
        for (int i = end - 1; i >= p.first; i--) {          // de trás para a frente
            Rules.Note o = p.notes[i];
            float z = Board.zAt((o.ms - now) / appr), y = b.yAt(z), al = o.st == 2 ? 0.35f : Math.min(1, (zFar - z) * 1.6f);
            if (o.st == 1 || z < zNear) continue;
            boolean star = (o.flags & Rules.SP) != 0 && o.st != 2;
            if ((o.mask & 1) != 0) {
                bar(p.spOn ? BAR_BLUE : BAR, cx, y - 5 / z, half / z, al);
                if (star) for (int s = -1; s < 2; s += 2) ember.fire(cx + s * half * 0.86f / z, y - 5 / z, lw * 0.5f / z, now + i * 300, true, b.still, 0.8, 0);
            }
            for (int l = 1; l <= COLS; l++) if ((o.mask >> l & 1) != 0) {
                float x = cx + (l - 2.5f) * lw / z, w = lw * BIG / z;
                if (star) ember.fire(x, y - w * 0.05f, w * 0.8f, now + i * 300, true, b.still, 0.8, 0);      // enche a garrafa: já vem com a chama azul
                piece(l, p.spOn ? BLUE : NOTE, x, y, w, al);
            }
        }
        if (k > 0) {                                        // bumbada: a faixa inteira acende e dá um tranco para cima
            int rgb = p.spOn ? 0x5abeff : Board.COLOR[0];
            float up = (float) (300 - p.flame[0]) / 300;
            a.glow(cx, SY - 4, half * 1.35f, 34, rgb, 0.7f * k);
            bar(p.spOn ? BAR_BLUE : BAR, cx, SY - 5 - 16 * up, half * (1 + 0.12f * up), 1 - up);
            for (int s = -2; s <= 2; s++) { float h = lw * 0.8f * (0.5f + 0.5f * k); a.light("FLAME" + (p.spOn ? "_SP" : "") + ((long) (now / 42 + s * 3 + 6) & 7), cx + s * half * 0.42f - lw * 0.3f, SY - h + 5, lw * 0.6f, h, 0.8f * k); }
        }
        for (int l = 1; l <= COLS; l++) if (p.flame[l] > 0) b.fire(p, l, lw, l, cx + (l - 2.5f) * lw, now);
    }

    /** Os botões; tocando nos próprios alvos, só os dois bumbos, e só em pé, que é onde há lugar. No comecinho, com o nome de cada peça. */
    void controls(Board o, Rules p, double now) {
        float far = o.pins && !o.tall() ? LANE * COLS / 2f + 48 : 0;
        for (int i = 0; i < o.pads.length; i++) {
            int l = i % Kit.LANES;
            float[] b = o.pads[i];
            boolean on = (p.held >> l & 1) != 0, own = !o.pins || l == 0 && o.tall();
            if (own) {
                float r = b[2] * (on ? 0.93f : 1) * 1.13f;
                bit(l == 0 ? 1024 : (l - 1) * 256, PAD, 256, 256, b[0] - r, b[1] - r * 1.05f, r * 2, r * 2, on ? 1 : 0.92f);
                if (on) a.glow(b[0], b[1], b[2] * 1.5f, Board.COLOR[l], 0.6f);
            }
            if (now >= 6000) continue;
            float x = l > 0 || far == 0 ? b[0] : o.vw / 2 + (i == 0 ? -far : far), y = own ? b[1] + b[2] * 0.72f : l > 0 ? o.SY + 22 : 308;
            a.text(Kit.PIECES[l], x, y, 14, Art.CREAM, 0, false, true);
        }
    }
}
