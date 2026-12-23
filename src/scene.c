// Quintal escuro: fogueira reativa, banda da família e lendas no breu.
#include "scene.h"

// As macros do GTE não avisam o compilador de que leem a memória; sem isto o GCC
// descarta as escritas em v/m por parecerem inúteis.
#define GTE_BARRIER() __asm__ volatile("" ::: "memory")

int view_h = 256;
static int fire_lvl = 1400, zoom_cur, flick = 4096, star_mix, reveal, tm;
static const SceneState *S;

/* ---------------------------------------------------------------- GTE */

// Câmera sem rotação; a linha X leva o fator 1,6 do pixel estreito de 512x240.
void geom_view(int cx, int cy, int cz, int ofx, int ofy, int h) {
	MATRIX m = {{{6554, 0, 0}, {0, 4096, 0}, {0, 0, 4096}}, {0, 0, 0}};
	m.t[0] = -cx * 6554 >> 12;
	m.t[1] = -cy;
	m.t[2] = -cz;
	GTE_BARRIER();
	gte_SetRotMatrix(&m);
	gte_SetTransMatrix(&m);
	gte_SetGeomOffset(ofx, ofy);
	gte_SetGeomScreen(h);
	view_h = h;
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

// Intensidade (4.12) da fogueira num ponto do chão.
static int light_at(int x, int z) {
	int dx = x, dz = z - FIRE_Z;
	int d = isqrt(dx * dx + dz * dz);
	int radius = 700 + (fire_lvl * 2300 >> 12);
	int k = 4096 - d * 4096 / radius;
	if (k <= 0)
		return 0;
	k = k * (3000 + (k * 1096 >> 12)) >> 12;
	return (k * flick >> 12) * (1600 + (fire_lvl * 2496 >> 12)) >> 12;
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
	static const int16_t rad[RINGS] = {0, 260, 560, 950, 1450, 2100, 3000};
	DVECTOR p[RINGS][SECT];
	Rgb     c[RINGS][SECT];
	int16_t z[RINGS][SECT];
	for (int r = 0; r < RINGS; r++)
		for (int a = 0; a < SECT; a++) {
			int x = icos(a * 4096 / SECT) * rad[r] >> 12;
			int w = FIRE_Z + (isin(a * 4096 / SECT) * rad[r] >> 12);
			z[r][a] = project(x, 0, w, &p[r][a]);
			int k = light_at(x, w) + (isin(tm * 90 + a * 1300 + r * 900) * 160 >> 12);
			c[r][a] = lit(((r * 5 + a * 3) & 3) ? RGB(118, 74, 42) : RGB(104, 68, 40), k < 0 ? 0 : k, 230);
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
	for (int i = -5; i < 6; i++) {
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
	int base = star_mix > 2048 ? SPR_BONFIRE_SP0 : SPR_BONFIRE0;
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
	int16_t face, inst;            // inst: SPR do instrumento, -1 = palmas, -2 = zabumba
	Rgb     shirt, pants, skin, top;
	uint8_t hat;                   // 1 = chapéu de couro, 0 = lenço/cabelo
} Actor;

static const Actor band[] = {
	{-430,  930, 4096,  -260, SPR_FACE_GUITARIST, SPR_GUITAR, {150, 34, 28}, {44, 52, 92}, {196, 128, 84}, {120, 66, 32}, 1},
	{ 640, 1400, 4300,   300, SPR_FACE_BASSIST,   SPR_BASS,   {34, 34, 42},  {70, 62, 56}, {150, 92, 58},  {104, 58, 28}, 1},
	{-690, 2150, 4000,  -420, SPR_FACE_DRUMMER,   -2,         {212, 180, 96}, {60, 44, 36}, {222, 160, 114}, {134, 76, 38}, 1},
	{ 560, 2350, 3500,   500, SPR_FACE_VO,        -1,         {150, 60, 120}, {120, 48, 96}, {186, 122, 84}, {214, 60, 50}, 0},
	{-330, 3080, 2700,  -200, SPR_FACE_MENINO,    SPR_VIOLAO, {40, 130, 80}, {170, 150, 110}, {168, 104, 66}, {34, 22, 18}, 0},
};

static struct {                    // contexto do ator em desenho
	int x, y, z, s, sn, cs, k, side;
	int d;                         // posição na OT; as peças usam d + bias (pintor)
} A;

static int av(int lx, int ly, int lz, DVECTOR *o) {
	lx = lx * A.s >> 12; ly = ly * A.s >> 12; lz = lz * A.s >> 12;
	return project(A.x + ((lx * A.cs + lz * A.sn) >> 12), A.y + ly, A.z + ((lz * A.cs - lx * A.sn) >> 12), o);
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
	int sz = 0;
	if (skin_tex >= 0 && tex < 0)
		col = rgb_scale(col, 2900);            // a textura já clareia 1,4x
	for (int i = 0; i < 8; i++) {
		int d = av(v[i].x, v[i].y, v[i].z, &p[i]);
		if (d < NEAR)
			return;
		sz += d;
		int k = 2500 + ((i & 2) ? -900 : 700) + ((i & 1) ? -A.side : A.side) + (i < 4 ? 350 : -450);
		c8[i] = lit(col, clampi(k, 350, 5200) * A.k >> 12, 620);
	}
	sz >>= 3;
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
	return (P3) {(x * cs + z * sn) >> 12, y + oy, (z * cs - x * sn) >> 12};
}

static void actor(const Actor *a, int idx) {
	int ph   = S->beat + idx * 512;
	int bob  = S->playing ? (isin(ph) * 9 >> 12) : (isin(tm * 24 + idx * 800) * 4 >> 12);
	int sway = S->playing ? (isin(ph / 2) * 110 >> 12) : 0;
	if (S->scared)
		sway = (int) (rnd() % 40) - 20;        // tremedeira
	int yaw = a->yaw + sway;
	A.x = a->x; A.z = a->z; A.y = 0; A.s = a->scale;
	A.sn = isin(yaw); A.cs = icos(yaw);
	DVECTOR o;
	A.d = depth(project(A.x, -200, A.z, &o));
	A.k = 1500 + light_at(a->x, a->z) + fire_lvl / 4;
	if (S->dead) A.k = 700;
	A.side = a->x < 0 ? -1100 : 1100;          // fogueira à direita/esquerda do ator

	int hip = -165, sh = -285 + bob, tap = S->playing ? (isin(ph) > 2000 ? -10 : 0) : 0;
	skin_tex = SPR_CLOTH;
	if (a->inst == -1) {                       // vó: saia rodada
		box(0, -85, 0, 76, 85, 60, 36, a->pants, 2);
	} else {
		limb((P3) {-30, hip, 0}, (P3) {-34, -14, 0}, 23, a->pants, 2);
		limb((P3) {30, hip, 0}, (P3) {36, -14 + tap, -6}, 23, a->pants, 2);
		skin_tex = SPR_LEATHER;
		box(-35, -8, -14, 22, 9, 36, 60, RGB(110, 62, 34), 2);
		box(38, -8 + tap, -20, 22, 9, 36, 60, RGB(110, 62, 34), 2);
	}
	// tronco (mais largo no ombro)
	skin_tex = SPR_CLOTH;
	box(0, (hip + sh) / 2, 0, 50, (hip - sh) / 2 + 4, 34, 80, a->shirt, 1);
	if (a->hat) {                              // colete de couro
		skin_tex = SPR_LEATHER;
		box(0, (hip + sh) / 2 - 4, 8, 55, (hip - sh) / 2 - 12, 34, 80, a->top, 1);
	}

	// cabeça com o rosto; no medo, vira para o mato
	int look = S->scared ? 1500 + (isin(tm * 40 + idx * 900) * 420 >> 12) : (isin(ph / 4 + idx * 999) * 120 >> 12);
	if (a->x > 0 && S->scared) look = -look;
	int hs = isin(look), hc = icos(look), oy = sh - 68;
	P3 h[8];
	skin_tex = -1;
	for (int i = 0; i < 8; i++)
		h[i] = rot((i & 1) ? 58 : -58, i < 4 ? -62 : 62, (i & 2) ? 50 : -50, hs, hc, oy);
	hexa(h, a->hat ? RGB(50, 32, 24) : a->skin, a->face, -1);
	if (a->hat) {
		for (int i = 0; i < 8; i++)
			h[i] = rot((i & 1) ? (i < 4 ? 44 : 60) : (i < 4 ? -44 : -60), i < 4 ? -104 : -58, (i & 2) ? 52 : -52, hs, hc, oy);
		skin_tex = SPR_LEATHER;
		hexa(h, a->top, -1, -2);
		static const int16_t hx[4][2] = {{-94, -124}, {94, -124}, {-94, -36}, {94, -36}};
		DVECTOR q[4];
		int sz = 0;
		for (int i = 0; i < 4; i++) {
			P3 v = rot(hx[i][0], hx[i][1], -56, hs, hc, oy);
			sz = av(v.x, v.y, v.z, &q[i]);
		}
		if (sz > NEAR)
			spr_quad(A.d - 3, SPR_HAT, q, lit(RGB(136, 130, 124), 3300 * A.k >> 12, 800), 0);
	} else {                                   // lenço da vó, cabelo do menino
		for (int i = 0; i < 8; i++)
			h[i] = rot((i & 1) ? (i < 4 ? 44 : 62) : (i < 4 ? -44 : -62), i < 4 ? -86 : -44, (i & 2) ? 58 : (i < 4 ? -40 : -52), hs, hc, oy);
		if (a->inst == -1) skin_tex = SPR_CLOTH;
		hexa(h, a->top, -1, -2);
	}

	// braços e instrumento
	P3 sl = {-66, sh + 14, 0}, sr = {66, sh + 14, 0};
	int strum = S->playing ? isin(ph * 2) * 24 >> 12 : 0;
	if (a->inst >= 0) {
		int mid = (hip + sh) / 2 + 22, tilt = 330 + (isin(ph / 2) * 60 >> 12);
		int s = isin(tilt), c = icos(tilt);
		DVECTOR q[4];
		int sz = 0;
		static const int16_t g[4][2] = {{-104, -52}, {186, -52}, {-104, 52}, {186, 52}};
		for (int i = 0; i < 4; i++)
			sz = av((g[i][0] * c + g[i][1] * s) >> 12, mid + ((g[i][1] * c - g[i][0] * s) >> 12), -58, &q[i]);
		if (sz > NEAR)
			spr_quad(A.d - 4, a->inst, q, lit(RGB(150, 144, 136), 3500 * A.k >> 12, 900), 0);
		P3 el = {-92, mid + 6, -34}, hl = {-34, mid + strum, -66};
		P3 er = {100, mid + 4, -40}, hr = {112 + (isin(ph / 2) * 14 >> 12), mid - 52, -68};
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
	} else {                                   // vó batendo palma
		int clap = S->playing ? (isin(ph) + 4096) * 34 >> 13 : 30;
		P3 el = {-88, sh + 80, -40}, hl = {-8 - clap, sh + 50, -88};
		P3 er = {88, sh + 80, -40}, hr = {8 + clap, sh + 50, -88};
		skin_tex = SPR_CLOTH; limb(sl, el, 16, a->shirt, 0); skin_tex = -1; limb(el, hl, 13, a->skin, -5);
		skin_tex = SPR_CLOTH; limb(sr, er, 16, a->shirt, 0); skin_tex = -1; limb(er, hr, 13, a->skin, -5);
	}
	// sombra que a fogueira joga para fora da roda
	DVECTOR q[4];
	int dx = a->x / 5, dz = (a->z - FIRE_Z) / 5;
	int z0 = project(a->x - 70, 0, a->z, &q[0]);
	project(a->x + 70, 0, a->z, &q[1]);
	int z1 = project(a->x - 80 + dx * 2, 0, a->z + dz, &q[2]);
	project(a->x + 80 + dx * 2, 0, a->z + dz, &q[3]);
	if (z0 > NEAR && z1 > NEAR)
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

/* ---------------------------------------------------------------- quadro */

void scene_reset(int zoom) {
	zoom_cur = zoom;
	fire_lvl = 1400;
	star_mix = reveal = 0;
	gh.on = 0;
	gh.wait = 90;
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
	tint.r = 255 - (star_mix * 165 >> 12);
	tint.g = 158 + (star_mix * 36 >> 12);
	tint.b = 78 + (star_mix * 177 >> 12);

	int z   = zoom_cur;
	int hor = 64 + (z * 14 >> 12);
	sky(hor);
	// Zoom: a câmera desce, recua um tico e fecha o foco na roda da fogueira.
	geom_view(z * -40 >> 12, -411 + (z * 40 >> 12), z * -160 >> 12, 256, hor, 256 + (z * 150 >> 12));
	ground();
	yard();
	legends();
	bonfire();
	for (int i = 0; i < (int) (sizeof(band) / sizeof(band[0])); i++)
		actor(&band[i], i);
}
