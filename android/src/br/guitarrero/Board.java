package br.guitarrero;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;

/** Esteira, notas, painel e os botões das laterais. Mesma projeção de web/js/view.js. */
final class Board {
    private static final int H = Art.H, HY = 85, SY = 300, FAR = SY - HY;
    private static final float DEPTH = 3.2f;
    static final int[] COLOR = {0x28e650, 0xff3232, 0xffdc28, 0x3c82ff, 0xff911e, 0xba46ff};
    static final int[][] PICK = {{0, 3}, {0, 1, 2, 3}, {0, 1, 2, 3, 4}, {0, 1, 2, 3, 4, 5}};
    private static final int[] WIDTH = {74, 54, 47, 42};
    private static final int[] MULT = {0xffd8c4ae, 0xffd8c4ae, 0xffffe45a, 0xff8ff078, 0xffff9a3c};
    private final Art a;
    private float needle = 500, vw = 640, cx = 320;
    private double scroll, lastNow;
    private String msg = "";
    private String[] msgLines;
    private long msgAt = -9999;
    private int beat;
    /** Placar da outra pessoa da sala. */
    static final class Mate { String name = "", pic = ""; boolean online = true; long score; int mult = 1, rock = 500; boolean talking; String voice = "", mask = ""; }
    Boolean talk;                                           // botão de falar: null some; true, falando
    static final int TALK_X = 167, TALK_Y = 77, MASK_Y = 123;            // a contar da direita, debaixo da pausa; embaixo, o filtro da voz
    String mask = "";                                       // rosto do filtro de agora
    Mate mate;
    volatile java.util.List<Lyrics.Line> lyrics = java.util.Collections.emptyList();
    float[][] pads = {};                                    // x, y, raio, um por pista

    // O que a pessoa liga e desliga na tela Opções
    boolean showBar = true, showChords = true, tint = true, strings = true;
    Yard.Stage stage;
    private final Cords cords;
    private Chords chords = Chords.NONE;
    private final float[] plank = new float[180];

    Board(Art a) { this.a = a; cords = new Cords(a); }

    static int idx(int lanes) { return lanes == 2 ? 0 : lanes - 3; }
    void reset() { scroll = lastNow = 0; needle = 500; msgAt = -9999; beat = 0; barAt = -1; }
    void say(String s, long t) { msg = s; msgAt = t; msgLines = null; }
    String saying() { return msg; }

    /** 1+1, 2+2, 3+2 e 3+3 botões, num arco que acompanha o polegar. */
    void size(float vw, int lanes) {
        this.vw = vw; cx = vw / 2;
        float[][][] arc = {{{70, 262, 56}}, {{46, 226, 41}, {112, 290, 41}}, {{36, 216, 34}, {94, 250, 34}, {128, 311, 34}}};
        int left = (lanes + 1) / 2;
        pads = new float[lanes][];
        for (int l = 0; l < lanes; l++) {
            boolean r = l >= left;
            float[] p = arc[(r ? lanes - left : left) - 1][r ? lanes - 1 - l : l];
            pads[l] = new float[] {r ? vw - p[0] : p[0], p[1], p[2]};
        }
    }

    /** Pistas sob o dedo: a mais perto, ou duas quando ele cai bem no meio delas. */
    int touch(float x, float y) {
        int near = -1, both = 0;
        float best = 1e9f;
        for (int l = 0; l < pads.length; l++) {
            float d = (float) Math.hypot(x - pads[l][0], y - pads[l][1]);
            if (d < best) { best = d; near = l; }
            if (d < pads[l][2] + 1) both |= 1 << l;
        }
        if (both != 0) return both;
        return near >= 0 && best < pads[near][2] * 1.9f ? 1 << near : 0;
    }

    private static float zAt(double d) { return (float) (1 + d * DEPTH); }
    static float yAt(float z) { return HY + FAR / z; }
    private void trap(float x0, float x1, float za, float zb, int color) {
        a.quad(cx + x0 / za, yAt(za), cx + x1 / za, yAt(za), cx + x1 / zb, yAt(zb), cx + x0 / zb, yAt(zb), color);
    }

    /** Seta de arrastar: dir 1 para o meio, 2 para cima (Thumbs). */
    private static String head(int dir, int side) { return dir == Thumbs.UP ? "ARROW_U" : side == 1 ? "ARROW_L" : "ARROW_R"; }
    private void arrow(float x, float y, float r, int dir, int side, float al) {
        if (dir == Thumbs.UP) a.turn("ARROW_U", x, y, r * 2, r, -90, 0, (int) (255 * al)); else a.spr(head(dir, side), x - r, y - r / 2, r * 2, r, (int) (255 * al));
    }
    /** Pino em pé na mesa: (x, y) é o centro da base. */
    private void pin(String id, float x, float y, float w, float al) { a.spr(id, x - w / 2, y - w * 0.492f, w, w * 0.75f, (int) (255 * al)); }
    private static final float PIN = 1.14f, RAIL_W = 11, RAIL_H = 6;       // pino com a sombra, em pistas; trilho

    /** Uma das setas em fila, correndo para onde o dedo deve ir. */
    private void row(float x, float y, float r, float far, int dir, int s, double phase) {
        float k = (float) (phase - Math.floor(phase));
        arrow(x + (dir == Thumbs.UP ? 0 : (s == 1 ? -1 : 1) * k * far), y - (dir == Thumbs.UP ? k * far : 0), r, dir, s, Math.min(1, 1.7f * (float) Math.sin(Math.PI * k)));
    }

    /** Pinos arrastados: o que valeu sai na direção da seta, com rastro; o que escapou tomba, e a seta se parte. */
    private void gone(Rules p, int n, int lw, int[] pick, double now) {
        float w = lw * PIN;
        for (Rules.Gone g : p.gone) {
            int s = Thumbs.side(g.l, n), rgb = p.spOn ? 0x6edcff : COLOR[pick[g.l]];
            float k = (float) (now - g.t) / (g.ok ? 480 : 640), x = cx + (g.l - (n - 1) / 2f) * lw;
            float vx = g.dir == Thumbs.UP ? 0 : s == 1 ? -1 : 1, vy = g.dir == Thumbs.UP ? -1 : -0.16f;
            if (k < 0 || k >= 1) continue;
            if (g.ok) {
                float d = go(k);
                for (int j = 1; j < 7; j++) { float e = go(k - j * 0.055f); a.glow(x + vx * e, SY - 12 + vy * e, w * (0.62f - j * 0.07f), rgb, (1 - k) * (0.5f - j * 0.06f)); }
                for (int j = 0; j < 6; j++) {
                    float q = j * 2.4f + g.l, r = 10 + k * 34, z = 8 * (1 - k) + 1;
                    a.light("SPARK", x + vx * d * 0.55f + (float) Math.cos(q) * r - 4, SY - 14 + vy * d * 0.55f + (float) Math.sin(q) * r * 0.6f - 4 + k * k * 26, z, z);
                }
                for (int j = 2; j >= 0; j--) {
                    float e = go(k - j * 0.075f), al = (float) Math.pow(1 - k, 1.3) * (j == 0 ? 1 : j == 1 ? 0.35f : 0.16f);
                    pin((p.spOn ? "GEM_SP" : "GEM") + pick[g.l], x + vx * e, SY - 6 + vy * e, w * (1 - 0.3f * k), al);
                    if (j == 0) arrow(x + vx * (e + 20), SY - 22 + vy * (e + 20), w * 0.31f, g.dir, s, al);
                }
            } else {
                float al = (float) Math.pow(1 - k, 0.8);
                for (int j = 0; j < 5; j++) { float q = j * 1.9f + g.l; a.circle(x + (float) Math.cos(q) * (14 + 30 * k), SY - 8 - k * 26 + (float) Math.sin(q) * 10, 8 + 14 * k, Art.alpha(0x80748a, al * 0.16f)); }      // poeira
                a.turn("TARGET" + pick[g.l], x - vx * 26 * k, SY - 12 + 74 * k * k, w * 0.94f, w * 0.7f, (vx == 0 ? 1 : vx) * -86 * k, 0, (int) (255 * al));
                for (int h = -1; h < 2; h += 2) a.turn(head(g.dir, s), x + (vy == -1 ? 0 : h * 8) + h * 22 * k, SY - 34 - (vy == -1 ? h * 8 : 0) - 26 * k + 96 * k * k, w * 0.62f, w * 0.31f, (vy == -1 ? -90 : 0) + h * 109 * k, h, (int) (255 * al));
            }
        }
    }
    private static float go(float q) { q = Math.max(0, q); return 170 * q * (0.45f + 0.55f * q); }

    /** Nota segurada que vem vindo: fita com beira escura e luz no meio. */
    private void ribbon(float x, float za, float zb, int col, float al) {
        trap(x - 6.6f, x + 6.6f, za, zb, Art.alpha(0x10080a, al * 0.75f));
        trap(x - 5, x + 5, za, zb, Art.alpha(col, al));
        trap(x - 1.6f, x + 1.2f, za, zb, Art.alpha(0xffffff, al * 0.42f));
    }
    /** Faixa na altura do topo do trilho; s: -1 esquerda, 1 direita. */
    private void edge(int s, float x0, float x1, float za, float zb, int color) {
        a.quad(cx + s * x0 / za, yAt(za) - RAIL_H / za, cx + s * x1 / za, yAt(za) - RAIL_H / za, cx + s * x1 / zb, yAt(zb) - RAIL_H / zb, cx + s * x0 / zb, yAt(zb) - RAIL_H / zb, color);
    }

    void draw(Rules p, Library.Chart ch, double now, float speed) {
        int n = p.lanes, lw = WIDTH[idx(n)];
        int[] pick = PICK[idx(n)];
        float half = lw * n / 2f, zNear = (float) FAR / (H - HY), zFar = zAt(1);
        double appr = Rules.APPROACH[p.diff] / speed;
        scroll += Math.max(0, now - lastNow) / appr * 443;
        lastNow = now;
        chords = ch.chords;
        int tone = tint ? chords.board(now) : -1;            // cor do acorde, nas bordas e nas cordas
        boolean deck = wood(half, zNear, zFar);
        if (!deck) for (int y = (int) yAt(zFar); y < H; y++) {      // sem placa de vídeo, uma linha de textura por linha
            float z = FAR / (y + 0.5f - HY);
            int v = 127 - (int) (((z - 1) / DEPTH * 443 + scroll) % 128 + 128) % 128;
            a.strip("WOOD", v, cx - half / z, y, half * 2 / z);
        }
        for (int i = 0; i < 6; i++) { float za = zFar - (zFar - 1.5f) * (i + 1) / 6, zb = zFar - (zFar - 1.5f) * i / 6; trap(-half, half, za, zb, Art.alpha(0x0a0508, 0.85f - i * 0.14f)); }
        a.glow(cx, yAt(zFar) + 22, half * 0.75f, 46, p.spOn ? 0x4696ff : 0xff8c32, 0.26f * (float) (0.8 + 0.2 * Math.sin(now / 90) * Math.sin(now / 37)));      // a fogueira, lá no fundo, clareia as tábuas
        if (p.spOn) trap(-half, half, zNear, zFar, 0x382878ff);
        if (tone >= 0) trap(-half, half, zNear, zFar, Art.alpha(tone, 0.08f));
        if (p.missFlash > 0) trap(-half, half, zNear, zFar, Art.alpha(0xff1e0a, (float) p.missFlash / 800));
        if (p.slipFlash > 0) { float al = (float) p.slipFlash / 420; trap(-half, half, zNear, zFar, Art.alpha(0x120a22, al * 0.5f)); trap(-half, half, 0.98f, 1.03f, Art.alpha(0xb08ce2, al * 0.8f)); }      // arrasto errado: a esteira apaga, em vez de ficar vermelha
        cords.cx = cx;
        for (int l = 0; l < n; l++) {
            float x = (l - (n - 1) / 2f) * lw;
            if (l == p.dead || !strings || !cords.draw(p.cord[l], now - p.cordAt[l], l / (n - 1.0), x, tone >= 0 ? tone : p.spOn ? 0x6edcff : COLOR[pick[l]]))
                trap(x - 1, x + 1, zNear, zFar, p.spOn && tone < 0 ? 0x9978beff : 0x80d6aa78);
        }
        int rail = tone >= 0 ? 0xff000000 | tone : p.spOn ? 0xff50c8ff : 0xffe28c46;
        if (!deck) { trap(-half - 5, -half, zNear, zFar, rail); trap(half, half + 5, zNear, zFar, rail); }
        else for (int s = -1; s < 2; s += 2) {              // filete aceso na quina do trilho e a sombra dele na tábua
            trap(s * half, s * (half - 6), zNear, zFar, 0x6b060306);
            edge(s, half - 0.4f, half + 4, zNear, zFar, Art.alpha(rail, 0.25f)); edge(s, half - 0.4f, half + 1.5f, zNear, zFar, Art.alpha(rail, 0.9f));
        }
        for (int i = beat; i < ch.beats.length; i++) {
            float z = zAt((ch.beats[i] - now) / appr);
            if (z > zFar) break;
            if (z < zNear) { beat = i; continue; }
            float th = (ch.bar[i] ? 0.02f : 0.008f) * z, al = (ch.bar[i] ? 0.9f : 0.42f) * Math.min(1, (zFar - z) * 1.5f);      // traste de latão: sombra, corpo e fio de luz
            trap(-half, half, z - th * 2.1f, z, Art.alpha(0x080406, al * 0.6f));
            trap(-half, half, z - th, z + th, Art.alpha(0xa8682e, al));
            trap(-half, half, z, z + th * 0.8f, Art.alpha(0xffdea0, al * 0.85f));
        }
        for (int l = 0; l < n; l++) {
            float mid = (l - (n - 1) / 2f) * lw, w = lw * PIN;
            boolean on = (p.held >> l & 1) != 0;
            if (on && p.hold[l] == null) trap(mid - lw * 0.44f, mid + lw * 0.44f, 1, 2.1f, Art.alpha(COLOR[pick[l]], 0.22f));
            pin((on ? "TARGET_ON" : "TARGET") + pick[l], cx + mid, SY, w, 1);
            Rules.Note h = p.hold[l];
            if (h == null) continue;
            float ze = Math.min(zFar, Math.max(1, zAt((h.ms + h.sus - now) / appr)));
            int rgb = tone >= 0 ? tone : p.spOn ? 0x6edcff : COLOR[pick[l]];
            if (strings) cords.held(now - p.cordAt[l], l / (n - 1.0), mid, rgb, ze);
            else trap(mid - 5.6f, mid + 5.6f, 1, ze, 0xff000000 | rgb);
        }
        int end = p.first;
        while (end < p.notes.length && zAt((p.notes[end].ms - now) / appr) <= zFar) end++;
        for (int i = end - 1; i >= p.first; i--) {          // de trás para a frente
            Rules.Note o = p.notes[i];
            if (o.st == 1 || o.st == 3) continue;
            float z = zAt((o.ms - now) / appr), al = Math.min(1, (zFar - z) * 1.6f);
            boolean dead = o.st == 2, hopo = (o.flags & Rules.HOPO) != 0, sp = (o.flags & Rules.SP) != 0;
            for (int l = 0; l < n; l++) if ((o.mask >> l & 1) != 0) {
                float mid = (l - (n - 1) / 2f) * lw;
                int col = dead ? 0x5a5458 : p.spOn ? 0x5ad2ff : COLOR[pick[l]];
                if (o.sus > 0) {
                    float ze = Math.min(zFar, zAt((o.ms + o.sus - now) / appr)), za = Math.max(zNear, z);
                    if (ze > za) ribbon(mid, za, ze, col, 0.9f);
                }
                if (z < zNear) continue;
                float w = lw * PIN / z, x = cx + mid / z + (p.susto > 0 ? (float) Math.sin(now / 45 + i * 2) * 8 / z : 0), y = yAt(z) + (p.susto > 0 ? (float) Math.cos(now / 38 + i) * 5 / z : 0);
                if (sp && !dead) a.glow(x, y, w * 0.8f, col, 0.35f);
                pin(p.spOn ? hopo ? "HOPO_SP" : "GEM_SP" + pick[l] : (sp ? "STARGEM" : hopo ? "HOPO" : "GEM") + pick[l], x, y, w, dead ? 0.35f : al);
                int s = Thumbs.side(l, n);
                if (!dead && o.pull != null && o.pull[s] != 0) { a.glow(x, y - w * 0.58f, w * 0.48f, col, 0.7f * al); arrow(x, y - w * ((o.pull[s] == Thumbs.UP ? 0.72f : 0.56f) + 0.03f * (float) Math.sin(now / 110)), w * 0.31f, o.pull[s], s, al); }
            }
        }
        for (int l = 0; l < n; l++) {                       // na mão: arraste agora
            int s = Thumbs.side(l, n), dir = p.armed == null || (p.armed.mask >> l & 1) == 0 ? 0 : p.armed.pull[s];
            if (dir == 0) continue;
            float x = cx + (l - (n - 1) / 2f) * lw, w = lw * PIN;
            pin(p.spOn ? "HOPO_SP" : "HOPO" + pick[l], x, SY - 5, w, 1);
            a.glow(x, SY - 30, w * 0.8f, p.spOn ? 0x6edcff : COLOR[pick[l]], 0.6f);
            for (int j = 0; j < 3; j++) row(x, SY - 32, w * 0.33f, 40, dir, s, (now - p.armed.at) / 330 + j / 3.0);
        }
        if (p.susto > 0) a.spr("LOBO" + ((long) (now / 160) & 1), cx - 65 + (float) Math.sin(now / 420) * 60, 96, 130, 165, (int) Math.min(190, p.susto / 4));
        if (p.breu > 0) {                                   // Breu no Quintal: só se enxerga rente aos alvos
            float k = (float) Math.min(1, Math.min(p.breu / 500, (6000 - p.breu) / 250 + 0.1)), zb = 1.28f;
            trap(-half, half, 1.5f, zFar, Art.alpha(0x020208, 0.97f * k));
            for (int i = 0; i < 6; i++) trap(-half, half, zb + 0.22f * i / 6, zb + 0.22f * (i + 1) / 6, Art.alpha(0x020208, 0.97f * k * (i + 1) / 7));
        }
        if (p.dead >= 0 && p.dead < n) {
            float mid = (p.dead - (n - 1) / 2f) * lw;
            trap(mid - lw * 0.46f, mid + lw * 0.46f, zNear, zFar, 0xcc080406);
            a.spr("POW_CORDA", cx + mid - 24, SY - 56, 48, 34);
            a.text("Bata! " + p.deadHits, cx + mid, SY - 68, 15, 0xffffd36a, 0, false, true);
        }
        gone(p, n, lw, pick, now);
        for (int l = 0; l < n; l++) if (p.flame[l] > 0) fire(p, l, lw, pick[l], cx + (l - (n - 1) / 2f) * lw, now);
    }

    /** Acerto: labareda, onda de choque na madeira e brasas. */
    private void fire(Rules p, int l, int lw, int color, float x, double now) {
        boolean hold = p.hold[l] != null;
        float age = (float) (300 - p.flame[l]) / 300, k = hold ? 0.8f : (float) Math.min(1, p.flame[l] / 220), w = lw * (0.95f + 0.25f * k), h = w * 1.5f * (0.7f + 0.45f * k);
        a.glow(x, SY - 6, lw * 0.95f, COLOR[color], 0.55f * k);
        a.light("FLAME" + (p.spOn ? "_SP" : color == 5 ? "_RX" : "") + ((long) (now / 42 + l * 3) & 7), x - w / 2, SY - h + 9, w, h, k);
        if (!hold) { float r = lw * (0.5f + 0.9f * (1 - (1 - age) * (1 - age))); a.light((p.spOn ? "WAVE_SP" : "WAVE") + color, x - r, SY - r / 2, r * 2, r, 1 - age * age * age); }   // a onda leva a gravura do pino
        for (int i = 0; i < 7; i++) {                       // cada brasa com seu rumo, sempre o mesmo
            float t = hold ? (float) ((now / 520 + i * 0.37 + l * 0.2) % 1) : age * (0.8f + i % 3 * 0.1f), z = (1 - t) * (i % 2 == 1 ? 7 : 5) + 1.5f;
            if (t >= 0) a.light("SPARK", x + (float) Math.cos(i * 2.4 + l * 1.3) * lw * (0.15f + 0.62f * t) - z / 2, SY - 10 - (26 + i * 9) * t + 22 * t * t - z / 2, z, z, (1 - t) * 0.95f);
        }
    }

    void hud(Rules p, double now, int len, long t, boolean touch) {
        if (showBar) bar(p, now, len);
        else {                                              // só o pavio: andamento da música
            float w = (float) (vw * Math.min(1, Math.max(0, now / len)));
            a.rect(w, 1, vw - w, 2, 0xff8a6a44); a.rect(0, 1, w, 2, 0xcc281a16);
            a.glow(w, 2, 12, 0xff9632, 0.9f);
        }

        a.spr("SIGN", 6, 8, 130, 80);
        a.text(String.format(java.util.Locale.GERMANY, "%,d", p.score), 124, 25, 15, 0xffffe6b0, 1, false, true);
        String m = p.mult() + "x";
        float cheer = (float) (1 - (p.now - p.doubled) / 700);
        if (cheer > 0 && cheer <= 1) a.glow(36, 50, 46, p.spOn ? 0x5ab4ff : 0xff9632, cheer * 0.8f);
        a.text(m, 16, 58, m.length() < 3 ? 26 : m.length() == 3 ? 22 : m.length() == 4 ? 17 : 14, p.spOn ? 0xff8fe0ff : MULT[Math.min(4, p.level + 1)], -1, true, true);
        if (p.spOn) a.text("Fogo Assombrado", mate == null ? 71 : 142, mate == null ? 100 : 20, 14, 0xff8fe0ff, mate == null ? 0 : -1, false, true);
        int led = p.leds();
        for (int i = 0; i < 10; i++) a.rect(68 + i * 5.6f, 47, 4, 4, i < led ? p.spOn ? 0xff6cc8ff : 0xffff8a2a : 0x73000000);
        a.text("" + p.combo, 124, 64, 15, p.combo >= 50 ? 0xffffd24a : 0xffe8d8c4, 1, false, true);

        float mx = vw - 138, gx = mx + 66, gy = 53;         // manômetro no barril
        needle += (p.rock - needle) * 0.12f;
        a.spr("METER", mx, 8, 132, 86);
        if (p.rock < 333 && t % 500 < 250) a.glow(gx, gy, 60, 0xff280a, 0.5f);
        double an = Math.PI * (1 - needle / Rules.ROCK_MAX) + Math.sin(t / 60.0) * 0.02;
        a.line(gx, gy, gx + (float) Math.cos(an) * 38, gy - (float) Math.sin(an) * 26, 3.4f, 0xff6a120c);
        a.circle(gx, gy, 5, 0xff20100c);

        if (mate != null) {
            a.spr("SIGN", 6, 92, 130, 84);
            boolean dressed = mate.talking && !mate.voice.isEmpty();     // falando com filtro: o rosto e o nome dele
            a.text(a.fit(dressed ? mate.voice : mate.name, 13, 108), 16, 107, 13, dressed ? 0xff9fe06a : mate.online ? 0xffffe6b0 : 0xffa89a8a, -1, false, true);
            a.face(dressed ? mate.mask : mate.pic, 14, 117, 37);
            if (mate.talking) for (int i = 0; i < 3; i++) { float h = 5 + 4 * (float) Math.abs(Math.sin(t / 90.0 + i * 1.7)); a.rect(108 + i * 5, 147 - h / 2, 3, h, 0xff9fe06a); }
            a.text(mate.online ? mate.mult + "x" : "caiu", 56, 147, 14, 0xffd8c4ae, -1, false, true);
            a.text(String.format(java.util.Locale.GERMANY, "%,d", mate.score), 124, 132, 14, 0xffffe6b0, 1, false, true);
            if (p.team) a.text(String.format(java.util.Locale.GERMANY, "Dupla %,d", p.score + mate.score), 16, 170, 14, 0xffffd36a, -1, false, true);
            else { a.rect(16, 156, 108, 4, 0x80000000); a.rect(16, 156, 108 * mate.rock / 1000f, 4, mate.rock < 333 ? 0xffe0402a : 0xffe8b83a); }
        }
        if (talk != null) { a.circle(vw - TALK_X, TALK_Y, 21, talk ? 0xcc3c7828 : 0x99140806); a.text("Falar", vw - TALK_X, TALK_Y, 13, Art.CREAM, 0, false, false); a.face(mask, vw - TALK_X - 19, MASK_Y - 19, 38); }
        if (now < 0) a.text("" + Math.min(3, (int) Math.ceil(-now / 1000)), cx, 160, 72, 0xffffd36a, 0, true, true);
        if (p.duel) for (int i = 0; i < p.powers.size(); i++) {             // feitiços guardados no lugar da garrafa
            String k = p.powers.get(i);
            float s = i == 0 ? 46 : 32, px = vw - 8 - s - (i == 0 ? 0 : 14 + 36 * i), py = i == 0 ? 116 : 124;
            a.rect(px, py, s, s, 0xb3140806);
            a.spr(k.equals("breu") ? "POW_BREU" : k.equals("corda") ? "POW_CORDA" : "LOBO0", px + 2, py + 2, s - 4, s - 4);
            if (i == 0 && t % 900 < 600) a.text("Solta!", vw - 8, py + 58, 15, 0xffffd36a, 1, false, true);
        } else bottle(p, t);
        controls(p, now, t, touch);
    }

    /** Madeira deitada em perspectiva de verdade, na placa de vídeo. */
    private boolean wood(float half, float near, float far) {
        if (stage == null) return false;
        float e = half + RAIL_W, h = RAIL_H;                // x, altura, x, altura, u, u, luz: tábua, lado de dentro e topo de cada trilho
        float[][] part = {{-half, 0, half, 0, 0.002f, 0.873f, 1}, {-half, h, -half, 0, 0.92f, 0.88f, 0.4f}, {half, 0, half, h, 0.88f, 0.92f, 0.55f}, {-e, h, -half, h, 0.88f, 0.995f, 1}, {half, h, e, h, 0.88f, 0.995f, 1}};
        for (int i = 0; i < 20; i++) {
            float[] q = part[i / 4];
            int r = i % 2;
            float z = i % 4 < 2 ? far : near, k = q[6];
            float[] v = {cx + q[r * 2] / z, yAt(z) - q[r * 2 + 1] / z, q[4 + r], (float) (1 - ((z - 1) / DEPTH * 443 + scroll % 128) / 128), k, k, k, 1, z};
            System.arraycopy(v, 0, plank, i * 9, 9);
        }
        return stage.wood(plank, vw);
    }

    // Barra de notas: cada uma aparece depois de tocada, na cor da pista ou cinza se errou. Só desenha o que é novo.
    private static final int BH = 18;
    private Bitmap strip;
    private Canvas pen;
    private final Paint ink = new Paint();
    private int barAt = -1;
    private void bar(Rules p, double now, int len) {
        float x = 142, w = vw - 332;                        // entre a placa e o botão de pausa
        if (barAt < 0) { strip = Bitmap.createBitmap((int) w * 2, BH, Bitmap.Config.ARGB_8888); pen = new Canvas(strip); barAt = 0; }
        for (; barAt < p.first; barAt++) {
            Rules.Note o = p.notes[barAt];
            int on = Integer.bitCount(o.mask), j = 0;
            float px = 6 + (float) Math.min(1, Math.max(0, (double) o.ms / len)) * (strip.getWidth() - 12), h = (BH - 6f) / on;
            for (int l = 0; l < p.lanes; l++) if ((o.mask >> l & 1) != 0) {
                ink.setColor(0xff000000 | (o.st == 1 ? COLOR[PICK[idx(p.lanes)][l]] : 0x77706f));
                pen.drawRect(px - 1.5f, 3 + j * h, px + 1.5f, 3 + ++j * h - (on > 1 ? 1 : 0), ink);
            }
        }
        a.rect(x, 3, w, 9, 0x6b0e0914); a.rect(x, 3, w, 0.75f, 0x57d6bea0); a.rect(x, 11.25f, w, 0.75f, 0x57d6bea0);
        a.image(strip, x, 3, w, 9, 204);
        a.circle(x + 3 + (float) Math.min(1, Math.max(0, now / len)) * (w - 6), 7.5f, 3, 0xfffff1cf);
    }

    // Cinco acordes: dois que passaram, sem cor; o de agora, maior; os dois próximos, já coloridos
    private static final float[][] FIVE = {{-2, -78, 11, 0.45f}, {-1, -45, 12, 0.7f}, {0, 0, 23, 1}, {1, 49, 14, 1}, {2, 84, 13, 0.85f}};
    private void five(double now, float y) {
        int i = chords.at(now);
        for (float[] f : FIVE) {
            int k = i + (int) f[0];
            if (k < 0 || k >= chords.ms.length || i < 0 && f[0] < 1) continue;
            a.text(chords.name[k], cx + f[1], y, f[2], Art.alpha(f[0] < 0 ? 0xb5aaa2 : Chords.color(chords.name[k]), f[3]), 0, false, true);
        }
    }

    private void bottle(Rules p, long t) {
        float x = vw - 40, y = 112, lv = (float) p.sp / Rules.SP_MAX * 57;                      // garrafa de cachaça
        boolean ready = p.sp >= Rules.SP_MIN || p.spOn;
        if (ready || p.spFlash > 0) a.glow(x + 11, y + 42, 50, 0x3c96ff, (float) (0.45 + 0.2 * Math.sin(t / 110.0)));
        a.spr("BOTTLE", x, y, 22, 75);
        int liquid = ready ? 0xd95abeff : 0xd9f0a032;
        a.rect(x + 4, y + 71 - Math.min(lv, 44), 14, Math.min(lv, 44), liquid);
        if (lv > 44) a.rect(x + 9, y + 71 - lv, 4, lv - 44, liquid);
        a.spr("ROTULO", x + 5, y + 29, 12, 41, 184);
        a.light("GLASS", x, y, 22, 75);
        if (p.sp >= Rules.SP_MIN && !p.spOn && t % 900 < 600) a.text("Solta!", x - 6, y + 36, 16, 0xff9fe2ff, 1, false, true);

    }

    private void controls(Rules p, double now, long t, boolean touch) {
        if (touch) for (int l = 0; l < pads.length; l++) {
            float[] b = pads[l];
            int k = PICK[idx(p.lanes)][l];
            boolean on = (p.held >> l & 1) != 0;
            float r = b[2] * (on ? 0.94f : 1);
            a.spr((on ? "PAD_ON" : "PAD") + k, b[0] - r * 1.12f, b[1] - r * 1.2f, r * 2.24f, r * 2.24f, on ? 255 : 225);
            if (on) a.glow(b[0], b[1], r * 1.5f, COLOR[k], 0.5f);
            int s = Thumbs.side(l, p.lanes);
            Rules.Note o = p.armed;
            for (int i = p.first; o == null && i < Math.min(p.notes.length, p.first + 3); i++) if (p.notes[i].pull != null && p.notes[i].st == 0 && p.notes[i].ms - now < 700) o = p.notes[i];
            if (o != null && (o.mask >> l & 1) != 0 && o.pull[s] != 0) for (int j = 0; j < 2; j++) row(b[0], b[1], b[2] * 0.72f, b[2] * 0.7f, o.pull[s], s, now / 420 + j / 2.0);      // aqui e para lá
        }
        float top = showBar ? 9 : 0;
        boolean sing = lyrics(now, top), five = showChords && chords.ms.length > 0;
        if (five) five(now, (lyrics.isEmpty() ? 20 : 58) + top);
        long age = t - msgAt, life = 1300 + msg.length() * 32;              // frase comprida fica mais tempo
        if (age >= life) return;
        float room = vw - 300;                              // entre a placa e o ponteiro
        if (msgLines == null) msgLines = a.wrap(msg, 18, room);
        float size = a.shrink(msgLines, 18, room), big = Math.min(a.shrink(msgLines, 28, room), size + Math.max(0, 160 - age) / 16f);        // entra maior, mas não passa da largura
        for (int i = 0; i < msgLines.length; i++)
            a.text(msgLines[i], cx, (five ? lyrics.isEmpty() ? 48 : 86 : sing ? 64 : 46) + top - Math.max(0, age - life + 400) / (sing || five ? 80f : 20f) + i * size * 1.05f, big, p.spOn ? 0xffaee8ff : 0xffffd36a, 0, true, true);
    }

    static Lyrics.Line at(java.util.List<Lyrics.Line> l, double now) { for (Lyrics.Line x : l) if (now < x.end) return x; return null; }
    /** Verso atual e, em tom suave, o próximo. */
    private boolean lyrics(double now, float top) {
        java.util.List<Lyrics.Line> l = lyrics;
        Lyrics.Line cur = at(l, now);
        if (cur == null) return false;
        boolean on = now >= cur.start;
        int i = l.indexOf(cur) + (on ? 1 : 0);
        if (on) sing(cur.text, 20 + top, 18, 0xfffff3cf);
        if (i < l.size() && l.get(i).start - now < 6000) sing(l.get(i).text, 39 + top, 14.5f, 0xffb9aca0);
        return true;
    }
    private void sing(String s, float y, float size, int color) {
        float w = a.width(s, size), room = vw - 340;        // entre a placa e o botão de pausa
        a.text(s, cx, y, w > room ? size * room / w : size, color, 0, false, true);
    }
}
