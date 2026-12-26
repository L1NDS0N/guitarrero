#include "gpu.c"
#include "scene_int.h"
#include "assets_gen.h"
// Três ganchos na cena, sem mudar src/scene.c: a vez de cada pessoa (pose chama pets_omen com ela em i; fora dali vale o i de baixo),
// a volta à câmera, que acaba o desenho dela, e o começo do Saci.
enum { i = -1 };
static void cue(int who), leave(const MATRIX *m);
#define pets_omen() (cue(i), (pets_omen)())
#define gte_SetRotMatrix(m) (leave(m), (gte_SetRotMatrix)(m))
#define saci saci_body
#include "../../src/scene.c"
#undef saci
#undef gte_SetRotMatrix
#undef pets_omen

uint32_t pak[TEXPAK_BYTES / 4];
void *memset(void *d, int c, unsigned long n) { uint8_t *p = d; while (n--) *p++ = c; return d; }
void *memcpy(void *d, const void *s, unsigned long n) { uint8_t *p = d; const uint8_t *q = s; while (n--) *p++ = *q++; return d; }

/* ---------------------------------------------------------------- quem é quem na tela */

// A turma vai de 0 a 7, na ordem de band[]; depois os bichos e as lendas, nesta ordem. Os nomes estão em shared/quintal.json, na mesma ordem.
static const struct { int16_t spr, n; } kin[] = {
	{SPR_JUMENTO0, 10}, {SPR_PREA0, 6}, {SPR_BODE0, 8}, {SPR_CORAL0, 4}, {SPR_GUINE0, 8}, {SPR_TATU0, 8}, {SPR_CALANGO0, 8}, {SPR_CORRECAMPO0, 4}, {SPR_SAPO0, 3},
	{SPR_PAPAGAIO0, 10}, {SPR_RIBACA0, 10}, {SPR_CORUJA0, 12}, {SPR_MULA0, 4}, {SPR_BOITATA0, 4}, {SPR_LOBO0, 6}, {SPR_CURUPIRA0, 4}, {SPR_CAIPORA0, 4}};
#define NBAND 8
#define SACI  (NBAND + (int) (sizeof(kin) / sizeof(kin[0])))
#define NWHO  (SACI + 1)
#define SAIL  5530                         // a câmera chega perto: 1,35x
static int8_t of[SPR_COUNT], own[MAXP];    // de quem é cada desenho; de quem é cada figura deste quadro
static int cur = -1, from;                 // quem está sendo desenhado, e desde qual figura
static int seen = -1, want, lum;           // de quem é a silhueta acesa, se é para ficar, e quanto
static struct { int who, t, near, fx, fy; } hit = {-1};      // quem foi cutucado e há quanto tempo; near: 0 a câmera fica, 1 chega perto sem sair do lugar, 2 põe a pessoa no meio
static int zoom = 4096, eye_x, eye_y;      // a lente, em volta de um ponto da tela: assim nunca mostra o que não foi desenhado
static int edge[NWHO][4];                  // caixa de cada um, em 1/SUB de ponto, sem a lente
static float spot[NWHO][4];                 // a mesma, como se vê, em pontos: x, y, largura e altura; largura 0 = não está na tela
static SceneState busy;
static const SceneState *calm;

static int hit_len(int who) {
	static const uint8_t gest[] = {T_CHAMA, T_PEDRA, T_PULO, T_FOLE, T_SIM, T_ABRE};
	return who < 0 ? 0 : who < 6 ? tic_len[gest[who]] : who < NBAND ? act_len[RODOPIO] : 160;
}
// Cada um do seu jeito, com os gestos que a banda já tem; enquanto dura, a pessoa toca de verdade
static void cue(int who) {
	if (who < 0) return;
	cur = who; from = np; calm = S;
	if (who != hit.who) return;
	int t = hit.t, sing = 1700 + tug(S->beat * 2);
	busy = *S; busy.playing = 1; S = &busy;
	switch (who) {
	case 0: tic_pose(T_CHAMA, t, 1); P.mouth = sing; break;
	case 1: tic_pose(T_PEDRA, t, -1); break;
	case 2: tic_pose(T_PULO, t, 1); break;
	case 3: tic_pose(T_FOLE, t, -1); break;
	case 4: tic_pose(T_SIM, t, 1); break;
	case 5: tic_pose(T_ABRE, t, -1); P.mouth = sing; break;
	default: { int k = act.kind, at = act.t; act.kind = RODOPIO; act.t = t; act_pose(who); act.kind = k; act.t = at; }   // a vó rodopia, o menino pula
	}
}
static void leave(const MATRIX *m) {
	if (cur < 0 || m != &cam) return;
	for (; from < np; from++) own[from] = cur;
	if (cur < NBAND) S = calm;
	cur = -1;
}
void saci(int x, int y, int z, int yaw, int wave) { cur = SACI; from = np; saci_body(x, y, z, yaw, wave); }

static int body(int p) { return pr[p].kind && !(pr[p].flags & (F_ADD | F_HALF)); }      // cordas e clarões não contam
static void sight(void) {
	int hop = hit.who >= NBAND ? isin(hit.t % 40 * 2048 / 40) : 0;   // bicho e lenda: a corda puxa, e eles pulam
	for (int w = 0; w < NWHO; w++) { edge[w][0] = edge[w][1] = 1 << 20; edge[w][2] = edge[w][3] = -(1 << 20); }
	for (int k = 0; k < 2; k++) for (int p = 0; p < np; p++) {
		if (!body(p)) continue;
		Prim *q = &pr[p];
		if (!k && own[p] < 0 && q->kind == 2) own[p] = of[q->id];
		int w = own[p], *e = edge[w];
		if (w < 0) continue;
		if (k && w != hit.who) continue;
		if (k) for (int j = 0; j < 4; j++) q->y[j] -= (e[3] - e[1]) * hop >> 15;
		else for (int j = 0; j < 4; j++) {
			if (q->x[j] < e[0]) e[0] = q->x[j]; if (q->x[j] > e[2]) e[2] = q->x[j];
			if (q->y[j] < e[1]) e[1] = q->y[j]; if (q->y[j] > e[3]) e[3] = q->y[j];
		}
	}
	for (int w = 0; w < NWHO; w++) {
		int *e = edge[w];
		int see = e[2] > 0 && e[0] < FW * SUB && e[3] > 0;
		spot[w][0] = ((e[0] - eye_x) * (zoom / 4096.f) + eye_x) / SUB; spot[w][1] = ((e[1] - eye_y) * (zoom / 4096.f) + eye_y) / SUB;
		spot[w][2] = see ? (e[2] - e[0]) * (zoom / 4096.f) / SUB : 0; spot[w][3] = see ? (e[3] - e[1]) * (zoom / 4096.f) / SUB : 0;
	}
}
// A silhueta acesa: um fio de luz em volta, e a pessoa mais clara
static void shine(void) {
	static const int8_t d[4][2] = {{-1, -1}, {1, -1}, {-1, 1}, {1, 1}};
	int last = np, back = 0, z, n, w = clampi((edge[seen][3] - edge[seen][1]) / 90, 4, 10);          // mais fino em quem está longe
	for (z = OTN - 1; z >= 0 && !back; z--) for (n = ot[z]; n >= 0; n = pr[n].next) if (own[n] == seen && body(n)) back = z;
	if (!back) return;
	for (int p = 0; p < last; p++) {
		if (own[p] != seen || !body(p)) continue;
		int flat = pr[p].kind == 1 || pr[p].id == SPR_CLOTH || pr[p].id == SPR_LEATHER;
		for (int k = 0; k < 4 && np < MAXP; k++) {
			Prim *q = add(back); int next = q->next;
			*q = pr[p]; q->next = next; q->flags &= ~128;
			if (flat) q->kind = 1;
			for (int j = 0; j < 4; j++) { q->x[j] += d[k][0] * w * 3 / 2; q->y[j] += d[k][1] * w; q->c[j] = rgb_scale(RGB(255, 206, 120), lum); }
		}
		for (int j = 0; j < 4; j++) {
			Rgb *c = &pr[p].c[j];
			*c = RGB(clampi(c->r + ((c->r / 2 + 34) * lum >> 12), 0, 255), clampi(c->g + ((c->g / 2 + 28) * lum >> 12), 0, 255), clampi(c->b + ((c->b / 2 + 20) * lum >> 12), 0, 255));
		}
	}
}
static int inside(const Prim *q, int x, int y) {
	static const uint8_t t[2][3] = {{0, 1, 2}, {1, 3, 2}};
	for (int k = 0; k < 2; k++) {
		int neg = 0, pos = 0;
		for (int j = 0; j < 3; j++) {
			int a = t[k][j], b = t[k][(j + 1) % 3], v = (q->x[b] - q->x[a]) * (y - q->y[a]) - (q->y[b] - q->y[a]) * (x - q->x[a]);
			neg |= v < 0; pos |= v > 0;
		}
		if (neg != pos) return 1;
	}
	return 0;
}

/* ---------------------------------------------------------------- o que a web e o Android chamam */

void *pak_at(void) { return pak; }
void *out_at(void) { return out; }
void *vtx_at(void) { return vtx; }
void *rect_at(void) { return rect; }
void *box_at(void) { return spot; }
// Quem está neste ponto da tela, em pontos: o da frente; por perto, o menor; -1 = ninguém
int who_at(int x, int y) {
	int who = -1, best = 1 << 30;
	if (!np) return -1;                        // ainda não houve quadro
	x = eye_x + (x * SUB - eye_x) * 4096 / zoom; y = eye_y + (y * SUB - eye_y) * 4096 / zoom;
	for (int z = OTN - 1; z >= 0; z--) for (int p = ot[z]; p >= 0; p = pr[p].next) if (own[p] >= 0 && body(p) && inside(&pr[p], x, y)) who = own[p];
	if (who < 0) for (int w = 0; w < NWHO; w++) {
		int *e = edge[w], size = (e[2] - e[0]) * (e[3] - e[1]) / SUB;
		if (spot[w][2] > 0 && x > e[0] - PX(7) && x < e[2] + PX(7) && y > e[1] - PX(7) && y < e[3] + PX(7) && size < best) { best = size; who = w; }
	}
	return who;
}
void glow(int who) { want = who >= 0; if (want && who != seen) { seen = who; lum = 0; } }      // -1 apaga, devagar
void poke(int who, int near) {
	if (who < 0 || who >= NWHO || !spot[who][2]) return;
	int *e = edge[who], x = clampi((e[0] + e[2]) / 2, 0, FW * SUB), y = clampi((e[1] + e[3]) / 2, 0, PX(FH));
	if (near == 2) {                           // o ponto fixo que leva a pessoa para o meio da tela, se couber
		x = clampi((x * (SAIL / 8) - FW * SUB / 2 * 512) / (SAIL / 8 - 512), 0, FW * SUB);
		y = clampi((y * (SAIL / 8) - PX(FH) / 2 * 512) / (SAIL / 8 - 512), 0, PX(FH));
	}
	hit.who = who; hit.t = 0; hit.near = near; hit.fx = x; hit.fy = y;
	if (zoom < 4200) { eye_x = x; eye_y = y; }
}

// Uma vez por quadro. flags: 1 star, 2 susto, 4 tocando, 8 fim, 16 solo, 32 canto, 64 lendas (o menu); lamp: clarão no horizonte, 0xRRGGBB
void width(int w) { view_w = w < 683 ? 683 : w > 1000 ? 1000 : w; }          // antes de init; sem isso, 16:9
void init(void) {
	gfx_upload_pak(pak); scene_reset(0);
	for (int n = 0; n < SPR_COUNT; n++) of[n] = -1;
	for (int k = 0; k < SACI - NBAND; k++) for (int n = 0; n < kin[k].n; n++) of[kin[k].spr + n] = NBAND + k;
}
void draw(int dt, int mult, int beat, int f, int lamp) {
	SceneState s = {.mult = mult, .beat = beat, .star = f & 1, .scared = f >> 1 & 1, .playing = f >> 2 & 1, .dead = f >> 3 & 1, .solo = f >> 4 & 1, .sing = f >> 5 & 1, .haunt = f >> 6 & 1, .lamp = RGB(lamp >> 16 & 255, lamp >> 8 & 255, lamp & 255)};
	int menu = s.haunt && !s.dead;
	if (!menu) { seen = hit.who = -1; want = lum = 0; zoom = 4096; }   // só no menu; na partida, nada disto existe
	frame_dt = dt;
	if (hit.who >= 0 && (hit.t += dt) >= hit_len(hit.who)) hit.who = -1;
	__builtin_memset(own, -1, sizeof(own));
	gfx_begin();
	scene_draw(&s);
	if (menu) {
		int in = hit.who >= 0 && hit.near && hit.t < hit_len(hit.who) - 20;
		zoom = ease(zoom, in ? SAIL : 4096, 4);
		if (in) { eye_x = ease(eye_x, hit.fx, 4); eye_y = ease(eye_y, hit.fy, 4); }
		sight();
		lum = ease(lum, want ? 4096 : 0, 2);
		if (lum && seen >= 0) shine();
	}
	lens_k = zoom / 4096.f; lens_x = zoom == 4096 ? 0 : eye_x / (float) SUB; lens_y = zoom == 4096 ? 0 : eye_y / (float) SUB;
}
int list(void) { return gfx_list(); }      // figuras do quadro, para o WebGL
void paint(void) { gfx_end(); }           // ou o quadro pintado, em out
