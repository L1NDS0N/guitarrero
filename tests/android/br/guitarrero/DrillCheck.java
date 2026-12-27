package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import org.json.JSONArray;
import org.json.JSONObject;

/** O treino dos gestos (#148): contas iguais às da web, lições tocadas com o dedo nas três telas, e os caminhos de ida e volta. */
final class DrillCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }
    private static final Rules.Events NONE = new Rules.Events() { public void hit() { } public void miss() { } public void star() { } public void say(String s) { } public void phrase(String s) { } public void cast(String s) { } };

    static JSONObject lesson(JSONObject T, String id) {
        for (int i = 0; i < T.optJSONArray("lessons").length(); i++) if (T.optJSONArray("lessons").optJSONObject(i).optString("id").equals(id)) return T.optJSONArray("lessons").optJSONObject(i);
        throw new AssertionError(id);
    }
    static void rules(File script) throws Exception {
        JSONObject T = new JSONObject(Library.text(new java.io.FileInputStream(new File(Check.assets, "treino.json"))));
        JSONArray all = new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        int steps = 0;
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.getJSONObject(i);
            Drill d = new Drill(T, lesson(T, o.getString("id")), "touch", NONE);
            if (o.getInt("from") > 0) d.jump(o.getInt("from"));
            JSONArray s = o.getJSONArray("steps"), want = o.getJSONArray("want");
            for (int k = 0; k < s.length(); k++, steps++) {
                JSONArray a = s.getJSONArray(k);
                d.tick(a.getDouble(0), a.getInt(1), a.getInt(2), a.getInt(3), a.getDouble(4), a.getInt(5) != 0);
                if (k % 7 != 0) continue;
                JSONArray w = want.getJSONArray(k / 7);
                String at = o.getString("id") + " roteiro " + i + " passo " + k + ": ";
                double[] got = {d.stage, d.now, d.wait, d.rest, d.done, d.group, d.slow, d.play.hits, d.play.misses};
                for (int j = 0; j < got.length; j++) must(Math.abs(got[j] - w.getDouble(j)) < 1e-6, at + "campo " + j + ": " + got[j] + " x " + w.get(j));
                must(d.says().equals(w.getString(9)) && d.bad.equals(w.getString(10)), at + d.says() + " / " + d.bad + " x " + w.get(9) + " / " + w.get(10));
                for (int h = 0; h < 2; h++) {
                    Drill.Pose p = d.hand(h);
                    JSONArray q = w.getJSONArray(11).optJSONArray(h);
                    must((p == null) == (q == null), at + "polegar " + h);
                    if (p == null) continue;
                    double[] v = {p.l, p.to, p.k, p.down ? 1 : 0, p.off, p.dir, p.drag, p.turn};
                    for (int j = 0; j < v.length; j++) must(Math.abs(v[j] - q.getDouble(j)) < 1e-6, at + "polegar " + h + " campo " + j + ": " + v[j] + " x " + q.get(j));
                }
                double[] f = d.phone();
                JSONArray q = w.optJSONArray(12);
                must((f == null) == (q == null) && (f == null || Math.abs(f[0] - q.getDouble(0)) + Math.abs(f[1] - q.getDouble(1)) < 1e-6), at + "celular");
                must(Math.abs(d.curl[0] - w.getDouble(13)) + Math.abs(d.curl[1] - w.getDouble(14)) < 1e-6, at + "volta");
            }
        }
        System.out.println("  ok   treino: igual ao da web em " + all.length() + " roteiros, " + steps + " quadros");
    }
}
