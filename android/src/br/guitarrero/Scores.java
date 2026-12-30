package br.guitarrero;

import java.security.MessageDigest;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Marcas de cada música neste aparelho: as minhas, com data, e as de quem já esteve numa sala comigo. Só conta, sem tela nem relógio.
 * Igual a web/js/scores.js, conferido por tests/scores_test.mjs; as regras estão comentadas lá.
 */
final class Scores {
    static final int MAPS = 150, TOP = 5, CREW = 10, ROWS = 30, SHEETS = 2, LETTERS = 8;
    private static final long MOST = 1000000000000L;
    private static final Pattern PRINT = Pattern.compile("[0-9a-f]{24}"), SONG = Pattern.compile("[\\w~.-]{1,80}/[0-3]/[2-6]"), NAME = Pattern.compile("[\\p{L}\\p{N} ._-]{2,20}"),
        FACE = Pattern.compile("([a-z]{2,16})?"), CUT = Pattern.compile("([\\w-]*)(?:~(\\d+))?(.*)");

    /** Uma marca. Sem nome, é minha; dia 0: sem data; precisão 0: não se sabe. */
    static final class Row {
        String name = "", pic = "";
        long score;
        int pct, stars, two, day;
        boolean you;
        Row(long score, int pct, int stars, int two, int day) { this.score = score; this.pct = pct; this.stars = stars; this.two = two; this.day = day; }
        Row(Row r, String name, String pic, boolean you) { this(r.score, r.pct, r.stars, r.two, r.day); this.name = name; this.pic = pic; this.you = you; }
        private JSONArray json(String... first) {
            JSONArray a = new JSONArray();
            for (String s : first) a.put(s);
            return a.put(score).put(pct).put(stars).put(two).put(day);
        }
    }
    /** Uma impressão das notas e as marcas dela. */
    static final class Tune {
        final String id;
        String song = "";
        List<Row> mine = new ArrayList<>(), crew = new ArrayList<>();
        Tune(String id) { this.id = id; }
    }
    final List<Tune> maps = new ArrayList<>();              // da última tocada em diante

    /* ---------------------------------------------- as notas */

    static String written(Rules.Note[] notes, int diff, int lanes) {
        StringBuilder s = new StringBuilder(diff + "/" + lanes);
        for (Rules.Note n : notes) s.append(';').append(n.ms - notes[0].ms).append(',').append(n.sus).append(',').append(n.flags).append(',').append(n.mask);
        return s.toString();
    }
    /** As notas como vêm do arquivo: as da partida mudam de forma para os polegares (Thumbs). */
    static String print(Rules.Note[] notes, int diff, int lanes) {
        try {
            StringBuilder s = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-256").digest(written(notes, diff, lanes).getBytes("US-ASCII"))) s.append(Character.forDigit(b >> 4 & 15, 16)).append(Character.forDigit(b & 15, 16));
            return s.substring(0, 24);
        } catch (java.security.NoSuchAlgorithmException | java.io.UnsupportedEncodingException e) { throw new IllegalStateException(e); }
    }
    private static int multAt(int hits) { int k = 0; while (hits * 2 >= 10 * ((1 << k + 1) - 1)) k++; return 1 << k + 1; }
    static long cap(Rules.Note[] notes) {
        double score = 0;
        for (int i = 0; i < notes.length; i++) {
            Rules.Note n = notes[i];
            int chord = Integer.bitCount(n.mask), j = i;
            while (j + 1 < notes.length && notes[j + 1].ms <= n.ms + n.sus + 220) j++;
            score += 50 * chord * multAt(i + 1) + (n.sus + 100) / 1000.0 * 50 * chord * multAt(j + 1);
        }
        return (long) Math.ceil(score);
    }

    /* ---------------------------------------------- guardar */

    static int today() { long now = System.currentTimeMillis(); return (int) ((now + java.util.TimeZone.getDefault().getOffset(now)) / 86400000); }
    private static boolean in(Object v, long a, long b) {
        double d = v instanceof Number ? ((Number) v).doubleValue() : Double.NaN;
        return d == Math.rint(d) && d >= a && d <= b;
    }
    /** A marca que começa na posição at, ou null se não fecha. */
    private static Row row(JSONArray a, int at, int today) {
        if (a == null || a.length() != at + 5 || !in(a.opt(at), 1, MOST) || !in(a.opt(at + 1), 0, 100) || !in(a.opt(at + 2), 0, 5) || !in(a.opt(at + 3), 0, 1) || !in(a.opt(at + 4), 0, 0) && !in(a.opt(at + 4), 20000, today + 1)) return null;
        return new Row(a.optLong(at), a.optInt(at + 1), a.optInt(at + 2), a.optInt(at + 3), a.optInt(at + 4));
    }
    private static boolean is(Pattern p, Object s) { return s instanceof String && p.matcher((String) s).matches(); }
    private static String key(String s) { return Normalizer.normalize(s, Normalizer.Form.NFKD).replaceAll("\\p{M}", "").toLowerCase(java.util.Locale.ROOT); }
    private static List<Row> sorted(List<Row> l) {
        Collections.sort(l, (a, b) -> a.score != b.score ? a.score > b.score ? -1 : 1 : a.day - b.day);
        return l;
    }
    /** Os maiores de cada jeito, sozinho e a dois. */
    private static List<Row> best(List<Row> l, int n) {
        int[] seen = new int[2];
        List<Row> out = new ArrayList<>();
        for (Row r : sorted(l)) if (++seen[r.two] <= n) out.add(r);
        return out;
    }

    /** O que veio guardado; o que não fecha fica de fora. */
    static Scores read(String text, int today) {
        Scores b = new Scores();
        JSONObject o = null;
        try { o = new JSONObject(text); } catch (JSONException e) { /* nada guardado, ou estragado */ }
        JSONArray l = o != null && in(o.opt("v"), 1, 1) ? o.optJSONArray("maps") : null;
        for (int i = 0; l != null && i < l.length(); i++) {
            JSONArray m = l.optJSONArray(i);
            if (m == null || !is(PRINT, m.opt(0)) || b.maps.size() >= MAPS || b.find(m.optString(0)) != null) continue;
            Tune t = new Tune(m.optString(0));
            if (is(SONG, m.opt(1))) t.song = m.optString(1);
            JSONArray own = m.optJSONArray(2), crew = m.optJSONArray(3);
            for (int k = 0; own != null && k < own.length(); k++) { Row r = row(own.optJSONArray(k), 0, today); if (r != null) t.mine.add(r); }
            for (int k = 0; crew != null && k < crew.length(); k++) {
                JSONArray a = crew.optJSONArray(k);
                Row r = row(a, 2, today);
                if (r != null && is(NAME, a.opt(0)) && is(FACE, a.opt(1))) t.crew.add(new Row(r, a.optString(0), a.optString(1), false));
            }
            t.mine = best(t.mine, TOP); t.crew = best(t.crew, CREW);
            b.maps.add(t);
        }
        return b;
    }
    @Override public String toString() {
        JSONArray l = new JSONArray();
        for (Tune t : maps) {
            JSONArray own = new JSONArray(), crew = new JSONArray();
            for (Row r : t.mine) own.put(r.json());
            for (Row r : t.crew) crew.put(r.json(r.name, r.pic));
            l.put(new JSONArray().put(t.id).put(t.song).put(own).put(crew));
        }
        return "{\"v\":1,\"maps\":" + l + "}";
    }

    Tune find(String id) { for (Tune t : maps) if (t.id.equals(id)) return t; return null; }
    private Tune open(String id, boolean own) {
        Tune t = find(id);
        if (t != null) return t;
        maps.add(0, t = new Tune(id));
        if (maps.size() > MAPS) {                           // cheio: sai a mais velha que nunca toquei; marca dos outros não tira uma minha
            int i = MAPS;
            while (i > 0 && !maps.get(i).mine.isEmpty()) i--;
            maps.remove(i > 0 || !own ? i : MAPS);
        }
        return t;
    }
    /** Uma marca minha. song: "" na sala, onde a música pode ser da outra pessoa. */
    void mine(String id, String song, Row row) {
        Tune t = open(id, true);
        maps.remove(t); maps.add(0, t);
        if (is(SONG, song)) t.song = song;
        int same = -1;
        for (int i = 0; i < t.mine.size() && same < 0; i++) if (t.mine.get(i).score == row.score && t.mine.get(i).two == row.two) same = i;
        if (same < 0) t.mine.add(row);
        else if (t.mine.get(same).day == 0) t.mine.set(same, row);
        t.mine = best(t.mine, TOP);
    }
    /** O recorde de antes de haver datas, ou de outro aparelho da conta: entra sem data. O que já é marca de outras notas da mesma música não entra. */
    void older(String id, String song, long score, int pct, int stars, long most) {
        if (score <= 0 || score > most) return;
        for (Tune t : maps) if (t.song.equals(song) || t.id.equals(id)) for (Row r : t.mine) if (r.two == 0 && r.score == score) return;
        mine(id, song, new Row(score, pct, stars, 0, 0));
    }
    /** Uma marca de quem está na sala. Vale a maior; nomes iguais, fora acento e maiúscula, são a mesma pessoa. */
    /** Devolve a marca minha que ela passou agora, ou 0. */
    long friend(String id, String name, String pic, Row row) {
        if (!is(NAME, name)) return 0;
        long top = 0;
        Tune t = open(id, false);
        for (int i = 0; i < t.crew.size(); i++) if (t.crew.get(i).two == row.two && key(t.crew.get(i).name).equals(key(name))) {
            if (t.crew.get(i).score >= row.score) return 0;
            top = t.crew.get(i).score;
            t.crew.remove(i);
            break;
        }
        t.crew.add(new Row(row, name, is(FACE, pic) ? pic : "", false));
        t.crew = best(t.crew, CREW);
        long mine = 0;
        for (Row r : t.mine) mine = Math.max(mine, r.score);
        return row.score > mine && top <= mine ? mine : 0;
    }
    /** songs: "id~rev.instrumento" das músicas com notas que a pessoa editou, as de agora e as de antes. As marcas de outra versão delas somem, como o editor avisa. */
    void sweep(Iterable<String> songs) {
        for (Tune t : maps) {
            Matcher a = CUT.matcher(t.song.split("/")[0]);
            if (!a.matches()) continue;
            boolean any = false, now = false;
            for (String s : songs) {
                Matcher b = CUT.matcher(s);
                if (!b.matches() || !b.group(1).equals(a.group(1)) || !b.group(3).equals(a.group(3))) continue;
                any = true; now |= (b.group(2) == null ? "0" : b.group(2)).equals(a.group(2) == null ? "0" : a.group(2));
            }
            if (any && !now) { t.song = ""; t.mine = new ArrayList<>(); }
        }
    }

    /* ---------------------------------------------- troca na sala */

    /** As minhas melhores, para quem está na sala, em até SHEETS mensagens: [impressão, ...marca]. */
    List<JSONArray> tell() {
        List<JSONArray> all = new ArrayList<>();
        for (Tune t : maps) for (int two = 0; two < 2; two++) for (Row r : t.mine) if (r.two == two) {
            if (all.isEmpty() || all.get(all.size() - 1).length() == ROWS) { if (all.size() == SHEETS) return all; all.add(new JSONArray()); }
            all.get(all.size() - 1).put(r.json(t.id));
            break;
        }
        return all;
    }
    /** Fecha com o combinado? */
    static boolean good(JSONArray l, int today) {
        if (l == null || l.length() == 0 || l.length() > ROWS) return false;
        for (int i = 0; i < l.length(); i++) { JSONArray a = l.optJSONArray(i); if (row(a, 1, today) == null || !is(PRINT, a.opt(0))) return false; }
        return true;
    }
    /** O que chegou de quem está na sala; l já passou por good. */
    /** Devolve a impressão da primeira música em que ela me passou, ou null. */
    String heard(JSONArray l, String name, String pic, int today) {
        String at = null;
        for (int i = 0; i < l.length(); i++) if (friend(l.optJSONArray(i).optString(0), name, pic, row(l.optJSONArray(i), 1, today)) > 0 && at == null) at = l.optJSONArray(i).optString(0);
        return at;
    }

    /* ---------------------------------------------- telas */

    /** Linhas da aba. name e pic: os meus; most: a maior pontuação que as notas dão. */
    List<Row> rows(String id, boolean crew, int two, String name, String pic, long most) {
        List<Row> out = new ArrayList<>();
        Tune t = find(id);
        if (t == null) return out;
        if (crew) for (Row r : t.crew) if (r.two == two && r.score <= most) out.add(r);
        for (Row r : t.mine) if (r.two == two && r.score <= most) { out.add(new Row(r, name, pic, true)); if (crew) break; }
        return crew ? sorted(out) : out;
    }
    static final String[] EMPTY = {"Você ainda não terminou esta música assim. A primeira marca está livre!", "Ninguém da turma tocou assim ainda. Seja a primeira pessoa!"};
    /** Quem só tem as estrelas da regra antiga (multiplicador até 4x). */
    static String stale(long stars) { return "Da contagem antiga você tem " + stars + (stars == 1 ? " estrela" : " estrelas") + " aqui. Os pontos começam de novo."; }
    /** A linha do fim da partida. old: pontos do recorde de antes; had: já havia recorde, mesmo só com estrelas; crew: a melhor marca da turma, 0 se não há. */
    static String cheer(long score, long old, boolean had, long crew, boolean failed) {
        if (failed) return had || crew > 0 ? "" : "Ninguém terminou esta música assim ainda. Seja a primeira pessoa!";
        if (score <= old) return "";
        String top = crew > 0 && old <= crew && score > crew ? " E o primeiro lugar da turma é seu!" : "";
        return (old > 0 ? String.format(java.util.Locale.GERMANY, "Recorde novo: %,d pontos a mais!", score - old) : had ? "Recorde novo!" : crew > 0 ? "Sua primeira marca nesta música!" : "A primeira marca desta música é sua!") + top;
    }
    static String when(int day, int today) {
        if (day == 0) return "sem data";
        if (day >= today) return "hoje";
        if (day == today - 1) return "ontem";
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("dd/MM/yyyy", java.util.Locale.ROOT);
        f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        return f.format(new java.util.Date(day * 86400000L));
    }
}
