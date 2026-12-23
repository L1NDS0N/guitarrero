// Guitarrêro: boot, menu de músicas, Game Over e resultados.
#include <stdio.h>
#include <string.h>
#include <psxapi.h>
#include <psxpad.h>
#include "version.h"
#include "game.h"
#include "gfx.h"
#include "scene.h"
#include "audio.h"

#define MAX_SONGS 98
#define IO_BYTES  (400 * 1024)

static uint32_t  io[IO_BYTES / 4];           // texturas, sons e depois o chart
static uint32_t  songs_raw[(16 + MAX_SONGS * 96 + 2048) / 4];
static SongEntry *songs;
static int       nsongs;
int av_offset_ms;

/* ---------------------------------------------------------------- controle */

uint32_t pad_held, pad_down;
static uint8_t pad_buf[2][34];

void pad_update(void) {
	static const struct { uint16_t raw; uint32_t out; } map[] = {
		{PAD_L2, 1 << 0}, {PAD_L1, 1 << 1 | BTN_L1}, {PAD_R1, 1 << 2 | BTN_R1}, {PAD_R2, 1 << 3}, {PAD_CROSS, 1 << 4 | BTN_CROSS},
		{PAD_SELECT, BTN_SP | BTN_SEL}, {PAD_UP, BTN_SP | BTN_UP}, {PAD_DOWN, BTN_DOWN}, {PAD_LEFT, BTN_LEFT},
		{PAD_RIGHT, BTN_RIGHT}, {PAD_START, BTN_START}, {PAD_CIRCLE, BTN_CIRC}, {PAD_TRIANGLE, BTN_TRI},
	};
	const PADTYPE *p = (const PADTYPE *) pad_buf[0];
	uint32_t h = 0;
	if (p->stat == 0 && p->type != PAD_ID_MOUSE)
		for (int i = 0; i < (int) (sizeof(map) / sizeof(map[0])); i++)
			if (!(p->btn & map[i].raw))
				h |= map[i].out;
	pad_down = h & ~pad_held;
	pad_held = h;
}

/* ---------------------------------------------------------------- telas */

static void loading(const char *s) {
	for (int i = 0; i < 2; i++) {
		gfx_begin();
		text(Z_UI, FONT_L, 256, 104, TXT_CENTER, s, RGB(140, 100, 50));
		gfx_end();
	}
}

static int frames_since;               // vblanks na tela atual
static void idle_frame(void) {
	gfx_end();
	sfx_update();
	frames_since += frame_dt;
}

static int menu(int *sel, int *diff) {
	#define ROWS 6
	char t[64];
	SceneState sc = {.mult = 2, .zoom = 600, .haunt = 1};
	int top = 0, open = 0;
	scene_reset(600);
	sfx_ambience(1);
	frames_since = 0;
	for (;;) {
		pad_update();
		if (pad_down & BTN_UP)   *sel = (*sel + nsongs - 1) % nsongs;
		if (pad_down & BTN_DOWN) *sel = (*sel + 1) % nsongs;
		const SongEntry *s = &songs[*sel];
		if (pad_down & BTN_LEFT)  do *diff = (*diff + 3) & 3; while (!(s->diffs >> *diff & 1));
		if (pad_down & BTN_RIGHT) do *diff = (*diff + 1) & 3; while (!(s->diffs >> *diff & 1));
		while (!(s->diffs >> *diff & 1)) *diff = (*diff + 3) & 3;
		if (pad_down & BTN_L1) av_offset_ms = clampi(av_offset_ms - 5, -200, 300);
		if (pad_down & BTN_R1) av_offset_ms = clampi(av_offset_ms + 5, -200, 300);
		int go = pad_down & (BTN_CROSS | BTN_START);
#ifdef AUTOPLAY
		go = frames_since > 300;
#endif
		if (go) return 1;

		if (*sel < top) top = *sel;
		if (*sel >= top + ROWS) top = *sel - ROWS + 1;
		open += (0 - open) / 4;

		gfx_begin();
		scene_draw(&sc);
		spr_draw(Z_UI, SPR_LOGO, 132, 6 + (isin(frame_no * 20) * 2 >> 12), 248, 60, WHITE, 0);
		panel(Z_PANEL, 12, 70, 312, 148);
		for (int i = 0; i < ROWS && top + i < nsongs; i++) {
			int y = 82 + i * 15, on = top + i == *sel;
			if (on) rect_f(Z_PANEL - 1, 22, y - 1, 292, 15, RGB(178, 52, 28), 0);
			text_ex(Z_UI, on ? FONT_S : FONT_S | FONT_INK, 28, y, TXT_LEFT, songs[top + i].title, on ? RGB(128, 120, 100) : INKC, 256, 280);
		}
		if (top > 0) text(Z_UI, FONT_S | FONT_INK, 306, 78, TXT_RIGHT, "^", INKC);
		if (top + ROWS < nsongs) text(Z_UI, FONT_S | FONT_INK, 306, 158, TXT_RIGHT, "v", INKC);
		rect_f(Z_PANEL - 1, 24, 174, 288, 1, RGB(26, 16, 14), 0);
		sprintf(t, "%s  %d:%02d", s->artist, (int) s->length_ms / 60000, (int) s->length_ms / 1000 % 60);
		text_ex(Z_UI, FONT_S | FONT_INK, 28, 175, TXT_LEFT, t, RGB(170, 110, 90), 256, 280);
		sprintf(t, "< %s >  %d notas", diff_names[*diff], s->notes[*diff]);
		text(Z_UI, FONT_S | FONT_INK, 28, 188, TXT_LEFT, t, INKC);

		text(Z_UI, FONT_S, 506, 4, TXT_RIGHT, VERSION, RGB(70, 66, 72));
		panel(Z_PANEL, 332, 70, 172, 148);
		spr_draw(Z_UI, SPR_PIC_L, 342, 82, 76, 124, WHITE, 0);
		spr_draw(Z_UI, SPR_PIC_R, 418, 82, 76, 124, WHITE, 0);
		sprintf(t, "X: tocar    Setas: escolher    L1/R1: atraso da TV %d ms", av_offset_ms);
		text(Z_UI, FONT_S, 256, 221, TXT_CENTER, t, RGB(120, 104, 84));
		idle_frame();
	}
}

static void wait_or_auto(int *done, uint32_t mask) {
	if (frames_since > 30 && (pad_down & mask)) *done = 1;
#ifdef AUTOPLAY
	if (frames_since > 420) *done = 1;
#endif
}

static int game_over(const Result *r) {
	SceneState sc = {.mult = 0, .dead = 1, .scared = 1, .zoom = 900};
	int done = 0;
	char t[48];
	sfx_boo();
	frames_since = 0;
	int slam = 0;
	while (!done) {
		pad_update();
		if (frames_since > 30 && (pad_down & BTN_CIRC)) return 0;
		wait_or_auto(&done, BTN_CROSS | BTN_START);
		if (!slam && frames_since > 40) { slam = 1; sfx_play(SFX_GAMEOVER); }
		int sh = slam && frames_since < 56 ? (frames_since & 2 ? 3 : -3) : 0;
		gfx_begin();
		scene_draw(&sc);
		if (slam) {
			panel(Z_PANEL, 20, 70 + sh, 472, 122);
			text(Z_UI, FONT_L | FONT_INK, 256, 90 + sh, TXT_CENTER, "CORREU PRA DENTRO", RGB(200, 70, 50));
			text(Z_UI, FONT_L | FONT_INK, 256, 114 + sh, TXT_CENTER, "DE CASA!", RGB(200, 70, 50));
			sprintf(t, "Aguentou %d de %d notas", r->hits, r->total);
			text(Z_UI, FONT_S | FONT_INK, 256, 142, TXT_CENTER, t, INKC);
			text(Z_UI, FONT_S | FONT_INK, 256, 158, TXT_CENTER, "X: tentar de novo    Bola: sair", INKC);
		}
		idle_frame();
	}
	return 1;
}

static void results(const SongEntry *s, int diff, const Result *r) {
	SceneState sc = {.mult = 3, .zoom = 600, .haunt = 1};
	int done = 0;
	char t[64];
	const char *title = r->pct >= 95 ? "Lenda do Sert\xE3o" : r->pct >= 80 ? "Cabra da Peste"
		: r->pct >= 60 ? "Tocador de Viola" : "Assombrou at\xE9 os cachorro";
	sfx_ambience(1);
	frames_since = 0;
	while (!done) {
		pad_update();
		wait_or_auto(&done, BTN_CROSS | BTN_START);
		gfx_begin();
		scene_draw(&sc);
		panel(Z_PANEL, 40, 14, 432, 206);
		text_ex(Z_UI, FONT_S | FONT_INK, 256, 27, TXT_CENTER, s->title, INKC, 256, 400);
		text(Z_UI, FONT_S | FONT_INK, 256, 41, TXT_CENTER, diff_names[diff], RGB(170, 110, 90));
		for (int i = 0; i < 5; i++) {
			int t0 = frames_since - 20 - i * 14, on = i < r->stars && t0 > 0;
			int g = on && t0 < 10 ? 10 - t0 : 0;
			spr_draw(Z_UI, on ? SPR_STAR_ON : SPR_STAR_OFF, 126 + i * 54 - g, 58 - g / 2, 48 + g * 2, 30 + g, WHITE, 0);
		}
		text(Z_UI, FONT_L | FONT_INK, 256, 94, TXT_CENTER, title, RGB(200, 70, 50));
		rect_f(Z_PANEL - 1, 70, 121, 372, 1, RGB(26, 16, 14), 0);
		static const char *const lab[4] = {"Pontos", "Acertos", "Precis\xE3o", "Maior sequ\xEAncia"};
		for (int i = 0; i < 4; i++) {
			if (i == 0) sprintf(t, "%d", r->score);
			if (i == 1) sprintf(t, "%d / %d", r->hits, r->total);
			if (i == 2) sprintf(t, "%d%%", r->pct);
			if (i == 3) sprintf(t, "%d", r->best);
			text(Z_UI, FONT_S | FONT_INK, 80, 128 + i * 15, TXT_LEFT, lab[i], INKC);
			text(Z_UI, FONT_S | FONT_INK, 432, 128 + i * 15, TXT_RIGHT, t, INKC);
		}
		text(Z_UI, FONT_S | FONT_INK, 256, 189, TXT_CENTER, "X: voltar", RGB(170, 110, 90));
		idle_frame();
	}
}

static void halt(const char *s) {
	printf("[ERRO] %s\n", s);
	for (;;) loading(s);
}

int main(void) {
	gfx_init();
	cd_init();
	InitPAD(pad_buf[0], 34, pad_buf[1], 34);
	StartPAD();
	ChangeClearPAD(0);

	if (!cd_load("\\TEX.PAK;1", io, sizeof(io))) for (;;) printf("[ERRO] TEX.PAK\n"), VSync(0);
	gfx_upload_pak(io);
	loading("CATANDO LENHA...");
	if (!cd_load("\\SFX.PAK;1", io, sizeof(io))) halt("SEM SFX.PAK");
	sfx_upload(io);
	if (!cd_load("\\SONGS.BIN;1", songs_raw, sizeof(songs_raw))) halt("SEM SONGS.BIN");
	nsongs = songs_raw[1];
	songs  = (SongEntry *) (songs_raw + 4);
	printf("[BOOT] %d musicas, versao %s\n", nsongs, VERSION);

	int sel = 0, diff = 1;
#ifdef AUTOPLAY
	diff = 3;
#endif
	for (;;) {
		menu(&sel, &diff);
		sfx_ambience(0);
		loading("ACENDENDO A FOGUEIRA...");
		char path[32];
		sprintf(path, "\\CHARTS\\SONG%02d.CHT;1", sel);
		if (!cd_load(path, io, sizeof(io)) || memcmp(io, "PSXC", 4))
			continue;
		Result r;
		int end;
		do {
			end = game_play(&songs[sel], (const uint8_t *) io, diff, &r);
			printf("[FIM] fim=%d acertos=%d/%d pct=%d estrelas=%d pontos=%d maxerr=%d\n",
				end, r.hits, r.total, r.pct, r.stars, r.score, clock_max_err_ms);
			if (end == END_FINISHED) results(&songs[sel], diff, &r);
			if (end == END_FAILED && game_over(&r)) end = END_RESTART;
		} while (end == END_RESTART);
#ifdef AUTOPLAY
		sel = (sel + 1) % nsongs;
#endif
	}
}
