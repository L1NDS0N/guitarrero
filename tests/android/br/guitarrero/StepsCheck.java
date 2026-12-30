package br.guitarrero;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Jogar em três passos (#192): capas, perfil, instrumento, dificuldade e ajustes, com o dedo e com o controle, em cada tamanho de tela. */
final class StepsCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }

    static void run() throws Exception {
        for (float[] s : new float[][] {{800, 360}, {640, 360}, {960, 360}, {440, 978}, {440, 782}, {440, 700}}) finger(s[0], s[1]);
        pad();
        System.out.println("  ok   passos: capas, perfil, instrumento, dificuldade e ajustes em seis telas, com o dedo e com o controle");
    }
    /** Nada fora da tela, alvos de 48 dp e nenhum botão por cima do outro. */
    private static void tidy(Check.Phone p, String where) {
        float top = -p.g.lift - .5f, end = 360 + p.g.lift + .5f, wide = p.vw / p.g.zoom + .5f;
        for (int i = 0; i < p.g.buttons.size(); i++) {
            Game.Button b = p.g.buttons.get(i);
            must(b.x >= -.5f && b.y >= top && b.x + b.w <= wide + 130 && b.y + b.h <= end, where + ": sai da tela: " + b.text + " " + b.x + " " + b.y + " " + b.w + " " + b.h);
            must(b.h * p.g.zoom >= 41.9f && b.w * p.g.zoom >= 41.9f || b.x < 1 || b.x + b.w > wide - 1, where + ": alvo miúdo: " + b.text + " " + b.w + " x " + b.h);
            for (int j = 0; j < i; j++) { Game.Button c = p.g.buttons.get(j); must(Math.min(b.x + b.w, c.x + c.w) - Math.max(b.x, c.x) < 6 || Math.min(b.y + b.h, c.y + c.h) - Math.max(b.y, c.y) < 1.5f, where + ": " + b.text + " em cima de " + c.text); }
        }
    }
    private static Check.Phone phone(float vw, float vh, Map<String, String> prefs) throws Exception {
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        if (vh != 360) { p.vh = vh; p.g.size(vw, vh); }
        p.step(16);
        return p;
    }
    private static void finger(float vw, float vh) throws Exception {
        Map<String, String> prefs = new HashMap<>(Map.of("lanes", "4", "diff", "1"));
        Check.Phone p = phone(vw, vh, prefs);
        String to = "passo-" + (int) vw + "x" + (int) vh + "-";
        Steps s = p.g.steps;
        Check.plank(p, 0);
        must(p.g.screen == Game.Screen.SONGS && s.at == Steps.COVERS, "Jogo Rápido abre nas capas");
        for (int i = 0; i < 3; i++) p.step(16);
        p.shot(to + "capas"); tidy(p, to + "capas");
        // arrastar a fileira escolhe a do meio, e soltar não é toque
        String was = p.g.song.id;
        float k = p.g.zoom, y = (180 + p.g.lift) * k;
        p.g.touch(0, vw * .7f, y, 0); p.step(16);
        for (int i = 1; i <= 10; i++) { p.g.touch(0, vw * .7f - i * 15 * k, y, 1); p.step(16); }
        for (int i = 0; i < 12; i++) p.step(16);
        p.g.touch(0, vw * .7f - 150 * k, y, 2);
        for (int i = 0; i < 60; i++) p.step(16);
        must(!was.equals(p.g.song.id) && p.g.song == p.g.shown().get(1) && s.at == Steps.COVERS, "arrastar escolhe a vizinha: " + p.g.song.title);
        p.shot(to + "capas-2"); tidy(p, to + "capas, a segunda");
        // o grupo do alto
        Check.on(p, "Minhas"); p.step(16); must(p.g.shown().isEmpty() && Check.has(p, Steps.INVITE), "Minhas, vazia, convida"); p.shot(to + "minhas"); tidy(p, to + "minhas");
        String kept = p.g.song.id; Check.on(p, "Tocar"); must(p.g.screen == Game.Screen.SONGS && kept.equals(p.g.song.id), "sem música à vista, Tocar não toca");
        Check.on(p, "Todas"); p.step(16);
        // as letras pulam para a primeira de cada uma, e só as que existem na aba respondem
        Check.on(p, "X"); must(p.g.song.title.startsWith("X") && s.at == Steps.COVERS, "pular para o X: " + p.g.song.title);
        for (int i = 0; i < 60; i++) p.step(16);
        p.shot(to + "letras");
        Library.Song named = p.g.song; String name = named.title; int row = p.g.shown().indexOf(named);       // outro nome, ou outra ordem: as letras acompanham na hora
        named.title = "Zabumba"; p.step(16); must(Check.has(p, "Z") && !Check.has(p, "X"), "a letra do nome novo");
        named.title = name; List<Library.Song> list = p.g.lib.songs; Library.Song top = list.remove(0); list.add(top); p.step(16);
        Check.on(p, Find.initial(top.title)); must(Find.initial(p.g.song.title).equals(Find.initial(top.title)), "com a lista noutra ordem, a letra leva à música certa: " + p.g.song.title);
        list.remove(top); list.add(0, top); p.step(16); must(p.g.shown().indexOf(named) == row, "a ordem de antes");
        Check.on(p, "B"); must(p.g.song.title.startsWith("B"), "pular para o B: " + p.g.song.title);
        // procurar acha a cada letra, sem acento, e um toque leva ao perfil, mesmo fora da aba
        Check.on(p, "Minhas"); Check.on(p, "Procurar"); p.step(16); must(s.finding && p.typing != null, "abrir a busca chama o teclado"); p.step(16); p.shot(to + "procurar"); tidy(p, to + "procurar");
        p.typing.got("trio"); p.step(16); must(Check.has(p, "Trio Fogueira") && Check.has(p, "Coco do Lobisomem"), "achar o artista e as músicas dele"); p.shot(to + "achados"); tidy(p, to + "achados");
        float bottom = vw > 500 ? 220 : p.g.sh * .6f, seen = 1e9f;      // com o dedo, o último achado sobe até sair de baixo do teclado do aparelho
        for (int i = 0; i < 6; i++) { float q = p.g.zoom; p.g.touch(0, vw * .4f, 190 * q, 0); p.step(16); for (int j = 1; j <= 8; j++) { p.g.touch(0, vw * .4f, (190 - j * 15) * q, 1); p.step(16); } for (int j = 0; j < 12; j++) p.step(16); p.g.touch(0, vw * .4f, 70 * q, 2); for (int j = 0; j < 20; j++) p.step(16); }
        for (Game.Button b : p.g.buttons) if ("Xote da Lua Cheia".equals(b.text)) seen = b.y + b.h;
        must(s.finding && seen <= bottom, "o último achado ficou embaixo do teclado: " + seen + " de " + bottom); p.typing.got("trio "); p.step(16);
        Check.on(p, "Trio Fogueira"); p.step(16); must(!Check.has(p, "Trio Fogueira") && Check.has(p, "Frevo do Saci"), "tocar no artista deixa só as músicas dele"); p.shot(to + "artista");
        p.typing.got("zzz"); p.step(16); must(p.g.buttons.size() == 2 + p.g.doors().size(), "nada achado"); p.shot(to + "nada");
        p.typing.got("baiao"); p.step(16); Check.on(p, "Baião do Quintal"); p.step(16); must(s.at == Steps.SHEET && !s.finding && p.typing == null && p.g.song.title.equals("Baião do Quintal") && p.g.tabKey().equals("todas"), "do achado ao perfil: " + p.g.song.title);
        Check.on(p, "Trocar"); Check.on(p, "Procurar"); Check.on(p, "Fechar"); p.step(16); must(!s.finding && s.at == Steps.COVERS && p.typing == null, "o X fecha a busca"); Check.on(p, "Procurar"); p.g.key(Game.Key.BACK); p.step(16); must(!s.finding && p.g.screen == Game.Screen.SONGS, "voltar também");
        Check.song(p, "Coco do Lobisomem");
        p.shot(to + "perfil"); tidy(p, to + "perfil");
        // ajustes
        Check.on(p, "Ajustes"); p.step(16); must(s.tuning, "abrir os ajustes"); p.shot(to + "ajustes"); tidy(p, to + "ajustes");
        for (String n : new String[] {"5", "6", "2", "3", "4"}) { Check.on(p, n); must(n.equals(prefs.get("lanes")), n + " cordas num toque: " + prefs); }
        must(!Check.has(p, "Peças"), "peças só na bateria");
        Check.on(p, Game.SPEED_NAME[2]); must("2".equals(prefs.get("speed")), "velocidade"); Check.on(p, "Pronto"); must(!s.tuning && s.at == Steps.SHEET, "Pronto fecha a janela");
        Check.on(p, "Ajustes"); p.g.key(Game.Key.BACK); p.step(16); must(!s.tuning && s.at == Steps.SHEET, "voltar fecha só a janela");
        // instrumento e dificuldade
        Check.on(p, "Avançar"); p.step(16); must(s.at == Steps.PART, "avançar"); p.shot(to + "instrumento"); tidy(p, to + "instrumento");
        Check.on(p, "Baixo"); p.step(16); must(s.at == Steps.DIFF && p.g.song.playing().equals("baixo"), "escolher o baixo avança"); p.shot(to + "dificuldade"); tidy(p, to + "dificuldade");
        Check.on(p, "Difícil"); p.step(16); must("2".equals(prefs.get("diff")) && s.at == Steps.DIFF, "escolher a dificuldade fica no passo");
        Check.on(p, "Instrumento"); must(s.at == Steps.PART, "um passo feito leva de volta"); Check.on(p, "Voltar"); must(s.at == Steps.SHEET, "um passo por vez"); Check.on(p, "Trocar"); must(s.at == Steps.COVERS, "trocar volta às capas");
        Check.song(p, "Coco do Lobisomem"); Check.on(p, "Avançar"); Check.on(p, "Tocar"); p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "tocar de qualquer passo");
        p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.PAUSE, "pausa");
        p.g.toMenu(); p.step(16); must(p.g.screen == Game.Screen.MENU, "de volta");
    }
    private static void pad() throws Exception {
        Map<String, String> prefs = new HashMap<>(Map.of("lanes", "4", "diff", "1"));
        Check.Phone p = phone(800, 360, prefs);
        Steps s = p.g.steps;
        p.g.pad(20, true); p.g.pad(20, false); p.step(16); go(p, Game.Key.DOWN);
        p.g.key(Game.Key.OK); p.step(16); must(p.g.screen == Game.Screen.SONGS, "OK em Jogo Rápido: " + p.g.screen); p.step(16);
        must(p.g.focus == 0, "o controle começa na capa do meio: " + p.g.focus);
        Library.Song first = p.g.song;
        go(p, Game.Key.RIGHT); must(p.g.song == p.g.shown().get(p.g.shown().indexOf(first) + 1), "para o lado, a vizinha");
        go(p, Game.Key.UP); must(text(p).equals("Todas"), "para cima, o grupo: " + text(p)); go(p, Game.Key.DOWN); must(p.g.focus == 0, "e de volta à capa: " + text(p));
        go(p, Game.Key.DOWN); must(text(p).equals(Find.initial(p.g.song.title)), "para baixo, a letra de agora: " + text(p)); go(p, Game.Key.RIGHT); String letter = text(p); go(p, Game.Key.OK); must(Find.initial(p.g.song.title).equals(letter) && text(p).equals(letter), "pular pela letra: " + p.g.song.title);
        go(p, Game.Key.DOWN); must(text(p).equals("Tocar"), "das letras, Tocar: " + text(p)); go(p, Game.Key.UP); go(p, Game.Key.UP); must(p.g.focus == 0, "e de volta à capa: " + text(p));
        go(p, Game.Key.UP); go(p, Game.Key.LEFT); must(text(p).equals("Procurar"), "à esquerda do grupo, Procurar: " + text(p)); go(p, Game.Key.OK); must(text(p).equals("campo"), "o campo"); p.typing.got("trio"); p.step(16);
        go(p, Game.Key.DOWN); must(text(p).equals("Trio Fogueira"), "o primeiro achado: " + text(p)); go(p, Game.Key.RIGHT); must(!text(p).equals("Trio Fogueira"), "o seguinte"); p.shot("passo-controle-procurar"); for (int i = 0; i < 6; i++) go(p, Game.Key.DOWN); for (int i = 0; i < 6; i++) go(p, Game.Key.UP); must(text(p).equals("campo"), "e de volta ao campo: " + text(p));
        go(p, Game.Key.BACK); must(p.g.focus == 0 && !s.finding, "voltar fecha a busca"); p.g.song = first; go(p, Game.Key.UP); go(p, Game.Key.DOWN); go(p, Game.Key.DOWN); must(p.g.focus != 0, "o pé"); go(p, Game.Key.UP); must(p.g.focus == 0, "e de volta");
        go(p, Game.Key.OK); must(s.at == Steps.SHEET && text(p).equals("Tocar"), "o perfil abre com Tocar na mão: " + text(p)); p.shot("passo-controle-perfil");
        go(p, Game.Key.UP); must(text(p).equals("Avançar"), "de Tocar, Avançar: " + text(p));
        go(p, Game.Key.LEFT); go(p, Game.Key.LEFT); must(text(p).equals("Ajustes"), "Ajustes: " + text(p)); go(p, Game.Key.OK); must(s.tuning && text(p).equals("4"), "a janela abre no que vale: " + text(p));
        go(p, Game.Key.RIGHT); go(p, Game.Key.OK); must("5".equals(prefs.get("lanes")) && text(p).equals("5"), "5 cordas: " + prefs); p.shot("passo-controle-ajustes"); go(p, Game.Key.BACK); must(!s.tuning && s.at == Steps.SHEET, "voltar fecha a janela");
        go(p, Game.Key.UP); go(p, Game.Key.OK); must(s.at == Steps.PART && text(p).equals("Guitarra"), "instrumento: " + text(p));
        go(p, Game.Key.OK); must(s.at == Steps.DIFF && text(p).equals("Médio"), "dificuldade: " + text(p)); go(p, Game.Key.RIGHT); p.shot("passo-controle-dificuldade"); go(p, Game.Key.OK); must("2".equals(prefs.get("diff")) && text(p).equals("Tocar"), "escolhida, só falta tocar: " + text(p));
        for (int i = 0; i < 4; i++) go(p, Game.Key.BACK);
        must(p.g.screen == Game.Screen.MENU, "um passo por vez até o Início: " + p.g.screen);
    }
    private static void go(Check.Phone p, Game.Key k) { p.g.key(k); p.step(16); p.step(16); }
    private static String text(Check.Phone p) { return p.g.focus < 0 || p.g.focus >= p.g.buttons.size() ? "nada " + p.g.focus : "" + p.g.buttons.get(p.g.focus).text; }
}
