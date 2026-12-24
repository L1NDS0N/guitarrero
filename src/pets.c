// Bichos do quintal: visitas pelo chão, visitas pelo ar e quem mora ali. Só figuras prontas (tools/animals.py), nada de 3D.
#include "scene_int.h"

static int tm;

// Figura com sombra no chão. y negativo = no ar.
static void put(int id, int x, int y, int z, int w, int h, int flip) {
	Rgb c = lit(RGB(156, 150, 142), 1350 + light_at(x, z), 800);
	billboard(id, x, y, z, w, h, c, flip ? F_FLIP : 0, 0);
	DVECTOR q[4];
	int k = w * 3 / 8, dx = x / 12, lift = -y / 6;
	if (lift > k * 2 / 3) return;
	k -= lift;
	if (project(x - k + dx, 0, z - 26, &q[0]) < 300) return;
	project(x + k + dx, 0, z - 26, &q[1]); project(x - k * 5 / 6 + dx, 0, z + 34, &q[2]); project(x + k * 5 / 6 + dx, 0, z + 34, &q[3]);
	DVECTOR p[4] = {q[2], q[3], q[0], q[1]};
	quad_f(Z_GROUND - 1, p, RGB(4, 3, 6), F_HALF);
}

static int edge(int z, int w) { return z * (WIDE ? 27 * view_w / 683 : 20) / 32 + w; }   // fora da tela, com folga para o zoom

/* ---------------------------------------------------------------- pelo chão */

enum { JUMENTO, PREA, BODE, CORAL, GUINE, TATU, CALANGO, CORRECAMPO, SAPO, NWALK };

// cycle: quanto se anda num ciclo de passos (animals.py: 2 * alcance / apoio, vezes w / largura do desenho), para o pé não escorregar
static const struct {
	int16_t spr;
	uint8_t walk, pose, tempo;             // quadros andando e parado; duração de cada quadro parado
	int16_t w, h, speed, cycle, z;
	uint8_t count; int8_t side; uint8_t back;  // quantos vêm; lado (0 = sorteado); volta por onde veio
	int16_t gap, at[2], dur[2];            // distância entre eles; onde param (do lado de fora para dentro) e por quanto tempo
} pet[NWALK] = {
	[JUMENTO]    = {SPR_JUMENTO0,    6, 4, 22, 425, 330,  3, 139, 1560, 1,  1, 1,   0, {610, 430}, {420, 1500}},
	[PREA]       = {SPR_PREA0,       4, 0,  1, 140,  84, 12, 105, 1780, 4,  0, 0, 210, {440, -420}, {70, 90}},
	[BODE]       = {SPR_BODE0,       4, 2, 16, 330, 295,  4, 116, 1960, 1,  1, 1,   0, {470,    0}, {330, 0}},
	[CORAL]      = {SPR_CORAL0,      4, 0,  1, 300,  72,  4, 120, 1500, 1,  0, 0,   0, {  0,    0}, {0, 0}},
	[GUINE]      = {SPR_GUINE0,      4, 2, 11, 150, 143,  3,  54, 1700, 3,  0, 0, 170, {330, -640}, {200, 200}},
	[TATU]       = {SPR_TATU0,       4, 2,  7, 190, 108,  3,  58, 1500, 1,  0, 1,   0, {400,    0}, {300, 0}},
	[CALANGO]    = {SPR_CALANGO0,    2, 4,  9, 180,  77, 10,  51, 1330, 1,  0, 1,   0, {345,    0}, {700, 0}},
	[CORRECAMPO] = {SPR_CORRECAMPO0, 4, 0,  1, 380,  90, 11, 155, 1850, 1,  0, 0,   0, {  0,    0}, {0, 0}},
	[SAPO]       = {SPR_SAPO0,       1, 2, 38, 120, 102,  5,   1, 1360, 1,  0, 1,   0, {360,    0}, {600, 0}},
};
// x = distância andada para dentro (na volta, para fora); os outros do bando vêm gap atrás
static struct { int on, kind, side, x, stop, t, out, wait, turn; } g;

static void walk_step(int upset) {
	if (!g.on) {
		if ((g.wait -= frame_dt) > 0 || upset) return;
		static const uint8_t queue[] = {JUMENTO, PREA, CORAL, BODE, GUINE, CALANGO, CORRECAMPO, SAPO, TATU};
		g.kind = queue[g.turn++ % sizeof(queue)];
		g.side = pet[g.kind].side ? pet[g.kind].side : (rnd() & 1) ? 1 : -1;
		g.on = 1; g.stop = g.t = g.out = 0;
		g.x = edge(pet[g.kind].z, pet[g.kind].w);
		return;
	}
	int k = g.kind, v = pet[k].speed * frame_dt;
	if (upset && pet[k].back && !g.out) { g.out = 1; g.t = 0; }     // susto: vai embora
	if (k == SAPO && !g.t) {                     // aos pulos
		int c = tm % 54;
		if (c >= 24) v = 0;
	}
	if (g.t > 0) {                               // parado, no que veio fazer
		if ((g.t -= frame_dt) <= 0) { g.t = 0; if (++g.stop >= 2 || !pet[k].dur[g.stop]) g.out = pet[k].back; }
	} else if (g.out) {
		if ((g.x += v) > edge(pet[k].z, pet[k].w)) g.on = 0;
	} else {
		g.x -= v;
		if (g.stop < 2 && pet[k].dur[g.stop] && g.x <= pet[k].at[g.stop]) { g.x = pet[k].at[g.stop]; g.t = pet[k].dur[g.stop]; }
		if (g.x + (pet[k].count - 1) * pet[k].gap < -edge(pet[k].z, pet[k].w)) g.on = 0;
	}
	if (!g.on) g.wait = 150 + rnd() % 150;
}

static void walk_draw(void) {
	if (!g.on) return;
	int k = g.kind, w = pet[k].w, h = pet[k].h, n = pet[k].walk;
	// de frente para onde vai: quem entra pela direita (+1) anda para a esquerda, e o desenho olha para a direita
	int flip = (g.side > 0) ^ (g.out || (k == BODE && g.t));   // o bode passa e se vira para o sanfoneiro
	for (int i = 0; i < pet[k].count; i++) {
		int x = g.x + i * pet[k].gap, z = pet[k].z + (i * 5 % 3) * 70, y = 0, f, hh = h;
		if (x > edge(z, w) || x < -edge(z, w)) continue;
		if (g.t && pet[k].pose) {
			int c = tm / pet[k].tempo + i;
			f = n + c % pet[k].pose;
			if (k == JUMENTO) {                  // primeiro come o capim, depois deita: dobra as pernas antes, e ao levantar também
				int d = pet[k].dur[1] - g.t, low = g.t < d ? g.t : d;
				f = g.stop ? n + 2 + (tm % 300 > 270) : n + c % 2;
				if (g.stop && low < 40) { f = 0; hh = h - (h * rise(low, 200, 40) >> 12) * 5 / 16; }
			}
			if (k == CALANGO) { int b = isin(tm * 30 + i); f = n + (b > 1400); }
		} else if (g.t) f = i & 3;                // o bando congela, de orelha em pé
		else if (k == SAPO) {
			int c = tm % 54;
			f = c < 24 ? 0 : 1;
			y = c < 24 ? -(isin(c * 85) * 80 >> 12) : 0;
		} else {
			int step = (g.out ? x : 20000 - x) + i * 37;
			f = step % pet[k].cycle * n / pet[k].cycle;
			if (k == PREA) y = -(isin(step % pet[k].cycle * 2048 / pet[k].cycle) * 16 >> 12);
		}
		put(pet[k].spr + f, g.side * x, y, z, w, hh, flip);
	}
}

int pets_tug(void) { return g.on && g.kind == BODE && g.t ? rise(g.t, pet[BODE].dur[0], 50) : 0; }

/* ---------------------------------------------------------------- pelo ar */

enum { PAPAGAIO, RIBACA, PERIQUITO, CORUJA, NFLY };
static struct { int on, kind, t, side, host, wait, turn; } a;
#define IN  200                                // pousar e ir embora sem pressa
#define OUT 170

static void fly_step(int upset) {
	static const int16_t stay[NFLY] = {1000, 620, 1000, 0};
	if (!a.on) {
		if ((a.wait -= frame_dt) > 0 || upset) return;
		static const uint8_t hosts[2][3] = {{3, 1, 4}, {6, 5, 2}};
		a.kind = a.turn % NFLY;
		a.host = hosts[a.kind == PERIQUITO][a.turn / NFLY % 3];
		a.side = a.kind <= PERIQUITO && a.kind != RIBACA ? (shoulder[a.host].x < 0 ? -1 : 1) : (rnd() & 1) ? 1 : -1;
		a.turn++;
		a.on = 1; a.t = 0;
		return;
	}
	a.t += frame_dt;
	int leave = IN + stay[a.kind];
	if (upset && a.kind != CORUJA && a.t > IN && a.t < leave) a.t = leave;
	if (a.kind == CORUJA ? a.t * 9 > 2 * edge(3000, 330) : a.t >= leave + OUT + 60) { a.on = 0; a.wait = 200 + rnd() % 200; }
}

// Voo entre a beira da tela (k = 0) e o pouso (k = 4096), num arco que freia ao chegar
static P3 path(P3 to, int side, int k, int i) {
	int e = 4096 - k, far = side * edge(to.z, 160) + side * i * 60;
	k = 4096 - (e * e >> 12);
	return (P3) {far + ((to.x - far) * k >> 12), -720 - i * 40 + ((to.y + 720 + i * 40) * (k * k >> 12) >> 12), to.z};
}

static void bird(int spr, int w, int h, P3 to, int i, int t, int leave, int perch, int bias) {
	int late = i * 14, flip = a.side > 0;
	Rgb c;
	if (t < IN + late || t > leave + late) {
		int k = t < IN + late ? (t - late) * 4096 / IN : 4096 - (t - leave - late) * 4096 / OUT;
		if (k <= 0) return;
		P3 p = path(to, a.side, k, i);
		c = lit(RGB(156, 150, 142), 1900 + light_at(p.x, p.z), 900);
		billboard(spr + (tm / 4 + i * 3) % 4, p.x, p.y, p.z, w, h, c, t > IN + late ? !flip : flip, bias);
		return;
	}
	c = lit(RGB(156, 150, 142), 1900 + light_at(to.x, to.z), 900);
	billboard(spr + 4 + perch, to.x, to.y, to.z, w, h, c, flip ^ (i & 1), bias);
}

static void fly_draw(void) {
	if (!a.on) return;
	if (a.kind == CORUJA) {                      // atravessa o céu, e o povo se benze
		int x = a.side * (edge(3000, 330) - a.t * 9);
		static const uint8_t flap[8] = {0, 1, 2, 3, 0, 0, 0, 0};       // bate as asas e plana
		billboard(SPR_CORUJA0 + flap[tm / 6 & 7], x, -640 + (isin(tm * 22) * 40 >> 12), 3000, 330, 220, lit(RGB(170, 168, 168), 2600 + light_at(x, 3000), 1500), 0, -10);
	} else if (a.kind == RIBACA) {
		for (int i = 0; i < 4; i++) {
			P3 to = {a.side * (290 + i * 85), 0, 1520 + (i * 7 % 4) * 80};
			int c = (tm + i * 41) % 130;
			bird(SPR_RIBACA0, 110, 86, to, i, a.t, IN + 620, c > 70 && (c / 9 & 1), 0);
		}
	} else {
		P3 to = shoulder[a.host];
		if (!to.z) return;
		int small = a.kind == PERIQUITO;
		to.y += 6;
		// de tempos em tempos balança a cabeça com a música; no resto, sossega
		bird(small ? SPR_PERIQUITO0 : SPR_PAPAGAIO0, small ? 115 : 145, small ? 115 : 145, to, 0, a.t, IN + 1000, tm % 420 > 300 && (tm / 14 & 1), -14);
	}
}

int pets_omen(void) { int t = a.on && a.kind == CORUJA ? a.t - 40 : 0; return t > 0 ? t : 0; }

/* ---------------------------------------------------------------- moradores */

static void locals(const SceneState *s) {
	// Caramelo no pé da fogueira: dorme, e levanta a cabeça quando a coisa esquenta
	int awake = s->star || s->solo || g.on || s->scared, f = awake ? 2 + (tm / 9 & 3) : tm / 50 & 1;
	put(SPR_CACHORRO0 + f, -400, 0, 2330, 250, 139, 0);
	// Soim em cima da cerca
	billboard(SPR_SAGUI0 + (tm / 16 & 3), 300, -120, 3930, 215, 293, lit(RGB(156, 150, 142), 2300, 900), F_FLIP, -2);
	// Vaga-lumes: acendem e apagam devagar, cada um no seu tempo
	for (int i = 0; i < 6; i++) {
		int b = isin(tm * 11 + i * 1700);
		if (b < 600) continue;
		int x = (i * 797 % 3400) - 1700 + (isin(tm * 5 + i * 900) * 130 >> 12), y = -120 - i * 47 % 210 + (isin(tm * 9 + i * 500) * 50 >> 12);
		billboard(SPR_SPARK, x, y, 3000 + i * 120, 40, 40, rgb_scale(RGB(150, 220, 60), b), F_ADD, 0);
	}
}

void pets_reset(void) {
	g.on = a.on = 0;
	g.wait = 200; a.wait = 420;
	g.turn = rnd() % 9; a.turn = rnd() % 12;     // cada música começa por um bicho
}

void pets_draw(const SceneState *s) {
	tm += frame_dt;
	if (s->split) return;                        // tela dividida: a CPU é das duas esteiras
	int upset = s->dead || s->scared;
	walk_step(upset); walk_draw();
	fly_step(upset); fly_draw();
	locals(s);
}
