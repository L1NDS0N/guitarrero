// O mesmo motor de mao.c, em código nativo para o Android (#242): as mesmas redes e os mesmos pesos. Quem diz a ordem das contas é Olho.java, num programa de passos.
// android/nativo/mao.c inclui este arquivo duas vezes: com T de 16 bits, que os processadores de 2018 para cá fazem oito de cada vez, e com T de 32, para os outros. Fora malloc e free, não pede nada ao sistema.
// Imagem por dentro: linha, coluna, canal; os canais ocupam sempre um múltiplo de 8. Compila com tools/build_nativo.sh.
typedef T NAME(F) __attribute__((ext_vector_type(8)));
typedef struct { NAME(F) v; } __attribute__((packed, aligned(sizeof(T)))) NAME(Fa);
#define F NAME(F)
#define ld(p) (((const NAME(Fa) *) (p))->v)
#define st(p, x) (((NAME(Fa) *) (p))->v = (x))
#define S(x) ((F) (T) (x))
#define CUT(v) __builtin_elementwise_min(h, __builtin_elementwise_max(l, v))
#define EACH _Pragma("clang loop unroll(full)")

// P pontos e Q painéis de 8 saídas de uma vez, tudo nos registradores. w: painéis de [ic][8], um a cada "gap"
static inline __attribute__((always_inline)) void NAME(tile)(const T *x, int step, int ic, const T *w, int gap, const T *bias, T *y, int os, const int P, const int Q, F l, F h) {
	F r[8][2], v[8];
	EACH for (int p = 0; p < P; p++) EACH for (int q = 0; q < Q; q++) r[p][q] = ld(bias + q * 8);
	int i = 0;
	for (; i + 8 <= ic; i += 8, w += 64) {
		EACH for (int p = 0; p < P; p++) v[p] = ld(x + p * step + i);
#define ONE(n) EACH for (int q = 0; q < Q; q++) { F s = ld(w + q * gap + n * 8); EACH for (int p = 0; p < P; p++) r[p][q] += s * __builtin_shufflevector(v[p], v[p], n, n, n, n, n, n, n, n); }
		ONE(0) ONE(1) ONE(2) ONE(3) ONE(4) ONE(5) ONE(6) ONE(7)
#undef ONE
	}
	for (; i < ic; i++, w += 8) EACH for (int q = 0; q < Q; q++) { F s = ld(w + q * gap); EACH for (int p = 0; p < P; p++) r[p][q] += s * S(x[p * step + i]); }
	EACH for (int p = 0; p < P; p++) EACH for (int q = 0; q < Q; q++) st(y + p * os + q * 8, CUT(r[p][q]));
}
// n pontos de ic canais -> n pontos de oc canais, sem passar de lo e hi
static void NAME(mix)(const T *x, int step, int n, int ic, const T *w, const T *bias, T *y, int oc, float lo, float hi) {
	F l = S(lo), h = S(hi);
	int os = R8(oc), gap = ic * 8;
	for (; n > 0; ) {
		int p = n >= MANY ? MANY : 1, o = 0;
		if (WIDE == 2) for (; o + 16 <= os; o += 16) { if (p > 1) NAME(tile)(x, step, ic, w + o * ic, gap, bias + o, y + o, os, MANY, 2, l, h); else NAME(tile)(x, step, ic, w + o * ic, gap, bias + o, y + o, os, 1, 2, l, h); }
		for (; o < os; o += 8) { if (p > 1) NAME(tile)(x, step, ic, w + o * ic, gap, bias + o, y + o, os, MANY, 1, l, h); else NAME(tile)(x, step, ic, w + o * ic, gap, bias + o, y + o, os, 1, 1, l, h); }
		n -= p; x += p * step; y += p * os;
	}
}
/** A primeira camada: filtro de k x k sobre a imagem de 3 canais, que chega apertada (3 números por ponto). */
static void NAME(first)(T *near, const T *x, int size, int k, int s, const T *w, const T *bias, T *y, int oc, float lo, float hi) {
	int out = (size + s - 1) / s, p = before(size, k, s), deep = k * k * 3;
	for (int j = 0; j < out; j++, y += out * R8(oc)) {
		T *d = near;
		for (int i = 0; i < out; i++)
			for (int a = 0; a < k; a++) {
				int r = j * s - p + a, c = i * s - p;
				if (r >= 0 && r < size && c >= 0 && c + k <= size) { const T *q = x + (r * size + c) * 3; for (int b = 0; b < k * 3; b++) *d++ = q[b]; continue; }
				for (int b = 0; b < k; b++, c++, d += 3) {
					if (r < 0 || c < 0 || r >= size || c >= size) d[0] = d[1] = d[2] = 0;
					else { const T *q = x + (r * size + c) * 3; d[0] = q[0]; d[1] = q[1]; d[2] = q[2]; }
				}
			}
		NAME(mix)(near, deep, out, deep, w, bias, y, oc, lo, hi);
	}
}
// Um filtro por canal, G grupos de 8 canais de uma vez: quem espera uma conta terminar adianta as outras
static inline __attribute__((always_inline)) void NAME(comb)(const T **at, int taps, int c, const T *dw, const T *db, int mc, T *d, const int G, F l, F h) {
	F r[4];
	EACH for (int g = 0; g < G; g++) r[g] = ld(db + c + g * 8);
	const T *w = dw + c;
	for (int n = 0; n < taps; n++, w += mc) { const T *q = at[n] + c; EACH for (int g = 0; g < G; g++) r[g] += ld(q + g * 8) * ld(w + g * 8); }
	EACH for (int g = 0; g < G; g++) st(d + c + g * 8, CUT(r[g]));
}
/** Um bloco inteiro, linha por linha, para tudo caber na memória rápida: abre em mc canais (se ew), filtra cada canal com k x k e fecha em oc. */
static void NAME(block)(T *room, const T *x, int size, int ic, const T *ew, const T *eb, int mc, int k, int s, const T *dw, const T *db, const T *pw, const T *pb, T *y, int oc, float lo, float hi, float plo, float phi) {
	int out = (size + s - 1) / s, p = before(size, k, s), is = R8(ic), ready = 0;
	T *none = room, *line = none + NONE, *ring = line + LINE;
	F l = S(lo), h = S(hi);
	for (int j = 0; j < out; j++) {
		int last = j * s - p + k - 1;
		if (last > size - 1) last = size - 1;
		if (ew) for (; ready <= last; ready++) NAME(mix)(x + ready * size * is, is, size, ic, ew, eb, ring + ready % k * size * mc, mc, lo, hi);
		for (int i = 0; i < out; i++) {
			const T *at[25];
			for (int a = 0; a < k; a++) {
				int r = j * s - p + a;
				const T *row = r < 0 || r >= size ? 0 : ew ? ring + r % k * size * mc : x + r * size * is;
				for (int b = 0; b < k; b++) { int c = i * s - p + b; at[a * k + b] = !row || c < 0 || c >= size ? none : row + c * mc; }
			}
			T *d = line + i * mc;
			int c = 0;
			for (; c + 32 <= mc; c += 32) NAME(comb)(at, k * k, c, dw, db, mc, d, 4, l, h);
			for (; c < mc; c += 8) NAME(comb)(at, k * k, c, dw, db, mc, d, 1, l, h);
		}
		if (pw) NAME(mix)(line, mc, out, mc, pw, pb, y + j * out * R8(oc), oc, plo, phi);
		else { T *d = y + j * out * mc; for (int i = 0; i < out * mc; i += 8) st(d + i, ld(line + i)); }
	}
}
/** b ganha a; a pode ter menos canais. alpha: o que passa da parte negativa, por canal, se houver. */
static void NAME(add)(const T *a, int ac, T *b, int bc, int n, const T *alpha) {
	F z = S(0);
	for (; n; n--, a += ac, b += bc)
		for (int c = 0; c < bc; c += 8) {
			F v = ld(b + c);
			if (c < ac) v += ld(a + c);
			if (alpha) v = __builtin_elementwise_max(v, z) + __builtin_elementwise_min(v, z) * ld(alpha + c);
			st(b + c, v);
		}
}
static void NAME(pool)(const T *x, int size, int c, T *y) {
	for (int j = 0; j < size; j += 2)
		for (int i = 0; i < size; i += 2)
			for (int k = 0; k < c; k += 8, y += 8) {
				const T *q = x + (j * size + i) * c + k, *r = q + size * c;
				st(y, __builtin_elementwise_max(__builtin_elementwise_max(ld(q), ld(q + c)), __builtin_elementwise_max(ld(r), ld(r + c))));
			}
}
/** Dobra o tamanho, misturando os vizinhos. */
static void NAME(twice)(const T *x, int size, int c, T *y) {
	for (int j = 0; j < size * 2; j++) {
		int a = (j + 1) / 2 - 1, b = a + 1; float v = j & 1 ? .25f : .75f;
		if (a < 0) a = 0;
		if (b > size - 1) b = size - 1;
		for (int i = 0; i < size * 2; i++) {
			int d = (i + 1) / 2 - 1, e = d + 1; float u = i & 1 ? .25f : .75f;
			if (d < 0) d = 0;
			if (e > size - 1) e = size - 1;
			const T *p = x + (a * size + d) * c, *q = x + (a * size + e) * c, *r = x + (b * size + d) * c, *s = x + (b * size + e) * c;
			F k0 = S((1 - v) * (1 - u)), k1 = S((1 - v) * u), k2 = S(v * (1 - u)), k3 = S(v * u);
			for (int k = 0; k < c; k += 8, y += 8) st(y, ld(p + k) * k0 + ld(q + k) * k1 + ld(r + k) * k2 + ld(s + k) * k3);
		}
	}
}
static void NAME(mean)(const T *x, int n, int c, T *y) {
	F k = S(1.f / n);
	for (int i = 0; i < c; i += 8) {
		F s = S(0);
		for (int j = 0; j < n; j++) s += ld(x + j * c + i) * k;      // já dividido: a soma inteira pode não caber em 16 bits
		st(y + i, s);
	}
}

/** O programa de uma rede. Cada passo são STEP números: ver Olho.java. */
static void NAME(run)(T *room, const long long *p, int n) {
	for (; n >= STEP; n -= STEP, p += STEP) {
		int size = p[1], many = p[2], ic = p[3], mc = p[4], oc = p[5], k = p[6], s = p[7];
#define AT(i) ((T *) (usize) p[i])
#define REAL(i) real(p[i])
		switch (p[0]) {
			case 0: NAME(mix)(AT(8), R8(ic), many, ic, AT(11), AT(12), AT(10), oc, REAL(17), REAL(18)); break;
			case 1: NAME(first)(room + NONE, AT(8), size, k, s, AT(11), AT(12), AT(10), oc, REAL(17), REAL(18)); break;
			case 2: NAME(block)(room, AT(8), size, ic, AT(11), AT(12), mc, k, s, AT(13), AT(14), AT(15), AT(16), AT(10), oc, REAL(17), REAL(18), REAL(19), REAL(20)); break;
			case 3: NAME(add)(AT(8), ic, AT(10), oc, many, AT(11)); break;
			case 4: NAME(pool)(AT(8), size, oc, AT(10)); break;
			case 5: NAME(twice)(AT(8), size, oc, AT(10)); break;
			case 6: NAME(mean)(AT(8), many, oc, AT(10)); break;
		}
#undef AT
#undef REAL
	}
}
/** Recorta um quadrado girado da imagem, como em mao.c. A cor vem separada, um ponto a cada "gap" bytes. Anda em 1/65536 de ponto, e o preto de fora é decidido uma vez por linha. */
static void NAME(crop)(const u8 *p, int w, int h, int stride, const u8 *u, const u8 *v, int us, int gap, const float *q, int size, int round, T *out) {
	const float ONE = 65536;
	int xi = q[1] * ONE, yi = q[4] * ONE, xmax = (w - 1.002f) * ONE, ymax = (h - 1.002f) * ONE, xo = (w - .5f) * ONE, yo = (h - .5f) * ONE;
	for (int j = 0; j < size; j++) {
		long long X = (q[0] + j * q[2]) * ONE, Y = (q[3] + j * q[5]) * ONE;
		for (int i = 0; i < size; i++, out += 3, X += xi, Y += yi) {
			if (!round && (X < -32768 || Y < -32768 || X > xo || Y > yo)) { out[0] = out[1] = out[2] = 0; continue; }
			int x = X < 0 ? 0 : X > xmax ? xmax : X, y = Y < 0 ? 0 : Y > ymax ? ymax : Y, a = x >> 16, b = y >> 16, fx = x >> 8 & 255, fy = y >> 8 & 255;
			const u8 *t = p + b * stride + a, *r = t + stride;
			int top = (t[0] << 8) + (t[1] - t[0]) * fx, low = (r[0] << 8) + (r[1] - r[0]) * fx, at = (b >> 1) * us + (a >> 1) * gap;
			int l = (((top << 8) + (low - top) * fy) >> 8) * 298 - 16 * 256 * 298, cu = (u[at] - 128) * 256, cv = (v[at] - 128) * 256;      // 1/65536 de um degrau de cor
			int c[3] = {l + 409 * cv, l - 100 * cu - 208 * cv, l + 516 * cu};
			for (int n = 0; n < 3; n++) out[n] = (T) ((c[n] < 0 ? 0 : c[n] > 255 << 16 ? 255 << 16 : c[n]) * (1.f / (255 << 16)));
		}
	}
}
/** Desfoca o recorte antes da rede (#266), cada ponto com os vizinhos em 1-2-1, deitado e em pé: no escuro a câmera chuvisca, e sem isto a mão some. A beira fica como está. Como em mao.c. */
static void NAME(soft)(T *p, int size) {
	T was[3 * 256], old[3 * 256];
	int n = size * 3;
	for (int j = 0; j < size; j++) {
		T *r = p + j * n;
		for (int i = 0; i < n; i++) old[i] = r[i];
		for (int i = 3; i < n - 3; i++) r[i] = (old[i - 3] + old[i] + old[i] + old[i + 3]) * (T) .25;
	}
	for (int i = 0; i < n; i++) was[i] = p[i];
	for (int j = 1; j < size - 1; j++) {
		T *r = p + j * n;
		for (int i = 0; i < n; i++) { T v = r[i]; r[i] = (was[i] + v + v + r[i + n]) * (T) .25; was[i] = v; }
	}
}
#undef F
#undef ld
#undef st
#undef S
#undef CUT
#undef EACH
