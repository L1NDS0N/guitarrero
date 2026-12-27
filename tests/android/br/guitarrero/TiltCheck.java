package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;

/** Gestos (#44): as contas iguais às da web, os dois botões de volume, e a partida: sacudir, inclinar, manche, setas, aviso e Opções. */
final class TiltCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }

    static void all(File script) throws Exception {
        int runs = same(new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8")));
        volume(); play(); options();
        System.out.println("  ok   gestos: " + runs + " séries iguais às da web; sacudir, tocar e os dois volumes quebram a garrafa; inclinar, manche e setas ondulam a nota sem mexer no placar");
    }

    private static int same(JSONArray all) throws Exception {
        for (int r = 0; r < all.length(); r++) {
            JSONArray steps = all.getJSONObject(r).getJSONArray("steps"), want = all.getJSONObject(r).getJSONArray("want");
            Tilt m = new Tilt();
            m.sense = all.getJSONObject(r).getInt("sense");
            int w = 0, key = 0, frame = 0;
            for (int i = 0; i < steps.length(); i++) {
                JSONArray s = steps.getJSONArray(i);
                double at = s.getDouble(0);
                m.move(s.getDouble(1), s.getDouble(2), s.getDouble(3), at);
                m.stick(1, s.getDouble(6), s.getDouble(7));
                int k = s.getInt(8);
                if (k != key) { if (key != 0) m.arrow(key, false); if (k != 0) m.arrow(k, true); key = k; }
                boolean shook = m.take();
                double b = m.step(at, s.getInt(4) == 1, s.getInt(5) == 1);
                frame++;
                if (w < want.length() && want.getJSONArray(w).getInt(0) == i) {
                    JSONArray q = want.getJSONArray(w++);
                    must(shook == (q.getInt(1) == 1) && Math.abs(b - q.getDouble(2)) < 1e-6 && Math.abs(Tilt.sway(b, at, frame % 97 / 97.0) - q.getDouble(3)) < 1e-5, "série " + r + ", passo " + i + ": " + shook + " " + b + ", na web " + q);
                } else must(!shook, "série " + r + ", passo " + i + ": tranco que a web não viu");
            }
            must(w == want.length(), "série " + r + " incompleta");
        }
        return all.length();
    }

    private static void volume() {
        Volume v = new Volume();
        must(v.idle() && v.key(1, true) == Volume.PASS && v.key(1, true) == Volume.PASS && v.key(1, false) == Volume.PASS && v.idle(), "um botão sozinho muda o volume, e repete");
        must(v.key(2, true) == Volume.PASS && !v.idle() && v.key(1, true) == Volume.BOTH, "os dois juntos");
        must(v.key(1, true) == Volume.EAT && v.key(2, true) == Volume.EAT, "segurar os dois não repete nem muda o volume");
        must(v.key(1, false) == Volume.EAT && v.key(1, true) == Volume.BOTH, "soltar um e apertar de novo");
        must(v.key(2, false) == Volume.PASS && v.key(1, false) == Volume.EAT && v.idle(), "quem o Android viu apertar, ele vê soltar");
        must(v.key(1, true) == Volume.PASS && v.key(1, false) == Volume.PASS, "depois, um sozinho volta a valer");
        v.key(1, true); v.clear();
        must(v.key(2, true) == Volume.PASS, "o que ficou preso fora da partida não conta");
    }

    /** O aparelho na mão por um quadro: inclinado roll graus para a direita, com um empurrão de lado. */
    private static double clock;
    private static void frame(Check.Phone p, double roll, double push) {
        double r = Math.toRadians(roll), g = 9.81;
        p.g.tilt.move(-g * Math.sin(r) + push, g * Math.cos(r) * 0.77, g * Math.cos(r) * 0.64, clock += 16);
        p.step(16);
    }
    private static Check.Phone begin(float vw, Map<String, String> prefs, boolean robot) throws Exception {
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        p.step(16);
        p.g.auto = robot;
        p.g.open("coco-do-lobisomem", 1, 5, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        p.until(() -> p.snd.on && p.g.enter.words, 16, "entrada");
        return p;
    }
    /** Espera uma nota longa na mão, com tempo de sobra. */
    private static void hold(Check.Phone p) {
        for (;;) {
            for (Rules.Note n : p.g.rules.hold) if (n != null && n.ms + n.sus - p.snd.pos > 400) return;
            must(p.g.screen == Game.Screen.PLAY, "a música acabou sem nota longa");
            p.g.rules.sp = Math.min(p.g.rules.sp, Rules.SP_MIN - 1);
            frame(p, 0, 0);
        }
    }
    private static void play() throws Exception {
        for (float vw : new float[] {640, 800}) {
            Check.Phone p = begin(vw, new HashMap<>(), true);
            must(p.sensing && p.g.tilt.sense == Tilt.NORMAL, "o sensor não ligou com a música");
            Rules r = p.g.rules;
            // Nota longa: inclinar ondula
            hold(p);
            double most = 0;
            for (int i = 0; i < 20; i++) { frame(p, i * 2, 0); most = Math.max(most, r.bend); }
            must(most > 0.5, "inclinar: " + most);
            p.shot("gestos-ondula-" + (int) vw);
            // Daqui em diante sem o robô, que solta a garrafa sozinho
            p = begin(vw, new HashMap<>(), false);
            r = p.g.rules;
            for (int i = 0; i < 30; i++) { r.rock = 500; frame(p, 0, 0); }
            // Garrafa pronta: o aviso, e o tranco solta uma vez
            r.sp = Rules.SP_MAX / 2; frame(p, 0, 0);
            must(!r.spOn && Cue.ready(r), "soltou sozinho");
            p.shot("gestos-sacode-" + (int) vw);
            for (int i = 0; i < 60; i++) { r.sp = Rules.SP_MAX / 2; r.rock = 500; frame(p, 25 * Math.sin(i / 15.0), 0); must(!r.spOn, "inclinar quebrou a garrafa"); }
            for (int i = 0; i < 28; i++) { r.rock = 500; frame(p, 0, 18 * Math.sin(i * 16 / 220.0 * 2 * Math.PI)); }
            must(r.spOn, "sacudir não quebrou a garrafa");
            must(p.snd.fx.stream().filter(x -> x.equals("starpower")).count() == 1, "um tranco, uma vez");
            // Tocar na garrafa
            r.spOn = false; r.sp = Rules.SP_MAX / 2; r.rock = 500; frame(p, 0, 0);
            p.tap(vw - 84, 90);
            must(r.spOn, "tocar na garrafa");
            // Sem o sensor, o aviso pede o toque; com teclado e controle, a tecla de cada um
            r.spOn = false; r.sp = Rules.SP_MAX / 2; r.rock = 500; p.g.tilt.seen = false; p.step(16);
            p.shot("gestos-toque-" + (int) vw);
            p.g.pad(5, true); p.g.pad(5, false);
            for (int h : new int[] {Cue.KEYS, Cue.PAD}) { p.g.cue.hand = h; r.spOn = false; r.sp = Rules.SP_MAX / 2; r.rock = 500; p.step(16); if (vw == 800) p.shot("gestos-" + (h == Cue.KEYS ? "teclado" : "controle")); }
            p.g.pause(); p.step(16);
            must(!p.sensing, "o sensor ficou ligado na pausa");
        }
        // Inclinar o tempo todo dá o mesmo placar e a mesma garrafa de quem ficou parado
        Rules[] two = new Rules[2];
        for (int k = 0; k < 2; k++) {
            Check.Phone q = begin(640, new HashMap<>(), true);
            for (int i = 0; i < 1500; i++) frame(q, k * 25 * Math.sin(i / 20.0), 0);
            two[k] = q.g.rules;
        }
        must(two[0].hits > 20 && two[0].score == two[1].score && two[0].sp == two[1].sp && two[0].rock == two[1].rock, "inclinar mexeu no placar: " + two[0].score + " e " + two[1].score);
        // Manche e setas, com o balanço desligado: o sensor nem liga
        Check.Phone p = begin(640, new HashMap<>(Map.of("shake", "0")), true);
        must(!p.sensing, "desligado, o sensor ligou");
        for (int way = 0; way < 4; way++) {
            for (int i = 0; i < 40; i++) p.step(16);
            for (;;) { boolean on = false; for (Rules.Note n : p.g.rules.hold) on |= n != null && n.ms + n.sus - p.snd.pos > 300; if (on) break; must(p.g.screen == Game.Screen.PLAY, "sem nota longa"); p.step(16); }
            int s = way % 2 == 0 ? -1 : 1;
            if (way < 2) p.g.stick(way, s, 0.1f); else p.g.tilt.arrow(s, true);
            for (int i = 0; i < 12; i++) p.step(16);
            must(p.g.rules.bend * s > 0.8, (way < 2 ? "manche " : "seta ") + s + ": " + p.g.rules.bend);
            if (way < 2) p.g.stick(way, 0, 0); else p.g.tilt.arrow(s, false);
        }
        for (int i = 0; i < 400; i++) { boolean on = false; for (Rules.Note n : p.g.rules.hold) on |= n != null; if (!on && p.g.rules.bend == 0) return; p.step(16); }
        must(false, "a corda não parou");
    }

    private static void options() throws Exception {
        Check.Phone p = new Check.Phone(800, new HashMap<>(), null, true);
        p.step(16);
        p.tap(300, 87 + 33 * p.g.optionsLine() + 15);
        must(p.g.screen == Game.Screen.OPTIONS, "opções: " + p.g.screen);
        p.tap(504, 7 + 52 + 5 * 41 + 18);                       // Salas e gestos
        for (int want : new int[] {3, 0, 1, 2}) { p.tap(504, 7 + 52 + 18); must(p.g.tilt.sense == want && ("" + want).equals(p.prefs.get("shake")), "sacudir em Opções: " + p.g.tilt.sense); }
        p.step(16); p.shot("gestos-opcoes");
        p.join(); p.step(16); p.shot("gestos-opcoes-cheia");      // com sala à vista, voz e músicas vêm antes
        p.tap(504, 7 + 52 + 18); must("0".equals(p.prefs.get("vroom")), "voz nas salas: " + p.prefs);
        p.tap(230, 7 + 52 + 41 + 18); must("1".equals(p.prefs.get("take")), "sempre receber: " + p.prefs);
        p.tap(504, 7 + 52 + 41 + 18); must("0".equals(p.prefs.get("memes")), "receber memes: " + p.prefs);
        p.tap(230, 7 + 52 + 82 + 18); must("0".equals(p.prefs.get("memeOut")), "mandar memes: " + p.prefs);
        p.tap(504, 7 + 52 + 82 + 18); must(p.g.tilt.sense == 3, "sacudir na terceira linha");
        p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.OPTIONS, "voltar à primeira folha"); p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.MENU, "e ao menu");
    }
}
