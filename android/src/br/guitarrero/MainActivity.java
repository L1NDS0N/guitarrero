package br.guitarrero;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.res.AssetManager;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Typeface;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.text.InputFilter;
import android.text.InputType;
import android.util.Log;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;

/** Tela cheia, deitada ou em pé: liga a Surface, os toques e o controle ao Game. */
public final class MainActivity extends Activity implements SurfaceHolder.Callback, Game.Host, Library.Files, Lan.Wifi {
    private static final String TAG = "Guitarrero";
    private Game game;
    private DeviceSound sound;
    private SharedPreferences prefs;
    private android.widget.FrameLayout both;
    private SurfaceView view, under;                        // under: o quintal, na placa de vídeo; view: notas e textos, por cima
    private Art art;
    private float size;                                     // tela virtual -> Surface de baixo
    private Thread loop;
    private volatile boolean running;
    private float touchScale = 1, padX, padY;               // pixel da tela -> tela virtual
    private int axes;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        falls = DeviceFalls.of(this);             // antes de tudo: o que cair daqui em diante fica anotado
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        prefs = getPreferences(MODE_PRIVATE);
        notch(getResources().getConfiguration());
        String[] was = prefs.getString("ritmo", "0 0").split(" ");
        pace = new Pace(Integer.parseInt(was[0]), Integer.parseInt(was[1]));
        want = getIntent().getIntExtra("graficos", Integer.parseInt(prefs.getString("graficos", "-1")));      // o extra é dos testes
        level = want < 0 ? pace.level : Math.min(3, want);
        if (Build.VERSION.SDK_INT < 25) try { Net.trustAlso(asset("isrg-root-x1.pem")); }
        catch (IOException | java.security.GeneralSecurityException e) { Log.w(TAG, "certificados: " + e); }
        try {
            sound = new DeviceSound(this);
            Typeface plain = Typeface.createFromAsset(getAssets(), "GermaniaOne-Regular.ttf"), fancy = Typeface.createFromAsset(getAssets(), "Sancreek-Regular.ttf");
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inScaled = false;
            org.json.JSONObject where = new org.json.JSONObject(Library.text(asset("atlas.json")));
            art = new Art(BitmapFactory.decodeStream(asset("atlas.webp"), null, o), where, plain, fancy);
            paper = new Art(art.atlas, where, plain, fancy);
            art.hud(BitmapFactory.decodeStream(asset("hud.webp"), null, o), new org.json.JSONObject(Library.text(asset("hud.json"))));
            art.faces = BitmapFactory.decodeStream(asset("retratos.webp"), null, o);
            art.keeps = BitmapFactory.decodeStream(asset("vida.webp"), null, o);
            art.stomps = BitmapFactory.decodeStream(asset("pedais.webp"), null, o);
            art.amps = BitmapFactory.decodeStream(asset("amps.webp"), null, o);
            art.moons = BitmapFactory.decodeStream(asset("luas.webp"), null, o);
            art.drums = BitmapFactory.decodeStream(asset("bateria.webp"), null, o);
            art.mold = BitmapFactory.decodeStream(asset("moldura.webp"), null, o);
            art.signs = BitmapFactory.decodeStream(asset("mao/sinais.webp"), null, o);
            art.pictures = BitmapFactory.decodeStream(asset("opcoes.webp"), null, o);
            art.names = new Names(Library.text(asset("nomes.json")));
            Yard.load(bytes(asset("cena.bin")), where);
            String server = new org.json.JSONObject(Library.text(asset("server.json"))).optString("url"), test = getIntent().getStringExtra("servidor");
            if (test != null && test.matches("http://(127\\.0\\.0\\.1|10\\.0\\.2\\.2):\\d+")) server = test;       // só servidor local, para testes
            String files = getIntent().getStringExtra("arquivos");       // teste: o leitor de mãos deste commit, que ainda não está no site; a soma é conferida do mesmo jeito
            if (files != null && files.matches("https://raw\\.githubusercontent\\.com/L1NDS0N/guitarrero/[0-9a-f]{40}/web/assets/")) Nets.sites = new String[] {files};
            else if (Nets.sites.length == 2) Nets.pin(new org.json.JSONObject(Library.text(asset("arquivos.json"))).optString("commit"));
            game = new Game(art, new Library(this), sound, this, server, new Phrases(Library.text(asset("phrases.json"))));
        } catch (IOException | org.json.JSONException e) { throw new IllegalStateException(e); }
        motion = new DeviceMotion(this, game.tilt);
        hold(game.hold());                                  // quem quis a tela em pé não a vê abrir deitada
        view = new SurfaceView(this);
        view.getHolder().addCallback(this);
        view.getHolder().setFormat(android.graphics.PixelFormat.TRANSLUCENT);
        view.setZOrderMediaOverlay(true);
        view.addOnLayoutChangeListener((v, l, t, r, m, ol, ot, or, om) -> { if (r - l != seenW || m - t != seenH) view.post(this::layout); });      // as barras do sistema saíram
        under = new SurfaceView(this);
        under.getHolder().addCallback(this);
        view.setOnTouchListener((v, e) -> touch(e));
        view.setFocusable(true);
        both = new android.widget.FrameLayout(this);
        both.addView(under);
        both.addView(view);
        setContentView(both);
        Intent i = getIntent();
        if (i.getStringExtra("song") != null) {             // demonstração: am start ... --es song <id> --ez auto true
            game.auto = i.getBooleanExtra("auto", false);
            game.open(i.getStringExtra("song"), i.getIntExtra("diff", 3) & 3, lanes(i.getIntExtra("lanes", 6)), 1);
        }
        if (b == null) visit(i);
        if (i.getBooleanExtra("reinstalar", false)) new Thread(() -> {      // teste: instala a si mesmo, com a confirmação do Android; espera: dá tempo de sair do jogo
            SystemClock.sleep(i.getIntExtra("espera", 0));
            File f = new File(getCacheDir(), "reinstalar.apk");
            try (InputStream in = new java.io.FileInputStream(getPackageCodePath()); java.io.FileOutputStream o = new java.io.FileOutputStream(f)) { o.write(bytes(in)); }
            catch (IOException e) { Log.w(TAG, "ERRO " + e); return; }
            Log.i(TAG, "REINSTALAR " + install(f));
        }).start();
        final int slip = i.getIntExtra("escrever", 0);      // teste: a janela de escrever, com até tantas letras; -1, a de texto comprido
        if (slip != 0) view.postDelayed(() -> slip("As quatro letras da sala", "", Math.max(0, slip), t -> Log.i(TAG, "ESCREVEU " + t)), 3000);
        int bell = i.getIntExtra("sino", 0);                // teste: um aviso marcado para daqui a tantos segundos
        if (bell > 0) {
            Notice.Ring r = new Notice.Ring(Notice.DAILY, System.currentTimeMillis() + bell * 1000L, "Teste do sino", "Uma música hoje?");
            r.day = Notice.day(r.at, java.util.TimeZone.getDefault());
            prefs.edit().putString(Notice.PLAN, Notice.text(java.util.Collections.singletonList(r))).remove(Notice.FIRED).commit();
            Bell.set(this, r.at);
        }
        String test = i.getStringExtra("estudio");          // teste: uma música do APK entra no estúdio como se viesse do aparelho
        if (test != null && test.matches("[a-z-]+")) new Thread(() -> {
            try { game.bring(copy(asset("songs/" + test + ".ogg")), "Teste - " + test + ".ogg", null, null); } catch (IOException e) { Log.w(TAG, "ERRO " + e); }
        }).start();
    }
    private static byte[] bytes(InputStream from) throws IOException {
        try (InputStream in = from; java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream()) {
            byte[] b = new byte[4096];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            return o.toByteArray();
        }
    }
    /** Deitado, o jogo usa também a faixa ao lado da câmera; em pé ela ficaria por cima da barra da música, e o Android começa a tela embaixo dela. */
    private void notch(android.content.res.Configuration now) {
        if (Build.VERSION.SDK_INT >= 28) try {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.getClass().getField("layoutInDisplayCutoutMode").setInt(p, now.orientation == android.content.res.Configuration.ORIENTATION_PORTRAIT ? 0 : 1);
            getWindow().setAttributes(p);
        } catch (ReflectiveOperationException e) { Log.i(TAG, "recorte: " + e); }
    }
    @Override public void onConfigurationChanged(android.content.res.Configuration now) { super.onConfigurationChanged(now); notch(now); }
    private volatile boolean held;                              // Game.hold que já foi pedido ao Android
    private void hold(boolean up) { if (up == held) return; held = up; runOnUiThread(() -> setRequestedOrientation(up ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE)); }

    private static int lanes(int n) { return n >= 2 && n <= 5 ? n : 6; }

    /** Instrumento MIDI: a DeviceMidi só é tocada do Android 6 em diante, senão o 5 não acharia as classes dela. */
    @Override public boolean midi() { return Build.VERSION.SDK_INT >= 23 && getPackageManager().hasSystemFeature("android.software.midi"); }
    private Runnable midiOff;
    @Override protected void onStart() { super.onStart(); if (midi()) midiOff = DeviceMidi.start(this, game.midi); }
    @Override protected void onStop() { super.onStop(); if (midiOff != null) midiOff.run(); midiOff = null; }      // fora do jogo, o instrumento fica livre para os outros
    private DeviceMotion motion;
    @Override public void motion(boolean on) { motion.listen(on); }
    @Override protected void onPause() { super.onPause(); motion.listen(false); if (micTo == null) { game.pause(); game.hand.close(); } sound.away(true); Away.seen(this, false); }
    @Override protected void onResume() {
        super.onResume();
        sound.away(false);
        Away.seen(this, true);
        may = allowed();
        Intent ask = Installed.ask;                         // a versão nova chegou com o jogo fora da tela
        Installed.ask = null;
        if (ask != null) startActivity(ask);
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); visit(i); }
    /** Veio do toque numa notificação: abre na tela dela. */
    private void visit(Intent i) { String to = i.getStringExtra(Away.TO); if (to != null && (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) game.visit(to); }
    @Override protected void onDestroy() { super.onDestroy(); stopLoop(); game.close(); Away.close(this); sound.release(); }
    @Override public void onWindowFocusChanged(boolean on) {
        super.onWindowFocusChanged(on);
        if (on) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        else if (!asking && micTo == null) game.pause();
    }

    /* ---------------------------------------------- desenho */

    @Override public void surfaceCreated(SurfaceHolder h) { }
    private final int[] topSize = new int[2], underSize = new int[2];        // o que o sistema avisou: no Android 5, getSurfaceFrame dá o tamanho da janela
    @Override public void surfaceChanged(SurfaceHolder h, int f, int w, int hgt) {
        stopLoop();
        int[] now = h == view.getHolder() ? topSize : underSize;
        now[0] = w; now[1] = hgt;
        layout();
    }
    /** Mede a tela, acerta as duas Surfaces e, com elas no tamanho, começa a desenhar. */
    private void layout() {
        stopLoop();
        // Por cima, o Android 6 em diante desenha na GPU, em até 720 linhas; antes, a CPU desenha 360. O sistema amplia para a tela.
        final boolean gpu = Build.VERSION.SDK_INT >= 23;
        int sw = view.getWidth(), sh = view.getHeight();
        seenW = sw; seenH = sh;
        if (sw == 0) return;
        final boolean up = sh > sw;                         // em pé: 440 de largura, e a altura que o aparelho tiver
        final float s = up ? Math.min(sw / 440f, sh / 560f) : Math.min(sw / 640f, sh / 360f), vw = up ? sw / s : Math.max(640, sw / s), vh = up ? sh / s : 360, few = up ? 0.8f : 1;       // few: em pé a tela virtual é maior; a mesma quantidade de pontos nas duas
        final float ds = gpu ? Math.min(s, Math.max(1, NOTES[level] * few)) : 1, us = Math.min(s, YARD[level] * few);      // tela virtual -> cada Surface
        boolean a = fit(view.getHolder(), topSize, (int) (sw * ds / s), (int) (sh * ds / s)), b = fit(under.getHolder(), underSize, (int) (sw * us / s), (int) (sh * us / s));
        if (!a || !b) return;                               // muda de tamanho e volta aqui
        touchScale = s;
        padX = (sw - vw * s) / 2; padY = (sh - vh * s) / 2;
        if (page != null) page.place();
        final float ox = padX / s, oy = padY / s;
        running = true;
        Log.i(TAG, "TELA " + Math.round(vw) + "x" + Math.round(vh));
        loop = new Thread(() -> draw(gpu, ds, us, ox, oy, vw, vh), "desenho");
        loop.start();
    }
    private int seenW, seenH;                               // tamanho da tela na última medida
    // Perfis gráficos (issue #133), do Alto ao Mínimo: pontos por ponto da tela virtual. As beiradas só são suavizadas no Alto. As mesmas proporções de web/js/art.js.
    private static final float[] YARD = {2, 1.5f, 1, 0.75f}, NOTES = {2, 2, 1.5f, 1};
    private volatile int level, want = -1;                  // o de agora e o escolhido; -1: Automático
    private volatile Pace pace;
    @Override public int detail() { return level; }
    @Override public void detail(int to) {
        want = to;
        if (to < 0) { pace = new Pace(0, 0); prefs.edit().remove("ritmo").apply(); }
        turn(to < 0 ? pace.level : to);
    }
    private void turn(int to) {
        if (to == level) return;
        level = to;
        Log.i(TAG, "perfil " + to + (want < 0 ? " automático" : ""));
        again();
    }
    private static boolean fit(SurfaceHolder h, int[] now, int w, int hgt) {
        if (now[0] == w && now[1] == hgt) return h.getSurface().isValid();
        h.setFixedSize(w, hgt);
        return false;
    }
    @Override public void surfaceDestroyed(SurfaceHolder h) { stopLoop(); (h == view.getHolder() ? topSize : underSize)[0] = 0; }
    private void stopLoop() {
        running = false;
        if (loop != null) try { loop.join(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        loop = null;
    }

    private static final int TRIES = 12;
    private volatile int tries;                             // vezes que a placa de vídeo não abriu
    /** A placa de vídeo pronta para pintar, ou null. */
    private GlStage stage() {
        GlStage gl = new GlStage(places);
        try { gl.open(under.getHolder().getSurface(), art.atlas, art.at("DECK"), level == 0, level < 2); return gl; }
        catch (RuntimeException e) {
            gl.close();
            Log.w(TAG, (++tries < TRIES ? "placa de vídeo, tentativa " + tries + ": " : "ERRO cenário sem placa de vídeo: ") + e);
            return null;
        }
    }
    /** Mede de novo e recomeça o desenho. */
    private void again() { runOnUiThread(this::layout); }

    // Pelo SurfaceHolder, e não pela Surface: ele tem a tranca que faz o Android esperar o quadro antes de trocar ou soltar a Surface. Sem ela, mudar de aplicativo no meio de um quadro
    // fechava o jogo (#283). É do Android 8, e aqui se compila com a API 23
    private static java.lang.reflect.Method hard;
    private static Canvas hard(SurfaceHolder h) {
        try {
            if (hard == null) hard = SurfaceHolder.class.getMethod("lockHardwareCanvas");
            return (Canvas) hard.invoke(h);
        } catch (ReflectiveOperationException e) { throw new IllegalStateException(e); }
    }
    private void draw(boolean gpu, float s, float us, float ox, float oy, float vw, float vh) {
        android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_URGENT_DISPLAY);     // o quadro passa na frente de uma conversão
        SurfaceHolder h = view.getHolder();
        game.size(vw, vh);
        GlStage gl = stage();
        if (gl == null && tries < 5) { SystemClock.sleep(60); again(); return; }       // depois disso, joga sem o quintal e tenta de novo a cada 5 s
        game.stage(gl);
        pace.rest();
        final Hint hint = new Hint(this);
        long last = 0;
        long mark = SystemClock.elapsedRealtime(), busy = 0;
        int n = 0;
        while (running) {
            long t = SystemClock.elapsedRealtime(), n0 = System.nanoTime();
            Canvas c;
            try { c = gpu ? hard(h) : h.lockCanvas(); }
            catch (RuntimeException e) { c = null; }        // a Surface está sendo trocada
            if (c == null) { SystemClock.sleep(8); continue; }
            final long drawn = System.nanoTime();           // sem a espera pela tela
            try {
                if (gl != null) gl.begin(Math.round(ox * us), Math.round(oy * us), Math.round(vw * us), Math.round(vh * us), vw, vh);
                c.drawColor(gl != null ? 0 : 0xff0b0a18, android.graphics.PorterDuff.Mode.SRC);
                final int saved = c.save();
                c.scale(s, s);
                c.translate(ox, oy);
                c.clipRect(0, 0, vw, vh);
                DeviceFalls.at(this, game.screen.name());
                try { game.frame(c, t); falls.fine(); }
                catch (RuntimeException e) { slipped(e); }  // um erro solto custa um quadro, e não o jogo
                hold(game.hold());
                c.restoreToCount(saved);
                busy += System.nanoTime() - n0;
                hint.frame(System.nanoTime() - drawn);
            } finally {
                try { h.unlockCanvasAndPost(c); } catch (RuntimeException e) { Log.w(TAG, "quadro perdido: " + e); }      // a tela acabou com ele pronto
            }
            if (gl != null && !gl.end()) {                  // a placa caiu (o aparelho trocou de aplicativo): refaz
                Log.w(TAG, "placa de vídeo perdida");
                break;
            }
            Pace p = pace;
            WebHand over = page;
            boolean hidden = over != null && over.covers();     // no ajuste dos gestos ninguém vê o jogo: o processador fica para ler as mãos
            if (hidden) last = 0;
            else if (gl != null && want < 0 && last != 0 && p.frame(t - last, game.mood())) {
                prefs.edit().putString("ritmo", p.level + " " + p.fails).apply();
                turn(p.level);
            }
            if (!hidden) last = t;
            long spare = (hidden ? 150 : 15) - (SystemClock.elapsedRealtime() - t);      // telas de 90 e 120 Hz: fica em 60
            SystemClock.sleep(Math.max(1, spare));          // 1 mesmo atrasado: é a vez de quem espera a tranca da Surface
            n++;
            if (t - mark >= 5000) {
                Log.i(TAG, "FPS " + n * 1000 / (t - mark) + " cpu " + busy / n / 1000 + " us cena " + (int) (game.yardCost() * 1000) + " us drift " + (int) sound.clock.worst + " ms fora " + sound.clock.longest + " ms" + (sound.clock.longest > 200 ? " (" + sound.clock.trace.trim() + ")" : "") + " leve " + (gl == null ? "sem placa" : level) + " " + game.screen + game.hand.pace());
                mark = t; n = 0; busy = 0;
                if (gl == null && tries < TRIES) again();
            }
        }
        hint.close();
        game.stage(null);
        if (gl != null) gl.close();
        if (running) again();                               // saiu porque a placa caiu
    }

    /* ---------------------------------------------- toque e controle */

    private boolean touch(MotionEvent e) {
        int k = e.getActionMasked(), i = e.getActionIndex();
        if (k == MotionEvent.ACTION_CANCEL) game.touch(0, 0, 0, 3);
        else if (k == MotionEvent.ACTION_MOVE) for (int j = 0; j < e.getPointerCount(); j++) finger(e, j, 1);
        else if (k == MotionEvent.ACTION_DOWN || k == MotionEvent.ACTION_POINTER_DOWN) finger(e, i, 0);
        else if (k == MotionEvent.ACTION_UP || k == MotionEvent.ACTION_POINTER_UP) finger(e, i, 2);
        return true;
    }
    private void finger(MotionEvent e, int i, int kind) {
        padId = -1;
        try { game.touch(e.getPointerId(i), (e.getX(i) - padX) / touchScale, (e.getY(i) - padY) / touchScale, kind); }
        catch (RuntimeException x) { slipped(x); }
    }
    private Falls falls;
    @Override public Falls falls() { return falls; }
    /** Anota o erro e segue; se não para de acontecer, fecha como sempre, que é melhor do que uma tela parada. */
    private void slipped(RuntimeException e) {
        Log.e(TAG, "ERRO contornado", e);
        if (!falls.slip(Thread.currentThread().getName(), e, System.currentTimeMillis())) throw e;
    }

    /** Teclado no editor de notas: o que a tecla escreve, e as que não escrevem. */
    private boolean letter(KeyEvent e, int code) {
        char c = 0;
        if (e.isShiftPressed()) c = code == KeyEvent.KEYCODE_DPAD_LEFT ? '<' : code == KeyEvent.KEYCODE_DPAD_RIGHT ? '>' : code == KeyEvent.KEYCODE_DPAD_UP ? '^' : code == KeyEvent.KEYCODE_DPAD_DOWN ? '_' : 0;
        if (c == 0) switch (code) {
            case KeyEvent.KEYCODE_DEL: case KeyEvent.KEYCODE_FORWARD_DEL: c = '~'; break;
            case KeyEvent.KEYCODE_PAGE_UP: c = '{'; break;
            case KeyEvent.KEYCODE_PAGE_DOWN: c = '}'; break;
            default:
                int u = e.getUnicodeChar(0);
                if (u > ' ' && u <= 'z') c = u == 'z' && e.isShiftPressed() ? 'y' : (char) u;
        }
        if (c == 0) return false;              // espaço, Enter e setas seguem como teclas do menu
        if (e.getAction() == KeyEvent.ACTION_DOWN) game.editor.typed(c, e.isCtrlPressed());
        return true;
    }
    private static int padButton(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_BUTTON_L2: case KeyEvent.KEYCODE_A: return 0;
            case KeyEvent.KEYCODE_BUTTON_L1: case KeyEvent.KEYCODE_S: return 1;
            case KeyEvent.KEYCODE_BUTTON_R1: case KeyEvent.KEYCODE_D: return 2;
            case KeyEvent.KEYCODE_BUTTON_R2: case KeyEvent.KEYCODE_J: return 3;
            case KeyEvent.KEYCODE_BUTTON_A: case KeyEvent.KEYCODE_K: return 4;
            case KeyEvent.KEYCODE_BUTTON_X: case KeyEvent.KEYCODE_L: return 5;
            default: return -1;
        }
    }
    /** O mapa do aparelho de onde veio; null: tecla sem aparelho, como a do adb. */
    private Pads.Pad mapped(InputDevice d) {
        return d == null || d.isVirtual() ? null : game.pads.get(d.getDescriptor(), d.getName(), d.getVendorId(), d.getProductId());
    }
    private final float[] axisNow = new float[Pads.AXES.length];
    private final Volume volume = new Volume();
    private int loud;                                       // o volume de antes do primeiro dos dois botões
    /** Os dois botões de volume juntos soltam o Star Power, e o volume volta ao que era. true: o Android não precisa ver este aperto. */
    private boolean loudness(int code, boolean down) {
        if (code != KeyEvent.KEYCODE_VOLUME_UP && code != KeyEvent.KEYCODE_VOLUME_DOWN) return false;
        if (game.screen != Game.Screen.PLAY && game.screen != Game.Screen.DRILL) { volume.clear(); return false; }
        AudioManager m = (AudioManager) getSystemService(AUDIO_SERVICE);
        if (down && volume.idle()) loud = m.getStreamVolume(AudioManager.STREAM_MUSIC);
        int what = volume.key(code == KeyEvent.KEYCODE_VOLUME_UP ? 1 : 2, down);
        if (what == Volume.BOTH) {
            game.key(Game.Key.STAR);
            try { m.setStreamVolume(AudioManager.STREAM_MUSIC, loud, 0); } catch (SecurityException x) { Log.w(TAG, "volume: " + x); }
        }
        return what != Volume.PASS;
    }
    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        if (game.hand.adjusting && page != null) return page.key(e) || super.dispatchKeyEvent(e);
        if (loudness(e.getKeyCode(), e.getAction() == KeyEvent.ACTION_DOWN)) return true;
        if (writes(e)) return super.dispatchKeyEvent(e);
        if (e.getKeyCode() >= KeyEvent.KEYCODE_A && e.getKeyCode() <= KeyEvent.KEYCODE_SPACE) game.cue.hand = Cue.KEYS; else if (KeyEvent.isGamepadButton(e.getKeyCode())) game.cue.hand = Cue.PAD;
        Pads.Pad p = mapped(e.getDevice());
        if (p != null && game.pads.key(p, e.getKeyCode(), e.getScanCode(), e.getAction() == KeyEvent.ACTION_DOWN, e.getRepeatCount() > 0)) { padId = e.getDeviceId(); return true; }
        int code = e.getKeyCode(), b = padButton(code);
        if (game.screen == Game.Screen.EDITOR && !game.editor.rec.on && letter(e, code)) return true;
        boolean down = e.getAction() == KeyEvent.ACTION_DOWN, first = down && e.getRepeatCount() == 0;
        if (b >= 0) padId = e.getDeviceId();
        if (b >= 0 && down && e.getDevice() != null && e.getDevice().getMotionRange(MotionEvent.AXIS_X, InputDevice.SOURCE_JOYSTICK) != null) game.stick();
        if (b >= 0 && (first || !down)) game.pad(b, down);
        if (code == KeyEvent.KEYCODE_BUTTON_THUMBL || code == KeyEvent.KEYCODE_V) { if (first || !down) game.speak(down); return true; }
        Game.Key k = null;
        switch (code) {
            case KeyEvent.KEYCODE_DPAD_UP: k = Game.Key.UP; break;
            case KeyEvent.KEYCODE_DPAD_DOWN: k = Game.Key.DOWN; break;
            case KeyEvent.KEYCODE_DPAD_LEFT: k = Game.Key.LEFT; game.tilt.arrow(-1, down); break;
            case KeyEvent.KEYCODE_DPAD_RIGHT: k = Game.Key.RIGHT; game.tilt.arrow(1, down); break;
            case KeyEvent.KEYCODE_BUTTON_A: if (game.screen == Game.Screen.PLAY) return true; k = Game.Key.OK; break;
            case KeyEvent.KEYCODE_DPAD_CENTER: case KeyEvent.KEYCODE_ENTER: k = Game.Key.OK; break;
            case KeyEvent.KEYCODE_BACK: case KeyEvent.KEYCODE_ESCAPE: k = Game.Key.BACK; break;
            case KeyEvent.KEYCODE_BUTTON_B: if (game.screen == Game.Screen.PLAY) return true; k = Game.Key.BACK; break;
            case KeyEvent.KEYCODE_BUTTON_START: k = Game.Key.START; break;
            case KeyEvent.KEYCODE_BUTTON_SELECT: case KeyEvent.KEYCODE_SPACE: k = Game.Key.STAR; break;
            default:
        }
        if (k == null) return b >= 0 || super.dispatchKeyEvent(e);
        if (first) game.key(k);
        return true;
    }
    /** Gatilhos e direcional que chegam como eixo, e não como botão. */
    @Override public boolean dispatchGenericMotionEvent(MotionEvent e) {
        if (game.hand.adjusting || (e.getSource() & InputDevice.SOURCE_JOYSTICK) != InputDevice.SOURCE_JOYSTICK || e.getAction() != MotionEvent.ACTION_MOVE) return super.dispatchGenericMotionEvent(e);
        game.cue.hand = Cue.PAD;
        Pads.Pad p = mapped(e.getDevice());
        for (int i = 0; i < axisNow.length; i++) axisNow[i] = e.getAxisValue(Pads.AXES[i]);
        if (p != null && game.pads.axes(p, axisNow)) { padId = e.getDeviceId(); return true; }
        float x = e.getAxisValue(MotionEvent.AXIS_HAT_X), y = e.getAxisValue(MotionEvent.AXIS_HAT_Y);
        float l = Math.max(e.getAxisValue(MotionEvent.AXIS_LTRIGGER), e.getAxisValue(MotionEvent.AXIS_BRAKE)), r = Math.max(e.getAxisValue(MotionEvent.AXIS_RTRIGGER), e.getAxisValue(MotionEvent.AXIS_GAS));
        int m = (l > 0.4f ? 1 : 0) | (r > 0.4f ? 2 : 0) | (y < -0.5f ? 4 : 0) | (y > 0.5f ? 8 : 0) | (x < -0.5f ? 16 : 0) | (x > 0.5f ? 32 : 0), ch = m ^ axes;
        axes = m;
        if (ch != 0) padId = e.getDeviceId();
        if ((ch & 1) != 0) game.pad(0, (m & 1) != 0);
        if ((ch & 2) != 0) game.pad(3, (m & 2) != 0);
        Game.Key[] k = {Game.Key.UP, Game.Key.DOWN, Game.Key.LEFT, Game.Key.RIGHT};
        for (int i = 0; i < 4; i++) if ((ch & m & 4 << i) != 0) game.key(k[i]);
        InputDevice d = e.getDevice();
        game.stick(0, e.getAxisValue(MotionEvent.AXIS_X), e.getAxisValue(MotionEvent.AXIS_Y));
        if (d != null && (d.getMotionRange(MotionEvent.AXIS_LTRIGGER) != null || d.getMotionRange(MotionEvent.AXIS_BRAKE) != null)) game.stick(1, e.getAxisValue(MotionEvent.AXIS_Z), e.getAxisValue(MotionEvent.AXIS_RZ));      // sem gatilho próprio, Z e RZ são os gatilhos
        return true;
    }

    /* ---------------------------------------------- arquivos e preferências */

    @Override public InputStream asset(String n) throws IOException { return getAssets().open(n, AssetManager.ACCESS_BUFFER); }
    @Override public boolean hasAsset(String n) { try { asset(n).close(); return true; } catch (IOException e) { return false; } }
    @Override public File own() { return getExternalFilesDir(null); }
    @Override public File studio() { File f = new File(getNoBackupFilesDir(), "estudio"); f.mkdirs(); return f; }
    @Override public File cache() { return getCacheDir(); }
    @Override public Memes.Player memes() { return new DeviceMeme(this); }
    @Override public Burn.Place place() { return new DeviceDisc(this); }
    @Override public File vault() { return new File(getNoBackupFilesDir(), "conta.json"); }        // a chave da conta não entra na cópia automática
    private File far() { return new File(getNoBackupFilesDir(), "oficina"); }
    private org.json.JSONObject note(String file) throws IOException {      // tamanho e soma do que se baixa: arquivos.json, feito no build
        try { return new org.json.JSONObject(Library.text(asset("arquivos.json"))).getJSONObject(file); } catch (org.json.JSONException e) { throw new IOException(e); }
    }
    @Override public android.graphics.Bitmap piece(String file) throws IOException { return picture("oficina/" + file); }
    private android.graphics.Bitmap picture(String file) throws IOException {
        org.json.JSONObject o = note(file);
        BitmapFactory.Options how = new BitmapFactory.Options();
        how.inScaled = false;
        byte[] b = Nets.all(far(), file, o.optInt("size"), o.optString("sha"));
        android.graphics.Bitmap out = BitmapFactory.decodeByteArray(b, 0, b.length, how);
        if (out == null) throw new IOException("desenho estragado");
        return out;
    }
    /** A folha de um lugar (a Feira, a Encruzilhada): baixada na primeira vez, numa linha à parte; até lá aparece o quintal. Sem internet, tenta de novo de meio em meio minuto. */
    private final class Place implements GlStage.Sheet {
        private final String file;
        Place(String f) { file = f; }
        private boolean here, busy;
        private long next;
        @Override public synchronized boolean ready() {
            if (here || busy || System.nanoTime() / 1000000 < next && next != 0) return here;
            try { org.json.JSONObject o = note(file); here = Nets.kept(far(), file, o.optLong("size"), o.optString("sha")); } catch (IOException e) { Log.w(TAG, "ERRO feira: " + e); }
            if (here) return true;
            busy = true;
            new Thread(() -> {
                try { picture(file).recycle(); } catch (IOException | OutOfMemoryError e) { Log.w(TAG, "feira: " + e); }
                synchronized (this) { busy = false; next = System.nanoTime() / 1000000 + 30000; try { org.json.JSONObject o = note(file); here = Nets.kept(far(), file, o.optLong("size"), o.optString("sha")); } catch (IOException e) { here = false; } }
            }, "feira").start();
            return false;
        }
        @Override public android.graphics.Bitmap get() throws IOException { android.graphics.Bitmap b = picture(file); Log.i(TAG, "FOLHA aberta: " + file); return b; }
    }
    private final GlStage.Sheet[] places = {null, new Place("feira.webp"), new Place("encruzilhada.webp")};      // na ordem de Yard.PLACES
    @Override public File ears() { return new File(getNoBackupFilesDir(), "ouvido"); }
    @Override public void copy(String s) {
        runOnUiThread(() -> {
            android.content.ClipData d = android.content.ClipData.newPlainText("", s);
            if (Build.VERSION.SDK_INT >= 24) try {           // o Android 13 mostra na tela o que foi copiado, menos o que se diz sensível
                android.os.PersistableBundle b = new android.os.PersistableBundle();
                b.getClass().getMethod("putBoolean", String.class, boolean.class).invoke(b, "android.content.extra.IS_SENSITIVE", true);
                android.content.ClipDescription.class.getMethod("setExtras", android.os.PersistableBundle.class).invoke(d.getDescription(), b);
            } catch (ReflectiveOperationException e) { Log.i(TAG, "copiar: " + e); }
            ((android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(d);
        });
    }
    @Override public String load(String k, String def) { return prefs.getString(k, def); }
    @Override public void save(String k, String v) { prefs.edit().putString(k, v).apply(); }
    @Override public java.util.Map<String, ?> all() { return prefs.getAll(); }
    @Override public void drop(java.util.Collection<String> keys) { SharedPreferences.Editor e = prefs.edit(); for (String k : keys) e.remove(k); e.apply(); }
    @Override public void quit() { runOnUiThread(() -> { if (Away.busy()) moveTaskToBack(true); else finish(); }); }        // com trabalho andando, sai da tela sem fechar
    private volatile int padId = -1;                        // controle em uso; -1: toque
    @SuppressWarnings("deprecation")
    @Override public void buzz(int ms, float force) {
        try {
            InputDevice d = padId < 0 ? null : InputDevice.getDevice(padId);
            android.os.Vibrator v = d == null ? null : d.getVibrator();
            boolean pad = v != null && v.hasVibrator();
            if (!pad) v = (android.os.Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            if (ms == 0) { v.cancel(); return; }
            if (pad) ms = Math.max(60, ms);                 // motor de controle demora a girar
            if (Build.VERSION.SDK_INT >= 26 && (boolean) android.os.Vibrator.class.getMethod("hasAmplitudeControl").invoke(v)) {
                Class<?> e = Class.forName("android.os.VibrationEffect");
                Object one = e.getMethod("createOneShot", long.class, int.class).invoke(null, (long) ms, Math.max(1, Math.round(force * 255)));
                android.os.Vibrator.class.getMethod("vibrate", e).invoke(v, one);
            } else if (force < 0.3f) {                      // só liga e desliga: fraco é picotado
                long[] p = new long[ms / 24 * 2];
                java.util.Arrays.fill(p, 12);
                p[0] = 0;
                v.vibrate(p, -1);
            } else v.vibrate(ms);
        } catch (RuntimeException | ReflectiveOperationException e) { Log.w(TAG, "vibrar: " + e); }
    }
    @Override public String version() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
        catch (android.content.pm.PackageManager.NameNotFoundException e) { throw new IllegalStateException(e); }
    }
    @Override public String device() { return Build.MANUFACTURER + " " + Build.MODEL + ", Android " + Build.VERSION.RELEASE + " (" + Build.VERSION.SDK_INT + "), " + Runtime.getRuntime().availableProcessors() + " núcleos, " + Build.SUPPORTED_ABIS[0]; }
    /* Sala na mesma Wi-Fi: o endereço do aparelho e o MulticastLock para o broadcast chegar */
    private android.net.wifi.WifiManager.MulticastLock multicast;
    @Override public Lan.Wifi wifi() { return this; }
    @SuppressWarnings("deprecation")
    @Override public String ip() {
        try {
            android.net.wifi.WifiManager w = (android.net.wifi.WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
            int a = w == null ? 0 : w.getConnectionInfo().getIpAddress();
            if (a != 0) return (a & 255) + "." + (a >> 8 & 255) + "." + (a >> 16 & 255) + "." + (a >> 24 & 255);
        } catch (RuntimeException e) { Log.w(TAG, "wifi: " + e); }
        return Lan.localIp();                               // por exemplo, o aparelho que divide a própria conexão
    }
    @Override public synchronized void lock(boolean on) {
        try {
            if (on && multicast == null) {
                android.net.wifi.WifiManager w = (android.net.wifi.WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
                if (w == null) return;
                multicast = w.createMulticastLock("guitarrero");
                multicast.setReferenceCounted(false);
                multicast.acquire();
            } else if (!on && multicast != null) {
                multicast.release();
                multicast = null;
            }
        } catch (RuntimeException e) { Log.w(TAG, "multicast: " + e); }
    }
    @Override public void browse(String url) {
        runOnUiThread(() -> {
            try { startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url))); }
            catch (android.content.ActivityNotFoundException e) { Log.w(TAG, "navegador: " + e); }
        });
    }
    /** Entrega ao Android o APK já conferido. Devolve o que houve de errado, ou null. */
    @SuppressWarnings("deprecation")
    @Override public String install(File apk) {
        android.content.pm.PackageManager pm = getPackageManager();
        try {
            int what = android.content.pm.PackageManager.GET_SIGNATURES;
            android.content.pm.PackageInfo now = pm.getPackageInfo(getPackageName(), what), next = pm.getPackageArchiveInfo(apk.getPath(), what);
            if (next == null || !getPackageName().equals(next.packageName)) return "O arquivo não é o Guitarrêro.";
            if (next.signatures == null || !java.util.Arrays.equals(now.signatures, next.signatures)) return OTHER_KEY;
            android.content.pm.PackageInstaller.SessionParams p = new android.content.pm.PackageInstaller.SessionParams(android.content.pm.PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            p.setAppPackageName(getPackageName());
            if (Build.VERSION.SDK_INT >= 31) try { p.getClass().getMethod("setRequireUserAction", int.class).invoke(p, 2); }      // 2: se puder, sem perguntar
            catch (ReflectiveOperationException e) { Log.w(TAG, "instalar: " + e); }
            android.content.pm.PackageInstaller all = pm.getPackageInstaller();
            int id = all.createSession(p);
            try (android.content.pm.PackageInstaller.Session s = all.openSession(id)) {
                try (InputStream in = new java.io.FileInputStream(apk); java.io.OutputStream o = s.openWrite("jogo", 0, apk.length())) {
                    byte[] b = new byte[65536];
                    for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
                    s.fsync(o);
                }
                int mutable = Build.VERSION.SDK_INT >= 31 ? 1 << 25 : 0;           // o Android põe a resposta dentro deste aviso
                s.commit(android.app.PendingIntent.getBroadcast(this, id, new Intent(this, Installed.class), android.app.PendingIntent.FLAG_UPDATE_CURRENT | mutable).getIntentSender());
            }
            return null;
        } catch (IOException | RuntimeException | android.content.pm.PackageManager.NameNotFoundException e) {
            Log.w(TAG, "ERRO instalar: " + e);
            return "Não deu para instalar.";
        } finally { apk.delete(); }
    }
    /* ---------------------------------------------- voz */

    @Override public Talk.Wire wire(Talk t) { return new WebVoice(this, both, t, this::mic); }
    private static final int MIC = 8;
    private WebVoice.Answer micTo;                          // quem espera a resposta; a janela do Android tira o foco, mas não é sair da sala
    private String micFor;                                  // o que se pediu: microfone ou câmera
    private void mic(WebVoice.Answer to) { permit(android.Manifest.permission.RECORD_AUDIO, to); }
    void permit(String what, WebVoice.Answer to) {
        if (WebVoice.allowed(this, what) || !WebVoice.asks()) { to.got(WebVoice.allowed(this, what)); return; }
        micTo = to; micFor = what;
        requestPermissions(new String[] {what}, MIC);
    }
    /** O da tela de afinar a voz; o da sala é o de cima. */
    @Override public Mic mic() { return DeviceMic.has(this) ? new DeviceMic(this, this::mic) : null; }
    private static final int NOTE = 9;
    @Override public void begin(Job j) { Away.begin(this, j); runOnUiThread(this::mayNotify); }
    @Override public void end(Job j, String title, String text) { Away.end(this, j, title, text); }
    @Override public void tell(String to, String title, String text) { runOnUiThread(() -> Away.tell(this, to, title, text)); }
    @Override public void ring(long at) { runOnUiThread(() -> Bell.set(this, at)); }
    private volatile boolean may = true;                    // visto ao voltar ao jogo, e não a cada quadro
    @Override public boolean mayTell() { return may; }
    /** Do Android 13 em diante há uma janela; recusada duas vezes, ou nos mais velhos, só na página de ajustes do jogo. */
    @Override public void askTell() {
        runOnUiThread(() -> {
            if (may) return;
            String p = "android.permission.POST_NOTIFICATIONS";
            if (Build.VERSION.SDK_INT >= 33 && (prefs.getString("avisos", "").isEmpty() || shouldShowRequestPermissionRationale(p))) { prefs.edit().putString("avisos", "1").apply(); requestPermissions(new String[] {p}, NOTE); return; }
            startActivity(new Intent("android.settings.APP_NOTIFICATION_SETTINGS").putExtra("android.provider.extra.APP_PACKAGE", getPackageName()));
        });
    }
    private boolean allowed() {
        try { return Build.VERSION.SDK_INT < 24 || (Boolean) android.app.NotificationManager.class.getMethod("areNotificationsEnabled").invoke(getSystemService(NOTIFICATION_SERVICE)); }
        catch (ReflectiveOperationException e) { return true; }
    }
    /** Do Android 13 em diante, avisar pede licença: uma vez só, quando começa o primeiro trabalho demorado. Sem ela, o trabalho segue igual. */
    private void mayNotify() {
        String p = "android.permission.POST_NOTIFICATIONS";
        if (Build.VERSION.SDK_INT < 33 || micTo != null || Away.away() || checkSelfPermission(p) == android.content.pm.PackageManager.PERMISSION_GRANTED || !prefs.getString("avisos", "").isEmpty()) return;
        prefs.edit().putString("avisos", "1").apply();
        requestPermissions(new String[] {p}, NOTE);
    }
    @Override public void onRequestPermissionsResult(int code, String[] what, int[] how) {
        may = allowed();
        if (code != MIC || micTo == null) return;
        WebVoice.Answer to = micTo;
        micTo = null;
        to.got(WebVoice.allowed(this, micFor));
    }

    /* ---------------------------------------------- tocar com gestos */

    /** Antes do Android 7 o WebView do sistema costuma ser velho demais para isto. */
    @Override public boolean camera() { return Build.VERSION.SDK_INT >= 24 && getPackageManager().hasSystemFeature(android.content.pm.PackageManager.FEATURE_CAMERA_ANY); }
    private volatile WebHand page;
    @Override public Hand.Wire hand(Hand h) { return page = new WebHand(this, both, h); }
    boolean up() { return seenH > seenW; }
    @Override public int heat() {                           // do Android 10 em diante
        if (Build.VERSION.SDK_INT < 29) return -1;
        try { return (Integer) android.os.PowerManager.class.getMethod("getCurrentThermalStatus").invoke(getSystemService(POWER_SERVICE)); } catch (ReflectiveOperationException | RuntimeException e) { return -1; }
    }
    @Override public Eyes.Lens lens() { return camera() ? new DeviceEye(this) : null; }
    @Override public void ease() { android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_DISPLAY); }       // logo abaixo do desenho: quem espera a mão é a música
    /** Quantos quartos de volta a tela está girada. */
    int tilted() { return getWindowManager().getDefaultDisplay().getRotation(); }
    @Override public byte[] palms(String name, Hand.Load l) throws IOException {
        org.json.JSONObject o;
        try { o = new org.json.JSONObject(Library.text(asset("mao/arquivos.json"))).getJSONObject(name); } catch (org.json.JSONException e) { throw new IOException(e); }
        File dir = new File(getNoBackupFilesDir(), "mao");
        int size = o.optInt("size");
        String sum = o.optString("sha");
        boolean far = !Nets.kept(dir, "mao/" + name, size, sum);
        byte[] b = new byte[size];
        try (InputStream in = Nets.open(dir, "mao/" + name, size, sum)) { for (int at = 0, n; at < size; at += n) { if ((n = in.read(b, at, Math.min(65536, size - at))) < 0) throw new IOException("veio pela metade"); l.at((at + n) / (double) size, far); } }
        return b;
    }
    /** Um pedaço da tela virtual, em pixels da tela. */
    int[] pixels(float x, float y, float w, float h) { return new int[] {Math.round(x * touchScale + padX), Math.round(y * touchScale + padY), Math.round(w * touchScale), Math.round(h * touchScale)}; }

    @Override public Studio.Decoder decoder() {
        return new Studio.Decoder() {
            @Override public Transcriber.Mono decode(File f, Library.Progress p) throws IOException, Transcriber.Refused { return new DeviceDecoder().decode(f, p); }
            @Override public void pcm(File f, Library.Progress p, Studio.Pcm to) throws IOException, Transcriber.Refused { new DeviceDecoder().pcm(f, p, to); }
            @Override public Studio.Band band(File f, java.util.List<String> want, org.json.JSONObject was, Studio.Kept kept, java.util.List<String> by, Studio.Says p) throws IOException, Transcriber.Refused {
                if (Build.VERSION.SDK_INT < 26 || !WebEar.able(MainActivity.this)) return null;
                return WebEar.hear(MainActivity.this, both, f, ears(), want, was, kept, by, p, new WebEar.Desk() {
                    @Override public boolean playing() { return game.onBoard(); }
                    @Override public void took(String text) { save("tempo", text); }
                });
            }
        };
    }

    private volatile Game.Picked picked;
    private static final int PICK = 7;
    @Override public void pick(Game.Picked to) {
        picked = to;
        runOnUiThread(() -> {
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).setType("audio/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try { startActivityForResult(i, PICK); }
            catch (android.content.ActivityNotFoundException e) { game.studio.status = "Este aparelho não tem um seletor de arquivos."; }
        });
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == WORDS && result == RESULT_OK && data != null && data.getData() != null) { read(data.getData()); return; }
        if (code != PICK || result != RESULT_OK || data == null) return;
        final java.util.List<android.net.Uri> all = new java.util.ArrayList<>();
        if (data.getClipData() != null) for (int i = 0; i < data.getClipData().getItemCount(); i++) all.add(data.getClipData().getItemAt(i).getUri());
        else if (data.getData() != null) all.add(data.getData());
        final Game.Picked to = picked != null ? picked : game::bring;       // o Android pode ter refeito a tela enquanto a pessoa escolhia
        game.studio.status = "Copiando...";
        new Thread(() -> { for (android.net.Uri u : all) take(u, to); }, "copia").start();
    }
    private static final int WORDS = 8;
    private volatile Game.Answer words;
    /** Um arquivo de texto, para a letra no editor. Os aparelhos não sabem o tipo do .lrc: aparecem todos. */
    @Override public void text(Game.Answer to) {
        words = to;
        runOnUiThread(() -> {
            try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE), WORDS); }
            catch (android.content.ActivityNotFoundException e) { Log.w(TAG, "letra: " + e); }
        });
    }
    private void read(android.net.Uri u) {
        final Game.Answer to = words;
        if (to == null) return;                             // o Android refez a tela, e o editor fechou
        new Thread(() -> {
            byte[] b = new byte[200001];
            int n = 0;
            try (InputStream in = getContentResolver().openInputStream(u)) { for (int k; in != null && n < b.length && (k = in.read(b, n, b.length - n)) > 0; ) n += k; }
            catch (IOException | RuntimeException e) { Log.w(TAG, "letra: " + e); }
            to.got(n == b.length ? "" : Tracks.decode(java.util.Arrays.copyOf(b, n)));       // grande demais para ser letra
        }, "letra").start();
    }
    private File copy(InputStream from) throws IOException {
        File out = File.createTempFile("entra", ".tmp", studio());
        try (InputStream in = from; java.io.FileOutputStream f = new java.io.FileOutputStream(out)) {
            byte[] b = new byte[65536];
            long all = 0;
            for (int n; (n = in.read(b)) > 0 && all <= Studio.MAX_BYTES; all += n) f.write(b, 0, n);        // o que passa do limite é recusado depois
            return out;
        } catch (IOException | RuntimeException e) { out.delete(); throw e; }
    }
    private void take(android.net.Uri u, Game.Picked to) {
        String name = "música", title = null, artist = null;
        File f = null;
        try (android.database.Cursor c = getContentResolver().query(u, new String[] {android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
        } catch (RuntimeException e) { Log.w(TAG, "nome: " + e); }
        try {
            InputStream in = getContentResolver().openInputStream(u);
            if (in == null) throw new IOException("vazio");
            f = copy(in);
            android.media.MediaMetadataRetriever m = new android.media.MediaMetadataRetriever();
            try {
                m.setDataSource(f.getPath());
                title = m.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_TITLE);
                artist = m.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_ARTIST);
            } catch (RuntimeException e) { Log.w(TAG, "tags: " + e); }
            finally { try { m.release(); } catch (Exception e) { Log.w(TAG, "tags: " + e); } }
        } catch (IOException | RuntimeException e) { Log.w(TAG, "ERRO copiar " + e); }
        to.got(f, name, title, artist);
    }
    @Override public void log(String s) { Log.i(TAG, s); }
    @Override public android.graphics.Bitmap story(String name, int small) throws IOException {
        try {
            org.json.JSONObject o = new org.json.JSONObject(Library.text(asset("causo-arquivos.json"))).getJSONObject(name);
            java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
            byte[] part = new byte[32768];
            try (InputStream in = Nets.open(new File(getNoBackupFilesDir(), "causo"), "causo/" + o.getString("file"), o.getLong("size"), o.getString("sha"))) { for (int n; (n = in.read(part)) > 0; ) b.write(part, 0, n); }
            BitmapFactory.Options q = new BitmapFactory.Options();
            q.inSampleSize = small; q.inScaled = false;
            return BitmapFactory.decodeByteArray(b.toByteArray(), 0, b.size(), q);
        } catch (org.json.JSONException e) { throw new IOException(e); }
    }
    @Override public android.graphics.Bitmap picture(File f, long at, int bytes) {
        byte[] d = new byte[bytes];
        try (java.io.RandomAccessFile r = new java.io.RandomAccessFile(f, "r")) { r.seek(at); r.readFully(d); } catch (IOException e) { return null; }
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(d, 0, bytes, o);
        if (o.outWidth <= 0 || o.outHeight <= 0) return null;
        o.inJustDecodeBounds = false;
        while (Math.max(o.outWidth, o.outHeight) / (Math.max(1, o.inSampleSize) * 2) >= 480) o.inSampleSize = Math.max(1, o.inSampleSize) * 2;      // capa enorme não enche a memória
        return BitmapFactory.decodeByteArray(d, 0, bytes, o);
    }
    @Override public void write(String title, Game.Answer to) { slip(title, "", 0, to); }
    @Override public void ask(String title, String now, int max, Game.Answer to) { slip(title, now, max, to); }
    private void slip(String title, String now, int max, Game.Answer to) {
        runOnUiThread(() -> {
            if (asking || isFinishing()) return;             // dois toques seguidos abrem uma só
            asking = true;
            game.clicks.say("abre");
            boolean up = view.getHeight() > view.getWidth();
            DeviceSlip d = new DeviceSlip(this, paper, touchScale, view.getWidth() / touchScale, up, title, now, max, s -> game.soon(() -> to.got(s)));       // a resposta mexe nas listas que o desenho lê
            d.setOnDismissListener(x -> { asking = false; game.clicks.say("fecha"); });
            d.show();
        });
    }
    private Art paper;                                      // a da janela de escrever, que pinta fora da linha do jogo
    private boolean asking;                                 // o teclado tira o foco da tela, mas não é sair do jogo
    /* O campo de Procurar: a letra e o cursor são do Android, e o papel embaixo, do jogo */
    private EditText field;
    private Game.Answer typed;                              // nula enquanto o jogo troca o texto
    private Runnable sent;                                  // conversa: o que fazer quando a pessoa manda; nulo no Procurar
    @Override public boolean type(String now, float[] box, Game.Answer to) { return line(now, box, 60, "Música ou artista", to, null); }
    @Override public boolean line(final String now, float[] box, final int max, final String hint, final Game.Answer to, final Runnable go) {
        final float[] b = box.clone();
        runOnUiThread(() -> {
            android.view.inputmethod.InputMethodManager keys = (android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            typed = null;
            if (now != null && field != null && (sent == null) != (go == null)) { both.removeView(field); field = null; }      // de um campo para o outro
            sent = go;
            if (now == null) {
                if (field == null) return;
                keys.hideSoftInputFromWindow(field.getWindowToken(), 0);
                both.removeView(field); field = null;
                getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_UNSPECIFIED);
                view.requestFocus();
                return;
            }
            if (field == null) {
                getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING);      // os achados ficam no alto: a tela não sobe nem encolhe
                field = new EditText(this);
                field.setSingleLine();
                field.setInputType(InputType.TYPE_CLASS_TEXT | (go == null ? InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS : InputType.TYPE_TEXT_FLAG_CAP_SENTENCES | InputType.TYPE_TEXT_FLAG_AUTO_CORRECT));
                field.setImeOptions((go == null ? EditorInfo.IME_ACTION_SEARCH : EditorInfo.IME_ACTION_SEND) | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
                field.setFilters(new InputFilter[] {new InputFilter.LengthFilter(max)});
                field.setBackground(null); field.setPadding(0, 0, 0, 0); field.setIncludeFontPadding(false);
                field.setGravity(android.view.Gravity.CENTER_VERTICAL);
                field.setTypeface(art.plain); field.setTextColor(Art.INK);
                field.setContentDescription(hint);
                field.setOnEditorActionListener((v, a, k) -> { Runnable r = sent; if (r != null) { if (k == null || k.getAction() == KeyEvent.ACTION_DOWN) r.run(); return true; } keys.hideSoftInputFromWindow(v.getWindowToken(), 0); return true; });
                field.addTextChangedListener(new android.text.TextWatcher() {
                    @Override public void beforeTextChanged(CharSequence s, int a, int c, int d) { }
                    @Override public void onTextChanged(CharSequence s, int a, int c, int d) { }
                    @Override public void afterTextChanged(android.text.Editable s) { Game.Answer t = typed; if (t != null) t.got(s.toString()); }
                });
                both.addView(field);
            }
            int[] at = pixels(b[0], b[1], b[2], b[3]);
            android.widget.FrameLayout.LayoutParams p = new android.widget.FrameLayout.LayoutParams(at[2], at[3]);
            p.leftMargin = at[0]; p.topMargin = at[1];
            field.setLayoutParams(p);
            field.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, b[4] * touchScale);
            if (!now.contentEquals(field.getText())) { field.setText(now); field.setSelection(field.length()); }
            typed = to;
            field.requestFocus();
            field.post(() -> { if (field != null) keys.showSoftInput(field, 0); });
        });
        return true;
    }
    /** Tecla que é do campo, e não do jogo: letras, apagar e, no teclado de verdade, andar pelo texto. */
    private boolean writes(KeyEvent e) {
        int k = e.getKeyCode();
        if (field == null || !field.hasFocus() || KeyEvent.isGamepadButton(k)) return false;
        if (k == KeyEvent.KEYCODE_DPAD_LEFT || k == KeyEvent.KEYCODE_DPAD_RIGHT) return field.length() > 0 && e.getDevice() != null && e.getDevice().getKeyboardType() == InputDevice.KEYBOARD_TYPE_ALPHABETIC;
        return k == KeyEvent.KEYCODE_DEL || k == KeyEvent.KEYCODE_FORWARD_DEL || e.getUnicodeChar() >= ' ';
    }
}
