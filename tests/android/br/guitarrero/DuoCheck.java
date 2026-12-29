package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Os dois músicos da sala de duas pessoas: cena e contas iguais às da web (tests/duo_test.mjs), e uma sala de verdade na Wi-Fi, com as fotos. */
final class DuoCheck {
    static void run(File script) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        new Check.Phone(800, new HashMap<>(), null, true);  // carrega a cena; nenhum quadro ainda
        JSONArray s = o.getJSONArray("scene");
        for (int k = 0; k < s.length(); k++) {
            JSONArray q = s.getJSONArray(k), tags = q.getJSONArray(9), boxes = q.getJSONArray(10);
            int op = q.getInt(0), a = q.getInt(1), b = q.getInt(2), seat = q.getInt(3), duel = q.getInt(4);
            if (op < 2) Cena.pair(a, b, seat, duel); else if (op == 2) Cena.mood(seat, q.getInt(5)); else if (op == 3) Cena.cast(seat, a % 3); else Cena.lead(a, duel);
            for (int i = 0; i < q.getInt(6); i++) Cena.draw(1, 3, (k * 60 + i) * 131, q.getInt(7) == 1 ? 64 : 4, 0);
            Check.must(Cena.list() == q.getInt(8), "passo " + k + ": outra conta de figuras: " + Cena.list() + " x " + q.getInt(8));
            for (int i = 0; i < 4; i++) Check.must(Math.round(Cena.M.getFloat(Cena.tag_at() + i * 4) * 8) == tags.getInt(i), "passo " + k + ": lugar do nome " + i);
            for (int i = 0; i < 8; i++) Check.must(Math.round(Cena.M.getFloat(Cena.box_at() + i * 16) * 8) == boxes.getInt(i), "passo " + k + ": lugar de " + i);
        }
        JSONArray two = new JSONArray("[{\"name\":\"Ana\"},{\"name\":\"Bia\",\"part\":\"baixo\"}]"), m = o.getJSONArray("moods");
        for (int k = 0; k < m.length(); k++) {
            Duo d = new Duo(two, 0, m.getJSONArray(k).getString(0));
            JSONArray l = m.getJSONArray(k).getJSONArray(1);
            for (int i = 0; i < l.length(); i++) {
                JSONArray q = l.getJSONArray(i);
                d.heard(q.getLong(0), q.getLong(1), q.getInt(2), q.getLong(3));
                Check.must(d.mood(1, q.getLong(4)) == q.getInt(5), "placar " + i + ": " + d.mood(1, q.getLong(4)) + " x " + q.getInt(5));
            }
        }
        System.out.println("  ok   duo: " + s.length() + " momentos da cena e as contas da outra pessoa iguais aos da web");
    }

    static void screens() throws Exception { for (float vw : new float[] {640, 800}) for (String mode : new String[] {"duelo", "dupla"}) room(vw, mode); }

    private static void room(float vw, String mode) throws Exception {
        Map<String, String> prefs = new HashMap<>();
        prefs.put("lyrics", "1");
        prefs.put("memeBox", "{\"fav\":[[\"um.mp3\",\"Bode berrando\"],[\"dois.mp3\",\"Galo rouco\"],[\"tres.mp3\",\"Sanfona\"]]}");      // com três favoritos, a listinha não vai ao site
        Check.Phone a = new Check.Phone(vw, prefs, null, true);
        a.web = true; a.join(); a.step(16);
        String shot = "duo-" + mode + "-" + (int) vw;
        Online o = null;
        try {
            a.tap(300 - (800 - vw) / 2, 87 + 33 + 15); a.typed = "Zeca"; a.tap(vw / 2, 35 + 90); a.tap(vw / 2 - 100, 35 + 146);
            a.until(() -> a.g.roomCode() != null, 16, "abrir a sala na Wi-Fi");
            o = new Online("ws://127.0.0.1:" + a.g.lanPort());
            o.enter(Online.msg("join", "v", 3, "name", "Maria Bonita", "pic", "cantora", "part", "guitarra", "room", a.g.roomCode()), "Maria Bonita");
            Check.next(o, "room", 5000);
            a.g.net.send(Online.msg("set", "mode", mode));
            a.until(() -> a.g.roomText().contains("\"mode\":\"" + mode + "\"") && a.g.roomText().contains("Maria"), 16, "escolher " + mode);
            a.g.auto = true;
            // O aparelho daqui ainda pode ter um "set" a caminho, que desfaz o pronto de todos: a outra pessoa só confirma depois de ver o dele
            a.g.net.send(Online.msg("ready", "on", true));
            while (!Check.next(o, "room", 8000).getJSONArray("players").getJSONObject(0).getBoolean("ready")) { }
            o.send(Online.msg("ready", "on", true));
            Check.next(o, "load", 8000); o.send(Online.msg("loaded"));
            a.until(() -> a.g.screen == Game.Screen.PLAY, 12, "começar");
            a.until(() -> a.snd.pos > 9000, 12, "a entrada passar");
            Check.must(a.g.board.duo != null && a.g.board.duo.name[1].equals("Maria Bonita"), "sem o duo");
            for (int k = 1; k <= 24; k++) say(a, o, k, 100 * k, 4 * k <= 40 ? 4 * k : 40, k > 6 ? 2 : 1, 600);
            Check.must((a.g.board.duo.mood(1, a.t) & (Duo.MISS | Duo.DOWN)) == 0, "a outra pessoa não errou");
            a.shot(shot);
            // a voz: os dois botões longe do músico e do nome da outra pessoa, e a listinha de memes aberta manda no toque
            a.g.talk.said("{\"t\":\"conf\",\"mode\":\"ptt\"}"); a.step(12); a.step(12);
            float[] v = {vw - a.g.board.talkX(), a.g.board.talkY(), a.g.board.maskY(), a.g.board.talkR()};
            float man = Cena.M.getFloat(Cena.tag_at() + 8) * 640 / 683;
            Check.must(a.g.board.talk != null && vw - v[0] - v[3] >= Math.max(man + 22, Math.min(vw - 138, man + 37)), "a voz em cima do músico: " + man + " " + (vw - v[0]));
            int was = a.g.talk.filter;
            a.tap(vw - MemeScreen.X, MemeScreen.Y); a.step(12);
            a.shot(shot + "-listinha");
            a.tap(vw - v[0], MemeScreen.TOP + MemeScreen.ROW + 4); a.step(12);
            Check.must(a.g.talk.filter == was, "o toque na listinha trocou o filtro");
            Check.must(a.g.memes.busy(), "o toque na listinha manda o meme");
            a.tap(vw - MemeScreen.X, MemeScreen.Y); a.step(12); a.step(12);      // Parar
            a.tap(vw - v[0], v[2]); a.step(12);
            Check.must(a.g.talk.filter == was + 1, "trocar o filtro");
            a.shot(shot + "-voz");
            a.g.talk.said("{\"t\":\"conf\",\"mode\":\"off\"}"); a.step(12);
            for (int k = 25; k < 30; k++) say(a, o, k, 2400, 0, 1, 560 - k);
            Check.must((a.g.board.duo.mood(1, a.t) & Duo.MISS) != 0, "o erro da outra pessoa não chegou");
            a.shot(shot + "-errou");
            for (int k = 30; k < 50; k++) say(a, o, k, 100 * k, k - 29, 2 * (k - 29) >= 30 ? 8 : 2 * (k - 29) >= 10 ? 4 : 2, 700);
            Check.must((a.g.board.duo.mood(1, a.t) & Duo.STAR) != 0, "o fogo azul da outra pessoa não chegou");
            if (mode.equals("duelo")) { a.g.rules.powers.clear(); a.g.rules.powers.add("susto"); a.step(12); a.g.key(Game.Key.STAR); o.send(Online.msg("cast", "power", "corda")); }
            for (int k = 50; k < 54; k++) say(a, o, k, 100 * k, k - 29, 8, 700);
            a.shot(shot + "-azul");
            if (vw == 800) {                                // em pé: só o músico daqui na frente, e a voz, o filtro e os memes numa coluna à direita
                a.g.talk.said("{\"t\":\"conf\",\"mode\":\"ptt\"}");
                UprightCheck.turn(a, 440, 978);
                for (int i = 0; i < 450; i++) a.step(12);      // um meme a cada 5 s
                Check.must(a.g.screen == Game.Screen.PLAY && a.g.board.tall(), "girar na sala não para a partida: " + a.g.screen);
                a.shot("em-pe-" + shot);
                a.g.touch(7, 440 - a.g.memes.x(), a.g.memes.y(), 0); a.g.touch(7, 0, 0, 2); a.step(12); a.step(12);
                a.shot("em-pe-" + shot + "-listinha");
                int had = a.g.talk.filter;
                a.g.touch(7, 440 - a.g.memes.left() + 60, a.g.memes.top() + MemeScreen.ROW + 4, 0); a.g.touch(7, 0, 0, 2); a.step(12); a.step(12);
                Check.must(a.g.memes.busy() && a.g.talk.filter == had, "a listinha em pé");
                a.shot("em-pe-" + shot + "-meme");
                a.g.talk.said("{\"t\":\"conf\",\"mode\":\"off\"}");
                UprightCheck.turn(a, vw, 360); a.step(12);
            }
            final Online gone = o;
            gone.close();
            a.until(() -> !a.g.board.mate.online, 12, "a outra pessoa cair");
            for (int i = 0; i < 90; i++) a.step(16);
            a.shot(shot + "-caiu");
        } finally { if (o != null) o.close(); a.g.close(); }
        System.out.println("  ok   duo: " + mode + " em " + (int) vw + ", cada um faz o que a sua pessoa faz");
    }
    private static void say(Check.Phone a, Online o, int k, int score, int combo, int mult, int rock) throws Exception {
        o.send(Online.msg("state", "n", k, "at", (long) a.snd.pos, "score", score, "combo", combo, "mult", mult, "rock", rock, "swing", 0));
        for (int i = 0; i < 8; i++) { Thread.sleep(12); a.step(12); }
    }
}
