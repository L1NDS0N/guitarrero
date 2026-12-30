package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** A câmera do quintal: as contas e a cena iguais às da web (tests/lens_test.mjs), e a partida, que não muda em nada com ela. */
final class LensCheck {
    static void run(File script) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        JSONArray l = o.getJSONArray("shots"), s = o.getJSONArray("scene");
        for (int i = 0; i < l.length(); i++) {
            JSONArray c = l.getJSONArray(i), looks = c.getJSONArray(5);
            int[] beats = Library.ints(c.getJSONArray(0));
            boolean[] bar = new boolean[beats.length];
            for (int b : Library.ints(c.getJSONArray(1))) if (b < bar.length) bar[b] = true;
            int[][] solos = new int[c.getJSONArray(2).length()][];
            for (int k = 0; k < solos.length; k++) solos[k] = Library.ints(c.getJSONArray(2).getJSONArray(k));
            long[][] leads = new long[c.getJSONArray(3).length()][];
            for (int k = 0; k < leads.length; k++) leads[k] = new long[] {c.getJSONArray(3).getJSONArray(k).getLong(0), c.getJSONArray(3).getJSONArray(k).getLong(1)};
            int[][] climax = new int[c.getJSONArray(6).length()][];
            for (int k = 0; k < climax.length; k++) climax[k] = Library.ints(c.getJSONArray(6).getJSONArray(k));
            long[][] got = Lens.shots(beats, bar, solos, leads, climax);
            JSONArray out = new JSONArray();
            for (long[] v : got) out.put(new JSONArray().put(v[0]).put(v[1]).put(v[2]));
            Check.must(out.toString().equals(c.getJSONArray(4).toString()), "planos: " + out + " e na web " + c.getJSONArray(4));
            for (int k = 0; k < looks.length(); k++) Check.must(Lens.reach(got, looks.getJSONArray(k).getDouble(0)) == looks.getJSONArray(k).getInt(1) && Lens.gaze(got, looks.getJSONArray(k).getDouble(0)) == looks.getJSONArray(k).getInt(2), "o quanto perto, e de quê, em " + looks.getJSONArray(k));
        }
        new Check.Phone(800, new HashMap<>(), null, true);  // carrega a cena; nenhum quadro ainda
        for (int k = 0; k < s.length(); k++) {
            JSONArray q = s.getJSONArray(k);
            if (q.getInt(0) >= 0) Cena.lead(q.getInt(0), 1);
            Cena.closeup(q.getInt(1)); Cena.gaze(q.getInt(4));
            for (int i = 0; i < 12; i++) Cena.draw(1, 3, (k * 12 + i) * 131, 4, 0);
            int n = Cena.list(), at = Cena.vtx_at();
            long sum = 0;
            for (int i = 0; i < n * 4; i++) sum += Math.round(Cena.M.getFloat(at + i * 32) * 8) * 3L + Math.round(Cena.M.getFloat(at + i * 32 + 4) * 8);
            Check.must(n == q.getInt(2) && sum == q.getLong(3), "quadro " + k + " diferente do da web: " + n + " " + sum + " x " + q);
        }
        System.out.println("  ok   câmera: " + l.length() + " músicas e " + s.length() + " quadros iguais aos da web");
    }

    /** O céu, a primeira figura da lista, vai de beira a beira: a largura dele diz a lente. */
    private static float zoom(float vw) { int v = Cena.vtx_at(); return (Cena.M.getFloat(v + 32) - Cena.M.getFloat(v)) / (512 + (Math.round(vw * 683 / 640) - 512) / 2 * 2); }

    /** A mesma partida com a câmera, sem ela e em Menos movimento: mesmo placar, e a esteira no mesmo lugar; fotos no meio do solo. */
    static void play() throws Exception {
        String[][] all = {{"640", "frevo-do-saci", "guitarra"}, {"800", "frevo-do-saci", "guitarra"}, {"800", "coco-do-lobisomem", "baixo"}};
        for (String[] a : all) {
            float vw = Float.parseFloat(a[0]);
            long[] end = new long[3];
            for (int k = 0; k < 3; k++) {
                Map<String, String> prefs = new HashMap<>(Map.of("diff", "2", "cam", k == 1 ? "0" : "1", "calm", k == 2 ? "1" : "0", "part/" + a[1], a[2]));
                Check.Phone p = new Check.Phone(vw, prefs, null, true);
                p.step(16);
                p.g.auto = true;
                p.g.open(a[1], 2, 4, 1);
                p.until(() -> p.g.screen == Game.Screen.PLAY && p.snd.on && p.snd.pos > 3000, 16, "abrir");
                Check.must(p.g.song.playing().equals(a[2]), "tocando " + p.g.song.playing());
                long[] shot = p.g.views[0];
                String name = "camera-" + a[2] + "-" + new String[] {"solo", "sem", "calmo"}[k] + "-" + a[0];
                float most = 0;
                while (p.snd.pos < shot[1] + 3000) {
                    double at = p.snd.pos;
                    p.step(16);
                    if (at < shot[0]) Check.must(zoom(vw) == 1, "a câmera andou antes da virada: " + at);
                    most = Math.max(most, zoom(vw));
                    if (k == 0 && at < shot[0] + 1200 && at + 16 >= shot[0] + 1200) p.shot(name + "-indo");
                    if (at < shot[0] + 3500 && at + 16 >= shot[0] + 3500) p.shot(name);
                }
                Check.must(k == 0 ? Math.abs(most - 1.25f) < 0.001f : most == 1, name + ": lente em " + most);
                Check.must(zoom(vw) == 1, "a câmera não abriu de volta");
                Check.must(p.g.rules.misses == 0, "a câmera custou nota");
                end[k] = p.g.rules.score * 1000L + p.g.rules.hits;
            }
            Check.must(end[0] == end[1] && end[0] == end[2], "o placar mudou com a câmera");
        }
        System.out.println("  ok   câmera: chega perto na virada, abre depois do solo, parada em Opções e em Menos movimento; o placar é o mesmo");
    }

    /** Os planos escolhidos em Opções e a fogueira antes do refrão, na mesma partida: a lente certa, o olhar certo e o mesmo placar da câmera parada. */
    static void plans() throws Exception {
        String[] name = {"parada", "automatica", "musico", "fogueira"};
        long[] end = new long[4];
        for (int k = 0; k < 4; k++) {
            Check.Phone p = new Check.Phone(800, new HashMap<>(Map.of("diff", "2", "cam", "" + k)), null, true);
            p.step(16);
            p.g.auto = true;
            p.g.open("frevo-do-saci", 2, 4, 1);
            p.until(() -> p.g.screen == Game.Screen.PLAY && p.snd.on && p.snd.pos > 3000, 16, "abrir");
            Library.Chart c = p.g.chart;
            long[][] views = Lens.shots(c.beats, c.bar, new int[0][], new long[0][], new int[][] {{12000, 20000}});      // as músicas dos testes não têm refrão marcado
            Check.must(views.length == 1 && views[0][2] == 1, "a fogueira antes do refrão");
            p.g.views = views;
            while (p.snd.pos < views[0][1] - 300) p.step(16);
            float z = zoom(800), x = Cena.M.getFloat(Cena.vtx_at()) / (1 - z);        // o ponto da tela que não anda
            Check.must(k == 0 ? z == 1 : Math.abs(z - 1.25f) < 0.001f, name[k] + ": lente em " + z);
            Check.must(k == 0 || (k == 2 ? x < 320 : Math.abs(x - 427) < 3), name[k] + ": olhou para " + x);
            p.shot("camera-plano-" + name[k]);
            while (p.snd.pos < views[0][1] + 3000) p.step(16);
            Check.must(k > 1 ? zoom(800) > 1.24f : zoom(800) == 1, name[k] + ": depois do refrão, lente em " + zoom(800));
            Check.must(p.g.rules.misses == 0, "a câmera custou nota");
            end[k] = p.g.rules.score * 1000L + p.g.rules.hits;
        }
        for (long e : end) Check.must(e == end[0], "o placar mudou com o plano");
        System.out.println("  ok   câmera: parada, automática com a fogueira antes do refrão, no músico e na fogueira; o placar é o mesmo");
    }
}
