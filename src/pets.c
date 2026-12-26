// Bichos do quintal: visitas pelo chão, visitas pelo ar e quem mora ali. Só figuras prontas (tools/animals.py), nada de 3D.
#include "scene_int.h"
#include "assets_gen.h"

static int tm;

// Os quadros vêm sem as bordas vazias (crop): devolve cada um ao seu lugar no desenho inteiro, de tamanho w por h
static void figure(int id, int x, int y, int z, int w, int h, Rgb c, int flags, int bias, int tilt) {
	const Crop *k = &crop[id - CROP_FIRST];
	int dx = w * (2 * k->x + k->w - k->fw) / (2 * k->fw);
	int oy = -h * (k->fh - k->y - k->h) / k->fh;
	if (flags & F_FLIP) dx = -dx;
	w = w * k->w / k->fw; h = h * k->h / k->fh;
	if (tilt) puppet_board(id, x, y, z, dx, oy, w, h, c, flags, bias, tilt);
	else billboard(id, x + dx, y + oy, z, w, h, c, flags, bias);
}

// Figura com sombra no chão. y negativo = no ar.
static void put(int id, int x, int y, int z, int w, int h, int flip, int tilt) {
	Rgb c = lit(RGB(156, 150, 142), 1350 + light_at(x, z), 800);
	figure(id, x, y, z, w, h, c, flip ? F_FLIP : 0, 0, tilt);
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
	[PREA]       = {SPR_PREA0,       6, 0,  1, 140,  84, 12, 105, 1780, 4,  0, 0, 210, {440, -420}, {70, 90}},
	[BODE]       = {SPR_BODE0,       6, 2, 16, 330, 295,  4, 116, 1960, 1,  1, 1,   0, {470,    0}, {330, 0}},
	[CORAL]      = {SPR_CORAL0,      4, 0,  1, 300,  72,  4, 120, 1500, 1,  0, 0,   0, {  0,    0}, {0, 0}},
	[GUINE]      = {SPR_GUINE0,      6, 2, 11, 150, 143,  3,  54, 1700, 3,  0, 0, 170, {330, -640}, {200, 200}},
	[TATU]       = {SPR_TATU0,       6, 2,  7, 190, 108,  3,  58, 1500, 1,  0, 1,   0, {400,    0}, {300, 0}},
	[CALANGO]    = {SPR_CALANGO0,    4, 4,  9, 180,  77, 10,  51, 1330, 1,  0, 1,   0, {345,    0}, {700, 0}},
	[CORRECAMPO] = {SPR_CORRECAMPO0, 4, 0,  1, 380,  90, 11, 155, 1850, 1,  0, 0,   0, {  0,    0}, {0, 0}},
	[SAPO]       = {SPR_SAPO0,       1, 2, 38, 120, 102,  5,   1, 1360, 1,  0, 1,   0, {360,    0}, {600, 0}},
};
// Pulinho de cada um: duração em quadros, altura e inclinação (a frente sobe, depois a traseira). As cobras não saltam: são arrastadas aos puxões
static const struct { uint8_t len, up, rock; } jig[NWALK] = {
	[JUMENTO] = {26, 24, 80}, [PREA] = {13, 22, 90}, [BODE] = {21, 34, 100}, [CORAL] = {24, 0, 16}, [GUINE] = {16, 20, 60},
	[TATU] = {18, 12, 70}, [CALANGO] = {11, 8, 50}, [CORRECAMPO] = {15, 0, 12}, [SAPO] = {54, 0, 0},
};
// x = distância andada para dentro (na volta, para fora); os outros do bando vêm gap atrás
static struct { int on, kind, side, x, stop, t, out, wait, turn; } g;
static int pace, turned;                     // embalo do passo (0..4096) e quanto falta da meia-volta
#define TURN 18

static void walk_step(int upset) {
	if (!g.on) {
		if ((g.wait -= frame_dt) > 0 || upset) return;
		static const uint8_t queue[] = {JUMENTO, PREA, CORAL, BODE, GUINE, CALANGO, CORRECAMPO, SAPO, TATU};
		g.kind = queue[g.turn++ % sizeof(queue)];
		g.side = pet[g.kind].side ? pet[g.kind].side : (rnd() & 1) ? 1 : -1;
		g.on = 1; g.stop = g.t = g.out = turned = 0; pace = 4096;
		g.x = edge(pet[g.kind].z, pet[g.kind].w);
		return;
	}
	int k = g.kind, v, was = g.out || (k == BODE && g.t);
	// ninguém arranca nem para de estalo: embala ao sair e freia ao chegar
	int left = !g.out && g.stop < 2 && pet[k].dur[g.stop] ? g.x - pet[k].at[g.stop] : 9999, room = pet[k].speed * 14;
	pace = g.t ? 0 : clampi(pace + 160 * frame_dt, 0, left < room ? 900 + left * 3196 / room : 4096);
	if (turned > 0) { turned -= frame_dt; pace = 0; }
	static int rest;
	rest += k == SAPO ? pet[k].speed * frame_dt << 12 : pet[k].speed * frame_dt * pace;
	v = rest >> 12; rest &= 4095;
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
	if ((g.out || (k == BODE && g.t)) != was) turned = TURN;
	if (!g.on) g.wait = 150 + rnd() % 150;
}

static void walk_draw(void) {
	if (!g.on) return;
	int k = g.kind, w = pet[k].w, h = pet[k].h, n = pet[k].walk;
	// de frente para onde vai: quem entra pela direita (+1) anda para a esquerda, e o desenho olha para a direita
	int flip = (g.side > 0) ^ (g.out || (k == BODE && g.t));   // o bode passa e se vira para o sanfoneiro
	for (int i = 0; i < pet[k].count; i++) {
		int x = g.x + i * pet[k].gap, z = pet[k].z + (i * 5 % 3) * 70, y = 0, f, hh = h, tilt = 0, up = 0, slack = 0;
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
			tilt = c < 24 ? isin(c * 170) * 90 >> 12 : 0;
		} else {
			int step = (g.out ? x : 20000 - x) + i * 37;
			Hop hp = hop_at(step, pet[k].speed * jig[k].len);
			int d = hp.d * pace >> 12;           // ao frear, o puxão encurta e ele para no lugar certo
			f = (step + d) % pet[k].cycle * n / pet[k].cycle;
			x += g.out ? d : -d;
			up = hp.up; slack = hp.slack;
			y = -((up * jig[k].up >> 12) * pace >> 12); tilt = (hp.rock * jig[k].rock >> 12) * pace >> 12;
		}
		int ww = w, ff = flip;
		if (turned > 0) {                        // meia-volta: a figura estreita, vira e abre
			int c = icos((TURN - turned) * 2048 / TURN);
			ff ^= c > 0; ww = w * (c < 0 ? -c : c) >> 12;
			if (ww < w / 6) ww = w / 6;
		}
		put(pet[k].spr + f, g.side * x, y, z, ww, hh, ff, ff ? tilt : -tilt);
		if (h > 130 && !g.t) for (int j = -1; j < 2; j += 2) wire(g.side * x + j * ww / 4, y - hh * 5 / 8, z, slack);
	}
}

int pets_tug(void) { return g.on && g.kind == BODE && g.t ? rise(g.t, pet[BODE].dur[0], 50) : 0; }

/* ---------------------------------------------------------------- pelo ar */

enum { PAPAGAIO, RIBACA, PERIQUITO, CORUJA, NFLY };
static struct { int on, kind, t, side, host, wait, turn; } a;
#define IN  200                                // pousar e ir embora sem pressa
#define OUT 170

// Quadros (animals.py): 6 do bater de asas, depois os de frear e os de pousado
#define BRAKE 6
#define PERCH 8

static void fly_step(int upset) {
	static const int16_t stay[NFLY] = {1000, 620, 1000, 330};
	if (!a.on) {
		if ((a.wait -= frame_dt) > 0 || upset) return;
		static const uint8_t hosts[2][3] = {{3, 1, 4}, {6, 5, 2}};
		a.kind = a.turn % NFLY;
		a.host = hosts[a.kind == PERIQUITO][a.turn / NFLY % 3];
		a.side = a.kind == PAPAGAIO || a.kind == PERIQUITO ? (shoulder[a.host].x < 0 ? -1 : 1) : (rnd() & 1) ? 1 : -1;
		a.turn++;
		a.on = 1; a.t = 0;
		return;
	}
	a.t += frame_dt;
	int leave = IN + stay[a.kind];
	if (upset && a.t > IN + 60 && a.t < leave) a.t = leave;
	if (a.t >= leave + OUT + 60) { a.on = 0; a.wait = 200 + rnd() % 200; }
}

// Voo entre a beira da tela (k = 0) e o pouso (k = 4096), num arco que freia ao chegar. near: distância da câmera na beira
static P3 path(P3 to, int side, int k, int i, int near) {
	int e = 4096 - k, far = side * edge(near, 260) + side * i * 60, up = near * 11 / 32 + i * 40;
	k = 4096 - (e * e >> 12);
	return (P3) {far + ((to.x - far) * k >> 12), -up + ((to.y + up) * (k * k >> 12) >> 12), near + ((to.z - near) * k >> 12)};
}

// Pendurada: a cada FLAP quadros a corda puxa duas vezes, a ave sobe e avança; depois plana, desce e balança
#define FLAP 44
static int roll, lax;
static int swoop(int t) { return t + hop_at(t, FLAP).d / 2; }
static int flap(int t, int over) { int c = t % FLAP; return c < 24 ? c / 2 % 6 : over ? BRAKE : 1; }
static void swing(P3 *p, int t, int far) {
	int c = t % FLAP, k = clampi(far * 60, 0, 4096), up = c < 24 ? isin(c * 1024 / 24) : icos((c - 24) * 1024 / (FLAP - 24));
	p->y -= (up * 46 >> 12) * k >> 12;
	roll = (tug(t * 4096 / (FLAP * 2)) * 70 >> 12) * k >> 12;
	lax = c < 24 ? 0 : isin((c - 24) * 2048 / (FLAP - 24)) * k >> 12;
}

static Rgb plume = RGB(156, 150, 142);
static void bird(int spr, int w, int h, P3 to, int i, int t, int leave, int perch, int bias, int over) {
	int near = over ? 1700 : to.z, late = i * 14, flip = a.side > 0, f = perch;
	P3 p = to;
	roll = lax = 0;
	t -= late;
	if (t < IN) {
		if (t <= 0) return;
		p = path(to, a.side, swoop(t) * 4096 / IN, i, near);
		f = t > IN - 30 ? BRAKE + over + (t / 7 & 1) : flap(t + i * 11, over);
		swing(&p, t + i * 11, IN - t);
	} else if (t > leave) {
		int u = t - leave;
		if (u >= OUT) return;
		p = path(to, over ? -a.side : a.side, 4096 - swoop(u) * 4096 / OUT, i, near);
		if (!over) flip = !flip;
		f = u < 10 ? BRAKE + over : flap(u + i * 11, over);
		swing(&p, u + i * 11, u);
	} else flip ^= i & 1;
	figure(spr + f, p.x, p.y, p.z, w, h, lit(plume, 1900 + light_at(p.x, p.z), 900), flip ? F_FLIP : 0, bias, roll);
	if (p.x != to.x) wire(p.x, p.y - h * 3 / 5, p.z, lax);
}

static void fly_draw(void) {
	if (!a.on) return;
	if (a.kind == CORUJA) {                      // pousa na cerca, encara, e o povo se benze
		P3 to = {815, -160, 3900};
		int u = a.t - IN, f = 9;
		plume = RGB(172, 176, 190);              // branca, mesmo na luz do fogo
		if (u > 50 && u < 290) f = 10;
		if (u > 314) f = 11;                     // agacha e toma impulso
		bird(SPR_CORUJA0, 500, 476, to, 0, a.t, IN + 330, f, -4, 1);
		plume = RGB(156, 150, 142);
	} else if (a.kind == RIBACA) {
		for (int i = 0; i < 4; i++) {
			P3 to = {a.side * (290 + i * 85), 0, 1520 + (i * 7 % 4) * 80};
			int c = (tm + i * 41) % 130;
			bird(SPR_RIBACA0, 153, 135, to, i, a.t, IN + 620, PERCH + (c > 70 && (c / 9 & 1)), 0, 0);
		}
	} else {
		P3 to = shoulder[a.host];
		if (!to.z) return;
		int small = a.kind == PERIQUITO;
		to.y += 6;
		// de tempos em tempos balança a cabeça com a música; no resto, sossega
		if (small) plume = RGB(196, 184, 96);   // o periquito é o papagaio menor e mais claro
		bird(SPR_PAPAGAIO0, small ? 157 : 198, small ? 157 : 198, to, 0, a.t, IN + 1000, PERCH + (tm % 420 > 300 && (tm / 14 & 1)), -14, 0);
		plume = RGB(156, 150, 142);
	}
}

int pets_omen(void) { int t = a.on && a.kind == CORUJA ? a.t - IN - 40 : 0; return t > 0 ? t : 0; }

/* ---------------------------------------------------------------- moradores */

static void locals(const SceneState *s) {
	// Caramelo no pé da fogueira: dorme, e levanta a cabeça quando a coisa esquenta
	int awake = s->star || s->solo || g.on || s->scared, f = awake ? 2 + (tm / 9 & 3) : tm / 50 & 1;
	put(SPR_CACHORRO0 + f, -400, 0, 2330, 250, 139, 0, 0);
	// Soim em cima da cerca
	figure(SPR_SAGUI0 + (tm / 16 & 3), 300, -120, 3930, 215, 293, lit(RGB(156, 150, 142), 2300, 900), F_FLIP, -2, 0);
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
