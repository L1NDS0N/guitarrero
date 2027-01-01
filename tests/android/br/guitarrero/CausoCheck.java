package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** A história da carreira (#168): contas iguais às da web, as cinco cenas do começo ao fim, o que abre com cada vitória, e o que acontece sem internet. */
final class CausoCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }
    static void rules(File script) throws Exception {
        JSONObject T = new JSONObject(Library.text(new java.io.FileInputStream(new File(Check.assets, "causo.json")))), all = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        JSONArray scenes = all.getJSONArray("scenes");
        int n = 0;
        for (int k = 0; k < scenes.length(); k++) {
            JSONObject o = scenes.getJSONObject(k), s = T.getJSONArray("scenes").getJSONObject(o.getInt("k"));
            Causo c = new Causo(s);
            must(Math.abs(Causo.lasts(s) - o.getDouble("lasts")) < 1e-6, "duração da cena " + k);
            for (int i = 0; i < o.getJSONArray("acts").length(); i++, n++) {
                JSONArray a = o.getJSONArray("acts").getJSONArray(i), w = o.getJSONArray("want").getJSONArray(i);
                c.tick(a.getDouble(0)); if (a.getInt(1) == 1) c.next(); else if (a.getInt(1) == 2) c.before();
                String at = "cena " + k + " passo " + i + ": ";
                double[] got = {c.at, c.t, c.shown(), c.typing() ? 1 : 0, c.mouth() ? 1 : 0, c.over ? 1 : 0};
                for (int j = 0; j < got.length; j++) must(Math.abs(got[j] - w.getDouble(j)) < 1e-6, at + "campo " + j + ": " + got[j] + " x " + w.get(j));
                must(c.text().equals(w.getString(6)), at + c.text());
                JSONArray cast = w.getJSONArray(7);
                must(cast.length() == c.cast().size(), at + "gente no palco");
                for (int j = 0; j < cast.length(); j++) { Causo.Doll d = c.cast().get(j); JSONArray q = cast.getJSONArray(j); must(d.who.equals(q.getString(0)) && d.x == q.getDouble(1) && c.pose(d).equals(q.getString(2)) && Math.abs(c.age(d) - q.getDouble(3)) < 1e-6, at + d.who + " x " + q); }
                double[] sway = Causo.sway(c.t, i % 5, c.mouth(), c.t);
                for (int j = 0; j < 3; j++) must(Math.abs(sway[j] - w.getJSONArray(8).getDouble(j)) < 1e-6, at + "balanço " + j);
            }
        }
        for (int i = 0; i < all.getJSONArray("steps").length(); i++) { JSONArray v = all.getJSONArray("steps").getJSONArray(i); int t = Causo.tidy(v.getInt(0), scenes.length()); must(t == v.getInt(1) && Causo.won(t, scenes.length(), 0, 0) == v.getInt(2) && Causo.watched(t, 2) == v.getInt(3), "progresso " + v); }
        for (int i = 0; i < all.getJSONArray("tour").length(); i++) { JSONArray v = all.getJSONArray("tour").getJSONArray(i); must(Causo.won(v.getInt(1), scenes.length(), v.getInt(0), v.getInt(2)) == v.getInt(3) && Causo.before(v.getInt(1), v.getInt(0), v.getInt(2)) == v.getInt(4), "na campanha " + v); }
        System.out.println("  ok   história: igual à da web em " + scenes.length() + " cenas, " + n + " quadros");
    }

    private static Check.Phone phone(float w, float h, Map<String, String> prefs) throws Exception { Check.high = h; try { return new Check.Phone(w, prefs, null, true); } finally { Check.high = 360; } }
    private static void wait(Check.Phone p) throws Exception { for (int i = 0; i < 400 && !p.g.story.ready() && !p.g.story.failed; i++) { Thread.sleep(25); p.step(16); } }
    private static void inside(Check.Phone p, String what) {
        for (float[] b : p.g.places()) must(b[0] >= -0.5f && b[1] >= -p.g.lift() - 0.5f && b[0] + b[2] <= p.vw + 0.5f && b[3] >= 40, what + ": botão fora da tela ou baixo: " + java.util.Arrays.toString(b));
    }
    private static void end(Check.Phone p) throws Exception {
        p.step(16); p.g.open("coco-do-lobisomem", 0, 4, 1); p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "começar");
        for (int i = 0; i < 20; i++) p.step(16);
        for (Rules.Note n : p.g.rules.notes) n.st = 1;      // tocadas
        p.snd.pos = 1e7; p.until(() -> p.g.screen == Game.Screen.END, 16, "acabar"); must(!p.g.rules.failed(), "venceu");
        for (int i = 0; i < 80; i++) p.step(16);
    }
    static void screens() throws Exception {
        for (float[] s : new float[][] {{800, 360}, {640, 360}, {440, 978}, {440, 600}}) {
            boolean tall = s[1] > s[0];
            Map<String, String> prefs = new HashMap<>();
            if (tall) prefs.put("up", "1");
            Check.Phone p = phone(s[0], s[1], prefs);
            String name = "historia-" + (int) s[0] + "x" + (int) s[1];
            p.step(16);
            p.g.story.open(Game.Screen.MENU);
            for (int i = 0; i < 60; i++) { Thread.sleep(20); p.step(16); }
            p.shot(name + "-lista"); if (!tall) inside(p, "lista");
            p.prefs.put("tips", "li.x");
            must(p.g.story.win(0, 0) == 0 && p.g.story.step() == 0 && p.prefs.get("tips").equals("li.x cv.causo"), "a primeira vitória chama para a primeira cena, e não abre a segunda: " + p.prefs.get("tips"));
            must(p.g.story.win(0, 0) < 0 && p.g.story.step() == 0, "o convite não volta");
            final int all = p.g.story.T.optJSONArray("scenes").length();
            for (int k = 0; k < all; k++) {
                must(p.g.story.step() == 2 * k, "a cena " + (k + 1) + " espera: " + p.g.story.step());
                p.g.story.play(k, null); must(p.g.screen == Game.Screen.SCENE, "abre a cena");
                wait(p); must(p.g.story.ready(), "desenhos da cena " + (k + 1));
                Causo c = p.g.story.c;
                int seen = -1;
                for (int i = 0; i < 20000 && p.g.story.c == c; i++) {
                    p.step(60);
                    if (c.at != seen && c.t > 900) {        // uma foto por fala, com a frase inteira de vez em quando
                        seen = c.at;
                        while (c.typing() && !(c.mouth() && c.shown() > c.text().length() * 0.6)) p.step(16);
                        if (!tall || c.at % 5 == 0) p.shot(name + "-" + (k + 1) + "-" + (c.at < 10 ? "0" : "") + c.at);
                        inside(p, "cena " + (k + 1) + " fala " + c.at);
                    }
                    if (!c.typing()) p.g.key(Game.Key.OK);
                }
                must(p.g.screen == Game.Screen.STORY && p.g.story.step() == 2 * k + 1, "a cena acabou: " + p.g.screen + " " + p.g.story.step());
                must(p.prefs.get("causo").equals("" + (2 * k + 1)), "progresso guardado");
                must(p.g.story.page == k / 5, "a lista no capítulo da cena " + (k + 1) + ": " + p.g.story.page);
                if (k < all - 1) must(p.g.story.win(0, 0) == k + 1, "a vitória abre a cena " + (k + 2));
            }
            p.step(16); for (int i = 0; i < 40; i++) { Thread.sleep(10); p.step(16); } p.shot(name + "-lista-fim");
            p.g.story.play(1, null); wait(p); p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.STORY && p.g.story.step() == 2 * all - 1 && p.g.story.page == 0, "rever e pular não muda o progresso");
            p.shot(name + "-lista-1"); PedalCheck.press(p, "›"); p.step(16); must(p.g.story.page == 1, "a seta passa de capítulo"); PedalCheck.press(p, "‹"); p.step(16); must(p.g.story.page == 0, "e volta");
            p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.MENU, "volta ao menu");
        }
        // Quem nunca abriu a história: no resultado da primeira vitória vem o convite; dispensado, não volta; aceito, passa a cena 1 e volta ao resultado
        for (float[] s : new float[][] {{800, 360}, {640, 360}, {440, 978}}) for (int yes = 0; yes < 2; yes++) {
            Map<String, String> prefs = new HashMap<>(Map.of("tips", "li.x"));
            if (s[1] > s[0]) prefs.put("up", "1");
            Check.Phone p = phone(s[0], s[1], prefs);
            end(p);
            must(p.g.tips.showing().equals("treino") && p.prefs.get("tips").equals("li.x cv.causo"), "o convite no resultado: " + p.g.tips.showing() + ", " + p.prefs.get("tips"));
            if (yes == 0) p.shot("historia-" + (int) s[0] + "x" + (int) s[1] + "-convite");
            PedalCheck.press(p, yes == 1 ? "Assistir" : "Depois"); p.step(16);
            if (yes == 1) { must(p.g.screen == Game.Screen.SCENE, "Assistir passa a cena: " + p.g.screen); p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.END && p.g.story.step() == 1, "da cena ao resultado: " + p.g.screen); continue; }
            must(p.g.screen == Game.Screen.END && p.g.tips.showing().isEmpty() && p.g.story.step() == 0, "Depois só fecha o convite: " + p.g.screen + p.g.tips.showing());
            p.g.key(Game.Key.BACK); p.step(16); end(p); must(p.g.tips.showing().isEmpty(), "o convite não volta na vitória seguinte");
        }
        // Sem internet: diz o que houve, tenta de novo, e a história segue só com o texto
        Check.Phone p = phone(800, 360, new HashMap<>());
        p.step(16); p.offline = true;
        final boolean[] over = {false};
        p.g.story.play(0, () -> { over[0] = true; p.g.go(Game.Screen.MENU); });
        wait(p); must(p.g.story.failed, "avisa que não chegou"); p.step(16); p.shot("historia-sem-internet");
        p.g.key(Game.Key.LEFT); p.step(16); must(p.g.story.plain, "só com o texto");
        for (int i = 0; i < 60; i++) p.step(16); p.shot("historia-so-texto");
        p.g.key(Game.Key.BACK); p.step(16); must(over[0] && p.g.story.step() == 1, "quem pula segue a campanha");
        p.g.story.play(0, null); wait(p); p.offline = false; p.g.key(Game.Key.OK); p.step(16); wait(p); must(p.g.story.ready(), "tentar de novo");
        p.full = true; p.g.story.play(0, null); wait(p); must(p.g.story.failed && !p.g.story.ready(), "sem memória, avisa em vez de fechar o jogo");
        p.g.key(Game.Key.LEFT); p.step(16); must(p.g.story.plain, "sem memória, a história segue só com o texto");
        System.out.println("  ok   história: as cenas dos dois capítulos, deitado e em pé, vitórias, rever, pular, sem internet e sem memória");
    }
}
