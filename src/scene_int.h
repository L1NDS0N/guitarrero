#pragma once
// O que scene.c empresta a pets.c e a legends.c. Fora dos três, ninguém usa.
#include "scene.h"
#ifndef WIDE
#define WIDE 0                     // 1 = tela larga, na web e no Android (tools/build_cena.sh)
#endif
#if WIDE
extern int view_w;                    // largura da tela, na conta de 240 linhas: 683 em 16:9, 854 em 20:9
extern int outdoors;                  // 1: a cena é na Feira (shared/cena/feira.c); 2: na Encruzilhada (encruzilhada.c). Sem a casa e a cerca, só vem quem não precisa delas
#else
#define outdoors 0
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
void puppet_board(int id, int x, int y, int z, int ox, int oy, int w, int h, Rgb c, int flags, int bias, int tilt);

// Movimento de mamulengo: quem se mexe é a corda
int  tug(int ph);                  // senoide de boneco: puxa seco, passa do ponto, assenta e espera o próximo puxão
typedef struct { int d, up, rock, slack; } Hop;   // quanto falta ou sobra no avanço, altura, inclinação (frente, depois trás) e folga da corda
Hop  hop_at(int x, int len);       // andar aos pulinhos: só avança no ar; no chão, parado
void wire(int x, int y, int z, int slack);        // cordinha de bicho e de lenda, só na web e no Android


// Visita com roteiro: uma lista de passos que os bichos (pets.c) e as lendas (legends.c) seguem. Quem chega sempre para, faz e vai embora.
enum { END, GO, RUN, BE, FACE, CRACK, HAT, DIG, HEEL, OFF };   // andar até (a, b); ficar a quadros na pose b; virar para a (1 = fora); a lenha estala; ...
typedef struct { int8_t op; int16_t a, b; } Step;
typedef struct {
	const Step *p;
	int x, z, dir, side;               // lugar, para que lado anda (1 = direita) e por que lado entrou
	int t, pace, turned, gone;         // tempo no passo, embalo (0..4096), quanto falta da meia-volta, distância andada
	int x0, z0, tx, tz, s, len, rest;  // o trecho: de onde, para onde, quanto já foi
} Walk;
#define TURN 18
void walk_to(Walk *w, int x, int z);
int  walk_on(Walk *w, int speed);      // 1 = chegou
void walk_at(const Walk *w, int d, int *x, int *z);   // o lugar, d à frente
int  walk_turn(const Walk *w, int width, int *flip);  // na meia-volta a figura estreita, vira e abre
void walk_next(Walk *w);
void walk_last(Walk *w);               // corta para a saída

// Sorteio sem repetir, igual para a mesma semente e sem depender dos outros sorteios da cena
typedef struct { uint32_t seed; int left, last; } Bag;
int  dice(Bag *b, int n);
int  bag_pick(Bag *b, int n, int no);  // no: os que agora não podem vir (um bit para cada)

extern int boo;                        // há quantos quadros a lenha estalou
void fire_crack(void);
extern int hush;                       // alguém acabou de chegar: os outros esperam
extern Rgb tint;                       // cor do fogo
extern int reveal;                     // quanto o breu se abre, 0..4096
int  beat_hop(const SceneState *s, int i, int high);   // pulinho na batida, para quem está parado e a roda pegou fogo

void pets_reset(void);
void pets_draw(const SceneState *s);
int  pets_omen(void);              // a rasga-mortalha pousou: 0 ou há quantos quadros
int  pets_tug(void);               // o bode puxa o chapéu do sanfoneiro: 0..4096
int  pets_stage(void);             // tem bicho no terreiro

void legends_reset(void);
void legends_draw(const SceneState *s, int error);
int  legend_howl(void);            // o Lobisomem está uivando: 0 ou há quantos quadros
int  legend_stage(void);           // o Saci está no terreiro
int  legend_roof(void);            // o Lobisomem está na casa
int  pets_roof(void);              // a coruja está na cumeeira
int  legend_glow(int x);           // luz que a lenda de fogo joga na cerca e no mato
int  legend_here(void);

// Chapéu que mudou de dono: de quem é (-1 = ninguém está sem)
int  hat_gone(int i);
extern P3 crown[8];                // alto da cabeça de cada pessoa
void hat_at(int i, int x, int y, int z, int tilt, int size);   // size: 4096 = do tamanho de sempre
extern int pets_hat, legend_hat;   // 1 = tomado
void saci(int x, int y, int z, int yaw, int wave);
