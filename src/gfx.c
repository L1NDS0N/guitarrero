#include <stdio.h>
#include <string.h>
#include <psxapi.h>
#include <psxetc.h>
#include "gfx.h"

#define PRIM_BYTES (72 * 1024)

typedef struct {
	DISPENV  disp;
	DRAWENV  draw;
	uint32_t ot[OTN];
	uint8_t  prim[PRIM_BYTES];
} Buffer;

static Buffer   buf[2];
static int      cur;
static uint8_t *next, *limit;       // peças deste quadro: a próxima e o fim do espaço
static uint32_t *ot;
static int      last_vsync;
int frame_dt = 1, frame_no;
int prof_cpu, prof_gpu;            // pior quadro desde o último log, em linhas de vídeo (263 = 1 quadro)
static int hb(void) { static uint16_t t0; uint16_t t = GetRCnt(RCntCNT1); int d = (uint16_t) (t - t0); t0 = t; return d; }

uint32_t rnd(void) {
	static uint32_t s = 0x2545F491;
	s ^= s << 13; s ^= s >> 17; s ^= s << 5;
	return s;
}

void gfx_init(void) {
	ResetGraph(0);
	SetVideoMode(MODE_NTSC);
	InitGeom();
	for (int i = 0; i < 2; i++) {
		SetDefDispEnv(&buf[i].disp, 0, i ? 0 : SCR_H, SCR_W, SCR_H);
		SetDefDrawEnv(&buf[i].draw, 0, i ? SCR_H : 0, SCR_W, SCR_H);
		buf[i].disp.isinter = 0;
		buf[i].draw.isbg = 1;
		buf[i].draw.dtd  = 1;
		setRGB0(&buf[i].draw, 0, 0, 0);
	}
	cur = 0;
	last_vsync = VSync(-1);
	gfx_begin();
	gfx_end();
	gfx_begin();
	gfx_end();
	SetDispMask(1);
}

void gfx_begin(void) {
	ClearOTagR(buf[cur].ot, OTN);
	next = buf[cur].prim;
	limit = next + PRIM_BYTES;
	ot = buf[cur].ot;
}

void gfx_end(void) {
	int c = hb();
	DrawSync(0);
	int g = c + hb();
	if (c > prof_cpu) prof_cpu = c;
	if (g > prof_gpu) prof_gpu = g;
	VSync(0);
	hb();
	int now = VSync(-1);
	frame_dt = clampi(now - last_vsync, 1, 6);
	last_vsync = now;
	frame_no++;
	// buf[cur].disp mostra o outro framebuffer, que a GPU acabou de desenhar.
	PutDispEnv(&buf[cur].disp);
	DrawOTagEnv(&buf[cur].ot[OTN - 1], &buf[cur].draw);
	cur ^= 1;
}

// Dentro deste arquivo entra direto em quem chama: são centenas por quadro
static inline __attribute__((always_inline)) void *prim(int z, int size) {
	static uint8_t spill[64];
	uint8_t *p = next;
	if (p + size > limit)
		return spill;                    // estourou: descarta sem corromper
	next = p + size;
	uint32_t *t = &ot[clampi(z, 0, OTN - 1)];   // elo da lista numa palavra só; o tamanho entra depois, no byte de cima
	*(uint32_t *) p = *t & 0xffffff;
	*t = (uint32_t) p & 0xffffff;
	return p;
}
void *gfx_prim(int z, int size) { return prim(z, size); }

void gfx_upload_pak(const uint32_t *pak) {
	int n = pak[1];
	const uint32_t *p = pak + 2;
	while (n--) {
		TIM_IMAGE t;
		GetTimInfo(p, &t);
		LoadImage(t.crect, t.caddr);
		DrawSync(0);
		LoadImage(t.prect, t.paddr);
		DrawSync(0);
		int clut = p[2] >> 2, img = p[2 + clut] >> 2;   // tamanhos em palavras
		p += 2 + clut + img;
	}
}

static void semi_mode(int z, int flags) {
	// Vai depois na lista (LIFO), então a GPU o executa antes do polígono.
	DR_TPAGE *t = prim(z, sizeof(DR_TPAGE));
	setDrawTPage(t, 0, 1, getTPage(0, (flags & F_ADD) ? 1 : 0, 960, 0));
}

void gfx_blend(int z, int flags) { semi_mode(z, flags); }

static inline uint32_t rgbc(Rgb c, int code) { return c.r | c.g << 8 | c.b << 16 | (uint32_t) code << 24; }
#define XY(p) (*(const uint32_t *) (p))        // DVECTOR: x e y juntos, como a GPU lê

// Escreve o POLY_FT4 em palavras inteiras: em bytes e meias palavras custa quase o dobro
static inline void ft4(int z, const Sprite *s, uint16_t clut, const DVECTOR *p, Rgb c, int flags) {
	uint32_t *q = prim(z, sizeof(POLY_FT4));
	int u0 = s->u, u1 = s->u + s->w, v0 = s->v << 8, v1 = (s->v + s->h) << 8;
	if (flags & F_FLIP) {
		int t = u0;
		u0 = u1 - 1;
		u1 = t > 0 ? t - 1 : 0;
	}
	((uint8_t *) q)[3] = 9;
	q[1] = rgbc(c, flags & (F_ADD | F_HALF) ? 0x2e : 0x2c);
	q[2] = XY(p);     q[3] = u0 | v0 | (uint32_t) clut << 16;
	q[4] = XY(p + 1); q[5] = u1 | v0 | (uint32_t) (s->tpage | (flags & F_ADD ? 1 << 5 : 0)) << 16;
	q[6] = XY(p + 2); q[7] = u0 | v1;
	q[8] = XY(p + 3); q[9] = u1 | v1;
}

void spr_quad(int z, int id, const DVECTOR *p, Rgb c, int flags) {
	ft4(z, &spr[id], spr[id].clut, p, c, flags);
}

void quad_spr(int z, const Sprite *s, const DVECTOR *p, Rgb c, int flags) { ft4(z, s, s->clut, p, c, flags); }

void spr_draw(int z, int id, int x, int y, int w, int h, Rgb c, int flags) {
	if (x >= SCR_W || y >= SCR_H || x + w <= 0 || y + h <= 0)
		return;
	DVECTOR p[4] = {{x, y}, {x + w, y}, {x, y + h}, {x + w, y + h}};
	ft4(z, &spr[id], spr[id].clut, p, c, flags);
}

void quad_f(int z, const DVECTOR *p, Rgb c, int flags) {
	uint32_t *q = prim(z, sizeof(POLY_F4));
	int semi = flags & (F_ADD | F_HALF);
	((uint8_t *) q)[3] = 5;
	q[1] = rgbc(c, semi ? 0x2a : 0x28);
	for (int i = 0; i < 4; i++) q[2 + i] = XY(p + i);
	if (semi && !(flags & F_KEEP)) semi_mode(z, flags);
}

void quad_g(int z, const DVECTOR *p, const Rgb *c, int flags) {
	uint32_t *q = prim(z, sizeof(POLY_G4));
	int semi = flags & (F_ADD | F_HALF);
	((uint8_t *) q)[3] = 8;
	q[1] = rgbc(c[0], semi ? 0x3a : 0x38); q[2] = XY(p);
	q[3] = rgbc(c[1], 0); q[4] = XY(p + 1);
	q[5] = rgbc(c[2], 0); q[6] = XY(p + 2);
	q[7] = rgbc(c[3], 0); q[8] = XY(p + 3);
	if (semi && !(flags & F_KEEP)) semi_mode(z, flags);
}

// Em palavras inteiras, como o ft4
void quad_gt(int z, int id, int u, int v, int w, int h, const DVECTOR *p, const Rgb *c) {
	const Sprite *s = &spr[id];
	uint32_t *q = prim(z, sizeof(POLY_GT4));
	int u0 = u + s->u, u1 = u0 + w - 1, v0 = (v + s->v) << 8, v1 = v0 + ((h - 1) << 8);
	((uint8_t *) q)[3] = 12;
	q[1] = rgbc(c[0], 0x3c); q[2]  = XY(p);     q[3]  = u0 | v0 | (uint32_t) s->clut << 16;
	q[4] = rgbc(c[1], 0);    q[5]  = XY(p + 1); q[6]  = u1 | v0 | (uint32_t) s->tpage << 16;
	q[7] = rgbc(c[2], 0);    q[8]  = XY(p + 2); q[9]  = u0 | v1;
	q[10] = rgbc(c[3], 0);   q[11] = XY(p + 3); q[12] = u1 | v1;
}

void rect_f(int z, int x, int y, int w, int h, Rgb c, int flags) {
	if (!flags && w > 0 && h > 0) {            // cor cheia: o TILE é a peça mais barata da GPU
		uint32_t *q = prim(z, sizeof(TILE));
		((uint8_t *) q)[3] = 3;
		q[1] = rgbc(c, 0x60);
		q[2] = (x & 0xffff) | (uint32_t) y << 16;
		q[3] = w | (uint32_t) h << 16;
		return;
	}
	DVECTOR p[4] = {{x, y}, {x + w, y}, {x, y + h}, {x + w, y + h}};
	quad_f(z, p, c, flags);
}

// Folha de cordel com moldura de xilogravura.
static void tile(int z, int id, int x, int y, int w, int h) {
	const Sprite *s = &spr[id];
	for (int ty = 0; ty < h; ty += s->h)
		for (int tx = 0; tx < w; tx += s->w) {
			Sprite c = *s;
			if (c.w > w - tx) c.w = w - tx;
			if (c.h > h - ty) c.h = h - ty;
			DVECTOR p[4] = {{x + tx, y + ty}, {x + tx + c.w, y + ty}, {x + tx, y + ty + c.h}, {x + tx + c.w, y + ty + c.h}};
			ft4(z, &c, c.clut, p, WHITE, 0);
		}
}

void panel(int z, int x, int y, int w, int h) {
	tile(z, SPR_BORDER_H, x, y, w, 12);
	tile(z, SPR_BORDER_H, x, y + h - 12, w, 12);
	tile(z, SPR_BORDER_V, x, y + 10, 12, h - 20);
	tile(z, SPR_BORDER_V, x + w - 12, y + 10, 12, h - 20);
	tile(z + 1, SPR_PAPER, x + 8, y + 8, w - 16, h - 16);
	rect_f(z + 2, x + 5, y + 5, w, h, RGB(0, 0, 0), F_HALF);
}

int text_w(int font, const char *s, int scale) {
	int w = 0;
	for (; *s; s++)
		w += glyphs[font & 1][(uint8_t) *s].adv;
	return w * scale >> 8;
}

void text_ex(int z, int font, int x, int y, int align, const char *s, Rgb c, int scale, int maxw) {
	int f = font & 1;
	int id = f ? SPR_FONT_L : SPR_FONT_S;
	uint16_t clut = spr[(font & FONT_INK) ? (f ? SPR_FONT_L_INK : SPR_FONT_S_INK) : id].clut;
	int h = f ? FONT_L_H : FONT_S_H;
	if (align != TXT_LEFT) {
		int w = text_w(font, s, scale);
		x -= align == TXT_CENTER ? w / 2 : w;
	}
	if (scale == 256 && !maxw) {               // tamanho natural: SPRT custa bem menos que um polígono
		int any = 0;
		for (; *s; s++) {
			const Glyph *g = &glyphs[f][(uint8_t) *s];
			if (g->w) {
				SPRT *q = prim(z, sizeof(SPRT));
				setSprt(q);
				setRGB0(q, c.r, c.g, c.b);
				setXY0(q, x, y);
				setWH(q, g->w, h);
				setUV0(q, g->u, g->v);
				q->clut = clut;
				any = 1;
			}
			x += g->adv;
		}
		if (any) {                             // entra por último, então a GPU o executa primeiro
			DR_TPAGE *t = prim(z, sizeof(DR_TPAGE));
			setDrawTPage(t, 0, 1, spr[id].tpage);
		}
		return;
	}
	int x0 = x << 8, end = maxw ? x + maxw : 4096;
	for (; *s; s++) {
		const Glyph *g = &glyphs[f][(uint8_t) *s];
		int px = x0 >> 8, pw = g->w * scale >> 8;
		if (px + pw > end)
			break;
		if (g->w) {
			Sprite sp = {g->u, g->v, g->w, h, spr[id].tpage, 0};
			DVECTOR p[4] = {{px, y}, {px + pw, y}, {px, y + (h * scale >> 8)}, {px + pw, y + (h * scale >> 8)}};
			ft4(z, &sp, clut, p, c, 0);
		}
		x0 += g->adv * scale;
	}
}

void text(int z, int font, int x, int y, int align, const char *s, Rgb c) {
	text_ex(z, font, x, y, align, s, c, 256, 0);
}
