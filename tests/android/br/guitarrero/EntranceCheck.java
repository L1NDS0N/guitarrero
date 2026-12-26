package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.Random;
import org.json.JSONArray;
import org.json.JSONObject;

/** Largada: o mesmo roteiro da web (tests/entrance_test.mjs) e o relógio com um tocador que demora a soar. */
final class EntranceCheck {
    static void run(File script) throws Exception {
        JSONArray all = new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.getJSONObject(i);
            Entrance e = new Entrance(null, null);
            e.open(o.getInt("kind"), o.getInt("first"), Board.ahead(o.getInt("diff"), (float) o.getDouble("speed")), 2000);
            Check.must(Math.abs(e.clear - o.getDouble("clear")) < 0.01 && Math.abs(e.pre - o.getInt("pre")) <= 1, "largada " + i + ": livre em " + e.clear + ", entrada de " + e.pre + " ms; na web, " + o.get("clear") + " e " + o.get("pre"));
            JSONArray seen = o.getJSONArray("seen");
            for (int k = 0; k < seen.length(); k++) {
                JSONArray w = seen.getJSONArray(k);
                double now = w.getDouble(0);
                e.skipped = w.isNull(1) || now < w.getDouble(1) ? Double.NaN : w.getDouble(1);
                e.at(now);
                double[] got = {e.plaza, e.open, e.fall, e.dark};
                for (int j = 0; j < 4; j++) Check.must(Math.abs(got[j] - w.getDouble(2 + j)) < 0.01, "largada " + i + " em " + now + ", campo " + j + ": " + got[j] + " x " + w.get(2 + j));
                Check.must(e.words == w.getBoolean(6) && e.countAt(now) == w.getInt(7), "largada " + i + " em " + now + ": contador " + e.countAt(now) + " x " + w.get(7));
            }
        }
        System.out.println("  ok   largada: igual à da web em " + all.length() + " casos; " + clock());
    }

    /** late: quanto o tocador demora a andar; known: quanto o jogo contava com isso. Quadros de 60 por segundo. */
    private static String clock() {
        double worst = 0;
        for (int late : new int[] {0, 20, 60, 90, 120, 200, 260}) for (int known : new int[] {80, late}) for (int step : new int[] {1, 23}) for (int seed = 0; seed < 40; seed++) {
            Random r = new Random(seed);
            Clock c = new Clock();
            long t = 5000;
            c.start(-known, t);
            double was = -known, music = 0;
            while (t < 9000) {
                int dt = 14 + r.nextInt(6);
                t += dt;
                music = Math.max(0, t - 5000 - late);
                c.read((int) (Math.floor(music / step) * step), t);
                double leap = Math.abs(c.at(t) - was - dt);
                was = c.at(t);
                worst = Math.max(worst, leap);
                Check.must(leap <= 5, "largada: o som saiu " + late + " ms depois, e o relógio saltou " + Math.round(leap) + " ms de um quadro para o outro");
            }
            Check.must(!c.launching() && Math.abs(was - music) <= 25, "largada: no fim, o relógio ficou a " + Math.round(was - music) + " ms do som");
            Check.must(Math.abs(known - c.slid - late) <= 25, "largada: o atraso era " + late + " e o jogo mediu " + Math.round(known - c.slid));
        }
        // Aparelho que já começa 950 ms adiante, e a posição velha que o tocador ainda diz logo depois de voltar ao começo
        for (int known : new int[] {80, -950}) {
            Clock c = new Clock();
            long t = 5000;
            int jumps = 0;
            c.start(-known, t);
            double was = -known;
            while (t < 9000) {
                t += 16;
                c.read(t < 5080 ? 30000 : (int) (t - 5000 + 950), t);
                if (Math.abs(c.at(t) - was - 16) > 5) jumps++;
                was = c.at(t);
            }
            Check.must(jumps == (known == 80 ? 1 : 0) && Math.abs(was - (t - 5000 + 950)) <= 25 && Math.abs(known - c.slid + 950) <= 25, "largada adiantada, contando com " + known + ": " + jumps + " saltos, no fim em " + was);
        }
        return "som até 260 ms atrasado, relógio sem saltos (no máximo " + Math.round(worst) + " ms num quadro)";
    }
}
