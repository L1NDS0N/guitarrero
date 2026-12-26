package br.guitarrero;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Queue;
import java.util.Set;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Memes de áudio do MyInstants na sala. Vai e vem só o nome do arquivo e o título; cada aparelho busca o som direto do site.
 * file, title e clean são iguais em web/js/memes.js e server/memes.js (casos em tests/memes). Tudo aqui anda na linha do desenho;
 * a rede fica em linhas próprias e responde pela fila todo.
 */
final class Memes {
    static String site = "https://www.myinstants.com";      // os testes trocam por um site de mentira
    static final int GAP = 5000, ITEMS = 40, FAV = 60, LAST = 20, QUICK = 4, TITLE = 60, QUERY = 40;
    private static final int LONG = 10000, NEAR = 4000, SLOW = 8000, PAGE = 600000, SOUND = 1 << 20, KEPT = 12;

    /* ---------------------------------------------- regras */

    private static final Pattern FILE = Pattern.compile("[A-Za-z0-9_-][A-Za-z0-9._-]*\\.mp3");
    /** Nome de arquivo do site: sem barra, sem .., só .mp3. */
    static boolean file(String s) { return s != null && s.length() <= 120 && FILE.matcher(s).matches() && !s.contains(".."); }

    private static final int[][] SPACE = {{9, 13}, {32, 32}, {0xa0, 0xa0}, {0x1680, 0x1680}, {0x2000, 0x200a}, {0x2028, 0x2029}, {0x202f, 0x202f}, {0x205f, 0x205f}, {0x3000, 0x3000}},
        HIDDEN = {{0, 31}, {0x7f, 0x9f}, {0xad, 0xad}, {0x61c, 0x61c}, {0x180e, 0x180e}, {0x200b, 0x200f}, {0x202a, 0x202e}, {0x2060, 0x206f}, {0xd800, 0xdfff}, {0xfeff, 0xfeff}, {0xfff9, 0xfffb}, {0xe0000, 0xe0fff}},
        MARK = {{0x300, 0x36f}, {0x483, 0x489}, {0x1ab0, 0x1aff}, {0x1dc0, 0x1dff}, {0x20d0, 0x20ff}, {0xfe20, 0xfe2f}};
    private static boolean within(int c, int[][] l) { for (int[] r : l) if (c >= r[0] && c <= r[1]) return true; return false; }
    /** Título escrito por qualquer um: uma linha, sem controles nem inversão de texto, sem pilha de acentos, até max letras. */
    static String title(String s, int max) {
        StringBuilder o = new StringBuilder();
        int n = 0, marks = 0, gap = 0;
        s = Normalizer.normalize(s.length() > 400 ? s.substring(0, 400) : s, Normalizer.Form.NFC);
        for (int i = 0, c; i < s.length(); i += Character.charCount(c)) {
            c = s.codePointAt(i);
            if (within(c, SPACE)) { gap = n > 0 ? 1 : 0; continue; }
            if (within(c, HIDDEN)) continue;
            marks = within(c, MARK) ? marks + 1 : 0;
            if (marks > 2) continue;
            if (n + gap >= max) break;
            if (gap > 0) o.append(' ');
            o.appendCodePoint(c);
            n += 1 + gap; gap = 0;
        }
        return o.toString();
    }
    /** Cópia limpa da mensagem, ou null. */
    static JSONObject clean(JSONObject m) {
        if (m == null || !(m.opt("f") instanceof String) || !(m.opt("n") instanceof String)) return null;
        String[] x = item(m.optString("f"), m.optString("n"));
        return x == null ? null : Online.msg("meme", "f", x[0], "n", x[1]);
    }
    /** {arquivo, título}, ou null. */
    static String[] item(String f, String n) {
        if (!file(f)) return null;
        String t = title(n, TITLE);
        return new String[] {f, t.isEmpty() ? title(f.substring(0, f.length() - 4), TITLE) : t};
    }

    private static final Pattern CODE = Pattern.compile("&(?:#x([0-9a-f]{1,6})|#(\\d{1,7})|(amp|lt|gt|quot|apos|nbsp));", Pattern.CASE_INSENSITIVE),
        PLAY = Pattern.compile("onclick=\"play\\('/media/sounds/([^'\"]{1,200})'"), LINK = Pattern.compile("class=\"instant-link[^\">]{0,100}\"[^>]{0,200}>([^<]{0,400})<");
    private static String plain(String s) {
        Matcher m = CODE.matcher(s);
        StringBuilder o = new StringBuilder();
        int at = 0;
        for (; m.find(); at = m.end()) {
            o.append(s, at, m.start());
            if (m.group(3) != null) { String w = m.group(3).toLowerCase(java.util.Locale.ROOT); o.append(w.equals("amp") ? '&' : w.equals("lt") ? '<' : w.equals("gt") ? '>' : w.equals("quot") ? '"' : w.equals("apos") ? '\'' : ' '); continue; }
            int c = m.group(1) != null ? Integer.parseInt(m.group(1), 16) : Integer.parseInt(m.group(2));
            if (c <= 0x10ffff) o.appendCodePoint(c);
        }
        return o.append(s, at, s.length()).toString();
    }
    /** O que há na página do site; null: não é a página que se espera. */
    static List<String[]> parse(String html) {
        if (!html.contains("id=\"instants_container\"")) return null;
        List<String[]> l = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        String mark = "<div class=\"instant\">";
        for (int i = html.indexOf(mark), next; i >= 0 && l.size() < ITEMS; i = next) {
            next = html.indexOf(mark, i + mark.length());
            String s = html.substring(i + mark.length(), Math.min(i + mark.length() + 3000, next < 0 ? html.length() : next));
            Matcher f = PLAY.matcher(s), n = LINK.matcher(s);
            String[] x = f.find() && n.find() ? item(f.group(1), plain(n.group(1))) : null;
            if (x != null && seen.add(x[0])) l.add(x);
        }
        return l;
    }

    /* ---------------------------------------------- rede: só o MyInstants, sem seguir desvio */

    private static byte[] get(String url, boolean page, int max, boolean cut) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        if (h instanceof javax.net.ssl.HttpsURLConnection) ((javax.net.ssl.HttpsURLConnection) h).setSSLSocketFactory(Net.ssl());
        long end = System.nanoTime() + SLOW * 1000000L;
        try {
            h.setInstanceFollowRedirects(false);
            h.setConnectTimeout(SLOW); h.setReadTimeout(SLOW);
            h.setRequestProperty("User-Agent", "rhythm-game/1.0");      // o padrão diria o modelo do aparelho
            int code = h.getResponseCode();
            if (code != 200 && !(page && code == 404)) throw new IOException("HTTP " + code);      // busca sem resultado responde 404 com a página normal
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            try (InputStream in = code == 200 ? h.getInputStream() : h.getErrorStream()) {
                byte[] b = new byte[8192];
                for (int n; in != null && (n = in.read(b)) > 0; ) {
                    if (o.size() + n > max) { if (cut) break; throw new IOException("página grande demais"); }
                    if (System.nanoTime() > end) throw new IOException("demorou demais");
                    o.write(b, 0, n);
                }
            }
            return o.toByteArray();
        } finally { h.disconnect(); }
    }

    /* ---------------------------------------------- estado */

    private final Game g;
    private final Sound snd;
    private final File dir;
    final Queue<Runnable> todo = new ConcurrentLinkedQueue<>();         // o que chega de outra linha: rede, teclado do aparelho, toques
    boolean send; Boolean get; int vol;                     // get: null, a pessoa ainda não respondeu se quer receber
    List<String[]> fav, last, hot = new ArrayList<>(), found = new ArrayList<>(), quick = new ArrayList<>();
    String note = "", query = "";
    String told; String[] about; boolean ask;               // aviso: texto, o meme dele, e se é a pergunta
    String[] now; String how = "";                          // o que toca: "me", só para mim; "sent", mandei; "they", chegou
    int pick;
    private String[] wait;                                  // chegou antes da resposta
    private long t, toldAt, pickAt, sent = -GAP * 2, heard = -GAP * 2, since;
    private boolean on, busy, in;
    private final AtomicInteger job = new AtomicInteger();  // o som de agora; mudar o número cancela o que estava vindo
    private boolean searching;
    private final Map<String, Object[]> pages = new LinkedHashMap<>();

    Memes(Game g, Sound snd, File cache) {
        this.g = g; this.snd = snd; dir = new File(cache, "memes");
        JSONObject o;
        try { o = new JSONObject(g.host.load("memes", "{}")); } catch (JSONException e) { o = new JSONObject(); }
        send = o.opt("send") != Boolean.FALSE;
        get = o.opt("get") instanceof Boolean ? (Boolean) o.opt("get") : null;
        vol = Math.max(0, Math.min(100, o.optInt("vol", 60)));
        fav = list(o.optJSONArray("fav"), FAV); last = list(o.optJSONArray("last"), LAST);
    }
    private static List<String[]> list(JSONArray a, int max) {
        List<String[]> l = new ArrayList<>();
        for (int i = 0; a != null && i < a.length() && l.size() < max; i++) { JSONObject x = clean(a.optJSONObject(i)); if (x != null) l.add(new String[] {x.optString("f"), x.optString("n")}); }
        return l;
    }
    private static JSONArray json(List<String[]> l) {
        JSONArray a = new JSONArray();
        for (String[] x : l) { JSONObject o = Online.msg("", "f", x[0], "n", x[1]); o.remove("t"); a.put(o); }
        return a;
    }
    void store() {
        JSONObject o = Online.msg("", "send", send, "vol", vol, "fav", json(fav), "last", json(last));
        o.remove("t");
        try { if (get != null) o.put("get", (boolean) get); } catch (JSONException e) { throw new IllegalStateException(e); }
        g.host.save("memes", o.toString());
    }
    static int find(List<String[]> l, String[] x) { for (int i = 0; i < l.size(); i++) if (l.get(i)[0].equals(x[0])) return i; return -1; }
    void star(String[] x) {
        int i = find(fav, x);
        if (i >= 0) fav.remove(i);
        else if (fav.size() >= FAV) { note = "Já são " + FAV + " favoritos. Tire a estrela de um."; return; }
        else fav.add(0, x);
        store();
    }
    private void recent(String[] x) {
        int i = find(last, x);
        if (i >= 0) last.remove(i);
        last.add(0, x);
        if (last.size() > LAST) last.remove(LAST);
        store();
    }

    /* ---------------------------------------------- busca */

    /** q vazio: os que estão em alta. */
    void search(String q) {
        if (searching) return;
        final String k = title(q, QUERY);
        Object[] p = pages.get(k.toLowerCase(java.util.Locale.ROOT));
        if (p != null && t - (long) p[0] < 600000) { @SuppressWarnings("unchecked") List<String[]> l = (List<String[]>) p[1]; found(k, l); return; }
        searching = true;
        note = "Buscando...";
        Thread w = new Thread(() -> {
            List<String[]> l = null;
            try { l = parse(new String(get(site + (k.isEmpty() ? "/pt/index/br/" : "/en/search/?name=" + URLEncoder.encode(k.toLowerCase(java.util.Locale.ROOT), "UTF-8").replace("+", "%20")), true, PAGE, false), "UTF-8")); }
            catch (IOException e) { System.err.println("Guitarrero: memes: " + e); }
            final List<String[]> r = l;
            todo.add(() -> {
                searching = false;
                if (r != null) { pages.put(k.toLowerCase(java.util.Locale.ROOT), new Object[] {t, r}); if (pages.size() > 20) pages.remove(pages.keySet().iterator().next()); }
                found(k, r);
            });
        }, "memes-busca");
        w.setDaemon(true);
        w.start();
    }
    private void found(String k, List<String[]> l) {
        if (l != null) { if (k.isEmpty()) hot = l; else { found = l; query = k; } }
        note = l == null || l.isEmpty() && k.isEmpty() ? "O MyInstants não respondeu. Favoritos e Recentes continuam aqui." : l.isEmpty() ? "Nada com \"" + k + "\"." : "";
    }

    /* ---------------------------------------------- som: um por vez */

    void play(final String[] x, String how) {
        stop();
        final int me = job.get();
        now = x; this.how = how; on = false; since = t;
        final float v = vol / 100f;
        Thread w = new Thread(() -> {
            String bad = "O MyInstants não respondeu.";
            try {
                File f = new File(dir, x[0]);
                if (!f.isFile()) fetch(x[0], f);
                f.setLastModified(System.currentTimeMillis());
                bad = "Este som não abriu.";
                snd.meme(f, v, () -> job.get() == me);
                todo.add(() -> { if (job.get() == me) { on = true; since = t; } });
            } catch (IOException e) {
                System.err.println("Guitarrero: meme: " + e);
                final String why = bad;
                todo.add(() -> { if (job.get() == me) fail(why); });
            }
        }, "meme");
        w.setDaemon(true);
        w.start();
    }
    private void fetch(String name, File f) throws IOException {
        byte[] b = get(site + "/media/sounds/" + name, false, SOUND, true);         // só os primeiros segundos interessam
        dir.mkdirs();
        File[] old = dir.listFiles();
        if (old != null && old.length >= KEPT) { java.util.Arrays.sort(old, (p, q) -> Long.compare(p.lastModified(), q.lastModified())); for (int i = 0; i <= old.length - KEPT; i++) old[i].delete(); }
        File part = File.createTempFile("meme", ".part", dir);
        try (FileOutputStream o = new FileOutputStream(part)) { o.write(b); }
        if (!part.renameTo(f)) throw new IOException("não guardou " + f);
    }
    private void fail(String why) { String[] x = now; boolean mine = how.equals("me"); stop(); note = why; if (!mine) tell(why + " " + x[1], x, false); }
    void stop() { hush(); now = null; how = ""; on = false; }
    /** Cala já, de qualquer linha: ao sair do aplicativo. */
    void quit() { hush(); todo.add(this::stop); }
    private void hush() { job.incrementAndGet(); snd.memeStop(); }

    /* ---------------------------------------------- mandar e receber */

    private boolean pair() {
        JSONArray p = g.room() == null ? null : g.room().optJSONArray("players");
        return p != null && p.length() > 1 && p.optJSONObject(1 - g.room().optInt("you")).optBoolean("online");
    }
    private String who() { JSONObject r = g.room(); return r == null || r.optJSONArray("players").length() < 2 ? "A outra pessoa" : Names.shown(r.optJSONArray("players"), 1 - r.optInt("you")); }
    private boolean able() { return g.room() != null && g.room().optBoolean("memes"); }
    boolean shown() { return send && pair() && able(); }
    /** Por que não dá para mandar agora; vazio: dá. */
    String blocked() {
        int left = (int) Math.ceil((sent + GAP + 200 - t) / 1000.0);
        return !send ? "Mandar memes está desligado, em Ajustes." : g.room() == null ? "Só dá para mandar numa sala." : !pair() ? "Espere a outra pessoa entrar na sala." : !able() ? "Esta sala é de uma versão que não passa memes."
            : left > 0 ? "Um meme a cada 5 segundos. Falta" + (left > 1 ? "m " : " ") + left + "." : "";
    }
    void post(String[] x) {
        String why = blocked();
        if (!why.isEmpty()) { note = why; if (busy) tell(why, null, false); return; }
        sent = t;
        g.net.send(Online.msg("meme", "f", x[0], "n", x[1]));
        recent(x);
        play(x, "sent");
        note = "Mandado: " + x[1];
        if (busy) tell("Você: " + x[1], x, false);
    }
    /** Meme da outra pessoa. Sem o sim de quem recebe, nada é pedido ao site. */
    void got(JSONObject m) {
        JSONObject c = clean(m);
        if (c == null || get == Boolean.FALSE || t - heard < NEAR) return;
        heard = t;
        String[] x = {c.optString("f"), c.optString("n")};
        if (g.talk.mute) { recent(x); tell(who() + ", em silêncio: " + x[1], x, false); return; }
        if (get == null) { wait = x; if (busy) tell(who() + ": " + x[1], null, false); else question(); return; }
        take(x);
    }
    private void take(String[] x) { recent(x); play(x, "they"); tell(who() + ": " + x[1], x, false); }
    private void question() { tell(who() + " mandou um meme de áudio: " + wait[1] + ". Quer receber memes? O som vem do site MyInstants, que vê o endereço da sua internet.", null, true); }
    void answer(boolean yes) {
        String[] x = wait;
        wait = null; get = yes;
        store();
        if (yes && x != null && !g.talk.mute) take(x); else tell("Para mudar depois: Opções, Memes.", null, false);
    }
    /** Ligar e desligar em Ajustes também responde à pergunta. */
    void flip() { get = get == null || !get; wait = null; if (!get && how.equals("they")) stop(); tell(null, null, false); store(); }
    private void tell(String s, String[] x, boolean ask) { told = s; about = x; this.ask = ask; toldAt = t; }

    /* ---------------------------------------------- partida */

    /** Quatro à mão, dos favoritos, dos recentes e dos em alta já vistos. n: 0 abre, ou manda o escolhido; de 1 a 4, manda aquele. */
    void press(int n) {
        if (!g.playing() || !shown()) return;
        if (!quick.isEmpty()) { int i = n == 0 ? pick : n - 1; String[] x = i < quick.size() ? quick.get(i) : null; if (x != null) { shut(); post(x); } return; }
        if (n > 0) return;
        List<String[]> all = new ArrayList<>(fav);
        all.addAll(last); all.addAll(hot);
        for (String[] x : all) if (quick.size() < QUICK && find(quick, x) < 0) quick.add(x);
        pick = 0; pickAt = t;
        if (quick.isEmpty()) tell("Favorite memes na sala para mandar daqui.", null, false);
    }
    void shut() { quick = new ArrayList<>(); }
    void side(int d) { if (!quick.isEmpty()) { pick = (pick + d + quick.size()) % quick.size(); pickAt = t; } }

    /** Um quadro. */
    void tick(long t, boolean busy) {
        this.t = t;
        for (Runnable r; (r = todo.poll()) != null; ) r.run();
        if (now != null && (on ? t - since > LONG || !snd.memeOn() : t - since > SLOW * 2)) { if (on) stop(); else fail("O MyInstants demorou demais."); }
        if (g.talk.mute && how.equals("they")) stop();
        if (busy && ask) tell(null, null, false);
        if (!busy && this.busy && wait != null && get == null) { this.busy = false; question(); }
        this.busy = busy;
        if (!g.playing() || !quick.isEmpty() && t - pickAt > 6000 || !shown()) shut();
        if (told != null && !ask && (about == null || now == null || find(java.util.Collections.singletonList(now), about) < 0) && t - toldAt > 5000) tell(null, null, false);
        boolean room = g.room() != null, two = room && g.room().optJSONArray("players").length() > 1;
        if (!two) { wait = null; if (ask) tell(null, null, false); }
        if (in && !room) { stop(); tell(null, null, false); }
        in = room;
    }
}
