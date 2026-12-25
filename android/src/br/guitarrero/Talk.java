package br.guitarrero;

import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;
import org.json.JSONException;
import org.json.JSONObject;

/** Voz e ligação direta da sala: guarda os ajustes e conversa com web/js/rtc.js, que roda no WebView do sistema (WebVoice). */
final class Talk {
    interface Wire { void run(String json); void close(); }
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
    private int you = -1;
    volatile boolean ok;                                    // o WebView serve para isto
    volatile boolean on, hear;                              // falando daqui; a outra pessoa falando
    volatile String mode = "off";
    private String how = "";
    String want = "", ask = "";                             // modo pedido, à espera do sim, e o aviso a mostrar
    String text = "", mic = "";
    float meter;
    int level, volume;
    boolean mute, lower, clean;
    Files files;
    final Queue<JSONObject> news = new ConcurrentLinkedQueue<>();    // do envio de músicas
    boolean relay, lan;                                     // com retransmissão ou na Wi-Fi, ninguém vê o endereço de ninguém
    private boolean sharing;
    boolean served;                                         // quem cuida da sala sabe ligar os dois
    private boolean stuck, ending;
    private long downAt;

    Talk(Game.Host host, Out net) {
        this.host = host; this.net = net;
        level = Math.max(LOW, Math.min(HIGH, Integer.parseInt(host.load("vlevel", "-45"))));
        volume = Math.max(0, Math.min(100, Integer.parseInt(host.load("vvol", "100"))));
        mute = host.load("vmute", "0").equals("1"); lower = host.load("vduck", "0").equals("1"); clean = host.load("vclean", "1").equals("1");
    }

    /** Na sala, com quem: 0 ou 1; -1: sozinho. */
    synchronized void room(int you) {
        if (wire == null) { inbox.clear(); wire = host.wire(this); }
        if (you == this.you) return;
        this.you = you;
        if (ok) peer();
    }
    private void peer() { run("peer", "you", you < 0 ? JSONObject.NULL : (Object) you); }
    /** Fecha tudo já, microfone inclusive. */
    synchronized void close() {
        Wire w = wire;
        run("drop");
        wire = null;
        you = -1; sharing = relay = lan = false; news.clear(); served = ok = on = hear = stuck = false; mode = "off"; how = want = ask = text = mic = ""; meter = 0;
        if (w != null) w.close();
    }

    void share(boolean on) { sharing = on; set("share", on); }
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
        tune();
    }
    private void tune() { set("level", level, "volume", volume / 100.0, "muted", mute, "clean", clean); }
    /** Ligar a voz aceita a ligação entre os aparelhos; na primeira vez, a página pede para avisar antes (ask). */
    void mode(String m) { mic = ask = ""; set("mode", m, "agreed", host.load("vseen", "0").equals("1")); }
    void agree(boolean yes) { if (yes) { host.save("vseen", "1"); mode(want); } ask = ""; }
    boolean called() { return how.equals("convite"); }
    void signal(JSONObject m) {
        if (m.optString("t").equals("ice")) { served = true; relay = m.optBoolean("turn"); lan = m.optBoolean("lan"); }
        run("signal", "m", m); }
    /** Placar pela ligação direta; false: ela não está de pé. */
    boolean state(String s) {
        if (!how.equals("direta") && !how.equals("retransmitida")) return false;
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

    /** Chamado pela página, em outra thread. */
    void said(String json) { if (wire != null && inbox.size() < 500) inbox.add(json); }

    /** Lê o que a página disse; roda a cada quadro. */
    void poll() {
        for (String s; (s = inbox.poll()) != null; ) try {
            JSONObject m = new JSONObject(s);
            switch (m.getString("t")) {
                case "pronto": synchronized (this) { ok = m.getBoolean("ok"); if (ok) { tune(); peer(); } } break;
                case "send": net.send(m.getJSONObject("m")); break;
                case "state": { long[] v = Sync.unpack(m.getString("s")); if (v != null) states.add(v); break; }
                case "conf": mode = m.getString("mode"); if (mode.equals("off")) { stuck = false; meter = 0; } break;
                case "link": how = m.getString("how"); text = m.getString("text"); break;
                case "ask": want = m.getString("mode"); ask = m.getString("text"); break;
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
