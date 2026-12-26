package br.guitarrero;

import java.io.File;
import java.nio.ByteBuffer;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Etiquetas dos arquivos e abas: o mesmo roteiro da web (tests/tags_test.mjs), e a organização pela tela. */
final class TagsCheck {
    static void run(File script, File out) throws Exception {
        JSONObject all = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        JSONArray f = all.getJSONArray("files"), w = all.getJSONArray("words"), g = all.getJSONArray("group");
        byte[] tagged = null;
        for (int i = 0; i < f.length(); i++) {
            JSONObject o = f.getJSONObject(i);
            byte[] b = java.util.Base64.getDecoder().decode(o.getString("data"));
            if (i == 0) tagged = b;
            String got = new JSONArray(Tags.read(ByteBuffer.wrap(b), o.getString("name"))).toString();
            Check.must(got.equals(o.getJSONArray("want").toString()), "etiqueta " + i + " " + o.getString("name") + ": " + got + " x " + o.getJSONArray("want"));
        }
        for (int i = 0; i < w.length(); i++) {
            JSONArray x = w.getJSONArray(i);
            String s = x.getString(0), got = Tags.fold(s) + "|" + Tags.lead(s) + "|" + Tags.family(s);
            Check.must(got.equals(x.getString(1) + "|" + x.getString(2) + "|" + x.getString(3)), "palavra " + s + ": " + got);
        }
        for (int i = 0; i < g.length(); i++) {
            List<Studio.Item> l = new ArrayList<>();
            JSONArray s = g.getJSONObject(i).getJSONArray("songs");
            for (int k = 0; k < s.length(); k++) { Studio.Item x = new Studio.Item(); x.artist = s.getJSONObject(k).getString("artist"); x.genre = s.getJSONObject(k).getString("genre"); x.tab = s.getJSONObject(k).getString("tab"); l.add(x); }
            String got = new JSONArray(Tags.places(l, g.getJSONObject(i).getString("by"))).toString();
            Check.must(got.equals(g.getJSONObject(i).getJSONArray("want").toString()), "abas " + i + ": " + got);
        }
        File dir = new File(out, "etiquetas");
        if (dir.exists()) for (File d : new File[] {new File(dir, "charts"), dir}) for (File x : d.listFiles()) x.delete();
        Map<String, String> prefs = new HashMap<>();
        Check.Phone p = Check.phone(dir, prefs);
        File notes = new File("tests/songs/charts/coco-do-lobisomem.json");
        for (int i = 0; i < 3; i++) {                       // de outra pessoa: chegam sem gênero, e o jogo lê do som
            File in = new File(dir, "vem" + i + ".tmp");
            Files.write(in.toPath(), tagged);
            p.g.studio.receive(new JSONObject().put("title", "Música " + i).put("artist", i == 0 ? "ALCEU VALENÇA" : "").put("file", "x" + i + ".mp3|" + i).put("ms", 50000).put("size", tagged.length), in, notes);
        }
        for (Studio.Item x : p.g.studio.list()) x.tab = Studio.TAB;
        p.g.changed(); p.step(16);
        p.tap(300, 87 + 33 + 15);
        p.until(() -> p.g.studio.list().get(2).genre != null && p.g.studio.list().get(2).artist.equals("Alceu Valença"), 16, "ler as etiquetas do som guardado");
        p.step(50); p.step(16);
        Check.must(p.g.lib.categories.containsValue("Alceu Valença") && !p.g.lib.categories.containsValue(Studio.TAB), "aba do artista: " + p.g.lib.categories);
        p.shot("estudio-artista");
        p.tap(320, 324); p.step(16);
        Check.must("genero".equals(prefs.get("ordem")) && p.g.lib.categories.containsValue("Country"), "aba do gênero: " + p.g.lib.categories);
        p.tap(320, 324); p.step(16);
        Check.must(p.g.lib.categories.containsValue(Studio.TAB) && !p.g.lib.categories.containsValue("Country"), "sem organizar: " + p.g.lib.categories);
        System.out.println("  ok   etiquetas: " + f.length() + " arquivos e " + g.length() + " listas iguais à web; por artista, por gênero e sem organizar");
    }
}
