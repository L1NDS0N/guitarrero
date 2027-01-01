package br.guitarrero;

/** Escolinha de Libras: a pessoa vê o sinal, imita vendo a própria mão, e três acertos o põem na música. Sem pressa e sem erro que custe. Igual a web/js/escola.js, conferido por roteiro (HandCheck); o desenho é de HandScreen. */
final class Escola {
    static final int TIMES = 3;                             // acertos para aprender
    private static final double HOLD = 450, NEXT = 1500;    // ms parada no sinal para valer; pausa até a próxima letra
    int known, at, good;                                    // as letras aprendidas, em pistas; a de agora e os acertos dela
    boolean learned;                                        // aprendeu uma agora: quem a guarda baixa o aviso
    private double from, next;
    private boolean free;
    Escola(int known) { open(known); }

    void open(int known) { this.known = known; int l = fresh(); pick(Math.max(0, l)); }
    private int fresh() { for (int l = 0; l < Libras.KEYS.length; l++) if ((known >> l & 1) == 0) return l; return -1; }
    void pick(int l) { at = l; good = (known >> l & 1) != 0 ? TIMES : 0; from = next = 0; free = false; }
    /** O que as câmeras veem agora: held, as letras das duas mãos; hands, quantas mãos aparecem. Devolve o recado para a pessoa. */
    String step(double t, int held, int hands) {
        String key = Libras.KEYS[at], how = Libras.HOW[at];
        boolean on = (held >> at & 1) != 0;
        if (next != 0) { if (t < next) return "Aprendeu o " + key + "! Ele já entra na música."; int l = fresh(); if (l >= 0) pick(l); else next = 0; }
        if (!on) { from = 0; free = true; } else if (free) {      // entre um acerto e outro, a mão desfaz o sinal
            if (from == 0) from = t;
            if (t - from >= HOLD) {
                free = false; from = 0;
                if (good < TIMES && ++good == TIMES) { known |= 1 << at; learned = true; next = t + NEXT; }
            }
        }
        if (hands == 0) return "Mostre uma das mãos para a câmera.";
        if (on) return free ? "Isso! Segure um pouco." : good < TIMES ? "Certo! Desfaça a mão e faça de novo." : "Certo!";
        int other = held == 0 ? -1 : Integer.numberOfTrailingZeros(held);
        return other >= 0 ? "Isso parece o " + Libras.KEYS[other] + ". " + how : "Faça como no desenho, que é o seu espelho: a mão direita fica assim.";
    }
}
