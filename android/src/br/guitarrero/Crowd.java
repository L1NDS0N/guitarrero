package br.guitarrero;

import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Plateia da sala da Wi-Fi: os eventos da partida de cada pessoa, conferidos um a um. Igual a server/crowd.js, por roteiro.
 * Aqui também se confere o que a sala manda a quem assiste, porque o anfitrião é o aparelho de outra pessoa.
 */
final class Crowd {
    static final int SEATS = 6, RATE = 15, PACE = 200, CHUNK = 300;      // pessoas; mensagens por segundo de cada uma; ms entre entregas; eventos por entrega
    static final int MOST = 16000;
    static final List<String> CHEERS = Arrays.asList("palma", "assobio", "fogo");      // reações da plateia
    private static final String[] SAID = {"Palmas", "Assobio", "Fogo"};
    static final int CALM = 1500, SUM = 500, SHOWN = 2200;               // ms entre duas da mesma pessoa; ms que a sala junta antes de mandar; ms na tela

    /** Conta de reações que chegou: uma por tipo, e pelo menos uma. */
    static boolean cheer(JSONObject m) {
        JSONArray n = m.optJSONArray("n");
        long sum = 0;
        for (int i = 0; n != null && i < n.length(); i++) { long v = whole(n.opt(i), 0, 100); if (v < 0) return false; sum += v; }
        return n != null && n.length() == CHEERS.size() && sum > 0;
    }
    /** O botão da reação i, com quantas vieram agora. */
    static String said(int i, int n) { return SAID[i] + (n > 0 ? " ×" + n : ""); }
    /** A que mais veio: "Palmas" ou "Palmas ×3". */
    static String said(JSONArray n) {
        int top = 0;
        for (int i = 1; i < n.length(); i++) if (n.optInt(i) > n.optInt(top)) top = i;
        return said(top, n.optInt(top) > 1 ? n.optInt(top) : 0);
    }
    private static final int BAD = 5, KINDS = 14, AHEAD = 3000;          // lotes ruins até desistir; ms que um evento pode estar adiantado

    /** Inteiro de verdade entre a e b; Long.MIN_VALUE se não for. */
    private static long whole(Object v, long a, long b) {
        double d = v instanceof Number ? ((Number) v).doubleValue() : Double.NaN;
        return d == Math.rint(d) && d >= a && d <= b ? (long) d : Long.MIN_VALUE;
    }

    /** Eventos de uma pessoa numa partida: três inteiros cada (hora na música, tipo, valor). */
    static final class Log {
        final Tape.Longs l = new Tape.Longs();
        int k;
        private int bad;
        private final boolean[] done;
        private final long[] max;
        Log(long score, int notes, int lanes) {
            done = new boolean[notes];
            max = new long[] {notes - 1, notes - 1, notes - 1, notes - 1, lanes - 1, lanes - 1, 0, 0, 2, 0, 23, 4, score, 1000};
        }
        int next() { return l.n / 3; }

        /** Guarda o lote m, que chegou no tempo now da música. 1: entrou algo; 0: nada novo, ou não serve; -1: falta um pedaço antes dele. */
        int add(JSONObject m, long now) {
            if (bad >= BAD) return 0;
            JSONArray e = m.optJSONArray("e");
            int size = e == null ? 0 : e.length();
            if (size == 0 || size % 3 != 0 || size > Tape.LOT * 3 || !Lan.in(m, "n", 0, MOST) || !Lan.in(m, "k", 0, Thumbs.ALL)) { bad++; return 0; }
            int n = m.optInt("n"), from = (next() - n) * 3;
            if (from < 0) return -1;
            if (from >= size || next() + (size - from) / 3 > MOST) return 0;
            long last = l.n > 0 ? l.a[l.n - 3] : -10000;
            long[] in = new long[size - from];
            java.util.Set<Long> seen = new java.util.HashSet<>();
            for (int i = 0; i < in.length; i += 3) {
                long t = whole(e.opt(from + i), last, now + AHEAD), kind = whole(e.opt(from + i + 1), 0, KINDS - 1), v = kind < 0 ? -1 : whole(e.opt(from + i + 2), 0, max[(int) kind]);
                if (t == Long.MIN_VALUE || kind < 0 || v < 0 || kind < 3 && (done[(int) v] || !seen.add(v))) { bad++; return 0; }      // cada nota só se resolve uma vez
                in[i] = last = t; in[i + 1] = kind; in[i + 2] = v;
            }
            for (long v : seen) done[(int) v] = true;
            for (long v : in) l.add(v);
            k = m.optInt("k");
            return 1;
        }
    }

    /** Entrega da sala para quem assiste, inteira e com números possíveis; o que não existir na música, Rules.replay ignora. */
    static boolean tape(JSONObject m) {
        JSONArray e = m.optJSONArray("e");
        if (e == null || e.length() == 0 || e.length() % 3 != 0 || e.length() > CHUNK * 3 || !Lan.in(m, "who", 0, 1) || !Lan.in(m, "k", 0, Thumbs.ALL) || !Lan.in(m, "n", 0, MOST) || !(m.opt("at") instanceof Number)) return false;
        for (int i = 0; i < e.length(); i++) if (whole(e.opt(i), i % 3 == 0 ? -10000 : 0, i % 3 == 1 ? KINDS - 1 : 1000000000000L) == Long.MIN_VALUE) return false;
        return true;
    }

    private Crowd() { }
}
