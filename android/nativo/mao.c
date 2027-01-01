// A ponte entre Olho.java e o leitor de mãos nativo (shared/mao/nativo.c). Os endereços andam pelo Java como long.
typedef unsigned char u8;
typedef unsigned short u16;
typedef unsigned u32;
typedef __SIZE_TYPE__ usize;
void *malloc(usize);
void free(void *);
#define R8(n) (((n) + 7) & ~7)
#define STEP 21                              // números por passo do programa
#define NONE 2048                            // zeros, para o que cai fora da imagem
#define LINE (28 * 1024)
#define ROOM (NONE + LINE + 5 * LINE)        // a mesa de um leitor: zeros, a linha filtrada e as cinco linhas abertas
#define CAT(a, b) a##b
#define CAT2(a, b) CAT(a, b)
#define NAME(x) CAT2(x, KIND)
/** O que sobra de cada lado para a saída ter o tamanho certo: a metade menor vem antes. */
static int before(int size, int k, int s) { int o = (size + s - 1) / s, p = (o - 1) * s + k - size; return p > 0 ? p / 2 : 0; }
static float real(int bits) { union { int i; float f; } v = {bits}; return v.f; }

// O ARM de 32 bits não tem estas instruções prontas, e chamaria o sistema número por número
#ifdef __arm__
#define TOP(a, b) ({ __auto_type A = (a); __auto_type B = (b); A > B ? A : B; })
#define LOW(a, b) ({ __auto_type A = (a); __auto_type B = (b); A < B ? A : B; })
int __aeabi_idiv(int a, int b) { return (double) a / b; }      // dividir inteiros, que lá também é conta do compilador
long long __aeabi_idivmod(int a, int b) { int q = (double) a / b; return (u32) q | (long long) (a - q * b) << 32; }
static inline long long whole(float v) { int k = v / 65536; return (long long) k * 65536 + (int) (v - k * 65536.f); }
#else
#define TOP __builtin_elementwise_max
#define LOW __builtin_elementwise_min
#define whole(v) ((long long) (v))
#endif

#ifdef __aarch64__
#define MANY 6
#pragma clang attribute push(__attribute__((target("fullfp16"))), apply_to = function)
#define T _Float16
#define KIND 16
#define WIDE 2
#include "../../shared/mao/nativo.c"
#undef T
#undef KIND
#undef WIDE
#pragma clang attribute pop
unsigned long getauxval(unsigned long);
static int half(void) { return (getauxval(16) >> 9 & 3) == 3; }      // o processador faz contas de 16 bits, soltas e em grupo
#elif defined(__arm__)
#define MANY 3                               // são 16 registradores, e não 32
#else
#define MANY 4
#endif
#define T float
#define KIND 32
#define WIDE 1
#include "../../shared/mao/nativo.c"

typedef const struct Table *Env;             // da tabela do JNI, só o que se usa, pela posição que a especificação lhe dá
struct Table { void *a[171]; int (*size)(Env *, void *); void *b[50]; void *(*hold)(Env *, void *, u8 *); void (*drop)(Env *, void *, void *, int); void *c[6]; u8 *(*direct)(Env *, void *); };
_Static_assert(__builtin_offsetof(struct Table, hold) == 222 * sizeof(void *), "GetPrimitiveArrayCritical");
_Static_assert(__builtin_offsetof(struct Table, direct) == 230 * sizeof(void *), "GetDirectBufferAddress");
#define JAVA(type, name) __attribute__((visibility("default"))) type Java_br_guitarrero_Olho_##name
#define PTR(x) ((void *) (usize) (x))
#define KEEP 2                               // JNI_ABORT: nada mudou, não precisa copiar de volta

/** Bytes de cada número: 2 se o processador tem as contas de 16 bits; most diz até quanto se quer. */
JAVA(int, width)(Env *e, void *c, int most) {
#ifdef __aarch64__
	if (most == 2 && half()) return 2;
#endif
	return 4;
}
JAVA(long long, desk)(Env *e, void *c, int n, int width) {      // a mesa e, depois dela, n números para a rede
	usize all = (usize) (ROOM + n) * width;
	u8 *p = malloc(all);
	if (p) for (usize i = 0; i < all; i++) p[i] = 0;
	return (usize) p;
}
JAVA(int, room)(Env *e, void *c) { return ROOM; }
/** Os pesos vêm em meia precisão. */
JAVA(long long, weights)(Env *e, void *c, void *file, int from, int width) {
	int n = ((*e)->size(e, file) - from) / 2;
	void *to = malloc((usize) n * width + 32);
	u8 *raw = to ? (*e)->hold(e, file, 0) : 0;
	if (!raw) { free(to); return 0; }
	const u8 *s = raw + from;
	for (int i = 0; i < n; i++, s += 2) {
		u32 h = s[0] | s[1] << 8, sign = (h & 0x8000) << 16, x = h >> 10 & 31, m = h & 1023;
		if (width == 2) { ((u16 *) to)[i] = h; continue; }
		union { u32 u; float f; } v;
		if (!x) { v.f = m * 5.9604645e-8f; v.u |= sign; } else v.u = sign | (x + 112) << 23 | m << 13;
		((float *) to)[i] = v.f;
	}
	(*e)->drop(e, file, raw, KEEP);
	return (usize) to;
}
JAVA(void, run)(Env *e, void *c, long long desk, void *steps, int width) {
	int n = (*e)->size(e, steps);
	long long *p = (*e)->hold(e, steps, 0), own[STEP * 80];
	if (!p) return;
	if (n > STEP * 80) n = 0;
	for (int i = 0; i < n; i++) own[i] = p[i];
	(*e)->drop(e, steps, p, KEEP);            // solto antes das contas: com ele preso, a faxina do Java pararia
#ifdef __aarch64__
	if (width == 2) { run16(PTR(desk), own, n); return; }
#endif
	run32(PTR(desk), own, n);
}
JAVA(unsigned char, crop)(Env *e, void *c, void *y, void *u, void *v, int w, int h, int stride, int us, int gap, void *turn, int size, unsigned char round, long long out, int width) {
	u8 *a = (*e)->direct(e, y), *b = (*e)->direct(e, u), *d = (*e)->direct(e, v);
	float *p = (*e)->hold(e, turn, 0), q[6];
	if (!p) return 0;
	for (int i = 0; i < 6; i++) q[i] = p[i];
	(*e)->drop(e, turn, p, KEEP);
	if (!a || !b || !d) return 0;
#ifdef __aarch64__
	if (width == 2) { crop16(a, w, h, stride, b, d, us, gap, q, size, round, PTR(out)); soft16(PTR(out), size); soft16(PTR(out), size); return 1; }
#endif
	crop32(a, w, h, stride, b, d, us, gap, q, size, round, PTR(out)); soft32(PTR(out), size); soft32(PTR(out), size);
	return 1;
}
#ifdef __aarch64__
__attribute__((target("fullfp16"))) static float wide(_Float16 x) { return x; }
#endif
JAVA(void, read)(Env *e, void *c, long long from, void *to, int n, int width) {
	float *o = (*e)->hold(e, to, 0);
	if (!o) return;
	if (n > (*e)->size(e, to)) n = 0;
	for (int i = 0; i < n; i++)
#ifdef __aarch64__
		if (width == 2) o[i] = wide(((_Float16 *) PTR(from))[i]); else
#endif
		o[i] = ((float *) PTR(from))[i];
	(*e)->drop(e, to, o, 0);
}
/** A imagem pequena para a tela, já de pé, no espelho e na proporção de W por H; dim, de 0 a 256, é a luz. */
JAVA(unsigned char, thumb)(Env *e, void *c, void *y, void *u, void *v, int w, int h, int stride, int us, int gap, int turn, void *to, int W, int H, int dim) {
	u8 *a = (*e)->direct(e, y), *b = (*e)->direct(e, u), *d = (*e)->direct(e, v);
	if (!a || !b || !d || (*e)->size(e, to) < W * H) return 0;
	u32 *o = (*e)->hold(e, to, 0);
	if (!o) return 0;
	int side = turn % 180 != 0, sw = side ? h : w, sh = side ? w : h;      // em pé
	float k = (float) sw / W < (float) sh / H ? (float) sw / W : (float) sh / H, x0 = (sw - W * k) / 2, y0 = (sh - H * k) / 2;
	for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
		int X = x0 + (W - 1 - i + .5f) * k, Y = y0 + (j + .5f) * k, x = turn == 90 ? Y : turn == 180 ? w - 1 - X : turn == 270 ? w - 1 - Y : X, z = turn == 90 ? h - 1 - X : turn == 180 ? h - 1 - Y : turn == 270 ? X : Y;
		x = x < 0 ? 0 : x > w - 1 ? w - 1 : x; z = z < 0 ? 0 : z > h - 1 ? h - 1 : z;
		int at = (z >> 1) * us + (x >> 1) * gap, l = (a[z * stride + x] - 16) * 298, cu = b[at] - 128, cv = d[at] - 128, r[3] = {l + 409 * cv, l - 100 * cu - 208 * cv, l + 516 * cu};
		for (int n = 0; n < 3; n++) r[n] = ((r[n] < 0 ? 0 : r[n] > 255 << 8 ? 255 << 8 : r[n]) >> 8) * dim >> 8;
		o[j * W + i] = 0xff000000u | r[0] << 16 | r[1] << 8 | r[2];
	}
	(*e)->drop(e, to, o, 0);
	return 1;
}
JAVA(void, free)(Env *e, void *c, long long p) { free(PTR(p)); }
