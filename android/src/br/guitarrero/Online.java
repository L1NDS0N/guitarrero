package br.guitarrero;

import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.LinkedBlockingQueue;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocket;
import org.json.JSONException;
import org.json.JSONObject;

/** Salas e ranking: WebSocket (RFC 6455) só com o que o Java traz. O jogo lê as mensagens de {@link #inbox} a cada quadro. */
final class Online {
    final Queue<JSONObject> inbox = new ConcurrentLinkedQueue<>();      // do servidor, mais {t: "lost"} e {t: "back"}
    final boolean local;
    private final URI uri;
    private final LinkedBlockingQueue<String> out = new LinkedBlockingQueue<>();
    private final SecureRandom rnd = new SecureRandom();
    private volatile boolean open;
    private volatile Link link;
    private final Sync.Clock clock = new Sync.Clock();
    private volatile String code;
    private String key, name = "";
    private long lostAt;
    volatile JSONObject watch;                              // o pedido que acompanha o torneio da semana, com a tela dele aberta ou uma tentativa em andamento
    volatile JSONObject me;                                 // quem é a pessoa na lista de quem joga pela internet (PalsScreen): vai antes de tudo, a cada conexão
    volatile JSONObject cup;                                // o pedido que devolve o lugar no torneio entre amigos, depois de uma queda

    Online(String url) {
        uri = URI.create(url.replaceFirst("^http", "ws"));
        local = uri.getHost().equals("127.0.0.1") || uri.getHost().equals("10.0.2.2");
    }

    boolean open() { return open; }
    /** Hora do servidor; hold: durante a partida, corrigida aos poucos. */
    double now(boolean hold) { return clock.now(here(), hold); }
    void ping() { send(msg("ping", "c", here())); }
    /** Já sabe a hora do servidor? Depois de uma queda, só quando ele responde. */
    boolean synced() { return clock.ready(); }
    private static double here() { return System.nanoTime() / 1e6; }

    static JSONObject msg(String t, Object... kv) {
        try {
            JSONObject o = new JSONObject().put("t", t);
            for (int i = 0; i < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]);
            return o;
        } catch (JSONException e) { throw new IllegalArgumentException(e); }
    }
    /** A mesma mensagem, com mais um campo. */
    static JSONObject with(JSONObject m, String k, Object v) { try { return m.put(k, v); } catch (JSONException e) { throw new IllegalArgumentException(e); } }
    void send(JSONObject m) { if (open) out.add(m.toString()); }
    /** Conecta se for preciso; a mensagem espera o servidor acordar. */
    synchronized void ask(JSONObject m) { out.add(m.toString()); connect(); }
    synchronized void enter(JSONObject m, String name) { leave(); this.name = name; ask(m); }
    /** A partida de torneio acabou: não há sala para onde voltar. */
    synchronized void over() { code = null; }
    synchronized void leave() { if (code != null) send(msg("leave")); code = null; }
    synchronized void connect() { if (link == null) { link = new Link(); link.start(); } }
    synchronized void close() { code = null; Link l = link; link = null; open = false; if (l != null) l.last(); }

    private synchronized void ended(Link l, boolean kicked) {
        if (l != link) return;
        link = null;
        open = false;
        if (lostAt == 0) lostAt = System.currentTimeMillis();
        boolean cups = cup != null || watch != null;                // no torneio, dá tempo de o servidor reiniciar
        if (code == null && !cups || kicked || System.currentTimeMillis() - lostAt > (cups ? 120000 : 20000)) {
            code = null; cup = null; watch = null; lostAt = 0; out.clear();
            inbox.add(msg("lost"));
            return;
        }
        out.clear();                                        // caiu no meio da sala: volta para o mesmo lugar
        link = new Link();
        link.wait = 1200;
        link.start();
    }

    private final class Link extends Thread {
        long wait;
        private volatile Socket s;
        private boolean kicked;
        Link() { super("rede"); setDaemon(true); }

        /** Só nas linhas da rede: fechar TLS ainda escreve, e na linha da interface o Android derruba o jogo por isso (#283). */
        private void shut() { try { if (s != null) s.close(); } catch (IOException e) { /* já estava fechado */ } interrupt(); }

        /** Fecha em outra linha, porque quem pede costuma ser a da interface, e depois de dar tempo ao que já estava na fila: "saí" precisa chegar, senão a outra pessoa espera à toa. */
        void last() {
            int more = out.isEmpty() ? 0 : 300;
            Thread t = new Thread(() -> { try { sleep(more); } catch (InterruptedException e) { /* fecha já */ } shut(); }, "rede-fim");
            t.setDaemon(true);
            t.start();
        }

        @Override public void run() {
            Thread w = null;
            try {
                if (wait > 0) sleep(wait);
                DataInputStream in = handshake();
                OutputStream o = s.getOutputStream();
                synchronized (Online.this) {
                    if (link != this) return;
                    JSONObject who = me;
                    if (who != null) frame(o, 1, who.toString().getBytes("UTF-8"));
                    if (code != null) { out.clear(); frame(o, 1, msg("join", "name", name, "room", code, "key", key).toString().getBytes("UTF-8")); }
                    open = true;
                    if (code == null) clock.clear();
                    for (JSONObject back : new JSONObject[] {cup, watch}) if (back != null) frame(o, 1, back.toString().getBytes("UTF-8"));
                }
                w = new Thread(() -> write(o), "rede-envio");
                w.setDaemon(true);
                w.start();
                read(in, o);
            } catch (IOException | InterruptedException | GeneralSecurityException e) {
                System.err.println("Guitarrero: rede: " + e);
            } finally {
                if (w != null) w.interrupt();
                shut();
                ended(this, kicked);
            }
        }

        private DataInputStream handshake() throws IOException, GeneralSecurityException {
            boolean tls = "wss".equals(uri.getScheme());
            String host = uri.getHost();
            int port = uri.getPort() > 0 ? uri.getPort() : tls ? 443 : 80;
            s = new Socket();
            s.connect(new InetSocketAddress(host, port), 15000);
            s.setSoTimeout(75000);                          // o Render gratuito leva até um minuto para acordar
            s.setTcpNoDelay(true);
            if (tls) {
                SSLSocket t = (SSLSocket) Net.ssl().createSocket(s, host, port, true);
                s = t;
                t.startHandshake();
                if (!HttpsURLConnection.getDefaultHostnameVerifier().verify(host, t.getSession())) throw new IOException("certificado de outro endereço");
            }
            byte[] k = new byte[16];
            rnd.nextBytes(k);
            String nonce = base64(k), path = uri.getRawPath() == null || uri.getRawPath().isEmpty() ? "/" : uri.getRawPath();
            s.getOutputStream().write(("GET " + path + " HTTP/1.1\r\nHost: " + host + (uri.getPort() > 0 ? ":" + port : "") + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: "
                + nonce + "\r\nSec-WebSocket-Version: 13\r\n\r\n").getBytes("US-ASCII"));
            DataInputStream in = new DataInputStream(new BufferedInputStream(s.getInputStream()));
            String first = line(in), accept = "";
            for (String l; !(l = line(in)).isEmpty(); ) if (l.toLowerCase(java.util.Locale.ROOT).startsWith("sec-websocket-accept:")) accept = l.substring(21).trim();
            String want = base64(MessageDigest.getInstance("SHA-1").digest((nonce + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes("US-ASCII")));
            if (!first.contains(" 101") || !accept.equals(want)) throw new IOException("servidor respondeu " + first);
            s.setSoTimeout(50000);                          // o servidor manda um ping a cada 20 s
            return in;
        }

        private void write(OutputStream o) {
            try {
                double next = here();
                for (int i = 0; ; ) {                       // seis pings para acertar o relógio e, na sala, mais um a cada 2 s
                    String m = out.poll((long) Math.max(0, next - here()), java.util.concurrent.TimeUnit.MILLISECONDS);
                    if (m != null) frame(o, 1, m.getBytes("UTF-8"));
                    if (here() < next) continue;
                    next = here() + (++i < 6 ? 150 : 2000);
                    if (i <= 6 || code != null || cup != null) frame(o, 1, msg("ping", "c", here()).toString().getBytes("UTF-8"));
                }
            } catch (IOException e) { shut(); } catch (InterruptedException e) { /* conexão encerrada */ }
        }

        private void read(DataInputStream in, OutputStream o) throws IOException {
            for (;;) {
                int b0 = in.readUnsignedByte(), len = in.readUnsignedByte();
                if (len == 126) len = in.readUnsignedShort();
                else if (len > 126) throw new IOException("quadro grande demais");
                byte[] d = new byte[len];
                in.readFully(d);
                int op = b0 & 15;
                if (op == 9) frame(o, 10, d);
                else if (op == 8) { kicked = len >= 2 && ((d[0] & 255) << 8 | d[1] & 255) >= 4000; return; }
                else if (op == 1) try { got(new JSONObject(new String(d, "UTF-8"))); } catch (JSONException e) { throw new IOException(e); }
            }
        }

        private void got(JSONObject m) throws JSONException {
            String t = m.getString("t");
            if (t.equals("pong")) {
                clock.add(m.getDouble("c"), m.getDouble("s"), here());
                return;
            }
            synchronized (Online.this) {
                if (t.equals("room")) {
                    if (lostAt != 0) { lostAt = 0; inbox.add(msg("back")); }
                    code = m.getString("room"); key = m.getString("key");
                }
                if (t.equals("cup") || t.equals("week")) lostAt = 0;
                if (t.equals("err") && m.getString("code").equals("sala")) code = null;
            }
            if (inbox.size() > 500) throw new JSONException("mensagens demais");
            inbox.add(m);
        }
    }

    private void frame(OutputStream o, int op, byte[] d) throws IOException {
        byte[] mask = new byte[4], f = new byte[d.length + (d.length < 126 ? 6 : 8)];
        rnd.nextBytes(mask);
        int p = 0;
        f[p++] = (byte) (0x80 | op);
        if (d.length < 126) f[p++] = (byte) (0x80 | d.length);
        else { f[p++] = (byte) (0x80 | 126); f[p++] = (byte) (d.length >> 8); f[p++] = (byte) d.length; }
        for (byte b : mask) f[p++] = b;
        for (int i = 0; i < d.length; i++) f[p + i] = (byte) (d[i] ^ mask[i & 3]);
        synchronized (o) { o.write(f); o.flush(); }
    }

    private static String line(DataInputStream in) throws IOException {
        StringBuilder b = new StringBuilder();
        for (int c; (c = in.readUnsignedByte()) != '\n'; ) { if (c != '\r') b.append((char) c); if (b.length() > 4096) throw new IOException("cabeçalho grande demais"); }
        return b.toString();
    }
    static String base64(byte[] d) {                        // java.util.Base64 só existe a partir do Android 8
        String t = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < d.length; i += 3) {
            int v = (d[i] & 255) << 16 | (i + 1 < d.length ? (d[i + 1] & 255) << 8 : 0) | (i + 2 < d.length ? d[i + 2] & 255 : 0);
            b.append(t.charAt(v >> 18)).append(t.charAt(v >> 12 & 63)).append(i + 1 < d.length ? t.charAt(v >> 6 & 63) : '=').append(i + 2 < d.length ? t.charAt(v & 63) : '=');
        }
        return b.toString();
    }
}
