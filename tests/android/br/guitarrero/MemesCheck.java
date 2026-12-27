package br.guitarrero;

import com.sun.net.httpserver.HttpServer;
import java.io.File;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Memes: as contas da web e do servidor (tests/memes_test.mjs) e as telas em dois aparelhos na Wi-Fi, com o site e o tocador imitados. */
final class MemesCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }

    /** Tocador de mentira: guarda o que se pediu ao site. */
    static final class Fake implements Memes.Player {
        final List<String> asked = new ArrayList<>();
        int state = OVER, stops; float volume;
        public void play(String url, float v) { asked.add(url); volume = v; state = LOADING; }
        public int state() { return state; }
        public void volume(float v) { volume = v; }
        public void stop() { stops++; state = OVER; }
    }

    static void rules(File f) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(f.toPath()), "UTF-8"));
        JSONArray pages = o.getJSONArray("pages"), parsed = o.getJSONArray("parsed"), say = o.getJSONArray("recados"), clean = o.getJSONArray("cleaned"), steps = o.getJSONArray("steps"), norm = o.getJSONArray("norm");
        for (int i = 0; i < pages.length(); i++) {
            List<Memes.Meme> l = Memes.parse(pages.getString(i));
            JSONArray w = parsed.getJSONArray(i);
            must(l.size() == w.length(), "página " + i + ": " + l.size() + " de " + w.length());
            for (int k = 0; k < l.size(); k++) must(l.get(k).f.equals(w.getJSONObject(k).getString("f")) && l.get(k).title.equals(w.getJSONObject(k).getString("title")), "página " + i + ", " + k + ": " + l.get(k).f + ", " + l.get(k).title + " x " + w.getJSONObject(k));
        }
        for (int i = 0; i < say.length(); i++) {
            JSONArray m = say.getJSONArray(i);
            Memes.Meme x = Memes.clean(m.opt(0), m.opt(1), "");
            must(x == null ? clean.isNull(i) : !clean.isNull(i) && clean.getJSONArray(i).getString(0).equals(x.f) && clean.getJSONArray(i).getString(1).equals(x.title) && clean.getJSONArray(i).getString(2).equals(x.url()), "recado " + m + ": " + (x == null ? "recusado" : x.title + " " + x.url()) + " x " + clean.opt(i));
        }
        for (int i = 0; i < norm.length(); i++) must(Memes.norm(norm.getJSONArray(i).getString(0)).equals(norm.getJSONArray(i).getString(1)), "busca " + norm.getJSONArray(i));
        Memes.Line line = new Memes.Line();
        Memes.Pace pace = new Memes.Pace();
        for (int i = 0; i < steps.length(); i++) {
            JSONArray s = steps.getJSONArray(i);
            long t = s.getLong(0);
            int what = s.getInt(1), ok = 0;
            String who = s.getString(2);
            if (what < 6) { ok = pace.pass(who, t, who.isEmpty() ? 0 : 500) ? 1 : 0; if (ok == 1 && line.push(new Memes.Meme(s.getString(3), "t", ""), t)) ok++; }
            else if (what < 9) line.live(t); else if (what == 9) line.next(t); else if (what == 10 && s.getString(5).isEmpty()) line.stop(); else line.step(t);
            must(ok == s.getInt(4) && (line.now == null ? "" : line.now.f).equals(s.getString(5)) && line.wait.size() == s.getInt(6) && pace.wait(who, t) == s.getLong(7), "passo " + i + ": " + s);
        }
        List<Memes.Meme> l = new ArrayList<>();
        for (int i = 0; i < 40; i++) l = Memes.put(l, new Memes.Meme(i % 35 + ".mp3", "t", ""));
        for (int i = 0; i < 30; i++) must(l.size() == 30 && l.get(i).f.equals(o.getJSONArray("list").getString(i)), "lista " + i);
        must(Memes.kept(Memes.pack(l)).size() == 30 && Memes.kept(new JSONArray("[[\"http://x/a.mp3\",\"A\"],3,[\"a.mp3\",\"A\"]]")).size() == 1, "listas guardadas");
        must(Memes.quick(l.subList(0, 1), l.subList(0, 2), l.subList(2, 9)).size() == 3, "os três da partida");
        System.out.println("  ok   memes: páginas, recados e " + steps.length() + " passos da fila iguais aos da web e do servidor");
    }

    private static String page(String... l) {
        StringBuilder b = new StringBuilder("<title>MyInstants</title>");
        for (String t : l) b.append("<div class=\"instant\"><button onclick=\"play('/media/sounds/").append(t.toLowerCase().replace(' ', '-')).append(".mp3', 'x')\"></button><a class=\"instant-link link-secondary\">").append(t).append("</a></div>");
        return b.toString();
    }
    private static volatile int visits, code = 200;

    /** Sala na Wi-Fi com dois aparelhos: um manda, o outro pergunta, recebe, para e desliga. */
    static void screens() throws Exception {
        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        final List<String> paths = java.util.Collections.synchronizedList(new ArrayList<>());
        s.createContext("/", x -> {
            visits++;
            paths.add(x.getRequestURI().toString());
            byte[] b = (x.getRequestURI().getPath().contains("search") ? page("Galo rouco", "Galo doido na madrugada") : page("Sanfona desafinada", "Bode berrando", "Porta rangendo no meio da noite escura do sertão", "Vó chamando pra janta", "Trovão", "Zabumba solta", "Risada do Saci")).getBytes("UTF-8");
            x.sendResponseHeaders(code, b.length); x.getResponseBody().write(b); x.close();
        });
        s.start();
        Memes.base = "http://127.0.0.1:" + s.getAddress().getPort();
        try { for (int vw : new int[] {640, 800}) both(vw, paths); down(); } finally { s.stop(0); Memes.base = Memes.SITE; }
        System.out.println("  ok   telas dos memes: em alta, busca, favoritos, provar, mandar, perguntar, tocar, parar, recusar e site fora do ar, em 640 e 800");
    }

    private static Check.Phone phone(int vw, String name) throws Exception {
        Map<String, String> m = new HashMap<>();
        m.put("name", name); m.put("diff", "2"); m.put("split", "1");
        Check.Phone p = new Check.Phone(vw, m, null, true);
        p.join(); p.step(16);
        return p;
    }
    private static void open(Check.Phone p) throws Exception {
        p.g.go(Game.Screen.ONLINE); p.step(16); p.tap(p.vw / 2 - 100, 35 + 146);
        p.until(() -> p.g.roomCode() != null, 16, "abrir a sala");
    }
    private static long sent;
    /** A sala conta os 5 s entre um meme e outro no relógio de verdade, e aqui as partidas correm mais depressa que ele. */
    private static void rest() throws Exception { Thread.sleep(Math.max(0, sent + Memes.EVERY - System.currentTimeMillis())); sent = System.currentTimeMillis(); }
    private static void steps(Check.Phone a, Check.Phone b, java.util.function.BooleanSupplier ok, String what) throws Exception {
        for (long end = System.currentTimeMillis() + 15000; !ok.getAsBoolean() && System.currentTimeMillis() < end; Thread.sleep(4)) { a.step(16); b.step(16); }
        must(ok.getAsBoolean(), what);
    }
    private static final class At { float x, w, rx, pw, y0 = 50; At(float vw) { float full = Math.min(vw - 24, 720), ox = (vw - full) / 2, lw = full * 0.66f; x = ox + 14; w = lw - 28; rx = ox + lw + 22; pw = full - lw - 36; } }
    private static void tab(Check.Phone p, int i) { At z = new At(p.vw); p.tap(z.x + (i + 0.5f) * z.w / 4, z.y0 + 30); p.step(16); }
    private static float row(int i) { return 50 + 53 + i * 39 + 18; }

    private static void both(int vw, List<String> paths) throws Exception {
        Check.Phone a = phone(vw, "Ana"), b = phone(vw, "Guitarrista Arretado");
        At z = new At(vw);
        Fake fa = a.meme, fb = b.meme;
        open(a);
        b.g.net = new Online("ws://127.0.0.1:" + a.g.lanPort());
        b.g.net.enter(Online.msg("join", "v", 3, "name", "Guitarrista Arretado", "part", "auto", "room", a.g.roomCode()), "Guitarrista Arretado");
        steps(a, b, () -> b.g.screen == Game.Screen.ROOM && a.g.roomText().contains("Arretado"), "entrar na sala");
        visits = 0; paths.clear();
        a.step(16); a.shot("memes-sala-" + vw);
        // Em alta, busca, favorito e a prova só para mim
        float room = vw / 2f + 270 - 36;
        a.tap(room, 6 + 305); must(a.g.screen == Game.Screen.MEMES, "abrir os memes: " + a.g.screen);
        steps(a, b, () -> visits == 1, "ir ao site uma vez"); steps(a, b, () -> a.g.memes.told().isEmpty(), "a lista chegar"); a.step(16);
        must(paths.get(0).equals("/pt/index/br/"), "em alta: " + paths);
        a.shot("memes-lista-" + vw);
        a.tap(z.x + z.w - 97, row(1)); must(a.prefs.get("memeBox").contains("bode-berrando.mp3"), "favorito: " + a.prefs.get("memeBox"));
        a.tap(z.x + z.w - 148, row(2)); must(fa.asked.size() == 1 && fa.asked.get(0).equals("https://www.myinstants.com/media/sounds/porta-rangendo-no-meio-da-noite-escura-do-sert%C3%A3o.mp3"), "provar: " + fa.asked);
        a.tap(z.x + z.w - 148, row(2)); must(fa.state == Memes.Player.OVER && fa.asked.size() == 1, "parar a prova");
        a.typed = "  Galo  "; tab(a, 1); steps(a, b, () -> visits == 2, "buscar"); steps(a, b, () -> a.g.memes.told().isEmpty(), "a busca chegar"); a.step(16);
        must(paths.get(1).equals("/pt/search/?name=galo"), "busca: " + paths); a.shot("memes-busca-" + vw);
        // Manda: quem recebe responde antes de qualquer pedido ao site
        a.tap(z.x + z.w - 37, row(1)); must(fa.asked.size() == 2, "quem manda ouve junto: " + fa.asked);
        sent = System.currentTimeMillis();
        steps(a, b, () -> b.g.memes.waiting(), "o meme chegar"); b.step(16);
        must(fb.asked.isEmpty(), "pediu ao site antes do sim"); b.shot("memes-pergunta-" + vw);
        b.tap(vw / 2f - 130, 45 + 230); must(fb.asked.size() == 1 && fb.asked.get(0).endsWith("/galo-doido-na-madrugada.mp3") && "1".equals(b.prefs.get("memeOk")), "receber: " + fb.asked + b.prefs.get("memeOk"));
        fb.state = Memes.Player.PLAYING; b.step(16); b.shot("memes-tocando-sala-" + vw);
        a.tap(z.x + z.w - 37, row(0)); a.step(16); must(fa.asked.size() == 2, "dois seguidos: o segundo espera"); a.shot("memes-espere-" + vw);
        b.tap(room, 6 + 305); must(fb.state == Memes.Player.OVER && b.g.screen == Game.Screen.ROOM, "parar na sala");
        a.g.key(Game.Key.BACK); a.step(16); must(a.g.screen == Game.Screen.ROOM, "voltar à sala");
        // Na partida, no jeito dele: quatro botões, Difícil, só com os polegares
        a.until(() -> !a.g.memes.busy(), 16, "a prova acabar");
        a.g.auto = b.g.auto = true;
        a.g.ready(); b.g.ready();
        for (long end = System.currentTimeMillis() + 60000; (a.g.screen != Game.Screen.PLAY || a.snd.pos < 9000) && System.currentTimeMillis() < end; Thread.sleep(6)) { a.step(12); b.step(12); }
        must(a.g.screen == Game.Screen.PLAY, "partida: " + a.g.screen);
        a.shot("memes-partida-" + vw);
        double before = a.snd.pos; int hits = a.g.rules.hits, sp = (int) a.g.rules.sp;
        a.tap(vw - MemeScreen.X, MemeScreen.Y); a.step(16); a.shot("memes-listinha-" + vw);
        must(a.snd.pos > before && a.g.rules.sp >= sp && a.g.screen == Game.Screen.PLAY && a.g.rules.hits >= hits, "a música segue");
        for (float[] pad : a.g.board.pads) for (int i = 0; i < 3; i++) for (float x : new float[] {vw - MemeScreen.LEFT, vw - MemeScreen.LEFT + MemeScreen.W}) must(Math.hypot(x - pad[0], MemeScreen.TOP + (i + 1) * MemeScreen.ROW - 4 - pad[1]) > pad[2], "a listinha cobre um botão");
        int was = fa.asked.size();
        rest(); a.tap(vw - MemeScreen.LEFT + 60, MemeScreen.TOP + 14); a.step(16);
        must(fa.asked.size() == was + 1 && fa.asked.get(was).endsWith("/bode-berrando.mp3"), "o favorito vem primeiro: " + fa.asked);
        steps(a, b, () -> fb.asked.size() == 2, "chegar na partida"); b.step(16); b.shot("memes-chegou-" + vw);
        b.tap(vw - MemeScreen.X, MemeScreen.Y); b.step(16); must(fb.state == Memes.Player.OVER, "parar na partida");
        fa.state = Memes.Player.PLAYING; int stops = fa.stops;
        for (int i = 0; i < 510; i++) a.step(16);
        must(fa.stops > stops, "corta em 8 s");
        // Recebimento desligado: nenhum pedido
        b.g.memes.in = false; b.g.memes.changed();
        a.tap(vw - MemeScreen.X, MemeScreen.Y); a.step(16); a.tap(vw - MemeScreen.LEFT + 60, MemeScreen.TOP + 14); a.step(16);
        for (int i = 0; i < 40; i++) { a.step(16); b.step(16); Thread.sleep(8); }
        must(fa.asked.size() == was + 2 && fb.asked.size() == 2 && !b.g.memes.waiting(), "desligado, nada vai ao site: " + fb.asked);
        // A primeira vez no meio da música: a pergunta fica na listinha
        b.g.memes.in = true; b.g.memes.reload(); b.prefs.put("memeOk", "0"); b.g.memes.reload();
        b.g.memes.hear(new JSONObject("{\"f\":\"https://outro.example/x.mp3\",\"title\":\"x\"}"), "Zé"); must(!b.g.memes.waiting(), "endereço de outro lugar");
        b.g.memes.hear(new JSONObject("{\"f\":\"trovao.mp3\",\"title\":\"Trovão\"}"), "Zé"); b.step(16); b.shot("memes-pergunta-partida-" + vw);
        must(fb.asked.size() == 2, "sem resposta, nada toca");
        b.tap(vw - MemeScreen.X, MemeScreen.Y); b.step(16); b.shot("memes-responde-partida-" + vw);
        b.tap(vw - MemeScreen.LEFT + 60, MemeScreen.TOP + MemeScreen.ROW + 14); b.step(16); must(fb.asked.size() == 3 && fb.asked.get(2).endsWith("/trovao.mp3"), "receber na partida: " + fb.asked);
        b.g.pause(); b.step(16); must(fb.state == Memes.Player.OVER && b.g.room == null, "sair do aplicativo cala");
        a.g.pause(); a.step(16); a.g.close(); b.g.close();
    }

    /** Site fora do ar: aviso curto, e as listas guardadas continuam. Tocador que falha passa ao próximo. */
    private static void down() throws Exception {
        code = 503;
        Check.Phone a = phone(640, "Ana");
        At z = new At(640);
        a.prefs.put("memeBox", "{\"fav\":[[\"bode.mp3\",\"Bode\"]],\"last\":[]}");
        Check.Phone p = new Check.Phone(640, a.prefs, null, true); p.join(); p.step(16);
        open(p);
        p.step(16); p.tap(320 + 234, 311); must(p.g.screen == Game.Screen.MEMES, "memes");
        p.until(() -> p.g.memes.told().contains("fora do ar"), 16, "aviso de site fora do ar"); p.step(16); p.shot("memes-fora-do-ar");
        tab(p, 2); p.tap(z.x + z.w - 37, row(0)); must(p.meme.asked.size() == 1, "favoritos seguem");
        p.meme.state = Memes.Player.FAILED; p.step(16); p.step(16); must(!p.g.memes.busy(), "som que não abre acaba"); p.shot("memes-nao-abriu");
        p.g.close(); a.g.close();
        code = 200;
    }

    /** Na sala da Wi-Fi (LanHost): recado conferido, taxa por pessoa, e chega a todos com o nome de quem mandou. */
    static void lan(Online a, Online b) throws Exception {
        JSONObject bad = Online.msg("meme", "f", "https://outro.example/x.mp3", "title", "x"), good = Online.msg("meme", "f", "galo.mp3", "title", " Galo\n doido ", "name", "Outro");
        a.send(bad); a.send(Online.msg("meme", "f", "../x.mp3", "title", "x")); a.send(good); a.send(good);
        JSONObject m = Check.next(b, "meme", 5000);
        must(m.getString("f").equals("galo.mp3") && m.getString("title").equals("Galo doido") && !m.getString("name").equals("Outro") && Lan.sane(m, null, 0), "meme pela Wi-Fi: " + m);
        must(!Lan.sane(new JSONObject(m.toString()).put("f", "http://x/y.mp3"), null, 0) && !Lan.sane(new JSONObject(m.toString()).put("title", ""), null, 0), "anfitrião falso");
        b.send(good); must(Check.next(a, "meme", 5000).getString("f").equals("galo.mp3"), "a volta não espera a vez do outro");
        a.send(Online.msg("diff", "diff", 3));
        for (long end = System.currentTimeMillis() + 600; System.currentTimeMillis() < end; Thread.sleep(10)) for (JSONObject x; (x = b.inbox.poll()) != null; ) must(!x.getString("t").equals("meme"), "dois seguidos passaram");
    }
}
