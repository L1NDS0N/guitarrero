package br.guitarrero;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Rect;
import android.graphics.Typeface;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.function.BooleanSupplier;
import javax.imageio.ImageIO;
import org.json.JSONArray;
import org.json.JSONObject;

/** App Android na JVM, com relógio e som de mentira: Check regras|jogo PASTA_ASSETS PASTA_FOTOS. */
public final class Check {
    /** O que GlStage faz com a tábua e os trilhos, ponto por ponto: cada peça tem cantos de x, y, u, v, cor e distância. */
    static void planks(Art a, float[] v, float vw, float vh) {
        Rect r = a.at("DECK");
        int k = 2, w = (int) vw * k, h = (int) vh * k;
        BufferedImage b = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
        for (int q = 0; q < v.length; q += 36) for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            float px = (x + 0.5f) / k, py = (y + 0.5f) / k;
            for (int[] t : new int[][] {{0, 9, 18}, {9, 27, 18}}) {
                float x0 = v[q + t[0]], y0 = v[q + t[0] + 1], x1 = v[q + t[1]], y1 = v[q + t[1] + 1], x2 = v[q + t[2]], y2 = v[q + t[2] + 1], d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
                float c1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / d, c2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / d, c0 = 1 - c1 - c2;
                if (d == 0 || c0 < 0 || c1 < 0 || c2 < 0) continue;
                c0 /= v[q + t[0] + 8]; c1 /= v[q + t[1] + 8]; c2 /= v[q + t[2] + 8];
                float z = c0 + c1 + c2, tu = (c0 * v[q + t[0] + 2] + c1 * v[q + t[1] + 2] + c2 * v[q + t[2] + 2]) / z, tv = (c0 * v[q + t[0] + 3] + c1 * v[q + t[1] + 3] + c2 * v[q + t[2] + 3]) / z;
                int p = a.atlas.img.getRGB(r.left + Math.min(r.width() - 1, (int) (tu * r.width())), r.top + (int) ((tv - Math.floor(tv)) * r.height()) % r.height()), o = 0xff;
                for (int s = 16; s >= 0; s -= 8) o = o << 8 | (int) ((p >> s & 255) * v[q + 4]);
                b.setRGB(x, y, o);
            }
        }
        a.image(new Bitmap(b), 0, 0, vw, vh, 255);
    }

    static File assets, out;
    static String server;
    static Mic ear;                                         // null: aparelho sem microfone
    static File vault;                                      // arquivo da conta; null: aparelho sem ela
    static void must(boolean ok, String what) { if (!ok) throw new AssertionError(what); }

    static final class Fake implements Sound {
        double pos; boolean on; int misses; String loaded; final List<String> fx = new ArrayList<>();
        int silence; public void load(String asset, File f, int s, Lift own) throws IOException { loaded = asset != null ? asset : f.getName(); silence = s; }
        public void start(int ms) { start(ms, 1); }
        float rate = 1; boolean slows = true; Runnable begins; public void start(int ms, float r) { if (begins != null) begins.run(); pos = ms; rate = r; on = true; }
        public boolean slows() { return slows; }
        boolean yields; public void pace(float r) { if (yields) rate = r; }      // só onde o jogo anda no relógio de verdade, como o da sala
        public void stop() { on = false; }
        public boolean playing() { return on; }
        public double position() { return pos; }
        public void duck(boolean d) { }
        boolean low; public void lower(boolean l) { low = l; }
        int navs, news; double rung = -1e9; public void fx(String n, float r, float v) { fx.add(n); if (n.startsWith("nav-")) { navs++; rung = now; if (n.equals("nav-certo") || n.equals("nav-erro")) news++; } }
        boolean night; public void ambience(boolean a) { night = a; } int theme; public void theme(int l) { theme = l; }
        final List<Integer> bar = new ArrayList<>(); public void lever(int way, int semis) { bar.add(way); }
        List<org.json.JSONArray> chains = new ArrayList<>(), demo; org.json.JSONObject amp, demoAmp; public void pedals(List<org.json.JSONArray> l, org.json.JSONObject a, boolean d) { chains = l; amp = a; } public void hear(List<org.json.JSONArray> l, org.json.JSONObject a, String p) { demo = l; demoAmp = a; timbre = p; }
        String timbre;
        final List<Integer> choir = new ArrayList<>(); public void choir(int s) { if (choir.isEmpty() || choir.get(choir.size() - 1) != s) choir.add(s); }
        boolean held; double leaned, bend; public void sway(boolean h, double b) { held = h; bend = b; } public void lean(double b) { leaned = b; }
        boolean wide; public void wide(boolean w) { wide = w; }
        // a prévia: o que foi pedido, em ordem, e um som que anda com o relógio do teste
        String peek; boolean peeking, hushed; int peekAt, peekTurn, slow; double peekT, now; final List<String> peeks = new ArrayList<>();
        public void peekOpen(int turn, String asset, File f) throws IOException { if (slow > 0) try { Thread.sleep(slow); } catch (InterruptedException e) { } synchronized (this) { if (turn < peekTurn) return; peekTurn = turn; peek = asset != null ? asset : f.getName(); peeking = false; } }
        public synchronized void peekAt(int ms) { peekAt = ms; peekT = now; peeking = true; peeks.add(peek); }
        public synchronized void peekPause() { peekAt = peekPos(); peeking = false; }
        public synchronized void peekClose(int turn) { if (turn != 0 && turn != peekTurn) return; peek = null; peeking = false; }
        public synchronized int peekPos() { return peeking ? peekAt + (int) (now - peekT) : peekAt; }
        public void hushNight(boolean on) { hushed = on; }
        final List<Integer> gestures = new ArrayList<>(); int turned; public void gesture(int k, double len) { gestures.add(k); } public void turn(double part, boolean won) { if (won) turned++; } public void cut() { gestures.add(0); }
    }

    /** Um aparelho: tela virtual de largura vw. */
    static boolean fresh;                                   // aparelho que nunca abriu o jogo
    static final String TIPS = "wifi letras bloco voz acorde notas disco opcoes controle midi cv.causo";
    static float high = 360;                                // alto da tela virtual: maior que a largura, aparelho em pé
    static final class Phone implements Game.Host, Library.Files {
        int detail; public int detail() { return detail; } public void detail(int want) { if (want >= 0) detail = want; }
        final Map<String, String> prefs; final Fake snd = new Fake(); final Game g; final BufferedImage img;      // miniatura: rápido, e passa por todo o desenho
        float vw, vh; final File own;
        long t = 1000; boolean quit;
        int figures, planks;
        boolean snap;                                       // só a foto pinta o quintal
        Phone(float vw, Map<String, String> prefs, File own, boolean photo) throws Exception {
            if (!fresh) { prefs.putIfAbsent("intro", "1"); prefs.putIfAbsent("tips", TIPS); prefs.putIfAbsent("diff", "1"); prefs.putIfAbsent("lanes", "4"); }      // o que fica guardado de quem já viu a apresentação e as dicas
            this.vw = vw; vh = high; this.prefs = prefs; this.own = own;
            JSONObject where = new JSONObject(Library.text(asset("atlas.json")));
            Art a = new Art(new Bitmap(ImageIO.read(new File(assets, "../teste/atlas.png"))), where,
                new Typeface(new File(assets, "GermaniaOne-Regular.ttf")), new Typeface(new File(assets, "Sancreek-Regular.ttf")));
            a.hud(new Bitmap(ImageIO.read(new File(assets, "../teste/hud.png"))), new JSONObject(Library.text(asset("hud.json"))));
            a.faces = new Bitmap(ImageIO.read(new File(assets, "../teste/retratos.png")));
            a.keeps = new Bitmap(ImageIO.read(new File(assets, "../teste/vida.png")));
            a.amps = new Bitmap(ImageIO.read(new File(assets, "../teste/amps.png")));
            a.stomps = new Bitmap(ImageIO.read(new File(assets, "../teste/pedais.png")));
            a.moons = new Bitmap(ImageIO.read(new File(assets, "../teste/luas.png")));
            a.drums = new Bitmap(ImageIO.read(new File(assets, "../teste/bateria.png")));
            a.mold = new Bitmap(ImageIO.read(new File(assets, "../teste/moldura.png")));
            a.pictures = new Bitmap(ImageIO.read(new File(assets, "../teste/opcoes.png")));
            a.signs = new Bitmap(ImageIO.read(new File(assets, "../teste/sinais.png")));
            a.names = new Names(Library.text(asset("nomes.json")));
            g = new Game(a, new Library(this), snd, this, server, new Phrases(Library.text(asset("phrases.json"))));
            if (Cena.pak_at() > 0) {                        // aqui quem pinta o quintal é a CPU, com as texturas do disco
                byte[] pak = Files.readAllBytes(new File(assets, "../../../web/assets/TEX.PAK").toPath());
                for (int i = 0; i < pak.length; i++) Cena.M.put(Cena.pak_at() + i, pak[i]);
                Yard.load(Files.readAllBytes(new File(assets, "cena.bin").toPath()), where);
            }
            g.stage(new Yard.Stage() {
                public boolean fair(int place) { FairCheck.place = place; return place > 0; }
                public void yard(int n, int w, float[] to) {
                    figures = n;
                    if (!snap) return;
                    if (Cena.fair() > 0 || Boolean.getBoolean("alta")) { if (Phone.this.vh > Phone.this.vw) a.rect(0, 0, Phone.this.vw, Phone.this.vh, 0xff000000 | Yard.OVER[Cena.fair() > 0 ? FairCheck.place : 0]); a.image(new Bitmap(FairCheck.paint(n, w, a.atlas.img, (int) to[2] * 2, (int) to[3] * 2)), to[0], to[1], to[2], to[3], 255); return; }
                    Cena.paint();
                    BufferedImage b = new BufferedImage(w, 240, BufferedImage.TYPE_INT_ARGB);
                    for (int i = 0, at = Cena.out_at(); i < w * 240; i++, at += 4) { int q = Cena.M.getInt(at); b.setRGB(i % w, i / w, q & 0xff00ff00 | (q & 255) << 16 | q >> 16 & 255); }
                    if (Phone.this.vh > Phone.this.vw) a.rect(0, 0, Phone.this.vw, Phone.this.vh, 0xff02030e);
                    a.image(new Bitmap(b), to[0], to[1], to[2], to[3], 255);
                }
                public void night(float from, float to) {
                    must(Phone.this.vh > Phone.this.vw, "breu com a tela deitada");
                    if (!snap) return;
                    for (float y = from; y < to; y += 2) a.rect(0, y, Phone.this.vw, 2, Art.alpha(0x090709, (y - from) / (to - from)));
                    a.rect(0, to, Phone.this.vw, Phone.this.vh - to, 0xff090709);
                }
                public boolean wood(float[] v) { planks++; if (snap) planks(a, v, Phone.this.vw, Phone.this.vh); return true; }
            });
            g.size(vw, vh);
            img = new BufferedImage((int) vw / 8, (int) vh / 8, BufferedImage.TYPE_INT_ARGB);
        }
        boolean sensing; public void motion(boolean on) { sensing = on; }
        final MemesCheck.Fake meme = new MemesCheck.Fake(); public Memes.Player memes() { return meme; }
        final Mic mic = ear; public Mic mic() { return mic; }
        boolean locked; Lan.Wifi wifi;                      // com ela, aparece a sala na Wi-Fi
        public Lan.Wifi wifi() { return wifi; }
        public Bitmap story(String name, int small) throws IOException { if (offline) throw new IOException("sem internet"); if (full) throw new OutOfMemoryError("cheio"); return new Bitmap(ImageIO.read(new File(assets, "../teste/causo/" + name + ".png"))); }
        void join() { wifi = new Lan.Wifi() { public String ip() { return "127.0.0.1"; } public void lock(boolean on) { locked = on; } }; }
        public InputStream asset(String n) throws IOException { return new FileInputStream(new File(assets, n)); }
        public boolean hasAsset(String n) { return new File(assets, n).isFile(); }
        public File own() { return own; }
        final File studio = studioDir != null ? studioDir : new File(out, "estudio-vazio");
        public File studio() { return studio; }
        List<Object[]> files = new ArrayList<>();
        public void pick(Game.Picked to) { for (Object[] f : files) to.got((File) f[0], (String) f[1], (String) f[2], (String) f[3]); }
        final Burn.Place disc = place; public Burn.Place place() { return disc; }
        volatile boolean holdPcm;                             // segura o disco de PS1 no meio de uma música
        volatile boolean held;                                // e já chegou nela
        volatile boolean hold;                                // segura a conversão no começo, para o teste agir durante ela
        volatile boolean offline;                             // sem internet para baixar o separador
        volatile boolean full;                                // sem memória para os desenhos da história
        final List<String> heard = new ArrayList<>(), by = new ArrayList<>();       // by: os pedidos ao segundo gerador, que aqui escreve as mesmas notas sem as cinco últimas
        volatile JSONArray tune;                              // a melodia da voz de quem canta na gravação; null: ninguém canta
        int stems = -1;                                     // a faixa de cada instrumento: quantas amostras depois da gravação; -1: não vem; -2: de outra; -3: ilegível
        volatile int reused;                                  // quantas vezes as faixas guardadas serviram
        private void stem(File f, String k, Studio.Band all) throws IOException {
            byte[] b = Files.readAllBytes(f.toPath()), o = new byte[stems == -3 ? 10 : b.length];
            for (int i = 0; i < o.length; i++) { int j = i - 2 * stems; o[i] = stems < 0 ? (byte) (i * 7919 >> 5) : j < 0 ? 0 : b[j]; }
            File to = new File(out, "faixa-" + k + ".ogg");
            Files.write(to.toPath(), o); all.stems.put(k, to);
        }
        public Studio.Decoder decoder() { return new Studio.Decoder() { // de mentira: o arquivo já é PCM, e cada instrumento sai com as notas da banda toda; voz, com nada
            public Studio.Band band(File f, List<String> want, JSONObject was, Studio.Kept kept, List<String> by, Studio.Says p) throws IOException, Transcriber.Refused {
                heard.addAll(want); Phone.this.by.addAll(by);
                if (offline && kept == null) return null;
                if (kept != null) { reused++; for (File k : kept.files.values()) if (!k.isFile()) throw new IOException("faixa guardada: " + k); }
                Transcriber.Mono m = decode(f, v -> p.at(v * 0.6f, "Separando os instrumentos"));
                Studio.Band all = new Studio.Band();
                try {
                    for (String k : want) if (!k.equals("voz") || tune != null) { all.charts.put(k, tuned(Transcriber.run(m.out, m.n, Studio.LEAD, v -> p.at(0.6f + v * 0.4f, "Escrevendo as notas")), was).put("length_ms", (int) (m.n * 1000L / Transcriber.RATE) + Studio.LEAD).putOpt("melody", tune)); if (by.contains(k)) for (int n = 0; n < 4; n++) { JSONArray l = all.charts.get(k).getJSONArray("notes").getJSONArray(n); for (int i = 0; i < 5; i++) l.remove(l.length() - 1); } }
                    if (kept == null && stems != -1) for (String k : Studio.PARTS) if (!k.equals("teclado") || want.contains(k)) { all.names.add(k); if (k.equals("voz") && tune == null) all.quiet.add(k); else stem(f, k, all); }
                } catch (org.json.JSONException e) { throw new IOException(e); }
                return all;
            }
            // Como cifra.js: diz que os acordes são dele e mantém os que a pessoa corrigiu, aqui os de nome diferente na mesma hora
            private JSONObject tuned(JSONObject c, JSONObject was) {
                JSONArray l = c.getJSONArray("chords"), old = was == null ? new JSONArray() : was.getJSONArray("chords"), mended = new JSONArray();
                for (int i = 0; i < l.length(); i++) for (int j = 0; j < old.length(); j++) if (old.getJSONArray(j).getInt(0) == l.getJSONArray(i).getInt(0) && !old.getJSONArray(j).getString(1).equals(l.getJSONArray(i).getString(1))) {
                    l.getJSONArray(i).put(1, old.getJSONArray(j).getString(1)); mended.put(l.getJSONArray(i).getInt(0));
                }
                JSONArray own = was == null ? null : was.optJSONArray("mended");      // e o que ela pôs onde não havia troca entra no lugar
                for (int i = 0; own != null && i < own.length(); i++) if (!(" " + mended.join(" ") + " ").contains(" " + own.getInt(i) + " ")) {
                    java.util.TreeMap<Integer, String> all = new java.util.TreeMap<>();
                    for (int j = 0; j < l.length(); j++) all.put(l.getJSONArray(j).getInt(0), l.getJSONArray(j).getString(1));
                    for (int j = 0; j < old.length(); j++) if (old.getJSONArray(j).getInt(0) == own.getInt(i)) all.put(own.getInt(i), old.getJSONArray(j).getString(1));
                    l = new JSONArray(); for (Map.Entry<Integer, String> e : all.entrySet()) l.put(new JSONArray().put(e.getKey().intValue()).put(e.getValue()));
                    c.put("chords", l); mended.put(own.getInt(i));
                }
                if (mended.length() > 0) c.put("mended", mended);
                return c.put("cifra", Studio.CIFRA);
            }
            public void pcm(File f, Library.Progress p, Studio.Pcm to) throws IOException, Transcriber.Refused { while (holdPcm) try { Thread.sleep(5); } catch (InterruptedException e) { throw new IOException(e); } DiscCheck.pcm(f, p, to); }
            public Transcriber.Mono decode(File f, Library.Progress p) throws IOException, Transcriber.Refused {
            while (hold) try { held = true; Thread.sleep(5); } catch (InterruptedException e) { throw new IOException(e); }
            byte[] b = Files.readAllBytes(f.toPath());
            if (b.length < 1000) throw new Transcriber.Refused("O aparelho não abriu este arquivo.");
            short[] s = new short[b.length / 2], st = new short[s.length * 4];
            java.nio.ByteBuffer.wrap(b).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(s);
            for (int i = 0; i < st.length; i++) st[i] = s[i / 4];         // estéreo a 44100, para passar pela conversão de taxa
            Transcriber.Mono m = new Transcriber.Mono(10, Studio.MAX_SECONDS * Transcriber.RATE);
            for (int i = 0; i < st.length; i += 4608) m.add(java.util.Arrays.copyOfRange(st, i, Math.min(st.length, i + 4608)), Math.min(4608, st.length - i), 2, 44100);
            return m;
        } }; }
        public File cache() { return new File(out, cache); }
        public String load(String k, String d) { return prefs.getOrDefault(k, d); }
        public void save(String k, String v) { synchronized (prefs) { prefs.put(k, v); } }
        public void quit() { quit = true; }
        static boolean camera;                              // aparelho com câmera
        final boolean eye = camera; HandCheck.Page page0;
        public boolean camera() { return eye; }
        public Hand.Wire hand(Hand h) { return page0 = new HandCheck.Page(h); }
        static Eyes.Lens lens; final Eyes.Lens glass = lens; // a câmera do leitor nativo; sem ela, a página
        public Eyes.Lens lens() { return glass; }
        byte[] net; public byte[] palms(String n, Hand.Load l) throws IOException { l.at(1, false); return net != null ? net : Files.readAllBytes(new File("web/assets/mao/" + n).toPath()); }
        final List<JSONObject> said = new ArrayList<>(); int pcm; boolean web, shut;
        public Talk.Wire wire(Talk t) {
            if (!web) return null;
            shut = false;
            return new Talk.Wire() { public void run(String s) { said.add(new JSONObject(s)); } public void pcm(byte[] b) { must(b.length == 1764, "20 ms de voz: " + b.length); pcm++; } public void close() { shut = true; } };
        }
        String version = "dev", page = "", refuse; byte[] installed;
        public String version() { return version; }
        Falls falls = new Falls(null, "1.0"); public Falls falls() { return falls; }
        public String device() { return "Teste Um, Android 14 (34), 8 núcleos"; }
        public boolean midi() { return !prefs.containsKey("semmidi"); }
        public void browse(String u) { page = u; }
        public Bitmap picture(File f, long at, int n) {
            try { byte[] all = Files.readAllBytes(f.toPath()); BufferedImage i = ImageIO.read(new java.io.ByteArrayInputStream(all, (int) at, n)); return i == null ? null : new Bitmap(i); } catch (IOException e) { throw new RuntimeException(e); }
        }
        public String install(File f) { try { installed = Files.readAllBytes(f.toPath()); } catch (IOException e) { throw new RuntimeException(e); } f.delete(); return refuse; }
        final List<String> logs = new ArrayList<>(); String copied = "";
        final List<Job> jobs = new java.util.concurrent.CopyOnWriteArrayList<>(); final List<String> told = new java.util.concurrent.CopyOnWriteArrayList<>();      // o que Away mostraria com o jogo fora da tela
        long ring; boolean may = true; int asked;            // a hora marcada para o próximo aviso, a licença e quantas vezes foi pedida
        public void ring(long at) { ring = at; }
        public boolean mayTell() { return may; }
        public void askTell() { asked++; }
        public void tell(String to, String title, String text) { told.add(title + " | " + text); }
        public void begin(Job j) { must(!jobs.contains(j), "o mesmo trabalho duas vezes"); jobs.add(j); }
        public void end(Job j, String title, String text) { must(jobs.contains(j), "acabou sem começar"); told.add(title == null ? "" : title + " | " + text); jobs.remove(j); }
        public void log(String s) { logs.add(s); }
        final File safe = vault; public File vault() { return safe; }
        static volatile int fetched; static volatile boolean cut;
        public Bitmap piece(String f) throws java.io.IOException { fetched++; if (cut) throw new java.io.IOException("sem internet"); return new Bitmap(ImageIO.read(new File(assets, "../teste/oficina/" + f.replace(".webp", ".png")))); }
        File ears; public File ears() { return ears; }
        public Map<String, ?> all() { return prefs; }
        public void drop(java.util.Collection<String> keys) { prefs.keySet().removeAll(keys); }
        public void copy(String s) { copied = s; }
        final List<int[]> buzz = new ArrayList<>();
        public void buzz(int ms, float force) { buzz.add(new int[] {(int) snd.pos, ms}); }
        String typed = "";
        public void ask(String title, String now, int max, Game.Answer to) { to.got(typed); }
        Game.Answer typing; public boolean type(String now, float[] box, Game.Answer to) { typing = now == null ? null : to; return false; }
        String pasted = ""; public void write(String title, Game.Answer to) { to.got(pasted); } public void text(Game.Answer to) { to.got(pasted); }
        void step(int ms) {
            t += ms;
            if (snd.on) snd.pos += ms * snd.rate;
            snd.now = t;
            draw(img, 0.125f); shown = g.screen;
            if (due != null) { Runnable r = due; due = null; r.run(); }
        }
        void draw(BufferedImage i, float k) {
            Canvas c = new Canvas(i);
            c.scale(k, k);
            g.frame(c, t);
            must(c.depth() == 0, "save sem restore");
        }
        void tap(float x, float y) {
            if (due != null || !MUTE.contains(g.screen)) step(0);      // o som do gesto de antes sai um quadro depois; este não gasta tempo
            Game.Screen from = g.screen; Game.Button b = g.at(x / g.zoom, y / g.zoom - g.lift); int had = snd.navs, told = snd.news; double last = snd.rung; rolling = snd.playing(); boolean on = g.clicks.volume() > 0;
            Game.Screen was = shown;                         // o teste que troca de tela por dentro toca antes de ela aparecer
            g.touch(0, x, y, 0); step(16); g.touch(0, x, y, 2); step(16);
            Game.Screen to = g.screen;
            due = () -> { if (from == was && g.screen == to && (snd.navs > had || snd.now - last > 2 * Clicks.GAP)) heard(from, b, snd.navs - had, snd.news - told, on); };      // o som sai no quadro seguinte ao do toque; dois toques colados podem valer um som só
        }
        private Runnable due; private boolean rolling; private Game.Screen shown;
        /** Os sons do menu (#189), em toda tela por onde qualquer teste passe: botão tocado, um som, e um só; na partida, nenhum. */
        private void heard(Game.Screen from, Game.Button b, int n, int news, boolean on) {
            if (from == Game.Screen.PLAY && g.screen == from) { must(n == 0, "som de menu na partida"); return; }
            if (b == null || !on || MUTE.contains(from) || MUTE.contains(g.screen)) return;
            if (from == Game.Screen.EDITOR && n == 0 && (b.text == null || rolling || snd.playing())) return;       // a linha do tempo não é botão; e com a música soando o editor também se cala
            if (n == 0 || n - news > 1) mute.add(from + " -> " + g.screen + ", \"" + b.text + "\": " + n + " sons"); else rang.add(from);      // o recado de um arquivo que acabou de entrar, ou não, tem o seu
        }
        /** A conversão corre em tempo real, noutra thread: com a máquina cheia, 400 quadros passam antes dela. Por isso o limite é também de relógio. */
        void until(BooleanSupplier ok, int ms, String what) throws Exception { long end = System.nanoTime() + 60_000_000_000L; for (int i = 0; (i < 400 || System.nanoTime() < end) && !ok.getAsBoolean(); i++) { step(ms); Thread.sleep(3); } must(ok.getAsBoolean(), what + ", ficou em " + g.screen); }
        void shot(String n) throws IOException {
            int k = Integer.getInteger("foto", 2);         // tools/opcoes_art.py pede maior
            BufferedImage i = new BufferedImage((int) (vw * k), (int) (vh * k), BufferedImage.TYPE_INT_ARGB);
            snap = true;
            draw(i, k);
            snap = false;
            ImageIO.write(i, "png", new File(out, n + ".png"));
        }
    }

    /** Opções pelo menu; um ajuste, tocando no assunto e no valor dele; e sair em Voltar. */
    /** Toque numa tábua do Início, de cima para baixo. */
    static void plank(Phone p, int i) { float[] at = p.g.home.planks.get(i); press(p, at[0], at[1]); }
    /** Toque num atalho do Início: Campanha, Torneios, Jogadores e Quintal, os que houver. */
    static void square(Phone p, int i) { float[] at = p.g.home.squares.get(i); press(p, at[0], at[1]); }
    /** Toque num botão pelo que está escrito nele. */
    static void on(Phone p, String text) {
        p.step(16);
        for (Game.Button b : p.g.buttons) if (text.equals(b.text)) { press(p, b.x + b.w / 2, b.y + b.h / 2); return; }
        List<String> all = new ArrayList<>(); for (Game.Button b : p.g.buttons) all.add(b.text);
        must(false, "sem o botão " + text + " em " + p.g.screen + ": " + all);
    }
    /** Em Minhas Músicas, a janela de arrumar uma delas, pelo caminho da pessoa: a lista, o perfil, Arrumar; sem notas, direto da lista. */
    static void fix(Phone p, String title) {
        for (int i = 0; i < 2; i++) p.step(16);
        on(p, title); p.step(16);
        if (p.g.screen == Game.Screen.SONGS) on(p, "Arrumar");
        p.step(16);
        must(has(p, "Nome") && has(p, "Subir"), "arrumar " + title);
    }
    static void back(Phone p) { p.g.key(Game.Key.BACK); p.step(16); p.step(16); }
    /** Na entrada das salas: o nome, abrir uma sala e entrar na de alguém, pela internet ou pela Wi-Fi. */
    static void nick(Phone p) { p.step(16); on(p, p.g.nick()); }
    static void host(Phone p) { p.step(16); on(p, has(p, "Criar sala") ? "Criar sala" : "Abrir sala na Wi-Fi"); }
    static void enter(Phone p) { p.step(16); on(p, has(p, "Com código") ? "Com código" : "Na mesma Wi-Fi"); }
    static boolean has(Phone p, String text) { for (Game.Button b : p.g.buttons) if (text.equals(b.text)) return true; return false; }
    /** Do Início, ou de onde se está na escolha, até uma música: o perfil dela. */
    static void song(Phone p, String title) {
        if (p.g.screen == Game.Screen.MENU) { p.step(16); plank(p, 0); }
        must(p.g.screen == Game.Screen.SONGS, "abrir as músicas, ficou em " + p.g.screen);
        for (int i = 0; i < 4 && p.g.steps.at != Steps.COVERS; i++) { p.g.key(Game.Key.BACK); p.step(16); }
        for (Library.Song s : p.g.shown()) if (s.title.equals(title)) p.g.song = s;       // a fileira anda até ela
        for (int i = 0; i < 60; i++) p.step(16);
        on(p, title);
        must(p.g.song.title.equals(title) && p.g.steps.at == Steps.SHEET, "um toque escolhe a música: " + p.g.song.title);
    }
    /** O cartão de um instrumento, de cantar ou de tocar com gestos, na música que está escolhida. */
    static void part(Phone p, String name) { cards(p); on(p, name); }
    static void cards(Phone p) {
        p.step(16);
        must(p.g.screen == Game.Screen.SONGS, "a escolha da música, ficou em " + p.g.screen);
        if (p.g.steps.at == Steps.COVERS) { for (int i = 0; i < 60; i++) p.step(16); on(p, p.g.song.title); }
        if (p.g.steps.at == Steps.DIFF) { p.g.key(Game.Key.BACK); p.step(16); }
        if (p.g.steps.at == Steps.SHEET) on(p, "Avançar");
        p.step(16);
        must(p.g.steps.at == Steps.PART, "o passo do instrumento");
    }
    static void openOptions(Phone p) { p.step(16); plank(p, p.g.optionsLine()); must(p.g.screen == Game.Screen.OPTIONS, "abrir as opções, ficou em " + p.g.screen); }
    /** Da página da pessoa, em Personalizar, a Pedaleira ou Meus botões. */
    static void custom(Phone p, String name) { p.g.person.open(LifeScreen.CUSTOM); p.step(16); on(p, name); p.step(16); }
    static void option(Phone p, String key) {
        float[] f = subject(p, key);
        press(p, f[2], f[3]);
    }
    /** O assunto de um ajuste, sem mexer nele. */
    static float[] subject(Phone p, String key) {
        float[] f = p.g.panel.find(p.vw / p.g.zoom, key);
        must(f != null, key + " não aparece em Opções");
        press(p, f[0], f[1]);
        return p.g.panel.find(p.vw / p.g.zoom, key);
    }
    /** Toca num ponto da folha, também com a tela em pé. */
    static void press(Phone p, float x, float y) { p.tap(x * p.g.zoom, (y + p.g.lift) * p.g.zoom); }
    static void shutOptions(Phone p) { press(p, p.g.panel.find(p.vw / p.g.zoom, "split")[0], p.g.upright() ? -154 : 27); }

    /** Cores dos acordes iguais às da web. */
    static void chords(File f) throws Exception {
        JSONArray all = new JSONArray(new String(Files.readAllBytes(f.toPath()), "UTF-8"));
        JSONArray l = all.getJSONArray(0), want = all.getJSONArray(1), seen = all.getJSONArray(2);
        int[] ms = new int[l.length()]; String[] n = new String[ms.length];
        for (int i = 0; i < ms.length; i++) {
            ms[i] = l.getJSONArray(i).getInt(0); n[i] = l.getJSONArray(i).getString(1);
            must(Chords.color(n[i]) == want.getInt(i), n[i] + ": " + Integer.toHexString(Chords.color(n[i])) + " x " + Integer.toHexString(want.getInt(i)));
        }
        Chords c = new Chords(ms, n);
        for (int i = 0; i < seen.length(); i++) must(c.board(i * 37) == seen.getInt(i), "cor da esteira em " + i * 37 + " ms");
        JSONArray tips = all.getJSONArray(4);
        for (int i = 0; i < tips.length(); i++) must(new JSONArray(c.guesses(i)).toString().equals(tips.getJSONArray(i).toString()), "palpites de " + n[i] + ": " + c.guesses(i) + " x " + tips.getJSONArray(i));
        System.out.println("  ok   acordes: " + ms.length + " cores iguais às da web");
    }

    /** Gesto, faíscas e brasas iguais aos da web. */
    static void embers(File f) throws Exception {
        JSONArray all = new JSONArray(new String(Files.readAllBytes(f.toPath()), "UTF-8"));
        Ember.Bit b = new Ember.Bit();
        double most = 0;
        for (int k = 0; k < all.length(); k++) {
            JSONArray w = all.getJSONArray(k);
            double t = w.getDouble(0);
            List<Double> got = new ArrayList<>(java.util.Arrays.asList(Ember.push(t), Ember.flicker(t)));
            for (int i : new int[] {0, 1, 2, 3, 5, 6}) { Ember.spark(t, i, b); got.add(b.x); got.add(b.y); got.add(b.size); Ember.rise(t, i, b); got.add(b.x); got.add(b.y); got.add(b.size); }
            for (int i = 0; i < got.size(); i++) must(Math.abs(got.get(i) - w.getDouble(i + 1)) < 1e-6, "brasa " + k + " campo " + i);
            must(got.get(0) >= 0 && got.get(0) <= 1, "gesto fora do caminho");
            most = Math.max(most, got.get(0));
        }
        must(most > 0.99, "o gesto não chega ao fim: " + most);
        System.out.println("  ok   brasas: gesto e faíscas iguais aos da web");
    }

    /** O que está pintado na barra do topo, num número só. */
    static double bar(Past b) {
        double a = 0;
        for (int c = 0; c < Past.COLS; c++) { b.sum(c); a = a * 0.9 + b.tall; for (int k = 0; k < b.parts; k++) a += (b.lane[k] + 2) * b.till[k]; }
        return a;
    }
    /** Sons do erro: dois gritos juntos, o quarto espera, a corda só com 30 seguidas, e sair cala tudo. */
    static void cries() {
        final List<String> out = new ArrayList<>(); final Set<Integer> cut = new HashSet<>(); final float[] vol = {0};
        Cries c = new Cries(new Cries.Out() {
            public int play(String n, float r, float v) { out.add(n); if (n.startsWith("miss")) vol[0] += v; return out.size(); }
            public void stop(int id) { cut.add(id); }
        });
        c.miss(0, 1, true); c.miss(200, 1, true); must(out.size() == 2 && out.get(0).equals("wrong") && out.get(1).startsWith("miss"), "intervalo " + out);
        c.miss(500, 1, true); must(c.cries(560) == 2 && cut.isEmpty(), "dois gritos ao mesmo tempo");
        c.miss(960, 1, true); must(c.cries(970) == 3 && vol[0] <= 1.001f, "três gritos, volume " + vol[0]);
        Cries d0 = new Cries(null);
        Random rnd = new Random(4); String was0 = ""; int plain = 0; Set<String> seen = new HashSet<>();
        for (int i = 0; i < 2000; i++) { String s = d0.scream(rnd.nextDouble(), rnd.nextDouble(), rnd.nextDouble()); must(!s.split("-")[0].equals(was0.split("-")[0]), "o mesmo grito duas vezes: " + s); seen.add(was0 = s); if (!s.contains("-")) plain++; must(new File(assets, "sfx/" + s + ".ogg").isFile(), "falta o som " + s); }
        must(seen.size() == 24 && plain > 900 && plain < 1100, "gritos: " + seen.size() + ", sem filtro " + plain);
        Cries d = new Cries(new Cries.Out() { public int play(String n, float r, float v) { return 1; } public void stop(int id) { } });
        for (int t = 0; t < 9000; t += 450) { d.miss(t, 0.9f, true); must(d.cries(t) <= 3, "gritos demais"); }
        int was = out.size(); c.miss(5000, 1, false); must(out.size() == was + 1 && out.get(was).equals("wrong"), "sem grito, só a nota errada");
        c.snap(6000); c.hush(); must(cut.contains(out.size()) && c.cries(6001) == 0, "sair cala");
        c.end(7000, "cem", 0.55f); c.hush(); must(out.get(out.size() - 1).equals("cem") && cut.contains(out.size()), "sair do resultado cala a música do fim");
        for (int n : new int[] {29, 30}) {
            Rules.Note[] l = new Rules.Note[40];
            for (int i = 0; i < l.length; i++) l[i] = new Rules.Note(1000 + i * 500, 0, 0, 1 << i % 4);
            final List<String> said = new ArrayList<>();
            Rules r = new Rules(l, 3, 4, false, null, new Rules.Events() { public void hit() { } public void miss() { said.add("miss"); } public void snap() { said.add("snap"); } public void star() { } public void say(String s) { } public void phrase(String s) { } public void cast(String s) { } });
            for (int i = 0; i < n; i++) { r.step(l[i].ms, l[i].mask, l[i].mask, 0); r.step(l[i].ms + 50, 0, 0, 0); }
            must(r.combo == n && said.isEmpty(), "sequência " + r.combo);
            for (int t = l[n].ms; t < l[n].ms + 200; t += 20) r.step(t, 0, 0, 0);
            must(said.equals(n < 30 ? Arrays.asList("miss") : Arrays.asList("snap", "miss")), n + " seguidas: " + said);
        }
    }
    static void rules(File script) throws Exception {        // mesmo roteiro de toques na versão web e aqui
        int spun = 0;
        JSONArray all = new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.getJSONObject(i);
            JSONArray n = o.getJSONArray("notes"), steps = o.getJSONArray("steps"), want = o.getJSONArray("want");
            Rules.Note[] notes = new Rules.Note[n.length()];
            for (int k = 0; k < notes.length; k++) { JSONArray a = n.getJSONArray(k); notes[k] = new Rules.Note(a.getInt(0), a.getInt(1), a.getInt(2), a.getInt(3)); }
            int[][] moves = o.isNull("moves") ? null : new int[o.getJSONArray("moves").length()][4];
            if (moves != null) for (int k = 0; k < moves.length; k++) for (int q = 0; q < 4; q++) moves[k][q] = o.getJSONArray("moves").getJSONArray(k).getInt(q);
            if (!o.isNull("touch")) Thumbs.fit(notes, o.getInt("lanes"), o.getInt("diff"), o.getJSONObject("touch").getBoolean("split"), o.getJSONObject("touch").getBoolean("easy"), o.getJSONObject("touch").optBoolean("flat"), o.getJSONObject("touch").optBoolean("pins"), moves);
            List<Integer> felt = new ArrayList<>();
            if (!o.isNull("touch") && o.getJSONObject("touch").has("slide") && o.getJSONObject("touch").getBoolean("split") && o.getInt("diff") > 1) {
                JSONArray b = o.getJSONArray("beats"), r = o.getJSONArray("bars");
                int[] at = new int[b.length()]; boolean[] bar = new boolean[at.length];
                for (int k = 0; k < at.length; k++) at[k] = b.getInt(k);
                for (int k = 0; k < r.length(); k++) bar[r.getInt(k)] = true;
                JSONObject t = o.getJSONObject("touch");
                if (t.getBoolean("moons")) Moons.orbit(notes, at, bar, o.getInt("lanes"), o.getInt("diff"), o.isNull("climax") ? null : MoonsCheck.spans(o.getJSONArray("climax")));
                if (t.getBoolean("slide")) Thumbs.glides(notes, o.getInt("lanes"), moves);
                if (t.getBoolean("tie")) Thumbs.ties(notes, o.getInt("lanes"), moves);
                for (Rules.Note k : notes) if (k.moon > 0) spun++;
            }
            JSONArray beats = o.getJSONArray("beats"), bars = o.getJSONArray("bars"), wantFelt = o.getJSONArray("felt");
            double[] now = {0};
            Feel feel = new Feel((ms, k) -> { felt.add((int) now[0]); felt.add(ms); });
            int beat = 0;
            Props props = new Props();
            long fresh = 7;
            Rules r = new Rules(notes, o.getInt("diff"), o.getInt("lanes"), o.getBoolean("auto"), null, new Rules.Events() { public void hit() { } public void miss() { } public void star() { } public void say(String s) { } public void phrase(String s) { } public void cast(String s) { } });
            r.stick = o.getBoolean("stick"); r.bare = o.getBoolean("bare");
            Past past = new Past(r, o.getInt("len"));
            for (int k = 0, w = 0; k < steps.length(); k++) {
                JSONArray s = steps.getJSONArray(k);
                r.step(s.getDouble(0), s.getInt(1), s.getInt(2), s.getInt(4));
                if (s.getInt(3) != 0) r.star();
                now[0] = s.getDouble(0);
                while (beat + 1 < beats.length() && beats.getInt(beat + 1) <= now[0]) beat++;
                feel.step(beat, beats.getInt(beat), bars.toList().contains(beat), now[0], r);
                props.step(now[0], r, s.getInt(5) == 1);
                past.step();
                for (int c : past.dirty) fresh = (fresh * 31 + c + 1) % 1000003;
                if (k % 50 != 49) continue;
                JSONArray e = want.getJSONArray(w++);
                double cords = 0, ends = 0, offs = 0;
                for (Rules.Note q : notes) offs += q.off * (q.ms % 7 + 1);
                for (Rules.Note q : notes) if (q.end != null) for (double x : q.end) ends += Math.max(0, x);
                for (int l = 0; l < r.lanes; l++) cords = cords * 3 + r.cord[l] + r.cordAt[l] / 1000;
                double[] got = {r.hits, r.misses, r.combo, r.score, r.rock, r.sp, r.spOn ? 1 : 0, r.mult(), r.stars(), r.gone.size(), r.slipFlash, cords, props.fire, props.logs, props.cock, props.gold, props.coins.size(), props.face, props.arm, props.swing, props.phase, props.drape, props.level, props.needle, props.glow(r), ends, offs, fresh, bar(past)};
                for (int j = 0; j < got.length; j++) must(Math.abs(got[j] - e.getDouble(j)) < 1e-6, "roteiro " + i + " passo " + k + " campo " + j + ": " + got[j] + " x " + e.getDouble(j));
            }
            must(felt.toString().equals(wantFelt.toList().toString()), "vibração do roteiro " + i + " diferente da web");
        }
        must(spun > 8, "luas no roteiro: " + spun);
        System.out.println("  ok   regras: iguais às da web em " + all.length() + " roteiros, com " + spun + " luas no toque");
    }

    /** Tocador de mentira a 20 quadros por segundo: leitura em degraus, engasgos, saltos e leituras ruins. */
    static void clock() {
        for (int step : new int[] {1, 20, 23, 46}) for (int jump : new int[] {0, 30, 45, 60, 79, 81, 320, -45, -60, -320}) {
            Random r = new Random(step * 1000 + jump);
            Clock c = new Clock();
            long t = 5000, off = 0, worst = 0, since = -1;
            c.start(0, t);
            for (int i = 0; i < 700; i++) {
                t += 40 + r.nextInt(21);
                double music = t - 5000 - 90 + (i > 200 ? jump : 0);        // sai do lugar no quadro 200
                int said = (int) (Math.floor(music / step) * step);
                if (i > 300 && i % 97 == 0) said += r.nextBoolean() ? 400 : -400;       // leitura ruim, sozinha
                c.read(Math.max(0, said), t);
                double e = Math.abs(c.at(t) - music);
                if (i < 40) continue;
                if (e > 40) { if (since < 0) since = t; worst = Math.max(worst, t - since); } else since = -1;
                if (i > 215) off = Math.max(off, (long) e);
            }
            must(worst <= 200 && off <= 25 + step / 2, "relógio, degrau " + step + ", salto " + jump + ": " + worst + " ms fora, desvio " + off);
        }
        // Som que para de andar uma ou duas vezes, também em aparelho lento
        int[][] stalls = {{0, 180, 0, 0}, {0, 470, 0, 0}, {0, 240, 500, 740}};
        int runs = 0;
        for (int frame : new int[] {16, 45, 85}) for (int step : new int[] {1, 23, 46}) for (int[] s : stalls) for (int seed = 0; seed < 40; seed++, runs++) {
            Random r = new Random(seed);
            Clock c = new Clock();
            long t = 5000;
            double music = -90;
            c.start(0, t);
            while (t < 12000) {
                int dt = frame - frame / 4 + r.nextInt(frame / 2 + 1);
                t += dt;
                long k = t - 6400;
                if (!(k > s[0] && k < s[1] || k > s[2] && k < s[3])) music += dt;
                c.read((int) Math.max(0, Math.floor(music / step) * step), t);
            }
            must(c.longest <= 250 && Math.abs(c.at(t) - music) < 50, "relógio engasgado, quadro " + frame + ", degrau " + step + ", paradas " + s[1] + "/" + s[3] + ": " + c.longest + " ms fora, no fim " + (int) (c.at(t) - music));
        }
        // A tela para no meio da largada, quando o jogo troca de qualidade, e o som pode parar junto
        for (int frame : new int[] {16, 45, 85}) for (int gap : new int[] {300, 600, 1100}) for (int lost : new int[] {0, 60, 200, 600}) for (int early : new int[] {0, 60}) for (int seed = 0; seed < 20; seed++, runs++) {
            Random r = new Random(seed);
            Clock c = new Clock();
            long t = 5000, since = -1, off = 0;
            double music = -90;
            boolean done = false;
            c.start(0, t);
            while (t < 9000) {
                int dt = frame - frame / 4 + r.nextInt(frame / 2 + 1);
                boolean stop = !done && t > 6500;
                if (stop) { dt = gap; done = true; }
                t += dt;
                music += stop ? dt - Math.min(lost, gap) : dt;
                if (!done && t > 6500) music -= early;      // já vinha saindo do lugar quando a tela parou
                c.read((int) Math.max(0, Math.floor(music / 23) * 23), t);
                if (t < 6400) continue;
                if (Math.abs(c.at(t) - music) > 60) { if (since < 0) since = t; off = Math.max(off, t - since); } else since = -1;
            }
            must(c.longest <= 250 && off <= 250, "relógio depois da tela parada, quadro " + frame + ", parada " + gap + ", som perdeu " + lost + ": " + c.longest + " e " + off + " ms fora");
        }
        System.out.println("  ok   relógio: 40 engasgos, saltos e leituras ruins, no máximo 200 ms fora; " + runs + " paradas do som ou da tela, no máximo 250");
    }

    /** Vibra na batida e no erro, escreve o "IUUUH!" e desliga na pausa. */
    static void silent() throws Exception {
        Phone p = new Phone(800, new HashMap<>(), null, true);
        p.step(16);
        openOptions(p);
        option(p, "silent");
        must("1".equals(p.prefs.get("silent")) && p.buzz.isEmpty() && p.g.feel.on && p.g.feel.hum, "ligar no menu");
        p.step(16);
        p.shot("opcoes");
        String[] all = {"bar", "lyrics", "chords", "tint", "strings"};
        for (String k : all) { option(p, k); must("0".equals(p.prefs.get(k)), "desligar " + k); }
        for (String k : all) option(p, k);
        shutOptions(p);
        must(p.g.screen == Game.Screen.MENU, "fechar as opções");
        p.buzz.clear();
        for (Library.Song x : p.g.lib.songs) if (x.id.equals("coco-do-lobisomem")) p.g.song = x;
        p.g.begin();
        p.until(() -> p.g.screen == Game.Screen.PLAY, 1, "tocar");
        int[] beats = p.g.chart.beats;
        while (p.snd.pos < 2700) p.step(16);
        p.g.pad(0, true); p.step(16); p.g.pad(0, false);
        do p.step(16); while (p.g.feel.light(p.snd.pos) < 0.5f && p.snd.pos < 7000);
        p.shot("sem-ouvir");
        while (p.snd.pos < 7000) p.step(16);
        int pulse = 0, strong = 0, miss = 0;
        for (int[] b : p.buzz) {
            if (b[1] == 200) { miss++; continue; }
            if (b[1] != 45 && b[1] != 22) continue;
            pulse++;
            if (b[1] == 45) strong++;
            boolean ok = false;
            for (int t : beats) ok |= b[0] >= t - 20 && b[0] - t <= 170;
            must(ok, "vibração em " + b[0] + " fora da batida");
        }
        must(pulse >= 8 && strong > 0 && strong < pulse && miss > 0, pulse + " batidas, " + strong + " fortes, " + miss + " erros");
        p.g.pause();
        p.step(16);
        p.shot("sem-ouvir-pausa");
        p.tap(300, (360 - 286) / 2f + 14 + 178);
        option(p, "buzz");
        shutOptions(p);
        must(p.g.screen == Game.Screen.PAUSE, "voltar das opções para a pausa");
        must("0".equals(p.prefs.get("buzz")) && !p.g.feel.on, "desligar na pausa");
        p.g.key(Game.Key.BACK); p.step(16);                      // a música só se abre no fogo azul com a opção ligada (#50)
        must(p.g.screen == Game.Screen.PLAY && !p.snd.wide, "a música aberta sem fogo azul");
        p.g.rules.sp = Rules.SP_MAX; p.g.rules.spOn = true; p.step(16); must(p.snd.wide, "fogo azul sem abrir a música");
        p.g.pause(); p.step(16); p.tap(300, (360 - 286) / 2f + 14 + 178); option(p, "wide"); shutOptions(p);
        must("0".equals(p.prefs.get("wide")), "desligar o som aberto");
        p.g.key(Game.Key.BACK); p.step(16); p.step(16); must(p.g.rules.spOn, "o fogo azul acabou na pausa"); must(!p.snd.wide, "a música se abriu com a opção desligada");
        int[] n = {0};
        Feel f = new Feel((ms, k) -> n[0]++);
        f.on = true;
        for (int t = 0; t < 10000; t += 16) f.step(t / 250, t / 250 * 250, t / 250 % 4 == 0, t, null);
        must(n[0] > 15 && n[0] <= 30, "pulsos em 10 s: " + n[0]);
        System.out.println("  ok   sem ouvir: " + pulse + " batidas no tempo, erro escrito e desliga na pausa");
    }

    /** Mesmas notas da web, e o caminho inteiro: escolher, converter, organizar, tocar, reabrir e apagar. */
    private static short[] shorts(File f) throws Exception {
        byte[] b = Files.readAllBytes(f.toPath());
        short[] s = new short[b.length / 2];
        java.nio.ByteBuffer.wrap(b).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(s);
        return s;
    }
    static void studio(File raw) throws Exception {
        for (String f : new String[] {"coco-do-lobisomem", "baiao-do-quintal"}) {
            short[] s = shorts(new File(raw, f + ".raw"));
            JSONObject o = Transcriber.run(s, s.length, 2000, v -> true);
            must(new JSONArray().put(o.get("beats")).put(o.get("bars")).put(o.get("notes")).put(o.get("chords")).toString().equals(new String(Files.readAllBytes(new File(raw, f + ".web").toPath()), "UTF-8")), f + ": notas diferentes da web");
        }
        for (int rate : new int[] {8000, 22050, 44100, 48000}) {
            Transcriber.Mono m = new Transcriber.Mono(10, 1 << 24);
            m.add(new short[rate * 2 * 3], rate * 2 * 3, 2, rate);
            must(Math.abs(m.n - 22050 * 3) < 3, "taxa " + rate + ": " + m.n);
        }
        // Aparelho que não separa os instrumentos (Android antigo, pouca memória, sem internet): a duração sai do próprio som
        File lone = new File(out, "estudio-antigo");
        if (lone.exists()) for (File d : new File[] {new File(lone, "charts"), lone}) for (File f : d.listFiles()) f.delete();
        final short[] pcm = shorts(new File(raw, "coco-do-lobisomem.raw"));
        Studio old = new Studio(lone);
        File copy = new File(lone, "entra.tmp");
        Files.write(copy.toPath(), new byte[10]);
        Studio.Item one = old.add(copy, "Antiga", "", Studio.TAB, "a|10", (f, p) -> { Transcriber.Mono m = new Transcriber.Mono(10, 1 << 24); m.add(pcm, pcm.length, 1, Transcriber.RATE); return m; }, (v, w) -> true, false, java.util.Arrays.asList("guitarra", "baixo"));
        must(one.length == (int) (pcm.length * 1000L / Transcriber.RATE) + Studio.LEAD && one.gen == Transcriber.WHOLE && one.part.equals("guitarra"), "duração sem o separador: " + one.length + " ms");
        must(new Studio(lone).list().get(0).length == one.length, "duração guardada");
        File dir = new File(out, "estudio");
        if (dir.exists()) { for (File d : new File[] {new File(dir, "charts"), dir}) for (File f : d.listFiles()) f.delete(); }
        Map<String, String> prefs = new HashMap<>();
        Phone q = phone(dir, prefs);
        File[] copies = new File[3];
        for (int i = 0; i < 3; i++) copies[i] = new File(dir, "entra" + i + ".tmp");
        Files.copy(new File(raw, "coco-do-lobisomem.raw").toPath(), copies[0].toPath());
        Files.copy(new File(raw, "baiao-do-quintal.raw").toPath(), copies[1].toPath());
        Files.write(copies[2].toPath(), new byte[10]);
        q.files.add(new Object[] {copies[0], "Zé - Forró_da Vó.mp3", null, null});
        q.files.add(new Object[] {copies[1], "x.mp3", "Baião Novo", "Trio"});
        q.files.add(new Object[] {copies[2], "ruim.mp3", null, null});
        q.step(16);
        plank(q, 1);                                   // Pôr minhas músicas
        must(q.g.screen == Game.Screen.STUDIO, "abrir o estúdio");
        q.shot("estudio-vazio");
        on(q, "Escolher músicas");
        q.step(16);
        must(q.g.parts.asking() && !q.g.studio.busy, "perguntar os instrumentos antes de escutar");
        q.tap(400 + 100, 30 + 79); q.step(16);              // Baixo também
        q.shot("estudio-instrumentos");
        q.tap(400 + 100, 30 + 262);                         // Escutar
        final Phone w = q;
        w.step(16); must(w.g.queue.open, "escolher leva à fila");
        w.until(() -> !w.g.studio.busy, 16, "converter");
        w.step(16); w.shot("fila-acabada"); w.g.key(Game.Key.BACK); w.step(16);
        must(w.g.screen == Game.Screen.STUDIO && !w.g.queue.open, "voltar da fila fica no Estúdio");
        must(w.g.studio.status.equals("2 músicas prontas para tocar. ruim: O aparelho não abriu este arquivo."), w.g.studio.status);
        w.typed = "Festa";
        fix(w, "Baião Novo"); on(w, "Nova"); w.step(16);
        on(w, "Subir"); w.step(16);
        List<Studio.Item> l = w.g.studio.list();
        must(l.get(0).title.equals("Baião Novo") && l.get(0).tab.equals("Festa") && l.get(1).title.equals("Forró da Vó") && l.get(1).artist.equals("Zé"), "organizar");
        w.shot("estudio-arrumar"); back(w); back(w); w.shot("estudio");
        must(w.heard.size() == 6 && "guitarra,baixo".equals(prefs.get("partes")), "instrumentos pedidos: " + w.heard + prefs);
        parts(w, dir, l.get(0));
        w.g.auto = true;
        w.g.toMenu(); w.step(16); plank(w, 1); fix(w, "Baião Novo"); on(w, "Tocar");
        w.until(() -> w.g.screen == Game.Screen.PLAY, 16, "tocar a música do estúdio");
        must(w.snd.silence == 2000 && w.g.song.title.equals("Baião Novo") && w.snd.loaded.startsWith("meu-"), "áudio do estúdio");
        while (w.g.screen == Game.Screen.PLAY) {
            w.step(33);
            if (w.snd.pos <= 9000 || w.snd.pos >= 9034) continue;
            w.shot("estudio-jogo");
            w.g.pause(); w.step(16);                        // corrige o acorde de agora e continua
            int k = Math.max(0, w.g.chart.raw.at(9000));
            String was = w.g.chart.raw.name[k], to = w.g.chart.raw.guesses(k).get(0);
            w.tap(400 + 100, 37 + 14 + 178); w.step(16);
            w.tap(400 - 190 + 30, 37 + 14 + 128); w.step(16);
            must(!was.equals(to) && w.g.chart.raw.name[k].equals(to), "acorde corrigido: " + was + " por " + w.g.chart.raw.name[k]);
            w.shot("acorde");
            w.tap(400, 37 + 14 + 174); w.step(16);          // e nos outros iguais
            must(!java.util.Arrays.asList(w.g.chart.raw.name).contains(was), "todos os " + was);
            w.tap(400 + 100, 37 + 14 + 226); w.step(16);
            w.tap(400 + 100, 37 + 14 + 226); w.step(16);
            must(w.g.screen == Game.Screen.PLAY, "continuar depois de corrigir");
            Library.Song mine = null;
            for (Library.Song z : w.g.lib.songs) if (z.id.equals(w.g.song.id)) mine = z;
            must(w.g.lib.chart(mine).raw.name[k].equals(to), "acorde guardado");
        }
        must(w.g.rules.hits == w.g.rules.notes.length && w.g.rules.notes.length > 80, "robô: " + w.g.rules.hits + "/" + w.g.rules.notes.length);

        Files.write(new File(dir, "sobra.tmp").toPath(), new byte[10]);
        Phone r = phone(dir, prefs);                        // app aberto de novo
        must(!new File(dir, "sobra.tmp").exists(), "sobra de conversão ficou");
        must(new ArrayList<>(r.g.lib.categories.values()).equals(java.util.Arrays.asList("Forró do Quintal", "Festa", "Minhas músicas")), "abas: " + r.g.lib.categories);
        must(r.g.lib.songs.size() == 7 && r.g.lib.songs.get(5).title.equals("Baião Novo"), "ordem no catálogo");
        r.step(16);
        plank(r, 1);
        for (String t : new String[] {"Baião Novo", "Forró da Vó"}) { fix(r, t); on(r, "Apagar"); r.step(16); on(r, "Cancelar"); r.step(16); must(r.g.studio.list().size() > 0 && has(r, "Subir"), "desistir de apagar"); on(r, "Apagar"); r.step(16); on(r, "Apagar"); r.step(16); }
        must(r.g.queue.files().size() == 1, "o som da que não entrou fica para tentar de novo"); r.g.queue.show(); r.step(16); r.tap(150, 324); r.step(16);       // Limpar a lista
        must(r.g.studio.list().isEmpty() && r.g.lib.songs.size() == 5 && dir.listFiles().length == 2 && new File(dir, "charts").list().length == 0, "apagar");
        System.out.println("  ok   estúdio: notas iguais às da web; escolher, converter, organizar, tocar, reabrir e apagar");
    }
    /** Trocar de instrumento e fazer um que ficou para depois, pela tela; cada um com o próprio recorde. */
    private static void parts(Phone w, File dir, Studio.Item x) throws Exception {
        must(x.part.equals("guitarra") && x.others.keySet().toString().equals("[baixo]") && !x.stale(), "guitarra e baixo prontos, o resto para depois: " + x.others.keySet());
        String guitar = x.chart, bass = x.others.get("baixo").chart;
        w.g.auto = false;
        fix(w, x.title); on(w, "Instrumento: Guitarra  >"); w.step(16);
        must(w.g.parts.of == x, "abrir o cartão dos instrumentos");
        w.shot("instrumentos");
        w.tap(400 + 100, 30 + 76 + 18); w.step(16);         // Baixo
        must(x.part.equals("baixo") && x.chart.equals(bass) && x.others.get("guitarra").chart.equals(guitar), "trocar para o baixo");
        must(w.g.lib.songs.get(5).map().equals(x.id + "~0.baixo"), "recorde do baixo é outro: " + w.g.lib.songs.get(5).map());
        w.g.song = w.g.lib.songs.get(5); w.g.parts.shut(); w.g.go(Game.Screen.SONGS); w.step(16); w.shot("instrumento-na-lista");
        part(w, "Outro"); w.step(16); must(w.g.screen == Game.Screen.SONGS && w.g.parts.of == x, "a lista dos instrumentos, na escolha da música"); w.shot("instrumento-lista");
        w.tap(400 - 100, 30 + 76 + 18); w.step(16);         // Guitarra: troca e fecha
        must(!w.g.parts.open(), "escolher fecha a lista");
        must(x.part.equals("guitarra") && x.chart.equals(guitar) && w.g.song.id.equals(x.id) && w.g.song.part.isEmpty(), "trocar na lista: " + x.part);
        Library.Chart two = w.g.lib.both(w.g.song);
        must(two.all.get("guitarra").toString().equals(two.notes.toString()) && two.all.get("baixo").toString().equals(new JSONObject(Library.text(new FileInputStream(new File(dir, bass)))).getJSONArray("notes").toString()), "o disco leva os dois");
        part(w, "Baixo"); w.step(16); must(x.part.equals("baixo") && w.g.song.part.equals("baixo"), "e de volta: " + x.part);
        w.g.go(Game.Screen.STUDIO); w.g.parts.open(x); w.step(16);
        w.tap(400 - 100, 30 + 76 + 42 + 18); w.step(16);    // Fazer bateria: pergunta, e desistir não faz nada
        w.shot("instrumento-pergunta"); must(!w.g.studio.busy, "fez sem perguntar"); w.tap(400 - 100, 30 + 266); w.step(16); must(!w.g.studio.busy && w.g.parts.of == x, "Agora não");
        w.tap(400 - 100, 30 + 76 + 42 + 18); w.step(16); w.tap(400 + 100, 30 + 266);
        w.until(() -> x.has("bateria"), 16, "fazer a bateria"); w.step(16);
        must(x.part.equals("baixo") && !x.has("teclado"), "as notas de agora continuam valendo");
        w.offline = true;
        w.tap(400 + 100, 30 + 76 + 42 + 18); w.step(16); w.tap(400 + 100, 30 + 266); w.until(() -> w.heard.contains("teclado") && !w.g.studio.busy, 16, "pedir o teclado sem internet");
        w.step(50); w.shot("instrumentos-sem-internet");
        must(!x.has("teclado"), "sem internet não inventa notas");
        w.offline = false;
        File dir2 = new File(out, "instrumentos");          // reaberto: tudo continua lá
        StudioCheck.copy(dir, dir2);
        Studio again = new Studio(dir2);
        Studio.Item y = again.list().get(0);
        must(y.part.equals("baixo") && y.others.keySet().toString().equals("[guitarra, bateria]") && new File(dir2, "charts").list().length == 5, "reabrir: " + y.others.keySet() + java.util.Arrays.toString(new File(dir2, "charts").list()));
        Phone r = phone(dir2, new HashMap<>(w.prefs));
        Studio.Item z = r.g.studio.list().get(0);
        z.gen = 2; r.g.studio.update(z, r.decoder(), (v, t) -> true, false);
        must(z.rev == 1 && z.chart.endsWith(".baixo.1.json") && z.others.get("guitarra").rev == 0 && z.others.get("guitarra").gen == Transcriber.GEN, "atualizar só mexe nas notas velhas: " + z.chart);
        r.g.studio.undo(z); r.g.studio.use(z, "guitarra");
        must(z.rev == 0 && z.chart.equals(guitar), "a guitarra volta como estava");
        r.g.studio.addPart(z, "teclado", r.decoder(), (v, what) -> true); r.g.studio.use(z, "teclado");       // pelo cartão das notas, com notas antigas: ele pergunta o instrumento
        z.gen = 2; z.others.get("guitarra").gen = 2; r.g.screen = Game.Screen.STUDIO; r.g.redo.open(z); r.step(16);
        r.tap(400, 30 + 162); r.until(() -> !r.g.redo.busy() && z.rev == 1, 16, "atualizar pelo cartão");      // o teclado e a guitarra, numa escuta só
        must(z.part.equals("teclado") && !z.stale() && !z.back.isEmpty() && z.others.get("guitarra").rev == 1 && !z.others.get("guitarra").back.isEmpty() && z.others.get("baixo").rev == 2, "todos os velhos se atualizam de uma vez");
        r.g.redo.of = null; r.g.studio.use(z, "guitarra");
        r.offline = true;
        File in = new File(dir2, "semrede.tmp");
        Files.copy(r.g.studio.audio(z).toPath(), in.toPath());
        Studio.Item o = r.g.studio.add(in, "Sem rede", "", "Festa", "s|1", r.decoder(), v -> true);
        must(o.stale() && o.gen == Transcriber.WHOLE && !o.empty(), "sem internet sai do jeito antigo e oferece atualizar");
        must(o.length == z.length, "duração sem internet: " + o.length + ", e não " + z.length);
        w.g.parts.back(); w.g.studio.use(x, "guitarra"); w.g.changed(); w.step(16);
    }
    static Phone phone(File dir, Map<String, String> prefs) throws Exception { return phone(dir, prefs, 800); }
    static Phone phone(File dir, Map<String, String> prefs, int vw) throws Exception { studioDir = dir; try { return new Phone(vw, prefs, null, true); } finally { studioDir = null; } }
    static File studioDir;
    static Burn.Place place;                                // null: aparelho sem onde guardar o disco de PS1

    /** As redes que separam os instrumentos: baixa uma vez, confere a soma, não guarda a que veio errada ou pela metade. */
    static void nets() throws Exception {
        File dir = new File(out, "redes");
        if (dir.listFiles() != null) for (File f : dir.listFiles()) f.delete();
        byte[] b = new byte[50000];
        new Random(3).nextBytes(b);
        StringBuilder s = new StringBuilder();
        for (byte x : java.security.MessageDigest.getInstance("SHA-256").digest(b)) s.append(String.format("%02x", x));
        String sum = s.toString();
        int[] asked = {0};
        String[] path = {""};
        byte[][] give = {b}, old = {b};
        com.sun.net.httpserver.HttpServer h = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        h.createContext("/", x -> { asked[0]++; path[0] = x.getRequestURI().getPath(); boolean bad = path[0].startsWith("/fora") || path[0].startsWith("/cheio") && asked[0] < 3; byte[] out = path[0].startsWith("/velho") ? old[0] : give[0]; x.sendResponseHeaders(bad ? 500 : 200, bad ? -1 : out.length); if (!bad) x.getResponseBody().write(out); x.close(); });
        h.start();
        String[] was = Nets.sites;
        String site = "http://127.0.0.1:" + h.getAddress().getPort();
        Nets.sites = new String[] {site + "/fora/", site + "/"};
        try {
            must(java.util.Arrays.equals(pull(Nets.open(dir, "voz", b.length, sum), 1 << 20), b) && asked[0] == 2, "baixar do segundo endereço");
            must(java.util.Arrays.equals(pull(Nets.open(dir, "voz", b.length, sum), 1 << 20), b) && asked[0] == 2, "guardada, não baixa de novo");
            must(Nets.kept(dir, "voz", b.length, sum) && !Nets.kept(dir, "voz", b.length + 1, sum) && !Nets.kept(dir, "baixo", b.length, sum) && Nets.note(true).get("X-Guardado").equals("1"), "dizer à página que já estava guardada");
            Set<String> said = new java.util.HashSet<>();
            for (String k : new String[] {"rede", "parou", "formato", "velho"}) said.add(Studio.noBand(k));
            must(said.size() == 4 && Studio.noBand("rede").contains("internet") && !Studio.noBand("parou").contains("internet"), "cada causa com a sua frase: " + said);
            String other = "0" + sum.substring(1).replace('a', 'b');
            try { pull(Nets.open(dir, "voz", b.length, other), 1 << 20); must(false, "soma errada"); } catch (java.io.IOException e) { /* é o esperado */ }
            must(dir.list().length == 0, "soma errada não fica guardada, e a versão velha sai");
            pull(Nets.open(dir, "voz", b.length, sum), 20000);
            must(dir.list().length == 0, "pela metade não fica guardada");
            must(java.util.Arrays.equals(pull(Nets.open(dir, "mao/motor.wasm", b.length, sum), 1 << 20), b) && path[0].equals("/mao/motor.wasm") && new File(dir, "motor.wasm." + sum.substring(0, 12)).delete(), "leitor de mãos: " + path[0]);
            java.nio.file.Files.write(new File(dir, "rua.webp.de-antes").toPath(), new byte[9]);
            must(java.util.Arrays.equals(pull(Nets.open(dir, "causo/rua-e37ac21c.webp", b.length, sum), 1 << 20), b) && path[0].equals("/causo/rua-e37ac21c.webp") && dir.list().length == 1 && new File(dir, "rua.webp." + sum.substring(0, 12)).delete(), "desenho da história: o nome traz a soma, e o de antes sai do aparelho: " + path[0]);
            give[0] = java.util.Arrays.copyOf(b, 40000);
            try { pull(Nets.open(dir, "voz", b.length, sum), 1 << 20); must(false, "menor que o combinado"); } catch (java.io.IOException e) { must(path[0].endsWith("/ouvido/voz.net") && dir.list().length == 0, "menor não fica guardada"); }
            give[0] = new byte[60000];
            try { pull(Nets.open(dir, "voz", b.length, sum), 1 << 20); must(false, "maior que o combinado"); } catch (java.io.IOException e) { must(dir.list().length == 0, "maior não fica guardada"); }
            Nets.sites = new String[] {site + "/cheio/"}; give[0] = b; asked[0] = 0;
            must(java.util.Arrays.equals(pull(Nets.open(dir, "outra", b.length, sum), 1 << 20), b) && asked[0] == 3, "insistir com o endereço ocupado: " + asked[0]);
            // o primeiro endereço ainda serve outra versão, do mesmo tamanho ou não: vale o seguinte, e o outro não atrasa mais
            byte[] other2 = b.clone(); other2[9]++;
            for (byte[] stale : new byte[][] {other2, new byte[60000]}) {
                give[0] = b; old[0] = stale; asked[0] = 0; Nets.sites = new String[] {site + "/velho/", site + "/"};
                must(java.util.Arrays.equals(Nets.all(dir, "oficina/boi.webp", b.length, sum), b) && path[0].equals("/oficina/boi.webp") && asked[0] == 2, "outra versão no primeiro endereço: " + asked[0]);
                must(new File(dir, "boi.webp." + sum.substring(0, 12)).delete() && dir.list().length == 1, "só a versão certa fica: " + java.util.Arrays.toString(dir.list()));
                Nets.sites = new String[] {site + "/velho/"};
                for (int k = 0; k < 2; k++) try { Nets.all(dir, "oficina/boi.webp", b.length, sum); must(false, "só a versão errada"); } catch (java.io.IOException e) { /* é o esperado */ }
                old[0] = b; must(java.util.Arrays.equals(Nets.all(dir, "oficina/boi.webp", b.length, sum), b), "o endereço atualizou: volta a valer");
                new File(dir, "boi.webp." + sum.substring(0, 12)).delete();
            }
            // Wi-Fi com página de login: todos respondem outra coisa, uma pergunta a cada um e desiste na hora
            for (byte[] page : new byte[][] {other2, new byte[900]}) for (int k = 0; k < 2; k++) {
                old[0] = page; asked[0] = 0; Nets.sites = new String[] {site + "/velho/1/", site + "/velho/2/", site + "/velho/3/"};
                long from = System.nanoTime();
                try { Nets.all(dir, "oficina/boi.webp", b.length, sum); must(false, "página de login no lugar do desenho"); } catch (java.io.IOException e) { /* é o esperado */ }
                must(asked[0] == 3 && System.nanoTime() - from < 900000000L, "página de login: " + asked[0] + " pedidos, " + (System.nanoTime() - from) / 1000000 + " ms");
            }
            // e no https ela atende com o certificado dela: também desiste na hora, mas insiste se um dos endereços só está ocupado
            com.sun.net.httpserver.HttpsServer gate = stranger();
            try {
                String login = "https://127.0.0.1:" + gate.getAddress().getPort();
                Nets.sites = new String[] {login + "/1/", login + "/2/", login + "/3/"};
                long spent = 0;
                for (int k = 0; k < 2; k++) {                // a primeira vez ainda carrega o TLS do Java
                    long from = System.nanoTime();
                    try { Nets.all(dir, "oficina/boi.webp", b.length, sum); must(false, "certificado de outro"); } catch (javax.net.ssl.SSLException e) { /* é o esperado */ }
                    spent = (System.nanoTime() - from) / 1000000;
                }
                must(spent < 900, "certificado da página de login: " + spent + " ms");
                old[0] = b; asked[0] = 0; Nets.sites = new String[] {login + "/1/", site + "/cheio/"};
                must(java.util.Arrays.equals(Nets.all(dir, "oficina/boi.webp", b.length, sum), b) && asked[0] == 3, "um com certificado errado e o outro ocupado: " + asked[0]);
            } finally { gate.stop(0); }
            Nets.sites = was; Nets.pin("nada"); must(Nets.sites == was, "commit que não é commit");
            Nets.pin(sum.substring(0, 40)); must(Nets.sites.length == 3 && Nets.sites[2].endsWith("/" + sum.substring(0, 40) + "/web/assets/"), "o commit do aplicativo por último: " + Nets.sites[2]);
            Nets.sites = new String[] {site + "/fora/"};
            try { Nets.open(dir, "voz", b.length, sum); must(false, "sem endereço"); } catch (java.io.IOException e) { /* é o esperado */ }
        } finally { Nets.sites = was; h.stop(0); }
        System.out.println("  ok   redes do separador: uma vez só, conferidas, e nada pela metade");
    }
    /** Um https com certificado feito na hora, em que ninguém confia. */
    private static com.sun.net.httpserver.HttpsServer stranger() throws Exception {
        File f = new File(out, "estranho.p12"); f.delete();
        String pass = "teste-teste";
        Process p = new ProcessBuilder(System.getProperty("java.home") + "/bin/keytool", "-genkeypair", "-keyalg", "RSA", "-keysize", "2048", "-dname", "CN=login", "-ext", "san=ip:127.0.0.1", "-storetype", "PKCS12", "-keystore", f.getPath(), "-storepass", pass).redirectErrorStream(true).redirectOutput(new File(out, "estranho.txt")).start();
        must(p.waitFor() == 0, "keytool");
        java.security.KeyStore k = java.security.KeyStore.getInstance("PKCS12");
        try (java.io.InputStream in = new java.io.FileInputStream(f)) { k.load(in, pass.toCharArray()); }
        f.delete(); new File(out, "estranho.txt").delete();
        javax.net.ssl.KeyManagerFactory m = javax.net.ssl.KeyManagerFactory.getInstance(javax.net.ssl.KeyManagerFactory.getDefaultAlgorithm());
        m.init(k, pass.toCharArray());
        javax.net.ssl.SSLContext c = javax.net.ssl.SSLContext.getInstance("TLS");
        c.init(m.getKeyManagers(), null, null);
        com.sun.net.httpserver.HttpsServer s = com.sun.net.httpserver.HttpsServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        s.setHttpsConfigurator(new com.sun.net.httpserver.HttpsConfigurator(c));
        s.start();
        return s;
    }
    private static byte[] pull(java.io.InputStream in, int most) throws java.io.IOException {
        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
        byte[] b = new byte[4096];
        try { for (int n; o.size() < most && (n = in.read(b)) >= 0;) o.write(b, 0, n); } finally { in.close(); }
        return o.toByteArray();
    }

    /** Servidor ocupado: o download insiste. Música que não existe: desiste logo. */
    static void download() throws Exception {
        final int[] asked = {0, 0};
        com.sun.net.httpserver.HttpServer s = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        s.createContext("/", x -> {
            boolean none = x.getRequestURI().getPath().contains("nada");
            int n = ++asked[none ? 1 : 0];
            byte[] b = "som".getBytes("UTF-8");
            x.sendResponseHeaders(none ? 404 : n < 3 ? 503 : 200, b.length);
            x.getResponseBody().write(b);
            x.close();
        });
        s.start();
        String was = Library.REMOTE;
        Library.REMOTE = "http://127.0.0.1:" + s.getAddress().getPort() + "/";
        Library.pause = 20;
        try {
            Library lib = new Phone(800, new HashMap<>(), null, true).g.lib;
            Library.Song a = new Library.Song();
            a.id = "teste-baixa"; a.audio = "tem.mp3";
            new File(out, "cache").mkdirs();
            new File(out, "cache/teste-baixa.mp3").delete();
            must(lib.audio(a, v -> true).length() == 3 && asked[0] == 3, "insistir no download: " + asked[0]);
            a.id = "teste-nada"; a.audio = "nada.mp3";
            try { lib.audio(a, v -> true); must(false, "música que não existe"); } catch (java.io.IOException e) { must(asked[1] == 1, "404 repetido " + asked[1] + " vezes"); }
            asked[0] = 0;
            a.id = "teste-sai"; a.audio = "tem.mp3";
            try { lib.audio(a, v -> false); must(false, "cancelar"); } catch (java.io.IOException e) { must(asked[0] == 1, "pediu de novo depois de cancelar"); }
            for (float vw : new float[] {640, 800}) {            // na tela: o que houve, e um toque pede outra vez
                Phone p = new Phone(vw, new HashMap<>(), null, true); p.step(16);
                Library.Song far = p.g.lib.songs.get(0).copy(); far.id = "teste-longe"; far.audio = "nada.mp3"; far.bundled = null; far.root = null; far.sound = null;
                int had = asked[1]; p.g.song = far; p.g.begin(); p.until(() -> has(p, "Tentar de novo"), 16, "sem botão de tentar"); p.shot("carga-erro-" + (int) vw);
                must(asked[1] == had + 1 && p.g.screen == Game.Screen.LOADING, "um pedido por vez: " + (asked[1] - had));
                on(p, "Tentar de novo"); p.until(() -> asked[1] == had + 2 && has(p, "Tentar de novo"), 16, "pedir outra vez");
                on(p, "Voltar"); must(p.g.screen == Game.Screen.SONGS || p.g.screen == Game.Screen.MENU, "voltar da carga: " + p.g.screen); p.g.close();
            }
        } finally { Library.REMOTE = was; s.stop(0); }
        System.out.println("  ok   download: insiste com o servidor ocupado, desiste do que não existe, para ao cancelar, e a tela oferece tentar de novo");
    }

    /** Leitura igual à da web; busca, cache e tela com um LRCLIB de mentira. */
    static void lyrics(File cases) throws Exception {
        JSONArray all = new JSONArray(new String(Files.readAllBytes(cases.toPath()), "UTF-8"));
        for (int i = 0; i < all.length(); i++) {
            JSONArray got = new JSONArray();
            for (Lyrics.Line l : Lyrics.cut(Lyrics.parse(all.getJSONObject(i).getString("lrc"), 2000))) got.put(new JSONArray().put(l.start).put(l.end).put(l.text));
            must(got.toString().equals(all.getJSONObject(i).getJSONArray("want").toString()), "letra " + i + ": " + got + " x " + all.getJSONObject(i).getJSONArray("want"));
        }
        List<String> asked = java.util.Collections.synchronizedList(new ArrayList<>());
        com.sun.net.httpserver.HttpServer s = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        s.createContext("/", x -> {
            asked.add(x.getRequestURI().toString() + " " + x.getRequestHeaders().getFirst("User-Agent"));
            boolean find = x.getRequestURI().getPath().equals("/api/search");
            byte[] b = (find ? "[{\"trackName\":\"Frevo do Saci\",\"artistName\":\"Outra\",\"duration\":46,\"syncedLyrics\":\"[00:01.00]Errada\"},{\"trackName\":\"FREVO DO SACI (Ao Vivo)\",\"artistName\":\"Trio Fogueira\",\"duration\":46,\"syncedLyrics\":\"[00:01.00]Olha o saci na cerca\\n[00:20.00]Fim\"}]" : "{}").getBytes("UTF-8");
            x.sendResponseHeaders(find ? 200 : 404, b.length);
            x.getResponseBody().write(b);
            x.close();
        });
        s.start();
        Lyrics.api = "http://127.0.0.1:" + s.getAddress().getPort();
        for (File f : new File(out, "cache").listFiles() == null ? new File[0] : new File(out, "cache").listFiles()) if (f.getName().startsWith("letra-")) f.delete();
        new File(out, "cache").mkdirs();
        for (int turn = 0; turn < 2; turn++) {              // a segunda vez sai do aparelho
            Phone p = new Phone(800, new HashMap<>(), null, false);
            p.g.auto = true;
            p.step(16);
            for (Library.Song x : p.g.lib.songs) if (x.id.equals("frevo-do-saci")) p.g.song = x;
            p.g.begin();
            p.until(() -> p.g.screen == Game.Screen.PLAY && !p.g.board.lyrics.isEmpty(), 1, "letra do LRCLIB");
            while (p.snd.pos < 3500) p.step(33);
            must("Olha o saci na cerca".equals(Board.at(p.g.board.lyrics, p.snd.pos).text), "verso atual");
            must(asked.size() == 2 && asked.get(0).endsWith("rhythm-game-lyrics/1.0") && asked.get(0).contains("duration=4"), "pedidos: " + asked);
        }
        Phone p = new Phone(800, new HashMap<>(), null, true);
        p.g.auto = true;
        p.step(16);
        for (Library.Song x : p.g.lib.songs) if (x.id.equals("coco-do-lobisomem")) p.g.song = x;
        p.g.begin();
        p.until(() -> p.g.screen == Game.Screen.PLAY, 1, "tocar");
        while (p.snd.pos < 9500) p.step(33);
        must(Board.at(p.g.board.lyrics, p.snd.pos).text.startsWith("Vó fechou") && asked.size() == 2, "letra que vem com a música");
        p.shot("letra");
        p.until(() -> p.snd.on, 16, "entrada"); p.tap(800 - Hud.PAUSE_X, Hud.PAUSE_Y);
        p.tap(300, (360 - 286) / 2f + 14 + 178);
        option(p, "lyrics");
        must("0".equals(p.prefs.get("lyrics")) && p.g.board.lyrics.isEmpty(), "desligar a letra na pausa");
        p.shot("pausa-letra");
        s.stop(0);
        System.out.println("  ok   letras: " + all.length() + " iguais às da web; busca, cache e botão da pausa");
    }

    /** Dedos de verdade nos botões das laterais. */
    static void fingers(int lanes, float vw, String shot) throws Exception {
        Phone p = new Phone(vw, new HashMap<>(Map.of("diff", "3", "lanes", "" + lanes, "speed", "1")), null, shot != null);
        p.step(16);
        p.g.open("coco-do-lobisomem", 3, lanes, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        Board b = new Board(null);
        b.size(vw, 360, lanes);
        for (int l = 0; l < lanes; l++) {
            float[] q = b.pads[l];
            must(q[0] - q[2] >= 0 && q[0] + q[2] <= vw && q[1] + q[2] <= 360, "botão fora da tela");
            must(b.touch(q[0], q[1]) == 1 << l, "o centro do botão " + l + " aperta outro");
        }
        int next = 0; boolean done = false;
        Rules r = p.g.rules;
        List<int[]> up = new ArrayList<>(), spin = new ArrayList<>();      // spin: a lua na mão, {pista, volta, quando começou}
        while (p.g.screen == Game.Screen.PLAY) {
            while (next < r.notes.length && r.notes[next].ms <= p.snd.pos) {
                Rules.Note n = r.notes[next];
                if (n.tie == Thumbs.PULL) up.add(new int[] {Thumbs.source(n), (int) p.snd.pos});      // solta só a primeira; a outra mão já está segurando
                else if (n.from != null && n.tie == 0) { float[] q = b.pads[Thumbs.lane(n)]; p.g.touch(Thumbs.lane(n.from) + 1, q[0], q[1], 1); }      // slide: o mesmo dedo vai até o vizinho
                else for (int l = 0; l < lanes; l++) if ((n.mask >> l & 1) != 0) { p.g.touch(l + 1, b.pads[l][0] + 5, b.pads[l][1] - 6, 0); if (n.to == null || n.to.tie != Thumbs.PULL || l != Thumbs.source(n.to)) up.add(new int[] {l, n.to != null ? n.to.ms + Math.max(80, n.to.sus - 80) : (int) p.snd.pos + Math.max(n.moon > 0 ? 440 : 40, n.sus - 80)}); if (n.moon > 0) spin.add(new int[] {l, n.turn[Thumbs.side(l, lanes)], (int) p.snd.pos, n.moon == Moons.FULL ? 330 : 150}); }
                next++;
            }
            for (int[] m : spin) { double k = Math.min(1, (p.snd.pos - m[2]) / 360), a = (Moons.start(m[1]) - 1) * Math.PI / 2 + Math.toRadians(m[3] * k) * Moons.way(m[1]); p.g.touch(m[0] + 1, b.pads[m[0]][0] + (float) Math.cos(a) * 38, b.pads[m[0]][1] + (float) Math.sin(a) * 38, 1); }
            spin.removeIf(m -> p.snd.pos > m[2] + 360);
            for (int i = up.size() - 1; i >= 0; i--) if (up.get(i)[1] <= p.snd.pos) { p.g.touch(up.get(i)[0] + 1, 0, 0, 2); up.remove(i); }
            p.step(shot == null ? 33 : 16);
            if (shot != null && !done && p.snd.pos > 17000) { p.shot(shot); done = true; if (shot.startsWith("so")) return; }
            if (r.sp >= Rules.SP_MIN && !r.spOn && lanes == 4) p.tap(vw - 30, 140);
        }
        must(r.misses == 0 && r.hits == r.notes.length, lanes + " trilhas: " + r.hits + "/" + r.notes.length + ", " + r.misses + " erros");
        System.out.println("  ok   dedos: " + r.hits + " notas em " + lanes + " trilhas, tela " + (int) vw + "x360");
    }

    /** Combinações de 3 a 5 notas: aperta os dois botões e arrasta, passando por cima dos vizinhos. */
    /** O que vai no APK: uma música só, tocada do começo ao fim pelo robô. */
    static void published() throws Exception {
        String id = "na-gruta-do-rei-da-montanha";
        Phone p = new Phone(800, new HashMap<>(Map.of("thumbs", "1")), null, true);
        p.step(16);
        must(p.g.lib.songs.size() == 1 && p.g.lib.songs.get(0).id.equals(id) && p.hasAsset("songs/" + id + ".ogg"), "músicas do APK: " + p.g.lib.songs.size());
        p.g.auto = true;
        p.g.open(id, 3, 5, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        Rules r = p.g.rules;
        int drag = 0;
        for (Rules.Note n : r.notes) if (n.worth > 2) drag++;
        while (p.snd.pos < 48000) p.step(16);
        p.shot("gruta");
        for (int i = 0; i < 2500 && p.g.screen == Game.Screen.PLAY; i++) p.step(16);
        must(p.g.screen == Game.Screen.END, "não terminou");
        must(r.hits == r.notes.length && r.misses == 0 && drag >= 10, r.hits + "/" + r.notes.length + ", de arrastar " + drag);
        System.out.println("  ok   publicada: " + r.hits + " notas, " + drag + " combinações de arrastar");
    }

    static void drags() throws Exception {
        Phone p = new Phone(800, new HashMap<>(Map.of("thumbs", "1", "moon", "0")), null, true);
        p.step(16);
        p.g.open("coco-do-lobisomem", 3, 5, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        JSONArray all = p.g.chart.notes.getJSONArray(3), few = new JSONArray();
        int last = 0;
        for (int i = 0; i < all.length(); i++) {            // uma a cada 700 ms, de 1 a 5 notas
            JSONArray n = all.getJSONArray(i);
            if (n.getInt(0) - last < 700) continue;
            last = n.getInt(0);
            few.put(n.put(1, 0).put(5, (1 << few.length() % 5 + 1) - 1));
        }
        p.g.chart.notes.put(3, few);
        p.g.restart();
        Rules r = p.g.rules;
        for (Rules.Note n : r.notes) { n.to = n.from = null; n.tie = 0; }      // só as setas; as luas e os slides têm os seus testes
        Board b = new Board(null);
        b.size(800, 360, 5);
        int pulls = 0, ways = 0; boolean seen = false;
        for (int k = 0; k < 24; k++) {
            Rules.Note n = r.notes[k];
            p.until(() -> p.snd.pos >= n.ms, 16, "nota");
            must(Integer.bitCount(n.mask) == (k % 5 == 0 ? 1 : 2), "botões na nota " + k);
            for (int l = 0; l < 5; l++) if ((n.mask >> l & 1) != 0) p.g.touch(l, b.pads[l][0], b.pads[l][1], 0);
            p.step(16);
            if (n.pull != null) {
                must(n.st == (n.soft ? 1 : 3), "a combinação espera o arrasto, e a nota solta não: " + n.st);
                for (int d : n.pull) if (d != 0) ways |= 1 << d;
                if (!seen && k % 5 == 4) { p.step(60); p.shot("arrastar"); seen = true; }
                for (int d = 10; d <= 60; d += 10) {
                    for (int l = 0; l < 5; l++) if ((n.mask >> l & 1) != 0) {
                        int s = Thumbs.side(l, 5), dir = n.pull[s];
                        if (dir != 0) p.g.touch(l, b.pads[l][0] + Thumbs.dx(dir, s) * d, b.pads[l][1] + Thumbs.dy(dir) * d, 1);
                    }
                    p.step(8);
                }
                pulls++;
            }
            for (int l = 0; l < 5; l++) p.g.touch(l, 0, 0, 2);
            p.step(16);
            must(n.st == 1 && r.misses == 0, "nota " + k + ": " + n.st + ", " + r.misses + " erros");
        }
        must(ways == 0b11110, "faltou direção: " + Integer.toBinaryString(ways));
        // o que não é arrastar: ficar parado, deslizar devagar, deslizar antes de tocar, ir para o lado errado
        for (int bad = 0; bad < 4; bad++) {
            int k = -1;
            for (int i = r.first; i < r.notes.length && k < 0; i++) if (r.notes[i].pull != null && !r.notes[i].soft && r.notes[i].ms > p.snd.pos + 500) k = i;
            Rules.Note n = r.notes[k];
            for (int i = r.first; i < k; i++) r.notes[i].st = 1;
            p.until(() -> p.snd.pos >= n.ms - 40, 16, "nota do teste " + k);
            int was = r.misses;
            if (bad == 2) { for (int l = 0; l < 5; l++) if ((n.mask >> l & 1) != 0) p.g.touch(l, b.pads[l][0], b.pads[l][1] , 0); for (int l = 0; l < 5; l++) p.g.touch(l, 0, 0, 2); }
            else for (int l = 0; l < 5; l++) if ((n.mask >> l & 1) != 0) p.g.touch(l, b.pads[l][0], b.pads[l][1], 0);
            for (int step = 1; step <= 30 && n.st != 2; step++) {
                p.step(16);
                if (bad == 1 || bad == 3) for (int l = 0; l < 5; l++) if ((n.mask >> l & 1) != 0) {
                    int s = Thumbs.side(l, 5), d = bad == 1 ? step : step * 8;
                    int to = n.pull[s], way = bad == 1 ? 1 : -1;        // devagar, para o lado certo; depressa, para o oposto
                    if (to != 0) p.g.touch(l, b.pads[l][0] + way * Thumbs.dx(to, s) * d, b.pads[l][1] + way * Thumbs.dy(to) * d, 1);
                }
            }
            must(n.st == 2 && r.misses > was && r.slipFlash > 0, "não arrastou de verdade e valeu, caso " + bad + ": " + n.st);
            for (int l = 0; l < 5; l++) p.g.touch(l, 0, 0, 2);
            p.step(16);
        }
        // nota longa: o dedo arrasta até em cima do botão vizinho e fica; ela segue segurada
        int k = r.first;
        while (r.notes[k].ms < p.snd.pos + 500) r.notes[k++].st = 1;
        Rules.Note n = r.notes[k];
        for (int i = k + 1; i < r.notes.length; i++) r.notes[i].st = 1;
        n.mask = 4; n.worth = 3; n.sus = 900; n.soft = false; n.pull = new int[] {Thumbs.UP, 0};
        p.until(() -> p.snd.pos >= n.ms, 16, "nota longa");
        int was = r.misses;
        for (int i = 0; i <= 6; i++) { p.g.touch(0, b.pads[2][0] + (b.pads[1][0] - b.pads[2][0]) * i / 6, b.pads[2][1] + (b.pads[1][1] - b.pads[2][1]) * i / 6, i == 0 ? 0 : 1); p.step(16); }
        for (int i = 0; i < 40; i++) { p.g.touch(0, b.pads[1][0] + i % 2, b.pads[1][1], 1); p.step(16); }
        must(n.st == 1 && r.hold[2] == n && r.misses == was && r.combo > 0, "a nota longa caiu depois do arrasto: " + n.st);
        p.g.touch(0, 0, 0, 2);
        // perto da beira da tela o caminho curto vale; longe dela, não
        must(Thumbs.swipe(0, 1, 15, false, true) == 1 << 3 && Thumbs.swipe(0, 1, 15, false, false) == 0 && Thumbs.swipe(1, 14, 0, true, false) == 1 << 6, "arrasto até a beira");
        System.out.println("  ok   arrastar: " + pulls + " combinações com dois polegares");
    }

    /** A entrada corre antes do som, sem mexer no relógio; o toque pula sem valer como nota; recomeçar e "Menos movimento" não têm praça. */
    static void entrance() throws Exception {
        Phone p = new Phone(800, new HashMap<>(), null, true);
        p.step(16);
        p.g.open("coco-do-lobisomem", 3, 5, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        long t0 = p.t;
        must(!p.snd.on && p.g.enter.kind == Entrance.FULL && p.g.enter.canSkip(), "a entrada não começou");
        while (p.t < t0 + 800) p.step(16);
        p.shot("entrada-praca");
        while (p.t < t0 + 1980) p.step(16);
        p.shot("entrada-tolda");
        while (p.t < t0 + 2350) p.step(16);
        p.shot("entrada-cortina");
        while (!p.snd.on) p.step(16);
        must(Math.abs(p.t - t0 - p.snd.pos - p.g.enter.pre) < 60, "o som começou " + (p.t - t0 - p.snd.pos) + " ms depois, e não " + p.g.enter.pre);
        while (p.snd.pos < p.g.enter.clear - 1000) p.step(16);
        p.shot("entrada-tres");
        while (p.snd.pos < p.g.enter.clear) p.step(16);
        must(p.g.enter.fall == 1 && p.g.enter.open == 1 && p.g.enter.words && p.g.enter.countAt(p.snd.pos) == 0, "a esteira não ficou livre antes da primeira nota");
        p.shot("entrada-livre");
        p.g.restart(); p.step(16);
        must(p.g.enter.kind == Entrance.AGAIN && p.g.enter.plaza == 0 && p.g.enter.open < 1, "recomeço com a praça");
        p.shot("entrada-recomeco");
        for (int i = 0; i < 45; i++) p.step(16);
        must(p.g.enter.open == 1, "a cortina do recomeço passou de 0,6 s");

        Phone q = new Phone(800, new HashMap<>(), null, false);
        q.step(16);
        q.g.open("coco-do-lobisomem", 3, 5, 1);
        q.until(() -> q.g.screen == Game.Screen.PLAY, 16, "abrir");
        q.step(400);
        long t1 = q.t;
        q.tap(q.vw - Hud.PAUSE_X, Hud.PAUSE_Y);             // sem botão de pausa ainda: o toque ali também pula
        must(q.g.screen == Game.Screen.PLAY && !q.g.enter.canSkip() && q.g.enter.plaza == 0 && q.g.rules.misses == 0, "o toque não pulou a entrada");
        while (!q.snd.on || q.snd.pos < 0) q.step(16);
        must(q.t - t1 < q.g.enter.pre - Entrance.OPENS + 80, "depois de pular, o som demorou " + (q.t - t1) + " ms");

        Phone c = new Phone(800, new HashMap<>(Map.of("calm", "1")), null, false);
        c.step(16);
        c.g.open("coco-do-lobisomem", 3, 5, 1);
        c.until(() -> c.g.screen == Game.Screen.PLAY, 16, "abrir");
        must(c.g.enter.kind == Entrance.FADE && c.g.enter.plaza == 0 && c.g.enter.pre <= Entrance.COUNT + 100, "Menos movimento com a entrada inteira");
        c.g.restart(); c.step(16);
        Phone b = new Phone(800, new HashMap<>(), null, false);
        b.step(16);
        b.g.open("coco-do-lobisomem", 3, 5, 1);
        b.until(() -> b.g.screen == Game.Screen.PLAY, 16, "abrir");
        b.step(300); b.g.key(Game.Key.BACK); b.step(16);
        must(b.g.screen == Game.Screen.PAUSE && !b.snd.on, "voltar na entrada tem de pausar");
        b.g.key(Game.Key.BACK); b.step(16); b.step(16);
        must(b.g.screen == Game.Screen.PLAY && b.snd.on && b.g.enter.kind == Entrance.NONE, "a pausa na entrada não voltou à música");
        System.out.println("  ok   entrada: som " + p.g.enter.pre + " ms depois no recomeço, pula no toque, recomeço curto e menos movimento");
    }

    /** Aparelho lento: 8 quadros por segundo, toques até 60 ms fora do tempo. A hora do toque é que vale. */
    static void slow() throws Exception {
        Phone p = new Phone(800, new HashMap<>(), null, false);
        p.step(16);
        p.g.open("frevo-do-saci", 3, 6, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        p.until(() -> p.snd.on, 16, "entrada");
        Board b = new Board(null);
        b.size(800, 360, 6);
        Rules r = p.g.rules;
        for (Rules.Note n : r.notes) n.moon = 0;            // o toque aqui é seco, sem volta
        Random rnd = new Random(3);
        int next = 0;
        for (int i = 1; p.g.screen == Game.Screen.PLAY; i++) {
            p.snd.pos += 1; p.t += 1;
            if (next < r.notes.length && p.snd.pos >= r.notes[next].ms + (next % 2 == 0 ? 60 : 30)) {
                Rules.Note n = r.notes[next++];
                if (n.tie == Thumbs.PULL) { for (int l : new int[] {Thumbs.source(n), Thumbs.lane(n)}) p.g.touch(l, 0, 0, 2); continue; }      // ligada: solta a primeira, e só depois a outra
                for (int l = 0; l < 6; l++) if ((n.mask >> l & 1) != 0) { p.g.touch(l, b.pads[l][0], b.pads[l][1], 0); if (n.to == null) p.g.touch(l, 0, 0, 2); }
                if (n.tie == Thumbs.HAMMER) p.g.touch(Thumbs.source(n), 0, 0, 2);
            }
            if (i % 125 == 0) p.step(0);
        }
        must(r.misses == 0 && r.hits == r.notes.length, "aparelho lento: " + r.hits + "/" + r.notes.length + ", " + r.misses + " erros");
        System.out.println("  ok   aparelho lento: " + r.hits + " notas a 8 quadros por segundo");
    }

    static void said(String kind, String s) throws Exception {
        JSONObject all = new JSONObject(Library.text(new FileInputStream(new File(assets, "phrases.json"))));
        String open = "(?:(?:" + any(all, "open") + "|" + any(all, "hail") + "), )?", voc = "(?:, (?:" + any(all, "voc") + "))?";
        boolean ok = false;
        for (Object t : all.getJSONArray(kind).toList()) {
            StringBuilder re = new StringBuilder();
            for (char c : ((String) t).toCharArray()) re.append(c == '^' ? open : c == '*' ? "(?:" + any(all, "punch") + ")" : c == '@' ? voc : java.util.regex.Pattern.quote("" + c));
            ok |= s.matches(re.toString());
        }
        must(ok, "frase de " + kind + ": " + s);
    }
    static String any(JSONObject all, String k) throws Exception {
        StringBuilder o = new StringBuilder();
        for (Object t : all.getJSONArray(k).toList()) o.append(o.length() > 0 ? "|" : "").append(java.util.regex.Pattern.quote((String) t));
        return o.toString();
    }
    static void screens(float vw) throws Exception {
        Map<String, String> prefs = new HashMap<>();
        Phone p = new Phone(vw, prefs, null, true);
        p.step(16); p.shot("menu");
        plank(p, 0);                                                                 // Jogo Rápido
        must(p.g.screen == Game.Screen.SONGS, "abrir as músicas");
        song(p, "Coco do Lobisomem");
        on(p, "Ajustes"); on(p, "5"); must("5".equals(prefs.get("lanes")), "5 cordas: " + prefs); on(p, "4"); on(p, "Pronto");
        must("4".equals(prefs.get("lanes")), "cordas: " + prefs);
        p.shot("musicas");
        on(p, "Tocar");
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "tocar");
        must("songs/coco-do-lobisomem.ogg".equals(p.snd.loaded), "áudio " + p.snd.loaded);
        for (int i = 0; i < 130; i++) p.step(33);
        double at = p.snd.pos;
        p.tap(vw - Hud.PAUSE_X, Hud.PAUSE_Y);
        must(p.g.screen == Game.Screen.PAUSE && !p.snd.on, "pausa");
        p.shot("pausa");
        said("pause", p.g.headline);
        for (int i = 0; i < 20; i++) p.step(33);
        p.tap(vw / 2 + 100, (360 - 286) / 2f + 240);
        must(p.g.screen == Game.Screen.PLAY && Math.abs(p.snd.pos - at) < 60, "voltar da pausa: " + at + " -> " + p.snd.pos);
        while (p.g.screen == Game.Screen.PLAY) p.step(33);                                       // ninguém toca
        must(p.g.rules.failed() && p.snd.fx.contains("miss") && p.snd.fx.contains("gameover"), "fim de jogo: " + p.snd.fx);
        for (int i = 0; i < 70; i++) p.step(16);                                                // passada a tranca, o "taca o pau"
        must(p.snd.fx.lastIndexOf("taca") > p.snd.fx.indexOf("gameover"), "taca o pau no fim de jogo: " + p.snd.fx);
        p.step(16); p.shot("fim-de-jogo");
        said("over", p.g.headline); said("danger", p.g.saying());
        p.g.key(Game.Key.BACK); p.step(16);
        must(p.g.screen == Game.Screen.SONGS, "voltar às músicas");
        String was = p.g.song.id;
        for (int i = 0; i < 2; i++) { p.g.key(Game.Key.RIGHT); p.step(16); }                     // controle anda pelas capas
        must(!was.equals(p.g.song.id), "o controle não mudou a música");
        for (Game.Key k : new Game.Key[] {Game.Key.OK, Game.Key.UP, Game.Key.LEFT, Game.Key.LEFT, Game.Key.OK, Game.Key.DOWN, Game.Key.RIGHT, Game.Key.OK}) { p.g.key(k); p.step(16); p.step(16); }       // o perfil, Ajustes, e das cordas para a velocidade
        must(prefs.containsKey("speed"), "o controle não chegou nos ajustes: " + prefs);
        for (int i = 0; i < 3; i++) { p.g.key(Game.Key.BACK); p.step(16); }                       // a janela, o perfil, as capas
        must(p.g.screen == Game.Screen.MENU, "voltar ao menu");
        for (int i = 0; i < 9; i++) { p.g.key(Game.Key.DOWN); p.step(16); }
        p.g.key(Game.Key.OK); p.step(16);
        must(p.g.screen == Game.Screen.OPTIONS, "o controle não chegou nas opções");
        p.g.key(Game.Key.BACK); p.step(16);
        must(p.figures > 200 && p.planks > 50, "quintal vazio: " + p.figures + " figuras, madeira " + p.planks);
        p.g.key(Game.Key.BACK); p.step(16); must(!p.quit && p.g.home.leaving, "sair pergunta antes"); p.shot("sair");
        p.g.key(Game.Key.BACK); p.step(16); must(!p.quit && !p.g.home.leaving, "voltar, na pergunta, é ficar");
        p.g.key(Game.Key.BACK); p.step(16); p.g.key(Game.Key.OK); p.step(16); must(!p.quit && !p.g.home.leaving, "Ficar é o principal");
        p.g.key(Game.Key.BACK); p.step(16); p.g.key(Game.Key.LEFT); p.g.key(Game.Key.OK); p.step(16);
        must(p.quit, "sair do app");
        System.out.println("  ok   telas: menu, pausa, fim de jogo e saída por toque e controle, tela " + (int) vw + "x360");
    }

    static void own() throws Exception {                     // pasta da pessoa, com caminho malicioso, e catálogo quebrado
        File d = new File(out, "propria"); new File(d, "charts").mkdirs(); new File(d, "songs").mkdirs();
        Files.write(new File(d, "charts/a.json").toPath(), Files.readAllBytes(new File(assets, "charts/frevo-do-saci.json").toPath()));
        Files.write(new File(d, "songs/a.mp3").toPath(), new byte[9]);
        String s = "{\"id\":\"%s\",\"title\":\"%s\",\"artist\":\"Eu\",\"category\":\"Vol2\",\"length_ms\":45000,\"notes\":[1,2,3,4],\"chart\":\"%s\",\"audio\":\"songs/a.mp3\"}";
        String c = "{\"v\":1,\"categories\":[{\"id\":\"Vol2\",\"name\":\"Grunge\"}],\"songs\":[" + String.format(s, "a", "Minha", "charts/a.json") + "," + String.format(s, "b", "Fuga", "../../x.json") + "]}";
        Files.write(new File(d, "catalog.json").toPath(), c.getBytes("UTF-8"));
        Phone p = new Phone(800, new HashMap<>(), d, true);
        must(p.g != null && new Library(p).songs.size() == 6, "a música da pasta devia entrar e a maliciosa não");
        p.step(16);
        plank(p, 0); p.step(16); on(p, "Grunge"); p.step(16); p.shot("propria");
        on(p, "Tocar");
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "tocar a própria");
        must("a.mp3".equals(p.snd.loaded), "áudio da pasta");
        Files.write(new File(d, "catalog.json").toPath(), "{quebrado".getBytes());
        must(new Library(p).songs.size() == 5, "catálogo quebrado derrubou o jogo");
        System.out.println("  ok   músicas próprias: pasta lida, caminho de fora recusado, catálogo quebrado ignorado");
    }

    private static JSONObject last(Phone p) { JSONObject o = p.said.get(p.said.size() - 1); return o.has("o") ? o.getJSONObject("o") : o; }
    /** Relógio e placar iguais aos da web, e a conversa com a página da voz. */
    static void sync(File f) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(f.toPath()), "UTF-8"));
        Sync.Clock c = new Sync.Clock();
        for (Object x : o.getJSONArray("clock")) {
            JSONArray q = (JSONArray) x;
            c.add(q.getDouble(0), q.getDouble(1), q.getDouble(2));
            must(Math.abs(c.now(q.getDouble(0) + 250, q.getInt(3) == 1) - q.getDouble(4)) < 1e-6, "relógio diferente da web em " + q);
        }
        Sync.Ghost g = new Sync.Ghost();
        for (Object x : o.getJSONArray("ghost")) {
            JSONArray q = (JSONArray) x;
            if (!q.isNull(1)) g.push(Sync.unpack(q.getJSONArray(1).join(",")));
            must(g.look(q.getDouble(0)) == q.getLong(2), "placar diferente da web em " + q);
        }
        Sync.Chase w = new Sync.Chase();
        for (Object x : o.getJSONArray("pace")) { JSONArray q = (JSONArray) x; must(Math.abs(w.step(q.getDouble(0), q.getDouble(1)) - q.getDouble(2)) < 1e-12, "velocidade diferente da web em " + q); }
        for (Object x : o.getJSONArray("needle")) { JSONArray q = (JSONArray) x; must(Math.abs(Sync.glide(q.getDouble(0), q.getDouble(1), q.getDouble(2)) - q.getDouble(3)) < 1e-9, "ponteiro diferente da web em " + q); }
        for (Object x : o.getJSONArray("bad")) must(Sync.unpack(((JSONArray) x).getString(0)) == null && ((JSONArray) x).isNull(1), "placar inválido aceito: " + x);

        server = "http://127.0.0.1:9";                       // ninguém atende: as mensagens entram à mão
        Phone p = new Phone(800, new HashMap<>(), null, true);
        p.web = true;
        String people = "[{\"name\":\"Zeca\",\"diff\":1,\"ready\":false,\"online\":true},{\"name\":\"Chico\",\"diff\":1,\"ready\":false,\"online\":true}]", song = p.g.lib.songs.get(0).id;
        p.g.net.inbox.add(new JSONObject("{\"t\":\"room\",\"room\":\"FOGO\",\"you\":1,\"key\":\"k\",\"phase\":\"sala\",\"song\":\"" + song + "\",\"mode\":\"dupla\",\"lanes\":5,\"players\":" + people + "}"));
        p.step(16); p.step(16);
        must(p.g.screen == Game.Screen.ROOM && !p.g.talk.ok, "sala");
        p.tap(300, 310); must(p.g.screen == Game.Screen.ROOM, "sem WebView que sirva, o botão da voz não existe");
        for (String s : new String[] {"{\"t\":\"pronto\",\"ok\":true}", "{\"t\":\"link\",\"how\":\"direta\",\"text\":\"Ligação direta, 23 ms.\"}", "{\"t\":\"conf\",\"mode\":\"auto\"}", "{\"t\":\"meter\",\"db\":-38}", "{\"t\":\"hear\",\"on\":true}"}) p.g.talk.said(s);
        p.step(16); p.shot("sala-voz");
        p.tap(300, 310); must(p.g.screen == Game.Screen.VOICE, "menu da voz: " + p.g.screen);
        p.shot("voz");
        p.said.clear();
        p.tap(400, 6 + 2 + 46 + 38); must(last(p).getString("mode").equals("ptt") && !last(p).has("agreed"), "modo: " + p.said);
        p.tap(200, 8 + 46 + 165); must(p.prefs.get("vroom").equals("0") && !last(p).getBoolean("rooms"), "voz nas salas desligada: " + p.said);
        int n = p.said.size();
        p.tap(400, 8 + 46 + 38); must(p.said.size() == n, "com a voz nas salas desligada, o microfone não abre");
        p.shot("voz-desligada");
        p.tap(200, 8 + 46 + 165); must(last(p).getBoolean("rooms"), "religar");
        p.tap(600, 8 + 46 + 165); must(p.prefs.get("vmute").equals("1") && last(p).getBoolean("muted"), "silenciar");
        // Filtros: a mesma lista da web, com rosto, escolha, "ouvir como fico" e o nome do da outra pessoa
        JSONArray want = o.getJSONArray("filters");
        must(want.length() == Talk.FILTERS.length, "filtros: " + want);
        for (int i = 0; i < want.length(); i++) for (int k = 0; k < 3; k++) must(want.getJSONArray(i).getString(k).equals(Talk.FILTERS[i][k]), "filtro diferente da web: " + want.getJSONArray(i));
        p.tap(200, 8 + 46 + 258); p.shot("voz-filtros");
        p.tap(190, 15 + 46 + 40 + 88); must(p.prefs.get("vfx").equals("alma") && last(p).getInt("filter") == 4, "escolher a Alma penada: " + p.said);
        on(p, "Ouvir como fico (3 s)"); must(p.said.get(p.said.size() - 1).getString("k").equals("hear") && p.said.get(p.said.size() - 1).getBoolean("on"), "ouvir como fico: " + p.said);
        p.g.talk.said("{\"t\":\"trial\",\"how\":\"grava\"}"); p.step(16); p.shot("voz-ouvir");
        p.g.key(Game.Key.BACK); p.step(16);
        must(p.g.screen == Game.Screen.VOICE && !p.said.get(p.said.size() - 1).getBoolean("on"), "voltar para a tela da voz para a gravação");
        p.g.talk.said("{\"t\":\"trial\",\"how\":\"\"}"); p.g.talk.said("{\"t\":\"other\",\"on\":true,\"f\":99}"); p.step(16); must(p.g.talk.other == 0, "filtro que este aparelho não conhece");
        p.g.talk.said("{\"t\":\"other\",\"on\":true,\"f\":1}"); p.g.talk.said("{\"t\":\"addr\",\"shown\":true}"); p.step(16);
        p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.ROOM && p.g.talk.other == 1, "voltar para a sala");
        p.shot("sala-filtro");
        must(new Talk(p, m -> { }).filter == 4, "o filtro não ficou guardado");
        Phone off = new Phone(800, new HashMap<>(), null, true);        // o mesmo ajuste, em Opções, para desligar antes da primeira sala
        openOptions(off); option(off, "vroom"); off.shot("opcoes-salas");
        must("0".equals(off.prefs.get("vroom")) && !off.g.talk.rooms, "voz nas salas em Opções: " + off.prefs);
        shutOptions(off); must(off.g.screen == Game.Screen.MENU, "fechar as opções");
        p.g.pause(); must(p.shut, "sair do aplicativo não fechou o microfone");
        p.shut = false; p.said.clear();
        List<JSONObject> net = new ArrayList<>();
        Talk t = new Talk(p, net::add);
        t.room(-1); t.room(1);
        must(p.said.isEmpty(), "falou com a página antes de ela abrir");
        t.said("{\"t\":\"pronto\",\"ok\":true}"); t.said("lixo"); t.poll();
        must(t.ok && p.said.size() == 2 && p.said.get(1).getJSONArray("list").getJSONObject(0).getInt("you") == 1, "abertura: " + p.said);
        must(!t.state("1,2,3,4,1,5"), "placar sem ligação de pé");
        t.said("{\"t\":\"link\",\"how\":\"direta\",\"text\":\"Ligação direta, 20 ms.\"}"); t.said("{\"t\":\"send\",\"m\":{\"t\":\"ice\"}}"); t.said("{\"t\":\"state\",\"s\":\"5,100,200,3,1,500\"}"); t.said("{\"t\":\"state\",\"s\":\"lixo\"}");
        t.poll();
        must(t.state("1,2,3,4,1,5") && net.size() == 1 && t.states.size() == 1, "ligação de pé");
        p.said.clear();
        t.finger(true, 1000); t.finger(false, 1100); must(p.said.size() == 1, "toque curto trava a fala");
        t.finger(true, 3000); t.finger(false, 3100); must(p.said.size() == 2 && !p.said.get(1).getBoolean("on"), "o toque seguinte destrava");
        t.finger(true, 5000); t.finger(false, 6000); must(p.said.size() == 4 && !p.said.get(3).getBoolean("on"), "segurar e soltar");
        t.close(); must(p.shut && !t.ok && t.mode.equals("off"), "fechar solta o microfone");
        System.out.println("  ok   sincronismo: relógio e placar iguais aos da web; página da voz: comandos, avisos, falar e fechar");
    }

    /** Entra numa sala de verdade: tests/online_test.cjs põe a versão web do outro lado. */
    static void room(String code, boolean play) throws Exception {
        Phone p = new Phone(800, new HashMap<>(), null, true);
        p.step(16);
        p.web = play;                                       // numa das salas, com o botão de falar à vista
        p.g.auto = p.snd.yields = play;
        boolean late = false;
        p.shot("menu-online");
        plank(p, play ? 1 : 2); must(p.g.screen == Game.Screen.ONLINE, "abrir a tela on-line, ficou em " + p.g.screen);
        p.typed = "Chico"; nick(p);
        p.shot("online");
        p.typed = code.toLowerCase(); enter(p);
        p.until(() -> p.g.roomCode() != null, 16, "entrar na sala");
        must(code.equals(p.g.roomCode()), "sala " + p.g.roomCode());
        p.step(16); p.shot("sala");
        if (play) { p.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); p.g.talk.said("{\"t\":\"conf\",\"mode\":\"ptt\"}"); p.g.talk.said("{\"t\":\"hear\",\"on\":true}"); p.g.talk.said("{\"t\":\"other\",\"on\":true,\"f\":5}"); p.step(16); }
        p.tap(500, 6 + 302);                                 // Pronto
        long last = System.nanoTime(), t0 = last;
        boolean shot = false;
        while (p.g.resultText() == null && last - t0 < 80e9) {
            Thread.sleep(12);
            long now = System.nanoTime();
            p.step((int) ((now - last) / 1000000));
            last += (now - last) / 1000000 * 1000000;
            if (play && !late && p.g.screen == Game.Screen.PLAY && p.snd.pos > 3000) { late = true; p.snd.pos -= 80; }      // o som engasgou: a música volta sozinha à hora combinada (#265)
            if (!shot && p.snd.pos > (play ? 15000 : 6500)) {
                if (play) must(late && Math.abs(p.g.slip) < 15, "a música não voltou à hora combinada: " + p.g.slip);
                if (play) { p.tap(p.g.board.talkX(), p.g.board.maskY()); p.tap(p.g.board.talkX(), p.g.board.maskY()); must("saci".equals(p.prefs.get("vfx")), "trocar o filtro tocando: " + p.prefs.get("vfx")); }
                p.shot(play ? "dupla" : "duelo"); shot = true; }
        }
        p.step(16); p.shot(play ? "dupla-fim" : "duelo-fim");
        System.out.println(p.g.resultText());
    }

    /** Lista de salas (#107) no servidor de verdade: vê a privada da web, entra nela com as letras, e a pública num toque. */
    static void lobby(String code) throws Exception {
        for (float vw : new float[] {640, 800}) {               // a primeira volta acha a sala privada; a segunda, já pública
            Phone p = new Phone(vw, new HashMap<>(), null, true);
            float c = vw / 2;
            p.web = true; p.step(16); plank(p, 1); must(p.g.screen == Game.Screen.ONLINE, "abrir a tela on-line, ficou em " + p.g.screen);
            p.typed = "Chico"; nick(p); p.shot("online-" + (int) vw);
            on(p, "Ver salas"); must(p.g.screen == Game.Screen.LOBBY, "abrir a lista, ficou em " + p.g.screen);
            p.until(() -> p.g.lobby.list != null && p.g.lobby.list.length() > 0 && p.g.lobby.list.optJSONObject(0).optBoolean("open") == (vw > 700), 16, "a lista"); p.step(16);
            JSONObject r = p.g.lobby.list.getJSONObject(0);
            boolean open = r.getBoolean("open");
            must(r.getString("name").equals("Zeca") && r.has("id") == open && !p.g.lobby.list.toString().contains(code), "lista: " + p.g.lobby.list);
            p.shot(open ? "salas-publica" : "salas-privada");
            if (!open) { p.typed = ""; p.tap(c, 10 + 74); must(p.g.roomCode() == null, "privada não abre sem as letras"); p.typed = code; }
            p.tap(c, 10 + 74); p.until(() -> p.g.roomCode() != null, 16, "entrar"); p.step(16); p.shot("sala-pelo-codigo");
            must(code.equals(p.g.roomCode()), "sala " + p.g.roomCode());
            System.out.println("entrou"); System.in.read(); System.in.read();
            if (open) { p.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); p.step(16); p.shot("sala-encontro"); p.tap(c - 270 + 98 + 60, 6 + 300); must(p.g.screen == Game.Screen.VOICE, "voz, ficou em " + p.g.screen); }
            System.in.read(); System.in.read();
            p.g.close();
        }
        Phone p = new Phone(800, new HashMap<>(), null, true);     // e cria uma pública
        p.step(16); plank(p, 1); p.typed = "Chico"; nick(p); on(p, "Ver salas"); p.step(16);
        p.tap(600, 10 + 303); p.until(() -> p.g.roomCode() != null, 16, "criar pública"); p.step(16); p.shot("sala-publica");
        System.out.println("criou " + p.g.roomCode()); System.in.read();
    }

    /** As telas da sala na Wi-Fi em dois aparelhos: abrir, achar, entrar, começar e sair do app. */
    static void lanScreens() throws Exception {
        Phone a = new Phone(800, new HashMap<>(), null, true), b = new Phone(800, new HashMap<>(), null, true);
        int[] port = {0};
        for (Phone p : new Phone[] {a, b}) {
            p.join(); p.web = p == b; p.step(16);
            plank(p, 1); must(p.g.screen == Game.Screen.ONLINE, "abrir a tela da Wi-Fi, ficou em " + p.g.screen);
            if (p == a) {
                String drawn = p.prefs.get("pic");
                must(drawn != null && p.prefs.get("name") == null, "o rosto já vem sorteado, e o nome só vale depois de entrar");
                p.shot("nome");
                on(p, "Rosto"); must(p.g.screen == Game.Screen.FACES, "abrir os rostos: " + p.g.screen);
                p.tap(400 - 246 + 2 * 72 + 30, 6 + 54 + 72 + 30); must("lobisomem".equals(p.prefs.get("pic")), "escolher o rosto: " + p.prefs);
                p.shot("rostos");
                p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.ONLINE, "voltar dos rostos");
                on(p, "Sortear");                         // Sortear
            }
            p.typed = "Guitarrista Arretado"; nick(p);       // os dois com o mesmo nome, no tamanho máximo
        }
        a.shot("wifi");
        ScoresCheck.mine(a.g); ScoresCheck.mine(b.g);
        host(a);
        a.until(() -> a.g.roomCode() != null, 16, "abrir a sala na Wi-Fi");
        port[0] = a.g.lanPort();
        enter(b);
        must(b.g.screen == Game.Screen.FIND && b.locked, "procurar salas, ficou em " + b.g.screen + ": " + b.locked);
        b.g.pause(); b.step(16);
        must(b.g.screen == Game.Screen.ONLINE && !b.locked, "sair do app solta a escuta");
        enter(b);
        byte[] m = Lan.beacon(a.g.roomCode(), "Ana", port[0], 1, 2, "sala");
        Thread cry = new Thread(() -> {                     // o broadcast não anda em toda máquina de teste: repete o anúncio, como quem abriu
            try (java.net.DatagramSocket d = new java.net.DatagramSocket()) {
                for (;; Thread.sleep(200)) d.send(new java.net.DatagramPacket(m, m.length, java.net.InetAddress.getByName("127.0.0.1"), Lan.PORT));
            } catch (IOException | InterruptedException e) { /* acabou */ }
        });
        cry.setDaemon(true);
        cry.start();
        for (long end = System.currentTimeMillis() + 10000; b.g.lanFound() == 0 && System.currentTimeMillis() < end; ) Thread.sleep(50);
        must(b.g.lanFound() > 0, "o anúncio não chegou");
        b.step(16); b.shot("wifi-salas");
        b.tap(400, 15 + 73);
        cry.interrupt();
        must(!b.locked, "entrou na sala e ainda segura o MulticastLock");
        b.until(() -> b.g.screen == Game.Screen.ROOM, 16, "entrar na sala achada");
        a.step(16); a.shot("wifi-sala");
        b.step(16); b.shot("wifi-sala-baixo");
        b.tap(400 - 270 + 274 + 266 - 45, 6 + 71); on(b, "Guitarra"); b.until(() -> PartsCheck.parts(b.g.room).equals("guitarra guitarra"), 16, "trocar para a guitarra: " + b.g.room);
        on(b, "Baixo"); b.until(() -> PartsCheck.parts(b.g.room).equals("guitarra baixo"), 16, "e de volta ao baixo: " + b.g.room);
        b.g.key(Game.Key.BACK); b.step(16); b.step(16); must(b.g.screen == Game.Screen.ROOM && !has(b, "Lado a lado"), "voltar fecha só a janela");
        ScoresCheck.met(a, b);
        b.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); b.step(16);
        b.tap(300, 310); must(b.g.screen == Game.Screen.ROOM, "anfitrião que não sabe ligar a voz: sem botão");
        b.until(() -> b.g.iReady(), 16, "sem a voz, ali é o Pronto"); b.tap(300, 310); b.until(() -> !b.g.iReady(), 16, "desfazer o Pronto");
        b.g.talk.said("{\"t\":\"send\",\"m\":{\"t\":\"ice\"}}"); b.step(16);
        b.until(() -> b.g.talk.served, 16, "resposta do anfitrião para a voz");
        must(b.said.get(b.said.size() - 1).getJSONObject("m").getBoolean("lan"), "a página da voz precisa saber que é Wi-Fi: " + b.said);
        b.step(16); b.shot("wifi-voz"); b.tap(300, 310); must(b.g.screen == Game.Screen.VOICE, "menu da voz na Wi-Fi");
        b.g.key(Game.Key.BACK); b.step(16);
        a.tap(500, 6 + 302); b.tap(500, 6 + 302);
        for (long end = System.currentTimeMillis() + 20000; (a.g.screen != Game.Screen.PLAY || b.g.screen != Game.Screen.PLAY) && System.currentTimeMillis() < end; Thread.sleep(12)) { a.step(12); b.step(12); }
        must(a.g.screen == Game.Screen.PLAY && b.g.screen == Game.Screen.PLAY, "começar junto: " + a.g.screen + " " + b.g.screen);
        must(a.g.rules.notes.length == a.g.song.parts.get("guitarra")[1] && b.g.rules.notes.length == b.g.song.parts.get("baixo")[1] && a.g.rules.notes.length != b.g.rules.notes.length, "cada um com o seu instrumento: " + a.g.rules.notes.length + " e " + b.g.rules.notes.length);
        a.g.pause();                                        // quem abriu saiu do app, e o desenho dele parou
        for (long end = System.currentTimeMillis() + 3000; b.g.screen == Game.Screen.PLAY && System.currentTimeMillis() < end; Thread.sleep(12)) b.step(12);
        must(b.g.screen == Game.Screen.ONLINE, "quem ficou não soube que a sala fechou: " + b.g.screen);
        b.shot("wifi-acabou");
        a.step(16); a.g.close(); b.g.close();
        System.out.println("  ok   telas da Wi-Fi: abrir, achar, entrar, começar junto e avisar quando a sala fecha");
    }

    /** Gestos na câmera na sala: a câmera antes do Pronto, a que não abre e a que cai no meio não param ninguém. */
    static void handRoom() throws Exception {
        Phone.camera = true;
        Phone a = new Phone(800, new HashMap<>(java.util.Collections.singletonMap("mao", "0 0 libras 7")), null, true);      // sozinho, toca em Libras: na sala é a pinça
        Phone.camera = false;
        a.join(); a.step(16); plank(a, 1);
        a.typed = "Ana"; nick(a); host(a);
        a.until(() -> a.g.roomCode() != null, 16, "abrir a sala na Wi-Fi"); a.step(16);
        Online o = new Online("ws://127.0.0.1:" + a.g.lanPort());
        try {
            o.enter(Online.msg("join", "v", 3, "name", "Bia", "pic", "saci", "room", a.g.roomCode()), "Bia");
            next(o, "room", 5000);
            a.tap(615, 6 + 154); a.step(16);                // o do celular abre os ajustes da sala
            for (String how : new String[] {"dedos", "mao"}) { on(a, how.equals("mao") ? "Gestos na câmera" : "Polegares"); a.until(() -> a.g.roomText().contains("\"hands\":\"" + how + "\""), 16, "no celular: " + how); a.step(16); }
            on(a, "Fechar"); a.step(16);              // com o dedo: a tecla de voltar diz que a pessoa está no controle
            a.until(() -> a.g.roomText().contains("\"way\":\"mao\""), 16, "a sala sabe que é com a mão"); a.step(16);
            must(a.page0 == null, "a câmera não liga antes do Pronto");
            a.tap(500, 6 + 302); a.step(16);
            HandCheck.Page w = a.page0;
            must(w != null && !a.g.iReady(), "o Pronto liga a câmera"); w.say("pronto"); a.step(16); a.shot("mao-sala-ligando");
            w.say("aberta", "n", w.last().getInt("n"), "ok", false, "why", "A câmera não foi liberada."); a.step(16); a.step(16);
            a.until(() -> !a.g.roomText().contains("\"way\":\"mao\""), 16, "sem câmera, com os polegares"); a.step(16); a.shot("mao-sala-negada");
            must(!a.g.iReady() && a.g.notice().contains("liberada"), "diz por que não abriu: " + a.g.notice());
            a.g.noHand(false); a.until(() -> a.g.roomText().contains("\"way\":\"mao\""), 16, "de novo com a mão"); a.step(16);
            a.tap(500, 6 + 302); a.step(16);
            HandCheck.Page v = a.page0; if (v != w) { v.say("pronto"); a.step(16); }
            v.say("salvar", "on", true, "fix", 0); v.open(); a.until(() -> a.g.iReady(), 16, "câmera aberta, pronto"); a.shot("mao-sala");
            must("0 0 libras 7".equals(a.prefs.get("mao")) && !a.g.hand.on, "a sala não muda as Opções: " + a.prefs);
            int asked = v.last().getInt("n");
            o.send(Online.msg("ready", "on", true));
            next(o, "load", 8000); o.send(Online.msg("loaded"));
            for (int i = 0; i < 400 && v.last().optInt("n") <= asked; i++) { a.step(12); Thread.sleep(5); }
            v.open();
            a.until(() -> a.g.screen == Game.Screen.PLAY, 12, "começar com a mão");
            must(v.how == Hand.SMALL || a.g.byHand(), "a partida é com a mão");
            must(v.last().getString("mode").equals("pinca") && a.g.board.letters == null, "na sala, a mão é a pinça: " + v.last());
            for (Rules.Note n : a.g.rules.notes) must(n.pull == null && n.to == null, "nota de arrastar com a mão");
            a.until(() -> a.snd.pos > 2500, 12, "a entrada passar"); a.step(16); a.shot("mao-sala-partida");
            v.say("caiu"); a.step(16); a.step(16);
            must(a.g.screen == Game.Screen.PLAY && !a.g.byHand(), "a câmera caiu, e a partida segue com os polegares: " + a.g.screen);
            int hits = a.g.rules.hits;
            for (int i = 0; i < 700 && a.g.rules.hits == hits && a.g.screen == Game.Screen.PLAY; i++) {      // aperta na tela a próxima nota
                for (Rules.Note n : a.g.rules.notes) if (n.st == 0 && Math.abs(n.ms - a.snd.pos) < 30) for (int l = 0; l < a.g.rules.lanes; l++) if ((n.mask >> l & 1) != 0) a.tap(a.g.board.pads[l][0], a.g.board.pads[l][1]);
                a.step(12); Thread.sleep(6);
            }
            must(a.g.rules.hits > hits, "os polegares não tocaram depois da câmera");
        } finally { o.close(); a.g.close(); }
        System.out.println("  ok   mão na sala: câmera antes do Pronto, negada e caída, e a partida segue com os polegares");
    }

    /** Sala de oito na Wi-Fi: um aparelho com as telas e sete só na conversa. */
    static void crowd() throws Exception {
        Phone a = new Phone(800, new HashMap<>(), null, true);
        a.web = true; a.join(); a.step(16);
        plank(a, 1);
        a.typed = "Ana"; nick(a);
        host(a);
        a.until(() -> a.g.roomCode() != null, 16, "abrir a sala na Wi-Fi");
        a.step(16);
        List<Online> l = new ArrayList<>();
        try {
            a.tap(550, 6 + 154); a.step(16);                // "2 pessoas" abre os ajustes da sala
            for (int n = 3; n <= 8; n += n < 4 ? 1 : 2) { int want = n; on(a, "" + n); a.until(() -> a.g.roomSize() == want, 16, "sala para " + n); a.step(16); }
            on(a, "Fechar"); a.step(16);              // com o dedo: a tecla de voltar diz que a pessoa está no controle
            Online old = new Online("ws://127.0.0.1:" + a.g.lanPort());
            old.enter(Online.msg("join", "v", 2, "name", "Velho", "room", a.g.roomCode()), "Velho");
            must(next(old, "err", 5000).getString("code").equals("versao"), "versão antiga em sala grande"); old.leave(); old.close();
            for (int i = 1; i < 8; i++) {
                Online o = new Online("ws://127.0.0.1:" + a.g.lanPort());
                l.add(o);
                o.enter(Online.msg("join", "v", 3, "name", i > 5 ? "Bia" : "Pessoa " + i, "pic", "saci", "room", a.g.roomCode()), "P" + i);
                must(next(o, "room", 5000).getInt("size") == 8, "entrar na sala de oito");
            }
            a.tap(325, 6 + 154);                            // Duelo
            a.until(() -> a.g.roomText().contains("\"mode\":\"duelo\""), 16, "escolher duelo"); a.step(16);
            crowdVoice(a, l);
            for (int i = 0; i < 6; i++) l.get(i).send(Online.msg("ready", "on", true));
            for (int i = 0; i < 30; i++) { Thread.sleep(12); a.step(12); }
            a.shot("turma-sala");
            a.g.auto = true;                                // toca sozinho: a fogueira não pode apagar antes da hora
            l.get(6).send(Online.msg("ready", "on", true));
            a.tap(500, 6 + 302);
            for (Online o : l) { must(next(o, "load", 8000).getJSONArray("players").length() == 8, "lista da partida"); o.send(Online.msg("loaded")); }
            a.until(() -> a.g.screen == Game.Screen.PLAY, 12, "começar com oito");
            a.until(() -> a.snd.pos > 2500, 12, "a entrada passar");
            for (int k = 0; k < 40; k++) {
                for (int i = 0; i < 7; i++) if (k % 4 == 0) l.get(i).send(Online.msg("state", "score", 100 * (i + 1) * (k + 1), "combo", 1, "mult", 1, "rock", 500, "swing", 0));
                for (int i = 0; i < 8; i++) { Thread.sleep(12); a.step(12); }
                if (k == 20) { l.get(0).leave(); l.get(1).send(Online.msg("end", "score", 150, "hits", 3, "misses", 2, "best", 3, "failed", true)); }
            }
            for (Board.Mate q : a.g.board.mate.crowd) must(q.talking == q.name.equals("Pessoa 3"), "na partida, só quem fala fica verde: " + q.name);
            a.shot("turma-duelo");
            must(a.g.screen == Game.Screen.PLAY, "uma pessoa saiu, outra apagou, e a partida segue");
            for (int i = 2; i < 7; i++) l.get(i).send(Online.msg("end", "score", 150, "hits", 3, "misses", 2, "best", 3, "failed", true));
            a.until(() -> a.g.resultText() != null, 12, "resultado da turma");
            JSONObject r = new JSONObject(a.g.resultText());
            must(r.getBoolean("won") && r.getJSONArray("players").length() == 8 && r.getJSONArray("players").getJSONObject(0).getInt("place") == 1, "sobrou uma pessoa com a fogueira acesa: " + r);
            a.step(16); a.shot("turma-fim");
        } finally { for (Online o : l) o.close(); a.g.close(); }
        System.out.println("  ok   sala de oito na Wi-Fi: tamanho, versão antiga de fora, placar, saída no meio e colocação");
    }

    /** Voz na sala de oito: uma ligação para cada pessoa, o sinal só para quem é, e quem fala aparece na plaquinha. */
    static void crowdVoice(Phone a, List<Online> l) throws Exception {
        a.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); a.step(16);
        JSONObject last = a.said.get(a.said.size() - 1);
        for (JSONObject o : a.said) if (o.optString("k").equals("peers")) last = o;
        JSONArray list = last.getJSONArray("list"), in = new JSONObject(a.g.roomText()).getJSONArray("players");
        must(list.length() == 7, "uma ligação para cada pessoa: " + a.said);
        java.util.Set<Integer> n = new java.util.HashSet<>();
        for (int i = 0; i < 7; i++) { must(list.getJSONObject(i).getInt("you") == 0, "a oferta sai de quem chegou antes"); n.add(list.getJSONObject(i).getInt("n")); }
        must(n.size() == 7 && !n.contains(in.getJSONObject(0).getInt("n")), "números repetidos: " + n);
        int third = in.getJSONObject(3).getInt("n"), mine = in.getJSONObject(0).getInt("n");
        a.g.talk.said("{\"t\":\"send\",\"m\":{\"t\":\"ice\"}}"); a.until(() -> a.g.talk.served, 16, "endereços da Wi-Fi em sala grande");
        a.g.talk.said("{\"t\":\"send\",\"m\":{\"t\":\"rtc\",\"k\":\"oi\",\"id\":\"a1\",\"on\":true,\"to\":" + third + "}}"); a.step(16);
        JSONObject m = next(l.get(2), "rtc", 5000);
        must(m.getInt("from") == mine && !m.has("to") && m.getString("id").equals("a1"), "sinal com o número de quem mandou: " + m);
        l.get(2).send(Online.msg("rtc", "k", "oi", "id", "b1", "on", true, "to", mine));
        a.until(() -> a.said.get(a.said.size() - 1).toString().contains("b1"), 16, "resposta até a página da voz");
        must(a.said.get(a.said.size() - 1).getJSONObject("m").getInt("from") == third, "de quem veio: " + a.said.get(a.said.size() - 1));
        Thread.sleep(150);
        for (int i = 0; i < 7; i++) if (i != 2) for (JSONObject o; (o = l.get(i).inbox.poll()) != null; ) must(!o.optString("t").equals("rtc"), "sinal para a pessoa errada: " + i);
        a.g.talk.said("{\"t\":\"who\",\"n\":" + third + ",\"on\":true,\"f\":1}"); a.step(16);
        must(a.g.talk.speaks(third) && a.g.talk.filterOf(third) == 1, "quem fala"); a.shot("turma-voz-sala");
        on(a, "Voz"); must(a.g.screen == Game.Screen.VOICE, "menu da voz na sala grande"); a.step(16); a.shot("turma-voz"); on(a, "Fechar"); a.step(16); must(a.g.screen == Game.Screen.ROOM, "fechar volta para a sala");
    }

    /** Versão nova: compara, avisa, baixa, confere e só então entrega ao Android. */
    static void update() throws Exception {
        String[][] pairs = {{"v0.15.0", "0.14.0", "1"}, {"v0.14.0", "0.14.0", ""}, {"v0.9.9", "0.14.0", ""}, {"v0.14.10", "0.14.9", "1"}, {"v1.0.0", "0.99.99", "1"}, {"v0.14.0", "0.14.0-3-gabc1234", ""}, {"v9.0.0", "b7daf22", ""}, {"v9", "0.14.0", ""}};
        for (String[] p : pairs) must(Update.newer(p[0], p[1]) == !p[2].isEmpty(), p[0] + " x " + p[1]);
        String body = "Baixe o `.chd`\n\n## What's Changed\n* feat(som): uivo de verdade (#50) by @L1NDS0N in https://github.com/x/y/pull/54\n* @x made their first contribution in https://z\n\n**Full Changelog**: https://w";
        must(Update.tidy(body).equals(java.util.Collections.singletonList("Uivo de verdade")), "novidades: " + Update.tidy(body));
        byte[] apk = new byte[300000];
        new java.util.Random(7).nextBytes(apk);
        StringBuilder sum = new StringBuilder();
        for (byte b : java.security.MessageDigest.getInstance("SHA-256").digest(apk)) sum.append(String.format("%02x", b));
        com.sun.net.httpserver.HttpServer s = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        String root = "http://127.0.0.1:" + s.getAddress().getPort() + "/";
        String[] tag = {"v0.14.0"}, link = {root + "f/"}; boolean[] spoil = {false}, down = {false};
        s.createContext("/", e -> {
            boolean f = e.getRequestURI().getPath().startsWith("/f/");
            byte[] b = apk.clone();
            if (spoil[0]) b[1234] ^= 1;
            if (!f) b = new JSONObject().put("tag_name", tag[0]).put("body", body).put("assets", new JSONArray().put(new JSONObject().put("browser_download_url", link[0] + "guitarrero.chd").put("digest", "sha256:" + sum))
                .put(new JSONObject().put("browser_download_url", link[0] + "guitarrero.apk").put("digest", "sha256:" + sum))).toString().getBytes("UTF-8");
            e.sendResponseHeaders(down[0] ? 503 : 200, b.length);
            try (java.io.OutputStream o = e.getResponseBody()) { o.write(b); } catch (IOException x) { }
        });
        s.start();
        Update.api = root + "latest"; Update.from = root + "f/";
        Map<String, String> prefs = new HashMap<>();
        prefs.put("update", "0");
        Phone p = new Phone(640, prefs, out, false);
        p.step(16);
        java.lang.reflect.Field here = Update.class.getDeclaredField("here");
        here.setAccessible(true);
        here.set(p.g.up, "0.14.0");
        openOptions(p); option(p, "about"); p.step(16);
        must(p.g.screen == Game.Screen.ABOUT, "tela Sobre: " + p.g.screen);
        p.shot("sobre");
        p.tap(450, 317); p.until(() -> p.g.up.status.startsWith("Você já tem"), 16, "igual");
        down[0] = true;
        p.tap(450, 317); p.until(() -> p.g.up.status.startsWith("Não deu"), 16, "GitHub fora do ar");
        down[0] = false; tag[0] = "v0.15.0"; link[0] = "http://outro.lugar/";
        p.tap(450, 317); p.until(() -> p.g.up.status.startsWith("A versão nova ainda"), 16, "endereço de fora do projeto");
        link[0] = root + "f/";
        p.tap(450, 317); p.until(() -> p.g.up.version.equals("0.15.0"), 16, "versão nova");
        p.shot("atualizar");
        spoil[0] = true;
        p.tap(450, 317); p.until(() -> p.g.up.status.startsWith("O arquivo chegou com defeito"), 16, "arquivo adulterado");
        must(p.installed == null && !new File(p.cache(), "guitarrero.apk").exists(), "arquivo adulterado não pode ser instalado");
        p.until(() -> p.jobs.isEmpty() && p.told.size() == 1, 16, "avisar que não deu");
        must(p.told.get(0).startsWith("A atualização não deu certo | O arquivo chegou com defeito"), "aviso: " + p.told);
        spoil[0] = false; p.refuse = Game.Host.OTHER_KEY;
        p.tap(450, 317); p.until(() -> p.g.up.status.equals(Game.Host.OTHER_KEY), 16, "outra assinatura");
        p.refuse = null; p.installed = null;
        p.tap(450, 317); p.until(() -> p.installed != null, 16, "instalar");
        must(java.util.Arrays.equals(p.installed, apk), "arquivo entregue ao Android");
        p.until(() -> p.jobs.isEmpty(), 16, "fim do trabalho");
        must(p.told.get(2).isEmpty(), "quem conta que instalou é o Android: " + p.told);
        p.tap(400, 270); must(p.page.endsWith("/releases/latest"), "página: " + p.page);
        on(p, "Fechar"); must(p.g.screen == Game.Screen.OPTIONS, "o X volta a Opções"); p.g.key(Game.Key.BACK); p.step(16); p.step(16); must(p.g.screen == Game.Screen.MENU, "e dali ao Início: " + p.g.screen);
        p.shot("menu-atualizar");
        for (Game.Key k : new Game.Key[] {Game.Key.DOWN, Game.Key.RIGHT, Game.Key.RIGHT, Game.Key.DOWN, Game.Key.OK}) { p.g.key(k); p.step(16); }
        must(p.g.screen == Game.Screen.ABOUT, "o controle não chegou nas tábuas do menu");
        s.stop(0);
        System.out.println("  ok   atualização: compara versões, confere o arquivo e recusa o adulterado");
    }

    /** Próxima mensagem do tipo pedido; as outras passam. */
    static JSONObject next(Online o, String t, long ms) throws Exception {
        for (long end = System.currentTimeMillis() + ms; System.currentTimeMillis() < end; ) {
            JSONObject m = o.inbox.poll();
            if (m == null) { Thread.sleep(5); continue; }
            if (m.getString("t").equals(t)) return m;
            must(!m.getString("t").equals("err"), "erro do anfitrião: " + m);
        }
        throw new AssertionError("não chegou " + t);
    }
    static JSONObject next2(Online o, String t) throws Exception {        // aceita o erro que next recusa
        for (long end = System.currentTimeMillis() + 5000; System.currentTimeMillis() < end; ) { JSONObject m = o.inbox.poll(); if (m == null) Thread.sleep(5); else if (m.getString("t").equals(t)) return m; }
        throw new AssertionError("não chegou " + t);
    }
    static JSONObject cardOf(String x, String y) {
        String f = new String(new char[32]).replace("\0", x), c = new String(new char[32]).replace("\0", y);
        return new JSONObject().put("id", Card.id(f, c)).put("title", "Minha").put("artist", "Eu").put("ms", 20000).put("size", 1000000).put("notes", new JSONArray("[5,6,7,8]")).put("file", f).put("chart", c);
    }
    /** Sala com os dois dentro. */
    static JSONObject full(Online o) throws Exception {
        for (long end = System.currentTimeMillis() + 5000; System.currentTimeMillis() < end; ) {
            JSONObject m = next(o, "room", 5000);
            if (m.getJSONArray("players").length() == 2) return m;
        }
        throw new AssertionError("a sala não encheu");
    }

    static final LanHost.Songs SONGS = new LanHost.Songs() {
        public String first() { return "a"; }
        public boolean has(String id) { return id.equals("a") || id.equals("b"); }
        public int length(String id) { return 3000; }
        public int notes(String id, int diff, String part) { return part.equals("baixo") ? 6 : 10; }
        public boolean plays(String id, String part) { return part.equals("guitarra") || id.equals("b") && part.equals("baixo"); }
    };

    /** Sala na Wi-Fi: LanHost com dois Online no mesmo processo (sala, largada, resultado) e o beacon ida e volta em loopback. */
    static void lan() throws Exception {
        must(Lan.parse("lixo".getBytes(), 4, "1.2.3.4", 0) == null, "beacon que não é JSON");
        byte[] other = "{\"g\":\"outro\",\"v\":1,\"room\":\"FOGO\",\"port\":9}".getBytes();
        must(Lan.parse(other, other.length, "1.2.3.4", 0) == null, "beacon de outro jogo");
        byte[] ok = Lan.beacon("FOGO", "Ana", 4321, 1, 2, "sala");
        Lan.Seen z = Lan.parse(ok, ok.length, "10.0.0.7", 5);
        must(z != null && z.room.equals("FOGO") && z.name.equals("Ana") && z.port == 4321 && z.players == 1 && z.open() && z.ip.equals("10.0.0.7"), "beacon lido");

        for (String bad : new String[] {"\"room\":\"fogo!\",\"port\":4321,\"players\":1", "\"room\":\"FOGO\",\"port\":80,\"players\":1", "\"room\":\"FOGO\",\"port\":4321,\"players\":9"}) {
            byte[] d = ("{\"g\":\"guitarrero\",\"v\":1,\"name\":\"Ana\",\"phase\":\"sala\"," + bad + "}").getBytes();
            must(Lan.parse(d, d.length, "1.2.3.4", 0) == null, "anúncio falso aceito: " + bad);
        }
        must(Lan.near(java.net.InetAddress.getByName("192.168.0.9")) && !Lan.near(java.net.InetAddress.getByName("8.8.8.8")), "só a rede local");
        String me = "{\"name\":\"Ana\",\"diff\":%s,\"ready\":false,\"online\":true}", sala = "{\"t\":\"room\",\"room\":\"FOGO\",\"you\":%s,\"phase\":\"sala\",\"mode\":\"dupla\",\"lanes\":5,\"song\":\"a\",\"players\":[%s]}";
        must(Lan.sane(new JSONObject(String.format(sala, "0", String.format(me, "1"))), null, 0), "sala boa recusada");
        must(!Lan.sane(new JSONObject(String.format(sala, "0", String.format(me, "77"))), null, 0) && !Lan.sane(new JSONObject(String.format(sala, "5", String.format(me, "1"))), null, 0), "sala que derrubaria a tela");
        must(!Lan.sane(new JSONObject("{\"t\":\"load\",\"diff\":1,\"lanes\":5,\"mode\":\"dupla\"}"), null, 0) && !Lan.sane(new JSONObject("{\"t\":\"go\",\"at\":9e15}"), null, 0), "largada sem sala ou fora de hora");

        must(Lan.sane(new JSONObject("{\"t\":\"ice\",\"turn\":false,\"servers\":[]}"), null, 0) && !Lan.sane(new JSONObject("{\"t\":\"ice\",\"turn\":false,\"servers\":[{\"urls\":\"stun:x\"}]}"), null, 0)
            && !Lan.sane(new JSONObject("{\"t\":\"ice\",\"turn\":true,\"servers\":[]}"), null, 0) && !Lan.sane(new JSONObject("{\"t\":\"rtc\",\"k\":\"offer\",\"id\":\"x\",\"sdp\":\"lixo\"}"), null, 0), "anfitrião mandando a voz para fora");
        int bp;
        try (java.net.DatagramSocket d = new java.net.DatagramSocket(0)) { bp = d.getLocalPort(); }
        LanHost h = new LanHost(SONGS, bp, java.util.Collections.singletonList(java.net.InetAddress.getByName("127.0.0.1")), 20000, 5000, 200);
        int port = h.start();
        Lan.Finder f = new Lan.Finder(bp);
        Online a = new Online("ws://127.0.0.1:" + port), b = new Online("ws://127.0.0.1:" + port), c = new Online("ws://127.0.0.1:" + port);
        try {
            Thread.sleep(1300);
            must(f.rooms().isEmpty(), "sem sala não há beacon");
            a.enter(Online.msg("create", "name", "Ana", "pic", "saci", "wear", new JSONArray("[\"palha\",\"palha\",\"../x\",7,\"lua\"]"), "part", "auto"), "Ana");
            String code = next(a, "room", 5000).getString("room");
            Lan.Seen s = null;
            for (long end = System.currentTimeMillis() + 4000; s == null && System.currentTimeMillis() < end; Thread.sleep(50)) for (Lan.Seen q : f.rooms()) s = q;
            must(s != null, "o beacon não chegou");
            must(s.room.equals(code) && s.name.equals("Ana") && s.port == port && s.players == 1 && s.open() && s.ip.equals("127.0.0.1"), "beacon: " + s.room + " " + s.name + " " + s.port);
            c.enter(Online.msg("join", "name", "Zé", "room", "XXXX"), "Zé");
            must(next(c, "err", 5000).getString("code").equals("sala"), "sala que não existe");
            b.enter(Online.msg("join", "name", "Bia", "room", code.toLowerCase(), "part", "auto"), "Bia");
            JSONObject r = full(b);
            must(r.getJSONArray("players").getJSONObject(0).getString("pic").equals("saci") && !r.getJSONArray("players").getJSONObject(1).has("pic"), "rosto na sala: " + r);
            must(r.getJSONArray("players").getJSONObject(0).getJSONArray("wear").toString().equals("[\"palha\",\"lua\"]") && !r.getJSONArray("players").getJSONObject(1).has("wear"), "adornos na sala: " + r);
            must(r.getInt("you") == 1 && r.getString("song").equals("a"), "Bia na sala: " + r);
            full(a);
            for (long end = System.currentTimeMillis() + 4000; s.players < 2 && System.currentTimeMillis() < end; Thread.sleep(50)) for (Lan.Seen q : f.rooms()) s = q;
            must(s.players == 2 && !s.open(), "beacon com a sala cheia");

            MemesCheck.lan(a, b);
            // voz: sem servidor de fora, só o combinado passa, e só para a outra pessoa
            a.send(Online.msg("ice"));
            must(Lan.sane(next(a, "ice", 5000), null, 0), "resposta ice");
            StringBuilder sdp = new StringBuilder("v=0");
            while (sdp.length() < 9000) sdp.append("\r\na=x");
            a.send(Online.msg("rtc", "k", "offer", "id", "abc", "sdp", "lixo"));
            a.send(Online.msg("rtc", "k", "offer", "id", "abc", "sdp", sdp.toString(), "outro", 1));
            JSONObject so = next(b, "rtc", 5000);
            must(so.getString("sdp").contentEquals(sdp) && !so.has("outro"), "oferta");
            b.send(Online.msg("rtc", "k", "ice", "id", "abc", "c", new JSONArray("[{\"candidate\":\"a\",\"sdpMid\":\"0\",\"sdpMLineIndex\":0},{\"candidate\":7},{\"candidate\":\"b\",\"sdpMid\":null,\"sdpMLineIndex\":99}]")));
            must(next(a, "rtc", 5000).getJSONArray("c").length() == 1, "endereços");
            a.send(Online.msg("rtc", "k", "oi", "id", "abc", "on", true, "f", 4)); must(next(b, "rtc", 5000).getInt("f") == 4, "filtro no oi");
            for (Object bad : new Object[] {"4", -1, 32, 1.5}) { a.send(Online.msg("rtc", "k", "oi", "id", "abc", "on", true, "f", bad)); must(!next(b, "rtc", 5000).has("f"), "filtro inválido: " + bad); }
            must(Signal.place(new JSONObject("{\"c\":[{\"candidate\":\"candidate:1 1 udp 9 7c84-fb.local 60355 typ host\"}]}"), "192.168.0.9").getJSONArray("c").getJSONObject(0).getString("candidate").equals("candidate:1 1 udp 9 192.168.0.9 60355 typ host"), "nome .local");
            ScoresCheck.letters(a, b);
            Signal quota = new Signal();
            int pass = 0;
            for (int i = 0; i < 100; i++) if (quota.fits(10, 50000)) pass++;
            must(pass == 60 && quota.fits(10, 70000) && !quota.fits(98304, 70001), "cota da sinalização");
            double c0 = a.now(false);
            must(Math.abs(c0 - System.currentTimeMillis()) < 60 && Math.abs(a.now(false) - b.now(false)) < 40, "relógio da sala: " + (c0 - System.currentTimeMillis()));

            // dupla: sala, largada, placar do outro, ponteiro único e resultado
            a.send(Online.msg("diff", "diff", 2)); b.send(Online.msg("ready", "on", true)); a.send(Online.msg("ready", "on", true));
            JSONObject la = next(a, "load", 5000), lb = next(b, "load", 5000);
            must(la.getString("song").equals("a") && la.getInt("diff") == 2 && lb.getInt("diff") == 1 && la.getString("mode").equals("dupla"), "load " + la + lb);
            a.send(Online.msg("loaded")); b.send(Online.msg("loaded"));
            long at = next(a, "go", 5000).getLong("at");
            must(next(b, "go", 5000).getLong("at") == at && at - System.currentTimeMillis() < 1000, "go combinado");
            a.send(Online.msg("state", "score", -5, "combo", 1, "mult", 1, "rock", 500, "swing", 0));         // recusado
            a.send(Online.msg("state", "n", 7, "at", 1234, "score", 100, "combo", 1, "mult", 1, "rock", 500, "swing", 20));
            JSONObject st = next(b, "state", 5000);
            must(st.getInt("score") == 100 && st.getInt("n") == 7 && st.getInt("at") == 1234 && st.getInt("team") == 520 && next(a, "team", 5000).getInt("rock") == 520, "placar do outro: " + st);
            a.send(Online.msg("end", "score", 1000, "hits", 10, "misses", 0, "best", 10, "failed", false));
            must(next(a, "err", 5000).getString("code").equals("placar"), "fim antes da música acabar");
            Thread.sleep(Math.max(0, at + 700 - System.currentTimeMillis()));
            a.send(Online.msg("end", "score", 1000, "hits", 10, "misses", 0, "best", 10, "failed", false));
            b.send(Online.msg("end", "score", 600, "hits", 10, "misses", 0, "best", 10, "failed", false));
            JSONObject ra = next(a, "result", 5000), rb = next(b, "result", 5000);
            must(ra.getLong("team") == 1600 && ra.getInt("you") == 0 && rb.getInt("you") == 1 && ra.getJSONArray("players").length() == 2 && ra.isNull("winner"), "resultado da dupla: " + ra);
            must(ra.getJSONArray("players").getJSONObject(0).getInt("pct") == 100, "pct");
            must(ra.getJSONArray("players").getJSONObject(0).getString("pic").equals("saci") && ra.getJSONArray("players").getJSONObject(0).getJSONArray("wear").length() == 2, "rosto no resultado");

            // duelo: feitiço chega no outro e quem apaga perde
            a.send(Online.msg("set", "mode", "duelo"));
            JSONObject mode;
            do mode = next(b, "room", 5000); while (!mode.getString("mode").equals("duelo"));
            must(mode.getJSONArray("players").length() == 2, "modo do duelo");
            a.send(Online.msg("way", "way", "toque")); a.send(Online.msg("set", "arrows", "com"));
            do mode = next(b, "room", 5000); while (!mode.getString("arrows").equals("com"));
            must(mode.getJSONArray("players").getJSONObject(0).getString("way").equals("toque") && Lan.sane(mode, null, 0), "setas da sala: " + mode);
            // mesma dificuldade: vale a de quem criou a sala, e a outra pessoa não muda
            b.send(Online.msg("diff", "diff", 3)); a.send(Online.msg("set", "same", true)); b.send(Online.msg("diff", "diff", 0)); a.send(Online.msg("diff", "diff", 1));        // 1, e não o 2 de antes: a espera de baixo só acaba com a mudança feita, que tira o Pronto dos dois
            do mode = next(b, "room", 5000); while (!mode.optBoolean("same") || mode.getJSONArray("players").getJSONObject(0).getInt("diff") != 1);
            must(mode.getJSONArray("players").getJSONObject(1).getInt("diff") == 1, "mesma dificuldade: " + mode);
            a.send(Online.msg("ready", "on", true)); b.send(Online.msg("ready", "on", true));
            must(next(a, "load", 5000).getString("mode").equals("duelo") && next(b, "load", 5000).getString("mode").equals("duelo"), "load do duelo");
            a.send(Online.msg("loaded")); b.send(Online.msg("loaded"));
            next(a, "go", 5000); next(b, "go", 5000);
            a.send(Online.msg("cast", "power", "susto"));
            must(next(b, "hurt", 5000).getString("power").equals("susto"), "feitiço");
            a.send(Online.msg("end", "score", 150, "hits", 3, "misses", 2, "best", 3, "failed", true));
            JSONObject d = next(b, "result", 5000);
            must(d.getString("winner").equals("Bia") && d.getBoolean("won") && !next(a, "result", 5000).getBoolean("won"), "quem apagou perdeu: " + d);

            PartsCheck.room(a, b);

            b.leave();
            must(next(a, "left", 5000).getString("name").equals("Bia"), "saída avisada");

            // lixo, enxurrada e conexões demais não derrubam a sala nem quem está nela
            List<java.net.Socket> junk = new ArrayList<>();
            for (int i = 0; i < 30; i++) { java.net.Socket k = new java.net.Socket("127.0.0.1", port); k.getOutputStream().write("lixo\n\n".getBytes()); junk.add(k); }
            for (java.net.Socket k : junk) k.close();
            for (int i = 0; i < 200; i++) c.send(Online.msg("ping", "c", i));
            Thread.sleep(300);
            a.send(Online.msg("set", "mode", "dupla"));
            JSONObject again;
            do again = next(a, "room", 5000); while (!again.getString("mode").equals("dupla"));

            // bloco: ficha conferida, largada só com a música nos dois e avanço
            b.enter(Online.msg("join", "name", "Bia", "room", code), "Bia");
            full(b);
            JSONObject own = cardOf("ab", "cd");
            a.send(Online.msg("list", "list", new JSONArray().put(new JSONObject(own.toString()).put("size", 90000000))));
            must(next2(a, "err").getString("code").equals("bloco"), "ficha grande demais");
            b.send(Online.msg("suggest", "song", own));
            JSONObject idea = next(a, "suggest", 5000);
            must(idea.getString("name").equals("Bia") && Lan.sane(idea, null, 0), "sugestão");
            a.send(Online.msg("list", "list", new JSONArray().put(own).put(new JSONObject().put("id", "b"))));
            JSONObject two;
            do two = next(b, "room", 5000); while (two.getJSONArray("list").length() < 2);
            must(two.getString("song").equals(own.getString("id")) && Lan.sane(two, null, 0), "lista: " + two);
            must(!Lan.sane(new JSONObject(two.toString()).put("pos", 7), null, 0) && !Lan.sane(new JSONObject(two.toString()).put("list", new JSONArray().put(new JSONObject(own.toString()).put("title", 3))), null, 0), "lista falsa");
            a.send(Online.msg("have", "ids", new JSONArray().put(own.getString("id")))); a.send(Online.msg("ready", "on", true));
            must(next2(a, "err").getString("code").equals("falta"), "largada sem a música do outro lado");
            b.send(Online.msg("have", "ids", new JSONArray().put(own.getString("id")).put("b")));
            for (JSONObject x = next(a, "room", 5000); !x.getJSONArray("players").getJSONObject(1).getJSONArray("have").toString().contains(own.getString("id")); ) x = next(a, "room", 5000);     // são duas ligações: espera o "tenho" chegar
            b.send(Online.msg("ready", "on", true)); a.send(Online.msg("ready", "on", true));
            must(next(a, "load", 5000).getString("song").equals(own.getString("id")) && next(b, "load", 5000) != null, "largada do bloco");
            a.send(Online.msg("loaded")); b.send(Online.msg("loaded")); next(a, "go", 5000);
            b.leave();
            must(!next(a, "result", 5000).getBoolean("more"), "saiu gente: não avança");
            a.send(Online.msg("set", "song", "b"));

            // fechou a sala: quem entrou é avisado na hora, e não sobra linha nenhuma
            b.enter(Online.msg("join", "name", "Guitarrista Arretado da Silva", "pic", "../saci", "room", code), "Bia");
            JSONObject last;
            do last = full(b).getJSONArray("players").getJSONObject(1); while (last.getString("name").equals("Bia"));     // recados da vez anterior
            must(last.getString("name").equals("Guitarrista Arretado") && !last.has("pic"), "nome cortado em 20 e rosto inválido fora: " + last);
            long t0 = System.currentTimeMillis();
            h.close();
            next(b, "lost", 5000);
            must(System.currentTimeMillis() - t0 < 2000, "quem ficou esperou demais: " + (System.currentTimeMillis() - t0) + " ms");
        } finally {
            a.close(); b.close(); c.close(); f.close(); h.close();
        }
        String stay = "";
        for (long end = System.currentTimeMillis() + 4000; System.currentTimeMillis() < end; Thread.sleep(50)) {
            stay = "";
            for (Thread x : Thread.getAllStackTraces().keySet()) if (x.getName().startsWith("lan-")) stay += x.getName() + " ";
            if (stay.isEmpty()) break;
        }
        must(stay.isEmpty(), "linhas que ficaram: " + stay);
        System.out.println("  ok   sala na Wi-Fi: anfitrião, beacon, largada e resultado");
    }

    /** Bloco no aparelho: escolher, sim, ofertas, receber, a gravação daqui, telas e pasta limpa ao sair. A página do envio é de mentira. */
    static void block(File teste) throws Exception {
        server = "http://127.0.0.1:9";
        cache = "cache-bloco";                               // os outros casos rodam ao mesmo tempo, e abrir o jogo limpa a pasta do bloco
        studioDir = new File(out, "estudio-bloco");
        File[] old = studioDir.listFiles();
        if (old != null) for (File f : old) f.delete();
        Phone ear = new Phone(800, new HashMap<>(), null, true);
        Studio st = new Studio(studioDir);                   // depois do aparelho acima, que também abre a pasta
        File in = new File(out, "entra.som");
        Files.copy(new File(teste, "coco-do-lobisomem.raw").toPath(), in.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        Studio.Item it = st.add(in, "Forró da Vó", "Zé", "Festa", "x|1", ear.decoder(), v -> true);
        ear.g.close();
        Phone p = new Phone(800, new HashMap<>(), null, true);
        p.web = true;
        String first = p.g.lib.songs.get(0).id, you = "{\"name\":\"Zeca\",\"diff\":1,\"ready\":false,\"online\":true,\"have\":%s,\"total\":%s}";
        java.util.function.BiFunction<JSONArray, Integer, JSONObject> room = (list, me) -> new JSONObject().put("t", "room").put("room", "FOGO").put("you", me).put("key", "k").put("phase", "sala").put("song", list.getJSONObject(0).getString("id")).put("mode", "dupla").put("lanes", 5)
            .put("list", list).put("pos", 0).put("players", new JSONArray().put(new JSONObject(String.format(you, "[]", 1200))).put(new JSONObject(String.format(you, "[]", 900))));
        JSONArray one = new JSONArray().put(new JSONObject().put("id", first));
        p.g.net.inbox.add(room.apply(one, 0)); p.step(16);
        p.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); p.step(16); p.step(16);
        p.shot("sala-bloco");
        p.tap(620, 6 + 116); must(p.g.screen == Game.Screen.BLOCK, "abrir o bloco: " + p.g.screen);
        p.shot("bloco");
        p.tap(600, 54 + 12 + 97); p.step(16); p.shot("bloco-escolher");
        p.tap(200, 54 + 14 + 19);
        p.until(() -> p.g.block.asking != null, 16, "conferir a música"); p.shot("bloco-sim");
        JSONObject card = p.g.block.asking;
        must(card.getLong("size") == st.audio(it).length() && Card.clean(card, false) != null && card.getInt("ms") == it.length, "ficha: " + card);
        must(p.g.block.size("a" + card.getString("file")) == 0, "ofereceu antes do sim");
        p.said.clear(); p.tap(300, 233);
        must(p.g.block.size("a" + card.getString("file")) == card.getLong("size") && p.g.block.read("a" + card.getString("file"), 1).length == Block.PIECE && p.g.block.read("a" + card.getString("file"), 999).length == 0, "ler os pedaços");
        must(p.said.toString().contains("\"share\":true"), "aceitar a ligação: " + p.said);
        p.said.clear();
        p.g.net.inbox.add(room.apply(new JSONArray().put(card).put(one.get(0)), 0)); p.step(16);
        String said = p.said.toString();
        must(said.contains("\"k\":\"offer\"") && said.contains("a" + card.getString("file")), "oferta: " + said);
        must(p.g.block.status(card).startsWith("esperando"), p.g.block.status(card));

        // do outro lado: falta tudo; recebe, confere e apaga
        final File kept = new File(out, "estudio-recebe");
        for (File d : new File[] {new File(kept, "charts"), kept}) { File[] l = d.listFiles(); if (l != null) for (File f : l) f.delete(); }
        studioDir = kept;
        Phone q = new Phone(800, new HashMap<>(), null, true);
        q.web = true;
        q.g.net.inbox.add(room.apply(one, 1)); q.step(16);
        q.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); q.step(16);
        q.g.net.inbox.add(room.apply(new JSONArray().put(card).put(one.get(0)), 1)); q.step(16); q.step(16);
        must(q.g.block.open().size() == 1, "falta uma");
        must(q.g.block.asks().size() == 1, "pergunta ao chegar"); q.tap(576, 45 + 228); q.step(16); must(q.g.block.asks().isEmpty() && q.g.block.open().size() == 1, "agora não: " + q.g.block.asks());
        q.shot("sala-falta");
        q.tap(620, 6 + 116); q.shot("bloco-falta");
        must(!q.said.toString().contains("\"f\":\"a" + card.getString("file")), "pediu antes do sim");
        q.said.clear(); q.tap(600, 54 + 12 + 139);
        must(q.said.toString().contains("\"k\":\"want\"") && q.said.toString().contains("\"share\":true"), "pedido: " + q.said);
        String fa = "a" + card.getString("file"), fn = "n" + card.getString("chart");
        byte[] all = p.g.block.read(fa, -1), bad = all.clone();
        bad[5] ^= 1;
        java.util.function.Consumer<byte[]> send = b -> { for (int i = 0; i * Block.PIECE < b.length; i++) must(q.g.block.write(fa, i, java.util.Arrays.copyOfRange(b, i * Block.PIECE, Math.min(b.length, (i + 1) * Block.PIECE))), "gravar"); };
        send.accept(bad); must(!q.g.block.finish(fa), "arquivo adulterado aceito");
        must(!q.g.block.write("../../x", 0, all) && !q.g.block.notes("n../x", "{}") && !q.g.block.write(fa, 400, new byte[9]), "nome ou tamanho de fora");
        q.g.talk.said("{\"t\":\"files\",\"e\":\"part\",\"f\":\"" + fa + "\",\"done\":500000,\"size\":" + all.length + "}"); q.step(16);
        must(q.g.block.status(card).startsWith("recebendo"), q.g.block.status(card)); q.shot("bloco-recebendo");
        send.accept(all); must(q.g.block.finish(fa) && q.g.block.notes(fn, new String(p.g.block.read(fn, -1), "UTF-8")), "arquivo bom recusado");
        q.g.talk.said("{\"t\":\"files\",\"e\":\"got\",\"f\":\"" + fa + "\"}"); q.step(16);
        must(q.g.block.local.size() == 1 && q.g.block.missing().isEmpty(), "recebida");
        q.g.net.inbox.add(new JSONObject("{\"t\":\"load\",\"song\":\"" + card.getString("id") + "\",\"diff\":3,\"lanes\":5,\"mode\":\"dupla\"}")); q.step(16);
        for (long end = System.currentTimeMillis() + 5000; !fa.equals(q.snd.loaded) && System.currentTimeMillis() < end; Thread.sleep(10)) q.step(16);
        must(fa.equals(q.snd.loaded), "carregar a recebida: " + q.snd.loaded);
        q.until(() -> q.g.pending != null, 16, "avisar que carregou");        // a largada só vem depois do "carreguei"
        q.g.net.inbox.add(new JSONObject().put("t", "go").put("at", q.g.net.now(false) + 100)); q.step(16);
        q.until(() -> q.g.screen == Game.Screen.PLAY, 16, "tocar a recebida");
        File dir = new File(q.cache(), "bloco");
        must(dir.list().length == 2, "pasta: " + java.util.Arrays.toString(dir.list()));
        q.g.pause(); must(dir.list().length == 0, "ficou no aparelho depois de sair: " + java.util.Arrays.toString(dir.list()));
        q.step(16);
        // o que chegou fica no Estúdio, mesmo saindo antes de acabar de guardar, e quem volta à sala não baixa de novo
        q.until(() -> q.g.studio.list().size() == 1, 16, "guardar a recebida");
        List<Studio.Item> had = q.g.studio.list();
        must(had.size() == 1 && had.get(0).tab.equals("Recebidas") && had.get(0).title.equals(card.getString("title")) && q.g.studio.audio(had.get(0)).length() == all.length, "guardada: " + had.size());
        q.g.studio.receive(card, new FileInputStream(q.g.studio.audio(had.get(0))), new FileInputStream(q.g.studio.chart(had.get(0))));
        must(q.g.studio.list().size() == 1, "duplicou");
        must(new Studio(kept).list().size() == 1, "sumiu ao reabrir");
        q.g.close();
        studioDir = kept;
        Phone z = new Phone(800, new HashMap<>(), null, true);
        z.web = true;
        z.g.net.inbox.add(room.apply(new JSONArray().put(card).put(one.get(0)), 1)); z.step(16);
        z.until(() -> z.g.block.missing().isEmpty(), 16, "achar a guardada");
        must(!z.said.toString().contains("\"f\":\"a" + card.getString("file")), "pediu de novo a que já tem");
        // no seletor da sala, antes da primeira do jogo vem a última da pessoa: o aviso aparece ali, e ela entra no lugar da outra
        z.g.net.inbox.add(room.apply(one, 0).put("same", false)); z.step(16);
        z.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); z.step(16); z.step(16);
        z.tap(256, 6 + 116); z.until(() -> z.g.block.asking != null, 16, "conferir a do seletor");
        must(z.g.screen == Game.Screen.ROOM, "saiu da sala: " + z.g.screen);
        z.said.clear(); z.tap(300, 233); z.step(16);
        must(z.g.block.asking == null && z.g.block.from.containsKey(card.getString("id")), "escolha do seletor");
        z.g.net.inbox.add(room.apply(new JSONArray().put(card), 0).put("same", true)); z.step(16); z.step(16);
        z.shot("sala-minha");
        // do outro lado, o botão principal recebe
        studioDir = new File(out, "estudio-vazio-2");
        Phone y = new Phone(800, new HashMap<>(), null, true);
        y.web = true;
        y.g.net.inbox.add(room.apply(new JSONArray().put(card), 1).put("same", true)); y.step(16);
        y.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); y.step(16); y.step(16);
        y.shot("sala-pergunta"); UprightCheck.turn(y, 440, 978); must(y.g.screen == Game.Screen.ROOM, "girar não tira da sala"); y.shot("em-pe-pergunta"); UprightCheck.turn(y, 800, 360); must(y.g.block.asks().size() == 1, "pergunta");
        y.tap(576, 45 + 228); y.step(16); y.shot("sala-receber"); must(y.g.block.asks().isEmpty(), "agora não");
        must(y.g.block.open().size() == 1, "falta a do seletor");
        y.said.clear(); y.tap(520, 6 + 304); y.step(16);
        must(y.g.block.open().isEmpty() && y.said.toString().contains("\"k\":\"want\""), "receber na sala: " + y.said);
        y.g.close();
        // "Sempre receber": pergunta uma vez, e na seguinte já vem sozinha; de quem veio da lista, pergunta de novo
        HashMap<String, String> mem = new HashMap<>();
        for (int k = 0; k < 3; k++) {
            studioDir = new File(out, "estudio-vazio-" + (3 + k));
            Phone s = new Phone(k == 1 ? 640 : 800, mem, null, true);
            s.web = true;
            JSONObject r = room.apply(new JSONArray().put(card), 1).put("same", true).put("met", k == 2);
            if (k == 2) for (int i = 0; i < 2; i++) r.getJSONArray("players").getJSONObject(i).put("near", true);
            s.g.net.inbox.add(r); s.step(16);
            s.g.talk.said("{\"t\":\"pronto\",\"ok\":true}"); s.step(16); s.step(16);
            must(s.g.block.asks().size() == (k == 1 ? 0 : 1), "sempre receber, volta " + k);
            if (k == 2) s.shot("sala-pergunta-lista");
            if (k == 0) { s.tap(400, 45 + 228); s.step(16); }
            must(k == 2 || s.said.toString().contains("\"k\":\"want\"") && "1".equals(s.prefs.get("take")), "sempre receber: " + s.said);
            if (k == 1) { s.g.talk.said("{\"t\":\"files\",\"e\":\"part\",\"f\":\"a" + card.getString("file") + "\",\"done\":40,\"size\":100}"); s.step(16); s.shot("sala-recebendo"); must(s.g.block.going() == 40, "andamento"); }
            s.g.close();
        }
        z.g.close(); p.g.close();
        studioDir = null;
        System.out.println("  ok   bloco: ficha, sim, oferta, pedaços conferidos, tocar a recebida e apagar ao sair");
    }

    static String cache = "cache";
    /** Onde há música, microfone ou fala: ali o menu se cala. */
    static final java.util.EnumSet<Game.Screen> MUTE = java.util.EnumSet.of(Game.Screen.PLAY, Game.Screen.TRAIN, Game.Screen.TUNER, Game.Screen.WATCH, Game.Screen.SCENE, Game.Screen.DRILL);
    static final java.util.Set<Game.Screen> rang = Collections.synchronizedSet(java.util.EnumSet.noneOf(Game.Screen.class));
    static final java.util.Set<String> mute = Collections.synchronizedSet(new java.util.TreeSet<>());

    public static void main(String[] a) throws Exception {
        assets = new File(a[1]); out = new File(a[2]); out.mkdirs();
        Lan.PORT = 20000 + (int) (ProcessHandle.current().pid() % 10000);      // na mesma porta, o anúncio de um caso ia parar na busca de outro
        try {
            switch (a[0]) {
                case "regras": cries(); rules(new File(a[3])); chords(new File(new File(a[3]).getParentFile(), "acordes.json")); embers(new File(new File(a[3]).getParentFile(), "brasas.json")); break;
                case "sincronismo": sync(new File(new File(a[3]).getParentFile(), "sincronismo.json")); break;
                case "sala": server = a[3]; room(a[4], a[5].equals("toca")); break;
                case "salas": server = a[3]; lobby(a[4]); break;
                case "publicada": assets = new File(assets.getParentFile(), "assets"); published(); break;
                case "bloco": block(new File(a[3]).getParentFile()); break;
                case "pinos": UprightCheck.pins(); break;
                case "empe": UprightCheck.upright(); break;
                case "relogio": clock(); break;
                case "ritmo": PaceCheck.run(new File(new File(a[3]).getParentFile(), "ritmo.json")); PaceCheck.screens(); break;
                case "lan": lan(); lanScreens(); crowd(); CrowdCheck.lan(); handRoom(); break;
                case "cantar-sala": SingCheck.room(); break;
                case "assistir": CrowdCheck.screens(); RivalCheck.screens(); break;      // um depois do outro: as salas dos dois se anunciam na mesma porta
                case "anfitriao": {                         // só o anfitrião, até fecharem a entrada: tests/web_e2e.cjs liga a voz por ele
                    LanHost h = new LanHost(SONGS, 9, new ArrayList<>(), 20000, 5000, 200);
                    System.out.println("porta " + h.start());
                    while (System.in.read() >= 0) { }
                    h.close();
                    break;
                }
                case "torneios": CupCheck.run(new File(new File(a[3]).getParentFile(), "torneios.json")); CupCheck.lan(); CupCheck.screens(); CupCheck.wifi(); break;
                case "conversa": RodaCheck.run(new File(new File(a[3]).getParentFile(), "roda.json")); RodaCheck.screens(); break;
                case "jogadores": PalsCheck.run(new File(new File(a[3]).getParentFile(), "jogadores.json")); PalsCheck.screens(); PalsCheck.wifi(); break;
                case "jogadoresweb": PalsCheck.online(a[3]); break;
                case "vida": LifeCheck.run(new File(new File(a[3]).getParentFile(), "vida.json")); LifeCheck.screens(); break;
                case "etiquetas": TagsCheck.run(new File(new File(a[3]).getParentFile(), "etiquetas.json"), out); break;
                case "pacote": CloudCheck.pack(new File(new File(a[3]).getParentFile(), "pacote.json")); break;
                case "conta": CloudCheck.screens(); break;
                case "partes": PartsCheck.all(); break;
                case "campanha": CampanhaCheck.run(new File(new File(a[3]).getParentFile(), "campanha.json")); CampanhaCheck.screens(); break;
                case "ranking": PartsCheck.rank(a[3]); break;
                case "plateia": CrowdCheck.run(new File(new File(a[3]).getParentFile(), "plateia.json")); break;
                case "outra": RivalCheck.run(new File(new File(a[3]).getParentFile(), "outra.json")); RivalCheck.lan(); break;
                case "treino": DrillCheck.rules(new File(new File(a[3]).getParentFile(), "treino.json")); break;
                case "historia": CausoCheck.rules(new File(new File(a[3]).getParentFile(), "historia.json")); break;
                case "cenas": CausoCheck.screens(); break;
                case "licoes": DrillCheck.camera(); DrillCheck.ways(); DrillCheck.screens(); break;
                case "marcas": ScoresCheck.rules(new File(new File(a[3]).getParentFile(), "marcas.json"), new File("tests/songs/charts")); ScoresCheck.screens(); break;
                case "contaweb": CloudCheck.phone(a[3], a[4]); break;
                case "download": download(); update(); nets(); break;
                case "fora": AwayCheck.run(new File(a[3]).getParentFile()); break;
                case "avisos": NoticeCheck.run(); break;
                case "quedas": FallCheck.run(); DiaryCheck.run(); break;
                case "macaco": MonkeyCheck.run(a.length > 4 ? Integer.parseInt(a[4]) : 30, a.length > 5 ? Long.parseLong(a[5]) : 1); break;
                case "fila": QueueCheck.run(new File(a[3]).getParentFile()); break;
                case "memes": MemesCheck.rules(new File(new File(a[3]).getParentFile(), "memes.json")); MemesCheck.screens(); break;
                case "estudio": studio(new File(a[3]).getParentFile()); break;
                case "faixas": TracksCheck.run(new File(a[3]).getParentFile()); break;
                case "gravar": RecCheck.run(new File(a[3]).getParentFile()); break;
                case "edicao": StudioCheck.edit(new File(new File(a[3]).getParentFile(), "edicao.json")); break;
                case "editor": StudioCheck.editor(new File(a[3]).getParentFile()); break;
                case "oficina": { File f = new File(new File(a[3]).getParentFile(), "oficina.json"); OficinaCheck.rules(f); OficinaCheck.hands(f); OficinaCheck.paint(f, Files.readAllBytes(new File(assets, "tinta.bin").toPath())); OficinaCheck.screen(); OficinaCheck.decor(); OficinaCheck.stars(); break; }
                case "pedais": CoroCheck.run(new File(new File(a[3]).getParentFile(), "coro.json")); GestoCheck.rules(new File(new File(a[3]).getParentFile(), "gestos-som.json")); PedalCheck.rules(new File(new File(a[3]).getParentFile(), "pedais.json")); PedalCheck.screen(); break;
                case "faixa": LiftCheck.rules(new File(new File(a[3]).getParentFile(), "faixa.json")); LiftCheck.blend(); LiftCheck.studio(new File(a[3]).getParentFile()); break;
                case "gerador": TwinCheck.run(new File(a[3]).getParentFile()); break;
                case "refazer": StudioCheck.redo(new File(a[3]).getParentFile()); break;
                case "disco": DiscCheck.all(new File(new File(a[3]).getParentFile(), "disco")); break;
                case "entrada": entrance(); break;
                case "meio": HalfCheck.run(out); break;
                case "limpeza": CleanCheck.all(new File(new File(a[3]).getParentFile(), "limpeza.json")); break;
                case "largada": EntranceCheck.run(new File(new File(a[3]).getParentFile(), "largada.json")); break;
                case "apresenta": IntroCheck.all(new File(a[3]).getParentFile()); break;
                case "semouvir": silent(); break;
                case "controle": PadsCheck.all(); break;
                case "botoes": ArrangeCheck.run(new File(new File(a[3]).getParentFile(), "botoes.json")); break;
                case "mao": HandCheck.all(new File(new File(a[3]).getParentFile(), "mao.json")); break;
                case "ajustar": EyeCheck.tune(new File(new File(a[3]).getParentFile(), "olhar.imagens")); break;
                case "olhar": ArmCheck.run(new File(new File(a[3]).getParentFile(), "braco.json")); EyeCheck.run(new File(new File(a[3]).getParentFile(), "olhar.json")); EyeCheck.play(new File(new File(a[3]).getParentFile(), "olhar.imagens")); break;
                case "feira": FairCheck.run(); break;
                case "turma": ActsCheck.run(new File(new File(a[3]).getParentFile(), "turma.json")); ActsCheck.play(); break;
                case "camera": LensCheck.run(new File(new File(a[3]).getParentFile(), "camera.json")); LensCheck.play(); LensCheck.plans(); break;
                case "slide": assets = new File(assets.getParentFile(), "assets"); GlideCheck.run(); break;
                case "opcoes": OptionsCheck.all(); break;
                case "manobras": MovesCheck.run(new File(new File(a[3]).getParentFile(), "manobras.json")); MovesCheck.screens(); break;
                case "bateria": KitCheck.run(new File(new File(a[3]).getParentFile(), "bateria.json"), new File(a[3]).getParentFile()); break;
                case "luas": MoonsCheck.run(new File(new File(a[3]).getParentFile(), "luas.json"), new File(assets, "charts")); MoonsCheck.screens(); assets = new File(assets.getParentFile(), "assets"); MoonsCheck.thumb(); break;
                case "gestos": TiltCheck.all(new File(new File(a[3]).getParentFile(), "gestos.json")); break;
                case "cantar": SingCheck.all(new File(new File(a[3]).getParentFile(), "canto.json")); break;
                case "voz": PitchCheck.all(new File(new File(a[3]).getParentFile(), "voz.json")); break;
                case "quintal": FolkCheck.run(new File(new File(a[3]).getParentFile(), "quintal.json")); FolkCheck.screens(); FolkCheck.front(); break;
                case "duo": DuoCheck.run(new File(new File(a[3]).getParentFile(), "duo.json")); DuoCheck.screens(); break;
                case "letras": lyrics(new File(new File(a[3]).getParentFile(), "letras.json")); break;
                case "passos": StepsCheck.run(); break;
                case "cliques": ClicksCheck.run(new File(new File(a[3]).getParentFile(), "cliques.json"), new File(a[1])); break;
                case "silabas": SilabaCheck.run(new File(new File(a[3]).getParentFile(), "silabas.json")); break;
                case "previa": PreviewCheck.run(new File(new File(a[3]).getParentFile(), "previa.json")); break;
                case "minhas": ShelfCheck.run(); break;
                case "telas": HomeCheck.same(new File(new File(a[3]).getParentFile(), "home.json")); screens(800); own(); break;
                case "2": fingers(2, 640, "2-trilhas"); break;
                case "3": fingers(3, 640, "3-trilhas"); break;
                case "4": fingers(4, 800, "4-trilhas"); break;
                case "5": fingers(5, 711, null); slow(); drags(); break;
                default: fingers(6, 800, "6-trilhas"); fingers(6, 640, "so-6-trilhas-16x9");
            }
            must(mute.isEmpty(), "um botão, um som: " + String.join("; ", mute));
            Files.write(new File(out, "sons-" + a[0] + ".txt").toPath(), rang.toString().replaceAll("[\\[\\] ]", "").replace(',', '\n').concat("\n").getBytes("UTF-8"));
        } catch (Throwable e) { System.out.println("  FALHOU " + a[0] + ": " + e); e.printStackTrace(); System.exit(1); }
        System.exit(0);
    }
}
