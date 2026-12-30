package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** O passo da turma e o solo vocal: o mesmo roteiro da web (tests/acts_test.mjs). */
final class ActsCheck {
    static void run(File script) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        JSONArray p = o.getJSONArray("paces"), l = o.getJSONArray("leads");
        for (int i = 0; i < p.length(); i++) Check.must(Acts.pace(Library.ints(p.getJSONArray(i).getJSONArray(0))) == p.getJSONArray(i).getInt(1), "passo da turma diferente do da web");
        for (int i = 0; i < l.length(); i++) {
            JSONArray c = l.getJSONArray(i), lines = c.getJSONArray(1), out = new JSONArray();
            List<Lyrics.Line> v = new ArrayList<>();
            for (int k = 0; k < lines.length(); k++) v.add(new Lyrics.Line(lines.getJSONArray(k).getLong(0), lines.getJSONArray(k).getLong(1), lines.getJSONArray(k).getString(2)));
            for (long[] s : Acts.vocals(null, c.getJSONArray(0), v)) out.put(new JSONArray().put(s[0]).put(s[1]));
            JSONArray voice = new JSONArray();
            for (long[] s : Acts.voices(null, v)) voice.put(new JSONArray().put(s[0]).put(s[1]));
            Check.must(voice.toString().equals(c.getJSONArray(3).toString()), "onde há voz: " + voice);
            Check.must(out.toString().equals(c.getJSONArray(2).toString()), "solo vocal: " + out + " e na web " + c.getJSONArray(2));
        }
        JSONArray jaws = o.getJSONArray("jaws");
        for (int i = 0; i < jaws.length(); i++) {
            JSONObject c = jaws.getJSONArray(i).getJSONObject(0).put("beats", new JSONArray()).put("bars", new JSONArray()).put("notes", new JSONArray());
            JSONArray at = jaws.getJSONArray(i).getJSONArray(1), want = jaws.getJSONArray(i).getJSONArray(2);
            Acts.Mouth m = Library.parse(c).mouth;
            for (int k = 0; k < at.length(); k++) Check.must(Acts.Mouth.gape(m, at.getDouble(k)) == want.getInt(k), "boca " + i + " em " + at.getDouble(k) + ": " + Acts.Mouth.gape(m, at.getDouble(k)) + " e na web " + want.getInt(k));
        }
        Check.must(Acts.vocals(new int[][] {{1, 2}}, new JSONArray(), new ArrayList<Lyrics.Line>())[0][1] == 2, "a marca das notas vale mais");
    }

    private static boolean in(int a, int b, double now) { return now >= a && now < b; }
    /** Na partida: o passo é o da música, o solo e o solo vocal chegam à cena na hora certa, e o robô não perde nada por isso. */
    static void play() throws Exception {
        Check.Phone p = new Check.Phone(800, new java.util.HashMap<>(java.util.Map.of("diff", "2", "calm", "1")), null, true);
        p.step(16);
        p.g.auto = true;
        p.g.open("baiao-do-quintal", 2, 4, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY && p.snd.on, 16, "abrir");
        p.g.leads = new long[][] {{8000, 16000}};
        p.g.sings = new long[][] {{4000, 5000}, {8500, 15000}};
        int[] solo = p.g.chart.solos[0];
        int pace = Acts.pace(p.g.chart.beats);
        Check.must(pace == 2, "126 por minuto em passos de " + pace);
        boolean one = false, two = false, three = false;
        while (p.g.screen == Game.Screen.PLAY && p.snd.pos < solo[1] + 1000) {
            double at = p.snd.pos;
            p.step(16);
            Yard y = p.g.yard;
            if (at > 100) Check.must(y.sing == Acts.in(p.g.sings, p.g.rules.now) && y.solo == in(solo[0], solo[1], p.g.rules.now) && y.lead == in(8000, 16000, p.g.rules.now), "momentos da cena em " + at);
            if (!one && at > 6000) { p.shot("turma-tocando"); one = true; }
            if (!two && at > 12000) { p.shot("turma-solo-vocal"); two = true; }
            if (!three && at > solo[0] + 3000) { p.shot("turma-solo"); three = true; }
        }
        Check.must(three && p.g.rules.misses == 0, "partida com solos: " + p.g.rules.misses + " erros");
        System.out.println("  ok   turma: passo da música, solo e solo vocal na cena");
    }
}
