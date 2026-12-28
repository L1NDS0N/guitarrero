package br.guitarrero;

import java.util.HashMap;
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
}
