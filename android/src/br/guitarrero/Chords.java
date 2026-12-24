package br.guitarrero;

import java.util.HashMap;
import java.util.Map;

/** Acordes da música e a cor de cada um. Igual a web/js/chords.js, conferido nos testes. */
final class Chords {
    private static final int FADE = 180;
    private static final int[] PC = {9, 11, 0, 2, 4, 5, 7};         // de A a G
    static final Chords NONE = new Chords(new int[0], new String[0]);
    private static final Map<String, Integer> known = new HashMap<>();
    final int[] ms;
    final String[] name;
    Chords(int[] ms, String[] name) { this.ms = ms; this.name = name; }

    /** Cada nota tem sempre a mesma cor; maior é claro, menor é escuro. */
    static int color(String n) {
        Integer c = known.get(n);
        if (c == null) known.put(n, c = make(n));
        return c;
    }
    private static int make(String n) {
        if (n.isEmpty() || n.charAt(0) < 'A' || n.charAt(0) > 'G') return 226 << 16 | 140 << 8 | 70;
        char k = n.length() > 1 ? n.charAt(1) : ' ';
        String rest = n.substring(k == '#' || k == 'b' ? 2 : 1);
        double h = (PC[n.charAt(0) - 'A'] + (k == '#' ? 1 : k == 'b' ? 11 : 0)) % 12 / 12.0;
        boolean minor = rest.startsWith("m"), dim = rest.equals("dim");
        double s = dim ? 0.4 : minor ? 0.7 : 0.9, l = dim ? 0.55 : minor ? 0.5 : 0.64, q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
        int out = 0;
        for (int i = 0; i < 3; i++) {
            double t = (h + (1 - i) / 3.0 + 1) % 1;
            out = out << 8 | (int) Math.round(255 * (t < 1 / 6.0 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3.0 ? p + (q - p) * (2 / 3.0 - t) * 6 : p));
        }
        return out;
    }
    /** Posição do acorde de agora na lista, ou -1 antes do primeiro. */
    int at(double now) {
        int a = 0, b = ms.length;
        while (a < b) { int m = (a + b) >> 1; if (ms[m] <= now) a = m + 1; else b = m; }
        return a - 1;
    }
    /** Cor da esteira agora, trocando macio de um acorde para o outro; -1 sem acorde. */
    int board(double now) {
        int i = at(now);
        if (i < 0) return -1;
        double k = Math.min(1, (now - ms[i]) / FADE);
        int to = color(name[i]), from = i > 0 ? color(name[i - 1]) : to, out = 0;
        for (int s = 16; s >= 0; s -= 8) { int f = from >> s & 255; out |= (int) Math.round(f + ((to >> s & 255) - f) * k) << s; }
        return out;
    }
}
