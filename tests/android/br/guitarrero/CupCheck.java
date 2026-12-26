package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Torneios: as mesmas falas da web (tests/cup_test.mjs) e as telas, com as mensagens do servidor entrando à mão. */
final class CupCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }

    static void run(File script) throws Exception {
        JSONArray all = new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.getJSONObject(i);
            String[] w = Cup.words(o.getJSONObject("info"), o.optJSONObject("c"), o.getLong("now"), t -> String.format("%02d:%02d", t / 3600000 % 24, t / 60000 % 60));
            for (int k = 0; k < 3; k++) must(w[k].equals(o.getJSONArray("want").getString(k)), "fala " + i + ": " + w[k] + " x " + o.getJSONArray("want").getString(k));
            if (o.optJSONObject("c") != null) must(new JSONArray(Cup.phases(o.getJSONObject("c"))).toString().equals(o.getJSONArray("phases").toString()), "fases " + i);
        }
        System.out.println("  ok   torneios: " + all.length() + " falas iguais às da web");
    }

    private static final String[] NAMES = {"Zé do Pífano", "Maria Bonita", "Chico da Viola", "Dona Zefa", "Bento Arretado", "Rosa", "Tião", "Guitarrista Arretado"}, PICS = {"vo", "cantora", "saci", "mula", "menino", "coruja", "radio", "et"};
    /** Mensagem "cup": rounds em texto, "a b w sa sb"; b ou w = -1, nada. */
    private static JSONObject cup(long at, String phase, long next, int you, int n, int[] place, String... rounds) throws Exception {
        JSONArray people = new JSONArray(), all = new JSONArray();
        for (int i = 0; i < n; i++) people.put(Online.msg("", "name", i < 8 ? NAMES[i] : "Gente " + i, "pic", PICS[i % 8], "stars", i == 1 ? 1 : i == 3 ? 12 : 0, "on", i != 5, "out", false, "place", place == null ? 0 : place[i], "points", 4));
        for (String r : rounds) {
            JSONArray l = new JSONArray();
            for (String m : r.split(",")) {
                String[] v = m.trim().split(" ");
                JSONObject o = Online.msg("", "a", Integer.parseInt(v[0]), "b", v[1].equals("-1") ? JSONObject.NULL : Integer.valueOf(v[1]), "w", v[2].equals("-1") ? JSONObject.NULL : Integer.valueOf(v[2]), "on", v[2].equals("-1") && next == 0);
                o.put("s", v.length > 3 ? new JSONArray("[" + v[3] + "," + v[4] + "]") : JSONObject.NULL);
                l.put(o);
            }
            all.put(l);
        }
        return Online.msg("cup", "now", System.currentTimeMillis(), "at", at, "phase", phase, "next", next, "song", "coco-do-lobisomem", "few", false, "you", you, "key", "abc", "people", people, "rounds", all);
    }
    private static void say(Check.Phone p, JSONObject m) { p.g.net.inbox.add(m); p.step(16); }
    private static JSONObject room(String phase) throws Exception {
        return Online.msg("room", "cup", true, "room", "*1-0", "you", 0, "key", "abc", "phase", phase, "song", "coco-do-lobisomem", "mode", "duelo", "lanes", 4, "same", false, "pos", 0, "list", new JSONArray("[{\"id\":\"coco-do-lobisomem\"}]"),
            "players", new JSONArray("[{\"name\":\"Zé do Pífano\",\"pic\":\"vo\",\"diff\":1,\"ready\":false,\"online\":true,\"have\":[],\"total\":0},{\"name\":\"Maria Bonita\",\"pic\":\"cantora\",\"diff\":1,\"ready\":false,\"online\":true,\"have\":[],\"total\":0}]"));
    }

    static void screens() throws Exception {
        Check.server = "http://127.0.0.1:9";                 // ninguém atende: as mensagens entram à mão
        Map<String, String> prefs = new HashMap<>(Map.of("nick", "Zé do Pífano", "pic", "vo"));
        for (float vw : new float[] {640, 800}) {
            Check.Phone p = new Check.Phone(vw, prefs, null, true);
            Game g = p.g;
            p.step(16); p.shot("torneio-menu-" + (int) vw);
            p.tap(60, 30); must(g.screen == Game.Screen.CUP, "o canto do menu abre os torneios");
            long now = System.currentTimeMillis(), at = now + 125000;
            say(p, Online.msg("cups", "now", now, "list", new JSONArray(new long[] {now - 6 * 3600000L, at, at + 3 * 3600000L}), "open", 600000, "min", 2, "max", 32, "star", 4, "diff", 1, "lanes", 4));
            p.shot("torneio-horas-" + (int) vw);
            say(p, cup(at, "aberto", at, -1, 12, null));
            p.shot("torneio-aberto-" + (int) vw);
            must(g.cups.net().cup == null && !g.cups.inside(), "ainda fora");
            g.cups.enter();
            say(p, cup(at, "aberto", at, 0, 30, null));
            must(g.cups.inside() && g.cups.net().cup.optString("key").equals("abc"), "dentro, com a chave de volta");
            p.shot("torneio-dentro-" + (int) vw);
            say(p, cup(at, "jogando", now + 15000, 0, 32, null, "0 1 -1,2 3 -1,4 5 -1,6 7 -1,8 9 -1,10 11 -1,12 13 -1,14 15 -1,16 17 -1,18 19 -1,20 21 -1,22 23 -1,24 25 -1,26 27 -1,28 29 -1,30 31 -1"));
            p.shot("torneio-chave-32-" + (int) vw);
            say(p, room("carregando"));
            must(g.screen == Game.Screen.CUP, "sem sala de espera");
            say(p, Online.msg("load", "song", "coco-do-lobisomem", "diff", 1, "lanes", 4, "mode", "duelo"));
            p.until(() -> g.chart != null && g.screen == Game.Screen.LOADING, 16, "carregar");
            for (int i = 0; i < 200 && !g.waiting(); i++) { Thread.sleep(5); p.step(16); }
            say(p, room("tocando"));
            say(p, Online.msg("go", "at", System.currentTimeMillis() + 200));
            p.until(() -> g.screen == Game.Screen.PLAY, 16, "largar");
            say(p, cup(at, "jogando", 0, 0, 5, null, "0 1 -1,2 3 2 900 100,4 -1 4"));
            must(g.screen == Game.Screen.PLAY, "a chave não tira ninguém da partida");
            say(p, Online.msg("result", "cup", true, "tie", true, "more", false, "total", JSONObject.NULL, "mode", "duelo", "winner", "Zé do Pífano", "you", 0, "won", true, "failed", false, "team", 0,
                "players", new JSONArray("[{\"name\":\"Zé do Pífano\",\"pic\":\"vo\",\"left\":false,\"score\":4200,\"pct\":90,\"failed\":false},{\"name\":\"Maria Bonita\",\"pic\":\"cantora\",\"left\":false,\"score\":4200,\"pct\":88,\"failed\":false}]")));
            must(g.screen == Game.Screen.END, "resultado da partida"); p.shot("torneio-resultado-" + (int) vw);
            for (int i = 0; i < 90; i++) p.step(100);
            must(g.screen == Game.Screen.CUP, "a chave volta sozinha");
            say(p, cup(at, "jogando", 0, 0, 8, new int[] {0, 5, 0, 5, 0, 5, 0, 5}, "0 1 0 4200 4200,2 3 2 900 100,4 5 4 1200 800,6 7 6 5000 300", "0 2 0 5000 4000,4 6 -1"));
            say(p, Online.msg("cup-live", "s", new JSONArray("[false,[[12400,720,4,37],[9800,430,2,8]]]")));
            p.shot("torneio-semifinal-" + (int) vw);
            p.tap(vw / 2 - 200, 118); p.shot("torneio-quartas-" + (int) vw);
            JSONObject end = cup(at, "fim", 0, 0, 8, new int[] {1, 5, 3, 5, 2, 5, 3, 5}, "0 1 0 4200 4200,2 3 2 900 100,4 5 4 1200 800,6 7 6 5000 300", "0 2 0 5000 4000,4 6 4 100 90", "0 4 0 8000 7000").put("prize", "campeao");
            say(p, end); say(p, end);
            must(g.person.prize.got.contains("campeao") && g.person.prize.got.contains("torneio") && prefs.get("prize").contains("campeao") && g.cups.net().cup == null, "prêmio guardado: " + prefs.get("prize"));
            must(g.person.prize.frag == 4, "o prêmio conta uma vez: " + g.person.prize.frag);
            must(g.person.prize.wear(g.person.table, "coroa"), "a coroa solta"); g.person.prize.wear(g.person.table, "coroa");
            p.shot("torneio-fim-" + (int) vw);
            say(p, Online.msg("cup-top", "ever", false, "list", new JSONArray("[]")));
            p.tap(vw / 2 + 100, 6 + 294 + 20);
            say(p, Online.msg("cup-top", "ever", false, "list", new JSONArray("[{\"name\":\"Maria Bonita\",\"points\":1240,\"stars\":12},{\"name\":\"Zé do Pífano\",\"points\":13,\"stars\":1},{\"name\":\"Rosa\",\"points\":1,\"stars\":0}]")));
            p.shot("torneio-ranking-" + (int) vw);
            g.key(Game.Key.BACK); p.step(16); g.key(Game.Key.BACK); p.step(16);
            must(g.screen == Game.Screen.MENU, "voltar: do ranking para a chave, e dela para o menu");
            // o servidor reiniciou no meio da partida: a sala não existe mais, e a chave volta
            say(p, cup(at, "jogando", 0, 0, 4, null, "0 1 -1,2 3 -1")); say(p, room("carregando"));
            say(p, Online.msg("load", "song", "coco-do-lobisomem", "diff", 1, "lanes", 4, "mode", "duelo"));
            say(p, Online.msg("err", "code", "sala", "text", "Não achei essa sala."));
            must(g.screen == Game.Screen.CUP && g.cups.inside() && g.cups.net().cup != null, "sala sumiu: " + g.screen);
            // sair da partida é desistir, e volta para a chave como plateia
            say(p, cup(at, "jogando", 0, 0, 4, null, "0 1 -1,2 3 -1")); say(p, room("carregando"));
            say(p, Online.msg("load", "song", "coco-do-lobisomem", "diff", 1, "lanes", 4, "mode", "duelo"));
            g.key(Game.Key.BACK); p.step(16);
            must(g.screen == Game.Screen.CUP && g.cups.net().cup == null, "desistiu: " + g.screen);
            p.g.close(); prefs.remove("prize");
        }
        Check.server = null;
        System.out.println("  ok   torneios: do menu ao pódio, com partida, prêmio, ranking e desistência");
    }
}
