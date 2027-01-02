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
    static final int[] TIP = {8, 12, 16, 20}, KNUCKLE = {5, 9, 13, 17};
    private static final double[] TAUGHT = {0.55, 0.3, 0.8}, RESTED = {0.42, 0.24, 0.6};
    private static final double LOST = 130, SPAN = 0.13, REACH = 1.6, CALM = 700, STILL = 0.035;
    static final double MOVE = 0.06;
    private static final int VAIN = 14, READS = 4;

    /** O jeito pousado de cada dedo e, com a aula, o do ar; onde estavam as pontas, a mão e o braço. */
    static final class Known {
        double[][] on, off, tips;
        double[] hand, arm, wrist;
        double size;
        volatile boolean used;                              // já valeu um toque
        /** O que a página guardou; null se não serve. */
        static Known of(JSONObject o) {
            if (o == null) return null;
            try {
                Known k = new Known();
                k.on = four(o.getJSONArray("on")); k.off = o.isNull("off") ? null : four(o.getJSONArray("off")); k.tips = four(o.getJSONArray("tips"));
                k.hand = pair(o.getJSONArray("hand")); k.size = o.getDouble("size"); k.used = o.optBoolean("used");
                if (!o.isNull("arm") && !o.isNull("wrist")) { k.arm = pair(o.getJSONArray("arm")); k.wrist = pair(o.getJSONArray("wrist")); }
                return k.size > 0.01 && k.size < 3 ? k : null;
            } catch (JSONException e) { return null; }
        }
        /** O que se guarda, no formato da web. */
        JSONObject json() {
            JSONObject o = new JSONObject();
            try { o.put("on", new JSONArray(on)).put("off", off == null ? JSONObject.NULL : new JSONArray(off)).put("tips", new JSONArray(tips)).put("size", size).put("hand", new JSONArray(hand)).put("arm", arm == null ? JSONObject.NULL : new JSONArray(arm)).put("wrist", wrist == null ? JSONObject.NULL : new JSONArray(wrist)); }
            catch (JSONException e) { throw new IllegalStateException(e); }
            return o;
        }
        private static double[] pair(JSONArray a) throws JSONException { return new double[] {a.getDouble(0), a.getDouble(1)}; }
        private static double[][] four(JSONArray a) throws JSONException { double[][] v = new double[4][]; for (int i = 0; i < 4; i++) v[i] = pair(a.getJSONArray(i)); return v; }
    }
    static final class Side { double[][] points; boolean plays; }
    static final class Read { final double t; final double[][] p; Read(double t, double[][] p) { this.t = t; this.p = p; } }

    final int lanes;
    final Side[] side = {new Side(), new Side()};
    Known known;
    int held;
    private final boolean[] down = new boolean[4], free = new boolean[4];
    private final double[] maybe = new double[4], span = new double[4], shift = new double[2];
    private final List<List<Read>> runs = Arrays.asList(new ArrayList<Read>(), new ArrayList<Read>());
    private double[][] wasV;
    private double[] wasZ;
    private double wasT, seen = -1e9;
    private int vain;
    /** Só para os registros, como told em arm.js: leituras com nenhuma, uma e duas mãos, vezes que aprendeu e toques. */
    final int[] told = new int[5];
    double near = 99, still = 9;
    Arm(int lanes, Known known) { this.lanes = lanes; this.known = known; Arrays.fill(maybe, Double.NaN); Arrays.fill(span, SPAN); }

    private static double med(double[] a) { double[] s = a.clone(); Arrays.sort(s); return s[s.length >> 1]; }
    static double[] mid(double[][] p) { return new double[] {(p[0][0] + p[5][0] + p[17][0]) / 3, (p[0][1] + p[5][1] + p[17][1]) / 3}; }
    static double away(double[] a, double[] b, double wide) { return Math.hypot((a[0] - b[0]) * wide, a[1] - b[1]); }
    private static double[] knuckles(double[][] p) { double[] m = new double[2]; for (int i : KNUCKLE) for (int k = 0; k < 2; k++) m[k] += p[i][k] / 4; return m; }
    /** Onde está cada ponta, contada da base do dedo dela, no rumo e no tamanho da mão. */
    static double[][] reach(double[][] p, double wide) {
        double x = (p[9][0] - p[0][0]) * wide, y = p[9][1] - p[0][1], n = x * x + y * y;
        if (n == 0) n = 1;
        double[][] v = new double[4][];
        for (int f = 0; f < 4; f++) { int t = TIP[f]; double a = (p[t][0] - p[t - 3][0]) * wide, b = p[t][1] - p[t - 3][1]; v[f] = new double[] {(a * x + b * y) / n, (b * x - a * y) / n}; }
        return v;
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
        if (known != null) for (int i = 1; i < f.length; i++) for (int j = i; j > 0 && known.tips[f[j]][0] < known.tips[f[j - 1]][0]; j--) { int x = f[j]; f[j] = f[j - 1]; f[j - 1] = x; }
        return f;
    }

    /** Qual mão toca: com as duas à vista, a que tem as pontas no braço da outra; com uma só, a que está mais perto de onde ela pousou. */
    private int who(double wide) {
        double[][] a = side[0].points, b = side[1].points;
        Known k = known;
        if (a != null && b != null) { double x = over(a, b, wide), y = over(b, a, wide); near = Math.min(near, Math.min(x, y)); return Math.min(x, y) > (k != null ? 2 : 1) * REACH ? -1 : x <= y ? 0 : 1; }
        if (k == null || a == null && b == null) return -1;
        double[] m = mid(a != null ? a : b);
        double d = away(m, k.hand, wide);
        return (k.arm != null ? d < away(m, k.arm, wide) : d < k.size * 2.5) ? (a != null ? 0 : 1) : -1;
    }
    /** Leituras paradas dos últimos CALM ms de uma mão, resumidas: o jeito dos dedos (como reach) e os 21 pontos; ou null. still[0]: o menor tremor já visto. */
    static double[][][] calm(List<Read> run, double t, double wide, double[] still) {
        while (run.size() > READS && run.get(0).t < t - CALM) run.remove(0);
        int n = run.size();
        if (n < READS || t - run.get(0).t < CALM * 0.8) return null;
        double[][][] v = new double[n][][];
        for (int i = 0; i < n; i++) v[i] = reach(run.get(i).p, wide);
        double[][] m = new double[4][2];
        double[] of = new double[n], far = new double[n * 4];
        for (int f = 0; f < 4; f++) for (int c = 0; c < 2; c++) { for (int i = 0; i < n; i++) of[i] = v[i][f][c]; m[f][c] = med(of); }
        boolean wild = false;
        for (int i = 0; i < n; i++) for (int f = 0; f < 4; f++) { far[i * 4 + f] = Math.hypot(v[i][f][0] - m[f][0], v[i][f][1] - m[f][1]); wild |= far[i * 4 + f] > STILL * 2.5; }
        if (still != null) still[0] = Math.min(still[0], med(far));
        if (wild && med(far) > STILL) return null;
        double[][] at = new double[21][2];
        for (int j = 0; j < 21; j++) for (int c = 0; c < 2; c++) { for (int i = 0; i < n; i++) of[i] = run.get(i).p[j][c]; at[j][c] = med(of); }
        return new double[][][] {m, at};
    }
    /** Os quatro dedos parados em cima do braço: daqui em diante é esse o jeito pousado. */
    private void rest(double t, int k, double[][] p, double wide, int who) {
        if (p != null) runs.get(k).add(new Read(t, p)); else runs.get(k).clear();
        if (who < 0) return;
        double[] shake = {still};
        double[][][] c = calm(runs.get(who), t, wide, shake);
        still = shake[0];
        if (c == null || side[1 - who].points == null) return;
        double[][] m = c[0], at = c[1];
        Known w = new Known();
        w.on = m; w.tips = new double[4][];
        for (int f = 0; f < 4; f++) w.tips[f] = at[TIP[f]];
        w.size = away(at[0], at[9], wide); w.hand = mid(at); w.arm = mid(side[1 - who].points); w.wrist = side[1 - who].points[0].clone();
        known = w; told[3]++;
        shift[0] = shift[1] = 0; Arrays.fill(free, false); Arrays.fill(span, SPAN); vain = 0; runs.get(0).clear(); runs.get(1).clear(); wasV = null;
    }
    /** De 0, no ar, a 1, encostado. */
    private double near(int f, double[] v) {
        Known k = known;
        if (k.off != null) { double x = k.on[f][0] - k.off[f][0], y = k.on[f][1] - k.off[f][1]; return ((v[0] - k.off[f][0]) * x + (v[1] - k.off[f][1]) * y) / (x * x + y * y); }
        double d = Math.hypot(v[0] - k.on[f][0], v[1] - k.on[f][1]);
        if (d > MOVE * 1.25) span[f] += (Math.min(d, 0.3) - span[f]) * 0.2;
        return 1 - d / span[f];
    }

    /** Notícia da mão k, como em Hands.see. */
    void see(double t, int k, double[][] p, double wide, Hands.Out out) {
        side[k].points = p;
        told[(side[0].points != null ? 1 : 0) + (side[1].points != null ? 1 : 0)]++;
        int who = who(wide);
        for (int i = 0; i < 2; i++) side[i].plays = i == who && side[i].points != null;
        if (known == null) { rest(t, k, p, wide, who); return; }
        Known w = known;
        double[][] other = who < 0 ? null : side[1 - who].points;
        if (other != null && w.wrist != null) for (int c = 0; c < 2; c++) shift[c] = other[0][c] - w.wrist[c];
        List<double[]> got = new ArrayList<>();              // hora, pista, encostou
        if (who == k && p != null) {
            double[] line = w.off != null ? TAUGHT : RESTED, now = new double[4];
            double[][] v = reach(p, wide);
            boolean moved = false;
            for (int f = 0; f < 4; f++) { now[f] = near(f, v[f]); moved |= wasV != null && Math.hypot(v[f][0] - wasV[f][0], v[f][1] - wasV[f][1]) > MOVE; }
            if (w.off == null && !w.used && moved) vain++;
            int[] order = order();
            for (int lane = 0; lane < order.length; lane++) {
                int f = order[lane];
                double b = now[f];
                boolean hit = down[f] ? b > line[1] : b > line[0];
                if (b < line[1]) free[f] = true;
                if (hit == down[f] || !free[f]) { maybe[f] = Double.NaN; continue; }
                double cut = hit ? line[0] : line[1], a = wasV != null ? wasZ[f] : b, from = wasV != null ? wasT : t;
                boolean first = Double.isNaN(maybe[f]);
                double at = !first ? maybe[f] : a == b ? t : from + (t - from) * Math.min(1, Math.max(0, (cut - a) / (b - a)));
                if (first && !(hit ? b > line[2] : b < 1 - line[2])) { maybe[f] = at; continue; }
                got.add(new double[] {at, lane, hit ? 1 : 0});
                if (hit) told[4]++;
                down[f] = hit; maybe[f] = Double.NaN; w.used = true;
            }
            wasT = t; wasZ = now; wasV = v; seen = t;
            if (w.off == null && !w.used && vain >= VAIN) known = null;
        } else if (held != 0 && t - seen > LOST) {
            int[] order = order();
            for (int lane = 0; lane < order.length; lane++) if (down[order[lane]]) got.add(new double[] {t, lane, 0});
            Arrays.fill(down, false); Arrays.fill(maybe, Double.NaN); wasV = null;
        }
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
    /** Onde ficam as cores no braço agora, da esquerda para a direita, e a grossura dele em size[0]; null: não há braço à vista. */
    double[][] bands(double wide, double[] size) {
        int n = most();
        double[][] at = new double[n][];
        if (known != null) {
            int[] order = order();
            for (int i = 0; i < n; i++) at[i] = new double[] {known.tips[order[i]][0] + shift[0], known.tips[order[i]][1] + shift[1]};
            size[0] = known.size;
            return at;
        }
        double[][] b = side[0].plays ? side[1].points : side[1].plays ? side[0].points : side[0].points != null ? side[0].points : side[1].points;
        if (b == null) return null;
        double[] m = knuckles(b);
        double x = b[0][0] - m[0], y = b[0][1] - m[1];
        for (int i = 0; i < n; i++) at[x < 0 ? n - 1 - i : i] = new double[] {b[0][0] + x * (0.75 + i * 0.5), b[0][1] + y * (0.75 + i * 0.5)};
        size[0] = away(b[0], m, wide);
        return at;
    }
}
