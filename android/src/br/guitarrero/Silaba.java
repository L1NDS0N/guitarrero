package br.guitarrero;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** A sílaba que se canta agora, acesa na letra (#10): igual a web/js/silaba.js. */
final class Silaba {
    private static final String STRONG = "aeoáàâãéêóôõíú", WEAK = "iuüy";
    private static final List<String> NASAL = Arrays.asList("ão", "ãe", "õe"), PAIR = Arrays.asList("ch", "lh", "nh");
    private static final String FIRST = "bcdfgptv";
    private static final int EARLY = 250, REST = 1500, LEAST = 70;

    private static boolean vowel(char c) { return STRONG.indexOf(c) >= 0 || WEAK.indexOf(c) >= 0; }
    /** 0 consoante, 1 vogal, 2 vogal que começa outra sílaba. */
    private static int kind(String s, int a, int b, int i) {
        char c = s.charAt(i), was = i > a ? s.charAt(i - 1) : 0;
        boolean v = STRONG.indexOf(c) >= 0, w = WEAK.indexOf(c) >= 0;
        if (!v && !w) return 0;
        if (c == 'u' && (was == 'q' || was == 'g') && i + 1 < b && vowel(s.charAt(i + 1))) return 0;      // que, gui, água
        if (was == 0 || kind(s, a, b, i - 1) == 0) return 1;
        return v && !NASAL.contains("" + was + c) || w && i > a + 1 && kind(s, a, b, i - 2) > 0 && kind(s, a, b, i - 1) == 1 ? 2 : 1;
    }
    /** Onde acaba cada sílaba do texto, em letras. O espaço fica com a sílaba de antes. */
    static int[] syllables(String text) {
        StringBuilder low = new StringBuilder(text);
        for (int i = 0; i < low.length(); i++) low.setCharAt(i, Character.toLowerCase(low.charAt(i)));
        String s = low.toString();
        int[] out = new int[s.length() + 1];
        int n = 0;
        for (int a = 0; a < s.length();) {
            int b = s.indexOf(' ', a), from = -1;
            if (b < 0) b = s.length();
            for (int i = a; i < b; i++) {
                int k = kind(s, a, b, i);
                if (k == 0) continue;
                if (from >= 0 && (k == 2 || kind(s, a, b, i - 1) == 0)) {
                    int cut = i;
                    if (k != 2) {
                        cut = i - 1;
                        if (s.charAt(cut) == 'u' && cut > a && (s.charAt(cut - 1) == 'q' || s.charAt(cut - 1) == 'g')) cut--;
                        else if (cut > a && kind(s, a, b, cut - 1) == 0 && (PAIR.contains(s.substring(cut - 1, cut + 1)) || FIRST.indexOf(s.charAt(cut - 1)) >= 0 && "lr".indexOf(s.charAt(cut)) >= 0)) cut--;
                    }
                    out[n++] = cut; from = i;
                } else if (from < 0) from = i;
            }
            a = Math.min(s.length(), b + 1); out[n++] = a;
        }
        return Arrays.copyOf(out, n);
    }

    /** A hora de cada uma das n sílabas de um verso; null se a melodia não dá para tantas. */
    private static int[] times(int[][] melody, int first, int m, int n) {
        double[] sung = new double[m + 1];
        for (int i = 0; i < m; i++) sung[i + 1] = sung[i] + melody[first + i][1];
        double all = sung[m];
        if (m == 0 || n == 0 || all < LEAST * n) return null;
        boolean few = m < n;
        int a = few ? m : n, b = few ? n : m;
        double[][] cost = new double[a][b];
        int[][] from = new int[a][b];
        for (double[] c : cost) Arrays.fill(c, Double.POSITIVE_INFINITY);
        cost[0][0] = 0;
        for (int i = 1; i < a; i++) {
            double best = Double.POSITIVE_INFINITY;
            int at = 0;
            for (int j = i; j <= b - a + i; j++) {
                if (cost[i - 1][j - 1] < best) { best = cost[i - 1][j - 1]; at = j - 1; }
                cost[i][j] = best + Math.abs(few ? sung[i] - all * j / n : sung[j] - all * i / n); from[i][j] = at;
            }
        }
        int j = 0;
        for (int k = 0; k < b; k++) if (cost[a - 1][k] < cost[a - 1][j]) j = k;
        int[] pick = new int[a], out = new int[n];
        for (int i = a - 1; i >= 0; i--) { pick[i] = j; j = from[i][j]; }
        if (!few) { for (int i = 0; i < n; i++) out[i] = melody[first + pick[i]][0]; return out; }
        for (int i = 0; i < m; i++) {
            int end = i + 1 < m ? pick[i + 1] : n;
            for (int k = pick[i]; k < end; k++) out[k] = melody[first + i][0] + melody[first + i][1] * (k - pick[i]) / (end - pick[i]);
        }
        return out;
    }

    /** De cada verso, {até que letra, ms}..., ou null para o que não acende. */
    static int[][][] light(List<Lyrics.Line> lines, int[][] melody) {
        int[][][] out = new int[lines.size()][][];
        if (melody == null || melody.length == 0) return out;
        int i = 0;
        for (int k = 0; k < out.length; k++) {
            Lyrics.Line l = lines.get(k);
            int[] ends = syllables(l.text);
            long till = k + 1 < out.length ? Math.min(l.end, lines.get(k + 1).start - EARLY) : l.end;
            while (i < melody.length && melody[i][0] < l.start - EARLY) i++;
            int first = i;
            for (; i < melody.length && melody[i][0] < till; i++)
                if (i > first && i - first >= ends.length && melody[i][0] - melody[i - 1][0] - melody[i - 1][1] > REST) break;      // depois do silêncio já é outra coisa
            int[] at = times(melody, first, i - first, ends.length);
            if (at == null) continue;
            out[k] = new int[ends.length][];
            for (int n = 0; n < ends.length; n++) out[k][n] = new int[] {ends[n], at[n]};
        }
        return out;
    }
    /** Da linha acesa, onde começa a sílaba de agora e, com end, onde acaba. */
    static int lit(int[][] row, double now, boolean end) {
        int n = 0;
        while (n < row.length && row[n][1] <= now) n++;
        return n == 0 || !end && n == 1 ? 0 : row[n - (end ? 1 : 2)][0];
    }
}
