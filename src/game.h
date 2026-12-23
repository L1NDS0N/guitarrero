#pragma once
#include <stdint.h>

typedef struct {               // SONGS.BIN
	char     title[40], artist[32];
	uint8_t  track, diffs;
	uint16_t pad;
	uint32_t length_ms;
	uint16_t notes[4];
	uint8_t  pad2[8];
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
	struct { uint32_t off, count; } diff[4], beats, solos;
	uint32_t pad2;
} ChartHeader;
_Static_assert(sizeof(ChartHeader) == 64, "ChartHeader");

typedef struct {
	int score, hits, misses, total, best, stars, pct, failed;
} Result;

enum { END_FINISHED, END_FAILED, END_QUIT, END_RESTART };

// Bits internos: 0..4 = pistas
#define BTN_SP    (1 << 5)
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
extern uint32_t pad_held, pad_down;
void pad_update(void);

extern int av_offset_ms;       // ajuste de atraso da TV
extern const char *const diff_names[4];
int game_play(const SongEntry *song, const uint8_t *chart, int diff, Result *out);
