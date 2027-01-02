package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Guitarra no braço (#169): Arm igual ao da web, notícia por notícia. O roteiro sai de tests/arm_test.mjs. */
final class ArmCheck {
    private static boolean same(double a, double b) { return Math.abs(a - b) < 1e-6; }
    private static boolean near(Object a, Object b) {
        if (!(b instanceof JSONArray)) return b instanceof Number ? same(((Number) a).doubleValue(), ((Number) b).doubleValue()) : String.valueOf(a).equals(String.valueOf(b));
        for (int i = 0; i < ((JSONArray) b).length(); i++) if (!near(((JSONArray) a).get(i), ((JSONArray) b).get(i))) return false;
        return ((JSONArray) a).length() == ((JSONArray) b).length();
    }
    static void run(File script) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        double wide = o.getDouble("wide");
        int n = 0, moves = 0;
        for (Object x : o.getJSONArray("all")) {
            JSONArray a = (JSONArray) x;
            Arm arm = new Arm(a.getInt(0), Arm.Known.of(a.optJSONObject(1)));
            for (Object y : a.getJSONArray(2)) {
                JSONArray s = (JSONArray) y, q = s.optJSONArray(2), want = s.getJSONArray(3), bands = s.optJSONArray(4);
                double[][] p = q == null ? null : new double[21][2];
                if (p != null) for (int i = 0; i < 21; i++) for (int j = 0; j < 2; j++) p[i][j] = q.getJSONArray(i).getDouble(j);
                final List<double[]> got = new ArrayList<>();
                arm.see(s.getDouble(0), s.getInt(1), p, wide, new Hands.Out() { public void event(double t, int held) { got.add(new double[] {t, held}); } public void star() { throw new AssertionError("no braço não há gesto de Star Power"); } });
                String at = "braço, passo " + n;
                Check.must(got.size() == want.length() && (arm.known != null) == (s.getInt(5) == 1), at + ": " + got.size() + " mudanças, eram " + want);
                for (int i = 0; i < got.size(); i++) Check.must(same(got.get(i)[0], want.getJSONArray(i).getDouble(0)) && got.get(i)[1] == want.getJSONArray(i).getInt(1), at + ": mudança " + i);
                for (int i = 0; i < 2; i++) Check.must(arm.side[i].plays == (s.getJSONArray(6).getInt(i) == 1), at + ": qual mão toca");
                double[] size = new double[1];
                double[][] b = arm.bands(wide, size);
                Check.must((b == null) == (bands == null), at + ": cores");
                if (b != null) { Check.must(b.length == bands.getJSONArray(0).length() && same(size[0], bands.getDouble(1)), at + ": tamanho das cores"); for (int i = 0; i < b.length; i++) for (int j = 0; j < 2; j++) Check.must(same(b[i][j], bands.getJSONArray(0).getJSONArray(i).getDouble(j)), at + ": cor " + i); }
                n++; moves += got.size();
            }
        }
        int taught = 0;
        for (Object x : o.getJSONArray("lessons")) {         // a aula dos dedos
            JSONArray a = (JSONArray) x, steps = a.getJSONArray(0);
            JSONObject want = a.getJSONObject(1);
            Lesson l = new Lesson(50);
            for (int i = 0; i < steps.length(); i++) {
                JSONArray s = steps.getJSONArray(i), q = s.optJSONArray(2);
                double[][] p = q == null ? null : new double[21][2];
                if (p != null) for (int k = 0; k < 21; k++) for (int j = 0; j < 2; j++) p[k][j] = q.getJSONArray(k).getDouble(j);
                Check.must(l.put(s.getDouble(0), s.getInt(1), p, wide) == s.getBoolean(3) && l.step == s.getInt(4) && l.weak == s.getInt(5), "aula " + taught + ", passo " + i);
            }
            JSONObject got = l.known.json();
            for (String k : want.keySet()) Check.must(near(got.get(k), want.get(k)), "aula " + taught + ", " + k + ": " + got.get(k) + " x " + want.get(k));
            Check.must(Arm.Known.of(got).json().similar(got), "a aula guardada volta igual");
            taught++;
        }
        System.out.println("  ok   aula dos dedos: " + taught + " iguais às da web");
        System.out.println("  ok   guitarra no braço: " + n + " leituras e " + moves + " mudanças iguais às da web");
    }
}
