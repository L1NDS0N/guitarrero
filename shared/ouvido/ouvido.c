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

// c (4 linhas x 8 colunas, "step" entre linhas) = a (k x 4) . b (k x 8); more: soma ao que já está lá
static void kernel(int k, const float *a, const float *b, float *c, int step, int more) {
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
		wasm_v128_store(c, more ? wasm_f32x4_add(wasm_v128_load(c), q[i * 2]) : q[i * 2]);
		wasm_v128_store(c + 4, more ? wasm_f32x4_add(wasm_v128_load(c + 4), q[i * 2 + 1]) : q[i * 2 + 1]);
	}
}

// Os pesos vêm em i8, com escala por canal de saída, ou em meia precisão
static float half(u16 h) {
	u32 s = (u32) (h & 0x8000) << 16, e = h >> 10 & 31, m = h & 1023;
	union { u32 u; float f; } v;
	if (!e) { v.f = m * 5.9604645e-8f; v.u |= s; return v.f; }
	v.u = s | (e + 112) << 23 | m << 13;
	return v.f;
}
typedef struct { int in, out; u8 *w; float *scale, *bias, *mul, *add; } Layer;      // w: i8 [out][in][25] se scale, senão meia precisão


/* ---------------------------------------------------------------- as camadas 5x5 de passo 2, pelo atalho de Winograd

O filtro 5x5 de passo 2 é a soma de quatro filtros de até 3x3 e passo 1, um para cada mistura de linha par ou ímpar com coluna par ou ímpar.
Cada um deles faz 4x4 saídas de uma vez a partir de um ladrilho de 6x6, que vira 36 números independentes: 9 multiplicações por saída em vez de 25.
Os 36 números ficam em 36 tabelas (wide: entrada, kern: pesos, prod: resultado), e em cada uma o trabalho é uma multiplicação de matrizes. */
#define TILES 128                            // ladrilhos por vez
#define ROOM (256 * TILES * 36)              // o maior dos lados: 256 canais
#define KERN (128 * 128 * 36)                // pesos abertos por vez
#define GAP 16                               // uma linha de memória rápida entre as tabelas: sem isso, as 36 disputam o mesmo lugar dela
#define DEEP 512                             // canais por vez: o painel cabe na memória rápida
static float *wide, *prod, *kern, *rowsix;

#define F4(x) wasm_f32x4_splat(x)
#define ADD wasm_f32x4_add
#define SUB wasm_f32x4_sub
#define MUL wasm_f32x4_mul
static inline void into(V s0, V s1, V s2, V s3, V s4, V s5, V *o) {      // seis amostras -> seis números
	V a = SUB(s4, MUL(s2, F4(4))), b = SUB(s3, MUL(s1, F4(4))), c = SUB(s4, s2), d = MUL(SUB(s3, s1), F4(2));
	o[0] = ADD(SUB(MUL(s0, F4(4)), MUL(s2, F4(5))), s4);
	o[1] = ADD(a, b); o[2] = SUB(a, b); o[3] = ADD(c, d); o[4] = SUB(c, d);
	o[5] = ADD(SUB(MUL(s1, F4(4)), MUL(s3, F4(5))), s5);
}
static inline void from(V p0, V p1, V p2, V p3, V p4, V p5, V *o) {      // seis números -> quatro saídas
	V a = ADD(p1, p2), b = SUB(p1, p2), c = ADD(p3, p4), d = SUB(p3, p4);
	o[0] = ADD(ADD(p0, a), c);
	o[1] = ADD(b, MUL(d, F4(2)));
	o[2] = ADD(a, MUL(c, F4(4)));
	o[3] = ADD(ADD(b, MUL(d, F4(8))), p5);
}
static inline void spread(V g0, V g1, V g2, V *o) {      // três pesos -> seis números
	V e = MUL(ADD(g0, g2), F4(-1.f / 6)), f = MUL(g1, F4(-1.f / 6)), h = ADD(MUL(g0, F4(1.f / 24)), MUL(g2, F4(1.f / 6))), k = MUL(g1, F4(1.f / 12));
	o[0] = MUL(g0, F4(.25f)); o[1] = ADD(e, f); o[2] = SUB(e, f); o[3] = ADD(h, k); o[4] = SUB(h, k); o[5] = g2;
}
static inline void turn(V *q) {              // transposta de 4x4
	V a = wasm_i32x4_shuffle(q[0], q[1], 0, 4, 1, 5), b = wasm_i32x4_shuffle(q[2], q[3], 0, 4, 1, 5), c = wasm_i32x4_shuffle(q[0], q[1], 2, 6, 3, 7), d = wasm_i32x4_shuffle(q[2], q[3], 2, 6, 3, 7);
	q[0] = wasm_i64x2_shuffle(a, b, 0, 2); q[1] = wasm_i64x2_shuffle(a, b, 1, 3); q[2] = wasm_i64x2_shuffle(c, d, 0, 2); q[3] = wasm_i64x2_shuffle(c, d, 1, 3);
}

// Uma fileira de ladrilhos de um canal: rows são as seis linhas (0: fora da imagem), w a largura. halves: colunas ímpares vão para "to", e pares, para "to" + lane
static void tiles(const float *const *rows, int w, int halves, float *to, int gap, int lane, int cols) {
	int W = halves ? w / 2 : w;
	static const float none[1024];
	const float *r[6];
	for (int j = 0; j < 6; j++) r[j] = rows[j] ? rows[j] : none;
	for (int x = 0; x < w; x += 4) {
		V o[6];
		into(wasm_v128_load(r[0] + x), wasm_v128_load(r[1] + x), wasm_v128_load(r[2] + x), wasm_v128_load(r[3] + x), wasm_v128_load(r[4] + x), wasm_v128_load(r[5] + x), o);
		for (int j = 0; j < 6; j++) wasm_v128_store(rowsix + j * (1024 + 32) + 16 + x, o[j]);
	}
	for (int j = 0; j < 6; j++) {
		float *line = rowsix + j * (1024 + 32) + 16;
		wasm_v128_store(line - 4, F4(0)); wasm_v128_store(line + w, F4(0)); wasm_v128_store(line + w + 4, F4(0));
		for (int half = 0; half <= halves; half++)
			for (int x = 0; x < W; x += 16) {
				V q[5], o[6];
				if (halves) {
					const float *s = line + 2 * (x - 1);
					V a[10];
					for (int i = 0; i < 9; i++) a[i] = wasm_v128_load(s + i * 4);
					a[9] = F4(0);
					for (int i = 0; i < 5; i++) q[i] = half ? wasm_i32x4_shuffle(a[i * 2], a[i * 2 + 1], 0, 2, 4, 6) : wasm_i32x4_shuffle(a[i * 2], a[i * 2 + 1], 1, 3, 5, 7);
				} else for (int i = 0; i < 5; i++) q[i] = wasm_v128_load(line + x - 1 + i * 4);
				V next = q[4];
				turn(q);
				into(q[0], q[1], q[2], q[3], wasm_i32x4_shuffle(q[0], next, 1, 2, 3, 4), wasm_i32x4_shuffle(q[1], next, 1, 2, 3, 5), o);
				float *d = to + half * lane + (x / 32) * cols * 8 + (x / 16 % 2) * 4;
				for (int i = 0; i < 6; i++) wasm_v128_store(d + (j * 6 + i) * gap, o[i]);
			}
	}
}

// Os 25 pesos de quatro filtros, lado a lado: k[posição] = {filtro 0, 1, 2, 3}
static void lanes(const Layer *l, const int *at, const float *s, V *k) {
	if (!l->scale) {
		const u16 *h = (const u16 *) l->w;
		for (int i = 0; i < 25; i++) k[i] = wasm_f32x4_make(half(h[at[0] + i]), half(h[at[1] + i]), half(h[at[2] + i]), half(h[at[3] + i]));
		return;
	}
	V m = wasm_v128_load(s);
	for (int from = 0; from < 18; from += 9) {      // 16 de cada vez, e as duas leituras se cruzam no meio
		V a = wasm_v128_load(l->w + at[0] + from), b = wasm_v128_load(l->w + at[1] + from), c = wasm_v128_load(l->w + at[2] + from), d = wasm_v128_load(l->w + at[3] + from);
		V ab = wasm_i8x16_shuffle(a, b, 0, 16, 1, 17, 2, 18, 3, 19, 4, 20, 5, 21, 6, 22, 7, 23), cd = wasm_i8x16_shuffle(c, d, 0, 16, 1, 17, 2, 18, 3, 19, 4, 20, 5, 21, 6, 22, 7, 23);
		V AB = wasm_i8x16_shuffle(a, b, 8, 24, 9, 25, 10, 26, 11, 27, 12, 28, 13, 29, 14, 30, 15, 31), CD = wasm_i8x16_shuffle(c, d, 8, 24, 9, 25, 10, 26, 11, 27, 12, 28, 13, 29, 14, 30, 15, 31);
		V z[4] = {wasm_i16x8_shuffle(ab, cd, 0, 8, 1, 9, 2, 10, 3, 11), wasm_i16x8_shuffle(ab, cd, 4, 12, 5, 13, 6, 14, 7, 15), wasm_i16x8_shuffle(AB, CD, 0, 8, 1, 9, 2, 10, 3, 11), wasm_i16x8_shuffle(AB, CD, 4, 12, 5, 13, 6, 14, 7, 15)};
		for (int i = 0; i < 4; i++) {
			V lo = wasm_i16x8_extend_low_i8x16(z[i]), hi = wasm_i16x8_extend_high_i8x16(z[i]);
			k[from + i * 4] = MUL(wasm_f32x4_convert_i32x4(wasm_i32x4_extend_low_i16x8(lo)), m);
			k[from + i * 4 + 1] = MUL(wasm_f32x4_convert_i32x4(wasm_i32x4_extend_high_i16x8(lo)), m);
			k[from + i * 4 + 2] = MUL(wasm_f32x4_convert_i32x4(wasm_i32x4_extend_low_i16x8(hi)), m);
			k[from + i * 4 + 3] = MUL(wasm_f32x4_convert_i32x4(wasm_i32x4_extend_high_i16x8(hi)), m);
		}
	}
}
static inline void grow(const V *g, float *to, int gap) {      // 3x3 -> 36 números
	V m[18], o[6];
	for (int x = 0; x < 3; x++) { spread(g[x], g[3 + x], g[6 + x], o); for (int j = 0; j < 6; j++) m[j * 3 + x] = o[j]; }
	for (int j = 0; j < 6; j++) { spread(m[j * 3], m[j * 3 + 1], m[j * 3 + 2], o); for (int i = 0; i < 6; i++) wasm_v128_store(to + (j * 6 + i) * gap, o[i]); }
}
// Pesos das linhas r0 a r0 + n, em blocos de 4. Na que encolhe, linha = canal de saída e coluna = canal de entrada x 4 metades; na que cresce, o contrário
static void weights(const Layer *l, int up, int r0, int n, int cols, int gap) {
	for (int r = r0; r < r0 + n; r += 4) for (int i = 0; i < l->in; i++) {
		V k[26], g[9], zero = F4(0);
		float *to = kern + (r - r0) * cols;
		k[25] = zero;
		if (up) {                                // as quatro metades de um filtro só: par ou ímpar na linha e na coluna
			int o = r / 4, at = (o * l->in + i) * 25, all[4] = {at, at, at, at};
			float s[4] = {0};
			if (l->scale) for (int j = 0; j < 4; j++) s[j] = l->scale[o];
			lanes(l, all, s, k);
			for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) {
				int e = 3 - 2 * y, f = 3 - 2 * x;
				V a = e < 0 || f < 0 ? zero : k[e * 5 + f], b = e < 0 ? zero : k[e * 5 + f + 1], c = f < 0 ? zero : k[(e + 1) * 5 + f], d = k[(e + 1) * 5 + f + 1];
				g[y * 3 + x] = wasm_i64x2_shuffle(wasm_i32x4_shuffle(a, b, 0, 4, 1, 5), wasm_i32x4_shuffle(c, d, 0, 4, 1, 5), 0, 2);
			}
			grow(g, to + i * 4, gap);
		} else {
			int at[4];
			for (int j = 0; j < 4; j++) at[j] = ((r + j) * l->in + i) * 25;
			lanes(l, at, l->scale ? l->scale + r : 0, k);
			for (int p = 0; p < 4; p++) {
				for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) { int e = y * 2 - (p >> 1), f = x * 2 - (p & 1); g[y * 3 + x] = e < 0 || f < 0 ? zero : k[e * 5 + f]; }
				grow(g, to + (i * 4 + p) * 4, gap);
			}
		}
	}
}

static inline V finish(V x, V m, V s) { return ADD(MUL(elu(x), m), s); }

// Encolhe: h x w -> h/2 x w/2, sem a normalização. Cresce: h x w -> 2h x 2w, com a ELU e a normalização. a e b: as duas metades da entrada (b pode faltar)
static void layer(const Layer *l, int up, const float *a, int na, const float *b, int h, int w, float *out) {
	int H = up ? h : h / 2, W = up ? w : w / 2, tw = W / 4, th = H / 4, rows = up ? l->out * 4 : l->out, cols = up ? l->in : l->in * 4;
	int many = TILES / tw < th ? TILES / tw : th, all = rows;                      // fileiras de ladrilhos por vez, e linhas de pesos por vez
	if (many == th) { all = KERN / 36 / cols & ~3; if (all > rows) all = rows; }   // cabe tudo de uma vez: os pesos podem vir aos poucos
	int n = many * tw, gx = cols * n + GAP, gk = all * cols + GAP, gp = rows * n + GAP;
	for (int t0 = 0; t0 < th; t0 += many) {
		for (int i = 0; i < l->in; i++) {
			const float *s = i < na ? a + i * h * w : b + (i - na) * h * w;
			for (int t = 0; t < many; t++) for (int p = 0; p < (up ? 1 : 2); p++) {
				const float *r[6];
				for (int j = 0; j < 6; j++) { int y = (t0 + t) * 4 - 1 + j; if (!up) y = y * 2 + 1 - p; r[j] = y >= 0 && y < h ? s + y * w : 0; }
				int c = up ? i : i * 4 + p * 2, first = t * tw;          // tw = 4: duas fileiras dividem um painel de 8
				tiles(r, w, !up, wide + (first / 8) * cols * 8 + c * 8 + first % 8, gx, 8, cols);
			}
		}
		for (int r0 = 0; r0 < rows; r0 += all) {
			int m = rows - r0 < all ? rows - r0 : all;
			if (!t0 || all < rows) weights(l, up, r0, m, cols, gk);
			for (int f = 0; f < 36; f++)
				for (int k0 = 0; k0 < cols; k0 += DEEP) {
					int k = cols - k0 < DEEP ? cols - k0 : DEEP;
					for (int x = 0; x < n; x += 8) for (int r = 0; r < m; r += 4)
						kernel(k, kern + f * gk + r * cols + k0 * 4, wide + f * gx + x * cols + k0 * 8, prod + f * gp + (r0 + r) * n + x, n, k0);
				}
		}
		for (int o = 0; o < l->out; o++) {
			V bias = F4(l->bias[o]), mul = F4(l->mul[o]), add = F4(l->add[o]);
			for (int t = 0; t < many; t++) for (int x = 0; x < tw; x += 4) {
				V part[4][16];                          // quatro linhas de 16 saídas, de cada metade
				for (int p = 0; p < (up ? 4 : 1); p++) {
					const float *s = prod + ((up ? o * 4 : o) + p) * n + t * tw + x;
					V m[24];
					for (int i = 0; i < 6; i++) {
						V q[4];
						from(wasm_v128_load(s + i * gp), wasm_v128_load(s + (6 + i) * gp), wasm_v128_load(s + (12 + i) * gp), wasm_v128_load(s + (18 + i) * gp), wasm_v128_load(s + (24 + i) * gp), wasm_v128_load(s + (30 + i) * gp), q);
						for (int j = 0; j < 4; j++) m[j * 6 + i] = q[j];
					}
					for (int j = 0; j < 4; j++) {
						V *q = part[p] + j * 4;
						from(m[j * 6], m[j * 6 + 1], m[j * 6 + 2], m[j * 6 + 3], m[j * 6 + 4], m[j * 6 + 5], q);
						turn(q);
						for (int i = 0; i < 4; i++) q[i] = ADD(q[i], bias);
					}
				}
				for (int j = 0; j < 4; j++) {
					int y = (t0 + t) * 4 + j;
					if (!up) { for (int i = 0; i < 4; i++) wasm_v128_store(out + (o * H + y) * W + x * 4 + i * 4, part[0][j * 4 + i]); continue; }
					for (int e = 0; e < 2; e++) {
						float *d = out + (o * H * 2 + y * 2 + e) * W * 2 + x * 8;
						for (int i = 0; i < 4; i++) {
							V u = part[e * 2][j * 4 + i], v = part[e * 2 + 1][j * 4 + i];
							wasm_v128_store(d + i * 8, finish(wasm_i32x4_shuffle(u, v, 0, 4, 1, 5), mul, add));
							wasm_v128_store(d + i * 8 + 4, finish(wasm_i32x4_shuffle(u, v, 2, 6, 3, 7), mul, add));
						}
					}
				}
			}
		}
	}
}

typedef struct { Layer c[7], d[6]; } Net;
EXP int net_size(void) { return sizeof(Net); }
EXP float *work(void) {                      // áreas comuns às redes; devolve onde pôr a entrada
	wide = (float *) alloc((ROOM + 36 * GAP) * 4);
	prod = (float *) alloc((ROOM + 36 * GAP) * 4);
	kern = (float *) alloc((KERN + 36 * GAP) * 4);
	rowsix = (float *) alloc(6 * (1024 + 32) * 4);
	return (float *) alloc(2 * T0 * F0 * 4);
}
EXP void net_layer(Net *n, int i, int in, int out, u8 *w, float *scale, float *bias, float *mul, float *add) {
	(i < 7 ? n->c : n->d - 7)[i] = (Layer) {in, out, w, scale, bias, mul, add};
}

EXP int run(const Net *n, const float *x, float *out) {       // out: 2 x T0 x F0, antes de comparar as redes
	static const int ch[6] = {16, 32, 64, 128, 256, 512};
	u32 m = mark();
	float *c[6], *u = (float *) alloc(16 * 256 * 512 * 4), *v = (float *) alloc(32 * 128 * 256 * 4), *t = u;      // t: a entrada da próxima camada, enquanto u está livre
	if (!u || !v) return rewind(m), 0;
	const float *in = x;
	int h = T0, w = F0;
	for (int i = 0; i < 6; i++) {
		int size = ch[i] * (h / 2) * (w / 2);
		if (!(c[i] = (float *) alloc(size * 4))) return rewind(m), 0;
		layer(&n->c[i], 0, in, n->c[i].in, 0, h, w, c[i]);
		h /= 2; w /= 2;
		if (i == 5) break;
		for (int o = 0; o < ch[i]; o++) {          // normalização e ELU só para a camada seguinte: o atalho leva o valor cru
			V k = wasm_f32x4_splat(n->c[i].mul[o]), s = wasm_f32x4_splat(n->c[i].add[o]);
			for (int j = o * h * w; j < (o + 1) * h * w; j += 4) wasm_v128_store(t + j, elu(wasm_f32x4_add(wasm_f32x4_mul(wasm_v128_load(c[i] + j), k), s)));
		}
		in = t;
	}
	layer(&n->d[0], 1, c[5], 512, 0, h, w, u);
	for (int i = 1; i < 6; i++) {
		h *= 2; w *= 2;
		layer(&n->d[i], 1, c[5 - i], ch[5 - i], u, h, w, v);
		float *z = u; u = v; v = z;
	}
	const Layer *l = &n->c[6];                 // final: 4x4 com furos, 1 -> 2
	for (int o = 0; o < 2; o++)
		for (int y = 0; y < T0; y++) {
			float *d = out + (o * T0 + y) * F0;
			for (int f = 0; f < F0; f++) d[f] = l->bias[o];
			for (int k = 0; k < 16; k++) {
				int yy = y - 3 + (k >> 2) * 2, dx = (k & 3) * 2 - 3;
				if (yy < 0 || yy >= T0) continue;
				const float *s = u + yy * F0;
				float g = l->scale ? ((const i8 *) l->w)[o * 16 + k] * l->scale[o] : half(((const u16 *) l->w)[o * 16 + k]);
				int a = dx < 0 ? -dx : 0, b = dx > 0 ? F0 - dx : F0;
				for (int f = a; f < b; f++) d[f] += g * s[f + dx];
			}
		}
	rewind(m);
	return 1;
}

/* ---------------------------------------------------------------- som <-> espectro */

// Transformada de n pontos (potência de 2), quatro a quatro, sem embaralhar: vai e volta entre x e y, e devolve onde ficou. co, si: tabela de uma volta em 4096 partes
typedef struct { float re[4096], im[4096]; } Wave;
#define PUT(at, r, i) do { wasm_v128_store(y->re + (at), r); wasm_v128_store(y->im + (at), i); } while (0)
static Wave *fft(Wave *x, Wave *y, int n, const float *co, const float *si) {
	for (int s = 1; n > 1; ) {
		if (n == 2) {
			for (int q = 0; q < s; q += 4) {
				V a = wasm_v128_load(x->re + q), b = wasm_v128_load(x->im + q), c = wasm_v128_load(x->re + s + q), d = wasm_v128_load(x->im + s + q);
				PUT(q, ADD(a, c), ADD(b, d)); PUT(s + q, SUB(a, c), SUB(b, d));
			}
			return y;
		}
		int m = n / 4, by = 4096 / n;
		for (int p = 0; p < m; p += s == 1 ? 4 : 1) {
			V c[4], d[4];                          // giros de p, 2p e 3p
			for (int j = 1; j < 4; j++) {
				int k = p * j * by, e = j * by;
				c[j] = s == 1 ? wasm_f32x4_make(co[k], co[k + e], co[k + e * 2], co[k + e * 3]) : F4(co[k]);
				d[j] = s == 1 ? wasm_f32x4_make(si[k], si[k + e], si[k + e * 2], si[k + e * 3]) : F4(si[k]);
			}
			for (int q = 0; q < s; q += 4) {
				const float *re = x->re + s * p + q, *im = x->im + s * p + q;
				int k = s * m;
				V ar = wasm_v128_load(re), ai = wasm_v128_load(im), br = wasm_v128_load(re + k), bi = wasm_v128_load(im + k), cr = wasm_v128_load(re + k * 2), ci = wasm_v128_load(im + k * 2), dr = wasm_v128_load(re + k * 3), di = wasm_v128_load(im + k * 3);
				V er = ADD(ar, cr), ei = ADD(ai, ci), fr = SUB(ar, cr), fi = SUB(ai, ci), gr = ADD(br, dr), gi = ADD(bi, di), hr = SUB(br, dr), hi = SUB(bi, di);
				V r[4] = {ADD(er, gr), ADD(fr, hi), SUB(er, gr), SUB(fr, hi)}, i[4] = {ADD(ei, gi), SUB(fi, hr), SUB(ei, gi), ADD(fi, hr)};
				for (int j = 1; j < 4; j++) { V t = ADD(MUL(r[j], c[j]), MUL(i[j], d[j])); i[j] = SUB(MUL(i[j], c[j]), MUL(r[j], d[j])); r[j] = t; }
				if (s == 1) { turn(r); turn(i); for (int j = 0; j < 4; j++) PUT(p * 4 + j * 4, r[j], i[j]); }
				else for (int j = 0; j < 4; j++) PUT(s * (p * 4 + j) + q, r[j], i[j]);
			}
		}
		Wave *z = x; x = y; y = z;
		n = m; s *= 4;
	}
	return x;
}
static Wave one, two;
#define BACKWARD(v) wasm_i32x4_shuffle(v, v, 3, 2, 1, 0)

// Um quadro de 4096 amostras dos dois canais -> espectro (re, im: 2 x F0) e magnitude em mag[canal][F0]. tab: cosseno e seno, 4096 cada
EXP void ahead(const float *l, const float *r, const float *tab, float *re, float *im, float *ml, float *mr) {
	const V half = F4(.5f);
	for (int i = 0; i < 4096; i += 4) {
		V w = SUB(half, MUL(half, wasm_v128_load(tab + i)));
		wasm_v128_store(one.re + i, MUL(wasm_v128_load(l + i), w)); wasm_v128_store(one.im + i, MUL(wasm_v128_load(r + i), w));
	}
	Wave *z = fft(&one, &two, 4096, tab, tab + 4096);
	for (int k = 0; k < F0; k += 4) {
		V a = wasm_v128_load(z->re + k), b = wasm_v128_load(z->im + k), c, d;
		if (k) { c = wasm_v128_load(z->re + 4093 - k); d = wasm_v128_load(z->im + 4093 - k); c = BACKWARD(c); d = BACKWARD(d); }
		else { c = wasm_f32x4_make(z->re[0], z->re[4095], z->re[4094], z->re[4093]); d = wasm_f32x4_make(z->im[0], z->im[4095], z->im[4094], z->im[4093]); }
		V x = MUL(ADD(a, c), half), y = MUL(SUB(b, d), half), u = MUL(ADD(b, d), half), v = MUL(SUB(c, a), half);
		wasm_v128_store(re + k, x); wasm_v128_store(im + k, y); wasm_v128_store(re + F0 + k, u); wasm_v128_store(im + F0 + k, v);
		wasm_v128_store(ml + k, wasm_f32x4_sqrt(ADD(MUL(x, x), MUL(y, y)))); wasm_v128_store(mr + k, wasm_f32x4_sqrt(ADD(MUL(u, u), MUL(v, v))));
	}
}

// A parte de cada rede em um quadro: soma os canais e devolve ao som, já em 22050 Hz (2048 amostras, passo 512), somando em out[i]
EXP void back(int nets, float *const *logit, const float *re, const float *im, const float *tab, float *const *out) {
	static float part[8][F0 * 2];
	for (int k = 0; k < F0 * 2; k += 4) {
		V hi = wasm_v128_load(logit[0] + k), sum = F4(0), e[8];
		for (int n = 1; n < nets; n++) hi = wasm_f32x4_max(hi, wasm_v128_load(logit[n] + k));
		for (int n = 0; n < nets; n++) sum = ADD(sum, e[n] = fexp(SUB(wasm_v128_load(logit[n] + k), hi)));
		for (int n = 0; n < nets; n++) wasm_v128_store(part[n] + k, wasm_f32x4_div(e[n], sum));
	}
	for (int n = 0; n < nets; n += 2) {        // duas faixas por transformada: uma na parte real, outra na imaginária
		const float *p = part[n], *q = n + 1 < nets ? part[n + 1] : 0;
		const V half = F4(.5f), scale = F4(1.f / 4096 / 1.5f);
		for (int k = 0; k < F0; k += 4) {          // conjugado: a mesma transformada serve para voltar
			V a = wasm_v128_load(re + k), b = wasm_v128_load(im + k), c = wasm_v128_load(re + F0 + k), d = wasm_v128_load(im + F0 + k), v = wasm_v128_load(p + k), w = wasm_v128_load(p + F0 + k);
			V x = MUL(ADD(MUL(a, v), MUL(c, w)), half), y = MUL(ADD(MUL(b, v), MUL(d, w)), half), r = F4(0), i = r;
			if (q) { v = wasm_v128_load(q + k); w = wasm_v128_load(q + F0 + k); r = MUL(ADD(MUL(a, v), MUL(c, w)), half); i = MUL(ADD(MUL(b, v), MUL(d, w)), half); }
			wasm_v128_store(one.re + k, ADD(x, i)); wasm_v128_store(one.im + k, SUB(r, y));
			V e = SUB(x, i), f = ADD(y, r);
			e = BACKWARD(e); f = BACKWARD(f);
			if (k) { wasm_v128_store(one.re + 2045 - k, e); wasm_v128_store(one.im + 2045 - k, f); }
			else for (int j = 1; j < 4; j++) { one.re[2048 - j] = ((float *) &e)[3 - j]; one.im[2048 - j] = ((float *) &f)[3 - j]; }
		}
		one.re[0] = one.im[0] = one.re[F0] = one.im[F0] = 0;
		Wave *z = fft(&one, &two, 2048, tab, tab + 4096);
		for (int i = 0; i < 2048; i += 4) {
			V w = MUL(SUB(half, MUL(half, wasm_i32x4_shuffle(wasm_v128_load(tab + i * 2), wasm_v128_load(tab + i * 2 + 4), 0, 2, 4, 6))), scale);
			wasm_v128_store(out[n] + i, ADD(wasm_v128_load(out[n] + i), MUL(wasm_v128_load(z->re + i), w)));
			if (q) wasm_v128_store(out[n + 1] + i, ADD(wasm_v128_load(out[n + 1] + i), MUL(wasm_v128_load(z->im + i), w)));
		}
	}
}
