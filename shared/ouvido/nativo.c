// O mesmo separador de ouvido.c, em código nativo para o Android (#172): as mesmas redes e os mesmos pesos, com 8 números por vez.
// Quem reparte o trabalho entre os núcleos é Motor.java: um lote de trechos passa junto por cada rede, em fases, e cada fase em pedaços que qualquer núcleo faz (phase e chunk). Aqui não há linhas de execução. 
// Quem o chama do Java é android/nativo/motor.c; compila com tools/build_nativo.sh. Fora malloc e free, não pede nada ao sistema.
typedef unsigned char u8;
typedef signed char i8;
typedef short i16;
typedef unsigned short u16;
typedef unsigned u32;
typedef __SIZE_TYPE__ usize;
void *malloc(usize);
void free(void *);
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
#define TILES 32                             // ladrilhos por vez, ou uma fileira inteira
#define SIDE (36 * (1024 * 8 + GAP))         // o maior conjunto de 36 tabelas na mesa de um núcleo
#define DEEP 256                             // canais por vez: o painel cabe na memória rápida
#define MANY 8                               // trechos por lote, no máximo
#define BLOCKS 8                             // pedaços de um trecho, nas contas de som
#define GAP 16                               // uma linha de memória rápida entre as 36 tabelas
#define PAD 48                               // folga dos dois lados de uma linha
#define TAIL (N / 2)                         // o que o trecho seguinte ainda soma
#define FINE 16384.f                         // degraus da faixa guardada, como em separa.js

#define LOOSE(type, name) typedef struct { type v; } __attribute__((packed, aligned(1))) name
LOOSE(F, Fa); LOOSE(F16, Fb); LOOSE(F32, Fc); LOOSE(Q, Qa); LOOSE(B8, Ba);
#define LD(type, p) (((const type *) (p))->v)
#define ST(type, p, x) (((type *) (p))->v = (x))
#define ld(p) LD(Fa, p)
#define st(p, x) ST(Fa, p, x)
#define S(x) ((F) (float) (x))
#define MIX __builtin_shufflevector
#define AS(type, x) __builtin_convertvector(x, type)

static inline F fexp(F x) {                  // e^x com erro relativo de 1e-6
	x = __builtin_elementwise_max(__builtin_elementwise_min(x, (F) 80.f), (F) -80.f);
	I n = AS(I, x * 1.44269504f + 1000.5f) - 1000;
	F f = AS(F, n), r = (x - f * .693359375f) + f * 2.12194440e-4f, p = (F) (1.f / 720);
	p = p * r + 1.f / 120; p = p * r + 1.f / 24; p = p * r + 1.f / 6; p = p * r + .5f; p = p * r + 1.f; p = p * r + 1.f;
	return p * (F) ((n + 127) << 23);
}
static inline F elu(F x) { return __builtin_elementwise_max(x, S(0)) + (fexp(__builtin_elementwise_min(x, S(0))) - 1); }

/* ---------------------------------------------------------------- as redes */
typedef struct { int in, out, up; i8 *w; float *whole, *scale, *bias, *mul, *add; } Layer;      // w: 8 bits, com escala por saída; whole: os que vieram em meia precisão. Na ordem em que o atalho os lê: 8 filtros lado a lado e 25 posições, na camada que encolhe; 2 filtros, as quatro metades de cada um e 9 posições, na que cresce
typedef struct { Layer l[12]; float last[32], end[2]; void *own; } Net;
typedef struct { float re[N], im[N]; } Wave;
typedef struct { float *wide, *prod, *six, *odd; Wave one, two; float part[8][F0 * 2], at[]; } Desk;      // a mesa de um núcleo
static const int ch[6] = {16, 32, 64, 128, 256, 512};

// Os pontos do atalho são 0, raiz de 2 e meia raiz de 2, dos dois lados: arredonda menos que com 1 e 2, como em ouvido.c
#define RT 1.41421356f
static inline void spread(F g0, F g1, F g2, F *o) {      // três pesos -> seis números
	F e = g0 * (-2.f / 3) + g2 * (-1.f / 3), f = g1 * (RT / 3), h = g0 * (1.f / 6) + g2 * (1.f / 3), k = g1 * (RT / 6);
	o[0] = g0; o[1] = e - f; o[2] = e + f; o[3] = h + k; o[4] = h - k; o[5] = g2;
}

static inline void grow(const F *g, float *to, int gap) {      // 3x3 -> 36 números, de oito filtros
	F m[18], o[6];
	for (int x = 0; x < 3; x++) { spread(g[x], g[3 + x], g[6 + x], o); for (int j = 0; j < 6; j++) m[j * 3 + x] = o[j]; }
	for (int j = 0; j < 6; j++) { spread(m[j * 3], m[j * 3 + 1], m[j * 3 + 2], o); for (int i = 0; i < 6; i++) st(to + (j * 6 + i) * gap, o[i]); }
}
// Abre os pesos das oito linhas a partir de r nas 36 tabelas de "to"
static void weights(const Layer *l, int r, float *to, int gap) {
	int spots = l->up ? 9 : 25;
	F by;
	for (int j = 0; j < 8; j++) { int o = l->up ? (r + j) / 4 : r + j; by[j] = l->scale && o < l->out ? l->scale[o] : 1; }
	for (int i = 0; i < l->in; i++) {
		usize from = ((usize) (r / 8) * l->in + i) * spots * 8;
		F k[25], g[9];
		if (l->w) for (int j = 0; j < spots; j++) k[j] = AS(F, LD(Ba, l->w + from + j * 8)) * by;
		else for (int j = 0; j < spots; j++) k[j] = LD(Fa, l->whole + from + j * 8) * by;
		if (l->up) { grow(k, to + i * 8, gap); continue; }
		for (int p = 0; p < 4; p++) {
			for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) { int e = y * 2 - (p >> 1), f = x * 2 - (p & 1); g[y * 3 + x] = e < 0 || f < 0 ? (F) 0.f : k[e * 5 + f]; }
			grow(g, to + (i * 4 + p) * 8, gap);
		}
	}
}

#define LANE(v, i) MIX(v, v, i, i, i, i, i, i, i, i)
#define EACH(v, i) MIX(v, v, i, i + 4, i + 8, i + 12, i + 16, i + 20, i + 24, i + 28)
#define ZIP(a, b) MIX(a, b, 0, 8, 1, 9, 2, 10, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15)
#define ZIP2(a, b) MIX(a, b, 0, 16, 1, 17, 2, 18, 3, 19, 4, 20, 5, 21, 6, 22, 7, 23, 8, 24, 9, 25, 10, 26, 11, 27, 12, 28, 13, 29, 14, 30, 15, 31)
#define ROWS(DO) DO(0) DO(1) DO(2) DO(3) DO(4) DO(5) DO(6) DO(7)
#define NEW(i) F r##i = S(0);
#define SUM(i) r##i += x * LANE(w, i);
#define OUT(i) st(c + i * step, more ? ld(c + i * step) + r##i : r##i);
static const float none[F0];                   // uma linha só de zeros

static inline void into(F s0, F s1, F s2, F s3, F s4, F s5, F *o) {      // seis amostras -> seis números
	F a = s4 - s2 * S(2), b = s1 * S(RT) - s3 * S(RT / 2), c = s4 - s2 * S(.5f), d = s1 * S(RT / 2) - s3 * S(RT);
	o[0] = (s0 - s2 * S(2.5f)) + s4;
	o[1] = a - b; o[2] = a + b; o[3] = c - d; o[4] = c + d;
	o[5] = (s1 - s3 * S(2.5f)) + s5;
}
static inline void from(F p0, F p1, F p2, F p3, F p4, F p5, F *o) {      // seis números -> quatro saídas
	F a = p1 + p2, b = p1 - p2, c = p3 + p4, d = p3 - p4;
	o[0] = (p0 + a) + c; o[1] = b * S(RT / 2) + d * S(RT); o[2] = a * S(.5f) + c * S(2); o[3] = (b * S(RT / 4) + d * S(RT * 2)) + p5;
}

// Uma fileira de ladrilhos de um canal: rows são as seis linhas (0: fora da imagem), w a largura. halves: colunas ímpares vão para "to", e pares, para o canal seguinte
static void tiles(Desk *m, const float *const *rows, int w, int halves, float *to, int gap, int cols) {
	int W = halves ? w / 2 : w, tw = W / 4;
	float *six = m->six, *odd = m->odd;
	const float *r[6];
	for (int j = 0; j < 6; j++) r[j] = rows[j] ? rows[j] : none;      // uma linha só de zeros
	for (int x = 0; x < w; x += 8) {
		F o[6];
		into(ld(r[0] + x), ld(r[1] + x), ld(r[2] + x), ld(r[3] + x), ld(r[4] + x), ld(r[5] + x), o);
		for (int j = 0; j < 6; j++) st(six + j * (F0 + 2 * PAD) + PAD + x, o[j]);
	}
	for (int j = 0; j < 6; j++) {
		float *line = six + j * (F0 + 2 * PAD) + PAD;
		for (int x = 0; x < PAD; x += 8) { st(line + w + x, S(0)); st(line - PAD + x, S(0)); }
		if (halves) for (int x = -8; x < W; x += 8) {
			F a = ld(line + 2 * x), b = ld(line + 2 * x + 8);
			st(odd + PAD + x, MIX(a, b, 1, 3, 5, 7, 9, 11, 13, 15)); st(odd + (F0 + 2 * PAD) + PAD + x, MIX(a, b, 0, 2, 4, 6, 8, 10, 12, 14));
		}
		for (int half = 0; half <= halves; half++) {
			float *s = halves ? odd + half * (F0 + 2 * PAD) + PAD : line;
			if (halves) for (int x = 0; x < PAD; x += 8) st(s + W + x, S(0));
			for (int t = 0; t < tw; t += 8) {
				F32 a = LD(Fc, s + 4 * t - 1), b = LD(Fc, s + 4 * t + 3);
				F o[6];
				into(EACH(a, 0), EACH(a, 1), EACH(a, 2), EACH(a, 3), EACH(b, 0), EACH(b, 1), o);
				float *d = to + half * 8 + t * cols;
				if (tw < 8) for (int i = 0; i < 6; i++) for (int k = 0; k < 4; k++) d[(j * 6 + i) * gap + k] = o[i][k];
				else for (int i = 0; i < 6; i++) st(d + (j * 6 + i) * gap, o[i]);
			}
		}
	}
}

// c (8 linhas, "step" entre elas) = a (k x 8) . b (k x 8); more: soma ao que já está lá
static void kernel(int k, const float *a, const float *b, float *c, int step, int more) {
#if defined __x86_64__ || defined __i386__ || defined __arm__      // só 16 registradores: quatro linhas por vez
	for (int half = 0; half < 8; half += 4) {
		F r0 = S(0), r1 = r0, r2 = r0, r3 = r0;
		const float *p = a + half;
		const float *q = b;
		for (int i = k; i; i--, p += 8, q += 8) { F x = ld(q); r0 += x * S(p[0]); r1 += x * S(p[1]); r2 += x * S(p[2]); r3 += x * S(p[3]); }
		F r[4] = {r0, r1, r2, r3};
		for (int i = 0; i < 4; i++, c += step) st(c, more ? ld(c) + r[i] : r[i]);
	}
#else
	ROWS(NEW)
	for (; k; k--, a += 8, b += 8) { F w = ld(a), x = ld(b); ROWS(SUM) }
	ROWS(OUT)
#endif
}

// prod (36 tabelas de rows x n) = kern (rows x cols) . wide (cols x n), uma tabela por vez
static void times(const float *kern, int gk, int rows, int cols, int n, const float *wide, int gx, float *prod, int gp) {
	for (int f = 0; f < 36; f++)
		for (int k0 = 0; k0 < cols; k0 += DEEP) {
			int k = cols - k0 < DEEP ? cols - k0 : DEEP, x = 0;
			const float *a = kern + f * gk + k0 * 8, *b = wide + f * gx + k0 * 8;
			float *c = prod + f * gp;
			for (; x < n; x += 8) for (int r = 0; r < rows; r += 8) kernel(k, a + r * cols, b + x * cols, c + r * n + x, n, k0);
		}
}

// O canal i da entrada (s: h x w), fileiras de ladrilhos t0 a t0 + many, que nas tabelas começam no ladrilho "first"
static void scatter(Desk *m, const Layer *l, const float *s, int i, int h, int w, int t0, int many, float *wide, int gx, int first) {
	int up = l->up, tw = (up ? w : w / 2) / 4, cols = up ? l->in : l->in * 4;
	for (int t = 0; t < many; t++) for (int p = 0; p < (up ? 1 : 2); p++) {
		const float *r[6];
		for (int j = 0; j < 6; j++) { int y = (t0 + t) * 4 - 1 + j; if (!up) y = y * 2 + 1 - p; r[j] = y >= 0 && y < h ? s + y * w : 0; }
		int c = up ? i : i * 4 + p * 2, at = first + t * tw;          // tw = 4: duas fileiras dividem um painel de 8
		tiles(m, r, w, !up, wide + (at / 8) * cols * 8 + c * 8 + at % 8, gx, cols);
	}
}

// O canal o da saída, das mesmas fileiras. Encolhe: o valor cru vai em out, que o atalho leva, e com a ELU e a normalização em next, para a camada seguinte. Cresce: já normalizado, em out
static void gather(const Layer *l, int o, const float *prod, int gp, int n, int first, int t0, int many, int h, int w, float *out, float *next) {
	int up = l->up, H = up ? h : h / 2, W = up ? w : w / 2, tw = W / 4, some = tw < 8 ? 4 : 8;
	const F bias = S(l->bias[o]), mul = S(l->mul[o]), add = S(l->add[o]);
	for (int t = 0; t < many; t++) for (int x = 0; x < tw; x += 8) {
		F part[4][16];                             // quatro linhas de quatro saídas, de oito ladrilhos, de cada metade
		for (int p = 0; p < (up ? 4 : 1); p++) {
			const float *s = prod + ((up ? o * 4 : o) + p) * n + first + t * tw + x;
			F q[24], e[4];
			for (int i = 0; i < 6; i++) {
				from(ld(s + i * gp), ld(s + (6 + i) * gp), ld(s + (12 + i) * gp), ld(s + (18 + i) * gp), ld(s + (24 + i) * gp), ld(s + (30 + i) * gp), e);
				for (int j = 0; j < 4; j++) q[j * 6 + i] = e[j];
			}
			for (int j = 0; j < 4; j++) {
				from(q[j * 6], q[j * 6 + 1], q[j * 6 + 2], q[j * 6 + 3], q[j * 6 + 4], q[j * 6 + 5], e);
				for (int i = 0; i < 4; i++) { F v = e[i] + bias; part[p][j * 4 + i] = up ? elu(v) * mul + add : v; }
			}
		}
		for (int j = 0; j < 4; j++) {
			int y = (t0 + t) * 4 + j;
			if (!up) {
				F *q = part[0] + j * 4;
				F32 z = ZIP2(ZIP(q[0], q[2]), ZIP(q[1], q[3]));
				int to = (o * H + y) * W + x * 4;
				F e[4] = {z.lo.lo, z.lo.hi, z.hi.lo, z.hi.hi};
				for (int i = 0; i < some / 2; i++) { st(out + to + i * 8, e[i]); if (next) st(next + to + i * 8, elu(e[i] * mul + add)); }
				continue;
			}
			for (int e = 0; e < 2; e++) {
				int to = (o * H * 2 + y * 2 + e) * W * 2 + x * 8;
				F *q = part[e * 2] + j * 4, *g = part[e * 2 + 1] + j * 4;
				F32 u = ZIP2(ZIP(q[0], q[2]), ZIP(q[1], q[3])), v = ZIP2(ZIP(g[0], g[2]), ZIP(g[1], g[3]));
				F16 z[4] = {ZIP(u.lo.lo, v.lo.lo), ZIP(u.lo.hi, v.lo.hi), ZIP(u.hi.lo, v.hi.lo), ZIP(u.hi.hi, v.hi.hi)};
				for (int i = 0; i < some / 2; i++) ST(Fb, out + to + i * 16, z[i]);
			}
		}
	}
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
static void ahead(Desk *m, const Song *g, int t, float *re, float *im) {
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
#define PART (T0 / BLOCKS)                   // quadros de um pedaço
#define STEP (PART * HOP / 2)                // amostras (22050 Hz) de um pedaço, e na faixa dele sobra a ponta
#define OWN (STEP + TAIL)
// Magnitude dos quadros do pedaço q do trecho s
static void piece(Desk *m, const Song *g, int s, int q, float *mag) {
	float re[F0 * 2], im[F0 * 2];
	for (int t = q * PART; t < (q + 1) * PART; t++) {
		float *d[2] = {mag + t * F0, mag + (T0 + t) * F0};
		if (s * T0 + t >= g->frames) { for (int k = 0; k < F0; k++) d[0][k] = d[1][k] = 0; continue; }
		ahead(m, g, s * T0 + t, re, im);
		for (int c = 0; c < 2; c++) for (int k = 0; k < F0; k += 8) {
			F x = LD(Fa, re + c * F0 + k), y = LD(Fa, im + c * F0 + k);
			st(d[c] + k, __builtin_elementwise_sqrt(x * x + y * y));
		}
	}
}
// Reparte o pedaço q do trecho s conforme as redes (logit) e o devolve ao som, em own: OWN amostras por rede e pedaço
static void give(Desk *m, const Song *g, int s, int q, float *const *logit, float *own) {
	float re[F0 * 2], im[F0 * 2];
	const float *tab = g->tab;
	int nets = g->nets;
	for (int n = 0; n < nets; n++) for (int i = 0; i < OWN; i += 4) SQ(own + (n * BLOCKS + q) * OWN + i, (Q) 0.f);
	for (int t = q * PART; t < (q + 1) * PART && s * T0 + t < g->frames; t++) {
		ahead(m, g, s * T0 + t, re, im);
		for (int k = 0; k < F0 * 2; k += 8) {
			int at = (k < F0 ? t : T0 + t - 1) * F0 + k;       // o segundo canal começa em T0
			F hi, sum = (F) 0.f, e[8];
			for (int n = 0; n < nets; n++) { e[n] = LD(Fa, logit[n] + at); hi = n ? __builtin_elementwise_max(hi, e[n]) : e[n]; }
			for (int n = 0; n < nets; n++) sum += e[n] = fexp(e[n] - hi);
			for (int n = 0; n < nets; n++) ST(Fa, m->part[n] + k, e[n] / sum);
		}
		for (int n = 0; n < nets; n += 2) {        // duas faixas por transformada: uma na parte real, outra na imaginária
			const float *p = m->part[n], *r = n + 1 < nets ? m->part[n + 1] : 0;
			Wave *o = &m->one;
			for (int k = 1; k < F0; k++) {             // conjugado: a mesma transformada serve para voltar
				float x = (re[k] * p[k] + re[F0 + k] * p[F0 + k]) * .5f, y = (im[k] * p[k] + im[F0 + k] * p[F0 + k]) * .5f, u = 0, v = 0;
				if (r) { u = (re[k] * r[k] + re[F0 + k] * r[F0 + k]) * .5f; v = (im[k] * r[k] + im[F0 + k] * r[F0 + k]) * .5f; }
				o->re[k] = x + v; o->im[k] = u - y; o->re[2048 - k] = x - v; o->im[2048 - k] = y + u;
			}
			o->re[0] = o->im[0] = o->re[F0] = o->im[F0] = 0;
			Wave *z = fft(o, &m->two, 2048, tab, tab + N);
			float *a = own + (n * BLOCKS + q) * OWN + (t - q * PART) * (HOP / 2), *b = a + BLOCKS * OWN;
			for (int i = 0; i < 2048; i++) {
				float w = (.5f - .5f * tab[i * 2]) * (1.f / 4096 / 1.5f);
				a[i] += z->re[i] * w;
				if (r) b[i] += z->im[i] * w;
			}
		}
	}
}
static int start(int s) { return (s * T0 * HOP - N) / 2; }
/** Quantas amostras de cada faixa vão no trecho s, como em pack (separa.js). */
int length(const Song *g, int s) { int end = start(s + 1) + TAIL, all = g->n >> 1; if (s + 1 >= g->count || end > all) end = all; return end - (s ? start(s) : 0); }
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
Net *shut(Net *n) { if (n) { for (int i = 0; i < 12; i++) { free(n->l[i].w); free(n->l[i].whole); } free(n->own); free(n); } return 0; }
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
		if (!last) {
			int up = k > 5, spots = up ? 9 : 25;
			usize room = (usize) (up ? (out + 1) / 2 : out / 8) * in * spots * 8;
			*l = (Layer) {in, out, up, 0, 0, v[3], v[0], v[1], v[2]};
			if (bits < 16) l->w = malloc(room); else l->whole = malloc(room * sizeof(float));
			if (!l->w && !l->whole) return shut(n);
			for (usize j = 0; j < room; j++) if (l->w) l->w[j] = 0; else l->whole[j] = 0;
		}
		int mid = (1 << (bits - 1)) - 1, mask = (1 << bits) - 1;
		u32 acc = 0, have = 0;
		const u8 *q = p;
		for (int o = 0; o < out; o++) for (int c = 0; c < in; c++) for (int j = 0; j < ks; j++) {
			int raw = 0;
			float x;
			if (bits < 16) { if ((int) have < bits) { acc |= (u32) *q++ << have; have += 8; } raw = (int) (acc & mask) - mid; acc >>= bits; have -= bits; x = raw * v[3][o]; }
			else { x = half((u16) two(q)); q += 2; }
			if (last) { n->last[o * 16 + j] = x; continue; }
			usize at;
			if (!l->up) at = ((usize) (o / 8) * in + c) * 200 + j * 8 + o % 8;
			else {                                     // a posição (linha, coluna) do filtro, em qual metade e em que lugar do 3x3 ela cai
				int e = j / 5, g = j % 5, a = e & 1 ? 0 : 1, b = g & 1 ? 0 : 1, y = (3 + a - e) / 2, z = (3 + b - g) / 2;
				at = ((usize) (o / 2) * in + c) * 72 + (y * 3 + z) * 8 + (o % 2) * 4 + a * 2 + b;
			}
			if (l->w) l->w[at] = (i8) raw; else l->whole[at] = x;
		}
		if (last) for (int o = 0; o < 2; o++) n->end[o] = v[0][o];
		p += bytes + (4 - bytes % 4) % 4;
	}
	return n;
}

/* ---------------------------------------------------------------- o lote: cada rede passa por todos os trechos dele, camada por camada

Nas camadas largas, cada pedaço são umas fileiras de ladrilhos de um trecho, do começo ao fim, na mesa do núcleo. Nas do fundo há poucos ladrilhos e muitos pesos, e abrir os pesos custa tanto quanto usá-los:
ali os ladrilhos de todos os trechos vão juntos, e cada pedaço abre oito linhas de pesos e as usa em todos. */
typedef struct { float *mag, *c[6], *u, *v, *last, *logit[8], *own; } Sheet;      // as contas de um trecho; own ocupa o lugar de c, que já não serve quando ela entra
typedef struct { Song *g; Net *net[8]; int most, from, have; Sheet s[MANY]; float *kern, *wide, *prod, at[]; } Job;
typedef struct { const Layer *l; int j, h, w, tw, th, rows, cols, deep, many, n; } Plan;

static Plan plan(const Job *b, int net, int j) {
	Plan p = {.l = &b->net[net]->l[j], .j = j};
	int up = p.l->up;
	p.h = up ? 8 << (j - 6) : T0 >> j; p.w = p.h * 2;
	p.tw = (up ? p.w : p.w / 2) / 4; p.th = p.tw / 2;
	p.rows = ((up ? p.l->out * 4 : p.l->out) + 7) & ~7; p.cols = up ? p.l->in : p.l->in * 4;
	p.deep = p.tw * p.th <= 32;
	p.many = p.deep ? p.th : TILES > p.tw ? TILES / p.tw : 1;             // fileiras de ladrilhos por vez
	p.n = p.many * p.tw * (p.deep ? b->have : 1);
	return p;
}
static const float *input(const Sheet *s, const Plan *p, int i) {      // o canal i da entrada
	int j = p->j, area = p->h * p->w;
	if (j < 6) return (!j ? s->mag : j & 1 ? s->u : s->v) + i * area;
	int na = ch[11 - j];
	return i < na ? s->c[11 - j] + i * area : (j & 1 ? s->u : s->v) + (i - na) * area;
}
static void output(const Sheet *s, const Plan *p, int o, const float *prod, int gp, int first, int t0) {
	int j = p->j;
	float *next = j & 1 ? s->v : s->u;
	gather(p->l, o, prod, gp, p->n, first, t0, p->many, p->h, p->w, j < 6 ? s->c[j] : j == 11 ? s->last : next, j < 5 ? next : 0);
}

#define STAGES (12 * 3 + 1)                  // fases de uma rede: três por camada, e a camada final
/** Em quantos pedaços vai a fase f, ou -1 se o lote acabou. Uma fase só começa com a anterior toda feita. */
int phase(const Job *b, int f) {
	int last = 1 + b->g->nets * STAGES;
	if (f == 0 || f == last) return b->have * BLOCKS;
	if (f > last) return -1;
	int k = (f - 1) % STAGES;
	if (k == STAGES - 1) return b->have * BLOCKS;
	Plan p = plan(b, (f - 1) / STAGES, k / 3);
	if (p.deep) return k % 3 == 0 ? p.l->in / 8 : k % 3 == 1 ? p.rows / 8 : p.l->out / 8;
	return k % 3 == 0 ? p.rows / 8 : k % 3 == 1 ? b->have * p.th / p.many : 0;
}
/** O pedaço k da fase f. Devolve 0 se alguma conta passou do teto. */
int chunk(Job *b, Desk *m, int f, int k) {
	int end = 1 + b->g->nets * STAGES, t = k / BLOCKS, q = k % BLOCKS;
	if (f == 0) return piece(m, b->g, b->from + t, q, b->s[t].mag), 1;
	if (f == end) return give(m, b->g, b->from + t, q, b->s[t].logit, b->s[t].own), 1;
	int net = (f - 1) / STAGES, j = (f - 1) % STAGES, kind = j % 3;
	const Net *n = b->net[net];
	if (j == STAGES - 1) {                     // a camada final: 4x4 com furos, 1 -> 2
		float sum = 0;                             // só para achar o que não é número
		for (int o = 0; o < 2; o++) for (int y = q * PART; y < (q + 1) * PART; y++) {
			float *d = b->s[t].logit[net] + (o * T0 + y) * F0;
			for (int i = 0; i < F0; i++) d[i] = n->end[o];
			for (int c = 0; c < 16; c++) {
				int yy = y - 3 + (c >> 2) * 2, dx = (c & 3) * 2 - 3;
				if (yy < 0 || yy >= T0) continue;
				const float *s = b->s[t].last + yy * F0;
				float g = n->last[o * 16 + c];
				for (int i = dx < 0 ? -dx : 0; i < (dx > 0 ? F0 - dx : F0); i++) d[i] += g * s[i + dx];
			}
			for (int i = 0; i < F0; i++) sum += d[i] * 0;
		}
		return sum == 0;
	}
	Plan p = plan(b, net, j / 3);
	const Layer *l = p.l;
	int gx = p.cols * p.n + GAP, gp = p.rows * p.n + GAP, gk = p.rows * p.cols + GAP;
	if (p.deep) {
		int each = p.tw * p.th;
		if (kind == 0) for (int s = 0; s < b->have; s++) for (int i = k * 8; i < k * 8 + 8; i++) scatter(m, l, input(&b->s[s], &p, i), i, p.h, p.w, 0, p.th, b->wide, gx, s * each);
		else if (kind == 2) for (int s = 0; s < b->have; s++) for (int o = k * 8; o < k * 8 + 8; o++) output(&b->s[s], &p, o, b->prod, gp, s * each, 0);
		else {
			weights(l, k * 8, m->wide, 8 * p.cols + GAP);
			times(m->wide, 8 * p.cols + GAP, 8, p.cols, p.n, b->wide, gx, b->prod + k * 8 * p.n, gp);
		}
		return 1;
	}
	if (kind == 0) return weights(l, k * 8, b->kern + k * 8 * p.cols, gk), 1;
	int groups = p.th / p.many, t0 = k % groups * p.many;
	const Sheet *s = &b->s[k / groups];
	for (int i = 0; i < l->in; i++) scatter(m, l, input(s, &p, i), i, p.h, p.w, t0, p.many, m->wide, gx, 0);
	times(b->kern, gk, p.rows, p.cols, p.n, m->wide, gx, m->prod, gp);
	for (int o = 0; o < l->out; o++) output(s, &p, o, m->prod, gp, 0, t0);
	return 1;
}
/** Junta as pontas e entrega o trecho i do lote, nets x length amostras: em 32 bits (whole), ou em 16, como em pack (separa.js). Os dois podem ser 0. Na ordem dos trechos, uma vez cada um. */
void pack(Job *b, int i, float *whole, i16 *thin) {
	Song *g = b->g;
	int s = b->from + i, n = length(g, s), skip = s ? 0 : TAIL;
	for (int a = 0; a < g->nets; a++) {
		const float *own = b->s[i].own + a * BLOCKS * OWN;
		for (int k = 0; k < n; k++) {
			int q = (k + skip) / STEP, r = (k + skip) % STEP;
			float v = q < BLOCKS ? own[q * OWN + r] : 0;
			if (r < TAIL) v += q ? own[(q - 1) * OWN + STEP + r] : g->tail[a][r];
			if (whole) whole[a * n + k] = v;
			v = v * FINE + 32768.5f;
			if (thin) thin[a * n + k] = (i16) ((v < 0 ? 0 : v > 65535 ? 65535 : (int) v) - 32768);
		}
		for (int k = 0; k < TAIL; k++) g->tail[a][k] = own[(BLOCKS - 1) * OWN + STEP + k];
	}
}
/** O lote seguinte começa no trecho s: devolve quantos trechos ele leva. */
int next(Job *b, int s) { b->from = s; b->have = b->g->count - s < b->most ? b->g->count - s : b->most; return b->have; }
/** most: trechos por lote. As redes são postas depois, em place. */
Job *job(Song *g, int most) {
	usize all = (36 * (256 * 256 + GAP) + 2 * 36 * (16384 * (usize) most + GAP)) * sizeof(float), one = 0;
	for (int i = 0; i < 6; i++) one += (usize) ch[i] * (T0 >> (i + 1)) * (F0 >> (i + 1));
	usize room = (one + 16 * 256 * 512 + 32 * 128 * 256 + SEG + T0 * F0 + (usize) g->nets * SEG) * sizeof(float);
	Job *b = malloc(sizeof(Job) + all + room * most);
	if (!b) return 0;
	b->g = g; b->most = most; b->from = b->have = 0;
	float *t = b->at;
	b->kern = t; t += 36 * (256 * 256 + GAP); b->wide = t; t += 36 * (16384 * (usize) most + GAP); b->prod = t; t += 36 * (16384 * (usize) most + GAP);
	for (int i = 0; i < most; i++) {
		Sheet *s = &b->s[i];
		s->own = t;
		for (int j = 0; j < 6; j++) { s->c[j] = t; t += (usize) ch[j] * (T0 >> (j + 1)) * (F0 >> (j + 1)); }
		s->u = t; t += 16 * 256 * 512; s->v = t; t += 32 * 128 * 256; s->mag = t; t += SEG;
		s->last = t; t += T0 * F0;
		for (int j = 0; j < g->nets; j++) { s->logit[j] = t; t += SEG; }
	}
	return b;
}
void place(Job *b, int i, Net *n) { b->net[i] = n; }
Desk *desk(void) {
	usize line = F0 + 2 * PAD, side = SIDE;
	Desk *m = malloc(sizeof(Desk) + (2 * side + 8 * line) * sizeof(float));
	if (m) { m->wide = m->at; m->prod = m->wide + side; m->six = m->prod + side; m->odd = m->six + 6 * line; }
	return m;
}
