package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Luas do manche: o mesmo roteiro da web (tests/moons_test.mjs) e uma partida com o controle na mão. */
final class MoonsCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }

    static void run(File script, File charts) throws Exception {
        JSONArray all = new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        int won = 0;
        for (int s = 0; s < all.length(); s++) {
            JSONObject o = all.getJSONObject(s), c = new JSONObject(new String(Files.readAllBytes(new File(charts, o.getString("song")).toPath()), "UTF-8"));
            int diff = o.getInt("diff"), lanes = o.getInt("lanes"), col = 3 + Board.idx(lanes);
            JSONArray b = c.getJSONArray("beats"), r = c.getJSONArray("bars"), d = c.getJSONArray("notes").getJSONArray(diff), steps = o.getJSONArray("steps"), want = o.getJSONArray("want");
            int[] beats = new int[b.length()]; boolean[] bar = new boolean[beats.length];
            for (int i = 0; i < beats.length; i++) beats[i] = b.getInt(i);
            for (int i = 0; i < r.length(); i++) bar[r.getInt(i)] = true;
            Rules.Note[] notes = new Rules.Note[d.length()];
            for (int i = 0; i < notes.length; i++) { JSONArray n = d.getJSONArray(i); notes[i] = new Rules.Note(n.getInt(0), n.getInt(1), n.getInt(2), n.getInt(col)); }
            Rules p = new Rules(notes, diff, lanes, false, null, new Quiet());
            Moons m = new Moons(notes, beats, bar);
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
