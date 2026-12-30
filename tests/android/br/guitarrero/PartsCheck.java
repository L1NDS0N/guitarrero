package br.guitarrero;

import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Guitarra e baixo nas músicas da casa: a escolha, as notas, o recorde, a sala e o ranking de cada instrumento. */
final class PartsCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static final String ID = "coco-do-lobisomem";
    static String parts(JSONObject m) { JSONArray p = m.optJSONArray("players"); return p.optJSONObject(0).optString("part") + " " + (p.length() < 2 ? "" : p.optJSONObject(1).optString("part")); }

    private static Library.Song song(Check.Phone p) { for (Library.Song s : p.g.lib.songs) if (s.id.equals(ID)) return s; throw new AssertionError(ID); }
    /** Abre a lista e escolhe o Coco, a segunda. Devolve onde começa a linha dos ajustes. */
    private static float list(Check.Phone p) throws Exception {
        float x = (p.vw - 480) / 2 + 12 * 0.9375f + 11.25f;
        p.step(16); p.tap(x + 60, 87 + 15);
        must(p.g.screen == Game.Screen.SONGS, "abrir as músicas");
        p.tap(x + 60, 87 + 33 + 15); p.step(16);
        must(p.g.song.id.equals(ID), "escolher o Coco: " + p.g.song.id);
        return x;
    }
    private static JSONObject room(int you, String mine, String other) throws Exception {
        JSONArray l = new JSONArray();
        for (int i = 0; i < 2; i++) { JSONObject q = new JSONObject().put("name", "Guitarrista Arretado").put("pic", i == 0 ? "saci" : "vo").put("diff", i == 0 ? 1 : 3).put("ready", i != you).put("online", true); if (mine != null) q.put("part", i == you ? mine : other); l.put(q); }
        return Online.msg("room", "room", "FOGO", "you", you, "key", "k", "phase", "sala", "mode", "dupla", "lanes", 5, "song", ID, "players", l);
    }

    static void all() throws Exception {
        Map<String, String> prefs = new HashMap<>();
        prefs.put("best2/" + ID + "/1/4", "4321 5"); prefs.put("best/" + ID + "/1/4", "99 2"); prefs.put("lanes", "4"); prefs.put("diff", "1");
        Check.Phone p = new Check.Phone(800, prefs, null, true);
        float x = list(p);
        Library.Song coco = song(p);
        must(coco.parts.keySet().toString().equals("[guitarra, baixo]") && coco.parts.get("baixo")[1] == 48 && coco.notes[1] == 68, "o catálogo traz os dois instrumentos");
        p.shot("parte-guitarra");
        p.tap(x + 27, 87 + 198 + 35); p.step(16); p.shot("parte-lista"); p.tap(400 + 100, 30 + 76 + 18); p.step(16);
        must("baixo".equals(prefs.get("part/" + ID)) && coco.notes[1] == 48 && coco.map().equals(ID + "~0.baixo"), "escolher o baixo: " + prefs);
        p.shot("parte-baixo");
        p.g.auto = true;
        p.g.begin(); p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "tocar o baixo");
        JSONArray want = p.g.chart.all.get("baixo").getJSONArray(1);
        must(p.g.rules.notes.length == 48 && want.length() == 48, "notas do baixo: " + p.g.rules.notes.length);
        for (int i = 0; i < 48; i++) must(p.g.rules.notes[i].ms == want.getJSONArray(i).getInt(0), "nota " + i);
        p.g.auto = false;                                   // o robô já está tocando; o recorde conta como de gente
        while (p.g.screen == Game.Screen.PLAY) p.step(33);
        must(p.g.screen == Game.Screen.END && p.g.rules.hits == 48, "tocar até o fim: " + p.g.rules.hits);
        must((p.g.rules.score + " " + p.g.rules.stars()).equals(prefs.get("best2/" + ID + "~0.baixo/1/4")), "recorde do baixo: " + prefs);
        must("4321 5".equals(prefs.get("best2/" + ID + "/1/4")) && "99 2".equals(prefs.get("best/" + ID + "/1/4")), "o recorde da guitarra mudou");
        // Recordes: abre no instrumento tocado, e o botão mostra o do outro sem mudar a escolha
        p.step(16); p.tap(400 + 236, 86); p.step(16); Thread.sleep(300); p.step(16); p.step(16); p.shot("marcas-baixo");
        must(p.g.screen == Game.Screen.RANK && p.g.records.book.maps.get(0).song.equals(ID + "~0.baixo/1/4"), "marca do baixo: " + p.g.records.book);
        p.tap(400 - 212 + 50, 7 + 90 + 14); p.step(16); Thread.sleep(300); p.step(16); p.step(16); p.shot("marcas-guitarra");
        must(p.g.records.book.maps.size() == 2 && p.g.records.book.maps.get(0).mine.get(0).score == 4321 && coco.part.equals("baixo"), "a marca da guitarra é outra: " + p.g.records.book);
        // A escolha fica guardada, e a música que só tem guitarra é tocada na guitarra
        Check.Phone q = new Check.Phone(640, prefs, null, true);
        x = list(q);
        must(song(q).part.equals("baixo"), "reabrir no baixo");
        q.shot("parte-baixo-640");
        song(q).turn("guitarra").parts.remove("baixo"); q.step(16);
        q.tap(x + 27, 87 + 198 + 35); q.step(16);           // ali agora é a dificuldade
        must("baixo".equals(prefs.get("part/" + ID)) && "2".equals(prefs.get("diff")), "a escolha continua à vista: " + prefs);
        song(q).turn("baixo");
        q.g.begin(); q.until(() -> q.g.screen == Game.Screen.PLAY, 16, "tocar sem baixo");
        must(q.g.rules.notes.length == song(q).parts.get("guitarra")[2], "música sem baixo é na guitarra");
        q.g.pause(); q.step(16);
        // Sala: o instrumento de cada um, no aparelho mais estreito e no comum; servidor antigo, sem part
        for (int vw : new int[] {640, 800}) for (int you = 0; you < 2; you++) {
            Check.Phone r = new Check.Phone(vw, new HashMap<>(), null, true);
            r.g.net = new Online("ws://127.0.0.1:9");
            r.g.net.inbox.add(room(you, you == 0 ? "guitarra" : "baixo", you == 0 ? "baixo" : "guitarra")); r.step(16); r.step(16);
            must(r.g.screen == Game.Screen.ROOM, "sala: " + r.g.screen);
            r.shot("sala-partes-" + (you == 0 ? "criou-" : "entrou-") + vw);
            if (you == 1) { r.g.net.inbox.add(room(1, null, null)); r.step(16); r.step(16); must(r.g.screen == Game.Screen.ROOM, "sala de um servidor antigo"); r.shot("sala-antiga-" + vw); }
            if (you == 1) {                                 // sala de quatro: a minha plaquinha mostra e troca o instrumento
                JSONObject m = room(1, "baixo", "guitarra");
                m.put("size", 4).put("sizes", new JSONArray("[4,6,8]")).getJSONArray("players").put(new JSONObject(m.getJSONArray("players").getJSONObject(0).toString()).put("name", "Bia"));
                r.g.net.inbox.add(m); r.step(16); r.step(16); must(r.g.screen == Game.Screen.ROOM, "sala de quatro"); r.shot("sala-partes-quatro-" + vw);
            }
            r.g.rules = p.g.rules;                          // quem vê o resultado acabou de tocar
            r.g.net.inbox.add(new JSONObject("{\"t\":\"result\",\"mode\":\"dupla\",\"you\":0,\"winner\":null,\"won\":null,\"failed\":false,\"team\":9000,\"players\":[{\"name\":\"Guitarrista Arretado\",\"pic\":\"saci\",\"part\":\"guitarra\",\"score\":5000,\"pct\":98,\"left\":false,\"failed\":false},{\"name\":\"Bia\",\"pic\":\"vo\",\"part\":\"baixo\",\"score\":4000,\"pct\":97,\"left\":false,\"failed\":false}]}"));
            r.step(16); r.step(16); r.shot("fim-partes-" + vw);
            r.g.net.close();
        }
        result(p.g.lib.chart(coco));
        System.out.println("  ok   instrumentos: escolha, notas, recorde separado, música só com guitarra, telas da sala e marcas de cada um");
    }
    /** Fim de uma partida na sala: a marca de cada pessoa é a das notas que ela tocou. */
    private static void result(Library.Chart c) throws Exception {
        Check.Phone p = new Check.Phone(800, new HashMap<>(), null, true);
        p.g.records.load(new org.json.JSONArray("[{\"diff\":1},{\"diff\":1}]"), 1);
        p.g.records.result(new JSONObject("{\"you\":1,\"players\":[{\"name\":\"Bia\",\"pic\":\"vo\",\"part\":\"guitarra\",\"score\":3400,\"pct\":100},{\"name\":\"Zé\",\"pic\":\"\",\"part\":\"baixo\",\"score\":2400,\"pct\":100}]}"), c, 4, false);
        String low = Scores.print(Library.Chart.notes(c.all.get("baixo"), 1, 4), 1, 4), high = Scores.print(Library.Chart.notes(c.all.get("guitarra"), 1, 4), 1, 4);
        must(p.g.records.book.find(low).mine.get(0).score == 2400 && p.g.records.book.find(low).crew.isEmpty() && p.g.records.book.find(high).crew.get(0).score == 3400 && p.g.records.book.find(high).mine.isEmpty(), "marcas da dupla: " + p.g.records.book);
    }

    /** Na sala da Wi-Fi (LanHost): guitarra para quem abriu e baixo para quem entrou, na música que tem os dois; cada placar pela conta do seu. */
    static void room(Online a, Online b) throws Exception {
        a.send(Online.msg("set", "mode", "dupla", "song", "b"));
        JSONObject two;
        do two = Check.next(b, "room", 5000); while (!two.getString("song").equals("b"));
        must(parts(two).equals("guitarra baixo") && Lan.sane(two, null, 0), "instrumentos na sala: " + two);
        b.send(Online.msg("part", "part", "tuba")); b.send(Online.msg("part", "part", "guitarra"));
        do two = Check.next(a, "room", 5000); while (!parts(two).equals("guitarra guitarra"));
        b.send(Online.msg("part", "part", "baixo"));
        do two = Check.next(a, "room", 5000); while (!parts(two).equals("guitarra baixo"));
        a.send(Online.msg("ready", "on", true)); b.send(Online.msg("ready", "on", true));
        must(Check.next(a, "load", 5000).getString("part").equals("guitarra") && Check.next(b, "load", 5000).getString("part").equals("baixo"), "instrumento na largada");
        a.send(Online.msg("loaded")); b.send(Online.msg("loaded"));
        long at = Check.next(a, "go", 5000).getLong("at"); Check.next(b, "go", 5000);
        b.send(Online.msg("state", "score", 100, "combo", 7, "mult", 1, "rock", 500, "swing", 0)); b.send(Online.msg("state", "score", 77, "combo", 6, "mult", 1, "rock", 500, "swing", 0));
        must(Check.next(a, "state", 5000).getInt("score") == 77, "sequência maior que as notas do baixo passou");
        Thread.sleep(Math.max(0, at + 700 - System.currentTimeMillis()));
        b.send(Online.msg("end", "score", 1000, "hits", 10, "misses", 0, "best", 10, "failed", false));
        must(Check.next(b, "err", 5000).getString("code").equals("placar"), "placar de baixo com a conta da guitarra passou");
        a.send(Online.msg("end", "score", 1000, "hits", 10, "misses", 0, "best", 10, "failed", false)); b.send(Online.msg("end", "score", 600, "hits", 6, "misses", 0, "best", 6, "failed", false));
        JSONObject r = Check.next(a, "result", 5000);
        must(parts(r).equals("guitarra baixo") && r.getJSONArray("players").getJSONObject(1).getInt("pct") == 100 && Lan.sane(r, two, 0), "resultado com os instrumentos: " + r);
        a.send(Online.msg("set", "song", "a"));
        do two = Check.next(b, "room", 5000); while (!two.getString("song").equals("a"));
        must(parts(two).equals("guitarra guitarra"), "música sem baixo: " + two);
        must(!Lan.sane(new JSONObject(two.toString().replace("\"part\":\"guitarra\"", "\"part\":\"tuba\"")), null, 0), "instrumento inventado pelo anfitrião");
    }

    /** Partida no baixo com o servidor de verdade, no tempo da música: só o ranking do baixo ganha o placar. */
    static void rank(String server) throws Exception {
        Check.server = server;
        Map<String, String> prefs = new HashMap<>();
        prefs.put("name", "Chico"); prefs.put("part/" + ID, "baixo"); prefs.put("lanes", "4"); prefs.put("diff", "1");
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
        System.out.println("ranking " + p.g.rules.score);
    }
}
