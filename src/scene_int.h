#pragma once
// O que scene.c empresta a pets.c. Fora dos dois, ninguém usa.
#include "scene.h"
#ifndef WIDE
#define WIDE 0                     // 1 = tela larga, na web e no Android (tools/build_cena.sh)
#endif
#if WIDE
extern int view_w;                    // largura da tela, na conta de 240 linhas: 683 em 16:9, 854 em 20:9
#else
#define view_w 683
#endif
#ifndef SUB
#define SUB 1                      // partes de cada ponto da tela: na web, 8, para o movimento não andar aos pulinhos
#endif
#define PX(n) ((n) * SUB)          // medida fixa na tela
#define FIRE_Z 2640

typedef struct { int16_t x, y, z; } P3;

extern P3 shoulder[8];             // ombro de fora de cada pessoa neste quadro; z = 0: não está na cena
int  light_at(int x, int z);
Rgb  lit(Rgb base, int k, int amb);
int  rise(int t, int len, int in);
void billboard(int id, int x, int y, int z, int w, int h, Rgb c, int flags, int bias);

void pets_reset(void);
void pets_draw(const SceneState *s);
int  pets_omen(void);              // a rasga-mortalha está passando: 0 ou há quantos quadros
int  pets_tug(void);               // o bode puxa o chapéu do sanfoneiro: 0..4096
