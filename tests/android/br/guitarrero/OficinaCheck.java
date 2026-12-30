package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** A coleção da Oficina: o roteiro da web, passo a passo. */
final class OficinaCheck {
    static String text(String f) throws Exception { return new String(Files.readAllBytes(new File(f).toPath()), "UTF-8"); }
    static void rules(File script) throws Exception {
        Oficina.Table t = new Oficina.Table(text("shared/oficina.json"));
        JSONObject o = new JSONObject(text(script.getPath()));
        Oficina f = new Oficina(o.getInt("seed"));
        JSONArray steps = o.getJSONArray("steps");
        for (int k = 0; k < steps.length(); k++) {
            JSONObject s = steps.getJSONObject(k), want = s.getJSONObject("want");
            List<String> got = words(s.getJSONArray("got")), won = new ArrayList<>();
            for (int n = f.rolls(t, s.getInt("day"), s.getInt("met"), Oficina.shine(s.getInt("old"), s.getInt("now")), s.getInt("best")); n > 0; n--) won.add(tag(f.draw(t, got)));
            same(k, "sorteios", words(want.getJSONArray("won")), won);
            same(k, "junta", want.getString("fused"), tag(f.melt(t, got, s.getInt("rar"))));
            f.join(t, words(s.getJSONArray("join")));
            same(k, "pôs", want.getBoolean("ok"), f.put(t, got, s.getInt("lane"), s.isNull("seal") ? null : s.getString("seal"), s.isNull("style") ? null : s.getString("style"), s.getBoolean("all")));
            if (s.has("plain")) f.plain(s.getInt("plain"));
            for (int r = 0; r < 4; r++) same(k, "repetidas", want.getJSONArray("spare").getInt(r), f.spare(t, r));
            for (int l = 0; l < Oficina.LANES; l++) { String[] u = f.worn(t, got, l); same(k, "botão " + l, want.getJSONArray("worn").getString(l), u == null ? "" : u[0] + "+" + u[1]); }
            same(k, "guardado", s.getString("state"), f.toString());
            f = Oficina.read(f.toString(), 0);
        }
        for (String bad : new String[] {"lixo", "{}", "{\"v\":1,\"seed\":1,\"n\":-1,\"dry\":0,\"day\":0,\"run\":0,\"tem\":[],\"use\":[0,0,0,0,0,0]}"}) same(0, "estragado", new Oficina(4).toString(), Oficina.read(bad, 4).toString());
        System.out.println("  ok   oficina: " + steps.length() + " passos iguais à web");
    }
    /** O motor convertido dá os mesmos pontos que o da web. */
    static void paint(File script, byte[] data) throws Exception {
        JSONObject o = new JSONObject(text(script.getPath()));
        byte[] gray = java.util.Base64.getDecoder().decode(o.getString("px"));
        int[] px = new int[gray.length];
        for (int i = 0; i < px.length; i++) px[i] = 0xff000000 | (gray[i] & 255) << 16;
        Oficina.Table t = new Oficina.Table(text("shared/oficina.json"));
        long ms = 0;
        for (int round = 0; round < 2; round++) {           // a segunda vez, com a memória solta e aberta de novo
            Pintor p = new Pintor(data);
            p.use(o.getInt("w"), o.getInt("h"), Pintor.relief(px, o.getInt("wide"), o.getInt("w"), o.getInt("h")));
            for (int i = 0; i < 20; i++) {
                long at = System.nanoTime();
                Pintor.Pic[] f = p.faces(i, Pintor.LANES[i % 7]), all = {f[0], f[1], p.wave(t.all.get(i).wave, Pintor.LANES[i % 7]), p.chip(64, i, 0, 0)};
                if (round > 0) ms += System.nanoTime() - at;
                for (int k = 0; k < 4; k++) same(i, "pintura " + k, o.getJSONArray("paints").getJSONArray(i).getString(k), sum(all[k]));
            }
            p.close();
            if (Tinta.M != null) throw new AssertionError("oficina: a memória do motor ficou presa");
        }
        System.out.println("  ok   oficina: 20 estilos com os mesmos pontos da web, " + ms / 20000000 + " ms cada");
    }
    private static String sum(Pintor.Pic p) throws Exception {
        java.security.MessageDigest d = java.security.MessageDigest.getInstance("SHA-256");
        byte[] b = new byte[p.px.length * 4];
        for (int i = 0; i < p.px.length; i++) { int v = p.px[i]; b[i * 4] = (byte) (v >> 16); b[i * 4 + 1] = (byte) (v >> 8); b[i * 4 + 2] = (byte) v; b[i * 4 + 3] = (byte) (v >>> 24); }
        StringBuilder s = new StringBuilder();
        for (byte x : d.digest(b)) s.append(String.format("%02x", x));
        return s.toString();
    }
    private static String tag(Oficina.Got g) { return g == null ? "" : g.id + (g.fresh ? 1 : 0); }
    private static List<String> words(JSONArray a) throws Exception { List<String> l = new ArrayList<>(); for (int i = 0; i < a.length(); i++) l.add(a.getString(i)); return l; }
    private static void same(int k, String what, Object want, Object got) { if (!want.equals(got)) throw new AssertionError("oficina, passo " + k + ", " + what + ": " + want + " x " + got); }
}
