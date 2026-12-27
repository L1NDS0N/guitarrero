package br.guitarrero;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Instrumentos das músicas do Estúdio: a pergunta ao trazer músicas e o cartão de cada uma, para trocar ou fazer o que falta. É web/js/parts.js. */
final class Parts {
    private final Game g;
    private final List<Object[]> files = new ArrayList<>();        // arquivos escolhidos, esperando a resposta
    private final List<String> want = new ArrayList<>();
    private long answered;                                  // os que ainda estavam sendo copiados na hora da resposta seguem com ela
    Studio.Item of;                                         // música do cartão aberto; null: fechado
    private volatile String said = "", run = "";            // run: instrumento sendo feito
    private volatile float done;
    private volatile boolean stop;

    Parts(Game g) { this.g = g; }
    synchronized boolean asking() { return !files.isEmpty(); }
    boolean open() { return of != null || asking(); }
    boolean busy() { return !run.isEmpty() || asking(); }
    void open(Studio.Item x) { of = x; if (run.isEmpty()) said = ""; }
    /** Volta um passo: desiste dos arquivos ou fecha o cartão. */
    synchronized void back() { if (files.isEmpty()) of = null; else drop(); }
    private void drop() { for (Object[] f : files) if (f[0] != null) ((File) f[0]).delete(); files.clear(); }

    /** Um arquivo escolhido chegou, fora do laço. */
    synchronized void arrive(File copy, String file, String title, String artist) {
        if (System.nanoTime() - answered < 60_000_000_000L && answered != 0 && files.isEmpty() && g.studio.busy) { g.bring(copy, file, title, artist, null, new ArrayList<>(want)); return; }
        if (files.isEmpty()) {
            want.clear();
            for (String k : g.host.load("partes", Studio.PARTS[0]).split(",")) if (Arrays.asList(Studio.PARTS).contains(k)) want.add(k);
        }
        files.add(new Object[] {copy, file, title, artist});
    }
    private synchronized void go() {
        if (want.isEmpty()) return;
        g.host.save("partes", String.join(",", want));
        List<Object[]> all = new ArrayList<>(files);
        files.clear(); answered = System.nanoTime();
        for (Object[] f : all) g.bring((File) f[0], (String) f[1], (String) f[2], (String) f[3], null, new ArrayList<>(want));
    }
    private synchronized void flip(String k) {
        List<String> now = new ArrayList<>();
        for (String p : Studio.PARTS) if (want.contains(p) != p.equals(k)) now.add(p);      // sempre na ordem da lista
        want.clear(); want.addAll(now);
    }

    static final String TUNE = "melodia";                  // no lugar do instrumento: só a melodia da voz, para cantar (SingScreen)
    String said() { return said; }
    float done() { return done; }
    void halt() { stop = true; }
    void quiet() { if (run.isEmpty()) said = ""; }
    void make(Studio.Item x, String k) {
        if (!run.isEmpty() || g.studio.busy || g.redo.busy()) { said = "Espere acabar a música que está sendo escutada."; return; }
        run = k; stop = false; done = 0; said = "";
        final boolean tune = k.equals(TUNE);
        final String name = tune ? "" : Studio.name(k).toLowerCase(), doing = tune ? "Escutando a voz: " : "Fazendo as notas de " + name + ": ";
        final Job job = new Job("instrumento " + x.id) {
            String title() { return x.title; }
            String text() { return stop ? "Parando..." : doing + Math.round(done * 100) + "%"; }
            float done() { return done; }
            void stop() { stop = true; }
        };
        g.host.begin(job);
        g.queue(() -> {
            String end;
            boolean good = false;
            try {
                Studio.Says at = (v, what) -> { done = v; if (what != null && !what.isEmpty()) said = what; return !stop; };
                if (tune) { g.studio.melody(x, g.host.decoder(), at); g.changed(); } else g.studio.addPart(x, k, g.host.decoder(), at);
                end = tune ? "" : "Notas de " + name + " prontas. Toque nele para usar."; good = true; g.host.log("INSTRUMENTO " + x.id + " " + k + " " + (tune ? x.melody : x.others.get(k).notes[3])); }
            catch (Transcriber.Refused e) { end = stop ? "Parado." : e.getMessage(); }
            catch (IOException e) { end = "Não deu para guardar. Confira o espaço do aparelho."; g.host.log("ERRO instrumento " + e); }
            catch (OutOfMemoryError e) { end = "É grande demais para a memória deste aparelho."; }
            catch (RuntimeException e) { end = "A conversão falhou."; g.host.log("ERRO instrumento " + e); }
            said = end; run = "";
            g.host.end(job, stop && !good ? null : tune ? good ? "Pronta para cantar" : "Não deu para escutar a voz" : good ? "Notas de " + name + " prontas" : "Não deu para fazer as notas de " + name, good ? x.title : x.title + ": " + end);
        });
    }
    void use(Studio.Item x, String k) {
        if (g.redo.on(x)) { said = Redo.WAIT; return; }     // as que estão saindo são do instrumento de agora
        try { g.studio.use(x, k); said = ""; } catch (IOException e) { said = "Não deu para guardar. Nada mudou."; g.host.log("ERRO instrumento " + e); }
        g.changed();
    }

    void draw() {
        float w = 440, x = g.width() / 2 - w / 2 + 20, in = w - 40, half = (in - 8) / 2;
        int n;
        synchronized (this) { n = files.size(); }
        if (n > 0) {
            float y = g.card(w, 300, n > 1 ? "Quais instrumentos destas " + n + " músicas?" : "Quais instrumentos desta música?");
            for (int i = 0; i < Studio.PARTS.length; i++) {
                String k = Studio.PARTS[i];
                boolean on = want.contains(k);
                g.button((on ? "Sim: " : "Não: ") + Studio.PART_NAME[i], x + i % 2 * (half + 8), y + 60 + i / 2 * 44, half, 38, on, false, () -> flip(k));
            }
            String t = want.isEmpty() ? "Escolha pelo menos um." : want.size() == Studio.PARTS.length ? "" : "Os outros ficam para depois: dá para pedir em cada música.";
            g.a.text(t, g.width() / 2, y + 214, 14, Art.INK, 0, false, false);
            g.button("Cancelar", x, y + 242, half, 40, false, false, this::back);
            g.button("Escutar", x + half + 8, y + 242, half, 40, true, true, this::go);
            return;
        }
        final Studio.Item s = of;
        float y = g.card(w, 300, s.title);
        g.a.text("Toque no instrumento que você quer tocar", g.width() / 2, y + 62, 14, Art.INK, 0, false, false);
        for (int i = 0; i < Studio.PARTS.length; i++) {
            String k = Studio.PARTS[i];
            boolean has = s.has(k), on = has && k.equals(s.part);
            Studio.Item o = on ? s : s.others.get(k);
            String t = has ? Studio.PART_NAME[i] + (o == null ? "" : ": " + o.notes[3] + " no Expert") : k.equals(run) ? "Escutando: " + Math.round(done * 100) + "%" : "Fazer " + Studio.PART_NAME[i].toLowerCase();
            g.button(t, x + i % 2 * (half + 8), y + 76 + i / 2 * 42, half, 36, on, false, () -> { if (!has) make(s, k); else if (!on) use(s, k); });
        }
        String[] l = g.a.wrap(said, 13, in);
        for (int i = 0; i < Math.min(2, l.length); i++) g.a.text(l[i], g.width() / 2, y + 212 + i * 16, 13, Art.RED, 0, false, false);
        if (!run.isEmpty()) g.button("Parar", x, y + 242, half, 40, false, false, () -> stop = true);
        g.button("Fechar", run.isEmpty() ? x + in / 2 - 70 : x + half + 8, y + 242, run.isEmpty() ? 140 : half, 40, true, false, () -> of = null);
    }
}
