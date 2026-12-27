package br.guitarrero;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

/** Chat da sala (#111): o que chegou e o que falta ler. Só contas. Igual a web/js/papo.js, conferido por tests/folk_test.mjs. */
final class Papo {
    static final String[] QUICK = {"Boa!", "Eita!", "Segura!", "Simbora!", "Kkkkk", "Mais uma?"};      // de um toque só, durante a música
    private static final int PAGE = 50, SHOW = 6000;
    Boolean on;                                             // null: o servidor não respondeu, porque é antigo
    int others, news;
    List<JSONObject> list;
    JSONObject last;
    private long until;
    Papo() { clear(); }
    /** Sala nova: nada do que se disse na outra. */
    void clear() { on = null; others = news = 0; list = new ArrayList<>(); last = null; }
    /** Guarda a mensagem do servidor e devolve o aviso que a pessoa deve ler, ou "". open: a conversa está na tela. */
    String got(JSONObject m, long now, boolean open) {
        String t = m.optString("t");
        if (t.equals("papo-on")) { on = m.optBoolean("on"); others = m.optInt("others"); return ""; }
        if (t.equals("papo-reported")) {
            for (int i = list.size() - 1; i >= 0; i--) if (!list.get(i).optBoolean("me") && list.get(i).optString("name").equals(m.optString("name"))) list.remove(i);
            last = null;
            return (m.optBoolean("kept") ? "Denúncia enviada. " : "Pronto. ") + "Você e " + m.optString("name") + " não se leem mais.";
        }
        if (!t.equals("papo")) return "";
        if (!m.isNull("err")) return m.optString("text");
        list.add(m);
        if (list.size() > PAGE) list.remove(0);
        if (!m.optBoolean("me") && !open) { news++; last = m; until = now + SHOW; }
        return "";
    }
    /** Texto de conversa numa linha só, sem o que não se vê: o mesmo que cleanText de server/people.js. */
    static String clean(String s) {
        s = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFC).replaceAll("[\\p{Cc}\\p{Zl}\\p{Zp}]", " ").replaceAll("[\\p{Cs}\\p{Co}\\u200B\\u200E\\u200F\\u202A-\\u202E\\u2060-\\u2069\\uFEFF]", "").replaceAll("(\\p{M}{3})\\p{M}+", "$1").replaceAll("[\\s\\p{Z}]+", " ").trim();
        return s.codePointCount(0, s.length()) > Folk.LETTERS ? s.substring(0, s.offsetByCodePoints(0, Folk.LETTERS)).trim() : s;
    }
    void read() { news = 0; last = null; }
    /** O balão que está no ar, ou nulo. */
    JSONObject bubble(long now) { return last != null && now < until ? last : null; }
    /** Por que ninguém responde, ou "". people: quantas há na sala. */
    String hint(int people) {
        if (on != null && !on) return "Seu chat das salas está desligado.";
        if (people < 2) return "Falta alguém na sala.";
        return others > 0 ? "" : people > 2 ? "Ninguém aqui recebe a conversa: o jogo deles é antigo ou o chat está desligado." : "A outra pessoa não recebe a conversa: o jogo dela é antigo ou o chat está desligado.";
    }
    String label() { return news > 0 ? "Conversa (" + news + ")" : "Conversa"; }
}
