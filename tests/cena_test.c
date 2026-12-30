// Visitas dos bichos e das lendas, medidas no computador com o mesmo código do jogo (src/scene.c, pets.c e legends.c).
//   make test-cena                      mede uma música de 3 min e meio e confere os roteiros
//   build/cena_test fotos PASTA NOME    quadros (.ppm) da visita NOME, um a cada 60
#include "../shared/cena/gpu.c"
#include "../src/scene.c"
#define tm    tm_pets
#include "../src/pets.c"
#undef tm
#define tm      tm_leg
#define plays   plays_leg
#define figure  figure_leg
#define act     act_leg
#define Look    LookLeg
#undef EDGE
#include "../src/legends.c"
#undef tm
#undef act
#include "../build/gen/assets_gen.c"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static uint32_t pak[TEXPAK_BYTES / 4];
static const struct { const char *n; int a, b, ch; } fam[] = {
	{"jumento", SPR_JUMENTO0, 10, 0}, {"prea", SPR_PREA0, 6, 0}, {"bode", SPR_BODE0, 8, 0}, {"coral", SPR_CORAL0, 4, 0}, {"guine", SPR_GUINE0, 8, 0}, {"tatu", SPR_TATU0, 8, 0},
	{"calango", SPR_CALANGO0, 8, 0}, {"corre-campo", SPR_CORRECAMPO0, 4, 0}, {"sapo", SPR_SAPO0, 3, 0}, {"papagaio", SPR_PAPAGAIO0, 10, 1}, {"ribaca", SPR_RIBACA0, 10, 1}, {"coruja", SPR_CORUJA0, 12, 1},
	{"mula", SPR_MULA0, 4, 2}, {"boitata", SPR_BOITATA0, 4, 2}, {"lobo", SPR_LOBO0, 6, 2}, {"curupira", SPR_CURUPIRA0, 4, 2}, {"caipora", SPR_CAIPORA0, 4, 2}, {"saci", -1, 0, 2}};
#define NF 18
#define SONG 12600                             // 3 min 30 s a 60 por segundo
static int fail;
#define CHECK(c, ...) do { if (!(c)) { printf("FALHOU: " __VA_ARGS__); printf("\n"); fail = 1; } } while (0)

static SceneState moment(int t) {              // música de mentira: sobe até o multiplicador cheio, erra a cada 40 s, tem fogo azul e um solo
	int s = t / 60, e = s % 40;
	return (SceneState) {.mult = e < 4 ? 2 : e < 8 ? 3 : 4, .playing = 1, .beat = t * 4096 / 30, .star = s % 50 > 41, .solo = s > 90 && s < 102, .sing = s % 10 < 6};
}
static void frame(int t, int dt) { SceneState st = moment(t); frame_dt = dt; gfx_begin(); scene_draw(&st); }
static int on_screen(int k) {
	if (fam[k].a < 0) return legend_stage() && gh.w.x < 800;
	for (int i = 0; i < np; i++) if (pr[i].kind == 2 && pr[i].id >= fam[k].a && pr[i].id < fam[k].a + fam[k].b) {
		int lo = 1 << 20, hi = -lo;
		for (int j = 0; j < 4; j++) { if (pr[i].x[j] < lo) lo = pr[i].x[j]; if (pr[i].x[j] > hi) hi = pr[i].x[j]; }
		if (hi > OX * SUB && lo < (512 + OX) * SUB) return 1;
	}
	return 0;
}

static void measure(int runs) {
	int tot[NF] = {0}, n[NF] = {0}, on[NF], vis[3] = {0}, cnt[3] = {0}, any = 0;
	for (int r = 0; r < runs; r++) {
		int last[3] = {0};
		scene_reset(0);
		memset(on, 0, sizeof(on));
		for (int t = 0; t < SONG; t++) {
			int gs[3] = {0};
			frame(t, 1);
			for (int k = 0; k < NF; k++) {
				int see = on_screen(k);
				if (see) { tot[k]++; if (!on[k]) n[k]++; on[k] = 60; gs[fam[k].ch] = 1; } else if (on[k]) on[k]--;
			}
			for (int c = 0; c < 3; c++) if (gs[c]) { vis[c]++; if (!last[c]) cnt[c]++; last[c] = 60; } else if (last[c]) last[c]--;
			any += gs[0] | gs[1] | gs[2];
		}
	}
	for (int k = 0; k < NF; k++) printf("%-12s %4.1f vezes por musica  %5.1f s em cena\n", fam[k].n, n[k] / (double) runs, n[k] ? tot[k] / 60. / n[k] : 0);
	static const char *gn[3] = {"chao", "ar", "lendas"};
	for (int c = 0; c < 3; c++) {
		double each = vis[c] / 60. / cnt[c], gap = (runs * SONG - vis[c]) / 60. / cnt[c];
		printf("%-7s %4.1f visitas  %5.1f s cada  %5.1f s de intervalo  em cena %d%%\n", gn[c], cnt[c] / (double) runs, each, gap, vis[c] * 100 / (runs * SONG));
		CHECK(each > 18 && gap > 18, "%s: visita curta ou intervalo pequeno", gn[c]);
	}
	printf("alguem em cena %d%% do tempo\n", (int) (any * 100. / (runs * SONG)));
}

// Uma música com quadros de dt; guarda a ordem de chegada em out
static int order(uint32_t seed, int dt, int *out, int max) {
	int n = 0, was[3] = {0}, since[3] = {0};
	scene_reset(0);
	feet = (Bag) {seed, 0, -1}; wings = (Bag) {seed + 1, 0, -1}; bag = (Bag) {seed + 2, 0, -1};
	for (int t = 0, i = 0; t < SONG * 5 && n < max; i++) {
		int d = dt ? dt : 1 + (i * 7 + i / 5) % 6;
		frame(t, d); t += d;
		int on[3] = {g.on, a.on, gh.on}, kind[3] = {g.kind, a.kind, gh.kind};
		for (int c = 0; c < 3; c++) {
			if (on[c] && !was[c]) { if (c == 0) out[n++] = kind[c] * 10 + (g.w.side > 0); since[c] = t; }
			CHECK(!on[c] || t - since[c] < 60 * 60, "visita presa: canal %d, tipo %d", c, kind[c]);
			if (on[c] && t - since[c] >= 60 * 60) return n;
			was[c] = on[c];
		}
	}
	return n;
}

// Pé no chão: andando de lado, o que a figura avança é o que o passo andou; e ninguém dá salto de lugar
static void steps(void) {
	int px = 0, pgone = 0, pz = 0, pk = -1, seen[NWALK] = {0};
	scene_reset(0);
	for (int t = 0; t < SONG * 12; t++) {
		frame(t, 1);
		if (!g.on) { pk = -1; continue; }
		int dx = g.w.x - px, dg = g.w.gone - pgone, dz = g.w.z - pz;
		if (dx < 0) dx = -dx;
		if (pk == g.kind && g.w.p->op != DIG && plays[pk][0].op) {
			if (g.w.p[-(g.w.p > plays[pk])].op != DIG) CHECK(dx <= dg + 1, "%s: escorregou %d em %d", fam[pk].n, dx, dg);
			if (!dz && dx) CHECK(dg - dx <= 1, "%s: pisou %d e andou %d", fam[pk].n, dg, dx);
		}
		px = g.w.x; pgone = g.w.gone; pz = g.w.z; pk = g.kind; seen[pk]++;
	}
	for (int k = 0; k < NWALK; k++) CHECK(seen[k] > 60 * 12, "%s: so %d quadros", fam[k].n, seen[k]);
}

static void upset(void) {                      // fim de jogo no meio de tudo: todos saem, e o chapéu volta para o dono
	for (int r = 0; r < 30; r++) {
		scene_reset(0);
		int t = 0, until = 1500 + r * 137;
		for (; t < until; t++) frame(t, 1);
		SceneState st = {.mult = 0, .dead = 1, .scared = 1};
		for (int i = 0; i < 1400; i++) { frame_dt = 1; gfx_begin(); scene_draw(&st); }
		CHECK(!g.on && !a.on && !gh.on && !pets_hat && !legend_hat, "ficou alguem depois do fim: %d %d %d", g.on, a.on, gh.on);
	}
}

// Os momentos da turma: no solo ele frita, no solo vocal larga o violão, tudo sem tranco; e música rápida não agita mais que a lenta
static int step_of(const P3 *a, const P3 *b) { int x = a->x - b->x, y = a->y - b->y, z = a->z - b->z; return isqrt(x * x + y * y + z * z); }
static int shake(SceneState s, int bpm) {      // quanto as cabeças andam por segundo, em média
	P3 was[8];
	int sum = 0;
	scene_reset(0);
	for (int t = 0; t < 3900; t++) {
		s.beat = t * bpm / 3600 * 4096 + t * bpm % 3600 * 4096 / 3600; s.playing = 1; frame_dt = 1;
		gfx_begin(); scene_draw(&s);
		for (int i = 0; i < 8; i++) { if (t >= 300) sum += step_of(&crown[i], &was[i]); was[i] = crown[i]; }
	}
	return sum / 8 / 60;
}
static void turns(void) {
	int worst = 0, seen = 0;
	P3 was = {0};
	scene_reset(0);
	for (int t = 0; t < 60 * 60; t++) {            // 15 s de cada: tocando, solo, tocando, solo vocal, com sustos no meio
		int part = t / 900 % 4, s = t % 900;
		SceneState st = {.mult = 3, .playing = 1, .beat = t * 4096 / 50, .solo = part == 1, .lead = part == 3, .sing = 1, .scared = t > 2700 && s > 600 && s < 660};
		int f0 = fry, l0 = loose;
		frame_dt = 1; gfx_begin(); scene_draw(&st);
		CHECK(abs(fry - f0) <= 110 && abs(loose - l0) <= 90, "tranco: %d %d", fry - f0, loose - l0);
		CHECK(!fry || !loose, "fritando sem o violao");
		if (s == 300) { CHECK(fry == (part == 1 ? 4096 : 0) && loose == (part == 3 ? 4096 : 0), "parte %d: %d %d", part, fry, loose); seen++; }
		if (t && !st.scared && step_of(&crown[0], &was) > worst) worst = step_of(&crown[0], &was);
		was = crown[0];
	}
	int slow = shake((SceneState) {.mult = 4, .sing = 1}, 55), fast = shake((SceneState) {.mult = 4, .sing = 1}, 100);      // o passo vai de 50 a 100 por minuto (web/js/acts.js)
	printf("turma: cabecas andam %d a %d por segundo; maior passo do cantor num quadro %d\n", slow, fast, worst);
	CHECK(seen == 4 && worst < 30 && fast < 110, "turma agitada: %d %d", worst, fast);
}

// Dois na mesma tela: cada músico na luz da sua pessoa, cada um faz o seu, e a cena não pesa mais que o combinado
static void both(void) {
	int most = 0;
	for (int duel = 0; duel < 2; duel++) for (int i = 0; i < 2; i++) for (int m = 1; m < 32; m <<= 1) {
		P3 head[2][2]; int arm[2] = {0};
		for (int go = 0; go < 2; go++) {               // a mesma cena, com e sem o que a pessoa fez
			SceneState st = {.mult = 3, .playing = 1, .split = 1, .duel = duel};
			scene_reset(0); tm = 0;
			for (int t = 0; t < 200; t++) {
				st.beat = t * 137; st.mood[i] = go && t > 160 ? m : 0; frame_dt = 1;
				gfx_begin(); scene_draw(&st);
				if (np > most) most = np;
			}
			for (int k = 0; k < 2; k++) { head[go][k] = crown[k]; arm[k] = hang[k][2].x >> 6; }
		}
		int face = 0;                                  // errando ou no susto, quem toca nunca dá as costas para a tela
		for (int k = 0; k < np; k++) if (pr[k].kind == 2 && pr[k].id == duo[i].face) face = 1;
		CHECK(face, "duelo %d: o musico %d virou de costas com %d", duel, i, m);
		if (m == MOOD_STAR || m == MOOD_RED) continue; // o fogo azul é cor e clarão; o susto é sorteado
		int own = memcmp(&head[0][i], &head[1][i], sizeof(P3)), other = memcmp(&head[0][!i], &head[1][!i], sizeof(P3));
		CHECK(own && !other && !arm[!i] && (m != MOOD_MISS || arm[i] > 3000), "duelo %d: o musico %d nao fez %d, ou o outro fez junto", duel, i, m);
	}
	SceneState st = {.mult = 3, .playing = 1, .split = 1, .duel = 1, .from = 1, .power = 2};
	for (int t = 0; t < SPELL_T + 2; t++) { st.spell = t < SPELL_T ? t : 0; frame_dt = 1; gfx_begin(); scene_draw(&st); if (np > most) most = np; }
	if (!WIDE) { printf("dois na mesma tela: ate %d pecas na cena\n", most); CHECK(most < 430, "cena pesada demais: %d pecas", most); }
}

// Na web e no Android ninguém da turma fica sem rosto na partida, nem com a barra no vermelho: de costas a cabeça parecia um bloco preto (#222)
static void faces(void) {
	static const struct { const char *n; SceneState s; } when[] = {
		{"tocando", {.mult = 4}}, {"solo", {.mult = 4, .solo = 1}}, {"solo vocal", {.mult = 4, .lead = 1, .sing = 1}}, {"barra no vermelho", {.mult = 1, .scared = 1}}};
	for (int k = 0; WIDE && k < 4; k++) {
		int hid[8] = {0}, n = 0;
		scene_reset(0);
		for (int t = 0; t < 7200; t++) {
			SceneState st = when[k].s;
			st.playing = 1; st.beat = t * 4096 / 30; frame_dt = 1;
			gfx_begin(); scene_draw(&st);
			if (t < 120) continue;                 // o solo e o solo vocal chegam devagar
			n++;
			for (int i = 0; i < 8; i++) {
				int p = 0, w = 0, h = 0;
				while (p < np && !(pr[p].kind == 2 && pr[p].id == band[i].face)) p++;
				if (p < np) { w = pr[p].x[1] - pr[p].x[0] + pr[p].x[3] - pr[p].x[2]; h = pr[p].y[2] - pr[p].y[0] + pr[p].y[3] - pr[p].y[1]; }
				hid[i] += p == np || w * 5 < h * 3;    // de frente a largura é 1,5 da altura; aqui, menos de 40% dela
			}
		}
		for (int i = 0; i < 8; i++) CHECK(hid[i] * 100 <= n * (when[k].s.scared ? 0 : 6), "%s: o rosto %d some em %d%% do tempo", when[k].n, i, hid[i] * 100 / n);
	}
}

static void photos(const char *dir, const char *name, int step_) {
	int k = 0, seen = 0, n = 0;
	while (k < NF && strcmp(fam[k].n, name)) k++;
	if (k == NF) { printf("nao conheco %s\n", name); exit(1); }
	scene_reset(0);
	for (int t = 0; t < SONG * 12; t++) {
		if (!seen) { hush = 0; if (t <= 600) gh.wait = 9999; if (k >= 12) g.wait = a.wait = 9999; }
		if (!seen && k < 9 && !g.on) { feet.left = 1 << k; feet.last = -1; a.wait = gh.wait = 9999; g.wait = 0; }
		if (!seen && k >= 9 && k < 12 && !a.on) { wings.left = 1 << (k == 9 ? PAPAGAIO : k == 10 ? RIBACA : CORUJA); wings.last = -1; a.wait = 0; g.wait = gh.wait = 9999; }
		if (!seen && k >= 12 && !gh.on && t > 600) { bag.left = 1 << (k - 12); bag.last = -1; gh.wait = 0; g.wait = a.wait = 9999; }
		frame(t, 1);
		int on = k < 9 ? g.on : k < 12 ? a.on : gh.on;
		if (seen && !on) break;
		if (!on) continue;
		if (seen++ % step_) continue;
		char f[300];
		gfx_end();
		snprintf(f, sizeof(f), "%s/%s-%03d.ppm", dir, name, n++);
		FILE *o = fopen(f, "wb");
		fprintf(o, "P6 %d %d 255\n", FW, FH);
		for (int i = 0; i < FH * FW; i++) fwrite(&out[i], 1, 3, o);
		fclose(o);
	}
	printf("%s: %d quadros, %d fotos\n", name, seen, n);
}

int main(int c, char **v) {
	FILE *f = fopen("build/gen/TEX.PAK", "rb");
	if (!f || !fread(pak, 1, sizeof(pak), f)) return 1;
	fclose(f);
	gfx_upload_pak(pak);
	if (c > 3) { photos(v[2], v[3], c > 4 ? atoi(v[4]) : 60); return 0; }
	measure(12);
	int one[12] = {0}, two[12] = {0}, slow[12] = {0};
	int n = order(7, 1, one, 12), m = order(7, 1, two, 12), l = order(7, 0, slow, 12);
	CHECK(n == 12 && m == n && !memcmp(one, two, sizeof(one)), "a mesma semente deu outra ordem");
	CHECK(l == n && !memcmp(one, slow, sizeof(one)), "quadros lentos mudaram a ordem das visitas");
	n = 0; order(8, 1, two, 12);
	CHECK(memcmp(one, two, sizeof(one)), "sementes diferentes, mesma ordem");
	steps();
	upset();
	turns();
	both();
	faces();
	puts(fail ? "cena: FALHOU" : "cena: OK");
	return fail;
}
