// Menus em folheto de cordel: principal, músicas, carreira e a Barraca do Seu Zé.
#include <stdio.h>
#include <string.h>
#include "version.h"
#include "ui.h"
#include "gfx.h"
#include "phrases.h"
#include "scene.h"
#include "audio.h"
#include "save.h"
#include "play.h"

#define RED  RGB(170, 110, 90)
#define DIM  RGB(120, 104, 84)

static const SceneState menu_scene = {.mult = 2, .zoom = 600, .haunt = 1};

static void picture(void) {
	panel(Z_PANEL, 332, 70, 172, 148);
	spr_draw(Z_UI, SPR_PIC_L, 342, 82, 76, 124, WHITE, 0);
	spr_draw(Z_UI, SPR_PIC_R, 418, 82, 76, 124, WHITE, 0);
}

static void logo(void) {
	spr_draw(Z_UI, SPR_LOGO, 132, 6 + (isin(frame_no * 20) * 2 >> 12), 248, 60, WHITE, 0);
}

static void purse(int x, int y) {
	char t[16];
	sprintf(t, "%d", (int) save.contos);
	text(Z_UI, FONT_S, x, y, TXT_RIGHT, t, RGB(128, 112, 60));
	spr_draw(Z_UI, SPR_CONTO, x - text_w(FONT_S, t, 256) - 21, y + 1, 16, 10, WHITE, 0);
}

static void bar(int y, int x0, int w) { rect_f(Z_PANEL - 1, x0, y - 1, w, 15, RGB(178, 52, 28), 0); }

static void line(int on, int y, const char *s, int maxw) {
	if (on) bar(y, 22, 292);
	text_ex(Z_UI, on ? FONT_S : FONT_S | FONT_INK, 28, y, TXT_LEFT, s, on ? RGB(128, 120, 100) : INKC, 256, maxw);
}

int main_menu(int *sel) {
	static const char *const item[MI_COUNT] = {"Carreira Solo", "Carreira em Dupla", "Jogo R\xE1pido", "Co-op na Fogueira", "Duelo de Viola", "Barraca do Seu Z\xE9"};
	static const char *const hint[MI_COUNT] = {
		"Uma noite de cada vez, at\xE9 o Lobisomem", "Guitarra e baixo contra a Mula sem Cabe\xE7" "a",
		"Todas as m\xFAsicas, sem compromisso", "J1 na guitarra, J2 no baixo, mesmo medidor",
		"Um contra o outro, com feiti\xE7o do mato", "Viola, chap\xE9u e lenha colorida"};
	screen_begin("menu");
	scene_reset(600);
	sfx_ambience(1);
	for (;;) {
		pad_update();
		if (pad_down & BTN_UP)   *sel = (*sel + MI_COUNT - 1) % MI_COUNT;
		if (pad_down & BTN_DOWN) *sel = (*sel + 1) % MI_COUNT;
		if (frames_since > 10 && (pad_down & (BTN_CROSS | BTN_START))) return 1;
		gfx_begin();
		scene_draw(&menu_scene);
		logo();
		panel(Z_PANEL, 12, 70, 312, 148);
		for (int i = 0; i < MI_COUNT; i++) line(i == *sel, 82 + i * 16, item[i], 280);
		rect_f(Z_PANEL - 1, 24, 181, 288, 1, RGB(26, 16, 14), 0);
		text_ex(Z_UI, FONT_S | FONT_INK, 28, 187, TXT_LEFT, hint[*sel], RED, 236, 284);
		picture();
		text(Z_UI, FONT_S, 506, 4, TXT_RIGHT, VERSION, RGB(70, 66, 72));
		purse(506, 20);
		text(Z_UI, FONT_S, 256, 221, TXT_CENTER, "X: entrar    Setas: escolher", DIM);
		idle_frame();
	}
}

/* ---------------------------------------------------------------- dificuldade e jogador 2 */

static int step_diff(const SongEntry *s, int d, int dir) {
	if (!(s->diffs & 31)) return d;
	do d = (d + dir) % NDIFF; while (!(s->diffs >> d & 1));
	return d;
}

// Setas mudam a própria dificuldade; Triângulo troca quem é o jogador 2.
static void setup_input(const SongEntry *s, int mode, Setup *su) {
	int two = mode != M_SOLO;
	if (pad_down & BTN_SQ) speed_sel = (speed_sel + 1) % 3;
	for (int i = 0; i < 2; i++) {
		uint32_t d = two ? pads_down[i] : i ? 0 : pad_down;
		if (d & BTN_LEFT)  su->diff[i] = step_diff(s, su->diff[i], NDIFF - 1);
		if (d & BTN_RIGHT) su->diff[i] = step_diff(s, su->diff[i], 1);
		if (!(s->diffs >> su->diff[i] & 1)) su->diff[i] = step_diff(s, su->diff[i], NDIFF - 1);
	}
	if (mode == M_COOP && (pad_down & BTN_TRI)) su->cpu2 ^= 1;
	if (mode == M_BATTLE && (pad_down & BTN_TRI)) {
		su->boss = (su->boss + 1) % 3;
		su->cpu2 = su->boss != BOSS_NONE;
	}
	if (two && su->cpu2) su->diff[1] = su->diff[0];
}

static void setup_line(const SongEntry *s, int mode, const Setup *su, int y) {
	char t[64];
	if (mode == M_SOLO) {
		if (su->bass && s->has_bass) sprintf(t, "< %s >  no baixo", diff_names[su->diff[0]]);
		else sprintf(t, "< %s >  %d notas", diff_names[su->diff[0]], s->notes[su->diff[0]]);
		text(Z_UI, FONT_S | FONT_INK, 28, y, TXT_LEFT, t, INKC);
		text(Z_UI, FONT_S | FONT_INK, 307, y, TXT_RIGHT, speed_name[speed_sel], RED);
		return;
	}
	static const char *const rival[3] = {"J2", "Lobisomem", "Mula"};
	sprintf(t, "J1 < %s >", diff_names[su->diff[0]]);
	text(Z_UI, FONT_S | FONT_INK, 28, y, TXT_LEFT, t, INKC);
	if (su->cpu2) sprintf(t, "%s", mode == M_COOP ? "J2: CPU" : rival[su->boss]);
	else          sprintf(t, "J2 < %s >", diff_names[su->diff[1]]);
	text(Z_UI, FONT_S | FONT_INK, 307, y, TXT_RIGHT, t, INKC);
}

// Abas do disco: 0 = todas as faixas; 1.. = categorias do SONGS.BIN. L1/R1 trocam.
static int tab;

static const char *tab_name(int t) { return t ? songs_head->cat[t - 1] : "TODAS AS FAIXAS"; }
static int in_tab(int s) { return !tab || songs[s].category == tab - 1; }

static int next_song(int s, int dir) {
	do s = (s + nsongs + dir) % nsongs; while (!in_tab(s));
	return s;
}

static void draw_tabs(void) {
	int n = songs_head->ncat + 1, w = 272 / n;
	for (int i = 0; i < n; i++)                // as orelhas do folheto; a da frente acende
		rect_f(Z_PANEL - 1, 32 + i * w, 79, w - 3, 2, i == tab ? RGB(178, 52, 28) : RGB(120, 96, 70), 0);
	rect_f(Z_PANEL - 1, 22, 82, 292, 15, RGB(44, 26, 22), 0);
	text(Z_UI, FONT_S, 27, 83, TXT_LEFT, "L1", RGB(128, 100, 50));
	text(Z_UI, FONT_S, 309, 83, TXT_RIGHT, "R1", RGB(128, 100, 50));
	text_ex(Z_UI, FONT_S, 168, 83, TXT_CENTER, tab_name(tab), RGB(128, 120, 100), 256, 230);
}

int song_select(int mode, int *sel, Setup *su) {
	static const char *const title[] = {"jogo rapido", "coop", "duelo"};
	int tabs = songs_head->ncat > 0, rows = tabs ? 5 : 6, y0 = tabs ? 99 : 82, top = 0;
	char t[96];
	screen_begin(title[mode]);
	for (;;) {
		pad_update();
		int turn = tabs ? !!(pad_down & BTN_R1) - !!(pad_down & BTN_L1) : 0;
		if (turn) {
			int n = songs_head->ncat + 1, count = 0;
			tab = (tab + n + turn) % n;
			for (int i = 0; i < nsongs; i++) count += in_tab(i);
			if (!count) tab = 0;
			if (!in_tab(*sel)) *sel = next_song(nsongs - 1, 1);
			top = 0;
			printf("[ABA] %d musicas=%d primeira=%d\n", tab, count, *sel);
		}
		if (pad_down & BTN_UP)   *sel = next_song(*sel, -1);
		if (pad_down & BTN_DOWN) *sel = next_song(*sel, 1);
		const SongEntry *s = &songs[*sel];
		setup_input(s, mode, su);
		int low = mode == M_SOLO && s->has_bass;   // dá para tocar o baixo
		if (low && (pad_down & BTN_TRI)) su->bass ^= 1;
		if (pad_down & BTN_CIRC) return 0;
		if (frames_since > 10 && (pad_down & (BTN_CROSS | BTN_START))) return 1;

		int pos = 0, n = 0;                        // posição da música dentro da aba
		for (int i = 0; i < nsongs; i++) {
			if (i == *sel) pos = n;
			n += in_tab(i);
		}
		if (pos < top) top = pos;
		if (pos >= top + rows) top = pos - rows + 1;

		gfx_begin();
		scene_draw(&menu_scene);
		logo();
		panel(Z_PANEL, 12, 70, 312, 148);
		if (tabs) draw_tabs();
		for (int i = 0, k = 0; i < nsongs; i++) {
			if (!in_tab(i)) continue;
			if (k >= top && k < top + rows) line(i == *sel, y0 + (k - top) * 15, songs[i].title, 276);
			k++;
		}
		if (top > 0) text(Z_UI, FONT_S | FONT_INK, 312, y0, TXT_RIGHT, "^", INKC);
		if (top + rows < n) text(Z_UI, FONT_S | FONT_INK, 312, y0 + rows * 15 - 15, TXT_RIGHT, "v", INKC);
		rect_f(Z_PANEL - 1, 24, 174, 288, 1, RGB(26, 16, 14), 0);
		sprintf(t, "%s  %d:%02d%s", s->artist, (int) s->length_ms / 60000, (int) s->length_ms / 1000 % 60,
			mode == M_COOP && !s->has_bass ? "  (sem trilha de baixo)" : "");
		text_ex(Z_UI, FONT_S | FONT_INK, 28, 175, TXT_LEFT, t, RED, 256, 284);
		setup_line(s, mode, su, 188);
		picture();
		int dw = text_w(FONT_S, songs_head->disc, 256);
		if (dw) text_ex(Z_UI, FONT_S, 506, 4, TXT_RIGHT, songs_head->disc, RGB(100, 90, 80), dw > 122 ? 256 * 122 / dw : 256, 0);
		if (low) sprintf(t, "X: tocar    Quadrado: velocidade %s    Tri\xE2ngulo: %s", speed_name[speed_sel], su->bass ? "guitarra" : "baixo");
		else if (mode == M_SOLO) sprintf(t, "X: tocar    Bola: voltar    Quadrado: velocidade %s", speed_name[speed_sel]);
		else sprintf(t, "Quadrado: velocidade %s    Tri\xE2ngulo: %s", speed_name[speed_sel], mode == M_COOP ? "gente ou CPU no baixo" : "trocar o rival");
		text(Z_UI, FONT_S, 256, 221, TXT_CENTER, t, DIM);
		idle_frame();
	}
}

/* ---------------------------------------------------------------- carreira */

// Noites de 3 ou 4 músicas; a última de cada noite é o bis (encore).
int career_nights(void) { return (nsongs + 3) / 4; }
static int night_start(int n) { return n * nsongs / career_nights(); }

static int night_of(int s) {
	int n = 0;
	while (n + 1 < career_nights() && s >= night_start(n + 1)) n++;
	return n;
}

static uint16_t song_hash(int s) {
	uint32_t h = 2166136261u;
	for (const char *p = songs[s].title; *p; p++)  h = (h ^ (uint8_t) *p) * 16777619u;
	for (const char *p = songs[s].artist; *p; p++) h = (h ^ (uint8_t) *p) * 16777619u;
	return h ^ h >> 16;
}

uint8_t *song_stars(int s, int career) { return save_stars(song_hash(s), career); }

int career_is_encore(int s) {
	int n = night_of(s);
	return s == night_start(n + 1) - 1 && s > night_start(n);
}

int career_song_open(int career, int s) {
	int n = night_of(s), a = night_start(n);
	if (n && !*song_stars(a - 1, career)) return 0;   // a noite anterior termina no bis
	if (career_is_encore(s))
		for (int i = a; i < s; i++)
			if (!*song_stars(i, career)) return 0;
	return 1;
}

int career_boss_open(int career) { return nsongs && *song_stars(nsongs - 1, career) != 0; }

int career_select(int career, int *sel, Setup *su) {
	static const char *const night[8] = {"Quintal de V\xF3", "Beira da Fogueira", "Encruzilhada", "Sert\xE3o Assombrado",
		"Casa de Farinha", "Cemit\xE9rio Velho", "Serra da Lua", "Fim do Mundo"};
	#define LINES 8
	int nl = nsongs + career_nights() + 2, top = 0;   // músicas, títulos das noites, título e linha do duelo
	int mode = career ? M_COOP : M_SOLO;
	char t[64];
	screen_begin(career ? "carreira dupla" : "carreira solo");
	*sel = clampi(*sel, 0, nsongs);
	for (;;) {
		pad_update();
		if (pad_down & BTN_UP)   *sel = (*sel + nsongs) % (nsongs + 1);
		if (pad_down & BTN_DOWN) *sel = (*sel + 1) % (nsongs + 1);
		int duel = *sel == nsongs, open = duel ? career_boss_open(career) : career_song_open(career, *sel);
		const SongEntry *s = &songs[duel ? nsongs - 1 : *sel];
		setup_input(s, mode, su);
		if (pad_down & BTN_CIRC) return 0;
		if (frames_since > 10 && (pad_down & (BTN_CROSS | BTN_START)) && open) return 1;

		int cur = duel ? nl - 1 : *sel + night_of(*sel) + 1;
		if (cur < top + 1) top = cur - 1;
		if (cur >= top + LINES) top = cur - LINES + 1;
		gfx_begin();
		scene_draw(&menu_scene);
		panel(Z_PANEL, 12, 20, 312, 198);
		text(Z_UI, FONT_L | FONT_INK, 168, 31, TXT_CENTER, career ? "Carreira em Dupla" : "Carreira Solo", RGB(200, 70, 50));
		int l = 0;
		for (int n = 0; n <= career_nights(); n++) {
			int a = n < career_nights() ? night_start(n) : nsongs, b = n < career_nights() ? night_start(n + 1) : nsongs + 1;
			int y = 56 + (l - top) * 15;
			if (l >= top && l < top + LINES) {
				if (n < career_nights()) sprintf(t, "Noite %d: %s", n + 1, night[n & 7]);
				else sprintf(t, "Duelo Final");
				text(Z_UI, FONT_S | FONT_INK, 28, y, TXT_LEFT, t, RED);
			}
			l++;
			for (int i = a; i < b; i++, l++) {
				if (l < top || l >= top + LINES) continue;
				y = 56 + (l - top) * 15;
				int boss = i == nsongs, ok = boss ? career_boss_open(career) : career_song_open(career, i);
				int st = boss ? save.boss[career] * 5 : *song_stars(i, career);
				const char *name = boss ? (career ? "A Mula sem Cabe\xE7" "a" : "O Lobisomem") : songs[i].title;
				if (!ok) name = boss ? "? ? ?" : career_is_encore(i) ? "BIS: ven\xE7" "a a noite" : "...";
				if (i == *sel) bar(y, 22, 292);
				text_ex(Z_UI, i == *sel ? FONT_S : FONT_S | FONT_INK, 38, y, TXT_LEFT, name,
					i == *sel ? RGB(128, 120, 100) : ok ? INKC : RGB(200, 170, 150), 256, 190);
				for (int k = 0; k < st; k++) spr_draw(Z_UI, SPR_STAR_ON, 232 + k * 16, y, 18, 12, WHITE, 0);
			}
		}
		rect_f(Z_PANEL - 1, 24, 180, 288, 1, RGB(26, 16, 14), 0);
		setup_line(s, mode, su, 188);
		picture();
		purse(500, 50);
		char help[96];
		if (!open)       sprintf(help, "Ainda trancada: ven\xE7" "a as de cima");
		else if (career) sprintf(help, "Quadrado: velocidade %s    Tri\xE2ngulo: gente ou CPU no baixo", speed_name[speed_sel]);
		else             sprintf(help, "X: tocar    Setas: dificuldade    Quadrado: velocidade %s", speed_name[speed_sel]);
		text(Z_UI, FONT_S, 256, 221, TXT_CENTER, help, DIM);
		idle_frame();
	}
}

/* ---------------------------------------------------------------- Barraca do Seu Zé */

typedef struct { const char *name; int16_t price; } Item;
static const Item goods[4][5] = {
	{{"Viol\xE3o de Madeira", 0}, {"Les Paul R\xFAstica", 300}, {"Viola Caipira", 600}, {"Guitarra de Osso", 1200}},
	{{"Cada um com o seu", 0}, {"Couro de Cangaceiro", 150}, {"Palha Desfiada", 150}, {"Cartola de Coronel", 400}, {"Coroa de Fogo", 900}},
	{{"Fogo de lenha", 0}, {"Azul-Espectral", 350}, {"Verde-Assombrado", 700}},
	{{"Os da casa", 0}, {"Cordel", 250}, {"Chapa de Ferro", 500}, {"Neon", 900}},      // na ordem de tools/ps1_pins.py
};
static const uint8_t ngoods[4] = {4, 5, 3, 4};

void shop(void) {
	static const char *const cat[4] = {"Instrumento", "Chap\xE9us da banda", "Fogueira", "Bot\xF5" "es da esteira"};
	SceneState sc = {.mult = 3, .playing = 1, .zoom = 0};
	uint8_t *eq[4], *show[4], *mine[4], pins = save.pins;       // em uso, na vitrine e comprados
	for (int i = 0; i < 3; i++) eq[i] = (uint8_t *) &save.equip + i, show[i] = (uint8_t *) &equip + i, mine[i] = &save.own[i];
	eq[3] = &save.pins, show[3] = &pins, mine[3] = &save.own_pins;
	save.own_pins |= 1;                        // cart�o de antes dos bot�es
	int row = 0, deny = 0, beat = 0;
	char t[32];
	Lines no = {0};
	screen_begin("loja");
	scene_reset(0);
	for (;;) {
		pad_update();
		beat += frame_dt * 136;                    // a banda ensaia enquanto a pessoa escolhe
		sc.beat = beat & 0xffffff;
		if (pad_down & BTN_UP)    row = (row + 3) % 4;
		if (pad_down & BTN_DOWN)  row = (row + 1) % 4;
		if (pad_down & BTN_LEFT)  *show[row] = (*show[row] + ngoods[row] - 1) % ngoods[row];
		if (pad_down & BTN_RIGHT) *show[row] = (*show[row] + 1) % ngoods[row];
		if (row == 3 && pad_down & (BTN_LEFT | BTN_RIGHT)) hud_load(pins);
		if (frames_since > 10 && (pad_down & (BTN_CROSS | BTN_START))) {
			const Item *it = &goods[row][*show[row]];
			int own = *mine[row] >> *show[row] & 1;
			if (!own && (int) save.contos >= it->price) {
				save.contos -= it->price;
				*mine[row] |= 1 << *show[row];
				own = 1;
				sfx_play(SFX_STARPOWER);
				printf("[LOJA] comprou %d/%d por %d\n", row, *show[row], it->price);
			}
			if (own) { *eq[row] = *show[row]; save_store(); }
			else { deny = 170; lines_fit(&no, FONT_S, phrase(PH_BROKE), 258); sfx_miss(); }
		}
		if (pad_down & BTN_CIRC) {                 // o que não foi comprado volta para a prateleira
			equip = save.equip;
			hud_load(save.pins);
			return;
		}
		deny = clampi(deny - frame_dt, 0, 999);
		gfx_begin();
		scene_draw(&sc);
		panel(Z_PANEL, 214, 14, 290, 196);
		text(Z_UI, FONT_L | FONT_INK, 359, 25, TXT_CENTER, "Barraca do Seu Z\xE9", RGB(200, 70, 50));
		if (row == 3) hud_pins(Z_UI, 18, 150, frame_no);
		for (int i = 0; i < 4; i++) {
			int y = 46 + i * 31, own = *mine[i] >> *show[i] & 1;
			const Item *it = &goods[i][*show[i]];
			text(Z_UI, FONT_S | FONT_INK, 230, y, TXT_LEFT, cat[i], RED);
			if (i == row) bar(y + 15, 224, 270);
			sprintf(t, "< %s >", it->name);
			text_ex(Z_UI, i == row ? FONT_S : FONT_S | FONT_INK, 230, y + 15, TXT_LEFT, t, i == row ? RGB(128, 120, 100) : INKC, 256, 180);
			if (*eq[i] == *show[i]) sprintf(t, "em uso");
			else if (own)         sprintf(t, "seu");
			else                  sprintf(t, "%d", it->price);
			text(Z_UI, i == row ? FONT_S : FONT_S | FONT_INK, 488, y + 15, TXT_RIGHT, t, i == row ? RGB(128, 120, 100) : INKC);
		}
		if (deny) lines_draw(&no, Z_UI, FONT_INK, 359, no.n > 1 ? 163 : 170, TXT_CENTER, 14, RGB(200, 70, 50), 256);
		else {
			text(Z_UI, FONT_S | FONT_INK, 230, 172, TXT_LEFT, "Contos no bolso:", INKC);
			sprintf(t, "%d", (int) save.contos);
			text(Z_UI, FONT_S | FONT_INK, 488, 172, TXT_RIGHT, t, INKC);
			spr_draw(Z_UI, SPR_CONTO, 488 - text_w(FONT_S, t, 256) - 21, 173, 16, 10, WHITE, 0);
		}
		text(Z_UI, FONT_S, 256, 221, TXT_CENTER, "X: comprar ou usar    Setas: ver na banda    Bola: voltar", DIM);
		idle_frame();
	}
}
