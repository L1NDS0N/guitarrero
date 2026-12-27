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
        JSONArray tracks = o.getJSONArray("tracks");
        for (int i = 0; i < tracks.length(); i++) n += tracks(tracks.getJSONObject(i), i);
        JSONArray recs = o.getJSONArray("recs");
        for (int i = 0; i < recs.length(); i++) n += recorded(recs.getJSONObject(i), i);
        JSONArray finds = o.getJSONArray("finds"), mine = new JSONArray();
        Library.Song of = new Library.Song();
        of.title = finds.getJSONObject(0).getString("title"); of.artist = finds.getJSONObject(0).getString("artist");
        for (Lyrics.Found f : Lyrics.found(finds.getJSONArray(1), of, 60)) mine.put(new JSONArray().put(f.text).put(f.synced).put(f.off).put(f.first).put(Lyrics.apart(f.off)));
        must(mine.toString().equals(finds.getJSONArray(2).toString()), "letras achadas: " + mine);
        must(new JSONArray(Rec.STRINGS).toString().equals(o.getJSONArray("strings").toString()), "cordas de cada botão");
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
                case "copy": { int c = d.copy(s.getInt(1)); must(c == s.getInt(2), "copiar " + s); s.put(2, true); break; }
                case "paste": r = d.paste(); break;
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

    /** Gravar tocando: dos mesmos apertos, as mesmas notas, e a mesma mesa ao trocar e ao somar. */
    private static int recorded(JSONObject x, int i) throws Exception {
        Desk d = new Desk(x.getJSONObject("chart"));
        java.util.List<int[]> hits = new java.util.ArrayList<>();
        JSONArray h = x.getJSONArray("hits");
        for (int k = 0; k < h.length(); k++) hits.add(Library.ints(h.getJSONArray(k)));
        d.pick(x.getInt("d"));
        int[][] l = Rec.written(hits, d.doc, x.getInt("div"), x.getInt("from"));
        must(new JSONArray(l).toString().equals(x.getJSONArray("notes").toString()), "gravar " + i + ": " + new JSONArray(l) + "\n" + x.getJSONArray("notes"));
        for (int m = 0; m < 2; m++) {
            int had = d.lay(l, m == 1); boolean did = d.drop();
            String now = new JSONArray().put(had).put(did).put(d.tick).put(d.lane).put(new JSONArray(d.doc.notes[d.d])).toString();
            must(now.equals(x.getJSONArray("laid").getJSONArray(m).toString()), "gravação na mesa " + i + ": " + now);
            d.undo();
        }
        return hits.size();
    }

    /** Acordes, letra e batidas: cada gesto dá a mesma escolha, a mesma resposta e o mesmo arquivo da web. */
    private static int tracks(JSONObject x, int i) throws Exception {
        JSONObject chart = x.getJSONObject("chart");
        Desk d = new Desk(chart);
        JSONArray steps = x.getJSONArray("steps");
        for (int k = 0; k < steps.length(); k++) {
            JSONArray s = steps.getJSONArray(k);
            Object r = true;
            switch (s.getString(0)) {
                case "turn": d.turn(s.getInt(1)); break;
                case "div": d.div = s.getInt(1); break;
                case "ms": d.ms = s.getInt(1); break;
                case "spot": d.spot(s.getDouble(1), s.getInt(2)); break;
                case "walk": d.walk(s.getInt(1)); break;
                case "push": r = d.push(s.getInt(1)); break;
                case "drag": d.drag(s.getDouble(1)); break;
                case "drop": r = d.drop(); break;
                case "undo": r = d.undo(); break;
                case "redo": r = d.redo(); break;
                case "chord": r = d.chord(s.getString(1), s.getBoolean(2)); break;
                case "verse": r = d.verse(s.getString(1), s.getBoolean(2)); break;
                case "remove": r = d.remove(); break;
                case "mark": r = d.mark(s.getInt(1)); break;
                case "align": r = d.align(s.getInt(1)); break;
                case "bring": r = d.bring(s.getString(1), s.getInt(2)); break;
                case "mute": r = d.mute(); break;
                case "meter": r = d.meter(s.getInt(1)); break;
                case "shift": r = d.shift(s.getInt(1)); break;
                case "twice": r = d.twice(); break;
                case "half": r = d.half(); break;
                case "tempo": r = d.tempo(Library.ints(s.getJSONArray(1)), s.getBoolean(2)); break;
                case "tap": r = d.tap(s.getDouble(1), s.getInt(2), s.getInt(3)); break;
                case "grow": r = d.grow(s.getInt(1)); break;
                case "copy": r = d.copy(s.getInt(1)); break;
                case "paste": r = d.paste(); break;
                case "nudge": r = d.nudge(s.getInt(1), s.getInt(2)); break;
                case "saved": d.saved(d.out()); break;
                default: must(false, "gesto desconhecido: " + s);
            }
            int e = s.optJSONObject(s.length() - 1) != null ? s.length() - 1 : s.length() - 2;
            JSONObject w = s.getJSONObject(e);
            String now = r + " " + d.dirty + " " + d.renoted() + " " + String.join(",", d.edits()) + " " + d.mode + " " + d.ms + " " + d.atMs() + " " + d.tick + " " + (d.mode == 0 ? 0 : d.item()) + " " + (d.mode == 3 ? d.per() : 0),
                want = w.get("r") + " " + w.get("dirty") + " " + w.get("renoted") + " " + w.get("edits") + " " + w.get("mode") + " " + w.get("ms") + " " + w.get("at") + " " + w.get("tick") + " " + w.get("item") + " " + w.get("per");
            must(now.equals(want), "faixas " + i + ", gesto " + k + " " + s + ": " + now);
            if (e < s.length() - 1) {
                JSONArray doc = new JSONArray().put(d.doc.chords.json()).put(d.doc.lyrics == null ? JSONObject.NULL : Track.json(d.doc.lyrics)).put(new JSONArray(d.doc.beats)).put(new JSONArray(d.doc.bars)).put(new JSONArray(d.doc.notes));
                must(doc.toString().equals(s.getJSONArray(e + 1).toString()), "faixas " + i + ", depois do gesto " + k + ":\n" + doc + "\n" + s.getJSONArray(e + 1));
            }
        }
        JSONObject out = d.out(), want = x.getJSONObject("out");
        must(out.length() == want.length(), "campos do arquivo");
        for (String k : want.keySet()) must(out.get(k).toString().equals(want.get(k).toString()), "arquivo das faixas " + i + ": " + k);
        return steps.length();
    }

    static void clean(File d) { File[] l = d.listFiles(); if (l != null) for (File f : l) { clean(f); f.delete(); } }
    static void copy(File from, File to) throws IOException {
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
        was.getJSONArray("chords").getJSONArray(1).put(1, "F#dim"); was.remove("cifra");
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
        w.tap(298, 30 + 162); w.step(16);                   // Refazer as notas
        w.shot("refazer-aviso");
        must(!w.g.redo.busy() && all(dir).equals(before), "refez sem avisar");
        w.tap(300, 30 + 262); w.step(16);                   // Deixar como está
        must(!w.g.redo.busy() && all(dir).equals(before), "desistir mudou alguma coisa");
        w.g.key(Game.Key.BACK); w.step(16);
        must(w.g.screen == Game.Screen.STUDIO && w.g.redo.of == null, "voltar fecha só o cartão");
        w.tap(550, 232); w.step(16);
        w.tap(298, 30 + 162); w.step(16);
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
        n.shot("refazer-antiga-640"); n.tap(218, 30 + 162); n.step(16); n.shot("refazer-aviso-640");
        n.tap(420, 30 + 262); n.step(16);
        n.until(() -> !n.g.redo.busy(), 16, "refazer a 640"); n.step(16); n.shot("refazer-pronta-640");
        n.tap(320, 30 + 210); n.step(16); n.shot("voltar-aviso-640");
        n.tap(420, 30 + 262); n.step(16); n.shot("voltou-640");
        must(chart(cut).equals(was.toString()), "voltar pela tela");

        broken(old, cut, id, ear, fresh);
        chords(old, cut, id, was);
        blank(raw, ear);
        System.out.println("  ok   refazer: igual a importar de novo, volta byte a byte, recorde por mapa, falha e interrupção não perdem nada");
    }

    /** Só os acordes: as notas, os recordes e o que a pessoa corrigiu ficam. */
    private static void chords(File old, File dir, String id, JSONObject was) throws Exception {
        copy(old, dir);
        Map<String, String> prefs = new HashMap<>();
        prefs.put("best2/" + id + "/1/4", "5000 4");
        Check.Phone p = Check.phone(dir, prefs);
        p.step(16); p.tap(300, 87 + 33 + 15); p.tap(550, 232); p.step(16);
        Studio.Item x = p.g.studio.list().get(0);
        must(x.untuned() && p.g.redo.of != null, "acordes antigos reconhecidos");
        p.tap(502, 30 + 162);                               // Acertar os acordes: sem pergunta, porque nada se perde
        p.until(() -> !p.g.redo.busy() && !x.untuned(), 16, "acertar os acordes"); p.step(16); p.shot("acordes-prontos");
        JSONObject got = new JSONObject(chart(dir));
        must(got.getJSONArray("notes").toString().equals(was.getJSONArray("notes").toString()) && x.rev == 0 && x.gen == 0 && x.back.isEmpty() && "5000 4".equals(prefs.get("best2/" + id + "/1/4")), "acertar os acordes mexeu nas notas ou nos recordes");
        must(got.getJSONArray("chords").getJSONArray(1).getString(1).equals("F#dim") && got.getJSONArray("mended").getInt(0) == got.getJSONArray("chords").getJSONArray(1).getInt(0), "acorde corrigido se perdeu");
        must(new Studio(dir).list().get(0).cifra == Studio.CIFRA, "reabrir: os acordes são os novos");
        // A pessoa corrige outro acorde: fica marcado, e o de antes também
        Studio s = new Studio(dir);
        Library.Chart c = new Library.Chart();
        JSONArray l = got.getJSONArray("chords");
        c.raw = new Chords(new int[l.length()], new String[l.length()]);
        for (int i = 0; i < l.length(); i++) { c.raw.ms[i] = l.getJSONArray(i).getInt(0); c.raw.name[i] = i == 3 ? "G5" : l.getJSONArray(i).getString(1); }
        s.chords(id, c.raw);
        must(new JSONObject(chart(dir)).getJSONArray("mended").toString().equals("[" + c.raw.ms[1] + "," + c.raw.ms[3] + "]"), "acordes marcados como corrigidos: " + new JSONObject(chart(dir)).optJSONArray("mended"));
        // Corrigido enquanto o jogo escuta: vale o da pessoa, e nada mais muda
        copy(old, dir);
        final Studio t = new Studio(dir);
        final Studio.Decoder ear = p.decoder();
        c.raw.name[2] = "Bb7";
        boolean refused = false;
        try { t.redoChords(t.list().get(0), new Studio.Decoder() {
            public Transcriber.Mono decode(File f, Library.Progress q) throws IOException, Transcriber.Refused { return ear.decode(f, q); }
            public Map<String, JSONObject> band(File f, java.util.List<String> want, JSONObject now, Studio.Says q) throws IOException, Transcriber.Refused { Map<String, JSONObject> m = ear.band(f, want, now, q); t.chords(id, c.raw); return m; }
        }, v -> true); } catch (Transcriber.Refused e) { refused = e.getMessage().contains("acordes mudaram"); }
        must(refused && new JSONObject(chart(dir)).getJSONArray("chords").getJSONArray(2).getString(1).equals("Bb7") && t.list().get(0).untuned(), "correção feita no meio se perdeu");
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

    /* ---------------------------------------------- a tela do editor */

    private static float px(Check.Phone p, double tick) { Editor e = p.g.editor; int i = 0; while (new int[] {1, 2, 4, 8, 16, 0}[i] != e.desk.div) i++; return (float) (6 + (p.vw - 12) * 0.3 + (tick - e.at) * new int[] {56, 72, 96, 128, 176, 176}[i] / 192); }
    private static float py(int lane) { return 49 + 19 + (lane + 0.5f) * 34.8f; }
    private static void drag(Check.Phone p, float x, float y, float tx, float ty) {
        p.g.touch(0, x, y, 0); p.step(16); p.g.touch(0, (x + tx) / 2, (y + ty) / 2, 1); p.step(16); p.g.touch(0, tx, ty, 1); p.step(16); p.g.touch(0, tx, ty, 2); p.step(16);
    }
    private static String notes(Check.Phone p) { return new JSONArray(p.g.editor.desk.doc.notes[p.g.editor.desk.d]).toString(); }
    private static void same(String got, String want) { must(got.equals(want), "esperava " + want + ", veio " + got); }
    private static void key(Check.Phone p, Game.Key... l) { for (Game.Key k : l) { p.g.key(k); p.step(16); } }

    /** Começar em branco, editar só com o dedo a 640x360, testar, salvar, falhar ao salvar, jogar; depois só com o controle e só com o teclado. */
    static void editor(File raw) throws Exception {
        File dir = new File(Check.out, "editor");
        clean(dir); dir.mkdirs();
        Map<String, String> prefs = new HashMap<>();
        final Check.Phone p = Check.phone(dir, prefs, 640);
        p.g.auto = true;
        File in = new File(dir, "entra.tmp");
        Files.copy(new File(raw, "coco-do-lobisomem.raw").toPath(), in.toPath());
        p.files.add(new Object[] {in, "Zé - Coco.mp3", "Coco", "Zé"});
        p.step(16); p.tap(220, 87 + 33 + 15);
        must(p.g.screen == Game.Screen.STUDIO, "abrir Minhas músicas");
        p.shot("editor-lista-vazia-640");
        p.tap(296, 28);                                     // Começar em branco
        p.until(() -> !p.g.studio.busy, 16, "escutar");
        final Studio.Item x = p.g.studio.list().get(0);
        must(x.empty() && p.g.studio.status.equals("1 música pronta para editar."), "em branco: " + p.g.studio.status);
        p.step(16);
        p.shot("editor-lista-640");
        final Editor e = p.g.editor;
        p.tap(570, 232);                                    // Editar
        p.until(() -> e.desk != null, 16, "abrir o editor");
        p.shot("editor-vazio-640");
        // Pôr, juntar, escolher, arrastar, esticar, tirar e voltar atrás: o mesmo caminho do teste da web
        p.tap(px(p, 200), py(0)); p.tap(px(p, 390), py(1)); p.tap(px(p, 384), py(3)); p.tap(px(p, 570), py(4));
        same(notes(p), "[[192,0,1],[384,0,10],[576,0,16]]");
        p.tap(px(p, 384), py(1));
        final float row = 340, col = 38.7f, by = 70.3f;
        p.tap(col + 6 * by, row);
        same(notes(p), "[[192,0,1],[384,168,10],[576,0,16]]");
        p.shot("editor-notas-640");
        drag(p, px(p, 384), py(1), px(p, 780), py(2));
        same(notes(p), "[[192,0,1],[576,0,16],[768,168,20]]");
        drag(p, px(p, 768 + 168) + 34, py(2), px(p, 768 + 168) + 34 + 96, py(2));
        same(notes(p), "[[192,0,1],[576,0,16],[768,384,20]]");
        p.tap(col, row);
        same(notes(p), "[[192,0,1],[576,0,16],[768,384,16]]");
        for (int i = 0; i < 3; i++) p.tap(300, 24);
        same(notes(p), "[[192,0,1],[384,168,10],[576,0,16]]");
        for (int i = 0; i < 3; i++) p.tap(390, 24);
        same(notes(p), "[[192,0,1],[576,0,16],[768,384,16]]");
        // Fundo, tira e um dedo que o sistema toma no meio do arrasto
        double was = e.at;
        drag(p, px(p, 1100), py(0), px(p, 1100) - 200, py(0));
        must(Math.abs(e.at - was - 400) < 12, "arrastar o fundo: " + (e.at - was));
        p.tap(320, 255);
        must(Math.abs(e.at / e.desk.doc.end() - 0.5) < 0.02, "a tira leva ao meio");
        p.tap(8, 255);
        String now = notes(p);
        p.tap(px(p, 576), py(4));
        p.g.touch(0, px(p, 576), py(4), 0); p.step(16); p.g.touch(0, px(p, 960), py(0), 1); p.step(16); p.g.touch(0, 0, 0, 3); p.step(16);
        same(notes(p), now);
        p.tap(300, 100);
        must(e.desk.note() == null || notes(p).length() >= now.length(), "o dedo seguinte vale");
        while (!notes(p).equals(now)) p.tap(300, 24);
        // Grade e dificuldades, pelos cartões
        p.tap(430, 301); p.shot("editor-grade-640");
        p.tap(200, 252);                                    // 1/16
        must(e.desk.div == 16, "prender em 1/16: " + e.desk.div);
        e.bar(1); p.step(16);
        p.tap(px(p, 1000), py(2));
        same(notes(p), "[[192,0,1],[576,0,16],[768,216,16],[1008,0,4]]");
        p.tap(590, 301); p.shot("editor-dificuldade-640");
        p.tap(320, 236);                                    // as outras três
        must(e.desk.doc.notes[0].length > 0 && e.desk.doc.notes[2].length > 0, "as outras saem do Expert");
        p.shot("editor-refeitas-640");
        e.desk.pick(0);
        int easy = e.desk.doc.notes[0].length;
        p.tap(px(p, 1200), py(0));
        must(e.desk.doc.notes[0].length == easy + 1 && e.desk.doc.notes[3].length == 4, "uma dificuldade não mexe na outra");
        // Copiar o compasso 2 e colar no 4, desfazer e refazer
        e.desk.pick(3); e.desk.tick = e.desk.doc.at(3, 768)[0]; e.at = 768; p.step(16);
        p.tap(col + 7 * by, row); p.shot("editor-copiar-640");
        key(p, Game.Key.OK);                                // Copiar 1 compasso
        e.bar(1); e.bar(1); p.step(16);
        p.tap(col + 7 * by, row); p.shot("editor-colar-640");
        key(p, Game.Key.OK);
        same(notes(p), "[[192,0,1],[576,0,16],[768,216,16],[1008,0,4],[2304,216,16],[2544,0,4]]");
        must(e.desk.tick == 2304, "a escolha vai para o começo do que se colou");
        p.shot("editor-colado-640");
        p.tap(300, 24); p.tap(390, 24);
        must(e.desk.doc.notes[3].length == 6, "colar se desfaz e refaz");
        p.tap(300, 24);
        // Tocar, devagar, parar, voltar um compasso; o app sai da frente e o som para
        p.tap(170, 301);
        must(p.snd.on && p.snd.rate == 1, "tocar");
        double a0 = e.at, s0 = p.snd.pos; for (int i = 0; i < 60; i++) p.step(16);
        must(p.snd.pos > s0 + 900 && Math.abs(e.desk.doc.ms(e.at) - p.snd.pos) < 2 && e.at > a0, "o risco anda com a música");
        p.shot("editor-tocando-640");
        p.tap(340, 301); p.tap(340, 301);
        must(p.snd.on && p.snd.rate == 0.5f, "metade da velocidade: " + p.snd.rate);
        s0 = p.snd.pos; for (int i = 0; i < 50; i++) p.step(16);
        must(Math.abs(p.snd.pos - s0 - 400) < 20 && Math.abs(e.desk.doc.ms(e.at) - p.snd.pos) < 2, "devagar, o risco segue a música");
        p.tap(170, 301);
        double stop = e.at; p.step(500);
        must(!p.snd.on && e.at == stop, "parou");
        p.tap(60, 301);
        must((int) e.at % 768 == 0 && stop - e.at > 90 && stop - e.at <= 864, "voltar um compasso: " + stop + " para " + e.at);
        p.tap(170, 301); p.g.pause(); p.step(16);
        must(!p.snd.on && p.g.screen == Game.Screen.EDITOR, "fora da frente, o som para");
        // Falta de espaço: nada do guardado nem do editado se perde
        String edited = new JSONArray(e.desk.doc.notes).toString();
        Map<String, String> before = all(dir);
        for (String stuck : new String[] {"charts/" + x.id + ".1.json.novo", "catalog.json.novo"}) {
            new File(dir, stuck).mkdirs();
            p.tap(590, 24);
            new File(dir, stuck).delete();
            must(all(dir).equals(before) && e.dirty() && new JSONArray(e.desk.doc.notes).toString().equals(edited) && x.rev == 0 && x.empty(), "falhou ao salvar com " + stuck);
        }
        p.shot("editor-cheio-640");
        // Sair avisa; continuar mantém tudo
        p.tap(40, 24); p.shot("editor-sair-640");
        key(p, Game.Key.BACK);
        must(p.g.screen == Game.Screen.EDITOR && new JSONArray(e.desk.doc.notes).toString().equals(edited), "continuar editando");
        p.tap(590, 24);
        must(x.rev == 1 && x.hand && x.back.isEmpty() && !e.dirty(), "salvar");
        same(new JSONArray(Edit.open(new JSONObject(chart(dir))).notes).toString(), edited);
        p.shot("editor-salvo-640");
        int rev = x.rev; p.tap(590, 24);
        must(x.rev == rev, "salvar sem mudança não troca nada");
        // Testar daqui, com o que não foi salvo: só as notas dali em diante, sem recorde, e volta ao mesmo ponto
        e.desk.pick(3); e.at = 700; p.step(16);
        p.tap(px(p, 1056), py(0));
        int diff = Integer.parseInt(prefs.getOrDefault("diff", "1"));
        p.tap(490, 24);
        must(p.g.screen == Game.Screen.PLAY && p.g.rules.notes.length == 3 && p.snd.on && p.g.rules.notes[0].ms - p.snd.pos < 3500, "testar daqui: " + p.g.screen);
        for (int i = 0; i < 40; i++) p.step(16);
        p.shot("editor-teste-640");
        p.until(() -> p.g.screen == Game.Screen.EDITOR, 30, "acabar o teste");
        must(e.at == 700 && e.dirty() && !p.snd.on, "volta ao mesmo ponto");
        p.shot("editor-voltou-640");
        for (String k : prefs.keySet()) must(!k.startsWith("best"), "teste gravou recorde: " + k);
        must(Integer.parseInt(prefs.getOrDefault("diff", "1")) == diff, "teste trocou a dificuldade");
        p.tap(490, 24); p.step(16); key(p, Game.Key.START);
        must(p.g.screen == Game.Screen.PAUSE, "pausa no teste");
        p.shot("editor-pausa-640");
        p.tap(290, 270);                                    // Sair
        must(p.g.screen == Game.Screen.EDITOR && p.g.trial() == null, "sair da pausa volta ao editor");
        String saved = chart(dir);
        p.tap(40, 24); p.tap(320, 200);                     // sair sem salvar
        must(p.g.screen == Game.Screen.STUDIO && chart(dir).equals(saved), "sair sem salvar: " + p.g.screen);
        p.step(16);
        // Tocada como as outras, com as notas dela
        Library.Song s = null;
        for (Library.Song q : p.g.lib.songs) if (q.id.equals(x.id)) s = q;
        must(s != null, "a música editada entrou na partida");
        p.g.open(s.id, 3, 5, 0);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir a música editada");
        must(p.g.rules.notes.length == 4 && p.g.rules.notes[0].ms == p.g.chart.notes.getJSONArray(3).getJSONArray(0).getInt(0), "notas da partida");
        p.until(() -> p.g.rules.hits == 4, 30, "tocar as quatro");

        pads(raw);
        System.out.println("  ok   editor: em branco, editada com o dedo a 640x360, testada, salva e tocada; e por controle, teclado e com recorde");
    }

    /** As notas guardadas dos outros instrumentos: arquivo e conteúdo. */
    private static Map<String, String> parts(File dir, Studio.Item x, String but) throws IOException {
        Map<String, String> m = new TreeMap<>();
        for (Map.Entry<String, Studio.Item> e : x.others.entrySet()) if (!e.getKey().equals(but)) { Studio.Item y = e.getValue(); m.put(e.getKey(), y.rev + y.chart + text(new File(dir, y.chart)) + y.back + (y.back.isEmpty() ? "" : text(new File(dir, y.back)))); }
        return m;
    }
    private static void pads(File raw) throws Exception {
        File dir = new File(Check.out, "editor-controle");
        clean(dir); dir.mkdirs();
        Map<String, String> prefs = new HashMap<>();
        final Check.Phone p = Check.phone(dir, prefs);
        File in = new File(dir, "entra.tmp");
        Files.copy(new File(raw, "coco-do-lobisomem.raw").toPath(), in.toPath());
        Studio.Item x = p.g.studio.add(in, "Coco do Lobisomem com um nome comprido", "Zé", Studio.TAB, "coco|1", p.decoder(), v -> true);
        JSONObject c = new JSONObject(chart(dir)).put("parts", new JSONObject("{\"bass\":[[],[],[],[[900,0,5]]]}")).put("novo", 7);
        write(new File(dir, x.chart), c.toString());
        String first = chart(dir), gen = x.chart;
        prefs.put("best2/" + x.id + "/1/4", "5000 4");
        p.snd.slows = false;                                // Android 5: sem velocidade, os outros botões se acertam
        p.g.editor.open(x);
        final Editor e = p.g.editor;
        p.until(() -> e.desk != null, 16, "abrir o editor");
        p.shot("editor-800");
        // Até o fim da música, e a primeira casa vazia de lá
        int t = 0; while (e.desk.doc.at(3, t) != null || e.desk.doc.at(3, t + 192) != null || e.desk.doc.at(3, t + 384) != null) t += 192;
        while (e.desk.tick < t) key(p, Game.Key.RIGHT);
        e.desk.tick = t;
        key(p, Game.Key.OK, Game.Key.DOWN, Game.Key.OK);
        same(new JSONArray(e.desk.note()).toString(), "[" + t + ",0,3]");
        p.g.pad(5, true); p.g.pad(5, false); p.step(16);
        same(new JSONArray(e.desk.note()).toString(), "[" + t + ",0,1]");
        p.g.pad(2, true); p.g.pad(2, false); p.step(16);
        must(e.desk.note()[1] > 0, "R1 estica");
        p.g.pad(1, true); p.g.pad(1, false); p.step(16);
        must(e.desk.note()[1] == 0, "L1 encurta");
        double at = e.at; p.g.pad(3, true); p.g.pad(3, false); p.step(16);
        must(e.at > at, "R2 anda um compasso");
        at = e.at; p.g.pad(0, true); p.g.pad(0, false); p.step(16);
        must(e.at < at, "L2 volta um compasso");
        for (int i = 0; i < 6; i++) key(p, Game.Key.DOWN);  // passa da última corda e chega aos botões
        must(p.g.focus > 0, "chegar aos botões");
        p.shot("editor-foco-800");
        key(p, Game.Key.DOWN, Game.Key.UP, Game.Key.UP);
        must(p.g.focus == 0, "e voltar à linha do tempo: " + p.g.focus);
        key(p, Game.Key.STAR); must(p.snd.on, "tocar pelo controle"); key(p, Game.Key.STAR); must(!p.snd.on, "parar pelo controle");
        // Teclado
        e.at = e.desk.tick = t;
        for (char k : "24".toCharArray()) { e.typed(k, false); p.step(16); }
        same(new JSONArray(e.desk.note()).toString(), "[" + t + ",0,11]");
        e.typed('>', false); p.step(16);
        must(e.desk.tick == t + 192 && e.desk.doc.at(3, t) == null, "Shift e seta movem");
        e.typed('z', true); e.typed('z', true); e.typed('y', true); p.step(16);
        same(new JSONArray(e.desk.note()).toString(), "[" + t + ",0,11]");
        e.typed('~', false); e.typed('~', false); p.step(16);
        // Com recorde, salvar avisa antes; desistir não muda nada; o que o editor não conhece fica
        e.typed('s', true); p.step(16); p.shot("editor-recorde-800");
        key(p, Game.Key.RIGHT, Game.Key.OK);
        must(x.rev == 0 && chart(dir).equals(first) && e.dirty(), "desistir de salvar");
        e.typed('s', true); p.step(16); key(p, Game.Key.OK);
        must(x.rev == 1 && x.hand && !e.dirty() && x.back.equals(gen) && text(new File(dir, x.back)).equals(first), "salvar com recorde, com as do gerador guardadas");
        JSONObject now = new JSONObject(chart(dir));
        must(now.getJSONObject("parts").toString().equals(c.getJSONObject("parts").toString()) && now.getInt("novo") == 7 && now.getJSONArray("chords").toString().equals(c.getJSONArray("chords").toString()), "baixo e campo novo intactos");
        must(p.g.lib.songs.size() > 0 && prefs.containsKey("best2/" + x.id + "/1/4"), "o recorde antigo é de outro mapa");
        key(p, Game.Key.BACK);
        must(p.g.screen == Game.Screen.STUDIO, "sem mudanças, sai direto");
        p.step(16);
        p.shot("editor-lista-800");
        p.g.studio.undo(x);
        must(chart(dir).equals(first), "voltar às notas do gerador");
        // Com baixo na mesma música: editar um não mexe nas notas, na volta atrás nem no recorde do outro
        p.g.studio.addPart(x, "baixo", p.decoder(), (v, t2) -> true);
        String low = text(p.g.studio.chart(x.others.get("baixo")));
        p.g.studio.use(x, "baixo");
        Map<String, String> guitar = parts(dir, x, "baixo");
        p.g.editor.open(x);
        p.until(() -> e.desk != null, 16, "abrir o baixo");
        must(new JSONArray(e.desk.doc.notes).toString().equals(new JSONArray(Edit.open(new JSONObject(low)).notes).toString()), "o editor abre o instrumento em uso");
        p.shot("editor-baixo-800");
        e.desk.tick = t; e.typed('1', false); e.typed('s', true); p.step(16);
        must(p.g.screen == Game.Screen.EDITOR && x.rev == 1 && x.hand && !e.dirty(), "o recorde da guitarra não pede confirmação no baixo: " + x.rev);
        must(parts(dir, x, "baixo").equals(guitar) && text(new File(dir, x.back)).equals(low), "editar o baixo mexeu na guitarra");
        key(p, Game.Key.BACK);
        p.g.studio.undo(x);
        must(text(new File(dir, x.chart)).equals(low) && parts(dir, x, "baixo").equals(guitar), "voltar o baixo mexeu na guitarra");
        p.g.studio.use(x, "guitarra");
        must(chart(dir).equals(first) && x.map().equals(x.id + "~2"), "a guitarra volta como estava: " + x.map());
        // Em branco: trocar de instrumento e voltar não perde as batidas
        File in2 = new File(dir, "entra.tmp");
        Files.copy(new File(raw, "coco-do-lobisomem.raw").toPath(), in2.toPath());
        Studio.Item b = p.g.studio.add(in2, "Branco", "", Studio.TAB, "b|1", p.decoder(), v -> true, true);
        p.g.studio.addPart(b, "baixo", p.decoder(), (v, t2) -> true);
        must(b.empty() && !b.left().contains("guitarra"), "em branco, a guitarra é da pessoa");
        p.g.studio.use(b, "baixo"); p.g.studio.use(b, "guitarra");
        must(b.empty() && Edit.check(p.g.studio.now(b)) && !b.others.get("baixo").empty(), "a de branco volta em branco");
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
