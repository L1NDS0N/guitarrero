package br.guitarrero;

import java.util.HashMap;
import java.util.Map;

/** Arranjo dos botões da tela (#157): as contas, a tela em que se arrasta, e o que fica guardado. As músicas inteiras em cada arranjo estão em GlideCheck. */
final class ArrangeCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }
    static final String SPOTS = "60,300 250,170 -60,150 -240,310";      // bem fora do lugar, até por cima da esteira
    private static float[][] pads(int kind, String saved, int n, float vw) { Board b = new Board(null); b.kind = kind; b.spots = saved; b.size(vw, 360, n); return b.pads; }

    static void run(java.io.File script) throws Exception {
        sums(new org.json.JSONObject(new String(java.nio.file.Files.readAllBytes(script.toPath()), java.nio.charset.StandardCharsets.UTF_8)));
        screen();
    }
    /** As mesmas contas da web, pelo roteiro de tests/arrange_test.mjs. */
    private static void sums(org.json.JSONObject o) {
        must(o.getJSONArray("names").toList().equals(java.util.Arrays.asList(Arrange.NAMES)) && o.getString("hidden").equals(Arrange.HIDDEN), "nomes diferentes dos da web");
        org.json.JSONArray all = o.getJSONArray("pads"), moves = o.getJSONArray("moves");
        for (int i = 0; i < all.length(); i++) {
            org.json.JSONArray c = all.getJSONArray(i), want = c.getJSONArray(5);
            float[][] p = Arrange.pads(c.getInt(0), c.getString(1), c.getInt(2), c.getInt(3), 360, (float) c.getDouble(4));
            for (int l = 0; l < p.length; l++) same(p[l], want.getJSONArray(l), 0, "arranjo " + c);
            String[] at = Arrange.write(p, c.getInt(3)).split("[ ,]"), web = c.getString(6).split("[ ,]");
            for (int k = 0; k < at.length; k++) must(at.length == web.length && Math.abs(Integer.parseInt(at[k]) - Integer.parseInt(web[k])) < 2, "guardado: " + c);      // meio ponto arredonda para lados diferentes
        }
        for (int i = 0; i < moves.length(); i++) {
            org.json.JSONArray c = moves.getJSONArray(i), steps = c.getJSONArray(2);
            float[][] p = Arrange.pads(Arrange.STACK, "", c.getInt(1), (float) c.getDouble(0), 360, 119);
            for (int k = 0; k < steps.length(); k++) {
                org.json.JSONArray s = steps.getJSONArray(k);
                must(Arrange.move(p, s.getInt(0), (float) s.getDouble(1), (float) s.getDouble(2), (float) c.getDouble(0), 360) == (s.getInt(3) == 1), "arrasto " + k + ": " + s);
                same(p[s.getInt(0)], s, 4, "arrasto " + k);
            }
        }
        must(all.length() > 300 && moves.length() == 10, "roteiro curto");
        System.out.println("  ok   arranjo dos botões: " + all.length() + " contas e " + moves.length() * 100 + " arrastos iguais aos da web");
    }
    private static void same(float[] p, org.json.JSONArray want, int from, String who) { for (int k = 0; k < 3; k++) must(Math.abs(p[k] - want.getDouble(from + k)) < 0.01, who + ": " + java.util.Arrays.toString(p) + " e " + want); }

    private static void screen() throws Exception {
        float[][] base = pads(0, "", 4, 800);
        // Opções, Controle, Botões na tela
        Map<String, String> prefs = new HashMap<>(Map.of("diff", "2", "lanes", "4"));
        Check.Phone p = new Check.Phone(800, prefs, null, true);
        p.step(16); enter(p);
        p.shot("botoes-fliperama");
        p.g.touch(1, 112, 290, 0); p.g.touch(1, 200, 200, 1); p.g.touch(1, 200, 200, 2); p.step(16);
        must(java.util.Arrays.deepEquals(p.g.board.pads, base) && !prefs.containsKey("botoes/4"), "só no Livre se arrasta");
        pick(p, 1); must("1".equals(prefs.get("botoes")) && p.g.board.pads[0][1] == 290, "lado a lado"); p.shot("botoes-lado-a-lado");
        float[][] row = p.g.board.pads;
        pick(p, 2); must("2".equals(prefs.get("botoes")) && Math.abs(p.g.board.pads[1][0] - row[1][0]) < 1, "o Livre começa de onde estava");
        drag(p, 1, 250, 170); near(p, 1, 250, 170);
        drag(p, 0, 400, -80); near(p, 0, 400, Arrange.TOP + 41);      // para fora da tela: para na beira
        drag(p, 3, 3000, 3000); near(p, 3, 800 - 41, 360 - 41);
        float[] was = p.g.board.pads[2];
        drag(p, 2, 250, 170); must(Math.hypot(p.g.board.pads[2][0] - 250, p.g.board.pads[2][1] - 170) >= 82 * Arrange.CLOSE, "um em cima do outro: " + was[0] + " foi a " + p.g.board.pads[2][0]);
        drag(p, 2, 633, 123); must(Math.hypot(p.g.board.pads[2][0] - 633, p.g.board.pads[2][1] - 123) >= 41, "em cima do botão da voz");
        drag(p, 0, 60, 250); drag(p, 2, 600, 270); p.shot("botoes-livre");
        // Solto pelo sistema no meio do caminho: fica onde parou, e guarda
        p.g.touch(5, 60, 250, 0); p.g.touch(5, 70, 260, 1); p.g.touch(0, 0, 0, 3); p.step(16); near(p, 0, 70, 260);
        float[][] mine = p.g.board.pads;
        String kept = prefs.get("botoes/4");
        p.tap(400 - 230 + 12 + 3 * 110 + 50, 2 + 68); must(p.g.screen == Game.Screen.OPTIONS, "Pronto: " + p.g.screen); p.step(16); p.shot("opcoes-botoes");
        pick(p, -1); pick(p, 0); pick(p, 2); must(kept.equals(prefs.get("botoes/4")), "ir e voltar perdeu o lugar");
        p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.OPTIONS, "Voltar");
        // Reabrir, tocar, e mexer no meio da música, pela pausa
        p = new Check.Phone(800, prefs, null, false); p.step(16);
        for (int l = 0; l < 4; l++) near(p, l, mine[l][0], mine[l][1]);
        final Check.Phone q = p;
        p.g.open("na-gruta-do-rei-da-montanha", 2, 4, 1); p.until(() -> q.g.screen == Game.Screen.PLAY, 16, "abrir"); p.until(() -> q.snd.pos > 3000, 16, "tocar");
        Rules r = p.g.rules; int score = (int) r.score;
        p.g.touch(0, 60, 250, 0); p.step(16); must(r.held == 1, "o botão vale onde está: " + r.held); p.g.touch(0, 0, 0, 2); p.step(16);
        p.g.pause(); p.step(16); p.tap(300, 37 + 14 + 162 + 16); must(p.g.screen == Game.Screen.OPTIONS, "opções na pausa: " + p.g.screen);
        enter(p);
        p.tap(400 + 230 - 80, 3 + 24); p.step(16);
        must("0".equals(prefs.get("botoes")) && prefs.get("botoes/4").isEmpty() && java.util.Arrays.deepEquals(p.g.board.pads, base), "voltar ao padrão: " + prefs);
        p.g.key(Game.Key.BACK); p.step(16); p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.PAUSE && p.g.rules == r, "de volta à pausa: " + p.g.screen);
        p.g.key(Game.Key.START); p.until(() -> q.g.screen == Game.Screen.PLAY, 16, "continuar"); p.until(() -> q.snd.pos > 3600, 16, "seguir");
        System.out.println("  ok   arranjo dos botões: fliperama, lado a lado e livre; arrastar, limites, guardar, reabrir e voltar ao padrão");
    }
    private static void enter(Check.Phone p) {
        if (p.g.screen != Game.Screen.OPTIONS) { p.g.go(Game.Screen.OPTIONS); p.step(16); }
        float[] row = p.g.panel.find(800, "botoes");
        must(row != null, "Botões na tela em Opções"); p.tap(row[0], row[1]); p.step(16); p.tap(row[2], row[3]); p.step(16);
        must(p.g.screen == Game.Screen.ARRANGE, "abrir por Opções: " + p.g.screen);
    }
    private static void pick(Check.Phone p, int kind) { if (kind < 0) { enter(p); return; } p.tap(400 - 230 + 12 + kind * 110 + 50, 2 + 68); p.step(16); must(p.g.board.kind == kind, "arranjo " + kind + ": " + p.g.board.kind); }
    private static void drag(Check.Phone p, int l, float x, float y) {
        float[] b = p.g.board.pads[l];
        p.g.touch(3, b[0], b[1], 0);
        for (int i = 1; i <= 8; i++) { p.g.touch(3, b[0] + (x - b[0]) * i / 8, b[1] + (y - b[1]) * i / 8, 1); p.step(16); }
        p.g.touch(3, x, y, 2); p.step(16);
        must(p.prefs.get("botoes/4").equals(Arrange.write(p.g.board.pads, 800)), "guardar ao soltar");
    }
    private static void near(Check.Phone p, int l, float x, float y) { float[] b = p.g.board.pads[l]; must(Math.hypot(b[0] - x, b[1] - y) < 2, "botão " + l + " em " + b[0] + " " + b[1] + ", e não em " + x + " " + y); }
}
