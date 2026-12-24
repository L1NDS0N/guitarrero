// Frases sorteadas (shared/phrases.json, via tools/build_phrases.py) e texto em até três linhas.
#include <stdio.h>
#include "gfx.h"
#define PHRASES_DATA
#include "phrases.h"

// Sorteio próprio, para as frases não mudarem o que a CPU faz
static uint32_t dice(void) {
	static uint32_t s = 0x9E3779B9;
	s = (s ^ frame_no) * 1103515245 + 12345;
	return s >> 16;
}

// Baralho: nenhuma volta antes de saírem todas do grupo, e a última não abre a rodada seguinte
static const char *draw(int kind) {
	static uint32_t used[PH_COUNT];
	int n = phrases[kind].n, left = 0;
	for (int i = 0; i < n; i++) left += !(used[kind] >> i & 1);
	for (int k = dice() % left, i = 0; i < n; i++)
		if (!(used[kind] >> i & 1) && !k--) {
			used[kind] = left == 1 ? 1u << i : used[kind] | 1u << i;
			return phrases[kind].s[i];
		}
	return "";
}

// Molde -> frase: ^ abertura, * intensidade, @ chamamento. Os três são comuns a todos os grupos.
const char *phrase(int kind) {
	static char buf[6][96];                    // cada jogador e cada tela guardam o ponteiro da sua
	static int turn;
	char *o = buf[turn++ % 6], *w = o;
	int named = 0;
	for (const char *t = draw(kind); *t; t++) {
		const char *add = "", *pre = "", *post = "";
		if (*t == '^') {
			int d = dice() % 8;                // 2 em 8 sem abertura, 2 em 8 já chamando a pessoa
			if (d > 1) { named = d > 5; add = draw(named ? PH_HAIL : PH_OPEN); post = ", "; }
		} else if (*t == '*') add = draw(PH_PUNCH);
		else if (*t == '@') { if (!named && dice() % 3) { pre = ", "; add = draw(PH_VOC); } }
		else { *w++ = *t; continue; }
		while (*pre) *w++ = *pre++;
		while (*add) *w++ = *add++;
		while (*post) *w++ = *post++;
	}
	*w = 0;
	printf("[FRASE] %d %s\n", kind, o);
	return o;
}

// Quebra gulosa com largura máxima w; devolve quantas linhas deu (4 = não coube)
static int wrap(const uint16_t *ww, int n, int space, int w, uint8_t *first) {
	int k = 0, x = 0;
	first[0] = 0;
	for (int i = 0; i < n; i++) {
		if (ww[i] > w) return 4;
		if (x && x + space + ww[i] > w) {
			if (++k > 2) return 4;
			first[k] = i;
			x = ww[i];
		} else
			x += (x ? space : 0) + ww[i];
	}
	return k + 1;
}

void lines_fit(Lines *o, int font, const char *s, int maxw) {
	uint16_t ww[16];
	uint8_t at[17], first[3];
	char c[2] = {0, 0};
	int n = 0, space = text_w(font, " ", 256);
	o->s = s;
	o->font = font;
	at[0] = 0; ww[0] = 0;
	for (int i = 0; s[i]; i++) {
		if (s[i] == ' ' && n < 15) { at[++n] = i + 1; ww[n] = 0; continue; }
		c[0] = s[i];
		ww[n] += text_w(font, c, 256);
	}
	n++;
	int k = wrap(ww, n, space, maxw, first);
	if (k > 3) { k = 1; first[0] = 0; }
	else {
		while (k > 1 && wrap(ww, n, space, maxw - 8, first) == k) maxw -= 8;   // linhas parelhas
		wrap(ww, n, space, maxw, first);
	}
	o->n = k;
	for (int i = 0; i < 3; i++) o->at[i] = i < k ? at[first[i]] : 0;
}

void lines_draw(const Lines *o, int z, int ink, int x, int y, int align, int dy, Rgb c, int scale) {
	char t[64];
	for (int i = 0; i < o->n; i++) {
		int k = 0;
		const char *p = o->s + o->at[i], *end = i + 1 < o->n ? o->s + o->at[i + 1] - 1 : 0;
		while (*p && p != end && k < 63) t[k++] = *p++;
		t[k] = 0;
		text_ex(z, o->font | ink, x, y + i * dy, align, t, c, scale, 0);
	}
}
