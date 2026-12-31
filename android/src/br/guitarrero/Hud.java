package br.guitarrero;

import android.graphics.Bitmap;

/** A HUD: boca de teatro com cortina, botija de moedas, balança com o galo e Seu Zé no trapézio. Mesmos desenhos e medidas de web/js/hud.js; o que cada peça faz se decide em Props. */
final class Hud {
    static final float BAR_W = 521;
    private static final float BAR_H = 28, TAU = (float) (Math.PI * 2);
    private static final java.util.Locale BR = java.util.Locale.GERMANY;
    final Art a;
    private final Ember ember;
    boolean still;                                          // fogo parado (Board)
    Props props = new Props();
    float vw = 640, H = Art.H;                              // tela: em pé, mais alta que larga
    private Bitmap cloth;

    Hud(Art a) { this.a = a; ember = new Ember(a); }
    void reset() { props = new Props(); past = null; }

    static float clamp(double v, double lo, double hi) { return (float) Math.min(hi, Math.max(lo, v)); }
    static float soft(double k) { float q = clamp(k, 0, 1); return q * q * (3 - 2 * q); }
    void rope(float x0, float y0, float x1, float y1, float w) { a.line(x0, y0, x1, y1, w + 1.2f, 0xff26140c); a.line(x0, y0, x1, y1, w, 0xffba8648); }
    private float[] mark(String n) { return a.marks.get(n); }

    /* ---------------------------------------------- moldura */

    /** O pano é pintado uma vez só, com cinco repetições das pregas, e depois só se estica. */
    private Bitmap cloth() {
        int w = 320, h = 664;
        int[] px = new int[w * h], s = new int[2], t = new int[2], red = a.pixels("CURTAIN", s), gold = a.pixels("HEM", t);
        for (int y = 0; y < h; y++) {
            double k = y / (double) h, edge = w * (0.86 + 0.14 * Math.cos(k * 3.3)), dark = k < 0.14 ? 0.72 - k / 0.14 * 0.6 : k < 0.7 ? 0.12 - (k - 0.14) / 0.56 * 0.12 : (k - 0.7) / 0.3 * 0.08;
            boolean hem = y >= h - 30;
            for (int x = 0; x < w; x++) {
                double cover = Math.min(1, Math.max(0, edge - x));
                if (cover <= 0) break;
                int c = hem ? gold[(y - h + 30) * t[1] / 30 * t[0] + x % 64 * t[0] / 64] : red[s[1] / 2 * s[0] + x % 64 * s[0] / 64], q = 1 - dark > 0 ? (int) (256 * (1 - dark)) : 0;
                px[y * w + x] = (int) (255 * cover) << 24 | (c >> 16 & 255) * q >> 8 << 16 | (c >> 8 & 255) * q >> 8 << 8 | (c & 255) * q >> 8;
            }
        }
        return Bitmap.createBitmap(px, w, h, Bitmap.Config.ARGB_8888);
    }
    private void curtain(boolean right, float w) {
        if (cloth == null) cloth = cloth();
        a.c.save(); a.c.translate(right ? vw : 0, 28); if (right) a.c.scale(-1, 1);
        a.image(cloth, 0, 0, w, H - 28, (int) (255 * a.fade));
        a.c.restore();
    }
    boolean wide;                                           // tocando nos pinos, deitado: a esteira vai de beira a beira e passa na frente das cortinas
    private final android.graphics.Path front = new android.graphics.Path();
    /** k: quanto a esteira larga já está na frente delas; 1 com as cortinas abertas. */
    private void curtains(float w, float k) {
        a.c.save();
        if (wide && k > 0) {                                // a linha é a do trilho, de cada beira até o fundo
            float y = (1 - k) * 280;
            front.reset(); front.moveTo(0, 0); front.lineTo(vw, 0); front.lineTo(vw, 288 + y); front.lineTo(vw / 2, 85 + y); front.lineTo(0, 288 + y); front.close();
            a.c.clipPath(front);
        }
        for (int s = 0; s < 2; s++) curtain(s == 1, w);
        a.c.restore();
    }
    /** Sem faixa vazia ao lado, a cortina encolhe até a franja. */
    private float openWidth() { return clamp((vw - 640) / 2, 14, 66); }
    /** Cortina correndo: 0 fechada, 1 aberta. */
    void shut(float open) {
        float w = openWidth(), all = vw / 2 * 1.17f;
        curtains(all + (w - all) * open, clamp(open * 5 - 4, 0, 1));
    }
    private void lintel() { for (float x = vw / 2 - 320 - (float) Math.ceil((vw - 640) / 192 + 0.5) * 96; x < vw; x += 96) if (x > -97) a.bit("LINTEL", x, 0, 96.3f, 31); }
    private void frame() {                                  // as pontas da moldura ficam; o meio estica
        float x = vw / 2 - BAR_W / 2;
        a.bit("FRAME", x, 0, 12, BAR_H, 0, 12);
        a.bit("FRAME", x + 12, 0, BAR_W - 24, BAR_H, 12, 52);
        a.bit("FRAME", x + BAR_W - 12, 0, 12, BAR_H, 64, 12);
    }
    /** A verga, com a barra ainda vazia. */
    void mouth(boolean bar) { lintel(); if (bar) { squeeze(); frame(); a.c.restore(); } }
    /** Em pé a barra não cabe inteira: encolhe. */
    private void squeeze() { float k = Math.min(1, (vw - 12) / BAR_W); a.c.save(); a.c.translate(vw / 2, 3 * (1 - k)); a.c.scale(k, k); a.c.translate(-vw / 2, 0); }

    private static final float COL = 3, MID = 12.4f, HALF = 8.8f;      // barra: largura da coluna, linha do meio e até onde ela cresce
    private static final int LOST = 0xff75655d, K = 2;
    private Past past;
    private Bitmap trail;
    /** A música inteira: cada coluna nasce na linha do meio quando a nota passa e cresce igual para cima e para baixo; o que falta fica vazio (Past). */
    private void bar(Rules p, double now, int len) {
        float x0 = vw / 2 - BAR_W / 2 + 7, w = Past.COLS * COL, u = w * clamp(now / len, 0, 1);
        frame();
        if (past == null || past.p != p) { past = new Past(p, len); trail = Bitmap.createBitmap((int) (w * K), (int) (HALF * 2 * K) + 1, Bitmap.Config.ARGB_8888); }
        past.step();
        if (!past.dirty.isEmpty()) {                        // cada coluna é pintada uma vez, e de novo só enquanto a nota soa
            android.graphics.Canvas screen = a.c;
            a.c = new android.graphics.Canvas(trail); a.c.scale(K, K);
            for (int i : past.dirty) {
                past.sum(i);
                float h = Math.max(1.6f, (float) past.tall * HALF);
                for (int j = past.parts - 1; j >= 0; j--) {
                    float e = h * (float) past.till[j];
                    a.rect(i * COL, HALF - e, COL - 0.5f, e * 2, past.lane[j] < 0 ? LOST : 0xff000000 | Board.COLOR[Board.PICK[Board.idx(p.lanes)][past.lane[j]]]);
                }
            }
            a.c = screen;
        }
        a.rect(x0, MID - 0.25f, w, 0.5f, 0x47be7846);
        a.image(trail, x0, MID - HALF, w, trail.getHeight() / (float) K, 255);
        a.rect(x0, 23.7f, u, 1.8f, 0xffeeb04e);
        a.rect(x0 + u - 0.6f, 3, 1.2f, 19, 0xffffe8aa);
        a.rect(x0 + u - 1, 22.9f, 2, 3.4f, 0xfffff4ce);
    }
    /** Sem a barra, só o pavio: o andamento da música. */
    private void fuse(double now, int len) {
        float w = BAR_W * clamp(now / len, 0, 1), x = vw / 2 - BAR_W / 2;
        a.rect(x, 13, w, 3, 0xff3c2014); a.rect(x + w, 13, BAR_W - w, 3, 0xffd8b070);
        a.glow(x + w, 14.5f, 12, 0xff9632, 0.9f);
    }

    private static final float[][] FIVE = {{-2, -46, 8.8f, 0.7f}, {-1, -25.5f, 8.8f, 0.85f}, {0, 0, 12.6f, 1}, {1, 25.5f, 8.8f, 1}, {2, 46, 8.8f, 0.9f}};
    /** Cinco medalhões: dois acordes que passaram, sem cor; o de agora, maior; os dois próximos. few: sem os que passaram. */
    void medals(Chords l, double now, float x, float y, boolean few) {
        int i = l.at(now);
        for (float[] f : FIVE) {
            int d = (int) f[0], k = i + d;
            if (k < 0 || k >= l.ms.length || i < 0 && d < 1 || few && d < 0) continue;
            float r = f[2], z = r * 28 / 13, cx = x + f[1];
            int rgb = 0xff000000 | Chords.color(l.name[k]);
            a.fade = f[3];
            a.bit(d == 0 ? "DISC_ON" : "DISC", cx - z / 2, y - z / 2, z, z);
            a.fade = 1;
            if (d >= 0) a.ring(cx, y, r * 0.88f, d == 0 ? 1.5f : 1, Art.alpha(rgb, f[3]));
            a.painted(l.name[k], cx, y + 0.4f, r * 1.12f, r * 1.5f, d < 0 ? Art.alpha(0xb5aaa2, f[3]) : d == 0 ? 0xfffff0d0 : Art.alpha(rgb, f[3]), 0, false);
        }
    }

    /* ---------------------------------------------- peças: x, y é onde cai o canto do conjunto; s, pontos da tela por ponto da folha */

    private void smoke(float x, float y, float s, double now, float al) {
        for (int i = 0; i < 4; i++) { float k = (float) ((now / 2600 + i / 4.0) % 1); if (k >= 0) a.glow(x + (float) Math.sin(k * 5 + i * 2) * 8 * s, y - k * 110 * s, (14 + 34 * k) * s, 0x968e8c, al * (float) Math.sin(Math.PI * k)); }
    }
    private static final float[][] PILE = {{0, -1}, {0, 0}, {0, 1}, {1, -0.5f}, {1, 0.5f}, {2, 0}};
    private void scale(Rules p, float x, float y, float s, double now) {
        float[] pivot = mark("S.pivot"), dial = mark("S.needle"), fire = mark("S.fire"), log = mark("S.log");
        float r = (float) props.needle, t = (r - 0.5f) * 0.62f, down = t * 45.6f, sx = mark("S.log_x")[0] - log[0], sy = mark("S.log_z")[1] - log[1], px = x + fire[0] * s, py = y + (fire[1] + down) * s;
        a.piece("S_PLATE0", x, y + down * s, s); a.piece("S_PLATE1", x, y - down * s, s);
        int kind = props.fire;
        if (kind == Props.FIRE && !props.out) a.glow(px, py, 105 * s, p.spOn ? 0x2878ff : 0xff781e, 0.42f);
        for (int i = 0; i < Math.min(6, props.logs); i++) a.piece("S_LOG" + (props.out ? Props.COAL : kind), x + PILE[i][1] * sx * s, y + (down + PILE[i][0] * sy) * s, s);
        if (props.out || kind == Props.COAL) smoke(px, py, s, now, 0.30f);
        if (kind == Props.EMBER && !props.out) { smoke(px, py, s, now, 0.10f); a.glow(px, py + 14 * s, 66 * s, 0xff4610, 0.26f + 0.08f * (float) Math.sin(now / 420)); }
        if (kind == Props.FIRE && !props.out) {
            long f = (long) Math.abs(now / 90);
            String id = p.spOn ? "BONFIRE_SP" : "BONFIRE";
            a.light(id + f % 6, px - 68 * s, py - 132 * s, 136 * s, 170 * s);
            a.light(id + (f + 3) % 6, px - 62 * s, py - 72 * s, 104 * s, 116 * s, 0.7f);
        }
        a.piece("S_BASE", x, y, s);
        a.c.save();
        a.c.translate(x + pivot[0] * s, y + pivot[1] * s); a.c.rotate(-t * 0.45f * 360 / TAU);
        a.piece("S_BEAM", -pivot[0] * s, -pivot[1] * s, s);
        if (props.out) a.c.rotate(71.6f);                   // perdeu: o galo tomba
        else if (props.cock == Props.SING) a.c.translate(0, -(float) Math.abs(Math.sin(now / 130)) * 3 * s);
        a.piece("S_COCK" + (props.out ? 3 : props.cock), -pivot[0] * s, -pivot[1] * s, s);
        a.c.restore();
        a.c.save();
        a.c.translate(x + dial[0] * s, y + dial[1] * s); a.c.rotate(clamp((r - 0.5) * Math.PI, -1.32, 1.32) * 360 / TAU + 1.15f * (float) Math.sin(now / 60));
        a.piece("S_NEEDLE", -dial[0] * s, -dial[1] * s, s);
        a.c.restore();
        if (p.rock < 333 && !props.out && (now % 700 + 700) % 700 < 350) a.glow(x + dial[0] * s, y + (dial[1] - 40) * s, 110 * s, 0xff280a, 0.42f);
    }

    private static final float[] SIDE = {-22, 20, -4}, HX = {0, 26, -24, 6}, HY = {0, 22, 30, 52};
    /** from: de que altura as moedas caem. */
    private void jar(float x, float y, float s, double now, float from) {
        float[] m = mark("J.mouth");
        float mx = x + m[0] * s, my = y + m[1] * s;
        a.piece("J_POT", x, y, s);
        if (props.gold == 5) a.glow(mx, my - 20 * s, 130 * s, 0xffaa32, 0.22f + 0.06f * (float) Math.sin(now / 500));
        for (Props.Coin o : props.coins) {
            float z = (o.size == 0 ? 40 : o.size == 1 ? 60 : 48) * s, cx = mx + SIDE[o.side] * s, cy = from + (my - from) * Props.drop(o, now);
            for (int i = 0; i < (o.size == 2 ? 4 : 1); i++) a.piece("J_COIN" + Math.floorMod((int) (now / 60 + i + o.side), 3), cx + HX[i] * s - z / 2, cy - HY[i] * s - z / 2, z / 120);
        }
        if (props.gold > 0) a.piece("J_GOLD" + props.gold, x, y, s);
    }

    private void line(float[] q, float dx, float top) { a.line(q[0], q[1], q[0] + dx, top, 2.6f, 0x9edec496); }
    private void turned(String piece, float[] at, double rad) {
        a.c.save(); a.c.translate(at[0], at[1]); a.c.rotate((float) (rad * 360 / TAU)); a.piece(piece, -at[0], -at[1], 1); a.c.restore();
    }
    /** Um pêndulo só, preso na verga: tábua, Seu Zé, alambique e garrafa. As pernas repetem com atraso. */
    private void ze(Rules p, float x, float y, float s, double now) {
        float[] top = mark("Z.top"), r0 = mark("Z.rope0"), r1 = mark("Z.rope1"), fire = mark("Z.fire"), knee = mark("Z.knee"), bottom = mark("Z.bottom"), full = mark("Z.full"), spout = mark("Z.spout");
        double swing = props.swing * Math.PI / 180, ang = swing * Math.sin(props.phase);
        int arm = props.arm;
        float live = props.glow(p), lv = clamp(props.level, 0, 1);
        a.c.save();
        a.c.translate(x + top[0] * s, y + top[1] * s); a.c.scale(s, s); a.c.rotate((float) (-ang * 360 / TAU)); a.c.translate(-top[0], -top[1]);
        rope(r0[0], r0[1], r0[0], top[1], 5); rope(r1[0], r1[1], r1[0], top[1], 5);
        line(mark("Z.crown"), -6, top[1]);
        a.piece("Z_STILL", 0, 0, 1);
        a.light("BONFIRE" + Math.floorMod((int) (now / 110), 6), fire[0] - 19, fire[1] - 38, 38, 46);
        a.piece("Z_BODY", 0, 0, 1);
        for (int i = 0; i < 2; i++) {                       // uma de cada lado do tronco; o joelho fica na beirada da tábua, a canela é que balança
            a.c.save(); a.c.translate(mark("Z.leg" + i)[0] - knee[0], 0);
            turned("Z_LEG", knee, ang - swing * 2.1 * Math.sin(props.phase - (i == 0 ? 0.7 : 1)));
            a.c.restore();
        }
        turned("Z_HEAD" + props.face, mark("Z.neck"), Math.sin(props.phase - 1.2) * swing * 0.7 + (props.face == Props.ANGRY ? Math.sin(now / 45) * 0.018 : props.face == Props.LAUGH ? Math.sin(now / 150) * 0.05 : 0));      // com raiva, treme
        a.c.save();
        if (arm == Props.OFFER) a.c.translate(4, -17);
        if (Cue.ready(p) && props.swing > 0.1) a.c.translate((float) Cue.quiver(now) * 6, 0);      // já dá para quebrar: treme e descansa; com menos movimento, não
        if (live > 0) a.glow(bottom[0], bottom[1] - 70, 130, 0xff9628, 0.34f * live * (0.92f + 0.08f * (float) Math.sin(now / 320)));
        float level = bottom[1] + (full[1] - bottom[1]) * lv, z = 0.07f + 1.52f * lv;
        if (lv > 0.012f) {
            a.piece("Z_LIQUID", 0, 0, 1, level, 1);
            if (live > 0) a.piece("Z_SHINE", 0, 0, 1, level, live);
            float r = (z < 1.08f ? 0.385f : z < 1.32f ? 0.385f - (z - 1.08f) * 0.21f : z < 1.56f ? 0.335f - (z - 1.32f) * 0.75f : 0.15f) * 70;
            a.oval(bottom[0], level, r, r * 0.13f, 0xd9ff0000 | (int) (190 + 40 * live) << 8 | (int) (90 + 60 * live));
            if (arm == Props.PULL) { a.rect(spout[0] - 4.5f, spout[1], 9, level - spout[1], 0xdbffb03c); a.rect(spout[0] - 2.5f, spout[1], 2, level - spout[1], 0xb3fff0be); }
        }
        a.piece("Z_GLASS", 0, 0, 1);
        if (live > 0) {                                     // a luz nasce na cachaça e atravessa o vidro; o azul fica no contorno
            if (lv > 0.012f) a.piece("Z_SHINE", 0, 0, 1, level, 0.55f * live);
            a.piece("Z_LIT", 0, 0, 1, 0, live);
            a.glow(bottom[0], bottom[1] - 20 - 60 * lv, 62, 0xff780a, 0.38f * live);
        }
        if (p.sp >= Rules.SP_MIN || p.spOn) {               // uma chama azul só, baixinha, na base
            float h = 40 + 14 * live;
            a.spr("FLAME_SP" + ((int) (now / 90) & 7), bottom[0] - 42, bottom[1] + 12 - h, 34, h, (int) (255 * (0.65f + 0.3f * live)));
        }
        a.c.restore();
        if (arm != Props.PULL && arm != Props.OFFER && !p.spOn) {
            float k = (float) (now / 1900 % 1);
            if (k >= 0 && k < 0.5f) a.oval(spout[0], spout[1] + 6 + (bottom[1] - 14 - spout[1]) * 4 * k * k, 3, 5, 0xffffb63c);
        }
        turned("Z_LEVER", mark("Z.lever"), arm == Props.PULL ? -2.35 : 0);
        a.piece("Z_ARM" + arm, 0, 0, 1);
        line(mark("Z.hand" + arm), 110, top[1]);            // por fora da aba do chapéu: não raspa no rosto
        a.c.restore();
    }

    private static final int[] MULT = {0xffffecc4, 0xffffe45a, 0xffa8f090, 0xffffb05c};
    /** Medalhão do multiplicador: os dez cravos acendem até dobrar. */
    private void wheel(Rules p, float x, float y, float w, double now) {
        float u = w / 60, cx = x + w / 2, cy = y + w / 2, cheer = (float) (1 - (now - p.doubled) / 700);
        ember.burst(cx, cy, w * 0.95f, 1 - cheer, p.spOn);
        a.bit("WHEEL", x, y, w, w);
        for (int i = 0; i < p.leds(); i++) {
            double q = -Math.PI / 2 + i * Math.PI / 5;
            float sx = cx + (float) Math.cos(q) * 22.2f * u, sy = cy + (float) Math.sin(q) * 22.2f * u;
            a.glow(sx, sy, 8 * u, 0xff9628, 0.7f); a.bit("STUD", sx - 4 * u, sy - 4 * u, 8 * u, 8 * u);
        }
        a.painted(p.mult() + "x", cx, cy + 0.6f, 21 * u, 29 * u, MULT[Math.min(3, p.level)], 0, true);
    }

    static String power(String k) { return k.equals("breu") ? "POW_BREU" : k.equals("corda") ? "POW_CORDA" : "LOBO0"; }
    /** No duelo, os feitiços guardados ficam pendurados no lugar do trapézio. */
    private void slots(Rules p, float x, float y, long t) {
        for (int i = 0; i < p.powers.size(); i++) {
            float s = i > 0 ? 34 : 50, u = x - (i > 0 ? 14 + i * 38 : 0) - s;
            rope(u + s * 0.2f, 28, u + s * 0.2f, y + 3, 1.6f); rope(u + s * 0.8f, 28, u + s * 0.8f, y + 3, 1.6f);
            a.bit("SLOT", u, y, s, s); a.spr(power(p.powers.get(i)), u + s * 0.13f, y + s * 0.13f, s * 0.74f, s * 0.74f);
        }
        if (!p.powers.isEmpty() && t % 900 < 600) a.bit("DALE", x - 52, y + 53, 54, 20);
    }

    /** Placar da outra pessoa da sala. Falando com filtro, valem o rosto e o nome dele. */
    private void mate(Rules p, Board.Mate m, float x, float y, float w, long t) {
        float u = w / 112;
        boolean dressed = m.talking && !m.voice.isEmpty();
        a.bit("MATE", x, y, w, 52 * u);
        a.face(dressed ? m.mask : m.pic, x + 8 * u, y + 8 * u, 30 * u, dressed ? java.util.Collections.<String>emptyList() : m.wear);
        a.painted(dressed ? m.voice : m.name, x + 42 * u, y + 13 * u, 12 * u, (m.talking ? 46 : 62) * u, dressed ? 0xff9fe06a : m.online ? 0xffffe6b0 : 0xffa89a8a, -1, false);
        if (m.talking) for (int i = 0; i < 3; i++) { float h = (5 + 4 * (float) Math.abs(Math.sin(t / 90.0 + i * 1.7))) * u; a.rect(x + (91 + i * 5) * u, y + 13 * u - h / 2, 3 * u, h, 0xff9fe06a); }
        a.painted(m.online ? m.mult + "x" : "caiu", x + 42 * u, y + 29 * u, 13 * u, 22 * u, 0xffffd8a0, -1, false);
        a.painted(String.format(BR, "%,d", m.score), x + 104 * u, y + 29 * u, 13 * u, 38 * u, 0xffffe6b0, 1, false);
        if (p.team) a.painted(String.format(BR, "Dupla %,d", p.score + m.score), x + 56 * u, y + 43 * u, 10.5f * u, 96 * u, 0xffffd36a, 0, false);
        else { a.rect(x + 8 * u, y + 42 * u, 96 * u, 4 * u, 0x80000000); a.rect(x + 8 * u, y + 42 * u, 96 * u * m.rock / 1000f, 4 * u, m.rock < 333 ? 0xffe0402a : 0xffe8b83a); }
    }

    /** Placar da turma, igual a drawCrowd em hud.js: no duelo, todos em ordem; com a turma junta, a soma e os outros. */
    static final float ROW_H = 14.5f;
    static java.util.List<Board.Mate> rows(Rules p, Board.Mate m) {
        java.util.List<Board.Mate> l = new java.util.ArrayList<>(java.util.Arrays.asList(m.crowd));
        Board.Mate me = m.crowd[m.you];
        me.score = p.score;
        if (!p.team) { java.util.Collections.sort(l, (a, b) -> out(a) != out(b) ? out(a) - out(b) : Long.compare(b.score, a.score)); return l; }
        Board.Mate all = new Board.Mate();
        all.name = "Turma";
        for (Board.Mate q : m.crowd) all.score += q.score;
        l.remove(me); l.add(0, all);
        return l;
    }
    private static int out(Board.Mate q) { return q.how == 4 ? 2 : q.how == 2 ? 1 : 0; }
    private void crowd(Rules p, Board.Mate m, float x, float y, float w) {
        java.util.List<Board.Mate> l = rows(p, m);
        if (wide && l.size() > 4) { crowd(p, m, l.subList(0, 4), 0, x, y, w); crowd(p, m, l.subList(4, l.size()), 4, vw - x - w, y, w); }      // metade de cada lado, fora da esteira larga
        else crowd(p, m, l, 0, x, y, w);
    }
    private void crowd(Rules p, Board.Mate m, java.util.List<Board.Mate> l, int from, float x, float y, float w) {
        a.rect(x, y, w, l.size() * ROW_H + 3, 0xb81c0e08);
        for (int i = 0; i < l.size(); i++) {
            Board.Mate q = l.get(i);
            float at = y + 1.5f + (i + 0.5f) * ROW_H;
            boolean total = p.team && from + i == 0, gone = out(q) > 0 || q.how == 1;
            if (q == m.crowd[m.you]) a.rect(x, at - ROW_H / 2, w, ROW_H, 0x47e8b83a);
            if (!p.team) a.painted("" + (from + i + 1), x + 7, at, 9, 10, 0xffffd8a0, 0, false);
            if (!total) a.face(q.talking && !q.mask.isEmpty() ? q.mask : q.pic, x + 13, at - 6.5f, 13);
            a.painted(q.name, x + (total ? 5 : 29), at, 9.5f, total ? 32 : 34, total ? 0xffffd36a : q.talking ? 0xff9fe06a : gone ? 0xffa89a8a : 0xffffe6b0, -1, false);
            a.painted(q.how == 1 ? "caiu" : q.how == 2 ? "apagou" : q.how == 4 ? "saiu" : String.format(BR, "%,d", q.score), x + w - 4, at, 9.5f, total ? 56 : 31, total ? 0xffffd36a : gone ? 0xffe0705a : 0xffffecc4, 1, false);
        }
    }

    /* ---------------------------------------------- tudo junto */

    static final float PAUSE_X = 24, PAUSE_Y = 49;          // centro do botão de pausa, a contar da direita
    static final float DALE_X = 36, DALE_Y = 392;           // em pé, a plaquinha da garrafa desce para perto do polegar: a contar da direita e de baixo
    /** O alto da placa da outra pessoa: em pé, embaixo da letra e dos recados. */
    static float mateY(boolean tall, boolean pins, boolean thumbs) { return tall ? 275 : pins ? 178 : thumbs ? 34 : 122; }
    /** thumbs: os botões, ou a esteira larga dos pinos (pins), tomam os cantos de baixo, e as peças sobem, menores. fall: 0 fora da tela, 1 no lugar. open: cortina. */
    void draw(Rules p, double now, int len, Board.Mate mate, boolean bar, boolean thumbs, boolean pins, float fall, float open, long t) {
        float up = -(1 - soft(fall)) * 260, low = thumbs ? up : (1 - soft(fall)) * 130, w = openWidth();
        float pull = p.rock < 333 || props.drape > 0.02 ? w + (Math.min(w + 46, vw * 0.16f) - w) * soft(props.drape) : w;
        if (open >= 1) curtains(pull, 1);
        if (fall > 0 && !p.free) {                          // na Cantoria não há placar
            float wheel = thumbs ? 50 : 58, wx = 5, row = thumbs ? 80 : 90, rw = wheel - 1;
            rope(wx + wheel * 0.27f, 20, wx + wheel * 0.27f, row + 10 + up, 1.6f); rope(wx + wheel * 0.73f, 20, wx + wheel * 0.73f, row + 10 + up, 1.6f);
            wheel(p, wx, (thumbs ? 32 : 33) + up, wheel, now);
            a.bit("ROW", wx + 0.5f, row + up, rw, rw * 28 / 58);
            a.painted("" + p.combo, wx + 0.5f + rw / 2, row + up + rw * 0.175f, rw * 0.27f, rw * 0.9f, p.combo >= 50 ? 0xffffd24a : 0xffffecc4, 0, false);
            if (thumbs) { jar(-3, 97 + low, 0.165f, now, 104); score(p, 3, 155 + low, 62); scale(p, vw - 84, 103 + low, 0.158f, now); }
            else { jar(-16, 248 + low, 0.271f, now, 118); score(p, 6, 336 + low, 76); scale(p, vw - 129, 249 + low, 0.257f, now); }
            boolean use = p.sp >= Rules.SP_MIN && !p.spOn && t % 900 < 600, near = H > vw;
            if (near && ready(p)) { ember.plate(vw - DALE_X - 31, H - DALE_Y - 11.5f, 62, now, still); a.bit("DALE", vw - DALE_X - 31, H - DALE_Y - 11.5f, 62, 23); use = false; }
            if (p.duel) slots(p, vw - 8, (thumbs ? 74 : 92) + up, t);
            else if (thumbs) { ze(p, vw - 114, 17.5f + up, 0.19f, now); if (use) use(vw - 146, 128 + up, now); }
            else { ze(p, vw - 140, 17.5f + up, 0.2585f, now); if (use) use(vw - 107, 176 + up, now); }
            if (mate != null && mate.crowd != null) crowd(p, mate, thumbs && !pins ? 60 : 5, mateY(H > vw, pins, thumbs) + up, 100);
            else if (mate != null) {
                boolean down = pins && !wide;               // a esteira larga deixa livre só o alto, como os botões
                float mx = thumbs && !down ? 60 : 5, my = mateY(H > vw, down, thumbs);
                Rival r = mate.rival;
                if (r != null) {
                    mx = r.plateX(mx, vw); my = r.plateY(my);
                    if (r.on() && r.spot != null) for (int k = 16; k < 100; k += 68) rope(mx + k, 28, mx + k, my + 4 + up, 1.6f);      // ao lado, a placa pende da verga
                    if (H <= vw || H > Rival.UPRIGHT) r.draw(a, mx, my + up, (1 - soft(fall)) * 130, down ? 64 : thumbs ? 84 : 64, thumbs && !down && vw < 700 ? 82 : 100, t);      // em pé numa tela curta, a esteira tomaria o lugar
                }
                mate(p, mate, mx, my + up, 100, t);
            }
        }
        if (open < 1) shut(open);
        lintel();
        squeeze();
        if (bar) bar(p, now, len); else fuse(now, len);
        a.c.restore();
        if (fall >= 1 && open >= 1) a.bit("PAUSE", vw - PAUSE_X - 19, PAUSE_Y - 19, 38, 38);
    }
    /** Onde fica o placar dos outros; as frases do chat vão embaixo dele. Em pé, embaixo da letra e dos recados. */
    /** Há garrafa ou feitiço para soltar. */
    boolean ready(Rules p) { return p.duel ? !p.powers.isEmpty() : p.sp >= Rules.SP_MIN && !p.spOn; }
    private void use(float x, float y, double now) { ember.plate(x, y, 54, now, still); a.bit("DALE", x, y, 54, 20); }
    private void score(Rules p, float x, float y, float w) {
        a.bit("SCORE", x, y, w, w * 22 / 76);
        a.painted(String.format(BR, "%,d", p.score), x + w / 2, y + w * 0.148f, w * 0.225f, w * 0.84f, 0xffffecc4, 0, false);
    }
}
