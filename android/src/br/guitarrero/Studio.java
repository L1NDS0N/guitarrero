package br.guitarrero;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Músicas da própria pessoa, convertidas e guardadas no aparelho; só sai a que a pessoa puser no bloco de uma sala (Block.java): catalog.json, charts/ e o áudio como veio. */
final class Studio {
    static final int LEAD = 2000, MAX_SECONDS = 720;
    static final int CIFRA = 1;                             // o mesmo de cifra.js
    static final long MAX_BYTES = 100_000_000L;
    static final String TAB = "Minhas músicas";

    /** Instrumentos, na ordem em que se oferecem: a chave e o nome. É PARTS em web/js/band.js. */
    static final String[] PARTS = {"guitarra", "baixo", "bateria", "teclado", "voz"}, PART_NAME = {"Guitarra", "Baixo", "Bateria", "Teclado", "Voz"};
    static String name(String part) { return PART_NAME[Math.max(0, java.util.Arrays.asList(PARTS).indexOf(part))]; }

    interface Says { boolean at(float v, String what); }    // andamento e o que está fazendo; false cancela
    interface Decoder {
        Transcriber.Mono decode(File f, Library.Progress p) throws IOException, Transcriber.Refused;
        /** Notas de cada instrumento pedido, com a banda separada antes; falta o que quase não toca. Em "stem", o arquivo provisório com o som dele, se houver. null: não dá neste aparelho, ou sem internet para baixar o separador.
         * was: os acordes guardados (was()), para que os corrigidos pela pessoa passem para os novos; null: não há. */
        default Map<String, JSONObject> band(File f, List<String> want, JSONObject was, Says p) throws IOException, Transcriber.Refused { return null; }
        /** O som inteiro, aos pedaços, com os canais e a taxa do arquivo: para o disco de PS1 (Burn). */
        default void pcm(File f, Library.Progress p, Pcm to) throws IOException, Transcriber.Refused { throw new Transcriber.Refused("Este aparelho não abre o som."); }
    }
    interface Pcm { void add(short[] pcm, int len, int channels, int rate) throws Transcriber.Refused; }
    static Map<String, JSONObject> charts(JSONObject o) { Map<String, JSONObject> m = new HashMap<>(); for (String k : PARTS) if (o.optJSONObject(k) != null) m.put(k, o.optJSONObject(k)); return m; }

    static final class Item {
        String id, title, artist, tab, src;
        int length;
        int[] notes;
        String chart, back = "";                            // arquivo das notas de agora e das de antes (vazio: não há)
        int gen, backGen;                                   // número do gerador que as fez; 0: de antes de haver número
        boolean hand, backHand;                             // a pessoa mexeu nelas
        String album = "", genre, year = "";                // do arquivo (Tags); genre null: ainda não foi lido
        int melody;                                         // trechos da melodia da voz; é da música, não do instrumento
        int rev;                                            // quantas vezes já trocaram: o recorde é de um mapa só
        int cifra;                                          // número de quem achou os acordes (cifra.js); 0: o gerador antigo
        String part = PARTS[0];                             // instrumento das notas de agora
        final Map<String, double[]> lifts = new HashMap<>();           // a faixa separada de cada instrumento, para tocar mais alto: desvio e volume (Lift); o som fica em stem()
        /** Falta a faixa do instrumento que se toca. Não vale para a que veio de outra pessoa: não se sabe de que instrumento são as notas. */
        boolean flat() { return !stale() && !lifts.containsKey(part) && !Clean.received(this); }
        final Map<String, Item> others = new LinkedHashMap<>();        // notas dos outros já feitos: só os campos das notas
        boolean has(String p) { return p.equals(part) || others.containsKey(p); }
        /** O mapa de que é o recorde: o mesmo nome de Library.Song.map(). */
        String map() { return rev == 0 && part.equals(PARTS[0]) ? id : id + "~" + rev + (part.equals(PARTS[0]) ? "" : "." + part); }
        List<String> left() { List<String> l = new ArrayList<>(); for (String p : PARTS) if (!has(p)) l.add(p); return l; }
        boolean empty() { for (int n : notes) if (n > 0) return false; return true; }
        /** As notas são de um gerador mais velho que o de agora, ou não há nenhuma. */
        boolean stale() { return empty() || gen < Transcriber.GEN; }
        /** Os acordes são do gerador antigo. */
        boolean untuned() { return !empty() && cifra < CIFRA; }
    }

    final File dir;
    final List<Item> items = new ArrayList<>();             // na ordem do menu
    volatile String status = "";
    volatile boolean busy;
    private boolean blind;                                  // o catálogo não abriu: gravar outro por cima perderia as músicas

    // O aplicativo reaberto cria outro Studio, e uma conversão do anterior pode ainda estar andando: só o último grava
    private static final java.util.Map<String, Studio> LAST = new java.util.HashMap<>();

    Studio(File dir) {
        this.dir = dir;
        synchronized (LAST) { LAST.put(dir.getPath(), this); read(); }
    }
    private void read() {
        new File(dir, "charts").mkdirs();
        try {
            File f = new File(dir, "catalog.json");
            JSONArray s = f.isFile() ? new JSONObject(Library.text(new FileInputStream(f))).getJSONArray("songs") : new JSONArray();
            for (int i = 0; i < s.length(); i++) {
                JSONObject o = s.getJSONObject(i);
                Item x = new Item();
                x.id = o.getString("id"); x.title = o.getString("title"); x.artist = o.getString("artist"); x.tab = o.optString("tab", o.getString("category")); x.album = o.optString("album"); x.genre = o.has("genre") ? o.getString("genre") : null; x.year = o.optString("year"); x.src = o.optString("src");
                x.length = o.getInt("length_ms"); x.melody = o.optInt("melody"); x.notes = Library.ints(o.getJSONArray("notes"));
                x.chart = name(x.id, o.optString("chart"), "charts/" + x.id + ".json"); x.back = name(x.id, o.optString("back"), "");
                if (java.util.Arrays.asList(PARTS).contains(o.optString("part"))) x.part = o.getString("part");
                JSONObject more = o.optJSONObject("parts");
                if (more != null) for (String k : PARTS) if (more.optJSONObject(k) != null && !k.equals(x.part)) {
                    JSONObject m = more.getJSONObject(k);
                    Item y = new Item();
                    y.notes = Library.ints(m.getJSONArray("notes")); y.chart = name(x.id, m.optString("chart"), "charts/nada"); y.back = name(x.id, m.optString("back"), "");
                    y.gen = m.optInt("gen"); y.backGen = m.optInt("back_gen"); y.rev = m.optInt("rev"); y.hand = m.optBoolean("hand"); y.backHand = m.optBoolean("back_hand"); y.cifra = m.optInt("cifra");
                    if (!file(y.back).isFile()) y.back = "";
                    if (file(y.chart).isFile()) x.others.put(k, y);
            }
                JSONObject own = o.optJSONObject("lifts");
                if (own != null) for (String k : PARTS) if (own.optJSONArray(k) != null && stem(dir, x.id, k).isFile()) x.lifts.put(k, new double[] {own.getJSONArray(k).getDouble(0), own.getJSONArray(k).getDouble(1)});
                x.gen = o.optInt("gen"); x.backGen = o.optInt("back_gen"); x.rev = o.optInt("rev"); x.cifra = o.optInt("cifra"); x.hand = o.optBoolean("hand"); x.backHand = o.optBoolean("back_hand");
                if (!file(x.back).isFile()) x.back = "";
                if (!file(x.chart).isFile()) x.notes = new int[4];      // o som está aqui: dá para refazer as notas
                if (audio(x).isFile()) items.add(x);
            }
        } catch (IOException | JSONException e) { System.err.println("Guitarrero: estúdio: " + e); blind = true; return; }
        File[] files = dir.listFiles();                     // sobra de conversão interrompida
        if (files != null) for (File f : files) if (f.isFile() && !f.getName().equals("catalog.json") && !used(f)) f.delete();
        files = new File(dir, "charts").listFiles();
        if (files != null) for (File f : files) if (!used(f)) f.delete();
    }
    private static String name(String id, String s, String def) { return s.startsWith("charts/" + id + ".") && s.endsWith(".json") && s.indexOf('/', 7) < 0 ? s : def; }
    private boolean used(File f) { for (Item x : items) { if (audio(x).equals(f) || holds(x, f)) return true; for (String k : x.lifts.keySet()) if (stem(dir, x.id, k).equals(f)) return true; } return false; }
    private boolean holds(Item x, File f) { if (file(x.chart).equals(f) || file(x.back).equals(f)) return true; for (Item y : x.others.values()) if (holds(y, f)) return true; return false; }
    static File stem(File dir, String id, String part) { return new File(dir, id + "." + part + ".faixa"); }
    File audio(Item x) { return new File(dir, x.id + ".som"); }
    private File file(String name) { return new File(dir, name); }
    private JSONObject read(String name) throws IOException, JSONException { return new JSONObject(Library.text(new FileInputStream(file(name)))); }
    File chart(Item x) { return file(x.chart); }
    /** As notas de agora, do instrumento em uso. */
    synchronized JSONObject now(Item x) throws IOException, JSONException { return read(x.chart); }

    synchronized boolean has(String src) { for (Item x : items) if (x.src.equals(src)) return true; return false; }
    synchronized List<Item> list() { return new ArrayList<>(items); }
    synchronized Item find(String id) { for (Item x : items) if (x.id.equals(id)) return x; return null; }

    String by = Tags.ORDERS[0];                             // como as músicas sem aba própria se organizam
    /** Músicas de antes de haver gênero, ou que vieram de outra pessoa: lê do som guardado. Nome e artista já escritos ficam. */
    boolean fill() throws IOException {
        boolean any = false;
        for (Item x : list()) if (x.genre == null) {
            String[] t = Tags.read(audio(x), x.src.replaceAll("^sala\\|", "").split("\\|", 2)[0]);
            synchronized (this) { x.genre = t[Tags.GENRE]; x.album = t[Tags.ALBUM]; x.year = t[Tags.YEAR]; if (x.artist.isEmpty()) x.artist = t[Tags.ARTIST]; }
            any = true;
        }
        if (any) save();
        return any;
    }
    synchronized void save() throws IOException {
        try {
            JSONArray s = new JSONArray();
            List<String> places = Tags.places(items, by);
            for (Item x : items) {
                JSONObject more = new JSONObject(), own = new JSONObject();
                for (Map.Entry<String, double[]> e : x.lifts.entrySet()) own.put(e.getKey(), new JSONArray().put(e.getValue()[0]).put(e.getValue()[1]));
                for (Map.Entry<String, Item> e : x.others.entrySet()) { Item y = e.getValue(); more.put(e.getKey(), new JSONObject().put("notes", new JSONArray(java.util.Arrays.toString(y.notes))).put("chart", y.chart).put("gen", y.gen).put("cifra", y.cifra).put("rev", y.rev).put("hand", y.hand).put("back", y.back).put("back_gen", y.backGen).put("back_hand", y.backHand)); }
                s.put(new JSONObject().put("id", x.id).put("title", x.title).put("artist", x.artist).put("category", places.get(items.indexOf(x))).put("tab", x.tab).put("album", x.album).putOpt("genre", x.genre).put("year", x.year).put("src", x.src)
                .put("length_ms", x.length).put("notes", new JSONArray(java.util.Arrays.toString(x.notes))).put("chart", x.chart).put("audio", x.id + ".som")
                .put("gen", x.gen).put("cifra", x.cifra).put("rev", x.rev).put("hand", x.hand).put("back", x.back).put("back_gen", x.backGen).put("back_hand", x.backHand).put("part", x.part).put("parts", more).put("melody", x.melody).put("lifts", own));
            }
            String all = new JSONObject().put("v", 1).put("lead_ms", LEAD).put("silence_ms", LEAD).put("categories", new JSONArray()).put("songs", s).toString();
            synchronized (LAST) {
                if (blind) throw new IOException("o catálogo não abriu");
                if (LAST.get(dir.getPath()) != this) throw new IOException("o estúdio foi reaberto");
                write(file("catalog.json"), all);
            }
        } catch (JSONException e) { throw new IOException(e); }
    }
    private static void write(File f, String s) throws IOException {        // troca inteira: cair no meio não estraga a lista
        File part = new File(f.getPath() + ".novo");
        try {
            try (FileOutputStream o = new FileOutputStream(part)) { o.write(s.getBytes("UTF-8")); o.getFD().sync(); }       // no disco antes de tomar o lugar da outra
            if (!part.renameTo(f)) throw new IOException("sem espaço");
        } catch (IOException e) { part.delete(); throw e; }
    }

    /* ---------------------------------------------- a faixa do instrumento (Lift) */

    // d.band, com o som separado de cada instrumento tirado das notas e posto em stems
    private static Map<String, JSONObject> band(Decoder d, File f, List<String> want, JSONObject was, Says p, Map<String, File> stems) throws IOException, Transcriber.Refused {
        Map<String, JSONObject> all = d.band(f, want, was, p);
        if (all != null) for (Map.Entry<String, JSONObject> e : all.entrySet()) { Object s = e.getValue().remove("stem"); if (s != null) stems.put(e.getKey(), new File(s.toString())); }
        return all;
    }
    // Encaixa na gravação e guarda, depois das notas: se não couber ou não encaixar, a música toca como sempre, e nada mais se perde
    private void raise(Item x, Map<String, File> stems, Decoder d) {
        Transcriber.Mono mix = null;
        for (Map.Entry<String, File> e : stems.entrySet()) try {
            if (mix == null) mix = d.decode(audio(x), v -> true);
            Transcriber.Mono s = d.decode(e.getValue(), v -> true);
            double lag = Lift.fit(mix.out, mix.n, s.out, s.n);
            if (Double.isNaN(lag)) throw new IOException("não encaixa na gravação");
            File to = stem(dir, x.id, e.getKey());
            synchronized (this) {
                if (!items.contains(x)) return;
                if (!e.getValue().renameTo(to)) copy(e.getValue(), to);
                x.lifts.put(e.getKey(), new double[] {lag / Transcriber.RATE, Lift.room(mix.peak / 32768.0, s.peak / 32768.0)});
                save();
            }
            System.out.println("Guitarrero: faixa " + e.getKey() + ", " + to.length() + " bytes, desvio " + Math.round(lag * 1000 / Transcriber.RATE * 100) / 100.0 + " ms");
        } catch (IOException | Transcriber.Refused | OutOfMemoryError ex) { if (!stem(dir, x.id, e.getKey()).isFile()) x.lifts.remove(e.getKey()); System.err.println("Guitarrero: faixa " + e.getKey() + ": " + ex); }
        finally { e.getValue().delete(); }
    }
    private static void copy(File from, File to) throws IOException {
        try (FileInputStream in = new FileInputStream(from); FileOutputStream o = new FileOutputStream(to)) {
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            o.getFD().sync();
        } catch (IOException e) { to.delete(); throw e; }
    }
    /** Só a faixa do instrumento de agora, para tocar mais alto. Notas, acordes e recordes ficam. Chame fora do laço do jogo. */
    void redoLift(Item x, Decoder d, Library.Progress p) throws IOException, Transcriber.Refused {
        Map<String, File> stems = new HashMap<>();
        String part = x.part;
        if (band(d, audio(x), java.util.Collections.singletonList(part), null, (v, w) -> p.at(v), stems) == null) throw new Transcriber.Refused(NO_BAND);
        raise(x, stems, d);
        if (!x.lifts.containsKey(part)) throw new Transcriber.Refused("Não consegui destacar este instrumento nesta gravação. A música toca como sempre.");
    }

    /** Converte o arquivo, que passa a ser do estúdio se der certo; se não, continua de quem chamou. Fora do laço do jogo. */
    Item add(File in, String title, String artist, String tab, String src, Decoder d, Library.Progress p) throws IOException, Transcriber.Refused { return add(in, title, artist, tab, src, d, p, false); }
    /** blank: só batidas e acordes, sem notas. */
    Item add(File in, String title, String artist, String tab, String src, Decoder d, Library.Progress p, boolean blank) throws IOException, Transcriber.Refused { return add(in, title, artist, tab, src, d, (v, w) -> p.at(v), blank, java.util.Collections.singletonList(PARTS[0])); }
    /** want: instrumentos a escutar; vale o primeiro que tocar, e os outros ficam prontos para trocar. */
    Item add(File in, String title, String artist, String tab, String src, Decoder d, Says p, boolean blank, List<String> want) throws IOException, Transcriber.Refused {
        try {
            if (in.length() > MAX_BYTES) throw new Transcriber.Refused("O arquivo passa de 100 MB.");
            final Item x = new Item();
            final Map<String, File> stems = new HashMap<>();
            Map<String, JSONObject> all = blank ? null : band(d, in, want, null, p, stems); // só para as batidas e os acordes não é preciso separar a banda
            x.gen = Transcriber.GEN;
            if (all == null || all.isEmpty()) {             // do jeito antigo, com a banda inteira junta; o número do gerador velho faz a tela oferecer refazer
                Transcriber.Mono m = d.decode(in, v -> p.at(v * 0.6f, ""));
                x.length = (int) (m.n * 1000L / Transcriber.RATE) + LEAD;
                if (all == null && !blank) x.gen = Transcriber.WHOLE;
                all = new HashMap<>();
                all.put(want.get(0), Transcriber.run(m.out, m.n, LEAD, v -> p.at(0.6f + v * 0.4f, "")));
                x.length = (int) (m.n * 1000L / Transcriber.RATE) + LEAD;
            }
            for (String k : want) if (all.containsKey(k)) { x.part = k; break; }
            JSONObject c = all.remove(x.part);
            if (x.length == 0) x.length = c.optInt("length_ms", LEAD);     // da página que separou
            c.remove("length_ms"); x.cifra = c.optInt("cifra");
            if (!p.at(1, "")) throw new Transcriber.Refused("cancelada");
            x.id = "meu-" + Long.toString(System.currentTimeMillis(), 36) + Long.toString((long) (Math.random() * 46656), 36);
            x.title = title.isEmpty() ? "Sem nome" : title; x.artist = artist; x.tab = tab; x.src = src;
            String[] tags = Tags.read(in, src.split("\\|", 2)[0]);
            x.album = tags[Tags.ALBUM]; x.genre = tags[Tags.GENRE]; x.year = tags[Tags.YEAR];
            if (blank) c = Edit.blank(c);
            x.notes = Edit.counts(c); x.melody = lines(c); x.chart = "charts/" + x.id + ".json";
            try {
                write(file(x.chart), c.put("id", x.id).toString());
                for (Map.Entry<String, JSONObject> e : all.entrySet()) x.others.put(e.getKey(), other(x.id, e.getKey(), e.getValue()));
                if (!in.renameTo(audio(x))) throw new IOException("sem espaço");
                synchronized (this) { items.add(x); save(); }
            } catch (IOException e) {                       // não coube: nada fica pela metade
                synchronized (this) { items.remove(x); }
                drop(x); audio(x).delete();
                throw e;
            }
            raise(x, stems, d);
            return x;
        } catch (JSONException e) { throw new IOException(e); }
    }

    private Item other(String id, String part, JSONObject c) throws IOException, JSONException {
        Item y = new Item();
        c.remove("length_ms");
        y.notes = Edit.counts(c); y.gen = Transcriber.GEN; y.cifra = c.optInt("cifra"); y.chart = "charts/" + id + "." + part + ".json";
        try { write(file(y.chart), c.put("id", id).toString()); } catch (IOException e) { file(y.chart).delete(); throw e; }
        return y;
    }
    private void drop(Item x) { file(x.chart).delete(); if (!x.back.isEmpty()) file(x.back).delete(); for (Item y : x.others.values()) drop(y); }

    /** Notas de mais um instrumento na mesma música. As de agora continuam valendo. Chame fora do laço do jogo. */
    void addPart(Item x, String part, Decoder d, Says p) throws IOException, Transcriber.Refused {
        final JSONObject was = was(x);
        final Map<String, File> stems = new HashMap<>();
        Map<String, JSONObject> all = band(d, audio(x), java.util.Collections.singletonList(part), was, p, stems);
        if (all == null) throw new Transcriber.Refused(NO_BAND);
        JSONObject c = all.get(part);
        if (c == null) throw new Transcriber.Refused("Este instrumento quase não toca nesta gravação.");
        if (!p.at(1, "")) throw new Transcriber.Refused("cancelada");
        synchronized (this) {
            if (!items.contains(x)) throw new IOException("a música foi apagada");
            if (x.has(part)) return;
            Item y = null;
            try {
                if (file(x.chart).isFile()) Edit.keep(read(x.chart), c);
                boolean good = tune(x, c, was);
                JSONArray tune = c.optJSONArray("melody");
                x.others.put(part, y = other(x.id, part, c));
                if (good && !x.empty()) spread(x, c);
                tune(x, tune, c.optJSONArray("mouth"));
                save();
            } catch (IOException | JSONException e) { x.others.remove(part); if (y != null) drop(y); throw e instanceof IOException ? (IOException) e : new IOException(e); }
        }
        raise(x, stems, d);
    }
    private static int lines(JSONObject c) { return c.optJSONArray("melody") == null ? 0 : c.optJSONArray("melody").length(); }
    /** Põe a melodia da voz, e a boca de quem canta, em todas as notas guardadas que não as têm. */
    private void tune(Item x, JSONArray melody, JSONArray mouth) throws IOException, JSONException {
        if (melody == null && mouth == null) return;
        List<String> all = new ArrayList<>(java.util.Arrays.asList(x.chart, x.back));
        for (Item y : x.others.values()) { all.add(y.chart); all.add(y.back); }
        for (String f : all) if (!f.isEmpty() && file(f).isFile()) {
            JSONObject c = read(f);
            boolean tall = melody != null && lines(c) == 0, open = mouth != null && c.optJSONArray("mouth") == null;
            if (tall) c.put("melody", melody);
            if (open) c.put("mouth", mouth);
            if (tall || open) write(file(f), c.toString());
        }
        x.melody = lines(read(x.chart));
    }
    /** Escuta a voz de uma música de antes de haver melodia, para cantar. As notas e os recordes ficam como estão. Chame fora do laço do jogo. */
    void melody(Item x, Decoder d, Says p) throws IOException, Transcriber.Refused {
        Map<String, JSONObject> all = d.band(audio(x), java.util.Collections.singletonList("voz"), null, p);
        if (all == null) throw new Transcriber.Refused(NO_BAND);
        JSONObject c = all.get("voz");
        if (c == null || lines(c) == 0) throw new Transcriber.Refused("Quase não há voz nesta gravação. Escolha outra para cantar.");
        if (!p.at(1, "")) throw new Transcriber.Refused("cancelada");
        synchronized (this) {
            if (!items.contains(x)) throw new IOException("a música foi apagada");
            try { tune(x, c.getJSONArray("melody"), c.optJSONArray("mouth")); save(); } catch (JSONException e) { throw new IOException(e); }
        }
    }
    static final String NO_BAND = "Não consegui baixar o separador de instrumentos, ou ele não roda neste aparelho. Confira a internet e tente de novo.";
    /** Troca o instrumento que se toca. As notas do outro ficam guardadas, com o recorde delas. */
    synchronized void use(Item x, String part) throws IOException {
        Item y = x.others.get(part), was = copy(x);
        if (y == null) return;
        String old = x.part;
        x.others.remove(part);
        if (file(was.chart).isFile()) x.others.put(old, was);       // também a que ainda está em branco
        put(x, y); x.part = part;
        try { save(); } catch (IOException e) { x.others.remove(old); x.others.put(part, y); put(x, was); x.part = old; throw e; }
    }

    /** Guarda uma música que veio de outra pessoa (Block), já conferida, na aba Recebidas. Chame fora do laço do jogo. */
    void receive(JSONObject card, File sound, File chart) throws IOException {
        String src = "sala|" + card.optString("file");
        if (has(src)) return;
        final Item x = new Item();
        x.id = "meu-" + Long.toString(System.currentTimeMillis(), 36) + Long.toString((long) (Math.random() * 46656), 36);
        x.title = card.optString("title"); x.artist = card.optString("artist"); x.tab = "Recebidas"; x.src = src;
        x.length = card.optInt("ms"); x.gen = Transcriber.GEN; x.chart = "charts/" + x.id + ".json";
        try {
            JSONObject c = new JSONObject(Library.text(new FileInputStream(chart))).put("id", x.id);
            x.notes = Edit.counts(c);
            write(file(x.chart), c.toString());
            try (FileInputStream in = new FileInputStream(sound); FileOutputStream o = new FileOutputStream(audio(x))) {
                byte[] b = new byte[65536];
                for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
                o.getFD().sync();
            }
            if (audio(x).length() != card.optLong("size")) throw new IOException("cortada");
            synchronized (this) { items.add(x); save(); }
        } catch (IOException | JSONException e) {           // não coube: nada fica pela metade
            synchronized (this) { items.remove(x); }
            file(x.chart).delete(); audio(x).delete();
            throw new IOException(e);
        }
    }

    boolean mine(String id) { for (Item x : list()) if (x.id.equals(id)) return true; return false; }
    /** Guarda os acordes corrigidos pela pessoa. Valem também para as notas de antes: voltar a elas não desfaz a correção. */
    synchronized void chords(String id, Chords c) throws IOException {
        for (Item x : items) if (x.id.equals(id)) try {
            JSONObject now = read(x.chart), fixed = new JSONObject();
            String had = " " + (now.optJSONArray("mended") == null ? "" : now.optJSONArray("mended").join(" ")) + " ";
            JSONArray l = new JSONArray(), old = now.optJSONArray("chords"), mended = new JSONArray();
            for (int i = 0, j = 0; i < c.ms.length; i++) {
                l.put(new JSONArray().put(c.ms[i]).put(c.name[i]));
                while (old != null && j < old.length() && old.getJSONArray(j).getInt(0) < c.ms[i]) j++;
                boolean differs = old != null && j < old.length() && old.getJSONArray(j).getInt(0) == c.ms[i] && !old.getJSONArray(j).getString(1).equals(c.name[i]);
                if (differs || had.contains(" " + c.ms[i] + " ")) mended.put(c.ms[i]);
            }
            if (now.has("cifra")) fixed.put("cifra", now.getInt("cifra"));
            spread(x, fixed.put("chords", l).put("mended", mended));
        } catch (JSONException e) { throw new IOException(e); }
    }
    // Os acordes são da música: os mesmos em todas as notas guardadas. mended: a hora de cada um que a pessoa corrigiu
    private void spread(Item x, JSONObject from) throws IOException, JSONException {
        for (String f : new String[] {x.chart, x.back}) if (!f.isEmpty() && file(f).isFile()) write(file(f), copy(read(f), from).toString());
        x.cifra = from.optInt("cifra");
        for (Item y : x.others.values()) spread(y, from);
    }
    private static JSONObject copy(JSONObject c, JSONObject from) throws JSONException {
        JSONArray m = from.optJSONArray("mended");
        return c.put("chords", from.getJSONArray("chords")).put("mended", m != null && m.length() > 0 ? m : null).put("cifra", from.opt("cifra"));      // null tira
    }
    /** Os acordes de agora, com o que a página que escuta precisa para achar os corrigidos pela pessoa. null: não há. */
    private synchronized JSONObject was(Item x) throws IOException {
        if (!file(x.chart).isFile()) return null;
        try {
            JSONObject c = read(x.chart);
            JSONArray l = c.optJSONArray("chords");
            return l == null || l.length() == 0 ? null : new JSONObject().put("chords", l).put("mended", c.opt("mended")).put("beats", c.getJSONArray("beats")).put("cifra", c.opt("cifra"));
        } catch (JSONException e) { throw new IOException(e); }
    }
    // Os acordes de c, recém-escutados, valem? Se não vieram das faixas separadas, ou a pessoa mexeu nos dela enquanto o jogo escutava, c fica com os guardados
    private boolean tune(Item x, JSONObject c, JSONObject was) throws IOException, JSONException {
        JSONObject now = was(x);
        if (now == null || c.has("cifra") && now.toString().equals(String.valueOf(was))) return true;
        copy(c, now);
        return false;
    }

    /* ---------------------------------------------- trocar as notas */

    /** Escuta a música de novo com o gerador de agora. Os acordes também, menos os que a pessoa corrigiu; a letra e as batidas que ela acertou ficam. Chame fora do laço do jogo. */
    void redo(Item x, Decoder d, Library.Progress p) throws IOException, Transcriber.Refused {
        try {
            final JSONObject was = was(x);
            final Map<String, File> stems = new HashMap<>();
            Map<String, JSONObject> all = band(d, audio(x), java.util.Collections.singletonList(x.part), was, (v, w) -> p.at(v), stems);
            int gen = Transcriber.GEN;
            JSONObject c = all == null ? null : all.get(x.part);
            if (c == null) {
                if (all == null && !x.empty()) throw new Transcriber.Refused(NO_BAND);      // refazer do jeito antigo daria as mesmas notas
                Transcriber.Mono m = d.decode(audio(x), v -> p.at(v * 0.6f));
                c = Transcriber.run(m.out, m.n, LEAD, v -> p.at(0.6f + v * 0.4f));
                if (all == null) gen = Transcriber.WHOLE;
            }
            c.put("id", x.id).remove("length_ms");
            if (!p.at(1)) throw new Transcriber.Refused("cancelada");
            synchronized (this) {
                if (!items.contains(x)) throw new IOException("a música foi apagada");
                try { if (file(x.chart).isFile()) Edit.keep(read(x.chart), c); } catch (IOException | JSONException e) { System.err.println("Guitarrero: notas de antes: " + e); }
                boolean good = tune(x, c, was);
                change(x, c, gen, false, false, false);            // as de antes ficam como estavam, com os acordes delas
                if (good && !x.others.isEmpty()) try { for (Item y : x.others.values()) spread(y, c); save(); } catch (IOException e) { System.err.println("Guitarrero: acordes dos outros instrumentos: " + e); }
            }
            raise(x, stems, d);
        } catch (JSONException e) { throw new IOException(e); }
    }
    /** Renova só os acordes, menos os que a pessoa corrigiu. As notas e os recordes ficam. Chame fora do laço do jogo. */
    void redoChords(Item x, Decoder d, Library.Progress p) throws IOException, Transcriber.Refused {
        final JSONObject was = was(x);
        final Map<String, File> stems = new HashMap<>();
        Map<String, JSONObject> all = band(d, audio(x), java.util.Collections.singletonList(x.part), was, (v, w) -> p.at(v), stems);
        if (all == null) throw new Transcriber.Refused(NO_BAND);
        JSONObject c = all.get(x.part);
        if (c == null) throw new Transcriber.Refused("Este instrumento quase não toca nesta gravação.");
        if (!p.at(1)) throw new Transcriber.Refused("cancelada");
        synchronized (this) {
            if (!items.contains(x)) throw new IOException("a música foi apagada");
            try { if (!tune(x, c, was)) throw new Transcriber.Refused("Os acordes mudaram enquanto o jogo escutava. Tente de novo."); }
            catch (JSONException e) { throw new IOException(e); }
            try { spread(x, c); } catch (JSONException e) { throw new IOException(e); }
            save();
        }
        if (!Clean.received(x)) raise(x, stems, d);          // de outra pessoa: não se sabe de que instrumento são as notas
    }
    /** Notas mudadas pela pessoa (Edit). A versão guardada para voltar é a última que não era dela. */
    synchronized void notes(Item x, JSONObject chart) throws IOException { notes(x, chart, new ArrayList<String>(), false); }
    /** more: o que mais mudou (Edit.edits), acordes, letra e batidas, que valem para todos os instrumentos; same: as notas são as mesmas, e os recordes ficam. */
    synchronized void notes(Item x, JSONObject chart, List<String> more, boolean same) throws IOException {
        if (more.contains("chords")) try { chart.put("mended", Edit.mended(chart.getJSONArray("chords"), read(x.chart))); more = new ArrayList<>(more); more.add("mended"); } catch (JSONException e) { throw new IOException(e); }
        change(x, chart, x.gen, true, x.hand, same);
        if (!more.isEmpty()) for (Item y : x.others.values()) try {
            JSONObject c = read(y.chart);
            for (String k : more) if (chart.has(k)) c.put(k, chart.get(k)); else c.remove(k);
            write(file(y.chart), c.toString());
        } catch (IOException | JSONException e) { System.err.println("Guitarrero: outro instrumento: " + e); }      // as notas abertas já estão salvas; o outro fica com o que tinha
    }

    // As notas novas vão para um arquivo novo, e só o catálogo, trocado de uma vez, diz qual vale: cair em qualquer ponto deixa as de antes ou as novas, inteiras
    private void change(Item x, JSONObject c, int gen, boolean hand, boolean keep, boolean same) throws IOException {
        if (!items.contains(x)) throw new IOException("a música foi apagada");
        Item was = copy(x);
        int[] n;
        try {
            n = Edit.counts(c);
            if (c.optJSONArray("mouth") == null && file(x.chart).isFile()) c.putOpt("mouth", read(x.chart).optJSONArray("mouth"));
            if (lines(c) == 0 && x.melody > 0 && file(x.chart).isFile()) c.putOpt("melody", read(x.chart).optJSONArray("melody"));      // de antes, ou do jeito antigo, sem a banda separada
        } catch (JSONException e) { throw new IOException(e); }
        x.melody = lines(c);
        String stem = "charts/" + x.id + (x.part.equals(PARTS[0]) ? "." : "." + x.part + ".") + (same ? x.rev : x.rev + 1), name = stem + ".json";
        for (int i = 1; file(name).exists(); i++) name = stem + "-" + i + ".json";         // com o mesmo número: nunca por cima do que vale agora
        try {
            write(file(name), c.toString());
            if (!keep && !x.empty()) { x.back = x.chart; x.backGen = x.gen; x.backHand = x.hand; }      // sem notas, não há o que guardar
            x.chart = name; x.gen = gen; x.hand = hand; x.notes = n; x.cifra = c.optInt("cifra"); if (!same) x.rev++;
            save();
        } catch (IOException e) { put(x, was); file(name).delete(); throw e; }
        for (String f : new String[] {was.chart, was.back}) if (!f.isEmpty() && !f.equals(x.chart) && !f.equals(x.back)) file(f).delete();
    }
    /** Volta às notas de antes, como estavam. As de agora ficam no lugar delas: dá para mudar de ideia. */
    synchronized void undo(Item x) throws IOException {
        if (x.back.isEmpty() || !items.contains(x)) throw new IOException("não há notas de antes");
        Item was = copy(x);
        try {
            JSONObject c = read(x.back);
            x.notes = Edit.counts(c); x.cifra = c.optInt("cifra");
            x.chart = was.back; x.gen = was.backGen; x.hand = was.backHand; x.rev++;
            if (was.empty()) x.back = ""; else { x.back = was.chart; x.backGen = was.gen; x.backHand = was.hand; }
            save();
        } catch (IOException | JSONException e) { put(x, was); throw e instanceof IOException ? (IOException) e : new IOException(e); }
        if (was.empty()) file(was.chart).delete();
    }
    private static Item copy(Item x) { Item y = new Item(); put(y, x); return y; }
    private static void put(Item to, Item x) {              // só o que é das notas
        to.notes = x.notes; to.chart = x.chart; to.back = x.back; to.gen = x.gen; to.backGen = x.backGen; to.hand = x.hand; to.backHand = x.backHand; to.rev = x.rev; to.cifra = x.cifra;
    }

    synchronized void remove(Item x) throws IOException { remove(java.util.Collections.singletonList(x)); }
    /** Tira várias de uma vez. O catálogo é trocado antes de os arquivos saírem: cair no meio deixa sobra, que a próxima abertura limpa, e nunca uma música sem som. */
    synchronized void remove(List<Item> gone) throws IOException {
        List<Item> was = new ArrayList<>(items);
        if (!items.removeAll(gone)) return;
        try { save(); } catch (IOException e) { items.clear(); items.addAll(was); throw e; }
        for (Item x : was) if (!items.contains(x)) for (File f : files(x)) if (inside(f)) f.delete();
    }
    /** Tudo o que é de uma música: o som, as faixas separadas, as notas de agora e as de antes, de cada instrumento. */
    synchronized List<File> files(Item x) {
        List<File> l = new ArrayList<>();
        l.add(audio(x)); notes(x, l);
        for (Item y : x.others.values()) notes(y, l);
        for (String k : x.lifts.keySet()) l.add(stem(dir, x.id, k));
        return l;
    }
    private void notes(Item x, List<File> l) { l.add(file(x.chart)); if (!x.back.isEmpty()) l.add(file(x.back)); }
    /** Só se apaga dentro da pasta do estúdio, mesmo que o catálogo diga outra coisa. */
    private boolean inside(File f) throws IOException { File up = f.getCanonicalFile().getParentFile(); return up.equals(dir.getCanonicalFile()) || up.equals(file("charts").getCanonicalFile()); }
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
