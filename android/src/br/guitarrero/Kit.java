package br.guitarrero;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;

/** Esteira de bateria (#75): uma pista por peça e o bumbo atravessado. A máscara de 5 pistas das notas de bateria já diz a peça, em qualquer música guardada. Igual a web/js/kit.js. */
final class Kit {
    static final int LANES = 5;                             // para as regras, as cinco pistas de sempre
    static final String[] PIECES = {"Bumbo", "Caixa", "Chimbal", "Tambor", "Prato"};
    static final int[] PAD = {4, 0, 1, 2, 3};               // no controle, o bumbo fica no X; as peças, nos botões de cima
    private static final int[] FIRST = {1, 4, 0, 3, 2}, MOST = {1, 2, 3, 5};      // o que fica quando não cabem todas, e quantas juntas em cada dificuldade
    private Kit() { }

    private static int few(int m, int most) { int out = 0; for (int l : FIRST) if ((m >> l & 1) != 0 && most-- > 0) out |= 1 << l; return out; }

    /** As notas da dificuldade, cada pista uma peça. Do Fácil ao Difícil as pistas foram espremidas, e a peça de verdade está na nota de mesma hora do Expert. */
    static Rules.Note[] notes(JSONArray all, int diff) throws JSONException {
        Map<Integer, Integer> real = new HashMap<>();
        for (Rules.Note n : Library.Chart.notes(all, 3, LANES)) real.put(n.ms, n.mask);
        Rules.Note[] out = Library.Chart.notes(all, diff, LANES);
        for (Rules.Note n : out) { Integer m = real.get(n.ms); n.mask = few(m == null ? n.mask : m, MOST[diff]); n.sus = 0; }
        return out;
    }
    /** Só para quem toca na tela, com dois polegares: uma peça de cada lado, e o bumbo no polegar que sobrar. */
    static void hands(Rules.Note[] notes) {
        for (Rules.Note n : notes) {
            int left = few(n.mask & 6, 1), right = few(n.mask & 24, 1);
            n.worth = Integer.bitCount(n.mask);
            n.mask = left | right | (left != 0 && right != 0 ? 0 : n.mask & 1);
        }
    }

    /* ---------------------------------------------- os pedais da bateria (#205): ela não tem nota longa. Cada acerto abre o efeito por um instante, e a virada fechada sem erro o segura mais */

    private static final int OPEN = 300, ECHO = 1400, TOMS = 3, NEAR = 400, CLOSE = 700;       // ms aberto num acerto e no fim da virada; tambores que fazem uma virada; ms entre as notas dela, e até a que a fecha
    private static boolean roll(int m) { return (m & 8) != 0 || (m & 2) != 0 && (m & 20) == 0; }
    /** As viradas, {primeira, última}: tambores seguidos, com ou sem caixa no meio, até a nota que as fecha. A máscara é a das peças. */
    static List<int[]> fills(Rules.Note[] notes) {
        List<int[]> out = new ArrayList<>();
        for (int i = 0; i < notes.length; i++) {
            if (!roll(notes[i].mask)) continue;
            int k = i, toms = 0;
            for (; k < notes.length && roll(notes[k].mask) && (k == i || notes[k].ms - notes[k - 1].ms <= NEAR); k++) if ((notes[k].mask & 8) != 0) toms++;
            int end = k < notes.length && !roll(notes[k].mask) && notes[k].ms - notes[k - 1].ms <= CLOSE ? k : k - 1;
            if (toms >= TOMS) out.add(new int[] {i, end});
            i = k - 1;
        }
        return out;
    }
    /** Quando o efeito soa. step, a cada quadro, com as notas julgadas (st: 1 acerto, 2 erro) e os acertos até agora: held e bend são os da nota longa, em Pedal. */
    static final class Strike {
        boolean held; double bend;
        private final List<int[]> fills;
        private int next, was;
        private double open = -1, echo = -1;
        Strike(Rules.Note[] pieces) { fills = fills(pieces); }
        void step(double now, Rules.Note[] notes, int hits) {
            if (hits > was) open = now + OPEN;
            was = hits;
            for (; next < fills.size() && notes[fills.get(next)[1]].st != 0; next++) {
                boolean clean = true;
                for (int i = fills.get(next)[0]; i <= fills.get(next)[1]; i++) clean &= notes[i].st == 1;
                if (clean) echo = now + ECHO;
            }
            bend = now < echo ? 1 : 0; held = now < open || bend > 0;
        }
    }
}
