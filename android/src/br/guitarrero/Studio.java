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
    static final int MAKER = 2;                             // o segundo gerador (#159); o mesmo de cura.js
    static final long MAX_BYTES = 100_000_000L;
    static final String TAB = "Minhas músicas";

    /** Instrumentos, na ordem em que se oferecem: a chave e o nome. É PARTS em web/js/band.js. */
    static final String[] PARTS = {"guitarra", "baixo", "bateria", "teclado", "voz"}, PART_NAME = {"Guitarra", "Baixo", "Bateria", "Teclado", "Voz"};
    /** Os que se tocam com os dedos: a voz se canta. */
    static final List<String> MAPS = java.util.Arrays.asList("guitarra", "baixo", "bateria", "teclado");
    /** "guitarra, baixo e bateria". */
    static String names(java.util.Collection<String> l) { StringBuilder b = new StringBuilder(); int i = 0; for (String k : l) b.append(i++ == 0 ? "" : i == l.size() ? " e " : ", ").append(name(k).toLowerCase()); return b.toString(); }
    static String name(String part) { return PART_NAME[Math.max(0, java.util.Arrays.asList(PARTS).indexOf(part))]; }

    interface Says { boolean at(float v, String what); }    // andamento e o que está fazendo; false cancela
    interface Decoder {
        Transcriber.Mono decode(File f, Library.Progress p) throws IOException, Transcriber.Refused;
        /** Notas de cada instrumento pedido, com a banda separada antes; "voz" traz só a melodia. null: não dá neste aparelho, ou sem internet para baixar o separador.
         * was: os acordes guardados (was()), para que os corrigidos pela pessoa passem para os novos; null: não há. kept: as faixas de outra vez, para não separar de novo; null: não há. by: os instrumentos que são com o segundo gerador (MAKER). */
        default Band band(File f, List<String> want, JSONObject was, Kept kept, List<String> by, Says p) throws IOException, Transcriber.Refused { return null; }
        /** O som inteiro, aos pedaços, com os canais e a taxa do arquivo: para o disco de PS1 (Burn). */
        default void pcm(File f, Library.Progress p, Pcm to) throws IOException, Transcriber.Refused { throw new Transcriber.Refused("Este aparelho não abre o som."); }
    }
    interface Pcm { void add(short[] pcm, int len, int channels, int rate) throws Transcriber.Refused; }
    /** O que sai de uma escuta: as notas por instrumento, sem os que quase não tocam, e o que se separou agora: as faixas (provisórias) de todos os que tocam, e o nome dos que não. */
    static final class Band {
        final Map<String, JSONObject> charts = new LinkedHashMap<>();
        final Map<String, File> stems = new LinkedHashMap<>();
        String why;                                         // não separou: rede, parou, formato ou velho; null: separou
        List<String> names = new ArrayList<>(), quiet = new ArrayList<>();       // names vazio: não separou nada, usou as guardadas
    }
    /** As faixas guardadas de uma música, todas da mesma separação. held: as batidas de agora, em ms do som, para o instrumento somado seguir as dos outros; null: não valem. */
    static final class Kept {
        final Map<String, File> files = new LinkedHashMap<>();
        List<String> names, quiet = new ArrayList<>();
        JSONArray held;
    }
    static List<String> only(JSONArray a) { List<String> l = new ArrayList<>(); for (String k : PARTS) for (int i = 0; a != null && i < a.length(); i++) if (k.equals(a.optString(i))) l.add(k); return l; }

    static final class Item {
        String id, title, artist, tab, src;
        int length;
        int[] notes;
        String chart, back = "";                            // arquivo das notas de agora e das de antes (vazio: não há)
        int gen, backGen;                                   // número do gerador que as fez; 0: de antes de haver número
        boolean hand, backHand;                             // a pessoa mexeu nelas
        String album = "", genre, year = "";                // do arquivo (Tags); genre null: ainda não foi lido
        int melody;                                         // trechos da melodia da voz; é da música, não do instrumento
        int rev, top, backRev = -1;                         // o número destas notas, o maior já usado e o das de antes (-1: não se sabe): o recorde é de um mapa só
        int next() { return 1 + Math.max(top, Math.max(rev, backRev)); }
        int cifra;                                          // número de quem achou os acordes (cifra.js); 0: o gerador antigo
        String part = PARTS[0];                             // instrumento das notas de agora
        final Map<String, double[]> lifts = new HashMap<>();           // a faixa separada de cada instrumento, para tocar mais alto: desvio e volume (Lift); o som fica em stem()
        /** Falta a faixa do instrumento que se toca. Não vale para a que veio de outra pessoa: não se sabe de que instrumento são as notas. */
        boolean flat() { return !empty() && !mute() && !dull.contains(part) && !lifts.containsKey(part) && !Clean.received(this); }
        List<String> quiet = new ArrayList<>(), dull = new ArrayList<>();        // os que quase não tocam nesta gravação; os que tocam, mas a faixa separada não encaixou
        List<String> split = new ArrayList<>();             // as faixas guardadas são todas da mesma separação, destes; vazio: não são
        private boolean mute() { return quiet.contains(part); }
        /** O que "Atualizar música" faria: notas, acordes e volume (a faixa). Vazio: está em dia, ou não há como melhorar. É lacks em studio.js. */
        List<String> lacks() {
            List<String> l = new ArrayList<>();
            if ((stale() || hand && back.isEmpty()) && MAPS.contains(part) && (empty() || !mute())) l.add("notas");
            if (untuned()) l.add("acordes");
            if (flat()) l.add("volume");
            return l;
        }
        /** Só há notas novas, e as de agora são da pessoa: não se troca sem perguntar. */
        boolean mine() { return hand && !empty() && lacks().contains("notas"); }
        int maker;                                          // MAKER se estas notas são do segundo gerador; 0: do de sempre
        Item twin;                                          // as do outro gerador, para o mesmo instrumento: só os campos das notas. null: não há
        /** O segundo gerador sabe escrever estas: a bateria já sai batida por batida, e a voz não é para os dedos. */
        boolean curable() { return !empty() && gen > Transcriber.WHOLE && MAPS.contains(part) && !part.equals("bateria") && !Clean.received(this); }
        final Map<String, Item> others = new LinkedHashMap<>();        // notas dos outros já feitos: só os campos das notas
        boolean has(String p) { return p.equals(part) || others.containsKey(p); }
        /** O mapa de que é o recorde: o mesmo nome de Library.Song.map(). */
        String map() { return rev == 0 && part.equals(PARTS[0]) ? id : id + "~" + rev + (part.equals(PARTS[0]) ? "" : "." + part); }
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
                    Item y = notes(x.id, more.getJSONObject(k));
                    if (file(y.chart).isFile()) x.others.put(k, y);
            }
                JSONObject own = o.optJSONObject("lifts");
                if (own != null) for (String k : PARTS) if (own.optJSONArray(k) != null && stem(dir, x.id, k).isFile()) x.lifts.put(k, new double[] {own.getJSONArray(k).getDouble(0), own.getJSONArray(k).getDouble(1)});
                x.gen = o.optInt("gen"); x.backGen = o.optInt("back_gen"); x.rev = o.optInt("rev"); x.top = o.optInt("top"); x.backRev = o.optInt("back_rev", -1); x.quiet = only(o.optJSONArray("quiet")); x.dull = only(o.optJSONArray("dull")); x.split = only(o.optJSONArray("split")); x.cifra = o.optInt("cifra"); x.hand = o.optBoolean("hand"); x.backHand = o.optBoolean("back_hand");
                if (!file(x.back).isFile()) x.back = "";
                x.maker = o.optInt("maker"); x.twin = twin(x.id, o);
                if (!file(x.chart).isFile()) x.notes = new int[4];      // o som está aqui: dá para refazer as notas
                if (audio(x).isFile()) items.add(x);
            }
        } catch (IOException | JSONException e) { System.err.println("Guitarrero: estúdio: " + e); blind = true; return; }
        File[] files = dir.listFiles();                     // sobra de conversão interrompida
        if (files != null) for (File f : files) if (f.isFile() && !f.getName().equals("catalog.json") && !used(f)) f.delete();
        files = new File(dir, "charts").listFiles();
        if (files != null) for (File f : files) if (!used(f)) f.delete();
    }
    private Item notes(String id, JSONObject m) throws JSONException {      // as notas que não estão em uso: as de outro instrumento, ou as do outro gerador
        Item y = new Item();
        y.notes = Library.ints(m.getJSONArray("notes")); y.chart = name(id, m.optString("chart"), "charts/nada"); y.back = name(id, m.optString("back"), "");
        y.gen = m.optInt("gen"); y.backGen = m.optInt("back_gen"); y.rev = m.optInt("rev"); y.top = m.optInt("top"); y.backRev = m.optInt("back_rev", -1); y.hand = m.optBoolean("hand"); y.backHand = m.optBoolean("back_hand"); y.cifra = m.optInt("cifra"); y.maker = m.optInt("maker"); y.twin = twin(id, m);
        if (!file(y.back).isFile()) y.back = "";
        return y;
    }
    private Item twin(String id, JSONObject m) throws JSONException { Item y = m.optJSONObject("twin") == null ? null : notes(id, m.getJSONObject("twin")); return y != null && file(y.chart).isFile() ? y : null; }
    private static JSONObject json(Item y) throws JSONException { return new JSONObject().put("notes", new JSONArray(java.util.Arrays.toString(y.notes))).put("chart", y.chart).put("gen", y.gen).put("cifra", y.cifra).put("rev", y.rev).put("top", y.top).put("back_rev", y.backRev).put("hand", y.hand).put("back", y.back).put("back_gen", y.backGen).put("back_hand", y.backHand).put("maker", y.maker).putOpt("twin", y.twin == null ? null : json(y.twin)); }
    private static String name(String id, String s, String def) { return s.startsWith("charts/" + id + ".") && s.endsWith(".json") && s.indexOf('/', 7) < 0 ? s : def; }
    private boolean used(File f) { for (Item x : items) { if (audio(x).equals(f) || holds(x, f)) return true; for (String k : x.lifts.keySet()) if (stem(dir, x.id, k).equals(f)) return true; } return false; }
    private boolean holds(Item x, File f) { if (file(x.chart).equals(f) || file(x.back).equals(f) || x.twin != null && holds(x.twin, f)) return true; for (Item y : x.others.values()) if (holds(y, f)) return true; return false; }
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
                for (Map.Entry<String, Item> e : x.others.entrySet()) more.put(e.getKey(), json(e.getValue()));
                s.put(new JSONObject().put("id", x.id).put("title", x.title).put("artist", x.artist).put("category", places.get(items.indexOf(x))).put("tab", x.tab).put("album", x.album).putOpt("genre", x.genre).put("year", x.year).put("src", x.src)
                .put("length_ms", x.length).put("notes", new JSONArray(java.util.Arrays.toString(x.notes))).put("chart", x.chart).put("audio", x.id + ".som")
                .put("gen", x.gen).put("cifra", x.cifra).put("rev", x.rev).put("top", x.top).put("back_rev", x.backRev).put("quiet", new JSONArray(x.quiet)).put("dull", new JSONArray(x.dull)).put("split", new JSONArray(x.split)).put("hand", x.hand).put("back", x.back).put("back_gen", x.backGen).put("back_hand", x.backHand).put("part", x.part).put("maker", x.maker).putOpt("twin", x.twin == null ? null : json(x.twin)).put("parts", more).put("melody", x.melody).put("lifts", own));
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

    private static final List<String> NONE = java.util.Collections.emptyList();
    // Uma escuta. Com as faixas de outra vez, já no lugar, não se separa nada; quem tem notas de teclado continua com a faixa dele, que só sai quando a rede dele entra na separação
    private Band band(Decoder d, Item x, List<String> want, JSONObject was, List<String> by, Says p) throws IOException, Transcriber.Refused {
        want = new ArrayList<>(want);
        Kept k = kept(x, want);
        if (x.has("teclado") && !want.contains("teclado")) want.add("teclado");
        return heard(d.band(audio(x), want, was, k, by, p));
    }
    private synchronized Kept kept(Item x, List<String> want) {
        if (x.split.isEmpty() || want.contains("teclado") && !x.split.contains("teclado")) return null;
        Kept k = new Kept();
        k.names = x.split;
        for (String n : x.split) if (x.quiet.contains(n)) k.quiet.add(n); else if (x.lifts.containsKey(n) && stem(dir, x.id, n).isFile()) k.files.put(n, stem(dir, x.id, n)); else return null;
        if (x.gen == Transcriber.GEN && file(x.chart).isFile()) try {
            JSONObject c = read(x.chart);
            JSONArray b = c.getJSONArray("beats"), out = new JSONArray();
            if (!c.has("tuned") && b.length() > 9) { for (int i = 0; i < b.length(); i++) out.put(b.getDouble(i) - LEAD); k.held = out; }
        } catch (IOException | JSONException e) { System.err.println("Guitarrero: batidas de " + x.id + ": " + e); }
        return k;
    }
    // Encaixa as faixas na gravação e as guarda, depois das notas: se não couber ou não encaixar, a música toca como sempre, e nada mais se perde. E anota quem quase não toca
    private void raise(Item x, Band b, Decoder d) {
        if (b == null || b.names.isEmpty()) return;
        if (Clean.received(x)) { for (File f : b.stems.values()) f.delete(); return; }       // de outra pessoa: não se sabe de que instrumento são as notas
        Transcriber.Mono mix = null;
        List<String> good = new ArrayList<>();
        synchronized (this) { x.split = new ArrayList<>(); }
        for (Map.Entry<String, File> e : b.stems.entrySet()) try {
            if (mix == null) mix = d.decode(audio(x), v -> true);
            Transcriber.Mono s = d.decode(e.getValue(), v -> true);
            double lag = Lift.fit(mix.out, mix.n, s.out, s.n);
            if (Double.isNaN(lag)) throw new IOException("não encaixa na gravação");
            File to = stem(dir, x.id, e.getKey());
            synchronized (this) {
                if (!items.contains(x)) return;
                if (!e.getValue().renameTo(to)) copy(e.getValue(), to);
                x.lifts.put(e.getKey(), new double[] {lag / Transcriber.RATE, Lift.room(mix.peak / 32768.0, s.peak / 32768.0)});
                good.add(e.getKey());
                save();
            }
            System.out.println("Guitarrero: faixa " + e.getKey() + ", " + to.length() + " bytes, desvio " + Math.round(lag * 1000 / Transcriber.RATE * 100) / 100.0 + " ms");
        } catch (IOException | Transcriber.Refused | OutOfMemoryError ex) { if (!stem(dir, x.id, e.getKey()).isFile()) x.lifts.remove(e.getKey()); System.err.println("Guitarrero: faixa " + e.getKey() + ": " + ex); }
        finally { e.getValue().delete(); }
        synchronized (this) {
            if (!items.contains(x)) return;
            List<String> quiet = new ArrayList<>(), dull = new ArrayList<>();
            for (String k : PARTS) {
                boolean now = b.names.contains(k);
                if (now ? b.quiet.contains(k) : x.quiet.contains(k)) quiet.add(k);
                if (now && !b.quiet.contains(k) && !good.contains(k)) dull.add(k);
            }
            x.quiet = quiet; x.dull = dull;
            if (dull.isEmpty()) x.split = new ArrayList<>(b.names);
            try { save(); } catch (IOException e) { x.split = new ArrayList<>(); System.err.println("Guitarrero: faixas de " + x.id + ": " + e); }
        }
    }
    private static void copy(File from, File to) throws IOException {
        try (FileInputStream in = new FileInputStream(from); FileOutputStream o = new FileOutputStream(to)) {
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            o.getFD().sync();
        } catch (IOException e) { to.delete(); throw e; }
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
            final Band b = blank ? null : heard(d.band(in, want, null, null, NONE, p));        // só para as batidas e os acordes não é preciso separar a banda
            Map<String, JSONObject> all = b == null ? null : b.charts;
            x.gen = Transcriber.GEN;
            if (all == null || all.isEmpty()) {             // do jeito antigo, com a banda inteira junta; o número do gerador velho faz a tela oferecer atualizar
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
            raise(x, b, d);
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
    private void drop(Item x) { file(x.chart).delete(); if (x.twin != null) drop(x.twin); if (!x.back.isEmpty()) file(x.back).delete(); for (Item y : x.others.values()) drop(y); }

    /** Notas de mais um instrumento na mesma música. As de agora continuam valendo. Chame fora do laço do jogo. */
    void addPart(Item x, String part, Decoder d, Says p) throws IOException, Transcriber.Refused {
        final JSONObject was = was(x);
        final Band b = band(d, x, java.util.Collections.singletonList(part), was, NONE, p);
        if (b == null) throw new Transcriber.Refused(noBand(none));
        JSONObject c = b.charts.get(part);
        if (c == null) { raise(x, b, d); throw new Transcriber.Refused(name(part) + ": quase não toca nesta gravação."); }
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
        raise(x, b, d);
    }
    /** Todas as notas guardadas da música: as em uso, as do outro gerador e as dos outros instrumentos. */
    private static List<Item> maps(Item x) { List<Item> l = new ArrayList<>(); l.add(x); if (x.twin != null) l.add(x.twin); for (Item y : x.others.values()) l.addAll(maps(y)); return l; }
    private static int lines(JSONObject c) { return c.optJSONArray("melody") == null ? 0 : c.optJSONArray("melody").length(); }
    /** Põe a melodia da voz, e a boca de quem canta, em todas as notas guardadas que não as têm. */
    private void tune(Item x, JSONArray melody, JSONArray mouth) throws IOException, JSONException {
        if (melody == null && mouth == null) return;
        List<String> all = new ArrayList<>();
        for (Item y : maps(x)) { all.add(y.chart); all.add(y.back); }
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
        final Band b = band(d, x, java.util.Collections.singletonList("voz"), null, NONE, p);
        if (b == null) throw new Transcriber.Refused(noBand(none));
        JSONObject c = b.charts.get("voz");
        if (c == null || lines(c) == 0) { raise(x, b, d); throw new Transcriber.Refused("Quase não há voz nesta gravação. Escolha outra para cantar."); }
        if (!p.at(1, "")) throw new Transcriber.Refused("cancelada");
        synchronized (this) {
            if (!items.contains(x)) throw new IOException("a música foi apagada");
            try { tune(x, c.getJSONArray("melody"), c.optJSONArray("mouth")); save(); } catch (JSONException e) { throw new IOException(e); }
        }
        raise(x, b, d);
    }
    private Band heard(Band b) { none = b == null ? "velho" : b.why; return none == null ? b : null; }
    private volatile String none;                           // por que a última separação não deu
    /** Por que não separou, em palavras: cada causa pede uma coisa da pessoa. */
    static String noBand(String why) {
        return why == null || why.equals("parou") ? "A separação dos instrumentos parou no meio, talvez por falta de memória. Feche outros aplicativos e tente de novo."
            : why.equals("rede") ? "Não consegui baixar o separador de instrumentos. Confira a internet e tente de novo."
            : why.equals("formato") ? "O separador de instrumentos não abriu o som desta música." : "O separador de instrumentos não roda neste aparelho.";
    }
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

    /* ---------------------------------------------- o segundo gerador, para comparar (#159) */

    /** Faz as notas do instrumento em uso com o outro gerador e passa a usá-las. As de agora, com a volta e os recordes delas, ficam guardadas ao lado. É addTwin em studio.js. Chame fora do laço do jogo. */
    void addTwin(Item x, Decoder d, Says p) throws IOException, Transcriber.Refused {
        final JSONObject was = was(x);
        final String part = x.part;
        final int maker = x.maker == MAKER ? 0 : MAKER;
        final Band b = band(d, x, java.util.Collections.singletonList(part), was, maker == MAKER ? java.util.Collections.singletonList(part) : NONE, p);
        if (b == null) throw new Transcriber.Refused(noBand(none));
        JSONObject c = b.charts.get(part);
        if (c == null) { raise(x, b, d); throw new Transcriber.Refused(name(part) + ": quase não toca nesta gravação."); }
        if (!p.at(1, "")) throw new Transcriber.Refused("cancelada");
        synchronized (this) {
            if (!items.contains(x)) throw new IOException("a música foi apagada");
            if (!x.part.equals(part) || x.twin != null) throw new Transcriber.Refused("as notas desta música mudaram.");
            String file = "";
            try {
                JSONObject now = read(x.chart), chords = was(x);
                Edit.keep(now, c);
                if (chords != null) copy(c, chords);
                if (lines(now) > 0) c.put("melody", now.getJSONArray("melody"));
                if (now.optJSONArray("mouth") != null) c.put("mouth", now.getJSONArray("mouth"));
                c.remove("length_ms");
                Item y = new Item();
                y.rev = y.top = x.next(); y.gen = Transcriber.GEN; y.maker = maker; y.notes = Edit.counts(c); y.cifra = c.optInt("cifra");
                String stem = "charts/" + x.id + (part.equals(PARTS[0]) ? "." : "." + part + ".") + y.rev;
                file = stem + ".json";
                for (int i = 1; file(file).exists(); i++) file = stem + "-" + i + ".json";
                write(file(y.chart = file), c.put("id", x.id).toString());
                x.twin = y;
                try { twin(x); } catch (IOException e) { x.twin = null; throw e; }
            } catch (IOException | JSONException e) { if (!file.isEmpty()) file(file).delete(); throw e instanceof IOException ? (IOException) e : new IOException(e); }
        }
        raise(x, b, d);
    }
    /** Troca entre os dois mapas, na hora. */
    synchronized void twin(Item x) throws IOException {
        Item y = x.twin, was = copy(x), mine = copy(x);
        if (y == null) return;
        mine.twin = null;
        put(x, y); x.twin = mine; x.top = Math.max(was.top, Math.max(was.rev, Math.max(y.top, y.rev)));
        try { save(); } catch (IOException e) { put(x, was); throw e; }
    }

    /** Guarda uma música que veio de outra pessoa (Block), já conferida, na aba Recebidas, e fecha os dois arquivos. Chame fora do laço do jogo. */
    void receive(JSONObject card, FileInputStream sound, FileInputStream chart) throws IOException {
        try (FileInputStream a = sound; FileInputStream b = chart) { take(card, a, b); }
    }
    private void take(JSONObject card, FileInputStream sound, FileInputStream chart) throws IOException {
        String src = "sala|" + card.optString("file");
        if (has(src)) return;
        final Item x = new Item();
        x.id = "meu-" + Long.toString(System.currentTimeMillis(), 36) + Long.toString((long) (Math.random() * 46656), 36);
        x.title = card.optString("title"); x.artist = card.optString("artist"); x.tab = "Recebidas"; x.src = src;
        x.length = card.optInt("ms"); x.gen = Transcriber.GEN; x.chart = "charts/" + x.id + ".json";
        try {
            JSONObject c = new JSONObject(Library.text(chart)).put("id", x.id);
            x.notes = Edit.counts(c);
            write(file(x.chart), c.toString());
            try (FileOutputStream o = new FileOutputStream(audio(x))) {
                byte[] b = new byte[65536];
                for (int n; (n = sound.read(b)) > 0; ) o.write(b, 0, n);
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
        for (Item y : maps(x)) alone(y, from);
    }
    private void alone(Item y, JSONObject from) throws IOException, JSONException {
        for (String f : new String[] {y.chart, y.back}) if (!f.isEmpty() && file(f).isFile()) write(file(f), copy(read(f), from).toString());
        y.cifra = from.optInt("cifra");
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

    /**
     * O processamento único (#165): faz numa escuta só o que faltar em todos os instrumentos da música, notas, acordes, melodia e faixas.
     * Notas trocadas ficam guardadas para voltar, com o recorde delas; as que a pessoa editou só são trocadas com mine. Acordes corrigidos, letra e batidas da pessoa ficam. Devolve se as notas de agora mudaram. Chame fora do laço do jogo.
     */
    boolean update(Item x, Decoder d, Says p, boolean mine) throws IOException, Transcriber.Refused {
        final JSONObject was = was(x);
        final Map<String, Integer> old = new LinkedHashMap<>();        // instrumento -> o número das notas dele quando a escuta começou
        final List<String> want = new ArrayList<>(), by = new ArrayList<>();        // by: cada mapa se refaz com o gerador dele
        final String part;
        final boolean empty;
        synchronized (this) {
            part = x.part; empty = x.empty();
            for (String k : MAPS) {
                Item y = k.equals(part) ? x : x.others.get(k);
                if (y == null || !(y == x && empty || (y.hand ? mine && y == x : y.gen < Transcriber.GEN))) continue;
                old.put(k, y.rev); want.add(k); if (y.maker == MAKER) by.add(k);
            }
            if (MAPS.contains(part) && !want.contains(part)) want.add(part);
        }
        want.add("voz");
        final Band b = band(d, x, want, was, by, p);
        if (b == null && !empty) throw new Transcriber.Refused(noBand(none));       // do jeito antigo sairiam as mesmas notas
        final Map<String, JSONObject> all = b == null ? new HashMap<String, JSONObject>() : b.charts;
        boolean any = false;
        for (String k : MAPS) any |= all.containsKey(k);
        if (empty && !any) {
            Transcriber.Mono m = d.decode(audio(x), v -> p.at(v * 0.6f, ""));
            try { all.put(want.get(0), Transcriber.run(m.out, m.n, LEAD, v -> p.at(0.6f + v * 0.4f, ""))); } catch (JSONException e) { throw new IOException(e); }
        }
        JSONObject first = null;
        for (String k : want) if (first == null) first = all.get(k);
        if (first == null) { raise(x, b, d); throw new Transcriber.Refused(name(part) + ": quase não toca nesta gravação."); }
        if (!p.at(1, "")) throw new Transcriber.Refused("cancelada");
        boolean changed = false;
        synchronized (this) {
            if (!items.contains(x)) throw new IOException("a música foi apagada");
            try {
                JSONObject now = was(x);
                final boolean fresh = now == null || first.has("cifra") && now.toString().equals(String.valueOf(was)) && (x.untuned() || !old.isEmpty());
                final JSONObject chords = new JSONObject((fresh ? first : now).toString());
                final JSONArray melody = first.optJSONArray("melody"), mouth = first.optJSONArray("mouth");
                final List<Item> done = new ArrayList<>();
                for (Map.Entry<String, Integer> e : old.entrySet()) {
                    String k = e.getKey();
                    Item y = k.equals(x.part) ? x : x.others.get(k);
                    if (y == null || y.rev != e.getValue() || !all.containsKey(k)) continue;       // quase não toca, ou a pessoa já trocou estas notas: ficam como estão
                    JSONObject c = new JSONObject(all.get(k).toString()).put("id", x.id);
                    c.remove("length_ms");
                    try { if (file(y.chart).isFile()) Edit.keep(read(y.chart), c); } catch (IOException | JSONException ex) { System.err.println("Guitarrero: notas de antes: " + ex); }
                    if (chords.has("chords")) copy(c, chords);
                    change(x, y, k, c, b == null ? Transcriber.WHOLE : Transcriber.GEN, false, false, false);       // as de antes ficam como estavam, com os acordes delas
                    done.add(y); changed |= y == x;
                }
                try {
                    if (fresh && chords.has("chords") && !(done.isEmpty() && empty)) for (Item y : maps(x)) if (!done.contains(y)) alone(y, chords);
                    tune(x, melody, mouth);
                    save();
                } catch (IOException e) { if (done.isEmpty()) throw e; System.err.println("Guitarrero: acordes dos outros instrumentos: " + e); }
            } catch (JSONException e) { throw new IOException(e); }
        }
        raise(x, b, d);
        return changed;
    }
    /** Notas mudadas pela pessoa (Edit). A versão guardada para voltar é a última que não era dela. */
    synchronized void notes(Item x, JSONObject chart) throws IOException { notes(x, chart, new ArrayList<String>(), false); }
    /** more: o que mais mudou (Edit.edits), acordes, letra e batidas, que valem para todos os instrumentos; same: as notas são as mesmas, e os recordes ficam. */
    synchronized void notes(Item x, JSONObject chart, List<String> more, boolean same) throws IOException {
        if (more.contains("chords")) try { chart.put("mended", Edit.mended(chart.getJSONArray("chords"), read(x.chart))); more = new ArrayList<>(more); more.add("mended"); } catch (JSONException e) { throw new IOException(e); }
        change(x, x, x.part, chart, x.gen, true, x.hand, same);
        if (!more.isEmpty()) for (Item y : maps(x)) if (y != x) try {
            JSONObject c = read(y.chart);
            for (String k : more) if (chart.has(k)) c.put(k, chart.get(k)); else c.remove(k);
            write(file(y.chart), c.toString());
        } catch (IOException | JSONException e) { System.err.println("Guitarrero: outro instrumento: " + e); }      // as notas abertas já estão salvas; o outro fica com o que tinha
    }

    // As notas novas vão para um arquivo novo, e só o catálogo, trocado de uma vez, diz qual vale: cair em qualquer ponto deixa as de antes ou as novas, inteiras
    private void change(Item of, Item x, String part, JSONObject c, int gen, boolean hand, boolean keep, boolean same) throws IOException {       // x: as notas que se trocam, de of ou de outro instrumento dela
        if (!items.contains(of)) throw new IOException("a música foi apagada");
        Item was = copy(x);
        int[] n;
        try {
            n = Edit.counts(c);
            if (c.optJSONArray("mouth") == null && file(x.chart).isFile()) c.putOpt("mouth", read(x.chart).optJSONArray("mouth"));
            if (lines(c) == 0 && x.melody > 0 && file(x.chart).isFile()) c.putOpt("melody", read(x.chart).optJSONArray("melody"));      // de antes, ou do jeito antigo, sem a banda separada
        } catch (JSONException e) { throw new IOException(e); }
        x.melody = lines(c);
        int rev = same ? x.rev : x.next();
        String stem = "charts/" + of.id + (part.equals(PARTS[0]) ? "." : "." + part + ".") + rev, name = stem + ".json";
        for (int i = 1; file(name).exists(); i++) name = stem + "-" + i + ".json";         // com o mesmo número: nunca por cima do que vale agora
        try {
            write(file(name), c.toString());
            if (!keep && !x.empty()) { x.back = x.chart; x.backGen = x.gen; x.backHand = x.hand; x.backRev = x.rev; }      // sem notas, não há o que guardar
            x.chart = name; x.gen = gen; x.hand = hand; x.notes = n; x.cifra = c.optInt("cifra"); x.rev = rev; x.top = Math.max(x.top, rev);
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
            x.chart = was.back; x.gen = was.backGen; x.hand = was.backHand; x.rev = was.backRev < 0 ? was.next() : was.backRev; x.top = Math.max(was.top, Math.max(was.rev, x.rev));       // com o número de antes voltam os recordes delas
            if (was.empty()) x.back = ""; else { x.back = was.chart; x.backGen = was.gen; x.backHand = was.hand; x.backRev = was.rev; }
            save();
        } catch (IOException | JSONException e) { put(x, was); throw e instanceof IOException ? (IOException) e : new IOException(e); }
        if (was.empty()) file(was.chart).delete();
    }
    private static Item copy(Item x) { Item y = new Item(); put(y, x); return y; }
    private static void put(Item to, Item x) {              // só o que é das notas
        to.notes = x.notes; to.chart = x.chart; to.back = x.back; to.gen = x.gen; to.backGen = x.backGen; to.hand = x.hand; to.backHand = x.backHand; to.rev = x.rev; to.top = x.top; to.backRev = x.backRev; to.cifra = x.cifra; to.maker = x.maker; to.twin = x.twin;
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
        l.add(audio(x));
        for (Item y : maps(x)) notes(y, l);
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
