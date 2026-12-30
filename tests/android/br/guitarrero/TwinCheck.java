package br.guitarrero;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONObject;

/** O segundo gerador (#159): fazer o mapa dele, trocar entre os dois, e nada do de sempre mudar, nem notas nem recordes. As contas dele são da web (tests/cura_test.mjs). */
final class TwinCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static Map<String, String> all(File d) throws IOException { Map<String, String> m = new TreeMap<>(); for (File f : d.listFiles()) if (f.isDirectory()) { for (Map.Entry<String, String> e : all(f).entrySet()) m.put(f.getName() + "/" + e.getKey(), e.getValue()); } else m.put(f.getName(), new String(Files.readAllBytes(f.toPath()), "ISO-8859-1")); return m; }

    static void run(File raw) throws Exception {
        File dir = new File(Check.out, "gerador"), cut = new File(Check.out, "gerador-corte");
        StudioCheck.clean(dir); dir.mkdirs();
        Map<String, String> prefs = new HashMap<>();
        Check.Phone p = Check.phone(dir, prefs);
        File in = new File(dir, "entra.tmp");
        Files.copy(new File(raw, "coco-do-lobisomem.raw").toPath(), in.toPath());
        String id = p.g.studio.add(in, "Coco", "Zé", Studio.TAB, "coco|1", p.decoder(), v -> true).id, mine = StudioCheck.chart(dir);
        prefs.put("best2/" + id + "/1/4", "5000 4");
        StudioCheck.copy(dir, cut);

        // Pela tela: o botão no cartão das notas, a fila, e o mapa novo já em uso
        for (int vw : new int[] {800, 640}) {
            File at = vw == 800 ? dir : new File(Check.out, "gerador-640");
            if (vw == 640) StudioCheck.copy(cut, at);
            Check.studioDir = at;
            final Check.Phone q;
            try { q = new Check.Phone(vw, vw == 800 ? prefs : new HashMap<>(), null, true); } finally { Check.studioDir = null; }
            q.step(16); q.g.visit("notas " + id); q.step(16);
            must(q.g.redo.of != null, "abrir o cartão"); q.shot("gerador-cartao-" + vw);
            q.hold = true; q.tap(vw / 2 - 100, 30 + 262); q.step(16); q.shot("gerador-fazendo-" + vw);      // a conversão espera a foto: numa máquina cheia, ela acabaria antes
            must(q.g.redo.busy(), "o pedido entrou na fila"); q.hold = false;
            q.until(() -> !q.g.redo.busy(), 16, "fazer o mapa da IA"); q.step(16); q.shot("gerador-pronto-" + vw);
            Studio.Item x = q.g.studio.find(id);
            must(x.maker == Studio.MAKER && x.rev == 1 && x.twin.rev == 0 && x.twin.maker == 0 && q.by.toString().equals("[guitarra]"), "o mapa da IA em uso: " + x.maker + " " + x.rev + q.by);
            must(q.told.get(0).startsWith("Mapa da IA pronto"), "aviso: " + q.told);
            must(!StudioCheck.chart(at).equals(mine) && new String(Files.readAllBytes(new File(at, x.twin.chart).toPath()), "UTF-8").equals(mine), "o de sempre ficou byte a byte");
            q.tap(vw / 2 - 100, 30 + 262); q.step(16); q.shot("gerador-de-sempre-" + vw);
            must(x.maker == 0 && x.rev == 0 && x.map().equals(id) && StudioCheck.chart(at).equals(mine) && x.twin.maker == Studio.MAKER, "voltar ao de sempre");
        }
        must("5000 4".equals(prefs.get("best2/" + id + "/1/4")), "o recorde mudou: " + prefs);

        // Reabrir, corrigir um acorde, trocar de instrumento e refazer: cada mapa continua com o que é dele
        Studio s = new Studio(dir);
        Studio.Item x = s.list().get(0);
        must(x.twin != null && x.twin.maker == Studio.MAKER && x.top == 1 && new File(dir, "charts").list().length == 2, "reabrir perdeu o outro mapa");
        s.twin(x);
        JSONObject ia = new JSONObject(StudioCheck.chart(dir));
        Library.Chart c = new Library.Chart();
        JSONArray l = ia.getJSONArray("chords");
        c.raw = new Chords(new int[l.length()], new String[l.length()]);
        for (int i = 0; i < l.length(); i++) { c.raw.ms[i] = l.getJSONArray(i).getInt(0); c.raw.name[i] = i == 1 ? "Bb7" : l.getJSONArray(i).getString(1); }
        s.chords(id, c.raw); s.twin(x);
        must(new JSONObject(StudioCheck.chart(dir)).getJSONArray("chords").getJSONArray(1).getString(1).equals("Bb7"), "o acorde corrigido vale para os dois");
        s.twin(x);
        s.addPart(x, "baixo", p.decoder(), (v, w) -> true); s.use(x, "baixo");
        must(x.maker == 0 && x.twin == null && x.others.get("guitarra").maker == Studio.MAKER && x.others.get("guitarra").twin.rev == 0, "o baixo não tem mapa da IA");
        s = new Studio(dir); x = s.list().get(0);
        s.use(x, "guitarra");
        must(x.maker == Studio.MAKER && x.rev == 1 && x.twin.rev == 0 && new JSONObject(StudioCheck.chart(dir)).getJSONArray("notes").toString().equals(ia.getJSONArray("notes").toString()), "voltar à guitarra");
        x.gen = 2; p.by.clear();
        must(s.update(x, p.decoder(), (v, w) -> true, false) && p.by.toString().equals("[guitarra]") && x.maker == Studio.MAKER && x.rev == 2 && x.twin.rev == 0 && x.backRev == 1, "atualizar o mapa da IA é com o gerador dela: " + p.by + x.rev);
        s.twin(x);
        JSONObject own = new JSONObject(StudioCheck.chart(dir));
        must(own.getJSONArray("notes").toString().equals(new JSONObject(mine).getJSONArray("notes").toString()) && x.rev == 0 && x.next() == 3, "o de sempre atravessou tudo igual");
        s.remove(x);
        must(new File(dir, "charts").list().length == 0, "apagar a música leva os dois mapas");

        // Parar, sem internet e disco cheio: nada muda
        Map<String, String> was = all(cut);
        for (String how : new String[] {"parar", "offline", "catalog.json.novo", "charts/" + id + ".1.json.novo"}) {
            Studio t = new Studio(cut);
            boolean disk = how.endsWith(".novo"), failed = false;
            if (disk) new File(cut, how + "/x").mkdirs();
            p.offline = how.equals("offline");
            try { t.addTwin(t.list().get(0), p.decoder(), (v, w) -> !how.equals("parar") || v < 0.8f); } catch (IOException | Transcriber.Refused e) { failed = true; }
            p.offline = false;
            if (disk) { StudioCheck.clean(new File(cut, how)); new File(cut, how).delete(); }
            must(failed && all(cut).equals(was) && t.list().get(0).twin == null && t.list().get(0).maker == 0, how + ": mudou o que estava guardado");
        }
        System.out.println("  ok   segundo gerador: fazer, trocar, reabrir e atualizar, com o mapa e os recordes de sempre intactos");
    }
}
