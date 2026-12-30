package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Luas do manche e do toque, e os fogos: o mesmo roteiro da web (tests/moons_test.mjs), uma partida com o controle na mão e outra com os polegares. */
final class MoonsCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }

    static void run(File script, File charts) throws Exception {
        JSONObject both = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        JSONArray all = both.getJSONArray("runs");
        int won = 0;
        for (int s = 0; s < all.length(); s++) {
            JSONObject o = all.getJSONObject(s), c = new JSONObject(new String(Files.readAllBytes(new File(charts, o.getString("song")).toPath()), "UTF-8"));
            int diff = o.getInt("diff"), lanes = o.getInt("lanes");
            JSONArray b = c.getJSONArray("beats"), r = c.getJSONArray("bars"), steps = o.getJSONArray("steps"), want = o.getJSONArray("want");
            int[] beats = new int[b.length()]; boolean[] bar = new boolean[beats.length];
            for (int i = 0; i < beats.length; i++) beats[i] = b.getInt(i);
            for (int i = 0; i < r.length(); i++) bar[r.getInt(i)] = true;
            Library.Chart chart = new Library.Chart();
            chart.notes = c.getJSONArray("notes");
            Rules.Note[] notes = chart.notes(diff, lanes);
            Rules p = new Rules(notes, diff, lanes, false, null, new Quiet());
            Moons m = new Moons(notes, beats, bar, lanes, null);
            JSONArray list = new JSONArray();
            for (Moons.Moon x : m.list) list.put(new JSONArray(new int[] {x.n.ms, x.kind}));
            must(list.toString().equals(o.getJSONArray("list").toString()), "luas escolhidas em " + o.getString("song") + ": " + list + " x " + o.getJSONArray("list"));
            for (int i = 0, k = 0; i < steps.length(); i++) {
                JSONArray q = steps.getJSONArray(i);
                double t = q.getDouble(0);
                p.step(t, q.getInt(1), q.getInt(1));
                m.on = q.getInt(5) == 1; m.turn(q.getInt(2), q.getDouble(3), q.getDouble(4)); m.step(t);
                if (k >= want.length() || want.getJSONArray(k).getInt(0) != i) continue;
                JSONArray w = want.getJSONArray(k++);
                double[] got = {i, m.i, m.count, m.spun(), m.part(), m.busy(t) ? 1 : 0, m.hand() != null ? 1 : 0, m.of(notes[Math.min(notes.length - 1, p.first + 1)])};
                for (int j = 0; j < got.length; j++) must(Math.abs(got[j] - w.getDouble(j)) < 1e-6, o.getString("song") + " passo " + i + " campo " + j + ": " + got[j] + " x " + w.getDouble(j));
            }
            must(m.count == o.getInt("count"), "giros certos");
            won += m.count;
        }
        System.out.println("  ok   luas: escolhas iguais às da web em " + all.length() + " roteiros, com " + won + " giros certos");
        touch(both.getJSONArray("touch"), charts);
        String[] name = {"E", "Em", "F", "Eb", "A", "Bb7", "B", "N.C.", ""}; int[] semis = {0, 0, 1, -1, 5, -6, -5, 0, 0};
        for (int i = 0; i < name.length; i++) must(Chords.fromE(name[i]) == semis[i], "do mi até " + name[i] + ": " + Chords.fromE(name[i]));
    }
    static int[][] spans(JSONArray a) { int[][] o = new int[a.length()][]; for (int i = 0; i < o.length; i++) o[i] = new int[] {a.getJSONArray(i).getInt(0), a.getJSONArray(i).getInt(1)}; return o; }
    /** As luas que o toque ganha, nota por nota, e as partidas: placar, fogo, uivo, alavanca e quanto cada polegar já girou. */
    private static void touch(JSONArray all, File charts) throws Exception {
        int moons = 0;
        for (int s = 0; s < all.length(); s++) {
            JSONObject o = all.getJSONObject(s), c = new JSONObject(new String(Files.readAllBytes(new File(charts, o.getString("song")).toPath()), "UTF-8"));
            int diff = o.getInt("diff"), lanes = o.getInt("lanes");
            JSONArray b = c.getJSONArray("beats"), r = c.getJSONArray("bars"), list = o.getJSONArray("list"), steps = o.getJSONArray("steps"), want = o.getJSONArray("want");
            int[] beats = new int[b.length()]; boolean[] bar = new boolean[beats.length];
            for (int i = 0; i < beats.length; i++) beats[i] = b.getInt(i);
            for (int i = 0; i < r.length(); i++) bar[r.getInt(i)] = true;
            Library.Chart chart = new Library.Chart();
            chart.notes = c.getJSONArray("notes");
            Rules.Note[] notes = chart.notes(diff, lanes);
            Thumbs.dress(notes, lanes, diff, Thumbs.TOUCH | Thumbs.SPLIT | Thumbs.MOONS | Thumbs.NO_SLIDE | Thumbs.NO_TIE, beats, bar, null, o.isNull("climax") ? null : spans(o.getJSONArray("climax")));
            String at = o.getString("song") + ", dificuldade " + diff + ", " + lanes + " botões: ";
            for (int i = 0; i < notes.length; i++) {
                Rules.Note n = notes[i]; JSONArray w = list.getJSONArray(i);
                double[] got = {n.ms, n.mask, n.moon, MoonView.turn(n, 0), MoonView.turn(n, 1), n.moon > 0 ? n.till : 0};
                for (int j = 0; j < got.length; j++) must(Math.abs(got[j] - w.getDouble(j)) < 1e-6, at + "nota " + i + " campo " + j + ": " + got[j] + " x " + w.get(j));
                if (n.moon > 0) moons++;
            }
            Rules p = new Rules(notes, diff, lanes, false, null, new Quiet());
            p.sp = Rules.SP_MAX;
            Moons m = new Moons(notes, beats, bar, lanes, null);
            m.on = true;
            for (int i = 0, k = 0; i < steps.length(); i++) {
                JSONArray q = steps.getJSONArray(i);
                double t = q.getDouble(0);
                p.step(t, q.getInt(1), q.getInt(2), q.getInt(3));
                if (q.getInt(4) != 0) { p.sp = Rules.SP_MAX; p.star(); }
                m.curl(q.getDouble(5), q.getDouble(6)); m.step(t, p.spOn);
                if (k >= want.length() || want.getJSONArray(k).getInt(0) != i) { must(m.lit == 0 && m.lever == 0, at + "uivo ou alavanca fora de hora, passo " + i); continue; }
                JSONArray w = want.getJSONArray(k++);
                double[] got = {i, p.hits, p.misses, p.score, m.i, m.count, m.fire, m.lit, m.lever, m.half(0), m.half(1), m.near(t)};
                for (int j = 0; j < got.length; j++) must(Math.abs(got[j] - w.getDouble(j)) < 1e-6, at + "passo " + i + " campo " + j + ": " + got[j] + " x " + w.getDouble(j));
            }
        }
        System.out.println("  ok   luas no toque: as mesmas " + moons + " da web em " + all.length() + " partidas, com os fogos, os uivos e a alavanca na mesma hora");
    }
    /** No toque: uma música inteira com dois polegares, dando a volta em torno do botão, para o lado que a lua pede; quem não dá, ou dá só metade da cheia, ou gira ao contrário, perde a nota. */
    static void thumb() throws Exception {
        for (int c = 0; c < 7; c++) {                        // bad 0: tudo certo; 1: só aperta; 2: meia volta na cheia; 3: solta no meio; 4: ao contrário; 5 e 6: nos pinos, deitado e em pé, certo
            int bad = c > 4 ? 0 : c;
            Check.Phone p = c < 5 ? new Check.Phone(800, new HashMap<>(Map.of("diff", "2", "lanes", "4")), null, bad == 0) : UprightCheck.phone(c == 5 ? 800 : 440, c == 5 ? 360 : 978, new HashMap<>(Map.of("diff", "2", "lanes", "4", "pins", "1")));
            p.step(16);
            p.g.open("na-gruta-do-rei-da-montanha", 2, 4, 1);
            p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
            Rules r = p.g.rules;
            for (Rules.Note n : r.notes) { n.to = n.from = null; n.tie = 0; }      // só as luas; os slides e as ligadas têm o seu teste (GlideCheck)
            Moons m = p.g.board.moons;
            must(m.touch && m.list.size() == 3 && m.list.get(0).kind == Moons.HALF, "luas no toque: " + m.list.size());
            Rules.Note big = m.list.get(0).n; big.moon = Moons.FULL; m.list.set(0, new Moons.Moon(big, Moons.FULL));      // a música da casa, no Difícil, só tem meias: a cheia entra aqui, onde ela cabe
            float[][] pads = p.g.board.pads;
            double[][] hold = new double[4][];              // por pista: quando soltar, começo e tamanho da volta, e a volta
            int next = 0, shots = 0;
            while (p.g.screen == Game.Screen.PLAY && (bad == 0 || m.list.get(0).n.st % 3 == 0)) {
                for (; next < r.notes.length && r.notes[next].ms <= p.snd.pos; next++) {
                    Rules.Note n = r.notes[next];
                    double at = p.snd.pos, turn = n.moon == 0 || bad == 1 ? 0 : n.moon == Moons.FULL && bad != 2 ? 330 : 150, time = n.moon == Moons.FULL ? 650 : 420;
                    for (int l = 0; l < 4; l++) if ((n.mask >> l & 1) != 0) {
                        if (hold[l] != null) p.g.touch(l, 0, 0, 2);
                        p.g.touch(l, pads[l][0], pads[l][1], 0);
                        int side = Thumbs.side(l, 4), to = n.pull == null ? 0 : n.pull[side];      // as setas do caminho
                        for (int d = 12; to != 0 && d <= 36; d += 12) p.g.touch(l, pads[l][0] + Thumbs.dx(to, side) * d, pads[l][1] + Thumbs.dy(to) * d, 1);
                        hold[l] = new double[] {at + (n.moon == 0 ? Math.max(60, n.sus - 60) : bad == 3 ? time / 3 : Math.max(time + 60, n.sus - 60)), at, turn * (bad == 4 ? -1 : 1), time, MoonView.turn(n, side)};
                    }
                }
                for (int l = 0; l < 4; l++) if (hold[l] != null) {
                    double k = Math.min(1, (p.snd.pos - hold[l][1]) / hold[l][3]);
                    if (hold[l][0] <= p.snd.pos) { p.g.touch(l, 0, 0, 2); hold[l] = null; }
                    else if (hold[l][2] != 0) { int t = (int) hold[l][4]; double a = (Moons.start(t) - 1) * Math.PI / 2 + Math.toRadians(hold[l][2] * k) * Moons.way(t); p.g.touch(l, pads[l][0] + (float) Math.cos(a) * 38, pads[l][1] + (float) Math.sin(a) * 38, 1); }
                }
                if (bad == 0 && m.next() != null && p.snd.pos > m.next().n.ms - 300 + shots * 350 && shots < 3) { p.shot((c == 6 ? "em-pe-lua-" : c == 5 ? "pinos-lua-" : "lua-toque-") + shots); shots++; }
                p.step(16);
            }
            if (bad == 0) {
                must(m.count == 3 && r.misses == 0 && r.hits == r.notes.length, "luas com o polegar: " + m.count + " de 3, " + r.hits + "/" + r.notes.length + ", " + r.misses + " erros");
                must(p.snd.bar.equals(java.util.Arrays.asList(1, 2, 1, 2, 1, 2)) && java.util.Collections.frequency(p.snd.fx, "uivo") == p.snd.fx.stream().filter("taca-lobisomem"::equals).count() * 2 && p.snd.fx.stream().filter(x -> x.startsWith("taca-")).count() == 3, "alavanca " + p.snd.bar + ", uivos em " + p.snd.fx);
                java.util.List<Integer> rung = new java.util.ArrayList<>(p.snd.gestures); rung.retainAll(java.util.Arrays.asList(Gesto.HALF, Gesto.FULL));
                must(rung.equals(java.util.Arrays.asList(Gesto.FULL, Gesto.HALF, Gesto.HALF)) && p.snd.turned >= 3 && !p.snd.gestures.contains(0) && p.snd.gestures.size() > 3, "o som dos gestos: " + p.snd.gestures + ", " + p.snd.turned);
            } else must(m.list.get(0).n.st == 2 && r.misses == 1 && p.snd.bar.equals(java.util.Arrays.asList(1, 3)), "sem a volta a nota tinha de se perder, caso " + bad + ": " + m.list.get(0).n.st + ", " + r.misses + ", " + p.snd.bar);
        }
        System.out.println("  ok   luas no toque: três voltas com o polegar numa música inteira, com o uivo e a alavanca; sem a volta, a nota se perde");
    }
    private static final class Quiet implements Rules.Events {
        public void hit() { } public void miss() { } public void star() { } public void say(String s) { } public void phrase(String k) { } public void cast(String p) { }
    }

    /** Toca com o controle: gira na meia-lua, deixa passar a segunda, e as duas valem a mesma coisa no placar. */
    static void screens() throws Exception {
        for (String calm : new String[] {"0", "1"}) for (int vw : new int[] {640, 800, 440}) {
            Map<String, String> prefs = new HashMap<>(Map.of("calm", calm));
            Check.high = vw == 440 ? 978 : 360;                // 440: em pé
            Check.Phone p = new Check.Phone(vw, prefs, null, true);
            Check.high = 360;
            p.step(16);
            p.g.pad(0, true); p.g.pad(0, false); p.g.stick();
            p.g.open("baiao-do-quintal", 0, 5, 1);
            p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
            p.until(() -> p.snd.on, 16, "entrada");
            Rules r = p.g.rules;
            Moons m = p.g.board.moons;
            must(m.list.size() == 4 && m.list.get(3).kind == Moons.FULL, "luas da música: " + m.list.size());
            String tag = "lua-" + vw + (calm.equals("1") ? "-parada" : "");
            int next = 0, shots = 0;
            while (p.g.screen == Game.Screen.PLAY && r.now < m.list.get(3).n.ms + 1500) {
                double t = r.now;
                while (next < r.notes.length && r.notes[next].ms <= p.snd.pos) {
                    for (int l = 0; l < 5; l++) if ((r.notes[next].mask >> l & 1) != 0) p.g.pad(new int[] {0, 1, 2, 3, 4}[l], true);
                    next++;
                }
                Moons.Moon w = m.next();
                if (w != null && m.i != 1 && t > w.n.ms + 60) {     // a segunda, de propósito, passa sem giro
                    double a = Math.min(1, (t - w.n.ms - 60) / 420) * Math.PI * 2 * (w.kind == Moons.FULL ? 1 : 0.5);
                    p.g.stick(0, (float) Math.sin(a), (float) -Math.cos(a));
                } else p.g.stick(0, 0, 0);
                p.step(16);
                for (int b = 0; b < 5; b++) p.g.pad(b, false);
                if (shots == 0 && w != null && w.n.ms - r.now < 330) { p.shot(tag + "-vem"); shots++; }
                if (shots == 1 && m.hand() != null && m.part() > 0.5) { p.shot(tag + "-giro"); shots++; }
                if (shots == 2 && m.count == 1 && r.now - m.wonAt > 120) { p.shot(tag + "-valeu"); shots++; }
                if (shots == 3 && m.i == 3 && m.hand() != null && m.part() > 0.6) { p.shot(tag + "-cheia"); shots++; }
            }
            must(shots == 4 && m.count == 3 && m.i == 4, tag + ": " + m.count + " valeram, " + m.i + " passaram, " + shots + " fotos");
            must(r.misses == 0, tag + ": a lua custou " + r.misses + " notas");
            p.g.touch(0, 40, 200, 0); p.step(16);
            must(!m.on, "no toque, as luas somem");
        }
        System.out.println("  ok   luas: meia e cheia no controle, a que passa não custa nada, e no toque elas somem");
    }
}
