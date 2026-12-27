package br.guitarrero;

/** A música tocada com letras do alfabeto manual de Libras: igual a signChart, due e LATE de web/js/libras.js, conferido por roteiro. Quem lê as letras é a página da câmera. */
final class Libras {
    static final int LATE = 350, ENOUGH = 2;                // ms depois da nota em que o sinal ainda vale; letras que é preciso saber para tocar
    static final String[] KEYS = {"V", "E", "A", "U", "L", "O"};
    private static final int[] REST = {3400, 2600, 2000, 1700};      // ms entre um sinal e outro, por dificuldade

    /** all: as notas em 6 cordas. bar: quais batidas abrem compasso. known: pistas das letras que a pessoa já sabe. */
    static Rules.Note[] signChart(Rules.Note[] all, int[] beats, boolean[] bar, int diff, int[] known) {
        java.util.List<Rules.Note> out = new java.util.ArrayList<>();
        int i = 0, was = -1, last = -1000000000;
        for (int b = 0; b < beats.length && all.length > 0; b++) {
            int ms = beats[b];
            if (!bar[b] || ms < all[0].ms || ms > all[all.length - 1].ms || ms - last < REST[diff]) continue;
            while (i + 1 < all.length && Math.abs(all[i + 1].ms - ms) <= Math.abs(all[i].ms - ms)) i++;
            int k = Integer.numberOfTrailingZeros(all[i].mask) % known.length;
            if (k == was) k = (k + 1) % known.length;
            int mask = 1 << known[k];
            if (diff > 1 && known.length > 2 && out.size() % 4 == 3) mask |= 1 << known[(k + 1) % known.length];
            out.add(new Rules.Note(ms, 0, 0, mask));
            was = k; last = ms;
        }
        return out.toArray(new Rules.Note[0]);
    }
    /** O sinal da vez, se as mãos o mostram inteiro; senão, 0. */
    static int due(Rules p, double now, int held) {
        for (int i = p.first; i < Math.min(p.notes.length, p.first + 2); i++) {
            Rules.Note n = p.notes[i];
            if (n.st == 0 && n.ms <= now && n.ms >= now - LATE) return (held & n.mask) == n.mask ? n.mask : 0;
        }
        return 0;
    }
    /** O próximo sinal, para o quadrinho mostrar. */
    static int next(Rules p) {
        for (int i = p.first; i < Math.min(p.notes.length, p.first + 3); i++) if (p.notes[i].st == 0) return p.notes[i].mask;
        return 0;
    }
}
