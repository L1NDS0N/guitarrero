package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONObject;

/** As falas da tela de torneios (#109): o da semana e o entre amigos. Só texto e contas. Igual a web/js/cup.js, conferido por tests/cup_test.mjs. */
final class Cup {
    private Cup() { }
    interface Hour { String of(long ms); }

    static String phaseName(int matches) { return matches == 1 ? "Final" : matches == 2 ? "Semifinal" : matches == 4 ? "Quartas" : matches == 8 ? "Oitavas" : "Primeira fase"; }
    /** Quanto falta: "2 h 05 min" ou "3:07". Arredonda para cima, e nunca é negativo. */
    static String clock(double ms) {
        long s = Math.max(0, (long) Math.ceil(ms / 1000));
        return s >= 3600 ? s / 3600 + " h " + two(s / 60 % 60) + " min" : s / 60 + ":" + two(s % 60);
    }
    private static String two(long n) { return n < 10 ? "0" + n : "" + n; }
    private static String crowd(int n) { return n == 1 ? "1 pessoa" : n + " pessoas"; }
    private static String some(int n) { return n == 1 ? "1 tentativa" : n + " tentativas"; }
    /** Quantas partidas tem cada fase, das já sorteadas às que faltam. */
    static int[] phases(JSONObject c) {
        JSONArray r = c.optJSONArray("rounds");
        int first = r == null || r.length() == 0 ? 0 : r.optJSONArray(0).length(), n = 0;
        for (int k = first; k >= 1; k /= 2) n++;
        int[] all = new int[n];
        for (int i = 0; i < n; i++) all[i] = first >> i;
        return all;
    }
    static int place(JSONObject p) { return p.optInt("place"); }
    private static boolean plays(JSONObject m, int you) { return m.optInt("a", -1) == you || !m.isNull("b") && m.optInt("b") == you; }
    private static String name(JSONArray people, int i) { return people.optJSONObject(i).optString("name"); }

    /** Entre amigos. c: mensagem "cup", ou null; now: hora de quem manda na sala. -> título, fala, linha de baixo */
    static String[] words(JSONObject c, double now) {
        if (c == null) return new String[] {"Torneio entre amigos", "Abra um torneio e passe o código, ou entre com o de alguém.", "A chave é sorteada, e cada partida é um duelo ao vivo."};
        JSONArray people = c.optJSONArray("people");
        String code = c.optString("code"), title = "Torneio " + code, phase = c.optString("phase");
        int you = c.optInt("you", -1), n = people.length(), boss = c.optInt("boss");
        JSONObject me = you >= 0 ? people.optJSONObject(you) : null;
        if (phase.equals("aberto")) {
            if (me == null) return new String[] {title, "Vai começar outro torneio.", crowd(n) + " na roda."};
            if (you != boss) return new String[] {title, "Esperando " + name(people, boss) + " começar.", crowd(n) + " na roda."};
            return n < 2 ? new String[] {title, "Passe o código " + code + " para a turma.", "Cabem " + c.optInt("max") + " pessoas."}
                : new String[] {title, crowd(n) + " na roda. Comece quando quiser!", "Quem mais vier entra com o código " + code + "."};
        }
        if (phase.equals("fim")) {
            boolean won = me != null && place(me) == 1;
            String first = "";
            for (int i = 0; i < n; i++) if (place(people.optJSONObject(i)) == 1) { first = name(people, i); break; }
            return new String[] {title, won ? "Você venceu o torneio!" : first + " venceu o torneio!", me != null && !won && place(me) > 0 ? "Você ficou em " + place(me) + "º lugar." : ""};
        }
        JSONArray rounds = c.optJSONArray("rounds"), round = rounds.optJSONArray(rounds.length() - 1);
        long next = c.optLong("next");
        String name = phaseName(round.length()), wait = next > 0 ? name + " em " + clock(next - now) : name + " valendo";
        JSONObject mine = null;
        for (int i = 0; i < round.length() && mine == null; i++) if (plays(round.optJSONObject(i), you)) mine = round.optJSONObject(i);
        boolean out = me != null && (me.optBoolean("out") || place(me) > 0);
        if (me == null || out || mine == null) return new String[] {title, out && place(me) > 0 ? "Você ficou em " + place(me) + "º lugar. " + wait + "!" : wait + "!", "Veja os placares das partidas até a final."};
        if (mine.isNull("b")) return new String[] {title, wait + "!", "Desta vez você passa direto. Sua próxima partida é na fase seguinte."};
        if (!mine.isNull("w") && mine.optInt("w") == you) return new String[] {title, "Você passou! Agora é esperar as outras partidas.", "Veja os placares enquanto isso."};
        return new String[] {title, wait + ": você e " + name(people, mine.optInt("a") == you ? mine.optInt("b") : mine.optInt("a")) + "!", "Não saia desta tela."};
    }

    /** Da semana. w: mensagem "week", ou null; hour: a hora no relógio da pessoa. */
    static String[] week(JSONObject w, double now, Hour hour) {
        String title = "Torneio da semana";
        if (w == null) return new String[] {title, "", ""};
        JSONArray people = w.optJSONArray("people");
        int you = w.optInt("you", -1), tries = w.optInt("tries"), spots = w.optInt("spots");
        String phase = w.optString("phase");
        if (phase.equals("dias")) return new String[] {title, "Toque na hora que quiser: os de hoje fecham às " + hour.of(w.optLong("until")) + ", em " + clock(w.optLong("until") - now) + ".",
            you >= 0 ? "Você já tem vaga na final de domingo!" : (tries == 1 ? "É uma tentativa só" : "Vale a melhor de " + some(tries)) + ". " + (spots == w.optInt("count") ? "Quem vencer cada um vai" : "Por dia, " + crowd(spots) + (spots == 1 ? " vai" : " vão")) + " para a final de domingo."};
        String end = "O placar final sai às " + hour.of(w.optLong("end")) + ", em " + clock(w.optLong("end") - now) + ".";
        if (phase.equals("fim")) {
            int first = w.isNull("champion") ? -1 : w.optInt("champion");
            return new String[] {title, first < 0 ? "Ninguém se classificou desta vez." : first == you ? "Você venceu a semana!" : name(people, first) + " venceu a semana!",
                "O próximo começa às " + hour.of(w.optLong("next")) + ", em " + clock(w.optLong("next") - now) + "."};
        }
        if (w.optJSONArray("rounds").length() == 0) return new String[] {title, end, people.length() > 0 ? "Só " + name(people, 0) + " se classificou desta vez." : "Ninguém se classificou desta vez."};
        JSONObject t = w.optJSONObject("turn");
        if (t == null) return new String[] {title, end, you >= 0 ? "Você já jogou a sua parte. Veja a chave até a final." : "Hoje só joga quem se classificou durante a semana."};
        JSONArray round = w.optJSONArray("rounds").optJSONArray(t.optInt("round"));
        JSONObject m = null;
        for (int i = 0; i < round.length() && m == null; i++) if (plays(round.optJSONObject(i), you)) m = round.optJSONObject(i);
        String other = m.optInt("a", -1) == you ? "b" : "a", name = phaseName(round.length()), done = "O resultado sai às " + hour.of(w.optJSONArray("limits").optLong(t.optInt("round"))) + ".";
        int left = t.optInt("left");
        if (left <= 0) return new String[] {title, name + ": suas tentativas acabaram.", done};
        if (now > t.optLong("close")) return new String[] {title, name + ": não dá mais tempo de começar.", done};
        return new String[] {title, m.isNull(other) ? name + ": já é a sua vez!" : name + ": você e " + name(people, m.optInt(other)) + "!",
            "Toque até as " + hour.of(t.optLong("close")) + ". Vale a melhor, e " + (left == 1 ? "falta" : "faltam") + " " + some(left) + "."};
    }
    /** Resultado de uma tentativa: mensagem "week-done" -> título, linha de baixo. */
    static String[] done(JSONObject d) {
        if (!d.optBoolean("ok")) return new String[] {"Não valeu para o torneio", d.optString("text")};
        String left = d.optInt("left") > 0 ? "Você ainda tem " + some(d.optInt("left")) + "." : "Era a sua última tentativa.";
        if (!d.optBoolean("best")) return new String[] {"Sua outra tentativa foi melhor", left};
        return new String[] {d.optBoolean("final") ? "Placar na chave!" : "Você está em " + d.optInt("place") + "º lugar!", left};
    }
    /** As regras, para ler antes de tocar. */
    static String[] rules(JSONObject w, Hour hour) {
        int tries = w.optInt("tries"), spots = w.optInt("spots"), count = w.optInt("count");
        return new String[] {
            "De segunda a sábado são " + count + " torneios por dia. Toque na hora que quiser, até as " + hour.of(w.optLong("midnight")) + ".",
            "Em cada um você tem " + some(tries) + (tries == 1 ? "" : ", e vale a melhor") + ". Começou, gastou: sair no meio ou deixar o fogo apagar não devolve.",
            "Por dia, " + crowd(spots) + (spots == 1 ? " ganha" : " ganham") + " vaga na final" + (spots == count ? ": quem vence cada torneio" : ", começando por quem vence cada torneio") + ". Se a pessoa já tem vaga, ela passa para a seguinte.",
            "No domingo a chave anda com hora para fechar cada fase, e o placar final sai às " + hour.of(w.optLong("end")) + ".",
            "Só dá para começar se der tempo de terminar a música antes do prazo.",
            "Empate: vale quem errou menos, depois a maior sequência, depois quem fez primeiro. Quem não joga perde; se nenhum dos dois jogar, passa quem se classificou antes.",
            "Pontos no ranking: 1 por torneio jogado, 3 por vaga e 3 por vitória na final. Quem vence a semana ganha a coroa, se pelo menos " + crowd(w.optInt("star")) + " se classificarem."
        };
    }
}
