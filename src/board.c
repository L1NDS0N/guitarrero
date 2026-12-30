// Esteira: tábua, trilhos, trastes, cordas, pinos e efeitos de uma pista (uma por jogador). A arte vem de tools/ps1_board.py e o jeito é o de web/js/view.js.
#include "play.h"
#include "scene.h"
#include "hud_gen.h"

#define BZ_NEAR   1440                       // abaixo da última linha da tela
#define BZ_STRIKE 1790
#define BZ_FAR    4560
#define EYE       1190                       // altura do olho sobre a tábua
#define RAIL_W    42                         // largura e altura do trilho
#define RAIL_H    24

const Rgb lane_rgb[NLANES] = {{40, 230, 80}, {255, 50, 50}, {255, 220, 40}, {60, 130, 255}, {255, 145, 30}, {186, 70, 255}};

static Player *P;                            // jogador em desenho
static int lane_w, half_w;                   // cinco pistas de 200; seis alargam a esteira no solo
static int ofx, ofy, wide, tall;             // ponto de fuga e escala em X; na tela dividida a esteira aperta para 0,72, e o pino abaixa um pouco (tall, em 16 avos da largura)

/* ---------------------------------------------------------------- perspectiva: a tábua é plana e o olho não se mexe, então uma divisão serve à linha inteira */

typedef struct { int y, k; } Row;            // y na tela e pontos por unidade em X (16.16) a uma distância
static Row row(int z) { int d = (256 << 15) / z; return (Row) {ofy + (EYE * d >> 15), d * wide >> 13}; }
static inline int sx(Row r, int x) { return ofx + (x * r.k >> 16); }
static inline DVECTOR on(Row r, int x) { return (DVECTOR) {sx(r, x), r.y}; }
static int lift(Row r, int h) { return r.y - (h * (r.y - ofy) / EYE); }   // a mesma linha, h unidades acima da tábua

// Peças escritas direto em palavras: a esteira tem mais de cem por quadro
#define XY(x, y) (((x) & 0xffff) | (uint32_t) (y) << 16)
static inline uint32_t word(Rgb c) { return c.r | c.g << 8 | c.b << 16; }

static void strip(int z, int x0, int x1, Row a, Row b, Rgb ca, Rgb cb, int flags) {   // faixa deitada, da linha a (perto) à b
	uint32_t *q = gfx_prim(z, sizeof(POLY_G4)), far = word(cb), near = word(ca);
	((uint8_t *) q)[3] = 8;
	q[1] = far | (flags ? 0x3a : 0x38) << 24; q[2] = XY(sx(b, x0), b.y);
	q[3] = far;  q[4] = XY(sx(b, x1), b.y);
	q[5] = near; q[6] = XY(sx(a, x0), a.y);
	q[7] = near; q[8] = XY(sx(a, x1), a.y);
	if (flags) gfx_blend(z, flags);
}

// Ladrilho com luz por linha: xa, ya de perto; xb, yb de longe
static inline void tile(int z, const Sprite *s, int u, int v, int w, int h, int xb0, int xb1, int yb, int xa0, int xa1, int ya, uint32_t cb, uint32_t ca) {
	uint32_t *q = gfx_prim(z, sizeof(POLY_GT4));
	int u0 = u + s->u, u1 = u0 + w - 1, v0 = (v + s->v) << 8, v1 = v0 + ((h - 1) << 8);
	((uint8_t *) q)[3] = 12;
	q[1] = cb | 0x3c << 24; q[2] = XY(xb0, yb); q[3] = u0 | v0 | (uint32_t) s->clut << 16;
	q[4] = cb;  q[5] = XY(xb1, yb);  q[6] = u1 | v0 | (uint32_t) s->tpage << 16;
	q[7] = ca;  q[8] = XY(xa0, ya);  q[9] = u0 | v1;
	q[10] = ca; q[11] = XY(xa1, ya); q[12] = u1 | v1;
}

static int fade(int z, int k) {              // some no breu ao longe
	int f = clampi((BZ_FAR - z) * 4096 / 900, 0, 4096);
	if (P->dark)                             // Breu no Quintal: só se enxerga rente aos alvos
		f = f * (4096 - (clampi((z - BZ_STRIKE - 60) * 8, 0, 3900) * P->dark >> 12)) >> 12;
	return f * k >> 12;
}

static int lane_x(int l) { return (2 * l - P->lanes + 1) * lane_w / 2; }
static int note_x(int l) { return lane_x(l) * P->mirror >> 12; }   // o Saci espelha as notas
static int note_z(int ms) { return BZ_STRIKE + (ms - g.now) * (BZ_FAR - BZ_STRIKE) / P->appr; }
static Rgb own(int l) { return P->sp_on ? RGB(100, 220, 255) : lane_rgb[l]; }

/* ---------------------------------------------------------------- tábua */

#define ROW 200
static uint32_t wood_at(int z, Rgb wood, Rgb warm) {   // escurece ao longe, e a fogueira clareia o fundo
	int f = fade(z, 4096), w = P->dark ? 0 : clampi((z - 2900) * 3, 0, 4096) * f >> 12;
	int r = (wood.r * f + warm.r * w) >> 12, gr = (wood.g * f + warm.g * w) >> 12, b = (wood.b * f + warm.b * w) >> 12;
	return word(RGB(r > 255 ? 255 : r, gr > 255 ? 255 : gr, b > 255 ? 255 : b));
}

static void draw_deck(void) {
	const Sprite *w = &hud_spr[H_DECK].s, *t = &hud_spr[H_RAIL].s;
	int off = (P->scroll >> 8) % ROW, idx = (P->scroll >> 8) / ROW, beat = 3400 + (isin(frame_no * 60) * 500 >> 12);
	Rgb wood = P->miss_flash ? RGB(190, 84, 76) : P->sp_on ? RGB(96, 118, 176) : RGB(128, 124, 128), warm = rgb_scale(P->sp_on ? RGB(40, 90, 190) : RGB(190, 84, 20), beat);
	Row a = row(BZ_NEAR - off);
	uint32_t ca = wood_at(BZ_NEAR - off, wood, warm);
	for (int r = 0, z = BZ_NEAR - off; z < BZ_FAR;) {
		int far = z > 2700 && !((idx + r) & 1), n = far ? 2 : 1;   // longe, fileiras de duas em duas
		z += n * ROW;
		int cols = far || g.split || z > 2050 ? 2 : 4, cu = 224 / cols, wide_u = 2 * half_w / cols, v = (4 - n - ((idx + r) & 3)) * 32;
		Row b = row(z);
		uint32_t cb = wood_at(z, wood, warm);
		int xb = sx(b, -half_w), xa = sx(a, -half_w), yb = lift(b, RAIL_H), ya = lift(a, RAIL_H);
		tile(Z_BOARD + 1, t, 0, 0, 16, n * 32, sx(b, -half_w - RAIL_W), xb, yb, sx(a, -half_w - RAIL_W), xa, ya, cb, ca);      // topo dos trilhos
		for (int i = 0, x = -half_w; i < cols; i++) {
			x += wide_u;
			int xb1 = sx(b, x), xa1 = sx(a, x);
			tile(Z_BOARD + 3, w, i * cu, v, cu, n * 32, xb, xb1, b.y, xa, xa1, a.y, cb, ca);
			xb = xb1; xa = xa1;
		}
		tile(Z_BOARD + 1, t, 0, 0, 16, n * 32, xb, sx(b, half_w + RAIL_W), yb, xa, sx(a, half_w + RAIL_W), ya, cb, ca);
		r += n; a = b; ca = cb;
	}
}

static void draw_rails(Row n, Row f) {        // lado de dentro do trilho e o filete aceso na quina
	Rgb lit = P->sp_on ? RGB(80, 200, 255) : RGB(226, 140, 70), in = RGB(44, 22, 14), no = RGB(0, 0, 0);
	int yn = lift(n, RAIL_H), yf = lift(f, RAIL_H);
	for (int s = -1; s <= 1; s += 2) {
		int xn = sx(n, s * half_w), xf = sx(f, s * half_w), d = s < 0 ? 2 : -2;
		DVECTOR p[4] = {{xf, yf}, {xf, f.y}, {xn, yn}, {xn, n.y}}, q[4] = {{xf, yf}, {xf + (d >> 1), yf}, {xn, yn}, {xn + d, yn}};
		Rgb c[4] = {no, no, in, in}, k[4] = {no, no, lit, lit};
		quad_g(Z_BOARD + 1, q, k, 0);
		quad_g(Z_BOARD + 1, p, c, 0);
	}
}

static void draw_frets(void) {               // trastes no tempo da música: o do compasso é mais grosso
	const Sprite *s = &hud_spr[H_FRET].s;
	for (int i = g.beat_i > 0 ? g.beat_i - 1 : 0; i < g.nbeats; i++) {
		int z = note_z(g.beats[i] & 0x7fffffff), bar = g.beats[i] >> 31;
		if (z > BZ_FAR) break;
		if (z < BZ_NEAR) continue;
		Row r = row(z);
		int h = (r.y - ofy) * (bar ? 5 : 3) >> 7, x0 = sx(r, -half_w), x1 = sx(r, half_w);
		if (h < 2) h = 2;
		DVECTOR p[4] = {{x0, r.y - h / 2}, {x1, r.y - h / 2}, {x0, r.y - h / 2 + h}, {x1, r.y - h / 2 + h}};
		quad_spr(Z_BOARD + 2, s, p, rgb_scale(WHITE, fade(z, bar ? 4096 : 2800)), 0);
	}
}

/* ---------------------------------------------------------------- cordas: o que strings.js faz, com doze pedaços */

#define SEG 12
#define PLUCK_MS 340
static const int16_t cord_z[SEG + 1] = {1790, 1935, 2092, 2261, 2445, 2643, 2857, 3089, 3339, 3610, 3902, 4219, 4560};

static void line4(int z, const DVECTOR *p, int dx, Rgb c) {     // três pedaços numa peça só
	uint32_t *q = gfx_prim(z, 7 * 4);
	((uint8_t *) q)[3] = 6;
	q[1] = c.r | c.g << 8 | c.b << 16 | 0x4c << 24;
	for (int i = 0; i < 4; i++) q[2 + i] = XY(p[i].vx + dx, p[i].vy);
	q[6] = 0x55555555;
}

// Grave: onda larga e lenta; aguda: miúda e rápida
static const uint8_t waves[2][NLANES] = {{2, 3, 4, 5, 6, 6}, {2, 3, 3, 4, 5, 6}}, sway[2][NLANES] = {{22, 20, 18, 16, 14, 14}, {22, 20, 19, 17, 16, 14}};
static int16_t swing_at[7][SEG + 1];          // seno de cada quantidade de ondas, em 2.12
static int beat_of(int l, int t) { return icos(t * (7 + (7 * l >> 2)) * 4); }
static int swing(int k, int i, int a) { return a * swing_at[k][i] >> 18; }

static void draw_cords(Row n, Row s, Row f) {
	static Row w[SEG + 1];                    // só muda na subida da esteira no começo e de um jogador para dois
	static int was;
	if (was != ofy + wide) {
		was = ofy + wide;
		for (int i = 0; i <= SEG; i++) {
			w[i] = row(cord_z[i]);
			for (int k = 0; k < 7; k++) swing_at[k][i] = isin(2048 * k * i / SEG);
		}
	}
	Rgb rest = P->sp_on ? RGB(84, 134, 186) : RGB(176, 136, 92), mid = rgb_scale(rest, 3500), no = RGB(0, 0, 0);
	for (int l = 0; l < P->lanes; l++) {
		if (P->cut_n && P->cut == l) continue;
		int x = lane_x(l), t = g.now - P->cord[l].t, kind = P->hold[l] >= 0 ? STILL : P->cord[l].kind;
		DVECTOR p[SEG + 1];
		int busy = !P->dark && ((kind == PLUCK && t < PLUCK_MS) || (kind == LIMP && t < 480) || (kind == SNAP && t < SNAP_MS));
		strip(Z_BOARD + 1, x - 4, x + 4, n, busy ? s : f, rest, busy ? mid : no, 0);
		if (!busy) continue;
		if (kind == PLUCK) {
			int e = (PLUCK_MS - t) * 4096 / PLUCK_MS, k = waves[P->lanes > 5][l], a;
			e = e * e >> 12;
			a = sway[P->lanes > 5][l] * e >> 12;
			int amp = a * beat_of(l, t) >> 6;
			for (int i = 0; i <= SEG; i++) p[i] = on(w[i], x + swing(k, i, amp));
			Rgb c = own(l), far = rgb_scale(c, 1200 + e * 2 / 3);
			c = rgb_scale(c, 2000 + e / 2);
			for (int i = 0; i < SEG; i += 3) { line4(Z_BOARD + 1, p + i, 0, i < 6 ? c : far); if (i < 6) line4(Z_BOARD + 1, p + i, 1, c); }
			// rastro da vibração: a barriga de cada onda, acesa
			int m = SEG / k;
			if (e > 700) {
				Rgb b = rgb_scale(own(l), e >> 2);
				for (int i = 0; i < SEG; i += 2 * m) {
					int i1 = i + m, i2 = i + 2 * m;
					if (i2 > SEG) i2 = SEG;
					if (i1 > SEG) i1 = SEG;
					DVECTOR q[4] = {p[i2], on(w[i1], x + a), on(w[i1], x - a), p[i]};
					quad_f(Z_BOARD + 1, q, b, F_ADD | F_KEEP);
				}
				gfx_blend(Z_BOARD + 1, F_ADD);
			}
		} else if (kind == LIMP) {
			int e = clampi(t * 68, 0, 4096) * clampi((480 - t) * 13, 0, 4096) >> 12;
			for (int i = 0; i <= SEG; i++) {
				int q = swing_at[1][i], bend = (43 * q >> 12) * q + 13 * (swing_at[5][i] * q >> 12);
				p[i] = on(w[i], x + ((bend >> 6) * e * (12 + i / 2) / 12 >> 18));
			}
			for (int i = 0; i < SEG; i += 3) line4(Z_BOARD + 1, p + i, 0, rgb_scale(RGB(196, 188, 184), 1800 + e / 2));
		} else {   // as duas pontas se enrolam
			int a = clampi(t * 22, 0, 4096), len = 5600 - 2200 * a / 4096;          // em pedaços da corda, com três casas
			Rgb c = rgb_scale(RGB(214, 204, 196), clampi((SNAP_MS - t) * 20, 0, 4096));
			for (int side = 0; side < 2; side++) {
				for (int i = 0; i < 7; i++) {
					int q = i * 4096 / 6, at1000 = side ? 12000 - q * len / 4096 : q * len / 4096, j = clampi(at1000 / 1000, 0, SEG - 1), u = at1000 - j * 1000;
					int off = (100 * (q * q >> 12) >> 12) * a / 4096 * icos(3260 * (q * a >> 12) / 4096) >> 12;
					Row r = {w[j].y + (w[j + 1].y - w[j].y) * u / 1000, w[j].k + (w[j + 1].k - w[j].k) * u / 1000};
					p[i] = on(r, x + (side ? off : -off));
				}
				line4(Z_BOARD, p, 0, c); line4(Z_BOARD, p + 3, 0, c);
				line4(Z_BOARD, p, 1, c); line4(Z_BOARD, p + 3, 1, c);
			}
		}
	}
}

/* ---------------------------------------------------------------- manobras do manche (tricks.c), como em web/js/moveview.js */

void lean_arrow(int z, int cx, int cy, int w, int d, int k) {   // de frente para trás: brasa, contorno escuro
	Rgb c = rgb_scale(pl[0].sp_on ? RGB(150, 226, 255) : RGB(255, 208, 90), k), o = rgb_scale(RGB(30, 12, 10), k);
	int h = w * 5 / 8;
	for (int i = 0; i < 2; i++) {              // o segundo é o contorno, um ponto maior para cada lado
		int a = w + i * 3, b = h + i * 2, neck = cx + d * (i ? -1 : 1), tail = cx - d * a;
		DVECTOR p[4] = {{cx + d * a, cy}, {neck, cy - b}, {neck, cy + b}, {neck, cy + b}};
		quad_f(z, p, i ? o : c, 0);
		rect_f(z, tail < neck ? tail : neck, cy - b * 3 / 8 - i, (tail < neck ? neck - tail : tail - neck) + 1, b * 3 / 4 + 1 + i * 2, i ? o : c, 0);
	}
}

static const Trick *trick_at(int i) {         // a manobra desta nota, se é a que vem
	const Tricks *t = &tricks;
	return P == &pl[0] && t->on && t->i < t->n && t->list[t->i].note == i ? &t->list[t->i] : 0;
}
static int toward(const Trick *m, int mask, int l) { return m->dir ? m->dir : mask >> (l + 1) ? -1 : 1; }   // nos dois manches, cada nota vai para fora

// Quanto a nota longa se afasta do meio da pista a tantos ms do começo dela
static int bend(const Trick *m, const Note *n, int l, int ms) {
	int q = clampi(ms, 0, n->sustain) * 4096 / n->sustain;
	if (m->kind != T_PUMP) return toward(m, n->mask, l) * 62 * isin(q >> 1) >> 12;
	int e = clampi((q < 2048 ? q : 4096 - q) * 6, 0, 4096);
	return toward(m, n->mask, l) * (44 * e >> 12) * isin((clampi(ms, 0, n->sustain) * 16 % (2 * m->beat)) * 2048 / m->beat) >> 12;
}

static void draw_held(int l, Row s) {         // a nota segurada é a corda grossa, vibrando até onde ela acaba
	const Note *n = &P->notes[P->hold[l]];
	int ze = clampi(note_z(n->ms + n->sustain), BZ_STRIKE, BZ_FAR), x = note_x(l), k = waves[P->lanes > 5][l];
	if (ze < BZ_STRIKE + 12) return;
	int amp = (sway[P->lanes > 5][l] + 4) * beat_of(l, g.now - P->cord[l].t) >> 6;
	Rgb c = own(l), glow = rgb_scale(c, 1100);
	Row a = s;
	const Trick *m = trick_at(P->hold[l]);
	int xa = x + (m ? bend(m, n, l, g.now - (int) n->ms) : 0);
	if (!m) strip(Z_TRAIL + 1, x - 58, x + 58, s, row(ze), glow, rgb_scale(glow, 1400), F_ADD);
	for (int i = 1; i <= SEG; i++) {
		int z = cord_z[i] < ze ? cord_z[i] : ze, xb = x + swing(k, i, amp) + (m ? bend(m, n, l, g.now - (int) n->ms + (z - BZ_STRIKE) * P->appr / (BZ_FAR - BZ_STRIKE)) : 0);
		Row b = row(z);
		DVECTOR p[4] = {on(b, xb - 19), on(b, xb + 19), on(a, xa - 19), on(a, xa + 19)}, q[4] = {on(b, xb - 6), on(b, xb + 6), on(a, xa - 6), on(a, xa + 6)};
		quad_f(Z_TRAIL, p, c, 0);
		quad_f(Z_TRAIL - 1, q, RGB(255, 250, 236), 0);
		if (z == ze) break;
		a = b; xa = xb;
	}
}

/* ---------------------------------------------------------------- pinos */

// Pino em pé na tábua: w em unidades; small: há um desenho menor, para longe
#define PIN(w) ((w) * 113 / 100)             // com a sombra
static void pin(int z, int id, int small, Row r, int x, Rgb c) {
	int w = PIN(lane_w) * r.k >> 16, h = PIN(lane_w) * (r.y - ofy) * tall / (EYE * 16), cx = sx(r, x), y = r.y - h * 15 / 32;
	DVECTOR p[4] = {{cx - w / 2, y}, {cx - w / 2 + w, y}, {cx - w / 2, y + h}, {cx - w / 2 + w, y + h}};
	quad_spr(z, &hud_spr[id + (small && w < 28)].s, p, c, 0);
}

static void ribbon(int x, Row a, Row b, Rgb c, int fa, int fb) {   // nota longa que vem vindo: beira escura e luz no meio
	Rgb ca = rgb_scale(c, fa), cb = rgb_scale(c, fb);
	strip(Z_TRAIL - 1, x - 5, x + 5, a, b, rgb_scale(RGB(255, 240, 220), fa * 3 / 4), rgb_scale(RGB(255, 240, 220), fb / 2), 0);
	strip(Z_TRAIL, x - 18, x + 18, a, b, ca, cb, 0);
	strip(Z_TRAIL + 1, x - 25, x + 25, a, b, RGB(14, 8, 10), RGB(8, 4, 6), 0);
}

static void bent(const Trick *m, const Note *n, int l, int x, int za, int ze, Rgb c, int dead) {   // a mesma nota longa, torta para o lado pedido
	#define BENT 8
	Row a = row(za);
	int ms0 = g.now - (int) n->ms, per = BZ_FAR - BZ_STRIKE, xa = x + bend(m, n, l, ms0 + (za - BZ_STRIKE) * P->appr / per);
	for (int i = 1; i <= BENT; i++) {
		int z = za + (ze - za) * i / BENT, xb = x + bend(m, n, l, ms0 + (z - BZ_STRIKE) * P->appr / per);
		Row b = row(z);
		Rgb k = rgb_scale(c, fade(z, 4096));
		DVECTOR p[4] = {on(b, xb - 5), on(b, xb + 5), on(a, xa - 5), on(a, xa + 5)}, q[4] = {on(b, xb - 18), on(b, xb + 18), on(a, xa - 18), on(a, xa + 18)};
		if (!dead) quad_f(Z_TRAIL - 1, p, rgb_scale(RGB(255, 240, 220), fade(z, 2800)), 0);
		quad_f(Z_TRAIL, q, k, 0);
		a = b; xa = xb;
	}
}

static void draw_targets(Row s) {
	for (int l = 0; l < P->lanes; l++) {
		int x = lane_x(l), down = P->held >> l & 1;
		pin(Z_TRAIL + 2, (down ? H_TARGET_ON0 : H_TARGET0) + l, 0, s, x, WHITE);
		if (down && P->hold[l] < 0) strip(Z_BOARD, x - lane_w * 9 / 20, x + lane_w * 9 / 20, s, row(BZ_STRIKE + 900), rgb_scale(lane_rgb[l], 1100), RGB(0, 0, 0), F_ADD);
	}
}

static void draw_notes(void) {
	for (int i = P->first; i < P->nnotes; i++) {
		const Note *n = &P->notes[i];
		int z = note_z(n->ms);
		if (z > BZ_FAR) break;
		if (P->state[i] == 1) continue;
		int dead = P->state[i] == 2 || (int) n->ms < g.now - WINDOW, end = n->sustain ? clampi(note_z(n->ms + n->sustain), BZ_NEAR, BZ_FAR) : 0;
		if (z < BZ_NEAR && end <= BZ_NEAR) continue;
		int za = z < BZ_NEAR ? BZ_NEAR : z, layer = Z_NOTE + (z > BZ_STRIKE + 900 ? 2 : z > BZ_STRIKE + 300 ? 1 : 0);   // mais perto = mais na frente
		Row r = row(za), e = end > za ? row(end) : r;
		const Trick *m = dead ? 0 : trick_at(i);
		Rgb c = rgb_scale(dead ? RGB(50, 50, 50) : WHITE, P->dark ? fade(z, 4096) : clampi((BZ_FAR - z) * 4096 / 500, 0, 4096));
		for (int l = 0; l < P->lanes; l++) {
			if (!(n->mask >> l & 1)) continue;
			int x = note_x(l), hopo = n->flags & NF_HOPO, star = (n->flags & NF_SP) && !P->sp_on;
			if (end > za && m) bent(m, n, l, x, za, end, rgb_scale(own(l), 3300), dead);
			else if (end > za) ribbon(x, r, e, dead ? RGB(70, 66, 70) : rgb_scale(own(l), 3300), fade(za, 4096), fade(end, 4096));
			if (z < BZ_NEAR) continue;
			if (m && z < BZ_FAR - 300) {
				int w = lane_w * r.k >> 17, y = r.y - (lane_w * (r.y - ofy) * tall / (EYE * 48)), go = m->kind == T_PUMP ? isin((g.now & 1023) * 4) * w >> 14 : 0;
				if (m->kind != T_PUMP) lean_arrow(layer, sx(r, x), y, w * 5 / 8, toward(m, n->mask, l), 4096);
				else for (int d = -1; d <= 1; d += 2) lean_arrow(layer, sx(r, x) + d * w * 5 / 8 + go, y, w * 3 / 8, d, 4096);   // as duas vão e vêm juntas
			}
			pin(layer, P->sp_on ? hopo ? H_HOPO_SP : H_GEM_SP0 + 2 * l : (star ? H_STARGEM0 : hopo ? H_HOPO0 : H_GEM0) + 2 * l, 1, r, x, c);
			if (star && !dead) {                 // enche a garrafa: já vem com a chama azul
				int w = lane_w * r.k >> 16, h = lane_w * (r.y - ofy) / EYE * 5 / 4, k = 2700 + (isin(frame_no * 90 + i * 700) * 500 >> 12);
				spr_draw(layer + 1, SPR_GLOW, sx(r, x) - w, r.y - h, w * 2, h * 2, rgb_scale(RGB(50, 130, 255), k * c.r >> 7), F_ADD);
			}
		}
	}
}

/* ---------------------------------------------------------------- acerto: labareda, onda com a gravura do pino e brasas */

static void draw_hits(Row s) {
	static const int8_t go[6][2] = {{64, 0}, {-47, 43}, {6, -64}, {39, 50}, {-63, -11}, {54, -34}};   // rumo de cada brasa
	for (int l = 0; l < P->lanes; l++) {
		if (P->flame[l] <= 0) continue;
		int held = P->hold[l] >= 0, age = 18 - P->flame[l], cx = sx(s, lane_x(l)), lw = lane_w * s.k >> 16;
		int k = held ? 3300 : clampi(P->flame[l] * 340, 0, 4096), h = 30 + (k * 26 >> 12), fw = lw * 5 / 4, f = (frame_no / 3 + l) & 3;
		Rgb c = own(l);
		spr_draw(Z_FX, (P->sp_on ? SPR_HIT_SP0 : l == 5 ? SPR_HIT_RX0 : SPR_HIT0) + f, cx - fw / 2, s.y - h + 7, fw, h, rgb_scale(RGB(150, 150, 150), k), F_ADD);
		spr_draw(Z_FX + 1, SPR_GLOW, cx - lw, s.y - 22, lw * 2, 40, rgb_scale(c, k * 3 >> 3), F_ADD);
		if (!held) {
			int q = 4096 - (18 - age) * (18 - age) * 4096 / 324, r = lw * (2300 + (q * 5 >> 3)) >> 12, a = 4096 - age * age * age * 4096 / 5832, v = r * 9 / 16;
			DVECTOR p[4] = {{cx - r, s.y - v}, {cx + r, s.y - v}, {cx - r, s.y + v}, {cx + r, s.y + v}};
			quad_spr(Z_FX, &hud_spr[(P->sp_on ? H_WAVE_SP0 : H_WAVE0) + l].s, p, rgb_scale(c, a * 5 >> 3), F_ADD);
		}
		for (int i = 0; i < 6; i++) {
			int t = held ? (frame_no * 130 + i * 1500 + l * 800) & 4095 : age * 228, d = 10 + (40 * t >> 12);
			rect_f(Z_FX - 1, cx + (go[i][0] * d * lw >> 12) - 1, s.y - 6 - ((17 + i * 6) * t >> 12) + (14 * (t * t >> 12) >> 12) + (go[i][1] >> 5), t < 2500 ? 3 : 2, t < 2500 ? 2 : 1,
				P->sp_on ? RGB(150 + (i << 3), 226, 255) : RGB(255, 220 - (t >> 6), 120 - (t >> 6)), 0);
		}
	}
}

// Corda arrebentada pelo feitiço: as pontas soltas chicoteiam e um aviso conta os apertos que faltam.
static void draw_cut(Row s) {
	if (!P->cut_n) return;
	int x = lane_x(P->cut);
	for (int i = 0; i < 6; i++) {
		int w0 = isin(frame_no * 170 + i * 700) * (i * 9) >> 12, w1 = isin(frame_no * 170 + (i + 1) * 700) * ((i + 1) * 9) >> 12;
		DVECTOR a = on(row(BZ_STRIKE + 120 + i * 110), x + w0), b = on(row(BZ_STRIKE + 230 + i * 110), x + w1);
		DVECTOR q[4] = {{b.vx - 1, b.vy}, {b.vx + 1, b.vy}, {a.vx - 1, a.vy}, {a.vx + 1, a.vy}};
		quad_f(Z_TRAIL - 1, q, RGB(255, 220, 130), 0);
	}
	int cx = sx(s, x);
	char t[4] = {'0' + P->cut_n, 0};
	spr_draw(Z_FX + 1, SPR_GLOW, cx - 30, s.y - 22, 60, 44, (frame_no & 4) ? RGB(200, 40, 20) : RGB(90, 20, 10), F_ADD);
	text(Z_FX - 1, FONT_L, cx, s.y - 12, TXT_CENTER, t, (frame_no & 4) ? WHITE : RGB(128, 90, 40));
}

void board_draw(Player *p) {
	P = p;
	int kx = g.split ? 2950 : 4096;
	wide = 26214 * kx >> 12;                  // 1,6 do pixel estreito, em 2.14; a distância focal é 256
	ofx = g.split ? (p->side ? 408 : 104) : 256;
	ofy = 31 + g.slide;
	tall = g.split ? 10 : 12;
	lane_w = p->lanes < 6 ? 200 : g.split ? 167 : 184;
	half_w = lane_w * p->lanes / 2;
	Row n = row(BZ_NEAR), s = row(BZ_STRIKE), f = row(BZ_FAR);
	draw_rails(n, f);
	draw_frets();
	draw_cords(n, s, P->dark ? row(2700) : f);   // no Breu as cordas somem com a tábua
	draw_deck();
	draw_targets(s);
	for (int l = 0; l < P->lanes; l++) if (P->hold[l] >= 0) draw_held(l, s);
	draw_notes();
	draw_hits(s);
	draw_cut(s);
}
