// HUD: placa de tábuas, balança de feira com o galo, garrafa de cachaça, ataques e mensagens. A arte vem de tools/ps1_hud.py.
#include <stdio.h>
#include "play.h"
#include "save.h"
#include "hud_gen.h"

static int K;                                // escala dos objetos em 4.12
#define S(v) ((v) * K >> 12)

static void draw_sign(Player *p, int x, int y) {
	char t[16];
	int m = play_mult(p), fs = K < 4096 ? 215 : 256;
	static const Rgb mc[5] = {{110, 96, 84}, {110, 96, 84}, {128, 116, 40}, {70, 128, 60}, {138, 74, 30}};
	spr_draw(Z_UI + 3, SPR_SIGN, x, y, S(122), S(74), WHITE, 0);
	sprintf(t, "%d", p->score);
	text_ex(Z_UI, FONT_S, x + S(108), y + S(8), TXT_RIGHT, t, RGB(128, 116, 92), fs, 0);
	sprintf(t, "%dx", m);
	int fit = m < 10 ? 300 : m < 100 ? 235 : m < 1000 ? 185 : 150;   // 128x não pode cobrir as luzinhas
	text_ex(Z_UI, FONT_L, x + S(11), y + S(33) + S((300 - fit) / 28), TXT_LEFT, t, p->sp_on ? RGB(70, 120, 150) : mc[clampi(p->level + 1, 0, 4)], S(fit), 0);
	if (p->sp_on) text_ex(Z_UI, FONT_S, x + S(61), y < 20 ? y + S(74) : y - S(12), TXT_CENTER, "Fogo Assombrado", RGB(70, 120, 150), K < 4096 ? 165 : 256, 0);
	if (p->up_flash > 0) {                      // dobrou: clarão atrás do número
		spr_draw(Z_UI + 1, SPR_SPARK, x - S(2), y + S(22), S(62), S(48), rgb_scale(p->sp_on ? RGB(24, 80, 190) : RGB(200, 90, 20), p->up_flash * 100), F_ADD);
		p->up_flash -= frame_dt;
	}
	int leds = play_leds(p);
	for (int i = 0; i < 10; i++) {
		int lx = x + S(57 + i * 5), ly = y + S(36);
		if (i >= leds || K == 4096)
			spr_draw(Z_UI + 1, SPR_SPARK, lx, ly, S(7), S(6), i < leds ? RGB(60, 40, 34) : RGB(70, 50, 44), F_ADD);
		if (i < leds) {
			int k = 3300 + (isin(frame_no * 140 + i * 900) * 700 >> 12);
			spr_draw(Z_UI, SPR_SPARK, lx - 1, ly - 1, S(9), S(8), rgb_scale(p->sp_on ? RGB(24, 80, 190) : RGB(200, 60, 8), k), F_ADD);
			spr_draw(Z_UI, SPR_SPARK, lx + 1, ly + 1, S(5), S(4), rgb_scale(RGB(170, 130, 70), k), F_ADD);
		}
	}
	sprintf(t, "%d", p->combo);
	text_ex(Z_UI, FONT_S, x + S(108), y + S(44), TXT_RIGHT, t, p->combo >= 50 ? RGB(128, 106, 40) : RGB(110, 100, 92), fs, 0);
}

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

typedef struct {
	int needle;                              // 0..ROCK_MAX em 4 bits de fração
	int lit, coal, fire, logs, cock, sang_at;
} Hud;
static Hud hud[2];

void hud_reset(void) {
	for (int i = 0; i < 2; i++) hud[i] = (Hud) {.needle = ROCK_MAX * 8, .logs = 3, .sang_at = -SING_GAP};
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

static void draw_fuse(void) {                // andamento da música: pavio queimando
	int len = g.song->length_ms, w = clampi(g.now, 0, len) / 64 * 512 / (len / 64 + 1);
	for (int x = w & ~7; x < SCR_W; x += 8) {
		int x0 = x < w ? w : x;
		rect_f(Z_UI + 1, x0, 2, x + 8 - x0, 2, (x & 8) ? RGB(150, 116, 74) : RGB(104, 76, 48), 0);
	}
	rect_f(Z_UI + 1, 0, 3, w, 1, RGB(40, 26, 22), 0);
	spr_draw(Z_UI, SPR_GLOW, w - 16, -8, 32, 22, RGB(230, 120, 30), F_ADD);
	spr_draw(Z_UI, SPR_SPARK, w - 5, -1, 10, 8, WHITE, F_ADD);
}

// Letra: verso atual e, em tom suave, o próximo. Em tela dividida o topo é das placas; vai só o atual, no rodapé.
static int lyrics_on(void) { return lyrics->count && !save.no_lyrics; }
static void draw_lyrics(void) {
	int i = g.lyr_i, n = lyrics->count;
	if (i >= n) return;
	int on = g.now >= (int) lyrics->line[i].start, nx = on ? i + 1 : i;
	if (on) text(Z_TOP, FONT_S, 256, g.split ? 219 : 7, TXT_CENTER, lyrics->line[i].text, RGB(150, 136, 92));
	if (!g.split && nx < n && (int) lyrics->line[nx].start - g.now < 6000)
		text(Z_TOP, FONT_S, 256, 22, TXT_CENTER, lyrics->line[nx].text, RGB(88, 84, 92));
}

static void draw_msg(Player *p) {
	if (p->msg_t <= 0) return;
	int pop = p->msg_t - p->msg_t0 + 10, s = pop > 0 ? 256 + pop * 10 : 256;
	int dy = 15, y = (g.split ? 120 : lyrics_on() ? 48 : 36) - (p->msg_t < 20 ? (20 - p->msg_t) >> (lyrics_on() ? 2 : 0) : 0);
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

void hud_draw(void) {
	char t[32];
	int now = g.now;
	for (int i = 0; i <= g.split; i++) scale_step(&hud[i], &pl[i], *rock_of(&pl[i]));
	draw_fuse();
	if (save.silent) draw_silent(); else hud_light = RGB(0, 0, 0);
	if (!g.split) {
		K = 4096;
		draw_sign(&pl[0], 6, 164);
		draw_bottle(&pl[0], 474, 78);
		if (pl[0].sp >= SP_MIN && !pl[0].sp_on && (frame_no & 32))
			text(Z_UI, FONT_S, 508, 48, TXT_RIGHT, "Select!", RGB(80, 120, 140));
		K = 4096;
		draw_scale(&pl[0], &hud[0], 446, 202);
	} else {
		int coop = g.su.mode == M_COOP;
		for (int i = 0; i < 2; i++) {
			Player *p = &pl[i];
			K = 3140;
			draw_sign(p, i ? 414 : 4, 9);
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
			draw_scale(&pl[0], &hud[0], 256, 196);
			if (pl[0].sp >= SP_MIN && pl[1].sp >= SP_MIN && !pl[0].sp_on && (frame_no & 32))
				text(Z_UI, FONT_S, 256, 160, TXT_CENTER, "Select juntos!", RGB(80, 120, 140));
		}
	}

	if (now < 4200 && now > 0) {               // apresentação da música
		int y = now > 3700 ? -(now - 3700) / 8 : 8;
		panel(Z_PANEL - 6, 116, y, 280, 60);
		text_ex(Z_TOP, FONT_S | FONT_INK, 256, y + 11, TXT_CENTER, g.su.sudden ? "MORTE S\xDA" "BITA: tr\xEAs erros e j\xE1 era" : g.song->title, INKC, 256, 252);
		text_ex(Z_TOP, FONT_S | FONT_INK, 256, y + 29, TXT_CENTER, g.song->artist, RGB(170, 110, 90), 256, 252);
	} else if (!g.split) {
		int lyr = lyrics_on();
		if (in_solo(now) && g.solo_tot) {
			sprintf(t, "SOLO %d%%", g.solo_hit * 100 / g.solo_tot);
			text(Z_UI, lyr ? FONT_S : FONT_L, 256, lyr ? 38 : 8, TXT_CENTER, t, RGB(128, 110, 60));
		} else if (g.solo_msg > 0) {
			sprintf(t, "SOLO: %d%%!", g.last_solo_pct);
			text(Z_UI, lyr ? FONT_S : FONT_L, 256, lyr ? 38 : 8, TXT_CENTER, t, RGB(128, 128, 90));
		}
	}
	if (lyrics_on() && (now >= 4200 || g.split)) draw_lyrics();
	for (int i = 0; i <= g.split; i++) draw_msg(&pl[i]);
}
