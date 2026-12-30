package br.guitarrero;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** Instrumentos: os que a pessoa marca uma vez, para todas as músicas que trouxer, e o cartão de cada música, para trocar, fazer o que falta ou cantar. É web/js/parts.js. */
final class Parts {
    private final Game g;
    private final List<Object[]> files = new ArrayList<>();        // arquivos escolhidos, esperando a primeira resposta
    private List<String> want = new ArrayList<>();
    private boolean pick;                                   // a escolha para as músicas novas está aberta
    Studio.Item of;                                         // música do cartão aberto; null: fechado
    private Library.Song house;                             // ou esta, que é do jogo
    private String ask;                                     // o que falta, esperando o sim
    private volatile String said = "";

    Parts(Game g) { this.g = g; }
    synchronized boolean asking() { return !files.isEmpty(); }
    boolean open() { return of != null || house != null || pick || asking(); }
    void open(Studio.Item x) { of = x; house = null; ask = null; said = ""; }
    void open(Library.Song s) { ask = null; said = ""; house = g.lib.mine(s) ? null : s; of = house == null ? g.studio.find(s.id) : null; }
    /** Não deu para trocar pelos cartões da escolha: abre com o porquê. */
    boolean snag(Studio.Item x) { if (said.isEmpty()) return false; of = x; house = null; ask = null; return true; }
    /** Volta um passo: desiste dos arquivos, da pergunta ou do cartão. */
    synchronized void back() { if (!files.isEmpty() || pick) { drop(); pick = false; } else if (ask != null) ask = null; else shut(); }
    void shut() { of = null; house = null; ask = null; }
    private void drop() { for (Object[] f : files) if (f[0] != null) ((File) f[0]).delete(); files.clear(); }

    /** Os marcados para as músicas novas. Nunca vazio: sem escolha, guitarra. */
    List<String> picks() {
        List<String> l = new ArrayList<>();
        for (String k : Studio.MAPS) if (("," + g.host.load("partes", "") + ",").contains("," + k + ",")) l.add(k);
        if (l.isEmpty()) l.add(Studio.PARTS[0]);
        return l;
    }
    void pick() { synchronized (this) { want = picks(); pick = true; } g.first(); }
    /** Um arquivo escolhido chegou, fora do laço. Só na primeira vez pergunta. */
    synchronized void arrive(File copy, String file, String title, String artist) {
        if (!g.host.load("partes", "").isEmpty()) { g.bring(copy, file, title, artist, null, picks()); return; }
        if (files.isEmpty()) want = picks();
        files.add(new Object[] {copy, file, title, artist});
    }
    private synchronized void go() {
        if (want.isEmpty()) return;
        g.host.save("partes", String.join(",", want));
        List<Object[]> all = new ArrayList<>(files);
        files.clear(); pick = false;
        for (Object[] f : all) g.bring((File) f[0], (String) f[1], (String) f[2], (String) f[3], null, new ArrayList<>(want));
        if (!all.isEmpty()) g.queue.show();
    }
    private synchronized void flip(String k) {
        List<String> now = new ArrayList<>();
        for (String p : Studio.MAPS) if (want.contains(p) != p.equals(k)) now.add(p);       // sempre na ordem da lista
        want = now;
    }

    private void make(Studio.Item x, String k) { said = ""; ask = null; g.queue.ask(Queue.PART, x, k); }
    /** Acabou um trabalho da fila nesta música. */
    void tell(String id, String end) { Studio.Item x = of; if (x != null && x.id.equals(id)) said = end; }
    void use(Studio.Item x, String k) {
        if (g.redo.on(x)) { said = Redo.WAIT; return; }     // as que estão saindo são do instrumento de agora
        try { g.studio.use(x, k); said = ""; } catch (IOException e) { said = "Não deu para guardar. Nada mudou."; g.host.log("ERRO instrumento " + e); }
        g.changed();
    }
    /** Escolher um que está pronto, na lista das músicas, já vale e fecha; no Estúdio o cartão continua, com o resto a pedir. */
    private void take(String k) {
        if (house != null) g.turn(house, k); else use(of, k);
        if (g.screen == Game.Screen.SONGS && said.isEmpty()) shut();
    }

    void draw() {
        float w = 440, x = g.width() / 2 - w / 2 + 20, in = w - 40, half = (in - 8) / 2;
        int n;
        synchronized (this) { n = files.size(); }
        if (n > 0 || pick) {
            float y = g.card(w, 300, "Quais instrumentos você quer tocar?");
            for (int i = 0; i < Studio.MAPS.size(); i++) {
                String k = Studio.MAPS.get(i);
                boolean on = want.contains(k);
                g.button((on ? "Sim: " : "Não: ") + Studio.PART_NAME[i], x + i % 2 * (half + 8), y + 64 + i / 2 * 48, half, 42, on, false, () -> flip(k));
            }
            g.redo.text(want.isEmpty() ? "Marque pelo menos um." : "Vale para todas as músicas que você trouxer. Outro instrumento se acrescenta depois, em cada música, e a voz para cantar vem sempre junto.", x, y + 176, in, 14, Art.INK);
            g.button("Cancelar", x, y + 240, half, 42, false, false, this::back);
            g.button(n > 0 ? "Escutar" : "Guardar", x + half + 8, y + 240, half, 42, true, true, this::go);
            return;
        }
        final Studio.Item s = of;
        final Library.Song h = house;
        float y = g.card(w, 300, s != null ? s.title : h.title, w - 130);
        g.a.text("Toque no instrumento que você quer tocar", g.width() / 2, y + 53, 13, Art.INK, 0, false, false);
        final List<String> all = new ArrayList<>();
        if (s != null && s.part.equals("voz")) all.add("velha");       // notas de voz de versão antiga, em uso
        for (String k : Studio.MAPS) if (s != null || h.parts.containsKey(k)) all.add(k);
        Library.Song song = h;
        if (s != null) for (Library.Song q : g.lib.songs) if (q.id.equals(s.id)) song = q;
        final Library.Song sung = song;
        final boolean mute = s != null && s.melody == 0 && s.quiet.contains("voz");
        if (g.canto != null && sung != null && (mute || g.canto.can(sung))) all.add("voz");
        for (int i = 0; i < all.size(); i++) {
            final String k = all.get(i);
            final float bx = x + i % 2 * (half + 8), by = y + 66 + i / 2 * 46;
            if (k.equals("velha")) { g.button("Voz (notas antigas)", bx, by, half, 42, true, false, () -> { }); continue; }
            if (k.equals("voz")) { if (mute) faint("Cantar: quase não há voz", bx, by, half); else g.button("Cantar", bx, by, half, 42, false, false, () -> { shut(); g.song = sung; g.canto.open(); }); continue; }
            final boolean has = s == null || s.has(k), on = s == null ? h.playing().equals(k) : k.equals(s.part);
            if (!has && s.quiet.contains(k)) { faint(Studio.name(k) + ": quase não toca", bx, by, half); continue; }
            final Queue.Step run = has ? null : g.queue.of(s.id, k);
            int[] notes = !has ? null : s == null ? h.parts.get(k) : on ? s.notes : s.others.get(k).notes;
            String t = has ? Studio.name(k) + ": " + notes[3] + " no Expert" : run != null ? Studio.name(k) + (run.state == Queue.RUN ? ": " + Math.round(run.done * 100) + "%" : ": na fila") : "Fazer " + Studio.name(k).toLowerCase();
            g.button(t, bx, by, half, 42, on || k.equals(ask), false, () -> { if (run != null) { shut(); g.look(); } else if (!has) { ask = k; said = ""; } else if (!on) take(k); });
        }
        g.close(x + in + 8, y + 6, this::shut);
        if (ask != null && s != null) {
            final String k = ask;
            boolean fast = !s.split.isEmpty() && (!k.equals("teclado") || s.split.contains(k));
            g.redo.text("Fazer as notas de " + Studio.name(k).toLowerCase() + "? " + (fast ? "O jogo já separou esta música, então é rápido." : "O jogo escuta a música inteira outra vez, e isso demora alguns minutos.") + " Dá para jogar enquanto isso.", x, y + 204, in, 13, Art.RED);
            g.button("Agora não", x, y + 241, half, 42, false, false, () -> ask = null);
            g.button("Fazer", x + half + 8, y + 241, half, 42, true, true, () -> make(s, k));
            return;
        }
        String[] l = g.a.wrap(said, 13, in);
        for (int i = 0; i < Math.min(2, l.length); i++) g.a.text(l[i], g.width() / 2, y + 212 + i * 16, 13, Art.RED, 0, false, false);
        if (s != null) g.button("Ver a fila", x, y + 241, half, 42, false, false, () -> { shut(); g.look(); });
    }
    private void faint(String t, float x, float y, float w) { g.a.rect(x, y, w, 42, 0x1e14376e); g.a.text(g.a.fit(t, 14, w - 12), x + w / 2, y + 21, 14, 0xa02a1510, 0, false, false); }
}
