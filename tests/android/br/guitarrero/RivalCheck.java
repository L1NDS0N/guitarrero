package br.guitarrero;

import static br.guitarrero.Check.must;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** A esteira da outra pessoa da sala: contas iguais às da web, a sala da Wi-Fi e as três formas em 640x360 e 800x360. */
final class RivalCheck {
    private static double[][] round(JSONArray a) {
        double[][] r = new double[a.length()][];
        for (int i = 0; i < r.length; i++) r[i] = new double[] {a.getJSONArray(i).getDouble(0), a.getJSONArray(i).getDouble(1), a.getJSONArray(i).getDouble(2)};
        return r;
    }
    private static void near(double a, double b, String what) { must(Math.abs(a - b) < 1e-6, what + ": " + a + " x " + b); }

    static void run(File f) throws Exception {
        JSONObject all = new JSONObject(new String(Files.readAllBytes(f.toPath()), "UTF-8"));
        JSONArray games = all.getJSONArray("games"), l = all.getJSONArray("places");
        int steps = 0;
        for (int k = 0; k < games.length(); k++) {
            final JSONObject o = games.getJSONObject(k);
            final int lanes = o.getInt("lanes"), diff = o.getInt("diff"), off = o.getInt("off");
            final JSONArray n = o.getJSONArray("notes"), b = o.getJSONArray("beats"), bars = o.getJSONArray("bars");
            Rival r = new Rival(bits -> {
                Rules.Note[] notes = new Rules.Note[n.length()];
                for (int i = 0; i < notes.length; i++) { JSONArray q = n.getJSONArray(i); notes[i] = new Rules.Note(q.getInt(0) + off, q.getInt(1), q.getInt(2), q.getInt(3)); }
                int[] beats = new int[b.length()];
                boolean[] bar = new boolean[beats.length];
                for (int i = 0; i < beats.length; i++) beats[i] = b.getInt(i) + off;
                for (int i = 0; i < bars.length(); i++) bar[bars.getInt(i)] = true;
                Thumbs.dress(notes, lanes, diff, bits, beats, bar, null, null);
                return new Rules(notes, diff, lanes, false, "dupla", CrowdCheck.QUIET);
            }, lanes, off);
            JSONArray s = o.getJSONArray("steps");
            for (int i = 0; i < s.length(); i++, steps++) {
                JSONArray w = s.getJSONArray(i), got = w.getJSONArray(1);
                for (int j = 0; j < got.length(); j++) r.hear(got.getJSONArray(j).getJSONObject(0), got.getJSONArray(j).getDouble(1));
                r.step(w.getDouble(0));
                near(r.delay, w.getDouble(2), "partida " + k + ", quadro " + i + ", atraso"); near(r.at, w.getDouble(3), "partida " + k + ", quadro " + i + ", tempo");
                must((r.play == null) == w.isNull(4), "começo da partida " + k);
                if (r.play == null) continue;
                double[] have = {r.play.hits, r.play.misses, r.play.combo, r.play.score, r.play.held};
                for (int j = 0; j < have.length; j++) near(have[j], w.getJSONArray(4).getDouble(j), "partida " + k + ", quadro " + i + ", campo " + j);
            }
        }
        for (int i = 0; i < l.length(); i++) {
            JSONArray q = l.getJSONArray(i);
            double[] got = Rival.place(q.getDouble(0), q.getDouble(1), q.getInt(2), round(q.getJSONArray(3)));
            must((got == null) == q.isNull(4), "cabe ou não: " + q);
            for (int j = 0; got != null && j < 4; j++) near(got[j], q.getJSONArray(4).getDouble(j), "lugar " + q);
        }
        JSONArray w = all.getJSONArray("words"), m = all.getJSONArray("small"), p = all.getJSONArray("paces");
        for (int i = 0; i < w.length(); i++) { JSONArray q = w.getJSONArray(i); double[] got = Rival.words(q.getDouble(0), q.getDouble(1), q.getDouble(2)); for (int j = 0; j < 4; j++) near(got[j], q.getJSONArray(3).getDouble(j), "letra " + q); }
        for (int i = 0; i < m.length(); i++) { JSONArray q = m.getJSONArray(i); near(Rival.small(q.getInt(0), q.getDouble(1)), q.getDouble(2), "compacta " + q); }
        for (int i = 0; i < p.length(); i++) {
            Rival r = new Rival(null, 4, 0);
            String s = p.getJSONArray(i).getString(1);
            double t = 0, dt = p.getJSONArray(i).getDouble(0);
            for (int j = 0; j < s.length(); j++, t += dt) must(r.due(t) == (s.charAt(j) == '1'), "quadros a cada " + dt + ", " + j);
        }
        System.out.println("  ok   esteira da outra pessoa: " + games.length() + " partidas em " + steps + " quadros, " + l.length() + " telas e quem cede quando faltam quadros, iguais à web");
    }

    private static final LanHost.Songs SONGS = new LanHost.Songs() {
        public String first() { return "a"; }
        public boolean has(String id) { return id.equals("a"); }
        public int length(String id) { return 2500; }
        public int notes(String id, int diff, String part) { return 10; }
        public boolean plays(String id, String part) { return part.equals("guitarra"); }
    };
    private static JSONObject ev(int n, long... e) { JSONArray l = new JSONArray(); for (long v : e) l.put(v); return Online.msg("ev", "n", n, "k", 0, "e", l); }
    private static JSONObject told(Online o, boolean view, int next) throws Exception { JSONObject m; do m = Check.next(o, "stands", 5000); while (m.optBoolean("view") != view || m.getInt("next") != next); must(Lan.sane(m, null, 0), "recado: " + m); return m; }
    private static void none(Online o, String t) throws Exception { Thread.sleep(250); for (JSONObject m; (m = o.inbox.poll()) != null; ) must(!m.getString("t").equals(t), "não era para chegar: " + m); }

    /** A sala da Wi-Fi: nada anda sem alguém querendo ver, a entrega é na hora e só para a outra pessoa, queda e volta, plateia fechada, aplicativo antigo e sala grande. */
    static void lan() throws Exception {
        for (boolean old : new boolean[] {false, true}) {
            LanHost h = new LanHost(SONGS, 9, new ArrayList<>(), 20000, 5000, 150);
            String url = "ws://127.0.0.1:" + h.start();
            Online a = new Online(url), b = new Online(url), c = new Online(url);
            try {
                a.enter(Online.msg("create", "v", 3, "name", "Ana"), "Ana");
                String code = Check.next(a, "room", 5000).getString("room");
                b.enter(Online.msg("join", "v", 3, "name", "Bia", "room", code), "Bia");
                String key = Check.next(b, "room", 5000).getString("key");
                a.send(Online.msg("stands", "on", false));     // plateia fechada: quem joga junto vê do mesmo jeito
                if (!old) b.send(Online.msg("stands", "on", true));
                a.send(Online.msg("ready", "on", true)); b.send(Online.msg("ready", "on", true));
                Check.next(a, "load", 5000); Check.next(b, "load", 5000);
                a.send(Online.msg("loaded")); b.send(Online.msg("loaded"));
                long at = Check.next(a, "go", 5000).getLong("at"); Check.next(b, "go", 5000);
                if (old) {                                  // o aplicativo antigo não recebe recado novo, e a partida segue como sempre
                    a.send(Online.msg("view", "on", true, "n", 0));
                    none(b, "stands"); none(a, "tape");
                    b.send(Online.msg("state", "score", 100, "combo", 1, "mult", 1, "rock", 500, "swing", 0));
                    must(Check.next(a, "state", 5000).getInt("score") == 100, "só o placar");
                    continue;
                }
                b.send(ev(0, 0, 13, 500)); none(a, "tape");     // ninguém quer ver: a sala nem guarda
                a.send(Online.msg("view", "on", true, "n", 0));
                told(b, true, 0);
                long t0 = System.nanoTime();
                b.send(ev(0, -50, 13, 500, 10, 0, 0));
                JSONObject m = Check.next(a, "tape", 5000);
                must((System.nanoTime() - t0) / 1e6 < 150, "entrega demorou " + (System.nanoTime() - t0) / 1e6 + " ms");
                must(Lan.sane(m, null, 0) && m.getLong("at") == at && m.getInt("who") == 1 && m.getInt("n") == 0 && m.getJSONArray("e").toString().equals("[-50,13,500,10,0,0]"), "lote: " + m);
                none(b, "tape");                            // quem não pediu não recebe, nem o próprio
                b.send(ev(1, 10, 0, 0, 20, 1, 1)); must(Check.next(a, "tape", 5000).getInt("n") == 2, "o repetido não volta");
                b.send(ev(9, 30, 0, 2)); told(b, true, 3);      // faltou um pedaço: a sala pede de novo
                c.enter(Online.msg("join", "v", 3, "name", "Bia", "room", code, "key", key), "Bia");      // Bia caiu e voltou por outra ligação
                told(c, true, 3);
                c.send(ev(3, 40, 0, 3)); must(Check.next(a, "tape", 5000).getInt("n") == 3, "depois da volta");
                a.send(Online.msg("view", "on", true, "n", 1));      // e quem vê diz de onde continuar
                must(Check.next(a, "tape", 5000).getJSONArray("e").length() == 9, "continuar do 1");
                a.send(Online.msg("view", "on", false, "n", 4)); told(c, false, 4);
                c.send(ev(4, 50, 0, 4)); none(a, "tape");
                for (Object n : new Object[] {-1, 1.5, "0", 16001}) a.send(Online.msg("view", "on", true, "n", n));
                none(c, "stands");
            } finally { a.close(); b.close(); c.close(); h.close(); }
        }
        must(!Lan.sane(Online.msg("stands", "n", 0, "open", true, "on", true, "next", 0, "view", 1), null, 0), "recado falso");
        System.out.println("  ok   esteira da outra pessoa na Wi-Fi: só anda quando alguém quer ver, na hora, com queda e volta, plateia fechada e aplicativo antigo");
    }

    private static void shot(Check.Phone p, String name) throws Exception { Cena.width(Math.round(p.vw * 683 / 640)); p.step(1); p.shot(name); }      // o quintal é um só para os dois aparelhos do teste
    /** Dois celulares, um de cada tamanho: a forma de cada um, o toque na placa, o aviso de que não coube, nota por nota e a própria partida intacta. */
    static void screens() throws Exception {
        Check.Phone a = new Check.Phone(640, new HashMap<>(), null, true), b = new Check.Phone(800, new HashMap<>(), null, true);
        Check.Phone[] all = {a, b};
        String[] names = {"Zeca", "Maria"};
        for (int i = 0; i < 2; i++) { Check.Phone p = all[i]; p.join(); p.step(16); p.g.auto = true; Check.plank(p, 1); p.typed = names[i]; Check.nick(p); }
        Check.host(a);
        a.until(() -> a.g.roomCode() != null, 16, "abrir a sala");
        final byte[] cry = Lan.beacon(a.g.roomCode(), "Zeca", a.g.lanPort(), 1, 2, "sala");
        Thread t = new Thread(() -> { try (java.net.DatagramSocket d = new java.net.DatagramSocket()) { for (;; Thread.sleep(200)) d.send(new java.net.DatagramPacket(cry, cry.length, java.net.InetAddress.getByName("127.0.0.1"), Lan.PORT)); } catch (java.io.IOException | InterruptedException e) { /* acabou */ } });
        t.setDaemon(true);
        t.start();
        Check.enter(b);
        b.until(() -> b.g.lanFound() > 0, 16, "achar a sala"); b.step(16);
        b.tap(400, 15 + 72);
        b.until(() -> b.g.screen == Game.Screen.ROOM, 16, "entrar");
        b.g.net.send(Online.msg("diff", "diff", 3)); a.g.net.send(Online.msg("diff", "diff", 2));
        a.g.net.send(Online.msg("set", "song", "coco-do-lobisomem", "mode", "dupla"));
        for (int i = 0; i < 60; i++) { for (Check.Phone p : all) p.step(12); Thread.sleep(12); }
        shot(a, "outra-sala");
        a.tap(320 - 270 + 40, 6 + 25); Check.on(a, "Lado a lado"); must("1".equals(a.prefs.get("rival")), "o botão da sala troca a forma: " + a.prefs.get("rival"));
        Check.on(a, "Não ver"); must("2".equals(a.prefs.get("rival")), "e esconde: " + a.prefs.get("rival")); Check.on(a, "Compacta"); must("0".equals(a.prefs.get("rival")), "e volta");
        Check.on(a, "Fechar"); a.step(16); must(a.g.screen == Game.Screen.ROOM && !Check.has(a, "Lado a lado"), "o X fecha só a janela");
        a.g.ready(); b.g.ready();
        long[] was = {System.nanoTime()};
        java.util.function.BooleanSupplier turn = () -> {
            try { Thread.sleep(12); } catch (InterruptedException e) { return false; }
            int ms = (int) ((System.nanoTime() - was[0]) / 1000000);
            was[0] += ms * 1000000L;
            for (Check.Phone p : all) p.step(ms);
            return true;
        };
        for (long end = System.currentTimeMillis() + 30000; (a.g.screen != Game.Screen.PLAY || b.g.screen != Game.Screen.PLAY || a.snd.pos < 9000) && System.currentTimeMillis() < end; ) turn.getAsBoolean();
        Rival ra = a.g.board.mate.rival, rb = b.g.board.mate.rival;
        Rules pa = a.g.rules, pb = b.g.rules;
        must(ra.on() && rb.on() && ra.play.hits > 3 && rb.play.hits > 3, "as duas esteiras: " + ra.on() + " " + rb.on());
        must(ra.play.diff == 3 && rb.play.diff == 2 && ra.part.equals("Baixo") && rb.part.equals("Guitarra"), "a dificuldade e o instrumento dela: " + ra.part + " " + rb.part);
        must(pa.now - ra.at < 450 && pb.now - rb.at < 450, "atraso de " + (pa.now - ra.at) + " e " + (pb.now - rb.at) + " ms");
        shot(a, "outra-compacta-640"); shot(b, "outra-compacta-800");
        for (Check.Phone p : all) p.g.turn("pins", true);     // tocando nos pinos a esteira vai de beira a beira: a placa e a outra esteira ficam no alto, fora dela
        for (int i = 0; i < 10; i++) turn.getAsBoolean();
        must(a.g.board.wide && b.g.board.wide && a.g.board.touch(110, 300) == 1, "esteira larga na sala");
        shot(a, "outra-pinos-640"); shot(b, "outra-pinos-800");
        a.tap(110, 57); b.tap(110, 57);                      // na placa: lado a lado, com os pinos ou com os botões
        for (Check.Phone p : all) p.g.turn("pins", false);
        for (int i = 0; i < 10; i++) { turn.getAsBoolean(); if (a.g.board.saying().contains("ficou compacta")) break; }
        must(ra.tight && ra.spot == null && a.g.board.saying().contains("ficou compacta"), "em 640 não cabe, e avisa: " + a.g.board.saying());
        shot(a, "outra-aviso-640");
        for (int i = 0; i < 10; i++) turn.getAsBoolean();
        must(rb.spot != null && "1".equals(b.prefs.get("rival")), "em 800 cabe");
        for (long end = System.currentTimeMillis() + 3500; System.currentTimeMillis() < end; ) turn.getAsBoolean();
        shot(b, "outra-lado-800");
        int misses = pb.misses;
        a.tap(110, 57); b.tap((float) rb.spot[2], 113 + 23);
        for (int i = 0; i < 10; i++) turn.getAsBoolean();
        must(!ra.on() && !rb.on() && rb.spot == null && "2".equals(b.prefs.get("rival")), "não ver");
        for (long end = System.currentTimeMillis() + 2500; System.currentTimeMillis() < end; ) turn.getAsBoolean();
        shot(a, "outra-nao-ver-640"); shot(b, "outra-nao-ver-800");
        int had = rb.feed.l.n;
        for (int i = 0; i < 40; i++) turn.getAsBoolean();
        must(rb.feed.l.n == had, "sem ninguém querendo ver, nada é mandado");
        b.tap(110, 57);                                     // de novo compacta, no meio da música: recupera o que não viu
        for (long end = System.currentTimeMillis() + 8000; System.currentTimeMillis() < end && pb.now - rb.at > 450; ) turn.getAsBoolean();
        must(pb.now - rb.at < 450 && rb.feed.l.n > had, "recuperar: " + (pb.now - rb.at) + " ms atrás");
        for (int k = 0; k < rb.play.notes.length; k++) if (pa.notes[k].ms < rb.at - 200) must(rb.play.notes[k].st == pa.notes[k].st, "nota " + k + ": " + rb.play.notes[k].st + " x " + pa.notes[k].st);
        must(pa.misses == 0 && pb.misses == 0 && misses == 0, "a partida de quem vê: " + pa.misses + " e " + pb.misses + " erros");
        // Em pé: sempre a compacta, embaixo dos recados; em tela curta, só a placa
        for (float vh : new float[] {782, 978}) {
            UprightCheck.turn(b, 440, vh);
            for (int i = 0; i < 20; i++) turn.getAsBoolean();
            must(b.g.screen == Game.Screen.PLAY && rb.spot == null && rb.on(), "em pé, na sala: " + b.g.screen);
            b.g.touch(5, 60, Hud.mateY(true, true, true) + 20, 0); b.g.touch(5, 60, Hud.mateY(true, true, true) + 20, 2);      // a placa: lado a lado não cabe em pé
            for (int i = 0; i < 10; i++) turn.getAsBoolean();
            must("1".equals(b.prefs.get("rival")) && rb.tight && rb.spot == null, "em pé não há lado a lado: " + b.prefs.get("rival"));
            shot(b, "outra-em-pe-" + (int) vh);
            for (int k = 0; k < 2; k++) { b.g.touch(5, 60, Hud.mateY(true, true, true) + 20, 0); b.g.touch(5, 60, Hud.mateY(true, true, true) + 20, 2); for (int i = 0; i < 10; i++) turn.getAsBoolean(); }
        }
        t.interrupt();                                      // o anúncio desta sala para aqui
        for (Check.Phone p : all) p.g.close();
        System.out.println("  ok   telas da esteira da outra pessoa: compacta, lado a lado, aviso, não ver, troca no meio e nota por nota em 640 e 800");
    }
}
