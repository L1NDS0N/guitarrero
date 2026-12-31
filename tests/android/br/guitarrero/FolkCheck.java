package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;

/** A turma no menu: a cena convertida responde como a da web (tests/folk_test.mjs), e o toque e o controle mexem com a pessoa certa. */
final class FolkCheck {
    static void run(File script) throws Exception {
        JSONArray s = new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        Check.Phone p = new Check.Phone(800, new HashMap<>(), null, true);       // carrega a cena; nenhum quadro ainda
        for (int k = 0, t = 0; k < s.length(); k++) {
            JSONArray o = s.getJSONArray(k), boxes = o.getJSONArray(8);
            if (o.getInt(0) == 1) Cena.glow(o.getInt(1));
            if (o.getInt(0) == 2) Cena.poke(o.getInt(1), o.getInt(2));
            if (o.getInt(0) == 3) Cena.lead(o.getInt(1), o.getInt(2) & 1);
            if (o.getInt(0) == 4 && t == 0) Cena.lead(0, 1);
            for (int i = 0; i < o.getInt(3); i++) if (o.getInt(0) == 4) Cena.draw(2, 4, t++ * 182, 4, 0); else Cena.draw(2, 3, (k * 40 + i) * 200, 64, 0);      // 4: com a música tocando
            Check.must(Cena.who_at(o.getInt(4), o.getInt(5)) == o.getInt(6) && Cena.list() == o.getInt(7), "passo " + k + ": outra pessoa ou outra conta de figuras");
            for (int w = 0; w < 26; w++) {
                if (o.getInt(0) == 4) {
                    for (int j = 0; w < 8 && j < 3; j++) Check.must(Cena.M.getShort(Cena.crowns() + w * 6 + j * 2) == boxes.getJSONArray(w).getInt(j), "passo " + k + ": cabeça de " + w + ", " + Cena.M.getShort(Cena.crowns() + w * 6 + j * 2) + " em vez de " + boxes.getJSONArray(w).getInt(j));
                    continue;
                }
                int at = Cena.box_at() + w * 16;
                boolean see = Cena.M.getFloat(at + 8) > 0;
                Check.must(see == (boxes.optJSONArray(w) != null), "passo " + k + ": " + w + " na tela");
                for (int j = 0; see && j < 4; j++) Check.must(Math.round(Cena.M.getFloat(at + j * 4) * 8) == boxes.getJSONArray(w).getInt(j), "passo " + k + ": lugar de " + w);
            }
        }
        System.out.println("  ok   quintal: " + s.length() + " momentos da cena iguais aos da web, lugar por lugar");
    }

    /** A partida no baixo: com a cortina aberta o baixista vai para o microfone, fica lá na pausa e volta no menu. */
    static void front() throws Exception {
        for (String calm : new String[] {"0", "1"}) for (float vw : new float[] {640, 800}) {
            Map<String, String> prefs = new HashMap<>();
            prefs.put("calm", calm); prefs.put("part/coco-do-lobisomem", "baixo");
            Check.Phone p = new Check.Phone(vw, prefs, null, true);
            for (int i = 0; i < 10; i++) p.step(16);
            float mic = mid(p, 0)[0], seat = mid(p, 1)[0];
            for (Library.Song s : p.g.lib.songs) if (s.id.equals("coco-do-lobisomem")) p.g.song = s;
            Check.must(p.g.song.playing().equals("baixo"), "baixo não veio: " + p.g.song.playing());
            p.g.auto = true;
            p.g.begin(); p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "tocar o baixo");
            for (int i = 0; i < 260; i++) { p.step(16); if (i == 200 && calm.equals("0")) p.shot("baixista-indo-" + (int) vw); }
            for (int i = 0; i < 300; i++) p.step(16);
            p.shot("baixista-" + (calm.equals("1") ? "calmo-" : "") + (int) vw);
            p.g.pause(); p.step(16); p.step(16);
            Check.must(p.g.screen == Game.Screen.PAUSE && Math.abs(mid(p, 1)[0] - mic) < 40 && Math.abs(mid(p, 0)[0] - seat) < 40, "lugares: baixista " + mid(p, 1)[0] + ", cantor " + mid(p, 0)[0] + ", microfone " + mic + ", canto " + seat);
            p.g.key(Game.Key.BACK); for (int i = 0; i < 260; i++) p.step(16);
            if (p.g.screen != Game.Screen.PLAY) Check.must(Math.abs(mid(p, 0)[0] - mic) < 40, "no menu o cantor não voltou: " + p.g.screen);
        }
        System.out.println("  ok   quintal: no baixo, o baixista vai para o microfone, com e sem Menos movimento");
    }

    private static float[] mid(Check.Phone p, int who) { float[] b = p.g.folk.box(who); return new float[] {b[0] + b[2] / 2, b[1] + b[3] / 2}; }
    static void screens() throws Exception {
        for (float vw : new float[] {640, 800}) {
            Map<String, String> prefs = new HashMap<>();
            Check.Phone p = new Check.Phone(vw, prefs, null, true);
            for (int i = 0; i < 10; i++) p.step(16);
            float[] m = p.g.folk.box(1);
            float x = m[0] + m[2] / 2, y = m[1] + m[3] * 0.3f;                                      // o baixista, que não fica atrás do papel nem dos atalhos
            Check.must(p.g.folk.at(x, y) == 1 && !p.g.covered(x, y), "o baixista não está à vista no menu: " + x + " " + y);
            p.tap(x, y);
            Check.must(p.g.screen == Game.Screen.MENU && p.g.folk.lit == 1, "o primeiro toque não acendeu o baixista: " + p.g.folk.lit);
            for (int i = 0; i < 20; i++) p.step(16);
            p.shot("quintal-menu-" + (int) vw);
            float tall = p.g.folk.box(1)[3];
            p.tap(x, y);
            for (int i = 0; i < 60; i++) p.step(16);
            Check.must(p.g.folk.box(1)[3] > tall * 1.2f, "o segundo toque não chamou a câmera");
            for (int i = 0; i < 700; i++) p.step(16);
            Check.must(p.g.folk.lit < 0 && p.g.folk.box(1)[3] < tall * 1.1f, "o nome ou a câmera não voltou");
            p.tap(vw / 2 - 60, 210);
            Check.must(p.g.folk.lit < 0, "tocou através do menu");

            p.g.key(Game.Key.DOWN); p.step(16); p.g.focus = 0;                                       // controle: da barra para a direita, por Tocar, chega-se ao quintal
            for (int i = 0; i < 2 + p.g.home.squares.size() - 1; i++) { p.g.key(Game.Key.RIGHT); p.step(16); }
            p.step(16); p.g.key(Game.Key.OK); p.step(16);
            Check.must(p.g.screen == Game.Screen.YARD, "o controle não abriu o quintal: " + p.g.screen);
            java.util.Set<Integer> met = new java.util.HashSet<>();
            for (int i = 0; i < 30; i++) { p.g.key(Game.Key.RIGHT); p.step(16); met.add(p.g.folk.lit); }
            for (int w = 0; w < 8; w++) Check.must(met.contains(w), "as setas não passaram por " + w + ": " + met);
            while (p.g.folk.lit != 3) { p.g.key(Game.Key.LEFT); p.step(16); }
            p.g.key(Game.Key.OK);
            for (int i = 0; i < 70; i++) p.step(16);
            p.shot("quintal-" + (int) vw);
            for (int i = 0; i < 400; i++) p.step(16);
            Check.must(p.g.folk.lit == 3, "com o controle, o nome fica");
            for (int w = 0; w < 8; w++) { float[] at = mid(p, w); p.tap(at[0], at[1]); Check.must(p.g.folk.lit == w, "toque em " + w + " achou " + p.g.folk.lit); }
            p.g.key(Game.Key.BACK); p.step(16); p.step(16);
            Check.must(p.g.screen == Game.Screen.MENU && !p.quit, "voltar ao menu");

            prefs.put("calm", "1");                                                                 // Menos movimento: reage, e a câmera não sai do lugar
            Check.Phone q = new Check.Phone(vw, prefs, null, true);
            q.step(16); PedalCheck.press(q, "Quintal");
            Check.must(q.g.screen == Game.Screen.YARD, "a tábua não abriu o quintal");
            q.step(16);
            float still = q.g.folk.box(7)[3];
            float[] at = mid(q, 1);
            q.tap(at[0], at[1]); q.tap(at[0], at[1]);
            for (int i = 0; i < 60; i++) { q.step(16); Check.must(q.g.folk.box(7)[3] < still * 1.2f, "a câmera andou com Menos movimento"); }
        }
        System.out.println("  ok   quintal: toque e controle acham a pessoa certa, o menu não deixa passar toque, câmera parada em Menos movimento");
    }
}
