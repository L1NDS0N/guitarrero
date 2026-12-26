package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Estatísticas, conquistas, metas e suvenires: o mesmo roteiro da web (tests/life_test.mjs). */
final class LifeCheck {
    private static String str(int[][] g) { return new JSONArray(g).toString(); }
    static void run(File script) throws Exception {
        JSONObject all = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        JSONArray s = all.getJSONArray("sums"), steps = all.getJSONArray("steps");
        for (int i = 0; i < s.length(); i++) {
            JSONArray n = s.getJSONObject(i).getJSONArray("notes");
            JSONObject w = s.getJSONObject(i).getJSONObject("want");
            Rules.Note[] notes = new Rules.Note[n.length()];
            for (int k = 0; k < notes.length; k++) { JSONArray x = n.getJSONArray(k); notes[k] = new Rules.Note(x.getInt(0), 0, 0, x.getInt(1)); notes[k].st = x.getInt(2); notes[k].off = x.getInt(3); }
            Life.Sum g = new Life.Sum(notes, s.getJSONObject(i).getInt("lanes"));
            String hard = w.isNull("hard") ? "null" : w.getJSONObject("hard").getInt("a") + " " + w.getJSONObject("hard").getInt("b") + " " + w.getJSONObject("hard").getInt("pct");
            Check.must(g.hits == w.getInt("hits") && g.seen == w.getInt("seen") && g.early == w.getInt("early") && g.just == w.getInt("just") && g.late == w.getInt("late") && g.off == w.getInt("off")
                && str(g.lane).equals(w.getJSONArray("lane").toString()) && str(g.parts).equals(w.getJSONArray("parts").toString()) && hard.equals(g.hard == null ? "null" : g.hard[0] + " " + g.hard[1] + " " + g.hard[2]), "resumo " + i);
        }
        Prize.Table t = new Prize.Table(new String(Files.readAllBytes(new File("shared/vida.json").toPath()), "UTF-8"));
        Life l = new Life();
        Prize p = new Prize();
        List<Life.Past> last = new ArrayList<>();
        int bad = 0;
        for (int i = 0; i < steps.length(); i++) {
            JSONObject o = steps.getJSONObject(i);
            if (o.has("bad")) { Check.must(Life.read(o.getString("bad")).toString().equals(new Life().toString()), "vida estragada"); bad++; continue; }
            JSONObject j = o.getJSONObject("m"), w = o.getJSONObject("want");
            int today = o.getInt("today");
            Life.Match m = new Life.Match();
            m.id = j.getString("id"); m.title = j.getString("title"); m.part = j.getString("part"); m.diff = j.getInt("diff"); m.lanes = j.getInt("lanes"); m.day = j.getInt("day"); m.ms = j.getInt("ms"); m.all = j.getInt("all"); m.best = j.getInt("best"); m.done = j.getBoolean("done");
            m.sum = new Life.Sum(new Rules.Note[0], 5); m.sum.hits = j.getInt("hits"); m.sum.seen = j.getInt("seen");
            for (int k = 0; k < 6; k++) { m.sum.lane[k][0] = j.getJSONArray("lane").getJSONArray(k).getInt(0); m.sum.lane[k][1] = j.getJSONArray("lane").getJSONArray(k).getInt(1); }
            l.record(m);
            Life.push(last, Life.past(new JSONArray().put(o.getJSONArray("last")).toString()).get(0));
            Prize.News n = p.earn(l, t, today);
            boolean wore = p.wear(t, o.getString("wear"));
            List<String> got = new ArrayList<>(), met = new ArrayList<>();
            for (Prize.Mark x : n.got) got.add(x.id);
            for (Prize.Mark x : n.met) met.add(x.id);
            Check.must(l.toString().equals(w.getString("life")), "vida " + i + ":\n" + l + "\n" + w.getString("life"));
            Check.must(p.toString().equals(w.getString("prize")), "prêmios " + i + ":\n" + p + "\n" + w.getString("prize"));
            int[] mean = {l.mean(0), l.mean(1), l.mean(2), l.mean(3)}, trend = l.trend(today);
            String rest = new JSONArray(got) + "" + new JSONArray(met) + new JSONArray(n.made) + wore + p.whole(t) + p.loose(t) + new JSONArray(mean) + new JSONArray(l.curve(today, 14)) + (trend == null ? "null" : new JSONArray(trend).toString()) + new JSONArray(l.lesson(last));
            String want = w.getJSONArray("got") + "" + w.getJSONArray("met") + w.getJSONArray("made") + w.getBoolean("wore") + w.getInt("whole") + w.getInt("loose") + w.getJSONArray("mean") + w.getJSONArray("curve") + (w.isNull("trend") ? "null" : w.getJSONArray("trend").toString()) + w.getJSONArray("lesson");
            Check.must(rest.equals(want), "partida " + i + ":\n" + rest + "\n" + want);
        }
        Check.must(Life.read(l.toString()).toString().equals(l.toString()) && Prize.read(p.toString()).toString().equals(p.toString()), "guardar e reabrir");
        Check.must(Life.text(last).equals(all.getString("last")), "histórico");
        Check.must(bad == 3, "estragadas");
        System.out.println("  ok   vida: " + s.length() + " resumos e " + steps.length() + " partidas guardadas iguais à web, letra por letra");
    }
}
