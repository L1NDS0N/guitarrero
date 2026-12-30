package br.guitarrero;

import br.guitarrero.Check.Phone;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Tocar direto nos pinos, com a tela deitada, e o aparelho em pé (#110). */
final class UprightCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    static Phone phone(float vw, float vh, Map<String, String> prefs) throws Exception {
        Check.high = vh;
        try { Phone p = new Phone(vw, prefs, null, true); p.step(16); return p; } finally { Check.high = 360; }
    }
    private static Map<String, String> prefs(String... kv) { Map<String, String> m = new HashMap<>(); for (int i = 0; i < kv.length; i += 2) m.put(kv[i], kv[i + 1]); return m; }
    /** Toca num ponto da folha, a contar do meio dela para os lados e do alto da folha de 360. */
    static void tap(Phone p, float dx, float y) { p.tap(p.vw / 2 + dx * p.g.zoom, (y + p.g.lift) * p.g.zoom); }
    static void turn(Phone p, float vw, float vh) { p.vw = vw; p.vh = vh; p.g.size(vw, vh); p.step(16); }

    static void pins() throws Exception {
        for (float[] s : new float[][] {{440, 978}, {440, 782}, {440, 587}, {800, 360}, {640, 360}}) spots(s[0], s[1]);
        for (int n : Rules.LANES) { play(440, n % 2 == 0 ? 978 : 782, n); play(n == 5 ? 640 : 800, 360, n); }
        lost(); hand(); chords(440, 978); chords(800, 360);
    }
    static void upright() throws Exception { late(); spin(); menus(); rooms(); }

    /** O Android 9 abre deitado e só depois fica em pé: chegar à posição pedida não pausa a música; dali em diante, virar pausa. */
    private static void late() throws Exception {
        Phone p = phone(800, 360, prefs("up", "1"));
        p.g.open("coco-do-lobisomem", 1, 4, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY && p.snd.on, 16, "abrir");
        turn(p, 440, 978);
        must(p.g.screen == Game.Screen.PLAY && p.g.board.tall(), "abrir em pé pausou a música: " + p.g.screen);
        turn(p, 800, 360);
        must(p.g.screen == Game.Screen.PAUSE, "virar no meio da música não pausou: " + p.g.screen);
        System.out.println("  ok   abrir em pé: a tela que ainda ia girar não pausa a música");
    }

    /** O dedo aperta a pista debaixo dele, uma só, do alto da área de toque até a beira de baixo; longe dos alvos, nenhuma. */
    private static void spots(float vw, float vh) {
        for (int n : Rules.LANES) {
            Board b = new Board(null);
            b.pins = true;
            b.size(vw, vh, n);
            float w = b.laneX(1, n) - b.laneX(0, n);
            must(vh > vw ? w >= 68 : Math.abs(w * n - vw) < 0.1f, "deitado, a esteira vai de uma beira à outra: " + n + " pistas de " + w);
            must(b.pads[0][0] - w / 2 >= 0 && b.pads[n - 1][0] + w / 2 <= vw, n + " pistas de " + w + " numa tela de " + vw);
            for (int l = 0; l < n; l++) for (float x = -0.42f; x < 0.5f; x += 0.42f) for (float y = -14; y <= 14; y += 14)
                must(b.touch(b.pads[l][0] + x * w, b.pads[l][1] + y) == 1 << l, "pista " + l + " de " + n + ", dedo em " + x + " " + y);
            for (float y = 0; y < vh; y += 7) for (float x = 0; x < vw; x += 7) must(Integer.bitCount(b.touch(x, y)) < 2, "um dedo, uma pista");
            must(b.touch(vw / 2, b.pads[0][1] * 0.6f) == 0 && b.touch(vw / 2, vh - 4) != 0, "alto e pé da esteira");
        }
        System.out.println("  ok   pinos: cada dedo aperta a pista debaixo dele, tela " + (int) vw + "x" + (int) vh);
    }

    /** Uma música inteira com um dedo em cada pino, notas longas também. */
    private static void play(float vw, float vh, int lanes) throws Exception {
        boolean up = vh > vw;
        Phone p = phone(vw, vh, prefs("diff", "3", "lanes", "" + lanes, "speed", "1", "pins", "1"));
        p.g.open("coco-do-lobisomem", 3, lanes, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        Rules r = p.g.rules;
        for (Rules.Note n : r.notes) { n.to = n.from = null; n.tie = n.moon = 0; }      // os slides e as ligadas nos pinos estão em GlideCheck; as luas, em MoonsCheck
        List<int[]> down = new ArrayList<>();
        int next = 0; boolean seen = false, star = false;
        while (p.g.screen == Game.Screen.PLAY) {
            for (; next < r.notes.length && r.notes[next].ms <= p.snd.pos; next++) for (int l = 0; l < lanes; l++) if ((r.notes[next].mask >> l & 1) != 0) {
                float[] q = p.g.board.pads[l];
                p.g.touch(l + 1, q[0] + 9, q[1] - 12, 0); down.add(new int[] {l, (int) p.snd.pos + Math.max(40, r.notes[next].sus - 80)});
            }
            for (int i = down.size() - 1; i >= 0; i--) {
                float[] q = p.g.board.pads[down.get(i)[0]];
                if (down.get(i)[1] <= p.snd.pos) p.g.touch(down.remove(i)[0] + 1, 0, 0, 2); else p.g.touch(down.get(i)[0] + 1, q[0] + 40, q[1] + 6, 1);      // o dedo escorrega para o vizinho e continua na pista em que desceu
            }
            p.step(33);
            if (!seen && p.snd.pos > 17000) { p.shot((up ? "em-pe-" : "pinos-") + lanes); seen = true;
                if (lanes == 5) {                               // placar da sala de oito, com a esteira larga
                    Board.Mate m = p.g.board.mate = new Board.Mate();
                    m.crowd = new Board.Mate[8];
                    for (int i = 0; i < 8; i++) { Board.Mate q = m.crowd[i] = new Board.Mate(); q.name = i == 0 ? "Você" : "Mamulengo " + i; q.pic = "saci"; q.score = 13000 - 900 * i; q.how = i == 6 ? 1 : 0; }
                    p.step(16); p.shot((up ? "em-pe-" : "pinos-") + "turma"); p.g.board.mate = null;
                }
            }
            if (!star && r.sp >= Rules.SP_MIN && !r.spOn) { if (up) { p.shot("em-pe-dale-" + lanes); p.tap(vw - Hud.DALE_X, vh - Hud.DALE_Y); } else p.tap(vw - 60, 90); must(r.spOn, "soltar o Star Power"); star = true; }
        }
        must(r.misses == 0 && r.hits == r.notes.length && star, lanes + " pistas: " + r.hits + "/" + r.notes.length + ", " + r.misses + " erros");
        System.out.println("  ok   " + (up ? "em pé" : "deitado, nos pinos") + ": " + r.hits + " notas em " + lanes + " pistas, tela " + (int) vw + "x" + (int) vh);
    }

    /** A nota longa que escapou segue na esteira, apagada, até acabar de passar: a que ninguém tocou e a que soltaram no meio. */
    private static void lost() throws Exception {
        Phone p = phone(800, 360, prefs("pins", "1", "lanes", "4"));
        p.g.open("coco-do-lobisomem", 0, 4, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        org.json.JSONArray one = new org.json.JSONArray();
        for (int ms : new int[] {4000, 9000, 20000}) { org.json.JSONArray n = new org.json.JSONArray(p.g.chart.notes.getJSONArray(0).getJSONArray(0).toString()); one.put(n.put(0, ms).put(1, 2500).put(2, 0).put(4, 4)); }
        p.g.chart.notes.put(0, one);
        p.g.restart();
        Rules r = p.g.rules;
        float x = p.g.board.pads[2][0], y = p.g.board.pads[2][1];
        for (int k = 0; k < 2; k++) {
            int at = k == 0 ? 4000 : 9000;
            if (k == 1) { p.until(() -> p.snd.pos >= at, 8, "nota"); p.g.touch(1, x, y, 0); for (int i = 0; i < 30; i++) p.step(16); p.g.touch(1, x, y, 2); }
            p.until(() -> p.snd.pos >= at + 900, 16, "passar");
            must(r.notes[k].st == (k == 0 ? 2 : 1) && r.first == k + 1, "nota " + k + ": " + r.notes[k].st);
            p.shot("longa-perdida-" + k);
            must(gray(p, 400 + (x - 400) / 1.335f + 2.4f, 246), "a nota longa perdida sumiu da esteira: " + k);
            p.until(() -> p.snd.pos >= at + 3400, 16, "acabar");
            must(!gray(p, 400 + (x - 400) / 1.335f + 2.4f, 246), "a nota longa perdida não acaba: " + k);
        }
        p.g.close();
        System.out.println("  ok   nota longa perdida: apagada na esteira até o fim dela");
    }

    /** A fita cinza da nota apagada passa por este ponto da tela. */
    private static boolean gray(Phone p, float x, float y) {
        java.awt.image.BufferedImage i = new java.awt.image.BufferedImage((int) p.vw * 2, (int) p.vh * 2, java.awt.image.BufferedImage.TYPE_INT_ARGB);
        p.draw(i, 2);
        int c = i.getRGB((int) (x * 2), (int) (y * 2)), r = c >> 16 & 255, g = c >> 8 & 255, b = c & 255;
        return Math.abs(r - 90) < 16 && Math.abs(g - 84) < 16 && Math.abs(b - 88) < 16;
    }

    /** Com a mão na câmera e a tela em pé: o botão na lista, o quadrinho fora da esteira, e o toque nos pinos não vale. */
    private static void hand() throws Exception {
        Phone.camera = true; Phone p = phone(440, 978, prefs("mao", "1 0", "lanes", "4", "pins", "1")); Phone.camera = false;
        p.g.go(Game.Screen.OPTIONS); p.step(16); p.shot("em-pe-mao-opcoes");
        p.g.open("coco-do-lobisomem", 1, 4, 1);
        for (int i = 0; i < 40; i++) { p.step(16); Thread.sleep(3); }
        p.page0.say("pronto"); p.page0.open(); p.step(16);
        must(p.g.screen == Game.Screen.PLAY && p.g.board.pins, "com a mão, em pé: " + p.g.screen);
        while (p.snd.pos < 9000) p.step(16);
        int was = p.g.rules.misses;
        p.g.touch(0, p.g.board.pads[1][0], p.g.board.pads[1][1], 0); p.step(16); p.step(16);
        must(p.g.rules.held == 0 && p.g.rules.misses == was, "o toque no pino valeu com a mão ligada");
        p.g.touch(0, 0, 0, 3); p.shot("em-pe-mao");
        turn(p, 800, 360); must(p.g.screen == Game.Screen.PAUSE && !p.g.board.pins, "deitado, com gestos, a esteira é a estreita: " + p.g.screen);
        p.g.key(Game.Key.BACK); p.step(16); p.step(16);
        turn(p, 440, 978); p.g.go(Game.Screen.SONGS); p.step(16); p.shot("em-pe-mao-musicas");
        p.g.close();
        System.out.println("  ok   com a mão, em pé");
    }

    /** Duas notas vizinhas ficam vizinhas, e saem com dois dedos; de três em diante, dois dedos e arrastar. Toque entre o cenário e os pinos não faz nada. */
    private static void chords(float vw, float vh) throws Exception {
        Phone p = phone(vw, vh, prefs("pins", "1", "lanes", "5", "moon", "0"));      // aqui, só as combinações
        p.g.open("coco-do-lobisomem", 3, 5, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        org.json.JSONArray all = p.g.chart.notes.getJSONArray(3), few = new org.json.JSONArray();
        int[] masks = {3, 6, 12, 24, 7, 28, 31};
        for (int i = 0, last = 0; i < all.length(); i++) if (all.getJSONArray(i).getInt(0) - last >= 700) { last = all.getJSONArray(i).getInt(0); few.put(all.getJSONArray(i).put(1, 0).put(5, masks[few.length() % 7])); }
        p.g.chart.notes.put(3, few);
        p.g.restart();
        Rules r = p.g.rules;
        for (int k = 0; k < 14; k++) {
            Rules.Note n = r.notes[k];
            p.until(() -> p.snd.pos >= n.ms, 16, "nota");
            must(k % 7 < 4 ? n.mask == masks[k % 7] && n.pull == null : Integer.bitCount(n.mask) == 2 && n.pull != null, "combinação " + k + ": " + Integer.toBinaryString(n.mask));
            for (int l = 0; l < 5; l++) if ((n.mask >> l & 1) != 0) p.g.touch(l, p.g.board.pads[l][0], p.g.board.pads[l][1], 0);
            p.step(16);
            if (k == 4) { p.step(30); p.shot(vh > vw ? "em-pe-arrastar" : "pinos-arrastar"); }
            for (int l = 0; l < 5; l++) if (n.pull != null && (n.mask >> l & 1) != 0) {
                int s = Thumbs.side(l, 5), d = n.pull[s];
                p.g.touch(l, p.g.board.pads[l][0] + (d == Thumbs.IN ? s == 0 ? 60 : -60 : d == Thumbs.OUT ? s == 0 ? -60 : 60 : 0), p.g.board.pads[l][1] - (d == Thumbs.UP ? 60 : d == Thumbs.DOWN ? -60 : 0), 1);
            }
            p.step(16);
            for (int l = 0; l < 5; l++) p.g.touch(l, 0, 0, 2);
            p.step(16);
            must(r.misses == 0 && r.hits == k + 1, "combinação " + k + ": " + r.hits + " acertos, " + r.misses + " erros");
        }
        double was = r.score;
        p.tap(vw / 2, p.g.board.pads[0][1] * (vh > vw ? 0.52f : 0.62f));
        must(r.misses == 0 && r.score == was && !r.spOn && p.g.screen == Game.Screen.PLAY, "toque no meio da esteira");
        System.out.println("  ok   combinações: vizinhas com dois dedos, três ou mais de arrastar, tela " + (int) vw + "x" + (int) vh);
    }

    /** Girar no meio da música pausa, e a partida continua de onde estava, com a esteira do outro jeito. */
    private static void spin() throws Exception {
        Phone p = phone(440, 978, prefs("lanes", "4"));
        p.g.open("coco-do-lobisomem", 1, 4, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        while (p.snd.pos < 9000) p.step(16);
        Rules r = p.g.rules; r.rock = 900;
        for (float[] s : new float[][] {{800, 360}, {440, 978}}) {
            double at = p.snd.pos; long score = r.score; int hits = r.hits, miss = r.misses;
            turn(p, s[0], s[1]);
            must(p.g.screen == Game.Screen.PAUSE && !p.snd.on, "girar pausa: " + p.g.screen);
            must(p.g.board.pins == s[1] > s[0], "em pé, sempre nos pinos; deitado, só para quem escolheu");
            p.shot(s[1] > s[0] ? "em-pe-pausa" : "girou-pausa");
            tap(p, 100, (360 - 286) / 2f + 240);
            must(p.g.screen == Game.Screen.PLAY && p.g.rules == r && Math.abs(p.snd.pos - at) < 60 && r.score == score && r.hits == hits && r.misses <= miss + 1, "voltar: " + at + " -> " + p.snd.pos);
            for (int i = 0; i < 30; i++) p.step(16);
        }
        must(!p.g.hold(), "abre deitado, sem ninguém escolher");
        System.out.println("  ok   girar no meio da música: pausa e continua com os mesmos pontos");
    }

    /** Os menus em pé, só com o dedo. */
    private static void menus() throws Exception {
        for (float vh : new float[] {978, 782, 587}) {
            Map<String, String> prefs = prefs("lanes", "4");
            Phone p = phone(440, vh, prefs);
            String to = vh == 978 ? "em-pe-" : vh == 782 ? "em-pe-curto-" : "em-pe-tablete-";
            p.shot(to + "menu");
            for (int i = 0; i < 60 && p.g.screen == Game.Screen.MENU; i++) p.tap(150, i * vh / 60);
            must(p.g.screen == Game.Screen.SONGS, "Jogo Rápido é a primeira linha: " + p.g.screen);
            p.shot(to + "musicas");
            p.g.go(Game.Screen.OPTIONS); p.step(16);
            Check.option(p, "pins"); must("1".equals(prefs.get("pins")), "ligar Tocar nos pinos: " + prefs);
            p.shot(to + "opcoes");
            Check.option(p, "up"); must("1".equals(prefs.get("up")) && p.g.hold(), "pedir a tela em pé: " + prefs);
            Check.option(p, "up"); must("0".equals(prefs.get("up")) && !p.g.hold(), "voltar a deitar");
            for (String k : new String[] {"bar", "buzz", "shake", "space"}) { Check.subject(p, k); p.shot(to + "opcoes-" + k); }
            Check.shutOptions(p); must(p.g.screen == Game.Screen.MENU, "Voltar: " + p.g.screen);
            if (vh < 700) continue;
            for (Game.Screen s : new Game.Screen[] {Game.Screen.ABOUT, Game.Screen.STUDIO, Game.Screen.FACES, Game.Screen.PADS, Game.Screen.SPACE}) { p.g.go(s); p.step(16); p.shot(to + s.name().toLowerCase()); }
            p.g.go(Game.Screen.MENU); p.step(16);
            p.g.open("coco-do-lobisomem", 1, 4, 0);
            p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
            if (vh == 978) for (int[] t : new int[][] {{700, 0}, {1000, 1}, {650, 2}, {1500, 3}}) { for (int i = 0; i < t[0]; i += 16) p.step(16); p.shot("em-pe-entrada-" + t[1]); }
            while (p.g.screen == Game.Screen.PLAY) p.step(33);
            for (int i = 0; i < 80; i++) p.step(16);
            p.shot(to + "fim");
            must(p.g.screen == Game.Screen.END, "resumo em pé: " + p.g.screen);
            p.g.toMenu(); p.step(16); p.step(16);
            p.tap(440 - 30 * p.g.zoom, 30 * p.g.zoom); must(p.g.screen == Game.Screen.LIFE, "o rosto do menu abre a página: " + p.g.screen);
            for (int i = 0; i < 5; i++) { tap(p, -198 + i * 80 + 38, 180 - LifeScreen.UP_H / 2 + 94); must(p.g.person.tab == i, "aba " + i + " em pé"); p.shot(to + "vida-" + i); }
        }
        Check.fresh = true;
        Phone p = phone(440, 978, prefs());
        Check.fresh = false;
        for (int i = 0; i < 40; i++) p.step(16);
        must(p.g.screen == Game.Screen.INTRO, "a primeira abertura é a apresentação");
        p.shot("em-pe-ola");
        tap(p, 0, 236 + 124); must(p.g.screen == Game.Screen.TRAIN, "Vamos tocar abre o treino: " + p.g.screen);
        while (p.g.intro.lesson.now < 2480) p.step(16);
        p.shot("em-pe-treino");
        IntroCheck.lesson(p, 0, false); must(p.g.intro.lesson.at == 1, "apertar");
        IntroCheck.lesson(p, 1, false); must(p.g.intro.lesson.at == 2, "segurar");
        while (p.g.intro.lesson.now < 2300) p.step(16);
        p.shot("em-pe-treino-arrastar");
        IntroCheck.lesson(p, 2, false); must(p.g.intro.page.equals("musica"), "arrastar: " + p.g.intro.page);
        p.shot("em-pe-musica");
        p.tap(440 - 60 * p.g.zoom, 30 * p.g.zoom); must(p.g.screen != Game.Screen.INTRO, "Pular");
        System.out.println("  ok   menus em pé: lista, opções, treino, pausa e fim, em três alturas de tela");
    }

    private static void rooms() throws Exception {
        Phone p = phone(440, 978, prefs("name", "Ana"));
        p.join(); p.web = true;
        p.g.go(Game.Screen.ONLINE); p.step(16); p.shot("em-pe-wifi");
        tap(p, -100, 35 + 146);
        p.until(() -> p.g.roomCode() != null, 16, "abrir a sala na Wi-Fi");
        p.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); p.step(16);
        p.shot("em-pe-sala");
        p.g.go(Game.Screen.VOICE); p.step(16); p.shot("em-pe-voz");
        p.g.go(Game.Screen.ROOM); p.step(16);
        must(!p.g.hold(), "na sala, ninguém pediu a tela em pé");
        p.g.close();
        Check.place = new DiscCheck.Folder(new File(Check.out, "disco-em-pe"));
        Phone d = phone(440, 978, prefs("up", "1"));
        Check.place = null;                       // do Estúdio: o disco, a limpeza, o editor e os recordes
        d.g.go(Game.Screen.STUDIO); d.step(16); if (d.g.disc.can()) { d.g.disc.open(); d.step(16); d.shot("em-pe-disco"); d.g.disc.close(); }
        d.g.space.open(); d.step(16); must(d.g.screen == Game.Screen.SPACE, "limpeza em pé"); d.shot("em-pe-espaco");
        d.g.records.open(d.g.lib.songs.get(0), 1, 4); d.step(16); must(d.g.screen == Game.Screen.RANK, "recordes em pé: " + d.g.screen); d.shot("em-pe-recordes");
        d.g.go(Game.Screen.EDITOR); must(!d.g.hold(), "o editor abre deitado"); d.g.go(Game.Screen.MENU); must(d.g.hold(), "e fora dele a tela volta a ficar em pé");
        d.g.close();
        Check.server = "http://127.0.0.1:9";                // ninguém atende: as mensagens entram à mão
        Phone w = phone(440, 978, prefs("name", "Ana"));
        w.web = true;
        w.g.go(Game.Screen.ONLINE); w.step(16); w.shot("em-pe-online");
        w.g.lobby.open(); w.step(16); w.shot("em-pe-salas-vazia");
        String some = "{\"id\":\"%d\",\"name\":\"Mamulengo Cismado\",\"pic\":\"saci\",\"open\":%s,\"song\":\"coco-do-lobisomem\",\"mode\":\"dupla\",\"lanes\":3}";
        w.g.lobby.list = new org.json.JSONArray("[" + String.format(some, 1, "true") + "," + String.format(some, 2, "false") + "," + String.format(some, 3, "true") + "," + String.format(some, 4, "true") + "," + String.format(some, 5, "true") + "]");
        w.step(16); w.shot("em-pe-salas");
        String who = "{\"name\":\"%s\",\"diff\":1,\"ready\":false,\"online\":true}";
        for (String l : new String[] {String.format(who, "Ana"), String.format(who, "Ana") + "," + String.format(who, "Zeca")}) {
            w.g.net.inbox.add(new org.json.JSONObject("{\"t\":\"room\",\"room\":\"FOGO\",\"you\":0,\"key\":\"k\",\"phase\":\"sala\",\"open\":true,\"met\":true,\"three\":true,\"song\":\"" + w.g.lib.songs.get(0).id + "\",\"mode\":\"dupla\",\"lanes\":3,\"players\":[" + l + "]}"));
            w.step(16); w.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); w.step(16);
            must(w.g.screen == Game.Screen.ROOM, "sala pública em pé: " + w.g.screen);
            w.shot("em-pe-sala-" + l.split("name").length);
        }
        StringBuilder all = new StringBuilder(String.format(who, "Ana"));
        for (int i = 2; i < 8; i++) all.append(",").append(String.format(who, "Mamulengo " + i));
        w.g.net.inbox.add(new org.json.JSONObject("{\"t\":\"room\",\"room\":\"FOGO\",\"you\":0,\"key\":\"k\",\"phase\":\"sala\",\"open\":true,\"met\":true,\"three\":true,\"size\":8,\"sizes\":[2,3,4,6,8],\"arrows\":\"com\",\"hands\":\"cada\",\"song\":\"" + w.g.lib.songs.get(0).id + "\",\"mode\":\"duelo\",\"lanes\":3,\"players\":[" + all + "]}"));
        w.step(16); must(w.g.roomSize() == 8, "sala de oito em pé"); w.shot("em-pe-sala-8");
        w.g.close();
        System.out.println("  ok   salas em pé: a lista, a pública e a de dois");
    }
}
