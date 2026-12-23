#pragma once
#include "gfx.h"
#include "phrases_gen.h"

typedef struct { const char *s; uint8_t n, font, at[3]; } Lines;   // frase quebrada em n linhas

const char *phrase(int kind);          // PH_STAR, PH_COMBO...: sorteia uma frase do grupo
void lines_fit(Lines *o, int font, const char *s, int maxw);
void lines_draw(const Lines *o, int z, int ink, int x, int y, int align, int dy, Rgb c, int scale);
