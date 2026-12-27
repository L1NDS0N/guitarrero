package br.guitarrero;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Toca um meme direto do endereço, num tocador à parte da música e noutra linha: nem o relógio nem o desenho esperam a rede. Nada é guardado. */
final class DeviceMeme implements Memes.Player {
    private final Context ctx;
    private final ExecutorService line = Executors.newSingleThreadExecutor(r -> { Thread t = new Thread(r, "meme"); t.setDaemon(true); return t; });
    private MediaPlayer mp;                                 // só na linha do meme
    private volatile int state = OVER, turn;
    private volatile float volume;

    DeviceMeme(Context ctx) { this.ctx = ctx; }

    @Override public synchronized void play(String url, float v) {
        final int me = ++turn;
        volume = v;
        state = LOADING;
        line.execute(() -> {
            free();
            if (me != turn) return;
            MediaPlayer m = mp = new MediaPlayer();
            Map<String, String> head = new HashMap<>();
            head.put("User-Agent", "rhythm-game/1.0");      // o padrão diria o modelo do aparelho
            head.put("android-allow-cross-domain-redirect", "0");      // só do MyInstants
            m.setOnPreparedListener(x -> line.execute(() -> { if (me != turn || mp != m) return; try { m.setVolume(volume, volume); m.start(); state = PLAYING; } catch (IllegalStateException e) { state = FAILED; } }));
            m.setOnCompletionListener(x -> { if (me == turn) state = OVER; });
            m.setOnErrorListener((x, a, b) -> { if (me == turn) state = FAILED; return true; });
            try {
                m.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                m.setDataSource(ctx, Uri.parse(url), head);
                m.prepareAsync();
            } catch (IOException | RuntimeException e) { if (me == turn) state = FAILED; }
        });
    }
    private void free() { if (mp != null) mp.release(); mp = null; }
    @Override public int state() { return state; }
    @Override public void volume(float v) { volume = v; line.execute(() -> { if (mp != null && state == PLAYING) try { mp.setVolume(v, v); } catch (IllegalStateException e) { /* acabou agora */ } }); }
    @Override public synchronized void stop() { turn++; state = OVER; line.execute(this::free); }
}
