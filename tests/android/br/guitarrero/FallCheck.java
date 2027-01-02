package br.guitarrero;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.List;

/** O jogo que fecha sozinho (#283): os defeitos achados, um por um, e o registro que a pessoa vê e copia. */
final class FallCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }

    static void run() throws Exception {
        held(); book(); deep(); screen(); leave();
        System.out.println("  ok   quedas: dedo na tela ao continuar, trocar de aplicativo com a conexão segura aberta, registro sem nada da pessoa, tela e Copiar");
    }

    /** O dedo que encosta enquanto a música recomeça ainda é do menu: mexer e soltar não pode derrubar o jogo, e o toque seguinte vale. */
    private static void held() throws Exception {
        Check.Phone p = new Check.Phone(800, new HashMap<>(), null, true);
        Check.song(p, p.g.shown().get(0).title);
        Check.on(p, "Tocar");
        p.until(() -> p.snd.on && p.g.screen == Game.Screen.PLAY && p.snd.pos > 0, 16, "a partida");
        for (int i = 0; i < 400 && p.snd.pos < 5000; i++) p.step(16);
        p.g.pause(); p.step(16);
        must(p.g.screen == Game.Screen.PAUSE, "pausa: " + p.g.screen);
        float[] b = p.g.board.pads[0];
        p.snd.begins = () -> p.g.touch(7, b[0], b[1], 0);   // outra linha, bem no meio do continuar
        p.g.key(Game.Key.BACK);
        for (int i = 0; i < 200 && p.g.screen != Game.Screen.PLAY; i++) p.step(16);
        p.snd.begins = null;
        must(p.g.screen == Game.Screen.PLAY, "continuar: " + p.g.screen);
        for (int i = 0; i < 4; i++) { p.g.touch(7, b[0] + i * 40, b[1] - i * 9, 1); p.step(16); }
        p.g.touch(7, b[0], b[1], 2); p.step(16);
        p.g.touch(7, b[0], b[1], 0); p.g.touch(7, b[0] + 5, b[1], 1); p.step(16); p.g.touch(7, b[0], b[1], 2); p.step(16);
        must(p.g.screen == Game.Screen.PLAY, "a partida segue: " + p.g.screen);
        p.g.close();
    }

    private static final String NAME = "Zefa da Silva", SONG = "Forró do Segredo", PLACE = "/data/user/0/br.guitarrero/no_backup/estudio/meu-abc123.som";
    private static Falls book() throws Exception {
        File f = new File(Check.out, "quedas.json");
        f.delete();
        Falls l = new Falls(f, "1.2.3");
        must(l.list().isEmpty() && !l.fresh(), "sem queda, sem convite");
        l.at("PLAY");
        l.crash("main", new IllegalStateException("falhou em " + PLACE + " de \"" + SONG + "\"", new IOException(NAME + " não abriu " + PLACE)), 1_700_000_000_000L);
        l.system(Falls.CRASH, "1.2.3", "PLAY", "motivo 4", 1_700_000_004_000L);          // a mesma, contada pelo Android
        must(l.list().size() == 1, "a mesma queda duas vezes");
        l.system(Falls.MEMORY, "1.2.3", "STUDIO", "motivo 3, código 9", 1_700_000_900_000L);
        for (int i = 0; i < 3; i++) { must(l.slip("desenho", at(), 1_700_001_000_000L + i), "um erro solto não fecha"); l.fine(); }
        List<Falls.Fall> all = l.list();
        must(all.size() == 3 && all.get(0).kind.equals(Falls.SLIP) && all.get(0).times == 3 && all.get(2).kind.equals(Falls.CRASH), "ordem e repetidas: " + all.size());
        String s = l.copy("Aparelho Tal, Android 14");
        for (String no : new String[] {NAME, SONG, "Zefa", "abc123", "no_backup", "/data/"}) must(!s.contains(no), "foi para a cópia: " + no + "\n" + s);
        for (String yes : new String[] {"1.2.3", "Aparelho Tal", "tela PLAY", "tela STUDIO", "IllegalStateException", "causa: java.io.IOException", "FallCheck.book:", "3 vezes", Falls.MEMORY}) must(s.contains(yes), "falta na cópia: " + yes + "\n" + s);
        Falls again = new Falls(f, "1.2.4");
        must(again.list().size() == 3 && again.read() == 1_700_000_900_000L && again.fresh() && !again.fresh(), "guardado e convidado uma vez");
        must(!new Falls(f, "1.2.4").fresh(), "o convite não volta ao abrir de novo");
        for (int i = 0; i < 30; i++) again.crash("main", new RuntimeException(), 1_700_002_000_000L + i * 60000L);
        must(again.list().size() == Falls.KEEP, "guarda só as últimas");
        for (int i = 0; i < 5; i++) again.play("jeito pinca " + i, 1_700_003_000_000L + i);
        again = new Falls(f, "1.2.4");
        must(again.list().size() == Falls.KEEP && again.pages().size() == Falls.KEEP + Falls.PLAYS && !again.copy("").contains("pinca 1") && again.copy("").contains("pinca 4"), "as partidas com gestos ficam ao lado, só as últimas");
        boolean going = true; int n = 0;
        while (going && n < 100) { going = again.slip("desenho", at(), 1_700_009_000_000L); n++; }
        must(n == Falls.ROW, "erro sem parar tem de fechar: " + n);
        Files.write(f.toPath(), "{\"all\":[{".getBytes());
        must(new Falls(f, "1").list().isEmpty(), "arquivo cortado");
        f.delete();
        return again;
    }
    private static RuntimeException at() { return new NullPointerException("x is null"); }

    /** A causa funda no sistema: as linhas do jogo entram mesmo depois de muitas do Android, e a causa não se perde atrás do primeiro erro. */
    private static void deep() {
        RuntimeException in = new RuntimeException(), top = new RuntimeException(in);
        java.util.List<StackTraceElement> l = new java.util.ArrayList<>();
        for (int i = 0; i < 20; i++) l.add(new StackTraceElement("com.android.org.conscrypt.Coisa", "close" + i, "Coisa.java", i));
        top.setStackTrace(l.toArray(new StackTraceElement[0]));
        l.add(new StackTraceElement("br.guitarrero.Online$Link", "shut", "Online.java", 93)); l.add(new StackTraceElement("android.app.Activity", "performPause", "Activity.java", 1)); l.add(new StackTraceElement("br.guitarrero.PalsScreen", "pause", "PalsScreen.java", 67));
        in.setStackTrace(l.toArray(new StackTraceElement[0]));
        String s = Falls.trace(top);
        must(s.contains("causa: ") && s.contains("Online$Link.shut:93") && s.contains("PalsScreen.pause:67") && s.contains("close7:") && !s.contains("close8:") && !s.contains("performPause"), "a pilha da causa: " + s);
    }

    /** Um socket como o TLS do Android: escrever ou fechar na linha da interface, que aqui é a do teste, derruba o jogo. */
    private static final class Strict extends javax.net.ssl.SSLSocket {
        private final java.net.Socket in; private final Thread ui; final java.util.List<String> shut;
        Strict(java.net.Socket in, Thread ui, java.util.List<String> shut) { this.in = in; this.ui = ui; this.shut = shut; }
        private void net() { if (Thread.currentThread() == ui) throw new RuntimeException("NetworkOnMainThread"); }
        @Override public void close() throws IOException { net(); shut.add(Thread.currentThread().getName()); in.close(); }
        @Override public java.io.InputStream getInputStream() throws IOException { net(); return in.getInputStream(); }
        @Override public java.io.OutputStream getOutputStream() throws IOException { net(); return in.getOutputStream(); }
        @Override public void setSoTimeout(int ms) throws java.net.SocketException { in.setSoTimeout(ms); }
        @Override public void startHandshake() { net(); }
        @Override public javax.net.ssl.SSLSession getSession() { return null; }
        @Override public String[] getSupportedCipherSuites() { return new String[0]; } @Override public String[] getEnabledCipherSuites() { return new String[0]; } @Override public void setEnabledCipherSuites(String[] s) { }
        @Override public String[] getSupportedProtocols() { return new String[0]; } @Override public String[] getEnabledProtocols() { return new String[0]; } @Override public void setEnabledProtocols(String[] s) { }
        @Override public void addHandshakeCompletedListener(javax.net.ssl.HandshakeCompletedListener l) { } @Override public void removeHandshakeCompletedListener(javax.net.ssl.HandshakeCompletedListener l) { }
        @Override public void setUseClientMode(boolean on) { } @Override public boolean getUseClientMode() { return true; }
        @Override public void setNeedClientAuth(boolean on) { } @Override public boolean getNeedClientAuth() { return false; }
        @Override public void setWantClientAuth(boolean on) { } @Override public boolean getWantClientAuth() { return false; }
        @Override public void setEnableSessionCreation(boolean on) { } @Override public boolean getEnableSessionCreation() { return true; }
    }
    /** Trocar de aplicativo com a pessoa na lista de quem joga pela internet: a conexão segura se fecha, e em outra linha. Depois ela volta, e fechar o jogo também não derruba. */
    private static void leave() throws Exception {
        final Thread ui = Thread.currentThread();
        final java.util.List<String> shut = new java.util.concurrent.CopyOnWriteArrayList<>();
        java.lang.reflect.Field f = Net.class.getDeclaredField("factory");
        f.setAccessible(true);
        Object was = f.get(null);
        javax.net.ssl.HostnameVerifier name = javax.net.ssl.HttpsURLConnection.getDefaultHostnameVerifier();
        LanHost h = new LanHost(Check.SONGS, 9, new java.util.ArrayList<>(), 600, 5000, 50);
        try {
            f.set(null, new javax.net.ssl.SSLSocketFactory() {
                @Override public java.net.Socket createSocket(java.net.Socket s, String host, int port, boolean auto) { return new Strict(s, ui, shut); }
                @Override public java.net.Socket createSocket(String a, int b) { throw new UnsupportedOperationException(); } @Override public java.net.Socket createSocket(String a, int b, java.net.InetAddress c, int d) { throw new UnsupportedOperationException(); }
                @Override public java.net.Socket createSocket(java.net.InetAddress a, int b) { throw new UnsupportedOperationException(); } @Override public java.net.Socket createSocket(java.net.InetAddress a, int b, java.net.InetAddress c, int d) { throw new UnsupportedOperationException(); }
                @Override public String[] getDefaultCipherSuites() { return new String[0]; } @Override public String[] getSupportedCipherSuites() { return new String[0]; }
            });
            javax.net.ssl.HttpsURLConnection.setDefaultHostnameVerifier((a, b) -> true);
            Check.server = "https://127.0.0.1:" + h.start();
            PalsCheck.account("Ze", "vo");
            Check.Phone p = new Check.Phone(800, new HashMap<>(java.util.Map.of("name", "Zé", "pic", "vo", "folk", "1")), null, true);
            for (int k = 1; k <= 2; k++) {
                online(p);
                p.g.go(Game.Screen.SONGS); p.step(16);
                if (k == 2) p.g.net.send(Online.msg("me", "name", "fila"));      // com recado na fila, fecha depois de ele sair
                p.g.pause();
                must(!p.g.net.open(), "fora da tela, fora da lista");
                for (int i = 0; i < 300 && shut.size() < k; i++) Thread.sleep(10);
                must(shut.size() >= k, "a conexão ficou aberta: " + shut);
            }
            online(p);
            int n = shut.size();
            p.g.close();
            for (int i = 0; i < 300 && shut.size() == n; i++) Thread.sleep(10);
            must(shut.size() > n, "fechar o jogo fecha a conexão");
        } finally { f.set(null, was); javax.net.ssl.HttpsURLConnection.setDefaultHostnameVerifier(name); Check.server = null; Check.vault = null; h.close(); }
    }
    private static void online(Check.Phone p) throws Exception {
        for (int i = 0; i < 500 && !(p.g.net.open() && p.g.net.me != null); i++) { p.step(16); Thread.sleep(10); }
        must(p.g.net.open() && p.g.net.me != null, "ligado à lista: " + p.g.net.open() + " " + (p.g.net.me != null) + " " + p.g.screen + " " + (p.g.cloud == null ? "sem nuvem" : "" + (p.g.cloud.secret() != null)));
    }

    private static void screen() throws Exception {
        for (int vw : new int[] {640, 800, 440}) {
            Check.Phone p = new Check.Phone(vw == 440 ? 640 : vw, new HashMap<>(vw == 440 ? java.util.Map.of("up", "1") : new HashMap<>()), null, true);
            if (vw == 440) { p.vw = 440; p.vh = 978; p.g.size(440, 978); }
            p.step(16);
            must(p.g.tips.showing().isEmpty(), "convite sem queda");
            p.falls = new Falls(null, "0.92.0");
            p.falls.at("PLAY");
            p.falls.system(Falls.MEMORY, "até 0.91.0", "STUDIO", "motivo 3, código 9, importância 100, memória 812 MB", 1_767_222_000_000L);
            p.falls.crash("main", at(), 1_767_312_000_000L);
            p.falls.play("jeito pinca; leitor nativo; câmera pedida auto/s 640x480; 4 cores, Difícil\nnotas: 120 certas de 180 (66%), 190 s; maior sequência 31\nperdidas, por pista:\n  31 (48%) quase encostou\n  20 (31%) sem mão na imagem", 1_767_313_000_000L);
            p.step(16); p.step(16);
            must(p.g.tips.showing().equals("queda"), "o convite depois da queda");
            p.shot("quedas-convite-" + vw);
            Check.on(p, "Ver"); p.step(16);
            must(p.g.screen == Game.Screen.FALLS, "ver o registro: " + p.g.screen);
            p.shot("quedas-" + vw);
            Check.on(p, "Copiar tudo"); p.step(16);
            must(p.copied.contains("NullPointerException") && p.copied.contains(Falls.MEMORY) && p.copied.contains("0.92.0") && p.copied.contains("Teste Um"), "copiado: " + p.copied);
            p.shot("quedas-copiado-" + vw);
            Check.on(p, ">"); p.step(16); p.shot("quedas-memoria-" + vw);
            Check.on(p, ">"); p.step(16); p.shot("quedas-gestos-" + vw); must(p.copied.contains("quase encostou"), "a partida com gestos vai na cópia");
            Check.on(p, "Limpar"); p.step(16); must(p.falls.pages().isEmpty(), "limpar"); p.shot("quedas-nada-" + vw);
            Check.back(p); must(p.g.screen == Game.Screen.MENU && p.g.tips.showing().isEmpty(), "de volta: " + p.g.screen);
            Check.openOptions(p); Check.option(p, "about"); p.step(16); p.shot("quedas-sobre-" + vw);
            Check.on(p, "Registros de erro"); p.step(16); must(p.g.screen == Game.Screen.FALLS, "pelo Sobre: " + p.g.screen);
            Check.back(p); must(p.g.screen == Game.Screen.ABOUT, "de volta ao Sobre: " + p.g.screen);
            p.g.close();
        }
    }
}
