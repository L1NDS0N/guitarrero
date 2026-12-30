package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Minhas Músicas (#192): todas, pilhas, artista, letras, busca, Mais e Arrumar, em cada tamanho de tela, com o dedo e com o controle. */
final class ShelfCheck {
    private static final String[][] SONGS = {{"Alecrim Dourado", "Dona Zefa"}, {"Baião do Quintal", "Trio Fogueira"}, {"Boi da Cara Preta", "Zé do Fole"}, {"Coco do Lobisomem", "Trio Fogueira"}, {"Escravos de Jó", "Banda da Praça"}, {"Frevo do Saci", "Trio Fogueira feat. Ana"}, {"Gravação 003", ""}, {"Marinheiro Só", "Banda da Praça"}, {"Meu Limão, Meu Limoeiro", "Dona Zefa"}, {"Mulher Rendeira", "Dona Zefa"}, {"Peixe Vivo", "Banda da Praça"}, {"Rock da Mula sem Cabeça", "trio fogueira"}, {"Samba Lelê", "Banda da Praça"}, {"Sapo Cururu", "Coral da Vó"}, {"Xote da Lua Cheia", "Trio Fogueira"}};
    private static void must(boolean ok, String what) { Check.must(ok, what); }

    static void run() throws Exception {
        for (float[] s : new float[][] {{800, 360}, {640, 360}, {960, 360}, {440, 978}, {440, 782}, {440, 700}}) finger(s[0], s[1]);
        pad(); tour();
        System.out.println("  ok   minhas músicas: todas, pilhas, artista, letras, busca, Mais, Arrumar e apagar em seis telas, com o dedo e com o controle");
    }
    private static File fill(File dir, boolean many) throws Exception {
        clean(dir); new File(dir, "charts").mkdirs();
        JSONArray l = new JSONArray();
        for (int i = 0; many && i < SONGS.length; i++) {
            String id = "meu-m" + (char) ('a' + i);
            Files.copy(new File("tests/songs/charts/coco-do-lobisomem.json").toPath(), new File(dir, "charts/" + id + ".json").toPath());
            Files.write(new File(dir, id + ".som").toPath(), new byte[400]);
            l.put(new JSONObject().put("id", id).put("title", SONGS[i][0]).put("artist", SONGS[i][1]).put("genre", "").put("category", Studio.TAB).put("src", i + ".mp3|1").put("length_ms", 50000 + i * 3000).put("notes", new JSONArray(i == 6 ? "[0,0,0,0]" : "[48,68,144,158]")).put("chart", "charts/" + id + ".json").put("audio", id + ".som").put("gen", i == 3 ? 1 : Transcriber.GEN).put("cifra", 9));
        }
        if (many) Files.write(new File(dir, "catalog.json").toPath(), new JSONObject().put("v", 1).put("lead_ms", 2000).put("silence_ms", 2000).put("categories", new JSONArray()).put("songs", l).toString().getBytes("UTF-8"));
        return dir;
    }
    private static void clean(File f) { File[] l = f.listFiles(); if (l != null) for (File k : l) clean(k); f.delete(); }
    private static Check.Phone phone(float vw, float vh, File dir, Map<String, String> prefs) throws Exception {
        Check.Phone p = Check.phone(dir, prefs, (int) vw);
        if (vh != 360) { p.vh = vh; p.g.size(vw, vh); }
        p.step(16);
        return p;
    }
    private static void open(Check.Phone p) { for (int i = 0; i < p.g.doors().size(); i++) if (p.g.doors().get(i).name.equals("Minhas Músicas")) Check.plank(p, i); p.step(16); must(p.g.screen == Game.Screen.STUDIO, "abrir Minhas Músicas: " + p.g.screen); }
    /** Nada fora da tela, alvos de 48 dp e nenhum botão por cima do outro. As peças da lista podem estar cortadas na beira de cima ou de baixo. */
    private static void tidy(Check.Phone p, String where) throws Exception {
        p.step(16); p.shot(where);
        float top = -p.g.lift - .5f, end = 360 + p.g.lift + .5f, wide = p.vw / p.g.zoom + .5f;
        for (int i = 0; i < p.g.buttons.size(); i++) {
            Game.Button b = p.g.buttons.get(i);
            boolean piece = false; for (String[] s : SONGS) piece |= s[0].equals(b.text) || !s[1].isEmpty() && s[1].equals(b.text);
            if (b.h <= 0) continue;
            must(b.x >= -.5f && b.y >= top && b.x + b.w <= wide && b.y + b.h <= end, where + ": sai da tela: " + b.text + " " + b.x + " " + b.y + " " + b.w + " " + b.h);
            must(piece || b.text != null && b.text.length() == 1 || b.h * p.g.zoom >= 41.9f && b.w * p.g.zoom >= 41.9f, where + ": alvo miúdo: " + b.text + " " + b.w + " x " + b.h);
            for (int j = 0; j < i; j++) { Game.Button c = p.g.buttons.get(j); must(c.h <= 0 || Math.min(b.x + b.w, c.x + c.w) - Math.max(b.x, c.x) < 6 || Math.min(b.y + b.h, c.y + c.h) - Math.max(b.y, c.y) < 1.5f, where + ": " + b.text + " em cima de " + c.text); }
        }
    }
    private static List<String> pieces(Check.Phone p) { p.step(16); List<String> l = new ArrayList<>(); for (Game.Button b : p.g.buttons) for (String[] s : SONGS) if (s[0].equals(b.text)) { l.add(b.text); break; } return l; }
    private static void piece(Check.Phone p, String name) {        // rola até ela, com o dedo, e toca
        for (int i = 0; i < 40; i++) {
            p.step(16);
            for (Game.Button b : p.g.buttons) if (name.equals(b.text) && b.h > 30) { Check.press(p, b.x + b.w / 2, b.y + b.h / 2); p.step(16); return; }
            drag(p, -90);
        }
        must(false, "não achei " + name);
    }
    private static void drag(Check.Phone p, float by) { float x = p.vw * .7f, k = p.g.zoom, y = (200 + p.g.lift) * k; p.g.touch(0, x, y, 0); p.step(16); for (int i = 1; i <= 6; i++) { p.g.touch(0, x, y + by * k * i / 6, 1); p.step(16); } p.g.touch(0, x, y + by * k, 2); p.step(16); }

    private static void finger(float vw, float vh) throws Exception {
        String to = "minhas-" + (int) vw + "x" + (int) vh + "-";
        Check.Phone p = phone(vw, vh, fill(new File(Check.out, "minhas"), false), new HashMap<>(Map.of("lanes", "4", "diff", "1")));
        open(p); must(Check.has(p, "Escolher músicas") && !Check.has(p, "Procurar"), "vazia, convida"); tidy(p, to + "vazia");
        p = phone(vw, vh, fill(new File(Check.out, "minhas"), true), new HashMap<>(Map.of("lanes", "4", "diff", "1")));
        Mine m = p.g.shelf;
        open(p); tidy(p, to + "todas");
        List<String> all = pieces(p), want = new ArrayList<>(); for (String[] s : SONGS) want.add(s[0]);
        must(all.equals(want), "ordem alfabética: " + all);
        drag(p, -120); must(p.g.screen == Game.Screen.STUDIO && p.g.buttons.get(0).y < 0 | p.g.buttons.get(0).h < 60, "rolar a lista não é toque");
        Check.on(p, "X"); p.step(16); must(p.g.buttons.get(all.size() - 1).h > 60, "a letra leva até a música"); tidy(p, to + "letra");
        // Por artista: as pilhas; o artista; o perfil; e o Voltar, um passo de cada vez
        Check.on(p, "Por artista"); tidy(p, to + "artistas");
        piece(p, "Trio Fogueira"); must(pieces(p).size() == 5 && !Check.has(p, "Por artista"), "as músicas do artista: " + pieces(p)); tidy(p, to + "artista");
        piece(p, "Coco do Lobisomem"); must(p.g.screen == Game.Screen.SONGS && p.g.steps.at == Steps.SHEET && p.g.song.title.equals("Coco do Lobisomem"), "um toque abre o perfil"); p.step(16); tidy(p, to + "perfil");
        Check.on(p, "Voltar"); p.step(16); must(p.g.screen == Game.Screen.STUDIO && pieces(p).size() == 5, "do perfil, volta ao artista");
        p.typed = "Trio da Lua"; Check.on(p, "Mudar o nome"); p.step(16);
        for (Studio.Item s : p.g.studio.list()) for (String[] was : SONGS) if (was[0].equals(s.title)) must(s.artist.equals(was[1].replaceFirst("(?i)^trio fogueira", "Trio da Lua")), "nome trocado em " + s.title + ": " + s.artist);
        must(pieces(p).size() == 5, "o artista segue aberto com o nome novo");
        go(p, Game.Key.BACK); must(Check.has(p, "Por artista"), "voltar fecha o artista"); Check.on(p, "Todas");
        // Procurar
        Check.on(p, "Procurar"); p.step(16); must(p.typing != null, "a busca chama o teclado"); p.typing.got("trio"); p.step(16); must(pieces(p).size() == 5 && Check.has(p, "Trio da Lua"), "achados: " + pieces(p)); tidy(p, to + "procurar");
        p.typing.got("o"); p.step(16); int last = 0; while (!"campo".equals(p.g.buttons.get(last).text)) last++;      // com o dedo, o último achado sobe até sair de baixo do teclado do aparelho
        for (int i = 0; i < 25; i++) drag(p, -90);
        Game.Button low = p.g.buttons.get(last - 1); must(low.h > 60 && low.y + low.h <= (vw > 500 ? 240 : 360 + p.g.lift - vh / p.g.zoom * .35f), "o último achado ficou embaixo do teclado: " + low.text + " " + (low.y + low.h));
        p.typing.got("zzz"); p.step(16); must(pieces(p).isEmpty(), "nada achado"); p.shot(to + "nada"); Check.on(p, "Fechar"); p.step(16); must(p.typing == null && Check.has(p, "Todas"), "o X fecha a busca");
        // A lista fica onde estava ao fechar o Mais, a busca e o artista
        for (int i = 0; i < 2; i++) drag(p, -90);
        float y = where(p, "Peixe Vivo");
        Check.on(p, "Mais"); p.step(16); go(p, Game.Key.BACK); must(where(p, "Peixe Vivo") == y, "fechar o Mais mexeu na lista: " + y + ", " + where(p, "Peixe Vivo"));
        Check.on(p, "Procurar"); p.step(16); Check.on(p, "Fechar"); p.step(16); must(where(p, "Peixe Vivo") == y, "fechar a busca mexeu na lista");
        Check.on(p, "Por artista"); p.step(16); drag(p, -60); float pile = where(p, "Trio da Lua"); piece(p, "Trio da Lua"); go(p, Game.Key.BACK); must(where(p, "Trio da Lua") == pile, "sair do artista mexeu nas pilhas"); Check.on(p, "Todas");
        // Mais
        Check.on(p, "Mais"); tidy(p, to + "mais"); Check.on(p, "Por gênero"); must(p.g.studio.by.equals("genero"), "organizar por gênero"); Check.on(p, "Por artista"); Check.on(p, "Notas de guitarra  >"); p.step(16); must(p.g.parts.open(), "instrumentos das novas"); go(p, Game.Key.BACK);
        Check.on(p, "Espaço e limpeza"); must(p.g.screen == Game.Screen.SPACE, "a limpeza"); go(p, Game.Key.BACK); must(p.g.screen == Game.Screen.STUDIO, "e de volta");
        // Arrumar, pelo perfil; os cartões abrem dali e voltam a ele
        piece(p, "Coco do Lobisomem"); Check.on(p, "Arrumar"); tidy(p, to + "arrumar");
        p.typed = "Coco Bravo"; Check.on(p, "Nome"); p.step(16); final Studio.Item x = p.g.studio.find("meu-md"); must(x.title.equals("Coco Bravo"), "nome: " + x.title);
        Check.on(p, "Instrumento: Guitarra  >"); p.step(16); must(p.g.parts.of == x, "instrumentos"); go(p, Game.Key.BACK);
        Check.on(p, "Atualizar música  >"); p.step(16); must(p.g.redo.of == x, "atualizar"); go(p, Game.Key.BACK);
        int was = p.g.studio.list().indexOf(x); Check.on(p, "Subir"); must(p.g.studio.list().indexOf(x) == was - 1, "subir"); Check.on(p, "Descer"); must(p.g.studio.list().indexOf(x) == was, "descer");
        Check.on(p, "Apagar"); tidy(p, to + "apagar"); Check.on(p, "Cancelar"); must(p.g.studio.list().contains(x), "desistir apagou");
        go(p, Game.Key.BACK); must(p.g.screen == Game.Screen.SONGS && p.g.song.title.equals("Coco Bravo"), "Arrumar volta ao perfil");
        Check.on(p, "Arrumar"); Check.on(p, "Apagar"); Check.on(p, "Apagar"); p.step(16); must(!p.g.studio.list().contains(x) && p.g.screen == Game.Screen.STUDIO && pieces(p).size() == 14, "apagar volta à lista");
        // Sem notas, só há o que arrumar
        piece(p, "Gravação 003"); must(Check.has(p, "Criar as notas  >"), "sem notas abre Arrumar"); tidy(p, to + "sem-notas"); Check.on(p, "Tocar"); must(p.g.screen == Game.Screen.STUDIO, "sem notas não toca");
        go(p, Game.Key.BACK); go(p, Game.Key.BACK); must(p.g.screen == Game.Screen.MENU, "e daí ao Início");
    }
    private static void pad() throws Exception {
        Check.Phone p = phone(800, 360, fill(new File(Check.out, "minhas"), true), new HashMap<>(Map.of("lanes", "4", "diff", "1")));
        open(p); p.g.pad(20, true); p.g.pad(20, false); p.step(16);
        p.g.focus = 0; p.step(16);
        List<String> seen = new ArrayList<>();
        for (int i = 0; i < 12; i++) { go(p, Game.Key.DOWN); seen.add(text(p)); must(p.g.buttons.get(p.g.focus).h > 40, "a lista acompanha o controle: " + seen); }
        must(text(p).length() == 1, "no fim da lista, as letras: " + seen);
        go(p, Game.Key.UP); must(text(p).length() > 1, "e de volta à lista"); p.shot("minhas-controle");
        for (int i = 0; i < 12 && !text(p).equals("Todas") && !text(p).equals("Voltar") && !text(p).equals("Por artista") && !text(p).equals("Procurar") && !text(p).equals("Mais") && !text(p).equals("Pôr música"); i++) go(p, Game.Key.UP);
        must(p.g.focus >= 15, "do alto da lista, os botões: " + text(p));
        for (int i = 0; i < 6 && !text(p).equals("Voltar"); i++) go(p, Game.Key.LEFT);
        must(text(p).equals("Voltar"), "à esquerda, Voltar: " + text(p)); go(p, Game.Key.LEFT); must(text(p).equals("Jogo Rápido"), "e a barra: " + text(p));
        go(p, Game.Key.RIGHT); go(p, Game.Key.DOWN); must(p.g.focus < 15, "de Voltar para a lista: " + text(p)); String name = text(p); go(p, Game.Key.OK); must(p.g.screen == Game.Screen.SONGS && p.g.song.title.equals(name), "OK abre o perfil");
        go(p, Game.Key.BACK); must(p.g.screen == Game.Screen.STUDIO, "e volta"); go(p, Game.Key.BACK); must(p.g.screen == Game.Screen.MENU, "e sai");
    }
    private static float where(Check.Phone p, String name) { p.step(16); for (Game.Button b : p.g.buttons) if (name.equals(b.text)) return b.y + b.h; return -1; }
    /** Da Campanha: o Voltar devolve a ela, até passando pelo perfil; quem saiu pela barra já não volta para lá. */
    private static void tour() throws Exception {
        Check.Phone p = phone(800, 360, fill(new File(Check.out, "minhas"), true), new HashMap<>(Map.of("lanes", "4", "diff", "1")));
        for (int i = 0; i < p.g.doors().size(); i++) if (p.g.doors().get(i).name.equals("Campanha")) { Check.plank(p, i); break; }
        p.step(16); must(p.g.screen == Game.Screen.CAMPAIGN, "abrir a Campanha: " + p.g.screen);
        p.g.studio(false); p.step(16); piece(p, "Coco do Lobisomem"); go(p, Game.Key.BACK); must(p.g.screen == Game.Screen.STUDIO, "do perfil a Minhas Músicas"); go(p, Game.Key.BACK); must(p.g.screen == Game.Screen.CAMPAIGN, "e à Campanha: " + p.g.screen);
        p.g.studio(false); p.step(16); Check.on(p, "Jogo Rápido"); p.step(16); must(p.g.screen == Game.Screen.SONGS, "pela barra, a Jogar"); Check.song(p, "Peixe Vivo"); Check.on(p, "Arrumar"); p.step(16);
        Check.on(p, "Apagar"); Check.on(p, "Apagar"); p.step(16); must(p.g.screen == Game.Screen.STUDIO && pieces(p).size() == 14, "apagada, a lista"); go(p, Game.Key.BACK); must(p.g.screen == Game.Screen.MENU, "e daí ao Início, não à Campanha: " + p.g.screen);
    }
    private static void go(Check.Phone p, Game.Key k) { p.g.key(k); p.step(16); p.step(16); }
    private static String text(Check.Phone p) { return p.g.focus < 0 || p.g.focus >= p.g.buttons.size() ? "nada " + p.g.focus : "" + p.g.buttons.get(p.g.focus).text; }
}
