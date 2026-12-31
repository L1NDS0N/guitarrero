package br.guitarrero;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** A coleção da Oficina (#208): estilos, selos e adesivos que se ganham jogando, o que cada botão da esteira usa (#210) e o que se colou nos pedais e amplificadores (#206). Só conta. Igual a web/js/oficina.js, conferido por roteiro. */
final class Oficina {
    static final int LANES = 6;

    /** Uma peça: "e." estilo, "s." selo, "a." adesivo. num: o número no motor (estilo) ou o lugar na lista dos bichos. */
    static final class Piece { String id, key, name, cry = "", latin = "";      // cry e latin: o que dizem o cartaz e a prancha
        int rar, wave, w, h, num; boolean style; }
    /** O que está em oficina.json. */
    static final class Table {
        final String[] rarity = new String[4];
        final int[] odds = new int[4], runs;
        final int safe, fuse;
        final List<String> home = new ArrayList<>();
        final JSONObject sure;
        final List<Piece> all = new ArrayList<>();
        Table(String text) throws JSONException {
            JSONObject o = new JSONObject(text);
            for (int i = 0; i < 4; i++) { rarity[i] = o.getJSONArray("raridades").getString(i); odds[i] = o.getJSONArray("chances").getInt(i); }
            JSONArray a = o.getJSONArray("seguidas");
            runs = new int[a.length()];
            for (int i = 0; i < runs.length; i++) runs[i] = a.getInt(i);
            safe = o.getInt("garantia"); fuse = o.getInt("junta"); sure = o.getJSONObject("certas");
            for (int i = 0; i < o.getJSONArray("casa").length(); i++) home.add(o.getJSONArray("casa").getString(i));
            for (int k = 0; k < 3; k++) {
                a = o.getJSONArray(k == 0 ? "estilos" : "bichos");
                for (int i = 0; i < a.length(); i++) {
                    JSONObject x = a.getJSONObject(i);
                    Piece p = new Piece();
                    p.style = k == 0; p.key = x.getString("id"); p.id = "esa".charAt(k) + "." + p.key; p.name = x.getString("name"); p.rar = x.getInt("rar"); p.num = i;
                    p.wave = x.optInt("onda"); p.w = x.optInt("w"); p.h = x.optInt("h"); p.cry = x.optString("grita"); p.latin = x.optString("latim");
                    all.add(p);
                }
            }
        }
        Piece piece(String id) { for (Piece p : all) if (p.id.equals(id)) return p; return null; }
        /** A peça certa que uma conquista dá; vazio: nenhuma. */
        String sure(String mark) { return sure.optString(mark); }
        String home(String kind) { for (String h : home) if (h.startsWith(kind)) return h.substring(2); return ""; }
    }
    static final class Got { final String id; final boolean fresh; Got(String id, boolean fresh) { this.id = id; this.fresh = fresh; } }

    int seed, n, dry, day, run;                             // o sorteio e quantos já houve; sorteios sem rara; até onde a sequência já rendeu hoje
    final List<String> tem = new ArrayList<>();
    final List<Integer> many = new ArrayList<>();           // quantas de cada peça de tem
    final String[][] use = new String[LANES][];             // por cor: {selo, estilo}; null: o botão da casa
    /** Um adesivo colado: x e y em centésimos de raio, do meio da peça; tamanho em centésimos; giro em graus. */
    static final class Sticker {
        final String beast; final int x, y, size, turn;
        Sticker(String beast, int x, int y, int size, int turn) { this.beast = beast; this.x = clamp(x, 160, 160); this.y = clamp(y, 240, 240); this.size = clamp(size, -30, 180); this.turn = ((turn + 180) % 360 + 360) % 360 - 180; }
        private static int clamp(int v, int low, int high) { return Math.max(-low, Math.min(high, v)); }
    }
    /** O que se fez numa peça: o estilo (vazio: o da casa) e os adesivos, do de baixo para o de cima. */
    static final class Coat { String style = ""; final List<Sticker> list = new ArrayList<>(); }
    static final int STICK = 3;                             // quantos cabem numa peça
    final java.util.Map<String, Coat> cola = new java.util.LinkedHashMap<>();      // por pedal ("p.brasa") ou amplificador ("c.avo")
    Oficina(int seed) { this.seed = seed; }

    static Oficina read(String text, int seed) {
        if (text.isEmpty()) return new Oficina(seed);
        try {
            JSONObject o = new JSONObject(text);
            Oficina f = new Oficina(o.getInt("seed"));
            f.n = o.getInt("n"); f.dry = o.getInt("dry"); f.day = o.getInt("day"); f.run = o.getInt("run");
            boolean good = o.getInt("v") == 1 && f.n >= 0 && f.dry >= 0 && f.day >= 0 && f.run >= 0;
            JSONArray a = o.getJSONArray("tem"), u = o.getJSONArray("use");
            for (int i = 0; i < a.length(); i++) { f.tem.add(a.getJSONArray(i).getString(0)); f.many.add(a.getJSONArray(i).getInt(1)); good &= f.many.get(i) > 0; }
            for (int i = 0; i < LANES; i++) { JSONArray x = u.optJSONArray(i); if (x != null) f.use[i] = new String[] {x.getString(0), x.getString(1)}; else good &= u.getInt(i) == 0; }
            if (!good || u.length() != LANES) return new Oficina(seed);
            JSONObject c = o.optJSONObject("cola");         // guardado de versão antiga não tem
            for (java.util.Iterator<String> k = c == null ? new ArrayList<String>().iterator() : c.keys(); k.hasNext(); ) {
                String key = k.next();
                JSONArray v = c.optJSONArray(key), l = v == null ? null : v.optJSONArray(1);
                if (l == null || !(v.opt(0) instanceof String) || l.length() > STICK) continue;
                Coat x = new Coat(); x.style = v.getString(0);
                for (int i = 0; i < l.length(); i++) { JSONArray s = l.optJSONArray(i); if (s == null || s.length() != 5) { x = null; break; } x.list.add(new Sticker(s.getString(0), s.getInt(1), s.getInt(2), s.getInt(3), s.getInt(4))); }
                if (x != null) f.cola.put(key, x);
            }
            return f;
        } catch (JSONException e) { System.err.println("Guitarrero: oficina ignorada: " + e); return new Oficina(seed); }
    }
    @Override public String toString() {
        StringBuilder s = new StringBuilder("{\"v\":1,\"seed\":" + seed + ",\"n\":" + n + ",\"dry\":" + dry + ",\"day\":" + day + ",\"run\":" + run + ",\"tem\":[");
        for (int i = 0; i < tem.size(); i++) { s.append(i > 0 ? ",[" : "["); Life.quote(s, tem.get(i)); s.append(',').append(many.get(i)).append(']'); }
        s.append("],\"use\":[");
        for (int i = 0; i < LANES; i++) { if (i > 0) s.append(','); if (use[i] == null) s.append('0'); else { s.append('['); Life.quote(s, use[i][0]); s.append(','); Life.quote(s, use[i][1]); s.append(']'); } }
        s.append("],\"cola\":{");
        int n = 0;
        for (java.util.Map.Entry<String, Coat> e : cola.entrySet()) {
            if (n++ > 0) s.append(',');
            Life.quote(s, e.getKey()); s.append(":["); Life.quote(s, e.getValue().style); s.append(",[");
            for (int i = 0; i < e.getValue().list.size(); i++) { Sticker a = e.getValue().list.get(i); s.append(i > 0 ? ",[" : "["); Life.quote(s, a.beast); s.append(',').append(a.x).append(',').append(a.y).append(',').append(a.size).append(',').append(a.turn).append(']'); }
            s.append("]]");
        }
        return s.append("}}").toString();
    }

    /** Tem a peça: caiu num sorteio, é da casa ou veio de uma conquista (got). */
    boolean has(Table t, Collection<String> got, String id) {
        if (t.home.contains(id) || tem.contains(id)) return true;
        for (String g : got) if (t.sure(g).equals(id)) return true;
        return false;
    }
    private Got add(Table t, Collection<String> got, String id) {      // a repetida fica guardada, para juntar
        boolean fresh = !has(t, got, id);
        int i = tem.indexOf(id);
        if (i >= 0) many.set(i, many.get(i) + 1); else { tem.add(id); many.add(fresh ? 1 : 2); }      // a primeira de uma peça da casa ou de conquista já é repetida
        return new Got(id, fresh);
    }
    private static int hash(int x) { x ^= x >>> 16; x *= 0x7feb352d; x ^= x >>> 15; x *= 0x846ca68b; return x ^ x >>> 16; }
    private int roll(int m) { return (int) ((hash(seed ^ ++n * 0x9e3779b1) & 0xffffffffL) % m); }
    private Got pick(Table t, Collection<String> got, int rar, boolean lack) {
        List<Piece> pool = new ArrayList<>();
        for (Piece p : t.all) if (p.rar == rar && !(lack && has(t, got, p.id))) pool.add(p);
        return pool.isEmpty() ? pick(t, got, rar, false) : add(t, got, pool.get(roll(pool.size())).id);
    }
    /** Um sorteio: a raridade, pelas chances da mesa, e uma peça dela. Passados tantos sem rara, a próxima é rara ou lendária. */
    Got draw(Table t, Collection<String> got) {
        int sum = 0, base = dry >= t.safe - 1 ? t.odds[0] + t.odds[1] : 0, r = 0;
        for (int o : t.odds) sum += o;
        int k = base + roll(sum - base);
        while (k >= t.odds[r]) k -= t.odds[r++];
        dry = r >= 2 ? 0 : dry + 1;
        return pick(t, got, r, false);
    }
    /** Quantos sorteios as estrelas de uma música rendem: um por melhorar, dois por chegar às cinco. */
    static int shine(int old, int now) { return now <= old ? 0 : now >= 5 ? 2 : 1; }
    /** Depois de uma partida: quantos sorteios ela rende. met: metas cumpridas agora; stars: os das estrelas (shine); best: a maior sequência, que rende uma vez por dia em cada marca. */
    int rolls(Table t, int today, int met, int stars, int best) {
        if (day != today) { day = today; run = 0; }
        int r = 0;
        for (int s : t.runs) if (best >= s) r++;
        int more = Math.max(0, r - run);
        run = Math.max(run, r);
        return met + Math.max(0, stars) + more;
    }
    int many(String id) { int i = tem.indexOf(id); return i < 0 ? 0 : many.get(i); }
    /** Quantas repetidas de uma raridade há para juntar. */
    int spare(Table t, int rar) {
        int s = 0;
        for (int i = 0; i < tem.size(); i++) { Piece p = t.piece(tem.get(i)); if (p != null && p.rar == rar) s += extra(i); }
        return s;
    }
    private int extra(int i) { String id = tem.get(i); return many.get(i) - Math.max(1, id.startsWith("a.") ? stuck(id.substring(2)) : 0); }      // o que está colado não se junta
    /** Junta repetidas de uma raridade numa peça da seguinte, das que faltam enquanto faltar; as lendárias, em outra lendária. null: não há o bastante. */
    Got melt(Table t, Collection<String> got, int rar) {
        if (spare(t, rar) < t.fuse) return null;
        int left = t.fuse;
        for (int i = 0; i < tem.size(); i++) { Piece p = t.piece(tem.get(i)); if (p != null && p.rar == rar) { int k = Math.min(left, extra(i)); many.set(i, many.get(i) - k); left -= k; } }
        return pick(t, got, Math.min(3, rar + 1), true);
    }
    /** Peças ganhas em outro aparelho da mesma conta. */
    boolean join(Table t, Collection<String> ids) {
        boolean more = false;
        for (Piece p : t.all) if (ids.contains(p.id) && !tem.contains(p.id)) { tem.add(p.id); many.add(1); more = true; }
        return more;
    }

    /** O que a cor usa de verdade: {selo, estilo}, ou null, o botão da casa. Peça que a pessoa não tem não aparece. */
    String[] worn(Table t, Collection<String> got, int lane) { String[] u = use[lane]; return u != null && has(t, got, "s." + u[0]) && has(t, got, "e." + u[1]) ? u : null; }
    /** Põe selo ou estilo (null: não se disse) num botão. all: o estilo vai para a fileira toda. */
    boolean put(Table t, Collection<String> got, int lane, String seal, String style, boolean all) {
        if (seal != null && !has(t, got, "s." + seal) || style != null && !has(t, got, "e." + style)) return false;
        for (int i = 0; i < LANES; i++) {
            if (i != lane && !(all && style != null)) continue;
            String[] u = use[i] != null ? use[i] : new String[] {t.home("s."), t.home("e.")};
            use[i] = new String[] {i == lane && seal != null ? seal : u[0], style != null ? style : u[1]};
        }
        return true;
    }
    /** Volta para o botão da casa: um, ou todos com lane -1. */
    void plain(int lane) { for (int i = 0; i < LANES; i++) if (lane < 0 || lane == i) use[i] = null; }

    /* ---------------------------------------------- pedais e amplificadores (#206): o estilo e até STICK adesivos em cada um */

    /** Quantos adesivos deste bicho estão colados, em todas as peças. */
    int stuck(String beast) { int n = 0; for (Coat c : cola.values()) for (Sticker a : c.list) if (a.beast.equals(beast)) n++; return n; }
    /** Quantos sobram na coleção para colar: cada um só está num lugar por vez. */
    int loose(Table t, Collection<String> got, String beast) { return (has(t, got, "a." + beast) ? Math.max(1, many("a." + beast)) : 0) - stuck(beast); }
    /** Como a peça fica. style e beast: os da casa; o bicho dela aparece enquanto nada foi colado. null: tudo como veio. */
    Coat dressed(Table t, Collection<String> got, String key, String style, String beast) { return dressed(t, got, key, style, beast, 100); }
    /** size: o tamanho do bicho da casa. */
    Coat dressed(Table t, Collection<String> got, String key, String style, String beast, int size) {
        Coat c = cola.get(key), out = new Coat();
        if (c == null) return null;
        if (has(t, got, "e." + c.style)) out.style = c.style;
        for (Sticker a : c.list) if (has(t, got, "a." + a.beast)) out.list.add(a);
        if (out.style.isEmpty() && out.list.isEmpty()) return null;
        if (out.style.isEmpty()) out.style = style;
        if (out.list.isEmpty()) out.list.add(new Sticker(beast, 0, 0, size, 0));
        return out;
    }
    private Coat slot(String key) { Coat c = cola.get(key); if (c == null) cola.put(key, c = new Coat()); return c; }
    private void tidy(String key) { Coat c = cola.get(key); if (c != null && c.style.isEmpty() && c.list.isEmpty()) cola.remove(key); }
    /** Troca o estilo da peça; vazio volta ao da casa. */
    boolean coat(Table t, Collection<String> got, String key, String style) { if (!style.isEmpty() && !has(t, got, "e." + style)) return false; slot(key).style = style; tidy(key); return true; }
    /** Cola um adesivo, por cima dos outros. -> o lugar dele na lista, ou -1: não coube ou não há solto. */
    int glue(Table t, Collection<String> got, String key, String beast, int x, int y, int size, int turn) {
        Coat c = cola.get(key);
        if (c != null && c.list.size() >= STICK || loose(t, got, beast) < 1) return -1;
        c = slot(key); c.list.add(new Sticker(beast, x, y, size, turn));
        return c.list.size() - 1;
    }
    private boolean on(String key, int i) { Coat c = cola.get(key); return c != null && i >= 0 && i < c.list.size(); }
    void shift(String key, int i, int x, int y, int size, int turn) { if (on(key, i)) { List<Sticker> l = cola.get(key).list; l.set(i, new Sticker(l.get(i).beast, x, y, size, turn)); } }
    /** Descola: ele volta para a coleção. */
    void peel(String key, int i) { if (on(key, i)) { cola.get(key).list.remove(i); tidy(key); } }
    /** Põe por cima dos outros. */
    void lift(String key, int i) { if (on(key, i)) { List<Sticker> l = cola.get(key).list; l.add(l.remove(i)); } }
}
