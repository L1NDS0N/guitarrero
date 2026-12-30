package br.guitarrero;

import java.util.HashMap;
import java.util.Map;

/** Slide (#126), hammer-on e pull-off (#127): uma música inteira com dois polegares, no Difícil com 4 botões, com todos os gestos juntos. */
final class GlideCheck {
    static void must(boolean ok, String what) { Check.must(ok, what); }

    /** Cada gesto tem a sua chave em Opções (#145): desligada, some só ele, e continua assim depois de reabrir. */
    private static void keys() throws Exception {
        String[] name = {"slide", "tie", "moon", "arrow"};
        Map<String, String> prefs = new HashMap<>(Map.of("diff", "2", "lanes", "4"));
        for (int off = -1; off < 5; off++) {
            Check.Phone p = new Check.Phone(800, prefs, null, off < 1);
            p.step(16);
            if (off >= 0) {
                Check.openOptions(p);
                for (int k = 0; k < 4; k++) if (off == 4 ? k < 3 : k == off || k == off - 1) for (int t = 0; t < (k == 3 ? 2 : 1); t++) Check.option(p, name[k]);      // desliga a da vez e religa a de antes; no fim, as três que faltam; as setas passam por Em todas
                if (off == 0) p.shot("opcoes-gestos");
                for (int k = 0; k < 4; k++) must((off == 4 || k == off ? "0" : "1").equals(prefs.getOrDefault(name[k], "1")), name[k] + " em Opções, vez " + off + ": " + prefs);
                p = new Check.Phone(800, prefs, null, false); p.step(16);
            }
            Check.Phone q = p;
            p.g.open("na-gruta-do-rei-da-montanha", 2, 4, 1);
            p.until(() -> q.g.screen == Game.Screen.PLAY, 16, "abrir");
            int[] n = new int[4];
            for (Rules.Note x : p.g.rules.notes) { if (x.to != null && x.to.tie == 0) n[0]++; if (x.tie > 0) n[1]++; if (x.moon > 0) n[2]++; if (x.pull != null) n[3]++; }
            for (int k = 0; k < 4; k++) must((n[k] == 0) == (off == 4 || k == off), name[k] + ", vez " + off + ": " + n[k] + " na música");
        }
        System.out.println("  ok   uma chave para cada gesto: slide, ligadas, luas e setas, juntas ou uma a uma");
    }

    static void run() throws Exception {
        keys();
        for (int way = 0; way < 5; way++) for (int bad = 0; bad < (way > 2 ? 1 : 4); bad++) {      // way: 0 nos botões, 1 nos pinos, 2 nos pinos com a tela em pé, 3 e 4 nos botões lado a lado e espalhados; bad, 0: tudo certo; 1: segura e não arrasta; 2: solta no meio; 3: solta no meio e aperta a chegada
            Check.Phone p = new Check.Phone(800, new HashMap<>(Map.of("diff", "2", "lanes", "4", "pins", way == 1 ? "1" : "0", "botoes", way < 3 ? "0" : "" + (way - 2), "botoes/4", ArrangeCheck.SPOTS)), null, bad == 0);
            if (way == 2) UprightCheck.turn(p, 440, 978);
            p.step(16);
            p.g.open("na-gruta-do-rei-da-montanha", 2, 4, 1);
            p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
            Rules r = p.g.rules;
            int slides = 0, ties = 0, next = 0, shots = 0, combo = 0;
            Rules.Note first = null;
            for (Rules.Note n : r.notes) if (n.to != null && n.to.tie > 0) ties++; else if (n.to != null) { slides++; if (first == null) first = n; }
            must(slides > 6 && ties > 10, "slides e ligadas na música: " + slides + ", " + ties);
            float[][] pads = p.g.board.pads;
            must(p.g.board.pins == (way == 1 || way == 2), "nos pinos");
            double[] off = {0, 0}, spin = {0, 0};           // por polegar: quando soltar; começo da volta da lua
            Rules.Note[] on = {null, null};
            int[] at = {0, 0};
            while (p.g.screen == Game.Screen.PLAY && (bad == 0 || first.to.st == 0)) {
                double now = p.snd.pos;
                for (int s = 0; s < 2; s++) if (on[s] != null) {
                    Rules.Note n = on[s];
                    if (n.to != null && n.to.tie == 0 && !(bad == 1)) {      // acompanha a fita
                        double k = Math.min(1, (now - n.ms) / (n.to.ms - n.ms));
                        if (bad > 1 && k > 0.4) { p.g.touch(s, 0, 0, 2); on[s] = null; continue; }
                        float q = (float) Thumbs.bend(k); int to = Thumbs.lane(n.to);
                        p.g.touch(s, pads[at[s]][0] * (1 - q) + pads[to][0] * q, pads[at[s]][1] * (1 - q) + pads[to][1] * q, 1);
                    }
                    if (n.moon > 0) { double a = Math.toRadians(-90 + 330 * Math.min(1, (now - spin[s]) / 650) * Moons.way(n.turn[s])); p.g.touch(s, pads[at[s]][0] + (float) Math.cos(a) * 38, pads[at[s]][1] + (float) Math.sin(a) * 38, 1); }
                    if (off[s] <= now) { p.g.touch(s, 0, 0, 2); on[s] = null; }
                }
                for (; next < r.notes.length && r.notes[next].ms <= now; next++) {
                    Rules.Note n = r.notes[next];
                    if (n.tie == Thumbs.PULL) { off[Thumbs.side(Thumbs.source(n), 4)] = now; continue; }      // solta a primeira; a outra mão já segura a segunda
                    if (n.from != null && n.tie == 0 && (n != first.to || bad != 3)) continue;
                    for (int l = 0; l < 4; l++) if ((n.mask >> l & 1) != 0) {
                        int s = Thumbs.side(l, 4), to = n.pull == null ? 0 : n.pull[s];
                        if (on[s] != null) p.g.touch(s, 0, 0, 2);
                        p.g.touch(s, pads[l][0], pads[l][1], 0);
                        for (int d = 12; to != 0 && d <= 36; d += 12) p.g.touch(s, pads[l][0] + Thumbs.dx(to, s) * d, pads[l][1] + Thumbs.dy(to) * d, 1);
                        on[s] = n; at[s] = l; spin[s] = now;
                        off[s] = n.to != null && n.to.tie == Thumbs.PULL && l == Thumbs.source(n.to) ? 1e9 : n.to != null ? n.to.ms + Math.max(60, n.to.sus - 60) : now + (n.moon > 0 ? Math.max(710, n.sus - 60) : Math.max(60, n.sus - 60));
                    }
                }
                if (bad == 0 && now > first.ms - 700 + shots * 230 && shots < 9) p.shot((way == 0 ? "slide-" : way == 1 ? "slide-pinos-" : way == 2 ? "slide-em-pe-" : way == 3 ? "slide-lado-" : "slide-livre-") + shots++);
                combo = Math.max(combo, r.combo);
                p.step(16);
            }
            if (bad == 0) must(r.misses == 0 && r.hits == r.notes.length, "slides com o polegar: " + r.hits + "/" + r.notes.length + ", " + r.misses + " erros");
            else must(first.st == 1 && first.to.st == 2 && r.misses == 1 && r.combo == 0, "sem chegar, caso " + bad + ": " + first.st + " " + first.to.st + ", " + r.misses);
            if (bad == 0) System.out.println("  ok   slides " + new String[] {"nos botões", "nos pinos", "nos pinos, em pé", "nos botões lado a lado", "nos botões espalhados"}[way] + ": " + slides + " com o polegar, e " + ties + " ligadas, numa música inteira, " + combo + " notas seguidas; parado ou solto no meio, só a chegada se perde");
        }
    }
}
