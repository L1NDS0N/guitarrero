package br.guitarrero;

import java.io.IOException;
import java.util.List;

/** Notas de cada música do Estúdio: o botão Atualizar música, que faz numa escuta só o que faltar (notas, acordes e volume), a volta às notas de antes e a troca pelo mapa do outro gerador. Nada disso apaga recorde: cada mapa guarda os seus. É web/js/redo.js. */
final class Redo {
    private static final String[] HARD = {"Fácil", "Médio", "Difícil", "Expert"};
    private final Game g;
    Studio.Item of;                                         // música do cartão aberto; null: fechado
    private boolean ask;                                    // o que fazer com as notas que a pessoa editou?
    private volatile String said = "";

    Redo(Game g) { this.g = g; }

    void open(Studio.Item x) { of = x; ask = false; said = ""; }
    static final String WAIT = "Esta música está na fila. Espere acabar, ou tire da fila.";
    /** Esta música está sendo atualizada, ou vai ser. */
    boolean on(Studio.Item x) { return g.queue.of(x.id) != null; }
    boolean busy() { return of != null && on(of); }
    /** Acabou um trabalho da fila nesta música. */
    void tell(String id, String end) { Studio.Item x = of; if (x != null && x.id.equals(id)) said = end; }

    private static String gains(List<String> need) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < need.size(); i++) b.append(i == 0 ? "" : i == need.size() - 1 ? " e " : ", ").append(need.get(i).equals("notas") ? "notas melhores" : need.get(i).equals("acordes") ? "acordes mais certos" : "o seu instrumento mais alto na partida");
        return b.toString();
    }
    private void start(Studio.Item x, boolean mine) { ask = false; said = ""; g.queue.ask(Queue.NOTES, x, "", mine); }
    private void back(Studio.Item x) {
        try { g.studio.undo(x); said = "As notas de antes voltaram, com os recordes delas."; }
        catch (IOException e) { said = "Não deu para guardar. Nada mudou."; g.host.log("ERRO voltar " + e); }
        g.changed();
    }

    private void swap(Studio.Item x) {
        try { g.studio.twin(x); said = x.maker == 0 ? "Você está com o mapa de sempre." : "Você está com o mapa da IA."; }
        catch (IOException e) { said = "Não deu para guardar. Nada mudou."; g.host.log("ERRO trocar de mapa " + e); }
        g.changed();
    }

    void draw() {
        final Studio.Item s = of;
        float w = 440, x = g.width() / 2 - w / 2 + 20, in = w - 40, half = (in - 8) / 2, y = g.card(w, 300, s.title);
        final Queue.Step run = g.queue.of(s.id);
        final List<String> need = s.lacks();
        if (run != null) {
            text(g.queue.turn(run), x, y + 72, in, 16, Art.INK);
            g.a.rect(x, y + 98, in, 18, Art.INK); g.a.rect(x + 2, y + 100, in - 4, 14, 0xfff3deab); g.a.rect(x + 2, y + 100, (in - 4) * run.done, 14, Art.RED);
            text("Pode pedir outras músicas, tocar ou sair do jogo: a fila continua. Até acabar, a música toca como antes.", x, y + 142, in, 14, Art.INK);
            g.button("Ver a fila", x, y + 242, half, 40, false, false, () -> { of = null; g.queue.show(); });
            g.button("Fechar", x + half + 8, y + 242, half, 40, true, false, () -> of = null);
        } else if (ask) {
            float at = text("Você editou estas notas. Quer trocar pelas novas ou ficar com as suas?", x, y + 72, in, 16, Art.RED) + 8;
            text("Se trocar, as suas ficam guardadas para voltar, com os recordes delas." + (need.size() > 1 ? " Ficando com as suas, o jogo faz só o resto: " + gains(need.subList(1, need.size())) + "." : ""), x, at, in, 15, Art.INK);
            g.button("Trocar pelas novas", x, y + 242, half, 40, false, false, () -> start(s, true));
            g.button("Ficar com as minhas", x + half + 8, y + 242, half, 40, true, false, () -> { if (need.size() > 1) start(s, false); else ask = false; });
        } else {
            StringBuilder n = new StringBuilder();
            for (int i = 0; i < 4; i++) n.append(i == 0 ? "" : ", ").append(HARD[i]).append(' ').append(s.notes[i]);
            float at = text(s.empty() ? "Esta música está sem notas." : n.toString(), x, y + 66, in, 15, Art.INK);
            if (!said.isEmpty()) text(said, x, at + 6, in, 14, Art.RED);
            else if (!s.empty()) text(need.isEmpty() ? "Está em dia." : s.mine() && need.size() == 1 ? "Há notas novas para esta música, e você editou as de agora." : "Atualizar traz " + gains(need) + ". Seus recordes não se apagam.", x, at + 6, in, 14, Art.INK);
            if (!need.isEmpty()) g.button(s.empty() ? "Criar as notas" : "Atualizar música", x, y + 142, in, 40, true, false, () -> { if (s.mine()) { ask = true; said = ""; } else start(s, false); });
            if (!s.back.isEmpty()) g.button("Voltar às notas de antes", x, y + 190, in, 40, false, false, () -> back(s));
            boolean two = s.twin != null || s.curable();     // área de testes (#159)
            if (two) g.button(s.twin == null ? "Testar o mapa da IA" : s.maker == 0 ? "Usar o mapa da IA" : "Usar o mapa de sempre", x, y + 242, in / 2 - 10, 40, false, false, () -> { if (s.twin != null) swap(s); else { said = ""; g.queue.ask(Queue.TWIN, s, ""); } });
            g.button("Fechar", two ? x + in / 2 - 2 : x + in / 2 - 70, y + 242, two ? in / 2 + 2 : 140, 40, false, false, () -> of = null);
        }
    }
    float text(String t, float x, float y, float w, float size, int color) {       // quebra em quantas linhas precisar; devolve onde acaba
        StringBuilder l = new StringBuilder();
        for (String p : t.split(" ")) {
            if (l.length() > 0 && g.a.width(l + " " + p, size) > w) { g.a.text(l.toString(), x + w / 2, y, size, color, 0, false, false); y += size + 5; l.setLength(0); }
            l.append(l.length() > 0 ? " " : "").append(p);
        }
        g.a.text(l.toString(), x + w / 2, y, size, color, 0, false, false);
        return y + size + 5;
    }
}
