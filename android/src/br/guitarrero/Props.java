package br.guitarrero;

/** As peças vivas da HUD: lenha e galo da balança, ouro da botija, Seu Zé no trapézio e cortina. Só decide; quem desenha é Hud. Igual a web/js/props.js. */
final class Props {
    static final int WOOD = 0, FIRE = 1, EMBER = 2, COAL = 3;                                // o que há no prato
    static final int CALM = 0, PROUD = 1, SING = 2, LOW = 3;                                 // galo
    static final int ANGRY = 0, SULKY = 1, WARY = 2, HAPPY = 3, LIVELY = 4, LAUGH = 5;       // caras de Seu Zé
    static final int REST = 0, PULL = 1, OFFER = 2, SULK = 3;                                // braço dele
    private static final double LOWER = 1 / 3.0, UPPER = 0.62, LIGHT = 0.9;
    private static final int SING_MS = 1400, SING_GAP = 20000, POUR = 900, FACE = 500, FALL = 520;
    private static final double[] SWING = {0.7, 0.8, 1.6, 3, 4, 4};
    private static final int[] STEPS = {0, 50, 70, 85, 95};

    static final class Coin { double t; int size, side; }
    private boolean begun, lit, coal;
    private double t, sangAt = -1e9, anger, sp, pourAt = -1e9, faceAt = -1e9;
    private int hits, misses;
    boolean out;
    int fire = WOOD, logs = 3, cock = CALM, gold, face = SULKY, arm = SULK;
    double level, swing, phase, drape, needle = 0.5;
    final java.util.ArrayList<Coin> coins = new java.util.ArrayList<>();

    /** Altura da nota na barra, de 0 a 1: raiz, para 100 ms e 300 ms não ficarem iguais. */
    static float tall(double ms) { return (float) Math.pow(Math.min(1000, Math.max(60, ms)) / 1000, 0.6); }
    /** Queda da moeda, de 0 a 1. */
    static float drop(Coin c, double now) { return (float) Math.pow(Math.min(1, Math.max(0, (now - c.t) / FALL)), 1.7); }

    void step(double now, Rules p, boolean calm) {
        double dt = begun ? Math.min(100, Math.max(0, now - t)) : 0, r = p.rock / Rules.ROCK_MAX;
        begun = true;
        t = now;
        needle += (r - needle) * ease(dt, 130);
        scale(now, p, r);
        jar(now, p);
        ze(now, p, r, dt);
        swing += ((calm ? 0 : SWING[face]) - swing) * ease(dt, 900);
        phase += dt / 2500 * 2 * Math.PI;
        drape += (Math.min(1, Math.max(0, (LOWER - r) / LOWER)) - drape) * ease(dt, 400);
    }
    private static double ease(double dt, double ms) { return 1 - Math.exp(-dt / ms); }

    private void scale(double now, Rules p, double r) {
        if (!lit && r >= LIGHT) { lit = true; if (now - sangAt >= SING_GAP) sangAt = now; }
        if (lit && r < LOWER) coal = true;
        if (coal && r >= LOWER) lit = coal = false;         // lenha nova
        out = p.failed();
        fire = !lit ? WOOD : coal ? COAL : r > UPPER ? FIRE : EMBER;
        logs = Math.max(1, (int) Math.ceil(r * 6));
        cock = now - sangAt < SING_MS ? SING : fire == FIRE ? PROUD : r < LOWER ? LOW : CALM;
    }

    private void jar(double now, Rules p) {
        double share = p.notes.length > 0 ? p.hits * 100.0 / p.notes.length : 0;
        gold = 0;
        if (p.hits > 0) for (int s : STEPS) if (share >= s) gold++;
        for (int i = coins.size() - 1; i >= 0; i--) if (now - coins.get(i).t >= FALL || now < coins.get(i).t) coins.remove(i);
        if (p.hits > hits && coins.size() < 3) {
            Coin c = new Coin();
            c.t = now; c.size = p.mult() >= 32 ? 2 : p.mult() >= 8 ? 1 : 0; c.side = p.hits % 3;
            coins.add(c);
        }
        hits = p.hits;
    }

    private void ze(double now, Rules p, double r, double dt) {
        if (p.sp > sp && !p.spOn) pourAt = now;
        sp = p.sp;
        level += (p.sp / Rules.SP_MAX - level) * ease(dt, 260);
        anger = Math.min(1, Math.max(0, anger - dt / 5000) + (p.misses - misses) * 0.34);
        misses = p.misses;
        boolean pour = now - pourAt < POUR;
        int want = p.spOn || p.sp >= Rules.SP_MAX && !pour ? LAUGH : pour ? LIVELY : anger > 0.6 ? ANGRY : p.sp >= Rules.SP_MIN || p.combo >= 30 && r > 0.5 ? HAPPY : p.combo >= 10 ? WARY : SULKY;
        if (want != face && (now - faceAt >= FACE || want == LIVELY)) { face = want; faceAt = now; }
        arm = face == LAUGH ? OFFER : pour ? PULL : face <= SULKY ? SULK : REST;
    }

    /** Quanto a cachaça brilha, 0 a 1: só depois que já dá para usar. */
    float glow(Rules p) { return (float) (p.spOn ? 0.35 + 0.65 * level : p.sp < Rules.SP_MIN ? 0 : 0.3 + 0.7 * Math.min(1, Math.max(0, level * 2 - 1))); }
}
