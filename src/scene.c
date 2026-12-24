// Quintal escuro: fogueira reativa, banda da família e lendas no breu.
#include "scene.h"
#ifndef WIDE
#define WIDE 0                     // 1 = tela larga, na web (tools/build_cena.sh)
#endif

// As macros do GTE não avisam o compilador de que leem a memória; sem isto o GCC
// descarta as escritas em v/m por parecerem inúteis.
#define GTE_BARRIER() __asm__ volatile("" ::: "memory")

int view_h = 256;
static MATRIX cam;                 // câmera atual, base das matrizes dos atores
static int fire_lvl = 1400, zoom_cur, flick = 4096, star_mix, reveal, tm;
static const SceneState *S;
Equip equip;

/* ---------------------------------------------------------------- GTE */

// Câmera sem rotação; a linha X leva o fator 1,6 do pixel estreito de 512x240.
void geom_view(int cx, int cy, int cz, int ofx, int ofy, int h) { geom_view_x(cx, cy, cz, ofx, ofy, h, 6554); }

void geom_view_x(int cx, int cy, int cz, int ofx, int ofy, int h, int kx) {
	MATRIX m = {{{kx, 0, 0}, {0, 4096, 0}, {0, 0, 4096}}, {0, 0, 0}};
	m.t[0] = -cx * kx >> 12;
	m.t[1] = -cy;
	m.t[2] = -cz;
	GTE_BARRIER();
	gte_SetRotMatrix(&m);
	gte_SetTransMatrix(&m);
	gte_SetGeomOffset(ofx, ofy);
	gte_SetGeomScreen(h);
	view_h = h;
	cam = m;
}

int project(int x, int y, int z, DVECTOR *out) {
	SVECTOR v = {x, y, z, 0};
	int32_t sz;
	GTE_BARRIER();
	gte_ldv0(&v);
	gte_rtps();
	gte_stsxy(out);
	gte_stsz(&sz);
	return sz > 0 ? sz : 1;
}

#define NEAR 150
static int depth(int sz) { return clampi(Z_SCENE + (sz >> 3), Z_SCENE, Z_GROUND - 1); }

// Figura sempre de frente, apoiada em (x, y, z). w/h em unidades de mundo.
static void billboard(int id, int x, int y, int z, int w, int h, Rgb c, int flags, int bias) {
	DVECTOR p;
	int sz = project(x, y, z, &p);
	if (sz < NEAR)
		return;
	int pw = (w * 13 / 8) * view_h / sz, ph = h * view_h / sz;
	spr_draw(depth(sz) + bias, id, p.vx - pw / 2, p.vy - ph, pw, ph, c, flags);
}

/* ---------------------------------------------------------------- luz */

#define FIRE_Z 2640
static Rgb tint;

static int isqrt(uint32_t v) {
	uint32_t r = 0, b = 1u << 30;
	while (b > v) b >>= 2;
	for (; b; b >>= 2) {
		if (v >= r + b) { v -= r + b; r = (r >> 1) + b; }
		else r >>= 1;
	}
	return r;
}

// Intensidade (4.12) da fogueira a uma distância d dela.
static int light_d(int d) {
	int radius = 700 + (fire_lvl * 2300 >> 12);
	int k = 4096 - d * 4096 / radius;
	if (k <= 0)
		return 0;
	k = k * (3000 + (k * 1096 >> 12)) >> 12;
	return (k * flick >> 12) * (1600 + (fire_lvl * 2496 >> 12)) >> 12;
}

static int light_at(int x, int z) {
	int dz = z - FIRE_Z;
	return light_d(isqrt(x * x + dz * dz));
}

static Rgb lit(Rgb base, int k, int amb) {
	int r = base.r * (amb + (k * tint.r >> 8)) >> 12;
	int g = base.g * (amb + (k * tint.g >> 8)) >> 12;
	int b = base.b * (amb + (amb >> 2) + (k * tint.b >> 8)) >> 12;
	return RGB(clampi(r, 0, 255), clampi(g, 0, 255), clampi(b, 0, 255));
}

/* ---------------------------------------------------------------- céu e chão */

static void sky(int hor) {
	Rgb top = RGB(2, 3, 14), low = RGB(18 + star_mix / 512, 22 + star_mix / 256, 54 + star_mix / 150);
	DVECTOR p[4] = {{0, 0}, {SCR_W, 0}, {0, hor + 40}, {SCR_W, hor + 40}};
	Rgb c[4] = {top, top, low, low};
	quad_g(Z_SKY + 1, p, c, 0);
	uint32_t s = 12345;
	for (int i = 0; i < 64; i++) {
		s = s * 1103515245 + 12345;
		int x = (s >> 16) & 511;
		s = s * 1103515245 + 12345;
		int y = ((s >> 16) & 127) * (hor + 20) / 128;
		int b = 70 + (s >> 25) + (isin(tm * (12 + (i & 15)) + i * 700) * 50 >> 12);
		TILE *t = gfx_prim(Z_SKY, sizeof(TILE));
		setTile(t);
		setXY0(t, x, y);
		setWH(t, i % 9 ? 1 : 2, 1);
		b = clampi(b, 0, 255);
		setRGB0(t, b, b, clampi(b + 30, 0, 255));
	}
	spr_draw(Z_SKY - 1, SPR_MOON, 404, 14, 46, 29, RGB(118, 118, 122), 0);
	spr_draw(Z_SKY, SPR_GLOW, 351, -20, 152, 98, RGB(34, 38, 58), F_ADD);
}

#define SECT 16
#define RINGS 7
static void ground(void) {
	static const int16_t rad[RINGS] = {0, 260, 560, 950, 1450, 2100, WIDE ? 4300 : 3000};
	DVECTOR p[RINGS][SECT];
	Rgb     c[RINGS][SECT];
	int16_t z[RINGS][SECT];
	for (int r = 0; r < RINGS; r++) {
		int kr = light_d(rad[r]);              // o anel inteiro está à mesma distância
		for (int a = 0; a < SECT; a++) {
			int x = icos(a * 4096 / SECT) * rad[r] >> 12;
			int w = FIRE_Z + (isin(a * 4096 / SECT) * rad[r] >> 12);
			z[r][a] = project(x, 0, w, &p[r][a]);
			int k = kr + (isin(tm * 90 + a * 1300 + r * 900) * 160 >> 12);
			c[r][a] = lit(((r * 5 + a * 3) & 3) ? RGB(118, 74, 42) : RGB(104, 68, 40), k < 0 ? 0 : k, 230);
		}
	}
	for (int r = 0; r < RINGS - 1; r++)
		for (int a = 0; a < SECT; a++) {
			int b = (a + 1) % SECT;
			if (z[r][a] < NEAR || z[r][b] < NEAR || z[r + 1][a] < NEAR || z[r + 1][b] < NEAR)
				continue;
			DVECTOR q[4] = {p[r][a], p[r][b], p[r + 1][a], p[r + 1][b]};
			Rgb     k[4] = {c[r][a], c[r][b], c[r + 1][a], c[r + 1][b]};
			quad_gt(Z_GROUND, SPR_DIRT, (a & 1) * 32, (r & 1) * 32, 32, 32, q, k);
		}
	// Base do horizonte: o breu além do alcance da luz.
	DVECTOR h;
	project(0, 0, 9000, &h);
	DVECTOR q[4] = {{0, h.vy}, {SCR_W, h.vy}, {0, SCR_H}, {SCR_W, SCR_H}};
	Rgb     k[4] = {RGB(7, 8, 16), RGB(7, 8, 16), RGB(9, 7, 9), RGB(9, 7, 9)};
	quad_g(Z_GROUND + 1, q, k, 0);
}

/* ---------------------------------------------------------------- mato e cerca */

static const struct { int16_t id, x, z, w, h; } props[] = {
	{SPR_PALM,   -2350, 4700, 1000, 1500}, {SPR_TREE,  -1350, 4600, 1250, 1050},
	{SPR_CACTUS,  -640, 4350,  330,  560}, {SPR_TREE,   2500, 4900, 1500, 1250},
	{SPR_HOUSE,   1500, 4250, 1050,  720}, {SPR_CACTUS,  640, 4500,  380,  640},
	{SPR_PALM,     330, 5200,  850, 1300}, {SPR_CACTUS, 2350, 4100,  330,  520},
	{SPR_BUSH,   -1900, 4050,  900,  280}, {SPR_BUSH,   -900, 4150,  800,  240},
	{SPR_BUSH,     200, 4150,  900,  250}, {SPR_BUSH,   2350, 4050,  900,  280},
	{SPR_BUSH,   -1250, 2500,  420,  130}, {SPR_BUSH,   1500, 2700,  460,  140},
};

static void yard(void) {
	for (int i = 0; i < (int) (sizeof(props) / sizeof(props[0])); i++) {
		int k = 700 + light_at(props[i].x, props[i].z - 900) * 2 / 3 + reveal / 3;
		Rgb c = lit(WHITE, k, 700);
		if (props[i].id == SPR_HOUSE)
			c = rgb_scale(RGB(100, 92, 104), 2200 + reveal / 3);
		billboard(props[i].id, props[i].x, 0, props[i].z, props[i].w, props[i].h, c, 0, 0);
	}
	for (int i = -5 - WIDE * 4; i < 6 + WIDE * 4; i++) {
		if (i == 3 || i == 4)
			continue;                    // porteira aberta na frente da casa
		int x = i * 520 + 260;
		billboard(SPR_FENCE, x, 0, 3950, 524, 230, lit(WHITE, 500 + light_at(x, 3400), 700), 0, 0);
	}
}

/* ---------------------------------------------------------------- fogueira */

#define NSPARK 26
static struct { int16_t x, y, z, vx, vy, life; } spk[NSPARK];

static void bonfire(void) {
	int lv = S->dead ? 500 : fire_lvl;
	int f  = (tm / 5) % 6;
	int h  = 170 + (lv * 520 >> 12) + ((isin(tm * 130) + isin(tm * 211)) * 18 >> 12);
	int base = star_mix > 2048 || equip.fire == 1 ? SPR_BONFIRE_SP0 : equip.fire == 2 ? SPR_BONFIRE_GR0 : SPR_BONFIRE0;
	if (!S->dead) {
		billboard(base + f, 0, 10, FIRE_Z, h * 3 / 4, h, RGB(150, 150, 150), F_ADD, 0);
		billboard(base + (f + 2) % 6, -h / 5, 10, FIRE_Z - 10, h / 2, h * 2 / 3, RGB(120, 120, 120), F_ADD | F_FLIP, 0);
		billboard(base + (f + 4) % 6, h / 5, 10, FIRE_Z - 12, h / 2, h * 3 / 5, RGB(120, 120, 120), F_ADD, 0);
	}
	int g = (h * 3) * (flick >> 4) >> 8;
	billboard(SPR_GLOW, 0, g / 2 - h / 3, FIRE_Z - 20, g, g, rgb_scale(tint, 1000 + lv / 3), F_ADD, 0);

	// Lenha cruzada e pedras
	static const int8_t logs[4][4] = {{-90, 60, 70, -40}, {90, 60, -70, -40}, {-100, -10, 90, 20}, {20, 80, -10, -80}};
	for (int i = 0; i < 4; i++) {
		DVECTOR a, b;
		int sz = project(logs[i][0], -8, FIRE_Z + logs[i][1], &a);
		project(logs[i][2], -58, FIRE_Z + logs[i][3], &b);
		DVECTOR q[4] = {{a.vx, a.vy - 2}, {b.vx, b.vy - 2}, {a.vx, a.vy + 2}, {b.vx, b.vy + 2}};
		Rgb c = S->dead ? RGB(60, 34, 30) : lit(RGB(130, 70, 36), 3600, 900);
		quad_f(depth(sz) + 1, q, c, 0);
	}
	for (int i = 0; i < 9; i++) {
		DVECTOR a;
		int sz = project(icos(i * 455) * 170 >> 12, 0, FIRE_Z + (isin(i * 455) * 170 >> 12), &a);
		rect_f(depth(sz), a.vx - 5, a.vy - 4, 10, 5, lit(RGB(120, 110, 110), 2400 + (i & 1) * 600, 600), 0);
	}

	for (int i = 0; i < NSPARK; i++) {
		if (spk[i].life <= 0) {
			if (S->dead || rnd() % 4096 > (uint32_t) (500 + lv / 2))
				continue;
			spk[i].x = (int) (rnd() % 160) - 80;
			spk[i].y = -60;
			spk[i].z = FIRE_Z + (int) (rnd() % 80) - 40;
			spk[i].vx = (int) (rnd() % 9) - 4;
			spk[i].vy = -6 - (int) (rnd() % 9) - lv / 700;
			spk[i].life = 40 + rnd() % 60;
		}
		spk[i].life -= frame_dt;
		spk[i].x += (spk[i].vx + (isin(tm * 60 + i * 999) * 4 >> 12)) * frame_dt;
		spk[i].y += spk[i].vy * frame_dt;
		int b = clampi(spk[i].life * 4, 0, 200);
		billboard(SPR_SPARK, spk[i].x, spk[i].y, spk[i].z, 26, 26, rgb_scale(tint, b * 24), F_ADD, -4);
	}
}

/* ---------------------------------------------------------------- banda low-poly */

typedef struct {
	int16_t x, z, scale, yaw;      // yaw 4096 = volta completa
	int16_t face, inst;            // inst: SPR do instrumento, -1 = palmas, -2 = zabumba, -3 = sanfona, -4 = triângulo
	Rgb     shirt, pants, skin, top;
	uint8_t hat;                   // 0 = lenço/cabelo, 1 = couro, 2 = palha, 3 = cowboy, 4 = quenga
	uint8_t hair;                  // 0 = curto, 1 = comprido, 2 = maria-chiquinha, 3 = muito longo
	Rgb     hcol;
} Actor;

static const Actor band[] = {
	{-430,  930, 4096,  -260, SPR_FACE_GUITARIST, SPR_GUITAR, {150, 34, 28}, {44, 52, 92}, {196, 128, 84}, {120, 66, 32}, 1},
	{ 640, 1400, 4300,   300, SPR_FACE_BASSIST,   SPR_BASS,   {34, 34, 42},  {70, 62, 56}, {150, 92, 58},  {128, 82, 54}, 3, 1, {58, 40, 30}},
	{-690, 2150, 4000,  -420, SPR_FACE_DRUMMER,   -2,         {212, 180, 96}, {60, 44, 36}, {222, 160, 114}, {112, 70, 42}, 4, 2, {128, 128, 128}},
	{ 660, 2020, 4000,   330, SPR_FACE_SANFONEIRO, -3,        {226, 214, 186}, {92, 62, 40}, {170, 106, 68}, {138, 80, 40}, 1},
	{-560, 2720, 3900,  -260, SPR_FACE_TRIANGULO, -4,         {52, 104, 168}, {196, 180, 146}, {122, 74, 50}, {222, 184, 96}, 2},
	{ 640, 2560, 3700,   440, SPR_FACE_CANTORA,   -1,         {214, 40, 50}, {226, 214, 200}, {182, 116, 76}, {48, 28, 24}, 0, 3, {60, 36, 30}},
	{ 420, 3000, 3500,   420, SPR_FACE_VO,        -1,         {150, 60, 120}, {120, 48, 96}, {186, 122, 84}, {214, 60, 50}, 0},
	{-330, 3080, 2700,  -200, SPR_FACE_MENINO,    SPR_VIOLAO, {40, 130, 80}, {170, 150, 110}, {168, 104, 66}, {34, 22, 18}, 0},
};

// Tela dividida: guitarra e baixo no vão entre as esteiras, o resto em volta do fogo.
static const Actor duo[] = {
	{-105, 1750, 3900,  -120, SPR_FACE_GUITARIST, SPR_GUITAR, {150, 34, 28}, {44, 52, 92}, {196, 128, 84}, {120, 66, 32}, 1},
	{ 105, 1850, 4000,   120, SPR_FACE_BASSIST,   SPR_BASS,   {34, 34, 42},  {70, 62, 56}, {150, 92, 58},  {128, 82, 54}, 3, 1, {58, 40, 30}},
	{ 460, 2700, 4000,   330, SPR_FACE_SANFONEIRO, -3,        {226, 214, 186}, {92, 62, 40}, {170, 106, 68}, {138, 80, 40}, 1},
	{-460, 2700, 4000,  -300, SPR_FACE_DRUMMER,   -2,         {212, 180, 96}, {60, 44, 36}, {222, 160, 114}, {112, 70, 42}, 4, 2, {128, 128, 128}},
};

// Cenas curtas da banda, uma por vez. Quem não está nelas segue tocando.
enum { PROSA_FOLE, GOLE_BAIXO, PROSA_COCO, RODOPIO, GOLE_GUITARRA, BRINDE, NACT };
static const int16_t act_len[NACT] = {420, 260, 420, 300, 260, 260};
static struct { int kind, t, wait, next; } act = {-1, 0, 240, 0};

static struct {                    // pose do ator neste quadro
	int x, z, yaw;                 // passeio, somado à posição de sempre
	int shift, dip, twist, nod;    // peso no pé, joelho, giro do tronco, cabeça
	int footl, footr, stride;      // pés: altura e passada
	int look, mouth, sip, hop;
} P;

static int ramp(int t, int len) {              // 0 -> 4096 em um segundo, fica, e volta
	int k = clampi((t < len / 2 ? t : len - t) * 4096 / 56, 0, 4096);
	return (k * k >> 12) * (12288 - 2 * k) >> 12;
}

static void act_step(void) {
	if (S->dead || S->scared || S->split) { act.kind = -1; act.wait = 180; return; }
	if (act.kind < 0) {
		if ((act.wait -= frame_dt) <= 0) { act.kind = act.next; act.t = 0; act.next = (act.next + 1) % NACT; }
	} else if ((act.t += frame_dt) >= act_len[act.kind]) { act.kind = -1; act.wait = 200 + rnd() % 160; }
}

static void go(int k, int dx, int dz, int dyaw) {   // vai até lá e volta, com passos
	P.x = dx * k >> 12; P.z = dz * k >> 12; P.yaw = dyaw * k >> 12;
	if ((dx || dz) && k > 0 && k < 4096) {
		int w = isin(act.t * 230);
		P.stride = w * 38 >> 12;
		P.footl = w > 0 ? w * 18 >> 12 : 0; P.footr = w < 0 ? -w * 18 >> 12 : 0;
	}
}

static void talk(int mine, int k) {            // um fala, o outro concorda com a cabeça
	if (k < 3600) return;
	if (((act.t / 70) & 1) == mine) P.mouth = 1600 + (isin(act.t * 400) + isin(act.t * 610)) / 2;
	else P.nod += isin(act.t * 150) * 260 >> 12;
}

static void pose(int i, int inst, int ph) {
	// swing, joelho, giro, cabeça: cada um dança do seu jeito
	static const int16_t feel[8][4] = {{11, 9, 130, 200}, {9, 7, 90, 260}, {15, 12, 170, 160}, {17, 9, 210, 150}, {13, 13, 120, 220}, {20, 10, 260, 120}, {13, 7, 150, 130}, {22, 16, 240, 280}};
	int e = S->playing ? 2300 + S->mult * 450 + (S->star ? 900 : 0) : 1300;
	int q = S->playing ? ph : tm * 34 + i * 900, half = isin(q / 2), full = isin(q);
	const int16_t *f = feel[i & 7];
	__builtin_memset(&P, 0, sizeof(P));
	P.shift = (f[0] * half >> 12) * e >> 12;
	P.dip   = (f[1] * (4096 + full) >> 13) * e >> 12;
	P.twist = (f[2] * isin(q / 2 + 500) >> 12) * e >> 12;
	P.nod   = (f[3] * full >> 12) * e >> 12;
	if (S->playing) {                          // o pé sem peso sai do chão
		int up = clampi(isin(q / 2) - 1400, 0, 4096), dn = clampi(-isin(q / 2) - 1400, 0, 4096);
		P.footr = up * f[1] >> 11; P.footl = dn * f[1] >> 11;
	}
	if (S->sing && S->playing && i != 4 && i != 7)     // quem canta; o menino e o triângulo só olham
		P.mouth = clampi(1500 + isin(q * 2 + i * 200) + isin(q * 3) / 2, 0, 4096);
	if (S->solo && i == 0) { P.nod -= 420; P.z = 60; P.dip += 8; }
	if (act.kind < 0) return;

	int t = act.t, len = act_len[act.kind], k = ramp(t, len), who = -1;
	switch (act.kind) {
	case PROSA_FOLE:
		if (i == 5) { go(k, -150, -430, -1010); talk(0, k); }
		if (i == 3) { go(k, 0, 0, 470); talk(1, k); }
		break;
	case PROSA_COCO:
		if (i == 4) { go(k, 60, -470, 860); talk(0, k); }
		if (i == 2) { go(k, 0, 0, -380); talk(1, k); }
		break;
	case RODOPIO:
		if (i == 6) { P.yaw = 8192 * clampi(t * 4096 / len, 0, 4096) >> 12; P.dip += 4; }
		if (i == 7) P.hop = isin(t * 41) < 0 ? -(isin(t * 41) * 50 >> 12) : isin(t * 41) * 50 >> 12;
		break;
	case GOLE_BAIXO:    who = 1; break;
	case GOLE_GUITARRA: who = 0; break;
	case BRINDE:        who = i == 5 ? 5 : 4; break;
	}
	if (who == i) {                            // sobe o copo, vira, sacode a cabeça
		P.sip = ramp(t, 170);
		if (t < 170) P.nod = -(P.sip * 620 >> 12);
		else if (t < 235) P.look = isin(t * 420) * 300 >> 12;
	}
}

static struct {                    // contexto do ator em desenho
	int x, y, z, s, sn, cs, k, side;
	int d;                         // posição na OT; as peças usam d + bias (pintor)
} A;

static struct { int r, g, b; } corner[8];      // luz pronta de cada canto das caixas

// Junta giro, escala e câmera numa matriz só: cada vértice custa um RTPS.
static void actor_matrix(void) {
	MATRIX m = cam;
	int sn = A.sn * A.s >> 12, cs = A.cs * A.s >> 12;
	m.m[0][0] = cs * 6554 >> 12; m.m[0][2] = sn * 6554 >> 12;
	m.m[1][1] = A.s;
	m.m[2][0] = -sn;             m.m[2][2] = cs;
	m.t[0] += A.x * 6554 >> 12; m.t[1] += A.y; m.t[2] += A.z;
	GTE_BARRIER();
	gte_SetRotMatrix(&m);
	gte_SetTransMatrix(&m);
	for (int i = 0; i < 8; i++) {
		int k = 2500 + ((i & 2) ? -900 : 700) + ((i & 1) ? -A.side : A.side) + (i < 4 ? 350 : -450);
		k = clampi(k, 350, 5200) * A.k >> 12;
		corner[i].r = 620 + (k * tint.r >> 8);
		corner[i].g = 620 + (k * tint.g >> 8);
		corner[i].b = 775 + (k * tint.b >> 8);
	}
}

static int av(int lx, int ly, int lz, DVECTOR *o) {
	return project(lx, ly, lz, o);             // o GTE já está com a matriz do ator
}

static int face_out(const DVECTOR *p) {        // orientação na tela
	return (p[1].vx - p[0].vx) * (p[2].vy - p[0].vy) - (p[2].vx - p[0].vx) * (p[1].vy - p[0].vy);
}

typedef struct { int16_t x, y, z; } P3;

static int skin_tex;               // textura do corpo: SPR_CLOTH, SPR_LEATHER ou -1 (pele)

// Caixa de 8 vértices: 0..3 em cima (fe, fd, te, td), 4..7 embaixo. Frente = -Z.
// A luz é por vértice, como se os cantos fossem arredondados.
static void hexa(const P3 *v, Rgb col, int tex, int bias) {
	static const uint8_t f[6][4] = {{0, 1, 4, 5}, {3, 2, 7, 6}, {2, 0, 6, 4}, {1, 3, 5, 7}, {2, 3, 0, 1}, {4, 5, 6, 7}};
	DVECTOR p[8];
	Rgb c8[8];
	if (skin_tex >= 0 && tex < 0)
		col = rgb_scale(col, 2900);            // a textura já clareia 1,4x
	for (int i = 0; i < 8; i++) {
		int d = av(v[i].x, v[i].y, v[i].z, &p[i]);
		if (d < NEAR)
			return;
		int r = col.r * corner[i].r >> 12, g = col.g * corner[i].g >> 12, b = col.b * corner[i].b >> 12;
		c8[i] = RGB(r > 255 ? 255 : r, g > 255 ? 255 : g, b > 255 ? 255 : b);
	}
	for (int i = 0; i < 6; i++) {
		DVECTOR q[4] = {p[f[i][0]], p[f[i][1]], p[f[i][2]], p[f[i][3]]};
		if (face_out(q) <= 0)
			continue;
		if (i == 0 && tex >= 0) {
			spr_quad(A.d + bias, tex, q, lit(RGB(140, 134, 128), 3500 * A.k >> 12, 900), 0);
			continue;
		}
		Rgb c[4] = {c8[f[i][0]], c8[f[i][1]], c8[f[i][2]], c8[f[i][3]]};
		if (skin_tex >= 0 && tex < 0)
			quad_gt(A.d + bias, skin_tex, (i & 1) * 16, 0, 48, 64, q, c);
		else
			quad_g(A.d + bias, q, c, 0);
	}
}

static void box(int cx, int cy, int cz, int hx, int hy, int hz, int top, Rgb c, int bias) {
	int tx = hx * top >> 6, tz = hz * top >> 6;
	P3 v[8] = {{cx - tx, cy - hy, cz - tz}, {cx + tx, cy - hy, cz - tz}, {cx - tx, cy - hy, cz + tz}, {cx + tx, cy - hy, cz + tz},
	           {cx - hx, cy + hy, cz - hz}, {cx + hx, cy + hy, cz - hz}, {cx - hx, cy + hy, cz + hz}, {cx + hx, cy + hy, cz + hz}};
	hexa(v, c, -1, bias);
}

// Segmento de braço/perna entre dois pontos.
static void limb(P3 a, P3 b, int t, Rgb c, int bias) {
	int dx = a.x - b.x, dy = a.y - b.y;
	if ((dx < 0 ? -dx : dx) > (dy < 0 ? -dy : dy)) {
		if (a.x > b.x) { P3 s = a; a = b; b = s; }
		P3 v[8] = {{a.x, a.y - t, a.z - t}, {b.x, b.y - t, b.z - t}, {a.x, a.y - t, a.z + t}, {b.x, b.y - t, b.z + t},
		           {a.x, a.y + t, a.z - t}, {b.x, b.y + t, b.z - t}, {a.x, a.y + t, a.z + t}, {b.x, b.y + t, b.z + t}};
		hexa(v, c, -1, bias);
	} else {
		if (a.y > b.y) { P3 s = a; a = b; b = s; }
		P3 v[8] = {{a.x - t, a.y, a.z - t}, {a.x + t, a.y, a.z - t}, {a.x - t, a.y, a.z + t}, {a.x + t, a.y, a.z + t},
		           {b.x - t, b.y, b.z - t}, {b.x + t, b.y, b.z - t}, {b.x - t, b.y, b.z + t}, {b.x + t, b.y, b.z + t}};
		hexa(v, c, -1, bias);
	}
}

static P3 rot(int x, int y, int z, int sn, int cs, int oy) {
	z -= y * P.nod >> 12;
	y += z * P.nod >> 12;
	return (P3) {(x * cs + z * sn) >> 12, y + oy, (z * cs - x * sn) >> 12};
}

// Figura plana presa à cabeça (chapéu, cabelo); sw balança a ponta de baixo.
static void head_quad(int id, int x0, int y0, int x1, int y1, int z, int hs, int hc, int oy, int sw, Rgb c, int bias) {
	DVECTOR q[4];
	int sz = 0;
	for (int i = 0; i < 4; i++) {
		P3 v = rot(((i & 1) ? x1 : x0) + (i & 2 ? sw : 0), (i & 2) ? y1 : y0, z, hs, hc, oy);
		sz = av(v.x, v.y, v.z, &q[i]);
	}
	if (sz > NEAR)
		spr_quad(A.d + bias, id, q, lit(c, 3300 * A.k >> 12, 800), 0);
}

// Loja -> desenho: 0 = cada um com o seu
static const uint8_t own_hat[] = {0, 1, 2, 5, 6};
static const Rgb hat_top[7] = {{0, 0, 0}, {120, 66, 32}, {222, 184, 96}, {128, 82, 54}, {112, 70, 42}, {60, 50, 58}, {60, 40, 30}};
static const int16_t guitars[] = {SPR_VIOLAO, SPR_GUITAR, SPR_VIOLA, SPR_OSSO};

// A mão larga o que faz e leva o copo à boca
static void sip(P3 *el, P3 *hl, int sh) {
	if (!P.sip) return;
	const P3 e = {-104, sh + 44, -66}, h = {-18, sh - 22, -96};
	el->x += (e.x - el->x) * P.sip >> 12; el->y += (e.y - el->y) * P.sip >> 12; el->z += (e.z - el->z) * P.sip >> 12;
	hl->x += (h.x - hl->x) * P.sip >> 12; hl->y += (h.y - hl->y) * P.sip >> 12; hl->z += (h.z - hl->z) * P.sip >> 12;
	box(hl->x + 6, hl->y - 14, hl->z - 6, 12, 15, 12, 76, RGB(190, 200, 190), -7);
}

static void actor(const Actor *a, int idx) {
	int ph   = S->beat + idx * 512;
	pose(idx, a->inst, ph);
	int sway = P.twist;
	if (S->scared)
		sway = (int) (rnd() % 40) - 20;        // tremedeira
	int yaw = a->yaw + P.yaw;
	A.x = a->x + P.x; if (WIDE && idx < 2) A.x += a->x < 0 ? -95 : 110;   // sobra lado: longe da esteira
	A.z = a->z + P.z; A.y = -P.hop; A.s = a->scale;
	A.sn = isin(yaw); A.cs = icos(yaw);
	DVECTOR o;
	A.d = depth(project(A.x, -200, A.z, &o));
	A.k = 1500 + light_at(A.x, A.z) + fire_lvl / 4;
	if (S->dead) A.k = 700;
	A.side = a->x < 0 ? -1100 : 1100;          // fogueira à direita/esquerda do ator
	actor_matrix();

	int hip = -165, sh = -285, hx = P.shift, hy = hip + P.dip, z1 = P.stride, z2 = -P.stride;
	skin_tex = SPR_CLOTH;
	if (a->inst == -1) {                       // vó: saia rodada
		box(hx / 2, -85 + P.dip / 2, 0, 76, 85 - P.dip / 2, 60, 36, a->pants, 2);
	} else {
		limb((P3) {-30 + hx, hy, 0}, (P3) {-34, -14 - P.footl, z1}, 23, a->pants, 2);
		limb((P3) {30 + hx, hy, 0}, (P3) {36, -14 - P.footr, -6 + z2}, 23, a->pants, 2);
		skin_tex = SPR_LEATHER;
		box(-35, -8 - P.footl, -14 + z1, 22, 9, 36, 60, RGB(110, 62, 34), 2);
		box(38, -8 - P.footr, -20 + z2, 22, 9, 36, 60, RGB(110, 62, 34), 2);
	}
	// da cintura para cima, o corpo vai no balanço: muda a matriz, não os vértices
	A.x += hx; A.y += P.dip;
	A.sn = isin(yaw + sway); A.cs = icos(yaw + sway);
	actor_matrix();
	// tronco (mais largo no ombro)
	skin_tex = SPR_CLOTH;
	box(0, (hip + sh) / 2, 0, 50, (hip - sh) / 2 + 4, 34, 80, a->shirt, 1);
	if (a->hat & 1) {                          // colete de couro
		skin_tex = SPR_LEATHER;
		box(0, (hip + sh) / 2 - 4, 8, 55, (hip - sh) / 2 - 12, 34, 80, a->top, 1);
	}

	// cabeça com o rosto; no medo, vira para o mato
	int look = S->scared ? 1500 + (isin(tm * 40 + idx * 900) * 420 >> 12) : (isin(ph / 4 + idx * 999) * 120 >> 12) + P.look - sway / 2;
	if (a->x > 0 && S->scared) look = -look;
	int hs = isin(look), hc = icos(look), oy = sh - 68;
	P3 h[8];
	skin_tex = -1;
	for (int i = 0; i < 8; i++)
		h[i] = rot((i & 1) ? 58 : -58, i < 4 ? -62 : 62, (i & 2) ? 50 : -50, hs, hc, oy);
	hexa(h, a->hat ? RGB(50, 32, 24) : a->skin, a->face, -1);
	if (P.mouth > 700 && A.z < 2800) {         // boca aberta por cima do rosto
		DVECTOR m[4];
		int mh = 3 + (P.mouth * 13 >> 12), sz = 0;
		for (int i = 0; i < 4; i++) {
			P3 v = rot((i & 1) ? 13 : -13, 37 + ((i & 2) ? mh : -mh / 3), -52, hs, hc, oy);
			sz = av(v.x, v.y, v.z, &m[i]);
		}
		if (sz > NEAR && face_out(m) > 0) quad_f(A.d - 2, m, lit(RGB(70, 18, 18), 2400, 500), 0);
	}
	int hat = a->hat && equip.hat ? own_hat[equip.hat] : a->hat;
	if (hat) {
		for (int i = 0; i < 8; i++)
			h[i] = rot((i & 1) ? (i < 4 ? 44 : 60) : (i < 4 ? -44 : -60), i < 4 ? -104 : -58, (i & 2) ? 52 : -52, hs, hc, oy);
		skin_tex = SPR_LEATHER;
		hexa(h, equip.hat ? hat_top[hat] : a->top, -1, -2);
		static const struct { int16_t spr, w, y0, y1; } hats[] = {
			{SPR_HAT, 94, -124, -36}, {SPR_HAT_PALHA, 108, -128, -40}, {SPR_HAT_COWBOY, 104, -134, -40}, {SPR_HAT_QUENGA, 88, -122, -34},
			{SPR_HAT_CARTOLA, 92, -150, -44}, {SPR_HAT_COROA, 84, -148, -44}};
		int k = hat - 1;
		head_quad(hats[k].spr, -hats[k].w, hats[k].y0, hats[k].w, hats[k].y1, -56, hs, hc, oy, 0, RGB(136, 130, 124), -3);
	} else {                                   // lenço da vó, cabelo do menino
		for (int i = 0; i < 8; i++)
			h[i] = rot((i & 1) ? (i < 4 ? 44 : 62) : (i < 4 ? -44 : -62), i < 4 ? -86 : -44, (i & 2) ? 58 : (i < 4 ? -40 : -52), hs, hc, oy);
		skin_tex = a->hair ? SPR_LEATHER : a->inst == -1 ? SPR_CLOTH : -1;
		hexa(h, a->top, -1, -2);
	}
	if (a->hair) {
		int sw = sway / 7 + (isin(tm * 40 + idx * 600) * 5 >> 12);
		if (a->hair == 2) {
			head_quad(SPR_CHIQUINHA, -112, -26, -52, 100, 0, hs, hc, oy, sw - 14, a->hcol, -2);
			head_quad(SPR_CHIQUINHA, 52, -26, 112, 100, 0, hs, hc, oy, sw + 14, a->hcol, -2);
		} else {                               // atrás da cabeça e mechas por cima dos ombros
			int len = a->hair == 3 ? 270 : 150, w = a->hair == 3 ? 100 : 90;
			head_quad(SPR_HAIR, -w, -70, w, len, 40, hs, hc, oy, sw, a->hcol, 3);
			head_quad(SPR_HAIR, -84, -40, -46, len - 40, -46, hs, hc, oy, sw, a->hcol, -2);
			head_quad(SPR_HAIR, 46, -40, 84, len - 40, -46, hs, hc, oy, sw, a->hcol, -2);
		}
	}

	// braços e instrumento
	P3 sl = {-66, sh + 14, 0}, sr = {66, sh + 14, 0};
	int strum = S->playing && !P.sip ? isin(ph * 2) * 24 >> 12 : 0;
	if (a->inst >= 0) {
		int mid = (hip + sh) / 2 + 22, tilt = 330 + (isin(ph / 2) * 60 >> 12);
		int s = isin(tilt), c = icos(tilt);
		DVECTOR q[4];
		int sz = 0;
		static const int16_t g[4][2] = {{-104, -52}, {186, -52}, {-104, 52}, {186, 52}};
		int inst = a->inst == SPR_GUITAR ? guitars[equip.inst] : a->inst;
		// Volume: fatias escuras atrás do tampo dão a espessura da caixa
		for (int z = a->z < 2000 ? -34 : -58; z >= -58; z -= 8) {
			for (int i = 0; i < 4; i++)
				sz = av((g[i][0] * c + g[i][1] * s) >> 12, mid + ((g[i][1] * c - g[i][0] * s) >> 12), z, &q[i]);
			if (sz > NEAR && z > -58)
				spr_quad(A.d - 4, inst, q, lit(RGB(70, 60, 56), 2600 * A.k >> 12, 600), 0);
		}
		if (sz > NEAR)
			spr_quad(A.d - 5, inst, q, lit(RGB(150, 144, 136), 3500 * A.k >> 12, 900), 0);
		P3 el = {-92, mid + 6, -34}, hl = {-34, mid + strum, -66};
		P3 er = {100, mid + 4, -40}, hr = {112 + (isin(ph / 2) * 14 >> 12), mid - 52, -68};
		skin_tex = -1; sip(&el, &hl, sh);
		skin_tex = SPR_CLOTH; limb(sl, el, 17, a->shirt, 0); skin_tex = -1;
		limb(el, hl, 14, a->skin, -5);
		skin_tex = SPR_CLOTH; limb(sr, er, 17, a->shirt, 0); skin_tex = -1;
		limb(er, hr, 14, a->skin, -5);
	} else if (a->inst == -2) {                // zabumba a tiracolo
		int mid = hip + 6;
		P3 v[2][8];
		DVECTOR rim[8];
		int sz = 0;
		for (int i = 0; i < 8; i++) {
			int x = icos(i * 512 + 256) * 80 >> 12, y = isin(i * 512 + 256) * 80 >> 12;
			v[0][i] = (P3) {x, mid + y, -112};
			v[1][i] = (P3) {x, mid + y, -44};
			av(x, mid + y, -112, &rim[i]);
		}
		for (int i = 0; i < 8; i++) {
			int j = (i + 1) & 7;
			DVECTOR q[4] = {rim[i], rim[j]};
			sz = av(v[1][i].x, v[1][i].y, -44, &q[2]);
			av(v[1][j].x, v[1][j].y, -44, &q[3]);
			if (sz > NEAR)
				quad_f(A.d - 3, q, lit(RGB(170, 44, 30), (1500 + (i & 3) * 700) * A.k >> 12, 600), 0);
		}
		DVECTOR q[4];
		av(-82, mid - 82, -113, &q[0]); av(82, mid - 82, -113, &q[1]);
		av(-82, mid + 82, -113, &q[2]); sz = av(82, mid + 82, -113, &q[3]);
		if (sz > NEAR)
			spr_quad(A.d - 4, SPR_DRUM, q, lit(RGB(146, 140, 132), 3500 * A.k >> 12, 900), 0);
		int hit = S->playing ? (isin(ph) > 0 ? isin(ph) * 60 >> 12 : 0) : 20;
		P3 el = {-104, mid - 40, -50}, hl = {-70, mid - 30 - hit, -124};
		P3 er = {104, mid - 40, -50}, hr = {70, mid - 90 + hit, -124};
		skin_tex = SPR_CLOTH; limb(sl, el, 17, a->shirt, 0); skin_tex = -1; limb(el, hl, 14, a->skin, -5);
		skin_tex = SPR_CLOTH; limb(sr, er, 17, a->shirt, 0); skin_tex = -1; limb(er, hr, 14, a->skin, -5);
		limb(hl, (P3) {-20, mid - 6 - hit / 2, -128}, 5, RGB(210, 170, 110), -6);
	} else if (a->inst == -3) {                // sanfona: o fole abre e fecha em leque
		int mid = (hip + sh) / 2 + 14;
		int op  = S->playing ? (isin(ph / 2) + 4096) * 34 >> 13 : 6;
		int in  = 14 + op / 3, fan = op * 5;       // fole mais aberto em cima
		int sn = isin(fan), cs = icos(fan);
		static const int16_t kx[4] = {-46, 0, -46, 0}, bx[4] = {0, 40, 0, 40};
		P3 t[8], b[8], f[8];
		for (int i = 0; i < 8; i++) {
			int y = i < 4 ? -62 : 62, z = (i & 2) ? -40 : -96;
			int u = kx[i & 1], v = bx[i & 1];
			t[i] = (P3) {-in + ((u * cs + y * sn) >> 12), mid + ((y * cs - u * sn) >> 12), z};
			b[i] = (P3) {in + op / 2 + ((v * cs - y * sn) >> 12), mid + ((y * cs + v * sn) >> 12), z};
		}
		for (int i = 0; i < 8; i++) {
			f[i] = (i & 1) ? b[i - 1] : t[i + 1];
			f[i].z += (i & 2) ? 0 : 6;
		}
		skin_tex = SPR_LEATHER;
		hexa(f, RGB(150, 36, 34), SPR_SANF_F, -4);
		skin_tex = -1;
		hexa(t, RGB(160, 26, 28), SPR_SANF_T, -4);
		hexa(b, RGB(160, 26, 28), SPR_SANF_B, -4);
		int key = S->playing ? isin(ph * 4) * 10 >> 12 : 0;
		P3 el = {-104, mid + 26, -34}, hl = {t[0].x + 14, mid + 4 + key, -108};
		P3 er = {108 + op / 2, mid + 30, -34}, hr = {b[1].x + 4, mid + 2, -90};
		skin_tex = SPR_CLOTH; limb(sl, el, 17, a->shirt, 0); skin_tex = -1; limb(el, hl, 13, a->skin, -5);
		skin_tex = SPR_CLOTH; limb(sr, er, 17, a->shirt, 0); skin_tex = -1; limb(er, hr, 13, a->skin, -5);
	} else if (a->inst == -4) {                // triângulo: uma mão segura, a outra malha o ferro
		int hit = S->playing ? isin(ph * 4) * 16 >> 12 : 14;
		int swing = S->playing ? isin(ph * 2) * 5 >> 12 : 0, ty = sh + 26;
		DVECTOR q[4];
		av(14 + swing, ty - 4, -100, &q[0]);  av(134 + swing, ty - 4, -100, &q[1]);
		av(14 - swing, ty + 116, -100, &q[2]);
		int sz = av(134 - swing, ty + 116, -100, &q[3]);
		if (sz > NEAR) {
			spr_quad(A.d - 4, SPR_TRIANG, q, lit(RGB(170, 170, 176), 3700 * A.k >> 12, 1200), 0);
			if (S->playing && hit < -9)            // tinido
				spr_draw(A.d - 6, SPR_SPARK, (q[2].vx + q[3].vx) / 2 - 7, q[2].vy - 7, 14, 10, RGB(170, 160, 130), F_ADD);
		}
		P3 el = {-88, sh + 86, -46}, hl = {-14, ty + 82 + hit, -104};
		P3 er = {104, sh + 74, -40}, hr = {74, ty - 12, -100};
		skin_tex = -1;
		if (P.sip) sip(&el, &hl, sh);
		else limb(hl, (P3) {62, ty + 92 + hit / 2, -108}, 4, RGB(200, 204, 214), -5);
		skin_tex = SPR_CLOTH; limb(sl, el, 17, a->shirt, 0); skin_tex = -1; limb(el, hl, 14, a->skin, -5);
		skin_tex = SPR_CLOTH; limb(sr, er, 17, a->shirt, 0); skin_tex = -1; limb(er, hr, 14, a->skin, -5);
	} else {                                   // vó batendo palma
		int clap = S->playing ? (isin(ph) + 4096) * 34 >> 13 : 30;
		P3 el = {-88, sh + 80, -40}, hl = {-8 - clap, sh + 50, -88};
		P3 er = {88, sh + 80, -40}, hr = {8 + clap, sh + 50, -88};
		skin_tex = -1; sip(&el, &hl, sh);
		skin_tex = SPR_CLOTH; limb(sl, el, 16, a->shirt, 0); skin_tex = -1; limb(el, hl, 13, a->skin, -5);
		skin_tex = SPR_CLOTH; limb(sr, er, 16, a->shirt, 0); skin_tex = -1; limb(er, hr, 13, a->skin, -5);
	}
	GTE_BARRIER();
	gte_SetRotMatrix(&cam);
	gte_SetTransMatrix(&cam);
	// sombra que a fogueira joga para fora da roda
	DVECTOR q[4];
	int ax = A.x - hx, dx = ax / 5, dz = (A.z - FIRE_Z) / 5;
	int s0 = project(ax - 70, 0, A.z, &q[0]);
	project(ax + 70, 0, A.z, &q[1]);
	int s1 = project(ax - 80 + dx * 2, 0, A.z + dz, &q[2]);
	project(ax + 80 + dx * 2, 0, A.z + dz, &q[3]);
	if (s0 > NEAR && s1 > NEAR)
		quad_f(Z_GROUND - 1, q, RGB(4, 3, 6), F_HALF);
}

/* ---------------------------------------------------------------- lendas no breu */

static const struct { int16_t spr, frames, w, h, speed, rate, base; } leg[] = {
	{SPR_MULA0,     4, 860, 640, 19, 5, 0},
	{SPR_BOITATA0,  4, 980, 470, 13, 8, -90},
	{SPR_LOBO0,     2, 470, 670,  8, 14, 0},
	{SPR_CURUPIRA0, 2, 330, 400,  9, 9, 0},
	{SPR_CAIPORA0,  2, 640, 530, 14, 7, 0},
};
static struct { int on, kind, x, dir, next, wait; } gh;

static void legends(void) {
	int want = S->star || S->solo || S->haunt || (S->mult >= 4 && S->playing);
	if (!gh.on) {
		gh.wait -= frame_dt * ((S->star || S->solo) ? 4 : 1);
		if (want && gh.wait <= 0 && !S->dead) {
			gh.on = 1;
			gh.kind = gh.next;
			gh.next = (gh.next + 1) % 5;
			gh.dir = (rnd() & 1) ? 1 : -1;
			gh.x = -gh.dir * 2700;
		}
	}
	if (gh.on) {
		int k = gh.kind, w = leg[k].w, h = leg[k].h;
		gh.x += gh.dir * leg[k].speed * frame_dt;
		if (gh.x * gh.dir > 2700) {
			gh.on = 0;
			gh.wait = 260;
		}
		int f  = (tm / leg[k].rate) % leg[k].frames;
		int hop = k == 3 ? -((isin(tm * 170) < 0 ? -isin(tm * 170) : isin(tm * 170)) * 90 >> 12) : 0;
		int y  = leg[k].base + hop, br = clampi(1500 + reveal, 1500, 5200);
		// Clarão por trás para a silhueta se destacar do breu
		billboard(SPR_GLOW, gh.x, y + h / 4, 3560, w * 2, h * 3 / 2, rgb_scale(tint, br / 3), F_ADD, 1);
		billboard(leg[k].spr + f, gh.x, y, 3500, w, h, rgb_scale(RGB(134, 130, 128), br), gh.dir < 0 ? F_FLIP : 0, 0);
	}
	// Pares de olhos acendendo e piscando no mato
	static const int16_t ey[][3] = {{-1750, -170, 4020}, {-1080, -250, 4100}, {-420, -130, 4120}, {380, -210, 4100}, {960, -150, 4000}, {2050, -230, 4030}, {-2350, -260, 4060}, {-760, -330, 4300}};
	int n = S->dead ? 8 : S->scared ? 7 : 2 + (reveal * 6 >> 12);
	for (int i = 0; i < 8 && i < n; i++) {
		int c = (tm + i * 97) % (230 + i * 31);
		if (c < 9 || c > 190 + i * 11)
			continue;
		int b = clampi(c * 5, 0, 150);
		billboard(SPR_EYES, ey[i][0], ey[i][1], ey[i][2], 130, 60, (S->star || i % 3 == 1) ? RGB(b, b / 4, b / 6) : RGB(b, b, b / 2), F_ADD, -8);
	}
}

// Chefe da Batalha, em pé no vão entre as esteiras.
static void boss(int kind) {
	int mula = kind == 2, b = isin(S->beat) * 14 >> 12;
	int x = S->hurt ? (int) (rnd() % 24) - 12 : isin(S->beat / 4) * 30 >> 12;
	int f = mula ? (S->beat >> 11) & 3 : (S->beat >> 12) & 1;
	int w = mula ? 560 : 400, h = (mula ? 430 : 590) + b;
	Rgb c = S->hurt && (tm & 4) ? RGB(200, 70, 60) : RGB(150, 144, 138);
	billboard(SPR_GLOW, x, h / 3, 1960, w * 2, h * 5 / 3, S->hurt ? RGB(30, 20, 40) : RGB(120, 30, 16), F_ADD, 1);
	billboard((mula ? SPR_MULA0 : SPR_LOBO0) + f, x, 0, 1900, w, h, c, F_FLIP, 0);
}

/* ---------------------------------------------------------------- quadro */

void scene_reset(int zoom) {
	zoom_cur = zoom;
	fire_lvl = 1400;
	star_mix = reveal = 0;
	gh.on = 0;
	gh.wait = 90;
	act.kind = -1;
	act.wait = 240;
}

static int ease(int cur, int to, int shift) {
	for (int i = 0; i < frame_dt; i++) {
		int d = (to - cur) >> shift;
		cur += d ? d : (to > cur) - (to < cur);
	}
	return cur;
}

void scene_draw(const SceneState *s) {
	static const int16_t lv[5] = {900, 1300, 2300, 3300, 4096};
	S = s;
	tm += frame_dt;
	int to = s->dead ? 0 : lv[clampi(s->mult, 0, 4)] + (s->star ? 700 : 0);
	fire_lvl = ease(fire_lvl, to, to < fire_lvl ? 4 : 5);
	star_mix = ease(star_mix, s->star ? 4096 : 0, 3);
	int rv = s->star ? 4096 : s->solo ? 3400 : s->haunt ? 2400 : (clampi(s->mult, 1, 4) - 1) * 1300;
	reveal   = ease(reveal, rv, 5);
	zoom_cur = ease(zoom_cur, s->zoom, 5);
	flick = 3700 + ((isin(tm * 170) + isin(tm * 283) + isin(tm * 97)) * 260 >> 12);
	static const Rgb ft[3] = {{255, 158, 78}, {96, 176, 250}, {110, 235, 90}};
	Rgb t0 = ft[equip.fire];
	tint.r = t0.r + ((90 - t0.r) * star_mix >> 12);
	tint.g = t0.g + ((194 - t0.g) * star_mix >> 12);
	tint.b = t0.b + ((255 - t0.b) * star_mix >> 12);

	int z   = zoom_cur;
	int hor = 64 + (z * 14 >> 12);
	sky(hor);
	// Zoom: a câmera desce, recua um tico e fecha o foco na roda da fogueira.
	geom_view(z * -40 >> 12, -411 + (z * 40 >> 12), z * -160 >> 12, 256, hor, 256 + (z * 150 >> 12));
	ground();
	yard();
	legends();
	bonfire();
	act_step();
	if (s->split) {
		if (s->boss) boss(s->boss);
		for (int i = s->boss ? 2 : 0; i < (int) (sizeof(duo) / sizeof(duo[0])); i++)
			actor(&duo[i], i == 2 ? 3 : i == 3 ? 2 : i);
	} else
		for (int i = 0; i < (int) (sizeof(band) / sizeof(band[0])); i++)
			actor(&band[i], i);
}
