package br.guitarrero;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Guitarrinha e instrumento MIDI: ensinar, guardar, reabrir, aplicar e tocar. Os números são os de KeyEvent e MotionEvent. */
final class PadsCheck {
    static final int A = 96, B = 97, X = 99, Y = 100, L1 = 102, R1 = 103, L2 = 104, THUMBL = 106, START = 108, SELECT = 109, UP = 19, DOWN = 20;
    static void must(boolean ok, String what) { Check.must(ok, what); }

    /** Um controle ligado a um telefone, com as chamadas que a MainActivity faz. */
    static final class Stick {
        final Check.Phone p; final Pads.Pad pad;
        final float[] v = new float[Pads.AXES.length];
        Stick(Check.Phone p, String id, int vendor, int product) { this.p = p; pad = p.g.pads.get(id, id, vendor, product); }
        boolean down(int code) { return p.g.pads.key(pad, code, 0, true, false); }
        boolean up(int code) { return p.g.pads.key(pad, code, 0, false, false); }
        boolean press(int code) { boolean a = down(code); p.step(16); return up(code) | a; }
        boolean axis(int id, float to) {
            for (int i = 0; i < v.length; i++) if (Pads.AXES[i] == id) v[i] = to;
            return p.g.pads.axes(pad, v.clone());
        }
        void strum(boolean hat) { if (hat) { axis(16, 1); p.step(16); axis(16, 0); } else press(DOWN); }
    }
    static Check.Phone phone(Map<String, String> prefs, float vw) throws Exception { Check.Phone p = new Check.Phone(vw, prefs, null, true); p.step(16); return p; }
    static void play(Check.Phone p, int lanes) throws Exception {
        p.g.pad(0, true); p.g.pad(0, false);                // já com o controle na mão: as notas não viram as do dedo
        p.g.open("coco-do-lobisomem", 3, lanes, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        p.until(() -> p.snd.on, 16, "entrada");              // antes disso, qualquer botão só pula a entrada
    }
    interface Fret { void go(int color, boolean down); }
    /** Toca a música inteira pelas cores. A cada nota, antes, extra. */
    static void song(Check.Phone p, int lanes, boolean lift, Fret f, Runnable extra) {
        Rules r = p.g.rules;
        List<int[]> up = new ArrayList<>();
        int next = 0;
        while (p.g.screen == Game.Screen.PLAY) {
            while (next < r.notes.length && r.notes[next].ms <= p.snd.pos) {
                Rules.Note n = r.notes[next++];
                extra.run();
                for (int l = 0; l < lanes; l++) if ((n.mask >> l & 1) != 0) { int c = Board.PICK[Board.idx(lanes)][l]; f.go(c, true); up.add(new int[] {c, (int) p.snd.pos + Math.max(40, n.sus - 80)}); }
            }
            for (int i = up.size() - 1; i >= 0; i--) if (up.get(i)[1] <= p.snd.pos) { if (lift) f.go(up.get(i)[0], false); up.remove(i); }
            p.step(16);
        }
        must(r.misses == 0 && r.hits == r.notes.length, lanes + " cordas: " + r.hits + "/" + r.notes.length + ", " + r.misses + " erros");
    }

    /** Aparelho sem mapa: nada é tratado aqui, nem um aperto sai. */
    static void common() throws Exception {
        List<String> out = new ArrayList<>();
        Pads q = new Pads(phone(new HashMap<>(), 640), new Pads.Out() {
            public void color(int c, boolean d) { out.add("cor " + c); }
            public void key(Game.Key k) { out.add("tecla " + k); }
            public boolean playing() { return false; }
            public boolean trying() { return false; }
            public void clear() { out.add("solta"); }
        });
        Pads.Pad p = q.get("comum", "Controle", 0x045e, 0x028e);
        for (int c = 0; c < 330; c++) for (boolean d : new boolean[] {true, false}) must(!q.key(p, c, 0, d, false), "o controle comum perdeu a tecla " + c);
        for (int i = 0; i < Pads.AXES.length; i++) for (float f : new float[] {-1, 0, 1}) { float[] v = new float[Pads.AXES.length]; v[i] = f; must(!q.axes(p, v), "o controle comum perdeu o eixo " + Pads.AXES[i]); }
        must(out.isEmpty(), "o controle comum mudou: " + out);
        for (String bad : new String[] {"", "k96", "k96 k97 k100 k99 - - - - -", "- k97 k100 k99 k102 - - -", "k96 k97 k100 k99 x - - -", "k96 k97 k100 k99 a14 - - -", "k99999 k97 k100 k99 - - - -"}) must(Pads.parse(bad) == null, "mapa aceito: " + bad);
        // E na partida, o direcional para cima dele continua soltando o Star Power
        Check.Phone f = phone(new HashMap<>(), 640);
        play(f, 5);
        f.g.rules.sp = Rules.SP_MAX;
        f.g.key(Game.Key.UP); f.step(16);
        must(f.g.rules.spOn, "o Star Power no direcional do controle comum");
    }

    /** Guitarra que já vem pronta: uma música inteira, com palhetada a cada nota. */
    static void guitar(int product, int vendor, boolean hat) throws Exception {
        Check.Phone p = phone(new HashMap<>(), 640);
        Stick s = new Stick(p, "guitarra", vendor, product);
        // Menu: a palheta anda, verde entra, vermelho volta
        s.strum(hat); p.step(16);                           // o primeiro cai na tábua Sobre; para cima volta à lista
        s.press(UP); p.step(16);
        for (int i = 0; i < 9; i++) { s.strum(hat); p.step(16); }
        s.press(A); p.step(16);
        must(p.g.screen == Game.Screen.OPTIONS, "a palheta não chegou nas opções: " + p.g.screen);
        s.press(B); p.step(16);
        must(p.g.screen == Game.Screen.MENU, "o vermelho não voltou");
        play(p, 5);
        s.axis(17, 0.5f); s.axis(18, 0.5f);                 // o acelerômetro dela chega pelos gatilhos, sempre no meio
        s.press(THUMBL); s.press(R1);
        must(p.g.rules.held == 0, "o que sobra na guitarra virou nota");
        Rules r = p.g.rules;
        int[] frets = {A, B, Y, X, L1};
        song(p, 5, true, (c, d) -> { if (d) must(s.down(frets[c]), "cor " + c); else s.up(frets[c]); }, () -> {
            r.sp = Math.max(r.sp, r.spOn ? 0 : Rules.SP_MIN);
            for (int code : new int[] {UP, DOWN}) { must(s.down(code), "a palheta seguiu para o controle comum"); s.up(code); }
            s.axis(16, -1); s.axis(16, 0);
            must(!r.spOn, "a palheta soltou o Star Power");
        });
        for (boolean tilt : new boolean[] {true, false}) {
            play(p, 5);
            p.g.rules.sp = Rules.SP_MAX;
            if (tilt) { s.axis(14, -0.6f); p.step(16); must(!p.g.rules.spOn, "meia inclinada já soltou"); s.axis(14, -0.9f); } else s.down(SELECT);
            p.step(16);
            must(p.g.rules.spOn, tilt ? "inclinar não soltou o Star Power" : "Select não soltou o Star Power");
            if (tilt) s.axis(14, 0); else s.up(SELECT);
            s.press(START); p.step(16);
            must(p.g.screen == Game.Screen.PAUSE, "Start não pausou");
            s.press(B); p.step(16);
            must(p.g.screen == Game.Screen.PLAY, "o vermelho não voltou da pausa");
        }
    }

    static void openScreen(Check.Phone p) {
        Check.openOptions(p);
        Check.option(p, "pads");
        must(p.g.screen == Game.Screen.PADS, "abrir Configurar controle: " + p.g.screen);
    }
    /** Pela tela, com duas guitarras diferentes; reabre o jogo e confere as duas. */
    static void learn() throws Exception {
        Map<String, String> prefs = new HashMap<>();
        Check.Phone p = phone(prefs, 640);
        openScreen(p);
        p.shot("controle-vazio-640");
        Stick one = new Stick(p, "ps3", 0x12ba, 0x100), two = new Stick(p, "adaptador", 0x0e8f, 3);
        must(!one.press(A), "antes de ensinar é controle comum");
        p.step(16);
        p.tap(320 + 200, 12 + 50 + 38);                       // Ensinar
        must(p.g.pads.learning() && p.g.pads.asked() == 0, "começar a ensinar");
        p.step(16); p.shot("controle-ensinar-640");
        one.strum(true); one.strum(false);
        must(p.g.pads.asked() == 0 && p.g.pads.said().contains("palheta"), "a palheta contou como cor");
        one.axis(14, 1); one.axis(14, 0); one.axis(12, -1);     // alavanca e inclinação também não são cor
        must(p.g.pads.asked() == 0, "a alavanca virou cor");
        must(!p.g.pads.key(one.pad, 4, 0, true, false) && !p.g.pads.key(one.pad, 24, 0, true, false), "Voltar e volume são do aparelho");
        must(p.g.pads.key(one.pad, B, 0, true, true) && p.g.pads.asked() == 0, "repetição de tecla ensinou");
        one.press(B);
        one.press(B);
        must(p.g.pads.asked() == 1 && p.g.pads.said().contains("já foi"), "botão repetido entrou");
        one.press(98);                                      // vermelho
        p.g.pads.key(one.pad, 0, 704, true, false); p.g.pads.key(one.pad, 0, 704, false, false);        // amarelo: tecla sem nome no Android
        one.down(L2); one.axis(23, 1); one.up(L2); one.axis(23, 0);                                       // azul: gatilho que chega como botão e como eixo
        must(p.g.pads.asked() == 4, "o gatilho valeu por dois: " + p.g.pads.asked());
        one.axis(18, 0.9f); one.down(105); one.axis(18, 0); one.up(105);                                  // laranja: o eixo veio antes do botão
        must(p.g.pads.asked() == Pads.STAR, "o gatilho valeu por dois: " + p.g.pads.asked());
        p.step(16); p.shot("controle-star-640");
        one.axis(12, 0); one.axis(13, 0.9f); one.axis(13, 0);                                             // inclinou
        one.press(START);
        must(p.g.pads.asked() == 5, "faltou o roxo: " + p.g.pads.asked());
        one.strum(true);                                    // não tem: palheta pula
        must(!p.g.pads.learning() && "k97 k98 s704 k104 a18+ - a13+ k108".equals(prefs.get("pad/ps3")), "mapa: " + prefs);
        // Experimentar: a cor acende, e o vermelho não sai da tela
        must(one.down(98) && p.g.pressed(1), "o vermelho ensinado não acendeu");
        p.step(16); p.shot("controle-pronto-640");
        one.up(98); p.step(16);
        must(p.g.screen == Game.Screen.PADS && !p.g.pressed(1), "o vermelho saiu da tela");
        two.press(A);
        p.step(16);
        p.tap(520, 100);
        for (int c : new int[] {B, X, Y, L1}) two.press(c);
        p.tap(320 + 200, 12 + 306); p.tap(520, 318); p.tap(520, 318);       // Pular laranja, Star e Start
        two.press(R1);
        must("k97 k99 k100 k102 - k103 - -".equals(prefs.get("pad/adaptador")), "segundo mapa: " + prefs);
        // Desistir no meio não muda nada
        p.step(16); p.tap(520, 100); two.press(START); p.g.key(Game.Key.BACK); p.step(16);
        must(p.g.screen == Game.Screen.PADS && !p.g.pads.learning() && "k97 k99 k100 k102 - k103 - -".equals(prefs.get("pad/adaptador")), "desistir mudou o mapa");

        Check.Phone q = phone(prefs, 640);                  // reaberto
        Stick a = new Stick(q, "ps3", 0x12ba, 0x100), b = new Stick(q, "adaptador", 0x0e8f, 3);
        play(q, 6);
        a.down(98); must(q.g.pressed(1), "o mapa não voltou ao reabrir"); a.up(98);
        a.axis(18, 1); must(q.g.pressed(4), "laranja no eixo"); a.axis(18, 0.35f); must(q.g.pressed(4), "o gatilho tremeu"); a.axis(18, 0); must(!q.g.pressed(4), "o laranja não soltou");
        a.down(100); must(!q.g.pressed(2) && !q.g.pressed(3), "um aparelho usou o mapa do outro"); a.up(100);
        b.down(100); must(q.g.pressed(2), "o amarelo do segundo"); b.up(100);
        b.down(103); q.step(16); must(q.g.pressed(5) && (q.g.rules.held & 32) != 0, "o roxo do segundo"); b.up(103);
        q.g.rules.sp = Rules.SP_MAX;
        b.down(SELECT); q.step(16); must(q.g.rules.spOn, "Star pulado: Select vale");
        // De fábrica: volta a ser controle comum
        q.g.pads.forget(a.pad);
        must(!a.press(98) && prefs.get("pad/ps3").isEmpty(), "De fábrica não apagou o mapa");
    }

    static byte[] hex(String s) { String[] t = s.trim().split(" "); byte[] b = new byte[t.length]; for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(t[i], 16); return b; }
    /** Bytes -> apertos: roteiro com o que os instrumentos fazem de verdade. */
    static void bytes() throws Exception {
        StringBuilder out = new StringBuilder();
        Map<String, String> prefs = new HashMap<>();
        Midi m = new Midi(phone(prefs, 640), new Pads.Out() {
            public void color(int c, boolean d) { out.append(d ? "+" : "-").append(c).append(' '); }
            public void key(Game.Key k) { } public boolean playing() { return true; } public boolean trying() { return false; } public void clear() { }
        });
        Midi.Port p = m.open("t", "Teclado");
        m.tick(1000);
        String[][] all = {
            {"90 3C 40 80 3C 00", "+0 -0"}, {"90 3E 40 3E 00", "+1 -1"},                         // soltar com força 0 e sem repetir o status
            {"90 3C 40 40 40 41 40 43 40 45 40", "+0 +2 +3 +4 +5"}, {"80 3C 40 40 00 41 00 43 00 45 00", "-0 -2 -3 -4 -5"},
            {"90 F8 3C FE 40 F8 80 FA 3C 00", "+0 -0"},                             // relógio no meio da mensagem
            {"F0 3C 40 3E 40 F7 3C 40", ""}, {"F2 3C 40 3E 40", ""}, {"90 3D 40 3F 40 80 3D 00", ""},      // SysEx, posição na música e teclas pretas
            {"C0 3C 3E D0 40 B0 07 7F E0 3C 40 A0 3C 50", ""}, {"90 3C 40 3C 50 80 3C 00", "+0 -0 +0 -0"},          // de novo sem soltar: outro toque
            {"93 40 01 83 40 00", "+2 -2"}, {"90 3C 40 3E 40 B0 7B 00", "+0 +1 -0 -1"}};
        for (String[] c : all) { out.setLength(0); byte[] b = hex(c[0]); p.bytes(b, 0, b.length); must(out.toString().trim().equals(c[1]), c[0] + " deu " + out); }
        out.setLength(0);                                   // a mesma coisa, um byte por vez, no meio de um pacote maior
        for (byte b : hex("90 3C 40 3E 40 80 3C 00 3E 00")) p.bytes(new byte[] {1, 2, b, 3}, 2, 1);
        must(out.toString().equals("+0 +1 -0 -1 "), "mensagem partida: " + out);
        // Bateria: só avisa a batida; solta sozinha, e bater de novo antes disso é outro toque
        out.setLength(0);
        p.bytes(hex("99 3C 7F"), 0, 3); m.tick(1050); p.bytes(hex("89 3C 00"), 0, 3);
        must(out.toString().equals("+0 "), "a bateria soltou cedo: " + out);
        p.bytes(hex("99 3C 7F"), 0, 3); m.tick(1100);
        must(out.toString().equals("+0 -0 +0 "), "rufo: " + out);
        m.tick(1050 + Midi.TAP);
        must(out.toString().equals("+0 -0 +0 -0 "), "a bateria não soltou: " + out);
        // Sem mapa ensinado, o canal da percussão segue a tabela de sempre: bumbo, caixa, chimbal aberto, surdo e prato de ataque
        out.setLength(0);
        p.bytes(hex("99 24 7F 26 7F 2E 7F 29 7F 31 7F"), 0, 11); m.tick(1050 + 3 * Midi.TAP);
        must(out.toString().equals("+0 +1 +2 +3 +4 -0 -1 -2 -3 -4 "), "peças da bateria MIDI: " + out);
        // Desligado com a tecla apertada: nada fica preso, e o que chega depois não conta
        out.setLength(0);
        p.bytes(hex("90 3C 40"), 0, 3); m.close(p); p.bytes(hex("90 3E 40"), 0, 3);
        must(out.toString().equals("+0 -0 ") && m.ports().isEmpty(), "desligar: " + out);
        // Ensinar uma bateria em outro canal, sem aviso de soltar: vira toque curto. Cada instrumento com o seu
        Midi.Port d = m.open("bateria", "Bateria"), k = m.open("t2", "Outro");
        m.learn(d);
        for (int n : new int[] {36, 38, 38, 42, 45}) d.bytes(new byte[] {(byte) 0x90, (byte) n, 90}, 0, 3);
        must(m.asked() == 4 && m.taught(3) && !m.taught(4) && m.canSkip(), "aprender: " + m.asked());
        m.skip(); m.skip();
        must("36 38 42 45 -1 -1 1".equals(prefs.get("midi/bateria")), "bateria: " + prefs);
        out.setLength(0);
        d.bytes(hex("90 24 50"), 0, 3); k.bytes(hex("90 24 50 3E 50"), 0, 5); m.tick(1500);
        must(out.toString().equals("+0 +1 -0 "), "dois instrumentos: " + out);
        m.learn(k);
        for (int n = 50; n < 56; n++) k.bytes(new byte[] {(byte) 0x90, (byte) n, 90, (byte) n, 0}, 0, 5);
        must("50 51 52 53 54 55 0".equals(prefs.get("midi/t2")), "teclado: " + prefs);
        m.close(d);
        out.setLength(0);
        d = m.open("bateria", "Bateria");                   // ligada de novo
        d.bytes(hex("90 2A 50"), 0, 3);
        must(out.toString().equals("+2 "), "a bateria esqueceu: " + out);
        m.forget(d); must(!d.own(), "de fábrica");
        prefs.put("midi/ruim", "1 2 x"); must(!m.open("ruim", "").own(), "mapa quebrado");
    }
    /** Músicas inteiras pelo teclado, em cada número de cordas, e por uma bateria que nunca avisa que soltou. */
    static void songs() throws Exception {
        int[] keys = {60, 62, 64, 65, 67, 69};
        for (int lanes : new int[] {2, 3, 4, 5, 6}) for (boolean drum : new boolean[] {false, true}) {
            Check.Phone p = phone(new HashMap<>(), 640);
            Midi.Port k = p.g.midi.open("t", "Teclado");
            play(p, lanes);
            song(p, lanes, !drum, (c, d) -> k.bytes(new byte[] {(byte) (drum ? 0x99 : 0x90), (byte) keys[c], (byte) (d ? 80 : 0)}, 0, 3), () -> { });
        }
    }
    static void screens() throws Exception {
        for (float vw : new float[] {640, 800}) {
            Check.Phone p = phone(new HashMap<>(), vw);
            Midi.Port m = p.g.midi.open("t", "Teclado de Nome Muito Comprido da Marca Qualquer USB MIDI 1");
            p.prefs.put("tips", "controle"); p.step(16); p.step(16);
            must(p.g.tips.showing().equals("midi"), "dica do instrumento: " + p.g.tips.showing());
            p.shot("dica-midi-" + (int) vw);
            openScreen(p);
            Stick s = new Stick(p, "RedOctane Guitar Hero X-plorer com nome bem comprido", 0x1430, 0x4748);
            s.down(A); m.bytes(hex("90 45 40"), 0, 3); p.step(16);
            p.shot("controle-" + (int) vw);
            s.up(A);
            p.tap(vw / 2 + 200, 12 + 130 + 38);
            must(p.g.midi.learning(), "ensinar o MIDI pela tela");
            for (int n = 40; n < 44; n++) m.bytes(new byte[] {(byte) 0x90, (byte) n, 90, (byte) n, 0}, 0, 5);
            p.step(16); p.shot("controle-midi-" + (int) vw);
            p.tap(vw / 2 + 200, 318); p.tap(vw / 2 + 200, 318);
            must("40 41 42 43 -1 -1 0".equals(p.prefs.get("midi/t")), "MIDI pela tela: " + p.prefs);
            p.shot("controle-midi-pronto-" + (int) vw);
            p.tap(vw / 2 + 90, 12 + 130 + 38);
            must("".equals(p.prefs.get("midi/t")), "De fábrica");
            Check.on(p, "Fechar"); p.step(16);
            must(p.g.screen == Game.Screen.OPTIONS, "fechar no X");
        }
        Check.Phone p = phone(new HashMap<>(Map.of("semmidi", "1")), 640);          // Android 5
        openScreen(p); p.shot("controle-sem-midi");
        p.tap(520, 180);
        must(!p.g.midi.learning(), "MIDI onde não há");
    }
    static void all() throws Exception {
        common(); guitar(0x4748, 0x1430, true); guitar(0x0002, 0x1bad, false); learn();
        System.out.println("  ok   guitarrinha: ensinada, guardada e reaberta, dois mapas, palheta sem Star Power, controle comum intacto");
        bytes(); songs(); screens();
        System.out.println("  ok   MIDI: bytes viram as pistas certas em 2, 3, 4, 5 e 6, bateria em toque curto");
    }
}
