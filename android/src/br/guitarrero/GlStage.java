package br.guitarrero;

import android.graphics.Bitmap;
import android.graphics.Rect;
import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLSurface;
import android.opengl.GLES20;
import android.opengl.GLUtils;
import android.view.Surface;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.nio.ShortBuffer;

/** Pinta o quintal e a madeira na placa de vídeo, na Surface de baixo. Mesmas contas de web/js/yard.js. Tudo na thread do desenho. */
final class GlStage implements Yard.Stage {
    private static final int MAXP = 3000, ES3 = 0x40, MAX_LEVEL = 0x813D;
    private static final String VS = "attribute vec2 pos; attribute vec2 uv; attribute vec4 tone; attribute float deep; uniform vec2 size; varying vec2 t; varying vec4 k;\n"
        + "void main() { t = uv; k = tone; gl_Position = vec4((pos / size * 2. - 1.) * vec2(1, -1) * deep, 0, deep); }";
    // tone.a: 1 cobre, 0 soma, .5 meio a meio. O ruído de meio tom evita faixas no céu.
    private static final String FS = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec2 t; varying vec4 k; uniform sampler2D art;\n"
        + "void main() { vec4 c = texture2D(art, t); float n = fract(sin(dot(mod(gl_FragCoord.xy, 64.), vec2(12.9898, 78.233))) * 437.585) - .5;\n"
        + "  gl_FragColor = vec4(c.rgb * k.rgb + n * c.a * k.a / 170., c.a * k.a); }";
    // Nos perfis leves o ruído sai: a conta pesa em cada ponto, e cada ponto da tela é pintado umas três vezes.
    private static final String PLAIN = "#ifdef GL_FRAGMENT_PRECISION_HIGH\n#define P highp\n#else\n#define P mediump\n#endif\nprecision mediump float; varying P vec2 t; varying vec4 k; uniform sampler2D art;\nvoid main() { vec4 c = texture2D(art, t); gl_FragColor = vec4(c.rgb * k.rgb, c.a * k.a); }";

    private EGLDisplay dpy = EGL14.EGL_NO_DISPLAY;
    private EGLContext ctx = EGL14.EGL_NO_CONTEXT;
    private EGLSurface out = EGL14.EGL_NO_SURFACE;
    private int size, art, wood, buffer, fair;
    private boolean three;
    /** De onde vem a folha da Feira (feira.webp), decodificada só quando ela é escolhida. */
    interface Sheet { boolean ready(); Bitmap get() throws java.io.IOException; }      // ready: já está no aparelho; se não, manda buscar e responde na hora
    private final Sheet[] sheets;                           // a folha de cada lugar de Yard.PLACES; null: não tem, ou já falhou nesta abertura
    GlStage(Sheet[] s) { sheets = s.clone(); }
    private final FloatBuffer plank = ByteBuffer.allocateDirect(4 * 180).order(ByteOrder.nativeOrder()).asFloatBuffer();

    private static void must(boolean ok, String what) { if (!ok) throw new IllegalStateException(what + ": " + EGL14.eglGetError()); }

    /** Falha com IllegalStateException se o aparelho não tem o que é preciso; close() limpa o que ficou. */
    void open(Surface s, Bitmap atlas, Rect plankAt, boolean smooth, boolean grain) {
        dpy = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
        int[] v = new int[2], n = new int[1];
        must(EGL14.eglInitialize(dpy, v, 0, v, 1), "EGL");
        EGLConfig[] cfg = new EGLConfig[1];
        for (int samples : new int[] {smooth ? 4 : 0, 0}) { // suaviza as beiradas quando dá
            int[] want = {EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_SAMPLES, samples, EGL14.EGL_NONE};
            if (n[0] == 0 && !EGL14.eglChooseConfig(dpy, want, 0, cfg, 0, 1, n, 0)) n[0] = 0;      // só n diz se achou: sem nenhuma, cfg[0] vem com lixo
        }
        must(n[0] > 0 && cfg[0] != null, "configuração");
        EGL14.eglGetConfigAttrib(dpy, cfg[0], EGL14.EGL_RENDERABLE_TYPE, v, 0);
        three = (v[0] & ES3) != 0;
        ctx = EGL14.eglCreateContext(dpy, cfg[0], EGL14.EGL_NO_CONTEXT, new int[] {EGL14.EGL_CONTEXT_CLIENT_VERSION, three ? 3 : 2, EGL14.EGL_NONE}, 0);
        must(!EGL14.EGL_NO_CONTEXT.equals(ctx), "contexto");          // equals: o objeto é novo mesmo quando falha
        out = EGL14.eglCreateWindowSurface(dpy, cfg[0], s, new int[] {EGL14.EGL_NONE}, 0);
        must(!EGL14.EGL_NO_SURFACE.equals(out) && EGL14.eglMakeCurrent(dpy, out, out, ctx), "superfície");
        EGL14.eglSwapInterval(dpy, 0);                      // quem marca o passo é o laço do jogo

        int prog = GLES20.glCreateProgram();
        for (int type : new int[] {GLES20.GL_VERTEX_SHADER, GLES20.GL_FRAGMENT_SHADER}) {
            int h = GLES20.glCreateShader(type);
            GLES20.glShaderSource(h, type == GLES20.GL_VERTEX_SHADER ? VS : grain ? FS : PLAIN);
            GLES20.glCompileShader(h);
            GLES20.glAttachShader(prog, h);
        }
        String[] names = {"pos", "uv", "tone", "deep"};
        for (int i = 0; i < 4; i++) GLES20.glBindAttribLocation(prog, i, names[i]);
        GLES20.glLinkProgram(prog);
        GLES20.glGetProgramiv(prog, GLES20.GL_LINK_STATUS, v, 0);
        if (v[0] == 0) throw new IllegalStateException("programa: " + GLES20.glGetProgramInfoLog(prog));
        GLES20.glUseProgram(prog);
        size = GLES20.glGetUniformLocation(prog, "size");
        GLES20.glDisable(GLES20.GL_DEPTH_TEST);
        GLES20.glEnable(GLES20.GL_BLEND);
        GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA);
        v[0] = 0;
        GLES20.glGetIntegerv(GLES20.GL_MAX_TEXTURE_SIZE, v, 0);
        must(v[0] >= Math.max(atlas.getWidth(), atlas.getHeight()), "textura até " + v[0]);
        art = texture(atlas, three, false);
        Bitmap b = Bitmap.createBitmap(atlas, plankAt.left, plankAt.top, plankAt.width(), plankAt.height());
        wood = texture(b, true, true);
        ShortBuffer idx = ByteBuffer.allocateDirect(MAXP * 12).order(ByteOrder.nativeOrder()).asShortBuffer();
        for (int i = 0; i < MAXP; i++) for (int k : new int[] {0, 1, 2, 1, 3, 2}) idx.put((short) (i * 4 + k));
        idx.position(0);
        int[] buf = new int[2];
        GLES20.glGenBuffers(2, buf, 0);
        buffer = buf[0];
        GLES20.glBindBuffer(GLES20.GL_ELEMENT_ARRAY_BUFFER, buf[1]);
        GLES20.glBufferData(GLES20.GL_ELEMENT_ARRAY_BUFFER, MAXP * 12, idx, GLES20.GL_STATIC_DRAW);
        GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, buffer);
        for (int i = 0; i < 3; i++) GLES20.glEnableVertexAttribArray(i);
        int e = GLES20.glGetError();
        if (e != 0) throw new IllegalStateException("GL " + e);
    }

    private static int texture(Bitmap b, boolean mips, boolean repeat) {
        int[] t = new int[1];
        GLES20.glGenTextures(1, t, 0);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, t[0]);
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0);
        if (mips && !repeat) GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, MAX_LEVEL, 1);       // a folga entre os desenhos só cobre uma redução
        if (mips) GLES20.glGenerateMipmap(GLES20.GL_TEXTURE_2D);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, mips ? GLES20.GL_LINEAR_MIPMAP_LINEAR : GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        int wrap = repeat ? GLES20.GL_REPEAT : GLES20.GL_CLAMP_TO_EDGE;
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, wrap);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, wrap);
        return t[0];
    }

    /** Começo do quadro: a parte da Surface que o jogo ocupa. */
    void begin(int x, int y, int w, int h, float vw, float vh) {
        if (vh > vw) { int c = Yard.OVER[fair != 0 ? there : 0]; GLES20.glClearColor((c >> 16) / 255f, (c >> 8 & 255) / 255f, (c & 255) / 255f, 1); } else GLES20.glClearColor(0, 0, 0, 1);      // o alto do céu da cena
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT);
        port[0] = x; port[1] = y; port[2] = w; port[3] = h;
        this.vw = vw; this.vh = vh;
    }
    private final int[] port = new int[4];
    private float vw = 640, vh = 360;
    private void pointers(int stride) {
        GLES20.glVertexAttribPointer(0, 2, GLES20.GL_FLOAT, false, stride, 0);
        GLES20.glVertexAttribPointer(1, 2, GLES20.GL_FLOAT, false, stride, 8);
        GLES20.glVertexAttribPointer(2, 4, GLES20.GL_FLOAT, false, stride, 16);
    }
    private int there;                                      // de que lugar é a folha aberta
    @Override public boolean fair(int place) {
        if (fair != 0 && there != place) { GLES20.glDeleteTextures(1, new int[] {fair}, 0); fair = 0; }
        if (place > 0 && fair == 0 && sheets != null && sheets[place] != null && sheets[place].ready()) {
            Bitmap b = null;
            try { b = sheets[place].get(); } catch (java.io.IOException | OutOfMemoryError e) { android.util.Log.w("Guitarrero", "ERRO feira: " + e); }
            if (b == null) sheets[place] = null; else { fair = texture(b, three, false); there = place; b.recycle(); }
        }
        return fair != 0;
    }
    @Override public void yard(int figures, int width, float[] at) {
        float s = port[2] / vw;
        GLES20.glViewport(port[0] + Math.round(at[0] * s), port[1] + Math.round((vh - at[1] - at[3]) * s), Math.round(at[2] * s), Math.round(at[3] * s));
        ByteBuffer m = Cena.M.duplicate();
        m.position(Cena.vtx_at());
        int own = Cena.fair();                            // as primeiras figuras são da folha do lugar
        GLES20.glUniform2f(size, width, 240);
        GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, figures * 128, m, GLES20.GL_STREAM_DRAW);
        pointers(32);
        GLES20.glDisableVertexAttribArray(3);
        GLES20.glVertexAttrib1f(3, 1);
        if (own > 0) { GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, fair); GLES20.glDrawElements(GLES20.GL_TRIANGLES, own * 6, GLES20.GL_UNSIGNED_SHORT, 0); }
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, art);
        GLES20.glDrawElements(GLES20.GL_TRIANGLES, (figures - own) * 6, GLES20.GL_UNSIGNED_SHORT, own * 12);
        GLES20.glViewport(port[0], port[1], port[2], port[3]);
    }
    @Override public void night(float from, float to) {
        float[] y = {from, to, to, vh}, dark = {0, 1, 1, 1};
        plank.position(0);
        for (int i = 0; i < 8; i++) {
            float k = dark[i / 4 * 2 + i % 4 / 2];
            plank.put(i % 2 * vw).put(y[i / 4 * 2 + i % 4 / 2]).put(Yard.white[0]).put(Yard.white[1]).put(k * 9 / 255).put(k * 7 / 255).put(k * 9 / 255).put(k);
        }
        plank.position(0);
        GLES20.glUniform2f(size, vw, vh);
        GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, 256, plank, GLES20.GL_STREAM_DRAW);
        GLES20.glDrawElements(GLES20.GL_TRIANGLES, 12, GLES20.GL_UNSIGNED_SHORT, 0);
    }
    @Override public boolean wood(float[] v) {
        plank.position(0);
        plank.put(v).position(0);
        GLES20.glUniform2f(size, vw, vh);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, wood);
        GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, 720, plank, GLES20.GL_STREAM_DRAW);
        pointers(36);
        GLES20.glEnableVertexAttribArray(3);
        GLES20.glVertexAttribPointer(3, 1, GLES20.GL_FLOAT, false, 36, 32);
        GLES20.glDrawElements(GLES20.GL_TRIANGLES, 30, GLES20.GL_UNSIGNED_SHORT, 0);
        return true;
    }
    boolean end() { return EGL14.eglSwapBuffers(dpy, out); }

    void close() {
        if (dpy == EGL14.EGL_NO_DISPLAY) return;
        EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT);
        if (!EGL14.EGL_NO_SURFACE.equals(out)) EGL14.eglDestroySurface(dpy, out);
        if (!EGL14.EGL_NO_CONTEXT.equals(ctx)) EGL14.eglDestroyContext(dpy, ctx);
        EGL14.eglReleaseThread();
        dpy = EGL14.EGL_NO_DISPLAY; out = EGL14.EGL_NO_SURFACE; ctx = EGL14.EGL_NO_CONTEXT;
    }
}
