package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** A pedaleira (Pedal.java) contra as contas da web, gravadas por tests/pedal_test.mjs. */
final class PedalCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }

    private static String rows(List<String[]> l) { StringBuilder s = new StringBuilder(); for (String[] x : l) s.append(s.length() > 0 ? " " : "").append(x[0]).append(':').append(x[1]); return s.toString(); }
    static void rules(File script) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8")), table = new JSONObject(new String(Files.readAllBytes(new File("shared/pedais.json").toPath()), "UTF-8"));
        JSONArray x = o.getJSONArray("x"), cases = o.getJSONArray("cases"), all = table.getJSONArray("pedais");
        double worst = 0;
        for (int k = 0; k < cases.length(); k++) {
            JSONArray ids = cases.getJSONObject(k).getJSONArray("chain"), out = cases.getJSONObject(k).getJSONArray("out");
            List<JSONArray> chains = new ArrayList<>();
            for (Object id : ids) for (Object p : all) if (((JSONObject) p).getString("id").equals(id)) chains.add(((JSONObject) p).getJSONArray("chain"));
            must(chains.size() == ids.length(), "pedal que falta em " + ids);
            for (JSONArray c : chains) must(Pedal.known(c), "bloco desconhecido em " + ids);
            Pedal.Board b = new Pedal.Board(o.getDouble("rate"), chains);
            for (int i = 0; i < x.length(); i++) {
                b.step(x.getDouble(i), i > 500 && i < 11000, Math.sin(i / 700.0));
                if (i % 7 == 0) worst = Math.max(worst, Math.max(Math.abs(b.a - out.getJSONArray(i / 7).getDouble(0)), Math.abs(b.b - out.getJSONArray(i / 7).getDouble(1))));
            }
            must(worst < 1e-6, ids + " soa diferente da web: " + worst);
        }
        Pedal.Table t = new Pedal.Table(table.toString());
        JSONArray live = o.getJSONArray("live");            // a bateria: os pedais ouvem sempre, e abrem e fecham a cada acerto
        float[] skins = Pedal.riff((int) o.getDouble("rate"), "bateria");
        for (int k = 0; k < live.length(); k++) {
            JSONArray ids = live.getJSONObject(k).getJSONArray("chain"), out = live.getJSONObject(k).getJSONArray("out");
            List<JSONArray> chains = new ArrayList<>(); for (Object id : ids) chains.add(t.get((String) id).chain);
            Pedal.Board b = new Pedal.Board(o.getDouble("rate"), chains, null, true);
            for (int i = 0; i < 24000; i++) {
                b.step(skins[i], i % 7200 < 4000, i > 15000 ? 1 : 0);
                if (i % 7 == 0) worst = Math.max(worst, Math.max(Math.abs(b.a - out.getJSONArray(i / 7).getDouble(0)), Math.abs(b.b - out.getJSONArray(i / 7).getDouble(1))));
            }
            must(worst < 1e-5, ids + " na bateria soa diferente da web: " + worst);
        }
        JSONArray amps = o.getJSONArray("amps"), boxes = o.getJSONArray("boxes");
        for (int k = 0; k < amps.length(); k++) {
            JSONObject c = amps.getJSONObject(k); JSONArray out = c.getJSONArray("out");
            int[] set = new int[3]; for (int i = 0; i < 3; i++) set[i] = c.getJSONArray("set").getInt(i);
            Pedal.Amp one = null; for (Pedal.Amp a : t.amps) if (a.id.equals(c.getString("id"))) one = a;
            Pedal.Board b = new Pedal.Board(o.getDouble("rate"), java.util.Collections.singletonList(t.get("roda").chain), one.build(set), false);
            for (int i = 0; i < x.length(); i++) {
                b.step(x.getDouble(i), i > 500 && i < 11000, Math.sin(i / 700.0));
                if (i % 7 == 0) worst = Math.max(worst, Math.max(Math.abs(b.a - out.getJSONArray(i / 7).getDouble(0)), Math.abs(b.b - out.getJSONArray(i / 7).getDouble(1))));
            }
            must(worst < 1e-6, one.id + " soa diferente da web: " + worst);
        }
        for (int i = 0; i < boxes.length(); i++) {
            JSONObject r = boxes.getJSONObject(i);
            List<String> got = new ArrayList<>(); for (Object s : r.getJSONArray("got")) got.add((String) s);
            Pedal.Amps m = new Pedal.Amps(t, got, r.getString("kept")), again = new Pedal.Amps(t, got, m.toString());
            for (int k = 0; k < t.amps.size(); k++) for (Pedal.Amps v : new Pedal.Amps[] {m, again}) must(v.on.equals(r.getString("on")) && new JSONArray(v.knobs(t.amps.get(k).id)).toString().equals(r.getJSONArray("knobs").getJSONArray(k).toString()), "amplificador guardado: " + r);
        }
        JSONArray rigs = o.getJSONArray("rigs");
        for (int i = 0; i < rigs.length(); i++) {
            JSONObject r = rigs.getJSONObject(i);
            List<String> got = new ArrayList<>();
            for (Object s : r.getJSONArray("got")) got.add((String) s);
            must(rows(Pedal.rig(t, got, r.getString("kept"))).equals(r.getString("out")), "pedaleira guardada: " + r + " " + rows(Pedal.rig(t, got, r.getString("kept"))));
        }
        List<String> all4 = java.util.Arrays.asList("estreia", "trinta", "hora", "cinco", "sete-dias", "trezentas");
        List<String[]> l = Pedal.rig(t, all4, "[[\"wah\",1],[\"brasa\",0],[\"grota\",1]]");
        must(rows(Pedal.move(l, 0, 1)).equals("brasa:0 wah:1 grota:1") && rows(Pedal.move(l, 2, 1)).equals(rows(l)) && rows(Pedal.flip(l, 1)).equals("wah:1 brasa:1 grota:1"), "ordem e pisada");
        must(rows(Pedal.put(t, all4, Pedal.put(t, all4, l, "wah"), "roda")).equals("brasa:0 grota:1 roda:1") && Pedal.chains(t, l).size() == 2 && rows(Pedal.rig(t, all4, Pedal.text(l))).equals(rows(l)), "pôr, tirar e guardar");
        for (String part : Pedal.RIGS) {
            JSONArray riff = o.getJSONObject("riff").getJSONArray(part);
            float[] demo = Pedal.riff(44100, part);
            double off = 0;
            for (int i = 0; i < riff.length(); i++) off = Math.max(off, Math.abs(demo[i * 97] - riff.getDouble(i)));
            must(demo.length == Pedal.RIFF * 44100 && off < 1e-5, "a prévia de " + part + " soa diferente da web: " + off);
        }
        List<String> two = new ArrayList<>(all4); two.add("fole"); two.add("grave");
        must(rows(Pedal.rig(t, two, "[[\"fole\",1],[\"zabumba\",1],[\"wah\",1]]", "teclado")).equals("fole:1 wah:1") && t.shelf("baixo").get(0).id.equals("zabumba"), "pedal de outro instrumento");
        must(!Pedal.known(new JSONArray("[{\"op\":\"futuro\"}]")) && !Pedal.known(new JSONArray()) && !Pedal.known(null), "bloco que não existe");
        System.out.println("  ok   pedaleira: " + cases.length() + " combinações iguais às da web, amostra por amostra");
    }

    /** A tela: montar, trocar a ordem, pisar, ouvir e balançar com o dedo; deitada e em pé. */
    static void screen() throws Exception {
        for (float[] v : new float[][] {{640, 360}, {800, 360}, {360, 740}}) {
            boolean up = v[1] > v[0];
            java.util.Map<String, String> prefs = new java.util.HashMap<>();
            if (up) prefs.put("up", "1");
            Check.high = v[1];
            try {
                Check.Phone p = new Check.Phone(v[0], prefs, null, true);
                RigScreen r = p.g.rack;
                p.step(16);
                must(rows(r.list()).equals("roda:1") && p.snd.chains.size() == 1, "de início, a roda");
                p.g.person.prize.got.addAll(java.util.Arrays.asList("estreia", "trinta", "hora", "cinco-musicas", "cinco"));
                if (up) { p.g.go(Game.Screen.OPTIONS); p.step(16); } else Check.openOptions(p);
                Check.option(p, "pedals"); p.step(16);
                must(p.g.screen == Game.Screen.PEDALS, "abrir: " + p.g.screen);
                press(p, "Combinações"); press(p, "Ouvir", 3); must(p.snd.demo.size() == 3 && rows(r.list()).equals("roda:1"), "ouvir uma combinação que falta"); press(p, "Parar");
                p.shot("pedaleira-vagas-" + (int) v[0]);
                press(p, "Montar", 0); must(r.won(java.util.Collections.singletonList(p.g.person.table.mark("sete-dias"))).equals(java.util.Collections.singletonList("Vaga nova na pedaleira")), "aviso da vaga");
                p.g.person.prize.got.add("sete-dias"); p.step(16); press(p, "Montar", 1);
                must(rows(r.list()).equals("wah:1 brasa:1 grota:1") && p.snd.chains.size() == 3, "montar: " + rows(r.list()));
                press(p, ">"); must(rows(r.list()).equals("brasa:1 wah:1 grota:1"), "ordem: " + rows(r.list()));
                press(p, "Desligar"); must(prefs.get("rig").equals("[[\"brasa\",1],[\"wah\",0],[\"grota\",1]]") && p.snd.chains.size() == 2, "pisada: " + prefs.get("rig"));
                press(p, "Ouvir"); must(p.snd.demo != null && p.snd.demo.size() == 2, "prévia");
                press(p, "Sem efeito"); must(p.snd.demo.isEmpty(), "sem efeito"); press(p, "Sem efeito");
                p.shot("pedaleira-montar-" + (int) v[0]);
                press(p, "Pedais 6/12"); press(p, "Ouvir", 0); must(p.snd.demo.size() == 1, "ouvir um só");
                float[] at = {num(r, "sx") + num(r, "sw") / 2, num(r, "sy") + 19, num(r, "sw") * 0.44f}; at = screen(p, at);
                p.g.touch(0, at[0], at[1], 0); p.step(16); p.g.touch(0, at[0] + at[2], at[1], 1); p.step(16);
                must(Math.abs(p.snd.leaned - 1) < 0.01, "o dedo na tira: " + p.snd.leaned);
                p.g.touch(0, at[0] + at[2], at[1], 2); p.step(16);
                p.shot("pedaleira-" + (int) v[0]);
                press(p, "Tirar"); must(rows(r.list()).equals("brasa:1 grota:1"), "tirar: " + rows(r.list()));
                // o amplificador (#206)
                press(p, "Amplificador"); must(p.snd.amp == null && !has(p, "Não usar"), "de início, o som da gravação");
                press(p, "Usar"); must(p.snd.amp != null && r.amps().on.equals("radio") && p.snd.demoAmp != null, "ligar o amplificador: " + prefs.get("amp"));
                press(p, "+", 2); press(p, "+", 2); press(p, "-", 0); must(java.util.Arrays.equals(r.amps().knobs("radio"), new int[] {4, 5, 7}) && p.snd.amp.getJSONArray("chain").length() == r.table.amps.get(0).build(new int[] {5, 5, 5}).getJSONArray("chain").length() + 2, "botões: " + prefs.get("amp"));
                p.shot("amplificador-" + (int) v[0]);
                java.lang.reflect.Field f = RigScreen.class.getDeclaredField("box"); f.setAccessible(true);
                f.setInt(r, 4); p.step(16); must(!has(p, "Usar") && !has(p, "+"), "o que falta não se usa"); press(p, "Ouvir"); must(p.snd.demoAmp != null && p.snd.demo.isEmpty() && r.amps().on.equals("radio"), "mas se ouve"); p.shot("amplificador-falta-" + (int) v[0]);
                must(r.won(java.util.Collections.singletonList(p.g.person.table.mark("cem"))).contains("Amplificador novo: Valvulado do Avô"), "aviso do amplificador");
                r.use("baixo"); must(p.snd.amp != null, "vale o da guitarra"); r.use("voz"); must(p.snd.amp == null, "voz sem amplificador"); r.use("guitarra");
                f.setInt(r, 0); p.step(16); press(p, "Não usar"); must(p.snd.amp == null && java.util.Arrays.equals(r.amps().knobs("radio"), new int[] {4, 5, 7}), "tirar não esquece os botões"); press(p, "Pedais 6/12");
                // cada instrumento com a sua montagem (#205)
                p.g.person.prize.got.add("fole");
                press(p, "Teclado"); must(p.snd.timbre.equals("teclado") && rows(r.list()).equals("brasa:1 grota:1"), "começa com a da guitarra: " + rows(r.list()));
                press(p, "Pôr"); must(rows(r.list()).equals("brasa:1 grota:1 fole:1") && !prefs.get("rig").contains("fole") && prefs.get("rig/teclado").contains("fole"), "a do teclado: " + prefs);
                p.shot("pedaleira-teclado-" + (int) v[0]);
                r.use("baixo"); must(p.snd.chains.size() == 2, "a do baixo é a da guitarra"); r.use("bateria"); must(p.snd.chains.isEmpty(), "bateria sem pedal"); r.use("teclado"); must(p.snd.chains.size() == 3, "a do teclado, na partida");
                press(p, "Fechar"); must(p.g.screen == Game.Screen.OPTIONS && p.snd.demo == null, "sair cala a prévia");
            } finally { Check.high = 360; }
        }
        System.out.println("  ok   pedaleira: a tela, deitada e em pé");
    }
    static boolean has(Check.Phone p, String name) { try { for (Object b : (List<?>) field(p.g, "buttons")) if (name.equals(field(b, "text"))) return true; } catch (ReflectiveOperationException e) { throw new AssertionError(e); } return false; }
    static void press(Check.Phone p, String name) { press(p, name, 0); }
    static void press(Check.Phone p, String name, int nth) {
        try {
            for (Object b : (List<?>) field(p.g, "buttons")) if (name.equals(field(b, "text")) && nth-- == 0) {
                float[] at = screen(p, new float[] {num(b, "x") + num(b, "w") / 2, num(b, "y") + num(b, "h") / 2, 0});
                p.tap(at[0], at[1]); p.step(16);
                return;
            }
        } catch (ReflectiveOperationException e) { throw new AssertionError(e); }
        must(false, "sem o botão " + name);
    }
    /** De ponto da folha para ponto da tela, como em Game.touch. */
    static float[] screen(Check.Phone p, float[] at) throws ReflectiveOperationException { float z = num(p.g, "zoom"); return new float[] {at[0] * z, (at[1] + num(p.g, "lift")) * z, at[2] * z}; }
    private static float num(Object o, String n) throws ReflectiveOperationException { return ((Number) field(o, n)).floatValue(); }
    private static Object field(Object o, String n) throws ReflectiveOperationException { java.lang.reflect.Field f = o.getClass().getDeclaredField(n); f.setAccessible(true); return f.get(o); }
}
