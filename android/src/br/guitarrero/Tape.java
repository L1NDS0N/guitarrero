package br.guitarrero;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Eventos da partida, para outro aparelho refazê-la: quem toca anota e manda em lotes numerados; quem assiste junta e repete em Rules.replay.
 * Igual a web/js/tape.js, conferido por roteiro. Cada evento são três inteiros: hora na música (ms), tipo e valor.
 */
final class Tape {
    static final int HIT = 0, MISS = 1, SLIP = 2, SOFT = 3, LET = 4, STRAY = 5, STAR = 6, DARK = 7, GOT = 8, CAST = 9, HURT = 10, TAP = 11, SCORE = 12, ROCK = 13;
    static final int LOT = 70, WAIT = 2000;                 // eventos por lote (cabe em 2 KB); atraso de quem assiste
    static final int NEAR = 100;                            // ms entre lotes para a outra pessoa da sala, cada um com a sua marca (Rival)
    private static final int MARK = 500, GAP = 250, RUSH = 100, LAST = 6;      // ms entre marcas de placar, entre lotes e entre lotes atrasados; lotes no fim da música

    /** Lista de números que cresce, sem um objeto por número. */
    static final class Longs {
        long[] a = new long[768];
        int n;
        void add(long v) { if (n == a.length) a = Arrays.copyOf(a, n * 2); a[n++] = v; }
    }

    final Longs l = new Longs();
    private final int off, k;
    private int sent;
    private boolean on, near;
    private double at = -1e9, mark = -1e9;
    private long rock = -1;

    /** off: com outra gravação, quanto a daqui está deslocada; touch, split, easy, moons: o que Thumbs e Moons fizeram com as notas. */
    Tape(int off, boolean touch, boolean split, boolean easy, boolean moons, boolean pins) { this.off = off; k = touch ? 1 | (split ? 2 : 0) | (easy ? 4 : 0) | (moons ? 8 : 0) | (pins ? 16 : 0) : 0; }
    int count() { return l.n / 3; }

    void add(double now, int kind, long v) {
        long t = (long) Math.floor(now - off);
        l.add(l.n > 0 ? Math.max(t, l.a[l.n - 3]) : t); l.add(kind); l.add(v);
    }
    /** Meio em meio segundo, o placar de verdade: acerta o que quem assiste calculou e diz até onde a partida já foi. */
    private void note(Rules p) {
        mark = p.now;
        long r = (long) Math.floor(p.rock + 0.5);
        add(p.now, SCORE, p.score);
        if (r != rock) add(p.now, ROCK, rock = r);
    }
    private JSONObject lot() {
        int n = sent;
        sent = Math.min(count(), n + LOT);
        JSONArray e = new JSONArray();
        for (int i = n * 3; i < sent * 3; i++) e.put(l.a[i]);
        return Online.msg("ev", "n", n, "k", k, "e", e);
    }

    /** A cada quadro, no tempo t da tela: o lote para mandar agora, ou null. */
    JSONObject step(double t, Rules p) {
        if (p.now - mark >= MARK || near && t - at >= NEAR) note(p);
        int left = count() - sent;
        if (!on || left == 0 || t - at < (left > LOT ? RUSH : near ? NEAR : GAP)) return null;
        at = t;
        return lot();
    }
    /** Fim da música: o que ainda não foi. */
    List<JSONObject> end(Rules p) {
        List<JSONObject> out = new ArrayList<>();
        note(p);
        while (on && sent < count() && out.size() < LAST) out.add(lot());
        return out;
    }
    /** A sala diz se há alguém assistindo, qual é o próximo evento que ela espera e se a outra pessoa da sala vê esta esteira (near). */
    void back(boolean on, int next, boolean near) { this.on = on || near; this.near = near; sent = Math.max(0, Math.min(next, count())); }

    /** O lado de quem assiste: os eventos de uma pessoa, na ordem. */
    static final class Feed {
        final Longs l = new Longs();
        private int i, j;
        int combo;
        long score;
        /** false: falta um pedaço antes deste; é preciso pedir de novo. */
        boolean push(int n, JSONArray e) {
            int have = l.n;
            if (n * 3 > have) return false;
            for (int j = have - n * 3; j < e.length(); j++) l.add(e.optLong(j));
            return true;
        }
        /** Só o placar no tempo now, para quem não tem a música: anda à parte do resto. */
        Feed sum(double now) {
            for (; j < l.n && l.a[j] <= now; j += 3) {
                int kind = (int) l.a[j + 1];
                if (kind == HIT) combo++; else if (kind == MISS || kind == SLIP || kind == STRAY) combo = 0; else if (kind == SCORE) score = l.a[j + 2];
            }
            return this;
        }
        /** Do começo outra vez: a partida será refeita por outra Rules. */
        void rewind() { i = 0; }
        /** Leva p até o tempo now, sem passar do que já chegou. */
        void step(Rules p, double now) { i = p.replay(now, l, i); }
    }
}
