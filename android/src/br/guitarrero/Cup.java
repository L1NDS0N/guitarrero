package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONObject;

/** As falas da tela de torneios (#109). Só texto e contas. Igual a web/js/cup.js, conferido por tests/cup_test.mjs. */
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
    /** Quantas partidas tem cada fase, das já sorteadas às que faltam. */
    static int[] phases(JSONObject c) {
        JSONArray r = c.optJSONArray("rounds");
        int first = r.length() == 0 ? 0 : r.optJSONArray(0).length(), n = 0;
        for (int k = first; k >= 1; k /= 2) n++;
        int[] all = new int[n];
        for (int i = 0; i < n; i++) all[i] = first >> i;
        return all;
    }
    static int place(JSONObject p) { return p.optInt("place"); }

    /** info: mensagem "cups"; c: mensagem "cup", ou null; now: hora do servidor. -> título, fala, linha de baixo */
    static String[] words(JSONObject info, JSONObject c, double now, Hour hour) {
        String soon = "";
        JSONArray list = info.optJSONArray("list");
        for (int i = 0; i < list.length(); i++) if (list.optLong(i) > now) {
            soon = "O próximo começa às " + hour.of(list.optLong(i)) + ", em " + clock(list.optLong(i) - now) + ". A inscrição abre " + Math.round(info.optLong("open") / 60000.0) + " minutos antes.";
            break;
        }
        if (c == null) return new String[] {"Torneios", soon, ""};
        JSONArray people = c.optJSONArray("people");
        String title = "Torneio das " + hour.of(c.optLong("at")), phase = c.optString("phase");
        int you = c.optInt("you", -1), n = people.length(), min = info.optInt("min");
        JSONObject me = you >= 0 ? people.optJSONObject(you) : null;
        if (phase.equals("aberto")) {
            int lack = min - n;
            String left = clock(c.optLong("at") - now);
            return new String[] {title, me != null ? "Você está dentro! Começa em " + left + ". Fique nesta tela." : "Inscrições abertas! Começa em " + left + ".",
                (n > 0 ? crowd(n) + " na roda." : "Ninguém entrou ainda.") + (lack > 0 && n > 0 ? " Falta " + (lack == 1 ? "mais uma" : "mais " + lack) + " para o torneio valer." : "")};
        }
        if (phase.equals("fim")) {
            if (c.optBoolean("few")) return new String[] {title, "Faltou gente desta vez: são precisas " + crowd(min) + ".", soon};
            boolean won = me != null && place(me) == 1;
            String first = "";
            for (int i = 0; i < n; i++) if (place(people.optJSONObject(i)) == 1) { first = people.optJSONObject(i).optString("name"); break; }
            int points = me == null ? 0 : me.optInt("points");
            return new String[] {title, won ? "Você venceu o torneio!" : first + " venceu o torneio!",
                me == null ? soon : (won ? "Você ganhou" : "Você ficou em " + place(me) + "º lugar e ganhou") + " " + (points == 1 ? "1 ponto" : points + " pontos") + " no ranking."};
        }
        JSONArray rounds = c.optJSONArray("rounds"), round = rounds.optJSONArray(rounds.length() - 1);
        long next = c.optLong("next");
        String name = phaseName(round.length()), wait = next > 0 ? name + " em " + clock(next - now) : name + " valendo";
        JSONObject mine = null;
        for (int i = 0; i < round.length() && mine == null; i++) { JSONObject m = round.optJSONObject(i); if (m.optInt("a", -1) == you || !m.isNull("b") && m.optInt("b") == you) mine = m; }
        boolean out = me != null && (me.optBoolean("out") || place(me) > 0);
        if (me == null || out || mine == null) return new String[] {title, out && place(me) > 0 ? "Você ficou em " + place(me) + "º lugar. " + wait + "!" : wait + "!", "Veja os placares das partidas até a final."};
        if (mine.isNull("b")) return new String[] {title, wait + "!", "Desta vez você passa direto. Sua próxima partida é na fase seguinte."};
        if (!mine.isNull("w") && mine.optInt("w") == you) return new String[] {title, "Você passou! Agora é esperar as outras partidas.", "Veja os placares enquanto isso."};
        return new String[] {title, wait + ": você e " + people.optJSONObject(mine.optInt("a") == you ? mine.optInt("b") : mine.optInt("a")).optString("name") + "!", "Não saia desta tela."};
    }
}
