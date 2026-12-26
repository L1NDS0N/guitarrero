package br.guitarrero;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.SoundPool;
import android.media.audiofx.EnvironmentalReverb;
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
    private float under = 1;                                // volume da música com alguém falando
    private int silence;
    private boolean other, open;                            // os dois gritos se revezam; a música está aberta
    private EnvironmentalReverb hall;
    private int amb, missStream;
    private long missAt;
    final Clock clock = new Clock();

    DeviceSound(Context ctx) throws IOException {
        this.ctx = ctx;
        AudioAttributes game = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        pool = new SoundPool.Builder().setMaxStreams(6).setAudioAttributes(game).build();
        for (String n : new String[] {"miss", "miss2", "go", "ambience", "starpower", "gameover"})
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

    private void free() { playing = open = false; if (mp != null) mp.release(); mp = null; }
    synchronized void release() { free(); memeStop(); if (hall != null) hall.release(); pool.release(); }

    @Override public synchronized void start(int ms) {
        if (mp == null) return;
        duck(false);
        volume();
        mp.seekTo(Math.max(0, ms - silence));
        waiting = ms < silence;
        if (!waiting) mp.start();
        playing = true;
        clock.start(ms, SystemClock.elapsedRealtime());
    }
    @Override public synchronized void stop() { wide(false); if (mp != null && playing && !waiting) mp.pause(); playing = false; }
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
        volume();
    }
    private void volume() { float v = (ducked ? 0.2f : 1) * under; mp.setVolume(v, v); }
    @Override public synchronized void lower(boolean on) { under = on ? 0.45f : 1; if (mp != null) volume(); }

    @Override public synchronized void fx(String name, float rate, float vol) {
        long t = SystemClock.elapsedRealtime();
        if (name.equals("miss")) {                          // o "IUUUH!" não atropela o anterior
            if (t - missAt < 450) return;
            missAt = t;
            pool.stop(missStream);
        }
        int s = pool.play(fx.get(name.equals("miss") && (other = !other) ? "miss2" : name), vol, vol, 1, 0, rate);
        if (name.equals("miss")) missStream = s;
    }

    /** A reverberação do aparelho entra por cima da música, que segue inteira e no tempo. Nem todo aparelho tem. */
    @Override public synchronized void wide(boolean on) {
        if (on == open) return;
        open = on;
        if (mp == null) return;
        try {
            if (hall == null) {
                hall = new EnvironmentalReverb(0, 0);
                hall.setRoomLevel((short) -300); hall.setRoomHFLevel((short) -500);
                hall.setDecayTime(1700); hall.setDecayHFRatio((short) 700);
                hall.setReflectionsLevel((short) -1800); hall.setReverbLevel((short) 200); hall.setReverbDelay(20);
                hall.setDiffusion((short) 1000); hall.setDensity((short) 1000);
                hall.setEnabled(true);
            }
            if (on) mp.attachAuxEffect(hall.getId());
            mp.setAuxEffectSendLevel(on ? 0.8f : 0);
        } catch (RuntimeException e) { hall = null; }
    }

    // O meme tem tocador e tranca próprios: nada dele segura o relógio da música, nem pede o foco de áudio
    private final Object memeLock = new Object();
    private MediaPlayer meme;
    @Override public void meme(File f, float vol, Alive a) throws IOException {
        MediaPlayer m = new MediaPlayer();
        try {
            m.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            m.setDataSource(f.getPath());
            m.setVolume(vol, vol);
            m.prepare();
            synchronized (memeLock) {
                if (!a.yes()) { m.release(); return; }
                memeStop();
                m.start();
                meme = m;
            }
        } catch (IOException | RuntimeException e) { m.release(); throw new IOException(e); }
    }
    @Override public boolean memeOn() { synchronized (memeLock) { try { return meme != null && meme.isPlaying(); } catch (IllegalStateException e) { return false; } } }
    @Override public void memeStop() { synchronized (memeLock) { if (meme != null) meme.release(); meme = null; } }

    @Override public synchronized void ambience(boolean on) {
        if (on && amb == 0) amb = pool.play(fx.get("ambience"), 0.35f, 0.35f, 0, -1, 1);
        else if (!on && amb != 0) { pool.stop(amb); amb = 0; }
    }
}
