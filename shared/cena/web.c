#include "scene.h"
#include "assets_gen.h"
void gfx_begin(void); void gfx_end(void);
uint32_t pak[TEXPAK_BYTES / 4];
void *memset(void *d, int c, unsigned long n) { uint8_t *p = d; while (n--) *p++ = c; return d; }
void *memcpy(void *d, const void *s, unsigned long n) { uint8_t *p = d; const uint8_t *q = s; while (n--) *p++ = *q++; return d; }
extern uint32_t out[]; extern float vtx[], rect[]; int gfx_list(void);
void *pak_at(void) { return pak; }
void *out_at(void) { return out; }
void *vtx_at(void) { return vtx; }
void *rect_at(void) { return rect; }
// A web chama uma vez por quadro. flags: 1 star, 2 susto, 4 tocando, 8 fim, 16 solo, 32 canto, 64 lendas, 128 solo vocal; lamp: clarão no horizonte, 0xRRGGBB
extern int view_w;
void width(int w) { view_w = w < 683 ? 683 : w > 1000 ? 1000 : w; }          // antes de init; sem isso, 16:9
void init(void) { gfx_upload_pak(pak); scene_reset(0); }
void draw(int dt, int mult, int beat, int f, int lamp) {
	SceneState s = {.mult = mult, .beat = beat, .star = f & 1, .scared = f >> 1 & 1, .playing = f >> 2 & 1, .dead = f >> 3 & 1, .solo = f >> 4 & 1, .sing = f >> 5 & 1, .haunt = f >> 6 & 1, .lead = f >> 7 & 1, .lamp = RGB(lamp >> 16 & 255, lamp >> 8 & 255, lamp & 255)};
	frame_dt = dt;
	gfx_begin();
	scene_draw(&s);
}
int list(void) { return gfx_list(); }      // figuras do quadro, para o WebGL
void paint(void) { gfx_end(); }           // ou o quadro pintado, em out
