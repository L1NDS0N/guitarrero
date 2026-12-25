package br.guitarrero;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Músicas da própria pessoa, convertidas e guardadas no aparelho; só sai a que a pessoa puser no bloco de uma sala (Block.java): catalog.json, charts/ e o áudio como veio. */
final class Studio {
    static final int LEAD = 2000, MAX_SECONDS = 720;
    static final long MAX_BYTES = 100_000_000L;
    static final String TAB = "Minhas músicas";

    interface Decoder { Transcriber.Mono decode(File f, Library.Progress p) throws IOException, Transcriber.Refused; }

    static final class Item {
        String id, title, artist, tab, src;
        int length;
        int[] notes;
    }

    final File dir;
    final List<Item> items = new ArrayList<>();             // na ordem do menu
    volatile String status = "";
    volatile boolean busy;

    Studio(File dir) {
        this.dir = dir;
        new File(dir, "charts").mkdirs();
        try {
            File f = new File(dir, "catalog.json");
            JSONArray s = f.isFile() ? new JSONObject(Library.text(new FileInputStream(f))).getJSONArray("songs") : new JSONArray();
            for (int i = 0; i < s.length(); i++) {
                JSONObject o = s.getJSONObject(i);
                Item x = new Item();
                x.id = o.getString("id"); x.title = o.getString("title"); x.artist = o.getString("artist"); x.tab = o.getString("category"); x.src = o.optString("src");
                x.length = o.getInt("length_ms"); x.notes = Library.ints(o.getJSONArray("notes"));
                if (audio(x).isFile() && chart(x).isFile()) items.add(x);
            }
        } catch (IOException | JSONException e) { System.err.println("Guitarrero: estúdio: " + e); return; }
        File[] files = dir.listFiles();                     // sobra de conversão interrompida
        if (files != null) for (File f : files) if (f.isFile() && !f.getName().equals("catalog.json") && !used(f)) f.delete();
    }
    private boolean used(File f) { for (Item x : items) if (audio(x).equals(f)) return true; return false; }
    File audio(Item x) { return new File(dir, x.id + ".som"); }
    File chart(Item x) { return new File(dir, "charts/" + x.id + ".json"); }

    synchronized boolean has(String src) { for (Item x : items) if (x.src.equals(src)) return true; return false; }
    synchronized List<Item> list() { return new ArrayList<>(items); }

    synchronized void save() throws IOException {
        try {
            JSONArray s = new JSONArray();
            for (Item x : items) s.put(new JSONObject().put("id", x.id).put("title", x.title).put("artist", x.artist).put("category", x.tab).put("src", x.src)
                .put("length_ms", x.length).put("notes", new JSONArray(java.util.Arrays.toString(x.notes))).put("chart", "charts/" + x.id + ".json").put("audio", x.id + ".som"));
            write(new File(dir, "catalog.json"), new JSONObject().put("v", 1).put("lead_ms", LEAD).put("silence_ms", LEAD).put("categories", new JSONArray()).put("songs", s).toString());
        } catch (JSONException e) { throw new IOException(e); }
    }
    private static void write(File f, String s) throws IOException {        // troca inteira: cair no meio não estraga a lista
        File part = new File(f.getPath() + ".novo");
        try (FileOutputStream o = new FileOutputStream(part)) { o.write(s.getBytes("UTF-8")); }
        if (!part.renameTo(f)) throw new IOException("sem espaço");
    }

    /** Converte o arquivo, que passa a ser do estúdio. Chame fora do laço do jogo. */
    Item add(File in, String title, String artist, String tab, String src, Decoder d, Library.Progress p) throws IOException, Transcriber.Refused {
        try {
            if (in.length() > MAX_BYTES) throw new Transcriber.Refused("O arquivo passa de 100 MB.");
            Transcriber.Mono m = d.decode(in, v -> p.at(v * 0.6f));
            Item x = new Item();
            JSONObject c = Transcriber.run(m.out, m.n, LEAD, v -> p.at(0.6f + v * 0.4f));
            x.id = "meu-" + Long.toString(System.currentTimeMillis(), 36) + Long.toString((long) (Math.random() * 46656), 36);
            x.title = title.isEmpty() ? "Sem nome" : title; x.artist = artist; x.tab = tab; x.src = src;
            x.length = (int) (m.n * 1000L / Transcriber.RATE) + LEAD;
            x.notes = new int[4];
            for (int i = 0; i < 4; i++) x.notes[i] = c.getJSONArray("notes").getJSONArray(i).length();
            write(chart(x), c.put("id", x.id).toString());
            if (!in.renameTo(audio(x))) throw new IOException("sem espaço");
            synchronized (this) { items.add(x); }
            save();
            return x;
        } catch (JSONException e) { throw new IOException(e); }
        finally { in.delete(); }
    }

    boolean mine(String id) { for (Item x : list()) if (x.id.equals(id)) return true; return false; }
    /** Guarda os acordes corrigidos pela pessoa. */
    synchronized void chords(String id, Chords c) throws IOException {
        for (Item x : items) if (x.id.equals(id)) try {
            JSONArray l = new JSONArray();
            for (int i = 0; i < c.ms.length; i++) l.put(new JSONArray().put(c.ms[i]).put(c.name[i]));
            write(chart(x), new JSONObject(Library.text(new FileInputStream(chart(x)))).put("chords", l).toString());
        } catch (JSONException e) { throw new IOException(e); }
    }

    synchronized void remove(Item x) throws IOException { items.remove(x); save(); audio(x).delete(); chart(x).delete(); }
    synchronized void move(Item x, int by) throws IOException {
        int i = items.indexOf(x), j = i + by;
        if (i < 0 || j < 0 || j >= items.size()) return;
        items.set(i, items.get(j)); items.set(j, x);
        save();
    }

    /** "Artista - Música" no nome do arquivo, quando não há tags. */
    static String[] names(String file, String title, String artist) {
        String[] n = file.replaceAll("\\.[^.]+$", "").replace('_', ' ').split(" - ", 2);
        return new String[] {title != null && !title.trim().isEmpty() ? title.trim() : n[n.length - 1].trim(), artist != null && !artist.trim().isEmpty() ? artist.trim() : n.length > 1 ? n[0].trim() : ""};
    }
}
