package br.guitarrero;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

/** Telas do chat da sala (#111), na internet e na Wi-Fi: a conversa inteira na sala e no resultado; durante a música, frases de um toque e um balão com o que chega.
 *  O que se sabe está em Papo. Igual a web/js/conversa.js. */
final class PapoScreen {
    static final float QR = 18, BW = 68, BH = 34;       // o botão das frases, redondo como o da voz, e cada frase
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
    private float qx, qy, lx, ly;                           // o meio do botão e o canto da lista
    /** tap: dá para tocar na tela. O botão fica na coluna da voz e dos memes; o balão, por cima do quintal: nada entra na esteira. */
    void play(Board b, boolean tap) {
        float vw = g.width();
        boolean up = g.upright(), crowd = b.mate != null && b.mate.crowd != null;
        qx = vw - (up ? 30 : 167); qy = up ? 354 : 169; lx = vw - (up ? 152 : 144); ly = up ? 100 : 72;
        boolean open = tap && live() && clock() < quick;
        if (tap && live()) { a.circle(qx, qy, QR + 1.5f, 0x99ffe6b0); a.circle(qx, qy, QR, open ? 0xffa32a16 : 0xdd140806); a.text(open ? "Fechar" : "Frase", qx, qy, open ? 11 : 12.5f, Art.CREAM, 0, false, false); }
        for (int i = 0; open && i < Papo.QUICK.length; i++) plate(Papo.QUICK[i], lx + i % 2 * (BW + 4), ly + i / 2 * (BH + 4), BW, BH);
        if (b.pins || crowd && !tap) bubble(b.pins ? 70 : 111, 112, 150, 3); else bubble(tap ? 166 : 111, tap ? 84 : 126, Math.max(150, Math.min(190, vw / 2 - 208)), 3);      // ao lado do placar dos outros ou, na esteira larga, acima dele
    }
    private void plate(String s, float x, float y, float w, float h) { a.rect(x - 1.5f, y - 1.5f, w + 3, h + 3, 0xcc140806); a.rect(x, y, w, h, 0xe6f3deab); a.text(s, x + w / 2, y + h / 2, 13.5f, Art.INK, 0, false, false); }
    /** Um toque na partida; devolve se era daqui. Vem da linha da interface. */
    boolean touch(float x, float y) {
        if (!live()) return false;
        boolean open = clock() < quick;
        if (Math.hypot(x - qx, y - qy) < QR + 4) { quick = open ? 0 : clock() + 5000; return true; }
        if (!open) return false;
        int c = (int) Math.floor((x - lx) / (BW + 4)), r = (int) Math.floor((y - ly) / (BH + 4));
        if (c < 0 || c > 1 || r < 0 || r * 2 + c >= Papo.QUICK.length) return false;
        quick = 0;
        g.net.send(Online.msg("papo", "text", Papo.QUICK[r * 2 + c]));
        return true;
    }

    /* a conversa inteira */

    void draw(float vw) {
        boolean up = g.upright();                           // em pé, a chave do chat sobe para o alto da folha
        float W = up ? 428 : 600, H = up ? PalsScreen.UP_H : 348, IN = W - 32, x = vw / 2 - IN / 2, y = g.card(W, H, "Conversa da sala"), by = y + H - 60, end = y + H - (up ? 100 : 86);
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
        log.draw(l, x, y + (up ? 92 : 46), IN, end);
        String hint = papo.hint(people);
        if (l.isEmpty() && hint.isEmpty()) a.text("Nenhuma mensagem. Diga oi!", vw / 2, y + 150, 15, SOFT, 0, false, false);
        PalsScreen.middle(a, !said.isEmpty() ? said : !hint.isEmpty() ? hint : g.onLan() ? "Some quando a sala fecha. Toque numa mensagem para não ler mais quem a mandou." : "Some quando a sala fecha. Toque numa mensagem para denunciar: fica uma cópia por 30 dias.", vw, end + 12, 12, IN, up ? 2 : 1, said.isEmpty() ? SOFT : SAY);
        g.button("Voltar", x, by, 80, 44, false, false, this::back);
        float bx = log.buttons(x + 86, by, 44);
        g.flip("Chat", "Salas", on, up ? x : x + IN - 136, up ? y + 46 : by, up ? IN : 136, () -> { g.host.save("papo", on ? "0" : "1"); hello(); });
        float bw = x + IN - (up ? 0 : 142) - bx;
        if (to != null) { final int n = sel; g.button(sure ? "Tem certeza?" : a.fit(g.onLan() ? "Não ler mais " + to.optString("name") : "Denunciar " + to.optString("name"), 14.5f, bw - 10), bx, by, bw, 44, sure, false, () -> { if (sure) { sure = false; g.net.send(Online.msg("papo-report", "n", n)); } else sure = true; }); }
        else if (hint.isEmpty()) g.button(a.fit(draft.isEmpty() ? "Escrever" : draft, 17, bw - 16), bx, by, bw, 44, true, draft.isEmpty(), () -> g.host.ask("Mensagem para a sala", draft, Pals.LETTERS, s -> typed = s));
    }
}
