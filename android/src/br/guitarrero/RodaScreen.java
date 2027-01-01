package br.guitarrero;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

/** A tela da conversa no Quintal (#251): os bonecos de quem está lá, balões, nomes e o campo de escrever. As contas estão em Roda. Igual a web/js/rodaview.js.
 *  Só entra quem toca em Conversar; antes disso o Quintal é o de sempre, com a turma (Folk). */
final class RodaScreen {
    private static final int DIM = 0xdd0d0a16, CREAM = 0xfffff3d0;
    private static final String RULE = "Quem está no Quintal vê seu nome, seu rosto e o que você escreve. Nada fica guardado, e quem chega depois não lê o que já passou. Para bloquear ou denunciar alguém, toque no boneco.";
    final Roda data = new Roda();
    private final Game g;
    private final Art a;
    private final Online wan;
    private boolean want, sure, dots, writing;              // writing: o campo está aberto no alto, com o teclado do aparelho embaixo
    private String said = "", note = "", yes = "", who, last;
    private Runnable go;
    private long until, sent;
    private int c;
    private volatile String typed = "";                     // o que está no campo; quem o escreve é a linha da interface
    private volatile boolean enter;                         // a pessoa mandou, pelo teclado
    private String draft = "", box = "";
    private boolean own;                                    // o aparelho mostra o texto; senão, o jogo
    private final float[] place = new float[5];

    RodaScreen(Game g, Art a, Online wan) { this.g = g; this.a = a; this.wan = wan; }
    boolean on() { return want; }
    /** Os toques e as setas são daqui, e não da turma. */
    boolean busy() { return want || !note.isEmpty(); }
    private void say(String s, int ms) { said = s; until = PalsScreen.clock() + ms; }

    /* ---------------------------------------------- entrar e sair */

    private void ask(String text, String yes, Runnable go) { note = text; this.yes = yes; this.go = () -> { note = ""; go.run(); }; g.first(); }
    void join() {
        PalsScreen p = g.pals;
        if (g.cloud == null || g.cloud.secret() == null) { ask("Para conversar, guarde antes o seu progresso numa conta. Não pede e-mail nem senha.", "Abrir minha conta", g::toCloud); return; }
        if (!g.host.load("folk", "").equals("1")) { ask(RULE, "Entrar na conversa", () -> { p.agree(false); join(); }); return; }      // só para a conversa: na lista de jogadores a pessoa segue escondida até querer
        if (p.data.id != null && !p.data.chat) { ask("Seu chat está desligado.", "Ligar o chat e entrar", () -> { wan.send(Online.msg("me-set", "chat", true)); p.data.chat = true; join(); }); return; }
        want = true;
        Cena.ring(1); Cena.glow(-1); g.yard.inside = true;
        say(p.data.id != null ? "" : "Chamando o servidor... Se ele estava dormindo, leva até um minuto.", 90000);
        wan.connect();
        if (p.data.id != null) wan.send(Online.msg("yard-in"));
        g.first();
    }
    private void leave() {
        if (!want) return;
        want = writing = dots = false; who = last = null; set("");
        if (wan.open()) wan.send(Online.msg("yard-out"));
        data.clear(); Cena.ring(0); g.yard.inside = false; said = "";
    }
    /** Voltar: fecha o cartão, o aviso ou o campo antes de sair. Falso: não havia nada disso. */
    boolean back() {
        if (!note.isEmpty()) { note = ""; return true; }
        if (who != null) { who = null; return true; }
        if (writing) { writing = false; return true; }
        return false;
    }
    /** A conexão caiu: quem estava dentro volta sozinho assim que ela voltar. */
    void lost() {
        if (!want) return;
        if (last != null && draft.isEmpty()) set(last);
        last = null; dots = false; data.clear(); say("Sem conexão com o servidor. Tentando de novo...", 90000);
    }
    /** Apresentou-se ao servidor, na primeira vez ou de novo: isso tira a pessoa da roda, e ela torna a entrar. */
    void known(boolean ok) {
        if (!want) return;
        if (ok) wan.send(Online.msg("yard-in")); else { leave(); say("A conta deste aparelho não foi reconhecida. Abra Guardar progresso, nas Opções.", 9000); }
    }
    void err(JSONObject m) {
        String k = m.optString("code");
        if (!want) return;
        if (k.equals("conta") || k.equals("chat") || k.equals("cheio")) leave(); else if (k.equals("sumiu")) who = null; else return;
        say(m.optString("text"), 7000);
    }
    void got(JSONObject m) {
        if (!want) return;
        String t = m.optString("t");
        boolean was = data.inside;
        String text = data.got(m, PalsScreen.clock());
        if (t.equals("yard") && !was) said = "";
        if (t.equals("yard-said") && last != null && m.optInt("c", -1) == c) { if (!m.isNull("err") && draft.isEmpty()) set(last); last = null; }       // não saiu: volta para onde foi escrita
        if (t.equals("yard-off")) leave();
        if (t.equals("yard-reported")) who = null;
        if (who != null && data.seat(who) < 0) who = null;
        if (!text.isEmpty()) say(text, 7000);
    }

    /* ---------------------------------------------- falar */

    private void set(String s) { draft = typed = s; box = ""; }
    private void write() {
        String s = draft.trim().replaceAll("\\s+", " ");
        if (s.isEmpty()) return;
        if (!data.inside || !wan.open()) { say("Ainda sem conexão. Sua fala continua escrita aqui.", 5000); return; }
        last = s; dots = false; set("");
        wan.send(Online.msg("yard-say", "text", s, "c", ++c));
    }
    private void typing(long now) {
        boolean on = !draft.trim().isEmpty();
        if (!data.inside || (on ? dots && now - sent < 2500 : !dots)) return;
        dots = on; sent = now;
        wan.send(Online.msg("yard-dots", "on", on));
        for (JSONObject p : data.seats) if (p != null && p.optBoolean("me")) data.got(Online.msg("yard-dots", "id", p.optString("id"), "on", on), now);
    }
    /** O campo do aparelho, por cima da tela, como em Steps. A cada quadro, em qualquer tela. */
    void field(boolean on) {
        String now = on && writing && who == null ? place[0] + " " + place[1] + " " + place[2] : "";
        if (now.equals(box)) return;
        box = now;
        own = g.host.line(now.isEmpty() ? null : draft, place, Roda.LETTERS, "Diga alguma coisa", s -> typed = s, () -> enter = true);
    }

    /* ---------------------------------------------- um quadro */

    /** Em qualquer tela: quem sai do Quintal sai da conversa, a não ser para ver o perfil de alguém. */
    void step() {
        if (g.screen != Game.Screen.YARD) { note = ""; if (g.screen != Game.Screen.PALS) leave(); }
        if (!want) return;
        long now = PalsScreen.clock();
        data.tick(now);
        for (int i = 0; i < Roda.SEATS; i++) Cena.guest(i, data.seats[i] == null ? -1 : Math.max(0, a.names.at(data.seats[i].optString("pic"))), data.bits(i, now), 0);
        if (!typed.equals(draft)) { draft = typed; typing(now); }
        if (enter) { enter = false; write(); }
    }
    void tap(float x, float y) {
        int s = g.folk.at(x, y);
        JSONObject p = s >= 0 && s < Roda.SEATS ? data.seats[s] : null;
        pick(p == null || p.optBoolean("me") ? null : p.optString("id"));
    }
    private void pick(String id) { who = id; sure = false; if (id != null) { writing = false; g.first(); } }

    void draw(float vw) {
        long now = PalsScreen.clock();
        if (now > until) said = "";
        if (!want) {
            if (!note.isEmpty()) { panel(vw); return; }
            g.folk.draw(vw);
            g.loose("Conversar", vw / 2 - 95, 272, 190, 50, true, true, this::join);
            if (!said.isEmpty()) told(said, vw, 250);
            return;
        }
        float[][] at = new float[Roda.SEATS][];
        for (int i = 0; i < Roda.SEATS; i++) if (data.seats[i] != null) { float[] b = g.folk.box(i); if (b != null && b[0] + b[2] / 2 > 12 && b[0] + b[2] / 2 < vw - 12) at[i] = b; }      // quem ainda vem de fora chega sem nome
        g.loose("Voltar", 14, 9, 100, 40, false, false, g::toMenu);
        if (data.inside && !writing) { String n = Roda.people(data.total); float w = a.width(n, 14) + 20; a.round(vw - w - 12, 12, w, 26, 6, DIM); a.text(n, vw - 12 - w / 2, 25, 14, Art.CREAM, 0, false, false); }
        names(at, vw);
        float y = writing ? 6 : 306, w = Math.min(560, vw - (writing ? 260 : 24)), x = writing ? 122 : vw / 2 - w / 2, fw = w - 84;
        balloons(at, vw, writing ? 58 : 8, now);
        if (!said.isEmpty()) told(said, vw, writing ? 72 : 286);
        place[0] = (x + 12) * g.zoom; place[1] = (y + g.lift()) * g.zoom; place[2] = (fw - 24) * g.zoom; place[3] = 46 * g.zoom; place[4] = 17 * g.zoom;
        boolean f = g.zone(x, y, fw, 46, () -> { writing = true; box = ""; });
        a.round(x - 1.5f, y - 1.5f, fw + 3, 49, 7, f || writing ? Buttons.EMBER : Art.INK); a.round(x + 1, y + 1, fw - 2, 44, 5, 0xfffff4d8);
        if (draft.isEmpty()) a.text("Diga alguma coisa", x + 12, y + 23, 17, 0x992a1510, -1, false, false);
        else if (!writing || !own) a.text(a.fit(draft, 17, fw - 24), x + 12, y + 23, 17, Art.INK, -1, false, false);
        g.loose("Falar", x + w - 76, y, 76, 46, false, false, () -> { if (draft.trim().isEmpty()) { writing = true; box = ""; } else write(); });
        if (who != null) card(vw);
    }
    private void told(String s, float vw, float y) {
        List<String> l = Speech.fold(a, s, 14.5f, vw - 60);
        float w = 0;
        for (String t : l) w = Math.max(w, a.width(t, 14.5f));
        a.round(vw / 2 - w / 2 - 10, y - l.size() * 18 + 6, w + 20, l.size() * 18 + 8, 6, DIM);
        for (int i = 0; i < l.size(); i++) a.text(l.get(i), vw / 2, y - (l.size() - 1 - i) * 18, 14.5f, Art.CREAM, 0, false, false);
    }
    private void names(float[][] at, float vw) {
        List<double[]> l = new ArrayList<>();
        List<JSONObject> who = new ArrayList<>();
        for (int i = 0; i < Roda.SEATS; i++) if (at[i] != null) { JSONObject p = data.seats[i]; who.add(p); l.add(new double[] {at[i][0] + at[i][2] / 2, at[i][1] + at[i][3], Math.min(110, a.width(name(p), 13) + 14)}); }
        double[][] put = Roda.plates(l.toArray(new double[0][]), vw, 19);
        for (int i = 0; i < put.length; i++) {
            JSONObject p = who.get(i);
            float x = (float) put[i][0], y = (float) put[i][1], w = (float) l.get(i)[2];
            boolean me = p.optBoolean("me"), f = !me && g.zone(x, y - 12, w, 40, () -> pick(p.optString("id")));
            if (!me) g.buttons.get(g.buttons.size() - 1).text = p.optString("name");
            if (f) a.round(x - 2, y - 2, w + 4, 23, 6, Buttons.EMBER);
            a.round(x, y, w, 19, 4, me ? 0xffbe2a16 : DIM);
            a.text(a.fit(name(p), 13, w - 8), x + w / 2, y + 9.5f, 13, Art.CREAM, 0, false, false);
        }
    }
    private static String name(JSONObject p) { return p.optBoolean("me") ? "Você" : p.optString("name"); }

    private void balloons(float[][] at, float vw, float ceil, long now) {
        List<Roda.Balloon> all = new ArrayList<>();
        List<List<String>> lines = new ArrayList<>();
        List<double[]> size = new ArrayList<>();
        for (Roda.Balloon b : data.balloons()) {
            if (b.seat < 0 || at[b.seat] == null) continue;
            List<String> l = b.text.isEmpty() ? new ArrayList<>() : Speech.fold(a, b.text, 14, 176);
            float w = b.text.isEmpty() ? 34 : a.width(name(data.seats[b.seat]), 12);
            for (String s : l) w = Math.max(w, a.width(s, 14));
            all.add(b); lines.add(l); size.add(new double[] {at[b.seat][0] + at[b.seat][2] / 2, at[b.seat][1], w + 20, b.text.isEmpty() ? 22 : 24 + l.size() * 16});
        }
        List<Roda.Box> put = Roda.place(size.toArray(new double[0][]), vw, ceil, 122, 56);
        for (int pass = 0; pass < 2; pass++) for (int i = put.size() - 1; i >= 0; i--) {          // os que se renderam, por baixo; o mais novo, por cima de todos
            Roda.Box b = put.get(i);
            if (b.under != (pass == 0)) continue;
            float x = (float) b.x, y = (float) b.y, w = (float) b.w, h = (float) b.h, mid = Math.max(x + 14, Math.min(x + w - 14, (float) size.get(i)[0])), tip = Math.max(y + h + 8, Math.min(y + h + 90, at[all.get(i).seat][1] - 1));
            boolean dim = b.under, thinks = lines.get(i).isEmpty();
            int ink = dim ? 0x552a1510 : Art.INK, sheet = dim ? 0x66fff3d0 : CREAM;
            if (thinks) { a.circle(mid, y + h + 6, 4.5f, ink); a.circle(mid, y + h + 6, 3, sheet); }
            else if (!dim) a.quad(mid - 8, y + h - 2, mid + 8, y + h - 2, mid + .8f, tip + 2, mid - .8f, tip + 2, ink);
            a.round(x - 1.6f, y - 1.6f, w + 3.2f, h + 3.2f, thinks ? 12.6f : 11, ink);
            a.round(x, y, w, h, thinks ? 11 : 9.4f, sheet);
            if (thinks) { for (int k = 0; k < 3; k++) { double u = g.calm() ? .5 : Math.max(0, Math.sin(now / 190.0 - k * 1.05)); a.circle(x + w / 2 + (k - 1) * 11, y + h / 2, 3.3f, Art.alpha(0x2a1510, (float) (.28 + .72 * u))); } continue; }
            if (!dim) a.quad(mid - 6, y + h - 2, mid + 6, y + h - 2, mid + .1f, tip - 2, mid - .1f, tip - 2, sheet);
            a.text(name(data.seats[all.get(i).seat]), x + 10, y + 11, 12, dim ? 0x77a32a16 : Art.RED, -1, false, false);
            for (int k = 0; k < lines.get(i).size(); k++) a.text(lines.get(i).get(k), x + 10, y + 27 + k * 16, 14, dim ? 0x772a1510 : Art.INK, -1, false, false);
        }
    }

    /* ---------------------------------------------- janelas */

    private void panel(float vw) {
        g.only();
        List<String> l = Speech.fold(a, note, 16, 440);
        float w = 490, h = 118 + l.size() * 21, y = g.card(w, h, "Conversa no Quintal"), x = vw / 2 - 220;
        for (int i = 0; i < l.size(); i++) a.text(l.get(i), vw / 2, y + 60 + i * 21, 16, Art.INK, 0, false, false);
        g.button(yes, x + 142, y + h - 62, 298, 48, true, true, go);
        g.button("Agora não", x, y + h - 60, 130, 44, false, false, () -> note = "");
    }
    private void card(float vw) {
        int s = data.seat(who);
        if (s < 0) { who = null; return; }
        JSONObject p = data.seats[s];
        g.only();
        float w = 440, h = 176, y = g.card(w, h, p.optString("name"), w - 120), x = vw / 2 - 196;
        String[] l = {"No perfil dá para chamar para um desafio, pedir", "amizade ou bloquear. Denunciar também bloqueia na hora."};
        for (int i = 0; i < 2; i++) a.text(l[i], vw / 2, y + 66 + i * 20, 15, Art.INK, 0, false, false);
        g.button("Ver perfil", x, y + h - 62, 190, 46, true, false, () -> { String id = who; who = null; g.pals.see(id); });
        g.button(sure ? "Tem certeza?" : "Denunciar", x + 202, y + h - 62, 190, 46, sure, false, () -> { if (!sure) { sure = true; return; } wan.send(Online.msg("yard-report", "id", who)); });
        g.close(vw / 2 + w / 2 - 12, y + 6, () -> who = null);
    }
}
