package br.guitarrero;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;

/** Acordes, letra e batidas no editor: contas puras, por cima de Edit. É web/js/track.js, função por função (tests/edit_test.mjs). */
final class Track {
    private static final int RES = Transcriber.RES;
    static final int GAP = 100;                             // ms entre dois começos de acorde ou de verso
    private static final int NEAR = 60, FAST = 240, SLOW = 1500, MAX = 200, LINES = 400;      // NEAR: ms entre duas batidas; FAST e SLOW: a batida mais curta e a mais longa que ainda se dobram ou cortam ao meio
    private Track() { }
    static int last(Edit e) { return e.beats[e.beats.length - 1]; }
    private static long clamp(long v, long a, long b) { return Math.max(a, Math.min(b, v)); }

    /* ---------------------------------------------- acordes */

    private static Edit put(Edit e, Chords c) { c = c.merged(); return c.same(e.chords) ? e : e.chords(c); }
    /** O acorde que começa a menos de GAP dali, ou -1. */
    static int chordNear(Edit e, int ms) { for (int i = 0; i < e.chords.ms.length; i++) if (Math.abs(e.chords.ms[i] - ms) < GAP) return i; return -1; }
    /** Põe um acorde; em cima do começo de outro, troca aquele. */
    static Edit putChord(Edit e, int ms, String name) {
        if (ms < 0 || ms > last(e)) return e;
        int near = chordNear(e, ms), n = e.chords.ms.length, k = e.chords.at(ms) + 1;
        if (near >= 0) return nameChord(e, near, name);
        int[] t = new int[n + 1]; String[] s = new String[n + 1];
        for (int i = 0; i <= n; i++) { t[i] = i == k ? ms : e.chords.ms[i < k ? i : i - 1]; s[i] = i == k ? name : e.chords.name[i < k ? i : i - 1]; }
        return put(e, new Chords(t, s));
    }
    static Edit nameChord(Edit e, int i, String name) {
        if (i < 0) return e;
        String[] s = e.chords.name.clone();
        s[i] = name;
        return put(e, new Chords(e.chords.ms, s));
    }
    /** Tira um acorde: o de antes segue até o próximo. */
    static Edit takeChord(Edit e, int i) {
        if (i < 0) return e;
        int n = e.chords.ms.length - 1;
        int[] t = new int[n]; String[] s = new String[n];
        for (int k = 0; k < n; k++) { t[k] = e.chords.ms[k < i ? k : k + 1]; s[k] = e.chords.name[k < i ? k : k + 1]; }
        return put(e, new Chords(t, s));
    }
    /** Muda a hora em que ele entra, sem passar dos vizinhos. */
    static Edit moveChord(Edit e, int i, int ms) {
        int[] l = e.chords.ms;
        int a = i > 0 ? l[i - 1] + GAP : 0, b = i + 1 < l.length ? l[i + 1] - GAP : last(e);
        if (i < 0 || a > b) return e;
        l = l.clone();
        l[i] = (int) clamp(ms, a, b);
        return put(e, new Chords(l, e.chords.name));
    }

    /* ---------------------------------------------- letra */

    private static long span(String s) { return Math.max(4000, 160L * s.length()); }     // quanto um verso fica na tela, se outro não vier antes; igual ao do .lrc
    static String clean(String s) {                         // os espaços são os do \s do navegador
        s = s.replaceAll("[\\s\\u000b\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff]+", " ").trim();
        return s.length() > MAX ? s.substring(0, MAX).trim() : s;
    }
    static JSONArray json(List<Lyrics.Line> l) { JSONArray a = new JSONArray(); for (Lyrics.Line v : l) a.put(new JSONArray().put(v.start).put(v.end).put(v.text)); return a; }
    static boolean same(List<Lyrics.Line> a, List<Lyrics.Line> b) {
        if (a == null || b == null || a.size() != b.size()) return a == b;
        for (int i = 0; i < a.size(); i++) { Lyrics.Line x = a.get(i), y = b.get(i); if (x.start != y.start || x.end != y.end || !x.text.equals(y.text)) return false; }
        return true;
    }
    private static Edit put(Edit e, List<Lyrics.Line> l) { return same(e.lyrics, l) ? e : e.lyrics(l); }
    static List<Lyrics.Line> own(Edit e) { return e.lyrics == null ? new ArrayList<>() : new ArrayList<>(e.lyrics); }
    private static void set(List<Lyrics.Line> l, int i, long start, long end) { l.set(i, new Lyrics.Line(start, end, l.get(i).text)); }
    private static long until(List<Lyrics.Line> l, int i) { long b = l.get(i).start + span(l.get(i).text); return i + 1 < l.size() ? Math.min(b, l.get(i + 1).start) : b; }
    private static void fit(List<Lyrics.Line> l, int i) { set(l, i, l.get(i).start, until(l, i)); }
    static int before(List<Lyrics.Line> l, long ms) { int i = -1; while (l != null && i + 1 < l.size() && l.get(i + 1).start <= ms) i++; return i; }
    /** O verso que está na tela em ms, ou -1. */
    static int verseAt(Edit e, int ms) { int i = before(e.lyrics, ms); return i >= 0 && ms < e.lyrics.get(i).end ? i : -1; }
    /** O verso de agora ou, entre dois, o que vem; passado o último, o número de versos. */
    static int verseNext(Edit e, int ms) { int i = verseAt(e, ms); return i < 0 ? before(e.lyrics, ms) + 1 : i; }
    // Verso i com outro começo: o fim dele e o do anterior, que ia até ele, acompanham
    private static List<Lyrics.Line> settle(List<Lyrics.Line> l, int i, long was) {
        fit(l, i);
        if (i > 0) { Lyrics.Line p = l.get(i - 1); if (p.end == was) fit(l, i - 1); else set(l, i - 1, p.start, Math.min(p.end, l.get(i).start)); }
        return l;
    }
    static Edit putVerse(Edit e, int ms, String text) {
        String s = clean(text);
        List<Lyrics.Line> l = own(e);
        if (s.isEmpty() || ms < 0 || ms >= last(e)) return e;
        for (Lyrics.Line v : l) if (Math.abs(v.start - ms) < GAP) return e;
        int i = before(l, ms) + 1;
        l.add(i, new Lyrics.Line(ms, 0, s));
        return put(e, settle(l, i, -1));
    }
    /** Troca as palavras; sem nenhuma, o verso sai. */
    static Edit textVerse(Edit e, int i, String text) {
        String s = clean(text);
        if (s.isEmpty()) return takeVerse(e, i);
        List<Lyrics.Line> l = own(e);
        if (l.get(i).text.equals(s)) return e;
        l.set(i, new Lyrics.Line(l.get(i).start, 0, s));
        fit(l, i);
        return put(e, l);
    }
    static Edit takeVerse(Edit e, int i) {
        if (i < 0) return e;
        List<Lyrics.Line> l = own(e);
        long was = l.remove(i).start;
        if (i > 0 && l.get(i - 1).end == was) fit(l, i - 1);
        return put(e, l);
    }
    /** Muda o começo do verso, sem passar dos vizinhos. */
    static Edit moveVerse(Edit e, int i, int ms) {
        List<Lyrics.Line> l = own(e);
        if (i < 0) return e;
        long was = l.get(i).start, a = i > 0 ? l.get(i - 1).start + GAP : 0, b = (i + 1 < l.size() ? l.get(i + 1).start : last(e)) - GAP;
        if (a > b || was == clamp(ms, a, b)) return e;
        set(l, i, clamp(ms, a, b), 0);
        return put(e, settle(l, i, was));
    }
    /** O verso i começa agora. Os seguintes que ficariam para trás se apertam entre ele e o fim da música, na mesma ordem. */
    static Edit markVerse(Edit e, int i, int ms) {
        List<Lyrics.Line> l = own(e);
        int n = l.size() - i - 1, end = last(e);
        if (n < 0 || ms < (i > 0 ? l.get(i - 1).start + GAP : 0) || ms > end - GAP * (n + 1)) return e;
        long was = l.get(i).start, len = span(l.get(i).text);
        set(l, i, ms, 0);
        if (n > 0 && l.get(i + 1).start < ms + GAP) {
            long from = l.get(i + 1).start, room = Math.max(1, end - from), to = ms + len + GAP * n > end ? ms + GAP : ms + len, left = end - to - GAP * n;
            for (int k = i + 1; k < l.size(); k++) set(l, k, to + GAP * (k - i - 1) + Math.max(0, Math.min(room, l.get(k).start - from)) * left / room, 0);
            for (int k = i + 1; k < l.size(); k++) fit(l, k);
        }
        return put(e, settle(l, i, was));
    }
    /** A letra toda, by ms para depois; se não couber na música, nada muda. */
    static Edit slide(Edit e, long by) {
        List<Lyrics.Line> l = own(e);
        if (l.isEmpty() || l.get(0).start + by < 0 || l.get(l.size() - 1).start + by >= last(e)) return e;
        for (int i = 0; i < l.size(); i++) set(l, i, l.get(i).start + by, l.get(i).end + by);
        return put(e, l);
    }
    static boolean timed(String text) { return !Lyrics.parse(text, 0).isEmpty(); }
    /** Texto de fora no lugar da letra: com tempos (.lrc), como está, contado de lead; sem tempos, um verso por linha, espalhados por igual, para a pessoa marcar. */
    static Edit bring(Edit e, String text, int lead) {
        List<Lyrics.Line> l = new ArrayList<>();
        if (timed(text)) {
            for (Lyrics.Line v : Lyrics.parse(text, lead)) if (v.start < last(e)) l.add(new Lyrics.Line(v.start, v.end, clean(v.text)));
            return l.isEmpty() ? e : put(e, l);
        }
        for (String s : text.split("\r\n|\r|\n")) { s = clean(s); if (!s.isEmpty() && !s.matches("\\[.*\\]")) l.add(new Lyrics.Line(0, 0, s)); }       // [Refrão] é placa, não verso
        int n = l.size();
        long from = clamp(lead, 0, last(e)), step = n == 0 ? 0 : (last(e) - from) / n;
        if (n == 0 || n > LINES || step < GAP) return e;
        for (int i = 0; i < n; i++) { long a = from + i * step; set(l, i, a, a + Math.min(step, span(l.get(i).text))); }
        return put(e, l);
    }
    static Edit mute(Edit e) { return put(e, new ArrayList<Lyrics.Line>()); }

    /* ---------------------------------------------- batidas */

    /** A batida mais perto de ms. */
    static int beatAt(Edit e, int ms) {
        int[] b = e.beats;
        int i = new Chords(b, null).at(ms);
        return i < 0 ? 0 : i + 1 < b.length && b[i + 1] - ms < ms - b[i] ? i + 1 : i;
    }
    /** Quantas batidas tem o compasso da batida k. */
    static int per(Edit e, int k) {
        int[] l = e.bars;
        int i = -1;
        for (int b : l) if (b <= k) i++;
        return i < 0 || l.length < 2 ? 4 : i + 1 < l.length ? l[i + 1] - l[i] : l[i] - l[i - 1];
    }
    private static int[] ints(List<Integer> l) { int[] a = new int[l.size()]; for (int i = 0; i < a.length; i++) a[i] = l.get(i); return a; }
    private static int[] bars(List<Integer> l, int from, int n, int count) { for (int i = from; i < count; i += n) l.add(i); return ints(l); }
    private static List<Integer> under(int[] bars, int k) { List<Integer> l = new ArrayList<>(); for (int b : bars) if (b < k) l.add(b); return l; }
    /** Da batida k em diante, compassos de n batidas; os de antes ficam. */
    static Edit meter(Edit e, int k, int n) { int[] b = bars(under(e.bars, k), k, n, e.beats.length); return Arrays.equals(b, e.bars) ? e : e.beats(e.beats, b); }

    // Batidas noutros instantes, e as notas vão com elas: a nota da terceira batida continua na terceira batida. O acorde também
    private static Edit carry(Edit e, int[] beats) {
        int[] old = e.beats, t = e.chords.ms.clone();
        int n = old.length - 1;
        if (Arrays.equals(old, beats)) return e;
        Edit next = e.beats(beats, e.bars);
        for (int i = 0; i < t.length; i++) t[i] = t[i] <= old[0] ? Math.max(0, t[i] + beats[0] - old[0]) : t[i] >= old[n] ? t[i] + beats[n] - old[n] : (int) Math.round(next.ms(e.tick(t[i])));
        return next.chords(new Chords(t, e.chords.name));
    }
    /** Uma batida só, sem passar das vizinhas. */
    static Edit moveBeat(Edit e, int k, int ms) {
        int[] b = e.beats.clone();
        int lo = k > 0 ? b[k - 1] + NEAR : 0, hi = k + 1 < b.length ? b[k + 1] - NEAR : b[k] + 1000;
        if (lo > hi) return e;
        b[k] = (int) clamp(ms, lo, hi);
        return carry(e, b);
    }
    /** Todas, by ms para depois. */
    static Edit shiftBeats(Edit e, int by) {
        int[] b = e.beats.clone();
        if (b[0] + by < 0) return e;
        for (int i = 0; i < b.length; i++) b[i] += by;
        return carry(e, b);
    }
    // Outra grade por baixo das mesmas notas: cada uma continua no instante em que estava
    private static Edit regrid(Edit e, int[] beats, int[] bars) {
        Edit next = e.beats(beats, bars);
        int[][][] all = new int[4][][];
        for (int d = 0; d < 4; d++) {
            List<int[]> l = new ArrayList<>();
            for (int[] n : e.notes[d]) { int a = next.tickOf((int) Math.round(e.ms(n[0]))); l.add(new int[] {a, n[1] > 0 ? next.tickOf((int) Math.round(e.ms(n[0] + n[1]))) - a : 0, n[2]}); }
            all[d] = Edit.tidy(l, next.end());
        }
        return next.notes(all);
    }
    private static int middle(int[] b) { int[] g = new int[b.length - 1]; for (int i = 0; i < g.length; i++) g[i] = b[i + 1] - b[i]; Arrays.sort(g); return g[b.length - 1 >> 1]; }
    /** O dobro de batidas: uma no meio de cada duas. Cada compasso vira dois. */
    static Edit twice(Edit e) {
        int[] b = e.beats, beats = new int[b.length * 2 - 1];
        if (middle(b) < FAST) return e;
        for (int i = 0; i < beats.length; i++) beats[i] = i % 2 == 0 ? b[i / 2] : (b[i / 2] + b[i / 2 + 1]) / 2;
        List<Integer> bars = new ArrayList<>();
        for (int i = 0; i < e.bars.length; i++) {
            int v = e.bars[i], n = per(e, v), z = i + 1 < e.bars.length ? e.bars[i + 1] * 2 : Integer.MAX_VALUE;
            for (int x = 2 * v; x <= 2 * v + n; x += n) if (x < beats.length && x < z) bars.add(x);
        }
        return regrid(e, beats, ints(bars));
    }
    /** Metade: fica uma sim, outra não, contando do primeiro compasso. A primeira e a última da música ficam sempre. */
    static Edit half(Edit e) {
        int[] b = e.beats;
        int one = e.bars.length > 0 ? e.bars[0] : 0, n = per(e, one), at = 0;
        if (middle(b) > SLOW || b.length < 5) return e;
        List<Integer> beats = new ArrayList<>();
        for (int i = 0; i < b.length; i++) if ((i - one) % 2 == 0 || i == 0 || i == b.length - 1) { if (i == one) at = beats.size(); beats.add(b[i]); }
        return regrid(e, ints(beats), bars(new ArrayList<Integer>(), at, n, beats.size()));
    }
    /** O andamento que a pessoa bateu: {começo, passo, quantas}, reta que passa mais perto dos toques; batida pulada não atrapalha. null: poucos toques, ou rápidos ou lentos demais. */
    static double[] pace(int[] taps) {
        List<Integer> k = new ArrayList<>();
        for (int i = 0; i < taps.length; i++) if (i == 0 || taps[i] - taps[i - 1] >= 150) k.add(taps[i]);
        int[] t = ints(k), gaps = new int[Math.max(0, t.length - 1)], at = new int[t.length];
        for (int i = 0; i < gaps.length; i++) gaps[i] = t[i + 1] - t[i];
        Arrays.sort(gaps);
        if (t.length < 4) return null;
        int mid = gaps[gaps.length >> 1];
        if (mid > 2000) return null;
        for (int i = 1; i < t.length; i++) at[i] = at[i - 1] + (int) Math.max(1, Math.round((double) (t[i] - t[i - 1]) / mid));
        double si = 0, st = 0, sii = 0, sit = 0;
        for (int i = 0; i < t.length; i++) { si += at[i]; st += t[i]; sii += at[i] * at[i]; sit += (double) at[i] * t[i]; }
        double step = (t.length * sit - si * st) / (t.length * sii - si * si);
        return step < 200 || step > 2000 ? null : new double[] {(st - step * si) / t.length, step, at[at.length - 1] + 1};
    }
    /** Batidas no andamento batido, só no trecho dos toques ou na música toda (all). O primeiro toque é o 1 do compasso. */
    static Edit tempo(Edit e, int[] taps, boolean all) {
        double[] p = pace(taps);
        int[] b = e.beats;
        int z = last(e);
        if (p == null) return e;
        int n = per(e, beatAt(e, taps[0])), k0 = 0, k1 = (int) p[2] - 1;
        if (all) { k0 = (int) Math.ceil((b[0] - p[0]) / p[1]); k1 = (int) Math.floor((z - p[0]) / p[1]); }
        while (Math.round(p[0] + k0 * p[1]) < 0) k0++;
        List<Integer> mid = new ArrayList<>(), beats = new ArrayList<>();
        for (int k = k0; k <= k1; k++) mid.add((int) Math.round(p[0] + k * p[1]));
        if (mid.size() < 2) return e;
        double near = p[1] / 2;
        int a = mid.get(0), y = mid.get(mid.size() - 1);
        if (all) { if (a - b[0] >= 30) beats.add(b[0]); }   // as pontas ficam, senão as notas de fora da grade se amontoariam nelas
        else for (int i = 0; i < b.length; i++) if (b[i] <= a - near || i == 0 && b[i] <= a - 30) beats.add(b[i]);
        int one = beats.size() - k0, wrap = (one % n + n) % n;       // one: onde caiu o primeiro toque
        beats.addAll(mid);
        if (all) { if (z - y >= 30) beats.add(z); }
        else for (int i = 0; i < b.length; i++) if (b[i] >= y + near || i == b.length - 1 && b[i] >= y + 30) beats.add(b[i]);
        int[] next = ints(beats);
        if (Arrays.equals(next, b)) return e;
        return regrid(e, next, all || one < 0 ? bars(new ArrayList<Integer>(), wrap, n, next.length) : bars(under(e.bars, one), one, n, next.length));
    }
}
