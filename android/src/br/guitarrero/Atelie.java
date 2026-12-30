package br.guitarrero;

import android.graphics.Bitmap;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayDeque;
import java.util.LinkedHashMap;
import java.util.Map;

/** Pinta os botões da Oficina numa linha à parte, a de menor prioridade, para o jogo não engasgar (web/js/atelie.js e oficina-worker.js). Sem nada a fazer, solta a memória do motor.
 *  Os relevos dos bichos e os aros não vão no APK: Host.piece os baixa na primeira vez. */
final class Atelie {
    interface Done { void put(Map<String, Bitmap> art); }      // na linha daqui; null: não deu, sem internet ou sem memória
    private interface Work { Map<String, Bitmap> run() throws IOException; }
    private static final int[][] RIM = {{0, 192, 128, 97}, {384, 256, 128, 127}};      // linhas de aros.webp: onde começa, altura e o meio do miolo (tools/oficina_art.py)
    private static final int WIDE = 256, KEEP = 4;          // relevos abertos: uns 0,8 MB cada
    static final int CHIP = 96, SAMPLE = 0xd8a24a;

    private final Game.Host host;
    private final Library.Files files;
    private final ArrayDeque<Object[]> queue = new ArrayDeque<>();
    private Thread hand;
    private Pintor pintor;
    private Bitmap rims, kit;
    private final Map<String, byte[]> open = new LinkedHashMap<>();
    Atelie(Game.Host host, Library.Files files) { this.host = host; this.files = files; }

    private synchronized void ask(Work w, Done d) {
        queue.addFirst(new Object[] {w, d});                // o que se pediu por último é o que está na tela
        if (hand != null) { notifyAll(); return; }
        hand = new Thread(this::work, "oficina");
        hand.setPriority(Thread.MIN_PRIORITY); hand.setDaemon(true);
        hand.start();
    }
    /** O motor é um só: quando o Android refaz a tela do jogo, a linha nova espera a antiga soltar a memória. */
    private void work() { synchronized (Pintor.class) { paint(); } }
    private void paint() {
        while (true) {
            Object[] o;
            synchronized (this) {
                if (queue.isEmpty()) try { wait(2000); } catch (InterruptedException e) { /* acaba já */ }
                o = queue.poll();
                if (o == null) { if (pintor != null) pintor.close(); pintor = null; rims = kit = null; open.clear(); hand = null; return; }
            }
            Map<String, Bitmap> art = null;
            try { art = ((Work) o[0]).run(); } catch (IOException | RuntimeException | OutOfMemoryError e) { host.log("ERRO oficina: " + e); }
            ((Done) o[1]).put(art);
        }
    }
    private static byte[] all(InputStream in) throws IOException {
        try (InputStream i = in) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192]; for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n); return o.toByteArray(); }
    }
    private void use(Oficina.Piece b) throws IOException { byte[] p = planes(b); pintor.use(b.w, b.h, p); }
    private byte[] planes(Oficina.Piece b) throws IOException {
        if (pintor == null) pintor = new Pintor(all(files.asset("tinta.bin")));
        byte[] p = open.remove(b.key);
        if (p == null) {
            Bitmap i = host.piece(b.key + ".webp");
            int w = i.getWidth(), h = i.getHeight();
            int[] px = new int[w * h];
            i.getPixels(px, 0, w, 0, 0, w, h);
            p = Pintor.relief(px, w, b.w, b.h);
            if (open.size() >= KEEP) open.remove(open.keySet().iterator().next());
        }
        open.put(b.key, p);
        return p;
    }
    /** Um pedal ou amplificador inteiro: "pic", a caixa pintada com os adesivos, de cantos redondos, e "kit", a ferragem que vai por cima. */
    void whole(final Pintor.Box box, final int style, final java.util.List<Oficina.Sticker> list, final java.util.List<Oficina.Piece> beasts, final double k, Done d) {
        ask(() -> {
            long t = System.nanoTime();
            java.util.List<byte[]> l = new java.util.ArrayList<>();
            for (Oficina.Piece b : beasts) l.add(planes(b));
            if (kit == null) kit = host.piece("ferragem.webp");
            long read = System.nanoTime();
            Pintor.Pic p = pintor.piece(box, style, list, beasts, l, k);
            double r = box.round * k;
            for (int y = 0; y < r; y++) for (int x = 0; x < r; x++) {
                double far = Math.hypot(r - x - 0.5, r - y - 0.5) - r;
                if (far < -0.5) continue;
                int al = (int) (255 * Math.max(0, 0.5 - far));
                for (int c = 0; c < 4; c++) { int i = (c < 2 ? y : p.h - 1 - y) * p.w + (c % 2 == 0 ? x : p.w - 1 - x); p.px[i] = al << 24 | p.px[i] & 0xffffff; }
            }
            Map<String, Bitmap> m = new LinkedHashMap<>();
            m.put("pic", Bitmap.createBitmap(p.px, p.w, p.h, Bitmap.Config.ARGB_8888)); m.put("kit", kit);
            if (k >= 1) host.log("OFICINA peça " + p.w + "x" + p.h + ": " + (read - t) / 1000000 + " ms para buscar, " + (System.nanoTime() - read) / 1000000 + " ms para pintar");
            return m;
        }, d);
    }
    /** Um botão inteiro, nos nomes que a esteira usa: pino, de cima e onda, na cor da pista e no Fogo Assombrado. */
    void button(final Oficina.Piece seal, final Oficina.Piece style, final int lane, Done d) {
        ask(() -> {
            long t = System.nanoTime();
            use(seal);
            long read = System.nanoTime();
            if (rims == null) rims = host.piece("aros.webp");
            Map<String, Bitmap> m = new LinkedHashMap<>();
            boolean plate = style.num == Pintor.NEON || style.num == Pintor.VITRAL;
            for (int k = 0; k < 2; k++) {
                int at = k == 0 ? lane : 6, rgb = Pintor.LANES[at];
                Pintor.Pic[] f = pintor.faces(style.num, rgb);
                m.put((k == 0 ? "GEM" : "GEM_SP") + lane, rimmed(f[0], at, 0, plate));
                if (k == 0) m.put("PAD" + lane, rimmed(f[1], at, 1, plate));
                Pintor.Pic w = pintor.wave(style.wave, rgb);
                m.put((k == 0 ? "WAVE" : "WAVE_SP") + lane, Bitmap.createBitmap(w.px, w.w, w.h, Bitmap.Config.ARGB_8888));
            }
            host.log("OFICINA " + (lane + 1) + " " + seal.key + " " + style.key + ": " + (read - t) / 1000000 + " ms para buscar, " + (System.nanoTime() - read) / 1000000 + " ms para pintar");
            return m;
        }, d);
    }
    /** O miolo no aro, na metade do tamanho, como o resto da folha daqui. */
    private Bitmap rimmed(Pintor.Pic f, int col, int row, boolean plate) {
        int h = RIM[row][1], x0 = RIM[row][2] - f.w / 2 - f.w % 2, y0 = RIM[row][3] - f.h / 2 - f.h % 2;
        int[] px = new int[WIDE * h], out = new int[WIDE * h / 4];
        rims.getPixels(px, 0, WIDE, col * WIDE, RIM[row][0] + (plate ? h : 0), WIDE, h);
        for (int y = 0; y < f.h; y++) for (int x = 0; x < f.w; x++) {
            int at = (y + y0) * WIDE + x + x0, s = f.px[y * f.w + x], t = px[at], a = s >>> 24, b = (t >>> 24) * (255 - a) / 255, all = a + b;
            if (all == 0) continue;
            px[at] = all << 24 | mix(s >> 16, t >> 16, a, b, all) << 16 | mix(s >> 8, t >> 8, a, b, all) << 8 | mix(s, t, a, b, all);
        }
        for (int y = 0; y < h / 2; y++) for (int x = 0; x < WIDE / 2; x++) {
            int al = 0, r = 0, g = 0, b = 0;
            for (int q = 0; q < 4; q++) { int v = px[(y * 2 + (q >> 1)) * WIDE + x * 2 + (q & 1)], a = v >>> 24; al += a; r += (v >> 16 & 255) * a; g += (v >> 8 & 255) * a; b += (v & 255) * a; }
            out[y * WIDE / 2 + x] = al == 0 ? 0 : (al + 2) / 4 << 24 | r / al << 16 | g / al << 8 | b / al;
        }
        return Bitmap.createBitmap(out, WIDE / 2, h / 2, Bitmap.Config.ARGB_8888);
    }
    private static int mix(int s, int t, int a, int b, int all) { return ((s & 255) * a + (t & 255) * b) / all; }
    /** A amostra da coleção: o estilo no bicho, ou o bicho em xilogravura (style null). */
    void chip(final String key, final Oficina.Piece beast, final Oficina.Piece style, Done d) {
        ask(() -> {
            use(beast);
            Pintor.Pic p = pintor.chip(CHIP, style == null ? 0 : style.num, style == null ? 1 : 0, style == null ? SAMPLE : 0);
            return java.util.Collections.singletonMap(key, Bitmap.createBitmap(p.px, p.w, p.h, Bitmap.Config.ARGB_8888));
        }, d);
    }
}
