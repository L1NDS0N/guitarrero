// Progresso no Memory Card (porta 1): bu00:GH3SERTAO, um bloco.
#include <stdio.h>
#include <string.h>
#include <psxapi.h>
#include <psxgpu.h>
#include "save.h"

#define PATH      "bu00:GH3SERTAO"
#define FREAD_    1
#define FWRITE_   2
#define FCREATE_  0x200

Save save;
int  save_status;

// Bloco do cartão: cabeçalho e ícone que a BIOS mostra, depois os dados.
static struct {
	char     magic[2];
	uint8_t  icon_type, blocks;
	uint16_t title[32];        // Shift-JIS de largura dupla
	uint8_t  reserved[28];
	uint16_t clut[16];
	uint8_t  icon[128];        // 16x16, 4 bits
	Save     data;
} file;
_Static_assert(sizeof(file) == 768, "arquivo do cartao");

static uint32_t checksum(const Save *s) {
	const uint8_t *p = (const uint8_t *) s;
	uint32_t h = 2166136261u;
	for (unsigned i = 0; i < sizeof(Save) - 4; i++) h = (h ^ p[i]) * 16777619u;
	return h;
}

static void defaults(void) {
	memset(&save, 0, sizeof(save));
	memcpy(save.magic, "GSRT", 4);
	save.version = 1;
	save.own[0] = save.own[1] = save.own[2] = save.own_pins = 1;
}

static void header(void) {
	static const char title[] = "GUITARRERO";
	static const char flame[16][17] = {
		"       1        ", "       11       ", "      112   1   ", "   1  1221 11   ", "   11 12221121  ", "  121112322121  ",
		"  1221223322221 ", " 12222333332221 ", " 12223334333221 ", " 12233344433321 ", " 12233444443321 ", "  1233444443321 ",
		"  122334443321  ", " 55122333322155 ", "  5555555555555 ", " 55   5555   55 "};
	memset(&file, 0, 256);
	file.magic[0] = 'S'; file.magic[1] = 'C';
	file.icon_type = 0x11; file.blocks = 1;
	for (int i = 0; title[i]; i++) {           // A-Z de largura dupla: 0x8260 + letra, bytes trocados
		uint16_t c = 0x8260 + (title[i] - 'A');
		file.title[i] = c >> 8 | c << 8;
	}
	static const uint16_t pal[6] = {0, 0x0011, 0x025f, 0x02ff, 0x5bff, 0x08aa};
	memcpy(file.clut, pal, sizeof(pal));
	for (int y = 0; y < 16; y++)
		for (int x = 0; x < 16; x++) {
			int c = flame[y][x] == ' ' ? 0 : flame[y][x] - '0';
			file.icon[y * 8 + x / 2] |= c << ((x & 1) * 4);
		}
}

void save_init(void) {
	InitCARD(1);
	StartCARD();
	_bu_init();
	ChangeClearPAD(0);
}

static int open_retry(int mode) {
	for (int i = 0; i < 3; i++) {
		int fd = open(PATH, mode);
		if (fd >= 0) return fd;
		_card_info(0);                         // cartão recém-colocado: a BIOS precisa reler o índice
		for (int k = 0; k < 6; k++) VSync(0);
		_card_load(0);
		for (int k = 0; k < 12; k++) VSync(0);
	}
	return -1;
}

void save_load(void) {
	defaults();
	int fd = open_retry(FREAD_);
	if (fd >= 0) {
		int n = read(fd, &file, sizeof(file));
		close(fd);
		if (n == sizeof(file) && !memcmp(file.data.magic, "GSRT", 4) && file.data.version == 1
			&& file.data.sum == checksum(&file.data) && file.data.nrec <= SAVE_RECS) {
			save = file.data;
			save_status = 1;
			printf("[SAVE] lido contos=%d\n", (int) save.contos);
			return;
		}
		printf("[SAVE] arquivo invalido, comecando do zero\n");
	} else
		printf("[SAVE] sem progresso gravado\n");
}

int save_store(void) {
	header();
	save.sum  = checksum(&save);
	file.data = save;
	int fd = open(PATH, FWRITE_);
	if (fd < 0) {
		fd = open(PATH, FCREATE_ | 1 << 16);   // cria com um bloco
		if (fd >= 0) close(fd);
		fd = open_retry(FWRITE_);
	}
	int n = -1;
	if (fd >= 0) {
		n = write(fd, &file, sizeof(file));
		close(fd);
	}
	save_status = n == sizeof(file);
	printf("[SAVE] %s contos=%d\n", save_status ? "gravado" : "FALHOU", (int) save.contos);
	return save_status;
}

uint8_t *save_stars(uint16_t hash, int career) {
	for (int i = 0; i < save.nrec; i++)
		if (save.rec[i].hash == hash) return &save.rec[i].stars[career];
	int i = save.nrec;
	if (i < SAVE_RECS) save.nrec++;
	else {                                     // cheio: sai o registro mais antigo
		memmove(&save.rec[0], &save.rec[1], sizeof(save.rec) - sizeof(save.rec[0]));
		i = SAVE_RECS - 1;
	}
	save.rec[i].hash = hash;
	save.rec[i].stars[0] = save.rec[i].stars[1] = 0;
	return &save.rec[i].stars[career];
}
