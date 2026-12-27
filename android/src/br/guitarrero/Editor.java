package br.guitarrero;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Editor do Estúdio: a linha do tempo com a música, os botões, as teclas e o controle. As contas são de Desk; na web, editor.js.
 * A linha do tempo anda por baixo de um risco fixo (o "agora"), com uma faixa por assunto: compassos e acordes em cima (ruler), as cordas
 * no meio (lanes) e a música inteira embaixo (map). Acordes, letra e batidas trocam de lugar com as cordas: Tracks.
 */
final class Editor {
    private static final int RES = Transcriber.RES;
    static final int[] RGB = {0x28e650, 0xff3232, 0xffdc28, 0x3c82ff, 0xff911e}, DIV = {1, 2, 4, 8, 16, 0}, BEAT = {56, 72, 96, 128, 176, 176};      // BEAT: largura de uma batida; cada passo da grade fica do tamanho de um dedo
    private static final String[] NAME = {"verde", "vermelho", "amarelo", "azul", "laranja"}, GRID = {"1/1", "1/2", "1/4", "1/8", "1/16", "Livre"},
        STEP = {"um compasso de quatro", "duas batidas", "uma batida", "meia batida", "um quarto de batida", "sem prender"};
    private static final float[] RATES = {1, 0.75f, 0.5f};
    private static final double PACE = 0.18;                // nas batidas a régua é o tempo: tantos pontos por ms
    static final float TOP = 49, RULER = 19, MAP = 19, LANE = 34.8f, BOT = TOP + RULER + LANE * 5 + MAP, HEAD = 0.3f, NEAR = 20, HOLD = 34;       // HEAD: onde fica o agora; HOLD: quanto a ponta de esticar fica à direita da nota
    private static final String HINT = "Toque numa corda para pôr uma nota. A escolhida você arrasta.";

    private final Game g;
    Desk desk;                                              // null: a música ainda está abrindo
    double at;                                              // onde se está, em ticks
    Studio.Item song;
    private final Tracks tracks;
    final Recorder rec;
    private int rate, job, bar1, bar2;                      // bar1 e bar2: onde começam as duas fileiras de baixo na lista de botões
    private double from;
    float w, ox;
    private boolean playing;
    private volatile boolean quiet;                         // o app saiu da frente
    String told = "";

    Editor(Game g) { this.g = g; tracks = new Tracks(g, this); rec = new Recorder(g, this); }

    /* ---------------------------------------------- abrir, guardar e sair */

    void open(Studio.Item x) {
        final int me = ++job;
        song = x; desk = null; at = 0; rate = 0; ask = null; playing = quiet = false;
        told = "Abrindo a música...";
        synchronized (g) { events.clear(); presses.clear(); later.clear(); }
        finger = -1;
        g.focus = 0;
        g.snd.ambience(false);
        g.screen = Game.Screen.EDITOR;
        Thread t = new Thread(() -> {
            JSONObject c = null;
            String bad = null;
            try {
                c = g.studio.now(x);
                if (Edit.check(c)) g.snd.load(null, g.studio.audio(x), Studio.LEAD, null);
                else bad = "Esta música está sem as batidas. Use Criar as notas, e depois edite.";
            } catch (JSONException e) { bad = "Esta música não abriu."; g.host.log("ERRO editor " + e); }
            catch (IOException | RuntimeException e) { bad = "Esta música não abriu."; g.host.log("ERRO editor " + e); }
            final JSONObject chart = c;
            final String no = bad;
            synchronized (g) { landed = () -> { if (me == job) { if (no != null) out(no); else set(chart); } }; }
        }, "editor");
        t.setDaemon(true);
        t.start();
    }
    private final List<Runnable> later = new ArrayList<>();
    /** O que chega de outra thread (teclado do aparelho, arquivo, internet) vale no quadro seguinte. */
    void later(Runnable r) { synchronized (g) { later.add(r); } }
    private Runnable landed;                                // a carga acabou; roda no quadro seguinte
    private void set(JSONObject c) {
        try {
            desk = new Desk(c);
            told = HINT;
        } catch (JSONException e) { out("Esta música não abriu."); }
    }
    private void out(String text) {
        halt();
        job++;
        desk = null;
        g.studioBack(text);
    }
    /** De volta da partida de teste. */
    void back(String text) { told = text; quiet = false; g.focus = 0; }
    boolean dialog() { return ask != null; }
    boolean dirty() { return desk != null && desk.dirty; }

    void leave() {
        if (!dirty()) { out(""); return; }
        halt();
        ask("Sair do editor?", "Há mudanças que ainda não foram salvas.", 0, 3, new String[] {"Salvar e sair", "Sair sem salvar", "Continuar editando"}, () -> save(true, true), () -> out(""), NOTHING);
    }
    private boolean records() {
        for (int d = 0; d < 4; d++) { for (int n : Rules.LANES) for (String k : new String[] {"best2/", "best/"}) if (!g.host.load(k + song.map() + "/" + d + "/" + n, "").isEmpty()) return true;
            if (!g.host.load("best2/" + song.map() + "/" + d + "/" + Kit.LANES + "/pecas", "").isEmpty()) return true; }
        return false;
    }
    /** Só troca o que estava guardado depois que as notas novas couberam inteiras. */
    void save(boolean leave, boolean sure) {
        if (!desk.dirty) { if (leave) out(""); else told = "Está tudo salvo."; return; }
        if (!sure && desk.renoted() && records()) {
            halt();
            ask("Salvar as notas?", "Com outras notas os pontos não se comparam: os recordes desta música recomeçam do zero.", 0, 2, new String[] {"Salvar e zerar os recordes", "Continuar editando"}, () -> save(leave, true), NOTHING);
            return;
        }
        try {
            JSONObject c = desk.out();
            g.studio.notes(song, c, desk.edits(), !desk.renoted());
            desk.saved(c);
            g.changed();
            g.host.log("EDITADA " + song.id + " " + song.notes[0] + " " + song.notes[1] + " " + song.notes[2] + " " + song.notes[3] + " " + song.rev);
            if (leave) { out("Salvo."); return; }
            StringBuilder none = new StringBuilder();
            for (int d = 0; d < 4; d++) if (song.notes[d] == 0) none.append(none.length() > 0 ? ", " : "").append(g.lib.difficulties[d]);
            told = none.length() > 0 ? "Salvo. Sem notas: " + none + "." : "Salvo.";
        } catch (IOException | JSONException e) { told = "Não coube no aparelho. O que já estava salvo continua."; g.host.log("ERRO editor " + e); }
    }
    void test() {
        halt();
        int ms = (int) Math.floor(desk.doc.ms(at));
        try {
            JSONObject c = Edit.since(desk.out(), ms);
            if (c.getJSONArray("notes").getJSONArray(desk.d).length() == 0) { told = "Não há notas daqui em diante no " + g.lib.difficulties[desk.d] + "."; return; }
            g.startTrial(song, c, desk.d, ms);
        } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    /* ---------------------------------------------- música */

    void play() {
        if (halt()) { if (!seen()) here(); tracks.over(); rec.over(); return; }
        if (at >= desk.doc.end()) at = 0;
        roll(desk.doc.ms(at));
    }
    /** A música sai de ms, e o risco, de at. */
    void roll(double ms) {
        from = at; playing = true; quiet = false;
        g.snd.start((int) Math.max(0, Math.round(ms + late())), RATES[rate]);
    }
    private double late() { return g.offset() * (double) RATES[rate]; }      // o atraso é do aparelho: com a música devagar, vale menos dela
    boolean halt() {
        if (!playing) return false;
        playing = false;
        tracks.idle(); rec.idle();
        g.snd.stop();
        return true;
    }
    /** A tela saiu da frente; vem de outra thread. */
    void hush() { quiet = true; }
    /** A escolha vem para onde a música parou, para as teclas seguirem dali. */
    private void here() { if (desk.mode != 0) desk.spot(at, 24); else desk.tick = desk.doc.aim(desk.d, (int) Math.round(at), 31, 24, desk.div); }
    private double choice() { return desk.mode != 0 ? desk.doc.tick(desk.ms) : desk.tick; }
    /** Que instante da música se ouve agora, em ms: na marcação. */
    int now() { return (int) Math.max(0, Math.round(g.snd.position() - late())); }
    private boolean seen() { double x = x(choice()); return x >= 24 && x <= w - 60; }
    private void again() { if (playing) { playing = false; g.snd.stop(); play(); } }        // a marcação, se houver, segue
    private void jump(double tick) { at = Math.max(0, Math.min(desk.doc.end(), tick)); again(); }
    void bar(int by) { jump(Edit.leap(desk.doc.bars, (int) Math.round(at), by)); if (desk.mode != 0) desk.spot(at, 0); else desk.tick = (int) Math.round(at); }
    int barOf(double tick) { int n = 0; for (int b : desk.doc.bars) if (b * RES <= tick) n++; return Math.max(1, n); }
    private void slow() { rate = (rate + 1) % RATES.length; again(); }

    /* ---------------------------------------------- editar */

    interface Act { boolean go(); }
    private boolean act(Act a) {
        told = "";
        Edit was = desk.doc;
        boolean did = a.go();
        if (was.beats != desk.doc.beats) at = desk.doc.tick(was.ms(at));       // outra grade, mesmo lugar da música
        if (!playing && !seen()) at = choice();            // a escolha sempre à vista
        return did;
    }
    void edit(Act a) { halt(); act(a); }
    private boolean walk(int by, int down) {
        if (halt()) here();
        if (desk.mode != 0) { if (by != 0) act(() -> { desk.walk(by); at = choice(); return true; }); return by != 0; }
        return act(() -> { boolean did = desk.go(by, down); if (did && by != 0) at = desk.tick; return did; });
    }
    private void flip(int lane) { if (halt()) here(); act(() -> { if (lane >= 0) desk.lane = lane; return desk.flip(); }); }

    private void levels() {
        halt();
        String[] l = new String[5];
        for (int d = 0; d < 4; d++) l[d] = g.lib.difficulties[d] + ": " + desk.doc.notes[d].length + (desk.doc.notes[d].length == 1 ? " nota" : " notas");
        l[4] = "Refazer as outras três do Expert";
        ask("Dificuldade", "", desk.d, 2, l, () -> desk.pick(0), () -> desk.pick(1), () -> desk.pick(2), () -> desk.pick(3),
            desk.doc.notes[3].length == 0 ? null : () -> told = desk.ease() ? "Fácil, Médio e Difícil refeitos do Expert. Desfazer volta." : "As outras já são as do Expert.");
    }
    private static final int[] SPAN = {1, 2, 4, 8};
    private void clip() {
        if (halt()) here();
        String[] l = new String[5];
        Runnable[] go = new Runnable[5];
        for (int i = 0; i < 4; i++) { final int k = SPAN[i]; l[i] = "Copiar " + k + (k == 1 ? " compasso" : " compassos"); go[i] = () -> copy(k); }
        int n = desk.clip == null ? 0 : desk.clip.size();
        l[4] = n == 0 ? "Colar aqui" : "Colar " + n + (n == 1 ? " nota aqui" : " notas aqui");
        go[4] = n == 0 ? null : this::paste;
        ask("Copiar e colar", "Do compasso " + barOf(desk.tick) + " em diante, no " + g.lib.difficulties[desk.d] + ". Colar troca as notas que estão no lugar.", n == 0 ? 0 : 4, 2, l, go);
    }
    private void copy(int k) {
        if (halt()) here();
        int n = desk.copy(k);
        told = n == 0 ? "Não há notas neste trecho." : (n == 1 ? "Copiada 1 nota" : "Copiadas " + n + " notas") + ". Vá até outro compasso e cole.";
    }
    private void paste() {
        if (halt()) here();
        if (desk.clip == null) { told = "Copie um trecho antes."; return; }
        boolean did = act(desk::paste);
        told = did ? "Colado no compasso " + barOf(desk.tick) + ". Desfazer volta." : "Já está igual ao que foi copiado.";
    }
    private void grid() {
        String[] l = new String[6];
        Runnable[] go = new Runnable[6];
        int on = 0;
        for (int i = 0; i < 6; i++) { final int v = DIV[i]; l[i] = GRID[i] + ": " + STEP[i]; go[i] = () -> desk.div = v; if (v == desk.div) on = i; }
        ask("Prender na batida", "", on, 2, l, go);
    }
    /** Troca de assunto: notas, acordes, letra ou batidas. */
    void turn(int mode) { halt(); act(() -> { desk.turn(mode); return true; }); }
    private void subject() {
        halt();
        ask("O que editar", "", desk.mode, 2, new String[] {"Notas: as cinco cordas", "Acordes: o nome e a hora", "Letra: os versos e a hora", "Batidas: o andamento"}, () -> turn(0), () -> turn(1), () -> turn(2), () -> turn(3));
    }
    private int div() { for (int i = 0; i < 6; i++) if (DIV[i] == desk.div) return i; return 2; }

    /* ---------------------------------------------- cartões */

    static final Runnable NOTHING = () -> { };
    private String ask, about;                              // título do cartão aberto, ou null
    private String[] labels;
    private Runnable[] gos;
    private int on, cols;
    void ask(String title, String text, int on, int cols, String[] labels, Runnable... go) {
        ask = title; about = text; this.on = on; this.cols = cols; this.labels = labels; gos = go;
        g.focus = on;
    }
    private void shut() { ask = null; g.focus = 0; }
    private void card() {
        final float cw = Math.min(w, 560), in = cw - 40, gap = 8, bw = (in - gap * (cols - 1)) / cols;
        String[] t = about.isEmpty() ? new String[0] : g.a.wrap(about, 15, in);
        int rows = (labels.length + cols - 1) / cols;
        float h = 62 + t.length * 20 + rows * 52 + 14, x = ox + (w - in) / 2, y = g.card(cw, h, ask);
        for (int i = 0; i < t.length; i++) g.a.text(t[i], ox + w / 2, y + 66 + i * 20, 15, Art.INK, 0, false, false);
        y += 62 + t.length * 20;
        for (int i = 0; i < labels.length; i++) {
            final Runnable go = gos[i];
            boolean wide = i == labels.length - 1 && i % cols == 0;                  // a que sobra sozinha ocupa a fileira
            float bx = x + i % cols * (bw + gap), by = y + i / cols * 52;
            g.button(labels[i], bx, by, wide ? in : bw, 44, i == on, false, go == null ? NOTHING : () -> { shut(); go.run(); });
            if (go == null) g.a.rect(bx, by, wide ? in : bw, 44, 0xb0e8cf98);
        }
    }

    /* ---------------------------------------------- dedo e mouse: chegam de outra thread, valem no quadro seguinte */

    private final List<float[]> events = new ArrayList<>();
    private final List<Integer> presses = new ArrayList<>();
    private int finger = -1, held = -1, lane0, own, grab, hold;       // finger: na conta do quadro; held: na da entrada
    private char how;                                       // m: a tira; r: a régua; p: a nota; e: a ponta; b: o começo de um acorde, verso ou batida; f: o fundo
    private boolean far;
    private float x0, y0;
    private double at0;

    /** Chamado com a trava do jogo. true: o dedo é da linha do tempo, e não de um botão. */
    boolean touch(int id, float x, float y, int kind) {
        if (rec.on) { rec.touch(id, x - ox, y, kind); return kind == 3 || y >= TOP; }
        if (kind == 3) { held = -1; events.add(new float[] {0, 0, 0, 3}); return false; }
        if (kind == 0 && held < 0 && ask == null && y >= TOP && y < BOT) held = id;
        if (id != held) return kind == 0 && ask == null && y >= TOP && y < BOT;
        if (kind == 2) held = -1;
        events.add(new float[] {id, x - ox, y - TOP, kind});
        return true;
    }
    /** Botões do controle que não são teclas do menu (0 a 5: L2, L1, R1, R2, X, quadrado). Com a trava do jogo. */
    void press(int button) { presses.add(button); }

    private float beat() { return desk.mode == 0 ? BEAT[div()] : desk.mode == 3 ? 96 : 40; }
    double x(double tick) { return w * HEAD + (desk.mode == 3 ? (desk.shown().ms(tick) - desk.doc.ms(at)) * PACE : (tick - at) * beat() / RES); }
    private double tick(double x) { return beyond(at, x - w * HEAD); }
    // O ponto da música a by pontos de tela de tick
    private double beyond(double tick, double by) { return desk.mode == 3 ? desk.doc.tick(desk.doc.ms(tick) + by / PACE) : tick + by * RES / beat(); }
    private int lane(float y) { return Math.max(0, Math.min(4, (int) Math.floor((y - RULER) / LANE))); }
    private double grip(int[] n) { return x(n[0] + n[1]) + HOLD; }       // a ponta de esticar da nota escolhida, na corda escolhida
    private void down(float x, float y) {
        if (tracks.busy != 0 && y <= RULER + LANE * 5) { finger = -1; tracks.tap(); return; }
        int[] n = desk.mode == 0 ? desk.note() : null;
        int lane = lane(y), k = desk.mode == 0 ? -1 : desk.item();
        x0 = x; y0 = y; at0 = at; far = false; how = 'f'; grab = -1;
        if (y > RULER + LANE * 5) { how = 'm'; halt(); jump(x / w * desk.doc.end()); }
        else if (y < RULER) how = 'r';
        else if (k >= 0 && Math.abs(x - x(desk.doc.tick(desk.start()))) < 24) { how = 'b'; hold = desk.start(); }
        else if (n != null && lane == desk.lane && desk.on() && Math.abs(x - grip(n)) < 18) { how = 'e'; grab = n[0]; }
        else if (n != null && (n[2] >> lane & 1) != 0 && Math.abs(x - x(n[0])) < 24) { how = 'p'; grab = n[0]; lane0 = lane; own = desk.lane; }
    }
    private void move(float x, float y) {
        double by = (x - x0) * RES / beat();
        if (how == 'm') { jump(x / w * desk.doc.end()); return; }
        if (!far && Math.hypot(x - x0, y - y0) < 8) return;
        if (!far) { far = true; told = ""; halt(); at0 = at; if (grab >= 0) desk.tick = grab; if (how == 'b') desk.ms = hold; }
        if (how == 'p') desk.pull(grab + by, own + lane(y) - lane0);
        else if (how == 'e') desk.rub(tick(x - HOLD));
        else if (how == 'b') desk.drag(tick(x) + desk.doc.tick(hold) - tick(x0));
        else jump(beyond(at0, x0 - x));
    }
    private void up() {
        if (how == 'b') act(() -> { if (far) return desk.drop(); desk.ms = hold; return true; });
        else if (how == 'p' || how == 'e') { if (far) act(desk::drop); else if (how == 'p') act(() -> { desk.lane = lane0; return true; }); }
        else if (!far && how == 'r') { halt(); jump(desk.doc.aim(desk.d, (int) Math.round(tick(x0)), 31, 0, desk.div)); }
        else if (!far && how == 'f' && desk.mode != 0) { told = ""; desk.spot(tick(x0), Math.round(NEAR * RES / beat())); }
        else if (!far && how == 'f') { told = ""; desk.tap(tick(x0), lane(y0), Math.round(NEAR * RES / beat())); }
    }
    private void input() {
        List<float[]> e; List<Integer> p; Runnable r; List<Runnable> l;
        synchronized (g) { e = new ArrayList<>(events); events.clear(); p = new ArrayList<>(presses); presses.clear(); r = landed; landed = null; l = new ArrayList<>(later); later.clear(); }
        if (r != null) r.run();
        if (desk == null) return;
        for (Runnable q : l) q.run();
        for (float[] f : e) {
            int id = (int) f[0], kind = (int) f[3];
            if (kind == 3) { finger = -1; desk.let(); }
            else if (kind == 0) { finger = id; down(f[1], f[2]); }
            else if (id != finger) continue;
            else if (kind == 1) move(f[1], f[2]);
            else { finger = -1; up(); }
        }
        if (ask == null) for (int b : p) {
            if (tracks.busy != 0) tracks.tap();
            else if (b == 0 || b == 3) bar(b == 0 ? -1 : 1);
            else if (b == 1 || b == 2) edit(() -> desk.mode != 0 ? desk.push(b == 1 ? -1 : 1) : desk.grow(b == 1 ? -1 : 1));
            else if (b == 5) edit(desk::undo);
        }
    }

    /* ---------------------------------------------- teclas e controle */

    /** true: a tecla era do editor. As outras andam entre os botões, como em qualquer tela. */
    boolean key(Game.Key k) {
        if (ask != null) { if (k == Game.Key.BACK) shut(); return k == Game.Key.BACK || k == Game.Key.STAR; }
        if (rec.on) { if (k == Game.Key.BACK || k == Game.Key.START || k == Game.Key.STAR) play(); return true; }
        if (tracks.busy != 0 && (k == Game.Key.BACK || k == Game.Key.OK || k == Game.Key.STAR) && (g.focus <= 0 || k != Game.Key.OK)) { if (k == Game.Key.BACK) play(); else tracks.tap(); return true; }
        if (k == Game.Key.BACK) { leave(); return true; }
        if (desk == null) return false;
        if (k == Game.Key.START || k == Game.Key.STAR) { told = ""; play(); return true; }
        int dx = k == Game.Key.RIGHT ? 1 : k == Game.Key.LEFT ? -1 : 0, dy = k == Game.Key.DOWN ? 1 : k == Game.Key.UP ? -1 : 0, f = g.focus;
        if (f > 0) {
            if (dy != 0 && (dy > 0 ? f < bar1 : f >= bar1 && f < bar2)) { g.focus = 0; return true; }
            return false;
        }
        g.focus = 0;
        if (dx == 0 && dy == 0) { if (desk.mode != 0) tracks.enter(); else flip(-1); }
        else if (!walk(dx, dy) && dy != 0) g.focus = dy > 0 ? bar1 + 1 : bar1 - 1;          // passou da última corda: Tocar embaixo, Salvar em cima
        return true;
    }
    /** Teclado: c é o que a tecla escreve, ou '<' '>' '^' '_' (setas com Shift), '{' '}' (página), '~' (apagar). Chega de outra thread. */
    void typed(char c, boolean ctrl) { synchronized (g) { typed.add(new int[] {c, ctrl ? 1 : 0}); } }
    private final List<int[]> typed = new ArrayList<>();
    private void typing() {
        List<int[]> l;
        synchronized (g) { l = new ArrayList<>(typed); typed.clear(); }
        if (desk == null || ask != null) return;
        for (int[] t : l) {
            char c = (char) t[0];
            if (desk.mode != 0 && track(c, t[1] != 0)) continue;
            if (t[1] != 0) { if (c == 'z') edit(desk::undo); else if (c == 'y') edit(desk::redo); else if (c == 's') save(false, false); else if (c == 'c') copy(1); else if (c == 'v') paste(); }
            else if (c >= '1' && c <= '5') flip(c - '1');
            else switch (c) {
                case '<': edit(() -> desk.nudge(-1, 0)); break;
                case '>': edit(() -> desk.nudge(1, 0)); break;
                case '^': edit(() -> desk.nudge(0, -1)); break;
                case '_': edit(() -> desk.nudge(0, 1)); break;
                case '+': case '=': edit(() -> desk.grow(1)); break;
                case '-': edit(() -> desk.grow(-1)); break;
                case '~': edit(desk::erase); break;
                case '{': bar(-1); break;
                case '}': bar(1); break;
                case 'a': subject(); break;
                case 'g': grid(); break;
                case 'd': levels(); break;
                case 'v': if (g.snd.slows()) slow(); break;
                case 'r': rec.begin(g.lanes()); return;
                case 't': test(); return;
                default:
            }
        }
    }

    // Teclas que têm outro sentido fora das notas; true: era uma delas
    private boolean track(char c, boolean ctrl) {
        if (ctrl) return c == 'c' || c == 'v';
        if (c == '<' || c == '>') edit(() -> desk.push(c == '<' ? -1 : 1));
        else if (c == '+' || c == '=' || c == '-') edit(() -> desk.mode == 3 ? desk.shift(c == '-' ? -1 : 1) : desk.push(c == '-' ? -1 : 1));
        else if (c == '~') edit(desk::remove);
        else if (c == 'n' || c == 'm' || c == 'l') tracks.extra(c);
        else return c >= '1' && c <= '5' || c == '^' || c == '_';
        return true;
    }

    /* ---------------------------------------------- desenho */

    private float bx, by;                                   // onde entra o próximo botão da fileira
    void put(String s, float bw, boolean can, boolean red, Runnable go) {
        boolean ok = can && desk != null;
        g.button(s, bx, by, bw, 36, red && ok, false, ok ? go : NOTHING);
        if (!ok) g.a.rect(bx, by, bw, 36, 0xa03a1d12);
        bx += bw + 5;
    }
    void draw(float vw) {
        ox = 6; w = vw - 12;
        typing();
        input();
        if (g.screen != Game.Screen.EDITOR) return;
        if (playing) {
            at = Math.max(from, desk.doc.tick(g.snd.position() - late()));
            if (quiet || at >= desk.doc.end() || !g.snd.playing()) { boolean end = !quiet; halt(); at = Math.min(at, desk.doc.end()); if (end) tracks.over(); rec.over(); }
        }
        if (rec.on) rec.follow();
        g.a.rect(0, 0, vw, Art.H, 0xff3a1d12);
        g.a.rect(0, TOP - 3, vw, BOT - TOP + 6, rec.on ? Art.RED : 0xff1a100e);
        boolean at0 = g.zone(ox, TOP, w, BOT - TOP);
        if (at0 && ask == null && !rec.on) g.a.rect(0, TOP - 3, vw, BOT - TOP + 6, 0xffff9a3c);
        g.a.rect(ox, TOP, w, BOT - TOP, 0xff1c110d);
        if (desk != null) time();
        buttons(vw);
        if (ask != null) { g.a.rect(0, 0, vw, Art.H, 0xa0000000); g.only(); card(); }
    }
    private void buttons(float vw) {
        Art a = g.a;
        int[] n = desk == null || desk.mode != 0 ? null : desk.note();
        boolean has = n != null;
        if (rec.on) {
            a.circle(ox + 10, 24, 8, Art.RED);
            a.text("Gravando, compasso " + barOf(at), ox + 26, 24, 17, Art.CREAM, -1, false, false);
            g.button("Parar", ox + w - 130, 6, 130, 36, true, false, this::play);
            a.text(told, ox + w / 2, 272, 14, Art.CREAM, 0, false, false);
            rec.count(ox + w / 2, (TOP + BOT) / 2);
            rec.draw();
            return;
        }
        by = 6; bx = ox;
        g.button("Voltar", bx, by, 78, 36, false, false, this::leave);
        float right = 86 + 80 + 112 + 80 + 15, name = w - 78 - right - 18;
        a.text(a.fit(song.title + (song.others.isEmpty() ? "" : ", " + Studio.name(song.part).toLowerCase()), 15, name - (dirty() ? 12 : 0)) + (dirty() ? " *" : ""), ox + 87, 15, 15, Art.CREAM, -1, false, false);
        if (desk != null) { int s = (int) Math.max(0, desk.doc.ms(at) - Studio.LEAD) / 1000; a.text(a.fit(s / 60 + ":" + (s % 60 < 10 ? "0" : "") + s % 60 + ", compasso " + barOf(at), 13, name), ox + 87, 33, 13, Art.CREAM, -1, false, false); }
        bx = ox + w - right;
        put("Desfazer", 86, desk != null && !desk.past.isEmpty(), false, () -> edit(desk::undo));
        put("Refazer", 80, desk != null && !desk.future.isEmpty(), false, () -> edit(desk::redo));
        put("Testar daqui", 112, true, false, this::test);
        put("Salvar", 80, true, dirty(), () -> save(false, false));

        String where = "";
        if (has) {
            StringBuilder s = new StringBuilder("Compasso " + barOf(desk.tick) + ": ");
            for (int l = 0, k = 0; l < 5; l++) if ((n[2] >> l & 1) != 0) s.append(k++ > 0 ? ", " : "").append(NAME[l]);
            where = s.append(n[1] > 0 ? ", longa" : "").toString();
            if (told.equals(HINT)) told = "";
        } else if (desk != null && desk.mode != 0) where = tracks.where();
        else if (desk != null && desk.doc.notes[desk.d].length == 0) where = HINT;
        a.text(a.fit(told.isEmpty() ? where : told, 14, w), ox + w / 2, 272, 14, Art.CREAM, 0, false, false);

        boolean slows = g.snd.slows();
        float k = (w - 5 * (slows ? 6 : 5)) / (slows ? 683 : 683 - 90);
        by = 283; bx = ox; bar1 = 6;
        put("< Compasso", 118 * k, true, false, () -> bar(-1));
        put(playing ? "Parar" : "Tocar", 90 * k, true, false, () -> { told = ""; play(); });
        put("Compasso >", 118 * k, true, false, () -> bar(1));
        if (slows) put("Som " + (rate == 0 ? "1x" : rate == 1 ? "0,75x" : "0,5x"), 90 * k, true, false, this::slow);
        put("Prende " + (desk == null ? "1/4" : GRID[div()]), 102 * k, true, false, this::grid);
        put(desk == null ? "Notas" : Tracks.SUBJECTS[desk.mode], 80 * k, true, false, this::subject);
        put(desk == null ? "Expert" : g.lib.difficulties[desk.d], 85 * k, true, false, this::levels);
        bar2 = slows ? 13 : 12;
        float bw = (w - 40) / 9;
        by = 322; bx = ox;
        if (desk != null && desk.mode != 0) { tracks.row(w); return; }
        put("Tirar", bw, has, false, () -> edit(desk::erase));
        put("< Mover", bw, has, false, () -> edit(() -> desk.nudge(-1, 0)));
        put("Mover >", bw, has, false, () -> edit(() -> desk.nudge(1, 0)));
        put("Subir", bw, has, false, () -> edit(() -> desk.nudge(0, -1)));
        put("Descer", bw, has, false, () -> edit(() -> desk.nudge(0, 1)));
        put("Encurtar", bw, has, false, () -> edit(() -> desk.grow(-1)));
        put("Esticar", bw, has, false, () -> edit(() -> desk.grow(1)));
        put("Copiar", bw, true, false, this::clip);
        put("Gravar", bw, true, true, () -> rec.begin(g.lanes()));
    }

    void bit(double x, float y, double bw, float h, int color) {        // retângulo cortado nas beiras da linha do tempo
        double a = Math.max(0, x), b = Math.min(w, x + bw);
        if (b > a) g.a.rect(ox + (float) a, TOP + y, (float) (b - a), h, color);
    }
    private static float mid(int l) { return RULER + (l + 0.5f) * LANE; }
    private void time() {
        final Art a = g.a;
        final int end = desk.doc.end(), bars[] = desk.shown().bars, step = desk.div > 4 && desk.mode == 0 ? RES * 4 / desk.div : RES;
        final float low = RULER + LANE * 5;
        for (int l = 0; l < 5; l++) {
            if (l % 2 == 0) bit(0, RULER + l * LANE, w, LANE, 0x0dffe9c0);
            if (desk.mode == 0) bit(0, mid(l) - 0.75f, w, 1.5f, 0x80000000 | RGB[l]);
        }
        // Riscos de compasso, batida e grade; em cima, o número do compasso
        int b = 0;
        for (int t = Math.max(0, (int) Math.floor(tick(0) / step) * step); t <= Math.min(end, tick(w)); t += step) {
            while (b < bars.length && bars[b] * RES < t) b++;
            boolean bar = b < bars.length && bars[b] * RES == t;
            bit(x(t) - (bar ? 1 : 0.5), bar ? 0 : RULER, bar ? 2 : 1, low - (bar ? 0 : RULER), (bar ? 0xbf : t % RES != 0 ? 0x21 : 0x52) << 24 | 0xffe9c0);
            if (bar && x(t) < w - 24) a.text("" + (b + 1), ox + (float) x(t) + 5, TOP + RULER / 2, 13, 0xbfffe9c0, -1, false, false);
        }
        bit(0, 0, x(0), low, 0x73000000);                   // antes da primeira batida e depois da última não há onde pôr nota
        bit(x(end), 0, w, low, 0x73000000);
        double last = -99;
        final Chords names = desk.doc.chords;
        for (int i = 0; desk.mode != 1 && i < names.ms.length; i++) {          // acordes, só para se achar; ficam à esquerda do risco seguinte
            double x = x(desk.doc.tick(names.ms[i])) + 46;
            if (x > 40 && x < w && x - last > 34) { a.text(names.name[i], ox + (float) x, TOP + RULER / 2, 13, 0xffff9a3c, 1, false, false); last = x; }
        }
        if (desk.mode != 0) tracks.draw(w); else notes();
        map(low);
        bit(w * HEAD - 1, 0, 2, low, 0xffff9a3c);
        float hx = ox + w * HEAD;
        a.quad(hx - 7, TOP, hx + 7, TOP, hx, TOP + 9, hx, TOP + 9, 0xffff9a3c);
    }
    private void notes() {
        final Art a = g.a;
        final int[] sel = rec.on ? null : desk.note();
        final float size = LANE * 1.02f, head = w * HEAD;
        for (int[] n : desk.shown().notes[desk.d]) {
            double x = x(n[0]), tail = x(n[0] + n[1]);
            if (tail < 0) continue;
            if (x > w) break;
            boolean lit = playing && x <= head && x > head - 14, in = x > size / 2 && x < w - size / 2;      // só a barra é cortada na beira; o pino some um pouco antes dela
            for (int l = 0; l < 5; l++) if ((n[2] >> l & 1) != 0) {
                if (n[1] > 0) bit(x, mid(l) - 5, tail - x, 10, 0xff000000 | RGB[l]);
                float cx = ox + (float) x, cy = TOP + mid(l);
                if (!in) { bit(x - size / 4, mid(l) - size / 4, size / 2, size / 2, 0xff000000 | RGB[l]); continue; }
                if (n == sel) a.ring(cx, cy, size / 2 + 0.5f, l == desk.atLane() ? 4 : 2, Art.CREAM);
                a.spr((lit ? "PAD_ON" : "PAD") + l, cx - size / 2, cy - size / 2, size, size);
            }
        }
        if (rec.on) return;
        int l = desk.atLane();
        double x = x(desk.atTick());
        float y = mid(l), r = size / 2;
        if (!desk.on()) {                                   // a escolha sem nota: a casa onde ela entraria
            for (int i = 0; i < 4; i++) {
                double cx = x + (i % 2 == 0 ? -r : r); float cy = y + (i < 2 ? -r : r);
                bit(i % 2 == 0 ? cx : cx - 11, cy - 1, 11, 2, Art.CREAM); bit(cx - 1, i < 2 ? cy : cy - 11, 2, 11, Art.CREAM);
            }
        } else if (sel != null) {
            double q = grip(sel);
            if (x < 0 || q > w - 11) return;
            bit(x + r, y - 1, q - x - r, 2, Art.CREAM);
            float cx = ox + (float) q, cy = TOP + y;
            a.circle(cx, cy, 11, Art.CREAM);
            for (int s = -1; s <= 1; s += 2) a.quad(cx + s * 8, cy, cx + s * 2, cy - 5, cx + s * 2, cy + 5, cx + s * 8, cy, Art.INK);
        }
    }
    // A música inteira: onde há notas, onde se está. Tocar nela leva até lá
    private int[][] seen;
    private boolean[] marks = {};
    private void map(float y) {
        int[][] l = desk.shown().notes[desk.d];
        int end = desk.doc.end(), n = (int) w;
        if (seen != l || marks.length != n + 1) {
            seen = l; marks = new boolean[n + 1];
            for (int[] k : l) marks[(int) ((double) k[0] / end * n)] = true;
        }
        bit(0, y, w, MAP, 0xff3a241a);
        for (int i = 0, j; i <= n; i = j + 1) { j = i; if (!marks[i]) continue; while (j < n && marks[j + 1]) j++; bit(i, y + 5, j - i + 1, MAP - 8, 0x8cffe9c0); }
        double a = Math.max(0, tick(0)) / end * w, b = Math.max(a + 8, Math.min(end, tick(w)) / end * w);
        bit(a, y, b - a, 2, Art.CREAM); bit(a, y + MAP - 2, b - a, 2, Art.CREAM); bit(a, y, 2, MAP, Art.CREAM); bit(b - 2, y, 2, MAP, Art.CREAM);
        bit(at / end * w - 1.5, y, 3, MAP, 0xffff9a3c);
    }
}
