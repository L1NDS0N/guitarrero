package br.guitarrero;

import android.annotation.SuppressLint;
import android.graphics.ImageFormat;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Log;
import android.util.Range;
import android.util.Size;
import java.util.Collections;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** A câmera da frente para os gestos (#242), direto do Android: as imagens vão da memória dela para o leitor, sem cópia nem página no meio. */
final class DeviceEye implements Eyes.Lens {
    private static final String TAG = "Guitarrero";
    private static final int TRIES = 8;                     // a câmera pode estar sendo solta por quem a usava
    private static final int LINGER = 10000;                // ms que a thread fica depois de fechar: o Android ainda manda avisos da câmera, e um que chega a uma thread morta derruba o jogo ou deixa a câmera presa
    private final MainActivity act;
    private final CameraManager all;
    private HandlerThread thread;
    private Handler on;
    private Eyes to;
    private CameraDevice device;
    private CameraCaptureSession session;
    private ImageReader reader;
    private String id;
    private Size size;
    private Range<Integer> range;
    private int sensor, tries;
    private boolean front, came, shut;                      // chegou imagem; já fechou
    private double ahead = Double.NaN;                      // do relógio da câmera ao do jogo, em ms

    DeviceEye(MainActivity act) { this.act = act; all = (CameraManager) act.getSystemService(android.content.Context.CAMERA_SERVICE); }

    @Override public void open(Eyes to, int fps, int w, int h) {
        this.to = to;
        thread = new HandlerThread("mao-camera", android.os.Process.THREAD_PRIORITY_DISPLAY);
        thread.start();
        on = new Handler(thread.getLooper());
        act.runOnUiThread(() -> act.permit(android.Manifest.permission.CAMERA, yes -> on.post(() -> { if (!yes) to.fail("negada"); else { pick(fps, w, h); open(); } })));
    }
    private void pick(int fps, int w, int h) {
        try {
            for (String c : all.getCameraIdList()) {
                CameraCharacteristics x = all.getCameraCharacteristics(c);
                Integer way = x.get(CameraCharacteristics.LENS_FACING);
                boolean f = way != null && way == CameraCharacteristics.LENS_FACING_FRONT;
                if (id != null && (front || !f)) continue;
                StreamConfigurationMap m = x.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
                Size[] sizes = m == null ? null : m.getOutputSizes(ImageFormat.YUV_420_888);
                if (sizes == null || sizes.length == 0) continue;
                id = c; front = f;
                Integer turn = x.get(CameraCharacteristics.SENSOR_ORIENTATION);
                sensor = turn == null ? 0 : turn;
                int[][] s = new int[sizes.length][];
                for (int i = 0; i < s.length; i++) s[i] = new int[] {sizes[i].getWidth(), sizes[i].getHeight()};
                size = sizes[Eye.near(s, w, h)];
                Range<Integer>[] r = x.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES);
                if (r != null && r.length > 0) {
                    int[][] v = new int[r.length][];
                    for (int i = 0; i < v.length; i++) v[i] = new int[] {r[i].getLower(), r[i].getUpper()};
                    range = r[Eye.steady(v, fps > 0 ? fps : 30)];
                }
            }
        } catch (CameraAccessException | RuntimeException e) { Log.w(TAG, "mão, câmeras: " + e); }
        if (id == null) to.fail("sem");
    }
    @SuppressLint("MissingPermission")
    private void open() {
        if (shut || id == null) return;
        try { all.openCamera(id, state, on); }
        catch (CameraAccessException e) { if (e.getReason() == CameraAccessException.CAMERA_DISABLED) to.fail("negada"); else again("" + e); }
        catch (RuntimeException e) { again("" + e); }
    }
    private void again(String why) {
        Log.w(TAG, "mão, câmera: " + why);
        drop();
        if (shut) return;
        if (came || ++tries >= TRIES) to.fail("ocupada"); else on.postDelayed(this::open, 350);
    }
    private final CameraDevice.StateCallback state = new CameraDevice.StateCallback() {
        @Override public void onOpened(CameraDevice d) {
            if (shut) { d.close(); return; }
            device = d;
            try {
                if (reader == null) { reader = ImageReader.newInstance(size.getWidth(), size.getHeight(), ImageFormat.YUV_420_888, 6); reader.setOnImageAvailableListener(r -> take(r), on); }
                d.createCaptureSession(Collections.singletonList(reader.getSurface()), ready, on);
            } catch (CameraAccessException | RuntimeException e) { again("" + e); }
        }
        @Override public void onDisconnected(CameraDevice d) { d.close(); if (d == device) again("tomada por outro"); }
        @Override public void onError(CameraDevice d, int code) { d.close(); if (d == device || device == null) again("erro " + code); }
    };
    private final CameraCaptureSession.StateCallback ready = new CameraCaptureSession.StateCallback() {
        @Override public void onConfigured(CameraCaptureSession s) {
            if (shut || device == null) return;
            session = s;
            try {
                CaptureRequest.Builder b = device.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
                b.addTarget(reader.getSurface());
                if (range != null) b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, range);       // fixo, quando ela tem: o ritmo não cai no escuro
                b.set(CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE, CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE_OFF);
                s.setRepeatingRequest(b.build(), null, on);
                Log.i(TAG, "MAO câmera " + size + " " + range + " sensor " + sensor);
            } catch (CameraAccessException | RuntimeException e) { again("" + e); }
        }
        @Override public void onConfigureFailed(CameraCaptureSession s) { again("sessão recusada"); }
    };

    private void take(ImageReader r) {
        final Image i;
        try { i = r.acquireLatestImage(); } catch (IllegalStateException e) { return; }       // todas em uso: vem a próxima
        if (i == null) return;
        came = true;
        double now = System.nanoTime() / 1e6, at = i.getTimestamp() / 1e6;
        ahead = Double.isNaN(ahead) || now - at < ahead || now - at > ahead + 500 ? now - at : ahead + 0.01;        // a imagem que chegou mais depressa diz a diferença entre os relógios; o atraso de quem demorou aparece
        Image.Plane[] p = i.getPlanes();
        Olho.Shot s = new Olho.Shot() { @Override void close() { i.close(); } };
        s.y = p[0].getBuffer(); s.u = p[1].getBuffer(); s.v = p[2].getBuffer();
        s.w = i.getWidth(); s.h = i.getHeight(); s.stride = p[0].getRowStride(); s.us = p[1].getRowStride(); s.gap = p[1].getPixelStride();
        int tilt = act.tilted() * 90;
        s.turn = (front ? sensor + tilt : sensor - tilt + 360) % 360;
        s.t = at + ahead;
        to.shot(s);
    }
    private void drop() {
        try { if (session != null) session.close(); if (device != null) device.close(); } catch (RuntimeException e) { Log.w(TAG, "mão, fechar: " + e); }
        session = null; device = null;
    }
    /** Só depois que ninguém mais lê as imagens: fechar o leitor as apaga. */
    @Override public void close() {
        final CountDownLatch end = new CountDownLatch(1);
        on.post(() -> { shut = true; drop(); if (reader != null) reader.close(); reader = null; end.countDown(); });
        try { end.await(2, TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        on.postDelayed(thread::quitSafely, LINGER);
    }
}
