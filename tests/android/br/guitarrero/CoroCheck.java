package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import org.json.JSONArray;
import org.json.JSONObject;

/** A segunda voz (Coro.java) contra as contas da web, gravadas por tests/coro_test.mjs, e a soma dela com a gravação. */
final class CoroCheck {
    private static double[] voice(double note, double sec, double rate) {
        double[] y = new double[(int) (sec * rate)];
        double p = 0, tau = 2 * Math.PI;
        for (int i = 0; i < y.length; i++) {
            double t = i / rate, f = 440 * Math.pow(2, (note + 0.35 * Math.sin(tau * 5.4 * t) - 69) / 12), s = 0;
            p += f / rate;
            for (int h = 1; h * f < 5000; h++) s += Math.sin(tau * h * p + h) / h * (0.3 + Math.exp(-Math.pow((h * f - 600) / 300, 2)) + 0.7 * Math.exp(-Math.pow((h * f - 1500) / 400, 2)));
            y[i] = 0.15 * s * Math.min(1, t / 0.03);
        }
        return y;
    }
    private static String second(JSONArray tune, int up, Chords c) throws Exception {
        int[][] m = new int[tune.length()][];
        for (int i = 0; i < m.length; i++) { JSONArray n = tune.getJSONArray(i); m[i] = new int[] {n.getInt(0), n.getInt(1), n.getInt(2) == 0 ? 0 : n.getInt(2) + up}; }
        return new JSONArray(Coro.second(m, c)).toString();
    }
    static void run(File script) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        JSONArray l = o.getJSONArray("chords"), tune = o.getJSONArray("tune"), runs = o.getJSONArray("runs");
        int[] ms = new int[l.length()]; String[] name = new String[ms.length];
        for (int i = 0; i < ms.length; i++) { ms[i] = l.getJSONArray(i).getInt(0); name[i] = l.getJSONArray(i).getString(1); }
        Chords c = new Chords(ms, name);
        Check.must(second(tune, 0, c).equals(o.getJSONArray("second").toString()) && second(tune, 12, c).equals(o.getJSONArray("high").toString()) && second(tune, 0, Chords.NONE).equals(o.getJSONArray("free").toString()), "as notas da segunda voz: " + second(tune, 0, c));
        int rate = o.getInt("rate");
        for (int r = 0; r < runs.length(); r++) {
            JSONObject q = runs.getJSONObject(r);
            double[] x = voice(q.getInt("note"), 2.2, rate);
            Coro.Choir h = new Coro.Choir(rate);
            double sum = 0;
            for (int i = 0; i < x.length; i++) {
                if (i == rate / 2) h.set(q.getInt("semi"));
                if (i == rate * 3 / 2) h.set(0);
                sum += Math.abs(h.step(x[i]));
                if (i % 2400 == 2399) { double want = q.getJSONArray("sum").getDouble(i / 2400); Check.must(Math.abs(sum - want) < 1e-4, "a segunda voz, " + q.getInt("semi") + " a partir de " + q.getInt("note") + ", soa diferente da web em " + i + ": " + sum + " x " + want); sum = 0; }
            }
        }
        // Na soma: calada, sai a gravação; cantando, entra a segunda voz e nada da primeira a mais
        Blend.Tape mix = new Blend.Tape(), stem = new Blend.Tape();
        short[] a = new short[4 * rate * 2], b = new short[4 * rate];
        for (int i = 0; i < b.length; i++) { b[i] = (short) (6000 * Math.sin(2 * Math.PI * 220 * i / rate)); a[i * 2] = a[i * 2 + 1] = b[i]; }
        mix.add(a, a.length, 2, rate); stem.add(b, b.length, 1, rate); mix.finish(); stem.finish();
        Blend d = new Blend(mix, stem, new Lift(null, 0, 1, true));
        d.missed(true); d.gesture(1, 1); d.sway(true, 1);      // nada disto vale para quem canta
        short[] out = new short[2048];
        double[] far = new double[4];
        for (int i = 0, n; (n = d.read(out, 1024)) > 0; i += n) {
            if (i / rate == 1) d.choir(4); if (i / rate == 2) d.choir(0);
            for (int k = 0; k < n; k++) far[Math.min(3, (i + k) / rate)] = Math.max(far[Math.min(3, (i + k) / rate)], Math.abs(out[k * 2] - a[(i + k) * 2]));
        }
        Check.must(far[0] <= 1 && far[1] > 3500 && far[1] < 5200 && far[3] <= 1, "a soma da segunda voz: " + far[0] + " " + far[1] + " " + far[3]);
        System.out.println("  ok   segunda voz: " + runs.length() + " vozes e as notas iguais às da web; calada, a gravação sai inteira");
    }
}
