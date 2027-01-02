package br.guitarrero;

import java.util.ArrayList;
import java.util.List;

/** Registros de erro (#283), em Opções > Aparelho > Sobre, e no convite que aparece depois de uma queda: o que aconteceu, e Copiar. Só no Android. */
final class FallScreen {
    private final Game g;
    private final Art a;
    private Game.Screen from = Game.Screen.ABOUT;
    private int page;
    private String said = "";
    FallScreen(Game g, Art a) { this.g = g; this.a = a; }

    void open() { from = g.screen; page = 0; said = ""; g.go(Game.Screen.FALLS); }
    void back() { g.go(from); }

    void draw(float vw) {
        final List<Falls.Fall> all = g.host.falls().pages();
        boolean up = g.upright();
        float w = up ? 400 : Math.min(700, vw - 24), h = up ? 560 : 340, x = (vw - w) / 2, y = (Art.H - h) / 2, in = w - 36, l = x + 18;
        a.paper(x, y, w, h);
        a.text("Registros de erro", l, y + 30, 25, Art.RED, -1, true, false);
        g.close(x + w - 6, y + 6, this::back);
        float foot = y + h - 56, two = (Math.min(in, 420) - 8) / 2;
        if (all.isEmpty()) {
            lines("Nenhum erro registrado. Se o jogo fechar sozinho, o motivo aparece aqui para você copiar. As últimas partidas com gestos também.", l, y + 74, in, 16, 9);
            return;
        }
        page = Math.min(page, all.size() - 1);
        Falls.Fall f = all.get(page);
        a.text(f.kind, l, y + 68, 20, Art.INK, -1, false, false);
        String about = Falls.when(f.at) + ", versão " + f.version + (f.times > 1 ? ", " + f.times + " vezes" : "");
        a.text(a.fit(about, 14, in), l, y + 90, 14, 0xcc2a1510, -1, false, false);
        int rows = (int) ((foot - 12 - y - 112) / 15);
        List<String> t = new ArrayList<>();
        for (String s : f.text.split("\n")) t.add(s);
        for (int i = 0; i < Math.min(rows, t.size()); i++) a.text(a.fit(i == rows - 1 && t.size() > rows ? "..." : t.get(i), 12.5f, in), l, y + 114 + i * 15, 12.5f, Art.INK, -1, false, false);
        g.button("Copiar tudo", l, foot, two, 42, true, true, () -> { g.host.copy(g.host.falls().copy(g.host.device())); said = "Copiado. Agora é só colar na conversa."; g.clicks.say("certo"); });
        g.button("Limpar", l + two + 8, foot, up ? in - two - 8 - (all.size() > 1 ? 128 : 0) : two, 42, false, false, () -> { g.host.falls().clear(); said = ""; page = 0; });
        if (all.size() > 1) {
            float rx = l + in;
            g.button("<", rx - 120, foot, 42, 42, false, false, () -> page = Math.max(0, page - 1));
            a.text(page + 1 + "/" + all.size(), rx - 60, foot + 21, 13, Art.INK, 0, false, false);
            g.button(">", rx - 42, foot, 42, 42, false, false, () -> page = Math.min(all.size() - 1, page + 1));
        }
        if (!said.isEmpty()) a.text(said, l + in, y + 68, 14, Art.RED, 1, false, false);
    }
    private void lines(String t, float x, float y, float w, float size, int max) { List<String> l = Intro.lines(a, t, size, w); for (int i = 0; i < Math.min(max, l.size()); i++) a.text(l.get(i), x, y + i * size * 1.35f, size, Art.INK, -1, false, false); }
}
