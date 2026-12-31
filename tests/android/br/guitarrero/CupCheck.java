package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Torneios: as mesmas falas da web (tests/cup_test.mjs) e as telas, com as mensagens do servidor entrando à mão. */
final class CupCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }

    static void run(File script) throws Exception {
        JSONArray all = new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        Cup.Hour hour = t -> String.format("%02d:%02d", t / 3600000 % 24, t / 60000 % 60);
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.getJSONObject(i);
            String kind = o.getString("kind");
            String[] w = kind.equals("amigos") ? Cup.words(o.optJSONObject("c"), o.getLong("now")) : kind.equals("semana") ? Cup.week(o.optJSONObject("w"), o.getLong("now"), hour) : kind.equals("feito") ? Cup.done(o.getJSONObject("d")) : Cup.rules(o.getJSONObject("w"), hour);
            must(new JSONArray(w).toString().equals(o.getJSONArray("want").toString()), "fala " + i + ": " + new JSONArray(w) + " x " + o.getJSONArray("want"));
            if (o.optJSONObject("c") != null) must(new JSONArray(Cup.phases(o.getJSONObject("c"))).toString().equals(o.getJSONArray("phases").toString()), "fases " + i);
        }
        System.out.println("  ok   torneios: " + all.length() + " falas iguais às da web");
    }

    /** Um torneio inteiro na Wi-Fi: o anfitrião, quem entra, quem cai e volta, quem desiste e quem só assiste. Tudo o que ele manda passa pela peneira de Lan. */
    static void lan() throws Exception {
        for (int n = 2; n <= 16; n++) for (int k = 0; k < 20; k++) {
            java.util.List<int[]> l = LanCup.draw(n, new java.util.Random(n * 100 + k));
            java.util.Set<Integer> who = new java.util.HashSet<>();
            for (int[] m : l) { must(m[0] >= 0 && who.add(m[0]) && (m[1] < 0 || who.add(m[1])), "sorteio"); }
            must(who.size() == n && Integer.bitCount(l.size()) == 1 && l.size() < n && l.size() * 2 >= n, "sorteio de " + n);
        }
        for (int n : new int[] {2, 5, 16}) {
            LanHost h = new LanHost(Check.SONGS, 9, new java.util.ArrayList<>(), 600, 5000, 50);
            h.rest = 300;
            String url = "ws://127.0.0.1:" + h.start();
            Bot[] all = new Bot[n];
            try {
                for (int i = 0; i < n; i++) { all[i] = new Bot(url, i); all[i].net.ask(i == 0 ? Online.msg("cup-new", "name", "G0", "pic", "saci") : Online.msg("cup-enter", "name", "G" + i, "pic", "saci", "code", all[0].cup.getString("code").toLowerCase())); all[i].until(b -> b.cup != null && b.cup.getInt("you") >= 0); }
                JSONObject dup = new Bot(url, 99).ask(Online.msg("cup-enter", "name", "g1", "code", all[0].cup.getString("code")), "err");
                must(dup.getString("code").equals(n == 16 ? "torneio" : "nome"), "nome repetido ou cheio: " + dup);
                must(new Bot(url, 98).ask(Online.msg("cup-enter", "name", "Rui", "code", "NADA"), "err").getString("code").equals("torneio-sumiu"), "código errado");
                must(new Bot(url, 97).ask(Online.msg("create", "name", "Rui"), "err").getString("code").equals("cheio"), "sala com o torneio aberto");
                all[1].net.send(Online.msg("cup-go")); all[0].net.send(Online.msg("cup-set", "diff", 2, "lanes", 5, "song", "b"));
                all[1].until(b -> b.cup.getInt("diff") == 2);
                must(all[1].cup.getString("phase").equals("aberto") && all[1].cup.getString("song").equals("b") && all[1].cup.getInt("lanes") == 5, "só quem abriu manda: " + all[1].cup);
                all[0].until(b -> b.cup.getJSONArray("people").length() == n);
                Bot fan = null;
                all[0].net.send(Online.msg("cup-go"));
                all[0].until(b -> b.cup.getString("phase").equals("jogando"));
                if (n == 5) { fan = new Bot(url, 50); fan.net.ask(Online.msg("cup-enter", "name", "Vó", "code", all[0].cup.getString("code"))); fan.until(b -> b.cup != null); must(fan.cup.getInt("you") == -1 && !fan.cup.has("key"), "plateia"); }
                for (Bot b : all) b.until(x -> x.cup.getString("phase").equals("fim"));
                JSONObject c = all[0].cup;
                must(c.getJSONArray("people").getJSONObject(n - 1).getInt("place") == 1, "vence quem toca melhor: " + c);
                must(c.getJSONArray("rounds").length() == 32 - Integer.numberOfLeadingZeros(n - 1), "fases");
                for (Bot b : all) for (int i = 0; i < b.results.size(); i++) must(b.results.get(i).getBoolean("cup") && b.results.get(i).getBoolean("won") == (b.me == n - 1 || i < b.results.size() - 1), "resultado de " + b.me);
                if (fan != null) must(fan.lives > 0 && all[0].lives >= 0, "placares para a plateia");
                all[0].net.send(Online.msg("cup-again")); all[1].until(b -> b.cup.getString("phase").equals("aberto"));
                must(all[1].cup.getJSONArray("rounds").length() == 0 && all[1].cup.getJSONArray("people").length() == n, "outra vez");
                if (n == 5) {                               // na segunda: um cai no meio e volta, um some, um desiste
                    all[4].stop = true; all[3].stop = true;
                    all[0].net.send(Online.msg("cup-go"));
                    all[4].until(b -> b.cup.getString("phase").equals("jogando"));
                    all[3].net.close(); all[2].net.send(Online.msg("cup-out"));
                    JSONObject back = Online.msg("cup-enter", "name", "G4", "code", all[4].cup.getString("code"), "key", all[4].cup.getString("key"));
                    all[4].net.close(); Bot again = new Bot(url, 4); again.net.ask(back);
                    again.until(b -> b.cup != null && b.cup.getString("phase").equals("fim"));
                    must(again.cup.getInt("you") == all[4].cup.getInt("you") && again.cup.getJSONArray("people").getJSONObject(again.cup.getInt("you")).getInt("place") == 1, "caiu, voltou e venceu: " + again.cup);
                }
            } finally { h.close(); for (Bot b : Bot.open) b.net.close(); Bot.open.clear(); }
        }
        String good = "{\"t\":\"cup\",\"now\":1,\"code\":\"SACI\",\"phase\":\"jogando\",\"next\":0,\"song\":\"a\",\"diff\":1,\"lanes\":4,\"max\":16,\"you\":0,\"boss\":0,\"people\":[{\"name\":\"Ana\",\"on\":true,\"out\":false,\"place\":0},{\"name\":\"Bia\",\"on\":true,\"out\":false,\"place\":0}],\"rounds\":[[{\"a\":0,\"b\":1,\"w\":null,\"s\":null,\"on\":true}]]}";
        must(Lan.sane(new JSONObject(good), null, 0), "torneio bom recusado");
        for (String[] r : new String[][] {{"\"you\":0", "\"you\":7"}, {"\"b\":1", "\"b\":9"}, {"\"a\":0", "\"a\":null"}, {"\"w\":null", "\"w\":\"x\""}, {"[[", "[[],["}, {"\"s\":null", "\"s\":[1]"}, {"jogando", "aberto"}, {"SACI", "<b>"}, {"\"name\":\"Bia\"", "\"name\":\"\""}, {"\"boss\":0", "\"boss\":-1"}, {"\"lanes\":4", "\"lanes\":7"}})
            must(!Lan.sane(new JSONObject(good.replace(r[0], r[1])), null, 0), "torneio que derrubaria a tela: " + r[1]);
        must(Lan.sane(new JSONObject("{\"t\":\"cup-live\",\"s\":[null,[[1,2,3,4],null]]}"), null, 0) && !Lan.sane(new JSONObject("{\"t\":\"cup-live\",\"s\":[[[1,2],null]]}"), null, 0) && !Lan.sane(new JSONObject("{\"t\":\"week\"}"), null, 0), "placares");
        byte[] d = Lan.beacon("SACI", "Ana", 4321, 9, LanCup.MAX, "torneio");
        Lan.Seen s = Lan.parse(d, d.length, "10.0.0.7", 5);
        must(s != null && s.cup() && s.open(), "anúncio do torneio"); d = Lan.beacon("SACI", "Ana", 4321, 9, LanCup.MAX, "chave"); must(!Lan.parse(d, d.length, "10.0.0.7", 5).open(), "chave andando");
        System.out.println("  ok   torneio na Wi-Fi: 2, 5 e 16 pessoas, queda, desistência, plateia, outra vez e mensagens falsas");
    }
    private interface Ask { boolean ok(Bot b) throws Exception; }
    /** Um aparelho que joga sozinho: acerta tantas notas quanto o seu número. */
    private static final class Bot {
        static final java.util.List<Bot> open = new java.util.ArrayList<>();
        final Online net;
        final int me;
        final java.util.List<JSONObject> results = new java.util.ArrayList<>(), box = new java.util.ArrayList<>();
        JSONObject cup, room, load;
        int lives;
        boolean stop;
        Bot(String url, int me) { net = new Online(url); this.me = me; open.add(this); }
        void poll() throws Exception {
            for (JSONObject m; (m = net.inbox.poll()) != null; ) {
                must(Lan.sane(m, room, net.now(false)), "o anfitrião mandou o que a peneira recusa: " + m);
                box.add(m);
                switch (m.getString("t")) {
                    case "cup": cup = m; break;
                    case "cup-live": lives++; break;
                    case "room": room = m; break;
                    case "result": results.add(m); room = null; net.over(); break;
                    case "load": load = m; if (!stop) net.send(Online.msg("loaded")); break;
                    case "go": { int hits = Math.min(10, me); if (!stop) net.send(Online.msg("state", "score", hits * 50, "combo", 0, "mult", 1, "rock", 500, "swing", 0)); at = System.currentTimeMillis() + 2600; break; }
                    default:
                }
            }
            if (at != 0 && System.currentTimeMillis() > at) { at = 0; int hits = Math.min(10, me); net.send(Online.msg("end", "score", me * 50 + hits * 50, "hits", hits, "misses", 10 - hits, "best", hits, "failed", false)); }
        }
        long at;
        void until(Ask ok) throws Exception { for (long end = System.currentTimeMillis() + 40000; !ok.ok(this); Thread.sleep(5)) { for (Bot b : new java.util.ArrayList<>(open)) b.poll(); must(System.currentTimeMillis() < end, "G" + me + " esperou demais: " + cup); } }
        JSONObject ask(JSONObject m, String kind) throws Exception { net.ask(m); until(b -> { for (JSONObject x : b.box) if (x.getString("t").equals(kind)) return true; return false; }); for (JSONObject x : box) if (x.getString("t").equals(kind)) return x; return null; }
    }

    private static final String[] NAMES = {"Zé do Pífano", "Maria Bonita", "Chico da Viola", "Dona Zefa", "Bento Arretado", "Rosa", "Tião", "Guitarrista Arretado"}, PICS = {"vo", "cantora", "saci", "mula", "menino", "coruja", "radio", "et"};
    private static JSONArray people(int n, int[] place) {
        JSONArray l = new JSONArray();
        for (int i = 0; i < n; i++) l.put(Online.msg("", "name", i < 8 ? NAMES[i] : "Gente " + i, "pic", PICS[i % 8], "on", i != 5, "out", false, "place", place == null ? 0 : place[i], "day", 0, "k", 0));
        return l;
    }
    /** Fases em texto, "a b w sa sb": -1, ninguém; "d" no fim, passou direto. */
    private static JSONArray rounds(boolean on, String... rounds) throws Exception {
        JSONArray all = new JSONArray();
        for (String r : rounds) {
            JSONArray l = new JSONArray();
            for (String m : r.split(",")) {
                String[] v = m.trim().split(" ");
                Object[] who = new Object[3], s = new Object[2];
                for (int i = 0; i < 3; i++) who[i] = v[i].equals("-1") ? JSONObject.NULL : Integer.valueOf(v[i]);
                boolean scored = v.length > 4;
                for (int i = 0; i < 2 && scored; i++) s[i] = v[3 + i].equals("-1") ? JSONObject.NULL : Integer.valueOf(v[3 + i]);
                l.put(Online.msg("", "a", who[0], "b", who[1], "w", who[2], "on", on && v[2].equals("-1"), "direct", v[v.length - 1].equals("d"), "s", scored ? new JSONArray().put(s[0]).put(s[1]) : JSONObject.NULL));
            }
            all.put(l);
        }
        return all;
    }
    private static JSONObject cup(String phase, long next, int you, int n, int[] place, String... rounds) throws Exception {
        return Online.msg("cup", "now", System.currentTimeMillis(), "code", "SACI", "phase", phase, "next", next, "song", "coco-do-lobisomem", "diff", 1, "lanes", 4, "max", 16, "you", you, "boss", 0, "key", "abc", "people", people(n, place), "rounds", rounds(next == 0, rounds));
    }
    private static JSONObject week(String phase, int you, int n) throws Exception {
        long now = System.currentTimeMillis(), H = 3600000L;
        return Online.msg("week", "now", now, "phase", phase, "day", 0, "tries", 3, "spots", 3, "star", 4, "count", 3, "midnight", now + 9 * H, "end", phase.equals("fim") ? now - H : now + 3 * H, "next", now + 7 * H, "last", JSONObject.NULL, "people", people(n, null), "you", you);
    }
    private static JSONObject days(int left, int you, int n) throws Exception {
        JSONArray l = new JSONArray(), top = new JSONArray();
        for (int i = 0; i < 5; i++) top.put(Online.msg("", "name", NAMES[7 - i], "pic", PICS[i], "score", 98400 - i * 13000));
        for (int k = 0; k < 3; k++) l.put(Online.msg("", "song", "coco-do-lobisomem", "diff", k, "lanes", 4, "many", 12, "close", System.currentTimeMillis() + 3000000, "top", k == 2 ? new JSONArray() : top, "left", k == 1 ? left : 3));
        l.getJSONObject(1).put("place", 7).put("score", 12600);
        return week("dias", you, n).put("until", System.currentTimeMillis() + 11045000).put("list", l);
    }
    private static JSONObject turn(int round, int left) { return Online.msg("", "song", "coco-do-lobisomem", "diff", 1, "lanes", 4, "round", round, "close", System.currentTimeMillis() + 3000000, "left", left); }
    private static JSONArray limits(int n) { JSONArray l = new JSONArray(); for (int i = 0; i < n; i++) l.put(System.currentTimeMillis() + (i + 1) * 3600000L); return l; }
    private static void say(Check.Phone p, JSONObject m) { p.g.net.inbox.add(m); p.step(16); }
    private static JSONObject room(String phase) throws Exception {
        return Online.msg("room", "cup", true, "room", "SACI*1-0", "you", 0, "key", "abc", "phase", phase, "song", "coco-do-lobisomem", "mode", "duelo", "lanes", 4, "same", false, "pos", 0, "list", new JSONArray("[{\"id\":\"coco-do-lobisomem\"}]"),
            "players", new JSONArray("[{\"name\":\"Zé do Pífano\",\"pic\":\"vo\",\"diff\":1,\"ready\":false,\"online\":true,\"have\":[],\"total\":0},{\"name\":\"Maria Bonita\",\"pic\":\"cantora\",\"diff\":1,\"ready\":false,\"online\":true,\"have\":[],\"total\":0}]"));
    }
    private static JSONObject load() { return Online.msg("load", "song", "coco-do-lobisomem", "diff", 1, "lanes", 4, "mode", "duelo"); }

    static void screens() throws Exception {
        Check.server = "http://127.0.0.1:9";                 // ninguém atende: as mensagens entram à mão
        for (float vw : new float[] {640, 800}) { weekly(vw); friends(vw); }
        for (float vh : new float[] {978, 700}) upright(vh);
        Check.server = null;
        System.out.println("  ok   torneios: da semana e entre amigos, do menu ao pódio, com partida, prêmio, ranking e desistência");
    }
    /** Com a tela em pé (#110): tudo cabe na folha, e os botões continuam valendo. */
    private static void upright(float vh) throws Exception {
        String to = "em-pe-" + (int) vh + "-";
        Check.Phone p = UprightCheck.phone(440, vh, prefs());
        Game g = p.g;
        p.shot(to + "torneio-menu");
        PedalCheck.press(p, "Torneios"); p.step(16);
        must(g.screen == Game.Screen.CUP, "em pé, os torneios abrem pelo pé do menu: " + g.screen);
        say(p, days(2, -1, 5)); p.shot(to + "semana-dia");
        float bottom = 180 + CupScreen.UP_H / 2;
        Check.on(p, "Regras"); p.step(16); must(Check.has(p, "Fechar") && !Check.has(p, "Este mês"), "as regras"); p.shot(to + "semana-regras"); back(p);
        String[] eight = {"0 1 0 4200 -1,2 3 -1 900 -1,4 -1 4 d,6 7 -1", "0 -1 -1 5000 -1,4 -1 -1", "-1 -1 -1"};
        say(p, week("final", 0, 8).put("rounds", rounds(false, eight)).put("limits", limits(3)).put("champion", JSONObject.NULL).put("turn", turn(1, 2)));
        UprightCheck.tap(p, -140, bottom - CupScreen.UP_H + 47 + 38 + 35 + 38 + 32 + 14); p.shot(to + "semana-domingo");
        UprightCheck.tap(p, 100, bottom - 34);
        say(p, Online.msg("cup-top", "ever", false, "list", new JSONArray("[{\"name\":\"Maria Bonita\",\"points\":1240,\"stars\":12},{\"name\":\"Rosa\",\"points\":1,\"stars\":0}]"))); p.shot(to + "torneio-ranking"); back(p);
        UprightCheck.tap(p, 100, bottom - CupScreen.UP_H + 47 + 16); must(g.cups.friends, "aba dos amigos, em pé"); p.shot(to + "torneio-amigos");
        g.cups.create(); say(p, cup("aberto", 0, 0, 16, null)); p.shot(to + "torneio-roda");
        say(p, cup("jogando", System.currentTimeMillis() + 15000, 0, 16, null, "0 1 -1,2 3 -1,4 5 -1,6 7 -1,8 9 -1,10 11 -1,12 13 -1,14 15 -1")); p.shot(to + "torneio-chave");
        say(p, cup("fim", 0, 0, 8, new int[] {1, 5, 3, 5, 2, 5, 3, 5}, "0 1 0 4200 4200,2 3 2 900 100,4 5 4 1200 800,6 7 6 5000 300", "0 2 0 5000 4000,4 6 4 100 90", "0 4 0 8000 7000")); p.shot(to + "torneio-fim");
        back(p); g.auto = true;
        say(p, Online.msg("week-play", "id", "t1", "song", "coco-do-lobisomem", "diff", 2, "lanes", 5, "left", 2, "until", System.currentTimeMillis() + 200000));
        p.until(() -> g.screen == Game.Screen.PLAY, 16, "largar a tentativa em pé"); must(g.board.pins, "em pé, nos pinos");
        for (int i = 0; i < 9000 && g.screen == Game.Screen.PLAY; i++) p.step(33);
        say(p, Online.msg("week-done", "id", "t1", "ok", true, "score", 9000, "top", 9000, "best", true, "left", 2, "final", false, "place", 2)); for (int i = 0; i < 60; i++) p.step(16);
        p.shot(to + "semana-placar"); g.close();
    }
    private static Map<String, String> prefs() { return new HashMap<>(Map.of("nick", "Zé do Pífano", "pic", "vo")); }
    private static void back(Check.Phone p) { p.g.key(Game.Key.BACK); p.step(16); }

    private static void weekly(float vw) throws Exception {
        Map<String, String> prefs = prefs();
        String size = "-" + (int) vw;
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        Game g = p.g;
        p.step(16); p.shot("torneio-menu" + size);
        PedalCheck.press(p, "Torneios"); must(g.screen == Game.Screen.CUP && g.net.watch != null && g.net.watch.getString("key").matches("[0-9a-f]{32}") && prefs.get("semana").equals(g.net.watch.getString("key")), "o canto do menu abre os torneios, com a chave do aparelho");
        say(p, days(2, -1, 5)); p.shot("semana-dia" + size);
        Check.on(p, "Regras"); p.step(16); must(Check.has(p, "Fechar") && !Check.has(p, "Este mês"), "as regras"); p.shot("semana-regras" + size); back(p);
        must(g.screen == Game.Screen.CUP, "das regras de volta ao torneio");
        say(p, days(0, 2, 18)); p.shot("semana-com-vaga" + size);
        // uma tentativa inteira: sem pausa, com dificuldade e notas do torneio
        JSONObject go = Online.msg("week-play", "id", "t1", "song", "coco-do-lobisomem", "diff", 2, "lanes", 5, "left", 2, "until", System.currentTimeMillis() + 200000);
        prefs.put("part/coco-do-lobisomem", "baixo");       // quem costuma tocar baixo joga o torneio na guitarra, como todos, e depois volta ao baixo
        g.auto = true; say(p, go);
        p.until(() -> g.screen == Game.Screen.PLAY, 16, "largar a tentativa");
        must(g.song.playing().equals("guitarra"), "o torneio é na guitarra: " + g.song.playing());
        must(g.rules.diff == 2 && g.rules.lanes == 5, "dificuldade e notas do torneio: " + g.rules.diff + ", " + g.rules.lanes);
        back(p); must(g.screen == Game.Screen.PLAY && g.saying().contains("perder a tentativa"), "sem pausa, e avisa: " + g.saying());
        for (int i = 0; i < 9000 && g.screen == Game.Screen.PLAY; i++) p.step(33);      // conta quadros, não segundos: a máquina do teste pode estar ocupada
        must(g.screen == Game.Screen.END, "acabar a música: " + g.screen);
        must(g.song.playing().equals("baixo"), "depois do torneio, o instrumento da pessoa: " + g.song.playing()); prefs.remove("part/coco-do-lobisomem");
        must(g.cups.sent != null && g.cups.sent.getString("t").equals("week-end") && g.cups.sent.getString("id").equals("t1") && g.cups.sent.getLong("score") > 0, "o fim vai para o servidor: " + g.cups.sent);
        g.cups.lost(false); must(g.cups.sent != null, "sem conexão, o placar espera"); say(p, days(2, -1, 5));
        say(p, Online.msg("week-done", "id", "outra", "ok", true)); must(g.cups.sent != null, "resposta de outra tentativa");
        say(p, Online.msg("week-done", "id", "t1", "ok", true, "score", 9000, "top", 9000, "best", true, "left", 2, "final", false, "place", 2));
        must(g.cups.sent == null && g.person.prize.got.contains("torneio"), "medalha de quem jogou"); for (int i = 0; i < 60; i++) p.step(16);
        p.shot("semana-placar" + size);
        back(p); must(g.screen == Game.Screen.CUP, "do placar para o torneio");
        // sair no meio gasta a tentativa
        say(p, go.put("id", "t2")); p.until(() -> g.screen == Game.Screen.PLAY, 16, "segunda tentativa"); back(p); back(p);
        must(g.screen == Game.Screen.CUP && g.cups.sent.getString("id").equals("t2") && g.cups.sent.getBoolean("failed"), "saiu: " + g.screen);
        say(p, Online.msg("week-done", "id", "t2", "ok", false, "text", "O fogo apagou.")); must(g.cups.sent == null && g.screen == Game.Screen.CUP, "resposta com a tela já no torneio");
        say(p, go.put("id", "t3")); p.until(() -> g.screen == Game.Screen.LOADING || g.screen == Game.Screen.PLAY, 16, "terceira"); g.pause(); p.step(16);
        must(g.screen == Game.Screen.CUP && g.cups.sent.getString("id").equals("t3"), "sair do aplicativo também gasta: " + g.screen); say(p, Online.msg("week-done", "id", "t3", "ok", false, "text", ""));
        // domingo
        String[] eight = {"0 1 0 4200 -1,2 3 -1 900 -1,4 -1 4 d,6 7 -1", "0 -1 -1 5000 -1,4 -1 -1", "-1 -1 -1"};
        say(p, week("final", 0, 8).put("rounds", rounds(false, eight)).put("limits", limits(3)).put("champion", JSONObject.NULL).put("turn", turn(1, 2))); p.shot("semana-domingo" + size);
        p.tap(vw / 2 - 200, 6 + 47 + 35 + 43 + 14); p.shot("semana-quartas" + size);
        say(p, week("final", -1, 1).put("rounds", new JSONArray()).put("limits", new JSONArray()).put("champion", JSONObject.NULL)); p.shot("semana-sem-chave" + size);
        JSONObject end = week("fim", 0, 4).put("rounds", rounds(false, "0 1 0 4200 -1,2 3 2 -1 -1", "0 2 0 5000 4100")).put("limits", limits(2)).put("champion", 0).put("crown", true);
        end.put("last", Online.msg("", "end", end.getLong("end"), "top", new JSONArray().put(people(4, new int[] {1, 2, 3, 3}).get(0)).put(people(4, new int[] {1, 2, 3, 3}).get(1)).put(people(4, new int[] {1, 2, 3, 3}).get(2)).put(people(4, new int[] {1, 2, 3, 3}).get(3))));
        int frag = g.person.prize.frag;
        say(p, end); say(p, end);
        must(g.person.prize.got.contains("campeao") && prefs.get("prize").contains("campeao") && g.person.prize.frag == frag + 2, "a coroa vem uma vez: " + prefs.get("prize"));
        must(g.person.prize.wear(g.person.table, "coroa"), "a coroa solta");
        p.shot("semana-fim" + size);
        p.tap(vw / 2 + 100, 6 + 294 + 20);
        say(p, Online.msg("cup-top", "ever", false, "list", new JSONArray("[]")));
        say(p, Online.msg("cup-top", "ever", false, "list", new JSONArray("[{\"name\":\"Maria Bonita\",\"points\":1240,\"stars\":12},{\"name\":\"Zé do Pífano\",\"points\":13,\"stars\":1},{\"name\":\"Rosa\",\"points\":1,\"stars\":0}]")));
        p.shot("torneio-ranking" + size);
        back(p); back(p); must(g.screen == Game.Screen.MENU && g.net.watch == null, "voltar: do ranking para a semana, e dela para o menu");
        g.close();
    }

    private static void friends(float vw) throws Exception {
        Map<String, String> prefs = prefs();
        String size = "-" + (int) vw;
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        Game g = p.g;
        if (vw > 700) p.join(); p.step(16); PedalCheck.press(p, "Torneios"); p.tap(vw / 2 - 284 + 230, 6 + 47 + 16); must(g.cups.friends, "aba dos amigos"); p.shot("torneio-amigos" + size);
        g.cups.create(); say(p, cup("aberto", 0, 0, 1, null)); p.shot("torneio-codigo" + size);
        must(g.cups.inside() && g.net.cup.optString("key").equals("abc") && g.net.cup.optString("code").equals("SACI"), "dentro, com a chave de volta");
        say(p, cup("aberto", 0, 0, 16, null)); p.shot("torneio-roda" + size);
        say(p, cup("aberto", 0, 3, 5, null)); p.shot("torneio-roda-convidado" + size);
        long now = System.currentTimeMillis();
        say(p, cup("jogando", now + 15000, 0, 16, null, "0 1 -1,2 3 -1,4 5 -1,6 7 -1,8 9 -1,10 11 -1,12 13 -1,14 15 -1")); p.shot("torneio-chave" + size);
        say(p, room("carregando")); must(g.screen == Game.Screen.CUP, "sem sala de espera");
        say(p, load());
        p.until(() -> g.chart != null && g.screen == Game.Screen.LOADING, 16, "carregar");
        for (int i = 0; i < 200 && !g.waiting(); i++) { Thread.sleep(5); p.step(16); }
        say(p, room("tocando")); say(p, Online.msg("go", "at", System.currentTimeMillis() + 200));
        p.until(() -> g.screen == Game.Screen.PLAY, 16, "largar");
        say(p, cup("jogando", 0, 0, 5, null, "0 1 -1,2 3 2 900 100,4 -1 4 d,0 1 0"));
        must(g.screen == Game.Screen.PLAY, "a chave não tira ninguém da partida");
        say(p, Online.msg("result", "cup", true, "tie", true, "more", false, "total", JSONObject.NULL, "mode", "duelo", "winner", "Zé do Pífano", "you", 0, "won", true, "failed", false, "team", 0,
            "players", new JSONArray("[{\"name\":\"Zé do Pífano\",\"pic\":\"vo\",\"left\":false,\"score\":4200,\"pct\":90,\"failed\":false},{\"name\":\"Maria Bonita\",\"pic\":\"cantora\",\"left\":false,\"score\":4200,\"pct\":88,\"failed\":false}]")));
        must(g.screen == Game.Screen.END, "resultado da partida"); p.shot("torneio-resultado" + size);
        for (int i = 0; i < 90; i++) p.step(100);
        must(g.screen == Game.Screen.CUP, "a chave volta sozinha");
        say(p, cup("jogando", 0, 0, 8, new int[] {0, 5, 0, 5, 0, 5, 0, 5}, "0 1 0 4200 4200,2 3 2 900 100,4 5 4 1200 800,6 7 6 5000 300", "0 2 0 5000 4000,4 6 -1"));
        say(p, Online.msg("cup-live", "s", new JSONArray("[null,[[12400,720,4,37],[9800,430,2,8]]]"))); p.shot("torneio-semifinal" + size);
        say(p, cup("fim", 0, 0, 8, new int[] {1, 5, 3, 5, 2, 5, 3, 5}, "0 1 0 4200 4200,2 3 2 900 100,4 5 4 1200 800,6 7 6 5000 300", "0 2 0 5000 4000,4 6 4 100 90", "0 4 0 8000 7000")); p.shot("torneio-fim" + size);
        must(!g.person.prize.got.contains("campeao") && !g.person.prize.got.contains("torneio"), "entre amigos não vale prêmio");
        // o servidor reiniciou no meio da partida: a sala e o torneio não existem mais
        say(p, cup("jogando", 0, 0, 4, null, "0 1 -1,2 3 -1")); say(p, room("carregando")); say(p, load());
        say(p, Online.msg("err", "code", "sala", "text", "Não achei essa sala.")); must(g.screen == Game.Screen.CUP && g.cups.inside(), "sala sumiu: " + g.screen);
        say(p, Online.msg("err", "code", "torneio-sumiu", "text", "Não achei esse torneio.")); must(!g.cups.inside() && g.cups.cup == null && g.net.cup == null, "torneio sumiu");
        // sair da partida é desistir
        say(p, cup("jogando", 0, 0, 4, null, "0 1 -1,2 3 -1")); say(p, room("carregando")); say(p, load());
        back(p); must(g.screen == Game.Screen.CUP && g.net.cup == null && g.cups.cup == null, "desistiu: " + g.screen);
        back(p); must(g.screen == Game.Screen.MENU, "voltar ao menu"); g.close();
    }

    /** Dois aparelhos na Wi-Fi: um abre, o outro acha pelo anúncio, e a partida larga nos dois. */
    static void wifi() throws Exception {
        Check.server = "http://127.0.0.1:9";
        Check.Phone a = new Check.Phone(800, prefs(), null, true), b = new Check.Phone(800, new HashMap<>(Map.of("nick", "Maria Bonita", "pic", "cantora")), null, true);
        for (Check.Phone p : new Check.Phone[] {a, b}) { p.join(); p.step(16); p.g.toCups(); p.g.cups.friends = true; p.step(16); }
        a.g.lanOpen(true); a.until(() -> a.g.cups.inside(), 16, "abrir o torneio na Wi-Fi"); a.step(16); a.shot("torneio-wifi-aberto");
        b.g.lanFind(true); must(b.g.screen == Game.Screen.FIND, "procurar torneio");
        String code = a.g.cups.cup.getString("code");
        byte[] m = Lan.beacon(code, "Zé do Pífano", a.g.lanPort(), 1, LanCup.MAX, "torneio");
        try (java.net.DatagramSocket d = new java.net.DatagramSocket()) {
            for (long end = System.currentTimeMillis() + 10000; b.g.lanFound() == 0 && System.currentTimeMillis() < end; Thread.sleep(100)) d.send(new java.net.DatagramPacket(m, m.length, java.net.InetAddress.getByName("127.0.0.1"), Lan.PORT));
        }
        b.step(16); b.shot("torneio-wifi-achado"); b.tap(400, 15 + 73);
        b.until(() -> b.g.cups.inside(), 16, "entrar pelo anúncio"); must(b.g.screen == Game.Screen.CUP, "na tela do torneio: " + b.g.screen);
        a.until(() -> a.g.cups.cup.optJSONArray("people").length() == 2, 16, "ver quem entrou");
        a.g.auto = true; a.g.net.send(Online.msg("cup-go"));
        for (long end = System.currentTimeMillis() + 20000; (a.g.screen != Game.Screen.PLAY || b.g.screen != Game.Screen.PLAY) && System.currentTimeMillis() < end; Thread.sleep(10)) { a.step(16); b.step(16); }
        must(a.g.screen == Game.Screen.PLAY && b.g.screen == Game.Screen.PLAY, "a partida larga nos dois: " + a.g.screen + ", " + b.g.screen);
        for (int i = 0; i < 2 && b.g.screen == Game.Screen.PLAY; i++) back(b);
        must(b.g.screen == Game.Screen.CUP && !b.g.onLan(), "quem desiste sai da Wi-Fi: " + b.g.screen);
        for (long end = System.currentTimeMillis() + 5000; !a.g.cups.cup.optString("phase").equals("fim") && System.currentTimeMillis() < end; Thread.sleep(10)) a.step(16);
        must(Cup.place(a.g.cups.cup.getJSONArray("people").getJSONObject(0)) == 1, "quem ficou vence: " + a.g.cups.cup);
        a.g.cups.leave(); a.step(16); must(!a.g.onLan() && a.g.lanPort() == 0, "sair fecha a Wi-Fi");
        a.g.close(); b.g.close(); Check.server = null;
        System.out.println("  ok   torneio na Wi-Fi: um aparelho abre, o outro acha, a partida larga e quem desiste perde");
    }
}
