// Separa os instrumentos de uma gravação: as redes do Spleeter (Deezer, licença MIT) em WebAssembly com SIMD, sem biblioteca.
// Cada rede é uma U-Net: 6 camadas que encolhem, 6 que crescem e uma final. A entrada é a magnitude do som em
// 2 canais x 512 quadros x 1024 frequências. Quem chama é web/js/separa.js; compila com tools/build_ouvido.sh.
#include <wasm_simd128.h>
typedef unsigned char u8;
typedef signed char i8;
typedef unsigned short u16;
typedef unsigned u32;
typedef v128_t V;
#define EXP __attribute__((visibility("default")))
#define T0 512
#define F0 1024
#ifdef __wasm_relaxed_simd__
#define MADD(a, b, c) wasm_f32x4_relaxed_madd(a, b, c)   // soma e multiplica de uma vez: bem mais rápido, onde o navegador tem
#else
#define MADD(a, b, c) wasm_f32x4_add(c, wasm_f32x4_mul(a, b))
#endif
extern u8 __heap_base;
static u32 top;

EXP u8 *alloc(u32 n) {                       // só cresce; "rewind" devolve tudo desde uma marca
	if (!top) top = ((u32) &__heap_base + 15) & ~15u;
	u32 p = top;
	top = (top + n + 15) & ~15u;
	u32 need = (top + 65535) >> 16, have = __builtin_wasm_memory_size(0);
	if (need > have && __builtin_wasm_memory_grow(0, need - have) == (unsigned long) -1) { top = p; return 0; }
	return (u8 *) p;
}
EXP u32 mark(void) { alloc(0); return top; }
EXP void rewind(u32 m) { top = m; }

static inline V fexp(V x) {                  // e^x com erro relativo de 1e-6
	x = wasm_f32x4_max(wasm_f32x4_min(x, wasm_f32x4_splat(80)), wasm_f32x4_splat(-80));
	V n = wasm_f32x4_nearest(wasm_f32x4_mul(x, wasm_f32x4_splat(1.44269504f)));
	V r = wasm_f32x4_sub(wasm_f32x4_sub(x, wasm_f32x4_mul(n, wasm_f32x4_splat(0.693359375f))), wasm_f32x4_mul(n, wasm_f32x4_splat(-2.12194440e-4f)));
	V p = wasm_f32x4_splat(1.f / 720);
	static const float c[6] = {1.f / 120, 1.f / 24, 1.f / 6, .5f, 1, 1};
	for (int i = 0; i < 6; i++) p = wasm_f32x4_add(wasm_f32x4_mul(p, r), wasm_f32x4_splat(c[i]));
	return wasm_f32x4_mul(p, wasm_i32x4_shl(wasm_i32x4_add(wasm_i32x4_trunc_sat_f32x4(n), wasm_i32x4_splat(127)), 23));
}
static inline V elu(V x) {
	V neg = wasm_f32x4_lt(x, wasm_f32x4_splat(0));
	return wasm_v128_any_true(neg) ? wasm_v128_bitselect(wasm_f32x4_sub(fexp(x), wasm_f32x4_splat(1)), x, neg) : x;
}

// c (4 linhas x 8 colunas) += a (k x 4) . b (k x 8)
static void kernel(int k, const float *a, const float *b, float *c, int step) {
	V r0 = wasm_f32x4_splat(0), r1 = r0, r2 = r0, r3 = r0, r4 = r0, r5 = r0, r6 = r0, r7 = r0;
	for (; k; k--, a += 4, b += 8) {
		V x = wasm_v128_load(b), y = wasm_v128_load(b + 4), w;
		w = wasm_v128_load32_splat(a);     r0 = MADD(w, x, r0); r1 = MADD(w, y, r1);
		w = wasm_v128_load32_splat(a + 1); r2 = MADD(w, x, r2); r3 = MADD(w, y, r3);
		w = wasm_v128_load32_splat(a + 2); r4 = MADD(w, x, r4); r5 = MADD(w, y, r5);
		w = wasm_v128_load32_splat(a + 3); r6 = MADD(w, x, r6); r7 = MADD(w, y, r7);
	}
	V q[8] = {r0, r1, r2, r3, r4, r5, r6, r7};
	for (int i = 0; i < 4; i++, c += step) {
		wasm_v128_store(c, wasm_f32x4_add(wasm_v128_load(c), q[i * 2]));
		wasm_v128_store(c + 4, wasm_f32x4_add(wasm_v128_load(c + 4), q[i * 2 + 1]));
	}
}

// Pesos de uma camada, já em blocos de 4 linhas de saída (rows x cols): bits = 32 aqui; o arquivo traz i8 com escala por canal, ou meia precisão
static float half(u16 h) {
	u32 s = (u32) (h & 0x8000) << 16, e = h >> 10 & 31, m = h & 1023;
	union { u32 u; float f; } v;
	if (!e) { v.f = m * 5.9604645e-8f; v.u |= s; return v.f; }
	v.u = s | (e + 112) << 23 | m << 13;
	return v.f;
}
#define BLOCK 1024                           // linhas de b por vez: cabe na memória rápida

// saída[rows][W] += peso[rows][cols] . b[cols][W]; b já em faixas de 8 colunas (cols x 8 cada)
static void gemm(int rows, int cols, int W, const float *a, const float *b, float *out, int step) {
	for (int k0 = 0; k0 < cols; k0 += BLOCK) {
		int k = cols - k0 < BLOCK ? cols - k0 : BLOCK;
		for (int x = 0; x < W; x += 8)
			for (int r = 0; r < rows; r += 4)
				kernel(k, a + r * cols + k0 * 4, b + x * cols + k0 * 8, out + r * step + x, step);
	}
}

typedef struct { int in, out; u8 *w; float *scale, *bias, *mul, *add; } Layer;      // w: i8 [out][in][25] se scale, senão meia precisão
static float *pack;                          // pesos abertos da camada da vez
static float *panel, *line;                  // área de trabalho

// up: transposta, com 25 linhas por canal de saída; senão, 25 colunas por canal de entrada
static void open(const Layer *l, int up, int ks) {
	int n = l->in * ks;
	for (int o = 0; o < l->out; o++) {
		float s = l->scale ? l->scale[o] : 0;
		const i8 *q = (const i8 *) l->w + o * n;
		const u16 *h = (const u16 *) l->w + o * n;
		if (up) {                                // linha = o * 25 + k, coluna = i
			for (int k = 0; k < ks; k++) {
				int r = o * ks + k;
				float *p = pack + (r & ~3) * l->in + (r & 3);
				for (int i = 0; i < l->in; i++) p[i * 4] = l->scale ? q[i * ks + k] * s : half(h[i * ks + k]);
			}
		} else {
			float *p = pack + (o & ~3) * n + (o & 3);
			for (int i = 0; i < n; i++) p[i * 4] = l->scale ? q[i] * s : half(h[i]);
		}
	}
	int rows = up ? l->out * ks : l->out, cols = up ? l->in : n;
	for (int r = rows; r & 3; r++) for (int i = 0; i < cols; i++) pack[(r & ~3) * cols + (r & 3) + i * 4] = 0;
}

// Passo 2, 5x5: h x w -> h/2 x w/2
static void down(const Layer *l, const float *in, int h, int w, float *out) {
	int H = h / 2, W = w / 2, n = l->in * 25;
	open(l, 0, 25);
	for (int y = 0; y < H; y++) {
		float *p = panel;
		for (int x = 0; x < W; x += 8)
			for (int i = 0; i < l->in; i++)
				for (int ky = 0; ky < 5; ky++) {
					int yy = y * 2 - 1 + ky;
					const float *s = in + (i * h + yy) * w;
					for (int kx = 0; kx < 5; kx++, p += 8) {
						int xx = x * 2 - 1 + kx;
						if (yy < 0 || yy >= h) { wasm_v128_store(p, wasm_f32x4_splat(0)); wasm_v128_store(p + 4, wasm_f32x4_splat(0)); }
						else if (xx >= 0 && xx + 16 <= w) {
							V a = wasm_v128_load(s + xx), b = wasm_v128_load(s + xx + 4), c = wasm_v128_load(s + xx + 8), d = wasm_v128_load(s + xx + 12);
							wasm_v128_store(p, wasm_i32x4_shuffle(a, b, 0, 2, 4, 6));
							wasm_v128_store(p + 4, wasm_i32x4_shuffle(c, d, 0, 2, 4, 6));
						} else for (int j = 0; j < 8; j++) { int q = xx + j * 2; p[j] = q >= 0 && q < w ? s[q] : 0; }
					}
				}
		for (int o = 0; o < l->out; o++) for (int x = 0; x < W; x += 4) wasm_v128_store(out + (o * H + y) * W + x, wasm_f32x4_splat(l->bias[o]));
		gemm(l->out, n, W, pack, panel, out + y * W, H * W);
	}
}

// Transposta: h x w -> 2h x 2w, com a ELU e a normalização no fim. a e b: as duas metades da entrada (b pode faltar)
static void up(const Layer *l, const float *a, int na, const float *b, int h, int w, float *out) {
	int W = w * 2, H = h * 2, rows = (l->out * 25 + 3) & ~3;
	open(l, 1, 25);
	for (int o = 0; o < l->out; o++) for (int i = 0; i < H * W; i += 4) wasm_v128_store(out + o * H * W + i, wasm_f32x4_splat(l->bias[o]));
	for (int y = 0; y < h; y++) {
		float *p = panel;
		for (int x = 0; x < w; x += 8)
			for (int i = 0; i < l->in; i++, p += 8) {
				const float *s = i < na ? a + (i * h + y) * w + x : b + ((i - na) * h + y) * w + x;
				wasm_v128_store(p, wasm_v128_load(s));
				wasm_v128_store(p + 4, wasm_v128_load(s + 4));
			}
		for (int i = 0; i < rows * w; i += 4) wasm_v128_store(line + i, wasm_f32x4_splat(0));
		gemm(rows, l->in, w, pack, panel, line, w);
		for (int o = 0; o < l->out; o++)
			for (int ky = 0; ky < 5; ky++) {
				int yy = y * 2 - 1 + ky;
				if (yy < 0 || yy >= H) continue;
				float *d = out + (o * H + yy) * W;
				for (int kx = 0; kx < 5; kx++) {
					const float *s = line + (o * 25 + ky * 5 + kx) * w;
					for (int x = 0; x < w; x++) { int xx = x * 2 - 1 + kx; if (xx >= 0 && xx < W) d[xx] += s[x]; }
				}
			}
	}
	for (int o = 0; o < l->out; o++) {
		V m = wasm_f32x4_splat(l->mul[o]), s = wasm_f32x4_splat(l->add[o]);
		for (int i = 0; i < H * W; i += 4) {
			float *d = out + o * H * W + i;
			wasm_v128_store(d, wasm_f32x4_add(wasm_f32x4_mul(elu(wasm_v128_load(d)), m), s));
		}
	}
}

typedef struct { Layer c[7], d[6]; } Net;
EXP int net_size(void) { return sizeof(Net); }
EXP float *work(void) {                      // áreas comuns às redes; devolve onde pôr a entrada
	pack = (float *) alloc((25 * 512 * 256 + 64 * 1024) * 4);
	panel = (float *) alloc((256 * 25 * 16 + 4096) * 4);
	line = (float *) alloc((16 * 25 * 256 + 4096) * 4);
	return (float *) alloc(2 * T0 * F0 * 4);
}
EXP void net_layer(Net *n, int i, int in, int out, u8 *w, float *scale, float *bias, float *mul, float *add) {
	(i < 7 ? n->c : n->d - 7)[i] = (Layer) {in, out, w, scale, bias, mul, add};
}

EXP int run(const Net *n, const float *x, float *out) {       // out: 2 x T0 x F0, antes de comparar as redes
	static const int ch[6] = {16, 32, 64, 128, 256, 512};
	u32 m = mark();
	float *c[6], *t = (float *) alloc(16 * 256 * 512 * 4), *u, *v;
	if (!t) return 0;
	const float *in = x;
	int h = T0, w = F0;
	for (int i = 0; i < 6; i++) {
		int size = ch[i] * (h / 2) * (w / 2);
		if (!(c[i] = (float *) alloc(size * 4))) return rewind(m), 0;
		down(&n->c[i], in, h, w, c[i]);
		h /= 2; w /= 2;
		if (i == 5) break;
		for (int o = 0; o < ch[i]; o++) {          // normalização e ELU só para a camada seguinte: o atalho leva o valor cru
			V k = wasm_f32x4_splat(n->c[i].mul[o]), s = wasm_f32x4_splat(n->c[i].add[o]);
			for (int j = o * h * w; j < (o + 1) * h * w; j += 4) wasm_v128_store(t + j, elu(wasm_f32x4_add(wasm_f32x4_mul(wasm_v128_load(c[i] + j), k), s)));
		}
		in = t;
	}
	u = (float *) alloc(16 * 256 * 512 * 4);
	v = (float *) alloc(16 * 256 * 512 * 4);
	if (!u || !v) return rewind(m), 0;
	up(&n->d[0], c[5], 512, 0, h, w, u);
	for (int i = 1; i < 6; i++) {
		h *= 2; w *= 2;
		up(&n->d[i], c[5 - i], ch[5 - i], u, h, w, v);
		float *z = u; u = v; v = z;
	}
	const Layer *l = &n->c[6];                 // final: 4x4 com furos, 1 -> 2
	open(l, 0, 16);
	for (int o = 0; o < 2; o++)
		for (int y = 0; y < T0; y++) {
			float *d = out + (o * T0 + y) * F0;
			for (int f = 0; f < F0; f++) d[f] = l->bias[o];
			for (int k = 0; k < 16; k++) {
				int yy = y - 3 + (k >> 2) * 2, dx = (k & 3) * 2 - 3;
				if (yy < 0 || yy >= T0) continue;
				const float *s = u + yy * F0;
				float g = pack[k * 4 + o];
				int a = dx < 0 ? -dx : 0, b = dx > 0 ? F0 - dx : F0;
				for (int f = a; f < b; f++) d[f] += g * s[f + dx];
			}
		}
	rewind(m);
	return 1;
}

/* ---------------------------------------------------------------- som <-> espectro */

static void fft(float *re, float *im, int n, const float *co, const float *si, int full) {       // co, si: tabela de uma volta em "full" partes
	for (int i = 1, j = 0; i < n; i++) {
		int b = n >> 1;
		for (; j & b; b >>= 1) j ^= b;
		j ^= b;
		if (i < j) { float t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
	}
	for (int s = 2; s <= n; s *= 2) {
		int half = s / 2, by = full / s;
		for (int i = 0; i < n; i += s)
			for (int k = 0; k < half; k++) {
				float c = co[k * by], d = si[k * by], *p = re + i + k, *q = im + i + k;
				float x = p[half] * c + q[half] * d, y = q[half] * c - p[half] * d;
				p[half] = p[0] - x; q[half] = q[0] - y; p[0] += x; q[0] += y;
			}
	}
}

// Um quadro de 4096 amostras dos dois canais -> espectro (re, im: 2 x F0) e magnitude em mag[canal][F0]. tab: cosseno e seno, 4096 cada
EXP void ahead(const float *l, const float *r, const float *tab, float *re, float *im, float *ml, float *mr) {
	static float a[4096], b[4096];
	const float *co = tab, *si = tab + 4096;
	for (int i = 0; i < 4096; i++) { float w = .5f - .5f * co[i]; a[i] = l[i] * w; b[i] = r[i] * w; }
	fft(a, b, 4096, co, si, 4096);
	for (int k = 0; k < F0; k++) {
		int j = (4096 - k) & 4095;
		float x = (a[k] + a[j]) / 2, y = (b[k] - b[j]) / 2, u = (b[k] + b[j]) / 2, v = (a[j] - a[k]) / 2;
		re[k] = x; im[k] = y; re[F0 + k] = u; im[F0 + k] = v;
		ml[k] = __builtin_sqrtf(x * x + y * y); mr[k] = __builtin_sqrtf(u * u + v * v);
	}
}

// A parte de cada rede em um quadro: soma os canais e devolve ao som, já em 22050 Hz (2048 amostras, passo 512), somando em out[i]
EXP void back(int nets, float *const *logit, const float *re, const float *im, const float *tab, float *const *out) {
	static float part[8][F0 * 2], a[2048], b[2048];
	const float *co = tab, *si = tab + 4096;
	for (int k = 0; k < F0 * 2; k += 4) {
		V hi = wasm_v128_load(logit[0] + k), sum = wasm_f32x4_splat(0), e[8];
		for (int n = 1; n < nets; n++) hi = wasm_f32x4_max(hi, wasm_v128_load(logit[n] + k));
		for (int n = 0; n < nets; n++) sum = wasm_f32x4_add(sum, e[n] = fexp(wasm_f32x4_sub(wasm_v128_load(logit[n] + k), hi)));
		for (int n = 0; n < nets; n++) wasm_v128_store(part[n] + k, wasm_f32x4_div(e[n], sum));
	}
	for (int n = 0; n < nets; n += 2) {        // duas faixas por transformada: uma na parte real, outra na imaginária
		for (int i = 0; i < 2048; i++) a[i] = b[i] = 0;
		for (int q = 0; q < 2 && n + q < nets; q++) {
			const float *p = part[n + q];
			for (int k = 1; k < F0; k++) {
				float x = (re[k] * p[k] + re[F0 + k] * p[F0 + k]) / 2, y = (im[k] * p[k] + im[F0 + k] * p[F0 + k]) / 2;
				if (!q) { a[k] += x; b[k] -= y; a[2048 - k] += x; b[2048 - k] += y; }     // conjugado: a mesma transformada serve para voltar
				else { a[k] += y; b[k] += x; a[2048 - k] -= y; b[2048 - k] += x; }
			}
		}
		// volta = conj(fft(conj(X))); a e b já entram conjugados
		fft(a, b, 2048, co, si, 4096);
		for (int i = 0; i < 2048; i++) {
			float w = (.5f - .5f * co[i * 2]) / 4096 / 1.5f;
			out[n][i] += a[i] * w;
			if (n + 1 < nets) out[n + 1][i] += b[i] * w;
		}
	}
}
