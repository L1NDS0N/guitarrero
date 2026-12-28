package br.guitarrero;

import java.util.ArrayList;
import java.util.List;

/**
 * As outras faixas do editor: acordes, letra e batidas. Botões, perguntas e desenho; as contas são de Track e Desk. É web/js/tracks.js.
 * Na letra e no andamento, a pessoa marca com a música tocando: busy 1, cada toque é o começo de um verso; busy 2, cada toque é uma batida.
 */
final class Tracks {
    static final String[] SUBJECTS = {"Notas", "Acordes", "Letra", "Batidas"};
    private static final String[] TIPS = {"", "Toque onde o acorde entra e use Pôr aqui. O começo do escolhido você arrasta.", "Trazer cola, abre ou procura a letra. Depois, Marcar põe cada verso na hora.", "Toque numa batida. Compasso aqui diz onde ele começa."},
        FIRST = {"C", "G", "D", "A", "E", "Am", "Em"};
    private static final float RULER = Editor.RULER, H = Editor.LANE * 5, TOP = RULER + H * 0.06f, BAND = H * 0.54f;

    private final Game g;
    private final Editor ed;
    int busy;
    private boolean over;
    private final List<Integer> taps = new ArrayList<>();

    Tracks(Game g, Editor ed) { this.g = g; this.ed = ed; }

    /* ---------------------------------------------- botões */

    private void move(String a, String b, float bw, boolean can) {
        ed.put(a, bw, can, false, () -> ed.edit(() -> ed.desk.push(-1)));
        ed.put(b, bw, can, false, () -> ed.edit(() -> ed.desk.push(1)));
    }
    void row(float w) {
        final Desk d = ed.desk;
        boolean has = d.item() >= 0;
        if (d.mode == 1) {
            float bw = (w - 20) / 5;
            ed.put("Trocar", bw, has, false, () -> chord(false));
            ed.put("Pôr aqui", bw, true, false, () -> chord(true));
            ed.put("Tirar", bw, has, false, () -> ed.edit(d::remove));
            move("< Mover", "Mover >", bw, has);
        } else if (d.mode == 2) {
            float bw = (w - 30) / 7;
            ed.put(busy == 1 ? "Parar" : "Marcar", bw, d.doc.lyrics != null && !d.doc.lyrics.isEmpty(), busy == 1, this::mark);
            ed.put("Texto", bw, has, false, () -> verse(false));
            ed.put("Pôr verso", bw, true, false, () -> verse(true));
            ed.put("Tirar", bw, has, false, () -> ed.edit(d::remove));
            move("< Mover", "Mover >", bw, has);
            ed.put("Trazer", bw, true, false, this::words);
        } else {
            float k = (w - 30) / 604;
            ed.put("Compasso aqui", 118 * k, true, false, () -> ed.edit(() -> d.meter(0)));
            ed.put("Por compasso: " + d.per(), 122 * k, true, false, this::per);
            move("< Esta", "Esta >", 62 * k, true);
            ed.put("< Todas", 72 * k, true, false, () -> ed.edit(() -> d.shift(-1)));
            ed.put("Todas >", 72 * k, true, false, () -> ed.edit(() -> d.shift(1)));
            ed.put(busy == 2 ? "Parar" : "Andamento", 96 * k, true, busy == 2, this::pace);
        }
    }
    /** O que está escolhido, por escrito. */
    String where() {
        Desk d = ed.desk;
        Edit e = d.doc;
        int k = d.item();
        if (busy == 2) return taps.size() < 4 ? "Bata junto com a música. O primeiro toque é o 1 do compasso." : taps.size() + " batidas. Parar acaba.";
        if (busy != 0) return "";
        if (d.mode == 1 && k >= 0) return "Compasso " + bar(e.chords.ms[k]) + ": " + e.chords.name[k];
        if (d.mode == 2 && k >= 0) return "Verso " + (k + 1) + " de " + e.lyrics.size() + ", compasso " + bar(e.lyrics.get(k).start);
        if (d.mode == 3) { int one = 0; for (int b : e.bars) if (b <= k) one = b; return "Compasso " + bar(e.beats[k]) + ", batida " + (k - one + 1); }
        return TIPS[d.mode];
    }
    private int bar(double ms) { return ed.barOf(ed.desk.doc.tick(ms) + 1); }

    /* ---------------------------------------------- marcar com a música tocando */

    void mark() {
        if (busy != 0) { ed.play(); return; }
        Desk d = ed.desk;
        List<Lyrics.Line> l = Track.own(d.doc);
        if (l.isEmpty()) { ed.told = "Ponha a letra antes, no botão Trazer."; return; }
        int k = Math.min(Track.verseNext(d.doc, d.ms), l.size() - 1);
        ed.halt();
        ed.at = k > 0 ? d.doc.tick(l.get(k - 1).start) : 0;  // um verso antes, para a pessoa pegar o tempo
        d.ms = (int) l.get(k).start;
        start(1);
    }
    private void start(int what) { ed.halt(); taps.clear(); over = false; ed.told = ""; ed.play(); busy = what; }
    /** Um toque com a música tocando. */
    void tap() {
        int ms = ed.now();
        ed.told = "";
        if (busy == 2) { if (taps.isEmpty() || taps.get(taps.size() - 1) != ms) taps.add(ms); return; }
        if (ed.desk.mark(ms) == 0) { ed.halt(); ed.told = "Letra marcada até o fim. Toque para conferir."; }
    }
    /** O som parou, por qualquer motivo. */
    void idle() { over = busy == 2; busy = 0; }
    /** A pessoa parou, ou a música acabou: o que fazer com as batidas dadas. */
    void over() {
        if (!over) return;
        over = false;
        final int[] t = new int[taps.size()];
        for (int i = 0; i < t.length; i++) t[i] = taps.get(i);
        double[] p = Track.pace(t);
        if (p == null) { ed.told = "Bata pelo menos quatro vezes, junto com a música."; return; }
        ed.ask("Andamento", "Você bateu " + Math.round(60000 / p[1]) + " por minuto. As notas continuam onde estão.", 0, 1, new String[] {"A música toda", "Só neste trecho", "Deixar como estava"},
            () -> ed.edit(() -> ed.desk.tempo(t, true)), () -> ed.edit(() -> ed.desk.tempo(t, false)), Editor.NOTHING);
    }

    /* ---------------------------------------------- perguntas */

    /** Enter, ou A no controle. */
    void enter() {
        Desk d = ed.desk;
        int k = d.item();
        if (d.mode == 3) ed.edit(() -> d.meter(0));
        else if (d.mode == 1) chord(k < 0 || d.doc.chords.ms[k] != d.ms);
        else verse(k < 0);
    }
    void extra(char c) {
        int mode = ed.desk.mode;
        if (c == 'n') { if (mode == 1) chord(true); else if (mode == 2) verse(true); else per(); }
        else if (c == 'm') { if (mode == 2) mark(); else if (mode == 3) pace(); }
        else if (mode == 2) words();
    }
    private void chord(boolean fresh) {
        ed.halt();
        final Desk d = ed.desk;
        Chords l = d.doc.chords;
        int k = fresh ? Track.chordNear(d.doc, d.ms) : d.item();
        List<String> names = l.ms.length > 0 ? l.guesses(Math.max(0, k < 0 ? l.at(d.ms) : k)) : java.util.Arrays.asList(FIRST);
        int n = names.size();
        String[] s = new String[n + 1];
        Runnable[] go = new Runnable[n + 1];
        for (int i = 0; i < n; i++) { final String c = s[i] = names.get(i); go[i] = () -> ed.edit(() -> d.chord(c, fresh)); }
        s[n] = "Outro";
        go[n] = () -> g.host.ask("Acorde, como C, F#m ou Bb7", "", 6, v -> ed.later(() -> { String c = v.trim(); if (Chords.valid(c)) ed.edit(() -> d.chord(c, fresh)); else ed.told = "Não conheço esse acorde."; }));
        ed.ask(k < 0 ? "Que acorde entra aqui?" : "Trocar " + l.name[k] + " por", "", 0, 4, s, go);
    }
    private void verse(boolean fresh) {
        ed.halt();
        final Desk d = ed.desk;
        int k = d.item();
        if (!fresh && k < 0) return;
        g.host.ask(fresh ? "Verso novo" : "Verso " + (k + 1), fresh ? "" : d.doc.lyrics.get(k).text, 200, v -> ed.later(() -> {
            boolean[] did = {false};
            ed.edit(() -> did[0] = d.verse(v, fresh));
            if (!did[0] && fresh && !v.trim().isEmpty()) ed.told = "Já começa um verso aqui. Escolha outro lugar.";
        }));
    }
    private void words() {
        ed.halt();
        final Desk d = ed.desk;
        int k = d.item(), n = d.doc.lyrics == null ? -1 : d.doc.lyrics.size();
        ed.ask("Letra", n > 0 ? "A que vier de fora entra no lugar desta. Desfazer volta." : "Um verso por linha. Se vier sem os tempos, use Marcar.", 0, 2,
            new String[] {"Colar o texto", "Abrir arquivo .lrc ou .txt", "Procurar na internet", k < 0 ? "Mover toda: escolha um verso" : "Mover toda: verso " + (k + 1) + " no risco", "Tirar a letra"},
            () -> g.host.write("Letra, um verso por linha", v -> ed.later(() -> bring(v))),
            () -> g.host.text(v -> ed.later(() -> bring(v))),
            this::find,
            k < 0 ? null : () -> ed.edit(() -> { boolean did = d.align((int) Math.round(d.doc.ms(ed.at))); if (!did) ed.told = "A letra não cabe na música assim."; return did; }),
            n == 0 ? null : () -> ed.edit(d::mute));
    }
    private void find() {
        final Desk d = ed.desk;
        final Library.Song s = new Library.Song();
        s.title = ed.song.title; s.artist = ed.song.artist;
        if (s.title.isEmpty() || s.artist.isEmpty()) { ed.told = "Escreva antes o artista e o nome, em Minhas músicas."; return; }
        ed.told = "Procurando a letra...";
        final double seconds = (ed.song.length - Studio.LEAD) / 1000.0;
        Thread t = new Thread(() -> {
            List<Lyrics.Found> l;
            try { l = Lyrics.search(s, seconds); } catch (Exception e) { l = null; g.host.log("ERRO letra " + e); }
            final List<Lyrics.Found> got = l;
            ed.later(() -> {
                if (ed.desk != d || ed.dialog()) return;     // saiu do editor, ou foi fazer outra coisa, enquanto isso
                if (got == null) { ed.told = "Não consegui procurar. Confira a internet."; return; }
                if (got.isEmpty()) { ed.told = "Não achei letra para esta música."; return; }
                ed.told = "";
                String[] names = new String[got.size()];
                Runnable[] go = new Runnable[names.length];
                for (int i = 0; i < names.length; i++) {
                    final Lyrics.Found x = got.get(i);
                    names[i] = g.a.fit((x.synced ? "Com os tempos, " : "Só o texto, ") + Lyrics.apart(x.off) + ": " + x.first, 14.5f, 500);
                    go[i] = () -> hear(x);
                }
                ed.ask("Letras achadas", "A escolhida toca um trecho, para conferir.", 0, 1, names, go);
            });
        }, "letra");
        t.setDaemon(true);
        t.start();
    }
    // Põe a letra e toca a partir de pouco antes do primeiro verso, para se ver se ela cai no lugar
    private void hear(Lyrics.Found x) {
        final Edit was = ed.desk.doc;
        bring(x.text);
        if (!x.synced || ed.desk.doc == was) return;
        ed.at = ed.desk.doc.tick(Math.max(0, ed.desk.doc.lyrics.get(0).start - 1500));
        ed.play();
        ed.told = "Está no lugar? Se não, Desfazer e escolha outra.";
    }
    private void bring(String text) {
        int[] n = {0};
        ed.edit(() -> (n[0] = ed.desk.bring(text, Studio.LEAD)) != 0);
        int k = Math.abs(n[0]);
        ed.told = k == 0 ? "Não achei versos novos aí." : k + (k == 1 ? " verso" : " versos") + (n[0] > 0 ? ", com os tempos. Toque para conferir." : ". Use Marcar e toque quando cada um começar.");
    }
    private void per() {
        ed.halt();
        String[] s = new String[6];
        Runnable[] go = new Runnable[6];
        for (int i = 0; i < 6; i++) { final int n = i + 2; s[i] = "" + n; go[i] = () -> ed.edit(() -> ed.desk.meter(n)); }
        ed.ask("Batidas por compasso", "Do compasso escolhido em diante.", ed.desk.per() - 2, 3, s, go);
    }
    private void pace() {
        if (busy != 0) { ed.play(); return; }
        ed.halt();
        final Desk d = ed.desk;
        int[] b = d.doc.beats;
        int i = Math.min(Math.max(0, d.item() - 4), Math.max(0, b.length - 9)), j = Math.min(b.length - 1, i + 8);
        ed.ask("Andamento", "Aqui, " + Math.round(60000.0 * (j - i) / (b[j] - b[i])) + " por minuto. As notas continuam onde estão.", 0, 1,
            new String[] {"Bater com a música, a partir do risco", "O dobro: uma batida a mais entre duas", "A metade: uma sim, outra não"}, () -> start(2),
            () -> ed.edit(() -> { boolean did = d.twice(); if (!did) ed.told = "As batidas já são rápidas demais para dobrar."; return did; }),
            () -> ed.edit(() -> { boolean did = d.half(); if (!did) ed.told = "As batidas já são lentas demais para cortar."; return did; }));
    }

    /* ---------------------------------------------- desenho */

    private double at(double ms) { return ed.x(ed.desk.shown().tick(ms)); }
    void draw(float w) {
        final Art a = g.a;
        final Desk d = ed.desk;
        final Edit e = d.shown();
        int k = d.item();
        mini(e.notes[d.d], w);
        if (d.mode == 3) beats(e, k, w);
        else {
            int n = d.mode == 1 ? e.chords.ms.length : e.lyrics == null ? 0 : e.lyrics.size();
            double end = at(Track.last(e));
            for (int i = 0; i < n; i++) {
                double x = at(d.mode == 1 ? e.chords.ms[i] : e.lyrics.get(i).start), y = Math.min(end, d.mode == 2 ? at(e.lyrics.get(i).end) : i + 1 < n ? at(e.chords.ms[i + 1]) : end), bw = Math.max(2, y - x - 2);
                if (y < 0) continue;
                if (x > w) break;
                if (i == k) { ed.bit(x - 2, TOP - 3, bw + 6, BAND + 6, Art.CREAM); ed.bit(x, TOP - 1, bw + 2, BAND + 2, Art.RED); }
                ed.bit(x + (i == k ? 3 : 1), TOP + (i == k ? 2 : 0), bw - (i == k ? 4 : 0), BAND - (i == k ? 4 : 0), d.mode == 1 ? 0xff000000 | Chords.color(e.chords.name[i]) : i % 2 == 0 ? 0xfff3deab : 0xffd9bf92);
                float left = (float) Math.max(0, x) + 9, room = (float) Math.min(w, x + bw) - left - 5;
                if (room < 12) continue;
                if (d.mode == 1) {
                    float size = Math.min(28, 28 * room / Math.max(1, a.width(e.chords.name[i], 28)));
                    if (size >= 9) a.text(e.chords.name[i], ed.ox + left, Editor.TOP + TOP + BAND / 2, size, Art.INK, -1, false, false);
                } else {
                    List<String> l = wrap(e.lyrics.get(i).text, 14, room, 5);
                    for (int j = 0; j < l.size(); j++) a.text(l.get(j), ed.ox + left, Editor.TOP + TOP + BAND / 2 + (j - (l.size() - 1) / 2f) * 17, 14, Art.INK, -1, false, false);
                }
            }
            int ms = d.atMs();
            if (k >= 0) handle(at(d.mode == 1 ? e.chords.ms[k] : e.lyrics.get(k).start), TOP + BAND, w);
            if (k < 0 || (d.mode == 1 ? e.chords.ms[k] : e.lyrics.get(k).start) != ms) for (float y = RULER; y < RULER + H * 0.76f; y += 9) ed.bit(at(ms) - 1, y, 2, 5, Art.CREAM);
        }
        if (busy != 0) big(w);
    }
    private void beats(Edit e, int k, float w) {
        int n = 0, b = 0;
        final float y = Editor.TOP + RULER + H * 0.32f;
        for (int i = 0; i < e.beats.length; i++) {
            while (b < e.bars.length && e.bars[b] < i) b++;
            n = b < e.bars.length && e.bars[b] == i ? 1 : n + 1;
            double x = ed.x(i * (double) Transcriber.RES);
            if (x < 12) continue;
            if (x > w - 12) break;
            float cx = ed.ox + (float) x;
            if (i == k && x > 20 && x < w - 20) g.a.circle(cx, y, 21, Art.RED);
            g.a.text("" + n, cx, y, n == 1 ? 28 : 20, i == k || n == 1 ? Art.CREAM : 0xd0ffe9c0, 0, false, i != k);
        }
        handle(ed.x(k * (double) Transcriber.RES), RULER + H * 0.6f, w);
    }
    // As notas, miúdas, só para se achar
    private void mini(int[][] l, float w) {
        float y = RULER + H * 0.8f, s = H * 0.19f / 5;
        for (int[] n : l) {
            double x = ed.x(n[0]), z = n[1] > 0 ? ed.x(n[0] + n[1]) : x;
            if (x > w) break;
            if (z < 0) continue;
            for (int i = 0; i < 5; i++) if ((n[2] >> i & 1) != 0) ed.bit(x - 3, y + i * s, Math.max(6, z - x), s - 1, 0xff000000 | Editor.RGB[i]);
        }
    }
    // Marcando: o que tocar agora, grande, por cima das notas miúdas
    private void big(float w) {
        final float y = RULER + H * 0.62f, cx = ed.ox + w / 2, top = Editor.TOP + y;
        ed.bit(0, y, w, H * 0.38f, 0xeb140a07);
        if (busy == 2) { g.a.text(taps.isEmpty() ? "Toque aqui em cada batida" : "" + taps.size(), cx, top + H * 0.19f, 24, Art.CREAM, 0, true, false); return; }
        List<Lyrics.Line> l = Track.own(ed.desk.doc);
        int k = Math.min(l.size() - 1, Track.verseNext(ed.desk.doc, ed.desk.ms));
        g.a.text("Toque aqui quando começar:", cx, top + H * 0.08f, 13, 0xffff9a3c, 0, false, false);
        g.a.text(g.a.fit(l.get(k).text, 20, w - 24), cx, top + H * 0.2f, 20, Art.CREAM, 0, false, false);
        if (k + 1 < l.size()) g.a.text(g.a.fit(l.get(k + 1).text, 13, w - 24), cx, top + H * 0.31f, 13, 0xa0ffe9c0, 0, false, false);
    }
    private List<String> wrap(String text, float size, float room, int most) {
        List<String> out = new ArrayList<>();
        String cur = "";
        for (String s : text.split(" ")) {
            if (!cur.isEmpty() && g.a.width(cur + " " + s, size) > room) { out.add(cur); cur = s; } else cur = cur.isEmpty() ? s : cur + " " + s;
        }
        out.add(cur);
        while (out.size() > most) { out.remove(out.size() - 1); if (out.size() == most) out.set(most - 1, out.get(most - 1) + "..."); }
        for (int i = 0; i < out.size(); i++) out.set(i, g.a.fit(out.get(i), size, room));
        return out;
    }
    // Onde o dedo pega para arrastar
    private void handle(double x, float y, float w) {
        if (x < 11 || x > w - 11) return;
        float cx = ed.ox + (float) x, len = H * 0.11f, cy = Editor.TOP + y + len;
        ed.bit(x - 1, y, 2, len, Art.CREAM);
        g.a.circle(cx, cy, 11, Art.CREAM);
        for (int s = -1; s <= 1; s += 2) g.a.quad(cx + s * 8, cy, cx + s * 2, cy - 5, cx + s * 2, cy + 5, cx + s * 8, cy, Art.INK);
    }
    /** O que veio de fora do jogo: UTF-8 ou, dos programas antigos, Windows-1252. */
    static String decode(byte[] b) {
        String s;
        try { s = java.nio.charset.Charset.forName("UTF-8").newDecoder().decode(java.nio.ByteBuffer.wrap(b)).toString(); }
        catch (java.nio.charset.CharacterCodingException e) { s = new String(b, java.nio.charset.Charset.forName("windows-1252")); }
        return s.startsWith("\ufeff") ? s.substring(1) : s;
    }
}
