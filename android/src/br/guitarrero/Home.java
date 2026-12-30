package br.guitarrero;

import java.util.ArrayList;
import java.util.List;

/** O Início (#192): a barra de madeira com os destinos, Continuar de onde parou e os atalhos; e a pergunta antes de sair do jogo. Igual a web/js/home.js. */
final class Home {
    static final float UP_W = 352, UP_H = 692;               // em pé, uma coisa embaixo da outra
    private static final String HINT = "ou escolha em Jogo Rápido";
    private static final int SHADE = 0xb80d0a16, TILE = 0xe00d0a16;
    private final Game g;
    private final Art a;
    boolean leaving;                                         // perguntando se sai do jogo
    final List<float[]> planks = new ArrayList<>(), squares = new ArrayList<>();      // o meio de cada tábua e de cada atalho
    private float barEnd, paperX, paperW, tileX, tileY, tileW;      // onde o menu tapa o quintal
    Home(Game g, Art a) { this.g = g; this.a = a; }

    /** O rosto que faz de capa: sempre o mesmo para a mesma música, tirado do id dela, sem guardar nada. Sem artista, o rádio, que é o último dos n. */
    static int faceOf(String id, String artist, int n) { return artist.isEmpty() ? n - 1 : (int) ((id.hashCode() & 0xffffffffL) % (n - 1)); }
    /** A música de Continuar: a última tocada que ainda está aqui; sem nenhuma, a primeira da lista. Devolve o lugar dela e 1 se é a de antes. */
    static int[] resume(List<String> last, List<String> ids) {
        for (String id : last) { int i = ids.indexOf(id); if (i >= 0) return new int[] {i, 1}; }
        return new int[] {ids.isEmpty() ? -1 : 0, 0};
    }

    /** Um destino da barra. rosto, peca: o desenho; nenhum dos dois, a engrenagem. */
    static final class Place { String name, hint, face, piece; Runnable go; Place(String name, String hint, String face, String piece, Runnable go) { this.name = name; this.hint = hint; this.face = face; this.piece = piece; this.go = go; } }

    boolean covered(float x, float y) { return leaving || x < barEnd || x > paperX && x < paperX + paperW && y > 66 || x > tileX && x < tileX + tileW && y > tileY; }

    void draw(float vw, List<Place> places, Library.Song s, boolean again, int stars, String how, List<Object[]> tiles, boolean fresh) {
        if (leaving) { question(vw); return; }
        boolean tall = g.upright();
        float lift = g.lift(), w = tall ? 340 : Math.min(vw, 860) - 20, x = (vw - w) / 2, u = (w - 28) / 604;
        int n = places.size();
        float barW = tall ? w : 132 * u, pitch = tall ? 46 : 48.5f, barY = tall ? 180 - UP_H / 2 + 272 : 180 - (n * pitch - 4.5f) / 2;
        paperW = tall ? w : 226 * u; paperX = tall ? x : x + barW + 14;
        float top = tall ? 180 - UP_H / 2 + 76 : 76;
        if (tall) a.spr("LOGO", vw / 2 - 84, top - 66, 164, 62); else a.spr("LOGO", paperX, 8, 164, 62);

        barEnd = tall ? 0 : x + barW + 7;
        a.rect(0, tall ? barY - 5 : -lift, tall ? vw : barEnd, tall ? n * pitch + 6 : 360 + 2 * lift, SHADE);
        String said = "";
        planks.clear(); squares.clear();
        for (int i = 0; i < n; i++) { plank(places.get(i), x, barY + i * pitch, barW, pitch - 4.5f, tall ? 17 : 14.5f); if (g.padInUse() && g.focus == i) { said = places.get(i).hint; g.stand(i); } }

        if (s != null) paper(s, again, stars, how, top, tall, g.status(said.isEmpty() ? g.padInUse() ? "" : HINT : said));

        int k = tiles.size(), cols = tall || k < 4 ? k : k > 4 ? 3 : 2;       // deitado, quatro atalhos vão dois a dois, e cinco, três e dois
        float gap = cols == 2 ? 24 : cols < k ? 14 : 8, tw = tall ? k > 4 ? 58 : 66 : cols == 2 ? 80 : cols < k ? Math.min(72, (246 * u - 28) / 3) : Math.min(96, (246 * u - gap * (k - 1)) / Math.max(1, k));
        tileW = cols * (tw + gap) - gap;
        float room = 246 * u, tx = tall ? vw / 2 - tileW / 2 : paperX + paperW + 14 + (room - tileW) / 2;
        tileX = tx; tileY = tall ? barY + n * pitch + 8 : cols < k ? 64 : 176 - tw / 2;
        for (int i = 0; i < k; i++) tile(tiles.get(i), tx + (i % cols + (i >= k / cols * cols ? (cols - k % cols) / 2f : 0)) * (tw + gap), tileY + i / cols * (tw + 42), tw, tall);
        if (fresh) g.loose("Atualizar", tall ? vw / 2 + 60 : paperX + paperW + 14 + (room - 150) / 2, tall ? top + 8 : 306, tall ? 100 : 150, 42, false, false, g::toUpdate);
    }

    private void plank(Place p, float x, float y, float w, float h, float size) {
        planks.add(new float[] {x + w / 2, y + h / 2});
        boolean down = g.held(x, y, w, h), f = g.zone(x, y, w, h, p.go);
        if (f) a.round(x - 3, y - 3, w + 6, h + 6, 6, Buttons.EMBER);
        a.spr(down || f ? "PLATE_ON" : "PLATE", x - 1, y - 1, w + 2, h + 2);
        if (down || f) a.rect(x, y, w, h, 0x70000000);
        float s = Math.min(28, h - 14), room = w - s - 25;
        icon(p.face, p.piece, x + 8, y + (h - s) / 2, s);
        String[] t = a.width(p.name, size) > room ? a.wrap(p.name, size, room) : new String[] {p.name};
        float z = a.shrink(t, size, room);
        for (int i = 0; i < t.length; i++) a.text(t[i], x + s + 15, y + h / 2 + (i - (t.length - 1) / 2f) * 14.5f, z, Art.CREAM, -1, false, true);
    }
    private void icon(String face, String piece, float x, float y, float s) {
        if (face != null) { a.face(face, x, y, s); return; }
        if (piece != null) { piece(piece, x, y, s); return; }
        float cx = x + s / 2, cy = y + s / 2, r = s * .47f;
        for (int k = 0; k < 4; k++) { float c = (float) Math.cos(k * Math.PI / 4) * r, d = (float) Math.sin(k * Math.PI / 4) * r; a.line(cx - c, cy - d, cx + c, cy + d, s * .2f, Art.CREAM); }
        a.circle(cx, cy, s * .34f, Art.CREAM); a.circle(cx, cy, s * .14f, 0xff4a2c20);
    }
    /** Um suvenir ou um adorno; o chapéu e o pescoço ficam nas beiras do quadro deles, e aqui vêm para o meio. */
    private void piece(String id, float x, float y, float s) {
        if (a.keeps == null) return;
        int i = -1;
        for (int k = 0; k < a.life.keeps.size(); k++) if (a.life.keeps.get(k).id.equals(id)) i = k;
        if (i < 0 && a.life.worn(id) != null) i = a.life.keeps.size() + a.life.worn.indexOf(a.life.worn(id));
        if (i >= 0) a.keep(i, x, y + (id.equals("coroa") ? .2f : id.equals("medalha") ? -.2f : 0) * s, s);
    }

    private void paper(Library.Song s, boolean again, int stars, String how, float y, boolean tall, String said) {
        float x = paperX + 20, w = paperW - 40, h = tall ? 186 : 272, pic = tall ? 52 : 80, by = y + h - (tall ? 82 : 98);
        a.frame(paperX, y, paperW, h, false);
        a.text(a.fit(again ? "Continuar" : "Comece por esta", 22, w), x, y + (tall ? 31 : 34), a.shrink(new String[] {again ? "Continuar" : "Comece por esta"}, 22, w), Art.RED, -1, true, false);
        float py = y + (tall ? 46 : 52);
        a.rect(x + 3, py + 4, pic, pic, 0x802a1510);
        if (a.cover != null) a.shot(a.cover, x, py, pic); else a.face(a.names.key(faceOf(s.id, s.artist, a.names.size())), x, py, pic);
        float tx = x + pic + 11, tw = w - pic - 11, ty = py + 9;
        String[] t = a.wrap(s.title, 17, tw);
        for (int i = 0; i < Math.min(t.length, tall ? 2 : 3); i++) { a.text(a.fit(i == (tall ? 1 : 2) && t.length > i + 1 ? t[i] + "..." : t[i], 17, tw), tx, ty, 17, Art.INK, -1, false, false); ty += 18; }
        if (stars > 0) { for (int k = 0; k < 5; k++) a.spr(k < stars ? "STAR_ON" : "STAR_OFF", tx + k * 16, ty - 6, 15, 15); ty += 18; }
        for (String l : a.wrap(how, 13, tw)) { a.text(l, tx, ty, 13, Art.INK, -1, false, false); ty += 15; }
        float bh = tall ? 48 : 54, half = a.width("Tocar", 26) / 2;
        g.button(null, x, by, w, bh, true, true, () -> g.follow(s));
        for (int i = 0; i < 16; i++) a.rect(paperX + paperW / 2 - half - 14, by + bh / 2 - 8 + i, 14f * (1 - Math.abs(i - 7.5f) / 8), 1.05f, Art.CREAM);
        a.text("Tocar", paperX + paperW / 2 + 11, by + bh / 2, 26, Art.CREAM, 0, true, false);
        String[] l = a.wrap(said, 13, w);
        float z = a.shrink(l, 13, w);
        for (int i = 0; i < Math.min(2, l.length); i++) a.text(l[i], paperX + paperW / 2, y + h - (tall ? 24 : 30) + (i - (Math.min(2, l.length) - 1) / 2f) * 13, z, Art.INK, 0, false, false);
    }
    /** nome, legenda, rosto ou nulo, peça ou nula, o que faz. */
    private void tile(Object[] o, float x, float y, float s, boolean tall) {
        squares.add(new float[] {x + s / 2, y + s / 2});
        boolean f = g.zone(x, y, s, s + 20, (Runnable) o[4]);
        g.buttons.get(g.buttons.size() - 1).text = (String) o[0];
        if (f) a.round(x - 4, y - 4, s + 8, s + 8, 8, Buttons.EMBER);
        a.round(x + 3, y + 4, s, s, 5, 0x80000000);
        a.round(x, y, s, s, 5, 0xff0d0a16);
        icon((String) o[2], (String) o[3], x + 2, y + 2, s - 4);
        if (g.held(x, y, s, s + 20)) a.round(x, y, s, s, 5, 0x40ffe9c0);
        a.text((String) o[0], x + s / 2, y + s + 12, Math.min(15, 15 * (s + 6) / a.width((String) o[0], 15)), Art.CREAM, 0, false, true);
        if (!tall) a.text((String) o[1], x + s / 2, y + s + 28, 12, Art.CREAM, 0, false, true);
    }

    private void question(float vw) {
        a.rect(0, -g.lift(), vw, 360 + 2 * g.lift(), 0x88000000);
        float w = 320, x = (vw - w) / 2, y = g.card(w, 170, "Sair do jogo?");
        String[] l = a.wrap(g.working() ? "As músicas da fila continuam sendo feitas." : "A fogueira fica acesa, esperando.", 15, w - 50);
        for (int i = 0; i < l.length; i++) a.text(l[i], vw / 2, y + 68 + i * 18, 15, Art.INK, 0, false, false);
        g.button("Sair", x + 22, y + 104, 110, 44, false, false, g::quit);
        g.button("Ficar", x + 142, y + 104, w - 164, 44, true, true, () -> { leaving = false; g.focus = 0; });
    }
}
