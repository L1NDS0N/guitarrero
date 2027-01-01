package br.guitarrero;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Sinalização da ligação direta na sala da Wi-Fi: os mesmos campos e tetos de server/signal.js. Vale na entrada do anfitrião e na de quem recebe. */
final class Signal {
    static final int MAX = 16384;
    private static final int SDP = 12000, CANDIDATES = 24, PER = 10000, COUNT = 60, BYTES = 98304;
    private long since;
    private int count, bytes;

    private static boolean text(Object s, int max) { return s instanceof String && ((String) s).length() <= max; }

    /** Cópia limpa da mensagem, ou null. */
    static JSONObject clean(JSONObject m) {
        String k = m.optString("k");
        if (!text(m.opt("id"), 16)) return null;
        JSONObject o = Online.msg("rtc", "k", k, "id", m.opt("id"));
        try {
            switch (k) {
                case "oi": {
                    o.put("on", m.opt("on") == Boolean.TRUE);
                    if (m.opt("f") instanceof Integer && m.getInt("f") >= 0 && m.getInt("f") <= 31) o.put("f", m.getInt("f"));       // filtro de voz; a lista está em filters.js
                    return o;
                }
                case "offer": case "answer": return text(m.opt("sdp"), SDP) && m.optString("sdp").startsWith("v=0") ? o.put("sdp", m.opt("sdp")) : null;
                case "ice": {
                    JSONArray c = m.optJSONArray("c"), l = new JSONArray();
                    if (c == null || c.length() > CANDIDATES) return null;
                    for (int i = 0; i < c.length(); i++) {
                        JSONObject x = c.optJSONObject(i);
                        if (x == null || !text(x.opt("candidate"), 512)) continue;
                        Object mid = x.opt("sdpMid"), line = x.opt("sdpMLineIndex");
                        if (mid == null || line == null || mid != JSONObject.NULL && !text(mid, 16)) continue;
                        if (line != JSONObject.NULL && (!(line instanceof Integer) || (Integer) line < 0 || (Integer) line > 7)) continue;
                        l.put(new JSONObject().put("candidate", x.opt("candidate")).put("sdpMid", mid).put("sdpMLineIndex", line));
                    }
                    return o.put("c", l);
                }
                case "again": case "bye": return o;
                default: return null;
            }
        } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    /**
     * O WebView pode trocar o endereço local por um nome .local, que só se acha por multicast, e muita rede não deixa. Na Wi-Fi já se sabe
     * de onde a outra pessoa veio: põe esse endereço no lugar do nome.
     */
    static JSONObject place(JSONObject m, String ip) {
        JSONArray c = m.optJSONArray("c");
        if (ip == null || c == null) return m;
        try { for (int i = 0; i < c.length(); i++) { JSONObject x = c.getJSONObject(i); x.put("candidate", x.getString("candidate").replaceFirst(" [0-9A-Za-z-]+\\.local ", " " + ip + " ")); } }
        catch (JSONException e) { throw new IllegalStateException(e); }
        return m;
    }

    /** Cabe na cota desta conexão, que cresce com as pessoas a quem ela se liga (mates)? O que passa é descartado, sem derrubar a partida. */
    boolean fits(int size, long now) { return fits(size, now, 1); }
    boolean fits(int size, long now, int mates) {
        if (now - since > PER) { since = now; count = bytes = 0; }
        return ++count <= COUNT * mates && (bytes += size) <= BYTES * mates;
    }
}
