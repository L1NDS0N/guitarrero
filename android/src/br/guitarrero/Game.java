package br.guitarrero;

import android.graphics.Canvas;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Telas e partida. Quem chama frame() e os toques é a MainActivity (ou o teste). */
final class Game implements Rules.Events {
    enum Screen { MENU, LOADING, PLAY, PAUSE, END, ONLINE, FIND, ROOM, RANK, STUDIO, SONGS, OPTIONS, ABOUT, VOICE, FACES, PADS, BLOCK, INTRO, TRAIN, LIFE, CLOUD, EDITOR, SPACE, FALLS, TUNER, EYE, HANDS, SING, YARD, SEAT, WATCH, LOBBY, MEMES, CUP, BELLS, PEDALS, BUTTONS, DECOR, DRILLS, DRILL, ARRANGE, PALS, PAPO, CAMPAIGN, STORY, SCENE }
    enum Key { UP, DOWN, LEFT, RIGHT, OK, BACK, START, STAR }
    interface Answer { void got(String s); }
    interface Picked { void got(File copy, String file, String title, String artist); }     // cópia que já é do jogo; null: não deu para ler
    interface Taken { boolean at(float v); void done(Studio.Item x, String why); }          // conversão que alguém espera; at devolve falso para parar
    interface Host {
        String load(String key, String def);
        void save(String key, String value);
        void quit();
        void log(String s);
        void ask(String title, String now, int max, Answer to);     // abre o teclado do aparelho
        default boolean type(String now, float[] box, Answer to) { return false; }      // o campo de Procurar, do aparelho, por cima da tela: responde a cada letra; now nulo o tira. Falso: quem escreve o texto é o jogo
        /** Uma linha de conversa, no mesmo campo: max letras; go: a pessoa mandou, e o teclado fica aberto. */
        default boolean line(String now, float[] box, int max, String hint, Answer to, Runnable go) { return type(now, box, to); }
        void pick(Picked to);                                       // escolhe músicas do aparelho; responde uma vez por arquivo, fora do laço
        Studio.Decoder decoder();
        void buzz(int ms, float force);                             // vibra o controle em uso ou o aparelho
        String OTHER_KEY = "Esta cópia tem outra assinatura. Desinstale e instale pela página.";
        Talk.Wire wire(Talk t);                                     // página da ligação direta; null: este aparelho não tem
        String version();
        default Falls falls() { return NO_FALLS; }         // as vezes em que o jogo fechou sozinho
        Falls NO_FALLS = new Falls(null, "");
        default int heat() { return -1; }                  // o aquecimento do aparelho, de 0 a 6; -1: não se sabe
        default String device() { return ""; }              // modelo, versão do Android e núcleos, para os registros
        default int detail() { return 0; }                          // o perfil gráfico de agora: 0 Alto, 1 Médio, 2 Leve, 3 Mínimo
        default void detail(int want) { }                           // o que a pessoa escolheu; -1: Automático
        default boolean midi() { return false; }                    // o aparelho aceita instrumento MIDI
        default Lan.Wifi wifi() { return null; }                    // null: sem Wi-Fi ou sem como usar; some a opção de sala na Wi-Fi
        default boolean camera() { return false; }                  // dá para tocar com gestos na frente da câmera
        default Hand.Wire hand(Hand h) { return null; }             // página que lê a câmera
        default Eyes.Lens lens() { return null; }                   // a câmera, para o leitor nativo; null: só pela página
        default byte[] palms(String name, Hand.Load l) throws IOException { throw new IOException("sem leitor"); }       // mao.net ou fina.net, do aparelho ou da internet; fora do laço
        default void ease() { }                                     // chamado em cada thread que lê a mão, ao nascer
        default android.graphics.Bitmap piece(String file) throws IOException { throw new IOException("sem Oficina"); }       // desenho da Oficina (web/assets/oficina): do aparelho ou da internet; fora do laço
        default File vault() { return null; }                       // arquivo da conta, fora da cópia automática do Android; null: sem conta
        default void write(String title, Answer to) { }             // texto de várias linhas, digitado ou colado
        default void text(Answer to) { }                            // abre um arquivo de texto do aparelho
        default void copy(String s) { }                             // área de transferência
        default Burn.Place place() { return null; }                 // onde guardar o disco de PS1; null: sem disco
        default File ears() { return null; }                        // pasta das redes que separam os instrumentos
        default Map<String, ?> all() { return java.util.Collections.<String, String>emptyMap(); }        // tudo o que save guardou
        default void drop(java.util.Collection<String> keys) { }    // esquece estas chaves
        default void motion(boolean on) { }                         // liga e desliga o acelerômetro, que fala com tilt
        default Memes.Player memes() { return null; }               // toca um som do MyInstants; null: sem memes
        default Mic mic() { return null; }                          // para afinar a voz; null: aparelho sem microfone
        String install(File apk);                                   // null: o Android assumiu
        void browse(String url);
        default void begin(Job j) { }                               // um trabalho demorado começou: com o jogo fora da tela, ele continua e aparece numa notificação
        default void tell(String to, String title, String text) { }  // um aviso avulso, só com o jogo fora da tela
        default boolean mayTell() { return true; }                  // o Android deixa avisar
        default void askTell() { }                                  // pede a licença, se faltar
        default void ring(long at) { }                              // a hora do próximo aviso com o jogo fechado; 0: nenhuma
        default void end(Job j, String title, String text) { }      // acabou, e o que avisar se a pessoa não estiver vendo; title null: ela mandou parar
        default android.graphics.Bitmap story(String name, int small) throws IOException { return null; }      // um desenho da história, baixado se preciso; small: quantas vezes menor
        default android.graphics.Bitmap picture(File f, long at, int bytes) { return null; }      // a capa que está dentro do arquivo
    }

    private static final float[] SPEED = {1, 1.25f, 1.5f};
    static final String[] SPEED_NAME = {"1.0x", "1.25x", "1.5x"};
    // Controle: L2, L1, R1, R2, X, Quadrado (0 a 5), a mesma ordem do PS1
    private static final int[][] PAD = {{1, 2}, {0, 1, 2}, {0, 1, 2, 3}, {0, 1, 2, 3, 4}, {0, 1, 2, 3, 4, 5}};

    final Art a;
    final Yard yard;
    final Board board;
    final Entrance enter;
    private long endAt, endedAt;                            // a cortina fechando no fim, e quando ela fechou
    private double endNow;
    private boolean sampleOn;                               // a prévia começa sozinha (#184)
    private Gesto.Watch gestos;                             // quem percebe os gestos que valeram, para o som deles
    private boolean calm, wide, cry, gestures;                        // cry: gritos no erro; menos movimento; a música se abre no fogo azul
    int cam = 1;                                            // a câmera do quintal: Lens.CAMS
    final Library lib;
    final Sound snd;
    final Host host;
    private float vw = 640; float sw = 640, sh = 360;            // vw: largura da folha de agora; sw e sh: a tela inteira, em pé quando sh é maior
    float zoom = 1, lift;                                   // tela em pé: tamanho das folhas e quanto elas descem, para ficar no meio
    private boolean onPins;                                 // tocar nos pinos também com a tela deitada
    private boolean placed, upright;                        // a tela já foi medida; e já ficou em pé, como a pessoa quis (hold)
    boolean tall() { return sh > sw; }
    private boolean pins() { return tall() || drills.pins() || onPins && screen != Screen.ARRANGE && !usePad && (!byHand || screen == Screen.DRILL); }
    /** Mede a esteira para n pistas. */
    private void fit(int n) { board.pins = pins(); board.kind = num(Arrange.KEY, 0, 2); board.spots = host.load(Arrange.KEY + "/" + n, ""); board.size(sw, sh, n); if (screen != Screen.TRAIN && screen != Screen.ARRANGE && rules != null && rules.kit) board.drums(); }
    volatile Screen screen = Screen.MENU;
    volatile Rules rules;
    volatile Library.Chart chart;
    Library.Song song;
    private int diff, lanes, speed, offset, pausedAt, beatAt;
    String tab = "";                                        // a aba da escolha da música: vazia, todas; "minhas", todas as da pessoa
    boolean auto;
    private volatile float progress;
    private volatile String error;
    private volatile int job;                               // carga atual; mudar o número cancela a anterior
    private volatile Runnable ready;
    private boolean record, usePad;
    private long was;                                       // o recorde de antes desta partida

    private final Phrases words;
    String headline = "";                                   // frase da pausa ou do resultado

    // On-line
    private final Online wan;                               // o servidor da internet (ou null)
    Online net;                                             // a conexão em uso: wan ou a sala da Wi-Fi
    private boolean lan;
    private volatile LanHost lanHost;
    private volatile Lan.Finder finder;
    final Talk talk;                                        // voz e ligação direta, na internet e na Wi-Fi
    final Stands stands;                                    // plateia: assistir, e quem assiste
    final MemeScreen memes;                                 // memes do MyInstants, na sala e na partida
    final Block block;                                      // as músicas da sala, e as que vêm de lá
    private int matchOff;                                   // com outra gravação: quanto a daqui está deslocada
    private Sync.Ghost ghost;
    private Sync.Chase pace;
    private long matchSeen;
    private long sentN, directAt;
    private double serverAt;                                // hora combinada da largada, no relógio do servidor
    double slip;                                            // quanto a música daqui fugiu dela
    private int talkId = -1;                                // dedo no botão de falar
    JSONObject room;                                        // sala atual
    private JSONObject over;                                // resultado da partida em rede
    private boolean match;
    private int mDiff, mLanes;
    private String mMode, name, nick, notice = "";
    String place = "";
    String pic;
    private long startAt, sentAt, quitAt;                   // startAt: hora combinada da largada, no relógio dos quadros

    // Entrada: chega de outra thread
    private final Map<Integer, float[]> fingers = new HashMap<>();
    private final List<float[]> taps = new ArrayList<>();
    private final List<Key> keys = new ArrayList<>();
    private final List<double[]> edges = new ArrayList<>();             // instante na música, apertos novos, pistas seguradas, arrastos (Thumbs)
    private final Map<Integer, java.util.ArrayDeque<float[]>> paths = new HashMap<>();      // por onde cada dedo passou, com a hora
    private final int[] lastFinger = {-1, -1};
    private final Map<Integer, Thumbs.Curl> curls = new HashMap<>();   // a volta de cada dedo (luas)
    private synchronized double curl(int side) { Thumbs.Curl c = fingers.containsKey(lastFinger[side]) ? curls.get(lastFinger[side]) : null; return c == null ? 0 : c.turned(); }
    private final List<float[]> sticks = new ArrayList<>(); // manches: qual, x e y, na ordem em que chegaram
    private boolean sticky;                                 // o controle em uso tem manche (Moons)
    private int moonTold;                                   // de que luas já disse, nesta música, como se faz
    private static final float[][][] HOWL = {{}, {}, {}, {}, {{0.8f, 0.34f}, {1.06f, 0.2f}}};      // o lobo só uiva no fogo roxo (decisão do dono): dois, um mais grosso
    private static final String[] SPEECH = {"", "taca-saci", "taca-et", "", "taca-lobisomem"};      // o "taca o pau" na voz e com o barulho daquele fogo (tools/gritos.py)
    private static final float[] LOUDER = {0, 0.75f, 0.85f, 0, 0.9f};
    private double taught = -1e9;                           // quando ensinou outro gesto, que o aviso da lua não atropela
    private static final String[] HOW = {"Segure e arraste até o anel!", "Segure uma e bata na outra!", "Solte na barra e segure a outra!"};      // slide, hammer-on e pull-off: como se faz, uma vez por visita
    private final boolean[] howTold = new boolean[3];
    private int padHeld, colorHeld, prevHeld;               // colorHeld: guitarra e MIDI, pela cor da pista
    final Pads.Out colors = new Pads.Out() {
        public void color(int c, boolean down) { Game.this.color(c, down); }
        public void key(Key k) { Game.this.key(k); }
        public boolean playing() { return onBoard() || editor.rec.on; }
        public boolean trying() { return screen == Screen.PADS; }
        public void clear() { synchronized (Game.this) { padHeld = colorHeld = 0; } }
    };
    final Pads pads;                                        // guitarrinhas: um mapa por aparelho
    final Midi midi;
    private final PadScreen padScreen;
    private float dragX, dragY;
    private boolean dragged;

    static final class Button { float x, y, w, h; Runnable go; String text, kind; }      // kind: o som dele (Clicks), se não for o de entrar
    final List<Button> buttons = new ArrayList<>();
    /** Lugar de cada botão da tela de agora, para o teste conferir que cabem nela. */
    List<float[]> places() { List<float[]> l = new ArrayList<>(); for (Button b : buttons) l.add(new float[] {b.x, b.y, b.w, b.h}); return l; }
    final Arrange arrange;                                  // onde ficam os botões da tela (#157)
    final DrillScreen drills;                               // o treino dos gestos (#148)
    final CausoScreen story;                                // cenas da carreira (#168)
    final Intro intro;                                      // a primeira vez, e as dicas
    final Tips tips;
    final CampanhaScreen campanha;                          // a campanha com as músicas da pessoa (#167)
    private boolean tour, fromTour;                         // a partida de agora, ou a próxima, é da campanha; o estúdio foi aberto de lá
    private Library.Song ahead;                             // no fim, a que Tocar a próxima toca; null: não há
    private boolean led;                                    // e seguir para ela é o principal: acabou de vencer uma da campanha
    final CupScreen cups;                                   // torneios (null sem servidor)
    final RodaScreen roda;                                 // a conversa no Quintal (null sem servidor)
    final PalsScreen pals;                                 // quem joga pela internet (null sem servidor)
    final PapoScreen papos;                                 // chat da sala
    final DecorScreen decor;                                // enfeitar pedais e amplificadores
    final ButtonsScreen skins;                              // meus botões
    final RigScreen rack;                                   // a pedaleira
    final BellScreen bells;                                 // avisos com o jogo fechado
    final LifeScreen person;                                // resumo da partida e página da pessoa
    /** O nome na tela; só vai para fora depois que a pessoa entra numa sala (name). */
    String who() { return name.isEmpty() ? nick : name; }
    void rename(String s) {
        s = Names.clean(s);
        if (s.length() < 2) return;
        host.save("nick", nick = s);
        if (!name.isEmpty()) host.save("name", name = s);
    }
    final HandScreen hands;                                 // tocar com gestos: ligar, experimentar e acertar (#278)
    final EyeScreen eye;                                    // os perfis da câmera dos gestos (#242)
    final Quadro quadro;                                    // e o quadrinho com a mão
    final TunerScreen tuner;                                // afinar a voz, em teste (#76); null: sem microfone
    final Folk folk;                                        // a turma no menu, quando se toca nela
    boolean calm() { return calm; }
    boolean onPins() { return onPins; }
    final RecordsScreen records;                            // marcas de cada música, minhas e da turma, e o ranking
    private boolean heard;                                  // tocou uma música própria com acordes nesta visita
    final Feel feel;                                        // jogar sem ouvir
    final Tilt tilt = new Tilt();                           // sacudir quebra a garrafa; inclinar, manche ou setas ondulam a nota longa
    final Cue cue;
    private boolean moving;                                 // o acelerômetro está ligado
    final Hand hand;                                        // tocar com gestos na frente da câmera
    private boolean byHand;                                 // a partida de agora, ou a próxima, é com a mão
    final SingScreen canto;                                 // cantar no microfone; null: sem microfone
    private boolean trying;                                 // na sala, conferindo o microfone de quem vai cantar
    private int late;                                       // ms que a música daqui vai atrás da combinada, para a voz de quem canta chegar na hora
    private boolean singing;                                // a partida de agora, ou a próxima, é na voz
    boolean singing() { return singing; }
    long starts() { return Math.round(serverAt); }          // hora do servidor em que a música daqui começa
    private boolean resuming;                               // esperando a câmera para voltar da pausa
    private long loadAt;
    int focus = -1;
    private String focusLabel = "";
    private boolean moved;

    Game(Art a, Library lib, Sound snd, Host host, String server, Phrases words) {
        this.words = words;
        wan = net = server == null || server.isEmpty() ? null : new Online(server);
        talk = new Talk(host, m -> { Online o = net; if (o != null) o.send(m); });
        name = host.load("name", "");
        String[] first = a.names.draw("");                  // na primeira vez já vêm sorteados; o nome só vale depois de entrar numa sala
        nick = name.isEmpty() ? host.load("nick", first[0]) : name;
        host.save("nick", nick);
        pic = host.load("pic", "");
        if (pic.isEmpty()) host.save("pic", pic = first[1]);
        if (wan != null && !name.isEmpty()) wan.connect();  // já deixa o servidor acordado para o ranking
        studio = new Studio(lib.files.studio());
        studio.by = Tags.ORDERS[Math.max(0, java.util.Arrays.asList(Tags.ORDERS).indexOf(host.load("ordem", Tags.ORDERS[0])))];
        this.a = a; this.lib = lib; this.snd = snd; this.host = host;
        queue = new Queue(this);
        talk.files = block = new Block(lib.files.cache(), studio, lib, talk, m -> { Online o = net; if (o != null) o.send(m); });
        block.saved = this::changed;
        yard = new Yard();
        board = new Board(a);
        enter = new Entrance(a, board.hud);
        feel = new Feel((ms, force) -> { if (!singing) host.buzz(ms, force); });       // cantando, o tremor entraria no microfone
        cue = new Cue(a);
        pads = new Pads(host, colors); midi = new Midi(host, colors);
        padScreen = new PadScreen(this, a, host.midi());
        disc = new DiscScreen(this, host.place());
        space = new CleanScreen(this, a);
        erros = new FallScreen(this, a);
        arrange = new Arrange(this, a);
        records = new RecordsScreen(this, a);
        Mic mic = host.mic();
        tuner = mic == null ? null : new TunerScreen(this, a, mic);
        hands = new HandScreen(this, a); eye = new EyeScreen(this, a); quadro = new Quadro(a);
        canto = mic == null ? null : new SingScreen(this, a, mic);
        stands = new Stands(this, a);
        memes = new MemeScreen(this, a, host.memes());
        hand = new Hand(host, () -> key(Key.STAR));
        panel = new OptionsScreen(this, a);
        home = new Home(this, a); steps = new Steps(this, a); shelf = new Mine(this, a);
        settings();
        offset = Math.max(-150, Math.min(300, Integer.parseInt(host.load("offset", "0"))));
        choices();
        song = lib.songs.isEmpty() ? null : lib.songs.get(0);
        up = new Update(host.version());
        upAuto = host.load("update", "1").equals("1");
        if (upAuto && Update.parse(up.here) != null) later(() -> up.check(false));
        JSONObject texts;
        try { texts = new JSONObject(Library.text(lib.files.asset("apresenta.json"))); } catch (IOException | JSONException e) { throw new IllegalStateException(e); }
        try { person = new LifeScreen(this, a, new Prize.Table(Library.text(lib.files.asset("vida.json")))); } catch (IOException | JSONException e) { throw new IllegalStateException(e); }
        try { folk = new Folk(this, a, new JSONObject(Library.text(lib.files.asset("quintal.json")))); } catch (IOException | JSONException e) { throw new IllegalStateException(e); }
        cups = wan == null ? null : new CupScreen(this, a, wan);
        try { rack = new RigScreen(this, a, new Pedal.Table(Library.text(lib.files.asset("pedais.json")))); } catch (IOException | JSONException e) { throw new IllegalStateException(e); }
        try { skins = new ButtonsScreen(this, a, new Oficina.Table(Library.text(lib.files.asset("oficina.json")))); } catch (IOException | JSONException e) { throw new IllegalStateException(e); }
        board.skins = skins;
        decor = new DecorScreen(this, a, rack.table);
        bells = new BellScreen(this, a);
        bells.plan();
        papos = new PapoScreen(this, a);
        pals = wan == null ? null : new PalsScreen(this, a, wan);
        roda = wan == null ? null : new RodaScreen(this, a, wan);
        intro = new Intro(this, a, texts);
        campanha = new CampanhaScreen(this, a);
        try { drills = new DrillScreen(this, a, new JSONObject(Library.text(lib.files.asset("treino.json")))); } catch (IOException | JSONException e) { throw new IllegalStateException(e); }
        try { story = new CausoScreen(this, a, new JSONObject(Library.text(lib.files.asset("causo.json"))), new JSONObject(Library.text(lib.files.asset("causo-bonecos.json")))); } catch (IOException | JSONException e) { throw new IllegalStateException(e); }
        lobby = new Lobby(this, a); tips = new Tips(this, a, texts);
        if (host.load("intro", "").isEmpty()) { if (plays()) seen(); else intro.start(); }
        if (screen == Screen.MENU) snd.ambience(true);      // abrir o jogo já é estar no menu
        File vault = host.vault();
        if (vault != null && wan != null && Cloud.safe(server)) cloudScreen = new CloudScreen(this, a, cloud = new Cloud(host, server, vault, progress()));
    }
    private void settings() {
        List<String> off = java.util.Arrays.asList("silent", "calm", "pins", "up", "take");       // desligadas de fábrica
        for (int i = 0; i < OPTIONS.length; i++) opt(i, host.load(OPTIONS[i][0], off.contains(OPTIONS[i][0]) ? "0" : "1").equals("1"));
        tilt.sense = num("shake", Tilt.NORMAL, SHAKE.length - 1);
        arrows = num("arrow", 1, 1) > 0; pulls = num("pulls", 0, 1) > 0;
        tilt.lithe = num("lean", Tilt.LOOSE, SLACK.length - 1);
        diff = num("diff", 1, 3); lanes = Math.max(2, num("lanes", 4, 6)); speed = num("speed", 0, 2);
        view = num("rival", Rival.COMPACT, Rival.OFF);
        yard.place = num("place", 0, Yard.PLACES.length - 1);
        snd.theme(theme = num("theme", 2, LOUD.length - 1));
        clicks.level = num("clicks", 2, Clicks.LEVELS.length - 1);
        cam = num("cam", 1, Lens.CAMS.length - 1);
        kitOn = num("kit", 1, 1) > 0;
    }

    /* ---------------------------------------------- meu progresso */

    Cloud cloud;                                            // conta sem senha; null: sem servidor
    private CloudScreen cloudScreen;
    private boolean ended;                                  // acabou uma música: o progresso vai já
    private Cloud.Data progress() {
        return new Cloud.Data() {
            public JSONObject best() throws JSONException {
                JSONObject all = new JSONObject();
                for (Library.Song s : lib.songs) if (shared(s)) for (String m : maps(s)) for (int d = 0; d < 4; d++) for (int n : Rules.LANES) {
                    String k = m + "/" + d + "/" + n, now = host.load("best2/" + k, ""), old = host.load("best/" + k, "");
                    if (now.isEmpty() && old.isEmpty()) continue;
                    String[] x = (now.isEmpty() ? "0 0" : now).split(" "), y = (old.isEmpty() ? "0 0" : old).split(" ");
                    all.put(k, new JSONArray().put(Long.parseLong(x[0])).put(Math.max(Integer.parseInt(x[1]), Integer.parseInt(y[1]))).put(0));
                }
                return all;
            }
            public int story() { return story.step(); }
            public void apply(JSONObject pack) {
                JSONObject all = pack.optJSONObject("best");
                if (all != null) for (Library.Song s : lib.songs) if (shared(s)) for (String m : maps(s)) for (int d = 0; d < 4; d++) for (int n : Rules.LANES) {
                    String k = m + "/" + d + "/" + n;
                    JSONArray b = all.optJSONArray(k);
                    if (b == null) continue;
                    String at = (b.optLong(0) > 0 ? "best2/" : "best/") + k;
                    String[] was = host.load(at, "0 0").split(" ");
                    if (b.optLong(0) > Long.parseLong(was[0]) || b.optInt(1) > Integer.parseInt(was[1])) host.save(at, Math.max(b.optLong(0), Long.parseLong(was[0])) + " " + Math.max(b.optInt(1), Integer.parseInt(was[1])));
                }
                if (pack.optJSONObject("car") != null) story.join(pack.optJSONObject("car").optInt("causo"));
                JSONObject got = pack.optJSONObject("got");
                person.join(got);
                if (got != null) { List<String> ids = new ArrayList<>(); for (java.util.Iterator<String> i = got.keys(); i.hasNext(); ) ids.add(i.next()); skins.join(ids); }
                campanha.join(pack.optJSONObject("car"));
                settings();
                talk.reload();
                if (!host.load("name", "").isEmpty()) name = nick = host.load("name", "");
                pic = host.load("pic", pic);
            }
        };
    }
    /** Do jogo, ou da pessoa com número sorteado. Pasta de músicas no aparelho tem o título no nome: não vai. */
    private static boolean shared(Library.Song s) { return s.root == null || s.id.startsWith("meu-"); }
    /** Os mapas de que há recorde: na música da casa, um para cada instrumento. */
    private List<String> maps(Library.Song s) {
        if (lib.mine(s)) return java.util.Collections.singletonList(s.map());
        List<String> l = new ArrayList<>();
        for (String k : s.parts.keySet()) l.add(s.copy().turn(k).map());
        return l;
    }
    /** Quem liga a conta ganha o nome que estava sorteado. */
    void baptize() {
        if (!name.isEmpty()) return;
        nick = Names.clean(nick);
        if (nick.length() < 2) nick = a.names.draw("")[0];
        host.save("name", name = nick);
        if (wan != null) wan.connect();
    }
    final FallScreen erros;                                 // registros de erro
    final CleanScreen space;                                // espaço e limpeza
    /** Por que não dá para apagar nada agora; vazio: dá. */
    String busy() {
        return match || room != null || lan ? "Saia da partida ou da sala para apagar." : studio.busy || parts.asking() || block.busy ? "Espere acabar o que está andando em Minhas músicas."
            : up.busy ? "Espere acabar a atualização." : cloud != null && cloud.asking ? "Espere a conta responder." : "";
    }
    /** As opções guardadas mudaram por fora das telas delas. */
    void settle() { settings(); hand.reload(); offset = num("offset", 0, 300); talk.reload(); memes.reload(); if (!onBoard()) fit(lanes); }
    void account() { before = Screen.MENU; cloudScreen.open(Screen.OPTIONS); }
    /** Quem já jogou: tem recorde, música própria ou nome. A apresentação não o interrompe. */
    private boolean plays() {
        if (!name.isEmpty() || !studio.list().isEmpty()) return true;
        for (Library.Song s : lib.songs) {
            if (s.root != null) return true;
            for (String m : maps(s)) for (int d = 0; d < 4; d++) for (int n : Rules.LANES) for (String k : new String[] {"best2/", "best/"}) if (!host.load(k + m + "/" + d + "/" + n, "").isEmpty()) return true;
        }
        return false;
    }
    private int num(String k, int def, int max) { return Math.max(0, Math.min(max, Integer.parseInt(host.load(k, "" + def)))); }

    void size(float w, float h) {
        boolean was = tall(), first = !placed;              // a primeira medida não é giro: a música pode ter começado antes dela
        placed = true; vw = sw = w; sh = h; yard.size(w, h);
        if (hold() && tall()) { first |= !upright; upright = true; }      // nem a chegada à posição pedida: há Android que abre deitado e só depois fica em pé
        fit(onDrill() ? 4 : match ? mLanes : lanes);
        if (was != tall() && !first) { synchronized (this) { fingers.clear(); taps.clear(); } if (!match && screen == Screen.PLAY) pause(); }      // virou no meio da música: ela espera; na sala, ninguém sai dela
    }
    /** O aparelho deve deixar a tela em pé? O editor de notas é comprido, e só abre deitado. */
    boolean hold() { return (upOn || drills.upright()) && screen != Screen.EDITOR && screen != Screen.WATCH && screen != Screen.YARD; }
    /** Quem pinta por baixo; null: ninguém, e a madeira sai pela tela mesmo. */
    void stage(Yard.Stage s) { yard.stage = board.stage = s; }
    double yardCost() { return yard.cost(); }

    /* ---------------------------------------------- apresentação: o que Intro e Tips pedem */

    boolean onBoard() { return screen == Screen.PLAY || onDrill(); }
    /** Uma aula na esteira: a da primeira vez ou a de um gesto. */
    private boolean onDrill() { return screen == Screen.TRAIN || screen == Screen.DRILL; }
    boolean padInUse() { return usePad; }
    boolean taught() { return pads.last != null && pads.last.map != null; }        // guitarra: as cores já estão nela, sem L1 nem R1
    void seen() { host.save("intro", "1"); }
    void first() { focus = 0; }
    void only() { buttons.clear(); }
    String level() { return lib.difficulties[diff]; }
    void toMenu() { menu(); }
    boolean onLan() { return lan; }
    int hard() { return diff; }
    int wide() { return lanes; }
    void toCloud() { if (cloudScreen != null) cloudScreen.open(screen); }
    void offLan() { if (lan) { closeLan(); if (screen == Screen.CUP) cups.open(); } }
    void quiet() { notice = ""; }
    String nick() { return nick; }
    /** As músicas do jogo, sem as da pessoa. */
    List<Library.Song> ours() { List<Library.Song> l = new ArrayList<>(); for (Library.Song s : lib.songs) if (s.root == null) l.add(s); return l; }
    String title(String id) { for (Library.Song s : ours()) if (s.id.equals(id)) return s.title; return "Música nova"; }
    void toCups() { closeLan(); notice = cups.week == null ? "Chamando o servidor... Se ele estava dormindo, leva até um minuto." : ""; cups.open(); }
    Library.Song song(String id) { for (Library.Song s : lib.songs) if (s.id.equals(id)) return s; return null; }
    int diffNow() { return diff; }
    int lanesNow() { return lanes; }
    /** O desafio do dia, na dificuldade dele. */
    void play(Notice.Dare d) { if (stale) reload(); Library.Song s = song(d.id); if (s == null) return; song = s; diff = d.diff; begin(); }
    void toSongs() { menu(); if (stale) reload(); songs(); }
    /** Entra e sai do treino. */
    void train(boolean on) { fit(on ? 4 : lanes); if (!on) return; board.reset(); board.lyrics = java.util.Collections.<Lyrics.Line>emptyList(); trainAt = frameT; clearInput(); }
    Rules.Events lessonEvents() {
        return new Rules.Events() {
            public void hit() { if (feel.on) host.buzz(24, 0.5f); }
            public void miss() { }
            public void star() { }
            public void say(String s) { }
            public void phrase(String kind) { }
            public void cast(String power) { }
        };
    }
    private void drawDrill(long t) {
        List<double[]> es; List<float[]> tap;
        boolean star = false, stop = false, long_ = false;
        int h;
        synchronized (this) {
            h = held();
            es = new ArrayList<>(edges); tap = new ArrayList<>(taps);
            edges.clear(); taps.clear(); sticks.clear();
            for (Key k : keys) { star |= k == Key.STAR || k == Key.UP; stop |= k == Key.START || k == Key.BACK; }
            keys.clear();
        }
        double dt = Math.max(0, t - trainAt);
        trainAt = t;
        buttons.clear(); now = t;
        if (stop) { drills.back(); return; }
        for (Rules.Note n : rules.hold) long_ |= n != null;
        double lean = tilt.step(t, long_, false);
        star |= tilt.take();
        yard.beat = t / 500.0; yard.mult = 2; yard.scared = yard.solo = yard.sing = yard.lead = yard.menu = yard.fail = false; yard.starOn = rules.spOn; yard.lamp = 0; if (board.moons != null) yard.fire = board.moons.fire;
        yard.draw(t);
        drills.frame(dt, es, h, lean, star, curl(0), curl(1), t);
        for (float[] p : tap) { Button b = at(p[0], p[1]); if (b != null) { b.go.run(); return; } }
    }
    /** Entra e sai de uma lição. */
    void drill(boolean on) { fit(on ? 4 : lanes); board.reset(); board.lyrics = java.util.Collections.<Lyrics.Line>emptyList(); trainAt = frameT; if (on) rules = drills.d.play; clearInput(); }
    /** Volta do treino para onde se estava: o menu, a pausa ou o resultado. */
    void back(Screen from) { if (from == Screen.MENU) { menu(); return; } fit(lanes); if (from == Screen.PAUSE) showLyrics(); go(from); }
    /** Entra na tela que arruma os botões, ou só refaz o desenho deles; ou sai dela, de volta a Opções. */
    void arranging(boolean on) {
        boolean move = on != (screen == Screen.ARRANGE);
        if (move) { board.reset(); board.lyrics = java.util.Collections.<Lyrics.Line>emptyList(); go(on ? Screen.ARRANGE : Screen.OPTIONS); }
        fit(lanes);
        if (move && !on && before == Screen.PAUSE) showLyrics();
    }
    /** As mesmas chaves das Opções, pelo nome em que se guardam; "shake" tem níveis, e ligar é o normal. */
    private int option(String key) { for (int i = 0; i < OPTIONS.length; i++) if (OPTIONS[i][0].equals(key)) return i; return -1; }
    boolean has(String key) { return key.equals("shake") || key.equals("arrow") || option(key) >= 0; }
    boolean isOn(String key) { return key.equals("shake") ? tilt.sense != Tilt.OFF : key.equals("arrow") ? arrows : !has(key) || opt(option(key)); }
    void turn(String key, boolean on) {
        if (key.equals("shake")) { set("shake", tilt.sense = on ? Tilt.NORMAL : Tilt.OFF); return; }
        if (key.equals("arrow")) { set("arrow", (arrows = on) ? 1 : 0); return; }
        opt(option(key), on); host.save(key, on ? "1" : "0");
        if (key.equals("pins")) fit(lanes);
    }
    /** Pinça ou Libras: abre a tela da câmera, que já ensina. */
    void byCamera(boolean signs) { hand.use(signs ? "libras" : Hand.PINCH); aimHand(); }
    void house() { for (Library.Song s : lib.songs) if (s.root == null) { first(s); return; } }
    void own(Studio.Item x) { if (stale) reload(); for (Library.Song s : lib.songs) if (s.id.equals(x.id)) { first(s); return; } }
    private void first(Library.Song s) {
        song = s; tab = "";
        for (int d = 0; s.notes[diff] == 0 && d < 4; d++) if (s.notes[d] > 0) diff = d;
        set("diff", diff);
        intro.begun();
        begin();
    }
    private long trainAt;
    private void drawTrain(long t) {
        Intro.Lesson l = intro.lesson;
        List<double[]> es;
        boolean stop = false;
        int h;
        String mode = usePad ? "pad" : "touch";
        synchronized (this) {
            h = held();
            es = new ArrayList<>(edges);
            edges.clear();
            for (Key k : keys) stop |= k == Key.START || k == Key.BACK;
            keys.clear(); taps.clear();
        }
        if (stop) { intro.skip(); return; }
        if (!es.isEmpty() && !mode.equals(l.mode)) l.turn(mode);      // veio de outro lugar: os nomes mudam, e só o dedo arrasta
        l.now += Math.min(50, Math.max(0, t - trainAt));   // voltar de outra janela não pula nota
        trainAt = t;
        rules = l.rules;
        for (double[] e : es) { l.tried |= e[1] != 0; advance(Math.min(e[0], l.now), (int) e[2], (int) e[1], (int) e[3]); }
        advance(l.now, h, 0, 0);
        yard.beat = l.now / 500; yard.mult = 2; yard.starOn = yard.scared = yard.solo = yard.sing = yard.lead = yard.menu = yard.fail = false; yard.lamp = 0;
        yard.draw(t);
        board.draw(rules, l.chart, l.now, 1);
        if (!usePad) board.controls(rules, l.now, true);
        buttons.clear();
        now = t;
        intro.lesson(sw, board.pads);
        intro.judged();
    }

    /* ---------------------------------------------- entrada */

    /** Alguma destas pistas está com a nota longa segurada: o dedo que arrastou fica nela, onde quer que tenha parado. */
    private boolean holding(int mask) {
        for (int l = 0; l < rules.lanes; l++) if ((mask >> l & 1) != 0 && rules.hold[l] != null) return true;
        return false;
    }
    synchronized void touch(int id, float x, float y, int kind) {      // 0 encosta, 1 arrasta, 2 solta, 3 cancela tudo
        if (screen == Screen.EDITOR && editor.touch(id, x, y, kind)) { usePad = false; focus = 0; return; }
        if (screen == Screen.ARRANGE && arrange.touch(id, x, y, kind)) { usePad = false; focus = -1; return; }
        if (kind != 1) finger = null;
        if (kind == 3) { steps.let(); fingers.clear(); if (talkId >= 0) speak(false); talkId = -1; return; }
        usePad = sticky = false;
        focus = -1;
        if (kind == 0 && screen == Screen.HANDS) hands.tap(x, y);
        if (kind == 0 && screen == Screen.PLAY && match && papos.touch(x, y)) return;       // a lista de frases, aberta, fica por cima de tudo
        if (kind == 0 && screen == Screen.PLAY && memes.tap(x, y)) return;      // antes da voz: a listinha aberta fica por cima dela
        if (kind == 0 && screen == Screen.PLAY && board.talk != null && Math.hypot(x - board.talkX(), y - board.talkY()) < 26) { talkId = id; talk.finger(true, frameT); return; }
        if (kind == 0 && screen == Screen.PLAY && board.talk != null && Math.hypot(x - board.talkX(), y - board.maskY()) < 23) { talk.next(); return; }
        if (kind == 0 && match && screen == Screen.PLAY && stands.tap(x, y, frameT)) return;
        if (kind == 0 && screen == Screen.PLAY && plate(x, y)) { flip = true; return; }
        if (id == talkId) { if (kind == 2) { talkId = -1; talk.finger(false, frameT); } return; }
        if (screen == Screen.TRAIN && kind == 0 && x > sw - 124 && y < 60) { keys.add(Key.START); return; }
        if (screen == Screen.DRILL && kind == 0 && drills.star() && Math.abs(x - sw + Hud.PAUSE_X) < 27 && Math.abs(y - Hud.PAUSE_Y) < 27) { keys.add(Key.START); return; }
        if (screen == Screen.DRILL && kind == 0 && drills.bar(x, y)) { taps.add(new float[] {x, y}); return; }
        if (onBoard()) {
            if (kind == 2) { if (fingers.remove(id) != null) edge(0); return; }
            int m = (byHand || singing) && screen == Screen.PLAY ? 0 : board.touch(x, y);      // com a mão ou cantando, a tela só solta o Star Power e pausa
            float[] old = fingers.get(id);
            if (kind == 0) {
                if (screen == Screen.PLAY && (Math.abs(x - sw + Hud.PAUSE_X) < 27 && Math.abs(y - Hud.PAUSE_Y) < 27 || enter.canSkip())) { taps.add(new float[] {x, y}); return; }
                if ((screen == Screen.PLAY || drills.star()) && board.dale(x, y) && board.hud.ready(rules)) { keys.add(Key.STAR); return; }
                if (m == 0) { if (y > 50 && (!board.pins || board.high(y))) keys.add(Key.STAR); return; }
            } else if (old == null || old.length < 4) return;       // o dedo já estava na tela quando a partida abriu (#283): só vale depois de soltar
            else {

                java.util.ArrayDeque<float[]> way = paths.get(id);
                float t = (float) pos();
                way.add(new float[] {x, y, t});
                while (second(way)[2] < t - Thumbs.HOLD) way.poll();      // descansar o dedo e escorregar devagar não é arrastar
                int side = Thumbs.side(Integer.numberOfTrailingZeros((int) old[0]), nowLanes());
                int s = lastFinger[side] == id ? Thumbs.swipe(side, x - way.peek()[0], y - way.peek()[1], x < 8 || x > sw - 8, y > sh - 8) : 0;
                if (s != 0) { while (way.size() > 1) way.poll(); edge(0, s); old[3] = 1; }
                Rules.Note arrow = rules.armed;             // o desenho pode acabar com ela no meio desta conta
                if (arrow != null && arrow.moon > 0 && (arrow.mask & (int) old[0]) != 0) old[3] = 2;      // na volta da lua o dedo não troca de botão até soltar
                Thumbs.Curl c = curls.get(id);
                if (lastFinger[side] == id && c != null) { int was = c.did(); c.add(x, y); int did = c.did() & ~was; if (did != 0) edge(0, Thumbs.spin(side, did)); }
                Rules.Note g = rules.glide;
                if (g != null && (g.from.mask & (int) old[0]) != 0) {      // slide: o dedo muda de botão sem apertar de novo, e fica nele até soltar; na ligada, não sai de onde está
                    int to = g.tie == 0 ? Thumbs.goal(g, Integer.numberOfTrailingZeros((int) old[0])) : -1;
                    if (to >= 0 && (m >> to & 1) != 0) { old[0] = 1 << to; old[3] = 2; edge(0, 1 << to + 12); }
                    return;
                }
                if (board.pins || m == 0 || rules.dragging() || old[3] == 2 || old[3] != 0 && holding((int) old[0])) return;     // na nota de arrastar, passar por cima de outro botão não é apertar
            }
            if (old != null && (int) old[0] == m) return;
            fingers.put(id, new float[] {m, x, y, 0});
            java.util.ArrayDeque<float[]> way = new java.util.ArrayDeque<>();
            way.add(new float[] {x, y, (float) pos()});
            paths.put(id, way);
            curls.put(id, new Thumbs.Curl(x, y));
            lastFinger[Thumbs.side(Integer.numberOfTrailingZeros(m), nowLanes())] = id;        // só o último dedo de cada lado arrasta
            edge(m & ~(old == null ? 0 : (int) old[0]));     // escorregar para outro botão também conta
            return;
        }
        x /= zoom; y = y / zoom - lift;
        if (screen == Screen.PEDALS && rack.touch(id, x, y, kind)) return;
        if (screen == Screen.DECOR && decor.touch(id, x, y, kind)) return;
        if (kind == 0) { finger = new float[] {x, y}; dragX = x; dragY = y; dragged = false; fingers.put(id, new float[] {0}); if (screen == Screen.SONGS) steps.press(x, y); }
        else if (!fingers.containsKey(id)) return;
        else if (kind == 1) {
            if (screen == Screen.SONGS && steps.pull(x)) return;
            if (Math.abs(y - dragY) > 8 || screen == Screen.SONGS && Math.abs(x - dragX) > 8) { dragged = true; finger = null; }
            if (dragged && screen == Screen.STUDIO && shelf.plain()) { shelf.drag(y - dragY); dragY = y; }
            if (dragged && screen == Screen.PALS) { pals.log.scroll += y - dragY; dragY = y; }
            if (dragged && screen == Screen.PAPO) { papos.drag(y - dragY); dragY = y; }
            if (dragged && screen == Screen.SONGS) { steps.drag(x - dragX, y - dragY); dragX = x; dragY = y; }
            if (dragged && screen == Screen.CAMPAIGN) { campanha.drag(y - dragY); dragY = y; }
        } else { fingers.remove(id); if (screen == Screen.SONGS && steps.drop()) return; if (!dragged) taps.add(new float[] {x, y}); }
    }

    private static float[] second(java.util.ArrayDeque<float[]> way) {
        java.util.Iterator<float[]> i = way.iterator();
        i.next();
        return i.next();
    }
    synchronized void pad(int button, boolean down) {
        int bit = 1 << button, old = padHeld;
        padHeld = down ? padHeld | bit : padHeld & ~bit;
        if (down) usePad = true;
        if (screen == Screen.EDITOR && !editor.rec.on && down) editor.press(button);
        for (int l = 0; screen == Screen.EDITOR && l < lanes; l++) if (PAD[Board.idx(lanes)][l] == button) editor.rec.press(l, down);
        if (onBoard() && padHeld != old) {
            int n = nowLanes(), m = 0;
            int[] map = padMap(n);
            for (int l = 0; l < n; l++) if (map[l] == button) m |= 1 << l;
            edge(down ? m : 0);
        }
    }
    /** Um controle com manche está em uso. */
    synchronized void stick() { sticky = usePad = true; }
    /** Onde está o manche k (0 esquerdo, 1 direito). */
    synchronized void stick(int k, float x, float y) {
        if (Math.hypot(x, y) > 0.6) stick();
        tilt.stick(k, x, y);
        if (screen == Screen.PLAY && sticks.size() < 400) sticks.add(new float[] {k, x, y});
    }
    /** Cor apertada: vale na pista daquela cor, em qualquer número de cordas. */
    private synchronized void color(int c, boolean down) {
        int old = colorHeld;
        colorHeld = down ? colorHeld | 1 << c : colorHeld & ~(1 << c);
        if (down) { usePad = true; sticky = false; }        // guitarra e MIDI não têm manche
        if (onBoard() && colorHeld != old) edge(down ? lanesOf(1 << c) : 0);
        if (screen == Screen.EDITOR) editor.rec.press(Integer.numberOfTrailingZeros(lanesOf(1 << c)), down);
    }
    private int lanesOf(int colors) {
        int m = 0, n = nowLanes();
        for (int l = 0; l < n; l++) if ((colors >> Board.PICK[Board.idx(n)][l] & 1) != 0) m |= 1 << l;
        return m;
    }
    synchronized boolean pressed(int c) { return (colorHeld >> c & 1) != 0; }
    /** Falar pelo teclado ou controle. */
    void speak(boolean down) { if (talk != null) talk.press(down); }
    synchronized void key(Key k) { keys.add(k); if (!onBoard()) usePad = true; }

    /** Guarda a hora do toque: num aparelho lento, a nota é julgada por ela, e não pelo quadro seguinte. */
    private void edge(int down) { edge(down, 0); }
    private void edge(int down, int swipes) { edges.add(new double[] {pos() - offset, down, held(), swipes}); }
    private void advance(double t, int h, int down, int swipes) {
        t = Math.max(t, rules.now);
        while (t - rules.now > 40) rules.step(rules.now + 40, prevHeld, 0);
        rules.step(t, h | down, down, swipes);
        prevHeld = h;
    }
    private synchronized void clearInput() { sticks.clear(); fingers.clear(); taps.clear(); keys.clear(); edges.clear(); prevHeld = held(); }
    private String mArrows = "cada", saidWay;               // setas combinadas na sala; o que a sala já ouviu daqui
    private double[][] aims = {{0, 0}, {0, 0}};             // onde está cada manche
    /** Com o que a pessoa toca agora; em "outro" (teclado, guitarra e MIDI) não há seta. */
    private String way() { return handed() ? "mao" : sticky ? "manche" : usePad ? "outro" : "toque"; }
    private String mHands = "cada";                         // no celular: livre, só os polegares ou a mão na câmera
    private boolean noHand, aiming;                         // nesta sala a câmera não abriu ou parou; está abrindo, antes do Pronto
    /** Na sala, esta pessoa toca com a mão? Em "mao", quem toca na tela; em "cada", quem já escolheu assim. */
    void noHand(boolean no) { noHand = no; }                // para os testes
    boolean byHand() { return byHand; }
    private boolean handed() {
        String how = match ? mHands : room == null ? "" : room.optString("hands");
        return hand.able && !noHand && !auto && (hand.on && (how.equals("cada") || how.equals("mao")) || how.equals("mao") && !sticky && !usePad);
    }
    /** O Pronto de quem toca com a mão: antes, a câmera. Se não abrir, diz por quê, e o próximo toque é com os polegares. */
    private void camera() {
        if (!aiming) return;
        if (room == null || match) { aiming = false; return; }
        if (hand.air != null) { aiming = false; net.send(Online.msg("ready", "on", true)); }
        else if (hand.why != null) { aiming = false; noHand = true; notice = hand.why + " Pronto começa sem os gestos."; hand.stop(); }
    }
    private void tellWay() {
        JSONArray p = room == null ? null : room.optJSONArray("players");
        String w = way();
        if (p == null || !room.has("arrows") || !room.optString("phase").equals("sala") || w.equals(p.optJSONObject(room.optInt("you")).optString("way")) || w.equals(saidWay)) return;
        saidWay = w;
        net.send(Online.msg("way", "way", w));
    }
    /** Letras de Libras; na sala, a mão é sempre a pinça. */
    private boolean signs() { return hand.signs && !match && room == null; }
    private boolean aimed;                                  // a tela dos gestos foi aberta pelo cartão do passo 2
    private boolean onArm() { return hand.arm && !match && room == null; }
    private String byWay() { return signs() ? "libras" : onArm() ? "braco" : Hand.PINCH; }      // na sala, a mão é sempre a pinça
    private int nowLanes() { return onDrill() ? 4 : set() ? mLanes : byHand && signs() ? Libras.KEYS.length : byHand && onArm() ? Math.min(4, lanes) : kit() ? Kit.LANES : lanes; }
    private int[] padMap(int n) { return !onDrill() && kit() ? Kit.PAD : PAD[Board.idx(n)]; }

    /* esteira de bateria (Kit): só para quem toca bateria sozinho */
    private boolean kitOn;
    private static boolean drums(Library.Song s) { return s != null && s.playing().equals("bateria"); }
    private boolean kit(Library.Song s) { return kitOn && drums(s) && !byHand && !singing && !hand.on && trial == null && !set(); }
    private boolean kit() { return kit(song); }
    /** As cordas da janela de ajustes: [valor, nome, "1" se é a de agora]; na bateria, também as peças. */
    List<String[]> laneChoices() {
        List<String[]> l = new ArrayList<>();
        int[] all = Rules.LANES.clone();
        java.util.Arrays.sort(all);
        for (int n : all) l.add(new String[] {"" + n, "" + n, !kit() && n == lanes ? "1" : ""});
        if (drums(song)) l.add(new String[] {"pecas", "Peças", kit() ? "1" : ""});
        return l;
    }
    void pickLanes(String v) {
        if (drums(song)) { kitOn = v.equals("pecas"); set("kit", kitOn ? 1 : 0); }
        if (!v.equals("pecas")) { set("lanes", lanes = Integer.parseInt(v)); fit(lanes); }
    }
    String[] speeds() { return SPEED_NAME; }
    int speed() { return speed; }
    void pickSpeed(int v) { set("speed", speed = v); }
    /** As notas da música para a partida de agora. */
    private Rules.Note[] notes(Library.Chart c, int d) throws JSONException { return kit() ? Kit.notes(c.notes, d) : c.notes(d, nowLanes()); }
    /** Posição na música; negativa enquanto a sala espera a largada. */
    private double pos() { return screen == Screen.TRAIN && intro.lesson != null ? intro.lesson.now + offset : screen == Screen.DRILL ? frameT : startAt != 0 ? frameT - startAt : snd.position(); }
    private int held() {
        int m = 0;
        for (float[] f : fingers.values()) m |= (int) f[0];
        int n = nowLanes();
        int[] map = padMap(n);
        for (int l = 0; l < n; l++) if ((padHeld >> map[l] & 1) != 0) m |= 1 << l;
        return m | lanesOf(colorHeld);
    }

    /* ---------------------------------------------- fluxo */

    @Override public void hit() { snd.duck(false); }
    @Override public void snap() { if (!singing) snd.fx("snap", 1, 0.7f); }
    @Override public void miss() { if (singing) return; missed(); feel.miss(rules.now); }
    /** O som do erro: a nota errada e, se a pessoa quer, o grito. */
    void missed() { snd.duck(true); snd.fx("miss", 0.9f + (float) Math.random() * 0.28f, cry ? 1 : 0); }
    @Override public void star() { snd.fx(board.moons != null && board.moons.fire == Moons.GREEN ? "roxo" : "azul", 1, 0.6f); }      // o vidro e o "taca o pau, doido!" por cima do uivo, num arquivo só (tools/gritos.py): a alma penada no azul e, com o verde aceso, o lobisomem do roxo
    @Override public void say(String s) { board.say(s, frameT); }
    @Override public void phrase(String kind) { say(words.pick(kind)); }
    String saying() { return board.saying(); }

    /** Abre uma música direto, sem o menu (teste e demonstração). */
    void open(String id, int diff, int lanes, int speed) {
        for (Library.Song s : lib.songs) if (s.id.equals(id)) song = s;
        this.diff = diff; this.lanes = lanes; this.speed = speed;
        begin();
    }

    private volatile boolean lost;                          // o que faltou foi a internet
    void begin() { begin(false); }
    /** voice: cantando, com as notas da melodia no lugar das do instrumento. */
    void begin(boolean voice) {
        if (song == null) return;
        singing = voice;
        final Library.Song s = song;
        final int me = ++job, d = set() ? mDiff : diff;
        if (s.notes[d] == 0 && !voice) return;              // dificuldade vazia: nada a tocar
        final boolean room = match;
        byHand = !voice && (match ? handed() && hand.air != null : hand.on && !auto && trial == null && attempt == null);
        if (byHand && !room && hand.green()) { aimHand(); return; }
        final int n = nowLanes();
        progress = 0; error = null; lost = false; ready = null; resuming = false; loadAt = frameT;
        screen = Screen.LOADING;
        if (byHand) hand.play(n, byWay());
        if (voice) canto.listen(auto);
        rack.use(s.part.isEmpty() ? "guitarra" : s.part);                                         // uma conquista de agora há pouco pode ter trazido um pedal
        snd.ambience(false);
        previa.turn(null, 0, 0, false);                      // nunca duas músicas ao mesmo tempo
        Thread t = new Thread(() -> {
            try {
                Library.Chart c = lib.chart(s);
                Rules.Note[] notes = voice ? Sing.sheet(c.melody, c.beats, c.bar) : notes(c, d);
                File f = lib.audio(s, v -> { if (me == job) progress = v; return me == job; });
                if (me != job) return;
                snd.load(s.bundled, f, s.silence, voice ? canto.voice(s) : trial == null ? s.lift : null);
                synchronized (this) { if (me == job) ready = () -> { chart = c; if (room) { pending = notes; net.send(Online.msg("loaded")); } else fresh(); }; }
            } catch (Exception e) {
                host.log("ERRO " + e);
                if (me == job) lost = s.bundled == null && s.root == null;
                if (me == job) error = lost ? "A música não chegou. Confira a internet e tente de novo." : "Esta música não abriu.";
            }
        }, "carga");
        t.setDaemon(true);
        t.start();
    }

    Rules.Note[] pending;

    /* A prévia da música escolhida (#184): Preview diz quando; Sound toca; daqui saem o arquivo, os acordes e a letra. */
    static final class Sample { int of, skip, lead; Chords chords = Chords.NONE; volatile List<Lyrics.Line> lyrics = new ArrayList<>(); }
    private volatile Sample sample;
    final Preview previa = new Preview(new Preview.Out() {
        @Override public void open(String id, int n) {
            final Library.Song s = song;
            Thread w = new Thread(() -> {
                try {
                    if (s == null || !s.id.equals(id)) throw new IOException("mudou");
                    Library.Chart c = lib.chart(s);
                    snd.peekOpen(n, s.bundled, lib.audio(s, v -> n == previa.turnOf));
                    Sample h = new Sample();
                    h.of = n; h.lead = s.lead; h.skip = s.lead - s.silence; h.chords = c.chords;
                    synchronized (previa) {                 // entre abrir e tocar a pessoa pode ter saído
                        if (n == previa.turnOf) sample = h;
                        if (!previa.opened(n, true)) { snd.peekClose(n); return; }
                    }
                    h.lyrics = c.lyrics != null ? c.lyrics : lyricsOn ? Lyrics.online(s, lib.files.cache(), s.lead) : h.lyrics;
                } catch (Exception e) { if (previa.opened(n, false)) host.log("PREVIA não abriu: " + e); }
            }, "previa");
            w.setDaemon(true);
            w.start();
        }
        private int skip() { Sample h = sample; return h == null ? 0 : h.skip; }
        @Override public void start(int ms) { snd.peekAt(ms + skip()); }
        @Override public void pause() { snd.peekPause(); }
        @Override public void close() { snd.peekClose(0); }
        @Override public int pos() { return snd.peekPos() - skip(); }
        @Override public void night(boolean on) { snd.hushNight(!on); }
    });
    /** A letra e os acordes de uma música, para ler inteiros, tenha a prévia tocado ou não. Quem abre a folha pediu a letra: vale também com ela desligada na partida. */
    Sample words(Library.Song s) throws Exception {
        if (far(s)) throw new IOException("ainda não baixada");
        Library.Chart c = lib.chart(s);
        Sample h = new Sample();
        h.lead = s.lead; h.chords = c.chords; h.lyrics = c.lyrics != null ? c.lyrics : Lyrics.online(s, lib.files.cache(), s.lead);
        return h;
    }
    Sample sample() { Sample h = sample; return h != null && h.of == previa.turnOf ? h : null; }
    private void hearing(double t) {
        if (screen == Screen.PLAY || screen == Screen.DRILL) clicks.take(t, true);      // tocando, nada: nem depois
        Library.Song s = screen == Screen.SONGS && !parts.open() && steps.chosen() ? song : null;
        if (s != null && far(s)) s = null;                  // a que ainda se baixa não toca antes
        previa.turn(s == null ? null : s.id, s == null ? 0 : s.length - s.lead, t, sampleOn && room == null);
        previa.step(t);
    }
    void hearing() { hearing(clock()); }

    /** Não segura a música: a letra entra quando chegar. */
    private void findLyrics() {
        final Library.Song s = song;
        final Library.Chart c = chart;
        if (c.lyrics != null || searching) return;
        searching = true;
        Thread t = new Thread(() -> {
            List<Lyrics.Line> l = Lyrics.online(s, lib.files.cache(), s.lead);
            c.lyrics = l;
            searching = false;
            if (chart == c) showLyrics();
            host.log("LETRA " + s.id + " " + l.size());
        }, "letra");
        t.setDaemon(true);
        t.start();
    }
    private volatile boolean searching;
    boolean lyricsOn;
    /** Na Cantoria a letra aparece mesmo desligada em Opções: é o que se canta. */
    private boolean worded() { return lyricsOn || free(); }
    /** Só letra e faixas, sem microfone nem placar. */
    private boolean free() { return singing && canto.free; }
    private void showLyrics() {
        Library.Chart c = chart;
        if (worded() && c != null && c.lyrics == null) findLyrics();
        board.words(worded() && c != null && c.lyrics != null ? c.lyrics : java.util.Collections.<Lyrics.Line>emptyList(), c == null ? null : c.melody);
        sings = c == null ? new long[0][] : Acts.voices(c.voice, board.lyrics);
        try { leads = c == null ? new long[0][] : Acts.vocals(c.vocals, c.notes.getJSONArray(3), board.lyrics); } catch (JSONException e) { leads = new long[0][]; }      // notas sem Expert: sem solo vocal
        views = c == null ? new long[0][] : Lens.shots(c.beats, c.bar, c.solos, leads, c.climax);
    }
    long[][] leads = {}, sings = {}, views = {};            // onde é solo vocal, onde há voz, e quando a câmera chega perto
    /** O que a lente da cena mostra neste quadro. */
    private void lens(double now) {
        int how = board.still || tall() ? 0 : cam;
        yard.near = how > 1 ? Lens.NEAR : how > 0 ? Lens.reach(views, now) : 0;
        yard.gaze = how > 1 ? how - 2 : Lens.gaze(views, now);
    }

    private Kit.Strike strike;                              // na bateria, o que abre os pedais
    private boolean again;                                  // recomeço: só a cortina
    private void play(Rules.Note[] notes) throws JSONException {
        int kind = trial != null ? Entrance.NONE : calm ? Entrance.FADE : again && !match ? Entrance.AGAIN : Entrance.FULL, d = set() ? mDiff : diff;
        enter.open(kind, notes.length == 0 ? song.lead : notes[0].ms, Board.ahead(d, SPEED[speed]), song.lead);
        again = false; endAt = 0;
        int n = singing ? 2 : nowLanes();
        // Na sala, o combinado: com setas, todos recebem as mesmas, arrastando na tela ou apontando o manche; teclado, guitarra e MIDI tocam a combinação inteira
        boolean paired = match && mArrows.equals("com"), flat = match && mArrows.equals("sem");
        int hard = set() ? mDiff : diff;
        boolean signs = byHand && signs();
        if (singing) canto.play(chart, d);
        else if (signs) notes = Libras.signChart(notes, chart.beats, chart.bar, diff, hand.known());
        else if (kit() && !usePad) Kit.hands(notes);
        int k = signs || singing || kit() ? 0 : byHand ? Thumbs.TOUCH | Thumbs.SPLIT | Thumbs.AIR : paired ? way().equals("outro") ? 0 : Thumbs.TOUCH | Thumbs.SPLIT | Thumbs.EASY | Thumbs.FAIR
            : usePad ? 0 : Thumbs.TOUCH | (thumbs ? Thumbs.SPLIT : 0) | (pulls && !flat ? Thumbs.EASY : 0) | (flat || hard > 1 && !arrows ? Thumbs.FLAT : 0) | (pins() ? Thumbs.PINS : 0)
                | (flat ? Thumbs.FAIR : (moonsOn ? Thumbs.MOONS : 0) | (slides ? 0 : Thumbs.NO_SLIDE) | (tiesOn ? 0 : Thumbs.NO_TIE));
        Thumbs.dress(notes, n, hard, k, chart.beats, chart.bar, chart.moves, chart.climax);
        rules = new Rules(notes, set() ? mDiff : diff, n, auto && !singing, match ? mMode : null, this);
        rules.kit = kit(); rules.free = free();
        if (signs) rules.late = Libras.LATE;
        board.letters = signs ? Libras.KEYS : null;
        if (match) { if (!singing) stands.start(rules, matchOff, k); meet(n); } else { board.mate = null; board.duo = null; }
        showLyrics();
        moonTold = 0; taught = -1e9;
        strike = !signs && !singing && song.part.equals("bateria") ? new Kit.Strike(Kit.notes(chart.notes, d)) : null;      // a bateria abre os pedais a cada acerto (#205)
        board.moons = new Moons(singing || rules.kit || !moonsOn ? new Rules.Note[0] : notes, chart.beats, chart.bar, n, chart.moves);
        try { gestos = new Gesto.Watch(chart.notes.getJSONArray(3), chart.moves); } catch (JSONException e) { gestos = null; }
        board.moonView.calm = calm;
        board.moves = new Moves(singing || rules.kit ? new Rules.Note[0] : notes, board.moons, chart.beats, chart.bar, n, set() ? mDiff : diff);
        fit(n);
        board.reset();
        board.low = singing ? SingScreen.LOW : 0; if (singing) board.chords = Chords.NONE;      // a letra desce para junto das faixas, sem os acordes
        feel.reset();
        beatAt = 0;
        clearInput();
        if (!match) {                                       // a entrada corre antes de o som começar, com o relógio ainda negativo
            startAt = trial != null ? 0 : frameT + enter.pre;
            if (trial != null) snd.start(trial.start); else snd.stop();
        }
        begun = "";
        if (!set() && ranked()) net.send(asked("begin", song, diff, lanes));
        place = "";
        over = null; tried = false;
        screen = Screen.PLAY;
        host.log("PLAY " + song.id + " " + notes.length);
    }
    /* a esteira da outra pessoa da sala (Rival) */
    private int view;                                       // Rival.NAMES: compacta, lado a lado ou não ver
    private volatile boolean flip;                          // tocou na placa dela: troca a forma no meio da partida
    private void view(int v) {
        host.save("rival", "" + (view = v));
        Rival r = board.mate == null ? null : board.mate.rival;
        if (r != null) { r.mode = v; net.send(r.ask()); }
    }
    private void meet(final int n) {
        if (board.mate.crowd != null) return;
        final JSONObject q = room.optJSONArray("players").optJSONObject(1 - room.optInt("you"));
        if (singing || q.optString("part").equals("voz")) return;       // a voz não vira esteira
        final String mode = mMode;
        Rival r = board.mate.rival = new Rival(k -> {
            Rules.Note[] l;
            try { l = stands.notes(q, k, n); } catch (JSONException e) { host.log("ERRO esteira da outra pessoa " + e); l = new Rules.Note[0]; }
            return new Rules(l, q.optInt("diff"), n, false, mode, new Rules.Events() { public void hit() { } public void miss() { } public void star() { } public void say(String s) { } public void phrase(String k) { } public void cast(String s) { } });
        }, n, matchOff);
        r.mode = view; r.chart = chart; r.speed = SPEED[speed]; r.part = Studio.name(q.optString("part", Studio.PARTS[0])); r.diff = lib.difficulties[q.optInt("diff")];
        net.send(r.ask());
    }
    /** Um lote da partida dela; true: era para cá. */
    private boolean rival(JSONObject m) {
        Rival r = board.mate == null ? null : board.mate.rival;
        if (!match || r == null || !m.optString("t").equals("tape") || m.optDouble("at") != serverAt + matchOff || m.optInt("who") != 1 - room.optInt("you") || !Crowd.tape(m)) return false;
        if (!r.hear(m, rules.now)) net.send(r.ask());
        return true;
    }
    private void beside(boolean touch) {
        Rival r = board.mate.rival;
        if (r == null) return;
        if (flip) { view((view + 1) % Rival.NAMES.length); say("Tela da outra pessoa: " + Rival.NAMES[view].toLowerCase()); }
        flip = false;
        r.step(rules.now);
        board.beside(r, rules.lanes, touch);
        if (enter.words && r.warn()) say("Aqui não cabe lado a lado: ficou compacta");
    }
    /** O dedo caiu na placa dela? */
    private boolean plate(float x, float y) {
        Rival r = !match || board.mate == null ? null : board.mate.rival;
        if (r == null || enter.canSkip()) return false;
        boolean down = board.pins && !board.wide;
        float px = r.plateX(usePad || down ? 5 : 60, sw), py = r.plateY(Hud.mateY(tall(), down, !usePad));
        return x >= px && x <= px + 100 && y >= py && y <= py + 46;
    }

    /** Onde o jogo está, para o perfil Automático (Pace): na praça, a velocidade do desenho não diz nada sobre a partida; com nota na esteira, trocar atrapalha. */
    int mood() {
        if (screen != Screen.PLAY) return screen == Screen.PAUSE || screen == Screen.LOADING || onDrill() || screen == Screen.INTRO || screen == Screen.WATCH ? Pace.WAIT : Pace.MENU;
        return enter.plaza > 0 ? Pace.PLAZA : endAt == 0 && rules.now >= enter.clear ? Pace.FLOW : Pace.WAIT;
    }
    void restart() {
        again = true;
        for (Studio.Item x : studio.list()) if (!match && x.id.equals(song.id) && x.rev != song.rev) { screen = Screen.MENU; reload(); begin(singing); return; }      // as notas mudaram no meio
        aim(false, this::fresh);
    }
    /** As cordas só se sabem agora: na espera pela câmera a pessoa pode desistir da mão, e Libras usa seis. */
    private void fresh() { try { play(singing ? Sing.sheet(chart.melody, chart.beats, chart.bar) : notes(chart, diff)); } catch (JSONException e) { menu(); } }
    /** Com a mão, espera a câmera; quase sempre ela já está ligada, e passa num instante. */
    private void aim(boolean back, Runnable go) {
        if (!byHand && !singing) { go.run(); return; }
        if (singing) canto.listen(auto); else hand.play(nowLanes(), byWay());
        progress = 1; error = null; resuming = back; loadAt = frameT;
        synchronized (this) { ready = go; }
        screen = Screen.LOADING;
    }
    /** O microfone não abriu, ou parou no meio. */
    void unheard(String why) { deaf = why; }
    private volatile String deaf;
    private volatile boolean left;
    private JSONObject attempt;                               // tentativa do torneio da semana em andamento: a mensagem "week-play"
    private boolean tried;                                  // na tela de fim de uma tentativa
    private boolean set() { return match || attempt != null; }      // dificuldade e notas combinadas, sem pausa
    private long cupAt;                                     // quando o resultado de uma partida de torneio dá lugar à chave
    /** Vem da linha da interface, e mexe na partida e na sala: espera o quadro que estiver sendo desenhado acabar (#283). Quem tem a tranca de Game não chama isto, senão uma linha esperaria a outra. */
    void pause() { synchronized (desk) { halt(); } }
    private final Object desk = new Object();               // um quadro, ou uma pausa: nunca os dois juntos
    /** Roda no começo do próximo quadro: para o que chega de outra linha e mexe no jogo. */
    void soon(Runnable r) { soon.add(r); }
    private final java.util.Queue<Runnable> soon = new java.util.concurrent.ConcurrentLinkedQueue<>();
    private void halt() {
        previa.away();
        if (cloud != null) cloud.flush();
        feel.stop();
        stands.away(); memes.away();
        stopFind();                                         // fora da tela, não escuta a rede nem segura o MulticastLock
        LanHost h = lanHost;
        if (pals != null && attempt == null && !match && room == null && cups.sent == null) pals.pause();
        if (h != null) { left = true; h.close(); }          // o desenho pode parar já: a sala não fica anunciada sem dono
        if (attempt != null) { snd.stop(); left = true; return; }        // tentativa do torneio: sair do app gasta
        if (match || room != null) { left = true; hang(); return; }  // na sala não há pausa: sair do app é sair da sala
        if (screen == Screen.EDITOR) editor.hush();
        if (tuner != null) { tuner.shut(); canto.shut(); }
        if (screen != Screen.PLAY || endAt != 0) return;
        headline = words.pick("pause");
        pausedAt = (int) Math.max(0, pos());
        startAt = 0;
        fixing = false; wrong = null;
        fixAt = Math.max(0, chart.raw.at(pausedAt));
        snd.stop();
        screen = Screen.PAUSE;
        clearInput();
    }
    private void resume() {
        aim(true, () -> { clearInput(); enter.kind = Entrance.NONE; snd.start(pausedAt); screen = Screen.PLAY; });
    }
    private void menu() { stands.leave(""); previa.turn(null, 0, 0, false); singing = tour = false; stopFind(); job++; hand.stop(); feel.stop(); notice = ""; snd.stop(); home.leaving = false; screen = Screen.MENU; focus = mainAt; snd.ambience(true); }
    /** De volta à escolha da música: quem largou a espera continua no passo em que estava; quem veio de uma partida, nas capas. */
    private void again() { if (trial != null) { endTrial("Teste parado."); return; } boolean back = tour; int step = screen == Screen.LOADING ? steps.at : Steps.COVERS; menu(); if (back) { campanha.open(); return; } songs(); steps.start(step); }
    /** Toca uma da campanha: o resultado, o Sair e o Voltar levam de volta a ela. */
    void tour(Library.Song s) { song = s; tab = ""; tour = true; onTour(); }
    /** Toca song na campanha. A cena da história que espera ali passa antes, e pular leva direto à música. Com ela completa, a história segue só por convite. */
    private void onTour() {
        List<String> l = campanha.list();
        int k = auto || campanha.done() ? -1 : story.before(l.size(), l.indexOf(song.id));
        if (k < 0) { begin(); return; }
        final Screen from = screen;
        story.play(k, () -> { screen = from; begin(); });
    }
    void level(int d) { set("diff", diff = d); }
    /** A que vem depois da que acabou: na campanha, a próxima dela, se já abriu; fora, a próxima da lista. */
    private Library.Song next() {
        if (tour) return campanha.after(song.id);
        List<String> l = new ArrayList<>();
        for (Library.Song s : shown()) if (s == song || (singing ? canto.can(s) : s.notes[diff] > 0)) l.add(s.id);
        String id = Campanha.follow(l, song.id);
        return id == null ? null : song(id);
    }
    /** Fica tudo como estava: instrumento, dificuldade, cordas e velocidade. Só o instrumento é de cada música, e aqui passa de uma para a outra. */
    private static boolean gap(int[] notes) { for (int n : notes) if (n == 0) return true; return false; }
    private void playNext() {
        final String id = ahead.id, part = song.playing();
        final Studio.Item x = lib.mine(ahead) ? studio.find(id) : null;
        if (!singing && x != null && !part.equals(x.part) && x.has(part) && x.others.get(part).notes[diff] > 0 && !(tour && gap(x.others.get(part).notes)) && !redo.on(x)) change(() -> studio.use(x, part));      // vazio nesta dificuldade, ou em qualquer uma na campanha, que a tiraria da lista: fica o instrumento dela
        else if (!singing && x == null && ahead.parts.containsKey(part) && ahead.parts.get(part)[diff] > 0) turn(ahead, part);
        screen = Screen.MENU;                               // no resultado, a lista não se refaz
        if (stale) reload();
        song = song(id);
        if (tour) onTour(); else begin(singing);
    }
    private String begun = "";                              // o instrumento que o servidor confirmou nesta partida: um de antes disso não responde, e o placar do baixo não vai parar no ranking da guitarra
    /** Pedido ao servidor sobre uma música. Guitarra vai sem part, como antes de haver outro. */
    static JSONObject asked(String t, Library.Song s, int diff, int lanes) {
        JSONObject m = Online.msg(t, "song", s.id, "diff", diff, "lanes", lanes);
        if (!s.part.isEmpty()) try { m.put("part", s.part); } catch (JSONException e) { throw new IllegalStateException(e); }
        return m;
    }
    /** O instrumento escolhido em cada música da casa. Nas da pessoa, a escolha está na ficha dela, no Estúdio. */
    private void choices() { for (Library.Song s : lib.songs) if (!lib.mine(s)) s.turn(host.load("part/" + s.id, Studio.PARTS[0])); }
    void turn(Library.Song s, String k) { host.save("part/" + s.id, k); s.turn(k); }
    private String sungKey(Library.Song s) { return "best2/" + s.id + "/" + diff + "/voz"; }
    long sung(Library.Song s) { return Long.parseLong(host.load(sungKey(s), "0 0").split(" ")[0]); }
    private String bestKey(Library.Song s) { return singing ? sungKey(s) : kit(s) ? "best2/" + s.map() + "/" + diff + "/" + Kit.LANES + "/pecas" : "best2/" + s.map() + "/" + diff + "/" + (byHand && onArm() ? Math.min(4, lanes) + "/braco" : lanes + (!byHand ? "" : signs() ? "/libras" : "/mao")); }
    /** Pontos e estrelas. Do recorde da regra antiga (multiplicador até 4x) valem só as estrelas: os pontos não se comparam. */
    private String[] best(Library.Song s) {
        String now = host.load(bestKey(s), "");
        if (!now.isEmpty()) return now.split(" ");
        String at = "/" + diff + "/" + lanes, old = byHand || singing || kit(s) ? "0 0" : host.load("best/" + s.map() + at, "");
        if (old.isEmpty()) old = s.before == null || s.hand ? "0 0" : host.load("best2/" + s.before + at, host.load("best/" + s.before + at, "0 0"));      // notas novas ainda sem recorde: as estrelas das de antes ficam
        return new String[] {"0", old.split(" ")[1]};
    }

    private JSONObject result() { return Online.msg("score", "name", name, "score", rules.score, "hits", rules.hits, "misses", rules.misses, "best", rules.best, "failed", rules.failed()); }
    /** Acabou a música: a cortina fecha (depressa, se perdeu) e vem o resultado. Na sala o resultado não espera. */
    private void close(double now) {
        endNow = now;
        if (canto != null) canto.shut();
        if (match || calm) { finish(); return; }
        feel.stop(); snd.stop();
        endAt = frameT;
    }
    private void drawEnding(long t) {
        float k = Math.min(1, (t - endAt) / (rules.failed() ? 500f : 1200f));
        yard.starOn = yard.sing = yard.lead = false;
        yard.draw(t);
        if (singing) canto.paint(rules, endNow, vw, sh, SPEED[speed]); else board.draw(rules, chart, endNow, SPEED[speed]);
        board.hud(rules, endNow, song.length, t, !usePad && !byHand && !singing, 1, 1 - Hud.soft(k), false, false);
        clearInput();
        if (k >= 1) finish();
    }
    private void finish() {
        if (trial != null) { endTrial("Teste: " + rules.hits + " de " + (rules.hits + rules.misses) + " notas" + (rules.failed() ? ", e a fogueira apagou." : ".")); return; }
        endAt = 0; endedAt = frameT;
        hand.stop();
        if (rules.failed()) feel.fail(rules.now); else feel.stop();
        snd.stop();
        if (free()) { finishFree(); return; }
        int[] stars = rules.failed() || rules.score == 0 || rules.kit || match || attempt != null ? new int[2] : new int[] {Integer.parseInt(best(song)[1]), rules.stars()};
        person.finish(rules, song, endNow, !auto && !singing, stars);       // cantando não conta nos números de quem toca, por enquanto
        if (!auto && !singing) bells.played(song, rules);
        if (!rules.failed()) snd.fx(rules.hits == rules.notes.length ? "cem" : "fim", 1, 0.55f);
        if (match) {
            stands.end(rules);
            try { net.send(result().put("t", "end")); } catch (JSONException e) { throw new IllegalStateException(e); }
            clearInput();
            screen = Screen.END;
            host.log("END " + song.id + " " + rules.hits + "/" + rules.notes.length + " misses " + rules.misses + " score " + rules.score);
            return;
        }
        if (attempt != null) { attemptEnd(); return; }
        if (!rules.failed() && ranked() && begun.equals(song.part)) net.send(result());
        records.solo(rules, song, chart, auto || byHand || singing || rules.kit);      // com a mão ou nas peças o recorde é à parte, e a lista é das notas de sempre
        String[] old = best(song);
        record = !rules.failed() && !auto && rules.score > (was = Long.parseLong(old[0]));
        ended = true;
        if (record || !rules.failed() && !auto && rules.score > 0 && rules.stars() > Integer.parseInt(old[1])) host.save(bestKey(song), Math.max(rules.score, was) + " " + Math.max(rules.stars(), Integer.parseInt(old[1])));      // estrela nova fica, mesmo com menos pontos
        headline = rules.failed() ? words.pick("over") : words.rate(rules.pct());
        heard |= song.root != null && chart.raw.ms.length > 0;
        boolean won = tour && !rules.failed() && (!auto || net != null && net.local), had = won && campanha.done();
        if (won) campanha.win(song.id, rules.stars());
        ahead = next(); led = won && ahead != null;
        if (won && !had && campanha.done()) place = "Campanha completa!";
        goAt = 0;
        if (rules.failed()) { snd.fx("gameover", 1, 0.9f); goAt = frameT + 1000; }   // depois da tranca: "taca o pau, doido!"
        clearInput();
        screen = Screen.END;
        boolean mid = won && !had;
        int opened = rules.failed() || auto ? -1 : mid ? story.win(campanha.list().size(), campanha.at()) : story.win(0, 0);
        final int scene = mid && ahead != null ? -1 : opened;     // no meio da campanha a cena passa antes da próxima música; fora dali, a música vencida abre a cena seguinte, ou chama para a primeira (#168)
        if (scene >= 0) tips.ask("treino", story.T.optString(scene == 0 ? "invite" : "news"), scene == 0 ? story.T.optString("about") : story.news(scene), story.T.optString("watch"), story.T.optString("later"), () -> story.play(scene, () -> back(Screen.END)));
        final JSONObject help = auto || scene >= 0 ? null : drills.advise(rules);
        if (help != null) tips.ask("treino", help.optString("stuck"), drills.T.optString("invite"), drills.T.optString("try"), drills.T.optString("later"), () -> drills.open(Screen.END, help.optString("id")));
        host.log("END " + song.id + " " + rules.hits + "/" + rules.notes.length + " misses " + rules.misses + " score " + rules.score);
    }

    /** Fim da Cantoria: nada a contar, só o que fazer agora. */
    private void finishFree() {
        snd.fx("fim", 1, 0.55f);
        ahead = next(); led = false; tried = false; place = ""; goAt = 0;
        clearInput();
        screen = Screen.END;
        host.log("CANTORIA " + song.id);
    }

    /* ---------------------------------------------- quadro */

    private double wasNow, leap;                            // largada, para o teste: posição no quadro anterior e o maior pulo do relógio
    private long wasT, hole;                                // e o maior intervalo entre dois quadros
    /** Mede os primeiros segundos com notas na esteira. */
    private void launch(long t, double now) {
        if (now < enter.clear) { leap = hole = 0; wasT = 0; }
        else if (wasT != 0 && now < 6000) { leap = Math.max(leap, Math.abs(now - wasNow - (t - wasT))); hole = Math.max(hole, t - wasT); }
        else if (wasT != 0 && wasNow < 6000) host.log("LARGADA salto " + Math.round(leap) + " ms quadro " + hole + " ms");
        wasNow = now; wasT = t;
    }
    private long frameT, goAt;                       // goAt: hora do "taca o pau" no game over (0 = nada)

    /** Telas em que a câmera pode esperar ligada pela próxima música. */
    private static final java.util.Set<Screen> AIM = java.util.EnumSet.of(Screen.LOADING, Screen.PLAY, Screen.PAUSE, Screen.END, Screen.SONGS, Screen.CAMPAIGN, Screen.OPTIONS, Screen.EYE, Screen.HANDS, Screen.PADS);
    private boolean resumed;                                // a fila que o jogo deixou no meio já voltou a andar
    void frame(Canvas c, long t) { synchronized (desk) { paint(c, t); } }
    /** O registro da partida com gestos (#291): nasce com ela e se guarda quando ela acaba ou recomeça. */
    private Diary diary;
    private double diaryAt, heatAt;
    private static final java.util.Set<Screen> ON = java.util.EnumSet.of(Screen.PLAY, Screen.PAUSE, Screen.LOADING, Screen.OPTIONS, Screen.EYE, Screen.HANDS, Screen.PADS);
    private void note(Air air, double now) {
        double clock = System.nanoTime() / 1e6;
        noted();                                            // recomeçou neste quadro: a hora da partida nova não entra na de antes
        if (diary == null && air != null) { diary = new Diary(rules, byWay(), air.fix); diaryAt = heatAt = 0; }
        if (diary == null) return;
        if (air != null) air.diary = diary;
        diary.frame(clock, now, air == null ? 0 : air.lag, diaryAt == 0 ? 0 : clock - diaryAt, air != null);
        diaryAt = clock;
        if (clock - heatAt > 10000) { heatAt = clock; diary.heat(host.heat()); }
    }
    private void noted() {
        final Diary d = diary;
        if (d == null || d.rules == rules && endAt == 0 && ON.contains(screen)) return;
        diary = null;
        if (!d.worth()) return;
        final String[] about = hand.about(d.mode);
        final long when = System.currentTimeMillis();
        about[0] += "; " + d.rules.lanes + " cores, " + new String[] {"Fácil", "Médio", "Difícil", "Expert"}[d.rules.diff];
        new Thread(() -> { String s = d.text(about[0], about[1]); host.falls().play(s, when); host.log("GESTOS " + s.split("\n")[1]); }, "diario").start();       // são muitas contas para um quadro só
    }
    private void paint(Canvas c, long t) {
        for (Runnable r; (r = soon.poll()) != null; ) r.run();
        noted();
        if (screen != Screen.SONGS) steps.field(false);
        if (roda != null && screen != Screen.YARD) roda.field(false);
        hearing(t);
        if (screen != Screen.STUDIO) shelf.field(false);
        frameT = t;
        a.c = c;
        yard.detail = board.detail = host.detail();
        a.plainText = board.detail == 3;
        board.still = calm || board.detail > 1;
        boolean sense = (screen == Screen.PLAY && endAt == 0 || drills.senses()) && tilt.sense != Tilt.OFF;
        if (sense != moving) host.motion(moving = sense);
        if (canto != null && !trying && screen != Screen.PLAY && screen != Screen.LOADING) canto.shut();
        if (trying) {                                       // no Pronto o microfone abre e fecha, para a permissão não pegar ninguém no meio da largada
            boolean ok = canto.live();
            if (deaf != null || ok || room == null || match) { trying = false; canto.shut(); }
            if (room != null && !match) { if (deaf != null) notice = deaf; else if (ok) net.send(Online.msg("ready", "on", true, "lag", Math.max(0, Math.min(1000, canto.lag() + Talk.PIPE)))); }
            if (!trying) deaf = null;
        }
        if (deaf != null && match) { if (singing && (screen == Screen.LOADING || screen == Screen.PLAY)) { canto.mute(); say(deaf); } deaf = null; }
        if (deaf != null) { if (singing && screen == Screen.LOADING) error = deaf; else if (singing && screen == Screen.PLAY) { pause(); headline = deaf; } deaf = null; }
        if (screen != Screen.HANDS) hands.shut();
        if (tuner != null && screen != Screen.TUNER) tuner.shut();      // o microfone não passa desta tela
        midi.tick(t);
        network(t);
        if (stale) reload();
        if (!resumed) { resumed = true; queue.resume(); }
        ease(onBoard());
        if (visiting != null) visit();
        camera();
        if (match && byHand && screen == Screen.LOADING && hand.why != null) { byHand = false; noHand = true; }      // na sala ninguém espera: começa com os polegares
        boolean team = room != null || match;
        if (aimed && !hand.adjusting && screen != Screen.HANDS) { aimed = false; if (hand.on && screen == Screen.SONGS && steps.at == Steps.PART) steps.go(Steps.DIFF); }      // ligou a câmera: falta a dificuldade
        hand.step(t, byHand && screen == Screen.PLAY && endAt == 0, screen == Screen.LOADING || aiming || team && iReady(), team ? handed() || byHand : attempt == null && (hand.on || byHand) && AIM.contains(screen));
        Runnable r;
        synchronized (this) { r = ready; if (!byHand && !singing || byHand && hand.air != null || singing && canto.live() || screen != Screen.LOADING) ready = null; else r = null; }
        if (r != null && screen == Screen.LOADING) r.run();
        if (screen == Screen.PLAY || screen == Screen.WATCH || screen == Screen.EDITOR) vw = sw;      // sem folha: a tela inteira
        if (screen == Screen.PLAY) {
            if (endAt != 0) { drawEnding(t); return; }
            if (startAt != 0 && t >= startAt - 400) { snd.start((int) (t - startAt)); startAt = 0; }       // antes da hora, para o som começar no ponto
            double now = pos() - offset;
            int h;
            List<double[]> es;
            List<float[]> spins;
            boolean star = false, stop = false, tap;
            synchronized (this) {
                h = held();
                es = new ArrayList<>(edges); spins = new ArrayList<>(sticks);
                edges.clear(); sticks.clear(); board.moons.on = board.moons.touch || sticky;
                boolean arrow = match && mArrows.equals("com") && sticky && rules.dragging();       // para cima é da seta; o Star Power sai pelo Select
                for (Key k : keys) { star |= k == Key.STAR || k == Key.UP && !arrow; stop |= k == Key.START || k == Key.BACK; }
                tap = !taps.isEmpty();
                keys.clear(); taps.clear();
            }
            launch(t, now);
            enter.at(now);
            if (enter.canSkip() && !(stop && !match)) {                          // pular: direto à cortina abrindo; o toque não vale como nota
                boolean go = star || tap;
                for (double[] e : es) go |= e[1] != 0;
                es.clear(); star = tap = false; h = 0;
                if (go) { clearInput(); if (match) enter.skipped = now; else { startAt = t + enter.pre - Entrance.OPENS; now = pos() - offset; } enter.at(now); }
            }
            stop |= tap;
            boolean paired = match && mArrows.equals("com");
            int aimed = 0;
            for (float[] v : spins) { aims[(int) v[0]] = new double[] {v[1], v[2]}; if (paired) aimed |= aim(v[1], v[2]); }
            if (paired) {                                       // quem troca de aparelho no meio não perde nota: a seta vale do jeito novo
                rules.stick = sticky; rules.bare = way().equals("outro") && !auto;
                aimed = rules.stick ? aimed | aim(aims[0][0], aims[0][1]) | aim(aims[1][0], aims[1][1]) : 0;
            }
            Air air = byHand ? hand.air : null;
            double heard = now;                             // até onde as regras já ouviram: com a mão, um pouco atrás do som
            if (singing) { canto.step(now, rules, auto, false); snd.choir(canto.other(now)); }
            else if (byHand) {
                note(air, now);
                if (air != null) {
                    int[] got = Hand.read(air);
                    heard = now - air.lag;
                    if (!enter.canSkip()) advance(heard, got[0], signs() ? Libras.due(rules, heard, got[0]) : got[1], 0);
                    if (signs()) hand.next(Libras.next(rules));
                }
            } else {
                for (double[] e : es) advance(Math.min(e[0], now), (int) e[2], (int) e[1], (int) e[3]);
                advance(now, h, 0, aimed);
            }
            boolean held = false;
            for (Rules.Note n : rules.hold) held |= n != null;
            rules.bend = tilt.step(t, held, board.moons.busy(now)); if (strike != null) strike.step(now, rules.notes, rules.hits); snd.sway(strike != null ? strike.held : held, strike != null ? strike.bend : rules.bend);        // a lua (#22) tem a vez no manche
            if (tilt.take() || star) rules.star();
            if (board.moons.touch) board.moons.curl(curl(0), curl(1)); else for (float[] v : spins) board.moons.turn((int) v[0], v[1], v[2]);
            board.moons.step(now, rules.spOn);
            final int fire = board.moons.lit;
            if (fire > 0) { for (float[] a : HOWL[fire]) snd.fx("uivo", a[0], a[1]); snd.fx(SPEECH[fire], 1, LOUDER[fire]); }
            if (gestures && gestos != null && !singing) gestos.step(now, rules, board.moons, snd);        // na faixa separada, o próprio instrumento responde (#207); sem ela, só a alavanca
            if (board.moons.lever > 0 && !(gestures && snd.gesturing()) && song.part.isEmpty()) snd.lever(board.moons.lever, chart.chords.fromE(now));      // alavanca é da guitarra; o som dos outros instrumentos o dono ainda vai escolher
            board.moves.on = sticky && tricks;
            for (float[] v : spins) board.moves.stick((int) v[0], v[1]);
            Moves.Move bonus = board.moves.step(now, rules.hold);
            if (bonus != null) rules.trick(bonus.n);
            String how = board.moveView.tip(board.moves, now);
            if (how != null) say(how);
            Rules.Note g = rules.glide;
            if (g != null && !howTold[g.tie]) { howTold[g.tie] = true; taught = now; say(HOW[g.tie]); }
            int lua = board.moons.near(now);
            if ((lua & ~moonTold) != 0 && now - taught > 1500) { moonTold |= lua; say(!board.moons.touch ? "Gire o manche com a lua!" : lua == Moons.TWIN ? "Luas duplas: os dois polegares, de baixo para cima!" : lua == Moons.FULL ? "Lua inteira: de baixo para cima, a volta toda!" : "Meia-lua: aperte e dê meia volta, atrás da brasa!"); }
            while (beatAt + 1 < chart.beats.length && chart.beats[beatAt + 1] <= now) beatAt++;
            double b0 = chart.beats[beatAt], b1 = beatAt + 1 < chart.beats.length ? chart.beats[beatAt + 1] : b0 + 500;
            yard.beat = (beatAt + Math.min(1, Math.max(0, (now - b0) / (b1 - b0)))) / Acts.pace(chart.beats); yard.lead = Acts.in(leads, now);
            yard.mult = Math.min(4, rules.level + 1); yard.starOn = rules.spOn; yard.fire = board.moons.fire; snd.wide(rules.spOn && wide); yard.scared = rules.rock < 333; yard.menu = yard.fail = yard.solo = false;
            yard.sing = Acts.in(sings, now); yard.voice = Acts.Mouth.gape(chart.mouth, now); lens(now);
            for (int[] s : chart.solos) yard.solo |= now >= s[0] && now < s[1];
            feel.step(beatAt, b0, chart.bar[beatAt], now, rules);
            int glow = rules.spOn ? 0x5abeff : chart.chords.board(now);
            if (glow < 0) glow = 0xffaa3c;
            yard.lamp = feel.lamp(now, glow);
            if (board.duo != null && !tall()) { Rival rv = board.mate.rival; board.duo.play(0, rules, t); board.duo.mate(rv != null && rv.on() ? rv.play : null, t); board.duo.step(t, board.mate.online); } else if (enter.open >= 0.5f) yard.front(singing ? "voz" : song.playing(), calm);         // com a cortina abrindo, para a troca ser vista
            yard.draw(t);
            yard.lamp = 0;
            if (match) beside(!usePad && !byHand);
            if (enter.plaza < 1) {
                if (singing) canto.paint(rules, now, vw, sh, SPEED[speed]); else board.draw(rules, chart, now, SPEED[speed]);
                feel.draw(a, sw, sh, now, glow);
                board.hud(rules, now, song.length, t, !usePad && !byHand && !singing, enter.fall, enter.open, enter.words, calm);
                if (enter.words && !byHand && !singing) cue.draw(rules, vw, tall() ? sh : 0, !usePad, tilt.seen && tilt.sense != Tilt.OFF, now, board.still);
                enter.count(now);
            }
            enter.draw(board.showBar, !usePad && !byHand && !singing);
            float[] f = byHand ? hand.spot(tall()) : null;
            if (f != null) quadro.draw(hand.eyes(), f[0], f[1], f[2], f[3], t, true, hand.next());      // sem o leitor nativo, só a moldura: a mão vem por cima, no WebView
            if (match) {
                if (enter.words) { stands.tag(t); memes.play(vw); if (enter.fall >= 1 && enter.open >= 1) papos.play(board, !usePad); }
                stands.step(t, rules);                                    // pela ligação direta, 20 vezes por segundo; o servidor recebe sempre, e mais vezes quando é o único caminho
                long at = Math.round(pos()) - matchOff, rock = (int) rules.rock;
                if (t - directAt >= 50 && talk.state(Sync.pack(++sentN, at, rules.score, rules.combo, rules.mult(), rock))) directAt = t;
                double dt = Math.min(200, t - matchSeen); matchSeen = t;
                for (Board.Mate q : board.mate.crowd != null ? board.mate.crowd : new Board.Mate[] {board.mate}) {
                    q.score = (board.mate.crowd != null ? q.ghost : ghost).look(at);
                    q.rock = (int) Math.round(q.needle = Sync.glide(q.needle, q.want, dt));
                    if (q.n >= 0) { int voice = talk.filterOf(q.n); q.talking = talk.speaks(q.n); q.mask = voice == 0 ? "" : Talk.FILTERS[voice][0]; }
                }
                board.mate.talking = talk.hear;
                board.mate.voice = talk.other == 0 ? "" : Talk.FILTERS[talk.other][1]; board.mate.mask = Talk.FILTERS[talk.other][0];
                slip = at + matchOff - (net.now(true) - serverAt);
                snd.pace((float) pace.step(t, slip));
            }
            if (match && t - sentAt >= (t - directAt < 200 ? 200 : 100)) {
                sentAt = t;
                net.send(Online.msg("state", "n", ++sentN, "at", Math.round(pos()) - matchOff, "score", rules.score, "combo", rules.combo, "mult", rules.mult(), "rock", (int) rules.rock, "swing", rules.swing));
            }
            if (rules.failed() || heard >= Math.min(song.length - 300, trial != null ? trial.end : song.length)) {
                if (singing && !rules.failed()) canto.step(now, rules, false, true);
                if (trial != null) finish(); else close(now);
            }
            else if (byHand && air == null && match) { byHand = false; noHand = true; say("A câmera parou: toque na tela!"); }
            else if (byHand && air == null) { pause(); headline = "A câmera parou."; }
            else if (stop && match) { if (t - quitAt < 2500) leaveRoom(); else { quitAt = t; say("De novo para sair"); } }
            else if (stop && attempt != null) { if (t - quitAt < 2500) attemptStop(); else { quitAt = t; say("De novo para sair e perder a tentativa"); } }
            else if (stop) pause();
            return;
        }
        if (screen == Screen.TRAIN) { drawTrain(t); return; }
        if (screen == Screen.WATCH) { buttons.clear(); moved = false; this.now = t; stands.frame(vw, t); uiInput(); return; }
        if (screen == Screen.DRILL) { drawDrill(t); return; }
        if (screen == Screen.SCENE) { if (story.plain) yard.draw(t); buttons.clear(); moved = false; this.now = t; story.frame(t); uiInput(); return; }
        if (cloud != null) { cloud.busy = set() || screen == Screen.LOADING || screen == Screen.PAUSE; cloud.tick(t, ended); ended = false; }
        if (screen == Screen.EDITOR) { buttons.clear(); moved = false; this.now = t; editor.draw(vw); uiInput(); return; }      // cobre a tela toda: o quintal descansa
        yard.beat = t / 520.0; yard.mult = 3; yard.starOn = yard.scared = yard.solo = yard.sing = yard.lead = false; yard.menu = true;
        yard.fail = screen == Screen.END && (rules.failed() || over != null && over.optBoolean("failed"));
        if (screen != Screen.PAUSE && screen != Screen.END) yard.front(Studio.PARTS[0], calm);
        if (screen != Screen.END) goAt = 0;
        else if (goAt != 0 && t >= goAt) { goAt = 0; snd.fx("taca", 1, 0.8f); }
        yard.draw(t);
        if (screen == Screen.ARRANGE) { if (tall()) arrange.back(); else { buttons.clear(); moved = false; now = t; vw = sw; arrange.draw(t); uiInput(); return; } }
        float gone = (t - endedAt) / 700f;                  // depois do resultado, a cortina abre de novo por trás
        if (screen == Screen.END && !match && !calm && gone < 1) { board.hud.shut(gone * gone); board.hud.mouth(false); }
        buttons.clear();
        moved = false;
        now = t;
        tips.step();
        synchronized (this) { zoom = tall() ? grow() : 1; vw = sw / zoom; lift = (sh / zoom - 360) / 2; }
        c.save(); c.scale(zoom, zoom); c.translate(0, lift);
        float real = vw, sheet = screen == Screen.ONLINE ? 430 : screen == Screen.ROOM ? 590 : screen == Screen.END && !match && over == null ? 600 : vw;
        vw = real - tips.room(real, sheet);                 // a folha chega para o lado, e a dica não cobre nada
        if (screen == Screen.MENU && tips.showing().isEmpty() && !home.leaving && host.falls().fresh()) tips.ask("queda", "O jogo fechou sozinho", "O motivo ficou anotado, para ver e copiar.", "Ver", "Agora não", erros::open);
        if (screen == Screen.INTRO) intro.draw(vw);
        else if (screen == Screen.DRILLS) drills.draw(vw);
        else if (screen == Screen.STORY) story.draw(vw);
        else if (screen == Screen.MENU) drawMenu();
        else if (screen == Screen.SONGS) { singing = false; byHand = hand.on; if (parts.open() && !parts.asking()) parts.draw(); else steps.draw(vw, doors()); steps.field(!parts.open()); }      // o recorde da lista é o do jeito de tocar escolhido
        else if (screen == Screen.CAMPAIGN) campanha.draw(vw);
        else if (screen == Screen.OPTIONS) panel.draw(vw);
        else if (screen == Screen.ABOUT) drawAbout();
        else if (screen == Screen.PADS) padScreen.draw(vw);
        else if (screen == Screen.LIFE) person.draw(vw);
        else if (screen == Screen.CUP) cups.draw(vw, notice);
        else if (screen == Screen.CLOUD) cloudScreen.draw(vw);
        else if (screen == Screen.PALS) pals.draw(vw);
        else if (screen == Screen.PAPO) papos.draw(vw);
        else if (screen == Screen.SPACE) space.draw(vw);
        else if (screen == Screen.FALLS) erros.draw(vw);
        else if (screen == Screen.BELLS) bells.draw(vw);
        else if (screen == Screen.PEDALS) rack.draw(vw, t);
        else if (screen == Screen.BUTTONS) skins.draw(vw, t);
        else if (screen == Screen.DECOR) decor.draw(vw);
        else if (screen == Screen.TUNER) tuner.draw(vw);
        else if (screen == Screen.EYE) eye.draw(vw, t);
        else if (screen == Screen.HANDS) hands.draw(vw, t);
        else if (screen == Screen.SING) canto.draw(vw);
        else if (screen == Screen.YARD) { if (roda == null) folk.draw(vw); else { roda.draw(vw); roda.field(!called()); } }
        else if (screen == Screen.LOADING) drawLoading();
        else if (screen == Screen.PAUSE) drawPause();
        else if (screen == Screen.ONLINE) drawOnline();
        else if (screen == Screen.FIND) drawFind();
        else if (screen == Screen.LOBBY) lobby.draw(vw);
        else if (screen == Screen.FACES) drawFaces();
        else if (screen == Screen.ROOM) drawRoom();
        else if (screen == Screen.VOICE) drawVoice();
        else if (screen == Screen.SEAT) stands.draw(vw, t);
        else if (screen == Screen.BLOCK) drawBlock();
        else if (screen == Screen.MEMES) memes.draw(vw);
        else if (screen == Screen.RANK) records.draw(vw);
        else if (screen == Screen.STUDIO) drawStudio();
        else if (match || over != null) drawTogether();
        else drawEnd();
        vw = real;
        memes.strip(vw);
        tips.draw(vw, sheet, (vw - 480) / 2 + 311);
        folk.tag(t, vw);
        if (called()) pals.invite(vw);
        // a fogueira clareia os papéis, tremendo
        float lit = 0.10f + 0.03f * (float) (Math.sin(t / 90.0) + Math.sin(t / 37.0));
        a.glow(vw / 2, 372 + lift, vw * 0.62f, 250, 0xff7a28, lit); a.glow(vw / 2, 372 + lift, vw * 0.36f, 120, 0xffa040, lit);
        c.restore();
        uiInput();
    }
    /** Tela em pé: quanto aumentar ou diminuir as folhas da tela de agora, pela largura e pela altura que ela pede. A que não tem medida própria (controle, conta) cabe inteira, menor. */
    private float grow() {
        float w = 444, h = 400;
        switch (screen) {
            case MENU: w = Home.UP_W; h = Home.UP_H; break;
            case CAMPAIGN: w = CampanhaScreen.UP_W; h = CampanhaScreen.UP_H; break;
            case STORY: w = 352; h = 560; break;
            case INTRO: w = 400; break;
            case DRILLS: if (drills.card()) h = DrillScreen.UP_H + 14; else { w = Steps.UP_W; h = DrillScreen.LIST_H; } break;
            case OPTIONS: w = 372; h = OptionsScreen.UP_H; break;
            case SEAT: w = 552; break;
            case BELLS: h = BellScreen.UP_H; break;
            case PEDALS: h = RigScreen.UP_H; break;
            case BUTTONS: h = ButtonsScreen.UP_H; break;
            case DECOR: h = DecorScreen.UP_H; break;
            case SING: w = 514; break;
            case TUNER: w = 640; break;
            case EYE: h = EyeScreen.UP_H; break;
            case HANDS: h = HandScreen.UP_H; break;
            case MEMES: w = 660; break;
            case STUDIO: if (shelf.plain()) { w = Steps.UP_W; h = Steps.UP_H; } else h = 726; break;
            case SONGS: if (!parts.open()) { w = Steps.UP_W; h = Steps.UP_H; } break;
            case BLOCK: case SPACE: h = 690; break;
            case FALLS: h = 574; break;
            case RANK: case ONLINE: w = Steps.UP_W; h = Steps.UP_H; break;
            case VOICE: h = 520; break;
            case LOBBY: h = Lobby.UP_H + 14; break;
            case CUP: h = CupScreen.UP_H + 14; break;
            case PALS: case PAPO: h = PalsScreen.UP_H + 14; break;
            case LIFE: h = LifeScreen.PAGE_H + 14; break;
            case PADS: case CLOUD: w = 590; break;
            case END: if (!match && over == null) h = LifeScreen.UP_H + 14; break;
            default:
        }
        return Math.min(sw / w, sh / h);
    }
    float lift() { return lift; }
    boolean upright() { return tall(); }
    private long now;                                       // hora do quadro, para o que se mexe no menu

    private int plugged;                                    // instrumentos MIDI ligados, vistos do menu
    /* Os sons de navegação (#189): a tela não os conhece. Aqui se compara o que ela mostra com o quadro anterior, e Clicks escolhe um só. */
    final Clicks clicks = new Clicks();
    private int windows, asked, hadWindows, hadAsked;       // janelas com X e perguntas desenhadas neste quadro, e no anterior
    private Screen heardIn = Screen.MENU;
    private Library.Song resting;                           // a música em que a fileira estava
    /** Esta tela é uma pergunta. Chame a cada quadro. */
    void asking() { asked++; }
    private void chime() {
        if (screen != Screen.ROOM) dealing = false;
        if (asked > hadAsked) clicks.say("pergunta");
        if (windows != hadWindows) clicks.say(windows > hadWindows ? "abre" : "fecha");
        if (screen == Screen.LOADING && heardIn != screen && !resuming) clicks.say("largada");
        if (screen == Screen.SONGS && heardIn == screen && resting != null && song != resting) clicks.say("passa");
        hadAsked = asked; hadWindows = windows; heardIn = screen; resting = screen == Screen.SONGS ? song : null; asked = windows = 0;
        String s = clicks.take(now, screen == Screen.TUNER || screen == Screen.WATCH || screen == Screen.SCENE || screen == Screen.EDITOR && snd.playing());
        if (!s.isEmpty()) snd.fx("nav-" + s, 1, clicks.volume());
    }
    private static final List<String> LEAVE = java.util.Arrays.asList("Voltar", "Fechar", "Cancelar", "Agora não", "Depois");
    private void press(Button b) { clicks.say(b.kind != null ? b.kind : LEAVE.contains(b.text) ? "volta" : "entra"); b.go.run(); }
    private void uiInput() {
        chime();
        List<float[]> tap; List<Key> key;
        synchronized (this) { tap = new ArrayList<>(taps); key = new ArrayList<>(keys); taps.clear(); keys.clear(); }
        for (float[] p : tap) { Button b = at(p[0], p[1]); if (b != null) { press(b); return; } }
        for (float[] p : tap) folk.tap(p[0], p[1]);
        if (usePad && screen == Screen.MENU && !key.isEmpty()) tips.offer("controle");
        if (screen == Screen.MENU && plugged != (plugged = midi.ports().size()) && plugged > 0) tips.offer("midi");
        for (Key k : key) {
            if (screen == Screen.EDITOR && editor.key(k) || screen == Screen.OPTIONS && panel.key(k) || folk.key(k) || story.key(k)) { clicks.say(k == Key.OK ? "entra" : k == Key.BACK ? "volta" : "passa"); continue; }
            if (k == Key.BACK) { clicks.say("volta"); back(); return; }
            if (k == Key.START && screen == Screen.PAUSE) { resume(); return; }
            if (k == Key.OK || k == Key.START) { if (focus >= 0 && focus < buttons.size()) press(buttons.get(focus)); return; }
            int was = focus;
            move(k);
            if (focus != was) clicks.say("passa");
        }
    }
    /** Um convite espera resposta, e dá para mostrá-lo agora. */
    boolean called() {
        return pals != null && pals.calling() && !lan && !match && room == null && attempt == null && trial == null && endAt == 0 && cups.cup == null
            && screen != Screen.INTRO && screen != Screen.STUDIO && screen != Screen.LOADING && screen != Screen.PAUSE && screen != Screen.PADS && screen != Screen.FIND;
    }
    private void back() {
        if (called()) pals.refuse();
        else if (screen == Screen.PALS) pals.back();
        else if (screen == Screen.YARD && roda != null && roda.back()) { }
        else if (screen == Screen.PAPO) papos.back();
        else if (screen == Screen.INTRO) intro.skip();
        else if (screen == Screen.DRILLS) drills.back();
        else if (screen == Screen.STORY || screen == Screen.SCENE) story.back();
        else if (screen == Screen.CAMPAIGN) campanha.back();
        else if (screen == Screen.MENU) { home.leaving = !home.leaving; focus = home.leaving ? 1 : mainAt; }      // pergunta antes; na pergunta, voltar é ficar
        else if (screen == Screen.ABOUT) leaveAbout();
        else if (screen == Screen.PAUSE) resume();
        else if (screen == Screen.STUDIO && redo.of != null) redo.of = null;
        else if ((screen == Screen.STUDIO || screen == Screen.SONGS) && parts.open()) parts.back();
        else if (screen == Screen.STUDIO && disc.open) disc.close();
        else if (screen == Screen.STUDIO && queue.open) queue.back();
        else if (screen == Screen.OPTIONS) { if (!panel.up()) leaveOptions(); }
        else if (screen == Screen.PADS) padScreen.back();
        else if (screen == Screen.ARRANGE) arrange.back();
        else if (screen == Screen.CLOUD) cloudScreen.back();
        else if (screen == Screen.SEAT || screen == Screen.WATCH) stands.leave("");
        else if (screen == Screen.SPACE) space.back();
        else if (screen == Screen.FALLS) erros.back();
        else if (screen == Screen.BELLS) bells.back();
        else if (screen == Screen.PEDALS) rack.back();
        else if (screen == Screen.BUTTONS) skins.back();
        else if (screen == Screen.DECOR) decor.back();
        else if (screen == Screen.TUNER) tuner.back();
        else if (screen == Screen.EYE) eye.back();
        else if (screen == Screen.HANDS) hands.back();
        else if (screen == Screen.SING) canto.back();
        else if (screen == Screen.RANK) records.back();
        else if (screen == Screen.VOICE) { if (masks) masks = false; else screen = Screen.ROOM; talk.trial(false); }
        else if (screen == Screen.FACES || screen == Screen.LOBBY) { screen = Screen.ONLINE; focus = -1; }
        else if (screen == Screen.BLOCK) { if (choose != null) choose = null; else screen = Screen.ROOM; }
        else if (screen == Screen.MEMES) go(Screen.ROOM);
        else if (screen == Screen.FIND) { stopFind(); screen = party ? Screen.CUP : Screen.ONLINE; focus = -1; }
        else if (screen == Screen.CUP) cups.back();
        else if (screen == Screen.SONGS && steps.back()) { }
        else if (screen == Screen.STUDIO && shelf.back()) { }
        else if (attempt != null) attemptStop();
        else if (room != null && screen == Screen.ROOM && dealing) { dealing = false; focus = -1; }
        else if (room != null) leaveRoom();
        else if (screen == Screen.END && tried) cups.open();
        else if (over != null && over.optBoolean("cup")) { over = null; cups.open(); }
        else if (screen == Screen.LOADING && resuming) { synchronized (this) { ready = null; } hand.stop(); screen = Screen.PAUSE; focus = -1; }
        else if (screen == Screen.END || screen == Screen.LOADING) again();
        else if (screen == Screen.STUDIO) leaveStudio();
        else menu();
    }
    void stepBack() { back(); }
    private void move(Key k) {                              // controle: vai para o botão mais perto naquela direção
        if (screen == Screen.SONGS && !parts.open()) { steps.move(k == Key.RIGHT ? 1 : k == Key.LEFT ? -1 : 0, k == Key.DOWN ? 1 : k == Key.UP ? -1 : 0); return; }
        if (screen == Screen.STUDIO && shelf.plain()) { shelf.move(k == Key.RIGHT ? 1 : k == Key.LEFT ? -1 : 0, k == Key.DOWN ? 1 : k == Key.UP ? -1 : 0); return; }
        boolean main = screen == Screen.MENU;
        if (focus < 0 || focus >= buttons.size()) { focus = main ? 0 : buttons.size() - 1; return; }
        Button f = buttons.get(focus);
        int dx = k == Key.RIGHT ? 1 : k == Key.LEFT ? -1 : 0, dy = k == Key.DOWN ? 1 : k == Key.UP ? -1 : 0, to = focus;
        int bar = main && !home.leaving ? home.planks.size() : 0;      // da barra para a direita, Tocar; dele para a esquerda, a tábua de onde se veio
        if (focus < bar && dx > 0) { focus = Math.min(bar, buttons.size() - 1); return; }
        if (bar > 0 && focus == bar && dx < 0) { focus = Math.min(mainAt, bar - 1); return; }
        float best = 1e9f;
        for (int i = 0; i < buttons.size(); i++) {
            Button b = buttons.get(i);
            float x = b.x + b.w / 2 - f.x - f.w / 2, y = b.y + b.h / 2 - f.y - f.h / 2, along = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx);
            if (main && dy != 0 && Math.abs(x) > 130) continue;            // para cima e para baixo, na mesma coluna: a barra acaba na última tábua
            if (along > 4 && off < along * 6 && along + off * 2.5f < best) { best = along + off * 2.5f; to = i; }
        }
        focus = to;
        moved = true;
    }

    /** on e big juntos: o principal da tela; só on: escolhido. O desenho é de Buttons. */
    boolean button(String s, float x, float y, float w, float h, boolean on, boolean big, Runnable go) { return button(s, x, y, w, h, on, big, 14.5f, Buttons.BLUE, go); }
    /** Direto na cena, fora do papel: o foco é da cor da brasa. */
    boolean loose(String s, float x, float y, float w, float h, boolean on, boolean big, Runnable go) { return button(s, x, y, w, h, on, big, 16, Buttons.EMBER, go); }
    private boolean button(String s, float x, float y, float w, float h, boolean on, boolean big, float size, int ring, Runnable go) {
        boolean down = held(x, y, w, h), main = on && big;
        zone(x, y, w, h, go);
        buttons.get(buttons.size() - 1).text = s;
        boolean f = lit(buttons.size() - 1);
        Buttons.box(a, x, y, w, h, main, on, down, false, f ? ring : 0);
        if (s != null) Buttons.label(a, s, x, y, w, h, big ? 21 : size, big, Buttons.ink(main, on, down, false));
        return f;
    }
    /** Botão que agora não dá: apagado, sem responder. */
    void off(String s, float x, float y, float w, float h) {
        zone(x, y, w, h, () -> { });
        buttons.get(buttons.size() - 1).text = s; buttons.get(buttons.size() - 1).kind = "nao";
        Buttons.box(a, x, y, w, h, false, false, false, true, lit(buttons.size() - 1) ? Buttons.BLUE : 0);
        Buttons.label(a, s, x, y, w, h, 14.5f, false, Buttons.OFF_INK);
    }
    /** O principal da legenda das Opções, onde quem anda pelo controle é a própria tela. */
    void verb(String s, float x, float y, float w, boolean f) {
        Buttons.box(a, x, y, w, 42, true, true, held(x, y, w, 42), false, f ? Buttons.BLUE : 0);
        Buttons.label(a, s, x, y, w, 42, 19, true, Art.CREAM);
    }
    interface Pick { void at(int v); }
    /** Opções lado a lado, todas à vista, com a de agora (now) em vermelho. */
    void group(String[] names, int now, float x, float y, float w, float h, Pick go) {
        int first = buttons.size(), n = names.length;
        float bw = w / n;
        for (int i = 0; i < n; i++) { final int k = i; zone(x + i * bw, y, bw, h, () -> go.at(k)); buttons.get(first + i).text = names[i]; buttons.get(first + i).kind = "muda"; }
        Buttons.box(a, x, y, w, h, false, false, false, false, 0);
        for (int pass = 0; pass < 2; pass++) for (int i = 0; i < n; i++) {      // a escolhida e a do foco por cima das outras
            boolean f = lit(first + i), down = held(x + i * bw, y, bw, h);
            if (pass == 1 == (f || down || i == now)) Buttons.part(a, names[i], x + i * bw, y, bw, h, i == now, down, i > 0 && i != now + 1, f ? Buttons.BLUE : 0);
        }
    }
    boolean lit(int k) { return usePad && focus == k; }
    private float[] finger;                                 // onde o dedo encostou, até soltar ou arrastar
    boolean held(float x, float y, float w, float h) { float[] p = finger; return p != null && p[0] >= x && p[0] < x + w && p[1] >= y && p[1] < y + h; }
    /** Quem o toque acerta: o botão embaixo do dedo ou, no vazio, o mais perto cujo alvo, de 48 dp no mínimo, chega até ali. */
    Button at(float x, float y) {
        Button near = null;
        float min = Float.MAX_VALUE;
        for (Button b : buttons) {
            if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return b;
            float dx = Math.max(0, Math.max(b.x - x, x - b.x - b.w)), dy = Math.max(0, Math.max(b.y - y, y - b.y - b.h));
            if (b.h <= 0 || dx > Math.max(0, (Buttons.LEAST - b.w) / 2) || dy > Math.max(0, (Buttons.LEAST - b.h) / 2)) continue;
            if (dx + dy < min) { min = dx + dy; near = b; }
        }
        return near;
    }
    /** Fechar uma janela: o X do alto à direita. right: a beirada; y: o alto do botão. */
    void close(float right, float y, Runnable go) { close(right, y, false, go); }
    void close(float right, float y, boolean dark, Runnable go) {
        float s = Buttons.LEAST, x = right - s;
        windows++;
        boolean down = held(x, y, s, s), f = zone(x, y, s, s, go);
        buttons.get(buttons.size() - 1).text = "Fechar";
        Buttons.close(a, x + s / 2, y + s / 2, 19, down, f ? dark ? Buttons.EMBER : Buttons.BLUE : 0);
    }
    /** Só o toque, sem desenho. */
    boolean zone(float x, float y, float w, float h, Runnable go) { Button b = new Button(); b.x = x; b.y = y; b.w = w; b.h = h; b.go = go; buttons.add(b); return lit(buttons.size() - 1); }
    /** Lugar que recebe o foco, sem desenho de botão. */
    boolean zone(float x, float y, float w, float h) {
        Button b = new Button();
        b.x = x; b.y = y; b.w = w; b.h = h; b.go = () -> { };
        buttons.add(b);
        return usePad && focus == buttons.size() - 1;
    }
    /** O que faz o último lugar posto. */
    void act(Runnable go) { buttons.get(buttons.size() - 1).go = go; }
    /** Lugar que só responde ao dedo: quem anda pelo controle é a própria tela. */
    boolean spot(float x, float y, float w, float h, Runnable go) { boolean f = zone(x, y, w, h); buttons.get(buttons.size() - 1).go = go; return f; }
    long clock() { return now; }
    int offset() { return offset; }
    int lanes() { return lanes; }
    private void set(String k, int v) { host.save(k, "" + v); }

    private int mainAt;
    private String wish;                                    // modo da sala que a pessoa vai criar

    void plate(String s, float x, float y, float w, float h, boolean red, Runnable go) {      // tábua de madeira: só na barra do lado
        Button b = new Button();
        b.x = x; b.y = y; b.w = w; b.h = h; b.go = go; b.text = s;
        boolean f = usePad && focus == buttons.size();
        buttons.add(b);
        if (f) a.rect(x - 3, y - 3, w + 6, h + 6, 0xffff9a3c);
        a.rect(x + 2, y + 3, w, h, 0x80000000);
        a.spr(red ? "PLATE_ON" : "PLATE", x - 1, y - 1, w + 2, h + 2);
        if (red) a.rect(x, y, w, h, 0x70000000);            // a 56% do brilho, para a letra clara aparecer
        a.text(s, x + w / 2, y + h / 2, 17 * Math.min(1, (w - 10) / a.width(s, 17)), Art.CREAM, 0, false, true);
    }
    /** Aqui o menu tapa o quintal. */
    boolean covered(float x, float y) { return home.covered(x, y); }
    boolean wifi() { return host.wifi() != null; }
    int optionsLine() { return 4 + (wan != null || wifi() ? 2 : 0); }
    final Home home;
    final Steps steps;
    final Mine shelf;                                       // Minhas Músicas
    /** Os destinos da barra, no Início e ao lado da escolha da música. */
    List<Home.Place> doors() {
        JSONArray lessons = drills.T.optJSONArray("menu");
        List<Home.Place> l = new ArrayList<>();
        l.add(new Home.Place("Jogo Rápido", "Todas as músicas, sem compromisso", "guitarrista", null, this::songs));
        if (wan != null || wifi()) {
            l.add(new Home.Place("Co-op na Fogueira", "Dois aparelhos, a mesma fogueira", "cantora", null, () -> online("dupla")));
            l.add(new Home.Place("Duelo de Viola", "Um contra o outro, com feitiço", "baixista", null, () -> online("duelo")));
        }
        l.add(new Home.Place("Minhas Músicas", "Ponha as suas e toque aqui mesmo", "radio", null, () -> studio(false)));
        l.add(new Home.Place("Ranking", "Quem tá rocheda em cada música", null, "coroa", this::openRank));
        l.add(new Home.Place(lessons.optString(0), lessons.optString(1), null, "cordel", () -> drills.open(Screen.MENU)));
        l.add(new Home.Place("Opções", "Letra, acordes, cordas e som", null, null, this::openOptions));
        for (int i = 0; i < l.size(); i++) { final int k = i; final Runnable go = l.get(i).go; l.get(i).go = () -> { mainAt = k; stands.leave(""); go.run(); }; }       // quem sai desiste da plateia que ainda não respondeu
        return l;
    }
    private void drawMenu() {
        List<String> last = new ArrayList<>(), ids = new ArrayList<>();
        for (Life.Past p : person.last) last.add(p.id);
        for (Library.Song s : lib.songs) ids.add(s.id);
        final int[] at = Home.resume(last, ids);
        final Library.Song next = at[0] < 0 ? null : lib.songs.get(at[0]);
        byHand = hand.on;
        List<Home.Place> l = doors();
        List<Object[]> tiles = new ArrayList<>();
        tiles.add(new Object[] {"Campanha", "Com as suas", null, "carranca", (Runnable) campanha::open});
        if (cups != null) tiles.add(new Object[] {"Torneios", "Da semana", null, "medalha", (Runnable) this::toCups});
        if (pals != null) tiles.add(new Object[] {pals.label(), "Agora", "cantora", null, (Runnable) pals::open});
        tiles.add(new Object[] {story.T.optString("open"), "Capítulo 1", null, "boi", (Runnable) () -> story.open(Screen.MENU)});
        tiles.add(new Object[] {folk.name(), folk.sub(), null, "candeeiro", (Runnable) folk::open});
        String how = next == null ? "" : how(next);
        home.draw(vw, l, next, at[1] == 1, next == null ? 0 : Integer.parseInt(best(next)[1]), how, tiles, !up.version.isEmpty());
        if (home.leaving) return;
        float wide = tall() ? 46 : Math.min(160, vw / 4);
        person.badge(vw - wide - (tall() ? 8 : 14), tall() ? 8 - lift : 9, wide);        // por último, para o número dos outros botões não mudar
    }
    /** Continuar: a música do papel, com os ajustes de agora. */
    void follow(Library.Song s) { song = s; if (!shown().contains(s)) tab = ""; steps.start(Steps.COVERS); begin(); }
    /** Como a música vai ser tocada: dificuldade, cordas e instrumento. */
    String how(Library.Song s) { return lib.difficulties[diff] + ", " + (kit(s) ? "peças" : lanes + " cordas") + ", " + Studio.name(s.playing()).toLowerCase(java.util.Locale.ROOT); }
    void stand(int i) { mainAt = i; }                       // a tábua em que o controle está
    boolean working() { return studio.busy; }
    String status(String s) { return studio.busy ? studio.status : s; }
    void quit() { home.leaving = false; host.quit(); }
    void toUpdate() { panelAbout = false; openAbout(); }
    private boolean panelAbout;                             // a tela Sobre foi aberta em Opções, e volta para lá
    void aboutFromPanel() { openAbout(); panelAbout = true; }
    private void leaveAbout() { if (panelAbout) go(Screen.OPTIONS); else menu(); }
    private void online(String mode) { wish = mode; notice = ""; screen = Screen.ONLINE; focus = -1; tips.offer(wifi() ? "wifi" : "letras"); }
    private volatile String visiting;                       // tela pedida pelo toque numa notificação
    void visit(String to) { visiting = to; }
    private void visit() {
        String[] to = visiting.split(" ");
        visiting = null;
        if (room != null || set() || cups != null && cups.inside() || screen == Screen.LOADING || screen == Screen.PLAY || screen == Screen.PAUSE || screen == Screen.END || screen == Screen.INTRO || onDrill() || screen == Screen.DRILLS || screen == Screen.EDITOR) return;       // não larga o que a pessoa fazia
        if (to[0].equals("versao")) { openAbout(); return; }
        if (to[0].equals("torneio")) { if (cups != null) toCups(); return; }
        if (to[0].equals("desafio")) { before = Screen.MENU; bells.open(); return; }
        if (to[0].equals("pratica") || to[0].equals("turma")) { toSongs(); return; }
        if (!to[0].matches("estudio|fila|musica|notas|instrumento|disco")) return;
        studio(false);
        if (to[0].equals("disco")) { disc.open(); return; }
        if (to[0].equals("fila")) { queue.show(); return; }
        for (Studio.Item x : studio.list()) if (to.length > 1 && x.id.equals(to[1])) { shelf.tidy(x.id, false); if (to[0].equals("notas")) redo.open(x); else if (to[0].equals("instrumento")) parts.open(x); }
    }
    /** A fila, de onde quer que se esteja. */
    void look() { if (screen != Screen.STUDIO) studio(false); queue.show(); }
    /** Minhas Músicas; same: de volta a ela, onde se estava. */
    void studio(boolean same) { if (!same) { fromTour = screen == Screen.CAMPAIGN; shelf.reset(); if (!studio.busy) studio.status = ""; } redo.of = null; parts.shut(); queue.open = false; screen = Screen.STUDIO; focus = -1; work(() -> { try { if (studio.fill()) stale = true; } catch (IOException e) { host.log("ERRO etiquetas " + e); } }); if (heard) tips.offer("acorde"); if (!studio.list().isEmpty()) tips.offer("notas"); if (disc.can() && disc.mine() > 2) tips.offer("disco"); }

    private void leaveStudio() { if (fromTour) campanha.open(); else menu(); }

    List<Library.Song> shown() {
        List<Library.Song> l = new ArrayList<>();
        for (Library.Song s : lib.songs) if (tab.isEmpty() || (tab.equals("minhas") ? lib.mine(s) : s.category.equals(tab))) l.add(s);
        return l;
    }
    /** As abas: [id, nome, "1" se só tem músicas da pessoa]. */
    List<String[]> tabs() {
        java.util.Set<String> house = new java.util.HashSet<>(), own = new java.util.HashSet<>();
        for (Library.Song s : lib.songs) (lib.mine(s) ? own : house).add(s.category);
        List<String[]> l = new ArrayList<>();
        for (Map.Entry<String, String> k : lib.categories.entrySet()) if (house.contains(k.getKey()) || own.contains(k.getKey())) l.add(new String[] {k.getKey(), k.getValue(), house.contains(k.getKey()) ? "" : "1"});
        return l;
    }
    String tabKey() { return tab.isEmpty() ? "todas" : tab; }
    void turnTab(String k) { tab = k.equals("todas") ? "" : k; List<Library.Song> l = shown(); if (!l.isEmpty() && !l.contains(song)) song = l.get(0); }
    boolean far(Library.Song s) { return s.root == null && s.bundled == null; }
    int stars(Library.Song s) { return Integer.parseInt(best(s)[1]); }
    int stars(String id) { for (Library.Song s : lib.songs) if (s.id.equals(id)) return stars(s); return 0; }
    String sum() {
        long best = Long.parseLong(best(song)[0]);
        Queue.Step run = lib.mine(song) ? queue.of(song.id) : null;
        return (run != null && run.state == Queue.RUN ? run.doing + "   " : "") + String.format(java.util.Locale.ROOT, "%d:%02d   ", (song.length - song.lead) / 60000, (song.length - song.lead) / 1000 % 60) + (playing().isEmpty() ? "" : playing() + "   ")
            + (best > 0 ? String.format(java.util.Locale.GERMANY, "Recorde %,d", best) : song.notes[diff] + " notas");
    }
    private void songs() { screen = Screen.SONGS; steps.start(Steps.COVERS); }

    /** Os instrumentos desta música, cantar e tocar com gestos. */
    List<Steps.Card> partCards() {
        final Library.Song s = song;
        final Studio.Item x = lib.mine(s) ? studio.find(s.id) : null;
        List<Steps.Card> l = new ArrayList<>();
        List<String> all = new ArrayList<>();
        String now = x != null ? x.part.isEmpty() ? Studio.PARTS[0] : x.part : s.playing();
        for (String k : Studio.PARTS) if (k.equals(now) || (x != null ? !k.equals("voz") && x.has(k) : s.parts.containsKey(k))) all.add(k);
        for (final String k : all) {
            final boolean on = k.equals(now);
            int[] n = on ? s.notes : x != null ? x.others.get(k) == null ? null : x.others.get(k).notes : s.parts.get(k);
            l.add(new Steps.Card(k, Studio.name(k), n == null ? "Outro mapa" : count(n[diff]), face(k), on, false, () -> {
                if (!on && x == null) turn(s, k);
                else if (!on) { parts.use(x, k); if (parts.snag(x)) return; }
                steps.go(Steps.DIFF);
            }));
        }
        if (x != null) l.add(new Steps.Card("mais", "Outro", "Instrumentos", "radio", false, false, () -> parts.open(s)));
        if (canto != null && canto.can(s)) l.add(new Steps.Card("voz", "Cantar", "No microfone", "cantora", false, false, canto::open));
        if (hand.able) l.add(new Steps.Card("gestos", "Com gestos", !hand.on ? "Pela câmera" : hand.label(), "et", hand.on, false, () -> { aimed = true; aimHand(); }));      // desligar e trocar de jeito é lá dentro
        return l;
    }
    private static String face(String part) { return part.equals("baixo") ? "baixista" : part.equals("bateria") ? "zabumbeira" : part.equals("teclado") ? "sanfoneiro" : part.equals("voz") ? "cantora" : "guitarrista"; }
    private static String count(int n) { return n == 1 ? "1 nota" : n + " notas"; }
    List<Steps.Card> hardCards(String[] faces) {
        List<Steps.Card> l = new ArrayList<>();
        for (int i = 0; i < 4; i++) { final int k = i; l.add(new Steps.Card("" + i, lib.difficulties[i], count(song.notes[i]), faces[i], i == diff, song.notes[i] == 0, () -> { set("diff", diff = k); steps.go(Steps.DIFF); steps.ready(); })); }
        return l;
    }

    /* ---------------------------------------------- opções */

    static final String[][] OPTIONS = {                     // chave, nome, legenda, iguais às da web; o assunto de cada um está em OptionsScreen
        {"bar", "Barra de notas", "No alto da tela, o que você já tocou: os acertos na cor de cada nota, os erros apagados."},
        {"lyrics", "Letra", "Os versos no alto da tela, no tempo da música."},
        {"chords", "Acordes", "O acorde de agora no meio e os dois que vêm, para acompanhar no violão."},
        {"tint", "Cor do acorde", "As bordas e as cordas da esteira ficam na cor do acorde de agora."},
        {"strings", "Cordas vibrando", "As linhas da esteira tremem no acerto e afrouxam no erro."},
        {"silent", "Luzes na batida", "Um clarão na cor do acorde a cada batida, e o erro escrito na tela. Dá para jogar sem ouvir."},
        {"buzz", "Vibração", "Vibra na batida, no erro e nas viradas."},
        {"hum", "Vibração na cachaça", "Vibra sem parar enquanto o fogo está azul."},
        {"split", "Só com os polegares", "Duas notas juntas ficam uma de cada lado da tela, uma para cada polegar."},
        {"cry", "Gritos no erro", "A turma grita quando você erra. Desligado, fica só o som da corda."},
        {"calm", "Menos movimento", "Tira a entrada da música, a cortina e o balanço."},
        {"pins", "Tocar nos pinos", "Com o celular deitado, a esteira cresce e o dedo aperta o próprio pino. Em pé, é sempre assim."},
        {"up", "Tela em pé", "Para tocar com o celular em pé. Desligada, o jogo fica sempre deitado, mesmo se o aparelho virar."},
        {"wide", "Som aberto no fogo azul", "Com o fogo azul, a música se espalha e ganha eco."},
        {"vroom", "Voz nas salas", "Este aparelho se liga ao da outra pessoa, para vocês se ouvirem. Desligada, nem ouve nem fala."},
        {"take", "Sempre receber músicas", "Na sala com código, as músicas que faltam chegam sem perguntar."},
        {"memes", "Receber memes", "Sons do MyInstants que a outra pessoa mandar. Eles tocam direto do site, que vê a sua internet."},
        {"memeOut", "Mandar memes", "O botão de memes na sala e na partida."},
        {"moves", "Manobras", "Puxe, balance ou empurre o manche quando a seta pedir, e a garrafa enche. Errar não tira nada."},
        {"slide", "Slide", "No Difícil e no Expert: arraste o dedo até o botão vizinho, sem soltar."},
        {"tie", "Hammer-on e pull-off", "No Difícil e no Expert: segure a primeira e bata na segunda, ou solte só a primeira."},
        {"moon", "Luas", "A nota com lua pede uma volta em torno do botão, com o dedo, ou um giro do manche."},
        {"gest", "Som dos gestos", "A seta puxa a nota, a lua abre o som. Só em música sua com a faixa do instrumento separada."},
        {"sample", "Prévia da música", "Ao parar numa música da lista, ela começa a tocar. Desligada, só toca no botão."}};
    static final String[] LOUD = {"Desligada", "Baixa", "Média", "Alta"};       // a música do menu, igual a main.js
    static final String[] SHAKE = {"Desligado", "De leve", "Normal", "Com força"};       // Tilt.sense; cada toque passa para o próximo
    static final String[][] GRAPHICS = {{"Alto", "Tudo no máximo"}, {"Médio", "Quase igual, e pesa menos"}, {"Leve", "Para celular mais fraco"}, {"Mínimo", "O mais leve de todos"}};      // perfis gráficos, iguais aos da web
    private volatile boolean upOn;                          // a pessoa quis a tela em pé: o jogo abre deitado
    private boolean thumbs, pulls, slides, tiesOn, moonsOn, arrows, tricks;                  // tricks: manobras do manche (Moves)
    boolean stickInUse() { return sticky; }
    private Screen before = Screen.MENU;
    final OptionsScreen panel;
    private void openOptions() { before = screen; go(Screen.OPTIONS); panel.open(); if (before == Screen.MENU) tips.offer("opcoes"); }
    void leaveOptions() { go(before); if (fromMenu()) focus = mainAt; }
    boolean fromMenu() { return before == Screen.MENU; }
    /** Há uma partida na pausa, ou uma sala aberta: o que troca de tela espera. */
    boolean busyPlaying() { return before == Screen.PAUSE || room != null; }
    boolean rooms() { return wan != null || wifi(); }
    boolean opt(int i) { return i == 0 ? board.showBar : i == 1 ? lyricsOn : i == 2 ? board.showChords : i == 3 ? board.tint : i == 4 ? board.strings : i == 5 ? feel.lights : i == 6 ? feel.on : i == 7 ? feel.hum : i == 8 ? thumbs : i == 9 ? cry : i == 10 ? calm : i == 11 ? onPins : i == 12 ? upOn : i == 13 ? wide : i == 14 ? talk.rooms : i == 15 ? block.take : i == 16 ? memes.in : i == 17 ? memes.out : i == 18 ? tricks : i == 19 ? slides : i == 20 ? tiesOn : i == 21 ? moonsOn : i == 22 ? gestures : sampleOn; }
    private void opt(int i, boolean v) {
        if (i == 0) board.showBar = v;
        else if (i == 1) lyricsOn = v;
        else if (i == 2) board.showChords = v;
        else if (i == 3) board.tint = v;
        else if (i == 4) board.strings = v;
        else if (i == 5) feel.lights = v;
        else if (i == 6) feel.on = v;
        else if (i == 7) feel.hum = v;
        else if (i == 8) thumbs = v;
        else if (i == 9) cry = v;
        else if (i == 10) calm = v;
        else if (i == 11) onPins = v;
        else if (i == 12) upOn = v;
        else if (i == 13) wide = v;
        else if (i == 14) talk.rooms = v;
        else if (i == 15) block.take = v;
        else if (i == 16) memes.in = v;
        else if (i == 17) memes.out = v;
        else if (i == 18) tricks = v;
        else if (i == 19) slides = v;
        else if (i == 20) tiesOn = v;
        else if (i == 21) moonsOn = v;
        else if (i == 22) gestures = v;
        else sampleOn = v;
    }
    void go(Screen s) { screen = s; focus = -1; }
    void flip(int i) {
        boolean on = opt(i);
        opt(i, !on);
        clicks.say(on ? "desliga" : "liga");
        host.save(OPTIONS[i][0], on ? "0" : "1");
        if (i == 1 && chart != null) showLyrics();
        if (i == 6 && !on) host.buzz(120, 0.8f);
        if (i == 11) fit(lanes);
        if (i == 14) talk.apply();
        if (i == 16) memes.changed();
        if (i == 7 && !on && feel.on) host.buzz(600, Feel.HUM);
    }
    int view() { return view; }
    void nextView() { view((view + 1) % Rival.NAMES.length); }
    int theme;                                              // o volume da música do menu, em LOUD
    void nextTheme() { set("theme", theme = (theme + 1) % LOUD.length); snd.theme(theme); }
    void nextClicks() { set("clicks", clicks.level = (clicks.level + 1) % Clicks.LEVELS.length); }
    void nextCam() { set("cam", cam = (cam + 1) % Lens.CAMS.length); }
    void nextPlace() { set("place", yard.place = (yard.place + 1) % Yard.PLACES.length); }
    // Notas com seta (#192): uma linha só na tela; guardadas continuam as duas de sempre, arrow (Difícil e Expert) e pulls (Fácil e Médio). A última só vem de quem já a tinha assim
    static final String[] HEADS = {"Desligado", "Difícil e Expert", "Em todas", "Fácil e Médio"};
    int heads() { return pulls ? arrows ? 2 : 3 : arrows ? 1 : 0; }
    void nextHeads() { int to = heads() == 3 ? 2 : (heads() + 1) % 3; set("arrow", (arrows = to > 0) ? 1 : 0); set("pulls", (pulls = to > 1) ? 1 : 0); }
    static final String[] SLACK = {"Firme", "Média", "Solta"};                        // Tilt.lithe
    void ease() { set("lean", tilt.lithe = (tilt.lithe + 1) % SLACK.length); }
    void shake() { set("shake", tilt.sense = (tilt.sense + 1) % SHAKE.length); }
    int graphics() { return Math.max(-1, Math.min(3, Integer.parseInt(host.load("graficos", "-1")))); }
    /** Automático, Alto, Médio, Leve, Mínimo e de novo. */
    void nextGraphics() { int d = graphics() > 2 ? -1 : graphics() + 1; host.save("graficos", "" + d); host.detail(d); }
    void aimHand() { if (hand.near()) hands.open(screen); else hand.adjust(lanes); }
    void welcome() { host.save("intro", ""); intro.start(); }

    /* ---------------------------------------------- sobre e atualização */

    private static final String PAGE = "https://github.com/L1NDS0N/guitarrero";
    final Update up;
    private boolean upAuto;
    private static void later(Runnable r) { Thread t = new Thread(r, "atualizar"); t.setDaemon(true); t.start(); }
    private void openAbout() { panelAbout = false; screen = Screen.ABOUT; focus = -1; }
    private void update() {
        Update.said = null;
        final Job job = new Job("versao") {
            String title() { return "Versão " + up.version; }
            String text() { return up.stop ? "Parando..." : "Baixando: " + Math.round(up.progress * 100) + "%"; }
            float done() { return up.progress; }
            void stop() { up.stop = true; }
        };
        later(() -> {
            host.begin(job);
            File f = new File(lib.files.cache(), Clean.APK);
            boolean here = up.download(f);
            up.busy = here;                                 // o Android ainda está lendo o arquivo
            String bad = here ? host.install(f) : up.status;
            up.busy = false;
            if (here && bad != null) up.status = bad;
            host.end(job, bad == null || !here && up.stop ? null : "A atualização não deu certo", bad);       // se deu, quem fala é o Android (Installed)
        });
    }
    private void drawAbout() {
        boolean fresh = !up.version.isEmpty();
        float w = tall() ? 400 : 500, x = vw / 2 - w / 2, y = card(w + 32, 336, fresh ? "Saiu a versão " + up.version : "Guitarrêro");
        String said = Update.said != null ? Update.said : up.status;
        if (fresh) {
            a.text("Você está na " + up.here + ". O que há de novo:", x, y + 62, 15, Art.INK, -1, false, false);
            List<String> n = up.news;
            for (int i = 0; i < Math.min(5, n.size()); i++) a.text(a.fit("- " + n.get(i), 14.5f, w), x, y + 88 + i * 21, 14.5f, Art.INK, -1, false, false);
            if (up.busy) { a.rect(x, y + 200, w, 12, Art.INK); a.rect(x + 2, y + 202, w - 4, 8, 0xfff3deab); a.rect(x + 2, y + 202, (w - 4) * up.progress, 8, Art.RED); }
        } else {
            String[] l = {"Versão " + up.here, "Criado por L1NDS0N", "Uma família, uma fogueira e as assombrações do folclore brasileiro.",
                "Uivo: National Park Service (EUA). Grilos: ianjuby e adneonlux.", "Vidro: dasebr. Fontes: Sancreek e Germania One.", "As letras das músicas vêm do LRCLIB."};
            float ty = y + 66;
            for (int i = 0; i < l.length; i++) for (String s : Intro.lines(a, l[i], i < 2 ? 18 : 14, w)) { a.text(s, x, ty, i < 2 ? 18 : 14, Art.INK, -1, false, false); ty += i == 1 ? 27 : tall() && i > 1 ? 18 : 23; }
        }
        String last = host.load("tempo", "");               // quanto levou a última música importada, etapa por etapa
        if (said.isEmpty() && !fresh && !last.isEmpty()) a.text(a.fit("Última importação: " + last, 12.5f, w), x, y + 226, 12.5f, Art.INK, -1, false, false);
        a.text(a.fit(said, 14.5f, w), x, y + 226, 14.5f, Art.RED, -1, false, false);
        button("Procurar sozinho: " + (upAuto ? "ligado" : "desligado"), x, y + 242, w / 2 - 5, 36, false, false, () -> { upAuto = !upAuto; host.save("update", upAuto ? "1" : "0"); });
        button("Página do projeto", x + w / 2 + 5, y + 242, w / 2 - 5, 36, false, false, () -> host.browse(PAGE + (fresh ? "/releases/latest" : "")));
        close(x + w + 2, y + 6, this::leaveAbout);
        button("Registros de erro", x, y + 284, w / 2 - 5, 42, false, false, erros::open);
        if (!up.busy) button(fresh ? "Atualizar agora" : "Procurar atualização", x + w / 2 + 5, y + 284, w / 2 - 5, 42, true, true, fresh ? this::update : () -> later(() -> up.check(true)));
    }

    /* ---------------------------------------------- estúdio */

    final Studio studio;
    private volatile boolean stale;                         // o estúdio mudou: o catálogo é relido no laço
    final Redo redo = new Redo(this);                       // cartão das notas de uma música
    final Parts parts = new Parts(this);                    // instrumentos: a pergunta ao trazer e o cartão da música
    final DiscScreen disc;                                  // cartão do disco de PS1
    final Editor editor = new Editor(this);
    float width() { return vw; }
    /** Uma conversão de cada vez, fora do laço. */
    void work(Runnable r) { work.execute(r); }
    void changed() { stale = true; }
    private final java.util.concurrent.ExecutorService work = java.util.concurrent.Executors.newSingleThreadExecutor(r -> { Thread t = worker = new Thread(r, "estudio"); t.setDaemon(true); return t; });
    private volatile Thread worker;
    private boolean yielding;
    /** Com música na esteira, a conversão só usa o que o jogo deixar livre. */
    private void ease(boolean now) { Thread t = worker; if (now == yielding || t == null) return; t.setPriority(now ? Thread.MIN_PRIORITY : Thread.NORM_PRIORITY); yielding = now; }
    final Queue queue;                                      // trazer e atualizar músicas, uma por vez
    /** Uma música nova ficou pronta. Quem está mexendo na lista não perde a que escolheu. */
    void arrived(Studio.Item x) { stale = true; }
    void pick() { host.pick(parts::arrive); }
    /** Abre uma música do Estúdio, para arrumar. */
    void show(String id) { if (studio.find(id) != null) shelf.tidy(id, false); }
    /** Do perfil para Arrumar, e de volta. */
    void tidy(String id) { if (!steps.origin) fromTour = false; studio(true); shelf.tidy(id, true); }
    void sheet() { screen = Screen.SONGS; boolean from = steps.origin; steps.start(Steps.SHEET); steps.origin = from; }
    /** Uma música do Estúdio vira a escolhida, com o perfil aberto; falso: ela ainda não está na lista. */
    boolean choose(String id) {
        if (stale) reload();
        for (Library.Song q : lib.songs) if (q.id.equals(id)) { song = q; if (!shown().contains(q)) tab = ""; screen = Screen.SONGS; steps.start(Steps.SHEET); steps.origin = true; return true; }
        return false;
    }
    /** Toca uma música do Estúdio, no instrumento pedido. */
    void play(String id, String part) {
        Studio.Item x = studio.find(id);
        if (x == null) return;
        if (!part.isEmpty() && !part.equals(x.part) && x.has(part) && !redo.on(x)) change(() -> studio.use(x, part));
        if (stale) reload();
        for (Library.Song q : lib.songs) if (q.id.equals(id)) { song = q; begin(); return; }
    }

    private void reload() {
        if (screen != Screen.MENU && screen != Screen.SONGS && screen != Screen.CAMPAIGN && screen != Screen.SING && screen != Screen.STUDIO && screen != Screen.INTRO) return;       // a partida usa a música antiga até acabar
        stale = false;
        String id = song == null ? "" : song.id;
        try { lib.load(); } catch (Exception e) { throw new IllegalStateException(e); }
        choices();
        if (!lib.categories.containsKey(tab) && !tab.equals("minhas")) tab = "";
        song = null;
        for (Library.Song s : lib.songs) if (s.id.equals(id)) song = s;
        for (Library.Song s : lib.songs) if (song == null && shown().contains(s)) song = s;
    }

    /** Uma música escolhida no aparelho entra na fila; a conversão segue com a pessoa no menu ou jogando. */
    void bring(File copy, String file, String title, String artist) { bring(copy, file, title, artist, null); }
    void bring(File copy, String file, String title, String artist, Taken who) { bring(copy, file, title, artist, who, parts.picks()); }
    /** want null: em branco, só as batidas e os acordes; as notas são da pessoa, no editor. */
    void bring(File copy, String file, String title, String artist, Taken who, List<String> want) {
        queue.song(copy, file, title, artist, who, want);
    }
    interface Change { void go() throws IOException; }
    void change(Change c) { try { c.go(); } catch (IOException e) { studio.status = "Não deu para guardar. Confira o espaço do aparelho."; host.log("ERRO estudio " + e); } stale = true; }

    String nextTab(String now) {                    // volta das abas que existem
        List<String> all = new ArrayList<>(lib.categories.values());
        if (!all.contains(Studio.TAB)) all.add(Studio.TAB);
        return all.get((all.indexOf(now) + 1) % all.size());
    }

    private void drawStudio() {
        if (!shelf.plain()) shelf.field(false);
        if (redo.of != null) { redo.draw(); return; }
        if (parts.open()) { parts.draw(); return; }
        if (disc.open) { disc.draw(); return; }
        if (queue.open) { queue.draw(); return; }
        shelf.draw(vw, doors());
        shelf.field(true);
    }

    private void options(String title, String[] names, int[] values, int now, float x, float y, float w, Pick go) {
        a.text(title, x, y + 9, 15, Art.RED, -1, true, false);
        int at = -1;
        for (int i = 0; i < names.length; i++) if ((values == null ? i : values[i]) == now) at = i;
        group(names, at, x, y + 21, w, 34, i -> go.at(values == null ? i : values[i]));
    }

    float card(float w, float h, String title) { return card(w, h, title, w - 36); }
    /** O Voltar de uma folha de lista: no alto, à esquerda, sempre no mesmo lugar. O título dela leva room = w - ROOM. */
    static final float ROOM = 220;
    void backTop(float w, float y, Runnable go) { button("Voltar", (vw - w) / 2 + 14, y + 10, 88, 31, false, false, go); }
    /** room: a largura do título, menor quando há um X no canto. */
    float card(float w, float h, String title, float room) {
        float y = (Art.H - h) / 2;
        a.paper((vw - w) / 2, y, w, h);
        String[] t = {title};
        float size = a.shrink(t, 25, room);                  // um pouco menor numa linha só vale mais que duas em cima das abas
        if (size < 17) { t = a.wrap(title, 25, room); size = a.shrink(t, t.length > 1 ? 19 : 25, room); }
        for (int i = 0; i < t.length; i++) a.text(t[i], vw / 2, y + (t.length > 1 ? 23 + i * 20 : 32), size, Art.RED, 0, true, false);
        return y;
    }
    /** O instrumento que se toca, para mostrar na tela; vazio nas músicas da casa, nas que vieram de outra pessoa e nas notas do jeito antigo, que são da banda toda. */
    private String playing() {
        if (song != null && song.root != null) for (Studio.Item x : studio.list()) if (x.id.equals(song.id)) return x.gen <= Transcriber.WHOLE || x.src.startsWith("sala|") ? "" : Studio.name(x.part);
        return "";
    }
    private void drawLoading() {
        if (singing && error == null && frameT - loadAt < 400) return;       // abrir o microfone quase sempre é um instante
        boolean aiming = byHand && error == null && (progress >= 1 || song.bundled != null || hand.why != null);      // a música já chegou: falta a câmera
        if (aiming && hand.why == null && frameT - loadAt < 400) return;       // já estava ligada: nem mostra o cartão
        float x = vw / 2 - 180, y = card(400, 170, song.title + (playing().isEmpty() ? "" : ", " + playing().toLowerCase()));
        if (aiming && hand.why != null) {
            lines(hand.why, y + 66, 380);
            button("Voltar", x, y + 110, 84, 38, false, false, this::back);
            button("Tentar de novo", x + 90, y + 110, resuming ? 270 : 124, 38, resuming, false, () -> hand.play(nowLanes(), byWay()));
            if (!resuming) button("Tocar sem gestos", x + 220, y + 110, 140, 38, true, true, () -> byHand = false);
            return;
        }
        if (aiming) { a.text(a.fit(hand.text, 14, 360), vw / 2, y + 56, 14, Art.INK, 0, false, false); a.rect(x, y + 66, 360, 18, Art.INK); a.rect(x + 2, y + 68, 356, 14, 0xfff3deab); a.rect(x + 2, y + 68, 356 * hand.at, 14, Art.RED); }
        else if (error != null && singing) lines(error, y + 66, 380);
        else if (error != null) a.text(error, vw / 2, y + 76, 14, Art.INK, 0, false, false);
        else { a.rect(x, y + 66, 360, 18, Art.INK); a.rect(x + 2, y + 68, 356, 14, 0xfff3deab); a.rect(x + 2, y + 68, 356 * (song.bundled != null ? 1 : progress), 14, Art.RED); }
        if (singing && error == null && !canto.live()) a.text("Ligando o microfone...", vw / 2, y + 56, 14, Art.INK, 0, false, false);
        boolean again = error != null && lost && !match && attempt == null;      // a música não chegou: um toque pede outra vez
        button("Voltar", again ? vw / 2 - 160 : vw / 2 - 70, y + 110, 140, 38, false, false, () -> { if (match) leaveRoom(); else back(); });
        if (again) button("Tentar de novo", vw / 2 - 10, y + 110, 170, 38, true, true, () -> begin(singing));
    }
    // Na pausa, a pessoa troca o acorde que ouviu errado. Só nas músicas dela
    private boolean fixing;
    private int fixAt;
    private String[] wrong;                                 // a última troca, {de, para}, para repetir nos iguais
    private void fix(String to, boolean all) {
        String[] n = chart.raw.name;
        if (all) { for (int i = 0; i < n.length; i++) if (n[i].equals(wrong[0])) n[i] = to; }
        else { if (n[fixAt].equals(to)) return; wrong = new String[] {n[fixAt], to}; n[fixAt] = to; }
        chart.chords = chart.raw.merged();
        change(() -> studio.chords(song.id, chart.raw));
    }
    private void drawFix() {
        final Chords c = chart.raw;
        float x = vw / 2 - 190, y = card(420, 286, "Acorde errado?") + 14;
        button("<", x, y + 40, 60, 38, false, false, () -> { fixAt = Math.max(0, fixAt - 1); wrong = null; });
        int s = Math.max(0, c.ms[fixAt] - Studio.LEAD) / 1000;
        a.text(c.name[fixAt] + " (" + s / 60 + ":" + (s % 60 < 10 ? "0" : "") + s % 60 + ")", vw / 2, y + 59, 22, Art.INK, 0, true, false);
        button(">", x + 320, y + 40, 60, 38, false, false, () -> { fixAt = Math.min(c.ms.length - 1, fixAt + 1); wrong = null; });
        a.text("Trocar por", x, y + 96, 15, Art.RED, -1, true, false);
        List<String> g = c.guesses(fixAt);
        for (int i = 0; i < g.size(); i++) { final String n = g.get(i); button(n, x + i * 64, y + 108, 60, 40, false, false, () -> fix(n, false)); }
        int same = 0;
        if (wrong != null) for (String n : c.name) if (n.equals(wrong[0])) same++;
        if (same > 0) button("Trocar também " + (same == 1 ? "o outro " : "os outros " + same + " ") + wrong[0] + " por " + wrong[1], x, y + 156, 380, 36, false, false, () -> fix(wrong[1], true));
        button("Outro acorde", x, y + 208, 170, 40, false, false, () -> host.ask("Acorde, como C, F#m ou Bb7", c.name[fixAt], 6, v -> { if (Chords.valid(v.trim())) fix(v.trim(), false); }));
        button("Pronto", x + 210, y + 202, 170, 48, true, true, () -> fixing = false);
    }
    private void drawPause() {
        if (fixing) { drawFix(); return; }
        boolean can = trial == null && board.showChords && chart.raw.ms.length > 0 && studio.mine(song.id);
        float x = vw / 2 - 190, y = card(420, 286, headline) + 14;
        if (singing || !playing().isEmpty()) a.text(free() ? "Você está na Cantoria" : singing ? "Você está cantando" : "Você está tocando " + playing().toLowerCase(), vw / 2, y + 46, 12.5f, Art.INK, 0, false, false);
        options("Velocidade", SPEED_NAME, null, speed, x, y + 50, 380, i -> set("speed", speed = i));
        a.text("Atraso do som", x, y + 136, 15, Art.RED, -1, true, false);
        button("-", x + 160, y + 118, 50, 36, false, true, () -> set("offset", offset = Math.max(-150, offset - 5)));
        a.text(offset + " ms", x + 270, y + 136, 16, Art.INK, 0, false, false);
        button("+", x + 330, y + 118, 50, 36, false, true, () -> set("offset", offset = Math.min(300, offset + 5)));
        float cell = can ? 122.7f : 187;
        button("Opções", x, y + 162, cell, 32, false, false, this::openOptions);
        button(drills.T.optString("title"), x + cell + 6, y + 162, cell, 32, false, false, () -> drills.open(Screen.PAUSE));
        if (can) button("Acorde errado?", x + 2 * cell + 12, y + 162, cell, 32, false, false, () -> fixing = true);
        button("Recomeçar", x, y + 208, 110, 40, false, false, this::restart);
        button("Sair", x + 120, y + 208, 80, 40, false, false, this::again);
        button("Continuar", x + 210, y + 202, 170, 48, true, true, this::resume);
    }
    private void drawEndFree() {
        boolean up = tall();
        float w = up ? LifeScreen.UP_W : 500, h = 176, in = w - 32, x = vw / 2 - in / 2, y = card(w, h, "Fim da cantoria"), side = up ? 100 : 130;
        String s = song.artist.isEmpty() ? song.title : song.title + ", " + song.artist;
        a.text(a.fit(s, 17, in), vw / 2, y + 82, 17, Art.INK, 0, false, false);
        y += h - 60;
        button("Escolher outra", x, y, side, 42, false, false, this::again);
        if (ahead != null) button("Tocar a próxima", x + side + 6, y, side, 42, false, false, this::playNext);
        float at = ahead != null ? 2 * side + 12 : side + 6;
        button("Cantar de novo", x + at, y - 2, in - at, 46, true, true, this::restart);
    }
    private void drawEnd() {
        if (free()) { drawEndFree(); return; }
        person.drawEnd(vw, rules, song, headline, record, was, "", lib.difficulties[diff]);
        boolean up = tall();
        float in = LifeScreen.UP_W - 32, y0 = (Art.H - LifeScreen.UP_H) / 2, w = up ? in : 340, x = up ? vw / 2 + w / 2 : vw / 2 + 300 - 16, y = up ? y0 + LifeScreen.UP_H - 54 : (Art.H - 344) / 2 + 290;
        if (tried) { a.text(place, up ? x - w : x - 566, y + 22, 15, Art.RED, -1, false, false); button("Ver o torneio", x - 190, y - 2, 190, 46, true, true, cups::open); return; }
        final boolean on = ahead != null;                   // com a próxima são três, e o recado chega para o lado
        if (up) records.end(vw / 2, y0 + LifeScreen.UP_H - 80, in, place, vw / 2 + in / 2 - 72, y0 + 314, song, diff, lanes);
        else records.end(vw / 2 - (on ? 209 : 173), (Art.H - 344) / 2 + 311, on ? 150 : 222, place, vw / 2 + 200, (Art.H - 344) / 2 + 62, song, diff, lanes);
        String other = tour ? "Campanha" : "Escolher outra", more = singing ? "Cantar de novo" : "Tocar de novo";
        if (!on) { button(other, x - w, y, w - 200, 42, false, false, this::again); button(more, x - 190, y - 2, 190, 46, true, true, this::restart); return; }
        float all = up ? in : 410, side = up ? 108 : 112, big = all - 2 * side - 12, left = x - all;
        if (!tour) {                                        // fora da campanha, o botão mostra qual é a próxima
            button(other, left, y, 96, 42, false, false, this::again);
            upcoming(left + 102, y, 158, 42);
            button(more, left + 266, y - 2, all - 266, 46, true, true, this::restart);
            return;
        }
        button(other, left, y, side, 42, false, false, this::again);
        button(led ? more : "Tocar a próxima", left + side + 6, y, side, 42, false, false, led ? this::restart : this::playNext);
        button(led ? "Tocar a próxima" : more, x - big, y - 2, big, 46, true, true, led ? this::playNext : this::restart);
    }

    /** Tocar a próxima com a prévia dela: a capa e o nome. */
    private void upcoming(float x, float y, float w, float h) {
        final String s = "Tocar a próxima";
        button(null, x, y, w, h, false, false, this::playNext);
        buttons.get(buttons.size() - 1).text = s;
        steps.picture(ahead, x + 5, y + 5, h - 10);
        float at = x + h, room = w - 7 - h;
        int ink = Buttons.ink(false, false, held(x, y, w, h), false);
        a.text(a.fit(s, 11.5f, room), at + room / 2, y + 12, 11.5f, ink, 0, false, false);
        a.text(a.fit(ahead.title, 15, room), at + room / 2, y + 28, 15, ink, 0, false, false);
    }

    /* ---------------------------------------------- testar o que está no editor */

    private static final class Trial { int start, end, diff; Library.Song song; Library.Chart chart; }
    private Trial trial;
    Object trial() { return trial; }
    /** Joga do ponto em que se está no editor, com as notas que ainda não foram salvas. Sem recorde nem ranking; o som já está aberto. */
    void startTrial(Studio.Item x, JSONObject notes, int d, int ms) throws JSONException {
        JSONArray l = notes.getJSONArray("notes").getJSONArray(d), last = l.getJSONArray(l.length() - 1);
        Trial t = new Trial();
        t.start = Math.max(0, ms - 2000); t.end = last.getInt(0) + last.getInt(1) + 2000; t.diff = diff; t.song = song; t.chart = chart;
        Library.Song s = new Library.Song();
        s.id = x.id; s.title = x.title; s.artist = x.artist; s.category = x.tab; s.length = x.length; s.rev = x.rev; s.notes = x.notes; s.lead = s.silence = Studio.LEAD; s.root = studio.dir;
        Library.Chart c = Library.parse(notes);
        if (c.lyrics == null) c.lyrics = new ArrayList<>();
        Rules.Note[] n = c.notes(d, lanes);
        trial = t; song = s; chart = c; diff = d; byHand = singing = false;
        play(n);
    }
    private void endTrial(String text) {
        feel.stop(); snd.stop();
        song = trial.song; chart = trial.chart; diff = trial.diff; trial = null;
        clearInput();
        screen = Screen.EDITOR;
        editor.back(text);
    }
    /** Do editor de volta a Minhas músicas. */
    void studioBack(String text) {
        studio.status = text;
        snd.stop(); snd.ambience(true);
        screen = Screen.STUDIO; focus = -1;
    }

    /* ---------------------------------------------- on-line: as mesmas mensagens de web/js/main.js */

    @Override public void cast(String power) { net.send(Online.msg("cast", "power", power)); snd.fx("uivo", 1.3f, 0.6f); say("Lá vai feitiço!"); }
    private boolean ranked() { return !byHand && !kit() && !singing && net != null && net.open() && !name.isEmpty() && song.root == null && !lan && (!auto || net.local); }

    void close() { disc.halt(); if (tuner != null) { tuner.shut(); canto.shut(); } if (cloud != null) cloud.close(); hang(); closeLan(); if (wan != null) wan.close(); }

    /** Fecha a voz e a ligação e apaga os provisórios do que veio da outra pessoa. */
    private void hang() { talk.close(); block.purge(); gone = true; }
    private volatile boolean gone;                          // o pause vem da linha da interface; quem limpa é a do desenho
    /* Tentativa do torneio da semana: a partida de sempre, sozinha, sem pausa. O fim vai para o servidor, que diz o que valeu. */
    private void attemptPlay(JSONObject m) {
        bells.joined(); attempt = m; mDiff = m.optInt("diff"); mLanes = m.optInt("lanes"); quitAt = frameT - 10000;
        Library.Song s = null;
        for (Library.Song x : ours()) if (x.id.equals(m.optString("song"))) s = x;
        if (s == null || screen != Screen.CUP) { attemptStop(); if (s == null) notice = "Atualize o jogo: a música do torneio é nova."; return; }
        s.turn(Studio.PARTS[0]);                            // o torneio é na guitarra, igual para todos; choices() volta à escolha da pessoa
        song = s; tab = ""; notice = "";
        begin();
    }
    private void attemptStop() {
        String id = attempt.optString("id");
        attempt = null; choices(); job++; feel.stop(); snd.stop(); startAt = 0; endAt = 0; clearInput(); snd.ambience(true);
        cups.open();
        cups.end(id, Online.msg("", "score", 0, "hits", 0, "misses", 0, "best", 0, "failed", true));
    }
    private void attemptEnd() {
        String id = attempt.optString("id");
        attempt = null; choices(); tried = true; record = false; was = 0;
        headline = rules.failed() ? words.pick("over") : "Fim da tentativa";
        place = "Mandando o placar...";
        if (rules.failed()) snd.fx("gameover", 1, 0.9f);
        clearInput();
        screen = Screen.END;
        host.log("TENTATIVA " + song.id + " score " + rules.score);
        cups.end(id, result());
    }
    /** Nome aceito para o torneio, guardado como o de uma sala. */
    boolean cupName() { nick = who(); notice = ""; return named() && (!auto || wan.local || lan); }
    private void leaveRoom() {
        if (room != null && room.optBoolean("cup")) { net.over(); endMatch(); job++; room = over = null; cups.leave(); cups.open(); return; }      // sair da partida é desistir do torneio
        hang();
        net.leave();
        closeLan();
        endMatch();
        room = over = null;
        menu();
    }
    private void endMatch() { match = false; late = 0; if (talk != null) { talk.sing(false); talk.hold(new JSONArray()); } choices(); startAt = 0; pending = null; board.mate = null; board.duo = null; fit(lanes); snd.stop(); }

    /** Cria (code null) ou entra numa sala. */
    void enter(String nick, String code) {
        if (wan == null || auto && !wan.local) return;      // o robô dos testes não entra em sala de gente
        closeLan();
        this.nick = nick;
        if (!named()) return;
        notice = "Chamando o servidor... Se ele estava dormindo, leva até um minuto.";
        net.enter(code == null ? Online.msg("create", "v", 3, "name", name, "pic", pic, "wear", person.worn(), "part", "auto") : Online.msg("join", "v", 3, "name", name, "pic", pic, "wear", person.worn(), "part", "auto", "room", code), name);
    }
    final Lobby lobby;
    Online wan() { return wan; }
    String notice() { return notice; }
    void notice(String s) { notice = s; }
    /** Pela lista de salas: id de uma pública, ou null para criar uma. */
    void meet(String id) {
        if (wan == null || !named()) return;
        notice = "Entrando...";
        net.enter(id == null ? Online.msg("create", "v", 3, "open", true, "name", name, "pic", pic, "wear", person.worn(), "part", "auto") : Online.msg("join", "v", 3, "id", id, "name", name, "pic", pic, "wear", person.worn(), "part", "auto"), name);
    }
    /** Na sala grande, a voz com cada pessoa: quem veio da lista só se liga a quem também aceitou. Servidor antigo não manda o número (n), e aí não há voz. */
    private JSONArray crew() {
        JSONArray p = room.optJSONArray("players"), l = new JSONArray();
        JSONObject me = p.optJSONObject(room.optInt("you"));
        boolean met = room.optBoolean("met");
        for (int i = 0; i < p.length(); i++) {
            JSONObject q = p.optJSONObject(i);
            if (q != me && me.has("n") && q.has("n") && (!met || me.optBoolean("near") && q.optBoolean("near"))) l.put(Talk.mate(me.optInt("n") < q.optInt("n") ? 0 : 1, q.optInt("n")));
        }
        return l;
    }
    /** Quem se achou pela lista pode não se conhecer: a ligação direta espera o sim dos dois. */
    private boolean linked() {
        if (many()) return false;                           // a ligação direta é de um para um
        if (room == null || !room.optBoolean("met")) return true;
        JSONArray p = room.optJSONArray("players");
        for (int i = 0; i < p.length(); i++) if (!p.optJSONObject(i).optBoolean("near")) return false;
        return true;
    }
    boolean waiting() { return pending != null; }           // para os testes: carregou, e espera a largada
    /** Sala para mais de duas pessoas. */
    private boolean many() { return room != null && room.optInt("size", 2) > 2; }
    /** Sala de gente conhecida, onde cabem os memes; no torneio, não. */
    boolean chatty() { return room != null && !room.optBoolean("cup"); }
    String roomText() { return "" + room; }
    int roomSize() { return room == null ? 0 : room.optInt("size", 2); }
    void ready() { net.send(Online.msg("ready", "on", true)); }
    String roomCode() { JSONObject r = room; return r == null ? null : r.optString("room"); }
    String resultText() { JSONObject o = over; return o == null ? null : o.toString(); }

    private void network(long t) {
        if (left) { left = false; if (attempt != null) attemptStop(); else if (room != null || match) leaveRoom(); else { closeLan(); if (cups != null && cups.cup != null) cups.gone(); } }
        if (cups != null) cups.tick();
        papos.step(room);
        if (lan && pals != null) for (java.util.Iterator<JSONObject> i = wan.inbox.iterator(); i.hasNext(); ) {       // na sala da Wi-Fi, a conversa da internet continua chegando
            JSONObject m = i.next();
            if (PalsScreen.mine(m)) { i.remove(); pals.got(m); } else if (m.optString("t").equals("lost")) { i.remove(); pals.lost(); }
        }
        if (roda != null) roda.step();
        if (pals != null) pals.tick(lan || screen == Screen.PLAY || screen == Screen.LOADING || screen == Screen.PAUSE || screen == Screen.TRAIN || screen == Screen.INTRO);
        if (screen == Screen.FIND && finder == null) { screen = Screen.ONLINE; focus = -1; }       // saiu do app procurando
        for (JSONObject m; net != null && (m = net.inbox.poll()) != null; ) try {
            if (!lan || Lan.sane(m, room, net.now(false))) message(m, t);
            else host.log("LAN mensagem recusada " + m.optString("t"));
        }
        catch (JSONException e) { host.log("ERRO mensagem " + m); }
        if (gone) { gone = false; block.clear(); }
        stands.poll(t);
        talk.poll();
        for (JSONObject n; (n = talk.news.poll()) != null; ) { block.heard(n); records.news(n); memes.news(n); }
        memes.poll(t);
        block.poll();
        for (long[] v; (v = talk.states.poll()) != null; ) mate(v);
        board.talk = match && !talk.mode.equals("off") ? talk.on : null;
        board.mask = mask(talk.filter);
        boolean low = talk.hear && talk.lower && !talk.mute && late == 0;      // cantando, a voz é parte da música
        if (low != lowered) snd.lower(lowered = low);
    }
    private boolean lowered;
    /** Placar da outra pessoa, de qualquer um dos dois caminhos: vale o mais novo. */
    private void mate(long[] v) {
        if (board.mate == null || board.mate.crowd != null || !ghost.push(v)) return;
        board.mate.mult = (int) v[4]; board.mate.want = (int) v[5];
        if (board.duo != null) board.duo.heard(v[3], v[4], (int) v[5], frameT);
    }

    /* o que a plateia pede (Stands) */
    private void watch(String code) {
        if (!code.matches("[A-Z]{4}")) { notice = "Escreva as quatro letras da sala para assistir."; return; }
        closeLan();
        notice = "Procurando a sala... Se o servidor estava dormindo, leva até um minuto.";
        stands.enter(Online.msg("watch", "room", code), frameT);
    }
    /** Assiste a uma sala em jogo da lista da internet. */
    void look(String id) {
        closeLan();
        go(Screen.ONLINE);
        notice = "Entrando na plateia...";
        stands.enter(Online.msg("watch", "id", id), frameT);
    }
    private void watch(Lan.Seen s) {
        stopFind();
        useLan("ws://" + s.ip + ":" + s.port);
        notice = "Entrando na plateia...";
        go(Screen.ONLINE);
        stands.enter(Online.msg("watch", "room", s.room), frameT);
    }
    /** A música e a esteira prontas para a partida dos outros. */
    void stage(Library.Song s, Library.Chart c, int n) {
        song = s; chart = c;
        showLyrics();
        board.moons = null;
        fit(n);
        clearInput();
        snd.ambience(false);
    }
    void watch(Rules p, double now, long t, double beat, String part) {
        yard.beat = beat / Acts.pace(chart.beats); yard.lead = Acts.in(leads, now); yard.mult = Math.min(4, p.level + 1); yard.starOn = p.spOn; yard.scared = p.rock < 333; yard.menu = yard.fail = yard.solo = false; yard.lamp = 0;
        yard.sing = Acts.in(sings, now); yard.voice = Acts.Mouth.gape(chart.mouth, now); lens(now);
        for (int[] s : chart.solos) yard.solo |= now >= s[0] && now < s[1];
        snd.wide(p.spOn && wide);
        if (board.duo == null) yard.front(part, calm);
        yard.draw(t);
        board.draw(p, chart, now, SPEED[speed]);
        board.hud(p, now, song.length, t, false, 0.9999f, 1, true, calm);      // por um triz não chegou: sem o botão de pausa, que é de quem joga
    }
    /** Saí da plateia. */
    void stood(String text) {
        closeLan();
        board.mate = null; board.duo = null; fit(lanes);
        menu();
        if (!text.isEmpty()) { go(Screen.ONLINE); notice = text; }
    }

    private void message(JSONObject m, long t) throws JSONException {
        if (!lan && pals != null && PalsScreen.mine(m)) { pals.got(m); return; }
        if (rival(m) || stands.hear(m, t)) return;
        switch (m.getString("t")) {
            case "week": if (cups.week == null && screen == Screen.CUP) notice = ""; cups.gotWeek(m); break;
            case "week-play": attemptPlay(m); break;
            case "week-done": {
                String[] w = cups.done(m);
                if (w == null || screen != Screen.END || !tried) break;
                if (!rules.failed()) headline = w[0];
                place = w[1];
                break;
            }
            case "cup": if (screen == Screen.CUP && cups.cup != null && cups.cup.optInt("you") < 0 && m.optInt("you") >= 0) notice = ""; cups.got(m); break;
            case "cup-live": cups.scores(m); break;
            case "cup-top": cups.top(m); break;
            case "room": {
                if (m.optBoolean("cup")) {                  // torneio: sem sala de espera, e sem voz com quem não se conhece
                    room = m; talk.room(-1);
                    if (board.mate != null) board.mate.online = m.getJSONArray("players").getJSONObject(1 - m.getInt("you")).getBoolean("online");
                    break;
                }
                boolean had = room != null;
                if (!had) {
                    notice = ""; saidWay = null; noHand = aiming = false;
                    if (m.getInt("you") == 0 && wish != null && !wish.equals(m.getString("mode")) && !m.getString("mode").equals("desafio")) net.send(Online.msg("set", "mode", wish));
                }
                room = m;
                if (gone) { gone = false; block.clear(); }
                JSONArray p = m.getJSONArray("players");
                if (many()) talk.room(crew()); else talk.room(p.length() > 1 && linked() ? m.getInt("you") : -1);
                block.update(m);
                records.room(m, lan);
                boolean lobby = m.getString("phase").equals("sala");
                if (board.mate != null && board.mate.crowd == null && p.length() > 1) board.mate.online = p.getJSONObject(1 - m.getInt("you")).getBoolean("online");
                if (lobby && match && screen != Screen.END) { job++; endMatch(); }
                if (lobby && screen != Screen.END && screen != Screen.VOICE && screen != Screen.BLOCK && screen != Screen.MEMES && screen != Screen.PAPO && !(had && screen == Screen.PALS)) screen = Screen.ROOM;
                break;
            }
            case "load": {
                JSONArray p = room.getJSONArray("players");
                Block.Local got = block.local.get(m.getString("song"));
                Library.Song s = got == null ? null : got.song;
                matchOff = got == null ? 0 : got.off;
                if (s == null) for (Library.Song x : lib.songs) if (x.root == null && x.id.equals(m.getString("song"))) s = x;
                if (s == null) { leaveRoom(); notice = "Atualize o jogo: esta música é nova."; screen = Screen.ONLINE; break; }
                if (got == null) s.turn(m.optString("part"));
                song = s; tab = "";
                match = true; over = null; pending = null; notice = "";
                mDiff = m.getInt("diff"); mLanes = m.getInt("lanes"); mMode = m.getString("mode"); mArrows = m.optString("arrows", "cada"); mHands = m.optString("hands");
                records.load(p, room.getInt("you"));
                board.mate = new Board.Mate();
                board.duo = m.has("players") ? null : new Duo(p, room.getInt("you"), mMode);
                ghost = new Sync.Ghost(); sentN = 0;
                if (m.has("players")) {
                    JSONArray q = m.getJSONArray("players");
                    board.mate.you = m.getInt("you");
                    board.mate.crowd = new Board.Mate[q.length()];
                    for (int i = 0; i < q.length(); i++) {
                        Board.Mate o = board.mate.crowd[i] = new Board.Mate();
                        o.name = Names.shown(q, i); o.pic = q.getJSONObject(i).optString("pic"); o.n = q.getJSONObject(i).optInt("n", -1);
                    }
                } else {
                    board.mate.name = Names.shown(p, 1 - room.getInt("you"));
                    board.mate.pic = p.getJSONObject(1 - room.getInt("you")).optString("pic");
                    board.mate.wear = Names.wear(p.getJSONObject(1 - room.getInt("you")).optJSONArray("wear"));
                }
                final boolean sung = m.optString("part").equals("voz") && canto != null, all = m.optBoolean("hear");
                List<String> others = new ArrayList<>();
                JSONArray hold = new JSONArray();
                for (int i = 0; i < p.length(); i++) if (i != room.getInt("you")) {
                    JSONObject q = p.getJSONObject(i);
                    others.add(q.optString("part"));
                    if (q.optString("part").equals("voz")) hold.put(new JSONArray().put(many() ? q.opt("n") : JSONObject.NULL).put(Sync.LEAD - q.optInt("lag")));
                }
                late = Sync.behind(all, m.optString("part"), others);
                talk.hold(late > 0 ? hold : new JSONArray());
                if (sung) { canto.free = false; if (!talk.mode.equals("off")) talk.mode("off"); talk.sing(all); }       // um microfone só
                begin(sung);
                break;
            }
            case "go":
                if (!match || pending == null) break;
                serverAt = m.getLong("at") + late - matchOff;
                startAt = t + Math.round(serverAt - net.now(false));
                quitAt = 0; pace = new Sync.Chase(); matchSeen = t;
                play(pending);
                break;
            case "state":
                if (board.mate == null) break;
                // Servidor antigo não manda a ordem nem o tempo da música
                mate(new long[] {m.has("n") ? m.getLong("n") : ghost.n + 1, m.has("at") ? m.getLong("at") : Math.round(pos()) - matchOff, m.getLong("score"), m.optLong("combo", 1), m.getLong("mult"), m.getLong("rock")});
                if (m.has("team") && rules != null) rules.rock = m.getInt("team");
                break;
            case "meme": memes.hear(m, m.optString("name")); break;
            case "rooms": lobby.got(m.getJSONArray("list"), m.optJSONArray("live")); break;
            case "suggest": if (block.host()) { block.idea = m; if (screen == Screen.ROOM) notice = m.getString("name") + " sugere " + block.title(m.getJSONObject("song")) + ". Veja em Bloco."; } break;
            case "ice": if (lan) m.put("lan", true); talk.signal(m); break;
            case "rtc": talk.signal(lan ? Signal.place(m, hostIp) : m); break;
            case "team": if (match && rules != null) rules.rock = m.getInt("rock"); break;
            case "crowd": {
                JSONArray l = m.getJSONArray("list");
                if (board.mate == null || board.mate.crowd == null || l.length() != board.mate.crowd.length) break;
                long at = Math.round(pos()) - matchOff;
                for (int i = 0; i < l.length(); i++) {
                    JSONArray q = l.getJSONArray(i);
                    Board.Mate o = board.mate.crowd[i];
                    o.mult = q.getInt(1); o.want = q.getInt(2); o.how = q.getInt(3);
                    o.ghost.push(new long[] {o.ghost.n + 1, at, q.getLong(0), o.how == 0 ? 1 : 0, o.mult, o.want});      // quem parou de tocar não anda sozinho
                }
                if (m.has("team") && rules != null) rules.rock = m.getInt("team");
                break;
            }
            case "aimed": if (match && screen == Screen.PLAY) say("O feitiço pegou " + m.getString("name")); break;
            case "hurt": if (match && screen == Screen.PLAY) { if (board.duo != null) board.duo.hurt(m.getString("power")); rules.hurt(singing && m.getString("power").equals("corda") ? "breu" : m.getString("power")); snd.fx("uivo", 0.6f, 0.7f); } break;
            case "papo": case "papo-on": case "papo-reported": papos.got(m); break;
            case "left": notice = m.getString("name") + " saiu da sala."; break;
            case "turma": records.heard(m.optJSONArray("l")); break;
            case "result":
                if (match && !singing) records.result(m, chart, mLanes, auto);
                if (m.optBoolean("cup")) { room = null; net.over(); if (!match) break; job++; cupAt = t + 8000; }      // sem partida: já tinha desistido
                endMatch();
                over = m;
                headline = words.pick("over");
                clearInput();
                screen = Screen.END;
                host.log("RESULTADO " + m);
                break;
            case "rank": place = m.getInt("place") + "º lugar no ranking"; break;
            case "begin": begun = m.optString("part"); break;
            case "top": records.top(m); break;
            case "back": say("Você voltou!"); if (match && board.mate != null && board.mate.rival != null) net.send(board.mate.rival.ask()); break;
            case "err":
                if (m.getString("code").equals("torneio-sumiu")) { boolean on = screen == Screen.CUP; cups.gone(); if (on) notice = m.getString("text"); break; }
                if (m.getString("code").equals("sala") && room != null && room.optBoolean("cup")) { job++; endMatch(); room = over = null; cups.open(); break; }      // o servidor reiniciou no meio, ou a queda foi longa: a chave diz o que houve
                if (screen == Screen.YARD && roda != null && !m.getString("code").equals("sala")) { roda.err(m); break; }
                if (screen == Screen.PALS && !m.getString("code").equals("sala")) { pals.err(m); break; }
                notice = place = m.getString("text");
                clicks.say("erro");
                if (m.getString("code").equals("sala") && room != null) { hang(); closeLan(); endMatch(); room = null; menu(); screen = Screen.ONLINE; }
                break;
            case "lost":
                boolean cup = room != null && room.optBoolean("cup"), was = screen == Screen.CUP || cup;
                if (pals != null && !lan) pals.lost();
                if (cups != null) cups.lost(lan);
                if (attempt != null || screen == Screen.END && tried) break;      // a tentativa não depende da conexão: o placar vai quando ela voltar
                if (was || screen == Screen.RANK || screen == Screen.ONLINE || screen == Screen.LOBBY || room != null) { notice = lan ? "A sala da Wi-Fi acabou ou saiu do alcance. Tente de novo." : "Sem conexão com o servidor. Tente de novo."; clicks.say("erro"); }
                hang();
                if (lan) { closeLan(); if (screen == Screen.CUP) cups.open(); }
                if (room != null) { String say = notice; endMatch(); room = over = null; menu(); screen = cup ? Screen.CUP : Screen.ONLINE; if (cup) { job++; notice = say; } }
                break;
            default:
        }
    }

    private void drawOnline() {
        boolean inet = wan != null, wifi = wifi();
        String here = "duelo".equals(wish) ? "Duelo de Viola" : "Co-op na Fogueira";
        Stall f = new Stall(this, a, vw, here, here, 860);
        float sheet = Math.min(430, f.w), w = sheet - 36, x = f.x + f.w / 2 - w / 2, tall = inet && wifi ? 268 : 216, y = f.tall ? f.y - 38 : Math.max(f.y, f.y + (f.h - tall) / 2) - 38, by = y + 128, half = (w - 8) / 2, third = (w - 14) / 3;
        a.paper(f.x + f.w / 2 - sheet / 2, y + 38, sheet, tall);
        a.text(inet ? "Seu nome, para os outros e o ranking" : "Seu nome, para os outros", x + 66, y + 60, 13.5f, Art.INK, -1, false, false);
        faceButton(pic, x, y + 53, 57, false, () -> { screen = Screen.FACES; focus = -1; }); buttons.get(buttons.size() - 1).text = "Rosto";
        button(nick, x + 66, y + 72, w - 162, Buttons.LEAST, false, false, () -> host.ask("Seu nome", nick, Names.MAX, s -> nick = Names.clean(s)));
        button("Sortear", x + w - 90, y + 72, 90, Buttons.LEAST, false, false, () -> { String[] n = a.names.draw(nick); nick = n[0]; host.save("pic", pic = n[1]); });
        if (inet) {
            button("Criar sala", x, by, third, 46, true, true, () -> enter(nick, null));
            button("Ver salas", x + third + 7, by, third, 46, false, false, () -> { if (named()) lobby.open(); });
            button("Com código", x + 2 * third + 14, by, third, 46, false, false, () -> host.ask("As quatro letras da sala", "", 4, s -> enter(nick, s.trim().toUpperCase(java.util.Locale.ROOT))));
            by += 52;
        }
        if (wifi) {
            button("Abrir sala na Wi-Fi", x, by, half, 46, !inet, !inet, this::lanOpen);
            button("Na mesma Wi-Fi", x + half + 8, by, half, 46, false, false, this::lanFind);
            by += 52;
        }
        if (inet) { button("Assistir com o código", x, by, w, Buttons.LEAST, false, false, () -> host.ask("As quatro letras da sala", "", 4, s -> watch(s.trim().toUpperCase(java.util.Locale.ROOT)))); by += 48; }
        lines(notice, f.x + f.w / 2, by + 12, w);
        f.rail(this, vw);
    }

    void faceButton(String key, float x, float y, float size, boolean on, Runnable go) {
        Button b = new Button();
        b.x = x; b.y = y; b.w = b.h = size; b.go = go;
        boolean f = usePad && focus == buttons.size();
        buttons.add(b);
        if (on || f) a.rect(x - 4, y - 4, size + 8, size + 8, f ? 0xff1c56b0 : Art.RED);
        a.face(key, x, y, size);
    }
    private void drawFaces() {
        int cols = tall() ? 5 : 7, rows = (a.names.size() + cols - 1) / cols;
        float s = 60, gap = 12, w = cols * s + (cols - 1) * gap, x = vw / 2 - w / 2, y = card(w + 44, 72 + rows * (s + gap), "Seu rosto: " + a.names.label(pic), w - 80) + 54;
        close(x + w + 8, y - 48, this::stepBack);
        for (int i = 0; i < a.names.size(); i++) {
            final String k = a.names.key(i);
            faceButton(k, x + i % cols * (s + gap), y + i / cols * (s + gap), s, k.equals(pic), () -> host.save("pic", pic = k));
        }
    }

    /* ---------------------------------------------- sala na mesma Wi-Fi (sem servidor, sem internet) */

    private LanHost.Songs catalog() {
        List<Library.Song> all = new ArrayList<>();
        for (Library.Song s : lib.songs) if (s.root == null) all.add(s);       // só as do app: a do Estúdio não vai pela rede
        return new LanHost.Songs() {
            private Library.Song get(String id) { for (Library.Song s : all) if (s.id.equals(id)) return s; return null; }
            public String first() { return all.get(0).id; }
            public String title(String id) { Library.Song s = get(id); return s == null ? "" : s.title; }
            public boolean has(String id) { return get(id) != null; }
            public int length(String id) { Library.Song s = get(id); return s == null ? 0 : s.length; }
            public int notes(String id, int diff, String part) { return !plays(id, part) || diff < 0 || diff > 3 ? 0 : get(id).parts.get(part)[diff]; }
            public int melody(String id) { Library.Song s = get(id); return s == null ? 0 : s.melody; }
            public boolean plays(String id, String part) { Library.Song s = get(id); return s != null && s.parts.containsKey(part); }
        };
    }
    private String hostIp;                                  // de quem abriu a sala, visto por quem entrou
    private void useLan(String url) { closeLan(); if (wan != null) { wan.watch = null; wan.send(Online.msg("week", "on", false)); } net = new Online(url); lan = true; }
    /** Volta à conexão da internet e desliga o que a sala da Wi-Fi tinha aberto. */
    private void closeLan() {
        stopFind();
        if (!lan) return;
        lan = false;
        Online o = net;
        net = wan;
        if (o != null && o != wan) o.close();
        if (lanHost != null) lanHost.close();
        lanHost = null;
    }
    private synchronized void stopFind() {                  // o pause vem da linha da interface; o resto, da do desenho
        if (finder == null) return;
        finder.close();
        finder = null;
        Lan.Wifi w = host.wifi();
        if (w != null) w.lock(false);
    }
    private boolean named() {
        nick = Names.clean(nick);
        if (nick.length() < 2) { notice = "Escolha um nome de 2 a 20 letras."; return false; }
        host.save("name", name = nick);
        return true;
    }
    private boolean onWifi() {
        if (!named()) return false;
        Lan.Wifi w = host.wifi();
        if (w == null || w.ip() == null) { notice = "Ligue o Wi-Fi e entre na mesma rede dos outros."; return false; }
        return true;
    }
    private boolean party;                                  // na Wi-Fi, torneio entre amigos em vez de sala
    private void lanOpen() { lanOpen(false); }
    void lanOpen(boolean cup) {
        if (cup) nick = who();
        if (!onWifi()) return;
        closeLan();
        try {
            LanHost h = new LanHost(catalog());
            int port;
            try { port = h.start(); } catch (IOException e) { h.close(); throw e; }
            lanHost = h;
            useLan("ws://127.0.0.1:" + port);
            hostIp = null;
            notice = "Abrindo a sala...";
            if (cup) { notice = ""; cups.create(); }
            else net.enter(Online.msg("create", "v", 3, "name", name, "pic", pic, "wear", person.worn(), "part", "auto"), name);
        } catch (IOException e) {
            closeLan();
            notice = "Não consegui abrir a sala: " + e.getMessage();
        }
    }
    private void lanFind() { lanFind(false); }
    void lanFind(boolean cup) {
        party = cup;
        if (cup) nick = who();
        if (!onWifi()) return;
        closeLan();
        try {
            synchronized (this) { finder = new Lan.Finder(Lan.PORT); host.wifi().lock(true); }
            notice = "";
            screen = Screen.FIND;
            focus = -1;
        } catch (IOException e) {
            stopFind();
            notice = "Não consegui escutar a rede: " + e.getMessage();
        }
    }
    int lanFound() { Lan.Finder f = finder; return f == null ? 0 : f.rooms().size(); }
    boolean iReady() { JSONArray p = room == null ? null : room.optJSONArray("players"); return p != null && p.optJSONObject(room.optInt("you")).optBoolean("ready"); }     // para os testes
    int lanPort() { return lanHost == null ? 0 : lanHost.port(); }       // para os testes
    private void lanJoin(Lan.Seen s) {
        stopFind();
        useLan("ws://" + s.ip + ":" + s.port);
        hostIp = s.ip;
        if (s.cup()) { notice = ""; screen = Screen.CUP; cups.enter(s.room); return; }
        notice = "Entrando na sala " + s.room + "...";
        screen = Screen.ONLINE;
        net.enter(Online.msg("join", "v", 3, "name", name, "pic", pic, "wear", person.worn(), "part", "auto", "room", s.room), name);
    }
    private void drawFind() {
        List<Lan.Seen> l = new ArrayList<>();
        Lan.Finder f = finder;
        if (f != null) for (Lan.Seen s : f.rooms()) if (s.open() && s.cup() == party) l.add(s);
        if (f != null && !party) for (Lan.Seen s : f.rooms()) if (s.stage()) l.add(s);      // salas em jogo, para assistir
        float x = vw / 2 - 190, y = card(430, 330, "Na mesma Wi-Fi", ROOM);
        if (l.isEmpty()) a.text(party ? "Procurando torneios... Peça para abrirem um." : "Procurando salas... Peça para abrirem uma.", vw / 2, y + 100, 14, Art.INK, 0, false, false);
        for (int i = 0; i < l.size() && i < 4; i++) {
            Lan.Seen s = l.get(i);
            if (s.stage()) {
                button(null, x, y + 52 + i * 50, 380, 42, false, false, () -> watch(s));
                a.text(a.fit("Assistir: " + s.name + (s.with.isEmpty() ? "" : " e " + s.with), 16, 366), x + 190, y + 65 + i * 50, 16, Art.INK, 0, false, false);
                a.text(a.fit((s.phase.equals("tocando") ? "em jogo" : "na sala") + (s.title.isEmpty() ? "" : ", " + s.title) + (s.seats > 0 ? ", " + s.seats + " assistindo" : ""), 12.5f, 366), x + 190, y + 84 + i * 50, 12.5f, 0xe62a1510, 0, false, false);
            } else button(a.fit(party ? "Torneio " + s.room + " de " + s.name + " (" + s.players + ")" : "Sala " + s.room + " de " + s.name + " (" + s.players + "/" + s.size + ")", 17, 370), x, y + 52 + i * 50, 380, 42, false, false, () -> lanJoin(s));
        }
        lines(notice, y + 272, 380);
        backTop(430, y, this::back);
    }
    private void lines(String s, float y, float w) { lines(s, vw / 2, y, w); }
    private void lines(String s, float x, float y, float w) {        // quebra em até duas linhas
        int cut = s.length();
        while (cut > 0 && a.width(s.substring(0, cut), 14) > w) cut = s.lastIndexOf(' ', cut - 1);
        if (cut <= 0) cut = s.length();
        a.text(s.substring(0, cut), x, y, 14, 0xff7a1f12, 0, false, false);
        a.text(s.substring(cut).trim(), x, y + 18, 14, 0xff7a1f12, 0, false, false);
    }

    private void row(String title, String[] names, String[] values, String now, boolean mine, float x, float y, float w, Answer go) {
        a.text(title, x, y + 16, 14.5f, Art.INK, -1, false, false);
        float bw = (w - 104 - 5 * (names.length - 1)) / names.length;
        for (int i = 0; i < names.length; i++) {
            String v = values[i];
            if (mine || v.equals(now)) button(names[i], x + 104 + i * (bw + 5), y, bw, 32, v.equals(now), false, () -> { if (mine) go.got(v); });
            else a.text(names[i], x + 104 + i * (bw + 5) + bw / 2, y + 16, 14, 0x992a1510, 0, false, false);
        }
    }
    /** Uma linha no meio da folha; com a tela em pé, duas. */
    private void note(String s, float y, float size, float w, int color) {
        if (!tall()) { a.text(a.fit(s, size, w), vw / 2, y, size, color, 0, false, false); return; }
        List<String> l = Intro.lines(a, s, size, w);
        for (int i = 0; i < Math.min(2, l.size()); i++) a.text(a.fit(l.get(i), size, w), vw / 2, y + i * (size + 2), size, color, 0, false, false);
    }
    /* Os ajustes da sala, numa janela: cada um com as opções à vista. O que é da sala, só quem a abriu troca. */
    private boolean dealing;
    private void deal() { dealing = true; focus = -1; }
    private float ruleY, ruleX, ruleW;
    private void rule(String title, String[] names, int now, Pick go) {
        boolean up = tall();
        a.text(title, ruleX, ruleY + (up ? 8 : 20), 14.5f, Art.INK, -1, false, false);
        float in = up ? 0 : 128;
        group(names, now, ruleX + in, ruleY + (up ? 18 : 0), ruleW - in, 40, k -> { if (k != now) go.at(k); });
        ruleY += up ? 68 : 47;
    }
    private void rule(String title, String key, String[] names, String[] values) {
        int at = java.util.Arrays.asList(values).indexOf(room.optString(key));
        rule(title, names, at, k -> net.send(Online.msg("set", key, values[k])));
    }
    private void deal(int here, int you, boolean mine, JSONObject me) {
        boolean up = tall(), dare = room.optString("mode").equals("desafio"), crowd = many();
        JSONArray sizes = dare ? null : room.optJSONArray("sizes");
        final List<String> kinds = kinds(me);
        boolean hear = mine && sings();
        boolean part = kinds.size() > 1, hands = mine && !room.optString("hands").isEmpty(), arrows = mine && !room.optString("arrows").isEmpty(), size = mine && sizes != null, door = mine && crowd && room.has("open");
        int n = (part ? 1 : 0) + (crowd ? 0 : 1) + (hands ? 1 : 0) + (arrows ? 1 : 0) + (size ? 1 : 0) + (door ? 1 : 0) + (hear ? 1 : 0);
        if (n == 0) { dealing = false; return; }
        float w = up ? Math.min(428, vw - 8) : 600;
        ruleW = w - 36; ruleX = (vw - ruleW) / 2;
        float top = card(w, 68 + n * (up ? 68 : 47), "Ajustes da sala", w - 130);
        ruleY = top + 58;
        if (part) {
            String[] names = new String[kinds.size()];
            for (int i = 0; i < names.length; i++) names[i] = kinds.get(i).equals("voz") ? "Cantar" : block.local.containsKey(room.optString("song")) ? "Tocar" : Studio.name(kinds.get(i));
            rule("Você toca", names, kinds.indexOf(me.optString("part", Studio.PARTS[0])), k -> net.send(Online.msg("part", "part", kinds.get(k))));
        }
        if (hear) rule("Ouvir quem canta", new String[] {"Só quem canta", "Todo mundo"}, room.optBoolean("hear") ? 1 : 0, k -> net.send(Online.msg("set", "hear", k == 1)));
        if (!crowd) rule("Outra tela", Rival.NAMES, view, this::view);
        if (size) {
            String[] names = new String[sizes.length()];
            int at = -1;
            for (int i = 0; i < names.length; i++) { names[i] = "" + sizes.optInt(i); if (sizes.optInt(i) == room.optInt("size", 2)) at = i; }
            rule("Pessoas", names, at, k -> net.send(Online.msg("set", "size", sizes.optInt(k))));
        }
        if (door) rule("Quem entra", new String[] {"Só com o código", "Qualquer pessoa"}, room.optBoolean("open") ? 1 : 0, k -> net.send(Online.msg("set", "open", k == 1)));
        if (hands) rule("No celular", "hands", new String[] {"Livre", "Polegares", "Gestos na câmera"}, new String[] {"cada", "dedos", "mao"});
        if (arrows) rule("Setas", "arrows", new String[] {"Cada um", "Com setas", "Sem setas"}, new String[] {"cada", "com", "sem"});
        close(vw / 2 + w / 2 - 10, top + 6, () -> { dealing = false; focus = -1; });
    }
    /** O que esta pessoa pode fazer na música da sala: os instrumentos dela e, com a melodia guardada, cantar. Servidor antigo não manda part. */
    private List<String> kinds(JSONObject me) {
        List<String> l = new ArrayList<>();
        Block.Local own = block.local.get(room.optString("song"));
        Library.Song now = own == null ? null : own.song;
        if (own == null) for (Library.Song s : lib.songs) if (s.root == null && s.id.equals(room.optString("song"))) now = s;
        if (now == null || !me.has("part")) return l;
        if (own == null) l.addAll(now.parts.keySet());
        l.retainAll(Studio.MAPS);
        if (l.isEmpty()) l.add(Studio.PARTS[0]);
        if (room.has("hear") && canto != null && now.melody > 0) l.add("voz");
        return l;
    }
    private boolean sings() { JSONArray p = room.optJSONArray("players"); for (int i = 0; i < p.length(); i++) if (p.optJSONObject(i).optString("part").equals("voz")) return true; return false; }
    private String singing(JSONObject me) {
        boolean all = room.optBoolean("hear");
        return me.optString("part").equals("voz") ? all ? "Você canta, e a sala ouve a sua voz enquanto a música toca. Use fone." : "Você canta no microfone. A sua voz não sai deste aparelho."
            : all ? "Você vai ouvir quem canta, no tempo da música." : "Quem canta aparece no placar. A voz fica no aparelho de quem canta.";
    }
    private void turnTo(Object s) { if (s instanceof Studio.Item) block.choose((Studio.Item) s); else net.send(Online.msg("set", "song", ((Library.Song) s).id)); }
    private void drawRoom() {
        tellWay();
        if (block.asking != null) { drawAsking(); return; }
        if (memes.asking(vw)) return;
        if (notice.isEmpty() && linked() && talk.ok && room.has("list") && (!lan || talk.served) && block.free() && block.from().length() > 0) {
            block.always();
            if (!block.asks().isEmpty()) { drawTaking(block.asks()); return; }
        }
        try {
            JSONArray p = room.getJSONArray("players");
            int you = room.getInt("you");
            boolean mine = you == 0;
            JSONObject me = p.getJSONObject(you);
            boolean up = tall();
            if (dealing) { deal(p.length(), you, mine, me); return; }
            float w = Math.min(540, vw - 44), x = vw / 2 - w / 2, low = up ? 36 : 0, y = card(Math.min(w + 50, vw - 8), 348 + low + (up && room.has("hands") ? 38 : 0), "Sala " + room.getString("room"));
            float stand = up ? 118 : 110;
            if (up) papos.button(x + w - 118, y - 44, 118, 38); else papos.button(x + w - stand - 101, y + 10, 96, 30);       // ao lado da plateia; em pé, em cima da folha
            Library.Song house = null;
            for (Library.Song s : lib.songs) if (s.root == null && s.id.equals(room.getString("song"))) house = s;
            final List<String> kinds = kinds(me);
            boolean two = kinds.size() > 1;
            int size = room.optInt("size", 2);
            boolean crowd = many();
            if (crowd) seats(p, you, size, x, y + 48, w, two ? kinds : null);
            else for (int i = 0; i < 2; i++) {
                float bx = x + i * (w / 2 + 4), bw = w / 2 - 4;                                  // plaquinha de cada um, lado a lado
                if (i >= p.length()) {
                    a.rect(bx, y + 48, bw, 46, 0x142a1510);
                    a.text(lan ? "Esperando alguém achar a sala..." : "Esperando alguém entrar...", bx + bw / 2, y + (mine && room.has("open") ? 58 : 71), 14, Art.INK, 0, false, false);
                    if (mine && room.has("open")) {        // quem entra: só com o código, ou qualquer pessoa pela lista
                        boolean open = room.getBoolean("open");
                        button("Só com o código", bx + 6, y + 67, bw / 2 - 9, 26, !open, false, () -> net.send(Online.msg("set", "open", false)));
                        button("Qualquer pessoa", bx + bw / 2 + 3, y + 67, bw / 2 - 9, 26, open, false, () -> net.send(Online.msg("set", "open", true)));
                    }
                    continue;
                }
                JSONObject q = p.getJSONObject(i);
                boolean go = q.getBoolean("ready"), speaks = i != you && talk.hear;
                a.rect(bx, y + 48, bw, 46, go ? 0x553c7828 : 0x222a1510);
                a.face(q.optString("pic"), bx + 2, y + 50, 42, Names.wear(q.optJSONArray("wear")));
                boolean see = i != you && pals != null && pals.data.id != null && q.has("id");
                if (see) button("Perfil", bx + bw - 62, y + 54, 56, 34, false, false, () -> pals.see(q.optString("id")));
                final String plays = q.optString("part", Studio.PARTS[0]);
                float tw = bw - (two && i == you ? 142 : see ? 118 : 56);
                if (two && i == you) button(plays.equals("voz") ? "Cantar" : Studio.name(plays), bx + bw - 86, y + 51, 83, 40, false, false, this::deal);
                a.text(a.fit(Names.shown(p, i), 16, tw), bx + 51, y + 61, 16, Art.INK, -1, false, false);
                String s = !q.getBoolean("online") ? "caiu, esperando voltar" : (two && i != you ? (plays.equals("voz") ? "canta" : Studio.name(plays)) + ", " : "") + lib.difficulties[q.getInt("diff")] + ", " + (go ? "pronto" : "escolhendo") + arrowless(q);
                a.text(a.fit((i == you && !two ? "Você: " : "") + (speaks ? "falando" : s), 13, tw), bx + 51, y + 82, 13, speaks ? 0xff2f6a1c : 0xe62a1510, -1, false, false);
            }
            List<Object> all = new ArrayList<>();               // as do jogo e, em seguida, as da pessoa
            int at = 0;
            String now = room.getString("song");
            for (Library.Song s : lib.songs) if (s.root == null) { if (s.id.equals(now)) at = all.size(); all.add(s); }
            a.text("Música", x, y + 116, 14.5f, Art.INK, -1, false, false);
            boolean link = linked(), share = link && talk.ok && room.has("list") && (!lan || talk.served), many = block.many();
            if (share) for (Studio.Item s : studio.list()) if (!s.empty()) { if (s.id.equals(block.from.get(now))) at = all.size(); all.add(s); }
            final int k = at, n = all.size();
            float end = share ? x + w - 96 : x + w;
            a.text(a.fit(many ? block.title(block.cards().get(block.pos())) : ((Library.Song) all.get(k)).title, 16, end - x - 104 - 100), (x + 104 + end) / 2, y + 116, 16, Art.RED, 0, false, false);
            int going = block.going();
            if (going >= 0) { a.rect(x + 104, y + 133, w - 104, 4, 0x332a1510); a.rect(x + 104, y + 133, (w - 104) * going / 100f, 4, Art.RED); }
            if (share) button("Bloco", x + w - 90, y + 100, 90, 32, block.idea != null || !block.open().isEmpty(), false, () -> { screen = Screen.BLOCK; choose = null; focus = -1; });
            if (mine && block.cards().size() < 2) {
                button("<", x + 104, y + 100, 44, 32, false, false, () -> turnTo(all.get((k + n - 1) % n)));
                button(">", end - 44, y + 100, 44, 32, false, false, () -> turnTo(all.get((k + 1) % n)));
            }
            boolean dare = room.getString("mode").equals("desafio");
            String hands = room.optString("hands");             // servidor antigo não manda
            JSONArray sizes = dare ? null : room.optJSONArray("sizes");        // servidor antigo só tem sala de duas
            float ex = up && !hands.isEmpty() ? 38 : 0;         // em pé, as setas e o jeito de tocar ganham uma linha só deles
            boolean wide = !up && !hands.isEmpty();
            if (dare) row("Modo", new String[] {"Desafio por pontos"}, new String[] {"desafio"}, "desafio", mine, x, y + 138, wide ? w - 116 : w, v -> { });
            else row("Modo", new String[] {crowd ? "Turma" : "Dupla", "Duelo"}, new String[] {"dupla", "duelo"}, room.getString("mode"), mine, x, y + 138, sizes == null ? w : up && crowd && room.has("open") ? 224 : wide ? 226 : 290, v -> net.send(Online.msg("set", "mode", v)));
            if (!hands.isEmpty()) {                          // no celular: livre, polegares ou a mão na câmera
                String now2 = hands.equals("cada") ? "Celular: livre" : hands.equals("dedos") ? "Polegares" : "Gestos na câmera";
                float hw = up ? w / 2 - 3 : 110, hx = x + w - hw, hy = up ? y + 176 : y + 138;
                if (mine) button(now2, hx, hy, hw, 32, false, false, this::deal);
                else a.text(now2, hx + hw / 2, hy + 16, 13, Art.INK, 0, false, false);
            }
            if (sizes != null) {
                boolean door = crowd && room.has("open"), open = room.optBoolean("open");
                float sx = x + (up && door ? 230 : wide ? 232 : 298), sw = up ? door ? 76 : w - 298 : wide ? door ? 93 : 192 : door ? 118 : 242;
                if (mine) button(size + " pessoas", sx, y + 138, sw, 32, false, false, this::deal);
                else a.text("Sala para " + size, sx + sw / 2, y + 154, 14, Art.INK, 0, false, false);
                if (door && mine) button(open ? "Pública" : up || wide ? "Código" : "Só com código", up ? x + 312 : wide ? x + 331 : x + 422, y + 138, up ? w - 312 : wide ? 93 : 118, 32, false, false, this::deal);
            }
            String[] l = room.optBoolean("three") ? new String[] {"2", "3", "4", "5", "6"} : new String[] {"2", "4", "5", "6"}, d = {"0", "1", "2", "3"};
            String arrows = room.optString("arrows");           // servidor antigo não manda
            if (!arrows.isEmpty()) {
                String now3 = arrows.equals("cada") ? "Setas: cada um" : arrows.equals("com") ? "Com setas" : "Sem setas";
                float aw = up ? w / 2 - 3 : 150, ax = up ? x : x + w - aw;
                if (mine) button(now3, ax, y + 176, aw, 32, false, false, this::deal);
                else a.text(now3, ax + aw / 2, y + 192, 14, Art.INK, 0, false, false);
            }
            y += ex;
            row("Trilhas", l, l, "" + room.getInt("lanes"), mine, x, y + 176, up || arrows.isEmpty() ? w : w - 155, v -> net.send(Online.msg("set", "lanes", Integer.parseInt(v))));
            boolean same = room.optBoolean("same"), can = room.has("same") && !dare;
            if (can && (mine || same)) button("Iguais", x + w - 78, y + 214, 78, 32, same, false, () -> { if (mine) net.send(Online.msg("set", "same", !same)); });
            row("Dificuldade", lib.difficulties, d, "" + me.getInt("diff"), mine || !same, x, y + 214, can && (mine || same) ? w - 83 : w, v -> net.send(Online.msg("diff", "diff", Integer.parseInt(v))));
            List<JSONObject> open = share ? block.open() : new ArrayList<>();
            long sum = 0;
            for (JSONObject o : open) sum += o.optLong("size");
            if (!memes.line().isEmpty()) note(memes.line(), y + 256, 14, w, 0xff7a1f12);
            else if (notice.isEmpty() && !open.isEmpty()) note("Vem do aparelho da outra pessoa e fica guardada em Minhas Músicas.", y + 256, 13.5f, w, 0xff7a1f12);
            else note(!block.notice.isEmpty() && notice.isEmpty() ? block.notice : notice.isEmpty() ? aiming ? hand.text : sings() ? singing(me) : many ? block.line() : hands.equals("mao") ? handed() ? "Encoste o polegar num dedo: cada dedo toca uma cor. A imagem fica neste aparelho." : "No celular, gestos na câmera. Quem tem controle joga com ele." : arrows.equals("com") ? "Com setas: arraste na tela ou aponte o manche. Teclado e MIDI tocam sem." : arrows.equals("sem") ? "Sem setas: ninguém arrasta." : dare ? "Sem feitiço: ganha quem fizer mais pontos." : room.getString("mode").equals("dupla") ? crowd ? "O ponteiro ROCHEDA é de todos: a turma segura as pontas de quem errar." : "O ponteiro ROCHEDA é dos dois: um segura as pontas do outro." : crowd ? "Frase de estrela dá feitiço, e ele pega quem está na frente. Toque nele para soltar." : "Acerte as frases de estrela, ganhe feitiços e toque neles para soltar." : notice, y + 256, 13.5f, w, 0xff7a1f12);
            boolean voice = (!crowd || me.has("n")) && talk.ok && (!lan || talk.served || !talk.rooms);       // aplicativo antigo abrindo a sala da Wi-Fi: sem voz
            if (crowd && !voice) a.text("Sala grande: sem voz e sem envio de músicas.", vw / 2, y + 271 + low / 2, 11.5f, 0xcc2a1510, 0, false, false);
            button("Sair", x, y + 284 + low, voice ? 90 : 120, 42, false, false, this::leaveRoom);
            float px = !voice ? 130 : memes.able() ? 190 : 256, mw = memes.able() ? 78 : 0;
            memes.button(x + w - 72, y + 284 + low, 72, 42);
            if (voice) button("Voz", x + 98, y + 284 + low, memes.able() ? 84 : 150, 42, false, false, () -> { if ((crowd ? room.optBoolean("met") && !me.optBoolean("near") : !linked()) && talk.rooms) net.send(Online.msg("near", "on", true)); screen = Screen.VOICE; masks = false; focus = -1; });
            String say = crowd ? !room.optBoolean("met") || crew().length() > 0 ? "Voz para todos; envio de músicas, só em sala de duas pessoas." + (talk.shown && !talk.relay && !lan ? " Os outros podem ver o endereço da sua internet." : "")
                : me.optBoolean("near") ? "Você aceitou a voz. Ela liga com quem também tocar em Voz." : "Toque em Voz para conversar: os outros podem ver o endereço da sua internet."
                : !link ? me.optBoolean("near") ? "Você aceitou a voz. Falta a outra pessoa tocar em Voz." : "Toque em Voz para ligar a conversa e o envio de músicas: a outra pessoa pode ver o endereço da sua internet." : (talk.other == 0 ? "" : "Do outro lado: voz de " + Talk.FILTERS[talk.other][1] + ". ") + (talk.shown && talk.rooms && !lan || !open.isEmpty() && !block.sees().isEmpty() ? "Ligação direta: a outra pessoa pode ver o endereço da sua internet." : "");
            if (voice) note(say, y + 271 + low / 2, 11.5f, w, 0xcc2a1510);
            boolean ok = me.getBoolean("ready"), own = false;
            for (Studio.Item s : studio.list()) own |= !s.empty();
            if (share && own) tips.offer("bloco");
            if (voice && p.length() > 1) tips.offer("voz");
            if (p.length() > 1 && !open.isEmpty()) button("Receber " + (open.size() == 1 ? "a música" : open.size() + " músicas") + ", " + Block.mb(sum), x + px, y + 280 + low, w - px - mw, 48, true, true, block::receive);
            else if (p.length() > 1) button(trying ? "Ligando o microfone..." : aiming ? "Ligando a câmera..." : ok ? "Esperar" : "Pronto", x + px, y + 280 + low, w - px - mw, 48, true, true, () -> {
                if (aiming || trying) return;
                if (!ok && me.optString("part").equals("voz") && canto != null) { trying = true; deaf = null; notice = ""; canto.listen(auto); }
                else if (!ok && handed() && hand.air == null) { aiming = true; notice = ""; hand.play(nowLanes(), Hand.PINCH); } else net.send(Online.msg("ready", "on", !ok));
            });
            stands.button(x + w - stand, y - ex + 10, stand);
            if (!crowd) button((up ? "Tela: " : "Outra tela: ") + Rival.NAMES[view].toLowerCase(), x, y - ex + 10, up ? 118 : 150, 30, false, false, this::deal);
            papos.bubble(x, up ? y - ex - 42 : y + 10, up ? w - 124 : 205, 1);      // por cima de tudo, uns segundos
        } catch (JSONException e) { leaveRoom(); }
    }

    /** Na sala com setas, quem toca sem elas. */
    private String arrowless(JSONObject q) {
        if (q.optString("way").equals("mao")) return ", com gestos";
        if (room.optString("hands").equals("mao") && q.optString("way").equals("toque")) return ", com os polegares";
        if (!room.optString("arrows").equals("com") || q.optString("way").equals("toque") || q.optString("way").equals("manche")) return "";
        return q.isNull("way") ? ", versão antiga" : ", sem setas";
    }
    private int aim(double x, double y) { return rules.armed == null || rules.armed.pull == null ? 0 : Thumbs.aim(rules.armed.pull, x, y); }
    /** Sala com mais de duas pessoas: plaquinhas miúdas, quatro por linha. */
    private void seats(JSONArray p, int you, int size, float x, float y, float w, final List<String> kinds) {
        float bw = (w - 12) / 4;
        for (int i = 0; i < size; i++) {
            float bx = x + i % 4 * (bw + 4), by = y + i / 4 * 24;
            JSONObject q = p.optJSONObject(i);
            boolean speaks = q != null && i != you && q.has("n") && talk.speaks(q.optInt("n"));
            a.rect(bx, by, bw, 22, q == null ? 0x142a1510 : speaks ? 0xaa3c7828 : q.optBoolean("ready") ? 0x553c7828 : 0x222a1510);
            if (q == null) { a.text("livre", bx + bw / 2, by + 11, 12, 0x992a1510, 0, false, false); continue; }
            if (i == you && kinds != null) {                // a minha plaquinha troca o instrumento
                final String plays = q.optString("part", Studio.PARTS[0]);
                button(null, bx, by, bw, 22, false, false, this::deal);
                a.text(a.fit("Você: " + (plays.equals("voz") ? "cantar" : Studio.name(plays)) + " ›", 12.5f, bw - 30), bx + 26, by + 11, 12.5f, Art.INK, -1, false, false);
                a.face(q.optString("pic"), bx + 1, by + 1, 20);
                continue;
            }
            a.face(q.optString("pic"), bx + 1, by + 1, 20);
            if (i != you && pals != null && pals.data.id != null && q.has("id")) zone(bx, by, bw, 22, () -> pals.see(q.optString("id")));
            a.text(a.fit(!q.optBoolean("online") ? "caiu" : i == you ? "Você" : Names.shown(p, i), 12.5f, bw - 30), bx + 26, by + 11, 12.5f, Art.INK, -1, false, false);
        }
    }

    /* Bloco: as mesmas opções e textos do #bloco da web */
    private String choose;                                  // escolhendo uma música: "" para o bloco, ou a id de quem usa a gravação daqui
    private int blockAt, blockPage;
    private void drawAsking() {
        float w = Math.min(560, vw - 14), half = Math.min(210, w / 2 - 22);
        card(w, 230, block.asking.optString("title"));
        List<String> l = Intro.lines(a, "Envie só o que você pode compartilhar. Vai direto para o aparelho de quem estiver na sala com você e fica guardada lá." + block.sees(), 14, w - 40);
        for (int i = 0; i < l.size(); i++) a.text(l.get(i), vw / 2, 130 + i * 18, 14, 0xff7a1f12, 0, false, false);
        button("Tudo bem", vw / 2 - half - 10, 210, half, 46, true, true, () -> block.agree(true));
        button("Agora não", vw / 2 + 10, 210, half, 46, false, false, () -> block.agree(false));
    }
    /** A música só está no outro aparelho: pergunta no meio da tela, uma vez por música. */
    private void drawTaking(List<JSONObject> l) {
        long sum = 0;
        StringBuilder names = new StringBuilder();
        for (JSONObject c : l) { sum += c.optLong("size"); names.append(names.length() > 0 ? ", " : "").append(c.optString("title")); }
        asking();
        boolean one = l.size() == 1, met = room.optBoolean("met");
        boolean up = tall();                                // em pé, um botão embaixo do outro
        float full = Math.min(520, vw - 44), x = vw / 2 - full / 2, y = card(Math.min(560, vw - 8), up ? met ? 326 : 380 : 270, one ? "Receber a música?" : "Receber " + l.size() + " músicas?");
        a.text(a.fit(names.toString(), 24, full), vw / 2, y + 76, 24, Art.RED, 0, true, false);
        List<String> t = Intro.lines(a, block.from() + " quer tocar com você. São " + Block.mb(sum) + ", direto do aparelho dessa pessoa, e " + (one ? "a música fica" : "elas ficam") + " em Minhas Músicas." + block.sees(), 15, full);
        for (int i = 0; i < Math.min(4, t.size()); i++) a.text(t.get(i), vw / 2, y + 112 + i * 20, 15, Art.INK, 0, false, false);
        float w = up ? full : met ? 256 : 168, by = y + 204, step = up ? 0 : w + 8, down = up ? 54 : 0;
        button("Receber", x, by, w, 48, true, true, block::receive);
        if (!met) button("Sempre receber", x + step, by + down, w, 48, false, false, () -> { block.take = true; host.save("take", "1"); block.receive(); });
        int last = met ? 1 : 2;
        button("Agora não", x + step * last, by + down * last, w, 48, false, false, () -> { for (JSONObject c : l) block.passed.add(c.optString("id")); focus = -1; });
    }
    private void drawBlock() {
        List<JSONObject> l = block.cards();
        if (l.isEmpty()) { screen = Screen.ROOM; return; }
        boolean up = tall();
        float full = Math.min(vw - 24, 720), ox = (vw - full) / 2, top = up ? -150 : 0, y0 = top + 54, h = 298, lw = up ? full : full * 0.52f, x = ox + 14, w = lw - 28, rx = up ? ox : ox + lw + 10, rw = up ? full : full - lw - 10, y1 = up ? y0 + h + 10 : y0, px = rx + 16, pw = rw - 32, half = (pw - 6) / 2;
        a.text(choose == null ? "Bloco" : choose.isEmpty() ? "Mais uma música" : "Tenho a minha gravação", ox + 6, top + 28, 28, Art.CREAM, -1, true, true);
        close(ox + full, top + 6, true, this::back);
        if (block.asking != null) { drawAsking(); return; }
        if (choose != null) {
            a.paper(ox, y0, full, h);
            List<Object> all = new ArrayList<>(studio.list());
            if (choose.isEmpty()) for (Library.Song s : lib.songs) if (s.root == null) all.add(s);
            if (all.isEmpty()) a.text("Você ainda não tem músicas em Minhas Músicas.", vw / 2, y0 + 100, 15, Art.INK, 0, false, false);
            int pages = Math.max(1, (all.size() + 9) / 10);
            blockPage = Math.min(blockPage, pages - 1);
            float cw = (full - 34) / 2;
            for (int i = blockPage * 10; i < Math.min(all.size(), blockPage * 10 + 10); i++) {
                final Object s = all.get(i);
                int k = i - blockPage * 10;
                String name = s instanceof Studio.Item ? ((Studio.Item) s).title + " (minha)" : ((Library.Song) s).title;
                button(a.fit(name, 15, cw - 16), x + k % 2 * (cw + 6), y0 + 14 + k / 2 * 44, cw, 38, false, false, () -> {
                    if (!choose.isEmpty()) { for (JSONObject c : block.cards()) if (c.optString("id").equals(choose)) block.mine(c, (Studio.Item) s); }
                    else if (s instanceof Studio.Item) block.put((Studio.Item) s);
                    else block.put(Online.msg("song", "id", ((Library.Song) s).id));
                    choose = null;
                });
            }
            if (pages > 1) {
                button("<", x, y0 + 250, 44, 32, false, false, () -> blockPage = Math.max(0, blockPage - 1));
                a.text(blockPage + 1 + " de " + pages, vw / 2, y0 + 266, 13, Art.INK, 0, false, false);
                button(">", ox + full - 58, y0 + 250, 44, 32, false, false, () -> blockPage = Math.min(pages - 1, blockPage + 1));
            }
            return;
        }
        blockAt = Math.min(blockAt, l.size() - 1);
        a.paper(ox, y0, lw, h);
        int rows = 6, page = blockAt / rows;
        for (int i = page * rows; i < Math.min(l.size(), page * rows + rows); i++) {
            JSONObject c = l.get(i);
            final int k = i;
            boolean on = i == blockAt;
            float y = y0 + 12 + (i - page * rows) * 40;
            button(null, x, y, w, 37, on, false, () -> blockAt = k);
            a.text(a.fit((i == block.pos() ? "> " : "") + (i + 1) + ". " + block.title(c), 15, w - 16), x + 8, y + 12, 15, on ? Art.CREAM : Art.INK, -1, false, false);
            a.text(a.fit(block.status(c), 11.5f, w - 16), x + 8, y + 28, 11.5f, on ? Art.CREAM : Art.INK, -1, false, false);
        }
        if (l.size() > rows) button(page == 0 ? "Mais músicas do bloco" : "Começo do bloco", x, y0 + h - 40, w, 30, false, false, () -> blockAt = page == 0 ? rows : 0);
        a.paper(rx, y1, rw, h);
        final JSONObject c = l.get(blockAt);
        final int at = blockAt;
        float y = y1 + 12;
        if (block.idea != null) {
            final JSONObject s = block.idea.optJSONObject("song");
            String[] t = a.wrap(block.idea.optString("name") + " sugere " + block.title(s) + ".", 14, pw);
            for (int i = 0; i < Math.min(2, t.length); i++) a.text(a.fit(t[i], 14, pw), px, y + 10 + i * 18, 14, Art.INK, -1, false, false);
            button("Pôr no bloco", px, y + 40, half, 34, true, true, () -> { block.idea = null; block.put(s); });
            button("Agora não", px + half + 6, y + 40, half, 34, false, false, () -> block.idea = null);
        } else if (block.host() && block.free()) {
            button("Subir", px, y, half, 34, false, false, () -> { if (at > 0) { block.move(at, -1); blockAt--; } });
            button("Descer", px + half + 6, y, half, 34, false, false, () -> { if (at + 1 < l.size()) { block.move(at, 1); blockAt++; } });
            button("Tocar esta", px, y + 40, half, 34, at == block.pos(), false, () -> net.send(Online.msg("set", "pos", at)));
            button("Tirar", px + half + 6, y + 40, half, 34, false, false, () -> block.remove(at));
        }
        boolean lost = Card.own(c) && !block.local.containsKey(c.optString("id"));
        if (lost) button("Tenho a minha gravação", px, y + 80, pw, 34, false, false, () -> { choose = c.optString("id"); blockPage = 0; });
        else button(block.host() ? "Mais uma música" : "Sugerir uma música", px, y + 80, pw, 34, false, false, () -> { choose = ""; blockPage = 0; });
        List<JSONObject> open = block.open();
        String say = block.notice;
        if (!open.isEmpty()) {
            long sum = 0;
            for (JSONObject o : open) sum += o.optLong("size");
            if (say.isEmpty()) say = "Vem direto do aparelho da outra pessoa e fica em Minhas Músicas." + block.sees();
            button("Receber " + (open.size() == 1 ? "1 música" : open.size() + " músicas") + ", " + Block.mb(sum), px, y + 120, pw, 38, true, true, block::receive);
        } else if (block.moving()) button(block.paused ? "Continuar o envio" : "Parar o envio", px, y + 120, pw, 38, false, false, () -> block.pause(!block.paused));
        String[] t = a.wrap(say, 12.5f, pw);
        for (int i = 0; i < Math.min(4, t.length); i++) a.text(a.fit(t[i], 12.5f, pw), rx + rw / 2, y + 174 + i * 16, 12.5f, 0xff7a1f12, 0, false, false);
    }

    private interface Turn { void by(int d); }
    /** Mesmos ajustes e textos do menu #voz da web. */
    private void drawVoice() {
        if (masks) { drawMasks(); return; }
        boolean up = tall();                                // em pé, os títulos vão para cima dos botões, e os ajustes para uma coluna só
        float w = up ? 404 : 560, x = vw / 2 - w / 2, y = card(w + 36, up ? 470 : 344, "Voz") + 46, top = y - 40, h = up ? w : (w - 8) / 2, mx = up ? 0 : 92, mw = up ? (w - 6) / 3 : 157, bar = up ? 226 : 280, bw = up ? 130 : 180;
        a.text(a.fit(talk.mic.isEmpty() ? talk.text : talk.mic, 14, w), vw / 2, y + 7, 14, 0xff7a1f12, 0, false, false);
        final String[][] m = {{"off", "Desligado"}, {"ptt", "Aperte para falar"}, {"auto", "Automático"}};
        a.text("Microfone", x + 9, y + (up ? 28 : 38), 16, Art.INK, -1, false, false);
        if (up) y += 22;
        int mode = talk.mode.equals("auto") ? 2 : talk.mode.equals("ptt") ? 1 : 0;
        if (talk.rooms) group(new String[] {m[0][1], m[1][1], m[2][1]}, mode, x + mx, y + 17, w - mx, Buttons.LEAST, k -> talk.mode(m[k][0]));
        else for (int i = 0; i < 3; i++) a.text(m[i][1], x + mx + i * mw + 77, y + 38, 14, 0x992a1510, 0, false, false);
        note("Use fone de ouvido: sem ele, a música volta pelo microfone. Nada é gravado.", y + 67, 12, w, 0xcc2a1510);
        if (up) y += 14;
        a.text("Limiar da voz automática", x + 9, y + 92, 16, Art.INK, -1, false, false);
        a.rect(x + bar, y + 86, bw, 12, 0x332a1510); a.rect(x + bar, y + 86, bw * talk.meter, 12, 0xff3c7828);
        a.rect(x + bar - 1 + bw * (talk.level - Talk.LOW) / (Talk.HIGH - Talk.LOW), y + 80, 3, 24, Art.RED);
        step(x, y + 76, w, d -> talk.level = Math.max(Talk.LOW, Math.min(Talk.HIGH, talk.level + d * 5)));
        a.text("Volume da voz", x + 9, y + 127, 16, Art.INK, -1, false, false);
        a.rect(x + bar, y + 121, bw, 12, 0x332a1510); a.rect(x + bar, y + 121, bw * talk.volume / 100f, 12, Art.RED);
        step(x, y + 111, w, d -> talk.volume = Math.max(0, Math.min(100, talk.volume + d * 10)));
        float rx = up ? x : x + h + 8, more = up ? 44 : 0;
        flip("Voz nas salas", many() ? "Ligar-se aos outros" : "Ligar-se à outra pessoa", talk.rooms, x, y + 147, h, () -> { talk.rooms = !talk.rooms; talk.apply(); });
        flip(many() ? "Silenciar os outros" : "Silenciar a outra", "Só para você", talk.mute, rx, y + 147 + more, h, () -> { talk.mute = !talk.mute; talk.apply(); });
        flip("Baixar a música", "Enquanto alguém fala", talk.lower, x, y + 191 + more, h, () -> { talk.lower = !talk.lower; talk.apply(); });
        flip("Limpar o som", "Tira ruído e eco", talk.clean, rx, y + 191 + more * 2, h, () -> { talk.clean = !talk.clean; talk.apply(); });
        float by = y + 235 + more * 2;
        button(null, x, by, w, 46, false, false, () -> { masks = true; focus = -1; });
        a.face(mask(talk.filter), x + 5, by + 3, 40);
        a.text(a.fit("Filtro: " + Talk.FILTERS[talk.filter][1], 16, w - 60), x + 54, by + 23, 16, Art.INK, -1, false, false);
        close(x + w + 6, top, this::stepBack);
    }
    private boolean masks;                                  // dentro da tela da voz, a escolha do filtro
    /** Único lugar que escolhe o rosto de cada filtro: na voz normal, é o da própria pessoa. */
    private String mask(int f) { return f == 0 ? pic : Talk.FILTERS[f][0]; }
    private void drawMasks() {
        float low = tall() ? 18 : 0, w = tall() ? 404 : 560, x = vw / 2 - w / 2, y = card(w + 36, 330 + low * 2, "Filtro da voz") + 46, bw = (w - 18) / 4;
        for (int i = 0; i < Talk.FILTERS.length; i++) {
            final int k = i;
            float bx = x + i % 4 * (bw + 6), by = y + 2 + i / 4 * 88;
            button(null, bx, by, bw, 82, talk.filter == i, false, () -> talk.pick(k));
            a.face(mask(i), bx + bw / 2 - 25, by + 5, 50);
            a.text(Talk.FILTERS[i][1], bx + bw / 2, by + 68, 15, talk.filter == i ? Art.CREAM : Art.INK, 0, false, false);
        }
        note(talk.mic.isEmpty() ? Talk.FILTERS[talk.filter][2] + ". O nome aparece para a outra pessoa." : talk.mic, y + 192, 14, w, 0xff7a1f12);
        y += low;
        button(talk.trial.equals("grava") ? "Fale agora..." : talk.trial.equals("toca") ? "Você fica assim" : "Ouvir como fico (3 s)", vw / 2 - 160, y + 210, 320, 46, !talk.trial.isEmpty(), false, () -> talk.trial(talk.trial.isEmpty()));
        close(x + w + 6, y - low - 40, () -> { talk.trial(false); masks = false; focus = -1; });
        a.text("Grava 3 segundos e toca só aqui, sem sair do aparelho.", vw / 2, y + 267, 12, 0xcc2a1510, 0, false, false);
    }
    private void step(float x, float y, float w, Turn go) {
        button("-", x + (tall() ? 178 : 230), y, 42, 32, false, true, () -> { go.by(-1); talk.apply(); });
        button("+", x + w - (tall() ? 42 : 90), y, 42, 32, false, true, () -> { go.by(1); talk.apply(); });
    }
    void flip(String name, String help, boolean on, float x, float y, float w, Runnable go) {
        button(null, x, y, w, 40, false, false, go);
        a.text(name, x + 9, y + 13, 16, Art.INK, -1, false, false);
        a.text(a.fit(help, 11.5f, w - 100), x + 9, y + 30, 11.5f, 0xcc2a1510, -1, false, false);
        a.rect(x + w - 80, y + 7, 72, 26, on ? Art.RED : 0x332a1510);
        a.text(on ? "Ligado" : "Desligado", x + w - 44, y + 20, 13.5f, on ? Art.CREAM : Art.INK, 0, false, false);
    }

    private void drawTogether() {
        final boolean cup = over != null && over.optBoolean("cup");
        JSONArray crew = over == null ? null : over.optJSONArray("players");
        if (crew == null || crew.length() < 3) { papos.button(vw - 132, 12, 118, 32); papos.bubble(14, 12, 300, 2); }      // com a turma, a folha toma a tela: o botão vai dentro dela
        if (cup && frameT > cupAt) { over = null; cups.open(); return; }      // a chave não espera
        if (over == null) { card(430, 110, many() ? "Esperando a turma terminar" : "Esperando a outra pessoa terminar"); button("Sair", vw / 2 - 60, 190, 120, 34, false, false, this::leaveRoom); return; }
        boolean team = over.optString("mode").equals("dupla"), dare = over.optString("mode").equals("desafio");
        String game = dare ? "desafio" : "duelo";
        JSONArray p = over.optJSONArray("players");
        if (p != null && p.length() > 2) { drawCrowd(p, team); return; }
        String win = over.isNull("winner") ? "" : over.optBoolean("won") || p.length() < 2 ? over.optString("winner") : Names.shown(p, 1 - over.optInt("you"));
        float x = vw / 2 - 190, y = card(430, 260, over.optBoolean("failed") ? headline : team ? "Eita dupla arretada!" : win.isEmpty() ? "Empate!" : over.optBoolean("won") ? "Você venceu o " + game + "!" : win + " venceu o " + game);
        if (cup && over.optBoolean("tie")) a.text(over.optBoolean("won") ? "Empate nos pontos: você passou, com menos erros" : "Empate nos pontos: passou quem errou menos", vw / 2, y + 68, 14.5f, Art.RED, 0, false, false);
        if (team) a.text(String.format(java.util.Locale.GERMANY, "%,d pontos", over.optLong("team")), vw / 2, y + 68, 22, Art.RED, 0, true, false);
        if (!over.isNull("total") && over.has("total")) a.text(String.format(java.util.Locale.GERMANY, "No bloco: %,d", over.optLong("total")), vw / 2, y + 86, 13, Art.INK, 0, false, false);
        boolean own = false;                                // alguém não tocou guitarra: diz o que cada um tocou
        for (int i = 0; p != null && i < p.length(); i++) own |= !p.optJSONObject(i).optString("part", Studio.PARTS[0]).equals(Studio.PARTS[0]);
        for (int i = 0; p != null && i < p.length(); i++) {
            JSONObject q = p.optJSONObject(i);
            float ry = y + 108 + i * 40;
            a.face(q.optString("pic"), x, ry - 17, 34, Names.wear(q.optJSONArray("wear")));
            a.text(a.fit(Names.shown(p, i), 17, 170), x + 42, own ? ry - 7 : ry, 17, Art.INK, -1, false, false);
            if (own) a.text(Studio.name(q.optString("part")), x + 42, ry + 10, 12, 0xcc2a1510, -1, false, false);
            a.text(String.format(java.util.Locale.GERMANY, "%,d", q.optLong("score")), x + 290, ry, 17, Art.INK, 1, false, false);
            a.text(q.optBoolean("left") ? "saiu" : q.optBoolean("failed") ? "apagou" : q.isNull("pct") ? "" : q.optInt("pct") + "%", x + 380, ry, 17, Art.INK, 1, false, false);
        }
        if (cup) { button("Ver a chave", x, y + 188, 380, 48, true, true, () -> { over = null; cups.open(); }); return; }
        JSONArray in = room == null ? null : room.optJSONArray("players");
        JSONObject other = in == null || in.length() < 2 ? null : in.optJSONObject(1 - room.optInt("you"));
        boolean see = other != null && other.has("id") && pals != null && pals.data.id != null, again = dare && other != null;
        button("Sair", x, y + 190, see ? 80 : 120, 44, false, false, this::leaveRoom);
        if (see) button("Ver perfil", x + 88, y + 190, 96, 44, false, false, () -> pals.see(other.optString("id")));
        float bx = see ? 192 : 130;
        if (room != null) button(over.optBoolean("more") ? "Próxima música" : again ? "Revanche" : "Voltar pra sala", x + bx, y + 188, 380 - bx, 48, true, true, () -> { over = null; screen = Screen.ROOM; if (again && !iReady()) ready(); });
    }

    /** Fim de partida com mais de duas pessoas: todas, na ordem da colocação. */
    private void drawCrowd(JSONArray p, boolean team) {
        List<Integer> order = new ArrayList<>();
        for (int i = 0; i < p.length(); i++) order.add(i);
        java.util.Collections.sort(order, (i, k) -> p.optJSONObject(i).optInt("place") - p.optJSONObject(k).optInt("place"));
        float x = vw / 2 - 190, y = card(430, 148 + p.length() * 24, over.optBoolean("failed") ? headline : team ? "Eita turma arretada!" : over.isNull("winner") ? "Empate!" : over.optBoolean("won") ? "Você venceu o duelo!" : Names.shown(p, order.get(0)) + " venceu o duelo");
        if (team) a.text(String.format(java.util.Locale.GERMANY, "%,d pontos", over.optLong("team")), vw / 2, y + 60, 19, Art.RED, 0, true, false);
        for (int n = 0; n < order.size(); n++) {
            int i = order.get(n);
            JSONObject q = p.optJSONObject(i);
            float ry = y + 84 + n * 24;
            if (i == over.optInt("you")) a.rect(x - 6, ry - 12, 392, 24, 0x553c7828);
            a.text(q.optInt("place") + "º", x + 20, ry, 15, Art.RED, 1, false, false);
            a.face(q.optString("pic"), x + 28, ry - 11, 22);
            a.text(a.fit(Names.shown(p, i), 15, 150), x + 56, ry, 15, Art.INK, -1, false, false);
            a.text(String.format(java.util.Locale.GERMANY, "%,d", q.optLong("score")), x + 300, ry, 15, Art.INK, 1, false, false);
            a.text(q.optBoolean("left") ? "saiu" : q.optBoolean("failed") ? "apagou" : q.isNull("pct") ? "" : q.optInt("pct") + "%", x + 380, ry, 15, Art.INK, 1, false, false);
        }
        float by = y + 82 + p.length() * 24;
        float bx = papos.can() ? 206 : 130;
        button("Sair", x, by, papos.can() ? 76 : 120, 44, false, false, this::leaveRoom);
        papos.button(x + 82, by, 118, 44);
        if (room != null) button(over.optBoolean("more") ? "Próxima música" : "Voltar pra sala", x + bx, by, 380 - bx, 44, true, true, () -> { over = null; screen = Screen.ROOM; });
    }

    /* o que a tela dos recordes pede (RecordsScreen) */
    void openRank() { if (song != null) records.open(song, diff, lanes); }
    boolean world() { return wan != null; }
    void askTop(JSONObject m) { notice = "Buscando... Se o servidor estava dormindo, leva até um minuto."; wan.ask(m); }
    String told() { return notice; }
    String me() { return name.isEmpty() ? nick : name; }
    String face() { return pic; }
}
