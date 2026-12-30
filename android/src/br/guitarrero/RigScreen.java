package br.guitarrero;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;

/** A tela da pedaleira (#202): os pedais em série, a coleção, as combinações prontas e a prévia. Igual a web/js/pedaleira.js; as contas são de Pedal, e o som, de Sound. */
final class RigScreen {
    static final float UP_H = 690;
    private static final String KEY = "rig";
    private static final float SWING = 3.2f;                // balanços por segundo da prévia, enquanto ninguém põe o dedo
    private static final int GOOD = 0xcc2a1510;
    private final Game g;
    private final Art a;
    final Pedal.Table table;
    private String part = "guitarra";
    private int pick, page, finger = -1;
    private boolean ready, on, dry;                         // ready: a aba das combinações; on: a prévia tocando
    private String solo;                                    // o nome do que se ouve sozinho, e os pedais dele
    private List<String[]> alone;
    private float held, sx, sy, sw;                         // o balanço do dedo; onde está a tira

    RigScreen(Game g, Art a, Pedal.Table table) { this.g = g; this.a = a; this.table = table; use(part); }

    // Cada instrumento tem a sua montagem; enquanto a pessoa não monta a do baixo ou a do teclado, vale a da guitarra
    private String key() { return part.equals("guitarra") ? KEY : KEY + "/" + part; }
    List<String[]> list() { return Pedal.rig(table, g.person.prize.got, g.host.load(key(), g.host.load(KEY, "")), part); }
    /** Leva para a partida os pedais ligados do instrumento que se vai tocar. */
    void use(String p) { boolean on = Pedal.RIGS.contains(p); if (on) part = p; g.snd.pedals(on ? Pedal.chains(table, list()) : Collections.<JSONArray>emptyList()); }
    private void turn(String p) { part = p; pick = page = 0; solo = null; if (on) { g.snd.hear(null, p); play(); } }
    /** Os que vieram com estas conquistas, pelo nome. */
    List<String> won(List<Prize.Mark> got) { List<String> l = new ArrayList<>(); for (Prize.Mark m : got) if (table.slots.contains(m.id)) l.add("Vaga nova na pedaleira"); for (Pedal.Item p : table.all) for (Prize.Mark m : got) if (m.id.equals(p.by)) l.add("Pedal novo: " + p.name); return l; }

    void open() { pick = page = 0; ready = dry = false; solo = null; g.go(Game.Screen.PEDALS); }
    void back() { listen(false); g.go(Game.Screen.OPTIONS); }

    private void save(List<String[]> l) { solo = null; g.host.save(key(), Pedal.text(l)); use(part); play(); }
    private void listen(boolean want) { on = want; finger = -1; if (on) play(); else g.snd.hear(null, part); }
    private void play() { if (on) g.snd.hear(dry ? Collections.<JSONArray>emptyList() : Pedal.chains(table, solo != null ? alone : list()), part); }
    /** Ouve só isto, sem mexer na pedaleira: um pedal ou uma combinação, também dos que ainda não vieram. */
    private void hear(String name, List<String> ids) { alone = new ArrayList<>(); for (String id : ids) alone.add(new String[] {id, "1"}); solo = name; dry = false; listen(true); }
    /** O dedo na tira do balanço. true: é dela. */
    boolean touch(int id, float x, float y, int kind) {
        if (kind == 0 && finger < 0 && x >= sx && x <= sx + sw && y >= sy && y <= sy + 38) finger = id;
        if (finger != id) return false;
        held = Math.max(-1, Math.min(1, ((x - sx) / sw - 0.5f) / 0.44f));
        if (kind > 1) finger = -1;
        return true;
    }

    /* ---------------------------------------------- tela */

    private float lines(String t, float x, float y, float w, float size, int max) { List<String> l = Intro.lines(a, t, size, w); for (int i = 0; i < Math.min(max, l.size()); i++, y += size * 1.25f) a.text(l.get(i), x, y, size, Art.INK, -1, false, false); return y; }
    /** O tamanho em que o nome cabe inteiro. */
    private float size(String t, float most, float w) { return Math.min(most, most * w / a.width(t, most)); }
    private void draw(Pedal.Item p, float x, float y, float w, int alpha) { a.pedal(table.all.indexOf(p), x, y, w, alpha); }

    void draw(float vw, double t) {
        boolean up = g.upright();
        float ox = Math.max(12, (vw - 780) / 2), full = vw - ox * 2, lw = up ? full : full * 0.49f, rx = up ? ox : ox + lw + 8, rw = up ? full : full - lw - 8, top = up ? 180 - UP_H / 2 : 0, y0 = top + 50, h = up ? 312 : 302;
        a.text("Pedaleira", ox + 6, top + 27, 28, Art.CREAM, -1, true, true);
        float bx = ox + (up ? 134 : 166), bw = (ox + full - 100 - 8 - bx) / Pedal.RIGS.size();
        if (!up) bw = Math.min(bw, 92);
        for (int i = 0; i < Pedal.RIGS.size(); i++) { final String p = Pedal.RIGS.get(i); g.button(Studio.name(p), bx + i * bw, top + 9, bw - 5, 34, p.equals(part), false, () -> turn(p)); }
        g.button("Voltar", ox + full - 100, top + 9, 100, 34, false, false, this::back);
        board(ox, y0, lw, h, t);
        shelf(rx, up ? y0 + h + 8 : y0, rw, up ? UP_H - 50 - h - 14 : h, up);
        if (on) g.snd.lean(sway(t));
    }
    private boolean up() { return g.upright(); }
    private float sway(double t) { return finger >= 0 ? held : (float) Math.sin(t / 1000 * SWING * 2 * Math.PI); }

    private void board(float x0, float y0, float lw, float h, double t) {
        final List<String[]> l = list();
        pick = Math.max(0, Math.min(pick, l.size() - 1));
        a.paper(x0, y0, lw, h);
        float x = x0 + 13, w = lw - 26, step = w / table.slots.size(), pw = Math.min(70, step - 14), ph = pw * 288 / 168, y = y0 + 12, bh = ph + 32;
        a.rect(x, y, w, bh, 0xff4a2c1a);
        for (float k = x + 24; k < x + w; k += 24) a.rect(k, y, 1.5f, bh, 0xff3a2013);
        final int room = table.room(g.person.prize.got);
        List<String> shut = new ArrayList<>();
        for (String v : table.slots) if (v != null && !g.person.prize.got.contains(v)) shut.add(v);
        for (int i = 0; i < table.slots.size(); i++) {
            final int k = i;
            float bx = x + i * step, px = bx + (step - pw) / 2;
            if (i < table.slots.size() - 1) a.rect(px + pw, y + 6 + ph * 0.42f, step - pw, 3, 0xff120a07);      // o cabo de um ao outro
            if (i >= room) {
                a.rect(px, y + 6, pw, ph, 0x60000000);
                float ty = y + 6 + ph / 2 - 20;
                a.text("Vaga da", px + pw / 2, ty, 11.5f, Art.CREAM, 0, false, false); a.text("conquista", px + pw / 2, ty + 13, 11.5f, Art.CREAM, 0, false, false);
                for (String s : Intro.lines(a, g.person.table.mark(shut.get(i - room)).name, 12, pw - 4)) a.text(s, px + pw / 2, (ty += 14) + 16, 12, 0xfff4c04e, 0, false, false);
                continue;
            }
            if (i >= l.size()) { a.rect(px, y + 6, pw, ph, 0x30f3deab); a.text("" + (i + 1), px + pw / 2, y + 6 + ph / 2, 18, 0x90f3deab, 0, false, false); continue; }
            Pedal.Item p = table.get(l.get(i)[0]);
            boolean lit = l.get(i)[1].equals("1");
            if (i == pick) { a.rect(bx + 2, y + 2, step - 4, bh - 4, 0xfff4c04e); a.rect(bx + 4, y + 4, step - 8, bh - 8, 0xff5d3a20); }
            draw(p, px, y + 6, pw, lit ? 255 : 120);
            if (lit) { float lx = px + pw / 2, ly = y + 6 + ph * 0.12f; a.glow(lx, ly, pw * 0.2f, 0xff5a2a, 0.9f); a.rect(lx - 1.5f, ly - 1.5f, 3, 3, 0xffffe0c8); }
            a.text(p.name, bx + step / 2, y + ph + 17, size(p.name, 12, step - 8), Art.CREAM, 0, false, false);
            g.zone(bx + 2, y, step - 4, bh, () -> { pick = k; solo = null; play(); });
        }
        final boolean any = !l.isEmpty();
        final int i = pick;
        y += bh + 8;
        float gap = 6, e = 42, m = (w - e * 2 - gap * 3) / 2;
        g.button("<", x, y, e, 36, false, true, () -> { if (any && i > 0) { pick = i - 1; save(Pedal.move(l, i, -1)); } });
        g.button(any && l.get(i)[1].equals("1") ? "Desligar" : "Ligar", x + e + gap, y, m, 36, false, false, () -> { if (any) save(Pedal.flip(l, i)); });
        g.button("Tirar", x + e + gap * 2 + m, y, m, 36, false, false, () -> { if (any) save(Pedal.put(table, g.person.prize.got, l, l.get(i)[0])); });
        g.button(">", x + w - e, y, e, 36, false, true, () -> { if (any && i < l.size() - 1) { pick = i + 1; save(Pedal.move(l, i, 1)); } });
        y += 44;
        g.button(on ? "Parar" : "Ouvir", x, y, 66, 38, true, false, () -> listen(!on));
        g.button("Sem efeito", x + 72, y, 84, 38, dry, false, () -> { dry = !dry; play(); });
        sx = x + 162; sy = y; sw = w - 162;
        a.rect(sx, sy, sw, 38, 0xff5b3420); a.rect(sx + 2, sy + 2, sw - 4, 34, 0xff7a4a2c);
        float b = on || finger >= 0 ? sway(t) : 0, kx = sx + sw * (0.5f + b * 0.44f);
        a.rect(Math.max(sx + 2, Math.min(sx + sw - 24, kx - 11)), sy + 4, 22, 30, 0xffe8a83c);
        a.text("Balançar", sx + sw / 2, sy + 19, 14, Art.CREAM, 0, false, true);
        boolean stems = false;
        for (Library.Song s : g.lib.songs) stems |= s.lift != null;
        lines(solo != null ? "Ouvindo só: " + solo : any ? table.get(l.get(i)[0]).text : "Escolha um pedal da coleção para começar.", x, y + 51, w, 13.5f, 1);
        if (!stems) lines("Os pedais valem nas suas músicas, quando o jogo separa o instrumento.", x, y + 68, w, 12, 2);
    }

    private void shelf(float x0, float y0, float rw, float h, boolean up) {
        a.paper(x0, y0, rw, h);
        final List<String[]> l = list();
        float x = x0 + 13, w = rw - 26, y = y0 + 12, room = h - 24 - 40 - 40;
        List<Pedal.Item> mine = table.shelf(part);
        List<Pedal.Combo> sets = table.combos(part);
        int have = 0;
        for (Pedal.Item p : mine) if (p.free(g.person.prize.got)) have++;
        g.button("Coleção: " + have + " de " + mine.size(), x, y, w / 2 - 3, 34, !ready, false, () -> { ready = false; page = 0; });
        g.button("Combinações", x + w / 2 + 3, y, w / 2 - 3, 34, ready, false, () -> { ready = true; page = 0; });
        y += 42;
        int per = Math.max(1, (int) (room / 64)), all = ready ? sets.size() : mine.size();
        final int pages = (all + per - 1) / per;
        float high = room / per;
        page = Math.min(page, pages - 1);
        for (int k = 0; k < per && page * per + k < all; k++) {
            float ry = y + k * high;
            if (k > 0) a.rect(x, ry - 1.5f, w, 1.5f, 0x55401c10);
            if (ready) combo(sets.get(page * per + k), x, ry, w, high); else item(mine.get(page * per + k), l, x, ry, w, high);
        }
        float py = y0 + h - 12 - 34;
        g.button("<", x, py, 56, 34, false, true, () -> page = (page + pages - 1) % pages);
        a.text(page + 1 + " de " + pages, x + w / 2, py + 17, 14, Art.INK, 0, false, false);
        g.button(">", x + w - 56, py, 56, 34, false, true, () -> page = (page + 1) % pages);
    }
    private void item(final Pedal.Item p, final List<String[]> l, float x, float y, float w, float high) {
        boolean open = p.free(g.person.prize.got), in = Pedal.at(l, p.id) >= 0, full = !in && l.size() >= table.room(g.person.prize.got);
        float pw = (high - 6) * 168 / 288, bw = 62, tx = x + pw + 8, tw = w - pw - 8 - bw - 6;
        draw(p, x, y + 2, pw, open ? 255 : 90);
        a.text(p.name, tx, y + 11, size(p.name, 16, tw), open ? Art.RED : GOOD, -1, false, false);
        a.text(p.kind, tx, y + 27, 12, GOOD, -1, false, false);
        lines(open ? p.text : "Vem com: " + g.person.table.mark(p.by).name, tx, y + 41, tw, 11.5f, 2);
        float bh = (high - 8) / 2 - 2;
        if (open) g.button(in ? "Tirar" : full ? "Cheia" : "Pôr", x + w - bw, y + 2, bw, bh, in, false, () -> { if (!in) pick = l.size(); save(Pedal.put(table, g.person.prize.got, l, p.id)); });
        g.button("Ouvir", x + w - bw, y + 6 + bh, bw, bh, p.name.equals(solo) && on, false, () -> hear(p.name, Collections.singletonList(p.id)));
    }
    private void combo(final Pedal.Combo c, float x, float y, float w, float high) {
        float pw = Math.min(up() ? 34 : 27, (high - 12) * 168 / 288), sw = pw * table.slots.size() + 8, tx = x + sw + 8, tw = w - sw - 8 - 72;
        List<String> lack = new ArrayList<>(), kinds = new ArrayList<>();
        a.rect(x, y + 3, sw, high - 8, 0xff4a2c1a);
        for (int i = 0; i < c.chain.size(); i++) {
            Pedal.Item p = table.get(c.chain.get(i));
            boolean open = p.free(g.person.prize.got);
            draw(p, x + 4 + i * pw, y + 3 + (high - 8 - pw * 288 / 168) / 2, pw - 2, open ? 255 : 90);
            if (!open) lack.add(p.name);
            kinds.add(p.kind);
        }
        int more = c.chain.size() - table.room(g.person.prize.got);
        if (more > 0) lack.add(0, more == 1 ? "mais 1 vaga" : "mais " + more + " vagas");
        a.text(c.name, tx, y + 12, size(c.name, 16, tw), lack.isEmpty() ? Art.RED : GOOD, -1, false, false);
        String s = (lack.isEmpty() ? kinds : lack).toString();
        lines((lack.isEmpty() ? "" : "Falta: ") + s.substring(1, s.length() - 1), tx, y + 29, tw, 11.5f, 3);
        float bh = (high - 8) / 2 - 2;
        g.button("Ouvir", x + w - 66, y + 6 + bh, 66, bh, c.name.equals(solo) && on, false, () -> hear(c.name, c.chain));
        if (lack.isEmpty()) g.button("Montar", x + w - 66, y + 2, 66, bh, false, false, () -> { List<String[]> n = new ArrayList<>(); for (String id : c.chain) n.add(new String[] {id, "1"}); pick = 0; save(n); });
    }
}
