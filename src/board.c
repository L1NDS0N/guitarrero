// Esteira: madeira, trastes, notas e efeitos de uma pista (uma por jogador).
#include "play.h"
#include "scene.h"

#define BZ_NEAR   1500
#define BZ_STRIKE 1790
#define BZ_FAR    4560

const Rgb lane_rgb[NLANES] = {{40, 230, 80}, {255, 50, 50}, {255, 220, 40}, {60, 130, 255}, {255, 145, 30}, {186, 70, 255}};

static Player *P;                            // jogador em desenho
static int kx;                               // largura da esteira em 4.12: 1 no solo, 0,72 na tela dividida

static int fade(int z, int k) {              // some no breu ao longe
	int f = clampi((BZ_FAR - z) * 4096 / 900, 0, 4096);
	if (P->dark)                             // Breu no Quintal: só se enxerga rente aos alvos
		f = f * (4096 - (clampi((z - BZ_STRIKE - 60) * 8, 0, 3900) * P->dark >> 12)) >> 12;
	return f * k >> 12;
}

static int lane_w, half_w;                   // cinco pistas de 200; seis alargam a esteira no solo

static int lane_x(int l) { return (2 * l - P->lanes + 1) * lane_w / 2; }
static int note_x(int l) { return lane_x(l) * P->mirror >> 12; }   // o Saci espelha as notas

static int note_z(int ms) {
	return BZ_STRIKE + (ms - g.now) * (BZ_FAR - BZ_STRIKE) / P->appr;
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
	int off = (P->scroll >> 8) % ROW, idx = (P->scroll >> 8) / ROW;
	int cols = g.split ? 2 : 4, cu = 128 / cols;
	Rgb wood = P->sp_on ? RGB(90, 130, 190) : RGB(142, 134, 128);
	if (P->miss_flash) wood = RGB(170, 90, 80);
	DVECTOR pb[5];
	for (int r = 0; r < 17; r++) {
		int za = BZ_NEAR - off + r * ROW, zb = za + ROW;
		if (za >= BZ_FAR) break;
		DVECTOR a[5], b[5];
		for (int i = 0; i <= cols; i++) {
			int x = -half_w + i * 2 * half_w / cols;
			if (r) a[i] = pb[i]; else project(x, 0, za, &a[i]);
			project(x, 0, zb, &b[i]);
			pb[i] = b[i];
		}
		Rgb ca = rgb_scale(wood, fade(za, 4096)), cb = rgb_scale(wood, fade(zb, 4096));
		int v1 = w->v + (3 - ((idx + r) & 3)) * 32;
		for (int i = 0; i < cols; i++) {
			POLY_GT4 *q = gfx_prim(Z_BOARD + 3, sizeof(POLY_GT4));
			setPolyGT4(q);
			setRGB0(q, cb.r, cb.g, cb.b); setRGB1(q, cb.r, cb.g, cb.b);
			setRGB2(q, ca.r, ca.g, ca.b); setRGB3(q, ca.r, ca.g, ca.b);
			setXY4(q, b[i].vx, b[i].vy, b[i + 1].vx, b[i + 1].vy, a[i].vx, a[i].vy, a[i + 1].vx, a[i + 1].vy);
			setUV4(q, w->u + i * cu, v1, w->u + i * cu + cu - 1, v1, w->u + i * cu, v1 + 31, w->u + i * cu + cu - 1, v1 + 31);
			q->clut = w->clut; q->tpage = w->tpage;
		}
	}
	// Cordas e bordas de cobre
	Rgb string = P->sp_on ? RGB(70, 130, 200) : RGB(120, 92, 70);
	for (int l = 0; l < P->lanes; l++) {
		int x = lane_x(l);
		if (P->cut_n && P->cut == l) continue;
		strip(Z_BOARD + 1, x - 4, x + 4, BZ_NEAR, 3000, string, rgb_scale(string, 2600), 0);
		strip(Z_BOARD + 1, x - 4, x + 4, 3000, BZ_FAR, rgb_scale(string, 2600), RGB(0, 0, 0), 0);
	}
	Rgb rail = P->sp_on ? RGB(80, 200, 255) : RGB(226, 140, 70);
	for (int s = -1; s <= 1; s += 2) {
		int x = s * (half_w + 14);
		strip(Z_BOARD + 1, x - 14, x + 14, BZ_NEAR, 3000, rail, rgb_scale(rail, 2400), 0);
		strip(Z_BOARD + 1, x - 14, x + 14, 3000, BZ_FAR, rgb_scale(rail, 2400), RGB(0, 0, 0), 0);
	}
	// Trastes no tempo da música
	for (int i = g.beat_i > 0 ? g.beat_i - 1 : 0; i < g.nbeats; i++) {
		int z = note_z(g.beats[i] & 0x7fffffff), bar = g.beats[i] >> 31;
		if (z > BZ_FAR) break;
		if (z < BZ_NEAR) continue;
		DVECTOR p[4];
		int t = bar ? 26 : 13;
		project(-half_w, 0, z + t, &p[0]); project(half_w, 0, z + t, &p[1]);
		project(-half_w, 0, z - t, &p[2]); project(half_w, 0, z - t, &p[3]);
		if (p[2].vy == p[0].vy) p[2].vy++, p[3].vy++;
		spr_quad(Z_BOARD + 2, SPR_FRET, p, rgb_scale(WHITE, fade(z, bar ? 4096 : 2600)), 0);
	}
	// Alvos e brilho da pista apertada
	for (int l = 0; l < P->lanes; l++) {
		DVECTOR p;
		int x = lane_x(l), on = P->held >> l & 1;
		int sz = project(x, 0, BZ_STRIKE, &p);
		int pw = lane_w * 341 / 200 * 256 / sz * kx >> 12, ph = 23;
		spr_draw(Z_TRAIL + 2, (on ? SPR_TARGET_ON0 : SPR_TARGET0) + l, p.vx - pw / 2, p.vy - ph / 2 - (on ? 0 : 1), pw, ph, WHITE, 0);
		if (on)
			strip(Z_BOARD, x - lane_w * 9 / 20, x + lane_w * 9 / 20, BZ_STRIKE, BZ_STRIKE + 900, rgb_scale(lane_rgb[l], 1400), RGB(0, 0, 0), F_ADD);
	}
}

static void draw_notes(void) {
	for (int l = 0; l < P->lanes; l++)                 // rastro da nota segurada
		if (P->hold[l] >= 0) {
			const Note *n = &P->notes[P->hold[l]];
			int ze = clampi(note_z(n->ms + n->sustain), BZ_STRIKE, BZ_FAR), x = note_x(l);
			int wob = 34 + (isin(frame_no * 400) * 8 >> 12);
			Rgb c = P->sp_on ? RGB(120, 230, 255) : lane_rgb[l];
			strip(Z_TRAIL, x - wob, x + wob, BZ_STRIKE, ze, c, rgb_scale(c, 2400), 0);
			strip(Z_TRAIL - 1, x - 12, x + 12, BZ_STRIKE, ze, RGB(255, 255, 255), c, 0);
		}
	for (int i = P->first; i < P->nnotes; i++) {
		const Note *n = &P->notes[i];
		int z = note_z(n->ms);
		if (z > BZ_FAR) break;
		if (P->state[i] == 1) continue;
		int dead = P->state[i] == 2 || (int) n->ms < g.now - WINDOW;
		for (int l = 0; l < P->lanes; l++) {
			if (!(n->mask >> l & 1)) continue;
			int x = note_x(l);
			if (n->sustain) {
				int za = z < BZ_NEAR ? BZ_NEAR : z, ze = clampi(note_z(n->ms + n->sustain), BZ_NEAR, BZ_FAR);
				if (ze > za) {
					Rgb c = dead ? RGB(70, 66, 70) : rgb_scale(P->sp_on ? RGB(90, 210, 255) : lane_rgb[l], 2900);
					strip(Z_TRAIL, x - 26, x + 26, za, ze, rgb_scale(c, fade(za, 4096)), rgb_scale(c, fade(ze, 4096)), 0);
				}
			}
			if (z < BZ_NEAR) continue;
			DVECTOR p;
			int sz = project(x, 0, z, &p);
			int fw = lane_w * 334 / 200 * 256 / sz, ph = fw * 15 / 32, pw = fw * kx >> 12;
			int id = n->flags & NF_SP ? SPR_STARGEM0 + l : n->flags & NF_HOPO ? SPR_HOPO0 + l : SPR_GEM0 + l;
			if (P->sp_on) id = n->flags & NF_HOPO ? SPR_HOPO_SP : SPR_GEM_SP;
			Rgb c = rgb_scale(dead ? RGB(50, 50, 50) : WHITE, P->dark ? fade(z, 4096) : clampi((BZ_FAR - z) * 4096 / 500, 0, 4096));
			// Mais perto = mais na frente
			spr_draw(Z_NOTE + (z > BZ_STRIKE + 900 ? 2 : z > BZ_STRIKE + 300 ? 1 : 0), id, p.vx - pw / 2, p.vy - ph * 5 / 8, pw, ph, c, 0);
			if ((n->flags & NF_SP) && !P->sp_on && !dead)
				spr_draw(Z_NOTE + 3, SPR_GLOW, p.vx - pw, p.vy - ph * 5 / 4, pw * 2, ph * 2, rgb_scale(lane_rgb[l], 1300), F_ADD);
		}
	}
	for (int l = 0; l < P->lanes; l++) {               // labaredas de acerto
		if (P->flame[l] <= 0) continue;
		DVECTOR p;
		project(lane_x(l), 0, BZ_STRIKE, &p);
		int k = clampi(P->flame[l] * 340, 0, 4096), h = 30 + (k * 26 >> 12), fw = 54 * kx >> 12;
		int f = (frame_no / 3 + l) & 3;
		spr_draw(Z_FX, (P->sp_on ? SPR_HIT_SP0 : l == 5 ? SPR_HIT_RX0 : SPR_HIT0) + f, p.vx - fw / 2, p.vy - h + 7, fw, h, rgb_scale(RGB(150, 150, 150), k), F_ADD);
		spr_draw(Z_FX + 1, SPR_GLOW, p.vx - fw * 46 / 54, p.vy - 24, fw * 92 / 54, 44, rgb_scale(P->sp_on ? RGB(60, 140, 200) : l == 5 ? RGB(130, 40, 190) : RGB(190, 110, 40), k), F_ADD);
	}
}

// Corda arrebentada: as pontas soltas chicoteiam e um aviso conta os apertos que faltam.
static void draw_cut(void) {
	if (!P->cut_n) return;
	int x = lane_x(P->cut);
	for (int i = 0; i < 6; i++) {
		int w0 = isin(frame_no * 170 + i * 700) * (i * 9) >> 12, w1 = isin(frame_no * 170 + (i + 1) * 700) * ((i + 1) * 9) >> 12;
		DVECTOR a, b;
		project(x + w0, 0, BZ_STRIKE + 120 + i * 110, &a);
		project(x + w1, 0, BZ_STRIKE + 230 + i * 110, &b);
		DVECTOR q[4] = {{b.vx - 1, b.vy}, {b.vx + 1, b.vy}, {a.vx - 1, a.vy}, {a.vx + 1, a.vy}};
		quad_f(Z_TRAIL - 1, q, RGB(255, 220, 130), 0);
	}
	DVECTOR p;
	project(x, 0, BZ_STRIKE, &p);
	char t[4] = {'0' + P->cut_n, 0};
	spr_draw(Z_FX + 1, SPR_GLOW, p.vx - 30, p.vy - 22, 60, 44, (frame_no & 4) ? RGB(200, 40, 20) : RGB(90, 20, 10), F_ADD);
	text(Z_FX - 1, FONT_L, p.vx, p.vy - 12, TXT_CENTER, t, (frame_no & 4) ? WHITE : RGB(128, 90, 40));
}

void board_draw(Player *p) {
	P  = p;
	kx = g.split ? 2950 : 4096;
	lane_w = p->lanes < 6 ? 200 : g.split ? 167 : 184;
	half_w = lane_w * p->lanes / 2;
	geom_view_x(0, -1190, 0, g.split ? (p->side ? 408 : 104) : 256, 31 + g.slide, 256, 6554 * kx >> 12);
	draw_board();
	draw_notes();
	draw_cut();
}
