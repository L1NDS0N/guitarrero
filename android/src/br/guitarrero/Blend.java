package br.guitarrero;

/** Soma a gravação e a faixa do instrumento (Lift), amostra por amostra, enquanto as duas ainda estão sendo decodificadas. Quem toca é DeviceMix. */
final class Blend {
    /** Um som que chega aos pedaços: guarda alguns segundos, dos quais uma parte já tocou, para voltar de uma pausa sem abrir o arquivo de novo. */
    static final class Tape implements Studio.Pcm {
        private static final int SECONDS = 8, BACK = 3;
        private short[] ring;
        private int size, back;
        int channels, rate;
        private long end, at;                               // quadros que já chegaram; o próximo a tocar
        private boolean over, dead;

        @Override public synchronized void add(short[] pcm, int len, int ch, int hz) throws Transcriber.Refused {
            if (ring == null) { channels = Math.min(2, ch); rate = hz; size = hz * SECONDS; back = hz * BACK; ring = new short[size * channels]; }
            else if (hz != rate || Math.min(2, ch) != channels) throw new Transcriber.Refused("o som mudou de formato no meio");
            for (int i = 0, n = len / ch; i < n; ) {
                try { while (!dead && end - at >= size - back) wait(); } catch (InterruptedException e) { dead = true; }
                if (dead) throw new Transcriber.Refused("cancelada");
                for (long room = Math.min(n - i, size - back - (end - at)); room > 0; room--, i++, end++)
                    for (int c = 0, o = (int) (end % size) * channels; c < channels; c++) ring[o + c] = pcm[i * ch + c];
                notifyAll();
            }
        }
        /** Não vem mais nada, por ter acabado ou falhado. */
        synchronized void finish() { over = true; notifyAll(); }
        synchronized void close() { dead = true; notifyAll(); }
        /** Espera chegar o que há até o quadro n, ou o fim. false: não chegou a tempo. */
        synchronized boolean await(double seconds, long ms) {
            long till = System.nanoTime() + ms * 1_000_000;
            try { for (long left; !over && (ring == null || end < seconds * rate); ) { if ((left = (till - System.nanoTime()) / 1_000_000) <= 0) return false; wait(left); } }
            catch (InterruptedException e) { Thread.currentThread().interrupt(); return false; }
            return ring != null;
        }
        /** Ainda dá para tocar a partir daqui? O que nem chegou, dá: é só esperar. */
        synchronized boolean holds(long frame) { return frame >= end - size; }
        synchronized void move(long frame) { at = Math.max(0, frame); notifyAll(); }
        private synchronized long end() { return end; }
        private synchronized boolean over() { return over; }
        private float get(long frame, int c) { return frame < 0 ? 0 : ring[(int) (frame % size) * channels + (channels > 1 ? c : 0)] / 32768f; }
    }

    final Tape mix, stem;
    private final double lag;
    private final float room;
    private float lift = Lift.PLAY;
    private volatile boolean blue, missed, held, live;
    private volatile double bend;
    private volatile java.util.List<org.json.JSONArray> chains = java.util.Collections.emptyList();
    private volatile org.json.JSONObject amp;
    private java.util.List<org.json.JSONArray> made;        // de quais pedais, e de que amplificador, é o board
    private org.json.JSONObject box;
    private Pedal.Board board;
    private Gesto.Sound gesto;                              // nasce com a fita aberta, para já ter ouvido a nota quando o gesto vier
    private boolean quick;                                  // o erro e a volta dele, na hora; o fogo azul, aos poucos
    private long at;
    private final Coro.Choir[] choir;                       // a segunda voz de quem canta; null: a faixa é de um instrumento
    private volatile int semi;

    Blend(Tape mix, Tape stem, Lift l) { this.mix = mix; this.stem = stem; lag = l.lag; room = l.room; choir = l.sung ? new Coro.Choir[1] : null; }

    /** O mesmo instrumento com os arquivos abertos de novo (recomeço): leva os pedais, o amplificador e o que estava ligado. */
    Blend(Tape mix, Tape stem, Lift l, Blend was) {
        this(mix, stem, l);
        if (was != null) { pedals(was.chains, was.amp, was.live); blue = was.blue; missed = was.missed; semi = was.semi; }
    }

    /** O fogo azul acendeu ou apagou. */
    void blue(boolean on) { blue = on; }
    /** No erro o instrumento some; no próximo acerto, volta ao volume que tinha. */
    void missed(boolean on) { missed = on; }
    /** Os pedais ligados (#202), por onde a faixa passa enquanto há nota longa na mão, e o amplificador (#206), por onde passa sempre. */
    void pedals(java.util.List<org.json.JSONArray> l, org.json.JSONObject a, boolean drums) { live = drums; amp = a; chains = l; }      // drums: ver live em Pedal.Board
    /** A segunda voz de agora, em semitons; 0 cala. */
    void choir(int by) { semi = by; }
    void sway(boolean on, double to) { held = on; bend = to; }
    /** O som dos gestos (#207), antes dos pedais. */
    synchronized void gesture(int kind, double len) { if (gesto == null) gesto = new Gesto.Sound(mix.rate); gesto.start(kind, len); }
    synchronized void turn(double part, boolean won) { if (gesto != null) gesto.turn(part, won); }
    synchronized void cut() { if (gesto != null) gesto.cut(); }
    private Pedal.Board board() {
        if (made != chains || box != amp) {
            made = chains; box = amp;
            try { board = made.isEmpty() && box == null ? null : new Pedal.Board(mix.rate, made, box, live); } catch (org.json.JSONException e) { board = null; }      // sem eles, a música toca como sempre
        }
        return board;
    }
    private float goal() { return missed ? Lift.GONE : blue ? Lift.BLUE : Lift.PLAY; }
    private long there(long frame) { return (long) Math.floor((frame / (double) mix.rate + lag) * stem.rate); }
    /** false: já passou, e só abrindo os arquivos de novo. */
    synchronized boolean seek(double seconds) {
        long to = Math.round(seconds * mix.rate);
        if (!mix.holds(to) || !stem.holds(there(to) - 1)) return false;
        at = to; lift = goal();
        mix.move(to); stem.move(there(to) - 1);
        return true;
    }
    /** Põe em out até n quadros em estéreo. 0: ainda não chegaram; -1: acabou. */
    synchronized int read(short[] out, int n) {
        boolean over = mix.over(), alone = stem.over();     // antes de olhar quanto chegou: o fim vem depois do último pedaço
        long left = mix.end() - at, has = stem.end();
        if (left <= 0) return over ? -1 : 0;
        n = (int) Math.min(n, left);
        double step = stem.rate / (double) mix.rate, p = (at / (double) mix.rate + lag) * stem.rate;
        if (!alone) n = (int) Math.min(n, Math.floor((has - 3 - p) / step));
        if (n <= 0) return 0;
        float goal = goal();
        quick = missed || quick && Math.abs(goal - lift) > 0.002f;
        float ease = 1f / (mix.rate * (quick ? 0.01f : goal > lift ? 0.12f : 0.3f));
        if (choir != null) { sing(out, n, p, step, has); return n; }
        Pedal.Board fx = board();
        if (gesto == null) gesto = new Gesto.Sound(mix.rate);
        boolean on = held;
        double to = bend;
        for (int i = 0; i < n; i++) {
            double q = p + i * step;
            float s = curve(q, has);
            lift += (goal - lift) * ease;
            gesto.step(s);
            double mid = gesto.idle() ? s : (gesto.l + gesto.r) / 2, a = mid;       // os pedais são de uma via só: o lado volta depois deles
            if (fx != null) { fx.step(mid, on, to); a = fx.a; }
            for (int c = 0; c < 2; c++) {
                double y = a + (gesto.idle() ? 0 : (c == 0 ? gesto.l : gesto.r) - mid);        // o que sai no lugar da faixa; a diferença se soma à gravação, para o som sem efeito sair de lá
                out[i * 2 + c] = (short) Math.round(Lift.soft((mix.get(at + i, c) + (float) (lift * y + (y - s))) * room) * 32767);
            }
        }
        at += n;
        mix.move(at); stem.move(there(at) - 1);
        return n;
    }
    /** A faixa entre duas amostras: curva pelas quatro em volta, porque ela tem outra taxa. */
    private float curve(double q, long has) {
        long k = (long) Math.floor(q);
        if (k + 2 >= has || k < 0) return 0;
        float f = (float) (q - k), a = stem.get(k - 1, 0), b = stem.get(k, 0), c = stem.get(k + 1, 0), d = stem.get(k + 2, 0);
        return b + f * ((c - a) / 2 + f * (a - 2.5f * b + 2 * c - d / 2 + f * ((d - a) / 2 + 1.5f * (b - c))));
    }
    /** Cantando, a gravação sai inteira, e da faixa da voz só se ouve a segunda. */
    private void sing(short[] out, int n, double p, double step, long has) {
        if (choir[0] == null) choir[0] = new Coro.Choir(mix.rate);
        choir[0].set(semi);
        float goal = blue ? 1.3f : 1, ease = 1f / (mix.rate * 0.12f);
        for (int i = 0; i < n; i++) {
            lift += (goal - lift) * ease;
            float y = lift * (float) choir[0].step(curve(p + i * step, has));
            for (int c = 0; c < 2; c++) out[i * 2 + c] = (short) Math.round(Lift.soft((mix.get(at + i, c) + y) * room) * 32767);
        }
        at += n;
        mix.move(at); stem.move(there(at) - 1);
    }
}
