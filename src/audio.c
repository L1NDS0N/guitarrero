#include <stdio.h>
#include <psxcd.h>
#include <psxspu.h>
#include <psxapi.h>
#include <hwregs_c.h>
#include "audio.h"
#include "gfx.h"

/* ---------------------------------------------------------------- disco */

void cd_init(void) {
	SpuInit();
	CdInit();
	SpuSetCommonMasterVolume(0x3fff, 0x3fff);
	song_duck(0);
}

int cd_load(const char *path, void *dst, int max) {
	CdlFILE f;
	for (int tries = 0; tries < 4; tries++) {
		if (!CdSearchFile(&f, path))
			continue;
		if ((int) f.size > max) {
			printf("[CD] %s nao cabe (%d)\n", path, (int) f.size);
			return 0;
		}
		CdControlB(CdlSetloc, &f.pos, 0);
		CdRead((f.size + 2047) / 2048, (uint32_t *) dst, CdlModeSpeed);
		if (CdReadSync(0, 0) == 0)
			return f.size;
	}
	printf("[CD] falha ao ler %s\n", path);
	return 0;
}

/* ---------------------------------------------------------------- relógio
 * CdlGetlocP devolve a posição do subcanal Q (75 setores/s) e funciona em
 * CD-DA. CdlGetlocL NÃO: áudio não tem cabeçalho de setor (erro 0x80).
 * Entre leituras, a posição avança pelo VBlank e é corrigida aos poucos. */

#define VBLANK_US  16715     // NTSC progressivo: 263 linhas
#define SECTOR_US  13333

int clock_err_ms, clock_max_err_ms, clock_samples;

static CdlLOCINFOP loc;
static int     track, running, locked, pending, poll_wait;
static int32_t pos_us, issue_us;
static CdlLOC  resume_at;

static int bcd(int v) { return (v >> 4) * 10 + (v & 15); }

static void play_common(void) {
	running = 1;
	locked = pending = 0;
	poll_wait = 4;
}

void song_start(int t) {
	track = t;
	pos_us = 0;
	clock_err_ms = clock_max_err_ms = clock_samples = 0;
	uint8_t mode = CdlModeDA;
	uint8_t trk  = (t / 10) << 4 | (t % 10);
	CdControlB(CdlSetmode, &mode, 0);
	CdControlB(CdlPlay, &trk, 0);
	play_common();
}

void song_pause(void) {
	if (!running)
		return;
	running = 0;
	CdSync(0, 0);
	CdControlB(CdlGetlocP, 0, (uint8_t *) &loc);
	resume_at.minute = loc.minute;
	resume_at.second = loc.second;
	resume_at.sector = loc.sector;
	resume_at.track  = 0;
	CdControlB(CdlPause, 0, 0);
	CdSync(0, 0);
}

void song_resume(void) {
	uint8_t mode = CdlModeDA;
	CdControlB(CdlSetmode, &mode, 0);
	CdControlB(CdlSetloc, &resume_at, 0);
	CdControlB(CdlPlay, 0, 0);
	play_common();
}

void song_stop(void) {
	running = 0;
	CdSync(0, 0);
	CdControlB(CdlPause, 0, 0);
	CdSync(0, 0);
}

int song_ms(void)      { return pos_us / 1000; }
int song_running(void) { return running && locked; }

void song_duck(int on) {
	int v = on ? 0x2c00 : 0x5400;
	SpuSetCommonCDVolume(v, v);
}

void song_update(void) {
	if (!running)
		return;
	if (locked)
		pos_us += frame_dt * VBLANK_US;

	if (pending) {
		int st = CdSync(1, 0);
		if (st == CdlDiskError)
			pending = 0;
		else if (st == CdlComplete) {
			pending = 0;
			if (bcd(loc.track) == track && loc.index) {
				int32_t real = ((bcd(loc.track_minute) * 60 + bcd(loc.track_second)) * 75
					+ bcd(loc.track_sector)) * SECTOR_US + SECTOR_US / 2;
				int32_t err = real - issue_us;
				if (!locked || err > 80000 || err < -80000) {
					if (locked && pos_us > 1000000)   // no silêncio inicial o leitor ainda está se acomodando
						printf("[CLK] salto de %d ms\n", (int) (err / 1000));
					pos_us += err;
					locked = 1;
				} else {
					pos_us += err / 12;
					clock_err_ms = err / 1000;
					int a = clock_err_ms < 0 ? -clock_err_ms : clock_err_ms;
					if (++clock_samples > 20 && a > clock_max_err_ms)
						clock_max_err_ms = a;
				}
			}
		}
	}
	if (!pending && --poll_wait <= 0) {
		issue_us = pos_us;
		if (CdControl(CdlGetlocP, 0, (uint8_t *) &loc))
			pending = 1;
		poll_wait = locked ? 6 : 1;
	}
}

/* ---------------------------------------------------------------- SPU */

typedef struct { uint32_t off, size, rate, pad; } SfxEntry;

static uint32_t sfx_addr[SFX_COUNT];
static uint16_t sfx_pitch[SFX_COUNT];
static int      off_timer[5], miss_voice, miss_gap, star_t;

#define V_MISS 0             // vozes 0..3, revezadas
#define V_BOO  4
#define V_AMB  5
#define V_SP   6
#define V_OVER 7
#define V_GO   8
#define V_SNAP 9
#define V_WRONG 10

/* Reverberação da própria SPU, no som do CD: o "salão" da tabela da Sony. Ocupa o fim da memória de som. */
#define HALL_BYTES 0xade0
static const uint16_t hall[32] = {
	0x01a5, 0x0139, 0x6000, 0x5000, 0x4c00, 0xb800, 0xbc00, 0xc000, 0x6000, 0x5c00, 0x15ba, 0x11bb, 0x14c2, 0x10bd, 0x11bc, 0x0dc1,
	0x11c0, 0x0dc3, 0x0dc0, 0x09c1, 0x0bc4, 0x07c1, 0x0a00, 0x06cd, 0x09c2, 0x05c1, 0x05c0, 0x041a, 0x0274, 0x013a, 0x8000, 0x8000
};
static int wide, wide_vol;

// Espera também o canal de DMA soltar: só pelo sinal da SPU, o PCSX ReARMed ignorava a remessa seguinte e o jogo ficava sem efeitos
static void spu_put(uint32_t addr, const uint32_t *data, int n) {
	SpuSetTransferStartAddr(addr);
	SpuWrite(data, n);
	SpuIsTransferCompleted(SPU_TRANSFER_WAIT);
	for (int i = 0; i < 0x100000 && (DMA_CHCR(4) >> 24 & 1); i++);
}

static void wide_init(void) {
	static const uint32_t zero[256];
	SPU_REVERB_VOL_L = SPU_REVERB_VOL_R = 0;
	SpuSetTransferMode(SPU_TRANSFER_BY_DMA);
	for (uint32_t a = 0x80000 - HALL_BYTES; a < 0x80000; a += sizeof(zero)) {   // sem isto, sai o lixo que estava lá
		uint32_t n = 0x80000 - a < sizeof(zero) ? 0x80000 - a : sizeof(zero);
		spu_put(a, zero, n);
	}
	for (int i = 0; i < 32; i++) ((volatile uint16_t *) 0x1f801dc0)[i] = hall[i];
	SpuSetReverbAddr(0x80000 - HALL_BYTES);
	SPU_REVERB_ON1 = SPU_REVERB_ON2 = 0;       // os efeitos saem secos; só a música entra
	SPU_CTRL |= 0x0080;
}

void sfx_wide(int on) { wide = on; }

void sfx_upload(const uint32_t *pak) {
	wide_init();
	const SfxEntry *e = (const SfxEntry *) (pak + 4);
	uint32_t addr = 0x1040;
	SpuSetTransferMode(SPU_TRANSFER_BY_DMA);
	for (int i = 0; i < SFX_COUNT; i++) {
		int size = (e[i].size + 63) & ~63;
		spu_put(addr, (const uint32_t *) ((const uint8_t *) pak + e[i].off), size);
		sfx_addr[i]  = addr;
		sfx_pitch[i] = getSPUSampleRate(e[i].rate);
		addr += size;
	}
}

static void voice(int ch, int id, int pitch, int vl, int vr) {
	SpuSetKey(0, 1 << ch);
	SPU_CH_FREQ(ch)  = pitch;
	SPU_CH_ADDR(ch)  = getSPUAddr(sfx_addr[id]);
	SPU_CH_VOL_L(ch) = vl;
	SPU_CH_VOL_R(ch) = vr;
	SPU_CH_ADSR1(ch) = 0x00ff;
	SPU_CH_ADSR2(ch) = 0x000d;       // sustenta; solta em ~150 ms
	SpuSetKey(1, 1 << ch);
}

// Cada erro sai com outro tom e outra posição: parece gente diferente vaiando.
void sfx_miss(void) {
	if (miss_gap > 0)
		return;
	static int who;                            // um dos três gritos, nunca o de antes; metade das vezes, num filtro de voz (igual a scream em web/js/sound.js)
	who = (who + 1 + rnd() % 2) % 3;
	int cry   = SFX_MISS + who * CRY_VOICES + (rnd() % 2 ? 1 + rnd() % (CRY_VOICES - 1) : 0);
	printf("[VAIA] %d\n", cry - SFX_MISS);
	int pitch = sfx_pitch[cry] * (3350 + (int) (rnd() % 1800)) >> 12;
	int pan   = rnd() % 0x1800;
	voice(V_MISS + miss_voice, cry, pitch, (0x3600 - pan) * 4 / 5, (0x1e00 + pan) * 4 / 5);
	off_timer[miss_voice] = 50 + rnd() % 25;
	miss_voice = (miss_voice + 1) & 3;
	miss_gap = 20;
	voice(V_WRONG, SFX_WRONG, sfx_pitch[SFX_WRONG], 0x2000, 0x2000);      // a nota errada, embaixo do grito
}

void sfx_snap(void) {
	voice(V_SNAP, SFX_SNAP, sfx_pitch[SFX_SNAP], 0x3400, 0x3400);
}

void sfx_boo(void) {
	voice(V_BOO, SFX_MISS2, sfx_pitch[SFX_MISS2], 0x2666, 0x2666);
}

void sfx_play(int id) {
	if (id == SFX_STARPOWER) star_t = 0;
	voice(id == SFX_STARPOWER ? V_SP : V_OVER, id, sfx_pitch[id], 0x3a00, 0x3a00);
}

void sfx_go(int on) {
	if (on) voice(V_GO, SFX_TACA, sfx_pitch[SFX_TACA], 0x3a00, 0x3a00);
	else    SpuSetKey(0, 1 << V_GO);
}

void sfx_star(void) {
	sfx_play(SFX_STARPOWER);
	star_t = 1;
}

/* Fogo azul: o estalo do vidro sai inteiro, a fala entra, e o uivo fica baixo até ela acabar. Os tempos são os de tools/gritos.py, em quadros. */
#define SAY_AT   8
#define SAY_END  81
#define RISE     21
static void star_update(void) {
	if (!star_t) return;
	int was = star_t, vol = 0x3a00;
	star_t += frame_dt;
	if (was < SAY_AT && star_t >= SAY_AT) voice(V_GO, SFX_ALMA, sfx_pitch[SFX_ALMA], 0x3a00, 0x3a00);
	if (star_t >= SAY_AT) vol = star_t < SAY_END ? 0x1a00 : 0x1a00 + 0x2000 * (star_t - SAY_END) / RISE;
	if (vol >= 0x3a00 && star_t >= SAY_END) { vol = 0x3a00; star_t = 0; }
	SPU_CH_VOL_L(V_SP) = SPU_CH_VOL_R(V_SP) = vol;
}

void sfx_ambience(int on) {
	static int playing;
	if (on == playing)
		return;
	playing = on;
	if (on)
		voice(V_AMB, SFX_AMBIENCE, sfx_pitch[SFX_AMBIENCE], 0x2400, 0x2400);
	else
		SpuSetKey(0, 1 << V_AMB);
}

void sfx_update(void) {
	int to = wide ? 0x3000 : 0, step = 0x140 * frame_dt;
	if (wide_vol != to) {                      // entra e sai de mansinho
		if (!wide_vol) SpuSetCommonCDReverb(1);
		wide_vol = wide_vol < to ? (wide_vol + step > to ? to : wide_vol + step) : (wide_vol - step < to ? to : wide_vol - step);
		SPU_REVERB_VOL_L = SPU_REVERB_VOL_R = wide_vol;
		if (!wide_vol) SpuSetCommonCDReverb(0);
	}
	star_update();
	miss_gap -= frame_dt;
	for (int i = 0; i < 4; i++)
		if (off_timer[i] > 0 && (off_timer[i] -= frame_dt) <= 0)
			SpuSetKey(0, 1 << (V_MISS + i));
}
