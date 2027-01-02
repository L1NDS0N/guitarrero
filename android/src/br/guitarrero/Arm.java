package br.guitarrero;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Guitarra no braço (#169): o antebraço é o braço da guitarra, e os quatro dedos da outra mão tocam nele. Igual a Arm, em web/js/arm.js, conferido por roteiro (ArmCheck). A aula está em Lesson. */
final class Arm {
    static final int MOST = 4;
    static final int[] TIP = {8, 12, 16, 20};
    private static final int[] KNUCKLE = {5, 9, 13, 17}, HOLD = {0, 5, 9, 13, 17};      // HOLD: a palma, que não se mexe quando um dedo levanta
    private static final double[] TAUGHT = {0.55, 0.3, 0.8}, RESTED = {0.35, 0.15, 0.55}, SPAN = {0.13, 0.18};
    private static final double LOST = 130, REACH = 1.6, CALM = 900, STILL = 0.05, MISS = 0.3, AGAIN = 1500, SMALL = 0.45, GLIDE = 120;
    static final double MOVE = 0.045;
    private static final int VAIN = 14, READS = 4, STRAY = 3;

    /** O jeito pousado, os 21 pontos da mão que toca; com a aula, também o lugar de cada ponta no ar, como em reach. */
    static final class Known {
        double[][] pose, off;
        /** O que se guardou; null se não serve, como o de antes do encaixe (#293). */
        static Known of(JSONObject o) {
            if (o == null || o.isNull("pose")) return null;
            try {
                Known k = new Known();
                k.pose = list(o.getJSONArray("pose"), 21); k.off = o.isNull("off") ? null : list(o.getJSONArray("off"), 4);
                return sizeOf(k.pose, 1) > 0.01 ? k : null;
            } catch (JSONException e) { return null; }
        }
        /** O que se guarda, no formato da web. */
        JSONObject json() {
            JSONObject o = new JSONObject();
            try { o.put("pose", new JSONArray(pose)).put("off", off == null ? JSONObject.NULL : new JSONArray(off)); } catch (JSONException e) { throw new IllegalStateException(e); }
            return o;
        }
        private static double[][] list(JSONArray a, int n) throws JSONException {
            if (a.length() != n) throw new JSONException("tamanho");
            double[][] v = new double[n][];
            for (int i = 0; i < n; i++) v[i] = new double[] {a.getJSONArray(i).getDouble(0), a.getJSONArray(i).getDouble(1)};
            return v;
        }
    }
    static final class Side { double[][] points; boolean plays, arm; }      // arm: desde que apareceu, esta mão já foi a do braço
    static final class Read { final double t; final double[][] p; Read(double t, double[][] p) { this.t = t; this.p = p; } }
    /** O encaixe da mão p em cima da mão r: andar, girar e crescer; miss: o que sobrou de diferença, pelo tamanho de r. */
    private static final class Fit {
        final double wide, grow, miss;
        private double ax, ay, bx, by, u, v;
        Fit(double[][] p, double[][] r, double wide) {
            this.wide = wide;
            double n = 0, far = 0;
            for (int i : HOLD) { ax += p[i][0] * wide / 5; ay += p[i][1] / 5; bx += r[i][0] * wide / 5; by += r[i][1] / 5; }
            for (int i : HOLD) { double x = p[i][0] * wide - ax, y = p[i][1] - ay, X = r[i][0] * wide - bx, Y = r[i][1] - by; u += x * X + y * Y; v += x * Y - y * X; n += x * x + y * y; }
            if (n == 0) n = 1;
            u /= n; v /= n;
            for (int i : HOLD) { double[] q = put(p[i]); far += Math.hypot(q[0] - r[i][0] * wide, q[1] - r[i][1]) / 5; }
            grow = Math.hypot(u, v); miss = far / sizeOf(r, wide);
        }
        double[] put(double[] q) { double x = q[0] * wide - ax, y = q[1] - ay; return new double[] {x * u - y * v + bx, x * v + y * u + by}; }
    }
    /** O que calm resume: os 21 pontos e o tremor. */
    static final class Calm { double[][] pose; double shake; }

    final int lanes;
    final Side[] side = {new Side(), new Side()};
    Known known;
    int held;
    private final boolean[] down = new boolean[4], free = new boolean[4];
    private final double[] maybe = new double[4], span = new double[4];
    private final List<List<Read>> runs = Arrays.asList(new ArrayList<Read>(), new ArrayList<Read>());
    private double[][] wasV, spots;                         // spots: onde estão as cores
    private double[] wasZ, at;                              // at: onde a mão que toca estava
    private double wasT, drawn, seen = -1e9;
    private int vain, stray;
    private boolean used, sure;                             // já valeu um toque desde que se começou; já se viu, com as duas mãos, que o jeito é o da que toca
    /** Só para os registros, como told em arm.js: leituras com nenhuma, uma e duas mãos, vezes que aprendeu e toques. */
    final int[] told = new int[5];
    double near = 99, still = 9;
    Arm(int lanes, Known known) { this.lanes = lanes; this.known = known; Arrays.fill(maybe, Double.NaN); Arrays.fill(span, SPAN[0]); }

    private static double med(double[] a) { double[] s = a.clone(); Arrays.sort(s); return s[s.length >> 1]; }
    static double[] mid(double[][] p) { return new double[] {(p[0][0] + p[5][0] + p[17][0]) / 3, (p[0][1] + p[5][1] + p[17][1]) / 3}; }
    static double away(double[] a, double[] b, double wide) { return Math.hypot((a[0] - b[0]) * wide, a[1] - b[1]); }
    private static double[] knuckles(double[][] p) { double[] m = new double[2]; for (int i : KNUCKLE) for (int k = 0; k < 2; k++) m[k] += p[i][k] / 4; return m; }
    /** O tamanho da mão. Com ela de lado para a câmera, a altura da palma ou a largura encurta; as duas juntas, menos. */
    static double sizeOf(double[][] p, double wide) { double n = Math.hypot(away(p[9], p[0], wide), away(p[17], p[5], wide)); return n == 0 ? 1e-6 : n; }
    /** Onde está cada ponta, contada da base do dedo dela, com a mão p encaixada na mão pose e pelo tamanho dela. */
    static double[][] reach(double[][] p, double[][] pose, double wide) {
        Fit fit = new Fit(p, pose, wide);
        double n = sizeOf(pose, wide) * (fit.grow == 0 ? 1 : fit.grow);
        double[][] v = new double[4][];
        for (int f = 0; f < 4; f++) { double[] a = fit.put(p[TIP[f]]), b = fit.put(p[TIP[f] - 3]); v[f] = new double[] {(a[0] - b[0]) / n, (a[1] - b[1]) / n}; }
        return v;
    }
    /** Os dedos estão esticados: mão que pode tocar, e não o punho fechado do braço. */
    static boolean open(double[][] p, double wide) {
        double n = sizeOf(p, wide);
        int up = 0;
        for (int t : TIP) if (away(p[t], p[0], wide) > away(p[t - 2], p[0], wide) && away(p[t], p[t - 3], wide) > n * 0.4) up++;
        return up > 2;
    }
    /** O quanto a mão a toca o antebraço da mão b: 0 com as pontas em cima dele, e mais quanto mais longe. */
    static double over(double[][] a, double[][] b, double wide) {
        double[] k = knuckles(b);
        double wx = b[0][0] * wide, wy = b[0][1], dx = wx - k[0] * wide, dy = wy - k[1], size = Math.hypot(dx, dy), s = 0;
        if (size == 0) size = 1;
        double x = dx / size, y = dy / size;
        for (int i : TIP) { double px = a[i][0] * wide - wx, py = a[i][1] - wy, u = px * x + py * y, v = py * x - px * y; s += (Math.abs(v) + 2 * Math.max(0, -u)) / size / 4; }
        return s;
    }

    private int most() { return Math.min(MOST, lanes); }
    /** Os dedos que tocam, da esquerda para a direita da tela, como as pistas. */
    int[] order() {
        int[] f = new int[most()];
        for (int i = 0; i < f.length; i++) f[i] = i;
        if (known != null) for (int i = 1; i < f.length; i++) for (int j = i; j > 0 && known.pose[TIP[f[j]]][0] < known.pose[TIP[f[j - 1]]][0]; j--) { int x = f[j]; f[j] = f[j - 1]; f[j - 1] = x; }
        return f;
    }

    /** As mãos que contam: a outra, muito menor, é engano do leitor. */
    private double[][][] hands(double wide) {
        double[][] a = side[0].points, b = side[1].points;
        double x = a == null ? 0 : sizeOf(a, wide), y = b == null ? 0 : sizeOf(b, wide);
        return new double[][][] {a != null && x >= y * SMALL ? a : null, b != null && y >= x * SMALL ? b : null};
    }
    /** Qual mão toca: com as duas à vista, a que tem as pontas no braço da outra; senão, a que se parece com a que pousou e está perto de onde ela estava. */
    private int who(double t, double[][][] two, double wide) {
        double[][] a = two[0], b = two[1];
        Known k = known;
        if (a != null && b != null) {
            double x = over(a, b, wide), y = over(b, a, wide);
            near = Math.min(near, Math.min(x, y));
            if (Math.min(x, y) <= REACH) return x <= y ? 0 : 1;
            return k == null || at == null ? -1 : away(mid(a), at, wide) <= away(mid(b), at, wide) ? 0 : 1;
        }
        double[][] p = a != null ? a : b;
        int i = a != null ? 0 : 1;
        if (p == null || side[i].arm) return -1;
        if (k == null) return open(p, wide) ? i : -1;
        return new Fit(p, k.pose, wide).miss < MISS && (at == null || t - seen > AGAIN || away(mid(p), at, wide) < sizeOf(p, wide) * 2) ? i : -1;
    }
    private static void trim(List<Read> run, double t) { while (run.size() > READS && run.get(0).t < t - CALM) run.remove(0); }
    /** Leituras paradas dos últimos CALM ms de uma mão, resumidas; ou null. still[0]: o menor tremor já visto. */
    static Calm calm(List<Read> run, double t, double wide, double[] still) {
        trim(run, t);
        int n = run.size();
        if (n < READS || t - run.get(0).t < CALM * 0.8) return null;
        Calm c = new Calm();
        c.pose = new double[21][2];
        double[] of = new double[n], far = new double[n * 4];
        for (int j = 0; j < 21; j++) for (int k = 0; k < 2; k++) { for (int i = 0; i < n; i++) of[i] = run.get(i).p[j][k]; c.pose[j][k] = med(of); }
        double[][][] v = new double[n][][];
        for (int i = 0; i < n; i++) v[i] = reach(run.get(i).p, c.pose, wide);
        double[][] m = new double[4][2];
        for (int f = 0; f < 4; f++) for (int k = 0; k < 2; k++) { for (int i = 0; i < n; i++) of[i] = v[i][f][k]; m[f][k] = med(of); }
        boolean wild = false;
        for (int i = 0; i < n; i++) for (int f = 0; f < 4; f++) { far[i * 4 + f] = Math.hypot(v[i][f][0] - m[f][0], v[i][f][1] - m[f][1]); wild |= far[i * 4 + f] > STILL * 2.5; }
        c.shake = med(far);
        if (still != null) still[0] = Math.min(still[0], c.shake);
        return c.shake > STILL && wild ? null : c;
    }
    /** Quatro dedos parados: daqui em diante é esse o jeito pousado. */
    private boolean rest(double t, int who, double wide, List<double[]> got) {
        if (who < 0) return false;
        double[] shake = {still};
        Calm c = calm(runs.get(who), t, wide, shake);
        still = shake[0];
        if (c == null || !open(c.pose, wide)) return false;
        if (known != null) drop(t, got);
        Known w = new Known();
        w.pose = c.pose;
        known = w; told[3]++;
        Arrays.fill(free, false); Arrays.fill(span, Math.min(SPAN[1], Math.max(SPAN[0], c.shake * 3.5))); vain = stray = 0; runs.get(0).clear(); runs.get(1).clear(); wasV = null; used = sure = false;
        at = mid(c.pose); seen = t; spots = null;
        return true;
    }
    /** De 0, no ar, a 1, encostado. */
    private double near(int f, double[] v, double[] on) {
        Known k = known;
        if (k.off != null) { double x = on[0] - k.off[f][0], y = on[1] - k.off[f][1]; return ((v[0] - k.off[f][0]) * x + (v[1] - k.off[f][1]) * y) / (x * x + y * y); }
        double d = Math.hypot(v[0] - on[0], v[1] - on[1]);
        if (d > MOVE * 1.25) span[f] += (Math.min(d, 0.3) - span[f]) * 0.2;
        return 1 - d / span[f];
    }
    /** Solta tudo o que estava tocado. */
    private void drop(double t, List<double[]> got) {
        int[] order = order();
        for (int lane = 0; lane < order.length; lane++) if (down[order[lane]]) got.add(new double[] {t, lane, 0});
        Arrays.fill(down, false); Arrays.fill(maybe, Double.NaN); wasV = null;
    }

    /** Notícia da mão k, como em Hands.see. */
    void see(double t, int k, double[][] p, double wide, Hands.Out out) {
        side[k].points = p;
        if (p != null) { runs.get(k).add(new Read(t, p)); trim(runs.get(k), t); } else { runs.get(k).clear(); side[k].arm = false; }
        told[(side[0].points != null ? 1 : 0) + (side[1].points != null ? 1 : 0)]++;
        List<double[]> got = new ArrayList<>();              // hora, pista, encostou
        double[][][] two = hands(wide);
        boolean both = two[0] != null && two[1] != null;
        int lone = both ? -1 : two[0] != null && !side[0].arm ? 0 : two[1] != null && !side[1].arm ? 1 : -1, who = who(t, two, wide);
        if (who >= 0 && both) { side[who].arm = false; side[1 - who].arm = true; }
        if (known != null && who >= 0 && both && at != null) stray = away(mid(two[who]), at, wide) > away(mid(two[1 - who]), at, wide) ? stray + 1 : 0;      // aprendeu a mão do braço, e a que toca chegou depois
        if (stray >= STRAY) { drop(t, got); stray = 0; if (known.off != null || sure) at = null; else known = null; }      // se o jeito já era dela, só muda a mão
        if (known != null && who >= 0 && both && stray == 0) sure = true;
        if ((known == null || who < 0 && lone >= 0) && rest(t, known != null ? lone : who, wide, got)) who = -1;
        for (int i = 0; i < 2; i++) side[i].plays = i == who && side[i].points != null;
        Known w = known;
        if (w != null && who == k && stray == 0 && p != null) {
            double[] line = w.off != null ? TAUGHT : RESTED, now = new double[4];
            double[][] on = reach(w.pose, w.pose, wide), v = reach(p, w.pose, wide);
            boolean moved = false;
            for (int f = 0; f < 4; f++) { now[f] = near(f, v[f], on[f]); moved |= wasV != null && Math.hypot(v[f][0] - wasV[f][0], v[f][1] - wasV[f][1]) > MOVE * 1.5; }
            if (w.off == null && !used && moved) vain++;
            int[] order = order();
            for (int lane = 0; lane < order.length; lane++) {
                int f = order[lane];
                double b = now[f];
                boolean hit = down[f] ? b > line[1] : b > line[0];
                if (b < line[0]) free[f] = true;
                if (hit == down[f] || !free[f]) { maybe[f] = Double.NaN; continue; }
                double cut = hit ? line[0] : line[1], a = wasV != null ? wasZ[f] : b, from = wasV != null ? wasT : t;
                boolean first = Double.isNaN(maybe[f]);
                double when = !first ? maybe[f] : a == b ? t : from + (t - from) * Math.min(1, Math.max(0, (cut - a) / (b - a)));
                if (first && !(hit ? b > line[2] : b < 1 - line[2])) { maybe[f] = when; continue; }
                got.add(new double[] {when, lane, hit ? 1 : 0});
                if (hit) told[4]++;
                down[f] = hit; maybe[f] = Double.NaN; used = true;
            }
            Fit back = new Fit(w.pose, p, wide);             // as cores vão com a mão, presas onde cada dedo pousa
            double g = spots != null ? 1 - Math.exp((drawn - t) / GLIDE) : 1;
            double[][] to = new double[order.length][];
            for (int i = 0; i < to.length; i++) {
                to[i] = back.put(w.pose[TIP[order[i]]]); to[i][0] /= wide;
                if (spots != null) for (int c = 0; c < 2; c++) to[i][c] = spots[i][c] + (to[i][c] - spots[i][c]) * g;
            }
            spots = to; drawn = t;
            wasT = t; wasZ = now; wasV = v; seen = t; at = mid(p);
            if (w.off == null && !used && vain >= VAIN) { known = null; vain = 0; }
        } else if (held != 0 && t - seen > LOST) drop(t, got);
        java.util.Collections.sort(got, (x, y) -> Double.compare(x[0], y[0]));
        for (double[] e : got) { int bit = 1 << (int) e[1]; held = e[2] != 0 ? held | bit : held & ~bit; out.event(e[0], held); }
    }

    private static String two(double v) { return String.valueOf(Math.round(v * 100) / 100.0); }
    private static String part(int n, int all) { return (all == 0 ? 0 : Math.round(n * 100f / all)) + "%"; }
    /** Até onde o reconhecimento chegou, como armLine em laudo.js. */
    String line() {
        int all = told[0] + told[1] + told[2];
        return " braço: nenhuma mão " + part(told[0], all) + ", uma " + part(told[1], all) + ", duas " + part(told[2], all) + "; ponta mais perto " + (near < 99 ? two(near) : "não medida") + "; tremor " + (still < 9 ? two(still) : "não medido")
            + "; aprendeu " + told[3] + "x; toques " + told[4] + "; agora " + (known == null ? "sem jeito aprendido" : known.off == null ? "pousado" : "com a aula");
    }
    /** Onde ficam as cores agora, da esquerda para a direita, e a grossura do braço em wid[0]: onde os dedos pousaram; antes disso, embaixo dos dedos da mão aberta ou, com as duas à vista, ao longo do antebraço. null: nenhuma mão à vista. */
    double[][] bands(double wide, double[] wid) {
        int n = most();
        double[][] to = new double[n][];
        if (known != null) {
            int[] order = order();
            for (int i = 0; i < n; i++) to[i] = (spots != null ? spots[i] : known.pose[TIP[order[i]]]).clone();
            wid[0] = sizeOf(known.pose, wide);
            return to;
        }
        double[][][] two = hands(wide);
        boolean both = two[0] != null && two[1] != null;
        double[][] lone = both ? null : two[0] != null ? two[0] : two[1], b = lone != null ? lone : side[0].plays ? two[1] : side[1].plays ? two[0] : two[0];
        if (b == null) return null;
        wid[0] = sizeOf(b, wide);
        if (lone != null && open(lone, wide)) {
            for (int i = 0; i < n; i++) to[i] = lone[TIP[i]].clone();
            Arrays.sort(to, (p, q) -> Double.compare(p[0], q[0]));
            return to;
        }
        double[] m = knuckles(b);
        double x = b[0][0] - m[0], y = b[0][1] - m[1];
        for (int i = 0; i < n; i++) to[x < 0 ? n - 1 - i : i] = new double[] {b[0][0] + x * (0.75 + i * 0.5), b[0][1] + y * (0.75 + i * 0.5)};
        return to;
    }
}
