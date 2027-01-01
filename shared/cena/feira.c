// A Feira (issue 31), no lugar do quintal: a praça vem pintada de tools/feira.py em três luzes, a do céu, a das lâmpadas e a do fogo, que se somam aqui.
// O multiplicador acende a feira, o fogo clareia o chão e as barracas na cor dele, e a gente, as bandeirinhas e as lâmpadas se mexem com a música.
#include "feira_gen.h"
static int way_sky(void), way_yard(void);      // a Encruzilhada, em encruzilhada.c

static int lamps, glee;            // quanto as lâmpadas estão acesas, e quanto a gente se anima, 0..4096

// Uma figura da folha da Feira: cantos em 1/SUB de ponto, contados do meio da tela
static void fair_quad(int z, int id, const int (*p)[2], Rgb c, int flags) {
	Prim *q = add(z); q->kind = 3; q->id = id; q->flags = flags;
	for (int i = 0; i < 4; i++) { q->x[i] = p[i][0] + FW * SUB / 2; q->y[i] = p[i][1]; q->u[i] = i & 1 ? 4096 : 0; q->v[i] = i & 2 ? 4096 : 0; q->c[i] = c; }
}
static void fair_box(int z, int id, int x, int y, int w, int h, Rgb c, int flags) {
	int p[4][2] = {{x, y}, {x + w, y}, {x, y + h}, {x + w, y + h}};
	fair_quad(z, id, p, c, flags);
}
static int blend(int a, int b, int k) { return a + ((b - a) * k >> 12); }

static int fair_sky(int hor) {
	static const int16_t on[5] = {700, 2500, 3000, 3600, 4096};
	(void) hor;
	if (outdoors != 1) return way_sky();
	extra = fair_at;
	int to = S->dead ? on[0] : S->haunt ? 4096 : on[clampi(S->mult, 1, 4)], up = clampi((S->mult - 1) * 1100, 0, 3300) + (S->star ? 800 : 0);
	lamps = ease(lamps, to, 4);
	glee = ease(glee, S->playing && !S->dead && !S->scared ? 700 + up : 0, 5);
	int day = S->dead ? 84 : 128, pulse = S->playing ? 4096 - ((S->beat & 4095) >> 3) : 4000;       // a rede elétrica da feira arfa na batida
	int k = lamps * pulse >> 12, b = star_mix;
	Rgb l = RGB(blend(128, 62, b) * k >> 12, blend(128, 92, b) * k >> 12, blend(128, 150, b) * k >> 12);
	l = RGB(clampi(l.r + S->lamp.r / 5, 0, 255), clampi(l.g + S->lamp.g / 5, 0, 255), clampi(l.b + S->lamp.b / 5, 0, 255));      // a luz da batida, se ligada, tinge as lâmpadas
	int f = S->dead ? 0 : (900 + fire_lvl * 5 / 4) * flick >> 12;
	fair_box(Z_SKY, FAIR_SKY, -PX(500), 0, PX(1000), PX(FH), RGB(blend(day, 100, b), blend(day, 112, b), blend(day, 150, b)), 0);
	fair_box(Z_SKY - 1, FAIR_LAMPS, -PX(500), 0, PX(1000), PX(FH), l, F_ADD);
	if (f) fair_box(Z_SKY - 2, FAIR_FIRE, warm[0], warm[1], warm[2], warm[3], rgb_scale(RGB(tint.r / 2, tint.g / 2, tint.b / 2), f), F_ADD);
	return 1;
}

static int fair_ground(void) { return outdoors; }
static int fair_eyes(void) { return outdoors == 1; }

// A gente, as bandeirinhas e o clarão de cada lâmpada
static int fair_yard(void) {
	if (outdoors != 1) return way_yard();
	Rgb c = RGB(blend(66, 128, lamps), blend(62, 128, lamps), blend(72, 128, lamps));
	if (star_mix) c = RGB(blend(c.r, 74, star_mix), blend(c.g, 104, star_mix), blend(c.b, 150, star_mix));
	for (int i = 0; i < FAIR_FOLK; i++) {
		int ph = S->playing ? S->beat + i * 700 : tm * 30 + i * 1500, live = S->playing ? 500 + glee : 800;
		int turn = (tug(ph / 2) * 60 >> 12) * live >> 12, u = ph & 4095, up = u < 1700 ? (isin(u * 2048 / 1700) * folk[i].h >> 12) * glee / 4096 / 22 : 0;
		if (S->scared) turn = (int) (rnd() % 30) - 15;
		if (S->dead) { turn = i & 1 ? 130 : -130; up = 0; }
		int sn = isin(turn), cs = icos(turn), p[4][2];
		for (int j = 0; j < 4; j++) {                      // em volta do pé; o ponto da tela é 1,6 vez mais estreito
			int x = (j & 1 ? folk[i].x + folk[i].w : folk[i].x) * 5 / 8, y = j & 2 ? folk[i].y + folk[i].h : folk[i].y;
			p[j][0] = folk[i].px + ((x * cs - y * sn) >> 12) * 8 / 5; p[j][1] = folk[i].py + ((y * cs + x * sn) >> 12) - up;
		}
		fair_quad(Z_SKY - 3, FAIR_P0 + i, p, c, 0);
	}
	DVECTOR o;
	for (int i = 0; i < FAIR_FLAGS; i++) {                 // papel de seda no vento
		int sz = project(flags[i].x, -flags[i].y, flags[i].z, &o), w = 62 * view_h / sz, a = isin(tm * 26 + flags[i].x * 3 + flags[i].z) * 260 + isin(tm * 61 + i * 900) * 90 >> 12, x = o.vx - 256 * SUB, dx = a * w >> 10;
		int hw = w * 4 / 5, p[4][2] = {{x - hw, o.vy}, {x + hw, o.vy}, {x - hw + dx * 8 / 5, o.vy + w * 5 / 4}, {x + hw + dx * 8 / 5, o.vy + w * 5 / 4}};
		static const uint8_t paper[6][3] = {{196, 40, 34}, {226, 168, 36}, {38, 92, 176}, {44, 132, 70}, {206, 70, 128}, {214, 206, 184}};
		const uint8_t *h = paper[flags[i].c];
		int k = 1500 + lamps / 3 + (a > 0 ? a * 2 : a);
		fair_quad(Z_SKY - 5, FAIR_FLAG, p, RGB(h[0] * k * c.r >> 19, h[1] * k * c.g >> 19, h[2] * k * c.b >> 19), 0);
	}
	for (int i = 0; i < FAIR_BULBS; i++) {                 // de três em três, cada fio pisca no compasso
		int sz = project(bulbs[i].x, -bulbs[i].y, bulbs[i].z, &o), big = bulbs[i].c == 9, w = (big ? 330 : 150) * view_h / sz;
		int k = lamps * (big ? 3300 + (isin(tm * 90 + i * 1300) * 300 >> 12) : S->playing && (S->beat >> 12) % 3 == i % 3 ? 4600 - (S->beat & 4095) / 3 : 2500) >> 12;
		static const uint8_t hue[5][3] = {{120, 66, 28}, {130, 34, 20}, {34, 110, 48}, {34, 70, 136}, {128, 104, 30}};
		const uint8_t *h = hue[big ? 0 : bulbs[i].c];
		fair_box(Z_SKY - 4, FAIR_GLOW, o.vx - 256 * SUB - w * 4 / 5, o.vy - w / 2, w * 8 / 5, w, rgb_scale(RGB(h[0], h[1], h[2]), k), F_ADD);
	}
	return 1;
}

// As chamas de sempre, menores e erguidas até a borda do tacho: atrás delas há céu claro e casa branca
static int fair_fire(void) {
	if (outdoors != 1) return 0;
	MATRIX m = cam;
	int lv = fire_lvl;
	Rgb was = tint;
	fire_lvl = lv * 7 / 12; tint = rgb_scale(tint, 2100);
	m.t[1] -= FAIR_RIM;
	gte_matrix(&m);
	bonfire_body();
	gte_matrix(&cam);
	fire_lvl = lv; tint = was;
	return 1;
}
