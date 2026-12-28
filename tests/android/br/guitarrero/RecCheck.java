package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;

/** Gravar tocando no editor (#48): com os polegares, no Difícil, em 4 cordas; depois com o teclado, o controle e a guitarrinha. */
final class RecCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static String notes(Check.Phone p) { return new JSONArray(p.g.editor.desk.doc.notes[p.g.editor.desk.d]).toString(); }
    private static void key(Check.Phone p, Game.Key... l) { for (Game.Key k : l) { p.g.key(k); p.step(16); } }
    /** Anda até a música chegar a ms, para quem ouve offset atrasado. */
    private static void to(Check.Phone p, double ms) { while (p.snd.pos - p.g.offset() * p.snd.rate < ms) p.step(4); }
    private static float pad(Check.Phone p, int l, int n) { return 6 + (p.vw - 12) * (l + 0.5f) / n; }
    private static void rec(Check.Phone p) { p.tap(p.vw - 40, 340); must(p.g.editor.rec.on && p.snd.on, "gravar"); }
    private static void stop(Check.Phone p) { p.tap(p.vw - 70, 24); must(!p.g.editor.rec.on && !p.snd.on, "parar"); }

    static void run(File raw) throws Exception {
        File dir = new File(Check.out, "gravar");
        StudioCheck.clean(dir); dir.mkdirs();
        Map<String, String> prefs = new HashMap<>();
        prefs.put("offset", "80"); prefs.put("lanes", "4");
        for (int vw : new int[] {640, 800}) thumbs(raw, new File(dir, "" + vw), prefs, vw);
        others(raw, new File(dir, "outros"));
        System.out.println("  ok   gravar: com os polegares, teclado, controle e guitarrinha, com o atraso descontado; trocar, somar, jogar fora e salvar");
    }
    private static Studio.Item song(Check.Phone p, File raw, File dir) throws Exception {
        File in = new File(dir, "entra.tmp");
        Files.copy(new File(raw, "coco-do-lobisomem.raw").toPath(), in.toPath());
        Studio.Item x = p.g.studio.add(in, "Coco", "Zé", Studio.TAB, "coco|1", p.decoder(), v -> true);
        p.g.editor.open(x);
        p.until(() -> p.g.editor.desk != null, 16, "abrir o editor");
        return x;
    }

    private static void thumbs(File raw, File dir, Map<String, String> prefs, int vw) throws Exception {
        dir.mkdirs();
        final Check.Phone p = Check.phone(dir, prefs, vw);
        final Editor e = p.g.editor;
        Studio.Item x = song(p, raw, dir);
        final String px = "-" + vw, first = p.g.studio.now(x).toString();
        final Edit was = e.desk.doc;
        final double[] b = new double[60];
        for (int i = 0; i < b.length; i++) b[i] = was.beats[i];
        e.desk.pick(2); e.at = 8 * 192; p.step(16);
        p.shot("gravar-botao" + px);
        rec(p);
        must(Math.abs(p.snd.pos - 80 - (b[8] - 4 * (b[9] - b[8]))) < 60, "quatro batidas antes: " + p.snd.pos + " para " + b[8]);
        p.g.touch(0, pad(p, 3, 4), 320, 0); p.step(16); p.g.touch(0, pad(p, 3, 4), 320, 2);         // na contagem não conta
        to(p, b[6] - 100); p.shot("gravar-contagem" + px);
        // Polegar esquerdo, direito, os dois juntos, um que segura, e um dedo que escorrega de um botão para o outro
        to(p, b[8] - 30); p.g.touch(0, pad(p, 0, 4), 320, 0); to(p, b[8] + 60); p.g.touch(0, pad(p, 0, 4), 320, 2);
        to(p, b[9] + 25); p.g.touch(1, pad(p, 3, 4), 320, 0); to(p, b[9] + 90); p.g.touch(1, pad(p, 3, 4), 320, 2);
        to(p, b[10]); p.g.touch(0, pad(p, 1, 4), 320, 0); to(p, b[10] + 20); p.g.touch(1, pad(p, 2, 4), 320, 0); p.step(16); p.shot("gravar-tocando" + px); p.g.touch(0, pad(p, 1, 4), 320, 2); p.g.touch(1, pad(p, 2, 4), 320, 2);
        to(p, b[11]); p.g.touch(0, pad(p, 0, 4), 320, 0); to(p, b[13] - 20);
        must(e.desk.shown().at(2, 11 * 192)[1] > 192 && e.desk.doc == was, "a longa cresce enquanto se segura, e nada mudou ainda");
        p.shot("gravar-segurando" + px); p.g.touch(0, pad(p, 0, 4), 320, 2);
        to(p, b[14]); p.g.touch(0, pad(p, 2, 4), 320, 0); to(p, b[15]); p.g.touch(0, pad(p, 3, 4), 320, 1); to(p, b[15] + 60); p.g.touch(0, pad(p, 3, 4), 320, 2);
        to(p, b[16] + 100);
        stop(p);
        final String want = "[1536,0,1],[1728,0,16],[1920,0,6],[2112,384,1],[2688,168,4],[2880,0,16]";
        String now = notes(p);
        must(now.contains(want), "o que se tocou: " + now);
        must(e.dialog() && e.at == 8 * 192 && e.desk.past.size() == 1, "havia notas: pergunta; e o risco volta ao começo");
        p.shot("gravar-trocar" + px);
        key(p, Game.Key.OK);
        must(!e.dialog() && notes(p).equals(now) && e.told.startsWith("Gravadas 6 notas"), "ficam só as tocadas: " + e.told);
        p.step(16); p.shot("gravar-pronto" + px);
        int out = 0; for (int[] n : was.notes[2]) if (n[0] <= 1512 || n[0] >= 2904) out++;
        must(e.desk.doc.notes[2].length == 6 + out && Arrays.deepEquals(e.desk.doc.notes[3], was.notes[3]), "só o trecho, e só esta dificuldade");
        p.tap(p.vw - 340, 24);
        must(e.desk.doc == was && !e.dirty(), "um Desfazer tira tudo");
        // De novo: somar, e jogar fora
        for (int k = 1; k < 3; k++) {
            e.at = 8 * 192; p.step(16); rec(p);
            to(p, b[9]); p.g.touch(0, pad(p, 0, 4), 320, 0); p.step(40); p.g.touch(0, pad(p, 0, 4), 320, 2);
            to(p, b[12]); p.g.touch(0, pad(p, 0, 4), 320, 0); p.step(40); p.g.touch(0, pad(p, 0, 4), 320, 2);
            stop(p);
            int left = e.desk.doc.notes[2].length;
            must(e.dialog(), "pergunta");
            for (int i = 0; i < k; i++) key(p, Game.Key.DOWN);
            key(p, Game.Key.OK);
            if (k == 1) { must(e.desk.doc.notes[2].length > left && e.desk.past.size() == 1 && (e.desk.doc.at(2, 9 * 192)[2] & 1) != 0, "somar"); p.tap(p.vw - 340, 24); }
            must(e.desk.doc == was && !e.dirty(), "como estava: " + k);
        }
        // Gravar e salvar passa pelo caminho de sempre: instrumento em uso, versão gerada guardada, outra versão das notas
        e.at = 8 * 192; p.step(16); rec(p); to(p, b[10]); p.g.touch(0, pad(p, 3, 4), 320, 0); p.step(40); p.g.touch(0, 0, 0, 3); p.step(900); stop(p);
        if (e.dialog()) key(p, Game.Key.OK);
        must(e.dirty(), "gravada"); p.tap(p.vw - 50, 24);
        must(!e.dirty() && x.rev == 1 && x.hand && !x.back.isEmpty(), "salvar: " + e.told + " " + x.rev);
        must(Edit.open(p.g.studio.now(x)).at(2, 1920)[2] == 16, "no arquivo");
        p.g.studio.undo(x);
        must(p.g.studio.now(x).toString().equals(first), "a versão gerada volta");
    }

    private static void others(File raw, File dir) throws Exception {
        dir.mkdirs();
        Map<String, String> prefs = new HashMap<>();
        prefs.put("lanes", "5"); prefs.put("offset", "100");
        final Check.Phone p = Check.phone(dir, prefs, 640);
        final Editor e = p.g.editor;
        song(p, raw, dir);
        final int[] b = e.desk.doc.beats;
        e.desk.pick(0); e.desk.doc.notes[0] = new int[0][]; e.desk.div = 8;
        // Devagar, do começo da música: o atraso do aparelho vale metade em ms de música
        p.tap(385, 301); p.tap(385, 301);
        must(!p.snd.on, "a velocidade não toca");
        e.typed('r', false); p.step(16);
        must(e.rec.on && p.snd.rate == 0.5f, "R grava: " + p.snd.rate);
        to(p, b[1]); p.g.pad(4, true); p.step(16); p.shot("gravar-cinco-640"); p.g.pad(4, false);                         // teclado e controle
        to(p, b[2]); p.g.colors.color(2, true); p.step(16); p.g.colors.color(2, false);                  // guitarrinha e MIDI, pela cor
        must(p.g.colors.playing(), "a guitarrinha não anda no menu");
        key(p, Game.Key.OK, Game.Key.DOWN);
        must(e.rec.on, "OK e setas não param");
        to(p, b[3]); p.g.pad(0, true); to(p, b[4]); key(p, Game.Key.START);
        must(!e.rec.on && !p.snd.on && !e.dialog(), "Start para, e sem notas no lugar não há o que perguntar");
        must(notes(p).startsWith("[[192,0,16],[384,0,4],[576,192,1]]"), "gravado: " + notes(p));
        p.step(16); p.shot("gravar-vazia-640");
        // Fora da frente, para e guarda; sem tocar nada, nada muda
        String now = notes(p);
        e.typed('r', false); p.step(16); p.step(500); p.g.pause(); p.step(16);
        must(!e.rec.on && notes(p).equals(now) && e.told.equals("Nada foi gravado."), "nada tocado: " + e.told);
        // Até o fim da música
        e.at = e.desk.doc.end() - 300; p.step(16); e.typed('r', false); p.step(16);
        for (int i = 0; i < 3000 && e.rec.on; i++) p.step(16);
        must(!e.rec.on && !p.snd.on, "a música acaba, e a gravação também");
    }
}
