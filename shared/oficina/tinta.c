// O motor da Oficina (#208): pinta um dos 20 estilos sobre uma cena de relevos (os bichos), em botões, pedais e amplificadores. Medidas em raios, como em
// tools/estilos.py. Um código só: WebAssembly na web e, por tools/wasm2java.py, Java no Android. Mudou aqui ou em estilos.c, rode tools/build_oficina.sh.
typedef unsigned char u8; typedef unsigned int u32;
#define EX(n) __attribute__((export_name(#n)))
#define PI 3.14159265f
enum { NMAX = 760 * 760, FMAX = 320 * 400 };
static u8 fig[4][10 * FMAX]; static int fw[4], fh[4]; static u8 out[NMAX * 4];
static float h[NMAX], L[NMAX], Ls[NMAX], M[NMAX], sd[NMAX], edge[NMAX], rim[NMAX], red[NMAX], horn[NMAX], a1[NMAX], a2[NMAX], a3[NMAX], C[NMAX * 3], GX[NMAX], GY[NMAX], T1[NMAX], T2[NMAX];
static int W, H, N; static float R, CX, CY, q;             // q: malha mais grossa em peça pequena
static inline float fl(float x) { return __builtin_floorf(x); }
static inline float ab(float x) { return __builtin_fabsf(x); }
static inline float sq(float x) { return __builtin_sqrtf(x); }
static inline float mn(float a, float b) { return a < b ? a : b; }
static inline float mx(float a, float b) { return a > b ? a : b; }
static inline float cl(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static inline float cl2(float x) { return x < 0 ? 0 : x > 255 ? 255 : x; }
static inline float tri(float u) { return ab(u - fl(u) - .5f) * 2; }
static inline float soft(float a, float w) { return cl(a / w + .5f); }
static float sn(float x) { x -= fl(x / (2 * PI)) * 2 * PI; float s = 1; if (x > PI) { x -= PI; s = -1; } float t = x * (PI - x); return s * 16 * t / (5 * PI * PI - 4 * t); }
static float cs(float x) { return sn(x + PI / 2); }
static float at2(float y, float x) { float a = ab(x), b = ab(y), r = mn(a, b) / (mx(a, b) + 1e-9f), s = r * r, t = ((-.0464964749f * s + .15931422f) * s - .327622764f) * s * r + r; if (b > a) t = PI / 2 - t; if (x < 0) t = PI - t; return y < 0 ? -t : t; }
static inline u32 hs(u32 x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ x >> 16; }
static inline float rnd(int x, int y, int s) { return (hs((u32) x * 73856093u ^ (u32) y * 19349663u ^ (u32) s * 83492791u) & 0xffffff) / 16777215.f * 2 - 1; }
/** Ruído liso de desvio perto de 1; g é o tamanho da mancha, na medida de estilos.py (400 pontos por raio). */
static float nz(int s, float g, float X, float Y) {
    float k = 400 / (g * 2.4f), x = X * k, y = Y * k, i = fl(x), j = fl(y), u = x - i, v = y - j; int a = (int) i, b = (int) j;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    float p = rnd(a, b, s), r = rnd(a, b + 1, s); p += (rnd(a + 1, b, s) - p) * u; r += (rnd(a + 1, b + 1, s) - r) * u; return (p + (r - p) * v) * 2.1f;
}
static __attribute__((noinline)) void box(float *s, float *d, int r) {               // média corrida por linha, já virando a folha: duas voltas dão x e y
    float k = 1.f / (2 * r + 1);
    for (int y = 0; y < H; y++) { float *l = s + y * W, t = l[0] * (r + 1); for (int i = 1; i <= r; i++) t += l[i < W ? i : W - 1];
        for (int x = 0; x < W; x++) { d[x * H + y] = t * k; int p = x + r + 1, m = x - r; t += l[p < W ? p : W - 1] - l[m > 0 ? m : 0]; } }
    int t = W; W = H; H = t;
}
static __attribute__((noinline)) void blur(float *a, float g) {                      // g em raios
    float s = g * R; int r = (int) (s * 1.0f + .5f); if (r < 1) r = 1; if (r > 200) r = 200;
    static float t[NMAX]; for (int i = 0; i < 3; i++) { box(a, t, r); box(t, a, r); }
}
/** Distância exata até onde v vale zero, por linhas e colunas. */
static __attribute__((noinline)) void line(float *f, int n, int st) {
    static float d[1024], z[1025]; static int v[1024]; int k = 0; v[0] = 0; z[0] = -1e18f; z[1] = 1e18f;
    for (int i = 1; i < n; i++) { float s; for (;;) { int p = v[k]; s = ((f[i * st] + (float) i * i) - (f[p * st] + (float) p * p)) / (2.f * (i - p)); if (s > z[k] || !k) break; k--; } if (s <= z[k]) { v[0] = i; k = 0; z[1] = 1e18f; continue; } k++; v[k] = i; z[k] = s; z[k + 1] = 1e18f; }
    k = 0; for (int i = 0; i < n; i++) { while (z[k + 1] < i) k++; float e = i - v[k]; d[i] = e * e + f[v[k] * st]; }
    for (int i = 0; i < n; i++) f[i * st] = d[i];
}
static __attribute__((noinline)) void far(float *f) { for (int x = 0; x < W; x++) line(f + x, H, W); for (int y = 0; y < H; y++) line(f + y * W, W, 1); }

static int many;
EX(fig_at) u8 *fig_at(int s, int w, int hh) { fw[s] = w; fh[s] = hh; return fig[s]; }
EX(out_at) u8 *out_at(void) { return out; }
EX(scene) void scene(int w, int hh, float r, float cx, float cy, float coarse) {
    W = w; H = hh; N = w * hh; R = r; CX = cx; CY = cy; q = coarse; many = 0;
    for (int i = 0; i < N; i++) h[i] = M[i] = edge[i] = red[i] = horn[i] = L[i] = 0;
}
static inline float get(u8 *p, int w, int hh, float x, float y) {
    int i = (int) fl(x), j = (int) fl(y); if (i < 0 || j < 0 || i >= w - 1 || j >= hh - 1) return 0; p += j * w + i; float u = x - i, v = y - j;
    return ((p[0] * (1 - u) + p[1] * u) * (1 - v) + (p[w] * (1 - u) + p[w + 1] * u) * v) / 255;
}
/** Cola um relevo: x e y do meio, em raios; tamanho; giro. A luz não gira com o adesivo. */
EX(stick) void stick(int s, float x, float y, float size, float turn) {
    u8 *f = fig[s]; int w = fw[s], hh = fh[s], n = w * hh; float c = cs(turn), d = sn(turn), k = 110 / (R * size), rr = sq((float) (w * w + hh * hh)) / 2 / k + 4, X0 = CX + x * R, Y0 = CY - y * R, o = .034f * 110 / size;
    int x0 = (int) mx(0, X0 - rr), x1 = (int) mn(W, X0 + rr), y0 = (int) mx(0, Y0 - rr), y1 = (int) mn(H, Y0 + rr);
    for (int j = y0; j < y1; j++) for (int i = x0; i < x1; i++) {
        float p = (i + .5f - X0) * k, t = (j + .5f - Y0) * k, u = p * c + t * d + w / 2.f - .5f, v = -p * d + t * c + hh / 2.f - .5f, m = get(f + 3 * n, w, hh, u, v); int z = j * W + i;
        if (m < .5f) {                                       // contorno por cima do adesivo de baixo
            if (M[z] > .5f) for (int a = 0; a < 8; a++) { float e = a * PI / 4; if (get(f + 3 * n, w, hh, u + cs(e) * o, v + sn(e) * o) > .5f) { edge[z] = 1; break; } }
            if (m > M[z]) M[z] = m;
            continue;
        }
        float a = get(f, w, hh, u, v) * 2 - 1, b = get(f + n, w, hh, u, v) * 2 - 1, nx = a * c - b * d, ny = a * d + b * c, nn = sq(mx(0, 1 - nx * nx - ny * ny));
        T1[z] = get(f + 8 * n, w, hh, u, v) * 212.5f; T2[z] = get(f + 9 * n, w, hh, u, v) * 2.04f; { float t = .8f / mx(nn, .2f); GX[z] = -nx * t; GY[z] = -ny * t; } M[z] = m; h[z] = get(f + 2 * n, w, hh, u, v) * 1.2f; edge[z] = get(f + 4 * n, w, hh, u, v); red[z] = get(f + 5 * n, w, hh, u, v); horn[z] = get(f + 6 * n, w, hh, u, v);
        L[z] = (mx(0, (-.5f * nx - .6f * ny + .62f * nn) / .9980f) * 1.1f + .06f) * get(f + 7 * n, w, hh, u, v) * (1 - .45f * horn[z]);
    }
}
static __attribute__((noinline)) void ready(void) {
    int any = 0; for (int i = 0; i < N; i++) { int in = M[i] > .5f; any |= in; a1[i] = in ? 0 : 1e9f; a2[i] = in ? 1e9f : 0; Ls[i] = L[i]; rim[i] = in; }
    if (any) { far(a1); far(a2); for (int i = 0; i < N; i++) sd[i] = (a1[i] > 0 ? sq(a1[i]) - .5f : .5f - sq(a2[i])) / R; blur(sd, 1.f / R); }
    else for (int i = 0; i < N; i++) sd[i] = 9;
    blur(Ls, .0125f); blur(rim, .0125f); for (int i = 0; i < N; i++) rim[i] = cl(rim[i] * 2);
}
#define EACH for (int j = 0; j < H; j++) for (int i = 0; i < W; i++)
#define AT int z = j * W + i; float X = (i + .5f - CX) / R, Y = (CY - j - .5f) / R; float *o = C + z * 3; (void) X; (void) Y; (void) o;
static inline void set(float *o, float r, float g, float b) { o[0] = r; o[1] = g; o[2] = b; }
static inline void mix(float *o, float r, float g, float b, float k) { k = cl(k); o[0] += (r - o[0]) * k; o[1] += (g - o[1]) * k; o[2] += (b - o[2]) * k; }
static void slope(float *a, int z, int i, int j, float *x, float *y) { *x = (a[z + (i < W - 1)] - a[z - (i > 0)]) * .5f * R; *y = (a[z + (j < H - 1 ? W : 0)] - a[z - (j > 0 ? W : 0)]) * .5f * R; }

static __attribute__((noinline)) void xilo(int c, float cr, float cg, float cb) {     // c: na cor da pista
    EACH { AT
        float an = at2(Y, X), d = sq(X * X + Y * Y), m = M[z], in = m > .5f, near = rim[z] > .3f && !in, k;
        float f = 24 * q, ln = tri(Y * f + h[z] * 26 * q + nz(5, 30, X, Y) * .12f), ink = mx(soft(ln - (L[z] * 1.5f - .16f), mx(.12f, 2.6f * f / R)), edge[z] * .95f);
        if (c) { float ray = soft(tri(an * 14 / (2 * PI) + nz(3, 25, X, Y) * .02f) - .5f, .06f); set(o, cr, cg, cb); mix(o, 20, 12, 12, ray * .92f); mix(o, 20, 12, 12, near || (rim[z] > .12f && !in)); if (m > .02f) { float p[3] = {255, 242, 212}; mix(p, 20, 12, 12, ink); mix(o, p[0], p[1], p[2], cl((m - .3f) * 2.5f)); } continue; }
        float wv = nz(1, 40, X, Y) * .03f + nz(2, 1.5f, X, Y) * .025f; set(o, 226 * (1 + wv), 206 * (1 + wv), 164 * (1 + wv));
        float ray = tri(an * 18 / (2 * PI) + .25f + nz(3, 25, X, Y) * .03f), bg = soft(ray - (.34f + .22f * mn(mx(d - 1, 0), 1.6f)), .05f), sun = soft(1.18f - d + nz(4, 20, X, Y) * .01f, 1.6f / R);
        k = in ? ink : 1 - bg * (1 - sun); if (near) k = 1;
        k *= 1 - cl(nz(6, 1.6f, X, Y) + nz(7, 14, X, Y) * .6f - 2.f) * .9f;
        if (!in && !near) { mix(o, 150, 26, 18, sun * (.92f + nz(8, 3, X, Y) * .05f)); if (sun > .5f) k = soft(tri(d * 13 + nz(9, 20, X, Y) * .04f) - .78f, .12f); }
        mix(o, 26, 18, 16, k); mix(o, 150, 26, 18, red[z] * .95f);
    }
}
static __attribute__((noinline)) void neon(int c, float cr, float cg, float cb) {
    float t1[3] = {255, 40, 120}, t2[3] = {40, 220, 255}; if (c) { t1[0] = cr * .9f + 20; t1[1] = cg * .9f + 20; t1[2] = cb * .9f + 20; for (int e = 0; e < 3; e++) t2[e] = t1[e] * .55f + 115; }
    float big = c ? 1.7f : 1;
    for (int i = 0; i < N; i++) a3[i] = edge[i] * (M[i] > .5f);
    blur(a3, .01f);
    EACH { AT
        float b = fl((H - j) / R / .16f), sh = ((int) b & 1) * .175f, u = (X + 9 + sh) / .35f, bx = (u - fl(u)) * .35f, by = (H - j) / R / .16f; by = (by - fl(by)) * .16f;
        float v = (1 + rnd((int) b, (int) fl(u), 3) * .2f) * (1 + nz(4, 3, X, Y) * .12f + nz(5, 20, X, Y) * .1f); set(o, 40 * v, 24 * v, 30 * v); if (bx < .0125f || by < .0125f) set(o, 20, 15, 20);
        if (c) set(o, 24 + cr * .05f, 18 + cg * .05f, 24 + cb * .05f);
        a1[z] = soft(.021f * big - ab(sd[z]), mx(.008f, 1.3f / R)); a2[z] = cl((a3[z] - .3f) / (c ? .2f : .1f)) * (sd[z] < -.045f * big) * (c ? .85f : 1);
    }
    for (int e = 0; e < 2; e++) { float *s = e ? a2 : a1, *t = e ? t2 : t1; static const float g[3] = {.15f, .055f, .02f}, w[3] = {1.5f, 1.1f, .8f};
        for (int p = 0; p < 3; p++) { for (int i = 0; i < N; i++) a3[i] = s[i]; blur(a3, g[p] * (c ? 1.2f : 1)); for (int i = 0; i < N; i++) for (int k = 0; k < 3; k++) C[i * 3 + k] += a3[i] * w[p] * t[k]; }
        for (int i = 0; i < N; i++) mix(C + i * 3, 200 + .22f * t[0], 200 + .22f * t[1], 200 + .22f * t[2], s[i] * .95f);
    }
}
static float J(int u, int v, int s) { return .5f + rnd(u, v, s) * .42f; }
static __attribute__((noinline)) void vitral(int c, float cr, float cg, float cb) {
    static const float warm[5][3] = {{150, 20, 24}, {204, 70, 20}, {232, 140, 30}, {248, 206, 90}, {255, 240, 190}}, cold[5][3] = {{14, 40, 96}, {20, 84, 140}, {16, 110, 104}, {60, 30, 110}, {10, 64, 70}}, dk[4][3] = {{40, 16, 50}, {90, 30, 90}, {150, 60, 120}, {210, 120, 150}};
    float size = c ? .21f : .15f;
    EACH { AT
        int ix = (int) fl(X / size), iy = (int) fl(Y / size), bu = 0, bv = 0; float a = 9, b = 9, px = 0, py = 0;
        for (int v = iy - 1; v <= iy + 1; v++) for (int u = ix - 1; u <= ix + 1; u++) { float x = (u + J(u, v, 3)) * size, y = (v + J(u, v, 4)) * size, d = sq((X - x) * (X - x) + (Y - y) * (Y - y)); if (d < a) { b = a; a = d; px = x; py = y; bu = u; bv = v; } else if (d < b) b = d; }
        int sx = (int) (CX + px * R), sy = (int) (CY - py * R); sx = sx < 0 ? 0 : sx >= W ? W - 1 : sx; sy = sy < 0 ? 0 : sy >= H ? H - 1 : sy; int w = sy * W + sx;
        float t = Ls[w] + rnd(bu, bv, 7) * .1f, r2 = rnd(bu, bv, 8), glow; const float *g;
        if (M[z] > .5f) { if (c) { float k = cl(t * 1.25f); float p[3] = {cr * .4f + 110, cg * .4f + 105, cb * .4f + 85}; mix(p, 255, 248, 222, k); set(o, p[0], p[1], p[2]); }
            else { if (horn[w] > .5f) g = dk[t < .12f ? 0 : t < .25f ? 1 : t < .4f ? 2 : 3]; else g = warm[t < .15f ? 0 : t < .35f ? 1 : t < .6f ? 2 : t < .9f ? 3 : 4]; set(o, g[0], g[1], g[2]); } }
        else if (c) { float k = .42f + .2f * r2; set(o, cr * k, cg * k, cb * k); }
        else { g = cold[(int) mn(4, (r2 + 1) * 2.5f)]; set(o, g[0], g[1], g[2]); }
        a1[z] = mx(soft((c ? .02f : .016f) - (b - a), mx(.01f, 1.4f / R)), mx(rim[z] > (c ? .1f : .12f) && M[z] < .5f, edge[z] * (M[z] > .5f) * (c ? .7f : 1)));
        glow = 1.18f - .5f * sq(X * X / 2.56f + (Y - .2f) * (Y - .2f) / 6.76f) + nz(6, 16, X, Y) * .05f; if (c) glow = 1.1f; a2[z] = a1[z]; a3[z] = glow * (.75f + .1f * rnd(bu, bv, 9));
        float bub = cl(nz(8, 5, X, Y) - 2) * 70; for (int k = 0; k < 3; k++) o[k] += bub;
    }
    blur(a2, .0075f);
    EACH { AT float gx, gy, s = 1 - a2[z], f = a3[z] + .25f * s * a3[z]; for (int k = 0; k < 3; k++) o[k] *= f; slope(a2, z, i, j, &gx, &gy); gx *= -.05f; gy *= -.05f; float l = mx(0, (-.5f * gx - .6f * gy + .48f) / sq(gx * gx + gy * gy + .64f) / .985f), v = .2f + 1.3f * l; mix(o, 66 * v, 64 * v, 70 * v, a1[z]); }
}
#include "letras_gen.h"
static u8 word[64];                                         // o que o cartaz e a prancha dizem; many 0, sem letras, também no VHS
#include "estilos.c"
/** Tela do alto-falante: tecido e o cone por baixo, menos onde há adesivo. */
EX(grille) void grille(float x0, float y0, float x1, float y1, float sx, float sy, float sr, int lit) {
    EACH { if (i < x0 || i >= x1 || j < y0 || j >= y1) continue; int z = j * W + i; u8 *o = out + z * 4; if (M[z] > .5f && !lit) continue;
        float e = mn(mn(i - x0, x1 - i), mn(j - y0, y1 - j)), d = sq((i - sx) * (i - sx) + (j - sy) * (j - sy)) / sr, wv = .5f + .5f * (((i >> 1) + (j >> 1)) & 1 ? 1 : .35f), k = .62f * wv + .1f;
        k *= d < 1 ? .55f + .35f * tri(d * 4) * d + (d < .28f ? .25f * (1 - d / .28f) : 0) : 1; if (d >= 1 && d < 1.05f) k *= 1.5f; k *= .45f + .55f * cl(e / 14);
        if (lit) k += (1 - k) * cl(mx(mx(a1[z], a2[z]), a3[z] * 2.2f) * 1.1f); else if (rim[z] > .05f) k *= 1 - rim[z] * .5f;   // o tubo aceso fica por cima da tela
        for (int c = 0; c < 3; c++) o[c] = (u8) mn(255, o[c] * k + 5); }
}
/** Distância até o contorno, em raios: a onda do acerto sai daqui. */
EX(field) float *field(void) { ready(); return sd; }
/** Um quadro da onda do acerto, com transparência; t de 0 a 1. Depois de field. A forma é a do bicho se abrindo; o jeito, o do estilo:
    0 talho, 1 luz, 2 cacos, 3 linhas, 4 grãos, 5 quadrinhos, 6 faixas de cor. */
EX(wave) void wave(int kind, float t, int rgb) {
    static const float arc[5][3] = {{236, 64, 122}, {250, 150, 30}, {252, 214, 70}, {60, 176, 150}, {74, 48, 140}}, bone[3] = {255, 244, 214};
    float col[3] = {rgb >> 16 & 255, rgb >> 8 & 255, rgb & 255}, k = R * 4.75f / W, r = .08f + 1.5f * (1 - (1 - t) * (1 - t)), f = (1 - t) * sq(sq(1 - t)); ck++;       // r: até onde a onda já foi
    float cell_ = 10.f * W / 190, box_ = 8.f * W / 190;
    EACH { int z = j * W + i; float v = sd[z] * k, a = 0, c[3] = {col[0], col[1], col[2]}, e; u8 *o = out + z * 4;
        if (v > 0) switch (kind) {
            case 0: e = (v - r) / .3f; if (e > -1 && e < 0) { int ink = ab(v * 11 - fl(v * 11) - .5f) * 2 <= .5f; for (int q = 0; q < 3; q++) c[q] = ink ? 14 : bone[q]; a = f * 1.6f; } else if (e >= 0 && e < .2f) a = f * 1.6f; break;
            case 1: for (int w = 0; w < 3; w++) { float d = ab(v - r + w * .28f), h = ex(-d * d * 494), l = ex(-d * d * 59) * .5f; if (h + l > a) { a = mn(1, h + l) * (1 - w * .28f); for (int q = 0; q < 3; q++) c[q] = h > .5f ? col[q] * .45f + 140 : col[q]; } } a = mn(1, a * f * 2.2f); break;
            case 2: cell(i, j, cell_, 5, .42f); e = (sd[(int) mn(H - 1, mx(0, cpy)) * W + (int) mn(W - 1, mx(0, cpx))] * k - r) / .5f; { float w = rnd(cu, cv, 9) * .5f + .5f; if (cb - ca > 1.f * W / 190 && e > -1 && e < 0 && w > .12f + t * .5f) { for (int q = 0; q < 3; q++) c[q] = w > .75f ? bone[q] : col[q] * (w > .45f ? 1 : .6f); a = f * 1.5f; } } break;
            case 3: e = (v - r) / .55f; if (e > -1 && e < 0) { float l = v * 9 - t * 3; if (l - fl(l) > .5f) { for (int q = 0; q < 3; q++) c[q] = bone[q]; a = f * 1.7f; } else a = f * .5f; } break;
            case 4: e = (v - r) / .6f; { float h = rnd(i, j, 3) * .5f + .5f; if (e > -1 && e < 0 && h > .25f - e * .6f + t * .2f) { for (int q = 0; q < 3; q++) c[q] = h > .85f ? bone[q] : col[q] * (h > .5f ? 1 : .55f); a = f * 1.7f; } } break;
            case 5: { float x = fr(i / box_), y = fr(j / box_); int p = (int) mn(H - 1, (fl(j / box_) + .5f) * box_) * W + (int) mn(W - 1, (fl(i / box_) + .5f) * box_); e = (sd[p] * k - r) / .4f; if (x > .12f && y > .12f && e > -1 && e < 0) { if (ab(x - y) < .2f || ab(x + y - 1.06f) < .2f) for (int q = 0; q < 3; q++) c[q] = bone[q]; a = f * 1.6f; } } break;
            default: e = (v - r) / .7f; if (e > -1 && e < 0) { const float *p = arc[(int) (v * 7) % 5]; c[0] = p[0]; c[1] = p[1]; c[2] = p[2]; a = f * 1.6f; }
        }
        for (int q = 0; q < 3; q++) o[q] = (u8) mn(255, c[q]); o[3] = (u8) (cl(a) * 255); }
}
/** Onde escrever n letras (Latin-1), entre scene e paint. */
EX(words) u8 *words(int n) { many = n < 64 ? n : 64; return word; }
EX(paint) void paint(int style, int lane, int rgb) {
    ck++;
    float r = rgb >> 16 & 255, g = rgb >> 8 & 255, b = rgb & 255; ready();
    switch (style) {
        case 0: xilo(lane, r, g, b); break; case 1: neon(lane, r, g, b); break; case 2: vitral(lane, r, g, b); break;
        case 3: entalhado(); break; case 4: couro(lane); break; case 5: metal(); break; case 6: psico(); break; case 7: azulejo(lane); break; case 8: rupestre(lane); break; case 9: lambe(lane); break; case 10: linhas(lane); break; case 11: opart(lane); break;
        case 12: cacos(lane); break; case 13: areia(lane); break; case 14: ponto(lane); break; case 15: paete(lane); break; case 16: barro(); break; case 17: ferro(lane); break; case 18: prancha(lane); break; case 19: vhs(lane);
    }
    if (lane && style > 2) tinge(r, g, b);
    for (int i = 0; i < N; i++) { for (int k = 0; k < 3; k++) { float v = C[i * 3 + k]; out[i * 4 + k] = v < 0 ? 0 : v > 255 ? 255 : (u8) v; } out[i * 4 + 3] = 255; }
}
/** A pintura encolhida num miolo de botão, com w por hh pontos: fora da elipse, transparente. shine: 1 brilho de esmalte, 2 cano de luz na beira, na cor rgb. */
EX(face) u8 *face(int w, int hh, int shine, int rgb) {
    static u8 tile[256 * 256 * 4]; float kx = (float) W / w, ky = (float) H / hh, g[3] = {(rgb >> 16 & 255) * .5f + 127, (rgb >> 8 & 255) * .5f + 127, (rgb & 255) * .5f + 127};
    for (int j = 0; j < hh; j++) for (int i = 0; i < w; i++) {
        float x0 = i * kx, x1 = x0 + kx, y0 = j * ky, y1 = y0 + ky, c[3] = {0, 0, 0}, all = 0, u = (i + .5f) * 2 / w - 1, v = (j + .5f) * 2 / hh - 1, r = hyp(u, v); u8 *o = tile + (j * w + i) * 4;
        for (int y = (int) y0; y < H && y < y1; y++) for (int x = (int) x0; x < W && x < x1; x++) { float m = (mn(x1, x + 1) - mx(x0, x)) * (mn(y1, y + 1) - mx(y0, y)); u8 *p = out + (y * W + x) * 4; for (int k = 0; k < 3; k++) c[k] += p[k] * m; all += m; }
        for (int k = 0; k < 3; k++) c[k] /= all;
        if (shine == 1) mix(c, 255, 250, 235, .22f * cl(1 - (.65f * (u + 1) + .5f * (v + 1)) / .72f)); else if (shine == 2) mix(c, g[0], g[1], g[2], soft(r - .95f, .03f));
        for (int k = 0; k < 3; k++) o[k] = (u8) cl2(c[k]);
        o[3] = r < .5f ? 255 : (u8) (255 * cl((1 - r) * r / (hyp(u * 2 / w, v * 2 / hh) + 1e-6f) + .5f)); }
    return tile;
}
