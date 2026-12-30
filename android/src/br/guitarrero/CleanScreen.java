package br.guitarrero;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Tela "Espaço e limpeza", em Opções e em Minhas músicas. Nada some sem a pergunta, nem com partida, conversão ou envio andando. Igual a web/js/clean.js; o que pode sumir está em Clean. */
final class CleanScreen {
    private static final int ROWS = 4;
    private interface Go { void go() throws IOException; }
    private static final class Ask { String title, text, yes, no = "Deixar como está", done; Go go; }

    private final Game g;
    private final Art a;
    private Game.Screen from = Game.Screen.MENU;
    private List<Studio.Item> songs = new ArrayList<>();            // as maiores primeiro
    private final Map<Studio.Item, Long> size = new HashMap<>();
    private final Set<Studio.Item> marked = new HashSet<>();
    private long nets, temp, data;
    private Ask ask;
    private int page;
    private String said = "";

    CleanScreen(Game g, Art a) { this.g = g; this.a = a; }

    void open() { from = g.screen; marked.clear(); ask = null; page = 0; said = ""; measure(); g.go(Game.Screen.SPACE); }
    void back() { if (ask != null) { ask = null; g.go(Game.Screen.SPACE); } else g.go(from); }

    private void measure() {
        File cache = g.lib.files.cache(), conta = g.host.vault();
        songs = g.studio.list(); size.clear();
        for (Studio.Item x : songs) size.put(x, Clean.size(g.studio.files(x)));
        java.util.Collections.sort(songs, (x, y) -> Long.compare(size.get(y), size.get(x)));
        marked.retainAll(songs);
        nets = Clean.size(Clean.nets(g.host.ears())); temp = Clean.size(rest());
        data = Clean.weigh(g.host.all()) + Clean.size(Clean.lyrics(cache)) + (conta == null ? 0 : conta.length());
    }
    private long sum(Iterable<Studio.Item> l) { long n = 0; for (Studio.Item x : l) n += size.get(x); return n; }

    /* ---------------------------------------------- perguntas */

    private void question(Ask q) { said = g.busy(); g.clicks.say(said.isEmpty() ? "pergunta" : "nao"); if (said.isEmpty()) { ask = q; g.go(Game.Screen.SPACE); g.first(); } }
    private Ask make(String title, String text, String yes, String done, Go go) { Ask q = new Ask(); q.title = title; q.text = text; q.yes = yes; q.done = done; q.go = go; return q; }
    private void yes() {
        Ask q = ask;
        ask = null;
        said = g.busy();                                    // de novo: algo pode ter começado com a pergunta aberta
        if (said.isEmpty()) try { q.go.go(); said = q.done; g.clicks.say("certo"); }
        catch (IOException e) { g.clicks.say("erro"); said = "Não deu para apagar. O que ficou continua na lista."; g.host.log("ERRO limpeza " + e); }
        if (g.screen != Game.Screen.SPACE) return;          // foi para Meu progresso
        measure();
        g.go(Game.Screen.SPACE);
    }
    private void wipe(List<File> l) throws IOException { if (!Clean.wipe(l)) throw new IOException("sobrou arquivo"); }

    private void songs() {
        final List<Studio.Item> l = new ArrayList<>();
        for (Studio.Item x : songs) if (marked.contains(x)) l.add(x);
        int n = l.size();
        String total = Clean.size(sum(l));
        question(make(n == 1 ? "Apagar " + l.get(0).title + "?" : "Apagar " + n + " músicas?",
            (n > 1 ? Clean.names(l) + ". " : "") + "Somem deste aparelho o som, as notas e os recordes " + (n == 1 ? "dela" : "delas") + ". Não dá para desfazer.", "Apagar, " + total, (n == 1 ? "1 música apagada, " : n + " músicas apagadas, ") + total + " livres.", () -> {
                g.studio.remove(l);
                g.changed();
                List<String> keys = new ArrayList<>();
                List<String> ids = new ArrayList<>();
                for (Studio.Item x : l) { ids.add(x.id); keys.addAll(Clean.records(g.host.all(), x.id)); Lyrics.kept(g.lib.files.cache(), x.id).delete(); }
                g.host.drop(keys);
                g.records.forget(ids);
            }));
    }
    private void nets() {
        question(make("Apagar o separador de instrumentos?", "Ele é baixado de novo, com internet, na próxima música que você trouxer ou refizer. As notas prontas ficam.", "Apagar, " + Clean.size(nets), "Separador apagado.", () -> wipe(Clean.nets(g.host.ears()))));
    }
    private List<File> rest() { List<File> l = Clean.temp(g.lib.files.cache(), g.host.ears(), g.lib.songs); l.addAll(g.queue.files()); return l; }
    private void temp() {
        question(make("Limpar os provisórios?", "Some o que sobrou de um envio interrompido, de uma atualização de um download pela metade ou de uma música que não entrou. Músicas e recordes ficam.", "Limpar, " + Clean.size(temp), "Provisórios apagados.",
            () -> wipe(rest())));
    }
    private void records() {
        Ask q;
        if (g.cloud != null && g.cloud.on()) {              // a junção fica com o maior recorde: apagado só aqui, ele voltaria
            q = make("Sua conta guarda os recordes", "Apagados só aqui, eles voltariam sozinhos. Em Meu progresso, use Apagar conta, ou Desligar este aparelho se quiser que eles continuem nos outros. Depois volte aqui.", "Abrir Meu progresso", "", g::account);
            q.no = "Voltar";
        } else q = make("Apagar todos os recordes?", "Somem os pontos, as estrelas e as marcas da turma de todas as músicas neste aparelho. Músicas, campanha, opções e nome ficam, e o ranking da internet não muda. Não dá para desfazer.", "Apagar os recordes", "Recordes apagados.",
            () -> { g.host.drop(Clean.records(g.host.all(), null)); g.records.forget(null); if (g.cloud != null) g.cloud.forget(); });
        question(q);
    }
    private void options() {
        question(make("Voltar as opções ao padrão?", "As Opções, a dificuldade, as cordas, a velocidade, o atraso do som e os ajustes da voz voltam ao que eram no começo. Músicas, recordes, nome, rosto e controle ficam."
            + (g.cloud != null && g.cloud.on() ? " Com a conta ligada, os seus outros aparelhos mudam também." : ""), "Voltar ao padrão", "Opções como no começo.", () -> { for (String[] o : Clean.BASE) g.host.save(o[0], o[1]); g.host.drop(Clean.PLACES); g.host.detail(-1); g.settle(); g.bells.reset(); }));
    }

    /* ---------------------------------------------- tela */

    void draw(float vw) {
        if (ask != null) {
            float w = Math.min(480, vw - 12), x = vw / 2 - w / 2 + 20, in = w - 40, half = (in - 8) / 2, y = g.card(w, 230, ask.title);
            g.redo.text(ask.text, x, y + 70, in, 15.5f, Art.INK);
            g.button(ask.no, x, y + 172, half, 40, false, false, this::back);
            g.button(ask.yes, x + half + 8, y + 172, half, 40, true, true, this::yes);
            return;
        }
        boolean up = g.upright();                           // em pé, uma folha embaixo da outra
        float ox = Math.max(12, (vw - 720) / 2), full = vw - ox * 2, lw = up ? full : full * 0.54f, rx = up ? ox : ox + lw + 10, rw = up ? full : full - lw - 10, top = up ? -150 : 0, y0 = top + 54, h = 298, y1 = up ? y0 + h + 10 : y0, x = ox + 14, w = lw - 28, half = (w - 6) / 2;
        a.text("Espaço e limpeza", ox + 6, top + 28, 28, Art.CREAM, -1, true, true);
        g.close(ox + full, top + 6, true, this::back);
        a.paper(ox, y0, lw, h);
        int pages = Math.max(1, (songs.size() + ROWS - 1) / ROWS), got = 0;
        page = Math.min(page, pages - 1);
        for (Studio.Item s : songs) if (Clean.received(s)) got++;
        for (int i = page * ROWS; i < Math.min(songs.size(), (page + 1) * ROWS); i++) {
            final Studio.Item s = songs.get(i);
            float y = y0 + 14 + (i - page * ROWS) * 41;
            boolean on = marked.contains(s);
            int ink = on ? Art.CREAM : Art.INK;
            g.button(null, x, y, w, 37, on, false, () -> { if (!marked.remove(s)) marked.add(s); });
            a.rect(x + 9, y + 9.5f, 18, 18, ink); a.rect(x + 11, y + 11.5f, 14, 14, on ? Art.RED : 0xfff3deab);
            if (on) a.rect(x + 14, y + 14.5f, 8, 8, ink);
            a.text(a.fit(s.title, 15.5f, w - 45), x + 36, y + 12, 15.5f, ink, -1, false, false);
            a.text((Clean.received(s) ? "Recebida, " : "") + Clean.size(size.get(s)), x + 36, y + 28, 11.5f, ink, -1, false, false);
        }
        if (songs.isEmpty()) a.text("Nenhuma música sua neste aparelho.", ox + lw / 2, y0 + 90, 14.5f, Art.INK, 0, false, false);
        else {
            boolean all = marked.size() == songs.size();
            if (got > 0) g.button("Só as recebidas (" + got + ")", x, y0 + 180, half, 32, false, false, () -> { marked.clear(); for (Studio.Item s : songs) if (Clean.received(s)) marked.add(s); });
            g.button(all ? "Desmarcar todas" : "Marcar todas", got > 0 ? x + half + 6 : x, y0 + 180, got > 0 ? half : w, 32, false, false, () -> { marked.clear(); if (!all) marked.addAll(songs); });
            int n = marked.size();
            if (n > 0) g.button("Apagar " + (n == 1 ? "1 música, " : n + " músicas, ") + Clean.size(sum(marked)), x, y0 + h - 46, w, 34, true, true, this::songs);
            else a.text("Toque nas que quer apagar.", ox + lw / 2, y0 + h - 29, 14, Art.INK, 0, false, false);
        }
        if (pages > 1) {
            g.button("<", x, y0 + 217, 44, 30, false, false, () -> page = Math.max(0, page - 1));
            a.text(page + 1 + " de " + pages, ox + lw / 2, y0 + 232, 13, Art.INK, 0, false, false);
            g.button(">", x + w - 44, y0 + 217, 44, 30, false, false, () -> page = Math.min(pages - 1, page + 1));
        }

        a.paper(rx, y1, rw, h);
        float px = rx + 16, pw = rw - 32, two = (pw - 6) / 2;
        row("Músicas", sum(songs), null, px, y1 + 14, pw, null);
        row("Separador de instrumentos", nets, "Apagar", px, y1 + 58, pw, this::nets);
        row("Provisórios", temp, "Limpar", px, y1 + 102, pw, this::temp);
        row("Dados do jogo", data, null, px, y1 + 146, pw, null);
        g.button("Apagar recordes", px, y1 + 192, two, 36, false, false, this::records);
        g.button("Opções ao padrão", px + two + 6, y1 + 192, two, 36, false, false, this::options);
        g.redo.text(said, px, y1 + 248, pw, 12.5f, 0xff7a1f12);
    }
    private void row(String name, long n, String act, float x, float y, float w, Runnable go) {
        a.text(a.fit(name, 14.5f, act == null || n == 0 ? w : w - 78), x, y + 12, 14.5f, Art.INK, -1, false, false);
        a.text(Clean.size(n), x, y + 29, 12.5f, 0xcc2a1510, -1, false, false);
        if (act != null && n > 0) g.button(act, x + w - 74, y + 3, 74, 34, false, false, go);
    }
}
