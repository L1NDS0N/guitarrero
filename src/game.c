// Laço da partida: relógio, controles, cena, pausa e desfecho.
#include <stdio.h>
#include <string.h>
#include "play.h"
#include "scene.h"
#include "audio.h"
#include "save.h"

const char *const diff_names[NDIFF] = {"F\xE1" "cil", "M\xE9" "dio", "Dif\xED" "cil", "Expert", "6 CORDAS"};
const char *const speed_name[3] = {"1.0x", "1.25x", "1.5x"};
int speed_sel;
Game g;
Tricks tricks;

static int pause_screen(SceneState *sc) {
	int row = 0, rows = 4 + stick_on, low = stick_on ? 15 : 0;
	char t[48];
	Lines why;
	lines_fit(&why, FONT_L, phrase(PH_PAUSE), 400);
	song_pause();
	printf("[TELA] pausa\n");
	for (;;) {
		pad_update();
		int d = !!(pad_down & BTN_RIGHT) - !!(pad_down & BTN_LEFT);
		if (pad_down & (BTN_START | BTN_CROSS)) { song_resume(); return -1; }
		if (pad_down & BTN_TRI) return END_RESTART;
		if (pad_down & BTN_SEL) return END_QUIT;
		if (pad_down & BTN_UP)   row = (row + rows - 1) % rows;
		if (pad_down & BTN_DOWN) row = (row + 1) % rows;
		if (d && row == 0) speed_sel = (speed_sel + 3 + d) % 3;
		if (d && row == 1) av_offset_ms = clampi(av_offset_ms + d * 5, -200, 300);
		if (d && row == 2) printf("[LETRA] ligada=%d\n", !(save.no_lyrics ^= 1));
		if (d && row == 3) printf("[SEMOUVIR] ligado=%d\n", save.silent ^= 1);
		if (d && row == 4) printf("[MANOBRAS] ligadas=%d\n", !(save.no_tricks ^= 1));
		gfx_begin();
		scene_draw(sc);
		panel(Z_PANEL, 36, 34 - low / 2, 440, 168 + low);
		lines_draw(&why, Z_UI, FONT_INK, 256, (why.n > 1 ? 43 : 54) - low / 2, TXT_CENTER, 22, RGB(200, 70, 50), 256);
		for (int i = 0; i < rows; i++) {
			static const char *const lab[5] = {"Velocidade da esteira", "Atraso da TV", "Letras na tela", "Jogar sem ouvir", "Manobras do manche"};
			int y = 90 - low / 2 + i * 16, on = i == row;
			if (on) rect_f(Z_PANEL - 1, 90, y - 1, 332, 15, RGB(178, 52, 28), 0);
			if (i == 0) sprintf(t, "< %s >", speed_name[speed_sel]);
			if (i == 1) sprintf(t, "< %d ms >", av_offset_ms);
			if (i == 2) sprintf(t, "< %s >", save.no_lyrics ? "DESLIGADA" : "LIGADA");
			if (i == 3) sprintf(t, "< %s >", save.silent ? "LIGADO" : "DESLIGADO");
			if (i == 4) sprintf(t, "< %s >", save.no_tricks ? "DESLIGADAS" : "LIGADAS");
			text(Z_UI, on ? FONT_S : FONT_S | FONT_INK, 98, y, TXT_LEFT, lab[i], on ? RGB(128, 120, 100) : INKC);
			text(Z_UI, on ? FONT_S : FONT_S | FONT_INK, 414, y, TXT_RIGHT, t, on ? RGB(128, 120, 100) : INKC);
		}
		text(Z_UI, FONT_S | FONT_INK, 256, 155 + low - low / 2, TXT_CENTER, "Start: voltar pra fogueira", INKC);
		text(Z_UI, FONT_S | FONT_INK, 256, 170 + low - low / 2, TXT_CENTER, "Tri\xE2ngulo: recome\xE7" "ar    Select: sair", INKC);
		gfx_end();
		sfx_update();
	}
}

static void lyric_step(void) {
	int i = g.lyr_i;
	while (i < lyrics->count && g.now >= (int) lyrics->line[i].end) i++;
	if (i == g.lyr_i) return;
	g.lyr_i = i;
	if (i < lyrics->count) printf("[LETRA] t=%d ini=%d %s\n", g.now, (int) lyrics->line[i].start, lyrics->line[i].text);
}

static void solo_step(void) {
	if (g.solo_i >= g.nsolos) return;
	if (!g.solo_tot && in_solo(g.now))
		for (int i = 0; i < pl[0].nnotes; i++)
			g.solo_tot += in_solo(pl[0].notes[i].ms);
	if (g.now < (int) g.solos[g.solo_i * 2 + 1] + WINDOW) return;
	if (g.solo_tot) {
		g.last_solo_pct = g.solo_hit * 100 / g.solo_tot;
		pl[0].score += g.solo_hit * 100;
		g.solo_msg = 150;
	}
	g.solo_i++;
	g.solo_hit = g.solo_tot = 0;
}

// Manobras do manche: só com uma pessoa. A dois, o aviso não cabe entre as esteiras.
static void trick_step(void) {
	static const char *const how[5] = {0, "Empurre o manche para o lado da seta!", "Manche para l\xE1 e para c\xE1, no ritmo!", "Aperte e empurre o manche!", "Os dois manches para fora!"};
	static int told;
	Tricks *t = &tricks;
	Player *p = &pl[0];
	if (g.now <= 0) told = 0;
	t->on = !g.split && stick_on && !save.no_tricks;
	if (t->i >= t->n) return;
	const Trick *m = &t->list[t->i];
	const Note *n = &p->notes[m->note];
	int x[2] = {stick[0], stick[1]}, held = 0;
	for (int l = 0; l < NLANES; l++) held |= p->hold[l] == m->note;
#ifdef AUTOPLAY
	int k = g.now - (int) n->ms, s = m->kind == T_PUMP ? k * 16 / m->beat & 1 ? -100 : 100 : m->dir * 100;
	x[0] = m->kind == T_WIDE ? -100 : s; x[1] = m->kind == T_WIDE ? 100 : 0;
	if (k < (m->kind == T_FLICK ? -60 : 60)) x[0] = x[1] = 0;
	stick[0] = x[0]; stick[1] = x[1];
	t->on = !g.split;
#endif
	if (t->on && !(told >> m->kind & 1) && g.now > (int) n->ms - T_SHOW - 900 && p->msg_t <= 0) { told |= 1 << m->kind; say(p, how[m->kind]); }
	int kind = m->kind;
	if (tricks_step(t, p->notes, g.now, p->state[m->note], held, x)) {
		play_trick(p);
		printf("[MANOBRA] tipo=%d t=%d certas=%d\n", kind, g.now, t->won);
	}
}

static void report(const Player *p, Result *r) {
	r->score = p->score; r->hits = p->hits; r->misses = p->misses;
	r->total = p->nnotes; r->best = p->best; r->rock = p->rock;
	r->pct = p->nnotes ? p->hits * 100 / p->nnotes : 0;
	r->stars = r->pct >= 95 ? 5 : r->pct >= 85 ? 4 : r->pct >= 70 ? 3 : r->pct >= 50 ? 2 : 1;
}

// Quem levou o duelo: medidor zerado, depois pontos; -1 = empate.
static int duel_winner(void) {
	if (pl[0].rock <= 0 || pl[1].rock <= 0)
		return pl[0].rock <= 0 && pl[1].rock <= 0 ? -1 : pl[0].rock <= 0;
	if (pl[0].score != pl[1].score) return pl[1].score > pl[0].score;
	if (g.su.sudden && pl[0].rock != pl[1].rock) return pl[1].rock > pl[0].rock;
	return -1;
}

#define OPEN_T 48                            // quadros: a cortina abre; as peças descem logo depois
#define REST_T 72

static void round_draw(const SceneState *sc) {
	gfx_begin();
	if (g.shut < 4096) {
		scene_draw(sc);
		if (g.slide < 230)
			for (int i = 0; i <= g.split; i++) board_draw(&pl[i]);
	}
	hud_draw();
	gfx_end();
	sfx_update();
}

// A turma e a música, igual a web/js/acts.js: batidas em cada passo dela, e solo vocal onde há verso num vazio das notas do Expert
static struct { int pace, n, i; int32_t lead[16][2]; } acts;
static void acts_find(const ChartHeader *h, const uint8_t *chart) {
	const Note *e = (const Note *) (chart + h->diff[3].off);
	int n = g.nbeats - 1, gap = n > 0 ? ((g.beats[n] & 0x7fffffff) - (g.beats[0] & 0x7fffffff)) / n : 600, from = 0;
	acts.pace = gap * 2 < 600 ? 4 : gap < 600 ? 2 : 1;
	acts.n = acts.i = 0;
	for (int i = 0, l = 0; i <= (int) h->diff[3].count && acts.n < 16; i++) {
		int last = i == (int) h->diff[3].count, ms = last ? 1000000000 : (int) e[i].ms, a = -1, b = 0;
		if (ms - from >= 4000) {
			while (l < lyrics->count && (int) lyrics->line[l].end <= from + 300) l++;
			for (int k = l; k < lyrics->count && (int) lyrics->line[k].start < ms - 900; k++) {
				if (a < 0) a = (int) lyrics->line[k].start - 400 > from + 300 ? (int) lyrics->line[k].start - 400 : from + 300;
				b = lyrics->line[k].end + 400;
			}
		}
		if (b > ms - 900) b = ms - 900;
		if (a >= 0 && b - a >= 2500) { acts.lead[acts.n][0] = a; acts.lead[acts.n++][1] = b; }
		if (!last && ms + e[i].sustain > from) from = ms + e[i].sustain;
	}
}

// O que cada pessoa acabou de fazer, para o músico dela fazer igual (scene.c)
static struct { int hits, misses, npow, pow, err, hit; } saw[2];
static void moods(SceneState *sc) {
	for (int i = 0; i < 2; i++) {
		Player *p = &pl[i];
		saw[i].err = clampi(saw[i].err - frame_dt, 0, 99); saw[i].hit = clampi(saw[i].hit - frame_dt, 0, 99);
		if (p->misses > saw[i].misses) saw[i].err = 42;
		else if (p->hits > saw[i].hits) { saw[i].hit = 6; saw[i].err = 0; }
		if (p->npow < saw[i].npow) { sc->spell = 1; sc->from = i; sc->power = saw[i].pow; }
		saw[i].hits = p->hits; saw[i].misses = p->misses; saw[i].npow = p->npow; saw[i].pow = p->pow[0];
		int rock = *rock_of(p);
		sc->mood[i] = (saw[i].err ? MOOD_MISS : 0) | (p->sp_on ? MOOD_STAR : 0) | (rock <= 0 ? MOOD_DOWN : 0) | (saw[i].hit ? MOOD_HIT : 0) | (rock < ROCK_RED ? MOOD_RED : 0);
	}
	if (sc->spell && (sc->spell += frame_dt) >= SPELL_T) sc->spell = 0;
}

static int play_round(const uint8_t *chart, Outcome *out, int again) {
	const ChartHeader *h = (const ChartHeader *) chart;
	const SongEntry *song = g.song;
	int battle = g.su.mode == M_BATTLE;
	g.beats  = (const uint32_t *) (chart + h->beats.off);
	g.nbeats = h->beats.count;
	g.solos  = (const uint32_t *) (chart + h->solos.off);
	g.nsolos = battle ? 0 : h->solos.count;
	g.split  = g.su.mode != M_SOLO;
	acts_find(h, chart);
	g.beat_i = g.lyr_i = g.now = g.solo_i = g.solo_hit = g.solo_tot = g.solo_msg = 0;
	play_init(&pl[0], 0, chart, g.su.diff[0], g.su.bass);
	play_init(&pl[1], 1, chart, g.su.diff[1], g.su.mode == M_COOP);
	tricks_pick(&tricks, pl[0].notes, g.split ? 0 : pl[0].nnotes, g.beats, g.nbeats, pl[0].lanes, pl[0].diff);
	if (stick_on && !g.split)                  // para o teste que mexe o manche
		for (int i = 0; i < tricks.n; i++)
			printf("[MANCHE] ms=%d tipo=%d lado=%d ida=%d\n", (int) pl[0].notes[tricks.list[i].note].ms, tricks.list[i].kind, tricks.list[i].dir, (int) tricks.list[i].beat / 16);
	if (g.su.cpu2) {                           // chefes tocam melhor nas dificuldades altas
		static const int16_t skill[NDIFF] = {3350, 3520, 3680, 3800, 3800};
		pl[1].cpu = g.su.mode == M_COOP ? 3900 : skill[g.su.diff[1]];
	}
#ifdef AUTOPLAY
	pl[0].cpu = 4096;
	if (!g.su.cpu2) pl[1].cpu = 4096;
#endif

	SceneState sc = {.mult = 2, .playing = 1, .zoom = g.split ? 0 : 4096, .split = g.split, .boss = battle ? g.su.boss : 0, .duel = battle};
	__builtin_memset(saw, 0, sizeof(saw));
	scene_reset(sc.zoom);
	hud_reset();
	sfx_wide(0);
	sfx_ambience(0);
	song_duck(0);
	g.shut = 4096;
	g.fall = g.ending = 0;
	if (!again) entrance();
	song_start(song->track);
	int end = END_FINISHED, start_frame = frame_no, prev = 0, open_t = 0;
#ifdef AUTOPLAY
	int log_at = 0, vb = 0, fr = 0;
	printf("[AP] inicio faixa=%d notas=%d dif=%d modo=%d vel=%s\n", song->track, pl[0].nnotes, g.su.diff[0], g.su.mode, speed_name[speed_sel]);
#endif

	for (;;) {
		pad_update();
		song_update();
		g.now = song_ms() - av_offset_ms;
		g.dt = clampi(g.now - prev, 0, 100);
		if (g.now >= 1000 && prev < 1000)          // referência para o teste que aperta botões
			printf("[SOM] t=%d\n", g.now);
		prev = g.now;
		if (!song_running() && frame_no - start_frame > 60 * 15) {
			printf("[CLK] a faixa nao tocou\n");
			end = END_QUIT;
			break;
		}

		int both = !g.split || g.su.merge;
		play_step(&pl[0], both ? pad_held : pads_held[0], both ? pad_down : pads_down[0]);
		if (g.split) play_step(&pl[1], pads_held[1], pads_down[1]);
		while (g.beat_i + 1 < g.nbeats && (int) (g.beats[g.beat_i + 1] & 0x7fffffff) <= g.now)
			g.beat_i++;
		trick_step();
		solo_step();
		lyric_step();
		g.solo_msg = clampi(g.solo_msg - frame_dt, 0, 999);

		if (battle ? pl[0].rock <= 0 || pl[1].rock <= 0 : pl[0].rock <= 0) {
			end = battle ? END_FINISHED : END_FAILED;
			break;
		}
		if (g.now >= (int) song->length_ms) break;

		int b0 = g.beats[g.beat_i] & 0x7fffffff;
		int b1 = g.beat_i + 1 < g.nbeats ? (int) (g.beats[g.beat_i + 1] & 0x7fffffff) : b0 + 500;
		int level = g.split && pl[1].level > pl[0].level ? pl[1].level : pl[0].level;
		sc.beat   = ((g.beat_i * 4096 + clampi((g.now - b0) * 4096 / (b1 > b0 ? b1 - b0 : 1), 0, 4095)) / acts.pace & 0xffffff);
		sc.mult   = g.now < 3000 ? 2 : clampi(level + 1, 1, 4);
		sc.lamp   = hud_light;                    // a luz da batida alcança o horizonte; a do quadro anterior
		sc.star   = pl[0].sp_on || (g.split && pl[1].sp_on);
		sfx_wide(sc.star);
		sc.solo   = in_solo(g.now);
		sc.sing   = 0;
		if (g.lyr_i < lyrics->count) {             // o verso fica na tela até o próximo; a boca, só o tempo de cantá-lo
			int k = g.now - (int) lyrics->line[g.lyr_i].start, len = 160 * strlen(lyrics->line[g.lyr_i].text);
			sc.sing = k >= 0 && k < (len > 1200 ? len : 1200);
		}
		while (acts.i < acts.n && g.now >= acts.lead[acts.i][1]) acts.i++;
		sc.lead   = acts.i < acts.n && g.now >= acts.lead[acts.i][0];
		sc.scared = pl[0].rock < ROCK_RED;
		sc.hurt   = battle && (pl[1].miss_flash || pl[1].cut_n || pl[1].fx[POW_BREU] || pl[1].fx[POW_SACI] || pl[1].fx[POW_DOBRO]);
		if (g.split) moods(&sc);
		sc.zoom   = g.split ? 0 : g.now < 3300 ? 4096 : sc.star ? 900 : 0;
		g.slide   = g.now < 2200 ? 230 : g.now < 3000 ? (3000 - g.now) * (3000 - g.now) / 2800 : 0;

		if (song_running() && open_t < REST_T) {   // só abre com o relógio preso na música; pronta antes de a esteira entrar
			open_t += frame_dt;
			g.shut = 4096 - soft(open_t * 4096 / OPEN_T);
			g.fall = soft((open_t - 30) * 4096 / (REST_T - 30));
		}
		round_draw(&sc);

#ifdef AUTOPLAY
		vb += frame_dt; fr++;
		if (g.now >= log_at) {
			printf("[AP] t=%d err=%d maxerr=%d hit=%d miss=%d combo=%d mult=%d rock=%d sp=%d star=%d fps=%d cpu=%d gpu=%d\n",
				g.now, clock_err_ms, clock_max_err_ms, pl[0].hits, pl[0].misses, pl[0].combo, play_mult(&pl[0]), pl[0].rock,
				pl[0].sp, pl[0].sp_on, fr * 60 / (vb ? vb : 1), prof_cpu, prof_gpu);
			if (g.split)
				printf("[P2] hit=%d miss=%d rock=%d sp=%d pow=%d cut=%d breu=%d saci=%d dobro=%d\n", pl[1].hits, pl[1].misses, pl[1].rock,
					pl[1].sp, pl[1].npow, pl[1].cut_n, pl[1].fx[POW_BREU], pl[1].fx[POW_SACI], pl[1].fx[POW_DOBRO]);
			prof_cpu = prof_gpu = 0;
			log_at = g.now + 1000; vb = fr = 0;
		}
#endif
		if (pad_down & BTN_START) {
			int r = pause_screen(&sc);
			if (r >= 0) { end = r; break; }
			start_frame = frame_no;
			for (int i = 0; i < 2; i++)
				for (int l = 0; l < NLANES; l++) pl[i].fresh[l] = -1;
		}
	}
	song_stop();
	if (end == END_FINISHED || end == END_FAILED) {
		int all = end == END_FAILED ? 30 : 72;     // na derrota a cortina despenca
		g.ending = 1;
		for (int t = 0; t < all; t += frame_dt) {
			int k = t * 4096 / all;
			g.shut = end == END_FAILED ? k * k >> 12 : soft(k);
			if (g.split) moods(&sc);                // quem perdeu desaba antes de a cortina fechar
			round_draw(&sc);
		}
	}
	song_duck(0);
	for (int i = 0; i < 2; i++) report(&pl[i], &out->p[i]);
	out->failed = end == END_FAILED;
	out->winner = battle && end == END_FINISHED ? duel_winner() : 0;
	return end;
}

int game_play(const SongEntry *song, const uint8_t *chart, const Setup *setup, Outcome *out, int again) {
	g.song = song;
	g.su   = *setup;
	int end = play_round(chart, out, again);
	if (g.su.mode == M_BATTLE && end == END_FINISHED && out->winner < 0) {
		printf("[TELA] morte subita\n");
		g.su.sudden = 1;
		end = play_round(chart, out, 1);
	}
	return end;
}
