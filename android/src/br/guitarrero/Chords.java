package br.guitarrero;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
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
    private static final String[] NOTE = {"C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"};
    static boolean valid(String n) { return n.matches("[A-G][#b]?(m7|m|7M|7|5|dim)?"); }

    /** Vizinhos iguais viram um só: é o que a tela mostra depois de uma correção. */
    Chords merged() {
        int[] t = new int[ms.length]; String[] n = new String[ms.length]; int k = 0;
        for (int i = 0; i < ms.length; i++) if (i == 0 || !name[i].equals(name[i - 1])) { t[k] = ms[i]; n[k++] = name[i]; }
        return new Chords(java.util.Arrays.copyOf(t, k), java.util.Arrays.copyOf(n, k));
    }

    boolean same(Chords o) { return java.util.Arrays.equals(ms, o.ms) && java.util.Arrays.equals(name, o.name); }
    org.json.JSONArray json() { org.json.JSONArray l = new org.json.JSONArray(); for (int i = 0; i < ms.length; i++) l.put(new org.json.JSONArray().put(ms[i]).put(name[i])); return l; }

    /** Da corda de mi até a tônica do acorde de agora, pelo caminho mais curto: de -6 a 5 semitons. Sem acorde, 0. */
    int fromE(double now) { int i = at(now); return i < 0 ? 0 : fromE(name[i]); }
    static int fromE(String n) {
        if (n.isEmpty() || n.charAt(0) < 'A' || n.charAt(0) > 'G') return 0;
        char k = n.length() > 1 ? n.charAt(1) : ' ';
        return (PC[n.charAt(0) - 'A'] + (k == '#' ? 1 : k == 'b' ? 11 : 0) + 14) % 12 - 6;
    }

    /** Os seis palpites para corrigir o acorde i, iguais aos da web. */
    List<String> guesses(int i) {
        List<String> out = new ArrayList<>();
        String now = name[i];
        if (now.isEmpty() || now.charAt(0) < 'A' || now.charAt(0) > 'G') return out;
        char k = now.length() > 1 ? now.charAt(1) : ' ';
        int root = (PC[now.charAt(0) - 'A'] + (k == '#' ? 1 : k == 'b' ? 11 : 0)) % 12;
        boolean minor = now.substring(k == '#' || k == 'b' ? 2 : 1).startsWith("m");
        final Map<String, Integer> count = new java.util.LinkedHashMap<>();
        for (String n : name) count.put(n, count.containsKey(n) ? count.get(n) + 1 : 1);
        List<String> used = new ArrayList<>(count.keySet());
        java.util.Collections.sort(used, (a, b) -> count.get(b) - count.get(a));
        java.util.Set<String> all = new java.util.LinkedHashSet<>();
        String tail = minor ? "m" : "";
        if (now.endsWith("5")) all.add(NOTE[root]);
        all.add(NOTE[root] + (minor ? "" : "m")); all.add(minor ? NOTE[(root + 3) % 12] : NOTE[(root + 9) % 12] + "m"); all.addAll(used);
        all.add(NOTE[(root + 7) % 12] + tail); all.add(NOTE[(root + 5) % 12] + tail); all.add(NOTE[(root + 2) % 12] + "m"); all.add(NOTE[(root + 10) % 12]); all.add(NOTE[root] + "7");
        all.remove(now);
        for (String n : all) if (out.size() < 6) out.add(n);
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
