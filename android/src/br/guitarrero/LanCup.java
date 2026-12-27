package br.guitarrero;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Torneio entre amigos na mesma Wi-Fi, dentro do aparelho de quem abriu: o mesmo que server/cup.js. Um por aparelho. Quem chama já segura o LanHost. */
final class LanCup {
    static final int MIN = 2, MAX = 16;
    private static final int EMPTY = 120000;

    static final class Person {
        String name, pic, key;
        LanHost.Conn conn;
        boolean out;
        int place;
        ScheduledFuture<?> gone;
    }
    /** Uma partida da chave; b e w em -1: ninguém. */
    final class Match {
        int a, b, w = -1;
        long[] s;
        LanHost.Room room;
        boolean going;
        /** Os dois carregaram. */
        void loaded() { ready(); }
        void done(LanHost.Player winner, List<LanHost.Player> all, long[] scores) {
            boolean first = winner.key.equals(people.get(a).key);
            room = null;
            s = new long[2];
            for (int i = 0; i < all.size(); i++) s[all.get(i).key.equals(people.get(a).key) ? 0 : 1] = scores[i];
            won(this, first ? a : b, last().size());
            step(); ready();
        }
    }

    final String code;
    private final LanHost host;
    private final int rest;
    private final Set<LanHost.Conn> eyes = new LinkedHashSet<>();
    private List<Person> people = new ArrayList<>();
    private final List<List<Match>> rounds = new ArrayList<>();
    private String phase = "aberto", song;
    private int diff = 1, lanes = 4;
    private long next, empty;

    LanCup(LanHost host, String code, String song, int rest) { this.host = host; this.code = code; this.song = song; this.rest = rest; }

    private boolean open() { return phase.equals("aberto"); }
    private boolean playing() { return phase.equals("jogando"); }
    private List<Match> last() { return rounds.get(rounds.size() - 1); }

    byte[] beacon(int port) { return Lan.beacon(code, people.isEmpty() ? "" : people.get(boss()).name, port, Math.max(1, people.size()), MAX, open() ? "torneio" : "chave"); }

    void enter(LanHost.Conn c, String name, String pic, String key) {
        Person old = null;
        if (!key.isEmpty()) for (Person p : people) if (p.key.equals(key) && !p.out) old = p;
        if (old != null) {
            if (old.gone != null) old.gone.cancel(false);
            if (old.conn != null && old.conn != c) { LanHost.Conn was = old.conn; off(was); was.close(); }
            old.conn = c; c.seat = old; eyes.add(c);
            if (playing()) for (Match m : last()) if (m.room != null) for (LanHost.Player q : m.room.players) if (q.key.equals(key) && c.room != m.room) { host.rejoin(m.room, c, q); break; }
            tell();
            return;
        }
        if (c.seat != null) return;
        if (!open()) { host.leave(c); eyes.add(c); show(c); return; }
        if (people.size() >= MAX) { c.err("torneio", "O torneio está cheio: cabem " + MAX + " pessoas."); return; }
        for (Person p : people) if (fold(p.name).equals(fold(name))) { c.err("nome", "Já tem alguém com esse nome neste torneio. Escolha outro."); return; }
        host.leave(c);
        Person p = new Person();
        p.name = name; p.pic = pic; p.key = host.key(); p.conn = c;
        people.add(p);
        c.seat = p; eyes.add(c);
        tell();
    }
    private static String fold(String s) { return java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFKD).replaceAll("\\p{M}", "").toLowerCase(java.util.Locale.ROOT); }
    private void off(LanHost.Conn c) { eyes.remove(c); c.seat = null; }

    /** Saiu porque quis. Na espera e no fim, sai da lista; com a chave andando, quem estiver do outro lado passa. */
    void out(LanHost.Conn c) {
        Person p = c.seat;
        if (!eyes.contains(c)) return;
        off(c);
        if (p != null && playing()) { p.out = true; p.conn = null; if (c.room != null && c.room.cup != null) host.leave(c); }
        else if (p != null) gone(p);
        tell();
    }
    private void gone(Person p) {
        if (p.gone != null) p.gone.cancel(false);
        p.conn = null;
        if (open()) people.remove(p); else p.out = true;
    }
    void drop(LanHost.Conn c) {                             // conexão caiu: guarda o lugar por um tempo
        Person p = c.seat;
        if (!eyes.contains(c)) return;
        off(c);
        if (p != null && p.conn == c) {
            p.conn = null;
            if (!playing()) p.gone = host.clock.schedule(() -> { synchronized (host) { if (!playing() && p.conn == null) { gone(p); tell(); } } }, host.grace, TimeUnit.MILLISECONDS);
        }
        tell();
    }
    /** Quem manda: a primeira pessoa da lista que está ligada. */
    private int boss() { for (int i = 0; i < people.size(); i++) if (people.get(i).conn != null && !people.get(i).out) return i; return 0; }

    void handle(LanHost.Conn c, JSONObject m, String t) {
        if (c.seat == null || people.get(boss()) != c.seat) return;
        if (t.equals("cup-set") && open()) {
            if (host.songs.has(m.optString("song"))) song = m.optString("song");
            if (LanHost.in(m, "diff", 0, 3)) diff = m.optInt("diff");
            for (int l : LanHost.LANES) if (LanHost.in(m, "lanes", l, l)) lanes = l;
            tell();
        } else if (t.equals("cup-go") && open()) {
            List<Person> here = new ArrayList<>();
            for (Person p : people) if (p.conn != null) here.add(p); else if (p.gone != null) p.gone.cancel(false);
            if (here.size() < MIN) { c.err("torneio", "Falta gente: o torneio começa com pelo menos duas pessoas."); return; }
            people = here;
            phase = "jogando";
            round(draw(here.size(), host.rnd));
            play();
        } else if (t.equals("cup-again") && phase.equals("fim")) {
            List<Person> here = new ArrayList<>();
            for (Person p : people) if (p.conn != null && !p.out) { p.place = 0; here.add(p); } else if (p.gone != null) p.gone.cancel(false);
            people = here;
            phase = "aberto"; rounds.clear(); next = 0;
            tell();
        }
    }

    /** Primeira fase: pares sorteados e, se n não fecha a chave, quem passa direto (-1), nunca dois juntos. */
    static List<int[]> draw(int n, java.util.Random rnd) {
        int size = 1;
        while (size < n) size *= 2;
        List<Integer> who = new ArrayList<>();
        for (int i = 0; i < n; i++) who.add(i);
        Collections.shuffle(who, rnd);
        List<int[]> l = new ArrayList<>();
        for (int i = 0, k = 0; i < size / 2; i++) l.add(new int[] {who.get(k++), i < size - n ? -1 : who.get(k++)});
        Collections.shuffle(l, rnd);
        return l;
    }

    /* ---------------------------------------------- mensagens */

    private static JSONObject obj(Object... kv) { JSONObject o = Online.msg("", kv); o.remove("t"); return o; }
    private static Object none(int v) { return v < 0 ? JSONObject.NULL : (Object) v; }
    private void show(LanHost.Conn c) {
        JSONArray ps = new JSONArray(), rs = new JSONArray();
        for (Person q : people) ps.put(obj("name", q.name, "pic", q.pic, "on", q.conn != null, "out", q.out, "place", q.place));
        for (List<Match> r : rounds) {
            JSONArray l = new JSONArray();
            for (Match m : r) l.put(obj("a", m.a, "b", none(m.b), "w", none(m.w), "s", m.s == null ? JSONObject.NULL : new JSONArray().put(m.s[0]).put(m.s[1]), "on", m.room != null));
            rs.put(l);
        }
        JSONObject o = Online.msg("cup", "now", host.time(), "code", code, "phase", phase, "next", next, "song", song, "diff", diff, "lanes", lanes, "max", MAX, "you", c.seat == null ? -1 : people.indexOf(c.seat), "boss", boss(), "people", ps, "rounds", rs);
        try { if (c.seat != null) o.put("key", c.seat.key); } catch (JSONException e) { throw new IllegalStateException(e); }
        c.send(o);
    }
    private void tell() { for (LanHost.Conn c : new ArrayList<>(eyes)) show(c); }
    private void live() {                                   // placar das partidas da fase, para quem não está tocando
        JSONArray s = new JSONArray();
        boolean any = false;
        for (Match m : last()) {
            if (m.room == null || !m.room.phase.equals("tocando")) { s.put(JSONObject.NULL); continue; }
            JSONArray two = new JSONArray();
            for (int i : new int[] {m.a, m.b}) {
                LanHost.Player q = null;
                for (LanHost.Player x : m.room.players) if (x.key.equals(people.get(i).key)) q = x;
                two.put(q == null ? JSONObject.NULL : q.hasState ? new JSONArray().put(q.score).put(q.rock).put(q.mult).put(q.combo) : new JSONArray().put(0).put(500).put(1).put(0));
            }
            s.put(two);
            any = true;
        }
        if (any) for (LanHost.Conn c : new ArrayList<>(eyes)) if (c.room == null) c.send(Online.msg("cup-live", "s", s));
    }

    /* ---------------------------------------------- a chave andando */

    /** Uma vez por segundo; falso quando não sobrou ninguém. */
    boolean tick() {
        long now = host.time();
        if (!eyes.isEmpty()) empty = 0;
        else if (empty == 0) empty = now;
        else if (now - empty > EMPTY) return false;
        if (playing()) { if (next > 0 && now >= next) play(); else live(); }
        return true;
    }

    /** Mais uma fase. Já saem decididas a de quem passa direto e a de quem enfrentaria um desistente. */
    private void round(List<int[]> pairs) {
        List<Match> l = new ArrayList<>();
        for (int[] p : pairs) {
            Match m = new Match();
            m.a = p[0]; m.b = p[1];
            if (m.b < 0) m.w = m.a;
            else if (people.get(m.a).out || people.get(m.b).out) won(m, people.get(m.a).out ? m.b : m.a, pairs.size());
            l.add(m);
        }
        rounds.add(l);
    }
    private void won(Match m, int w, int matches) { m.w = w; people.get(w == m.a ? m.b : m.a).place = matches + 1; }

    private void play() {
        List<Match> round = last();
        next = 0;
        for (int i = 0; i < round.size(); i++) {
            Match m = round.get(i);
            if (m.w >= 0) continue;
            Person a = people.get(m.a), b = people.get(m.b);
            if (a.out || b.out) { won(m, a.out ? m.b : m.a, round.size()); continue; }      // desistiu no descanso
            m.room = host.match(code + "*" + rounds.size() + "-" + i, new Person[] {a, b}, song, diff, lanes, m);
        }
        step();
    }
    /** Uma só largada: espera todas as partidas da fase carregarem ou se resolverem. */
    private void ready() {
        if (!playing()) return;
        List<Match> on = new ArrayList<>();
        for (Match m : last()) if (m.w < 0) on.add(m);
        for (Match m : on) {
            if (m.going || m.room == null || m.room.players.size() < 2) return;
            for (LanHost.Player p : m.room.players) if (!p.loaded) return;
        }
        for (Match m : on) { m.going = true; host.go(m.room); }
    }
    /** Com a fase toda decidida, monta a seguinte ou encerra. */
    private void step() {
        List<Match> round = last();
        boolean all = next == 0;
        for (Match m : round) all &= m.w >= 0;
        if (all && round.size() == 1) { phase = "fim"; people.get(round.get(0).w).place = 1; }
        else if (all) {
            List<int[]> pairs = new ArrayList<>();
            for (int i = 0; i < round.size(); i += 2) pairs.add(new int[] {round.get(i).w, round.get(i + 1).w});
            round(pairs);
            next = host.time() + rest;
        }
        tell();
    }
}
