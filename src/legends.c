// Lendas: vêm quando a roda esquenta, uma de cada vez, e cada uma tem o seu jeito de aparecer (roteiros como os dos bichos, em pets.c).
#include "scene_int.h"
#include "assets_gen.h"

enum { MULA, BOITATA, LOBO, CURUPIRA, CAIPORA, SACI, NLEG };
enum { STAND, SNORT, REAR, GLARE, HOWL, HIDE, WAVE, ROOT, SMOKE, TAKE, GIVE, SHOW, ROOF };

// cycle: quanto se anda num ciclo de passos (generate_assets.py: 2 * alcance / apoio); assim o pé não escorrega
// hop: distância de cada pulinho; up: altura; rock: quanto a figura se inclina, frente e depois trás
static const struct { int16_t spr, frames, w, h, speed, cycle, base, hop, up, rock, z; int8_t side; } leg[NLEG] = {
	{SPR_MULA0,     4, 860, 640, 19, 694,   0, 520, 78, 100, 3500, 1},   // pinote: empina e dá o coice
	{SPR_BOITATA0,  4, 980, 470, 13, 416, -90, 416, 60,  60, 3700, -1},  // ondula, puxado por uma ponta de cada vez
	{SPR_LOBO0,     6, 470, 670,  5, 309,   0, 206, 40,  46, 4340, 1},   // pesado: se joga para a frente e para trás
	{SPR_CURUPIRA0, 4, 330, 400,  8, 212,   0, 159, 58, -70, 4200, -1},  // saltita, inclinado ao contrário, como os pés
	{SPR_CAIPORA0,  4, 640, 530, 10, 223,   0, 223, 34,  64, 3500, -1},   // o porco trota, metade de cada vez
	{0,             1, 200, 300, 12, 100,   0, 100,  0,   0, 1380, 1},   // no redemoinho
};
#define EDGE (WIDE ? 3000 * view_w / 683 : 2250)          // beira da tela na distância delas: só nascem e somem do lado de fora

#define LEFT (WIDE ? 1450 : 560)                          // onde se vê uma lenda inteira, em z 3500: entre o cantor e a zabumba; no PS1, mais estreito, entre o triângulo e o fogo
// x é positivo do lado por onde entrou. A casa está em x 975 a 2025,
// z 4250; a cerca, em z 3950, com a porteira em x 1560 a 2600. O último passo é sempre a saída.
static const Step plays[NLEG][16] = {
	// atravessa a galope, freia, bufa fogo, empina, volta e faz tudo outra vez
	{{GO, 260 - LEFT, 3500}, {BE, 300, SNORT}, {BE, 120, REAR}, {BE, 200, SNORT}, {GO, 700, 3500}, {BE, 200, SNORT}, {BE, 120, REAR}, {OFF, 1}},
	// segue a cerca clareando as varas, encara, entra pela porteira e volta por trás dela
	{{GO, 900, 3700}, {BE, 220, GLARE}, {GO, -800, 3700}, {BE, 220, GLARE}, {GO, -1950, 3750}, {GO, -2050, 4200}, {GO, -650, 4200}, {BE, 260, GLARE}, {OFF, 1}},
	// espia atrás da casa, se esconde, pula no telhado, uiva duas vezes para a lua e some por onde veio
	{{BE, 40, STAND}, {GO, 930, 4340}, {BE, 200, STAND}, {GO, WIDE ? 1610 : 1400, 4340}, {BE, 80, STAND}, {FACE, 1}, {BE, 110, ROOF}, {BE, 300, HOWL}, {BE, 150, ROOF}, {BE, 300, HOWL}, {BE, 60, ROOF}, {GO, 1500, 4340}},
	// brinca de esconde-esconde atrás da moita, pula a cerca, dá adeus e vai embora de costas: o rastro aponta para o outro lado
	{{GO, LEFT * 5 / 4, 4230}, {BE, 540, HIDE}, {GO, LEFT, 3600}, {BE, 380, WAVE}, {HEEL}, {OFF, 1}},
	// o porco fuça o chão, ela pita, ronda a roda, volta e saúda com a lança
	{{GO, LEFT, 3500}, {BE, 240, ROOT}, {BE, 270, SMOKE}, {GO, -700, 3500}, {BE, 100, ROOT}, {GO, LEFT, 3500}, {FACE, -1}, {BE, 260, WAVE}, {OFF, 1}},
	// chega no redemoinho, toma o chapéu do baixista, dança com ele ao pé do fogo e devolve
	{{GO, 330, 1330}, {BE, 220, SHOW}, {GO, 370, 1310}, {BE, 70, TAKE}, {BE, 90, SHOW}, {GO, 430, 2150}, {BE, 420, SHOW}, {CRACK}, {BE, 60, SHOW}, {GO, 340, 1320}, {BE, 120, SHOW}, {BE, 70, GIVE}, {BE, 90, SHOW}, {OFF, 1}},
};
static struct { int on, kind, wait, heel, gale, again, y; Walk w; } gh;   // y: em cima da casa
static Bag bag;
static int tm;

int legend_here(void)  { return gh.on; }
int legend_stage(void) { return gh.on && gh.kind == SACI; }
int legend_roof(void)  { return gh.on && gh.kind == LOBO; }
int legend_howl(void)  { return gh.on && gh.w.p->op == BE && gh.w.p->b == HOWL ? gh.w.t + 1 : 0; }

int legend_glow(int x) {
	if (!gh.on || gh.kind == LOBO || gh.kind == SACI) return 0;
	int d = x > gh.w.x ? x - gh.w.x : gh.w.x - x;
	return d < 900 ? (900 - d) * (gh.kind == MULA || gh.kind == BOITATA ? 3 : 1) : 0;
}

static void arrive(const SceneState *s) {
	// terreiro ou telhado ocupado, ou é ele no duelo: vem outra, e esse fica para a próxima
	if (outdoors == 1 && pets_stage()) return;
	int k = outdoors == 1 ? SACI : bag_pick(&bag, NLEG, (outdoors != 0) << CURUPIRA | (pets_stage() || s->split) << SACI | (outdoors || pets_roof() || s->boss) << LOBO | (s->boss != 0) << MULA);
	int side = leg[k].side ? leg[k].side : dice(&bag, 2) ? 1 : -1, out = k == SACI ? 1380 * (WIDE ? 27 * view_w / 683 : 20) / 32 + 200 : EDGE + leg[k].w;
	gh.kind = k; gh.on = 1; gh.heel = gh.again = gh.y = 0; gh.gale = 4096; hush = 260;
	gh.w = (Walk) {.p = plays[k], .x = side * (k == LOBO ? 1500 : out), .z = leg[k].z, .dir = -side, .side = side, .pace = 4096, .len = -1};
}

static void step(const SceneState *s, int error) {
	Walk *w = &gh.w;
	const Step *p = w->p;
	int k = gh.kind, last = p[1].op == END;
	if (w->turned > 0) w->turned -= frame_dt;
	if (s->dead && !last) { walk_last(w); p = w->p; last = 1; }
	if (last) legend_hat = 0;
	switch (p->op) {
	case GO: case RUN: case OFF:
		if (w->len < 0) {
			int dir = w->dir, out = k == SACI ? 1380 * (WIDE ? 27 * view_w / 683 : 20) / 32 + 200 : EDGE + leg[k].w;
			if (p->op == OFF) walk_to(w, w->side * p->a * out, w->z); else walk_to(w, w->side * p->a, p->b);
			if (k == SACI) w->turned = 0;            // redemoinho não tem costas
			if (gh.heel) { w->turned = 0; w->dir = dir; }
		}
		if (!walk_on(w, leg[k].speed)) break;
		if (last) { gh.on = 0; gh.wait = 1500 + dice(&bag, 600); }
		else walk_next(w);
		break;
	case BE:
		if (error && !gh.again && w->t > 90 && k != SACI) { gh.again = 1; w->t = 0; }   // errou? A lenda faz tudo outra vez, de gozação
		if ((w->t += frame_dt) >= p->a) { gh.again = 0; walk_next(w); }
		break;
	default:
		if (p->op == HEEL) gh.heel = 1;
		if (p->op == CRACK && boo > 60) fire_crack();
		if (p->op == FACE && w->dir != p->a * w->side) { w->dir = p->a * w->side; w->turned = TURN; }
		walk_next(w);
	}
}

/* ---------------------------------------------------------------- Saci */

static void whirl(int x, int z, int k) {                  // poeira girando, mais larga em cima, e folhas em volta
	int n = WIDE ? 7 : 4, high = 340;
	for (int i = 0; i < n; i++) {
		int u = i * 4096 / n, w = 90 + (u * 170 >> 12);
		billboard(SPR_GLOW, x + (isin(tm * 170 + i * 900) * (10 + i * 3) >> 12), -(u * high >> 12) + 20, z, w * 2, high * 3 / n, rgb_scale(lit(RGB(120, 92, 64), 1500 + light_at(x, z), 900), k), F_ADD, -4);
	}
	n = WIDE ? 14 : 6;
	for (int i = 0; i < n; i++) {
		int a = tm * (120 + i * 7) + i * 4096 / n, up = (tm * 3 + i * high / n) % high, r = 40 + up / 3;
		billboard(SPR_SPARK, x + (icos(a) * r >> 12), -up, z + (isin(a) * r >> 12) / 2, 24, 18, rgb_scale(i % 3 ? RGB(150, 110, 60) : RGB(120, 150, 60), k), F_ADD, isin(a) > 0 ? 2 : -7);
	}
}

static void trickster(const SceneState *s) {
	const Walk *w = &gh.w;
	int go = w->p->op != BE, pose = w->p->b, t = w->t, x = w->x, z = w->z, y = 0, wave = legend_hat ? 3000 : 0;
	gh.gale = clampi(gh.gale + (go ? 260 : -150) * frame_dt, 0, 4096);
	if (!go) {                                             // pula numa perna só, no compasso
		int u = s->playing ? s->beat & 4095 : tm * 100 & 4095;
		y = -(isin(u / 2) * (s->star || s->mult > 3 ? 44 : 26) >> 12);
	}
	if (pose == SHOW && t > 60) wave = 2048 + tug(tm * 45) / 2;
	int yaw = go ? tm * 260 : tug(tm * 14) * 300 >> 12;
	if (gh.gale < 3600) saci(x, y, z, yaw & 4095, wave);
	if (gh.gale) whirl(x, z, gh.gale);
	int fly = go ? 4096 : pose == TAKE ? rise(t, w->p->a * 2, w->p->a) : pose == GIVE ? 4096 - rise(t, w->p->a * 2, w->p->a) : 4096;
	if (!go && pose == TAKE) legend_hat = 1;
	if (legend_hat && !go && pose == GIVE && t > w->p->a - 8) legend_hat = 0;
	if (legend_hat && crown[1].z) {
		P3 c = crown[1];
		int hy = y - 226 - (go ? 60 + (isin(tm * 90) * 24 >> 12) : 0);
		hat_at(1, c.x + ((x - c.x) * fly >> 12), c.y + ((hy - c.y) * fly >> 12) - (isin(fly / 2) * 130 >> 12), c.z + ((z - 20 - c.z) * fly >> 12), fly < 4096 ? fly : go ? isin(tm * 80) / 8 : 0, 4096 - (fly * 1200 >> 12));
	}
}

/* ---------------------------------------------------------------- desenho */

typedef struct { int f, x, y, z, h, tilt, slack; } Look;

static void puff(int x, int y, int z, int t, Rgb c) {     // sai pela venta, cresce e some
	int k = clampi((50 - t) * 80, 0, 4096);
	if (t >= 0 && t < 50) billboard(SPR_GLOW, x, y - t * 2, z, 120 + t * 7, 130 + t * 7, rgb_scale(c, k), F_ADD, -4);
}

static void act(const SceneState *s, Look *o) {
	const Walk *w = &gh.w;
	int k = gh.kind, t = w->t, len = w->p->a, d = w->dir, dance = 0;
	switch (w->p->op == BE ? w->p->b : STAND) {
	case STAND: break;
	case SNORT: {                                          // baixa o pescoço e solta fogo
		int c = t % 100, u = c < 60 ? isin(c * 2048 / 60) : 0;
		o->f = 2; o->tilt = -(u * 130 >> 12);
		puff(w->x + d * (300 + c * 3), -430 + (u * 70 >> 12), w->z, c - 22, RGB(255, 120, 40));
		puff(w->x + d * (300 + c * 3), -430 + (u * 70 >> 12), w->z, c - 34, RGB(200, 70, 20));
		dance = 1;
		break;
	}
	case REAR: o->f = 1; o->tilt = rise(t, len, 34) * (420 + (tug(t * 90) * 40 >> 12)) >> 12; break;
	case GLARE: o->f = tm / 14 & 3; o->y -= rise(t, len, 40) * (70 + (isin(tm * 40) * 26 >> 12)) >> 12; o->tilt = rise(t, len, 40) * 150 >> 12; break;
	case HOWL: {
		int u = rise(t, len, 60);
		o->tilt = u * (360 + (isin(tm * 300) * 14 >> 12)) >> 12;
		break;
	}
	case HIDE: {                                           // atrás da moita: aparece, espia, some
		int u = rise(t % 180, 180, 16);
		o->h = o->h * (2050 + (2046 * u >> 12)) >> 12; o->f = tm / 20 & 3;
		break;
	}
	case WAVE: o->f = tm / 20 % leg[k].frames; dance = 1; o->y -= s->playing ? 0 : isin(tm * 40) > 0 ? isin(tm * 40) * 30 >> 12 : 0; break;
	case ROOT: { int c = t % 44; o->tilt = -(isin(c * 2048 / 44) * 170 >> 12); break; }
	case SMOKE:
		puff(w->x + d * (40 + t % 90), -430, w->z, t % 90, RGB(110, 110, 124));
		break;
	}
	if (dance || s->solo) { o->y -= beat_hop(s, 0, 40); if (s->playing) o->tilt += tug(s->beat / 2) * 50 >> 12; }
}

static void figure(const SceneState *s) {
	const Walk *w = &gh.w;
	int k = gh.kind, op = w->p->op, go = (op == GO || op == OFF) && w->len > 0 && w->turned <= 0, br = clampi(1500 + reveal, 1500, 5200);
	Look o = {.x = w->x, .z = w->z, .h = leg[k].h};
	if (go) {
		Hop hp = hop_at(w->gone, leg[k].hop);              // o quadro só muda no ar
		int d = hp.d * w->pace >> 12;
		walk_at(w, d, &o.x, &o.z);
		o.f = (w->gone + d + leg[k].cycle) % leg[k].cycle * leg[k].frames / leg[k].cycle;
		if (gh.heel) o.f = leg[k].frames - 1 - o.f;        // de costas, o passo corre ao contrário
		o.y = -((hp.up * leg[k].up >> 12) * w->pace >> 12); o.tilt = (hp.rock * leg[k].rock >> 12) * w->pace >> 12; o.slack = hp.slack;
	} else act(s, &o);
	if (boo > 4 && boo < 26) o.y -= isin((boo - 4) * 2048 / 22) * 30 >> 12;
	int up = op == BE && (w->p->b == ROOF || w->p->b == HOWL);
	gh.y = clampi(gh.y + (up ? 16 : -16) * frame_dt, 0, 440);
	if (gh.y) { o.y -= gh.y + (gh.y < 440 ? isin(gh.y * 2048 / 440) * 60 >> 12 : 0); if (gh.y > 200) o.z = 4236; }
	int flip = w->dir < 0, width = walk_turn(w, leg[k].w, &flip), y = o.y + leg[k].base, tilt = flip ? o.tilt : -o.tilt, back = !go && o.tilt > 200 ? -width / 4 * (flip ? -1 : 1) : 0;   // empina sobre as patas de trás
	billboard(SPR_GLOW, o.x, y + o.h / 4, o.z + 60, leg[k].w * 2, o.h * 3 / 2, rgb_scale(tint, br / 3), F_ADD, 1);   // clarão por trás, para a silhueta se destacar do breu
	puppet_board(leg[k].spr + o.f, o.x + back, y, o.z, -back, 0, width, o.h, rgb_scale(RGB(134, 130, 128), br), flip ? F_FLIP : 0, 0, tilt);
	for (int i = -1; i < 2; i += 2) wire(o.x + i * width * 3 / 10, y - o.h * 3 / 5 + (tilt * i * width / 2200), o.z, o.slack);
}

void legends_reset(void) {
	gh.on = legend_hat = 0;
	gh.wait = 200;
	bag = (Bag) {rnd(), 0, -1};
}

void legends_draw(const SceneState *s, int error) {
	int want = s->star || s->solo || s->haunt || (s->mult >= 4 && s->playing);
	tm += frame_dt;
	if (!gh.on) {
		gh.wait -= frame_dt * (s->star || s->solo ? 2 : 1);   // fogo azul e solo chamam
		if (!want || gh.wait > 0 || s->dead || hush) return;
		arrive(s);
	}
	step(s, error);
	if (!gh.on) return;
	if (gh.kind == SACI) trickster(s); else figure(s);
}
