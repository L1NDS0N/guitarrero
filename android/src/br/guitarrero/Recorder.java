package br.guitarrero;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Gravar tocando, no editor: a contagem, os botões da partida e o que fazer com o que se tocou. As contas são de Rec; na web, recorder.js.
 * Quem aperta é o dedo, o teclado, o controle, a guitarrinha ou o MIDI: chega de outra thread, com a hora em que se ouviu. Enquanto grava,
 * a mesa só mostra (Desk.lay); ao parar, tudo entra de uma vez, e um Desfazer tira.
 */
final class Recorder {
    private static final float PADS = 283, LOW = 356;
    private static final int COUNT = 4;                     // batidas de contagem, com a música já tocando

    private final Game g;
    private final Editor ed;
    volatile boolean on;
    private int from, had;                                  // from: ms em que a contagem acaba; had: quantas notas já estavam no trecho
    private double beat, start;                             // ms de uma batida; o tick de onde se partiu
    private int[] strings;                                  // a corda de cada botão
    private final List<int[]> hits = new ArrayList<>();     // {apertou, soltou, corda}, com a trava do jogo
    private final int[] held = new int[5];                  // ms em que cada botão desceu, ou -1
    private final Map<Integer, Integer> fingers = new HashMap<>();       // dedo -> botão
    private int[][] notes;                                  // o que se gravou por último; null: já se respondeu
    private boolean did;

    Recorder(Game g, Editor ed) { this.g = g; this.ed = ed; }

    /** Quatro batidas antes do risco, para a pessoa pegar o tempo. */
    void begin(int lanes) {
        ed.halt();
        Desk d = ed.desk;
        if (ed.at >= d.doc.end()) ed.at = 0;
        start = ed.at; from = (int) Math.round(d.doc.ms(start)); beat = d.doc.ms(start + Transcriber.RES) - d.doc.ms(start);
        strings = Rec.STRINGS[lanes - 2];
        synchronized (g) { hits.clear(); fingers.clear(); java.util.Arrays.fill(held, -1); }
        notes = null;
        double ms = Math.max(0, from - COUNT * beat);
        ed.at = d.doc.tick(ms);
        ed.roll(ms);
        ed.told = "Toque nos botões junto com a música. Segurar faz nota longa.";
        on = true;
    }

    /* ---------------------------------------------- apertos: com a trava do jogo */

    void press(int l, boolean down) {
        if (!on || l < 0 || l >= strings.length || down == held[l] >= 0) return;
        if (down) held[l] = ed.now(); else { hits.add(new int[] {held[l], ed.now(), strings[l]}); held[l] = -1; }
    }
    /** Dedo na tela: escorregar para outro botão também conta. x em pontos da linha do tempo. */
    void touch(int id, float x, float y, int kind) {
        if (kind == 3) { for (int l : fingers.values()) press(l, false); fingers.clear(); return; }
        Integer was = fingers.get(id);
        int l = kind == 2 || was == null && (kind == 1 || y < PADS - 8) ? -1 : Math.max(0, Math.min(strings.length - 1, (int) Math.floor(x / ed.w * strings.length)));
        if (was != null && was == l) return;
        if (l < 0) fingers.remove(id); else fingers.put(id, l);
        if (was != null && !fingers.containsValue(was)) press(was, false);
        if (l >= 0) press(l, true);
    }
    // O que já se tocou, com os que ainda estão embaixo do dedo
    private int[][] now(boolean close) {
        List<int[]> all;
        synchronized (g) {
            int ms = ed.now();
            if (close) for (int l = 0; l < strings.length; l++) press(l, false);
            all = new ArrayList<>(hits);
            for (int l = 0; l < strings.length; l++) if (held[l] >= 0) all.add(new int[] {held[l], ms, strings[l]});
        }
        return Rec.written(all, ed.desk.doc, ed.desk.div, from);
    }

    /* ---------------------------------------------- parar */

    /** O som vai parar, por qualquer motivo: o que se tocou entra. */
    void idle() {
        if (!on) return;
        notes = now(true);
        on = false;
        had = ed.desk.lay(notes, false);
        did = ed.desk.drop();
        ed.at = start;                                      // Tocar mostra o que se gravou
    }
    /** Parou: se havia notas no trecho, elas já deram lugar às novas; a pessoa pode somar ou voltar atrás. */
    void over() {
        final int[][] l = notes;
        if (l == null) return;
        notes = null;
        final String n = l.length + (l.length == 1 ? " nota" : " notas");
        ed.told = l.length == 0 ? "Nada foi gravado." : !did ? "Ficou igual ao que já estava." : (l.length == 1 ? "Gravada " : "Gravadas ") + n + ". Use Tocar para conferir, ou Desfazer.";
        if (!did || had == 0) return;
        final Desk d = ed.desk;
        final String told = ed.told;
        ed.ask("Já havia notas aqui", "Você tocou " + n + " num trecho que já tinha " + had + ".", 0, 1, new String[] {"Ficam só as que toquei", "Somar às que já estavam", "Jogar fora o que toquei"},
            Editor.NOTHING,
            () -> { ed.edit(() -> { d.undo(); d.lay(l, true); return d.drop(); }); ed.at = start; ed.told = told; },
            () -> { ed.edit(d::undo); ed.at = start; ed.told = "Ficou como estava."; });
    }

    /* ---------------------------------------------- desenho */

    /** Os botões, no lugar das duas fileiras de baixo. Antes, põe na linha do tempo o que se tocou até aqui. */
    void draw() {
        final Art a = g.a;
        final int n = strings.length;
        final float cw = (ed.w + 5) / n;
        for (int l = 0; l < n; l++) {
            boolean down;
            synchronized (g) { down = held[l] >= 0; }
            float x = ed.ox + l * cw, s = LOW - PADS + (down ? 0 : 4);
            a.rect(x, PADS, cw - 5, LOW - PADS, 0xff1c110d);
            a.rect(x, PADS, cw - 5, LOW - PADS, (down ? 0x90000000 : 0x38000000) | Editor.RGB[strings[l]]);
            a.spr((down ? "PAD_ON" : "PAD") + strings[l], x + (cw - 5 - s) / 2, (PADS + LOW - s) / 2, s, s);
        }
    }
    void follow() { ed.desk.lay(now(false), false); }
    /** A contagem, grande, por cima da linha do tempo. */
    void count(float cx, float cy) {
        double left = from - ed.now();
        if (left > 0) g.a.text("" + (int) Math.ceil(left / beat), cx, cy, 90, Art.CREAM, 0, true, true);
    }
}
