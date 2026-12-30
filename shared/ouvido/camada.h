// O miolo de uma camada, incluído por nativo.c uma vez para cada tamanho de número em que se faz conta: REAL e os vetores X, X16 e X32.
// A ideia é a de ouvido.c: o filtro 5x5 de passo 2 vira quatro de até 3x3, e 4x4 saídas saem de 36 números independentes, cada um uma multiplicação de matrizes.
#define K(x) ((X) (REAL) (x))
#define EASE K(1.f / 16)                     // em 16 bits o atalho passaria do teto: a conta anda num sexto das casas e volta em "by"
#define xd(p) LD(Xa, p)
#define xs(p, x) ST(Xa, p, x)
static inline void NAME(into)(X s0, X s1, X s2, X s3, X s4, X s5, X *o) {      // seis amostras -> seis números
	X a = s4 - s2 * K(4), b = s3 - s1 * K(4), c = s4 - s2, d = (s3 - s1) * K(2);
	o[0] = (s0 * K(4) - s2 * K(5)) + s4;
	o[1] = a + b; o[2] = a - b; o[3] = c + d; o[4] = c - d;
	o[5] = (s1 * K(4) - s3 * K(5)) + s5;
}
static inline void NAME(from)(X p0, X p1, X p2, X p3, X p4, X p5, X *o) {      // seis números -> quatro saídas
	X a = p1 + p2, b = p1 - p2, c = p3 + p4, d = p3 - p4;
	o[0] = (p0 + a) + c; o[1] = b + d * K(2); o[2] = a + c * K(4); o[3] = (b + d * K(8)) + p5;
}

// Uma fileira de ladrilhos de um canal: rows são as seis linhas (0: fora da imagem), w a largura. halves: colunas ímpares vão para "to", e pares, para o canal seguinte
static void NAME(tiles)(Room *m, const num *const *rows, int w, int halves, REAL *to, int gap, int cols) {
	int W = halves ? w / 2 : w, tw = W / 4;
	REAL *six = (REAL *) m->six, *odd = (REAL *) m->odd;
	const num *r[6];
	for (int j = 0; j < 6; j++) r[j] = rows[j] ? rows[j] : none;      // uma linha só de zeros
	for (int x = 0; x < w; x += 8) {
		X o[6];
		NAME(into)(AS(X, ld(r[0] + x)) * EASE, AS(X, ld(r[1] + x)) * EASE, AS(X, ld(r[2] + x)) * EASE, AS(X, ld(r[3] + x)) * EASE, AS(X, ld(r[4] + x)) * EASE, AS(X, ld(r[5] + x)) * EASE, o);
		for (int j = 0; j < 6; j++) xs(six + j * (F0 + 2 * PAD) + PAD + x, o[j]);
	}
	for (int j = 0; j < 6; j++) {
		REAL *line = six + j * (F0 + 2 * PAD) + PAD;
		for (int x = 0; x < PAD; x += 8) { xs(line + w + x, K(0)); xs(line - PAD + x, K(0)); }
		if (halves) for (int x = -8; x < W; x += 8) {
			X a = xd(line + 2 * x), b = xd(line + 2 * x + 8);
			xs(odd + PAD + x, MIX(a, b, 1, 3, 5, 7, 9, 11, 13, 15)); xs(odd + (F0 + 2 * PAD) + PAD + x, MIX(a, b, 0, 2, 4, 6, 8, 10, 12, 14));
		}
		for (int half = 0; half <= halves; half++) {
			REAL *s = halves ? odd + half * (F0 + 2 * PAD) + PAD : line;
			if (halves) for (int x = 0; x < PAD; x += 8) xs(s + W + x, K(0));
			for (int t = 0; t < tw; t += 8) {
				X32 a = LD(Xc, s + 4 * t - 1), b = LD(Xc, s + 4 * t + 3);
				X o[6];
				NAME(into)(EACH(a, 0), EACH(a, 1), EACH(a, 2), EACH(a, 3), EACH(b, 0), EACH(b, 1), o);
				REAL *d = to + half * 8 + t * cols;
				if (tw < 8) for (int i = 0; i < 6; i++) for (int k = 0; k < 4; k++) d[(j * 6 + i) * gap + k] = o[i][k];
				else for (int i = 0; i < 6; i++) xs(d + (j * 6 + i) * gap, o[i]);
			}
		}
	}
}

static inline void NAME(grow)(const F *g, REAL *to, int gap) {      // 3x3 -> 36 números, de oito filtros
	F m[18], o[6];
	for (int x = 0; x < 3; x++) { spread(g[x], g[3 + x], g[6 + x], o); for (int j = 0; j < 6; j++) m[j * 3 + x] = o[j]; }
	for (int j = 0; j < 6; j++) { spread(m[j * 3], m[j * 3 + 1], m[j * 3 + 2], o); for (int i = 0; i < 6; i++) xs(to + (j * 6 + i) * gap, AS(X, o[i])); }
}
// Pesos das linhas r0 a r0 + n, em blocos de 8
static void NAME(weights)(const Layer *l, REAL *kern, int r0, int n, int cols, int gap) {
	int spots = l->up ? 9 : 25;
	for (int r = r0; r < r0 + n; r += 8) {
		F by;
		for (int j = 0; j < 8; j++) { int o = l->up ? (r + j) / 4 : r + j; by[j] = o < l->out ? (l->scale ? l->scale[o] : 1) * l->most : 0; }
		for (int i = 0; i < l->in; i++) {
			usize at = ((usize) (r / 8) * l->in + i) * spots * 8;
			F k[25], g[9];
			REAL *to = kern + (r - r0) * cols;
			if (l->w) for (int j = 0; j < spots; j++) k[j] = AS(F, LD(Ba, l->w + at + j * 8)) * by;
			else for (int j = 0; j < spots; j++) k[j] = LD(Fa, l->whole + at + j * 8) * by;
			if (l->up) { NAME(grow)(k, to + i * 8, gap); continue; }
			for (int p = 0; p < 4; p++) {
				for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) { int e = y * 2 - (p >> 1), f = x * 2 - (p & 1); g[y * 3 + x] = e < 0 || f < 0 ? (F) 0.f : k[e * 5 + f]; }
				NAME(grow)(g, to + (i * 4 + p) * 8, gap);
			}
		}
	}
}

// c (8 linhas, "step" entre elas) = a (k x 8) . b (k x 8); more: soma ao que já está lá
static void NAME(kernel)(int k, const REAL *a, const REAL *b, REAL *c, int step, int more) {
#if defined __x86_64__ || defined __i386__ || defined __arm__      // só 16 registradores: quatro linhas por vez
	for (int half = 0; half < 8; half += 4) {
		X r0 = K(0), r1 = r0, r2 = r0, r3 = r0;
		const REAL *p = a + half, *q = b;
		for (int i = k; i; i--, p += 8, q += 8) { X x = xd(q); r0 += x * K(p[0]); r1 += x * K(p[1]); r2 += x * K(p[2]); r3 += x * K(p[3]); }
		X r[4] = {r0, r1, r2, r3};
		for (int i = 0; i < 4; i++, c += step) xs(c, more ? xd(c) + r[i] : r[i]);
	}
#else
	ROWS(NEW)
	for (; k; k--, a += 8, b += 8) { X w = xd(a), x = xd(b); ROWS(SUM) }
	ROWS(OUT)
#endif
}
#ifdef TWICE
static void NAME(pair)(int k, const REAL *a, const REAL *b, const REAL *b2, REAL *c, int step, int more) {      // dois painéis de uma vez: 16 somas andando, e nenhuma espera pela outra
	ROWS(NEW2)
	for (; k; k--, a += 8, b += 8, b2 += 8) { X w = xd(a), x = xd(b), y = xd(b2); ROWS(SUM2) }
	ROWS(OUT2)
}
#endif

// Encolhe: h x w -> h/2 x w/2, sem a normalização. Cresce: h x w -> 2h x 2w, com a ELU e a normalização. a e b: as duas metades da entrada (b pode faltar). soft: por quanto a entrada foi dividida; last: na última camada, a saída vai aqui, em 32 bits
static void NAME(layer)(Room *m, const Layer *l, const num *a, int na, const num *b, int h, int w, num *out, float soft, float *last) {
	int up = l->up, H = up ? h : h / 2, W = up ? w : w / 2, tw = W / 4, th = H / 4, rows = up ? l->out * 4 : l->out, cols = up ? l->in : l->in * 4;
	rows = (rows + 7) & ~7;
	int many = TILES / tw < th ? TILES / tw : th, all = rows;                      // fileiras de ladrilhos por vez, e linhas de pesos por vez
	if (many == th) { all = KERN / 36 / cols & ~7; if (all > rows) all = rows; }
	int n = many * tw, gx = cols * n + GAP, gk = all * cols + GAP, gp = rows * n + GAP, some = tw < 8 ? 4 : 8;
	REAL *wide = (REAL *) m->wide, *prod = (REAL *) m->prod, *kern = (REAL *) m->kern;
	const X by = K(16 * soft / l->most);
	for (int t0 = 0; t0 < th; t0 += many) {
		for (int i = 0; i < l->in; i++) {
			const num *s = i < na ? a + i * h * w : b + (i - na) * h * w;
			for (int t = 0; t < many; t++) for (int p = 0; p < (up ? 1 : 2); p++) {
				const num *r[6];
				for (int j = 0; j < 6; j++) { int y = (t0 + t) * 4 - 1 + j; if (!up) y = y * 2 + 1 - p; r[j] = y >= 0 && y < h ? s + y * w : 0; }
				int c = up ? i : i * 4 + p * 2, first = t * tw;          // tw = 4: duas fileiras dividem um painel de 8
				NAME(tiles)(m, r, w, !up, wide + (first / 8) * cols * 8 + c * 8 + first % 8, gx, cols);
			}
		}
		for (int r0 = 0; r0 < rows; r0 += all) {
			int z = rows - r0 < all ? rows - r0 : all;
			if (!t0 || all < rows) NAME(weights)(l, kern, r0, z, cols, gk);
			for (int f = 0; f < 36; f++)
				for (int k0 = 0; k0 < cols; k0 += DEEP) {
					int k = cols - k0 < DEEP ? cols - k0 : DEEP, x = 0;
					const REAL *A = kern + f * gk + k0 * 8, *B = wide + f * gx + k0 * 8;
					REAL *C = prod + f * gp + r0 * n;
#ifdef TWICE
					for (; x + 16 <= n; x += 16) for (int r = 0; r < z; r += 8) NAME(pair)(k, A + r * cols, B + x * cols, B + (x + 8) * cols, C + r * n + x, n, k0);
#endif
					for (; x < n; x += 8) for (int r = 0; r < z; r += 8) NAME(kernel)(k, A + r * cols, B + x * cols, C + r * n + x, n, k0);
				}
		}
		for (int o = 0; o < l->out; o++) {
			X bias = K(l->bias[o]), mul = K(l->mul[o]), add = K(l->add[o]);
			for (int t = 0; t < many; t++) for (int x = 0; x < tw; x += 8) {
				X part[4][16];                          // quatro linhas de quatro saídas, de oito ladrilhos, de cada metade
				for (int p = 0; p < (up ? 4 : 1); p++) {
					const REAL *s = prod + ((up ? o * 4 : o) + p) * n + t * tw + x;
					X q[24], e[4];
					for (int i = 0; i < 6; i++) {
						NAME(from)(xd(s + i * gp), xd(s + (6 + i) * gp), xd(s + (12 + i) * gp), xd(s + (18 + i) * gp), xd(s + (24 + i) * gp), xd(s + (30 + i) * gp), e);
						for (int j = 0; j < 4; j++) q[j * 6 + i] = e[j];
					}
					for (int j = 0; j < 4; j++) {
						NAME(from)(q[j * 6], q[j * 6 + 1], q[j * 6 + 2], q[j * 6 + 3], q[j * 6 + 4], q[j * 6 + 5], e);
						for (int i = 0; i < 4; i++) { X v = e[i] * by + bias; part[p][j * 4 + i] = up ? NAME(elu)(v) * mul + add : v; }
					}
				}
				for (int j = 0; j < 4; j++) {
					int y = (t0 + t) * 4 + j;
					if (!up) {
						X *q = part[0] + j * 4;
						X16 u = ZIP(q[0], q[2]), v = ZIP(q[1], q[3]);
						X32 z = ZIP2(u, v);
						num *d = out + (o * H + y) * W + x * 4;
						if (some == 8) ST(Vc, d, AS(V32, z)); else ST(Vb, d, AS(V16, z.lo));
						continue;
					}
					for (int e = 0; e < 2; e++) {
						int to = (o * H * 2 + y * 2 + e) * W * 2 + x * 8;
						num *d = out + to;
						X *q = part[e * 2] + j * 4, *g = part[e * 2 + 1] + j * 4;
						X32 u = ZIP2(ZIP(q[0], q[2]), ZIP(q[1], q[3])), v = ZIP2(ZIP(g[0], g[2]), ZIP(g[1], g[3]));
						X16 z[4] = {ZIP(u.lo.lo, v.lo.lo), ZIP(u.lo.hi, v.lo.hi), ZIP(u.hi.lo, v.hi.lo), ZIP(u.hi.hi, v.hi.hi)};
						for (int i = 0; i < some / 2; i++) if (last) { ST(Fa, last + to + i * 16, AS(F, z[i].lo)); ST(Fa, last + to + i * 16 + 8, AS(F, z[i].hi)); } else ST(Vb, d + i * 16, AS(V16, z[i]));
					}
				}
			}
		}
	}
}
#undef K
#undef EASE
#undef xd
#undef xs
