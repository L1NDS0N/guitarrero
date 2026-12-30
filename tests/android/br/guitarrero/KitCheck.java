package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Esteira de bateria: os roteiros da web (tests/kit_test.mjs), e uma música inteira com os polegares, com as fotos. */
final class KitCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }
    private static final class Quiet implements Rules.Events {
        public void hit() { } public void miss() { } public void star() { } public void say(String s) { } public void phrase(String k) { } public void cast(String p) { }
    }

    static void run(File script, File out) throws Exception {
        JSONObject all = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8")), chart = all.getJSONObject("chart");
        JSONArray runs = all.getJSONArray("runs");
        for (int r = 0; r < runs.length(); r++) {
            JSONObject o = runs.getJSONObject(r);
            int d = o.getInt("diff");
            Rules.Note[] n = Kit.notes(chart.getJSONArray("notes"), d);
            if (o.getBoolean("touch")) Kit.hands(n);
            JSONArray m = o.getJSONArray("masks"), steps = o.getJSONArray("steps"), want = o.getJSONArray("want");
            must(m.length() == n.length, "notas da bateria");
            for (int i = 0; i < n.length; i++) must(n[i].mask == m.getInt(i) && n[i].sus == 0, "peças da nota " + i + " na dificuldade " + d + ": " + n[i].mask + " x " + m.getInt(i));
            Kit.Strike strike = new Kit.Strike(Kit.notes(chart.getJSONArray("notes"), d));
            Rules p = new Rules(n, d, Kit.LANES, false, null, new Quiet());
            for (int i = 0; i < steps.length(); i++) {
                JSONArray q = steps.getJSONArray(i);
                p.step(q.getDouble(0), q.getInt(1), q.getInt(2));
                if (q.getInt(3) == 1) p.star();
                strike.step(q.getDouble(0), p.notes, p.hits);
                must((strike.held ? 1 : 0) + 2 * strike.bend == o.getJSONArray("fx").getInt(i), "efeito da bateria, roteiro " + r + ", passo " + i);
                if (i % 40 != 39) continue;
                JSONArray w = want.getJSONArray(i / 40);
                double[] got = {p.hits, p.misses, p.combo, p.score, p.rock, p.sp, p.mult()};
                for (int j = 0; j < got.length; j++) must(Math.abs(got[j] - w.getDouble(j)) < 1e-6, "roteiro " + r + " passo " + i + " campo " + j + ": " + got[j] + " x " + w.getDouble(j));
            }
        }
        System.out.println("  ok   bateria: peças e placar iguais aos da web em " + runs.length() + " roteiros");
        screens(chart, new File(out, "bateria"));
    }

    private static void screens(JSONObject chart, File dir) throws Exception {
        new File(dir, "charts").mkdirs();
        JSONArray l = chart.getJSONArray("notes"), sum = new JSONArray();
        for (int d = 0; d < 4; d++) sum.put(l.getJSONArray(d).length());
        chart.put("chords", new JSONArray("[[2000,\"Am\"],[10500,\"F\"],[19000,\"C\"],[27500,\"G\"]]")).put("lyrics", new JSONArray());
        chart.put("parts", new JSONObject().put("bateria", new JSONObject().put("notes", l)));
        Files.write(new File(dir, "charts/x.json").toPath(), chart.toString().getBytes("UTF-8"));
        Files.write(new File(dir, "x.mp3").toPath(), new byte[1]);
        JSONObject song = new JSONObject().put("id", "x").put("title", "Zabumba no Terreiro").put("artist", "Da casa").put("category", "t").put("chart", "charts/x.json").put("audio", "x.mp3").put("length_ms", 76000).put("notes", sum)
            .put("parts", new JSONObject().put("bateria", new JSONObject().put("notes", sum)));
        Files.write(new File(dir, "catalog.json").toPath(), new JSONObject().put("v", 1).put("lead_ms", 2000).put("categories", new JSONArray().put(new JSONObject().put("id", "t").put("name", "Teste"))).put("songs", new JSONArray().put(song)).toString().getBytes("UTF-8"));
        for (int vw : new int[] {640, 800, 440, 801}) {       // 440 é em pé; 801, deitado e tocando nos próprios alvos
            Map<String, String> prefs = new HashMap<>(Map.of("part/x", "bateria", "diff", "2", "lanes", "4", "pins", vw == 801 ? "1" : "0"));
            if (vw == 440) Check.high = 978;
            Check.Phone p = new Check.Phone(vw, prefs, dir, true);
            Check.high = 360;
            p.step(16);
            p.g.open("x", 2, 4, 0);
            p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
            p.until(() -> p.snd.on, 16, "entrada");
            Rules r = p.g.rules;
            must(r.kit && r.lanes == 5 && p.g.board.pads.length == 6 && p.g.board.moons.list.isEmpty(), "a bateria abre na esteira dela");
            float[][] pads = p.g.board.pads;
            double[] up = new double[6];
            int next = 0, shots = 0, open = 0, rolls = 0;
            boolean other = false;
            double[] when = {4400, 17040, 20330, 48900};
            while (p.g.screen == Game.Screen.PLAY && r.first < r.notes.length) {
                for (; next < r.notes.length && r.notes[next].ms <= p.snd.pos; next++) {
                    int m = r.notes[next].mask, kick = (m & 6) != 0 || (m & 24) == 0 && (other = !other) ? 5 : 0;      // o bumbo vai no polegar que está livre, e sozinho, ora num, ora no outro
                    for (int k = 0; k < 5; k++) if ((m >> k & 1) != 0) {
                        int b = k == 0 ? kick : k, id = pads[b][0] < vw / 2f ? 0 : 1;
                        p.g.touch(id, 0, 0, 2);
                        p.g.touch(id, pads[b][0], pads[b][1], 0);
                        up[id] = p.snd.pos + 70;
                    }
                }
                for (int id = 0; id < 2; id++) if (up[id] > 0 && up[id] <= p.snd.pos) { p.g.touch(id, 0, 0, 2); up[id] = 0; }
                p.step(16);
                if (p.snd.held) open++; if (p.snd.bend == 1) rolls++;
                if (r.now > 47000 && !r.spOn && shots == 3) p.g.key(Game.Key.STAR);
                if (shots < when.length && r.now > when[shots]) p.shot("bateria-" + vw + "-" + shots++);
            }
            must(r.hits == r.notes.length && r.misses == 0, "bateria com dois polegares: " + r.hits + " de " + r.notes.length + ", " + r.misses + " erros");
            must(open > 100 && rolls > 100, "os pedais abrem a cada acerto, e a virada os segura: " + open + " " + rolls);
            p.until(() -> p.g.screen == Game.Screen.END, 16, "acabar");
            p.step(16);
            must(prefs.containsKey("best2/x~0.bateria/2/5/pecas") && !prefs.containsKey("best2/x~0.bateria/2/4") && !prefs.containsKey("best2/x~0.bateria/2/5"), "recorde à parte: " + prefs.keySet());
            if (vw == 440 || vw == 801) continue;
            // Na lista, o botão das cordas passa por todas e volta às peças, sem mexer nas cordas dos outros instrumentos
            p.g.go(Game.Screen.SONGS); p.step(16); p.shot("bateria-lista-" + vw);
            StringBuilder seen = new StringBuilder();
            Check.on(p, p.g.song.title); Check.on(p, "Ajustes"); p.step(16); p.shot("bateria-ajustes-" + vw);
            for (String n : new String[] {"4", "5", "6", "2", "3", "Peças"}) { Check.on(p, n); seen.append(prefs.get("kit")).append(prefs.get("lanes")).append(' '); }
            must(seen.toString().equals("04 05 06 02 03 13 "), "volta das cordas: " + seen);
        }
        System.out.println("  ok   bateria: Difícil inteiro com dois polegares, recorde à parte, e a esteira comum a um toque");
    }
}
