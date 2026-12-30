package br.guitarrero;

import java.util.concurrent.Phaser;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Separa os instrumentos em código nativo (#172): as mesmas redes de band.js, com as mesmas notas, e todos os núcleos na mesma conta. As contas são de shared/ouvido/nativo.c.
 * O trabalho vai em fases, e cada fase em pedaços que qualquer núcleo pega: o rápido faz mais. Quem chega por último abre a fase seguinte. Só no ARM e no x86 de 64 bits; nos outros, here() é falso e vale a página.
 */
final class Motor {
    /** O resto do trabalho. ease corre em cada thread, ao nascer. piece vem na ordem, de uma por vez: whole tem as faixas em float, thin em 16 bits, como em pack (separa.js). over é a última coisa a acontecer. */
    interface Out { void ease(); boolean busy(); void piece(int i, byte[] whole, byte[] thin) throws InterruptedException; void at(double v); void over(boolean ok); }

    private static native long song(int samples, int nets, float gain, byte[] tab);
    private static native boolean sound(long song, int at, byte[] pcm);
    private static native long net(byte[] file);
    private static native long job(long song, int most);
    private static native void place(long job, int i, long net);
    private static native long desk();
    private static native int count(long song);
    private static native int length(long song, int s);
    private static native int next(long job, int s);
    private static native int phase(long job, int f);
    private static native boolean chunk(long job, long desk, int f, int k);
    private static native boolean pack(long job, int i, byte[] whole, byte[] thin);
    private static native boolean resume(long song, byte[] thin);
    private static native void shut(long net);
    private static native void free(long p);
    private static final boolean HERE = load();
    private static boolean load() {
        try { System.loadLibrary("ouvido"); free(0); return true; }      // a dos processadores de 32 bits vem vazia
        catch (UnsatisfiedLinkError | SecurityException e) { return false; }
    }
    static boolean here() { return HERE; }

    final int count;                                        // trechos da música
    private final int nets, most;
    private final Out out;
    private final long song;
    private final long[] net;
    private long job;
    private final AtomicInteger next = new AtomicInteger(), left = new AtomicInteger();
    private volatile boolean stop, bad;
    private boolean done, going, gone;                      // terminou; começou; a memória já foi solta
    private int f, total, from, have;

    /** samples: por canal, a 44100 Hz; a amostra vale o número de 16 bits vezes gain. most: trechos por lote, uns 50 MB cada um. Sem memória, OutOfMemoryError. */
    Motor(int samples, float gain, int nets, int most, Out out) {
        java.nio.ByteBuffer tab = java.nio.ByteBuffer.allocate(4096 * 2 * 4).order(java.nio.ByteOrder.nativeOrder());
        for (int i = 0; i < 8192; i++) tab.putFloat((float) (i < 4096 ? Math.cos(2 * Math.PI * i / 4096) : Math.sin(2 * Math.PI * (i - 4096) / 4096)));
        this.nets = nets; this.most = most; this.out = out;
        net = new long[nets];
        song = song(samples, nets, gain, tab.array());
        if (song == 0) throw new OutOfMemoryError("som");
        count = count(song);
    }
    /** Amostras de 16 bits a partir de "at", esquerda e direita intercaladas. */
    synchronized void sound(int at, byte[] pcm) { if (at >= 0 && !going && !gone && !sound(song, at, pcm)) bad = true; }
    /** O arquivo da rede i. */
    boolean net(int i, byte[] file) {
        long n = net(file);                                 // fora da tranca: o som vai chegando enquanto isso
        synchronized (this) { if (gone || going) { if (n != 0) shut(n); return false; } if (net[i] != 0) shut(net[i]); return (net[i] = n) != 0; }
    }
    /** Começa no trecho first; thin: o anterior a ele, que já estava pronto. Volta logo: o resto chega por out. */
    synchronized void start(int first, byte[] thin, int threads) {
        if (going) return;
        if (gone) { out.over(false); return; }
        going = true;
        from = first;
        if (first > 0 && !resume(song, thin)) bad = true;
        job = first < count ? job(song, most) : 0;
        if (job == 0) { close(); out.over(first >= count); return; }
        for (int i = 0; i < nets; i++) place(job, i, net[i]);
        have = next(job, from); total = phase(job, 0);
        left.set(threads);
        // Quem sai por defeito encerra o encontro de vez: quem chega depois também passa direto, e ninguém espera quem não vem
        Phaser gate = new Phaser(threads) { @Override protected boolean onAdvance(int phase, int parties) { turn(); return stop; } };
        for (int i = 0; i < threads; i++) {
            int id = i;
            try { new Thread(() -> work(id, gate), "motor-" + i).start(); }
            catch (OutOfMemoryError e) { stop = true; gate.forceTermination(); leave(threads - i); return; }
        }
    }
    /** Para, e solta a memória quando a última conta terminar. */
    synchronized void stop() { stop = true; if (!going) close(); }
    private synchronized void close() { if (gone) return; gone = true; for (long n : net) if (n != 0) shut(n); free(song); }

    private void work(int id, Phaser gate) {
        long desk = desk();
        try {
            if (desk == 0) return;
            out.ease();
            do {
                if (id == 0 || !out.busy())                 // com música na esteira, um só: os outros esperam a fase acabar
                    for (int k; !stop && (k = next.getAndIncrement()) < total; ) if (!chunk(job, desk, f, k)) bad = true;
                gate.arriveAndAwaitAdvance();
            } while (!stop);
        } finally {
            if (!done) stop = true;
            gate.forceTermination();
            free(desk);
            leave(1);
        }
    }
    /** O último a sair solta a memória e avisa. */
    private void leave(int n) { if (left.addAndGet(-n) == 0) { free(job); close(); out.over(done); } }
    /** Entre uma fase e outra, com todos parados. */
    private void turn() {
        if (bad) stop = true;
        if (stop) return;
        do total = phase(job, ++f); while (total == 0);
        if (total < 0) {
            for (int i = 0; i < have; i++) {
                try {
                    int n = length(song, from + i) * nets;
                    byte[] whole = new byte[n * 4], thin = new byte[n * 2];
                    if (!pack(job, i, whole, thin)) { stop = true; return; }
                    out.piece(from + i, whole, thin);
                } catch (InterruptedException | OutOfMemoryError e) { stop = true; return; }
            }
            from += have;
            if (from >= count) { done = stop = true; return; }
            have = next(job, from); f = 0; total = phase(job, 0);
        }
        next.set(0);
        if (f % 12 == 0) out.at((from + have * (double) f / (nets * 37 + 2)) / count);
    }
}
