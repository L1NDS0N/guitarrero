package br.guitarrero;

import java.util.List;

/**
 * A prévia da música, no menu (#184): o que o tocador faz e quando, sem tela nem som. Igual a web/js/previa.js; tests/previa_test.mjs confere os dois.
 * O tempo daqui é o da gravação, em ms, sem o silêncio da largada. Quem abre o arquivo e toca é Out.
 */
final class Preview {
    interface Out {
        void open(String id, int turn);                      // responde com opened
        void start(int ms);
        void pause();
        void close();
        int pos();
        void night(boolean on);                              // devolve ou cala os sons do menu
    }
    static final int REST = 900;                             // parada numa música, a prévia espera isto: rolar a lista não dispara nada
    static final int IDLE = 0, WAIT = 1, OPEN = 2, ON = 3, PAUSED = 4, BAD = 5;

    private final Out out;
    String id;
    int state = IDLE, length, turnOf;                        // turnOf: a vez; quem abre um arquivo e chega atrasado traz outra
    private int at;
    private double since;
    Preview(Out out) { this.out = out; }

    /** A música escolhida agora, ou null fora da lista. auto: começa sozinha. A cada quadro. */
    synchronized void turn(String now, int length, double t, boolean auto) {
        if (now == null ? id == null : now.equals(id)) return;
        boolean on = state == ON;
        away();
        id = now; this.length = length; at = 0;
        if (id != null && (auto || on)) { state = WAIT; since = on ? t - REST / 2 : t; }       // quem já ouvia segue ouvindo, e espera menos
    }
    synchronized void step(double t) {
        if (state == WAIT && t - since >= REST) open();
        if (state == ON && out.pos() >= length) { at = 0; set(PAUSED); out.pause(); }
    }
    private void set(int to) { boolean was = state == ON; state = to; if (was != (to == ON)) out.night(was); }
    private void open() { state = OPEN; out.open(id, ++turnOf); }
    /** O arquivo da vez n abriu, ou não. Falso: já é a vez de outro, e este se joga fora. */
    synchronized boolean opened(int n, boolean good) {
        if (n != turnOf || state != OPEN) return false;
        if (!good) { state = BAD; return true; }
        set(ON); out.start(at);
        return true;
    }
    synchronized void toggle() {
        if (id == null) return;
        if (state == ON) { at = pos(); set(PAUSED); out.pause(); }
        else if (state == PAUSED) { set(ON); out.start(at); }
        else if (state == OPEN) { turnOf++; state = IDLE; out.close(); }
        else open();
    }
    synchronized void seek(int ms) {
        at = Math.max(0, Math.min(ms, length - 1));
        if (state == ON) out.start(at);
    }
    /** Para na hora: a partida vai começar, a lista saiu da frente ou o jogo saiu da tela. Não volta sozinha para a mesma música. */
    synchronized void away() {
        turnOf++;
        if (state == ON || state == PAUSED) { at = pos(); set(IDLE); }
        if (state != IDLE || id != null) out.close();
        state = IDLE;
    }
    synchronized int pos() { return state == ON ? Math.max(0, Math.min(out.pos(), length)) : at; }
    /** Tocando, ou abrindo: o botão do meio mostra a pausa. */
    synchronized boolean live() { return state == ON || state == OPEN; }

    /** O verso de agora e o seguinte; o primeiro está sendo cantado? é singing. */
    static String[] verses(List<Lyrics.Line> l, double now) {
        int i = next(l, now), from = singing(l, now) || i == 0 ? i : i - 1;       // entre dois versos: o que passou e o que vem
        return new String[] {from < l.size() ? l.get(from).text : "", from + 1 < l.size() ? l.get(from + 1).text : ""};
    }
    static boolean singing(List<Lyrics.Line> l, double now) { int i = next(l, now); return i < l.size() && now >= l.get(i).start; }
    private static int next(List<Lyrics.Line> l, double now) { int i = 0; while (i < l.size() && now >= l.get(i).end) i++; return i; }
    static String clock(int ms) { return ms / 60000 + ":" + (ms / 1000 % 60 < 10 ? "0" : "") + ms / 1000 % 60; }
}
