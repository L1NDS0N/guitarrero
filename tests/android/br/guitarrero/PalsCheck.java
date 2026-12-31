package br.guitarrero;

import java.io.File;
import java.net.ServerSocket;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Quem joga pela internet: o mesmo estado e as mesmas falas da web (tests/pals_test.mjs) e as telas, com as mensagens do servidor entrando à mão. */
final class PalsCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }
    private static Object or(Object o) { return o == null ? JSONObject.NULL : o; }
    private static JSONArray row(Object... l) { JSONArray a = new JSONArray(); for (Object o : l) a.put(or(o)); return a; }

    /** O estado em texto, na mesma ordem da web. */
    static JSONArray dump(Pals f) {
        JSONArray list = new JSONArray(), friends = new JSONArray(), blocked = new JSONArray(), said = new JSONArray(), wait = new JSONArray();
        if (f.list == null) list.put("-"); else for (JSONObject p : f.list) list.put(row(p.optString("id"), Pals.line(p)));
        for (JSONObject p : f.friends) friends.put(row(p.optString("id"), p.optString("state"), p.optBoolean("online"), p.optBoolean("busy"), p.optInt("news"), Pals.friend(p)));
        for (JSONObject p : f.blocked) blocked.put(p.optString("name"));
        if (f.talk != null) { for (JSONObject m : f.talk.list) said.put(row(m.optLong("n"), m.optBoolean("me"), m.optString("text"))); for (JSONObject w : f.talk.wait) wait.put(row(w.optString("text"), w.optLong("c"))); }
        return row(f.id, f.show, f.chat, f.total, f.news(), list, friends, blocked,
            f.who == null ? null : row(f.who.optString("id"), f.who.optString("friend"), Pals.button(f.who.optString("friend")), Pals.record(f.who), Pals.status(f.who)),
            f.talk == null ? null : row(f.talk.id, f.talk.off, said, wait),
            f.dare == null ? null : row(f.dare.id, f.dare.name, f.dare.diff, f.dare.until), f.mine == null ? null : row(f.mine.id, f.mine.name, f.mine.until), Pals.people(f.total, f.show));
    }
    static void run(File script) throws Exception {
        JSONObject both = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        JSONArray all = both.getJSONArray("folk"), chat = both.getJSONArray("papo");
        Pals f = new Pals();
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.getJSONObject(i);
            String text = "";
            if (o.has("tick")) f.tick(o.getLong("tick"));
            else if (o.has("write")) f.write(o.getJSONArray("write").getString(0), o.getJSONArray("write").getLong(1));
            else text = f.got(o.getJSONObject("m"), o.getLong("now"));
            must(text.equals(o.optString("text")), "fala " + i + ": " + text + " x " + o.optString("text"));
            must(dump(f).toString().equals(o.getJSONArray("want").toString()), "passo " + i + " " + o.opt("m") + "\n" + dump(f) + "\n" + o.getJSONArray("want"));
        }
        must(Pals.secs(1).equals("1 s") && Pals.secs(59001).equals("60 s") && Pals.secs(-5).equals("0 s"), "contagem");
        Papo p = new Papo();
        for (int i = 0; i < chat.length(); i++) {
            JSONObject o = chat.getJSONObject(i);
            String act = o.getString("act"), text = "";
            long now = o.getLong("now");
            if (act.equals("got")) text = p.got(o.getJSONObject("m"), now, o.getBoolean("open")); else if (act.equals("read")) p.read(); else p.clear();
            JSONArray l = new JSONArray();
            for (JSONObject m : p.list) l.put(row(m.optLong("n"), m.optBoolean("me"), m.optString("name"), m.optString("text")));
            JSONArray got = row(p.on, p.others, p.news, l, p.bubble(now) == null ? null : p.bubble(now).optString("text"), p.label(), p.hint(1), p.hint(2), p.hint(3));
            must(text.equals(o.getString("text")) && got.toString().equals(o.getJSONArray("want").toString()), "chat da sala " + i + ": " + got + "\n" + o);
        }
        System.out.println("  ok   jogadores: " + all.length() + " passos, e " + chat.length() + " do chat da sala, iguais aos da web");
    }

    /* ---------------------------------------------- telas, com as mensagens entrando à mão */

    private static void account(String who, String pic) throws Exception {
        File f = new File(Check.out, "jogadores-" + who.hashCode() + "-conta.json");
        Files.write(f.toPath(), Online.msg("", "key", (who.replaceAll("[^A-Za-z]", "") + "0123456789012345678901234567890123456789abcd").substring(0, 43), "dev", "abcdef", "rev", 1, "at", System.currentTimeMillis(), "pack", Pack.empty(), "last", new JSONObject()).toString().getBytes("UTF-8"));
        Check.vault = f;
    }
    private static long since;
    /** Numa máquina lenta o caso passa dos 75 s que a conexão espera sem resposta: ela é trocada por outra antes disso. */
    private static void say(Check.Phone p, JSONObject m) {
        long now = System.nanoTime() / 1000000;
        if (now - since > 20000) { since = now; if (p.g.net.me != null) { p.g.net.close(); p.g.net.connect(); } }
        p.g.pals.retryAt = 0;
        p.g.net.inbox.add(new JSONObject(m.toString())); p.step(16);
    }
    private static void back(Check.Phone p) { p.g.key(Game.Key.BACK); p.step(16); }
    private static JSONObject who(String id, String name, String pic) { return Online.msg("", "id", id, "name", name, "pic", pic); }
    private static final String[][] CROWD = {{"Maria Bonita", "cantora"}, {"Seu Tonho", "vo"}, {"Rosa", "saci"}, {"Chico do Pandeiro Afinado", "curupira"}, {"Lia", "lobisomem"}, {"Cícero", "radio"}, {"Dadá", "cantora"}, {"Zumira", "vo"}, {"Bento", "saci"}, {"Tião", "curupira"}, {"Nena", "lobisomem"}};
    private static JSONObject people(int n) {
        JSONArray l = new JSONArray();
        for (int i = 0; i < n; i++) l.put(who("p" + i, CROWD[i][0], CROWD[i][1]).put("busy", i % 4 == 3).put("friend", i == 0 ? "yes" : i == 2 ? "asks" : i == 5 ? "asked" : "no"));
        return Online.msg("people", "at", 0, "total", n, "list", l);
    }
    private static JSONObject friends(int news) {
        return Online.msg("friends", "list", new JSONArray().put(who("p0", "Maria Bonita", "cantora").put("state", "yes").put("online", true).put("busy", false).put("news", news)).put(who("p2", "Rosa", "saci").put("state", "asks").put("online", false).put("busy", false).put("news", 0))
            .put(who("p5", "Cícero", "radio").put("state", "asked").put("online", false).put("busy", false).put("news", 0)).put(who("p9", "Tião", "curupira").put("state", "yes").put("online", false).put("busy", false).put("news", 0)), "blocked", new JSONArray().put(who("p7", "Zumira", "vo")));
    }
    private static JSONObject profile(boolean online, String friend, boolean blocked) {
        return who("p0", "Maria Bonita", "cantora").put("t", "who").put("busy", false).put("online", online).put("friend", friend).put("blocked", blocked).put("wins", 7).put("games", 12)
            .put("got", new JSONArray("[\"estreia\",\"cem\",\"torneio\",\"campeao\"]")).put("best", new JSONArray("[{\"song\":\"coco-do-lobisomem\",\"diff\":2,\"lanes\":4,\"score\":123456,\"stars\":5,\"pct\":98},{\"song\":\"baiao-do-quintal\",\"diff\":1,\"lanes\":5,\"score\":45678,\"stars\":4,\"pct\":91}]"));
    }
    static void screens() throws Exception {
        try (ServerSocket mute = new ServerSocket(0)) {      // atende e não responde: a conexão fica esperando, e as mensagens entram à mão
            Check.server = "http://127.0.0.1:" + mute.getLocalPort();
            for (float vw : new float[] {640, 800}) one(vw);
            for (float vh : new float[] {978, 587}) upright(vh);
        } finally { Check.server = null; Check.vault = null; }
        System.out.println("  ok   jogadores: aviso, lista, perfil, desafio, amigos, conversa e convite");
    }
    private static void one(float vw) throws Exception {
        String size = "-" + (int) vw;
        float x = vw / 2 - 284, c = vw / 2;
        Map<String, String> prefs = new HashMap<>(Map.of("name", "Zé do Pífano", "pic", "vo"));
        Check.vault = new File(Check.out, "jogadores-sem-conta.json"); Check.vault.delete();
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        p.step(16); p.shot("jogadores-menu" + size);
        Check.square(p, p.g.cups == null ? 1 : 2); must(p.g.screen == Game.Screen.PALS && p.g.net.me == null, "sem conta, a tela explica e o servidor não sabe de nada: " + p.g.screen); p.shot("jogadores-sem-conta" + size);
        p.tap(c + 100, 55 + 210); must(p.g.screen == Game.Screen.CLOUD, "fazer a conta daqui: " + p.g.screen); back(p); must(p.g.screen == Game.Screen.PALS, "e voltar para cá");
        back(p); must(p.g.screen == Game.Screen.MENU, "voltar ao menu"); p.g.close();

        account("Ze", "vo");
        p = new Check.Phone(vw, prefs, null, true);
        Game g = p.g;
        PalsScreen f = g.pals;
        p.step(16); p.step(16); must(g.screen == Game.Screen.PALS && g.net.me == null, "quem já tem conta lê o aviso antes de aparecer"); p.shot("jogadores-aviso" + size);
        back(p); p.step(16); must(g.screen == Game.Screen.MENU && g.net.me == null, "voltar sem escolher: fica fora, e o aviso não insiste");
        Check.square(p, p.g.cups == null ? 1 : 2); p.tap(x + 100, 45 + 228);
        must(prefs.get("folk").equals("1") && g.net.me != null && !g.net.me.getBoolean("show") && g.net.me.getString("name").equals("Zé do Pífano") && g.net.me.getString("key").length() == 43, "ficar fora da lista já vai no cumprimento: " + g.net.me);
        p.shot("jogadores-chamando" + size);
        for (String k : prefs.values()) must(!k.contains(g.net.me.getString("key")), "a chave não vai para as preferências");
        say(p, Online.msg("me", "id", "eu", "show", false, "chat", true)); must(!g.net.me.has("show"), "a escolha vale uma vez");
        say(p, people(0)); p.shot("jogadores-ninguem" + size);
        say(p, Online.msg("me", "id", "eu", "show", true, "chat", true)); say(p, people(11)); p.shot("jogadores-lista" + size);
        p.tap(x + 540, 6 + 312); p.shot("jogadores-pagina-2" + size); p.tap(x + 540, 6 + 312);
        p.tap(x + 100, 6 + 47 + 80); say(p, profile(true, "yes", false)); must(f.data.who.getString("name").equals("Maria Bonita"), "perfil"); p.shot("jogadores-perfil" + size);
        p.tap(x + 400, 6 + 58 + 48 + 37 + 37 + 38 + 20);
        say(p, Online.msg("daring", "id", "p0", "name", "Maria Bonita", "ms", 60000)); p.shot("jogadores-esperando" + size);
        say(p, Online.msg("dare-end", "id", "p0", "name", "Maria Bonita", "why", "recusou")); p.shot("jogadores-recusou" + size);
        say(p, profile(false, "asks", false)); p.shot("jogadores-perfil-fora" + size); say(p, profile(false, "no", true)); p.shot("jogadores-bloqueado" + size); say(p, profile(true, "yes", false));
        // conversa: palavra sem fim, emoji, o que falta ir, recusa e o rolar
        p.tap(x + 60, 6 + 52 + 70 + 19);
        long now = System.currentTimeMillis();
        JSONArray l = new JSONArray();
        String[] talk = {"Oi! Bora um desafio hoje de noite?", "Bora 🎸 mas pega leve comigo, que eu ainda tô aprendendo aquela parte do meio, com as três notas juntas.", "kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk", "Combinado"};
        for (int i = 0; i < 4; i++) l.put(Online.msg("", "n", i + 1, "me", i % 2 == 1, "text", talk[i], "at", i == 0 ? now - 3 * 86400000L : now - 600000 + i * 60000));
        say(p, Online.msg("chat", "id", "p0", "name", "Maria Bonita", "pic", "cantora", "off", false, "list", l)); p.shot("jogadores-conversa" + size);
        must(f.data.talk != null && f.data.talk.list.size() == 4, "conversa");
        p.typed = "  Escrito sem conexão  "; p.tap(x + 460, 6 + 310); p.step(16); must(f.data.talk.wait.isEmpty(), "sem conexão não finge que foi"); p.shot("jogadores-sem-conexao" + size);
        for (int i = 5; i < 30; i++) say(p, Online.msg("said", "id", "p0", "name", "Maria Bonita", "n", i, "me", i % 3 == 0, "text", "Mensagem " + i, "at", now));
        p.step(16); p.shot("jogadores-conversa-longa" + size);
        g.touch(0, c, 150, 0); for (int i = 0; i < 12; i++) { g.touch(0, c, 150 + i * 10, 1); p.step(16); } g.touch(0, c, 260, 2); p.step(16); must(f.log.scroll > 60, "arrastar a conversa: " + f.log.scroll); p.shot("jogadores-conversa-acima" + size);
        say(p, Online.msg("me", "id", "eu", "show", true, "chat", false)); p.shot("jogadores-chat-desligado" + size); say(p, Online.msg("me", "id", "eu", "show", true, "chat", true));
        back(p); must(f.data.who != null && f.data.talk == null, "da conversa ao perfil"); back(p); must(f.data.who == null && g.screen == Game.Screen.PALS, "do perfil à lista");
        say(p, friends(3)); p.tap(x + 240, 6 + 47 + 16); say(p, friends(3)); p.shot("jogadores-amigos" + size); must(f.data.news() == 4, "novidades");
        back(p); must(g.screen == Game.Screen.MENU, "da lista ao menu"); p.step(16); p.shot("jogadores-menu-novas" + size);
        // convite: aparece por cima, e o toque que já vinha não conta
        JSONObject dared = who("p0", "Maria Bonita", "cantora").put("t", "dared").put("friend", true).put("song", "coco-do-lobisomem").put("diff", 2).put("lanes", 4).put("ms", 60000);
        say(p, dared); p.shot("jogadores-convite" + size); f.callAt = PalsScreen.clock(); p.tap(c + 80, 62 + 184); must(f.calling(), "toque de antes do convite");
        Thread.sleep(520); p.tap(c + 80, 62 + 184); must(!f.calling() && g.screen == Game.Screen.MENU, "aceitar");
        say(p, dared); back(p); must(!f.calling() && g.screen == Game.Screen.MENU, "voltar recusa, e não sai do jogo");
        say(p, dared.put("song", "nova-demais")); must(!f.calling(), "música que este jogo não tem");
        // a sala do desafio, o resultado e a revanche
        JSONArray two = new JSONArray().put(who("eu", "Zé do Pífano", "vo").put("ready", false).put("online", true).put("diff", 1)).put(who("p0", "Maria Bonita", "cantora").put("ready", true).put("online", true).put("diff", 1));
        JSONObject room = Online.msg("room", "room", "SACI", "key", "k", "you", 0, "players", two, "mode", "desafio", "song", "coco-do-lobisomem", "lanes", 4, "three", true, "same", true, "open", false, "phase", "sala");
        g.auto = true;
        say(p, new JSONObject(room.toString()).put("phase", "carregando")); must(g.screen == Game.Screen.MENU, "sem sala de espera");
        say(p, Online.msg("load", "song", "coco-do-lobisomem", "diff", 1, "lanes", 4, "mode", "desafio"));
        for (int i = 0; i < 4000 && !g.waiting(); i++) { Thread.sleep(5); p.step(16); }
        say(p, Online.msg("go", "at", System.currentTimeMillis() + 200)); p.until(() -> g.screen == Game.Screen.PLAY, 16, "largar o desafio");
        p.tap(c, 200); for (int i = 0; i < 500; i++) p.step(33); g.board.talk = false; g.board.mask = "saci"; p.shot("jogadores-partida" + size);
        // chat da sala: só aparece se o servidor sabe; durante a música, frases de um toque e balão
        say(p, Online.msg("papo-on", "on", true, "others", 0)); p.shot("conversa-ninguem" + size); say(p, Online.msg("papo-on", "on", true, "others", 1)); int hits = g.rules.misses;
        say(p, Online.msg("papo", "me", false, "n", 1, "name", "Maria Bonita", "pic", "cantora", "text", "Segura essa parte que ela é braba demais, viu?", "at", 1)); p.shot("conversa-balao" + size);
        p.tap(vw - 167, 169); p.shot("conversa-frases" + size); p.tap(vw - 144 + 30, 72 + 17); must(!g.papos.touch(vw - 144 + 30, 72 + 17), "a frase fecha a lista");
        g.board.pins = true; g.board.size(vw, 360, 4); g.papos.touch(vw - 167, 169); p.step(16); p.shot("conversa-pinos" + size); g.papos.touch(vw - 167, 169); g.board.pins = false; g.board.size(vw, 360, 4); p.step(16);
        // com a turma, o botão fica no lugar
        JSONArray eight = new JSONArray();
        Board.Mate[] crowd = new Board.Mate[8];
        for (int i = 0; i < 8; i++) { crowd[i] = new Board.Mate(); crowd[i].name = "Pessoa " + i; crowd[i].pic = "saci"; crowd[i].score = 900 * i; eight.put(who(i == 0 ? "eu" : "p" + i, "Pessoa " + i, i % 2 == 0 ? "saci" : "cantora").put("ready", i % 3 == 0).put("online", true).put("diff", 1).put("left", false).put("failed", false).put("score", 9000 - i * 700).put("pct", 90 - i).put("place", i + 1)); }
        g.board.mate.crowd = crowd; p.step(16); p.shot("conversa-turma" + size);
        p.tap(vw - 167, 169); p.step(16); p.shot("conversa-turma-frases" + size); must(g.papos.touch(vw - 144 + 30, 72 + 17), "a frase, com a turma na tela"); g.board.mate.crowd = null; p.step(16);
        must(g.screen == Game.Screen.PLAY && g.rules.misses == hits, "falar não erra nota");
        say(p, dared.put("song", "coco-do-lobisomem")); must(g.screen == Game.Screen.PLAY && f.calling(), "convite não interrompe a música"); f.refuse();
        say(p, Online.msg("result", "tie", false, "more", false, "total", JSONObject.NULL, "mode", "desafio", "winner", "Maria Bonita", "you", 0, "won", false, "failed", false, "team", 0,
            "players", new JSONArray("[{\"name\":\"Zé do Pífano\",\"pic\":\"vo\",\"left\":false,\"score\":4200,\"pct\":80,\"failed\":false},{\"name\":\"Maria Bonita\",\"pic\":\"cantora\",\"left\":false,\"score\":5200,\"pct\":88,\"failed\":false}]")));
        say(p, room); must(g.screen == Game.Screen.END, "resultado"); p.shot("jogadores-resultado" + size);
        p.tap(c - 190 + 88 + 40, 50 + 210); must(g.screen == Game.Screen.PALS, "ver o perfil de quem jogou"); say(p, profile(true, "yes", false)); say(p, room); must(g.screen == Game.Screen.PALS, "a sala não tira do perfil"); back(p); must(g.screen == Game.Screen.END, "do perfil ao resultado: " + g.screen);
        p.tap(vw - 70, 28); must(g.screen == Game.Screen.PAPO, "conversa pelo resultado: " + g.screen);
        for (int i = 2; i < 12; i++) say(p, Online.msg("papo", "me", i % 3 == 0, "n", i, "name", i % 3 == 0 ? "Zé do Pífano" : "Maria Bonita", "pic", "cantora", "text", i == 7 ? "Essa eu quase que perdia, mas a sanfona me segurou no fim. Mais uma?" : "Mensagem " + i, "at", i)); p.shot("conversa" + size);
        p.tap(x + 60, 6 + 262 - 30); p.shot("conversa-denunciar" + size); p.tap(x + 300, 6 + 310); say(p, Online.msg("papo-reported", "n", 11, "name", "Maria Bonita", "kept", true)); must(g.papos.papo.list.size() == 3, "não lê mais: " + g.papos.papo.list.size()); p.shot("conversa-denunciada" + size);
        back(p); must(g.screen == Game.Screen.END, "da conversa ao resultado");
        p.tap(c + 80, 50 + 210); must(g.screen == Game.Screen.ROOM, "revanche"); say(p, Online.msg("papo", "me", false, "n", 20, "name", "Maria Bonita", "pic", "cantora", "text", "Bora de novo?", "at", 1)); say(p, Online.msg("stands", "n", 0, "open", true, "on", true, "next", 0, "view", false)); shot(p, "jogadores-sala" + size); apart(p, "sala" + size);
        p.tap(c + 4 + 266 - 34, 6 + 54 + 17); must(g.screen == Game.Screen.PALS, "perfil pela sala"); say(p, profile(true, "yes", false)); back(p); must(g.screen == Game.Screen.ROOM, "do perfil à sala"); back(p);
        // a turma: o perfil se abre na plaquinha, e a conversa cabe no resultado
        JSONObject all = Online.msg("room", "room", "FOGO", "key", "k", "you", 0, "players", eight, "mode", "duelo", "song", "coco-do-lobisomem", "lanes", 4, "three", true, "same", false, "open", true, "phase", "sala", "size", 8, "sizes", new JSONArray("[8]"));
        g.go(Game.Screen.MENU); say(p, all); say(p, Online.msg("papo-on", "on", true, "others", 7)); say(p, Online.msg("papo", "me", false, "n", 30, "name", "Pessoa 3", "pic", "cantora", "text", "Todo mundo pronto?", "at", 1)); p.shot("conversa-turma-sala" + size);
        p.tap(c - 270 + 137 + 60, 6 + 48 + 11); must(g.screen == Game.Screen.PALS, "perfil pela plaquinha: " + g.screen); say(p, profile(true, "yes", false)); back(p); must(g.screen == Game.Screen.ROOM, "do perfil à sala da turma");
        say(p, Online.msg("result", "more", false, "total", JSONObject.NULL, "mode", "duelo", "winner", "Pessoa 0", "you", 0, "won", true, "failed", false, "team", 0, "players", eight)); p.shot("conversa-turma-resultado" + size); back(p); p.step(16);
        // some da lista ao sair do aplicativo, e volta sozinho
        g.pause(); must(!g.net.open(), "fora da tela, desliga"); p.step(16); must(f.data.id == null && g.net.me != null, "e se apresenta de novo");
        say(p, Online.msg("me", "id", JSONObject.NULL)); must(f.data.id == null, "conta não reconhecida");
        deal(p, size);
        g.close();
    }

    /** Com o celular em pé (#110): uma coluna só, e nada sai da tela. */
    private static void upright(float vh) throws Exception {
        String size = "-em-pe-" + (int) vh;
        Map<String, String> prefs = new HashMap<>(Map.of("name", "Zé do Pífano", "pic", "vo", "lanes", "4"));
        Check.vault = new File(Check.out, "jogadores-sem-conta.json"); Check.vault.delete();
        Check.Phone p = UprightCheck.phone(440, vh, prefs);
        shot(p, "jogadores-menu" + size);
        p.g.pals.open(); p.step(16); must(p.g.screen == Game.Screen.PALS, "abrir"); shot(p, "jogadores-sem-conta" + size); p.g.close();
        account("Ze", "vo");
        p = UprightCheck.phone(440, vh, prefs);
        Game g = p.g;
        PalsScreen f = g.pals;
        p.step(16); p.step(16); if (g.screen != Game.Screen.PALS) f.open(); p.step(16); shot(p, "jogadores-aviso" + size);
        UprightCheck.tap(p, 90, 180 - 157 + 44 + 228); must(prefs.get("folk").equals("1") && g.net.me.optBoolean("show"), "aparecer na lista, em pé");
        float y = 180 - PalsScreen.UP_H / 2;
        say(p, Online.msg("me", "id", "eu", "show", true, "chat", true)); say(p, people(11)); shot(p, "jogadores-lista" + size);
        UprightCheck.tap(p, 0, y + 47 + 76 + 20); say(p, profile(true, "yes", false)); must(f.data.who.getString("id").equals("p0"), "perfil"); shot(p, "jogadores-perfil" + size);
        say(p, Online.msg("dare-end", "id", "p0", "name", "Maria Bonita", "why", "recusou")); shot(p, "jogadores-recusou" + size);
        say(p, profile(false, "asks", false)); shot(p, "jogadores-perfil-fora" + size); say(p, profile(false, "no", true)); shot(p, "jogadores-bloqueado" + size); say(p, profile(true, "yes", false));
        UprightCheck.tap(p, -150, y + 52 + 70 + 19);
        long now = System.currentTimeMillis();
        JSONArray l = new JSONArray();
        for (int i = 1; i < 16; i++) l.put(Online.msg("", "n", i, "me", i % 3 == 0, "text", i == 13 ? "Bora 🎸 mas pega leve comigo, que eu ainda tô aprendendo aquela parte do meio." : "Mensagem " + i, "at", now));
        say(p, Online.msg("chat", "id", "p0", "name", "Maria Bonita", "pic", "cantora", "off", false, "list", l)); must(f.data.talk != null && f.log.more(), "conversa"); shot(p, "jogadores-conversa" + size);
        back(p); back(p); UprightCheck.tap(p, 100, y + 47 + 16); say(p, friends(3)); shot(p, "jogadores-amigos" + size); back(p); must(g.screen == Game.Screen.MENU, "da lista ao menu: " + g.screen); p.step(16); shot(p, "jogadores-menu-novas" + size);
        say(p, who("p0", "Maria Bonita da Silva", "cantora").put("t", "dared").put("friend", true).put("song", "coco-do-lobisomem").put("diff", 2).put("lanes", 4).put("ms", 60000)); shot(p, "jogadores-convite" + size);
        Thread.sleep(520); UprightCheck.tap(p, 60, 62 + 184); must(!f.calling() && g.screen == Game.Screen.MENU, "aceitar, em pé");
        // partida com o chat, resultado, conversa e sala
        JSONArray two = new JSONArray().put(who("eu", "Zé do Pífano", "vo").put("ready", false).put("online", true).put("diff", 1).put("way", "toque")).put(who("p0", "Maria Bonita", "cantora").put("ready", true).put("online", true).put("diff", 1).put("way", "toque"));
        JSONObject room = Online.msg("room", "room", "SACI", "key", "k", "you", 0, "players", two, "mode", "desafio", "song", "coco-do-lobisomem", "lanes", 4, "three", true, "same", true, "open", false, "arrows", "cada", "hands", "cada", "phase", "sala");
        g.auto = true;
        say(p, new JSONObject(room.toString()).put("phase", "carregando")); say(p, Online.msg("load", "song", "coco-do-lobisomem", "diff", 1, "lanes", 4, "mode", "desafio", "arrows", "cada", "hands", "cada"));
        for (int i = 0; i < 4000 && !g.waiting(); i++) { Thread.sleep(5); p.step(16); }
        say(p, Online.msg("go", "at", System.currentTimeMillis() + 200)); p.until(() -> g.screen == Game.Screen.PLAY, 16, "largar o desafio");
        p.tap(220, 200); for (int i = 0; i < 500; i++) p.step(33);
        say(p, Online.msg("papo-on", "on", true, "others", 1)); say(p, Online.msg("papo", "me", false, "n", 1, "name", "Maria Bonita", "pic", "cantora", "text", "Segura essa parte que ela é braba demais, viu?", "at", 1)); p.shot("conversa-balao" + size);
        p.tap(440 - 30, 354); p.shot("conversa-frases" + size); must(g.papos.touch(288 + 100, 100 + 38 + 17), "a quarta frase, na segunda linha"); must(!g.papos.touch(288 + 100, 100 + 38 + 17), "a frase fecha a lista");
        say(p, Online.msg("result", "tie", false, "more", false, "total", JSONObject.NULL, "mode", "desafio", "winner", "Maria Bonita", "you", 0, "won", false, "failed", false, "team", 0,
            "players", new JSONArray("[{\"name\":\"Zé do Pífano\",\"pic\":\"vo\",\"left\":false,\"score\":4200,\"pct\":80,\"failed\":false},{\"name\":\"Maria Bonita\",\"pic\":\"cantora\",\"left\":false,\"score\":5200,\"pct\":88,\"failed\":false}]")));
        say(p, room); must(g.screen == Game.Screen.END, "resultado"); shot(p, "jogadores-resultado" + size);
        g.papos.open(); p.step(16); must(g.screen == Game.Screen.PAPO, "conversa"); shot(p, "conversa" + size); back(p);
        g.go(Game.Screen.ROOM); say(p, room); say(p, Online.msg("papo", "me", false, "n", 20, "name", "Maria Bonita", "pic", "cantora", "text", "Bora de novo?", "at", 1)); say(p, Online.msg("stands", "n", 0, "open", true, "on", true, "next", 0, "view", false)); shot(p, "jogadores-sala" + size); apart(p, "sala" + size);
        deal(p, size);
        g.close();
    }
    /** Os ajustes da sala (#192): cada valor abre a janela com as opções à vista, e um toque escolhe; quem não abriu a sala só vê os seus. */
    private static void deal(Check.Phone p, String size) throws Exception {
        Game g = p.g;
        JSONArray two = new JSONArray().put(who("eu", "Zé", "vo").put("ready", false).put("online", true).put("diff", 1).put("way", "toque").put("part", "baixo")).put(who("p0", "Maria", "cantora").put("ready", false).put("online", true).put("diff", 1).put("way", "toque").put("part", "guitarra"));
        JSONObject room = Online.msg("room", "room", "SACI", "key", "k", "you", 0, "players", two, "mode", "dupla", "song", "coco-do-lobisomem", "lanes", 4, "three", true, "same", false, "size", 2, "sizes", new JSONArray("[2,3,4,6,8]"), "open", false, "arrows", "cada", "hands", "dedos", "phase", "sala");
        say(p, room); must(g.screen == Game.Screen.ROOM, "sala: " + g.screen);
        for (String open : new String[] {"Setas: cada um", "Polegares", "2 pessoas"}) {
            Check.on(p, open); p.step(16); must(Check.has(p, "Com setas") && Check.has(p, "Gestos na câmera") && Check.has(p, "8") && Check.has(p, "Lado a lado"), open + " não mostra as opções");
            if (open.startsWith("Setas")) { shot(p, "sala-ajustes" + size); apart(p, "ajustes da sala" + size); }
            must(Check.has(p, "Fechar"), "sem o X"); back(p); p.step(16); must(g.screen == Game.Screen.ROOM && !Check.has(p, "Com setas"), "voltar fecha só a janela");
        }
        Check.on(p, "Setas: cada um"); Check.on(p, "Lado a lado"); p.step(16); must("1".equals(p.prefs.get("rival")), "um toque escolhe: " + p.prefs.get("rival"));
        say(p, room.put("you", 1)); p.step(16); must(!Check.has(p, "Com setas") && !Check.has(p, "8") && Check.has(p, "Lado a lado"), "quem entrou mexe só no que é seu"); back(p);
    }
    /** Nenhum botão por cima de outro. */
    private static void apart(Check.Phone p, String name) {
        java.util.List<float[]> l = p.g.places();
        for (int i = 0; i < l.size(); i++) for (int k = 0; k < i; k++) { float[] a = l.get(i), b = l.get(k); must(a[0] + 1 >= b[0] + b[2] || b[0] + 1 >= a[0] + a[2] || a[1] + 1 >= b[1] + b[3] || b[1] + 1 >= a[1] + a[3], name + ": botão em cima de outro, " + java.util.Arrays.toString(a) + java.util.Arrays.toString(b)); }
    }
    /** A foto, e a certeza de que todo botão cabe na tela. */
    private static void shot(Check.Phone p, String name) throws Exception {
        p.shot(name);
        for (float[] b : p.g.places()) must(b[0] >= 0 && (b[0] + b[2]) * p.g.zoom <= p.vw + 0.5f && b[1] + p.g.lift >= 0 && (b[1] + b[3] + p.g.lift) * p.g.zoom <= p.vh + 0.5f, name + ": botão fora da tela, " + java.util.Arrays.toString(b));
    }

    /* ---------------------------------------------- dois aparelhos no servidor de verdade: tests/folk_online.mjs */

    static void online(String url) throws Exception {
        Check.server = url; Cloud.soon = 60;
        Check.Phone a = phone("Ana", "cantora"), b = phone("Bento", "saci");
        Check.Phone[] two = {a, b};
        Pals fa = a.g.pals.data, fb = b.g.pals.data;
        must(!fa.id.equals(fb.id) && fa.id.matches("[0-9a-f]{16}"), "número público");
        String hers = fb.id;
        both(two, () -> fa.list != null && fa.list.size() == 1 && fa.list.get(0).optString("name").equals("Bento"), "a lista");
        a.tap(400 - 184, 6 + 47 + 80); both(two, () -> fa.who != null, "o perfil"); a.shot("online-perfil");
        must(fa.who.getString("id").equals(hers) && fa.who.getBoolean("online"), "perfil: " + fa.who);
        a.tap(400 - 184, 6 + 52 + 70 + 19); both(two, () -> fb.news() == 1, "o pedido de amizade");
        b.tap(400 - 284 + 240, 6 + 47 + 16); b.tap(400 - 184, 6 + 47 + 80); both(two, () -> fb.who != null, "perfil de quem pediu"); b.tap(400 - 284 + 80, 6 + 52 + 70 + 19);
        both(two, () -> fa.who != null && fa.who.optString("friend").equals("yes") && fb.who.optString("friend").equals("yes"), "amizade");
        a.tap(400 - 284 + 60, 6 + 52 + 70 + 19); both(two, () -> fa.talk != null, "abrir a conversa");
        a.typed = "Oi, Bento! Bora?"; a.tap(400 + 176, 6 + 310); both(two, () -> fb.news() == 1 && fa.talk.wait.isEmpty() && fa.talk.list.size() == 1, "a mensagem chega e some do Enviando");
        b.tap(400 - 284 + 60, 6 + 52 + 70 + 19); both(two, () -> fb.talk != null && fb.talk.list.size() == 1 && fb.news() == 0, "ler");
        must(fb.talk.list.get(0).getString("text").equals("Oi, Bento! Bora?"), "texto: " + fb.talk.list); b.typed = "Bora 🎸"; b.tap(400 + 176, 6 + 310); both(two, () -> fa.talk.list.size() == 2, "a resposta");
        b.g.key(Game.Key.BACK); b.step(16); b.tap(400 + 260, 6 + 312);
        a.g.key(Game.Key.BACK); a.step(16);
        // desafio: aceita, toca, resultado, revanche
        a.g.auto = b.g.auto = true;
        for (int k = 0; k < 2; k++) {
            if (k == 0) {
                a.tap(400 + 142, 6 + 58 + 48 + 16);          // a mais curta
                a.tap(400 + 142, 6 + 58 + 48 + 37 + 37 + 38 + 20); both(two, () -> fa.mine != null && fb.dare != null, "o convite"); b.step(16); b.shot("online-convite");
                Thread.sleep(520); b.tap(400 + 80, 62 + 184);
            } else { a.tap(400 + 80, 50 + 210); must(a.g.screen == Game.Screen.ROOM, "revanche: " + a.g.screen); b.tap(400 + 80, 50 + 210); }
            both(two, () -> a.g.screen == Game.Screen.PLAY && b.g.screen == Game.Screen.PLAY, "largar o desafio");
            both(two, () -> a.g.papos.papo.others == 1 && b.g.papos.papo.others == 1, "chat da sala");
            if (k == 0) { while (a.g.rules.now < 500) { for (Check.Phone p : two) p.step(16); Thread.sleep(16); } a.tap(a.g.width() - 167, 169); a.tap(a.g.width() - 144 + 30, 72 + 17); both(two, () -> b.g.papos.papo.news == 1 && b.g.papos.papo.list.get(0).optString("text").equals("Boa!"), "frase durante a música"); b.shot("online-balao"); }
            if (k == 1) { for (int i = 0; i < 2 && a.g.screen != Game.Screen.MENU; i++) { a.g.key(Game.Key.BACK); a.step(16); } break; }       // a segunda só até começar
            must(a.g.rules.powers == null || a.g.rules.powers.isEmpty(), "sem feitiço");
            long last = System.nanoTime(), end = last + 70_000_000_000L;
            while ((a.g.resultText() == null || b.g.resultText() == null) && System.nanoTime() < end) { Thread.sleep(8); long now = System.nanoTime(); int ms = (int) ((now - last) / 1000000); for (Check.Phone p : two) p.step(ms); last += ms * 1000000L; }
            must(a.g.resultText() != null && a.g.resultText().contains("desafio"), "resultado: " + a.g.resultText()); for (Check.Phone p : two) p.step(16); a.shot("online-resultado"); must(!a.g.resultText().equals(b.g.resultText()), "cada um vê o seu");
        }
        must(a.g.screen == Game.Screen.MENU, "sair do desafio: " + a.g.screen); both(two, () -> b.g.screen == Game.Screen.END, "quem fica vê o resultado"); b.g.key(Game.Key.BACK); b.step(16);
        // some da lista, sai do aplicativo, bloqueia
        Check.square(a, a.g.cups == null ? 1 : 2); both(two, () -> fa.list != null && fa.list.size() == 1, "de volta à lista"); a.tap(400 - 184, 6 + 47 + 80); both(two, () -> fa.who != null && fa.who.optInt("games") >= 1, "vitórias contadas: " + fa.who);
        b.g.pause(); a.g.key(Game.Key.BACK); a.step(16);
        a.until(() -> fa.list != null && fa.list.isEmpty(), 60, "quem sai do aplicativo sai da lista");
        both(two, () -> fb.id != null && fa.list.size() == 1, "e volta com ele");
        a.tap(400 - 184, 6 + 47 + 80); both(two, () -> fa.who != null, "perfil de novo"); a.tap(400 - 284 + 150, 6 + 296 + 19); a.tap(400 - 284 + 150, 6 + 296 + 19); both(two, () -> fa.blocked.size() == 1 && fb.friends.isEmpty(), "bloquear desfaz a amizade");
        for (Check.Phone p : two) for (String l : p.logs) must(!l.contains(p.g.cloud.secret()), "chave no registro");
        for (Check.Phone p : two) p.g.close();
        System.out.println("  ok   jogadores: dois aparelhos no servidor, da conta ao desafio, com chat, revanche e bloqueio");
    }
    private static Check.Phone phone(String name, String pic) throws Exception {
        Check.vault = new File(Check.out, "online-" + name + "-conta.json"); Check.vault.delete();
        Check.Phone p = new Check.Phone(800, new HashMap<>(Map.of("name", name, "pic", pic)), null, true);
        p.step(16); p.g.cloud.create(); p.until(() -> p.g.cloud.on() && !p.g.cloud.asking, 16, "conta: " + p.g.cloud.notice);
        p.until(() -> p.g.screen == Game.Screen.PALS, 16, "o aviso"); p.tap(400 + 100, 45 + 228); p.until(() -> p.g.pals.data.id != null, 16, "apresentar-se");
        return p;
    }
    private static void both(Check.Phone[] l, java.util.function.BooleanSupplier ok, String what) throws Exception {
        for (int i = 0; i < 1500 && !ok.getAsBoolean(); i++) { for (Check.Phone p : l) p.step(5); Thread.sleep(5); }
        must(ok.getAsBoolean(), what + ", ficaram em " + l[0].g.screen + " e " + l[1].g.screen + ": " + l[0].g.pals.data.talk + " " + dump(l[0].g.pals.data) + " " + dump(l[1].g.pals.data));
        for (Check.Phone p : l) p.step(5);
    }

    /** Chat na sala da Wi-Fi: o anfitrião do aplicativo no lugar do servidor, e o que ele manda passa pela peneira de Lan. */
    static void wifi() throws Exception {
        LanHost h = new LanHost(Check.SONGS, 9, new java.util.ArrayList<>(), 600, 5000, 50);
        Online a = new Online("ws://127.0.0.1:" + h.start()), b = new Online("ws://127.0.0.1:" + h.port());
        try {
            a.enter(Online.msg("create", "v", 2, "name", "Ana", "pic", "saci"), "Ana");
            JSONObject room = wait(a, "room", null);
            a.send(Online.msg("papo-on", "on", true)); must(wait(a, "papo-on", room).getInt("others") == 0, "sozinha");
            a.send(Online.msg("papo", "text", "tem alguém?")); must(wait(a, "papo", room).getBoolean("me"), "a própria volta");
            b.enter(Online.msg("join", "v", 2, "name", "Bia", "room", room.getString("room")), "Bia"); room = wait(b, "room", null);
            b.send(Online.msg("papo-on", "on", true)); must(wait(b, "papo-on", room).getInt("others") == 1, "duas"); wait(a, "papo-on", room);
            b.send(Online.msg("papo", "text", " boa\u202e  noite\n🎸 ")); JSONObject m = wait(a, "papo", room);
            must(m.getString("text").equals("boa noite 🎸") && m.getString("name").equals("Bia") && !m.getBoolean("me") && m.getInt("n") == 2, "texto limpo: " + m);
            for (int i = 0; i < 9; i++) a.send(Online.msg("papo", "text", "m" + i));
            for (JSONObject x = wait(a, "papo", room); x.isNull("err"); x = wait(a, "papo", room)) must(!x.getString("text").equals("m8"), "limite");
            must(wait(b, "papo", room).getBoolean("me") && wait(b, "papo", room).getString("text").equals("m0"), "quem chega não lê o que veio antes");
            b.send(Online.msg("papo-report", "n", 3)); m = wait(b, "papo-reported", room); must(m.getString("name").equals("Ana") && !m.getBoolean("kept"), "sem servidor não há denúncia: " + m);
            must(wait(a, "papo-on", room).getInt("others") == 0, "os dois deixam de se ler");
            for (String bad : new String[] {"{\"t\":\"papo\",\"n\":1,\"name\":\"Bia\",\"text\":\"a\u202eb\"}", "{\"t\":\"papo\",\"n\":1,\"name\":\"\",\"text\":\"oi\"}", "{\"t\":\"papo-on\",\"on\":true,\"others\":99}", "{\"t\":\"papo\",\"n\":1,\"name\":\"Bia\",\"text\":\"" + new String(new char[400]).replace('\0', 'k') + "\"}"})
                must(!Lan.sane(new JSONObject(bad), room, 0), "anfitrião de má-fé: " + bad);
        } finally { a.close(); b.close(); h.close(); }
        System.out.println("  ok   chat da sala na Wi-Fi: chega limpo, tem limite e dá para não ler mais alguém");
    }
    private static JSONObject wait(Online o, String t, JSONObject room) throws Exception {
        for (long end = System.currentTimeMillis() + 5000; System.currentTimeMillis() < end; Thread.sleep(5))
            for (JSONObject m; (m = o.inbox.poll()) != null; ) { must(room == null || Lan.sane(m, room, o.now(false)), "recusada: " + m); if (m.optString("t").equals(t)) return m; }
        throw new AssertionError("não veio " + t);
    }
}
