package br.guitarrero;

import java.util.Arrays;
import java.util.List;

/** Os sons de navegação (#189): um gesto, um som. Igual a web/js/clicks.js, conferido por roteiro. Quem toca e quem lê a tela é Game (chime). */
final class Clicks {
    /** Do mais leve ao que manda. */
    static final List<String> ORDER = Arrays.asList("passa", "entra", "volta", "muda", "desliga", "liga", "fecha", "abre", "nao", "certo", "erro", "pergunta", "largada");
    static final int[] WAYS = {3, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1};
    static final int GAP = 75;
    static final float[] VOLUMES = {0, 0.28f, 0.7f, 1};
    static final String[] LEVELS = {"Desligado", "Baixo", "Médio", "Alto"};       // a opção Sons do menu
    int level = 2;
    float volume() { return VOLUMES[level]; }
    private int want = -1;
    private double last = -1e9;
    private final int[] way = new int[WAYS.length];

    synchronized void say(String kind) { want = Math.max(want, ORDER.indexOf(kind)); }
    /** O som deste gesto, ou vazio. still: há música tocando ou o microfone medindo, e só a largada passa. */
    synchronized String take(double t, boolean still) {
        int n = want;
        want = -1;
        if (n < 0 || level == 0 || still && n != ORDER.size() - 1 || (n == 0 || n == 3) && t - last < GAP) return "";
        last = t;
        if (WAYS[n] == 1) return ORDER.get(n);
        String s = ORDER.get(n) + (way[n] + 1);
        way[n] = (way[n] + 1) % WAYS[n];
        return s;
    }
}
