package br.guitarrero;

import java.util.HashMap;
import java.util.Map;

/** Opções (#45): cada ajuste num toque, a legenda sem mudar nada, e o caminho inteiro só com o controle. Uma foto de cada assunto, nas duas larguras. */
final class OptionsCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static void press(Check.Phone p, Game.Key... keys) { for (Game.Key k : keys) { p.g.key(k); p.step(16); } }

    static void all() throws Exception {
        for (float vw : new float[] {640, 800}) touch(vw);
        heads(); pad();
        Check.Phone p = new Check.Phone(800, new HashMap<>(), null, true);
        Check.openOptions(p); p.step(16);                   // #192: o Voltar tem 40 de altura, e o alvo, 42; mais longe que isso, nada
        p.tap(60, 3); p.step(16); must(p.g.screen == Game.Screen.OPTIONS, "um toque no vazio abriu " + p.g.screen);
        p.tap(60, 6.3f); p.step(16); must(p.g.screen == Game.Screen.MENU, "o toque rente ao Voltar não valeu: " + p.g.screen);
        System.out.println("  ok   opções: 26 ajustes em 6 assuntos por toque, em 640 e 800; no nome, só a legenda; e tudo pelo controle, com voltar por passos");
    }

    private static void touch(float vw) throws Exception {
        PitchCheck.Ear ear = new PitchCheck.Ear();
        Check.ear = ear; Check.Phone.camera = true;
        Map<String, String> prefs = new HashMap<>();
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        Check.ear = null; Check.Phone.camera = false;
        p.join();
        Check.openOptions(p); p.step(16);
        String tail = "-" + (int) vw;
        String[][] shown = {{"split", "slide", "tie", "moon", "arrow"}, {"bar", "lyrics", "chords", "tint", "strings", "calm"}, {"theme", "cry", "clicks", "buzz", "hum", "wide"}, {"rival", "vroom", "tuner", "take", "memes", "memeOut"}, {"botoes", "pads", "gest", "lean", "shake", "hand"}, {"graficos", "place", "cam", "silent", "space", "rever"}};
        String[] name = {"jogo", "tela", "som", "salas", "controle", "aparelho"};
        for (int i = 0; i < shown.length; i++) {
            float low = 0;
            for (String k : shown[i]) {
                float[] f = p.g.panel.find(vw, k);
                must(f != null && f[1] > low - 1, k + " fora do lugar");
                p.tap(f[0], f[1]);
                String was = prefs.toString();
                boolean opens = k.equals("botoes") || k.equals("rever") || k.equals("tuner") || k.equals("pads") || k.equals("hand") || k.equals("space");
                if (!opens) { p.tap(f[2] - 110, f[3]); must(was.equals(prefs.toString()), "tocar no nome mudou " + k); p.step(16); p.shot("opcoes-" + name[i] + (k.equals(shown[i][0]) ? "" : "-" + k) + tail); }
                if (opens) continue;
                p.tap(f[2], f[3]); must(!was.equals(prefs.toString()), "um toque não mudou " + k);
                String now = prefs.toString();
                p.tap(vw - (vw - Math.min(vw, 800)) / 2 - 60, 268); must(!now.equals(prefs.toString()), "o botão da direita não mudou " + k);
            }
        }
        p.shot("opcoes-aparelho" + tail);
        for (String k : new String[] {"tuner", "pads", "space"}) {      // abre num toque, e a volta é para Opções
            Check.option(p, k);
            must(p.g.screen != Game.Screen.OPTIONS, k + " não abriu");
            p.step(16); p.g.key(Game.Key.BACK); p.step(16);
            must(p.g.screen == Game.Screen.OPTIONS, "de " + k + " para Opções: " + p.g.screen);
        }
        Check.option(p, "hand"); must(p.g.hand.adjusting, "mão"); p.g.hand.adjusting = false;
        Check.option(p, "rever"); must(p.g.screen == Game.Screen.INTRO, "rever: " + p.g.screen);
    }

    /** Notas com seta (#192): uma linha só, e o que se guarda continua sendo arrow e pulls. O que já estava guardado não muda até a pessoa mexer. */
    private static void heads() throws Exception {
        String[][] was = {{null, null, "Difícil e Expert"}, {"0", "0", "Desligado"}, {"1", "0", "Difícil e Expert"}, {"1", "1", "Em todas"}, {"0", "1", "Fácil e Médio"}};
        String[] next = {"11", "10", "11", "00", "11"};
        for (int i = 0; i < was.length; i++) {
            Map<String, String> prefs = new HashMap<>();
            if (was[i][0] != null) { prefs.put("arrow", was[i][0]); prefs.put("pulls", was[i][1]); }
            Check.Phone p = new Check.Phone(640, prefs, null, true);
            p.step(16); Check.openOptions(p); p.step(16);
            must(Game.HEADS[p.g.heads()].equals(was[i][2]), "Notas com seta: " + Game.HEADS[p.g.heads()]);
            must(java.util.Objects.equals(prefs.get("arrow"), was[i][0]) && java.util.Objects.equals(prefs.get("pulls"), was[i][1]), "abrir mudou o guardado: " + prefs);
            float[] f = p.g.panel.find(640, "arrow"); p.tap(f[2] - 110, f[3]); p.step(16); p.shot("opcoes-setas-" + i);
            Check.option(p, "arrow");
            must(next[i].equals(prefs.get("arrow") + prefs.get("pulls")), "de " + was[i][2] + " para " + prefs);
        }
    }

    private static void pad() throws Exception {
        Map<String, String> prefs = new HashMap<>();
        Check.Phone p = new Check.Phone(800, prefs, null, true);
        Game.Key u = Game.Key.UP, d = Game.Key.DOWN, l = Game.Key.LEFT, r = Game.Key.RIGHT, ok = Game.Key.OK, back = Game.Key.BACK;
        p.step(16);
        press(p, u, u);                                     // o primeiro toque do controle cai na tábua Sobre; para cima, a lista
        for (int i = 0; i < 9; i++) press(p, d);
        press(p, ok); must(p.g.screen == Game.Screen.OPTIONS, "abrir: " + p.g.screen);
        press(p, d, r, d, d, ok);                           // Tela, Acordes
        must("0".equals(prefs.get("chords")), "Acordes pelo controle: " + prefs);
        p.step(16); p.shot("opcoes-controle-lista");
        press(p, r, ok); must("1".equals(prefs.get("chords")), "o botão grande pelo controle");
        p.step(16); p.shot("opcoes-controle-botao");
        press(p, l, u, u, u, ok); must("0".equals(prefs.get("bar")), "a lista para na primeira");
        press(p, back); must(p.g.screen == Game.Screen.OPTIONS, "voltar da lista é ir ao assunto");
        p.step(16); p.shot("opcoes-controle-assunto");
        press(p, d, d, r, d, ok); must(p.g.screen == Game.Screen.PADS, "Configurar controle: " + p.g.screen);
        press(p, back); must(p.g.screen == Game.Screen.OPTIONS, "e volta");
        press(p, d, d, ok); must(p.g.tilt.sense == 3, "volta para a mesma linha");
        press(p, l, d, d, r, d, d, d, d, ok); must(p.g.screen == Game.Screen.SPACE, "Espaço e limpeza: " + p.g.screen);
        press(p, back, back, back); must(p.g.screen == Game.Screen.MENU, "voltar por passos: " + p.g.screen);
        press(p, ok); must(p.g.screen == Game.Screen.OPTIONS, "abrir de novo: " + p.g.screen);
        for (int i = 0; i < 9; i++) press(p, u);
        press(p, ok); must(p.g.screen == Game.Screen.MENU, "a tábua Voltar: " + p.g.screen);
    }
}
