// HUD: medalhão, botija e placas, barra da música na verga, balança de feira com o galo, garrafa de cachaça, ataques e mensagens. A arte vem de tools/ps1_hud.py.
#include <stdio.h>
#include "play.h"
#include "save.h"
#include "hud_gen.h"

static int K;                                // escala dos objetos em 4.12
#define S(v) ((v) * K >> 12)

/* ---------------------------------------------------------------- peças em conjunto: giram juntas em torno de uma origem */

static int ox, oy, sn;                       // origem do conjunto na tela e seno do giro (4.12, positivo no sentido do relógio)

// Peça girada de sn em torno de (ax, ay), com o canto em (x, y) contado dali. O pixel é estreito: 1,6 em X = 1 em Y
static void turned(int z, const Sprite *s, int ax, int ay, int x, int y, int sn, Rgb c, int flags) {
	int x0 = S(x), y0 = S(y), x1 = S(x + s->w), y1 = S(y + s->h);
	int kx = sn * 13 >> 3, ky = sn * 5 >> 3;
	int a0 = y0 * kx >> 12, a1 = y1 * kx >> 12, b0 = x0 * ky >> 12, b1 = x1 * ky >> 12;
	DVECTOR p[4] = {{ax + x0 - a0, ay + y0 + b0}, {ax + x1 - a0, ay + y0 + b1}, {ax + x0 - a1, ay + y1 + b0}, {ax + x1 - a1, ay + y1 + b1}};
	quad_spr(z, s, p, c, flags);
}
static void part(int z, int id, int dx, int dy, Rgb c, int flags) {
	const HudSpr *h = &hud_spr[id];
	turned(z, &h->s, ox, oy, h->x + dx, h->y + dy, sn, c, flags);
}
static void glow(int z, int x, int y, int w, int h, Rgb c) {   // centro e tamanho, já na escala do conjunto
	spr_draw(z, SPR_GLOW, ox + S(x) - S(w) / 2, oy + S(y) - S(h) / 2, S(w), S(h), c, F_ADD);
}

/* ---------------------------------------------------------------- estado: o que cada peça faz (o mesmo de web/js/props.js) */

enum { WOOD, FIRE, EMBER, COAL };            // o que há no prato
enum { CALM, PROUD, SING, LOW };             // galo
#define UPPER 620
#define LIGHT 900
#define SING_MS 1400
#define SING_GAP 20000
#define FALL 520                             // ms da queda da moeda

typedef struct {
	int needle;                              // 0..ROCK_MAX em 4 bits de fração
	int lit, coal, fire, logs, cock, sang_at;
	int gold, hits, misses;
	struct { int t, big, dx; } coin[2];
	uint32_t gap[2];                         // 64 trechos da música: 1 = teve erro
} Hud;
static Hud hud[2];

void hud_reset(void) {
	for (int i = 0; i < 2; i++) hud[i] = (Hud) {.needle = ROCK_MAX * 8, .logs = 3, .sang_at = -SING_GAP, .coin = {{-FALL}, {-FALL}}};
}

static int ease(int ms) { return g.dt * 8192 / (2 * ms + g.dt); }   // fração do caminho andada neste quadro, 4.12

static void scale_step(Hud *h, const Player *p, int rock) {
	h->needle += (rock * 16 - h->needle) * ease(130) >> 12;
	if (!h->lit && rock >= LIGHT) {
		h->lit = 1;
		if (g.now - h->sang_at >= SING_GAP) h->sang_at = g.now;
	}
	if (h->lit && rock < ROCK_RED) h->coal = 1;
	if (h->coal && rock >= ROCK_RED) h->lit = h->coal = 0;       // lenha nova
	h->fire = !h->lit ? WOOD : h->coal ? COAL : rock > UPPER ? FIRE : EMBER;
	h->logs = clampi((rock * 6 + ROCK_MAX - 1) / ROCK_MAX, 1, 6);
	h->cock = g.now - h->sang_at < SING_MS ? SING : h->fire == FIRE ? PROUD : rock < ROCK_RED ? LOW : CALM;
}

/* ---------------------------------------------------------------- balança de feira: o ponteiro é a leitura exata; lenha e galo reforçam */

#define NEEDLE_Y 32                          // o pino do ponteiro, contado do eixo do travessão
static void draw_scale(Player *p, Hud *h, int x, int y) {
	static const int8_t at[6][2] = {{0, -2}, {0, 0}, {0, 2}, {1, -1}, {1, 1}, {2, 0}};   // andar e meio passo para o lado de cada acha
	int rock = *rock_of(p), r = h->needle >> 4, down = (r - 500) / 100, blue = p->sp_on, z = Z_UI + 3;
	ox = x; oy = y; sn = 0;
	if (rock < ROCK_RED && (frame_no & 16)) glow(z, 0, NEEDLE_Y - 8, 84, 40, RGB(150, 24, 8));
	part(z, H_STUD, -4, NEEDLE_Y - 2, WHITE, 0);
	int a = clampi((r - 500) * 2048 / ROCK_MAX, -860, 860) + (isin(frame_no * 300) * 14 >> 12), s = isin(a), c = icos(a);
	int cx = x, cy = y + S(NEEDLE_Y), tx = cx + (s * S(33) >> 12), ty = cy - (c * S(20) >> 12), nx = c * S(3) >> 12, ny = s * S(2) >> 12;
	int ux = c >> 12, uy = s >> 11;            // na ponta, um ponto de grossura
	DVECTOR q[4] = {{tx - ux, ty - uy}, {tx + ux + 1, ty + 1}, {cx - nx, cy - ny}, {cx + nx + 1, cy + ny + 1}};
	quad_f(z, q, RGB(24, 10, 8), 0);
	DVECTOR q2[4] = {{tx + 2, ty + 1}, {tx + 4, ty + 2}, {cx - nx + 2, cy - ny + 1}, {cx + nx + 3, cy + ny + 2}};
	quad_f(z, q2, RGB(0, 0, 0), F_HALF);
	sn = -down * 205;                        // o travessão desce o que o prato desce
	part(z, H_COCK0 + h->cock, 0, h->cock == SING && (frame_no & 8) ? -2 : 0, WHITE, 0);
	part(z, H_BEAM, 0, 0, WHITE, 0);
	sn = 0;
	part(z, H_BASE, 0, 0, WHITE, 0);
	int fx = M_S_FIRE_X, fy = M_S_FIRE_Y + down;
	if (h->fire == FIRE) {
		int f = (frame_no / 5 + p->side * 2) % 6;
		spr_draw(z, (blue ? SPR_BONFIRE_SP0 : SPR_BONFIRE0) + f, x + S(fx - 18), y + S(fy - 26), S(36), S(33), RGB(150, 150, 150), F_ADD);
	} else if (h->fire == EMBER)
		glow(z, fx, fy + 2, 36, 18, rgb_scale(RGB(150, 44, 10), 3300 + (isin(frame_no * 26) * 700 >> 12)));
	else if (h->fire == COAL)                // fumaça
		for (int i = 0; i < 2; i++) {
			int k = (frame_no * 2 + i * 48) % 96;
			glow(z, fx + (isin(k * 60) * 3 >> 12), fy - k / 4, 12 + k / 6, 8 + k / 9, rgb_scale(RGB(70, 66, 64), isin(k * 21)));
		}
	for (int i = h->logs - 1; i >= 0; i--)
		part(z, H_LOG0 + h->fire, at[i][1] * (M_S_LOG_X_X - M_S_LOG_X) / 2, down + at[i][0] * (M_S_LOG_Z_Y - M_S_LOG_Y), WHITE, 0);
	part(z, H_PLATE1, 0, -down, WHITE, 0);
	part(z, H_PLATE0, 0, down, WHITE, 0);
}

/* ---------------------------------------------------------------- medalhão do multiplicador, botija e placas */

static void spr_at(int z, int id, int x, int y, int w, int h, Rgb c) {
	DVECTOR p[4] = {{x, y}, {x + w, y}, {x, y + h}, {x + w, y + h}};
	quad_spr(z, &hud_spr[id].s, p, c, 0);
}

static void jar_step(Hud *h, const Player *p) {
	static const uint8_t star[5] = {0, 50, 70, 85, 95};          // ouro pelas notas acertadas, nos degraus das estrelas
	int pct = p->nnotes ? p->hits * 100 / p->nnotes : 0;
	h->gold = 0;
	if (p->hits) while (h->gold < 5 && pct >= star[h->gold]) h->gold++;
	for (int i = 0; i < 2; i++)
		if (p->hits > h->hits && g.now - h->coin[i].t >= FALL) {   // no máximo duas no ar
			h->coin[i].t = g.now;
			h->coin[i].big = p->level >= 3;
			h->coin[i].dx = p->hits % 3 * 8 - 8;
			break;
		}
	h->hits = p->hits;
}

static void draw_wheel(Player *p, int x, int y) {
	static const int8_t at[10][2] = {{0, -13}, {13, -11}, {20, -4}, {20, 4}, {13, 11}, {0, 13}, {-13, 11}, {-20, 4}, {-20, -4}, {-13, -11}};
	static const Rgb mc[4] = {{128, 118, 98}, {150, 134, 50}, {92, 150, 78}, {170, 112, 52}};
	char t[16];
	int cx = x + S(29), cy = y + S(18), z = Z_UI + 3;
	sprintf(t, "%dx", play_mult(p));
	int w = text_w(FONT_L, t, 256), fit = w > 45 ? 36 * 256 / w : 205;
	fit = S(fit);
	text_ex(Z_UI, FONT_L, cx + 1, cy - (FONT_L_H * fit >> 9), TXT_CENTER, t, mc[clampi(p->level, 0, 3)], fit, 0);
	for (int i = play_leds(p) - 1; i >= 0; i--)
		if (i < 10) spr_at(z, H_STUD, cx + S(at[i][0]) - S(4), cy + S(at[i][1]) - S(2), S(8), S(5), RGB(168, 132, 70));
	spr_at(z, H_WHEEL, x, y, S(58), S(36), WHITE);
	if (p->up_flash > 0) {                     // dobrou: clarão atrás do medalhão
		spr_draw(z, SPR_GLOW, x - S(16), y - S(10), S(90), S(56), rgb_scale(RGB(200, 100, 30), p->up_flash * 100), F_ADD);
		p->up_flash -= frame_dt;
	}
}

static Rgb row_rgb(const Player *p) { return p->combo >= 50 ? RGB(128, 106, 40) : RGB(128, 118, 98); }
static void draw_jar(Player *p, Hud *h) {        // só no solo: placas, pote, ouro e moedas caindo
	char t[16];
	int z = Z_UI + 3;
	sprintf(t, "%d", p->score);
	text(Z_UI, FONT_S, 61, 221, TXT_CENTER, t, RGB(128, 118, 98));
	sprintf(t, "%d", p->combo);
	text_ex(Z_UI, FONT_S, 34, 203, TXT_CENTER, t, row_rgb(p), p->combo > 999 ? 200 : 256, 0);
	spr_at(z, H_SCORE, 14, 221, 94, 17, WHITE);
	spr_at(z, H_ROW, 14, 203, 94, 17, WHITE);
	K = 4096; ox = 61; oy = 169; sn = 0;
	if (h->gold) part(z, H_GOLD1 + h->gold - 1, 0, 0, WHITE, 0);
	for (int i = 0; i < 2; i++) {
		int k = g.now - h->coin[i].t;
		if (k < 0 || k >= FALL) continue;
		k = k * 4096 / FALL;
		int w = h->coin[i].big ? 18 : 12, f = (frame_no / 3 + i) & 1, hh = (f ? 6 : 8) * w / 12;
		spr_at(z, H_COIN0 + f, ox + h->coin[i].dx - w / 2, 124 + ((oy - 124) * (k * k >> 12) >> 12) - hh / 2, w, hh, WHITE);
	}
	part(z, H_POT, 0, 0, WHITE, 0);
}

/* ---------------------------------------------------------------- verga e barra: a altura é a duração da nota */

#define BAR_RATE 1713                        // pontos da tela por ms, em 16 bits de fração: 392 pontos = 15 s
#define BAR_MAX  48                          // barrinhas por quadro

static void lintel(int x0, int x1) {
	for (int x = x0; x < x1;) {
		Sprite s = hud_spr[H_LINTEL].s;
		int u = x % s.w, w = clampi(s.w - u, 0, x1 - x);
		s.u += u; s.w = w;
		DVECTOR p[4] = {{x, 0}, {x + w, 0}, {x, s.h}, {x + w, s.h}};
		quad_spr(Z_UI + 2, &s, p, WHITE, 0);
		x += w;
	}
}

static int tall(int ms) {                    // 13 * (ms / 1000) ^ 0,6: curta e longa se distinguem sem as curtas sumirem
	static const uint8_t h[17] = {2, 3, 4, 5, 6, 7, 7, 8, 9, 9, 10, 11, 11, 12, 12, 13, 13};
	return h[clampi((ms + 32) >> 6, 0, 16)];
}

static void draw_bar(Player *p, Hud *h, int x, int w) {
	static const uint8_t cut[4] = {0, 11, 61, 72};               // as pontas da moldura ficam; o meio estica
	int x0 = x + 7, x1 = x + w - 7, base = 15, z = Z_UI + 1, left = BAR_MAX, i = p->first;
	rect_f(z, x1 - 1, 3, 1, 12, RGB(255, 232, 170), 0);
	while (i < p->nnotes && (int) p->notes[i].ms <= g.now + WINDOW) i++;
	for (i--; i >= 0 && left > 0; i--) {
		const Note *n = &p->notes[i];
		int u = x1 - 5 - ((g.now - (int) n->ms) * BAR_RATE >> 16);
		if (u < x0) break;
		if (!p->state[i]) continue;
		if (u > x1 - 5) u = x1 - 5;
		for (int l = 0; l < p->lanes; l++) {
			if (!(n->mask >> l & 1)) continue;
			int full = tall(n->sustain), top = full;
			if (p->state[i] == 1 && n->sustain) top = p->hold[l] == i ? tall(g.now - (int) n->ms) : p->got[i] > 220 ? full : tall(n->sustain * p->got[i] >> 8);
			if (p->state[i] == 2) rect_f(z, u, base - full, 4, full, RGB(98, 84, 78), 0);
			else {
				rect_f(z, u, base - top, 4, top, lane_rgb[l], 0);
				if (top < full - 1 && p->hold[l] != i) rect_f(z, u, base - full, 4, full - top - 1, RGB(98, 84, 78), 0);   // soltou antes: o resto fica apagado
			}
			u += 5; left--;
			if (u > x1 - 4) break;
		}
	}
	// A música inteira, numa linha fina com falhas onde houve erro
	int len = g.song->length_ms, all = x1 - x0, at = clampi(g.now, 0, len) / 64 * all / (len / 64 + 1);
	rect_f(z, x0 + at - 1, 16, 2, 3, RGB(255, 244, 206), 0);
	if (p->misses > h->misses) h->gap[clampi(at * 64 / all, 0, 63) >> 5] |= 1u << (at * 64 / all & 31);
	h->misses = p->misses;
	for (int a = 0, b; a < 64; a = b) {
		int bad = h->gap[a >> 5] >> (a & 31) & 1;
		for (b = a + 1; b < 64 && (int) (h->gap[b >> 5] >> (b & 31) & 1) == bad; b++);
		int xa = a * all / 64, xb = b * all / 64;
		if (xa >= at) break;
		rect_f(z, x0 + xa, 17, (xb < at ? xb : at) - xa, 1, bad ? RGB(90, 60, 48) : RGB(238, 176, 78), 0);
	}
	for (int k = 0; k < 3; k++) {
		Sprite s = hud_spr[H_FRAME].s;
		int a = k == 0 ? x : k == 1 ? x + 11 : x + w - 11, b = k == 0 ? x + 11 : k == 1 ? x + w - 11 : x + w;
		s.u += cut[k]; s.w = cut[k + 1] - cut[k];
		DVECTOR q[4] = {{a, 0}, {b, 0}, {a, s.h}, {b, s.h}};
		quad_spr(Z_UI + 2, &s, q, WHITE, 0);
	}
}

// Garrafa de cachaça: âmbar enquanto enche; no ponto de usar, pega fogo-fátuo.
static void draw_bottle(Player *p, int x, int y) {
	int h = p->sp * 80 / SP_MAX, ready = p->sp >= SP_MIN || p->sp_on;
	int pul = ready ? 3400 + (isin(frame_no * 160) * 690 >> 12) : 3300;
	Rgb e0 = rgb_scale(ready ? RGB(120, 230, 255) : RGB(255, 190, 70), pul), e1 = rgb_scale(ready ? RGB(10, 60, 220) : RGB(200, 84, 10), pul);
	if (p->sp > p->last_sp) p->pour = 40;
	p->last_sp = p->sp;
	p->pour = clampi(p->pour - frame_dt, 0, 40);
	spr_draw(Z_UI + 1, SPR_BICA, x, y - S(13), S(34), S(22), WHITE, 0);
	int lvl = 98 - h, drip = (frame_no * 3) % 150;
	if (p->pour) {                             // fio de cachaça caindo da bica
		rect_f(Z_UI + 2, x + S(14), y + S(6), 2, S(lvl - 6), RGB(190, 130, 50), F_ADD);
		spr_draw(Z_UI + 2, SPR_SPARK, x + S(9) + (frame_no & 3), y + S(lvl - 4), S(9), S(7), RGB(150, 110, 60), F_ADD);
	} else if (6 + drip < lvl)
		rect_f(Z_UI + 2, x + S(14), y + S(6 + drip), 2, 3, RGB(220, 160, 80), F_ADD);
	spr_draw(Z_UI + 3, SPR_ROTULO, x + S(7), y + S(38), S(16), S(58), RGB(92, 86, 78), 0);
	spr_draw(Z_UI + 3, SPR_BOTTLE, x, y, S(30), S(104), WHITE, 0);
	if (h) {
		int bot = y + S(98), lv = y + S(lvl), sho = y + S(37), wob = isin(frame_no * 90) >> 11;
		int neck = lv < sho, bt = neck ? sho : lv;   // corpo largo; acima do ombro, o gargalo
		DVECTOR q[4] = {{x + S(5), bt + (neck ? 0 : wob)}, {x + S(25), bt - (neck ? 0 : wob)}, {x + S(5), bot}, {x + S(25), bot}};
		Rgb c[4] = {e0, e0, e1, e1};
		quad_g(Z_UI + 2, q, c, F_ADD);
		if (neck) {
			DVECTOR n[4] = {{x + S(13), lv}, {x + S(17), lv}, {x + S(5), sho}, {x + S(25), sho}};
			Rgb g4[4] = {e0, e0, e0, e0};
			quad_g(Z_UI + 2, n, g4, F_ADD);
		}
		rect_f(Z_UI + 2, x + S(neck ? 12 : 5), lv, S(neck ? 6 : 20), 1, RGB(120, 160, 160), F_ADD);
		int fh = clampi(S(h), S(12), S(60));
		if (ready) spr_draw(Z_UI + 2, SPR_HIT_SP0 + (frame_no / 4 & 3), x + S(4), bot - fh, S(22), fh, rgb_scale(RGB(90, 90, 90), pul), F_ADD);
	}
	spr_draw(Z_UI + 1, SPR_GLASS, x, y, S(30), S(104), WHITE, F_ADD);
	if (ready || p->sp_flash)
		spr_draw(Z_UI + 3, SPR_GLOW, x - S(35), y - S(12), S(100), S(130), rgb_scale(RGB(30, 90, 160), pul), F_ADD);
}

// Três ganchos com os ataques guardados; o de baixo é o próximo a sair.
static void draw_powers(Player *p, int x) {
	for (int i = 0; i < 3; i++) {
		int y = 212 - i * 24, next = i == 0 && p->npow;
		rect_f(Z_UI + 3, x + 1, y + 1, 26, 18, RGB(16, 10, 10), F_HALF);
		if (i < p->npow)
			spr_draw(Z_UI + 2, SPR_POW_BREU + p->pow[i], x, y, 28, 20, next && (frame_no & 16) ? RGB(160, 150, 140) : RGB(118, 114, 110), 0);
		if (next || (p->sp_flash && i == p->npow - 1))
			spr_draw(Z_UI + 3, SPR_GLOW, x - 10, y - 8, 48, 36, RGB(120, 60, 16), F_ADD);
	}
}

// Letra: verso atual e, em tom suave, o próximo. Em tela dividida o topo é das placas; vai só o atual, no rodapé.
static int lyrics_on(void) { return lyrics->count && !save.no_lyrics; }
static void draw_lyrics(void) {
	int i = g.lyr_i, n = lyrics->count;
	if (i >= n) return;
	int on = g.now >= (int) lyrics->line[i].start, nx = on ? i + 1 : i;
	if (on) text(Z_TOP, FONT_S, 256, g.split ? 221 : 22, TXT_CENTER, lyrics->line[i].text, RGB(150, 136, 92));
	if (!g.split && nx < n && (int) lyrics->line[nx].start - g.now < 6000)
		text(Z_TOP, FONT_S, 256, 37, TXT_CENTER, lyrics->line[nx].text, RGB(88, 84, 92));
}

static void draw_msg(Player *p) {
	if (p->msg_t <= 0) return;
	int pop = p->msg_t - p->msg_t0 + 10, s = pop > 0 ? 256 + pop * 10 : 256;
	int dy = 15, y = (g.split ? 120 : lyrics_on() ? 56 : 40) - (p->msg_t < 20 ? (20 - p->msg_t) >> (lyrics_on() ? 2 : 0) : 0);
	if (p->msg.n > 1 && g.split) y -= dy / 2;
	lines_draw(&p->msg, Z_TOP, 0, g.split ? p->side ? 408 : 104 : 256, y, TXT_CENTER, dy, p->sp_on ? RGB(90, 126, 140) : RGB(140, 112, 48), s);
}

// Jogar sem ouvir: a borda acende na batida, mais forte no compasso, e o erro aparece escrito.
Rgb hud_light;
static void draw_silent(void) {
	static int beat, at, strong;
	int ms = g.beats[g.beat_i] & 0x7fffffff;
	if (g.now < at) at = -1000;                // música nova
	if (g.beat_i != beat) {
		beat = g.beat_i;
		if (g.now - ms < 150 && ms - at >= 334) {  // no máximo 3 por segundo (fotossensibilidade)
			at = ms;
			strong = g.beats[beat] >> 31;
			printf("[PULSO] t=%d forte=%d\n", g.now, strong);
		}
	}
	int k = 4096 - (g.now - at) * 4096 / 320;
	hud_light = RGB(0, 0, 0);
	if (k > 0 && k <= 4096) {
		Rgb c = rgb_scale(pl[0].sp_on ? RGB(24, 52, 80) : RGB(80, 50, 16), strong ? k : k * 9 >> 4), o = RGB(0, 0, 0);
		hud_light = rgb_scale(c, 10000);
		DVECTOR l[4] = {{0, 0}, {38, 0}, {0, SCR_H}, {38, SCR_H}}, r[4] = {{SCR_W - 38, 0}, {SCR_W, 0}, {SCR_W - 38, SCR_H}, {SCR_W, SCR_H}};
		DVECTOR t[4] = {{0, 0}, {SCR_W, 0}, {0, 18}, {SCR_W, 18}}, b[4] = {{0, SCR_H - 18}, {SCR_W, SCR_H - 18}, {0, SCR_H}, {SCR_W, SCR_H}};
		Rgb cl[4] = {c, o, c, o}, cr[4] = {o, c, o, c}, ct[4] = {c, c, o, o}, cb[4] = {o, o, c, c};
		quad_g(Z_PANEL, l, cl, F_ADD); quad_g(Z_PANEL, r, cr, F_ADD);
		quad_g(Z_PANEL, t, ct, F_ADD); quad_g(Z_PANEL, b, cb, F_ADD);
	}
	for (int i = 0; i <= g.split; i++)
		if (pl[i].iuh) text(Z_UI, g.split ? FONT_S : FONT_L, g.split ? i ? 408 : 104 : 92, g.split ? 148 : 128, TXT_CENTER, "IUUUH!", rgb_scale(RGB(150, 76, 56), clampi(pl[i].iuh * 300, 0, 4096)));
}

static const char *side_name(int i) {
	if (!i) return "J1";
	if (!pl[1].cpu) return "J2";
	return g.su.boss == BOSS_LOBO ? "LOBISOMEM" : g.su.boss == BOSS_MULA ? "MULA" : "CPU";
}

// Tela dividida: medalhão, seguidas e pontos num bloco de 90 por 45
static void draw_side(Player *p, int x, int y) {
	char t[16];
	K = 3072;
	draw_wheel(p, x, y);
	sprintf(t, "%d", p->combo);
	text(Z_UI, FONT_S, x + 67, y + 6, TXT_CENTER, t, row_rgb(p));
	spr_at(Z_UI + 3, H_SCORE, x + 45, y + 6, 45, 16, WHITE);
	sprintf(t, "%d", p->score);
	text(Z_UI, FONT_S, x + 45, y + 28, TXT_CENTER, t, RGB(128, 118, 98));
	spr_at(Z_UI + 3, H_SCORE, x, y + 28, 90, 16, WHITE);
}

void hud_draw(void) {
	char t[32];
	int now = g.now;
	for (int i = 0; i <= g.split; i++) {
		scale_step(&hud[i], &pl[i], *rock_of(&pl[i]));
		jar_step(&hud[i], &pl[i]);
	}
	if (g.split) {
		draw_bar(&pl[0], &hud[0], 24, 212); draw_bar(&pl[1], &hud[1], 276, 212);
		lintel(0, 24); lintel(236, 276); lintel(488, SCR_W);
	} else {
		draw_bar(&pl[0], &hud[0], 56, 400);
		lintel(0, 56); lintel(456, SCR_W);
	}
	if (save.silent) draw_silent(); else hud_light = RGB(0, 0, 0);
	if (!g.split) {
		K = 4096;
		draw_wheel(&pl[0], 14, 19);
		draw_jar(&pl[0], &hud[0]);
		draw_bottle(&pl[0], 474, 78);
		if (pl[0].sp >= SP_MIN && !pl[0].sp_on && (frame_no & 32))
			text(Z_UI, FONT_S, 508, 48, TXT_RIGHT, "Select!", RGB(80, 120, 140));
		K = 4096;
		draw_scale(&pl[0], &hud[0], 446, 202);
	} else {
		int coop = g.su.mode == M_COOP;
		for (int i = 0; i < 2; i++) {
			Player *p = &pl[i];
			draw_side(p, i ? 408 : 14, 20);
			text_ex(Z_UI, FONT_S, i ? 508 : 4, 66, i ? TXT_RIGHT : TXT_LEFT, side_name(i), i ? RGB(128, 84, 60) : RGB(70, 116, 128), 230, 0);
			if (coop) {
				K = 2900;
				draw_bottle(p, i ? 384 : 106, 16);
				if (p->sp_want && (frame_no & 8)) text(Z_UI, FONT_S, i ? 398 : 114, 92, TXT_CENTER, "BORA!", RGB(80, 124, 140));
			} else {
				K = 2900;
				draw_scale(p, &hud[i], i ? 370 : 142, 40);
				draw_powers(p, i ? 281 : 203);
			}
		}
		if (coop) {
			K = 4096;
			draw_scale(&pl[0], &hud[0], 256, 180);   // acima da letra, que fica no rodapé
			if (pl[0].sp >= SP_MIN && pl[1].sp >= SP_MIN && !pl[0].sp_on && (frame_no & 32))
				text(Z_UI, FONT_S, 256, 130, TXT_CENTER, "Select juntos!", RGB(80, 120, 140));
		}
	}

	if (now < 4200 && now > 0) {               // apresentação da música
		int y = now > 3700 ? 22 - (now - 3700) / 6 : 22;
		panel(Z_PANEL - 6, 116, y, 280, 60);
		text_ex(Z_TOP, FONT_S | FONT_INK, 256, y + 11, TXT_CENTER, g.su.sudden ? "MORTE S\xDA" "BITA: tr\xEAs erros e j\xE1 era" : g.song->title, INKC, 256, 252);
		text_ex(Z_TOP, FONT_S | FONT_INK, 256, y + 29, TXT_CENTER, g.song->artist, RGB(170, 110, 90), 256, 252);
	} else if (!g.split) {
		int lyr = lyrics_on();
		if (in_solo(now) && g.solo_tot) {
			sprintf(t, "SOLO %d%%", g.solo_hit * 100 / g.solo_tot);
			text(Z_UI, lyr ? FONT_S : FONT_L, 256, lyr ? 52 : 24, TXT_CENTER, t, RGB(128, 110, 60));
		} else if (g.solo_msg > 0) {
			sprintf(t, "SOLO: %d%%!", g.last_solo_pct);
			text(Z_UI, lyr ? FONT_S : FONT_L, 256, lyr ? 52 : 24, TXT_CENTER, t, RGB(128, 128, 90));
		}
	}
	if (lyrics_on() && (now >= 4200 || g.split)) draw_lyrics();
	for (int i = 0; i <= g.split; i++) draw_msg(&pl[i]);
}
