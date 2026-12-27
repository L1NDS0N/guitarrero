package br.guitarrero;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Letra sincronizada: a do projeto, a guardada no aparelho ou a do LRCLIB. Mesma leitura de web/js/lyrics.js. */
final class Lyrics {
    static final int MAX = 44;
    private static final long KEEP_NONE = 7 * 86400000L;    // "não tem letra" vale por uma semana
    private static final String TIME = "\\d+:\\d+(?:[.:]\\d{1,3})?";
    private static final Pattern OFFSET = Pattern.compile("\\[offset:\\s*([+-]?\\d+)\\s*\\]", Pattern.CASE_INSENSITIVE),
        LINE = Pattern.compile("^\\s*((?:\\[" + TIME + "\\]\\s*)+)(.*)"), TAG = Pattern.compile("\\[(\\d+):(\\d+)(?:[.:](\\d{1,3}))?\\]");
    static String api = "https://lrclib.net";

    static final class Line {
        final long start, end; final String text;
        Line(long start, long end, String text) { this.start = start; this.end = end; this.text = text; }
    }

    private static String words(String s) { return s.replaceAll("\\s+", " ").trim(); }

    static List<String> split(String text) {
        List<String> words = new ArrayList<>(), out = new ArrayList<>();
        for (String w : words(text).split(" ")) {
            for (; w.length() > MAX; w = w.substring(MAX)) words.add(w.substring(0, MAX));
            if (!w.isEmpty()) words.add(w);
        }
        if (words.isEmpty()) return out;
        StringBuilder all = new StringBuilder();
        for (String w : words) all.append(all.length() > 0 ? " " : "").append(w);
        int len = all.length();
        for (int n = (len + MAX - 1) / MAX; n > 1; n++)
            for (int limit = (len + n - 1) / n; limit <= MAX; limit++) {
                out.clear();
                String cur = "";
                for (String w : words) {
                    if (!cur.isEmpty() && cur.length() + 1 + w.length() > limit) { out.add(cur); cur = w; }
                    else cur = cur.isEmpty() ? w : cur + " " + w;
                }
                out.add(cur);
                boolean fits = out.size() == n;
                for (String s : out) fits &= s.length() <= limit;
                if (fits) return out;
            }
        out.clear();
        out.add(all.toString());
        return out;
    }

    static List<Line> cut(List<Line> lines) {
        List<Line> out = new ArrayList<>();
        for (Line l : lines) {
            List<String> parts = split(l.text);
            long total = 0, done = 0, dur = l.end - l.start;
            for (String p : parts) total += p.length();
            for (String p : parts) {
                long a = l.start + dur * done / total;
                done += p.length();
                long b = l.start + dur * done / total;
                if (b > a) out.add(new Line(a, b, p));
            }
        }
        return out;
    }

    static List<Line> parse(String text, int shift) {
        Matcher o = OFFSET.matcher(text);
        long by = shift - (o.find() ? Long.parseLong(o.group(1)) : 0);
        List<Line> rows = new ArrayList<>(), out = new ArrayList<>();
        for (String line : text.split("\r\n|\r|\n")) {
            Matcher m = LINE.matcher(line);
            if (!m.find()) continue;
            String s = words(m.group(2).replaceAll("<" + TIME + ">", " "));
            for (Matcher t = TAG.matcher(m.group(1)); t.find(); )
                rows.add(new Line(Long.parseLong(t.group(1)) * 60000 + Long.parseLong(t.group(2)) * 1000 + Long.parseLong(((t.group(3) == null ? "" : t.group(3)) + "000").substring(0, 3)) + by, 0, s));
        }
        Collections.sort(rows, (a, b) -> Long.compare(a.start, b.start));
        for (int i = 0; i < rows.size(); i++) {
            Line r = rows.get(i);
            long a = Math.max(0, r.start), b = r.start + Math.max(4000, 160 * r.text.length());
            if (i + 1 < rows.size()) b = Math.min(b, rows.get(i + 1).start);
            if (!r.text.isEmpty() && b > a) out.add(new Line(a, b, r.text));
        }
        return out;
    }

    static List<Line> fromChart(JSONArray a) throws JSONException {
        List<Line> out = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) { JSONArray l = a.getJSONArray(i); out.add(new Line(l.getLong(0), l.getLong(1), l.getString(2))); }
        return cut(out);
    }

    static File kept(File cache, String id) { return new File(cache, "letra-" + id.replaceAll("[^A-Za-z0-9-]", "_") + ".lrc"); }
    /** Guardada no aparelho ou buscada agora: chame fora do laço do jogo. Lista vazia sem letra ou sem rede. */
    static List<Line> online(Library.Song s, File cache, int lead) {
        File f = kept(cache, s.id);
        try {
            String lrc = f.isFile() ? Library.text(new FileInputStream(f)) : null;
            if (lrc == null || (lrc.isEmpty() && System.currentTimeMillis() - f.lastModified() > KEEP_NONE)) {
                lrc = norm(s.artist).isEmpty() || norm(s.title).isEmpty() ? "" : fetch(s, (s.length - lead) / 1000.0);
                try (FileOutputStream o = new FileOutputStream(f)) { o.write(lrc.getBytes("UTF-8")); }
            }
            return cut(parse(lrc, lead));
        } catch (Exception e) {
            System.err.println("Guitarrero: letra: " + e);
            return new ArrayList<>();
        }
    }

    /** A letra desta música já veio, e há uma. */
    static boolean known(File cache, String id) { return kept(cache, id).length() > 0; }

    /** O .lrc do LRCLIB para esta música (só artista e nome), ou "" se não houver. */
    static String fetch(Library.Song s, double seconds) throws IOException, JSONException {
        String q = "?artist_name=" + URLEncoder.encode(s.artist, "UTF-8") + "&track_name=" + URLEncoder.encode(s.title, "UTF-8");
        String r = get("/api/get" + q + "&duration=" + Math.round(seconds));
        if (r != null) { JSONObject o = new JSONObject(r); if (good(o, s, seconds)) return o.getString("syncedLyrics"); }
        r = get("/api/search" + q);
        JSONObject best = null;
        JSONArray all = r == null ? new JSONArray() : new JSONArray(r);
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.optJSONObject(i);
            if (o != null && good(o, s, seconds) && (best == null || Math.abs(o.getDouble("duration") - seconds) < Math.abs(best.getDouble("duration") - seconds))) best = o;
        }
        return best == null ? "" : best.getString("syncedLyrics");
    }
    /** Uma letra achada na internet: off é quantos segundos a gravação dela tem a mais ou a menos que a nossa; first, o primeiro verso. */
    static final class Found { String text, first; boolean synced; int off; }
    /** Do que a busca do LRCLIB devolveu, as letras desta música: com os tempos primeiro, depois a duração mais perto. */
    static List<Found> found(JSONArray all, Library.Song s, double seconds) {
        List<Found> list = new ArrayList<>();
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.optJSONObject(i);
            if (o == null || !norm(o.isNull("trackName") ? "" : o.optString("trackName")).equals(norm(s.title)) || !norm(o.isNull("artistName") ? "" : o.optString("artistName")).equals(norm(s.artist)) || !(o.optDouble("duration", -1) >= 0)) continue;
            Found f = new Found();
            List<Line> timed = o.isNull("syncedLyrics") ? new ArrayList<>() : parse(o.optString("syncedLyrics"), 0);
            f.synced = !timed.isEmpty();
            f.text = f.synced ? o.optString("syncedLyrics") : o.isNull("plainLyrics") ? "" : o.optString("plainLyrics");
            f.first = f.synced ? timed.get(0).text : "";
            for (String x : f.text.split("\n")) if (f.first.isEmpty()) f.first = x.trim();
            f.off = (int) Math.round(o.optDouble("duration") - seconds);
            if (!f.first.isEmpty() && seen.add(f.text)) list.add(f);
        }
        Collections.sort(list, (a, b) -> a.synced != b.synced ? a.synced ? -1 : 1 : Integer.compare(Math.abs(a.off), Math.abs(b.off)));
        return list.size() > 4 ? list.subList(0, 4) : list;
    }
    /** As letras achadas na internet, para a pessoa escolher. */
    static List<Found> search(Library.Song s, double seconds) throws IOException, JSONException {
        String r = get("/api/search?artist_name=" + URLEncoder.encode(s.artist, "UTF-8") + "&track_name=" + URLEncoder.encode(s.title, "UTF-8"));
        return found(r == null ? new JSONArray() : new JSONArray(r), s, seconds);
    }
    static String apart(int off) { return off == 0 ? "mesma duração" : Math.abs(off) + " s mais " + (off > 0 ? "longa" : "curta"); }
    private static boolean good(JSONObject o, Library.Song s, double seconds) {
        return !o.isNull("syncedLyrics") && !parse(o.optString("syncedLyrics"), 0).isEmpty() && norm(o.optString("trackName")).equals(norm(s.title))
            && norm(o.optString("artistName")).equals(norm(s.artist)) && Math.abs(o.optDouble("duration", -99) - seconds) <= 5;
    }
    private static String norm(String s) {
        return Normalizer.normalize(s.replaceAll("\\(.*?\\)|\\[.*?\\]", " "), Normalizer.Form.NFKD).toLowerCase(java.util.Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }
    private static String get(String path) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(api + path).openConnection();
        if (h instanceof HttpsURLConnection) ((HttpsURLConnection) h).setSSLSocketFactory(Net.ssl());
        h.setConnectTimeout(10000);
        h.setReadTimeout(15000);
        h.setRequestProperty("User-Agent", "rhythm-game-lyrics/1.0");      // o padrão diria o modelo do aparelho
        try {
            int c = h.getResponseCode();
            if (c == 400 || c == 404) return null;
            if (c != 200) throw new IOException("HTTP " + c);
            return Library.text(h.getInputStream());
        } finally { h.disconnect(); }
    }
}
