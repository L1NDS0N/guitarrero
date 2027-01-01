// A Encruzilhada (issue 31), no lugar do quintal: meia-noite, pintada por tools/encruzilhada.py em três luzes, a da lua, a das velas e a do fogo.
// A fogueira é a de sempre. Aqui se mexem as fitas do cruzeiro, a neblina e a chama de cada vela, que o susto apaga uma a uma. Com o fogo alto, ou quando tudo dá errado,
// a procissão das almas aparece no fundo, de uma estrada para a outra.
#include "encruzilhada_gen.h"

static int wax, gust, souls;       // quanto as velas clareiam, o vento que as apaga e o quanto a procissão aparece, 0..4096
static int lit_wick(int i) { return clampi(4096 - (gust * 3 - (i * 7 % WAY_CANDLES) * 8192 / WAY_CANDLES), 0, 4096); }

static int way_sky(void) {
	if (outdoors != 2) return 0;
	extra = way_at;
	gust = ease(gust, S->dead || S->scared ? 4096 : 0, S->scared ? 4 : 5);
	int sum = 0, b = star_mix, day = S->dead ? 92 : 128, f = S->dead ? 0 : (900 + fire_lvl * 5 / 4) * flick >> 12;
	for (int i = 0; i < WAY_CANDLES; i++) sum += lit_wick(i);
	wax = (sum / WAY_CANDLES) * (3700 + (isin(tm * 47) + isin(tm * 113)) * 190 / 4096) >> 12;
	souls = ease(souls, S->dead ? 4096 : S->star ? 3400 : S->scared ? 2600 : S->playing ? clampi(S->mult - 2, 0, 3) * 620 : 900, 6);
	Rgb l = RGB(blend(128, 66, b) * wax >> 12, blend(128, 96, b) * wax >> 12, blend(128, 150, b) * wax >> 12);
	Rgb sky = RGB(blend(day, 104, b) + S->lamp.r / 12, blend(day, 116, b) + S->lamp.g / 12, blend(day, 152, b) + S->lamp.b / 12);      // a luz da batida, se ligada, chega à serra
	fair_box(Z_SKY, WAY_SKY, -PX(500), 0, PX(1000), PX(FH), sky, 0);
	fair_box(Z_SKY - 1, WAY_WAX, -PX(500), 0, PX(1000), PX(FH), l, F_ADD);
	if (f) fair_box(Z_SKY - 2, WAY_FIRE, blaze[0], blaze[1], blaze[2], blaze[3], rgb_scale(RGB(tint.r / 2, tint.g / 2, tint.b / 2), f), F_ADD);
	return 1;
}

static int way_yard(void) {
	if (outdoors != 2) return 0;
	DVECTOR o;
	int b = star_mix;
	// a procissão: em fila, devagar, da estrada da esquerda para a da direita, por trás de tudo
	enum { ROW = 14, LONG = (WAY_STEPS - 2) * 256 };
	for (int i = 0; i < ROW && souls > 60; i++) {
		int s = (tm * 2 + (ROW - i) * 420) % LONG, j = s >> 8, r = s & 255;
		int x = path[j][0] + ((path[j + 1][0] - path[j][0]) * r >> 8), z = path[j][1] + ((path[j + 1][1] - path[j][1]) * r >> 8);
		int k = (clampi(s * 7, 0, 4096) * clampi((LONG - s) * 7, 0, 4096) >> 12) * souls >> 12, kind = i == 0 ? 1 : i % 3 == 2 ? 2 : 0;
		int step = isin(tm * 34 + i * 1300), sz = project(x + (step * 14 >> 12), -((step > 0 ? step : -step) * 12 >> 12), z, &o), h = 630 * view_h / sz, w = 380 * view_h / sz * 8 / 5;
		k = k * (3500 + (isin(tm * 90 + i * 900) * 500 >> 12)) >> 12;
		fair_box(Z_SKY - 3, WAY_SOUL + kind, o.vx - 256 * SUB - w / 2, o.vy - h + h / 60, w, h, RGB(blend(128, 90, b) * k >> 12, blend(122, 118, b) * k >> 12, blend(120, 160, b) * k >> 12), F_ADD);
	}
	// neblina rente ao chão
	for (int i = 0; i < 9; i++) {
		int z = 3000 + i * 460, wide = 2500 + (i * 577 & 1023), x = (i * 2311 + tm * (2 + (i & 1)) * (i & 2 ? 1 : -1) / 2) % 9000;
		if (x < 0) x += 9000;
		int k = 2300 + (isin(tm * 5 + i * 1100) * 900 >> 12), sz = project(x - 4500, -60, z, &o), h = 430 * view_h / sz, w = wide * view_h / sz * 8 / 5;
		fair_box(Z_SKY - 4, WAY_GLOW, o.vx - 256 * SUB - w / 2, o.vy - h * 5 / 8, w, h, rgb_scale(RGB(blend(17, 12, b), blend(19, 24, b), blend(33, 46, b)), k), F_ADD);
	}
	// as fitas: cinco pedaços cada uma, presas em cima e soltas no vento
	static const uint8_t satin[7][3] = {{200, 38, 34}, {222, 214, 196}, {230, 172, 38}, {44, 96, 190}, {212, 74, 134}, {48, 146, 74}, {150, 84, 190}};
	int fire = S->dead ? 0 : 500 + fire_lvl / 3;
	for (int i = 0; i < WAY_RIBBONS; i++) {
		int px[6], py[6], pw = 0, dx = 0;
		for (int j = 0; j < 6; j++) {
			int blow = (isin(tm * 21 + i * 620 - j * 520) * 13 + isin(tm * 9 + i * 170) * 11 >> 12) + 7 + (gust * 26 >> 12) + (S->playing ? (4096 - (S->beat & 4095)) * 5 >> 12 : 0);
			dx += j ? blow * j / 3 : 0;
			int sz = project(ribbons[i].x + dx, -ribbons[i].y + ribbons[i].len * j / 5 - dx * dx / 700, ribbons[i].z, &o);
			px[j] = o.vx - 256 * SUB; py[j] = o.vy; pw = 24 * view_h / sz * 4 / 5;
		}
		const uint8_t *h = satin[ribbons[i].c];
		int r = 58 + (wax * 40 >> 12) + (tint.r * fire >> 13), g = 62 + (wax * 24 >> 12) + (tint.g * fire >> 13), v = 84 + (wax * 8 >> 12) + (tint.b * fire >> 13);
		for (int j = 0; j < 5; j++) {
			int w0 = pw - (isin(tm * 17 + i * 900 + j * 700) * pw >> 14), w1 = pw - (isin(tm * 17 + i * 900 + j * 700 + 700) * pw >> 14), q[4][2] = {{px[j] - w0, py[j]}, {px[j] + w0, py[j]}, {px[j + 1] - w1, py[j + 1]}, {px[j + 1] + w1, py[j + 1]}};
			fair_quad(Z_SKY - 5, WAY_RIBBON, q, RGB(clampi(h[0] * r >> 7, 0, 255), clampi(h[1] * g >> 7, 0, 255), clampi(h[2] * v >> 7, 0, 255)), 0);
			Prim *t = &pr[np - 1];
			for (int c = 0; c < 4; c++) t->v[c] = (j + (c >> 1)) * 4096 / 5;
		}
	}
	// as chamas, cada uma com o seu tremor
	for (int i = 0; i < WAY_CANDLES; i++) {
		int k = lit_wick(i);
		if (k < 40) continue;
		int sz = project(wicks[i][0], -wicks[i][1] + 14, wicks[i][2], &o), fl = isin(tm * 83 + i * 1700) + isin(tm * 191 + i * 700);
		int h = (54 + (fl * 7 >> 12)) * k / 4096 * view_h / sz, w = 40 * view_h / sz * 8 / 5, lean = ((isin(tm * 13 + i * 300) >> 6) + gust / 40) * h >> 9, x = o.vx - 256 * SUB;
		int q[4][2] = {{x - w / 2 + lean, o.vy - h}, {x + w / 2 + lean, o.vy - h}, {x - w / 2, o.vy}, {x + w / 2, o.vy}}, g = 190 * view_h / sz;
		Rgb c = RGB(blend(200, 90, b), blend(200, 150, b), blend(200, 255, b));
		fair_box(Z_SKY - 6, WAY_GLOW, x - g * 4 / 5, o.vy - h / 2 - g / 2, g * 8 / 5, g, rgb_scale(RGB(blend(66, 20, b), blend(36, 42, b), blend(14, 84, b)), k * (3300 + (fl * 400 >> 12)) >> 12), F_ADD);
		fair_quad(Z_SKY - 7, WAY_FLAME, q, c, F_ADD);
	}
	return 1;
}
