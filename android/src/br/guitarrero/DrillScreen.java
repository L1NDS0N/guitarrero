package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONObject;

/** Telas do treino dos gestos (#148): a lista, a lição na esteira e o cartão do fim. Igual a web/js/treino.js; as contas são de Drill, e os textos, de shared/treino.json.
 *  O que já foi aprendido ("li.") e o convite que já foi feito ("cv.") ficam junto das dicas vistas. */
final class DrillScreen {
    final JSONObject T;
    private final JSONArray lessons;
    private final Game g;
    private final Art a;
    volatile Drill d;                                       // a lição na esteira; null: a lista ou o cartão
    private JSONObject done;                                // a que acabou, no cartão
    private Game.Screen from = Game.Screen.MENU;
    private Rules rules, shown;                             // a partida que espera na pausa ou no resultado; a da lição que a esteira já conhece
    private Moons moons;
    private int sense;

    DrillScreen(Game g, Art a, JSONObject T) { this.g = g; this.a = a; this.T = T; lessons = T.optJSONArray("lessons"); }

    void open(Game.Screen from) { this.from = from; done = null; rules = g.rules; moons = g.board.moons; g.go(Game.Screen.DRILLS); }
    /** Direto numa lição, pelo convite do resultado. */
    void open(Game.Screen from, String id) { open(from); for (int i = 0; i < lessons.length(); i++) if (lessons.optJSONObject(i).optString("id").equals(id)) start(lessons.optJSONObject(i)); }
    boolean upright() { Drill x = d; return x != null && x.lesson.optBoolean("up"); }
    boolean pins() { Drill x = d; return x != null && x.lesson.optBoolean("pins"); }
    /** Esta lição ouve o sensor de movimento? */
    boolean senses() { Drill x = d; return x != null && x.lesson.has("act"); }
    /** Os botões da lição, no alto: o resto da tela é da esteira. */
    boolean bar(float x, float y) { if (star()) return g.upright() ? y > 190 && y < 244 : x < 138 && y < 104; return y < 58 && (g.upright() || x < 138 || x > g.sw - 104); }
    /** No fogo azul a garrafa, no canto direito, tem que aparecer: a frase e os botões chegam para o lado. */
    boolean star() { Drill x = d; return x != null && x.lesson.optString("act").equals("star"); }

    private void start(JSONObject l) {
        if (l.has("open")) { g.byCamera(l.optString("open").equals("libras")); return; }
        done = null; shown = null;
        d = new Drill(T, l, g.padInUse() ? "pad" : "app", g.lessonEvents());
        sense = g.tilt.sense;
        if (senses() && sense == Tilt.OFF) g.tilt.sense = Tilt.NORMAL;      // aqui o gesto vale mesmo desligado nas partidas
        g.go(Game.Screen.DRILL);
        g.drill(true);
    }
    private void stop() {
        if (senses()) g.tilt.sense = sense;
        d = null;
        g.go(Game.Screen.DRILLS);
        g.drill(false);
    }
    void back() {
        if (d != null) { stop(); return; }
        if (done != null && from != Game.Screen.END) { done = null; g.go(Game.Screen.DRILLS); return; }
        done = null;
        if (rules != null) { g.rules = rules; g.board.moons = moons; }
        g.back(from);
    }
    private boolean seen(String k) { return java.util.Arrays.asList(g.host.load("tips", "").split(" ")).contains(k); }
    private void see(String k) { if (!seen(k)) g.host.save("tips", (g.host.load("tips", "") + " " + k).trim()); }
    private boolean here(JSONObject l) { return !l.has("open") || g.hand.able && from == Game.Screen.MENU; }

    /** Depois de uma partida: a lição do gesto que mais deu trabalho, uma vez cada. null: nenhuma. */
    JSONObject advise(Rules r) {
        java.util.List<String> told = new java.util.ArrayList<>();
        for (String k : g.host.load("tips", "").split(" ")) if (k.startsWith("cv.")) told.add(k.substring(3));
        JSONObject l = Drill.advise(r.notes, lessons, told, g::isOn);
        if (l != null) see("cv." + l.optString("id"));
        return l;
    }

    /* ---------------------------------------------- na esteira */

    /** Um quadro, com o que chegou desde o outro: {hora, embaixo, segurado, arrastos}. */
    void frame(double dt, java.util.List<double[]> edges, int held, double lean, boolean star, double left, double right, long t) {
        if (d.lesson.optBoolean("up") && !g.upright()) { head(T.optString("turn"), Art.INK); phone(g.sw / 2, 216, Math.sin(t / 420.0) > 0 ? -1.57 : 0); return; }       // o aparelho ainda não virou
        for (double[] e : edges) d.tick(0, (int) e[2] | (int) e[1], (int) e[1], (int) e[3], lean, false);
        d.tick(dt, held, 0, 0, lean, star);
        if (d.over()) { done = d.lesson; see("li." + done.optString("id")); stop(); return; }
        Board b = g.board;
        if (shown != d.play) { shown = d.play; b.reset(); b.moons = new Moons(shown.notes, d.chart.beats, d.chart.bar, Drill.LANES, null); b.moons.on = b.moons.touch; }
        g.rules = d.play;
        if (b.moons.touch) b.moons.curl(d.stage == Drill.SEE ? d.curl[0] : left, d.stage == Drill.SEE ? d.curl[1] : right);
        b.moons.step(d.now, d.play.spOn);
        b.draw(d.play, d.chart, d.now, 1);
        boolean pad = g.padInUse();
        if (star()) b.hud(d.play, d.now, 60000, t, !pad, 1, 1, true, g.calm());
        else if (!pad) b.controls(d.play, d.now, true);
        if (!pad) for (int s = 0; s < 2; s++) thumb(d.hand(s), s, d.stage == Drill.SEE ? 1 : 0.8f);
        double[] f = d.phone();
        if (f != null && !pad) phone(g.sw / 2, g.upright() ? g.sh * 0.52f : 214, f[0] > 0 ? Math.sin(t / 75.0) * 0.3 : f[1] * 0.42);
        boolean fresh = !d.bad.isEmpty() && (d.rest > 0 && !d.ok || d.clock - d.badAt < 1500), good = d.bad.startsWith(T.optString("good"));
        head(pad && !d.lesson.has("pad") ? T.optString("finger") : fresh ? d.bad : d.says(), fresh ? good ? 0xff14376e : Art.RED : Art.INK);
    }
    /** O papel do alto: a lição, a etapa e a frase de agora; e os dois botões. */
    private void head(String say, int ink) {
        boolean up = g.upright();
        float vw = g.sw, w = up ? vw - 12 : Math.min(500, vw - 252), x = up ? 6 : (vw - w) / 2 + 17, y = up ? star() ? 132 : 58 : 2, h = 56, top = up && star() ? 194 : 8;
        if (!up && x + w > vw - 106) x = vw - 106 - w;
        a.rect(x + 4, y + 5, w, h, 0x80000000);
        a.paper(x, y, w, h);
        String en = d.lesson.optString("en"), stage = T.optJSONArray("stages").optString(Math.min(d.stage, d.stages() - 1));
        a.text(d.lesson.optString("name") + (en.isEmpty() ? "" : " (" + en + ")"), x + 12, y + 17, 13.5f, Art.RED, -1, false, false);
        float r = x + w - 12, sw = a.width(stage, 13.5f);
        a.text(stage, r, y + 17, 13.5f, Art.INK, 1, false, false);
        for (int i = 0; i < d.stages(); i++) a.circle(r - sw - 12 - (d.stages() - 1 - i) * 13, y + 17, 4.5f, i <= d.stage ? Art.RED : 0x552a1510);
        java.util.List<String> l = Intro.lines(a, say, 17.5f, w - 24);
        float size = l.size() > 1 ? Math.max(12.5f, 17.5f * (w - 24) / a.width(say, 17.5f)) : 17.5f;
        a.text(say, x + w / 2, y + 38, size, ink, 0, false, false);
        g.loose(T.optString(d.stage == Drill.SEE ? "go" : "back"), 8, top, 116, 42, false, false, () -> { shown = null; d.jump(d.stage == Drill.SEE ? Drill.CALM : Drill.SEE); g.drill(true); });
        g.loose(T.optString("out"), !up && star() ? 8 : vw - 88, !up && star() ? 54 : top, !up && star() ? 116 : 80, 42, false, false, this::back);
    }
    /** O polegar que mostra: a ponta do dedo no botão, ou no pino. */
    private void thumb(Drill.Pose p, int side, float al) {
        if (p == null || p.off >= 1) return;
        float[] b = g.board.pads[p.l], e = g.board.pads[p.to];
        float k = (float) p.k, out = side == 1 ? 1 : -1, z = p.down ? 1.25f : 1.34f, r = Math.min(b[2], 44) * 0.8f * (float) Math.min(1, p.turn / 0.6);
        double q = p.arc > 0 ? (Moons.start(p.arc) - 1) * Math.PI / 2 + Moons.way(p.arc) * p.turn : 0, turn = Math.toRadians(side == 1 ? -36 : 36);
        float x = b[0] + (e[0] - b[0]) * k + (float) (Thumbs.dx(p.dir, side) * p.drag * 58 + Math.cos(q) * r) + out * (float) p.off * 34;
        float y = b[1] + (e[1] - b[1]) * k + (float) (Thumbs.dy(p.dir) * p.drag * 58 + Math.sin(q) * r) + (p.down ? 4 : 12) + (float) p.off * 40;
        a.turn("THUMB", (float) (x - Math.sin(turn) * 34 * z), (float) (y + Math.cos(turn) * 34 * z), 110 * z, 56 * z, (float) Math.toDegrees(turn) - 90, 0, (int) (255 * al * (1 - p.off)));
    }
    /** O celular desenhado, girado em radianos. */
    private void phone(float x, float y, double turn) {
        a.c.save(); a.c.translate(x, y); a.c.rotate((float) Math.toDegrees(turn));
        a.rect(-49, -27, 98, 54, 0xff140806); a.rect(-46, -24, 92, 48, 0xffffe6b0); a.rect(-34, -19, 68, 38, 0xff3a6ea8); a.circle(40, 0, 3, 0xff140806);
        a.spr("GEM1", -14, -12, 28, 21);
        a.c.restore();
    }

    /* ---------------------------------------------- lista e fim */

    static final float UP_W = 412, UP_H = 638, LIST_H = 740;
    boolean card() { return done != null; }
    void draw(float vw) { if (done != null) card(vw); else list(vw); }
    private void list(float vw) {
        Stall f = new Stall(g, a, vw, T.optString("title"), from == Game.Screen.MENU ? T.optJSONArray("menu").optString(0) : null, 860);
        int cols = f.tall ? 2 : 4, n = 0;
        for (int i = 0; i < lessons.length(); i++) if (here(lessons.optJSONObject(i))) n++;
        float gap = 7, x = f.x, y = f.y + 20, cw = (f.w - (cols - 1) * gap) / cols, ch = Math.min(84, (f.h - 20 + gap) / ((n + cols - 1) / cols) - gap);
        String about = T.optString("about");
        a.text(about, x + f.w / 2, f.y + 6, Math.min(14.5f, 14.5f * f.w / a.width(about, 14.5f)), Art.CREAM, 0, false, true);
        int k = 0;
        for (int i = 0; i < lessons.length(); i++) {
            final JSONObject l = lessons.optJSONObject(i);
            if (!here(l)) continue;
            float bx = x + k % cols * (cw + gap), by = y + k / cols * (ch + gap);
            k++;
            g.loose(null, bx, by, cw, ch, false, false, () -> start(l));
            boolean low = ch < 72;                          // com as duas da câmera são quatro fileiras: as linhas se juntam
            boolean ok = seen("li." + l.optString("id"));
            String en = l.optString("en");
            a.text(a.fit(l.optString("name"), 16, cw - (ok ? 34 : 16)), bx + 9, by + (low ? 13 : 16), 16, Art.RED, -1, false, false);
            if (ok) a.spr("STAR_ON", bx + cw - 23, by + 6, 17, 17);
            java.util.List<String> t = Intro.lines(a, l.optString("what"), 12.5f, cw - 16);
            if (!en.isEmpty()) a.text(en, bx + 9, by + (low ? 27.5f : 33), 12.5f, 0xff14376e, -1, false, false);
            for (int j = 0; j < Math.min(3, t.size()); j++) a.text(t.get(j), bx + 9, by + (low ? en.isEmpty() ? 29 : 41 : en.isEmpty() ? 34 : 49) + j * (low ? 12.5f : 14), 12.5f, Art.INK, -1, false, false);
        }
        f.rail(g, vw);
    }
    private void card(float vw) {
        boolean up = g.upright();
        float w = up ? UP_W : 520, h = g.has(done.optString("key")) ? 280 : 206, x = (vw - w) / 2 + 18, in = w - 36, y = g.card(w, h, T.optString("learned"));
        final JSONObject l = done;
        String en = l.optString("en");
        a.text(l.optString("name") + (en.isEmpty() ? "" : " (" + en + ")"), vw / 2, y + 62, 20, 0xff14376e, 0, false, false);
        float ty = y + 88;
        for (String s : Intro.lines(a, l.optString("end"), 15.5f, in)) { a.text(s, vw / 2, ty, 15.5f, Art.INK, 0, false, false); ty += 18; }
        final String key = l.optString("key"), name = T.optJSONObject("keys").optString(key);
        if (g.has(key)) {
            boolean on = g.isOn(key);
            g.button(null, x, y + 132, in, 50, false, false, () -> g.turn(key, !g.isOn(key)));
            a.text(name, x + 12, y + 149, 16, Art.INK, -1, false, false);
            a.text(T.optJSONObject("where").optString(l.optString("group")), x + 12, y + 168, 12, 0xcc2a1510, -1, false, false);
            a.rect(x + in - 88, y + 143, 78, 28, on ? Art.RED : 0x332a1510);
            a.text(T.optString(on ? "on" : "off"), x + in - 49, y + 157, 14, on ? Art.CREAM : Art.INK, 0, false, false);
        }
        JSONObject next = null;
        for (int i = 0, k = -1; i < lessons.length(); i++) { if (lessons.optJSONObject(i) == l) k = i; else if (k >= 0 && next == null && !lessons.optJSONObject(i).has("open")) next = lessons.optJSONObject(i); }
        boolean end = from == Game.Screen.END;
        final JSONObject to = end ? null : next;
        float by = y + h - 64, third = up ? 104 : 118;
        g.button(T.optString("again"), x, by, third, 44, false, false, () -> start(l));
        g.button(T.optString(end ? "close" : "all"), x + third + 8, by, third, 44, to == null, false, this::back);
        if (to != null) g.button(up ? T.optString("next").split(":")[0] : T.optString("next").replace("@", to.optString("name")), x + 2 * third + 16, by, in - 2 * third - 16, 44, true, true, () -> start(to));
    }
}
