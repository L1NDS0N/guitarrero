// Regras: julgamento das notas, Star Power, Co-op, ataques da Batalha e CPU.
#include <stdio.h>
#include <string.h>
#include "play.h"
#include "audio.h"

const char *const pow_names[POW_COUNT] = {"BREU NO QUINTAL!", "CORDA ARREBENTADA!", "FEITI\xC7O DO SACI!", "DIFICULDADE DOBRADA!"};
static const int     pow_ms[POW_COUNT] = {5000, 0, 6000, 6000};
static const int16_t approach_ms[NDIFF] = {2100, 1800, 1500, 1250, 1250};
static const int16_t speed_fx[3] = {4096, 5120, 6144};   // 4.12: 1.0x, 1.25x, 1.5x
static const int8_t  rock_miss[NDIFF] = {24, 30, 36, 40, 40};

Player pl[2];

// Seguidas para cada dobra: 10, 30, 70, 150, 310... Cada uma pede o dobro da anterior, sem teto
static int need(int level) { return 10 * ((1 << level) - 1); }

int play_mult(const Player *p) { return 1 << (p->level + (p->sp_on ? 1 : 0)); }

int play_leds(const Player *p) {
	int a = need(p->level);
	return (p->chain - a) * 10 / (need(p->level + 1) - a);
}

void say(Player *p, const char *s) {           // frase comprida fica mais tempo na tela
	int n = 0;
	while (s[n]) n++;
	if (g.split) lines_fit(&p->msg, FONT_S, s, 198);   // o vão entre as duas esteiras (draw_msg em hud.c)
	else         lines_fit(&p->msg, FONT_S, s, 330);
	p->msg_t = p->msg_t0 = 90 + n * 2;
}

int in_solo(int ms) {
	return g.solo_i < g.nsolos && ms >= (int) g.solos[g.solo_i * 2] && ms < (int) g.solos[g.solo_i * 2 + 1];
}

static void add_rock(Player *p, int d) {
	int *r = rock_of(p);
	*r = clampi(*r + d, 0, ROCK_MAX);
}

// A guitarra só some quando todo mundo que toca errou a última nota.
static void mute(Player *p, int on) {
	p->muted = on;
	int all = 1;
	for (int i = 0; i <= g.split; i++)
		if (!pl[i].cpu || (!i && pl[1].cpu)) all &= pl[i].muted;
	song_duck(all);
}

static void drop_combo(Player *p, uint32_t mask) {
	int kind = p->combo >= 30 ? SNAP : LIMP, cut = 0;
	for (int l = 0; l < NLANES; l++)
		if ((mask >> l & 1) && !(p->cord[l].kind == SNAP && g.now - p->cord[l].t < SNAP_MS)) { p->cord[l].kind = kind; p->cord[l].t = g.now; cut = kind == SNAP; }
	p->combo = p->chain = p->level = 0;
	p->miss_flash = 14;
	if (!p->side || !p->cpu) { if (cut) sfx_snap(); sfx_miss(); p->iuh = 54; }
	mute(p, 1);
}

static void give_power(Player *p) {
	if (p->npow >= 3) return;
	p->pow[p->npow++] = rnd() % POW_COUNT;
	p->think = 1200 + rnd() % 2600;
}

static void hit_note(Player *p, int i) {
	const Note *n = &p->notes[i];
	int chord = 0;
	p->state[i] = 1;
	p->hits++;
	if (++p->combo > p->best) p->best = p->combo;
	p->chain += p->sp_on ? 2 : 1;              // no Fogo Assombrado cada nota conta por duas
	int doubled = p->chain >= need(p->level + 1);
	if (doubled) { p->level++; p->up_flash = 40; }
	for (int l = 0; l < NLANES; l++)
		if (n->mask >> l & 1) {
			chord++;
			p->fresh[l] = -1;
			p->flame[l] = 18;
			p->cord[l].kind = PLUCK; p->cord[l].t = g.now;
			p->hold[l] = n->sustain ? i : -1;
		}
	p->score += 50 * chord * play_mult(p);
	add_rock(p, p->sp_on ? 24 : 11);
	mute(p, 0);
	if (!p->side && in_solo(n->ms)) g.solo_hit++;
	if (n->flags & NF_SP_END) {
		if (p->phrase_ok) {
			if (g.su.mode == M_BATTLE) give_power(p);
			else p->sp = clampi(p->sp + SP_MAX / 4, 0, SP_MAX);
			p->sp_flash = 30;
		}
		p->phrase_ok = 1;
	}
	if (doubled && p->level > 2) say(p, phrase(PH_COMBO));
}

static void miss_note(Player *p, int i) {
	p->state[i] = 2;
	p->misses++;
	if (p->notes[i].flags & NF_SP)
		p->phrase_ok = (p->notes[i].flags & NF_SP_END) ? 1 : 0;
	add_rock(p, g.su.sudden ? -340 : -rock_miss[p->diff]);
	drop_combo(p, p->notes[i].mask);
}

/* ---------------------------------------------------------------- Star Power e ataques */

static void ignite(Player *p) {
	p->sp_on = 1;
	p->sp_want = 0;
	printf("[SP] J%d\n", p->side + 1);
	say(p, phrase(PH_STAR));
}

static void fire_power(Player *p) {
	Player *v = &pl[!p->side];
	if (!p->npow) return;
	int k = p->pow[0];
	for (int i = 1; i < p->npow; i++) p->pow[i - 1] = p->pow[i];
	p->npow--;
	if (k == POW_CORDA) {
		v->cut = rnd() % v->lanes;
		if (v->diff < 2) v->cut = rnd() % (v->diff ? 4 : 3);   // só pistas que a dificuldade usa
		v->cut_n = 5;
		sfx_snap();
		v->hold[v->cut] = v->fresh[v->cut] = -1;
	} else
		v->fx[k] = pow_ms[k];
	say(v, pow_names[k]);
	sfx_play(SFX_STARPOWER);
}

static void press_sp(Player *p) {
	if (g.su.mode == M_BATTLE) { fire_power(p); return; }
	if (p->sp_on || p->sp < SP_MIN) return;
	if (g.su.mode == M_COOP) {                 // os dois pedem dentro de 1,5 s
		p->sp_want = 1500;
		Player *o = &pl[!p->side];
		if (!o->sp_want || o->sp < SP_MIN) return;
		ignite(o);
	}
	ignite(p);
	sfx_star();
}

/* ---------------------------------------------------------------- CPU */

static uint32_t cpu_input(Player *p, uint32_t *down) {
	uint32_t h = 0;
	int skill = p->cpu;
	if (skill < 4096) {                        // os feitiços atrapalham a CPU também
		if (p->fx[POW_BREU])  skill -= 1000;
		if (p->fx[POW_SACI])  skill -= 1500;
		if (p->fx[POW_DOBRO]) skill -= 900;
	}
	*down = 0;
	for (int l = 0; l < NLANES; l++)
		if (p->hold[l] >= 0) h |= 1 << l;
	for (int i = p->first; i < p->nnotes && (int) p->notes[i].ms <= g.now; i++)
		if (!p->state[i] && !(p->cut_n && (p->notes[i].mask >> p->cut & 1))
			&& (int) (((uint32_t) (i + 1) * 2654435761u) >> 20) < skill)
			*down |= p->notes[i].mask;
	p->think -= g.dt;
	if (p->cut_n) {
		if (p->think <= 0) { *down |= 1 << p->cut; p->think = 170; }
	} else if (g.su.mode == M_BATTLE) {
		if (p->npow && p->think <= 0) { fire_power(p); p->think = 2500; }
	} else if (g.su.mode == M_COOP) {          // parceiro: acompanha quem pediu
		if (p->sp >= SP_MIN && (pl[!p->side].sp_want || (pl[!p->side].cpu && pl[!p->side].sp >= SP_MIN))) press_sp(p);
	} else if (p->sp >= SP_MIN + SP_MAX / 4 || (p->sp >= SP_MIN && in_solo(g.now)))
		press_sp(p);
	return h | *down;
}

/* ---------------------------------------------------------------- julgamento */

static void judge(Player *p, uint32_t held, uint32_t down) {
	int now = g.now;
	if (p->cut_n && (down >> p->cut & 1)) {    // consertando a corda
		down &= ~(1u << p->cut);
		p->flame[p->cut] = 6;
		if (!--p->cut_n) say(p, "CORDA NOVA!");
	}
	for (int l = 0; l < NLANES; l++)
		if (down >> l & 1)
			p->fresh[l] = now;

	// Notas na janela, da mais antiga para a mais nova
	int covered = 0;
	for (int i = p->first; i < p->nnotes && (int) p->notes[i].ms <= now + WINDOW; i++) {
		if (p->state[i])
			continue;
		if ((int) p->notes[i].ms < now - WINDOW) {
			miss_note(p, i);
			continue;
		}
		int ok = !(p->cut_n && (p->notes[i].mask >> p->cut & 1));
		for (int l = 0; l < NLANES; l++)
			if ((p->notes[i].mask >> l & 1) && p->fresh[l] < 0)
				ok = 0;
		if (ok)
			hit_note(p, i);
		else
			covered |= p->notes[i].mask;
	}
	while (p->first < p->nnotes && p->state[p->first])
		p->first++;

	// Aperto que não serve para nenhuma nota próxima = nota errada
	for (int l = 0; l < NLANES; l++)
		if (p->fresh[l] >= 0) {
			if (!(covered >> l & 1)) {
				p->fresh[l] = -1;
				if (p->first < p->nnotes || p->combo) {
					add_rock(p, -rock_miss[p->diff] / 2);
					drop_combo(p, 1 << l);
				}
			} else if (now - p->fresh[l] > WINDOW)
				p->fresh[l] = -1;
		}

	// Notas longas
	for (int l = 0; l < NLANES; l++)
		if (p->hold[l] >= 0) {
			const Note *n = &p->notes[p->hold[l]];
			if (now >= (int) (n->ms + n->sustain) || !(held >> l & 1)) {
				p->got[p->hold[l]] = clampi((now - (int) n->ms) * 255 / n->sustain, 0, 255);
				p->hold[l] = -1;
				p->cord[l].kind = PLUCK; p->cord[l].t = now;
				continue;
			}
			p->score_frac += g.dt * 50 * play_mult(p);
			p->flame[l] = p->flame[l] < 6 ? 6 : p->flame[l];
		}
	p->score += p->score_frac / 1000;
	p->score_frac %= 1000;
}

// Tempo que a nota leva do fundo ao alvo. A velocidade da esteira só estica a distância Z entre as
// notas: relógio, música e janela de acerto não mudam.
static int approach(const Player *p) { return approach_ms[p->diff] * 4096 / speed_fx[speed_sel]; }

void play_init(Player *p, int side, const uint8_t *chart, int diff, int bass) {
	const ChartHeader *h = (const ChartHeader *) chart;
	memset(p, 0, sizeof(*p));
	p->side   = side;
	p->diff   = diff;
	p->notes  = (const Note *) (chart + (bass ? h->bass[diff].off : h->diff[diff].off));
	p->nnotes = clampi(bass ? h->bass[diff].count : h->diff[diff].count, 0, MAX_NOTES);
	p->phrase_ok = 1;
	p->rock   = g.su.sudden ? ROCK_MAX : ROCK_MAX / 2;
	p->lanes  = diff == D_SIX ? 6 : 5;
	p->appr   = approach(p);
	p->mirror = 4096;
	for (int l = 0; l < NLANES; l++) p->fresh[l] = p->hold[l] = -1;
}

static int glide(int cur, int to, int shift) {
	int d = (to - cur) >> shift;
	return cur + (d ? d : (to > cur) - (to < cur));
}

void play_trick(Player *p) {
	p->sp = clampi(p->sp + SP_MAX / 16, 0, SP_MAX);
	p->sp_flash = 30;
}

void play_step(Player *p, uint32_t held, uint32_t down) {
	uint32_t valid = ~(p->lanes < 6 ? BTN_SQ : 0);   // o Quadrado só toca nas 6 Cordas
	held &= valid;
	down &= valid;
	if (p->cpu) {
		held = cpu_input(p, &down);
		p->held = held;
		for (int l = 0; l < NLANES; l++) if (p->flame[l] > 10) p->held |= 1 << l;
	} else
		p->held = held;
	if (g.now > 0) judge(p, held, down);
	int rock = *rock_of(p);
	if (rock > ROCK_RED + 150) p->warned = 0;  // só avisa de novo depois de se recuperar
	else if (rock < ROCK_RED && rock > 0 && !p->warned) {
		p->warned = 1;
		say(p, phrase(PH_DANGER));
	}
	if (!p->cpu && (down & BTN_SP)) press_sp(p);
	if (p->sp_on && (p->sp -= g.dt * SP_MAX / SP_DRAIN_MS) <= 0) p->sp = p->sp_on = 0;
	p->sp_want = clampi(p->sp_want - g.dt, 0, 9999);
	for (int i = 0; i < POW_COUNT; i++) p->fx[i] = clampi(p->fx[i] - g.dt, 0, 99999);

	int to = p->fx[POW_DOBRO] ? approach(p) * 5 / 9 : approach(p);
	for (int i = 0; i < frame_dt; i++) {
		p->appr   = glide(p->appr, to, 4);
		p->dark   = glide(p->dark, p->fx[POW_BREU] ? 4096 : 0, 3);
		p->mirror = glide(p->mirror, p->fx[POW_SACI] ? -4096 : 4096, 3);
	}
	p->scroll = (p->scroll + g.dt * (2770 * 256) / p->appr) % (800 * 256);
	for (int l = 0; l < NLANES; l++) p->flame[l] = clampi(p->flame[l] - frame_dt, 0, 99);
	p->msg_t      = clampi(p->msg_t - frame_dt, 0, 999);
	p->sp_flash   = clampi(p->sp_flash - frame_dt, 0, 999);
	p->miss_flash = clampi(p->miss_flash - frame_dt, 0, 999);
	p->iuh        = clampi(p->iuh - frame_dt, 0, 999);
}
