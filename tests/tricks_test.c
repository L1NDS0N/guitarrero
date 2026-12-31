// Lado em C de tests/tricks_test.mjs: lê números, escreve o que src/tricks.c decidiu.
#include <stdio.h>
#include <stdlib.h>
#include "../src/tricks.h"
static int num(void) { int v; if (scanf("%d", &v) != 1) exit(1); return v; }
int main(void) {
	static Note notes[8000]; static uint32_t beats[8000]; static Tricks t;
	for (int runs = num(); runs--;) {
		int diff = num(), lanes = num(), n = num();
		for (int i = 0; i < n; i++) { notes[i].ms = num(); notes[i].sustain = num(); notes[i].mask = num(); notes[i].flags = num(); }
		int nb = num();
		for (int i = 0; i < nb; i++) { int ms = num(); beats[i] = ms | (uint32_t) num() << 31; }
		tricks_pick(&t, notes, n, beats, nb, lanes, diff);
		printf("%d", t.n);
		for (int i = 0; i < t.n; i++) printf(" %d %d %d %d", t.list[i].note, t.list[i].kind, t.list[i].dir, (int) t.list[i].beat);
		puts("");
		for (int steps = num(); steps--;) {
			int now = num(), state = num(), held = num(), x[2] = {num(), 0};
			x[1] = num(); t.on = num();
			int ok = tricks_step(&t, notes, now, state, held, x);
			printf("%d %d %d\n", ok, t.i, t.won);
		}
	}
}
