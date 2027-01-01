#pragma once
#include <stdint.h>
#include "scene.h"

#define SAVE_RECS 104

typedef struct {               // gravado no Memory Card, múltiplo de 128 bytes
	char     magic[4];
	uint16_t version, nrec;
	uint32_t contos;
	uint8_t  own[3];           // itens comprados por categoria (bits): instrumento, chapéu, fogueira
	Equip    equip;
	int16_t  av_offset;
	uint8_t  boss[2];          // duelo final vencido: solo, dupla
	uint8_t  speed, no_lyrics;   // no_lyrics: era enchimento, 0 nos cartões antigos
	struct { uint16_t hash; uint8_t stars[2]; } rec[SAVE_RECS];   // estrelas: 0 = não venceu
	uint8_t  silent;               // jogar sem ouvir: também era enchimento
	uint8_t  no_tricks;            // manobras do manche, idem
	uint8_t  own_pins, pins;       // bot�es da esteira: comprados (bits; o 0, da casa, � de todos) e em uso, idem
	uint8_t  pad2[64];
	uint32_t sum;
} Save;
_Static_assert(sizeof(Save) == 512, "Save");

extern Save save;
extern int  save_status;       // 1 = cartão em uso, 0 = sem cartão ou sem espaço

void save_init(void);          // antes de StartPAD
void save_load(void);
int  save_store(void);
uint8_t *save_stars(uint16_t hash, int career);
