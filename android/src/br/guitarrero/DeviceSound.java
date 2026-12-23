package br.guitarrero;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.SoundPool;
import android.os.SystemClock;
import java.io.File;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/** MediaPlayer para a música, que é o relógio da partida, e SoundPool para os efeitos. */
final class DeviceSound implements Sound {
    private final Context ctx;
    private final SoundPool pool;
    private final Map<String, Integer> fx = new HashMap<>();
    private MediaPlayer mp;
    private boolean playing, ducked;
    private int amb, missStream, last;
    private long missAt, startAt;
    private double base;                                    // posição = base + relógio do sistema
    private double smooth;
    private int odd;                                        // leituras seguidas muito longe do relógio
    double worst;                                           // maior desvio médio entre relógio e música, para o log do teste

    DeviceSound(Context ctx) throws IOException {
        this.ctx = ctx;
        AudioAttributes game = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        pool = new SoundPool.Builder().setMaxStreams(6).setAudioAttributes(game).build();
        for (String n : new String[] {"miss", "ambience", "starpower", "gameover"})
            try (AssetFileDescriptor f = ctx.getAssets().openFd("sfx/" + n + ".ogg")) { fx.put(n, pool.load(f, 1)); }
    }

    @Override public synchronized void load(String asset, File file) throws IOException {
        free();
        MediaPlayer m = new MediaPlayer();
        try {
            m.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            if (file != null) m.setDataSource(file.getPath());
            else try (AssetFileDescriptor f = ctx.getAssets().openFd(asset)) { m.setDataSource(f.getFileDescriptor(), f.getStartOffset(), f.getLength()); }
            m.prepare();
            mp = m;
        } catch (IOException | RuntimeException e) {
            m.release();
            throw new IOException(e);
        }
    }

    private void free() { playing = false; if (mp != null) mp.release(); mp = null; }
    synchronized void release() { free(); pool.release(); }

    @Override public synchronized void start(int ms) {
        if (mp == null) return;
        duck(false);
        mp.seekTo(ms);
        mp.start();
        playing = true;
        last = -1;
        worst = smooth = 0;
        odd = 0;
        startAt = SystemClock.elapsedRealtime();
        base = ms - startAt;
    }
    @Override public synchronized void stop() { if (mp != null && playing) mp.pause(); playing = false; }
    @Override public synchronized boolean playing() { return playing; }

    /** getCurrentPosition anda aos pulos: o relógio do sistema interpola e a música corrige aos poucos. */
    @Override public synchronized double position() {
        long t = SystemClock.elapsedRealtime();
        if (mp != null && playing) {
            int p = mp.getCurrentPosition();
            if (p != last) {
                last = p;
                double d = p - (base + t);
                boolean settling = t - startAt < 1200;
                smooth = settling ? d : smooth + (d - smooth) * 0.1;
                if (!settling) worst = Math.max(worst, Math.abs(smooth));
                odd = Math.abs(d) > 80 ? odd + 1 : 0;       // um salto isolado é leitura ruim; três são a música que mudou de lugar
                base += odd >= 3 || (settling && odd > 0) ? d : odd > 0 ? 0 : d * (settling ? 0.3 : 0.06);
            }
        }
        return base + t;
    }

    @Override public synchronized void duck(boolean on) {
        if (mp == null || (on == ducked && playing)) return;
        ducked = on;
        float v = on ? 0.2f : 1;
        mp.setVolume(v, v);
    }

    @Override public synchronized void fx(String name, float rate, float vol) {
        long t = SystemClock.elapsedRealtime();
        if (name.equals("miss")) {                          // o "IUUUH!" não atropela o anterior
            if (t - missAt < 450) return;
            missAt = t;
            pool.stop(missStream);
        }
        int s = pool.play(fx.get(name), vol, vol, 1, 0, rate);
        if (name.equals("miss")) missStream = s;
    }

    @Override public synchronized void ambience(boolean on) {
        if (on && amb == 0) amb = pool.play(fx.get("ambience"), 0.35f, 0.35f, 0, -1, 1);
        else if (!on && amb != 0) { pool.stop(amb); amb = 0; }
    }
}
