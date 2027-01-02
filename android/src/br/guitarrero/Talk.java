package br.guitarrero;

import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Voz e ligação direta da sala: guarda os ajustes e conversa com web/js/rtc.js, que roda no WebView do sistema (WebVoice). */
final class Talk {
    /** Filtros de voz: chave (a do rosto na folha), nome e explicação, na ordem de web/js/filters.js; o teste confere. */
    static final String[][] FILTERS = {{"normal", "Normal", "A sua voz, sem efeito"}, {"lobisomem", "Lobisomem", "Bem grave, com rosnado"}, {"saci", "Saci", "Fininha, num sopro de redemoinho"},
        {"papagaio", "Papagaio", "Aguda e rachada"}, {"alma", "Alma penada", "Eco comprido e arrepio"}, {"et", "ET de Quixadá", "Metálica, de outro planeta"},
        {"boitata", "Boitatá", "Grave, ondulando como fogo"}, {"radio", "Rádio de pilha", "Abafada e chiada"}};
    interface Wire { void run(String json); void close(); default void pcm(byte[] b) { } }
    /** Arquivos do bloco, para a página do envio; chamado em outra linha. */
    interface Files { double size(String f); byte[] read(String f, int i); boolean write(String f, int i, byte[] b); boolean finish(String f); boolean notes(String f, String json); }
    interface Out { void send(JSONObject m); }
    static final int LOW = -70, HIGH = -15;
    private static final long TAP = 300;                    // toque curto trava a fala; segurar fala só enquanto segura

    private final Game.Host host;
    private final Out net;
    private final Queue<String> inbox = new ConcurrentLinkedQueue<>();
    final Queue<long[]> states = new ConcurrentLinkedQueue<>();
    private volatile Wire wire;
    private JSONArray crew = new JSONArray();                // com quem: you, 0 ou 1, e, em sala grande, n, o número da pessoa
    /** Na sala grande, de cada pessoa: falando agora e o filtro. */
    final java.util.Map<Integer, int[]> who = new java.util.concurrent.ConcurrentHashMap<>();
    volatile boolean ok;                                    // o WebView serve para isto
    volatile boolean on, hear;                              // falando daqui; a outra pessoa falando
    volatile String mode = "off";
    private String how = "";
    int filter, other;                                      // o meu e o da outra pessoa
    boolean rooms;                                          // ligar-se aos aparelhos das salas
    boolean shown = true;                                   // a outra pessoa pode ver o endereço de internet daqui
    String trial = "";                                      // "ouvir como fico": grava, toca ou nada
    String text = "", mic = "";
    float meter;
    int level, volume;
    boolean mute, lower, clean;
    Files files;
    final Queue<JSONObject> news = new ConcurrentLinkedQueue<>();    // do envio de músicas
    boolean relay, lan;                                     // com retransmissão ou na Wi-Fi, ninguém vê o endereço de ninguém
    boolean served;                                         // quem cuida da sala sabe ligar os dois
    private boolean stuck, ending;
    private long downAt;

    Talk(Game.Host host, Out net) {
        this.host = host; this.net = net;
        reload();
    }
    /** Os ajustes guardados; também quando chegam de outro aparelho. */
    void reload() {
        level = Math.max(LOW, Math.min(HIGH, Integer.parseInt(host.load("vlevel", "-45"))));
        volume = Math.max(0, Math.min(100, Integer.parseInt(host.load("vvol", "100"))));
        rooms = host.load("vroom", "1").equals("1");
        String f = host.load("vfx", "");
        for (int i = 0; i < FILTERS.length; i++) if (FILTERS[i][0].equals(f)) filter = i;
        mute = host.load("vmute", "0").equals("1"); lower = host.load("vduck", "0").equals("1"); clean = host.load("vclean", "1").equals("1");
    }

    /** Na sala de duas, com quem: 0 ou 1; -1: sozinho. */
    void room(int you) { room(you < 0 ? new JSONArray() : new JSONArray().put(mate(you, -1))); }
    /** Uma pessoa: you, 0 se é daqui que sai a oferta; n, o número dela na sala, ou -1 na de duas. */
    static JSONObject mate(int you, int n) {
        try { JSONObject o = new JSONObject().put("you", you); return n < 0 ? o : o.put("n", n); } catch (JSONException e) { throw new IllegalStateException(e); }
    }
    synchronized void room(JSONArray l) {
        if (wire == null) { inbox.clear(); wire = host.wire(this); }
        if (l.toString().equals(crew.toString())) return;
        crew = l;
        for (Integer n : who.keySet()) { boolean in = false; for (int i = 0; i < l.length(); i++) in |= l.optJSONObject(i).optInt("n", -1) == n; if (!in) who.remove(n); }
        if (ok) peer();
    }
    private void peer() { run("peers", "list", crew); }
    boolean speaks(int n) { int[] w = who.get(n); return w != null && w[0] == 1; }
    int filterOf(int n) { int[] w = who.get(n); return w == null ? 0 : w[1]; }
    /** Fecha tudo já, microfone inclusive. */
    synchronized void close() {
        Wire w = wire;
        run("drop"); singing = false;
        wire = null;
        crew = new JSONArray(); who.clear(); relay = lan = false; news.clear(); served = ok = on = hear = stuck = false; mode = "off"; how = text = mic = trial = ""; meter = other = 0; shown = true;
        if (w != null) w.close();
    }

    /* Cantar na sala: o microfone é o de SingScreen, e o som vai aos pedaços para a página, que o manda a todos no lugar da conversa. */
    static final int PIPE = 60;                             // ms a mais que esse caminho leva
    private final byte[] pcm = new byte[1764];              // 20 ms a 44,1 kHz, 16 bits
    private int full;
    private volatile boolean singing;
    synchronized void sing(boolean on) { if (on == singing) return; singing = on; full = 0; run("sing", "on", on); }
    /** Na linha do microfone. */
    synchronized void voice(float[] s, int n, int rate) {
        if (!singing || !ok || rate != 44100) return;
        for (int i = 0; i < n; i++) {
            int v = Math.round(Math.max(-1, Math.min(1, s[i])) * 32767);
            pcm[full++] = (byte) v; pcm[full++] = (byte) (v >> 8);
            if (full == pcm.length) { full = 0; Wire w = wire; if (w != null) w.pcm(pcm.clone()); }
        }
    }
    /** De quem se ouve o canto: [número da pessoa, ou null na sala de duas; folga em ms]. Vazio: ninguém. */
    void hold(JSONArray l) { run("hold", "l", l); }

    void share(boolean on) { set("share", on); }
    void run(String k, Object... kv) {
        Wire w = wire;
        if (w == null || !ok) return;
        try {
            JSONObject o = new JSONObject().put("k", k);
            for (int i = 0; i < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]);
            w.run(o.toString());
        } catch (JSONException e) { throw new IllegalArgumentException(e); }
    }
    private void set(Object... kv) {
        JSONObject o = new JSONObject();
        try { for (int i = 0; i < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); } catch (JSONException e) { throw new IllegalArgumentException(e); }
        run("set", "o", o);
    }
    void apply() {
        host.save("vlevel", "" + level); host.save("vvol", "" + volume);
        host.save("vmute", mute ? "1" : "0"); host.save("vduck", lower ? "1" : "0"); host.save("vclean", clean ? "1" : "0");
        host.save("vroom", rooms ? "1" : "0"); host.save("vfx", FILTERS[filter][0]);
        tune();
    }
    private void tune() { set("level", level, "volume", volume / 100.0, "muted", mute, "clean", clean, "rooms", rooms, "filter", filter); }
    /** O microfone: só abre por aqui e por trial, com a pessoa tocando no botão. */
    void mode(String m) { mic = ""; set("mode", m); }
    void pick(int f) { filter = f; apply(); }
    void next() { pick((filter + 1) % FILTERS.length); }
    /** "Ouvir como fico": grava e toca só aqui. */
    void trial(boolean go) { mic = go ? "" : mic; if (go || !trial.isEmpty()) run("hear", "on", go); }
    void signal(JSONObject m) {
        if (m.optString("t").equals("ice")) { served = true; relay = m.optBoolean("turn"); lan = m.optBoolean("lan"); }
        run("signal", "m", m);
    }
    private boolean direct() { return how.equals("direta") || how.equals("retransmitida"); }
    /** Meme pela ligação direta; false: ela não está de pé. */
    boolean meme(String f, String title) { if (!direct()) return false; run("meme", "f", f, "title", title); return true; }
    /** Placar pela ligação direta; false: ela não está de pé. */
    boolean state(String s) {
        if (!direct()) return false;
        run("state", "s", s);
        return true;
    }

    /** Botão da tela. */
    synchronized void finger(boolean down, long t) {
        if (down) {
            if (stuck) { stuck = false; ending = true; } else { ending = false; downAt = t; run("press", "on", true); }
        } else if (!ending && t - downAt < TAP) stuck = true;
        else run("press", "on", false);
    }
    /** Tecla ou botão do controle. */
    synchronized void press(boolean down) { stuck = false; run("press", "on", down); }

    /** A página caiu: o Android a fecha quando falta memória. A conversa acaba, e a partida segue pela sala. */
    void fell() { if (wire != null) inbox.add("{\"t\":\"caiu\"}"); }
    /** Chamado pela página, em outra thread. */
    void said(String json) { if (wire != null && inbox.size() < 500) inbox.add(json); }

    /** Lê o que a página disse; roda a cada quadro. */
    void poll() {
        for (String s; (s = inbox.poll()) != null; ) try {
            JSONObject m = new JSONObject(s);
            switch (m.getString("t")) {
                case "pronto": synchronized (this) { ok = m.getBoolean("ok"); if (ok) { tune(); peer(); } } break;
                case "send": net.send(m.getJSONObject("m")); break;
                case "caiu": synchronized (this) { ok = on = hear = stuck = false; mode = "off"; how = trial = ""; meter = 0; text = "A voz parou: faltou memória no aparelho. A partida continua."; } break;
                case "state": { long[] v = Sync.unpack(m.getString("s")); if (v != null) states.add(v); break; }
                case "conf": mode = m.getString("mode"); if (mode.equals("off")) { stuck = false; meter = 0; } break;
                case "link": how = m.getString("how"); text = m.getString("text"); break;
                case "addr": shown = m.getBoolean("shown"); break;
                case "other": { int f = m.optInt("f"); other = f > 0 && f < FILTERS.length ? f : 0; break; }
                case "who": { int f = m.optInt("f"); who.put(m.getInt("n"), new int[] {m.getBoolean("on") ? 1 : 0, f > 0 && f < FILTERS.length ? f : 0}); break; }
                case "trial": trial = m.getString("how"); break;
                case "mic": mic = m.optString("text"); break;
                case "meter": meter = Math.max(0, Math.min(1, (m.getInt("db") - LOW) / (float) (HIGH - LOW))); break;
                case "talk": on = m.getBoolean("on"); break;
                case "hear": hear = m.getBoolean("on"); break;
                case "files": news.add(m); break;
                case "log": host.log("VOZ " + m.optString("s")); break;
                default:
            }
        } catch (JSONException e) { host.log("ERRO voz " + s); }
    }
}
