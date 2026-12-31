package br.guitarrero;

import static br.guitarrero.Check.must;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Plateia: eventos iguais aos da web, a mesma conferência do servidor, a sala da Wi-Fi com gente assistindo e as telas. */
final class CrowdCheck {
    static final Rules.Events QUIET = new Rules.Events() { public void hit() { } public void miss() { } public void star() { } public void say(String s) { } public void phrase(String s) { } public void cast(String s) { } };

    private static Rules rules(JSONObject o) {
        JSONArray a = o.getJSONArray("notes");
        Rules.Note[] notes = new Rules.Note[a.length()];
        for (int i = 0; i < notes.length; i++) { JSONArray n = a.getJSONArray(i); notes[i] = new Rules.Note(n.getInt(0), n.getInt(1), n.getInt(2), n.getInt(3)); }
        JSONArray b = o.getJSONArray("beats"), r = o.getJSONArray("bars");
        int[] beats = new int[b.length()];
        boolean[] bar = new boolean[beats.length];
        for (int i = 0; i < beats.length; i++) beats[i] = b.getInt(i);
        for (int i = 0; i < r.length(); i++) bar[r.getInt(i)] = true;
        Thumbs.dress(notes, o.getInt("lanes"), o.getInt("diff"), o.getInt("k"), beats, bar, null, null);
        return new Rules(notes, o.getInt("diff"), o.getInt("lanes"), false, o.isNull("mode") ? null : o.getString("mode"), QUIET);
    }
    /** O que se vê na tela, em números: look() de tests/tape_test.mjs. */
    private static double[] look(Rules p) {
        double pow = 0, flame = 0, cord = 0, end = 0;
        for (String k : p.powers) pow = pow * 4 + java.util.Arrays.asList(Rules.POWERS).indexOf(k) + 1;
        for (double v : p.flame) flame = flame * 3 + v;
        for (int l = 0; l < p.lanes; l++) cord = cord * 3 + p.cord[l] + p.cordAt[l] / 1000;
        for (Rules.Note n : p.notes) if (n.end != null) for (double v : n.end) if (v >= 0) end += v;
        return new double[] {p.hits, p.misses, p.combo, p.best, p.level, p.mult(), p.score, p.rock, p.sp, p.spOn ? 1 : 0, p.first, p.missFlash, p.slipFlash, p.spFlash, p.breu, p.susto, p.dead, p.deadHits, p.held, p.gone.size(), pow, flame, cord, end};
    }

    static void run(File f) throws Exception {
        JSONObject all = new JSONObject(new String(Files.readAllBytes(f.toPath()), "UTF-8"));
        JSONArray tapes = all.getJSONArray("tapes"), logs = all.getJSONArray("logs");
        int seen = 0, same = 0;
        for (int k = 0; k < tapes.length(); k++) {
            JSONObject o = tapes.getJSONObject(k);
            JSONArray log = o.getJSONArray("log"), want = o.getJSONArray("want");
            Rules p = rules(o);
            Tape.Feed feed = new Tape.Feed();
            must(feed.push(0, log), "começo da lista");
            for (int i = 0; i < want.length(); i++, seen++) {
                JSONArray w = want.getJSONArray(i);
                feed.step(p, w.getDouble(0));
                double[] got = look(p);
                must(feed.sum(w.getDouble(0)).combo == p.combo, "só o placar: sequência " + feed.combo + " x " + p.combo);
                for (int j = 0; j < got.length; j++) must(Math.abs(got[j] - w.getDouble(j + 1)) < 1e-6, "partida " + k + " em " + w.getDouble(0) + " ms, campo " + j + ": " + got[j] + " x " + w.get(j + 1));
            }
            if (o.isNull("steps")) continue;
            int off = o.getInt("off");                      // e quem toca aqui anota os mesmos eventos
            for (int i = 0; off != 0 && i < o.getJSONArray("notes").length(); i++) { JSONArray n = o.getJSONArray("notes").getJSONArray(i); n.put(0, n.getInt(0) + off); }
            for (int i = 0; off != 0 && i < o.getJSONArray("beats").length(); i++) o.getJSONArray("beats").put(i, o.getJSONArray("beats").getInt(i) + off);
            Rules q = rules(o);
            q.tape = new Tape(off, o.getInt("k"));
            q.now = 0;
            JSONArray steps = o.getJSONArray("steps");
            for (int i = 0; i < steps.length(); i++) {
                JSONArray s = steps.getJSONArray(i);
                q.step(s.getDouble(0), s.getInt(1), s.getInt(2), s.getInt(4));
                if (s.getInt(3) == 1) q.star();
                if (s.getInt(6) >= 0) q.trick(q.notes[s.getInt(6)]);
                if (q.team) q.rock = s.getDouble(5);
                q.tape.step(i, q);
            }
            q.tape.end(q);
            must(q.tape.l.n == log.length(), "partida " + k + ": anotou " + q.tape.count() + " eventos, e a web " + log.length() / 3);
            for (int i = 0; i < log.length(); i++) must(q.tape.l.a[i] == log.getLong(i), "partida " + k + ", número " + i + ": " + q.tape.l.a[i] + " x " + log.getLong(i));
            same++;
        }
        for (int k = 0; k < logs.length(); k++) {
            JSONArray c = logs.getJSONArray(k), l = c.getJSONArray(0);
            Crowd.Log g = new Crowd.Log(1000000, 10, 5);
            int got = 9;
            for (int i = 0; i < l.length(); i++) got = g.add(l.getJSONArray(i).getJSONObject(0), l.getJSONArray(i).getLong(1));
            must(got == c.getInt(1) && g.next() == c.getInt(2), "lote " + k + ": " + got + " e " + g.next() + ", e no servidor " + c.getInt(1) + " e " + c.getInt(2) + ": " + l.getJSONArray(l.length() - 1));
        }
        must(same > 5, "poucas partidas anotadas: " + same);
        System.out.println("  ok   eventos: " + tapes.length() + " partidas refeitas igual à web em " + seen + " momentos, " + same + " anotadas aqui, " + logs.length() + " lotes conferidos como no servidor");
    }

    private static final LanHost.Songs SONGS = new LanHost.Songs() {
        public String first() { return "a"; }
        public boolean has(String id) { return id.equals("a") || id.equals("b"); }
        public int length(String id) { return 2500; }
        public int notes(String id, int diff, String part) { return 10; }
        public boolean plays(String id, String part) { return part.equals("guitarra"); }
        public String title(String id) { return "Música " + id; }
    };
    private static JSONObject ev(int n, long... e) { JSONArray l = new JSONArray(); for (long v : e) l.put(v); return Online.msg("ev", "n", n, "k", 0, "e", l); }
    private static JSONObject room(Online o, String key, Object want) throws Exception { JSONObject m; do m = Check.next(o, "stands", 5000); while (!want.equals(m.opt(key))); must(Lan.sane(m, null, 0), "recado da plateia: " + m); return m; }
    private static JSONObject seat(Online o, String phase) throws Exception { JSONObject m; do m = Check.next(o, "seat", 5000); while (!m.getString("phase").equals(phase)); return m; }
    /** As próximas entregas da pessoa who, juntas, até ter size números. */
    private static JSONArray tape(Online o, int who, int size, List<JSONObject> rest) throws Exception {
        JSONArray all = new JSONArray();
        while (all.length() < size) {
            JSONObject m = null;
            for (int i = 0; i < rest.size() && m == null; i++) if (rest.get(i).getInt("who") == who) m = rest.remove(i);
            if (m == null) m = Check.next(o, "tape", 5000);
            must(Lan.sane(m, null, 0), "entrega: " + m);
            if (m.getInt("who") != who) { rest.add(m); continue; }
            must(m.getInt("n") * 3 == all.length(), "fora de ordem: " + m);
            for (int i = 0; i < m.getJSONArray("e").length(); i++) all.put(m.getJSONArray("e").getLong(i));
        }
        return all;
    }

    /** O mesmo de server.test.js na sala da Wi-Fi: eventos na ordem, entrar no meio, fechar, cota, sala cheia, aplicativo antigo e o anúncio. */
    static void lan() throws Exception {
        byte[] b = Lan.beacon("FOGO", "Ana", 4321, 2, 2, "tocando", "Bia", "Coco do Lobisomem", 3), none = Lan.beacon("FOGO", "Ana", 4321, 2, 2, "tocando", null, "Coco", 0);
        Lan.Seen s = Lan.parse(b, b.length, "10.0.0.7", 5);
        must(s.stage() && !s.open() && s.with.equals("Bia") && s.title.equals("Coco do Lobisomem") && s.seats == 3, "sala em jogo no anúncio");
        must(!Lan.parse(none, none.length, "10.0.0.7", 5).stage() && !new String(none, "UTF-8").contains("Coco"), "plateia fechada: nem o nome da música sai");
        StringBuilder big = new StringBuilder();
        while (big.length() < 60) big.append('\u6b4c');
        byte[] wide = Lan.beacon("FOGO", "Guitarrista Arretado", 43210, 2, 2, "carregando", "Guitarrista Arretado", big.toString() + big + big, 6);
        must(wide.length <= 512 && Lan.parse(wide, wide.length, "10.0.0.7", 5).stage(), "anúncio que não cabe: " + wide.length);
        byte[] bad = new String(b, "UTF-8").replace("\"seats\":3", "\"seats\":300").getBytes("UTF-8");
        must(!Lan.parse(bad, bad.length, "10.0.0.7", 5).stage(), "anúncio falso");

        LanHost h = new LanHost(SONGS, 9, new ArrayList<>(), 20000, 5000, 200);
        String url = "ws://127.0.0.1:" + h.start();
        Online a = new Online(url), c = new Online(url), d = new Online(url), old = new Online(url);
        List<Online> all = new ArrayList<>(), more = new ArrayList<>();
        java.util.Collections.addAll(all, a, c, d, old);
        try {
            a.enter(Online.msg("create", "name", "Ana", "pic", "saci"), "Ana");
            String code = Check.next(a, "room", 5000).getString("room");
            c.ask(Online.msg("watch", "room", code));
            must(Check.next2(c, "err").getString("text").contains("versão antiga"), "quem abriu ainda não disse que sabe da plateia");
            Online q = new Online(url);
            all.add(q);
            q.enter(Online.msg("join", "name", "Bia", "room", code), "Bia");
            Check.full(q);
            a.send(Online.msg("stands", "on", true)); q.send(Online.msg("stands", "on", true));
            room(a, "open", true);
            c.ask(Online.msg("watch", "room", code.toLowerCase()));
            JSONObject v = Check.next(c, "seat", 5000);
            must(Lan.sane(v, null, 0) && !v.toString().contains(code) && !v.has("key") && v.getJSONArray("players").length() == 2 && v.getInt("n") == 1, "a sala vista de fora: " + v);
            must(!Lan.sane(new JSONObject(v.toString()).put("phase", "tocando"), null, 0) && !Lan.sane(new JSONObject(v.toString()).put("players", new JSONArray()), null, 0) && !Lan.sane(new JSONObject(v.toString()).put("lanes", 7), null, 0), "sala falsa");
            must(room(a, "n", 1).getInt("next") == 0, "quem joga vê quantos assistem");
            a.send(Online.msg("ready", "on", true)); q.send(Online.msg("ready", "on", true));
            Check.next(a, "load", 5000); Check.next(q, "load", 5000);
            a.send(Online.msg("loaded")); q.send(Online.msg("loaded"));
            long at = Check.next(a, "go", 5000).getLong("at");
            must(seat(c, "tocando").getLong("at") == at, "hora da largada para a plateia");
            q.send(ev(0, -50, 13, 500, 10, 0, 0)); q.send(ev(1, 10, 0, 0, 20, 1, 1));       // o segundo repete o fim do primeiro
            List<JSONObject> rest = new ArrayList<>();
            must(tape(c, 1, 9, rest).toString().equals("[-50,13,500,10,0,0,20,1,1]"), "eventos na ordem");
            q.send(ev(9, 30, 0, 2));
            must(room(q, "next", 3).getInt("n") == 1, "a sala pede o pedaço que faltou");
            for (long[] x : new long[][] {{25, 0, 1}, {25, 0, 10}, {5, 0, 3}, {9000000, 0, 3}}) q.send(ev(3, x));
            a.send(ev(0, 0, 13, 510));
            must(tape(c, 0, 3, rest).toString().equals("[0,13,510]"), "a outra pessoa");
            d.ask(Online.msg("watch", "room", code));       // entrou no meio: vem tudo desde o começo
            must(tape(d, 1, 9, new ArrayList<>()).length() == 9, "entrada no meio");
            // reações: uma conta só para todos; a segunda da mesma pessoa, logo em seguida, não conta, e a que não existe também não
            must(v.getBoolean("cheer"), "a sala diz que sabe das reações");
            for (String k : new String[] {"palma", "fogo"}) c.send(Online.msg("cheer", "k", k));
            for (String k : new String[] {"vaia", "palma"}) d.send(Online.msg("cheer", "k", k));
            a.send(Online.msg("cheer", "k", "palma"));      // quem joga não reage
            for (Online o : new Online[] {a, q, c, d}) { JSONObject m = Check.next(o, "cheer", 5000); must(m.getJSONArray("n").toString().equals("[2,0,0]") && Lan.sane(m, null, 0), "reações: " + m); }
            for (String n : new String[] {"[0,0,0]", "[1,2]", "[1,-1,0]", "[1,\"2\",0]", "[101,0,0]"}) must(!Lan.sane(Online.msg("cheer", "n", new JSONArray(n)), null, 0), "reação falsa: " + n);
            must(Crowd.said(new JSONArray("[1,3,2]")).equals("Assobio ×3") && Crowd.said(new JSONArray("[0,0,1]")).equals("Fogo"), "a reação que mais veio");
            for (JSONObject m : new JSONObject[] {Online.msg("state", "score", 999, "combo", 1, "mult", 1, "rock", 500, "swing", 0), Online.msg("cast", "power", "breu"), Online.msg("rtc", "k", "oi", "id", "x"), Online.msg("stands", "on", false), Online.msg("turma", "l", new JSONArray())}) c.send(m);
            a.send(Online.msg("state", "score", 100, "combo", 1, "mult", 1, "rock", 500, "swing", 0));
            must(Check.next(q, "state", 5000).getInt("score") == 100, "da plateia não sai nada");
            // cheia: a sétima pessoa não entra, e o placar entre quem joga não espera
            for (int i = 0; i < 4; i++) { Online o = new Online(url); all.add(o); more.add(o); o.ask(Online.msg("watch", "room", code)); Check.next(o, "seat", 5000); }
            old.ask(Online.msg("watch", "room", code));
            must(Check.next2(old, "err").getString("code").equals("lotada"), "plateia cheia");
            a.send(ev(1, 30, 13, 520));
            long t0 = System.nanoTime();
            q.send(Online.msg("state", "score", 300, "combo", 1, "mult", 1, "rock", 500, "swing", 0));
            JSONObject st;
            do st = Check.next(a, "state", 5000); while (st.getInt("score") != 300);
            must((System.nanoTime() - t0) / 1e6 < 250, "placar esperou a plateia: " + (System.nanoTime() - t0) / 1e6 + " ms");
            for (Online o : more) must(tape(o, 0, 6, new ArrayList<>()).length() == 6, "todos recebem");
            for (int i = 0; i < 25; i++) more.get(0).send(Online.msg("ping", "c", i));
            Check.next(more.get(0), "lost", 5000);          // cota própria, menor que a de quem joga
            Thread.sleep(Math.max(0, at + 300 - System.currentTimeMillis()));
            for (Online o : new Online[] {a, q}) o.send(Online.msg("end", "score", 1000, "hits", 10, "misses", 0, "best", 10, "failed", false));
            JSONObject f = Check.next(c, "final", 5000);
            must(Lan.sane(f, null, 0) && f.isNull("win") && !f.has("you") && f.getJSONArray("players").getJSONObject(0).getInt("pct") == 100, "resultado para a plateia: " + f);
            must(!Lan.sane(new JSONObject(f.toString()).put("win", 5), null, 0) && !Lan.sane(new JSONObject(f.toString()).put("players", "x"), null, 0), "resultado falso");
            // fechar vale para os dois, e o aplicativo antigo tira a plateia antes de a música começar
            q.send(Online.msg("stands", "on", false));
            must(Check.next(c, "out", 5000).getString("why").equals("fechada") && !room(a, "open", false).optBoolean("open"), "fechou");
            c.send(Online.msg("watch", "room", code));
            must(Check.next2(c, "err").getString("text").contains("fechada"), "fechada não entra");
            q.send(Online.msg("stands", "on", true)); room(a, "open", true);
            c.send(Online.msg("watch", "room", code)); seat(c, "sala");
            q.leave(); Check.next(a, "left", 5000);
            old.enter(Online.msg("join", "name", "Lia", "room", code), "Lia"); Check.full(old);
            a.send(Online.msg("ready", "on", true)); old.send(Online.msg("ready", "on", true));
            must(Check.next(c, "out", 5000).getString("why").equals("fechada"), "aplicativo antigo na sala");
            Check.next(old, "load", 5000);
            JSONObject x;
            while ((x = old.inbox.poll()) != null) must(!x.getString("t").equals("stands"), "recado que o aplicativo antigo não conhece");
            must(!Lan.sane(Online.msg("tape", "at", at, "who", 2, "k", 0, "n", 0, "e", new JSONArray("[1,2,3]")), null, 0) && !Lan.sane(Online.msg("tape", "at", at, "who", 0, "k", 0, "n", 0, "e", new JSONArray("[1,\"2\",3]")), null, 0), "entrega falsa");
        } finally { for (Online o : all) o.close(); h.close(); }
        System.out.println("  ok   plateia na Wi-Fi: eventos na ordem, entrada no meio, cheia, cota, fechar e aplicativo antigo");
    }

    /** Música do Estúdio de quem toca: quem não a tem é avisado antes, e vê só o placar. */
    private static void score() throws Exception {
        Check.server = "http://127.0.0.1:9";                 // ninguém atende: as mensagens entram à mão
        Check.Phone p = new Check.Phone(640, new java.util.HashMap<>(), null, true);
        Check.server = null;
        p.step(16);
        Check.plank(p, 1); must(p.g.screen == Game.Screen.ONLINE, "tela das salas: " + p.g.screen);
        p.shot("plateia-codigo");
        p.typed = "FOG"; Check.on(p, "Assistir com o código"); must(p.g.told().contains("quatro letras"), "código curto: " + p.g.told());
        p.typed = "fogo"; Check.on(p, "Assistir com o código"); must(p.g.told().startsWith("Procurando"), "procurar: " + p.g.told());
        // a lista da internet: as que esperam gente, e as em jogo no fim, que abrem a plateia sem código
        p.g.go(Game.Screen.LOBBY);
        p.g.lobby.got(new JSONArray("[{\"open\":false,\"name\":\"Lia\",\"pic\":\"saci\",\"song\":\"frevo-do-saci\",\"mode\":\"dupla\",\"lanes\":4,\"players\":1,\"max\":2}]"), new JSONArray("[{\"id\":\"a1b2c3d4e5f6\",\"song\":\"coco-do-lobisomem\",\"mode\":\"duelo\",\"lanes\":4,\"n\":3,\"players\":[{\"name\":\"Ana\",\"pic\":\"cantora\"},{\"name\":\"Bia\"}]}]"));
        p.step(16); p.shot("plateia-lista");
        p.g.buttons.get(1).go.run(); must(p.g.screen == Game.Screen.ONLINE && p.g.told().equals("Entrando na plateia..."), "assistir pela lista: " + p.g.screen + " " + p.g.told());
        double at = System.nanoTime() / 1e6 - 6000;
        JSONObject seat = Online.msg("seat", "phase", "tocando", "at", at, "song", Check.cardOf("a", "b"), "mode", "dupla", "lanes", 5, "n", 1, "players", new JSONArray("[{\"name\":\"Zeca\",\"diff\":1,\"online\":true},{\"name\":\"Zeca\",\"diff\":3,\"online\":true}]"));
        p.g.net.inbox.add(seat);
        p.until(() -> p.g.screen == Game.Screen.SEAT, 16, "folha");
        for (int i = 0; i < 30; i++) { p.step(16); Thread.sleep(3); }
        p.shot("plateia-so-placar");
        p.tap(400, 15 + 286); for (int i = 0; i < 10; i++) p.step(16);
        must(p.g.screen == Game.Screen.SEAT && p.snd.loaded == null, "sem a música, não há esteira: " + p.g.screen);
        p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.MENU, "voltar sai da plateia: " + p.g.screen);
        p.g.net.inbox.add(seat); p.step(16); must(p.g.screen == Game.Screen.MENU, "resposta atrasada não reabre a folha");
        for (boolean rail : new boolean[] {false, true}) {   // desistir antes de o servidor responder: pelo Voltar e pela barra
            Check.plank(p, 1); p.typed = "fogo"; Check.on(p, "Assistir com o código"); must(p.g.told().startsWith("Procurando"), "procurar de novo: " + p.g.told());
            if (rail) Check.on(p, "Jogo Rápido"); else p.g.key(Game.Key.BACK);
            p.step(16); Game.Screen was = p.g.screen; must(was == (rail ? Game.Screen.SONGS : Game.Screen.MENU), "saiu das salas: " + was);
            p.g.net.inbox.add(seat); p.step(16); p.step(16); must(p.g.screen == was, "a plateia abriu por cima de " + was + ": " + p.g.screen);
            if (rail) { p.g.key(Game.Key.BACK); p.step(16); }
        }
        p.g.close();
        System.out.println("  ok   plateia sem a música: avisa antes, só o placar");
    }

    /** Três aparelhos: dois tocam, e o terceiro acha a sala, assiste no meio, troca de pessoa, vê o resultado e é avisado quando fecham. */
    static void screens() throws Exception {
        score();
        Check.Phone a = new Check.Phone(800, new java.util.HashMap<>(), null, true), b = new Check.Phone(800, new java.util.HashMap<>(), null, true), c = new Check.Phone(800, new java.util.HashMap<>(), null, true);
        Check.Phone[] all = {a, b, c};
        String[] names = {"Zeca", "Maria", "Bia"};
        for (int i = 0; i < 3; i++) { Check.Phone p = all[i]; p.join(); p.step(16); p.g.auto = i == 0; Check.plank(p, 1); p.typed = names[i]; Check.nick(p); }
        Check.host(a);
        a.until(() -> a.g.roomCode() != null, 16, "abrir a sala");
        int port = a.g.lanPort();
        String code = a.g.roomCode();
        byte[][] cry = {Lan.beacon(code, "Zeca", port, 1, 2, "sala")};
        Thread t = new Thread(() -> {                       // o broadcast não anda em toda máquina de teste: repete o anúncio, como quem abriu
            try (java.net.DatagramSocket d = new java.net.DatagramSocket()) { for (;; Thread.sleep(200)) d.send(new java.net.DatagramPacket(cry[0], cry[0].length, java.net.InetAddress.getByName("127.0.0.1"), Lan.PORT)); } catch (java.io.IOException | InterruptedException e) { /* acabou */ }
        });
        t.setDaemon(true);
        t.start();
        Check.enter(b);
        b.until(() -> b.g.lanFound() > 0, 16, "achar a sala"); b.step(16);
        b.tap(400, 15 + 72);
        b.until(() -> b.g.screen == Game.Screen.ROOM, 16, "entrar");
        b.g.net.send(Online.msg("diff", "diff", 3));
        a.g.net.send(Online.msg("set", "song", "coco-do-lobisomem", "mode", "duelo"));
        for (long end = System.currentTimeMillis() + 5000; System.currentTimeMillis() < end && !a.g.stands.free(); Thread.sleep(12)) { a.step(12); b.step(12); }
        a.shot("plateia-sala");
        a.g.ready(); b.g.ready();
        // relógio de verdade para os três: é por ele que a plateia fica 2 s atrás
        long[] was = {System.nanoTime()};
        java.util.function.BooleanSupplier turn = () -> {
            try { Thread.sleep(12); } catch (InterruptedException e) { return false; }
            int ms = (int) ((System.nanoTime() - was[0]) / 1000000);
            was[0] += ms * 1000000L;
            if (b.g.rules != null && b.g.screen == Game.Screen.PLAY) b.g.rules.rock = 500;      // Maria não toca nada, mas a fogueira dela não apaga
            for (Check.Phone p : all) p.step(ms);
            return true;
        };
        for (long end = System.currentTimeMillis() + 20000; (a.g.screen != Game.Screen.PLAY || b.g.screen != Game.Screen.PLAY || a.snd.pos < 4000) && System.currentTimeMillis() < end; ) turn.getAsBoolean();
        must(a.g.screen == Game.Screen.PLAY && b.g.screen == Game.Screen.PLAY && a.snd.pos >= 4000, "começar junto: " + a.g.screen + " " + b.g.screen);
        Rules ra = a.g.rules, rb = b.g.rules;
        cry[0] = Lan.beacon(code, "Zeca", port, 2, 2, "tocando", "Maria", "Coco do Lobisomem", 0);
        Check.enter(c);
        for (long end = System.currentTimeMillis() + 5000; c.g.lanFound() == 0 && System.currentTimeMillis() < end; ) turn.getAsBoolean();
        for (int i = 0; i < 20; i++) turn.getAsBoolean();
        c.shot("plateia-achar");
        c.tap(400, 15 + 72);
        for (long end = System.currentTimeMillis() + 5000; c.g.screen != Game.Screen.SEAT && System.currentTimeMillis() < end; ) turn.getAsBoolean();
        must(c.g.screen == Game.Screen.SEAT, "abrir a folha da plateia: " + c.g.screen + " " + c.logs);
        for (int i = 0; i < 90; i++) turn.getAsBoolean();
        c.shot("plateia-folha");
        c.tap(500, 15 + 286);                               // Assistir
        for (long end = System.currentTimeMillis() + 20000; (c.g.screen != Game.Screen.WATCH || !c.snd.on) && System.currentTimeMillis() < end; ) turn.getAsBoolean();
        must(c.g.screen == Game.Screen.WATCH && c.snd.on, "assistir: " + c.g.screen + " " + c.logs);
        Rules[] seen = c.g.stands.plays();
        must(c.g.stands.seat.getJSONArray("players").getJSONObject(1).getString("part").equals("baixo"), "Maria entrou no baixo: " + c.g.stands.seat);
        for (long end = System.currentTimeMillis() + 6000; System.currentTimeMillis() < end && a.snd.pos < 11000; ) turn.getAsBoolean();
        must(a.snd.pos - c.snd.pos > 1700 && a.snd.pos - c.snd.pos < 2400, "atraso: " + (a.snd.pos - c.snd.pos));
        must(seen[0].hits > 3 && seen[0].misses == 0 && seen[1].misses > 0 && seen[1].hits == 0, "os dois: " + seen[0].hits + " " + seen[1].misses);
        c.shot("plateia-esteira"); a.shot("plateia-quem-joga");
        c.tap(800 - 55, 108 + 20);                          // Palmas
        for (long end = System.currentTimeMillis() + 5000; a.g.stands.cheers.length() == 0 && System.currentTimeMillis() < end; ) turn.getAsBoolean();
        for (int i = 0; i < 3; i++) turn.getAsBoolean();
        must(a.g.stands.cheers.toString().equals("[1,0,0]") && c.g.buttons.stream().anyMatch(x -> "Palmas ×1".equals(x.text)), "palmas: " + a.g.stands.cheers);
        a.shot("plateia-palmas"); c.shot("plateia-reagir");
        UprightCheck.turn(c, 440, 978); c.shot("plateia-em-pe"); UprightCheck.turn(c, 800, 360);
        c.tap(400 + 32, 318 + 18); c.shot("plateia-outra");
        must(c.g.board.mate.name.equals("Zeca"), "trocar de pessoa num toque: " + c.g.board.mate.name);
        for (long end = System.currentTimeMillis() + 60000; c.g.screen == Game.Screen.WATCH && System.currentTimeMillis() < end; ) turn.getAsBoolean();
        must(c.g.screen == Game.Screen.SEAT && !c.snd.on, "resultado: " + c.g.screen);
        for (int i = 0; i < 2; i++) { Rules x = i == 0 ? ra : rb; for (int k = 0; k < x.notes.length; k++) must(x.notes[k].st == seen[i].notes[k].st, "partida " + i + ", nota " + k + ": " + x.notes[k].st + " x " + seen[i].notes[k].st); must(x.score == seen[i].score && x.misses == seen[i].misses, "placar " + i); }
        c.shot("plateia-fim");
        a.tap(400 + 64, 50 + 212); for (int i = 0; i < 5; i++) turn.getAsBoolean();      // Voltar pra sala
        must(a.g.screen == Game.Screen.ROOM, "voltar à sala: " + a.g.screen);
        a.tap(400 + 270 - 66, 6 + 25);                       // 1 assistindo: fecha
        for (long end = System.currentTimeMillis() + 5000; c.g.screen != Game.Screen.ONLINE && System.currentTimeMillis() < end; ) turn.getAsBoolean();
        must(c.g.screen == Game.Screen.ONLINE && c.g.told().contains("fechou a plateia"), "avisar que fechou: " + c.g.screen + " " + c.g.told());
        c.shot("plateia-fechada");
        t.interrupt();                                      // o anúncio desta sala para aqui
        for (Check.Phone p : all) p.g.close();
        System.out.println("  ok   telas da plateia: achar na Wi-Fi, folha, esteira 2 s atrás, trocar, resultado igual nota por nota e fechar");
    }
}
