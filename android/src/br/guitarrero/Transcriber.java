package br.guitarrero;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Escuta uma gravação e cria as notas das quatro dificuldades. Mesmas contas de web/js/transcribe.js, função por função. */
final class Transcriber {
    static final int RATE = 22050, RES = 192;                // RES: partes de uma batida
    static final int GEN = 8, WHOLE = 1;                    // número do gerador, igual em transcribe.js: 1 (WHOLE) ouve a banda toda junta, aqui; 2 separa os instrumentos antes (WebEar), 3 escreve igual o que se repete (riff.js), 4 marca os solos (moments em ear.js), 5 acha melhor a volta do riff (#137), 6 marca slides, bends e ligadas (moves.js, #152). Mudou o mapa que sai, some 1
    private static final int HOP = 256, WIN = 1024, LO = 5, BINS = 115;
    private static final double STILL = 0.27, HOLD = 2;      // acorde parado: menos de 27% de som novo, por dois segundos
    private static final double TONE = 0.08, LEFT = 0.2;    // nota: parte do ataque que é som afinado, e quanto sobra dele perto do comum em 4 s
    private static final int NEAR = 344;
    private static final int[] EDGES = {4, 5, 6, 7, 8, 9, 11, 12, 14, 17, 20, 23, 28, 32, 38, 45, 52, 62, 72, 85, 100, 117, 138, 162, 190};     // limites das faixas, de 86 Hz a 4 kHz
    private static final double FPS = (double) RATE / HOP;

    static final class Refused extends Exception { Refused(String why) { super(why); } }

    /** Junta canais e muda a taxa para 22050 Hz pela média, à medida que o som é decodificado. */
    static final class Mono {
        short[] out; int n, peak;                           // peak: o mais alto que chegou, em qualquer canal
        private final int max;
        private double sum, seen; private int count; private long in;
        Mono(int guess, int max) { this.max = max; out = new short[Math.max(RATE, Math.min(guess, max))]; }
        void add(short[] pcm, int len, int channels, int rate) throws Refused {
            for (int i = 0; i + channels <= len; i += channels) {
                int s = 0;
                for (int c = 0; c < channels; c++) { s += pcm[i + c]; peak = Math.max(peak, Math.abs((int) pcm[i + c])); }
                sum += (double) s / channels; count++; in++;
                for (seen += RATE; seen >= rate; seen -= rate) {
                    if (n == max) throw new Refused("A música passa de " + max / RATE / 60 + " minutos.");
                    if (n == out.length) out = Arrays.copyOf(out, Math.min(max, n + n / 2));
                    if (count > 0) last = (short) Math.round(sum / count);
                    out[n++] = last;
                    sum = count = 0;
                }
            }
        }
        private short last;
    }

    private int n;
    private double[] sum, wide, high, flux, hit;
    private float[] low;
    private double[] ms;
    private Transcriber() { }
    /** Só a grade de batidas, para as contas do editor (Edit). */
    Transcriber(double[] beats) { ms = beats; }

    /* ---------------------------------------------- som */

    private void spectrum(short[] pcm, int len, Library.Progress p) throws Refused {
        n = (len + WIN / 2) / HOP;
        sum = new double[n]; wide = new double[n]; high = new double[n]; flux = new double[n]; low = new float[n * BINS];
        double[] win = new double[WIN], co = new double[WIN / 2], si = new double[WIN / 2];
        int[] rev = new int[WIN];
        for (int i = 0; i < WIN; i++) { win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (WIN - 1)); rev[i] = rev[i >> 1] >> 1 | ((i & 1) != 0 ? WIN / 2 : 0); }
        for (int i = 0; i < WIN / 2; i++) { co[i] = Math.cos(2 * Math.PI * i / WIN); si[i] = -Math.sin(2 * Math.PI * i / WIN); }
        double peak = 1e-9;
        for (int i = 0; i < len; i++) peak = Math.max(peak, Math.abs((int) pcm[i]));
        double[] re = new double[WIN], im = new double[WIN], mag = new double[WIN / 2 + 1], old = new double[190];
        int B = EDGES.length - 1;
        double[] now = new double[B];
        double[][] was = new double[2][B];                  // faixas dos dois quadros anteriores
        for (int t = 0; t < n; t += 2) {                    // dois quadros por transformada: um na parte real, outro na imaginária
            for (int i = 0; i < WIN; i++) {
                int a = t * HOP - WIN / 2 + i, b = a + HOP, r = rev[i];
                re[r] = a >= 0 && a < len ? pcm[a] / peak * win[i] : 0;
                im[r] = b >= 0 && b < len ? pcm[b] / peak * win[i] : 0;
            }
            for (int size = 2; size <= WIN; size *= 2) {
                int half = size / 2, by = WIN / size;
                for (int s = 0; s < WIN; s += size) for (int k = 0; k < half; k++) {
                    int x = s + k, q = x + half;
                    double wr = co[k * by], wi = si[k * by], xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr;
                    re[q] = re[x] - xr; im[q] = im[x] - xi; re[x] += xr; im[x] += xi;
                }
            }
            for (int f = 0; f < 2 && t + f < n; f++) {
                int at = t + f;
                double all = 0, up = 0, rise = 0, top = 0;
                for (int k = 0; k <= WIN / 2; k++) {
                    int j = (WIN - k) % WIN;
                    double a = f == 1 ? im[k] + im[j] : re[k] + re[j], b = f == 1 ? re[j] - re[k] : im[k] - im[j], m = Math.sqrt(a * a + b * b) / 2;
                    mag[k] = m;
                    all += m;
                    if (k >= 190) top += m;
                    if (k >= 4 && k < 190) { double l = Math.log(1 + m * 10); if (at > 0) up += Math.max(0, l - old[k]); old[k] = l; }
                }
                for (int k = 0; k < BINS; k++) low[at * BINS + k] = (float) mag[k + LO];
                double[] w = was[at & 1];                   // o de dois quadros atrás; a faixa vizinha entra por causa do vibrato
                for (int b = 0; b < B; b++) {
                    double x = 0;
                    for (int k = EDGES[b]; k < EDGES[b + 1]; k++) x += mag[k];
                    now[b] = Math.log(1 + x * 10);
                    rise += Math.max(0, now[b] - Math.max(w[b], Math.max(b > 0 ? w[b - 1] : 0, b + 1 < B ? w[b + 1] : 0)));
                }
                System.arraycopy(now, 0, w, 0, B);
                sum[at] = all; high[at] = top; flux[at] = up; wide[at] = at > 1 ? rise : 0;
            }
            if (t % 512 == 0 && !p.at(0.9f * t / n)) throw new Refused("cancelada");
        }
    }

    private static double[] smooth(double[] v, int w) {
        w = Math.min(w, v.length);
        double[] out = new double[v.length], acc = new double[v.length + 1];
        int left = w >> 1;
        for (int i = 0; i < v.length; i++) acc[i + 1] = acc[i] + v[i];
        for (int i = 0; i < v.length; i++) out[i] = (acc[Math.min(v.length, i - left + w)] - acc[Math.max(0, i - left)]) / w;
        return out;
    }
    private static double percentile(double[] v, double p) {
        double[] s = v.clone();
        Arrays.sort(s);
        double at = (s.length - 1) * p / 100;
        int i = (int) at;
        return s[i] + (s[Math.min(s.length - 1, i + 1)] - s[i]) * (at - i);
    }

    private double[] even(double[] v) {                     // alisa e tira o volume da música da conta
        v = smooth(v, 3);
        double top = 0;
        for (double x : v) top = Math.max(top, x);
        double[] wide = smooth(v, (int) (FPS * 8));
        for (int i = 0; i < n; i++) v[i] /= wide[i] + 1e-3 * top + 1e-9;
        return v;
    }
    private List<Integer> tops(double[] f, double[] near, double least) {
        double[] floor = smooth(f, 25);
        List<Integer> out = new ArrayList<>();
        for (int t = 0; t < n; t++) {
            if (still[t] || !(sum[t] > Math.max(0.03 * near[t], least) && f[t] > floor[t] * 1.25 + 0.25)) continue;     // silêncio se mede pelo volume do trecho
            boolean best = true;
            for (int k = Math.max(0, t - 4); k <= Math.min(n - 1, t + 4); k++) if (f[k] > f[t]) best = false;
            if (best) out.add(t);
        }
        return out;
    }
    /** Frequência por frequência (flux) ouve a nota delicada, mas ensurdece quando o som enche. Somado em faixas (wide), o chiado
     *  e a base sustentada se anulam, e aparecem os ataques que faltavam. */
    /** Trechos em que nada novo começa: acorde parado ou sumindo. Compara os 140 ms depois com os 140 ms antes; sem isto, o
     *  tremor do próprio acorde vira nota, porque even() se ajusta ao trecho. */
    private boolean[] held() {
        final int w = 12;
        double[] was = new double[BINS], now = new double[BINS];
        boolean[] out = new boolean[n];
        int from = 0, a = -1, b = -1;
        for (int t = 0; t <= n; t++) {
            double up = 0, all = 0;
            if (t < n) for (int k = 0; k < BINS; k++) {
                if (t < n - w) now[k] += low[(t + w) * BINS + k];
                now[k] = Math.max(0, now[k] - low[t * BINS + k]);
                if (t > 0) was[k] += low[(t - 1) * BINS + k];
                if (t > w) was[k] = Math.max(0, was[k] - low[(t - w - 1) * BINS + k]);
                up += Math.max(0, now[k] - was[k]);
                all += now[k];
            }
            if (t < n && up < STILL * all + 1e-6) continue;
            if (t - from >= FPS * HOLD) {
                if (a < 0 || from - b >= FPS) a = from;     // um solavanco no meio não divide o trecho
                b = t;
                Arrays.fill(out, a, b, true);
            }
            from = t + 1;
        }
        return out;
    }

    private boolean[] still;
    private List<Integer> onsets() {
        still = held();
        flux = even(flux);
        wide = even(wide);
        hit = new double[n];
        for (int i = 0; i < n; i++) hit[i] = flux[i] + wide[i];
        double[] near = smooth(sum, (int) (FPS * 8));
        double least = 0.004 * percentile(sum, 95);
        List<Integer> peaks = tops(flux, near, least);
        boolean[] has = new boolean[n + 11];
        for (int t : peaks) Arrays.fill(has, t, t + 11, true);     // cinco quadros para cada lado
        for (int t : tops(wide, near, least)) if (!has[t + 5]) peaks.add(t);
        Collections.sort(peaks);
        return peaks;
    }

    /* ---------------------------------------------- andamento */

    private double ac(double[] f, int lag) {
        if (lag >= n) return 0;
        double s = 0;
        for (int i = 0; i + lag < n; i++) s += f[i] * f[i + lag];
        return s / (n - lag);
    }
    private double[] findBeats() {
        double[] f = new double[n];
        double mean = 0, period = 0, top = Double.NEGATIVE_INFINITY;
        for (double x : flux) mean += x / n;
        for (int i = 0; i < n; i++) f[i] = flux[i] - mean;
        for (int lag = (int) (FPS * 60 / 200); lag <= (int) FPS; lag++) {
            double e = Math.log(lag / (FPS / 2)) / Math.log(2) / 0.7, v = (ac(f, lag) + ac(f, lag * 2) / 2 + ac(f, lag * 4) / 4) * Math.exp(-0.5 * e * e);
            if (v > top) { top = v; period = lag; }
        }
        if (FPS * 60 / period < 95) period /= 2;            // balada ou meio tempo: a colcheia vira batida
        int lo = (int) (period * 0.75), hi = (int) (period * 1.33);
        double[] cost = new double[hi - lo + 1], score = new double[n];
        for (int d = lo; d <= hi; d++) { double l = Math.log(d / period); cost[d - lo] = -600 * l * l; }
        int[] back = new int[n];
        Arrays.fill(back, -1);
        for (int t = 0; t < n; t++) {
            score[t] = flux[t];
            if (t <= hi) continue;
            int k = 0;
            double best = Double.NEGATIVE_INFINITY;
            for (int i = 0; i < cost.length; i++) { double c = score[t - lo - i] + cost[i]; if (c > best) { best = c; k = i; } }
            score[t] += best;
            back[t] = t - lo - k;
        }
        int t = n - hi;
        for (int i = n - hi; i < n; i++) if (score[i] > score[t]) t = i;
        List<Integer> b = new ArrayList<>();
        for (; t >= 0; t = back[t]) b.add(t);
        Collections.reverse(b);
        double[] out = new double[b.size()];
        for (int i = 0; i < out.length; i++) {              // refine: tira o tremor de um quadro sem perder a variação real
            if (out.length < 17) { out[i] = b.get(i); continue; }
            double m = 0, x = 0, y = 0, xx = 0, xy = 0;
            for (int j = Math.max(0, i - 8); j <= Math.min(out.length - 1, i + 8); j++) { int d = j - i; m++; x += d; y += b.get(j); xx += d * d; xy += (double) d * b.get(j); }
            out[i] = (y * xx - x * xy) / (m * xx - x * x);
        }
        return out;
    }

    private void grid(double[] b) {                         // instante de cada batida em ms; a primeira fica no zero
        double[] gaps = new double[b.length - 1];
        for (int i = 0; i < gaps.length; i++) gaps[i] = b[i + 1] - b[i];
        double per = percentile(gaps, 50);
        List<Double> all = new ArrayList<>();
        for (double x = b[0] - per; x > -per / 2; x -= per) all.add(0, x);
        for (double x : b) all.add(x);
        int extra = Math.max(0, all.get(0) * 1000 / FPS) > 1 ? 1 : 0;
        ms = new double[all.size() + extra];
        for (int i = 0; i < all.size(); i++) ms[i + extra] = Math.max(0, all.get(i) * 1000 / FPS);
    }
    double timeAt(double tick) {
        int i = (int) (tick / RES), last = ms.length - 1;
        return i >= last ? ms[last] + (tick - last * RES) * 500.0 / RES : ms[i] + (ms[i + 1] - ms[i]) * (tick / RES - i);
    }
    double tickAt(double x) {
        if (x >= ms[ms.length - 1]) return (ms.length - 1) * RES;
        int a = 0, b = ms.length - 1;
        while (b - a > 1) { int m = a + b >> 1; if (ms[m] <= x) a = m; else b = m; }
        return ms[b] > ms[a] ? (a + Math.max(0, x - ms[a]) / (ms[b] - ms[a])) * RES : a * RES;
    }

    /* ---------------------------------------------- notas: {tick, duração, máscara de 5 trilhas} */

    private double mean(int a, int b, int k) { double x = 0; for (int i = a; i < b; i++) x += low[i * BINS + k]; return x / (b - a); }
    /** O que surgiu no ataque: peso de cada parcial e, no fim, o som que sobra e que parte ele é. Nota continua soando 100 ms
     *  depois; batida de bateria some logo e espalha chiado pelos agudos. A nota que cai junto com a batida fica. */
    private double[] attack(int t) {
        double[] w = new double[BINS + 2];
        int a = Math.max(0, t - 4), b = Math.max(1, t - 1), c = t + 6 < n ? t + 1 : t, d = t + 6 < n ? t + 6 : t + 1, e = t + 13 < n ? t + 6 : c, f = t + 13 < n ? t + 13 : d;
        double all = 0, kept = 0;
        for (int k = 0; k < BINS; k++) {
            double old = mean(a, b, k), x = Math.max(0, mean(c, d, k) - old);
            w[k] = x * x;
            all += x;
            kept += Math.min(x, Math.max(0, mean(e, f, k) - old));
        }
        w[BINS] = kept;
        w[BINS + 1] = kept / (all + Math.max(0, mean(high, c, d) - mean(high, a, b)) + 1e-9);
        return w;
    }
    private static boolean note(int[] fr, double[][] born, int i) {
        double[] near = new double[fr.length];
        int c = 0;
        for (int j = 0; j < fr.length; j++) if (Math.abs(fr[j] - fr[i]) <= NEAR) near[c++] = born[j][BINS];
        return born[i][BINS + 1] > TONE && born[i][BINS] > LEFT * percentile(Arrays.copyOf(near, c), 50);
    }
    private static List<Integer> notesOnly(int[] at, int[] fr, double[][] born) {     // tira a bateria; acima de dois tempos vazios voltam as notas fracas; a batida, só na cabeça do tempo e acima de um compasso
        List<Integer> keep = new ArrayList<>();
        int last = at.length - 1;
        for (int i = 0; i <= last; i++) if (note(fr, born, i)) keep.add(i);
        for (int room = 2; room <= 4; room += 2) {
            List<Integer> out = new ArrayList<>();
            int a = -1;
            keep.add(at.length);
            for (int b : keep) {
                if (at[Math.min(b, last)] - at[Math.max(a, 0)] > RES * room) for (int i = a + 1; i < b; i++) if (room == 2 ? born[i][BINS + 1] > TONE : at[i] % RES == 0) out.add(i);
                if (b <= last) out.add(b);
                a = b;
            }
            keep = out;
        }
        if (keep.size() < 8) { keep.clear(); for (int i = 0; i <= last; i++) keep.add(i); }     // só percussão: melhor a batida do que nada
        return keep;
    }
    /** Quantas notas juntas em cada ataque: 3 nos fortes e cheios, 4 nos mais fortes da cabeça do compasso, 5 no fecho; zero é a
     *  regra comum. Depois de 4 compassos, no máximo uma por compasso. */
    private int[] bigChords(int[] at, double[] force, double[][] born) {
        double[] spread = new double[at.length];
        for (int i = 0; i < at.length; i++) { double a = 0, b = 0; for (int k = 0; k < BINS; k++) { double x = born[i][k]; a += x; b += x * x; } spread[i] = a * a / (b + 1e-12); }
        double third = percentile(force, 90), fourth = percentile(force, 97), half = percentile(force, 50), wide = percentile(spread, 50);
        int[] out = new int[at.length];
        int was = 0;
        for (int i = 0; i < at.length; i++) {
            int q = at[i];
            boolean last = i == at.length - 1, free = q >= RES * 16 && q - was >= RES * 4;
            if (last && force[i] >= half) out[i] = 5;
            else if (free && q % RES == 0 && spread[i] > wide && force[i] > third) { out[i] = force[i] > fourth && q % (RES * 4) == 0 ? 4 : 3; was = q; }
        }
        return out;
    }
    private static double pitch(double[] w) {               // altura (log2 Hz)
        double s = 0, all = 0;
        for (int k = 0; k < BINS; k++) { s += Math.log((k + LO) * (double) RATE / WIN) / Math.log(2) * w[k]; all += w[k]; }
        return all > 0 ? s / all : 8;
    }
    private static double mean(double[] v, int a, int b) { double x = 0; for (int i = a; i < b; i++) x += v[i]; return x / (b - a); }
    private int ring(double[] w, int a, int end) {          // quadros em que as parciais do ataque continuam soando: o resto da banda não segura a nota
        double[] own = new double[Math.max(0, end - a)];
        for (int i = 0; i < own.length; i++) for (int k = 0; k < BINS; k++) own[i] += low[(a + i) * BINS + k] * w[k];
        double first = mean(own, 0, Math.min(3, own.length));
        int i = 0;
        while (i < own.length && mean(own, Math.max(0, i - 2), Math.min(own.length, i + 3)) >= 0.45 * first) i++;
        return i;
    }

    private int[][] expert(List<Integer> peaks) {
        TreeMap<Integer, Integer> best = new TreeMap<>();   // ataques -> semicolcheias; na mesma casa fica o mais forte
        for (int p : peaks) {
            int q = (int) Math.round(tickAt(p * 1000 / FPS) / 48) * 48;
            if (q >= RES && (!best.containsKey(q) || hit[p] > hit[best.get(q)])) best.put(q, p);
        }
        int size = best.size(), c = 0;
        if (size < 8) return null;
        int[] all = new int[size], when = new int[size];
        double[][] sounds = new double[size][];
        for (java.util.Map.Entry<Integer, Integer> e : best.entrySet()) { all[c] = e.getKey(); when[c] = e.getValue(); sounds[c++] = attack(e.getValue()); }
        List<Integer> keep = notesOnly(all, when, sounds);
        size = keep.size();
        int[] at = new int[size], fr = new int[size];
        double[] alt = new double[size], force = new double[size];
        double[][] born = new double[size][];
        for (int i = 0; i < size; i++) { at[i] = all[keep.get(i)]; fr[i] = best.get(at[i]); born[i] = sounds[keep.get(i)]; alt[i] = pitch(born[i]); force[i] = hit[fr[i]]; }
        double strong = percentile(force, 78);
        int[] big = bigChords(at, force, born);
        boolean[] near = new boolean[size];                 // 300 ms livres em volta da combinação: é o tempo de armar a mão
        for (int i = 0; i < size; i++) for (int j = Math.max(0, i - 4); j < Math.min(size, i + 5); j++) near[i] |= big[i] == 0 && big[j] > 0 && Math.abs(timeAt(at[j]) - timeAt(at[i])) < 300;
        int left = 0;
        for (int i = 0; i < size; i++) if (!near[i]) { at[left] = at[i]; fr[left] = fr[i]; alt[left] = alt[i]; force[left] = force[i]; born[left] = born[i]; big[left++] = big[i]; }
        size = left;
        int[][] out = new int[size][];
        int from = 0, to = 0;
        for (int i = 0; i < size; i++) {
            int q = at[i], bar = q / (RES * 4);
            while (at[from] / (RES * 4) < bar - 2) from++;
            while (to < size && at[to] / (RES * 4) <= bar + 2) to++;
            int below = 0;                                  // posição na altura do trecho: quanto mais agudo, mais à direita
            for (int j = from; j < to; j++) if (alt[j] < alt[i]) below++;
            int lane = Math.min(4, below * 5 / (to - from)), len = 0;
            boolean alone = still[Math.min(n - 1, fr[i] + 24)];
            int gap = (i + 1 < size ? at[i + 1] : q + RES * (alone ? 16 : 2)) - q;
            if (gap >= RES) {                               // sustenta enquanto a própria nota soa, no máximo um compasso; sozinha, quatro
                int span = Math.min(gap, RES * (alone ? 16 : 4)), end = Math.min(n - 1, (int) (timeAt(q + span) * FPS / 1000));
                len = (int) Math.floor((double) span * ring(born[i], fr[i] + 3, end) / Math.max(1, end - fr[i]) / 24) * 24 - 24;
                if (len < RES / 2) len = 0;
            }
            out[i] = new int[] {q, len, big[i] > 0 ? (1 << big[i]) - 1 << Math.min(lane, 5 - big[i]) : 1 << lane | (force[i] > strong && q % RES == 0 ? 1 << (lane + 2 < 5 ? lane + 2 : lane - 2) : 0)};
        }
        return out;
    }

    /* ---------------------------------------------- dificuldades (chart_reducer.py) */

    private int gapAt(int tick, int minMs) {
        for (int g : new int[] {48, 96, 192, 384}) if (timeAt(tick + g) - timeAt(tick) >= minMs) return g;
        return 768;
    }
    private int[][] reduce(int[][] expert, int minMs, int width, int chord) {
        int tol = RES / 12, last = -1;
        List<int[]> kept = new ArrayList<>();
        for (int i = 0; i < expert.length; i++) {
            int t = expert[i][0], gap = gapAt(t, minMs), rest = t % gap;
            if (last >= 0 && t - last < gap - tol) continue;
            boolean soon = false;                           // a da cabeça do tempo vem logo
            if (Math.min(rest, gap - rest) > tol) for (int j = i + 1; j < Math.min(expert.length, i + 9); j++) soon |= expert[j][0] % gap <= tol && expert[j][0] - t < gap - tol;
            if (soon) continue;
            kept.add(expert[i]);
            last = t;
        }
        int[] masks = new int[kept.size()];
        for (int i = 0; i < masks.length; i++) masks[i] = kept.get(i)[2];
        int big = -RES * 16;
        for (int i = 0; i < masks.length; i++) if (chord > 2 && Integer.bitCount(masks[i]) > 2) {      // no Difícil, combinação de 3 é rara: uma a cada 4 compassos, e a do fecho
            if (kept.get(i)[0] - big >= RES * 16 || i == masks.length - 1) big = kept.get(i)[0];
            else masks[i] = Integer.lowestOneBit(masks[i]) | Integer.highestOneBit(masks[i]);
        }
        masks = squeeze(masks, width, chord);
        int[][] out = new int[masks.length][];
        for (int i = 0; i < out.length; i++) {
            int[] k = kept.get(i);
            out[i] = new int[] {k[0], i + 1 < out.length ? Math.min(k[1], Math.max(0, kept.get(i + 1)[0] - k[0] - RES / 8)) : k[1], masks[i]};
        }
        return out;
    }

    /** Fácil, Médio e Difícil a partir do Expert. */
    int[][][] easier(int[][] e) { return new int[][][] {reduce(e, 650, 3, 1), reduce(e, 340, 4, 2), reduce(e, 170, 5, 3)}; }

    private static int[] squeeze(int[] masks, int width, int chord) {       // menos trilhas com o mesmo desenho da melodia
        int[] out = new int[masks.length];
        int was = -1, now = -1;                             // trilha da nota simples anterior; -1 se era acorde
        for (int i = 0; i < out.length; i++) {
            if (chord > 2 && Integer.bitCount(masks[i]) > 2) {      // combinação grande: seguidas, quantas couberem
                int c = Math.min(Integer.bitCount(masks[i]), Math.min(chord, width));
                out[i] = (1 << c) - 1 << Math.min(Integer.numberOfTrailingZeros(masks[i]), width - c);
                was = now = -1;
                continue;
            }
            int a = Integer.numberOfTrailingZeros(masks[i]), b = 31 - Integer.numberOfLeadingZeros(masks[i]);
            boolean one = chord == 1 || a == b;
            int x = (a * (width - 1) * 2 + 4) / 8, y = (b * (width - 1) * 2 + 4) / 8;
            if (!one && x == y) { if (y > 0) x--; else y++; }
            if (one && was >= 0 && a != was && x == now) { int up = a > was ? 1 : -1; x = x + up >= 0 && x + up < width ? x + up : x - up; }
            out[i] = one ? 1 << x : 1 << x | 1 << y;
            was = one ? a : -1; now = one ? x : -1;
        }
        return out;
    }

    private static boolean close(int[][] v, int j, int step) { return j >= 0 && j < v.length && Math.abs(v[j][0] - v[j - step][0]) <= RES; }
    private static int six(int[][] v, int i) {              // o laranja sobe para a roxa, e o azul vizinho dele para o laranja
        int mask = v[i][2], near = mask >> 4 & 1;
        for (int step = -1; step < 2; step += 2) {
            int j = i + step;
            while (close(v, j, step) && v[j][2] == mask) j += step;
            if (close(v, j, step)) near |= v[j][2] >> 4 & 1;
        }
        return mask & 7 | ((mask & 8) != 0 ? near != 0 ? 16 : 8 : 0) | ((mask & 16) != 0 ? 32 : 0);
    }

    /* ---------------------------------------------- resultado no formato de shared/README.md */

    /** pcm: mono a 22050 Hz. lead: silêncio antes da música, em ms. */
    static JSONObject run(short[] pcm, int len, int lead, Library.Progress p) throws Refused, JSONException {
        if (len < RATE * 15) throw new Refused("A música precisa ter pelo menos 15 segundos.");
        Transcriber x = new Transcriber();
        x.spectrum(pcm, len, p);
        List<Integer> peaks = x.onsets();
        int[][] e = null;
        if (peaks.size() >= 8) { x.grid(x.findBeats()); e = x.expert(peaks); }
        if (e == null) throw new Refused("Não achei batidas nesta gravação.");
        if (!p.at(0.97f)) throw new Refused("cancelada");
        int[][][] sets = Arrays.copyOf(x.easier(e), 4);
        sets[3] = e;
        return x.result(sets, lead, pcm, len);
    }

    /** Uma dificuldade, de {tick, duração, máscara de 5 trilhas} para as linhas do arquivo. last: tick da última nota da música. */
    JSONArray rows(int[][] set, int last, int lead) {
        int[] five = new int[set.length];
        for (int i = 0; i < five.length; i++) five[i] = set[i][2];
        int[] two = squeeze(five, 2, 2), four = squeeze(five, 4, 5);
        JSONArray d = new JSONArray();
        for (int i = 0; i < set.length; i++) {
            int t = set[i][0], m = five[i], fl = 0;         // 1 HO-PO; 2 e 4 frase de Star Power: 2 compassos a cada 12
            if (i > 0 && t - set[i - 1][0] <= 65 && m != five[i - 1] && (m & m - 1) == 0) fl = 1;
            if (t >= RES * 32) {
                int p = (t - RES * 32) / (RES * 48) * RES * 48 + RES * 32;
                if (p < last - RES * 8 && t < p + RES * 8) fl |= i + 1 == set.length || set[i + 1][0] >= p + RES * 8 ? 6 : 2;
            }
            long a = Math.round(timeAt(t)) + lead, dur = set[i][1] > 0 ? Math.round(timeAt(t + set[i][1])) + lead - a : 0;
            d.put(new JSONArray().put(a).put(dur >= 120 ? dur : 0).put(fl).put(two[i]).put(four[i]).put(five[i]).put(six(set, i)));
        }
        return d;
    }

    private JSONObject result(int[][][] sets, int lead, short[] pcm, int len) throws JSONException {
        int last = sets[3][sets[3].length - 1][0], end = 0;
        JSONArray notes = new JSONArray(), beats = new JSONArray(), bars = new JSONArray();
        for (int[][] set : sets) {
            notes.put(rows(set, last, lead));
            for (int[] n : set) end = Math.max(end, n[0] + n[1]);
        }
        for (int t = 0, i = 0; t <= end + RES * 8; t += RES, i++) { beats.put(Math.round(timeAt(t)) + lead); if (i % 4 == 0) bars.put(i); }
        double[] own = new double[beats.length()];
        for (int i = 0; i < own.length; i++) own[i] = beats.getLong(i) - lead;
        String[] names = Harmony.run(pcm, len, own);
        JSONArray chords = new JSONArray();                 // só as trocas
        String was = "";
        for (int i = 0; i < names.length; i++) if (!names[i].isEmpty() && !names[i].equals(was)) chords.put(new JSONArray().put(beats.getLong(i)).put(was = names[i]));
        return new JSONObject().put("v", 1).put("beats", beats).put("bars", bars).put("solos", new JSONArray()).put("notes", notes).put("chords", chords);
    }
}
