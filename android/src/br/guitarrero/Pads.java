package br.guitarrero;

import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Guitarrinhas e controles com botões fora do lugar: um mapa por aparelho, que a pessoa ensina na tela "Configurar controle".
 * Aparelho sem mapa é controle comum: aqui nada acontece, e a MainActivity faz o de sempre. Num aparelho com mapa, a palheta
 * (o direcional) só anda no menu: na partida, ela soltaria o Star Power a cada palhetada.
 */
final class Pads {
    /** Para onde vão os apertos já traduzidos; o MIDI usa o mesmo. */
    interface Out {
        void color(int c, boolean down);                    // 0 verde a 5 roxo
        void key(Game.Key k);
        boolean playing();
        boolean trying();                                   // na tela de configuração, experimentando as cores: vermelho não volta
        void clear();                                       // ninguém está apertando nada
    }
    static final int STAR = 6, START = 7, STEPS = 8;
    static final int[] ORDER = {0, 1, 2, 3, 4, STAR, START, 5};         // o roxo por último: guitarra de cinco cores não tem
    static final int NEED = 4;                              // daí em diante dá para pular

    // Eixos lidos, com os números de MotionEvent: X, Y, Z, RX, RY, RZ, gatilhos (LTRIGGER, RTRIGGER, GAS, BRAKE) e o direcional
    static final int[] AXES = {0, 1, 11, 12, 13, 14, 17, 18, 22, 23, 15, 16};
    private static final int TRIGGER = 6, HAT = 10;
    // Códigos de KeyEvent
    private static final int UP = 19, RIGHT = 22, B_START = 108, B_SELECT = 109;

    private static final java.util.List<Integer> SPARE = Arrays.asList(29, 47, 32, 38, 39, 40, 62);        // teclado comum: A S D J K L e espaço

    /**
     * Modelos que já vêm prontos: só os que têm fonte. Cores: PlasticBand, Docs/Other/device_list.json, pelo mesmo vendor e product
     * (verde 0, vermelho 1, amarelo 3, azul 2, laranja 4 = A, B, Y, X, LB). Botão e eixo no Android: Vendor_1430_Product_4748.kl e
     * Vendor_1bad_Product_0002.kl, do AOSP. Inclinar é o direcional direito para cima, que o xpad.c do Linux entrega negativo em RZ.
     */
    private static final int[][] KNOWN = {{0x1430, 0x4748}, {0x1bad, 0x0002}};      // RedOctane X-plorer e Harmonix Rock Band, de Xbox 360, com fio
    private static final String XBOX = "k96 k97 k100 k99 k102 - a14- k108";

    static final class Pad {
        final String id, name;
        final boolean known;
        String[] map;                                       // o que faz cada cor, o Star Power e o Start: k<tecla>, s<código de varredura>, a<eixo><sinal> ou "-"; null: controle comum
        boolean own;                                        // a pessoa ensinou
        private final float[] rest = new float[AXES.length], last = new float[AXES.length];     // parado, ao começar a ensinar, e agora
        private final boolean[] on = new boolean[STEPS], armed = new boolean[AXES.length];
        private boolean seen;
        private int hat, lead = -1;                         // lead: eixo que acabou de ser ensinado e ainda não voltou
        private final Set<String> down = new HashSet<>();
        Pad(String id, String name, boolean known) { this.id = id; this.name = name; this.known = known; }
        int find(String code) { return map == null ? -1 : Arrays.asList(map).indexOf(code); }
    }

    private final Game.Host host;
    private final Out out;
    private final Map<String, Pad> all = new HashMap<>();
    volatile Pad last;                                      // o último em que se mexeu
    // Ensinando
    private Pad pupil;
    private String[] fresh;
    private int step;
    private String said = "";

    Pads(Game.Host host, Out out) { this.host = host; this.out = out; }

    synchronized Pad get(String id, String name, int vendor, int product) {
        Pad p = all.get(id);
        if (p != null) return p;
        boolean known = false;
        for (int[] k : KNOWN) known |= k[0] == vendor && k[1] == product;
        all.put(id, p = new Pad(id, name, known));
        use(p, host.load("pad/" + id, ""));
        return p;
    }
    /** Mapa guardado que não se entende vale como nenhum. */
    static String[] parse(String s) {
        String[] m = s.split(" ");
        if (m.length != STEPS) return null;
        for (int i = 0; i < m.length; i++) if (!m[i].matches(i < NEED ? "[ks]\\d{1,4}|a\\d\\d?[+-]" : "-|[ks]\\d{1,4}|a\\d\\d?[+-]")) return null;
        return m;
    }
    private void use(Pad p, String saved) {
        p.map = parse(saved);
        p.own = p.map != null;
        if (p.map == null && p.known) p.map = parse(XBOX);
        Arrays.fill(p.on, false);
        p.hat = 0;
    }

    /* ---------------------------------------------- tocar */

    /** Botão. true: já foi tratado aqui; false: segue o caminho do controle comum. */
    synchronized boolean key(Pad p, int code, int scan, boolean press, boolean again) {
        if (system(code)) return false;
        last = p;
        String c = code != 0 ? "k" + code : "s" + scan;
        if (p == pupil) { learnKey(p, code, c, press, again); return true; }
        if (p.map == null) return false;
        int i = p.find(c);
        if (i >= 0) { if (!again) act(i, press); return true; }
        if (code >= UP && code <= RIGHT) { if (press && !again) strum(code - UP); return true; }
        if (code == B_START || code == B_SELECT) { if (press && !again) out.key(code == B_START ? Game.Key.START : Game.Key.STAR); return true; }     // Select vale mesmo com o eixo ensinado
        return code >= 96 && code <= 107 || code >= 188 && code <= 203 || SPARE.contains(code);       // o que sobra da guitarra não vira nota nem abre a voz
    }
    /** Eixos, na ordem de AXES. A resposta é como a de key. */
    synchronized boolean axes(Pad p, float[] v) {
        if (p == pupil) { learnAxes(p, v); keep(p, v); return true; }
        keep(p, v);
        if (Math.abs(v[HAT]) > 0.5f || Math.abs(v[HAT + 1]) > 0.5f) last = p;
        if (p.map == null) return false;
        for (int i = 0; i < STEPS; i++) {
            String m = p.map[i];
            if (m.charAt(0) != 'a') continue;
            int a = axis(m);
            if (a < 0) continue;
            float x = v[a] * (m.endsWith("-") ? -1 : 1);
            boolean now = x > (a >= TRIGGER ? p.on[i] ? 0.3f : 0.4f : p.on[i] ? 0.5f : 0.75f);      // solta um pouco abaixo de onde aperta: sem isso, treme
            if (now != p.on[i]) { p.on[i] = now; act(i, now); }
        }
        int h = hat(v), fresh = h & ~p.hat;
        p.hat = h;
        for (int k = 0; k < 4; k++) if ((fresh >> k & 1) != 0) strum(k);
        return true;
    }
    private void keep(Pad p, float[] v) { System.arraycopy(v, 0, p.last, 0, v.length); p.seen = true; }
    private static int axis(String m) {
        int n = Integer.parseInt(m.substring(1, m.length() - 1));
        for (int i = 0; i < HAT; i++) if (AXES[i] == n) return i;
        return -1;
    }
    private static int hat(float[] v) {                     // na ordem das teclas: cima, baixo, esquerda, direita
        return (v[HAT + 1] < -0.5f ? 1 : 0) | (v[HAT + 1] > 0.5f ? 2 : 0) | (v[HAT] < -0.5f ? 4 : 0) | (v[HAT] > 0.5f ? 8 : 0);
    }
    /** Do sistema: nunca vira nota (Voltar, volume, casa, liga, menu, sem som, Esc). */
    private static boolean system(int code) { return code >= 3 && code <= 6 || code >= 24 && code <= 27 || code == 82 || code == 111 || code == 164; }
    private void strum(int k) {
        if (!out.playing()) out.key(new Game.Key[] {Game.Key.UP, Game.Key.DOWN, Game.Key.LEFT, Game.Key.RIGHT}[k]);
    }
    private void act(int i, boolean press) {
        if (i == STAR || i == START) { if (press) out.key(i == STAR ? Game.Key.STAR : Game.Key.START); return; }
        boolean menu = press && !out.playing();             // antes da cor: ela pode começar a partida
        out.color(i, press);
        if (menu && i == 0) out.key(Game.Key.OK);
        if (menu && i == 1 && !out.trying()) out.key(Game.Key.BACK);
    }

    /* ---------------------------------------------- ensinar */

    synchronized void learn(Pad p) {
        pupil = p; step = 0; said = "";
        fresh = new String[STEPS];
        Arrays.fill(fresh, "-");
        p.down.clear(); p.lead = -1; p.hat = 0;
        Arrays.fill(p.armed, true);
        System.arraycopy(p.last, 0, p.rest, 0, p.rest.length);
        out.clear();
    }
    synchronized void cancel() { pupil = null; out.clear(); }
    synchronized void forget(Pad p) { host.save("pad/" + p.id, ""); out.clear(); use(p, ""); }
    synchronized void skip() { if (canSkip()) next(); }
    synchronized boolean learning() { return pupil != null; }
    synchronized boolean canSkip() { return pupil != null && step >= NEED; }
    /** O que se pede agora: 0 a 5 cor, STAR ou START; -1: nada. */
    synchronized int asked() { return pupil == null ? -1 : ORDER[step]; }
    synchronized String said() { return said; }
    synchronized boolean taught(int what) { return pupil != null && !fresh[what].equals("-"); }

    private void next() {
        said = "";
        if (++step < STEPS) return;
        Pad p = pupil;
        pupil = null;
        host.save("pad/" + p.id, join(fresh));
        use(p, join(fresh));
        out.clear();
    }
    private static String join(String[] m) {
        StringBuilder b = new StringBuilder(m[0]);
        for (int i = 1; i < m.length; i++) b.append(' ').append(m[i]);
        return b.toString();
    }
    private void take(String c) {
        if (Arrays.asList(fresh).contains(c)) { said = "Esse já foi. Aperte outro."; return; }
        fresh[ORDER[step]] = c;
        next();
    }
    private void strummed() {
        if (canSkip()) next(); else said = "A palheta não precisa: aperte só a cor.";
    }
    private void learnKey(Pad p, int code, String c, boolean press, boolean again) {
        if (again) return;
        if (!press) { p.down.remove(c); return; }
        if (code >= UP && code <= RIGHT) { strummed(); return; }
        boolean alone = p.down.isEmpty() && p.lead < 0;     // o mesmo gatilho pode chegar como botão e como eixo: vale o que veio primeiro
        p.down.add(c);
        if (alone) take(c);
    }
    private void learnAxes(Pad p, float[] v) {
        if (!p.seen) System.arraycopy(v, 0, p.rest, 0, TRIGGER);        // nunca se mexeu: o primeiro valor é o de parado
        int h = hat(v);
        boolean hit = (h & ~p.hat) != 0;
        p.hat = h;
        for (int i = 0; i < HAT; i++) {
            boolean stick = i < TRIGGER;
            float d = v[i] - p.rest[i];
            if (Math.abs(d) < 0.3f) { p.armed[i] = true; if (p.lead == i) p.lead = -1; continue; }
            if (!p.armed[i] || (stick ? Math.abs(d) < 0.5f || Math.abs(v[i]) < 0.76f : v[i] <= 0.4f || d < 0.4f)) continue;
            p.armed[i] = false;
            if (pupil == null || p.lead >= 0 || !p.down.isEmpty() || stick && ORDER[step] != STAR) continue;       // inclinar ou puxar a alavanca não é cor
            p.lead = i;
            take("a" + AXES[i] + (v[i] < 0 ? '-' : '+'));
        }
        if (hit && pupil != null) strummed();
    }
}
