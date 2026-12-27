package br.guitarrero;

/** Os dois botões de volume juntos quebram a garrafa; um sozinho continua mudando o volume. O site não recebe esses botões. */
final class Volume {
    static final int PASS = 0, EAT = 1, BOTH = 2;           // segue para o Android; fica aqui; fica aqui, e os dois acabaram de se juntar
    private int held, passed;                               // apertados agora; dos apertados, os que o Android viu
    private boolean both;

    /** bit: 1 aumentar, 2 diminuir. Segurar repete o aperto. */
    int key(int bit, boolean down) {
        if (!down) {
            held &= ~bit;
            if (held == 0) both = false;
            boolean seen = (passed & bit) != 0;
            passed &= ~bit;
            return seen ? PASS : EAT;                       // quem viu apertar vê soltar
        }
        boolean again = (held & bit) != 0;
        held |= bit;
        if (!again && held == 3) { both = true; return BOTH; }
        if (both) return EAT;
        passed |= bit;
        return PASS;
    }
    /** Nenhum apertado ainda? É a hora de guardar o volume, para devolver se o segundo vier. */
    boolean idle() { return held == 0; }
    void clear() { held = passed = 0; both = false; }
}
