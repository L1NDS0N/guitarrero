package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Acordes, letra e batidas no editor (#48), com o dedo a 640x360 e com o controle; o que se salva aparece na partida, e a versão gerada volta. */
final class TracksCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static float px(Check.Phone p, double ms) { return p.g.editor.ox + (float) p.g.editor.x(p.g.editor.desk.shown().tick(ms)); }
    private static final float BAND = 49 + 19 + 60, FOOT = 322 + 18, HEAD = 283 + 18;
    /** Botão i, de n iguais, da fileira de baixo. */
    private static void foot(Check.Phone p, int i, int n) { p.tap(6 + (p.vw - 12) / n * (i + 0.5f), FOOT); }
    private static void turn(Check.Phone p, int mode) { p.tap(520, HEAD); p.tap(mode % 2 == 0 ? 190 : 450, mode < 2 ? 190 : 240); must(p.g.editor.desk.mode == mode, "assunto " + mode + ": " + p.g.editor.desk.mode); }
    private static void drag(Check.Phone p, float x, float tx, float y) { p.g.touch(0, x, y, 0); p.step(16); p.g.touch(0, (x + tx) / 2, y, 1); p.step(16); p.g.touch(0, tx, y, 1); p.step(16); p.g.touch(0, tx, y, 2); p.step(16); }

    static void run(File raw) throws Exception {
        File dir = new File(Check.out, "faixas");
        StudioCheck.clean(dir); dir.mkdirs();
        Map<String, String> prefs = new HashMap<>();
        final Check.Phone p = Check.phone(dir, prefs, 640);
        final Game g = p.g;
        File in = new File(dir, "entra.tmp");
        Files.copy(new File(raw, "coco-do-lobisomem.raw").toPath(), in.toPath());
        final Studio.Item x = g.studio.add(in, "Coco", "Zé", Studio.TAB, "coco|1", p.decoder(), v -> true);
        g.studio.addPart(x, "baixo", p.decoder(), (v, t) -> true);
        final String first = g.studio.now(x).toString(), low = Library.text(new java.io.FileInputStream(new File(dir, x.others.get("baixo").chart)));
        final String best = "best2/" + x.map() + "/1/4";
        prefs.put(best, "5000 4 90");
        final Editor e = g.editor;
        e.open(x);
        p.until(() -> e.desk != null, 16, "abrir o editor");

        // Acordes: escolher, trocar, pôr, arrastar, tirar e voltar atrás
        turn(p, 1);
        p.shot("faixas-acordes-640");
        int n = e.desk.doc.chords.ms.length, a = e.desk.doc.chords.ms[1];
        must(n > 3, "acordes do gerador: " + n);
        e.at = e.desk.doc.tick(a); p.step(16);
        p.tap(px(p, a) + 5, BAND);
        must(e.desk.item() == 1 && e.desk.ms == a, "escolher pelo começo");
        String was = e.desk.doc.chords.name[1];
        foot(p, 0, 5); p.shot("faixas-trocar-640");
        String want = e.desk.doc.chords.guesses(1).get(0);
        key(p, Game.Key.OK);
        must(e.desk.doc.chords.name[1].equals(want) || e.desk.doc.chords.ms.length < n, "trocar " + was + " por " + want);
        p.tap(300, 24);
        must(e.desk.doc.chords.name[1].equals(was), "desfazer a troca");
        p.typed = "Bb7";
        p.tap(px(p, a + 700), BAND); int at = e.desk.ms;
        foot(p, 1, 5);
        p.shot("faixas-por-640"); p.tap(400, 225); p.step(16);        // Outro, escrito
        must(java.util.Arrays.asList(e.desk.doc.chords.name).contains("Bb7"), "pôr um acorde em " + at);
        int k = java.util.Arrays.asList(e.desk.doc.chords.name).indexOf("Bb7"), t = e.desk.doc.chords.ms[k];
        p.tap(px(p, t), BAND);
        drag(p, px(p, t), px(p, t) + 40, BAND);
        must(e.desk.doc.chords.ms[k] > t && e.desk.doc.chords.name[k].equals("Bb7"), "arrastar o começo: " + t + " para " + e.desk.doc.chords.ms[k]);
        foot(p, 3, 5);
        must(e.desk.doc.chords.ms[k] == t, "Mover volta um passo");
        p.shot("faixas-acorde-novo-640");
        foot(p, 2, 5);
        must(!java.util.Arrays.asList(e.desk.doc.chords.name).contains("Bb7"), "tirar");
        p.tap(300, 24);
        must(e.dirty() && !e.desk.renoted(), "só os acordes mudaram");

        // Letra: colar, marcar tocando, mudar as palavras
        turn(p, 2);
        p.shot("faixas-letra-vazia-640");
        foot(p, 6, 7); p.shot("faixas-letra-de-onde-640");
        p.pasted = "Quem vem lá na beira do rio\n[Refrão]\nÉ o coco do lobisomem\nQue de noite muda de nome e corre atrás de quem não sabe cantar\nÊ coco, ê lua cheia";
        key(p, Game.Key.OK);                                // Colar o texto
        p.step(16);
        must(e.desk.doc.lyrics.size() == 4, "colar: " + e.told);
        p.shot("faixas-colada-640");
        foot(p, 0, 7);
        must(p.snd.on && e.at < 200, "marcar toca do começo");
        int[] hit = new int[4];
        for (int i = 0; i < 4; i++) {
            for (int q = 0; q < 90 + i * 10; q++) p.step(16);
            if (i == 1) p.shot("faixas-marcando-640");
            if (i == 2) key(p, Game.Key.OK); else { p.g.touch(0, 320, 170, 0); p.step(16); p.g.touch(0, 320, 170, 2); }
            hit[i] = (int) e.desk.doc.lyrics.get(i).start;
            must(Math.abs(hit[i] - p.snd.pos) < 20, "verso " + i + " na hora do toque: " + hit[i] + ", " + p.snd.pos);
        }
        must(!p.snd.on && e.told.startsWith("Letra marcada"), "no último, para sozinho: " + e.told);
        p.step(16);
        p.shot("faixas-marcada-640");
        List<Lyrics.Line> l = e.desk.doc.lyrics;
        for (int i = 0; i < 4; i++) must(l.get(i).start == hit[i] && (i == 3 || l.get(i).end <= l.get(i + 1).start), "o que se marcou fica");
        p.typed = "É o coco do  lobisomem, ê";
        p.tap(px(p, l.get(1).start) + 30, BAND);
        foot(p, 1, 7); p.step(16);
        must(e.desk.doc.lyrics.get(1).text.equals("É o coco do lobisomem, ê"), "mudar as palavras");
        foot(p, 5, 7);
        must(e.desk.doc.lyrics.get(1).start == hit[1] + 100, "um passo para depois");

        found(p);

        // Batidas: o compasso começa noutro lugar; as notas não mudam, e os recordes ficam
        turn(p, 3);
        p.shot("faixas-batidas-640");
        e.desk.ms = e.desk.doc.beats[2]; e.at = 2 * 192; p.step(16);
        p.tap(60, FOOT);                                    // Compasso aqui
        must(e.desk.doc.bars[1] == 2 && e.desk.doc.bars[2] == 6, "compasso aqui: " + java.util.Arrays.toString(java.util.Arrays.copyOf(e.desk.doc.bars, 4)));
        p.tap(190, FOOT); p.shot("faixas-por-compasso-640"); key(p, Game.Key.BACK);
        p.shot("faixas-batida-640");
        must(!e.desk.renoted(), "mudar o compasso não muda as notas");
        p.tap(590, 24);
        must(!e.dirty() && !e.dialog() && x.rev == 0 && x.hand && !x.back.isEmpty() && prefs.containsKey(best) && best.contains(x.map()), "salvo sem zerar os recordes: " + e.told);
        JSONObject c = g.studio.now(x), other = new JSONObject(Library.text(new java.io.FileInputStream(new File(dir, x.others.get("baixo").chart)))), old = new JSONObject(first);
        for (String q : new String[] {"chords", "lyrics", "beats", "bars"}) must(other.get(q).toString().equals(c.get(q).toString()), "o baixo recebeu " + q);
        must(other.get("notes").toString().equals(new JSONObject(low).get("notes").toString()) && c.get("notes").toString().equals(old.get("notes").toString()), "as notas não mudaram");
        must(c.getJSONArray("lyrics").length() == 4 && c.get("bars").toString().startsWith("[0,2,6"), "arquivo");

        // Bater o andamento: toques de 500 em 500 ms, na música toda
        p.tap(590, FOOT); p.shot("faixas-andamento-640");
        key(p, Game.Key.OK);
        must(p.snd.on, "bater com a música");
        for (int i = 0; i < 6; i++) { p.step(500 - 32); p.tap(320, 170); if (i == 4) p.shot("faixas-batendo-640"); }
        p.tap(590, FOOT);
        must(!p.snd.on && e.dialog(), "parar pergunta");
        p.shot("faixas-bateu-640");
        key(p, Game.Key.OK);
        int[] b = e.desk.doc.beats;
        must(b[20] - b[12] == 4000 && e.desk.renoted(), "120 por minuto: " + (b[20] - b[12]));
        p.tap(300, 24);
        must(!e.dirty(), "desfazer o andamento");

        // Testar daqui mostra a letra e os acordes; sair e jogar também
        turn(p, 0);
        e.desk.pick(3); e.at = e.desk.doc.tick(hit[0] - 300); p.step(16);
        p.tap(490, 24);
        must(g.screen == Game.Screen.PLAY && g.board.lyrics.size() >= 4, "a letra aparece no teste: " + g.screen);
        for (int i = 0; i < 170; i++) p.step(16);
        p.shot("faixas-teste-640");
        key(p, Game.Key.START); p.tap(290, 270);
        must(g.screen == Game.Screen.EDITOR, "de volta");
        p.tap(40, 24);
        must(g.screen == Game.Screen.STUDIO, "sair");
        p.step(16);
        g.auto = true;
        g.open(x.id, 1, 4, 0);
        p.until(() -> g.screen == Game.Screen.PLAY, 16, "abrir a música");
        must(g.board.lyrics.size() >= 4 && g.board.lyrics.get(0).start == hit[0] && g.chart.raw.name.length == c.getJSONArray("chords").length(), "letra e acordes na partida: " + g.board.lyrics.size() + " " + g.chart.raw.name.length + " " + c.getJSONArray("chords").length() + " " + (g.board.lyrics.isEmpty() ? 0 : g.board.lyrics.get(0).start) + " " + hit[0]);
        p.until(() -> p.snd.pos > hit[1] + 600, 16, "tocar");
        p.shot("faixas-partida-640");

        // Refazer as notas guarda o que é da pessoa, e a versão gerada volta inteira
        g.studio.update(x, p.decoder(), (v, w) -> true, true);
        JSONObject again = g.studio.now(x);
        for (String q : new String[] {"lyrics", "beats", "bars"}) must(again.get(q).toString().equals(c.get(q).toString()), "refazer manteve " + q);
        must(c.getJSONArray("mended").length() > 0, "o editor diz quais acordes são da pessoa");
        for (int i = 0; i < c.getJSONArray("mended").length(); i++) { String own = null; for (int j = 0; j < c.getJSONArray("chords").length(); j++) if (c.getJSONArray("chords").getJSONArray(j).getInt(0) == c.getJSONArray("mended").getInt(i)) own = c.getJSONArray("chords").getJSONArray(j).toString(); must(own != null && again.get("chords").toString().contains(own), "refazer manteve o acorde " + own); }
        g.studio.undo(x);
        must(g.studio.now(x).toString().equals(c.toString()), "voltar às de antes");
        pads(raw);
        System.out.println("  ok   faixas: acordes, letra marcada no toque, compasso e andamento, com o dedo e com o controle, salvos nos dois instrumentos e na partida");
    }
    private static void key(Check.Phone p, Game.Key... l) { for (Game.Key k : l) { p.g.key(k); p.step(16); } }

    /** Procurar na internet, num servidor de mentira: a lista, a escolhida tocando do primeiro verso, e Desfazer. */
    private static void found(Check.Phone p) throws Exception {
        final Editor e = p.g.editor;
        com.sun.net.httpserver.HttpServer s = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        s.createContext("/", x -> {
            String one = "{\"trackName\":\"Coco\",\"artistName\":\"Zé\",\"duration\":%d,\"syncedLyrics\":%s,\"plainLyrics\":\"%s\"}";
            byte[] b = ("[" + String.format(one, 40, "null", "Quem vem lá\\nÉ o coco") + "," + String.format(one, 75, "\"[00:09.00]Quem vem lá na beira do rio de noite sem saber cantar o coco da lua\\n[00:12.00]É o coco\"", "") + "]").getBytes("UTF-8");
            x.sendResponseHeaders(200, b.length); x.getResponseBody().write(b); x.close();
        });
        s.start();
        String was = Lyrics.api; Edit before = e.desk.doc; int steps = e.desk.past.size();
        Lyrics.api = "http://127.0.0.1:" + s.getAddress().getPort();
        try {
            foot(p, 6, 7); p.tap(190, 210);
            p.until(() -> e.dialog(), 16, "letras achadas: " + e.told);
            p.shot("faixas-letras-achadas-640");
            key(p, Game.Key.OK);
            must(p.snd.on && e.desk.doc.lyrics.size() == 2 && e.desk.doc.lyrics.get(0).start == 11000 && Math.abs(p.snd.pos - 9500) < 60, "a escolhida toca de pouco antes do primeiro verso: " + p.snd.pos);
            for (int i = 0; i < 100; i++) p.step(16);
            p.shot("faixas-letra-conferindo-640");
            p.tap(300, 24);
            must(!p.snd.on && e.desk.doc == before && e.desk.past.size() == steps, "Desfazer volta à letra de antes");
        } finally { Lyrics.api = was; s.stop(0); }
    }

    /** Só com o controle, e só com o teclado; a versão gerada volta como era. */
    private static void pads(File raw) throws Exception {
        File dir = new File(Check.out, "faixas-controle");
        StudioCheck.clean(dir); dir.mkdirs();
        final Check.Phone p = Check.phone(dir, new HashMap<>());
        File in = new File(dir, "entra.tmp");
        Files.copy(new File(raw, "baiao-do-quintal.raw").toPath(), in.toPath());
        Studio.Item x = p.g.studio.add(in, "Baião", "", Studio.TAB, "b|1", p.decoder(), v -> true);
        String first = p.g.studio.now(x).toString();
        final Editor e = p.g.editor;
        e.open(x);
        p.until(() -> e.desk != null, 16, "abrir");
        e.typed('a', false); p.step(16); key(p, Game.Key.RIGHT, Game.Key.OK);
        must(e.desk.mode == 1, "assunto pelo teclado: " + e.desk.mode);
        key(p, Game.Key.RIGHT, Game.Key.RIGHT);
        int ms = e.desk.ms;
        must(ms > 0 && Math.abs(e.at - e.desk.doc.tick(ms)) < 1, "as setas andam");
        e.typed('n', false); p.step(16); must(e.dialog(), "N pergunta o acorde"); key(p, Game.Key.OK);
        must(e.desk.dirty && e.desk.item() >= 0, "pôr pelo teclado");
        String now = e.desk.doc.chords.json().toString();
        e.typed('>', false); p.step(16); must(!e.desk.doc.chords.json().toString().equals(now), "Shift e seta movem");
        e.typed('z', true); p.step(16); must(e.desk.doc.chords.json().toString().equals(now), "Ctrl Z");
        e.typed('a', false); p.step(16); key(p, Game.Key.DOWN, Game.Key.OK);
        must(e.desk.mode == 3, "batidas: " + e.desk.mode);
        e.typed('+', false); p.step(16); must(e.desk.renoted(), "todas para depois, com as notas");
        p.g.pad(1, true); p.g.pad(1, false); p.step(16);        // L1: esta batida, para antes
        p.shot("faixas-controle");
        key(p, Game.Key.BACK); must(e.dialog(), "sair pergunta"); key(p, Game.Key.OK);
        must(p.g.screen == Game.Screen.STUDIO && x.rev == 1 && x.hand, "salvar e sair: " + p.g.screen + " " + x.rev);
        p.g.studio.undo(x);
        must(p.g.studio.now(x).toString().equals(first), "a versão gerada volta como era");
    }
}
