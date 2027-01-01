package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Repete o roteiro de tests/silaba_test.mjs: as mesmas sílabas, nas mesmas horas. */
final class SilabaCheck {
    static void run(File f) throws Exception {
        JSONArray all = new JSONArray(new String(Files.readAllBytes(f.toPath()), "UTF-8"));
        int n = 0;
        for (int s = 0; s < all.length(); s++) {
            JSONObject o = all.getJSONObject(s);
            JSONArray l = o.getJSONArray("lines"), m = o.getJSONArray("melody"), rows = o.getJSONArray("rows");
            List<Lyrics.Line> lines = new ArrayList<>();
            for (int i = 0; i < l.length(); i++) { JSONArray x = l.getJSONArray(i); lines.add(new Lyrics.Line(x.getLong(0), x.getLong(1), x.getString(2))); }
            int[][] melody = new int[m.length()][];
            for (int i = 0; i < melody.length; i++) { JSONArray x = m.getJSONArray(i); melody[i] = new int[] {x.getInt(0), x.getInt(1), x.getInt(2)}; }
            int[][][] got = Silaba.light(lines, melody);
            for (int i = 0; i < got.length; i++) {
                String want = rows.isNull(i) ? "null" : rows.getJSONArray(i).toString(), have = got[i] == null ? "null" : java.util.Arrays.deepToString(got[i]).replace(" ", "");
                if (!want.equals(have)) throw new AssertionError("verso " + lines.get(i).text + ": web " + want + ", Android " + have);
                JSONArray lit = o.getJSONArray("lit").getJSONArray(i);
                for (int k = 0; k < lit.length(); k++) {
                    JSONArray x = lit.getJSONArray(k);
                    if (Silaba.lit(got[i], x.getInt(0), false) != x.getInt(1) || Silaba.lit(got[i], x.getInt(0), true) != x.getInt(2)) throw new AssertionError("acesa em " + x);
                    n++;
                }
            }
        }
        System.out.println("  ok   sílabas: iguais à web em " + n + " instantes");
    }
}
