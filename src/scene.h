#pragma once
#include "gfx.h"

// Estado que o jogo passa para o cenário a cada quadro.
typedef struct {
	int mult;            // 1..4: tamanho da fogueira e alcance da luz
	int star;            // Fogo Assombrado ativo
	int solo;
	int scared;          // Medidor de Rock no vermelho
	int playing;         // 0 = banda parada
	int beat;            // fase da batida, 4.12 acumulado
	int zoom;            // alvo do zoom, 0..4096
	int dead;            // fogueira apagada (Game Over)
	int haunt;           // força assombrações (menu)
} SceneState;

void scene_draw(const SceneState *s);
void scene_reset(int zoom);

// Projeção compartilhada com a esteira
void geom_view(int cx, int cy, int cz, int ofx, int ofy, int h);
int  project(int x, int y, int z, DVECTOR *out);   // devolve sz
extern int view_h;
