package br.guitarrero;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;

/** A turma e a música: em que passo ela anda e onde é o solo vocal. Igual a web/js/acts.js, conferido por roteiro. */
final class Acts {
    private static final int FAST = 600, GAP = 4000, LEAST = 2500;

    /** Batidas da música em cada passo da turma: 1, 2 ou 4. */
    static int pace(int[] beats) {
        int n = beats.length - 1;
        double gap = n > 0 ? (double) (beats[n] - beats[0]) / n : FAST;
        return gap * 2 < FAST ? 4 : gap < FAST ? 2 : 1;
    }

    /** Onde há voz, [início, fim] em ms: o que veio marcado nas notas ou, sem marca, cada verso pelo tempo de cantá-lo. */
    static long[][] voices(int[][] marked, List<Lyrics.Line> lyrics) {
        long[][] out = new long[marked != null ? marked.length : lyrics.size()][];
        for (int i = 0; i < out.length; i++) {
            if (marked != null) out[i] = new long[] {marked[i][0], marked[i][1]};
            else { Lyrics.Line l = lyrics.get(i); out[i] = new long[] {l.start, Math.min(l.end, l.start + Math.max(1200, 160L * l.text.length()))}; }
        }
        return out;
    }
    /** A boca de quem canta: o quanto abre a cada BEAT ms desde at, de 0 a 9; null: não se sabe, e ela segue voices. */
    static final class Mouth {
        static final int BEAT = 50;
        final int at;
        final byte[] v;
        Mouth(int at, byte[] v) { this.at = at; this.v = v; }

        /** heard: a curva que veio nas notas, com at; sem ela, as sílabas da melodia. */
        static Mouth of(int at, String heard, int[][] melody, int[][] voice) {
            if (heard != null) {
                byte[] v = new byte[heard.length()];
                for (int i = 0; i < v.length; i++) v[i] = (byte) (heard.charAt(i) - '0');
                return new Mouth(at, v);
            }
            if (melody == null || melody.length == 0) return null;
            int[] last = melody[melody.length - 1];
            byte[] v = new byte[(last[0] + last[1] + BEAT - 1) / BEAT + 1];
            if (voice != null) for (int[] s : voice) for (int i = (s[0] + BEAT - 1) / BEAT; i * BEAT < s[1] && i < v.length; i++) v[i] = 3;
            for (int[] m : melody) {                        // abre no ataque, vai fechando, e quase fecha antes da próxima
                int a = (int) Math.round(m[0] / (double) BEAT), n = Math.max(1, (int) Math.round(m[1] / (double) BEAT));
                for (int i = 0; i < n && a + i < v.length; i++) v[a + i] = (byte) (n > 1 && i == n - 1 ? 2 : (m[2] != 0 ? 8 : 6) - Math.min(3, i >> 1));
            }
            return new Mouth(0, v);
        }
        private int in(int i) { return i >= 0 && i < v.length ? v[i] : 0; }
        /** Abertura da boca nesta hora, de 0 a 4096, sem degraus; -1: não se sabe. */
        static int gape(Mouth m, double now) {
            if (m == null) return -1;
            double x = (now - m.at) / BEAT;
            int i = (int) Math.floor(x), a = m.in(i), b = m.in(i + 1);
            double k = a + (b - a) * (x - i);
            return k > 0 ? (int) Math.min(4096, Math.round(700 + 377 * k)) : 0;
        }
    }
    /** Solo vocal, [início, fim] em ms: o que veio marcado nas notas ou, sem marca, os versos num vazio das notas do Expert. */
    static long[][] vocals(int[][] marked, JSONArray expert, List<Lyrics.Line> lyrics) throws JSONException {
        List<long[]> out = new ArrayList<>();
        if (marked != null) {
            for (int[] v : marked) out.add(new long[] {v[0], v[1]});
            return out.toArray(new long[0][]);
        }
        long from = 0;
        for (int i = 0; i <= expert.length(); i++) {
            JSONArray n = i < expert.length() ? expert.getJSONArray(i) : null;
            long ms = n == null ? 1000000000 : n.getLong(0), a = -1, b = 0;
            if (ms - from >= GAP) for (Lyrics.Line l : lyrics) if (l.end > from + 300 && l.start < ms - 900) { if (a < 0) a = Math.max(from + 300, l.start - 400); b = l.end + 400; }
            b = Math.min(ms - 900, b);
            if (a >= 0 && b - a >= LEAST) out.add(new long[] {a, b});
            if (n != null) from = Math.max(from, ms + n.getLong(1));
        }
        return out.toArray(new long[0][]);
    }
    static boolean in(long[][] list, double now) { for (long[] v : list) if (now >= v[0] && now < v[1]) return true; return false; }
}
