#pragma once
// Estado interno da partida, dividido entre play.c (regras), board.c (esteira) e hud.c.
#include "game.h"
#include "gfx.h"
#include "phrases.h"
#include "tricks.h"

#define WINDOW      110      // ms para cada lado
#define MAX_NOTES   6000
#define ROCK_MAX    1000
#define ROCK_RED    333
#define SP_MAX      4096
#define SP_MIN      2048
#define SP_DRAIN_MS 16000    // barra cheia dura 16 s

enum { STILL, PLUCK, LIMP, SNAP };            // corda: parada, vibrando do acerto, frouxa do erro, arrebentada
#define SNAP_MS 620

enum { POW_BREU, POW_CORDA, POW_SACI, POW_DOBRO, POW_COUNT };

typedef struct {
	const Note *notes;
	int     nnotes, diff, side, lanes;        // side: 0 esquerda, 1 direita; lanes: 5 ou 6
	int     cpu;                              // 0 = pessoa; senão, chance de acerto em 4.12
	uint8_t state[MAX_NOTES];                 // 0 pendente, 1 acerto, 2 erro
	uint8_t got[MAX_NOTES];                   // quanto da nota longa soou, em 1/255 (só para a barra)
	int     first, combo, chain, level, best, hits, misses, score, score_frac, rock;
	int     sp, sp_on, phrase_ok, sp_want;
	int     fresh[NLANES];                         // instante do aperto ainda não usado (-1 = nenhum)
	int     hold[NLANES];                          // nota longa presa em cada pista (-1 = nenhuma)
	int     flame[NLANES], sp_flash, up_flash, miss_flash, iuh, muted;
	struct { int kind, t; } cord[NLANES];     // o que aconteceu por último na corda, e quando: só desenho
	uint32_t held;
	Lines   msg;
	int     msg_t, msg_t0, warned;            // quadros que faltam e o total; já avisou do vermelho
	// Esteira
	int     appr, scroll, dark, mirror;       // aproximação em ms; rolagem x256; breu e espelho em 4.12
	// Batalha
	int     pow[3], npow, fx[POW_COUNT];      // fx: ms restantes de cada feitiço
	int     cut, cut_n, think;                // corda arrebentada, apertos que faltam, relógio da CPU
} Player;

typedef struct {
	const SongEntry *song;
	Setup   su;
	const uint32_t *beats, *solos;
	int     nbeats, nsolos, beat_i;
	int     now, dt, split, slide;
	int     shut, fall, ending;               // cortina: 4096 fechada; peças da HUD: 4096 no lugar; a música acabou
	int     lyr_i;                            // verso atual ou o próximo a entrar
	int     solo_i, solo_hit, solo_tot, solo_msg, last_solo_pct;
} Game;

extern Player pl[2];
extern Game   g;
extern Tricks tricks;                         // manobras do manche: só com uma pessoa
extern const char *const pow_names[POW_COUNT];
extern const Rgb lane_rgb[NLANES];

static inline int soft(int k) { k = clampi(k, 0, 4096); return (k * k >> 12) * (12288 - 2 * k) >> 12; }   // sobe e assenta
static inline int *rock_of(Player *p) { return g.su.mode == M_COOP ? &pl[0].rock : &p->rock; }

void play_init(Player *p, int side, const uint8_t *chart, int diff, int bass);
void play_step(Player *p, uint32_t held, uint32_t down);
int  play_mult(const Player *p);
int  play_leds(const Player *p);              // 0..10: caminho até a próxima dobra
int  in_solo(int ms);
void play_trick(Player *p);                   // manobra que valeu: enche um pouco a garrafa
void say(Player *p, const char *s);

void board_draw(Player *p);
void lean_arrow(int z, int cx, int cy, int w, int d, int k);   // seta das manobras: w de meia largura, d para onde, k o brilho em 4.12
void hud_reset(void);               // música nova
void hud_draw(void);
void hud_load(int pins);              // a HUD na VRAM, com os bot�es da Barraca; 0: os da casa
void hud_pins(int z, int x, int y, int t);
void hud_curtain(int z, int side, int w);     // banda de w pontos presa na beirada: 0 esquerda, 1 direita
void entrance(void);                // a praça antes da música; qualquer botão pula
extern Rgb hud_light;               // luz da batida neste quadro; preto = nenhuma
