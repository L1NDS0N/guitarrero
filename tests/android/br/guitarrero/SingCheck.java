package br.guitarrero;

import java.io.File;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Cantar durante a música (#76): a voz julgada igual à da web, e a partida inteira com um microfone de mentira. */
final class SingCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }
    private static final Rules.Events QUIET = new Rules.Events() { public void hit() { } public void miss() { } public void star() { } public void say(String s) { } public void phrase(String k) { } public void cast(String s) { } };

    /** Cantar na sala da Wi-Fi (#76): o microfone abre só no Pronto e na partida, a voz vai para a página da voz quando é para todos, e quem ouve toca um tico atrás. */
    static void room() throws Exception {
        File was = Check.assets;
        Check.assets = new File(was.getParentFile(), "assets");
        Ear e = new Ear();
        Check.Phone a = phone(800, e, new HashMap<>(Map.of("canto/alto-falante", "180")));
        a.web = true; a.join(); Check.plank(a, 1); a.typed = "Ana"; Check.nick(a); Check.host(a);
        a.until(() -> a.g.roomCode() != null, 16, "abrir a sala"); a.step(16);
        Online o = new Online("ws://127.0.0.1:" + a.g.lanPort());
        try {
            o.enter(Online.msg("join", "v", 3, "name", "Bia", "pic", "saci", "room", a.g.roomCode()), "Bia");
            Check.next(o, "room", 5000); a.until(() -> a.g.roomText().contains("Bia"), 16, "a outra pessoa"); a.step(16);
            a.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); a.step(16);
            Check.on(a, "Guitarra"); a.step(16); Check.on(a, "Cantar"); a.until(() -> a.g.roomText().contains("\"part\":\"voz\""), 16, "escolher cantar"); a.step(16);
            must(Check.has(a, "Só quem canta") && !new JSONObject(a.g.roomText()).getBoolean("hear"), "sem pedir, a voz não sai do aparelho"); a.shot("cantar-sala-ajustes");
            Check.on(a, "Todo mundo"); a.until(() -> a.g.roomText().contains("\"hear\":true"), 16, "para todos"); a.step(16);
            Check.on(a, "Fechar"); a.step(16); a.shot("cantar-sala"); must(e.opened == 0, "a sala abriu o microfone sem o Pronto");
            // Negado: diz por quê e não fica pronto
            e.no = true; Check.on(a, "Pronto"); a.step(16); a.step(16); e.no = false; must(!a.g.iReady() && a.g.notice().contains("negado"), "microfone negado: " + a.g.notice());
            Check.on(a, "Pronto"); a.step(16); a.shot("cantar-sala-ligando"); must(e.to != null && !a.g.iReady(), "pronto sem ouvir o microfone");
            e.to.block(new float[441], 441, 44100); a.until(() -> a.g.iReady(), 16, "pronto"); must(e.to == null, "o microfone ficou aberto na sala");
            must(new JSONObject(a.g.roomText()).getJSONArray("players").getJSONObject(0).getInt("lag") == 180 + Talk.PIPE, "o atraso medido vai para a sala: " + a.g.roomText());
            o.send(Online.msg("ready", "on", true));
            JSONObject l = Check.next(o, "load", 8000); must(l.getBoolean("hear") && l.getString("part").equals("guitarra"), "combinado: " + l); o.send(Online.msg("loaded"));
            for (long end = System.currentTimeMillis() + 15000; System.currentTimeMillis() < end && a.g.screen != Game.Screen.PLAY; Thread.sleep(8)) { a.step(8); if (e.to != null) e.to.block(new float[441], 441, 44100); }
            must(a.g.screen == Game.Screen.PLAY && a.g.singing() && a.g.rules.lanes == 2 && a.g.board.mate.rival == null, "a partida é na voz: " + a.g.screen);
            a.until(() -> a.snd.on, 8, "a música tocar");
            Singer s = new Singer(a.g.chart.melody, 180); a.pcm = 0;
            go(a, e, s, 9000); a.shot("cantar-sala-partida");
            must(a.g.rules.hits > 12 && a.pcm > 200, "cantando: " + a.g.rules.hits + ", pedaços de voz " + a.pcm);
            o.send(Online.msg("cast", "power", "breu"));
            e.to.fail("Não achei um microfone livre neste aparelho."); e.to = null; a.step(16); a.step(16); must(a.g.screen == Game.Screen.PLAY, "sem microfone, a partida segue: " + a.g.screen);
            o.leave(); a.until(() -> a.g.screen != Game.Screen.PLAY, 12, "a outra pessoa saiu"); a.step(16); must(e.to == null, "o microfone ficou aberto no fim");
        } finally { o.close(); a.g.close(); }
        // Do outro lado: quem ouve toca Sync.LEAD atrás, e a página da voz sabe quanto a voz espera
        Ear x = new Ear();
        Check.Phone b = phone(800, x, new HashMap<>());
        b.web = true; b.join(); Check.plank(b, 1); b.typed = "Ana"; Check.nick(b); Check.host(b);
        b.until(() -> b.g.roomCode() != null, 16, "abrir a sala"); b.step(16);
        Online z = new Online("ws://127.0.0.1:" + b.g.lanPort());
        try {
            z.enter(Online.msg("join", "v", 3, "name", "Bia", "pic", "saci", "room", b.g.roomCode()), "Bia"); Check.next(z, "room", 5000);
            b.until(() -> b.g.roomText().contains("Bia"), 16, "a outra pessoa"); b.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); b.step(16);
            z.send(Online.msg("part", "part", "voz")); b.until(() -> b.g.roomText().contains("\"part\":\"voz\""), 16, "a outra pessoa canta"); b.step(16);
            Check.on(b, "Guitarra"); b.step(16); Check.on(b, "Todo mundo"); b.until(() -> b.g.roomText().contains("\"hear\":true"), 16, "para todos"); b.step(16); Check.on(b, "Fechar"); b.step(16); b.shot("cantar-sala-ouve");
            z.send(Online.msg("ready", "on", true, "lag", 150)); b.g.auto = true; Check.on(b, "Pronto");
            Check.next(z, "load", 8000); z.send(Online.msg("loaded")); b.until(() -> b.g.screen == Game.Screen.PLAY, 8, "começar"); long at = Check.next(z, "go", 9000).getLong("at");
            must(b.g.starts() == at + Sync.LEAD, "quem ouve começa " + (b.g.starts() - at) + " ms depois");
            must(x.opened == 0 && b.g.board.mate.rival == null, "quem ouve não abre o microfone, e a voz não vira esteira");
            JSONObject hold = null; for (JSONObject k : b.said) if (k.optString("k").equals("hold")) hold = k;
            must(hold != null && hold.getJSONArray("l").getJSONArray(0).getInt(1) == Sync.LEAD - 150, "a folga da voz: " + hold);
        } finally { z.close(); b.g.close(); Check.assets = was; }
        System.out.println("  ok   cantar na sala: " + a.pcm + " pedaços de voz, quem ouve " + Sync.LEAD + " ms atrás, e o microfone só no Pronto e na partida");
    }

    static void all(File script) throws Exception {
        String same = same(new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8")));
        String played = play();
        studio();
        System.out.println("  ok   cantar: " + same + "; " + played + "; o microfone só abre na música e fecha na pausa, no fim e ao sair; a voz se escuta depois, sem mexer nas notas");
    }

    private static int[][] rows(JSONArray l) { int[][] o = new int[l.length()][]; for (int i = 0; i < o.length; i++) o[i] = Library.ints(l.getJSONArray(i)); return o; }
    private static String same(JSONObject o) {
        int[][] melody = rows(o.getJSONArray("melody"));
        int[] beats = Library.ints(o.getJSONArray("beats"));
        boolean[] bar = new boolean[beats.length];
        for (int b : Library.ints(o.getJSONArray("bars"))) bar[b] = true;
        JSONArray runs = o.getJSONArray("runs");
        for (int r = 0; r < runs.length(); r++) {
            JSONObject u = runs.getJSONObject(r);
            ByteBuffer b = ByteBuffer.wrap(Base64.getDecoder().decode(u.getString("pcm"))).order(ByteOrder.LITTLE_ENDIAN);
            float[] f = new float[b.remaining() / 2];
            for (int i = 0; i < f.length; i++) f[i] = b.getShort() / 32768f;
            int rate = u.getInt("rate"), step = Math.round(rate / 100f), diff = u.getInt("diff"), at = 0;
            Rules p = new Rules(Sing.sheet(melody, beats, bar), diff, 2, false, null, QUIET);
            Sing s = new Sing(melody, diff, u.getInt("lag"), u.getInt("least"));
            JSONArray when = u.getJSONArray("when"), want = u.getJSONArray("want");
            for (int n = 0; n < when.length(); n++) {
                int k = Math.min(step, f.length - n * step);
                s.listen(java.util.Arrays.copyOfRange(f, n * step, n * step + k), k, rate, when.getDouble(n));
                if (n % 2 == 1) { s.step((n * step + k) * 1000.0 / rate, p, false); if (n == 901) p.star(); }
                if (n % 100 == 99) like(p, s, want.getJSONArray(at++), "série " + r + ", bloco " + n);
            }
            s.step(o.getDouble("end"), p, true);
            like(p, s, want.getJSONArray(at), "série " + r + ", fim");
            for (int i = 0; i < s.notes.length; i++) {
                must(Math.abs(s.notes[i].tuned - u.getJSONArray("tuned").getDouble(i)) < 1e-6, "série " + r + ", trecho " + i + ": " + s.notes[i].tuned);
                JSONArray lit = u.getJSONArray("lit").getJSONArray(i);
                must(lit.length() == s.notes[i].lit.size() * 2, "série " + r + ", pedaços do trecho " + i);
                for (int k = 0; k < lit.length(); k++) must(Math.abs(s.notes[i].lit.get(k / 2)[k % 2] - lit.getDouble(k)) < 1e-6, "série " + r + ", pedaço " + k + " do trecho " + i);
            }
        }
        must(Sing.range(new int[][] {{0, 1, 60}, {0, 1, 62}, {0, 1, 0}})[1] == 68 && Sing.range(new int[][] {{0, 1, 50}, {0, 1, 70}})[0] == 48, "altura da tela");
        return runs.length() + " vozes julgadas igual à web";
    }
    private static void like(Rules p, Sing s, JSONArray w, String what) {
        double[] got = {p.hits, p.misses, p.score, p.rock, p.sp, p.mult(), p.combo, p.spOn ? 1 : 0, s.trail.size()};
        for (int i = 0; i < got.length; i++) must(Math.abs(got[i] - w.getDouble(i)) < 1e-6, what + ", valor " + i + ": " + got[i] + ", na web " + w);
    }

    /** Alguém canta a melodia c: seno com harmônicos, na oitava de baixo. O aparelho a ouve late ms depois. wrong: o trecho em que desafina. */
    private static final class Singer {
        final int[][] c; final double late; double phase; int i; boolean hush;
        Singer(int[][] c, double late) { this.c = c; this.late = late; }
        float[] block(double pos) {
            float[] f = new float[441];
            for (int k = 0; k < 441; k++) {
                double t = pos - 10 + k / 44.1 - late;
                while (i < c.length && c[i][0] + c[i][1] < t) i++;
                if (hush || i >= c.length || t < c[i][0]) continue;
                boolean off = i % 9 == 5 && i < 40;      // e daí em diante, tudo na nota
                phase += 2 * Math.PI * Pitch.hzOf((c[i][2] > 0 ? c[i][2] : 57) - 12 + (off ? 4 : 0)) / 44100;
                f[k] = (float) (0.2 * (Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.3 * Math.sin(3 * phase)));
            }
            return f;
        }
    }
    private static final class Ear implements Mic {
        Into to; int opened; String out = "alto-falante"; boolean no, clean;
        public void open(Into t) { opened++; if (no) t.fail("O microfone foi negado. Libere nas permissões do aparelho e toque de novo."); else to = t; }
        public void open(Into t, boolean c) { clean = c; open(t); }
        public void close() { to = null; }
        public String out() { return out; }
    }
    private static void go(Check.Phone p, Ear e, Singer s, double till) {
        while (p.snd.pos < till && p.g.screen == Game.Screen.PLAY) { p.step(10); if (e.to != null) e.to.block(s.block(p.snd.pos), 441, 44100); }
    }
    private static final String SONG = "na-gruta-do-rei-da-montanha";

    private static Check.Phone phone(float vw, Ear e, Map<String, String> prefs) throws Exception {
        Check.ear = e;
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        Check.ear = null;
        p.cache().mkdirs();
        p.step(16);
        return p;
    }
    /** Da lista à ficha. */
    private static void card(Check.Phone p) {
        p.g.toSongs();
        for (Library.Song s : p.g.lib.songs) if (s.id.equals(SONG)) p.g.song = s;
        p.step(16);
        Check.part(p, "Cantar");
        must(p.g.screen == Game.Screen.SING, "o botão Cantar: " + p.g.screen);
    }
    private static void start(Check.Phone p) { p.tap(p.vw / 2 + 170, (360 - 306) / 2 + 246 + 20); }
    private static String play() throws Exception {
        File was = Check.assets;
        Check.assets = new File(was.getParentFile(), "assets");       // a música da casa, que tem a melodia do arranjo
        int hits = 0, of = 0;
        try {
            for (float vw : new float[] {640, 800}) {
                Ear e = new Ear();
                Map<String, String> prefs = new HashMap<>();
                final Check.Phone p = phone(vw, e, prefs);
                p.g.toSongs(); p.step(16); p.shot("cantar-lista-" + (int) vw);
                card(p);
                p.shot("cantar-ficha-" + (int) vw);
                must(e.opened == 0, "a ficha abriu o microfone");
                // Acertar o atraso leva à outra tela e volta para a ficha
                Check.on(p, "Acertar o atraso"); must(p.g.screen == Game.Screen.TUNER, "acertar o atraso"); p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.SING, "voltar à ficha: " + p.g.screen);
                // Negado: diz o que fazer, e volta
                e.no = true; start(p); e.no = false; p.until(() -> { p.step(100); return p.t % 1000 > 500; }, 16, "tempo");
                must(p.g.screen == Game.Screen.LOADING && e.to == null, "negado: " + p.g.screen); p.shot("cantar-negado-" + (int) vw);
                p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.SONGS, "sair do aviso: " + p.g.screen);
                // Medido, e começa só quando o microfone responde
                prefs.put("canto/alto-falante", "180"); card(p); p.shot("cantar-medido-" + (int) vw); start(p);
                must(e.to != null && e.clean, "sem fone, sem tirar o eco");
                for (int i = 0; i < 40; i++) p.step(16);
                must(p.g.screen == Game.Screen.LOADING, "começou sem ouvir nada"); p.shot("cantar-ligando-" + (int) vw);
                p.until(() -> { if (e.to != null) e.to.block(new float[441], 441, 44100); p.step(1); return p.g.screen == Game.Screen.PLAY; }, 16, "começar");
                p.until(() -> p.snd.on, 16, "a música tocar");
                p.snd.fx.clear();                            // os do menu, até a música começar (#189)
                Singer s = new Singer(p.g.chart.melody, 180);
                go(p, e, s, 9000); p.shot("cantar-" + (int) vw);
                must(p.g.rules.hits > 15 && p.g.rules.lanes == 2 && p.snd.fx.isEmpty() && p.buzz.isEmpty(), "cantando: " + p.g.rules.hits + " " + p.snd.fx + " " + p.buzz.size());
                must(p.g.rules.misses >= 2 && p.g.rules.misses <= 6, "desafinou de nove em nove: " + p.g.rules.misses);
                // Pausa fecha; voltar abre de novo e segue a contar
                int before = p.g.rules.hits;
                p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.PAUSE && e.to == null, "a pausa não fechou o microfone"); p.shot("cantar-pausa-" + (int) vw);
                p.g.key(Game.Key.START); p.step(16); must(e.to != null, "voltar não abriu o microfone");
                p.until(() -> { if (e.to != null) e.to.block(new float[441], 441, 44100); p.step(1); return p.g.screen == Game.Screen.PLAY; }, 16, "voltar");
                go(p, e, s, 26000); must(p.g.rules.hits > before + 30 && p.g.rules.sp > 0, "depois da pausa: " + p.g.rules.hits + ", garrafa " + p.g.rules.sp);
                if (p.g.rules.sp < Rules.SP_MIN) p.g.rules.sp = Rules.SP_MIN;
                p.tap(p.vw / 2, 150); must(p.g.rules.spOn, "o toque na tela solta a cachaça"); go(p, e, s, 29000); p.shot("cantar-fogo-" + (int) vw);
                go(p, e, s, 200000);
                for (int i = 0; i < 200 && p.g.screen != Game.Screen.END; i++) p.step(16);
                must(p.g.screen == Game.Screen.END && e.to == null, "fim: " + p.g.screen);
                for (int i = 0; i < 60; i++) p.step(16);
                p.shot("cantar-fim-" + (int) vw);
                Rules r = p.g.rules;
                hits = r.hits; of = r.notes.length;
                must(!r.failed() && r.hits + r.misses == of && r.hits >= of * 0.8, "fim: " + r.hits + " de " + of);
                must(prefs.containsKey("best2/" + SONG + "/1/voz") && !prefs.containsKey("best2/" + SONG + "/1/4"), "recorde: " + prefs.keySet());
                must(!prefs.containsKey("life"), "cantar entrou nos números de quem toca");
                card(p); p.step(16); must(p.g.sung(p.g.song) == r.score, "recorde na ficha"); p.shot("cantar-recorde-" + (int) vw);
                // Calado, a fogueira apaga; fora da tela, o microfone fecha
                start(p); p.until(() -> { if (e.to != null) e.to.block(new float[441], 441, 44100); p.step(1); return p.g.screen == Game.Screen.PLAY && p.snd.on; }, 16, "começar de novo");
                Singer mute = new Singer(p.g.chart.melody, 180); mute.hush = true;
                go(p, e, mute, 5000); p.g.pause(); must(e.to == null && p.g.screen == Game.Screen.PAUSE, "em segundo plano o microfone ficou aberto");
                p.g.key(Game.Key.START); p.step(16); p.until(() -> { if (e.to != null) e.to.block(new float[441], 441, 44100); p.step(1); return p.g.screen == Game.Screen.PLAY; }, 16, "voltar calado");
                go(p, e, mute, 60000); for (int i = 0; i < 100; i++) p.step(16); must(p.g.screen == Game.Screen.END && p.g.rules.failed() && p.g.rules.hits == 0, "calado: " + p.g.screen + " " + p.g.rules.hits);
                // Cantoria: a letra e as faixas, sem microfone, placar nem recorde; cantando de novo, continua assim
                int opened = e.opened; Map<String, String> kept = new HashMap<>(prefs); p.g.lyricsOn = false;
                card(p); Check.on(p, "Só karaokê"); p.until(() -> p.g.screen == Game.Screen.PLAY && p.snd.on, 16, "começar a Cantoria");
                go(p, e, mute, 9000); p.shot("cantoria-" + (int) vw);
                must(p.g.rules.hits + p.g.rules.misses == 0 && !p.g.rules.failed() && p.g.rules.rock == 500 && p.g.rules.score == 0 && !p.g.board.lyrics.isEmpty(), "Cantoria: " + p.g.rules.hits + " " + p.g.rules.misses + " " + p.g.rules.rock + ", letra " + p.g.board.lyrics.size());
                p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.PAUSE, "pausar a Cantoria"); p.shot("cantoria-pausa-" + (int) vw); p.g.key(Game.Key.START); p.until(() -> p.g.screen == Game.Screen.PLAY && p.snd.on, 16, "voltar à Cantoria");
                go(p, e, mute, 200000); for (int i = 0; i < 200 && p.g.screen != Game.Screen.END; i++) p.step(16); for (int i = 0; i < 60; i++) p.step(16);
                must(p.g.screen == Game.Screen.END, "fim da Cantoria: " + p.g.screen); p.shot("cantoria-fim-" + (int) vw);
                Check.on(p, "Cantar de novo"); p.until(() -> p.g.screen == Game.Screen.PLAY && p.snd.on, 16, "Cantoria de novo"); must(p.g.rules.free, "de novo, com placar");
                kept.put("song", prefs.get("song")); if (prefs.get("song") == null) kept.remove("song");
                must(e.opened == opened && kept.equals(prefs), "a Cantoria abriu o microfone ou guardou algo: " + prefs.keySet()); p.g.lyricsOn = true;
                // Tocar depois é tocar: esteira, som de erro e microfone fechado
                p.g.open(SONG, 1, 4, 0); p.until(() -> p.g.screen == Game.Screen.PLAY && p.snd.on, 16, "tocar"); for (int i = 0; i < 300; i++) p.step(16);
                must(e.opened == opened && !p.g.singing() && !p.g.rules.free && p.g.rules.lanes == 4 && p.snd.fx.contains("miss"), "tocar depois de cantar");
            }
            // Com o celular em pé: a ficha cabe, e as faixas ficam embaixo da letra
            for (float vh : new float[] {978, 700}) {
                Ear e = new Ear(); Check.ear = e; final Check.Phone p;
                try { p = UprightCheck.phone(440, vh, new HashMap<>(java.util.Map.of("canto/alto-falante", "180"))); } finally { Check.ear = null; }
                p.g.toSongs(); for (Library.Song s : p.g.lib.songs) if (s.id.equals(SONG)) p.g.song = s; p.step(16); p.shot("cantar-em-pe-lista-" + (int) vh);
                p.g.canto.open(); p.step(16); p.shot("cantar-em-pe-ficha-" + (int) vh);
                UprightCheck.tap(p, 170, (360 - 306) / 2 + 246 + 20);
                p.until(() -> { if (e.to != null) e.to.block(new float[441], 441, 44100); p.step(1); return p.g.screen == Game.Screen.PLAY && p.snd.on; }, 16, "começar em pé");
                go(p, e, new Singer(p.g.chart.melody, 180), 9000); p.shot("cantar-em-pe-" + (int) vh);
                must(p.g.rules.hits > 15 && p.g.rules.lanes == 2, "cantando em pé: " + p.g.rules.hits);
                p.g.toSongs(); p.g.canto.open(); p.step(16); Check.on(p, "Só karaokê"); p.until(() -> p.g.screen == Game.Screen.PLAY && p.snd.on, 16, "Cantoria em pé"); go(p, e, new Singer(p.g.chart.melody, 180), 9000); p.shot("cantoria-em-pe-" + (int) vh);
            }
            // A segunda voz (#205): só com a faixa da voz, só com a pessoa afinada, e a ficha a desliga
            for (boolean two : new boolean[] {true, false}) {
                Ear e = new Ear();
                final Check.Phone p = phone(two ? 640 : 800, e, new HashMap<>(java.util.Map.of("canto/alto-falante", "180")));
                p.g.toSongs(); for (Library.Song v : p.g.lib.songs) if (v.id.equals(SONG)) p.g.song = v;
                p.g.canto.open(); p.step(16); must(!Check.has(p, "Segunda voz quando afinar: ligada"), "segunda voz sem a faixa");
                p.g.song.voice = new Lift(null, 0, 1, true); p.step(16); must(Check.has(p, "Segunda voz quando afinar: ligada") && p.g.canto.voice(p.g.song) != null, "a ficha da segunda voz");
                if (!two) { Check.on(p, "Segunda voz quando afinar: ligada"); p.step(16); must(Check.has(p, "Segunda voz quando afinar: desligada") && p.g.canto.voice(p.g.song) == null, "desligar a segunda voz"); }
                p.shot("cantar-segunda-voz-" + two);
                if (!two) continue;
                start(p); p.until(() -> { if (e.to != null) e.to.block(new float[441], 441, 44100); p.step(1); return p.g.screen == Game.Screen.PLAY && p.snd.on; }, 16, "começar com a segunda voz");
                go(p, e, new Singer(p.g.chart.melody, 180), 9000);
                int sung = 0; for (int v : p.snd.choir) { must(v == 0 || Math.abs(v) >= 3 && Math.abs(v) <= 5, "segunda voz a " + v); if (v != 0) sung++; }
                must(sung > 3, "a segunda voz não entrou: " + p.snd.choir);
                int at = p.snd.choir.size(); while (p.snd.pos < 11000) { p.step(10); if (e.to != null) e.to.block(new float[441], 441, 44100); }
                must(p.snd.choir.get(p.snd.choir.size() - 1) == 0, "calou-se, e a segunda voz ficou: " + p.snd.choir.subList(at, p.snd.choir.size()));
            }
            // Sem microfone, sem botão
            Check.Phone q = phone(800, null, new HashMap<>()); must(q.g.canto == null, "sem microfone"); q.g.toSongs(); q.step(16); Check.cards(q); must(!Check.has(q, "Cantar"), "botão sem microfone");
        } finally { Check.assets = was; }
        return hits + " de " + of + " sílabas numa música cantada uma oitava abaixo, com 180 ms de atraso";
    }

    /** Música de antes de haver melodia: escuta a voz e a guarda junto de todas as notas, sem mexer nelas. */
    private static void studio() throws Exception {
        File dir = new File(Check.out, "estudio-canto"), raw = new File(Check.out, "canto.raw");
        wipe(dir); dir.mkdirs();
        Files.copy(new File(Check.assets, "../teste/coco-do-lobisomem.raw").toPath(), raw.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        final JSONArray melody = new JSONArray("[[4000,400,57],[4500,400,59],[5000,400,60],[5500,400,62],[6000,400,64],[6500,400,62],[7000,400,60],[7500,900,0]]");
        final boolean[] mute = {false};
        final int[] made = {0};
        Studio.Decoder d = new Studio.Decoder() {
            public Transcriber.Mono decode(File f, Library.Progress p) { throw new IllegalStateException(); }
            public Studio.Band band(File f, List<String> want, JSONObject was, Studio.Kept kept, List<String> by, Studio.Says p) {
                Studio.Band all = new Studio.Band();
                made[0]++;
                for (String k : want) {
                    JSONObject c = new JSONObject("{\"v\":1,\"beats\":[2000,2500,3000,3500],\"bars\":[0],\"solos\":[],\"chords\":[[2000,\"C\"]],\"notes\":[[[2000,0,0,1,1,1,1]],[[2000,0,0,1,1,1,1]],[[2000,0,0,1,1,1,1]],[[2000,0,0,1,1,1,1]]],\"length_ms\":30000}");
                    if (k.equals("voz") && !mute[0]) c.put("melody", melody);
                    if (!(k.equals("voz") && mute[0])) all.charts.put(k, c);
                }
                return all;
            }
        };
        Studio s = new Studio(dir);
        Studio.Item x = s.add(raw, "Coco", "Turma", "Minhas músicas", "coco.raw|1", d, (v, w) -> true, false, java.util.Arrays.asList("guitarra", "baixo"));
        must(x.melody == 0, "sem voz na conversão");
        String notes = s.now(x).getJSONArray("notes").toString();
        mute[0] = true;
        try { s.melody(x, d, (v, w) -> true); must(false, "sem voz"); } catch (Transcriber.Refused e) { must(e.getMessage().contains("voz"), e.getMessage()); }
        // A ficha oferece escutar; sem voz, diz; com voz, a música passa a se cantar
        for (float vw : new float[] {640, 800}) {
            Check.studioDir = dir;
            Ear e = new Ear();
            final Check.Phone p = phone(vw, e, new HashMap<>());
            Check.studioDir = null;
            Files.write(new File(p.cache(), "letra-" + x.id + ".lrc").toPath(), "[00:01.00] Coco".getBytes("UTF-8"));
            p.g.toSongs(); for (Library.Song q : p.g.lib.songs) if (q.id.equals(x.id)) p.g.song = q;
            p.step(16); Check.part(p, "Cantar"); must(p.g.screen == Game.Screen.SING && p.g.song.melody == 0, "a ficha sem melodia: " + p.g.screen); p.step(16); p.shot("cantar-escutar-" + (int) vw);
            start(p); must((p.g.queue.left() > 0), "escutar a voz"); p.until(() -> !(p.g.queue.left() > 0), 16, "escutar"); p.step(16);
            must(p.g.song.melody == 0 && p.g.queue.tune(x.id).end.contains("voz") && e.opened == 0, "sem voz: " + p.g.queue.tune(x.id).end); p.shot("cantar-sem-voz-" + (int) vw);
            if (vw == 640) continue;
            p.tune = melody; start(p); p.until(() -> { p.step(1); return !(p.g.queue.left() > 0) && p.g.song.melody == 8; }, 16, "a melodia"); p.step(16); p.shot("cantar-escutada-" + (int) vw);
        }
        s = new Studio(dir); x = s.items.get(0);
        must(x.melody == 8 && s.now(x).getJSONArray("notes").toString().equals(notes), "a melodia escutada pela ficha");
        mute[0] = false;
        s.melody(x, d, (v, w) -> true);
        must(x.melody == 8 && x.rev == 0 && s.now(x).getJSONArray("notes").toString().equals(notes) && s.now(x).getJSONArray("melody").similar(melody), "melodia guardada: " + x.melody + " " + x.rev);
        s = new Studio(dir); x = s.items.get(0); must(x.melody == 8, "ao reabrir: " + x.melody);
        s.use(x, "baixo"); must(s.now(x).has("melody"), "o baixo ficou sem a melodia"); s.use(x, "guitarra");
        mute[0] = true; x.gen = 2; s.update(x, d, (v, w) -> true, false); must(x.melody == 8 && s.now(x).has("melody") && x.rev == 1, "refazer perdeu a melodia"); s.undo(x); must(x.melody == 8 && s.now(x).has("melody"), "voltar perdeu a melodia");
        wipe(dir);
    }
    private static void wipe(File f) { File[] l = f.listFiles(); if (l != null) for (File x : l) wipe(x); f.delete(); }
}
