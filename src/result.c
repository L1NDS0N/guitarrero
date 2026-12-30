// Fim de partida: Game Over, resultados de um ou dois jogadores e avisos.
#include <stdio.h>
#include "ui.h"
#include "gfx.h"
#include "scene.h"
#include "audio.h"
#include "phrases.h"

#define RED  RGB(170, 110, 90)
#define BLOOD RGB(200, 70, 50)

int game_over(const Outcome *o) {
	SceneState sc = {.mult = 0, .dead = 1, .scared = 1, .zoom = 900};
	int slam = 0, cry = 0, again = -1, hits = o->p[0].hits, total = o->p[0].total;
	char t[48];
	Lines why;
	lines_fit(&why, FONT_L, phrase(PH_OVER), 430);
	screen_begin("game over");
	sfx_boo();
	while (again < 0) {
		pad_update();
		if (frames_since > 30 && (pad_down & BTN_CIRC)) again = 0;
		else if (auto_done(BTN_CROSS | BTN_START)) again = 1;
		if (!slam && frames_since > 40) { slam = 1; sfx_play(SFX_GAMEOVER); }
		if (!cry && again < 0 && frames_since > 100) { cry = 1; sfx_go(1); printf("[GRITO] %d\n", frames_since); }   // 1 s depois da pancada: chama para tentar de novo
		int sh = slam && frames_since < 56 ? (frames_since & 2 ? 3 : -3) : 0;
		gfx_begin();
		scene_draw(&sc);
		if (slam) {
			panel(Z_PANEL, 20, 70 + sh, 472, 122);
			lines_draw(&why, Z_UI, FONT_INK, 256, (why.n > 1 ? 88 : 100) + sh, TXT_CENTER, 24, BLOOD, 256);
			sprintf(t, "Aguentou %d de %d notas", hits, total);
			text(Z_UI, FONT_S | FONT_INK, 256, 142, TXT_CENTER, t, INKC);
			text(Z_UI, FONT_S | FONT_INK, 256, 158, TXT_CENTER, "X: tentar de novo    Bola: sair", INKC);
		}
		idle_frame();
	}
	sfx_go(0);                                 // saiu ou vai tentar de novo: o grito para ali
	return again;
}

void notice(const char *title, const char *s) {
	SceneState sc = {.mult = 4, .zoom = 600, .haunt = 1, .star = 1};
	screen_begin("aviso");
	sfx_play(SFX_STARPOWER);
	while (!auto_done(BTN_CROSS | BTN_START)) {
		pad_update();
		gfx_begin();
		scene_draw(&sc);
		panel(Z_PANEL, 40, 72, 432, 96);
		text(Z_UI, FONT_L | FONT_INK, 256, 92, TXT_CENTER, title, BLOOD);
		text_ex(Z_UI, FONT_S | FONT_INK, 256, 120, TXT_CENTER, s, INKC, 256, 400);
		text(Z_UI, FONT_S | FONT_INK, 256, 140, TXT_CENTER, "X: continuar", RED);
		idle_frame();
	}
}

static const char *title_for(const Setup *su, const Outcome *o) {
	if (su->mode == M_BATTLE) {
		if (o->winner < 0) return "Empate de cantador";
		if (!o->winner) return su->boss == BOSS_LOBO ? "O Lobisomem correu!" : su->boss == BOSS_MULA ? "Mula amansada!" : "J1 levou o duelo!";
		return su->boss == BOSS_LOBO ? "O Lobisomem te pegou" : su->boss == BOSS_MULA ? "A Mula te atropelou" : su->cpu2 ? "A CPU levou" : "J2 levou o duelo!";
	}
	int pct = su->mode == M_COOP ? (o->p[0].pct + o->p[1].pct) / 2 : o->p[0].pct;
	return phrase(pct >= 95 ? PH_LEGEND : pct >= 80 ? PH_GOOD : pct >= 60 ? PH_FAIR : PH_BAD);
}

void results(const SongEntry *s, const Setup *su, const Outcome *o, int contos) {
	SceneState sc = {.mult = 3, .zoom = 600, .haunt = 1};
	int two = su->mode != M_SOLO, stars = o->p[0].stars;
	char t[64];
	if (su->mode == M_COOP) stars = (o->p[0].stars + o->p[1].stars) / 2;
	Lines title;
	lines_fit(&title, FONT_L, title_for(su, o), 480);
	screen_begin("resultado");
	sfx_ambience(1);
	while (!auto_done(BTN_CROSS | BTN_START)) {
		pad_update();
		gfx_begin();
		scene_draw(&sc);
		panel(Z_PANEL, 40, 14, 432, 206);
		text_ex(Z_UI, FONT_S | FONT_INK, 256, 27, TXT_CENTER, s->title, INKC, 256, 400);
		if (!two) {
			sprintf(t, "%s%s", diff_names[su->diff[0]], su->bass ? " no baixo" : "");
			text(Z_UI, FONT_S | FONT_INK, 256, 41, TXT_CENTER, t, RED);
		}
		else if (su->mode == M_COOP) {
			sprintf(t, "Juntos: %d pontos", o->p[0].score + o->p[1].score);
			text(Z_UI, FONT_S | FONT_INK, 256, 41, TXT_CENTER, t, RED);
		}
		if (su->mode != M_BATTLE)
			for (int i = 0; i < 5; i++) {
				int t0 = frames_since - 20 - i * 14, on = i < stars && t0 > 0;
				int g = on && t0 < 10 ? 10 - t0 : 0;
				spr_draw(Z_UI, on ? SPR_STAR_ON : SPR_STAR_OFF, 126 + i * 54 - g, 53 - g / 2, 48 + g * 2, 30 + g, WHITE, 0);
			}
		if (su->mode == M_BATTLE) lines_draw(&title, Z_UI, FONT_INK, 256, 66, TXT_CENTER, 24, BLOOD, 256);
		else lines_draw(&title, Z_UI, FONT_INK, 256, title.n > 1 ? 85 : 94, TXT_CENTER, 17, BLOOD, 205);   // 80%
		rect_f(Z_PANEL - 1, 70, 121, 372, 1, RGB(26, 16, 14), 0);
		static const char *const lab[4] = {"Pontos", "Acertos", "Precis\xE3o", "Maior sequ\xEAncia"};
		if (two) {
			text(Z_UI, FONT_S | FONT_INK, 330, 107, TXT_RIGHT, "J1", RED);
			text(Z_UI, FONT_S | FONT_INK, 432, 107, TXT_RIGHT, su->boss == BOSS_LOBO ? "Lobisomem" : su->boss == BOSS_MULA ? "Mula" : su->cpu2 ? "CPU" : "J2", RED);
		}
		for (int i = 0; i < 4; i++) {
			text(Z_UI, FONT_S | FONT_INK, 80, 126 + i * 14, TXT_LEFT, lab[i], INKC);
			for (int k = 0; k <= two; k++) {
				const Result *r = &o->p[k];
				if (i == 0) sprintf(t, "%d", r->score);
				if (i == 1) sprintf(t, "%d / %d", r->hits, r->total);
				if (i == 2) sprintf(t, "%d%%", r->pct);
				if (i == 3) sprintf(t, "%d", r->best);
				text(Z_UI, FONT_S | FONT_INK, two && !k ? 330 : 432, 126 + i * 14, TXT_RIGHT, t, INKC);
			}
		}
		sprintf(t, "+%d contos", contos);
		text(Z_UI, FONT_S | FONT_INK, 80, 189, TXT_LEFT, t, BLOOD);
		text(Z_UI, FONT_S | FONT_INK, 432, 189, TXT_RIGHT, "X: continuar", RED);
		idle_frame();
	}
}
