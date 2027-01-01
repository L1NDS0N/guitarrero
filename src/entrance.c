// A entrada da música: a praça de noite, a plateia de costas e a tolda, que chega perto até a cortina encher a tela.
// Só imagem, antes de o disco tocar: não gasta nada do tempo da partida. O roteiro é o de web/js/entrance.js.
#include <stdio.h>
#include "play.h"
#include "audio.h"
#include "save.h"
#include "hud_gen.h"

#define LONG_MS 2100
#define ZP Z_PANEL                           // tudo na mesma camada: entra primeiro o que está na frente

// Medidas em 1/16 de ponto da web (480x360); na tela do console são 512x240
#define X(v) ((v) / 15)
#define Y(v) ((v) / 24)

static int mix(int a, int b, int k) { return a + ((b - a) * k >> 12); }
static int part_of(int t, int a, int b) { return soft((t - a) * 4096 / (b - a)); }

static void piece(int id, int x0, int y0, int x1, int y1, int flip) {   // cantos já na tela
	DVECTOR p[4] = {{x0, y0}, {x1, y0}, {x0, y1}, {x1, y1}}, q[4] = {{x1, y0}, {x0, y0}, {x1, y1}, {x0, y1}};
	Sprite s = hud_spr[id].s;
	s.w--; s.h--;                              // ampliado, o ponto vazio da borda apareceria
	if (y0 < SCR_H && x1 > 0 && x0 < SCR_W) quad_spr(ZP, &s, flip ? q : p, WHITE, 0);
}

static void plaza(int t) {
	static const struct { int8_t who; int16_t x, size, y; int8_t row; } crowd[] = {   // tamanho e altura em centésimos
		{1, 178, 320, 160, 0}, {0, -196, 310, 162, 0}, {0, 216, 170, 112, 1}, {1, 104, 170, 117, 1}, {2, 12, 170, 120, 1}, {0, -96, 175, 118, 1}, {1, -212, 170, 112, 1},
		{0, 122, 90, 93, 2}, {2, 40, 100, 90, 2}, {1, -46, 95, 94, 2}, {0, -118, 100, 92, 2}};
	static const int16_t near[3] = {5841, 3428, 2032}, slope[3] = {78, 62, 40}, size[3][2] = {{68, 133}, {62, 124}, {51, 95}};
	static const int16_t house[8][2] = {{-486, 2}, {-388, 3}, {-268, 1}, {-162, 0}, {44, 3}, {164, 2}, {262, 1}, {368, 0}}, hsize[4][2] = {{112, 92}, {104, 94}, {96, 103}, {118, 92}};
	int k = part_of(t, 0, 1650), into = part_of(t, 1500, LONG_MS), rush = into * into >> 12;
	int mid = mix(176, 372, k), tw = mix(mid * 16, 660 * 16, rush), deep = mix(mid, 1500, rush);
	int far = deep < 372 ? 4096 + (deep - 176) * 836 / 100 : 5734 + (deep - 372) * 443 / 100;
	int th = tw * 41 / 32, top = mix(mix(150 * 16, 168 * 16, k), 192 * 16, into) - th * 45 / 100, floor = mix(236, 262, k) * 16 + (into * 60 >> 8);

	if (t < 1700) text(Z_TOP, FONT_S, 500, 222, TXT_RIGHT, "Aperte um bot\xE3o para pular", RGB(116, 108, 96));
	for (unsigned i = 0; i < sizeof(crowd) / sizeof(*crowd); i++) {     // quem está mais perto passa mais depressa e some por baixo
		int r = crowd[i].row, z = 4096 + (deep - 176) * near[r] / 176;
		int v = 190 * 16 + (crowd[i].y - 62) * 24 + ((z - 4096) * slope[r] >> 8);
		if (v > 366 * 16) continue;
		int s = crowd[i].size * (z >> 2) / 100 * 92 / 100;               // em 1/1024
		int w = size[crowd[i].who][0] * s >> 6, h = size[crowd[i].who][1] * s >> 6, x = 240 * 16 + (crowd[i].x * z >> 8) * (r ? 100 : 112) / 100;
		piece(H_CROWD0 + crowd[i].who, X(x - w / 2), Y(v), X(x + w / 2), Y(v + h), 0);
	}
	int l = X(240 * 16 - tw / 2), r = X(240 * 16 + tw / 2);
	static const int8_t cut[4] = {0, 9, 20, 32};
	for (int i = 0; i < 3; i++) piece(H_TENT0 + i, l, Y(top + th * cut[i] / 32), r, Y(top + th * cut[i + 1] / 32), 0);
	for (int s = -1; s <= 1; s += 2)                                    // varal de lâmpadas
		for (int i = 0; i < 9; i++) {
			int x = X(240 * 16 + s * ((70 * 8 + i * 300) * far >> 11)), y = Y(((40 + (isin(i * 256) * 26 >> 12) + (i & 1) * 5) * mix(4096, 2867, k) >> 8) - (into * 90 >> 8));
			if (x < -20 || x > SCR_W + 20 || y < -12) continue;
			spr_draw(ZP, SPR_GLOW, x - 5, y - 3, 11, 7, RGB(150, 140, 110), F_ADD);
			spr_draw(ZP, SPR_GLOW, x - 15, y - 9, 30, 19, RGB(110, 72, 30), F_ADD);
		}
	spr_draw(ZP, SPR_GLOW, 256 - (r - l) * 9 / 10, Y(top + th) - 50, (r - l) * 9 / 5, 100, RGB(70, 34, 12), F_ADD);
	for (int i = 0; i < 8; i++) {                                       // a luz da tolda bate na quina mais perto dela
		int id = house[i][1], x = 240 * 16 + (house[i][0] * far >> 8), y = floor - ((hsize[id][1] - 3) * far >> 8);
		piece(H_HOUSE0 + id, X(x), Y(y), X(x + (hsize[id][0] * far >> 8)), Y(y + (hsize[id][1] * far >> 8)), house[i][0] > 0);
	}
	static const int8_t church[3][4][2] = {{{-66, 88}, {-14, 88}, {-66, 0}, {-14, 0}}, {{-40, 117}, {-40, 117}, {-66, 100}, {-14, 100}}, {{30, 105}, {30, 105}, {-14, 85}, {74, 85}}};
	for (int i = 0; i < 4; i++) {
		DVECTOR p[4];
		for (int j = 0; j < 4; j++) {
			int cx = i == 3 ? (j & 1 ? 74 : -14) : church[i][j][0], cy = i == 3 ? (j < 2 ? 85 : 0) : i == 0 && j < 2 ? 100 : church[i][j][1];
			p[j] = (DVECTOR) {X(240 * 16 + (cx * far >> 8)), Y(floor - (cy * 3 / 2 * far >> 8))};
		}
		quad_f(ZP, p, RGB(22, 18, 38), 0);
	}
	int f = Y(floor);
	Rgb up = RGB(7, 10, 34), low = RGB(28, 28, 72), g0 = RGB(64, 36, 28), g1 = RGB(10, 6, 8), sky[4] = {up, up, low, low}, earth[4] = {g0, g0, g1, g1};
	for (int i = 0; i < 32; i++) rect_f(ZP, i * 147 % SCR_W, 4 + i * 37 % 78, 1, 1, RGB(170, 176, 200), 0);
	DVECTOR a[4] = {{0, 0}, {SCR_W, 0}, {0, f}, {SCR_W, f}}, b[4] = {{0, f}, {SCR_W, f}, {0, SCR_H}, {SCR_W, SCR_H}};
	quad_g(ZP, a, sky, 0);
	if (f < SCR_H) quad_g(ZP, b, earth, 0);
}

void entrance(void) {
	int t = 0, first = 1;
	printf("[ENTRADA] praca\n");
	gfx_upload_pak(plaza_pak);                 // por cima da HUD, que ninguém está vendo
	while (t < LONG_MS) {
		pad_update();
		if (pad_down && t > 100) { printf("[ENTRADA] pulou\n"); break; }
		gfx_begin();
		plaza(t);
		gfx_end();
		if (first) first = prof_cpu = prof_gpu = 0;   // o primeiro quadro leva a conta da carga
		sfx_update();
		t += frame_dt * 1000 / 60;
	}
#ifdef AUTOPLAY
	printf("[ENTRADA] cpu=%d gpu=%d\n", prof_cpu, prof_gpu);
#endif
	hud_load(save.pins);                   // espera o último quadro da praça; o próximo já é a cortina fechada
}
