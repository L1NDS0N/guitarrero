// Manobras do manche: puxada, fole, empurrão e, no Expert, abre o fole. Errar só perde o bônus. Igual a web/js/tricks.js; mudou um, mude o outro.
#include "tricks.h"

#define APART 4000                           // ms entre duas
#define LONG  600                            // nota longa
#define OPEN  250                            // ms antes da nota em que o empurrão já vale
#define SHUT  400                            // e depois
#define KEEP  250                            // quanto segurar de lado
#define FAR_X 76                             // 0,6 do curso do manche
#define NEVER 1000000000

static const uint8_t bars_of[NDIFF] = {16, 12, 8, 6, 6};     // por dificuldade, uma a cada tantos compassos

static int top(const Note *n) { int l = 0; while (n->mask >> (l + 1)) l++; return l; }
static int sign(int v) { return (v > 0) - (v < 0); }
static int beat_ms(uint32_t b) { return b & 0x7fffffff; }

// Uma ida do fole: a batida, ou o dobro ou a metade dela, para caber na mão. Em 1/16 de ms
static int sway(const uint32_t *beats, int n, int ms) {
	int b = 0;
	while (b + 2 < n && beat_ms(beats[b + 1]) <= ms) b++;
	int s = (n > 1 ? beat_ms(beats[b + 1]) - beat_ms(beats[b]) : 500) * 16;
	while (s > 0 && s < 300 * 16) s *= 2;
	while (s > 600 * 16) s /= 2;
	return s;
}

// Para onde a melodia vai depois da nota; se ela não sai do lugar, para onde vinha, ou para fora
static int way(const Note *notes, int n, int i, int lanes) {
	int t = top(&notes[i]), d = i + 1 < n ? sign(top(&notes[i + 1]) - t) : 0;
	if (!d && i) d = sign(t - top(&notes[i - 1]));
	return d ? d : t * 2 < lanes - 1 ? -1 : 1;
}

static int right_busy(const Note *notes, int n, int i, int len) {   // o polegar direito aperta o laranja e o roxo
	int ms = notes[i].ms;
	for (int k = i; k >= 0 && (int) notes[k].ms > ms - 400; k--) if (notes[k].mask >> 4) return 1;
	for (int k = i + 1; k < n && (int) notes[k].ms < ms + len + 400; k++) if (notes[k].mask >> 4) return 1;
	return 0;
}

static int fit(const Note *notes, int n, int i, const uint32_t *beats, int nbeats, int lanes, int diff, int was) {
	const Note *o = &notes[i];
	int gap = i + 1 < n ? (int) (notes[i + 1].ms - o->ms) : NEVER, len = o->sustain < gap ? o->sustain : gap, many = o->mask & (o->mask - 1);
	if (o->flags & ~NF_HOPO) return T_NONE;
	if (len >= LONG) {
		if (diff > 2 && was != T_WIDE && many && !(many & (many - 1)) && !(lanes > 4 && right_busy(notes, n, i, len))) return T_WIDE;
		return diff > 1 && was != T_PUMP && (len - 350) * 16 >= 2 * sway(beats, nbeats, o->ms) && (gap == NEVER || top(&notes[i + 1]) == top(o)) ? T_PUMP : T_LEAN;
	}
	return diff > 0 && !many && !o->sustain && gap >= 300 && (!i || o->ms - notes[i - 1].ms >= 180) ? T_FLICK : T_NONE;
}

static void clear(Tricks *t) { t->at = t->side = t->swings = t->part = t->away[0] = t->away[1] = 0; }

void tricks_pick(Tricks *t, const Note *notes, int n, const uint32_t *beats, int nbeats, int lanes, int diff) {
	int i = 0, last = -APART, was = 0, b = 0;
	t->n = t->i = t->on = t->won = t->last_t = t->last_ok = 0;
	t->last = -1;
	clear(t);
	while (b < nbeats && !(beats[b] >> 31)) b++;
	while (b < nbeats && t->n < MAX_TRICKS) {
		int best = -1, kind = 0, high = -1, end = NEVER;
		for (int k = 0; k < bars_of[diff] && b < nbeats; k++) do b++; while (b < nbeats && !(beats[b] >> 31));
		if (b < nbeats) end = beat_ms(beats[b]);
		for (; i < n && (int) notes[i].ms < end; i++) {
			int k = (int) notes[i].ms - last < APART ? 0 : fit(notes, n, i, beats, nbeats, lanes, diff, was);
			if (!k) continue;
			int rank = (k != was ? 2 : 0) + (k != T_FLICK);
			if (rank >= high) { high = rank; best = i; kind = k; }
		}
		if (best < 0) continue;
		t->list[t->n++] = (Trick) {.note = best, .kind = kind, .dir = kind == T_WIDE ? 0 : way(notes, n, best, lanes), .beat = sway(beats, nbeats, notes[best].ms)};
		last = notes[best].ms + notes[best].sustain;
		was = kind;
	}
}

int tricks_step(Tricks *t, const Note *notes, int now, int state, int held, const int *x) {
	if (t->i >= t->n) return 0;
	const Trick *m = &t->list[t->i];
	const Note *n = &notes[m->note];
	int ms = n->ms, sounds = state == 1 && held, a[2];
	for (int k = 0; k < 2; k++) a[k] = (x[k] > FAR_X) - (x[k] < -FAR_X);
	if (now < ms - OPEN) { clear(t); return 0; }
	if (m->kind == T_FLICK) {
		for (int k = 0; k < 2; k++) {           // já estava empurrado antes: não vale
			if (a[k] != m->dir) t->away[k] = 1;
			else if (t->away[k]) t->part = 4096;
		}
	} else if (sounds && m->kind == T_PUMP) {
		int s = a[0] ? a[0] : a[1], gap = (now - t->at) * 16;
		if (s && s != t->side) {                // fora do ritmo, a conta recomeça
			t->swings = t->side && gap * 2 >= m->beat && gap * 10 <= m->beat * 17 ? t->swings + 1 : 1;
			t->side = s; t->at = now;
		}
		t->part = t->swings * 4096 / 3;
	} else if (sounds) {
		int yes = m->kind == T_WIDE ? a[0] < 0 && a[1] > 0 : a[0] == m->dir || a[1] == m->dir;
		if (!yes) t->side = 0;
		else if (!t->side) { t->side = 1; t->at = now; }
		int k = now - t->at;
		t->part = !yes ? 0 : k >= KEEP ? 4096 : k * 4096 / KEEP;
	}
	int ok = t->on && t->part >= 4096 && state == 1;
	if (!ok && state != 2 && (m->kind == T_FLICK ? now <= ms + SHUT : !state || sounds)) return 0;
	t->last = t->i++; t->last_t = now; t->last_ok = ok;
	clear(t);
	t->won += ok;
	return ok;
}
