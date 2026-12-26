package br.guitarrero;

import java.io.File;
import java.io.FileInputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Marcas da música: as contas iguais às da web, a tela com as abas e a troca na sala da Wi-Fi. */
final class ScoresCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static Scores.Row row(JSONArray a, int at) { return new Scores.Row(a.getLong(at), a.getInt(at + 1), a.getInt(at + 2), a.getInt(at + 3), a.getInt(at + 4)); }
    private static String text(JSONArray a) { return a.toString().replace(" ", ""); }

    /** Os casos de tests/scores_test.mjs. */
    static void rules(File f, File charts) throws Exception {
        JSONObject o = new JSONObject(Library.text(new FileInputStream(f)));
        int today = o.getInt("today"), i = 0;
        for (Object x : o.getJSONArray("notes")) {
            JSONArray n = (JSONArray) x;
            Library.Chart c = new Library.Chart();
            c.notes = new JSONObject(Library.text(new FileInputStream(new File(charts, n.getString(0))))).getJSONArray("notes");
            Rules.Note[] l = c.notes(n.getInt(1), n.getInt(2));
            must(Scores.print(l, n.getInt(1), n.getInt(2)).equals(n.getString(3)), "impressão das notas: " + n);
            must(Scores.cap(l) == n.getLong(4), "teto: " + n + " deu " + Scores.cap(l));
        }
        Scores b = new Scores();
        for (Object x : o.getJSONArray("steps")) {
            JSONArray s = (JSONArray) x;
            String k = s.getString(0), what = "passo " + i++ + " " + (s.toString().length() > 300 ? k : s);
            if (k.equals("mine")) b.mine(s.getString(1), s.getString(2), row(s.getJSONArray(3), 0));
            else if (k.equals("friend")) b.friend(s.getString(1), s.getString(2), s.getString(3), row(s.getJSONArray(4), 0));
            else if (k.equals("older")) b.older(s.getString(1), s.getString(2), s.getLong(3), s.getInt(4), s.getInt(5), s.getLong(6));
            else if (k.equals("sweep")) { List<String> l = new ArrayList<>(); for (Object y : s.getJSONArray(1)) l.add((String) y); b.sweep(l); }
            else if (k.equals("read")) b = Scores.read(s.getString(1), today);
            else if (k.equals("heard")) {
                boolean ok = Scores.good(s.getJSONArray(1), today);
                must(ok == (s.getInt(4) == 1), "conferir o que chega, " + what + ": " + s);
                if (ok) b.heard(s.getJSONArray(1), s.getString(2), s.getString(3), today);
            } else {
                JSONArray got = new JSONArray();
                for (Scores.Row r : b.rows(s.getString(1), s.getInt(2) == 1, s.getInt(3), "Eu", "saci", s.getLong(4)))
                    got.put(new JSONArray().put(r.name).put(r.pic).put(r.score).put(r.pct).put(r.stars).put(r.two).put(r.day).put(r.you ? 1 : 0));
                must(text(got).equals(text(s.getJSONArray(5))), what + ": " + got);
            }
            JSONObject all = s.optJSONObject(s.length() - 1);
            if (all == null) continue;
            must(b.toString().equals(all.getString("all")), what + "\n" + b + "\n" + all.getString("all"));
            must(text(new JSONArray(b.tell())).equals(text(all.getJSONArray("tell"))), what + ": o que vai para a sala");
        }
        must(b.toString().equals(o.getString("last")), "fim do roteiro");
        for (Object x : o.getJSONArray("cheers")) { JSONArray c = (JSONArray) x; String s = Scores.cheer(c.getLong(0), c.getLong(1), c.getBoolean(2), c.getLong(3), c.getBoolean(4)); must(s.equals(c.getString(5)), "festa: " + c + " deu " + s); }
        for (Object x : o.getJSONArray("days")) { JSONArray c = (JSONArray) x; must(Scores.when(c.getInt(0), today).equals(c.getString(1)), "dia: " + c); }
        for (int k = 0; k < 2; k++) must(Scores.EMPTY[k].equals(o.getJSONArray("empty").getString(k)), "convite " + k);
        must(new JSONArray().put(Scores.stale(1)).put(Scores.stale(5)).similar(o.getJSONArray("stale")), "contagem antiga");
        System.out.println("  ok   marcas da música: " + i + " passos iguais aos da web, " + o.getJSONArray("notes").length() + " impressões");
    }

    private static final String ID = "0123456789abcdef01234567";
    static void mine(Game g) { g.records.book.mine(ID, "coco-do-lobisomem/1/5", new Scores.Row(5000, 80, 3, 0, Scores.today())); }
    /** Dois aparelhos na mesma sala da Wi-Fi: cada um guardou a marca do outro. E a ligação direta leva o mesmo recado. */
    static void met(Check.Phone a, Check.Phone b) throws Exception {
        for (Check.Phone p : new Check.Phone[] {a, b}) {
            p.until(() -> !p.g.records.book.find(ID).crew.isEmpty(), 16, "as marcas da turma não chegaram");
            Scores.Row r = p.g.records.book.find(ID).crew.get(0);
            must(r.name.equals("Guitarrista Arretado") && r.score == 5000 && p.prefs.get("marcas").contains("Arretado"), "marca da turma: " + p.prefs.get("marcas"));
        }
        b.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); b.g.talk.said("{\"t\":\"files\",\"e\":\"open\"}"); b.step(16);
        must(b.said.get(b.said.size() - 1).getString("k").equals("turma") && b.said.get(b.said.size() - 1).getJSONArray("sheets").getJSONArray(0).getJSONArray(0).getString(0).equals(ID), "o canal abriu: " + b.said);
        String news = "{\"t\":\"files\",\"e\":\"turma\",\"l\":[[\"%s\",%s,90,4,1,0]]}";
        b.g.talk.said(String.format(news, ID, 7000)); b.g.talk.said(String.format(news, ID, "\"9\"")); b.g.talk.said("{\"t\":\"files\",\"e\":\"turma\"}"); b.step(16);
        must(b.g.records.book.find(ID).crew.size() == 2 && b.g.records.book.find(ID).crew.get(0).score == 7000, "pela ligação direta: " + b.g.records.book);
        for (int i = 0; i < 20; i++) b.g.talk.said(String.format(news, ID, 8000 + i));
        b.step(16);
        must(b.g.records.book.find(ID).crew.get(0).score < 8010, "enxurrada de marcas");
    }
    /** O anfitrião passa as marcas adiante, só as que fecham e poucas vezes. */
    static void letters(Online a, Online b) throws Exception {
        JSONArray good = new JSONArray("[[\"" + ID + "\",5000,80,3,0,0]]");
        for (String bad : new String[] {"[]", "[[\"x\",5000,80,3,0,0]]", "[[\"" + ID + "\",-1,80,3,0,0]]", "[[\"" + ID + "\",5000,80,3,0]]", "7"}) a.send(Online.msg("turma", "l", bad.startsWith("[") ? new JSONArray(bad) : (Object) 7));
        a.send(Online.msg("turma", "l", good, "name", "Outra"));
        JSONObject m = Check.next(b, "turma", 5000);
        must(m.getJSONArray("l").similar(good) && !m.has("name") && Lan.sane(m, null, 0), "marcas na sala: " + m);
        must(!Lan.sane(new JSONObject("{\"t\":\"turma\",\"l\":[[1]]}"), null, 0), "anfitrião mandando marca falsa");
    }

    private static void play(Check.Phone p, boolean well) throws Exception {
        p.g.auto = well;                                    // o robô toca, mas quem termina é a pessoa: a marca vale
        if (p.g.screen == Game.Screen.END) p.g.restart(); else p.g.open("coco-do-lobisomem", 1, 5, 0);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "tocar");
        p.g.auto = false;
        while (p.g.screen == Game.Screen.PLAY) p.step(33);
        p.step(16);
    }
    private static void seen(Check.Phone p, String shot) throws Exception { p.step(16); Thread.sleep(300); p.step(16); p.step(16); p.shot(shot); }

    static void screens() throws Exception {
        Check.Phone p = new Check.Phone(800, new HashMap<>(), null, true);
        play(p, false);
        must(p.g.rules.failed() && p.g.records.cheer.contains("Seja a primeira pessoa") && p.g.records.book.maps.isEmpty(), "convite no fim de jogo: " + p.g.records.cheer);
        p.shot("marca-convite");
        play(p, true);
        must(!p.g.rules.failed() && p.g.records.cheer.equals("A primeira marca desta música é sua!"), "primeira marca: " + p.g.records.cheer);
        long top = p.g.rules.score;
        String id = p.g.records.book.maps.get(0).id;
        must(top <= Scores.cap(p.g.chart.notes(1, 5)) && p.prefs.get("best2/coco-do-lobisomem/1/5").startsWith(top + " "), "recorde: " + p.prefs);
        play(p, true);
        must(p.g.records.cheer.isEmpty() && p.g.records.book.find(id).mine.size() == 1, "a mesma marca duas vezes: " + p.g.records.book);
        p.prefs.put("best2/coco-do-lobisomem/1/5", "1000 2");                                        // como se o recorde fosse menor
        for (Object[] f : new Object[][] {{"Zé do Pão", "saci", 900L}, {"Maria", "lobisomem", top - 50}, {"Bia", "", 999999999L}}) p.g.records.book.friend(id, (String) f[0], (String) f[1], new Scores.Row((Long) f[2], 90, 4, 0, Scores.today() - 1));
        play(p, true);
        must(p.g.records.cheer.startsWith("Recorde novo: ") && p.g.records.cheer.endsWith("E o primeiro lugar da turma é seu!"), "festa: " + p.g.records.cheer);
        p.shot("marca-festa");
        p.tap(400 + 104 + 39, 35 + 52 + 16);
        must(p.g.screen == Game.Screen.RANK, "abrir os recordes no fim, ficou em " + p.g.screen);
        seen(p, "marcas-meu");
        must(p.g.records.book.find(id).mine.size() == 2 && p.g.records.book.find(id).mine.get(1).day == 0, "o recorde sem data continua valendo: " + p.g.records.book);
        p.tap(400, 7 + 54 + 15); must(p.g.records.tab == 1, "aba da turma");
        seen(p, "marcas-turma");
        p.tap(400 + 145, 7 + 90 + 14); seen(p, "marcas-turma-vazia");
        p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.END, "voltar ao fim da partida, ficou em " + p.g.screen);
        p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.SONGS, "voltar às músicas");
        p.shot("marcas-lista");
        p.tap((800 - 480) / 2f + 12 * 0.9375f + 11.25f + 235, 87 + 198 + 12); must(p.g.screen == Game.Screen.RANK, "abrir pela lista, ficou em " + p.g.screen);
        p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.SONGS, "voltar à lista");

        // quem já tinha recorde, sem data, no aparelho de antes desta versão
        Map<String, String> old = new HashMap<>();
        old.put("best2/coco-do-lobisomem/1/5", "7650 4"); old.put("best/coco-do-lobisomem/2/5", "900 5"); old.put("marcas", "lixo"); old.put("lanes", "5");
        Check.Phone q = new Check.Phone(640, old, null, true);
        q.step(16); q.tap(80 + 100, 87 + 15);                                                         // Jogo Rápido
        for (Library.Song s : q.g.lib.songs) if (s.id.equals("coco-do-lobisomem")) q.g.song = s;
        q.step(16); q.tap(102.5f + 235, 87 + 198 + 12); seen(q, "marcas-antiga");
        must(q.g.screen == Game.Screen.RANK && q.g.records.book.maps.size() == 1 && q.g.records.book.maps.get(0).mine.get(0).score == 7650, "recorde antigo: " + q.g.records.book);
        q.tap(320 - 212 + 60, 7 + 90 + 14); seen(q, "marcas-regra-antiga");                            // Difícil: só estrelas, da regra antiga
        must(q.g.records.book.maps.size() == 1, "pontos da regra antiga não entram: " + q.g.records.book);
        System.out.println("  ok   recordes: festa, convite, Meu, Da turma, recorde sem data e as duas entradas, telas de 640 e 800");
    }
}
