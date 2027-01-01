// HUD: medalhão, botija e placas, barra da música na verga, balança de feira com o galo, Seu Zé no trapézio com a garrafa, ataques e mensagens. A arte vem de tools/ps1_hud.py.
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
enum { ANGRY, SULKY, WARY, HAPPY, LIVELY, LAUGH };   // caras de Seu Zé
enum { REST, PULL, OFFER, SULK };            // braço dele
#define UPPER 620
#define LIGHT 900
#define SING_MS 1400
#define SING_GAP 20000
#define BAR_COLS 49                          // da barra de um jogador só; a dois, cabem 24
#define FALL 520                             // ms da queda da moeda

typedef struct {
	int needle;                              // 0..ROCK_MAX em 4 bits de fração
	int lit, coal, fire, logs, cock, sang_at;
	int gold, hits;
	struct { int t, big, dx; } coin[2];
	int sp, level, anger, missed, pour_at, face, face_at, arm, swing, phase;   // level: SP em 4 bits de fração
	int done;                                // barra: notas já somadas nas colunas
	uint16_t ms[BAR_COLS][NLANES], lost[BAR_COLS];       // quanto soou em cada pista e quanto se perdeu, de 4 em 4 ms
} Hud;
static Hud hud[2];

static void spr_at(int z, int id, int x, int y, int w, int h, Rgb c) {
	DVECTOR p[4] = {{x, y}, {x + w, y}, {x, y + h}, {x + w, y + h}};
	quad_spr(z, &hud_spr[id].s, p, c, 0);
}

/* A HUD na VRAM, com os bot�es da Barraca (tools/ps1_pins.py) por cima dos da casa; pins 0: os da casa. */
void hud_load(int pins) {
	gfx_upload_pak(hud_pak);
	if (pins > 0 && pins <= PIN_SETS) gfx_upload_pak(pin_paks[pins - 1]);
}

/* Os seis bot�es em duas fileiras, com a onda pulsando num de cada vez: a vitrine da Barraca. */
void hud_pins(int z, int x, int y, int t) {
	static const Rgb ink[6] = {{40, 128, 50}, {128, 40, 36}, {128, 112, 30}, {40, 70, 128}, {128, 76, 24}, {110, 44, 128}};
	int on = t / 40 % 6, k = 128 - t % 40 * 3;
	for (int i = 0; i < 6; i++) {
		int px = x + i % 3 * 62, py = y + i / 3 * 32;
		spr_at(z, H_GEM0 + 2 * i, px, py, 47, 23, WHITE);
		if (i == on) {
			DVECTOR p[4] = {{px - 8, py - 6}, {px + 55, py - 6}, {px - 8, py + 29}, {px + 55, py + 29}};
			quad_spr(z + 1, &hud_spr[H_WAVE0 + i].s, p, rgb_scale(ink[i], k * 32), F_ADD);
		}
	}
}

void hud_reset(void) {
	for (int i = 0; i < 2; i++) hud[i] = (Hud) {.needle = ROCK_MAX * 8, .logs = 3, .sang_at = -SING_GAP, .coin = {{-FALL}, {-FALL}}, .pour_at = -9999, .face = SULKY, .arm = SULK};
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
		static const int8_t go[8][2] = {{0, -30}, {34, -21}, {48, 0}, {34, 21}, {0, 30}, {-34, 21}, {-48, 0}, {-34, -21}};
		int k = 40 - p->up_flash, d = 128 + k * (80 - k) / 12;       // depressa no começo; as faíscas caem no fim
		for (int i = 0; i < 8; i++)
			rect_f(z, cx + (S(go[i][0]) * d >> 8), cy + (S(go[i][1]) * d >> 8) + (k * k >> 7), k < 26 ? 3 : 2, k < 26 ? 2 : 1, p->sp_on ? RGB(170, 226, 255) : RGB(255, 214 - k * 3, 110 - k * 2), 0);
		p->up_flash -= frame_dt;
	}
}

static Rgb row_rgb(const Player *p) { return p->combo >= 50 ? RGB(128, 106, 40) : RGB(128, 118, 98); }
static void draw_jar(Player *p, Hud *h, int dy) {        // só no solo: placas, pote, ouro e moedas caindo
	char t[16];
	int z = Z_UI + 3;
	sprintf(t, "%d", p->score);
	text(Z_UI, FONT_S, 61, 221 + dy, TXT_CENTER, t, RGB(128, 118, 98));
	sprintf(t, "%d", p->combo);
	text_ex(Z_UI, FONT_S, 34, 203 + dy, TXT_CENTER, t, row_rgb(p), p->combo > 999 ? 200 : 256, 0);
	spr_at(z, H_SCORE, 14, 221 + dy, 94, 17, WHITE);
	spr_at(z, H_ROW, 14, 203 + dy, 94, 17, WHITE);
	K = 4096; ox = 61; oy = 169 + dy; sn = 0;
	if (h->gold) part(z, H_GOLD1 + h->gold - 1, 0, 0, WHITE, 0);
	if (h->gold == 5) glow(z, 0, -12, 84, 44, rgb_scale(RGB(130, 84, 24), 3400 + (isin(frame_no * 22) * 600 >> 12)));   // transbordou: o ouro clareia a boca do pote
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

#define BAR_DOT  8                           // pontos da tela por coluna: cabe uma dúzia de semicolcheias em cada uma, e o quadro cabe na CPU
#define BAR_MID  9                           // linha do meio: as marcas nascem nela e crescem para as duas pontas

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

// A música inteira, da esquerda para a direita, só com o que já passou: a altura é a soma das durações, a cor é a da pista que mais soou, e o erro fica por fora, apagado
static int held(const Player *p, int i) {
	for (int l = 0; l < p->lanes; l++) if (p->hold[l] == i) return 1;
	return 0;
}
static void bar_add(const Player *p, int i, uint16_t *ms, uint16_t *lost) {
	const Note *n = &p->notes[i];
	int full = n->sustain > 60 ? n->sustain : 60;
	for (int l = 0; l < p->lanes; l++) {
		if (!(n->mask >> l & 1)) continue;
		int on = p->hold[l] == i, got = p->state[i] == 2 ? 0 : on ? clampi(g.now - (int) n->ms, 60, full) : !n->sustain || p->got[i] > 220 ? full : full * p->got[i] >> 8;
		ms[l] += got >> 2;
		if (!on) *lost += (full - got) >> 2;
	}
}
static void bar_mark(int z, int x, int w, const uint16_t *ms, int lost, int full, int lanes) {
	int hit = 0, top = 0;
	if (w > BAR_DOT - 1) w = BAR_DOT - 1;     // a coluna de agora acaba no ponteiro
	if (w < 1) return;
	for (int l = 0; l < lanes; l++) { hit += ms[l]; if (ms[l] > ms[top]) top = l; }
	if (!hit && !lost) return;
	int all = tall((hit + lost) * 4000 / full) / 2, in = !lost ? all : hit ? clampi(all * hit / (hit + lost), 1, all - 1) : 0;   // um erro no meio de muitos acertos também se vê
	if (in < all) rect_f(z, x, BAR_MID - all, w, 2 * all, RGB(98, 84, 78), 0);
	if (in) rect_f(z, x, BAR_MID - in, w, 2 * in, lane_rgb[top], 0);
}

static void draw_bar(Player *p, Hud *h, int x, int w) {
	static const uint8_t cut[4] = {0, 11, 61, 72};               // as pontas da moldura ficam; o meio estica
	int x0 = x + 7, x1 = x + w - 7, z = Z_UI + 1, cols = (x1 - x0) / BAR_DOT, len = g.song->length_ms, step = len / cols + 1, full = step > 1000 ? step : 1000;
	x0 += (x1 - x0 - cols * BAR_DOT) / 2;
	#define COL(i) clampi((int) p->notes[i].ms / step, 0, cols - 1)
	for (; h->done < p->nnotes && p->state[h->done] && !held(p, h->done); h->done++) bar_add(p, h->done, h->ms[COL(h->done)], &h->lost[COL(h->done)]);
	int head = clampi(g.now, 0, len) / 64 * (cols * BAR_DOT) / (len / 64 + 1), now = clampi(g.now, 0, len) / step, first = h->done < p->nnotes ? COL(h->done) : cols;
	for (int c = 0; c < cols && c <= now && c < first; c++) bar_mark(z, x0 + c * BAR_DOT, head - c * BAR_DOT, h->ms[c], h->lost[c], full, p->lanes);
	// Da nota que ainda soa em diante, conta de novo a cada quadro: ela cresce enquanto a pessoa segura
	for (int c = first, i = h->done; c < first + 2 && c < cols && c <= now; c++) {
		uint16_t ms[NLANES], lost = h->lost[c];
		for (int l = 0; l < NLANES; l++) ms[l] = h->ms[c][l];
		for (; i < p->nnotes && (int) p->notes[i].ms <= g.now + WINDOW && COL(i) == c; i++) if (p->state[i]) bar_add(p, i, ms, &lost);
		bar_mark(z, x0 + c * BAR_DOT, head - c * BAR_DOT, ms, lost, full, p->lanes);
	}
	#undef COL
	rect_f(z, x0 + head, 3, 1, 12, RGB(255, 232, 170), 0);
	if (head) rect_f(z, x0, 16, head, 1, RGB(238, 176, 78), 0);   // andamento
	for (int k = 0; k < 3; k++) {
		Sprite s = hud_spr[H_FRAME].s;
		int a = k == 0 ? x : k == 1 ? x + 11 : x + w - 11, b = k == 0 ? x + 11 : k == 1 ? x + w - 11 : x + w;
		s.u += cut[k]; s.w = cut[k + 1] - cut[k];
		DVECTOR q[4] = {{a, 0}, {b, 0}, {a, s.h}, {b, s.h}};
		quad_spr(Z_UI + 2, &s, q, WHITE, 0);
	}
}

/* ---------------------------------------------------------------- Seu Zé no trapézio, com o alambique e a garrafa */

static void ze_step(Hud *h, const Player *p, int rock) {
	static const int16_t swing[6] = {50, 57, 114, 214, 250, 250};      // força do balanço em cada cara: até 3,5 graus
	if (p->sp > h->sp && !p->sp_on) h->pour_at = g.now;
	h->sp = p->sp;
	h->level += ((p->sp << 4) - h->level) * ease(260) >> 12;
	h->anger = clampi(h->anger - g.dt * 4096 / 5000 + (p->misses - h->missed) * 1390, 0, 4096);
	h->missed = p->misses;
	int pour = g.now - h->pour_at < 900;
	int want = p->sp_on || (p->sp >= SP_MAX && !pour) ? LAUGH : pour ? LIVELY : h->anger > 2450 ? ANGRY
		: p->sp >= SP_MIN || (p->combo >= 30 && rock > 500) ? HAPPY : p->combo >= 10 ? WARY : SULKY;
	if (want != h->face && (g.now - h->face_at >= 500 || want == LIVELY)) { h->face = want; h->face_at = g.now; }
	h->arm = h->face == LAUGH ? OFFER : pour ? PULL : h->face <= SULKY ? SULK : REST;
	h->swing += (swing[h->face] * 16 - h->swing) * ease(900) >> 12;
	h->phase += g.dt * 4096 / 25;                                // uma volta a cada 2,5 s, com fração de 100
	if (h->phase >= 409600) h->phase -= 409600;
}

static DVECTOR at_set(int x, int y) {        // ponto do conjunto -> tela, com o giro
	x = S(x); y = S(y);
	return (DVECTOR) {ox + x - (y * (sn * 13 >> 3) >> 12), oy + y + (x * (sn * 5 >> 3) >> 12)};
}

static void line(int z, DVECTOR a, DVECTOR b, int w, Rgb c) {   // corda quase em pé: w pontos de largura
	DVECTOR q[4] = {{a.vx, a.vy}, {a.vx + w, a.vy}, {b.vx, b.vy}, {b.vx + w, b.vy}};
	quad_f(z, q, c, 0);
}

// (x, y): onde a tábua fica parada. A cachaça é sempre âmbar; o azul é só o contorno do vidro e o foguinho.
static void draw_ze(Player *p, Hud *h, int x, int y) {
	static const int8_t hand[4][2] = {{M_Z_HAND0_X, M_Z_HAND0_Y}, {M_Z_HAND1_X, M_Z_HAND1_Y}, {M_Z_HAND2_X, M_Z_HAND2_Y}, {M_Z_HAND3_X, M_Z_HAND3_Y}};
	int z = Z_UI + 3, ph = h->phase / 100, amp = h->swing >> 4, a = amp * isin(ph) >> 12, lv = clampi(h->level >> 4, 0, SP_MAX);
	int ready = p->sp >= SP_MIN || p->sp_on, up = h->arm == OFFER ? -3 : 0, dx = h->arm == OFFER;
	if (p->sp >= SP_MIN && !p->sp_on && frame_no % 108 < 32) dx += frame_no & 2 ? 1 : -1;   // dá para quebrar: treme e descansa
	int live = !ready ? 0 : clampi(1200 + (lv - (p->sp_on ? 0 : SP_MIN)) * (p->sp_on ? 1 : 2) * 2896 / SP_MAX, 0, 4096);
	live = live * (3770 + (isin(frame_no * 40) * 326 >> 12)) >> 12;   // pulso lento, menos de um por segundo
	sn = a;
	ox = x + (S(70) * a * 13 >> 15);
	oy = y;
	// Da frente para trás: cada peça entra por baixo da anterior
	line(z, (DVECTOR) {x + S(hand[h->arm][0]) + 2, 19}, at_set(hand[h->arm][0], hand[h->arm][1]), 1, RGB(120, 100, 72));
	part(z, H_ARM0 + h->arm, 0, 0, WHITE, 0);
	part(z, H_LEVER0 + (h->arm == PULL), 0, 0, WHITE, 0);
	int top = M_Z_BOTTOM_Y - 1 - (18 * lv >> 12) + up, bot = M_Z_BOTTOM_Y - 1 + up, mx = M_Z_BOTTOM_X + dx, wide = M_Z_BOTTOM_Y - 12 + up;
	if (ready) {
		int f = SPR_HIT_SP0 + (frame_no / 5 & 3);
		DVECTOR b = at_set(mx - 9, bot + 2);
		spr_draw(z, f, b.vx - S(5), b.vy - S(14), S(12), S(14), rgb_scale(RGB(120, 120, 120), 2600 + live / 3), F_ADD);
		part(z, H_LIT, dx, up, rgb_scale(WHITE, live), F_ADD);
	}
	if (h->arm == PULL) {                      // a cachaça cai em fio grosso
		DVECTOR s = at_set(M_Z_SPOUT_X, M_Z_SPOUT_Y);
		rect_f(z, s.vx - 1, s.vy, 3, S(top - M_Z_SPOUT_Y), RGB(210, 130, 40), F_ADD);
	} else if (h->arm != OFFER) {
		int d = frame_no % 114;
		DVECTOR s = at_set(M_Z_SPOUT_X, M_Z_SPOUT_Y + (d < 40 ? d * d / 80 : 0));
		if (d < 40 && s.vy < y + S(top)) rect_f(z, s.vx, s.vy, 2, 2, RGB(255, 182, 60), 0);
	}
	if (lv > 60) {
		Rgb e = rgb_scale(RGB(255, 176, 60), 2300 + live * 3 / 8), d = rgb_scale(RGB(200, 84, 10), 2300 + live * 3 / 8), c[4] = {e, e, d, d};
		if (top < wide) {                      // acima do ombro a garrafa afina
			int r = 6 - (wide - top) * 3 / 7;
			DVECTOR n[4] = {at_set(mx - r, top), at_set(mx + r + 1, top), at_set(mx - 6, wide), at_set(mx + 7, wide)};
			Rgb ce[4] = {e, e, e, e};
			quad_g(z, n, ce, F_ADD);
		}
		int t = top < wide ? wide : top;
		DVECTOR q[4] = {at_set(mx - 6, t), at_set(mx + 7, t), at_set(mx - 6, bot), at_set(mx + 7, bot)};
		quad_g(z, q, c, F_ADD);
	}
	part(z, H_FLASK, dx, up, WHITE, 0);
	if (live) glow(z, mx, bot - 8, 56, 40, rgb_scale(RGB(170, 92, 22), live));   // a luz âmbar bate nele, no cobre e na tábua
	int nod = amp * isin(ph - 800) >> 13, shake = h->face == ANGRY && (frame_no & 4) ? 1 : 0;
	const Sprite *hs = &hud_spr[H_HEAD0 + h->face].s;
	DVECTOR n = at_set(M_Z_NECK_X, M_Z_NECK_Y);
	turned(z, hs, n.vx + shake, n.vy, hud_spr[H_HEAD0 + h->face].x - M_Z_NECK_X, hud_spr[H_HEAD0 + h->face].y - M_Z_NECK_Y, a + nod, WHITE, 0);
	for (int i = 1; i >= 0; i--) {             // o joelho fica na beirada; a canela balança atrasada
		DVECTOR k = i ? at_set(M_Z_LEG1_X, M_Z_LEG1_Y) : at_set(M_Z_LEG0_X, M_Z_LEG0_Y);
		turned(z, &hud_spr[H_LEG].s, k.vx, k.vy, hud_spr[H_LEG].x - M_Z_KNEE_X, hud_spr[H_LEG].y - M_Z_KNEE_Y, a - (amp * 3 * isin(ph - (i ? 650 : 456)) >> 12), WHITE, 0);
	}
	DVECTOR f = at_set(M_Z_FIRE_X, M_Z_FIRE_Y);
	spr_draw(z, SPR_HIT0 + (frame_no / 6 & 3), f.vx - S(6), f.vy - S(7), S(12), S(9), WHITE, F_ADD);
	part(z, H_ZE, 0, 0, WHITE, 0);
	line(z, (DVECTOR) {x + S(M_Z_ROPE0_X), 19}, at_set(M_Z_ROPE0_X, M_Z_ROPE0_Y), 2, RGB(150, 108, 60));
	line(z, (DVECTOR) {x + S(M_Z_ROPE1_X), 19}, at_set(M_Z_ROPE1_X, M_Z_ROPE1_Y), 2, RGB(150, 108, 60));
}

// Já dá para quebrar a garrafa: a plaquinha da web, com a chama azul atrás e o botão embaixo.
static void draw_dale(const Player *p, int x, int y) {
	int z = Z_UI + 3;
	if (p->sp < SP_MIN || p->sp_on || (frame_no % 54) >= 40) return;
	text(Z_UI, FONT_S, x + 26, y + 17, TXT_CENTER, "Select", RGB(110, 138, 150));
	spr_at(z, H_DALE, x, y, 52, 17, WHITE);
	for (int i = 0; i < 3; i++) spr_draw(z, SPR_HIT_SP0 + ((frame_no / 5 + i * 3) & 3), x - 4 + i * 19, y - 15 + (i & 1) * -3, 22, 28, RGB(110, 110, 110), F_ADD);
}

// O manche visto de frente, ao lado da esteira: mostra o gesto e, com a pessoa mexendo, onde ele está; valeu, brilha; passou, se apaga
static void draw_stick(int x, int y, int off, int d, int k, int gray) {   // off: de -4096 a 4096
	int z = Z_UI + 3, bx = x + (off * 13 >> 12);
	if (d && !gray) lean_arrow(z, x + d * 38, y, 9, d, k);
	spr_at(z, H_GEM0 + 2, bx - 13, y - 9, 26, 17, rgb_scale(gray ? RGB(70, 66, 70) : WHITE, k));
	spr_at(z, H_STUD, x - 7, y - 4, 14, 9, rgb_scale(RGB(36, 24, 30), k));
	spr_at(z, H_WHEEL, x - 28, y - 17, 56, 34, rgb_scale(gray ? RGB(70, 68, 72) : WHITE, k));
}
static void draw_trick(void) {
	const Tricks *t = &tricks;
	int gone = t->last >= 0 ? g.now - t->last_t : 9999, ok = t->last_ok;
	const Trick *m = t->on && t->last >= 0 && gone < (ok ? 700 : 260) ? &t->list[t->last] : 0;
	int past = m != 0, ms = 0;
	if (!m) {
		if (!t->on || t->i >= t->n) return;
		m = &t->list[t->i];
		ms = g.now - (int) pl[0].notes[m->note].ms;
		if (ms < -T_SHOW) return;
	}
	int k = past ? 4096 - gone * 4096 / (ok ? 700 : 260) : clampi((ms + T_SHOW) * 25, 0, 4096);
	for (int s = -1; s <= 1; s += 2) {
		if (m->kind != T_WIDE && s != m->dir) continue;
		int x = s < 0 ? 154 : 358, y = 92, a = stick[0] < 0 ? -stick[0] : stick[0], b = stick[1] < 0 ? -stick[1] : stick[1];
		int hand = m->kind == T_WIDE ? stick[s > 0] : b > a ? stick[1] : stick[0];
		int show = m->kind == T_PUMP ? s * icos((ms + 4000) * 16 % (2 * m->beat) * 2048 / m->beat) : s * (isin(((ms + 1000) % 700) * 2048 / 700));   // o gesto pedido, repetido
		int off = past ? s * 4096 : hand > 32 || hand < -32 ? hand * 32 : show;
		if (past ? ok : t->part > 300) spr_draw(Z_UI + 2, SPR_GLOW, x - 52, y - 34, 104, 68, rgb_scale(pl[0].sp_on ? RGB(40, 110, 170) : RGB(180, 96, 24), (past ? k : t->part) * 3 >> 2), F_ADD);
		draw_stick(x, y, off, m->kind == T_PUMP && !past ? (show < 0 ? -1 : 1) : s, k, past && !ok);
	}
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

// Em tela dividida o lugar livre é o vão entre as duas esteiras: uma frase por vez, a mais nova, na cor do nome de quem a levou.
static int said(const Player *p) { return p->msg_t > 0 ? p->msg_t0 - p->msg_t : 9999; }   // há quantos quadros
static void draw_msg(Player *p) {
	if (p->msg_t <= 0) return;
	int pop = p->msg_t - p->msg_t0 + 10, s = pop > 0 ? 256 + pop * 10 : 256;
	if (g.split) {
		if (said(&pl[!p->side]) < said(p) + p->side) return;
		lines_draw(&p->msg, Z_TOP, 0, 256, 118 - p->msg.n * 7, TXT_CENTER, 15, p->side ? RGB(150, 100, 66) : RGB(90, 136, 148), s > 256 ? 256 + (s - 256) / 4 : 256);
		return;
	}
	int y = (lyrics_on() ? 56 : 40) - (p->msg_t < 20 ? (20 - p->msg_t) >> (lyrics_on() ? 2 : 0) : 0);
	lines_draw(&p->msg, Z_TOP, 0, 256, y, TXT_CENTER, 15, p->sp_on ? RGB(90, 126, 140) : RGB(140, 112, 48), s);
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
		if (pl[i].iuh) {
			Rgb c = rgb_scale(RGB(150, 76, 56), clampi(pl[i].iuh * 300, 0, 4096));
			if (g.split) text(Z_UI, FONT_S, i ? 498 : 14, 80, i ? TXT_RIGHT : TXT_LEFT, "IUUUH!", c);   // no canto, debaixo dos pontos
			else text(Z_UI, FONT_L, 92, 128, TXT_CENTER, "IUUUH!", c);
		}
}

static const char *side_name(int i) {
	if (!i) return "J1";
	if (!pl[1].cpu) return "J2";
	return g.su.boss == BOSS_LOBO ? "LOBISOMEM" : g.su.boss == BOSS_MULA ? "MULA" : "CPU";
}

// O nome de quem toca, numa plaquinha pendurada em cima do músico, com a cor da pessoa. O músico não anda: o lugar é fixo.
static void draw_tag(int i, int up) {
	const char *t = side_name(i);
	int x = i ? 300 : 212, w = text_w(FONT_S, t, 256) + 18, l = x - w / 2, y = 27 + up;
	text(Z_UI, FONT_S, x, y + 3, TXT_CENTER, t, i ? RGB(150, 100, 66) : RGB(96, 140, 150));
	rect_f(Z_UI + 1, l + 4, y + 18, w - 8, 2, i ? RGB(240, 130, 60) : RGB(70, 190, 215), 0);
	spr_at(Z_UI + 3, H_SCORE, l, y, w, 23, WHITE);
	for (int k = 0; k < 2; k++) rect_f(Z_UI + 4, k ? l + w - 8 : l + 7, 19, 1, y - 18, RGB(120, 84, 46), 0);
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

// O pano estica na altura e aperta na largura: as pregas se juntam quando ele abre
void hud_curtain(int z, int side, int w) {
	Sprite c = hud_spr[H_CURTAIN].s, h = hud_spr[H_HEM].s;
	c.u += 2; c.w -= 4; c.v += 1; c.h -= 2;
	h.u += 2; h.w -= 4; h.h -= 1;
	int pitch = 12 + w * 18 / 260, s = side ? -1 : 1, x = side ? SCR_W : 0;
	for (int b = w; b > 0; b -= pitch) {
		int u = x + s * (b - pitch), v = x + s * b;
		DVECTOR p[4] = {{u, 18}, {v, 18}, {u, 233}, {v, 233}}, q[4] = {{u, 233}, {v, 233}, {u, 240}, {v, 240}};
		quad_spr(z, &c, p, WHITE, 0);
		quad_spr(z, &h, q, WHITE, 0);
	}
}

static int drape[2];                         // quanto a cortina fechou pelo perigo, em 4.12
static void draw_curtains(void) {
	int z = g.ending || g.shut >= 4096 ? 2 : 38;     // tocando, passa por trás da esteira; no fim, por cima de tudo
	for (int i = 0; i < 2; i++) {
		const Player *p = &pl[g.split ? i : 0];
		int red = *rock_of((Player *) p) < ROCK_RED;
		drape[i] += ((red ? 4096 : 0) - drape[i]) * ease(500) >> 12;
		int rest = 12 + (34 * soft(drape[i]) >> 12);
		hud_curtain(z, i, rest + ((262 - rest) * g.shut >> 12));
	}
}

static void draw_count(void) {               // 3, 2, 1 no fim do silêncio
	int left = 3000 - g.now;
	if (left <= 0 || left > 1200) return;
	char t[2] = {'0' + (left + 399) / 400, 0};
	int k = left % 400, s = 430 + k * k / 900;
	text_ex(Z_TOP, FONT_L, 256, 128 - (FONT_L_H * s >> 9), TXT_CENTER, t, RGB(150, 136, 104), s, 0);
	spr_draw(Z_UI, SPR_GLOW, 186, 84, 140, 88, RGB(120, 60, 18), F_ADD);
}

void hud_draw(void) {
	char t[32];
	int now = g.now, up = (g.fall - 4096) * 170 >> 12, low = (4096 - g.fall) * 100 >> 12;
	for (int i = 0; i <= g.split; i++) {
		scale_step(&hud[i], &pl[i], *rock_of(&pl[i]));
		jar_step(&hud[i], &pl[i]);
		ze_step(&hud[i], &pl[i], *rock_of(&pl[i]));
	}
	if (g.split) {
		draw_bar(&pl[0], &hud[0], 24, 212); draw_bar(&pl[1], &hud[1], 276, 212);
		lintel(0, 24); lintel(236, 276); lintel(488, SCR_W);
	} else {
		draw_bar(&pl[0], &hud[0], 56, 400);
		lintel(0, 56); lintel(456, SCR_W);
	}
	draw_curtains();
	if (g.shut >= 4096) return;
	if (save.silent) draw_silent(); else hud_light = RGB(0, 0, 0);
	if (!g.split) {
		K = 4096;
		draw_wheel(&pl[0], 14, 19 + up);
		draw_jar(&pl[0], &hud[0], low);
		draw_ze(&pl[0], &hud[0], 447, 155 + up);
		draw_dale(&pl[0], 344, 120);
		draw_trick();
		K = 4096;
		draw_scale(&pl[0], &hud[0], 446, 202 + low);
	} else {
		int coop = g.su.mode == M_COOP;
		for (int i = 0; i < 2; i++) {
			Player *p = &pl[i];
			draw_side(p, i ? 408 : 14, 20 + up);
			if (!g.su.boss) draw_tag(i, up);
			else text_ex(Z_UI, FONT_S, i ? 498 : 14, 66 + up, i ? TXT_RIGHT : TXT_LEFT, side_name(i), i ? RGB(128, 84, 60) : RGB(70, 116, 128), 230, 0);
			if (coop) {
				K = 2700;
				draw_ze(p, &hud[i], i ? 370 : 142, 66 + up);
				if (p->sp_want && (frame_no & 8)) text(Z_UI, FONT_S, i ? 498 : 14, 80, i ? TXT_RIGHT : TXT_LEFT, "BORA!", RGB(80, 124, 140));
			} else {
				K = 2900;
				draw_scale(p, &hud[i], i ? 370 : 142, 47 + up);
				if (g.fall >= 4096) draw_powers(p, i ? 281 : 203);
			}
		}
		if (coop) {
			K = 4096;
			draw_scale(&pl[0], &hud[0], 256, 180 + low);   // acima da letra, que fica no rodapé
			if (pl[0].sp >= SP_MIN && pl[1].sp >= SP_MIN && !pl[0].sp_on && (frame_no & 32) && pl[0].msg_t <= 0 && pl[1].msg_t <= 0)
				text(Z_UI, FONT_S, 256, 126, TXT_CENTER, "Select juntos!", RGB(80, 120, 140));
		}
	}

	if (g.ending) return;
	draw_count();
	if (now < 4200 && g.fall > 0) {               // apresentação da música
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
