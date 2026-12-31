// Bichos do quintal: visitas pelo chão, visitas pelo ar e quem mora ali. Visita tem roteiro: chega, faz, reage e vai embora. Só figuras prontas (tools/animals.py), nada de 3D.
#include "scene_int.h"
#include "assets_gen.h"

static int tm;
#if WIDE
int outdoors;
#endif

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

/* ---------------------------------------------------------------- a visita */

void walk_to(Walk *w, int x, int z) {
	int dx = x - w->x, dz = z - w->z, ax = dx < 0 ? -dx : dx, az = dz < 0 ? -dz : dz, d = dx < 0 ? -1 : 1;
	w->x0 = w->x; w->z0 = w->z; w->tx = x; w->tz = z; w->s = 0;
	w->len = (ax > az ? ax + az / 3 : az + ax / 3) + 1;
	if (ax > 40 && d != w->dir) { w->dir = d; w->turned = TURN; }
}

void walk_at(const Walk *w, int d, int *x, int *z) {
	int s = clampi(w->s + d, 0, w->len);
	*x = w->x0 + (w->tx - w->x0) * s / w->len; *z = w->z0 + (w->tz - w->z0) * s / w->len;
}

// Ninguém arranca nem para de estalo: embala ao sair e freia ao chegar
int walk_on(Walk *w, int speed) {
	int left = w->len - w->s, room = speed * 14 + 1;
	if (w->turned > 0) { w->pace = 0; return 0; }
	w->pace = clampi(w->pace + 160 * frame_dt, 0, w->p->op != OFF && left < room ? 900 + left * 3196 / room : 4096);
	w->rest += speed * frame_dt * w->pace;
	int v = clampi(w->rest >> 12, 0, left);
	w->rest &= 4095; w->s += v; w->gone += v;
	walk_at(w, 0, &w->x, &w->z);
	return w->s >= w->len;
}

int walk_turn(const Walk *w, int width, int *flip) {
	if (w->turned <= 0) return width;
	int c = icos((TURN - w->turned) * 2048 / TURN), n = width * (c < 0 ? -c : c) >> 12;
	*flip ^= c > 0;
	return n < width / 6 ? width / 6 : n;
}

void walk_next(Walk *w) { w->p++; w->t = 0; w->len = -1; }
void walk_last(Walk *w) { while (w->p[1].op != END) walk_next(w); }

int dice(Bag *b, int n) { b->seed = b->seed * 1103515245 + 12345; return (b->seed >> 16 & 0x7fff) % n; }

int bag_pick(Bag *b, int n, int no) {
	int k = dice(b, n), can = b->left & ~no;
	if (!can) { can = ((1 << n) - 1) & ~no; if (!b->left) b->left = (1 << n) - 1; }
	for (int i = 0; i < n && (!(can >> k & 1) || k == b->last); i++) k = (k + 1) % n;
	b->left &= ~(1 << k);
	return b->last = k;
}

/* ---------------------------------------------------------------- pelo chão */

enum { JUMENTO, PREA, BODE, CORAL, GUINE, TATU, CALANGO, CORRECAMPO, SAPO, NWALK };
enum { STAY, ACT, LIE, PECK, NOD, TONGUE, HUNT, SNAP };     // de pé; os quadros de parado; deitado; bicando; dizendo que sim; língua; caçando vaga-lume; bote

// cycle: quanto se anda num ciclo de passos (animals.py: 2 * alcance / apoio, vezes w / largura do desenho), para o pé não escorregar
static const struct {
	int16_t spr;
	uint8_t walk, pose, tempo;             // quadros andando e parado; duração de cada quadro parado
	int16_t w, h, speed, cycle, z;
	uint8_t count; int8_t side; int16_t gap;   // quantos vêm; lado (0 = sorteado); distância entre eles
} pet[NWALK] = {
	[JUMENTO]    = {SPR_JUMENTO0,    6, 2, 22, 425, 330,  3, 139, 1560, 1, 1},
	[PREA]       = {SPR_PREA0,       6, 0,  1, 140,  84, 12, 105, 1700, 4, 1, 125},
	[BODE]       = {SPR_BODE0,       6, 2, 16, 330, 295,  4, 116, 1960, 1, 1},
	[CORAL]      = {SPR_CORAL0,      4, 0,  1, 300,  72,  4, 120, 1500, 1, 0},
	[GUINE]      = {SPR_GUINE0,      6, 2, 11, 150, 143,  3,  54, 1700, 3, 1, 160},
	[TATU]       = {SPR_TATU0,       6, 2,  7, 190, 108,  3,  58, 1500, 1, 1},
	[CALANGO]    = {SPR_CALANGO0,    4, 4,  9, 180,  77, 10,  51, 1400, 1, 1},
	[CORRECAMPO] = {SPR_CORRECAMPO0, 4, 0,  1, 380,  90, 11, 155, 1600, 1, 0},
	[SAPO]       = {SPR_SAPO0,       1, 2, 38, 120, 102,  5,   1, 1400, 1, 1},
};
// Pulinho de cada um: duração em quadros, altura e inclinação (a frente sobe, depois a traseira). As cobras não saltam: são arrastadas aos puxões
static const struct { uint8_t len, up, rock; } jig[NWALK] = {
	[JUMENTO] = {26, 24, 80}, [PREA] = {13, 22, 90}, [BODE] = {21, 34, 100}, [CORAL] = {24, 0, 16}, [GUINE] = {16, 20, 60},
	[TATU] = {18, 12, 70}, [CALANGO] = {11, 8, 50}, [CORRECAMPO] = {15, 0, 12}, [SAPO] = {24, 24, 0},
};

// O que cada um veio fazer. x é positivo do lado por onde entrou. O claro do terreiro fica entre a esteira e a banda (x 350 a 450);
// ao pé do fogo, z 2150 a 2250. O último passo é sempre a saída.
static const Step plays[NWALK][20] = {
	// come o capim, leva um susto com a lenha, chega para o quente e deita
	[JUMENTO] = {{GO, 430, 1560}, {BE, 420, ACT}, {CRACK}, {BE, 90, STAY}, {GO, 390, 1700}, {BE, 900, LIE}, {BE, 100, STAY}, {OFF, 1}},
	// chegam correndo, congelam, se juntam no quente; o estalo espalha o bando, que volta desconfiado
	[PREA] = {{RUN, 430, 1700}, {BE, 70, STAY}, {GO, 360, 2180}, {BE, 420, STAY}, {CRACK}, {BE, 22, STAY}, {RUN, 620, 1600}, {BE, 50, STAY}, {FACE, -1}, {BE, 90, STAY},
		{GO, 440, 1900}, {BE, 60, STAY}, {GO, 360, 2180}, {BE, 460, STAY}, {OFF, 1}},
	// puxa o chapéu do sanfoneiro, sai com ele na boca, se mostra e devolve
	[BODE] = {{GO, 470, 1960}, {FACE, 1}, {BE, 280, ACT}, {HAT, 1}, {BE, 30, STAY}, {GO, 390, 1600}, {BE, 220, STAY}, {FACE, 1}, {BE, 110, STAY}, {GO, 470, 1960}, {BE, 80, ACT}, {HAT, 0}, {BE, 100, STAY}, {OFF, 1}},
	// entra, prova o ar com a língua, recua do estalo e torna a passar
	[CORAL] = {{GO, 420, 1500}, {BE, 260, TONGUE}, {CRACK}, {BE, 30, TONGUE}, {GO, 560, 1640}, {BE, 200, TONGUE}, {FACE, -1}, {BE, 120, TONGUE}, {OFF, -1}},
	// ciscam, correm do estalo, voltam reclamando ("tô fraco") e tornam a ciscar
	[GUINE] = {{GO, 370, 1700}, {BE, 430, PECK}, {CRACK}, {BE, 18, STAY}, {RUN, 700, 1700}, {BE, 80, STAY}, {GO, 370, 1700}, {BE, 170, ACT}, {BE, 380, PECK}, {OFF, 1}},
	// cava, some no buraco, sai ao pé do fogo, e o estalo o manda de volta
	[TATU] = {{GO, 420, 1500}, {BE, 220, ACT}, {DIG, 400, 2150}, {BE, 80, STAY}, {BE, 260, ACT}, {BE, 100, STAY}, {CRACK}, {BE, 24, STAY}, {DIG, 460, 1560}, {BE, 110, STAY}, {BE, 200, ACT}, {OFF, 1}},
	// concorda com a música, muda de lugar, concorda de novo
	[CALANGO] = {{GO, 370, 1400}, {BE, 360, NOD}, {GO, 380, 2100}, {BE, 420, NOD}, {CRACK}, {BE, 22, STAY}, {RUN, 520, 1500}, {FACE, -1}, {BE, 340, NOD}, {OFF, 1}},
	[CORRECAMPO] = {{GO, 430, 1600}, {BE, 260, TONGUE}, {GO, 400, 2150}, {BE, 480, TONGUE}, {CRACK}, {BE, 20, TONGUE}, {RUN, 480, 1600}, {BE, 160, TONGUE}, {OFF, -1}},
	// um vaga-lume rondando a cara dele: espera, dá o bote, engole
	[SAPO] = {{GO, 390, 1400}, {BE, 330, HUNT}, {BE, 40, SNAP}, {BE, 240, ACT}, {GO, 390, 1900}, {BE, 330, ACT}, {CRACK}, {BE, 90, STAY}, {BE, 200, ACT}, {OFF, 1}},
};
static struct { int on, kind, wait, leap; Walk w; } g;
static Bag feet;                             // quem vem pelo chão

int pets_stage(void) { return g.on; }

static void walk_in(int upset) {
	if ((g.wait -= frame_dt) > 0 || upset || hush || legend_stage()) return;
	int k = g.kind = bag_pick(&feet, NWALK, 0), side = pet[k].side && !(WIDE && k != BODE) ? pet[k].side : (dice(&feet, 2)) ? 1 : -1;   // na tela larga também há lugar à esquerda
	g.w = (Walk) {.p = plays[k], .x = side * edge(pet[k].z, pet[k].w), .z = pet[k].z, .dir = -side, .side = side, .pace = 4096, .len = -1};
	g.on = 1; g.leap = 0; hush = 260;
}

static void walk_step(int upset) {
	if (!g.on) { walk_in(upset); return; }
	int k = g.kind, speed = pet[k].speed;
	Walk *w = &g.w;
	if (w->turned > 0) w->turned -= frame_dt;
	if (upset && w->p->op != OFF) walk_last(w);  // susto: vai embora
	const Step *p = w->p;
	switch (p->op) {
	case GO: case RUN: case OFF:
		if (w->len < 0) {
			int e = edge(w->z, pet[k].w) + (p->a < 0 ? (pet[k].count - 1) * pet[k].gap : 0);
			if (p->op == OFF) walk_to(w, w->side * p->a * e, w->z); else walk_to(w, w->side * p->a, p->b);
		}
		if (p->op == RUN || (p->op == OFF && upset)) speed = speed * 3 / 2;
		if (k == SAPO) {                         // aos pulos: só anda no ar, e termina o salto
			g.leap = (g.leap + frame_dt) % 54;
			if (g.leap >= 24) speed = 0;
		}
		if (walk_on(w, speed) && (k != SAPO || g.leap >= 24 || p->op == OFF)) {
			if (p->op == OFF) { g.on = pets_hat = 0; g.wait = 1300 + dice(&feet, 500); return; }
			walk_next(w);
		}
		break;
	case DIG:
		if ((w->t += frame_dt) >= 40) { w->x = w->side * p->a; w->z = p->b; }
		if (w->t >= 80) walk_next(w);
		break;
	case BE:
		if ((w->t += frame_dt) >= p->a) walk_next(w);
		break;
	default:                                     // num instante só
		if (p->op == CRACK && boo > 60) fire_crack();
		if (p->op == HAT) pets_hat = p->a;
		if (p->op == FACE && w->dir != p->a * w->side) { w->dir = p->a * w->side; w->turned = TURN; }
		walk_next(w);
	}
}

typedef struct { int f, y, h, tilt, slack; } Look;   // um bicho neste quadro

static void walk_pose(Look *o, const SceneState *s, int i) {
	int k = g.kind, n = pet[k].walk, t = g.w.t, dur = g.w.p->a, left = dur - t, low = t < left ? t : left, dance = 0;
	switch (g.w.p->op == BE ? g.w.p->b : STAY) {
	case STAY: o->f = i % n; dance = 1; break;    // o bando congela, de orelha em pé
	case ACT: case HUNT: o->f = n + (tm / pet[k].tempo + i) % pet[k].pose; dance = k == GUINE; break;
	case LIE:                                    // dobra as pernas antes de deitar, e ao levantar também
		o->f = n + 2 + (tm % 300 > 270);
		if (low < 40) { o->f = 0; o->h -= (o->h * rise(low, 200, 40) >> 12) * 5 / 16; }
		return;
	case PECK: {                                 // duas bicadas, e levanta a cabeça para olhar
		int c = (tm + i * 43) % 110;
		o->f = i % n;
		if (c < 56) o->tilt = -(isin(c % 28 * 2048 / 28) * 260 >> 12);
		break;
	}
	case NOD: o->f = n + (s->playing ? (s->beat & 4095) < 2048 : isin(tm * 30) > 1400); break;
	case TONGUE: o->f = tm % 70 < 8 ? 0 : 1; return;
	case SNAP: o->f = t < 20 ? 0 : n; if (t < 20) o->y = -(isin(t * 102) * 70 >> 12); break;
	}
	if (dance) {                                 // a roda pegou fogo: dança no lugar
		o->y -= beat_hop(s, i, jig[k].up * 3 / 2);
		if (s->playing) o->tilt += tug(s->beat / 2 + i * 600) * jig[k].rock / 2 >> 12;
	}
}

static void firefly(int x, int y, int z) { billboard(SPR_SPARK, x, y, z, 34, 34, RGB(150, 230, 70), F_ADD, -6); }

static void walk_draw(const SceneState *s) {
	if (!g.on) return;
	const Walk *w = &g.w;
	int k = g.kind, op = w->p->op, go = (op == GO || op == RUN || op == OFF) && w->len > 0 && w->turned <= 0;
	for (int i = 0; i < pet[k].count; i++) {
		int x = w->x, z = w->z, flip = w->dir < 0;
		Look o = {.h = pet[k].h};
		if (go && k == SAPO) {
			int c = g.leap;
			o.f = c >= 24;
			if (c < 24) { o.y = -(isin(c * 85) * 80 >> 12); o.tilt = isin(c * 170) * 90 >> 12; }
		} else if (go) {
			Hop hp = hop_at(w->gone + i * 37, pet[k].speed * jig[k].len);
			int d = hp.d * w->pace >> 12;        // ao frear, o puxão encurta e ele para no lugar certo
			o.f = (w->gone + i * 37 + d + pet[k].cycle) % pet[k].cycle * pet[k].walk / pet[k].cycle;
			walk_at(w, d, &x, &z);
			o.y = -((hp.up * jig[k].up >> 12) * w->pace >> 12); o.tilt = (hp.rock * jig[k].rock >> 12) * w->pace >> 12; o.slack = hp.slack;
		} else walk_pose(&o, s, i);
		x += w->side * i * pet[k].gap; z += (i * 5 % 3) * 70;
		int e = edge(z, pet[k].w), u = boo - i * 4;
		if (x > e || x < -e) continue;
		if (u > 0 && u < 24 && jig[k].up) o.y -= isin(u * 2048 / 24) * (jig[k].up * 2 + 14) >> 12;   // a lenha estalou
		if (op == DIG) {                         // afunda no buraco e brota no outro lugar
			o.f = pet[k].walk + (tm / 4 & 1);
			o.h = o.h * clampi((w->t < 40 ? 40 - w->t : w->t - 40) * 100, 500, 4096) >> 12;
		}
		int ww = walk_turn(w, pet[k].w, &flip);
		put(pet[k].spr + o.f, x, o.y, z, ww, o.h, flip, flip ? o.tilt : -o.tilt);
		if (pet[k].h > 130 && go) for (int j = -1; j < 2; j += 2) wire(x + j * ww / 4, o.y - o.h * 5 / 8, z, o.slack);
		if (k == BODE && pets_hat) {             // o chapéu na boca
			int up = op == BE && w->p->b == ACT;
			hat_at(3, x + (flip ? -1 : 1) * ww * (up ? 160 : 145) / 330, o.y - (up ? 190 : 150), z - 12, tug(tm * 40) * 90 >> 12, 4096);
		}
		if (k == SAPO && op == BE && w->p->b >= HUNT) {
			int in = w->p->b == SNAP ? clampi(4096 - w->t * 400, 0, 4096) : 4096, f = flip ? -1 : 1;
			if (in) firefly(x + f * (50 + ((34 + (isin(tm * 41) * 26 >> 12)) * in >> 12)), -70 - ((62 + (isin(tm * 67) * 30 >> 12)) * in >> 12), z);
		}
	}
}

int pets_tug(void) { return g.on && g.kind == BODE && g.w.p->op == BE && g.w.p->b == ACT && !pets_hat ? rise(g.w.t, g.w.p->a, 50) : 0; }

/* ---------------------------------------------------------------- pelo ar */

enum { PAPAGAIO, RIBACA, PERIQUITO, CORUJA, NFLY };
static struct { int on, kind, t, side, host, next, wait; } a;
static Bag wings;                            // quem vem pelo ar
#define IN  200                                // pousar e ir embora sem pressa
#define OUT 170

// Quadros (animals.py): 6 do bater de asas, depois os de frear e os de pousado
#define BRAKE 6
#define PERCH 8

#define ACROSS 100                             // voo de um ombro para outro, no meio da visita
static const int16_t stay[NFLY] = {1240, 1080, 1240, 1200};

static void fly_step(int upset) {
	if (!a.on) {
		if ((a.wait -= frame_dt) > 0 || upset || hush) return;
		static const uint8_t hosts[2][3] = {{3, 1, 4}, {6, 5, 2}};
		int h = dice(&wings, 3);
		a.kind = bag_pick(&wings, NFLY, legend_roof() ? 1 << CORUJA : 0);
		a.host = hosts[a.kind == PERIQUITO][h]; a.next = hosts[a.kind == PERIQUITO][(h + 1 + dice(&wings, 2)) % 3];
		a.side = a.kind == PAPAGAIO || a.kind == PERIQUITO ? (shoulder[a.host].x < 0 ? -1 : 1) : dice(&wings, 2) ? 1 : -1;
		a.on = 1; a.t = 0; hush = 260;
		return;
	}
	int was = a.t, leave = IN + stay[a.kind];
	a.t += frame_dt;
	if (upset && a.t > IN + 60 && a.t < leave) a.t = leave;
	if (a.kind == RIBACA && boo > 200) for (int m = IN + 360; m < leave; m += 400) if (was < m && a.t >= m) fire_crack();
	if (a.t >= leave + OUT + 60) { a.on = 0; a.wait = 1700 + dice(&wings, 700); }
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
static int turn_head;                        // olha para o outro lado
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
	} else {
		int u = boo - i * 5;
		flip ^= (i & 1) ^ turn_head;
		if (u > 0 && u < 44 && t > IN + 20 && t < leave - 20) {     // a lenha estalou: bate asa, sobe um palmo e torna a pousar
			p.y -= isin(u * 2048 / 44) * (over ? 50 : 130) >> 12;
			f = over ? BRAKE + 1 + (u / 6 & 1) : u / 4 % 6;
		}
	}
	figure(spr + f, p.x, p.y, p.z, w, h, lit(plume, 1900 + light_at(p.x, p.z), 900), flip ? F_FLIP : 0, bias, roll);
	if (p.x != to.x || p.y != to.y) wire(p.x, p.y - h * 3 / 5, p.z, lax);
}

// Rasga-mortalha: pousa na cumeeira da casa, encara, o povo se benze, e ela acompanha a esteira com a cabeça
static void owl_draw(const SceneState *s) {
	P3 to = outdoors == 2 ? (P3) {-1390, -806, 2900} : outdoors ? (P3) {1370, -825, 3560} : (P3) {WIDE ? 1580 : 1330, -690, 4236};   // na tela larga, mais para a direita: a letra comprida cobria
	int u = a.t - IN, f = 9, c = (s->playing ? s->beat >> 13 : tm / 75) & 3;
	turn_head = 0;
	if (u > 50 && u < 330) f = 10;
	else if (u >= 330) { f = c & 1 ? 10 : 9; turn_head = c == 2; }
	if (legend_howl()) f = 10;
	if (u > stay[CORUJA] - 16) f = 11;           // agacha e toma impulso
	plume = RGB(172, 176, 190);                  // branca, mesmo na luz do fogo
	bird(SPR_CORUJA0, 560, 533, to, 0, a.t, IN + stay[CORUJA], f, -4, 1);
	turn_head = 0;
}

static void parrot_draw(const SceneState *s) {
	int small = a.kind == PERIQUITO, w = small ? 157 : 198, u = a.t - IN - stay[a.kind] / 2;
	P3 to = shoulder[u < 0 ? a.host : a.next], from = shoulder[a.host];
	if (!to.z || !from.z) return;
	to.y += 6; from.y += 6;
	if (small) plume = RGB(196, 184, 96);        // o periquito é o papagaio menor e mais claro
	if (u >= 0 && u < ACROSS && a.t < IN + stay[a.kind]) {      // muda de ombro
		int k = rise(u, ACROSS * 2, ACROSS), f = u > ACROSS - 20 ? BRAKE + (u / 7 & 1) : flap(u, 0);
		P3 p = {from.x + ((to.x - from.x) * k >> 12), from.y + ((to.y - from.y) * k >> 12) - (isin(k / 2) * 150 >> 12), from.z + ((to.z - from.z) * k >> 12)};
		figure(SPR_PAPAGAIO0 + f, p.x, p.y, p.z, w, w, lit(plume, 1900 + light_at(p.x, p.z), 900), to.x < from.x ? F_FLIP : 0, -14, 0);
		wire(p.x, p.y - w * 3 / 5, p.z, 0);
	} else {
		// balança a cabeça com a música; quando a roda pega fogo, dança no ombro
		int bob = s->playing ? (s->beat >> 12 & 1) && (s->star || s->mult > 2 || tm % 420 > 300) : tm % 420 > 300 && (tm / 14 & 1);
		to.y -= beat_hop(s, 0, 18);
		turn_head = tm / 260 & 1;
		bird(SPR_PAPAGAIO0, w, w, to, 0, a.t, IN + stay[a.kind], PERCH + bob, -14, 0);
		turn_head = 0;
	}
}

static void fly_draw(const SceneState *s) {
	if (!a.on) return;
	if (a.kind == CORUJA) owl_draw(s);
	else if (a.kind == RIBACA) {
		for (int i = 0; i < 4; i++) {
			P3 to = {a.side * (290 + i * 85), 0, 1520 + (i * 7 % 4) * 80};
			int c = (tm + i * 41) % 130;
			bird(SPR_RIBACA0, 153, 135, to, i, a.t, IN + stay[RIBACA], PERCH + (c > 70 && (c / 9 & 1)), 0, 0);
		}
	} else parrot_draw(s);
	plume = RGB(156, 150, 142);
}

int pets_roof(void) { return a.on && a.kind == CORUJA; }
int pets_omen(void) { int t = a.on && a.kind == CORUJA ? a.t - IN - 40 : 0; return t > 0 ? t : 0; }

/* ---------------------------------------------------------------- moradores */

static void locals(const SceneState *s) {
	// Caramelo no pé da fogueira: dorme; pula quando a lenha estala, levanta a cabeça para quem chega e fica de olho nas lendas
	int news = g.on && hush > 0, awake = s->star || s->solo || s->scared || boo < 260 || news || legend_here(), f = awake ? 2 + (tm / 9 & 3) : tm / 50 & 1;
	int up = boo > 3 && boo < 28 ? isin((boo - 3) * 2048 / 25) * 56 >> 12 : 0;
	put(SPR_CACHORRO0 + f, -400, -up, 2330, 250, 139, 0, up);
	// Soim em cima da cerca: pula com o estalo e com a roda pegando fogo
	int hop = boo > 6 && boo < 30 ? isin((boo - 6) * 2048 / 24) * 70 >> 12 : beat_hop(s, 1, 26);
	figure(SPR_SAGUI0 + (tm / 16 & 3), 300, -120 - hop, 3930, 215, 293, lit(RGB(156, 150, 142), 2300, 900), F_FLIP, -2, 0);
	// Vaga-lumes: acendem e apagam devagar, cada um no seu tempo
	for (int i = 0; i < 6 && outdoors != 1; i++) {
		int b = isin(tm * 11 + i * 1700);
		if (b < 600) continue;
		int x = (i * 797 % 3400) - 1700 + (isin(tm * 5 + i * 900) * 130 >> 12), y = -120 - i * 47 % 210 + (isin(tm * 9 + i * 500) * 50 >> 12);
		billboard(SPR_SPARK, x, y, 3000 + i * 120, 40, 40, rgb_scale(RGB(150, 220, 60), b), F_ADD, 0);
	}
}

void pets_reset(void) {
	g.on = a.on = pets_hat = 0;
	g.wait = 240; a.wait = 1000;
	feet = (Bag) {rnd(), 0, -1}; wings = (Bag) {rnd(), 0, -1};     // cada música começa por um bicho
}

void pets_draw(const SceneState *s) {
	tm += frame_dt;
	if (s->split) return;                        // tela dividida: a CPU é das duas esteiras
	int upset = s->dead || s->scared;
	walk_step(upset); walk_draw(s);
	fly_step(upset); fly_draw(s);
	locals(s);
}
