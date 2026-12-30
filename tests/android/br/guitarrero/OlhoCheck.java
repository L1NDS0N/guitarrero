package br.guitarrero;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.file.Files;
import java.nio.file.Paths;

/** Lê as imagens de um arquivo com o leitor nativo (#242), para tests/olho_nativo_test.mjs comparar com o da web. redes, imagens, vezes que cada velocidade é medida, bytes por número (2 ou 4). */
final class OlhoCheck {
    public static void main(String[] a) throws Exception {
        if (!Olho.here()) throw new AssertionError("a biblioteca não abriu");
        Olho.Nets nets = new Olho.Nets(Files.readAllBytes(Paths.get(a[0])), Integer.parseInt(a[3]));
        ByteBuffer in = ByteBuffer.wrap(Files.readAllBytes(Paths.get(a[1]))).order(java.nio.ByteOrder.LITTLE_ENDIAN);
        Olho[] eyes = {new Olho(nets), new Olho(nets)};
        StringBuilder out = new StringBuilder("{\"width\":" + nets.width + ",\"hands\":[");
        Olho.Shot s = null;
        while (in.remaining() > 0) {
            final boolean fresh = in.getInt() != 0;
            s = shot(in);
            for (int side = 0; side < 2; side++) {
                double from = side == 1 ? 0 : 0.5;
                if (fresh) eyes[side].box = null;
                eyes[side].load(s);
                out.append(out.charAt(out.length() - 1) == '[' ? "" : ",").append(java.util.Arrays.deepToString(eyes[side].see(from, from + 0.5, null, true)));
            }
        }
        int n = Integer.parseInt(a[2]);
        double[] ms = new double[4];
        for (int k = 0; k < 3; k++) {                       // seguir; procurar e não achar; a imagem pequena
            int[] small = new int[160 * 90];
            Olho.Box box = eyes[0].box;
            double[] took = new double[n];
            for (int i = 0; i < n; i++) {
                long t = System.nanoTime();
                if (k == 0) { eyes[0].box = box; eyes[0].see(0.5, 1, null, false); } else if (k == 1) { eyes[1].box = null; eyes[1].see(0, 0.001, null, true); } else s.thumb(small, 160, 90, 192);
                took[i] = (System.nanoTime() - t) / 1e6;
            }
            java.util.Arrays.sort(took);
            ms[k] = n == 0 ? 0 : took[n / 2];
        }
        long t = System.nanoTime();
        Thread[] both = new Thread[2];
        for (int i = 0; i < 2; i++) { final Olho e = eyes[0], f = eyes[1]; final int side = i; if (i == 1) f.load(s); both[i] = new Thread(() -> { try { Olho o = side == 0 ? e : f; Olho.Box b = o.box; for (int j = 0; j < n; j++) { o.box = b; o.see(side == 0 ? 0.5 : 0, side == 0 ? 1 : 0.5, null, true); } } catch (Exception x) { throw new IllegalStateException(x); } }); both[i].start(); }
        for (Thread x : both) x.join();
        ms[3] = n == 0 ? 0 : (System.nanoTime() - t) / 1e6 / n;
        for (Olho e : eyes) e.free();
        nets.free();
        System.out.println(out + "],\"ms\":" + java.util.Arrays.toString(ms) + "}");
    }
    private static ByteBuffer part(ByteBuffer in, int from, int n) { ByteBuffer b = ByteBuffer.allocateDirect(n); for (int i = 0; i < n; i++) b.put(i, in.get(in.position() + from + i)); return b; }
    static Olho.Shot shot(ByteBuffer in) throws IOException {
        Olho.Shot s = new Olho.Shot();
        int size = in.getInt(), u, v;
        s.w = in.getInt(); s.h = in.getInt(); s.turn = in.getInt(); s.stride = in.getInt(); s.us = in.getInt(); s.gap = in.getInt(); u = in.getInt(); v = in.getInt();
        s.y = part(in, 0, u); s.u = part(in, u, size - u); s.v = part(in, v, size - v);
        in.position(in.position() + size);
        return s;
    }
}
