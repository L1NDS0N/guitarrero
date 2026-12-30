package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Os sons de navegação (#189): as contas iguais às da web, pelo roteiro de tests/clicks_test.mjs, e um som por gesto nas telas. */
final class ClicksCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    static void run(File f, File assets) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(f.toPath()), "UTF-8"));
        must(new JSONArray(Clicks.ORDER).toString().equals(o.getJSONArray("order").toString()), "outra ordem de peso");
        for (int i = 0; i < o.getJSONArray("files").length(); i++) must(new File(assets, "sfx/nav-" + o.getJSONArray("files").getString(i) + ".ogg").isFile(), "sem o som " + o.getJSONArray("files").getString(i));
        Clicks c = new Clicks();
        JSONArray l = o.getJSONArray("script");
        for (int i = 0; i < l.length(); i++) {
            JSONArray r = l.getJSONArray(i);
            c.level = r.getInt(3);
            for (int k = 0; k < r.getJSONArray(1).length(); k++) c.say(r.getJSONArray(1).getString(k));
            String s = c.take(r.getDouble(0), r.getBoolean(2));
            must(s.equals(r.getString(4)), "roteiro " + i + ": " + s + " em vez de " + r.getString(4));
        }
        screens();
        System.out.println("  ok   sons do menu: iguais aos da web em " + l.length() + " gestos; um por gesto com o dedo e o controle, e na partida nenhum");
    }
    private static Check.Phone p;
    private interface Act { void go() throws Exception; }
    private static void after(String what, Act act, String want) throws Exception {
        for (int i = 0; i < 12; i++) p.step(16);
        p.snd.fx.clear(); act.go();
        for (int i = 0; i < 3; i++) p.step(16);
        String got = "";
        for (String s : p.snd.fx) if (s.startsWith("nav-")) got += (got.isEmpty() ? "" : " ") + s.substring(4).replaceAll("\\d$", "");
        must(got.equals(want), what + ": \"" + got + "\" em vez de \"" + want + "\", em " + p.g.screen + ", foco em " + (p.g.focus < 0 || p.g.focus >= p.g.buttons.size() ? "nada" : p.g.buttons.get(p.g.focus).text));
    }
    private static void screens() throws Exception {
        Map<String, String> prefs = new HashMap<>(Map.of("lanes", "4", "diff", "1", "sample", "0"));
        p = new Check.Phone(800, prefs, null, true); p.step(16);
        p.g.pad(20, true); p.g.pad(20, false); p.step(16);
        after("o direcional passa de um a outro", () -> p.g.key(Game.Key.DOWN), "passa");
        after("entrar", () -> Check.plank(p, 0), "entra");
        p.g.pad(20, true); p.g.pad(20, false); p.step(16); p.g.key(Game.Key.UP); p.step(16); p.step(16);     // depois do toque, o controle volta a mandar, e de volta às capas
        after("outra capa", () -> p.g.key(Game.Key.RIGHT), "passa");
        after("voltar", () -> p.g.key(Game.Key.BACK), "volta");
        after("sair do jogo?", () -> p.g.key(Game.Key.BACK), "pergunta");
        after("ficar", () -> Check.on(p, "Ficar"), "entra");
        Check.song(p, "Frevo do Saci");
        after("os ajustes da partida", () -> Check.on(p, "Ajustes"), "abre");
        after("fechar", () -> Check.on(p, "Fechar"), "fecha");
        after("abrir com o controle e fechar no B", () -> { Check.on(p, "Ajustes"); for (int i = 0; i < 8; i++) p.step(16); p.snd.fx.clear(); p.g.key(Game.Key.BACK); }, "fecha");
        after("a largada", () -> Check.on(p, "Tocar"), "largada");
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "tocar"); p.snd.fx.clear();
        for (int i = 0; i < 200; i++) { if (i % 20 == 0) p.tap(100 + i, 300); p.step(16); }
        for (String s : p.snd.fx) must(!s.startsWith("nav-"), "som de menu na partida: " + s);
        p.g.toMenu(); for (int i = 0; i < 8; i++) p.step(16);
        for (int l : new int[]{3, 0, 1, 2}) { p.g.nextClicks(); must(p.g.clicks.level == l && prefs.get("clicks").equals("" + l), "volume dos sons do menu: " + p.g.clicks.level); }
        p.g.clicks.level = 0;
        after("desligados", () -> p.g.key(Game.Key.DOWN), "");
    }
}
