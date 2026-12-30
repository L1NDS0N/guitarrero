package br.guitarrero;

import java.util.ArrayList;
import java.util.List;

/** Sons do erro: os gritos soam até o fim, um por cima do outro, no máximo três; embaixo de cada um, a nota errada. Igual a miss, snap e howl em web/js/sound.js. */
final class Cries {
    interface Out { int play(String name, float rate, float vol); void stop(int id); }
    static final float[] CRIES = {0.36f, 0.24f, 0.2f};     // os volumes somados não passam de 1
    static final int GAP = 450;
    static final String[] SCREAMS = {"miss", "miss2", "miss3"}, VOICES = {"lobisomem", "saci", "papagaio", "alma", "et", "boitata", "radio"};      // os gritos e os filtros de voz por que eles também passam: tools/gritos.py
    private static final int[] LONG = {1060, 1400, 1110};   // quanto dura cada grito, em ms: o SoundPool não avisa quando acaba
    private static final int TAIL = 450;                    // e o tanto que o filtro mais comprido deixa soar depois
    private static final int HOWL = 5300;
    private final Out out;
    private final List<long[]> on = new ArrayList<>();      // número do som, hora em que acaba, 1 se é grito
    private long last = -GAP;
    private int who = -1;                                   // o último grito
    Cries(Out out) { this.out = out; }

    private void add(String name, float rate, float vol, long end, int cry) { int id = out.play(name, rate, vol); if (id != 0) on.add(new long[] {id, end, cry}); }
    /** Gritos soando agora. */
    int cries(long t) {
        int n = 0;
        for (int i = on.size(); i-- > 0;) if (on.get(i)[1] <= t) on.remove(i); else n += on.get(i)[2];
        return n;
    }
    /** O grito desta vez: um dos três, nunca o de antes, e metade das vezes num filtro de voz. Os três sorteios vão de 0 a 1. Igual a scream em web/js/sound.js. */
    String scream(double a, double b, double c) {
        who = who < 0 ? (int) (a * 3) : (who + 1 + (int) (a * 2)) % 3;
        return SCREAMS[who] + (b < 0.5 ? "" : "-" + VOICES[(int) (c * VOICES.length)]);
    }
    void miss(long t, float rate, boolean cry) {
        if (t - last < GAP) return;
        last = t;
        int n = cries(t);
        add("wrong", 0.94f + (float) Math.random() * 0.12f, 0.3f, t + 800, 0);
        if (!cry || n >= CRIES.length) return;
        String name = scream(Math.random(), Math.random(), Math.random());
        add(name, rate, CRIES[n], t + (long) ((LONG[who] + (name.endsWith("alma") ? TAIL : 0)) / rate), 1);
    }
    /** Corda arrebentando, junto do desenho (Cords). */
    void snap(long t) { add("snap", 1, 0.7f, t + 1000, 0); }
    /** O lobo, quando um fogo pega (Moons). */
    void howl(long t, float rate, float vol) { add("uivo", rate, vol, t + (long) (HOWL / rate), 0); }
    /** Música do fim da partida (tools/end_sfx.py) e a fala com o uivo do fogo azul: sair do resultado, pausar ou tocar de novo as cala, como na web. */
    void end(long t, String name, float vol) { add(name, 1, vol, t + 6000, 0); }
    /** Sair, pausar ou recomeçar cala tudo. */
    void hush() { for (long[] s : on) out.stop((int) s[0]); on.clear(); last = -GAP; }
}
