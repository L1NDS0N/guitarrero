package br.guitarrero;

import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/** Sala na mesma Wi-Fi: o beacon UDP do anfitrião e a escuta de quem procura. Sem Android aqui; o que o sistema dá entra por {@link Wifi}. */
final class Lan {
    static int PORT = 47862;                                // porta do beacon, sempre a mesma no aparelho; só os testes, que correm lado a lado, trocam
    static final int SEEN_MS = 3000;                        // sala vista há mais tempo que isto some da lista

    private static final int MAX_SEEN = 32;                 // anúncios falsos não enchem a memória

    /** Endereço da própria rede: a sala não atende nem procura gente de fora dela. */
    static boolean near(InetAddress a) {
        byte[] b = a.getAddress();
        return a.isLoopbackAddress() || a.isSiteLocalAddress() || a.isLinkLocalAddress() || b.length == 16 && (b[0] & 0xfe) == 0xfc;
    }

    /** O que só o Android sabe: o endereço da Wi-Fi e o MulticastLock (vários aparelhos descartam broadcast sem ele). */
    interface Wifi {
        String ip();                                        // null: sem Wi-Fi
        void lock(boolean on);
    }

    /** Uma sala vista na rede. */
    static final class Seen {
        String room, name, phase, ip, with = "", title = "";     // with: a outra pessoa; title: a música da vez
        int port, players, size = 2, seats = -1;            // seats: quantos assistem; -1: plateia fechada, ou aplicativo antigo
        long at;
        boolean open() { return players < size && ("sala".equals(phase) || "torneio".equals(phase)); }
        /** Torneio entre amigos: "torneio" enquanto espera gente, "chave" depois da largada. */
        boolean cup() { return "torneio".equals(phase) || "chave".equals(phase); }
        /** Em jogo, com lugar na plateia. */
        boolean stage() { return seats >= 0 && !open() && !cup(); }
    }

    static byte[] beacon(String room, String name, int port, int players, int size, String phase) { return beacon(room, name, port, players, size, phase, null, "", 0); }
    /** with null: sem plateia. O anúncio cabe nos 512 bytes que o aplicativo antigo lê; se não couber, vai sem o nome da música. */
    static byte[] beacon(String room, String name, int port, int players, int size, String phase, String with, String title, int seats) {
        try {
            JSONObject o = new JSONObject().put("g", "guitarrero").put("v", 1).put("room", room).put("name", name).put("port", port).put("players", players).put("size", size).put("phase", phase);
            if (with != null) o.put("with", with).put("title", title).put("seats", seats);
            byte[] b = o.toString().getBytes(StandardCharsets.UTF_8);
            return b.length <= 512 ? b : o.put("title", "").toString().getBytes(StandardCharsets.UTF_8);
        } catch (JSONException e) { throw new IllegalArgumentException(e); }
    }

    /** Null para o que não é beacon do jogo. */
    static Seen parse(byte[] d, int len, String ip, long now) {
        try {
            JSONObject o = new JSONObject(new String(d, 0, len, StandardCharsets.UTF_8));
            if (!"guitarrero".equals(o.optString("g")) || o.optInt("v") != 1) return null;
            Seen s = new Seen();
            s.room = o.getString("room"); s.name = o.optString("name"); s.phase = o.optString("phase"); s.port = o.getInt("port"); s.players = o.optInt("players"); s.size = o.optInt("size", 2);
            if (!s.room.matches("[A-Z]{4}") || !nick(s.name) || s.port < 1024 || s.port > 65535 || s.players < 1 || s.players > s.size || s.size < 2 || s.size > (s.cup() ? LanCup.MAX : ROOM)) return null;
            if (in(o, "seats", 0, Crowd.SEATS) && (o.optString("with").isEmpty() || nick(o.optString("with"))) && o.optString("title").length() <= 60 && !o.optString("title").matches(".*\\p{C}.*")) {
                s.seats = o.optInt("seats"); s.with = o.optString("with"); s.title = o.optString("title");
            }
            s.ip = ip; s.at = now;
            return s;
        } catch (JSONException e) { return null; }
    }

    /** 255.255.255.255 e o broadcast de cada rede em que o aparelho está. */
    static List<InetAddress> broadcasts() {
        List<InetAddress> l = new ArrayList<>();
        try { l.add(InetAddress.getByName("255.255.255.255")); } catch (IOException e) { throw new IllegalStateException(e); }
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InterfaceAddress a : n.getInterfaceAddresses()) if (a.getBroadcast() != null && !l.contains(a.getBroadcast())) l.add(a.getBroadcast());
            }
        } catch (IOException e) { /* fica com o geral */ }
        return l;
    }

    /** Primeiro endereço IPv4 de rede local do aparelho, ou null. */
    static String localIp() {
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) if (a.getAddress().length == 4 && a.isSiteLocalAddress()) return a.getHostAddress();
            }
        } catch (IOException e) { /* sem rede */ }
        return null;
    }

    /** Escuta beacons na porta; {@link #rooms} dá as salas vistas nos últimos 3 s. */
    static final class Finder {
        private final Map<String, Seen> seen = new LinkedHashMap<>();
        private final DatagramSocket socket;
        private volatile boolean on = true;

        Finder(int port) throws IOException {
            socket = new DatagramSocket(null);
            try {
                socket.setReuseAddress(true);
                socket.bind(new InetSocketAddress(port));
            } catch (IOException e) { socket.close(); throw e; }
            Thread t = new Thread(this::run, "lan-busca");
            t.setDaemon(true);
            t.start();
        }

        private void run() {
            byte[] b = new byte[512];
            while (on) {
                try {
                    DatagramPacket p = new DatagramPacket(b, b.length);
                    socket.receive(p);
                    Seen s = parse(b, p.getLength(), p.getAddress().getHostAddress(), System.currentTimeMillis());
                    if (s == null || !near(p.getAddress())) continue;
                    synchronized (this) {
                        rooms();                            // solta as vencidas antes de contar
                        if (seen.size() < MAX_SEEN || seen.containsKey(s.ip + ":" + s.port)) seen.put(s.ip + ":" + s.port, s);
                    }
                } catch (IOException e) {
                    if (!on) return;
                    try { Thread.sleep(100); } catch (InterruptedException i) { return; }
                }
            }
        }

        synchronized List<Seen> rooms() {
            long now = System.currentTimeMillis();
            for (java.util.Iterator<Seen> i = seen.values().iterator(); i.hasNext(); ) if (now - i.next().at > SEEN_MS) i.remove();
            return new ArrayList<>(seen.values());
        }

        void close() { on = false; socket.close(); }
    }

    private static boolean nick(String s) { return s.length() >= 2 && s.length() <= Names.MAX && s.matches("[\\p{L}\\p{N} ._-]+"); }
    static boolean in(JSONObject o, String k, long a, long b) {
        Object v = o.opt(k);
        double d = v instanceof Number ? ((Number) v).doubleValue() : Double.NaN;
        return d == Math.rint(d) && d >= a && d <= b;
    }
    private static boolean word(JSONObject o, String k, String all) { String s = o.optString(k); return !s.isEmpty() && (" " + all + " ").contains(" " + s + " "); }
    private static boolean lanes(JSONObject o) { return in(o, "lanes", 2, 6); }

    /** Ficha que não estraga a tela: a do Estúdio, inteira; a do jogo, só a id. */
    private static boolean card(JSONObject c) { return c != null && c.optString("id").matches("[\\w-]{1,80}") && (Card.own(c) ? Card.clean(c, false) != null : c.length() == 1); }

    /** Instrumento de cada um; quem é de antes disso não manda. */
    private static boolean part(JSONObject m) { return !m.has("part") || word(m, "part", "guitarra baixo bateria teclado voz"); }
    private static boolean crew(org.json.JSONArray p) {
        if (p == null || p.length() < 1 || p.length() > 2) return false;
        for (int i = 0; i < p.length(); i++) { JSONObject q = p.optJSONObject(i); if (q == null || !nick(q.optString("name")) || !in(q, "diff", 0, 3) || !part(q) || !(q.opt("online") instanceof Boolean)) return false; }
        return true;
    }
    private static boolean score(Object v) { return v instanceof Number && ((Number) v).doubleValue() >= 0 && ((Number) v).doubleValue() <= 1e12; }
    /** A mensagem inteira do torneio: tudo o que Cup e CupScreen vão ler. */
    private static boolean cup(JSONObject m) {
        org.json.JSONArray p = m.optJSONArray("people"), rs = m.optJSONArray("rounds");
        if (p == null || rs == null || p.length() < 1 || p.length() > LanCup.MAX || rs.length() > 4 || !m.optString("code").matches("[A-Z]{4}") || !word(m, "phase", "aberto jogando fim") || !in(m, "diff", 0, 3) || !lanes(m)
            || !in(m, "max", 2, LanCup.MAX) || !in(m, "you", -1, p.length() - 1) || !in(m, "boss", 0, p.length() - 1) || !in(m, "now", 0, 1L << 52) || !in(m, "next", 0, 1L << 52) || m.optString("song").length() > 80 || m.optString("key").length() > 40) return false;
        for (int i = 0; i < p.length(); i++) {
            JSONObject q = p.optJSONObject(i);
            if (q == null || !nick(q.optString("name")) || !in(q, "place", 0, 16) || !(q.opt("on") instanceof Boolean) || !(q.opt("out") instanceof Boolean)) return false;
        }
        if ((rs.length() == 0) != m.optString("phase").equals("aberto")) return false;
        for (int r = 0, n = 0; r < rs.length(); r++) {
            org.json.JSONArray l = rs.optJSONArray(r);
            if (l == null || (r == 0 ? Integer.bitCount(l.length()) != 1 || l.length() > 8 : l.length() * 2 != n)) return false;
            n = l.length();
            for (int i = 0; i < n; i++) {
                JSONObject x = l.optJSONObject(i);
                if (x == null || !in(x, "a", 0, p.length() - 1) || !x.isNull("b") && !in(x, "b", 0, p.length() - 1) || !x.isNull("w") && !in(x, "w", 0, p.length() - 1) || !(x.opt("on") instanceof Boolean)) return false;
                org.json.JSONArray s = x.optJSONArray("s");
                if (!x.isNull("s") && (s == null || s.length() != 2 || !score(s.opt(0)) || !score(s.opt(1)))) return false;
            }
        }
        return true;
    }
    private static boolean live(org.json.JSONArray s) {
        if (s == null || s.length() > 8) return false;
        for (int i = 0; i < s.length(); i++) {
            if (s.isNull(i)) continue;
            org.json.JSONArray two = s.optJSONArray(i);
            if (two == null || two.length() != 2) return false;
            for (int k = 0; k < 2; k++) {
                org.json.JSONArray v = two.optJSONArray(k);
                if (two.isNull(k)) continue;
                if (v == null || v.length() != 4) return false;
                for (int j = 0; j < 4; j++) if (!score(v.opt(j))) return false;
            }
        }
        return true;
    }
    static final int ROOM = 8;                              // mais gente que isso não cabe numa sala
    private static boolean sizes(org.json.JSONArray a) {
        if (a == null || a.length() > 5) return false;
        for (int i = 0; i < a.length(); i++) if (a.optInt(i) < 2 || a.optInt(i) > ROOM) return false;
        return true;
    }
    /** Quem está na partida, em sala com mais de duas pessoas. */
    private static boolean cast(JSONObject m) {
        org.json.JSONArray p = m.optJSONArray("players");
        if (p == null || p.length() < 3 || p.length() > ROOM || !in(m, "you", 0, p.length() - 1)) return false;
        for (int i = 0; i < p.length(); i++) if (p.optJSONObject(i) == null || !nick(p.optJSONObject(i).optString("name"))) return false;
        return true;
    }

    /** O anfitrião é o aparelho de outra pessoa, não o nosso servidor: mensagem fora do combinado não chega às telas. */
    static boolean sane(JSONObject m, JSONObject room, double now) {
        switch (m.optString("t")) {
            case "cup": return cup(m);
            case "cup-live": return live(m.optJSONArray("s"));
            case "room": {
                boolean cup = m.optBoolean("cup");
                org.json.JSONArray p = m.optJSONArray("players");
                if (p == null || p.length() < 1 || p.length() > (m.has("size") ? m.optInt("size") : 2) || m.has("size") && !in(m, "size", 2, ROOM) || m.has("sizes") && !sizes(m.optJSONArray("sizes")) || !in(m, "you", 0, p.length() - 1) || !m.optString("room").matches(cup ? "[A-Z]{4}\\*\\d-\\d" : "[A-Z]{4}") || cup && p.length() != 2
                    || !word(m, "phase", "sala carregando tocando") || !word(m, "mode", "dupla duelo") || m.has("arrows") && !word(m, "arrows", "cada com sem") || m.has("hear") && !(m.opt("hear") instanceof Boolean) || m.has("hands") && !word(m, "hands", "cada dedos mao") || !lanes(m) || m.optString("song").length() > 80 || m.has("same") && !(m.opt("same") instanceof Boolean)) return false;
                org.json.JSONArray l = m.optJSONArray("list");
                if (l == null ? m.has("list") : l.length() < 1 || l.length() > Card.LIST || !in(m, "pos", 0, l.length() - 1)) return false;
                for (int i = 0; l != null && i < l.length(); i++) if (!card(l.optJSONObject(i))) return false;
                for (int i = 0; i < p.length(); i++) {
                    JSONObject q = p.optJSONObject(i);
                    if (q == null || !nick(q.optString("name")) || !in(q, "diff", 0, 3) || q.has("n") && !in(q, "n", 0, 1 << 30) || q.has("lag") && !in(q, "lag", 0, 1000) || !(q.opt("ready") instanceof Boolean) || !(q.opt("online") instanceof Boolean) || !part(q)) return false;
                    if (q.has("way") && !q.isNull("way") && !word(q, "way", "toque manche outro mao")) return false;
                    if (q.has("total") && !in(q, "total", 0, 100000000000000L) || q.has("have") && (q.optJSONArray("have") == null || q.optJSONArray("have").length() > Card.LIST)) return false;
                }
                return true;
            }
            case "stands": return in(m, "n", 0, 100) && m.opt("open") instanceof Boolean && m.opt("on") instanceof Boolean && in(m, "next", 0, Crowd.MOST) && (!m.has("view") || m.opt("view") instanceof Boolean);
            case "seat": {
                if (!word(m, "phase", "sala carregando tocando") || !word(m, "mode", "dupla duelo") || !lanes(m) || !in(m, "n", 0, 100) || !card(m.optJSONObject("song"))
                    || m.has("at") && !(Math.abs(m.optDouble("at") - now) < 1e6) || !m.has("at") && m.optString("phase").equals("tocando")) return false;
                return crew(m.optJSONArray("players"));
            }
            case "tape": return Crowd.tape(m);
            case "cheer": return Crowd.cheer(m);
            case "final": {
                org.json.JSONArray p = m.optJSONArray("players");
                if (p == null || p.length() < 1 || p.length() > 2 || !word(m, "mode", "dupla duelo") || !m.isNull("win") && !in(m, "win", 0, p.length() - 1)) return false;
                for (int i = 0; i < p.length(); i++) if (p.optJSONObject(i) == null || !nick(p.optJSONObject(i).optString("name")) || !in(p.optJSONObject(i), "score", 0, 1000000000000L) || !p.optJSONObject(i).isNull("pct") && !in(p.optJSONObject(i), "pct", 0, 100)) return false;
                return true;
            }
            case "out": return m.optString("why").length() <= 20;
            case "suggest": return nick(m.optString("name")) && card(m.optJSONObject("song"));
            case "turma": return Scores.good(m.optJSONArray("l"), Scores.today());
            case "load": return room != null && (!m.has("hear") || m.opt("hear") instanceof Boolean) && room.optJSONArray("players").length() > 1 && (room.optJSONArray("players").length() == 2 || cast(m)) && in(m, "diff", 0, 3) && lanes(m) && word(m, "mode", "dupla duelo") && (!m.has("arrows") || word(m, "arrows", "cada com sem")) && (!m.has("hands") || word(m, "hands", "cada dedos mao")) && part(m);
            case "go": return m.opt("at") instanceof Number && Math.abs(m.optDouble("at") - now) < 30000;
            case "state": return in(m, "score", 0, 1000000000000L) && in(m, "mult", 1, 1 << 20) && in(m, "rock", 0, 1000) && (!m.has("team") || in(m, "team", 0, 1000))
                && (!m.has("n") || in(m, "n", 0, 1000000)) && (!m.has("at") || in(m, "at", -10000, 10000000));
            case "ice": return m.opt("turn") == Boolean.FALSE && m.optJSONArray("servers") != null && m.optJSONArray("servers").length() == 0;     // ninguém manda a voz para outro endereço
            case "rtc": return Signal.clean(m) != null && (!m.has("from") || in(m, "from", 0, 1 << 30));
            case "team": return in(m, "rock", 0, 1000);
            case "papo-on": return in(m, "others", 0, 7);
            case "papo": return m.has("err") ? m.optString("text").length() <= 160 : in(m, "n", 1, 1 << 30) && nick(m.optString("name")) && !m.optString("text").isEmpty() && Papo.clean(m.optString("text")).equals(m.optString("text"));
            case "papo-reported": return nick(m.optString("name"));
            case "crowd": {
                org.json.JSONArray l = m.optJSONArray("list");
                if (l == null || l.length() < 3 || l.length() > ROOM || m.has("team") && !in(m, "team", 0, 1000)) return false;
                for (int i = 0; i < l.length(); i++) {
                    org.json.JSONArray q = l.optJSONArray(i);
                    if (q == null || q.length() != 4 || !(q.opt(0) instanceof Number) || q.optLong(0) < 0 || q.optLong(0) > 1000000000000L || q.optLong(1) < 1 || q.optLong(1) > 1 << 20 || q.optInt(2, -1) < 0 || q.optInt(2) > 1000 || q.optInt(3, -1) < 0 || q.optInt(3) > 4) return false;
                }
                return true;
            }
            case "hurt": case "aimed": return word(m, "power", "breu corda susto") && (!m.has("name") || nick(m.optString("name")));
            case "meme": return nick(m.optString("name")) && Memes.clean(m, "") != null;
            case "left": return nick(m.optString("name"));
            case "err": return m.has("code") && m.optString("text").length() <= 160;
            case "result": {
                org.json.JSONArray p = m.optJSONArray("players");
                if (room == null || p == null || p.length() < 1 || p.length() > ROOM || !in(m, "you", 0, p.length() - 1) || !word(m, "mode", "dupla duelo") || !in(m, "team", 0, 8000000000000L)) return false;
                for (int i = 0; i < p.length(); i++) {
                    JSONObject q = p.optJSONObject(i);
                    if (q == null || !nick(q.optString("name")) || !in(q, "score", 0, 1000000000000L) || !part(q) || (p.length() > 2 || q.has("place")) && !in(q, "place", 1, ROOM)) return false;
                    for (String k : new String[] {"hits", "best", "pct"}) if (!q.isNull(k) && !in(q, k, 0, 100000)) return false;
                }
                return true;
            }
            case "lost": case "back": return true;          // estas são do próprio aparelho
            default: return false;
        }
    }

    private Lan() { }
}
