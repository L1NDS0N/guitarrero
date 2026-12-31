#include "gpu.c"
#include "scene_int.h"
#include "assets_gen.h"
// Ganchos na cena, sem mudar src/scene.c: a vez de cada pessoa (pose chama pets_omen com ela em i; fora dali vale o i de baixo),
// a volta à câmera, que acaba o desenho dela, e o começo do Saci. Para a troca de lugar: o microfone, que não anda com o cantor,
// os chapéus que o bode e o Saci tiram, e o uivo, que não tira ninguém do duo do instrumento. mic(void) é a função e mic() é a chamada: MIC_void e MIC_ separam as duas.
enum { i = -1 };
static void cue(int who), leave(const MATRIX *m);
#define pets_omen() (cue(i), omen())
#define gte_SetRotMatrix(m) (leave(m), (gte_SetRotMatrix)(m))
#define saci saci_body
static void stand(void);
static int tugged(void), omen(void), howled(void);
#define MIC_void mic_body(void)
#define MIC_     stand()
#define mic(x) MIC_##x
#define pets_tug() tugged()
#define hat_at hat_at_body
#define legend_howl() howled()
// O lugar em volta (issue 31): na Feira, o céu, o chão, as plantas, os olhos no breu e a lenha dão a vez a feira.c; na Encruzilhada, o céu, o chão e as plantas, a encruzilhada.c.
static int fair_sky(int hor), fair_ground(void), fair_yard(void), fair_eyes(void), fair_fire(void);
static void dye(void), campfire(void);     // a cor que as luas dão à fogueira (issue 164): dye tinge a luz antes de tudo, campfire faz a chama
#define sky(x)      SKY_##x)
#define SKY_int     sky_body(int
#define SKY_hor     dye(); if (!fair_sky(hor)) sky_body(hor
#define ground(x)   GROUND_##x
#define GROUND_void ground_body(void)
#define GROUND_     if (!fair_ground()) ground_body()
#define yard(x)     YARD_##x
#define YARD_void   yard_body(void)
#define YARD_       if (!fair_yard()) yard_body()
#define eyes(x)     EYES_##x
#define EYES_void   eyes_body(void)
#define EYES_       if (!fair_eyes()) eyes_body()
#define bonfire(x)  BONFIRE_##x
#define BONFIRE_void bonfire_body(void)
#define BONFIRE_    campfire()
// A roda de conversa (issue 251): quem está em cada lugar é uma pessoa, e não a turma. A_int é a função, e as chamadas passam por show_actor
static int circle;
static void show_actor(const void *a, int who);
#define actor(a, b) ACT(a, A_##b)
#define ACT(...)    ACT_2(__VA_ARGS__)
#define ACT_2(a, n, b) ACT_##n(a, b)
#define ACT_1(a, b) actor_body(a, b)
#define ACT_0(a, b) show_actor(a, b)
#define A_int 1, int
#define A_i   0, i
#define A_3   0, 3
#define legends_draw(s, e) if (!circle) (legends_draw)(s, e)
#define pets_draw(s) if (!circle) (pets_draw)(s)
// O compasso da mão da zabumba e do fole (numeros.c). ROLL_int é a função; ROLL_ph, a chamada
static int roll(int ph), squeeze(int ph);
#define zabumba(a, b, c, d, e, f) zabumba(a, b, c, ROLL_##d, e, f)
#define ROLL_int int
#define ROLL_ph  roll(ph)
#define sanfona(a, b, c, d, e, f) sanfona(a, b, c, SQUEEZE_##d, e, f)
#define SQUEEZE_int int
#define SQUEEZE_ph  squeeze(ph)
#define rect_f if (!outdoors) (rect_f)     // as pedras em volta da lenha
#include "../../src/scene.c"
#undef rect_f
#undef zabumba
#undef sanfona
#undef actor
#undef legends_draw
#undef pets_draw
#undef sky
#undef ground
#undef yard
#undef eyes
#undef bonfire
#undef legend_howl
#undef hat_at
#undef pets_tug
#undef mic
#undef saci
#undef gte_SetRotMatrix
#undef pets_omen

uint32_t pak[TEXPAK_BYTES / 4];
void *memset(void *d, int c, unsigned long n) { uint8_t *p = d; while (n--) *p++ = c; return d; }
void *memcpy(void *d, const void *s, unsigned long n) { uint8_t *p = d; const uint8_t *q = s; while (n--) *p++ = *q++; return d; }

#include "feira.c"
#include "encruzilhada.c"

/* ---------------------------------------------------------------- a cor da fogueira */

// 1 laranja, 2 verde, 3 azul, 4 roxo, os mesmos números de moons.js. O azul é o da garrafa e já vem de scene.c; aqui só cresce, para ficar entre o verde e o roxo.
static const struct { uint8_t light[3], flame[3]; int16_t grow; } fuel[5] = {      // a luz em volta; o que multiplica o desenho da chama (128 = igual); o quanto ela cresce
	{{0}, {128, 128, 128}, 0}, {{255, 112, 26}, {150, 62, 14}, 900}, {{70, 240, 76}, {14, 220, 40}, 1500}, {{0}, {128, 128, 128}, 1200}, {{176, 84, 255}, {190, 26, 190}, 2300}};
static int burn, kind, heat, swell;        // a cor pedida; a que aparece; quanto dela já pegou, 0..4096; e quanto a chama cresceu
static void dye(void) {
	if (burn && burn != kind) { int calm = boo; if (burn > kind) fire_crack(); if (burn == 1) boo = calm; kind = burn; heat /= 4; }      // fogo mais forte: a lenha estala; no laranja, sem assustar a turma
	int on = burn && !S->dead;
	heat = ease(heat, on ? 4096 : 0, 3); swell = ease(swell, on ? fuel[burn].grow : 0, 3);
	if (!heat) kind = 0;
	if (!fuel[kind].light[0]) return;
	tint = RGB(blend(tint.r, fuel[kind].light[0], heat), blend(tint.g, fuel[kind].light[1], heat), blend(tint.b, fuel[kind].light[2], heat));
}
static void campfire(void) {
	int from = np, lv = fire_lvl;
	fire_lvl += swell;
	if (!fair_fire()) bonfire_body();
	fire_lvl = lv;
	for (int i = from; i < np; i++) {
		int id = pr[i].kind == 2 ? pr[i].id : -1, flame = id >= SPR_BONFIRE0 && id < SPR_BONFIRE_SP0 + 6;
		if (!flame && (id != SPR_GLOW || !(kind == 2 || kind == 4))) continue;
		for (int j = 0; j < 4; j++) {                      // no verde e no roxo o clarão baixa, para a chama não sumir dentro dele
			Rgb *c = &pr[i].c[j]; static const uint8_t halo[3] = {76, 76, 76}; const uint8_t *d = flame ? fuel[kind].flame : halo;
			*c = RGB(c8(c->r * blend(128, d[0], heat) >> 7), c8(c->g * blend(128, d[1], heat) >> 7), c8(c->b * blend(128, d[2], heat) >> 7));
		}
	}
}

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
static int shot = 4096, look;              // na partida, o quanto a câmera chega perto (closeup), 4096 = parada; e de quê (gaze): 0 quem está no microfone, 1 a fogueira
static int edge[NWHO][4];                  // caixa de cada um, em 1/SUB de ponto, sem a lente
static float spot[NWHO][4];                 // a mesma, como se vê, em pontos: x, y, largura e altura; largura 0 = não está na tela
static SceneState busy;
static const SceneState *calm;

/* ---------------------------------------------------------------- quem toca vai para o microfone */

// Uma formação: quem está no microfone (front, 0 = o cantor), que troca de lugar com ele; ou, na sala de duas pessoas, o duo:
// o músico daqui de um lado da esteira e o da outra pessoa (mate) do outro, e quem saiu da frente fica no lugar deixado pelos dois.
#define STROLL 192                         // quadros da troca: 8 pulinhos
typedef struct { int8_t front, mate, duel, second; } Cast;     // mate -1: sem duo; second: a outra pessoa é a primeira da sala, e a cor dela vem antes
typedef struct { int x, z, yaw; } Spot;
static const Cast alone = {0, -1};
static Cast was = {0, -1}, now = {0, -1}, want_at = {0, -1};   // a formação de antes, a de agora e a pedida
static int way;                            // há quantos quadros começou a troca
static int same(Cast a, Cast b) { return a.front == b.front && a.mate == b.mate && a.duel == b.duel; }
static int home(int i) { return band[i].x + (i > 1 ? 0 : band[i].x < 0 ? -95 : 110); }      // com a sobra que a tela larga dá aos dois da frente
static Spot at_home(int i) { return (Spot) {home(i), band[i].z, band[i].yaw}; }
static Spot duo_spot(Cast c, int k) { return (Spot) {k ? 455 : -430, 1070, (k ? 1 : -1) * (c.duel ? 430 : 230)}; }      // no duelo, os dois se encaram
static Spot spot_of(int i, Cast c) {
	if (c.mate < 0) return at_home(i == c.front ? 0 : i ? i : c.front);
	if (i == c.front || i == c.mate) return duo_spot(c, i == c.mate);
	if (i > 1) return at_home(i);
	int left[2] = {c.front, c.mate}, other = 1 - i, k = left[0] < 2;       // o primeiro lugar vago lá atrás; o segundo é do outro que saiu da frente
	if (!k && left[1] > 1 && i > other) k = 1;
	return at_home(left[k]);
}
static int moved(int i) { return i < NBAND && (spot_of(i, was).z != band[i].z || spot_of(i, now).z != band[i].z); }
static int whose(int i) { return now.mate < 0 || i < 0 ? -1 : i == now.front ? 0 : i == now.mate ? 1 : -1; }      // de quem é este músico: 0 daqui, 1 da outra pessoa
static int jam;                       // solo com outra formação: a cena de src/scene.c é só do cantor sozinho na frente; nas outras, quem está no microfone pende
static int singer(void) { return now.mate == 5 ? 5 : now.front; }      // canta quem está no microfone; no duo, a cantora, se houver
static int along(int from, int to, int k) { return from + ((to - from) * k >> 12); }
static void swap(int who) {
	Spot h = at_home(who), a = spot_of(who, was), b = spot_of(who, now);
	int n = clampi(way * 4096 / STROLL, 0, 4096), k = 4096;
	if (!moved(who)) return;
	if ((a.x != b.x || a.z != b.z) && n < 4096) {
		Hop h = hop_at(n, 512);
		k = clampi(n + h.d, 0, 4096);
		skip(n >> 9, h, 34);
		int side = isin(k / 2) * (b.z > 1100 ? -170 : 170) >> 12;       // um passa por dentro, o outro por fora
		P.x += side; P.z -= side;
	}
	P.x += along(a.x, b.x, k) - h.x;
	P.z += along(a.z, b.z, k) - h.z;
	P.yaw += along(a.yaw, b.yaw, k) - h.yaw;
	if (b.x < 0 != h.x < 0) P.look = -P.look;              // o colega agora está do outro lado
	int lead = singer();
	if (who && who != lead) return;
	int mic = who ? 0 : lead;                              // canta e pende no solo quem está no microfone
	if (voiced() && S->playing) P.mouth = sings(mic) ? gape(mic, 1700 + tug((S->beat + who * 512) * 2)) : 0;
	if (jam && who == lead) { P.nod -= 420; P.z += 60; P.dip += 8; }
	if (!who && now.mate < 0 && now.front == 3) {          // o bode agora puxa o cantor, que não larga o chapéu
		int t = (pets_tug)();
		P.dip += 58 * t >> 12; P.look += 640 * t >> 12; P.nod += 260 * t >> 12;
	}
}
static int held(int i) { return i == now.front || i == now.mate; }
static int tugged(void) { return cur == 3 && held(3) ? 0 : (pets_tug)(); }
static int omen(void) { return whose(cur) < 0 ? (pets_omen)() : 0; }
static int howled(void) { return whose(cur) < 0 ? (legend_howl)() : 0; }
// Quem está no microfone ou no duo não perde o chapéu: passaria a visita inteira com a mão na cabeça, sem tocar
void hat_at(int i, int x, int y, int z, int tilt, int size) {
	if (!held(i)) hat_at_body(i, x, y, z, tilt, size); else if (i == 3) pets_hat = 0; else legend_hat = 0;
}
// Conversa de quem foi para a frente (ou voltou de lá): a que corre acaba já, e as próximas ficam para depois
static int talks(int kind) { return kind == PROSA_FOLE || (kind == APONTA && act.pair & 1) ? 1 << 5 | 1 << 3 : kind == PROSA_COCO || kind == APONTA ? 1 << 4 | 1 << 2 : 0; }
static int sips(int kind) { return kind == GOLE_BAIXO ? 1 << 1 : kind == GOLE_GUITARRA ? 1 : kind == BRINDE ? 1 << 5 | 1 << 4 : 0; }
static void swap_step(void) {
	if (way >= STROLL) was = now;
	if (same(was, now) && !same(want_at, now)) { now = want_at; way = 0; }
	if (way < STROLL) way += frame_dt;
	if (same(was, alone) && same(now, alone)) return;
	int away = 0, both = now.mate < 0 ? 0 : 1 << now.front | 1 << now.mate;
	for (int i = 1; i < NBAND; i++) away |= moved(i) << i;
	if (held(3)) pets_hat = 0; if (held(1)) legend_hat = 0;
	// O duo não para de tocar para beber nem para gesto: o que ele faz é o que a pessoa toca
	for (int j = 0; j < 2; j++) if (tic[j].kind >= 0 && whose(tic[j].who) >= 0) tic[j].kind = -1;
#define BUSY(kind) (talks(kind) & away || sips(kind) & both)
	if (act.kind >= 0 && BUSY(act.kind) && act.t < act_len[act.kind] - 110) act.t = act_len[act.kind] - clampi(act.t, 0, 110);
	while (act.kind < 0 && BUSY(act.next)) { act.next = (act.next + 1) % NACT; act.pair += !act.next; }
}
static void stand(void) { if (circle) return; if (same(was, alone) && same(now, alone)) mic_body(); }
static void lone_mic(void) {                   // na troca o pedestal fica onde está, na altura de quem chega
	if (circle) return;
	if (same(was, alone) && same(now, alone)) return;
	DVECTOR o;
	int who = singer();
	Spot m = now.mate < 0 ? at_home(0) : duo_spot(now, who == now.mate);
	__builtin_memset(&P, 0, sizeof(P));
	A.x = m.x; A.y = 0; A.z = m.z; A.sn = isin(m.yaw); A.cs = icos(m.yaw);
	A.s = along(band[was.front].scale, band[who].scale, clampi(way * 4096 / STROLL, 0, 4096));
	A.d = depth(project(A.x, -200, A.z, &o)); A.k = S->dead ? 700 : 1500 + light_at(A.x, A.z) + fire_lvl / 4; A.side = m.x < 0 ? -1100 : 1100;
	actor_matrix();
	mic_body();
	gte_matrix(&cam);
}
static const uint8_t who_of[] = {0, 1, 2, 3, 5};   // de guitarra, baixo, bateria, teclado e voz, na ordem de PARTS, para a turma
// at_once: já no lugar, sem os pulinhos
void lead(int part, int at_once) {
	if (part < 0 || part > 4) return;
	want_at = (Cast) {who_of[part], -1};
	if (at_once) { was = now = want_at; way = STROLL; }
}

// A câmera da partida: quem chama diz quanto, a cada quadro, e a lente chega lá macia. O ponto que não anda é o rosto de quem está no microfone, na altura do horizonte, ou a fogueira.
void closeup(int k) { shot = clampi(k, 4096, SAIL); }
void gaze(int k) { look = k == 1; }
static void track(void) {
	int far = zoom < 4200;
	zoom = ease(zoom, now.mate < 0 && !S->dead ? shot : 4096, 4);      // com dois músicos em volta da esteira, chegar perto de um tira o outro da tela
	if (zoom == 4096) return;
	Spot m = at_home(0);
	DVECTOR o;
	if (look) project(0, -150 - (outdoors == 1 ? FAIR_RIM : 0), FIRE_Z, &o); else project(m.x, -330, m.z, &o);
	int x = o.vx + OX * SUB, y = o.vy;
	eye_x = far ? x : ease(eye_x, x, 4); eye_y = far ? y : ease(eye_y, y, 4);      // de um plano direto para o outro, o olhar anda sem salto
}

/* ---------------------------------------------------------------- sala de duas pessoas: cada uma com o seu músico */

enum { ERROU = 1, FOGO = 2, CAIU = 4, FIRME = 8, SUSTO = 16 };
static struct { int bits, err, hit, blue, fall; } soul[2];     // o que a pessoa está fazendo, e quanto disso já se vê, 0..4096
static struct { int t, power; } bolt[2] = {{-1}, {-1}};        // o feitiço que saiu de cada um; -1 = nenhum
#define FLY 52                             // quadros do feitiço no ar
#define BANG 24                            // e do estouro na chegada
static float tag[2][2];                    // onde pendurar o nome de cada um, em pontos
static const Rgb hue[2] = {{70, 190, 215}, {240, 130, 60}};    // a cor da primeira pessoa da sala e a da segunda; as mesmas em DUO
static Rgb ember_tint;
static int ember_fall;

// mine, other: o instrumento de cada um. seat: 0 = sou a primeira pessoa da sala. Já no lugar: a cortina ainda está fechada.
// Com o mesmo instrumento, a segunda pessoa fica com o baixista (no baixo, com o violeiro), e as duas telas mostram o mesmo par.
void pair(int mine, int other, int seat, int duel) {
	if (mine < 0 || mine > 4 || other < 0 || other > 4) return;
	int a = who_of[mine], b = who_of[other];
	if (a == b) { if (seat) a = a == 1 ? 0 : 1; else b = b == 1 ? 0 : 1; }
	Cast c = {a, b, duel != 0, seat != 0};
	if (same(now, c) && same(was, c) && now.second == c.second) return;
	want_at = was = now = c; way = STROLL;
	__builtin_memset(soul, 0, sizeof(soul)); bolt[0].t = bolt[1].t = -1;
}
void mood(int k, int bits) { soul[k & 1].bits = bits; }
void cast(int k, int power) { if (now.mate >= 0) { bolt[k & 1].t = 0; bolt[k & 1].power = power; } }
void *tag_at(void) { return tag; }

static void duo_step(int menu) {
	if (menu) soul[0].bits = soul[1].bits = 0;
	for (int k = 0; k < 2; k++) {
		int b = soul[k].bits;
		if (bolt[k].t >= 0 && (bolt[k].t += frame_dt) >= FLY + BANG) bolt[k].t = -1;
		int struck = bolt[1 - k].t >= FLY;                 // o feitiço chegou nele
		soul[k].err = ease(soul[k].err, b & ERROU || struck ? 4096 : 0, 2);
		soul[k].hit = b & FIRME ? 4096 : ease(soul[k].hit, 0, 3);
		soul[k].blue = ease(soul[k].blue, b & FOGO ? 4096 : 0, 3);
		soul[k].fall = ease(soul[k].fall, b & CAIU ? 4096 : 0, 4);
	}
}
// O músico faz o que a pessoa faz: firme no acerto, larga as cordas no erro, azul no Fogo Assombrado dela, no chão quando ela cai
static void live(int k) {
	int b = soul[k].bits, err = soul[k].err, hit = soul[k].hit;
	busy = *S; busy.scared = b >> 4 & 1; S = &busy;
	if (b & (ERROU | CAIU)) { busy.playing = 0; P.mouth = 0; }
	P.dip += (hit * 12 >> 12) + (err * 10 >> 12); P.nod -= (hit * 200 >> 12) + (err * 460 >> 12);
	if (err > 700) {
		P.look += (tug(tm * 60) * 300 >> 12) * err >> 12;
		P.arm = P.both = 4096; P.el = (P3) {-126, -286, -24}; P.hl = (P3) {-182, -372, -50};
	}
	tint = RGB(along(tint.r, 150, soul[k].blue), along(tint.g, 215, soul[k].blue), along(tint.b, 255, soul[k].blue));
	if (soul[k].fall > fall) fall = soul[k].fall;
}
static void orb(int x, int y, int z, int w, Rgb c) { billboard(SPR_GLOW, x, y + w / 2, z, w, w, c, F_ADD, -6); }
static void duo_draw(void) {
	if (now.mate < 0) { tag[0][0] = tag[1][0] = 0; return; }
	for (int k = 0; k < 2; k++) {
		Spot m = duo_spot(now, k);
		DVECTOR q[4], o;
		Rgb c = hue[k ^ now.second];
		int blue = soul[k].blue, near = 1;
		for (int j = 0; j < 4; j++) near &= project(m.x + (j & 1 ? 250 : -250), 0, m.z + (j & 2 ? -150 : 190), &q[j]) > NEAR;
		if (near) spr_quad(Z_GROUND - 2, SPR_GLOW, q, rgb_scale(RGB(along(c.r, 40, blue), along(c.g, 120, blue), along(c.b, 255, blue)), 1500 + blue / 2), F_ADD);      // cada um na sua luz
		if (blue) {                                         // o clarão azul por trás dele, tremendo como fogo
			int w = 620 + (isin(tm * 170 + k * 999) * 30 >> 12);
			billboard(SPR_GLOW, m.x, 40, m.z + 60, w, w * 6 / 5, rgb_scale(RGB(26, 84, 150), blue), F_ADD, 6);
			for (int i = 0; i < 5; i++) {
				int t = (tm * 3 + i * 53 + k * 29) % 256;
				billboard(SPR_SPARK, m.x + (isin(i * 1700 + tm * 12) * 130 >> 12), -60 - t * 2, m.z - 40, 22, 22, rgb_scale(RGB(90, 190, 255), blue * (256 - t) >> 8), F_ADD, -6);
			}
		}
		project(m.x, -(band[k ? now.mate : now.front].scale * 432 >> 12), m.z, &o);
		tag[k][0] = o.vx / (float) SUB + OX; tag[k][1] = o.vy / (float) SUB;
	}
	for (int k = 0; k < 2; k++) {
		int t = bolt[k].t;
		if (t < 0) continue;
		Spot a = duo_spot(now, k), b = duo_spot(now, 1 - k);
		int n = clampi(t * 4096 / FLY, 0, 4096), out = clampi((FLY + BANG - t) * 4096 / BANG, 0, 4096);
		for (int i = 0; i < 26; i++) {                      // o rastro, que afina e some atrás da cabeça do feitiço
			int u = n - i * 90;
			if (u < 0) break;
			int x = along(a.x, b.x, u), y = -230 - (isin(u / 2) * 300 >> 12), f = (26 - i) * out / 26;
			orb(x, y, a.z, 60 + (26 - i) * 5, rgb_scale(RGB(96, 44, 170), f));
			if (i % 3 == 0) billboard(SPR_SPARK, x + (isin(i * 1500 + tm * 90) * 26 >> 12), y + (icos(i * 1500 + tm * 90) * 26 >> 12), a.z, 24, 24, rgb_scale(RGB(220, 190, 255), f), F_ADD, -7);
		}
		int x = along(a.x, b.x, n), y = -230 - (isin(n / 2) * 300 >> 12);
		if (t < FLY) {
			orb(x, y, a.z, 260, RGB(110, 60, 190));
			if (bolt[k].power == 2) puppet_board(SPR_LOBO0 + (tm / 5) % 6, x, y + 90, a.z, 0, 0, 130, 180, RGB(150, 140, 160), k ? 0 : F_FLIP, -8, 0);
			else billboard(bolt[k].power ? SPR_POW_CORDA : SPR_POW_BREU, x, y + 60, a.z, 120, 120, RGB(150, 144, 160), 0, -8);
		} else orb(b.x, -230, b.z, 300 + (t - FLY) * 26, rgb_scale(RGB(150, 90, 230), out));      // o estouro na chegada
	}
}

static int hit_len(int who) {
	static const uint8_t gest[] = {T_CHAMA, T_PEDRA, T_PULO, T_FOLE, T_SIM, T_ABRE};
	return who < 0 ? 0 : who < 6 ? tic_len[gest[who]] : who < NBAND ? act_len[RODOPIO] : 160;
}
// Cada um do seu jeito, com os gestos que a banda já tem; enquanto dura, a pessoa toca de verdade
static void lodge(int i);
static void show_pose(int i);
static void cue(int who) {
	if (who < 0) return;
	cur = who; from = np; calm = S;
	if (circle) { ember_tint = tint; ember_fall = fall; lodge(who); return; }
	show_pose(who);
	swap(who);
	ember_tint = tint; ember_fall = fall;
	if (whose(who) >= 0) live(whose(who));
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
static int wide_open[NBAND];                // a boca de cada um neste quadro
int jaw(int i) { return wide_open[i]; }     // para os testes
static void leave(const MATRIX *m) {
	if (cur < 0) return;
	if (m != &cam) {
		if (cur < NBAND) A.side = A.x < 0 ? -1100 : 1100;    // a fogueira fica do lado de dentro
		if (whose(cur) >= 0 && !S->dead && A.k < 3100) A.k = 3100;       // a luz do duo não some com o fogo baixo
		if (circle) A.k += 900;                               // na conversa, todo mundo se vê
		if (outdoors == 1 && !S->dead) A.k += 420;                 // e a dos lampiões da Feira
		return;
	}
	for (; from < np; from++) own[from] = cur;
	if (cur < NBAND) {
		wide_open[cur] = P.mouth;
		P3 *s = &shoulder[cur], *c = &crown[cur];              // e quem pousa, do lado de fora
		if (moved(cur) && (s->x < 0 ? s->x > c->x : s->x < c->x)) { s->x = 2 * c->x - s->x; s->z = 2 * c->z - s->z; }
		S = calm; tint = ember_tint; fall = ember_fall;
	}
	cur = -1;
}
#include "numeros.c"
#include "roda.c"
static void show_actor(const void *a, int who) { if (circle) seated(who); else actor_body(a, who); }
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

// Uma vez por quadro. flags: 1 star, 2 susto, 4 tocando, 8 fim, 16 solo, 32 canto, 64 lendas (o menu), 128 solo vocal, e do 256 em diante a abertura da boca mais 1 (0: não se sabe); lamp: clarão no horizonte, 0xRRGGBB
void width(int w) { view_w = w < 683 ? 683 : w > 1000 ? 1000 : w; }          // antes de init; sem isso, 16:9
void init(void) {
	gfx_upload_pak(pak); scene_reset(0);
	show_reset();
	was = now = want_at = alone; way = STROLL; bolt[0].t = bolt[1].t = -1;
	for (int n = 0; n < SPR_COUNT; n++) of[n] = -1;
	for (int k = 0; k < SACI - NBAND; k++) for (int n = 0; n < kin[k].n; n++) of[kin[k].spr + n] = NBAND + k;
}
void draw(int dt, int mult, int beat, int f, int lamp) {
	SceneState s = {.mult = mult, .beat = beat, .star = f & 1, .scared = f >> 1 & 1, .playing = f >> 2 & 1, .dead = f >> 3 & 1, .solo = f >> 4 & 1, .sing = f >> 5 & 1, .haunt = f >> 6 & 1, .lead = f >> 7 & 1, .voice = f >> 8 & 0x1fff, .lamp = RGB(lamp >> 16 & 255, lamp >> 8 & 255, lamp & 255)};
	int menu = s.haunt && !s.dead;
	jam = s.solo && (now.front || now.mate >= 0);
	if (now.front || now.mate >= 0) s.solo = s.lead = 0;
	if (!menu) { seen = hit.who = -1; want = lum = 0; }   // só no menu; na partida, nada disto existe
	frame_dt = dt;
	if (hit.who >= 0 && (hit.t += dt) >= hit_len(hit.who)) hit.who = -1;
	__builtin_memset(own, -1, sizeof(own));
	gfx_begin();
	swap_step();
	duo_step(menu);
	ring_step();
	show_step(&s);
	scene_draw(&s);
	lone_mic();
	duo_draw();
	if (!menu) track();
	else {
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
int fair(void) { return others; }          // quantas delas, as primeiras, são da folha do cenário escolhido (feira.webp ou encruzilhada.webp)
void flame(int k) { burn = clampi(k, 0, 4); }        // a cor da fogueira, antes de draw: 0 a de sempre, e as de fuel
void venue(int n) { outdoors = n < 0 || n > 2 ? 0 : n; }   // o cenário: 0 o quintal, 1 a Feira, 2 a Encruzilhada
void paint(void) { gfx_end(); }           // ou o quadro pintado, em out
