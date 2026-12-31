package br.guitarrero;

import java.io.File;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import org.json.JSONObject;

/**
 * Jogar em três passos (#192): as capas e o perfil da música, o instrumento e a dificuldade; e a janela de ajustes. Igual a web/js/passos.js.
 * Aqui só se escolhe: o que cada escolha faz, e o que fica guardado, é da Game.
 */
final class Steps {
    static final int COVERS = 0, SHEET = 1, PART = 2, DIFF = 3;       // o passo 1 tem duas telas: as capas e o perfil
    static final float UP_W = 352, UP_H = 640;               // em pé, uma coluna só
    private static final String[] TITLES = {"Escolha a música", "", "Com que instrumento?", "Qual dificuldade?"}, NAMES = {"Música", "Instrumento", "Dificuldade"}, HARD = {"menino", "vo", "guitarrista", "lobisomem"};
    static final String INVITE = "convite";                 // o nome do botão do convite, para os testes
    private static final int SHADE = 0x9e0d0a16, DARK = 0xb80d0a16, GOLD = 0xffffc45a, DULL = 0xffa79a8a;
    private static final float STEP = 130, SMALL = 98, BIG = 138, GAP = 10;
    static final float RAIL = 50;

    /** As partes do grupo do alto: Todas, as da casa, Minhas e, se a pessoa tem mais de uma aba, a lista delas. cats: [id, nome, "1" se é da pessoa]. Devolve [[id, nome]...]; a escolhida é chosen. */
    static List<String[]> groups(List<String[]> cats, String now) {
        List<String[]> l = new ArrayList<>();
        int mine = 0;
        String at = null;
        l.add(new String[] {"todas", "Todas"});
        for (String[] k : cats) if (k[2].equals("1")) { mine++; if (k[0].equals(now)) at = k[1]; } else l.add(new String[] {k[0], k[1]});
        l.add(new String[] {"minhas", "Minhas"});
        if (mine > 1) l.add(new String[] {"abas", at != null ? at : "Abas"});
        return l;
    }
    static int chosen(List<String[]> cats, String now) {
        List<String[]> l = groups(cats, now);
        for (String[] k : cats) if (k[2].equals("1") && k[0].equals(now)) return l.size() - 1;
        for (int i = 0; i < l.size(); i++) if (l.get(i)[0].equals(now)) return i;
        return 0;
    }
    /** Para onde o controle vai: o botão mais perto naquela direção, ou o mesmo. boxes: {x, y, largura, altura}. */
    static int near(List<float[]> boxes, int from, int dx, int dy) {
        float[] f = boxes.get(from);
        int to = from;
        float best = 1e9f;
        for (int i = 0; i < boxes.size(); i++) {
            float[] r = boxes.get(i);
            float a = r[0] + r[2] / 2 - f[0] - f[2] / 2, b = r[1] + r[3] / 2 - f[1] - f[3] / 2, along = a * dx + b * dy, off = Math.max(0, dx != 0 ? Math.abs(b) - r[3] / 2 : Math.abs(a) - r[2] / 2);      // de lado, só conta o que passa da beira do outro
            if (i != from && along > 4 && off < along * 6 && along + off * 2.5f < best) { best = along + off * 2.5f; to = i; }
        }
        return to;
    }

    private final Game g;
    private final Art a;
    int at = COVERS;
    boolean tuning, tabs;                                    // a janela de ajustes; e a das abas da pessoa
    private int page;                                        // das abas
    private float roll = -1, slide, tallest, room, speed;    // quanto a fileira das capas andou; quanto os cartões andaram, e o que há deles
    private long rolledAt;
    private boolean holding, guest;                          // o dedo na fileira; e a fileira parada no convite
    private String want = "";                                // onde pôr o foco do controle depois de desenhar
    private int sides, play, tab0;                           // os botões das outras capas, daí em diante; Tocar; e o grupo
    boolean finding;                                         // Procurar aberto, por cima das capas
    private volatile String query = "";                      // o que se escreveu
    private String box = "";                                 // o campo que o aparelho mostra agora
    private List<Integer> only;                              // o artista em que se tocou: só as músicas dele
    private boolean own;                                     // quem desenha o texto é o aparelho
    private int hot = FIELD;                                 // o achado em foco no controle
    private static final int FIELD = -2, SHUT = -1;
    Steps(Game g, Art a) { this.g = g; this.a = a; }

    boolean origin;                                          // quem abriu o perfil foi Minhas Músicas: Voltar leva para lá
    void start(int step) { origin = false; tuning = tabs = false; roll = -1; go(step); }
    /** Escolhida a dificuldade, só falta tocar. */
    void ready() { want = "tocar"; }
    void go(int step) { if (step == COVERS) origin = false; finding = false; leaf(false); at = step != COVERS && g.song == null ? COVERS : step; slide = 0; guest = false; want = at == SHEET ? "tocar" : at == COVERS ? "meio" : "escolhido"; g.focus = -1; }
    /** Um passo para trás; falso no primeiro, que volta ao Início. */
    boolean back() {
        if (tuning || tabs) { tuning = tabs = false; want = at == COVERS ? "grupo" : "tocar"; g.focus = -1; return true; }
        if (finding) { go(COVERS); return true; }
        if (at == SHEET && origin) { origin = false; g.studio(true); return true; }
        if (at == COVERS) return false;
        go(at - 1);
        return true;
    }

    /* ---------------------------------------------- capas que vêm nos arquivos: uma lida por vez, só a de quem está à vista, e as últimas ficam */

    private static final int KEEP = 60;
    private final Map<String, android.graphics.Bitmap> ready = new LinkedHashMap<>();       // nulo: o arquivo não traz capa
    private final LinkedHashSet<String> wanted = new LinkedHashSet<>();
    private boolean reading;
    /** A capa do arquivo, se já foi lida; senão pede, e por ora fica o rosto. */
    android.graphics.Bitmap cover(Library.Song s) { return g.lib.mine(s) ? cover(s.id) : null; }
    private android.graphics.Bitmap cover(String id) {
        synchronized (ready) {
            if (ready.containsKey(id)) return ready.get(id);
            wanted.remove(id); wanted.add(id);           // a que se pediu por último vai primeiro
            if (reading) return null;
            reading = true;
        }
        Thread t = new Thread(this::read, "capas");
        t.setDaemon(true); t.setPriority(Thread.MIN_PRIORITY); t.start();
        return null;
    }
    private void read() {
        while (true) {
            String id = null;
            synchronized (ready) {
                for (String w : wanted) id = w;
                if (id == null) { reading = false; return; }
                wanted.clear();                              // quem ainda está à vista pede de novo no próximo quadro
            }
            android.graphics.Bitmap b = null;
            try {
                Studio.Item x = g.studio.find(id);
                File f = x == null ? null : g.studio.audio(x);
                long[] at = f == null ? null : Tags.cover(f);
                if (at != null) b = g.host.picture(f, at[0], (int) (at[1] - at[0]));
            } catch (RuntimeException e) { g.host.log("ERRO capa " + e); }      // imagem estragada: fica o rosto
            synchronized (ready) {
                ready.put(id, b);
                if (ready.size() > KEEP) ready.remove(ready.keySet().iterator().next());
            }
        }
    }
    void picture(Library.Song s, float x, float y, float size) { picture(cover(s), s.id, s.artist, x, y, size); }
    void picture(Studio.Item s, float x, float y, float size) { picture(cover(s.id), s.id, s.artist, x, y, size); }
    private void picture(android.graphics.Bitmap b, String id, String artist, float x, float y, float size) {
        a.rect(x + size * .03f, y + size * .04f, size, size, 0x80000000);
        if (b != null) { a.rect(x, y, size, size, Art.INK); a.shot(b, x + 1.5f, y + 1.5f, size - 3); }
        else a.face(a.names.key(Home.faceOf(id, artist, a.names.size())), x, y, size);
    }

    /* ---------------------------------------------- dedo e controle */

    private boolean big(List<Library.Song> l) {              // o convite: grande enquanto a pessoa não tem nenhuma sua
        for (Library.Song s : l) if (g.lib.mine(s)) return false;
        return g.tab.equals("minhas") || g.studio.list().isEmpty() && l.size() < 3;
    }
    private float centre(int i, int n, boolean big) { return i * STEP + (i == n && big ? 65 : 0); }
    /** O dedo arrasta: a fileira das capas ou, se não cabem todos, os cartões. */
    void drag(float dx, float dy) {
        if (tuning || tabs || g.parts.open()) return;
        if (finding) { slide = Math.max(0, Math.min(slide - dy, Math.max(0, tallest - room))); return; }
        if (at == SHEET) { if (inLeaf) { follow = false; scroll(leafAt - dy); } return; }
        if (at == COVERS && inBar) { along = Math.max(0, Math.min(along - dx, Math.max(0, wide - cw))); return; }
        if (at == COVERS) {
            long t = g.clock();
            if (!holding) { holding = true; speed = 0; }
            else if (t > rolledAt) speed = speed * .4f - dx / (t - rolledAt) * .6f;
            rolledAt = t;
            roll -= dx;
            List<Library.Song> l = g.shown();
            boolean big = big(l);
            roll = Math.max(-30, Math.min(roll, centre(l.size(), l.size(), big) + 30));
            choose(l, nearest(l.size(), big, roll));
        } else slide = Math.max(0, Math.min(slide - (g.upright() ? dy : dx), Math.max(0, tallest - room)));
    }
    /** Onde o dedo encostou: na faixa das letras é ela que anda. */
    void press(float x, float y) {
        inLeaf = open && at == SHEET && !tuning && x >= leafX && x < leafX + leafW && y >= leafY && y < leafY + leafH;
        pulling = !tuning && !tabs && pullW > 0 && x >= pullX - 12 && x < pullX + pullW + 12 && y >= pullY && y < pullY + 42;
        if (pulling) pull(x);
        inBar = at == COVERS && !finding && bar > 0 && y >= barY - 4 && y < barY + 46;
    }
    private boolean inBar;
    /** O aparelho tomou o gesto: ninguém segura mais a barra da prévia nem a fileira. */
    void let() { pulling = holding = false; }
    /** Soltou: a fileira segue um pouco, no embalo, e para numa capa. */
    boolean drop() {
        if (pulling) { pulling = false; g.previa.seek(pulled); return true; }
        if (!holding) return false;
        holding = false;
        List<Library.Song> l = g.shown();
        if (g.clock() - rolledAt < 80) choose(l, nearest(l.size(), big(l), roll + speed * 220));
        return false;
    }
    private int nearest(int n, boolean big, float x) {
        int best = 0;
        for (int i = 1; i <= n; i++) if (Math.abs(centre(i, n, big) - x) < Math.abs(centre(best, n, big) - x)) best = i;
        return best;
    }
    private void choose(List<Library.Song> l, int i) { guest = i >= l.size(); if (!guest) g.song = l.get(i); }
    /** Setas do controle; verdadeiro quando é daqui. */
    void move(int dx, int dy) {
        int n = g.buttons.size(), f = g.focus;
        if (finding) { hunt(dx, dy); return; }
        if (dx != 0 && f >= 0 && f < n && BAR.equals(g.buttons.get(f).text)) { g.previa.seek(g.previa.pos() + dx * 5000); return; }
        if (dy != 0 && f >= 0 && f < n && LEAF.equals(g.buttons.get(f).text)) { float was = leafAt; follow = false; scroll(leafAt + dy * 40); if (leafAt != was) return; }       // rola até a ponta, e daí sai
        if (f < 0 || f >= n) { want = tuning || tabs ? "janela" : at == COVERS ? "meio" : at == SHEET ? "tocar" : "escolhido"; return; }
        if (at == COVERS && !tuning && !tabs) {
            if (f == 0 && dx != 0) { List<Library.Song> l = g.shown(); choose(l, Math.max(0, Math.min(l.size(), (guest ? l.size() : l.indexOf(g.song)) + dx))); return; }
            if (f == 0 && dy < 0) { g.focus = tab0; return; }
            if (bar > 0) {                                   // as letras ficam entre as capas e o pé
                boolean in = f >= bar0 && f < bar0 + bar;
                if (f == 0 && dy > 0 || dy < 0 && f >= foot0 && f < rail0) { g.focus = bar0 + barOn; return; }
                if (in && dy != 0) { g.focus = dy < 0 ? 0 : play; return; }
                if (in) { for (int i = f - bar0 + dx; i >= 0 && i < bar; i += dx) if (lit[i]) { g.focus = bar0 + i; return; } if (dx > 0) return; }
            }
            if (dy > 0 && f >= 1 && f < rail0 && g.buttons.get(f).y < 60 - (g.upright() ? g.lift() - 60 : 0) || dy < 0 && f >= foot0 && f < rail0) { g.focus = 0; return; }       // da beirada, para a capa do meio
        }
        List<float[]> boxes = new ArrayList<>();
        for (int i = 0; i < n; i++) { Game.Button b = g.buttons.get(i); boxes.add(i >= sides && i != f ? new float[] {-9999, -9999, 0, 0} : new float[] {b.x, b.y, b.w, b.h}); }
        g.focus = near(boxes, f, dx, dy);
    }
    private int foot0, rail0;

    /* ---------------------------------------------- desenho */

    /** Um cartão de madeira: a chave, o nome, a legenda, o rosto, se é o de agora, se dá e o que faz. */
    static final class Card { final String key, name, note, face; final boolean on, off; final Runnable go; Card(String key, String name, String note, String face, boolean on, boolean off, Runnable go) { this.key = key; this.name = name; this.note = note; this.face = face; this.on = on; this.off = off; this.go = go; } }

    private float x0, cx, cw, top, end, mid0, mid1;          // a coluna da direita: x e largura; o alto e o fim da tela; e do meio
    void draw(float vw, List<Home.Place> places) {
        boolean tall = g.upright();
        float lift = g.lift(), w = tall ? 340 : Math.min(vw, 860);
        if (g.song == null) at = COVERS;
        if (at != COVERS) finding = false;
        x0 = (vw - w) / 2; top = tall ? -lift : 0; end = tall ? 360 + lift : 360;
        cx = tall ? x0 : x0 + RAIL + GAP; cw = tall ? w : w - RAIL - GAP * 2;
        a.rect(0, -lift, vw, 360 + 2 * lift, SHADE);
        sides = Integer.MAX_VALUE; pullW = 0;
        mid0 = tall ? top + 60 : 54; mid1 = tall ? end - 106 : 298;
        if (finding) {
            hits(tall);
            foot0 = rail0 = g.buttons.size(); play = -1;
            rail(vw, tall, x0, top, RAIL, places, places.get(0).name, () -> go(COVERS));
            want = "";
            return;
        }
        if (at == COVERS) covers(vw, tall);
        else if (at == SHEET) sheet(tall);
        else cards(tall);
        foot0 = g.buttons.size();
        foot(vw, tall);
        rail0 = g.buttons.size();
        rail(vw, tall, x0, top, RAIL, places, places.get(0).name, () -> go(COVERS));
        if (at == COVERS) others(vw);
        else sides = Integer.MAX_VALUE;
        if (tuning) tune(vw, tall); else if (tabs) list(vw);
        if (!want.isEmpty()) {
            int k = -1;
            for (int i = 0; i < g.buttons.size(); i++) if (want.equals("tocar") && i == play && !tuning || want.equals("meio") && i == 0 || want.equals("grupo") && i == tab0 || (want.equals("escolhido") || want.equals("janela")) && i == mark) k = i;
            if (k < 0) k = 0;
            if (g.padInUse()) g.focus = k;
            want = "";
        }
    }
    private int mark;                                        // o botão do que já está escolhido

    private void covers(float vw, boolean tall) {
        List<Library.Song> l = g.shown();
        int n = l.size(), now = guest || !l.contains(g.song) ? n : l.indexOf(g.song);
        boolean big = big(l);
        float to = centre(now, n, big), headY = tall ? mid0 + 4 : 0;
        if (roll < 0 && !holding && roll > -1.5f || g.calm()) roll = holding ? roll : to;
        else if (!holding) { roll += (to - roll) * .22f; if (Math.abs(to - roll) < .4f) roll = to; }
        spell(l, now);
        float m = cx + cw / 2, by = floor(tall), s = !tall && bar > 0 ? 124 : BIG;      // as capas pisam na mesma linha; com as letras embaixo, sobra menos altura
        // a do meio primeiro: é o botão 0, para o controle
        if (now < n) {
            final Library.Song x = l.get(now);
            a.glow(m, by - s / 2, 150, 130, 0xff8c32, .5f);
            boolean f = g.zone(m - 66, by - s, 132, s + 62, () -> go(SHEET));
            g.buttons.get(0).text = x.title;
            if (f) a.round(m + centre(now, n, big) - roll - s / 2 - 5, by - s - 5, s + 10, s + 10, 8, Buttons.EMBER);
        } else invite(m, by, big, true);
        mark = 0;
        // o alto
        final List<String[]> cats = g.tabs(), tabs = groups(cats, g.tabKey());
        String[] names = new String[tabs.size()];
        int pick = chosen(cats, g.tabKey());
        float most = 0;
        for (int i = 0; i < names.length; i++) { names[i] = a.fit(tabs.get(i)[1], 14.5f, 100); most = Math.max(most, a.width(names[i], 14.5f)); }
        float need = names.length * (most + 24), tw = a.width(TITLES[0], 23) + 60, bw = 88;
        boolean titled = tall || need <= cw - tw - bw - 10;     // sem lugar para tudo, sai o título: o pé já diz em que passo se está
        float gw = tall ? 340 : Math.min(cw - bw - 10 - (titled ? tw : 0), need);
        if (titled) a.text(TITLES[0], tall ? x0 : cx, tall ? headY + 15 : 28, 23, Buttons.EMBER, -1, true, true);
        g.loose("Procurar", tall ? x0 + 340 - bw : cx + cw - gw - 10 - bw, tall ? headY - 6 : 6, bw, 42, false, false, this::search);
        tab0 = g.buttons.size() + pick;
        g.group(names, pick, tall ? x0 : cx + cw - gw, tall ? headY + 42 : 6, gw, 42, i -> { if (tabs.get(i)[0].equals("abas")) { this.tabs = true; page = 0; want = "janela"; } else turn(tabs.get(i)[0]); });
        if (bar > 0) letters(l, tall);
        // a fileira
        a.c.save(); a.c.clipRect(tall ? 0 : cx - 8, by - 170, tall ? vw : vw, by + 80);
        for (int i = Math.max(0, (int) ((roll - vw) / STEP)); i < n; i++) {
            float px = m + centre(i, n, big) - roll, close = Math.max(0, 1 - Math.abs(px - m) / STEP), size = (s < BIG ? 92 : SMALL) + (s - (s < BIG ? 92 : SMALL)) * close;
            if (px - 70 > vw) break;
            if (px + 70 < (tall ? 0 : cx)) continue;
            Library.Song x = l.get(i);
            picture(x, px - size / 2, by - size, size);
            boolean on = i == now;
            List<String> t = Intro.lines(a, x.title, on ? 17 : 15, STEP - 6);
            float y = by + 13;
            for (int k = 0; k < Math.min(2, t.size()); k++, y += on ? 18 : 16) a.text(a.fit(k == 1 && t.size() > 2 ? t.get(1) + "..." : t.get(k), on ? 17 : 15, STEP - 4), px, y, on ? 17 : 15, Art.CREAM, 0, false, true);
            if (on) { a.text(a.fit(g.far(x) ? "Baixar para tocar" : x.artist, 13, STEP - 4), px, y - 1, 13, Art.CREAM, 0, false, true); y += 15; }
            int stars = g.stars(x);
            for (int k = 0; k < stars; k++) a.spr("STAR_ON", px - stars * 7 + k * 14, y - 7, 13, 13);
        }
        if (now < n) invite(m + centre(n, n, big) - roll, by, big, false);
        a.c.restore();
    }
    private void turn(String key) { g.turnTab(key); roll = -1; guest = false; want = "grupo"; }
    /** Os toques nas outras capas, por último: o controle anda por elas com as setas. */
    private void others(float vw) {
        List<Library.Song> l = g.shown();
        int n = l.size(), now = guest || !l.contains(g.song) ? n : l.indexOf(g.song);
        boolean big = big(l);
        float m = cx + cw / 2, by = floor(g.upright());
        sides = g.buttons.size();
        for (int i = 0; i <= n; i++) {
            float px = m + centre(i, n, big) - roll, half = i == n && big ? 130 : 62;
            if (i == now || px + half < cx || px - half > vw) continue;
            final int k = i;
            float left = Math.max(px - half, g.upright() ? 0 : cx);
            if (i == n) g.zone(left, by - 110, px + half - left, 160, g.intro::song); else g.zone(left, by - 110, px + half - left, 160, () -> { choose(l, k); go(SHEET); });
            g.buttons.get(g.buttons.size() - 1).text = i == n ? INVITE : l.get(i).title;
        }
    }
    /** Onde as capas pisam. */
    private float floor(boolean tall) { return tall ? (mid0 + 96 + mid1 - (bar > 0 ? 46 : 0)) / 2 + 26 : bar > 0 ? 186 : 212; }

    /* As letras para pular, embaixo das capas. Com duas ou menos, não há para onde pular */
    private List<String> alphabet = new ArrayList<>();
    private long spelt = -1;
    private int bar, bar0, barOn;                            // quantas são; o primeiro botão; e a de agora
    private int[] firsts = {};
    private boolean[] lit = {};
    private float barY, along, wide;                         // a altura; quanto a faixa andou; e a largura dela
    private void spell(List<Library.Song> row, int now) {
        long key = 31L * g.lib.songs.size() + now;           // os nomes e a ordem deles: mudou um, refaz
        for (Library.Song s : g.lib.songs) key = key * 31 + s.title.hashCode();
        for (Library.Song s : row) key = key * 31 + s.title.hashCode();
        if (key == spelt) return;
        spelt = key;
        List<String> all = new ArrayList<>(), here = new ArrayList<>();
        for (Library.Song s : g.lib.songs) all.add(s.title);
        for (Library.Song s : row) here.add(s.title);
        alphabet = Find.letters(all);
        bar = alphabet.size() < 3 ? 0 : alphabet.size();
        firsts = new int[bar]; lit = new boolean[bar];
        String on = now < row.size() ? Find.initial(here.get(now)) : "";
        barOn = 0;
        for (int i = bar - 1; i >= 0; i--) { firsts[i] = Find.first(here, alphabet.get(i)); lit[i] = firsts[i] >= 0; if (lit[i] && on.isEmpty()) barOn = i; }
        for (int i = 0; i < bar; i++) if (alphabet.get(i).equals(on)) barOn = i;
        float bw = Math.max(42, cw / Math.max(1, bar));
        wide = bw * bar; along = Math.max(0, Math.min((barOn + .5f) * bw - cw / 2, wide - cw));
    }
    private void letters(final List<Library.Song> row, boolean tall) {
        float bw = wide / bar, h = 42;
        barY = mid1 - h - 3; bar0 = g.buttons.size();
        if (g.padInUse() && g.focus >= bar0 && g.focus < bar0 + bar) along = Math.max(Math.min(along, (g.focus - bar0) * bw), (g.focus - bar0 + 1) * bw - cw);
        Buttons.box(a, cx, barY, cw, h, false, false, false, false, 0);
        a.c.save(); a.c.clipRect(cx - 5, barY - 5, cx + cw + 5, barY + h + 5);
        boolean mine = !guest && row.contains(g.song);
        for (int pass = 0; pass < 2; pass++) for (int i = 0; i < bar; i++) {
            final int k = firsts[i];
            float x = cx + i * bw - along, l = Math.max(x, cx), r = Math.min(x + bw, cx + cw);
            if (pass == 0) { g.zone(l, barY, Math.max(0, r - l), r > l ? h : 0, k < 0 ? () -> { } : () -> { choose(row, k); }); g.buttons.get(bar0 + i).text = alphabet.get(i); }
            if (r - l < 6) continue;
            boolean on = mine && i == barOn, f = g.lit(bar0 + i), down = k >= 0 && g.held(l, barY, r - l, h);
            if (pass == 1 != (on || f || down)) continue;
            if (k < 0) { if (i > 0) a.rect(x - .5f, barY + h * .22f, 1, h * .56f, 0x992a1510); a.text(alphabet.get(i), x + bw / 2, barY + h / 2, 14.5f, Buttons.OFF_PART, 0, false, false); }
            else Buttons.part(a, alphabet.get(i), x, barY, bw, h, on, down, i > 0 && !(mine && i == barOn + 1), f ? Buttons.EMBER : 0);
        }
        a.c.restore();
    }

    /* ---------------------------------------------- Procurar */

    void search() { go(COVERS); finding = true; query = ""; only = null; box = ""; hot = FIELD; found = ""; slide = 0; }
    /** O campo de escrever é do aparelho, posto por cima da tela; daqui saem o lugar e o texto. A cada quadro, em qualquer tela. */
    void field(boolean on) {
        String now = on && finding ? place[0] + " " + place[1] + " " + place[2] : "";
        if (now.equals(box)) return;
        box = now;
        own = g.host.type(now.isEmpty() ? null : query, place, s -> { if (!finding || s.equals(query)) return; query = s; only = null; slide = 0; });
    }
    private final float[] place = new float[5];              // na tela: x, y, largura, altura e tamanho da letra
    private List<Find.Hit> hits = new ArrayList<>();
    private String found = "";
    private int cols = 1;
    private void hits(boolean tall) {
        final List<Library.Song> all = g.lib.songs;
        String text = query, key = text + "\n" + (only == null) + all.size();
        if (!key.equals(found)) {
            found = key;
            hits = new ArrayList<>();
            if (only != null) for (int i : only) hits.add(Find.song(i));
            else { List<String[]> l = new ArrayList<>(); for (Library.Song s : all) l.add(new String[] {s.title, s.artist}); hits = Find.find(l, text); }
            if (!text.isEmpty()) g.host.log("PROCURAR " + text.length() + " letras: " + hits.size());
        }
        int n = hits.size();
        float y = tall ? mid0 + 6 : 6, w = tall ? 288 : Math.min(360, cw - 160), z = g.zoom;
        place[0] = (cx + 12) * z; place[1] = (y + g.lift()) * z; place[2] = (w - 24) * z; place[3] = 42 * z; place[4] = 17 * z;
        boolean f = g.zone(cx, y, w, 42, () -> { hot = FIELD; box = ""; });
        g.buttons.get(0).text = "campo";
        a.round(cx - 1, y - 1, w + 2, 44, 7, f || !g.padInUse() ? Buttons.EMBER : Art.INK); a.round(cx + 1.2f, y + 1.2f, w - 2.4f, 39.6f, 5, 0xfffff4d8);
        if (text.isEmpty()) a.text("Música ou artista", cx + 12, y + 21, 17, 0x992a1510, -1, false, false);
        else if (!own) a.text(a.fit(text, 17, w - 24), cx + 12, y + 21, 17, Art.INK, -1, false, false);
        g.close(cx + w + 10 + Buttons.LEAST, y, true, () -> go(COVERS));
        float ly = tall ? y + 72 : 56, lh = end - ly, h = 66, gap = 8;
        if (!text.trim().isEmpty()) a.text(n == 0 ? "Nenhum achado" : n == 1 ? "1 achado" : n + " achados", tall ? x0 : cx + cw, tall ? y + 58 : 27, 15, Art.CREAM, tall ? -1 : 1, false, true);
        if (n == 0 && !text.trim().isEmpty()) { int k = 0; for (String s : Intro.lines(a, "Nada com esse nome. Confira a escrita, ou ponha a música em Minhas Músicas.", 15, cw)) a.text(s, cx, ly + 12 + k++ * 18, 15, Art.CREAM, -1, false, true); }
        cols = tall ? 1 : Math.max(1, (int) ((cw + gap) / (180 + gap)));
        float bw = (cw - gap * (cols - 1)) / cols;
        room = tall ? lh * .55f : Math.min(lh, 160);         // o teclado do aparelho cobre o resto: tudo o que se achou chega ao que fica à vista
        tallest = (n + cols - 1) / cols * (h + gap) + 6;
        hot = Math.min(hot, n - 1 < 0 ? SHUT : n - 1);
        if (g.padInUse() && hot >= 0) slide = Math.max((hot / cols + 1) * (h + gap) + 6 - room, Math.min(slide, hot / cols * (h + gap)));
        slide = Math.max(0, Math.min(slide, Math.max(0, tallest - room)));
        int focus = hot == FIELD ? 0 : hot == SHUT ? 1 : -1;
        a.c.save(); a.c.clipRect(cx - 8, ly - 4, cx + cw + 8, end);
        for (int i = 0; i < n; i++) {
            float x = cx + i % cols * (bw + gap), ty = ly + 4 + i / cols * (h + gap) - slide;
            if (ty + h < ly || ty > end) continue;
            final Find.Hit r = hits.get(i);
            final int first = r.artist == null ? r.at : r.of.get(0);
            if (first >= all.size()) continue;
            final Library.Song s = all.get(first);
            float top = Math.max(ty, ly - 4), low = Math.min(ty + h, end);
            if (i == hot) focus = g.buttons.size();
            boolean down = g.held(x, top, bw, low - top), lit = i == hot && g.padInUse();
            g.zone(x, top, bw, low - top, r.artist != null ? () -> { query = r.artist; only = r.of; box = ""; slide = 0; hot = 0; } : () -> take(s));
            g.buttons.get(g.buttons.size() - 1).text = r.artist != null ? r.artist : s.title;
            if (lit) a.round(x - 4, ty - 4, bw + 8, h + 8, 8, Buttons.EMBER);
            a.round(x, ty, bw, h, 5, down ? 0xf03c1e18 : 0xf00d0a16);
            if (r.artist != null) { a.round(x + 13, ty + 2, 54, 54, 3, 0xff4a2a1c); a.round(x + 10, ty + 4, 54, 54, 3, 0xff6b4028); }
            picture(s, x + 6, ty + 6, 54);
            List<String> t = Intro.lines(a, r.artist != null ? r.artist : s.title, 15, bw - 84);
            float py = ty + (t.size() > 1 ? 17 : 25);
            for (int k = 0; k < Math.min(2, t.size()); k++, py += 16) a.text(a.fit(k == 1 && t.size() > 2 ? t.get(1) + "..." : t.get(k), 15, bw - 82), x + 74, py, 15, Art.CREAM, -1, false, false);
            a.text(a.fit(r.artist != null ? "Artista, " + r.of.size() + " músicas" : s.artist, 13, bw - 82), x + 74, py + 1, 13, 0xffd8c8a4, -1, false, false);
        }
        a.c.restore();
        if (g.padInUse()) g.focus = Math.max(0, focus);
    }
    private void take(Library.Song s) { if (!g.shown().contains(s)) g.turnTab("todas"); g.song = s; roll = -1; go(SHEET); }
    /** O controle na busca: do campo para o primeiro achado, por eles, e de volta. */
    private void hunt(int dx, int dy) {
        int n = hits.size();
        if (hot < 0) hot = dy > 0 && n > 0 ? 0 : dx > 0 ? SHUT : dx < 0 ? FIELD : hot;
        else if (dy < 0 && hot < cols) hot = FIELD;
        else if (dy != 0) hot = Math.min(n - 1, hot + dy * cols);
        else if (dx > 0 ? hot % cols < cols - 1 && hot < n - 1 : hot % cols > 0) hot += dx;
    }

    /** A última peça: pôr uma música sua. */
    private void invite(float m, float by, boolean big, boolean zone) {
        JSONObject say = g.intro.texts.optJSONObject("invite");
        if (!big) {
            boolean f = zone && g.zone(m - 62, by - SMALL, 124, SMALL + 50, g.intro::song);
            if (zone) g.buttons.get(0).text = INVITE;
            if (f) a.round(m - SMALL / 2 - 5, by - SMALL - 5, SMALL + 10, SMALL + 10, 8, Buttons.EMBER);
            a.face("radio", m - SMALL / 2, by - SMALL, SMALL);
            List<String> t = Intro.lines(a, "+ " + say.optString(g.studio.list().isEmpty() ? "go" : "more"), 15, STEP - 6);
            for (int k = 0; k < t.size(); k++) a.text(t.get(k), m, by + 13 + k * 16, 15, Art.CREAM, 0, false, true);
            return;
        }
        float x = m - 126, y = by - 136;
        boolean f = zone && g.zone(x, y, 252, 156, g.intro::song);
        if (zone) g.buttons.get(0).text = INVITE;
        a.frame(x, y, 252, 156);
        a.face("radio", x + 20, y + 24, 60);
        a.text(say.optString("title"), x + 90, y + 36, a.shrink(new String[] {say.optString("title")}, 20, 145), Art.RED, -1, true, false);
        List<String> t = Intro.lines(a, say.optString("text"), 14, 142);
        for (int k = 0; k < t.size(); k++) a.text(t.get(k), x + 90, y + 58 + k * 16, 14, Art.INK, -1, false, false);
        Buttons.box(a, x + 20, y + 94, 212, 42, true, true, g.held(x, y, 252, 156), false, f ? Buttons.BLUE : 0);
        Buttons.label(a, say.optString("go"), x + 20, y + 94, 212, 42, 17.5f, true, Art.CREAM);
    }

    private float stars(int n, float x, float y, float s) { for (int k = 0; k < 5; k++) a.spr(k < n ? "STAR_ON" : "STAR_OFF", x + k * (s + 1), y - s / 2, s, s); return s + 4; }
    private float text(String s, float size, float x, float y, float w, int ink, int max) {
        List<String> t = Intro.lines(a, s, size, w);
        for (int i = 0; i < Math.min(max, t.size()); i++, y += size * 1.12f) a.text(a.fit(i == max - 1 && t.size() > max ? t.get(i) + "..." : t.get(i), size, w), x, y, size, ink, -1, false, false);
        return y;
    }
    /* O tocador da prévia (Preview). A música seguinte é a da fileira; na ponta, dá a volta */
    static final String BAR = "barra";
    private boolean pulling;                                 // o dedo na barra, e até onde a levou
    private int pulled;
    private float pullX, pullY, pullW;                       // onde ela está
    /** O dedo andou; verdadeiro se é na barra. */
    boolean pull(float x) { if (pulling) pulled = Math.round(Math.max(0, Math.min(1, (x - pullX) / pullW)) * g.previa.length); return pulling; }
    /** Há uma música escolhida, e não o convite nem a busca. */
    boolean chosen() { return g.song != null && !finding && (at != COVERS || !guest && g.shown().contains(g.song)); }
    private void next(int d) {
        List<Library.Song> l = new ArrayList<>();
        for (Library.Song s : g.shown()) if (!g.far(s)) l.add(s);       // a que ainda se baixa não tem prévia
        if (l.isEmpty()) return;
        int i = l.indexOf(g.song);
        g.song = l.get(i < 0 ? 0 : (i + d + l.size()) % l.size()); roll = -1; g.hearing();
    }
    /** Os botões, a barra com o tempo (ao lado ou, estreito, embaixo), e o acorde com até dois versos. Devolve onde acaba. */
    private void player(float x, float y, float w, int lines) {
        final Preview p = g.previa;
        if (g.far(g.song)) return;
        boolean slim = w < 220;
        float r = 20, step = slim ? w / 3 : 46, bx = slim ? x : x + 3 * step + 12, by = slim ? y + 42 : y, bw = slim ? w : w - 3 * step - 20;
        String[] n = {"Anterior", p.live() ? "Pausar" : "Ouvir", "Próxima"};
        Runnable[] go = {() -> next(-1), p::toggle, () -> next(1)};
        for (int i = 0; i < 3; i++) {
            float cx = x + i * step + step / 2 - (slim ? 0 : 1);
            boolean down = g.held(cx - 21, y, 42, 42), f = g.zone(cx - 21, y, 42, 42, go[i]);
            g.buttons.get(g.buttons.size() - 1).text = n[i];
            Buttons.play(a, cx, y + 21, r, i == 1 ? p.live() ? 2 : 0 : i - 1, down, f ? Buttons.BLUE : 0);
        }
        boolean f = g.zone(bx, by, bw, 42, () -> { });
        g.buttons.get(g.buttons.size() - 1).text = BAR;
        pullX = bx + 7; pullY = by; pullW = bw - 14;
        int now = pulling ? pulled : p.pos();
        float at = pullW * now / Math.max(1, p.length), ly = by + 13;
        if (f) a.round(bx - 3, by, bw + 6, 42, 7, Buttons.BLUE);
        if (f) a.round(bx - 1, by + 2, bw + 2, 38, 6, 0xffefd9ae);
        a.round(bx, ly - 3, bw, 6, 3, 0x552a1510); a.round(bx, ly - 3, at + 7, 6, 3, Buttons.SEAL);
        a.circle(pullX + at, ly, 7.5f, Art.INK); a.circle(pullX + at, ly, 5.7f, Buttons.SEAL);
        a.text(p.state == Preview.BAD ? "Não abriu" : Preview.clock(now), bx, by + 31, 13, Art.INK, -1, false, false); a.text(Preview.clock(p.length), bx + bw, by + 31, 13, Art.INK, 1, false, false);
        Game.Sample h = g.sample();
        if (h == null || lines == 0) return;
        double t = now + h.lead;
        int c = h.chords.at(t);
        String chord = c < 0 ? "" : h.chords.name[c];
        String[] v = Preview.verses(h.lyrics, t);
        float ty = by + 46, tx = x;
        if (!chord.isEmpty()) {
            float cw = Math.max(40, a.width(chord, 16) + 18), ch = lines == 1 ? 20 : 26;
            a.round(x, ty + (lines * 17 - ch) / 2, cw, ch, ch / 2, Art.INK); a.text(chord, x + cw / 2, ty + lines * 8.5f, 16, 0xff000000 | Chords.color(chord), 0, false, false);
            tx += cw + (slim ? 5 : 9);
        }
        float size = slim ? 12.5f : 14.5f;
        for (int i = 0; i < lines; i++) { boolean on = i == 0 && Preview.singing(h.lyrics, t); a.text(a.fit(v[i], size, x + w - tx), tx, ty + 8.5f + i * 17, size, on ? Art.RED : 0xc02a1510, -1, false, false); }
    }
    /* A folha por cima da capa: a letra e a cifra inteiras. Começa fechada; aberta, segue a música até a pessoa rolar. Não depende de a prévia ter tocado */
    static final String LEAF = "folha";
    boolean open;
    private boolean follow, inLeaf;
    private Library.Song of;                                 // de quem é o que está na folha
    private int asked;                                       // a vez: a leitura que chega atrasada se joga fora
    private volatile List<Preview.Row> rows;
    private volatile String told = "";                       // o recado: buscando, sem letra ou falha
    private final List<Bit> bits = new ArrayList<>();        // o que se desenha, já nos lugares
    private List<Preview.Row> laid;
    private float[] rowY = {0};                              // onde começa cada linha, e o fim da última
    float leafAt; private float leafX, leafY, leafW, leafH, laidW;
    private static final class Bit { final int row; final float x, y; final String chord, word; Bit(int row, float x, float y, String chord, String word) { this.row = row; this.x = x; this.y = y; this.chord = chord; this.word = word; } }
    void leaf(boolean on) { open = on; of = null; inLeaf = false; }       // aberta de novo, lê de novo: a pessoa pode ter mexido na letra
    private void scroll(float to) { leafAt = Math.max(0, Math.min(to, Math.max(0, rowY[rowY.length - 1] + 12 - leafH))); }
    private void fill(final Library.Song s) {
        of = s; rows = null; told = "Buscando a letra..."; follow = true; leafAt = 0;
        final int n = ++asked;
        Thread t = new Thread(() -> {
            List<Preview.Row> r = null;
            String say;
            try {
                Game.Sample h = g.words(s);
                r = Preview.sheet(h.lyrics, h.chords);
                say = r.isEmpty() ? "Esta música não tem letra nem cifra." : h.lyrics.isEmpty() ? "Sem letra: só a cifra." : "";
            } catch (Exception e) { say = "Não deu para abrir a letra. Feche e abra a aba para tentar de novo."; g.host.log("LETRA não abriu: " + e); }
            synchronized (this) { if (n == asked) { told = say; rows = r; } }
        }, "folha");
        t.setDaemon(true); t.start();
    }
    /** Põe cada palavra no lugar, com o acorde em cima dela. */
    private void lay(List<Preview.Row> r, float w, float from) {
        laid = r; laidW = w; bits.clear();
        rowY = new float[r.size() + 1];
        float y = from;
        for (int i = 0; i < r.size(); i++) {
            Preview.Row q = r.get(i);
            float x = 0, up = q.has(0) ? 16 : 0, down = q.has(1) ? 18 : 0;
            rowY[i] = y;
            for (String[] p : q.parts) {
                float pw = Math.max(p[0].isEmpty() ? 0 : a.width(p[0], 13.5f) + (p[1].isEmpty() ? 8 : 3), p[1].isEmpty() ? 0 : a.width(p[1], 15) + 4);
                if (x > 0 && x + pw - 4 > w) { x = 0; y += up + down; }
                bits.add(new Bit(i, x, y, p[0], p[1]));
                x += pw;
            }
            y += up + down + 7;
        }
        rowY[r.size()] = y;
    }
    private void leaf(float x, float y, float w, float h) {
        leafX = x; leafY = y; leafW = w; leafH = h;
        if (of != g.song) fill(g.song);
        final List<Preview.Row> r;
        final String say;
        synchronized (this) { r = rows; say = told; }
        boolean f = g.zone(x, y, w, h, () -> { });
        g.buttons.get(g.buttons.size() - 1).text = LEAF;
        a.round(x, y, w, h, 8, f ? Buttons.EMBER : 0xff6b4028); a.round(x + 2, y + 2, w - 4, h - 4, 6.5f, 0xff0d0a16);
        float in = w - 24, ty = 10;
        a.c.save(); a.c.clipRect(x + 2, y + 2, x + w - 2, y + h - 2);
        List<String> note = say.isEmpty() ? new ArrayList<>() : Intro.lines(a, say, 15, in);
        if (r != null && (laid != r || laidW != in)) lay(r, in, 10 + note.size() * 18 + (note.isEmpty() ? 0 : 6));
        if (r == null) rowY = new float[] {0};
        int now = -1;
        double t = (pulling ? pulled : g.previa.pos()) + g.song.lead;
        if (r != null) while (now + 1 < r.size() && r.get(now + 1).ms <= t) now++;
        if (follow && now >= 0) { float to = (rowY[now] + rowY[now + 1] - 7 - h) / 2, was = leafAt; scroll(to); leafAt = g.calm() || Math.abs(leafAt - was) < 1 ? leafAt : was + (leafAt - was) * .18f; }
        scroll(leafAt);
        for (String s : note) { a.text(s, x + 12, y + ty + 8 - leafAt, 15, Art.CREAM, -1, false, false); ty += 18; }
        if (r != null) for (Bit b : bits) {
            float by = y + b.y - leafAt;
            if (by > y + h || by + 36 < y) continue;
            boolean two = r.get(b.row).has(0);
            if (!b.chord.isEmpty()) a.text(b.chord, x + 12 + b.x, by + 8, 13.5f, 0xff000000 | Chords.color(b.chord), -1, false, false);
            if (!b.word.isEmpty()) a.text(b.word, x + 12 + b.x, by + (two ? 16 : 0) + 9, 15, b.row == now ? 0xffffd27a : 0xe0ffecc8, -1, false, false);
        }
        a.c.restore();
        float all = rowY[rowY.length - 1] + 12;
        if (all > h) { float bh = Math.max(24, (h - 12) * h / all); a.round(x + w - 8, y + 6 + (h - 12 - bh) * leafAt / (all - h), 3.5f, bh, 1.7f, 0x99ffecc8); }
    }
    private void sheet(boolean tall) {
        final Library.Song s = g.song;
        final boolean own = g.lib.mine(s);                   // a da pessoa tem Arrumar no lugar de Trocar, que ali é o Voltar: os cinco não cabem numa fila
        float pic = tall ? Math.max(70, Math.min(210, mid1 - mid0 - 360)) : 210, px = tall ? x0 + 170 - pic / 2 : cx, py = tall ? mid0 + 14 : 20, x = tall ? x0 : cx + 226, y = tall ? py + pic + 60 : 10, w = tall ? 340 : cw - 226, h = 284;
        a.glow(px + pic / 2, py + pic / 2, pic * .85f, pic * .85f, 0xff8c32, .5f);
        if (open) leaf(tall ? x0 : cx - 4, py - (tall ? 6 : 10), tall ? 340 : 222, pic + (tall ? 10 : 18)); else picture(s, px, py, pic);
        g.group(new String[] {"Capa", "Letra e cifra"}, open ? 1 : 0, tall ? x0 + 60 : cx, py + pic + (tall ? 10 : 18), tall ? 220 : 210, 42, k -> { if (open != (k == 1)) leaf(k == 1); });
        a.frame(x, y, w, h);
        float in = w - 44, ty = text(s.title, 23, x + 22, y + 36, in, Art.INK, 2) + 1;
        String by = a.fit(s.artist, 15, in - 106);
        a.text(by, x + 22, ty, 15, Art.INK, -1, false, false); stars(g.stars(s), x + 22 + (by.isEmpty() ? 0 : a.width(by, 15) + 14), ty, 17);
        ty = text(g.sum(), 15.5f, x + 22, ty + 22, in, Art.INK, 2) + 1;
        ty = text(g.how(s), 15.5f, x + 22, ty, in, Art.INK, 1);
        float room = y + h - 66 - ty;                        // com o nome em duas linhas e aviso de atualizar, sobra para um verso, ou nenhum
        player(x + 20, ty - 4, in + 4, room >= 78 ? 2 : room >= 60 ? 1 : 0);
        String[] n = {own ? "Arrumar" : "Trocar", "Ajustes", "Recordes", "Avançar"};
        Runnable[] go = {own ? () -> g.tidy(s.id) : () -> go(COVERS), this::tune, g::openRank, () -> go(PART)};
        float gap = 7, bw = (in + 8 - gap * 3) / 4;
        for (int i = 0; i < 4; i++) g.button(n[i], x + 18 + i * (bw + gap), y + h - 62, bw, 42, false, false, go[i]);
    }
    private void tune() { tuning = true; want = "janela"; }

    private void cards(boolean tall) {
        Library.Song s = g.song;
        final List<Card> l = at == PART ? g.partCards() : g.hardCards(HARD);
        boolean roomy = mid1 - mid0 > 480;                   // em pé, com lugar para os versos
        float px = cx, py = tall ? mid0 + 6 : 8, pw = tall ? 340 : 186, ph = tall ? roomy ? 234 : 198 : 286;
        // a ficha da música, para não se perder de vista, com o tocador
        float ax = tall ? x0 : cx + pw + 10, aw = tall ? 340 : cw - pw - 10, headY = tall ? py + ph + 20 : 28;
        // os cartões, primeiro na ordem do controle
        int n = l.size();
        float y0 = tall ? headY + 20 : 54, h0 = (tall ? mid1 : 298) - y0;
        float gap = 8, w = tall ? 150 : Math.max(82, Math.min(124, (aw - gap * (n - 1)) / Math.max(1, n))), h = tall ? 150 : 176;
        room = tall ? h0 : aw; tallest = tall ? (n + 1) / 2 * (h + gap) + 8 : n * (w + gap) - gap;
        slide = Math.max(0, Math.min(slide, Math.max(0, tallest - room)));
        mark = 0;
        for (int i = 0; i < n; i++) if (l.get(i).on) { mark = i; break; }
        if (g.padInUse() && g.focus >= 0 && g.focus < n && !tuning) {       // o controle traz o cartão para a tela
            float p = tall ? g.focus / 2 * (h + gap) : g.focus * (w + gap), q = p + (tall ? h + 8 : w);
            slide = Math.max(q - room, Math.min(slide, p));
        }
        a.c.save(); a.c.clipRect(tall ? 0 : ax - 9, y0 - 4, tall ? g.width() : x0 + cw + 80, y0 + h0);
        float all = tallest < room && !tall ? (room - tallest) / 2 : 0;
        for (int pass = 0; pass < 2; pass++) for (int i = 0; i < n; i++) {
            Card c = l.get(i);
            boolean odd = tall && i == n - 1 && n % 2 == 1;
            float x = tall ? odd ? x0 + 95 : x0 + 16 + i % 2 * (w + gap) : ax + all + i * (w + gap) - slide, y = tall ? y0 + 8 + i / 2 * (h + gap) - slide + (tallest < room ? (room - tallest) / 2 : 0) : y0 + (h0 - h) / 2;
            if (pass == 0) { float ty = Math.max(y, y0), th = Math.min(y + h, y0 + h0) - ty; g.zone(x, ty, w, th, c.off ? () -> { } : c.go); g.buttons.get(i).text = c.name; continue; }
            card(c, x, y, w, h, g.lit(i));
        }
        a.c.restore();
        a.text(TITLES[at], tall ? x0 + 170 : ax, headY, 23, Buttons.EMBER, tall ? 0 : -1, true, true);
        a.frame(px, py, pw, ph);
        float in = pw - 100, ty = py + (tall ? 25 : 30);
        picture(s, px + 16, py + (tall ? 18 : 22), 60);
        ty = text(s.title, 16, px + 84, ty, in, Art.INK, tall ? 1 : 2);
        ty = text(s.artist, 13, px + 84, ty, in, Art.INK, 1) + 2;
        stars(g.stars(s), px + 84, ty, 14);
        if (tall) { a.text(a.fit(g.how(s), 13, in), px + 84, ty + 17, 13, Art.INK, -1, false, false); }
        player(px + 14, py + (tall ? 92 : 94), pw - 28, tall && !roomy ? 0 : 2);
        float bw = (pw - 34) / 2, by = py + ph - (tall ? 56 : 60);
        g.button("Trocar", px + 14, by, bw, 42, false, false, () -> go(COVERS));
        g.button("Ajustes", px + 20 + bw, by, bw, 42, false, false, this::tune);
    }
    private void card(Card c, float x, float y, float w, float h, boolean focus) {
        boolean down = !c.off && g.held(x, y, w, h);
        if (c.on) a.glow(x + w / 2, y + h / 2, w * .95f, h * .75f, 0xe63219, .75f);
        if (focus) a.round(x - 4, y - 4, w + 8, h + 8, 8, Buttons.EMBER);
        a.rect(x + 3, y + 4, w, h, 0x80000000);
        a.wood(x, y, w, h, c.on || down);
        if (c.off) a.rect(x, y, w, h, 0x99201c1a);
        float pic = Math.min(w - 14, h - 62), px = x + (w - pic) / 2;
        a.face(c.face, px, y + 8, pic);
        if (c.off) a.rect(px, y + 8, pic, pic, 0xa0201c1a);
        String[] t = a.width(c.name, 16) > w - 10 ? a.wrap(c.name, 16, w - 10) : new String[] {c.name};
        int ink = c.off ? 0xffcdbd9c : Art.CREAM;
        float ty = y + 8 + pic + (h - 8 - pic) / 2 - 9 - (t.length - 1) * 8;
        for (String l : t) { a.text(l, x + w / 2, ty, Math.min(16, 16 * (w - 8) / Math.max(1, a.width(l, 16))), ink, 0, false, true); ty += 16; }
        a.text(c.note, x + w / 2, ty + 2, Math.min(13, 13 * (w - 8) / Math.max(1, a.width(c.note, 13))), ink, 0, false, true);
    }

    private void foot(float vw, boolean tall) {
        float y = tall ? mid1 : 298, by = tall ? y + 46 : 308;
        a.rect(tall ? 0 : x0 + RAIL, y, vw, 720, DARK); a.rect(tall ? 0 : x0 + RAIL, y, vw, 1.5f, 0xff6b4028);
        g.loose("Voltar", cx, by, 96, tall ? 48 : 44, false, false, g::stepBack);
        // os três passos: um toque leva a qualquer um deles
        float x = tall ? x0 + 2 : cx + 110, size = 15, all = 0, gap = tall ? 12 : 11, max = tall ? 336 : cw - 110 - 146 - 14;
        for (String n : NAMES) all += 27 + 5 + a.width(n, size);
        float k = Math.min(1, (max - gap * 2) / all);
        int here = Math.max(0, at - 1);
        for (int i = 0; i < 3; i++) {
            float w = (32 + a.width(NAMES[i], size)) * k, cy = tall ? y + 24 : 330, r = 13 * k;
            boolean done = i < here, on = i == here;
            final int to = i == 0 ? SHEET : i + 1;
            boolean f = !on && g.song != null && g.zone(x, cy - 21, w, 42, () -> go(to));
            if (!on && g.song != null) g.buttons.get(g.buttons.size() - 1).text = NAMES[i];
            if (f) a.round(x - 4, cy - 19, w + 8, 38, 8, Buttons.EMBER);
            a.circle(x + r, cy, r, done ? 0xff6da35c : on ? Buttons.EDGE : 0xff6b5c50); a.circle(x + r, cy, r - 2, done ? 0xff2e6b2c : on ? Buttons.SEAL : 0xff1a1420);
            if (done) { a.line(x + r - 5 * k, cy, x + r - 1.5f * k, cy + 4 * k, 2.4f, 0xffffffff); a.line(x + r - 1.5f * k, cy + 4 * k, x + r + 5.5f * k, cy - 4.5f * k, 2.4f, 0xffffffff); }
            else a.text("" + (i + 1), x + r, cy, 14 * k, on ? 0xffffffff : DULL, 0, false, false);
            a.text(NAMES[i], x + 32 * k, cy, size * k, on || done || g.song != null ? Art.CREAM : DULL, -1, false, false);
            x += w + gap;
        }
        float bw = tall ? 160 : 146, bx = cx + cw - bw, bh = tall ? 50 : 48;
        play = g.buttons.size();
        boolean can = g.song != null && g.song.notes[g.hard()] > 0 && (at != COVERS || !guest && g.shown().contains(g.song));
        if (!can) { g.off("Tocar", bx, by, bw, bh); return; }
        g.loose(null, bx, by, bw, bh, true, true, g::begin);
        g.buttons.get(play).text = "Tocar";
        for (int i = 0; i < 16; i++) a.rect(bx + bw / 2 - 47, by + bh / 2 - 8 + i, 14f * (1 - Math.abs(i - 7.5f) / 8), 1.05f, Art.CREAM);
        a.text("Tocar", bx + bw / 2 + 11, by + bh / 2, 25, Art.CREAM, 0, true, false);
    }
    /** Os destinos do Início: só os desenhos ou, com lugar, também os nomes. here: o de agora, e again, o que ele faz. */
    void rail(float vw, boolean tall, float left, float top, float wide, List<Home.Place> places, String here, Runnable again) {
        int n = places.size();
        float pitch = tall ? Math.min(52, 340f / n) : Math.min(50, 352f / n), s = tall ? 46 : pitch - 4, w = tall ? pitch - 4 : wide - 8;
        boolean named = w > 100;
        a.rect(0, tall ? top : -g.lift(), tall ? vw : left + wide, tall ? 56 : 360 + 2 * g.lift(), DARK);
        for (int i = 0; i < n; i++) {
            Home.Place p = places.get(i);
            float x = tall ? vw / 2 - n * pitch / 2 + i * pitch + 2 : left + 5, y = tall ? top + 5 : 180 - n * pitch / 2 + i * pitch + 2, pic = Math.min(named ? 40 : w, s) - 12;
            boolean now = p.name.equals(here), down = g.held(x, y, w, s), f = g.zone(x, y, w, s, now ? again : p.go);
            g.buttons.get(g.buttons.size() - 1).text = p.name;
            if (f) a.round(x - 3, y - 3, w + 6, s + 6, 6, Buttons.EMBER);
            a.wood(x, y, w, s, now || down);
            g.home.icon(p.face, p.piece, named ? x + 7 : x + (w - pic) / 2, y + (s - pic) / 2, pic);
            if (!named) continue;
            float in = w - pic - 20;
            String[] t = a.width(p.name, 14.5f) > in ? a.wrap(p.name, 14.5f, in) : new String[] {p.name};
            float z = a.shrink(t, 14.5f, in);
            for (int k = 0; k < t.length; k++) a.text(t[k], x + pic + 14, y + s / 2 + (k - (t.length - 1) / 2f) * 14.5f, z, Art.CREAM, -1, false, true);
        }
    }

    /** A janela de ajustes: de papel, à direita ou, em pé, embaixo. */
    private void tune(float vw, boolean tall) {
        g.only();
        Library.Song s = g.song;
        a.rect(0, -g.lift(), vw, 360 + 2 * g.lift(), 0x99050410);
        float w = tall ? vw : 344, h = tall ? 340 : 360 + 2 * g.lift(), x = vw - w, y = tall ? end - h : -g.lift(), in = w - 40, ty = y + 30;
        a.frame(x, y, w, h);
        picture(s, x + 20, y + 22, 66);
        ty = text(s.title, 18, x + 96, y + 32, in - 126, Art.INK, 2);
        ty = text(s.artist, 14, x + 96, ty, in - 126, Art.INK, 1) + 2;
        stars(g.stars(s), x + 96, ty, 15);
        final List<String[]> l = g.laneChoices();
        String[] names = new String[l.size()];
        int now = 0;
        for (int i = 0; i < names.length; i++) { names[i] = l.get(i)[1]; if (l.get(i)[2].equals("1")) now = i; }
        a.text("Cordas", x + 20, y + 118, 15, Art.INK, -1, false, false);
        mark = now;
        g.group(names, now, x + 20, y + 130, in, 46, i -> g.pickLanes(l.get(i)[0]));
        a.text("Velocidade da esteira", x + 20, y + 198, 15, Art.INK, -1, false, false);
        g.group(g.speeds(), g.speed(), x + 20, y + 210, in, 46, g::pickSpeed);
        g.button("Pronto", x + w - 160, y + (tall ? 274 : h - 68), 140, 46, true, true, this::back);
        g.close(x + w - 14, y + 18, this::back);
        sides = Integer.MAX_VALUE;
    }
    /** As abas da pessoa, que não cabem no grupo. */
    private void list(float vw) {
        g.only();
        a.rect(0, -g.lift(), vw, 360 + 2 * g.lift(), 0x99050410);
        final List<String[]> own = new ArrayList<>();
        for (String[] k : g.tabs()) if (k[2].equals("1")) own.add(k);
        int per = 8, pages = (own.size() + per - 1) / per;
        page = Math.min(page, Math.max(0, pages - 1));
        float w = Math.min(vw - 8, 420), x = (vw - w) / 2, y = g.card(w, 300, "Suas abas", w - 130), bw = (w - 48) / 2;
        mark = 0;
        for (int i = page * per; i < Math.min(own.size(), page * per + per); i++) {
            final String[] k = own.get(i);
            int j = i - page * per;
            if (k[0].equals(g.tabKey())) mark = j;
            g.button(a.fit(k[1], 14.5f, bw - 12), x + 20 + j % 2 * (bw + 8), y + 58 + j / 2 * 47, bw, 42, k[0].equals(g.tabKey()), false, () -> { tabs = false; turn(k[0]); });
        }
        if (pages > 1) { g.button("Antes", x + 20, y + 248, bw, 38, false, false, () -> page = Math.max(0, page - 1)); g.button("Depois", x + 28 + bw, y + 248, bw, 38, false, false, () -> page = Math.min(pages - 1, page + 1)); }
        g.close(x + w - 10, y + 6, this::back);
        sides = Integer.MAX_VALUE;
    }
}
