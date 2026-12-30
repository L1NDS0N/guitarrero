package br.guitarrero;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Tela Opções: os assuntos à esquerda, os ajustes do assunto no meio e, à direita, o que é o escolhido. Igual a web/js/options.js, conferido por tests/options_test.mjs.
 *  O que liga e desliga está em Game.OPTIONS; ajuste novo que não estiver num assunto daqui aparece em Tela. */
final class OptionsScreen {
    private static final String[][] SUBJECTS = {            // nome e ajustes, na ordem da tela; assunto sem nada para mostrar some
        {"Jogo", "split", "slide", "tie", "moon", "arrow", "pins", "sample", "rever"},
        {"Tela", "bar", "lyrics", "chords", "tint", "strings", "calm", "up"},
        {"Som", "theme", "cry", "clicks", "buzz", "hum", "wide", "pedals"},
        {"Salas e voz", "rival", "vroom", "tuner", "take", "memes", "memeOut"},
        {"Controle", "botoes", "pads", "moves", "gest", "shake", "lean", "hand", "eye", "skins"},
        {"Aparelho", "graficos", "place", "cam", "silent", "cloud", "space", "bells", "rom", "about"}};
    private static final String[][] OTHERS = {              // chave, nome, legenda: os que abrem uma tela ou têm mais de dois valores
        {"arrow", "Notas com seta", "Algumas notas pedem para arrastar o dedo para onde a seta aponta. Escolha em quais dificuldades."},
        {"rever", "Rever a apresentação", "As boas-vindas e o treino, desde o começo. Nada do que você já tem se perde."},
        {"place", "Cenário", "O quintal de casa, com a fogueira e as lendas, ou a feira na praça, com barracas e lampiões."},
        {"theme", "Música do menu", "A viola e o violão que tocam no menu. Na partida eles se calam."},
        {"clicks", "Sons do menu", "Um toque de corda ao passar, abrir, voltar e trocar um ajuste. Na partida, nenhum."},
        {"cam", "Câmera do quintal", "Automática chega perto nos solos e antes do refrão. Com Menos movimento, fica parada."},
        {"tuner", "Afinar a voz (teste)", "Mostra a nota da sua voz e mede o atraso do microfone. Nada é gravado."},
        {"pedals", "Pedaleira", "Os pedais que mudam o som das suas notas longas. Monte, ouça e troque a ordem."},
        {"skins", "Meus botões", "Os bichos e os estilos dos botões da esteira. Você ganha as peças jogando."},
        {"botoes", "Botões na tela", "Fliperama, lado a lado ou livre, com cada botão onde você quiser. Com a tela deitada."},
        {"pads", "Configurar controle", "Ensine as cores da sua guitarrinha ou do seu instrumento MIDI, e experimente."},
        {"shake", "Sacudir quebra a garrafa", "Garrafa cheia? Um tranco no aparelho solta o fogo azul. Inclinar ondula a nota longa."},
        {"lean", "Inclinar ondula a nota", "O quanto o celular inclina até a nota longa ondular. Solta: um tantinho já basta. Firme: bastante."},
        {"rival", "Tela da outra pessoa", "A esteira de quem toca com você: pequena no canto, do lado da sua, ou nenhuma."},
        {"hand", "Tocar com gestos", "Na frente da câmera, sem encostar na tela: com a pinça dos dedos ou com letras de Libras."},
        {"eye", "Câmera dos gestos", "Fps, resolução e tamanho da câmera, e a velocidade da leitura medida neste aparelho."},
        {"graficos", "Gráficos", "O quanto o jogo capricha no desenho. Mais leve, ele corre melhor em celular fraco."},
        {"cloud", "Guardar meu progresso", "Recordes, conquistas e ajustes na internet, para continuar em outro aparelho. Sem senha."},
        {"bells", "Avisos", "O que o jogo avisa com ele fechado, e a que horas. No máximo um por dia."},
        {"rom", "Baixar para PS1 e Android", "O jogo para o seu celular, e o disco para o PlayStation 1 ou o emulador."},
        {"about", "Sobre e atualização", "A versão que você tem, se há uma nova, e de quem é o jogo."},
        {"space", "Espaço e limpeza", "Quanto cada coisa ocupa neste aparelho, e como apagar o que você não quer mais."}};
    private static final String NOW = "Vale na hora, até no meio da música, pela pausa.", LATER = "Vale a partir da próxima partida.";
    private static final List<String> LATE = Arrays.asList("gest", "split", "slide", "tie", "moon", "arrow"), QUIET = Arrays.asList("theme", "clicks", "rival", "vroom", "take", "memes", "memeOut", "hand");      // quando vale: os de LATE, na partida seguinte; os de QUIET não dizem nada
    // Um pedaço da tela de verdade, para os que ganham com isso, na ordem da folha opcoes.webp (tools/opcoes_art.py)
    static final List<String> PICTURES = Arrays.asList("split", "arrow", "rever", "bar", "lyrics", "chords", "tint", "strings", "calm", "buzz", "hum", "silent", "wide", "pads", "shake");
    private static final int RAIL = 0, LIST = 1, BIG = 2;   // onde está o controle: os assuntos, a lista ou o botão grande

    private static final class Item { String key, name, help, now, verb = "Abrir"; boolean on, flips; Runnable go; }

    private final Game g;
    private final Art a;
    private String subject = SUBJECTS[0][0];
    private final Map<String, String> chosen = new HashMap<>();       // o escolhido de cada assunto
    private int place;
    private boolean exit;                                   // o controle está em Voltar
    OptionsScreen(Game g, Art a) { this.g = g; this.a = a; }

    void open() { place = RAIL; exit = false; }

    private Item item(String key) {
        Item o = new Item();
        o.key = key;
        for (int i = 0; i < Game.OPTIONS.length; i++) if (Game.OPTIONS[i][0].equals(key)) {
            final int k = i;
            o.name = Game.OPTIONS[i][1]; o.help = Game.OPTIONS[i][2]; o.flips = true; o.on = g.opt(i); o.now = o.on ? "Ligado" : "Desligado"; o.verb = o.on ? "Desligar" : "Ligar"; o.go = () -> g.flip(k);
            return o;
        }
        for (String[] s : OTHERS) if (s[0].equals(key)) { o.name = s[1]; o.help = s[2]; }
        switch (key) {
            case "rever": o.go = g::welcome; break;
            case "arrow": o.flips = true; o.now = Game.HEADS[g.heads()]; o.on = g.heads() > 0; o.verb = "Trocar"; o.go = g::nextHeads; break;
            case "tuner": o.go = () -> g.tuner.open(Game.Screen.OPTIONS); break;
            case "pedals": o.go = g.rack::open; break;
            case "skins": o.go = g.skins::open; break;
            case "botoes": o.on = true; o.now = Arrange.NAMES[g.board.kind]; o.go = g.arrange::open; if (g.onPins()) o.help = Arrange.HIDDEN; break;
            case "pads": o.go = () -> g.go(Game.Screen.PADS); break;
            case "shake": o.flips = true; o.now = Game.SHAKE[g.tilt.sense]; o.on = g.tilt.sense > 0; o.verb = "Trocar"; o.go = g::shake; break;
            case "lean": o.flips = o.on = true; o.now = Game.SLACK[g.tilt.lithe]; o.verb = "Trocar"; o.go = g::ease; break;
            case "theme": o.flips = true; o.now = Game.LOUD[g.theme]; o.on = g.theme > 0; o.verb = "Trocar"; o.go = g::nextTheme; break;
            case "clicks": o.flips = true; o.now = Clicks.LEVELS[g.clicks.level]; o.on = g.clicks.level > 0; o.verb = "Trocar"; o.go = g::nextClicks; break;
            case "place": o.flips = true; o.now = Yard.PLACES[g.yard.place] + (g.yard.waiting() ? ", baixando" : ""); o.on = true; o.verb = "Trocar"; o.go = g::nextPlace; break;
            case "cam": o.flips = true; o.now = Lens.CAMS[g.cam]; o.on = g.cam > 0; o.verb = "Trocar"; o.go = g::nextCam; break;
            case "rival": o.flips = true; o.now = Rival.NAMES[g.view()]; o.on = g.view() != Rival.OFF; o.verb = "Trocar"; o.go = g::nextView; break;
            case "graficos": o.flips = o.on = true; o.now = g.graphics() < 0 ? "Automático" : Game.GRAPHICS[g.graphics()][0]; o.verb = "Trocar"; o.go = g::nextGraphics;
                o.help = g.graphics() < 0 ? "O jogo escolhe conforme o aparelho. Agora: " + Game.GRAPHICS[g.host.detail()][0] + "." : Game.GRAPHICS[g.graphics()][1] + "."; break;
            case "about": o.go = g::aboutFromPanel; break;
            case "bells": o.go = g.bells::open; break;
            case "hand": o.on = g.hand.on; o.now = !o.on ? "Desligado" : g.hand.signs ? "Libras" : "Pinça"; o.go = g::aimHand; break;
            case "eye": o.go = g.eye::open; break;
            case "cloud": if (g.cloud != null && g.cloud.on()) o.name = "Meu progresso"; o.go = g::toCloud; break;
            default: o.go = g.space::open;
        }
        if ("Trocar".equals(o.verb)) { final Runnable go = o.go; o.go = () -> { go.run(); g.clicks.say("muda"); }; }
        return o;
    }
    /** Na pausa, o que não pode abrir no meio da partida não aparece. */
    private boolean ready(String k) {
        switch (k) {
            case "rival": case "vroom": case "take": case "memes": case "memeOut": return g.rooms();
            case "moves": return g.stickInUse();
            case "botoes": return !g.upright() && !g.stickInUse();       // em pé se toca nos próprios pinos; com o manche, o lugar é das Manobras
            case "rom": return false;                       // só na web
            case "lean": return g.tilt.sense != Tilt.OFF;
            case "rever": case "space": case "bells": case "pedals": case "skins": case "about": case "theme": return g.fromMenu();
            case "tuner": return g.fromMenu() && g.tuner != null;
            case "hand": return g.fromMenu() && g.hand.able;
            case "eye": return g.hand.able;                 // também na pausa: é na música que se vê o que serve
            case "cloud": return g.fromMenu() && g.cloud != null;
            default: return true;
        }
    }
    private List<String> shown(String[] s) {
        List<String> l = new ArrayList<>();
        for (int i = 1; i < s.length; i++) if (ready(s[i])) l.add(s[i]);
        if (s[0].equals("Tela")) for (String[] o : Game.OPTIONS) { boolean known = false; for (String[] x : SUBJECTS) known |= Arrays.asList(x).contains(o[0]); if (!known) l.add(o[0]); }
        return l;
    }
    private List<String[]> subjects() { List<String[]> l = new ArrayList<>(); for (String[] s : SUBJECTS) if (!shown(s).isEmpty()) l.add(s); return l; }
    private int at(List<String[]> all) { for (int i = 0; i < all.size(); i++) if (all.get(i)[0].equals(subject)) return i; subject = all.get(0)[0]; return 0; }
    private int pick(List<String> list) { return Math.max(0, list.indexOf(chosen.get(subject))); }

    // As medidas vão de 640 a 800 de largura; em tela mais larga, a folha fica no meio
    private float x0, k, rail, railW, list, listW, listY, info, infoW, pitch;
    static final float UP_H = 712;                          // em pé, uma coisa embaixo da outra: Voltar, os assuntos em duas fileiras, a lista e a legenda
    private boolean tall;
    private void measure(float vw, int rows) {
        tall = g.upright();
        listY = tall ? -20 : 8;
        pitch = Math.min(43.5f, 270f / rows);
        if (tall) { x0 = vw / 2 - 180; k = 0; rail = x0; railW = 115; list = info = x0; listW = infoW = 360; return; }
        float w = Math.min(vw, 800);
        x0 = (vw - w) / 2; k = Math.max(0, (w - 640) / 160);
        rail = x0 + 6 + 8 * k; railW = 94 + 8 * k; list = x0 + 126 + 24 * k; listW = 270 + 70 * k; info = x0 + 400 + 100 * k; infoW = 234 + 52 * k;
        // shortcut: até 8 ajustes por assunto; com mais, a linha fica baixa para o dedo e é hora de rolar ou dividir
    }

    void draw(float vw) {
        List<String[]> all = subjects();
        int now = at(all);
        List<String> keys = shown(all.get(now));
        int sel = pick(keys);
        measure(vw, keys.size());
        boolean pad = g.padInUse();
        g.focus = !pad ? -1 : place == RAIL ? exit ? 0 : now + 1 : -1;
        a.rect(0, -g.lift(), vw, 360 + 2 * g.lift(), 0x66000000);
        float top = tall ? -174 : 7;
        g.loose("Voltar", rail, top, railW, 40, false, false, g::leaveOptions);
        for (int i = 0; i < all.size(); i++) { final String s = all.get(i)[0]; g.plate(s, railX(i), railY(i), railW, 43, i == now, () -> { subject = s; place = RAIL; exit = false; }); g.buttons.get(g.buttons.size() - 1).kind = "muda"; }

        a.frame(list, listY, listW, 344);
        float x = list + 12, w = listW - 24, tx = x + 6 + a.width("Opções", 17);
        a.text("Opções", x + 6, listY + 34, 17, 0xcc2a1510, -1, false, false);
        chevron(tx + 14, listY + 34, 1, 0xffa32a16);
        a.text(subject, tx + 28, listY + 34, 25, Art.RED, -1, true, false);
        a.rect(x, listY + 52, w, 1.5f, 0xff1a100e);
        for (int i = 0; i < keys.size(); i++) row(item(keys.get(i)), x, listY + 58 + i * pitch, w, i == sel, pad && place == LIST);
        if (tall) below(item(keys.get(sel)), pad && place == BIG); else legend(item(keys.get(sel)), pad && place == BIG);
        if (!g.tips.showing().isEmpty()) g.focus = 0;       // a dica vem na frente, e o controle responde a ela
    }
    private float railX(int i) { return tall ? rail + i % 3 * 122.5f : rail; }
    private float railY(int i) { return tall ? -126 + i / 3 * 49 : 62 + i * 48.5f; }
    /** No nome, o toque mostra a legenda; no valor, já muda. Quem abre uma tela abre em qualquer ponto da linha. */
    private void row(Item o, float x, float y, float w, boolean cur, boolean focus) {
        final String key = o.key, s = subject;
        Runnable show = () -> { chosen.put(s, key); place = RAIL; }, go = () -> { show.run(); o.go.run(); };
        float vw = o.now == null ? 76 : Math.max(76, Math.min(112, a.width(o.now, 15) + 10));       // o valor comprido alarga a placa
        g.spot(x + w - vw - 14, y, vw + 14, pitch, go);
        g.spot(x, y, w - vw - 14, pitch, o.flips ? show : go);
        float h = Math.min(38, pitch - 2), top = y + (pitch - h) / 2, mid = y + pitch / 2, room = w - (o.now == null ? 34 : vw + 20);
        if (cur) { a.spr("BAR", x - 3, top - 1, w + 6, h + 2); a.spr("ARROW_R", x - 40 + (focus ? (float) Math.sin(g.clock() / 160.0) * 2 : 0), mid - 11, 44, 22); }
        a.text(o.name, x + 6, mid, Math.min(20, 20 * room / a.width(o.name, 20)), cur ? Art.CREAM : Art.INK, -1, false, cur);
        if (o.now == null) { chevron(x + w - 14, mid, 1, cur ? Art.CREAM : 0xffa32a16); return; }
        float bh = Math.min(26, h - 6);
        if (cur) a.rect(x + w - vw - 7.5f, mid - bh / 2 - 1.5f, vw + 3, bh + 3, focus ? 0xffff9a3c : Art.CREAM);
        a.rect(x + w - vw - 6, mid - bh / 2, vw, bh, o.on ? Art.RED : cur ? 0xff8d7a5c : 0x442a1510);
        a.text(o.now, x + w - 6 - vw / 2, mid, Math.min(15, 15 * (vw - 6) / a.width(o.now, 15)), o.on ? Art.CREAM : Art.INK, 0, false, false);
    }
    private void legend(Item o, boolean focus) {
        a.frame(info, 8, infoW, 344);
        float x = info + 20, w = infoW - 40, y = 44;
        String[] t = a.wrap(o.name, 24, w);
        float size = a.shrink(t, t.length > 1 ? 21 : 24, w);
        for (String s : t) { a.text(s, x, y, size, Art.RED, -1, true, false); y += 22; }
        y += 6;
        for (String s : Intro.lines(a, o.help, 15.5f, w + 4)) { a.text(s, x, y, 15.5f, Art.INK, -1, false, false); y += 19; }
        int at = PICTURES.indexOf(o.key);
        float ph = w * 84 / 238;
        if (at >= 0 && a.pictures != null) { a.rect(x - 3, 231 - ph, w + 6, ph + 6, 0xff2a1510); a.picture(at, PICTURES.size(), x, 234 - ph, w, ph); }
        float bw = 100 + 12 * k, bx = info + infoW - 18 - bw;
        if (o.now != null) { a.text("Agora", x, 254, 14, 0xff96221a, -1, false, false); a.text(o.now, x, 274, Math.min(20, 20 * (bx - x - 8) / a.width(o.now, 20)), Art.INK, -1, false, false); }
        g.verb(o.verb, bx, 246, bw, focus);
        g.spot(bx, 244, bw, 48, () -> { place = RAIL; o.go.run(); });
        String when = when(o);
        if (when.isEmpty()) return;
        a.rect(x - 4, 300, w + 8, 1.5f, 0x662a1510);
        y = 311;
        for (String s : Intro.lines(a, when, 13, w + 4)) { a.text(s, x, y, 13, 0xcc2a1510, -1, false, false); y += 14; }
    }
    /** A legenda em pé, embaixo da lista. */
    private void below(Item o, boolean focus) {
        float top = 332, x = info + 20, w = infoW - 40, y = top + 34;
        a.frame(info, top, infoW, 200);
        a.text(o.name, x, y, Math.min(22, 22 * w / a.width(o.name, 22)), Art.RED, -1, true, false);
        y += 23;
        for (String s : Intro.lines(a, o.help, 15, w + 4)) { a.text(s, x, y, 15, Art.INK, -1, false, false); y += 18; }
        int at = PICTURES.indexOf(o.key);
        boolean pic = at >= 0 && a.pictures != null;
        if (pic) { a.rect(x - 2, top + 115, 124, 46, 0xff2a1510); a.picture(at, PICTURES.size(), x, top + 117, 120, 42); }
        float bw = 104, bx = info + infoW - 18 - bw, by = top + 117, tx = x + (pic ? 132 : 0);
        if (o.now != null) { a.text("Agora", tx, top + 126, 13, 0xff96221a, -1, false, false); a.text(o.now, tx, top + 145, Math.min(18, 18 * (bx - tx - 8) / a.width(o.now, 18)), Art.INK, -1, false, false); }
        g.verb(o.verb, bx, by, bw, focus);
        g.spot(bx, by - 3, bw, 48, () -> { place = RAIL; o.go.run(); });
        a.text(when(o), x, top + 173, 13, 0xcc2a1510, -1, false, false);
    }
    private static String when(Item o) { return LATE.contains(o.key) ? LATER : QUIET.contains(o.key) || o.now == null ? "" : NOW; }
    private void chevron(float x, float y, int way, int color) { a.line(x - 4 * way, y - 7, x + 4 * way, y, 3, color); a.line(x + 4 * way, y, x - 4 * way, y + 7, 3, color); }

    /** Setas e direcional: os assuntos, a lista e o botão grande, da esquerda para a direita. true: a tecla já valeu aqui. */
    boolean key(Game.Key key) {
        if (key == Game.Key.BACK || !g.tips.showing().isEmpty()) return false;
        List<String[]> all = subjects();
        int now = at(all), dy = key == Game.Key.DOWN ? 1 : key == Game.Key.UP ? -1 : 0, dx = key == Game.Key.RIGHT ? 1 : key == Game.Key.LEFT ? -1 : 0;
        List<String> keys = shown(all.get(now));
        int sel = pick(keys);
        boolean ok = key == Game.Key.OK || key == Game.Key.START;
        if (place == RAIL) {
            if (dy != 0) { int to = Math.max(0, Math.min(all.size(), (exit ? 0 : now + 1) + dy)); exit = to == 0; if (!exit) subject = all.get(to - 1)[0]; }
            else if (ok && exit) g.leaveOptions();
            else if (ok || dx > 0) { place = LIST; exit = false; }
        } else if (ok) item(keys.get(sel)).go.run();
        else if (place == BIG) { if (dx <= 0) place = LIST; }
        else if (dy != 0) sel = Math.max(0, Math.min(keys.size() - 1, sel + dy));
        else place = dx > 0 ? BIG : RAIL;
        if (place != RAIL && !ok) chosen.put(subject, keys.get(sel));
        return true;
    }
    /** Voltar: da lista ao assunto, quando é o controle que anda; com o dedo, que deixa place nos assuntos, false, e a tela fecha. */
    boolean up() {
        if (place == RAIL) return false;
        place = RAIL; exit = false;
        return true;
    }

    /** Para o teste: onde tocar no assunto de um ajuste e no próprio ajuste; null se ele não está à vista. */
    float[] find(float vw, String key) {
        List<String[]> all = subjects();
        for (int i = 0; i < all.size(); i++) {
            List<String> l = shown(all.get(i));
            int j = l.indexOf(key);
            if (j < 0) continue;
            measure(vw, l.size());
            return new float[] {railX(i) + railW / 2, railY(i) + 20, list + listW - 50, listY + 58 + (j + 0.5f) * pitch};
        }
        return null;
    }
}
