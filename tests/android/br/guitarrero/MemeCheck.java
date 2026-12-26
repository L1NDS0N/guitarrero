package br.guitarrero;

import static br.guitarrero.Check.must;

import com.sun.net.httpserver.HttpServer;
import java.io.File;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Memes de áudio: as regras (mesmos casos do servidor e da web), a busca, a sala da Wi-Fi e as telas, com um MyInstants de mentira. */
final class MemeCheck {
    static final File CASES = new File("tests/memes");
    static final List<String> asked = Collections.synchronizedList(new ArrayList<>());
    static volatile String mode = "ok";                     // ok, fora, desvio, calado

    static void fake() throws Exception {
        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        s.setExecutor(java.util.concurrent.Executors.newCachedThreadPool(r -> { Thread t = new Thread(r); t.setDaemon(true); return t; }));
        byte[] page = Files.readAllBytes(new File(CASES, "pagina.html").toPath());
        s.createContext("/", x -> {
            String u = x.getRequestURI().toString();
            asked.add(u);
            must("rhythm-game/1.0".equals(x.getRequestHeaders().getFirst("User-Agent")) && x.getRequestHeaders().getFirst("Referer") == null, "o pedido diz mais do que devia: " + x.getRequestHeaders().entrySet());
            if (mode.equals("calado")) { try { Thread.sleep(30000); } catch (InterruptedException e) { /* fim */ } return; }
            if (mode.equals("desvio")) { x.getResponseHeaders().add("Location", "/desviado"); x.sendResponseHeaders(302, -1); x.close(); return; }
            byte[] b = u.startsWith("/media/") ? new byte[3 << 20] : u.contains("nada") ? "<div id=\"instants_container\"></div>".getBytes() : page;
            x.sendResponseHeaders(mode.equals("fora") ? 503 : u.contains("nada") ? 404 : 200, b.length);
            try { x.getResponseBody().write(b); } catch (java.io.IOException e) { /* o jogo só quer o começo */ }
            x.close();
        });
        s.start();
        Memes.site = "http://127.0.0.1:" + s.getAddress().getPort();
    }
    private static JSONObject o(String s) { return new JSONObject(s); }

    static void rules() throws Exception {
        JSONObject c = o(new String(Files.readAllBytes(new File(CASES, "casos.json").toPath()), "UTF-8"));
        for (Object q : c.getJSONArray("files")) {
            JSONArray x = (JSONArray) q;
            must(Memes.file(x.getString(0)) == (x.getInt(1) == 1), "nome de arquivo: " + x);
            JSONObject m = Memes.clean(o("{\"t\":\"meme\",\"n\":\"x\",\"extra\":1}").put("f", x.getString(0)));
            must((m != null) == (x.getInt(1) == 1) && (m == null || m.length() == 3), "limpeza: " + x + " " + m);
            must(Lan.sane(o("{\"t\":\"meme\",\"n\":\"x\"}").put("f", x.getString(0)), null, 0) == (x.getInt(1) == 1), "do anfitrião: " + x);
        }
        for (Object q : c.getJSONArray("titles")) { JSONArray x = (JSONArray) q; must(Memes.title(x.getString(0), Memes.TITLE).equals(x.getString(1)), "título: " + x + " -> " + Memes.title(x.getString(0), Memes.TITLE)); }
        for (String s : new String[] {"{\"f\":7,\"n\":\"x\"}", "{\"f\":\"a.mp3\"}", "{\"f\":\"a.mp3\",\"n\":5}", "{\"f\":\"a.mp3\",\"n\":null}", "{\"f\":[\"a.mp3\"],\"n\":\"x\"}"}) must(Memes.clean(o(s)) == null, "aceitou " + s);
        JSONArray got = new JSONArray();
        for (String[] x : Memes.parse(new String(Files.readAllBytes(new File(CASES, "pagina.html").toPath()), "UTF-8"))) got.put(new JSONArray(x));
        must(got.similar(c.getJSONArray("list")), "página: " + got);
        must(Memes.parse("<html>Um momento...</html>") == null, "página que não é a do site");
    }

    /** O anfitrião confere, manda só para a outra pessoa e segura um a cada 5 s. */
    static void host() throws Exception {
        LanHost h = new LanHost(Check.SONGS, 9, new ArrayList<>(), 20000, 5000, 200);
        int port = h.start();
        Online a = new Online("ws://127.0.0.1:" + port), b = new Online("ws://127.0.0.1:" + port);
        a.enter(Online.msg("create", "name", "Ana"), "Ana");
        JSONObject r = take(a, "room", 0);
        must(r.optBoolean("memes"), "a sala não diz que passa memes: " + r);
        a.send(o("{\"t\":\"meme\",\"f\":\"so.mp3\",\"n\":\"sozinha\"}"));
        b.enter(Online.msg("join", "name", "Bia", "room", r.getString("room")), "Bia");
        take(b, "room", 0);
        for (String f : new String[] {"../a.mp3", "https://outro.example/a.mp3", "a.ogg", "a/b.mp3", ""}) a.send(Online.msg("meme", "f", f, "n", "x"));
        a.send(o("{\"t\":\"meme\",\"f\":\"bode.mp3\",\"n\":\"Bo\\u202ede\",\"x\":1}"));
        JSONObject m = take(b, "meme", 0);
        must(m.similar(o("{\"t\":\"meme\",\"f\":\"bode.mp3\",\"n\":\"Bode\"}")), "chegou " + m);
        long t = System.currentTimeMillis();
        while (System.currentTimeMillis() - t < 4500) { a.send(Online.msg("meme", "f", "cedo.mp3", "n", "cedo")); Thread.sleep(300); }
        for (JSONObject q; (q = b.inbox.poll()) != null; ) must(!q.getString("t").equals("meme"), "dois memes em menos de 5 s: " + q);
        a.leave(); a.enter(Online.msg("join", "name", "Ana", "room", r.getString("room")), "Ana"); take(a, "room", 0);
        a.send(Online.msg("meme", "f", "volta.mp3", "n", "volta")); Thread.sleep(200);
        for (JSONObject q; (q = b.inbox.poll()) != null; ) must(!q.getString("t").equals("meme"), "sair e voltar zerou a espera: " + q);
        Thread.sleep(700);
        a.send(Online.msg("meme", "f", "agora.mp3", "n", "agora"));
        must(take(b, "meme", 0).getString("f").equals("agora.mp3"), "depois dos 5 s");
        for (JSONObject q; (q = a.inbox.poll()) != null; ) must(!q.getString("t").equals("meme"), "voltou para quem mandou");
        a.close(); b.close(); h.close();
    }
    private static JSONObject take(Online c, String t, int x) throws Exception {
        for (long end = System.currentTimeMillis() + 5000; System.currentTimeMillis() < end; Thread.sleep(5)) { JSONObject m = c.inbox.poll(); if (m != null && m.getString("t").equals(t)) return m; }
        throw new AssertionError("não veio " + t);
    }

    private static void enterRoom(Check.Phone p, boolean memes) {
        p.g.net.inbox.add(o("{\"t\":\"room\",\"room\":\"FOGO\",\"you\":1,\"key\":\"k\",\"phase\":\"sala\",\"song\":\"" + p.g.lib.songs.get(0).id + "\",\"mode\":\"dupla\",\"lanes\":5,\"memes\":" + memes
            + ",\"players\":[{\"name\":\"Zeca\",\"diff\":1,\"ready\":false,\"online\":true},{\"name\":\"Chico\",\"diff\":1,\"ready\":false,\"online\":true}]}"));
        p.step(16); p.step(16);
    }
    private static void meme(Check.Phone p, String f, String n) { p.g.net.inbox.add(Online.msg("meme", "f", f, "n", n)); p.step(16); }
    /** Toca no botão do aviso, qualquer que seja a altura do texto. */
    static void answer(Check.Phone p, boolean yes) {
        p.tap(400, 12); must(p.g.memes.ask && p.g.screen == Game.Screen.ROOM, "tocar no texto da pergunta não faz nada");
        for (int y = 60; y < 150 && p.g.memes.ask; y += 8) p.tap(yes ? 250 : 550, y);
        must(!p.g.memes.ask && p.g.memes.get == yes, "resposta: " + p.g.memes.get);
    }

    static void screens(float vw) throws Exception {
        Check.server = "http://127.0.0.1:9";                 // ninguém atende: as mensagens entram à mão
        asked.clear(); mode = "ok";
        String tag = vw == 640 ? "-640" : "";
        float x = vw / 2 - 270;
        java.util.Map<String, String> prefs = new HashMap<>();
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        for (File f : new File(p.cache(), "memes").listFiles() == null ? new File[0] : new File(p.cache(), "memes").listFiles()) f.delete();
        enterRoom(p, true);
        must(p.g.screen == Game.Screen.ROOM, "sala");
        p.shot("sala-memes" + tag);
        // a pergunta, antes de qualquer pedido
        meme(p, "bode.mp3", "Bode gritando \uD83D\uDE02 com um título bem comprido, de sessenta letras");
        p.step(16); must(p.g.memes.ask, "não perguntou"); p.shot("memes-pergunta" + tag);
        Thread.sleep(200); p.step(16);
        must(asked.isEmpty() && p.snd.memes == 0, "pediu ao site antes da resposta: " + asked);
        if (vw == 640) { p.g.key(Game.Key.DOWN); p.step(16); p.g.memes.answer(true); } else answer(p, true);
        p.until(() -> p.snd.memes == 1, 16, "tocar depois do sim");
        must(asked.equals(Collections.singletonList("/media/sounds/bode.mp3")) && p.snd.memeFile.length() <= 1 << 20 && Math.abs(p.snd.memeVol - 0.6f) < 0.01, "pedidos: " + asked + ", " + p.snd.memeFile.length());
        p.step(16); p.shot("memes-chegou" + tag);
        // 10 s de som
        long t0 = p.t; while (p.snd.memeOn && p.t - t0 < 20000) p.step(100);
        must(p.t - t0 > 9000 && p.t - t0 < 11500, "tocou por " + (p.t - t0));
        // o endereço de outro site não passa por quem recebe
        for (String f : new String[] {"../a.mp3", "https://outro.example/a.mp3", "//outro.example/a.mp3", "a.ogg"}) { p.step(5000); meme(p, f, "x"); }
        must(p.g.memes.told == null && asked.size() == 1, "aceitou outro endereço");
        // a tela: em alta, favoritar, ouvir, mandar
        p.tap(x + 120, 310); must(p.g.screen == Game.Screen.MEMES, "abrir os memes: " + p.g.screen);
        p.until(() -> p.g.memes.hot.size() == 3, 16, "em alta"); p.step(16); p.shot("memes" + tag);
        p.tap(x + 20, 88); must(p.g.memes.fav.size() == 1 && prefs.get("memes").contains("bode-gritando.mp3"), "favoritar: " + prefs);
        p.tap(x + 410, 88 + 45); p.until(() -> p.snd.memes == 2, 16, "ouvir"); must(asked.get(asked.size() - 1).endsWith("/risada_da_vo-2.mp3"), "ouvir: " + asked);
        p.step(16); p.shot("memes-tocando" + tag);
        p.tap(x + 370, 314); must(!p.snd.memeOn && p.g.memes.now == null, "parar");
        p.tap(x + 500, 88); must(p.g.memes.note.startsWith("Mandado: Bode gritando") && p.g.memes.last.get(0)[0].equals("bode-gritando.mp3"), "mandar: " + p.g.memes.note);
        p.until(() -> p.snd.memes == 3, 16, "quem manda também ouve");
        p.tap(x + 500, 88); must(p.g.memes.note.startsWith("Um meme a cada 5 segundos"), "espera: " + p.g.memes.note);
        p.tap(x + 109 + 50, 38); p.typed = "Vó braba"; p.tap(x + 200, 88); p.until(() -> p.g.memes.found.size() == 3, 16, "buscar");
        must(asked.get(asked.size() - 1).equals("/en/search/?name=v%C3%B3%20braba"), "endereço da busca: " + asked); p.step(16); p.shot("memes-buscar" + tag);
        int n = asked.size(); p.tap(x + 200, 88); p.step(16); must(asked.size() == n, "buscou de novo o que já tinha");
        p.typed = "nada"; p.tap(x + 200, 88); p.until(() -> p.g.memes.note.startsWith("Nada com"), 16, "sem resultado");
        for (String m : new String[] {"fora", "desvio"}) { mode = m; p.typed = m; p.tap(x + 200, 88); p.until(() -> p.g.memes.note.startsWith("O MyInstants não respondeu"), 16, m); p.g.memes.note = ""; }
        must(!asked.contains("/desviado"), "seguiu o desvio");
        p.tap(x + 218 + 50, 38); p.step(16); must(p.g.memeScreen.tab == 2 && p.g.memes.fav.size() == 1, "favoritos com o site fora do ar");
        p.g.memes.play(new String[] {"fora.mp3", "Fora"}, "me"); p.until(() -> p.g.memes.note.startsWith("O MyInstants não respondeu"), 16, "som fora do ar"); mode = "ok";
        p.tap(x + 436 + 50, 38); p.step(16); p.shot("memes-ajustes" + tag);
        p.tap(x + 410, 185); must(p.g.memes.vol == 70, "volume " + p.g.memes.vol);
        // desligar o recebimento: nada chega, nada se pede
        p.tap(x + 200, 136); must(p.g.memes.get == Boolean.FALSE, "desligar");
        p.step(5000); n = asked.size(); int k = p.snd.memes; meme(p, "calado.mp3", "Calado"); Thread.sleep(150); p.step(16);
        must(asked.size() == n && p.snd.memes == k && p.g.memes.told == null, "recebimento desligado");
        p.tap(x + 200, 136); must(p.g.memes.get, "religar");
        p.tap(x + 480, 314); must(p.g.screen == Game.Screen.ROOM, "voltar para a sala: " + p.g.screen);
        // silenciar a outra pessoa: só o nome
        p.step(5000); p.g.talk.mute = true; meme(p, "calado.mp3", "Calado"); Thread.sleep(150); p.step(16);
        must(asked.size() == n && p.snd.memes == k && p.g.memes.told.equals("Zeca, em silêncio: Calado"), "silenciada: " + p.g.memes.told);
        p.g.talk.mute = false; p.step(5100); meme(p, "alto.mp3", "Alto"); p.until(() -> p.snd.memeOn, 16, "tocar"); p.g.talk.mute = true; p.step(16); must(!p.snd.memeOn, "silenciar no meio"); p.g.talk.mute = false;
        // sala antiga: não promete
        enterRoom(p, false); p.step(6000); p.g.memes.post(new String[] {"a.mp3", "A"}); must(p.g.memes.note.contains("não passa memes"), "sala antiga: " + p.g.memes.note);
        // sair do aplicativo cala, e o que fica guardado volta
        enterRoom(p, true); p.step(5100); meme(p, "alto.mp3", "Alto"); p.until(() -> p.snd.memeOn, 16, "tocar"); p.g.pause(); must(!p.snd.memeOn, "sair do aplicativo não calou");
        p.step(16); must(p.g.memes.told == null, "aviso depois de sair da sala");
        Memes again = new Memes(p.g, p.snd, p.cache()); must(again.fav.size() == 1 && again.last.size() >= 2 && again.vol == 70 && again.get, "guardado: " + prefs.get("memes"));
        prefs.put("memes", "{\"vol\":\"x\",\"get\":\"sim\",\"fav\":[7,{\"f\":\"../a.mp3\",\"n\":\"x\"}],\"last\":{}}"); again = new Memes(p.g, p.snd, p.cache()); must(again.fav.isEmpty() && again.get == null && again.vol == 60, "guardado estragado");
        prefs.put("memes", "lixo"); new Memes(p.g, p.snd, p.cache());
        p.g.close();
        // em Opções, sem sala; os 60 favoritos em páginas, no controle
        JSONArray many = new JSONArray(); for (int i = 0; i < 70; i++) many.put(o("{\"f\":\"f" + i + ".mp3\",\"n\":\"Favorito " + i + "\"}"));
        Check.Phone q = new Check.Phone(vw, new HashMap<>(Collections.singletonMap("memes", o("{}").put("fav", many).toString())), null, true);
        q.step(16); q.g.go(Game.Screen.OPTIONS); q.step(16); q.shot("opcoes-memes" + tag); q.tap(x + 450, 7 + 318); must(q.g.screen == Game.Screen.MEMES && q.g.memeScreen.tab == 4, "memes em Opções: " + q.g.screen);
        q.tap(x + 268, 38); q.step(16); must(q.g.memes.fav.size() == Memes.FAV, "favoritos " + q.g.memes.fav.size()); q.shot("memes-favoritos" + tag);
        q.tap(x + 110, 314); q.tap(x + 20, 88); must(Memes.find(q.g.memes.fav, new String[] {"f5.mp3"}) < 0 && q.g.memes.fav.size() == 59, "segunda página");
        q.g.key(Game.Key.UP); q.step(16); q.g.key(Game.Key.UP); q.step(16); q.shot("memes-controle" + tag); q.g.key(Game.Key.BACK); q.step(16); must(q.g.screen == Game.Screen.OPTIONS, "voltar: " + q.g.screen);
        q.g.close();
        System.out.println("  ok   memes em " + (int) vw + ": pergunta, 10 s, um a cada 5 s, desligar, silenciar, site fora do ar e o que fica guardado");
    }

    /** Dois aparelhos na mesma Wi-Fi, com a música tocando: a pergunta espera, o relógio não sente e os toques valem. */
    static void match(float vw) throws Exception {
        asked.clear(); mode = "ok";
        Check.server = null;
        java.util.Map<String, String> prefs = new HashMap<>(); prefs.put("name", "Ana"); prefs.put("memes", "{\"get\":true,\"fav\":[{\"f\":\"um.mp3\",\"n\":\"Primeiro\"},{\"f\":\"dois.mp3\",\"n\":\"Segundo, com um nome comprido que não cabe\"},{\"f\":\"tres.mp3\",\"n\":\"Terceiro\"},{\"f\":\"quatro.mp3\",\"n\":\"Quarto\"}]}");
        Check.Phone a = new Check.Phone(vw, prefs, null, true);
        a.join(); a.step(16); a.g.lanOpen();
        for (long end = System.currentTimeMillis() + 8000; a.g.roomCode() == null && System.currentTimeMillis() < end; Thread.sleep(5)) a.step(12);
        Check.server = "http://127.0.0.1:" + a.g.lanPort();
        Check.Phone c = new Check.Phone(vw, new HashMap<>(), null, true);        // entra pelo endereço, como quem achou a sala
        Check.server = null;
        c.g.enter("Bia", a.g.roomCode());
        for (long end = System.currentTimeMillis() + 8000; c.g.roomCode() == null && System.currentTimeMillis() < end; Thread.sleep(5)) { a.step(12); c.step(12); }
        a.g.net.send(Online.msg("ready", "on", true)); c.g.net.send(Online.msg("ready", "on", true));
        for (long end = System.currentTimeMillis() + 20000; (a.g.screen != Game.Screen.PLAY || c.g.screen != Game.Screen.PLAY) && System.currentTimeMillis() < end; Thread.sleep(12)) { a.step(12); c.step(12); }
        must(a.g.screen == Game.Screen.PLAY && c.g.screen == Game.Screen.PLAY, "começar: " + a.g.screen + " " + c.g.screen);
        for (long end = System.currentTimeMillis() + 20000; a.snd.pos < 3000 && System.currentTimeMillis() < end; Thread.sleep(6)) { a.step(12); c.step(12); }
        String tag = vw == 640 ? "-640" : "";
        must(a.g.memes.shown(), "botão na partida");
        double was = a.snd.pos; long at = a.t; int misses = a.g.rules.misses, sp = (int) a.g.rules.sp;
        a.tap(98, 112); must(a.g.memes.quick.size() == 4, "abrir a lista: " + a.g.memes.quick.size());
        a.shot("memes-partida" + tag);
        a.tap(160, 92 + 35 + 17); must(a.g.memes.quick.isEmpty() && a.g.memes.told.startsWith("Você: Segundo"), "mandar no toque: " + a.g.memes.told);
        must(a.g.screen == Game.Screen.PLAY && a.g.rules.misses - misses <= 1 && !a.g.rules.spOn, "o toque no meme virou nota, pausa ou Star Power");
        must(Math.abs(a.snd.pos - was - (a.t - at)) < 1, "o relógio da música andou diferente");
        for (long end = System.currentTimeMillis() + 5000; (c.g.memes.told == null || !a.snd.memeOn) && System.currentTimeMillis() < end; Thread.sleep(5)) { a.step(5); c.step(5); }
        must(c.g.memes.told.startsWith("Ana: Segundo") && !c.g.memes.ask && c.snd.memes == 0, "pergunta no meio da música: " + c.g.memes.told);
        must(asked.equals(Collections.singletonList("/media/sounds/dois.mp3")), "só quem mandou pediu ao site: " + asked);
        c.step(16); c.shot("memes-partida-chegou" + tag); a.step(16); a.shot("memes-partida-mandei" + tag);
        a.tap(210, 128 + 15); must(!a.snd.memeOn, "parar durante a música");
        // controle: abre, direita, manda; e pelos números
        a.step(5300); a.g.meme(0); a.step(16); must(a.g.memes.quick.size() == 4, "abrir pelo controle"); a.g.key(Game.Key.RIGHT); a.step(16); a.g.key(Game.Key.LEFT); a.step(16); a.g.key(Game.Key.LEFT); a.step(16);
        must(a.g.memes.pick == 3, "escolher: " + a.g.memes.pick); a.g.meme(2); a.step(16); must(a.g.memes.last.get(0)[0].equals("dois.mp3") || a.g.memes.last.get(0)[0].equals("um.mp3"), "mandar pelo número: " + a.g.memes.last.get(0)[0]);
        a.g.meme(0); a.step(16); a.step(6200); a.step(16); must(a.g.memes.quick.isEmpty(), "a lista fecha sozinha");
        a.g.leaveRoom(); a.step(16); must(!a.snd.memeOn && a.g.memes.told == null, "sair da sala cala");
        // a pergunta aparece quando a música acaba
        c.g.memes.tick(c.t, false); must(c.g.memes.ask || c.g.room() == null, "a pergunta ficou para depois");
        a.g.close(); c.g.close();
        System.out.println("  ok   memes na partida em " + (int) vw + ": toque, controle e números, sem mexer no relógio, e a pergunta fica para depois");
    }

    /** Sala do servidor com a versão web do outro lado (tests/web_e2e.cjs): recebe um, manda outro. */
    static void web(String url, String code) throws Exception {
        fake();
        Check.server = url;
        Check.Phone p = new Check.Phone(800, new HashMap<>(), null, true);
        for (File f : new File(p.cache(), "memes").listFiles() == null ? new File[0] : new File(p.cache(), "memes").listFiles()) f.delete();
        p.g.enter("Chico", code);
        p.until(() -> p.g.roomCode() != null, 16, "entrar na sala");
        for (long end = System.currentTimeMillis() + 20000; !p.g.memes.ask && System.currentTimeMillis() < end; Thread.sleep(16)) p.step(16);
        must(p.g.memes.ask && asked.isEmpty(), "pergunta: " + p.g.memes.told + " " + asked);
        p.shot("memes-da-web");
        answer(p, true);
        p.until(() -> p.snd.memes == 1, 16, "tocar");
        String first = asked.toString();
        p.g.memes.post(new String[] {"risada_da_vo-2.mp3", "Risada da vó \uD83D\uDE02"});
        must(p.g.memes.note.startsWith("Mandado"), p.g.memes.note);
        for (long end = System.currentTimeMillis() + 1500; System.currentTimeMillis() < end; Thread.sleep(16)) p.step(16);
        System.out.println(o("{}").put("asked", first).put("told", p.g.memes.last.get(1)[1]));
    }

    static void all(File ignored) throws Exception { fake(); rules(); host(); screens(800); screens(640); match(800); match(640); }
}
