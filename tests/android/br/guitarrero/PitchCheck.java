package br.guitarrero;

import java.io.File;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.util.Base64;
import java.util.HashMap;
import org.json.JSONArray;
import org.json.JSONObject;

/** Afinar a voz (#76): a nota e o atraso iguais aos da web, e a tela, com um microfone de mentira. */
final class PitchCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }

    static void all(File script) throws Exception {
        String same = same(new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8")));
        screen();
        System.out.println("  ok   afinar a voz: " + same + "; o microfone só abre no toque e fecha ao sair, ao pausar e ao começar partida; atraso guardado por saída");
    }

    private static float[] pcm(JSONObject o) {
        ByteBuffer b = ByteBuffer.wrap(Base64.getDecoder().decode(o.getString("pcm"))).order(ByteOrder.LITTLE_ENDIAN);
        float[] f = new float[b.remaining() / 2];
        for (int i = 0; i < f.length; i++) f[i] = b.getShort() / 32768f;
        return f;
    }
    private static String same(JSONObject all) {
        JSONArray runs = all.getJSONArray("runs"), lags = all.getJSONArray("lags");
        int[] n = {0};
        long spent = 0;
        for (int r = 0; r < runs.length(); r++) {
            JSONObject o = runs.getJSONObject(r);
            JSONArray want = o.getJSONArray("want");
            float[] f = pcm(o), b = new float[441];
            Pitch p = new Pitch(o.getInt("rate"));
            int[] i = {0};
            final int run = r;
            long t0 = System.nanoTime();
            for (int at = 0; at < f.length; at += 441) {
                int k = Math.min(441, f.length - at);
                System.arraycopy(f, at, b, 0, k);
                p.feed(b, k, (ms, note, db) -> {
                    JSONArray w = want.getJSONArray(i[0]++);
                    must(Math.abs(ms - w.getDouble(0)) < 1e-6 && Math.abs((Double.isNaN(note) ? -1 : note) - w.getDouble(1)) < 1e-6 && Math.abs(db - w.getDouble(2)) < 1e-6, "série " + run + ", leitura " + i[0] + ": " + ms + " " + note + " " + db + ", na web " + w);
                });
            }
            spent += System.nanoTime() - t0;
            must(i[0] == want.length(), "série " + r + " com " + i[0] + " leituras, na web " + want.length());
            n[0] += i[0];
        }
        for (int r = 0; r < lags.length(); r++) {
            JSONObject o = lags.getJSONObject(r);
            JSONArray at = o.getJSONArray("at");
            float[] f = pcm(o), b = new float[441];
            Lag l = new Lag(o.getInt("rate"));
            for (int i = 0; i < at.length(); i++) { int k = Math.min(441, f.length - i * 441); System.arraycopy(f, i * 441, b, 0, k); l.add(b, k, at.getDouble(i)); }
            Integer got = l.result();
            must(o.isNull("want") ? got == null : got != null && got == o.getInt("want"), "atraso " + r + ": " + got + ", na web " + o.opt("want"));
        }
        for (double[] x : new double[][] {{69, 57, 0}, {58, 69, 1}, {63, 57, -6}, {45.5, 69, 0.5}}) must(Math.abs(Pitch.off(x[0], x[1]) - x[2]) < 1e-9, "off " + x[0]);
        must(Pitch.name(-1).equals("Si") && Pitch.name(61.4).equals("Dó#") && Pitch.advice(0.4).equals("Na nota!") && Pitch.advice(-0.7).equals("Suba um pouco") && Pitch.advice(5).equals("Desça 5 semitons"), "nomes e recados");
        return n[0] + " leituras e " + lags.length() + " atrasos iguais aos da web, " + spent / n[0] / 1000 + " µs por leitura";
    }

    /** O microfone que a pessoa liberou, ou não. */
    static final class Ear implements Mic {
        Into to; int opened; String out = "alto-falante"; boolean no;
        public void open(Into t) { opened++; if (no) t.fail("O microfone foi negado."); else to = t; }
        public void close() { to = null; }
        public String out() { return out; }
    }
    /** ms de som pelo microfone, com a tela andando junto. Com late, é o que o próprio jogo toca, de volta depois de late ms. */
    private static void hear(Check.Phone p, Ear e, float[] f, int ms, double late) throws Exception {
        float[] b = new float[441];
        for (int i = 0; i < ms / 10 && e.to != null; i++) {
            p.step(10);
            if (e.to == null) return;
            for (int k = 0; k < 441; k++) { double at = late < 0 ? i * 441 + k : (p.snd.pos - 10 - late) * 44.1 + k; b[k] = at < 0 || at >= f.length || late >= 0 && !p.snd.on ? 0 : 0.2f * f[(int) at]; }
            e.to.block(b, 441, 44100);
            if (late >= 0 && !p.snd.on) Thread.sleep(2);    // os estalos são preparados noutra linha
        }
    }
    private static final float RX = 400 - 296 + 354 + 60;   // a coluna da direita, com a tela de 800

    private static void screen() throws Exception {
        Check.ear = null;
        Check.Phone p = new Check.Phone(800, new HashMap<>(), null, true);
        p.step(16);
        Check.openOptions(p);
        must(p.g.tuner == null && p.g.panel.find(800, "tuner") == null, "sem microfone não há a tela");

        Ear e = new Ear();
        Check.ear = e;
        p = new Check.Phone(800, new HashMap<>(), null, true);
        Check.ear = null;
        p.cache().mkdirs();
        final Check.Phone q = p;
        p.step(16);
        Check.openOptions(p); Check.option(p, "tuner");
        must(p.g.screen == Game.Screen.TUNER && e.opened == 0, "abrir a tela não abre o microfone: " + p.g.screen);
        p.step(16); p.shot("voz-antes");
        // Negado: diz o que fazer, e segue desligado
        e.no = true; p.tap(RX, 80); e.no = false;
        must(e.opened == 1 && !p.g.tuner.on, "negado"); p.step(16); p.shot("voz-negado");
        // Ligado: a nota aparece; no toque, desliga
        p.tap(RX, 80); must(e.to != null && p.g.tuner.on, "ligar");
        hear(p, e, Pitch.tone(44100, 68.8), 900, -1);
        p.shot("voz-cantando");
        p.tap(RX, 80); must(e.to == null && !p.g.tuner.on, "desligar no botão");
        // Fora da tela, saindo dela ou com uma partida, fecha
        p.tap(RX, 80); p.g.pause(); must(e.to == null && !p.g.tuner.on, "em segundo plano o microfone ficou aberto");
        p.tap(RX, 80); must(e.to != null, "ligar de novo"); p.g.key(Game.Key.BACK); p.step(16); must(e.to == null && p.g.screen == Game.Screen.OPTIONS, "voltar");
        Check.option(p, "tuner"); p.tap(RX, 80); must(e.to != null, "ligar pela terceira vez"); p.g.open("coco-do-lobisomem", 1, 5, 1); p.step(16); must(e.to == null, "a partida começou com o microfone aberto");
        p.g.key(Game.Key.BACK); p.until(() -> { q.g.key(Game.Key.BACK); q.step(16); return q.g.screen == Game.Screen.MENU; }, 16, "voltar ao menu");
        if (p.g.home.leaving) { p.g.key(Game.Key.BACK); p.step(16); }                      // um voltar a mais: a pergunta de sair

        // O atraso, medido pelo som que volta; o microfone fecha sozinho se estava fechado
        Check.openOptions(p); Check.option(p, "tuner");
        float my = 8 + 112 + 24 + 24 + 40 + 18 + 20;
        measure(p, e, my, 215);
        must("215".equals(p.prefs.get("canto/alto-falante")) && e.to == null && !p.g.tuner.on && !p.snd.on, "medida: " + p.prefs + " " + e.to + " " + p.g.tuner.said());
        p.step(16); p.shot("voz-medido");
        // Sem ouvir os estalos, não muda nada
        p.tap(RX, my); hear(p, e, new float[1], 20000, 0);
        must("215".equals(p.prefs.get("canto/alto-falante")) && !p.g.tuner.measuring, "inventou um atraso"); p.step(16); p.shot("voz-sem-ouvir");
        // Outra saída, outro atraso; ajuste à mão
        e.out = "bluetooth JBL Tune"; Thread.sleep(1050); p.step(16); p.step(16);
        measure(p, e, my, 400);
        must("400".equals(p.prefs.get("canto/bluetooth JBL Tune")) && "215".equals(p.prefs.get("canto/alto-falante")), "por saída: " + p.prefs);
        p.tap(RX + 170, my - 41); must("405".equals(p.prefs.get("canto/bluetooth JBL Tune")), "ajuste à mão: " + p.prefs);
        p.g.key(Game.Key.BACK); p.step(16); Check.option(p, "tuner"); p.step(16); p.shot("voz-bluetooth");
        // Com o microfone ligado antes, segue ligado; e o alvo soa sem virar risco
        p.tap(RX, 80); measure(p, e, my, 120); must(e.to != null && p.g.tuner.on, "medir desligou o microfone");
        p.tap(104 + 280, 8 + 270); p.until(() -> q.snd.on && q.snd.loaded.startsWith("afinar"), 16, "ouvir o alvo");
        p.g.key(Game.Key.BACK); p.step(16);
        must(e.to == null && !p.snd.on, "sair cala tudo");
        File[] left = p.cache().listFiles((d, n) -> n.startsWith("afinar"));
        for (int i = 0; i < 100 && left != null && left.length > 0; i++) { Thread.sleep(20); left = p.cache().listFiles((d, n) -> n.startsWith("afinar")); }
        must(left == null || left.length == 0, "sobrou som no cache");
    }
    private static void measure(Check.Phone p, Ear e, float y, double late) throws Exception {
        p.tap(RX, y);
        must(p.g.tuner.measuring, "medir não começou");
        hear(p, e, Lag.clicks(44100), 1500, late); p.shot("voz-medindo");
        for (int i = 0; i < 20 && p.g.tuner.measuring; i++) hear(p, e, Lag.clicks(44100), 1000, late);
        must(!p.g.tuner.measuring, "a medida não acabou");
    }
}
