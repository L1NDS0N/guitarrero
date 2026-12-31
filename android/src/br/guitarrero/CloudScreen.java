package br.guitarrero;

/** Tela "Meu progresso": liga e desliga a conta sem senha (Cloud). Igual a web/js/vault.js. */
final class CloudScreen {
    private final Game g;
    private final Art a;
    private final Cloud cloud;
    private volatile String value = "", about = "";         // o código ou a chave na tela; some ao sair dela
    private volatile long until;                            // quando o código vence; 0: é a chave
    private String sure = "";                               // o que não tem volta pede dois toques
    CloudScreen(Game g, Art a, Cloud cloud) { this.g = g; this.a = a; this.cloud = cloud; }

    private Game.Screen from;
    void open(Game.Screen from) { this.from = from; cloud.notice = ""; sure = ""; hide(); g.go(Game.Screen.CLOUD); }
    void back() { if (sure.equals("apagar")) sure = ""; else if (!value.isEmpty()) hide(); else { sure = ""; g.go(from); } }
    private void hide() { value = about = ""; until = 0; }

    static String ago(long ms) {
        return ms < 90000 ? "agora há pouco" : ms < 5400000 ? "há " + Math.round(ms / 60000.0) + " minutos" : ms < 129600000 ? "há " + Math.round(ms / 3600000.0) + " horas" : "há " + Math.round(ms / 86400000.0) + " dias";
    }
    private float text(String s, float x, float y, float size, int ink) {
        for (String l : a.wrap(s, size, 520)) { a.text(l, x, y, size, ink, -1, false, false); y += size * 1.3f; }
        return y;
    }
    /** Apagar não tem volta: pergunta de papel, com as respostas nos botões. */
    private void ask(float vw) {
        float w = Math.min(480, vw - 12), x = vw / 2 - w / 2 + 20, in = w - 40, half = (in - 8) / 2, y = g.card(w, 230, "Apagar a conta?");
        g.asking();
        g.redo.text("Some da internet o que estava guardado: nome, rosto, recordes e conquistas. Os seus outros aparelhos se desligam dela. O que está neste aparelho fica. Não dá para desfazer.", x, y + 70, in, 15.5f, Art.INK);
        g.button("Deixar como está", x, y + 170, half, 44, false, false, this::back);
        g.button("Apagar conta", x + half + 8, y + 170, half, 44, true, true, () -> { sure = ""; cloud.erase(); });
    }
    void draw(float vw) {
        if (sure.equals("apagar")) { if (cloud.on() && !cloud.asking) { ask(vw); return; } sure = ""; }
        float x = vw / 2 - 270, y = g.card(572, 336, "Meu progresso"), foot = y + 288;
        boolean wait = cloud.asking;
        if (until != 0 && until < System.currentTimeMillis()) hide();
        if (!cloud.on()) {
            hide();
            text("Seu nome, rosto, recordes, conquistas e ajustes ficam guardados na internet, para continuar em outro aparelho. Sem senha e sem e-mail. As suas músicas não saem daqui.", x, y + 60, 15, Art.INK);
            if (!wait) {
                g.button("Guardar meu progresso", x, y + 124, 266, 44, true, true, () -> { g.baptize(); cloud.create(); });
                g.button("Já guardo em outro aparelho", x + 274, y + 124, 266, 44, false, false, () -> g.host.ask("O código do outro aparelho, ou a chave de recuperação", "", 40, s -> { if (!s.trim().isEmpty()) cloud.join(s.trim()); }));
            }
            text("Seu nome aparece no ranking. Depois de 400 dias sem uso, a conta é apagada.", x, y + 190, 13, 0xcc2a1510);
            text(cloud.notice, x, y + 222, 15, Art.RED);
        } else if (!value.isEmpty()) {
            a.rect(x, y + 56, 540, 66, 0x222a1510);
            a.text(value, vw / 2, y + 89, until == 0 ? 27 : 42, Art.INK, 0, false, false);
            long s = Math.max(0, (until - System.currentTimeMillis() + 999) / 1000);
            text(until == 0 ? about : about + " Vale por " + s / 60 + ":" + (s % 60 < 10 ? "0" : "") + s % 60 + " e serve uma vez. Não mostre a ninguém: quem o usar entra na sua conta.", x, y + 148, 15, Art.INK);
            if (until == 0) g.button("Copiar", x, foot, 130, 36, false, false, () -> g.host.copy(value));
            g.close(x + 542, y + 6, this::back);
            return;
        } else {
            int n = cloud.devices;
            text((!cloud.said.isEmpty() ? cloud.said : cloud.dirty() ? "Falta guardar o que você fez agora." : "Guardado " + ago(System.currentTimeMillis() - cloud.at()) + ".")
                + (n == 0 ? "" : n == 1 ? " Só este aparelho usa a conta." : " " + n + " aparelhos usam a conta."), x, y + 60, 15, Art.INK);
            if (!wait) {
                g.button("Ligar outro aparelho", x, y + 84, 266, 40, false, false, () -> cloud.code(r -> { about = "No outro aparelho: Opções, Aparelho, Guardar meu progresso, e digite este código."; until = System.currentTimeMillis() + r.getLong("ms"); value = r.getString("code"); }));
                g.button("Chave de recuperação", x + 274, y + 84, 266, 40, false, false, () -> cloud.rescue(r -> { about = "Copie e guarde num lugar seu: ela abre a conta se você perder este aparelho. Quem tiver esta chave entra na conta. Ela só aparece agora, e pedir outra cancela esta."; until = 0; value = r.getString("key"); }));
                twice("sair", "Desligar este aparelho", "Desligar mesmo?", x, y + 130, cloud::leave);
                if (n > 1 || cloud.rescued) twice("outros", "Desligar os outros", "Desligar mesmo?", x + 274, y + 130, cloud::alone);
                g.button("Apagar conta", x, y + 176, 266, 40, false, false, () -> { sure = "apagar"; g.first(); });
            }
            text(cloud.notice, x, y + 236, 15, Art.RED);
        }
        g.close(x + 542, y + 6, this::back);
    }
    private void twice(String id, String name, String ask, float x, float y, Runnable go) {
        boolean now = sure.equals(id);
        g.button(now ? ask : name, x, y, 266, 40, now, false, () -> { if (now) { sure = ""; go.run(); } else sure = id; });
    }
}
