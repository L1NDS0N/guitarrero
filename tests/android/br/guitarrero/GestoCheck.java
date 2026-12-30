package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import org.json.JSONArray;
import org.json.JSONObject;

/** O som dos gestos (Gesto.java) contra as contas da web, gravadas por tests/gesto_test.mjs. Quem percebe o gesto na partida é conferido em MoonsCheck, e a soma, em LiftCheck. */
final class GestoCheck {
    static void rules(File script) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        JSONArray x = o.getJSONArray("x"), cases = o.getJSONArray("cases");
        for (int c = 0; c < cases.length(); c++) {
            int kind = cases.getJSONObject(c).getInt("kind");
            JSONArray out = cases.getJSONObject(c).getJSONArray("out");
            Gesto.Sound g = new Gesto.Sound(o.getDouble("rate"));
            double worst = 0;
            for (int i = 0; i < x.length(); i++) {
                if (i == 6000) g.start(kind, 0.8);
                if (i == 20000) g.start(Gesto.HALF, 1);
                if (i >= 6000 && i % 400 == 0) g.turn(Math.min(1, (i - 6000) / 9000.0), i > 15000);
                if (i == 30000) g.cut();
                g.step(x.getDouble(i));
                if (i % 7 == 0) worst = Math.max(worst, Math.max(Math.abs(g.l - out.getJSONArray(i / 7).getDouble(0)), Math.abs(g.r - out.getJSONArray(i / 7).getDouble(1))));
            }
            Check.must(worst < 1e-9, "o gesto " + kind + " soa diferente da web: " + worst);
        }
        System.out.println("  ok   som dos gestos: " + cases.length() + " iguais aos da web, amostra por amostra");
    }
}
