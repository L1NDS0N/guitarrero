package br.guitarrero;

import java.awt.image.BufferedImage;
import java.io.File;
import java.nio.ByteBuffer;
import java.util.HashMap;
import java.util.Map;
import javax.imageio.ImageIO;

/** A Feira (issue 31): a escolha em Opções, a cena com ela e de volta ao quintal, o peso de cada uma e as fotos, pintadas como a placa de vídeo pinta. */
final class FairCheck {
    private static final BufferedImage[] sheets = new BufferedImage[Yard.PLACES.length];
    static int place;                                        // de quem é a folha, como a cena pediu
    private static float[][] flat(BufferedImage i) {         // a folha com a cor já vezes a transparência, como sobe para a placa
        int w = i.getWidth(), h = i.getHeight();
        int[] px = i.getRGB(0, 0, w, h, null, 0, w);
        float[] f = new float[px.length * 4];
        for (int k = 0; k < px.length; k++) { float a = (px[k] >>> 24) / 255f; f[k * 4] = (px[k] >> 16 & 255) * a; f[k * 4 + 1] = (px[k] >> 8 & 255) * a; f[k * 4 + 2] = (px[k] & 255) * a; f[k * 4 + 3] = a; }
        return new float[][] {f, {w, h}};
    }
    private static final Map<BufferedImage, float[][]> flats = new java.util.IdentityHashMap<>();

    /** As contas de GlStage.yard, ponto por ponto. */
    static synchronized BufferedImage paint(int figures, int width, BufferedImage atlas, int w, int h) {
        BufferedImage sheet;
        try { if (sheets[place] == null) sheets[place] = ImageIO.read(new File(Check.assets, "../teste/" + (place == 2 ? "encruzilhada" : "feira") + ".png")); sheet = sheets[place]; } catch (java.io.IOException e) { throw new RuntimeException(e); }
        float[] out = new float[w * h * 3], v = new float[32];
        ByteBuffer m = Cena.M;
        int at = Cena.vtx_at(), there = Cena.fair();
        float sx = (float) w / width, sy = h / 240f;
        int[][] tri = {{0, 8, 16}, {8, 24, 16}};
        for (int q = 0; q < figures; q++) {
            float[][] t = flats.computeIfAbsent(q < there ? sheet : atlas, FairCheck::flat);
            float[] px = t[0];
            int tw = (int) t[1][0], th = (int) t[1][1];
            for (int i = 0; i < 32; i++) v[i] = m.getFloat(at + q * 128 + i * 4);
            for (int[] s : tri) {
                float x0 = v[s[0]] * sx, y0 = v[s[0] + 1] * sy, x1 = v[s[1]] * sx, y1 = v[s[1] + 1] * sy, x2 = v[s[2]] * sx, y2 = v[s[2] + 1] * sy, d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
                if (d == 0) continue;
                int ly = Math.max(0, (int) Math.min(y0, Math.min(y1, y2))), hy = Math.min(h - 1, (int) Math.max(y0, Math.max(y1, y2))), lx = Math.max(0, (int) Math.min(x0, Math.min(x1, x2))), hx = Math.min(w - 1, (int) Math.max(x0, Math.max(x1, x2)));
                for (int y = ly; y <= hy; y++) for (int x = lx; x <= hx; x++) {
                    float c1 = ((x + .5f - x0) * (y2 - y0) - (x2 - x0) * (y + .5f - y0)) / d, c2 = ((x1 - x0) * (y + .5f - y0) - (x + .5f - x0) * (y1 - y0)) / d, c0 = 1 - c1 - c2;
                    if (c0 < 0 || c1 < 0 || c2 < 0 || c1 == 0 && s[0] == 8) continue;
                    float u = (c0 * v[s[0] + 2] + c1 * v[s[1] + 2] + c2 * v[s[2] + 2]) * tw - .5f, z = (c0 * v[s[0] + 3] + c1 * v[s[1] + 3] + c2 * v[s[2] + 3]) * th - .5f;
                    int iu = Math.max(0, Math.min(tw - 2, (int) Math.floor(u))), iz = Math.max(0, Math.min(th - 2, (int) Math.floor(z))), k = (iz * tw + iu) * 4;
                    float fu = Math.max(0, Math.min(1, u - iu)), fz = Math.max(0, Math.min(1, z - iz)), a = 0;
                    int o = (y * w + x) * 3;
                    for (int j = 3; j >= 0; j--) {
                        float tx = (px[k + j] * (1 - fu) + px[k + 4 + j] * fu) * (1 - fz) + (px[k + tw * 4 + j] * (1 - fu) + px[k + tw * 4 + 4 + j] * fu) * fz, tone = c0 * v[s[0] + 4 + j] + c1 * v[s[1] + 4 + j] + c2 * v[s[2] + 4 + j];
                        if (j == 3) a = tx * tone; else out[o + j] = Math.min(255, tx * tone + out[o + j] * (1 - a));
                    }
                }
            }
        }
        BufferedImage b = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
        for (int i = 0; i < w * h; i++) b.setRGB(i % w, i / w, 0xff000000 | (int) out[i * 3] << 16 | (int) out[i * 3 + 1] << 8 | (int) out[i * 3 + 2]);
        return b;
    }

    private static double cost(Check.Phone p) {              // um quadro da cena, sem a pintura
        long t = System.nanoTime();
        for (int i = 0; i < 600; i++) { Cena.draw(1, 4, i * 90, 4, 0); Cena.list(); }
        return (System.nanoTime() - t) / 600e6;
    }
    static void run() throws Exception {
        for (float vh : new float[] {978, 700}) {           // em pé: o céu dela continua por cima, e o breu fecha embaixo
            Check.Phone p = UprightCheck.phone(440, vh, new HashMap<>(Map.of("diff", "2", "calm", "1", "place", "1", "lanes", "4", "cam", "1")));
            for (int i = 0; i < 60; i++) p.step(16);
            p.shot("feira-em-pe-menu-" + (int) vh);
            p.g.auto = true; p.g.open("baiao-do-quintal", 2, 4, 1);
            p.until(() -> p.g.screen == Game.Screen.PLAY && p.snd.on, 16, "abrir em pé");
            while (p.snd.pos < 14000) p.step(16);
            p.shot("feira-em-pe-" + (int) vh);
            Cena.venue(0);                                  // a cena é uma só, e o aparelho seguinte nasce no quintal
        }
        for (int vw : new int[] {800, 640}) {
            Check.Phone p = new Check.Phone(vw, new HashMap<>(Map.of("diff", "2", "calm", "1", "place", "0")), null, true);
            for (int i = 0; i < 40; i++) p.step(16);
            Check.must(Cena.fair() == 0, "o quintal é o de fábrica");
            Check.openOptions(p); Check.option(p, "place");
            Check.must("1".equals(p.prefs.get("place")) && p.g.yard.place == 1, "a Feira não ficou escolhida: " + p.prefs.get("place"));
            p.step(16);
            Check.must(Cena.fair() > 100 && p.figures < 2600, "figuras da Feira: " + Cena.fair() + " de " + p.figures);
            p.shot("feira-opcoes-" + vw);
            Check.shutOptions(p);
            for (int i = 0; i < 60; i++) p.step(16);
            p.shot("feira-menu-" + vw);
            p.g.auto = true;
            p.g.open("baiao-do-quintal", 2, 4, 1);
            p.until(() -> p.g.screen == Game.Screen.PLAY && p.snd.on, 16, "abrir");
            p.g.sings = new long[][] {{4000, 9000}};
            double[] at = {7000, 14000, 26000}; String[] name = {"partida", "partida-4x", "partida-fogo"};
            for (int i = 0; i < 3; i++) {
                while (p.snd.pos < at[i]) p.step(16);
                if (i == 2) { p.g.rules.sp = 1000; p.g.key(Game.Key.STAR); for (int k = 0; k < 50; k++) p.step(16); }
                p.shot("feira-" + name[i] + "-" + vw);
            }
            Check.must(p.g.rules.misses == 0, "o robô errou na Feira");
            if (vw == 800) {
                double there = cost(p); int n = Cena.list();
                Cena.venue(0); cost(p); double here = cost(p); int k = Cena.list(); Cena.venue(1); there = Math.min(there, cost(p));
                System.out.printf("  ..   conta por quadro: Feira %.3f ms e %d figuras, quintal %.3f ms e %d%n", there, n, here, k);
            }
            p.g.yard.place = 2; p.step(16);                 // a Encruzilhada, com a mesma partida: fogo azul, almas e velas
            Check.must(Cena.fair() > 40 && p.figures < 2600, "figuras da Encruzilhada: " + Cena.fair() + " de " + p.figures);
            for (int i = 0; i < 160; i++) p.step(16);
            p.shot("encruzilhada-partida-" + vw);
            p.g.rules.sp = 1000; p.g.key(Game.Key.STAR); for (int k = 0; k < 150; k++) p.step(16);
            p.shot("encruzilhada-fogo-" + vw);
            if (vw == 800) {
                System.out.printf("  ..   conta por quadro: Encruzilhada %.3f ms e %d figuras%n", cost(p), Cena.list());
                for (int k = 0; k < 260; k++) { Cena.draw(1, 0, k * 90, 2 | 4, 0); if (k == 60 || k == 259) { p.figures = Cena.list(); ImageIO.write(paint(p.figures, 854, p.g.a.atlas.img, 1600, 720), "png", new File("build/shots/android/encruzilhada-susto-" + k + ".png")); } }
            }
            p.g.yard.place = 0; p.step(16);
            Check.must(Cena.fair() == 0, "não voltou ao quintal");
        }
        System.out.println("  ok   feira: escolha em Opções, cena, volta ao quintal e fotos");
    }
}
