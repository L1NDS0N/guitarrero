package br.guitarrero;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Edição das notas do Estúdio: contas puras, iguais às de web/js/edit.js função por função (o roteiro dos testes confere).
 * Cada nota é {tick, duração, máscara de 5 trilhas}, com 192 ticks por batida. Nada muda aqui dentro: toda operação devolve
 * um Edit novo, ou este mesmo quando nada mudou. Desfazer é guardar o anterior.
 * Acordes, letra e batidas são de Track; aqui eles só entram e saem do arquivo.
 */
final class Edit {
    private static final int RES = Transcriber.RES;
    static final int LEAST = RES / 8;                       // menor distância entre duas notas; mais perto que isso, é uma combinação

    private final Transcriber grid;
    private final int end;
    final int[][][] notes;                                  // Fácil, Médio, Difícil, Expert

    final int[] beats, bars;
    final Chords chords;                                    // vizinhos sempre diferentes
    final List<Lyrics.Line> lyrics;                         // null: a pessoa não pôs letra, e na partida vale a da internet

    private Edit(Transcriber grid, int[] beats, int[] bars, Chords chords, List<Lyrics.Line> lyrics, int[][][] notes) {
        this.grid = grid; this.beats = beats; this.bars = bars; this.chords = chords; this.lyrics = lyrics; this.end = (beats.length - 1) * RES; this.notes = notes;
    }
    private static Transcriber grid(int[] b) { double[] beats = new double[b.length]; for (int i = 0; i < b.length; i++) beats[i] = b[i]; return new Transcriber(beats); }
    Edit notes(int[][][] n) { return new Edit(grid, beats, bars, chords, lyrics, n); }
    Edit chords(Chords c) { return new Edit(grid, beats, bars, c, lyrics, notes); }
    Edit lyrics(List<Lyrics.Line> l) { return new Edit(grid, beats, bars, chords, l, notes); }
    /** Outras batidas, com as notas nos mesmos ticks. */
    Edit beats(int[] b, int[] bar) { return new Edit(b == beats ? grid : grid(b), b, bar, chords, lyrics, notes); }

    /* ---------------------------------------------- arquivo <-> notas */

    static Edit open(JSONObject chart) throws JSONException {
        int[] b = Library.ints(chart.getJSONArray("beats"));
        JSONArray c = chart.optJSONArray("chords"), v = chart.optJSONArray("lyrics");
        int[] ms = new int[c == null ? 0 : c.length()];
        String[] name = new String[ms.length];
        for (int i = 0; i < ms.length; i++) { ms[i] = c.getJSONArray(i).getInt(0); name[i] = c.getJSONArray(i).getString(1); }
        List<Lyrics.Line> verses = v == null ? null : new ArrayList<>();
        for (int i = 0; v != null && i < v.length(); i++) { JSONArray l = v.getJSONArray(i); verses.add(new Lyrics.Line(l.getLong(0), l.getLong(1), l.getString(2))); }
        Edit e = new Edit(grid(b), b, Library.ints(chart.getJSONArray("bars")), new Chords(ms, name).merged(), verses, new int[4][][]);
        for (int d = 0; d < 4; d++) {
            JSONArray l = chart.getJSONArray("notes").getJSONArray(d);
            List<int[]> out = new ArrayList<>();
            for (int i = 0; i < l.length(); i++) {
                JSONArray n = l.getJSONArray(i);
                int t = e.tickOf(n.getInt(0));
                out.add(new int[] {t, n.getInt(1) != 0 ? e.tickOf(n.getInt(0) + n.getInt(1)) - t : 0, n.getInt(5)});
            }
            e.notes[d] = tidy(out, e.end);
        }
        return e;
    }
    // O arquivo guarda ms inteiros; na volta, o que está a até 2 ticks da grade é da grade
    int tickOf(int ms) {
        int t = (int) Math.max(0, Math.round(grid.tickAt(ms))), g = (int) Math.round((double) t / LEAST) * LEAST;
        return Math.abs(t - g) <= 2 ? g : t;
    }
    private int last() {
        int last = 0;
        for (int[][] d : notes) if (d.length > 0) last = Math.max(last, d[d.length - 1][0]);
        return last;
    }
    /** O chart com estas notas. Dificuldade em que ninguém mexeu sai igual, número por número, e o que não é nota de guitarra (parts, letra...) passa intacto. */
    JSONObject close(JSONObject chart) throws JSONException {
        Edit was = open(chart);
        int last = last();
        boolean same = Arrays.equals(beats, was.beats);
        JSONArray all = new JSONArray();
        for (int d = 0; d < 4; d++) all.put(same && Arrays.deepEquals(notes[d], was.notes[d]) ? chart.getJSONArray("notes").getJSONArray(d) : grid.rows(notes[d], last, 0));
        JSONObject out = new JSONObject(chart.toString()).put("notes", all);
        for (String k : edits(was)) {
            if (k.equals("tuned")) out.put(k, 1);
            else if (k.equals("beats") || k.equals("bars")) out.put(k, new JSONArray(Arrays.toString(k.equals("beats") ? beats : bars)));
            else if (k.equals("chords")) out.put(k, chords.json());
            else if (lyrics == null) out.remove(k);
            else out.put(k, Track.json(lyrics));
        }
        return out;
    }
    /** O que mudou no arquivo além das notas, que vale para todos os instrumentos. tuned: as batidas são da pessoa, e refazer as notas não as troca. */
    List<String> edits(Edit was) {
        List<String> l = new ArrayList<>();
        if (!Arrays.equals(beats, was.beats) || !Arrays.equals(bars, was.bars)) l.addAll(Arrays.asList("beats", "bars", "tuned"));
        if (!chords.same(was.chords)) l.add("chords");
        if (!Track.same(lyrics, was.lyrics)) l.add("lyrics");
        return l;
    }
    /** Passa de um arquivo para outro o que a pessoa pode ter corrigido e que continua valendo quando as notas são refeitas. */
    static void keep(JSONObject from, JSONObject to) throws JSONException {
        if (from.optJSONArray("lyrics") != null) to.put("lyrics", from.getJSONArray("lyrics"));
        if (from.has("tuned")) for (String k : new String[] {"beats", "bars", "tuned"}) to.put(k, from.get(k));
    }
    /** A hora de cada acorde que é da pessoa: os que ela pôs, trocou ou moveu agora, e os que já eram dela. */
    static JSONArray mended(JSONArray chords, JSONObject was) throws JSONException {
        JSONArray out = new JSONArray(), old = was.optJSONArray("chords"), had = was.optJSONArray("mended");
        java.util.Set<String> mine = new java.util.HashSet<>(), same = new java.util.HashSet<>();
        for (int i = 0; had != null && i < had.length(); i++) mine.add("" + had.getInt(i));
        for (int i = 0; old != null && i < old.length(); i++) same.add(old.getJSONArray(i).getInt(0) + " " + old.getJSONArray(i).getString(1));
        for (int i = 0; i < chords.length(); i++) { int t = chords.getJSONArray(i).getInt(0); if (mine.contains("" + t) || !same.contains(t + " " + chords.getJSONArray(i).getString(1))) out.put(t); }
        return out;
    }
    /** Só batidas e acordes: as notas são da pessoa. */
    static JSONObject blank(JSONObject chart) throws JSONException {
        return new JSONObject(chart.toString()).put("notes", new JSONArray().put(new JSONArray()).put(new JSONArray()).put(new JSONArray()).put(new JSONArray()));
    }
    /** Total por dificuldade, para a ficha da música. */
    static int[] counts(JSONObject chart) throws JSONException {
        int[] n = new int[4];
        for (int i = 0; i < 4; i++) n[i] = chart.getJSONArray("notes").getJSONArray(i).length();
        return n;
    }

    private static boolean ints(JSONArray a) {
        for (int i = 0; i < a.length(); i++) if (!(a.opt(i) instanceof Integer) && !(a.opt(i) instanceof Long)) return false;
        return true;
    }
    /** O chart pode ser tocado e editado? Vale também para um sem notas. */
    static boolean check(JSONObject chart) {
        JSONArray b = chart == null ? null : chart.optJSONArray("beats"), bars = b == null ? null : chart.optJSONArray("bars"), n = b == null ? null : chart.optJSONArray("notes");
        if (bars == null || n == null || b.length() < 2 || !ints(b) || !ints(bars) || n.length() != 4) return false;
        for (int i = 0; i < b.length(); i++) if (b.optInt(i) < (i > 0 ? b.optInt(i - 1) : 0)) return false;
        for (int i = 0; i < bars.length(); i++) if (bars.optInt(i) < 0 || bars.optInt(i) >= b.length()) return false;
        for (int d = 0; d < 4; d++) {
            JSONArray l = n.optJSONArray(d);
            if (l == null) return false;
            for (int i = 0, was = 0; i < l.length(); i++) {
                JSONArray r = l.optJSONArray(i);
                if (r == null || r.length() != 7 || !ints(r) || r.optInt(0) < was || r.optInt(1) < 0) return false;
                for (int k = 0; k < 4; k++) if (r.optInt(3 + k) <= 0 || r.optInt(3 + k) >= 1 << Rules.COLS[k]) return false;
                was = r.optInt(0);
            }
        }
        return list(chart, "chords", 1) && list(chart, "lyrics", 2);
    }
    private static boolean list(JSONObject chart, String key, int n) {         // n inteiros e um texto, em cada linha
        if (chart.isNull(key)) return true;
        JSONArray c = chart.optJSONArray(key);
        if (c == null) return false;
        for (int i = 0; i < c.length(); i++) {
            JSONArray x = c.optJSONArray(i);
            if (x == null || x.length() != n + 1 || !(x.opt(n) instanceof String)) return false;
            for (int k = 0; k < n; k++) if (!(x.opt(k) instanceof Integer) && !(x.opt(k) instanceof Long)) return false;
        }
        return true;
    }

    /* ---------------------------------------------- operações */

    // Em ordem, sem duas no mesmo lugar, e a duração acaba antes da nota seguinte
    static int[][] tidy(List<int[]> list, int end) {
        int[][] in = list.toArray(new int[0][]);
        Arrays.sort(in, (a, b) -> Integer.compare(a[0], b[0]));
        List<int[]> out = new ArrayList<>();
        for (int[] n : in) {
            int[] was = out.isEmpty() ? null : out.get(out.size() - 1);
            if (was != null && n[0] - was[0] < LEAST) { was[1] = Math.max(was[1], n[1]); was[2] |= n[2]; } else out.add(n.clone());
        }
        for (int i = 0; i < out.size(); i++) { int[] n = out.get(i); n[1] = Math.max(0, Math.min(n[1], (i + 1 < out.size() ? out.get(i + 1)[0] : end) - n[0] - LEAST)); }
        return out.toArray(new int[0][]);
    }
    private Edit with(int d, List<int[]> list) {
        int[][] now = tidy(list, end);
        if (Arrays.deepEquals(now, notes[d])) return this;
        int[][][] all = notes.clone();
        all[d] = now;
        return notes(all);
    }
    private int find(int d, int tick) {
        for (int i = 0; i < notes[d].length; i++) if (Math.abs(notes[d][i][0] - tick) < LEAST) return i;
        return -1;
    }
    private boolean inside(int tick, int mask) { return tick >= 0 && tick <= end && mask > 0 && mask < 32; }
    private List<int[]> list(int d) { return new ArrayList<>(Arrays.asList(notes[d])); }

    /** Prende na grade: div 1 é a semibreve (4 batidas), 4 a batida, 16 a semicolcheia; 0 deixa livre. */
    static int snap(int tick, int div) {
        double step = div != 0 ? RES * 4.0 / div : 1;
        return (int) Math.max(0, Math.floor((tick + step / 2) / step) * step);
    }
    /** Põe uma nota; onde já há uma, as duas viram combinação. */
    Edit put(int d, int tick, int mask, int len) {
        if (!inside(tick, mask) || len < 0) return this;
        int i = find(d, tick);
        List<int[]> l = list(d);
        if (i < 0) l.add(new int[] {tick, len, mask});
        else l.set(i, new int[] {l.get(i)[0], Math.max(l.get(i)[1], len), l.get(i)[2] | mask});
        return with(d, l);
    }
    /** Tira a nota, ou só as trilhas de mask (31: todas). */
    Edit take(int d, int tick, int mask) {
        int i = find(d, tick);
        if (i < 0) return this;
        List<int[]> l = list(d);
        int[] n = l.remove(i);
        if ((n[2] & ~mask) != 0) l.add(i, new int[] {n[0], n[1], n[2] & ~mask});
        return with(d, l);
    }
    /** Leva a nota para outro instante e by trilhas para o lado; se não couber na esteira, nada muda. */
    Edit move(int d, int tick, int to, int by) {
        int i = find(d, tick);
        if (i < 0 || Math.abs(by) > 4) return this;
        int[] n = notes[d][i];
        int mask = by < 0 ? n[2] >> -by : n[2] << by;
        if (!inside(to, mask) || (by < 0 ? mask << -by : mask >> by) != n[2]) return this;
        List<int[]> l = list(d);
        l.remove(i);
        Edit next = with(d, l).put(d, to, mask, n[1]);
        return Arrays.deepEquals(next.notes[d], notes[d]) ? this : next;
    }
    /** Muda a duração, em ticks; para antes da nota seguinte. */
    Edit stretch(int d, int tick, int len) {
        int i = find(d, tick);
        if (i < 0 || len < 0) return this;
        List<int[]> l = list(d);
        l.set(i, new int[] {l.get(i)[0], len, l.get(i)[2]});
        return with(d, l);
    }
    /** As notas de from até antes de to, contadas de from; a longa não passa do fim do trecho. */
    List<int[]> copy(int d, int from, int to) {
        List<int[]> l = new ArrayList<>();
        for (int[] n : notes[d]) if (n[0] >= from && n[0] < to) l.add(new int[] {n[0] - from, Math.min(n[1], to - n[0]), n[2]});
        return l;
    }
    /** Põe o trecho copiado em tick, no lugar do que havia nos len ticks dali em diante. */
    Edit paste(int d, int tick, int len, List<int[]> clip) {
        List<int[]> l = new ArrayList<>();
        for (int[] n : notes[d]) if (n[0] < tick || n[0] >= tick + len) l.add(n);
        for (int[] n : clip) if (tick + n[0] <= end) l.add(new int[] {tick + n[0], n[1], n[2]});
        return with(d, l);
    }
    /** Refaz Fácil, Médio e Difícil a partir do Expert. */
    Edit ease() {
        int[][][] all = Arrays.copyOf(grid.easier(notes[3]), 4);
        all[3] = notes[3];
        return notes(all);
    }

    /* ---------------------------------------------- ajuda da tela (Desk) */

    int end() { return end; }
    double ms(double tick) { return grid.timeAt(tick); }
    double tick(double ms) { return grid.tickAt(ms); }

    /** A nota encostada em tick, ou null. */
    int[] at(int d, int tick) { int i = find(d, tick); return i < 0 ? null : notes[d][i]; }
    /** Onde cai um toque: na nota mais perto, até near ticks, primeiro nas que têm mask; longe de todas, na grade. */
    int aim(int d, int tick, int mask, int near, int div) {
        int best = -1, far = Integer.MAX_VALUE;
        for (int[] n : notes[d]) {
            int off = Math.abs(n[0] - tick), far2 = (n[2] & mask) != 0 ? off : off + near + 1;
            if (off <= near && far2 < far) { best = n[0]; far = far2; }
        }
        return best >= 0 ? best : Math.min(end, snap(tick, div));
    }
    /** Próxima linha da grade para um lado (by 1 ou -1). */
    static int step(int tick, int div, int by) {
        int w = RES * 4 / div;
        return by > 0 ? tick / w * w + w : Math.max(0, (tick + w - 1) / w * w - w);
    }
    /** Começo do compasso de antes ou do seguinte. Quem acabou de passar de um vai para o de trás dele. bars: índices de batida. */
    static int leap(int[] bars, int tick, int by) {
        if (by > 0) { for (int b : bars) if (b * RES > tick) return b * RES; return tick; }
        int at = 0;
        for (int b : bars) if (b * RES < tick - RES / 2) at = b * RES;
        return at;
    }
    /** O chart com as notas de ms em diante, para testar dali. */
    static JSONObject since(JSONObject chart, int ms) throws JSONException {
        JSONArray all = new JSONArray();
        for (int d = 0; d < 4; d++) {
            JSONArray l = chart.getJSONArray("notes").getJSONArray(d), out = new JSONArray();
            for (int i = 0; i < l.length(); i++) if (l.getJSONArray(i).getInt(0) >= ms) out.put(l.getJSONArray(i));
            all.put(out);
        }
        return new JSONObject(chart.toString()).put("notes", all);
    }
    /** As notas que iriam para o arquivo são outras? was: open(chart), para não refazer a conta. */
    boolean renoted(JSONObject chart, Edit was) throws JSONException {
        boolean same = Arrays.equals(beats, was.beats);
        for (int d = 0; d < 4; d++) if (!(same && Arrays.deepEquals(notes[d], was.notes[d])) && !grid.rows(notes[d], last(), 0).toString().equals(chart.getJSONArray("notes").getJSONArray(d).toString())) return true;
        return false;
    }
    /** Há o que guardar? */
    boolean changed(JSONObject chart, Edit was) throws JSONException { return !edits(was).isEmpty() || renoted(chart, was); }
}
