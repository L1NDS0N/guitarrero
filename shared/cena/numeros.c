// Os números da turma (#37), só na web e no Android: a virada da zabumba, o fole aberto, as palmas e a dança em par.
// Entram na virada do compasso e andam pela batida, não pelo relógio. Só somam à pose de cada um, como as conversas de src/scene.c, e nunca junto delas.
enum { FOLE_ABERTO, PALMAS, PAR, NSHOW };
#define BEATS(n) ((n) << 12)
static const int32_t show_len[NSHOW] = {BEATS(8), BEATS(16), BEATS(16)};
static const uint8_t show_who[NSHOW] = {1 << 3, 1 << 5 | 1 << 6 | 1 << 7, 1 << 5 | 1 << 6};
static struct { int kind, at, rest, left, last, bar, beat, fill; } show;      // rest: compassos até o próximo; left: os que faltam no saco; fill: a virada, em batidas; -1 = nenhuma

static void show_reset(void) { show.kind = show.fill = show.last = show.bar = -1; show.rest = 6; show.left = 0; }

// A virada fecha a frase: dois compassos de baqueta em um. Acaba num número inteiro de batidas, e a mão não dá tranco
static int roll(int ph) {
	int t = show.fill;
	return cur != 2 || t < 0 ? ph : ph + (t < BEATS(2) ? t : t * 2 - BEATS(2));
}
static int squeeze(int ph) { return cur != 3 || show.kind != FOLE_ABERTO ? ph : ph - show.at / 2; }      // o fole abre devagar e até o fim

static int free_now(int k) {                   // ninguém deste número está no microfone, no duo ou a caminho
	for (int i = 1; i < NBAND; i++) if (show_who[k] >> i & 1 && (held(i) || moved(i))) return 0;
	return 1;
}
static void show_step(const SceneState *s) {
	int d = s->beat - show.beat & 0xffffff, bar = s->beat >> 14, turn = bar != show.bar;
	int calm = s->playing && !s->dead && !s->scared && !s->solo && !s->lead && !jam && !(pets_omen)() && !(legend_howl)();
	show.beat = s->beat; show.bar = bar;
	if (!s->playing || d > 2048) d = frame_dt * 68;      // a música parou ou pulou: termina no próprio passo
	if (show.fill >= 0 && (show.fill += d) >= BEATS(4)) show.fill = -1;
	if (show.kind >= 0) {
		int len = show_len[show.kind];
		if (!calm || !free_now(show.kind)) { if (show.at < len / 2) show.at = len - show.at; d *= 2; }      // a ida e a volta são iguais: volta de onde está
		if ((show.at += d) >= len) { show.kind = -1; show.rest = 6 + rnd() % 7; }
	}
	if (turn && calm && s->mult > 1 && (bar & 7) == 7 && whose(2) < 0 && !moved(2) && !(tic[1].kind >= 0 && tic[1].who == 2) && !(act.kind >= 0 && talks(act.kind) & 1 << 2)) show.fill = 0;
	if (show.kind < 0 && turn && show.rest > 0) show.rest--;
	if (show.kind < 0 && (show.rest || !calm)) return;
	if (act.wait < 60) act.wait = 60;                    // chegou a vez: ninguém começa conversa nem trejeito
	if (tic[1].wait < 60) tic[1].wait = 60;
	if (show.kind >= 0 || !turn || bar & 1 || act.kind >= 0 || tic[1].kind >= 0) return;
	if (!show.left) show.left = (1 << NSHOW) - 1;
	for (int n = 0, k = rnd() % NSHOW; n < NSHOW; n++, k = (k + 1) % NSHOW)
		if (show.left >> k & 1 && k != show.last && free_now(k) && (k != PALMAS || s->mult > 2)) {      // palma se pede quando a festa está boa
			show.kind = show.last = k; show.at = 0; show.left &= ~(1 << k);
			return;
		}
	show.left = 0; show.rest = 2;                        // os que sobraram não podem agora
}

static void show_pose(int i) {
	if (i == 2 && show.fill >= 0) {
		int u = rise(show.fill, BEATS(4), BEATS(1));
		P.dip += 14 * u >> 12; P.nod += (show.fill < BEATS(3) ? -260 : 620) * u >> 12; P.twist += (tug(show.fill) * 150 >> 12) * u >> 12;
	}
	if (show.kind < 0 || !(show_who[show.kind] >> i & 1)) return;
	int t = show.at, len = show_len[show.kind], u = rise(t, len, BEATS(2));
	switch (show.kind) {
	case FOLE_ABERTO: {                        // vai de um lado para o outro com o fole, de cabeça para trás
		int w = isin(t >> 2);
		P.twist += (w * 360 >> 12) * u >> 12; P.shift += (w * 34 >> 12) * u >> 12;
		P.nod += 420 * u >> 12; P.dip += (22 + ((w < 0 ? -w : w) * 22 >> 12)) * u >> 12;
		break;
	}
	case PALMAS: {                             // a cantora puxa; um compasso depois, a vó e o menino acompanham
		int late = i == 5 ? 0 : BEATS(4), f = S->beat & 4095, gap = f < 2048 ? f : 4096 - f;
		if (t < late || t > len - late / 4) break;
		P.arm = P.both = 4096; P.el = (P3) {-112, -340, -40}; P.hl = (P3) {-10 - gap * 52 / 2048, -436 + gap * 26 / 2048, -72};
		P.nod += 200 * u >> 12;
		break;
	}
	case PAR: {                                // de mãos dadas, um giro para cada lado, um pulinho por batida
		int back = t >= len / 2, n = (back ? t - len / 2 : t) * 4096 / (len / 2);
		Hop h = hop_at(n, 512);
		int a = clampi(n + h.d, 0, 4096), k = 4096 - (2300 * u >> 12), vx = i == 5 ? 110 : -110, vz = -2 * vx;
		if (back) a = 4096 - a;
		skip(n >> 9, h, 22);
		int sn = isin(a), cs = icos(a);
		P.x += ((vx * cs - vz * sn >> 12) * k >> 12) - vx;
		P.z += ((vx * sn + vz * cs >> 12) * k >> 12) - vz;
		P.yaw += ((i == 5 ? 1306 : -722) * u >> 12) - a;
		if (u > 2000) { P.arm = P.both = 4096; P.el = (P3) {-100, -236, -60}; P.hl = (P3) {-66, -238, -122}; }
		break;
	}
	}
}
int showing(void) { return show.kind + 1 | (show.fill >= 0) << 2; }      // para os testes, como crowns: o alto da cabeça de cada um
void *crowns(void) { return crown; }
