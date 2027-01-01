// Traçador de caminhos dos cenários pintados à mão (tools/feira.py e tools/palcos.py): triângulos, lâmpadas e céu, na câmera da cena do jogo.
// clang -O3 -march=native -ffast-math -o raio tools/raio.c -lm -lpthread; raio cena.bin saida.f32 largura altura amostras modo alvo processos [x0 y0 x1 y1]
// modo: 0 luz do céu, 1 lâmpadas, 2 fogo (branco), 3 recorte de um boneco com tudo; saída: r, g, b, a em float por ponto.
#include <math.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
// Os palcos da carreira (tools/palcos.py) mudam a câmera, por -D, e o céu: TARDE, NOITE ou MANHA. Sem nada disso, a praça da Feira
#ifndef EYE
#define EYE 411
#define VIEW_W 625
#define VIEW_H 240
#define VIEW_Y 64
#endif
#if defined TARDE || defined NOITE || defined MANHA
#define PALCO 1
#else
#define PALCO 0
#endif
typedef struct { float x, y, z; } V;
#define V(a, b, c) ((V) {(a), (b), (c)})
static inline V add(V a, V b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V sub(V a, V b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V mul(V a, float k) { return V(a.x * k, a.y * k, a.z * k); }
static inline V had(V a, V b) { return V(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline V unit(V a) { return mul(a, 1 / sqrtf(dot(a, a) + 1e-20f)); }

typedef struct { V p, n, c; float u, v; } Vert;
typedef struct { int a, b, c, mat, tag; } Tri;
typedef struct { int kind, tex; float spec, gloss, scale, thin; V emit; } Mat;      // kind: ver paintwork(); thin: quanto da luz atravessa o pano
typedef struct { V p; float r; V c; int group; } Lamp;
typedef struct { int w, h; uint8_t *px; } Tex;
typedef struct { V lo, hi; int first, n; } Node;               // n = 0: filhos em first e first + 1
static int nv, nt, nm, nl, nx, W, H, SPP, MODE, AIM, X0, Y0, X1, Y1;
static Vert *vt; static Tri *tr; static Mat *mt; static Lamp *lm; static Tex *tx; static Node *bvh; static int *ord, nn;
static float *out;

static void fit(Node *n) {
	n->lo = V(1e30f, 1e30f, 1e30f); n->hi = V(-1e30f, -1e30f, -1e30f);
	for (int i = 0; i < n->n; i++) for (int k = 0; k < 3; k++) {
		V p = vt[(&tr[ord[n->first + i]].a)[k]].p;
		n->lo = V(fminf(n->lo.x, p.x), fminf(n->lo.y, p.y), fminf(n->lo.z, p.z)); n->hi = V(fmaxf(n->hi.x, p.x), fmaxf(n->hi.y, p.y), fmaxf(n->hi.z, p.z));
	}
}
static float mid(int t, int ax) { float s = 0; for (int k = 0; k < 3; k++) s += (&vt[(&tr[t].a)[k]].p.x)[ax]; return s / 3; }
static float area(V a, V b) { V d = sub(b, a); return d.x < 0 ? 0 : d.x * d.y + d.y * d.z + d.z * d.x; }
static void split(int at) {
	Node *n = &bvh[at];
	fit(n);
	if (n->n <= 4) return;
	float best = 1e30f, cut = 0; int ax = -1;
	for (int a = 0; a < 3; a++) {
		float lo = 1e30f, hi = -1e30f;
		for (int i = 0; i < n->n; i++) { float m = mid(ord[n->first + i], a); lo = fminf(lo, m); hi = fmaxf(hi, m); }
		if (hi - lo < 1e-4f) continue;
		struct { V lo, hi; int n; } b[16];
		for (int i = 0; i < 16; i++) { b[i].n = 0; b[i].lo = V(1e30f, 1e30f, 1e30f); b[i].hi = V(-1e30f, -1e30f, -1e30f); }
		for (int i = 0; i < n->n; i++) {
			int t = ord[n->first + i], k = fminf(15, (mid(t, a) - lo) / (hi - lo) * 16);
			b[k].n++;
			for (int j = 0; j < 3; j++) { V p = vt[(&tr[t].a)[j]].p; b[k].lo = V(fminf(b[k].lo.x, p.x), fminf(b[k].lo.y, p.y), fminf(b[k].lo.z, p.z)); b[k].hi = V(fmaxf(b[k].hi.x, p.x), fmaxf(b[k].hi.y, p.y), fmaxf(b[k].hi.z, p.z)); }
		}
		for (int s = 1; s < 16; s++) {
			V l0 = V(1e30f, 1e30f, 1e30f), h0 = V(-1e30f, -1e30f, -1e30f), l1 = l0, h1 = h0; int c0 = 0, c1 = 0;
			for (int i = 0; i < 16; i++) {
				V *l = i < s ? &l0 : &l1, *h = i < s ? &h0 : &h1;
				*(i < s ? &c0 : &c1) += b[i].n;
				*l = V(fminf(l->x, b[i].lo.x), fminf(l->y, b[i].lo.y), fminf(l->z, b[i].lo.z)); *h = V(fmaxf(h->x, b[i].hi.x), fmaxf(h->y, b[i].hi.y), fmaxf(h->z, b[i].hi.z));
			}
			float cost = c0 * area(l0, h0) + c1 * area(l1, h1);
			if (c0 && c1 && cost < best) { best = cost; ax = a; cut = lo + (hi - lo) * s / 16; }
		}
	}
	if (ax < 0) return;
	int i = n->first, j = i + n->n - 1;
	while (i <= j) if (mid(ord[i], ax) < cut) i++; else { int t = ord[i]; ord[i] = ord[j]; ord[j--] = t; }
	int left = i - n->first, kids = nn;
	if (!left || left == n->n) return;
	nn += 2;
	bvh[kids] = (Node) {.first = n->first, .n = left}; bvh[kids + 1] = (Node) {.first = i, .n = n->n - left};
	n->first = kids; n->n = 0;
	split(kids); split(kids + 1);
}

typedef struct { float t, u, v; int tri; } Hit;
static inline float slab(const Node *n, V o, V inv, float far) {
	float a = (n->lo.x - o.x) * inv.x, b = (n->hi.x - o.x) * inv.x, c = (n->lo.y - o.y) * inv.y, d = (n->hi.y - o.y) * inv.y, e = (n->lo.z - o.z) * inv.z, f = (n->hi.z - o.z) * inv.z;
	float t0 = fmaxf(fmaxf(fminf(a, b), fminf(c, d)), fminf(e, f)), t1 = fminf(fminf(fmaxf(a, b), fmaxf(c, d)), fmaxf(e, f));
	return t1 >= fmaxf(t0, 0) && t0 < far ? t0 : 1e30f;
}
// want: -1 tudo; -2 só o cenário, sem os bonecos; n o cenário e o boneco n
static int trace(V o, V d, float far, int want, int any, Hit *h) {
	V inv = V(1 / d.x, 1 / d.y, 1 / d.z);
	int st[96], sp = 0;
	h->t = far; h->tri = -1;
	st[sp++] = 0;
	while (sp) {
		const Node *n = &bvh[st[--sp]];
		if (slab(n, o, inv, h->t) > 1e29f) continue;
		if (!n->n) {
			float a = slab(&bvh[n->first], o, inv, h->t), b = slab(&bvh[n->first + 1], o, inv, h->t);
			if (a < b) { if (b < 1e29f) st[sp++] = n->first + 1; st[sp++] = n->first; }
			else { if (a < 1e29f) st[sp++] = n->first; if (b < 1e29f) st[sp++] = n->first + 1; }
			continue;
		}
		for (int i = 0; i < n->n; i++) {
			int t = ord[n->first + i]; const Tri *q = &tr[t];
			if (q->tag && want != -1 && q->tag != want) continue;
			V a = vt[q->a].p, e1 = sub(vt[q->b].p, a), e2 = sub(vt[q->c].p, a), p = cross(d, e2);
			float det = dot(e1, p);
			if (det > -1e-9f && det < 1e-9f) continue;
			float k = 1 / det; V s = sub(o, a); float u = dot(s, p) * k;
			if (u < 0 || u > 1) continue;
			V r = cross(s, e1); float v = dot(d, r) * k, z = dot(e2, r) * k;
			if (v < 0 || u + v > 1 || z < .02f || z >= h->t) continue;
			if (any && mt[q->mat].kind == 4) continue;           // o vidro da lâmpada não faz sombra
			h->t = z; h->u = u; h->v = v; h->tri = t;
			if (any) return 1;
		}
	}
	return h->tri >= 0;
}

/* ---------------------------------------------------------------- acaso e desenhos */
static inline float rnd(uint32_t *s) { *s ^= *s << 13; *s ^= *s >> 17; *s ^= *s << 5; return (*s >> 8) / 16777216.f; }
static inline float hash(int x, int y, int z) { uint32_t h = x * 374761393u + y * 668265263u + z * 2147483647u; h = (h ^ h >> 13) * 1274126177u; return ((h ^ h >> 16) & 0xffffff) / 16777216.f; }
static float grid(float x, float y, float z) {
	int i = floorf(x), j = floorf(y), k = floorf(z);
	float u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
	float s = 0;
	for (int a = 0; a < 8; a++) s += hash(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2)) * (a & 1 ? u : 1 - u) * (a & 2 ? v : 1 - v) * (a & 4 ? w : 1 - w);
	return s;
}
static float fbm(float x, float y, float z, int n) { float s = 0, a = .5f; for (int i = 0; i < n; i++) { s += a * grid(x, y, z); x = x * 2.03f + 7; y = y * 2.03f + 3; z = z * 2.03f + 1; a *= .5f; } return s; }
static inline float clamp(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
static inline float step(float a, float b, float v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
static V lerp(V a, V b, float k) { return add(mul(a, 1 - k), mul(b, k)); }

#if PALCO
static V sky(V d, int stars) {
	float e = d.y / sqrtf(d.x * d.x + d.z * d.z + 1e-9f), az = d.x / (fabsf(d.z) + .001f), cl = stars && e > 0 ? step(.50f, .74f, fbm(az * 2.2f + 5 + e * 2, e * 9, 3, 6)) * step(.01f, .10f, e) : 0;
#ifdef TARDE
	V low = V(2.1f, .86f, .26f), half = V(1.25f, .56f, .34f), high = V(.26f, .34f, .66f), puff = V(2.2f, 1.05f, .55f);
#elif defined MANHA
	V low = V(1.35f, 1.10f, .84f), half = V(.62f, .80f, .98f), high = V(.24f, .46f, .86f), puff = V(1.7f, 1.6f, 1.5f);
#else
	V low = V(.085f, .070f, .170f), half = V(.030f, .038f, .125f), high = V(.010f, .017f, .070f), puff = V(.075f, .080f, .165f);
#endif
	if (e < -.02f) return mul(low, .25f);
	V c = lerp(e < .14f ? lerp(low, half, step(-.02f, .12f, e)) : lerp(half, high, step(.08f, .48f, e)), puff, cl * .55f);
#ifdef NOITE
	if (stars && d.z > 0) {
		float x = az * 210, y = e * 210, h = hash(floorf(x), floorf(y), 4), u = x - floorf(x) - .5f, v = y - floorf(y) - .5f, m = hypotf(az - MOON_X, e - MOON_Y);
		if (h > .982f) c = add(c, mul(V(.9f, .95f, 1.2f), (1 - cl) * (h - .982f) * 55 * step(.32f, .05f, hypotf(u, v))));
		c = add(c, mul(V(.20f, .24f, .38f), expf(-m * 9)));
		if (m < .052f) c = mul(V(2.6f, 2.5f, 2.1f), .72f + .5f * fbm(az * 60, e * 60, 1, 4));
	}
#endif
	return c;
}
#else
// O céu: fim de tarde virando noite, com o último clarão atrás da serra
static V sky(V d, int stars) {
	float e = d.y / sqrtf(d.x * d.x + d.z * d.z + 1e-9f), az = d.x / (fabsf(d.z) + .001f);
	float set = d.z > 0 ? expf(-(az + .35f) * (az + .35f) * 1.6f) : 0;
	V low = lerp(V(.34f, .13f, .17f), V(1.25f, .40f, .10f), set), half = lerp(V(.085f, .055f, .17f), V(.52f, .17f, .20f), set), high = V(.014f, .022f, .085f);
	if (e < -.02f) return mul(low, .25f);
	V c = e < .085f ? lerp(low, half, step(-.02f, .085f, e)) : lerp(half, high, step(.07f, .24f, e));
	if (stars && e > 0 && e < .6f) {
		float cl = fbm(az * 2.6f + 3 + e * 2, e * 17, 1, 6), m = step(.46f, .72f, cl) * step(.01f, .06f, e);
		c = lerp(c, lerp(V(.085f, .045f, .11f), V(1.25f, .36f, .20f), clamp(set * (1.3f - e * 4.6f), 0, 1)), m * .7f);
	}
	return c;
}
#endif

static V texel(int id, float u, float v) {
	Tex *t = &tx[id];
	float x = clamp(u, 0, .9999f) * t->w - .5f, y = clamp(v, 0, .9999f) * t->h - .5f;
	int i = floorf(x), j = floorf(y); V s = V(0, 0, 0);
	for (int k = 0; k < 4; k++) {
		int a = clamp(i + (k & 1), 0, t->w - 1), b = clamp(j + (k >> 1), 0, t->h - 1); uint8_t *p = t->px + (b * t->w + a) * 3;
		float w = (k & 1 ? x - i : 1 - x + i) * (k & 2 ? y - j : 1 - y + j);
		for (int q = 0; q < 3; q++) (&s.x)[q] += w * powf(p[q] / 255.f, 2.2f);
	}
	return s;
}

// Paralelepípedo: fiadas que nunca casam; devolve a altura e a cor de cada pedra
static float cobble(float x, float z, float *tone) {
	z += 26 * sinf(x * .0032f) + 10 * sinf(x * .011f + z * .004f); x += 9 * sinf(z * .013f);
	float row = floorf(z / 48), fx = x / 66 + .5f * fmodf(fabsf(row), 2) + hash(row, 3, 1) * .5f, col = floorf(fx);
	float u = (fx - col - .5f) * 66, v = (z / 48 - row - .5f) * 48, j = hash(col, row, 5);
	*tone = j;
	u += (hash(col, row, 7) - .5f) * 8; v += (hash(col, row, 9) - .5f) * 7;
	float a = fabsf(u) / (32 - 5 * j), b = fabsf(v) / (23.5f - 4 * hash(col, row, 11)), r = powf(powf(a, 3.2f) + powf(b, 3.2f), .3125f);
	return (1 - step(.80f, 1.04f, r + .10f * fbm(x * .05f, z * .05f, 6, 3))) * (.8f + .4f * j) + .16f * fbm(x * .07f, z * .07f, 2, 4);
}

// Cor e relevo de cada material. kind: 0 madeira pintada, 1 pano, 2 barro e reboco, 3 estampa, 4 lâmpada, 5 chão, 6 casca lustrosa, 7 folha, 8 madeira crua, 9 longe (serra), 10 terra batida
static V surface(const Tri *q, const Hit *h, V p, V *n) {
	const Vert *a = &vt[q->a], *b = &vt[q->b], *c = &vt[q->c]; const Mat *m = &mt[q->mat];
	float w = 1 - h->u - h->v, u = a->u * w + b->u * h->u + c->u * h->v, v = a->v * w + b->v * h->u + c->v * h->v;
	V k = add(add(mul(a->c, w), mul(b->c, h->u)), mul(c->c, h->v)), g = V(0, 0, 0);
	*n = unit(add(add(mul(a->n, w), mul(b->n, h->u)), mul(c->n, h->v)));
	switch (m->kind) {
	case 0: case 8: {                                          // veio ao longo de v; a tinta gasta mostra a madeira
		float s = m->scale, r = fbm(u * .16f * s, v * .012f * s, q->tag + 2, 4), f = fbm(u * .5f * s, v * .02f * s, 5, 3), chip = fbm(p.x * .035f, p.y * .035f + u * .02f, p.z * .035f, 4);
		k = mul(k, .58f + .55f * r + .32f * f);
		if (m->kind == 0) k = lerp(k, mul(V(.42f, .23f, .10f), .5f + f), step(.60f, .66f, chip + .10f * r) * .85f);
		float e = .5f, r2 = fbm((u + e) * .16f * s, v * .012f * s, q->tag + 2, 4);
		g = mul(V(1, .3f, .4f), (r2 - r) * 5);
		break;
	}
	case 1: { float r = fbm(u * .25f, v * .25f, 1, 3); k = mul(k, .80f + .4f * r); g = mul(V(sinf(u * 1.7f), sinf(v * 1.7f), 0), .05f); break; }
	case 2: { float r = fbm(p.x * .05f, p.y * .05f, p.z * .05f, 5); k = mul(k, .62f + .75f * r); float r2 = fbm(p.x * .05f + .06f, p.y * .05f + .06f, p.z * .05f, 5); g = mul(V(1, 1, 0), (r - r2) * 3); break; }
	case 3: k = had(k, texel(m->tex, u, v)); break;
	case 5: {
		float t, t2, e = 2.5f, far = step(1500, 9000, p.z), hh = cobble(p.x, p.z, &t), hx = cobble(p.x + e, p.z, &t2), hz = cobble(p.x, p.z + e, &t2);
		float dirt = step(.42f, .64f, fbm(p.x * .0021f + 9, p.z * .0021f, 4, 5)), gr = fbm(p.x * .02f, p.z * .02f, 8, 5);
		V stone = mul(lerp(V(.17f, .135f, .12f), V(.30f, .22f, .165f), t), .45f + 1.1f * gr), sand = mul(V(.27f, .165f, .095f), .5f + gr);
		k = lerp(lerp(mul(sand, .45f), stone, step(.15f, .6f, hh)), sand, dirt * .85f);
		g = mul(V((hh - hx) / e, 0, (hh - hz) / e), 13 * (1 - dirt * .75f) * (1 - far * .7f));
		float s = fbm(p.x * .012f, p.z * .05f, 21, 4);         // palha e folha pisada
		k = lerp(k, V(.38f, .27f, .11f), step(.66f, .72f, s) * .55f);
		break;
	}
	case 10: {                                                 // a cor do lugar vem dos vértices: estrada clara, mato escuro; aqui, o grão, os torrões e as pedrinhas
		float e = 2.f, gr = fbm(p.x * .016f, p.z * .016f, 8, 6), far = step(1200, 7000, p.z), hh[3];
		for (int i = 0; i < 3; i++) {
			float x = p.x + (i == 1) * e, z = p.z + (i == 2) * e, cx = floorf(x / 34), cz = floorf(z / 34), r = hash(cx, cz, 3), b = 0;
			if (r > .80f) { float q = 3 + 8 * (r - .8f) * 5, u = x - (cx + .3f + .4f * hash(cx, cz, 5)) * 34, w = z - (cz + .3f + .4f * hash(cx, cz, 7)) * 34; b = sqrtf(fmaxf(0, 1 - (u * u + w * w) / (q * q))) * q; }
			hh[i] = b * 1.1f + 16 * fbm(x * .02f, z * .02f, 2, 5) + 5 * fbm(x * .11f, z * .11f, 6, 3);
			if (!i && b > .5f) k = lerp(k, V(.30f, .25f, .21f), .7f);
		}
		k = mul(k, .45f + 1.1f * gr);
		g = mul(V((hh[0] - hh[1]) / e, 0, (hh[0] - hh[2]) / e), 1.3f * (1 - far * .75f));
		break;
	}
	case 6: { float r = fbm(p.x * .12f, p.y * .12f, p.z * .12f, 4); k = mul(k, .75f + .5f * r); break; }
	case 7: { float r = fbm(p.x * .06f, p.y * .06f, p.z * .06f, 4); k = mul(k, .35f + 1.3f * r); break; }
	}
	*n = unit(add(*n, g));
	return k;
}

static V bounce(V n, uint32_t *s) {
	float a = 6.2831853f * rnd(s), r = rnd(s), q = sqrtf(r); V t = unit(cross(fabsf(n.y) < .9f ? V(0, 1, 0) : V(1, 0, 0), n)), b = cross(n, t);
	return unit(add(add(mul(t, cosf(a) * q), mul(b, sinf(a) * q)), mul(n, sqrtf(1 - r))));
}

// Luz direta de uma lâmpada sorteada pelo quanto ela pesa ali
static V direct(V p, V n, V eye, V col, const Mat *m, int mode, uint32_t *s) {
	float sum = 0, pw = 0; int pick = -1;
	for (int i = 0; i < nl; i++) {
		if (mode < 3 && lm[i].group != (mode + 2) % 3) continue;         // 0 lâmpada, 1 fogo, 2 lua, que entra na luz do céu
		V d = sub(lm[i].p, p); float r2 = dot(d, d) + 400, c = dot(d, n) / sqrtf(r2);
		if (c < 0) c = -c * m->thin; else c += .02f;
		float w = c * (lm[i].c.x + lm[i].c.y + lm[i].c.z) / r2;
		if (w <= 0) continue;
		sum += w;
		if (rnd(s) * sum < w) { pick = i; pw = w; }
	}
	if (pick < 0) return V(0, 0, 0);
	const Lamp *l = &lm[pick];
	V j = V(rnd(s) - .5f, rnd(s) - .5f, rnd(s) - .5f), d = sub(add(l->p, mul(j, 2 * l->r)), p);
	float r2 = dot(d, d), r = sqrtf(r2); d = mul(d, 1 / r);
	float c = dot(d, n), side = c > 0 ? 1 : -1;
	if (c < 0) c = -c * m->thin;
	if (c <= 0) return V(0, 0, 0);
	Hit h;
	if (trace(add(p, mul(n, side * .6f)), d, r - l->r - 4, -1, 1, &h)) return V(0, 0, 0);
	V o = mul(col, c);
	if (m->spec > 0 && side > 0) { V hv = unit(add(d, eye)); float q = powf(fmaxf(0, dot(hv, n)), m->gloss) * m->spec * (m->gloss + 8) / 25; o = add(o, V(q, q, q)); }
	return mul(had(o, l->c), sum / pw / (r2 + 400));
}

static V shade(V o, V d, int mode, int want, uint32_t *s, float *alpha) {
	V sum = V(0, 0, 0), k = V(1, 1, 1);
	*alpha = 1;
	for (int b = 0; b < 4; b++) {
		Hit h;
		if (!trace(o, d, 1e9f, b ? -1 : want, 0, &h)) {
			if (want > 0 && !b) *alpha = 0;
			else if (mode == 0 || mode == 3) sum = add(sum, had(k, sky(d, !b)));
			break;
		}
		const Tri *q = &tr[h.tri]; const Mat *m = &mt[q->mat];
		if (want > 0 && !b && q->tag != want) { *alpha = 0; break; }
		V p = add(o, mul(d, h.t)), n, c = surface(q, &h, p, &n);
		if (m->kind == 4) { if (mode == 1 || mode == 3) if (!b) sum = add(sum, had(k, m->emit)); break; }
		if (m->kind == 9) { if (mode == 0 || PALCO && mode == 3) sum = add(sum, had(k, c)); break; }
		V geo = unit(cross(sub(vt[q->b].p, vt[q->a].p), sub(vt[q->c].p, vt[q->a].p)));
		if (dot(geo, d) > 0) geo = mul(geo, -1);
		if (dot(n, geo) < 0) n = mul(n, -1);
		V eye = mul(d, -1), light = V(0, 0, 0);
		light = direct(p, n, eye, c, m, mode, s);
		if (!b && mode != 3) {                                 // o ar da tardinha: o longe clareia na cor do horizonte
			float f = 1 - expf(-fmaxf(0, h.t - 2500) / 21000);
#ifdef NOITE
			if (mode == 0) sum = add(sum, mul(V(.036f, .040f, .095f), f));
#else
			if (mode == 0) sum = add(sum, mul(lerp(V(.105f, .062f, .10f), V(.40f, .16f, .11f), expf(-(d.x + .3f) * (d.x + .3f) * 3)), f));
#endif
			k = mul(k, 1 - f);
		}
		sum = add(sum, had(k, light));
		int through = m->thin > 0 && rnd(s) < m->thin * .5f;
		k = had(k, c);
		float lum = fmaxf(k.x, fmaxf(k.y, k.z));
		if (b == 3 || lum < .01f) break;
		if (through) n = mul(n, -1);
		o = add(p, mul(through ? mul(geo, -1) : geo, .6f)); d = bounce(n, s);
	}
	return sum;
}

static int row; static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static void *work(void *x) {
	(void) x;
	for (;;) {
		pthread_mutex_lock(&lock); int y = row++; pthread_mutex_unlock(&lock);
		if (y >= Y1) return 0;
		for (int px = X0; px < X1; px++) {
			uint32_t s = (y * 7919u + px * 104729u + 1) * 2654435761u | 1;
			for (int i = 0; i < 4; i++) rnd(&s);
			V c = V(0, 0, 0); float a = 0;
			for (int i = 0; i < SPP; i++) {
				float fx = ((px + rnd(&s)) / W - .5f) * VIEW_W, fy = VIEW_Y - (y + rnd(&s)) / H * VIEW_H, al;
				V v = shade(V(0, EYE, 0), unit(V(fx, fy, 256)), MODE, MODE == 3 ? AIM : -2, &s, &al);
				float l = fmaxf(v.x, fmaxf(v.y, v.z)); if (l > 6) v = mul(v, 6 / l);        // sem vaga-lumes
				c = add(c, v); a += al;
			}
			float *o = out + ((y - Y0) * (X1 - X0) + px - X0) * 4; o[0] = c.x / SPP; o[1] = c.y / SPP; o[2] = c.z / SPP; o[3] = a / SPP;
		}
	}
}

int main(int argc, char **argv) {
	FILE *f = fopen(argv[1], "rb"); int hd[5];
	W = atoi(argv[3]); H = atoi(argv[4]); SPP = atoi(argv[5]); MODE = atoi(argv[6]); AIM = atoi(argv[7]);
	fread(hd, 4, 5, f); nv = hd[0]; nt = hd[1]; nm = hd[2]; nl = hd[3]; nx = hd[4];
	vt = malloc(nv * sizeof(Vert)); tr = malloc(nt * sizeof(Tri)); mt = malloc(nm * sizeof(Mat)); lm = malloc(nl * sizeof(Lamp)); tx = malloc(nx * sizeof(Tex));
	fread(vt, sizeof(Vert), nv, f); fread(tr, sizeof(Tri), nt, f); fread(mt, sizeof(Mat), nm, f); fread(lm, sizeof(Lamp), nl, f);
	for (int i = 0; i < nx; i++) { fread(hd, 4, 2, f); tx[i].w = hd[0]; tx[i].h = hd[1]; tx[i].px = malloc(hd[0] * hd[1] * 3); fread(tx[i].px, 3, hd[0] * hd[1], f); }
	fclose(f);
	ord = malloc(nt * 4); for (int i = 0; i < nt; i++) ord[i] = i;
	bvh = malloc(sizeof(Node) * (2 * nt + 2)); nn = 1; bvh[0] = (Node) {.first = 0, .n = nt}; split(0);
	X0 = argc > 12 ? atoi(argv[9]) : 0; Y0 = argc > 12 ? atoi(argv[10]) : 0; X1 = argc > 12 ? atoi(argv[11]) : W; Y1 = argc > 12 ? atoi(argv[12]) : H; row = Y0;
	int size = (X1 - X0) * (Y1 - Y0);
	out = malloc(size * 16);
	int n = argc > 8 ? atoi(argv[8]) : 4; pthread_t th[16];
	for (int i = 0; i < n; i++) pthread_create(&th[i], 0, work, 0);
	for (int i = 0; i < n; i++) pthread_join(th[i], 0);
	f = fopen(argv[2], "wb"); fwrite(out, 16, size, f); fclose(f);
	return 0;
}
