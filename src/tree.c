// Menu em árvore (shared/menus.json, via tools/build_menus.py): à esquerda, os itens; à direita, a legenda do que está em foco.
#include <stdio.h>
#include <string.h>
#include "version.h"
#define MENUS_DATA      // é aqui que moram os textos
#include "ui.h"
#include "gfx.h"
#include "scene.h"
#include "audio.h"
#include "save.h"

const SceneState menu_scene = {.mult = 2, .zoom = 600, .haunt = 1};

/* ---------------------------------------------------------------- peças comuns às telas de menu */

void menu_logo(void) {
	spr_draw(Z_UI, SPR_LOGO, 132, 6 + (isin(frame_no * 20) * 2 >> 12), 248, 60, WHITE, 0);
}

void menu_purse(int x, int y) {
	char t[16];
	sprintf(t, "%d", (int) save.contos);
	text(Z_UI, FONT_S, x, y, TXT_RIGHT, t, RGB(128, 112, 60));
	spr_draw(Z_UI, SPR_CONTO, x - text_w(FONT_S, t, 256) - 21, y + 1, 16, 10, WHITE, 0);
}

void menu_bar(int y, int x0, int w) { rect_f(Z_PANEL - 1, x0, y - 1, w, 15, RGB(178, 52, 28), 0); }

void menu_line(int on, int y, const char *s, const char *value, int maxw) {
	int font = on ? FONT_S : FONT_S | FONT_INK;
	Rgb c = on ? RGB(128, 120, 100) : INKC;
	if (on) menu_bar(y, 22, 292);
	text_ex(Z_UI, font, 28, y, TXT_LEFT, s, c, 256, maxw);
	if (value) text(Z_UI, font, 307, y, TXT_RIGHT, value, c);
}

// Nome da tela no alto da folha. As linhas começam em MENU_Y
void menu_title(const char *s) {
	text_ex(Z_UI, FONT_S | FONT_INK, 168, 80, TXT_CENTER, s, MENU_RED, 256, 0);
	rect_f(Z_PANEL - 1, 24, 96, 288, 1, RGB(26, 16, 14), 0);
}

// Quadro da direita: uma faixa da foto da turma, a legenda (linhas separadas por \n) e o valor de agora
void menu_legend(const char *help, const char *now) {
	static const Rgb lit[4] = {{128, 128, 128}, {128, 128, 128}, {128, 128, 128}, {128, 128, 128}};
	char t[64];
	int y = 128;
	panel(Z_PANEL, 332, 70, 172, 148);
	for (int i = 0; i < 2; i++) {
		int x = 342 + i * 76;
		DVECTOR p[4] = {{x, 81}, {x + 76, 81}, {x, 122}, {x + 76, 122}};
		quad_gt(Z_UI, SPR_PIC_L + i, 0, 26, 76, 41, p, lit);
	}
	while (*help) {
		int k = 0;
		while (*help && *help != '\n' && k < 63) t[k++] = *help++;
		t[k] = 0;
		if (*help) help++;
		text_ex(Z_UI, FONT_S | FONT_INK, 346, y, TXT_LEFT, t, INKC, 256, 150);
		y += 15;
	}
	if (now) {
		sprintf(t, "Agora: %s", now);
		text_ex(Z_UI, FONT_S | FONT_INK, 346, 190, TXT_LEFT, t, MENU_RED, 256, 150);
	}
}

void menu_help(const char *s) { text(Z_UI, FONT_S, 256, 221, TXT_CENTER, s, MENU_DIM); }

/* ---------------------------------------------------------------- ajustes */

const char *setting_value(int item) {
	static char t[16];
	if (item == MN_SPEED) return speed_name[speed_sel];
	if (item == MN_LYRICS) return save.no_lyrics ? "Desligado" : "Ligado";
	if (item == MN_SILENT) return save.silent ? "Ligado" : "Desligado";
	if (item != MN_OFFSET) return 0;
	sprintf(t, "%d ms", av_offset_ms);
	return t;
}

void setting_change(int item, int d) {
	if (item == MN_SPEED)  speed_sel = (speed_sel + 3 + d) % 3;
	if (item == MN_OFFSET) av_offset_ms = clampi(av_offset_ms + d * 5, -200, 300);
	if (item == MN_LYRICS) printf("[LETRA] ligada=%d\n", !(save.no_lyrics ^= 1));
	if (item == MN_SILENT) printf("[SEMOUVIR] ligado=%d\n", save.silent ^= 1);
}

/* ---------------------------------------------------------------- árvore */

static uint8_t path[SC_COUNT], depth, at[SC_COUNT];      // caminho até aqui e a última escolha de cada tela

static void enter(void) {
	int sc = path[depth];
	char t[32];
	sprintf(t, sc ? "menu %s" : "menu", menu_screen[sc].id);
	screen_begin(t);
}

int menu_tree(void) {
	char t[24];
	enter();
	scene_reset(600);
	sfx_ambience(1);
	for (;;) {
		int sc = path[depth], n = menu_screen[sc].n, row = at[sc], back = 0;
		pad_update();
		if (pad_down & BTN_UP)   row = (row + n - 1) % n;
		if (pad_down & BTN_DOWN) row = (row + 1) % n;
		at[sc] = row;
		int item = menu_screen[sc].item[row], d = !!(pad_down & BTN_RIGHT) - !!(pad_down & BTN_LEFT);
		const char *now = setting_value(item);
		if (now && d) setting_change(item, d);
		if (frames_since > 10 && (pad_down & (BTN_CROSS | BTN_START))) {
			if (menu_item[item].opens >= 0) { path[++depth] = menu_item[item].opens; enter(); continue; }
			if (!now) return item;
			if (item != MN_OFFSET) setting_change(item, 1);        // o atraso só anda com as setas
		}
		if (depth && (pad_down & BTN_CIRC)) back = 1;

		gfx_begin();
		scene_draw(&menu_scene);
		menu_logo();
		panel(Z_PANEL, 12, 70, 312, 148);
		if (sc) menu_title(menu_item[menu_screen[sc].up].name);
		for (int i = 0; i < n; i++) {
			int it = menu_screen[sc].item[i];
			const char *v = setting_value(it);
			if (v) sprintf(t, "< %s >", v);
			menu_line(i == row, sc ? MENU_Y + i * 16 : 94 + i * 21, menu_item[it].name, v ? t : 0, v ? 200 : 280);
		}
		menu_legend(menu_item[item].help, setting_value(item));
		if (!sc) text(Z_UI, FONT_S, 506, 4, TXT_RIGHT, VERSION, RGB(70, 66, 72));
		menu_purse(506, 20);
		menu_help(!sc ? "X: entrar    Setas: escolher" : now ? "Setas: mudar    Bola: voltar" : "X: entrar    Setas: escolher    Bola: voltar");
		idle_frame();
		if (back) {
			settings_store();
			depth--;
			enter();
		}
	}
}
