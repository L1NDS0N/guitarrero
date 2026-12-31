/* ---------------------------------------------------------------- a roda de conversa (#251): cada pessoa que entra no Quintal é um boneco em volta do fogo */

// Os rostos na ordem de "retratos", em shared/nomes.json: de 0 a 7 os da turma; os outros, abaixo. Ninguém toca e visita nenhuma vem: só aparece quem está na conversa.
#define NSEAT 8
#define ENTER 150                          // quadros da chegada
enum { FALA = 1, PENSA = 2 };
enum { V_SACI = 8, V_LOBO, V_MULA, V_CURUPIRA, V_CAIPORA, V_BOITATA, V_ALMA, V_ET, V_PAPAGAIO, V_CORUJA, V_JUMENTO, V_RADIO, NFACE };
static struct { int face, want, k, bits, say, think, tilt; } chair[NSEAT];      // o rosto que se vê e o pedido (-1: ninguém), o quanto já chegou, o que faz e quanto disso já se vê
// Do meio para as pontas, uma vez de cada lado: com pouca gente, todos ficam perto do fogo
static const struct { int16_t x, z; } seats[NSEAT] = {{-285, 1640}, {285, 1640}, {-495, 1420}, {495, 1420}, {-675, 1270}, {675, 1270}, {-795, 1130}, {795, 1130}};

void ring(int on) {
	if (on == circle) return;
	circle = on;
	pets_reset(); legends_reset(); act.kind = tic[0].kind = tic[1].kind = -1;
	for (int i = 0; i < NSEAT; i++) { chair[i].face = chair[i].want = -1; chair[i].k = chair[i].bits = chair[i].say = chair[i].think = 0; }
}
// face: -1 esvazia o lugar; bits: FALA, PENSA. now: já sentado, sem a chegada
void guest(int seat, int face, int bits, int now) {
	if (seat < 0 || seat >= NSEAT) return;
	chair[seat].want = face >= 0 && face < NFACE ? face : -1; chair[seat].bits = bits;
	if (now) { chair[seat].face = chair[seat].want; chair[seat].k = chair[seat].want < 0 ? 0 : ENTER; }
}
static int speaker(void) { int at = -1; for (int i = 0; i < NSEAT; i++) if (chair[i].face >= 0 && chair[i].bits & FALA) at = i; return at; }
static void ring_step(void) {
	if (!circle) return;
	act.kind = tic[0].kind = tic[1].kind = -1; pets_hat = legend_hat = 0;
	for (int i = 0; i < NSEAT; i++) {
		int stay = chair[i].want >= 0 && chair[i].want == chair[i].face;
		if (!stay && !chair[i].k) { chair[i].face = chair[i].want; stay = chair[i].face >= 0; }
		chair[i].k = clampi(chair[i].k + (stay ? frame_dt : -frame_dt), 0, ENTER);
		if (!stay && !chair[i].k) chair[i].face = -1;
		chair[i].say = ease(chair[i].say, chair[i].bits & FALA ? 4096 : 0, 3); chair[i].think = ease(chair[i].think, chair[i].bits & PENSA ? 4096 : 0, 3);
	}
}
// Onde está agora: vem de fora da tela aos pulinhos, por trás de quem já chegou
static Spot arrive_at(int i, Hop *h) {
	int n = chair[i].k * 4096 / ENTER, left = seats[i].x < 0, d = 0;
	*h = (Hop) {0};
	if (n < 4096) { *h = hop_at(n, 512); d = clampi(n + h->d, 0, 4096); } else d = 4096;
	int far = 1700 * 27 * view_w / 683 / 32 + 420;
	return (Spot) {along(left ? -far : far, seats[i].x, d), along(1760, seats[i].z, d), left ? -230 : 230};
}
static int toward_talk(int i) {               // para que lado está quem fala; -1, 0 ou 1
	int at = speaker();
	return at < 0 || at == i ? 0 : seats[at].x > seats[i].x ? 1 : -1;
}
// O gesto de quem é da turma, depois da pose de sempre
static void lodge(int i) {
	int say = chair[i].say, think = chair[i].think, w = tug(tm * 46);
	Hop h; arrive_at(i, &h);
	if (chair[i].k < ENTER) skip(chair[i].k * 8 / ENTER, h, 34);
	P.look -= toward_talk(i) * 300;
	if (think > say) {                         // a mão no queixo e os olhos no céu
		P.arm = 4096; P.el = (P3) {-106, -216, -56}; P.hl = (P3) {-20, -290, -92};
		P.nod += 330 * think >> 12; P.look += (isin(tm * 14) * 220 >> 12) * think >> 12;
	} else if (say > 700) {                    // fala com a boca e com a mão
		P.arm = 4096; P.el = (P3) {-124, -262, -40}; P.hl = (P3) {-168, -318 + (w * 26 >> 12), -78 + (tug(tm * 46 + 1200) * 20 >> 12)};
		P.mouth = clampi(1500 + tug(tm * 190) * 2 / 3 + isin(tm * 77) / 3, 0, 4096) * say >> 12; P.nod += (w * 150 >> 12) * say >> 12;
	}
}

/* ---------- os que não são da turma */

static void begin(int x, int y, int z, int s, int yaw) {
	DVECTOR o;
	__builtin_memset(&P, 0, sizeof(P));
	A.x = x; A.y = y; A.z = z; A.s = s; A.sn = isin(yaw); A.cs = icos(yaw);
	A.d = depth(project(x, -200, z, &o)); A.k = 1700 + light_at(x, z); A.side = x < 0 ? -1100 : 1100;
	actor_matrix();
}
static void shadow(int x, int z, int w) {
	DVECTOR q[4];
	if (project(x - w, 0, z - 26, &q[2]) <= NEAR) return;
	project(x + w, 0, z - 26, &q[3]); project(x - w * 5 / 6, 0, z + 40, &q[0]); project(x + w * 5 / 6, 0, z + 40, &q[1]);
	quad_f(Z_GROUND - 1, q, RGB(4, 3, 6), F_HALF);
}
// Um retângulo na frente de uma peça: olho, boca, botão
static void patch(int x0, int y0, int x1, int y1, int z, Rgb c, int bias) {
	DVECTOR q[4];
	av(x0, y0, z, &q[0]); av(x1, y0, z, &q[1]); av(x0, y1, z, &q[2]);
	if (av(x1, y1, z, &q[3]) > NEAR && face_out(q) > 0) quad_f(A.d + bias, q, c, 0);
}
// Redondo de verdade não há: três fatias fazem uma roda de doze lados
static void disc(int x, int y, int r, int ry, int z, Rgb c, int bias) {
	static const int16_t cut[4][2] = {{1060, -4096}, {3547, -2048}, {3547, 2048}, {1060, 4096}};
	for (int k = 0; k < 3; k++) {
		DVECTOR q[4];
		for (int j = 0; j < 4; j++) { const int16_t *v = cut[k + (j >> 1)]; if (av(x + (r * (j & 1 ? v[0] : -v[0]) >> 12), y + (ry * v[1] >> 12), z, &q[j]) <= NEAR) return; }
		if (face_out(q) > 0) quad_f(A.d + bias, q, c, 0);
	}
}
static int blink(int i) { return (tm + i * 83) % 260 < 8; }
static int chat_open(int i) { return clampi(1500 + tug(tm * 190) * 2 / 3 + isin(tm * 77) / 3, 0, 4096) * chair[i].say >> 12; }

static void ghost(int i, Spot m, int up) {     // alma penada: um lençol que flutua
	static const Rgb white = {196, 204, 214}, hole = {14, 14, 22};
	int y = -46 - up + (isin(tm * 30 + i * 700) * 16 >> 12), w = isin(tm * 44), open = chat_open(i);
	begin(m.x, y, m.z, 4000, m.yaw);
	skin_tex = SPR_CLOTH;
	for (int k = 0; k < 4; k++) {              // a barra do pano, em pontas que ondulam
		int x = -66 + k * 44, s = isin(tm * 44 + k * 1300) * 14 >> 12;
		limb((P3) {x, -110, 0}, (P3) {x + s, -26 + (k & 1) * 16, 6}, 21, white, 2);
	}
	box(w * 5 >> 12, -170, 0, 90, 80, 52, 58, white, 1);
	box(0, -300, 0, 82, 58, 50, 60, white, 0);
	box(0, -376, 0, 76, 20, 46, 44, white, -1);
	for (int s = -1; s < 2; s += 2) {
		int look = chair[i].think ? 6 : 0;
		if (blink(i)) { patch(s * 32 - 14, -326, s * 32 + 14, -320, -54, hole, -3); continue; }
		disc(s * 32, -324, 15, 20, -54, hole, -3); patch(s * 32 - 5, -330 - look, s * 32 + 5, -320 - look, -56, RGB(110, 190, 250), -4);
	}
	disc(0, -272, 12 + (open * 5 >> 12), 12 + (open * 14 >> 12), -54, hole, -3);
	skin_tex = -1;
	gte_matrix(&cam);
}
static void alien(int i, Spot m, int up) {     // ET: cabeça grande, corpo miúdo e duas antenas
	static const Rgb green = {92, 176, 72}, suit = {96, 100, 128}, dark = {12, 14, 18}, gold = {240, 176, 60};
	int say = chair[i].say, think = chair[i].think, w = tug(tm * 46), sway = tug(tm * 34 + i * 900) * 10 >> 12, open = chat_open(i), turn = -toward_talk(i) * 160;
	begin(m.x, -up, m.z, 3900, m.yaw + turn);
	skin_tex = -1;
	limb((P3) {-20 + sway, -120, 0}, (P3) {-24, -14, 0}, 14, green, 2); limb((P3) {20 + sway, -120, 0}, (P3) {24, -14, 0}, 14, green, 2);
	box(-26, -8, -12, 20, 8, 32, 60, green, 2); box(26, -8, -12, 20, 8, 32, 60, green, 2);
	skin_tex = SPR_CLOTH;
	box(sway, -178, 0, 42, 62, 28, 78, suit, 1);
	skin_tex = -1;
	P3 el = {-84, -168, -20}, hl = {-74, -112, -40};
	int lead = think > say ? think : say;
	to(&el, think > say ? (P3) {-88, -186, -52} : (P3) {-104, -204, -30}, lead); to(&hl, think > say ? (P3) {-18, -240, -86} : (P3) {-140, -272 + (w * 26 >> 12), -66}, lead);
	limb((P3) {-42 + sway, -224, 0}, el, 11, green, -1); limb(el, hl, 10, green, -5);
	limb((P3) {42 + sway, -224, 0}, (P3) {80, -168, -20}, 11, green, -1); limb((P3) {80, -168, -20}, (P3) {70, -112, -40}, 10, green, -2);
	int x = sway * 2, y = (w * 5 >> 12) * say >> 12;
	box(x, -268 + y, 0, 30, 16, 34, 90, green, -1);              // queixo, rosto e alto da cabeça: larga em cima, fina embaixo
	{
		P3 v[8] = {{x - 88, -350 + y, -48}, {x + 88, -350 + y, -48}, {x - 88, -350 + y, 48}, {x + 88, -350 + y, 48}, {x - 40, -258 + y, -40}, {x + 40, -258 + y, -40}, {x - 40, -258 + y, 40}, {x + 40, -258 + y, 40}};
		hexa(v, green, -1, -2);
	}
	box(x, -378 + y, 0, 88, 28, 48, 42, green, -2);
	for (int s = -1; s < 2; s += 2) {
		DVECTOR q[4];
		int top = blink(i) ? -322 : -346;
		av(x + s * (s < 0 ? 72 : 16), top + (s < 0 ? 0 : 20) + y, -52, &q[0]); av(x + s * (s < 0 ? 16 : 72), top + (s < 0 ? 20 : 0) + y, -52, &q[1]);
		av(x + s * (s < 0 ? 58 : 14), (s < 0 ? -318 : -300) + y, -52, &q[2]);
		if (av(x + s * (s < 0 ? 14 : 58), (s < 0 ? -300 : -318) + y, -52, &q[3]) > NEAR && face_out(q) > 0) quad_f(A.d - 5, q, dark, 0);
		if (!blink(i)) patch(x + s * 46 - 5, -338 + y, x + s * 46 + 5, -328 + y, -54, RGB(230, 240, 235), -6);
		int bob = isin(tm * 60 + s * 700) * 8 >> 12;
		limb((P3) {x + s * 34, -400 + y, 0}, (P3) {x + s * 52 + bob, -446 + y, 0}, 4, green, -3);
		box(x + s * 54 + bob, -456 + y, 0, 13, 13, 13, 46, think ? RGB(255, 226, 120) : gold, -4);
	}
	patch(x - 14, -280 + y, x + 14, -275 + (open * 13 >> 12) + y, -46, RGB(26, 50, 26), -5);
	gte_matrix(&cam);
}
static void wireless(int i, Spot m, int up) {  // rádio de madeira: pernas finas, e o alto-falante pulsa com a voz
	static const Rgb wood = {168, 62, 40}, front = {214, 176, 116}, dark = {40, 26, 20}, brass = {210, 160, 80};
	int say = chair[i].say, think = chair[i].think, open = chat_open(i), rock = tug(tm * 34 + i * 900) * 8 >> 12;
	begin(m.x, -up, m.z, 4000, m.yaw - toward_talk(i) * 160);
	skin_tex = -1;
	for (int s = -1; s < 2; s += 2) {
		limb((P3) {s * 50 + rock, -108, 0}, (P3) {s * 54, -12, 0}, 12, dark, 2); box(s * 56, -8, -12, 22, 8, 32, 60, dark, 2);
		int lift = s < 0 ? (think > say ? think : say) : 0;
		P3 el = {s * 150, -190, -14}, h = {s * 142, -128, -40};
		to(&h, think > say ? (P3) {-128, -268, -64} : (P3) {-190, -282 + (tug(tm * 46) * 26 >> 12), -50}, lift);
		limb((P3) {s * 112 + rock, -220, 0}, el, 10, dark, -1); limb(el, h, 9, dark, -1); box(h.x, h.y, h.z, 15, 15, 15, 56, brass, -2);
	}
	box(rock, -206, 0, 118, 100, 48, 62, wood, 0);
	box(rock, -206, -46, 104, 86, 5, 64, front, -1);
	int k = 40 + (open * 8 >> 12);
	disc(rock - 46, -200, k, k, -54, dark, -3);
	for (int n = 0; n < 9; n++) { int x = rock - 46 + (n % 3 - 1) * 22, y = -200 + (n / 3 - 1) * 22; patch(x - 4, y - 4, x + 4, y + 4, -56, brass, -4); }
	patch(rock + 14, -266, rock + 90, -226, -54, RGB(255, 214, 130), -3);      // o mostrador, aceso
	int dial = rock + 52 + ((think ? isin(tm * 60) : isin(tm * 6 + i * 900)) * 30 >> 12);
	patch(dial - 3, -266, dial + 3, -226, -56, RGB(190, 30, 24), -4);
	for (int s = 0; s < 2; s++) { int x = rock + 32 + s * 42; disc(x, -172, 15, 15, -54, dark, -3); patch(x - 2, -186, x + 2, -172, -56, brass, -4); }
	limb((P3) {rock + 84, -304, 10}, (P3) {rock + 122 + (isin(tm * 40) * 5 >> 12), -400, 10}, 3, RGB(190, 190, 200), -1); box(rock + 124 + (isin(tm * 40) * 5 >> 12), -406, 10, 9, 9, 9, 48, RGB(214, 60, 50), -2);
	gte_matrix(&cam);
}

// Bichos e lendas são figuras prontas; os quadros dos bichos vêm sem as bordas vazias (crop), e cada um volta ao seu lugar no desenho inteiro
static const struct { int16_t spr; uint8_t frames, still, talk; int16_t w, h, base; } shape[NFACE] = {      // talk: o quadro em que fala; still: o de parado
	[V_LOBO] = {SPR_LOBO0, 6, 0, 0, 316, 450, 0}, [V_MULA] = {SPR_MULA0, 4, 2, 1, 500, 372, 0}, [V_CURUPIRA] = {SPR_CURUPIRA0, 4, 0, 1, 330, 400, 0}, [V_CAIPORA] = {SPR_CAIPORA0, 4, 0, 1, 460, 381, 0},
	[V_BOITATA] = {SPR_BOITATA0, 4, 0, 2, 540, 259, -90}, [V_PAPAGAIO] = {SPR_PAPAGAIO0, 10, 8, 9, 330, 330, -206}, [V_CORUJA] = {SPR_CORUJA0, 12, 9, 10, 330, 314, -206}, [V_JUMENTO] = {SPR_JUMENTO0, 10, 6, 7, 440, 342, 0}};
static void figurine(int i, Spot m, Hop h) {
	int f = chair[i].face, say = chair[i].say, think = chair[i].think, id = shape[f].spr + shape[f].still, w = shape[f].w, hi = shape[f].h, flip = m.x > 0, up = h.up * 34 >> 12;
	int moving = chair[i].k < ENTER, tilt = moving ? h.rock * 60 >> 12 : isin(tm * 20 + i * 900) * 24 >> 12;
	if (moving && f <= V_BOITATA) id = shape[f].spr + tm / 9 % shape[f].frames;
	if (f == V_BOITATA || f == V_CURUPIRA) id = shape[f].spr + tm / 26 % 4;            // o fogo deles não para
	if (say > 1200 && (tm / 9 & 1)) id = shape[f].spr + shape[f].talk;
	if (say) { up += (tug(tm * 60) + 4096) * 9 * (say >> 6) >> 18; tilt += (tug(tm * 60) * 90 >> 12) * say >> 12; }
	if (think) tilt += (200 + (isin(tm * 14) * 60 >> 12)) * think >> 12;
	int y = shape[f].base - up, bird = f == V_PAPAGAIO || f == V_CORUJA, dx = 0, oy = 0;
	if (f == V_BOITATA) y += isin(tm * 26) * 14 >> 12;
	if (bird) {                                                                        // no poleiro
		begin(m.x, 0, m.z, 4096, m.yaw);
		limb((P3) {0, -196, 0}, (P3) {0, 0, 0}, 9, RGB(110, 74, 44), 2); limb((P3) {-62, -200, 0}, (P3) {62, -200, 0}, 8, RGB(124, 84, 50), 1);
		gte_matrix(&cam); cur = i;                                                      // o poleiro acabou; o bicho é da mesma pessoa
	}
	if (id >= CROP_FIRST && id - CROP_FIRST < (int) (sizeof(crop) / sizeof(crop[0]))) {
		const Crop *k = &crop[id - CROP_FIRST];
		dx = w * (2 * k->x + k->w - k->fw) / (2 * k->fw); oy = -hi * (k->fh - k->y - k->h) / k->fh;
		if (flip) dx = -dx;
		w = w * k->w / k->fw; hi = hi * k->h / k->fh;
	}
	int legend = f <= V_BOITATA;
	if (legend) billboard(SPR_GLOW, m.x, y + hi / 4, m.z + 60, w * 3 / 2, hi * 3 / 2, rgb_scale(tint, 800), F_ADD, 1);
	puppet_board(id, m.x, y, m.z, dx, oy, w, hi, lit(legend ? RGB(158, 152, 146) : RGB(156, 150, 142), 2500 + light_at(m.x, m.z), 1300), flip ? F_FLIP : 0, 0, flip ? tilt : -tilt);
	wire(m.x, y - hi * 4 / 5, m.z, h.slack);
	shadow(m.x, m.z, bird ? 40 : w / 3);
}

static void seated(int i) {
	int f = chair[i].face;
	if (f < 0) return;
	Hop h;
	Spot m = arrive_at(i, &h);
	int up = h.up * 34 >> 12;
	if (f < NBAND) {
		Actor a = band[f];
		a.x = m.x + (i > 1 ? 0 : m.x < 0 ? 95 : -110); a.z = m.z; a.yaw = m.yaw; a.scale = f == 7 ? 3000 : f == 6 ? 3700 : 4000;
		actor_body(&a, i);
		return;
	}
	cur = i; from = np; calm = S; ember_tint = tint; ember_fall = fall;
	if (f == V_SACI) {                                 // o boneco dele é pequeno: mais perto do olho, na mesma direção, fica do tamanho dos outros
		int k = 2150, cz = zoom_cur * 160 >> 12, y = -411 + (411 * k >> 12);
		saci_body(m.x * k >> 12, y - (up * k >> 12), ((m.z + cz) * k >> 12) - cz, m.yaw, chair[i].say * (3000 + (tug(tm * 46) * 900 >> 12)) >> 12);
	} else if (f == V_ALMA) ghost(i, m, up);
	else if (f == V_ET) alien(i, m, up);
	else if (f == V_RADIO) wireless(i, m, up);
	else figurine(i, m, h);
	if (f != V_ALMA && f >= V_ALMA && f != V_PAPAGAIO && f != V_CORUJA && f != V_JUMENTO) shadow(m.x, m.z, 90);
	if (cur == i) { for (; from < np; from++) own[from] = i; cur = -1; }
}
