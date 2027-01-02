package br.guitarrero;

import java.io.File;
import java.nio.ByteBuffer;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Câmera dos gestos (#242): Eye, Air e Hands iguais à web, e a partida com o leitor nativo de verdade, vendo mãos sintéticas por uma câmera de mentira. */
final class EyeCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static boolean same(double a, double b) { return Math.abs(a - b) < 1e-6; }

    static void run(File script) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        must(new JSONArray(Eye.FPS).similar(o.getJSONArray("fps")) && new JSONArray(Eye.SIZES).similar(o.getJSONArray("sizes")) && new JSONArray(Eye.NAMES).similar(o.getJSONArray("names")) && new JSONArray(Eye.TITLES).similar(o.getJSONArray("titles")) && new JSONArray(Eye.HELP).similar(o.getJSONArray("help")), "perfis ou textos diferentes");
        for (int i = 0; i < 4; i++) must(Math.abs(Eye.ROOMS[i] - o.getJSONArray("rooms").getDouble(i)) < 1e-6, "tamanhos");
        for (Object x : o.getJSONArray("kept")) { JSONArray a = (JSONArray) x; must(new JSONArray(Eye.parse(a.getString(0))).similar(a.getJSONArray(1)), "guardado: " + a); }
        for (Object x : o.getJSONArray("spots")) {
            JSONArray a = (JSONArray) x;
            float[] s = Eye.spot(a.getBoolean(0), a.getInt(1));
            must(s == null ? a.isNull(2) : new JSONArray(s).similar(a.getJSONArray(2)), "lugar: " + a);
        }
        for (Object x : o.getJSONArray("gates")) {
            JSONArray a = (JSONArray) x;
            Eye.Gate g = new Eye.Gate(a.getInt(0));
            for (Object y : a.getJSONArray(1)) must(g.take(((JSONArray) y).getDouble(0)) == ((JSONArray) y).getBoolean(1), "ritmo a " + a.getInt(0));
        }
        for (Object x : o.getJSONArray("rests")) { JSONArray a = (JSONArray) x; must(same(Eye.rest(a.getInt(0), a.getDouble(1), a.getDouble(2)), a.getDouble(3)), "descanso"); }
        for (Object x : o.getJSONArray("hunts")) { JSONArray a = (JSONArray) x; must(Eye.search(a.getDouble(0), a.getDouble(1), a.getDouble(2)) == a.getBoolean(3), "busca: " + a); }
        Air air = new Air(60, 0);
        for (Object x : o.getJSONArray("airs")) {
            JSONArray a = (JSONArray) x;
            air.want = a.getDouble(1);
            if (!a.isNull(2)) air.put(a.getJSONArray(2).getDouble(0), a.getJSONArray(2).getInt(1));
            int[] got = air.read(a.getDouble(0));
            must(got[0] == a.getInt(3) && got[1] == a.getInt(4) && same(air.lag, a.getDouble(5)), "espera em " + a + ": " + air.lag);
        }
        for (Object x : o.getJSONArray("lags")) {
            JSONArray a = (JSONArray) x, l = a.getJSONArray(0);
            double[] ages = new double[l.length()];
            for (int i = 0; i < ages.length; i++) ages[i] = l.getDouble(i);
            must(same(Air.lagOf(ages, a.getDouble(1)), a.getDouble(2)), "espera de " + ages.length + " idades");
        }
        for (Object x : o.getJSONArray("fixes")) {
            JSONArray a = (JSONArray) x, l = a.getJSONArray(0);
            double[] offs = new double[l.length()];
            for (int i = 0; i < offs.length; i++) offs[i] = l.getDouble(i);
            double got = Air.fixOf(offs);
            must(a.isNull(1) ? Double.isNaN(got) : same(got, a.getDouble(1)), "compasso: " + a + ", " + got);
        }
        int n = 0;
        for (Object x : o.getJSONArray("hands")) {
            Hands h = new Hands(((JSONArray) x).getInt(0));
            for (Object y : ((JSONArray) x).getJSONArray(1)) {
                JSONArray s = (JSONArray) y, q = s.optJSONArray(2), want = s.getJSONArray(3);
                double[][] p = q == null ? null : new double[21][2];
                if (p != null) for (int i = 0; i < 21; i++) for (int j = 0; j < 2; j++) p[i][j] = q.getJSONArray(i).getDouble(j);
                final List<double[]> got = new ArrayList<>(); final boolean[] star = {false};
                h.see(s.getDouble(0), s.getInt(1), p, 1.5, new Hands.Out() { public void event(double t, int held) { got.add(new double[] {t, held}); } public void star() { star[0] = true; } });
                must(got.size() == want.length() && star[0] == s.getBoolean(4), "mão, passo " + n);
                for (int i = 0; i < got.size(); i++) must(same(got.get(i)[0], want.getJSONArray(i).getDouble(0)) && got.get(i)[1] == want.getJSONArray(i).getInt(1), "mudança " + i + " do passo " + n);
                n++;
            }
        }
        // Só do Android: o que pedir à câmera dele
        int[][] sizes = {{4000, 3000}, {1920, 1080}, {1280, 720}, {720, 480}, {640, 480}, {640, 360}, {352, 288}, {320, 240}, {176, 144}};
        must(Eye.near(sizes, 640, 480) == 4 && Eye.near(sizes, 320, 240) == 7 && Eye.near(sizes, 480, 360) != 0, "tamanho da câmera");
        must(Eye.near(new int[][] {{1920, 1080}, {640, 360}}, 640, 480) == 1, "sem 4:3, a mais perto");
        int[][] paces = {{15, 15}, {5, 30}, {15, 30}, {30, 30}, {24, 24}, {60, 60}};
        must(Eye.steady(paces, 15) == 0 && Eye.steady(paces, 20) == 4 && Eye.steady(paces, 30) == 3 && Eye.steady(paces, 45) == 5 && Eye.steady(new int[][] {{7, 15}, {15, 30}, {30, 30}}, 60) == 2, "ritmo da câmera");
        System.out.println("  ok   câmera dos gestos: perfis, ritmo, espera e " + n + " leituras iguais às da web");
    }

    /** Uma câmera que repete a cena de agora, no ritmo que se pedir, e conta as imagens que ainda não voltaram. */
    static final class Fake implements Eyes.Lens {
        static final int NONE = 0, OPEN = 1, FIRST = 2, SECOND = 3, BOTH = 4, ARM = 6, LAID = 7, LIFTED = 8, LETTER = 9, RAISED = 15;
        final List<Olho.Shot> scenes = new ArrayList<>();
        final List<String> opened = new ArrayList<>();
        final java.util.concurrent.atomic.AtomicInteger out = new java.util.concurrent.atomic.AtomicInteger();
        volatile int scene = OPEN, pace = 30, on, late;
        volatile String refuse;
        private volatile Thread run;
        Fake(File f) throws Exception { ByteBuffer in = ByteBuffer.wrap(Files.readAllBytes(f.toPath())).order(java.nio.ByteOrder.LITTLE_ENDIAN); while (in.remaining() > 0) { in.getInt(); scenes.add(OlhoCheck.shot(in)); } }
        public void open(Eyes to, int fps, int w, int h) {
            for (int i = 0; run != null && i < 250; i++) try { Thread.sleep(10); } catch (InterruptedException e) { return; }      // como DeviceEye, que tenta de novo enquanto a de antes não solta
            must(run == null, "duas câmeras abertas");
            opened.add(fps + " " + w + "x" + h); on++;
            if (refuse != null) { to.fail(refuse); return; }
            Thread me = run = new Thread(() -> {
                double next = System.nanoTime() / 1e6;
                while (run == Thread.currentThread()) {
                    Olho.Shot from = scenes.get(scene), s = new Olho.Shot() { @Override void close() { out.decrementAndGet(); } };
                    s.y = from.y; s.u = from.u; s.v = from.v; s.w = from.w; s.h = from.h; s.stride = from.stride; s.us = from.us; s.gap = from.gap; s.turn = from.turn;
                    s.t = System.nanoTime() / 1e6 - 40 - late;         // a câmera entrega depois
                    out.incrementAndGet(); to.shot(s);
                    next += 1000.0 / pace;
                    try { Thread.sleep((long) Math.max(1, next - System.nanoTime() / 1e6)); } catch (InterruptedException e) { return; }
                }
            });
            me.start();
        }
        public void close() { on--; Thread r = run; run = null; if (r != null) { r.interrupt(); try { r.join(); } catch (InterruptedException e) { throw new IllegalStateException(e); } } must(out.get() == 0, "imagens que não voltaram: " + out); }
    }

    private static long was;
    /** O jogo no relógio de verdade: a câmera e as leituras correm nele. */
    private static void live(Check.Phone p, int ms) throws Exception {
        long end = System.nanoTime() + ms * 1000000L;
        was = System.nanoTime();
        while (System.nanoTime() < end) { Thread.sleep(12); long now = System.nanoTime(); int d = (int) ((now - was) / 1000000); was += d * 1000000L; p.step(d); }
    }
    private static void until(Check.Phone p, java.util.function.BooleanSupplier ok, String what) throws Exception { for (int i = 0; i < 400 && !ok.getAsBoolean(); i++) live(p, 30); must(ok.getAsBoolean(), what + ", ficou em " + p.g.screen + " " + p.logs); }

    /** Já se sabe o jeito pousado, e é o da mão com as pontas em cima do antebraço da outra. */
    private static boolean rested(Eyes e) {
        synchronized (e) {
            Arm a = e.arm();
            if (a.known == null) return false;
            for (int i = 0; i < 2; i++) if (a.side[i].plays && a.side[1 - i].points != null) return Arm.over(a.side[i].points, a.side[1 - i].points, e.wide) < Arm.over(a.side[1 - i].points, a.side[i].points, e.wide) && Arm.away(Arm.mid(a.known.pose), Arm.mid(a.side[i].points), e.wide) < 0.1;
            return false;
        }
    }
    /** O que fecha mal: um leitor que demora mais do que se espera por ele, e um que fica sem memória. */
    static void rough(File scenes) throws Exception {
        final Olho.Shot one = new Fake(scenes).scenes.get(Fake.OPEN);
        for (final boolean slow : new boolean[] {true, false}) {
            final java.util.concurrent.atomic.AtomicInteger busy = new java.util.concurrent.atomic.AtomicInteger(), shut = new java.util.concurrent.atomic.AtomicInteger(), bad = new java.util.concurrent.atomic.AtomicInteger(), wild = new java.util.concurrent.atomic.AtomicInteger();
            final Thread.UncaughtExceptionHandler was = Thread.getDefaultUncaughtExceptionHandler();
            Thread.setDefaultUncaughtExceptionHandler((t, e) -> wild.incrementAndGet());
            Eyes e = new Eyes(new Eyes.Lens() {
                public void open(Eyes to, int fps, int w, int h) {
                    Olho.Shot s = new Olho.Shot() {
                        @Override double wide() {
                            if (!Thread.currentThread().getName().startsWith("mao-")) return super.wide();
                            if (!slow) throw new OutOfMemoryError("de mentira");
                            busy.incrementAndGet();
                            long end = System.nanoTime() + 5000000000L; while (System.nanoTime() < end) Thread.yield();      // conta nativa não se interrompe
                            busy.decrementAndGet(); return super.wide();
                        }
                    };
                    s.y = one.y; s.u = one.u; s.v = one.v; s.w = one.w; s.h = one.h; s.stride = one.stride; s.us = one.us; s.gap = one.gap; s.turn = one.turn; s.t = System.nanoTime() / 1e6;
                    to.shot(s);
                }
                public void close() { if (busy.get() > 0) bad.incrementAndGet(); shut.incrementAndGet(); }
            }, () -> { }, () -> { });
            e.open(Files.readAllBytes(new File("web/assets/mao/mao.net").toPath()), new int[] {0, 0, 0});
            for (int i = 0; i < 500 && (slow ? busy.get() < 2 : e.why == null); i++) Thread.sleep(10);
            must(slow ? busy.get() == 2 : "motor".equals(e.why), "leitor " + (slow ? "lento" : "sem memória") + ": " + busy + " " + e.why);
            e.close();
            for (int i = 0; i < 800 && shut.get() == 0; i++) Thread.sleep(10);
            Thread.setDefaultUncaughtExceptionHandler(was);
            must(shut.get() == 1 && bad.get() == 0 && wild.get() == 0, "a câmera fechou " + shut + "x, " + bad + " com a imagem em uso; " + wild + " quedas");
        }
    }

    /** A tela "Tocar com gestos" dentro do jogo (#278): ligar, experimentar, acertar o tempo e os dedos, a escolinha, e daí à partida, sempre com a mesma câmera e sem a página. */
    static void tune(File scenes) throws Exception {
        rough(scenes);
        for (float vw : new float[] {640, 800}) {
            final Fake cam = new Fake(scenes);
            Map<String, String> prefs = new HashMap<>();
            prefs.put("lanes", "5"); prefs.put("diff", "0"); prefs.put("offset", "30");
            Check.Phone.camera = true; Check.Phone.lens = cam;
            final Check.Phone p = new Check.Phone(vw, prefs, null, true);
            final Hand h = p.g.hand;
            String tail = "-" + (int) vw;
            p.step(16); Check.song(p, "Coco do Lobisomem"); Check.part(p, "Com gestos"); p.step(16);
            must(p.g.screen == Game.Screen.HANDS && p.page0 == null && cam.on == 0, "a tela é do jogo, e a câmera espera o toque: " + p.g.screen);
            live(p, 700); p.shot("gestos-pinca-desligada" + tail);
            cam.refuse = "negada"; Check.on(p, "Ligar a câmera"); until(p, () -> h.why != null && cam.on == 0, "negada"); p.shot("gestos-negada" + tail);
            must(!h.on, "sem câmera não passa a tocar com gestos"); cam.refuse = null;
            Check.on(p, "Ligar a câmera"); until(p, () -> h.eyes() != null && h.eyes().live() && h.on, "ligou"); until(p, () -> h.eyes().rate() > 0, "leitura");
            must("1 0 pinca 0".equals(prefs.get("mao")), "ligada e guardada: " + prefs.get("mao"));
            cam.scene = Fake.FIRST; live(p, 700); p.shot("gestos-pinca" + tail);

            // Acertar o tempo: quem belisca 90 ms depois de cada batida, com o som que o jogo já desconta em 30
            cam.scene = Fake.OPEN; live(p, 300); p.snd.pos = 0;
            Check.on(p, "Acertar o tempo");
            until(p, () -> p.snd.on, "as batidas tocam");
            long zero = System.nanoTime() - (long) (p.snd.pos * 1e6);
            while (p.snd.on && System.nanoTime() - zero < 12e9) { Thread.sleep(8); p.snd.pos = (System.nanoTime() - zero) / 1e6; double at = p.snd.pos - 500 - 90; cam.scene = at > 0 && at % 600 < 200 ? Fake.FIRST : Fake.OPEN; p.step(0); }
            must(!p.snd.on, "as batidas acabam"); cam.scene = Fake.OPEN; live(p, 100); p.shot("gestos-tempo" + tail);
            int fix = Integer.parseInt(prefs.get("mao").split(" ")[1]);
            must(fix > 10 && fix < 130, "tempo acertado: " + fix);

            // Cinco toques no título: os registros
            for (int i = 0; i < 5; i++) { p.g.touch(0, vw / 2 - 210, 36, 0); p.g.touch(0, vw / 2 - 210, 36, 2); p.step(16); }
            p.step(16); p.shot("gestos-registros" + tail); Check.on(p, "Copiar");
            for (String x : new String[] {"Teste Um", "jeito pinca, 5 cores", "leitor da partida: o nativo", " mão 1: "}) must(p.copied.contains(x), "faltou " + x + " nos registros: " + p.copied);
            Check.on(p, "Voltar");

            // Libras: outra rede, a mesma câmera, e três acertos por letra
            Check.on(p, "Libras"); until(p, () -> h.eyes() != null && h.eyes().fine() && h.eyes().live(), "as contas de Libras"); must(cam.opened.size() == 2 && cam.on == 1, "a mesma câmera: " + cam.opened);
            for (int l = 0; l < 2; l++) for (int i = 0; i < 3; i++) {
                final int k = l;
                cam.scene = Fake.NONE; until(p, () -> h.eyes().hands().held == 0, "mão fora");
                cam.scene = Fake.LETTER + l; until(p, () -> h.eyes().hands().held == 1 << k, "a letra " + Libras.KEYS[l]);
                live(p, 250); if (l == 1 && i == 1) p.shot("gestos-libras" + tail); live(p, i == 2 ? 1500 : 450);      // aprendida, a escolinha passa para a outra daí a pouco
            }
            must(prefs.get("mao").endsWith(" libras 3"), "duas letras aprendidas: " + prefs.get("mao"));
            live(p, 200); p.shot("gestos-libras-aprendeu" + tail);
            p.tap(vw / 2 - 296 + 274 + 53.7f * 5 + 25, 92); live(p, 100); p.shot("gestos-libras-letra" + tail);

            // Daqui à partida em Libras, com a mesma câmera
            Check.on(p, "Pronto"); p.step(16);
            must(p.g.screen == Game.Screen.SONGS && cam.on == 1, "de volta às músicas, com a câmera pronta: " + p.g.screen); Check.on(p, "Tocar");
            until(p, () -> p.g.screen == Game.Screen.PLAY, "partida em Libras"); must(p.page0 == null && cam.opened.size() == 2 && p.g.rules.lanes == 6, "nativa, com a mesma câmera: " + cam.opened);
            cam.scene = Fake.NONE; while (p.snd.pos < p.g.rules.notes[0].ms - 900) p.step(16);
            cam.scene = Fake.LETTER + Integer.numberOfTrailingZeros(p.g.rules.notes[0].mask);
            until(p, () -> p.g.rules.hits + p.g.rules.misses > 0, "o primeiro sinal"); p.shot("gestos-libras-partida" + tail);
            must(p.g.rules.hits == 1 && p.g.rules.misses == 0, "o sinal feito vale: " + p.g.rules.hits + " e " + p.g.rules.misses);
            p.g.pause(); p.step(16); p.g.hand.close(); until(p, () -> cam.on == 0, "solta a câmera");

            // O braço: sem aula basta pousar; com ela, os dois jeitos
            prefs.put("mao", "0 0 braco 0");
            final Check.Phone b = new Check.Phone(vw, prefs, null, true);
            final Hand m = b.g.hand;
            b.step(16); Check.song(b, "Coco do Lobisomem"); Check.part(b, "Com gestos"); live(b, 800); b.shot("gestos-braco-desligada" + tail);
            cam.scene = Fake.ARM; Check.on(b, "Ligar a câmera"); until(b, () -> m.eyes() != null && m.eyes().live() && m.eyes().arm() != null && m.eyes().arm().bands(m.eyes().wide, new double[1]) != null, "as cores no braço"); live(b, 300); b.shot("gestos-braco-so" + tail);
            cam.scene = Fake.LAID; until(b, () -> m.eyes().arm().known != null, "pousou"); live(b, 200); b.shot("gestos-braco-pousou" + tail);
            Check.on(b, "Acertar os dedos"); live(b, 200);
            until(b, () -> b.prefs.containsKey("braco") || lifted(b, cam), "a aula acaba");
            live(b, 300); b.shot("gestos-braco-aula" + tail);
            must(new JSONObject(prefs.get("braco")).getJSONArray("off").length() == 4, "a aula fica guardada");
            b.g.key(Game.Key.BACK); b.step(16); must(b.g.screen == Game.Screen.SONGS && cam.on == 1, "Voltar");
            Check.part(b, "Com gestos"); live(b, 200); must(cam.opened.size() == 3, "voltar à tela não abre outra câmera: " + cam.opened); Check.on(b, "Desligar"); until(b, () -> cam.on == 0, "Desligar solta a câmera");
            must(prefs.get("mao").startsWith("0 ") && !m.on, "e deixa de tocar com gestos");
            b.g.key(Game.Key.BACK); b.step(16);
        }
        // Em pé
        for (float[] size : new float[][] {{440, 978}, {440, 780}}) {
            final Fake cam = new Fake(scenes);
            Check.Phone.lens = cam;
            Map<String, String> prefs = new HashMap<>();
            prefs.put("lanes", "4"); prefs.put("mao", "0 0 pinca 5");
            final Check.Phone u = UprightCheck.phone(size[0], size[1], prefs);
            String tail = "-" + (int) size[1];
            u.step(16); u.g.aimHand(); live(u, 700); u.shot("gestos-em-pe-desligada" + tail);
            cam.scene = Fake.SECOND; Check.on(u, "Ligar a câmera"); until(u, () -> u.g.hand.eyes() != null && u.g.hand.eyes().rate() > 0, "em pé"); live(u, 600); u.shot("gestos-em-pe-pinca" + tail);
            Check.on(u, "Braço"); cam.scene = Fake.LAID; live(u, 1500); u.shot("gestos-em-pe-braco" + tail);
            Check.on(u, "Libras"); cam.scene = Fake.LETTER + 4; live(u, 1200); u.shot("gestos-em-pe-libras" + tail);
            u.g.hand.close(); until(u, () -> cam.on == 0, "solta a câmera, em pé");
        }
        Check.Phone.camera = false; Check.Phone.lens = null;
        System.out.println("  ok   tocar com gestos no jogo: pinça, tempo, registros, duas letras de Libras e a partida delas, braço com e sem aula, deitado e em pé, sem a página");
    }
    private static boolean lifted(Check.Phone b, Fake cam) { HandScreen s = b.g.hands; cam.scene = s.lifting() ? Fake.RAISED : Fake.LAID; return false; }

    static void play(File scenes) throws Exception {
        must(Olho.here(), "o leitor nativo não abriu neste computador");
        Fake cam = new Fake(scenes);
        Map<String, String> prefs = new HashMap<>();
        prefs.put("lanes", "5"); prefs.put("mao", "1 0 pinca 0"); prefs.put("diff", "0");
        Check.Phone.camera = true; Check.Phone.lens = cam;
        final Check.Phone p = new Check.Phone(800, prefs, null, true);
        final Hand h = p.g.hand;
        must(h.near() && cam.on == 0, "o leitor nativo vale, e a câmera só abre quando se pede");

        // A tela dos perfis
        p.step(16); p.g.go(Game.Screen.OPTIONS); Check.option(p, "eye");
        must(p.g.screen == Game.Screen.EYE, "Opções abre a câmera dos gestos: " + p.g.screen);
        p.step(16); p.shot("olhar-800-desligada");
        Check.on(p, "Ligar a câmera");
        until(p, () -> h.eyes() != null && h.eyes().rate() > 0, "leitura na tela dos perfis");
        live(p, 1500); p.shot("olhar-800");
        double auto = h.eyes().rate();
        must(cam.opened.toString().equals("[0 640x480]"), "pedido à câmera: " + cam.opened);
        Check.on(p, "10"); until(p, () -> cam.opened.size() == 2 && h.eyes() != null && h.eyes().rate() > 0, "trocar o fps abre de novo");
        until(p, () -> h.eyes().rate() > 7, "a 10 por segundo");      // a conta parte do primeiro intervalo, e um engasgo da máquina ali demora a sair dela
        live(p, 1500);
        must(cam.opened.get(1).equals("10 640x480") && h.eyes().rate() < 11, "a 10 por segundo: " + h.eyes().rate());
        Check.on(p, "Baixa"); until(p, () -> cam.opened.size() == 3 && h.eyes() != null && h.eyes().live(), "trocar a resolução");
        must(cam.opened.get(2).equals("10 320x240") && cam.on == 1, "resolução pedida: " + cam.opened);
        Check.on(p, "Pequena"); live(p, 200);
        must(cam.opened.size() == 3 && "1 2 2".equals(prefs.get("olhar")), "o tamanho não reabre a câmera: " + prefs.get("olhar"));
        Check.on(p, "Auto"); Check.on(p, "Alta"); Check.on(p, "Média");
        p.g.key(Game.Key.BACK); p.step(16);
        must(p.g.screen == Game.Screen.OPTIONS, "Voltar cai nas Opções");
        prefs.put("olhar", "0 0 0"); h.reload();
        while (p.g.screen != Game.Screen.MENU) { p.g.key(Game.Key.BACK); p.step(16); p.step(16); }
        until(p, () -> cam.on == 0, "no menu a câmera desliga");

        // Câmera negada, e a outra vez
        cam.refuse = "negada"; p.net = null;
        Check.song(p, "Coco do Lobisomem"); Check.on(p, "Tocar");
        until(p, () -> h.why != null && cam.on == 0, "câmera negada");
        must(h.why.contains("permissões") && p.page0 == null, "o recado, sem abrir a página: " + h.why);
        p.shot("olhar-negada"); cam.refuse = null;
        Check.on(p, "Tentar de novo");
        until(p, () -> p.g.screen == Game.Screen.PLAY, "partida com o leitor nativo");
        must(p.page0 == null, "a página não abre");

        // Os beliscões chegam às regras, na hora em que foram feitos
        for (float[] b : p.g.board.pads) p.tap(b[0], b[1]);
        int[][] want = {{Fake.FIRST, 1 << Hands.laneOf(0, 0, 5)}, {Fake.OPEN, 0}, {Fake.SECOND, 1 << Hands.laneOf(1, 0, 5)}, {Fake.BOTH, 1 << Hands.laneOf(0, 0, 5) | 1 << Hands.laneOf(1, 0, 5)}, {Fake.NONE, 0}, {Fake.BOTH, 1 << Hands.laneOf(0, 0, 5) | 1 << Hands.laneOf(1, 0, 5)}, {Fake.OPEN, 0}};
        for (int[] w : want) { cam.scene = w[0]; long from = System.nanoTime(); until(p, () -> p.g.rules.held == w[1], "pistas da cena " + w[0]); long took = (System.nanoTime() - from) / 1000000; must(took < 1200, "cena " + w[0] + " demorou " + took + " ms"); p.g.rules.rock = 50; }
        for (int r = 0; r < 4; r++) { prefs.put("olhar", "0 0 " + r); h.reload(); cam.scene = Fake.FIRST; live(p, 150); p.shot("olhar-partida-" + r); p.g.rules.rock = 50; }
        Eyes eyes = h.eyes();
        double before = h.air.lag;
        cam.late = 180; for (int i = 0; i < 12; i++) { live(p, 500); p.g.rules.rock = 50; }
        must(h.air.lag > before + 100, "a espera acompanha a leitura mais lenta: " + before + ", " + h.air.lag);
        cam.late = 0;
        must(p.logs.toString().contains("MAO nativa"), "registro: " + p.logs);

        // Recomeçar guarda o registro da partida (#291), com o que o leitor mediu nela, e ele vai no Copiar tudo
        final Rules old = p.g.rules;
        until(p, () -> { p.g.rules.rock = 500; return old.misses > 2 && old.now > 7000; }, "as primeiras notas");
        p.g.restart(); until(p, () -> p.g.rules != old && p.g.screen == Game.Screen.PLAY && !p.falls.pages().isEmpty(), "o registro da partida com gestos");
        String diary = p.falls.copy("Aparelho");
        for (String x : new String[] {Falls.GESTURES, "jeito pinca; leitor nativo", "rede da mão", "leituras/s das duas mãos", "perdidas, por pista", "luz da imagem"}) must(diary.contains(x), "falta " + x + " em:\n" + diary);
        must(!diary.contains("Coco") && !diary.contains("?,") && !diary.contains("rede da mão ?") && !diary.contains("luz da imagem ?"), "registro da partida:\n" + diary);
        System.out.println(diary.replaceAll("(?m)^", "       "));
        p.g.rules.rock = 50;

        // A câmera cai no meio: pausa, e continuar abre outra
        h.eyes().fail("ocupada"); live(p, 60);
        must(p.g.screen == Game.Screen.PAUSE && p.g.headline.contains("câmera"), "câmera caída não pausou: " + p.g.screen);
        Check.on(p, "Continuar"); until(p, () -> p.g.screen == Game.Screen.PLAY && h.eyes() != eyes, "continuar abre a câmera de novo");
        must(cam.on == 1, "uma câmera só: " + cam.on);
        p.g.pause(); h.close();                              // sair do aplicativo
        until(p, () -> cam.on == 0, "sair do aplicativo solta a câmera");

        // Rede estragada: vale a página, e ela só pede a câmera com o leitor nativo já fora
        p.net = new byte[100];
        Check.on(p, "Continuar"); until(p, () -> p.page0 != null, "sem o leitor nativo, a página");
        must(cam.on == 0 && !h.near(), "a câmera é da página"); p.page0.say("pronto");
        must(p.page0.last().getString("k").equals("tocar") && p.page0.last().getJSONArray("olhar").length() == 2, "pedido à página: " + p.page0.asked);

        // Guitarra no braço (#169): o mesmo leitor, com as mãos em qualquer lugar da imagem, e sem aula nenhuma
        prefs.put("olhar", "0 0 0"); prefs.remove("olho-quedas"); prefs.put("mao", "1 0 braco 0");
        final Check.Phone b = new Check.Phone(800, prefs, null, true);
        cam.scene = Fake.ARM; b.step(16);
        Check.song(b, "Coco do Lobisomem"); Check.on(b, "Tocar"); until(b, () -> b.g.screen == Game.Screen.PLAY, "partida no braço");
        must(b.page0 == null && b.g.rules.lanes == 4, "quatro cores, sem a página");
        final Eyes own = b.g.hand.eyes();
        until(b, () -> own.arm().bands(own.wide, new double[1]) != null, "as cores aparecem só com o braço"); live(b, 400); b.shot("braco-nativo-cores"); b.g.rules.rock = 50;
        must(b.g.rules.held == 0, "só o braço não toca");      // aberta e parada, a mão dele pode ser tomada pela que toca, até a outra chegar (#293)
        cam.scene = Fake.LAID; until(b, () -> { b.g.rules.rock = 50; return rested(own); }, "os dedos pousados bastam, e vale a mão que os tem no braço"); b.g.rules.rock = 50; live(b, 400); b.shot("braco-nativo-pousou");
        must(b.g.rules.held == 0, "pousar para aprender não toca: " + b.g.rules.held);
        int[] order = own.arm().order(); int first = 0; for (int i = 0; i < 4; i++) if (order[i] == 0) first = i;
        final int bit = 1 << first;
        for (int i = 0; i < 2; i++) {
            cam.scene = Fake.LIFTED; until(b, () -> (b.g.rules.held & bit) == 0, "levantou, soltou"); live(b, 400); b.g.rules.rock = 50;
            cam.scene = Fake.LAID; until(b, () -> (b.g.rules.held & bit) != 0, "o indicador encosta"); b.g.rules.rock = 50;
        }
        live(b, 200); b.shot("braco-nativo-toca");
        double speed = own.rate();
        b.g.pause(); b.g.hand.close(); until(b, () -> cam.on == 0, "solta a câmera, no braço");
        b.g.hand.adjust(4); until(b, () -> b.page0 != null, "a tela de ajuste"); b.page0.say("pronto");      // os registros escondidos (#263)
        String told = b.page0.last().getString("base");
        for (String x : new String[] {"Teste Um", "leitor da partida: o nativo", "última partida: braco", "seguir ", " braço: ", "aprendeu ", "MAO nativa"}) must(told.contains(x), "faltou " + x + " nos registros: " + told);
        System.out.println(told);
        b.page0.say("copiar", "text", "abc"); must("abc".equals(b.copied), "copiar"); b.g.hand.close();
        prefs.put("mao", "1 0 pinca 0");

        // Em pé
        prefs.put("olhar", "0 0 0"); prefs.remove("olho-quedas");
        final Check.Phone u = UprightCheck.phone(440, 978, prefs);
        u.step(16); u.g.go(Game.Screen.EYE); u.step(16); Check.on(u, "Ligar a câmera"); cam.scene = Fake.SECOND;
        until(u, () -> u.g.hand.eyes() != null && u.g.hand.eyes().rate() > 0, "em pé"); live(u, 700); u.shot("olhar-em-pe");
        while (u.g.screen != Game.Screen.MENU) { u.g.key(Game.Key.BACK); u.step(16); u.step(16); }
        Check.song(u, "Coco do Lobisomem"); Check.on(u, "Tocar"); until(u, () -> u.g.screen == Game.Screen.PLAY, "partida em pé");
        for (int r = 0; r < 3; r++) { prefs.put("olhar", "0 0 " + r); u.g.hand.reload(); live(u, 2500 - r * 1000); u.shot("olhar-em-pe-partida-" + r); u.g.rules.rock = 50; }
        u.g.hand.close(); until(u, () -> cam.on == 0, "solta a câmera, em pé");
        Check.Phone.camera = false; Check.Phone.lens = null;
        System.out.println("  ok   leitor nativo no jogo: " + cam.opened.size() + " câmeras abertas e soltas, " + Math.round(auto) + " leituras por segundo no automático e " + Math.round(speed) + " no braço, beliscões nas pistas certas, queda, recusa e volta à página");
    }
}
