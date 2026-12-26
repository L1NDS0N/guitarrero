package br.guitarrero;

import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * A mesa do editor: as notas, a escolha de agora e a volta atrás. É web/js/desk.js, passo a passo (tests/edit_test.mjs).
 * A escolha é um instante (tick) e uma corda (lane), 0 a 4. Quem mexe é a tela (Editor), pelo dedo ou pelas teclas.
 */
final class Desk {
    private static final int FINE = 4, KEEP = 300, SHORT = 120;      // passo do "livre", em ticks; quantas voltas atrás; nota longa com menos ms que isto o arquivo guarda como curta
    private static final class Step { final Edit doc; final int d, tick, lane; Step(Edit doc, int d, int tick, int lane) { this.doc = doc; this.d = d; this.tick = tick; this.lane = lane; } }

    int d = 3, tick, lane, div = 4;
    Edit doc;
    JSONObject chart;                                       // o que está guardado
    boolean dirty;
    private Edit was;
    List<int[]> clip;                                       // o trecho copiado, e quantos ticks ele ocupa; cola em qualquer dificuldade
    private int clipLen;
    private Step live;                                      // o que o dedo está arrastando
    final ArrayDeque<Step> past = new ArrayDeque<>(), future = new ArrayDeque<>();

    Desk(JSONObject chart) throws JSONException { doc = Edit.open(chart); saved(chart); }
    /** chart é o que está guardado: a volta atrás continua, e dirty compara com ele. */
    void saved(JSONObject chart) throws JSONException { this.chart = chart; was = Edit.open(chart); set(doc); }
    /** O que vai para o arquivo. */
    JSONObject out() throws JSONException { return doc.close(chart); }
    Edit shown() { return live != null ? live.doc : doc; }
    int atTick() { return live != null ? live.tick : tick; }
    int atLane() { return live != null ? live.lane : lane; }
    /** A nota escolhida, ou null; on: ela tem a corda escolhida. */
    int[] note() { return shown().at(d, atTick()); }
    boolean on() { int[] n = note(); return n != null && (n[2] >> atLane() & 1) != 0; }

    private boolean to(Edit next) {
        live = null;
        if (next == doc) return false;
        past.addLast(new Step(doc, d, tick, lane));
        if (past.size() > KEEP) past.removeFirst();
        future.clear();
        set(next);
        return true;
    }
    private void set(Edit next) { doc = next; try { dirty = doc.changed(chart, was); } catch (JSONException e) { throw new IllegalStateException(e); } }
    private int in(int t) { return Math.max(0, Math.min(doc.end(), t)); }
    // Nota longa que o arquivo não guardaria já aparece curta
    private Edit whole(Edit e, int t) { int[] n = e.at(d, t); return n != null && n[1] > 0 && e.ms(n[0] + n[1]) - e.ms(n[0]) < SHORT ? e.stretch(d, t, 0) : e; }

    /** Toque numa corda: escolhe a nota que está ali ou põe uma; perto de outra (near ticks), as duas ficam juntas. */
    boolean tap(double t, int l, int near) {
        tick = doc.aim(d, (int) Math.round(t), 1 << l, near, div); lane = l;
        int[] n = note();
        if (n != null) tick = n[0];
        return !on() && to(doc.put(d, tick, 1 << l, 0));
    }
    /** Pelas teclas: põe ou tira a corda escolhida. */
    boolean flip() {
        int[] n = note();
        if (n != null) tick = n[0];
        return to(on() ? doc.take(d, tick, 1 << lane) : doc.put(d, tick, 1 << lane, 0));
    }
    /** Tira a corda escolhida da combinação; se a nota não a tem, tira a nota. */
    boolean erase() { return to(doc.take(d, tick, on() ? 1 << lane : 31)); }
    /** Anda com a escolha: até a próxima linha da grade, ou nota que venha antes dela, e de corda. false: já estava na ponta. */
    boolean go(int by, int down) {
        if (lane + down < 0 || lane + down > 4) return false;
        lane += down;
        if (by == 0) return true;
        int to = in(Edit.step(tick, div == 0 ? 32 : div, by)), at = to;
        int[][] l = doc.notes[d];
        if (by > 0) { for (int[] n : l) if (n[0] > tick) { if (n[0] < to + Edit.LEAST) at = n[0]; break; } }
        else for (int i = l.length - 1; i >= 0; i--) if (l[i][0] < tick) { if (l[i][0] > to - Edit.LEAST) at = l[i][0]; break; }
        tick = at;
        return true;
    }
    /** Leva a nota escolhida um passo para o lado (by) ou de corda (down). */
    boolean nudge(int by, int down) {
        int[] n = note();
        if (n == null) return false;
        int to = by == 0 ? n[0] : in(div != 0 ? Edit.step(n[0], div, by) : n[0] + by * FINE);
        if (!to(doc.move(d, n[0], to, down))) return false;
        tick = doc.at(d, to)[0]; lane += down;
        return true;
    }
    /** Um passo a mais ou a menos na duração. */
    boolean grow(int by) {
        int[] n = note();
        if (n == null) return false;
        int end = n[0] + n[1];
        Edit next;
        do {
            end = div != 0 ? Edit.step(end, div, by) : end + by * Edit.LEAST;
            next = whole(doc.stretch(d, n[0], Math.max(0, end - n[0])), n[0]);
        } while (by > 0 && same(next) && end < n[0] + n[1] + Transcriber.RES);       // um passo curto demais para se guardar: tenta o seguinte
        return to(same(next) ? doc : next);
    }
    private boolean same(Edit e) { return e == doc || Arrays.deepEquals(e.notes[d], doc.notes[d]); }
    /** O dedo leva a nota escolhida; só vale em drop(). Para fora da esteira, ela vai até onde cabe. */
    void pull(double t, int l) {
        int[] n = doc.at(d, tick);
        if (n == null) return;
        int to = in(Edit.snap((int) Math.round(t), div)), by = l - lane;
        Edit next = doc.move(d, n[0], to, by);
        while (next == doc && by != 0) { by -= Integer.signum(by); next = doc.move(d, n[0], to, by); }
        live = next == doc ? null : new Step(next, d, next.at(d, to)[0], lane + by);
    }
    /** O dedo puxa a ponta da nota escolhida até t. */
    void rub(double t) {
        int[] n = doc.at(d, tick);
        if (n != null) { Edit e = whole(doc.stretch(d, n[0], Math.max(0, in(Edit.snap((int) Math.round(t), div)) - n[0])), n[0]); live = same(e) ? null : new Step(e, d, n[0], lane); }
    }
    boolean drop() {
        Step l = live;
        if (l == null) return false;
        to(l.doc);
        tick = l.tick; lane = l.lane;
        return true;
    }

    // Quantos compassos já começaram na escolha, e onde começou o de agora
    private int[] bars() throws JSONException { return Library.ints(chart.getJSONArray("bars")); }
    private static int begun(int[] bars, int tick) { int k = 0; for (int b : bars) if (b * Transcriber.RES <= tick) k++; return k; }
    /** Copia n compassos, do que tem a escolha em diante. Devolve quantas notas; sem nenhuma, fica a cópia de antes. */
    int copy(int n) throws JSONException {
        int[] b = bars();
        int k = begun(b, tick), from = k > 0 ? b[k - 1] * Transcriber.RES : 0, to = k + n - 1 < b.length ? b[k + n - 1] * Transcriber.RES : doc.end();
        List<int[]> l = doc.copy(d, from, to);
        if (!l.isEmpty()) { clip = l; clipLen = to - from; }
        return l.size();
    }
    /** Cola do começo deste compasso em diante, no lugar do que havia. */
    boolean paste() throws JSONException {
        if (clip == null) return false;
        int[] b = bars();
        int k = begun(b, tick), from = k > 0 ? b[k - 1] * Transcriber.RES : 0;
        if (!to(doc.paste(d, from, clipLen, clip))) return false;
        tick = from;
        return true;
    }

    /** O dedo se perdeu no meio do arrasto: nada muda. */
    void let() { live = null; }
    void pick(int d) { this.d = d; live = null; }
    /** Fácil, Médio e Difícil saem do Expert. */
    boolean ease() { Edit next = doc.ease(); return to(Arrays.deepEquals(next.notes, doc.notes) ? doc : next); }
    boolean undo() { return back(past, future); }
    boolean redo() { return back(future, past); }
    private boolean back(ArrayDeque<Step> from, ArrayDeque<Step> to) {
        live = null;
        Step s = from.pollLast();
        if (s == null) return false;
        to.addLast(new Step(doc, s.d, s.tick, s.lane));     // cada passo lembra onde aconteceu, para a tela ir até lá
        d = s.d; tick = s.tick; lane = s.lane;
        set(s.doc);
        return true;
    }
}
