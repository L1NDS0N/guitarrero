package br.guitarrero;

/** Cantar (#76): a ficha antes da música, o microfone durante ela e as faixas na tela. Quem julga é Sing. Nada é gravado nem enviado. Igual a web/js/canto.js. */
final class SingScreen {
    private float top, high;                                // a moldura das faixas: deitado, entre a botija e a balança; em pé, embaixo da letra
    private static final int AHEAD = 3600, PAST = 1300;     // ms à vista, antes e depois de agora
    static final float LOW = 138;                           // quanto a letra desce, para ficar junto das faixas
    private final Game g;
    private final Art a;
    private final Mic mic;
    private volatile Sing sing;
    private float[] range = {53, 67};
    private int[] by = {};                                  // de quantos semitons é a segunda voz em cada trecho (Coro)
    private static final int HOLD = 250;                    // ms: ela espera isto por outra leitura afinada
    boolean free;                                           // Cantoria: só letra e faixas, sem microfone, pontos nem recorde
    private volatile boolean on, live, over;                // on: o microfone é daqui; live: já chegou som; over: a música acabou

    SingScreen(Game g, Art a, Mic mic) { this.g = g; this.a = a; this.mic = mic; }

    /** Dá para cantar, ou para escutar a voz e descobrir: só não há o que cantar onde já se viu que a voz quase não aparece. */
    boolean can(Library.Song s) { return s.melody > 0 || g.lib.mine(s) && !s.mute; }
    static boolean phones(String out) { return !out.equals("alto-falante"); }
    private String late() { return g.host.load("canto/" + mic.out(), ""); }

    /* ---------------------------------------------- o microfone, só durante a música */

    private final Mic.Into into = new Mic.Into() {
        public void block(float[] pcm, int n, int rate) {
            live = true;
            Sing s = sing;
            if (on) g.talk.voice(pcm, n, rate);
            if (!on || s == null) return;
            if (g.snd.playing() && !over) s.listen(pcm, n, rate, g.snd.position()); else s.rest();
        }
        public void fail(String why) { if (!on) return; shut(); g.unheard(why); }
    };
    /** robot: canta sozinho, sem microfone. */
    void listen(boolean robot) { live = robot |= free; on = true; over = false; if (!robot) mic.open(into, !phones(mic.out())); }
    boolean live() { return live; }
    /** Na sala, sem microfone a partida segue: a voz fica muda. */
    void mute() { live = true; }
    /** O atraso da voz nesta saída, em ms: o medido ou, sem medir, o palpite. */
    int lag() { String ms = late(); return ms.isEmpty() ? Sing.GUESS + g.offset() : Integer.parseInt(ms); }
    void shut() {
        if (!on) return;
        on = live = false;
        mic.close();
        Sing s = sing;
        if (s != null) s.rest();
    }
    void play(Library.Chart c, int diff) {
        sing = new Sing(c.melody, diff, lag(), phones(mic.out()) ? Sing.QUIET : Sing.LEAK);
        range = Sing.range(c.melody); by = Coro.second(c.melody, c.raw);
    }
    private boolean second() { return !g.host.load("coro", "1").equals("0"); }
    /** A faixa da voz desta música, se é para a segunda voz soar. */
    Lift voice(Library.Song s) { return free || !second() ? null : s.voice; }
    /** De quantos semitons é a segunda voz agora: só com a pessoa afinada; 0 é nenhuma. */
    int other(double now) {
        Sing s = sing;
        if (free || !on || over || s == null) return 0;
        synchronized (s) {
            double[] last = s.trail.peekLast();
            if (last == null || last[2] == 0 || now - s.heard() > s.lag + HOLD) return 0;
            int i = -1; while (i + 1 < s.notes.length && s.notes[i + 1].ms <= now + 30) i++;
            return i < 0 || now > s.notes[i].end + HOLD ? 0 : by[i];
        }
    }
    /** all: acabou a música. */
    void step(double now, Rules play, boolean robot, boolean all) {
        over = all;
        if (free) { sing.guide(now, play); return; }
        if (robot) sing.robot(now);
        sing.step(now, play, all);
    }

    /* ---------------------------------------------- as faixas, no lugar da esteira */

    /** O tempo corre para a esquerda, e o risco da voz acaba perto da linha de agora. */
    void paint(Rules play, double now, float vw, float tall, float speed) {
        float edge = g.tall() ? 14 : free ? 54 : 134;
        top = g.tall() ? 252 : 216; high = g.tall() ? Math.min(280, tall - 330) : 130;
        float x0 = edge, x1 = vw - edge, one = (high - 12) / (range[1] - range[0]), ahead = AHEAD / speed, k = (x1 - x0) / (ahead + PAST), here = x0 + PAST * k, thick = Math.max(6, Math.min(11, one * 1.6f));
        a.rect(x0 - 3, top - 3, x1 - x0 + 6, high + 6, 0xff1a100e);
        a.rect(x0 - 2, top - 2, x1 - x0 + 4, high + 4, 0xffba8648);
        a.rect(x0, top, x1 - x0, high, play.spOn ? 0xff132440 : 0xff241828);
        for (int t = (int) Math.ceil(range[0] / 2) * 2; t < range[1]; t += 2) a.rect(x0, y(t, one), x1 - x0, 1, 0x17f3deab);
        a.rect(x0, top, here - x0, high, 0x1affe9c0);
        a.rect(here - 1, top, 2, high, 0xbfffe9c0);
        if (play.breu > 0) a.rect(here + 26, top, x1 - here - 26, high, (int) (245 * Math.min(1, play.breu / 500f)) << 24 | 0x06040e);      // feitiço do duelo: só se vê a sílaba de agora
        shake = play.susto > 0 ? (float) Math.sin(now / 45) * 5 : 0;
        Sing s = sing;
        synchronized (s) {                                  // o microfone escreve noutra linha
            for (int i = 0; i < s.notes.length; i++) {
                Sing.Bit n = s.notes[i];
                if (n.end < now - PAST || n.ms > now + ahead) continue;
                boolean star = !free && (play.notes[i].flags & 2) != 0;
                float y = n.tall > 0 ? y(n.tall, one) : top + high / 2, h = n.tall > 0 ? thick : 40;       // falado: uma faixa larga, sem altura
                float l = here + (float) (n.ms + 7 - now) * k, r = here + (float) (n.end - 7 - now) * k;
                bar(l - 1, r + 1, y, h + 3, x0, x1, 0xcc0c0608);
                bar(l, r, y, h, x0, x1, n.st == 2 ? 0xff6a5a5c : n.tall == 0 ? 0x73c98a3a : star ? 0xff5f9fd8 : 0xffc98a3a);
                for (double[] b : n.lit) bar(Math.max(l, here + (float) (b[0] - now) * k), Math.min(r, here + (float) (b[1] - now) * k), y, h, x0, x1, play.spOn || star ? 0xffbfe9ff : 0xffffe27a);
                if (n.tall == 0 && r - l > 40 && l > x0) a.text("fale", l + 10, y, 13, Art.CREAM, -1, false, false);
            }
            float px = 0, py = 0;
            boolean was = false, good = false;
            double end = 0;
            for (int pass = 0; pass < 2; pass++) {          // o contorno escuro primeiro, inteiro; depois a linha
                was = false;
                for (double[] p : s.trail) {
                    float x = here + (float) (p[0] - now) * k;
                    if (Double.isNaN(p[1]) || x < x0) { was = false; continue; }
                    if (was && x - px < 2) continue;        // uma leitura por ponto da tela basta
                    float y = y((float) p[1], one);
                    good = p[2] > 0;
                    if (was && Math.abs(y - py) < 6 * one) a.line(px - 0.6f, py, x + 0.6f, y, pass == 0 ? 5.4f : 2.8f, pass == 0 ? 0xff140806 : good ? 0xfffffbe8 : 0xffff8a5a);
                    px = x; py = y; was = true; end = p[0];
                }
            }
            if (was && s.heard() - end < 60) { a.glow(px, py, good ? 20 : 12, good ? 0xffc85a : 0xff7850, 0.8f); a.circle(px, py, 3.4f, 0xffffffff); }
        }
    }
    private float shake;                                    // o susto do Lobisomem
    private float y(float tall, float one) { return shake + top + high - 6 - (Math.max(range[0], Math.min(range[1], tall)) - range[0]) * one; }
    private void bar(float l, float r, float y, float h, float x0, float x1, int color) {
        l = Math.max(x0, l); r = Math.min(x1, r);
        if (r > l) a.round(l, y - h / 2, r - l, h, Math.min(h / 2, (r - l) / 2), color);
    }

    /* ---------------------------------------------- a ficha, antes da música */

    void open() { g.go(Game.Screen.SING); }
    void draw(float vw) {
        final Library.Song s = g.song;
        float w = 500, x = vw / 2 - w / 2 + 20, in = w - 40, y = g.card(w, 306, "") + 66;
        String name = a.fit("Cantar: " + s.title, 20, in - 100);       // no meio, sem chegar ao X
        a.text(name, vw / 2, y - 32, a.shrink(new String[] {name}, 27, in - 100), Art.RED, 0, true, false);
        Studio.Item own = null;
        for (Studio.Item i : g.studio.list()) if (i.id.equals(s.id)) own = i;
        final Studio.Item it = own;
        if (s.melody == 0) {
            y = g.redo.text("Falta a melodia: o jogo escuta a gravação e marca a altura de cada sílaba. É um rascunho, e pode errar uma ou outra. Suas notas e recordes ficam como estão.", x, y, in, 14.5f, Art.INK) + 12;
            final Queue.Step ask = g.queue.tune(s.id);
            boolean run = ask != null && !ask.over();
            g.redo.text(ask == null ? "" : run ? g.queue.turn(ask) : ask.end, x, y, in, 14.5f, Art.RED);
            y = (Art.H - 306) / 2 + 246;
            if (run) g.button("Parar", x, y, 150, 42, false, false, () -> g.queue.stop(ask));
            if (!run && it != null) g.button("Escutar a voz", x, y - 2, in, 46, true, true, () -> g.queue.ask(Queue.TUNE, it, ""));
            g.close(x + in + 6, (Art.H - 306) / 2 + 12, this::back);
            return;
        }
        String ms = late(), out = mic.out();
        y = g.redo.text("Cada faixa é uma sílaba: mais alta, mais aguda. O risco é a sua voz, e a faixa acende quando você acerta. Qualquer oitava vale.", x, y, in, 14.5f, Art.INK) + 6;
        y = g.redo.text(out.startsWith(TunerScreen.BLUETOOTH) ? "Fone Bluetooth atrasa, e o atraso varia. Com fio é melhor." : phones(out) ? "Fone com fio: é o melhor para cantar." : "Use fone com fio, se tiver: sem fone, a música entra no microfone.", x, y, in, 14.5f, Art.RED) + 6;
        y = g.redo.text("Atraso da voz: " + (ms.isEmpty() ? "falta medir, leva dez segundos" : ms + " ms, já descontado") + ". Só karaokê: sem microfone nem pontos.", x, y, in, 14.5f, Art.INK) + 6;
        long best = g.sung(s);
        g.redo.text((best > 0 ? String.format(java.util.Locale.GERMANY, "No %s, seu recorde cantando é %,d. ", g.level(), best) : "") + "O microfone só ouve durante a música. Nada é gravado nem sai do aparelho.", x, y, in, 12.5f, 0xcc2a1510);
        y = (Art.H - 306) / 2 + 246;
        if (s.voice != null) g.button("Segunda voz quando afinar: " + (second() ? "ligada" : "desligada"), x, y - 44, in, 36, false, false, () -> g.host.save("coro", second() ? "0" : "1"));
        g.button(ms.isEmpty() ? "Acertar o atraso" : "Medir de novo", x, y, 140, 42, false, false, () -> g.tuner.open(Game.Screen.SING));
        g.button("Só karaokê", x + 148, y, 116, 42, false, false, () -> start(true));
        g.button("Começar a cantar", x + 272, y - 2, in - 272, 46, true, true, () -> start(false));
        g.close(x + in + 6, (Art.H - 306) / 2 + 12, this::back);
    }
    private void start(boolean alone) { free = alone; g.begin(true); }
    void back() { g.go(Game.Screen.SONGS); }
}
