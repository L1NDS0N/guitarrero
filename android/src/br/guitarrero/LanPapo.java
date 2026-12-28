package br.guitarrero;

import java.util.HashSet;
import java.util.Set;
import org.json.JSONObject;

/** Chat da sala na Wi-Fi (#111): o mesmo que server/papo.js, dentro do aparelho de quem abriu. Não há quem leia denúncia: denunciar só cala os dois. */
final class LanPapo {
    private int n;
    private final java.util.Map<Integer, LanHost.Player> from = new java.util.HashMap<>();      // quem escreveu cada uma

    private static boolean hears(LanHost.Player q, LanHost.Player p) { return q != p && q.conn != null && Boolean.TRUE.equals(q.papo) && !q.deaf.contains(p) && !p.deaf.contains(q); }
    private void tell(LanHost.Room r) {
        for (LanHost.Player p : r.players) {
            if (p.conn == null || p.papo == null) continue;
            int others = 0;
            for (LanHost.Player q : r.players) if (hears(q, p)) others++;
            p.conn.send(Online.msg("papo-on", "on", p.papo, "others", others));
        }
    }
    /** Devolve falso se a mensagem não é daqui. */
    boolean handle(LanHost.Room r, LanHost.Player p, JSONObject m, String t, long now) {
        if (t.equals("papo-on")) { p.papo = m.optBoolean("on"); tell(r); return true; }
        if (t.equals("papo-report")) {
            LanHost.Player q = from.get(m.optInt("n"));
            if (q == null || q == p || !p.deaf.add(q)) return true;
            tell(r);
            p.conn.send(Online.msg("papo-reported", "n", m.optInt("n"), "name", q.name, "kept", false));
            return true;
        }
        if (!t.equals("papo")) return false;
        String text = Papo.clean(m.optString("text"));
        if (text.isEmpty() || !Boolean.TRUE.equals(p.papo)) return true;
        if (now - p.papoAt > 10000) { p.papoAt = now; p.papos = 0; }
        if (++p.papos > 8) { p.conn.send(Online.msg("papo", "err", "calma", "text", "Muitas mensagens seguidas. Espere um pouco.")); return true; }
        from.put(++n, p); from.remove(n - 50);
        p.conn.send(said(p, text, true));
        for (LanHost.Player q : r.players) if (hears(q, p)) q.conn.send(said(p, text, false));
        return true;
    }
    private JSONObject said(LanHost.Player p, String text, boolean me) { return Online.msg("papo", "me", me, "n", n, "name", p.name, "pic", p.pic == null ? JSONObject.NULL : p.pic, "text", text, "at", System.currentTimeMillis()); }
}
