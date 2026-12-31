// Acha e lê a mão na imagem da câmera: as redes do MediaPipe Hands (Google, Apache 2.0) em WebAssembly com SIMD, sem biblioteca.
// Quem diz a ordem das contas é web/js/olho.js, pelo arquivo que tools/build_mao.py grava; compila com tools/build_mao.sh.
// Imagem por dentro: linha, coluna, canal, em float; os canais ocupam sempre um múltiplo de 8 (R8).
#include <wasm_simd128.h>
typedef unsigned char u8;
typedef unsigned short u16;
typedef unsigned u32;
typedef v128_t V;
#define EXP __attribute__((visibility("default")))
#define R8(n) (((n) + 7) & ~7)
#define LOAD wasm_v128_load
#define STORE wasm_v128_store
#define F4(x) wasm_f32x4_splat(x)
#ifdef __wasm_relaxed_simd__
#define MADD(a, b, c) wasm_f32x4_relaxed_madd(a, b, c)   // soma e multiplica de uma vez: bem mais rápido, onde o navegador tem
#else
#define MADD(a, b, c) wasm_f32x4_add(c, wasm_f32x4_mul(a, b))
#endif
extern u8 __heap_base;
static u32 top;
void *memset(void *d, int v, unsigned long n) { for (u8 *p = d; n--;) *p++ = v; return d; }

EXP u8 *alloc(u32 n) {                       // só cresce
	if (!top) top = ((u32) &__heap_base + 63) & ~63u;
	u32 p = top;
	top = (top + n + 63) & ~63u;
	u32 need = (top + 65535) >> 16, have = __builtin_wasm_memory_size(0);
	if (need > have && __builtin_wasm_memory_grow(0, need - have) == (unsigned long) -1) { top = p; return 0; }
	return (u8 *) p;
}
/** Os pesos vêm em meia precisão. */
EXP void widen(const u16 *s, float *d, int n) {
	for (int i = 0; i < n; i++) {
		u32 h = s[i], sign = (h & 0x8000) << 16, e = h >> 10 & 31, m = h & 1023;
		union { u32 u; float f; } v;
		if (!e) { v.f = m * 5.9604645e-8f; v.u |= sign; } else v.u = sign | (e + 112) << 23 | m << 13;
		d[i] = v.f;
	}
}

// n pontos de ic canais -> n pontos de oc canais. w: painéis de 8 saídas, [oc/8][ic][8]; sem passar de lo e hi
static void mix(const float *x, int step, int n, int ic, const float *w, const float *bias, float *y, int oc, float lo, float hi) {
	V l = F4(lo), h = F4(hi);
	int os = R8(oc);
#define CLAMP(v) wasm_f32x4_pmin(h, wasm_f32x4_pmax(l, v))
	for (; n >= 4; n -= 4, x += 4 * step, y += 4 * os) {
		const float *q = w;
		for (int o = 0; o < os; o += 8) {
			const float *a = x, *b = x + step, *c = b + step, *d = c + step;
			V r0 = LOAD(bias + o), r1 = LOAD(bias + o + 4), r2 = r0, r3 = r1, r4 = r0, r5 = r1, r6 = r0, r7 = r1;
			for (int i = ic; i; i--, q += 8) {
				V s = LOAD(q), t = LOAD(q + 4), v;
				v = wasm_v128_load32_splat(a++); r0 = MADD(v, s, r0); r1 = MADD(v, t, r1);
				v = wasm_v128_load32_splat(b++); r2 = MADD(v, s, r2); r3 = MADD(v, t, r3);
				v = wasm_v128_load32_splat(c++); r4 = MADD(v, s, r4); r5 = MADD(v, t, r5);
				v = wasm_v128_load32_splat(d++); r6 = MADD(v, s, r6); r7 = MADD(v, t, r7);
			}
			float *p = y + o;
			STORE(p, CLAMP(r0)); STORE(p + 4, CLAMP(r1)); p += os; STORE(p, CLAMP(r2)); STORE(p + 4, CLAMP(r3)); p += os;
			STORE(p, CLAMP(r4)); STORE(p + 4, CLAMP(r5)); p += os; STORE(p, CLAMP(r6)); STORE(p + 4, CLAMP(r7));
		}
	}
	for (; n; n--, x += step, y += os) {
		const float *q = w;
		for (int o = 0; o < os; o += 8) {
			V r0 = LOAD(bias + o), r1 = LOAD(bias + o + 4);
			for (int i = 0; i < ic; i++, q += 8) { V v = wasm_v128_load32_splat(x + i); r0 = MADD(v, LOAD(q), r0); r1 = MADD(v, LOAD(q + 4), r1); }
			STORE(y + o, CLAMP(r0)); STORE(y + o + 4, CLAMP(r1));
		}
	}
}
EXP void conv1(const float *x, int n, int ic, const float *w, const float *bias, float *y, int oc, float lo, float hi) { mix(x, R8(ic), n, ic, w, bias, y, oc, lo, hi); }

/** O que sobra de cada lado para a saída ter o tamanho certo: a metade menor vem antes. */
static int before(int size, int k, int s) { int o = (size + s - 1) / s, p = (o - 1) * s + k - size; return p > 0 ? p / 2 : 0; }

static float near[1 << 16] __attribute__((aligned(16)));
/** A primeira camada: filtro de k x k sobre a imagem de 3 canais, que chega apertada (3 floats por ponto). */
EXP void first(const float *x, int size, int k, int s, const float *w, const float *bias, float *y, int oc, float lo, float hi) {
	int out = (size + s - 1) / s, p = before(size, k, s), deep = k * k * 3;
	for (int j = 0; j < out; j++, y += out * R8(oc)) {
		float *d = near;
		for (int i = 0; i < out; i++)
			for (int a = 0; a < k; a++)
				for (int b = 0; b < k; b++, d += 3) {
					int r = j * s - p + a, c = i * s - p + b;
					if (r < 0 || c < 0 || r >= size || c >= size) d[0] = d[1] = d[2] = 0;
					else { const float *q = x + (r * size + c) * 3; d[0] = q[0]; d[1] = q[1]; d[2] = q[2]; }
				}
		mix(near, deep, out, deep, w, bias, y, oc, lo, hi);
	}
}

static float ring[5 * 28 * 1024] __attribute__((aligned(16))), line[28 * 1024] __attribute__((aligned(16))), none[1024] __attribute__((aligned(16)));
/** Um bloco inteiro, linha por linha, para tudo caber na memória rápida: abre em mc canais (se ew), filtra cada canal com k x k e fecha em oc. */
EXP void block(const float *x, int size, int ic, const float *ew, const float *eb, int mc, int k, int s, const float *dw, const float *db, const float *pw, const float *pb, float *y, int oc, float lo, float hi, float plo, float phi) {
	int out = (size + s - 1) / s, p = before(size, k, s), is = R8(ic), ready = 0;
	V l = F4(lo), h = F4(hi);
	for (int j = 0; j < out; j++) {
		int last = j * s - p + k - 1;
		if (last > size - 1) last = size - 1;
		if (ew) for (; ready <= last; ready++) mix(x + ready * size * is, is, size, ic, ew, eb, ring + ready % k * size * mc, mc, lo, hi);
		for (int i = 0; i < out; i++) {
			const float *at[25];
			for (int a = 0; a < k; a++) {
				int r = j * s - p + a;
				const float *row = r < 0 || r >= size ? 0 : ew ? ring + r % k * size * mc : x + r * size * is;
				for (int b = 0; b < k; b++) { int c = i * s - p + b; at[a * k + b] = !row || c < 0 || c >= size ? none : row + c * mc; }
			}
			float *d = line + i * mc;
			for (int c = 0; c < mc; c += 8) {
				V r0 = LOAD(db + c), r1 = LOAD(db + c + 4);
				const float *w = dw + c;
				for (int n = 0; n < k * k; n++, w += mc) { const float *q = at[n] + c; r0 = MADD(LOAD(q), LOAD(w), r0); r1 = MADD(LOAD(q + 4), LOAD(w + 4), r1); }
				STORE(d + c, CLAMP(r0)); STORE(d + c + 4, CLAMP(r1));
			}
		}
		if (pw) mix(line, mc, out, mc, pw, pb, y + j * out * R8(oc), oc, plo, phi);
		else { float *d = y + j * out * mc; for (int i = 0; i < out * mc; i += 4) STORE(d + i, LOAD(line + i)); }
	}
}
/** b ganha a; a pode ter menos canais. alpha: o que passa da parte negativa, por canal, se houver. */
EXP void add(const float *a, int ac, float *b, int bc, int n, const float *alpha) {
	V z = F4(0);
	for (; n; n--, a += ac, b += bc)
		for (int c = 0; c < bc; c += 4) {
			V v = LOAD(b + c);
			if (c < ac) v = wasm_f32x4_add(v, LOAD(a + c));
			if (alpha) v = wasm_v128_bitselect(wasm_f32x4_mul(v, LOAD(alpha + c)), v, wasm_f32x4_lt(v, z));
			STORE(b + c, v);
		}
}
EXP void pool(const float *x, int size, int c, float *y) {
	for (int j = 0; j < size; j += 2)
		for (int i = 0; i < size; i += 2)
			for (int k = 0; k < c; k += 4, y += 4) {
				const float *q = x + (j * size + i) * c + k, *r = q + size * c;
				STORE(y, wasm_f32x4_pmax(wasm_f32x4_pmax(LOAD(q), LOAD(q + c)), wasm_f32x4_pmax(LOAD(r), LOAD(r + c))));
			}
}
/** Dobra o tamanho, misturando os vizinhos. */
EXP void twice(const float *x, int size, int c, float *y) {
	for (int j = 0; j < size * 2; j++) {
		int a = (j + 1) / 2 - 1, b = a + 1; float v = j & 1 ? .25f : .75f;
		if (a < 0) a = 0;
		if (b > size - 1) b = size - 1;
		for (int i = 0; i < size * 2; i++) {
			int d = (i + 1) / 2 - 1, e = d + 1; float u = i & 1 ? .25f : .75f;
			if (d < 0) d = 0;
			if (e > size - 1) e = size - 1;
			const float *p = x + (a * size + d) * c, *q = x + (a * size + e) * c, *r = x + (b * size + d) * c, *s = x + (b * size + e) * c;
			V k0 = F4((1 - v) * (1 - u)), k1 = F4((1 - v) * u), k2 = F4(v * (1 - u)), k3 = F4(v * u);
			for (int k = 0; k < c; k += 4, y += 4) STORE(y, MADD(LOAD(s + k), k3, MADD(LOAD(r + k), k2, MADD(LOAD(q + k), k1, wasm_f32x4_mul(LOAD(p + k), k0)))));
		}
	}
}
EXP void mean(const float *x, int n, int c, float *y) {
	V k = F4(1.f / n);
	for (int i = 0; i < c; i += 4) {
		V s = F4(0);
		for (int j = 0; j < n; j++) s = wasm_f32x4_add(s, LOAD(x + j * c + i));
		STORE(y + i, wasm_f32x4_mul(s, k));
	}
}

/** Recorta um quadrado girado da imagem: o ponto (i, j) da saída, de size x size, vem de (x0 + i*xi + j*xj, y0 + i*yi + j*yj).
 *  kind 0: Y, U e V separados (meia resolução); 1: Y e UV juntos; 2: RGBA; 3: BGRA. round: repete a beira; senão, preto fora da imagem. */
EXP void crop(const u8 *p, int kind, int w, int h, int stride, const u8 *u, const u8 *v, int us, float x0, float xi, float xj, float y0, float yi, float yj, int size, int round, float *out) {
	const float K = 1.f / 255;
	for (int j = 0; j < size; j++)
		for (int i = 0; i < size; i++, out += 3) {
			float x = x0 + i * xi + j * xj, y = y0 + i * yi + j * yj;
			if (!round && (x < -.5f || y < -.5f || x > w - .5f || y > h - .5f)) { out[0] = out[1] = out[2] = 0; continue; }
			x = x < 0 ? 0 : x > w - 1.001f ? w - 1.001f : x; y = y < 0 ? 0 : y > h - 1.001f ? h - 1.001f : y;
			int a = (int) x, b = (int) y; float fx = x - a, fy = y - b;
			float k0 = (1 - fx) * (1 - fy), k1 = fx * (1 - fy), k2 = (1 - fx) * fy, k3 = fx * fy;
			if (kind > 1) {
				const u8 *q = p + b * stride + a * 4, *r = q + stride;
				float c[3];
				for (int n = 0; n < 3; n++) c[n] = (q[n] * k0 + q[n + 4] * k1 + r[n] * k2 + r[n + 4] * k3) * K;
				out[0] = c[kind == 3 ? 2 : 0]; out[1] = c[1]; out[2] = c[kind == 3 ? 0 : 2];
			} else {
				const u8 *q = p + b * stride + a, *r = q + stride;
				int at = (b >> 1) * us + (a >> 1) * (kind + 1);
				float l = (q[0] * k0 + q[1] * k1 + r[0] * k2 + r[1] * k3 - 16) * 1.164f, cu = u[at] - 128.f, cv = v[at] - 128.f;
				float c[3] = {l + 1.596f * cv, l - .392f * cu - .813f * cv, l + 2.017f * cu};
				for (int n = 0; n < 3; n++) out[n] = c[n] < 0 ? 0 : c[n] > 255 ? 1 : c[n] * K;
			}
		}
}
/** Desfoca o recorte antes da rede (#266), cada ponto com os vizinhos em 1-2-1, deitado e em pé: no escuro a câmera chuvisca, e sem isto a mão some. A beira fica como está. */
EXP void soft(float *p, int size) {
	static float was[3 * 256], old[3 * 256];
	int n = size * 3;
	for (int j = 0; j < size; j++) {
		float *r = p + j * n;
		for (int i = 0; i < n; i++) old[i] = r[i];
		for (int i = 3; i < n - 3; i++) r[i] = (old[i - 3] + 2 * old[i] + old[i + 3]) * .25f;
	}
	for (int i = 0; i < n; i++) was[i] = p[i];
	for (int j = 1; j < size - 1; j++) {
		float *r = p + j * n;
		for (int i = 0; i < n; i++) { float v = r[i]; r[i] = (was[i] + 2 * v + r[i + n]) * .25f; was[i] = v; }
	}
}
