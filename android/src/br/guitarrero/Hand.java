package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** "Tocar com gestos": quem lê a câmera, e a hora de ligá-la e de soltá-la. Quem lê é o nativo (Eyes, #242), na partida e na tela de ajustar (HandScreen, #278). A página (android/mao/mao.js) fica de reserva, para o aparelho em que ele não roda: só um dos dois tem a câmera de cada vez. */
final class Hand {
    static final int AWAY = 0, FULL = 1, SMALL = 2;
    private static final int BRIDGE = 8, IDLE = 60000;      // ms que um aviso leva da página até aqui; tempo sem uso até soltar a câmera
    private static final int PATIENCE = 2500, SLOW = 9000;  // ms à espera das imagens que medem o atraso, e da câmera
    interface Load { void at(double v, boolean far); }      // quanto do leitor já chegou, e se vem da internet
    interface Wire { void run(String json); void show(int how); void close(); }

    private final Game.Host host;
    private final Runnable star;
    private Wire wire;
    private String first;                                   // pedido feito antes de a página abrir
    private boolean loaded;
    private int turn, shown;
    private long used;
    final boolean able;                                     // este aparelho tem câmera e Android para isto
    volatile boolean on, adjusting;
    volatile boolean signs;                                 // o jeito de tocar: letras de Libras ou, sem isto, pinça
    volatile boolean arm;                                   // ou a guitarra no braço, em teste (#169)
    private String taught;                                  // o que a pessoa mostrou dos dedos no braço, em JSON; vazio: o leitor aprende sozinho, quando ela pousa os dedos
    private Arm.Known rested;                               // sem a aula: o que se aprendeu com os dedos pousados, enquanto a câmera não é desligada
    volatile int[] eye;                                     // os perfis de Eye: fps, resolução e tamanho
    private Eyes eyes;                                      // o leitor nativo com a câmera, ou null
    private int[] asked;                                    // com que perfis ele foi aberto
    private boolean broken;                                 // o nativo não serve aqui: vale a página
    private java.util.concurrent.ExecutorService line;      // abrir e fechar a câmera demora, e um espera o outro
    private int fix, known, next;                           // known: pistas das letras que a pessoa já sabe; next: o sinal que o quadrinho mostra
    volatile Air air;                                       // a partida de agora; null: a câmera ainda não está pronta
    volatile float at;                                      // ligando: quanto já baixou, o que está fazendo e por que não deu
    volatile String text = "", why;

    Hand(Game.Host host, Runnable star) {
        this.host = host; this.star = star;
        able = host.camera();
        String[] was = host.load("mao", "0 0").split(" ");
        on = able && was[0].equals("1"); fix = Integer.parseInt(was[1]);
        eye = Eye.parse(host.load(Eye.KEY, "")); taught = host.load(ARM, "");
        String[] fell = host.load(FELL, "").split(" ");     // vezes seguidas que o jogo fechou com o nativo abrindo, nesta versão
        sick = !Olho.here() ? "o processador não o roda" : host.lens() == null ? "não há câmera para ele" : "o jogo fechou três vezes com ele";
        broken = !Olho.here() || host.lens() == null || fell.length == 2 && fell[0].equals(host.version()) && fell[1].compareTo("3") >= 0;
        if (was.length > 3) { signs = was[2].equals("libras"); arm = was[2].equals("braco"); known = Integer.parseInt(was[3]); }      // antes de Libras eram só dois
    }
    /* Os registros escondidos (#263): a página os mostra, e daqui vai o que só o aplicativo sabe. Só o leitor de mãos escreve aqui. */
    private final java.util.ArrayDeque<String> notes = new java.util.ArrayDeque<>();
    private String sick = "", last = "nenhuma desde que o jogo abriu";      // por que o leitor nativo não serve; a última partida
    private void note(String s) {
        host.log(s);
        String at = new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.ROOT).format(new java.util.Date());
        synchronized (notes) { notes.add(at + " " + (s.length() > 160 ? s.substring(0, 160) : s)); while (notes.size() > 8) notes.poll(); }
    }
    private String base() {
        StringBuilder o = new StringBuilder("versão " + host.version() + ", " + host.device() + "\nleitor da partida: " + (broken ? "a página, porque " + sick : "o nativo") + "\núltima partida: " + last);
        synchronized (notes) { for (String s : notes) o.append("\n").append(s); }
        return o.toString();
    }
    /** O começo do registro de uma partida (Diary), e como a câmera estava. */
    synchronized String[] about(String mode) { return new String[] {"jeito " + mode + "; leitor " + (broken ? "da página, porque " + sick : "nativo") + "; câmera pedida " + (Eye.FPS[eye[0]] == 0 ? "auto" : "" + Eye.FPS[eye[0]]) + "/s " + Eye.SIZES[eye[1]][0] + "x" + Eye.SIZES[eye[1]][1], eyes == null ? "" : eyes.about()}; }
    private void keep(String how) { if (eyes != null && air != null) last = how + ", " + eyes.report(); }
    private static final String FELL = "olho-quedas", ARM = "braco";
    /** Quem lê é o leitor nativo, e não a página. */
    boolean near() { return !broken; }
    synchronized Eyes eyes() { return eyes; }
    synchronized void reload() { eye = Eye.parse(host.load(Eye.KEY, "")); }
    /** Onde fica o quadrinho na partida; null: a pessoa não quer a imagem. */
    float[] spot(boolean up) { return Eye.spot(up, (signs || arm) && Eye.ROOMS[eye[2]] == 0 ? 1 : eye[2]); }      // em Libras ele mostra também o sinal que vem; no braço, onde está cada cor
    /** Troca um perfil. Vale na hora: se a câmera está ligada, ela abre de novo. */
    synchronized void eye(int which, int v) {
        int[] e = eye.clone();
        e[which] = v; eye = e;
        host.save(Eye.KEY, e[0] + " " + e[1] + " " + e[2]);
        if (eyes != null) if (which == 2) eyes.show(Eye.ROOMS[v] > 0 || looking || eyes.arm() != null); else if (looking) look();
        if (wire != null && which == 2) wire.show(shown);
    }
    private void later(Runnable r) {
        if (line == null) line = java.util.concurrent.Executors.newSingleThreadExecutor(x -> { Thread t = new Thread(x, "mao-camera-abre"); t.setDaemon(true); return t; });
        line.execute(r);
    }
    /** Solta a câmera do leitor nativo; then corre com ela já livre. */
    private void rest(Runnable then) {
        final Eyes e = eyes;
        eyes = null;
        if (e != null) later(e::close);
        if (then != null) if (line == null) then.run(); else later(then);
    }
    private void fold() { if (wire != null) { if (loaded) wire.run("{\"k\":\"fechar\"}"); wire.close(); wire = null; first = null; loaded = false; shown = AWAY; } }

    volatile boolean looking;                               // a tela dos perfis está aberta
    /** Liga a câmera só para ver, na tela dos perfis. */
    synchronized void look() { ear = null; looking = true; why = null; text = "Ligando a câmera..."; if (broken) return; fold(); final int n = ++turn; later(() -> open(n, 0, PINCH)); }
    synchronized void leave() { looking = false; ear = null; if (eyes != null) { eyes.deaf(); eyes.big(false); eyes.show(Eye.ROOMS[eye[2]] > 0); } }
    private Eyes.Ear ear;                                   // a tela de ajustar está aberta
    private int tuned;
    /** Liga a câmera na tela de ajustar, no jeito de agora, ou o troca com ela ligada. learn: esquece o jeito dos dedos no braço, que a aula vai mostrar de novo. */
    synchronized void tune(int lanes, Eyes.Ear ear, boolean learn) {
        looking = true; why = null; text = "Abrindo a câmera..."; at = 0; this.ear = ear; tuned = lanes; fold();
        final int n = ++turn;
        later(() -> open(n, 0, learn ? LEARN : mode()));
    }
    private static final String LEARN = "aula";
    /** Desliga a câmera e deixa de tocar com gestos. */
    synchronized void off() { close(); on = false; why = null; save(); }
    /** Troca o jeito de tocar, e guarda. */
    synchronized void mode(String m) { use(m); save(); }
    String way() { return mode(); }
    synchronized void fix(int v) { fix = v; on = true; save(); }
    int fix() { return fix; }
    int letters() { return known; }
    synchronized void learn(int mask) { known = mask; save(); }
    synchronized void teach(Arm.Known k) { rested = null; host.save(ARM, taught = k.json().toString()); }
    synchronized void keep(Arm.Known k) { rested = k; }
    private Arm.Known dots() { try { Arm.Known k = taught.isEmpty() ? null : Arm.Known.of(new JSONObject(taught)); return k == null ? rested : k; } catch (JSONException e) { return rested; } }
    /** Os registros escondidos (#263), no formato de laudo.js. */
    synchronized String log(int cores) {
        return "GUITARRÊRO, registros dos gestos\n" + base() + "\njeito " + mode() + ", " + cores + " cores; câmera pedida " + (Eye.FPS[eye[0]] == 0 ? "auto" : "" + Eye.FPS[eye[0]]) + "/s " + Eye.SIZES[eye[1]][0] + "x" + Eye.SIZES[eye[1]][1] + "; tempo " + fix + " ms\najuste: "
            + (eyes == null ? "câmera desligada" : eyes.report());
    }
    /** O ritmo de agora, para o registro. */
    String pace() { Eyes e = eyes(); return e == null || !e.live() ? "" : " mão " + Math.round(e.rate()) + "/s de " + Math.round(e.cost() * 10) / 10.0 + " ms, câmera " + Math.round(e.camera) + "/s"; }
    /** Abre o leitor nativo, se ainda não está como se pediu, e com lanes começa a partida quando se sabe o atraso. Na linha da câmera. */
    private void open(int n, int lanes, String mode) {
        Eyes e;
        int[] want;
        final boolean fine = mode.equals("libras");
        Eyes.Ear by;
        synchronized (this) { if (n != turn) return; e = eyes; want = eye; by = ear; }
        try {
            if (e == null || e.dead() || asked == null || asked[0] != want[0] || asked[1] != want[1]) {
                if (e != null) e.close();
                synchronized (this) { eyes = null; }
                byte[] file = host.palms("mao.net", (v, far) -> come(v, far, fine ? 0.42 : 1, 0)), more = fine ? host.palms("fina.net", (v, far) -> come(v, far, 0.58, 0.42)) : null;
                String[] fell = host.load(FELL, "").split(" ");
                host.save(FELL, host.version() + " " + (fell.length == 2 && fell[0].equals(host.version()) ? Math.min(9, Integer.parseInt(fell[1]) + 1) : 1));
                e = new Eyes(host.lens(), host::ease, () -> { boolean lit; synchronized (this) { lit = air != null; } if (lit) star.run(); });
                asked = want;
                if (more != null) e.fine(more);
                e.open(file, want);
                synchronized (this) { if (n != turn) { final Eyes x = e; later(x::close); return; } eyes = e; }
                text = "Abrindo a câmera...";
            } else if (fine && !e.fine()) try { e.fine(host.palms("fina.net", (v, far) -> come(v, far, 1, 0))); } catch (java.io.IOException x) { note("MAO sem as contas de Libras: valem as leves"); }
            final boolean braco = mode.equals("braco") || mode.equals(LEARN);
            synchronized (this) { if (n != turn) return; if (by != null) e.watch(tuned, braco ? "braco" : mode, mode.equals(LEARN) ? null : dots(), by); else if (lanes == 0) e.pinch(); }
            e.big(by != null);
            e.show(Eye.ROOMS[want[2]] > 0 || lanes == 0 || braco);
            long from = System.nanoTime();
            while (!e.live() && !e.dead() && ms(from) < SLOW) { if (n != turn) return; Thread.sleep(20); }
            if (e.live()) { text = braco ? "Mostre o antebraço e pouse nele os quatro dedos da outra mão." : "Mostre as duas mãos para a câmera."; for (from = System.nanoTime(); lanes > 0 && !e.timed() && !e.dead() && ms(from) < PATIENCE; Thread.sleep(20)) if (n != turn) return; }
            if (e.dead() || !e.live()) { bad(n, lanes, mode, e.why == null ? "ocupada" : e.why); return; }
            host.save(FELL, "");
            synchronized (this) {
                if (n != turn) return;
                if (by != null && !on) { on = true; save(); }        // ligou a câmera aqui: passa a tocar com gestos
                if (lanes == 0) return;
                Air a = e.play(lanes, fix, mode, dots());
                note("MAO nativa: espera de " + Math.round(a.lag) + " ms, câmera " + Math.round(e.camera) + ", " + Math.round(e.rate()) + " leituras por segundo, " + Math.round(e.cost() * 10) / 10.0 + " ms cada");
                air = a;
            }
        } catch (java.io.IOException x) { bad(n, lanes, mode, "rede"); }
        catch (InterruptedException x) { Thread.currentThread().interrupt(); }
        catch (Exception | OutOfMemoryError x) { note("ERRO mão nativa " + x); sick = "ele falhou: " + x.getClass().getSimpleName(); bad(n, lanes, mode, "motor"); }
    }
    private void come(double v, boolean far, double part, double from) { at = (float) (from + v * part); text = far && v < 1 ? "Baixando o leitor de mãos..." : "Preparando o leitor de mãos..."; }
    private static long ms(long from) { return (System.nanoTime() - from) / 1000000; }
    private void bad(int n, int lanes, String mode, String code) {
        synchronized (this) {
            rest(null);
            if (n != turn) return;
            if (code.equals("motor") && (lanes > 0 || ear != null)) { broken = true; host.save(FELL, ""); if (lanes > 0) play(lanes, mode); return; }      // sem ele, a página
            note("MAO não abriu: " + code);
            why = WHY.containsKey(code) ? WHY.get(code) : WHY.get("motor");
        }
    }
    private static final java.util.Map<String, String> WHY = new java.util.HashMap<>();       // os recados de camera.js
    static {
        WHY.put("negada", "A câmera não foi liberada. Libere a câmera para o jogo nas permissões e tente de novo."); WHY.put("sem", "Não achei uma câmera neste aparelho.");
        WHY.put("ocupada", "A câmera está ocupada. Feche o outro aplicativo que a usa e tente de novo."); WHY.put("rede", "O leitor de mãos não chegou. Confira a internet e tente de novo.");
        WHY.put("motor", "O leitor de mãos não funcionou neste aparelho.");
    }
    private void save() { host.save("mao", (on ? "1 " : "0 ") + fix + " " + mode() + " " + known); }
    static final String PINCH = "pinca";
    private String mode() { return signs ? "libras" : arm ? "braco" : PINCH; }
    void use(String mode) { signs = mode.equals("libras"); arm = mode.equals("braco"); }
    /** Como aparece no cartão e nas Opções. */
    String label() { return signs ? "Libras" : arm ? "Braço, em teste" : "Pinça"; }
    String name() { return !on ? "Tocar com gestos" : signs ? "Gestos: Libras" : arm ? "Gestos: braço" : "Gestos: pinça"; }
    synchronized int[] known() {
        int[] out = new int[Integer.bitCount(known)];
        for (int l = 0, i = 0; l < Libras.KEYS.length; l++) if ((known >> l & 1) != 0) out[i++] = l;
        return out;
    }
    /** Libras sem letras que bastem: primeiro a tela da câmera. */
    boolean green() { return signs && known().length < Libras.ENOUGH; }
    private static double clock() { return System.nanoTime() / 1e6; }

    private void ask(Object... kv) {
        if (wire == null) { loaded = false; shown = AWAY; wire = host.hand(this); }
        JSONObject o = Online.msg("", kv);
        try { o.put("olhar", new JSONArray().put(eye[0]).put(eye[1])); } catch (JSONException e) { throw new IllegalStateException(e); }
        String s = o.toString();
        if (loaded) wire.run(s); else first = s;
    }
    /** A tela de ligar e experimentar. */
    synchronized void adjust(int lanes) { adjusting = true; air = null; turn++; rest(() -> page(lanes)); }
    private synchronized void page(int lanes) { if (adjusting) ask("k", "abrir", "lanes", lanes, "fix", fix, "offset", Integer.parseInt(host.load("offset", "0")), "on", on, "mode", mode(), "known", new JSONArray(list(known())), "arm", taught(), "base", base()); }
    private Object taught() { try { return taught.isEmpty() ? JSONObject.NULL : new JSONObject(taught); } catch (JSONException e) { return JSONObject.NULL; } }
    private static java.util.List<Integer> list(int[] a) { java.util.List<Integer> l = new java.util.ArrayList<>(); for (int x : a) l.add(x); return l; }
    /** Prepara a partida: quando air aparece, a câmera está lendo. Se não der, sai why. */
    synchronized void play(int lanes, String mode) {
        air = null; why = null; at = next = 0; text = "Ligando a câmera...";
        final int n = ++turn;
        ear = null;
        if (!broken) { fold(); later(() -> open(n, lanes, mode)); return; }
        rest(() -> { synchronized (this) { if (n == turn) ask("k", "tocar", "n", n, "lanes", lanes, "fix", fix, "mode", mode, "arm", taught()); } });
    }
    /** O sinal que vem aí, em pistas: a página o mostra; no leitor nativo, o quadrinho. */
    synchronized void next(int mask) { if (mask == next || air == null) return; next = mask; if (wire != null) ask("k", "vez", "mask", mask); }
    int next() { return signs && !broken ? next : -1; }
    /** Fim da partida: a câmera fica ligada, para a próxima começar logo. */
    synchronized void stop() { keep(mode()); turn++; air = null; if (wire != null) ask("k", "parar"); if (eyes != null) { eyes.stop(); Arm a = eyes.arm(); if (a != null && a.known != null && a.known.off == null) rested = a.known; } }
    synchronized void back() { if (loaded) ask("k", "voltar"); else close(); }
    /** Solta a câmera e fecha a página. */
    synchronized void close() {
        keep(mode()); turn++; used = 0; adjusting = looking = false; rested = null; ear = null;
        if (eyes != null) { rest(null); air = null; why = "A câmera foi desligada."; }
        if (wire == null) return;
        if (loaded) ask("k", "fechar");
        wire.close(); wire = null; first = null; loaded = false;
        air = null; why = "A câmera foi desligada.";
    }

    /** A cada quadro. play: tocando com a mão agora; busy: abrindo a música; keep: numa tela em que a câmera pode esperar ligada. */
    synchronized void step(long t, boolean play, boolean busy, boolean keep) {
        if (eyes != null && eyes.dead() && air != null) { note("MAO caiu: " + eyes.why); keep(mode()); air = null; }       // a câmera caiu no meio da música
        if (wire == null && eyes == null) return;
        if (play || busy || adjusting || looking || used == 0) used = t;
        if (!adjusting && !looking && (!keep || t - used > IDLE)) { close(); return; }
        if (wire == null) return;
        int how = adjusting ? FULL : play ? SMALL : AWAY;
        if (how != shown) wire.show(shown = how);
    }

    /** Chamado pela página, noutra thread. */
    void said(String s) {
        double now = clock();
        boolean light = false;
        synchronized (this) {
            if (wire == null) return;
            try {
                JSONObject m = new JSONObject(s);
                switch (m.getString("k")) {
                    case "pronto": loaded = true; if (first != null) wire.run(first); first = null; break;
                    case "salvar": if (adjusting) on = m.getBoolean("on"); fix = m.getInt("fix"); save(); break;
                    case "modo": use(m.getString("mode")); save(); break;
                    case "braco": rested = null; host.save(ARM, taught = m.getJSONObject("v").toString()); break;
                    case "copiar": host.copy(m.getString("text")); break;
                    case "pousou": rested = Arm.Known.of(m.getJSONObject("v")); break;
                    case "aprendeu":
                        JSONArray l = m.getJSONArray("known");
                        known = 0;
                        for (int i = 0; i < l.length(); i++) known |= 1 << l.getInt(i) & 63;
                        save(); break;
                    case "sair": adjusting = false; break;
                    case "anda": at = (float) m.getDouble("v"); text = m.getString("text"); break;
                    case "aberta":
                        if (m.getInt("n") != turn) break;   // resposta a um pedido que já passou
                        if (m.getBoolean("ok")) air = new Air(m.getDouble("lag") + BRIDGE, m.getDouble("fix")); else why = m.getString("why");
                        break;
                    case "e": if (air != null) air.put(now - m.getDouble("age"), m.getInt("held")); break;
                    case "lag": if (air != null) air.want = m.getDouble("v") + BRIDGE; break;
                    case "star": light = air != null; break;
                    case "caiu": air = null; break;
                    default:
                }
            } catch (JSONException e) { host.log("ERRO mão " + s); }
        }
        if (light) star.run();
    }
    static int[] read(Air a) { return a.read(clock()); }
}
