#pragma once
#include <stdint.h>
#include <psxgpu.h>
#include <psxgte.h>
#include <inline_c.h>
#include "assets_gen.h"

#define SCR_W 512
#define SCR_H 240
#define OTN   1024

// Camadas da Ordering Table (0 = frente). A cena 3D usa Z_SCENE + sz/8.
#define Z_TOP    1
#define Z_UI     4
#define Z_PANEL  8
#define Z_FX     13
#define Z_NOTE   17
#define Z_TRAIL  22
#define Z_BOARD  26
#define Z_SCENE  40
#define Z_GROUND (OTN - 12)
#define Z_SKY    (OTN - 2)

#define F_ADD  1   // mistura aditiva
#define F_FLIP 2   // espelha em X
#define F_HALF 4   // 50% de transparência
#define F_KEEP 8   // mistura escolhida por outra peça da mesma camada, posta depois desta (gfx_blend)

typedef struct { uint8_t r, g, b; } Rgb;
#define RGB(r, g, b) ((Rgb) {(r), (g), (b)})
#define WHITE RGB(128, 128, 128)

extern int prof_cpu, prof_gpu;
extern int frame_dt;         // vblanks desde o quadro anterior (1..6)
extern int frame_no;

void  gfx_init(void);
void  gfx_begin(void);
void  gfx_end(void);
void *gfx_prim(int z, int size);
void  gfx_upload_pak(const uint32_t *pak);

void spr_draw(int z, int id, int x, int y, int w, int h, Rgb c, int flags);
void spr_quad(int z, int id, const DVECTOR *p, Rgb c, int flags);  // p: se, sd, ie, id
void quad_spr(int z, const Sprite *s, const DVECTOR *p, Rgb c, int flags);   // desenho fora da lista spr[], como os da HUD
void quad_f(int z, const DVECTOR *p, Rgb c, int flags);
void quad_g(int z, const DVECTOR *p, const Rgb *c, int flags);
// Quadrilátero texturizado com luz por vértice; (u, v, w, h) é um recorte do sprite
void quad_gt(int z, int id, int u, int v, int w, int h, const DVECTOR *p, const Rgb *c);
void gfx_blend(int z, int flags);
void rect_f(int z, int x, int y, int w, int h, Rgb c, int flags);
void panel(int z, int x, int y, int w, int h);

enum { TXT_LEFT, TXT_CENTER, TXT_RIGHT };
int  text_w(int font, const char *s, int scale);
void text(int z, int font, int x, int y, int align, const char *s, Rgb c);
void text_ex(int z, int font, int x, int y, int align, const char *s, Rgb c, int scale, int maxw);
#define INKC RGB(128, 128, 128)
#define FONT_S 0
#define FONT_L 1
#define FONT_INK 2           // soma-se à fonte: versão "tinta" para papel

static inline int clampi(int v, int lo, int hi) { return v < lo ? lo : v > hi ? hi : v; }
static inline Rgb rgb_scale(Rgb c, int k) {   // k em 4.12
	return RGB(clampi(c.r * k >> 12, 0, 255), clampi(c.g * k >> 12, 0, 255), clampi(c.b * k >> 12, 0, 255));
}
uint32_t rnd(void);
