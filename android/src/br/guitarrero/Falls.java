package br.guitarrero;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * As últimas vezes em que o jogo fechou sozinho (#283): o erro do próprio jogo e, do Android 11 em diante, o motivo que o sistema deu (DeviceFalls).
 * Fica só neste aparelho, num arquivo, e só sai dele se a pessoa copiar. Por isso não entra nada dela: nem nome, conta, música, pasta ou texto digitado (clean).
 * Um erro solto no desenho ou no toque também fica aqui, mas perde só um quadro (slip); repetido sem parar, o jogo fecha.
 */
final class Falls {
    static final int KEEP = 12, TOP = 8, OURS = 8, ROW = 30;       // quedas guardadas; linhas de cada erro, as primeiras e mais as do jogo; quadros seguidos com erro até desistir
    static final String CRASH = "Erro no jogo", SLIP = "Erro contornado", NATIVE = "Erro no código nativo", MEMORY = "Faltou memória", STUCK = "Parou de responder", KILLED = "Fechado pelo Android", GESTURES = "Partida com gestos";
    static final int PLAYS = 3;                             // partidas com gestos guardadas (Diary)

    static final class Fall {
        long at; String kind, version, screen, text; int times = 1; boolean told;
        boolean shut() { return !kind.equals(SLIP); }       // o jogo fechou
    }
    private final File file;
    private final List<Fall> all = new ArrayList<>();       // a mais nova primeiro
    private final List<Fall> plays = new ArrayList<>();     // as partidas com gestos, idem
    private volatile String screen = "";                    // onde o jogo está agora
    private final String version;
    private long read;                                      // até quando os motivos do sistema já foram lidos
    private int row;

    Falls(File file, String version) {
        this.file = file; this.version = version;
        if (file == null || !file.isFile()) return;
        try {
            JSONObject o = new JSONObject(Library.text(new FileInputStream(file)));
            read = o.optLong("read");
            load(o.getJSONArray("all"), all, KEEP);
            if (o.has("plays")) load(o.getJSONArray("plays"), plays, PLAYS);
        } catch (IOException | JSONException e) { all.clear(); plays.clear(); }       // cortado no meio da escrita: começa de novo
    }
    private static void load(JSONArray l, List<Fall> to, int most) throws JSONException {
        for (int i = 0; i < l.length() && i < most; i++) {
            JSONObject x = l.getJSONObject(i);
            Fall f = new Fall();
            f.at = x.getLong("at"); f.kind = x.getString("kind"); f.version = x.optString("version"); f.screen = x.optString("screen"); f.text = x.optString("text"); f.times = x.optInt("times", 1); f.told = x.optBoolean("told");
            to.add(f);
        }
    }
    private static JSONArray pack(List<Fall> l) throws JSONException {
        JSONArray o = new JSONArray();
        for (Fall f : l) o.put(new JSONObject().put("at", f.at).put("kind", f.kind).put("version", f.version).put("screen", f.screen).put("text", f.text).put("times", f.times).put("told", f.told));
        return o;
    }
    void at(String screen) { this.screen = screen; }
    String at() { return screen; }
    synchronized long read() { return read; }
    synchronized List<Fall> list() { return new ArrayList<>(all); }
    /** As quedas e, depois delas, as partidas com gestos: o que a tela mostra e o que se copia. */
    synchronized List<Fall> pages() { List<Fall> l = list(); l.addAll(plays); return l; }
    /** O registro de uma partida com gestos que acabou. */
    synchronized void play(String text, long now) {
        Fall f = new Fall();
        f.at = now; f.kind = GESTURES; f.version = version; f.screen = "PLAY"; f.text = text;
        plays.add(0, f);
        while (plays.size() > PLAYS) plays.remove(plays.size() - 1);
        save();
    }
    synchronized void clear() { all.clear(); plays.clear(); save(); }

    /** O jogo vai fechar por este erro. */
    synchronized void crash(String thread, Throwable e, long now) { add(make(CRASH, thread, e, now)); }
    /** Um erro que não fechou o jogo. Falso: já são muitos seguidos, e quem chamou deve deixar fechar. */
    synchronized boolean slip(String thread, Throwable e, long now) {
        if (++row >= ROW) return false;
        Fall f = make(SLIP, thread, e, now);
        for (Fall x : all) if (x.kind.equals(SLIP) && x.version.equals(version) && x.text.equals(f.text)) { x.times++; x.at = now; if (x.times == 2 || x.times % 50 == 0) save(); return true; }
        add(f);
        return true;
    }
    /** Um quadro inteiro sem erro. */
    void fine() { row = 0; }
    private Fall make(String kind, String thread, Throwable e, long now) {
        Fall f = new Fall();
        f.at = now; f.kind = kind; f.version = version; f.screen = screen; f.text = "linha " + clean(thread) + "\n" + trace(e);
        return f;
    }
    /** O que o sistema contou de um fim do processo. O erro do jogo já está aqui, com mais detalhe: não entra duas vezes. */
    synchronized void system(String kind, String version, String screen, String text, long at) {
        read = Math.max(read, at);
        if (kind.equals(CRASH)) for (Fall x : all) if (x.kind.equals(CRASH) && Math.abs(x.at - at) < 15000) { save(); return; }
        Fall f = new Fall();
        f.at = at; f.kind = kind; f.version = version; f.screen = screen; f.text = text;
        add(f);
    }
    synchronized void readTo(long at) { if (at > read) { read = at; save(); } }
    private void add(Fall f) {
        all.add(f);
        Collections.sort(all, (x, y) -> Long.compare(y.at, x.at));
        while (all.size() > KEEP) all.remove(all.size() - 1);
        save();
    }
    /** Houve uma queda que a pessoa ainda não soube que dá para ver? Responde uma vez por queda. */
    synchronized boolean fresh() {
        boolean any = false;
        for (Fall f : all) if (f.shut() && !f.told) any = f.told = true;
        if (any) save();
        return any;
    }
    private void save() {
        if (file == null) return;
        try {
            File to = new File(file.getPath() + ".novo");
            try (FileOutputStream o = new FileOutputStream(to)) { o.write(new JSONObject().put("read", read).put("all", pack(all)).put("plays", pack(plays)).toString().getBytes("UTF-8")); }
            if (!to.renameTo(file)) to.delete();
        } catch (IOException | JSONException e) { System.err.println("Guitarrero: registro de quedas: " + e); }
    }

    /* ---------------------------------------------- texto */

    /** O erro e onde foi, com as causas, sem nada da pessoa. Depois das primeiras linhas, só as do jogo: são elas que dizem quem chamou. */
    static String trace(Throwable e) {
        StringBuilder s = new StringBuilder();
        for (int deep = 0; e != null && deep < 4; deep++, e = e.getCause()) {
            s.append(deep > 0 ? "\ncausa: " : "").append(name(e));
            StackTraceElement[] l = e.getStackTrace();
boolean gap = false;
            for (int i = 0, ours = 0; i < l.length && ours < OURS; i++) {
                if (i >= TOP && !l[i].getClassName().startsWith("br.guitarrero.")) { gap = true; continue; }
                if (i >= TOP) ours++;
                if (gap) s.append("\n  ...");
                gap = false;
                s.append("\n  ").append(l[i].getClassName().replace("br.guitarrero.", "")).append('.').append(l[i].getMethodName()).append(':').append(l[i].getLineNumber());
            }
        }
        return s.toString();
    }
    /** A mensagem só vai nos erros em que quem a escreve é o sistema; nos outros ela pode trazer o que a pessoa digitou ou o nome de um arquivo dela. */
    private static String name(Throwable e) {
        boolean safe = e instanceof NullPointerException || e instanceof IndexOutOfBoundsException || e instanceof ClassCastException || e instanceof ArithmeticException || e instanceof NegativeArraySizeException
            || e instanceof OutOfMemoryError || e instanceof IllegalStateException || e instanceof IllegalMonitorStateException || e instanceof UnsatisfiedLinkError || e instanceof SecurityException;
        String m = e.getMessage();
        return e.getClass().getName() + (safe && m != null ? ": " + clean(m) : "");
    }
    /** Sem aspas, pastas, endereços nem linhas a mais: o que sobra é do sistema ou do código. */
    static String clean(String m) {
        m = m.replaceAll("\\s+", " ").replaceAll("\"[^\"]*\"?", "\"...\"").replaceAll("[a-z]+://\\S+", "...").replaceAll("/\\S+", "/...").replaceAll("meu-[a-z0-9]+", "meu-...");
        return m.length() > 260 ? m.substring(0, 260) + "..." : m;
    }
    static String when(long at) { return new SimpleDateFormat("dd/MM HH:mm", Locale.ROOT).format(new Date(at)); }
    /** O que vai para a área de transferência. */
    String copy(String device) {
        StringBuilder s = new StringBuilder("Guitarrêro, registros de erro\nVersão ").append(version).append("\n").append(device).append("\n");
        for (Fall f : pages()) s.append("\n").append(when(f.at)).append("  ").append(f.kind).append(f.times > 1 ? ", " + f.times + " vezes" : "").append("\nversão ").append(f.version).append(", tela ").append(f.screen.isEmpty() ? "?" : f.screen).append("\n").append(f.text).append("\n");
        return s.toString();
    }
}
