package br.guitarrero;

import android.annotation.TargetApi;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTimestamp;
import android.media.AudioTrack;
import android.os.Process;
import android.util.Log;
import java.io.File;
import java.io.IOException;

/**
 * Toca a gravação com a faixa do instrumento somada (Blend). Dois tocadores do sistema não andam juntos, e com poucos ms entre eles o
 * instrumento sai oco ou com eco; aqui as duas viram um som só antes de sair, e a posição é a do que está saindo na caixa.
 */
@TargetApi(23)
final class DeviceMix {
    private static final int READY = 4000, AHEAD = 200, NEAR = 80, POLL = 100;        // ms: espera para abrir; o máximo de som adiantado na saída, e quanto no começo; de quanto em quanto se pergunta a posição
    private final File song;
    private final Lift own;
    private Blend blend;
    private volatile AudioTrack track;                             // um por largada; quem o solta é a thread que escreve nele
    private float volume = 1;
    private float speed = 1;                                // na sala, um pouco mais ou menos que 1 (Sync.Chase)
    private double base;                                    // segundos da música no primeiro quadro deste track
    private boolean over;
    private volatile long written;                          // quadros entregues ao track
    private long heard, heardAt, asked;                     // a última posição que o sistema disse, quando ela valia e quando se perguntou

    DeviceMix(File song, Lift own) throws IOException {
        this.song = song; this.own = own;
        open(0);
    }
    private void open(double from) throws IOException {
        if (blend != null) release();
        final Blend b = blend = new Blend(new Blend.Tape(), new Blend.Tape(), own, blend);      // recomeçar abre tudo de novo, e os pedais vão junto
        tap(song, b.mix); tap(own.file, b.stem);
        if (!b.mix.await(0.3, READY) || !b.stem.await(0.3, READY)) { release(); throw new IOException("o som não abriu a tempo"); }
        b.seek(from);
    }
    private static void tap(File f, Blend.Tape to) {
        Thread t = new Thread(() -> {
            try { new DeviceDecoder().pcm(f, v -> true, to); }
            catch (IOException | Transcriber.Refused e) { if (!"cancelada".equals(e.getMessage())) Log.w("Guitarrero", "misturador, " + f.getName() + ": " + e.getMessage()); }
            finally { to.finish(); }
        }, "fita");
        t.setDaemon(true); t.start();
    }

    /** Falso: a saída não abriu (o aparelho só dá algumas de cada vez, e a caixa de som pode estar trocando). Quem chamou toca a gravação sozinha. */
    synchronized boolean start(int ms) {
        try { return begin(ms); }
        catch (RuntimeException e) {
            Log.w("Guitarrero", "misturador: a saída não abriu: " + e);
            AudioTrack t = track;
            track = null; over = true;
            if (t != null) t.release();
            return false;
        }
    }
    private boolean begin(int ms) {
        stop();
        base = ms / 1000.0; speed = 1; over = false; written = heard = asked = 0;
        if (!blend.seek(base)) try { open(base); } catch (IOException e) { Log.w("Guitarrero", "misturador: " + e); over = true; return false; }
        final int rate = blend.mix.rate, out = AudioFormat.CHANNEL_OUT_STEREO, pcm = AudioFormat.ENCODING_PCM_16BIT, size = Math.max(AudioTrack.getMinBufferSize(rate, out, pcm) * 2, rate * AHEAD / 1000 * 4);
        final AudioTrack t = track = new AudioTrack(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build(),
            new AudioFormat.Builder().setSampleRate(rate).setChannelMask(out).setEncoding(pcm).build(), size, AudioTrack.MODE_STREAM, android.media.AudioManager.AUDIO_SESSION_ID_GENERATE);
        t.setVolume(volume);
        int near = trim(t, rate * NEAR / 1000);
        t.play();
        final Blend b = blend;
        Thread w = new Thread(() -> write(t, b, near), "misturador");
        w.setDaemon(true); w.start();
        return true;
    }
    // O instrumento some no erro e volta no acerto (#185): com muito som adiantado, isso chegaria tarde. Começa com pouco, e só cresce se a saída engasgar.
    // As duas chamadas são do Android 7, e aqui se compila com a API 23. Devolve quanto ficou; 0: o aparelho não deixa, e fica o tamanho todo
    private static int trim(AudioTrack t, int frames) {
        try { return Math.max(0, (Integer) AudioTrack.class.getMethod("setBufferSizeInFrames", int.class).invoke(t, frames)); }
        catch (ReflectiveOperationException e) { return 0; }
    }
    private static int hiccups(AudioTrack t) {
        try { return (Integer) AudioTrack.class.getMethod("getUnderrunCount").invoke(t); }
        catch (ReflectiveOperationException e) { return 0; }
    }
    private void write(AudioTrack t, Blend b, int near) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO);
        short[] buf = new short[1024];
        int late = 0, turn = 0;
        try {
            while (track == t) {
                int n;
                synchronized (b) { if (track != t) break; n = b.read(buf, buf.length / 2); }
                if (n < 0) { t.stop(); break; }             // o que já foi escrito ainda toca até o fim
                if (n == 0) { Thread.sleep(4); continue; }
                if (near > 0 && ++turn % 8 == 0) {
                    int now = hiccups(t);
                    if (now > late) { int more = trim(t, near + b.mix.rate / 50); if (more <= near) near = 0; else near = more; late = now; Log.i("Guitarrero", "misturador: engasgou, " + near + " quadros adiantados"); }
                }
                int got = t.write(buf, 0, n * 2);
                if (got < 0) { Log.w("Guitarrero", "misturador: a saída caiu, " + got); if (written > 0) start(position()); break; }      // trocou de caixa de som: outra saída, do mesmo lugar
                synchronized (this) { if (track == t) written += got / 2; }
            }
            synchronized (this) { if (track == t) over = true; }
            while (track == t) Thread.sleep(50);
        } catch (InterruptedException | RuntimeException e) { Log.w("Guitarrero", "misturador: " + e); }
        synchronized (this) { if (track == t) { track = null; over = true; } }       // quem pergunta a posição não pode achar uma saída já solta
        t.release();
    }
    synchronized void stop() {
        AudioTrack t = track;
        track = null;
        if (t != null) try { t.pause(); t.flush(); } catch (IllegalStateException e) { Log.w("Guitarrero", "misturador: " + e); }
    }
    synchronized void release() { stop(); blend.mix.close(); blend.stem.close(); }

    synchronized boolean playing() { return track != null && !over; }
    /** ms da música saindo na caixa agora. */
    synchronized int position() {
        long now = System.nanoTime();
        int rate = blend.mix.rate;
        if (track != null && (heard == 0 || now - asked > POLL * 1_000_000L)) {
            AudioTimestamp s = new AudioTimestamp();
            asked = now;
            if (track.getTimestamp(s) && s.framePosition > 0) { heard = s.framePosition; heardAt = s.nanoTime; }
        }
        double done = heard == 0 ? 0 : Math.min(written, heard + (now - heardAt) / 1e9 * rate * speed) / rate;      // se a saída engasga, não passa do que ela recebeu
        return (int) Math.round((base + done) * 1000);
    }
    /** Muda a velocidade da saída; a conta dos quadros continua sendo a da música. */
    synchronized void speed(float v) {
        if (track == null) return;
        position(); if (heard != 0) { long now = System.nanoTime(); heard += Math.round((now - heardAt) / 1e9 * blend.mix.rate * speed); heardAt = now; }      // o que passou foi na velocidade de antes
        if (track.setPlaybackRate(Math.round(blend.mix.rate * v)) != AudioTrack.SUCCESS) throw new IllegalStateException("a saída recusou");
        speed = v;
    }
    synchronized void volume(float v) { volume = v; if (track != null) track.setVolume(v); }
    void blue(boolean on) { blend.blue(on); }
    void missed(boolean on) { blend.missed(on); }
    void pedals(java.util.List<org.json.JSONArray> l, org.json.JSONObject amp, boolean drums) { blend.pedals(l, amp, drums); }
    void choir(int semi) { blend.choir(semi); }
    boolean sung() { return own.sung; }
    void sway(boolean held, double bend) { blend.sway(held, bend); }
    void gesture(int kind, double len) { blend.gesture(kind, len); }
    void turn(double part, boolean won) { blend.turn(part, won); }
    void cut() { blend.cut(); }
    synchronized void echo(int effect, float level) { if (track != null) { if (effect != 0) track.attachAuxEffect(effect); track.setAuxEffectSendLevel(level); } }
}
