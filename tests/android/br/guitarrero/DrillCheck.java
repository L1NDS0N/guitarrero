package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** O treino dos gestos (#148): contas iguais às da web, lições tocadas com o dedo nas três telas, e os caminhos de ida e volta. */
final class DrillCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }
    private static final Rules.Events NONE = new Rules.Events() { public void hit() { } public void miss() { } public void star() { } public void say(String s) { } public void phrase(String s) { } public void cast(String s) { } };

    static JSONObject lesson(JSONObject T, String id) {
        for (int i = 0; i < T.optJSONArray("lessons").length(); i++) if (T.optJSONArray("lessons").optJSONObject(i).optString("id").equals(id)) return T.optJSONArray("lessons").optJSONObject(i);
        throw new AssertionError(id);
    }
    static void rules(File script) throws Exception {
        JSONObject T = new JSONObject(Library.text(new java.io.FileInputStream(new File(Check.assets, "treino.json"))));
        JSONArray all = new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        int steps = 0;
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.getJSONObject(i);
            Drill d = new Drill(T, lesson(T, o.getString("id")), "touch", NONE);
            if (o.getInt("from") > 0) d.jump(o.getInt("from"));
            JSONArray s = o.getJSONArray("steps"), want = o.getJSONArray("want");
            for (int k = 0; k < s.length(); k++, steps++) {
                JSONArray a = s.getJSONArray(k);
                d.tick(a.getDouble(0), a.getInt(1), a.getInt(2), a.getInt(3), a.getDouble(4), a.getInt(5) != 0);
                if (k % 7 != 0) continue;
                JSONArray w = want.getJSONArray(k / 7);
                String at = o.getString("id") + " roteiro " + i + " passo " + k + ": ";
                double[] got = {d.stage, d.now, d.wait, d.rest, d.done, d.group, d.slow, d.play.hits, d.play.misses};
                for (int j = 0; j < got.length; j++) must(Math.abs(got[j] - w.getDouble(j)) < 1e-6, at + "campo " + j + ": " + got[j] + " x " + w.get(j));
                must(d.says().equals(w.getString(9)) && d.bad.equals(w.getString(10)), at + d.says() + " / " + d.bad + " x " + w.get(9) + " / " + w.get(10));
                for (int h = 0; h < 2; h++) {
                    Drill.Pose p = d.hand(h);
                    JSONArray q = w.getJSONArray(11).optJSONArray(h);
                    must((p == null) == (q == null), at + "polegar " + h);
                    if (p == null) continue;
                    double[] v = {p.l, p.to, p.k, p.down ? 1 : 0, p.off, p.dir, p.drag, p.turn, p.arc};
                    for (int j = 0; j < v.length; j++) must(Math.abs(v[j] - q.getDouble(j)) < 1e-6, at + "polegar " + h + " campo " + j + ": " + v[j] + " x " + q.get(j));
                }
                double[] f = d.phone();
                JSONArray q = w.optJSONArray(12);
                must((f == null) == (q == null) && (f == null || Math.abs(f[0] - q.getDouble(0)) + Math.abs(f[1] - q.getDouble(1)) < 1e-6), at + "celular");
                must(Math.abs(d.curl[0] - w.getDouble(13)) + Math.abs(d.curl[1] - w.getDouble(14)) < 1e-6, at + "volta");
            }
        }
        System.out.println("  ok   treino: igual ao da web em " + all.length() + " roteiros, " + steps + " quadros");
    }

    /** Os dedos fazem o que os polegares desenhados mostram. fail, uma vez: solta ou larga o gesto no começo da lição. */
    static void fingers(Check.Phone p, Drill d, float[][] on, String film) {
        float[][] pads = p.g.board.pads;
        boolean free = d.rest > 0 || d.stage == Drill.SEE;
        java.util.List<Drill.Stroke> all = Drill.strokes(d.play.notes);
        for (int s = 0; s < 2; s++) {
            Drill.Pose q = free ? null : d.gate() != null ? d.hand(s) : Drill.pose(all, s, d.now);
            if (q == null || !q.down) { if (on[s] != null) p.g.touch(s, on[s][0], on[s][1], 2); on[s] = null; continue; }
            double a = (Moons.start(q.arc) - 1) * Math.PI / 2 + Moons.way(q.arc) * q.turn, r = q.moon > 0 ? 38 : 0;
            float k = (float) q.k, x = pads[q.l][0] * (1 - k) + pads[q.to][0] * k + (float) (Thumbs.dx(q.dir, s) * q.drag * 40 + Math.cos(a) * r), y = pads[q.l][1] * (1 - k) + pads[q.to][1] * k + (float) (Thumbs.dy(q.dir) * q.drag * 40 + Math.sin(a) * r);
            if (on[s] != null && on[s][2] != q.l) { p.g.touch(s, on[s][0], on[s][1], 2); on[s] = null; }
            if (on[s] == null) { p.g.touch(s, pads[q.l][0], pads[q.l][1], 0); if (r > 0) p.g.touch(s, x, y, 1); } else p.g.touch(s, x, y, 1);
            on[s] = new float[] {x, y, q.l};
        }
    }
    private static long moved;
    private static final String[] TOUCH = {"hammer", "pull", "slide", "arrows", "half", "full", "twin", "star", "sway", "pins", "up"};
    static Check.Phone phone(float w, float h, Map<String, String> more) throws Exception {
        Map<String, String> m = new HashMap<>(Map.of("diff", "2", "lanes", "4")); m.putAll(more);
        Check.Phone p = new Check.Phone(Math.max(w, h) == h ? 800 : (int) w, m, null, true);
        if (h > w) UprightCheck.turn(p, w, h);
        p.step(16);
        return p;
    }
    /** Uma lição inteira com os dedos; volta com o cartão do fim na tela. */
    static void play(Check.Phone p, String id, String shot) throws Exception {
        float[][] on = {null, null};
        int n = 0, stage = -1; double at = 0; int left = 0;
        while (p.g.drills.d != null) {
            Drill d = p.g.drills.d;
            if (d.stage != stage) { stage = d.stage; left = 1; }
            if (d.lesson.optBoolean("up") && !p.g.upright()) { p.step(16); p.shot("treino-vire"); UprightCheck.turn(p, 440, 978); }
            fingers(p, d, on, null);
            if (d.stage != Drill.SEE && "sway".equals(d.lesson.optString("act"))) { double r = Math.sin(n / 20.0) * 0.6; p.g.tilt.move(-9.8 * Math.sin(r), 9.8 * Math.cos(r) * 0.77, 9.8 * Math.cos(r) * 0.64, 5000 + (moved += 16)); }
            if (d.stage != Drill.SEE && "star".equals(d.lesson.optString("act")) && d.now >= 1900) p.g.key(Game.Key.STAR);
            p.step(16);
            if (shot != null && p.g.drills.d != null && left > 0 && d.now > (d.play.notes.length > 0 ? d.play.notes[0].ms + 220 : 1500)) { left = 0; p.shot(shot + "-" + id + "-" + d.stage); }
            must(n++ < 9000, "lição que não acaba: " + id + ", etapa " + d.stage + ", " + d.bad);
        }
        must(p.g.screen == Game.Screen.DRILLS, id + ": acabou em " + p.g.screen);
        must(Arrays.asList(p.prefs.getOrDefault("tips", "").split(" ")).contains("li." + id), id + " aprendida");
        p.step(16);
    }
    static void screens() throws Exception {
        for (float[] s : new float[][] {{806, 360}, {640, 360}, {440, 978}, {440, 782}}) {
            boolean tall = s[1] > s[0];
            Check.Phone p = phone(s[0], s[1], Map.of());
            String name = "treino-" + (int) s[0] + "x" + (int) s[1];
            p.shot(name + "-menu");
            p.g.drills.open(Game.Screen.MENU); p.step(16); p.shot(name + "-lista");
            for (String id : TOUCH) {
                if (tall && id.equals("up")) continue;
                p.g.drills.open(Game.Screen.MENU, id); must(p.g.screen == Game.Screen.DRILL, "abrir " + id);
                play(p, id, s[0] == 640 ? null : name);
                if (id.equals("hammer")) p.shot(name + "-fim");
                if (id.equals("up")) UprightCheck.turn(p, s[0], s[1]);
            }
            p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.DRILLS, "do cartão para a lista"); p.shot(name + "-aprendidas");
            p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.MENU, "da lista para o menu");
        }
        System.out.println("  ok   treino: as lições tocadas como o polegar mostra, deitado e em pé");
    }
    /** Com câmera, a pinça e as Libras entram na lista, e abrem a tela delas. */
    static void camera() throws Exception {
        Check.Phone.camera = true;
        try {
            for (float[] s : new float[][] {{806, 360}, {440, 978}}) {
                Check.Phone p = phone(s[0], s[1], Map.of());
                p.g.drills.open(Game.Screen.MENU); p.step(16); p.shot("treino-" + (int) s[0] + "x" + (int) s[1] + "-camera");
                p.g.drills.open(Game.Screen.MENU, "signs"); p.step(16); must(p.g.hand.signs, "as Libras abrem a escolinha");
                p.g.key(Game.Key.BACK); p.step(16);
                p.g.drills.open(Game.Screen.MENU, "hand"); must(!p.g.hand.signs, "a pinça abre a dela");
            }
        } finally { Check.Phone.camera = false; }
        System.out.println("  ok   treino: a câmera, pela lista");
    }
    /** Aperta um lugar da folha, com a tela em pé ou deitada. */
    private static void press(Check.Phone p, float x, float y) { float k = p.g.zoom; p.tap(x * k, (y + p.g.lift) * k); }
    /** Da pausa e do resultado para o treino, e de volta; o convite; as chaves. */
    static void ways() throws Exception {
        for (float[] s : new float[][] {{806, 360}, {440, 978}}) {
            boolean tall = s[1] > s[0];
            Check.Phone p = phone(s[0], s[1], Map.of("shake", "0"));
            String name = "treino-" + (int) s[0] + "x" + (int) s[1];
            p.g.open("coco-do-lobisomem", 2, 4, 1);
            p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
            Rules r = p.g.rules; Moons moons = p.g.board.moons;
            while (r.now < 6000) p.step(16);
            must(r.misses > 0, "ninguém tocou, e nada se perdeu");
            p.g.pause(); p.step(16); must(p.g.screen == Game.Screen.PAUSE, "pausa");
            p.shot(name + "-pausa");
            double at = p.snd.pos; int gone = r.misses; long score = r.score;
            press(p, p.vw / p.g.zoom / 2 + 60, 229);
            must(p.g.screen == Game.Screen.DRILLS, "treino pela pausa, ficou em " + p.g.screen);
            p.g.drills.open(Game.Screen.PAUSE, "hammer"); play(p, "hammer", null);
            p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.DRILLS, "lista");
            p.shot(name + "-lista-na-pausa");
            p.g.key(Game.Key.BACK); p.step(16);
            must(p.g.screen == Game.Screen.PAUSE && p.g.rules == r && r.misses == gone && r.score == score && p.snd.pos == at, "a música espera como estava");
            p.g.key(Game.Key.START); p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "continuar");
            for (int i = 0; i < 60; i++) p.step(16);
            must(p.g.rules == r && r.now > 6500 && p.g.board.moons == moons, "a partida segue com as notas dela");
            // o convite: só com o mesmo gesto errado várias vezes, uma vez por gesto, e só no resultado
            int n = 0;
            for (Rules.Note x : r.notes) if (x.st == 0 && x.from == null && x.moon == 0 && n < 6) { x.pull = new int[] {1, 0}; x.st = 2; n++; }
            p.snd.pos = 1e7; p.until(() -> p.g.screen == Game.Screen.END, 16, "acabar");
            for (int i = 0; i < 80; i++) p.step(16);
            boolean asked = p.g.tips.showing().equals("treino");
            p.shot(name + "-convite");
            must(asked && p.prefs.get("tips").contains("cv."), "convite: " + asked + ", " + Drill.stumbles(r.notes, "arrows"));
            p.g.drills.open(Game.Screen.END, "arrows"); play(p, "arrows", null);
            p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.END && p.g.rules == r, "de volta ao resultado");
            p.g.key(Game.Key.BACK); p.step(16);
            // desligado nas partidas, o gesto vale na lição; no fim, a pessoa liga ali mesmo
            p.g.drills.open(Game.Screen.MENU, "sway"); must(p.g.tilt.sense != Tilt.OFF, "o sensor vale na lição");
            play(p, "sway", null); must(p.g.tilt.sense == Tilt.OFF, "e volta a ficar desligado");
            p.shot(name + "-chave");
            press(p, p.vw / p.g.zoom / 2, 40 + 132 + 25); must(p.g.tilt.sense == Tilt.NORMAL && "2".equals(p.prefs.get("shake")), "ligar no cartão: " + p.prefs.get("shake"));
            p.g.drills.open(Game.Screen.MENU, "pins"); p.step(16); must(p.g.board.pins, "nos pinos, com a opção desligada");
            p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.DRILLS && (tall || !p.g.board.pins), "sair no meio");
        }
        System.out.println("  ok   treino: da pausa e do resultado e de volta, convite e chaves");
    }
}
