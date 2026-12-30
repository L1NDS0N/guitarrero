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
            String key = s.getString("key"), beast = s.getString("beast"), did = "null";
            JSONArray at = s.getJSONArray("at");
            int i = s.getInt("i"), kind = s.getInt("kind"), x = at.getInt(0), y = at.getInt(1), size = at.getInt(2), turn = at.getInt(3);
            if (kind < 2) did = "" + f.glue(t, got, key, beast, x, y, size, turn);
            else if (kind == 2) f.shift(key, i, x, y, size, turn);
            else if (kind == 3) f.peel(key, i);
            else if (kind == 4) f.lift(key, i);
            else did = "" + f.coat(t, got, key, s.getString("coat"));
            same(k, "adesivo", s.get("did").toString(), did);
            same(k, "soltos", s.getInt("loose"), f.loose(t, got, beast));
            Oficina.Coat look = f.dressed(t, got, key, "neon", "lacrau");
            StringBuilder now = new StringBuilder();
            if (look != null) { now.append(look.style); for (Oficina.Sticker a : look.list) now.append(' ').append(a.beast).append(',').append(a.x).append(',').append(a.y).append(',').append(a.size).append(',').append(a.turn); }
            same(k, "cara", s.getString("look"), now.toString());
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
    /** A tela, o que cai no fim, a esteira com os botões da pessoa e a falta de internet, deitado e em pé. */
    static void screen() throws Exception {
        for (float[] v : new float[][] {{640, 360}, {800, 360}, {360, 740}}) {
            boolean up = v[1] > v[0];
            java.util.Map<String, String> prefs = new java.util.concurrent.ConcurrentHashMap<>();
            if (up) prefs.put("up", "1");
            Check.high = v[1];
            try {
                int before = Check.Phone.fetched;
                Check.Phone p = new Check.Phone(v[0], prefs, null, true);
                ButtonsScreen s = p.g.skins;
                p.step(16);
                must(Check.Phone.fetched == before && p.g.board != null && s.mine.tem.isEmpty(), "quem usa os botões do jogo não baixa nada");
                Prize.News n = new Prize.News();
                n.got.add(p.g.person.table.mark("cheias")); n.met.add(null); n.met.add(null);
                List<String> won = s.finish(n, 20900, 2, 5, 120);
                must(won.size() == 6 && won.contains("Estilo novo: Neon (lendária)"), "o que caiu: " + won);
                p.g.person.award("cheias");
                must(s.finish(new Prize.News(), 20900, 5, 5, 120).isEmpty() && prefs.get("oficina").contains("\"n\":10"), "a mesma sequência, no mesmo dia, não rende de novo");
                s.join(java.util.Arrays.asList("s.boi", "s.morcego", "e.vitral", "nada"));
                if (up) { p.g.go(Game.Screen.OPTIONS); p.step(16); } else Check.openOptions(p);
                Check.option(p, "skins"); p.step(16);
                must(p.g.screen == Game.Screen.BUTTONS, "abrir: " + p.g.screen);
                PedalCheck.press(p, "Estilo na fileira toda"); piece(p, "Neon"); PedalCheck.press(p, "Estilo na fileira toda");
                tab(p, "Selos"); piece(p, "Boi"); tab(p, "Estilos");
                must(prefs.get("oficina").contains("\"use\":[[\"boi\",\"neon\"],[\"cururu\",\"neon\"]"), "montar: " + prefs.get("oficina"));
                painted(p, 30);
                android.graphics.Bitmap green = p.g.a.skins.get("GEM0"), blue = p.g.a.skins.get("GEM_SP0");
                must(green.getWidth() == 128 && green.getHeight() == 96 && p.g.a.skins.get("PAD0").getHeight() == 128, "tamanho dos desenhos");
                must(tone(green, 8) > 1.2 * tone(green, 16) && tone(blue, 0) > 1.2 * tone(blue, 16), "a cor da pista, e azul no fogo azul");
                settle(p); p.shot("botoes-" + (int) v[0]);
                tab(p, "Sorteios"); p.shot("botoes-sorteios-" + (int) v[0]); tab(p, "Selos"); settle(p); p.shot("botoes-selos-" + (int) v[0]);
                PedalCheck.press(p, "Botão do jogo"); must(!p.g.a.skins.containsKey("GEM0") && p.g.a.skins.size() == 25, "volta o botão do jogo");
                PedalCheck.press(p, "Fechar"); must(p.g.screen == Game.Screen.OPTIONS, "voltar");
                // sem internet: fica o botão do jogo, e a próxima vez tenta de novo
                Check.Phone.cut = true;
                Check.Phone q = new Check.Phone(v[0], prefs, null, true);
                for (int i = 0; i < 800 && !q.g.skins.stuck; i++) { q.step(16); Thread.sleep(10); }
                Thread.sleep(100); must(q.g.skins.stuck && q.g.a.skins.isEmpty(), "sem internet, o botão do jogo: " + q.g.skins.stuck + " " + q.g.a.skins.keySet() + " " + prefs.get("oficina"));
                Check.Phone.cut = false; q.g.skins.open(); painted(q, 25);
            } finally { Check.high = 360; Check.Phone.cut = false; }
        }
        System.out.println("  ok   oficina: a tela, a esteira e a falta de internet, deitado e em pé");
    }
    /** Mais estrelas com menos pontos: contam uma vez só, e ficam no recorde. Sem acertar nada, nada. */
    static void stars() throws Exception {
        java.util.Map<String, String> prefs = new java.util.concurrent.ConcurrentHashMap<>();
        Check.Phone p = new Check.Phone(800, prefs, null, true);
        String key = "best2/coco-do-lobisomem/0/4";
        int[] n = new int[4];
        for (int i = 0; i < 4; i++) {
            if (i == 1) prefs.put(key, "900000 4");
            Prize z = p.g.person.prize;                     // metas do dia já cumpridas: aqui só contam as estrelas
            z.day = Life.today(); z.met.clear(); for (List<Prize.Mark> l : p.g.person.table.goals) for (Prize.Mark m : l) z.met.add(m.id);
            p.step(16); p.g.open("coco-do-lobisomem", 0, 4, 1); p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "começar");
            for (int k = 0; k < 20; k++) p.step(16);
            for (Rules.Note x : p.g.rules.notes) x.st = 1;
            if (i > 0) { p.g.rules.hits = p.g.rules.notes.length; p.g.rules.score = 10; }
            p.snd.pos = 1e7; p.until(() -> p.g.screen == Game.Screen.END, 16, "acabar");
            n[i] = p.g.skins.mine.n;
        }
        must(n[0] == 0 && n[1] == 4 && n[3] == 4, "sorteios das estrelas: " + java.util.Arrays.toString(n));      // dois sorteios, de dois números cada
        must("900000 5".equals(prefs.get(key)), "recorde: " + prefs.get(key));
        Prize.News news = new Prize.News(); news.got.add(p.g.person.table.mark("cheias"));
        p.g.skins.join(java.util.Arrays.asList("e.neon"));
        must(p.g.skins.finish(news, 20900, 0, 0, 0).isEmpty(), "a conquista não anuncia peça que já era da pessoa");
        System.out.println("  ok   oficina: estrelas novas valem uma vez, e a peça que já se tinha não é nova");
    }
    private static double tone(android.graphics.Bitmap b, int shift) { int[] px = new int[40 * 34]; b.getPixels(px, 0, 40, 44, 30, 40, 34); double s = 1; for (int v : px) s += v >> shift & 255; return s; }
    private static void painted(Check.Phone p, int n) throws Exception { for (int i = 0; i < 1500 && p.g.a.skins.size() != n; i++) { p.step(16); Thread.sleep(10); } must(p.g.a.skins.size() == n, "pintados: " + p.g.a.skins.keySet()); }
    private static void settle(Check.Phone p) throws Exception { for (int i = 0; i < 40; i++) { p.step(16); Thread.sleep(20); } }
    private static void tab(Check.Phone p, String name) { for (int i = 0; i < 41; i++) if (PedalCheck.has(p, name + (i > 0 || !name.equals("Sorteios") ? ": " + i : ""))) { PedalCheck.press(p, name + (name.equals("Sorteios") ? "" : ": " + i)); return; } must(false, "sem a aba " + name); }
    /** Toca numa peça da estante, passando as páginas até ela. */
    private static void piece(Check.Phone p, String name) throws Exception {
        ButtonsScreen s = p.g.skins;
        for (int page = 0; page < 8; page++) { if (s.where.containsKey(name)) { float[] at = PedalCheck.screen(p, s.where.get(name)); p.tap(at[0], at[1]); p.step(16); return; } PedalCheck.press(p, ">"); }
        must(false, "sem a peça " + name);
    }
    private static void must(boolean ok, String what) { if (!ok) throw new AssertionError("oficina: " + what); }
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
