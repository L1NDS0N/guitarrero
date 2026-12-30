package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;

/** O que Away mostra e conta com o jogo fora da tela (#123): andamento, parar, avisos e a tela aonde o toque leva. */
final class AwayCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static void file(Check.Phone p, File raw, String song, String name) throws Exception {
        File f = File.createTempFile("entra", ".tmp", p.studio);
        if (song == null) Files.write(f.toPath(), new byte[10]); else Files.write(f.toPath(), Files.readAllBytes(new File(raw, song + ".raw").toPath()));
        p.g.bring(f, name, null, null);
    }
    private static int left(File d) { int n = 0; for (File f : d.listFiles()) if (f.getName().endsWith(".tmp")) n++; return n; }

    static void run(File raw) throws Exception {
        File dir = new File(Check.out, "fora");
        if (dir.exists()) for (File d : new File[] {new File(dir, "charts"), dir}) for (File f : d.listFiles()) f.delete();
        dir.mkdirs();
        Map<String, String> prefs = new HashMap<>();
        final Check.Phone p = Check.phone(dir, prefs);
        p.step(16);

        // Duas músicas são um trabalho só
        p.hold = true;
        file(p, raw, "coco-do-lobisomem", "Zé - Coco.mp3"); file(p, raw, "baiao-do-quintal", "Trio - Baião.mp3");
        must(p.jobs.size() == 1, "um trabalho para a fila: " + p.jobs.size());
        Job j = p.jobs.get(0);
        must(j.title().equals("Coco") && j.text().equals("Escutando: 0%. 0 de 2 prontas") && j.at.equals("fila"), "andamento: " + j.title() + " | " + j.text());
        p.hold = false;
        p.until(() -> j.done() > 0.3 && j.text().matches("(Separando os instrumentos|Escrevendo as notas): \\d+%(\\. [01] de 2 prontas?)?"), 1, "andar");
        p.until(() -> p.jobs.isEmpty(), 16, "acabar");
        must(p.told.toString().equals("[Coco está pronta | Falta 1 na fila., 2 músicas prontas para tocar | ]"), "aviso do fim: " + p.told);

        // Falhou, e uma só
        p.told.clear(); file(p, raw, null, "ruim.mp3"); p.until(() -> p.jobs.isEmpty(), 16, "falhar");
        must(p.told.get(0).equals("A música não entrou | ruim: O aparelho não abriu este arquivo."), "aviso da falha: " + p.told);

        // Parar pela notificação larga a fila inteira e não deixa sobra; a próxima começa de novo
        p.told.clear(); p.held = false; p.hold = true;
        file(p, raw, "coco-do-lobisomem", "Outra.mp3"); file(p, raw, "baiao-do-quintal", "Mais uma.mp3");
        p.until(() -> p.held, 16, "começar a primeira");       // antes disso não há o que esperar parar
        p.jobs.get(0).stop();
        must(p.jobs.get(0).text().equals("Parando..."), "parando");
        p.hold = false;
        p.until(() -> p.jobs.isEmpty(), 16, "parar");
        must(p.told.get(0).isEmpty() && !p.g.studio.busy && p.g.studio.list().size() == 2 && left(dir) == 0, "parar: " + p.told + p.g.studio.list().size() + " " + left(dir));
        must(p.g.studio.status.equals("Parado: o que faltava não entrou."), p.g.studio.status);

        // Refazer: pronto, e parado sem mexer nas notas
        Studio.Item x = p.g.studio.list().get(0);
        x.gen = 0;
        p.g.visit("notas " + x.id); p.step(16);
        must(p.g.screen == Game.Screen.STUDIO && p.g.redo.of == x, "o toque abre o cartão das notas");
        p.told.clear(); p.hold = true;
        p.tap(400, 30 + 162); p.step(16); p.tap(500, 30 + 262); p.step(16);
        must(p.jobs.size() == 1 && p.jobs.get(0).at.equals("fila") && p.jobs.get(0).text().equals("Refazendo as notas: 0%"), "trabalho de refazer");
        p.jobs.get(0).stop(); p.hold = false;
        p.until(() -> p.jobs.isEmpty(), 16, "parar de refazer");
        must(p.told.get(0).isEmpty() && x.rev == 0, "parado, ficam as de antes: " + p.told);
        p.step(16); p.tap(400, 30 + 162); p.step(16); p.tap(500, 30 + 262); p.step(16);
        p.until(() -> p.jobs.isEmpty() && x.rev == 1, 16, "refazer");
        must(p.told.get(1).equals("Notas novas prontas | Coco"), "aviso das notas: " + p.told);

        // Outro instrumento: pronto, e sem internet
        p.g.visit("instrumento " + x.id); p.step(16);
        must(p.g.parts.of == x && p.g.redo.of == null, "o toque abre o cartão dos instrumentos");
        p.told.clear();
        p.tap(400 + 100, 30 + 76 + 18);                     // Fazer baixo
        p.until(() -> x.has("baixo") && p.jobs.isEmpty(), 16, "fazer o baixo");
        p.offline = true; p.step(50); p.tap(400 - 100, 30 + 76 + 42 + 18);        // Fazer bateria
        p.until(() -> p.told.size() == 2, 16, "sem internet");
        must(p.told.get(0).equals("Notas de baixo prontas | Coco") && p.told.get(1).startsWith("Não deu para fazer as notas de bateria | Coco: "), "avisos dos instrumentos: " + p.told);

        // O toque não larga a partida, e o que não existe não vai a lugar nenhum
        p.g.parts.back(); p.g.visit("versao"); p.step(16);
        must(p.g.screen == Game.Screen.ABOUT, "tela da versão: " + p.g.screen);
        for (String to : new String[] {"", "nada", "notas"}) { p.g.toMenu(); p.g.visit(to); p.step(16); must(p.g.screen == (to.equals("notas") ? Game.Screen.STUDIO : Game.Screen.MENU), "visita a '" + to + "': " + p.g.screen); }
        p.g.toMenu(); p.g.auto = true; p.g.begin();
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "tocar");
        p.g.pause(); p.g.visit("estudio"); p.step(16);
        must(p.g.screen == Game.Screen.PAUSE, "a partida em pausa continua lá: " + p.g.screen);
        p.g.toMenu(); p.g.editor.open(x); p.step(16);
        must(p.g.screen == Game.Screen.EDITOR, "abrir o editor: " + p.g.screen);
        p.g.visit("notas " + x.id); p.step(16);
        must(p.g.screen == Game.Screen.EDITOR, "o que se edita não se perde: " + p.g.screen);
        System.out.println("  ok   fora da tela: andamento, parar, avisos de pronto e de falha, e o toque abre a tela certa");
    }
}
