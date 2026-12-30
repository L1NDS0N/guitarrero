package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** A pedaleira (Pedal.java) contra as contas da web, gravadas por tests/pedal_test.mjs. */
final class PedalCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }

    static void rules(File script) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8")), table = new JSONObject(new String(Files.readAllBytes(new File("shared/pedais.json").toPath()), "UTF-8"));
        JSONArray x = o.getJSONArray("x"), cases = o.getJSONArray("cases"), all = table.getJSONArray("pedais");
        double worst = 0;
        for (int k = 0; k < cases.length(); k++) {
            JSONArray ids = cases.getJSONObject(k).getJSONArray("chain"), out = cases.getJSONObject(k).getJSONArray("out");
            List<JSONArray> chains = new ArrayList<>();
            for (Object id : ids) for (Object p : all) if (((JSONObject) p).getString("id").equals(id)) chains.add(((JSONObject) p).getJSONArray("chain"));
            must(chains.size() == ids.length(), "pedal que falta em " + ids);
            for (JSONArray c : chains) must(Pedal.known(c), "bloco desconhecido em " + ids);
            Pedal.Board b = new Pedal.Board(o.getDouble("rate"), chains);
            for (int i = 0; i < x.length(); i++) {
                b.step(x.getDouble(i), i > 500 && i < 11000, Math.sin(i / 700.0));
                if (i % 7 == 0) worst = Math.max(worst, Math.max(Math.abs(b.a - out.getJSONArray(i / 7).getDouble(0)), Math.abs(b.b - out.getJSONArray(i / 7).getDouble(1))));
            }
            must(worst < 1e-6, ids + " soa diferente da web: " + worst);
        }
        must(!Pedal.known(new JSONArray("[{\"op\":\"futuro\"}]")) && !Pedal.known(new JSONArray()) && !Pedal.known(null), "bloco que não existe");
        System.out.println("  ok   pedaleira: " + cases.length() + " combinações iguais às da web, amostra por amostra");
    }
}
