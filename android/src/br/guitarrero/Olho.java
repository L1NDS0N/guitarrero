package br.guitarrero;

import java.nio.ByteBuffer;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Imagem da câmera -> 21 pontos de uma mão, em código nativo (#242): o que olho.js faz, com as contas em shared/mao/nativo.c. Um por mão, cada um na sua thread; as redes são as mesmas para os dois.
 *  Conferido por tests/olho_nativo_test.mjs contra o da web. Onde a biblioteca não abre, here() é falso e vale a página. */
final class Olho {
    private static final double PALM = 0.35, NEW = 0.3, SURE = 0.5, REACH = 2.6, RISE = -0.5, GRIP = 2, LIFT = -0.1;      // os de olho.js
    private static final int[] BASE = {0, 1, 2, 3, 5, 6, 9, 10, 13, 14, 17, 18};
    private static final int STEP = 21;                     // números por passo do programa, como em nativo.c

    private static native int width(int most);
    private static native int room();
    private static native long desk(int n, int width);
    private static native long weights(byte[] file, int from, int width);
    private static native void run(long desk, long[] steps, int width);
    private static native boolean crop(ByteBuffer y, ByteBuffer u, ByteBuffer v, int w, int h, int stride, int us, int gap, float[] turn, int size, boolean round, long out, int width);
    private static native void read(long from, float[] to, int n, int width);
    private static native boolean thumb(ByteBuffer y, ByteBuffer u, ByteBuffer v, int w, int h, int stride, int us, int gap, int turn, int[] to, int W, int H, int dim);
    private static native void free(long p);
    private static final boolean HERE = load();
    private static boolean load() {
        try { System.loadLibrary("mao"); free(0); return true; }
        catch (UnsatisfiedLinkError | SecurityException e) { return false; }
    }
    static boolean here() { return HERE; }

    /** Uma imagem como a câmera a entrega. gap: bytes de uma cor à seguinte; turn: graus, como o relógio, até ficar em pé. close quando ninguém mais a lê. */
    static class Shot {
        ByteBuffer y, u, v;
        int w, h, stride, us, gap, turn;
        double t;                                           // quando foi feita, no relógio de System.nanoTime, em ms
        double came;                                        // e quando chegou ao jogo
        private int left = 1;
        synchronized Shot keep() { left++; return this; }
        final void drop() { synchronized (this) { if (--left != 0) return; } close(); }
        void close() { }
        double wide() { return turn % 180 != 0 ? (double) h / w : (double) w / h; }
        /** A imagem pequena para a tela, no espelho. */
        boolean thumb(int[] to, int W, int H, int dim) { return Olho.thumb(y, u, v, w, h, stride, us, gap, turn, to, W, H, dim); }
    }

    /** As duas redes abertas, uma vez para todos. */
    static final class Nets {
        final int width;                                    // bytes de cada número: 2 onde o processador faz contas de 16 bits
        private final JSONObject all;
        private final long weights;
        Nets(byte[] file, int most) throws JSONException {
            if (file.length < 8 || file[0] != 'M' || file[1] != 'A' || file[2] != 'O' || file[3] != '1') throw new JSONException("rede");
            int n = ByteBuffer.wrap(file).order(java.nio.ByteOrder.LITTLE_ENDIAN).getInt(4);
            all = new JSONObject(new String(file, 8, n, java.nio.charset.StandardCharsets.UTF_8));
            width = width(most);
            weights = weights(file, 8 + n, width);
            if (weights == 0) throw new OutOfMemoryError("mão");
        }
        void free() { Olho.free(weights); }
    }
    private final class Net {
        final int size, width;
        private final long desk, weights;
        private final long input;
        private final long[] steps;
        private final JSONArray out;
        Net(JSONObject net, Nets of, long desk) throws JSONException {
            final long base = desk + (long) room() * of.width;
            this.desk = desk; weights = of.weights; width = of.width;
            size = net.getInt("size"); input = base + net.getLong("x") * width; out = net.getJSONArray("out");
            JSONArray l = net.getJSONArray("steps");
            steps = new long[l.length() * STEP];
            for (int i = 0; i < l.length(); i++) {
                JSONObject s = l.getJSONObject(i);
                String op = s.getString("op");
                int at = i * STEP, k = java.util.Arrays.asList("conv1", "first", "block", "add", "pool", "twice", "mean").indexOf(op);
                if (k < 0) throw new JSONException(op);
                JSONArray x = s.getJSONArray("x"), c = s.optJSONArray("c");
                long[] p = {k, s.optInt("size"), s.optInt("n"), op.equals("add") ? s.getInt("ac") : s.optInt("ic"), s.optInt("mc"), op.equals("add") || k > 3 ? s.getInt("ch") : s.getInt("oc"), s.optInt("k"), s.optInt("s"),
                    op.equals("add") && x.length() < 2 ? 0 : base + x.getLong(0) * width, 0, base + s.getLong("y") * width, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0};
                if (op.equals("block")) { put(p, 11, s.optJSONArray("e")); put(p, 13, s.getJSONArray("d")); put(p, 15, s.optJSONArray("p")); }
                else if (op.equals("add")) p[11] = one(s.optJSONArray("alpha")); else put(p, 11, s.optJSONArray("w"));
                for (int j = 0; c != null && j < c.length() && j < 4; j++) p[17 + j] = Float.floatToRawIntBits((float) c.getDouble(j));
                System.arraycopy(p, 0, steps, at, STEP);
            }
            this.base = base;
        }
        private final long base;
        private long one(JSONArray w) throws JSONException { return w == null ? 0 : weights + w.getLong(0) * width; }
        private void put(long[] p, int at, JSONArray two) throws JSONException { if (two != null) { p[at] = one(two.getJSONArray(0)); p[at + 1] = one(two.getJSONArray(1)); } }
        void run() { Olho.run(desk, steps, width); }
        /** Saída k, parte i, a partir do número from. */
        void read(int k, int i, int from, float[] to, int n) throws JSONException { Olho.read(base + (out.getJSONArray(k).getJSONArray(i).getLong(0) + from) * width, to, n, width); }
    }

    static final class Box { double x, y, size, angle; Box(double x, double y, double size, double angle) { this.x = x; this.y = y; this.size = size; this.angle = angle; } }

    private final long desk;
    private final Net palm, light;
    private Net hand, fine;                                 // a de agora; a de Libras, se já foi aberta
    private final float[] some = new float[4608], turn = new float[6];
    private Shot pic;
    private double w, h;
    Box box;
    double cutMs, netMs, sure;                              // da última leitura: preparar a imagem, rodar as redes e a confiança de que ali há uma mão (Diary)
    Olho(Nets nets) throws JSONException {
        JSONObject a = nets.all.getJSONObject("palma"), b = nets.all.getJSONObject("pontos");
        desk = desk(Math.max(a.getInt("room"), b.getInt("room")) + 64, nets.width);      // uma rede de cada vez: a mesa é a mesma
        if (desk == 0) throw new OutOfMemoryError("mão");
        palm = new Net(a, nets, desk); hand = light = new Net(b, nets, desk);
    }
    /** Troca a rede dos pontos: a de Libras, que faz mais contas e separa melhor as letras, ou null, a leve. */
    void use(Nets want) throws JSONException {
        if (want != null && fine == null) {
            JSONObject b = want.all.getJSONObject("pontos");
            long own = desk(b.getInt("room") + 64, want.width);
            if (own == 0) throw new OutOfMemoryError("mão");
            fine = new Net(b, want, own);
        }
        hand = want == null ? light : fine;
    }
    void free() { free(desk); if (fine != null) free(fine.desk); }

    void load(Shot s) { pic = s; boolean side = s.turn % 180 != 0; w = side ? s.h : s.w; h = side ? s.w : s.h; }      // em pé, como a pessoa a vê

    private static double[] flip(double[] v, double len) { return new double[] {len - 1 - v[0], -v[1], -v[2]}; }
    private void cut(Net net, Box b, boolean round) {
        Shot p = pic;
        double k = b.size / net.size, c = Math.cos(b.angle) * k, s = Math.sin(b.angle) * k, half = (net.size - 1) / 2.0;
        double[] X = {b.x - half * c + half * s - 0.5, c, -s}, Y = {b.y - half * s - half * c - 0.5, s, c}, Z = X;
        if (p.turn == 90) { X = Y; Y = flip(Z, p.h); } else if (p.turn == 180) { X = flip(X, p.w); Y = flip(Y, p.h); } else if (p.turn == 270) { X = flip(Y, p.w); Y = Z; }
        for (int i = 0; i < 3; i++) { turn[i] = (float) X[i]; turn[3 + i] = (float) Y[i]; }
        if (!crop(p.y, p.u, p.v, p.w, p.h, p.stride, p.us, p.gap, turn, net.size, round, net.input, net.width)) throw new IllegalStateException("imagem");
    }
    private void timed(Net net, Box b, boolean round) {
        long a = System.nanoTime();
        cut(net, b, round);
        long c = System.nanoTime();
        net.run();
        cutMs += (c - a) / 1e6; netMs += (System.nanoTime() - c) / 1e6;
    }
    private static final int[][] GRID = {{0, 24, 2}, {1, 12, 6}};
    /** Procura uma palma na faixa de from a to da largura (0 a 1), fora da outra mão (other, os pontos dela); devolve o quadrado da mão, ou null. */
    private static final double[][] LOOK = {null, {0, 1}, {0, 0.8}, {-1, 1}, {1, 1}};      // no braço, cada busca olha um recorte, de onde a onde na imagem e de que tamanho (#293)
    private int looks;
    private Box find(double from, double to, double[][] other, double[] look) throws JSONException {
        double far = 0, bx = 0, by = 0;
        if (other != null) {
            far = Math.hypot((other[0][0] - other[9][0]) * w, (other[0][1] - other[9][1]) * h) * 0.7;
            bx = (other[0][0] + other[5][0] + other[17][0]) * w / 3; by = (other[0][1] + other[5][1] + other[17][1]) * h / 3;
        }
        double wide = (to - from) * w, least = Math.min(w, h), size = look != null ? least * look[1] : Math.max(wide, h), x0 = (from + to) / 2 * w - size / 2 + (look != null ? look[0] * (w - least) / 2 : 0), y0 = h / 2 - size / 2 + (look != null ? look[0] * (h - least) / 2 : 0), best = -Math.log(1 / PALM - 1);
        timed(palm, new Box(x0 + size / 2, y0 + size / 2, size, 0), false);
        int[] at = null;
        for (int[] g : GRID) {
            int grid = g[1];
            palm.read(1, g[0], 0, some, grid * grid * 8);
            for (int c = 0; c < grid * grid; c++) for (int a = 0; a < g[2]; a++) if (some[c * 8 + a] > best) {
                double x = (c % grid + 0.5) / grid * size + x0, y = (c / grid + 0.5) / grid * size + y0;
                if (x < from * w || x > to * w || other != null && Math.hypot(x - bx, y - by) < far) continue;      // é da outra mão
                best = some[c * 8 + a]; at = new int[] {g[0], grid, c, a, g[2] * 18 + 7 & ~7};
            }
        }
        if (at == null) return null;
        palm.read(0, at[0], at[2] * at[4] + at[3] * 18, some, 18);
        double u = palm.size, cx = (at[2] % at[1] + 0.5) / at[1], cy = (at[2] / at[1] + 0.5) / at[1], tall = some[3] / u;
        double[] v = new double[10];
        for (int i = 0; i < 10; i++) v[i] = some[i] / u;
        double angle = Math.atan2((v[9] - v[5]) * size, (v[8] - v[4]) * size) + Math.PI / 2, side = Math.max(v[2], v[3]) * size;      // do pulso à base do dedo médio
        return new Box(x0 + (cx + v[0]) * size - Math.sin(angle) * RISE * tall * size, y0 + (cy + v[1]) * size + Math.cos(angle) * RISE * tall * size, side * REACH, angle);
    }
    /** Lê os 21 pontos dentro do quadrado, em pontos da imagem; null se ali não há mão. */
    private double[][] points(Box b, double sure) throws JSONException {
        timed(hand, b, true);
        hand.read(1, 0, 0, some, 1);
        this.sure = 1 / (1 + Math.exp(-some[0]));
        if (!(this.sure >= sure)) return null;
        hand.read(0, 0, 0, some, 64);
        double n = hand.size, c = Math.cos(b.angle), s = Math.sin(b.angle), k = b.size / n;
        double[][] out = new double[21][];
        for (int i = 0; i < 21; i++) { double x = some[i * 3] - n / 2, y = some[i * 3 + 1] - n / 2; out[i] = new double[] {b.x + (x * c - y * s) * k, b.y + (x * s + y * c) * k}; }
        return out;
    }
    /** O quadrado da próxima imagem, tirado dos pontos desta. */
    private static Box around(double[][] p) {
        double mx = ((p[5][0] + p[13][0]) / 2 + p[9][0]) / 2, my = ((p[5][1] + p[13][1]) / 2 + p[9][1]) / 2, angle = Math.atan2(my - p[0][1], mx - p[0][0]) + Math.PI / 2, c = Math.cos(angle), s = Math.sin(angle);
        double x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (int i : BASE) { double x = p[i][0] * c + p[i][1] * s, y = p[i][1] * c - p[i][0] * s; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        double w = x1 - x0, h = y1 - y0, x = (x0 + x1) / 2, y = (y0 + y1) / 2 + LIFT * h;
        return new Box(x * c - y * s, x * s + y * c, Math.max(w, h) * GRIP, angle);
    }
    /** A mão desta faixa: 21 pontos de 0 a 1, ou null. search: pode procurá-la, se não está onde estava. */
    double[][] see(double from, double to, double[][] other, boolean search) throws JSONException {
        cutMs = netMs = sure = 0;
        double[][] p = box == null ? null : points(box, SURE);
        Box b = p == null && search ? find(from, to, other, from == 0 && to == 1 ? LOOK[looks++ % LOOK.length] : null) : null;
        if (b != null) p = points(b, NEW);
        box = p == null ? null : around(p);
        if (p != null) for (double[] q : p) { q[0] /= w; q[1] /= h; }
        return p;
    }
}
