package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** O Início (#192): as contas de Home iguais às de web/js/home.js, pelo roteiro de tests/home_test.mjs. */
final class HomeCheck {
    static void same(File f) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(f.toPath()), "UTF-8"));
        JSONArray a = o.getJSONArray("faces"), b = o.getJSONArray("picks");
        for (int i = 0; i < a.length(); i++) {
            JSONArray r = a.getJSONArray(i);
            Check.must(Home.faceOf(r.getString(0), r.getString(1), r.getInt(2)) == r.getInt(3), "capa diferente da web: " + r);
        }
        for (int i = 0; i < b.length(); i++) {
            JSONArray r = b.getJSONArray(i);
            int[] got = Home.resume(list(r.getJSONArray(0)), list(r.getJSONArray(1)));
            Check.must(got[0] == r.getInt(2) && got[1] == r.getInt(3), "Continuar diferente da web: " + r);
        }
        JSONArray t = o.getJSONArray("tabs");
        for (int i = 0; i < t.length(); i++) {
            JSONArray r = t.getJSONArray(i), k = r.getJSONArray(0), want = r.getJSONArray(2);
            List<String[]> cats = new ArrayList<>();
            for (int j = 0; j < k.length(); j++) cats.add(new String[] {k.getJSONArray(j).getString(0), k.getJSONArray(j).getString(1), k.getJSONArray(j).getInt(2) == 1 ? "1" : ""});
            List<String[]> got = Steps.groups(cats, r.getString(1));
            Check.must(got.size() == want.length() && Steps.chosen(cats, r.getString(1)) == r.getInt(3), "grupo diferente da web: " + r);
            for (int j = 0; j < got.size(); j++) Check.must(got.get(j)[0].equals(want.getJSONArray(j).getString(0)) && got.get(j)[1].equals(want.getJSONArray(j).getString(1)), "parte " + j + " do grupo: " + r);
        }
        List<float[]> row = java.util.Arrays.asList(new float[] {0, 0, 10, 10}, new float[] {20, 0, 10, 10}, new float[] {40, 0, 10, 10}, new float[] {18, 30, 10, 10});
        Check.must(Steps.near(row, 0, 1, 0) == 1 && Steps.near(row, 1, 1, 0) == 2 && Steps.near(row, 2, 1, 0) == 2 && Steps.near(row, 1, 0, 1) == 3 && Steps.near(row, 3, 0, -1) == 1 && Steps.near(row, 0, -1, 0) == 0, "o controle anda diferente da web");
        System.out.println("  ok   início: Continuar e capas iguais às da web");
    }
    private static List<String> list(JSONArray a) { List<String> l = new ArrayList<>(); for (int i = 0; i < a.length(); i++) l.add(a.optString(i)); return l; }
}
