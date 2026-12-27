package br.guitarrero;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.zip.CRC32;
import org.json.JSONException;

/** Disco de PS1 no aparelho: o som de cada música vai direto para o .zip de saída, que tem o .bin e o .cue. É web/js/burn.js. Na memória, só um pedaço por vez. */
final class Burn {
    static final int RATE = 44100;
    static final String SPACE = "Faltou espaço neste aparelho. Escolha menos músicas ou libere espaço.";

    /** Onde o disco fica. Um por vez. */
    interface Place {
        long free();
        /** Arquivo novo: um canal que escreve e outro que lê. */
        FileChannel[] create(String name) throws IOException;
        /** Terminou: devolve onde ficou, para a tela. */
        String keep() throws IOException;
        /** Apaga o que ficou pela metade, também o de outra vez. */
        void drop();
    }

    /** Tamanho estimado: { ms, bytes }. */
    static long[] measure(List<Library.Song> songs) {
        long ms = 0;
        for (Library.Song s : songs) ms += s.length - s.lead + Disc.LEAD + Disc.TAIL + 2000;
        return new long[] {ms, Math.round(ms * 0.075 * Disc.SECTOR) + 2000000};
    }

    /* ---------------------------------------------- som */

    /** Volume percebido (ITU-R BS.1770, com as pausas de fora) e pico, à medida que o som passa. */
    static final class Meter {
        private static final int HOP = 17640;               // 0,4 s
        private final double[][] z = new double[2][4];
        private final double[] sum = new double[2];
        private final List<Double> sums = new ArrayList<>();
        private int at;
        double peak;
        void add(double l, double r) {
            one(0, l); one(1, r);
            if (++at == HOP) { sums.add(sum[0] / HOP + sum[1] / HOP); at = 0; sum[0] = sum[1] = 0; }
        }
        private void one(int c, double v) {                 // filtro K a 44,1 kHz: agudos realçados, graves fora
            double[] s = z[c];
            peak = Math.max(peak, Math.abs(v));
            double w = v + 1.6636551132560204 * s[0] - 0.7125954280732254 * s[1], y = 1.5308412300503478 * w - 2.6509799951547297 * s[0] + 1.1690790799215869 * s[1];
            s[1] = s[0]; s[0] = w;
            double u = y + 1.9891696736297957 * s[2] - 0.9891990357870394 * s[3], k = u - 2 * s[2] + s[3];
            s[3] = s[2]; s[2] = u;
            sum[c] += k * k;
        }
        private static double db(double v) { return -0.691 + 10 * StrictMath.log10(v); }
        private double mean(double over) {                  // só dos trechos acima de over; -70 dB se não há nenhum
            double all = 0;
            int n = 0;
            for (double v : sums) if (db(v) > over) { all += v; n++; }
            return n == 0 ? -70 : db(all / n);
        }
        double lufs() { double gate = mean(-70); return gate == -70 ? -70 : mean(Math.max(-70, gate - 10)); }
        /** Quanto falta para o volume do disco (-15 LUFS). */
        double gain() { return Math.min(Math.min(StrictMath.pow(10, (-15 - lufs()) / 20), 8), 1.6 / Math.max(peak, 1e-6)); }
    }
    static double knee(double v) {                          // teto em -1,5 dB, sem estalo
        double a = Math.abs(v);
        return a <= 0.7 ? v : (v < 0 ? -1 : 1) * (0.7 + 0.14 * StrictMath.tanh((a - 0.7) / 0.14));
    }

    interface Out { void frame(int l, int r) throws IOException; }
    /** Qualquer som -> 44,1 kHz estéreo, sem guardar mais que o alcance do filtro. A 44,1 kHz passa intacto. */
    static final class Rate {
        private final Out out;
        private int rate, up, down, half, fill, skip, phase;       // up/down: 44100 e a taxa, sem os divisores em comum
        private float[][] taps;                             // o filtro (sinc com janela de Blackman), um por fase
        private float[] l, r;
        Rate(Out out) { this.out = out; }
        void add(short[] pcm, int n, int channels, int rate) throws IOException {
            if (rate != this.rate) { end(); start(rate); }
            for (int i = 0; i + channels <= n; i += channels) {
                int a = pcm[i], b = channels > 1 ? pcm[i + 1] : a;
                if (channels > 2) { float mid = pcm[i + 2] * 0.7f; a = clip(a + mid); b = clip(b + mid); }        // centro do 5.1
                if (rate == RATE) out.frame(a, b); else push(a, b);
            }
        }
        private static int clip(double v) { return (int) Math.max(-32768, Math.min(32767, Math.round(v))); }
        private void start(int rate) {
            this.rate = rate;
            if (rate == RATE) return;
            int g = RATE, m = rate;
            while (m != 0) { int t = g % m; g = m; m = t; }
            up = RATE / g; down = rate / g;
            double cut = Math.min(1, (double) RATE / rate) * 0.95;
            half = (int) Math.ceil(24 / cut);
            taps = new float[up][2 * half];
            for (int p = 0; p < up; p++) {
                double all = 0;
                double[] h = new double[2 * half];
                for (int k = 0; k < h.length; k++) {
                    double x = k - half + 1 - (double) p / up, c = Math.PI * cut * x, w = x / half;
                    all += h[k] = Math.abs(w) >= 1 ? 0 : (c == 0 ? 1 : Math.sin(c) / c) * (0.42 + 0.5 * Math.cos(Math.PI * w) + 0.08 * Math.cos(2 * Math.PI * w));
                }
                for (int k = 0; k < h.length; k++) taps[p][k] = (float) (h[k] / all);
            }
            l = new float[2 * half + 4096]; r = new float[l.length];
            fill = half - 1; skip = phase = 0;              // silêncio antes da primeira
        }
        private void push(int a, int b) throws IOException {
            if (fill == l.length) {
                int keep = fill - skip;                     // aqui skip é sempre menor que fill
                System.arraycopy(l, skip, l, 0, keep); System.arraycopy(r, skip, r, 0, keep);
                fill = keep; skip = 0;
            }
            l[fill] = a; r[fill++] = b;
            while (skip + 2 * half <= fill) {
                float[] h = taps[phase];
                float x = 0, y = 0;
                for (int k = 0; k < h.length; k++) { x += h[k] * l[skip + k]; y += h[k] * r[skip + k]; }
                out.frame(clip(x), clip(y));
                for (phase += down; phase >= up; phase -= up) skip++;
            }
        }
        /** Solta o que ainda estava no filtro. */
        void end() throws IOException { if (rate != 0 && rate != RATE) for (int i = 0; i < half; i++) push(0, 0); rate = 0; }
    }

    /* ---------------------------------------------- arquivo */

    private final FileChannel to, from;
    private final CRC32 crc = new CRC32();                  // de tudo o que vem depois da trilha de dados
    private final byte[] buf = new byte[1 << 16];
    private int held;
    private long at;                                        // onde vai o próximo pedaço
    private final Studio.Says says;
    private String what = "";
    private float done;
    private IOException full;                               // a gravação falhou no meio do som: o decodificador diria que o arquivo não abriu

    private Burn(FileChannel[] f, Studio.Says says) { to = f[0]; from = f[1]; this.says = says; }
    private void alive() throws Transcriber.Refused { if (!says.at(done, what)) throw new Transcriber.Refused("cancelada"); }
    private void write(byte[] b, int n, long where) throws IOException { for (ByteBuffer d = ByteBuffer.wrap(b, 0, n); d.hasRemaining(); ) where += to.write(d, where); }
    private void flush() throws IOException { write(buf, held, at); at += held; held = 0; }
    private void frame(int l, int r) throws IOException {
        if (held == buf.length) flush();
        Disc.put16(buf, held, l); Disc.put16(buf, held + 2, r);
        held += 4;
    }
    private void silence(long bytes) throws IOException {
        java.util.Arrays.fill(buf, (byte) 0);
        for (; bytes > 0; bytes -= buf.length) { int n = (int) Math.min(buf.length, bytes); write(buf, n, at); crc.update(buf, 0, n); at += n; }
    }

    /** Uma faixa: o intervalo, lead ms de silêncio, o som no volume do disco e TAIL de sobra, em setores inteiros. Devolve os setores, sem o intervalo. */
    private long track(File f, int lead, Studio.Decoder d, float share) throws IOException, Transcriber.Refused {
        final long pre = Math.round(lead * 44.1) * 4, max = Studio.MAX_SECONDS * (long) RATE;
        silence((long) Disc.GAP * Disc.SECTOR + pre);
        final long start = at;
        final float base = done;
        final Meter m = new Meter();
        final long[] frames = {0};
        Rate r = new Rate((a, b) -> { frames[0]++; m.add(a / 32768.0, b / 32768.0); frame(a, b); });
        // O som vai para o arquivo como veio, enquanto se mede o volume; depois é nivelado ali mesmo
        d.pcm(f, v -> { done = base + share * 0.85f * v; return says.at(done, what); }, (pcm, n, channels, rate) -> {
            alive();
            try { r.add(pcm, n, channels, rate); } catch (IOException e) { full = e; throw new Transcriber.Refused(SPACE); }
            if (frames[0] > max) throw new Transcriber.Refused("o som passa de " + Studio.MAX_SECONDS / 60 + " minutos.");
        });
        r.end();
        flush();
        double gain = m.gain();
        for (long p = start; p < at; ) {
            int n = (int) Math.min(buf.length, at - p);
            for (ByteBuffer b = ByteBuffer.wrap(buf, 0, n); b.hasRemaining(); ) if (from.read(b, p + b.position()) < 0) throw new IOException("cortado");
            for (int i = 0; i < n; i += 2) Disc.put16(buf, i, (int) Math.round(knee((short) (buf[i] & 255 | buf[i + 1] << 8) / 32768.0 * gain) * 32767));
            write(buf, n, p);
            crc.update(buf, 0, n);
            p += n;
            done = base + share * (0.85f + 0.15f * (p - start) / Math.max(1, at - start));
            alive();
        }
        long size = pre + at - start, all = (long) Math.ceil((size / 4 + Disc.TAIL * 44.1) * 4 / Disc.SECTOR);
        silence(all * Disc.SECTOR - size);
        done = base + share;
        return all;
    }

    /** CRC de A seguido de B, sem ler A de novo: o de A anda os n bytes de B (x^8n módulo o polinômio). */
    static long join(long a, long b, long n) {
        int p = 1 << 31;
        for (int x = 1 << 23; n > 0; n >>= 1, x = times(x, x)) if ((n & 1) != 0) p = times(p, x);
        return (times(p, (int) a) ^ b) & 0xffffffffL;
    }
    private static int times(int a, int b) {
        int p = 0;
        for (int m = 1 << 31; m != 0; m >>>= 1) { if ((a & m) != 0) p ^= b; b = (b & 1) != 0 ? b >>> 1 ^ 0xedb88320 : b >>> 1; }
        return p;
    }
    private static long crc(byte[] b) { CRC32 c = new CRC32(); c.update(b); return c.getValue(); }

    private static byte[] bytes(InputStream in) throws IOException {
        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
        copy(in, o);
        return o.toByteArray();
    }
    private static void copy(InputStream from, java.io.OutputStream o) throws IOException { try (InputStream in = from) { byte[] b = new byte[16384]; for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n); } }
    private static byte[] header(byte[] name, long crc, long size, long where) {       // a ficha de um arquivo no fim do .zip; a do começo é um pedaço dela
        byte[] h = new byte[46 + name.length];
        Disc.put32(h, 0, 0x02014b50); Disc.put16(h, 4, 20); Disc.put16(h, 6, 20); Disc.put16(h, 8, 0x800); Disc.put16(h, 14, 0x21);
        Disc.put32(h, 16, crc); Disc.put32(h, 20, size); Disc.put32(h, 24, size); Disc.put16(h, 28, name.length); Disc.put32(h, 42, where);
        System.arraycopy(name, 0, h, 46, name.length);
        return h;
    }
    private static byte[] local(byte[] h) {
        byte[] o = new byte[h.length - 16];
        Disc.put32(o, 0, 0x04034b50);
        System.arraycopy(h, 6, o, 4, 26); System.arraycopy(h, 46, o, 30, h.length - 46);
        return o;
    }

    /** Monta o disco com as músicas, nesta ordem, e devolve onde ele ficou. O que falhar ou for cancelado não deixa nada para trás. Chame fora do laço do jogo. */
    static String make(Library lib, Map<String, String> tabs, List<Library.Song> songs, String title, Studio.Decoder d, Place place, Studio.Says says) throws IOException, Transcriber.Refused {
        place.drop();
        if (place.free() < measure(songs)[1]) throw new Transcriber.Refused(SPACE);
        Map<String, byte[]> pak = Disc.unpack(bytes(lib.files.asset("ps1.pak")));
        pak.put("TEX.PAK", bytes(lib.files.asset("TEX.PAK")));
        List<Disc.Song> list = new ArrayList<>();
        for (Library.Song s : songs) {
            if (!says.at(0.05f * list.size() / songs.size(), "Preparando " + s.title)) throw new Transcriber.Refused("cancelada");
            try {
                Library.Chart c = lib.chart(s);
                String tab = tabs.get(s.category);
                list.add(Disc.song(s.title, s.artist, tab == null ? "" : tab, c, c.lyrics != null ? c.lyrics : Lyrics.online(s, lib.files.cache(), s.lead), Disc.LEAD - s.lead));
            } catch (IOException | JSONException e) { throw new Transcriber.Refused(s.title + ": as notas sumiram do aparelho."); }
        }
        String name = Disc.fileName(title);
        byte[] bin = (name + ".bin").getBytes("UTF-8"), cue = (name + ".cue").getBytes("UTF-8");
        long head = 30 + bin.length, size = (long) Disc.dataSectors(pak, list) * Disc.SECTOR;
        FileChannel[] f = null;
        boolean good = false;
        try {
            f = place.create(name + ".zip");
            Burn b = new Burn(f, says);
            b.at = head + size;
            for (int i = 0; i < songs.size(); i++) {
                Library.Song s = songs.get(i);
                b.done = 0.05f + 0.93f * i / songs.size();
                b.what = "Gravando " + s.title + " (" + (i + 1) + " de " + songs.size() + ")";
                b.alive();
                File own;
                try { own = lib.audio(s, v -> says.at(b.done, "Baixando " + s.title)); } catch (IOException e) { throw new Transcriber.Refused(s.title + ": não consegui baixar. Confira a internet e tente de novo."); }
                File sound = own != null ? own : new File(lib.files.cache(), "disco.ogg");
                try {
                    if (own == null) try (FileOutputStream o = new FileOutputStream(sound)) { copy(lib.files.asset(s.bundled), o); }      // o decodificador só abre arquivo
                    if (!sound.isFile()) throw new Transcriber.Refused("o som sumiu do aparelho.");
                    list.get(i).track = b.track(sound, Disc.LEAD - (s.lead - s.silence), d, 0.93f / songs.size());
                } catch (Transcriber.Refused e) { if (b.full != null) throw b.full; throw new Transcriber.Refused(s.title + ": " + e.getMessage()); }
                finally { if (own == null) sound.delete(); }
            }
            b.what = "Fechando o disco"; b.done = 0.98f;
            b.alive();
            byte[] data = Disc.gameFiles(pak, list, title), sheet = Disc.cueSheet(name, size / Disc.SECTOR, list).getBytes("UTF-8");
            long end = b.at, rest = end - head - size;
            byte[] h = header(bin, join(crc(data), b.crc.getValue(), rest), size + rest, 0), k = header(cue, crc(sheet), sheet.length, end), last = new byte[22];
            b.write(local(h), (int) head, 0);
            b.write(data, data.length, head);
            Disc.put32(last, 0, 0x06054b50); Disc.put16(last, 8, 2); Disc.put16(last, 10, 2); Disc.put32(last, 12, h.length + k.length);
            for (byte[] x : new byte[][] {local(k), sheet, null, h, k, last}) if (x == null) Disc.put32(last, 16, b.at); else { b.write(x, x.length, b.at); b.at += x.length; }
            f[0].force(true);
            b.alive();
            for (FileChannel c : f) c.close();
            String where = place.keep();
            good = true;
            return where;
        } finally {
            if (!good) { if (f != null) for (FileChannel c : f) try { c.close(); } catch (IOException e) { System.err.println("Guitarrero: disco: " + e); } place.drop(); }
        }
    }
}
