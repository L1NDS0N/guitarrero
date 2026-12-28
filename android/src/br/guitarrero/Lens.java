package br.guitarrero;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** A câmera do quintal na partida: quando ela chega perto de quem está no microfone. Só contas; quem mexe a lente é shared/cena/web.c (closeup). Igual a web/js/lens.js, conferido por roteiro. */
final class Lens {
    static final int NEAR = 1024;                           // o mais perto, em 1/4096: 1,25x
    private static final int IN = 2400, OUT = 1800, LEAST = 4000, SLACK = 250;

    /** Os planos fechados, [de, até] em ms: os solos e os solos vocais, sempre de virada a virada de compasso. Dois quase juntos viram um; o curto demais não vale a viagem. */
    static long[][] shots(int[] beats, boolean[] bar, int[][] solos, long[][] leads) {
        long[][] all = new long[solos.length + leads.length][];
        for (int i = 0; i < all.length; i++) {
            boolean s = i < solos.length;
            all[i] = new long[] {turn(beats, bar, s ? solos[i][0] : leads[i - solos.length][0]), turn(beats, bar, s ? solos[i][1] : leads[i - solos.length][1])};
        }
        Arrays.sort(all, (p, q) -> p[0] != q[0] ? Long.compare(p[0], q[0]) : Long.compare(p[1], q[1]));
        List<long[]> out = new ArrayList<>(), far = new ArrayList<>();
        for (long[] v : all) {
            long[] last = out.isEmpty() ? null : out.get(out.size() - 1);
            if (last != null && v[0] - last[1] < LEAST) last[1] = Math.max(last[1], v[1]); else out.add(v);
        }
        for (long[] v : out) if (v[1] - v[0] >= LEAST) far.add(v);
        return far.toArray(new long[0][]);
    }
    private static long turn(int[] beats, boolean[] bar, long ms) {
        for (int i = 0; i < beats.length; i++) if (bar[i] && beats[i] >= ms - SLACK) return beats[i];
        return 1000000000;
    }
    private static double soft(double v) { double k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); }
    /** Quanto perto agora, de 0 a NEAR. Só depende da hora da música: pausar e voltar cai no mesmo lugar. */
    static int reach(long[][] list, double now) {
        double k = 0;
        for (long[] v : list) k = Math.max(k, soft((now - v[0]) / IN) * (1 - soft((now - v[1]) / OUT)));
        return (int) Math.round(k * NEAR);
    }
}
