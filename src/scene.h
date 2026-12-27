#pragma once
#include "gfx.h"

// Estado que o jogo passa para o cenário a cada quadro.
typedef struct {
	int mult;            // 1..4: tamanho da fogueira e alcance da luz
	int star;            // Fogo Assombrado ativo
	int solo;
	int sing;            // tem verso sendo cantado
	int lead;            // solo vocal: a voz canta e a guitarra se cala
	int scared;          // Medidor de Rock no vermelho
	int playing;         // 0 = banda parada
	int beat;            // fase do passo da turma, 4.12 acumulado: uma batida ou, em música rápida, duas ou quatro (web/js/acts.js)
	int zoom;            // alvo do zoom, 0..4096
	int dead;            // fogueira apagada (Game Over)
	int haunt;           // força assombrações (menu)
	int split;           // tela dividida: banda enxuta entre as duas esteiras
	Rgb lamp;            // clarão no horizonte, na batida; preto = nenhum
	int boss, hurt;      // BOSS_* no centro da Batalha; hurt = levando a pior
} SceneState;

// Itens da Barraca do Seu Zé em uso (índices das listas da loja)
typedef struct { uint8_t inst, hat, fire; } Equip;
extern Equip equip;

void scene_draw(const SceneState *s);
void scene_reset(int zoom);

// Projeção compartilhada com a esteira
void geom_view(int cx, int cy, int cz, int ofx, int ofy, int h);
void geom_view_x(int cx, int cy, int cz, int ofx, int ofy, int h, int kx);   // kx: escala X em 4.12
int  project(int x, int y, int z, DVECTOR *out);   // devolve sz
extern int view_h;
