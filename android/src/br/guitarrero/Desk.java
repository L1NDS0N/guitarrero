package br.guitarrero;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * A mesa do editor: as notas, a escolha de agora e a volta atrás. É web/js/desk.js, passo a passo (tests/edit_test.mjs).
 * A escolha é um instante (tick) e uma corda (lane), 0 a 4. Quem mexe é a tela (Editor), pelo dedo ou pelas teclas.
 * mode é o assunto: 0 notas, 1 acordes, 2 letra, 3 batidas. Fora das notas a escolha é ms: vale o acorde, o verso ou a batida que está ali (item).
 */
final class Desk {
    private static final int FINE = 4, KEEP = 300, SHORT = 120, LATE = 100, TINY = 10;      // passo do "livre", em ticks; quantas voltas atrás; nota longa com menos ms que isto o arquivo guarda como curta; passo do verso e da batida, em ms
    private static final class Step {
        final Edit doc; final int d, tick, lane, mode, ms;
        Step(Edit doc, int d, int tick, int lane, int mode, int ms) { this.doc = doc; this.d = d; this.tick = tick; this.lane = lane; this.mode = mode; this.ms = ms; }
    }

    int d = 3, tick, lane, div = 4, mode, ms;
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
    /** O que mudou além das notas, para todos os instrumentos; e se as notas são outras, que aí os recordes recomeçam. */
    List<String> edits() { return doc.edits(was); }
    boolean renoted() { try { return doc.renoted(chart, was); } catch (JSONException e) { throw new IllegalStateException(e); } }
    Edit shown() { return live != null ? live.doc : doc; }
    int atTick() { return live != null ? live.tick : tick; }
    int atLane() { return live != null ? live.lane : lane; }
    /** A nota escolhida, ou null; on: ela tem a corda escolhida. */
    int[] note() { return shown().at(d, atTick()); }
    boolean on() { int[] n = note(); return n != null && (n[2] >> atLane() & 1) != 0; }

    private boolean to(Edit next) {
        live = null;
        if (next == doc) return false;
        past.addLast(new Step(doc, d, tick, lane, mode, ms));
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
        live = next == doc ? null : new Step(next, d, next.at(d, to)[0], lane + by, 0, ms);
    }
    /** O dedo puxa a ponta da nota escolhida até t. */
    void rub(double t) {
        int[] n = doc.at(d, tick);
        if (n != null) { Edit e = whole(doc.stretch(d, n[0], Math.max(0, in(Edit.snap((int) Math.round(t), div)) - n[0])), n[0]); live = same(e) ? null : new Step(e, d, n[0], lane, 0, ms); }
    }
    boolean drop() {
        Step l = live;
        if (l == null) return false;
        to(l.doc);
        tick = l.tick; lane = l.lane; ms = l.ms;
        return true;
    }

    // Quantos compassos já começaram na escolha, e onde começou o de agora
    private static int begun(int[] bars, int tick) { int k = 0; for (int b : bars) if (b * Transcriber.RES <= tick) k++; return k; }
    /** Copia n compassos, do que tem a escolha em diante. Devolve quantas notas; sem nenhuma, fica a cópia de antes. */
    int copy(int n) {
        int[] b = doc.bars;
        int k = begun(b, tick), from = k > 0 ? b[k - 1] * Transcriber.RES : 0, to = k + n - 1 < b.length ? b[k + n - 1] * Transcriber.RES : doc.end();
        List<int[]> l = doc.copy(d, from, to);
        if (!l.isEmpty()) { clip = l; clipLen = to - from; }
        return l.size();
    }
    /** Cola do começo deste compasso em diante, no lugar do que havia. */
    boolean paste() {
        if (clip == null) return false;
        int[] b = doc.bars;
        int k = begun(b, tick), from = k > 0 ? b[k - 1] * Transcriber.RES : 0;
        if (!to(doc.paste(d, from, clipLen, clip))) return false;
        tick = from;
        return true;
    }

    /** As notas gravadas (Rec) no lugar das que havia naquele trecho ou, com mix, junto delas. Só mostra; vale em drop(). Devolve quantas havia ali. */
    int lay(int[][] l, boolean mix) {
        live = null;
        if (l.length == 0) return 0;
        int[] s = Rec.span(l);
        List<int[]> clip = new ArrayList<>();
        for (int[] n : l) clip.add(new int[] {n[0] - s[0], n[1], n[2]});
        Edit next = doc.paste(d, s[0], mix ? 0 : s[1] - s[0], clip);
        if (next != doc) live = new Step(next, d, next.at(d, l[0][0])[0], Integer.numberOfTrailingZeros(l[0][2]), 0, ms);
        int had = 0;
        for (int[] n : doc.notes[d]) if (n[0] >= s[0] && n[0] < s[1]) had++;
        return had;
    }

    /* ---------------------------------------------- acordes, letra e batidas */

    void turn(int to) {
        if (to == mode) return;
        live = null;
        if (mode == 0) ms = (int) Math.round(doc.ms(tick));
        if (to == 0) tick = Math.min(doc.end(), doc.tickOf(ms));
        if (to == 3) ms = doc.beats[Track.beatAt(doc, ms)];
        mode = to;
    }
    int atMs() { return live != null ? live.ms : ms; }
    /** Qual acorde, verso ou batida está escolhido; -1: nenhum. */
    int item() { Edit e = shown(); int t = atMs(); return mode == 1 ? e.chords.at(t) : mode == 2 ? Track.verseAt(e, t) : Track.beatAt(e, t); }
    /** Onde começa o escolhido, em ms; só com item() >= 0. */
    int start() { return list(shown())[item()]; }
    private int[] list(Edit e) {
        if (mode != 2) return mode == 1 ? e.chords.ms : e.beats;
        int[] l = new int[e.lyrics == null ? 0 : e.lyrics.size()];
        for (int i = 0; i < l.length; i++) l[i] = (int) e.lyrics.get(i).start;
        return l;
    }
    private int time(double t) { return (int) Math.round(doc.ms(Math.max(0, Math.min(doc.end(), t)))); }
    /** Toque na linha do tempo: vale o começo de um deles, até near ticks; longe de todos, os acordes caem na grade. */
    void spot(double t, double near) {
        if (mode == 3) { ms = doc.beats[Track.beatAt(doc, time(t))]; return; }
        int best = -1;
        for (int s : list(doc)) { double off = Math.abs(doc.tick(s) - t); if (off <= near && (best < 0 || off < near)) { best = s; near = off; } }
        ms = best >= 0 ? best : time(mode == 1 ? Edit.snap((int) Math.round(t), div) : t);
    }
    /** Setas: até a próxima linha da grade, ou começo que venha antes dela. */
    void walk(int by) {
        if (mode == 3) { ms = doc.beats[Math.max(0, Math.min(doc.beats.length - 1, Track.beatAt(doc, ms) + by))]; return; }
        int to = time(Edit.step(doc.tickOf(ms), div == 0 ? 32 : div, by)), at = to;
        for (int s : list(doc)) if (by > 0 ? s > ms && s < at : s < ms && s > at) at = s;
        ms = at;
    }
    // O escolhido com outro começo
    private Edit start(int t) { int k = item(); return k < 0 ? doc : mode == 1 ? Track.moveChord(doc, k, t) : mode == 2 ? Track.moveVerse(doc, k, t) : Track.moveBeat(doc, k, t); }
    /** Leva o começo do escolhido um passo para o lado. */
    boolean push(int by) {
        int k = item();
        if (k < 0) return false;
        int s = list(doc)[k], t = doc.tickOf(s);
        Edit next = start(mode == 1 ? time(div != 0 ? Edit.step(t, div, by) : t + by * FINE) : s + by * (mode == 2 ? LATE : TINY));
        if (!to(next)) return false;
        ms = list(next)[k];
        return true;
    }
    /** O dedo leva o começo do escolhido; só vale em drop(). */
    void drag(double t) {
        live = null;
        int k = item();
        Edit e = start(time(mode == 1 ? Edit.snap((int) Math.round(t), div) : t));
        live = e == doc ? null : new Step(e, d, tick, lane, mode, list(e)[k]);
    }
    /** Tira o acorde ou o verso escolhido. */
    boolean remove() { int k = item(); return k >= 0 && mode < 3 && to(mode == 1 ? Track.takeChord(doc, k) : Track.takeVerse(doc, k)); }
    /** Troca o acorde escolhido; fresh: põe outro no lugar escolhido. */
    boolean chord(String name, boolean fresh) {
        Edit e = doc;
        int k = fresh ? Track.chordNear(e, ms) : item();
        if (!to(k < 0 ? Track.putChord(e, ms, name) : Track.nameChord(e, k, name))) return false;
        if (k >= 0) ms = e.chords.ms[k];
        return true;
    }
    /** Troca as palavras do verso escolhido; fresh: põe outro verso no lugar escolhido. */
    boolean verse(String text, boolean fresh) { int k = item(); return to(fresh ? Track.putVerse(doc, ms, text) : k < 0 ? doc : Track.textVerse(doc, k, text)); }
    /** O verso escolhido, ou o próximo, começa em t, e a escolha passa ao seguinte. Devolve quantos faltam; -1: não coube. */
    int mark(int t) {
        int k = Track.verseNext(doc, ms), n = doc.lyrics == null ? 0 : doc.lyrics.size();
        if (k >= n) return -1;
        Edit next = Track.markVerse(doc, k, t);
        if (next == doc && doc.lyrics.get(k).start != t) return -1;
        to(next);
        ms = (int) next.lyrics.get(Math.min(k + 1, n - 1)).start;
        return n - 1 - k;
    }
    /** A letra toda anda junto, com o verso escolhido começando em t. */
    boolean align(int t) {
        int k = item();
        if (k < 0 || !to(Track.slide(doc, t - doc.lyrics.get(k).start))) return false;
        ms = t;
        return true;
    }
    /** Letra de fora no lugar da que há. Devolve quantos versos, negativo se vieram sem tempo; 0: nada mudou. */
    int bring(String text, int lead) {
        Edit next = Track.bring(doc, text, lead);
        if (!to(next)) return 0;
        ms = (int) next.lyrics.get(0).start;
        return next.lyrics.size() * (Track.timed(text) ? 1 : -1);
    }
    boolean mute() { return to(Track.mute(doc)); }
    int per() { return Track.per(doc, item()); }
    /** O compasso começa na batida escolhida; com n, o compasso da batida escolhida passa a ter n batidas, e os seguintes também. */
    boolean meter(int n) {
        int k = item(), from = k;
        if (n > 0) for (int b : doc.bars) if (b <= k) from = b;
        return to(Track.meter(doc, from, n > 0 ? n : per()));
    }
    boolean shift(int by) { if (!to(Track.shiftBeats(doc, by * TINY))) return false; ms += by * TINY; return true; }
    boolean twice() { return to(Track.twice(doc)); }
    boolean half() { return near(Track.half(doc)); }
    boolean tempo(int[] taps, boolean all) { return near(Track.tempo(doc, taps, all)); }
    private boolean near(Edit next) { boolean did = to(next); ms = next.beats[Track.beatAt(next, ms)]; return did; }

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
        to.addLast(new Step(doc, s.d, s.tick, s.lane, s.mode, s.ms));     // cada passo lembra onde aconteceu, para a tela ir até lá
        d = s.d; tick = s.tick; lane = s.lane; mode = s.mode; ms = s.ms;
        set(s.doc);
        return true;
    }
}
