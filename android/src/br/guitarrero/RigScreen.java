package br.guitarrero;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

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
    private static final String[] TABS = {"Pedais", "Combinações", "Amplificador"};
    private int pick, page, tab, box, finger = -1;
    private boolean on, dry, only;                          // tab: a aba; box: o amplificador à vista; on: a prévia tocando; only: ouvindo só esse amplificador
    private String solo;                                    // o nome do que se ouve sozinho, e os pedais dele
    private List<String[]> alone;
    private float held, sx, sy, sw;                         // o balanço do dedo; onde está a tira

    RigScreen(Game g, Art a, Pedal.Table table) { this.g = g; this.a = a; this.table = table; use(part); }

    // Cada instrumento tem a sua montagem; enquanto a pessoa não monta a do baixo ou a do teclado, vale a da guitarra. A bateria começa vazia: o efeito dela soa em todo acerto
    private boolean drums() { return part.equals("bateria"); }      // sem amplificador, e o balanço dela é a virada
    private String key() { return part.equals("guitarra") ? KEY : KEY + "/" + part; }
    List<String[]> list() { return Pedal.rig(table, g.person.prize.got, g.host.load(key(), drums() ? "[]" : g.host.load(KEY, "")), part); }
    private String ampKey() { return part.equals("guitarra") ? "amp" : "amp/" + part; }
    Pedal.Amps amps() { return new Pedal.Amps(table, g.person.prize.got, drums() ? "" : g.host.load(ampKey(), g.host.load("amp", ""))); }
    private void keep(Pedal.Amps m) { g.host.save(ampKey(), m.toString()); use(part); play(); }
    private int seen() { String on = amps().on; for (int i = 0; i < table.amps.size(); i++) if (table.amps.get(i).id.equals(on)) return i; return 0; }
    /** Leva para a partida os pedais ligados e o amplificador do instrumento que se vai tocar. */
    void use(String p) { boolean on = Pedal.RIGS.contains(p); if (on) part = p; g.snd.pedals(on ? Pedal.chains(table, list()) : Collections.<JSONArray>emptyList(), on ? amps().build(table) : null, on && drums()); }
    private void turn(String p) { part = p; if (drums() && tab == 2) tab = 0; pick = page = 0; box = seen(); alone(null); if (on) { g.snd.hear(null, null, p); play(); } }
    /** Os que vieram com estas conquistas, pelo nome. */
    List<String> won(List<Prize.Mark> got) { List<String> l = new ArrayList<>(); for (Prize.Mark m : got) if (table.slots.contains(m.id)) l.add("Vaga nova na pedaleira"); for (Pedal.Item p : table.all) for (Prize.Mark m : got) if (m.id.equals(p.by)) l.add("Pedal novo: " + p.name); for (Pedal.Amp x : table.amps) for (Prize.Mark m : got) if (m.id.equals(x.by)) l.add("Amplificador novo: " + x.name); return l; }

    void open() { pick = page = tab = 0; box = seen(); dry = false; alone(null); g.go(Game.Screen.PEDALS); }
    void back() { listen(false); g.person.open(LifeScreen.CUSTOM); }

    private void alone(String name) { solo = name; only = false; }
    private void save(List<String[]> l) { alone(null); g.host.save(key(), Pedal.text(l)); use(part); play(); }
    private void listen(boolean want) { on = want; finger = -1; if (on) play(); else g.snd.hear(null, null, part); }
    private void play() {
        if (!on) return;
        Pedal.Amp x = table.amps.get(box);
        JSONObject amp = dry ? null : only ? x.build(amps().knobs(x.id)) : solo != null ? null : amps().build(table);
        g.snd.hear(dry || only ? Collections.<JSONArray>emptyList() : Pedal.chains(table, solo != null ? alone : list()), amp, part);
    }
    /** Ouve só o amplificador à vista, com os botões dele. */
    private void hearBox() { alone(table.amps.get(box).name); only = true; dry = false; listen(true); }
    /** Ouve só isto, sem mexer na pedaleira: um pedal ou uma combinação, também dos que ainda não vieram. */
    private void hear(String name, List<String> ids) { alone = new ArrayList<>(); for (String id : ids) alone.add(new String[] {id, "1"}); alone(name); dry = false; listen(true); }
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
    private void draw(Pedal.Item p, float x, float y, float w, int alpha) { if (!g.decor.draw("p." + p.id, x, y, w, alpha)) a.pedal(table.all.indexOf(p), x, y, w, alpha); }
    private void cab(int i, float x, float y, float w, int alpha, int[] set, boolean lit) { if (g.decor.draw("c." + table.amps.get(i).id, x, y, w, alpha)) a.dials(x, y, w, alpha, set, lit); else a.amp(i, x, y, w, alpha, set, lit); }

    /** Os pedais montados, para a página da pessoa: no meio de uma faixa. */
    void sample(float x, float y, float w, float h) {
        List<String[]> l = list();
        int n = Math.max(1, l.size());
        float pw = h * 168 / 288, step = pw + 8, px = x + (w - step * n + 8) / 2;
        for (int i = 0; i < n; i++) for (Pedal.Item p : table.all) if (l.isEmpty() ? p == table.all.get(0) : p.id.equals(l.get(i)[0])) draw(p, px + i * step, y, pw, 255);
    }
    void draw(float vw, double t) {
        boolean up = g.upright();
        float ox = Math.max(12, (vw - 780) / 2), full = vw - ox * 2, lw = up ? full : full * 0.49f, rx = up ? ox : ox + lw + 8, rw = up ? full : full - lw - 8, top = up ? 180 - UP_H / 2 : 0, y0 = top + 50, h = up ? 312 : 302;
        a.text("Pedaleira", ox + 6, top + 27, 28, Art.CREAM, -1, true, true);
        String[] rigs = new String[Pedal.RIGS.size()];
        for (int i = 0; i < rigs.length; i++) rigs[i] = Studio.name(Pedal.RIGS.get(i));
        float bx = ox + (up ? 134 : 166);
        g.group(rigs, Pedal.RIGS.indexOf(part), bx, top + 6, Math.min(rigs.length * 100, ox + full - 54 - bx), 38, i -> turn(Pedal.RIGS.get(i)));
        g.close(ox + full, top + 4, true, this::back);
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
            g.zone(bx + 2, y, step - 4, bh, () -> { pick = k; alone(null); play(); });
        }
        final boolean any = !l.isEmpty();
        final int i = pick;
        y += bh + 8;
        float gap = 4, e = 34, m = (w - e * 2 - gap * 4) / 3;
        g.button("<", x, y, e, 36, false, true, () -> { if (any && i > 0) { pick = i - 1; save(Pedal.move(l, i, -1)); } });
        g.button(any && l.get(i)[1].equals("1") ? "Desligar" : "Ligar", x + e + gap, y, m, 36, false, false, () -> { if (any) save(Pedal.flip(l, i)); });
        g.button("Enfeitar", x + e + gap * 3 + m * 2, y, m, 36, false, false, () -> { if (any) { listen(false); g.decor.open("p." + l.get(i)[0]); } });
        g.button("Tirar", x + e + gap * 2 + m, y, m, 36, false, false, () -> { if (any) save(Pedal.put(table, g.person.prize.got, l, l.get(i)[0])); });
        g.button(">", x + w - e, y, e, 36, false, true, () -> { if (any && i < l.size() - 1) { pick = i + 1; save(Pedal.move(l, i, 1)); } });
        y += 44;
        g.button(on ? "Parar" : "Ouvir", x, y, 66, 38, true, false, () -> listen(!on));
        g.button("Sem efeito", x + 72, y, 84, 38, dry, false, () -> { dry = !dry; play(); });
        sx = x + 162; sy = y; sw = w - 162;
        a.rect(sx, sy, sw, 38, 0xff5b3420); a.rect(sx + 2, sy + 2, sw - 4, 34, 0xff7a4a2c);
        float b = on || finger >= 0 ? sway(t) : 0, kx = sx + sw * (0.5f + b * 0.44f);
        a.rect(Math.max(sx + 2, Math.min(sx + sw - 24, kx - 11)), sy + 4, 22, 30, 0xffe8a83c);
        a.text(drums() ? "Virada" : "Balançar", sx + sw / 2, sy + 19, 14, Art.CREAM, 0, false, true);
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
        String[] tabs = drums() ? java.util.Arrays.copyOf(TABS, 2) : TABS.clone();
        tabs[0] += " " + have + "/" + mine.size();
        g.group(tabs, tab, x, y, w, 36, i -> { tab = i; page = 0; });
        y += 42;
        if (tab == 2) { box(x, y, w, h - 24 - 42); return; }
        final boolean ready = tab == 1;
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
    /** O amplificador: os cinco, o que está à vista e os três botões dele. */
    private void box(float x, float y, float w, float h) {
        final Pedal.Amps mine = amps();
        float step = w / table.amps.size(), th = Math.min(step - 6, h * 0.31f);
        a.rect(x, y, w, th + 6, 0xff4a2c1a);
        for (int i = 0; i < table.amps.size(); i++) {
            final Pedal.Amp p = table.amps.get(i);
            final int k = i;
            float bx = x + i * step;
            if (i == box) { a.rect(bx + 1, y + 1, step - 2, th + 4, 0xfff4c04e); a.rect(bx + 3, y + 3, step - 6, th, 0xff5d3a20); }
            cab(i, bx + (step - th) / 2, y + 3, th, p.free(g.person.prize.got) ? 255 : 90, mine.knobs(p.id), mine.on.equals(p.id));
            g.zone(bx, y, step, th + 6, () -> { box = k; if (only) solo = p.name; play(); });
        }
        y += th + 12;
        final Pedal.Amp p = table.amps.get(box);
        final boolean open = p.free(g.person.prize.got), lit = mine.on.equals(p.id);
        float left = h - th - 12, big = Math.min(w * 0.36f, open ? left - 60 : left), tx = x + big + 10, tw = w - big - 10, bh = 36;
        cab(box, x, y, big, open ? 255 : 110, mine.knobs(p.id), lit);
        a.text(p.name, tx, y + 10, size(p.name, 17, tw), open ? Art.RED : GOOD, -1, false, false);
        a.text(p.kind, tx, y + 26, 12, GOOD, -1, false, false);
        lines(open ? p.text : "Vem com: " + g.person.table.mark(p.by).name, tx, y + 40, tw, 11.5f, 2);
        float by = y + big - bh, half = open ? (tw - 12) / 3 : tw;
        if (open) g.button(lit ? "Não usar" : "Usar", tx, by, half, bh, !lit, false, () -> { alone(null); mine.on = lit ? "" : p.id; keep(mine); });
        if (open) g.button("Enfeitar", x + w - half, by, half, bh, false, false, () -> { listen(false); g.decor.open("c." + p.id); });
        g.button("Ouvir", open ? tx + half + 6 : tx, by, half, bh, only && on, false, this::hearBox);
        if (!open) return;
        y += big + 8;
        final int[] set = mine.knobs(p.id);
        final String[] names = {"Grave", "Médio", "Agudo"};
        float each = (w - 16) / 3;
        for (int i = 0; i < 3; i++) {
            final int k = i;
            float bx = x + i * (each + 8);
            a.text(names[i], bx + each / 2 - 5, y + 5, 13, Art.INK, 0, false, false);
            a.text("" + set[i], bx + each / 2 + a.width(names[i], 13) / 2 + 6, y + 4, 16, Art.RED, 0, false, false);
            for (int d = -1; d <= 1; d += 2) {
                final int to = set[i] + d;
                g.button(d < 0 ? "-" : "+", d < 0 ? bx : bx + each - 40, y + 14, 40, 36, false, true, () -> { mine.twist(p.id, k, to); if (on && !lit) { alone(p.name); only = true; } keep(mine); });
            }
        }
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
