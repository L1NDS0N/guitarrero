package br.guitarrero;

import java.util.ArrayList;
import java.util.List;

/** Conversa em balões, de baixo para cima, com o que passou alcançado pelo dedo: a particular (PalsScreen) e a da sala (PapoScreen). */
final class Speech {
    static final class Line { final String text, foot; final boolean me, dim; Runnable go; Line(String text, String foot, boolean me, boolean dim) { this.text = text; this.foot = foot; this.me = me; this.dim = dim; } }
    private static final int SOFT = 0xcc2a1510;
    private final Game g;
    private final Art a;
    volatile float scroll;                                  // quanto se subiu
    private float tall, room = 1;
    Speech(Game g, Art a) { this.g = g; this.a = a; }

    /** Quebra em linhas; palavra maior que a linha é cortada. */
    static List<String> fold(Art a, String s, float size, float w) {
        List<String> l = new ArrayList<>();
        String now = "";
        for (String t : s.split(" ")) {
            if (!now.isEmpty() && a.width(now + " " + t, size) > w) { l.add(now); now = ""; }
            now = now.isEmpty() ? t : now + " " + t;
            while (a.width(now, size) > w) {
                int k = now.offsetByCodePoints(0, 1);
                while (k < now.length() && a.width(now.substring(0, now.offsetByCodePoints(k, 1)), size) <= w) k = now.offsetByCodePoints(k, 1);
                if (k >= now.length()) break;
                l.add(now.substring(0, k)); now = now.substring(k);
            }
        }
        l.add(now);
        return l;
    }
    boolean more() { return tall > room; }
    void draw(List<Line> all, float x, float top, float w, float end) {
        room = end - top;
        a.rect(x, top, w, room, 0x182a1510);
        scroll = Math.max(0, Math.min(scroll, tall - room + 8));
        a.c.save(); a.c.clipRect(x, top, x + w, end);
        float at = end - 6 + scroll, sum = 0;
        for (int i = all.size() - 1; i >= 0; i--) { float h = bubble(all.get(i), x, w, at, top, end); at -= h; sum += h; }
        a.c.restore();
        tall = sum;
    }
    /** Os dois botões de quem não arrasta, a partir de x. Devolve onde acabam. */
    float buttons(float x, float y, float h) {
        if (!more()) return x;
        g.button("Antes", x, y, 62, h, false, false, () -> scroll += 150);
        g.button("Depois", x + 66, y, 62, h, false, false, () -> scroll -= 150);
        return x + 134;
    }
    private float bubble(Line m, float x, float room, float bottom, float top, float end) {      // devolve a altura; fora da vista, só mede
        List<String> l = fold(a, m.text, 14.5f, room - (room < 500 ? 100 : 178));
        float h = l.size() * 18 + 21, w = a.width(m.foot, 11), y = bottom - h;
        if (bottom < top || y > end) return h + 6;
        for (String t : l) w = Math.max(w, a.width(t, 14.5f));
        float bx = m.me ? x + room - 8 - w - 18 : x + 8;
        if (m.go != null) g.zone(bx, Math.max(top, y), w + 18, Math.min(end, bottom) - Math.max(top, y), m.go);
        a.rect(bx, y, w + 18, h, m.me ? 0xffd9e3b8 : 0xfff3deab);
        for (int i = 0; i < l.size(); i++) a.text(l.get(i), bx + 9, y + 12 + i * 18, 14.5f, m.dim ? SOFT : Art.INK, -1, false, false);
        a.text(m.foot, bx + 9, y + h - 9, 11, SOFT, -1, false, false);
        return h + 6;
    }
}
