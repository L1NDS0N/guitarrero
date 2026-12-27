package br.guitarrero;

import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.List;

/** Tela "Afinar a voz", um teste do canto (#76): a nota da voz ao vivo, um alvo e o atraso do microfone. Nada é gravado nem enviado. Igual a web/js/tuner.js. */
final class TunerScreen {
    static final String BLUETOOTH = "bluetooth";
    private static final int RATE = 22050, LOW = 60;        // dos sons que esta tela toca; o alvo soa entre o dó 4 e o si 4
    private final Game g;
    private final Art a;
    private final Mic mic;
    private final Pitch.Trail trail = new Pitch.Trail();
    private int target = 9, late;
    private boolean known;                                  // este atraso foi medido ou ajustado nesta saída
    private volatile String out = "";
    private long lookAt;
    private volatile String said = "";
    volatile boolean on;                                    // o microfone foi ligado pela pessoa
    volatile boolean measuring;
    private boolean before;                                 // já estava ligado antes de medir
    private Pitch pitch;
    private Lag lag;
    private boolean asked, ticking;                         // os estalos foram pedidos; já estão tocando
    private double heard, deaf;                             // ms da escuta: a última leitura, e até quando não ouvir, porque o aparelho está tocando o alvo
    private int turn;                                       // som pedido; mudar o número cancela o anterior
    private boolean sounding;                               // esta tela tocou alguma coisa

    TunerScreen(Game g, Art a, Mic mic) { this.g = g; this.a = a; this.mic = mic; }

    String said() { return said; }                          // para o teste
    private Game.Screen from = Game.Screen.OPTIONS;         // aonde se volta: Opções, ou a ficha de quem vai cantar
    void open(Game.Screen back) { from = back; said = ""; trail.clear(); lookAt = 0; g.snd.ambience(false); g.go(Game.Screen.TUNER); }      // a fogueira do menu entraria no microfone
    void back() { shut(); g.snd.ambience(true); g.go(from); }
    /** Fecha o microfone já: ao sair, com o jogo fora da tela ou quando outra tela toma o lugar. */
    synchronized void shut() {
        if (!on && !sounding) return;
        turn++;
        on = measuring = sounding = false; lag = null; pitch = null;
        mic.close(); g.snd.stop();
        trail.clear();
    }

    private final Mic.Into into = new Mic.Into() {
        public void block(float[] pcm, int n, int rate) { hear(pcm, n, rate); }
        public void fail(String why) { shut(); said = why; }
    };
    private synchronized void listen() { said = ""; trail.clear(); pitch = null; heard = deaf = 0; on = true; mic.open(into); }

    private void hear(float[] pcm, int n, int rate) {
        Lag done = null;
        synchronized (this) {
            if (!on) return;
            if (measuring) {
                if (!asked) { asked = true; play(Lag.clicks(RATE), () -> ticking = true); }        // só agora: o Android pode ter demorado perguntando do microfone
                if (!ticking) return;
                double at = g.snd.position();
                if (lag == null) lag = new Lag(rate);
                lag.add(pcm, n, at);
                if (at < Lag.END) return;
                done = lag; lag = null; ticking = false;
            } else {
                if (pitch == null) pitch = new Pitch(rate);
                pitch.feed(pcm, n, (ms, note, db) -> { heard = ms; trail.push(ms, ms < deaf ? Double.NaN : note); });
                return;
            }
        }
        Integer ms = done.result();                         // demora um décimo de segundo: fora da trava, para não segurar a tela
        synchronized (this) {
            if (!measuring) return;
            measuring = false;
            g.snd.stop();
            pitch = null; trail.clear();
            if (!mic.out().equals(out)) said = "A saída de som mudou no meio. Meça de novo.";
            else if (ms == null) said = "Não ouvi os estalos. Aumente o volume, faça silêncio e tente de novo." + (out.equals("alto-falante") ? "" : " De fone, encoste um lado dele no microfone.");
            else { keep(ms); said = "Medido: " + ms + " ms."; }
            if (!before) shut();
        }
    }
    private void measure() {
        said = "";
        look();
        synchronized (this) { before = on; measuring = true; heard = deaf = 0; asked = ticking = false; lag = null; }
        if (!before) listen();
    }
    private void sample() { synchronized (this) { deaf = heard + 1800; } play(Pitch.tone(RATE, LOW + target), () -> { synchronized (this) { deaf = heard + 1400; } }); }

    /** Toca pelo mesmo caminho da música: o atraso medido é o que vale para o relógio da partida. */
    private void play(float[] pcm, Runnable then) {
        final int me;
        synchronized (this) { me = ++turn; sounding = true; }
        Thread t = new Thread(() -> {
            File f = new File(g.lib.files.cache(), "afinar" + me + ".wav");
            try {
                wav(f, pcm);
                synchronized (this) { if (me != turn) return; g.snd.load(null, f, 0, null); g.snd.start(0); then.run(); }
            } catch (IOException e) { g.host.log("ERRO afinar " + e); shut(); said = "Não deu para tocar o som neste aparelho."; }
            finally { f.delete(); }
        }, "afinar");
        t.setDaemon(true); t.start();
    }
    static void wav(File f, float[] pcm) throws IOException {
        byte[] b = new byte[pcm.length * 2];
        for (int i = 0; i < pcm.length; i++) { int v = Math.round(pcm[i] * 32767); b[i * 2] = (byte) v; b[i * 2 + 1] = (byte) (v >> 8); }
        try (DataOutputStream o = new DataOutputStream(new FileOutputStream(f))) {
            o.writeBytes("RIFF"); o.writeInt(Integer.reverseBytes(36 + b.length)); o.writeBytes("WAVEfmt "); o.writeInt(Integer.reverseBytes(16));
            o.writeInt(0x01000100); o.writeInt(Integer.reverseBytes(RATE)); o.writeInt(Integer.reverseBytes(RATE * 2)); o.writeInt(0x02001000);      // PCM, um canal, 16 bits
            o.writeBytes("data"); o.writeInt(Integer.reverseBytes(b.length)); o.write(b);
        }
    }

    private void look() {
        String now = mic.out();
        if (now.equals(out)) return;
        out = now;
        String v = g.host.load("canto/" + out, "");
        known = !v.isEmpty(); late = known ? Integer.parseInt(v) : 0;
    }
    private void keep(int ms) { late = Math.max(Lag.LEAST, Math.min(Lag.MOST, ms)); known = true; g.host.save("canto/" + out, "" + late); }

    void draw(float vw) {
        long t = System.currentTimeMillis();
        if (t - lookAt > 1000 && !measuring) { lookAt = t; look(); }        // plugou ou tirou o fone
        float x = vw / 2 - 296, y = g.card(620, 344, "Afinar a voz (teste)"), w = 340, rx = x + w + 14, rw = 592 - w - 14;
        double now = trail.now();
        graph(x, y + 52, w, 148);
        if (Double.isNaN(now)) a.text(!on ? "Ligue o microfone e cante." : measuring ? "Ouvindo os estalos..." : "Cante uma nota. Qualquer oitava vale.", x, y + 226, 15.5f, Art.INK, -1, false, false);
        else {
            int c = (int) Math.round((now - Math.floor(now + 0.5)) * 100);
            double d = Pitch.off(now, target);
            a.text(Pitch.name(now), x, y + 226, 34, Art.INK, -1, true, false);
            a.text(c == 0 ? "em cheio" : Math.abs(c) + " centésimos " + (c > 0 ? "acima" : "abaixo"), x + 86, y + 217, 13, 0xcc2a1510, -1, false, false);
            a.text(Pitch.advice(d), x + 86, y + 235, 18, Art.RED, -1, false, false);
        }
        g.button("<", x, y + 252, 44, 38, false, false, () -> target = (target + 11) % 12);
        a.text("Alvo: " + Pitch.name(target), x + 104, y + 271, 17, Art.INK, 0, false, false);
        g.button(">", x + 164, y + 252, 44, 38, false, false, () -> target = (target + 1) % 12);
        if (!measuring) g.button("Ouvir o alvo", x + 216, y + 252, w - 216, 38, false, false, this::sample);

        g.button(on ? "Desligar o microfone" : "Ligar o microfone", rx, y + 52, rw, 44, !on, false, () -> { if (on) shut(); else listen(); });
        float ty = g.redo.text("Só ouve enquanto está ligado. Nada é gravado nem sai do aparelho.", rx, y + 112, rw, 12.5f, 0xcc2a1510);
        a.text("Atraso da voz", rx, ty + 12, 15, Art.RED, -1, true, false);
        ty += 24;
        if (!measuring) g.button("-", rx, ty, 44, 34, false, true, () -> keep(late - 5));
        a.text(known ? late + " ms" : "sem medida", rx + rw / 2, ty + 17, 16, Art.INK, 0, false, false);
        if (!measuring) g.button("+", rx + rw - 44, ty, 44, 34, false, true, () -> keep(late + 5));
        g.button(measuring ? "Parar" : "Medir com estalos", rx, ty + 40, rw, 36, false, false, () -> { if (measuring) shut(); else measure(); });
        boolean blue = out.startsWith(BLUETOOTH);
        ty = g.redo.text(!said.isEmpty() ? said : "Saída: " + out + ".", rx, ty + 92, rw, 12.5f, !said.isEmpty() ? 0xff7a1f12 : 0xcc2a1510);
        if (blue && said.isEmpty()) g.redo.text("Fone Bluetooth atrasa mais, e o atraso varia. Com fio é melhor.", rx, ty, rw, 12.5f, 0xff7a1f12);
        g.button("Pronto", x + w / 2 - 80, y + 297, 160, 34, true, true, this::back);
    }
    /** O risco do que se cantou: o alvo no meio, seis semitons para cada lado, em qualquer oitava. */
    private void graph(float x, float y, float w, float h) {
        float one = h / 12, mid = y + h / 2;
        a.rect(x - 1.5f, y - 1.5f, w + 3, h + 3, Art.INK);
        a.rect(x, y, w, h, 0xff2a1c30);
        for (int i = -5; i <= 5; i++) a.rect(x, mid + i * one - 0.5f, w, 1, 0x22f3deab);
        a.rect(x, mid - one / 2, w, one, 0x66f0b030);
        a.text(Pitch.name(target), x + 6, mid, 12, Art.CREAM, -1, false, false);
        List<double[]> l = trail.all();
        double end = l.isEmpty() ? 0 : l.get(l.size() - 1)[0];
        float px = 0, py = 0;
        boolean was = false;
        for (double[] p : l) {
            if (Double.isNaN(p[1])) { was = false; continue; }
            double d = Pitch.off(p[1], target);
            float nx = x + w - (float) ((end - p[0]) / Pitch.Trail.SPAN * w), ny = mid - (float) d * one;
            if (was && Math.abs(ny - py) < h / 2) a.line(px, py, nx, ny, 3, Math.abs(d) <= 0.5 ? 0xffffd060 : 0xffff8a5a);
            px = nx; py = ny; was = true;
        }
    }
}
