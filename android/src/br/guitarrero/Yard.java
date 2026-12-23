package br.guitarrero;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import java.util.Random;

/** O quintal escuro: mesma cena de web/js/yard.js, espalhada na largura da tela do aparelho. */
final class Yard {
    private static final int H = Art.H, FY = 158;
    private final Art a;
    private final Random rnd = new Random();
    private final int[] fires = {62, 62, 80, 98, 118};
    private Bitmap back;
    private float vw = 640, scale = 1, star, fire = 60;
    private long last, nextGhost = 5000, ghostAt = -1;
    private int ghost, ghostDir;
    private final float[][] sparks = new float[40][];       // x, y, vx, vy, idade
    boolean scared, starOn, menu, fail;
    int mult = 1;
    double beat;

    private static final class Actor {
        final float x, y, h; final String face, hat, item; final int top, leg, skin; final boolean skirt, hair, plaits;
        Actor(float x, float y, float h, String face, int top, int leg, int skin, String hat, String item, String more) {
            this.x = x; this.y = y; this.h = h; this.face = "FACE_" + face; this.top = top; this.leg = leg; this.skin = skin;
            this.hat = hat; this.item = item; skirt = more.contains("saia"); hair = more.contains("cabelo"); plaits = more.contains("chiquinha");
        }
    }
    private static final Actor[] BAND = {
        new Actor(420, 184, 66, "CANTORA", 0xd62832, 0xe2d6c8, 0xb6744c, null, null, "saia cabelo"),
        new Actor(222, 184, 66, "TRIANGULO", 0x3468a8, 0xc4b492, 0x7a4a32, "HAT_PALHA", "TRIANG", ""),
        new Actor(516, 188, 64, "VO", 0x963c78, 0x783060, 0xba7a54, null, null, "saia"),
        new Actor(170, 208, 92, "DRUMMER", 0xd4b460, 0x3c2c24, 0xdea072, "HAT_QUENGA", "DRUM", "chiquinha"),
        new Actor(474, 212, 98, "SANFONEIRO", 0xe2d6ba, 0x5c3e28, 0xaa6a44, "HAT", "SANF", ""),
        new Actor(66, 298, 186, "GUITARIST", 0x962219, 0x2c345c, 0xc48054, "HAT", "GUITAR", ""),
        new Actor(578, 284, 170, "BASSIST", 0x22222a, 0x463e38, 0x965c3a, "HAT_COWBOY", "BASS", "cabelo"),
    };
    private static final String[] GHOST = {"MULA", "BOITATA", "LOBO", "CURUPIRA", "CAIPORA"};
    private static final int[][] GSIZE = {{4, 96, 72, 1}, {4, 104, 50, 1}, {2, 54, 78, -1}, {2, 40, 50, 0}, {2, 74, 62, 1}};

    Yard(Art a) { this.a = a; }

    void size(float vw, float scale) { if (vw != this.vw || scale != this.scale) back = null; this.vw = vw; this.scale = scale; }
    private float px(float x) { return vw / 2 + (x - 320) * vw / 640; }

    private void still() {                                  // o que não se mexe é pintado uma vez só
        back = Bitmap.createBitmap((int) Math.ceil(vw * scale), (int) (H * scale), Bitmap.Config.ARGB_8888);
        Canvas old = a.c, c = a.c = new Canvas(back);
        c.scale(scale, scale);
        for (int y = 0; y < 156; y += 2) {
            float k = y / 156f;
            a.rect(0, y, vw, 2.5f, 0xff000000 | (int) (5 + 37 * k * k) << 16 | (int) (6 + 38 * k * k) << 8 | (int) (26 + 60 * k));
        }
        a.glow(px(505), 40, 90, 0x96aae6, 0.35f);
        a.spr("MOON", px(505) - 28, 16, 56, 50);
        for (float x = 0; x < vw; x += 4) a.rect(x, (float) (122 + Math.sin(x / 47) * 7 + Math.sin(x / 19 + 2) * 3), 4.5f, 40, 0xff0c1024);
        a.spr("PALM", px(58) - 54, 22, 108, 138); a.spr("TREE", px(172) - 54, 62, 108, 94);
        a.flip("TREE", px(607) - 62, 52, 124, 106, 255);
        a.spr("HOUSE", px(492) - 62, 78, 124, 84);
        for (float x = 0; x < vw; x += 122) a.spr("FENCE", x, 128, 124, 34);
        a.spr("CACTUS", px(256) - 20, 92, 40, 66); a.flip("CACTUS", px(409) - 17, 100, 34, 58, 255);
        for (int y = 156; y < H; y += 2) a.rect(0, y, vw, 2.5f, 0xff000000 | 0x150b0a + ((23 * (H - y) / 204) << 16 | (15 * (H - y) / 204) << 8 | 10 * (H - y) / 204));
        for (int i = 0; i < 1000; i++) {                    // terra batida
            float y = 158 + (i * 7919 % 1000) / 1000f * (H - 158), x = i * 104729L % (int) vw;
            a.rect(x, y, 3 + (y - 150) / 24, 1 + (y - 150) / 90, i % 2 == 0 ? 0x48000000 : 0x3878502f);
        }
        for (float x : new float[] {52, 148, 500, 602}) a.spr("BUSH", px(x) - 56, 146, 112, 24);
        a.c = old;
    }

    private void box(float x, float y, float w, float h, int col, float d, int side, float u) {   // lado claro virado para o fogo
        a.rect(side < 0 ? x - d * u : x + w, y + u, d * u, h, Art.shade(col, 0.42f));
        for (int i = 0; i < 4; i++) a.rect(x + w * i / 4, y, w / 4 + 0.3f, h, Art.shade(col, 0.64f + 0.14f * (side < 0 ? i : 3 - i)));
    }

    private void arm(Actor p, float x0, float y0, float x1, float y1, float u) {
        float mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + 3 * u;
        a.line(x0, y0, mx, my, 7.5f * u, Art.shade(p.top, 0.75f));
        a.line(mx, my, x1, y1, 6 * u, Art.shade(p.skin, 0.95f));
    }

    private void actor(Actor p, int i) {
        Canvas c = a.c;
        float u = p.h / 100, x = px(p.x), b = (float) Math.sin((beat + i * 0.13) * Math.PI * 2), bob = Math.abs(b) * 2.2f * u, sway = b * 1.5f * u;
        int side = p.x < 320 ? -1 : 1;
        for (int k = 0; k < 3; k++) a.rect(x + side * 10 * u - (24 - k * 5) * u, p.y - (k + 1) * u, (48 - k * 10) * u, (2 + k * 2) * u, 0x30000000);
        c.save();
        c.translate(x + sway, p.y - bob / 2);
        float tap = Math.max(0, b) * 3 * u;
        if (p.skirt) a.quad(-10 * u, -48 * u, 10 * u, -48 * u, 17 * u, -3 * u, -17 * u, -3 * u, Art.shade(p.leg, 0.85f));
        else for (int s = -1; s < 2; s += 2) {
            box(s * 7 * u - 5 * u, -42 * u, 10 * u, 38 * u - (s > 0 ? tap : 0), p.leg, 2, side, u);
            box(s * 7 * u - 6 * u, -5 * u - (s > 0 ? tap : 0), 13 * u, 5 * u, 0x4a2f1c, 2, side, u);
        }
        float ty = -74 * u - bob, s = 25 * u, hx = -s / 2 + sway * 0.6f, hy = ty - s + 2 * u + (scared ? rnd.nextFloat() * 2 : 0), my = ty + 24 * u, st = b * 4 * u;
        if (p.hair) a.spr("HAIR", -17 * u, ty - 24 * u, 34 * u, 44 * u);
        box(-13 * u, ty, 26 * u, 34 * u, p.top, 4, side, u);
        box(-13 * u, ty + 30 * u, 26 * u, 4 * u, 0x2a1a12, 4, side, u);
        a.rect(side < 0 ? hx - 4 * u : hx + s, hy + u, 4 * u, s - 2 * u, Art.shade(p.skin, 0.4f));
        if (p.plaits) for (int q = -1; q < 2; q += 2) a.spr("CHIQUINHA", q * 17 * u - 5 * u, hy + 4 * u, 10 * u, 24 * u);
        a.spr(p.face, hx, hy, s, s);
        if (p.hat != null) a.spr(p.hat, hx - 8 * u, hy - 13 * u, s + 16 * u, 22 * u);
        float sy = ty + 5 * u;
        if ("GUITAR".equals(p.item) || "BASS".equals(p.item)) {
            c.save(); c.translate(0, my); c.scale(-side, 1); c.rotate(-24 + b * 1.7f);
            a.spr(p.item, -22 * u, -12 * u, 66 * u, 25 * u);
            c.restore();
            arm(p, side * 14 * u, sy, side * 3 * u, my + 2 * u + st, u); arm(p, -side * 14 * u, sy, -side * 30 * u, my - 13 * u, u);
        } else if ("DRUM".equals(p.item)) {
            a.spr("DRUM", -17 * u, my - 6 * u, 34 * u, 30 * u);
            arm(p, -14 * u, sy, -9 * u, my + st, u); arm(p, 14 * u, sy, 9 * u, my - st, u);
        } else if ("SANF".equals(p.item)) {
            float o = 9 + b * 6;
            a.spr("SANF_F", -o * u, my - 14 * u, o * 2 * u, 27 * u);
            a.spr("SANF_T", -(o + 12) * u, my - 16 * u, 13 * u, 31 * u); a.spr("SANF_B", o * u, my - 16 * u, 12 * u, 31 * u);
            arm(p, -14 * u, sy, -(o + 8) * u, my + 4 * u, u); arm(p, 14 * u, sy, (o + 8) * u, my + 4 * u, u);
        } else if ("TRIANG".equals(p.item)) {
            arm(p, -14 * u, sy, -12 * u, my - 6 * u, u); arm(p, 14 * u, sy, 3 * u, my + st, u);
            a.spr("TRIANG", -20 * u, my - 8 * u, 18 * u, 20 * u);
        } else {                                            // batendo palma
            float q = 3 + Math.abs(b) * 7;
            arm(p, -14 * u, sy, -q * u, my - 8 * u, u); arm(p, 14 * u, sy, q * u, my - 8 * u, u);
        }
        c.restore();
    }

    private void ghosts(long t) {
        if (ghostAt < 0) {
            if (t < nextGhost || (mult < 2 && !menu)) return;
            ghostAt = t; ghost = rnd.nextInt(GHOST.length); ghostDir = rnd.nextBoolean() ? 1 : -1;
        }
        int[] g = GSIZE[ghost];
        float d = (t - ghostAt) / 5200f, x = ghostDir > 0 ? -g[1] + d * (vw + g[1] * 2) : vw + g[1] - d * (vw + g[1] * 2);
        if (d > 1 || d < 0) { ghostAt = -1; nextGhost = t + (starOn ? 1500 : 7000 + rnd.nextInt(6000)); return; }
        String n = GHOST[ghost] + t / 130 % g[0];
        float y = (float) (154 - g[2] + Math.sin(t / 160.0) * 3);
        int al = (int) (235 * Math.min(1, Math.min(d * 6, (1 - d) * 6)));
        if (g[3] != 0 && ghostDir != g[3]) a.flip(n, x, y, g[1], g[2], al); else a.spr(n, x, y, g[1], g[2], al);
    }

    void draw(long t) {
        if (back == null) still();
        float dt = Math.min(60, Math.max(0, t - last)), cx = vw / 2;
        last = t;
        star += ((starOn ? 1 : 0) - star) * Math.min(1, dt / 160);
        fire += ((fail ? 26 : fires[starOn ? 4 : Math.min(4, mult)]) - fire) * Math.min(1, dt / 300);
        float flick = (float) (1 + Math.sin(t / 71.0) * 0.04 + Math.sin(t / 37.0) * 0.03);
        boolean blue = star > 0.5f;
        int col = blue ? 0x4696ff : 0xff7824;
        a.c.save(); a.c.scale(1 / scale, 1 / scale); a.c.drawBitmap(back, 0, 0, null); a.c.restore();
        for (int i = 0; i < 70; i++) a.rect(i * 197.3f % vw, i * 61.7f % 105, 1.4f, 1.4f, Art.alpha(0xe6ebff, (float) ((i % 5 / 5f + 0.3f) * (0.6 + 0.4 * Math.sin(t / 500.0 + i)))));
        if (!scared && t % 6100 < 5900) { if (t / 2600 % 3 != 0) a.spr("EYES", px(40), 146, 18, 5); if (t / 2600 % 3 != 1) a.spr("EYES", px(590), 144, 18, 5); }
        ghosts(t);
        a.glow(cx, FY + 22, fire * 3.4f * flick, fire * 1.45f * flick, col, 0.5f);
        a.glow(cx, FY - fire * 0.4f, fire * 1.9f * flick, col, 0.42f);
        float fh = fire * 1.25f * flick, fw = fire * 0.95f;
        a.spr((blue ? "BONFIRE_SP" : "BONFIRE") + t / 85 % 6, cx - fw / 2, FY + 6 - fh, fw, fh);
        if (!fail) for (int i = 0; i < BAND.length; i++) actor(BAND[i], i);
        a.glow(cx, FY + 40, vw * 0.6f, 260, blue ? 0x1c4a96 : 0x8c3c12, 0.42f * flick);      // tudo banhado pela luz do fogo
        for (int i = 0; i < sparks.length; i++) {
            float[] p = sparks[i];
            if (p == null || p[4] > 1900) {
                if (rnd.nextFloat() < dt / 1500) sparks[i] = new float[] {cx + (rnd.nextFloat() - 0.5f) * 30, FY - 24, (rnd.nextFloat() - 0.5f) * 0.05f, 0.035f + rnd.nextFloat() * 0.05f, 0};
                continue;
            }
            p[0] += p[2] * dt; p[1] -= p[3] * dt; p[4] += dt;
            a.rect(p[0], p[1], 2, 2, Art.alpha(blue ? 0x82c8ff : 0xffb450, 1 - p[4] / 1900));
        }
    }
}
