package br.guitarrero;

/** Tela "Configurar controle": ensina as cores de uma guitarrinha ou de um instrumento MIDI, e deixa experimentar. */
final class PadScreen {
    private static final String[] NAME = {"verde", "vermelho", "amarelo", "azul", "laranja", "roxo", "Star Power", "Start"};
    private final Game g;
    private final Art a;
    private final boolean hasMidi;
    PadScreen(Game g, Art a, boolean hasMidi) { this.g = g; this.a = a; this.hasMidi = hasMidi; }

    void back() {
        if (g.pads.learning() || g.midi.learning()) { stop(); g.go(Game.Screen.PADS); }
        else g.go(Game.Screen.OPTIONS);
    }
    private void stop() { g.pads.cancel(); g.midi.cancel(); }

    void draw(float vw) {
        boolean keys = g.pads.learning(), notes = g.midi.learning();
        if (keys || notes) { ask(vw, notes); return; }
        float x = vw / 2 - 270, y = g.card(572, 336, "Configurar controle");
        Pads.Pad p = g.pads.last;
        block(x, y + 50, "Guitarra ou controle", p == null ? "Ligue e aperte qualquer botão dele." : p.name,
            p == null ? "" : p.own ? "Com as cores que você ensinou" : p.map != null ? "Guitarra conhecida: já vem pronta" : "Controle comum: L2, L1, R1, R2, X e Quadrado",
            p == null ? null : () -> { g.pads.learn(p); g.go(Game.Screen.PADS); }, p == null || !p.own ? null : () -> g.pads.forget(p));
        if (hasMidi) {
            java.util.List<Midi.Port> all = g.midi.ports();
            Midi.Port m = all.isEmpty() ? null : all.get(all.size() - 1);       // o que chegou por último
            block(x, y + 130, "Teclado ou bateria MIDI, no USB", m == null ? g.midi.error.isEmpty() ? "Nenhum ligado." : g.midi.error : m.name,
                m == null ? "" : m.own() ? "Com as notas que você ensinou" : "Dó, Ré, Mi, Fá, Sol e Lá da oitava do meio",
                m == null ? null : () -> { g.midi.learn(m); g.go(Game.Screen.PADS); }, m == null || !m.own() ? null : () -> g.midi.forget(m));
        } else a.text("Este aparelho não aceita instrumento MIDI.", x, y + 146, 13, 0xcc2a1510, -1, false, false);
        a.text(p != null && p.map != null || !g.midi.ports().isEmpty() ? "Experimente as cores:" : "Depois de ensinar, experimente as cores aqui:", vw / 2, y + 214, 14, Art.INK, 0, false, false);
        for (int c = 0; c < 6; c++) pin(c, vw / 2 - 150 + c * 60, y + 250, 42, g.pressed(c), true);
        g.button("Pronto", vw / 2 - 80, y + 288, 160, 36, true, true, () -> g.go(Game.Screen.OPTIONS));
    }
    private void block(float x, float y, String title, String name, String state, Runnable teach, Runnable forget) {
        a.text(title, x, y + 9, 15, Art.RED, -1, true, false);
        a.text(a.fit(name, 17, 300), x, y + 32, 17, Art.INK, -1, false, false);
        a.text(a.fit(state, 13, 300), x, y + 53, 13, 0xcc2a1510, -1, false, false);
        if (forget != null) g.button("De fábrica", x + 312, y + 20, 102, 38, false, false, forget);
        if (teach != null) g.button("Ensinar", x + 424, y + 20, 116, 38, false, false, teach);
    }
    private void ask(float vw, boolean notes) {
        int now = notes ? g.midi.asked() : g.pads.asked();
        boolean skip = notes ? g.midi.canSkip() : g.pads.canSkip();
        String said = notes ? g.midi.said() : g.pads.said();
        float y = g.card(572, 336, "Configurar controle"), x = vw / 2 - 270;
        if (now >= 0) {
            a.text(notes ? "Toque a nota ou a peça do " + NAME[now] : now == Pads.STAR ? "Incline a guitarra ou aperte o botão do Star Power" : "Aperte o " + NAME[now], vw / 2, y + 72, 21, Art.INK, 0, true, false);
            if (now < 6) pin(now, vw / 2, y + 132, 84, true, true);
            else if (now == Pads.START) a.spr("ARROW_R", vw / 2 - 44, y + 110, 88, 44);
            else {                                          // a garrafa cheia, como na partida
                a.glow(vw / 2, y + 134, 50, 0x3c96ff, 0.5f);
                a.spr("BOTTLE", vw / 2 - 11, y + 92, 22, 75);
                a.rect(vw / 2 - 7, y + 119, 14, 44, 0xd95abeff);
                a.light("GLASS", vw / 2 - 11, y + 92, 22, 75);
            }
        }
        String help = !said.isEmpty() ? said : !skip ? notes ? "Uma de cada vez, na ordem pedida." : "Um de cada vez. A palheta não precisa." : notes ? "Não tem mais nenhuma? Pule." : "Não tem? Pule, ou bata a palheta.";
        a.text(help, vw / 2, y + 196, 15, said.isEmpty() ? 0xcc2a1510 : Art.RED, 0, false, false);
        int n = notes ? 6 : Pads.STEPS;
        for (int i = 0; i < n; i++) {
            int what = notes ? i : Pads.ORDER[i];
            float px = vw / 2 + (i - (n - 1) / 2f) * 62;
            boolean ok = notes ? g.midi.taught(what) : g.pads.taught(what);
            if (what < 6) pin(what, px, y + 236, 36, ok, ok);
            else a.text(what == Pads.STAR ? "Star" : "Start", px, y + 236, 15, ok ? Art.RED : 0x662a1510, 0, false, false);
            if (what == now) a.rect(px - 20, y + 258, 40, 3, Art.RED);
        }
        g.button("Cancelar", x, y + 288, 130, 36, false, false, () -> { stop(); g.go(Game.Screen.PADS); });
        if (skip) g.button("Pular", x + 410, y + 288, 130, 36, false, false, () -> { if (notes) g.midi.skip(); else g.pads.skip(); });
    }
    private void pin(int c, float x, float y, float r, boolean on, boolean solid) {
        a.spr((on ? "PAD_ON" : "PAD") + c, x - r / 2 * 1.12f, y - r / 2 * 1.2f, r * 1.12f, r * 1.12f, solid ? 255 : 110);
        if (on && solid) a.glow(x, y, r * 0.7f, Board.COLOR[c], 0.4f);
    }
}
