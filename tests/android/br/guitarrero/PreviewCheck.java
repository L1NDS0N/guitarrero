package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** A prévia da música no menu (#184): as contas iguais às da web, pelo roteiro de tests/previa_test.mjs, e o tocador na tela. */
final class PreviewCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    static void run(File f) throws Exception {
        same(new JSONObject(new String(Files.readAllBytes(f.toPath()), "UTF-8")));
        for (float[] s : new float[][] {{800, 360}, {640, 360}, {440, 978}, {440, 700}}) { screen(s[0], s[1]); leaf(s[0], s[1]); }
        quiet();
        System.out.println("  ok   prévia: igual à da web, só a última música toca, a barra leva letra e acorde, a folha traz a letra e a cifra inteiras, e a partida a cala");
    }
    private static double t, since;
    private static int from;
    private static boolean on;
    private static void same(JSONObject o) throws Exception {
        JSONArray all = o.getJSONArray("script");
        for (int i = 0; i < all.length(); i++) {
            JSONArray r = all.getJSONArray(i), steps = r.getJSONArray(1), seen = r.getJSONArray(2), want = r.getJSONArray(3);
            final List<String> log = new ArrayList<>();
            t = since = from = 0; on = false;
            final Preview[] p = new Preview[1];
            p[0] = new Preview(new Preview.Out() {
                public void open(String id, int n) { log.add("abre " + id + " " + n); }
                public void start(int ms) { log.add("toca " + ms); from = ms; since = t; on = true; }
                public void pause() { log.add("pausa"); from = p[0].pos(); on = false; }
                public void close() { if (on) log.add("fecha"); on = false; from = 0; }
                public int pos() { return on ? from + (int) (t - since) : from; }
                public void night(boolean y) { log.add(y ? "noite" : "silêncio"); }
            });
            String id = null;
            for (int k = 0; k < steps.length(); k++) {
                JSONArray s = steps.getJSONArray(k);
                String what = s.getString(0);
                int v = what.equals("música") ? 0 : s.optInt(1);
                if (what.equals("música")) id = s.isNull(1) ? null : s.getString(1);
                if (what.equals("abriu")) p[0].opened(p[0].turnOf + Math.min(0, v), v != 0);
                if (what.equals("botão")) p[0].toggle();
                if (what.equals("vai")) p[0].seek(v);
                if (what.equals("some")) p[0].away();
                for (int q = 0; q < (what.equals("espera") ? v / 100 : 1); q++) { p[0].turn(id, 40000, t, r.getInt(0) == 1); p[0].step(t); if (what.equals("espera")) t += 100; }
                must(p[0].state == seen.getJSONArray(k).getInt(0) && p[0].pos() == seen.getJSONArray(k).getInt(1), "roteiro " + i + ", passo " + k + " diferente da web: " + p[0].state + " " + p[0].pos());
            }
            must(new JSONArray(log).toString().equals(want.toString()), "roteiro " + i + ": " + log + " em vez de " + want);
        }
        leaves(o.getJSONArray("sheets"));
        List<Lyrics.Line> l = new ArrayList<>();
        JSONArray lines = o.getJSONArray("lines"), said = o.getJSONArray("said");
        for (int i = 0; i < lines.length(); i++) l.add(new Lyrics.Line(lines.getJSONArray(i).getInt(0), lines.getJSONArray(i).getInt(1), lines.getJSONArray(i).getString(2)));
        for (int i = 0; i < said.length(); i++) { JSONArray r = said.getJSONArray(i); String[] v = Preview.verses(l, r.getInt(0)); must((v[0] + "," + v[1]).equals(r.getString(1)) && Preview.singing(l, r.getInt(0)) == (r.getInt(2) == 0), "verso em " + r); }
    }
    private static void leaves(JSONArray all) throws Exception {
        for (int i = 0; i < all.length(); i++) {
            JSONArray l = all.getJSONArray(i).getJSONArray(0), c = all.getJSONArray(i).getJSONArray(1), out = new JSONArray();
            List<Lyrics.Line> lines = new ArrayList<>();
            for (int k = 0; k < l.length(); k++) lines.add(new Lyrics.Line(l.getJSONArray(k).getInt(0), l.getJSONArray(k).getInt(1), l.getJSONArray(k).getString(2)));
            int[] ms = new int[c.length()]; String[] n = new String[c.length()];
            for (int k = 0; k < ms.length; k++) { ms[k] = c.getJSONArray(k).getInt(0); n[k] = c.getJSONArray(k).getString(1); }
            for (Preview.Row r : Preview.sheet(lines, new Chords(ms, n))) { JSONArray p = new JSONArray(); for (String[] x : r.parts) p.put(new JSONArray().put(x[0]).put(x[1])); out.put(new JSONArray().put((int) r.ms).put(p)); }
            must(out.toString().equals(all.getJSONArray(i).getJSONArray(2).toString()), "folha " + i + " diferente da web: " + out);
        }
    }
    private static float leafH(Check.Phone p) { for (Game.Button b : p.g.buttons) if (Steps.LEAF.equals(b.text)) return b.h; return 0; }
    /** A folha por cima da capa: fechada de início, inteira, rola com o dedo e com o controle, e segue a música até a pessoa rolar. */
    private static void leaf(float vw, float vh) throws Exception {
        Check.Phone p = phone(vw, vh, new HashMap<>(Map.of("lanes", "4", "diff", "1", "sample", "0", "lyrics", "0")));
        String to = "letra-" + (int) vw + "x" + (int) vh + "-";
        Check.plank(p, 0); Check.song(p, "Coco do Lobisomem"); p.step(16);
        must(!p.g.steps.open && leafH(p) == 0, "começa fechada"); p.shot(to + "fechada");
        Check.on(p, "Letra e cifra"); p.step(16); Thread.sleep(300); for (int i = 0; i < 5; i++) p.step(16);
        must(p.g.steps.open && leafH(p) > 70 && p.snd.peeks.isEmpty(), "abre sem tocar nada");
        Game.Button b = null; for (Game.Button x : p.g.buttons) if (Steps.LEAF.equals(x.text)) b = x;
        for (Game.Button x : p.g.buttons) must(x == b || x.x >= b.x + b.w || x.x + x.w <= b.x || x.y >= b.y + b.h || x.y + x.h <= b.y, "a folha cobre " + x.text);
        float k = p.g.zoom, x = (b.x + b.w / 2) * k, y = (b.y + b.h / 2 + p.g.lift) * k;
        for (int i = 0; i < 30; i++) { p.g.touch(0, x, y + 30 * k, 0); p.step(16); p.g.touch(0, x, y, 1); p.step(16); p.g.touch(0, x, y - 30 * k, 1); p.step(16); p.g.touch(0, x, y - 30 * k, 2); p.step(16); }
        float low = p.g.steps.leafAt; must(low > 60 && p.g.steps.at == Steps.SHEET, "rola até o fim: " + low); p.shot(to + "fim");
        Check.on(p, "Ouvir"); heard(p); for (int i = 0; i < 60; i++) p.step(16); must(p.g.steps.leafAt == low, "depois de rolar, não puxa de volta");
        Check.on(p, "Capa"); p.step(16); must(leafH(p) == 0, "fecha"); Check.on(p, "Letra e cifra"); p.step(16); Thread.sleep(300);
        p.g.previa.seek(30000); for (int i = 0; i < 90; i++) p.step(16); must(p.g.steps.leafAt > 30, "segue a música: " + p.g.steps.leafAt); p.shot(to + "aberta");
        p.g.pad(20, true); p.g.pad(20, false); p.step(16); for (int i = 0; i < p.g.buttons.size(); i++) if (Steps.LEAF.equals(p.g.buttons.get(i).text)) p.g.focus = i;
        float was = p.g.steps.leafAt; p.g.key(Game.Key.UP); p.step(16); must(p.g.steps.leafAt < was && Steps.LEAF.equals(p.g.buttons.get(p.g.focus).text), "o controle rola");
        for (int i = 0; i < 30; i++) { p.g.key(Game.Key.DOWN); p.step(16); } must(!Steps.LEAF.equals(p.g.buttons.get(p.g.focus).text), "na ponta, sai");
        Check.on(p, "Próxima"); p.step(16); must(p.g.steps.open, "trocar de música não fecha");
        p.g.key(Game.Key.BACK); p.step(16); Check.song(p, "Frevo do Saci"); p.step(16); must(!p.g.steps.open, "outra visita, fechada");
        Check.on(p, "Letra e cifra"); p.step(16); Thread.sleep(300); p.step(16); p.shot(to + "so-cifra");
        p.g.toMenu(); p.step(16);
    }
    private static Check.Phone phone(float vw, float vh, Map<String, String> prefs) throws Exception {
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        if (vh != 360) { p.vh = vh; p.g.size(vw, vh); }
        p.step(16);
        return p;
    }
    private static void heard(Check.Phone p) throws Exception { p.until(() -> p.snd.peeking, 16, "a prévia começar"); }
    private static void screen(float vw, float vh) throws Exception {
        Check.Phone p = phone(vw, vh, new HashMap<>(Map.of("lanes", "4", "diff", "1")));
        String to = "previa-" + (int) vw + "x" + (int) vh + "-";
        Check.plank(p, 0);
        for (int i = 0; i < 20; i++) p.step(16);
        must(p.snd.peeks.isEmpty(), "parar um instante ainda não toca");
        // três trocas seguidas, com o arquivo que demora: só a última toca
        List<Library.Song> l = p.g.shown();
        for (int i = 0; i < 3; i++) { p.g.key(Game.Key.RIGHT); for (int k = 0; k < 8; k++) p.step(16); }
        heard(p); must(p.snd.peeks.size() == 1 && p.g.song.bundled.equals(p.snd.peek) && p.snd.hushed, "rolar a lista só toca a última: " + p.snd.peeks);
        Check.song(p, "Coco do Lobisomem"); p.snd.peeks.clear(); p.snd.slow = 2500;
        for (int i = 0; i < 3; i++) { Check.on(p, "Próxima"); p.step(16); must(!p.snd.peeking, "trocar cala na hora"); for (int k = 0; k < 62; k++) p.step(16); }
        heard(p); p.snd.slow = 0; Thread.sleep(200); p.step(16);
        must(p.snd.peeks.size() == 1 && p.g.song.bundled.equals(p.snd.peek) && p.g.song.title.equals("Coco do Lobisomem"), "três trocas, só a última toca: " + p.snd.peeks);
        Check.on(p, "Anterior"); p.step(16); must(!p.g.song.title.equals("Coco do Lobisomem"), "a de antes"); Check.on(p, "Próxima"); heard(p);
        // a barra leva letra e acorde ao ponto certo, com o dedo
        p.until(() -> p.g.sample() != null && !p.g.sample().lyrics.isEmpty(), 16, "a letra");
        Lyrics.Line line = p.g.sample().lyrics.get(4);
        int at = (int) (line.start + line.end) / 2 - p.g.song.lead;
        Check.on(p, "Pausar"); p.step(16); must(!p.snd.peeking && !p.snd.hushed && Check.has(p, "Ouvir"), "pausar devolve a noite");
        Game.Button b = null; for (Game.Button x : p.g.buttons) if (Steps.BAR.equals(x.text)) b = x;
        float k = p.g.zoom, y = (b.y + 13 + p.g.lift) * k, x0 = (b.x + 7) * k, w = (b.w - 14) * k;
        p.g.touch(0, x0 + w * .1f, y, 0); p.step(16); p.g.touch(0, x0 + w * .5f, y, 1); p.step(16); p.g.touch(0, x0 + w * at / p.g.previa.length, y, 1); p.step(16); p.g.touch(0, x0 + w * at / p.g.previa.length, y, 2); p.step(16);
        must(Math.abs(p.g.previa.pos() - at) < p.g.previa.length / 50 && p.g.steps.at == Steps.SHEET, "a barra em " + p.g.previa.pos() + ", e não em " + at);
        double now = p.g.previa.pos() + p.g.song.lead;
        must(Preview.verses(p.g.sample().lyrics, now)[0].equals(line.text) && Preview.singing(p.g.sample().lyrics, now), "a letra do ponto");
        int kept = p.g.previa.pos(); p.g.touch(0, x0 + w * .1f, y, 0); p.step(16); p.g.touch(0, x0 + w * .9f, y, 1); p.step(16); p.g.touch(0, 0, 0, 3); p.step(16);      // o aparelho toma o gesto no meio
        must(!p.g.steps.pull(x0) && p.g.previa.pos() == kept, "gesto interrompido prende a barra: " + p.g.previa.pos() + ", era " + kept);
        p.shot(to + "perfil");
        Check.on(p, "Ouvir"); p.step(16); must(p.snd.peeking && Math.abs(p.snd.peekPos() - p.g.previa.pos() - (p.g.song.lead - p.g.song.silence)) < 40, "ouvir dali");
        Check.on(p, "Ajustes"); p.step(16); must(p.snd.peeking, "os ajustes não a param"); p.g.key(Game.Key.BACK); p.step(16);
        Check.on(p, "Avançar"); p.step(16); must(p.snd.peeking && Check.has(p, "Pausar"), "segue nos outros passos"); p.shot(to + "instrumento");
        // sair do jogo e começar a partida calam na hora
        p.g.pause(); must(!p.snd.peeking, "fora da tela, calada"); for (int i = 0; i < 100; i++) p.step(16); must(!p.snd.peeking, "e não volta sozinha");
        Check.on(p, "Ouvir"); heard(p); Check.on(p, "Tocar"); must(!p.snd.peeking && p.snd.peek == null, "a partida cala a prévia");
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "tocar"); must(!p.snd.peeking, "nunca duas músicas");
        p.g.toMenu(); p.step(16);
    }
    /** Desligada em Opções; o controle anda nela; e sem letra mostra só o acorde. */
    private static void quiet() throws Exception {
        Check.Phone p = phone(800, 360, new HashMap<>(Map.of("lanes", "4", "diff", "1", "sample", "0", "lyrics", "0")));
        Check.plank(p, 0); Check.song(p, "Frevo do Saci");
        for (int i = 0; i < 120; i++) p.step(16);
        must(p.snd.peeks.isEmpty(), "desligada, não toca sozinha");
        Check.on(p, "Ouvir"); heard(p); for (int i = 0; i < 400; i++) p.step(16);
        must(p.g.sample().lyrics.isEmpty() && p.g.sample().chords.ms.length > 0, "o frevo só tem acordes"); p.shot("previa-sem-letra");
        p.g.pad(20, true); p.g.pad(20, false); p.step(16);
        for (int i = 0; i < p.g.buttons.size(); i++) if (Steps.BAR.equals(p.g.buttons.get(i).text)) p.g.focus = i;
        int was = p.g.previa.pos(); p.g.key(Game.Key.RIGHT); p.step(16); must(p.g.previa.pos() > was + 4900, "a seta avança 5 s"); p.shot("previa-controle");
        p.g.key(Game.Key.DOWN); p.step(16); must(!Steps.BAR.equals(p.g.buttons.get(p.g.focus).text), "e para baixo sai da barra");
        for (int i = 0; i < 2; i++) { p.g.key(Game.Key.BACK); p.step(16); } p.step(16); must(p.g.screen == Game.Screen.MENU && !p.snd.peeking && !p.snd.hushed, "no Início ela para");
    }
}
