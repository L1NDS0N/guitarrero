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
        System.out.println("  ok   início: Continuar e capas iguais às da web");
    }
    private static List<String> list(JSONArray a) { List<String> l = new ArrayList<>(); for (int i = 0; i < a.length(); i++) l.add(a.optString(i)); return l; }
}
