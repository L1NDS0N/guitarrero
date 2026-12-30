// O mesmo separador de ouvido.c, em código nativo para o Android (#172): as mesmas redes e os mesmos pesos, com 8 números por vez.
// Com HALF (ARMv8.2, "asimdhp" em /proc/cpuinfo), os números entre uma camada e outra têm 16 bits, e as oito camadas do meio fazem as contas neles: metade da memória e o dobro de contas por instrução.
// As duas das pontas e as duas do fundo ficam em 32: nelas o arredondamento mudava notas. Sem HALF, tudo em 32, e o som sai o mesmo de ouvido.c.
// Quem reparte o trabalho entre os núcleos é Motor.java: aqui não há linhas de execução nem nada guardado fora do que ele entrega. Compila com tools/build_nativo.sh.
typedef unsigned char u8;
typedef signed char i8;
typedef short i16;
typedef unsigned short u16;
typedef unsigned u32;
typedef __SIZE_TYPE__ usize;
void *malloc(usize);
void free(void *);
#ifdef HALF
typedef _Float16 num;                        // o que se guarda entre as camadas
#else
typedef float num;
#endif
typedef num V __attribute__((ext_vector_type(8)));
typedef num V16 __attribute__((ext_vector_type(16)));
typedef num V32 __attribute__((ext_vector_type(32)));
typedef float F __attribute__((ext_vector_type(8)));
typedef float F16 __attribute__((ext_vector_type(16)));
typedef float F32 __attribute__((ext_vector_type(32)));
typedef float Q __attribute__((ext_vector_type(4)));
typedef int I __attribute__((ext_vector_type(8)));
typedef i8 B8 __attribute__((ext_vector_type(8)));
#define T0 512
#define F0 1024
#define SEG (2 * T0 * F0)
#define N 4096
#define HOP 1024
#define TILES 128                            // ladrilhos por vez
#define ROOM (256 * TILES * 36)
#define GAP 16                               // uma linha de memória rápida entre as 36 tabelas
#define PAD 48                               // folga dos dois lados de uma linha
#define TAIL (N / 2)                         // o que o trecho seguinte ainda soma
#define FINE 16384.f                         // degraus da faixa guardada, como em separa.js
#ifndef EXACT
#define EXACT 0x8c1                          // as camadas com contas em 32 bits: a primeira, as duas do fundo que crescem e a última
#endif
#define SOFT 256.f                           // a magnitude entra dividida por isto: em 16 bits, o atalho de Winograd passaria do teto

// O compilador pode chamar estas duas, e a biblioteca não puxa nenhuma outra
void *memset(void *p, int c, usize n) { u8 *d = p; while (n--) { *d++ = (u8) c; __asm__ volatile("" ::: "memory"); } return p; }
void *memcpy(void *restrict p, const void *restrict q, usize n) { u8 *d = p; const u8 *s = q; while (n--) { *d++ = *s++; __asm__ volatile("" ::: "memory"); } return p; }

#define LOOSE(type, name) typedef struct { type v; } __attribute__((packed, aligned(1))) name
LOOSE(V, Va); LOOSE(V16, Vb); LOOSE(V32, Vc); LOOSE(F, Fa); LOOSE(F32, Fc); LOOSE(Q, Qa); LOOSE(B8, Ba);
#define LD(type, p) (((const type *) (p))->v)
#define ST(type, p, x) (((type *) (p))->v = (x))
#define ld(p) LD(Va, p)
#define st(p, x) ST(Va, p, x)
#define S(x) ((V) (num) (x))
#define MIX __builtin_shufflevector
#define AS(type, x) __builtin_convertvector(x, type)

static inline F fexp(F x) {                  // e^x com erro relativo de 1e-6
	x = __builtin_elementwise_max(__builtin_elementwise_min(x, (F) 80.f), (F) -80.f);
	I n = AS(I, x * 1.44269504f + 1000.5f) - 1000;
	F f = AS(F, n), r = (x - f * .693359375f) + f * 2.12194440e-4f, p = (F) (1.f / 720);
	p = p * r + 1.f / 120; p = p * r + 1.f / 24; p = p * r + 1.f / 6; p = p * r + .5f; p = p * r + 1.f; p = p * r + 1.f;
	return p * (F) ((n + 127) << 23);
}
static inline F elu_f(F x) { return __builtin_elementwise_max(x, (F) 0.f) + (fexp(__builtin_elementwise_min(x, (F) 0.f)) - 1); }
#ifdef HALF
static inline V elu_h(V x) {
	typedef i16 H __attribute__((ext_vector_type(8)));
	V y = __builtin_elementwise_max(__builtin_elementwise_min(x, S(0)), S(-10));
	H n = AS(H, y * S(1.4427f) - S(.5f));
	V f = AS(V, n), r = (y - f * S(.69335938f)) + f * S(2.1219444e-4f), p = S(1.f / 120);
	p = p * r + S(1.f / 24); p = p * r + S(1.f / 6); p = p * r + S(.5f); p = p * r + S(1); p = p * r + S(1);
	V e = p * (V) ((n + (i16) 15) << (H) 10);
	return __builtin_elementwise_max(x, S(0)) + (e - S(1));
}
#define elu elu_h
#else
#define elu elu_f
#endif

/* ---------------------------------------------------------------- as redes */
typedef struct { int in, out, up; void *kern; int exact; float *scale, *bias, *mul, *add, most; } Layer;      // kern: os pesos, vezes most, já abertos nas 36 tabelas
typedef struct { Layer l[12]; float last[32], end[2]; void *own; } Net;
typedef struct { float re[N], im[N]; } Wave;
typedef struct {
	float *wide, *prod, *six, *odd;    // as tabelas do atalho, em 32 bits; nas camadas de 16 sobra metade
	num *c[6], *u, *v;                       // o que sai de cada camada: c, das que encolhem
	float last[T0 * F0];
	Wave one, two;
	float part[8][F0 * 2];
	float at[];
} Room;
static const int ch[6] = {16, 32, 64, 128, 256, 512};

// Os pontos do atalho são 0, raiz de 2 e meia raiz de 2, dos dois lados: com 1 e 2, como em ouvido.c, a conta em 16 bits perdia umas quatro vezes mais
#define RT 1.41421356f
static inline void spread(F g0, F g1, F g2, F *o) {      // três pesos -> seis números
	F e = g0 * (-2.f / 3) + g2 * (-1.f / 3), f = g1 * (RT / 3), h = g0 * (1.f / 6) + g2 * (1.f / 3), k = g1 * (RT / 6);
	o[0] = g0; o[1] = e - f; o[2] = e + f; o[3] = h + k; o[4] = h - k; o[5] = g2;
}

static inline void grow(const F *g, void *to, int at, int gap, int exact) {      // 3x3 -> 36 números, de oito filtros
	F m[18], o[6];
	for (int x = 0; x < 3; x++) { spread(g[x], g[3 + x], g[6 + x], o); for (int j = 0; j < 6; j++) m[j * 3 + x] = o[j]; }
	for (int j = 0; j < 6; j++) { spread(m[j * 3], m[j * 3 + 1], m[j * 3 + 2], o); for (int i = 0; i < 6; i++) if (exact) ST(Fa, (float *) to + at + (j * 6 + i) * gap, o[i]); else st((num *) to + at + (j * 6 + i) * gap, AS(V, o[i])); }
}
// Os pesos de uma camada, abertos nas 36 tabelas, em blocos de 8 linhas. Uma vez só: para cada trecho seria um terço do tempo.
// w ou whole: 8 filtros lado a lado e 25 posições, na camada que encolhe; na que cresce, 2 filtros, as quatro metades de cada um, 9 posições
static void weights(const Layer *l, const i8 *w, const float *whole, int rows, int cols, int gap) {
	int spots = l->up ? 9 : 25;
	for (int r = 0; r < rows; r += 8) {
		F by;
		for (int j = 0; j < 8; j++) { int o = l->up ? (r + j) / 4 : r + j; by[j] = o < l->out ? (l->scale ? l->scale[o] : 1) * l->most : 0; }
		for (int i = 0; i < l->in; i++) {
			usize at = ((usize) (r / 8) * l->in + i) * spots * 8;
			F k[25], g[9];
			if (w) for (int j = 0; j < spots; j++) k[j] = AS(F, LD(Ba, w + at + j * 8)) * by;
			else for (int j = 0; j < spots; j++) k[j] = LD(Fa, whole + at + j * 8) * by;
			if (l->up) { grow(k, l->kern, r * cols + i * 8, gap, l->exact); continue; }
			for (int p = 0; p < 4; p++) {
				for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) { int e = y * 2 - (p >> 1), f = x * 2 - (p & 1); g[y * 3 + x] = e < 0 || f < 0 ? (F) 0.f : k[e * 5 + f]; }
				grow(g, l->kern, r * cols + (i * 4 + p) * 8, gap, l->exact);
			}
		}
	}
}

#define LANE(v, i) MIX(v, v, i, i, i, i, i, i, i, i)
#define EACH(v, i) MIX(v, v, i, i + 4, i + 8, i + 12, i + 16, i + 20, i + 24, i + 28)
#define ZIP(a, b) MIX(a, b, 0, 8, 1, 9, 2, 10, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15)
#define ZIP2(a, b) MIX(a, b, 0, 16, 1, 17, 2, 18, 3, 19, 4, 20, 5, 21, 6, 22, 7, 23, 8, 24, 9, 25, 10, 26, 11, 27, 12, 28, 13, 29, 14, 30, 15, 31)
#define ROWS(DO) DO(0) DO(1) DO(2) DO(3) DO(4) DO(5) DO(6) DO(7)
#define NEW(i) X r##i = K(0);
#define SUM(i) r##i += x * LANE(w, i);
#define OUT(i) xs(c + i * step, more ? xd(c + i * step) + r##i : r##i);
#define NEW2(i) X r##i = K(0), q##i = K(0);
#define SUM2(i) r##i += x * LANE(w, i); q##i += y * LANE(w, i);
#define OUT2(i) xs(c + i * step, more ? xd(c + i * step) + r##i : r##i); xs(c + i * step + 8, more ? xd(c + i * step + 8) + q##i : q##i);
static const num none[F0];                   // uma linha só de zeros

// DEEP: canais por vez, para o painel caber na memória rápida
#define NAME(x) x##_f
#define REAL float
#define X F
#define X16 F16
#define X32 F32
#define Xa Fa
#define Xc Fc
#define DEEP 256
#include "camada.h"
#ifdef HALF
#undef NAME
#undef REAL
#undef X
#undef X16
#undef X32
#undef Xa
#undef Xc
#undef DEEP
#define NAME(x) x##_h
#define REAL num
#define X V
#define X16 V16
#define X32 V32
#define Xa Va
#define Xc Vc
#define DEEP 512
#define TWICE
#include "camada.h"
#define layer(m, l, ...) ((l)->exact ? layer_f : layer_h)(m, l, __VA_ARGS__)
#else
#define layer layer_f
#endif

void *room(void) {                           // a mesa de trabalho de um núcleo
	usize line = F0 + 2 * PAD, big = 2 * (ROOM + 36 * GAP) + 8 * line, size = 0;
	for (int i = 0; i < 6; i++) size += (usize) ch[i] * (T0 >> (i + 1)) * (F0 >> (i + 1));
	size += 16 * 256 * 512 + 32 * 128 * 256;
	Room *m = malloc(sizeof(Room) + big * sizeof(float) + size * sizeof(num));
	if (!m) return 0;
	float *t = m->at;
	m->wide = t; t += ROOM + 36 * GAP; m->prod = t; t += ROOM + 36 * GAP;
	m->six = t; t += 6 * line; m->odd = t; t += 2 * line;
	num *p = (num *) t;
	for (int i = 0; i < 6; i++) { m->c[i] = p; p += (usize) ch[i] * (T0 >> (i + 1)) * (F0 >> (i + 1)); }
	m->u = p; m->v = p + 16 * 256 * 512;
	return m;
}

// mag: a magnitude, 2 x T0 x F0, já dividida por SOFT; out: 2 x T0 x F0, antes de comparar as redes. Devolve 0 se alguma conta passou do teto
int run(Room *m, const Net *n, const num *mag, float *out) {
	const num *in = mag;
	num *u = m->u, *v = m->v;
	int h = T0, w = F0;
	for (int i = 0; i < 6; i++) {
		const Layer *l = &n->l[i];
		layer(m, l, in, l->in, 0, h, w, m->c[i], i ? 1 : SOFT, 0);
		h /= 2; w /= 2;
		if (i == 5) break;
		for (int o = 0; o < ch[i]; o++) {          // normalização e ELU só para a camada seguinte: o atalho leva o valor cru
			V k = S(l->mul[o]), s = S(l->add[o]);
			for (int j = o * h * w; j < (o + 1) * h * w; j += 8) st(u + j, elu(ld(m->c[i] + j) * k + s));
		}
		in = u;
	}
	layer(m, &n->l[6], m->c[5], 512, 0, h, w, u, 1, 0);
	for (int i = 1; i < 6; i++) {
		h *= 2; w *= 2;
		layer(m, &n->l[6 + i], m->c[5 - i], ch[5 - i], u, h, w, v, 1, i == 5 ? m->last : 0);
		num *z = u; u = v; v = z;
	}
	float sum = 0;                             // só para achar o que não é número
	for (int o = 0; o < 2; o++)
		for (int y = 0; y < T0; y++) {             // final: 4x4 com furos, 1 -> 2
			float *d = out + (o * T0 + y) * F0;
			for (int f = 0; f < F0; f++) d[f] = n->end[o];
			for (int k = 0; k < 16; k++) {
				int yy = y - 3 + (k >> 2) * 2, dx = (k & 3) * 2 - 3;
				if (yy < 0 || yy >= T0) continue;
				const float *s = m->last + yy * F0;
				float g = n->last[o * 16 + k];
				int a = dx < 0 ? -dx : 0, b = dx > 0 ? F0 - dx : F0;
				for (int f = a; f < b; f++) d[f] += g * s[f + dx];
			}
			for (int f = 0; f < F0; f++) sum += d[f] * 0;
		}
	return sum == 0;
}

/* ---------------------------------------------------------------- som <-> espectro: as contas de ouvido.c */
#define LQ(p) LD(Qa, p)
#define SQ(p, x) ST(Qa, p, x)
#define PUT(at, r, i) do { SQ(y->re + (at), r); SQ(y->im + (at), i); } while (0)
static inline void turn(Q *q) {
	Q a = MIX(q[0], q[1], 0, 4, 1, 5), b = MIX(q[2], q[3], 0, 4, 1, 5), c = MIX(q[0], q[1], 2, 6, 3, 7), d = MIX(q[2], q[3], 2, 6, 3, 7);
	q[0] = MIX(a, b, 0, 1, 4, 5); q[1] = MIX(a, b, 2, 3, 6, 7); q[2] = MIX(c, d, 0, 1, 4, 5); q[3] = MIX(c, d, 2, 3, 6, 7);
}
static Wave *fft(Wave *x, Wave *y, int n, const float *co, const float *si) {
	for (int s = 1; n > 1; ) {
		if (n == 2) {
			for (int q = 0; q < s; q += 4) {
				Q a = LQ(x->re + q), b = LQ(x->im + q), c = LQ(x->re + s + q), d = LQ(x->im + s + q);
				PUT(q, a + c, b + d); PUT(s + q, a - c, b - d);
			}
			return y;
		}
		int m = n / 4, by = 4096 / n;
		for (int p = 0; p < m; p += s == 1 ? 4 : 1) {
			Q c[4], d[4];                          // giros de p, 2p e 3p
			for (int j = 1; j < 4; j++) {
				int k = p * j * by, e = j * by;
				c[j] = s == 1 ? (Q) {co[k], co[k + e], co[k + e * 2], co[k + e * 3]} : (Q) co[k];
				d[j] = s == 1 ? (Q) {si[k], si[k + e], si[k + e * 2], si[k + e * 3]} : (Q) si[k];
			}
			for (int q = 0; q < s; q += 4) {
				const float *re = x->re + s * p + q, *im = x->im + s * p + q;
				int k = s * m;
				Q ar = LQ(re), ai = LQ(im), br = LQ(re + k), bi = LQ(im + k), cr = LQ(re + k * 2), ci = LQ(im + k * 2), dr = LQ(re + k * 3), di = LQ(im + k * 3);
				Q er = ar + cr, ei = ai + ci, fr = ar - cr, fi = ai - ci, gr = br + dr, gi = bi + di, hr = br - dr, hi = bi - di;
				Q r[4] = {er + gr, fr + hi, er - gr, fr - hi}, i[4] = {ei + gi, fi - hr, ei - gi, fi + hr};
				for (int j = 1; j < 4; j++) { Q t = r[j] * c[j] + i[j] * d[j]; i[j] = i[j] * c[j] - r[j] * d[j]; r[j] = t; }
				if (s == 1) { turn(r); turn(i); for (int j = 0; j < 4; j++) PUT(p * 4 + j * 4, r[j], i[j]); }
				else for (int j = 0; j < 4; j++) PUT(s * (p * 4 + j) + q, r[j], i[j]);
			}
		}
		Wave *z = x; x = y; y = z;
		n = m; s *= 4;
	}
	return x;
}
#define BACKWARD(v) MIX(v, v, 3, 2, 1, 0)

typedef struct { int n, nets, frames, count; float gain, tab[N * 2], tail[8][TAIL]; i16 pcm[]; } Song;      // pcm: esquerda e direita intercaladas; a amostra vale pcm * gain

// O quadro t, que começa uma janela antes do som -> espectro dos dois canais (re, im: 2 x F0)
static void ahead(Room *m, const Song *g, int t, float *re, float *im) {
	int at = t * HOP - N;
	const float *tab = g->tab;
	for (int i = 0; i < N; i++) {
		int k = at + i;
		float w = (.5f - .5f * tab[i]) * g->gain;
		if (k >= 0 && k < g->n) { m->one.re[i] = g->pcm[2 * k] * w; m->one.im[i] = g->pcm[2 * k + 1] * w; } else m->one.re[i] = m->one.im[i] = 0;
	}
	Wave *z = fft(&m->one, &m->two, N, tab, tab + N);
	for (int k = 0; k < F0; k++) {
		int o = (N - k) & (N - 1);
		float a = z->re[k], b = z->im[k], c = z->re[o], d = z->im[o];
		re[k] = (a + c) * .5f; im[k] = (b - d) * .5f; re[F0 + k] = (b + d) * .5f; im[F0 + k] = (c - a) * .5f;
	}
}
/** Magnitude do trecho s, para as redes. */
void piece(Room *m, const Song *g, int s, num *mag) {
	float re[F0 * 2], im[F0 * 2];
	for (int t = 0; t < T0; t++) {
		num *d[2] = {mag + t * F0, mag + (T0 + t) * F0};
		if (s * T0 + t >= g->frames) { for (int k = 0; k < F0; k++) d[0][k] = d[1][k] = 0; continue; }
		ahead(m, g, s * T0 + t, re, im);
		for (int c = 0; c < 2; c++) for (int k = 0; k < F0; k += 8) {
			F x = LD(Fa, re + c * F0 + k), y = LD(Fa, im + c * F0 + k);
			st(d[c] + k, AS(V, __builtin_elementwise_sqrt(x * x + y * y) * (1 / SOFT)));
		}
	}
}
#define OWN (T0 * HOP / 2 + TAIL)            // amostras (22050 Hz) em que um trecho mexe, a partir de uma janela antes dele
/** Reparte o trecho s conforme as redes (logit) e o devolve ao som, em own: uma faixa de OWN amostras por rede. */
void give(Room *m, const Song *g, int s, float *const *logit, float *own) {
	float re[F0 * 2], im[F0 * 2];
	const float *tab = g->tab;
	int nets = g->nets;
	for (int i = 0; i < nets * OWN; i += 4) SQ(own + i, (Q) 0.f);
	for (int t = 0; t < T0 && s * T0 + t < g->frames; t++) {
		ahead(m, g, s * T0 + t, re, im);
		for (int k = 0; k < F0 * 2; k += 8) {
			int at = (k < F0 ? t : T0 + t - 1) * F0 + k;       // o segundo canal começa em T0
			F hi, sum = (F) 0.f, e[8];
			for (int n = 0; n < nets; n++) { e[n] = LD(Fa, logit[n] + at); hi = n ? __builtin_elementwise_max(hi, e[n]) : e[n]; }
			for (int n = 0; n < nets; n++) sum += e[n] = fexp(e[n] - hi);
			for (int n = 0; n < nets; n++) ST(Fa, m->part[n] + k, e[n] / sum);
		}
		for (int n = 0; n < nets; n += 2) {        // duas faixas por transformada: uma na parte real, outra na imaginária
			const float *p = m->part[n], *q = n + 1 < nets ? m->part[n + 1] : 0;
			Wave *o = &m->one;
			for (int k = 1; k < F0; k++) {             // conjugado: a mesma transformada serve para voltar
				float x = (re[k] * p[k] + re[F0 + k] * p[F0 + k]) * .5f, y = (im[k] * p[k] + im[F0 + k] * p[F0 + k]) * .5f, r = 0, i = 0;
				if (q) { r = (re[k] * q[k] + re[F0 + k] * q[F0 + k]) * .5f; i = (im[k] * q[k] + im[F0 + k] * q[F0 + k]) * .5f; }
				o->re[k] = x + i; o->im[k] = r - y; o->re[2048 - k] = x - i; o->im[2048 - k] = y + r;
			}
			o->re[0] = o->im[0] = o->re[F0] = o->im[F0] = 0;
			Wave *z = fft(o, &m->two, 2048, tab, tab + N);
			float *a = own + n * OWN + t * (HOP / 2), *b = a + OWN;
			for (int i = 0; i < 2048; i++) {
				float w = (.5f - .5f * tab[i * 2]) * (1.f / 4096 / 1.5f);
				a[i] += z->re[i] * w;
				if (q) b[i] += z->im[i] * w;
			}
		}
	}
}
static int start(int s) { return (s * T0 * HOP - N) / 2; }
/** Quantas amostras de cada faixa vão no trecho s, como em pack (separa.js). */
int length(const Song *g, int s) { int end = start(s + 1) + TAIL, all = g->n >> 1; if (s + 1 >= g->count || end > all) end = all; return end - (s ? start(s) : 0); }
/** Junta a ponta do trecho anterior e escreve o trecho pronto em out (nets x length, 16 bits). Na ordem, um depois do outro. */
void pack(Song *g, int s, const float *own, i16 *out) {
	int n = length(g, s), skip = s ? 0 : TAIL;
	for (int i = 0; i < g->nets; i++) {
		const float *a = own + i * OWN + skip;
		for (int k = 0; k < n; k++) {
			float v = k + skip < OWN ? a[k] : 0;
			if (s && k < TAIL) v += g->tail[i][k];
			v = v * FINE + 32768.5f;
			out[i * n + k] = (i16) ((v < 0 ? 0 : v > 65535 ? 65535 : (int) v) - 32768);
		}
		for (int k = 0; k < TAIL; k++) g->tail[i][k] = own[i * OWN + T0 * HOP / 2 + k];
	}
}
/** A ponta de um trecho que já estava pronto, para continuar do seguinte. */
void resume(Song *g, const i16 *out, int n) { for (int i = 0; i < g->nets; i++) for (int k = 0; k < TAIL; k++) g->tail[i][k] = out[(i + 1) * n - TAIL + k] / FINE; }

/** n: amostras por canal; tab: cosseno e seno de uma volta em 4096 partes. */
Song *song(int n, int nets, const float *tab) {
	Song *g = malloc(sizeof(Song) + (usize) n * 4);
	if (!g) return 0;
	g->n = n; g->nets = nets; g->frames = (n + N) / HOP + 1; g->count = (g->frames + T0 - 1) / T0; g->gain = 1.f / 32768;
	for (int i = 0; i < N * 2; i++) g->tab[i] = tab[i];
	for (int i = 0; i < nets; i++) for (int k = 0; k < TAIL; k++) g->tail[i][k] = 0;
	return g;
}

/* ---------------------------------------------------------------- o arquivo de uma rede, como em unpack (separa.js) */
static float half(u16 h) {
	u32 s = (u32) (h & 0x8000) << 16, e = h >> 10 & 31, m = h & 1023;
	union { u32 u; float f; } v;
	if (!e) { v.f = m * 5.9604645e-8f; v.u |= s; return v.f; }
	v.u = s | (e + 112) << 23 | m << 13;
	return v.f;
}
static u32 two(const u8 *p) { return p[0] | p[1] << 8; }
static float real(const u8 *p) { union { u32 u; float f; } v = {p[0] | p[1] << 8 | p[2] << 16 | (u32) p[3] << 24}; return v.f; }
Net *shut(Net *n) { if (n) { for (int i = 0; i < 12; i++) { free(n->l[i].kern); } free(n->own); free(n); } return 0; }
Net *net(const u8 *f, int size) {
	const u8 *p = f + 4, *end = f + size;
	Net *n = malloc(sizeof(Net));
	float *own = malloc(4 * 2048 * sizeof(float)), *to = own;
	if (n) for (u32 i = 0; i < sizeof(Net); i++) ((volatile u8 *) n)[i] = 0;
	if (!n || !own || size < 8 || f[0] != 'O' || f[1] != 'U' || f[2] != 'V' || f[3] != '1') { free(n); free(own); return 0; }
	n->own = own;
	for (int i = 0; i < 13; i++) {
		if (end - p < 8) return shut(n);
		int in = two(p), out = two(p + 2), ks = two(p + 4), bits = two(p + 6), last = i == 12;
		static const short IN[13] = {2, 16, 32, 64, 128, 256, 512, 512, 256, 128, 64, 32, 1}, TO[13] = {16, 32, 64, 128, 256, 512, 256, 128, 64, 32, 16, 1, 2};
		// na ordem do arquivo a camada final vem depois das que encolhem
		int k = i < 6 ? i : i == 6 ? 12 : i - 1;
		last = k == 12;
		long count = (long) in * out * ks, bytes = (count * bits + 7) / 8;
		if (in != IN[k] || out != TO[k] || ks != (last ? 16 : 25) || bits < 2 || bits > 16 || (bits > 8 && bits < 16) || end - p < 8 + out * (bits < 16 ? 16 : 12) + bytes) return shut(n);
		p += 8;
		float *v[4] = {0};                         // bias, mul, add, scale
		for (int j = 0; j < (bits < 16 ? 4 : 3); j++) { v[j] = to; to += out; for (int o = 0; o < out; o++, p += 4) v[j][o] = real(p); }
		Layer *l = &n->l[last ? 0 : k];
		int up = k > 5, rows = ((up ? out * 4 : out) + 7) & ~7, cols = up ? in : in * 4;
		i8 *w = 0;
		float *whole = 0;
		if (!last) {
			usize room = (usize) rows * in * (up ? 9 : 25);
			int exact = EXACT >> k & 1;
			*l = (Layer) {in, out, up, malloc(36 * ((usize) rows * cols + GAP) * (exact ? sizeof(float) : sizeof(num))), exact, v[3], v[0], v[1], v[2], 1};
			if (bits < 16) w = malloc(room); else whole = malloc(room * sizeof(float));
			if (!l->kern || (!w && !whole)) { free(w); free(whole); return shut(n); }
			for (usize j = 0; j < room; j++) if (w) w[j] = 0; else whole[j] = 0;
		}
		int mid = (1 << (bits - 1)) - 1, mask = (1 << bits) - 1;
		u32 acc = 0, have = 0;
		float most = 0;
		const u8 *q = p;
		for (int o = 0; o < out; o++) for (int c = 0; c < in; c++) for (int j = 0; j < ks; j++) {
			int raw = 0;
			float x;
			if (bits < 16) { if ((int) have < bits) { acc |= (u32) *q++ << have; have += 8; } raw = (int) (acc & mask) - mid; acc >>= bits; have -= bits; x = raw * v[3][o]; }
			else { x = half((u16) two(q)); q += 2; }
			if (last) { n->last[o * 16 + j] = x; continue; }
			float big = x < 0 ? -x : x;
			if (big > most) most = big;
			usize at;
			if (!l->up) at = ((usize) (o / 8) * in + c) * 200 + j * 8 + o % 8;
			else {                                     // a posição (linha, coluna) do filtro, em qual metade e em que lugar do 3x3 ela cai
				int e = j / 5, g = j % 5, a = e & 1 ? 0 : 1, b = g & 1 ? 0 : 1, y = (3 + a - e) / 2, z = (3 + b - g) / 2;
				at = ((usize) (o / 2) * in + c) * 72 + (y * 3 + z) * 8 + (o % 2) * 4 + a * 2 + b;
			}
			if (w) w[at] = (i8) raw; else whole[at] = x;
		}
		if (last) for (int o = 0; o < 2; o++) n->end[o] = v[0][o];
		else {                                     // potência de dois: não muda conta nenhuma, só a afasta do chão e do teto dos 16 bits
			while (most * l->most > .25f) l->most /= 2;
			while (most > 0 && most * l->most <= .125f) l->most *= 2;
			weights(l, w, whole, rows, cols, rows * cols + GAP);
		}
		free(w); free(whole);
		p += bytes + (4 - bytes % 4) % 4;
	}
	return n;
}
