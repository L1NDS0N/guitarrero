package br.guitarrero;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

/** Telas do chat da sala (#111), na internet e na Wi-Fi: a conversa inteira na sala e no resultado; durante a música, frases de um toque e um balão com o que chega.
 *  O que se sabe está em Papo. Igual a web/js/conversa.js. */
final class PapoScreen {
    static final float QX = 60, TOP = 34, QW = 66, QH = 30, BW = 68, BH = 34;       // o botão das frases, embaixo do placar dos outros, e cada frase
    private static final float W = 600, IN = 568;
    private static final int SOFT = 0xcc2a1510, SAY = 0xff7a1f12;
    final Papo papo = new Papo();
    private final Game g;
    private final Art a;
    private final Speech log;
    private Game.Screen from = Game.Screen.ROOM;
    private String code = "", said = "", draft = "";
    private int people;
    private int sel; private boolean sure;                  // a mensagem escolhida para denunciar
    private volatile String typed;
    private volatile long quick;                            // até quando as frases ficam abertas
    PapoScreen(Game g, Art a) { this.g = g; this.a = a; log = new Speech(g, a); }

    private static long clock() { return System.nanoTime() / 1000000; }
    private boolean wanted() { return g.host.load("papo", "1").equals("1"); }
    private void hello() { g.net.send(Online.msg("papo-on", "on", wanted())); }
    boolean can() { return !code.isEmpty() && papo.on != null; }
    /** A cada quadro, com a sala de agora ou nulo. */
    void step(JSONObject room) {
        String c = room == null || room.optBoolean("cup") ? "" : room.optString("room");
        int n = c.isEmpty() ? 0 : room.optJSONArray("players").length();
        if (!c.equals(code)) { papo.clear(); said = draft = ""; sel = 0; people = 0; quick = 0; }
        if (!c.isEmpty() && n != people) { code = c; people = n; hello(); }
        code = c; people = n;
        String t = typed;
        if (t != null) { typed = null; write(t); }
    }
    void got(JSONObject m) {
        String text = papo.got(m, clock(), g.screen == Game.Screen.PAPO);
        if (!text.isEmpty()) said = text; else if (m.optString("t").equals("papo")) said = "";
        if (m.optString("t").equals("papo-reported")) sel = 0;
    }
    private void write(String s) {
        s = draft = s.trim();
        if (s.isEmpty()) return;
        if (!g.net.open()) { said = "Sem conexão agora. Sua mensagem continua escrita aqui."; return; }
        said = draft = ""; log.scroll = 0;
        g.net.send(Online.msg("papo", "text", s));
    }
    void open() { from = g.screen; papo.read(); said = ""; sel = 0; log.scroll = 0; g.go(Game.Screen.PAPO); }
    void back() { g.go(from); }
    void drag(float d) { log.scroll += d; }

    /** O botão da conversa, na sala e no resultado. */
    void button(float x, float y, float w, float h) { if (can()) g.button(papo.label(), x, y, w, h, papo.news > 0, false, this::open); }
    /** O que acabou de chegar, por cima da tela. */
    void bubble(float x, float y, float w, int max) {
        JSONObject m = papo.bubble(clock());
        if (m == null) return;
        List<String> l = Speech.fold(a, m.optString("name") + ": " + m.optString("text"), 13.5f, w - 46);
        int n = Math.min(max, l.size());
        float wide = 0, h = Math.max(32, n * 16 + 10);
        for (int i = 0; i < n; i++) wide = Math.max(wide, a.width(l.get(i), 13.5f));
        a.rect(x - 1.5f, y - 1.5f, Math.min(w, wide + 49), h + 3, Art.INK); a.rect(x, y, Math.min(w, wide + 49) - 3, h, 0xfff3deab);
        a.face(m.optString("pic"), x + 3, y + 3, 26);
        for (int i = 0; i < n; i++) a.text(i == max - 1 && l.size() > max ? a.fit(l.get(i) + "...", 13.5f, w - 46) : l.get(i), x + 35, y + h / 2 + (i - (n - 1) / 2f) * 16, 13.5f, Art.INK, -1, false, false);
    }

    /* durante a música */

    private boolean live() { return can() && papo.on && papo.others > 0; }
    private float qy = 82, ly;                              // o botão desce com o placar da turma, e as frases abrem por cima dele
    /** crowd: quantas linhas tem o placar da turma; 0 com duas pessoas. */
    void play(boolean touch, int crowd) {
        qy = crowd == 0 ? 82 : TOP + crowd * Hud.ROW_H + 7; ly = crowd == 0 ? qy + QH + 5 : TOP;
        boolean open = touch && live() && clock() < quick;
        if (touch && live()) plate(open ? "Fechar" : "Frases", QX, qy, QW, QH);
        for (int i = 0; open && i < Papo.QUICK.length; i++) plate(Papo.QUICK[i], QX + i % 3 * (BW + 4), ly + i / 3 * (BH + 4), BW, BH);
        if (!open) bubble(crowd > 0 ? touch ? QX + 106 : 111 : touch ? QX : 5, crowd > 0 ? touch ? TOP + 2 : 123 : touch ? qy + QH + 6 : 172, crowd > 0 && !touch ? 160 : 190, 3);
    }
    private void plate(String s, float x, float y, float w, float h) { a.rect(x - 1.5f, y - 1.5f, w + 3, h + 3, 0xcc140806); a.rect(x, y, w, h, 0xe6f3deab); a.text(s, x + w / 2, y + h / 2, 13.5f, Art.INK, 0, false, false); }
    /** Um toque na partida; devolve se era daqui. Vem da linha da interface. */
    boolean touch(float x, float y) {
        if (!live()) return false;
        boolean open = clock() < quick;
        if (x >= QX - 4 && x < QX + QW + 4 && y >= qy - 4 && y < qy + QH + 4) { quick = open ? 0 : clock() + 5000; return true; }
        if (!open) return false;
        int c = (int) Math.floor((x - QX) / (BW + 4)), r = (int) Math.floor((y - ly) / (BH + 4));
        if (c < 0 || c > 2 || r < 0 || r * 3 + c >= Papo.QUICK.length) return false;
        quick = 0;
        g.net.send(Online.msg("papo", "text", Papo.QUICK[r * 3 + c]));
        return true;
    }

    /* a conversa inteira */

    void draw(float vw) {
        float x = vw / 2 - IN / 2, y = g.card(W, 348, "Conversa da sala"), by = y + 288;
        boolean on = wanted();
        List<Speech.Line> l = new ArrayList<>();
        JSONObject to = null;
        for (JSONObject m : papo.list) {
            int n = m.optInt("n");
            boolean me = m.optBoolean("me");
            Speech.Line s = new Speech.Line(m.optString("text"), me ? "Você" : m.optString("name"), me, false);
            if (!me) { if (n == sel) to = m; s.go = () -> { sel = sel == n ? 0 : n; sure = false; }; }
            l.add(s);
        }
        log.draw(l, x, y + 46, IN, y + 262);
        String hint = papo.hint(people);
        if (l.isEmpty() && hint.isEmpty()) a.text("Nenhuma mensagem. Diga oi!", vw / 2, y + 150, 15, SOFT, 0, false, false);
        a.text(a.fit(!said.isEmpty() ? said : !hint.isEmpty() ? hint : g.onLan() ? "Some quando a sala fecha. Toque numa mensagem para não ler mais quem a mandou." : "Some quando a sala fecha. Toque numa mensagem para denunciar: fica uma cópia por 30 dias.", 12, IN), vw / 2, y + 274, 12, said.isEmpty() ? SOFT : SAY, 0, false, false);
        g.button("Voltar", x, by, 80, 44, false, false, this::back);
        float bx = log.buttons(x + 86, by, 44);
        g.flip("Chat", "Salas", on, x + IN - 136, by, 136, () -> { g.host.save("papo", on ? "0" : "1"); hello(); });
        float bw = x + IN - 142 - bx;
        if (to != null) { final int n = sel; g.button(sure ? "Tem certeza?" : a.fit(g.onLan() ? "Não ler mais " + to.optString("name") : "Denunciar " + to.optString("name"), 14.5f, bw - 10), bx, by, bw, 44, sure, false, () -> { if (sure) { sure = false; g.net.send(Online.msg("papo-report", "n", n)); } else sure = true; }); }
        else if (hint.isEmpty()) g.button(a.fit(draft.isEmpty() ? "Escrever" : draft, 17, bw - 16), bx, by, bw, 44, true, draft.isEmpty(), () -> g.host.ask("Mensagem para a sala", draft, Folk.LETTERS, s -> typed = s));
    }
}
