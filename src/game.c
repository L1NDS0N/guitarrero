// Partida: julgamento das notas, Star Power, medidor, esteira e HUD.
#include <stdio.h>
#include <string.h>
#include "game.h"
#include "gfx.h"
#include "scene.h"
#include "audio.h"

#define WINDOW      110      // ms para cada lado
#define MAX_NOTES   6000
#define ROCK_MAX    1000
#define ROCK_RED    333
#define SP_MAX      4096
#define SP_MIN      2048
#define SP_DRAIN_MS 16000    // barra cheia dura 16 s

const char *const diff_names[4] = {"F\xE1" "cil", "M\xE9" "dio", "Dif\xED" "cil", "Expert"};
static const int16_t approach_ms[4] = {2100, 1800, 1500, 1250};
static const int8_t  rock_miss[4] = {24, 30, 36, 40};
static const Rgb lane_rgb[5] = {{40, 230, 80}, {255, 50, 50}, {255, 220, 40}, {60, 130, 255}, {255, 145, 30}};

static const Note     *notes;
static const uint32_t *beats, *solos;
static int nnotes, nbeats, nsolos;
static uint8_t state[MAX_NOTES];             // 0 pendente, 1 acerto, 2 erro
static int first, now, dt_ms, diff;
static int combo, best, hits, misses, score, rock, score_frac;
static int sp, sp_on, phrase_ok;
static int fresh[5];                         // instante do aperto ainda não usado (-1 = nenhum)
static int hold[5];                          // nota longa presa em cada pista (-1 = nenhuma)
static int flame[5], press_fx[5];
static int msg_t, sp_flash, miss_flash;
static const char *msg;
static int beat_i, solo_i, solo_hit, solo_tot, solo_msg, last_solo_pct;

static int multiplier(void) {
	int m = combo >= 30 ? 4 : combo >= 20 ? 3 : combo >= 10 ? 2 : 1;
	return sp_on ? m * 2 : m;
}

static void say(const char *s) { msg = s; msg_t = 110; }

static void add_rock(int d) { rock = clampi(rock + d, 0, ROCK_MAX); }

static void drop_combo(void) {
	combo = 0;
	miss_flash = 14;
	sfx_miss();
	song_duck(1);
}

static int in_solo(int ms) {
	return solo_i < nsolos && ms >= (int) solos[solo_i * 2] && ms < (int) solos[solo_i * 2 + 1];
}

static void hit_note(int i) {
	const Note *n = &notes[i];
	int chord = 0;
	state[i] = 1;
	hits++;
	if (++combo > best) best = combo;
	for (int l = 0; l < 5; l++)
		if (n->mask >> l & 1) {
			chord++;
			fresh[l] = -1;
			flame[l] = 18;
			hold[l] = n->sustain ? i : -1;
		}
	score += 50 * chord * multiplier();
	add_rock(sp_on ? 24 : 11);
	song_duck(0);
	if (in_solo(n->ms)) solo_hit++;
	if (n->flags & NF_SP_END) {
		if (phrase_ok) {
			sp = clampi(sp + SP_MAX / 4, 0, SP_MAX);
			sp_flash = 30;
		}
		phrase_ok = 1;
	}
	if (combo == 50)       say("ARRETADO! (50)");
	else if (combo == 100) say("VIXE MARIA! (100)");
	else if (combo == 200) say("CORAGEM DA PESTE! (200)");
}

static void miss_note(int i) {
	state[i] = 2;
	misses++;
	if (notes[i].flags & NF_SP)
		phrase_ok = (notes[i].flags & NF_SP_END) ? 1 : 0;
	add_rock(-rock_miss[diff]);
	drop_combo();
}

static void activate_sp(void) {
	if (sp_on || sp < SP_MIN)
		return;
	sp_on = 1;
	sfx_play(SFX_STARPOWER);
	say("FOGO ASSOMBRADO!");
}

static void judge(uint32_t held, uint32_t down) {
	for (int l = 0; l < 5; l++)
		if (down >> l & 1) {
			fresh[l] = now;
			press_fx[l] = 8;
		}

	// Notas na janela, da mais antiga para a mais nova
	int covered = 0;
	for (int i = first; i < nnotes && (int) notes[i].ms <= now + WINDOW; i++) {
		if (state[i])
			continue;
		if ((int) notes[i].ms < now - WINDOW) {
			miss_note(i);
			continue;
		}
		int ok = 1;
		for (int l = 0; l < 5; l++)
			if ((notes[i].mask >> l & 1) && fresh[l] < 0)
				ok = 0;
		if (ok)
			hit_note(i);
		else
			covered |= notes[i].mask;
	}
	while (first < nnotes && state[first])
		first++;

	// Aperto que não serve para nenhuma nota próxima = nota errada
	for (int l = 0; l < 5; l++)
		if (fresh[l] >= 0) {
			if (!(covered >> l & 1)) {
				fresh[l] = -1;
				if (first < nnotes || combo) {
					add_rock(-rock_miss[diff] / 2);
					drop_combo();
				}
			} else if (now - fresh[l] > WINDOW)
				fresh[l] = -1;
		}

	// Notas longas
	for (int l = 0; l < 5; l++)
		if (hold[l] >= 0) {
			const Note *n = &notes[hold[l]];
			if (now >= (int) (n->ms + n->sustain) || !(held >> l & 1)) {
				hold[l] = -1;
				continue;
			}
			score_frac += dt_ms * 50 * multiplier();
			flame[l] = flame[l] < 6 ? 6 : flame[l];
		}
	score += score_frac / 1000;
	score_frac %= 1000;
}

#ifdef AUTOPLAY
static uint32_t autoplay(uint32_t *down) {
	uint32_t h = 0;
	*down = 0;
	for (int l = 0; l < 5; l++)
		if (hold[l] >= 0) h |= 1 << l;
	for (int i = first; i < nnotes && (int) notes[i].ms <= now; i++)
		if (!state[i]) *down |= notes[i].mask;
	if (sp >= SP_MIN + SP_MAX / 4 || (sp >= SP_MIN && in_solo(now))) activate_sp();
	return h | *down;
}
#endif

/* ---------------------------------------------------------------- esteira */

#define BZ_NEAR   1500
#define BZ_STRIKE 1790
#define BZ_FAR    4560
#define LANE_W    200
#define HALF_W    (LANE_W * 5 / 2)

static int slide;                            // esteira subindo no começo

static void board_view(void) { geom_view(0, -1190, 0, 256, 31 + slide, 256); }

static int fade(int z, int k) {              // some no breu ao longe
	int f = (BZ_FAR - z) * 4096 / 900;
	return clampi(f, 0, 4096) * k >> 12;
}

static int note_z(int ms) {
	return BZ_STRIKE + (ms - now) * (BZ_FAR - BZ_STRIKE) / approach_ms[diff];
}

static void strip(int z, int x0, int x1, int za, int zb, Rgb ca, Rgb cb, int flags) {
	DVECTOR p[4];
	project(x0, 0, zb, &p[0]); project(x1, 0, zb, &p[1]);
	project(x0, 0, za, &p[2]); project(x1, 0, za, &p[3]);
	Rgb c[4] = {cb, cb, ca, ca};
	quad_g(z, p, c, flags);
}

static void draw_board(void) {
	#define ROW 200
	const Sprite *w = &spr[SPR_WOOD];
	int scroll = (int) ((int64_t) now * (BZ_FAR - BZ_STRIKE) / approach_ms[diff]) + 100000 * ROW;
	int off = scroll % ROW, idx = scroll / ROW;
	Rgb wood = sp_on ? RGB(90, 130, 190) : RGB(142, 134, 128);
	if (miss_flash) wood = RGB(170, 90, 80);
	for (int r = 0; r < 17; r++) {
		int za = BZ_NEAR - off + r * ROW, zb = za + ROW;
		if (za >= BZ_FAR) break;
		DVECTOR a[5], b[5];
		for (int i = 0; i < 5; i++) {
			project(-HALF_W + i * HALF_W / 2, 0, za, &a[i]);
			project(-HALF_W + i * HALF_W / 2, 0, zb, &b[i]);
		}
		Rgb ca = rgb_scale(wood, fade(za, 4096)), cb = rgb_scale(wood, fade(zb, 4096));
		int v1 = w->v + (3 - ((idx + r) & 3)) * 32;
		for (int i = 0; i < 4; i++) {
			POLY_GT4 *q = gfx_prim(Z_BOARD + 3, sizeof(POLY_GT4));
			setPolyGT4(q);
			setRGB0(q, cb.r, cb.g, cb.b); setRGB1(q, cb.r, cb.g, cb.b);
			setRGB2(q, ca.r, ca.g, ca.b); setRGB3(q, ca.r, ca.g, ca.b);
			setXY4(q, b[i].vx, b[i].vy, b[i + 1].vx, b[i + 1].vy, a[i].vx, a[i].vy, a[i + 1].vx, a[i + 1].vy);
			setUV4(q, w->u + i * 32, v1, w->u + i * 32 + 31, v1, w->u + i * 32, v1 + 31, w->u + i * 32 + 31, v1 + 31);
			q->clut = w->clut; q->tpage = w->tpage;
		}
	}
	// Cordas e bordas de cobre
	Rgb string = sp_on ? RGB(70, 130, 200) : RGB(120, 92, 70);
	for (int l = 0; l < 5; l++) {
		int x = (l - 2) * LANE_W;
		strip(Z_BOARD + 1, x - 4, x + 4, BZ_NEAR, 3000, string, rgb_scale(string, 2600), 0);
		strip(Z_BOARD + 1, x - 4, x + 4, 3000, BZ_FAR, rgb_scale(string, 2600), RGB(0, 0, 0), 0);
	}
	Rgb rail = sp_on ? RGB(80, 200, 255) : RGB(226, 140, 70);
	for (int s = -1; s <= 1; s += 2) {
		int x = s * (HALF_W + 14);
		strip(Z_BOARD + 1, x - 14, x + 14, BZ_NEAR, 3000, rail, rgb_scale(rail, 2400), 0);
		strip(Z_BOARD + 1, x - 14, x + 14, 3000, BZ_FAR, rgb_scale(rail, 2400), RGB(0, 0, 0), 0);
	}
	// Trastes no tempo da música
	for (int i = beat_i > 0 ? beat_i - 1 : 0; i < nbeats; i++) {
		int z = note_z(beats[i] & 0x7fffffff), bar = beats[i] >> 31;
		if (z > BZ_FAR) break;
		if (z < BZ_NEAR) continue;
		DVECTOR p[4];
		int t = bar ? 26 : 13;
		project(-HALF_W, 0, z + t, &p[0]); project(HALF_W, 0, z + t, &p[1]);
		project(-HALF_W, 0, z - t, &p[2]); project(HALF_W, 0, z - t, &p[3]);
		if (p[2].vy == p[0].vy) p[2].vy++, p[3].vy++;
		spr_quad(Z_BOARD + 2, SPR_FRET, p, rgb_scale(WHITE, fade(z, bar ? 4096 : 2600)), 0);
	}
	// Alvos e brilho da pista apertada
	for (int l = 0; l < 5; l++) {
		DVECTOR p;
		int x = (l - 2) * LANE_W, on = pad_held >> l & 1;
#ifdef AUTOPLAY
		on = hold[l] >= 0 || flame[l] > 10;
#endif
		int sz = project(x, 0, BZ_STRIKE, &p);
		int pw = 210 * 13 / 8 * 256 / sz, ph = 23;
		spr_draw(Z_TRAIL + 2, (on ? SPR_TARGET_ON0 : SPR_TARGET0) + l, p.vx - pw / 2, p.vy - ph / 2 - (on ? 0 : 1), pw, ph, WHITE, 0);
		if (on)
			strip(Z_BOARD, x - 90, x + 90, BZ_STRIKE, BZ_STRIKE + 900, rgb_scale(lane_rgb[l], 1400), RGB(0, 0, 0), F_ADD);
	}
}

static void draw_notes(void) {
	for (int l = 0; l < 5; l++)                 // rastro da nota segurada
		if (hold[l] >= 0) {
			const Note *n = &notes[hold[l]];
			int ze = clampi(note_z(n->ms + n->sustain), BZ_STRIKE, BZ_FAR), x = (l - 2) * LANE_W;
			int wob = 34 + (isin(frame_no * 400) * 8 >> 12);
			Rgb c = sp_on ? RGB(120, 230, 255) : lane_rgb[l];
			strip(Z_TRAIL, x - wob, x + wob, BZ_STRIKE, ze, c, rgb_scale(c, 2400), 0);
			strip(Z_TRAIL - 1, x - 12, x + 12, BZ_STRIKE, ze, RGB(255, 255, 255), c, 0);
		}
	for (int i = first; i < nnotes; i++) {
		const Note *n = &notes[i];
		int z = note_z(n->ms);
		if (z > BZ_FAR) break;
		if (state[i] == 1) continue;
		int dead = state[i] == 2 || (int) n->ms < now - WINDOW;
		for (int l = 0; l < 5; l++) {
			if (!(n->mask >> l & 1)) continue;
			int x = (l - 2) * LANE_W;
			if (n->sustain) {
				int za = z < BZ_NEAR ? BZ_NEAR : z, ze = clampi(note_z(n->ms + n->sustain), BZ_NEAR, BZ_FAR);
				if (ze > za) {
					Rgb c = dead ? RGB(70, 66, 70) : rgb_scale(sp_on ? RGB(90, 210, 255) : lane_rgb[l], 2900);
					strip(Z_TRAIL, x - 26, x + 26, za, ze, rgb_scale(c, fade(za, 4096)), rgb_scale(c, fade(ze, 4096)), 0);
				}
			}
			if (z < BZ_NEAR) continue;
			DVECTOR p;
			int sz = project(x, 0, z, &p);
			int pw = 206 * 13 / 8 * 256 / sz, ph = pw * 15 / 32;
			int id = n->flags & NF_SP ? SPR_STARGEM0 + l : n->flags & NF_HOPO ? SPR_HOPO0 + l : SPR_GEM0 + l;
			if (sp_on) id = n->flags & NF_HOPO ? SPR_HOPO_SP : SPR_GEM_SP;
			Rgb c = rgb_scale(dead ? RGB(50, 50, 50) : WHITE, clampi((BZ_FAR - z) * 4096 / 500, 0, 4096));
			// Mais perto = mais na frente
			spr_draw(Z_NOTE + (z > BZ_STRIKE + 900 ? 2 : z > BZ_STRIKE + 300 ? 1 : 0), id, p.vx - pw / 2, p.vy - ph * 5 / 8, pw, ph, c, 0);
			if ((n->flags & NF_SP) && !sp_on && !dead)
				spr_draw(Z_NOTE + 3, SPR_GLOW, p.vx - pw, p.vy - ph * 5 / 4, pw * 2, ph * 2, rgb_scale(lane_rgb[l], 1300), F_ADD);
		}
	}
	for (int l = 0; l < 5; l++) {               // labaredas de acerto
		if (flame[l] <= 0) continue;
		DVECTOR p;
		project((l - 2) * LANE_W, 0, BZ_STRIKE, &p);
		int k = clampi(flame[l] * 340, 0, 4096), h = 30 + (k * 26 >> 12);
		int f = (frame_no / 3 + l) & 3;
		spr_draw(Z_FX, (sp_on ? SPR_HIT_SP0 : SPR_HIT0) + f, p.vx - 27, p.vy - h + 7, 54, h, rgb_scale(RGB(150, 150, 150), k), F_ADD);
		spr_draw(Z_FX + 1, SPR_GLOW, p.vx - 46, p.vy - 24, 92, 44, rgb_scale(sp_on ? RGB(60, 140, 200) : RGB(190, 110, 40), k), F_ADD);
	}
}

/* ---------------------------------------------------------------- HUD */

static void draw_hud(const SongEntry *song) {
	char t[48];
	int m = multiplier();
	// Placa de tábuas: pontos em cima, multiplicador e brasas do combo embaixo
	spr_draw(Z_UI + 3, SPR_SIGN, 6, 164, 122, 74, WHITE, 0);
	sprintf(t, "%d", score);
	text(Z_UI, FONT_S, 114, 172, TXT_RIGHT, t, RGB(128, 116, 92));
	static const Rgb mc[5] = {{110, 96, 84}, {110, 96, 84}, {128, 116, 40}, {70, 128, 60}, {138, 74, 30}};
	sprintf(t, "%dx", m);
	text_ex(Z_UI, FONT_L, 17, 197, TXT_LEFT, t, sp_on ? RGB(70, 120, 150) : mc[clampi(m, 0, 4)], 300, 0);
	int leds = combo >= 30 ? 10 : combo % 10;
	for (int i = 0; i < 10; i++) {
		int x = 63 + i * 5, y = 200;
		spr_draw(Z_UI + 1, SPR_SPARK, x, y, 7, 6, i < leds ? RGB(60, 40, 34) : RGB(70, 50, 44), F_ADD);
		if (i < leds) {
			int k = 3300 + (isin(frame_no * 140 + i * 900) * 700 >> 12);
			spr_draw(Z_UI, SPR_SPARK, x - 1, y - 1, 9, 8, rgb_scale(sp_on ? RGB(24, 80, 190) : RGB(200, 60, 8), k), F_ADD);
			spr_draw(Z_UI, SPR_SPARK, x + 1, y + 1, 5, 4, rgb_scale(RGB(170, 130, 70), k), F_ADD);
		}
	}
	sprintf(t, "%d", combo);
	text(Z_UI, FONT_S, 114, 208, TXT_RIGHT, t, combo >= 50 ? RGB(128, 106, 40) : RGB(110, 100, 92));

	// Garrafa de cachaça enchendo de fogo-fátuo (Star Power)
	#define BOT_X 474
	#define BOT_Y 78
	int h = sp * 80 / SP_MAX, ready = sp >= SP_MIN || sp_on;
	int pul = ready ? 3400 + (isin(frame_no * 160) * 690 >> 12) : 3300;
	// Cachaça envelhecida enquanto enche; no ponto de usar, pega fogo-fátuo.
	Rgb e0 = rgb_scale(ready ? RGB(120, 230, 255) : RGB(255, 190, 70), pul), e1 = rgb_scale(ready ? RGB(10, 60, 220) : RGB(200, 84, 10), pul);
	static int last_sp, pour;
	if (sp > last_sp) pour = 40;
	last_sp = sp;
	pour = clampi(pour - frame_dt, 0, 40);
	spr_draw(Z_UI + 1, SPR_BICA, BOT_X, BOT_Y - 13, 34, 22, WHITE, 0);
	int lvl = BOT_Y + 98 - h, drip = (frame_no * 3) % 150;
	if (pour) {                                // fio de cachaça caindo da bica
		rect_f(Z_UI + 2, BOT_X + 14, BOT_Y + 6, 2, lvl - BOT_Y - 6, RGB(190, 130, 50), F_ADD);
		spr_draw(Z_UI + 2, SPR_SPARK, BOT_X + 9 + (frame_no & 3), lvl - 4, 9, 7, RGB(150, 110, 60), F_ADD);
	} else if (BOT_Y + 6 + drip < lvl)
		rect_f(Z_UI + 2, BOT_X + 14, BOT_Y + 6 + drip, 2, 3, RGB(220, 160, 80), F_ADD);
	spr_draw(Z_UI + 3, SPR_ROTULO, BOT_X + 7, BOT_Y + 38, 16, 58, RGB(92, 86, 78), 0);
	spr_draw(Z_UI + 3, SPR_BOTTLE, BOT_X, BOT_Y, 30, 104, WHITE, 0);
	if (h) {
		int bot = BOT_Y + 98, lv = bot - h, sho = BOT_Y + 37, wob = isin(frame_no * 90) >> 11;
		int bt = lv < sho ? sho : lv;             // corpo largo; acima do ombro, o gargalo
		DVECTOR q[4] = {{BOT_X + 5, bt + (lv < sho ? 0 : wob)}, {BOT_X + 25, bt - (lv < sho ? 0 : wob)}, {BOT_X + 5, bot}, {BOT_X + 25, bot}};
		Rgb c[4] = {e0, e0, e1, e1};
		quad_g(Z_UI + 2, q, c, F_ADD);
		if (lv < sho) {
			DVECTOR n[4] = {{BOT_X + 13, lv}, {BOT_X + 17, lv}, {BOT_X + 5, sho}, {BOT_X + 25, sho}};
			Rgb g[4] = {e0, e0, e0, e0};
			quad_g(Z_UI + 2, n, g, F_ADD);
		}
		rect_f(Z_UI + 2, BOT_X + (lv < sho ? 12 : 5), lv, lv < sho ? 6 : 20, 1, RGB(120, 160, 160), F_ADD);
		int fh = clampi(h, 12, 60);
		if (ready) spr_draw(Z_UI + 2, SPR_HIT_SP0 + (frame_no / 4 & 3), BOT_X + 4, bot - fh, 22, fh, rgb_scale(RGB(90, 90, 90), pul), F_ADD);
	}
	spr_draw(Z_UI + 1, SPR_GLASS, BOT_X, BOT_Y, 30, 104, WHITE, F_ADD);
	if (ready || sp_flash)
		spr_draw(Z_UI + 3, SPR_GLOW, BOT_X - 35, BOT_Y - 12, 100, 130, rgb_scale(RGB(30, 90, 160), pul), F_ADD);
	if (ready && !sp_on && (frame_no & 32))
		text(Z_UI, FONT_S, 508, 48, TXT_RIGHT, "Select!", RGB(80, 120, 140));

	// Manômetro no barril: o ponteiro vai de 180 (vermelho) a 0 graus (verde)
	static int needle = 500;
	needle += clampi(rock - needle, -14 * frame_dt, 14 * frame_dt);
	Rgb mc2 = rock < ROCK_RED && (frame_no & 8) ? RGB(190, 90, 80) : WHITE;
	spr_draw(Z_UI + 3, SPR_METER, 386, 159, 124, 80, mc2, 0);
	int a = 2048 - needle * 2048 / ROCK_MAX;
	a = clampi(a + (isin(frame_no * 300) * 20 >> 12), 40, 2008);
	int cx = 448, cy = 201, tx = cx + (icos(a) * 38 >> 12), ty = cy - (isin(a) * 24 >> 12);
	int nx = isin(a) * 4 >> 12, ny = icos(a) * 3 >> 12;
	DVECTOR p[4] = {{tx, ty}, {tx + 1, ty}, {cx - nx - 1, cy - ny}, {cx + nx + 1, cy + ny}};
	Rgb nc[4] = {{150, 24, 16}, {90, 12, 8}, {40, 16, 12}, {16, 8, 8}};
	quad_g(Z_UI, p, nc, 0);
	DVECTOR p2[4] = {{tx + 2, ty + 2}, {tx + 4, ty + 2}, {cx - nx + 1, cy - ny + 2}, {cx + nx + 4, cy + ny + 2}};
	quad_f(Z_UI + 1, p2, RGB(0, 0, 0), F_HALF);

	// Andamento da música: pavio queimando
	int w = clampi(now, 0, song->length_ms) / 64 * 512 / (song->length_ms / 64 + 1);
	for (int x = w & ~7; x < SCR_W; x += 8) {
		int x0 = x < w ? w : x;
		rect_f(Z_UI + 1, x0, 2, x + 8 - x0, 2, (x & 8) ? RGB(150, 116, 74) : RGB(104, 76, 48), 0);
	}
	rect_f(Z_UI + 1, 0, 3, w, 1, RGB(40, 26, 22), 0);
	spr_draw(Z_UI, SPR_GLOW, w - 16, -8, 32, 22, RGB(230, 120, 30), F_ADD);
	spr_draw(Z_UI, SPR_SPARK, w - 5, -1, 10, 8, WHITE, F_ADD);

	if (now < 4200 && now > 0) {                // apresentação da música
		int y = now > 3700 ? -(now - 3700) / 8 : 8;
		panel(Z_PANEL, 116, y, 280, 60);
		text_ex(Z_UI, FONT_S | FONT_INK, 256, y + 11, TXT_CENTER, song->title, INKC, 256, 252);
		text_ex(Z_UI, FONT_S | FONT_INK, 256, y + 29, TXT_CENTER, song->artist, RGB(170, 110, 90), 256, 252);
	}
	if (in_solo(now) && solo_tot) {
		sprintf(t, "SOLO %d%%", solo_hit * 100 / solo_tot);
		text(Z_UI, FONT_L, 256, 8, TXT_CENTER, t, RGB(128, 110, 60));
	} else if (solo_msg > 0) {
		sprintf(t, "SOLO: %d%%!", last_solo_pct);
		text(Z_UI, FONT_L, 256, 8, TXT_CENTER, t, RGB(128, 128, 90));
	}
	if (msg_t > 0) {
		int s = msg_t > 100 ? 256 + (msg_t - 100) * 26 : 256;
		int y = 44 - (msg_t < 20 ? 20 - msg_t : 0);
		text_ex(Z_TOP, FONT_L, 256, y, TXT_CENTER, msg, sp_on ? RGB(90, 126, 140) : RGB(140, 112, 48), s, 0);
	}
}

/* ---------------------------------------------------------------- pausa */

static int pause_screen(const SongEntry *song, SceneState *sc) {
	song_pause();
	for (;;) {
		pad_update();
		if (pad_down & (BTN_START | BTN_CROSS)) { song_resume(); return -1; }
		if (pad_down & BTN_TRI) return END_RESTART;
		if (pad_down & BTN_SEL) return END_QUIT;
		gfx_begin();
		scene_draw(sc);
		panel(Z_PANEL, 36, 64, 440, 116);
		text(Z_UI, FONT_L | FONT_INK, 256, 80, TXT_CENTER, "PAUSA PRO CAF\xC9", INKC);
		text(Z_UI, FONT_S | FONT_INK, 256, 106, TXT_CENTER, "V\xF3 mandou baixar o som", RGB(190, 90, 70));
		text(Z_UI, FONT_S | FONT_INK, 256, 130, TXT_CENTER, "Start: voltar pra fogueira", INKC);
		text(Z_UI, FONT_S | FONT_INK, 256, 146, TXT_CENTER, "Tri\xE2ngulo: recome\xE7" "ar    Select: sair", INKC);
		gfx_end();
		sfx_update();
	}
}

/* ---------------------------------------------------------------- laço da partida */

int game_play(const SongEntry *song, const uint8_t *chart, int d, Result *out) {
	const ChartHeader *h = (const ChartHeader *) chart;
	diff   = d;
	notes  = (const Note *) (chart + h->diff[d].off);
	nnotes = clampi(h->diff[d].count, 0, MAX_NOTES);
	beats  = (const uint32_t *) (chart + h->beats.off);
	nbeats = h->beats.count;
	solos  = (const uint32_t *) (chart + h->solos.off);
	nsolos = h->solos.count;
	memset(state, 0, sizeof(state));
	first = combo = best = hits = misses = score = score_frac = 0;
	sp = sp_on = msg_t = sp_flash = miss_flash = beat_i = 0;
	solo_i = solo_hit = solo_tot = solo_msg = 0;
	phrase_ok = 1;
	rock = ROCK_MAX / 2;
	now = 0;
	for (int l = 0; l < 5; l++) {
		fresh[l] = hold[l] = -1;
		flame[l] = press_fx[l] = 0;
	}

	SceneState sc = {.mult = 2, .playing = 1, .zoom = 4096};
	scene_reset(4096);
	sfx_ambience(0);
	song_duck(0);
	song_start(song->track);
	int end = END_FINISHED, start_frame = frame_no, prev = 0;
#ifdef AUTOPLAY
	int log_at = 0, vb = 0, fr = 0;
	printf("[AP] inicio faixa=%d notas=%d dif=%d\n", song->track, nnotes, d);
#endif

	for (;;) {
		pad_update();
		song_update();
		now = song_ms() - av_offset_ms;
		dt_ms = clampi(now - prev, 0, 100);
		if (now >= 1000 && prev < 1000)            // referência para o teste que aperta botões
			printf("[SOM] t=%d\n", now);
		prev = now;
		if (!song_running() && frame_no - start_frame > 60 * 15) {
			printf("[CLK] a faixa nao tocou\n");
			end = END_QUIT;
			break;
		}

		uint32_t held = pad_held, down = pad_down;
#ifdef AUTOPLAY
		held = autoplay(&down);
#endif
		if (now > 0)
			judge(held, down);
		if (pad_down & BTN_SP)
			activate_sp();
		if (sp_on && (sp -= dt_ms * SP_MAX / SP_DRAIN_MS) <= 0)
			sp = sp_on = 0;

		while (beat_i + 1 < nbeats && (int) (beats[beat_i + 1] & 0x7fffffff) <= now)
			beat_i++;
		if (solo_i < nsolos) {
			if (!solo_tot && in_solo(now))
				for (int i = 0; i < nnotes; i++)
					solo_tot += in_solo(notes[i].ms);
			if (now >= (int) solos[solo_i * 2 + 1] + WINDOW) {
				if (solo_tot) {
					last_solo_pct = solo_hit * 100 / solo_tot;
					score += solo_hit * 100;
					solo_msg = 150;
				}
				solo_i++;
				solo_hit = solo_tot = 0;
			}
		}
		for (int l = 0; l < 5; l++) flame[l] -= flame[l] > 0 ? frame_dt : 0;
		msg_t      = clampi(msg_t - frame_dt, 0, 999);
		sp_flash   = clampi(sp_flash - frame_dt, 0, 999);
		miss_flash = clampi(miss_flash - frame_dt, 0, 999);
		solo_msg   = clampi(solo_msg - frame_dt, 0, 999);

		if (rock <= 0) { end = END_FAILED; break; }
		if (now >= (int) song->length_ms) break;

		int b0 = beats[beat_i] & 0x7fffffff;
		int b1 = beat_i + 1 < nbeats ? (int) (beats[beat_i + 1] & 0x7fffffff) : b0 + 500;
		sc.beat   = ((beat_i * 4096 + clampi((now - b0) * 4096 / (b1 > b0 ? b1 - b0 : 1), 0, 4095)) & 0xffffff);
		sc.mult   = now < 3000 ? 2 : combo >= 30 ? 4 : combo >= 20 ? 3 : combo >= 10 ? 2 : 1;
		sc.star   = sp_on;
		sc.solo   = in_solo(now);
		sc.scared = rock < ROCK_RED;
		sc.zoom   = now < 3300 ? 4096 : sp_on ? 900 : 0;
		slide     = now < 2200 ? 230 : now < 3000 ? (3000 - now) * (3000 - now) / 2800 : 0;

		gfx_begin();
		scene_draw(&sc);
		if (slide < 230) {
			board_view();
			draw_board();
			draw_notes();
		}
		draw_hud(song);
		gfx_end();
		sfx_update();

#ifdef AUTOPLAY
		vb += frame_dt; fr++;
		if (now >= log_at) {
			printf("[AP] t=%d err=%d maxerr=%d hit=%d miss=%d combo=%d mult=%d rock=%d sp=%d star=%d fps=%d cpu=%d gpu=%d\n",
				now, clock_err_ms, clock_max_err_ms, hits, misses, combo, multiplier(), rock, sp, sp_on, fr * 60 / (vb ? vb : 1), prof_cpu, prof_gpu);
			prof_cpu = prof_gpu = 0;
			log_at = now + 1000; vb = fr = 0;
		}
#endif
		if (pad_down & BTN_START) {
			int r = pause_screen(song, &sc);
			if (r >= 0) { end = r; break; }
			start_frame = frame_no;
			for (int l = 0; l < 5; l++) fresh[l] = -1;
		}
	}
	song_stop();
	song_duck(0);
	out->score = score; out->hits = hits; out->misses = misses;
	out->total = nnotes; out->best = best; out->failed = end == END_FAILED;
	out->pct = nnotes ? hits * 100 / nnotes : 0;
	out->stars = out->pct >= 95 ? 5 : out->pct >= 85 ? 4 : out->pct >= 70 ? 3 : out->pct >= 50 ? 2 : 1;
	return end;
}
