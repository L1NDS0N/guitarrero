// "GPU" e GTE do PS1 em software: o bastante para src/scene.c rodar fora do console.
#include "gfx.h"
#define FW 683
#define FH 240
#define OX ((FW - 512) / 2)
#define MAXP 3000
typedef struct { TILE t; int8_t kind; uint8_t flags; uint16_t tpage, clut; int16_t x[4], y[4], u[4], v[4]; Rgb c[4]; int next; } Prim;   // kind 0 tile, 1 cor, 2 textura
static uint16_t vram[512][1024], fb[FH][FW];
static Prim pr[MAXP]; static int np, ot[OTN];
uint32_t out[FH * FW];
int frame_dt = 1, frame_no;
uint32_t rnd(void) { static uint32_t s = 0x2545F491; s ^= s << 13; s ^= s >> 17; s ^= s << 5; return s; }
static int16_t sn[4096];
int isin(int a) { return sn[a & 4095]; }
int icos(int a) { return sn[(a + 1024) & 4095]; }
static MATRIX rm; static int32_t tr[3], ofx, ofy, H; static SVECTOR v0; static DVECTOR sxy; static int32_t sz;
void gte_SetRotMatrix(const MATRIX *m) { for (int i = 0; i < 9; i++) rm.m[i / 3][i % 3] = m->m[i / 3][i % 3]; }
void gte_SetTransMatrix(const MATRIX *m) { for (int i = 0; i < 3; i++) tr[i] = m->t[i]; }
void gte_SetGeomOffset(int x, int y) { ofx = x; ofy = y; }
void gte_SetGeomScreen(int h) { H = h; }
void gte_ldv0(const SVECTOR *v) { v0 = *v; }
void gte_rtps(void) {
	int32_t r[3];
	for (int i = 0; i < 3; i++) r[i] = tr[i] + ((rm.m[i][0] * v0.vx + rm.m[i][1] * v0.vy + rm.m[i][2] * v0.vz) >> 12);
	sz = clampi(r[2], 0, 65535);
	int64_t q = sz * 2 > H ? (((int64_t) H * 0x20000 / sz) + 1) / 2 : 0x1ffff;
	sxy.vx = clampi(ofx + (int) (clampi(r[0], -32768, 32767) * q >> 16), -1024, 1023);
	sxy.vy = clampi(ofy + (int) (clampi(r[1], -32768, 32767) * q >> 16), -1024, 1023);
}
void gte_stsxy(DVECTOR *o) { *o = sxy; }
void gte_stsz(int32_t *o) { *o = sz; }

static Prim *add(int z) {
	static Prim spill;
	if (np >= MAXP) return &spill;
	z = clampi(z, 0, OTN - 1);
	Prim *p = &pr[np]; p->next = ot[z]; ot[z] = np++; p->kind = 0; p->flags = 0;
	return p;
}
void *gfx_prim(int z, int size) { (void) size; return &add(z)->t; }
void gfx_begin(void) { np = 0; for (int i = 0; i < OTN; i++) ot[i] = -1; }
static Prim *quad(int z, const DVECTOR *p, int flags) {
	Prim *q = add(z); q->kind = 1; q->flags = flags;
	for (int i = 0; i < 4; i++) {
		int x = p[i].vx;
		if (z >= Z_GROUND + 1) x = x <= 0 ? -OX : x >= 512 ? 512 + OX : x;     // céu e horizonte vão até a borda da tela larga
		q->x[i] = x + OX; q->y[i] = p[i].vy;
	}
	return q;
}
static void tex(Prim *q, int id, int u0, int v0, int u1, int v1) {
	const Sprite *s = &spr[id]; q->kind = 2; q->tpage = s->tpage; q->clut = s->clut;
	for (int i = 0; i < 4; i++) { q->u[i] = i & 1 ? u1 : u0; q->v[i] = i & 2 ? v1 : v0; }
}
void quad_f(int z, const DVECTOR *p, Rgb c, int f) { Prim *q = quad(z, p, f); for (int i = 0; i < 4; i++) q->c[i] = c; }
void quad_g(int z, const DVECTOR *p, const Rgb *c, int f) { Prim *q = quad(z, p, f | 128); for (int i = 0; i < 4; i++) q->c[i] = c[i]; }
void quad_gt(int z, int id, int u, int v, int w, int h, const DVECTOR *p, const Rgb *c) {
	Prim *q = quad(z, p, 128); for (int i = 0; i < 4; i++) q->c[i] = c[i];
	u += spr[id].u; v += spr[id].v; tex(q, id, u, v, u + w - 1, v + h - 1);
}
void spr_quad(int z, int id, const DVECTOR *p, Rgb c, int f) {
	Prim *q = quad(z < Z_GROUND ? z : Z_GROUND, p, f | 128); for (int i = 0; i < 4; i++) q->c[i] = c;
	const Sprite *s = &spr[id]; int u0 = s->u, u1 = s->u + s->w; if (f & F_FLIP) { int t = u0; u0 = u1 - 1; u1 = t - 1; }
	tex(q, id, u0, s->v, u1, s->v + s->h);
}
void spr_draw(int z, int id, int x, int y, int w, int h, Rgb c, int f) {
	if (x >= 512 + OX || x + w <= -OX || y >= FH || y + h <= 0) return;
	DVECTOR p[4] = {{x, y}, {x + w, y}, {x, y + h}, {x + w, y + h}};
	Prim *q = add(z); q->kind = 1; q->flags = f | 128;
	for (int i = 0; i < 4; i++) { q->x[i] = p[i].vx + OX; q->y[i] = p[i].vy; q->c[i] = c; }
	const Sprite *s = &spr[id]; int u0 = s->u, u1 = s->u + s->w; if (f & F_FLIP) { int t = u0; u0 = u1 - 1; u1 = t - 1; }
	tex(q, id, u0, s->v, u1, s->v + s->h);
}
void rect_f(int z, int x, int y, int w, int h, Rgb c, int f) { DVECTOR p[4] = {{x, y}, {x + w, y}, {x, y + h}, {x + w, y + h}}; quad_f(z, p, c, f); }

static const int8_t dit[4][4] = {{-4, 0, -3, 1}, {2, -2, 3, -1}, {-3, 1, -4, 0}, {3, -1, 2, -2}};
static inline int c8(int v) { return v < 0 ? 0 : v > 255 ? 255 : v; }
static inline void put(int x, int y, int r, int g, int b, int d, int semi, int mode) {
	if (d) { int k = dit[y & 3][x & 3]; r += k; g += k; b += k; }
	r = c8(r) >> 3; g = c8(g) >> 3; b = c8(b) >> 3;
	uint16_t *o = &fb[y][x];
	if (semi) {
		int R = *o & 31, G = *o >> 5 & 31, B = *o >> 10 & 31;
		if (mode) { r += R; g += G; b += B; if (r > 31) r = 31; if (g > 31) g = 31; if (b > 31) b = 31; }
		else { r = (r + R) >> 1; g = (g + G) >> 1; b = (b + B) >> 1; }
	}
	*o = r | g << 5 | b << 10;
}
static void tri(const Prim *q, int a, int b, int c) {
	int x0 = q->x[a], y0 = q->y[a], x1 = q->x[b], y1 = q->y[b], x2 = q->x[c], y2 = q->y[c];
	int area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
	if (!area) return;
	if (area < 0) { int t = b; b = c; c = t; t = x1; x1 = x2; x2 = t; t = y1; y1 = y2; y2 = t; area = -area; }
	int lx = x0 < x1 ? x0 : x1, hx = x0 > x1 ? x0 : x1, ly = y0 < y1 ? y0 : y1, hy = y0 > y1 ? y0 : y1;
	if (x2 < lx) lx = x2; if (x2 > hx) hx = x2; if (y2 < ly) ly = y2; if (y2 > hy) hy = y2;
	if (lx < 0) lx = 0; if (ly < 0) ly = 0; if (hx > FW) hx = FW; if (hy > FH) hy = FH;
	int A0 = y1 - y2, B0 = x2 - x1, A1 = y2 - y0, B1 = x0 - x2, A2 = y0 - y1, B2 = x1 - x0;
	int e0 = (A0 < 0 || (!A0 && B0 > 0)) ? 1 : 0, e1 = (A1 < 0 || (!A1 && B1 > 0)) ? 1 : 0, e2 = (A2 < 0 || (!A2 && B2 > 0)) ? 1 : 0;
	int tx = (q->tpage & 15) * 64, ty = (q->tpage >> 4 & 1) * 256, bpp = q->tpage >> 7 & 3, cx = (q->clut & 63) * 16, cy = q->clut >> 6;
	int mode = q->flags & F_ADD, semi = q->flags & (F_ADD | F_HALF);
	double ia = 1.0 / area;
#define AT(f, w0, w1, w2) ((q->f[a] * (w0) + q->f[b] * (w1) + q->f[c] * (w2)) * ia)
#define CO(k, w0, w1, w2) ((q->c[a].k * (w0) + q->c[b].k * (w1) + q->c[c].k * (w2)) * ia)
	for (int y = ly; y < hy; y++) {
		int w0 = A0 * (lx - x1) + B0 * (y - y1), w1 = A1 * (lx - x2) + B1 * (y - y2), w2 = A2 * (lx - x0) + B2 * (y - y0);
		for (int x = lx; x < hx; x++, w0 += A0, w1 += A1, w2 += A2) {
			if (w0 < e0 || w1 < e1 || w2 < e2) continue;
			int r = CO(r, (double) w0, (double) w1, (double) w2), g = CO(g, (double) w0, (double) w1, (double) w2), bl = CO(b, (double) w0, (double) w1, (double) w2);
			if (q->kind == 2) {
				int u = (int) (AT(u, (double) w0, (double) w1, (double) w2) + .001) & 255, v = (int) (AT(v, (double) w0, (double) w1, (double) w2) + .001) & 255;
				const uint16_t *row = vram[(ty + v) & 511];
				uint16_t t = bpp == 0 ? vram[cy][cx + (row[tx + (u >> 2)] >> ((u & 3) * 4) & 15)] : bpp == 1 ? vram[cy][(cx + (row[(tx + (u >> 1)) & 1023] >> ((u & 1) * 8) & 255)) & 1023] : row[(tx + u) & 1023];
				if (!t) continue;
				put(x, y, (t & 31) * 8 * r >> 7, (t >> 5 & 31) * 8 * g >> 7, (t >> 10 & 31) * 8 * bl >> 7, 1, semi && t >> 15, mode);
			} else put(x, y, r, g, bl, q->flags & 128, semi, mode);
		}
	}
}
void gfx_end(void) {
	for (int y = 0; y < FH; y++) for (int x = 0; x < FW; x++) fb[y][x] = 0;
	for (int z = OTN - 1; z >= 0; z--) for (int i = ot[z]; i >= 0; i = pr[i].next) {
		const Prim *q = &pr[i];
		if (!q->kind) {
			int X = q->t.x * FW / 512;
			for (int y = q->t.y; y < q->t.y + q->t.h; y++) for (int x = X; x < X + q->t.w; x++) if (x >= 0 && x < FW && y >= 0 && y < FH) put(x, y, q->t.r, q->t.g, q->t.b, 0, 0, 0);
		} else { tri(q, 0, 1, 2); tri(q, 1, 3, 2); }
	}
	for (int i = 0; i < FW * FH; i++) { uint16_t c = fb[i / FW][i % FW]; int r = c & 31, g = c >> 5 & 31, b = c >> 10 & 31; out[i] = 0xff000000u | (b << 3 | b >> 2) << 16 | (g << 3 | g >> 2) << 8 | (r << 3 | r >> 2); }
}
static void load(const uint32_t *p) {                      // bloco TIM: tamanho, x, y, w, h, dados
	const uint16_t *h = (const uint16_t *) (p + 1), *d = h + 4;
	for (int y = 0; y < h[3]; y++) for (int x = 0; x < h[2]; x++) vram[(h[1] + y) & 511][(h[0] + x) & 1023] = *d++;
}
void gfx_upload_pak(const uint32_t *pak) {
	int n = pak[1]; const uint32_t *p = pak + 2;
	while (n--) { int cl = p[2] >> 2, im = p[2 + cl] >> 2; load(p + 2); load(p + 2 + cl); p += 2 + cl + im; }
	for (int i = 0; i < 4096; i++) {                         // seno inteiro por série; dispensa a libm
		double x = (i <= 1024 ? i : i <= 3072 ? 2048 - i : i - 4096) * 3.14159265358979 / 2048, q = x * x;
		sn[i] = (int) (4096 * x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72)))) + (x < 0 ? -.5 : .5));
	}
}
