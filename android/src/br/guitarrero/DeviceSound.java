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
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** MediaPlayer para a música, que é o relógio da partida, ou DeviceMix quando ela tem a faixa do instrumento, e SoundPool para os efeitos. */
final class DeviceSound implements Sound {
    private final Context ctx;
    private final SoundPool pool;
    private final Map<String, Integer> fx = new HashMap<>();
    private MediaPlayer mp;                                 // um dos dois toca a música; o outro é null
    private DeviceMix mix;
    private String asset;                                   // a gravação aberta, para tocar sem o misturador se ele falhar
    private File file;
    private int from;                                       // de onde o misturador vai largar
    private boolean playing, ducked, waiting;               // waiting: no silêncio da largada, a música ainda vai começar
    private float under = 1;                                // volume da música com alguém falando
    private int silence;
    private int late;                                       // ms entre mandar tocar e o som andar, medido a cada largada; negativo: já começa adiante
    private boolean learned;
    private boolean open;                                   // a música está aberta
    private EnvironmentalReverb hall;
    private boolean want, away, calmed;                     // a noite foi pedida; o jogo está fora da tela; a prévia toca
    private int crickets, fire, near;                       // a noite do menu: os dois laços e o bicho da vez
    private String beast = Math.random() < 0.5 ? "coruja" : "angola";
    private final android.os.Handler night = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Cries cries = new Cries(new Cries.Out() {
        public int play(String name, float rate, float vol) { return pool.play(fx.get(name), vol, vol, 1, 0, rate); }
        public void stop(int id) { pool.stop(id); }
    });
    final Clock clock = new Clock();
    private float rate = 1, set = 1;                          // velocidade da música; no relógio, o tempo do sistema anda por ela
    private long since, turned;                             // since: hora do sistema na última troca de velocidade; turned: a do relógio da música ali
    private boolean fixed;                                  // o aparelho não deixou mudar a velocidade no meio

    // PlaybackParams é da API 23: numa classe à parte, o Android 5 nunca a carrega
    private static final class Slow { static void set(MediaPlayer m, float r, float pitch) { m.setPlaybackParams(new android.media.PlaybackParams().allowDefaults().setPitch(pitch).setSpeed(r)); } }
    @Override public boolean slows() { return android.os.Build.VERSION.SDK_INT >= 23; }
    private long tick() { long t = SystemClock.elapsedRealtime(); return rate == 1 && turned == since ? t : turned + Math.round((t - since) * (double) rate); }
    private boolean none() { return mp == null && mix == null; }
    private String learnt() { return mix == null ? "largada" : "largada-soma"; }        // cada tocador tem o seu atraso
    private void roll() {                                   // a velocidade só pega com a música andando, e fica no tocador até trocar
        if (mix != null) {
            if (mix.start(from)) return;
            mix.release(); mix = null;
            try { mp = opened(ctx, asset, file); } catch (IOException e) { Log.w("Guitarrero", "ERRO sem som: " + e); return; }       // a música toca sem a faixa do instrumento (#283)
            set = 1; learned = true; volume();
            mp.seekTo(from);
        }
        mp.start();
        if (rate != set) try { Slow.set(mp, rate, 1); set = rate; } catch (RuntimeException e) { rate = 1; }
    }

    DeviceSound(Context ctx) throws IOException {
        this.ctx = ctx;
        AudioAttributes game = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        pool = new SoundPool.Builder().setMaxStreams(12).setAudioAttributes(game).build();
        List<String> all = new ArrayList<>(Arrays.asList("taca", "taca-saci", "taca-et", "taca-lobisomem", "azul", "roxo", "ambience", "gameover", "snap", "wrong", "fim", "cem", "uivo", "alavanca", "volta", "fogueira", "coruja", "angola"));
        for (String n : Cries.SCREAMS) { all.add(n); for (String v : Cries.VOICES) all.add(n + "-" + v); }
        for (int i = 0; i < Clicks.WAYS.length; i++) for (int k = 1; k <= Clicks.WAYS[i]; k++) all.add("nav-" + Clicks.ORDER.get(i) + (Clicks.WAYS[i] > 1 ? "" + k : ""));      // curtos: cabem todos na memória, e saem das mesmas 12 vagas
        tema = new DeviceTheme(ctx.getNoBackupFilesDir());
        pool.setOnLoadCompleteListener((p, id, bad) -> { if (bad != 0) Log.e("Guitarrero", "ERRO som que não abriu: " + id); dusk(); });      // o menu pode abrir antes de os sons chegarem
        for (String n : all) try (AssetFileDescriptor f = ctx.getAssets().openFd("sfx/" + n + ".ogg")) { fx.put(n, pool.load(f, 1)); }
    }

    private MediaPlayer peek;                               // a prévia do menu: nunca soa junto com a partida
    private int peekTurn;
    private boolean peekEnd;
    private static MediaPlayer opened(Context ctx, String asset, File file) throws IOException {
        MediaPlayer m = new MediaPlayer();
        try {
            m.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            if (file != null) m.setDataSource(file.getPath());
            else try (AssetFileDescriptor f = ctx.getAssets().openFd(asset)) { m.setDataSource(f.getFileDescriptor(), f.getStartOffset(), f.getLength()); }
            m.prepare();
            return m;
        } catch (IOException | RuntimeException e) {
            m.release();
            throw new IOException(e);
        }
    }
    @Override public void peekOpen(int turn, String asset, File file) throws IOException {
        MediaPlayer m = opened(ctx, asset, file);           // fora da tranca: abrir demora, e o desenho não espera
        synchronized (this) {
            if (turn < peekTurn) { m.release(); return; }
            peekClose(0);
            peek = m; peekTurn = turn; peekEnd = false;
            m.setOnCompletionListener(x -> { synchronized (this) { if (x == peek) peekEnd = true; } });
        }
    }
    @Override public synchronized void peekAt(int ms) { if (peek == null) return; peekEnd = false; peek.seekTo(ms); peek.start(); Log.i("Guitarrero", "PREVIA toca em " + ms); }
    @Override public synchronized void peekPause() { if (peek != null && peek.isPlaying()) peek.pause(); }
    @Override public synchronized void peekClose(int turn) { if (peek == null || turn != 0 && turn != peekTurn) return; peek.release(); peek = null; Log.i("Guitarrero", "PREVIA parou"); }
    @Override public synchronized int peekPos() { return peek == null ? 0 : peekEnd ? Integer.MAX_VALUE : peek.getCurrentPosition(); }
    @Override public synchronized void hushNight(boolean on) { calmed = on; dusk(); }

    @Override public synchronized void load(String asset, File file, int silence, Lift own) throws IOException {
        peekClose(0);
        free();
        this.asset = asset; this.file = file;
        this.silence = silence;
        if (own != null && file != null && android.os.Build.VERSION.SDK_INT >= 26) try { mix = new DeviceMix(file, own); mix.pedals(chains, amp, drums); Log.i("Guitarrero", "SOM com a faixa do instrumento"); }
        catch (IOException | RuntimeException e) { Log.w("Guitarrero", "sem a faixa do instrumento: " + e); }        // toca como sempre
        late = kept().getInt(learnt(), 80);
        if (mix != null) return;
        mp = opened(ctx, asset, file); set = 1;
    }

    private void free() { playing = open = false; if (mp != null) mp.release(); if (mix != null) mix.release(); mp = null; mix = null; }
    synchronized void release() { free(); peekClose(0); want = false; night.removeCallbacksAndMessages(null); tema.close(); hear(null, null, ""); if (hall != null) hall.release(); pool.release(); }

    @Override public synchronized void start(int ms) { start(ms, 1); }
    @Override public synchronized void start(int ms, float speed) {
        if (none()) return;
        rate = slows() && mix == null ? speed : 1;
        duck(false);
        volume();
        from = Math.max(0, ms - silence);
        if (mp != null) mp.seekTo(from);
        waiting = ms < silence - late;
        playing = true;
        learned = rate != 1;                                // devagar, no editor, o atraso não serve de medida
        if (!waiting) roll();
        since = turned = SystemClock.elapsedRealtime();
        clock.start(waiting ? ms : ms - late, since);
    }
    /** Na sala, para a música chegar à hora combinada. O tom acompanha, sem esticar o som, e com até 2% mal se nota. Na largada o relógio ainda procura o som: espera. */
    @Override public synchronized void pace(float v) {
        if (v == rate || fixed || none() || !playing || waiting || clock.launching() || !(mix != null ? mix.playing() : mp.isPlaying())) return;
        try { if (mix != null) mix.speed(v); else Slow.set(mp, v, v); }
        catch (RuntimeException e) { fixed = true; Log.w("Guitarrero", "a velocidade não muda no meio: " + e); return; }
        turned = tick(); since = SystemClock.elapsedRealtime(); rate = v;
        if (mix == null) set = v;
        Log.i("Guitarrero", "SALA música a " + v);
    }
    @Override public synchronized void stop() { wide(false); cries.hush(); lever(3, 0); if (playing && !waiting) { if (mix != null) mix.stop(); else if (mp != null) mp.pause(); } playing = false; }
    private java.util.List<org.json.JSONArray> chains = java.util.Collections.emptyList();
    private org.json.JSONObject amp;
    private boolean drums;
    private DeviceRig rig;
    @Override public synchronized void pedals(java.util.List<org.json.JSONArray> l, org.json.JSONObject a, boolean d) { chains = l; amp = a; drums = d; if (mix != null) mix.pedals(l, a, d); }
    @Override public synchronized void sway(boolean held, double bend) { if (mix != null) mix.sway(held, bend); }
    @Override public synchronized boolean gesturing() { return mix != null && !mix.sung(); }
    @Override public synchronized void choir(int semi) { if (mix != null) mix.choir(semi); }
    @Override public synchronized void gesture(int kind, double len) { if (mix != null) mix.gesture(kind, len); }
    @Override public synchronized void turn(double part, boolean won) { if (mix != null) mix.turn(part, won); }
    @Override public synchronized void cut() { if (mix != null) mix.cut(); }
    @Override public synchronized void hear(java.util.List<org.json.JSONArray> l, org.json.JSONObject a, String part) {
        if (l == null) { if (rig != null) rig.stop(); rig = null; }
        else if (rig != null && rig.on()) rig.set(l, a);
        else rig = new DeviceRig(l, a, part);
        tune();
    }
    @Override public synchronized void lean(double bend) { if (rig != null) rig.lean(bend); }
    @Override public synchronized boolean playing() { return playing; }

    @Override public synchronized double position() {
        long t = tick();
        if (!none() && playing && waiting && clock.at(t) >= silence - late) { float r = rate; roll(); waiting = false; if (rate != r) clock.start(silence - late, t = tick()); clock.settle(t); }
        else if (playing && !waiting && (mix != null ? mix.playing() : mp != null && mp.isPlaying())) clock.read((mix != null ? mix.position() : mp.getCurrentPosition()) + silence, t);
        if (playing && !waiting && !learned && !clock.launching()) {
            learned = true;
            late = (int) Math.max(-1500, Math.min(500, late - clock.slid));
            kept().edit().putInt(learnt(), late).apply();
            Log.i("Guitarrero", "SOM largada corrigida em " + Math.round(clock.slid) + " ms, atraso " + late + " ms (" + clock.first.toString().trim() + ")");
        }
        return clock.at(t);
    }
    private android.content.SharedPreferences kept() { return ctx.getSharedPreferences("som", Context.MODE_PRIVATE); }

    @Override public synchronized void duck(boolean on) {
        if (none() || (on == ducked && playing)) return;
        ducked = on;
        if (mix != null) mix.missed(on);
        volume();
    }
    private void volume() { float v = (!ducked ? 1 : mix != null ? Lift.REST : Lift.ALONE) * under; if (mix != null) mix.volume(v); else mp.setVolume(v, v); }
    @Override public synchronized void lower(boolean on) { under = on ? 0.45f : 1; if (!none()) volume(); tune(); }

    @Override public synchronized void fx(String name, float rate, float vol) {
        long t = SystemClock.elapsedRealtime();
        if (name.equals("miss")) cries.miss(t, rate, vol > 0);
        else if (name.equals("snap")) cries.snap(t);
        else if (name.equals("uivo")) cries.howl(t, rate, vol);
        else if (name.equals("fim") || name.equals("cem") || name.equals("azul") || name.equals("roxo") || name.startsWith("taca-")) cries.end(t, name, vol);
        else pool.play(fx.get(name), vol, vol, 1, 0, rate);
    }

    private int bar, back;                                  // a alavanca que está soando, e a volta dela, que ninguém interrompe a não ser stop
    @Override public synchronized void lever(int way, int semis) {
        if (bar != 0) pool.stop(bar);
        if (way == 3 && back != 0) pool.stop(back);
        int id = way == 3 ? 0 : pool.play(fx.get(way == 1 ? "alavanca" : "volta"), 0.3f, 0.3f, 1, 0, (float) Math.pow(2, semis / 12.0));
        bar = way == 1 ? id : 0; if (way > 1) back = id;
    }

    /** A reverberação do aparelho entra por cima da música, que segue inteira e no tempo. Nem todo aparelho tem. */
    @Override public synchronized void wide(boolean on) {
        if (on == open) return;
        open = on;
        if (none()) return;
        if (mix != null) mix.blue(on);
        try {
            if (hall == null) {
                hall = new EnvironmentalReverb(0, 0);
                hall.setRoomLevel((short) -300); hall.setRoomHFLevel((short) -500);
                hall.setDecayTime(1700); hall.setDecayHFRatio((short) 700);
                hall.setReflectionsLevel((short) -1800); hall.setReverbLevel((short) 200); hall.setReverbDelay(20);
                hall.setDiffusion((short) 1000); hall.setDensity((short) 1000);
                hall.setEnabled(true);
            }
            if (mix != null) mix.echo(on ? hall.getId() : 0, on ? 0.8f : 0);
            else { if (on) mp.attachAuxEffect(hall.getId()); mp.setAuxEffectSendLevel(on ? 0.8f : 0); }
        } catch (RuntimeException e) { hall = null; }
    }

    /** A noite, só no menu: grilos quase imperceptíveis, fogueira, e de vez em quando um bicho, de um lado qualquer. Igual a web/js/sound.js. */
    @Override public synchronized void ambience(boolean on) { want = on; dusk(); }
    /** O jogo saiu da tela, ou voltou: a noite se cala, e volta se ainda for a hora dela. */
    synchronized void away(boolean on) { away = on; dusk(); }
    private final DeviceTheme tema;                         // a música do menu: anda com a noite, e se cala com a prévia da pedaleira ou de uma música
    private int level;
    @Override public synchronized void theme(int l) { level = l; tune(); }
    private void tune() { tema.want(want && !away && !calmed && rig == null ? DeviceTheme.VOLUME[level] * under : 0); }
    private synchronized void dusk() {
        tune();
        boolean was = crickets != 0 || fire != 0;
        if (!want || away || calmed) {
            for (int id : new int[] {crickets, fire, near}) if (id != 0) pool.stop(id);
            crickets = fire = near = 0; night.removeCallbacksAndMessages(null);
            if (was) Log.i("Guitarrero", "NOITE calada");
            return;
        }
        if (crickets == 0) crickets = pool.play(fx.get("ambience"), 0.05f, 0.05f, 0, -1, 1);
        if (fire == 0) fire = pool.play(fx.get("fogueira"), 0.3f, 0.3f, 0, -1, 1);
        if (!was && (crickets != 0 || fire != 0)) { Log.i("Guitarrero", "NOITE ligada"); night.postDelayed(this::call, 8000 + (long) (Math.random() * 12000)); }
    }
    private synchronized void call() {
        if (!want || away || calmed) return;                // já esperava a vez quando a música começou
        float vol = beast.equals("coruja") ? 0.12f : 0.1f, side = (float) (Math.random() * 1.6 - 0.8);
        near = pool.play(fx.get(beast), vol * Math.min(1, 1 - side), vol * Math.min(1, 1 + side), 0, 0, 0.95f + (float) Math.random() * 0.1f);
        beast = beast.equals("coruja") ? "angola" : "coruja";
        night.postDelayed(this::call, 20000 + (long) (Math.random() * 25000));
    }
}
