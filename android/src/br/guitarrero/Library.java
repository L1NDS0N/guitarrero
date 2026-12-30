package br.guitarrero;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Catálogo: as músicas do APK e as que a pessoa pôs na pasta do aparelho (formato em shared/README.md). */
final class Library {
    /** Músicas do projeto que não cabem no APK vêm do repositório quando são escolhidas. */
    static String REMOTE = "https://raw.githubusercontent.com/L1NDS0N/guitarrero/main/web/";

    interface Files {
        InputStream asset(String name) throws IOException;
        boolean hasAsset(String name);
        File own();                                         // pasta de músicas da pessoa, ou null
        File cache();
        File studio();                                      // músicas convertidas aqui, fora do backup do sistema
    }
    interface Progress { boolean at(float v); }             // false cancela

    static final class Song implements Cloneable {
        String id, title, artist, category, chart, audio, bundled;
        int length, silence;
        int rev;                                            // música do estúdio com notas refeitas: outro mapa, outro recorde
        String part = "";                                   // e outro instrumento também; vazio: guitarra
        String map() { return map(rev); }
        private String map(int rev) { return rev == 0 && part.isEmpty() ? id : id + "~" + rev + (part.isEmpty() ? "" : "." + part); }
        int[] notes;
        String twin;                                        // o mapa das notas do outro gerador (#159); null: não há
        String before;                                      // o mapa das notas de antes de atualizar, enquanto as novas não têm recorde; null: não há
        boolean hand;                                       // a pessoa editou as notas
        boolean mute;                                       // o jogo já escutou, e quase não há voz
        int melody;                                         // quantos trechos tem a melodia da voz, para cantar (Sing); 0: não há
        final Map<String, int[]> parts = new LinkedHashMap<>();        // total por dificuldade de cada instrumento que já tem notas
        final Map<String, String> files = new LinkedHashMap<>();       // no Estúdio, o arquivo de notas dos que não estão em uso
        String playing() { return part.isEmpty() ? Studio.PARTS[0] : part; }
        /** Música da casa: passa a ser do instrumento k, com as notas, o mapa e o recorde dele. O que ela não tem vale guitarra. */
        Song turn(String k) {
            if (!parts.containsKey(k)) k = Studio.PARTS[0];
            if (parts.containsKey(k)) { notes = parts.get(k); part = k.equals(Studio.PARTS[0]) ? "" : k; }
            return this;
        }
        Song copy() { try { return (Song) clone(); } catch (CloneNotSupportedException e) { throw new IllegalStateException(e); } }
        int lead;
        File root;                                          // null: do projeto
        Lift voice;                                         // a faixa da voz, para a segunda voz de quem canta (Coro); null: não há
        Lift lift;                                          // a faixa do instrumento, para tocar mais alto; null: não há
        File sound;                                         // no bloco da sala, o áudio pode estar em outra pasta
    }
    static final class Chart {
        int[] beats;
        boolean[] bar;
        JSONArray notes;                                    // do instrumento que se toca
        final Map<String, JSONArray> all = new LinkedHashMap<>();      // de cada um; guitarra: as de sempre
        Chords chords = Chords.NONE, raw = Chords.NONE;     // raw: com os vizinhos iguais, como no arquivo
        Acts.Mouth mouth;                                   // a boca de quem canta; null: não se sabe
        int[][] solos = {}, vocals, voice, melody;          // melodia da voz, {ms, duração, altura}; null: não há; solo vocal e onde há voz; null: notas sem essa marca (Acts)
        int[][] climax;                                     // refrão, ápice e explosão, {início, fim}; null: notas sem essa marca (Moons.peaks)
        int[][] moves;                                      // slides, bends e ligadas da gravação (Thumbs.told); null: notas de antes, sem marcas
        volatile List<Lyrics.Line> lyrics;                           // null: não veio com a música

        Rules.Note[] notes(int diff, int lanes) throws JSONException { return notes(notes, diff, lanes); }
        static Rules.Note[] notes(JSONArray notes, int diff, int lanes) throws JSONException {
            int col = lanes == 3 ? 5 : 3;
            for (int i = 0; i < 4; i++) if (Rules.COLS[i] == lanes) col += i;
            JSONArray d = notes.getJSONArray(diff);
            Rules.Note[] out = new Rules.Note[d.length()];
            int[] mask = new int[out.length];
            for (int i = 0; i < out.length; i++) mask[i] = d.getJSONArray(i).getInt(col);
            if (lanes == 3) mask = Rules.three(mask);
            for (int i = 0; i < out.length; i++) {
                JSONArray n = d.getJSONArray(i);
                out[i] = new Rules.Note(n.getInt(0), n.getInt(1), n.getInt(2), mask[i]);
            }
            return out;
        }
    }

    final Files files;
    final List<Song> songs = new ArrayList<>();
    final Map<String, String> categories = new LinkedHashMap<>();
    String[] difficulties = {"Fácil", "Médio", "Difícil", "Expert"};

    Library(Files files) throws IOException, JSONException {
        this.files = files;
        load();
    }

    /** Relê tudo; chamado de novo quando o estúdio muda. */
    void load() throws IOException, JSONException {
        songs.clear();
        categories.clear();
        add(new JSONObject(text(files.asset("catalog.json"))), null);
        File own = files.own(), cat = own == null ? null : new File(own, "catalog.json");
        if (cat != null && cat.isFile()) {
            try { add(new JSONObject(text(new FileInputStream(cat))), own); }
            catch (IOException | JSONException | SecurityException e) { System.err.println("Guitarrero: catálogo da pasta ignorado: " + e); }
        }
        File mine = new File(files.studio(), "catalog.json");
        if (mine.isFile()) try { add(new JSONObject(text(new FileInputStream(mine))), files.studio()); }
        catch (IOException | JSONException e) { System.err.println("Guitarrero: estúdio ignorado: " + e); }
    }

    private void add(JSONObject c, File root) throws JSONException {
        if (c.getInt("v") != 1) throw new JSONException("formato " + c.getInt("v"));
        List<Song> found = new ArrayList<>();
        JSONArray s = c.getJSONArray("songs");
        for (int i = 0; i < s.length(); i++) {
            JSONObject o = s.getJSONObject(i);
            Song x = new Song();
            x.id = o.getString("id"); x.title = o.getString("title"); x.artist = o.getString("artist"); x.category = o.getString("category");
            x.chart = o.getString("chart"); x.audio = o.getString("audio"); x.length = o.getInt("length_ms"); x.root = root; x.lead = c.optInt("lead_ms", 2000); x.silence = c.optInt("silence_ms");
            x.notes = ints(o.getJSONArray("notes"));
            x.rev = o.optInt("rev"); x.melody = o.optInt("melody");
            if (!o.optString("part", "guitarra").equals("guitarra")) x.part = o.getString("part");
            if (!o.optString("back").isEmpty() && o.optInt("back_rev", -1) >= 0) x.before = x.map(o.getInt("back_rev"));
            if (o.optJSONObject("twin") != null) x.twin = x.map(o.getJSONObject("twin").optInt("rev"));
            x.hand = o.optBoolean("hand"); x.mute = Studio.only(o.optJSONArray("quiet")).contains("voz");
            JSONObject more = o.optJSONObject("parts");
            for (String k : Studio.PARTS) {
                JSONObject y = k.equals(x.playing()) ? o : more == null ? null : more.optJSONObject(k);
                if (y == null || y.optJSONArray("notes") == null || y.optJSONArray("notes").length() != 4) continue;
                x.parts.put(k, y == o ? x.notes : ints(y.getJSONArray("notes")));
                if (y != o && y.has("chart") && inside(root, y.getString("chart"))) x.files.put(k, y.getString("chart"));
            }
            JSONObject own = root != null && root.equals(files.studio()) ? o.optJSONObject("lifts") : null;
            String part = x.playing();
            JSONArray fit = own == null ? null : own.optJSONArray(part);
            if (fit != null && Studio.stem(root, x.id, part).isFile()) x.lift = new Lift(Studio.stem(root, x.id, part), fit.getDouble(0), fit.getDouble(1));
            fit = own == null ? null : own.optJSONArray("voz");
            if (fit != null && Studio.stem(root, x.id, "voz").isFile()) x.voice = new Lift(Studio.stem(root, x.id, "voz"), fit.getDouble(0), fit.getDouble(1), true);
            boolean any = false;
            for (int n : x.notes) any |= n > 0;
            if (!any) continue;                             // sem notas, aparece só no estúdio
            String ogg = x.audio.replace(".mp3", ".ogg");
            if (root == null && files.hasAsset(ogg)) x.bundled = ogg;
            if (root == null || (inside(root, x.chart) && inside(root, x.audio))) found.add(x);
        }
        JSONArray k = c.getJSONArray("categories");
        for (int i = 0; i < k.length(); i++) categories.put(k.getJSONObject(i).getString("id"), k.getJSONObject(i).getString("name"));
        for (Song x : found) if (!categories.containsKey(x.category)) {     // no estúdio, a aba é um nome: entra na que já existe ou cria outra
            for (Map.Entry<String, String> e : categories.entrySet()) if (e.getValue().equalsIgnoreCase(x.category)) x.category = e.getKey();
            if (!categories.containsKey(x.category)) categories.put(x.category, x.category);
        }
        songs.addAll(found);
    }

    private static boolean inside(File root, String name) {
        return !name.contains("..") && !name.startsWith("/") && new File(root, name).isFile();
    }

    Chart chart(Song s) throws IOException, JSONException {
        Chart c = parse(new JSONObject(text(s.root == null ? files.asset(s.chart) : new FileInputStream(new File(s.root, s.chart)))));
        if (s.part.isEmpty() || mine(s)) return c;          // no Estúdio, o arquivo já é o do instrumento em uso
        if ((c.notes = c.all.get(s.part)) == null) throw new JSONException("sem notas de " + s.part);
        return c;
    }
    /** Do Estúdio: quem troca o instrumento é Studio.use. */
    boolean mine(Song s) { return files.studio().equals(s.root); }
    /** Com as notas do baixo também, para a segunda pessoa do disco de PS1. */
    Chart both(Song s) throws IOException, JSONException {
        Chart c = chart(s);
        String low = s.files.get("baixo");
        if (low != null) c.all.put("baixo", new JSONObject(text(new FileInputStream(new File(s.root, low)))).getJSONArray("notes"));
        return c;
    }
    static Chart parse(JSONObject o) throws JSONException {
        Chart c = new Chart();
        c.beats = ints(o.getJSONArray("beats"));
        c.bar = new boolean[c.beats.length];
        for (int b : ints(o.getJSONArray("bars"))) if (b >= 0 && b < c.bar.length) c.bar[b] = true;
        c.all.put(Studio.PARTS[0], c.notes = o.getJSONArray("notes"));
        JSONObject more = o.optJSONObject("parts");
        for (String k : Studio.PARTS) if (more != null && more.optJSONObject(k) != null && more.optJSONObject(k).optJSONArray("notes") != null) c.all.put(k, more.getJSONObject(k).getJSONArray("notes"));
        JSONArray h = o.optJSONArray("chords"), s2 = o.optJSONArray("solos"), s3 = o.optJSONArray("vocals"), s4 = o.optJSONArray("voice"), s5 = o.optJSONArray("moves");
        if (h != null) {
            int[] ms = new int[h.length()];
            String[] n = new String[ms.length];
            for (int i = 0; i < n.length; i++) { ms[i] = h.getJSONArray(i).getInt(0); n[i] = h.getJSONArray(i).getString(1); }
            c.raw = new Chords(ms, n);
            c.chords = c.raw.merged();
        }
        if (s2 != null) c.solos = spans(s2);
        if (s3 != null) c.vocals = spans(s3);
        if (s4 != null) c.voice = spans(s4);
        if (o.optJSONArray("melody") != null) c.melody = spans(o.getJSONArray("melody"));
        if (s5 != null) c.moves = spans(s5);
        if (o.optJSONArray("climax") != null) c.climax = spans(o.optJSONArray("climax"));
        JSONArray jaw = o.optJSONArray("mouth");
        c.mouth = Acts.Mouth.of(jaw == null ? 0 : jaw.getInt(0), jaw == null ? null : jaw.getString(1), c.melody, c.voice);
        if (o.has("lyrics")) c.lyrics = Lyrics.fromChart(o.getJSONArray("lyrics"));
        return c;
    }

    private static int[][] spans(JSONArray a) throws JSONException { int[][] out = new int[a.length()][]; for (int i = 0; i < out.length; i++) out[i] = ints(a.getJSONArray(i)); return out; }

    private static final class Gone extends IOException { Gone(String s) { super(s); } }        // insistir não adianta
    static int pause = 1000;                                // ms até a segunda tentativa; dobra a cada uma

    /** Arquivo de áudio da música, baixado agora se for preciso; null quando já está no APK. */
    File audio(Song s, Progress p) throws IOException {
        if (s.sound != null) return s.sound;
        if (s.root != null) return new File(s.root, s.audio);
        if (s.bundled != null) return null;
        File out = new File(files.cache(), s.id + ".mp3"), part = new File(files.cache(), s.id + ".part");
        if (out.isFile()) return out;
        for (int i = 0; ; i++) {                            // servidor ocupado ou rede que piscou: tenta quatro vezes
            try { return download(s, out, part, p); }
            catch (Gone e) { throw e; }
            catch (IOException e) {
                if (i == 3) throw e;
                try { Thread.sleep((long) pause << i); } catch (InterruptedException x) { throw e; }
                if (!p.at(0)) throw e;
            }
        }
    }
    private static File download(Song s, File out, File part, Progress p) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(REMOTE + s.audio).openConnection();
        if (h instanceof javax.net.ssl.HttpsURLConnection) ((javax.net.ssl.HttpsURLConnection) h).setSSLSocketFactory(Net.ssl());
        h.setConnectTimeout(10000);
        h.setReadTimeout(15000);
        try {
            int code = h.getResponseCode();
            if (code != 200) { String e = "HTTP " + code; throw code >= 500 || code == 408 || code == 429 ? new IOException(e) : new Gone(e); }
            int total = h.getContentLength(), got = 0;
            try (InputStream in = h.getInputStream(); FileOutputStream f = new FileOutputStream(part)) {
                byte[] b = new byte[16384];
                for (int n; (n = in.read(b)) > 0; ) {
                    f.write(b, 0, n);
                    got += n;
                    if (!p.at(total > 0 ? (float) got / total : 0)) throw new Gone("cancelado");
                }
            }
            if (total > 0 && got != total) throw new IOException("incompleto");
            if (!part.renameTo(out)) throw new Gone("sem espaço");
            return out;
        } finally {
            h.disconnect();
            part.delete();
        }
    }

    static int[] ints(JSONArray a) throws JSONException {
        int[] out = new int[a.length()];
        for (int i = 0; i < out.length; i++) out[i] = a.getInt(i);
        return out;
    }

    static String text(InputStream in) throws IOException {
        try (InputStream i = in) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n);
            return o.toString("UTF-8");
        }
    }
}
