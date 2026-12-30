package br.guitarrero;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** A pedaleira (#202): pedais em série no som do instrumento, na nota longa segurada. Um pedal é só dado (shared/pedais.json): uma lista de blocos daqui, com os
 *  números de cada um. Igual a web/js/pedal.js, amostra por amostra, conferido por tests/pedal_test.mjs. Quem toca é Blend. */
final class Pedal {
    private static final double TAU = 2 * Math.PI, IN = 0.015, HAND = 0.025, LEVEL = 0.25, LONGEST = 0.5;       // segundos: entrar e sair; o balanço; a medida do volume; o maior atraso
    private static final int EVERY = 16;                    // de quantas em quantas amostras se refazem as contas caras

    /** O balanço e a oscilação de agora; turn: é hora de refazer as contas caras. */
    private static final class Hand { double bend, wave; boolean turn = true; }

    /** Um número do pedal: fixo, ou [base, balanço, balanço para qualquer lado, oscilação]. Em hz, os três últimos são oitavas. */
    private static final class Num {
        final double at, bend, any, wave;
        Num(JSONObject b, String key, double or) {
            JSONArray l = b.optJSONArray(key);
            at = l == null ? b.optDouble(key, or) : l.optDouble(0, or);
            bend = l == null ? 0 : l.optDouble(1, 0); any = l == null ? 0 : l.optDouble(2, 0); wave = l == null ? 0 : l.optDouble(3, 0);
        }
        double line(Hand c) { return at + bend * c.bend + any * Math.abs(c.bend) + wave * c.wave; }
        double pitch(Hand c) { return at * Math.pow(2, bend * c.bend + any * Math.abs(c.bend) + wave * c.wave); }
    }
    private static double clamp(double x, double a, double b) { return x < a ? a : x > b ? b : x; }

    /** Um bloco de som. */
    private abstract static class Op {
        double p, step; Num wet, mix; boolean own;
        abstract double run(double x, Hand c);
    }
    private static Op make(JSONObject b, double rate) {
        switch (b.optString("op")) {
            case "drive": return new Drive(b, rate);
            case "filter": return new Filter(b, rate);
            case "delay": return new Delay(b, rate);
            case "tremolo": return new Tremolo(b);
            case "phase": return new Phase(b, rate);
            case "ring": return new Ring(b, rate);
            case "crush": return new Crush(b, rate);
            case "octave": return new Octave(b, rate);
            default: return null;
        }
    }
    /** Os blocos existem todos: pedal com outro, de um jogo mais novo, não entra na pedaleira. */
    static boolean known(JSONArray chain) {
        for (int i = 0; chain != null && i < chain.length(); i++) if (chain.optJSONObject(i) == null || make(chain.optJSONObject(i), 8000) == null) return false;
        return chain != null && chain.length() > 0;
    }

    /** Distorção: gain, bias (o quanto um lado da onda sofre mais) e tone (hz em que o agudo some). */
    private static final class Drive extends Op {
        final double rate, slow; final Num gain, bias, tone;
        double g, d, k, mean, a, z;
        Drive(JSONObject b, double rate) { this.rate = rate; gain = new Num(b, "gain", 10); bias = new Num(b, "bias", 0); tone = new Num(b, "tone", 6000); slow = 1 - Math.exp(-1 / (0.008 * rate)); }
        @Override double run(double x, Hand c) {
            if (c.turn) { g = gain.line(c); d = bias.line(c); k = 1 - Math.exp(-TAU * clamp(tone.pitch(c), 40, rate * 0.4) / rate); }
            double m = Math.abs(x); mean += (m - mean) * slow;
            a += (Math.tanh((x + d * (m - mean)) * g) - a) * k; z += (a - z) * k;
            return z;
        }
    }
    /** Filtro: mode low, band ou high, hz e q. */
    private static final class Filter extends Op {
        final double rate; final Num hz, q; final String mode;
        double g, r, h, s1, s2;
        Filter(JSONObject b, double rate) { this.rate = rate; hz = new Num(b, "hz", 1000); q = new Num(b, "q", 0.7); mode = b.optString("mode", "low").intern(); }
        @Override double run(double x, Hand c) {
            if (c.turn) { g = Math.tan(Math.PI * clamp(hz.pitch(c), 30, rate * 0.4) / rate); r = 1 / clamp(q.line(c), 0.3, 12); h = 1 / (1 + g * (g + r)); }
            double v1 = h * (s1 + g * (x - s2)), v2 = s2 + g * v1;
            s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
            return mode.equals("low") ? v2 : mode.equals("band") ? v1 * r : x - r * v1 - v2;
        }
    }
    /** Atraso: ms e back (quanto volta). Curto e balançando é roda; curto e oscilando, coro ou flanger; comprido, eco. */
    private static final class Delay extends Op {
        final double rate; final Num ms, back; final int size; final double[] ring;
        int at;
        Delay(JSONObject b, double rate) { this.rate = rate; ms = new Num(b, "ms", 10); back = new Num(b, "back", 0); size = (int) Math.ceil(LONGEST * rate) + 4; ring = new double[size]; }
        @Override double run(double x, Hand c) {
            double d = clamp(ms.line(c) * rate / 1000, 1, size - 3), p = at - d + size;
            int k = (int) Math.floor(p);
            double f = p - k, A = ring[(k + size - 1) % size], B = ring[k % size], C = ring[(k + 1) % size], D = d < 2 ? C : ring[(k + 2) % size];
            double y = B + f * ((C - A) / 2 + f * (A - 2.5 * B + 2 * C - D / 2 + f * ((D - A) / 2 + 1.5 * (B - C))));
            ring[at] = x + y * clamp(back.line(c), 0, 0.85); at = (at + 1) % size;
            return y;
        }
    }
    /** Tremolo: o volume cai até depth, no passo de lfo. */
    private static final class Tremolo extends Op {
        final Num depth;
        Tremolo(JSONObject b) { depth = new Num(b, "depth", 0.5); }
        @Override double run(double x, Hand c) { return x * (1 - clamp(depth.line(c), 0, 1) * (0.5 + 0.5 * c.wave)); }
    }
    /** Fase: quatro filtros que só atrasam, em volta de hz. */
    private static final class Phase extends Op {
        final double rate; final Num hz, back; final double[] s = new double[4];
        double a, last;
        Phase(JSONObject b, double rate) { this.rate = rate; hz = new Num(b, "hz", 800); back = new Num(b, "back", 0); }
        @Override double run(double x, Hand c) {
            if (c.turn) { double t = Math.tan(Math.PI * clamp(hz.pitch(c), 30, rate * 0.4) / rate); a = (t - 1) / (t + 1); }
            double y = x + last * clamp(back.line(c), 0, 0.8);
            for (int i = 0; i < 4; i++) { double o = a * y + s[i]; s[i] = y - a * o; y = o; }
            return last = y;
        }
    }
    /** Anel: a nota vezes um tom em hz. */
    private static final class Ring extends Op {
        final double rate; final Num hz;
        double q, by;
        Ring(JSONObject b, double rate) { this.rate = rate; hz = new Num(b, "hz", 400); }
        @Override double run(double x, Hand c) { if (c.turn) by = clamp(hz.pitch(c), 1, rate * 0.4) / rate; q += by; if (q >= 1) q -= 1; return x * Math.sin(TAU * q) * 1.4; }
    }
    /** Som de rádio velho: menos bits, e hz amostras por segundo. */
    private static final class Crush extends Op {
        final double rate; final Num bits, hz;
        double n, by, q = 1, y;
        Crush(JSONObject b, double rate) { this.rate = rate; bits = new Num(b, "bits", 8); hz = new Num(b, "hz", 11025); }
        @Override double run(double x, Hand c) {
            if (c.turn) { n = Math.pow(2, clamp(bits.line(c), 2, 16) - 1); by = clamp(hz.pitch(c), 500, rate) / rate; }
            q += by;
            if (q >= 1) { q -= 1; y = Math.floor(x * n + 0.5) / n; }
            return y;
        }
    }
    /** Oitavas: up, dobrando a onda; down, virando o sinal dela uma volta sim, outra não. */
    private static final class Octave extends Op {
        final Num up, down, dry; final double low, slow;
        double mean, a, z, sign = 1, o; boolean was;
        Octave(JSONObject b, double rate) { up = new Num(b, "up", 0); down = new Num(b, "down", 0); dry = new Num(b, "dry", 1); low = 1 - Math.exp(-TAU * 500 / rate); slow = 1 - Math.exp(-TAU * 40 / rate); own = true; }
        @Override double run(double x, Hand c) {
            double m = Math.abs(x); mean += (m - mean) * slow;
            a += (x - a) * low; z += (a - z) * low;         // só o grave da nota diz quando ela deu a volta
            boolean now = was ? z > -0.002 : z > 0.002;     // com folga: chiado perto do zero não conta
            if (now && !was) sign = -sign;
            was = now;
            o += (m * sign - o) * low;
            return x * dry.line(c) + (m - mean) * 1.8 * clamp(up.line(c), 0, 1) + o * 1.6 * clamp(down.line(c), 0, 1);
        }
    }

    /** Os pedais ligados, em série, na ordem. */
    static final class Board {
        double a, b;                                        // o que sai: a no lugar da faixa, no volume dela; b somado à gravação, para o som sem efeito sair de lá
        private final double rate;
        private final List<Op> all = new ArrayList<>();
        private final Hand c = new Hand();
        private int n, u;
        private double w, bend, in, out, gain = 1;

        /** chains: a lista de blocos de cada pedal. */
        Board(double rate, List<JSONArray> chains) throws JSONException {
            this.rate = rate;
            for (JSONArray l : chains) for (int i = 0; i < l.length(); i++) {
                JSONObject b = l.getJSONObject(i); Op o = make(b, rate);
                if (o == null) throw new JSONException("bloco " + b.optString("op"));
                o.step = b.optDouble("lfo", 0) / rate; o.wet = new Num(b, "wet", 1); if (!o.own) o.mix = new Num(b, "dry", 0);
                all.add(o);
            }
        }
        /** Uma amostra da faixa. held: há nota longa na mão; to: o balanço, de -1 a 1. */
        void step(double s, boolean held, double to) {
            double goal = held && !all.isEmpty() ? 1 : 0;
            if (goal == 0 && w == 0) { a = s; b = 0; u = 0; return; }
            w += (goal - w) / (IN * rate); if (Math.abs(goal - w) < 1e-3) w = goal;
            bend += (to - bend) / (HAND * rate);
            c.bend = bend; c.turn = n == 0; n = (n + 1) % EVERY;
            double y = s;
            for (int i = 0; i < all.size(); i++) {
                Op o = all.get(i);
                if (o.step != 0) { o.p += o.step; if (o.p >= 1) o.p -= 1; c.wave = Math.sin(TAU * o.p); } else c.wave = 0;
                double z = o.run(y, c);
                y = o.own ? z : z * o.wet.line(c) + y * o.mix.line(c);
            }
            // Pedal nenhum muda o volume: o que sai acompanha o que entrou. A nota começa com a medida depressa, enquanto o efeito ainda entra. No silêncio a medida para, e o eco não cresce
            double k = Math.max(1 / (LEVEL * rate), 1.0 / (u + 1)), go = Math.max(8 / (LEVEL * rate), 1 / (u / 8.0 + 1)); u++;
            in += (s * s - in) * k; out += (y * y - out) * k;
            if (in > 1e-6 && out > 1e-9) gain += (clamp(Math.sqrt(in / out), 0.05, 4) - gain) * go;
            y *= gain;
            a = s + (y - s) * w; b = (y - s) * w;
        }
    }
}
