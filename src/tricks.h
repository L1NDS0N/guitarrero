#pragma once
// Manobras do manche (#22): as contas de web/js/tricks.js, em inteiros. Sem SDK: tests/tricks_test.mjs compila isto no computador e compara com a web.
#include <stdint.h>
#include "game.h"

enum { T_NONE, T_LEAN, T_PUMP, T_FLICK, T_WIDE };   // puxada, fole, empurrão, abre o fole
#define T_SHOW 900                           // ms antes da nota em que o aviso ao lado da esteira aparece
#define MAX_TRICKS 160

typedef struct { int32_t beat; int16_t note; int8_t kind, dir; } Trick;   // beat: uma ida do fole, em 1/16 de ms
typedef struct {
	Trick list[MAX_TRICKS];
	int   n, i, on, won;                     // i: a que vem; on: o manche está em uso e a opção, ligada
	int   at, side, swings, part;            // part: quanto do gesto já foi feito, em 4.12
	int   away[2];
	int   last, last_t, last_ok;             // a última que passou (-1 = nenhuma)
} Tricks;

void tricks_pick(Tricks *t, const Note *notes, int n, const uint32_t *beats, int nbeats, int lanes, int diff);
// state: 0 pendente, 1 acerto, 2 erro, da nota da vez; held: ela está na mão; x: manches, de -128 a 127. Devolve 1 quando a manobra acaba de valer
int tricks_step(Tricks *t, const Note *notes, int now, int state, int held, const int *x);
