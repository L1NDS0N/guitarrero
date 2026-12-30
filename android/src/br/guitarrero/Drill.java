package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONObject;

/** O treino dos gestos (#148): uma lição por recurso, em três etapas: veja, com calma (o relógio espera na nota) e no tempo.
 *  Contas puras, iguais às de web/js/drill.js, conferidas por tests/drill_test.mjs. Quem julga é a Rules de sempre; aqui se diz o que deu errado. */
final class Drill {
    static final int LANES = 4, SEE = 0, CALM = 1, TEMPO = 2, OVER = 3;
    private static final int FROM = 900, READ = 2300, REST = 900, LATE = 260, SWAY = 450, STAR = 1900;      // iguais aos da web
    private static final double[] PACE = {0.55, 0.7, 1};

    /** O que um polegar faz, em ms da esteira. */
    static final class Stroke { int side, l, to = -1, dir, moon, arc; double from, till, a, b; }
    static final class Pose { int l, to, dir, moon, arc; boolean down; double k, off, drag, turn; }
    /** Notas que valem juntas. */
    static final class Group { Rules.Note a, b; int st; double sway; String miss; }

    final JSONObject T, lesson, why;
    private final String way;
    private final Rules.Events on;
    int stage, slow, group, skip, done;
    double clock, badAt = -1e9, now, wait, rest, starAt;
    String bad = "";
    boolean ok, arrived;
    Rules play;
    Library.Chart chart;
    final double[] curl = new double[2];
    private java.util.List<Stroke> moves;
    private java.util.List<Group> groups;
    private final double[] press = new double[LANES];
    private int mv;

    /** way: "app" ou "pad", para a frase do aparelho. */
    Drill(JSONObject T, JSONObject lesson, String way, Rules.Events on) { this.T = T; this.lesson = lesson; this.way = way; this.on = on; why = T.optJSONObject("why"); begin(); }
    int stages() { return lesson.has("run") ? 3 : 2; }
    boolean over() { return stage == OVER; }
    private boolean act(String s) { return lesson.optString("act").equals(s); }

    private static String kind(JSONArray n) { return n == null || n.length() < 4 ? "" : n.optString(3); }
    private static boolean linked(JSONArray n) { String k = kind(n); return k.equals("h") || k.equals("p") || k.equals("s"); }
    /** Põe nas notas o gesto que já vem escrito na lição: [ms, sus, máscara, gesto, a, b]; na lua, mais a volta de cada polegar (Moons). */
    private static void mark(Rules.Note[] notes, java.util.List<JSONArray> list) {
        for (int i = 0; i < notes.length; i++) {
            Rules.Note n = notes[i];
            JSONArray x = list.get(i);
            String k = kind(x);
            n.worth = linked(x) || i + 1 < notes.length && kind(list.get(i + 1)).equals("p") ? 1 : Integer.bitCount(n.mask);
            if (k.equals("d")) n.pull = new int[] {x.optInt(4), x.optInt(5)};
            if (k.equals("m")) { n.moon = x.optInt(4); n.till = n.ms + x.optInt(5); n.turn = new int[] {x.optJSONArray(6).optInt(0), x.optJSONArray(6).optInt(1)}; }
            if (linked(x)) { n.from = notes[i - 1]; n.from.to = n; if (!k.equals("s")) n.tie = k.equals("h") ? Thumbs.HAMMER : Thumbs.PULL; }
        }
    }
    private static Stroke put(java.util.List<Stroke> l, int lane, double from, double till) { Stroke s = new Stroke(); s.side = Thumbs.side(lane, LANES); s.l = lane; s.from = from; s.till = till; l.add(s); return s; }
    static java.util.List<Stroke> strokes(Rules.Note[] notes) {
        java.util.List<Stroke> out = new java.util.ArrayList<>();
        for (Rules.Note n : notes) {
            if (n.from != null && n.tie != Thumbs.HAMMER) continue;
            Rules.Note b = n.to;
            if (b != null && b.tie == Thumbs.PULL) { put(out, Thumbs.source(b), n.ms, b.ms); put(out, Thumbs.lane(b), n.ms, b.ms + Math.max(b.sus, 420)); }
            else if (b != null && b.tie == Thumbs.HAMMER) put(out, Thumbs.lane(n), n.ms, b.ms + Math.max(b.sus, 260));
            else if (b != null) { Stroke s = put(out, Thumbs.lane(n), n.ms, b.ms + Math.max(b.sus, 260)); s.to = Thumbs.lane(b); s.a = n.ms; s.b = b.ms; }
            else for (int l = 0; l < LANES; l++) if ((n.mask >> l & 1) != 0) {
                int dir = n.pull == null ? 0 : n.pull[Thumbs.side(l, LANES)];
                Stroke s = put(out, l, n.ms, n.ms + (n.moon > 0 ? n.moon == 2 ? 1180 : 780 : dir > 0 ? 460 : Math.max(n.sus, 180)));
                s.dir = dir; s.moon = n.moon; s.arc = n.moon > 0 ? n.turn[Thumbs.side(l, LANES)] : 0;
            }
        }
        return out;
    }
    private static double go(Stroke s, double t, double a, double b) { return (t - s.from - a) / b; }
    private static double unit(double v) { return Math.min(1, Math.max(0, v)); }
    /** Onde está o polegar daquele lado; off: de 0, na nota, a 1, longe dela. */
    static Pose pose(java.util.List<Stroke> list, int side, double t) {
        Stroke s = null;
        for (Stroke x : list) if (x.side == side && t < x.till + 320 && (s == null || t > s.till && x.from - t < 420)) s = x;
        if (s == null || s.from - t > 1500) return null;
        Pose p = new Pose();
        p.l = s.l; p.to = s.to >= 0 ? s.to : s.l; p.k = s.to < 0 ? 0 : Thumbs.bend((t - s.a) / (s.b - s.a)); p.down = t >= s.from && t < s.till;
        p.off = t < s.from ? Math.min(1, (s.from - t) / 420) : t < s.till ? 0 : Math.min(1, (t - s.till) / 320);
        p.dir = s.dir; p.drag = s.dir > 0 ? unit(go(s, t, 110, 240)) : 0; p.moon = s.moon; p.arc = s.arc; p.turn = s.moon > 0 ? unit(go(s, t, 120, s.moon == 2 ? 1000 : 600)) * s.moon * Math.PI : 0;
        return p;
    }

    /** A frase de agora. */
    String says() {
        if (over()) return T.optString("learned");
        if (rest > 0 && ok) return T.optString("good");
        if (stage == TEMPO) return lesson.optString("tempo");
        JSONArray l = lesson.has(way) ? lesson.optJSONArray(way) : lesson.optJSONArray("do");
        int n = play.notes.length + skip, i = Math.max(0, play.notes.length - 1) + skip;
        for (int k = play.notes.length - 1; k >= 0; k--) if (play.notes[k].st % 3 == 0) i = k + skip;
        return lesson.has("last") && i == n - 1 ? lesson.optString("last") : l.optString(Math.min(i, l.length() - 1));
    }
    /** De novo desde a etapa pedida. */
    void jump(int to) { stage = to; slow = group = 0; bad = ""; begin(); }

    private void begin() {
        JSONArray all = stage == TEMPO ? lesson.optJSONArray("run") : stage == SEE && lesson.has("see") ? lesson.optJSONArray("see") : lesson.optJSONArray("one");
        int first = 0;                                      // com calma, recomeça no grupo que não saiu
        if (stage == CALM) for (int g = 0; g < group; g++) do first++; while (linked(all.optJSONArray(first)));
        skip = first;
        int back = first > 0 ? all.optJSONArray(first).optInt(0) - all.optJSONArray(0).optInt(0) : 0, beat = T.optInt("beat");
        java.util.List<JSONArray> list = new java.util.ArrayList<>();
        for (int i = first; i < all.length(); i++) list.add(all.optJSONArray(i));
        Rules.Note[] notes = new Rules.Note[list.size()];
        for (int i = 0; i < notes.length; i++) notes[i] = new Rules.Note(list.get(i).optInt(0) - back, list.get(i).optInt(1), 0, list.get(i).optInt(2));
        int end = notes.length == 0 ? 4000 : notes[notes.length - 1].ms + notes[notes.length - 1].sus;
        chart = new Library.Chart();
        chart.beats = new int[(end + beat - 1) / beat + 24];
        chart.bar = new boolean[chart.beats.length];
        for (int i = 0; i < chart.beats.length; i++) { chart.beats[i] = i * beat; chart.bar[i] = i % 4 == 0; }
        mark(notes, list);
        play = new Rules(notes, 2, LANES, false, null, on);
        if (act("star")) play.sp = Rules.SP_MAX;
        moves = strokes(notes);
        groups = new java.util.ArrayList<>();
        for (Rules.Note n : notes) if (n.from == null) { Group g = new Group(); g.a = n; g.b = n.to; groups.add(g); }
        now = FROM; wait = rest = 0; ok = false; curl[0] = curl[1] = 0;
        java.util.Arrays.fill(press, -1e9); mv = done = 0; arrived = false; starAt = 0;
    }
    /** A nota que segura o relógio, na etapa com calma. */
    Rules.Note gate() {
        if (stage != CALM || rest > 0) return null;
        for (Rules.Note n : play.notes) if (n.st % 3 == 0 && !n.cut) return now >= n.ms ? n : null;
        return null;
    }
    private boolean holds(Rules.Note n) { for (Rules.Note h : play.hold) if (h == n) return true; return false; }
    private Group swaying() { if (act("sway")) for (Group g : groups) if (g.a.st == 1 && holds(g.a)) return g; return null; }

    /** Os polegares desenhados: na demonstração e enquanto o relógio espera. */
    Pose hand(int side) {
        if (stage == SEE) return pose(moves, side, now);
        Rules.Note n = gate();
        if (n == null || act("star")) return null;
        double len = 500;
        for (Stroke m : moves) if (m.from >= n.ms - 1 || m.till >= n.ms) len = Math.max(len, (m.from >= n.ms - 1 ? m.till : Math.min(m.till, n.ms + 420)) - n.ms);
        len += 260;
        return pose(moves, side, n.ms - 240 + wait % (len + 240));
    }
    /** O celular desenhado: {quanto balança, para onde inclina}, ou nada. */
    double[] phone() {
        double t = stage == SEE ? now : clock;
        if (act("star")) return play.spOn || rest > 0 ? null : new double[] {stage != SEE || t > STAR - 1000 ? 1 : 0, 0};
        return act("sway") && (stage == SEE || stage == CALM && swaying() != null) ? new double[] {0, stage == SEE ? lean() : Math.sin(t / 330)} : null;
    }
    private double lean() { Rules.Note n = play.notes[0]; return now > n.ms + 200 && now < n.ms + n.sus ? Math.sin((now - n.ms - 200) / 190) : 0; }

    /** Um quadro: dt em ms de verdade; held, down e swipes como em Rules.step; lean: a ondulação, de -1 a 1; star: pediu o fogo azul. */
    void tick(double dt, int held, int down, int swipes, double lean, boolean star) {
        dt = Math.min(50, dt);
        clock += dt;
        if (over()) return;
        if (rest > 0) {                                     // entre uma tentativa e outra: ler a frase
            if ((rest -= dt) > 0) return;
            rest = 0;
            if (ok) { stage = stage == CALM && !lesson.has("run") || stage == TEMPO ? OVER : stage + 1; group = 0; bad = ""; if (over()) return; }
            begin();
            return;
        }
        Rules p = play;
        Rules.Note gate = gate();
        Group hold = stage == CALM ? swaying() : null;
        boolean stuck = gate != null || hold != null && hold.sway < SWAY && now >= hold.a.ms + 700 || stage == CALM && act("star") && !p.spOn && now >= STAR;
        wait = gate != null ? wait + dt : 0;
        double to = now + (stuck ? 0 : dt * (stage == SEE ? PACE[0] : Math.max(0.7, PACE[stage] - slow * 0.15)));
        if (stage == CALM && !stuck) for (Rules.Note n : p.notes) if (n.st == 0 && !n.cut && n.ms > now) to = Math.min(to, n.ms);
        if (stage == SEE) {
            int[] s = show(now, to);
            held = s[0]; down = s[1]; swipes = s[2]; lean = act("sway") ? lean() : 0; star = now < STAR && to >= STAR;
        }
        now = to;
        for (int l = 0; l < LANES; l++) if ((down >> l & 1) != 0) { press[l] = to; mv &= ~(15 << Thumbs.side(l, LANES) * 4 | Thumbs.spin(Thumbs.side(l, LANES), 15)); }
        mv |= swipes;
        arrived |= p.glide != null && p.glide.tie == 0 && (swipes >> 12 & p.glide.mask) != 0;
        Rules.Note armed = p.armed, glide = p.glide;
        p.step(to, held, down, swipes);
        p.bend = lean; p.rock = 500;
        if (star && act("star") && p.star()) starAt = to;
        judge(dt, held, down, lean, armed);
        if (p.glide != glide) arrived = false;
        end();
    }
    /** O que a demonstração aperta de um momento a outro. */
    private int[] show(double was, double at) {
        int held = 0, down = 0, swipes = 0;
        for (Stroke s : moves) {
            if (at < s.from || at >= s.till) continue;
            boolean there = s.to >= 0 && Thumbs.bend((at - s.a) / (s.b - s.a)) > 0.9;
            int l = there ? s.to : s.l;
            held |= 1 << l;
            if (was < s.from) down |= 1 << s.l;
            if (l != s.l && !(Thumbs.bend((was - s.a) / (s.b - s.a)) > 0.9)) swipes |= 1 << 12 + l;
            if (s.dir > 0 && go(s, was, 110, 240) < 0.92 && go(s, at, 110, 240) >= 0.92) swipes |= 1 << s.side * 4 + s.dir - 1;
            if (s.moon > 0) {
                double b = s.moon == 2 ? 1000 : 600;
                curl[s.side] = unit(go(s, at, 120, b)) * s.moon * Math.PI * Moons.way(s.arc);
                if (go(s, was, 120, b) < 0.92 && go(s, at, 120, b) >= 0.92) swipes |= Thumbs.spin(s.side, Moons.way(s.arc) > 0 ? s.moon : s.moon << 2);
            }
        }
        return new int[] {held | down, down, swipes};
    }

    private void tell(String s) { bad = s; badAt = clock; }
    /** Este grupo não saiu. */
    private void fail(Group g, String s) {
        if (g.st != 0) return;
        g.st = 2;
        if (stage == SEE) return;
        tell(s);
        if (stage == CALM) { group += groups.indexOf(g); ok = false; rest = READ; }
    }
    private String w(String k) { return why.optString(k); }
    private void judge(double dt, int held, int down, double lean, Rules.Note armed) {
        Rules p = play;
        int in = Rules.WINDOW;
        for (Group g : groups) {
            if (g.st != 0) continue;
            Rules.Note a = g.a, b = g.b;
            if (g.miss != null) {                           // apertou tarde, ou não apertou
                if (now > a.ms + in + LATE) fail(g, g.miss); else if ((down & a.mask) != 0) fail(g, w("late"));
                continue;
            }
            if (a.st == 2) {
                if (armed == a) { fail(g, slip(a, held)); continue; }
                boolean hit = false, soon = false, astray = false;
                for (int l = 0; l < LANES; l++) {
                    if ((a.mask >> l & 1) != 0) { hit |= press[l] > a.ms - in - 60; soon |= press[l] > a.ms - 700 && press[l] < a.ms - in; }
                    else astray |= Math.abs(press[l] - a.ms) <= in + 60;
                }
                if (hit) fail(g, w("one")); else if (soon) fail(g, w("early")); else if (astray) fail(g, w("other"));
                else g.miss = w(b != null && b.tie == Thumbs.PULL ? "both" : b != null ? "hold" : Integer.bitCount(a.mask) > 1 ? "both" : "press");
                continue;
            }
            if (act("sway") && a.st == 1) {
                if (holds(a)) { if (Math.abs(lean) > 0.4) g.sway += dt; }
                else if (g.sway >= SWAY) good(g); else fail(g, w(now < a.ms + a.sus - 60 ? "swayCut" : "swayNone"));
                continue;
            }
            if (a.st != 1) continue;
            if (b == null) { good(g); continue; }
            if (b.st == 1) { if (b.sus == 0 || now >= b.ms + b.sus || !holds(b)) good(g); continue; }
            boolean src = (held >> Thumbs.source(b) & 1) != 0, other = (held & b.mask) != 0;
            double hit = press[Thumbs.lane(b)];
            if (b.cut) fail(g, w(b.tie == Thumbs.HAMMER ? "hammerCut" : b.tie == Thumbs.PULL ? src ? "pullWrong" : other ? "pullEarly" : "pullBoth" : arrived ? "slideEnd" : "slideCut"));
            else if (stage == CALM && b.tie == Thumbs.HAMMER && !src) fail(g, w("hammerCut"));       // na partida, perto da hora, soltar já não custa nada; aqui se aprende a segurar
            else if (b.st == 2) fail(g, w(b.tie == Thumbs.HAMMER ? hit > a.ms && hit < b.ms ? "hammerEarly" : "hammerMiss" : b.tie == Thumbs.PULL ? "pullMiss" : "slideMiss"));
        }
        Rules.Note n = gate();
        if (n != null && down != 0 && (down & n.mask) == 0 && n.from == null) tell(T.optString("wrong"));
    }
    /** Apertou, e o gesto não veio. */
    private String slip(Rules.Note n, int held) {
        for (int s = 0; n.moon > 0 && s < 2; s++) if (n.turn[s] > 0) {
            boolean cw = Moons.way(n.turn[s]) > 0;
            if ((mv & Thumbs.spin(s, cw ? 12 : 3)) != 0 && (mv & Thumbs.spin(s, cw ? 3 : 12)) == 0) return w("moonWay");
        }
        if (n.moon > 0) return w(now <= n.till ? "moonCut" : "moonLate");
        for (int s = 0; s < 2; s++) {
            int d = n.pull[s], did = mv >> s * 4 & 15;
            if (d == 0 || (did >> d - 1 & 1) != 0) continue;
            int x = Thumbs.dx(d, s);
            if (did != 0) return w("dragWay").replace("@", T.optJSONArray("ways").optString(x < 0 ? 0 : x > 0 ? 1 : Thumbs.dy(d) < 0 ? 2 : 3));
            for (int l = 0; l < LANES; l++) if (((n.mask & held) >> l & 1) != 0 && Thumbs.side(l, LANES) == s) return w("dragLate");
            return w("dragNone");
        }
        return w("dragLate");
    }
    private void good(Group g) {
        g.st = 1; done++;
        int need = lesson.optInt("need");
        if (stage == TEMPO) tell(T.optString("count").replace("@", "" + Math.min(done, need)).replace("#", "" + need)); else bad = "";
    }
    private void end() {
        if (rest > 0) return;
        if (act("star")) { if (play.spOn && now >= starAt + 1500) { ok = true; rest = REST; } return; }
        for (Group g : groups) if (g.st == 0) return;
        if (now < play.notes[play.notes.length - 1].ms + (stage == SEE ? 900 : 300)) return;
        ok = stage != TEMPO || done >= lesson.optInt("need");
        rest = ok ? REST : READ;
        if (!ok) { slow = Math.min(2, slow + 1); tell(T.optString("slow")); }
    }

    /* ---------------------------------------------- convite do resultado */

    static final int MANY = 3;
    /** Quantas vezes a pessoa errou o gesto desta lição numa partida. */
    static int stumbles(Rules.Note[] notes, String id) {
        int k = 0;
        for (Rules.Note n : notes) if (n.st == 2) {
            String s = n.from != null ? n.from.st != 1 ? "" : n.tie == Thumbs.HAMMER ? "hammer" : n.tie == Thumbs.PULL ? "pull" : "slide" : n.moon > 0 ? Moons.twin(n) ? "twin" : n.moon == 1 ? "half" : "full" : n.pull != null && !n.soft ? "arrows" : "";
            if (s.equals(id)) k++;
        }
        return k;
    }
    interface Switch { boolean on(String key); }
    /** A lição a oferecer: a de mais erros, com três ou mais, que ainda não foi oferecida nem está desligada. */
    static JSONObject advise(Rules.Note[] notes, JSONArray lessons, java.util.Collection<String> told, Switch on) {
        JSONObject best = null;
        int most = MANY - 1;
        for (int i = 0; i < lessons.length(); i++) {
            JSONObject l = lessons.optJSONObject(i);
            int k = stumbles(notes, l.optString("id"));
            if (k > most && !told.contains(l.optString("id")) && on.on(l.optString("key"))) { best = l; most = k; }
        }
        return best;
    }
}
