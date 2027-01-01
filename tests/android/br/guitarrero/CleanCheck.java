package br.guitarrero;

import com.sun.net.httpserver.HttpServer;
import java.io.File;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONObject;

/** "Espaço e limpeza": nada fora da lista some, desistir não apaga, com algo andando não apaga, e falha no meio não deixa música sem som. */
final class CleanCheck {
    /** Os ajustes à vista em Opções. */
    private static String lists(Check.Phone p) {
        StringBuilder s = new StringBuilder();
        for (String k : ("split slide tie moon arrow pins sample rever bar lyrics chords tint strings calm up theme cry clicks buzz hum wide rival vroom tuner take memes memeOut botoes pads moves gest shake lean hand eye graficos place cam silent cloud space bells rom about").split(" ")) if (p.g.panel.find(p.vw, k) != null) s.append(k).append(' ');
        return s.toString();
    }
    private static final String A = "aaaaaaaaaaaaaaaa", HASH = A + A + A + A, SUM = "450a1b49cb86";
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static void write(File f, int n) throws IOException { f.getParentFile().mkdirs(); Files.write(f.toPath(), new byte[n]); }
    private static void clean(File d) { File[] l = d.listFiles(); if (l != null) for (File f : l) { clean(f); f.delete(); } }
    private static Map<String, Long> tree(File d, String at) {
        Map<String, Long> m = new TreeMap<>();
        File[] l = d.listFiles();
        if (l != null) for (File f : l) if (f.isDirectory()) m.putAll(tree(f, at + f.getName() + "/")); else m.put(at + f.getName(), f.length());
        return m;
    }
    private static final File HOME = new File(Check.out, "limpeza"), STUDIO = new File(HOME, "estudio"), CACHE = new File(HOME, "cache"), EARS = new File(HOME, "ouvido");
    private static final String[] TEMP = {"cache/guitarrero.apk", "cache/bloco/a" + HASH, "cache/bloco/n" + HASH + ".json", "cache/bloco/a" + HASH + ".parte", "cache/coco-do-lobisomem.part", "ouvido/voz." + SUM + ".novo"};
    private static final String[] NETS = {"ouvido/voz." + SUM, "ouvido/bateria." + SUM};
    // Parecidos, mas de outra coisa: ficam sempre
    private static final String[] OTHERS = {"conta.json", "cache/foto.jpg", "cache/guitarrero.apk.bak", "cache/meu-a.part", "cache/coco-do-lobisomem.mp3", "cache/letra-outra.lrc", "cache/bloco/notas.txt", "cache/bloco/a123", "ouvido/voz", "ouvido/leia.txt", "ouvido/gaita." + SUM, "estudio/entra123.tmp"};

    private static JSONObject song(String id, String title, String src) {
        return new JSONObject().put("id", id).put("title", title).put("artist", "").put("category", "Recebidas").put("src", src).put("length_ms", 60000).put("notes", new JSONArray("[1,1,1,1]"))
            .put("chart", "charts/" + id + ".json").put("audio", id + ".som");
    }
    /** Quatro músicas: uma com notas de antes e outro instrumento, e duas com números parecidos. */
    private static void studio() throws IOException {
        clean(HOME);
        JSONArray l = new JSONArray().put(song("meu-a", "Coco", "a.mp3|1")).put(song("meu-ab", "Baião", "sala|" + HASH).put("back", "charts/meu-ab.0.json").put("parts", new JSONObject().put("baixo", new JSONObject().put("notes", new JSONArray("[1,1,1,1]")).put("chart", "charts/meu-ab.baixo.json"))))
            .put(song("meu-c", "Frevo", "sala|" + HASH.replace('a', 'c'))).put(song("meu-d", "Xote", "sala|123"));
        write(new File(STUDIO, "meu-a.som"), 300_000); write(new File(STUDIO, "meu-ab.som"), 900_000); write(new File(STUDIO, "meu-c.som"), 2_000); write(new File(STUDIO, "meu-d.som"), 500_000);
        for (String c : new String[] {"meu-a", "meu-ab", "meu-ab.0", "meu-ab.baixo", "meu-c", "meu-d"}) write(new File(STUDIO, "charts/" + c + ".json"), 1000);
        catalog(l);
    }
    private static void catalog(JSONArray l) throws IOException { Files.write(new File(STUDIO, "catalog.json").toPath(), new JSONObject().put("v", 1).put("lead_ms", 2000).put("silence_ms", 2000).put("categories", new JSONArray()).put("songs", l).toString().getBytes("UTF-8")); }
    /** Cada música do catálogo tem o som e as notas no lugar. */
    private static void whole(int n) throws Exception {
        JSONArray l = new JSONObject(new String(Files.readAllBytes(new File(STUDIO, "catalog.json").toPath()), "UTF-8")).getJSONArray("songs");
        must(l.length() == n, "músicas no catálogo: " + l.length());
        for (int i = 0; i < n; i++) must(new File(STUDIO, l.getJSONObject(i).getString("audio")).isFile() && new File(STUDIO, l.getJSONObject(i).getString("chart")).isFile(), "catálogo aponta para o que não existe: " + l.getJSONObject(i));
    }
    private static Map<String, String> prefs() {
        Map<String, String> m = new HashMap<>();
        for (String k : new String[] {"best2/meu-a/1/5", "best2/meu-ab/1/5", "best/meu-ab/1/5", "best2/meu-ab~2.baixo/3/6", "best2/coco-do-lobisomem/1/5"}) m.put(k, "900 3");
        m.put("name", "Zé"); m.put("pic", "saci"); m.put("pad/x", "mapa"); m.put("life", "{}"); m.put("best-de-outra-coisa", "1"); m.put("aba", "Festa");
        return m;
    }
    private static Check.Phone phone(float vw, Map<String, String> prefs) throws Exception {
        Check.studioDir = STUDIO; Check.cache = "limpeza/cache";
        try { Check.Phone p = new Check.Phone(vw, prefs, null, true); p.ears = EARS; p.step(16); return p; } finally { Check.studioDir = null; }
    }
    private static void press(Check.Phone p, float x, float y) { p.tap(x, y); p.step(16); }
    // Lugares na tela de 800: listas à esquerda, ações à direita, e os dois botões da pergunta
    private static void row(Check.Phone p, int i) { press(p, 200, 54 + 14 + i * 41 + 18); }
    private static void kill(Check.Phone p) { press(p, 200, 54 + 298 - 29); }
    private static void nets(Check.Phone p) { press(p, 706, 54 + 78); }
    private static void temp(Check.Phone p) { press(p, 706, 54 + 122); }
    private static void records(Check.Phone p) { press(p, 510, 54 + 210); }
    private static void options(Check.Phone p) { press(p, 670, 54 + 210); }
    private static void no(Check.Phone p) { press(p, 280, 65 + 192); }
    private static void yes(Check.Phone p) { press(p, 520, 65 + 192); }

    static void all(File base) throws Exception {
        // As opções de fábrica são as da web, fora as cordas (4 aqui, 5 lá)
        JSONObject web = new JSONObject(new String(Files.readAllBytes(base.toPath()), "UTF-8"));
        must(web.length() == Clean.BASE.length, "opções a mais ou a menos que na web");
        for (String[] o : Clean.BASE) { Object v = web.get(o[0]); String s = v instanceof Boolean ? (Boolean) v ? "1" : "0" : "" + v; must(o[0].equals("lanes") ? o[1].equals("4") : o[1].equals(s), "opção de fábrica " + o[0] + ": " + o[1] + " x " + s); }

        studio();
        Map<String, String> prefs = prefs();
        Check.Phone p = phone(800, prefs);
        for (String[] l : new String[][] {TEMP, NETS, OTHERS}) for (String f : l) write(new File(HOME, f), 2000);       // depois de abrir: abrir já limpa a pasta da sala
        Check.plank(p, 1); must(p.g.screen == Game.Screen.STUDIO, "Minhas músicas"); p.shot("limpeza-estudio");
        Check.on(p, "Mais"); Check.on(p, "Espaço e limpeza"); must(p.g.screen == Game.Screen.SPACE, "abrir por Minhas músicas");
        p.shot("limpeza");
        Map<String, Long> before = tree(HOME, "");
        Map<String, String> kept = new HashMap<>(prefs);
        // Desistir, pelo botão ou voltando, não apaga nada
        press(p, 120, 54 + 196); p.shot("limpeza-recebidas"); kill(p); p.shot("limpeza-pergunta"); no(p);
        kill(p); p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.SPACE, "voltar fecha só a pergunta");
        nets(p); no(p); temp(p); no(p); records(p); no(p); options(p); no(p);
        must(tree(HOME, "").equals(before) && prefs.equals(kept), "desistir apagou alguma coisa");
        // Com uma conversão andando, nem com a pergunta já aberta
        kill(p); p.g.studio.busy = true; yes(p); p.shot("limpeza-ocupada");
        kill(p); yes(p); nets(p); yes(p); temp(p); yes(p); records(p); yes(p); options(p); yes(p);
        must(tree(HOME, "").equals(before) && prefs.equals(kept) && p.g.studio.list().size() == 4, "apagou com uma conversão andando");
        p.g.studio.busy = false;
        // Disco cheio na troca do catálogo: tudo como estava
        write(new File(STUDIO, "catalog.json.novo/x"), 1);
        kill(p); yes(p);
        clean(new File(STUDIO, "catalog.json.novo")); new File(STUDIO, "catalog.json.novo").delete();
        must(tree(HOME, "").equals(before) && prefs.equals(kept) && p.g.studio.list().size() == 4, "falha no meio apagou alguma coisa");
        whole(4);
        // O sim: saem as duas recebidas, com tudo o que é delas, e só isso. "sala|123" é um arquivo da pessoa chamado sala
        kill(p); yes(p); p.shot("limpeza-apagadas");
        Map<String, Long> now = tree(HOME, "");
        for (String f : new String[] {"meu-ab.som", "meu-c.som", "charts/meu-ab.json", "charts/meu-ab.0.json", "charts/meu-ab.baixo.json", "charts/meu-c.json"}) { must(!now.containsKey("estudio/" + f), "sobrou " + f); before.remove("estudio/" + f); }
        now.remove("estudio/catalog.json"); before.remove("estudio/catalog.json");
        must(now.equals(before), "apagou o que não era: " + before + "\n" + now);
        whole(2);
        kept.keySet().removeAll(java.util.Arrays.asList("best2/meu-ab/1/5", "best/meu-ab/1/5", "best2/meu-ab~2.baixo/3/6"));
        must(prefs.equals(kept), "recordes de outras músicas: " + prefs);
        temp(p); yes(p); for (String f : TEMP) before.remove(f);
        nets(p); yes(p); for (String f : NETS) before.remove(f);
        now = tree(HOME, ""); now.remove("estudio/catalog.json");
        must(now.equals(before), "provisórios: " + before + "\n" + now);
        for (String f : OTHERS) must(now.containsKey(f), "sumiu " + f);
        records(p); yes(p);
        kept.keySet().removeIf(k -> k.startsWith("best2/"));
        must(prefs.equals(kept), "recordes: " + prefs);
        for (String[] o : Clean.BASE) prefs.put(o[0], o[1].equals("1") ? "0" : o[1].equals("0") ? "1" : o[0].equals("vfx") ? "saci" : "40");
        p.g.settle(); p.g.talk.reload();
        must(!p.g.board.showBar && p.g.talk.mute, "opções trocadas");
        options(p); yes(p); p.shot("limpeza-opcoes");
        for (String[] o : Clean.BASE) must(o[1].equals(prefs.get(o[0])), "voltar " + o[0]);
        must(p.g.board.showBar && p.g.lyricsOn && !p.g.talk.mute && p.g.talk.rooms && p.g.talk.volume == 100 && p.g.talk.filter == 0 && p.g.feel.on && !p.g.feel.lights, "as opções não valem já");
        for (String[] o : Clean.BASE) kept.put(o[0], o[1]);
        must(prefs.equals(kept), "mexeu no que não é opção: " + prefs);
        p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.STUDIO, "volta a Minhas músicas"); p.step(16);
        for (Library.Song s : p.g.lib.songs) must(!s.id.equals("meu-ab") && !s.id.equals("meu-c"), "a lista de músicas ainda tem a apagada");

        // Por Opções, no menu; na pausa aparece apagado e não abre
        p.g.key(Game.Key.BACK); p.step(16); Check.openOptions(p);
        Check.option(p, "space"); p.step(16); must(p.g.screen == Game.Screen.SPACE, "abrir por Opções"); press(p, 739, 27); must(p.g.screen == Game.Screen.OPTIONS, "volta a Opções");
        p.g.go(Game.Screen.MENU); p.g.open("coco-do-lobisomem", 1, 5, 1); p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "tocar");
        p.g.pause(); p.step(16); press(p, 300, 37 + 14 + 162 + 16); must(p.g.screen == Game.Screen.OPTIONS, "opções na pausa, ficou em " + p.g.screen);
        for (String k : new String[] {"rever", "about", "bells", "space"}) { Check.option(p, k); p.step(16); must(p.g.screen == Game.Screen.OPTIONS && !p.g.hand.adjusting, k + " abriu durante uma partida: " + p.g.screen); p.tap(700, 268); p.step(16); must(p.g.screen == Game.Screen.OPTIONS, k + " abriu no botão grande: " + p.g.screen); }
        p.shot("opcoes-na-pausa");
        String paused = lists(p);
        p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.PAUSE, "de volta à pausa: " + p.g.screen);
        p.g.toMenu(); p.step(16); Check.openOptions(p); must(lists(p).equals(paused), "a lista do Início e a da pausa: " + lists(p) + " e " + paused);
        p.g.key(Game.Key.BACK); p.step(16); p.g.key(Game.Key.BACK); p.step(16); p.g.go(Game.Screen.SONGS); Check.on(p, "Opções"); p.step(16); must(p.g.screen == Game.Screen.OPTIONS, "Opções na escolha da música: " + p.g.screen);
        must(lists(p).equals(paused), "a lista na escolha da música: " + lists(p)); p.shot("opcoes-na-escolha");
        Check.option(p, "about"); p.step(16); must(p.g.screen == Game.Screen.ABOUT, "a atualização, pela escolha da música: " + p.g.screen);
        p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.OPTIONS, "de Sobre a Opções"); p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.SONGS, "e à escolha da música: " + p.g.screen);

        crash();
        narrow();
        account();
        Check.cache = "cache";
        System.out.println("  ok   limpeza: só some o que está na lista, depois do sim; falha e queda no meio não deixam música sem som; recordes não voltam pela conta");
    }

    /** Queda entre a troca do catálogo e o fim da limpeza, e um catálogo que aponta para fora da pasta. */
    private static void crash() throws Exception {
        studio();
        JSONArray l = new JSONObject(new String(Files.readAllBytes(new File(STUDIO, "catalog.json").toPath()), "UTF-8")).getJSONArray("songs");
        l.remove(1); catalog(l); new File(STUDIO, "meu-ab.som").delete();       // o catálogo já trocado, e só um dos arquivos apagado
        must(new Studio(STUDIO).list().size() == 3, "abrir depois da queda"); whole(3);
        must(new File(STUDIO, "charts").list().length == 3, "a sobra ficou");
        write(new File(HOME, "fora.som"), 5); write(new File(HOME, "fora.json"), 5);
        catalog(new JSONArray().put(song("../fora", "Fora", "x|1")).put(song("meu-a", "Coco", "a.mp3|1")));
        Studio s = new Studio(STUDIO);
        s.remove(s.list());
        must(s.list().isEmpty() && new File(HOME, "fora.som").isFile() && !new File(STUDIO, "meu-a.som").exists(), "apagou fora da pasta do estúdio");
    }
    /** A mesma tela no aparelho mais estreito, com mais de uma página e vazia. */
    private static void narrow() throws Exception {
        studio();
        JSONArray l = new JSONArray();
        for (int i = 0; i < 9; i++) { write(new File(STUDIO, "meu-n" + i + ".som"), 9_300_000 + i * 100_000); write(new File(STUDIO, "charts/meu-n" + i + ".json"), 10); l.put(song("meu-n" + i, "Forró bem comprido número " + i, i % 2 == 0 ? "sala|" + HASH : "x|1")); }
        catalog(l);
        Check.Phone p = phone(640, prefs());
        for (String f : NETS) write(new File(HOME, f), 14_600_000);
        p.g.go(Game.Screen.OPTIONS); p.g.space.open(); p.step(16);
        press(p, 250, 54 + 196); press(p, 100, 90); p.shot("limpeza-640");
        press(p, 150, 54 + 298 - 29); p.shot("limpeza-pergunta-640"); press(p, 200, 65 + 192);
        press(p, 390, 54 + 210); p.shot("limpeza-recordes-640"); press(p, 200, 65 + 192);
        press(p, 550, 54 + 210); p.shot("limpeza-opcoes-640");
        clean(HOME);
        p = phone(640, new HashMap<>()); p.g.space.open(); p.step(16); p.shot("limpeza-vazia-640");
    }
    /** Com a conta ligada, os recordes voltariam: a tela leva a Meu progresso. Desligada, o pedido de conta que ficou sem resposta não os traz de volta. */
    private static void account() throws Exception {
        List<String> seen = Collections.synchronizedList(new ArrayList<>());
        int[] code = {500};
        HttpServer h = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        h.createContext("/", e -> {
            if (!e.getRequestURI().getPath().startsWith("/conta/")) { e.sendResponseHeaders(404, -1); e.close(); return; }
            seen.add(e.getRequestURI() + "|" + new String(e.getRequestBody().readAllBytes(), "UTF-8"));
            byte[] b = (code[0] == 500 ? "tropeçou" : "{\"rev\":" + seen.size() + ",\"now\":" + System.currentTimeMillis() + ",\"devices\":1,\"rescue\":false}").getBytes("UTF-8");
            e.sendResponseHeaders(code[0], b.length); e.getResponseBody().write(b); e.close();
        });
        h.start();
        Check.server = "http://127.0.0.1:" + h.getAddress().getPort(); Check.vault = new File(HOME, "conta.json"); Check.vault.delete(); Cloud.soon = 60;
        studio();
        Map<String, String> prefs = prefs();
        Check.Phone p = phone(800, prefs);
        p.g.cloud.create(); p.until(() -> !p.g.cloud.asking, 16, "resposta");
        must(!p.g.cloud.on() && seen.get(0).contains("coco-do-lobisomem/1/5"), "o pedido sem resposta levava os recordes");
        p.g.space.open(); p.step(16); records(p); yes(p); p.step(16);
        must(prefs.keySet().stream().noneMatch(k -> k.startsWith("best2/")), "recordes apagados");
        code[0] = 200; p.g.cloud.create(); p.until(() -> !p.g.cloud.asking, 16, "criar"); p.step(1100);
        must(p.g.cloud.on() && !seen.get(1).contains("lobisomem/1/5"), "os recordes apagados foram para a conta: " + seen.get(1));
        prefs.put("best2/coco-do-lobisomem/1/5", "700 2");
        p.step(16); records(p); p.shot("limpeza-conta"); yes(p); p.step(16);
        must(p.g.screen == Game.Screen.CLOUD && "700 2".equals(prefs.get("best2/coco-do-lobisomem/1/5")), "com a conta ligada, leva a Meu progresso");
        p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.OPTIONS, "de Meu progresso a Opções"); p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.MENU, "e ao menu");
        // As opções vão para a conta como qualquer mudança, e não voltam ao reabrir
        prefs.put("tint", "0"); p.step(1100); p.until(() -> !p.g.cloud.dirty(), 16, "enviar a cor");
        p.g.space.open(); p.step(16); options(p); yes(p); p.step(1100); p.until(() -> !p.g.cloud.dirty(), 16, "enviar o padrão");
        must(seen.get(seen.size() - 1).contains("\"tint\":[true"), "o padrão não foi para a conta: " + seen.get(seen.size() - 1));
        p.g.close();
        Check.Phone q = phone(800, prefs); q.step(16); must("1".equals(prefs.get("tint")), "a opção antiga voltou da conta");
        q.g.close(); h.stop(0); Check.server = null; Check.vault = null;
    }
}
