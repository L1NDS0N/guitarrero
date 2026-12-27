package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import org.json.JSONArray;
import org.json.JSONObject;

/** Perfis gráficos: o Automático igual ao da web (tests/pace_test.mjs), a casa nas Opções e a mesma partida em cada perfil. */
final class PaceCheck {
    static void run(File script) throws Exception {
        JSONArray all = new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        int moved = 0;
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.getJSONObject(i);
            Pace p = new Pace(o.getInt("from"), o.getInt("fails"));
            JSONArray log = o.getJSONArray("log");
            for (int k = 0; k < log.length(); k++) {
                JSONArray w = log.getJSONArray(k);
                boolean m = p.frame(w.getDouble(0), w.getInt(1));
                if (m) moved++;
                Check.must(m == (w.getInt(2) == 1) && p.level == w.getInt(3) && p.fails == w.getInt(4), "ritmo " + i + ", quadro " + k + ": perfil " + p.level + ", falhas " + p.fails + "; na web, " + w);
            }
        }
        System.out.println("  ok   perfil automático: igual ao da web em " + all.length() + " roteiros, " + moved + " trocas");
    }

    static void screens() throws Exception {
        long[] score = new long[4];
        for (int d = 0; d < 4; d++) {
            Check.Phone p = new Check.Phone(800, new HashMap<>(), null, false);
            p.step(16);
            p.g.go(Game.Screen.OPTIONS); p.step(16);
            for (int i = 0; i <= d; i++) p.tap(500, 265);          // a última de "Na tela": Automático, Alto, Médio...
            Check.must(p.prefs.get("graficos").equals("" + d) && p.detail == d, "Opções: " + p.prefs.get("graficos") + ", perfil " + p.detail);
            if (d == 2) p.shot("perfis-opcoes");
            p.g.auto = true; p.g.open("frevo-do-saci", 2, 4, 1);
            p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
            p.until(() -> p.snd.on, 33, "entrada");
            while (p.snd.pos < 10000) p.step(33);
            p.shot("perfil-" + d);
            score[d] = p.g.rules.score;
            Check.must(p.g.rules.misses == 0 && score[d] == score[0] && score[d] > 0, "perfil " + d + ": " + score[d] + " pontos; no Alto, " + score[0]);
        }
        System.out.println("  ok   perfis: escolhidos em Opções, a mesma partida e os mesmos " + score[0] + " pontos nos quatro");
    }
}
