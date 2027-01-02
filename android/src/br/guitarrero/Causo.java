package br.guitarrero;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** A história da carreira (#168), só as contas: em que fala a cena está, quanto do texto já apareceu, a boca, o balanço dos bonecos e o que já foi aberto.
 *  Igual a web/js/causo.js, conferido por tests/causo_test.mjs. Textos e marcação em shared/causo.json; a tela é CausoScreen. */
final class Causo {
    private static final int TYPE = 34, STOP = 260, BREATH = 120, FLAP = 105, READ = 26, REST = 700;
    static final int PART = 5;                              // cenas por capítulo (#33)
    static final int DROP = 420;                            // o boneco desce pelas cordas ao entrar

    /* O que já foi aberto: um número só, que só cresce. Cena k abre no passo 2k e está vista no 2k + 1. */
    static int tidy(int step, int scenes) { return Math.min(2 * scenes - 1, Math.max(0, step)); }
    static boolean open(int step, int k) { return step >= 2 * k; }
    static boolean seen(int step, int k) { return step > 2 * k; }
    static int watched(int step, int k) { return step == 2 * k ? step + 1 : step; }
    /** Na campanha (#167) as cenas de cada capítulo se espalham pela lista: antes de qual das n músicas vem a cena k; n: depois da última. */
    static int place(int k, int n) { return (k % PART * n + (PART - 1 >> 1)) / (PART - 1); }
    /** Venceu uma música: abre a cena seguinte, se a pessoa já viu todas as abertas. Na campanha de n músicas (0: fora dela), parada na de número at, só se já é o lugar dela. */
    static int won(int step, int scenes, int n, int at) { return step % 2 == 1 && step < 2 * scenes - 1 && (n == 0 || place(step + 1 >> 1, n) <= at) ? step + 1 : step; }
    /** A cena aberta e ainda não vista que passa antes da música i de n da campanha, ou -1. */
    static int before(int step, int n, int i) { return step % 2 == 1 || place(step >> 1, n) > i ? -1 : step >> 1; }

    static final class Doll { String who, pose; double x, age; }

    final JSONObject scene;
    private final JSONArray steps;
    int at;
    double t;
    boolean over;
    private Map<String, Doll> cast = new LinkedHashMap<>();
    private String text;                                    // o da fala de agora, para não o montar a cada quadro
    private int length;

    Causo(JSONObject scene) { this.scene = scene; steps = scene.optJSONArray("steps"); enter(); }
    JSONObject step() { return steps.optJSONObject(at); }
    int steps() { return steps.length(); }
    String text() { return text; }
    List<Doll> cast() { return new ArrayList<>(cast.values()); }
    /** A pose de agora: quem fala tem a dele, a menos que o palco mande outra. */
    String pose(Doll d) { return d.pose.isEmpty() && d.who.equals(step().optString("who")) ? "fala" : d.pose; }
    double age(Doll d) { return t + d.age; }

    private static int pause(char ch) { return ".!?:".indexOf(ch) >= 0 ? STOP : ",;\n".indexOf(ch) >= 0 ? BREATH : 0; }
    private void enter() {
        t = 0;
        JSONObject s = step();
        JSONArray v = s.optJSONArray("verse");
        StringBuilder b = new StringBuilder(s.optString("say", s.optString("note")));
        if (v != null) for (int i = 0; i < v.length(); i++) b.append(i > 0 ? "\n" : "").append(v.optString(i));
        text = b.toString();
        length = 0;
        for (int i = 0; i < text.length(); i++) length += TYPE + pause(text.charAt(i));
        Map<String, Doll> old = cast, now = new LinkedHashMap<>();
        final JSONObject on = s.optJSONObject("on");
        if (v != null) { cast = now; return; }              // no cordel, só o narrador
        if (on == null) { for (Doll d : old.values()) d.age = DROP; return; }
        List<String> names = new ArrayList<>();
        for (Iterator<String> k = on.keys(); k.hasNext(); ) names.add(k.next());
        java.util.Collections.sort(names, (p, q) -> Double.compare(on.optJSONArray(p).optDouble(0), on.optJSONArray(q).optDouble(0)));      // da esquerda para a direita
        for (String k : names) {
            Doll d = new Doll();
            d.who = k;
            JSONArray a = on.optJSONArray(d.who);
            d.x = a.optDouble(0); d.pose = a.optString(1); d.age = old.containsKey(d.who) ? DROP : 0;
            now.put(d.who, d);
        }
        cast = now;
    }
    void tick(double ms) { t += Math.max(0, ms); }
    int length() { return length; }
    int shown() {
        int n = 0, i = 0;
        for (; i < text.length() && n < t; i++) n += TYPE + pause(text.charAt(i));
        return i;
    }
    boolean typing() { return t < length; }
    boolean mouth() {
        if (!step().has("say") || !typing()) return false;
        int n = shown();
        char ch = n > 0 ? text.charAt(n - 1) : ' ';
        return pause(ch) == 0 && ch != ' ' && (long) (t / FLAP) % 2 == 0;
    }
    /** Avançar: primeiro completa a fala; depois passa para a outra. Verdadeiro: a cena acabou. */
    boolean next() {
        if (typing()) { t = length; return false; }
        if (at == steps.length() - 1) return over = true;
        at++; enter();
        return false;
    }
    /** A fala anterior, já inteira. */
    void before() {
        if (at == 0) return;
        int to = at - 1;
        at = 0; cast = new LinkedHashMap<>(); enter();
        while (at < to) { at++; enter(); }
        for (Doll d : cast.values()) d.age = DROP;
        t = length;
    }

    /** Quanto a cena leva, lida com calma. */
    static double lasts(JSONObject scene) {
        Causo c = new Causo(scene);
        double ms = 0;
        do { ms += c.length + REST + c.text.length() * READ; c.t = c.length; } while (!c.next());
        return ms;
    }
    /** O balanço de mamulengo: {dx, dy, giro}. */
    static double[] sway(double t, int seed, boolean talk, double age) {
        double a = t / 1000 + seed * 1.7, k = Math.min(1, age / DROP), fall = Math.pow(1 - k, 3);
        double hop = talk ? Math.max(0, Math.sin(t / 95)) * Math.max(0, Math.sin(t / 410)) * 5 : 0;
        return new double[] {Math.sin(a * 0.9) * 1.6, -330 * fall - hop, Math.sin(a * 1.3) * 0.012 + (talk ? Math.sin(t / 170) * 0.018 : 0) + (1 - k) * 0.12 * (seed % 2 == 1 ? 1 : -1)};
    }
}
