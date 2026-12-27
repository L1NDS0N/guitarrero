package br.guitarrero;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.SoundPool;
import android.media.audiofx.EnvironmentalReverb;
import android.os.SystemClock;
import android.util.Log;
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
    private int late;                                       // ms entre mandar tocar e o som andar, medido a cada largada; negativo: já começa adiante
    private boolean learned;
    private boolean other, open;                            // os dois gritos se revezam; a música está aberta
    private EnvironmentalReverb hall;
    private int amb, missStream;
    private long missAt;
    final Clock clock = new Clock();
    private float rate = 1, set = 1;                          // velocidade da música; no relógio, o tempo do sistema anda por ela
    private long since;

    // PlaybackParams é da API 23: numa classe à parte, o Android 5 nunca a carrega
    private static final class Slow { static void set(MediaPlayer m, float r) { m.setPlaybackParams(new android.media.PlaybackParams().allowDefaults().setPitch(1).setSpeed(r)); } }
    @Override public boolean slows() { return android.os.Build.VERSION.SDK_INT >= 23; }
    private long tick() { long t = SystemClock.elapsedRealtime(); return rate == 1 ? t : since + Math.round((t - since) * (double) rate); }
    private void roll() {                                   // a velocidade só pega com a música andando, e fica no tocador até trocar
        mp.start();
        if (rate != set) try { Slow.set(mp, rate); set = rate; } catch (RuntimeException e) { rate = 1; }
    }

    DeviceSound(Context ctx) throws IOException {
        this.ctx = ctx;
        late = kept().getInt("largada", 80);
        AudioAttributes game = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        pool = new SoundPool.Builder().setMaxStreams(6).setAudioAttributes(game).build();
        for (String n : new String[] {"miss", "miss2", "go", "ambience", "starpower", "gameover", "fim", "cem"})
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
            mp = m; set = 1;
        } catch (IOException | RuntimeException e) {
            m.release();
            throw new IOException(e);
        }
    }

    private void free() { playing = open = false; if (mp != null) mp.release(); mp = null; }
    synchronized void release() { free(); if (hall != null) hall.release(); pool.release(); }

    @Override public synchronized void start(int ms) { start(ms, 1); }
    @Override public synchronized void start(int ms, float speed) {
        if (mp == null) return;
        rate = slows() ? speed : 1;
        duck(false);
        volume();
        mp.seekTo(Math.max(0, ms - silence));
        waiting = ms < silence - late;
        if (!waiting) roll();
        playing = true;
        learned = rate != 1;                                // devagar, no editor, o atraso não serve de medida
        since = SystemClock.elapsedRealtime();
        clock.start(waiting ? ms : ms - late, since);
    }
    @Override public synchronized void stop() { wide(false); if (mp != null && playing && !waiting) mp.pause(); playing = false; }
    @Override public synchronized boolean playing() { return playing; }

    @Override public synchronized double position() {
        long t = tick();
        if (mp != null && playing && waiting && clock.at(t) >= silence - late) { float r = rate; roll(); waiting = false; if (rate != r) clock.start(silence - late, t = tick()); clock.settle(t); }
        else if (mp != null && playing && !waiting && mp.isPlaying()) clock.read(mp.getCurrentPosition() + silence, t);
        if (playing && !waiting && !learned && !clock.launching()) {
            learned = true;
            late = (int) Math.max(-1500, Math.min(500, late - clock.slid));
            kept().edit().putInt("largada", late).apply();
            Log.i("Guitarrero", "SOM largada corrigida em " + Math.round(clock.slid) + " ms, atraso " + late + " ms (" + clock.first.toString().trim() + ")");
        }
        return clock.at(t);
    }
    private android.content.SharedPreferences kept() { return ctx.getSharedPreferences("som", Context.MODE_PRIVATE); }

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

    @Override public synchronized void ambience(boolean on) {
        if (on && amb == 0) amb = pool.play(fx.get("ambience"), 0.35f, 0.35f, 0, -1, 1);
        else if (!on && amb != 0) { pool.stop(amb); amb = 0; }
    }
}
