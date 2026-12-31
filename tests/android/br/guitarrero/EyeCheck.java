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
        static final int NONE = 0, OPEN = 1, FIRST = 2, SECOND = 3, BOTH = 4, ARM = 6, LAID = 7, LIFTED = 8;
        final List<Olho.Shot> scenes = new ArrayList<>();
        final List<String> opened = new ArrayList<>();
        final java.util.concurrent.atomic.AtomicInteger out = new java.util.concurrent.atomic.AtomicInteger();
        volatile int scene = OPEN, pace = 30, on, late;
        volatile String refuse;
        private volatile Thread run;
        Fake(File f) throws Exception { ByteBuffer in = ByteBuffer.wrap(Files.readAllBytes(f.toPath())).order(java.nio.ByteOrder.LITTLE_ENDIAN); while (in.remaining() > 0) { in.getInt(); scenes.add(OlhoCheck.shot(in)); } }
        public void open(Eyes to, int fps, int w, int h) {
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

        // A câmera cai no meio: pausa, e continuar abre outra
        eyes.fail("ocupada"); live(p, 60);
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
        must(own.arm().known == null, "só o braço não ensina nada");
        cam.scene = Fake.LAID; until(b, () -> own.arm().known != null, "os dedos pousados bastam"); b.g.rules.rock = 50; live(b, 400); b.shot("braco-nativo-pousou");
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
        for (String x : new String[] {"Teste Um", "leitor da partida: o nativo", "última partida: braco", "seguir ", " braço: ", "aprendeu 1x", "MAO nativa"}) must(told.contains(x), "faltou " + x + " nos registros: " + told);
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
