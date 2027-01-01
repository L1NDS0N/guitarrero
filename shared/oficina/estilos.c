// Os outros 17 estilos de tools/estilos.py. Cada um lê h, L, Ls, M, sd, edge, rim, red e horn e escreve C.
#define ST static __attribute__((noinline)) void
#define IN (M[z] > .5f)
#define DD mx(sd[z], 0)
typedef const float P3[3];
static int ck = 1; static float ca, cb, cpx, cpy; static int cu, cv;          // caco: distância ao 1o e ao 2o ponto, centro e número
/** Os nove pontos em volta só mudam quando se passa de um quadro da malha para outro: ficam guardados. */
static __attribute__((noinline)) void cell(float X, float Y, float s, int seed, float jit) {
    static float px[9], py[9]; static int kx, ky, ks, kc; int ix = (int) fl(X / s), iy = (int) fl(Y / s), b = 0; float d1 = 81, d2 = 81;
    if (ix != kx || iy != ky || ks != seed || kc != ck) { kc = ck; kx = ix; ky = iy; ks = seed; for (int k = 0; k < 9; k++) { int u = ix + k % 3 - 1, v = iy + k / 3 - 1; px[k] = (u + .5f + rnd(u, v, seed) * jit) * s; py[k] = (v + .5f + rnd(u, v, seed + 50) * jit) * s; } }
    for (int k = 0; k < 9; k++) { float x = X - px[k], y = Y - py[k], d = x * x + y * y; if (d < d1) { d2 = d1; d1 = d; b = k; } else if (d < d2) d2 = d; }
    ca = sq(d1); cb = sq(d2); cpx = px[b]; cpy = py[b]; cu = ix + b % 3 - 1; cv = iy + b / 3 - 1;
}
static int at(float X, float Y) { int x = (int) fl(CX + X * R), y = (int) fl(CY - Y * R); x = x < 0 ? 0 : x >= W ? W - 1 : x; y = y < 0 ? 0 : y >= H ? H - 1 : y; return y * W + x; }
static const float *tone(P3 *p, const float *cut, int n, float l) { int k = 0; while (k < n && l >= cut[k]) k++; return p[k]; }
static inline void put(float *o, const float *p) { o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; }
static inline void mul(float *o, float k) { o[0] *= k; o[1] *= k; o[2] *= k; }
static inline void add(float *o, float r, float g, float b, float k) { o[0] += r * k; o[1] += g * k; o[2] += b * k; }
/** A cor da peça, como foi esculpida: tom e calor viram vermelho, verde e azul. */
static void tint(float *p, int z) { float l = T1[z], x = T2[z], g = 1.04f - .2f * x + .12f * cl((l - 116) / 12) * cl((x - .75f) * 6), r = (1 - .59f * g + .11f * x) / .41f; p[0] = l * r; p[1] = l * g; p[2] = l * mx(0, r - x); }
static float nx, ny, nn;
/** Normal de a; hk: quanto do relevo há em a. Dentro da figura a inclinação dele vem da folha, que é mais fina do que a altura guardada. */
static void norm(float *a, int z, int i, int j, float k, float hk) { float x, y, u, v; slope(a, z, i, j, &x, &y); if (hk > 0 && IN) { slope(h, z, i, j, &u, &v); x += hk * (GX[z] - u); y += hk * (GY[z] - v); } float l = 1 / sq(x * x + y * y + k * k); nx = -x * l; ny = -y * l; nn = k * l; }
static inline float lam(float x, float y, float w) { return mx(0, (nx * x + ny * y + nn * w) / sq(x * x + y * y + w * w)); }
static inline float pw(float x, int n) { float r = 1; for (; n; n >>= 1, x *= x) if (n & 1) r *= x; return r; }
static float ex(float x) { if (x < -12) return 0; x = 1 + x / 256; for (int i = 0; i < 8; i++) x *= x; return x; }      // e^x, de -12 a 1
static inline int mod(int a, int b) { a %= b; return a < 0 ? a + b : a; }
static inline float fr(float x) { return x - fl(x); }
static void copy(float *d, float *s) { for (int i = 0; i < N; i++) d[i] = s[i]; }
static inline float hyp(float a, float b) { return sq(a * a + b * b); }

ST entalhado(void) {
    EACH { AT float d = hyp(X, Y), a = at2(Y, X), row = fl(d * 5 + nz(5, 40, X, Y) * .5f), f = d * 5 - row, gr = nz(8, 1.3f, X, Y * .0145f) * .6f + nz(9, 5, X, Y * .03f) * .7f;
        float b = -.05f * sq(ab(sn(a * (10 + row * 4) + row * 2.4f))) * mx(.2f, ab(sn(f * PI))) + nz(14, 9, X, Y) * .004f;
        a1[z] = (IN ? mx(h[z], b) : b) + nz(10, 2.2f, X, Y * .16f) * .0016f + nz(11, 6, X, Y) * .002f + gr * .0011f; o[0] = gr; }
    copy(a2, a1); blur(a2, .0125f); copy(a3, a1); blur(a3, .05f);
    EACH { AT float gr = o[0], b = a1[z], sh = 1; norm(a1, z, i, j, .8f, 1);
        for (int t = 1; t < 9; t++) { float p = t * .045f; int x = i - (int) (.655f * p * R), y = j - (int) (.756f * p * R); if (x < 0 || y < 0) break; sh = mn(sh, 1 - cl((a1[y * W + x] - b - p * .604f) / .05f)); }
        sh = sh * .72f + .28f; float ao = mx(.12f, 1 - mn(.5f, mx(0, a2[z] - b) * 6) - mn(.5f, mx(0, a3[z] - b) * 2.6f)), wear = nz(6, 14, X, Y) * .5f + nz(7, 3, X, Y) * .35f;
        float bare = mn(.85f, cl((b - a2[z]) * 13) * 1.1f + mx(0, wear - .85f) * .9f); set(o, 37, 27, 24); if (IN) tint(o, z);
        mix(o, 163, 106, 60, bare); mul(o, 1 + gr * .07f + wear * .05f); float df = lam(-.52f, -.6f, .6f) * sh * 1.35f + .2f, bk = mx(0, nx * .6f + ny * .45f + nn * .45f) * .16f, sp = pw(lam(-.27f, -.31f, .83f), 38) * sh * .28f;
        o[0] = o[0] * (df * 1.08f + bk * 1.2f) * ao + sp * 255; o[1] = o[1] * (df + bk * .55f) * ao + sp * 226; o[2] = o[2] * (df * .88f + bk * .3f) * ao + sp * 180; }
}
ST couro(int c) {
    EACH { AT float d = DD, in = IN, w = ab(sn(X * 7 + sn(Y * 5) * 1.2f) * cs(Y * 6 + sn(X * 4))) - .42f, v = in ? 0 : ex(-w * w * 250) * (d > .14f); o[0] = v;
        a1[z] = mn(h[z], .75f) * .42f + v * .035f - (in ? 0 : mx(-1.5f, mn(1.5f, nz(11, 4.5f, X, Y))) * .012f * (1 - v) + ex(-d * d * 1111) * .05f) - edge[z] * .01f + nz(12, 1.4f, X, Y) * .001f + nz(13, 60, X, Y) * .01f; }
    copy(a2, a1); blur(a2, .0175f);
    EACH { AT float v = o[0], in = IN; norm(a1, z, i, j, .8f, .42f); float df = lam(-.5f, -.6f, .7f) * 1.35f + .12f, sp = pw(lam(-.28f, -.34f, .9f), 24) * .7f, s = 1 - mn(.6f, mx(0, a2[z] - a1[z]) * 9);
        set(o, 60, 30, 18); mix(o, 148, 84, 42, in * .9f + v * .55f + nz(14, 30, X, Y) * .05f); mix(o, 52, 24, 18, horn[z] * .75f); mix(o, 122, 24, 18, red[z]); mul(o, (1 + nz(15, 10, X, Y) * .05f) * df * s); add(o, 120, 96, 70, sp);
        if (c) continue;
        float ex_ = mn(i, W - 1 - i) / R - .135f, ey = mn(j, H - 1 - j) / R - .135f, p = ex_ < ey ? ex_ : ey, l = ex_ < ey ? Y : X, u = ab(fr(l * 10) - .5f) * .1f; if ((ex_ < ey ? ey : ex_) < -.02f) continue;      // costura
        if (ab(p) < .024f && u < .048f) mix(o, 26, 12, 8, soft(.02f - ab(p), 1 / R)); if (ab(p) < .014f && u < .038f) { float k = 1.1f - ab(p) * 26; set(o, 226 * k, 196 * k, 140 * k); } }
}
ST metal(void) {
    EACH { AT float in = IN, an = at2(Y, X), s = X * .6f + Y * .35f, sh = .62f + .3f * ex(-(s - .35f) * (s - .35f) * 4) + .16f * ex(-(s + 1.1f) * (s + 1.1f) * 6.2f) + nz(5, 1.2f, X * .012f, Y) * .035f, f = 24 * q, w = 2.4f * f / R; set(o, 196 * sh, 158 * sh, 92 * sh);
        float ink = in ? mx(soft(tri(Y * f + h[z] * 26 * q + X * 3) - (L[z] * 1.7f - .1f), mx(.16f, w)), soft(tri(X * f - h[z] * 22 * q + Y * 4) - (L[z] * 2.6f + .05f), mx(.16f, w))) : 0, d = hyp(X, Y * .9f);
        if (!in && rim[z] < .3f) ink = mx(soft(tri(d * 9 + .35f * sn(an * 16 + d * 3)) - .84f, .2f), soft(tri(d * 9 - .35f * sn(an * 16 - d * 3)) - .84f, .2f));
        ink = mx(ink, edge[z]); if (!in && rim[z] > .35f) ink = 1;
        float bx = mn(i, W - i) / R, by = mn(j, H - j) / R, pt = cl(nz(21, 28, X, Y) * .5f + nz(22, 6, X, Y) * .3f + cl(mx(.27f - bx, .33f - by) * 3) - .35f), v = 1 + nz(23, 3, X, Y) * .1f; mix(o, 58 * v, 118 * v, 100 * v, pt * .75f);
        a1[z] = ink; mix(o, 34, 22, 14, ink * .93f); if (i && j) add(o, 50, 50, 50, cl(a1[z - W - 1] - ink)); mix(o, 140, 30, 20, red[z] * .7f); }
}
ST psico(void) {
    static P3 pal[6] = {{236, 64, 122}, {250, 150, 30}, {252, 214, 70}, {60, 176, 150}, {74, 48, 140}, {28, 16, 60}}, sk[5] = {{52, 20, 96}, {206, 40, 110}, {250, 130, 40}, {254, 216, 96}, {255, 246, 206}}, hr[5] = {{24, 12, 40}, {38, 96, 130}, {56, 176, 156}, {150, 226, 170}, {236, 250, 206}}; static const float cut[4] = {.24f, .46f, .72f, .95f};
    EACH { AT if (IN) { float l = L[z] + nz(31, 14, X, Y) * .03f; put(o, horn[z] > .5f ? tone(hr, cut, 4, l * 1.6f) : tone(sk, cut, 4, l)); mix(o, 24, 12, 40, edge[z]); }
        else { float wx = .16f * sn(Y * 3.1f + 1) + .09f * sn(X * 6 - Y * 2), wy = .18f * sn(X * 3.3f) + .08f * sn(Y * 7 + X * 3), d = mx(0, sd[at(X + wx, Y - wy)]) + DD * .4f, b = d * 6.6f + .35f * sn(at2(Y, X) * 5 + d * 2); put(o, pal[mod((int) fl(b), 6)]); mix(o, 24, 12, 40, soft(tri(b + .5f) - .9f, .12f)); if (rim[z] > .25f) set(o, 24, 12, 40); }
        mul(o, 1 + nz(33, 1.2f, X, Y) * .035f - cl(nz(34, 2, X, Y) + nz(35, 20, X, Y) * .7f - 2.3f) * .4f); }
}
/** Esmalte rachado: a conta cara (o segundo ponto mais perto) só se faz onde uma casa de 4 pontos tem mesmo uma rachadura por perto. */
ST glaze(void) {
    float w = 1.6f / R, far_ = .004f + w * .5f + 6.2f / R;
    for (int y = 0; y < H; y += 4) for (int x = 0; x < W; x += 4) {
        float X0 = (x + 2 - CX) / R, Y0 = (CY - y - 2) / R, dx = nz(44, 8, X0, Y0) * .01f, dy = nz(45, 8, X0, Y0) * .01f; cell(X0 + dx, Y0 + dy, .2f, 9, .45f); if (cb - ca > far_) continue;
        for (int j = y; j < y + 4 && j < H; j++) for (int i = x; i < x + 4 && i < W; i++) { AT cell(X + nz(44, 8, X, Y) * .01f, Y + nz(45, 8, X, Y) * .01f, .2f, 9, .45f); mix(o, 116, 96, 70, soft(.004f - (cb - ca), w) * .42f); }
    }
}
static float tile[128 * 128];                              // um quarto da estampa: o resto é espelho
ST pattern(void) {
    float w = 2.f / R;
    for (int j = 0; j < 128; j++) for (int i = 0; i < 128; i++) { float u = i / 254.f, v = j / 254.f; float a = .5f - u, b = .5f - v, r = hyp(a, b), an = cs(at2(b, a) * 8), p = mx(soft(.018f - ab(r - .27f - .03f * an), w), mx(soft(.012f - ab(r - .36f), w), soft(.13f + .06f * an - r, w) * .85f)); p = mx(p, soft(.012f - ab(hyp(u - .2f, v) - .11f - .02f * sn(at2(v, u - .2f) * 3)), w) * .8f); tile[j * 128 + i] = p; }
}
ST azulejo(int c) {
    float s = c ? 1.02f : .917f;
    pattern();
    EACH { AT float tx = X / s + .5f, ty = Y / s + .5f, gx = fr(tx) - .5f, gy = fr(ty) - .5f, u = ab(gx), v = ab(gy), in = IN, d = DD, br = nz(42, 3, X, Y * .25f) * .05f + nz(43, 30, X, Y) * .05f, k = 0, t = 1 + rnd((int) fl(tx), (int) fl(ty), 8) * .045f + nz(41, 50, X, Y) * .02f;
        set(o, 232 * t, 232 * t, 220 * t);
        if (in) { k = cl(1.02f - L[z] * 1.25f + br); k = fl(k * 4 + .5f) / 4 * .6f + k * .4f; k = mx(k, edge[z] * (.92f + br)); }
        else { float x = u * 254, y = v * 254, fx, fy; int a = (int) x, b = (int) y; a = a > 126 ? 126 : a; b = b > 126 ? 126 : b; fx = x - a; fy = y - b; const float *g = tile + b * 128 + a; float p = (g[0] + (g[1] - g[0]) * fx) * (1 - fy) + (g[128] + (g[129] - g[128]) * fx) * fy;
            k = mx(p * cl((d - .08f) * 14) * (.8f + br * 2), ex(-d * d * 69) * .35f + br * .3f); if (rim[z] > .4f) k = .92f + br; }
        mix(o, 96, 140, 200, k * 1.7f); mix(o, 18, 40, 112, (k - .42f) * 1.6f);
        
        float e = mx(u, v), bad = c ? 9 : mn(hyp(X - 1.33f, Y + 1.12f) - .375f, hyp(X + 1.32f, Y - 1.07f) - .262f); if (bad < .3f) bad += nz(46, 10, X, Y) * .035f; a2[z] = bad; a3[z] = e; a1[z] = sq(cl((.5f - e) / .03f)) * .045f * (bad > 0) + nz(48, 40, X, Y) * .004f; }
    glaze();
    EACH { AT norm(a1, z, i, j, .8f, 0); mul(o, .55f + .62f * lam(-.5f, -.6f, .7f)); { float l = lam(-.2f, -.3f, .93f); if (l > .9f) add(o, 70, 70, 70, pw(l, 60)); } mix(o, 112, 100, 84, soft(a3[z] - .489f, 1.6f / R)); if (a2[z] < 0) { float v = .8f + nz(50, 3, X, Y) * .09f + nz(51, 12, X, Y) * .08f; set(o, 150 * v, 128 * v, 100 * v); } }
}
static void seg(float x0, float y0, float x1, float y1, float w) {          // risco redondo em a3
    w *= .5f; int a = (int) mx(0, CX + (mn(x0, x1) - w) * R - 1), b = (int) mn(W, CX + (mx(x0, x1) + w) * R + 2), c = (int) mx(0, CY - (mx(y0, y1) + w) * R - 1), d = (int) mn(H, CY - (mn(y0, y1) - w) * R + 2); float dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy + 1e-6f;
    for (int j = c; j < d; j++) for (int i = a; i < b; i++) { float X = (i + .5f - CX) / R - x0, Y = (CY - j - .5f) / R - y0, t = cl((X * dx + Y * dy) / l), e = soft(w - hyp(X - t * dx, Y - t * dy), 1.5f / R); int z = j * W + i; a3[z] = mx(a3[z], e); }
}
ST man(float x, float y, float k, float a) {
    seg(x, y + .29f * k, x, y + .31f * k, .15f * k); seg(x, y + .22f * k, x, y - .1f * k, .075f * k); seg(x, y - .08f * k, x - .13f * k, y - .26f * k, .05f * k); seg(x - .13f * k, y - .26f * k, x - .1f * k, y - .46f * k, .05f * k); seg(x, y - .08f * k, x + .14f * k, y - .24f * k, .05f * k); seg(x + .14f * k, y - .24f * k, x + .2f * k, y - .44f * k, .05f * k);
    seg(x, y + .14f * k, x + a * .2f * k, y + .24f * k, .042f * k); seg(x + a * .2f * k, y + .24f * k, x + a * .36f * k, y + .16f * k, .042f * k); seg(x, y + .12f * k, x - a * .18f * k, y, .042f * k); seg(x - a * .18f * k, y, x - a * .3f * k, y + .1f * k, .042f * k); seg(x + a * .36f * k, y + .52f * k, x + a * .36f * k, y - .2f * k, .022f * k);
}
ST rupestre(int c) {
    for (int i = 0; i < N; i++) a3[i] = 0;
    if (!c) { for (int i = 0; i < 6; i++) man(-1 + i * .39f, -1.42f + .04f * (i & 1), .62f, i & 1 ? -1 : 1); man(-.98f, 1.36f, .8f, 1); man(-.5f, 1.5f, .66f, 1); man(.72f, 1.4f, .7f, -1); for (int i = 0; i < 7; i++) seg(-.3f + i * .1f, 1.02f, -.3f + i * .1f, 1.13f, .03f); }
    EACH { AT float m = IN ? 1 - cl(edge[z] * 1.5f + soft(tri((X - Y) * 7) - .86f, .2f) * (sd[z] < -.06f) * (L[z] < .5f)) : a3[z] * (1 - cl(rim[z] * 3)); a2[z] = m; a1[z] = nz(61, 60, X, Y) * .05f + nz(62, 18, X, Y) * .016f + nz(63, 5, X, Y) * .006f + nz(64, 1.6f, X, Y) * .0025f; }
    blur(a2, .005f); copy(a3, a1); blur(a3, .05f);
    EACH { AT float m = soft(a2[z] - .5f + nz(68, 4, X, Y) * .09f + nz(69, 1.6f, X, Y) * .05f, .25f), v = 1 + nz(65, 80, X, Y) * .08f, w; m *= cl(1.12f - cl(nz(70, 9, X, Y) * .6f + nz(71, 2, X, Y) * .5f - .85f) * 1.2f + nz(72, 30, X, Y) * .08f);
        set(o, 186 * v, 142 * v, 96 * v); mix(o, 214, 186, 146, nz(66, 45, X, Y) * .5f); mix(o, 120, 72, 48, nz(67, 26, X, Y * .37f) * .5f - .35f); w = 1 + nz(73, 14, X, Y) * .1f; mix(o, 126 * w, 34 * w, 20 * w, m * .9f);
        norm(a1, z, i, j, .8f, 0); mul(o, (.25f + lam(-.55f, -.5f, .66f)) * (1 - mn(.45f, mx(0, a3[z] - a1[z]) * 6))); }
}
/** Escreve em a, por cima do que há: linhas separadas por \n, com o meio em x e y (raios); tall, a altura da letra; wide, a largura que não pode passar; lean, a subida para a direita.
    fat: quanto a letra engorda, em linhas, para o contorno. side: -1 encosta na esquerda de x, 0 no meio, 1 na direita. font: 0 cartaz, 1 prancha, 2 fita. */
static int tipo(int font, int code) { for (int k = 0; k < TIPOS; k++) if (TIPO[k].font == font && TIPO[k].code == code) return k; return -1; }
ST say(float *a, int font, const u8 *s, int n, float x, float y, float tall, float wide, float lean, int side, float fat) {
    float most = 0, w = 0, k = tall / 14; int rows = 1; for (int i = 0; i <= n; i++) if (i == n || s[i] == '\n') { most = mx(most, w); w = 0; rows += i < n; } else { int t = tipo(font, s[i]); if (t >= 0) w += TIPO[t].step; }
    if (most * k > wide) k = wide / most;
    float px = k * R; int row = 0;
    for (int i = 0, from = 0; i <= n; i++) if (i == n || s[i] == '\n') {
        w = 0; for (int e = from; e < i; e++) { int t = tipo(font, s[e]); if (t >= 0) w += TIPO[t].step; }
        float X0 = CX + x * R - (side < 0 ? 0 : side ? w : w / 2) * px, Y0 = CY - y * R + ((row - (rows - 1) / 2.f) * 19 + 7) * px;      // Y0: o pé das letras
        for (int e = from; e < i; e++) { int t = tipo(font, s[e]); if (t < 0) continue;
            int gw = TIPO[t].w; const u8 *g = TINTA + TIPO[t].at; float up = lean * (X0 - CX), x0 = X0 - BEIRA * px, y0 = Y0 - 20 * px - up;
            for (int j = (int) mx(0, y0); j < H && j < y0 + ALTO * px; j++) for (int q = (int) mx(0, x0); q < W && q < x0 + gw * px; q++) {
                float u = (q + .5f - x0) / px - .5f, v = (j + .5f - y0) / px - .5f; int p = (int) fl(u), r = (int) fl(v); if (p < 0 || r < 0 || p >= gw - 1 || r >= ALTO - 1) continue; u -= p; v -= r;
                const u8 *c = g + r * gw + p; float d = ((c[0] * (1 - u) + c[1] * u) * (1 - v) + (c[gw] * (1 - u) + c[gw + 1] * u) * v - 128) * BEIRA / 127;
                a[j * W + q] = mx(a[j * W + q], soft(d + fat, mx(.25f, 1.2f / px))); }
            X0 += TIPO[t].step * px; }
        row++; from = i + 1; }
}
static void clean(float *a) { for (int i = 0; i < N; i++) a[i] = 0; }
ST lambe(int c) {
    clean(a2); clean(a3); if (!c && many) { int amp = W > H; float y = amp ? -.83f : -.96f, tall = amp ? .3f : .27f; say(a3, 0, word, many, 0, y, tall, 2.3f, .045f, 0, 0); say(a2, 0, word, many, 0, y, tall, 2.3f, .045f, 0, 2.2f); }
    float co = .99875f, si = .04998f, ta = .8253f, tb = .5646f, p = mx(.026f, 3.4f / R), w = mx(.16f, 1.1f / (p * R));
    EACH { AT float v = 1 + nz(81, 3, X, Y) * .08f + nz(82, 40, X, Y) * .12f, d = DD, in = IN; set(o, 26 * v, 25 * v, 27 * v);
        if (!c) { static const float dr[4][3] = {{-.7f, .02f, 1.5f}, {-.3f, .016f, 1.95f}, {.24f, .022f, 1.7f}, {.62f, .016f, 1.35f}}; float s = ex(-pw(hyp(X / 1.1f, Y - .15f) / .98f, 6)) * (1 + nz(83, 1.5f, X, Y) * .12f); for (int k = 0; k < 4; k++) if (Y < -.3f && Y > -dr[k][2]) s = mx(s, soft(dr[k][1] * (1 + .3f * Y / dr[k][2]) - ab(X - dr[k][0]), 1.5f / R)); mix(o, 238, 34, 112, s * .96f); }
        float x = X * co + Y * si, y = Y * co - X * si, e = c ? 9 : mn(mn(x + 1.22f, 1.2f - x), mn(y + 1.3f, 1.4f - y)) + nz(85, 18, X, Y) * .013f, inn; if (e < 0) { float t = mn(e + .03f, 0) / .03f; mul(o, 1 - .5f * ex(-t * t)); }
        mix(o, 250, 246, 236, soft(e, 1.5f / R)); inn = soft(e - .02f - nz(89, 7, X, Y) * .008f, 1.5f / R); v = 1 + nz(88, 60, X, Y) * .05f; mix(o, 228 * v, 220 * v, 200 * v, inn);
        float t = in ? cl((L[z] - .32f) * 1.7f + .2f) : cl(.96f - ex(-d * d * 11) * .55f), k = soft(sq((1 - t) * .62f) - hyp(fr((X * ta + Y * tb) / p) - .5f, fr((Y * ta - X * tb) / p) - .5f), w); k = mx(k, mx(edge[z], rim[z] > .4f && !in)); k = mx(k, soft(.2f - t, .08f)); k *= 1 - cl(nz(89, 2, X, Y) * .5f + nz(90, 3, X * .08f, Y) * .6f - 1.25f); mix(o, 20, 18, 20, k * inn);
        if (!c && !many) { float b = .07f + ab(Y + 1.02f - X * .045f) - .2f; mix(o, 246, 214, 20, soft(-b, 1.5f / R) * .97f * (1 - cl(nz(91, 2, X, Y) * .5f + nz(92, 3, X, Y) * .3f - 1.2f)) * (ab(X) < 1.32f)); }
        if (a2[z] > 0) { mix(o, 20, 18, 20, a2[z]); if (a2[z] > .5f) M[z] = 1; }      // o grito passa por cima da tela do amplificador, como um adesivo
        if (a3[z] > 0) mix(o, 246, 214, 20, a3[z] * .97f * (1 - cl(nz(91, 2, X, Y) * .5f + nz(92, 3, X, Y) * .3f - 1.2f))); }
}
ST linhas(int c) {
    copy(a1, h); blur(a1, .0055f); float st = mx(.0375f, 4.6f / R) * R, th = mx(.01f * R, 1.25f); int n = (int) ((H + .5f * R) / st);
    EACH { AT set(o, 10, 9, 12); }
    for (int i = 0; i < W; i++) { float X = (i + .5f - CX) / R, e = X / 1.05f, env = ex(-e * e * e * e), low = 1e9f;
        for (int l = n; l >= 0; l--) { float y = l * st + .1f * R; int yy = y < H ? (int) y : H - 1, z = yy * W + i; float a = a1[z] * .4375f * R, b = a1[yy * W + (i ? i - 1 : i)] * .4375f * R, f = a < .01f * R, p = y - a - f * nz(4 + l, 3, X, l * .7f) * .012f * R * env, sl = mn(ab(a - b), 5 * th) * .5f, t = p - th * .5f - sl, u = p + th * .5f + sl; float k = cl(a / (.275f * R));
            for (int j = (int) mx(0, fl(t)); j < H && j < u; j++) if (j < low) mix(C + (j * W + i) * 3, 236 - k * 2, 228 - k * 130, 208 - k * 170, mn(1, mn(mn(j + 1, u) - mx(j, t), low - j)));
            low = mn(low, p); } }
}
ST opart(int c) {
    copy(a1, h); blur(a1, .004f); float f = (c ? 9 : 15) * mn(1, R / 110);
    EACH { AT float k, an = at2(Y, X); if (IN) k = mx(soft(tri(X * f + a1[z] * 9) - .5f, mx(.12f, 2.6f * f / R)), edge[z]); else k = rim[z] > .25f ? 0 : soft(tri(hyp(X, Y) * (c ? 6 : 9) + an * 4 / (2 * PI) + .12f * sn(an * 6)) - .5f, mx(.1f, 24 / R)); set(o, 240, 236, 224); mix(o, 14, 12, 16, k); mix(o, 214, 24, 30, red[z]); }
}
ST cacos(int c) {
    static P3 fg[5] = {{96, 14, 22}, {176, 34, 30}, {224, 84, 40}, {244, 160, 70}, {252, 226, 160}}, dk[3] = {{30, 24, 34}, {70, 60, 80}, {130, 120, 140}}, bg[5] = {{24, 96, 130}, {40, 140, 150}, {150, 200, 196}, {18, 60, 100}, {30, 78, 120}}; static const float c1[4] = {.16f, .36f, .6f, .9f}, c2[2] = {.15f, .35f}; float s = mx(c ? .085f : .056f, 6.5f / R);
    EACH { AT cell(X, Y, s, 3, .38f); int w = at(cpx, cpy); float r = rnd(cu, cv, 8), r1 = rnd(cu, cv, 9), r2 = rnd(cu, cv, 10), d = DD; if (M[w] > .5f) put(o, horn[w] > .5f ? tone(dk, c2, 2, Ls[w]) : tone(fg, c1, 4, Ls[w] + r * .09f)); else put(o, bg[mod((int) fl(hyp(cpx, cpy) * 4 + at2(cpy, cpx) * 3 / PI + r1 * .35f), 5)]);
        if (!IN) mul(o, 1 - .45f * ex(-d * d * 100)); mul(o, 1 + r2 * .1f); a2[z] = mx(soft(.012f - (cb - ca), 1.6f / R), mx(edge[z] * IN, rim[z] > .35f && !IN)); a1[z] = mn(cb - ca, .03f) * .9f + (X - cpx) * r1 * .14f + (Y - cpy) * r2 * .14f; }
    EACH { AT norm(a1, z, i, j, .8f, 0); mul(o, .35f + .95f * lam(-.5f, -.6f, .65f)); add(o, 90, 90, 90, pw(lam(-.3f, -.36f, .88f), 40)); float v = 1 + nz(9, 2, X, Y) * .12f; mix(o, 70 * v, 60 * v, 54 * v, a2[z]); }
}
ST areia(int c) {
    static P3 pal[8] = {{224, 190, 130}, {176, 72, 40}, {244, 232, 206}, {96, 40, 72}, {226, 140, 60}, {44, 104, 116}, {120, 44, 30}, {238, 206, 150}}, fg[5] = {{34, 20, 22}, {104, 44, 28}, {178, 92, 44}, {228, 168, 98}, {250, 236, 206}}; static const float cut[4] = {.12f, .32f, .56f, .86f}; float a = mx(.0085f, .9f / R);
    EACH { AT float x = X + rnd(i, j, 1) * a, y = Y + rnd(i, j, 2) * a; int w = at(x, y); float d = mx(sd[w], 0), ph = y * 3.4f + .32f * sn(x * 3 + y * 2) + .16f * sn(x * 8.5f - y * 3) + .5f * ex(-d * d * 8.2f), g = rnd(i, j, 3);
        if (M[w] > .5f) { put(o, tone(fg, cut, 4, Ls[w])); mix(o, 34, 20, 22, edge[w] * .9f); } else { int k = (int) fl(ph); put(o, pal[mod(k, 8)]); const float *p = pal[mod(k + 3, 8)]; mix(o, p[0], p[1], p[2], soft(.05f - ab(fr(ph) - .5f - .16f * (tri(x * 7) - .5f)), .06f)); if (rim[w] > .3f) mix(o, 34, 20, 22, .9f); }
        mul(o, 1 + g * .19f + nz(4, 1.3f, X, Y) * .08f); if (rnd(i, j, 4) > .97f) mix(o, 250, 246, 236, .5f);
        if (!c) { float hw = W * .5f / R, e = cl((ab(X) - hw + .375f) / .38f), g1 = (X + hw - .355f) / .07f, g2 = (X - hw + .215f) / .03f; mul(o, 1 - e * e * .55f); add(o, 210, 226, 220, ex(-g1 * g1) * .34f + ex(-g2 * g2) * .3f); } }
}
ST ponto(int c) {
    static P3 fg[5] = {{52, 22, 20}, {122, 46, 30}, {186, 94, 46}, {230, 170, 96}, {250, 234, 200}}, dk[3] = {{20, 20, 34}, {48, 56, 84}, {104, 116, 140}}, mot[3] = {{170, 24, 34}, {24, 70, 110}, {206, 140, 40}}; static const float c1[4] = {.14f, .32f, .54f, .82f}, c2[2] = {.12f, .28f};
    int s = (int) (.0375f * R + .5f); if (s < 4) s = 4; int mid = W / s / 2; float w = 1.3f / s;
    EACH { AT int ix = i / s, iy = j / s, x = ix * s + s / 2, y = iy * s + s / 2, m = mod(ix - mid, 36), t; if (m > 18) m = 36 - m; x = x < W ? x : W - 1; y = y < H ? y : H - 1; int k = y * W + x; float u = (i % s + .5f) / s - .5f, v = (j % s + .5f) / s - .5f, tw = 1 + nz(3, 2, X, Y) * .03f + ((i + j) & 1 ? .03f : -.03f); set(o, 222 * tw, 208 * tw, 178 * tw);
        t = m % 18 - 9; t = (t < 0 ? -t : t) + (iy % 18 < 9 ? 9 - iy % 18 : iy % 18 - 9); const float *p; if (M[k] > .5f) { static P3 e = {34, 16, 18}, r = {190, 20, 30}; p = edge[k] > .5f ? e : red[k] > .5f ? r : horn[k] > .5f ? tone(dk, c2, 2, Ls[k]) : tone(fg, c1, 4, Ls[k]); } else if (sd[k] > .1f && (t == 9 || t == 5 || t <= 1)) p = mot[t == 9 ? 0 : t == 5 ? 1 : 2]; else continue;
        float d1 = ab(u - v) / 1.41f, d2 = ab(u + v) / 1.41f, k1 = soft(.17f - d1, w), k2 = soft(.17f - d2, w), a = 1.04f - d1 * 2.6f, b = 1.25f - d2 * 3; mul(o, 1 - .22f); mix(o, p[0] * a, p[1] * a, p[2] * a, k1); mix(o, p[0] * b, p[1] * b, p[2] * b, k2); }
}
ST paete(int c) {
    static P3 fg[5] = {{40, 14, 60}, {140, 20, 90}, {222, 90, 40}, {250, 190, 70}, {255, 248, 220}}, dk[3] = {{10, 40, 70}, {20, 110, 130}, {120, 220, 210}}, bp[8] = {{214, 160, 40}, {150, 14, 40}, {150, 14, 40}, {16, 70, 150}, {240, 226, 190}, {16, 70, 150}, {12, 120, 80}, {214, 160, 40}}; static const float c1[4] = {.13f, .32f, .56f, .86f}, c2[2] = {.13f, .32f}; float s = mx(.0475f * R, 6), hh = s * .8f;
    EACH { AT float v0 = 1 + nz(3, 1.5f, X, Y) * .25f; set(o, 20 * v0, 8 * v0, 26 * v0); int row = (int) (j / hh);
        for (int r = row + 1; r >= row - 1; r--) { float ox = (r & 1) * s * .5f, ci = fl((i - ox) / s + .5f), x = ci * s + ox, y = (r + .5f) * hh, u = (i - x) / (s * .6f), v = (j - y) / (s * .6f), d = u * u + v * v; if (d >= 1.1f) continue;      // a de baixo cobre a de cima
            int k = at((x - CX) / R, (CY - y) / R); if (rim[k] > .4f && M[k] < .5f) continue; float t = rnd(r, (int) ci, 2), t2 = rnd(r, (int) ci, 3); static P3 e = {18, 8, 30}; const float *p; if (M[k] > .5f) p = edge[k] > .55f ? e : horn[k] > .5f ? tone(dk, c2, 2, Ls[k]) : tone(fg, c1, 4, Ls[k]); else p = bp[mod((int) fl(sd[k] * 8.5f + .5f * sn(at2(CY - y, x - CX) * 8)), 8)];
            float li = (.55f - .45f * mx(-1, mn(1, u * (.6f + t) + v * (.8f + t2)))) * 1.15f + .12f, a = u + .35f + t * .4f, b = v + .4f + t2 * .4f, sp = cl(1 - (a * a + b * b) * 5); sp = t > -.3f ? sp * sp * 190 : 0; float f = d < .045f ? .12f : 1, g = 1 - mn(.6f, mx(0, d - .72f) * 2.2f), n[3]; for (int e2 = 0; e2 < 3; e2++) n[e2] = f < 1 ? p[e2] * f : (p[e2] * li + sp) * g; mix(o, n[0], n[1], n[2], (1.1f - d) * 5); break; } }
}
ST barro(void) {
    EACH { AT float d = DD, in = IN, u = fr(X * 4.2f) - .5f, v = fr(Y * 4.2f) - .5f, e = mx(ab(u), ab(v)); set(o, 184, 92, 52); if (!in) { set(o, 226, 204, 164); mix(o, 134, 48, 26, soft(tri(e * 5 + (v > 0 ? 0 : .25f)) - .5f, mx(.12f, 42 / R)) * (d > .12f)); if (rim[z] > .3f) mix(o, 36, 24, 22, .9f); } mix(o, 36, 26, 24, horn[z]);
        cell(X, Y, .24f, 12, .42f); float cr = cl(1 - (cb - ca) / mx(.012f, 1.6f / R)); a1[z] = mn(h[z], .8f) * .55f + nz(13, 30, X, Y) * .008f + nz(14, 2, X, Y) * .0016f - cr * .02f; a3[z] = cr; mul(o, 1 + nz(15, 40, X, Y) * .07f + nz(16, 1.5f, X, Y) * .04f); }
    copy(a2, a1); blur(a2, .0225f);
    EACH { AT norm(a1, z, i, j, .85f, .55f); mul(o, (.16f + 1.15f * lam(-.5f, -.6f, .68f)) * (1 - mn(.6f, mx(0, a2[z] - a1[z]) * 8))); add(o, 26, 26, 26, pw(lam(-.3f, -.35f, .88f), 16)); mix(o, 50, 26, 18, a3[z] * .7f); }
}
ST ferro(int c) {
    EACH { AT float in = IN, pe = !in && nz(21, 34, X, Y) * .6f + nz(22, 9, X, Y) * .35f + nz(23, 3, X, Y) * .2f > .35f, weld = rim[z] > .2f && !in, v = 1 + nz(26, 50, X, Y) * .1f, ru[3] = {92, 40, 20}, f = 0; mix(ru, 176, 84, 30, nz(24, 14, X, Y) * .4f + .5f + nz(25, 2, X, Y) * .15f); set(o, 34 * v, 86 * v, 82 * v); if (pe) put(o, ru);
        if (in) { v = 1 + nz(27, 1.5f, X, Y * .05f) * .09f; set(o, 96 * v, 92 * v, 90 * v); f = cl(nz(28, 24, X, Y) * .5f + nz(29, 6, X, Y) * .3f + .25f - L[z] * .25f); mix(o, ru[0], ru[1], ru[2], f); }
        a1[z] = h[z] * .8f + (!in && !pe) * .02f + (pe || in) * nz(30, 2, X, Y) * .003f + weld * .05f * (.6f + .4f * sn(at2(Y, X) * 160)); a3[z] = in ? 1.15f - f : .15f;
        if (!c) { float d = hyp(mn(i, W - i) / R - .175f, mn(j, H - j) / R - .19f) / .08f; if (d < 1) { a1[z] = mx(a1[z], .13f * sq(1 - d * d)); set(o, 120, 110, 104); } } if (weld) set(o, 110, 100, 100);
        a2[z] = pe ? 1 : in ? 0 : j ? a2[z - W] * (1 - 5 / R) : 0; if (!in && !pe) mix(o, 110, 52, 22, (a2[z] - .25f) * .8f * cl(nz(31, 3, X, Y * .05f) + .3f)); }
    copy(a2, a1); blur(a2, .025f);
    EACH { AT norm(a1, z, i, j, .8f, .8f); mul(o, (.14f + 1.2f * lam(-.5f, -.6f, .65f)) * (1 - mn(.65f, mx(0, a2[z] - a1[z]) * 6))); add(o, 90, 90, 90, pw(lam(-.28f, -.34f, .9f), 26) * a3[z]); }
}
ST prancha(int c) {
    float s = mx(.0135f, 2.6f / R), w = 1.2f / R; copy(a1, M); blur(a1, .004f);
    clean(a2); if (!c && many) { if (W > H) { int n = 0; for (int i = 0; i < many; i++) if (word[i] != '\n') word[n++] = word[i]; else if (n && word[n - 1] == '-') n--; else word[n++] = ' '; many = n; say(a2, 1, word, many, -1.42f, -1.17f, .085f, 1.6f, 0, -1, 0); } else say(a2, 1, word, many, -.87f, -1.62f, .105f, .66f, 0, 0, 0); }
    EACH { AT float in = IN, v = 1 + nz(31, 70, X, Y) * .035f + nz(32, 2, X, Y) * .018f, bx = mn(i, W - i) / R, by = mn(j, H - j) / R; set(o, 232 * v, 218 * v, 184 * v); mix(o, 170, 120, 66, mn(.7f, mx(0, nz(33, 50, X, Y) * .4f - .45f + cl(mx(.325f - bx, .5f - by) * 1.6f))));
        float k = 0, d = DD; if (in) { float t[3]; tint(t, z); for (int e = 0; e < 3; e++) t[e] = mn(255, t[e] * 1.15f + 40); mix(o, t[0], t[1], t[2], a1[z] * (.55f + nz(35, 20, X, Y) * .06f)); cell(X, Y, s, 4, .45f); float r = sq(cl(.95f - L[at(cpx, cpy)] * 1.5f)) * s * .73f; k = mx(soft(r - ca, w), edge[z] * .95f); }
        else { k = soft(tri((X + Y) * 32 * mn(1, R / 210)) - .62f, .4f) * ex(-d * d * 69) * (X > 0 || Y < -.3f) * .6f; if (rim[z] > .55f) k = 1; }
        if (!c) { float f = mn(bx, by) - .135f; k = mx(k, mx(soft(.004f - ab(f), w), soft(.0025f - ab(f - .03f), w) * .8f)); } mix(o, 44, 30, 24, mx(k, a2[z] * .9f)); }
}
ST vhs(int c) {
    static P3 f0 = {14, 6, 44}; clean(a1);
    if (!c && many) { static const u8 play[] = "PLAY", at[] = "SP 0:13:06"; int amp = W > H; say(a1, 2, play, 4, amp ? -1.5f : -1.24f, amp ? -1.165f : -1.96f, amp ? .095f : .13f, 1, 0, -1, 0); say(a1, 2, at, 10, amp ? 1.5f : 1.24f, amp ? -1.165f : -1.96f, amp ? .095f : .13f, 1.2f, 0, 1, 0); }
    EACH { AT float d = hyp(X, Y - .25f); if (IN) { put(o, f0); mix(o, 90, 30, 190, L[z] * 2.4f); mix(o, 80, 250, 250, (L[z] - .42f) * 1.9f); mix(o, 255, 40, 60, red[z]); }
        else { set(o, 20, 8, 60); mix(o, 255, 60, 130, (2.2f - Y) / 3.4f); mix(o, 255, 170, 60, (-Y - .1f) / 1.4f); float su = soft(1.12f - d, 1.6f / R), y = .6f - Y, t = cl((1.1f - Y) / 2); if (y > 0) su *= 1 - soft(tri(Y * 7) - (.98f - mn(y, 1.8f) * .42f), 24 / R); mix(o, 255, 220 - 170 * t, 90 + 50 * t, su); if (rim[z] > .3f) set(o, 255, 60, 170); } mix(o, 240, 240, 240, a1[z]); }
    float *t[3] = {a1, a2, a3}; for (int i = 0; i < N; i++) for (int k = 0; k < 3; k++) t[k][i] = C[i * 3 + k];
    EACH { AT float y = Y * 1.f; int s = (int) (nz(3, 9, 0, Y) * .012f * R + (c ? 0 : ab(y - 1.05f) < .032f ? .15f : ab(y - .09f) < .02f ? -.115f : ab(y + .74f) < .055f ? .225f : ab(y + 1.63f) < .015f ? -.175f : 0) * R), sh = (int) (.028f * R + .5f); if (sh < 1) sh = 1;
        for (int k = 0; k < 3; k++) { int x = i + s + (k - 1) * sh; o[k] = t[k][j * W + (x < 0 ? 0 : x >= W ? W - 1 : x)]; } mul(o, j & 1 ? 1.08f : .84f); float n = nz(5, 1.4f, X, Y) * 9; if (!c && (ab(y - 1.05f) < .05f || ab(y + .74f) < .075f) && rnd(i, j, 6) > .44f) n += 60 * (1 + rnd(j / 2, 0, 7)); add(o, 1, 1, 1, n); }
}
/** Nos botões manda a cor da pista: o fundo fica nela e a figura, em marfim, com a matéria do estilo. */
ST tinge(float r, float g, float b) {
    float lo[2] = {1e9f, 1e9f}, hi[2] = {0, 0}; static int hist[2][64]; int n[2]; n[0] = n[1] = 0; for (volatile int e = 0; e < 128; e++) hist[e >> 6][e & 63] = 0;
    for (int i = 0; i < N; i++) { float *o = C + i * 3, l = cl((o[0] * .3f + o[1] * .59f + o[2] * .11f) / 255); int in = M[i] > .5f; o[0] = l; hist[in][(int) (l * 63)]++; n[in]++; }
    for (int e = 0; e < 2; e++) for (int k = 0, s = 0; k < 64; k++) { s += hist[e][k]; if (s > n[e] / 20 && lo[e] > 1) lo[e] = k / 63.f; if (s >= n[e] - n[e] / 20 && !hi[e]) hi[e] = (k + 1) / 63.f; }
    for (int i = 0; i < N; i++) { float *o = C + i * 3, m = M[i]; int in = m > .5f; float k = (o[0] - lo[in]) / mx(.08f, hi[in] - lo[in]) * (in ? 1.12f : 1); k = mn(1.25f, mx(0, k)); if (in) { set(o, 26, 14, 14); mix(o, 255, 240, 208, k); { float t = 4 * cl(k) * (1 - cl(k)); o[1] *= 1 - .1f * t; o[2] *= 1 - .26f * t; } add(o, 60, 60, 60, mx(0, k - 1)); mix(o, 20, 12, 12, edge[i] * .6f); } else { float v = .3f + .85f * k; set(o, r * v, g * v, b * v); add(o, 90, 90, 90, mx(0, k - 1)); mix(o, 20, 12, 12, cl(rim[i] * 3 - .3f)); } }
}
