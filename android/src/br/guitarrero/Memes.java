package br.guitarrero;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Memes do MyInstants, sem tela nem som: o que passa entre os aparelhos e a vez de tocar (web/js/memes.js) e a leitura da página de busca
 * (server/memes.js), que aqui sai direto do aparelho. Vai só título e nome do arquivo. Conferido por tests/memes_test.mjs.
 */
final class Memes {
    static final String SITE = "https://www.myinstants.com";
    static String base = SITE;                              // os testes trocam o site da busca por um de mentira
    static final int EVERY = 5000, MOST = 8000, SLOW = 10000, WAITING = 3, KEPT = 30;       // ms entre um e outro da mesma pessoa; de som; esperando o site; na fila; em cada lista
    private static final int FOR = 600000, BOX = 64, HITS = 30, BODY = 1 << 20, MIN = 60000, VISITS = 10;
    private static final Pattern FILE = Pattern.compile("[\\p{L}\\p{N}\\p{M} _().,+\\&!@=~\\-]{1,116}\\.mp3"), HIDDEN = Pattern.compile("[\\p{Cf}\\p{Cs}]"), SPACE = Pattern.compile("[\\p{Z}\\p{Cc}]+"),
        PLAY = Pattern.compile("play\\('/media/sounds/([^']+\\.mp3)'"), TITLE = Pattern.compile("class=\"instant-link[^\"]*\"[^>]*>([^<]+)<"),
        CODE = Pattern.compile("&(?:#([0-9]{1,7})|#[xX]([0-9a-fA-F]{1,6})|(amp|lt|gt|quot|apos|nbsp));");

    /** Quem toca o som do endereço; no aparelho, DeviceMeme. Nada aqui espera: state() diz como vai. */
    interface Player {
        int LOADING = 0, PLAYING = 1, OVER = 2, FAILED = 3;
        void play(String url, float volume);
        int state();
        void volume(float v);
        void stop();
    }

    static final class Meme {
        final String f, title, from;                        // from: quem mandou; vazio: das listas daqui
        Meme(String f, String title, String from) { this.f = f; this.title = title; this.from = from; }
        String url() { return Memes.url(f); }
        JSONArray pack() { return new JSONArray().put(f).put(title); }
    }

    private Memes() { }

    /** Uma linha, sem sinal invisível, de até 60 letras. */
    private static String tidy(String s) {
        s = strip(SPACE.matcher(HIDDEN.matcher(s).replaceAll("")).replaceAll(" "));
        return s.codePointCount(0, s.length()) > 60 ? strip(s.substring(0, s.offsetByCodePoints(0, 60))) : s;
    }
    private static String strip(String s) { return s.replaceAll("^ +| +$", ""); }
    /** O recado de quem mandou, conferido, ou null: só nome de arquivo da pasta de sons, nunca endereço. */
    static Meme clean(Object f, Object title, String from) {
        if (!(f instanceof String) || !(title instanceof String) || !FILE.matcher((String) f).matches() || ((String) f).contains("..")) return null;
        String t = tidy((String) title);
        return t.isEmpty() ? null : new Meme((String) f, t, from);
    }
    static Meme clean(JSONObject m, String from) { return m == null ? null : clean(m.opt("f"), m.opt("title"), from); }
    static String url(String f) { return SITE + "/media/sounds/" + code(f); }
    /** Como o encodeURIComponent. */
    private static String code(String s) {
        try { return URLEncoder.encode(s, "UTF-8").replace("+", "%20").replace("%21", "!").replace("%27", "'").replace("%28", "(").replace("%29", ")").replace("%7E", "~"); }
        catch (IOException e) { throw new IllegalStateException(e); }
    }

    private static String plain(String s) {
        Matcher m = CODE.matcher(s);
        StringBuilder b = new StringBuilder();
        int at = 0;
        for (; m.find(); at = m.end()) {
            b.append(s, at, m.start());
            String n = m.group(3);
            if (n != null) b.append(n.equals("amp") ? "&" : n.equals("lt") ? "<" : n.equals("gt") ? ">" : n.equals("quot") ? "\"" : n.equals("apos") ? "'" : " ");
            else { int c = m.group(1) != null ? Integer.parseInt(m.group(1)) : Integer.parseInt(m.group(2), 16); if (c > 0 && c < 0x110000 && !(c >= 0xd800 && c < 0xe000)) b.appendCodePoint(c); }
        }
        return b.append(s, at, s.length()).toString();
    }
    /** Os sons de uma página do site. */
    static List<Meme> parse(String page) {
        List<Meme> out = new ArrayList<>();
        String[] parts = page.split(Pattern.quote("class=\"instant\""), -1);
        for (int i = 1; i < parts.length && out.size() < HITS; i++) {
            Matcher p = PLAY.matcher(parts[i]), t = TITLE.matcher(parts[i]);
            if (!p.find() || !t.find()) continue;
            String name;
            try { name = URLDecoder.decode(plain(p.group(1)).replace("+", "%2B"), "UTF-8"); } catch (IOException | IllegalArgumentException e) { continue; }
            Meme m = clean(name, plain(t.group(1)), "");
            if (m != null && !has(out, m.f)) out.add(m);
        }
        return out;
    }
    static boolean has(List<Meme> l, String f) { for (Meme m : l) if (m.f.equals(f)) return true; return false; }
    static String norm(String q) { return tidy(q).toLowerCase(Locale.ROOT); }

    /** Um a cada EVERY ms por pessoa; quem recebe confere de novo, com folga para a variação da rede. */
    static final class Pace {
        private final Map<String, Long> last = new HashMap<>();
        long wait(String who, long t) { Long l = last.get(who); return l == null ? 0 : Math.max(0, EVERY - (t - l)); }
        boolean pass(String who, long t, int slack) { if (wait(who, t) > slack) return false; last.put(who, t); return true; }
    }

    /** Um som de cada vez, até MOST ms; os outros esperam, e com WAITING na fila o que chega se perde. now: o da vez, ou null. */
    static final class Line {
        final List<Meme> wait = new ArrayList<>();
        Meme now;
        private long from, on = -1;
        boolean push(Meme m, long t) { if (wait.size() >= WAITING) return false; wait.add(m); if (now == null) next(t); return true; }
        void next(long t) { now = wait.isEmpty() ? null : wait.remove(0); on = -1; from = t; }
        /** O som começou a sair. */
        void live(long t) { if (on < 0) on = t; }
        void step(long t) { if (now != null && (on < 0 ? t - from >= SLOW : t - on >= MOST)) next(t); }
        void stop() { wait.clear(); now = null; }
    }

    /** Favoritos e recentes: o mais novo na frente, sem repetir. */
    static List<Meme> put(List<Meme> l, Meme m) {
        List<Meme> out = new ArrayList<>();
        out.add(m);
        for (Meme o : l) if (!o.f.equals(m.f) && out.size() < KEPT) out.add(o);
        return out;
    }
    /** O que veio guardado; o que não presta fica de fora. */
    static List<Meme> kept(JSONArray l) {
        List<Meme> out = new ArrayList<>();
        for (int i = 0; l != null && i < l.length() && out.size() < KEPT; i++) { JSONArray a = l.optJSONArray(i); Meme m = a == null ? null : clean(a.opt(0), a.opt(1), ""); if (m != null) out.add(m); }
        return out;
    }
    static JSONArray pack(List<Meme> l) { JSONArray a = new JSONArray(); for (Meme m : l) a.put(m.pack()); return a; }
    /** Os três da partida: favoritos, depois recentes, depois os em alta. */
    @SafeVarargs static List<Meme> quick(List<Meme>... lists) {
        List<Meme> out = new ArrayList<>();
        for (List<Meme> l : lists) for (Meme m : l) if (out.size() < 3 && !has(out, m.f)) out.add(m);
        return out;
    }

    /** Busca com cache, e no máximo VISITS idas ao site por minuto. Site fora do ar: vale o que ainda estiver guardado. */
    static final class Finder {
        private static final class Page { long at; List<Meme> list; }
        private final LinkedHashMap<String, Page> box = new LinkedHashMap<>();
        private final List<Long> visits = new ArrayList<>();

        List<Meme> search(String text, long t) throws IOException {
            String q = norm(text);
            Page old;
            synchronized (this) {
                old = box.get(q);
                if (old != null && t - old.at < FOR) return old.list;
                while (!visits.isEmpty() && t - visits.get(0) >= MIN) visits.remove(0);
                if (visits.size() >= VISITS) { if (old != null) return old.list; throw new IOException("calma"); }
                visits.add(t);
            }
            Page p = new Page();
            try { p.list = visit(q); } catch (IOException e) { if (old != null) return old.list; throw e; }
            p.at = t;
            synchronized (this) { box.remove(q); box.put(q, p); if (box.size() > BOX) box.remove(box.keySet().iterator().next()); }
            return p.list;
        }
        private static List<Meme> visit(String q) throws IOException {
            HttpURLConnection h = (HttpURLConnection) new URL(base + (q.isEmpty() ? "/pt/index/br/" : "/pt/search/?name=" + code(q))).openConnection();
            if (h instanceof javax.net.ssl.HttpsURLConnection) ((javax.net.ssl.HttpsURLConnection) h).setSSLSocketFactory(Net.ssl());
            h.setConnectTimeout(8000); h.setReadTimeout(8000);
            h.setRequestProperty("User-Agent", "Mozilla/5.0 (compatible; rhythm-game)");      // o padrão diria o modelo do aparelho
            try {
                if (h.getResponseCode() != 200) throw new IOException("fora");
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                byte[] b = new byte[16384];
                try (InputStream in = h.getInputStream()) { for (int n; o.size() < BODY && (n = in.read(b)) > 0; ) o.write(b, 0, n); }
                String page = o.toString("UTF-8");
                List<Meme> l = parse(page);
                if (l.isEmpty() && !page.toLowerCase(Locale.ROOT).contains("myinstants")) throw new IOException("mudou");      // página de outra coisa: não guarda como busca vazia
                return l;
            } finally { h.disconnect(); }
        }
    }
}
