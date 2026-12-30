package br.guitarrero;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

/** A apresentação e as dicas (#86): primeira vez, pular, arquivo ruim, cancelar, importar no meio, e quem já joga. */
final class IntroCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static void clean(File d) { File[] l = d.listFiles(); if (l != null) for (File f : l) { clean(f); f.delete(); } }
    private static byte[] raw;
    private static Object[] song(String name) throws IOException {
        File f = File.createTempFile("intro", ".raw", Check.out);
        Files.write(f.toPath(), name.startsWith("nada") ? new byte[200] : raw);
        return new Object[] {f, name, null, null};
    }
    private static Check.Phone phone(float vw, Map<String, String> prefs, boolean fresh, boolean clean) throws Exception {
        Check.studioDir = new File(Check.out, "estudio-apresenta");
        Check.studioDir.mkdirs();
        if (clean) clean(Check.studioDir);
        Check.fresh = fresh;
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        Check.fresh = false;
        p.step(16);
        return p;
    }
    private static void press(Check.Phone p, String page) throws Exception { p.until(() -> p.g.intro.page.equals(page), 16, "tela " + page + ", ficou em " + p.g.intro.page); }

    /** Toca o passo certo: aperta na hora, segura as compridas e arrasta para onde a seta aponta. */
    static void lesson(Check.Phone p, int at, boolean pad) {
        int[] button = {0, 1, 2, 3, 4};
        for (int i = 0; i < 2000 && p.g.intro.lesson != null && p.g.intro.lesson.at == at; i++) {
            Intro.Lesson l = p.g.intro.lesson;
            for (Rules.Note n : l.rules.notes) for (int k = 0; k < 4; k++) if ((n.mask >> k & 1) != 0) {
                double t = l.now - n.ms;
                float[] b = p.g.board.pads[k];
                int side = Thumbs.side(k, 4);
                float dx = n.pull == null || n.pull[side] == 0 ? 0 : side == 0 ? 45 : -45;
                if (t >= -8 && t < 8) { if (pad) p.g.pad(button[k], true); else p.g.touch(k, b[0], b[1], 0); }
                if (!pad && dx != 0 && t >= 60 && t < 76) p.g.touch(k, b[0] + dx, b[1], 1);
                double up = n.pull != null ? 200 : n.sus + 90;
                if (t >= up && t < up + 16) { if (pad) p.g.pad(button[k], false); else p.g.touch(k, b[0] + dx, b[1], 2); }
            }
            p.step(16);
        }
    }

    private static void first() throws Exception {
        float vw = 780, cx = vw / 2, mid = cx - 92 + 186;
        Map<String, String> prefs = new HashMap<>();
        Check.Phone p = phone(vw, prefs, true, true);
        must(p.g.screen == Game.Screen.INTRO && p.g.intro.page.equals("ola"), "a primeira abertura é a apresentação: " + p.g.screen);
        must(!p.snd.night, "os sons do menu na apresentação");
        for (int i = 0; i < 40; i++) p.step(16);
        p.shot("intro-ola");
        must(!prefs.containsKey("intro"), "só vale como vista depois de pular ou de chegar à música");
        p.tap(mid, 310);
        must(p.g.screen == Game.Screen.TRAIN, "Vamos tocar abre o treino");
        while (p.g.intro.lesson.now < 2480) p.step(16);
        p.shot("intro-treino");
        while (p.g.intro.lesson.end == 0) p.step(16);
        must(!p.g.intro.lesson.ok && p.g.intro.lesson.says().startsWith("Quase"), "sem tocar, o passo não sai");
        for (int i = 0; i < 70; i++) p.step(16);
        must(p.g.intro.lesson.at == 0 && p.g.intro.lesson.end == 0, "o passo se repete");
        lesson(p, 0, false); must(p.g.intro.lesson.at == 1, "apertar");
        lesson(p, 1, false); must(p.g.intro.lesson.at == 2, "segurar");
        while (p.g.intro.lesson.now < 2300) p.step(16);
        p.shot("intro-arrastar");
        lesson(p, 2, false);
        must(p.g.screen == Game.Screen.INTRO && p.g.intro.page.equals("musica") && "1".equals(prefs.get("intro")), "arrastar: " + p.g.intro.page);
        p.shot("intro-musica");
        p.files = Arrays.asList(new Object[][] {{null, "sumiu.mp3", null, null}});
        p.tap(mid, 259); press(p, "musica");
        p.until(() -> !p.g.intro.bad.isEmpty(), 16, "aviso do arquivo que não deu para ler");
        p.files = Arrays.asList(new Object[][] {song("nada.mp3")});
        p.tap(mid, 259); p.until(() -> p.g.intro.bad.contains("não abriu este arquivo"), 16, "aviso do arquivo ruim: " + p.g.intro.bad);
        p.shot("intro-ruim");
        p.files = Arrays.asList(new Object[][] {song("Trio - Coco Novo.mp3")});
        p.hold = true; p.tap(mid, 259); press(p, "espera"); p.shot("intro-espera");
        p.g.key(Game.Key.OK); p.step(16); p.hold = false;                     // Cancelar, que é o botão da tela
        must(p.g.intro.page.equals("musica") && p.g.intro.bad.isEmpty(), "cancelar: " + p.g.intro.page + " " + p.g.intro.bad);
        p.until(() -> !p.g.studio.busy, 16, "a conversão parar");
        must(p.g.studio.list().isEmpty() && p.g.studio.status.isEmpty(), "cancelada não entra na lista: " + p.g.studio.status);
        p.files = Arrays.asList(new Object[][] {song("Trio - Coco Novo.mp3")});
        p.hold = true; p.tap(mid, 259); press(p, "espera");
        p.jobs.get(0).stop(); p.hold = false;               // o Parar da notificação
        press(p, "musica");
        must(p.g.intro.bad.startsWith("Parado. ") && p.g.studio.list().isEmpty(), "parar pela notificação: " + p.g.intro.bad);
        p.files = Arrays.asList(new Object[][] {song("Trio - Coco Novo.mp3")});
        p.tap(mid, 259); press(p, "pronta"); p.shot("intro-pronta");
        p.tap(cx - 92 + 90, 310);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "tocar a própria música");
        must(p.g.rules.diff == 1 && p.g.rules.lanes == 4 && p.g.song.title.equals("Coco Novo") && "1".equals(prefs.get("diff")), "a primeira partida é no Médio, em 4: " + p.g.rules.diff + " " + p.g.song.title);
        must(phone(vw, prefs, true, false).g.screen == Game.Screen.MENU, "não volta sozinha");
        System.out.println("  ok   apresentação: treino repete até sair, arquivo ruim avisa, cancelar não guarda, a música da pessoa abre no Médio, em 4");
    }

    private static void skip() throws Exception {
        float vw = 640, cx = vw / 2, mid = cx + 94, x = (vw - 480) / 2 + 12 * 0.9375f + 11.25f;
        Map<String, String> prefs = new HashMap<>();
        Check.Phone p = phone(vw, prefs, true, true);
        p.tap(mid, 310); p.shot("intro-treino-16x9");
        p.tap(vw - 60, 30);                                 // três toques: Vamos tocar, Pular treino, Escolher
        must(p.g.intro.page.equals("musica"), "pular o treino: " + p.g.intro.page);
        p.files = Arrays.asList(new Object[][] {song("Trio - Coco Novo.mp3")});
        p.hold = true; p.tap(mid, 259); press(p, "espera");
        p.g.key(Game.Key.BACK); p.step(16); p.hold = false;                 // o voltar do Android pula, e a conversão segue
        must(p.g.screen == Game.Screen.MENU, "voltar pula: " + p.g.screen);
        Check.Phone q = p;
        p.until(() -> q.g.tips.showing().equals("aviso"), 16, "aviso de que ficou pronta");
        p.shot("intro-aviso");
        must(p.g.studio.list().size() == 1, "a conversão seguiu sozinha");

        prefs = new HashMap<>();
        p = phone(vw, prefs, true, true);
        p.tap(vw - 60, 30);
        must(p.g.screen == Game.Screen.MENU && "1".equals(prefs.get("intro")), "pular na primeira tela");
        must(p.snd.night, "pulou para um menu mudo");
        p.step(16); Check.plank(p, 0); p.step(16); p.shot("intro-convite");
        for (int i = 0; i < 12 && p.g.screen == Game.Screen.SONGS; i++) { p.g.key(Game.Key.UP); p.step(16); }
        p.g.lib.songs.subList(1, p.g.lib.songs.size()).clear(); p.step(16); p.shot("intro-convite-grande");      // como no APK, com uma música só
        for (int i = 0; i < 60; i++) p.step(16);
        Check.on(p, Steps.INVITE);
        must(p.g.intro.page.equals("musica"), "o convite da lista: " + p.g.screen);
        p.g.key(Game.Key.BACK); p.step(16);
        must(p.g.screen == Game.Screen.SONGS, "volta para onde estava");
        p.g.key(Game.Key.BACK); p.step(16);
        p.g.key(Game.Key.UP); p.step(16);                   // o controle aparece: a dica dele
        must(p.g.tips.showing().equals("controle") && prefs.get("tips").equals("controle"), "dica do controle: " + prefs.get("tips"));
        p.shot("intro-dica-controle");
        Check.plank(p, p.g.optionsLine());
        must(p.g.screen == Game.Screen.OPTIONS && p.g.tips.showing().isEmpty(), "uma dica por visita");
        Check.option(p, "rever");
        must(p.g.intro.page.equals("ola"), "ver de novo: " + p.g.screen);
        p.tap(mid, 310);
        p.g.pad(0, true); p.step(16); p.g.pad(0, false); p.step(16);          // no controle são dois passos
        must(p.g.intro.lesson.mode.equals("pad") && p.g.intro.lesson.count() == 2, "treino no controle");
        while (p.g.intro.lesson.now < 2300) p.step(16);
        p.shot("intro-treino-controle");
        while (p.g.intro.lesson.end == 0) p.step(16);
        for (int i = 0; i < 70; i++) p.step(16);
        lesson(p, 0, true); lesson(p, 1, true);
        must(p.g.intro.page.equals("musica"), "treino no controle até o fim: " + p.g.intro.page);
        p.tap(cx - 92 + 280, 317);
        Check.Phone h = p;
        p.until(() -> h.g.screen == Game.Screen.PLAY, 16, "tocar a da casa");
        must(p.g.rules.diff == 1 && p.g.song.root == null, "a da casa, no Médio");
        System.out.println("  ok   pular a apresentação: três toques até o arquivo, conversão segue sem a tela, convite na lista, rever em Opções, controle");
    }

    private static void known() throws Exception {
        Map<String, String> prefs = new HashMap<>();
        prefs.put("best2/coco-do-lobisomem/1/5", "900 3"); prefs.put("diff", "1");
        Check.Phone p = phone(800, prefs, true, true);
        must(p.g.screen == Game.Screen.MENU && "1".equals(prefs.get("intro")) && "1".equals(prefs.get("diff")), "quem já joga não é interrompido");
        must(p.snd.night, "o jogo abriu com o menu mudo (#51)");
        p.join(); p.step(16);
        Check.plank(p, 1);
        must(p.g.screen == Game.Screen.ONLINE && p.g.tips.showing().equals("wifi"), "dica da Wi-Fi: " + p.g.screen + " " + p.g.tips.showing());
        p.step(16); p.shot("dica-wifi");
        must(p.g.tips.room(800, 430) > 0 && p.g.tips.room(800, 590) > 0 && p.g.tips.room(800, 572) > 0, "a dica não cobre a folha");
        p.g.key(Game.Key.BACK); p.step(16); p.g.key(Game.Key.DOWN); p.step(16);
        must(p.g.tips.showing().isEmpty(), "uma dica por visita");

        // Tela curta: a dica vem na frente, e só ela responde
        prefs = new HashMap<>(); prefs.put("intro", "1");
        p = phone(640, prefs, true, true);
        Check.plank(p, p.g.optionsLine()); p.step(16); p.shot("dica-tela-curta");
        must(p.g.tips.showing().equals("opcoes"), "dica das opções: " + p.g.screen);
        p.tap(100, 66); must(!"0".equals(prefs.get("bar")), "a folha de trás não responde");
        p.g.key(Game.Key.UP); p.step(16); p.g.key(Game.Key.OK); p.step(16);
        must(p.g.screen == Game.Screen.OPTIONS && p.g.tips.showing().isEmpty(), "Entendi, no controle");

        // Na sala da Wi-Fi, com música própria no aparelho: o convite para o bloco. Sem ela, nada
        for (boolean mine : new boolean[] {false, true}) {
            prefs = new HashMap<>(); prefs.put("intro", "1"); prefs.put("tips", "wifi letras"); prefs.put("name", "Zeca");
            Check.Phone q = phone(800, prefs, true, true);
            q.web = true; q.join();
            if (mine) { Object[] s = song("Trio - Coco Novo.mp3"); q.g.bring((File) s[0], (String) s[1], null, null); q.until(() -> !q.g.studio.busy, 16, "converter"); }
            Check.plank(q, 1); q.step(16);
            q.tap(300, (360 - 290) / 2f + 124 + 23);         // Abrir sala na Wi-Fi
            q.until(() -> q.g.screen == Game.Screen.ROOM, 16, "abrir a sala");
            q.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); q.step(16);          // o que a página da ligação diz ao abrir
            q.g.talk.served = true;                         // o anfitrião só responde com duas pessoas; aqui basta a tela
            for (int i = 0; i < 5; i++) q.step(16);
            must(q.g.tips.showing().equals(mine ? "bloco" : ""), "dica do bloco, com música própria " + mine + ": " + q.g.tips.showing() + " músicas " + q.g.studio.list().size() + " " + q.g.studio.status + " ligação " + q.g.talk.ok + q.g.talk.served);
            if (mine) q.shot("dica-bloco");
            q.g.close();
        }
        System.out.println("  ok   dicas: quem já joga não é interrompido; uma por visita, do lado da folha; a do bloco só com música própria");
    }

    static void all(File dir) throws Exception {
        byte[] b = Files.readAllBytes(new File(dir, "coco-do-lobisomem.raw").toPath());
        raw = Arrays.copyOf(b, b.length * 2 / 5 / 2 * 2);
        first(); skip(); known();
    }
}
