package br.guitarrero;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONException;

/** Cartão "Baixar para PS1", no Estúdio: quais músicas entram, o nome, o tamanho antes de montar e o andamento. É a tela #disco de web/js/main.js. */
final class DiscScreen {
    private static final int ROWS = 5;
    private final Game g;
    private final Burn.Place place;                         // null: não há onde guardar; o botão some
    boolean open;
    private final Map<String, Boolean> picked = new HashMap<>();
    private int page;
    private long free;
    private volatile boolean busy, stop, ready;
    private volatile float done;
    private volatile String said = "";

    DiscScreen(Game g, Burn.Place place) { this.g = g; this.place = place; if (place != null) new Thread(place::drop, "disco").start(); }      // sobra de um disco que o Android interrompeu
    boolean can() { return place != null; }
    void open() { open = true; if (!busy && !ready) { said = ""; free = place.free(); } }
    void close() { open = false; }
    void halt() { stop = true; }
    boolean busy() { return busy; }
    String said() { return said; }

    /** As da pessoa e depois as do jogo. O PS1 toca as quatro dificuldades: a que tem uma vazia não entra. */
    private List<Library.Song> all() {
        List<Library.Song> l = new ArrayList<>();
        for (int own = 1; own >= 0; own--) for (Library.Song s : g.lib.songs) {
            boolean full = (s.root != null) == (own == 1);
            for (int n : s.notes) full &= n > 0;
            if (full) l.add(s);
        }
        return l;
    }
    int mine() { int n = 0; for (Library.Song s : all()) if (s.root != null) n++; return n; }
    private boolean in(Library.Song s, boolean own) { Boolean b = picked.get(s.id); return b != null ? b : s.root != null || !own; }

    private String title() { String s = g.host.load("disco", "").trim(); return s.isEmpty() ? "Meu Guitarrêro" : s; }
    private void start(List<Library.Song> songs) {
        final String title = title();
        final Map<String, String> tabs = new HashMap<>(g.lib.categories);
        busy = true; stop = false; done = 0; said = "Preparando";
        final Job job = new Job("disco") {
            String title() { return title; }
            String text() { return stop ? "Parando..." : said + ": " + Math.round(done * 100) + "%"; }
            float done() { return done; }
            void stop() { stop = true; }
        };
        g.host.begin(job);
        Thread t = new Thread(() -> {                       // fora da fila das conversões: gasta pouca memória e pode levar minutos
            String end;
            try {
                end = "Disco pronto: " + Burn.make(g.lib, tabs, songs, title, g.host.decoder(), place, (v, what) -> { done = v; said = what; return !stop; });
                ready = true;
                g.host.log("DISCO " + songs.size() + " " + end);
            } catch (Transcriber.Refused e) { end = stop ? "Parado. Nada ficou guardado." : e.getMessage(); }
            catch (IOException e) { end = Burn.SPACE; g.host.log("ERRO disco " + e); }
            catch (OutOfMemoryError e) { end = "É grande demais para a memória deste aparelho."; }
            catch (RuntimeException e) { end = "O disco não ficou pronto. Tente de novo."; g.host.log("ERRO disco " + e); }
            said = end; busy = false;
            g.host.end(job, ready ? "Disco de PS1 pronto" : stop ? null : "O disco de PS1 não ficou pronto", end);
        }, "disco");
        t.setPriority(Thread.MIN_PRIORITY);                 // quem está tocando não sente
        t.start();
    }

    private static String clock(long ms) { return ms / 60000 + ":" + (ms / 1000 % 60 < 10 ? "0" : "") + ms / 1000 % 60; }
    private float text(String s, float x, float y, float size, float w, int ink) {
        for (String l : Intro.lines(g.a, s, size, w)) { g.a.text(l, x, y, size, ink, -1, false, false); y += size * 1.25f; }
        return y;
    }

    void draw() {
        boolean up = g.upright();                           // em pé, as contas ficam embaixo da lista
        float wide = up ? 396 : 580, x = g.width() / 2 - wide / 2, y = g.card(wide + 32, up ? 560 : 340, "Baixar para PS1"), lw = up ? wide : 290, rx = up ? x : x + 304, rw = up ? wide : 276, foot = y + (up ? 510 : 290), y1 = up ? y + 232 : y;
        if (busy || ready) {
            float at = text(said, x, y + 74, 16, wide, Art.INK);
            if (busy) {
                g.a.rect(x, at + 4, wide, 18, Art.INK); g.a.rect(x + 2, at + 6, wide - 4, 14, 0xfff3deab); g.a.rect(x + 2, at + 6, (wide - 4) * done, 14, Art.RED);
                text(stop ? "Parando..." : "Pode tocar ou usar outro aplicativo enquanto isso. Parar, ou fechar o jogo, não deixa nada para trás.", x, at + 48, 14, wide, Art.INK);
                g.button("Parar", x, foot, 180, 36, false, false, () -> stop = true);
            } else {
                text("Descompacte e abra o arquivo .cue no emulador. O .zip pode ir para o computador ou para o cartão do aparelho de jogos.", x, at + 8, 14, wide, Art.INK);
                g.button("Montar outro disco", x, foot, 180, 36, false, false, () -> { ready = false; open(); });
            }
            g.button("Fechar", rx + rw - 140, foot, 140, 36, false, false, this::close);
            return;
        }
        List<Library.Song> all = all(), in = new ArrayList<>();
        final boolean own = !all.isEmpty() && all.get(0).root != null;
        for (Library.Song s : all) if (in(s, own)) in.add(s);
        int pages = Math.max(1, (all.size() + ROWS - 1) / ROWS);
        page = Math.min(page, pages - 1);
        for (int i = page * ROWS; i < Math.min(all.size(), (page + 1) * ROWS); i++) {
            final Library.Song s = all.get(i);
            final boolean on = in(s, own);
            float ry = y + 56 + (i - page * ROWS) * 37, my = ry + 16.5f;
            g.button(null, x, ry, lw, 33, false, false, () -> { picked.put(s.id, !on); said = ""; });
            g.a.rect(x + 9, my - 8, 16, 16, Art.INK); g.a.rect(x + 11, my - 6, 12, 12, 0xfff3deab);
            if (on) { g.a.line(x + 12, my, x + 16, my + 4, 3, Art.RED); g.a.line(x + 16, my + 4, x + 23, my - 6, 3, Art.RED); }
            String far = (s.root == null ? "do jogo, " : "") + clock(s.length - s.lead);
            g.a.text(g.a.fit(s.title, 15.5f, lw - 50 - g.a.width(far, 12)), x + 34, my, 15.5f, Art.INK, -1, false, false);
            g.a.text(far, x + lw - 8, my, 12, Art.INK, 1, false, false);
        }
        if (pages > 1) {
            g.button("<", x, y + 243, 44, 32, false, false, () -> page = Math.max(0, page - 1));
            g.a.text(page + 1 + " de " + pages, x + lw / 2, y + 259, 13, Art.INK, 0, false, false);
            g.button(">", x + lw - 44, y + 243, 44, 32, false, false, () -> page = Math.min(pages - 1, page + 1));
        }
        g.button(g.a.fit("Nome: " + title(), 14.5f, rw - 16), rx, y1 + 56, rw, 33, false, false, () -> g.host.ask("Nome do disco", title(), 31, v -> g.host.save("disco", v.trim())));
        float at = text("O jogo de PlayStation com as suas músicas dentro, num disco feito aqui neste aparelho.", rx, y1 + 108, 13.5f, rw, Art.INK) + 6;
        long[] sum = Burn.measure(in);
        boolean over = sum[0] > Disc.MAX_MS || in.size() > Disc.MAX_SONGS, room = sum[1] < free;
        at = text(in.isEmpty() ? "Escolha pelo menos uma música." : (in.size() == 1 ? "1 música" : in.size() + " músicas") + ", " + clock(sum[0]) + " de som, cerca de " + Math.round(sum[1] / 1e6) + " MB.", rx, at, 15, rw, Art.INK) + 4;
        String bad = !said.isEmpty() ? said : in.isEmpty() ? "" : over ? "Passou do limite: " + Disc.MAX_SONGS + " músicas ou " + Disc.MAX_MS / 60000 + " minutos."
            : free == 0 ? "O armazenamento deste aparelho não está disponível agora. Confira o cartão de memória e abra esta tela de novo."
            : !room ? "Não cabe: há " + Math.round(free / 1e6) + " MB livres neste aparelho." : sum[0] > Disc.CDR_MS ? "Passa de 74 minutos: roda em emulador, mas não cabe num CD gravado." : "";
        text(bad, rx, at, 13.5f, rw, Art.RED);
        g.button("Fechar", x, foot, 140, 36, false, false, this::close);
        if (!in.isEmpty() && !over && room) g.button("Montar o disco", up ? x + 148 : rx, foot, up ? rw - 148 : rw, 36, true, true, () -> start(in));
    }
}
