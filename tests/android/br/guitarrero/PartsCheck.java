package br.guitarrero;

import java.io.File;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Guitarra e baixo: a escolha, as notas, o recorde, as telas da sala e do ranking. */
final class PartsCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static final String ID = "coco-do-lobisomem";

    private static Library.Song song(Check.Phone p, String id) { for (Library.Song s : p.g.lib.songs) if (s.id.equals(id)) return s; throw new AssertionError(id); }
    /** Abre a lista e escolhe o Coco, a segunda. Devolve onde começa a linha dos ajustes. */
    private static float list(Check.Phone p) {
        float x = (p.vw - 480) / 2 + 12 * 0.9375f + 11.25f;
        p.step(16); p.tap(x + 60, 87 + 15);
        must(p.g.screen == Game.Screen.SONGS, "abrir as músicas");
        p.tap(x + 60, 87 + 33 + 15); p.step(16);
        must(p.g.song.id.equals(ID), "escolher o Coco: " + p.g.song.id);
        return x;
    }
    private static JSONObject room(int you, String mine, String other) throws Exception {
        JSONArray l = new JSONArray();
        for (int i = 0; i < 2; i++) l.put(new JSONObject().put("name", "Guitarrista Arretado").put("pic", i == 0 ? "saci" : "vo").put("diff", i == 0 ? 1 : 3).put("ready", i != you).put("online", true).putOpt("part", i == you ? mine : other));
        return Online.msg("room", "room", "FOGO", "you", you, "key", "k", "phase", "sala", "mode", "dupla", "lanes", 5, "song", ID, "players", l);
    }

    static void all() throws Exception {
        Map<String, String> prefs = new HashMap<>();
        prefs.put("best2/" + ID + "/1/4", "4321 5"); prefs.put("best/" + ID + "/1/4", "99 2");
        Check.Phone p = new Check.Phone(800, prefs, null, true);
        float x = list(p);
        Library.Song coco = song(p, ID);
        must(coco.bass != null && coco.bass[1] == 48 && coco.notes[1] == 68, "o catálogo traz as duas partes");
        p.shot("parte-guitarra");
        p.tap(x + 27, 87 + 198 + 35); p.step(16);
        must("1".equals(prefs.get("part")), "escolher o baixo: " + prefs);
        p.shot("parte-baixo");
        p.g.auto = true;
        p.g.begin(); p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "tocar o baixo");
        JSONArray want = p.g.lib.chart(coco, true).notes.getJSONArray(1);
        must(p.g.rules.notes.length == 48 && want.length() == 48, "notas do baixo: " + p.g.rules.notes.length);
        for (int i = 0; i < 48; i++) must(p.g.rules.notes[i].ms == want.getJSONArray(i).getInt(0), "nota " + i);
        p.g.auto = false;                                   // o robô já está tocando; o recorde conta como de gente
        while (p.g.screen == Game.Screen.PLAY) p.step(33);
        must(p.g.screen == Game.Screen.END && p.g.rules.hits == 48, "tocar até o fim: " + p.g.rules.hits);
        must((p.g.rules.score + " " + p.g.rules.stars()).equals(prefs.get("best2/" + ID + "/1/4/bass")), "recorde do baixo: " + prefs);
        must("4321 5".equals(prefs.get("best2/" + ID + "/1/4")) && "99 2".equals(prefs.get("best/" + ID + "/1/4")), "o recorde da guitarra mudou");
        // A escolha fica guardada, e a música que só tem guitarra é tocada na guitarra
        Check.Phone q = new Check.Phone(640, prefs, null, true);
        x = list(q);
        q.shot("parte-baixo-640");
        song(q, ID).bass = null; q.step(16);
        q.tap(x + 27, 87 + 198 + 35); q.step(16);           // ali agora é a dificuldade
        must("1".equals(prefs.get("part")) && "2".equals(prefs.get("diff")), "a escolha da parte continua à vista: " + prefs);
        q.g.begin(); q.until(() -> q.g.screen == Game.Screen.PLAY, 16, "tocar sem baixo");
        must(q.g.rules.notes.length == coco.notes[2], "música sem baixo é na guitarra");
        q.g.pause(); q.step(16);
        // Sala: a parte de cada um, no aparelho mais estreito e no comum; servidor antigo, sem parte
        for (int vw : new int[] {640, 800}) for (int you = 0; you < 2; you++) {
            Check.Phone r = new Check.Phone(vw, new HashMap<>(), null, true);
            r.g.net = new Online("ws://127.0.0.1:9");
            r.g.net.inbox.add(room(you, you == 0 ? "guitar" : "bass", you == 0 ? "bass" : "guitar")); r.step(16); r.step(16);
            must(r.g.screen == Game.Screen.ROOM, "sala: " + r.g.screen);
            r.shot("sala-partes-" + (you == 0 ? "criou-" : "entrou-") + vw);
            if (you == 1) { r.g.net.inbox.add(room(1, null, null)); r.step(16); r.step(16); must(r.g.screen == Game.Screen.ROOM, "sala de um servidor antigo"); r.shot("sala-antiga-" + vw); }
            r.g.rules = p.g.rules;                          // quem vê o resultado acabou de tocar
            r.g.net.inbox.add(new JSONObject("{\"t\":\"result\",\"mode\":\"dupla\",\"you\":0,\"winner\":null,\"won\":null,\"failed\":false,\"team\":9000,\"players\":[{\"name\":\"Guitarrista Arretado\",\"pic\":\"saci\",\"part\":\"guitar\",\"score\":5000,\"pct\":98,\"left\":false,\"failed\":false},{\"name\":\"Bia\",\"pic\":\"vo\",\"part\":\"bass\",\"score\":4000,\"pct\":97,\"left\":false,\"failed\":false}]}"));
            r.step(16); r.step(16); r.shot("fim-partes-" + vw);
            r.g.net.close();
        }
        System.out.println("  ok   partes: escolha, notas, recorde separado, música só com guitarra e telas da sala");
    }

    /** Partida no baixo com o servidor de verdade, no tempo da música: só o ranking do baixo ganha o placar. */
    static void rank(String server) throws Exception {
        Check.server = server;
        Map<String, String> prefs = new HashMap<>();
        prefs.put("name", "Chico"); prefs.put("part", "1");
        Check.Phone p = new Check.Phone(800, prefs, null, true);
        for (long end = System.currentTimeMillis() + 5000; !p.g.net.open() && System.currentTimeMillis() < end; Thread.sleep(10)) p.step(10);
        must(p.g.net.open(), "servidor");
        list(p);
        p.g.auto = true;
        p.g.begin();
        long last = System.nanoTime();
        for (long t0 = last; p.g.screen != Game.Screen.END && last - t0 < 80e9; Thread.sleep(12)) { long now = System.nanoTime(); int ms = (int) ((now - last) / 1000000); p.step(ms); last += ms * 1000000L; }
        must(p.g.screen == Game.Screen.END && p.g.rules.hits == 48, "tocar o baixo até o fim, ficou em " + p.g.screen);
        for (long end = System.currentTimeMillis() + 5000; p.g.place.isEmpty() && System.currentTimeMillis() < end; Thread.sleep(10)) p.step(10);
        must(p.g.place.equals("1º lugar no ranking"), "ranking: " + p.g.place);
        p.g.rank(true);
        for (long end = System.currentTimeMillis() + 5000; p.g.top == null && System.currentTimeMillis() < end; Thread.sleep(10)) p.step(10);
        must(p.g.top != null && p.g.top.length() == 1 && p.g.top.getJSONObject(0).getString("name").equals("Chico"), "lista do baixo: " + p.g.top);
        p.step(16); p.shot("ranking-baixo");
        p.tap(480, 307);                                    // Ver a guitarra
        for (long end = System.currentTimeMillis() + 5000; p.g.top == null && System.currentTimeMillis() < end; Thread.sleep(10)) p.step(10);
        must(p.g.top != null && p.g.top.length() == 0, "o placar do baixo entrou no ranking da guitarra: " + p.g.top);
        p.step(16); p.shot("ranking-guitarra");
        // Servidor de antes do baixo: responde sem part
        p.g.rank(true); p.g.net.close(); p.g.net.inbox.clear();
        p.g.net.inbox.add(new JSONObject("{\"t\":\"top\",\"song\":\"" + ID + "\",\"list\":[{\"name\":\"Zé\",\"score\":9}]}")); p.step(16);
        must(p.g.top == null, "o ranking da guitarra apareceu como se fosse do baixo");
        p.step(16); p.shot("ranking-antigo");
        System.out.println("ranking " + p.g.rules.score);
    }
}
