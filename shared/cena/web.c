#include "scene.h"
void gfx_begin(void); void gfx_end(void);
uint32_t pak[105000];
void *memset(void *d, int c, unsigned long n) { uint8_t *p = d; while (n--) *p++ = c; return d; }
void *memcpy(void *d, const void *s, unsigned long n) { uint8_t *p = d; const uint8_t *q = s; while (n--) *p++ = *q++; return d; }
extern uint32_t out[];
void *pak_at(void) { return pak; }
void *out_at(void) { return out; }
void init(void) { gfx_upload_pak(pak); scene_reset(0); }
void draw(int dt, int mult, int star, int scared, int playing, int beat, int dead) { SceneState s = {.mult = mult, .star = star, .scared = scared, .playing = playing, .beat = beat, .dead = dead}; frame_dt = dt; gfx_begin(); scene_draw(&s); gfx_end(); }
