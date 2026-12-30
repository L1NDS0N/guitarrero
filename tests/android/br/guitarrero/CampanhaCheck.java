package br.guitarrero;

import br.guitarrero.Check.Phone;
import java.io.File;
import java.io.FileInputStream;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** A campanha com as músicas da pessoa (#167): as contas da web (tests/campanha_test.mjs), passo a passo, e a tela. */
final class CampanhaCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static List<String> strings(JSONArray a) { List<String> l = new ArrayList<>(); for (int i = 0; i < a.length(); i++) l.add(a.getString(i)); return l; }
    private static String or(Object o) { return o == JSONObject.NULL ? null : (String) o; }
    private static boolean same(Object a, Object b) { return a == null ? b == null : a.equals(b); }

    static void run(File script) throws Exception {
        JSONObject all = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        JSONArray steps = all.getJSONArray("steps"), bad = all.getJSONArray("bad");
        for (int i = 0; i < bad.length(); i++) must(new JSONObject(Campanha.read(bad.getJSONArray(i).getString(0)).text()).similar(bad.getJSONArray(i).getJSONObject(1)), "texto estragado: " + bad.getJSONArray(i));
        Campanha c = Campanha.read("");
        for (int i = 0; i < steps.length(); i++) {
            JSONObject s = steps.getJSONObject(i), want = s.getJSONObject("want");
            int what = s.getInt("what");
            String id = s.getString("id");
            if (what < 4) c.toggle(id); else if (what < 7) c.win(id, s.getInt("stars")); else if (what < 8) c.join(s.getJSONObject("got")); else c = Campanha.read(c.text());
            List<String> here = strings(s.getJSONArray("here")), l = c.list(here);
            JSONArray open = new JSONArray();
            for (int k = 0; k < l.size(); k++) open.put(c.open(l, k));
            must(new JSONObject(c.text()).similar(want.getJSONObject("c")), "passo " + i + ": " + c.text() + " x " + want.getJSONObject("c"));
            must(l.equals(strings(want.getJSONArray("l"))) && c.at(l) == want.getInt("at") && open.similar(want.getJSONArray("open")), "passo " + i + ", lista: " + l + " " + open);
            must(same(c.after(l, id), or(want.get("after"))) && same(Campanha.follow(here, id), or(want.get("follow"))), "passo " + i + ", a próxima");
            must(Campanha.need(l).equals(want.getString("need")) && c.far(l).equals(want.getString("far")), "passo " + i + ", textos: " + Campanha.need(l) + " " + c.far(l));
        }
        System.out.println("  ok   campanha: " + steps.length() + " passos iguais à web");
    }

    private static Phone phone(File dir, float vw, float vh, Map<String, String> prefs) throws Exception {
        Check.high = vh;
        try { Phone p = Check.phone(dir, prefs, (int) vw); p.step(16); return p; } finally { Check.high = 360; }
    }
    private static void seed(Phone p, String... names) throws Exception {
        byte[] sound = new byte[2000];
        File in = new File(p.studio, "vem.tmp");
        Files.write(in.toPath(), sound);
        for (String n : names) p.g.studio.receive(new JSONObject().put("title", n.split("/")[0]).put("artist", n.endsWith("/") ? "" : n.split("/")[1]).put("file", n.charAt(0) + ".mp3|1").put("ms", 50000).put("size", sound.length), new FileInputStream(in), new FileInputStream("tests/songs/charts/coco-do-lobisomem.json"));
        p.g.changed(); p.step(16);
    }
    private static void press(Phone p, String s) { PedalCheck.press(p, s); }
    private static boolean has(Phone p, String s) { return PedalCheck.has(p, s); }
    /** Toca na linha i: elas são os primeiros botões da tela. */
    private static void row(Phone p, int i) { float[] b = p.g.places().get(i); p.tap((b[0] + b[2] / 2) * p.g.zoom, (b[1] + b[3] / 2 + p.g.lift()) * p.g.zoom); p.step(16); }
    /** Já na música, sem nada no meio: numa máquina rápida ela carrega no mesmo quadro e já começa. */
    private static boolean song(Phone p) { return p.g.screen == Game.Screen.LOADING || p.g.screen == Game.Screen.PLAY; }
    private static JSONObject data(Map<String, String> prefs) { return new JSONObject(prefs.get("campanha")); }
    /** O robô toca, e a vitória conta como de gente. */
    private static void play(Phone p) throws Exception { p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "começar"); p.g.auto = false; while (p.g.screen == Game.Screen.PLAY) p.step(33); must(p.g.screen == Game.Screen.END, "acabar: " + p.g.screen); p.g.auto = true; for (int i = 0; i < 50; i++) p.step(16); }
    /** Todo botão dentro da tela, e nenhum em cima do outro. */
    private static void tidy(Phone p, String what) {
        List<float[]> l = p.g.places();
        for (int i = 0; i < l.size(); i++) {
            float[] b = l.get(i);
            if (b[3] <= 0) continue;
            must(b[0] >= 0 && b[0] + b[2] <= p.vw / p.g.zoom + 0.5f && b[1] >= -p.g.lift() && b[1] + b[3] <= 360 + p.g.lift() + 0.5f, what + ": o botão " + i + " sai da tela");
            for (int k = 0; k < i; k++) { float[] o = l.get(k); must(o[3] <= 0 || b[0] + b[2] <= o[0] + 0.5f || o[0] + o[2] <= b[0] + 0.5f || b[1] + b[3] <= o[1] + 0.5f || o[1] + o[3] <= b[1] + 0.5f, what + ": os botões " + k + " e " + i + " se cobrem"); }
        }
    }

    /** Um arquivo que só traz a capa. */
    private static byte[] covered() throws Exception {
        java.awt.image.BufferedImage pic = new java.awt.image.BufferedImage(300, 300, java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.awt.Graphics2D pen = pic.createGraphics(); pen.setColor(new java.awt.Color(0x228855)); pen.fillRect(0, 0, 300, 300); pen.setColor(new java.awt.Color(0xffdd44)); pen.fillRect(75, 75, 150, 150);
        java.io.ByteArrayOutputStream png = new java.io.ByteArrayOutputStream(), mp3 = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(pic, "png", png);
        int n = png.size() + 13, all = n + 10;
        mp3.write(new byte[] {'I', 'D', '3', 3, 0, 0, (byte) (all >> 21 & 127), (byte) (all >> 14 & 127), (byte) (all >> 7 & 127), (byte) (all & 127), 'A', 'P', 'I', 'C', (byte) (n >> 24), (byte) (n >> 16), (byte) (n >> 8), (byte) n, 0, 0, 0});
        mp3.write("image/png".getBytes("US-ASCII")); mp3.write(new byte[] {0, 3, 0}); png.writeTo(mp3);
        return mp3.toByteArray();
    }

    static void screens() throws Exception { screens(800, 360); screens(640, 360); screens(440, 978); pad(); scenes(); }
    private static void screens(float vw, float vh) throws Exception {
        String size = "-" + (vh > vw ? "em-pe" : "" + (int) vw);
        File dir = new File(new File("build/shots/android"), "campanha" + size);
        if (dir.exists()) for (File d : new File[] {new File(dir, "charts"), dir}) if (d.isDirectory()) for (File x : d.listFiles()) x.delete();
        Map<String, String> prefs = new HashMap<>(Map.of("diff", "2", "speed", "1", "calm", "1", "nick", "Zé do Pífano", "pic", "vo"));
        Phone p = phone(dir, vw, vh, prefs);
        p.g.auto = true;
        tidy(p, "menu" + size); p.shot("campanha-menu" + size);
        press(p, "Campanha"); must(p.g.screen == Game.Screen.CAMPAIGN && !has(p, "Pronto"), "abrir sem música"); tidy(p, "vazia" + size); p.shot("campanha-vazia" + size);
        press(p, "Pôr música"); must(p.g.screen == Game.Screen.STUDIO, "pôr música"); p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.CAMPAIGN, "o estúdio volta para a campanha");
        seed(p, "Alvorada/Trio Fogueira", "Boi Manso/", "Ciranda/Dona Zefa", "Dança do Bode com um Nome Muito Comprido Mesmo/Banda da Praça");
        p.step(16);
        List<Library.Song> mine = new ArrayList<>(); for (Library.Song s : p.g.lib.songs) if (p.g.lib.mine(s)) mine.add(s);
        must(mine.size() == 4, "as quatro no catálogo");
        String[] id = new String[4]; for (int i = 0; i < 4; i++) id[i] = mine.get(i).id;
        row(p, 2); row(p, 0); row(p, 3); must(!has(p, "Pronto"), "três não bastam"); tidy(p, "escolher" + size); p.shot("campanha-escolher" + size);
        row(p, 1); press(p, "Pronto");
        must(new JSONArray(new String[] {id[2], id[0], id[3], id[1]}).similar(data(prefs).getJSONArray("songs")), "a ordem é a da marcação: " + data(prefs));
        tidy(p, "caminho" + size); p.shot("campanha-comeco" + size);
        row(p, 1); press(p, "Tocar"); must(p.g.song.id.equals(id[2]), "a fechada não se escolhe: " + p.g.song.title);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "começar"); p.g.pause(); p.step(16); press(p, "Sair"); must(p.g.screen == Game.Screen.CAMPAIGN, "sair da pausa volta para a campanha");
        // Vence a primeira, e a próxima começa sem menu, com os mesmos ajustes
        press(p, "Tocar"); play(p);
        must(data(prefs).getJSONObject("won").getInt(id[2]) >= 1 && has(p, "Campanha") && !has(p, "Escolher outra"), "vencida: " + data(prefs)); tidy(p, "fim" + size); p.shot("campanha-venceu" + size);
        press(p, "Tocar a próxima"); play(p); must(p.g.song.id.equals(id[0]) && p.g.rules.lanes == 4 && "2".equals(prefs.get("diff")) && "1".equals(prefs.get("speed")), "a próxima: " + p.g.song.title);
        press(p, "Campanha"); must(p.g.screen == Game.Screen.CAMPAIGN && p.g.campanha.data.far(p.g.campanha.list()).equals("2 de 4 vencidas"), "duas vencidas"); p.shot("campanha-meio" + size);
        // Tirar e pôr de novo não apaga o que foi vencido
        press(p, "Mudar as músicas"); row(p, 2); must(!has(p, "Pronto"), "com três não segue"); row(p, 2); press(p, "Pronto");
        must(data(prefs).getJSONArray("songs").getString(3).equals(id[2]) && p.g.campanha.data.won.size() == 2, "mudar a lista apagou: " + data(prefs));
        press(p, "Tocar"); play(p); press(p, "Tocar a próxima"); play(p);
        must(p.g.song.id.equals(id[1]) && p.g.campanha.done() && p.g.place.equals("Campanha completa!"), "completa: " + p.g.place + " " + data(prefs)); p.shot("campanha-completa" + size);
        press(p, "Campanha"); p.shot("campanha-toda" + size); p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.MENU, "voltar ao menu");
        // Fora da campanha: a próxima da lista, que dá a volta, e nada a mais em campanha
        String was = prefs.get("campanha");
        List<Library.Song> l = p.g.lib.songs;
        p.g.song = l.get(l.size() - 1); p.g.begin(); play(p); must(has(p, "Escolher outra") && has(p, "Tocar de novo"), "fim da partida solta"); tidy(p, "solta" + size); p.shot("proxima" + size);
        must(p.g.a.cover == null, "a música da casa não tem capa");
        press(p, "Tocar a próxima"); p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "a próxima da lista"); must(p.g.song == l.get(0), "deu a volta: " + p.g.song.title);
        must(was.equals(prefs.get("campanha")), "partida solta mexeu na campanha");
        p.g.pause(); p.step(16); press(p, "Sair");
        // A prévia no botão, com nome comprido e a capa que veio no arquivo
        final Studio.Item long1 = p.g.studio.find(id[3]);
        byte[] plain = Files.readAllBytes(p.g.studio.audio(long1).toPath());
        Files.write(p.g.studio.audio(long1).toPath(), covered());
        p.g.song = p.g.song(id[2]); p.g.begin(); play(p); p.until(() -> p.g.a.cover != null, 16, "a capa da próxima"); p.step(16);
        tidy(p, "prévia" + size); p.shot("proxima-capa" + size); press(p, "Escolher outra");
        Files.write(p.g.studio.audio(long1).toPath(), plain);
        // O instrumento segue para a próxima, se ela tem notas dele nesta dificuldade; senão, fica o dela
        for (int full = 0; full < 2; full++) {
            Studio.Item x = p.g.studio.find(l.get(l.indexOf(p.g.song(id[0])) + 1).id), y = new Studio.Item();
            y.id = x.id; y.chart = x.chart; y.part = "baixo"; y.notes = new int[] {9, 9, full * 9, 9};
            x.others.put("baixo", y);
            p.g.song = p.g.song(id[0]); p.g.song.part = "baixo"; p.g.begin(); play(p); press(p, "Tocar a próxima");
            p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "a próxima, com o baixo"); must(p.g.song.id.equals(x.id) && x.part.equals(full > 0 ? "baixo" : "guitarra"), "instrumento da próxima: " + x.part);
            p.g.pause(); p.step(16); press(p, "Sair"); l = p.g.lib.songs;
        }
        // O que veio da conta soma; a história não é música
        p.g.campanha.join(new JSONObject().put(id[3], 5).put("meu-doutro", 2).put("causo", 3)); must(data(prefs).getJSONObject("won").getInt(id[3]) == 5 && data(prefs).getJSONObject("won").has("meu-doutro") && !data(prefs).getJSONObject("won").has("causo"), "da conta: " + data(prefs));
        System.out.println("  ok   campanha" + size + ": quatro músicas da pessoa, na ordem dela; vencer abre a próxima, e mudar a lista não apaga nada");
    }
    /** As cenas da história (#168) entre as músicas: a primeira antes de começar, uma a cada vitória, a última no resultado; perder não adianta, e fora do meio da campanha segue o convite. */
    private static void scenes() throws Exception {
        for (int n = 4; n <= 8; n += 4) {
            File dir = new File(new File("build/shots/android"), "campanha-cenas-" + n);
            if (dir.exists()) for (File d : new File[] {new File(dir, "charts"), dir}) if (d.isDirectory()) for (File x : d.listFiles()) x.delete();
            Map<String, String> prefs = new HashMap<>(Map.of("diff", "0", "calm", "1", "tips", "li.x"));
            Phone p = phone(dir, 800, 360, prefs);
            String[] names = new String[n]; for (int i = 0; i < n; i++) names[i] = (char) ('A' + i) + " música/Banda " + i;
            seed(p, names);
            press(p, "Campanha"); for (int i = 0; i < Math.min(n, 5); i++) row(p, i);
            for (Library.Song s : p.g.lib.songs) if (p.g.lib.mine(s) && !p.g.campanha.data.songs.contains(s.id)) p.g.campanha.data.toggle(s.id);
            p.step(16); press(p, "Pronto"); press(p, "Tocar");
            for (int i = 0; i < n; i++) {
                boolean scene = i % (n / 4) == 0;
                must((p.g.screen == Game.Screen.SCENE) == scene, "de " + n + ", antes da música " + i + ": " + p.g.screen);
                if (scene) {
                    must(p.g.story.step() == 2 * (i * 4 / n), "a cena da vez: " + p.g.story.step());
                    if (i == 0 && n == 4) { for (int k = 0; k < 200 && !p.g.story.ready(); k++) { Thread.sleep(20); p.step(16); } for (int k = 0; k < 60; k++) p.step(16); p.shot("campanha-cena"); }
                    p.g.key(Game.Key.BACK); p.step(16);
                }
                String id = p.g.campanha.list().get(i);
                must(p.g.song.id.equals(id) && song(p), "da cena direto à música " + i + ": " + p.g.song.title + " " + p.g.screen);
                if (i == 1) {                               // perder não abre cena, e tocar de novo pela campanha não repete a de antes
                    p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "começar"); p.g.pause(); p.step(16); press(p, "Sair"); int was = p.g.story.step(); press(p, "Tocar");
                    must(song(p) && p.g.story.step() == was, "a cena se repetiu: " + p.g.screen);
                }
                p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "começar"); for (int k = 0; k < 20; k++) p.step(16);
                for (Rules.Note x : p.g.rules.notes) x.st = 1;
                p.snd.pos = 1e7; p.until(() -> p.g.screen == Game.Screen.END, 16, "acabar"); for (int k = 0; k < 80; k++) p.step(16);
                must(p.g.campanha.data.won.containsKey(id), "venceu " + i);
                if (i < n - 1) { must(p.g.tips.showing().isEmpty(), "no meio da campanha não há convite"); press(p, "Tocar a próxima"); }
            }
            must(p.g.tips.showing().equals("treino") && p.g.story.step() == 8, "no fim, a última cena vem no convite: " + p.g.tips.showing() + " " + p.g.story.step());
            if (n == 4) p.shot("campanha-cena-final");
            PedalCheck.press(p, "Assistir"); p.step(16); must(p.g.screen == Game.Screen.SCENE, "assistir"); p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.END && p.g.story.step() == 9, "de volta ao resultado");
            must(prefs.get("causo").equals("9") && data(prefs).getJSONObject("won").length() == n, "as duas guardadas: " + prefs.get("causo") + " " + data(prefs));
            if (n > 4) continue;
            // Completa, com a história atrasada: a cena recusada no convite não passa sozinha. E o baixo sem notas no Expert não vai para a próxima, que sairia da campanha
            prefs.put("causo", "1"); final Phone q = phone(dir, 800, 360, prefs);
            List<String> l = q.g.campanha.list();
            Studio.Item x = q.g.studio.find(l.get(1)), y = new Studio.Item();
            y.id = x.id; y.chart = x.chart; y.part = "baixo"; y.notes = new int[] {9, 9, 9, 0}; x.others.put("baixo", y);
            press(q, "Campanha"); q.g.song(l.get(0)).part = "baixo"; press(q, "Tocar"); must(song(q) && q.g.song.id.equals(l.get(0)), "completa, toca direto: " + q.g.screen);
            q.until(() -> q.g.screen == Game.Screen.PLAY, 16, "começar"); for (int k = 0; k < 20; k++) q.step(16);
            for (Rules.Note k : q.g.rules.notes) k.st = 1;
            q.snd.pos = 1e7; q.until(() -> q.g.screen == Game.Screen.END, 16, "acabar"); for (int k = 0; k < 80; k++) q.step(16);
            must(q.g.tips.showing().equals("treino") && q.g.story.step() == 2, "completa, a cena vem por convite: " + q.g.tips.showing() + " " + q.g.story.step());
            PedalCheck.press(q, "Depois"); q.step(16); press(q, "Tocar a próxima");
            must(song(q) && q.g.story.step() == 2, "a cena recusada passou sozinha: " + q.g.screen);
            must(q.g.studio.find(l.get(1)).part.equals("guitarra") && q.g.campanha.list().size() == 4, "a próxima saiu da campanha: " + q.g.campanha.list());
        }
        System.out.println("  ok   campanha: cinco cenas entre as músicas, com quatro e com oito");
    }
    /** Só com o controle, e com mais músicas do que cabem. */
    private static void pad() throws Exception {
        File dir = new File(new File("build/shots/android"), "campanha-controle");
        if (dir.exists()) for (File d : new File[] {new File(dir, "charts"), dir}) if (d.isDirectory()) for (File x : d.listFiles()) x.delete();
        Map<String, String> prefs = new HashMap<>(Map.of("calm", "1"));
        Phone p = phone(dir, 640, 360, prefs);
        p.g.auto = true;
        String[] n = new String[12]; for (int i = 0; i < 12; i++) n[i] = (char) ('A' + i) + " música/Banda " + i;
        seed(p, n);
        press(p, "Campanha");
        for (int i = 0; i < 3; i++) row(p, i);
        for (int go = 0; go < 2; go++) { for (int i = 0; i < 30; i++) p.g.touch(0, 500, 300 - i * 8, i == 0 ? 0 : 1); p.g.touch(0, 500, 60, 2); p.step(16); }
        must(!has(p, "Pronto"), "arrastar marcou uma música");
        float[] last = p.g.places().get(11); must(last[3] > 40, "a última não apareceu"); row(p, 11); press(p, "Pronto");
        p.g.key(Game.Key.LEFT); p.step(16); must(p.g.focus == p.g.places().size() - 1, "o controle começa em Tocar: " + p.g.focus);
        p.g.key(Game.Key.OK); p.step(16); play(p); p.g.key(Game.Key.LEFT); p.step(16); p.shot("campanha-controle-fim"); p.g.key(Game.Key.BACK); p.step(16); p.step(16);
        must(p.g.screen == Game.Screen.CAMPAIGN && p.g.focus == p.g.places().size() - 1, "de volta, o foco em Tocar: " + p.g.focus);
        p.shot("campanha-controle"); p.g.key(Game.Key.OK); p.step(16); must(song(p) && p.g.song.title.startsWith("B "), "o botão toca a segunda: " + p.g.song.title);
        System.out.println("  ok   campanha: pelo controle, e com a lista rolada pelo dedo");
    }
}
