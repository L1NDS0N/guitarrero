package br.guitarrero;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Quem joga pela internet (#111): o que o servidor contou e as falas da tela. Só contas. Igual a web/js/folk.js, conferido por tests/folk_test.mjs. */
final class Folk {
    static final int DAYS = 7, LETTERS = 300;
    static final class Talk {
        String id, name, pic;
        boolean off;
        final List<JSONObject> list = new ArrayList<>(), wait = new ArrayList<>();       // wait: escritas aqui e ainda sem resposta
    }
    static final class Dare { String id, name, pic, song; int diff, lanes; long until; }
    String id;                                              // o número público daqui; null: o servidor não sabe quem é
    boolean show, chat;
    List<JSONObject> list;                                  // null: ainda não chegou
    int total;
    List<JSONObject> friends, blocked;
    JSONObject who;
    Talk talk;
    Dare dare, mine;                                        // o convite que chegou e o que saiu
    Folk() { clear(); }
    /** Sem conta, sem conexão ou conta trocada: nada do que se sabia vale. */
    void clear() { id = null; show = chat = true; list = null; total = 0; friends = new ArrayList<>(); blocked = new ArrayList<>(); who = null; talk = null; dare = mine = null; }

    private static List<JSONObject> items(JSONArray a) { List<JSONObject> l = new ArrayList<>(); for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) l.add(a.optJSONObject(i)); return l; }
    private static String text(JSONObject o, String k) { return o.isNull(k) ? null : o.optString(k); }
    private JSONObject pal(String id) { for (JSONObject f : friends) if (f.optString("id").equals(id)) return f; return null; }
    private static void put(JSONObject o, String k, Object v) { try { o.put(k, v); } catch (JSONException e) { throw new IllegalArgumentException(e); } }
    private static int order(JSONObject f) { String s = f.optString("state"); return s.equals("asks") ? 0 : s.equals("asked") ? 3 : f.optBoolean("online") ? 1 : 2; }

    /** Guarda a mensagem do servidor e devolve o aviso que a pessoa deve ler, ou "". */
    String got(JSONObject m, long now) {
        String from = m.optString("id");
        switch (m.optString("t")) {
            case "me":
                if (m.isNull("id")) { clear(); return ""; }
                id = from; show = m.optBoolean("show"); chat = m.optBoolean("chat");
                return "";
            case "people": {
                List<JSONObject> l = new ArrayList<>();
                int at = m.optInt("at");
                total = m.optInt("total");
                if (at > 0 && list != null) l.addAll(list.subList(0, Math.min(at, list.size())));
                l.addAll(items(m.optJSONArray("list")));
                list = l;
                return "";
            }
            case "friends": {
                Map<String, String> was = new HashMap<>();
                for (JSONObject f : friends) was.put(f.optString("id"), f.optString("state"));
                friends = items(m.optJSONArray("list"));
                Collections.sort(friends, (a, b) -> order(a) != order(b) ? order(a) - order(b) : a.optInt("news") != b.optInt("news") ? b.optInt("news") - a.optInt("news") : a.optString("name").compareTo(b.optString("name")));
                blocked = items(m.optJSONArray("blocked"));
                if (who != null) { JSONObject f = pal(who.optString("id")); put(who, "friend", f == null ? "no" : f.optString("state")); }
                for (JSONObject f : friends) { String s = was.get(f.optString("id")); if (s != null && !s.equals("yes") && f.optString("state").equals("yes")) return f.optString("name") + " agora está na sua lista de amigos."; }
                return "";
            }
            case "friend": { JSONObject f = pal(from); if (f != null) { put(f, "online", m.optBoolean("online")); put(f, "busy", false); } return ""; }
            case "who": who = m.optBoolean("gone") ? null : m; return who == null ? "Essa pessoa não está mais aqui." : "";
            case "chat":
                talk = new Talk();
                talk.id = from; talk.name = m.optString("name"); talk.pic = m.optString("pic"); talk.off = m.optBoolean("off"); talk.list.addAll(items(m.optJSONArray("list")));
                news(from, 0);
                return "";
            case "said": return said(m, from);
            case "daring": mine = new Dare(); mine.id = from; mine.name = m.optString("name"); mine.until = now + m.optLong("ms"); return "";
            case "dared":
                dare = new Dare();
                dare.id = from; dare.name = m.optString("name"); dare.pic = m.optString("pic"); dare.song = m.optString("song"); dare.diff = m.optInt("diff"); dare.lanes = m.optInt("lanes"); dare.until = now + m.optLong("ms");
                return "";
            case "dare-end": {
                boolean out = mine != null && mine.id.equals(from);
                String name = text(m, "name");
                if (name == null) name = dare != null ? dare.name : mine != null ? mine.name : "A outra pessoa";
                if (out) mine = null;
                if (dare != null && dare.id.equals(from)) dare = null;
                switch (m.optString("why")) {
                    case "recusou": return out ? name + " não quis jogar agora." : "";
                    case "demora": return out ? name + " não respondeu." : "Esse convite já venceu.";
                    case "saiu": return name + " saiu.";
                    case "tocando": return out ? name + " começou outra música." : name + " já está em outra partida.";
                    case "desistiu": return out ? "" : name + " desistiu do desafio.";
                    default: return "";
                }
            }
            default: return "";
        }
    }
    /** Mensagens novas de um amigo; menos que zero: mais uma. */
    private void news(String id, int n) { JSONObject f = pal(id); if (f != null) put(f, "news", n < 0 ? f.optInt("news") + 1 : n); }
    private void answered(Talk t, JSONObject m) { for (int i = t.wait.size() - 1; i >= 0; i--) if (t.wait.get(i).optLong("c") == m.optLong("c")) t.wait.remove(i); }
    private String said(JSONObject m, String from) {
        Talk t = talk != null && talk.id.equals(from) ? talk : null;
        if (!m.isNull("err")) { if (t != null) answered(t, m); return m.optString("text"); }
        if (t != null) {
            if (!m.isNull("c")) answered(t, m);
            for (JSONObject x : t.list) if (x.optLong("n") == m.optLong("n")) return "";
            t.list.add(m);
            return "";
        }
        if (m.optBoolean("me")) return "";
        news(from, -1);
        return m.optString("name") + ": " + m.optString("text");
    }
    /** Mensagem escrita aqui e ainda sem resposta do servidor. */
    void write(String text, long c) { JSONObject w = new JSONObject(); put(w, "text", text); put(w, "c", c); talk.wait.add(w); }
    /** Convite vencido sem o servidor avisar: a conexão pode ter caído. */
    void tick(long now) { if (dare != null && now > dare.until + 3000) dare = null; if (mine != null && now > mine.until + 3000) mine = null; }
    /** Mensagens novas e pedidos de amizade, para o número no botão. */
    int news() { int n = 0; for (JSONObject f : friends) n += f.optInt("news") + (f.optString("state").equals("asks") ? 1 : 0); return n; }

    /* falas */

    private static String many(int n, String one, String more) { return n == 1 ? "1 " + one : n + " " + more; }
    static String line(JSONObject p) {
        String f = p.optString("friend");
        return (p.optBoolean("busy") ? "Tocando agora" : "Livre para jogar") + (f.equals("yes") ? ", da sua lista de amigos" : f.equals("asks") ? ", pediu sua amizade" : f.equals("asked") ? ", falta aceitar seu pedido" : "");
    }
    static String friend(JSONObject f) {
        String s = f.optString("state");
        int n = f.optInt("news");
        return s.equals("asks") ? "Pediu sua amizade" : s.equals("asked") ? "Falta aceitar seu pedido" : status(f) + (n > 0 ? ", " + many(n, "mensagem nova", "mensagens novas") : "");
    }
    static String record(JSONObject w) { return w.optInt("games") > 0 ? many(w.optInt("wins"), "vitória", "vitórias") + " em " + many(w.optInt("games"), "desafio", "desafios") : "Ainda não jogou desafios."; }
    static String status(JSONObject w) { return w.optBoolean("online") ? w.optBoolean("busy") ? "Tocando agora" : "Livre para jogar" : "Fora do jogo agora"; }
    static String people(int n, boolean show) { return n > 0 ? many(n, "pessoa no jogo", "pessoas no jogo") + " agora" + (show ? "" : ". Você não aparece para elas") + "." : "Ninguém mais por aqui agora" + (show ? ". Quem chegar vai ver você" : ", e você está fora da lista") + "."; }
    static String button(String s) { return s.equals("asked") ? "Cancelar o pedido" : s.equals("asks") ? "Aceitar amizade" : s.equals("yes") ? "Desfazer amizade" : "Adicionar amigo"; }
    static String secs(long ms) { return Math.max(0, (ms + 999) / 1000) + " s"; }
}
