package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** "Tocar com gestos": a conversa com a página que lê a câmera (android/mao/mao.js) e a hora de ligá-la e de soltá-la. */
final class Hand {
    static final int AWAY = 0, FULL = 1, SMALL = 2;
    /** O quadrinho na partida: x, y, largura e altura, fora da esteira. Deitado, entre o medalhão e a botija; em pé, embaixo da letra e dos recados. */
    static float[] frame(boolean up) { return up ? new float[] {6, 262, 118, 66} : new float[] {6, 129, 150, 84}; }
    private static final int BRIDGE = 8, IDLE = 60000;      // ms que um aviso leva da página até aqui; tempo sem uso até soltar a câmera
    interface Wire { void run(String json); void show(int how); void close(); }

    private final Game.Host host;
    private final Runnable star;
    private Wire wire;
    private String first;                                   // pedido feito antes de a página abrir
    private boolean loaded;
    private int turn, shown;
    private long used;
    final boolean able;                                     // este aparelho tem câmera e Android para isto
    volatile boolean on, adjusting;
    volatile boolean signs;                                 // o jeito de tocar: letras de Libras ou, sem isto, pinça
    private int fix, known, next;                           // known: pistas das letras que a pessoa já sabe; next: o sinal que o quadrinho mostra
    volatile Air air;                                       // a partida de agora; null: a câmera ainda não está pronta
    volatile float at;                                      // ligando: quanto já baixou, o que está fazendo e por que não deu
    volatile String text = "", why;

    Hand(Game.Host host, Runnable star) {
        this.host = host; this.star = star;
        able = host.camera();
        String[] was = host.load("mao", "0 0").split(" ");
        on = able && was[0].equals("1"); fix = Integer.parseInt(was[1]);
        if (was.length > 3) { signs = was[2].equals("libras"); known = Integer.parseInt(was[3]); }      // antes de Libras eram só dois
    }
    private void save() { host.save("mao", (on ? "1 " : "0 ") + fix + " " + mode() + " " + known); }
    private String mode() { return signs ? "libras" : "pinca"; }
    String name() { return !on ? "Tocar com gestos" : signs ? "Gestos: Libras" : "Gestos: pinça"; }
    synchronized int[] known() {
        int[] out = new int[Integer.bitCount(known)];
        for (int l = 0, i = 0; l < Libras.KEYS.length; l++) if ((known >> l & 1) != 0) out[i++] = l;
        return out;
    }
    /** Libras sem letras que bastem: primeiro a escolinha. */
    boolean green() { return signs && known().length < Libras.ENOUGH; }
    private static double clock() { return System.nanoTime() / 1e6; }

    private void ask(Object... kv) {
        if (wire == null) { loaded = false; shown = AWAY; wire = host.hand(this); }
        String s = Online.msg("", kv).toString();
        if (loaded) wire.run(s); else first = s;
    }
    /** A tela de ligar e experimentar. */
    synchronized void adjust(int lanes) { adjusting = true; air = null; ask("k", "abrir", "lanes", lanes, "fix", fix, "offset", Integer.parseInt(host.load("offset", "0")), "on", on, "mode", mode(), "known", new JSONArray(list(known()))); }
    private static java.util.List<Integer> list(int[] a) { java.util.List<Integer> l = new java.util.ArrayList<>(); for (int x : a) l.add(x); return l; }
    /** Prepara a partida: quando air aparece, a câmera está lendo. Se não der, sai why. */
    synchronized void play(int lanes, boolean signs) { air = null; why = null; at = next = 0; text = "Ligando a câmera..."; ask("k", "tocar", "n", ++turn, "lanes", lanes, "fix", fix, "mode", signs ? "libras" : "pinca"); }
    /** O sinal que vem aí, em pistas. */
    synchronized void next(int mask) { if (mask != next && air != null) ask("k", "vez", "mask", next = mask); }
    /** Fim da partida: a câmera fica ligada, para a próxima começar logo. */
    synchronized void stop() { turn++; air = null; if (wire != null) ask("k", "parar"); }
    synchronized void back() { if (loaded) ask("k", "voltar"); else close(); }
    /** Solta a câmera e fecha a página. */
    synchronized void close() {
        turn++; used = 0; adjusting = false;
        if (wire == null) return;
        if (loaded) ask("k", "fechar");
        wire.close(); wire = null; first = null; loaded = false;
        air = null; why = "A câmera foi desligada.";
    }

    /** A cada quadro. play: tocando com a mão agora; busy: abrindo a música; keep: numa tela em que a câmera pode esperar ligada. */
    synchronized void step(long t, boolean play, boolean busy, boolean keep) {
        if (wire == null) return;
        if (play || busy || adjusting || used == 0) used = t;
        if (!adjusting && (!keep || t - used > IDLE)) { close(); return; }
        int how = adjusting ? FULL : play ? SMALL : AWAY;
        if (how != shown) wire.show(shown = how);
    }

    /** Chamado pela página, noutra thread. */
    void said(String s) {
        double now = clock();
        boolean light = false;
        synchronized (this) {
            if (wire == null) return;
            try {
                JSONObject m = new JSONObject(s);
                switch (m.getString("k")) {
                    case "pronto": loaded = true; if (first != null) wire.run(first); first = null; break;
                    case "salvar": if (adjusting) on = m.getBoolean("on"); fix = m.getInt("fix"); save(); break;
                    case "modo": signs = m.getString("mode").equals("libras"); save(); break;
                    case "aprendeu":
                        JSONArray l = m.getJSONArray("known");
                        known = 0;
                        for (int i = 0; i < l.length(); i++) known |= 1 << l.getInt(i) & 63;
                        save(); break;
                    case "sair": adjusting = false; break;
                    case "anda": at = (float) m.getDouble("v"); text = m.getString("text"); break;
                    case "aberta":
                        if (m.getInt("n") != turn) break;   // resposta a um pedido que já passou
                        if (m.getBoolean("ok")) air = new Air(m.getDouble("lag") + BRIDGE, m.getDouble("fix")); else why = m.getString("why");
                        break;
                    case "e": if (air != null) air.put(now - m.getDouble("age"), m.getInt("held")); break;
                    case "star": light = air != null; break;
                    case "caiu": air = null; break;
                    default:
                }
            } catch (JSONException e) { host.log("ERRO mão " + s); }
        }
        if (light) star.run();
    }
    static int[] read(Air a) { return a.read(clock()); }
}
