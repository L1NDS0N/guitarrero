package br.guitarrero;

/** Regras da partida: as mesmas de web/js/game.js e src/play.c. Sem nada de Android, para rodar nos testes. */
final class Rules {
    static final int WINDOW = 110, ROCK_MAX = 1000, SP_MAX = 4096, SP_MIN = 2048, SP_MS = 16000;
    static final int HOPO = 1, SP = 2, SP_END = 4;
    static final int[] LANES = {2, 4, 5, 6}, APPROACH = {2100, 1800, 1500, 1250};
    private static final int[] ROCK_MISS = {24, 30, 36, 40};

    static final class Note {
        final int ms, sus, flags, mask;
        int st;                                             // 0 na esteira, 1 acertada, 2 perdida
        Note(int ms, int sus, int flags, int mask) { this.ms = ms; this.sus = sus; this.flags = flags; this.mask = mask; }
    }

    interface Events {
        void hit();
        void miss();
        void star();
        void say(String text);
    }

    final Note[] notes;
    final int diff, lanes;
    final boolean auto;
    private final Events on;
    int first, combo, best, hits, misses, held;
    long score;
    double frac, rock = ROCK_MAX / 2.0, sp, now, missFlash, spFlash;
    boolean spOn, phraseOk = true;
    final double[] fresh, flame;
    final Note[] hold;

    Rules(Note[] notes, int diff, int lanes, boolean auto, Events on) {
        this.notes = notes; this.diff = diff; this.lanes = lanes; this.auto = auto; this.on = on;
        fresh = new double[lanes]; flame = new double[lanes]; hold = new Note[lanes];
        java.util.Arrays.fill(fresh, -1);
    }

    int mult() {
        int m = combo >= 30 ? 4 : combo >= 20 ? 3 : combo >= 10 ? 2 : 1;
        return spOn ? m * 2 : m;
    }
    boolean failed() { return rock <= 0; }
    int pct() { return notes.length == 0 ? 0 : hits * 100 / notes.length; }
    int stars() { int p = pct(); return p >= 95 ? 5 : p >= 85 ? 4 : p >= 70 ? 3 : p >= 50 ? 2 : 1; }

    private void rock(double d) { rock = Math.min(ROCK_MAX, Math.max(0, rock + d)); }
    private void drop() { combo = 0; missFlash = 230; on.miss(); }

    private void hit(Note n) {
        n.st = 1;
        hits++;
        best = Math.max(best, ++combo);
        int chord = 0;
        for (int l = 0; l < lanes; l++) if ((n.mask >> l & 1) != 0) {
            chord++;
            fresh[l] = -1;
            flame[l] = 300;
            hold[l] = n.sus > 0 ? n : null;
        }
        score += 50L * chord * mult();
        rock(spOn ? 24 : 11);
        on.hit();
        if ((n.flags & SP_END) != 0) {
            if (phraseOk) { sp = Math.min(SP_MAX, sp + SP_MAX / 4.0); spFlash = 500; }
            phraseOk = true;
        }
        if (combo == 50) on.say("Arretado! (50)");
        else if (combo == 100) on.say("Vixe Maria! (100)");
        else if (combo == 200) on.say("Coragem da peste! (200)");
    }

    private void miss(Note n) {
        n.st = 2;
        misses++;
        if ((n.flags & SP) != 0) phraseOk = (n.flags & SP_END) != 0;
        rock(-ROCK_MISS[diff]);
        drop();
    }

    boolean star() {
        if (spOn || sp < SP_MIN) return false;
        spOn = true;
        on.star();
        on.say("Fogo assombrado!");
        return true;
    }

    /** t em ms; heldMask e down são máscaras de pistas. */
    void step(double t, int heldMask, int down) {
        double dt = Math.min(100, Math.max(0, t - now));
        now = t;
        if (auto) {
            down = heldMask = 0;
            for (int i = first; i < notes.length && notes[i].ms <= t; i++) if (notes[i].st == 0) down |= notes[i].mask;
            for (int l = 0; l < lanes; l++) if (hold[l] != null) heldMask |= 1 << l;
            heldMask |= down;
            if (sp >= SP_MIN) star();
        }
        held = heldMask;
        for (int l = 0; l < lanes; l++) if ((down >> l & 1) != 0) fresh[l] = t;

        int covered = 0;
        for (int i = first; i < notes.length && notes[i].ms <= t + WINDOW; i++) {
            Note n = notes[i];
            if (n.st != 0) continue;
            if (n.ms < t - WINDOW) { miss(n); continue; }
            boolean ok = true;
            for (int l = 0; l < lanes; l++) if ((n.mask >> l & 1) != 0 && fresh[l] < 0) ok = false;
            if (ok) hit(n); else covered |= n.mask;
        }
        while (first < notes.length && notes[first].st != 0) first++;

        for (int l = 0; l < lanes; l++) if (fresh[l] >= 0) {
            if ((covered >> l & 1) == 0) {                  // aperto sem nota por perto
                fresh[l] = -1;
                if (first < notes.length || combo > 0) { rock(-ROCK_MISS[diff] / 2.0); drop(); }
            } else if (t - fresh[l] > WINDOW) fresh[l] = -1;
        }
        for (int l = 0; l < lanes; l++) {
            Note n = hold[l];
            if (n == null) continue;
            if (t >= n.ms + n.sus || (heldMask >> l & 1) == 0) { hold[l] = null; continue; }
            frac += dt * 50 * mult();
            flame[l] = Math.max(flame[l], 100);
        }
        score += (long) (frac / 1000);
        frac %= 1000;
        if (spOn && (sp -= dt * SP_MAX / SP_MS) <= 0) { sp = 0; spOn = false; }
        for (int l = 0; l < lanes; l++) flame[l] = Math.max(0, flame[l] - dt);
        missFlash = Math.max(0, missFlash - dt);
        spFlash = Math.max(0, spFlash - dt);
    }
}
