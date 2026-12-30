package br.guitarrero;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** A conversa no Quintal (#251): quem está em qual lugar em volta do fogo, o que cada um acabou de dizer e onde cabe cada balão. Só contas. Igual a web/js/roda.js, conferido por tests/roda_test.mjs.
 *  Nada do que se fala é guardado: o balão some, e quem chega não lê o que veio antes. */
final class Roda {
    static final int LETTERS = 160, SEATS = 8, TALK = 1, THINK = 2;
    private static final int DOTS = 5000;                   // "escrevendo" sem notícia nova vale isto
    static final class Say { final String text; final long at; Say(String text, long at) { this.text = text; this.at = at; } }
    private static int size(String s) { return s.codePointCount(0, s.length()); }
    /** Quanto o balão fica: o tempo de ler, com folga. */
    static int stay(String s) { return Math.min(12000, 3500 + size(s) * 75); }
    /** Quanto a boca se mexe. */
    static int speak(String s) { return Math.min(5000, 700 + size(s) * 45); }

    boolean inside;
    int total;
    JSONObject[] seats = new JSONObject[SEATS];
    private final LinkedHashMap<String, Say> said = new LinkedHashMap<>();
    private final LinkedHashMap<String, Long> dots = new LinkedHashMap<>();

    /** Saiu, ou caiu a conexão. */
    void clear() { inside = false; total = 0; seats = new JSONObject[SEATS]; said.clear(); dots.clear(); }
    int seat(String id) { for (int i = 0; i < SEATS; i++) if (seats[i] != null && seats[i].optString("id").equals(id)) return i; return -1; }

    /** Guarda a mensagem do servidor e devolve o aviso que a pessoa deve ler, ou "". */
    String got(JSONObject m, long now) {
        String id = m.optString("id");
        switch (m.optString("t")) {
            case "yard": {
                inside = true; total = m.optInt("total");
                LinkedHashMap<String, JSONObject> left = new LinkedHashMap<>();
                JSONArray l = m.optJSONArray("list");
                for (int i = 0; l != null && i < l.length(); i++) if (l.optJSONObject(i) != null) left.put(l.optJSONObject(i).optString("id"), l.optJSONObject(i));
                for (int i = 0; i < SEATS; i++) seats[i] = seats[i] == null ? null : left.remove(seats[i].optString("id"));      // quem já estava não muda de lugar
                for (int pass = 0; pass < 2; pass++) for (JSONObject p : left.values()) if (p.optBoolean("me") == (pass == 0)) for (int i = 0; i < SEATS; i++) if (seats[i] == null) { seats[i] = p; break; }
                Set<String> here = new HashSet<>();
                for (JSONObject p : seats) if (p != null) here.add(p.optString("id"));
                said.keySet().retainAll(here); dots.keySet().retainAll(here);
                return "";
            }
            case "yard-said":
                if (!m.isNull("err")) return m.optString("text");
                dots.remove(id); said.remove(id);
                said.put(id, new Say(m.optString("text"), now));       // o mais novo, por último
                return "";
            case "yard-dots": if (m.optBoolean("on")) dots.put(id, now + DOTS); else dots.remove(id); return "";
            case "yard-reported": return "Denúncia enviada. " + m.optString("name") + " não encontra mais você.";
            case "yard-off": clear(); return "Seu chat foi desligado, e você saiu da conversa.";
            default: return "";
        }
    }
    void tick(long now) {
        for (java.util.Iterator<Say> i = said.values().iterator(); i.hasNext(); ) { Say s = i.next(); if (now >= s.at + stay(s.text)) i.remove(); }
        for (java.util.Iterator<Long> i = dots.values().iterator(); i.hasNext(); ) if (now >= i.next()) i.remove();
    }
    /** O que o boneco deste lugar faz agora. */
    int bits(int seat, long now) {
        JSONObject p = seats[seat];
        if (p == null) return 0;
        Say s = said.get(p.optString("id"));
        return s != null && now < s.at + speak(s.text) ? TALK : dots.containsKey(p.optString("id")) ? THINK : 0;
    }
    static final class Balloon { final int seat; final String text; Balloon(int seat, String text) { this.seat = seat; this.text = text; } }
    /** Os balões, do mais novo para o mais velho, com o texto vazio em quem está escrevendo e não tem fala por ler. */
    List<Balloon> balloons() {
        List<Balloon> l = new ArrayList<>();
        for (Map.Entry<String, Say> e : said.entrySet()) l.add(new Balloon(seat(e.getKey()), e.getValue().text));
        Collections.reverse(l);
        for (String id : dots.keySet()) if (!said.containsKey(id)) l.add(new Balloon(seat(id), ""));
        return l;
    }

    static final class Box { double x, y, w, h; boolean under; }
    /** Onde fica cada balão, do mais novo para o mais velho. items: o meio e o alto da cabeça, largura e altura do balão. O mais novo fica colado em quem falou; os outros sobem até caber, e o que não cabe fica por baixo.
     *  cw e ch: o canto do botão Voltar, que balão nenhum cobre. */
    static List<Box> place(double[][] items, double width, double ceil, double cw, double ch) {
        List<Box> put = new ArrayList<>();
        for (double[] m : items) {
            Box b = new Box();
            b.w = m[2]; b.h = m[3]; b.x = Math.max(6, Math.min(width - b.w - 6, m[0] - b.w / 2));
            double roof = b.x < cw ? Math.max(ceil, ch) : ceil;
            b.y = Math.max(roof, m[1] - b.h - 10);
            for (int k = 0; k <= put.size(); k++) {
                Box hit = null;
                for (Box o : put) if (!o.under && b.x < o.x + o.w + 4 && b.x + b.w + 4 > o.x && b.y < o.y + o.h + 4 && b.y + b.h + 4 > o.y) { hit = o; break; }
                if (hit == null) break;
                if (hit.y - b.h - 5 < roof) { b.under = true; b.y = Math.max(roof, m[1] - b.h - 10); break; }
                b.y = hit.y - b.h - 5;
            }
            put.add(b);
        }
        return put;
    }
    /** As plaquinhas com os nomes, ao pé de cada um: {o meio, o pé, a largura}. Quem cairia por cima da vizinha desce uma linha. Devolve {esquerda, alto} de cada uma. */
    static double[][] plates(double[][] items, double width, double h) {
        double[][] put = new double[items.length][];
        for (int i = 0; i < items.length; i++) {
            double w = items[i][2], left = Math.max(2, Math.min(width - w - 2, items[i][0] - w / 2)), y = items[i][1] + 2;
            for (int k = 0; k <= i; k++) {
                int hit = -1;
                for (int j = 0; j < i && hit < 0; j++) if (left < put[j][0] + items[j][2] + 2 && left + w + 2 > put[j][0] && y < put[j][1] + h + 1 && y + h + 1 > put[j][1]) hit = j;
                if (hit < 0) break;
                y = put[hit][1] + h + 2;
            }
            put[i] = new double[] {left, y};
        }
        return put;
    }
    static String people(int n) { return n < 2 ? "Só você por enquanto" : n + " pessoas na conversa"; }
}
