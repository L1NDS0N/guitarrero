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

    /* ---------------------------------------------- a pedaleira da pessoa: { pedal, "1" ligado ou "0" }, na ordem do som */

    /** Uma linha de pedais.json. */
    static final class Item {
        final String id, name, kind, text, by; final JSONArray chain; final List<String> only;       // by: a conquista que o traz; null: vem de início
        Item(JSONObject o) throws JSONException { id = o.getString("id"); name = o.getString("name"); kind = o.getString("kind"); text = o.getString("text"); by = o.isNull("by") ? null : o.getString("by"); chain = o.getJSONArray("chain"); only = only(o); }
        boolean fits(String part) { return only == null || only.contains(part); }
        /** Já é da pessoa? Pedal com bloco de um jogo mais novo, não. */
        boolean free(java.util.Collection<String> got) { return known(chain) && (by == null || got.contains(by)); }
    }
    /** Os instrumentos de nota longa, que têm pedaleira. */
    static final List<String> RIGS = java.util.Arrays.asList("guitarra", "baixo", "teclado");
    /** Para que instrumentos é; null: para todos. */
    private static List<String> only(JSONObject o) throws JSONException { JSONArray l = o.optJSONArray("para"); if (l == null) return null; List<String> s = new ArrayList<>(); for (int i = 0; i < l.length(); i++) s.add(l.getString(i)); return s; }
    static final class Combo { final List<String> only; final String name; final List<String> chain = new ArrayList<>(); Combo(JSONObject o) throws JSONException { only = only(o); name = o.getString("name"); JSONArray l = o.getJSONArray("chain"); for (int i = 0; i < l.length(); i++) chain.add(l.getString(i)); } }
    /** O que está em pedais.json. */
    static final class Table {
        final List<String> slots = new ArrayList<>();      // a conquista que abre cada vaga; null: aberta desde o início
        final List<Item> all = new ArrayList<>(); final List<Combo> ready = new ArrayList<>();
        Table(String json) throws JSONException {
            JSONObject o = new JSONObject(json);
            for (JSONArray l = o.getJSONArray("vagas"); slots.size() < l.length(); ) slots.add(l.isNull(slots.size()) ? null : l.getString(slots.size()));
            for (JSONArray l = o.getJSONArray("pedais"); all.size() < l.length(); ) all.add(new Item(l.getJSONObject(all.size())));
            for (JSONArray l = o.getJSONArray("prontas"); ready.size() < l.length(); ) ready.add(new Combo(l.getJSONObject(ready.size())));
        }
        /** Quantas vagas a pessoa já tem. */
        int room(java.util.Collection<String> got) { int n = 0; for (String v : slots) if (v == null || got.contains(v)) n++; return n; }
        /** O que aparece para um instrumento: primeiro o que é só dele. */
        List<Item> shelf(String part) { List<Item> l = new ArrayList<>(); for (Item p : all) if (p.only != null && p.only.contains(part)) l.add(p); for (Item p : all) if (p.only == null) l.add(p); return l; }
        List<Combo> combos(String part) { List<Combo> l = new ArrayList<>(); for (Combo p : ready) if (p.only != null && p.only.contains(part)) l.add(p); for (Combo p : ready) if (p.only == null) l.add(p); return l; }
        Item get(String id) { for (Item p : all) if (p.id.equals(id)) return p; return null; }
    }
    /** O que foi guardado, só com o que vale: pedal dela, uma vez cada, até encher. Nada guardado: a roda, que vem de início. */
    static List<String[]> rig(Table t, java.util.Collection<String> got, String kept) { return rig(t, got, kept, "guitarra"); }
    static List<String[]> rig(Table t, java.util.Collection<String> got, String kept, String part) {
        List<String[]> out = new ArrayList<>();
        JSONArray l;
        try { l = new JSONArray(kept); } catch (JSONException e) { l = new JSONArray(); for (Item p : t.all) if (p.by == null) l.put(new JSONArray().put(p.id).put(1)); }
        for (int i = 0; i < l.length() && out.size() < t.room(got); i++) {
            JSONArray x = l.optJSONArray(i);
            Item p = x == null ? null : t.get(x.optString(0));
            if (p != null && p.fits(part) && p.free(got) && at(out, p.id) < 0) out.add(new String[] {p.id, x.optInt(1) != 0 ? "1" : "0"});
        }
        return out;
    }
    static int at(List<String[]> l, String id) { for (int i = 0; i < l.size(); i++) if (l.get(i)[0].equals(id)) return i; return -1; }
    /** Põe no fim, já ligado, ou tira. Cheia, não muda. */
    static List<String[]> put(Table t, java.util.Collection<String> got, List<String[]> l, String id) { List<String[]> o = new ArrayList<>(l); int i = at(l, id); if (i >= 0) o.remove(i); else if (l.size() < t.room(got)) o.add(new String[] {id, "1"}); return o; }
    static List<String[]> flip(List<String[]> l, int i) { List<String[]> o = new ArrayList<>(l); if (i >= 0 && i < l.size()) o.set(i, new String[] {l.get(i)[0], l.get(i)[1].equals("1") ? "0" : "1"}); return o; }
    static List<String[]> move(List<String[]> l, int i, int by) { List<String[]> o = new ArrayList<>(l); String[] x = o.remove(i); o.add(Math.max(0, Math.min(o.size(), i + by)), x); return o; }
    /** As listas de blocos dos ligados. */
    static List<JSONArray> chains(Table t, List<String[]> l) { List<JSONArray> o = new ArrayList<>(); for (String[] x : l) if (x[1].equals("1")) o.add(t.get(x[0]).chain); return o; }
    static String text(List<String[]> l) { JSONArray o = new JSONArray(); for (String[] x : l) o.put(new JSONArray().put(x[0]).put(Integer.parseInt(x[1]))); return o.toString(); }

    /* ---------------------------------------------- a prévia: corda dedilhada, feita aqui, sem gravação de ninguém */

    private static final double[][] TUNE = {{0, 1.4, 55}, {1.5, 0.3, 58}, {1.8, 0.3, 60}, {2.1, 1.7, 62}, {3.9, 0.3, 60}, {4.2, 1.6, 57}};      // segundo, duração, nota
    static final int RIFF = 6;                              // segundos, e recomeça
    /** RIFF segundos do instrumento em som limpo: corda dedilhada na guitarra e no baixo, palheta de sanfona no teclado. */
    static float[] riff(int rate, String part) {
        if (part.equals("teclado")) return reeds(rate);
        boolean bass = part.equals("baixo");
        float[] out = new float[RIFF * rate];
        for (double[] t : TUNE) for (int up : bass ? new int[] {-24} : new int[] {0, 7}) {
            double size = rate / (440 * Math.pow(2, (t[2] + up - 69) / 12)), low = 0, was = 0;
            int n = (int) Math.floor(size - 0.5), from = (int) Math.round(t[0] * rate), end = (int) Math.round((t[1] + 0.15) * rate);
            double f = size - 0.5 - n;
            double[] ring = new double[n + 1];
            long seed = 7 + (long) t[2];
            for (int i = 0; i <= n; i++) { seed = seed * 16807 % 2147483647; low += (seed / 1073741823.5 - 1 - low) * 0.5; ring[i] = low; }
            for (int i = 0, k = 0; i < end && from + i < out.length; i++) {
                int j = (k + 1) % (n + 1);
                double v = ring[k] * f + ring[j] * (1 - f), y = (v + was) * 0.4994;
                was = v; ring[k] = y; k = j;
                out[from + i] += y * (up == 7 ? 0.4 : 0.6) * Math.min(1, (end - i) / (0.05 * rate));
            }
        }
        return out;
    }

    private static float[] reeds(int rate) {
        float[] out = new float[RIFF * rate];
        for (double[] t : TUNE) for (int up = 0; up <= 7; up += 7) for (double off : new double[] {0.9985, 1.0015}) {       // duas palhetas quase iguais, como na sanfona
            double step = TAU * 440 * Math.pow(2, (t[2] + up - 69) / 12) * off / rate;
            int from = (int) Math.round(t[0] * rate), end = (int) Math.round((t[1] + 0.05) * rate);
            for (int i = 0; i < end && from + i < out.length; i++) {
                double y = 0;
                for (int h = 1; h < 8; h++) y += Math.sin(step * h * i) / h;
                out[from + i] += y * (up > 0 ? 0.05 : 0.08) * Math.min(1, Math.min(i / (0.04 * rate), (end - i) / (0.06 * rate)));
            }
        }
        return out;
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
            if (in > 1e-6 && out > 1e-9) gain += (clamp(Math.sqrt(in / out), 0.05, 8) - gain) * go;
            y *= gain;
            a = s + (y - s) * w; b = (y - s) * w;
        }
    }
}
