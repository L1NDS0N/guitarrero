// Quintal escuro: fogueira reativa, banda da família e lendas no breu.
#include "scene_int.h"

// As macros do GTE não avisam o compilador de que leem a memória; sem isto o GCC
// descarta as escritas em v/m por parecerem inúteis.
#define GTE_BARRIER() __asm__ volatile("" ::: "memory")

// Carrega giro e posição no GTE. As macros do SDK estragam $t0 e $t1 sem avisar o compilador: a lista no fim avisa. Precisa
// ser função à parte, para m não cair num deles.
#ifdef __mips__
#define GTE_SPOILS "$8", "$9", "$10", "memory"
#else
#define GTE_SPOILS "memory"
#endif
static void __attribute__((noinline)) gte_matrix(const MATRIX *m) {
	GTE_BARRIER();
	gte_SetRotMatrix(m);
	gte_SetTransMatrix(m);
	__asm__ volatile("" ::: GTE_SPOILS);
}

int view_h = 256;
static MATRIX cam;                 // câmera atual, base das matrizes dos atores
static int fire_lvl = 1400, zoom_cur, flick = 4096, star_mix, tm;
int reveal, boo = 9999, hush, pets_hat, legend_hat;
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
	gte_matrix(&m);
	gte_SetGeomOffset(ofx, ofy);
	gte_SetGeomScreen(h);
	view_h = PX(h);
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
static inline int depth(int sz) { return clampi(Z_SCENE + (sz >> 3), Z_SCENE, Z_GROUND - 1); }

// Figura sempre de frente, apoiada em (x, y, z). w/h em unidades de mundo.
void billboard(int id, int x, int y, int z, int w, int h, Rgb c, int flags, int bias) {
	DVECTOR p;
	int sz = project(x, y, z, &p);
	if (sz < NEAR)
		return;
	int pw = (w * 13 / 8) * view_h / sz, ph = h * view_h / sz;
	spr_draw(depth(sz) + bias, id, p.vx - pw / 2, p.vy - ph, pw, ph, c, flags);
}

// A mesma figura pendurada: inclina em volta do ponto de apoio. ox, oy: do apoio ao meio do pé da figura.
void puppet_board(int id, int x, int y, int z, int ox, int oy, int w, int h, Rgb c, int flags, int bias, int tilt) {
	DVECTOR p, q[4];
	int sz = project(x, y, z, &p), sn = isin(tilt), cs = icos(tilt);
	if (sz < NEAR) return;
	for (int i = 0; i < 4; i++) {
		int u = ox + (i & 1 ? w / 2 : -w / 2), v = oy - (i & 2 ? 0 : h);
		q[i].vx = p.vx + ((u * cs - v * sn) >> 12) * 13 / 8 * view_h / sz;
		q[i].vy = p.vy + ((v * cs + u * sn) >> 12) * view_h / sz;
	}
	if (q[0].vx < PX(SCR_W) + PX(80) && q[1].vx > -PX(80)) spr_quad(depth(sz) + bias, id, q, c, flags);
}

/* ---------------------------------------------------------------- a corda */

int tug(int ph) {
	static const int16_t pull[17] = {-4096, -3000, 200, 3600, 4900, 4700, 4000, 3700, 3950, 4150, 4120, 4096, 4096, 4096, 4096, 4096, 4096};
	int i = ph >> 7 & 15, v = pull[i] + ((pull[i + 1] - pull[i]) * (ph & 127) >> 7);
	return ph & 2048 ? -v : v;
}

Hop hop_at(int x, int len) {
	int at = x % len, v = clampi(at * 5800 / len, 0, 4096), go = (v * v >> 12) * (12288 - 2 * v) >> 12;
	return (Hop) {(go * len >> 12) - at, isin(v / 2), isin(v), v > 1800 && v < 4096 ? isin((v - 1800) * 7 / 8) : 0};
}

/* ---------------------------------------------------------------- luz */

Rgb tint;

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

int light_at(int x, int z) {
	int dz = z - FIRE_Z;
	return light_d(isqrt(x * x + dz * dz));
}

Rgb lit(Rgb base, int k, int amb) {
	int r = base.r * (amb + (k * tint.r >> 8)) >> 12;
	int g = base.g * (amb + (k * tint.g >> 8)) >> 12;
	int b = base.b * (amb + (amb >> 2) + (k * tint.b >> 8)) >> 12;
	return RGB(clampi(r, 0, 255), clampi(g, 0, 255), clampi(b, 0, 255));
}

/* ---------------------------------------------------------------- céu e chão */

static void sky(int hor) {
	Rgb top = RGB(2, 3, 14), low = RGB(18 + star_mix / 512, 22 + star_mix / 256, 54 + star_mix / 150);
	DVECTOR p[4] = {{0, 0}, {PX(SCR_W), 0}, {0, PX(hor + 40)}, {PX(SCR_W), PX(hor + 40)}};
	Rgb c[4] = {top, top, low, low};
	quad_g(Z_SKY + 1, p, c, 0);
	// Luz da batida: um clarão baixo no horizonte, vindo dos lados. Fica atrás de tudo: o quintal continua no escuro.
	if (S->lamp.r | S->lamp.g | S->lamp.b)
		for (int i = 0; i < 2; i++) {
			int a = i ? SCR_W / 2 : 0, z = a + SCR_W / 2;
			Rgb o = RGB(0, 0, 0), side = rgb_scale(S->lamp, 1100), mid = rgb_scale(S->lamp, 300);
			DVECTOR q[4] = {{PX(a), PX(hor - 40)}, {PX(z), PX(hor - 40)}, {PX(a), PX(hor + 14)}, {PX(z), PX(hor + 14)}};
			Rgb     k[4] = {o, o, i ? mid : side, i ? side : mid};
			quad_g(Z_SKY - 1, q, k, F_ADD);
		}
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
	spr_draw(Z_SKY - 1, SPR_MOON, PX(404), PX(14), PX(46), PX(29), RGB(118, 118, 122), 0);
	spr_draw(Z_SKY, SPR_GLOW, PX(351), PX(-20), PX(152), PX(98), rgb_scale(RGB(34, 38, 58), 4096 + rise(clampi(legend_howl(), 0, 300), 300, 60)), F_ADD);   // o uivo acende a lua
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
	DVECTOR q[4] = {{0, h.vy}, {PX(SCR_W), h.vy}, {0, PX(SCR_H)}, {PX(SCR_W), PX(SCR_H)}};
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
		int k = 700 + light_at(props[i].x, props[i].z - 900) * 2 / 3 + reveal / 3 + legend_glow(props[i].x);
		Rgb c = lit(WHITE, k, 700);
		if (props[i].id == SPR_HOUSE)
			c = rgb_scale(RGB(100, 92, 104), 2200 + reveal / 3);
		billboard(props[i].id, props[i].x, 0, props[i].z, props[i].w, props[i].h, c, 0, 0);
	}
	for (int i = -5 - WIDE * 7; i < 6 + WIDE * 7; i++) {
		if (i == 3 || i == 4)
			continue;                    // porteira aberta na frente da casa
		int x = i * 520 + 260;
		billboard(SPR_FENCE, x, 0, 3950, 524, 230, lit(WHITE, 500 + light_at(x, 3400) + legend_glow(x), 700), 0, 0);
	}
}

/* ---------------------------------------------------------------- fogueira */

#define NSPARK 26
static struct { int16_t x, y, z, vx, vy, life; } spk[NSPARK];

// A lenha estala: a chama incha, voa um punhado de brasa e quem está por perto se assusta
void fire_crack(void) {
	if (S->dead) return;
	boo = 0;
	for (int i = 0; i < 9; i++) {
		spk[i].x = i * 14 - 56; spk[i].y = -70; spk[i].z = FIRE_Z - 20;
		spk[i].vx = i * 4 - 16; spk[i].vy = -15 - (i * 5 & 7); spk[i].life = 40 + (i * 7 & 15);
	}
}

static void bonfire(void) {
	int lv = S->dead ? 500 : fire_lvl;
	int f  = (tm / 5) % 6;
	int h  = 170 + (lv * 520 >> 12) + ((isin(tm * 130) + isin(tm * 211)) * 18 >> 12) + (boo < 40 ? (40 - boo) * 4 : 0);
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
		DVECTOR q[4] = {{a.vx, a.vy - PX(2)}, {b.vx, b.vy - PX(2)}, {a.vx, a.vy + PX(2)}, {b.vx, b.vy + PX(2)}};
		Rgb c = S->dead ? RGB(60, 34, 30) : lit(RGB(130, 70, 36), 3600, 900);
		quad_f(depth(sz) + 1, q, c, 0);
	}
	for (int i = 0; i < 9; i++) {
		DVECTOR a;
		int sz = project(icos(i * 455) * 170 >> 12, 0, FIRE_Z + (isin(i * 455) * 170 >> 12), &a);
		rect_f(depth(sz), a.vx - PX(5), a.vy - PX(4), PX(10), PX(5), lit(RGB(120, 110, 110), 2400 + (i & 1) * 600, 600), 0);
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

// Tela dividida: o músico de cada pessoa colado na esteira dela, virado para ela; o resto em volta do fogo, entre os dois.
static const Actor duo[] = {
	{-172, 1120, 4000,   330, SPR_FACE_GUITARIST, SPR_GUITAR, {150, 34, 28}, {44, 52, 92}, {196, 128, 84}, {120, 66, 32}, 1},
	{ 176, 1120, 4000,  -215, SPR_FACE_BASSIST,   SPR_BASS,   {34, 34, 42},  {70, 62, 56}, {150, 92, 58},  {128, 82, 54}, 3, 1, {58, 40, 30}},
	{ 125, 2350, 3900,   120, SPR_FACE_SANFONEIRO, -3,        {226, 214, 186}, {92, 62, 40}, {170, 106, 68}, {138, 80, 40}, 1},
	{-125, 2350, 3900,  -120, SPR_FACE_DRUMMER,   -2,         {212, 180, 96}, {60, 44, 36}, {222, 160, 114}, {112, 70, 42}, 4, 2, {128, 128, 128}},
	// com o chefe no vão, os dois do fundo abrem para os lados dele
	{ 460, 2700, 4000,   330, SPR_FACE_SANFONEIRO, -3,        {226, 214, 186}, {92, 62, 40}, {170, 106, 68}, {138, 80, 40}, 1},
	{-460, 2700, 4000,  -300, SPR_FACE_DRUMMER,   -2,         {212, 180, 96}, {60, 44, 36}, {222, 160, 114}, {112, 70, 42}, 4, 2, {128, 128, 128}},
};

// Cenas curtas da banda, uma por vez. Quem não está nelas segue tocando.
enum { PROSA_FOLE, GOLE_BAIXO, PROSA_COCO, RODOPIO, GOLE_GUITARRA, APONTA, BRINDE, NACT };
static const int16_t act_len[NACT] = {540, 280, 540, 330, 280, 400, 280};
static struct { int kind, t, wait, next, pair; } act = {-1, 0, 240, 0, 0};

// Trejeitos: só pose, quase sem polígono a mais. O cantor tem a vez dele; os outros revezam uma.
enum { T_SIM, T_NAO_CEU, T_NAO_CHAO, T_PULO, T_CHAMA, T_CEU, T_ABRE, T_FOLE, T_CIGARRO, T_PEDRA, NTIC };
static const int16_t tic_len[NTIC] = {200, 250, 230, 120, 180, 220, 240, 300, 340, 160};
static struct { int who, kind, t, wait, last, pace, frac; } tic[2];   // 0 = cantor, 1 = os outros
static int loose, fry;                 // 0..4096: o cantor largou o violão, no solo vocal; ou está fritando nele, no solo de guitarra
static const int16_t toward[8] = {0, 560, -90, 520, 40, 480, 420, 150};   // para onde cada um vira a cabeça para ver o cantor

static struct {                    // pose do ator neste quadro
	int x, z, yaw;                 // passeio, somado à posição de sempre
	int shift, dip, twist, nod;    // peso no pé, joelho, giro do tronco, cabeça
	int footl, footr, stride;      // pés: altura e passada
	int look, mouth, sip, hop, slack;  // slack: folga da corda, na descida
	int smoke, kick, arm, both;    // cigarro; tempo do chute; mão(s) fora do instrumento
	int elb, elb2;                 // os cotovelos, que vêm depois da mão
	P3  el, hl;                    // para onde vai o braço livre; o outro espelha
} P;

int rise(int t, int len, int in) {      // 0 -> 4096 em `in` quadros, fica, e volta: sai e chega devagar
	int k = clampi((t < len / 2 ? t : len - t) * 4096 / in, 0, 4096);
	return (k * k >> 12) * (12288 - 2 * k) >> 12;
}
static int ramp(int t, int len) { return rise(t, len, 56); }

// Peso pendurado na corda: vira de uma vez, passa um pouco do ponto, volta e assenta.
// 0 e 1: cabeça; 2 e 3: uma mão e o cotovelo dela; 4 e 5: a outra
static struct { int x, v; } hang[8][6];
static int pend(int i, int j, int to) {
	int x = hang[i][j].x, v = hang[i][j].v;
	if (!to && x < 128 && x > -128 && v < 64 && v > -64) return hang[i][j].x = hang[i][j].v = 0;
	for (int n = 0; n < frame_dt; n++) {
		v += (((to << 6) - x) * 230 - v * 900) >> 12;
		x += v;
	}
	hang[i][j].x = x; hang[i][j].v = v;
	return x >> 6;
}
// A mão sobe puxada; o cotovelo só vem quando ela já passou do meio
static P3 aim[8][2];
static int lift(int i, int j, int on, int *elbow) {
	int h = pend(i, j, on > 700 ? 4096 : 0), e = pend(i, j + 1, h > 2400 ? 4096 : 0);
	*elbow = e < 0 ? 0 : e;
	return h < 0 ? 0 : h;
}

// Quem canta agora? O cantor, sempre que há voz; de 8 em 8 batidas entram com ele um de quem responde e, depois, o coro.
static int sings(int i) {
	static const uint8_t answer[4] = {5, 3, 1, 2};
	int v = S->beat >> 15, b = answer[v >> 2 & 3];
	return !i || (v & 2 && i == b) || ((v & 3) == 3 && i == 6);
}
static int voiced(void) { return S->voice ? S->voice > 1 : S->sing; }
static int gape(int i, int k) { return clampi(!S->voice ? k : i ? (S->voice - 1) * 3 / 4 : S->voice - 1, 0, 4096); }      // k: o compasso, sem a curva da voz

static void tic_step(void) {
	static const uint8_t who[] = {1, 3, 4, 2, 5, 1, 6, 4, 7}, bound[] = {T_SIM, T_NAO_CEU, T_NAO_CHAO, T_PULO, T_SIM, T_CHAMA}, unbound[] = {T_ABRE, T_FOLE, T_CEU, T_CHAMA, T_NAO_CEU, T_ABRE};
	static int turn;
	int able = S->playing && !S->dead && !S->scared && act.kind != GOLE_GUITARRA;
	fry = clampi(fry + (S->solo && able ? 110 : -110) * frame_dt, 0, 4096);
	loose = clampi(loose + (S->lead && !S->solo && !fry && !S->split && able ? 90 : -90) * frame_dt, 0, 4096);
	if (S->dead || S->scared || S->split || !S->playing) {
		tic[0].kind = tic[1].kind = -1; tic[0].wait = 160; tic[1].wait = 240;
		return;
	}
	for (int i = 0; i < 2; i++) {
		if (tic[i].kind >= 0) {
			tic[i].frac += frame_dt * tic[i].pace;  // cada vez num andamento, de 78% a 112%
			tic[i].t += tic[i].frac >> 6; tic[i].frac &= 63;
			if (tic[i].t < tic_len[tic[i].kind]) continue;
			tic[i].kind = -1; tic[i].wait = (loose ? 30 : i ? 140 : 170) + rnd() % 160;
		} else if ((tic[i].wait -= frame_dt) <= 0 && !fry && (i ? act.kind < 0 && !loose : act.kind != GOLE_GUITARRA && (loose == 0 || loose == 4096))) {
			int w = i ? who[turn % sizeof(who)] : 0, k;
			if (i) {                           // 9 pessoas na fila por 10 gestos: todo par aparece, sem repetir
				k = turn++ * 7 % NTIC;
				if (((k == T_CIGARRO && w != 1 && w != 4) || (k == T_PEDRA && w != 1 && w != 4 && w != 7) || (k >= T_CHAMA && k <= T_FOLE && (w == 2 || w == 3) && k != T_FOLE))) k = turn % 3;
			} else do k = (loose ? unbound : bound)[rnd() % 6]; while (k == tic[i].last);
			tic[i].who = w; tic[i].kind = tic[i].last = k; tic[i].t = tic[i].frac = 0; tic[i].pace = 50 + rnd() % 22;
		}
	}
}

static void tic_pose(int kind, int t, int side) {
	int len = tic_len[kind], u = rise(t, len, 46), w = tug(S->beat);   // o gesto vai no passo da música
	switch (kind) {
	case T_SIM:      P.look += -side * (520 * u >> 12); P.nod += (w * 330 >> 12) * u >> 12; break;   // olha o colega: "isso mesmo"
	case T_NAO_CEU:  P.nod += 560 * u >> 12; P.look += (w * 330 >> 12) * u >> 12; break;
	case T_NAO_CHAO: P.nod -= 460 * u >> 12; P.look += (w * 330 >> 12) * u >> 12; break;
	case T_PULO:     P.hop = isin((t % 60) * 34) * 42 >> 12; if (P.hop < 0) P.hop = 0; P.dip += clampi(12 - P.hop, 0, 12) * u >> 12; break;
	case T_CHAMA:    P.arm = u; P.look += -side * (400 * u >> 12); P.el = (P3) {-122, -262, -46}; P.hl = (P3) {-112, -330 + (w * 34 >> 12), -92 + (w * 22 >> 12)}; break;
	case T_CEU:      P.arm = u; P.nod += 480 * u >> 12; P.el = (P3) {-112, -322, -26}; P.hl = (P3) {-128 + (w * 8 >> 12), -422, -44}; break;
	case T_ABRE:     P.arm = P.both = u; P.nod += 260 * u >> 12; P.el = (P3) {-126, -272, -24}; P.hl = (P3) {-196, -300 + (w * 8 >> 12), -50}; break;
	case T_FOLE: {                                     // agacha e levanta, abrindo e fechando a sanfona
		int c = clampi((4096 + tug(t * 48 + 3072)) >> 1, 0, 4400);
		P.dip += (c * 62 >> 12) * u >> 12; P.arm = P.both = u;
		P.el = (P3) {-104, -226, -40}; P.hl = (P3) {-40 - (c * 62 >> 12), -222, -96};
		break;
	}
	case T_CIGARRO:  P.smoke = t; P.sip = ramp(clampi(t, 0, 150), 150); if (t > 165) P.nod += 420 * clampi((330 - t) * 80, 0, 4096) >> 12; break;
	case T_PEDRA:    P.kick = t; P.nod -= 420 * u >> 12; if (t > 50 && t < 86) { int k = isin((t - 50) * 57); P.stride = -(k * 62 >> 12); P.footl = k * 30 >> 12; } break;
	}
}

static void act_step(void) {
	if (S->dead || S->scared || S->split) { act.kind = -1; act.wait = 180; return; }
	if (act.kind < 0 && (pets_omen() || pets_tug() || S->solo || S->lead)) return;   // nos solos, ninguém começa outra conversa
	if (act.kind < 0) {
		if (tic[1].kind >= 0 || (act.next == GOLE_GUITARRA && (loose || tic[0].kind >= 0))) { act.wait -= act.wait > frame_dt ? frame_dt : 0; return; }
		if ((act.wait -= frame_dt) <= 0) { act.kind = act.next; act.t = 0; act.next = (act.next + 1) % NACT; act.pair += !act.next; }
	} else if ((act.t += frame_dt) >= act_len[act.kind]) { act.kind = -1; act.wait = 400 + rnd() % 300; }
}

// Pulinho: a corda levanta o corpo, os dois pés saem do chão, um vai à frente do outro, e o corpo desce com um tombinho
static void skip(int j, Hop h, int high) {
	int foot = clampi(h.rock < 0 ? 4096 : 4096 - h.rock * 2, -4096, 4096);   // troca o pé da frente no alto
	if (h.up <= 0) foot = 4096;
	P.hop += h.up * high >> 12; P.slack = h.slack;
	P.stride = (j & 1 ? -foot : foot) * 26 >> 12;
	if (h.up > 0) { if (j & 1) P.footl += h.up * 12 >> 12; else P.footr += h.up * 12 >> 12; }
	P.dip += h.up > 0 ? 0 : 6;
}

static void go(int t, int len, int dx, int dz, int dyaw) {   // vai até lá e volta, aos pulinhos
	int back = t > len / 2, w = clampi((back ? len - t : t) * 4096 / 110, 0, 4096), n = (back ? 4096 - w : w), k = 4096;
	if (w < 4096) {
		int hops = dx || dz ? 4 : 2, size = 4096 / hops;
		Hop h = hop_at(n, size);
		k = clampi(n + h.d, 0, 4096);
		skip(n / size, h, 34);
		if (back) k = 4096 - k;
	}
	P.x = dx * k >> 12; P.z = dz * k >> 12; P.yaw = dyaw * k >> 12;
}

static void talk(int mine, int k) {            // um fala, o outro concorda com a cabeça; tocando, a conversa é só de gesto: boca aberta é de quem canta
	if (k < 3600) return;
	if (((act.t / 70) & 1) == mine && !S->playing) P.mouth = 1700 + tug(act.t * 300 + (act.t >> 5) * 700) / 2;
	else P.nod += tug(act.t * 84) * 230 >> 12;
}

static void act_pose(int i);

// O músico faz o que a pessoa dele faz: firme no acerto, larga as cordas no erro
static void mood_pose(int i) {
	int m = S->mood[i];
	if (S->duel) P.yaw += i ? 645 : -760;      // um contra o outro: vira as costas para a esteira e encara o rival
	if (m & MOOD_HIT) { P.dip += 12; P.nod -= 200; }
	if (!(m & MOOD_MISS)) return;
	P.dip += 10; P.nod -= 460; P.look = (tug(tm * 60) * 300 >> 12) - duo[i].yaw - P.yaw;      // balança a cabeça para quem joga, não para o lado
	P.arm = P.both = 4096; P.el = (P3) {-126, -286, -24}; P.hl = (P3) {-182, -372, -50};
}

static void pose(int i, int inst, int ph) {
	// swing, joelho, giro, cabeça: cada um dança do seu jeito
	static const int16_t feel[8][4] = {{11, 9, 130, 200}, {9, 7, 90, 260}, {15, 12, 170, 160}, {17, 9, 210, 150}, {13, 13, 120, 220}, {20, 10, 260, 120}, {13, 7, 150, 130}, {22, 16, 240, 280}};
	int e = S->playing ? 1700 + S->mult * 250 + (S->star ? 700 : 0) : 1300;
	if (i) e -= e * (fry / 3 + loose * 2 / 3) >> 12;   // nos solos os outros se aquietam
	int q = S->playing ? ph : tm * 34 + i * 900, half = tug(q / 2), full = tug(q);
	const int16_t *f = feel[i & 7];
	__builtin_memset(&P, 0, sizeof(P));
	P.shift = (f[0] * half >> 12) * e >> 12;
	P.dip   = (f[1] * (4096 + full) >> 14) * e >> 12;
	P.twist = (f[2] * tug(q / 2 - 260) >> 13) * e >> 12;   // o tronco quase não torce, e vai depois do pé
	// a cabeça vai com o compasso, não com cada batida, e o embalo cresce e descansa sem ninguém combinar
	int mood = 2700 + (isin(q / 16 + i * 1300) * 1300 >> 12);
	int beat = f[3] * tug(q / 2 - 180 - i * 60) >> 12;
	beat = (beat * e >> 12) * mood >> 12;
	P.shift = P.shift * (mood + 1400) >> 12;
	if (S->playing) {                          // na batida a corda levanta o corpo, que cai e dobra o joelho; um pé sobe mais
		int u = q & 4095, b = q >> 12, up = u < 1700 ? isin(u * 2048 / 1700) : 0;
		if (u >= 1700 && u < 2700) P.dip += isin((u - 1700) * 2) * f[1] >> 12;
		up = up * e / 3400;
		P.hop = ((b ^ i) & 1 ? up * 5 : up * (6 + f[1])) >> 12;
		P.slack = u > 900 && u < 2300 ? isin((u - 900) * 3 / 2) : 0;
		if (b & 1) P.footr = up * f[1] >> 11; else P.footl = up * f[1] >> 11;
	}
	if (S->playing && voiced() && (loose > 2000 ? !i : sings(i)))
		P.mouth = gape(i, 1700 + tug(q * 2 + i * 200) + isin(q * 3) / 4);
	if (fry && !i) {                           // frita: ora olha a mão no braço do violão, ora joga a cabeça para trás; joelho dobrado, um pé à frente
		int up = (4096 + tug(S->beat / 8 + 3000)) >> 1;
		P.nod += ((up * 1000 >> 12) - 460) * fry >> 12; P.look -= ((4096 - up) * 200 >> 12) * fry >> 12;
		P.nod += (tug(S->beat) * 240 >> 12) * fry >> 12; P.dip += (16 + (tug(S->beat - 400) * 9 >> 12)) * fry >> 12; P.stride = 34 * fry >> 12; P.twist += (tug(S->beat / 4) * 130 >> 12) * fry >> 12;
		P.hop = P.hop * (4096 - fry) >> 12; P.x = 60 * fry >> 12; P.z = -70 * fry >> 12;
	} else if (i) P.look += toward[i] * (fry > loose ? fry : loose) >> (WIDE ? 13 : 12);      // na web e no Android, metade: o resto do rosto fica para a tela
	if (loose && i) {                          // a turma para e balança junta, de braço para cima; zabumba e sanfona ficam só no embalo
		int w = isin(S->beat / 2);
		P.shift += (w * 30 >> 12) * loose >> 12;
		if (i != 2 && i != 3 && loose > 1500) {
			P.arm = 4096; P.both = i == 5 || i == 6 ? 4096 : 0;
			P.el = (P3) {-128 + (w * 12 >> 12), -340, -30}; P.hl = (P3) {-146 + (w * (P.both ? 20 : 52) >> 12), -452 + (w * w >> 20), -48};
		}
	}
	for (int j = 0; j < 2; j++) if (tic[j].kind >= 0 && tic[j].who == i) tic_pose(tic[j].kind, tic[j].t, i == 0 || i == 2 || i == 4 || i == 7 ? 1 : -1);
	act_pose(i);
	if (S->split && i < 2) mood_pose(i);
	int t = pets_omen();
	if (!t) t = legend_howl();
	if (t && t < 330 && i >= 4 && i < 7) {     // pousou a rasga-mortalha, ou uivou o Lobisomem: testa, peito, ombro, ombro
		static const P3 cross[5] = {{-20, -352, -96}, {-20, -352, -96}, {-10, -220, -96}, {52, -262, -84}, {-52, -262, -84}};
		int u = clampi(t - 60, 0, 219), k = u / 55, m = clampi((u % 55) * 150, 0, 4096);
		P.arm = rise(t, 330, 50); P.both = P.sip = 0; P.el = (P3) {-112, -236, -52};
		P.hl = (P3) {cross[k].x + ((cross[k + 1].x - cross[k].x) * m >> 12), cross[k].y + ((cross[k + 1].y - cross[k].y) * m >> 12), cross[k].z};
		P.nod += (t < 70 ? 500 : -260) * P.arm >> 12;
	}
	if (hat_gone(i)) {                         // cadê meu chapéu? A mão vai à cabeça e ele olha de um lado para o outro
		P.look += tug(tm * 26) * 520 >> 12; P.arm = 4096; P.both = P.sip = 0;
		P.el = (P3) {-122, -330, -30}; P.hl = (P3) {-60, -420, -40};
	}
	if (i == 3 && (t = pets_tug())) {          // o bode puxa o chapéu do sanfoneiro: "oxe, bicho!"
		P.dip += 58 * t >> 12; P.look += 640 * t >> 12;
		P.nod += (260 + (tug(tm * 90) * 160 >> 12)) * t >> 12;
	}
	P.nod = pend(i, 0, P.nod) + beat; P.look = pend(i, 1, P.look);
	if (P.arm | P.both) { aim[i][0] = P.el; aim[i][1] = P.hl; }
	else { P.el = aim[i][0]; P.hl = aim[i][1]; }   // a mão volta de onde estava
	P.arm = lift(i, 2, P.arm, &P.elb); P.both = lift(i, 4, P.both, &P.elb2);
}

static void act_pose(int i) {
	if (act.kind < 0) return;
	int t = act.t, len = act_len[act.kind], who = -1;
	switch (act.kind) {
	case PROSA_FOLE:
		if (i == 5) { go(t, len, -150, -430, -1010); talk(0, rise(t, len, 110)); }
		if (i == 3) { go(t, len, 0, 0, 470); talk(1, rise(t, len, 110)); }
		break;
	case PROSA_COCO:
		if (i == 4) { go(t, len, 60, -470, 860); talk(0, rise(t, len, 110)); }
		if (i == 2) { go(t, len, 0, 0, -380); talk(1, rise(t, len, 110)); }
		break;
	case RODOPIO:
		if (i == 6) { int w = clampi(t * 8192 / len, 0, 8191); Hop h = hop_at(w, 1024); P.yaw = w + h.d; skip(w >> 10, h, 30); P.stride = 0; }   // um quarto de volta por puxão
		if (i == 7) P.hop = isin(t * 41) < 0 ? -(isin(t * 41) * 50 >> 12) : isin(t * 41) * 50 >> 12;
		break;
	case APONTA: {                             // um aponta, os dois olham, se encaram e negam juntos: "vixe, tu viu?"
		int right = act.pair & 1, a = right ? 5 : 4, b = right ? 3 : 2, out = right ? -1 : 1;
		if (i != a && i != b) break;
		int see = ramp(clampi(t, 0, 150), 150), no = ramp(clampi(t - 120, 0, 270), 270);
		P.look = out * (700 * see >> 12) + ((i == a ? out : -out) * 560 * no >> 12) + ((tug((t - 120) * 92) * 280 >> 12) * no >> 12);
		if (i == a) {
			P.el = (P3) {-122, -270, -40}; P.hl = (P3) {-204, -306, -64};
			if (right) P.both = see; else P.arm = see;
		}
		break;
	}
	case GOLE_BAIXO:    who = 1; break;
	case GOLE_GUITARRA: who = 0; break;
	case BRINDE:        who = i == 5 ? 5 : 4; break;
	}
	if (who == i) {                            // sobe o copo, vira, sacode a cabeça
		P.sip = ramp(t, 170);
		if (t < 170) P.nod = P.sip * 620 >> 12;
		else if (t < 235) P.look = tug(t * 130) * 200 >> 12;
	}
}

P3 shoulder[8], crown[8];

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
	gte_matrix(&m);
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

static int skin_tex;               // textura do corpo: SPR_CLOTH, SPR_LEATHER ou -1 (pele)

// Caixa de 8 vértices: 0..3 em cima (fe, fd, te, td), 4..7 embaixo. Frente = -Z.
// A luz é por vértice, como se os cantos fossem arredondados.
static void hexa(const P3 *v, Rgb col, int tex, int bias) {
	int wood = WIDE && skin_tex < 0 ? SPR_CLOTH : skin_tex;   // na web e no Android a pele também é madeira
	static const uint8_t f[6][4] = {{0, 1, 4, 5}, {3, 2, 7, 6}, {2, 0, 6, 4}, {1, 3, 5, 7}, {2, 3, 0, 1}, {4, 5, 6, 7}};
	DVECTOR p[8];
	Rgb c8[8];
	if (wood >= 0 && tex < 0)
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
			spr_quad(A.d + bias, tex, q, lit(RGB(140, 134, 128), 3500 * A.k >> 12, WIDE ? 1500 : 900), 0);      // com o fogo baixo o rosto ainda se lê na tela do celular
			continue;
		}
		Rgb c[4] = {c8[f[i][0]], c8[f[i][1]], c8[f[i][2]], c8[f[i][3]]};
		if (wood >= 0 && tex < 0)
			quad_gt(A.d + bias, wood, (i & 1) * 16, 0, 48, 64, q, c);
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

static const struct { int16_t spr, w, y0, y1; } hats[] = {
	{SPR_HAT, 94, -124, -36}, {SPR_HAT_PALHA, 108, -128, -40}, {SPR_HAT_COWBOY, 104, -134, -40}, {SPR_HAT_QUENGA, 88, -122, -34},
	{SPR_HAT_CARTOLA, 92, -150, -44}, {SPR_HAT_COROA, 84, -148, -44}};
// Loja -> desenho: 0 = cada um com o seu
static const uint8_t own_hat[] = {0, 1, 2, 5, 6};
static const Rgb hat_top[7] = {{0, 0, 0}, {120, 66, 32}, {222, 184, 96}, {128, 82, 54}, {112, 70, 42}, {60, 50, 58}, {60, 40, 30}};
static const int16_t guitars[] = {SPR_VIOLAO, SPR_GUITAR, SPR_VIOLA, SPR_OSSO};

static int fall;                   // 0 de pé .. 4096 caído
static P3 hold[2];                 // onde as mãos estão, para as cordas
static void to(P3 *a, P3 b, int k) {
	a->x += (b.x - a->x) * k >> 12; a->y += (b.y - a->y) * k >> 12; a->z += (b.z - a->z) * k >> 12;
}

// As mãos largam o instrumento: gesto, copo ou cigarro
static void arms(P3 *el, P3 *hl, P3 *er, P3 *hr, int sh) {
	if (P.arm | P.elb) { to(el, P.el, P.elb); to(hl, P.hl, P.arm); }
	if (P.both | P.elb2) { to(er, (P3) {-P.el.x, P.el.y, P.el.z}, P.elb2); to(hr, (P3) {-P.hl.x, P.hl.y, P.hl.z}, P.both); }
	if (!P.sip) return;
	to(el, (P3) {-104, sh + 44, -66}, clampi(P.sip * 2 - 4096, 0, 4096)); to(hl, (P3) {-18, sh - 22, -96}, clampi(P.sip * 3 / 2, 0, 4096));
	if (P.smoke) box(hl->x + 10, hl->y - 12, hl->z - 4, 3, 3, 13, 64, RGB(230, 224, 210), -7);
	else box(hl->x + 6, hl->y - 14, hl->z - 6, 12, 15, 12, 76, RGB(190, 200, 190), -7);
}

// Dedos por cima do instrumento: quatro na web e no Android; no PS1, uma peça só, e só nos dois da frente
static void fingers(P3 a, P3 b, int dx, int dy, Rgb skin) {
	skin_tex = -1;
	if (!WIDE) {
		DVECTOR q[4];
		av(a.x, a.y, a.z, &q[0]); av(a.x + dx * 3, a.y + dy * 3, a.z, &q[1]); av(b.x, b.y, b.z, &q[2]);
		if (av(b.x + dx * 3, b.y + dy * 3, b.z, &q[3]) > NEAR) quad_f(A.d - 6, q, lit(skin, 3000 * A.k >> 12, 700), 0);
		return;
	}
	for (int i = 0; i < 4; i++) {
		limb(a, b, 4, skin, -6);
		a.x += dx; b.x += dx; a.y += dy; b.y += dy;
	}
}

static struct { int s, c, x, y, z; } neck_at;  // giro e lugar do violão neste quadro
// Ponto no tampo: u corre do pé (-104) à mão do instrumento (186), v atravessa as cordas
static P3 on(int u, int v, int z) {
	return (P3) {neck_at.x + ((u * neck_at.c + v * neck_at.s) >> 12), neck_at.y + ((v * neck_at.c - u * neck_at.s) >> 12), z + neck_at.z};
}

// Violão, viola, baixo... na mão ou encostado
static void axe(const Actor *a, int kx, int mid, int tilt, int dz, int bias) {
	int s = isin(tilt), c = icos(tilt), sz = 0;
	neck_at.s = s; neck_at.c = c; neck_at.x = kx; neck_at.y = mid; neck_at.z = dz;
	DVECTOR q[4];
	static const int16_t g[4][2] = {{-104, -52}, {186, -52}, {-104, 52}, {186, 52}};
	int inst = a->inst == SPR_GUITAR ? guitars[equip.inst] : a->inst;
	// Volume: fatias escuras atrás do tampo dão a espessura da caixa
	for (int z = a->z < 2000 ? -34 : -58; z >= -58; z -= WIDE ? 8 : 24) {
		for (int i = 0; i < 4; i++)
			sz = av(kx + ((g[i][0] * c + g[i][1] * s) >> 12), mid + ((g[i][1] * c - g[i][0] * s) >> 12), z + dz, &q[i]);
		if (sz > NEAR && z > -58)
			spr_quad(A.d + bias + 1, inst, q, lit(RGB(70, 60, 56), 2600 * A.k >> 12, 600), 0);
	}
	if (sz > NEAR)
		spr_quad(A.d + bias, inst, q, lit(RGB(150, 144, 136), 3500 * A.k >> 12, 900), 0);
}

// Microfone de pedestal: é por ele que se sabe quem é o cantor
static void mic(void) {
	DVECTOR q[4];
	int x = 36 + (fry * 74 >> 12), z = -128 + (fry * 190 >> 12), over = fry > 2700 ? -11 : 0;   // no solo ele passa à frente do pedestal
	av(x, -276, z, &q[0]); av(x + 5, -276, z, &q[1]); av(x, 0, z, &q[2]);
	if (av(x + 5, 0, z, &q[3]) <= NEAR) return;
	quad_f(A.d - 8 - over, q, lit(RGB(90, 92, 100), 2600, 900), 0);
	skin_tex = -1;
	box(x + 3, -3, z, 26, 4, 26, 50, RGB(50, 50, 56), -7 - over);
	box(x - 2, -284, z + 10, 7, 9, 12, 64, RGB(60, 60, 68), -8 - over);
	box(x - 6, -296, z + 20, 11, 11, 11, 50, RGB(176, 178, 190), -9 - over);
}

// zabumba a tiracolo
static void zabumba(const Actor *a, int hip, int sh, int ph, P3 sl, P3 sr) {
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
	int hit = S->playing ? (tug(ph + 250) > 0 ? tug(ph + 250) * (60 - loose / 100) >> 12 : 0) : 20;
	P3 el = {-104, mid - 40 - (S->playing && tug(ph - 150) > 0 ? 12 : 0), -50}, hl = {-70, mid - 30 - hit, -124};
	P3 er = {104, mid - 40, -50}, hr = {58, mid - 76 + hit / 2, -128};
	if (fall) arms(&el, &hl, &er, &hr, sh);
	skin_tex = SPR_CLOTH; limb(sl, el, 17, a->shirt, 0); skin_tex = -1; limb(el, hl, 14, a->skin, -5);
	skin_tex = SPR_CLOTH; limb(sr, er, 17, a->shirt, 0); skin_tex = -1; limb(er, hr, 14, a->skin, -5);
	hold[0] = hl; hold[1] = hr;
	limb(hl, (P3) {-20, mid - 6 - hit / 2, -128}, 5, RGB(210, 170, 110), -6);
	if (WIDE && !fall) limb(hr, (P3) {22, mid - 30 + hit / 2, -132}, 3, RGB(210, 170, 110), -6);
}

// sanfona: o fole abre e fecha em leque
static void sanfona(const Actor *a, int hip, int sh, int ph, P3 sl, P3 sr) {
	int mid = (hip + sh) / 2 + 14;
	int op  = S->playing ? (tug(ph / 2) + 4096) * 34 >> 13 : 6;
	if (op < 0) op = 0;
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
	int key = S->playing ? tug(ph * 2) * 8 >> 12 : 0;
	P3 el = {-112, mid + 22, -60}, hl = {t[0].x + 14, mid - 6 + key, -112};
	P3 er = {114 + op / 2, mid + 22, -60}, hr = {b[1].x - 10, mid - 6, -112};
	if (fall) arms(&el, &hl, &er, &hr, sh);
	skin_tex = SPR_CLOTH; limb(sl, el, 17, a->shirt, 0); skin_tex = -1; limb(el, hl, 13, a->skin, -5);
	skin_tex = SPR_CLOTH; limb(sr, er, 17, a->shirt, 0); skin_tex = -1; limb(er, hr, 13, a->skin, -5);
	if (WIDE && !fall) {
		fingers((P3) {hl.x, hl.y - 12, -114}, (P3) {hl.x + 20, hl.y - 12, -114}, 0, 9, a->skin);
		fingers((P3) {hr.x - 20, hr.y - 12, -114}, (P3) {hr.x, hr.y - 12, -114}, 0, 9, a->skin);
	}
	hold[0] = hl; hold[1] = hr;
}

// triângulo: uma mão segura, a outra malha o ferro
static void triangulo(const Actor *a, int hip, int sh, int ph, P3 sl, P3 sr) {
	int hit = S->playing && !P.arm ? tug(ph * 4) * 16 >> 12 : 14;
	int swing = S->playing ? isin(ph * 2) * 5 >> 12 : 0, ty = sh + 26;
	DVECTOR q[4];
	av(14 + swing, ty - 4, -100, &q[0]);  av(134 + swing, ty - 4, -100, &q[1]);
	av(14 - swing, ty + 116, -100, &q[2]);
	int sz = av(134 - swing, ty + 116, -100, &q[3]);
	if (sz > NEAR) {
		spr_quad(A.d - 4, SPR_TRIANG, q, lit(RGB(170, 170, 176), 3700 * A.k >> 12, 1200), 0);
		if (S->playing && hit < -9)            // tinido
			spr_draw(A.d - 6, SPR_SPARK, (q[2].vx + q[3].vx) / 2 - PX(7), q[2].vy - PX(7), PX(14), PX(10), RGB(170, 160, 130), F_ADD);
	}
	P3 el = {-88, sh + 86, -46}, hl = {-14, ty + 82 + hit, -104};
	P3 er = {104, sh + 74, -40}, hr = {74, ty - 12, -100};
	skin_tex = -1;
	if (P.sip | P.arm | P.elb | P.both | P.elb2) arms(&el, &hl, &er, &hr, sh);
	else limb(hl, (P3) {62, ty + 92 + hit / 2, -108}, 4, RGB(200, 204, 214), -5);
	skin_tex = SPR_CLOTH; limb(sl, el, 17, a->shirt, 0); skin_tex = -1; limb(el, hl, 14, a->skin, -5);
	skin_tex = SPR_CLOTH; limb(sr, er, 17, a->shirt, 0); skin_tex = -1; limb(er, hr, 14, a->skin, -5);
	hold[0] = hl; hold[1] = hr;
}

// cabeça com o rosto; no medo, vira para o mato. Na web e no Android só espia por cima do ombro, e o lado da cabeça é pele:
// de costas, com o lado cor de cabelo, a barra no vermelho deixava um bloco preto no lugar de cada rosto (#222)
static void head(const Actor *a, int idx, int sh, int ph, int tm, int sway) {
	int back = S->scared && !(S->split && idx < 2);      // no susto olham para o breu; o músico de quem joga só treme, de cara para a tela
	int look = back ? (WIDE ? 460 : 1500) + (isin(tm * 40 + idx * 900) * (WIDE ? 160 : 420) >> 12) : (tug(ph / 4 + idx * 999) * 120 >> 12) + P.look - sway / 2;
	if ((WIDE ? A.x : a->x) > 0 && back) look = -look;      // para fora, onde quer que a troca de lugares o tenha posto
	int hs = isin(look), hc = icos(look), oy = sh - 68;
	P3 h[8];
	skin_tex = -1;
	for (int i = 0; i < 8; i++)
		h[i] = rot((i & 1) ? 58 : -58, i < 4 ? -62 : 62, (i & 2) ? 50 : -50, hs, hc, oy);
	hexa(h, a->hat && !WIDE ? RGB(50, 32, 24) : a->skin, a->face, -1);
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
	int gone = hat && hat_gone(idx);
	if (gone) hat = 0;
	if (hat) {
		for (int i = 0; i < 8; i++)
			h[i] = rot((i & 1) ? (i < 4 ? 44 : 60) : (i < 4 ? -44 : -60), i < 4 ? -104 : -58, (i & 2) ? 52 : -52, hs, hc, oy);
		skin_tex = SPR_LEATHER;
		hexa(h, equip.hat ? hat_top[hat] : a->top, -1, -2);
		int k = hat - 1;
		head_quad(hats[k].spr, -hats[k].w, hats[k].y0, hats[k].w, hats[k].y1, -56, hs, hc, oy, 0, RGB(136, 130, 124), -3);
	} else {                                   // lenço da vó, cabelo do menino
		for (int i = 0; i < 8; i++)
			h[i] = rot((i & 1) ? (i < 4 ? 44 : 62) : (i < 4 ? -44 : -62), i < 4 ? -86 : -44, (i & 2) ? 58 : (i < 4 ? -40 : -52), hs, hc, oy);
		skin_tex = a->hair ? SPR_LEATHER : a->inst == -1 ? SPR_CLOTH : -1;
		hexa(h, gone ? RGB(44, 30, 24) : a->top, -1, -2);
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
}

// Mamulengo: a corda sai da cabeça ou da mão, sobe até sumir no escuro e treme na batida. No fim de jogo afrouxa e o boneco desaba.
static void string(P3 p, int k) {
	DVECTOR a, b, q[4];
	int sz = av(p.x, p.y, p.z, &a), n = WIDE ? 9 : 1;
	if (sz <= NEAR) return;
	av(p.x + (k ? p.x / 6 : 0), -2300 + fall / 8, p.z + 20, &b);
	int w = clampi(900 * SUB / sz, WIDE ? 4 : 1, WIDE ? 8 : 1), bow = (isin(tm * 130 + p.x * 9 + A.x) * (S->playing ? 22 : 6) >> 12) + (isin(p.x * 31 + A.x) * fall >> 12) / 16 + (P.slack * (p.x < 0 ? -34 : 34) >> 12);
	bow = bow * view_h / sz;
	DVECTOR o = a;
	Rgb c0 = lit(RGB(74, 62, 46), 3300 * A.k >> 12, 1100), l[4];
	l[0] = l[1] = c0;
	for (int i = 1; i <= n; i++) {
		int t = (i << 12) / n;
		DVECTOR e = {a.vx + ((b.vx - a.vx) * t >> 12) + (bow * isin(t / 2) >> 12), a.vy + ((b.vy - a.vy) * t >> 12)};
		q[0] = o; q[1] = (DVECTOR) {o.vx + w, o.vy}; q[2] = e; q[3] = (DVECTOR) {e.vx + w, e.vy};
		l[2] = l[3] = rgb_scale(c0, 4096 - t * 7 / 8);
		quad_g(A.d - 8, q, l, F_ADD);          // um fio de luz, para não riscar a cena
		o = e; l[0] = l[1] = l[2];
	}
}

void wire(int x, int y, int z, int slack) {
	if (!WIDE) return;
	DVECTOR a, b, q[4];
	int sz = project(x, y, z, &a);
	if (sz <= NEAR) return;
	project(x, -2600, z, &b);
	int w = clampi(700 * SUB / sz, 2, 5), bow = (slack * 46 >> 12) * view_h / sz;
	Rgb c0 = lit(RGB(74, 62, 46), 1600, 1700), l[4];
	DVECTOR o = a;
	l[0] = l[1] = c0;
	for (int i = 1; i <= 7; i++) {
		int t = (i << 12) / 7;
		DVECTOR e = {a.vx + (bow * isin(t / 2) >> 12), a.vy + ((b.vy - a.vy) * t >> 12)};
		q[0] = o; q[1] = (DVECTOR) {o.vx + w, o.vy}; q[2] = e; q[3] = (DVECTOR) {e.vx + w, e.vy};
		l[2] = l[3] = rgb_scale(c0, 4096 - t * 7 / 8);
		quad_g(depth(sz) - 1, q, l, F_ADD);
		o = e; l[0] = l[1] = l[2];
	}
}

static void actor(const Actor *a, int idx) {
	int ph   = S->beat + idx * 512;
	pose(idx, a->inst, ph);
	int sway = P.twist;
	if (S->scared)
		sway = (int) (rnd() % 40) - 20;        // tremedeira
	int yaw = a->yaw + P.yaw;
	A.x = a->x + P.x; if (WIDE && idx < 2) A.x += a->x < 0 ? -95 : 110;   // sobra lado: longe da esteira
	if (fall) {                                // sem corda, senta no chão e tomba a cabeça
		P.dip += fall * 96 >> 12; P.nod += fall * 1000 >> 12; P.twist += (idx & 1 ? fall : -fall) * 90 >> 12;
		P.arm = P.both = P.elb = P.elb2 = fall; P.el = (P3) {-84, -205, -30}; P.hl = (P3) {-92, -128, -70};
	}
	A.z = a->z + P.z; A.y = -P.hop; A.s = a->scale;
	A.sn = isin(yaw); A.cs = icos(yaw);
	DVECTOR o;
	A.d = depth(project(A.x, -200, A.z, &o));
	A.k = 1500 + light_at(A.x, A.z) + fire_lvl / 4;
	int spot = fry > loose ? fry : loose;
	A.k += idx ? -(A.k * spot / 11000) : 500 * spot >> 12;   // no solo a luz é dele
	if (S->dead) A.k = 700;
	A.side = a->x < 0 ? -1100 : 1100;          // fogueira à direita/esquerda do ator
	actor_matrix();

	int hip = -165, sh = -285, hx = P.shift, hy = hip + P.dip, z1 = P.stride - (fall * 130 >> 12), z2 = -P.stride - (fall * 112 >> 12);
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
	if (idx == 0 && !S->split) {
		mic();
		if (loose == 4096) axe(a, -92, -104, 930, 96, 4);
	}
	if (P.kick) {                              // a pedra voa e a poeira sobe
		int t = P.kick, f = t > 64 ? t - 64 : 0, fy = f * 7 - (f * f >> 3);
		skin_tex = -1;
		if (fy >= 0) box(-34 - f * 2, -8 - fy, -76 - f * 9, 8, 7, 8, 44, RGB(120, 108, 96), -3);
		if (f && f < 60) {
			DVECTOR o;
			int sz = av(-34, -10 - f / 2, -90 - f, &o), w = (90 + f * 4) * view_h / (sz + 1), k = (60 - f) * 68;
			if (sz > NEAR) spr_draw(A.d - 4, SPR_GLOW, o.vx - w * 5 / 6, o.vy - w / 2, w * 5 / 3, w * 2 / 3, rgb_scale(RGB(210, 150, 100), k), F_ADD);
		}
	}
	if (P.smoke > 165) {                       // solta a fumaça para cima
		int f = P.smoke - 165;
		DVECTOR o;
		int sz = av(30 + f, -322 - f * 2 / 3, -80, &o), w = (70 + f * 2) * view_h / (sz + 1);
		if (sz > NEAR) spr_draw(A.d - 9, SPR_GLOW, o.vx - w * 5 / 6, o.vy - w / 2, w * 5 / 3, w, rgb_scale(RGB(84, 84, 96), clampi((f < 40 ? f * 4 : 165 - f) * 26, 0, 4096)), F_ADD);
	}
	// da cintura para cima, o corpo vai no balanço: muda a matriz, não os vértices
	A.x += hx; A.y += P.dip;
	A.sn = isin(yaw + sway); A.cs = icos(yaw + sway);
	actor_matrix();
	{                                          // ombro de fora, para quem pousa
		int sx = a->x < 0 ? -58 : 58, c = A.s * 285 >> 12;
		crown[idx] = (P3) {A.x, A.y - (A.s * 389 >> 12), A.z};
		shoulder[idx] = (P3) {A.x + ((sx * A.cs >> 12) * A.s >> 12), A.y - c, A.z - ((sx * A.sn >> 12) * A.s >> 12)};
	}
	// tronco (mais largo no ombro)
	skin_tex = SPR_CLOTH;
	box(0, (hip + sh) / 2, 0, 50, (hip - sh) / 2 + 4, 34, 80, a->shirt, 1);
	if (a->hat & 1) {                          // colete de couro
		skin_tex = SPR_LEATHER;
		box(0, (hip + sh) / 2 - 4, 8, 55, (hip - sh) / 2 - 12, 34, 80, a->top, 1);
	}

	head(a, idx, sh, ph, tm, sway);

	// braços e instrumento
	P3 sl = {-66, sh + 14, 0}, sr = {66, sh + 14, 0};
	int strum = S->playing && !P.sip ? tug(ph * 2) * 24 >> 12 : 0, fast = idx ? 0 : fry;
	strum += ((isin(ph * 12) * 16 >> 12) - strum) * fast >> 12;
	if (a->inst >= 0) {
		int mid = (hip + sh) / 2 + 22 - (fast * 20 >> 12), tilt = 330 + (tug(ph / 2) * 40 >> 12) + (fast * (110 + (tug(S->beat / 8 + 3000) * 120 >> 12)) >> 12);
		int k = idx ? 0 : loose;               // tirando o violão, os braços vão com ele até o chão
		if (k < 4096) axe(a, -92 * k >> 12, mid + ((-104 - mid) * k >> 12), tilt + ((930 - tilt) * k >> 12), 96 * k >> 12, k > 2000 ? 3 : -5);
		// A mão da batida vai por cima da caixa; a outra vem por trás do braço e fecha os dedos na frente
		int fret = 92 + (tug(ph / 2 - 300) * 16 >> 12) + (((tug(ph) * 34 >> 12) + (isin(ph * 8) * 9 >> 12)) * fast >> 12), hit = !(P.sip | P.arm | P.elb | k), grip = !(P.both | P.elb2 | k);
		P3 el = {-108, mid - 46, -46}, hl = on(-30, strum * 2 / 3, -74);
		P3 er = {110, mid + 34, -30}, hr = on(fret, 12, -52);
		if (k) {                               // só no microfone: mãos perto do pedestal, no balanço
			int w = tug(ph / 2) * 14 >> 12;
			to(&el, (P3) {-92, sh + 72, -40}, k); to(&hl, (P3) {-46 + w, sh + 62 + w, -92}, k);
			to(&er, (P3) {92, sh + 62, -44}, k); to(&hr, (P3) {40, sh + 26, -112}, k);
		}
		skin_tex = -1; arms(&el, &hl, &er, &hr, sh);
		skin_tex = SPR_CLOTH; limb(sl, el, 17, a->shirt, 0); skin_tex = -1;
		limb(el, hl, 12, a->skin, -6);
		skin_tex = SPR_CLOTH; limb(sr, er, 17, a->shirt, 0); skin_tex = -1;
		int near = WIDE || idx < 2;
		limb(er, hr, 14, a->skin, grip && near ? -4 : -6);
		if (grip && near) { hr = on(fret - 16, -15, -68); fingers(hr, on(fret - 18, 13, -68), 10 * neck_at.c >> 12, -10 * neck_at.s >> 12, a->skin); }
		if (WIDE && hit) fingers((P3) {hl.x + 2, hl.y - 12, -78}, (P3) {hl.x + 24, hl.y - 6, -78}, 0, 8, a->skin);
		if (fast > 2000 && (ph * 8 & 4095) < 1400) {   // faísca nas cordas
			DVECTOR o;
			P3 v = on(fret, -8 + (ph >> 9 & 15), -60);
			if (av(v.x, v.y, v.z, &o) > NEAR) spr_draw(A.d - 8, SPR_SPARK, o.vx - PX(9), o.vy - PX(6), PX(18), PX(12), rgb_scale(tint, 3400), F_ADD);
		}
		hold[0] = hl; hold[1] = hr;
	} else if (a->inst == -2)
		zabumba(a, hip, sh, ph, sl, sr);
	else if (a->inst == -3)
		sanfona(a, hip, sh, ph, sl, sr);
	else if (a->inst == -4)
		triangulo(a, hip, sh, ph, sl, sr);
	else {                                   // vó batendo palma
		int clap = S->playing ? clampi((tug(ph) + 4096) * 34 >> 13, 0, 40) : 30;
		P3 el = {-88, sh + 80, -40}, hl = {-8 - clap, sh + 50, -88};
		P3 er = {88, sh + 80, -40}, hr = {8 + clap, sh + 50, -88};
		skin_tex = -1; arms(&el, &hl, &er, &hr, sh);
		skin_tex = SPR_CLOTH; limb(sl, el, 16, a->shirt, 0); skin_tex = -1; limb(el, hl, 13, a->skin, -5);
		skin_tex = SPR_CLOTH; limb(sr, er, 16, a->shirt, 0); skin_tex = -1; limb(er, hr, 13, a->skin, -5);
		hold[0] = hl; hold[1] = hr;
	}
	if (WIDE || idx < 2) {                     // no PS1, só os dois da frente: o quadro é apertado
		string((P3) {0, sh - 150 + (P.nod >> 5), -(P.nod >> 5)}, 0); string(hold[0], 1); string(hold[1], 1);
	}
	gte_matrix(&cam);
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

/* ---------------------------------------------------------------- lendas */

int hat_gone(int i) { return (i == 3 && pets_hat) || (i == 1 && legend_hat); }

void hat_at(int i, int x, int y, int z, int tilt, int size) {    // o chapéu de alguém, fora da cabeça
	int h = (equip.hat ? own_hat[equip.hat] : band[i].hat) - 1;
	puppet_board(hats[h].spr, x, y, z, 0, 0, hats[h].w * size >> 11, (hats[h].y1 - hats[h].y0) * size >> 12, lit(RGB(146, 140, 134), 1600 + light_at(x, z), 900), 0, -3, tilt);
}

int beat_hop(const SceneState *s, int i, int high) {
	int u = s->beat & 4095;
	return s->playing && (s->star || s->mult > 3) && u < 1700 && ((s->beat >> 12 ^ i) & 1 || s->star) ? isin(u * 2048 / 1700) * high >> 12 : 0;
}

// Saci: boneco como os da turma, numa perna só. wave: 0..4096, a mão que mostra o que pegou
void saci(int x, int y, int z, int yaw, int wave) {
	static const Rgb skin = {92, 56, 40}, red = {206, 30, 28};
	DVECTOR o;
	A.x = x; A.y = y; A.z = z; A.s = 2150; A.sn = isin(yaw); A.cs = icos(yaw);
	A.d = depth(project(x, -200, z, &o)); A.k = 1700 + light_at(x, z); A.side = -1100;
	actor_matrix();
	skin_tex = -1;
	limb((P3) {0, -160, 0}, (P3) {4, -14, 0}, 21, skin, 2);
	box(4, -8, -14, 20, 9, 34, 60, skin, 2);
	box(0, -222, 0, 42, 46, 28, 76, skin, 1);
	skin_tex = SPR_CLOTH;
	box(0, -166, 0, 44, 26, 32, 60, red, 0);
	skin_tex = -1;
	limb((P3) {-50, -246, 0}, (P3) {-88, -240 - (wave * 70 >> 12), -30}, 13, skin, -1);
	limb((P3) {-88, -240 - (wave * 70 >> 12), -30}, (P3) {-64 - (wave * 30 >> 12), -196 - (wave * 190 >> 12), -46}, 11, skin, -2);
	limb((P3) {50, -246, 0}, (P3) {72, -206, -40}, 13, skin, -1);
	box(0, -322, 0, 54, 52, 46, 60, skin, -1);
	for (int i = 0; i < 2; i++) {              // olhos e sorriso
		int ex = i ? 12 : -32;
		DVECTOR q[4];
		av(ex, -336, -50, &q[0]); av(ex + 20, -336, -50, &q[1]); av(ex, -316, -50, &q[2]);
		if (av(ex + 20, -316, -50, &q[3]) > NEAR && face_out(q) > 0) {
			quad_f(A.d - 3, q, lit(RGB(255, 246, 214), 3400, 1500), 0);
			int in = (q[1].vx - q[0].vx) / 3;
			q[0].vx += in; q[2].vx += in; q[1].vx -= in; q[3].vx -= in;
			quad_f(A.d - 4, q, RGB(16, 10, 10), 0);
		}
	}
	{
		DVECTOR q[4];
		av(-26, -300, -50, &q[0]); av(26, -300, -50, &q[1]); av(-14, -288, -50, &q[2]);
		if (av(14, -288, -50, &q[3]) > NEAR && face_out(q) > 0) quad_f(A.d - 3, q, lit(RGB(250, 240, 220), 3000, 1200), 0);
	}
	limb((P3) {16, -290, -52}, (P3) {58, -286, -78}, 4, RGB(130, 80, 40), -4);
	box(62, -296, -80, 9, 13, 9, 70, RGB(130, 80, 40), -5);
	skin_tex = SPR_CLOTH;
	box(0, -384, 0, 57, 20, 49, 52, red, -3);
	box(22, -414, 4, 34, 18, 28, 34, red, -4);
	skin_tex = -1;
	gte_matrix(&cam);
}

// Pares de olhos acendendo e piscando no mato
static void eyes(void) {
	static const int16_t ey[][3] = {{-1750, -170, 4020}, {-1080, -250, 4100}, {-420, -130, 4120}, {380, -210, 4100}, {960, -150, 4000}, {2050, -230, 4030}, {-2350, -260, 4060}, {-760, -330, 4300}};
	int n = S->dead ? 8 : S->scared || legend_howl() ? 7 : 2 + (reveal * 6 >> 12);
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
	int mula = kind == 2, b = (S->beat & 4095) < 2048 ? isin(S->beat & 4095) * 30 >> 12 : 0;   // um pulinho por batida
	int x = S->hurt ? (int) (rnd() % 24) - 12 : tug(S->beat / 2) * 26 >> 12;
	int f = mula ? (S->beat >> 11) & 3 : ((S->beat >> 12) & 1) * 3 + 1;   // o Lobisomem marca o passo no lugar
	int w = mula ? 560 : 400, h = mula ? 430 : 590;
	Rgb c = S->hurt && (tm & 4) ? RGB(200, 70, 60) : RGB(150, 144, 138);
	billboard(SPR_GLOW, x, h / 3, 1960, w * 2, h * 5 / 3, S->hurt ? RGB(30, 20, 40) : RGB(120, 30, 16), F_ADD, 1);
	puppet_board((mula ? SPR_MULA0 : SPR_LOBO0) + f, x, -b, 1900, 0, 0, w, h, c, F_FLIP, 0, tug(S->beat / 2 - 300) * 50 >> 12);
}

/* ---------------------------------------------------------------- dois na mesma tela */

static int ease(int cur, int to, int shift) {
	for (int i = 0; i < frame_dt; i++) {
		int d = (to - cur) >> shift;
		cur += d ? d : (to > cur) - (to < cur);
	}
	return cur;
}

static int blue[2], slump[2];      // quanto do fogo azul e do tombo de cada um já se vê, 0..4096
static void two(const SceneState *s, Rgb fire, Rgb star) {
	static const Rgb hue[2] = {{35, 95, 108}, {120, 65, 30}};      // a cor de cada pessoa, a mesma do nome
	Rgb was = tint;
	SceneState own = *s;
	for (int i = 0; i < 2; i++) {
		const Actor *a = &duo[i];
		DVECTOR q[4];
		int near = 1;
		blue[i]  = ease(blue[i], s->mood[i] & MOOD_STAR ? 4096 : 0, 3);
		slump[i] = ease(slump[i], s->mood[i] & MOOD_DOWN ? 4096 : 0, 3);
		for (int j = 0; j < 4; j++) near &= project(a->x + (j & 1 ? 200 : -200), 0, a->z + (j & 2 ? -140 : 180), &q[j]) > NEAR;
		if (near) spr_quad(Z_GROUND - 2, SPR_GLOW, q, blue[i] > 2048 ? RGB(24, 70, 150) : hue[i], F_ADD);      // cada um na sua luz
		if (blue[i] > 64) billboard(SPR_GLOW, a->x, 40, a->z + 60, 560, 660, rgb_scale(RGB(26, 84, 150), blue[i]), F_ADD, 6);
		tint.r = fire.r + ((star.r - fire.r) * blue[i] >> 12);
		tint.g = fire.g + ((star.g - fire.g) * blue[i] >> 12);
		tint.b = fire.b + ((star.b - fire.b) * blue[i] >> 12);
		own.star = s->mood[i] >> 1 & 1; own.scared = s->mood[i] >> 4 & 1;
		S = &own; fall = slump[i];
		actor(a, i);
		S = s; fall = 0;
	}
	tint = was;
}

// O feitiço sai de um músico e chega no outro. Só desenho: o efeito não espera.
static void spell(const SceneState *s) {
	int t = s->spell, n = clampi(t * 4096 / 44, 0, 4096), out = clampi((SPELL_T - t) * 256, 0, 4096);
	int xa = duo[s->from].x, xb = duo[!s->from].x, z = duo[0].z - 60;
	if (t < 1) return;
	for (int i = 0; i < 6; i++) {              // o rastro
		int u = n - i * 340;
		if (u < 0) break;
		int w = 150 - i * 16;
		billboard(SPR_GLOW, xa + ((xb - xa) * u >> 12), -230 - (isin(u / 2) * 170 >> 12) + w / 2, z, w, w, rgb_scale(RGB(110, 60, 190), (6 - i) * out / 6), F_ADD, -6);
	}
	if (n < 4096) billboard(SPR_POW_BREU + s->power, xa + ((xb - xa) * n >> 12), -230 - (isin(n / 2) * 170 >> 12) + 45, z, 90, 90, WHITE, 0, -8);
	else billboard(SPR_GLOW, xb, -80, z, 420, 420, rgb_scale(RGB(120, 70, 200), out), F_ADD, -6);
}

/* ---------------------------------------------------------------- quadro */

void scene_reset(int zoom) {
	zoom_cur = zoom;
	fire_lvl = 1400;
	star_mix = reveal = 0;
	boo = 9999; hush = 0;
	act.kind = tic[0].kind = tic[1].kind = -1;
	act.wait = 240; tic[0].wait = 160; tic[1].wait = 240;
	loose = fry = 0;
	__builtin_memset(hang, 0, sizeof(hang));
	blue[0] = blue[1] = slump[0] = slump[1] = 0;
	pets_reset();
	legends_reset();
}

void scene_draw(const SceneState *s) {
	static const int16_t lv[5] = {900, 1300, 2300, 3300, 4096};
	static int mult_was, star_was;
	int error = s->playing && s->mult < mult_was && mult_was > 2;   // perdeu a sequência
	S = s;
	tm += frame_dt;
	boo = clampi(boo + frame_dt, 0, 9999); hush = clampi(hush - frame_dt, 0, 9999);
	if (error || (s->star && !star_was)) fire_crack();
	mult_was = s->mult; star_was = s->star;
	int to = s->dead ? 0 : lv[clampi(s->mult, 0, 4)] + (s->star ? 700 : 0);
	fire_lvl = ease(fire_lvl, to, to < fire_lvl ? 4 : 5);
	fall = ease(fall, s->dead && !s->split ? 4096 : 0, 4);
	star_mix = ease(star_mix, s->star ? 4096 : 0, 3);
	int rv = s->star ? 4096 : s->solo ? 3400 : s->lead ? 600 : s->haunt ? 2400 : (clampi(s->mult, 1, 4) - 1) * 1300;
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
	legends_draw(s, error);
	eyes();
	bonfire();
	act_step();
	tic_step();
	if (s->split) {
		if (s->boss) boss(s->boss); else { two(s, t0, (Rgb) {90, 194, 255}); spell(s); }
		for (int i = 0; i < 2; i++) actor(&duo[(s->boss ? 4 : 2) + i], 3 - i);
	} else
		for (int i = 0; i < (int) (sizeof(band) / sizeof(band[0])); i++)
			actor(&band[i], i);
	pets_draw(s);
}
