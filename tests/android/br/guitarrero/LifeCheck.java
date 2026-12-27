package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Estatísticas, conquistas, metas e suvenires: o mesmo roteiro da web (tests/life_test.mjs). */
final class LifeCheck {
    private static String str(int[][] g) { return new JSONArray(g).toString(); }
    static void run(File script) throws Exception {
        JSONObject all = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        JSONArray s = all.getJSONArray("sums"), steps = all.getJSONArray("steps");
        for (int i = 0; i < s.length(); i++) {
            JSONArray n = s.getJSONObject(i).getJSONArray("notes");
            JSONObject w = s.getJSONObject(i).getJSONObject("want");
            Rules.Note[] notes = new Rules.Note[n.length()];
            for (int k = 0; k < notes.length; k++) { JSONArray x = n.getJSONArray(k); notes[k] = new Rules.Note(x.getInt(0), 0, 0, x.getInt(1)); notes[k].st = x.getInt(2); notes[k].off = x.getInt(3); }
            Life.Sum g = new Life.Sum(notes, s.getJSONObject(i).getInt("lanes"));
            String hard = w.isNull("hard") ? "null" : w.getJSONObject("hard").getInt("a") + " " + w.getJSONObject("hard").getInt("b") + " " + w.getJSONObject("hard").getInt("pct");
            Check.must(g.hits == w.getInt("hits") && g.seen == w.getInt("seen") && g.early == w.getInt("early") && g.just == w.getInt("just") && g.late == w.getInt("late") && g.off == w.getInt("off")
                && str(g.lane).equals(w.getJSONArray("lane").toString()) && str(g.parts).equals(w.getJSONArray("parts").toString()) && hard.equals(g.hard == null ? "null" : g.hard[0] + " " + g.hard[1] + " " + g.hard[2]), "resumo " + i);
        }
        Prize.Table t = new Prize.Table(new String(Files.readAllBytes(new File("shared/vida.json").toPath()), "UTF-8"));
        Life l = new Life();
        Prize p = new Prize();
        List<Life.Past> last = new ArrayList<>();
        int bad = 0;
        for (int i = 0; i < steps.length(); i++) {
            JSONObject o = steps.getJSONObject(i);
            if (o.has("bad")) { Check.must(Life.read(o.getString("bad")).toString().equals(new Life().toString()), "vida estragada"); bad++; continue; }
            JSONObject j = o.getJSONObject("m"), w = o.getJSONObject("want");
            int today = o.getInt("today");
            Life.Match m = new Life.Match();
            m.id = j.getString("id"); m.title = j.getString("title"); m.part = j.getString("part"); m.diff = j.getInt("diff"); m.lanes = j.getInt("lanes"); m.day = j.getInt("day"); m.ms = j.getInt("ms"); m.all = j.getInt("all"); m.best = j.getInt("best"); m.done = j.getBoolean("done");
            m.sum = new Life.Sum(new Rules.Note[0], 5); m.sum.hits = j.getInt("hits"); m.sum.seen = j.getInt("seen");
            for (int k = 0; k < 6; k++) { m.sum.lane[k][0] = j.getJSONArray("lane").getJSONArray(k).getInt(0); m.sum.lane[k][1] = j.getJSONArray("lane").getJSONArray(k).getInt(1); }
            l.record(m);
            Life.push(last, Life.past(new JSONArray().put(o.getJSONArray("last")).toString()).get(0));
            Prize.News n = p.earn(l, t, today);
            boolean wore = p.wear(t, o.getString("wear"));
            List<String> got = new ArrayList<>(), met = new ArrayList<>();
            for (Prize.Mark x : n.got) got.add(x.id);
            for (Prize.Mark x : n.met) met.add(x.id);
            Check.must(l.toString().equals(w.getString("life")), "vida " + i + ":\n" + l + "\n" + w.getString("life"));
            Check.must(p.toString().equals(w.getString("prize")), "prêmios " + i + ":\n" + p + "\n" + w.getString("prize"));
            int[] mean = {l.mean(0), l.mean(1), l.mean(2), l.mean(3)}, trend = l.trend(today);
            String rest = new JSONArray(got) + "" + new JSONArray(met) + new JSONArray(n.made) + wore + p.whole(t) + p.loose(t) + new JSONArray(mean) + new JSONArray(l.curve(today, 14)) + (trend == null ? "null" : new JSONArray(trend).toString()) + new JSONArray(l.lesson(last));
            String want = w.getJSONArray("got") + "" + w.getJSONArray("met") + w.getJSONArray("made") + w.getBoolean("wore") + w.getInt("whole") + w.getInt("loose") + w.getJSONArray("mean") + w.getJSONArray("curve") + (w.isNull("trend") ? "null" : w.getJSONArray("trend").toString()) + w.getJSONArray("lesson");
            Check.must(rest.equals(want), "partida " + i + ":\n" + rest + "\n" + want);
        }
        Check.must(Life.read(l.toString()).toString().equals(l.toString()) && Prize.read(p.toString()).toString().equals(p.toString()), "guardar e reabrir");
        Check.must(Life.text(last).equals(all.getString("last")), "histórico");
        Check.must(bad == 3, "estragadas");
        System.out.println("  ok   vida: " + s.length() + " resumos e " + steps.length() + " partidas guardadas iguais à web, letra por letra");
    }

    /** Uma partida com as mãos: 45 ms tarde e sem nunca apertar a roxa. */
    private static void play(Check.Phone p, boolean purple) throws Exception {
        p.g.key(Game.Key.DOWN); p.step(16);                 // controle na mão: as notas ficam inteiras, sem as de arrastar
        p.g.open("coco-do-lobisomem", 2, 6, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        p.until(() -> p.snd.on, 16, "entrada");
        Rules r = p.g.rules;
        int next = 0, late = purple ? 0 : 45;
        List<int[]> up = new ArrayList<>();
        while (p.g.screen == Game.Screen.PLAY) {
            for (; next < r.notes.length && r.notes[next].ms + late <= p.snd.pos; next++) {
                Rules.Note n = r.notes[next];
                if (!purple && (n.mask >> 5 & 1) != 0) continue;
                for (int l = 0; l < 6; l++) if ((n.mask >> l & 1) != 0) { p.g.colors.color(Board.PICK[Board.idx(6)][l], true); up.add(new int[] {l, (int) p.snd.pos + Math.max(40, n.sus - 80)}); }
            }
            for (int i = up.size() - 1; i >= 0; i--) if (up.get(i)[1] <= p.snd.pos) { p.g.colors.color(Board.PICK[Board.idx(6)][up.get(i)[0]], false); up.remove(i); }
            p.step(16);
        }
        p.step(16); p.step(800);
        Check.must(!p.g.rules.failed(), "a partida apagou em " + r.hits + " de " + r.notes.length + ", " + r.misses + " erros");
    }
    static void screens() throws Exception {
        Map<String, String> prefs = new HashMap<>(Map.of("nick", "Zé do Pífano", "pic", "vo", "split", "0"));
        Check.Phone p = new Check.Phone(800, prefs, null, true);
        p.step(16); p.shot("vida-menu");
        play(p, false);
        Rules r = p.g.rules;
        LifeScreen v = p.g.person;
        Check.must(v.life.n() == 1 && v.life.hits() == r.hits && v.life.lane[5][0] == 0 && v.life.lane[5][1] > 10 && v.last.size() == 1, "partida guardada: " + v.life);
        Check.must(v.last.get(0).off >= 40 && v.last.get(0).off <= 90, "tempo médio: " + v.last.get(0).off);
        Check.must(v.life.toString().equals(prefs.get("life")) && Life.read(prefs.get("life")).toString().equals(prefs.get("life")) && prefs.get("prize").contains("estreia"), "o que ficou guardado: " + prefs);
        Check.must(v.fresh() && p.snd.fx.contains("fim") && !p.snd.fx.contains("cem"), "som do fim: " + p.snd.fx);
        p.shot("vida-resumo");
        for (Library.Song s : p.g.lib.songs) if (s.id.equals("coco-do-lobisomem")) s.part = "baixo";
        play(p, true);
        for (Library.Song s : p.g.lib.songs) s.part = "";
        Check.must(v.life.part.size() == 2 && v.life.part.get(0).name.equals("guitarra") && v.life.part.get(1).name.equals("baixo"), "instrumento de cada partida: " + v.life);
        Check.must(v.life.n() == 2 && v.life.full() == 1 && p.snd.fx.contains("cem"), "100%: " + v.life + p.snd.fx);
        p.shot("vida-resumo-100");
        String was = prefs.get("life");
        p.g.auto = true;                                    // o robô toca, e nada disso é da pessoa
        p.g.open("coco-do-lobisomem", 0, 4, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        p.until(() -> p.g.screen == Game.Screen.END, 200, "robô");
        Check.must(was.equals(prefs.get("life")), "o robô entrou na conta da pessoa");
        p.g.auto = false;
        p.g.toMenu(); p.step(16);
        p.tap(800 - 164 + 20, 30);
        Check.must(p.g.screen == Game.Screen.LIFE, "abrir a página: " + p.g.screen);
        float x = 116, y = 6, step = 568f / v.table.worn.size();
        for (int i = 0; i < 5; i++) { p.tap(x + i * 114 + 50, y + 90); Check.must(v.tab == i, "aba " + i); if (i == 4) for (int k = 0; k < 2; k++) p.tap(x + 20 + (k == 0 ? 0 : 11 * step), y + 140); p.step(16); p.shot("vida-" + i); }
        Check.must(v.prize.wear.toString().equals("[palha, lua]") && prefs.get("prize").contains("[\"palha\",\"lua\"]"), "adornos: " + v.prize.wear);
        p.tap(x + 5 * step + 20, y + 140);                 // óculos redondos, ainda presos
        Check.must(v.prize.wear.size() == 2, "adorno preso não entra: " + v.prize.wear);
        p.tap(x + 2 * 56.8f + 20, y + 118 + 100);
        Check.must("zabumbeira".equals(prefs.get("pic")), "rosto: " + prefs.get("pic"));
        p.typed = "Maria Preá"; p.tap(x + 100, y + 40);
        Check.must(p.g.who().equals("Maria Preá") && prefs.get("nick").equals("Maria Preá") && !prefs.containsKey("name"), "o nome não sai do aparelho: " + prefs.get("nick"));
        p.tap(x + 500, y + 40); p.step(16);
        Check.must(p.g.screen == Game.Screen.MENU, "Pronto volta ao menu");
        p.shot("vida-menu-2");
        prefs.put("life", "{\"v\":1"); prefs.put("last", "[[1]]"); prefs.put("prize", "x");     // estragado: começa de novo, sem travar
        Check.Phone q = new Check.Phone(640, prefs, null, true);
        q.step(16); q.shot("vida-menu-640");
        for (Game.Key k : new Game.Key[] {Game.Key.DOWN, Game.Key.UP, Game.Key.UP, Game.Key.UP, Game.Key.UP, Game.Key.UP, Game.Key.UP, Game.Key.UP, Game.Key.UP, Game.Key.RIGHT, Game.Key.OK}) { q.g.key(k); q.step(16); }
        Check.must(q.g.screen == Game.Screen.LIFE, "o controle não chegou no rosto: " + q.g.screen);
        q.g.key(Game.Key.BACK); q.step(16);
        Check.must(q.g.screen == Game.Screen.MENU, "o vermelho volta ao menu");
        q.tap(640 - 100, 30);
        for (int i = 0; i < 5; i++) { q.tap(36 + i * 114 + 50, y + 90); q.shot("vida-vazia-" + i); }
        Check.must(q.g.person.life.n() == 0 && q.g.screen == Game.Screen.LIFE, "guardado estragado");
        // Na sala, a chave do adorno basta para o outro aparelho desenhar; a que este jogo não conhece não aparece
        Check.server = "http://127.0.0.1:9";                // ninguém atende: as mensagens entram à mão
        Check.Phone s = new Check.Phone(640, new java.util.HashMap<>(), null, true);
        s.web = true;
        String who = "{\"name\":\"%s\",\"pic\":\"%s\",\"diff\":0,\"ready\":false,\"online\":true%s}";
        s.g.net.inbox.add(new JSONObject().put("t", "room").put("room", "FOGO").put("you", 0).put("key", "k").put("phase", "sala").put("song", "coco-do-lobisomem").put("mode", "dupla").put("lanes", 4)
            .put("players", new JSONArray("[" + String.format(who, "Zeca", "saci", ",\"wear\":[\"couro\",\"brasa\"]") + "," + String.format(who, "Maria", "zabumbeira", ",\"wear\":[\"palha\",\"lua\",\"novidade\",7]") + "]")));
        s.step(16); s.shot("vida-sala");
        Check.must(s.g.screen == Game.Screen.ROOM, "sala com adornos: " + s.g.screen);
        s.g.net.inbox.add(new JSONObject("{\"t\":\"load\",\"song\":\"coco-do-lobisomem\",\"diff\":0,\"lanes\":4,\"mode\":\"dupla\"}")); s.step(16);
        Check.must(s.g.board.mate.wear.toString().equals("[palha, lua, novidade]"), "adornos na partida: " + s.g.board.mate.wear);
        s.until(() -> s.g.pending != null, 16, "carregar");
        s.g.net.inbox.add(new JSONObject().put("t", "go").put("at", s.g.net.now(false) + 100));
        s.until(() -> s.g.screen == Game.Screen.PLAY && s.g.rules.hits + s.g.rules.misses > 0, 16, "tocar com os adornos do lado"); s.shot("vida-partida");
        s.g.close();
        System.out.println("  ok   página da pessoa: resumo, 100%, abas, adornos, rosto, nome e guardado estragado");
    }
}
