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
    private boolean playing, ducked, waiting;               // waiting: no silêncio da largada, a música ainda vai começar
    private int silence;
    private int amb, missStream;
    private long missAt;
    final Clock clock = new Clock();

    DeviceSound(Context ctx) throws IOException {
        this.ctx = ctx;
        AudioAttributes game = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        pool = new SoundPool.Builder().setMaxStreams(6).setAudioAttributes(game).build();
        for (String n : new String[] {"miss", "ambience", "starpower", "gameover"})
            try (AssetFileDescriptor f = ctx.getAssets().openFd("sfx/" + n + ".ogg")) { fx.put(n, pool.load(f, 1)); }
    }

    @Override public synchronized void load(String asset, File file, int silence) throws IOException {
        free();
        this.silence = silence;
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
        mp.seekTo(Math.max(0, ms - silence));
        waiting = ms < silence;
        if (!waiting) mp.start();
        playing = true;
        clock.start(ms, SystemClock.elapsedRealtime());
    }
    @Override public synchronized void stop() { if (mp != null && playing && !waiting) mp.pause(); playing = false; }
    @Override public synchronized boolean playing() { return playing; }

    @Override public synchronized double position() {
        long t = SystemClock.elapsedRealtime();
        if (mp != null && playing && waiting && clock.at(t) >= silence) { mp.start(); waiting = false; clock.settle(t); }
        else if (mp != null && playing && !waiting && mp.isPlaying()) clock.read(mp.getCurrentPosition() + silence, t);
        return clock.at(t);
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
