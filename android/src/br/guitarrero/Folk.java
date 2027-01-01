package br.guitarrero;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** A turma no menu: um toque acende a silhueta e diz quem é, o segundo faz a pessoa reagir; "Quintal" recolhe o menu. Igual a web/js/folk.js. Durante a música, nada disto vale. */
final class Folk {
    static final long STAY = 6000;                          // quanto o nome fica depois do toque
    private final Game g;
    private final Art a;
    private final String[] names;
    private final JSONObject texts;
    int lit = -1;
    private long now, until;
    private float vw = 640;

    Folk(Game g, Art a, JSONObject texts) throws JSONException {
        this.g = g; this.a = a; this.texts = texts;
        JSONArray n = texts.getJSONArray("names");
        names = new String[n.length()];
        for (int i = 0; i < names.length; i++) names[i] = n.getString(i);
    }

    private boolean on() { return g.screen == Game.Screen.MENU && !g.upright() || g.screen == Game.Screen.YARD; }      // em pé, o menu tapa a turma
    /** Onde a pessoa está, na medida da tela: x, y, largura e altura; null: não aparece. */
    float[] box(int who) {
        int at = Cena.box_at() + who * 16;
        float w = Cena.M.getFloat(at + 8);
        return w > 0 ? new float[] {Cena.M.getFloat(at) * 640 / 683, Cena.M.getFloat(at + 4) * 1.5f, w * 640 / 683, Cena.M.getFloat(at + 12) * 1.5f} : null;
    }
    int at(float x, float y) { return Cena.who_at(Math.round(x * 683 / 640), Math.round(y / 1.5f)); }

    private void light(int who, long until) {
        if (who != lit) { lit = who; Cena.glow(who); }
        this.until = until;
    }
    /** Toque que não era de nenhum botão. */
    void tap(float x, float y) {
        if (g.roda != null && g.screen == Game.Screen.YARD && g.roda.busy()) { if (g.roda.on()) g.roda.tap(x, y); return; }
        if (!on()) return;
        int who = g.screen == Game.Screen.MENU && g.covered(x, y) ? -1 : at(x, y);
        boolean same = who >= 0 && who == lit;
        light(who, now + STAY);
        if (same) poke();
    }
    void poke() { if (lit >= 0) Cena.poke(lit, g.calm() ? 0 : g.screen == Game.Screen.YARD ? 2 : 1); }
    /** Setas: o vizinho de lá ou de cá. */
    void next(int by) {
        List<Integer> all = new ArrayList<>();
        final float[] mid = new float[names.length];
        for (int i = 0; i < names.length; i++) { float[] b = box(i); if (b != null) { all.add(i); mid[i] = b[0] + b[2] / 2; } }
        if (all.isEmpty()) return;
        Collections.sort(all, (p, q) -> Float.compare(mid[p], mid[q]));
        int i = all.indexOf(lit);
        light(all.get(i < 0 ? (by > 0 ? 0 : all.size() - 1) : (i + by + all.size()) % all.size()), Long.MAX_VALUE);
    }
    /** Controle na tela Quintal; falso: não era para cá. */
    boolean key(Game.Key k) {
        if (g.screen != Game.Screen.YARD || k == Game.Key.BACK || g.roda != null && g.roda.busy()) return false;
        if (k == Game.Key.START && g.roda != null) { g.roda.join(); return true; }
        if (k == Game.Key.LEFT || k == Game.Key.UP) next(-1);
        else if (k == Game.Key.RIGHT || k == Game.Key.DOWN) next(1);
        else poke();
        return true;
    }

    void open() { g.go(Game.Screen.YARD); }
    String name() { return g.yard.place > 0 ? Yard.PLACES[g.yard.place] : texts.optString("open"); }
    String sub() { return texts.optString("sub"); }
    /** A tela Quintal: só o cenário, a volta e o que fazer. */
    void draw(float vw) {
        g.loose(texts.optString("back"), 14, 9, 100, 40, false, false, g::toMenu);
        a.text(texts.optString(g.padInUse() ? g.roda != null ? "padchat" : "pad" : "touch"), vw / 2, 342, 15, Art.CREAM, 0, false, true);
    }
    /** O nome, por cima de tudo, acompanha a pessoa. */
    void tag(long t, float vw) {
        now = t;
        if (lit < 0) return;
        if (g.roda != null && g.roda.busy()) { light(-1, 0); return; }
        float[] b = box(lit);
        if (!on() || b == null || t > until) { light(-1, 0); return; }
        float w = a.width(names[lit], 17) + 20, x = Math.max(6, Math.min(vw - w - 6, b[0] + b[2] / 2 - w / 2)), y = Math.max(54, b[1] - 30);      // abaixo dos botões do canto
        a.rect(x - 2, y - 2, w + 4, 28, Art.RED);
        a.rect(x, y, w, 24, 0xffe2c88f);
        a.text(names[lit], x + w / 2, y + 12, 17, Art.INK, 0, false, false);
    }
}
