package br.guitarrero;

import android.app.Activity;
import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.os.Build;
import android.util.Log;

/** O microfone do aparelho -> blocos de som na memória, para afinar a voz (TunerScreen) e cantar (SingScreen). O da sala é outro, no WebVoice, e nunca está aberto junto: as duas só abrem fora das salas. */
final class DeviceMic implements Mic {
    private static final int RATE = 44100, STEP = 441;      // toda aparelhagem Android grava nesta taxa
    interface Ask { void ask(WebVoice.Answer to); }
    private final Activity act;
    private final Ask ask;
    private volatile Object turn;                           // a escuta de agora; trocar encerra a anterior
    DeviceMic(Activity act, Ask ask) { this.act = act; this.ask = ask; }

    static boolean has(Activity a) { return a.getPackageManager().hasSystemFeature("android.hardware.microphone"); }

    @Override public void open(Into to) { open(to, false); }
    @Override public void open(Into to, boolean clean) {
        final Object me = turn = new Object();
        act.runOnUiThread(() -> { if (me == turn) ask.ask(yes -> {
            if (me != turn) return;                         // desistiu enquanto o Android perguntava
            if (yes) new Thread(() -> listen(to, me, clean), "microfone").start();
            else { turn = null; to.fail("O microfone foi negado. Libere nas permissões do aparelho e toque de novo."); }
        }); });
    }
    @Override public void close() { turn = null; }

    private void listen(Into to, Object me, boolean clean) {
        android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_URGENT_AUDIO);
        AudioRecord r = null;
        AcousticEchoCanceler echo = null;
        boolean lost = false;
        try {
            int least = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            // VOICE_RECOGNITION: o som como ele é. Nas outras fontes, o aparelho corta o "chiado" e mexe no volume, o que apaga os estalos e entorta a nota
            // VOICE_COMMUNICATION, só para cantar sem fone: a música sai pelo alto-falante, e é essa fonte que os aparelhos ligam ao cancelamento de eco
            r = new AudioRecord(clean ? MediaRecorder.AudioSource.VOICE_COMMUNICATION : MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(least, RATE));      // meio segundo de folga
            if (r.getState() != AudioRecord.STATE_INITIALIZED) throw new IllegalStateException("não abriu");
            if (clean && AcousticEchoCanceler.isAvailable()) { echo = AcousticEchoCanceler.create(r.getAudioSessionId()); if (echo != null) echo.setEnabled(true); }
            r.startRecording();
            short[] s = new short[STEP];
            float[] f = new float[STEP];
            while (me == turn) {
                int n = r.read(s, 0, STEP);
                if (n <= 0) throw new IllegalStateException("leitura " + n);
                for (int i = 0; i < n; i++) f[i] = s[i] / 32768f;
                if (me == turn) to.block(f, n, RATE);
            }
        } catch (RuntimeException e) { Log.w("Guitarrero", "microfone: " + e); lost = true; }
        finally { if (echo != null) echo.release(); if (r != null) r.release(); }
        if (lost && me == turn) { turn = null; to.fail("Não achei um microfone livre neste aparelho."); }
    }

    @SuppressWarnings("deprecation")
    @Override public String out() {
        AudioManager m = (AudioManager) act.getSystemService(Context.AUDIO_SERVICE);
        if (m == null) return SPEAKER;
        if (Build.VERSION.SDK_INT >= 23) return Which.out(m);
        return m.isBluetoothA2dpOn() ? BLUETOOTH : m.isWiredHeadsetOn() ? WIRE : SPEAKER;
    }
    private static final String SPEAKER = "alto-falante", WIRE = "fone com fio", BLUETOOTH = TunerScreen.BLUETOOTH;
    // AudioDeviceInfo é da API 23: numa classe à parte, o Android 5 nunca a carrega
    private static final class Which {
        static String out(AudioManager m) {
            String got = SPEAKER;
            for (AudioDeviceInfo d : m.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                int t = d.getType();
                if (t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || t == 26) return BLUETOOTH + " " + d.getProductName();      // 26: Bluetooth LE. Cada fone tem o seu atraso, por isso o nome
                if (t == AudioDeviceInfo.TYPE_WIRED_HEADSET || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || t == AudioDeviceInfo.TYPE_USB_DEVICE || t == 22) got = WIRE;       // 22: fone USB
            }
            return got;
        }
    }
}
