package br.guitarrero;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Sala de duas pessoas: o músico de cada uma vem para o lado da esteira e faz o que ela faz. A cena é shared/cena/web.c (pair, mood, cast);
 * aqui, o que se sabe de cada pessoa. Igual a web/js/duo.js, conferido por roteiro.
 */
final class Duo {
    static final int MISS = 1, STAR = 2, DOWN = 4, HIT = 8, SCARED = 16;       // os mesmos de shared/cena/web.c
    static final int[] HUES = {0xff46bed7, 0xfff0823c};     // a cor da primeira pessoa da sala e a da segunda, também iguais lá
    private static final int SHOW = 700, PULSE = 90;        // ms de braços abertos depois do erro e de tranco no acerto

    private static final class Soul {
        long combo, chain, hit = -1000000000, miss = -1000000000;
        int misses, rock = 500;
        List<String> powers = new ArrayList<>();
        String spell = "";
        boolean exact, star, down, scared;
    }

    final int me;
    final boolean duel;
    final String[] name = new String[2], part = new String[2];
    private final Soul[] souls = {new Soul(), new Soul()};

    /** players: as duas pessoas na ordem da sala; me: qual é a deste aparelho. */
    Duo(JSONArray players, int me, String mode) {
        this.me = me; duel = "duelo".equals(mode);
        for (int k = 0; k < 2; k++) {
            JSONObject p = players.optJSONObject(k == 0 ? me : 1 - me);
            name[k] = Names.shown(players, k == 0 ? me : 1 - me); part[k] = p == null ? Studio.PARTS[0] : p.optString("part", Studio.PARTS[0]);
        }
    }

    private static void note(Soul s, long combo, boolean missed, long t) {
        if (missed || combo < s.combo) s.miss = t; else if (combo > s.combo) { s.hit = t; s.miss = -1000000000; }
        s.combo = combo;
    }
    /** Acerto, erro e feitiço exatos, de uma partida que corre aqui: a minha (k = 0) ou a da outra pessoa refeita pelos eventos (k = 1); aí heard e hurt não contam mais. */
    void play(int k, Rules p, long t) {
        Soul s = souls[k];
        note(s, p.combo, p.misses > s.misses, t);
        if (p.powers.size() < s.powers.size()) s.spell = s.powers.get(0);
        if (!s.powers.equals(p.powers)) s.powers = new ArrayList<>(p.powers);
        s.exact = true; s.chain = p.chain; s.misses = p.misses; s.star = p.spOn; s.down = p.failed(); s.scared = p.rock < 333;
    }
    /** A cada quadro, na sala: a partida da outra pessoa, quando ela está sendo refeita aqui (Rival); null, volta a valer o placar. */
    void mate(Rules p, long t) { if (p != null) play(1, p, t); else souls[1].exact = false; }
    /** O placar da outra pessoa, que chega de 5 a 20 vezes por segundo: a sequência conta o acerto e o erro; o que passa da dobra dela é o Fogo Assombrado. */
    void heard(long combo, long mult, int rock, long t) {
        Soul s = souls[1];
        if (s.exact) return;
        int k = s.star ? 2 : 1, level = 0;
        s.chain = combo < s.combo ? combo * k : s.chain + (combo - s.combo) * k;
        note(s, combo, combo == 0 && rock < s.rock, t);
        while (Rules.need(level + 1) <= s.chain) level++;
        s.rock = rock; s.star = mult > 1L << level; s.down = duel && rock <= 0; s.scared = rock < 333;
    }
    /** A outra pessoa me enfeitiçou. */
    void hurt(String power) { if (!souls[1].exact) souls[1].spell = power; }
    /** O que o músico faz agora. */
    int mood(int k, long t) {
        Soul s = souls[k];
        return (t - s.miss < SHOW ? MISS : 0) | (s.star ? STAR : 0) | (s.down ? DOWN : 0) | (t - s.hit < PULSE ? HIT : 0) | (s.scared ? SCARED : 0);
    }

    /** A cada quadro, antes do cenário. online: a outra pessoa está na sala. */
    void step(long t, boolean online) {
        List<String> all = Arrays.asList(Studio.PARTS);
        Cena.pair(Math.max(0, all.indexOf(part[0])), Math.max(0, all.indexOf(part[1])), me, duel ? 1 : 0);
        Cena.mood(0, mood(0, t)); Cena.mood(1, online ? mood(1, t) : DOWN);
        for (int k = 0; k < 2; k++) {                       // sai de um e chega no outro; só desenho, o efeito não espera
            int power = Arrays.asList(Rules.POWERS).indexOf(souls[k].spell);
            if (power >= 0) Cena.cast(k, power);
            souls[k].spell = "";
        }
    }

    /** O nome de cada um pendurado em cima do seu músico, com a cor da pessoa. Fica abaixo dos acordes (o da esquerda) e da letra (o da direita); com os botões na tela, à direita da placa da outra pessoa. */
    void draw(Art a, Hud hud, boolean thumbs, float fall, float vw) {
        float up = -(1 - Hud.soft(fall)) * 260, w = 74, h = w * 22 / 76;
        for (int k = 0; k < 2; k++) {
            int at = Cena.tag_at() + k * 8;
            float x = Math.min(vw - 138 - w / 2, Math.max(thumbs ? 164 + w / 2 : 0, Cena.M.getFloat(at) * 640 / 683)), l = x - w / 2, y = Math.max(k == 0 ? 61 : 65, Cena.M.getFloat(at + 4) * 1.5f - h - 2) + up;
            hud.rope(l + w * 0.14f, 28, l + w * 0.14f, y + 3, 1.6f); hud.rope(l + w * 0.86f, 28, l + w * 0.86f, y + 3, 1.6f);
            a.bit("SCORE", l, y, w, h);
            a.painted(name[k], x, y + w * 0.13f, 13, w * 0.86f, 0xffffecc4, 0, false);
            a.rect(l + 5, y + h - 4.5f, w - 10, 2.5f, HUES[k == 0 ? me : 1 - me]);
        }
    }
}
