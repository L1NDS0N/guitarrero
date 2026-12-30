package br.guitarrero;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.util.Log;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;

/** A trilha do menu (#190; tools/trilha.py), igual a theme em web/js/sound.js. Não cabe no APK: Nets a baixa uma vez, e sem internet fica só a noite.
 *  O MediaPlayer deixa um vão na volta; aqui o arquivo é aberto enquanto toca, e o fim de uma volta emenda no começo da outra na mesma amostra. */
final class DeviceTheme {
    static final float[] VOLUME = {0, 0.2f, 0.4f, 0.7f};    // de cada escolha em Opções
    static final double LAP = 1600 / 17.0, SPARE = 0.15;    // segundos de uma volta, e a sobra pulada no começo do arquivo
    static final int SIZE = 1137311;
    static final String SUM = "1bfa4fe888e753bffd70ff9637adbf2a826b492e5a335cdae860e971d7ef9dd9";
    private static final float STEP = 0.03f;                // o volume anda isto a cada 40 ms: entra e sai de mansinho

    private final File dir;
    private final Handler hand = new Handler(Looper.getMainLooper());       // só dela: a noite do menu esvazia o seu ao calar, e a trilha seguiria tocando fora da tela
    private float goal, now;
    private volatile Thread me;                             // a que toca; quem não é mais ela para sozinha
    private AudioTrack track;
    private final Runnable fade = this::fade;

    DeviceTheme(File home) { dir = new File(home, "trilha"); }

    /** O volume pedido; 0 cala e para. */
    synchronized void want(float vol) {
        goal = vol;
        if (goal > 0 && me == null) { me = new Thread(this::run, "trilha"); me.setDaemon(true); me.start(); }
        hand.removeCallbacks(fade); hand.post(fade);
    }
    synchronized void close() { goal = now = 0; quit(); }
    private void quit() {
        me = null;
        if (track != null) try { track.pause(); track.flush(); } catch (IllegalStateException e) { Log.w("Guitarrero", "trilha: " + e); }
        track = null;
    }
    private synchronized void fade() {
        if (track == null && goal > 0) return;              // ainda baixando ou abrindo: quem abre chama de novo
        now += Math.max(-STEP, Math.min(STEP, goal - now));
        if (track != null) track.setVolume(now);
        if (now != goal) hand.postDelayed(fade, 40);
        else if (goal == 0 && me != null) { quit(); Log.i("Guitarrero", "TRILHA calada"); }
    }

    private void run() {
        Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO);
        final Thread mine = Thread.currentThread();
        final Lap lap = new Lap(mine);
        try {
            File f = new File(dir, "tema.mp3." + SUM.substring(0, 12));
            if (f.length() != SIZE) try (InputStream in = Nets.open(dir, "tema.mp3", SIZE, SUM)) { byte[] b = new byte[16384]; while (in.read(b) >= 0 && me == mine) { /* quem lê até o fim deixa guardado */ } }
            while (me == mine) {
                lap.at = 0; lap.over = false;
                try { new DeviceDecoder().pcm(f, v -> me == mine && !lap.over, lap); }
                catch (Transcriber.Refused e) { if (!lap.over && me == mine) throw new IOException(e.getMessage()); }
            }
        } catch (IOException | RuntimeException e) { Log.w("Guitarrero", "trilha do menu: " + e); }
        synchronized (this) { if (me == mine) { me = null; track = null; now = 0; } }        // não deu: a próxima volta ao menu tenta de novo
        if (lap.out != null) lap.out.release();
    }

    /** Recebe o som aberto e entrega ao aparelho só a volta, sem as sobras. */
    private final class Lap implements Studio.Pcm {
        final Thread mine;
        AudioTrack out;
        long at;
        boolean over;
        Lap(Thread mine) { this.mine = mine; }
        @Override public void add(short[] pcm, int len, int channels, int rate) {
            if (out == null && !open(channels, rate)) return;
            long first = Math.round(SPARE * rate), last = first + Math.round(LAP * rate);
            int n = len / channels, a = (int) Math.max(0, Math.min(n, first - at)), b = (int) Math.max(a, Math.min(n, last - at));
            for (int done = a * channels; done < b * channels && me == mine; ) {
                int got = out.write(pcm, done, b * channels - done);
                if (got < 0) throw new IllegalStateException("a saída caiu, " + got);
                done += got;
            }
            at += n;
            over |= at >= last;
        }
        private boolean open(int channels, int rate) {
            int in = channels == 1 ? AudioFormat.CHANNEL_OUT_MONO : AudioFormat.CHANNEL_OUT_STEREO, pcm = AudioFormat.ENCODING_PCM_16BIT;
            synchronized (DeviceTheme.this) {
                if (me != mine) return false;
                out = new AudioTrack(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build(),
                    new AudioFormat.Builder().setSampleRate(rate).setChannelMask(in).setEncoding(pcm).build(),
                    Math.max(AudioTrack.getMinBufferSize(rate, in, pcm), rate * channels * 2), AudioTrack.MODE_STREAM, android.media.AudioManager.AUDIO_SESSION_ID_GENERATE);      // um segundo adiantado cobre a hora de reabrir o arquivo
                track = out; now = 0;
                out.setVolume(0); out.play();
                hand.post(fade);
            }
            Log.i("Guitarrero", "TRILHA ligada");
            return true;
        }
    }
}
