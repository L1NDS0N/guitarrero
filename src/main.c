// Guitarrêro: boot, controles e fluxo entre as telas.
#include <stdio.h>
#include <string.h>
#include <psxapi.h>
#include <psxpad.h>
#include "version.h"
#include "ui.h"
#include "save.h"
#include "gfx.h"
#include "play.h"
#include "scene.h"
#include "audio.h"

#define IO_BYTES  (512 * 1024)

static uint32_t  io[IO_BYTES / 4];           // texturas, sons e depois o chart
static uint32_t  songs_raw[(sizeof(SongsHeader) + MAX_SONGS * 96 + 2048) / 4];
const SongsHeader *songs_head;
SongEntry *songs;
int nsongs, frames_since;
int av_offset_ms;

/* ---------------------------------------------------------------- controle */

uint32_t pad_held, pad_down, pads_held[2], pads_down[2];
int stick[2], stick_on;
static uint8_t pad_buf[2][34];

void pad_update(void) {
	static const struct { uint16_t raw; uint32_t out; } map[] = {
		{PAD_L2, 1 << 0}, {PAD_L1, 1 << 1 | BTN_L1}, {PAD_R1, 1 << 2 | BTN_R1}, {PAD_R2, 1 << 3}, {PAD_CROSS, 1 << 4 | BTN_CROSS}, {PAD_SQUARE, BTN_SQ},
		{PAD_SELECT, BTN_SP | BTN_SEL}, {PAD_UP, BTN_SP | BTN_UP}, {PAD_DOWN, BTN_DOWN}, {PAD_LEFT, BTN_LEFT},
		{PAD_RIGHT, BTN_RIGHT}, {PAD_START, BTN_START}, {PAD_CIRCLE, BTN_CIRC}, {PAD_TRIANGLE, BTN_TRI},
	};
	for (int k = 0; k < 2; k++) {
		const PADTYPE *p = (const PADTYPE *) pad_buf[k];
		uint32_t h = 0;
		if (p->stat == 0 && p->type != PAD_ID_MOUSE)
			for (int i = 0; i < (int) (sizeof(map) / sizeof(map[0])); i++)
				if (!(p->btn & map[i].raw))
					h |= map[i].out;
		pads_down[k] = h & ~pads_held[k];
		pads_held[k] = h;
	}
	const PADTYPE *p = (const PADTYPE *) pad_buf[0];
	stick_on = p->stat == 0 && (p->type == PAD_ID_ANALOG || p->type == PAD_ID_ANALOG_STICK);
	stick[0] = stick_on ? p->ls_x - 128 : 0;
	stick[1] = stick_on ? p->rs_x - 128 : 0;
	pad_down = pads_down[0] | pads_down[1];
	pad_held = pads_held[0] | pads_held[1];
}

/* ---------------------------------------------------------------- telas */

static void loading(const char *s) {
	for (int i = 0; i < 2; i++) {
		gfx_begin();
		text(Z_UI, FONT_L, 256, 104, TXT_CENTER, s, RGB(140, 100, 50));
		gfx_end();
	}
}

void idle_frame(void) {
	gfx_end();
	sfx_update();
	frames_since += frame_dt;
}

void screen_begin(const char *name) {
	printf("[TELA] %s\n", name);
	frames_since = 0;
	pad_down = pads_down[0] = pads_down[1] = 0;
}

int auto_done(uint32_t mask) {
#ifdef AUTOPLAY
	if (frames_since > 420) return 1;
#endif
	return frames_since > 30 && (pad_down & mask);
}

static void halt(const char *s) {
	printf("[ERRO] %s\n", s);
	for (;;) loading(s);
}

// Toca uma música (ou o duelo final, sel == nsongs), paga os contos e grava o progresso.
static uint32_t lyr_buf[2048];                // 8 KB
const Lyrics *lyrics = (const Lyrics *) lyr_buf;

static void play(int item, int career, int sel, Setup su) {
	int duel = career >= 0 && sel == nsongs, s = duel ? nsongs - 1 : sel;
	if (duel) {
		su.mode  = M_BATTLE;
		su.boss  = career ? BOSS_MULA : BOSS_LOBO;
		su.cpu2  = 1;
		su.merge = career;                     // a dupla divide o braço contra a Mula
		su.diff[1] = su.diff[0];
	}
	su.bass &= songs[s].has_bass;              // a escolha fica; sem baixo na música, vale a guitarra
	sfx_ambience(0);
	loading("ACENDENDO A FOGUEIRA...");
	char path[32];
	sprintf(path, "\\CHARTS\\SONG%02d.CHT;1", s);
	if (!cd_load(path, io, sizeof(io)) || memcmp(io, "PSXC", 4) || ((const uint16_t *) io)[2] != 3)
		return;
	path[14] = 0;                              // \\CHARTS\\SONGnn
	strcat(path, ".LYR;1");
	int n = cd_load(path, lyr_buf, sizeof(lyr_buf));
	if (n < 2 || lyrics->count > 146 || n < 2 + lyrics->count * 56) lyr_buf[0] = 0;
	printf("[LETRA] versos=%d\n", lyrics->count);
	Outcome o;
	int end = END_FINISHED;
	do {
		end = game_play(&songs[s], (const uint8_t *) io, &su, &o, end == END_RESTART);
		const Result *a = &o.p[0], *b = &o.p[1];
		printf("[FIM] fim=%d acertos=%d/%d pct=%d estrelas=%d pontos=%d maxerr=%d\n",
			end, a->hits, a->total, a->pct, a->stars, a->score, clock_max_err_ms);
		if (su.mode != M_SOLO)
			printf("[FIM2] modo=%d acertos=%d/%d pontos=%d rock=%d,%d vencedor=%d\n", su.mode, b->hits, b->total, b->score, a->rock, b->rock, o.winner);
		if (end == END_FAILED && game_over(&o)) end = END_RESTART;
	} while (end == END_RESTART);
	if (end != END_FINISHED) return;

	int won = su.mode != M_BATTLE || !o.winner;
	int stars = su.mode == M_COOP ? (o.p[0].stars + o.p[1].stars) / 2 : o.p[0].stars;
	int pay = !won ? 10 : duel ? 500 : su.mode == M_BATTLE ? 100 : stars * (10 + su.diff[0] * 10);
	int encore = 0, night = 0, first_boss = 0;
	if (career >= 0 && won) {
		int had_enc = s + 1 < nsongs ? career_song_open(career, s + 1) : 1, had_boss = career_boss_open(career);
		int enc = -1, enc_was = 0;
		for (int i = s; i < nsongs && enc < 0; i++) if (career_is_encore(i)) enc = i;
		if (enc >= 0) enc_was = career_song_open(career, enc);
		if (duel) {
			first_boss = !save.boss[career];
			save.boss[career] = 1;
		} else {
			uint8_t *st = song_stars(s, career);
			if (stars > *st) *st = stars;
			encore = enc >= 0 && enc != s && !enc_was && career_song_open(career, enc);
			night  = s + 1 < nsongs ? !encore && !had_enc && career_song_open(career, s + 1) : had_boss ? 0 : 2;
		}
	}
	save.contos = clampi(save.contos + pay, 0, 999999);
	save.av_offset = av_offset_ms;
	save.speed = speed_sel;
	save_store();
	results(&songs[s], &su, &o, pay);
	if (encore)     notice("BIS! BIS! BIS!", "A roda pediu mais uma: m\xFAsica encore liberada");
	if (night == 1) notice("Amanheceu!", "A pr\xF3xima noite est\xE1 aberta");
	if (night == 2) notice("Sil\xEAncio no mato...", career ? "A Mula sem Cabe\xE7" "a quer duelo" : "O Lobisomem quer duelo");
	if (first_boss) notice("LENDA DO SERT\xC3O!", career ? "A Mula virou montaria. Carreira completa!" : "O Lobisomem pediu arrego. Carreira completa!");
}

static int shows(void) { return save.no_lyrics | save.silent << 1 | save.no_tricks << 2; }   // o que a pausa liga e desliga

int main(void) {
	gfx_init();
	cd_init();
	save_init();
	InitPAD(pad_buf[0], 34, pad_buf[1], 34);
	StartPAD();
	ChangeClearPAD(0);

	if (!cd_load("\\TEX.PAK;1", io, sizeof(io))) for (;;) printf("[ERRO] TEX.PAK\n"), VSync(0);
	gfx_upload_pak(io);
	hud_load(0);                               // depois: a HUD nova entra por cima da antiga
	loading("CATANDO LENHA...");
	if (!cd_load("\\SFX.PAK;1", io, sizeof(io))) halt("SEM SFX.PAK");
	sfx_upload(io);
	if (!cd_load("\\SONGS.BIN;1", songs_raw, sizeof(songs_raw))) halt("SEM SONGS.BIN");
	songs_head = (const SongsHeader *) songs_raw;
	nsongs = songs_head->count;
	songs  = (SongEntry *) (songs_head + 1);
	printf("[BOOT] %d musicas, %d categorias, versao %s\n", nsongs, songs_head->ncat, VERSION);

	save_load();
	equip = save.equip;
	hud_load(save.pins);
	av_offset_ms = save.av_offset;
	speed_sel = save.speed % 3;

	int show_was = shows();
	int item = MI_QUICK, sel[MI_COUNT] = {0};
	Setup base[MI_COUNT];
	memset(base, 0, sizeof(base));
	for (int i = 0; i < MI_COUNT; i++) {
#ifdef AUTOPLAY
		base[i].diff[0] = base[i].diff[1] = 3;
#else
		base[i].diff[0] = base[i].diff[1] = 1;
#endif
	}
	base[MI_DUPLA].mode = base[MI_COOP].mode = M_COOP;
	base[MI_BATTLE] = (Setup) {.mode = M_BATTLE, .diff = {base[0].diff[0], base[0].diff[0]}, .cpu2 = 1, .boss = BOSS_LOBO};
	for (;;) {
		main_menu(&item);
		if (item == MI_SHOP) { shop(); continue; }
		int career = item == MI_SOLO ? 0 : item == MI_DUPLA ? 1 : -1;
		while (career >= 0 ? career_select(career, &sel[item], &base[item]) : song_select(base[item].mode, &sel[item], &base[item])) {
			play(item, career, sel[item], base[item]);
			sfx_ambience(1);
		}
		if (save.av_offset != av_offset_ms || save.speed != speed_sel || show_was != shows()) {
			save.av_offset = av_offset_ms;
			save.speed = speed_sel;
			show_was = shows();
			save_store();
		}
	}
}
