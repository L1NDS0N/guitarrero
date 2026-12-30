package br.guitarrero;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Guardar o progresso na conta sem senha: chave deste aparelho, envio agrupado e junção (Pack). Igual a web/js/cloud.js; o servidor está em server/accounts.js.
 * A chave mora num arquivo fora da cópia automática do Android (Host.vault), vai só no cabeçalho Authorization e nunca entra em endereço, registro ou aviso.
 * A rede roda numa linha só dela; o que toca o jogo (apply) roda no laço do desenho.
 */
final class Cloud {
    /** O que o jogo empresta: os recordes como estão guardados, e pôr os que vierem de fora. */
    interface Data { JSONObject best() throws JSONException; void apply(JSONObject pack); default int story() { return 0; } }
    interface Done { void got(JSONObject r) throws JSONException, Refused; }
    static final class Refused extends Exception { Refused(String code) { super(code); } }

    private static final String WORDS = "name pic vfx", NUMBERS = "diff lanes speed vvol", SWITCHES = "bar lyrics chords tint strings silent buzz hum cry wide split slide tie moon arrow pulls vroom vduck";      // conferidos com server/pack.js
    private static final String ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    private static final int WAIT = 75000;                  // o servidor gratuito leva até um minuto para acordar
    static long soon = 20000;
    private static final long LONGEST = 15 * 60000;
    private static final SecureRandom DICE = new SecureRandom();

    private final Game.Host host;
    private final Data data;
    private final String url;
    private final File file;
    private final ScheduledExecutorService work = Executors.newSingleThreadScheduledExecutor(r -> { Thread t = new Thread(r, "nuvem"); t.setDaemon(true); return t; });
    private ScheduledFuture<?> plan;
    private long due;

    private static final class State { String key, dev; int rev; boolean dirty; long skew, at; JSONObject pack = Pack.empty(), last = new JSONObject(); }
    private State s, next;                                  // s: conta ligada; next: chave de um pedido que ficou sem resposta
    private boolean late = true, met, running;              // late: o que veio de fora ainda não foi posto no jogo
    private int fails;
    private volatile JSONObject bests;                      // lidos só no laço do desenho: a lista de músicas é dele
    volatile boolean busy;                                  // partida em andamento: não mexer em nada
    volatile boolean asking;                                // um pedido da pessoa espera resposta
    volatile String said = "", notice = "";
    volatile int devices;
    volatile boolean rescued;

    Cloud(Game.Host host, String url, File file, Data data) {
        this.host = host; this.data = data; this.file = file;
        this.url = url.replaceAll("/$", "");
        s = read();
        if (s != null) plan(Math.min(1500, soon));
    }
    static boolean safe(String url) { return url.startsWith("https://") || url.matches("http://(127\\.0\\.0\\.1|10\\.0\\.2\\.2):\\d+"); }
    synchronized boolean on() { return s != null; }
    synchronized boolean dirty() { return s != null && s.dirty; }
    synchronized long at() { return s == null ? 0 : s.at; }
    private static byte[] random(int n) { byte[] b = new byte[n]; DICE.nextBytes(b); return b; }
    private static String newKey() {                        // base64 de endereço, sem depender da versão do Android
        String t = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        byte[] b = random(33);
        StringBuilder o = new StringBuilder();
        for (int i = 0; i < 33; i += 3) { int v = (b[i] & 255) << 16 | (b[i + 1] & 255) << 8 | b[i + 2] & 255; for (int k = 18; k >= 0; k -= 6) o.append(t.charAt(v >> k & 63)); }
        return o.substring(0, 43);
    }
    private static String newDevice() {
        StringBuilder o = new StringBuilder();
        for (byte b : random(6)) o.append("abcdefghijklmnopqrstuvwxyz234567".charAt(o.length() == 0 ? (b & 255) % 26 : b & 31));
        return o.toString();
    }
    static String newRescue() {
        StringBuilder o = new StringBuilder();
        for (byte b : random(28)) { if (o.length() % 5 == 4) o.append('-'); o.append(ALPHABET.charAt(b & 31)); }
        return o.toString();
    }

    /* ---------------------------------------------- arquivo */

    private State read() {
        if (!file.isFile()) return null;
        try (InputStream in = new FileInputStream(file)) {
            JSONObject o = new JSONObject(Library.text(in));
            State x = new State();
            x.key = o.getString("key"); x.dev = o.getString("dev"); x.rev = o.getInt("rev"); x.dirty = o.optBoolean("dirty"); x.skew = o.optLong("skew"); x.at = o.optLong("at");
            x.pack = Pack.clean(o.getJSONObject("pack")); x.last = o.getJSONObject("last");
            return x;
        } catch (IOException | JSONException e) { return null; }
    }
    private synchronized void save() {
        if (s == null) return;
        File f = new File(file.getPath() + ".novo");
        try {
            byte[] b = new JSONObject().put("key", s.key).put("dev", s.dev).put("rev", s.rev).put("dirty", s.dirty).put("skew", s.skew).put("at", s.at).put("pack", s.pack).put("last", s.last).toString().getBytes(StandardCharsets.UTF_8);
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(b); o.getFD().sync(); }
            if (!f.renameTo(file)) throw new IOException("troca");
        } catch (IOException | JSONException e) { host.log("ERRO guardar conta"); }
    }
    private synchronized void off(String why) {
        s = null; notice = why; said = ""; devices = 0; rescued = false; met = false;
        if (plan != null) { plan.cancel(false); plan = null; }
        if (file.exists() && !file.delete()) host.log("ERRO apagar conta");
    }

    /* ---------------------------------------------- o que mudou aqui */

    private JSONObject settings() throws JSONException {
        JSONObject o = new JSONObject();
        for (String k : WORDS.split(" ")) { String v = host.load(k, ""); if (!v.isEmpty()) o.put(k, v); }
        for (String k : NUMBERS.split(" ")) { String v = host.load(k, ""); if (v.matches("\\d{1,4}")) o.put(k, Long.parseLong(v)); }
        for (String k : SWITCHES.split(" ")) { String v = host.load(k, ""); if (!v.isEmpty()) o.put(k, v.equals("1")); }
        return o;
    }
    /** Compara os ajustes com os da última vez: o que mudou leva a hora de agora. Recorde e dica já vista só somam. */
    private synchronized boolean collect(State s) {
        try {
            String before = Pack.text(s.pack);
            JSONObject now = settings(), set = s.pack.optJSONObject("set"), seen = new JSONObject(), got = new JSONObject();
            if (set == null) s.pack.put("set", set = new JSONObject());
            for (String k : Pack.keys(now)) {
                Object v = now.get(k);
                if (s.last.has(k) ? s.last.get(k).toString().equals(v.toString()) : set.has(k)) continue;       // sem lembrança do ajuste mas com ele na conta (jogo recém-atualizado): vale o da conta
                s.last.put(k, v);
                long old = set.has(k) ? set.getJSONArray(k).getLong(1) + 1 : 0;
                set.put(k, new JSONArray().put(v).put(Math.max(System.currentTimeMillis() + s.skew, old)));
            }
            if (!host.load("intro", "").isEmpty()) seen.put("intro", 1);
            for (String k : host.load("tips", "").split(" ")) if (!k.isEmpty()) seen.put(k, 1);
            for (String k : Prize.read(host.load("prize", "")).got) got.put(k, System.currentTimeMillis());      // a junção fica com a primeira vez
            for (String k : Oficina.read(host.load("oficina", ""), 0).tem) got.put(k, 1);      // peças dos botões: só quais, não quantas
            JSONObject car = new JSONObject(Campanha.read(host.load("campanha", "")).won);
            if (data.story() > 0) car.put("causo", data.story());
            s.pack = Pack.merge(s.pack, Pack.empty().put("best", bests == null ? new JSONObject() : bests).put("seen", seen).put("got", got).put("car", car));
            if (Pack.text(s.pack).equals(before)) return false;
            s.dirty = true;
            return true;
        } catch (JSONException e) { throw new IllegalStateException(e); }
    }
    /** Põe no jogo o que veio de fora; só no laço do desenho, e fora de partida. */
    private synchronized void put() {
        collect(s);                                         // o que mudou aqui e ainda não foi visto, antes de escrever por cima
        late = false;
        try {
            JSONObject set = s.pack.optJSONObject("set");
            if (set != null) for (String k : Pack.keys(set)) {
                Object v = set.getJSONArray(k).get(0);
                if (has(SWITCHES, k) && v instanceof Boolean) host.save(k, (Boolean) v ? "1" : "0");
                else if (has(NUMBERS, k) && v instanceof Number) host.save(k, "" + ((Number) v).longValue());
                else if (has(WORDS, k) && v instanceof String && !((String) v).isEmpty()) host.save(k, (String) v);
            }
            JSONObject seen = s.pack.optJSONObject("seen");
            if (seen != null) {
                StringBuilder all = new StringBuilder(host.load("tips", ""));
                for (String k : Pack.keys(seen)) if (k.equals("intro")) host.save("intro", "1"); else if (!has(all.toString(), k)) all.append(all.length() == 0 ? "" : " ").append(k);
                host.save("tips", all.toString());
            }
            data.apply(s.pack);
            JSONObject now = settings();
            for (String k : Pack.keys(now)) s.last.put(k, now.get(k));
        } catch (JSONException e) { throw new IllegalStateException(e); }
    }
    private static boolean has(String list, String k) { return (" " + list + " ").contains(" " + k + " "); }

    private long looked;
    /** A cada quadro fora de partida; now: acabou uma música, manda já. Olha uma vez por segundo. */
    synchronized void tick(long t, boolean now) {
        if (bests == null && !busy) try { bests = data.best(); } catch (JSONException e) { throw new IllegalStateException(e); }
        if (s == null || busy || !now && !late && t - looked < 1000 && t >= looked) return;
        looked = t;
        boolean fresh = late;
        if (late) { put(); later(this::save); }
        if (fresh || now) try { bests = data.best(); } catch (JSONException e) { throw new IllegalStateException(e); }
        if (collect(s)) later(this::save);
        if (s.dirty && (now || plan == null)) plan(now ? 0 : fails > 0 ? wait(fails) : soon);
    }
    private static long wait(int fails) { return Math.min(LONGEST, 60000L << Math.min(8, fails - 1)); }
    private void later(Runnable r) { work.execute(r); }
    private synchronized void plan(long ms) {
        long at = System.currentTimeMillis() + ms;
        if (plan != null && !plan.isDone() && due <= at) return;
        if (plan != null) plan.cancel(false);
        due = at;
        plan = work.schedule(() -> { synchronized (this) { plan = null; if (busy) { plan(30000); return; } } sync(); }, ms, TimeUnit.MILLISECONDS);
    }
    /** Os recordes foram apagados com a conta desligada: o pedido que ficou sem resposta não os leva quando for refeito. */
    synchronized void forget() { bests = null; if (next != null) next.pack.remove("best"); }
    /** O jogo saiu da frente: vai o que falta. Chamado da linha da interface. */
    synchronized void flush() {
        if (s == null) return;
        if (collect(s)) later(this::save);
        if (s.dirty) later(this::sync);
    }

    /* ---------------------------------------------- rede */

    /** O pacote volta para o jogo por aqui: junta agora, e tick põe no jogo. */
    private synchronized void take(State s, JSONObject r) throws JSONException {
        collect(s);
        s.rev = r.getInt("rev"); s.skew = r.getLong("now") - System.currentTimeMillis();
        JSONObject p = r.getJSONObject("pack");
        s.pack = Pack.merge(s.pack, p);
        s.dirty = !Pack.text(s.pack).equals(Pack.text(p));
        late = true;
    }
    private JSONObject call(String what, JSONObject body, String key) throws Refused {
        HttpURLConnection h = null;
        JSONObject m;
        int code;
        try {
            if (!safe(url)) throw new IOException("sem TLS");
            byte[] b = body.toString().getBytes(StandardCharsets.UTF_8);
            h = (HttpURLConnection) new URL(url + "/conta/" + what).openConnection();
            if (h instanceof javax.net.ssl.HttpsURLConnection) ((javax.net.ssl.HttpsURLConnection) h).setSSLSocketFactory(Net.ssl());
            h.setInstanceFollowRedirects(false);            // a chave não segue para outro lugar
            h.setUseCaches(false);
            h.setConnectTimeout(20000); h.setReadTimeout(WAIT);
            h.setRequestMethod("POST"); h.setDoOutput(true);
            h.setRequestProperty("User-Agent", "rhythm-game/1.0");       // o padrão diria o modelo do aparelho
            h.setRequestProperty("Content-Type", "application/json");
            h.setRequestProperty("Authorization", "Bearer " + key);
            h.getOutputStream().write(b);
            code = h.getResponseCode();
            try (InputStream in = code < 400 ? h.getInputStream() : h.getErrorStream()) {
                if (in == null) throw new IOException("vazio");
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                byte[] part = new byte[8192];
                for (int n; (n = in.read(part)) > 0; ) { if (o.size() > 200000) throw new IOException("grande"); o.write(part, 0, n); }
                m = new JSONObject(new String(o.toByteArray(), StandardCharsets.UTF_8));
            }
        } catch (Exception e) { throw new Refused("rede"); }
        finally { if (h != null) h.disconnect(); }
        JSONObject p = m.optJSONObject("pack");
        if (p != null && p.optInt("v") != 1) throw new Refused("versao");
        if (code != 200 && !(code == 409 && p != null)) throw new Refused(m.optString("err", "rede"));
        if (m.has("devices")) { devices = m.optInt("devices"); rescued = m.optBoolean("rescue"); }
        try { return m.put("ok", code == 200); } catch (JSONException e) { throw new IllegalStateException(e); }
    }
    /** Lê uma vez por abertura e grava se há o que gravar. Se outro aparelho gravou antes, junta e tenta de novo. */
    private void sync() {
        State s;
        synchronized (this) { s = this.s; if (s == null || running) return; running = true; said = "Guardando..."; }
        try {
            for (int i = 0; i < 6; i++) {
                if (!met) {
                    JSONObject r = call("ler", new JSONObject().put("rev", s.rev), s.key);
                    synchronized (this) {
                        if (this.s != s) return;
                        met = true;
                        if (r.has("pack")) take(s, r); else s.skew = r.getLong("now") - System.currentTimeMillis();
                        collect(s);
                    }
                }
                String sent;
                synchronized (this) { if (!s.dirty) break; sent = Pack.text(s.pack); }
                JSONObject r = call("gravar", new JSONObject().put("rev", s.rev).put("pack", new JSONObject(sent)), s.key);
                synchronized (this) {
                    if (this.s != s) return;
                    if (r.getBoolean("ok")) { s.rev = r.getInt("rev"); s.dirty = !Pack.text(s.pack).equals(sent); } else take(s, r);
                }
            }
            s.at = System.currentTimeMillis(); fails = 0; said = "";
            save();
        } catch (Refused e) {
            synchronized (this) {
                if (this.s != s) return;
                String c = e.getMessage();
                if (c.equals("chave")) { off(why(c)); return; }
                said = c.equals("rede") ? "Sem conexão agora. Guardo assim que der." : why(c);
                fails++;
                if (!c.equals("versao")) plan(wait(fails));
            }
            save();
        } catch (JSONException e) { said = why(""); }
        finally { synchronized (this) { running = false; } }
    }

    /* ---------------------------------------------- o que a pessoa pede */

    static String why(String code) {
        switch (code) {
            case "rede": return "Sem conexão com o servidor. Tente de novo daqui a pouco.";
            case "calma": return "Muitas tentativas seguidas. Espere um pouco e tente de novo.";
            case "codigo": return "Este código não vale. Peça outro no outro aparelho: ele dura 5 minutos e serve uma vez.";
            case "aparelhos": return "Esta conta já tem 8 aparelhos. Desligue um deles.";
            case "cheio": return "O servidor está cheio agora. Tente mais tarde.";
            case "chave": return "Este aparelho foi desligado da conta. Seu progresso continua aqui.";
            case "versao": return "Atualize o jogo para continuar guardando.";
            default: return "Não deu para guardar agora. Seu progresso continua neste aparelho.";
        }
    }
    private void ask(Done go) {
        synchronized (this) { if (asking) return; asking = true; }
        notice = "Chamando o servidor... Se ele estava dormindo, leva até um minuto.";
        later(() -> {
            try { notice = ""; go.got(null); }
            catch (Refused e) { if (e.getMessage().equals("chave") && on()) off(why("chave")); else notice = why(e.getMessage()); }
            catch (Exception e) { notice = why(""); }
            finally { asking = false; }
        });
    }
    private void enter(String what, String code) throws Refused, JSONException {
        State x;
        synchronized (this) {
            if (s != null) return;
            if (next == null) { next = new State(); next.key = newKey(); next.dev = newDevice(); }
            x = next;
            collect(x);
            JSONObject set = x.pack.optJSONObject("set");
            if (code != null && set != null) for (String k : Pack.keys(set)) set.getJSONArray(k).put(1, 0);       // aparelho que chega: valem os ajustes da conta
        }
        JSONObject r;
        try { r = call(what, code == null ? new JSONObject().put("pack", new JSONObject(Pack.text(x.pack))) : new JSONObject().put("code", code), x.key); }
        catch (Refused e) { if (!e.getMessage().equals("rede")) next = null; throw e; }      // sem resposta: a mesma chave tenta de novo, e não nasce outra conta
        synchronized (this) {
            next = null; s = x; met = true; fails = 0; said = ""; late = false; x.at = System.currentTimeMillis();
            if (r.has("pack")) take(x, r); else { x.rev = r.getInt("rev"); x.skew = r.getLong("now") - System.currentTimeMillis(); x.dirty = false; }
            if (x.dirty) plan(1000);
        }
        save();
    }
    /** A chave deste aparelho, para se apresentar a quem joga pela internet (PalsScreen), ou nulo; nunca vai para a tela nem para o registro. */
    synchronized String secret() { return s == null ? null : s.key; }
    private String key() throws Refused { synchronized (this) { if (s == null) throw new Refused("chave"); return s.key; } }

    void create() { ask(r -> { enter("nova", null); notice = "Pronto! Peça agora uma chave de recuperação, para o caso de perder este aparelho."; }); }
    void join(String code) { ask(r -> { enter("ligar", code); notice = "Pronto! Juntei o progresso deste aparelho com o da conta."; }); }
    void code(Done to) { ask(r -> to.got(call("codigo", new JSONObject(), key()))); }
    void rescue(Done to) { ask(r -> { String k = newRescue(); call("recuperacao", new JSONObject().put("key", k), key()); rescued = true; to.got(new JSONObject().put("key", k)); }); }
    void alone() { ask(r -> { call("outros", new JSONObject(), key()); devices = 1; rescued = false; notice = "Só este aparelho continua na conta. A chave de recuperação antiga não vale mais."; }); }
    void leave() { ask(r -> { call("desligar", new JSONObject(), key()); off("Este aparelho foi desligado da conta. Seu progresso continua aqui."); }); }
    void erase() { ask(r -> { call("apagar", new JSONObject(), key()); off("Conta apagada. Seu progresso continua neste aparelho."); }); }
    void close() { work.shutdown(); }
}
