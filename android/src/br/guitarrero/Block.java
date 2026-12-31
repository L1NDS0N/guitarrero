package br.guitarrero;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Bloco de músicas da sala: igual a web/js/block.js. O que chega passa por uma pasta provisória, apagada ao sair da sala e ao abrir o jogo; a música inteira e conferida fica no Estúdio. */
final class Block implements Talk.Files {
    static final int PIECE = 1 << 18;
    private static final String SEES = " A outra pessoa pode ver o endereço da sua internet.";

    interface Out { void send(JSONObject m); }
    static final class Local { Library.Song song; int off; }
    private static final class Mine { Studio.Item item; String key; }

    private final File dir;
    private final Studio studio;
    private final Library lib;
    private final Talk talk;
    private final Out net;
    JSONObject room;
    final Map<String, Local> local = new HashMap<>();
    private final Map<String, File> files = new HashMap<>();     // "a..." e "n...": o que se pode ler
    private final Map<String, String> sums = new HashMap<>();    // id do Estúdio -> soma do áudio
    private final Map<String, String> errors = new HashMap<>();
    private final Map<String, Mine> replace = new HashMap<>();
    private final Set<String> given = new HashSet<>(), wanted = new HashSet<>();
    boolean paused, agreed, take;                                // take: "Sempre receber"
    final Set<String> passed = new HashSet<>();                  // "Agora não": não insiste; o botão da sala continua oferecendo
    private String gives = "";                                   // o que a outra pessoa está recebendo daqui
    private int given100;
    volatile String notice = "";
    volatile boolean busy;
    JSONObject idea, asking;                                     // sugestão recebida; ficha à espera do sim para sair daqui
    private String told = "", part = "";
    private int percent;
    private volatile int age;                                    // muda ao sair: o que ainda estiver sendo conferido não vale mais

    Block(File cache, Studio studio, Library lib, Talk talk, Out net) {
        dir = new File(cache, "bloco"); this.studio = studio; this.lib = lib; this.talk = talk; this.net = net;
        wipe();
    }
    private void wipe() { File[] l = dir.listFiles(); if (l != null) for (File f : l) f.delete(); }

    /* ---------------------------------------------- arquivos: chamados pela página, em outra linha */

    private static boolean name(String f) { return f != null && f.matches("[an][0-9a-f]{64}"); }
    private synchronized File file(String f) { return files.get(f); }
    @Override public double size(String f) { File x = file(f); return x == null ? 0 : x.length(); }
    @Override public byte[] read(String f, int i) {              // i < 0: inteiro
        File x = file(f);
        if (x == null || i > 0 && (long) i * PIECE >= x.length()) return new byte[0];
        try (RandomAccessFile r = new RandomAccessFile(x, "r")) {
            byte[] b = new byte[(int) (i < 0 ? x.length() : Math.min(PIECE, x.length() - (long) i * PIECE))];
            r.seek(i < 0 ? 0 : (long) i * PIECE);
            r.readFully(b);
            return b;
        } catch (IOException e) { return new byte[0]; }
    }
    @Override public synchronized boolean write(String f, int i, byte[] b) {
        if (room == null || !name(f) || i < 0 || b.length > PIECE || (long) i * PIECE + b.length > Card.MAX_SIZE) return false;
        dir.mkdirs();
        try (RandomAccessFile r = new RandomAccessFile(new File(dir, f + ".parte"), "rw")) { r.seek((long) i * PIECE); r.write(b); return true; }
        catch (IOException e) { return false; }
    }
    @Override public boolean finish(String f) {
        if (!name(f)) return false;
        File p = new File(dir, f + ".parte"), to = new File(dir, f);
        try { if (!f.substring(1).equals(sum(p)) || !p.renameTo(to)) { p.delete(); return false; } } catch (IOException e) { p.delete(); return false; }
        synchronized (this) { if (room == null) { to.delete(); return false; } files.put(f, to); }
        return true;
    }
    @Override public synchronized boolean notes(String f, String json) {
        if (room == null || !name(f)) return false;
        File to = new File(dir, f + ".json");
        dir.mkdirs();
        try (FileOutputStream o = new FileOutputStream(to)) { o.write(json.getBytes("UTF-8")); } catch (IOException e) { return false; }
        files.put(f, to);
        return true;
    }
    private static String sum(File f) throws IOException {
        try (InputStream in = new FileInputStream(f)) {
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0; ) d.update(b, 0, n);
            return hex(d);
        } catch (NoSuchAlgorithmException e) { throw new IOException(e); }
    }
    private static String hex(MessageDigest d) { StringBuilder s = new StringBuilder(); for (byte b : d.digest()) s.append(Character.forDigit(b >> 4 & 15, 16)).append(Character.forDigit(b & 15, 16)); return s.toString(); }
    /** Impressão das notas, na mesma escrita de share.js. */
    static String stamp(JSONObject c) throws IOException {
        try {
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            d.update(new JSONArray().put(c.getJSONArray("beats")).put(c.getJSONArray("bars")).put(c.getJSONArray("notes")).toString().getBytes("UTF-8"));
            return hex(d);
        } catch (JSONException | NoSuchAlgorithmException e) { throw new IOException(e); }
    }

    /* ---------------------------------------------- lista */

    private List<JSONObject> list() {
        List<JSONObject> l = new ArrayList<>();
        JSONArray a = room == null ? null : room.optJSONArray("list");
        for (int i = 0; a != null && i < a.length(); i++) l.add(a.optJSONObject(i));
        return l;
    }
    List<JSONObject> cards() { return list(); }
    int pos() { return room == null ? 0 : room.optInt("pos"); }
    boolean host() { return room != null && room.optInt("you") == 0; }
    boolean many() { List<JSONObject> l = list(); return l.size() > 1 || !l.isEmpty() && Card.own(l.get(0)); }
    boolean free() { return room != null && "sala".equals(room.optString("phase")); }
    private static String[] keys(JSONObject c) { return new String[] {"n" + c.optString("chart"), "a" + c.optString("file")}; }
    String title(JSONObject c) {
        if (Card.own(c)) return c.optString("title");
        for (Library.Song s : lib.songs) if (s.root == null && s.id.equals(c.optString("id"))) return s.title;
        return "Música nova: atualize o jogo";
    }
    List<JSONObject> missing() { List<JSONObject> l = new ArrayList<>(); for (JSONObject c : list()) if (Card.own(c) && !local.containsKey(c.optString("id"))) l.add(c); return l; }
    /** O que falta e ainda não teve o sim. */
    List<JSONObject> open() {
        List<JSONObject> l = new ArrayList<>();
        for (JSONObject c : missing()) if (!wanted.contains(c.optString("id")) || error(c) != null) l.add(c);
        return l;
    }
    boolean moving() { for (JSONObject c : missing()) if (wanted.contains(c.optString("id"))) return true; return false; }
    private String error(JSONObject c) { for (String k : keys(c)) if (errors.containsKey(k)) return errors.get(k); return null; }
    private JSONObject other() { JSONArray p = room.optJSONArray("players"); return p.length() < 2 ? null : p.optJSONObject(1 - room.optInt("you")); }
    private static int have(JSONObject p, String id) { JSONArray a = p == null ? null : p.optJSONArray("have"); int n = 0; for (int i = 0; a != null && i < a.length(); i++) if (id == null || a.optString(i).equals(id)) n++; return n; }
    static String mb(long n) { return String.format(java.util.Locale.GERMANY, "%.1f MB", n / 1e6); }
    String sees() { return talk.relay || talk.lan ? "" : SEES; }

    void put(JSONObject card) {
        if (room == null) return;
        if (!host()) { offer(new JSONArray().put(card)); net.send(Online.msg("suggest", "song", card)); notice = "Sugestão enviada."; return; }
        JSONArray l = new JSONArray();
        for (JSONObject c : list()) { if (c.optString("id").equals(card.optString("id"))) { notice = "Esta música já está no bloco."; return; } l.put(c); }
        if (l.length() >= Card.LIST) { notice = "O bloco leva até " + Card.LIST + " músicas."; return; }
        set(l.put(card));
    }
    void set(JSONArray l) { notice = ""; offer(l); net.send(Online.msg("list", "list", l)); }      // primeiro a ligação direta sabe: quem recebe pode pedir antes de a lista voltar para cá
    void move(int i, int by) {
        List<JSONObject> l = list();
        if (i + by < 0 || i + by >= l.size()) return;
        l.add(i + by, l.remove(i));
        set(new JSONArray(l));
    }
    void remove(int i) { List<JSONObject> l = list(); if (l.size() > 1) { l.remove(i); set(new JSONArray(l)); } }

    private static final class Own { JSONObject card; Library.Song song; File audio, chart; }
    /** Ficha de uma música do Estúdio daqui. Lê o arquivo inteiro na primeira vez: fora da linha do desenho. */
    private Own own(Studio.Item s) throws IOException {
        Own o = new Own();
        o.audio = studio.audio(s); o.chart = studio.chart(s);
        if (o.audio.length() > Card.MAX_SIZE) throw new IOException("O arquivo passa de 40 MB, o limite para tocar junto.");
        String sum;
        synchronized (sums) { sum = sums.get(s.id); }
        if (sum == null) { sum = sum(o.audio); synchronized (sums) { sums.put(s.id, sum); } }
        try {
            JSONObject all = new JSONObject(Library.text(new FileInputStream(o.chart)));
            String chart = stamp(all);
            o.card = new JSONObject().put("id", Card.id(sum, chart)).put("title", s.title).put("artist", s.artist).put("ms", s.length).put("size", o.audio.length())
                .put("notes", new JSONArray(java.util.Arrays.toString(s.notes))).put("file", sum).put("chart", chart);
            JSONArray tune = all.optJSONArray("melody");
            if (tune != null && tune.length() > 0) o.card.put("voz", tune.length());
        } catch (JSONException e) { throw new IOException("As notas desta música estão com defeito."); }
        o.song = song(o.card, o.audio, o.chart, 0);
        return o;
    }
    private static Library.Song song(JSONObject c, File audio, File chart, int off) {
        Library.Song s = new Library.Song();
        if (c.has("voz")) try { JSONArray l = new JSONObject(Library.text(new FileInputStream(chart))).optJSONArray("melody"); s.melody = l == null ? 0 : l.length(); } catch (IOException | JSONException e) { s.melody = 0; }      // quem mandou pode ser de antes de haver melodia no envio
        s.id = c.optString("id"); s.title = c.optString("title"); s.artist = c.optString("artist"); s.category = "";
        s.root = chart.getParentFile(); s.chart = chart.getName(); s.audio = audio.getName(); s.sound = audio;
        s.length = c.optInt("ms") + off; s.lead = s.silence = Studio.LEAD;
        s.notes = new int[4];
        for (int i = 0; i < 4; i++) s.notes[i] = c.optJSONArray("notes").optInt(i);
        return s;
    }
    /** Para quem só assiste: a mesma música, com as mesmas notas, guardada aqui entre all; null: não tem. Lê arquivos: fora da linha do desenho. */
    Library.Song find(JSONObject c, List<Studio.Item> all) throws IOException {
        for (Studio.Item s : all) if (!s.empty() && (s.length == c.optInt("ms") || s.title.equals(c.optString("title")))) { Own o = own(s); if (o.card.optString("id").equals(c.optString("id"))) return o.song; }
        return null;
    }
    private void keep(JSONObject c, Library.Song s, int off) { Local l = new Local(); l.song = s; l.off = off; local.put(c.optString("id"), l); }

    private interface Job { Runnable run() throws IOException; }
    /** Trabalho de disco em outra linha; o que ele devolve roda na do jogo, se a sala ainda for a mesma. */
    private final java.util.Queue<Runnable> done = new java.util.concurrent.ConcurrentLinkedQueue<>();
    private void work(Job j) {
        final int me = age;
        busy = true;
        Thread t = new Thread(() -> {
            Runnable r;
            try { r = j.run(); } catch (IOException e) { r = () -> notice = e.getMessage(); }
            final Runnable go = r;
            done.add(() -> { busy = false; if (me == age) go.run(); });
        }, "bloco");
        t.setDaemon(true);
        t.start();
    }
    void poll() { for (Runnable r; (r = done.poll()) != null; ) r.run(); }

    /** Pôr uma do Estúdio: confere, pede o sim uma vez por sala e só então oferece. */
    void put(Studio.Item s) {
        if (busy) return;
        only = false;
        notice = "Conferindo a música...";
        work(() -> { Own o = own(s); return () -> { notice = ""; from.put(o.card.optString("id"), s.id); asking = o.card; ready = o; if (agreed) agree(true); }; });
    }
    private Own ready;
    private boolean only;                                        // veio do seletor da sala: troca a música, em vez de somar ao bloco
    final Map<String, String> from = new HashMap<>();            // ficha -> música do Estúdio, para o seletor saber onde está
    void choose(Studio.Item s) { if (busy) return; put(s); only = true; }
    void agree(boolean yes) {
        Own o = ready;
        asking = null; ready = null;
        if (!yes || o == null) return;
        agreed = true;
        keep(o.card, o.song, 0);
        String[] k = keys(o.card);
        synchronized (this) { files.put(k[0], o.chart); files.put(k[1], o.audio); }
        given.add(o.card.optString("id"));
        talk.share(true);
        if (only && host()) set(new JSONArray().put(o.card)); else put(o.card);
    }
    private void offer(JSONArray more) {
        JSONArray l = new JSONArray();
        List<JSONObject> all = list();
        for (int i = 0; more != null && i < more.length(); i++) all.add(more.optJSONObject(i));
        for (JSONObject c : all) if (Card.own(c) && given.contains(c.optString("id"))) for (String k : keys(c)) l.put(k);
        talk.run("offer", "files", l);
    }

    /* ---------------------------------------------- receber */

    /** Sim de quem recebe: vale para as músicas que estão na lista agora. */
    void receive() {
        for (JSONObject c : missing()) { wanted.add(c.optString("id")); for (String k : keys(c)) errors.remove(k); }
        pause(false);
        talk.share(true);
        queue();
    }
    void pause(boolean on) { paused = on; talk.run("pause", "on", on); }
    private void queue() {
        JSONArray q = new JSONArray(), cards = new JSONArray();
        List<JSONObject> l = list();
        try {
            for (int i = 0; i < l.size(); i++) {
                JSONObject c = l.get((pos() + i) % l.size());
                if (!Card.own(c)) continue;
                cards.put(c);
                if (!wanted.contains(c.optString("id")) || local.containsKey(c.optString("id"))) continue;
                String[] k = keys(c);
                if (file(k[0]) == null) q.put(new JSONObject().put("f", k[0]).put("size", 0));
                if (file(k[1]) == null && !replace.containsKey(c.optString("id"))) q.put(new JSONObject().put("f", k[1]).put("size", c.optLong("size")));
            }
        } catch (JSONException e) { throw new IllegalStateException(e); }
        talk.run("want", "files", q, "cards", cards);
    }
    /** Tenho a minha gravação: vêm só as notas, que a página encaixa nela. */
    void mine(JSONObject c, Studio.Item s) {
        Mine m = new Mine();
        m.item = s; m.key = "n" + sha(s.id + c.optString("id"));
        replace.put(c.optString("id"), m);
        wanted.add(c.optString("id")); errors.remove(keys(c)[0]);
        synchronized (this) { files.put(m.key, studio.chart(s)); }
        talk.share(true);
        queue(); fit();
    }
    private static String sha(String s) { try { MessageDigest d = MessageDigest.getInstance("SHA-256"); d.update(s.getBytes("UTF-8")); return hex(d); } catch (IOException | NoSuchAlgorithmException e) { throw new IllegalStateException(e); } }
    private void fit() {
        for (JSONObject c : missing()) {
            Mine m = replace.get(c.optString("id"));
            if (m != null && file(keys(c)[0]) != null) talk.run("fit", "f", keys(c)[0], "mine", m.key, "ms", m.item.length);
        }
    }

    /** Notícia do envio, vinda da página. */
    void heard(JSONObject m) {
        String f = m.optString("f"), e = m.optString("e");
        if (room == null) return;
        if (e.equals("part")) { part = f; percent = (int) (m.optLong("done") * 100 / Math.max(1, m.optLong("size"))); }
        else if (e.equals("give")) { if (f.startsWith("a")) { gives = f; given100 = m.optInt("part"); } }
        else if (e.equals("bad")) errors.put(f, m.optString("text"));
        else if (e.equals("fit")) for (JSONObject c : missing()) {
            Mine s = replace.get(c.optString("id"));
            if (s == null || !keys(c)[0].equals(f)) continue;
            replace.remove(c.optString("id"));
            if (m.isNull("off")) { notice = "Sua gravação de " + c.optString("title") + " é diferente demais desta. Dá para receber a música."; wanted.remove(c.optString("id")); queue(); }
            else keep(c, song(c, studio.audio(s.item), file(s.key), m.optInt("off")), m.optInt("off"));
        }
        else if (e.equals("got")) {
            for (JSONObject c : missing()) { String[] k = keys(c); if (!replace.containsKey(c.optString("id")) && file(k[0]) != null && file(k[1]) != null) { keep(c, song(c, file(k[1]), file(k[0]), 0), 0); guard(c, file(k[1]), file(k[0])); } }
            fit();
        }
        if (e.equals("got") || e.equals("fit")) tell();
    }
    private final Set<String> had = new HashSet<>();             // arquivos que já estão no Estúdio daqui
    Runnable saved = () -> { };
    private void guard(JSONObject c, File sound, File chart) {
        if (!had.add(c.optString("file"))) return;
        final FileInputStream heard, written;                    // abertos já: quem sai da partida apaga os provisórios, e mesmo assim a música se guarda
        try { heard = new FileInputStream(sound); } catch (IOException e) { had.remove(c.optString("file")); return; }
        try { written = new FileInputStream(chart); } catch (IOException e) { try { heard.close(); } catch (IOException x) { } had.remove(c.optString("file")); return; }
        work(() -> {
            try { studio.receive(c, heard, written); saved.run(); return () -> { }; }
            catch (IOException e) { return () -> { had.remove(c.optString("file")); notice = c.optString("title") + " dá para tocar agora, mas não coube para ficar guardada."; }; }
        });
    }
    private void tell() {
        JSONArray ids = new JSONArray();
        for (JSONObject c : list()) if (local.containsKey(c.optString("id"))) ids.put(c.optString("id"));
        net.send(Online.msg("have", "ids", ids));
    }

    /* ---------------------------------------------- sala */

    void update(JSONObject r) {
        int was = room == null ? 0 : room.optJSONArray("players").length(), now = r.optJSONArray("players").length();
        if (was > now) { wanted.clear(); passed.clear(); gives = ""; }                          // de gente nova, só recebe com outro sim; o de enviar vale para a sala
        synchronized (this) { room = r; }
        if (was != now && now > 1) talk.share(!given.isEmpty() || !wanted.isEmpty());
        if (r.optJSONArray("list") == null) return;              // servidor antigo
        talk.run("slow", "on", !free());
        String s = r.optJSONArray("list") + "/" + now + "/" + have(r.optJSONArray("players").optJSONObject(r.optInt("you")), null) + "/" + pos();
        if (s.equals(told)) return;
        told = s;
        offer(null);
        for (JSONObject c : missing()) for (Studio.Item i : studio.list()) if (!looked.contains(c.optString("id") + i.id) && (i.length == c.optInt("ms") || i.title.equals(c.optString("title")))) {
            looked.add(c.optString("id") + i.id);                // já tenho o mesmo arquivo?
            work(() -> { Own o = own(i); return () -> {
                if (!o.card.optString("file").equals(c.optString("file"))) return;
                had.add(c.optString("file"));
                synchronized (this) { files.put(keys(c)[1], o.audio); }
                if (o.card.optString("chart").equals(c.optString("chart"))) keep(c, o.song, 0);
                queue(); tell();
            }; });
        }
        queue();
        int mine = 0;
        for (JSONObject c : list()) if (local.containsKey(c.optString("id"))) mine++;
        if (mine != have(r.optJSONArray("players").optJSONObject(r.optInt("you")), null)) tell();
    }
    /** Escolheu "Sempre receber": o que falta vem sem perguntar. De quem veio da lista pública, pergunta sempre. */
    void always() {
        if (!take || room.optBoolean("met")) return;
        for (JSONObject c : missing()) if (!wanted.contains(c.optString("id"))) { receive(); return; }
    }
    /** O que ainda merece a pergunta no meio da tela. */
    List<JSONObject> asks() { List<JSONObject> l = open(); for (int i = l.size() - 1; i >= 0; i--) if (passed.contains(l.get(i).optString("id"))) l.remove(i); return l; }
    /** Quanto já andou a música que está vindo ou indo, em %; -1: nada andando. */
    int going() {
        for (JSONObject c : list()) if (Card.own(c)) {
            String id = c.optString("id");
            if (!local.containsKey(id)) { if (wanted.contains(id) && java.util.Arrays.asList(keys(c)).contains(part)) return percent; }
            else if (gives.equals(keys(c)[1]) && other() != null && have(other(), id) == 0) return given100;
        }
        return -1;
    }
    String from() { JSONObject o = other(); return o == null ? "" : o.optString("name"); }
    /** Apaga os arquivos já, de qualquer linha: o desenho pode ter parado. */
    synchronized void purge() { age++; files.clear(); wipe(); }
    private final Set<String> looked = new HashSet<>();
    /** Saí da sala: some o que é da sala. O que chegou inteiro já está no Estúdio. */
    synchronized void clear() {
        age++;
        room = idea = asking = null; ready = null;
        paused = agreed = busy = false;
        told = part = gives = notice = "";
        passed.clear();
        local.clear(); files.clear(); errors.clear(); replace.clear(); given.clear(); wanted.clear(); looked.clear(); had.clear(); from.clear(); done.clear();
        wipe();
    }

    String status(JSONObject c) {
        String id = c.optString("id");
        if (!Card.own(c)) return "do jogo";
        if (error(c) != null) return error(c);
        JSONObject o = other();
        if (local.containsKey(id)) return o == null || have(o, id) > 0 ? "pronta" : gives.equals(keys(c)[1]) ? o.optString("name") + " está recebendo, " + given100 + "%" : "esperando " + o.optString("name") + " receber";
        if (!wanted.contains(id)) return "falta para você, " + mb(c.optLong("size"));
        return paused ? "parada" : java.util.Arrays.asList(keys(c)).contains(part) ? "recebendo, " + percent + "%" : "na fila";
    }
    /** Linha curta para a tela da sala. */
    String line() {
        List<JSONObject> l = list();
        if (!many() || pos() >= l.size()) return "";
        StringBuilder s = new StringBuilder(pos() + 1 + " de " + l.size() + ": " + title(l.get(pos())) + " (" + status(l.get(pos())) + ")");
        JSONArray p = room.optJSONArray("players");
        long all = 0;
        for (int i = 0; i < p.length(); i++) all += p.optJSONObject(i).optLong("total");
        if (all > 0) for (int i = 0; i < p.length(); i++) s.append(i == 0 ? ". No bloco: " : ", ").append(p.optJSONObject(i).optString("name")).append(String.format(java.util.Locale.GERMANY, " %,d", p.optJSONObject(i).optLong("total")));
        return s.toString();
    }
}
