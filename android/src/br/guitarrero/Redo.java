package br.guitarrero;

import java.io.IOException;

/** Notas de uma música do Estúdio: refazer com o gerador de agora, no instrumento que a pessoa escolher, e voltar às de antes. Avisa dos recordes antes de agir. É web/js/redo.js. */
final class Redo {
    private static final String[] HARD = {"Fácil", "Médio", "Difícil", "Expert"};
    private final Game g;
    Studio.Item of;                                         // música do cartão aberto; null: fechado
    private int ask;                                        // 0 nada, 1 refazer, 2 voltar
    private String part = Studio.PARTS[0];                  // o instrumento escolhido para refazer
    private volatile Studio.Item run;                       // a que está sendo refeita; uma por vez
    private static final int NOTES = 0, CHORDS = 1, SOUND = 2;
    private volatile int kind;                              // o que se refaz: as notas, só os acordes, ou só a faixa do instrumento (Lift)
    /** O instrumento, como se diz que ele vai tocar. */
    private static String louder(String part) { return new String[] {"a guitarra mais alta", "o baixo mais alto", "a bateria mais alta", "o teclado mais alto", "a voz mais alta"}[java.util.Arrays.asList(Studio.PARTS).indexOf(part)]; }
    private volatile boolean stop;
    private volatile float done;
    private volatile String said = "";

    Redo(Game g) { this.g = g; }

    void open(Studio.Item x) { of = x; ask = 0; if (run == null) said = ""; }
    static final String WAIT = "Espere as notas novas ficarem prontas.";
    boolean on(Studio.Item x) { return run == x; }
    boolean busy() { return run != null; }

    private String what() { return kind == CHORDS ? "Acertando os acordes" : kind == SOUND ? "Separando os instrumentos" : "Refazendo as notas"; }
    private void start(Studio.Item x, String part) { start(x, part, NOTES); }
    private void start(Studio.Item x, String part, int what) {
        ask = 0;
        if (run != null) { said = "Espere acabar a que está sendo refeita."; return; }
        kind = what; run = x; stop = false; done = 0; said = "";
        final Job job = new Job("notas " + x.id) {
            String title() { return x.title; }
            String text() { return stop ? "Parando..." : what() + ": " + Math.round(done * 100) + "%"; }
            float done() { return done; }
            void stop() { stop = true; }
        };
        g.host.begin(job);
        g.queue(() -> {
            String end, kept = what == CHORDS ? "Os acordes continuam os de antes." : what == SOUND ? "A música toca como antes." : "As notas continuam as de antes.";
            boolean good = false;
            try {
                if (what == SOUND) {
                    g.studio.redoLift(x, g.host.decoder(), v -> { done = v; return !stop; });
                    end = "Pronto: na partida você ouve " + louder(x.part) + ".";
                } else if (what == CHORDS) {
                    g.studio.redoChords(x, g.host.decoder(), v -> { done = v; return !stop; });
                    end = "Acordes novos prontos. As notas e os recordes são os mesmos.";
                } else {
                    boolean fresh = !part.equals(x.part) && !x.has(part);
                    if (fresh) g.studio.addPart(x, part, g.host.decoder(), (v, w) -> { done = v; return !stop; });
                    if (!part.equals(x.part)) g.studio.use(x, part);
                    if (!fresh) g.studio.redo(x, g.host.decoder(), v -> { done = v; return !stop; });
                    end = "Notas novas prontas. Você está tocando " + Studio.name(part).toLowerCase() + ".";
                }
                good = true;
                g.host.log((what == CHORDS ? "ACORDES " : what == SOUND ? "FAIXA " : "REFEITA ") + x.id + " " + x.notes[0] + " " + x.notes[3] + " " + x.rev);
            } catch (Transcriber.Refused e) { end = stop ? "Parado. " + kept : e.getMessage(); }
            catch (IOException e) { end = "Não deu para guardar. " + kept; g.host.log("ERRO refazer " + e); }
            catch (OutOfMemoryError e) { end = "É grande demais para a memória deste aparelho."; }
            catch (RuntimeException e) { end = "A conversão falhou. " + kept; g.host.log("ERRO refazer " + e); }
            boolean gone = !g.studio.mine(x.id);            // apagada no meio: não há o que contar
            said = gone ? "" : end;
            if (!gone && !g.studio.busy) g.studio.status = x.title + ": " + end;
            g.changed();
            run = null;
            g.host.end(job, gone || stop && !good ? null : good ? what == CHORDS ? "Acordes novos prontos" : what == SOUND ? "Instrumento mais alto pronto" : "Notas novas prontas" : what == CHORDS ? "Os acordes não foram acertados" : what == SOUND ? "O instrumento não foi separado" : "As notas não foram refeitas", good ? x.title : x.title + ": " + end);
        });
    }
    private void back(Studio.Item x) {
        ask = 0;
        try { g.studio.undo(x); said = "As notas de antes voltaram."; }
        catch (IOException e) { said = "Não deu para guardar. Nada mudou."; g.host.log("ERRO voltar " + e); }
        g.changed();
    }

    void draw() {
        final Studio.Item s = of;
        float w = 440, x = g.width() / 2 - w / 2 + 20, in = w - 40, half = (in - 8) / 2, y = g.card(w, 300, s.title);
        if (run == s) {
            text(what(), x, y + 72, in, 16, Art.INK);
            g.a.rect(x, y + 98, in, 18, Art.INK); g.a.rect(x + 2, y + 100, in - 4, 14, 0xfff3deab); g.a.rect(x + 2, y + 100, (in - 4) * done, 14, Art.RED);
            text(stop ? "Parando..." : "Pode voltar ao menu ou tocar enquanto isso. Se o jogo fechar, " + (kind == NOTES ? "ficam as notas de antes." : kind == CHORDS ? "ficam os acordes de antes." : "a música toca como antes."), x, y + 142, in, 14, Art.INK);
            g.button("Parar", x, y + 242, half, 40, false, false, () -> stop = true);
            g.button("Fechar", x + half + 8, y + 242, half, 40, true, false, () -> of = null);
        } else if (ask != 0) {
            final boolean redo = ask == 1;
            final boolean fresh = redo && !part.equals(s.part) && !s.has(part);
            float at = y + 68;
            if (redo) {
                at = text("Qual instrumento você quer tocar?", x, y + 62, in, 15, Art.INK);
                float w1 = (in - 4 * 6) / 5;
                for (int i = 0; i < Studio.PARTS.length; i++) { final String k = Studio.PARTS[i]; g.button(Studio.PART_NAME[i], x + i * (w1 + 6), y + 76, w1, 36, k.equals(part), false, () -> part = k); }
                at = y + 132;
            }
            if (!fresh) at = text(redo ? "Os recordes deste instrumento nesta música serão apagados: com outras notas, os pontos não se comparam." : "Os recordes desta música serão apagados: com outras notas, os pontos não se comparam.", x, at, in, 14.5f, Art.RED) + 6;
            text(fresh ? "O jogo escuta a música e escreve as notas deste instrumento. As de agora e os recordes delas ficam guardados: dá para trocar quando quiser."
                : redo ? "O jogo escuta a música de novo. Os acordes que você corrigiu, a letra e as batidas que acertou ficam. As notas de agora ficam guardadas para voltar." : "As notas de antes voltam, com os acordes, a letra e as batidas de então, e as de agora ficam guardadas no lugar delas.", x, at, in, 14, Art.INK);
            g.button("Deixar como está", x, y + 242, half, 40, false, false, () -> ask = 0);
            g.button(fresh ? "Fazer as notas" : redo ? "Refazer e zerar recordes" : "Voltar e zerar recordes", x + half + 8, y + 242, half, 40, true, false, () -> { if (redo) start(s, part); else back(s); });
        } else {
            StringBuilder n = new StringBuilder();
            for (int i = 0; i < 4; i++) n.append(i == 0 ? "" : ", ").append(HARD[i]).append(' ').append(s.notes[i]);
            float at = text(s.empty() ? "Esta música está sem notas." : n.toString(), x, y + 66, in, 15, Art.INK);
            if (!said.isEmpty()) text(said, x, at + 10, in, 14, Art.RED);
            else if (!s.empty()) text(s.stale() ? "Estas notas são de uma versão antiga do jogo. As novas saem melhores." : s.untuned() ? "Os acordes são de uma versão antiga do jogo. Acertar não mexe nas notas nem nos recordes."
                : s.flat() ? "O jogo pode tocar " + louder(s.part) + ": " + Math.round(Lift.PLAY * 100) + "%, e " + Math.round(Lift.BLUE * 100) + "% com o fogo azul. Não mexe nas notas nem nos recordes." : "Feitas com o gerador de agora.", x, at + 10, in, 14, Art.INK);
            boolean two = s.untuned() || s.flat(), redo = s.stale() || s.hand;
            if (two) g.button(s.untuned() ? "Acertar os acordes" : g.a.fit("Deixar " + louder(s.part), 14.5f, (redo ? half : in) - 16), redo ? x + half + 8 : x, y + 142, redo ? half : in, 40, !redo, false, () -> start(s, s.part, s.untuned() ? CHORDS : SOUND));
            if (redo) g.button(s.empty() ? "Criar as notas" : "Refazer as notas", x, y + 142, two ? half : in, 40, true, false, () -> { if (s.empty()) start(s, s.part); else { ask = 1; part = s.part; said = ""; } });
            if (!s.back.isEmpty()) g.button("Voltar às notas de antes", x, y + 190, in, 40, false, false, () -> { ask = 2; said = ""; });
            g.button("Fechar", x + in / 2 - 70, y + 242, 140, 40, false, false, () -> of = null);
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
