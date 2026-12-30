package br.guitarrero;

/** Regras da partida: as mesmas de web/js/game.js e src/play.c. Sem nada de Android, para rodar nos testes. */
final class Rules {
    static final int WINDOW = 110, ROCK_MAX = 1000, SP_MAX = 4096, SP_MIN = 2048, SP_MS = 16000;
    static final int HOPO = 1, SP = 2, SP_END = 4, DRAG = 400;      // DRAG: tempo para arrastar depois de apertar os dois
    static final int[] LANES = {2, 3, 4, 5, 6}, COLS = {2, 4, 5, 6}, APPROACH = {2100, 1800, 1500, 1250};
    static final String[] POWERS = {"breu", "corda", "susto"}, POWER_NAME = {"Breu no Quintal!", "Corda Arrebentada!", "Susto do Lobisomem!"};
    private static final int[] ROCK_MISS = {24, 30, 36, 40};

    /** As 3 pistas saem das 5, com o mesmo desenho da melodia: o arquivo das notas só traz COLS. Igual a masks em web/js/game.js. */
    static int[] three(int[] five) {
        int all = 0;
        for (int m : five) all |= m;
        if (all < 8) return five;                           // o Fácil já cabe nas três primeiras
        int[] out = new int[five.length];
        int was = -1, now = -1;                             // pista da nota simples anterior, em 5 e em 3; -1 se era acorde
        for (int i = 0; i < out.length; i++) {
            int m = five[i], a = Integer.numberOfTrailingZeros(m), b = 31 - Integer.numberOfLeadingZeros(m), x = a + 1 >> 1, y = b + 1 >> 1;
            if (a != b) {
                was = now = -1;
                if (x == y) { if (y > 0) x--; else y++; }
                out[i] = Integer.bitCount(m) > 2 ? 7 : 1 << x | 1 << y;
                continue;
            }
            if (was >= 0 && a != was && x == now) { int up = a > was ? 1 : -1; x = x + up >= 0 && x + up < 3 ? x + up : x - up; }
            was = a; now = x;
            out[i] = 1 << x;
        }
        return out;
    }

    static final class Note {
        final int ms, flags;
        int sus, mask, worth;                               // worth: quantas notas vale; 0, as da máscara
        int off;                                            // ms do aperto fora da hora, na acertada
        int i;                                              // lugar na lista
        int st;                                             // 0 na esteira, 1 acertada, 2 perdida, 3 apertada, falta arrastar
        int[] pull;                                         // para onde arrastar, esquerdo e direito (Thumbs)
        boolean soft;                                       // não arrastar não custa nada
        int moon;                                           // lua do toque (Moons.orbit): o tipo, ou 0
        int[] turn;                                         // a volta de cada polegar (Moons.start e way); 0: não gira
        double till;                                        // até quando a volta dela vale
        int there;                                          // no slide, as pistas de chegada em que já há um dedo
        Note to, from;                                      // slide (Thumbs.glides): a chegada desta nota, ou a saída que leva a ela
        int tie;                                            // segunda nota de uma ligada (Thumbs.ties): HAMMER ou PULL
        double got = -1;                                    // quando o dedo chegou
        boolean cut;                                        // soltou no meio
        double at;
        double[] end;                                       // até onde a nota segurada soou, por pista, em ms; a barra da música mostra
        Note(int ms, int sus, int flags, int mask) { this.ms = ms; this.sus = sus; this.flags = flags; this.mask = mask; }
    }

    interface Events {
        void hit();
        void miss();
        default void snap() { }                             // corda arrebentando, junto do desenho
        void star();
        void say(String text);
        void phrase(String kind);                           // grupo de shared/phrases.json
        void cast(String power);
    }

    final Note[] notes;
    final int diff, lanes;
    final boolean auto, team, duel;
    final java.util.List<String> powers = new java.util.ArrayList<>();
    int dead = -1, deadHits;                                // corda arrebentada
    private boolean warned;
    double swing, breu, susto;
    private final Events on;
    int late = WINDOW;                                      // até quando a nota espera; só os sinais de Libras esperam mais
    double doubled = -1e9;                                   // quando o multiplicador dobrou
    double bend;                                            // quanto a pessoa ondula as notas seguradas, de -1 a 1 (Tilt); só desenho
    int first, combo, chain, level, best, hits, misses, held;
    long score;
    double frac, rock = ROCK_MAX / 2.0, sp, now, missFlash, spFlash;
    boolean spOn, phraseOk = true;
    boolean free;                                           // Cantoria (SingScreen): sem placar
    boolean kit;                                            // esteira de bateria (Kit): cada pista é uma peça
    Tape tape;                                              // quem anota os eventos para a plateia
    private boolean replay;                                 // esta é a partida refeita por eles
    final double[] fresh, flame;
    final Note[] hold;
    final int[] cord;                                       // o que aconteceu por último em cada corda (Cords) e quando
    final double[] cordAt;
    Note armed, glide;                                      // glide: chegada do slide, ou segunda nota da ligada, que está na mão
    boolean stick, bare;                                    // sala com setas: stick, aponta com o manche; bare, teclado e MIDI, em que a seta não pede nada
    private final boolean[] swiped = new boolean[16];       // por lado, as quatro direções de Thumbs e, depois, meia volta e volta inteira, como o relógio e ao contrário; só depois de apertar
    /** Pino que saiu da esteira arrastado (ok) ou que escapou da mão: só para desenhar. */
    static final class Gone { int l, dir; boolean ok; double t; }
    final java.util.ArrayDeque<Gone> gone = new java.util.ArrayDeque<>();
    double slipFlash;
    Note gest;                                              // a nota do último gesto que valeu, para o som dele (Gesto)
    double pulled = -1e9, bigAt = -1e9;                     // último arrastar completo; último acerto de 3 notas ou mais

    Rules(Note[] notes, int diff, int lanes, boolean auto, String mode, Events on) {
        team = "dupla".equals(mode); duel = "duelo".equals(mode);
        this.notes = notes; this.diff = diff; this.lanes = lanes; this.auto = auto; this.on = on;
        fresh = new double[lanes]; flame = new double[lanes]; hold = new Note[lanes]; cord = new int[lanes]; cordAt = new double[lanes];
        java.util.Arrays.fill(fresh, -1);
        for (int i = 0; i < notes.length; i++) notes[i].i = i;
    }

    /** Seguidas para cada dobra: 10, 30, 70, 150, 310... Cada uma pede o dobro da anterior, sem teto. */
    static int need(int level) { return 10 * ((1 << level) - 1); }
    /** Quantas das 10 luzes acender no caminho até a próxima dobra. */
    int leds() { int a = need(level); return (int) ((chain - a) * 10L / (need(level + 1) - a)); }
    int mult() {
        int m = 1 << level;
        return spOn ? m * 2 : m;
    }
    boolean failed() { return !team && rock <= 0; }
    int pct() { return notes.length == 0 ? 0 : hits * 100 / notes.length; }
    int stars() { return stars(pct()); }
    static int stars(int p) { return p >= 95 ? 5 : p >= 85 ? 4 : p >= 70 ? 3 : p >= 50 ? 2 : 1; }

    /** Na dupla o ponteiro é do servidor: aqui só se anota quanto cada um puxou. */
    private void rock(double d) { swing += d; if (!team) rock = Math.min(ROCK_MAX, Math.max(0, rock + d)); }
    private void pluck(int l) { cord[l] = Cords.PLUCK; cordAt[l] = now; }
    private void drop(int mask) {
        int kind = combo >= 30 ? Cords.SNAP : Cords.LIMP;   // sequência grande que acaba arrebenta a corda
        boolean cut = false;
        for (int l = 0; l < lanes; l++) if ((mask >> l & 1) != 0 && !(cord[l] == Cords.SNAP && now - cordAt[l] < Cords.SNAP_MS)) { cord[l] = kind; cordAt[l] = now; cut = kind == Cords.SNAP; }
        combo = chain = level = 0; missFlash = 230;
        if (cut) on.snap();
        on.miss();
    }

    /** Solta a nota segurada na pista e guarda até onde ela soou. Não mexe em pontos. */
    private void let(int l) {
        Note n = hold[l];
        if (n != null) { if (n.end == null) java.util.Arrays.fill(n.end = new double[lanes], -1); n.end[l] = Math.min(n.ms + n.sus, Math.max(n.ms, now)); }
        hold[l] = null;
    }

    private void note(int kind, int v) { if (tape != null) tape.add(now, kind, v); }

    private void hit(Note n) {
        note(Tape.HIT, n.i);
        double t = -1e9;
        if (n.st == 3) t = n.at; else if (n.got >= 0) t = n.tie > 0 ? n.got : Math.max(n.got, n.ms); else for (int l = 0; l < lanes; l++) if ((n.mask >> l & 1) != 0) t = Math.max(t, fresh[l]);
        n.off = (int) Math.round(t - n.ms);                 // quanto o aperto saiu da hora; só para o resumo (Life)
        if (late > WINDOW) n.off = 0;                       // um sinal de Libras não é cedo nem tarde
        n.st = 1;
        hits++;
        best = Math.max(best, ++combo);
        chain += spOn ? 2 : 1;                               // no Fogo Assombrado cada nota conta por duas
        boolean up = chain >= need(level + 1);
        if (up) { level++; doubled = now; }
        int chord = 0;
        for (int l = 0; l < lanes; l++) if ((n.mask >> l & 1) != 0) {
            chord++;
            fresh[l] = -1;
            flame[l] = 300;
            pluck(l);
            let(l);
            hold[l] = n.sus > 0 && !(n.to != null && n.to.tie == Thumbs.PULL && (n.to.mask >> l & 1) != 0) ? n : null;      // no pull-off são dois botões, mas a nota longa é uma
        }
        if (n == glide) { if (n.tie > 0) let(Thumbs.source(n)); else for (int l = 0; l < lanes; l++) if (Thumbs.goal(n, l) >= 0) let(l); glide = null; gest = n; }
        if (n.to != null && n.to.st == 0) glide = n.to;
        score += 50L * (n.worth > 0 ? n.worth : chord) * mult();
        if (n.worth > 2 || chord > 2) bigAt = now;
        if (n.pull != null && !n.soft && !bare) fly(n, true);
        rock(spOn ? 24 : 11);
        on.hit();
        if ((n.flags & SP_END) != 0) {
            if (phraseOk && duel) { if (powers.size() < 3 && !replay) got((int) (Math.random() * 3)); spFlash = 500; }
            else if (phraseOk) { sp = Math.min(SP_MAX, sp + SP_MAX / 4.0); spFlash = 500; }
            phraseOk = true;
        }
        if (up && level > 2) on.phrase("combo");
    }

    private void got(int k) { note(Tape.GOT, k); powers.add(POWERS[k]); }

    /** Apertou os dois: falta arrastar. */
    private void arm(Note n) {
        if (n.soft) hit(n);
        else { n.st = 3; for (int l = 0; l < lanes; l++) if ((n.mask >> l & 1) != 0) fresh[l] = -1; }
        if (armed != null && !armed.soft) slip(armed);
        armed = n; n.at = now;
    }
    private void drag(double t) {
        Note n = armed;
        if (n == null) return;
        boolean ok = true;
        boolean bad = false;
        int down = 0;
        for (int l = 0; l < lanes; l++) if ((held >> l & 1) != 0) down |= 1 << Thumbs.side(l, lanes);
        if (n.moon > 0) {                                   // a volta em torno do botão, para o lado da lua: sem ela, ou soltando antes, a nota se perde. Nas duplas, cada polegar dá a sua
            boolean all = true, off = false;
            for (int s = 0; s < 2; s++) if (n.turn[s] > 0 && !swiped[(Moons.way(n.turn[s]) > 0 ? 8 : 12) + s * 2 + n.moon - 1]) { all = false; off |= (down >> s & 1) == 0; }
            if (all) { armed = null; pulled = t; java.util.Arrays.fill(swiped, false); late(n); }
            else if (off || t > n.till) { armed = null; java.util.Arrays.fill(swiped, false); slip(n); }
            return;
        }
        for (int s = 0; s < 2; s++) {
            int d = n.pull[s];
            if (d == 0 || swiped[s * 4 + d - 1]) continue;
            ok = false;
            if ((down >> s & 1) == 0) bad = true;           // soltou sem arrastar
            for (int o = 0; o < 4; o++) bad |= swiped[s * 4 + o];      // foi para outro lado
        }
        if (ok) {
            armed = null; pulled = t; java.util.Arrays.fill(swiped, false); gest = n;
            if (!n.soft) late(n); else soft(n);
        } else if (bad && !stick || t - n.at > (stick ? Thumbs.AIM : DRAG)) { armed = null; java.util.Arrays.fill(swiped, false); if (!n.soft) slip(n); }
    }
    private void soft(Note n) { note(Tape.SOFT, n.i); if (diff < 2) sp = Math.min(SP_MAX, sp + SP_MAX / 16.0); fly(n, true); }      // no Difícil e no Expert é só enfeite, para o ranking não dar vantagem a quem toca na tela
    /** Manobra do manche na nota n (Moves): só enche um pouco a garrafa. O teto do placar no servidor já supõe a garrafa sempre acesa, por isso o ranking é o mesmo. */
    void trick(Note n) { note(Tape.SOFT, n.i); if (!duel) sp = Math.min(SP_MAX, sp + SP_MAX / 16.0); spFlash = 500; }
    /** Valeu só agora, no fim do gesto: a nota longa conta desde o aperto. */
    private void late(Note n) { hit(n); if (n.sus > 0) frac += Math.max(0, Math.min(now, n.ms + n.sus) - n.at) * 50 * mult(); }
    /** Na mão. Slide: chega quem arrasta até o vizinho com o mesmo dedo. Hammer-on: a primeira segurada até perto da segunda, que se bate. Pull-off: solta só a primeira, na hora da segunda. Quem solta antes perde a segunda, na hora dela. */
    private void carry(double t, int down, int swipes) {
        Note g = glide;
        if (g == null) return;
        boolean near = t >= g.ms - WINDOW, a = (held >> Thumbs.source(g) & 1) != 0, b = (held & g.mask) != 0;
        if (g.tie == Thumbs.HAMMER) { if (a || near) return; }
        else if (g.tie == Thumbs.PULL) { if (a && b) return; if (b && near) { g.got = t; return; } }
        else {                                              // no teclado e no controle: apertar o destino antes de soltar a origem
            boolean on = true;
            for (int l = 0, to; l < lanes; l++) if ((to = Thumbs.goal(g, l)) >= 0) {
                if ((swipes >> 12 + to & 1) != 0 || (down >> to & 1) != 0 && (held >> l & 1) != 0) g.there |= 1 << to;
                on &= ((held >> l | held >> to) & 1) != 0;
            }
            if (g.got < 0 && g.there == g.mask) g.got = t;
            if (on) return;
        }
        glide = null; g.got = -1; g.cut = true; slipFlash = 420;
        int l = Thumbs.source(g);
        cord[l] = Cords.LIMP; cordAt[l] = t;
    }
    private void slip(Note n) { miss(n, Tape.SLIP); missFlash = 0; slipFlash = 420; if (n.pull != null) fly(n, false); }
    private void fly(Note n, boolean ok) {
        for (int l = 0; l < lanes; l++) if ((n.mask >> l & 1) != 0 && n.pull[Thumbs.side(l, lanes)] != 0) {
            Gone g = new Gone();
            g.l = l; g.dir = n.pull[Thumbs.side(l, lanes)]; g.ok = ok; g.t = now;
            gone.add(g);
        }
        while (gone.size() > 8) gone.poll();
    }
    /** Tem nota de arrastar na mão ou chegando: escorregar o dedo não é apertar outro botão. */
    boolean dragging() {
        if (armed != null || now - pulled < 300) return true;
        for (int i = first; i < Math.min(notes.length, first + 3); i++) if ((notes[i].pull != null || notes[i].moon > 0) && notes[i].ms - now < 250) return true;
        return false;
    }

    private void miss(Note n) { miss(n, Tape.MISS); }
    private void miss(Note n, int kind) {
        note(kind, n.i);
        if (n == glide) glide = null;
        n.st = 2;
        misses++;
        if ((n.flags & SP) != 0) phraseOk = (n.flags & SP_END) != 0;
        rock(-ROCK_MISS[diff]);
        drop(n.mask);
    }

    /** Aperto sem nota por perto. */
    private void stray(int l) { note(Tape.STRAY, l); rock(-ROCK_MISS[diff] / 2.0); drop(1 << l); }

    /** Feitiço que chegou da outra pessoa. */
    void hurt(String power) { hurt(power, (int) (Math.random() * lanes)); }
    private void hurt(String power, int lane) {
        for (int i = 0; i < 3; i++) if (POWERS[i].equals(power)) {
            note(Tape.HURT, i * 8 + lane);
            if (i == 0) breu = 6000;
            else if (i == 1) { dead = lane; deadHits = 5; let(dead); on.snap(); }
            else susto = 5000;
            on.say(POWER_NAME[i]);
        }
    }

    boolean star() {
        if (duel) {
            if (powers.isEmpty()) return false;
            note(Tape.CAST, 0);
            on.cast(powers.remove(0));
            return true;
        }
        if (spOn || sp < SP_MIN) return false;
        light();
        return true;
    }
    private void light() {
        note(Tape.STAR, 0);
        spOn = true;
        on.star();
        on.phrase("star");
    }

    /** t em ms; heldMask e down são máscaras de pistas. */
    void step(double t, int heldMask, int down) { step(t, heldMask, down, 0); }
    void step(double t, int heldMask, int down, int swipes) {
        double dt = Math.min(100, Math.max(0, t - now));
        now = t;
        if (auto) {
            down = heldMask = 0;
            for (int i = first; i < notes.length && notes[i].ms <= t; i++) if (notes[i].st == 0 && (notes[i] != glide || notes[i].tie == Thumbs.HAMMER)) down |= notes[i].mask;
            for (int l = 0; l < lanes; l++) if (hold[l] != null) heldMask |= 1 << l;
            heldMask |= down;
            if (armed != null) swipes = 4095 | Thumbs.spin(0, 15) | Thumbs.spin(1, 15);
            if (glide != null) {
                heldMask |= glide.from.mask;
                if (t >= glide.ms && glide.tie == Thumbs.PULL) heldMask &= ~(1 << Thumbs.source(glide)); else if (t >= glide.ms && glide.tie == 0) swipes |= glide.mask << 12;
            }
            if (sp >= SP_MIN || !powers.isEmpty()) star();
            if (dead >= 0) down |= 1 << dead;
        }
        if (dead >= 0) {                                    // bater na corda conserta
            int bit = 1 << dead;
            if ((down & bit) != 0) { if (--deadHits <= 0) dead = -1; note(Tape.TAP, deadHits); }
            down &= ~bit; heldMask &= ~bit;
        }
        held = heldMask;
        for (int l = 0; l < lanes; l++) if ((down >> l & 1) != 0) { fresh[l] = t; int s = Thumbs.side(l, lanes); java.util.Arrays.fill(swiped, s * 4, s * 4 + 4, false); swiped[8 + s * 2] = swiped[9 + s * 2] = swiped[12 + s * 2] = swiped[13 + s * 2] = false; }      // o arrasto de antes não serve

        for (int k = 0; k < 16; k++) if ((swipes >> (k < 12 ? k : k + 6) & 1) != 0) swiped[k] = true;      // as voltas ao contrário vêm depois dos bits do slide (Thumbs.spin)
        carry(t, down, swipes);

        int covered = 0;
        for (int i = first; i < notes.length && notes[i].ms <= t + WINDOW; i++) {
            Note n = notes[i];
            if (n.st != 0) continue;
            if (n.ms < t - late) { if (n == glide) glide = null; if (n.cut) slip(n); else miss(n); continue; }
            if (n == glide && n.tie != Thumbs.HAMMER || n.cut) { if (n.got >= 0 && (n.tie > 0 || t >= n.ms)) hit(n); else covered |= n.mask; continue; }      // soltar e apertar de novo não vale, e também não é aperto à toa
            boolean ok = true;
            for (int l = 0; l < lanes; l++) if ((n.mask >> l & 1) != 0 && fresh[l] < 0) ok = false;
            if (ok && (n.pull != null || n.moon > 0) && !bare) arm(n); else if (ok) hit(n); else covered |= n.mask;
        }
        drag(t);
        while (first < notes.length && notes[first].st != 0) first++;

        for (int l = 0; l < lanes; l++) if (fresh[l] >= 0) {
            if ((covered >> l & 1) == 0) {                  // aperto sem nota por perto
                fresh[l] = -1;
                if (first < notes.length || combo > 0) stray(l);
            } else if (t - fresh[l] > WINDOW) fresh[l] = -1;
        }
        for (int l = 0; l < lanes; l++) {
            Note n = hold[l];
            if (n == null) continue;
            if (t >= n.ms + n.sus || (heldMask >> l & 1) == 0 && !(glide != null && glide.tie == 0 && glide.from == n && Thumbs.goal(glide, l) >= 0 && (heldMask >> Thumbs.goal(glide, l) & 1) != 0)) { if (t < n.ms + n.sus) note(Tape.LET, l); let(l); pluck(l); continue; }
            frac += dt * 50 * mult();
            flame[l] = Math.max(flame[l], 100);
        }
        score += (long) (frac / 1000);
        frac %= 1000;
        if (spOn && (sp -= dt * SP_MAX / SP_MS) <= 0) { sp = 0; spOn = false; note(Tape.DARK, 0); }
        fade(dt);
    }
    private void fade(double dt) {
        for (int l = 0; l < lanes; l++) flame[l] = Math.max(0, flame[l] - dt);
        if (rock > 483) warned = false;                     // só avisa de novo depois de se recuperar
        else if (rock < 333 && rock > 0 && !warned) { warned = true; on.phrase("danger"); }
        breu = Math.max(0, breu - dt);
        susto = Math.max(0, susto - dt);
        missFlash = Math.max(0, missFlash - dt);
        slipFlash = Math.max(0, slipFlash - dt);
        spFlash = Math.max(0, spFlash - dt);
    }

    /**
     * Refaz a partida de outra pessoa pelos eventos l (Tape), do que está em from até o tempo t: as mesmas contas, sem julgar toque.
     * Não passa do último evento que chegou. Devolve o próximo a usar. O que vier fora do possível não faz nada.
     */
    int replay(double t, Tape.Longs l, int from) {
        replay = true;
        for (; from < l.n && l.a[from] <= t; from += 3) { run(l.a[from]); redo((int) l.a[from + 1], l.a[from + 2]); }
        if (l.n > 0) run(Math.min(t, l.a[l.n - 3]));
        held = 0;
        for (int k = 0; k < lanes; k++) if (flame[k] > 200 || hold[k] != null) held |= 1 << k;
        return from;
    }
    private void run(double t) {
        double dt = Math.max(0, t - now);
        for (int l = 0; l < lanes; l++) {
            Note n = hold[l];
            if (n == null) continue;
            int end = n.ms + n.sus;
            frac += Math.max(0, Math.min(t, end) - now) * 50 * mult();
            if (t < end) flame[l] = Math.max(flame[l], 100 + dt);
        }
        now = Math.max(now, t);
        for (int l = 0; l < lanes; l++) if (hold[l] != null && t >= hold[l].ms + hold[l].sus) { let(l); pluck(l); }
        score += (long) (frac / 1000);
        frac %= 1000;
        if (spOn) sp = Math.max(0, sp - dt * SP_MAX / SP_MS);
        fade(dt);
    }
    private void redo(int kind, long w) {
        int v = (int) w;
        Note n = v >= 0 && v < notes.length ? notes[v] : null;
        boolean open = n != null && (n.st == 0 || n.st == 3), lane = v >= 0 && v < lanes;
        if (kind == Tape.HIT && open) { if (n.moon != 0 || n.pull != null && !n.soft) { n.at = n.ms; late(n); } else hit(n); }      // o aperto não vem: a marca de placar acerta o que faltar
        else if (kind == Tape.MISS && open) miss(n);
        else if (kind == Tape.SLIP && open && (n.pull != null || n.moon != 0 || n.from != null)) slip(n);
        else if (kind == Tape.SOFT && n != null) { if (n.pull != null) soft(n); else trick(n); }
        else if (kind == Tape.LET && lane && hold[v] != null) { let(v); pluck(v); }
        else if (kind == Tape.STRAY && lane) stray(v);
        else if (kind == Tape.STAR) light();
        else if (kind == Tape.DARK) { sp = 0; spOn = false; }
        else if (kind == Tape.GOT && v >= 0 && v < 3 && powers.size() < 3) got(v);
        else if (kind == Tape.CAST) { if (!powers.isEmpty()) powers.remove(0); }
        else if (kind == Tape.HURT && v >= 0 && v >> 3 < 3 && (v & 7) < lanes) hurt(POWERS[v >> 3], v & 7);
        else if (kind == Tape.TAP) { deadHits = v; if (v <= 0) dead = -1; }
        else if (kind == Tape.SCORE) { score = w; frac = 0; }
        else if (kind == Tape.ROCK) rock = Math.min(ROCK_MAX, Math.max(0, w));
        while (first < notes.length && notes[first].st != 0) first++;
    }
}
