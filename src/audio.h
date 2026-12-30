#pragma once
#include <stdint.h>

// Leitura do disco e relógio mestre (CD-DA)
void cd_init(void);
int  cd_load(const char *path, void *dst, int max);   // bytes lidos, 0 = erro
void song_start(int track);
void song_pause(void);
void song_resume(void);
void song_stop(void);
void song_update(void);      // uma vez por quadro, logo após o VBlank
int  song_ms(void);          // posição interpolada na faixa
int  song_running(void);
void song_duck(int on);      // abaixa a música enquanto o jogador erra
extern int clock_err_ms;     // último erro medido (setor real - relógio)
extern int clock_max_err_ms;
extern int clock_samples;

// Efeitos curtos na SPU
enum { SFX_AMBIENCE, SFX_STARPOWER, SFX_GAMEOVER, SFX_TACA, SFX_BLUE, SFX_SNAP, SFX_WRONG, SFX_MISS,
	CRY_VOICES = 8, SFX_MISS2 = SFX_MISS + CRY_VOICES, SFX_COUNT = SFX_MISS + 3 * CRY_VOICES };      // cada um dos três gritos: puro e nos sete filtros de voz
void sfx_upload(const uint32_t *pak);
void sfx_miss(void);
void sfx_snap(void);         // corda arrebentando
void sfx_boo(void);          // a vaia inteira
void sfx_play(int id);
void sfx_ambience(int on);
void sfx_go(int on);         // "taca o pau, doido!" como foi gravado, no fim de jogo; 0 cala
void sfx_star(void);         // a garrafa quebra, e a alma penada fala, arrastando corrente na ventania: o som do fogo azul
void sfx_wide(int on);       // a música se abre no modo azul
void sfx_update(void);
