package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.HashMap;
import java.util.Map;
import java.util.Random;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Um macaco com o celular na mão (#283): toca em botões, arrasta, vira, pausa e digita ao acaso, com músicas da pessoa, e nada pode derrubar o jogo. Metade das vezes, outra linha
 * toca e pausa ao mesmo tempo, como no Android, onde o toque e o desenho correm separados: foi aí que estavam as quedas.
 * Mais tempo ou outra semente: java ... br.guitarrero.Check macaco assets fotos roteiro.json SEGUNDOS SEMENTE
 */
final class MonkeyCheck {
    private static final Map<String, Integer> fell = new ConcurrentHashMap<>();
    private static void note(Throwable e, String where) {
        StringBuilder k = new StringBuilder(e.toString().replaceAll("[0-9]+", "N"));
        StackTraceElement[] l = e.getStackTrace();
        for (int i = 0; i < Math.min(8, l.length); i++) k.append("\n       ").append(l[i]);
        if (fell.merge(k.toString(), 1, Integer::sum) == 1) System.out.println("  QUEDA em " + where + ": " + k);
    }
    private static File songs(File dir) throws Exception {
        new File(dir, "charts").mkdirs();
        JSONArray l = new JSONArray();
        for (int i = 0; i < 6; i++) {
            String id = "meu-m" + (char) ('a' + i);
            Files.copy(new File("tests/songs/charts/coco-do-lobisomem.json").toPath(), new File(dir, "charts/" + id + ".json").toPath(), StandardCopyOption.REPLACE_EXISTING);
            Files.write(new File(dir, id + ".som").toPath(), new byte[400]);
            l.put(new JSONObject().put("id", id).put("title", "Música " + i).put("artist", i % 2 == 0 ? "Trio" : "Banda").put("genre", "").put("category", Studio.TAB).put("src", i + ".mp3|1").put("length_ms", 50000)
                .put("notes", new JSONArray(new int[] {40, 80, 120, 160})).put("bpm", 120).put("audio", id + ".som").put("chart", "charts/" + id + ".json").put("gen", Transcriber.GEN).put("part", "guitarra").put("rev", 1));
        }
        Files.write(new File(dir, "catalog.json").toPath(), new JSONObject().put("v", 1).put("lead_ms", 2000).put("silence_ms", 2000).put("categories", new JSONArray()).put("songs", l).toString().getBytes("UTF-8"));
        return dir;
    }
    private static final String[] TYPED = {"", "a", "Zé", "\uD83D\uDE00", "C#m7", "ABCD", "   ", "x y z 1 2 3"}, GO = {"estudio", "fila", "torneio", "jogadores", "versao", "pratica", "desafio", "turma", "musica meu-ma"};
    private static <T> T any(T[] l, Random r) { return l[r.nextInt(l.length)]; }

    static void run(int secs, long seed) throws Exception {
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> note(e, "linha " + t.getName()));
        long end = System.currentTimeMillis() + secs * 1000L;
        Map<String, Integer> visits = new TreeMap<>();
        int rounds = 0;
        for (; System.currentTimeMillis() < end; rounds++) round(new Random(seed * 1000 + rounds), rounds, end, visits);
        Thread.setDefaultUncaughtExceptionHandler(null);
        Check.must(fell.isEmpty(), fell.size() + " quedas diferentes, com a semente " + seed);
        Check.must(visits.size() > 8, "andou pouco: " + visits);
        System.out.println("  ok   macaco: " + rounds + " aberturas em " + secs + " s, " + visits.size() + " telas, nenhuma queda");
    }
    private static void round(Random r, int n, long end, Map<String, Integer> visits) throws Exception {
        final boolean both = n % 2 == 1;
        Map<String, String> prefs = new HashMap<>(Map.of("lanes", "" + (2 + r.nextInt(5)), "diff", "" + r.nextInt(4)));
        final Check.Phone p = Check.phone(songs(new File(Check.out, "macaco/" + n)), prefs, r.nextBoolean() ? 800 : 640);
        if (r.nextInt(3) == 0) turn(p);
        if (r.nextInt(3) == 0) p.join();
        final boolean[] stop = {false};
        final Random z = new Random(r.nextLong());
        final boolean fast = r.nextBoolean();
        Thread ui = new Thread(() -> {
            while (!stop[0]) try {
                Thread.sleep(z.nextInt(fast ? 2 : 40));
                int k = z.nextInt(fast ? 60 : 14);
                if (k == 0) p.g.pause();
                else if (k == 1) p.g.visit(any(GO, z));
                else if (k < 4) p.g.key(any(Game.Key.values(), z));
                else p.g.touch(z.nextInt(2), z.nextFloat() * p.vw, z.nextFloat() * p.vh, z.nextInt(3));
            } catch (InterruptedException e) { return; } catch (Throwable e) { note(e, "toque, em " + p.g.screen); }
        }, "toque");
        if (both) ui.start();
        for (int i = 0; i < 1500 && System.currentTimeMillis() < end; i++) {
            String where = p.g.screen + "", did = "";
            visits.merge(where, 1, Integer::sum);
            try {
                int k = r.nextInt(100);
                p.typed = any(TYPED, r);
                if (k < 62 && !p.g.buttons.isEmpty()) {
                    Game.Button b = p.g.buttons.get(r.nextInt(p.g.buttons.size()));
                    did = "botão " + b.text;
                    float x = (b.x + b.w / 2) * p.g.zoom, y = (b.y + b.h / 2 + p.g.lift()) * p.g.zoom;
                    p.g.touch(0, x, y, 0); p.step(16); p.g.touch(0, x, y, 2);
                } else if (k < 72) { Game.Key q = any(Game.Key.values(), r); did = "tecla " + q; p.g.key(q); }
                else if (k < 82) {
                    did = "arrasto";
                    float x = r.nextFloat() * p.vw, y = r.nextFloat() * p.vh;
                    p.g.touch(0, x, y, 0);
                    for (int j = 0; j < 5; j++) { p.g.touch(0, x += r.nextInt(80) - 40, y += r.nextInt(80) - 40, 1); p.step(16); }
                    p.g.touch(0, x, y, 2);
                } else if (k < 83) { did = "virar"; turn(p); }
                else if (k < 85) { did = "pausa"; p.g.pause(); }
                else if (k < 90) { did = "tempo"; for (int j = r.nextInt(60); j > 0; j--) p.step(50); }
                Game.Answer to = p.typing;
                if (to != null && r.nextInt(5) == 0) { did += " digita"; to.got(p.typed); }
                p.step(16 + r.nextInt(30));
            } catch (Throwable e) { note(e, where + " -> " + p.g.screen + ", " + did); break; }
        }
        stop[0] = true;
        if (both) ui.join();
        try { p.g.close(); } catch (Throwable e) { note(e, "fechar, em " + p.g.screen); }
    }
    private static void turn(Check.Phone p) { boolean up = p.vw == 440; p.vw = up ? 800 : 440; p.vh = up ? 360 : 978; p.g.size(p.vw, p.vh); }
}
