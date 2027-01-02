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
        held(); book(); screen();
        System.out.println("  ok   quedas: dedo na tela ao continuar, registro sem nada da pessoa, tela e Copiar");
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
