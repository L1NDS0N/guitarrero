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
    static final int PORT = 47862;                          // porta fixa do beacon
    static final int SEEN_MS = 3000;                        // sala vista há mais tempo que isto some da lista

    /** O que só o Android sabe: o endereço da Wi-Fi e o MulticastLock (vários aparelhos descartam broadcast sem ele). */
    interface Wifi {
        String ip();                                        // null: sem Wi-Fi
        void lock(boolean on);
    }

    /** Uma sala vista na rede. */
    static final class Seen {
        String room, name, phase, ip;
        int port, players;
        long at;
        boolean open() { return players < 2 && "sala".equals(phase); }
    }

    static byte[] beacon(String room, String name, int port, int players, String phase) {
        try {
            return new JSONObject().put("g", "guitarrero").put("v", 1).put("room", room).put("name", name).put("port", port)
                .put("players", players).put("phase", phase).toString().getBytes(StandardCharsets.UTF_8);
        } catch (JSONException e) { throw new IllegalArgumentException(e); }
    }

    /** Null para o que não é beacon do jogo. */
    static Seen parse(byte[] d, int len, String ip, long now) {
        try {
            JSONObject o = new JSONObject(new String(d, 0, len, StandardCharsets.UTF_8));
            if (!"guitarrero".equals(o.optString("g")) || o.optInt("v") != 1) return null;
            Seen s = new Seen();
            s.room = o.getString("room"); s.name = o.optString("name"); s.phase = o.optString("phase"); s.port = o.getInt("port"); s.players = o.optInt("players");
            if (s.room.isEmpty() || s.port < 1 || s.port > 65535) return null;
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
            socket.setReuseAddress(true);
            socket.bind(new InetSocketAddress(port));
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
                    if (s != null) synchronized (this) { seen.put(s.ip + ":" + s.port, s); }
                } catch (IOException e) { if (!on) return; }
            }
        }

        synchronized List<Seen> rooms() {
            long now = System.currentTimeMillis();
            for (java.util.Iterator<Seen> i = seen.values().iterator(); i.hasNext(); ) if (now - i.next().at > SEEN_MS) i.remove();
            return new ArrayList<>(seen.values());
        }

        void close() { on = false; socket.close(); }
    }

    private Lan() { }
}
