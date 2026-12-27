// "GPU" e GTE do PS1 em software: o bastante para src/scene.c rodar fora do console.
// As posições vêm em 1/SUB de ponto. list() entrega a lista de desenho para o WebGL; paint() pinta aqui mesmo, em 683x240 ou na largura de width().
#include "gfx.h"
#define MAXW 1000
#define FW view_w
#define FH 240
#define OX ((FW - 512) / 2)
#define MAXP 3000
typedef struct { TILE t; int8_t kind; uint8_t flags; int16_t id; uint16_t tpage, clut; int16_t x[4], y[4], u[4], v[4]; Rgb c[4]; int next; } Prim;   // kind 0 tile, 1 cor, 2 textura, 3 folha da Feira
int view_w = 683;
static uint16_t vram[512][1024], fb[FH][MAXW];
static Prim pr[MAXP]; static int np, ot[OTN];
uint32_t out[FH * MAXW];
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
static int lim(double v) { return v < -1024 * SUB ? -1024 * SUB : v > 1023 * SUB ? 1023 * SUB : (int) (v < 0 ? v - .5 : v + .5); }
void gte_rtps(void) {                                     // conta inteira do GTE, mas com a fração que ele joga fora
	double r[3];
	for (int i = 0; i < 3; i++) r[i] = tr[i] + (rm.m[i][0] * v0.vx + rm.m[i][1] * v0.vy + rm.m[i][2] * v0.vz) / 4096.;
	sz = clampi((int) r[2], 0, 65535);
	double q = r[2] * 2 > H ? H / r[2] : 2;
	sxy.vx = lim((ofx + r[0] * q) * SUB);
	sxy.vy = lim((ofy + r[1] * q) * SUB);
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
		if (z >= Z_GROUND + 1) x = x <= 0 ? -OX * SUB : x >= 512 * SUB ? (512 + OX) * SUB : x;     // céu e horizonte vão até a borda da tela larga
		q->x[i] = x + OX * SUB; q->y[i] = p[i].vy;
	}
	return q;
}
static void tex(Prim *q, int id, int u0, int v0, int u1, int v1) {
	const Sprite *s = &spr[id]; q->kind = 2; q->id = id; q->tpage = s->tpage; q->clut = s->clut;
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
	if (x >= (512 + OX) * SUB || x + w <= -OX * SUB || y >= FH * SUB || y + h <= 0) return;
	DVECTOR p[4] = {{x, y}, {x + w, y}, {x, y + h}, {x + w, y + h}};
	Prim *q = add(z); q->kind = 1; q->flags = f | 128;
	for (int i = 0; i < 4; i++) { q->x[i] = p[i].vx + OX * SUB; q->y[i] = p[i].vy; q->c[i] = c; }
	const Sprite *s = &spr[id]; int u0 = s->u, u1 = s->u + s->w; if (f & F_FLIP) { int t = u0; u0 = u1 - 1; u1 = t - 1; }
	tex(q, id, u0, s->v, u1, s->v + s->h);
}
void rect_f(int z, int x, int y, int w, int h, Rgb c, int f) { DVECTOR p[4] = {{x, y}, {x + w, y}, {x, y + h}, {x + w, y + h}}; quad_f(z, p, c, f); }

static const int8_t dit[4][4] = {{-4, 0, -3, 1}, {2, -2, 3, -1}, {-3, 1, -4, 0}, {3, -1, 2, -2}};
__attribute__((always_inline)) static inline int c8(int v) { return v < 0 ? 0 : v > 255 ? 255 : v; }
// Uma linha por vez, com as contas em 16.16: cor e textura só somam de um ponto para o outro.
static void tri(const Prim *q, int a, int b, int c) {
	int x0 = q->x[a] / SUB, y0 = q->y[a] / SUB, x1 = q->x[b] / SUB, y1 = q->y[b] / SUB, x2 = q->x[c] / SUB, y2 = q->y[c] / SUB;
	int area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
	if (!area) return;
	int ly = y0 < y1 ? y0 : y1, hy = y0 > y1 ? y0 : y1;
	if (y2 < ly) ly = y2;
	if (y2 > hy) hy = y2;
	if (ly < 0) ly = 0;
	if (hy > FH) hy = FH;
	const int ex[4] = {x0, x1, x2, x0}, ey[4] = {y0, y1, y2, y0};
	double ia = 65536.0 / area, ax = (y2 - y0) * ia, bx = -(y1 - y0) * ia, ay = -(x2 - x0) * ia, by = (x1 - x0) * ia;
	int tx = (q->tpage & 15) * 64, ty = (q->tpage >> 4 & 1) * 256, bpp = q->tpage >> 7 & 3, tex = q->kind == 2;
	int mode = q->flags & F_ADD, semi = q->flags & (F_ADD | F_HALF), dith = q->flags & 128;
	const uint16_t *pal = vram[q->clut >> 6] + (q->clut & 63) * 16;
	int val[5][3] = {{q->c[a].r, q->c[b].r, q->c[c].r}, {q->c[a].g, q->c[b].g, q->c[c].g}, {q->c[a].b, q->c[b].b, q->c[c].b}, {q->u[a], q->u[b], q->u[c]}, {q->v[a], q->v[b], q->v[c]}};
	int dx[5], dy[5];
	for (int i = 0; i < 5; i++) {
		int d1 = val[i][1] - val[i][0], d2 = val[i][2] - val[i][0];
		dx[i] = (int) (d1 * ax + d2 * bx); dy[i] = (int) (d1 * ay + d2 * by);
	}
	for (int y = ly; y < hy; y++) {
		int l = 1 << 20, r = -(1 << 20);
		for (int i = 0; i < 3; i++) {                        // onde a linha corta cada lado; vale do teto da esquerda ao teto da direita
			int ya = ey[i], yb = ey[i + 1], xa = ex[i], xb = ex[i + 1];
			if (ya == yb) continue;
			if (ya > yb) { int t = ya; ya = yb; yb = t; t = xa; xa = xb; xb = t; }
			if (y < ya || y >= yb) continue;
			int n = (xb - xa) * (y - ya), d = yb - ya, x = xa + (n > 0 ? (n + d - 1) / d : -(-n / d));
			if (x < l) l = x;
			if (x > r) r = x;
		}
		if (l < 0) l = 0;
		if (r > FW) r = FW;
		if (l >= r) continue;
		int v[5];
		for (int i = 0; i < 5; i++) v[i] = (val[i][0] << 16) + dx[i] * (l - x0) + dy[i] * (y - y0) + 64;
		uint16_t *o = &fb[y][l];
		const int8_t *dt = dit[y & 3];
		for (int x = l; x < r; x++, o++, v[0] += dx[0], v[1] += dx[1], v[2] += dx[2], v[3] += dx[3], v[4] += dx[4]) {
			int R = v[0] >> 16, G = v[1] >> 16, B = v[2] >> 16, sm = semi;
			if (tex) {
				int u = v[3] >> 16 & 255;
				const uint16_t *row = vram[(ty + (v[4] >> 16 & 255)) & 511] + tx;
				uint16_t t = bpp == 0 ? pal[row[u >> 2] >> ((u & 3) * 4) & 15] : bpp == 1 ? pal[row[u >> 1] >> ((u & 1) * 8) & 255] : row[u];
				if (!t) continue;
				R = (t & 31) * R >> 4; G = (t >> 5 & 31) * G >> 4; B = (t >> 10 & 31) * B >> 4;
				sm = semi && t >> 15;
			}
			if (tex || dith) { int k = dt[x & 3]; R += k; G += k; B += k; }
			R = c8(R) >> 3; G = c8(G) >> 3; B = c8(B) >> 3;
			if (sm) {
				int r0 = *o & 31, g0 = *o >> 5 & 31, b0 = *o >> 10 & 31;
				if (mode) { R += r0; G += g0; B += b0; if (R > 31) R = 31; if (G > 31) G = 31; if (B > 31) B = 31; }
				else { R = (R + r0) >> 1; G = (G + g0) >> 1; B = (B + b0) >> 1; }
			}
			*o = R | G << 5 | B << 10;
		}
	}
}

// Lista pronta para a placa de vídeo, do fundo para a frente: 4 vértices por figura.
// rect[id] diz onde cada desenho está no atlas em alta (x, y, largura, altura, de 0 a 1); o último é um ponto branco.
// a: 1 cobre, 0 soma, 0.5 meio a meio (a cor já vai pela metade); a figura entra com a cor multiplicada pela transparência.
typedef struct { float x, y, u, v, r, g, b, a; } Vtx;
Vtx vtx[MAXP * 4];
float rect[SPR_COUNT + 1][4];
static const float (*extra)[4];                            // onde está cada desenho na folha do cenário (feira.c), e quantas figuras deste quadro são dela
static int others;
static float lens_k = 1, lens_x, lens_y;                   // aproximação em volta de um ponto da tela; 1 = a cena como é
int gfx_list(void) {
	Vtx *o = vtx;
	others = 0;
	for (int z = OTN - 1; z >= 0; z--) for (int i = ot[z]; i >= 0; i = pr[i].next) {
		const Prim *q = &pr[i];
		const float *w = q->kind == 3 ? extra[q->id] : rect[q->kind == 2 ? q->id : SPR_COUNT];
		others += q->kind == 3;
		float m = q->flags & F_ADD ? 0 : q->flags & F_HALF ? .5f : 1, k = (q->flags & F_HALF ? .5f : 1) / (q->kind >= 2 ? 128 : 255);
		for (int j = 0; j < 4; j++, o++) {
			o->a = m;
			o->u = w[0] + w[2] / 2; o->v = w[1] + w[3] / 2;
			if (!q->kind) {                              // estrela
				o->x = (q->t.x * FW / 512 + (j & 1 ? q->t.w : 0) - lens_x) * lens_k + lens_x; o->y = (q->t.y + (j & 2 ? q->t.h : 0) - lens_y) * lens_k + lens_y;
				o->r = q->t.r * k; o->g = q->t.g * k; o->b = q->t.b * k;
				continue;
			}
			o->x = (q->x[j] / (float) SUB - lens_x) * lens_k + lens_x; o->y = (q->y[j] / (float) SUB - lens_y) * lens_k + lens_y;
			o->r = q->c[j].r * k; o->g = q->c[j].g * k; o->b = q->c[j].b * k;
			if (q->kind == 2) { const Sprite *s = &spr[q->id]; o->u = w[0] + w[2] * (q->u[j] - s->u + (q->flags & F_FLIP ? 1 : 0)) / s->w; o->v = w[1] + w[3] * (q->v[j] - s->v) / s->h; }
			if (q->kind == 3) { o->u = w[0] + w[2] * q->u[j] / 4096; o->v = w[1] + w[3] * q->v[j] / 4096; }
		}
	}
	return (o - vtx) / 4;
}
void gfx_end(void) {
	for (int y = 0; y < FH; y++) for (int x = 0; x < FW; x++) fb[y][x] = 0;
	for (int z = OTN - 1; z >= 0; z--) for (int i = ot[z]; i >= 0; i = pr[i].next) {
		const Prim *q = &pr[i];
		if (!q->kind) {
			int X = q->t.x * FW / 512;
			for (int y = q->t.y; y < q->t.y + q->t.h; y++) for (int x = X; x < X + q->t.w; x++) if (x >= 0 && x < FW && y >= 0 && y < FH) fb[y][x] = q->t.r >> 3 | q->t.g >> 3 << 5 | q->t.b >> 3 << 10;
		} else { tri(q, 0, 1, 2); tri(q, 1, 3, 2); }
	}
	uint32_t *o = out;
	for (int y = 0; y < FH; y++) for (int x = 0; x < FW; x++) { uint16_t c = fb[(int) ((y - lens_y) / lens_k + lens_y)][(int) ((x - lens_x) / lens_k + lens_x)]; int r = c & 31, g = c >> 5 & 31, b = c >> 10 & 31; *o++ = 0xff000000u | (b << 3 | b >> 2) << 16 | (g << 3 | g >> 2) << 8 | (r << 3 | r >> 2); }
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
