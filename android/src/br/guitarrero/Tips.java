package br.guitarrero;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Dicas: um folheto pendurado no cordão, perto da coisa de que fala. Uma por visita, cada uma uma vez só, e nunca com a música tocando.
 *  O que já foi visto fica em "tips". Igual a web/js/tips.js; os textos estão em shared/apresenta.json. */
final class Tips {
    static final float W = 178;
    private final Game g;
    private final Art a;
    private final JSONObject texts;
    private boolean used;
    private String title, text, id = "", yes, no;
    private Runnable go;                                    // o que o sim faz; null: só "Entendi"
    private Game.Screen where;
    private volatile String[] news;                         // aviso de outra thread, para o menu

    Tips(Game g, Art a, JSONObject texts) { this.g = g; this.a = a; this.texts = texts; }

    /** Pendura a primeira que falta ver, em ordem, na tela de agora. */
    void offer(String... ids) {
        if (used || where != null) return;
        List<String> seen = new ArrayList<>(Arrays.asList(g.host.load("tips", "").split(" ")));
        for (String i : ids) if (!seen.contains(i)) {
            used = true;
            seen.add(i);
            StringBuilder all = new StringBuilder();
            for (String s : seen) if (!s.isEmpty()) all.append(all.length() > 0 ? " " : "").append(s);
            g.host.save("tips", all.toString());
            JSONArray t = texts.optJSONObject("tips").optJSONArray(i);
            show(i, t.optString(0), t.optString(1));
            return;
        }
    }
    private void show(String id, String title, String text) { this.id = id; this.title = title; this.text = text; go = null; where = g.screen; }
    /** Um convite, com sim e não: aparece mesmo que já tenha havido dica nesta visita. */
    void ask(String id, String title, String text, String yes, String no, Runnable go) { show(id, title, text); this.yes = yes; this.no = no; this.go = go; }
    void later(String title, String text) { news = new String[] {title, text}; }
    /** A que está à vista; vazio, nenhuma. */
    String showing() { return where == g.screen ? id : ""; }

    /** Antes da tela: some se a pessoa já foi para outra, e o aviso que esperava aparece no menu. */
    void step() {
        if (where != null && where != g.screen) where = null;
        String[] n = news;
        if (n != null && where == null && g.screen == Game.Screen.MENU) { news = null; show("aviso", n[0], n[1]); }
    }
    /** Quanto a folha, de largura w, chega para o lado para nada ficar coberto; 0 se não há lugar. */
    float room(float vw, float w) { return where != null && where != Game.Screen.MENU && vw >= w + W + 10 ? W + 6 : 0; }

    void draw(float vw, float w, float menuX) {
        if (where == null) return;
        boolean menu = where == Game.Screen.MENU && !g.upright(), side = room(vw, w) > 0;
        if (!menu && !side) { g.only(); a.rect(0, -g.lift(), vw, 360 + 2 * g.lift(), 0x99050410); }       // tela curta: a dica vem na frente, e a folha espera
        float fw = menu ? 157 : W, x = menu ? menuX + 2 : side ? (vw + w + 6 - W) / 2 + 2 : (vw - W) / 2, y = menu ? 72 : 66, mid = x + fw / 2;
        List<String> t = Intro.lines(a, text, 15, fw - 22);
        String[] h = a.wrap(title, 19, fw - 20);
        float hs = a.shrink(h, 19, fw - 20), hh = 74 + h.length * 20 + t.size() * 17.5f + (go != null ? 118 : 70);
        a.line(x - 30, y - 14, x + fw * 0.2f, y - 1, 2.2f, 0xffb89a68); a.line(x + fw * 0.2f, y - 1, x + fw * 0.8f, y - 1, 2.2f, 0xffb89a68); a.line(x + fw * 0.8f, y - 1, x + fw + 30, y - 14, 2.2f, 0xffb89a68);
        a.c.save(); a.c.translate(mid, y); a.c.rotate(1.6f); a.c.translate(-mid, -y);
        a.rect(x + 4, y + 6, fw, hh, 0x80000000);
        a.rect(x, y, fw, hh, Art.INK); a.rect(x + 2, y + 2, fw - 4, hh - 4, 0xfff3deab); a.rect(x + 5, y + 5, fw - 10, hh - 10, Art.INK); a.rect(x + 6, y + 6, fw - 12, hh - 12, 0xfff2e1b5);
        a.face("radio", mid - 26, y + 18, 52);
        for (int i = 0; i < h.length; i++) a.text(h[i], mid, y + 84 + i * 20, hs, Art.RED, 0, true, false);
        float ty = y + 88 + h.length * 20;
        for (int i = 0; i < t.size(); i++) a.text(t.get(i), mid, ty + i * 17.5f, 15, Art.INK, 0, false, false);
        final Runnable act = go;
        if (act == null) g.button(texts.optString("ok"), x + 12, y + hh - 54, fw - 24, 42, true, true, () -> where = null);
        else { g.button(yes, x + 12, y + hh - 102, fw - 24, 42, true, false, () -> { where = null; act.run(); }); g.button(no, x + 12, y + hh - 54, fw - 24, 42, false, false, () -> where = null); }
        for (float px : new float[] {x + fw * 0.2f, x + fw * 0.8f}) { a.rect(px - 4.5f, y - 11, 9, 26, 0xff1c0c08); a.rect(px - 3.4f, y - 10, 6.8f, 24, 0xffc98f52); a.rect(px - 5, y - 2, 10, 2.2f, 0xff77706f); }
        a.c.restore();
    }
}
