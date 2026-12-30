package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;

/** A fila do Estúdio (#156): vários pedidos seguidos, tirar, parar, tentar de novo, o jogo que fecha no meio e continua depois, e as antigas todas de uma vez. */
final class QueueCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static void file(Check.Phone p, File raw, String song, String name) throws Exception {
        File f = File.createTempFile("entra", ".tmp", p.studio);
        Files.write(f.toPath(), Files.readAllBytes(new File(raw, song + ".raw").toPath()));
        p.g.bring(f, name, null, null);
    }
    private static int sounds(File dir) { String[] l = new File(dir, "fila").list(); return l == null ? 0 : l.length; }
    /** O botão da direita da linha n da fila. */
    private static void row(Check.Phone p, int n) { p.tap(710, 68 + n * 41 + 18); p.step(16); }

    private static boolean prior(String name, int want) { for (Thread t : Thread.getAllStackTraces().keySet()) if (t.getName().equals(name) && t.getPriority() == want) return true; return false; }

    static void run(File raw) throws Exception {
        File dir = new File(Check.out, "fila");
        if (dir.exists()) for (File d : new File[] {new File(dir, "charts"), new File(dir, "fila"), dir}) if (d.isDirectory()) for (File f : d.listFiles()) f.delete();
        dir.mkdirs();
        Map<String, String> prefs = new HashMap<>();
        final Check.Phone p = Check.phone(dir, prefs);
        p.step(16); p.g.visit("fila"); p.step(16);
        must(p.g.queue.open, "o toque no aviso abre a fila"); p.shot("fila-vazia");

        // Duas para trazer, e a do meio sai antes da vez
        p.hold = true;
        file(p, raw, "coco-do-lobisomem", "Zé - Coco.mp3"); file(p, raw, "baiao-do-quintal", "Trio - Sai.mp3"); file(p, raw, "baiao-do-quintal", "Trio - Baião.mp3");
        p.until(() -> p.jobs.size() == 1 && p.jobs.get(0).title().equals("Coco"), 16, "começar");
        p.step(16); p.shot("fila");
        must(p.g.queue.left() == 3 && sounds(dir) == 3 && p.jobs.get(0).text().endsWith(". 0 de 3 prontas"), "três na fila: " + p.jobs.get(0).text());
        row(p, 1);
        must(p.g.queue.left() == 2 && sounds(dir) == 2, "tirar a do meio");
        p.hold = false; p.until(() -> !p.g.studio.busy, 16, "as duas"); p.step(16);
        must(p.g.studio.list().size() == 2 && sounds(dir) == 0 && p.told.toString().equals("[Coco está pronta | Falta 1 na fila., 2 músicas prontas para tocar | ]"), "prontas: " + p.told);

        // Refazer as duas e fazer um baixo: ninguém é recusado, e o trabalho é um só
        Studio.Item a = p.g.studio.list().get(0), b = p.g.studio.list().get(1);
        a.gen = b.gen = 2; p.g.studio.save(); p.told.clear(); p.hold = true; p.step(16);
        p.tap(400, 324); p.step(16); p.shot("fila-antigas");       // Atualizar as 2 antigas
        must(p.g.queue.left() == 0, "pergunta antes de pôr na fila");
        p.tap(500, 30 + 262); p.step(16);
        must(p.g.queue.left() == 2, "as antigas entraram: " + p.g.queue.left());
        p.g.queue.ask(Queue.PART, b, "baixo"); p.g.queue.ask(Queue.PART, b, "baixo");
        must(p.g.queue.left() == 3 && p.jobs.size() == 1, "o mesmo pedido duas vezes vale um: " + p.g.queue.left());
        must(p.g.redo.on(a) && p.g.redo.on(b), "a que espera a vez também não se edita");
        p.g.redo.open(b); p.step(16); p.shot("fila-cartao"); p.tap(400 - 100, 30 + 262); p.step(16);
        must(p.g.redo.of == null && p.g.queue.open, "Ver a fila");

        // O jogo fecha no meio: a fila fica guardada, e o jogo aberto de novo continua dela
        p.jobs.get(0).leave(); p.hold = false;
        Thread.sleep(300);
        must(a.rev == 0 && b.rev == 0, "fechado, ninguém mexeu nas notas");
        Check.Phone q = Check.phone(dir, prefs);
        q.step(16);
        must(q.g.queue.left() == 3 && q.g.studio.busy && q.jobs.size() == 1, "continua ao abrir: " + q.g.queue.left());
        q.until(() -> !q.g.studio.busy, 16, "acabar o que faltava");
        Studio.Item c = q.g.studio.find(a.id), d = q.g.studio.find(b.id);
        must(c.rev == 1 && d.rev == 1 && !c.stale() && !d.stale() && d.has("baixo") && q.told.toString().equals("[Fila pronta: 3 músicas | ]"), "refeitas depois de reabrir: " + q.told + c.rev + d.rev);
        q.g.visit("fila"); q.step(16); q.shot("fila-pronta");

        // O que ficou pronto se toca dali, no instrumento feito
        q.g.auto = true; row(q, 0);                        // a última que acabou: o baixo
        q.until(() -> q.g.screen == Game.Screen.PLAY, 16, "tocar da fila");
        q.step(16); must(prior("estudio", Thread.MIN_PRIORITY), "com música na esteira, a conversão cede a vez");
        must(q.g.song.id.equals(d.id) && d.part.equals("baixo"), "toca o baixo: " + d.part);
        q.g.toMenu(); q.step(16); q.step(16);

        // Sem internet não dá, a tela diz por quê, e De novo tenta outra vez
        q.g.visit("fila"); q.step(16); q.offline = true;
        q.g.queue.ask(Queue.PART, d, "bateria"); q.until(() -> !q.g.studio.busy, 16, "falhar"); q.step(16); q.shot("fila-falhou");
        must(!d.has("bateria"), "sem internet não faz");
        q.offline = false; row(q, 0); q.until(() -> d.has("bateria"), 16, "de novo"); q.until(() -> !q.g.studio.busy, 16, "acabar");

        // Uma música que derruba o jogo não prende a fila
        prefs.put("fila", "[{\"kind\":4,\"id\":\"" + d.id + "\",\"title\":\"Baião\",\"falls\":3,\"state\":1},{\"kind\":0,\"title\":\"Sumiu\",\"file\":\"entra9.tmp\",\"want\":\"guitarra\",\"state\":0},{\"kind\":2,\"id\":\"meu-nada\",\"part\":\"guitarra\",\"state\":0}]");
        Check.Phone r = Check.phone(dir, prefs);
        r.step(16);
        must(r.g.queue.left() == 0 && !r.g.studio.busy && r.jobs.isEmpty(), "a que derruba o jogo não recomeça sozinha");
        r.g.visit("fila"); r.step(16); r.shot("fila-caiu");
        r.tap(150, 324); r.step(16);
        must(prefs.get("fila").equals("[]"), "limpar a lista: " + prefs.get("fila"));
        System.out.println("  ok   fila: vários pedidos, tirar, continuar depois de fechar, refazer as antigas, tentar de novo e tocar o que ficou pronto");
    }
}
