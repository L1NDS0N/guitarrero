package br.guitarrero;

import org.json.JSONException;

/** Câmera -> mãos dentro do próprio jogo, sem a página (#242): o que camera.js e hand-worker.js fazem, com o leitor nativo (Olho). Cada mão tem a sua thread e pega sempre a imagem mais nova.
 *  A imagem não sai daqui: quem a guarda é só a memória, até a próxima. */
final class Eyes {
    /** A câmera do aparelho. open volta logo, e as imagens chegam por shot, noutra thread; se não der, fail. close espera a câmera ser solta. */
    interface Lens { void open(Eyes to, int fps, int w, int h); void close(); }
    private static final int W = 208, H = 118;              // a imagem pequena, para a tela; no ajuste, onde ela é maior, o dobro
    private static final int AGES = 60, DIM = 200;
    private static double clock() { return System.nanoTime() / 1e6; }

    private final class Side extends Thread {
        final int k;
        final Olho eye;
        double since, seen, tried = -1e9, last, done = -1e9;
        volatile double[][] hand;
        volatile double rate, cost;
        boolean lose;
        Olho.Nets with;                                     // a rede de Libras, se é ela que está em uso
        int n, saw, follows, hunts;                         // para os registros: leituras, com mão, seguindo e procurando, e o tempo de cada
        double sum, trip, hunt;
        Side(int k, Olho eye) { super("mao-" + k); this.k = k; this.eye = eye; }
        @Override public void run() {
            ease.run();
            try { while (true) { Olho.Shot s = next(this); if (s == null) return; try { look(s); } finally { s.drop(); } } }
            catch (InterruptedException e) { /* fechou */ }
            catch (Exception | OutOfMemoryError | StackOverflowError e) { fail("motor"); }      // sem memória também: a partida segue, com os polegares
            finally { eye.free(); }
        }
        private void look(Olho.Shot s) throws JSONException, InterruptedException {
            double start = clock(), from = whole || k == 1 ? 0 : 0.5, to = whole ? 1 : from + 0.5;
            Side other = side[1 - k];
            synchronized (Eyes.this) { if (lose) eye.box = null; lose = false; }
            if (seen == 0) seen = s.t;
            boolean search = Eye.search(s.t, seen, tried);
            if (eye.box == null && !search) { read(this, s, null, 0); return; }
            if (eye.box == null) tried = s.t;
            Olho.Nets want = signs ? extra : null;
            if (want != with) eye.use(with = want);
            eye.load(s);
            boolean lost = eye.box == null;
            double[][] p = eye.see(from, to, flip(other.hand), search);
            if (p != null) {
                double x = (p[0][0] + p[5][0] + p[17][0]) / 3;
                if (x < from - OVER || x > to + OVER) { p = null; eye.box = null; }      // foi para o outro lado: agora é da outra
            }
            if (p != null) seen = s.t;
            double end = clock(), ms = end - start;
            Air play = air;
            Diary d = play == null ? null : play.diary;
            if (d != null) d.read(k, s.t, s.came, start, end, eye.cutMs, eye.netMs, eye.sure, lost, flip(p), s.wide());
            synchronized (Eyes.this) { if (lost) { hunts++; hunt += ms; } else { follows++; sum += ms; trip += clock() - s.t; } }
            read(this, s, flip(p), ms);
            long nap = (long) (Eye.rest(fps, start, ms) - clock());
            if (nap > 0) Thread.sleep(nap);
        }
    }
    private static final double OVER = 0.12;                // quanto a mão pode passar do meio
    private static double[][] flip(double[][] p) {          // na tela é um espelho
        if (p == null) return null;
        double[][] o = new double[p.length][];
        for (int i = 0; i < p.length; i++) o[i] = new double[] {1 - p[i][0], p[i][1]};
        return o;
    }
    private static double middle(double[][] p, int i) { return (p[0][i] + p[5][i] + p[17][i]) / 3; }

    private final Lens lens;
    private final Runnable ease, star;
    private final Side[] side = new Side[2];
    private final double[] ages = new double[AGES];
    private int aged;
    private Olho.Nets nets;
    private volatile Olho.Nets extra;                       // as contas mais finas, só em Libras
    private volatile boolean signs;
    /** Quem acompanha as leituras fora da partida: a tela de ajustar. Corre na thread de cada mão, com o leitor preso: não pode esperar por mais ninguém. */
    interface Ear { /** true: ficou com a leitura, e ela não toca nada. */ boolean read(double t, int k, double[][] p, double wide); void event(double t, int held); }
    private Ear ear;
    private Olho.Shot fresh;
    private Eye.Gate gate;
    private volatile int fps;
    private double shotAt;
    volatile double camera;                                 // imagens por segundo que a câmera manda
    volatile String why;                                    // por que parou: negada, ocupada, sem, motor
    private volatile boolean open;
    private Hands hands = new Hands(5);
    private Arm arm;                                        // guitarra no braço, em vez da pinça
    private volatile boolean whole;                         // e aí as duas mãos podem estar em qualquer lugar da imagem
    private volatile Air air;
    private double litAt;
    private int w = W, h = H;
    private int[] small = new int[W * H];
    private boolean show;
    volatile double wide = 4 / 3.0;                         // largura da imagem pela altura, em pé
    volatile int seen;                                      // muda a cada imagem nova para a tela

    /** ease corre em cada thread, ao nascer; star: as duas mãos abertas no alto. */
    Eyes(Lens lens, Runnable ease, Runnable star) { this.lens = lens; this.ease = ease; this.star = star; }

    /** file: mao.net. Volta com a câmera já pedida. */
    void open(byte[] file, int[] eye) throws JSONException {
        nets = new Olho.Nets(file, 2);
        for (int k = 0; k < 2; k++) side[k] = new Side(k, new Olho(nets));
        fps = Eye.FPS[eye[0]]; gate = new Eye.Gate(fps); show = Eye.ROOMS[eye[2]] > 0;
        open = true;
        for (Side s : side) s.start();
        lens.open(this, fps, Eye.SIZES[eye[1]][0], Eye.SIZES[eye[1]][1]);
    }
    /** As contas de Libras, fina.net: chegam depois, e as outras seguem lendo até lá. */
    void fine(byte[] file) throws JSONException { if (extra == null) extra = new Olho.Nets(file, 2); }
    boolean fine() { return extra != null; }
    /** A imagem da tela com mais pontos, para quando ela aparece grande. */
    synchronized void big(boolean on) { int k = on ? 2 : 1; if (w == W * k) return; w = W * k; h = H * k; small = new int[w * h]; seen++; }
    synchronized int[] size() { return new int[] {w, h}; }
    boolean live() { return open && why == null && camera > 0; }
    boolean dead() { return why != null; }
    /** A imagem aparece na tela? */
    synchronized void show(boolean on) { show = on; }
    void fail(String why) { if (open && this.why == null) this.why = why; }
    void close() {
        synchronized (this) { if (!open) return; open = false; air = null; notifyAll(); }
        boolean me = Thread.interrupted();
        for (Side s : side) { s.interrupt(); try { s.join(2000); } catch (InterruptedException e) { me = true; } }
        synchronized (this) { if (fresh != null) fresh.drop(); fresh = null; }
        if (!side[0].isAlive() && !side[1].isAlive()) end();
        else {                                              // aparelho ocupado: a imagem ainda está sendo lida, e fechar a câmera a apagaria no meio da conta
            Thread t = new Thread(() -> { for (Side s : side) while (s.isAlive()) try { s.join(); } catch (InterruptedException e) { /* espera do mesmo jeito */ } end(); }, "mao-fim");
            t.setDaemon(true); t.start();
        }
        if (me) Thread.currentThread().interrupt();
    }

    /** Com as duas mãos paradas: as redes e, por último, a câmera, que é a dona das imagens. */
    private void end() { nets.free(); if (extra != null) extra.free(); lens.close(); }

    /** Uma imagem da câmera, na thread dela. Quem a recebe a solta. */
    void shot(Olho.Shot s) {
        s.came = clock();
        synchronized (this) {
            if (!open || s.t <= shotAt) { s.drop(); return; }
            if (shotAt != 0) camera += (1000 / Math.max(5, s.t - shotAt) - camera) * (camera == 0 ? 1 : 0.05);
            shotAt = s.t; wide = s.wide();
            if (size == null) size = s.w + "x" + s.h + " girada " + s.turn;
            if (!gate.take(s.t)) { s.drop(); return; }
            if (air != null && air.diary != null && s.t - litAt > 1000) { litAt = s.t; air.diary.light(glow(s)); }
            if (fresh != null) fresh.drop();
            fresh = s;
            if (show && s.thumb(small, w, h, DIM)) seen++;
            notifyAll();
        }
    }
    private synchronized Olho.Shot next(Side s) throws InterruptedException {
        while (open && (fresh == null || fresh.t <= s.done)) wait();
        if (!open) return null;
        s.done = fresh.t;
        return fresh.keep();
    }
    private void read(Side s, Olho.Shot shot, double[][] hand, double ms) {
        double now = clock(), wide = shot.wide();
        boolean lit;
        synchronized (this) {
            if (!open) return;
            Side other = side[1 - s.k];
            if (hand != null && s.hand == null) s.since = now;
            s.hand = hand; s.n++; if (hand != null) s.saw++;
            if (hand != null && other.hand != null && Math.hypot((middle(hand, 0) - middle(other.hand, 0)) * wide, middle(hand, 1) - middle(other.hand, 1)) < Math.hypot((hand[0][0] - hand[9][0]) * wide, hand[0][1] - hand[9][1]) * 0.4) {
                Side late = s.since > other.since ? s : other;     // os dois leram a mesma mão: fica com ela quem a achou primeiro
                late.lose = true; late.hand = null;
                if (late == s) hand = null;
            }
            if (hand != null) {                             // procurar a mão demora mais que segui-la, e não diz nada do atraso de quem está tocando
                s.cost += (ms - s.cost) * (s.cost == 0 ? 1 : 0.1);
                ages[aged++ % AGES] = now - shot.t;
                if (s.last != 0) s.rate += (1000 / Math.max(5, shot.t - s.last) - s.rate) * (s.rate == 0 ? 1 : 0.1);
            }
            s.last = hand != null ? shot.t : 0;
            final Air to = air;
            final Ear by = ear;
            final boolean[] up = {false};
            Hands.Out out = new Hands.Out() { public void event(double t, int held) { if (to != null) to.put(t, held); if (by != null) by.event(t, held); } public void star() { up[0] = to != null; } };
            if (by != null && by.read(shot.t, s.k, hand, wide)) { Arm a = arm; if (a != null) { a.side[s.k].points = hand; a.side[s.k].plays = false; } }
            else if (arm != null) arm.see(shot.t, s.k, hand, wide, out); else hands.see(shot.t, s.k, hand, wide, out);
            if (to != null && aged >= AGES && aged % 8 == 0) to.want = wait(ages, to.fix);
            lit = up[0];
        }
        if (lit) star.run();
    }

    /** Já se sabe quanto a câmera atrasa. */
    synchronized boolean timed() { return aged >= AGES; }
    /** Quanto esperar por uma leitura; no braço, por duas, que é o que cada toque pede (#late, em maos.js). */
    private double wait(double[] of, double fix) { return Air.lagOf(of, fix + (arm != null ? 1000 / Math.max(10, rate()) : 0)); }
    synchronized double lag(double fix) { return wait(java.util.Arrays.copyOf(ages, Math.min(aged, AGES)), fix); }
    private void turn(int lanes, String mode, Arm.Known known) {
        boolean braco = mode.equals("braco");
        arm = braco ? new Arm(lanes, known) : null; whole = braco; signs = mode.equals("libras");
        hands = signs ? new Libras.Signs() : new Hands(lanes);
    }
    /** Começa uma partida: daqui em diante os beliscões saem pelo Air. */
    synchronized Air play(int lanes, double fix, String mode, Arm.Known known) { ear = null; turn(lanes, mode, known); return air = new Air(lag(fix), fix); }
    /** Só para ver, na tela de ajustar. */
    synchronized void watch(int lanes, String mode, Arm.Known known, Ear ear) { air = null; turn(lanes, mode, known); this.ear = ear; }
    synchronized void deaf() { ear = null; }
    synchronized void stop() { air = null; hands = signs ? new Libras.Signs() : new Hands(hands.lanes); if (arm != null) arm = new Arm(arm.lanes, arm.known); }
    /** Só a pinça, na tela dos perfis. */
    synchronized void pinch() { ear = null; turn(5, Hand.PINCH, null); }
    /** O leitor do braço, ou null. Quem o lê segura o this. */
    synchronized Arm arm() { return arm; }
    synchronized Hands hands() { return hands; }
    /** Leituras por segundo da mão mais lenta, e ms de cada uma; 0: nenhuma mão na imagem. */
    double rate() { double r = 0; for (Side s : side) if (s != null && s.hand != null && s.rate > 0) r = r == 0 ? s.rate : Math.min(r, s.rate); return r; }
    double cost() { double c = 0; for (Side s : side) if (s != null) c = Math.max(c, s.cost); return c; }
    synchronized double late() { double sum = 0; int n = Math.min(aged, AGES); for (int i = 0; i < n; i++) sum += ages[i]; return n == 0 ? 0 : sum / n; }
    private static double one(double v) { return Math.round(v * 10) / 10.0; }
    /** Os números da partida, no formato de laudo.js; atraso: da imagem feita à mão lida. */
    synchronized String report() {
        StringBuilder o = new StringBuilder("câmera a " + one(camera) + "/s; imagem " + wide() + "; atraso " + one(late()) + " ms; espera " + (air == null ? "?" : Math.round(air.lag)) + " ms");
        for (Side s : side) if (s != null) o.append("\n mão ").append(s.k + 1).append(": ").append(one(s.rate)).append("/s; seguir ").append(one(s.sum / Math.max(1, s.follows))).append(" ms, atraso ").append(one(s.trip / Math.max(1, s.follows))).append("; procurar ").append(one(s.hunt / Math.max(1, s.hunts))).append(" ms, ").append(s.hunts).append("x; vista em ").append(s.n == 0 ? 0 : Math.round(s.saw * 100f / s.n)).append("% de ").append(s.n);
        if (arm != null) o.append('\n').append(arm.line());
        return o.toString();
    }
    /** Como a câmera está, para o registro da partida (Diary). */
    synchronized String about() { return "câmera " + wide() + " a " + one(camera) + "/s" + (arm == null ? "" : "\n" + arm.line()); }
    /** A luz do meio da imagem, de 0 a 255, por uns pontos dela. */
    private static double glow(Olho.Shot s) { long sum = 0; for (int i = 0; i < 256; i++) sum += s.y.get((i / 16 * 2 + 1) * s.h / 32 * s.stride + (i % 16 * 2 + 1) * s.w / 32) & 255; return sum / 256.0; }
    private String wide() { return size == null ? "?" : size; }
    private String size;                                    // largura e altura da imagem da câmera, e o giro
    /** Copia a imagem de agora para a tela. */
    synchronized void picture(android.graphics.Bitmap to) { if (to.getWidth() == w) to.setPixels(small, 0, w, 0, 0, w, h); }
}
