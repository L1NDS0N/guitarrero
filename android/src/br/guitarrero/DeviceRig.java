package br.guitarrero;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.util.Log;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** A prévia da pedaleira: o trecho de Pedal.riff em repetição, com os pedais de agora. Cala sozinha se a tela para de mandar o balanço. */
final class DeviceRig {
    private static final int RATE = 44100, STEP = 512, ALONE = 700;       // ms sem notícia da tela
    private final String part;
    private volatile List<JSONArray> chains;
    private volatile JSONObject amp;
    private volatile boolean on = true;
    private volatile double bend;
    private volatile long seen = System.nanoTime();

    DeviceRig(List<JSONArray> l, JSONObject a, String part) {
        set(l, a); this.part = part;
        Thread t = new Thread(this::play, "previa");
        t.setDaemon(true); t.start();
    }
    void set(List<JSONArray> l, JSONObject a) { amp = a; chains = l; }
    boolean on() { return on; }
    void stop() { on = false; }
    void lean(double b) { bend = b; seen = System.nanoTime(); }

    private void play() {
        android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_AUDIO);
        int out = AudioFormat.CHANNEL_OUT_MONO, pcm = AudioFormat.ENCODING_PCM_16BIT;
        AudioTrack t = null;
        try {
            float[] x = Pedal.riff(RATE, part);
            t = new AudioTrack(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build(),
                new AudioFormat.Builder().setSampleRate(RATE).setChannelMask(out).setEncoding(pcm).build(), Math.max(AudioTrack.getMinBufferSize(RATE, out, pcm), STEP * 4), AudioTrack.MODE_STREAM, AudioManager.AUDIO_SESSION_ID_GENERATE);
            t.play();
            short[] buf = new short[STEP];
            List<JSONArray> made = null;
            JSONObject box = null;
            Pedal.Board b = null;
            for (int at = 0; on && System.nanoTime() - seen < ALONE * 1_000_000L; ) {
                if (made != chains || box != amp) b = new Pedal.Board(RATE, made = chains, box = amp, part.equals("bateria"));
                double to = bend;
                for (int i = 0; i < STEP; i++, at = (at + 1) % x.length) { b.step(x[at], true, to); buf[i] = (short) Math.round(Lift.soft((float) (b.a * 1.3)) * 32767); }
                if (t.write(buf, 0, STEP) < 0) break;
            }
        } catch (JSONException | RuntimeException e) { Log.w("Guitarrero", "prévia da pedaleira: " + e); }
        on = false;
        if (t != null) t.release();
    }
}
