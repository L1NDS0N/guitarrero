package br.guitarrero;

import android.graphics.Bitmap;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Enfeitar um pedal ou amplificador (#206, #208): o estilo da caixa e até três adesivos, onde e do jeito que a pessoa quiser. Igual a web/js/enfeite.js; as contas são de Oficina e Cola, e a pintura, de Atelie.
 *  Os botões de girar, a luz e o pisante são uma folha transparente, sempre por cima (Art.kit). */
final class DecorScreen {
    static final float UP_H = 690;
    private static final double ROUGH = 0.45, FINE = 1.2;   // pontos pintados por ponto da folha, com o dedo andando e parado
    private static final int[][] NEXT = {{0, 0}, {60, -75}, {-60, 75}};     // onde cada adesivo novo cai
    private static final class Face { String want; volatile Bitmap art; volatile boolean lost; }
    private final Game g;
    private final Art a;
    private final Pedal.Table table;
    private final Map<String, Face> faces = new ConcurrentHashMap<>();
    private final Map<Integer, double[]> fingers = new LinkedHashMap<>();
    private String key = "p.roda", said = "";
    private int now = -1, tab, page;
    private float sx, sy, sw;                               // onde está a peça, e a largura dela
    private Cola.Grip grip;
    private boolean moved, busy;
    private String shown = "";                              // o que está pintado, ou a caminho, na peça grande
    private Bitmap big;

    DecorScreen(Game g, Art a, Pedal.Table table) { this.g = g; this.a = a; this.table = table; }
    private Oficina mine() { return g.skins.mine; }
    private Oficina.Table parts() { return g.skins.table; }
    private Collection<String> got() { return g.person.prize.got; }
    private static Pintor.Box box(String k) { return k.charAt(0) == 'c' ? Pintor.CABINET : Pintor.PEDAL; }
    private static int index(Pedal.Table t, String k) {
        String id = k.substring(2);
        if (k.charAt(0) == 'p') return t.all.indexOf(t.get(id));
        for (int i = 0; i < t.amps.size(); i++) if (t.amps.get(i).id.equals(id)) return i;
        return -1;
    }
    private String name(String k) { int i = index(table, k); return i < 0 ? "" : k.charAt(0) == 'p' ? table.all.get(i).name : table.amps.get(i).name; }
    private String[] house(String k) { int i = index(table, k); return k.charAt(0) == 'p' ? table.all.get(i).look : table.amps.get(i).look; }
    private Oficina.Piece beast(String id) { return parts().piece("s." + id); }
    /** Como a peça está; null: de fábrica. */
    Oficina.Coat look(String k) {
        if (!mine().cola.containsKey(k)) return null;
        String[] h = house(k);
        return mine().dressed(parts(), got(), k, h[0], h[1], Cola.fit(box(k), beast(h[1])));
    }
    private static String sign(Oficina.Coat c) { StringBuilder s = new StringBuilder(c.style); for (Oficina.Sticker x : c.list) s.append(' ').append(x.beast).append(',').append(x.x).append(',').append(x.y).append(',').append(x.size).append(',').append(x.turn); return s.toString(); }
    private void paint(String k, Oficina.Coat c, double scale, Atelie.Done d) {
        List<Oficina.Piece> l = new ArrayList<>();
        for (Oficina.Sticker x : c.list) l.add(beast(x.beast));
        g.skins.atelie.whole(box(k), parts().piece("e." + c.style).num, new ArrayList<>(c.list), l, scale, d);
    }
    /** Desenha um pedal ou amplificador como a pessoa o enfeitou. false: está de fábrica, ou a pintura ainda não ficou pronta. */
    boolean draw(final String k, float x, float y, float w, int alpha) {
        Oficina.Coat c = look(k);
        if (c == null) { faces.remove(k); return false; }
        final String want = sign(c);
        Face f = faces.get(k);
        if (f == null || !f.want.equals(want)) {
            final Face n = new Face();
            n.want = want; if (f != null) n.art = f.art;
            faces.put(k, n);
            paint(k, c, 1, art -> { if (art == null) n.lost = true; else { a.kit = art.get("kit"); n.art = art.get("pic"); } });
            f = n;
        }
        if (f.art == null || a.kit == null) return false;
        put(k, f.art, x, y, w, alpha);
        return true;
    }
    private void put(String k, Bitmap art, float x, float y, float w, int alpha) { a.whole(art, box(k), k.charAt(0) == 'c' ? 756 : (Integer.parseInt(house(k)[2]) - 1) * 252, x, y, w, alpha); }

    /* ---------------------------------------------- a tela */

    void open(String k) {
        key = k; tab = page = 0; said = ""; shown = ""; big = null; grip = null; fingers.clear(); now = list().size() - 1;
        for (Map.Entry<String, Face> f : faces.entrySet()) if (f.getValue().lost) faces.remove(f.getKey());      // a internet pode ter voltado
        g.go(Game.Screen.DECOR);
    }
    void back() { g.go(Game.Screen.PEDALS); }
    private List<Oficina.Sticker> list() { Oficina.Coat c = mine().cola.get(key); return c == null ? new ArrayList<Oficina.Sticker>() : c.list; }
    private Oficina.Sticker one() { return now >= 0 && now < list().size() ? list().get(now) : null; }
    /** Pinta a peça grande, um pedido de cada vez: com o dedo andando, vale sempre o mais novo. */
    private void fresh() {
        final Oficina.Coat c = look(key);
        if (c == null) { big = null; shown = ""; return; }
        final double k = grip != null && moved ? ROUGH : FINE;
        final String want = key + k + sign(c);
        synchronized (this) { if (busy || want.equals(shown)) return; busy = true; shown = want; }
        paint(key, c, k, art -> {
            synchronized (DecorScreen.this) { busy = false; }
            if (art == null) { said = "Sem internet para buscar o desenho. Tente de novo quando a conexão voltar."; return; }
            a.kit = art.get("kit"); if (want.startsWith(key)) big = art.get("pic");
        });
    }
    private void change(int x, int y, int size, int turn) { Oficina.Sticker s = one(); if (s == null) return; mine().shift(key, now, s.x + x, s.y + y, s.size + size, s.turn + turn); g.skins.save(); }

    /** O dedo na peça. true: é dela. */
    boolean touch(int id, float x, float y, int kind) {
        Pintor.Box p = box(key);
        float s = sw / p.w;
        double[] v = {(x - sx) / s, (y - sy) / s};
        if (kind == 0) {
            if (fingers.size() > 1 || x < sx || x > sx + sw || y < sy || y > sy + p.h * s) return !fingers.isEmpty();
            fingers.put(id, v);
            boolean pull = false;
            if (fingers.size() == 1) {
                Oficina.Sticker o = one();
                if (o != null) { double[] q = Cola.corners(p, beast(o.beast), o)[2]; pull = Math.hypot(v[0] - q[0], v[1] - q[1]) * s < 20; }
                if (!pull) { List<Oficina.Piece> l = new ArrayList<>(); for (Oficina.Sticker b : list()) l.add(beast(b.beast)); now = Cola.hit(p, l, list(), now, v[0], v[1]); }
            }
            hold(pull);
            return true;
        }
        if (!fingers.containsKey(id)) return !fingers.isEmpty();
        if (kind == 1) {
            fingers.put(id, v);
            if (grip != null && one() != null) { int[] n = grip.drag(at()); mine().shift(key, now, n[0], n[1], n[2], n[3]); moved = true; }
            return true;
        }
        if (kind == 3) fingers.clear(); else fingers.remove(id);
        if (!fingers.isEmpty()) { hold(false); return true; }
        grip = null;
        if (moved) g.skins.save();
        moved = false;
        return true;
    }
    /** Onde a peça está na tela, e o tamanho de um ponto da folha. */
    float[] where() { return new float[] {sx, sy, sw / box(key).w}; }
    private double[][] at() { return fingers.values().toArray(new double[0][]); }
    private void hold(boolean pull) { grip = one() == null ? null : new Cola.Grip(box(key), one(), at(), pull); }

    private float size(String t, float most, float w) { return Math.min(most, most * w / Math.max(1, a.width(t, most))); }
    void draw(float vw) {
        boolean up = g.upright();
        float ox = Math.max(12, (vw - 780) / 2), full = vw - ox * 2, lw = up ? full : full * 0.49f, rx = up ? ox : ox + lw + 8, rw = up ? full : full - lw - 8, top = up ? 180 - UP_H / 2 : 0, y0 = top + 50, h = up ? 320 : 302;
        String t = name(key), hint = !said.isEmpty() ? said : list().isEmpty() ? "Toque num adesivo para colar." : "Arraste com um dedo. Com dois, gire e mude o tamanho.";
        a.text(t, ox + 6, top + 27, size(t, 26, up ? full - 60 : full * 0.4f), Art.CREAM, -1, true, true);
        float hx = up ? ox + 6 : ox + full * 0.43f, hw = up ? full - 12 : full * 0.57f - 60;
        List<String> l = Intro.lines(a, hint, 13.5f, hw);
        for (int i = 0; i < Math.min(2, l.size()); i++) a.text(l.get(i), hx, (up ? y0 + h + 14 : top + (l.size() > 1 ? 18 : 26)) + i * 16, 13.5f, Art.CREAM, -1, false, true);
        g.close(ox + full, top + 4, true, this::back);
        stage(ox, y0, lw, h);
        float gap = up ? 42 : 8;
        shelf(rx, up ? y0 + h + gap : y0, rw, up ? UP_H - 50 - h - gap - 6 : h, up);
    }
    private void stage(float x0, float y0, float lw, float h) {
        a.paper(x0, y0, lw, h);
        Pintor.Box p = box(key);
        float col = 86, x = x0 + 12, y = y0 + 12, w = lw - 24 - col - 8, high = h - 24;
        a.rect(x, y, w, high, 0xff4a2c1a);
        for (float k = x + 24; k < x + w; k += 24) a.rect(k, y, 1.5f, high, 0xff3a2013);
        sw = Math.min(w - 8, (high - 8) * p.w / p.h); sx = x + (w - sw) / 2; sy = y + (high - sw * p.h / p.w) / 2;
        fresh();
        Bitmap b = big;
        if (b != null && a.kit != null) put(key, b, sx, sy, sw, 255);
        else if (key.charAt(0) == 'p') a.pedal(index(table, key), sx, sy, sw, 255); else a.amp(index(table, key), sx, sy, sw, 255, new int[] {5, 5, 5}, false);
        Oficina.Sticker s = one();
        if (s != null) {
            double[][] q = Cola.corners(p, beast(s.beast), s);
            float k = sw / p.w;
            for (int r = 0; r < 2; r++) for (int i = 0; i < 4; i++) { double[] m = q[i], n = q[(i + 1) % 4]; a.line(sx + (float) m[0] * k, sy + (float) m[1] * k, sx + (float) n[0] * k, sy + (float) n[1] * k, r == 0 ? 4 : 2, r == 0 ? 0xff1a0d08 : 0xfff4c04e); }
            a.circle(sx + (float) q[2][0] * k, sy + (float) q[2][1] * k, 9, 0xff1a0d08); a.circle(sx + (float) q[2][0] * k, sy + (float) q[2][1] * k, 7.5f, 0xfff4c04e);
        }
        float bx = x + w + 8, half = (col - 6) / 2, by = y;
        final boolean on = s != null;
        key("-", bx, by, half, on, () -> change(0, 0, -6, 0)); key("+", bx + half + 6, by, half, on, () -> change(0, 0, 6, 0)); by += 42;
        g.button("Girar", bx, by, col, 36, false, false, () -> { if (on) change(0, 0, 0, 15); }); by += 42;
        g.button("Por cima", bx, by, col, 36, false, false, () -> { if (on) { mine().lift(key, now); now = list().size() - 1; g.skins.save(); } }); by += 42;
        g.button("Descolar", bx, by, col, 36, false, false, () -> { if (!on) return; said = beast(list().get(now).beast).name + " voltou para a coleção."; mine().peel(key, now); now = list().size() - 1; g.skins.save(); }); by += 42;
        if (g.padInUse()) {                                 // no controle não há dedo: quatro setas movem
            key("<", bx, by, half, on, () -> change(-8, 0, 0, 0)); key(">", bx + half + 6, by, half, on, () -> change(8, 0, 0, 0)); by += 38;
            g.button("Subir", bx, by, half, 34, false, false, () -> change(0, 8, 0, 0)); g.button("Descer", bx + half + 6, by, half, 34, false, false, () -> change(0, -8, 0, 0));
        }
        g.button("De fábrica", bx, y + high - 36, col, 36, false, false, () -> { if (mine().cola.remove(key) == null) return; now = -1; said = "Voltou ao de fábrica. Os adesivos estão na coleção."; g.skins.save(); });
    }
    private void key(String s, float x, float y, float w, boolean on, Runnable go) { g.button(s, x, y, w, 36, false, true, () -> { if (on) go.run(); }); }

    private void shelf(float x0, float y0, float rw, float h, boolean up) {
        a.paper(x0, y0, rw, h);
        final Oficina o = mine();
        float x = x0 + 13, w = rw - 26, y = y0 + 12, room = h - 24 - 42 - 38;
        final boolean glue = tab == 0;
        List<Oficina.Piece> have = new ArrayList<>(), lack = new ArrayList<>();
        int[] count = new int[2];
        for (int r = 0; r < 4; r++) for (Oficina.Piece p : parts().all) {
            if (p.rar != r || p.id.startsWith("s.")) continue;
            boolean in = o.has(parts(), got(), p.id);
            if (in) count[p.style ? 1 : 0]++;
            if (p.style != glue) (in ? have : lack).add(p);
        }
        g.group(new String[] {"Adesivos: " + count[0], "Estilos: " + count[1]}, tab, x, y, w, 36, k -> { tab = k; page = 0; said = ""; });
        y += 42; have.addAll(lack);
        int cols = up ? 4 : 3, rows = 2, per = cols * rows;
        final int pages = (have.size() + per - 1) / per;
        page = Math.min(page, pages - 1);
        g.skins.where.clear();
        float cw = w / cols, ch = room / rows, side = Math.min(cw - 14, ch - 38);
        Oficina.Coat c = o.cola.get(key);
        String[] h0 = house(key);
        String who = list().isEmpty() ? h0[1] : list().get(0).beast, style = c == null || c.style.isEmpty() ? h0[0] : c.style;
        for (int k = 0; k < per && page * per + k < have.size(); k++) {
            final Oficina.Piece p = have.get(page * per + k);
            final boolean in = o.has(parts(), got(), p.id);
            float cx = x + k % cols * cw, cy = y + k / cols * ch, ix = cx + (cw - side) / 2;
            boolean on = !glue && style.equals(p.key);
            if (glue) for (Oficina.Sticker s : list()) on |= s.beast.equals(p.key);
            if (on) { a.rect(cx + 1, cy, cw - 2, ch - 3, Art.RED); a.rect(cx + 3, cy + 2, cw - 6, ch - 7, 0xfff3deab); }
            Bitmap i = g.skins.chip(p, who);
            if (i != null) a.image(i, ix, cy + 5, side, side, in ? 255 : 70); else a.rect(ix, cy + 5, side, side, 0x302a1510);
            int free = glue ? o.loose(parts(), got(), p.key) : 0;
            a.text(p.name, cx + cw / 2, cy + side + 14, size(p.name, 13.5f, cw - 6), in ? Art.INK : 0x992a1510, 0, false, false);
            a.text(glue && in ? free < 1 ? "Colado" : free == 1 ? "Solto" : free + " soltos" : parts().rarity[p.rar], cx + cw / 2, cy + side + 26, 11, in ? ButtonsScreen.RAR[p.rar] : 0x992a1510, 0, false, false);
            g.skins.where.put(p.name, new float[] {cx + cw / 2, cy + ch / 2, 0});
            g.zone(cx, cy, cw, ch - 2, () -> {
                if (!in) { String by = g.skins.by(p.id); said = p.name + ": vem " + (by == null ? "num sorteio." : "com a conquista " + g.person.table.mark(by).name + ", ou num sorteio."); return; }
                if (glue) put(p); else { mine().coat(parts(), got(), key, p.key); said = ""; g.skins.save(); }
            });
        }
        float py = y0 + h - 12 - 34;
        g.button("<", x, py, 56, 34, false, true, () -> page = (page + pages - 1) % pages);
        a.text(page + 1 + " de " + pages, x + w / 2, py + 17, 14, Art.INK, 0, false, false);
        g.button(">", x + w - 56, py, 56, 34, false, true, () -> page = (page + 1) % pages);
    }
    private void put(Oficina.Piece p) {
        int n = list().size();
        if (n >= Oficina.STICK) { said = "Já são " + Oficina.STICK + " adesivos. Descole um para pôr outro."; return; }
        if (mine().loose(parts(), got(), p.key) < 1) {
            StringBuilder in = new StringBuilder();
            for (Map.Entry<String, Oficina.Coat> e : mine().cola.entrySet()) for (Oficina.Sticker s : e.getValue().list) if (s.beast.equals(p.key)) { if (in.indexOf(name(e.getKey())) < 0) in.append(in.length() > 0 ? ", " : "").append(name(e.getKey())); break; }
            said = p.name + ": já está colado em " + in + "."; return;
        }
        now = mine().glue(parts(), got(), key, p.key, NEXT[n][0], NEXT[n][1], n > 0 ? 45 : Cola.fit(box(key), p), 0); said = ""; g.skins.save();
    }
}
