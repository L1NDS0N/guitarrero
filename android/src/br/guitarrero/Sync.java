package br.guitarrero;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/** Relógio e placar entre dois aparelhos: igual a web/js/sync.js, conferido por roteiro. */
final class Sync {
    private Sync() { }

    /** Relógio do servidor visto daqui, no estilo NTP. Tempos em ms de um relógio que nunca salta. */
    static final class Clock {
        private static final double KEEP = 60000, AGE = 0.0002, SLEW = 0.005;
        private static final int MOST = 40;
        private final List<double[]> l = new ArrayList<>();
        private double want, off, last;
        synchronized void clear() { l.clear(); want = off = last = 0; }
        /** Alguma resposta já chegou? */
        synchronized boolean ready() { return !l.isEmpty(); }

        private static double cost(double[] s, double got) { return s[0] + (got - s[2]) * AGE; }
        synchronized void add(double sent, double server, double got) {
            l.add(new double[] {got - sent, server - (sent + got) / 2, got});
            while (l.size() > MOST || got - l.get(0)[2] > KEEP) l.remove(0);
            double min = Double.MAX_VALUE, sum = 0, all = 0, base = l.get(0)[1];
            for (double[] s : l) min = Math.min(min, cost(s, got));
            for (double[] s : l) { double d = cost(s, got) - min, w = 1 / (1 + d * d); sum += w; all += w * (s[1] - base); }
            want = base + all / sum;
        }
        /** Hora do servidor; hold: durante a partida, corrigida em no máximo 5 ms por segundo. */
        synchronized double now(double t, boolean hold) {
            double max = hold ? Math.max(0, t - last) * SLEW : Double.POSITIVE_INFINITY;
            off += Math.max(-max, Math.min(max, want - off));
            last = t;
            return t + off;
        }
    }

    /** Placar da outra pessoa: vale a mensagem mais nova, e entre uma e outra ele segue no ritmo recente por pouco tempo. */
    static final class Ghost {
        private static final double AHEAD = 400, SPAN = 2500, LATE = 1000;
        long n = -1, score, combo, mult = 1, rock = 500;
        double at;
        private long shown;
        private double over;
        private final ArrayDeque<double[]> l = new ArrayDeque<>();

        boolean push(long[] m) {                            // n, at, score, combo, mult, rock
            if (m[0] <= n) return false;
            n = m[0]; at = m[1]; score = m[2]; combo = m[3]; mult = m[4]; rock = m[5];
            l.add(new double[] {at, score});
            while (l.size() > 2 && at - second()[0] >= SPAN) l.poll();
            return true;
        }
        private double[] second() { Iterator<double[]> i = l.iterator(); i.next(); return i.next(); }

        long look(double now) {
            double v = score;
            if (!l.isEmpty()) {
                double[] a = l.peekFirst(), b = l.peekLast();
                if (b[0] - a[0] >= 500 && combo > 0) v += (b[1] - a[1]) / (b[0] - a[0]) * Math.max(0, Math.min(AHEAD, now - at));
            }
            long s = (long) Math.floor(v);
            if (s >= shown) over = now;
            if (s >= shown || now - over > LATE) shown = s;
            return shown;
        }
    }

    /** O ponteiro de outra pessoa anda até o valor que chegou, em vez de pular; dt em ms. */
    static double glide(double v, double want, double dt) { return Math.abs(want - v) < 1 ? want : v + (want - v) * (1 - Math.exp(-dt / 120)); }

    /**
     * A música daqui na hora combinada com a sala. slip: quantos ms ela está adiante (positivo) ou atrás da hora. Devolve a velocidade a que deve tocar:
     * 1, ou até 2% a mais ou a menos, de meio em meio por cento, que mal se ouve. Vale a do meio das medidas de WINDOW ms, para uma leitura ruim não mexer em nada.
     */
    static final class Chase {
        private static final double WINDOW = 600, FROM = 12, TILL = 4, STEP = 0.005, MOST_STEPS = 4;
        private final ArrayDeque<double[]> l = new ArrayDeque<>();
        double speed = 1;
        double step(double t, double slip) {
            l.add(new double[] {t, slip});
            while (t - l.peekFirst()[0] > WINDOW) l.poll();
            if (t - l.peekFirst()[0] < WINDOW * 0.8) return speed;
            double[] s = new double[l.size()];
            int n = 0;
            for (double[] v : l) s[n++] = v[1];
            java.util.Arrays.sort(s);
            double mid = s[n >> 1], far = Math.abs(mid);
            if (far <= TILL || speed == 1 && far < FROM) return speed = 1;
            return speed = 1 - Math.signum(mid) * Math.min(MOST_STEPS, Math.ceil(far / 25)) * STEP;
        }
    }

    /** Cantar na sala: quem ouve a voz toca isto atrás de quem canta, e ela chega na hora certa da música (sync.js). */
    static final int LEAD = 400;
    static int behind(boolean hear, String part, java.util.List<String> others) { return hear && !part.equals("voz") && others.contains("voz") ? LEAD : 0; }

    static String pack(long... m) {
        StringBuilder b = new StringBuilder();
        for (long v : m) b.append(b.length() > 0 ? "," : "").append(v);
        return b.toString();
    }
    static long[] unpack(String s) {
        if (!s.matches("\\d{1,7},-?\\d{1,8}(,\\d{1,10}){4}")) return null;
        String[] p = s.split(",");
        long[] m = new long[6];
        for (int i = 0; i < 6; i++) m[i] = Long.parseLong(p[i]);
        return m[4] >= 1 && m[5] <= 1000 ? m : null;
    }
}
