package br.guitarrero;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Minhas Músicas (#192): todas em ordem alfabética ou uma pilha para cada artista, procurar, as letras, o artista aberto, a janela Mais e a de arrumar uma música. Igual a web/js/minhas.js.
 * A ordem e os grupos vêm de Find. Nada do que se escolhe aqui fica guardado, a não ser o que muda numa música.
 */
final class Mine {
    private static final int SHADE = 0x9e0d0a16, DARK = 0xb80d0a16, CARD = 0xf00d0a16, WOOD = 0xf03c1e18, GOLD = 0xffffc45a, SOFT = 0xffd8c8a4;
    private static final float GAP = 8;

    /** Uma pergunta por cima do que estiver aberto; as respostas estão nos botões. */
    private static final class Ask { String title, text, yes; Runnable go; }
    /** Uma peça da lista: a pilha de um artista ou uma música; o lugar dela é o da lista inteira, sem contar o quanto se rolou. */
    private static final class Cell { Find.Hit pile; int at; boolean card; float x, y, w, h; }

    private final Game g;
    private final Art a;
    boolean byArtist, more;                                  // as pilhas; e a janela Mais
    private String who = "", fix = "";                       // o artista aberto, como Tags.fold; e a música que se arruma
    private boolean finding, sheet, own;                     // a busca; quem abriu Arrumar foi o perfil; quem desenha o texto é o aparelho
    private volatile String query = "";
    private String box = "", aim = "";                       // o campo que o aparelho mostra agora; e a letra em que se tocou
    private Ask ask;
    private float slide, room, tallest, above;               // above: onde a lista estava antes de abrir um artista, a busca ou o Mais
    private int spot = -1;                                   // e onde estava o controle
    private boolean moved = true;                            // o controle andou: a peça em foco vem para a tela
    private int count;                                       // as peças da lista são os primeiros botões
    private final List<float[]> real = new ArrayList<>();    // onde cada peça está, mesmo fora da vista
    Mine(Game g, Art a) { this.g = g; this.a = a; }

    /** A lista está na tela, e não um dos cartões que se abrem dela. */
    boolean plain() { return g.redo.of == null && !g.parts.open() && !g.disc.open && !g.queue.open; }
    private boolean list() { return fix.isEmpty() && !more && ask == null; }
    /** Abrir a tela volta à lista, no alto. */
    void reset() { who = ""; finding = more = sheet = false; ask = null; fix = ""; slide = 0; aim = ""; }
    private void keep() { if (who.isEmpty() && !finding) { above = slide; spot = g.focus; } }
    void tidy(String id, boolean fromSheet) { fix = id; sheet = fromSheet; more = false; ask = null; g.focus = 0; }
    /** Um passo para trás; falso na lista, que volta ao Início. */
    boolean back() {
        int to = 0;
        if (ask != null) ask = null;
        else if (!fix.isEmpty()) { fix = ""; if (sheet) { sheet = false; g.sheet(); return true; } }
        else if (more) { more = false; to = spot; }
        else if (finding || !who.isEmpty()) { if (finding) finding = false; else who = ""; slide = 0; if (who.isEmpty()) { slide = above; to = spot; } }
        else return false;
        aim = ""; g.focus = g.padInUse() ? Math.max(0, to) : -1; moved = false;
        return true;
    }

    /* ---------------------------------------------- dedo e controle */

    void drag(float dy) { if (!list()) return; aim = ""; slide = Math.max(0, Math.min(slide - dy, Math.max(0, tallest - room))); }
    /** Setas do controle: pela lista inteira, que rola junto, ou de botão em botão. */
    void move(int dx, int dy) {
        int n = g.buttons.size(), f = g.focus, first = list() ? count : 0;
        if (f < 0 || f >= n) { g.focus = 0; moved = true; return; }
        aim = "";
        if (f < first) {
            int to = Steps.near(real, f, dx, dy);
            if (to != f) { g.focus = to; moved = true; return; }
        }
        List<float[]> boxes = new ArrayList<>();
        for (int i = 0; i < n; i++) { Game.Button b = g.buttons.get(i); boxes.add(b.h <= 0 || f < first && i < first && i != f ? new float[] {-9999, -9999, 0, 0} : new float[] {b.x, b.y, b.w, b.h}); }
        g.focus = Steps.near(boxes, f, dx, dy); moved = g.focus < first;
    }

    /* ---------------------------------------------- a lista */

    private int stamp;                                       // o que as contas de baixo viram pela última vez
    private List<Studio.Item> all = new ArrayList<>();
    private List<Find.Hit> piles = new ArrayList<>();
    private List<Integer> rows = new ArrayList<>();
    private Find.Hit one;
    private List<String> heads = new ArrayList<>(), abc = new ArrayList<>();       // os nomes da lista, e as letras deles
    private void sort() {
        List<Studio.Item> now = g.studio.list();
        String text = finding ? query : "";
        int k = (byArtist ? 1 : 0) + (finding ? 2 : 0) + 31 * who.hashCode() + 961 * text.hashCode() + 7 * now.size();
        for (Studio.Item s : now) k = k * 31 + (s.title + '\n' + s.artist + s.id).hashCode();
        if (k == stamp && all.size() == now.size()) { all = now; return; }
        stamp = k; all = now;
        List<String[]> names = new ArrayList<>(); List<String> titles = new ArrayList<>();
        for (Studio.Item s : all) { names.add(new String[] {s.title, s.artist}); titles.add(s.title); }
        List<Integer> alone = new ArrayList<>();
        List<Find.Hit> shelf = Find.shelf(names, alone);
        one = null; piles = new ArrayList<>(); rows = new ArrayList<>();
        if (!who.isEmpty() && !finding) { for (Find.Hit h : shelf) if (Tags.fold(h.artist).equals(who)) one = h; if (one == null) who = ""; }      // sobrou menos de duas: o artista não tem mais tela
        if (one != null) rows = one.of;
        else if (finding) { for (Find.Hit h : Find.find(names, text)) if (h.artist != null) piles.add(h); else rows.add(h.at); }
        else if (byArtist) { piles = shelf; rows = alone; }
        else rows = Find.sorted(titles);
        heads = new ArrayList<>();
        if (one == null && !finding) { for (Find.Hit h : piles) heads.add(h.artist); for (int i : rows) heads.add(titles.get(i)); }
        abc = Find.letters(heads);
    }

    private float x0, cx, cw, end;
    void draw(float vw, List<Home.Place> places) {
        if (!fix.isEmpty()) {
            Studio.Item s = g.studio.find(fix);
            if (s != null) { tidy(vw, s); if (ask != null) question(vw); return; }
            fix = ""; sheet = false;
        }
        boolean tall = g.upright();
        float lift = g.lift(), w = tall ? 340 : Math.min(vw, 860), top = tall ? -lift : 0, rail = tall ? 0 : w >= 740 ? 140 : Steps.RAIL;
        sort();
        x0 = (vw - w) / 2; end = tall ? 360 + lift : 360; cx = x0 + (tall ? 0 : rail + 10); cw = tall ? w : w - rail - 20;
        a.rect(0, -lift, vw, 360 + 2 * lift, SHADE);
        float y = tall ? top + 62 : 6, left = cx, wide = cw;
        String said = g.queue.left() > 0 ? "" : g.studio.status;
        float body = tall ? one != null ? y + 176 : finding ? y + 72 : all.isEmpty() ? y + 56 : y + 152 : 56;
        if (one != null && !tall) { left = cx + 180; wide = cw - 180; }
        if (g.queue.left() > 0 && !finding) body += 50; else if (!said.isEmpty() && !finding) body += 34;
        boolean spell = abc.size() > 2;
        float low = spell ? end - 50 : end;
        songs(left, wide, body, low, tall);
        head(y, tall);
        if (one != null) artist(tall ? cx : cx, tall ? y + 54 : 54, tall);
        if (all.isEmpty()) empty(vw, tall);
        float sy = body - (g.queue.left() > 0 ? 50 : 34);
        if (!finding && g.queue.left() > 0) g.loose("Fila: " + (g.queue.left() == 1 ? "falta 1" : "faltam " + g.queue.left()), left, sy, wide, Buttons.LEAST, false, false, g.queue::show);
        else if (!finding && !said.isEmpty()) a.text(a.fit(said, 14, wide), left, sy + 14, 14, GOLD, -1, false, true);
        if (spell) letters(abc, heads, low + 3);
        rail(vw, tall, rail, top, places);
        if (more) more(vw, tall);
        if (ask != null) question(vw);
    }
    private String title() { return one != null ? one.artist : all.isEmpty() ? "Minhas Músicas" : byArtist && !piles.isEmpty() ? piles.size() == 1 ? "1 artista" : piles.size() + " artistas" : all.size() == 1 ? "1 música" : all.size() + " músicas"; }

    private void head(float y, boolean tall) {
        float h = Buttons.LEAST, right = cx + cw;
        if (finding) {
            float w = tall ? 288 : Math.min(360, cw - 160), z = g.zoom;
            place[0] = (cx + 12) * z; place[1] = (y + g.lift()) * z; place[2] = (w - 24) * z; place[3] = h * z; place[4] = 17 * z;
            boolean f = g.zone(cx, y, w, h, () -> box = "");
            name("campo");
            a.round(cx - 1, y - 1, w + 2, h + 2, 7, f || !g.padInUse() ? Buttons.EMBER : Art.INK); a.round(cx + 1.2f, y + 1.2f, w - 2.4f, h - 2.4f, 5, 0xfffff4d8);
            if (query.isEmpty()) a.text("Música ou artista", cx + 12, y + h / 2, 17, 0x992a1510, -1, false, false);
            else if (!own) a.text(a.fit(query, 17, w - 24), cx + 12, y + h / 2, 17, Art.INK, -1, false, false);
            g.close(cx + w + 10 + h, y, true, this::back);
            int n = piles.size() + rows.size();
            if (!query.trim().isEmpty()) a.text(n == 0 ? "Nenhum achado" : n == 1 ? "1 achado" : n + " achados", tall ? cx : right, tall ? y + 57 : y + h / 2, 15, Art.CREAM, tall ? -1 : 1, false, true);
            if (n == 0 && !query.trim().isEmpty()) a.text("Nada com esse nome nas suas músicas.", cx, tall ? y + 86 : 74, 15, Art.CREAM, -1, false, true);
            return;
        }
        g.loose("Voltar", cx, y, 86, h, false, false, g::stepBack);
        if (one != null) {
            g.loose("Procurar", right - 88, y, 88, h, false, false, this::search);
            a.text(title(), tall ? cx + 170 : cx + 100, y + h / 2, a.shrink(new String[] {title()}, 21, cw - 200), Buttons.EMBER, tall ? 0 : -1, true, true);
            return;
        }
        if (all.isEmpty()) { a.text(title(), tall ? right : cx + 100, y + h / 2, 21, Buttons.EMBER, tall ? 1 : -1, true, true); g.loose("Mais", right - 60, tall ? end - 56 : y, 60, h, false, false, this::more); return; }
        float by = tall ? y + 98 : y, put = tall ? 178 : 132, gx = right - put;
        String[] two = {"Todas", "Por artista"};
        Game.Pick pick = i -> { byArtist = i == 1; slide = 0; aim = ""; g.focus = -1; };
        if (tall) {
            a.text(title(), right, y + h / 2, 21, Buttons.EMBER, 1, true, true);
            g.group(two, byArtist ? 1 : 0, cx, y + 49, cw, h, pick);
            g.loose("Procurar", cx, by, 88, h, false, false, this::search); g.loose("Mais", cx + 96, by, 58, h, false, false, this::more);
        } else {
            boolean tight = cw < 590;                        // 640 x 360: tudo um pouco mais estreito
            float mx = gx - 8 - (tight ? 56 : 60), px = mx - 8 - (tight ? 84 : 88), gw = tight ? 172 : 184, tx = px - 8 - gw;
            g.group(two, byArtist ? 1 : 0, tx, y, gw, h, pick);
            g.loose("Procurar", px, y, tight ? 84 : 88, h, false, false, this::search); g.loose("Mais", mx, y, tight ? 56 : 60, h, false, false, this::more);
            if (a.width(title(), 21) * 1.15f < tx - cx - 106) a.text(title(), cx + 98, y + h / 2, 21, Buttons.EMBER, -1, true, true);
        }
        g.loose("Pôr música", gx, by, put, h, true, true, g::pick);
    }
    private void name(String s) { g.buttons.get(g.buttons.size() - 1).text = s; }
    private void more() { spot = g.focus; more = true; g.focus = 0; }
    private void search() { keep(); finding = true; query = ""; box = ""; slide = 0; aim = ""; g.focus = count; }
    /** O campo de escrever é do aparelho, posto por cima da tela, como em Steps. A cada quadro, em qualquer tela. */
    void field(boolean on) {
        String now = on && finding && list() ? place[0] + " " + place[1] + " " + place[2] : "";
        if (now.equals(box)) return;
        box = now;
        own = g.host.type(now.isEmpty() ? null : query, place, s -> { if (!finding || s.equals(query)) return; query = s; slide = 0; });
    }
    private final float[] place = new float[5];

    /** As peças, primeiro: são os botões 0 em diante, na ordem da lista. */
    private void songs(float x, float w, float top, float low, boolean tall) {
        List<Cell> cells = new ArrayList<>();
        boolean wide = one != null, cards = byArtist && !finding && one == null;
        float y = 4, part = -1;
        if (cards && !piles.isEmpty()) {
            int cols = tall ? 2 : Math.max(2, (int) ((w + GAP) / 138));
            float cell = (w - GAP * (cols - 1)) / cols, h = 150;
            for (int i = 0; i < piles.size(); i++) { Cell c = new Cell(); c.pile = piles.get(i); c.card = true; c.x = x + i % cols * (cell + GAP); c.y = y + i / cols * (h + GAP); c.w = cell; c.h = h; cells.add(c); }
            y += (piles.size() + cols - 1) / cols * (h + GAP);
            if (!rows.isEmpty()) { part = y; y += 26; }
        }
        int cols = wide || tall ? 1 : Math.max(1, (int) ((w + GAP) / (180 + GAP))), k = 0;
        float cell = (w - GAP * (cols - 1)) / cols, h = wide ? 46 : 64, gap = wide ? 6 : GAP;
        if (!cards) for (Find.Hit p : piles) { Cell c = new Cell(); c.pile = p; c.x = x + k % cols * (cell + GAP); c.y = y + k++ / cols * (h + gap); c.w = cell; c.h = h; cells.add(c); }
        for (int i : rows) { Cell c = new Cell(); c.at = i; c.x = x + k % cols * (cell + GAP); c.y = y + k++ / cols * (h + gap); c.w = cell; c.h = h; cells.add(c); }
        y += (k + cols - 1) / cols * (h + gap);
        count = cells.size(); room = !finding ? low - top : tall ? (low - top) * .55f : Math.min(low - top, 170);       // na busca, o teclado do aparelho cobre o resto
        tallest = y + 4;
        if (!aim.isEmpty() && !cells.isEmpty()) for (int i = 0; i < count; i++) if (Find.initial(label(cells.get(i))).equals(aim)) { slide = cells.get(i).y - 4; break; }
        if (g.padInUse() && list() && moved && g.focus >= 0 && g.focus < count) { Cell c = cells.get(g.focus); slide = Math.max(c.y + c.h + 6 - room, Math.min(slide, c.y - 6)); }      // com o teclado do aparelho aberto, só o alto da tela se vê
        moved = false;
        slide = Math.max(0, Math.min(slide, Math.max(0, tallest - room)));
        real.clear(); now = "";
        a.c.save(); a.c.clipRect(x - 8, top - 4, x + w + 8, low);
        for (Cell c : cells) {
            real.add(new float[] {c.x, c.y, c.w, c.h});
            float cy = top + c.y - slide, up = Math.max(cy, top - 4), down = Math.min(cy + c.h, low);
            boolean in = down > up, held = in && list() && g.held(c.x, up, c.w, down - up);
            final Studio.Item s = c.pile == null ? all.get(c.at) : null;
            final Find.Hit p = c.pile;
            boolean lit = g.zone(c.x, up, c.w, in ? down - up : 0, p != null ? () -> { keep(); who = Tags.fold(p.artist); finding = false; slide = 0; aim = ""; g.focus = 0; } : () -> take(s)) && list();
            name(label(c));
            if (!in) continue;
            if (now.isEmpty() && cy + c.h > top + 8) now = Find.initial(label(c));
            if (c.card) pile(p, c, cy, held, lit); else row(p, s, c, cy, held, lit, wide);
        }
        if (part >= 0) a.text("Uma música só", x, top + part - slide + 12, 16, Buttons.EMBER, -1, true, true);
        a.c.restore();
    }
    private String now = "";                                 // a letra da primeira peça à vista
    private String label(Cell c) { return c.pile != null ? c.pile.artist : all.get(c.at).title; }
    private void take(Studio.Item s) { if (s.empty() || !g.choose(s.id)) tidy(s.id, false); }       // sem notas não há perfil: só o que arrumar

    private String note(Studio.Item s) { Queue.Step q = g.queue.of(s.id); return q != null ? g.queue.turn(q) : s.empty() ? "Sem notas" : ""; }
    static boolean old(Studio.Item s) { return !s.empty() && s.lacks().size() > (s.mine() ? 1 : 0); }
    private void lines(String s, float size, float x, float y, float w, float h, String note, int ink) {        // o nome em até duas linhas e a legenda embaixo, no meio da altura
        List<String> t = Intro.lines(a, s, size, w);
        int n = Math.min(2, t.size());
        float all = n * (size + 1) + (note.isEmpty() ? 0 : 15), ty = y + h / 2 - all / 2 + size / 2;
        for (int k = 0; k < n; k++, ty += size + 1) a.text(a.fit(k == 1 && t.size() > 2 ? t.get(1) + "..." : t.get(k), size, w), x, ty, size, Art.CREAM, -1, false, false);
        if (!note.isEmpty()) a.text(a.fit(note, 13, w), x, ty, 13, ink, -1, false, false);
    }
    private void row(Find.Hit p, Studio.Item s, Cell c, float y, boolean held, boolean lit, boolean wide) {
        boolean on = s != null && g.song != null && s.id.equals(g.song.id);
        float pic = c.h - 10;
        if (lit) a.round(c.x - 4, y - 4, c.w + 8, c.h + 8, 8, Buttons.EMBER);
        a.round(c.x, y, c.w, c.h, 5, on ? held ? Buttons.DEEP : Buttons.SEAL : held ? WOOD : CARD);
        if (p != null) { a.round(c.x + 12, y + 2, pic, pic, 3, 0xff4a2a1c); a.round(c.x + 9, y + 3.5f, pic, pic, 3, 0xff6b4028); }
        g.steps.picture(p != null ? all.get(p.of.get(0)) : s, c.x + 5, y + 5, pic);
        float tx = c.x + pic + (p != null ? 18 : 14), in = c.x + c.w - tx - 6;
        if (p != null) { lines(p.artist, 15, tx, y, in, c.h, "Artista, " + p.of.size() + " músicas", SOFT); return; }
        if (old(s)) { a.circle(c.x + 5 + pic, y + 7, 6.5f, Art.INK); a.circle(c.x + 5 + pic, y + 7, 4.5f, Buttons.EMBER); }       // dá para atualizar, em Arrumar
        String note = note(s);
        if (!wide) { lines(s.title, 15, tx, y, in, c.h, !note.isEmpty() ? note : s.artist.isEmpty() ? "Sem artista" : s.artist, note.isEmpty() ? on ? Art.CREAM : SOFT : GOLD); return; }
        float right = c.x + c.w - 10, mid = y + c.h / 2;
        int stars = g.stars(s.id);
        if (stars == 0) a.text("Não tocada", right, mid, 13, on ? Art.CREAM : SOFT, 1, false, false);
        else for (int k = 0; k < 5; k++) a.spr(k < stars ? "STAR_ON" : "STAR_OFF", right - 70 + k * 14, mid - 6.5f, 13, 13);
        a.text(clock(s.length), right - 80, mid, 14, Art.CREAM, 1, false, false);
        lines(s.title, 15, tx, y, right - 122 - tx, c.h, note, GOLD);
    }
    private void pile(Find.Hit p, Cell c, float y, boolean held, boolean lit) {
        float pic = 94, x = c.x + (c.w - pic) / 2 - 5, py = y + 12;
        if (lit) a.round(c.x - 2, y - 2, c.w + 4, c.h + 4, 8, Buttons.EMBER);
        if (held || lit) a.round(c.x, y, c.w, c.h, 6, WOOD);
        for (int k = Math.min(3, p.of.size()) - 1; k >= 0; k--) {
            g.steps.picture(all.get(p.of.get(k)), x + k * 7, py - k * 5, pic);
            if (k > 0) a.rect(x + k * 7, py - k * 5, pic, pic, k == 1 ? 0x660d0a16 : 0x990d0a16);
        }
        a.text(a.fit(p.artist, 16, c.w - 6), c.x + c.w / 2, y + 119, 16, Art.CREAM, 0, false, true);
        a.text(p.of.size() + " músicas", c.x + c.w / 2, y + 136, 13, Art.CREAM, 0, false, true);
    }
    private static String clock(int ms) { return String.format(Locale.ROOT, "%d:%02d", ms / 60000, ms / 1000 % 60); }

    /** O papel do artista aberto: quatro capas, quantas são, quanto tempo e o nome para mudar. */
    private void artist(float x, float y, boolean tall) {
        final Find.Hit p = one;
        float w = tall ? cw : 170, h = tall ? 116 : 298, pic = tall ? 42 : 60, px = tall ? x + 14 : x + (w - pic * 2 - 6) / 2, py = y + (tall ? 15 : 20);
        a.frame(x, y, w, h);
        for (int i = 0; i < Math.min(4, p.of.size()); i++) g.steps.picture(all.get(p.of.get(i)), px + i % 2 * (pic + (tall ? 4 : 6)), py + i / 2 * (pic + (tall ? 4 : 6)), pic);
        long ms = 0;
        for (int i : p.of) ms += all.get(i).length;
        long s = Math.round(ms / 1000.0);
        float mid = tall ? x + 104 + (w - 118) / 2 : x + w / 2, ty = tall ? y + 26 : y + 176;
        a.text(p.of.size() + " músicas", mid, ty, 17, Art.INK, 0, false, false);
        a.text(s < 60 ? s + " s" : s / 60 + " min " + s % 60 + " s", mid, ty + 19, 13, Art.INK, 0, false, false);
        g.button("Mudar o nome", tall ? x + 108 : x + 14, y + h - (tall ? 56 : 58), tall ? w - 124 : w - 28, Buttons.LEAST, false, false, () -> {
            final List<Studio.Item> these = new ArrayList<>();
            for (int i : p.of) these.add(all.get(i));
            g.host.ask("Nome do artista, nas " + these.size() + " músicas daqui", p.artist, 60, v -> {
                final String n = v.trim();
                if (n.isEmpty() || n.equals(p.artist)) return;
                who = Tags.fold(n);
                g.change(() -> { for (Studio.Item q : these) q.artist = Find.renamed(q.artist, n); g.studio.save(); });
            });
        });
    }
    private void empty(float vw, boolean tall) {
        float w = Math.min(cw, 420), x = cx + (cw - w) / 2, y = tall ? 60 : 72, h = tall ? 236 : 210, ty = y + 64;
        a.frame(x, y, w, h);
        a.face("radio", x + 18, y + 18, 58);
        a.text("Ponha as suas músicas", x + 90, y + 42, a.shrink(new String[] {"Ponha as suas músicas"}, 23, w - 108), Art.RED, -1, true, false);
        ty = y + 92;
        for (String l : Intro.lines(a, "Escolha músicas deste aparelho. O jogo escuta cada uma e cria as notas de todas as dificuldades. Tudo fica aqui: só sai a que você puser no bloco de uma sala.", 14, w - 40)) { a.text(l, x + 20, ty, 14, Art.INK, -1, false, false); ty += 17; }
        g.button("Escolher músicas", x + w - 210, y + h - 62, 190, 46, true, true, g::pick);
    }
    private void letters(List<String> abc, List<String> heads, float y) {
        float w = cw / abc.size(), h = Buttons.LEAST;
        String on = aim.isEmpty() ? now : aim;
        Buttons.box(a, cx, y, cw, h, false, false, false, false, 0);
        for (int pass = 0; pass < 3; pass++) for (int i = 0; i < abc.size(); i++) {
            final String c = abc.get(i);
            float x = cx + i * w;
            if (pass == 0) { g.zone(x, y, w, h, () -> { aim = c; moved = false; }); name(c); continue; }
            boolean f = g.lit(g.buttons.size() - abc.size() + i) && list(), down = list() && g.held(x, y, w, h);
            if (pass == 2 == (c.equals(on) || f || down)) Buttons.part(a, c, x, y, w, h, c.equals(on), down, i > 0 && !abc.get(i - 1).equals(on), f ? Buttons.EMBER : 0);
        }
    }
    private void rail(float vw, boolean tall, float w, float top, List<Home.Place> places) { g.steps.rail(vw, tall, x0, top, w, places, "Minhas Músicas", () -> { reset(); g.focus = 0; }); }

    /* ---------------------------------------------- as janelas */

    private void veil(float vw) { g.only(); a.rect(0, -g.lift(), vw, 360 + 2 * g.lift(), 0x99050410); }
    /** O que é de vez em quando, e o que vale para todas. */
    private void more(float vw, boolean tall) {
        veil(vw);
        float w = tall ? 340 : Math.min(vw - 16, 600), h = tall ? 424 : 344, x = (vw - w) / 2, y = 180 - h / 2, in = w - 40, half = (in - 8) / 2, l = x + 20, r = tall ? l : l + half + 8, bh = Buttons.LEAST;
        a.frame(x, y, w, h);
        a.text("Mais", l, y + 32, 23, Art.RED, -1, true, false);
        List<Object[]> b = new ArrayList<>();
        b.add(new Object[] {"Começar em branco", (Runnable) () -> g.host.pick((f, n, t, who) -> g.bring(f, n, t, who, null, null))});
        if (g.disc.can()) b.add(new Object[] {"Baixar para PS1", (Runnable) g.disc::open});
        b.add(new Object[] {g.queue.left() > 0 ? "Fila: " + g.queue.left() : "Fila", (Runnable) g.queue::show});
        b.add(new Object[] {"Espaço e limpeza", (Runnable) g.space::open});
        float ty = y + 56;
        for (int i = 0; i < b.size(); i++) { final Runnable go = (Runnable) b.get(i)[1]; g.button((String) b.get(i)[0], l + i % 2 * (half + 8), ty + i / 2 * 50, half, bh, false, false, () -> { more = false; go.run(); }); }
        ty += (b.size() + 1) / 2 * 50 + 12;
        a.text("Abas na escolha da música", l, ty, 17, Art.RED, -1, true, false);
        g.group(new String[] {"Por artista", "Por gênero", "Só as minhas"}, java.util.Arrays.asList(Tags.ORDERS).indexOf(g.studio.by), l, ty + 14, in, bh, i -> g.change(() -> { g.studio.by = Tags.ORDERS[i]; g.host.save("ordem", g.studio.by); g.studio.save(); }));
        ty += 80;
        a.text("Músicas novas", l, ty, 17, Art.RED, -1, true, false);
        g.button("Aba: " + g.host.load("aba", Studio.TAB) + "  >", l, ty + 14, tall ? in : half, bh, false, false, () -> g.host.save("aba", g.nextTab(g.host.load("aba", Studio.TAB))));
        g.button(a.fit("Notas de " + Studio.names(g.parts.picks()), 14.5f, half - 30) + "  >", r, tall ? ty + 64 : ty + 14, tall ? in : half, bh, false, false, g.parts::pick);
        g.close(x + w - 14, y + 12, this::back);
    }
    private void field(String label, String value, float x, float y, float w, Runnable go) {
        float lab = 62, h = Buttons.LEAST;
        a.text(label, x, y + h / 2, 14, Art.INK, -1, false, false);
        boolean f = g.zone(x + lab, y, w - lab, h, go);
        name(label);
        a.round(x + lab - (f ? 4 : 1), y - (f ? 4 : 1), w - lab + (f ? 8 : 2), h + (f ? 8 : 2), 7, f ? Buttons.BLUE : Art.INK);
        a.round(x + lab + 1, y + 1, w - lab - 2, h - 2, 5, g.held(x + lab, y, w - lab, h) ? Buttons.CLAY : 0xfffff4d8);
        a.text(a.fit(value, 15, w - lab - 18), x + lab + 9, y + h / 2, 15, Art.INK, -1, false, false);
    }
    private void save(Game.Change c) { g.change(() -> { c.go(); g.studio.save(); }); }
    /** A janela de arrumar uma música. */
    private void tidy(float vw, final Studio.Item s) {
        boolean tall = g.upright();
        veil(vw);
        final int at = g.studio.list().indexOf(s), last = g.studio.list().size() - 1;
        float w = tall ? 340 : Math.min(vw - 16, 660), h = tall ? 586 : 344, x = (vw - w) / 2, y = 180 - h / 2, in = w - 40, half = (in - 10) / 2, l = x + 20, r = tall ? l : l + half + 10, fw = tall ? in : half, bh = Buttons.LEAST;
        a.frame(x, y, w, h);
        a.text("Arrumar a música", l, y + 33, 22, Art.RED, -1, true, false);
        float ty = y + 58;
        field("Nome", s.title, l, ty, fw, () -> g.host.ask("Nome da música", s.title, 60, v -> save(() -> { if (!v.trim().isEmpty()) s.title = v.trim(); })));
        if (tall) ty += 48;
        field("Artista", s.artist, r, ty, fw, () -> g.host.ask("Artista", s.artist, 60, v -> save(() -> s.artist = v.trim())));
        ty += 48;
        field("Gênero", s.genre == null ? "" : s.genre, l, ty, fw, () -> g.host.ask("Gênero", s.genre == null ? "" : s.genre, 30, v -> save(() -> s.genre = v.trim())));
        if (tall) ty += 48;
        String place = Tags.places(g.studio.list(), g.studio.by).get(at);        // a da pessoa, ou a que saiu sozinha
        field("Aba", place + (place.equals(s.tab) ? "" : " (sozinha)") + "  >", r, ty, fw - 62, () -> save(() -> { s.tab = g.nextTab(s.tab); g.host.save("aba", s.tab); }));
        g.button("Nova", r + fw - 54, ty, 54, bh, false, false, () -> g.host.ask("Nome da aba nova", "", 30, v -> { if (!v.trim().isEmpty()) save(() -> { s.tab = v.trim(); g.host.save("aba", s.tab); }); }));
        ty += 56;
        StringBuilder n = new StringBuilder(clock(s.length));
        if (s.empty()) n.append(", sem notas"); else for (int i = 0; i < 4; i++) n.append(i == 0 ? ", notas: " : ", ").append(g.lib.difficulties[i]).append(' ').append(s.notes[i]);
        for (String t : Intro.lines(a, n.toString(), 13, in)) { a.text(t, l, ty, 13, Art.INK, -1, false, false); ty += 15; }
        ty = tall ? y + 292 : ty - 2;
        final boolean busy = g.redo.on(s);
        g.button(a.fit(s.empty() ? "Instrumentos  >" : "Instrumento: " + Studio.name(s.part) + "  >", 14.5f, fw - 12), l, ty, fw, bh, false, false, () -> g.parts.open(s));
        if (tall) ty += 48;
        g.button(busy ? note(s) + "  >" : s.empty() ? "Criar as notas  >" : old(s) ? "Atualizar música  >" : "Notas de antes e mapas  >", r, ty, fw, bh, false, false, () -> g.redo.open(s));
        ty += 48;
        float q = tall ? half : (in - 24) / 4, step = q + (tall ? 10 : 8), up = tall ? ty + 48 : ty, ux = tall ? l : l + step;
        if (busy) g.off("Editar notas", l, ty, q, bh); else g.button("Editar notas", l, ty, q, bh, false, false, () -> g.editor.open(s));
        order("Subir", ux, up, q, at == 0, () -> g.studio.move(s, -1));
        order("Descer", ux + step, up, q, at == last, () -> g.studio.move(s, 1));
        g.button("Apagar", tall ? l + step : l + 3 * step, ty, q, bh, false, false, () -> {
            ask = new Ask(); ask.title = "Apagar a música?"; ask.yes = "Apagar"; ask.text = s.title + " sai deste aparelho, com as notas e os recordes dela. Não dá para desfazer.";
            ask.go = () -> { fix = ""; sheet = false; g.queue.drop(s.id); g.change(() -> g.studio.remove(s)); g.focus = 0; };
            g.focus = 0;
        });
        float by = y + h - 65, say = tall ? in : in - 180;
        List<String> t = Intro.lines(a, g.studio.status, 13, say);
        for (int i = 0; i < Math.min(tall ? 3 : 2, t.size()); i++) a.text(a.fit(t.get(i), 13, say), l, (tall ? by - 40 : by + 14) + i * 15, 13, 0xff7a1f12, -1, false, false);
        if (s.empty()) g.off("Tocar", l + in - 160, by, 160, 46); else g.button("Tocar", l + in - 160, by, 160, 46, true, true, () -> g.play(s.id, ""));
        g.close(x + w - 12, y + 10, this::back);
    }
    private void order(String t, float x, float y, float w, boolean off, Game.Change go) { if (off) g.off(t, x, y, w, Buttons.LEAST); else g.button(t, x, y, w, Buttons.LEAST, false, false, () -> g.change(go)); }
    private void question(float vw) {
        g.asking();
        veil(vw);
        final Ask q = ask;
        float w = Math.min(vw - 12, 400), x = (vw - w) / 2, y = g.card(w, 196, q.title);
        int i = 0;
        for (String l : Intro.lines(a, q.text, 15, w - 50)) a.text(l, vw / 2, y + 66 + i++ * 18, 15, Art.INK, 0, false, false);
        g.button("Cancelar", x + 22, y + 132, (w - 52) / 2, 44, false, false, this::back);
        g.button(q.yes, x + 30 + (w - 52) / 2, y + 132, (w - 52) / 2, 44, true, true, () -> { ask = null; q.go.run(); });
    }
}
