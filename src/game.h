#pragma once
#include <stdint.h>

#define NDIFF 5                // Fácil, Médio, Difícil, Expert e 6 Cordas
#define D_SIX 4
#define NLANES 6

typedef struct {               // SONGS.BIN: cabeçalho e uma entrada por música
	char     magic[4];
	uint32_t count;
	uint8_t  ncat, pad[7];
	char     disc[32], cat[6][32];   // nome do disco e das categorias (abas do menu)
} SongsHeader;
_Static_assert(sizeof(SongsHeader) == 240, "SongsHeader");

typedef struct {
	char     title[40], artist[32];
	uint8_t  track, diffs;
	uint16_t has_bass;
	uint32_t length_ms;
	uint16_t notes[NDIFF];
	uint8_t  category, pad2[5];
} SongEntry;
_Static_assert(sizeof(SongEntry) == 96, "SongEntry");

typedef struct {               // .CHT
	uint32_t ms;
	uint16_t sustain;
	uint8_t  mask, flags;
} Note;
#define NF_HOPO   1
#define NF_SP     2
#define NF_SP_END 4

typedef struct {
	char     magic[4];
	uint16_t version, pad;
	uint32_t length_ms;
	struct { uint32_t off, count; } diff[NDIFF], beats, solos, bass[NDIFF];
	uint32_t has_bass;
} ChartHeader;
_Static_assert(sizeof(ChartHeader) == 112, "ChartHeader");

enum { M_SOLO, M_COOP, M_BATTLE };
enum { BOSS_NONE, BOSS_LOBO, BOSS_MULA };

typedef struct {               // o que as telas pedem para a partida
	int mode, diff[2];
	int bass;                  // Jogo Rápido: quem joga sozinho toca o baixo
	int cpu2;                  // jogador 2 controlado pela CPU
	int boss;                  // BOSS_*: quem aparece no centro da Batalha
	int merge;                 // os dois controles tocam o braço 1 (duelo final da dupla)
	int sudden;                // Morte Súbita
} Setup;

typedef struct __attribute__((packed)) {   // .LYR (PSXLYRIC), feito por tools/pipeline/lyrics_baker.py
	uint16_t count;
	struct __attribute__((packed)) { uint32_t start, end; char text[48]; } line[146];
} Lyrics;
_Static_assert(sizeof(Lyrics) <= 8192, "Lyrics");
extern const Lyrics *lyrics;   // letra da música atual

typedef struct {
	int score, hits, misses, total, best, stars, pct, rock;
} Result;

typedef struct {
	Result p[2];
	int failed, winner;        // winner: 0, 1 ou -1 (empate); só na Batalha
} Outcome;

enum { END_FINISHED, END_FAILED, END_QUIT, END_RESTART };

// Bits internos: 0..5 = pistas (5 = Quadrado, a roxa)
#define BTN_SQ    (1 << 5)
#define BTN_SP    (1 << 17)
#define BTN_START (1 << 6)
#define BTN_UP    (1 << 7)
#define BTN_DOWN  (1 << 8)
#define BTN_LEFT  (1 << 9)
#define BTN_RIGHT (1 << 10)
#define BTN_CROSS (1 << 11)
#define BTN_CIRC  (1 << 12)
#define BTN_TRI   (1 << 13)
#define BTN_L1    (1 << 14)
#define BTN_R1    (1 << 15)
#define BTN_SEL   (1 << 16)
extern uint32_t pads_held[2], pads_down[2];
extern uint32_t pad_held, pad_down;   // os dois controles somados: menus e jogo solo
extern int stick[2], stick_on;         // manches do controle 1, só de lado (-128 a 127), e se ele os tem
void pad_update(void);

extern int av_offset_ms;       // ajuste de atraso da TV
extern const char *const diff_names[NDIFF];
extern int speed_sel;          // velocidade da esteira: índice de speed_name
extern const char *const speed_name[3];
int game_play(const SongEntry *song, const uint8_t *chart, const Setup *setup, Outcome *out, int again);   // again: recomeço, sem a praça
