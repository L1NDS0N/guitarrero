package br.guitarrero;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONObject;

/** Notas do Estúdio: editar, refazer, voltar atrás, começar em branco, e o que sobra quando algo falha no meio. */
final class StudioCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static String text(File f) throws IOException { return new String(Files.readAllBytes(f.toPath()), "UTF-8"); }
    private static void write(File f, String s) throws IOException { Files.write(f.toPath(), s.getBytes("UTF-8")); }

    /** O roteiro de tests/edit_test.mjs, com as mesmas notas depois de cada passo. */
    static void edit(File script) throws Exception {
        JSONObject o = new JSONObject(text(script));
        must(o.getInt("gen") == Transcriber.GEN, "número do gerador diferente do da web");
        JSONArray all = o.getJSONArray("all");
        int n = 0;
        for (int i = 0; i < all.length(); i++) {
            JSONObject x = all.getJSONObject(i), chart = x.getJSONObject("chart");
            Edit e = Edit.open(chart);
            must(new JSONArray(e.notes).toString().equals(x.getJSONArray("open").toString()), "abrir " + i);
            must(e.close(chart).toString().equals(chart.toString()), "abrir e guardar mudou " + i);
            JSONArray steps = x.getJSONArray("steps");
            for (int k = 0; k < steps.length(); k++, n++) {
                JSONArray s = steps.getJSONArray(k);
                Edit was = e;
                String before = new JSONArray(was.notes).toString();
                switch (s.getString(0)) {
                    case "put": e = e.put(s.getInt(1), s.getInt(2), s.getInt(3), s.getInt(4)); break;
                    case "take": e = e.take(s.getInt(1), s.getInt(2), s.getInt(3)); break;
                    case "move": e = e.move(s.getInt(1), s.getInt(2), s.getInt(3), s.getInt(4)); break;
                    case "stretch": e = e.stretch(s.getInt(1), s.getInt(2), s.getInt(3)); break;
                    case "ease": e = e.ease(); break;
                    default: must(Edit.snap(s.getInt(1), s.getInt(2)) == s.getInt(3), "grade " + s);
                }
                must(new JSONArray(was.notes).toString().equals(before), "a operação mexeu no que recebeu: " + s);
                if (k % 10 == 9) must(new JSONArray(e.notes).toString().equals(x.getJSONArray("want").getJSONArray(k / 10).toString()), "mapa " + i + " diferente da web no passo " + k + ": " + s);
            }
            JSONObject out = e.close(chart);
            must(out.getJSONArray("notes").toString().equals(x.getJSONArray("out").toString()) && Edit.check(out), "arquivo " + i);
            must(new JSONArray(Edit.counts(out)).toString().equals(x.getJSONArray("counts").toString()) && out.getJSONArray("beats").toString().equals(chart.getJSONArray("beats").toString()), "contas " + i);
            must(Edit.counts(Edit.blank(out))[3] == 0 && Edit.check(Edit.blank(out)), "em branco " + i);
        }
        JSONArray c = o.getJSONArray("check");
        for (int i = 0; i < c.length(); i++) must(Edit.check(c.getJSONArray(i).optJSONObject(0)) == c.getJSONArray(i).getBoolean(1), "conferir o mapa " + i);
        JSONArray desks = o.getJSONArray("desks");
        for (int i = 0; i < desks.length(); i++) n += desk(desks.getJSONObject(i), i);
        // O que o editor não conhece (baixo, letra, o que vier) atravessa sem mudar
        JSONObject more = new JSONObject(all.getJSONObject(1).getJSONObject("chart").toString()).put("parts", new JSONObject("{\"bass\":{\"notes\":[[],[],[],[[2500,0,0,1,1,1,1]]],\"outra\":1}}")).put("futuro", new JSONObject("{\"x\":[1.5,null,\"é\"]}"));
        Desk m = new Desk(more);
        must((m.tap(5 * 192, 2, 10) || m.erase()) && m.dirty, "editar");
        JSONObject kept = m.out();
        must(kept.length() == more.length(), "campos a mais ou a menos");
        for (String k : more.keySet()) must(kept.get(k).toString().equals(more.get(k).toString()) == !k.equals("notes"), "editar a guitarra mexeu em " + k);
        System.out.println("  ok   edição: " + n + " passos iguais aos da web, " + c.length() + " mapas conferidos");
    }

    /** A mesa, gesto por gesto: mesma escolha, mesma resposta e, no fim, o mesmo arquivo. */
    private static int desk(JSONObject x, int i) throws Exception {
        JSONObject chart = x.getJSONObject("chart");
        Desk d = new Desk(chart);
        JSONArray steps = x.getJSONArray("steps");
        for (int k = 0; k < steps.length(); k++) {
            JSONArray s = steps.getJSONArray(k);
            boolean r = true;
            switch (s.getString(0)) {
                case "tap": r = d.tap(s.getDouble(1), s.getInt(2), s.getInt(3)); break;
                case "flip": r = d.flip(); break;
                case "erase": r = d.erase(); break;
                case "go": r = d.go(s.getInt(1), s.getInt(2)); break;
                case "nudge": r = d.nudge(s.getInt(1), s.getInt(2)); break;
                case "grow": r = d.grow(s.getInt(1)); break;
                case "pull": d.pull(s.getDouble(1), s.getInt(2)); break;
                case "rub": d.rub(s.getDouble(1)); break;
                case "drop": r = d.drop(); break;
                case "undo": r = d.undo(); break;
                case "redo": r = d.redo(); break;
                case "pick": d.pick(s.getInt(1)); break;
                case "ease": r = d.ease(); break;
                case "div": d.div = s.getInt(1); break;
                default: d.saved(d.out());
            }
            JSONArray now = new JSONArray().put(r).put(d.dirty).put(d.d).put(d.tick).put(d.lane).put(d.atTick()).put(d.atLane()).put(d.note() == null ? JSONObject.NULL : new JSONArray(d.note())).put(d.on()), want = new JSONArray();
            for (int j = s.length() - 9; j < s.length(); j++) want.put(s.get(j));
            must(now.toString().equals(want.toString()), "mesa " + i + ", gesto " + k + " " + s + ": " + now);
        }
        JSONObject out = d.out();
        must(new JSONArray(d.doc.notes).toString().equals(x.getJSONArray("notes").toString()) && out.getJSONArray("notes").toString().equals(x.getJSONArray("out").toString()), "mapa da mesa " + i + " diferente do da web");
        must(Edit.since(out, 9000).getJSONArray("notes").toString().equals(x.getJSONArray("since").toString()) && d.past.size() == x.getInt("past"), "testar daqui " + i);
        JSONArray l = x.getJSONArray("leaps");
        for (int j = 0; j < l.length(); j++) must(Edit.leap(Library.ints(chart.getJSONArray("bars")), l.getJSONArray(j).getInt(0), l.getJSONArray(j).getInt(1)) == l.getJSONArray(j).getInt(2), "compasso " + l.getJSONArray(j));
        return steps.length();
    }

    private static void clean(File d) { File[] l = d.listFiles(); if (l != null) for (File f : l) { clean(f); f.delete(); } }
    private static void copy(File from, File to) throws IOException {
        clean(to); to.mkdirs();
        for (File f : from.listFiles()) if (f.isDirectory()) copy(f, new File(to, f.getName())); else Files.copy(f.toPath(), new File(to, f.getName()).toPath());
    }
    /** Tudo o que está guardado, byte a byte. */
    private static Map<String, String> all(File d) throws IOException {
        Map<String, String> m = new TreeMap<>();
        for (File f : d.listFiles()) if (f.isDirectory()) for (Map.Entry<String, String> e : all(f).entrySet()) m.put(f.getName() + "/" + e.getKey(), e.getValue());
            else m.put(f.getName(), new String(Files.readAllBytes(f.toPath()), "ISO-8859-1"));
        return m;
    }
    private static String chart(File dir) throws Exception { return text(new File(dir, song(dir).getString("chart"))); }
    private static JSONObject song(File dir) throws Exception { return new JSONObject(text(new File(dir, "catalog.json"))).getJSONArray("songs").getJSONObject(0); }

    static void redo(File raw) throws Exception {
        File dir = new File(Check.out, "refazer"), old = new File(Check.out, "refazer-antigo"), cut = new File(Check.out, "refazer-corte");
        clean(dir); dir.mkdirs();
        Map<String, String> prefs = new HashMap<>();
        Check.Phone p = Check.phone(dir, prefs);
        Studio.Decoder ear = p.decoder();
        File in = new File(dir, "entra.tmp");
        Files.copy(new File(raw, "coco-do-lobisomem.raw").toPath(), in.toPath());
        Studio.Item x = p.g.studio.add(in, "Coco", "Zé", Studio.TAB, "coco|1", ear, v -> true);
        String id = x.id;
        JSONObject fresh = new JSONObject(chart(dir));
        must(!x.stale() && x.gen == Transcriber.GEN && x.back.isEmpty(), "música nova já nasce com o gerador de agora");

        // Do jeito que a versão 0.20 deixava: sem número, notas piores, e um acorde que a pessoa corrigiu
        JSONObject was = new JSONObject(fresh.toString());
        for (int d = 0; d < 4; d++) { JSONArray l = was.getJSONArray("notes").getJSONArray(d); while (l.length() > 20 + d) l.remove(l.length() - 1); }
        was.getJSONArray("chords").getJSONArray(1).put(1, "F#dim");
        write(new File(dir, "charts/" + id + ".json"), was.toString());
        write(new File(dir, "catalog.json"), "{\"v\":1,\"lead_ms\":2000,\"silence_ms\":2000,\"categories\":[],\"songs\":[{\"id\":\"" + id + "\",\"title\":\"Coco\",\"artist\":\"Zé\",\"category\":\"Minhas músicas\",\"src\":\"coco|1\",\"length_ms\":"
            + x.length + ",\"notes\":[20,21,22,23],\"chart\":\"charts/" + id + ".json\",\"audio\":\"" + id + ".som\"}]}");
        prefs.put("best2/" + id + "/1/4", "5000 4"); prefs.put("best/" + id + "/1/4", "900 3");
        copy(dir, old);

        // Pela tela: a ficha diz que é antiga; o aviso vem antes, e desistir não muda nada
        p = Check.phone(dir, prefs);
        final Check.Phone w = p;
        w.step(16);
        w.tap(300, 87 + 33 + 15);
        must(w.g.screen == Game.Screen.STUDIO && w.g.studio.list().get(0).stale(), "música antiga reconhecida");
        w.shot("refazer-lista");
        w.tap(550, 232); w.step(16);
        must(w.g.redo.of != null, "abrir o cartão das notas");
        w.shot("refazer-antiga");
        Map<String, String> before = all(dir);
        w.tap(400, 30 + 162); w.step(16);                   // Refazer as notas
        w.shot("refazer-aviso");
        must(!w.g.redo.busy() && all(dir).equals(before), "refez sem avisar");
        w.tap(300, 30 + 262); w.step(16);                   // Deixar como está
        must(!w.g.redo.busy() && all(dir).equals(before), "desistir mudou alguma coisa");
        w.g.key(Game.Key.BACK); w.step(16);
        must(w.g.screen == Game.Screen.STUDIO && w.g.redo.of == null, "voltar fecha só o cartão");
        w.tap(550, 232); w.step(16);
        w.tap(400, 30 + 162); w.step(16);
        w.tap(500, 30 + 262); w.step(16);                   // Refazer e apagar
        w.shot("refazer-andando");
        w.until(() -> !w.g.redo.busy(), 16, "refazer");
        w.step(16);
        w.shot("refazer-pronta");
        JSONObject got = new JSONObject(chart(dir));
        for (String k : new String[] {"beats", "bars", "notes", "solos"}) must(got.get(k).toString().equals(fresh.get(k).toString()), "refazer é diferente de importar de novo: " + k);
        must(got.getJSONArray("chords").toString().equals(was.getJSONArray("chords").toString()), "acorde corrigido se perdeu");
        x = w.g.studio.list().get(0);
        must(!x.stale() && x.rev == 1 && !x.back.isEmpty() && song(dir).getInt("gen") == Transcriber.GEN && x.notes[3] == fresh.getJSONArray("notes").getJSONArray(3).length(), "ficha depois de refazer");
        must(w.g.lib.songs.get(w.g.lib.songs.size() - 1).notes[3] == x.notes[3], "lista de músicas com a conta nova");

        // Recorde: o mapa novo começa do zero; depois de tocar, é dele
        w.tap(400, 30 + 262); w.step(16);                   // Fechar
        w.g.auto = true;
        w.tap(700, 268);                                    // Tocar
        w.until(() -> w.g.screen == Game.Screen.PLAY, 16, "tocar a refeita");
        must(w.g.rules.notes.length == x.notes[1], "a partida usa as notas novas");
        // as notas voltam no meio da partida: o recorde dela não vale para as outras, e "Tocar de novo" abre as que valem
        w.g.studio.undo(w.g.studio.list().get(0)); w.g.changed();
        w.g.auto = false;                                   // o robô já está tocando; o recorde conta como de gente
        while (w.g.screen == Game.Screen.PLAY) w.step(33);
        must(w.g.screen == Game.Screen.END && !w.g.rules.failed(), "fim de jogo, ficou em " + w.g.screen);
        must((w.g.rules.score + " " + w.g.rules.stars()).equals(prefs.get("best2/" + id + "~1/1/4")), "recorde do mapa tocado: " + prefs);
        must("5000 4".equals(prefs.get("best2/" + id + "/1/4")), "o recorde velho não foi levado em conta nem mexido");
        must(chart(dir).equals(was.toString()), "voltar não restaurou byte a byte");
        must(w.g.studio.list().get(0).rev == 2 && !prefs.containsKey("best2/" + id + "~2/1/4") && w.g.studio.list().get(0).stale(), "ficha depois de voltar");
        w.g.restart();
        w.until(() -> w.g.screen == Game.Screen.PLAY, 16, "tocar de novo com outras notas");
        must(w.g.rules.notes.length == 21 && w.g.song.rev == 2, "tocar de novo usou as notas trocadas: " + w.g.rules.notes.length);
        w.g.pause(); w.step(16);

        // Mudar de ideia: as novas voltam inteiras; corrigir um acorde vale para as duas versões
        w.g.studio.undo(w.g.studio.list().get(0));
        must(chart(dir).equals(got.toString()), "as novas não voltaram inteiras");
        Library l = new Library(w);
        Library.Chart c = l.chart(l.songs.get(l.songs.size() - 1));
        c.raw.name[0] = "Bb7";
        w.g.studio.chords(id, c.raw);
        w.g.studio.undo(w.g.studio.list().get(0));
        must(new JSONObject(chart(dir)).getJSONArray("chords").getJSONArray(0).getString(1).equals("Bb7"), "correção de acorde se perdeu ao voltar");
        must(new JSONObject(chart(dir)).getJSONArray("notes").toString().equals(was.getJSONArray("notes").toString()), "notas de antes");
        must(new File(dir, "charts").list().length == 2, "sobrou versão velha: " + java.util.Arrays.toString(new File(dir, "charts").list()));

        // As mesmas telas no aparelho mais estreito
        copy(old, cut);
        Check.studioDir = cut;
        final Check.Phone n;
        try { n = new Check.Phone(640, new HashMap<>(), null, true); } finally { Check.studioDir = null; }
        n.step(16); n.tap(300, 87 + 33 + 15);
        n.shot("refazer-lista-640");
        n.tap(420, 232); n.step(16); n.shot("refazer-antiga-640");
        n.tap(320, 30 + 162); n.step(16); n.shot("refazer-aviso-640");
        n.tap(420, 30 + 262); n.step(16);
        n.until(() -> !n.g.redo.busy(), 16, "refazer a 640"); n.step(16); n.shot("refazer-pronta-640");
        n.tap(320, 30 + 210); n.step(16); n.shot("voltar-aviso-640");
        n.tap(420, 30 + 262); n.step(16); n.shot("voltou-640");
        must(chart(cut).equals(was.toString()), "voltar pela tela");

        broken(old, cut, id, ear, fresh);
        blank(raw, ear);
        System.out.println("  ok   refazer: igual a importar de novo, volta byte a byte, recorde por mapa, falha e interrupção não perdem nada");
    }

    /** Falha de gravação e queda em cada ponto da troca. */
    private static void broken(File old, File dir, String id, Studio.Decoder ear, JSONObject fresh) throws Exception {
        Map<String, String> want = all(old);
        // parar, som que não abre, e disco cheio nos dois arquivos que a troca grava (uma pasta no lugar do arquivo faz a gravação falhar)
        for (String how : new String[] {"parar no meio", "parar no fim", "som ilegível", "charts/" + id + ".1.json.novo", "catalog.json.novo"}) {
            copy(old, dir);
            Studio s = new Studio(dir);
            Studio.Item x = s.list().get(0);
            boolean disk = how.endsWith(".novo"), failed = false;
            if (disk) { new File(dir, how).mkdirs(); write(new File(dir, how + "/x"), "x"); }
            try { s.redo(x, how.startsWith("som") ? (f, p) -> { throw new Transcriber.Refused("não abriu"); } : ear, v -> how.endsWith("fim") ? v < 1 : !how.startsWith("parar") || v < 0.8f); }
            catch (Transcriber.Refused | IOException e) { failed = true; }
            if (disk) clean(new File(dir, how));
            new File(dir, how).delete();
            must(failed && all(dir).equals(want), how + ": mudou o que estava guardado");
            must(x.rev == 0 && x.back.isEmpty() && x.notes[3] == 23 && x.stale(), how + ": a ficha na memória mudou");
            s.redo(x, ear, v -> true);                      // e dá para tentar de novo em seguida
            must(new JSONObject(chart(dir)).getJSONArray("notes").toString().equals(fresh.getJSONArray("notes").toString()), how + ": tentar de novo");
        }
        // Voltar com o disco cheio também não muda nada
        Map<String, String> now = all(dir);
        Studio s = new Studio(dir);
        new File(dir, "catalog.json.novo/x").mkdirs();
        boolean failed = false;
        try { s.undo(s.list().get(0)); } catch (IOException e) { failed = true; }
        clean(new File(dir, "catalog.json.novo")); new File(dir, "catalog.json.novo").delete();
        must(failed && all(dir).equals(now) && s.list().get(0).rev == 1, "voltar com o disco cheio");

        // O aparelho desliga: notas novas pela metade, inteiras mas sem o catálogo, e o catálogo pela metade
        JSONObject after = new JSONObject(text(new File(dir, "catalog.json")));
        for (int k = 0; k < 3; k++) {
            copy(old, dir);
            write(new File(dir, "charts/" + id + ".1.json" + (k == 0 ? ".novo" : "")), k == 0 ? "{\"v\":1,\"bea" : fresh.toString());
            if (k == 2) write(new File(dir, "catalog.json.novo"), after.toString().substring(0, 90));
            s = new Studio(dir);
            must(all(dir).equals(want) && s.list().size() == 1 && s.list().get(0).notes[3] == 23, "queda no ponto " + k);
        }
        // Catálogo novo já valendo, com a sobra da versão velha por apagar
        copy(old, dir);
        write(new File(dir, "charts/" + id + ".1.json"), fresh.toString());
        write(new File(dir, "catalog.json"), after.toString());
        write(new File(dir, "charts/" + id + ".9.json"), "{}");
        s = new Studio(dir);
        must(s.list().get(0).rev == 1 && !s.list().get(0).back.isEmpty() && !new File(dir, "charts/" + id + ".9.json").exists() && new File(dir, "charts").list().length == 2, "queda depois da troca");

        // O arquivo das notas sumiu: a música fica, sem notas, e dá para refazer
        copy(old, dir);
        new File(dir, "charts/" + id + ".json").delete();
        s = new Studio(dir);
        must(s.list().size() == 1 && s.list().get(0).empty() && new File(dir, id + ".som").isFile(), "a música se perdeu junto com as notas");
        s.redo(s.list().get(0), ear, v -> true);
        must(!s.list().get(0).empty() && s.list().get(0).back.isEmpty(), "refazer sem notas de antes");
        // Catálogo ilegível: nada é apagado nem gravado por cima
        write(new File(dir, "catalog.json"), "{\"v\":1,\"songs\":[{");
        now = all(dir);
        s = new Studio(dir);
        failed = false;
        try { s.save(); } catch (IOException e) { failed = true; }
        must(failed && all(dir).equals(now), "gravou por cima de um catálogo que não abriu");

        // O aplicativo foi reaberto no meio: a conversão do anterior não pisa no que o novo guardou
        copy(old, dir);
        Studio first = new Studio(dir), second = new Studio(dir);
        second.list().get(0).title = "Nome novo"; second.save();
        now = all(dir);
        failed = false;
        try { first.redo(first.list().get(0), ear, v -> true); } catch (IOException e) { failed = true; }
        must(failed && all(dir).equals(now), "o estúdio anterior gravou por cima do novo");
        // Apagada no meio da conversão: não volta
        Studio.Item x = second.list().get(0);
        boolean[] once = {false};
        failed = false;
        try { second.redo(x, ear, v -> { if (v > 0.7f && !once[0]) { once[0] = true; try { second.remove(x); } catch (IOException e) { throw new RuntimeException(e); } } return true; }); } catch (IOException e) { failed = true; }
        must(failed && second.list().isEmpty() && dir.listFiles().length == 2 && new File(dir, "charts").list().length == 0, "música apagada voltou");
    }

    /** Em branco: guardada, mas fora da partida; ao ganhar notas, entra. */
    private static void blank(File raw, Studio.Decoder ear) throws Exception {
        File dir = new File(Check.out, "em-branco");
        clean(dir); dir.mkdirs();
        Check.Phone p = Check.phone(dir, new HashMap<>());
        int songs = p.g.lib.songs.size();
        File in = new File(dir, "entra.tmp");
        Files.copy(new File(raw, "baiao-do-quintal.raw").toPath(), in.toPath());
        Studio.Item x = p.g.studio.add(in, "Rascunho", "", "Só dela", "b|1", ear, v -> true, true);
        JSONObject c = new JSONObject(chart(dir));
        must(x.empty() && Edit.check(c) && c.getJSONArray("beats").length() > 40 && c.getJSONArray("chords").length() > 2, "em branco tem batidas e acordes");
        p = Check.phone(dir, new HashMap<>());
        must(p.g.lib.songs.size() == songs && !p.g.lib.categories.containsValue("Só dela") && p.g.studio.list().size() == 1, "música sem notas entrou na partida");
        p.step(16); p.tap(300, 87 + 33 + 15);
        p.shot("em-branco");
        p.tap(700, 268); p.step(16);
        must(p.g.screen == Game.Screen.STUDIO, "tocou uma música sem notas");
        p.tap(550, 232); p.step(16);
        p.shot("em-branco-cartao");
        p.g.redo.of = null;
        // a pessoa põe notas: entra na partida, e a de antes não é guardada vazia
        x = p.g.studio.list().get(0);
        Edit e = Edit.open(c).put(3, 768, 1, 0).put(3, 960, 6, 96);
        p.g.studio.notes(x, e.close(c)); p.g.changed(); p.step(16);
        must(p.g.lib.songs.size() == songs + 1 && x.hand && x.back.isEmpty() && x.rev == 1, "notas da pessoa");
        Library.Song s = p.g.lib.songs.get(songs);
        must(p.g.lib.chart(s).notes(3, 5).length == 2 && s.notes[1] == 0, "duas notas no Expert");
        p.g.song = s; p.g.begin(); p.step(16);
        must(p.g.screen != Game.Screen.LOADING, "abriu uma dificuldade vazia");
        // refazer guarda o que a pessoa fez; editar de novo mantém a gerada para voltar
        String hers = chart(dir);
        p.g.studio.redo(x, ear, v -> true);
        must(!x.hand && x.backHand && x.notes[3] > 50, "refazer por cima das notas da pessoa");
        p.g.studio.undo(x);
        must(chart(dir).equals(hers) && x.hand, "as notas da pessoa voltam");
        p.g.studio.notes(x, e.put(3, 1152, 1, 0).close(c));
        must(x.notes[3] == 3 && !x.back.isEmpty() && x.backGen == Transcriber.GEN && !x.backHand, "a gerada continua guardada");
        must(new File(dir, "charts").list().length == 2, "sobras");
    }
}
