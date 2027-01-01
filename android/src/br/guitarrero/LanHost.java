package br.guitarrero;

import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Servidor de uma sala de duas pessoas, ou de um torneio entre amigos (LanCup), dentro do próprio aparelho: o protocolo de server/ em WebSocket, sem biblioteca.
 * Enquanto a sala existe, manda um beacon UDP por segundo para os outros aparelhos da Wi-Fi acharem. Partida daqui não vai para o ranking.
 */
final class LanHost {
    /** As músicas do app: o que a sala precisa saber para conferir o que chega. */
    interface Songs {
        String first();
        boolean has(String id);
        int length(String id);                              // ms
        default String title(String id) { return ""; }       // para a lista de salas em jogo
        int notes(String id, int diff, String part);
        boolean plays(String id, String part);              // tem notas deste instrumento
        default int melody(String id) { return 0; }         // trechos da melodia, para cantar
    }

    private static final String[] WORDS = ("FOGO SACI LOBO MULA LUAR BOTO IARA CUCA FOLE BODE GALO COCO XOTE ONCA TATU SAPO CIPO MATA RODA " +
        "CAJU PIPA REDE BICA VOVO LAJE JUCA ZECA CHAO POTE MITO GIBI CEIA TOCO FITA CORO SINO TREM").split(" ");
    static final int[] LANES = Rules.LANES;
    private static final String[] MODES = {"dupla", "duelo"}, POWERS = {"breu", "corda", "susto"};
    private static final String GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

    private static final int MAX_CONNS = 8, MAX_CUP = 24;   // duas pessoas, quem está voltando e uma folga, sem contar a plateia; num torneio, 16 e a plateia

    final Songs songs;
    final int grace;
    private final int beaconPort, loadMs, countdown;
    int rest = 20000;                                       // descanso entre as fases do torneio; menor nos testes
    private final List<InetAddress> targets;
    final SecureRandom rnd = new SecureRandom();
    final ScheduledThreadPoolExecutor clock = new ScheduledThreadPoolExecutor(1, r -> { Thread t = new Thread(r, "lan-relogio"); t.setDaemon(true); return t; });
    private final List<Conn> conns = new ArrayList<>();
    private ServerSocket server;
    private DatagramSocket udp;
    private volatile boolean on;
    private Room room;                                      // a sala de duas pessoas
    private final java.util.Map<String, Room> matches = new java.util.HashMap<>();      // as partidas do torneio
    private LanCup cup;

    LanHost(Songs songs) { this(songs, Lan.PORT, null, 20000, 60000, 3500); }
    /** Com tempos e destino do beacon à escolha, para os testes. */
    LanHost(Songs songs, int beaconPort, List<InetAddress> targets, int grace, int loadMs, int countdown) {
        this.songs = songs; this.beaconPort = beaconPort; this.targets = targets; this.grace = grace; this.loadMs = loadMs; this.countdown = countdown;
        clock.setRemoveOnCancelPolicy(true);
        clock.setRejectedExecutionHandler((r, e) -> { });    // a sala fechou no meio de uma queda: nada a agendar
    }

    static final class Player {
        String name, key, pic, part, way;                   // way: com o que toca agora
        List<String> wear = java.util.Collections.emptyList();      // adornos do rosto, só as chaves
        Conn conn;
        int diff = 1, n;                                    // n: o número dela na sala, que não muda quando alguém sai
        boolean ready, loaded;
        long score, combo, mult, rock, hits, best;
        boolean hasState;
        JSONObject result;
        java.util.Set<String> have = new java.util.HashSet<>();
        long total, asked;
        Boolean papo; final java.util.Set<Player> deaf = new java.util.HashSet<>(); long papoAt; int papos;      // chat da sala (LanPapo)
        int casts, letters, v = 1;                          // v: versão do protocolo de quem entrou
        long lastCast, joked;
        double swing;
        ScheduledFuture<?> gone;
        int lag;                                            // de quem canta: o atraso do microfone
        Boolean crowd;                                      // deixa assistirem; null: aplicativo antigo, que não sabe da plateia
        Crowd.Log log;
        boolean view;                                       // quer ver a esteira da outra pessoa
        final java.util.Map<Player, Integer> seen = new java.util.HashMap<>();      // até onde já recebeu dela
        int who;
        long told;
    }
    static final class Room {
        final LanPapo papo = new LanPapo();
        LanCup.Match cup;                                   // partida de torneio
        String code, phase = "sala", mode = "dupla";
        int lanes = 4, pos, size = 2, next;
        String arrows = "cada", hands = "cada";            // setas: cada pessoa com as suas Opções, todas com, ou todas sem; no celular: livre, só os polegares ou a mão na câmera
        boolean hear;                                       // a voz de quem canta vai para todos
        boolean same;                                       // mesma dificuldade: vale a de quem manda na sala
        List<JSONObject> list = new ArrayList<>();
        JSONObject now() { return list.get(pos); }
        String song() { return now().optString("id"); }
        final List<Player> players = new ArrayList<>();
        ScheduledFuture<?> timer;
        double team;
        long at;
        final List<Conn> seats = new ArrayList<>();         // quem assiste
        ScheduledFuture<?> pump, clap;
        int[] cheers = new int[Crowd.CHEERS.size()];       // reações que esperam a próxima conta
        final List<Player> left = new ArrayList<>();
        List<Player> cast = new ArrayList<>();              // o lugar de cada um no placar, mesmo se alguém sair
        long told;
    }
    static final String[] ARROWS = {"cada", "com", "sem"}, WAYS = {"toque", "manche", "outro", "mao"}, HANDS = {"cada", "dedos", "mao"};
    private static final int[] SIZES = {2, 3, 4, 6, 8};
    private static final int TOLD = 200;                    // de quantos em quantos ms sai o placar da turma
    /** Tamanhos que a sala pode ter agora: versão antiga só conhece sala de duas. */
    private static List<Integer> sizes(Room r) {
        List<Integer> l = new ArrayList<>();
        boolean all = true;
        for (Player p : r.players) all &= p.v > 2;
        for (int n : SIZES) if (n == 2 ? r.players.size() < 3 : n >= r.players.size() && all) l.add(n);
        return l;
    }

    /** Abre a porta e começa o beacon; devolve a porta TCP. */
    int start() throws IOException {
        server = new ServerSocket(0);
        udp = new DatagramSocket();
        udp.setBroadcast(true);
        on = true;
        Thread t = new Thread(this::accept, "lan-aceita");
        t.setDaemon(true);
        t.start();
        clock.scheduleWithFixedDelay(this::beat, 1000, 1000, TimeUnit.MILLISECONDS);
        clock.scheduleWithFixedDelay(() -> { synchronized (this) { if (cup != null && !cup.tick()) cup = null; } }, 1000, 1000, TimeUnit.MILLISECONDS);
        clock.scheduleWithFixedDelay(this::pings, 20, 20, TimeUnit.SECONDS);
        return server.getLocalPort();
    }
    int port() { return server.getLocalPort(); }

    void close() {
        on = false;
        try { if (server != null) server.close(); } catch (IOException e) { /* já fechado */ }
        if (udp != null) udp.close();
        List<Conn> all;
        synchronized (this) { all = new ArrayList<>(conns); if (room != null) { if (room.timer != null) room.timer.cancel(false); clear(room, "fim"); } }
        clock.shutdownNow();
        for (Conn c : all) c.close();                       // avisa quem ficou, em vez de deixar tentando voltar
    }

    /** Um beacon, se há sala; o relógio chama a cada segundo. */
    void beat() {
        byte[] b;
        synchronized (this) {
            if (room == null && cup == null || !on) return;
            Player first = room == null || room.players.isEmpty() ? null : room.players.get(0);
            b = cup != null ? cup.beacon(port()) : Lan.beacon(room.code, first == null ? "" : first.name, port(), room.players.size(), room.size, room.phase, open(room) ? room.players.size() > 1 ? room.players.get(1).name : "" : null,
                Card.own(room.now()) ? room.now().optString("title") : songs.title(room.song()), room.seats.size());
        }
        for (InetAddress a : targets != null ? targets : Lan.broadcasts()) {
            try { udp.send(new DatagramPacket(b, b.length, a, beaconPort)); } catch (IOException | RuntimeException e) { /* esta rede não deixa */ }
        }
    }

    private void pings() {
        List<Conn> all;
        synchronized (this) { all = new ArrayList<>(conns); }
        for (Conn c : all) c.write(9, new byte[0]);
    }

    private void accept() {
        while (on) {
            try {
                Socket s = server.accept();
                Conn c = new Conn(s);
                boolean ok;                                 // só gente da rede local, e poucas de cada vez
                synchronized (this) { ok = on && Lan.near(s.getInetAddress()) && conns.size() - (room == null ? 0 : room.seats.size()) < (cup == null ? MAX_CONNS : MAX_CUP) && conns.add(c); }
                if (!ok) { c.shut(); continue; }
                Thread t = new Thread(c::run, "lan-conexao");
                t.setDaemon(true);
                t.start();
            } catch (IOException e) {
                if (!on) return;
                try { Thread.sleep(100); } catch (InterruptedException i) { return; }      // sem descritores: não gira à toa
            }
        }
    }

    /* ---------------------------------------------- conexão WebSocket */

    final class Conn {
        final Socket s;
        /** Quem escreve é uma linha própria: um aparelho que parou de ler não pode travar a sala inteira. */
        private final ArrayBlockingQueue<byte[]> out = new ArrayBlockingQueue<>(64);
        private volatile boolean closing;
        private final Signal quota = new Signal();
        Room room;
        Player player;
        Room bench;                                         // sala a que assiste
        long cheered;                                       // a última reação
        final java.util.Map<Player, Integer> at = new java.util.HashMap<>();       // até onde recebeu a partida de cada pessoa
        int tries;
        List<String> wear = java.util.Collections.emptyList();
        LanCup.Person seat;                                 // o lugar no torneio
        long since;
        int count;

        Conn(Socket s) { this.s = s; }

        void shut() { try { s.close(); } catch (IOException e) { /* já estava fechado */ } }

        void run() {
            Thread w = null;
            try {
                s.setTcpNoDelay(true);
                s.setSoTimeout(10000);
                DataInputStream in = new DataInputStream(new BufferedInputStream(s.getInputStream()));
                handshake(in, s.getOutputStream());
                s.setSoTimeout(50000);                      // o anfitrião manda um ping a cada 20 s
                w = new Thread(this::drain, "lan-envio");
                w.setDaemon(true);
                w.start();
                read(in);
            } catch (IOException | NoSuchAlgorithmException e) {
                /* caiu ou falou errado: segue para o fim */
            } finally {
                synchronized (LanHost.this) { conns.remove(this); drop(this); if (cup != null) cup.drop(this); }
                if (w != null) {
                    if (closing) try { w.join(1000); } catch (InterruptedException e) { /* segue e fecha */ }     // dá tempo do aviso sair
                    w.interrupt();
                }
                shut();
            }
        }

        private void handshake(DataInputStream in, OutputStream out) throws IOException, NoSuchAlgorithmException {
            String key = null, first = line(in);
            int lines = 0;
            for (String l; !(l = line(in)).isEmpty(); ) if (++lines > 40) throw new IOException("cabeçalho grande demais");
            else if (l.toLowerCase(Locale.ROOT).startsWith("sec-websocket-key:")) key = l.substring(18).trim();
            if (key == null || !first.startsWith("GET ")) {
                out.write("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n".getBytes("US-ASCII"));
                throw new IOException("não é WebSocket");
            }
            String accept = Online.base64(MessageDigest.getInstance("SHA-1").digest((key + GUID).getBytes("US-ASCII")));
            out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n").getBytes("US-ASCII"));
            out.flush();
        }

        private void read(DataInputStream in) throws IOException {
            for (;;) {
                int b0 = in.readUnsignedByte(), b1 = in.readUnsignedByte(), len = b1 & 127, op = b0 & 15;
                if (len == 126) len = in.readUnsignedShort();
                else if (len == 127 || (b1 & 128) == 0) throw new IOException("quadro inválido");
                if (len > Signal.MAX) throw new IOException("quadro grande demais");
                byte[] mask = new byte[4], d = new byte[len];
                in.readFully(mask);
                in.readFully(d);
                long now = System.currentTimeMillis();      // ping também conta: resposta custa
                if (now - since > 1000) { since = now; count = 0; }
                if (++count > (bench != null ? Crowd.RATE : 40)) throw new IOException("mensagens demais");
                for (int i = 0; i < len; i++) d[i] ^= mask[i & 3];
                if (op == 8) return;
                if (op == 9) write(10, d);
                else if (op == 1) text(new String(d, "UTF-8"));
            }
        }

        private void text(String raw) throws IOException {
            long now = System.currentTimeMillis();
            JSONObject m;
            try { m = new JSONObject(raw); } catch (org.json.JSONException e) { throw new IOException("mensagem inválida"); }
            String t = m.optString("t");
            if (t.isEmpty()) throw new IOException("mensagem inválida");
            boolean rtc = t.equals("rtc");                  // só a sinalização da voz e a lista do bloco podem ser grandes
            if (!rtc && !t.equals("list") && raw.length() > 2048) throw new IOException("mensagem grande demais");
            JSONObject signal = null;
            if (rtc) {
                Room r = room;
                int mates = r == null || r.cup != null ? 0 : r.players.size() - 1;
                if (mates > 0 && quota.fits(raw.length(), now, mates)) signal = Signal.clean(m);
                if (signal == null) return;
                count--;                                    // tem cota própria: a de mensagens é da partida
                signal = Online.with(signal, "to", m.optInt("to", -1));
            }
            synchronized (LanHost.this) {
                try { receive(this, rtc ? signal : m, t, now); } catch (RuntimeException e) { err("erro", "A sala tropeçou. Tente de novo."); }
            }
        }

        /** Plateia: quem está lento espera a vez, em vez de encher a fila. */
        boolean free() { return out.remainingCapacity() > 32; }
        void send(JSONObject m) { write(1, utf8(m.toString())); }
        void err(String code, String text) { send(Online.msg("err", "code", code, "text", text)); }

        void write(int op, byte[] d) {
            byte[] f = new byte[d.length + (d.length < 126 ? 2 : 4)];
            int p = 0;
            f[p++] = (byte) (0x80 | op);
            if (d.length < 126) f[p++] = (byte) d.length;
            else { f[p++] = 126; f[p++] = (byte) (d.length >> 8); f[p++] = (byte) d.length; }
            System.arraycopy(d, 0, f, p, d.length);
            if (!out.offer(f)) shut();                      // não está lendo: cai
        }
        private void drain() {
            try {
                OutputStream o = s.getOutputStream();
                for (;;) {
                    byte[] f = out.take();
                    o.write(f);
                    if (out.isEmpty()) o.flush();
                    if (f.length > 0 && (f[0] & 15) == 8) return;
                }
            } catch (IOException | InterruptedException e) { /* caiu */ } finally { shut(); }
        }

        void close() {                                      // 4000: quem foi trocado não tenta voltar sozinho
            closing = true;
            write(8, new byte[] {(byte) (4000 >> 8), (byte) 4000});
        }
    }

    private static byte[] utf8(String s) { try { return s.getBytes("UTF-8"); } catch (IOException e) { throw new IllegalStateException(e); } }
    private static String line(DataInputStream in) throws IOException {
        StringBuilder b = new StringBuilder();
        for (int c; (c = in.readUnsignedByte()) != '\n'; ) { if (c != '\r') b.append((char) c); if (b.length() > 4096) throw new IOException("cabeçalho grande demais"); }
        return b.toString();
    }

    /* ---------------------------------------------- salas: o mesmo que server/rooms.js */

    private static String clean(String s) {
        return s == null ? "" : Names.clean(s);
    }
    static boolean in(JSONObject m, String k, long a, long b) {
        Object v = m.opt(k);
        if (!(v instanceof Number)) return false;
        double d = ((Number) v).doubleValue();
        return d == Math.rint(d) && d >= a && d <= b;
    }

    private void receive(Conn c, JSONObject m, String t, long now) {
        switch (t) {
            case "ping": c.send(Online.msg("pong", "c", m.opt("c"), "s", time())); return;
            case "create": case "join": {
                String name = clean(m.optString("name")), pic = Names.pic(m.optString("pic")) ? m.optString("pic") : null, part = m.optString("part");
                if (name.length() < 2) { c.err("nome", "O nome precisa ter de 2 a 20 letras."); return; }
                leave(c);
                c.wear = Names.wear(m.optJSONArray("wear"));
                int v = in(m, "v", 1, 1 << 20) ? m.optInt("v") : 1;       // 2: sabe de 3 trilhas
                if (t.equals("create")) create(c, name, pic, v, part);
                else join(c, name, m.optString("room"), m.optString("key"), pic, v, part);
                return;
            }
            case "leave": leave(c); return;
            case "watch": leave(c); watch(c, m.optString("room")); return;      // assistir: sem nome, só o código
            case "cup-new": case "cup-enter": {
                String name = clean(m.optString("name")), pic = Names.pic(m.optString("pic")) ? m.optString("pic") : null;
                if (name.length() < 2) { c.err("nome", "O nome precisa ter de 2 a 20 letras."); return; }
                if (t.equals("cup-new")) {
                    if (!c.s.getInetAddress().isLoopbackAddress() || cup != null || room != null) { c.err("torneio", "Só quem abriu a Wi-Fi cria o torneio."); return; }
                    cup = new LanCup(this, code(), songs.first(), rest);
                } else if (cup == null || !cup.code.equalsIgnoreCase(m.optString("code"))) { c.err("torneio-sumiu", "Não achei esse torneio. Confira as quatro letras."); return; }
                cup.enter(c, name, pic, m.optString("key"));
                return;
            }
            case "cup-out": if (cup != null) cup.out(c); return;
            case "cup-set": case "cup-go": case "cup-again": if (cup != null) cup.handle(c, m, t); return;
            case "top": case "begin": case "score": return;        // ranking não existe aqui
            default: if (c.room == null || c.room.cup != null || !c.room.papo.handle(c.room, c.player, m, t, now)) handle(c, m, t);
        }
    }

    private String code() { return WORDS[rnd.nextInt(WORDS.length)]; }

    private void create(Conn c, String name, String pic, int v, String part) {
        if (!c.s.getInetAddress().isLoopbackAddress()) { c.err("fora", "Só quem abriu a Wi-Fi cria a sala."); return; }
        if (room != null || cup != null) { c.err("cheio", "Esta Wi-Fi já tem uma sala aberta neste aparelho."); return; }
        room = new Room();
        room.code = code();
        room.list.add(card(Online.msg("song", "id", songs.first())));
        enter(room, c, name, pic, v, part);
    }

    private void join(Conn c, String name, String code, String key, String pic, int v, String part) {
        Room r = matches.containsKey(code) ? matches.get(code) : room;
        if (r == null || !r.code.equalsIgnoreCase(code)) { c.err("sala", "Não achei essa sala. Confira as quatro letras."); return; }
        Player old = null;
        if (!key.isEmpty()) for (Player p : r.players) if (p.key.equals(key)) old = p;
        if (old != null) {                                  // voltou depois de cair
            rejoin(r, c, old);
            return;
        }
        if (r.players.size() >= r.size) { c.err("cheia", r.size == 2 ? "Essa sala já tem duas pessoas." : "Essa sala já está cheia."); return; }
        if (!r.phase.equals("sala")) { c.err("tocando", "A música já começou. Espere terminar."); return; }
        if (r.size > 2 && v < 3) { c.err("versao", "Esta sala é para mais de duas pessoas. Atualize o jogo para entrar."); return; }
        enter(r, c, name, pic, v, part);
    }

    private static boolean three(Room r) { for (Player p : r.players) if (p.v < 2) return false; return true; }       // versão antiga não sabe desenhar 3 trilhas
    void rejoin(Room r, Conn c, Player old) {
        if (old.gone != null) old.gone.cancel(false);
        if (old.conn != null && old.conn != c) { old.conn.room = null; old.conn.player = null; old.conn.close(); }
        old.conn = c; c.room = r; c.player = old;
        update(r);
        count(r);
        if (r.cup != null && r.phase.equals("carregando") && !old.loaded) send(r, old);      // caiu antes de receber a partida
    }

    String key() {
        byte[] k = new byte[12];
        rnd.nextBytes(k);
        StringBuilder hex = new StringBuilder();
        for (byte b : k) hex.append(String.format("%02x", b));
        return hex.toString();
    }
    /** part: um instrumento, ou "auto": guitarra para quem abre a sala, e quem entra fica com o que tem menos gente, guitarra ou baixo. Sem ele, guitarra. */
    private void enter(Room r, Conn c, String name, String pic, int v, String part) {
        if (part.equals("auto")) { int low = 0; for (Player q : r.players) if (q.part.equals("baixo")) low++; part = low * 2 < r.players.size() ? "baixo" : "guitarra"; }
        seat(r, c, name, pic, key(), v, part);
        if (r.lanes == 3 && !three(r)) r.lanes = 4;
        update(r);
    }
    private Player seat(Room r, Conn c, String name, String pic, String key, int v, String part) {
        Player p = new Player();
        p.part = java.util.Arrays.asList(Studio.PARTS).contains(part) ? part : "guitarra";
        p.n = r.next++; p.name = name; p.pic = pic; p.key = key; p.conn = c; p.v = v;
        if (c != null) p.wear = c.wear;
        r.players.add(p);
        if (c != null) { c.room = r; c.player = p; }
        return p;
    }

    /** Partida de torneio: duelo que já começa carregando, sem sala de espera, sem voz e sem ligação direta. */
    Room match(String code, LanCup.Person[] who, String song, int diff, int lanes, LanCup.Match cup) {
        Room r = new Room();
        r.code = code; r.mode = "duelo"; r.lanes = lanes; r.cup = cup; r.hands = "dedos";      // torneio é sem a câmera
        r.list.add(card(Online.msg("song", "id", song)));
        matches.put(code, r);
        for (LanCup.Person q : who) {
            if (q.conn != null) leave(q.conn);
            Player p = seat(r, q.conn, q.name, q.pic, q.key, 2, "guitarra");
            p.diff = diff;
            if (q.conn == null) p.gone = clock.schedule(() -> { synchronized (this) { remove(r, p); } }, grace, TimeUnit.MILLISECONDS);
        }
        load(r);
        return r;
    }

    private void update(Room r) {
        if (r.same) for (Player p : r.players) p.diff = r.players.get(0).diff;
        show(r);
        for (int i = 0; i < r.players.size(); i++) {
            Player p = r.players.get(i);
            if (p.conn == null) continue;
            JSONArray ps = new JSONArray();
            for (Player q : r.players) ps.put(player(r, q));
            p.conn.send(Online.msg("room", "cup", r.cup != null, "room", r.code, "you", i, "key", p.key, "phase", r.phase, "song", r.song(), "list", new JSONArray(r.list), "pos", r.pos, "mode", r.mode, "lanes", r.lanes, "same", r.same, "three", three(r), "size", r.size, "arrows", r.arrows, "hands", r.hands, "hear", r.hear, "sizes", new JSONArray(sizes(r)), "players", ps));
        }
    }
    /** Relógio da sala: a hora do aparelho ao abrir e, daí em diante, só o tempo que passou. Acertar a hora do celular não dá salto. */
    private final long zero = System.currentTimeMillis(), born = System.nanoTime();
    long time() { return zero + (System.nanoTime() - born) / 1000000; }
    private JSONObject card(JSONObject c) { return c == null ? null : Card.clean(c, songs.has(c.optString("id"))); }
    private int length(Room r) { return Card.own(r.now()) ? r.now().optInt("ms") : songs.length(r.song()); }
    /** Trechos da melodia da música de agora; 0: não há o que cantar. */
    private int sung(Room r) { return Card.own(r.now()) ? r.now().optInt("voz") : songs.melody(r.song()); }
    private int notes(Room r, Player p) { return part(r, p).equals("voz") ? sung(r) : Card.own(r.now()) ? r.now().optJSONArray("notes").optInt(p.diff) : songs.notes(r.song(), p.diff, part(r, p)); }
    /** O que a pessoa toca nesta música: a escolha dela fica guardada para a próxima que tiver aquele instrumento. */
    private String part(Room r, Player p) { return p.part.equals("voz") && sung(r) > 0 ? "voz" : !Card.own(r.now()) && songs.plays(r.song(), p.part) ? p.part : "guitarra"; }
    private void list(Room r, List<JSONObject> l, int pos) {
        r.list = l; r.pos = pos;
        java.util.Set<String> ids = new java.util.HashSet<>();
        for (JSONObject c : l) ids.add(c.optString("id"));
        for (Player q : r.players) { q.have.retainAll(ids); q.total = 0; }
    }
    private JSONObject player(Room r, Player q) {
        JSONObject o = Online.msg("p", "n", q.n, "name", q.name, "pic", q.pic, "wear", q.wear.isEmpty() ? null : new JSONArray(q.wear), "diff", q.diff, "part", part(r, q), "lag", q.lag, "ready", q.ready, "way", q.way, "online", q.conn != null, "have", new JSONArray(q.have), "total", q.total);
        o.remove("t");
        return o;
    }
    private static Player other(Room r, Player p) { for (Player q : r.players) if (q != p) return q; return null; }

    /* ---------------------------------------------- plateia: o mesmo que server/rooms.js e server/crowd.js */

    /** Aberta só se todo mundo que joga sabe dela e deixa: aplicativo antigo não tem como ver nem fechar. */
    private boolean open(Room r) { if (r.size > 2 || r.cup != null) return false; for (Player p : r.players) if (p.crowd != Boolean.TRUE || part(r, p).equals("voz")) return false; return true; }
    private void watch(Conn c, String code) {
        if (c.tries >= 5) { c.close(); return; }
        Room r = room;
        if (r == null || !r.code.equalsIgnoreCase(code)) { c.tries++; c.err("sala", "Não achei essa sala. Confira as quatro letras."); return; }
        if (!open(r)) {
            boolean old = false;
            for (Player p : r.players) old |= p.crowd == null;
            c.tries++;
            c.err("plateia", r.size > 2 ? "A plateia é só de sala para duas pessoas." : old ? "Alguém nessa sala está com uma versão antiga do jogo, sem plateia." : "A plateia dessa sala está fechada.");
            return;
        }
        if (r.seats.size() >= Crowd.SEATS) { c.err("lotada", "A plateia está cheia. Tente daqui a pouco."); return; }
        c.bench = r;
        c.at.clear();
        r.seats.add(c);
        show(r); count(r); feed(r);
    }
    /** Sai da plateia. */
    private void stand(Conn c) {
        Room r = c.bench;
        if (r == null) return;
        c.bench = null;
        r.seats.remove(c);
        if (on) { show(r); count(r); }
    }
    private void clear(Room r, String why) {
        if (r.pump != null) r.pump.cancel(false);
        r.pump = null;
        if (r.clap != null) r.clap.cancel(false);
        r.clap = null; r.cheers = new int[r.cheers.length];
        for (Conn c : r.seats) { c.bench = null; c.send(Online.msg("out", "why", why)); }
        r.seats.clear();
    }
    /** Reação de quem assiste, sem nome: a sala junta as que chegam perto e manda uma conta só, a quem joga e à plateia. Aplicativo antigo não recebe. */
    private void cheer(Conn c, String k) {
        final Room r = c.bench;
        int i = Crowd.CHEERS.indexOf(k);
        long now = System.currentTimeMillis();
        if (i < 0 || now - c.cheered < Crowd.CALM) return;
        c.cheered = now;
        r.cheers[i]++;
        if (r.clap == null) r.clap = clock.schedule(() -> { synchronized (this) {
            JSONArray n = new JSONArray();
            for (int v : r.cheers) n.put(v);
            r.clap = null; r.cheers = new int[r.cheers.length];
            for (Player p : r.players) if (p.crowd != null && p.conn != null) p.conn.send(Online.msg("cheer", "n", n));
            for (Conn s : r.seats) s.send(Online.msg("cheer", "n", n));
        } }, Crowd.SUM, TimeUnit.MILLISECONDS);
    }
    /** A sala vista de fora: sem código, sem chave e sem nada além do que está na tela. */
    private void show(Room r) {
        if (r.seats.isEmpty()) return;
        JSONArray ps = new JSONArray();
        for (Player q : r.players) { JSONObject o = Online.msg("p", "name", q.name, "pic", q.pic, "diff", q.diff, "part", part(r, q), "online", q.conn != null); o.remove("t"); ps.put(o); }
        JSONObject m = Online.msg("seat", "phase", r.phase, "song", r.now(), "mode", r.mode, "lanes", r.lanes, "n", r.seats.size(), "cheer", true, "players", ps);
        if (r.phase.equals("tocando")) try { m.put("at", r.at); } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
        for (Conn c : r.seats) c.send(m);
    }
    /** Para quem joga: quantos assistem, se está aberta e qual evento a sala espera. Aplicativo antigo não recebe. */
    private void count(Room r) { for (Player p : r.players) tell(r, p); }
    private void tell(Room r, Player p) {
        if (p.crowd != null && p.conn != null) p.conn.send(Online.msg("stands", "n", r.seats.size(), "open", open(r), "on", p.crowd, "next", p.log == null ? 0 : p.log.next(), "view", seen(r, p)));
    }
    /** A outra pessoa da sala quer ver a esteira desta. Vale mesmo com a plateia fechada: é só para quem joga junto. */
    private boolean seen(Room r, Player p) { Player q = r.size == 2 && !part(r, p).equals("voz") ? other(r, p) : null; return q != null && q.view; }
    /** Entrega à pessoa p, na hora, o que falta da partida da outra. */
    private static void peer(Room r, Player p) {
        Player q = r.size == 2 ? other(r, p) : null;
        if (q != null && p.view && p.conn != null && r.phase.equals("tocando")) feed(p.conn, java.util.Collections.singletonList(q), r.at, p.seen);
    }
    /** De vez em quando, noutra linha e depois do que é de quem joga; quem está com a ligação lenta recebe o resto na volta seguinte. */
    private void pump(Room r) {
        if (r.pump == null) r.pump = clock.schedule(() -> { synchronized (this) { r.pump = null; feed(r); } }, Crowd.PACE, TimeUnit.MILLISECONDS);
    }
    private void feed(Room r) {
        if (!r.phase.equals("tocando")) return;
        boolean late = false;
        for (Conn c : r.seats) late |= !feed(c, r.players, r.at, c.at);
        if (late) pump(r);
    }
    /** Entrega a quem assiste o que falta de cada partida; seen: até onde já foi; false: a fila está cheia, e o resto fica para a próxima. */
    private static boolean feed(Conn c, List<Player> players, long at, java.util.Map<Player, Integer> seen) {
        for (Player p : players) {
            if (p.log == null) continue;
            int from = seen.containsKey(p) ? seen.get(p) : 0;
            while (from < p.log.next()) {
                if (!c.free()) return false;
                JSONArray e = new JSONArray();
                int to = Math.min(p.log.next(), from + Crowd.CHUNK);
                for (int i = from * 3; i < to * 3; i++) e.put(p.log.l.a[i]);
                c.send(Online.msg("tape", "at", at, "who", p.who, "k", p.log.k, "n", from, "e", e));
                seen.put(p, from = to);
            }
        }
        return true;
    }
    private void events(Room r, Player p, JSONObject m) {
        if (!r.phase.equals("tocando") || p.log == null || r.seats.isEmpty() && !seen(r, p)) return;
        int got = p.log.add(m, time() - r.at);
        long now = System.currentTimeMillis();
        if (got > 0) { if (!r.seats.isEmpty()) pump(r); for (Player q : r.players) if (q != p) peer(r, q); }
        if (got < 0 && now - p.told > 500) { p.told = now; tell(r, p); }
    }

    private void drop(Conn c) {                             // conexão caiu: guarda o lugar por um tempo
        stand(c);
        Room r = c.room;
        Player p = c.player;
        if (!on || r == null || p == null || p.conn != c) return;
        p.conn = null;
        p.ready = false;
        p.gone = clock.schedule(() -> { synchronized (this) { remove(r, p); } }, grace, TimeUnit.MILLISECONDS);
        update(r);
    }
    void leave(Conn c) {
        stand(c);
        if (c.room != null && c.player != null) remove(c.room, c.player);
    }
    private void remove(Room r, Player p) {
        if (!r.players.contains(p)) return;
        if (p.gone != null) p.gone.cancel(false);
        if (p.conn != null) { p.conn.room = null; p.conn.player = null; }
        r.players.remove(p);
        if (r.cup != null) { r.left.add(p); finish(r, false); return; }
        if (r.players.isEmpty()) {
            if (r.timer != null) r.timer.cancel(false);
            if (room == r) room = null;
            clear(r, "fim");
            return;
        }
        for (Player q : r.players) if (q.conn != null) q.conn.send(Online.msg("left", "name", p.name));
        if (r.phase.equals("carregando")) lobby(r);
        else if (r.phase.equals("tocando")) { r.left.add(p); if (!over(r)) crowd(r); }
        update(r);
    }

    private void lobby(Room r) {
        if (r.timer != null) r.timer.cancel(false);
        r.phase = "sala";
        for (Player p : r.players) p.ready = p.loaded = false;
    }

    private void handle(Conn c, JSONObject m, String t) {
        Room r = c.room;
        Player p = c.player;
        if (c.bench != null) { if (t.equals("cheer")) cheer(c, m.optString("k")); return; }       // da plateia não sai mais nada
        if (r == null || p == null) { c.err("fora", "Você não está em uma sala."); return; }
        switch (t) {
            case "set":
                if (!r.phase.equals("sala") || r.players.get(0) != p) return;
                if (songs.has(m.optString("song")) && !m.optString("song").equals(r.song())) list(r, new ArrayList<>(java.util.Collections.singletonList(card(Online.msg("song", "id", m.optString("song"))))), 0);
                if (in(m, "pos", 0, r.list.size() - 1)) r.pos = m.optInt("pos");
                for (String s : MODES) if (s.equals(m.optString("mode"))) r.mode = s;
                for (int l : LANES) if (in(m, "lanes", l, l) && (l != 3 || three(r))) r.lanes = l;
                for (int n : sizes(r)) if (n != r.size && in(m, "size", n, n)) { r.size = n; if (n > 2) clear(r, "fechada"); count(r); break; }
                for (String s : ARROWS) if (s.equals(m.optString("arrows"))) r.arrows = s;
                for (String s : HANDS) if (s.equals(m.optString("hands"))) r.hands = s;
                if (m.opt("same") instanceof Boolean) r.same = m.optBoolean("same");
                if (m.opt("hear") instanceof Boolean) r.hear = m.optBoolean("hear");
                for (Player q : r.players) q.ready = false;     // mudou o combinado: todo mundo confirma de novo
                update(r);
                return;
            case "list": {
                JSONArray a = m.optJSONArray("list");
                if (!r.phase.equals("sala") || r.players.get(0) != p || a == null || a.length() < 1 || a.length() > Card.LIST) return;
                List<JSONObject> l = new ArrayList<>();
                java.util.Set<String> ids = new java.util.HashSet<>();
                for (int i = 0; i < a.length(); i++) {
                    JSONObject k = card(a.optJSONObject(i));
                    if (k == null || !ids.add(k.optString("id"))) { c.err("bloco", "Essa música não pode entrar no bloco."); return; }
                    l.add(k);
                }
                int pos = 0;
                if (r.list.size() > 1) for (int i = 0; i < l.size(); i++) if (l.get(i).optString("id").equals(r.song())) pos = i;
                list(r, l, pos);
                for (Player q : r.players) q.ready = false;
                update(r);
                return;
            }
            case "suggest": {
                JSONObject k = card(m.optJSONObject("song"));
                Player o = r.players.get(0);
                long now = System.currentTimeMillis();
                if (!r.phase.equals("sala") || k == null || r.players.get(0) == p || now - p.asked < 1000) return;
                p.asked = now;
                if (o.conn != null) o.conn.send(Online.msg("suggest", "song", k, "name", p.name));
                return;
            }
            case "turma": {                                 // só existe aqui: na internet, as marcas da turma vão pela ligação direta, nunca pelo servidor
                Player o = other(r, p);
                if (r.players.size() == 2 && o.conn != null && ++p.letters <= Scores.LETTERS && Scores.good(m.optJSONArray("l"), Scores.today())) o.conn.send(Online.msg("turma", "l", m.optJSONArray("l")));
                return;
            }
            case "meme": {                                  // só título e nome do arquivo: cada aparelho toca direto do MyInstants, se a pessoa quis receber
                Memes.Meme x = r.cup != null ? null : Memes.clean(m, p.name);      // no torneio, não
                long now = System.currentTimeMillis();
                if (x == null || now - p.joked < Memes.EVERY - 500) return;      // a folga é a variação da rede
                p.joked = now;
                for (Player q : r.players) if (q != p && q.conn != null) q.conn.send(Online.msg("meme", "f", x.f, "title", x.title, "name", p.name));
                return;
            }
            case "have": {
                JSONArray a = m.optJSONArray("ids");
                if (a == null || a.length() > Card.LIST) return;
                p.have.clear();
                for (JSONObject k : r.list) for (int i = 0; i < a.length(); i++) if (Card.own(k) && k.optString("id").equals(a.optString(i))) p.have.add(k.optString("id"));
                update(r);
                return;
            }
            case "way":
                for (String s : WAYS) if (s.equals(m.optString("way")) && !s.equals(p.way)) { p.way = s; update(r); return; }
                return;
            case "diff":
                if (!r.phase.equals("sala") || !in(m, "diff", 0, 3) || r.same && r.players.get(0) != p) return;
                p.diff = m.optInt("diff"); p.ready = false;
                if (r.same) for (Player q : r.players) q.ready = false;
                update(r);
                return;
            case "part":                                    // cada pessoa troca só o dela, e só ela confirma de novo
                if (!r.phase.equals("sala") || !java.util.Arrays.asList(Studio.PARTS).contains(m.optString("part"))) return;
                p.part = m.optString("part"); p.ready = false;
                update(r);
                return;
            case "ready": {
                if (!r.phase.equals("sala")) return;
                if (m.optBoolean("on") && Card.own(r.now())) for (Player q : r.players) if (!q.have.contains(r.song())) { c.err("falta", r.size == 2 ? "A música ainda não está nos dois aparelhos." : "A música ainda não está em todos os aparelhos."); return; }
                p.ready = m.optBoolean("on");
                if (in(m, "lag", 0, 1000)) p.lag = m.optInt("lag");     // o atraso medido do microfone de quem canta
                update(r);
                boolean all = r.players.size() > 1;                // quem está na sala e pronto; não espera encher
                for (Player q : r.players) all &= q.ready && q.conn != null;
                if (all) load(r);
                return;
            }
            case "loaded": {
                if (!r.phase.equals("carregando")) return;
                p.loaded = true;
                boolean all = true;
                for (Player q : r.players) all &= q.loaded;
                if (all && r.cup != null) { r.timer.cancel(false); r.cup.loaded(); }
                else if (all) go(r);
                return;
            }
            case "state": state(r, p, m); return;
            case "cast": cast(r, p, m); return;
            case "ice":                                     // na mesma rede os aparelhos se acham sozinhos, sem STUN nem internet; no torneio não há ligação direta
                if (r.players.size() > 1 && r.cup == null) c.send(Online.msg("ice", "turn", false, "servers", new JSONArray()));
                return;
            case "rtc": {                                   // na sala grande, para a pessoa do número to, que recebe em from o de quem mandou
                int to = m.optInt("to", -1);
                Player o = null;
                if (r.cup == null) { if (r.size == 2) o = other(r, p); else for (Player q : r.players) if (q != p && q.n == to) o = q; }
                m.remove("to");
                if (r.size > 2) Online.with(m, "from", p.n);
                if (o != null && o.conn != null) o.conn.send(Signal.place(m, c.s.getInetAddress().isLoopbackAddress() ? null : c.s.getInetAddress().getHostAddress()));
                return;
            }
            case "end": end(r, p, m); return;
            case "ev": events(r, p, m); return;
            case "stands":                                  // abre ou fecha a plateia; também é como o aplicativo diz que sabe dela
                p.crowd = m.opt("on") == Boolean.TRUE;
                if (!p.crowd) clear(r, "fechada");
                count(r);
                return;
            case "view": {                                  // quer ver a esteira da outra pessoa (Rival), a partir do evento n
                Player q = other(r, p);
                if (r.size > 2 || !in(m, "n", 0, Crowd.MOST)) return;
                p.view = m.opt("on") == Boolean.TRUE;
                if (q != null) { p.seen.put(q, m.optInt("n")); tell(r, q); }
                peer(r, p);
                return;
            }
            default:
        }
    }

    private void send(Room r, Player p) {
        if (p.conn == null) return;
        JSONObject m = Online.msg("load", "song", r.song(), "diff", p.diff, "lanes", r.lanes, "mode", r.mode, "arrows", r.arrows, "hands", r.hands, "hear", r.hear, "part", part(r, p));
        if (r.cast.size() > 2) try {
            JSONArray who = new JSONArray();
            for (Player q : r.cast) { JSONObject o = Online.msg("p", "n", q.n, "name", q.name, "pic", q.pic); o.remove("t"); who.put(o); }
            m.put("you", r.cast.indexOf(p)).put("players", who);
        } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
        p.conn.send(m);
    }
    private boolean alive(Room r) { return room == r || matches.get(r.code) == r; }
    private void load(Room r) {
        r.phase = "carregando";
        r.left.clear();
        r.cast = new ArrayList<>(r.players);
        r.told = 0;
        r.team = 500;
        if (!open(r)) clear(r, "fechada");                  // chegou alguém com aplicativo antigo
        for (Player p : r.players) { p.who = r.players.indexOf(p); p.log = new Crowd.Log(1000000000000L, notes(r, p), r.lanes); }
        for (Conn c : r.seats) c.at.clear();
        for (Player p : r.players) { p.seen.clear(); p.loaded = false; p.hasState = false; p.result = null; p.casts = 0; p.lastCast = 0; p.swing = 0; }
        update(r);
        count(r);
        for (Player p : r.cast) send(r, p);
        r.timer = clock.schedule(() -> {
            synchronized (this) {
                if (!alive(r) || !r.phase.equals("carregando")) return;
                if (r.cup != null) { for (Player p : r.players) if (!p.loaded) { remove(r, p); return; } return; }      // quem não carregou a tempo perde a vez
                lobby(r);
                for (Player p : r.players) if (p.conn != null) p.conn.err("demora", "A música demorou demais para carregar em um dos aparelhos.");
                update(r);
            }
        }, loadMs, TimeUnit.MILLISECONDS);
    }

    void go(Room r) {
        if (r.timer != null) r.timer.cancel(false);
        r.phase = "tocando";
        r.at = time() + countdown;
        update(r);
        for (Player p : r.players) if (p.conn != null) p.conn.send(Online.msg("go", "at", r.at));
        r.timer = clock.schedule(() -> { synchronized (this) { if (alive(r)) finish(r, false); } }, countdown + length(r) + 15000L, TimeUnit.MILLISECONDS);
    }

    private void state(Room r, Player p, JSONObject m) {
        if (!r.phase.equals("tocando") || p.result != null) return;
        int notes = notes(r, p);
        Object sw = m.opt("swing");
        if (!in(m, "score", 0, 1000000000000L) || !in(m, "combo", 0, notes) || !in(m, "mult", 1, 1 << 20) || !in(m, "rock", 0, 1000)
            || !(sw instanceof Number) || Double.isNaN(((Number) sw).doubleValue()) || Double.isInfinite(((Number) sw).doubleValue())) return;
        p.score = m.optLong("score"); p.combo = m.optLong("combo"); p.mult = m.optLong("mult"); p.rock = m.optLong("rock"); p.hasState = true;
        JSONObject st = Online.msg("state", "score", p.score, "combo", p.combo, "mult", p.mult, "rock", p.rock);
        if (in(m, "n", 0, 1000000) && in(m, "at", -10000, 10000000)) try { st.put("n", m.opt("n")).put("at", m.opt("at")); } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
        if (r.mode.equals("dupla")) {                       // um ponteiro só para a dupla
            double swing = ((Number) sw).doubleValue();
            r.team = Math.min(1000, Math.max(0, r.team + Math.min(500, Math.max(-500, swing - p.swing)) * 2 / r.cast.size()));       // com mais gente, cada um pesa menos
            p.swing = swing;
            if (p.conn != null) p.conn.send(Online.msg("team", "rock", Math.round(r.team)));
            try { st.put("team", Math.round(r.team)); } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
        }
        Player o = other(r, p);
        if (r.cast.size() > 2) { if (time() - r.told >= TOLD) crowd(r); }
        else if (o != null && o.conn != null) o.conn.send(st);
        if (r.mode.equals("dupla") && r.team <= 0) finish(r, true);
    }

    /** Placar da turma numa mensagem só, igual a rooms.js: [pontos, multiplicador, ponteiro, como está]. */
    private void crowd(Room r) {
        if (r.cast.size() < 3 || !r.phase.equals("tocando")) return;
        r.told = time();
        JSONArray l = new JSONArray();
        for (Player p : r.cast) l.put(new JSONArray().put(p.result != null || p.hasState ? p.score : 0).put(p.hasState ? p.mult : 1).put(p.hasState ? p.rock : 500)
            .put(r.left.contains(p) ? 4 : p.result != null ? p.result.optBoolean("failed") ? 2 : 3 : p.conn != null ? 0 : 1));
        JSONObject o = Online.msg("crowd", "list", l);
        if (r.mode.equals("dupla")) try { o.put("team", Math.round(r.team)); } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
        for (Player p : r.players) if (p.conn != null) p.conn.send(o);
    }

    private void cast(Room r, Player p, JSONObject m) {
        if (!r.phase.equals("tocando") || !r.mode.equals("duelo") || p.result != null) return;
        boolean ok = false;
        for (String s : POWERS) ok |= s.equals(m.optString("power"));
        long now = System.currentTimeMillis();
        if (!ok || now - p.lastCast < 400 || ++p.casts > 40) return;
        p.lastCast = now;
        if (r.cast.size() < 3) {
            Player o = other(r, p);
            if (o != null && o.conn != null) o.conn.send(Online.msg("hurt", "power", m.optString("power")));
            return;
        }
        Player to = null;                                   // um adversário só: o que está na frente
        for (Player q : r.players) if (q != p && q.conn != null && q.result == null && (to == null || (q.hasState ? q.score : 0) > (to.hasState ? to.score : 0))) to = q;
        if (to == null) return;
        to.conn.send(Online.msg("hurt", "power", m.optString("power"), "name", p.name));
        if (p.conn != null) p.conn.send(Online.msg("aimed", "power", m.optString("power"), "name", to.name));
    }

    private void end(Room r, Player p, JSONObject m) {
        if (!r.phase.equals("tocando") || p.result != null) return;
        int notes = notes(r, p);
        boolean failed = m.optBoolean("failed");
        boolean ok = in(m, "hits", 0, notes) && in(m, "misses", 0, 100000) && in(m, "best", 0, m.optLong("hits")) && in(m, "score", 0, 1000000000000L);
        if (ok) {
            long hits = m.optLong("hits"), misses = m.optLong("misses"), score = m.optLong("score");
            ok = (failed || hits + misses == notes) && score >= hits * 50 && (hits > 0 || score == 0);
        }
        if (!ok || (!failed && time() < r.at + length(r) - 2500)) {
            if (p.conn != null) p.conn.err("placar", "O placar não bate com a música.");
            return;
        }
        long hits = m.optLong("hits");
        p.score = m.optLong("score"); p.hits = hits; p.best = m.optLong("best");
        p.result = Online.msg("r", "score", p.score, "hits", hits, "best", p.best, "pct", notes == 0 ? 0 : hits * 100 / notes, "failed", failed);
        if (!over(r)) crowd(r);
    }
    /** Acabou? Quando todos terminaram ou, no duelo, quando sobra um só com a fogueira acesa. */
    private boolean over(Room r) {
        boolean all = true;
        int lit = 0;
        for (Player q : r.players) { all &= q.result != null; if (q.result == null || !q.result.optBoolean("failed")) lit++; }
        boolean done = r.players.size() < 2 || all || r.mode.equals("duelo") && lit < 2;
        if (done) finish(r, false);
        return done;
    }
    private static int out(JSONObject p) { return p.optBoolean("left") ? 2 : p.optBoolean("failed") ? 1 : 0; }

    private void finish(Room r, boolean teamFailed) {
        if (!r.phase.equals("tocando") && r.cup == null || !alive(r)) return;
        List<Player> all = new ArrayList<>(r.players);
        all.addAll(r.left);
        for (Conn c : r.seats) feed(c, all, r.at, c.at);
        JSONArray list = new JSONArray();
        long team = 0;
        for (Player p : all) {
            JSONObject o = Online.msg("p", "name", p.name, "pic", p.pic, "wear", p.wear.isEmpty() ? null : new JSONArray(p.wear), "part", part(r, p), "left", r.left.contains(p));
            o.remove("t");
            try {
                if (p.result != null) for (String k : new String[] {"score", "hits", "best", "pct", "failed"}) o.put(k, p.result.get(k));
                else o.put("score", p.hasState ? p.score : 0).put("hits", JSONObject.NULL).put("best", JSONObject.NULL).put("pct", JSONObject.NULL).put("failed", false);
                team += o.getLong("score");
            } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
            list.put(o);
        }
        int winner = -1;
        boolean tie = false;
        if (all.size() > 2) {                               // colocação: quem apagou fica atrás, e quem saiu, depois; empate divide o lugar
            int first = 0;
            for (int i = 0; i < all.size(); i++) {
                JSONObject b = list.optJSONObject(i);
                int place = 1;
                for (int k = 0; k < all.size(); k++) {
                    JSONObject q = list.optJSONObject(k);
                    if (out(q) < out(b) || out(q) == out(b) && q.optLong("score") > b.optLong("score")) place++;
                }
                try { b.put("place", place); } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
                if (place == 1) { first++; winner = i; }
            }
            if (first != 1 || !r.mode.equals("duelo")) winner = -1;
        } else if (r.mode.equals("duelo") && all.size() == 2) {
            int lost = -1;
            for (int i = 0; i < 2; i++) if (lost < 0 && (r.left.contains(all.get(i)) || list.optJSONObject(i).optBoolean("failed"))) lost = i;
            if (lost >= 0) winner = 1 - lost;
            else if (list.optJSONObject(0).optLong("score") == list.optJSONObject(1).optLong("score")) tie = true;
            else winner = list.optJSONObject(1).optLong("score") > list.optJSONObject(0).optLong("score") ? 1 : 0;
        }
        for (Player p : all) p.log = null;
        if (r.cup != null) { close(r, all, list, winner); return; }
        lobby(r);
        for (int i = 0; i < all.size(); i++) all.get(i).total += list.optJSONObject(i).optLong("score");
        boolean more = r.left.isEmpty() && r.pos + 1 < r.list.size();
        long sum = 0;
        for (Player p : r.players) sum += p.total;
        Object total = r.list.size() > 1 ? (Object) sum : JSONObject.NULL;
        if (more) r.pos++;
        String mode = r.mode;
        for (Player p : new ArrayList<>(r.players)) {
            if (p.conn == null) continue;
            JSONObject o = Online.msg("result", "mode", mode, "players", list, "winner", winner < 0 || tie ? JSONObject.NULL : all.get(winner).name,
                "you", all.indexOf(p), "won", winner < 0 ? JSONObject.NULL : (Object) (all.get(winner) == p), "failed", teamFailed, "team", team, "more", more, "total", total);
            p.conn.send(o);
        }
        for (Conn c : r.seats) c.send(Online.msg("final", "at", r.at, "mode", mode, "players", list, "win", winner < 0 || tie ? JSONObject.NULL : (Object) winner, "failed", teamFailed, "more", more));
        update(r);
    }

    /** Fim da partida de torneio: alguém tem de passar. No empate, quem errou menos; depois, a maior sequência; depois, sorteio. */
    private void close(Room r, List<Player> all, JSONArray list, int winner) {
        boolean tie = winner < 0;
        long[] scores = new long[all.size()];
        for (int i = 0; i < scores.length; i++) scores[i] = list.optJSONObject(i).optLong("score");
        if (tie) {
            JSONObject x = list.optJSONObject(0), y = list.optJSONObject(1);
            long d = y.optLong("hits") - x.optLong("hits");
            if (d == 0) d = y.optLong("best") - x.optLong("best");
            winner = d == 0 ? rnd.nextInt(2) : d > 0 ? 1 : 0;
        }
        if (r.timer != null) r.timer.cancel(false);
        matches.remove(r.code);
        for (int i = 0; i < all.size(); i++) {
            Player p = all.get(i);
            if (p.gone != null) p.gone.cancel(false);
            if (p.conn == null) continue;
            p.conn.room = null; p.conn.player = null;
            p.conn.send(Online.msg("result", "cup", true, "tie", tie, "mode", r.mode, "players", list, "winner", all.get(winner).name, "you", i, "won", i == winner, "failed", false, "team", 0, "more", false, "total", JSONObject.NULL));
        }
        r.cup.done(all.get(winner), all, scores);
    }
}
