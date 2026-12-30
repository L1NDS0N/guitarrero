package br.guitarrero;

import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** Separa um som com o motor nativo (#172), para tests/motor_test.mjs comparar com o de hoje. som (16 bits, dois canais intercalados), ganho, saída, núcleos, trechos por lote, trecho em que começa, "joga" (há música na esteira), "para" (desiste no meio), "cai" (uma das threads não chega a trabalhar) ou "-", redes... */
final class MotorCheck {
    private static byte[] read(String f) throws IOException { byte[] b = new byte[(int) new File(f).length()]; try (DataInputStream in = new DataInputStream(new FileInputStream(f))) { in.readFully(b); } return b; }

    public static void main(String[] a) throws Exception {
        if (!Motor.here()) throw new AssertionError("a biblioteca não abriu");
        byte[] pcm = read(a[0]);
        final String to = a[2], how = a[6];
        final int threads = Integer.parseInt(a[3]), first = Integer.parseInt(a[5]), nets = a.length - 7;
        if (how.equals("cai")) Thread.setDefaultUncaughtExceptionHandler((t, e) -> { });
        final CountDownLatch end = new CountDownLatch(1);
        final Motor[] m = {null};
        final int[] seen = {first};
        final double[] far = {0};
        final boolean[] ok = {false};
        m[0] = new Motor(pcm.length / 4, Float.parseFloat(a[1]), nets, Integer.parseInt(a[4]), new Motor.Out() {
            @Override public void ease() { if (how.equals("cai") && Thread.currentThread().getName().equals("motor-1")) throw new IllegalStateException("cai"); }
            @Override public boolean busy() { return how.equals("joga"); }
            @Override public void piece(int i, byte[] whole, byte[] thin) {
                if (i != seen[0]++) throw new AssertionError("fora de ordem: " + i);
                try (FileOutputStream w = new FileOutputStream(to + "." + i); FileOutputStream t = new FileOutputStream(to + "." + i + ".16")) { w.write(whole); t.write(thin); } catch (IOException e) { throw new AssertionError(e); }
            }
            @Override public void at(double v) { if (v < far[0] || v > 1) throw new AssertionError("andamento " + v + " depois de " + far[0]); far[0] = v; if (how.equals("para") && v > 0.4) m[0].stop(); }
            @Override public void over(boolean yes) { ok[0] = yes; end.countDown(); }
        });
        for (int i = 0; i < nets; i++) if (!m[0].net(i, read(a[7 + i]))) throw new AssertionError("rede " + a[7 + i]);
        if (m[0].net(0, new byte[100])) throw new AssertionError("abriu uma rede que não é");
        m[0].net(0, read(a[7]));
        for (int at = 0, n = 100_000; at < pcm.length / 4; at += n) m[0].sound(at, java.util.Arrays.copyOfRange(pcm, at * 4, Math.min(pcm.length, (at + n) * 4)));
        long t = System.nanoTime();
        m[0].start(first, first > 0 ? read(to + "." + (first - 1) + ".16") : null, threads);
        if (!end.await(100, TimeUnit.SECONDS)) throw new AssertionError("parou");
        if (ok[0] == (how.equals("para") || how.equals("cai"))) throw new AssertionError("acabou " + ok[0]);
        System.out.println(m[0].count + " " + (System.nanoTime() - t) / 1_000_000);
    }
}
