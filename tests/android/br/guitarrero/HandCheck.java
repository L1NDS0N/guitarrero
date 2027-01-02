package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Tocar com gestos: a mesma conta da web, e as telas com uma página de mentira no lugar do WebView. */
final class HandCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }

    static void all(File script) throws Exception {
        air(new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8")));
        signs(new JSONArray(new String(Files.readAllBytes(new File(script.getParentFile(), "libras.json").toPath()), "UTF-8")));
        school(new JSONObject(new String(Files.readAllBytes(new File(script.getParentFile(), "letras-libras.json").toPath()), "UTF-8")));
        for (float vw : new float[] {640, 800}) { screens(vw); libras(vw); arm(vw); }
        System.out.println("  ok   mão: botões, câmera negada, espera, partida, pausa com a câmera caída, recorde à parte e câmera solta");
        System.out.println("  ok   Libras: escolinha antes da música, letras aprendidas, sinal da vez, partida com 6 pistas e recorde à parte");
    }

    private static final Rules.Events DEAF = new Rules.Events() { public void hit() { } public void miss() { } public void star() { } public void say(String s) { } public void phrase(String s) { } public void cast(String s) { } };

    /** As notas em sinais, o sinal da vez e a partida: iguais em libras.js e Libras. */
    private static void signs(JSONArray all) {
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.getJSONObject(i);
            JSONArray n = o.getJSONArray("all"), want = o.getJSONArray("want"), steps = o.getJSONArray("steps"), k = o.getJSONArray("known");
            Rules.Note[] notes = new Rules.Note[n.length()];
            for (int j = 0; j < notes.length; j++) { JSONArray a = n.getJSONArray(j); notes[j] = new Rules.Note(a.getInt(0), a.getInt(1), a.getInt(2), a.getInt(3)); }
            int[] beats = new int[o.getJSONArray("beats").length()], known = new int[k.length()];
            boolean[] bar = new boolean[beats.length];
            for (int j = 0; j < beats.length; j++) beats[j] = o.getJSONArray("beats").getInt(j);
            for (Object b : o.getJSONArray("bars")) bar[(Integer) b] = true;
            for (int j = 0; j < known.length; j++) known[j] = k.getInt(j);
            must(o.getInt("late") == Libras.LATE && new JSONArray(Libras.KEYS).similar(o.getJSONArray("keys")), "letras ou espera diferentes");
            Rules r = new Rules(Libras.signChart(notes, beats, bar, o.getInt("diff"), known), o.getInt("diff"), 6, false, null, DEAF);
            r.late = Libras.LATE;
            must(r.notes.length == want.length(), "sinais do roteiro " + i + ": " + r.notes.length + " x " + want.length());
            for (int j = 0; j < r.notes.length; j++) must(r.notes[j].ms == want.getJSONArray(j).getInt(0) && r.notes[j].mask == want.getJSONArray(j).getInt(1), "sinal " + j + " do roteiro " + i);
            for (int j = 0; j < steps.length(); j++) {
                JSONArray s = steps.getJSONArray(j);
                int held = s.getInt(1), due = Libras.due(r, s.getDouble(0), held);
                r.step(s.getDouble(0), held, due);
                double[] now = {due, Libras.next(r), r.hits, r.misses, r.combo, r.score, r.rock, r.mult()};
                for (int x = 0; x < now.length; x++) must(Math.abs(now[x] - s.getDouble(x + 2)) < 1e-6, "Libras, roteiro " + i + " passo " + j + " campo " + x + ": " + now[x] + " x " + s.getDouble(x + 2));
            }
        }
        System.out.println("  ok   Libras: igual à web em " + all.length() + " roteiros");
    }

    private static double[][] points(JSONArray q) { if (q == null) return null; double[][] p = new double[21][2]; for (int i = 0; i < 21; i++) for (int j = 0; j < 2; j++) p[i][j] = q.getJSONArray(i).getDouble(j); return p; }
    /** As letras lidas e a escolinha: iguais em libras.js, escola.js, Libras e Escola. */
    private static void school(JSONObject o) {
        JSONArray signs = o.getJSONArray("signs"), hands = o.getJSONArray("hands"), seen = o.getJSONArray("seen"), runs = o.getJSONArray("runs");
        for (int l = 0; l < signs.length(); l++) must(signs.getJSONObject(l).getString("key").equals(Libras.KEYS[l]) && signs.getJSONObject(l).getString("color").equals(Libras.color(l)) && signs.getJSONObject(l).getString("how").equals(Libras.HOW[l]), "texto da letra " + l);
        for (int i = 0; i < hands.length(); i++) must(Libras.sign(points(hands.getJSONArray(i).getJSONArray(0)), o.getDouble("wide")) == hands.getJSONArray(i).getInt(1), "letra da mão " + i);
        Hands h = new Libras.Signs();
        for (int i = 0; i < seen.length(); i++) {
            JSONArray s = seen.getJSONArray(i), want = s.getJSONArray(3);
            final List<double[]> got = new ArrayList<>();
            h.see(s.getDouble(0), s.getInt(1), points(s.optJSONArray(2)), o.getDouble("wide") * 2, new Hands.Out() { public void event(double t, int held) { got.add(new double[] {t, held}); } public void star() { } });
            must(got.size() == want.length() && (got.isEmpty() || Math.abs(got.get(0)[0] - want.getJSONArray(0).getDouble(0)) < 1e-6 && got.get(0)[1] == want.getJSONArray(0).getInt(1)), "letras seguidas, passo " + i);
        }
        int n = 0;
        for (Object x : runs) {
            Escola e = new Escola(((JSONArray) x).getInt(0));
            for (Object y : ((JSONArray) x).getJSONArray(1)) {
                JSONArray s = (JSONArray) y;
                if (s.getInt(1) >= 0) e.pick(s.getInt(1));
                String say = e.step(s.getDouble(0), s.getInt(2), s.getInt(3));
                must(say.equals(s.getString(4)) && e.at == s.getInt(5) && e.good == s.getInt(6) && e.known == s.getInt(7), "escolinha, passo " + n + ": " + say + " x " + s);
                n++;
            }
        }
        System.out.println("  ok   Libras: " + hands.length() + " mãos, " + seen.length() + " leituras e " + n + " passos da escolinha iguais aos da web");
    }

    /** Beliscões que chegam atrasados, iguais em air.js e Air, e a partida que sai deles. */
    private static void air(JSONArray all) {
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.getJSONObject(i);
            JSONArray n = o.getJSONArray("notes"), steps = o.getJSONArray("steps");
            Rules.Note[] notes = new Rules.Note[n.length()];
            for (int k = 0; k < notes.length; k++) { JSONArray a = n.getJSONArray(k); notes[k] = new Rules.Note(a.getInt(0), a.getInt(1), a.getInt(2), a.getInt(3)); }
            Thumbs.air(notes, o.getInt("lanes"), o.getInt("diff"));
            JSONArray cut = o.getJSONArray("cut");
            for (int k = 0; k < notes.length; k++) must(notes[k].pull == null && notes[k].mask == cut.getJSONArray(k).getInt(0) && notes[k].sus == cut.getJSONArray(k).getInt(1) && notes[k].worth == cut.getJSONArray(k).getInt(2), "nota " + k + " do roteiro " + i);
            Rules r = new Rules(notes, o.getInt("diff"), o.getInt("lanes"), false, null, DEAF);
            Air a = new Air(o.getDouble("lag"), o.getDouble("fix"));
            for (int k = 0; k < steps.length(); k++) {
                JSONArray s = steps.getJSONArray(k), put = s.getJSONArray(1), want = s.getJSONArray(3);
                for (int j = 0; j < put.length(); j++) a.put(put.getJSONArray(j).getDouble(0), put.getJSONArray(j).getInt(1));
                int[] got = a.read(s.getDouble(0));
                r.step(s.getDouble(0) - a.lag, got[0], got[1]);
                if (s.getInt(2) != 0) r.star();
                double[] now = {got[0], got[1], r.hits, r.misses, r.combo, r.score, r.rock, r.sp, r.mult()};
                for (int j = 0; j < now.length; j++) must(Math.abs(now[j] - want.getDouble(j)) < 1e-6, "mão, roteiro " + i + " passo " + k + " campo " + j + ": " + now[j] + " x " + want.getDouble(j));
            }
        }
        System.out.println("  ok   mão: iguais à web em " + all.length() + " roteiros");
    }

    /** Página de mentira: guarda os pedidos e responde quando o teste quer. */
    static final class Page implements Hand.Wire {
        final Hand hand; final List<JSONObject> asked = new ArrayList<>(); int how; boolean shut;
        Page(Hand h) { hand = h; }
        public void run(String s) { asked.add(new JSONObject(s)); }
        public void show(int h) { how = h; }
        public void close() { shut = true; }
        JSONObject last() { return asked.get(asked.size() - 1); }
        void say(String k, Object... kv) { JSONObject o = Online.msg("", kv); o.put("k", k); hand.said(o.toString()); }
        void open() { say("aberta", "n", last().getInt("n"), "ok", true, "lag", 92, "fix", 0); }
    }
    private static void play(Check.Phone p, int most) {     // quem belisca na hora certa: a notícia chega com a idade que tem
        Page w = p.page0;
        int held = 0;
        for (int k = 0; k < most && p.g.screen == Game.Screen.PLAY; k++) {
            double at = p.snd.pos - 100;                    // 92 da página e 8 da ponte
            int want = 0;
            for (Rules.Note n : p.g.rules.notes) if (n.st == 0 && n.ms <= at + 16 && n.ms > at - 60) want |= n.mask;
            for (int l = 0; l < p.g.rules.lanes; l++) if (p.g.rules.hold[l] != null) want |= 1 << l;
            if (held != 0 && (want & held) != 0 && want != held) w.say("e", "age", 250.5, "held", 0);
            if (want != held) w.say("e", "age", 250, "held", held = want);
            p.step(16);
            if (held != 0 && (p.g.rules.held & held) == held) { int keep = 0; for (int l = 0; l < p.g.rules.lanes; l++) if (p.g.rules.hold[l] != null) keep |= 1 << l; if (keep != held) w.say("e", "age", 250, "held", held = keep); }
        }
    }

    private static void screens(float vw) throws Exception {
        Map<String, String> prefs = new HashMap<>();
        prefs.put("lanes", "5");
        Check.Phone.camera = true;
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        Check.Phone.camera = false;
        String tail = "-" + (int) vw;
        float x = (vw - 480) / 2 + 12 * 0.9375f + 11.25f;
        p.step(16); Check.song(p, "Coco do Lobisomem");
        must(p.g.screen == Game.Screen.SONGS, "músicas");
        p.shot("mao-musicas-desligada" + tail);
        Check.part(p, "Com gestos"); p.step(16);
        Page w = p.page0;
        must(w != null && w.asked.isEmpty() && p.g.hand.adjusting, "o botão abre a tela da câmera");
        w.say("pronto"); p.step(16);
        must(w.last().getString("k").equals("abrir") && w.last().getInt("lanes") == 5 && !w.last().getBoolean("on") && w.how == Hand.FULL, "pedido de abrir: " + w.asked);
        w.say("salvar", "on", true, "fix", 12);
        w.say("sair"); p.step(16);
        must("1 12 pinca 0".equals(prefs.get("mao")) && w.how == Hand.AWAY && !w.shut, "ligada e guardada: " + prefs);
        p.shot("mao-musicas" + tail);

        Check.on(p, "Tocar");                                    // Tocar: a música espera a câmera
        for (int i = 0; i < 60; i++) { p.step(16); Thread.sleep(3); }
        must(p.g.screen == Game.Screen.LOADING && !p.snd.on && w.last().getString("k").equals("tocar") && w.last().getInt("fix") == 12, "sem câmera não começa: " + p.g.screen);
        w.say("anda", "v", 0.4, "text", "Baixando o leitor de mãos...");
        p.shot("mao-espera" + tail);
        w.say("aberta", "n", w.last().getInt("n"), "ok", false, "why", "A câmera não foi liberada. Libere a câmera para o jogo nas permissões e tente de novo.");
        p.step(16); p.shot("mao-negada" + tail);
        p.tap(vw / 2 - 180 + 150, 95 + 129);                 // Tentar de novo
        must(w.last().getString("k").equals("tocar") && p.g.screen == Game.Screen.LOADING, "tentar de novo");
        w.say("aberta", "n", w.last().getInt("n") - 1, "ok", true, "lag", 92, "fix", 0);
        p.step(16);
        must(p.g.screen == Game.Screen.LOADING, "resposta velha não vale");
        w.open(); p.step(16); p.step(16);
        must(p.g.screen == Game.Screen.PLAY && w.how == Hand.SMALL, "câmera pronta, começa: " + p.g.screen);
        for (Rules.Note n : p.g.rules.notes) must(n.pull == null && Integer.bitCount(n.mask) <= 2, "notas do modo mão");
        int none = p.g.rules.misses;
        while (p.snd.pos < 1000) p.step(16);
        for (float[] b : p.g.board.pads) p.tap(b[0], b[1]);  // a tela e o controle não tocam nota
        p.g.pad(0, true); p.step(16); p.g.pad(0, false); p.step(16);
        must(p.g.rules.held == 0 && p.g.rules.misses == none, "botão tocou nota no modo mão");
        play(p, 900);
        must(p.g.rules.hits > 5 && p.g.rules.misses == 0, "acertos com a mão: " + p.g.rules.hits + ", erros " + p.g.rules.misses);
        p.shot("mao-partida" + tail);
        double at = p.snd.pos;
        p.g.rules.sp = Rules.SP_MAX; w.say("star"); p.step(16);
        must(p.g.rules.spOn, "as duas mãos no alto soltam o Star Power");
        w.say("caiu"); p.step(16);
        must(p.g.screen == Game.Screen.PAUSE && !p.snd.on && p.g.headline.contains("câmera"), "câmera caída não pausou: " + p.g.screen);
        p.step(16); p.shot("mao-caiu" + tail);
        must(w.how == Hand.AWAY, "na pausa o quadrinho some");
        float bx = vw / 2 + 100, by = (360 - 286) / 2f + 240;
        p.tap(bx, by);
        must(p.g.screen == Game.Screen.LOADING && w.last().getString("k").equals("tocar"), "continuar chama a câmera");
        p.g.key(Game.Key.BACK); p.step(16);
        must(p.g.screen == Game.Screen.PAUSE, "Voltar na espera cai na pausa, sem perder a partida");
        p.tap(bx, by); w.open(); p.step(16);
        must(p.g.screen == Game.Screen.PLAY && Math.abs(p.snd.pos - at) < 100, "continua de onde parou");
        play(p, 1 << 20);
        while (p.g.screen == Game.Screen.PLAY) p.step(16);
        must(p.g.screen == Game.Screen.END && !p.g.rules.failed() && p.g.rules.pct() > 95, "partida inteira: " + p.g.rules.hits + " de " + p.g.rules.notes.length);
        must(w.last().getString("k").equals("parar") && !w.shut, "no fim a câmera espera a próxima");
        List<String> kept = new ArrayList<>();
        for (String k : prefs.keySet()) if (k.startsWith("best")) kept.add(k);
        must(kept.size() == 1 && kept.get(0).endsWith("/5/mao"), "recorde à parte: " + kept);
        p.step(16);
        p.tap(vw / 2 + 189, 319);                           // Tocar de novo
        w.open(); p.step(16);
        must(p.g.screen == Game.Screen.PLAY && p.g.rules.score == 0, "de novo: " + p.g.screen);
        p.g.pause(); p.g.hand.close(); p.step(16);           // o que a MainActivity faz ao sair do aplicativo
        must(w.shut && p.g.screen == Game.Screen.PAUSE, "sair do aplicativo solta a câmera");
        p.tap(bx, by);
        Page again = p.page0;
        must(again != w, "voltar abre a página outra vez");
        again.say("pronto"); again.open(); p.step(16);
        must(p.g.screen == Game.Screen.PLAY, "voltar do segundo plano");
        p.g.key(Game.Key.BACK); p.step(16); p.step(16);
        p.tap(vw / 2 - 30, (360 - 286) / 2f + 14 + 228);     // Sair
        must(p.g.screen == Game.Screen.SONGS && !again.shut, "nas músicas a câmera espera: " + p.g.screen);
        for (int i = 0; i < 62; i++) p.step(1000);
        must(again.shut, "um minuto sem uso solta a câmera");
        Check.part(p, "Com gestos"); p.step(16);
        again = p.page0;
        must(p.g.hand.adjusting && again.how == Hand.FULL, "ligada, o botão das músicas abre o ajuste");
        again.say("pronto"); again.say("salvar", "on", false, "fix", 12); again.say("sair"); p.step(16); p.step(16);
        must("0 12 pinca 0".equals(prefs.get("mao")) && again.shut, "desligar solta a câmera: " + prefs);

        prefs.put("mao", "1 0");
        Check.Phone.camera = true; p = new Check.Phone(vw, prefs, null, true); Check.Phone.camera = false;
        p.step(16); Check.plank(p, 0); Check.on(p, "Tocar");
        p.page0.say("pronto");
        p.page0.say("aberta", "n", p.page0.last().getInt("n"), "ok", false, "why", "Não achei uma câmera neste aparelho.");
        for (int i = 0; i < 40; i++) { p.step(16); Thread.sleep(3); }
        p.tap(vw / 2 + 110, 95 + 129);                       // Tocar sem gestos
        final Check.Phone q = p;
        p.until(() -> q.g.screen == Game.Screen.PLAY, 16, "tocar sem gestos");
        while (p.snd.pos < 500) p.step(16);
        p.g.touch(0, p.g.board.pads[0][0], p.g.board.pads[0][1], 0); p.step(16);
        must(p.g.rules.held == 1, "sem a mão, a tela volta a valer");
        p.g.touch(0, 0, 0, 3); p.g.key(Game.Key.BACK); p.step(16); p.step(16);
        p.tap(vw / 2 - 30, (360 - 286) / 2f + 14 + 228); p.g.key(Game.Key.BACK); p.step(16); p.step(16);
        must(p.g.screen == Game.Screen.MENU && p.page0.shut, "no menu a câmera desliga: " + p.g.screen);
        for (int i = 0; i < 9; i++) { p.g.key(Game.Key.DOWN); p.step(16); }
        p.g.key(Game.Key.OK); p.step(16);
        must(p.g.screen == Game.Screen.OPTIONS, "opções");
        Check.option(p, "hand");
        p.shot("mao-opcoes" + tail);
        must(p.g.hand.adjusting, "o botão das opções abre a tela da câmera");
    }

    /** Guitarra no braço (#169): Tocar começa a partida, com quatro notas, sem exigir aula nenhuma; é sempre a página que lê, e o recorde é à parte. */
    private static void arm(float vw) throws Exception {
        Map<String, String> prefs = new HashMap<>();
        prefs.put("lanes", "5");
        Check.Phone.camera = true;
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        Check.Phone.camera = false;
        p.step(16); Check.plank(p, 0); Check.part(p, "Com gestos");
        Page w = p.page0;
        w.say("pronto"); w.say("salvar", "on", true, "fix", 0); w.say("modo", "mode", "braco"); w.say("sair"); p.step(16);
        must("1 0 braco 0".equals(prefs.get("mao")) && p.g.hand.label().contains("teste"), "jeito guardado: " + prefs);
        p.shot("braco-musicas-" + (int) vw);
        must(p.g.steps.at == Steps.DIFF, "com a câmera ligada, o passo seguinte é a dificuldade: " + p.g.steps.at);
        Check.on(p, "Instrumento"); p.step(16); must(p.g.steps.at == Steps.PART, "o rodapé leva para trás"); Check.on(p, "Dificuldade"); p.step(16); must(p.g.steps.at == Steps.DIFF, "e para a frente");
        w.say("braco", "v", new JSONObject("{\"size\":0.3}"));
        must(prefs.get("braco").contains("0.3"), "a aula, para quem a faz, fica guardada");
        Check.on(p, "Tocar");
        for (int i = 0; i < 60; i++) { p.step(16); Thread.sleep(3); }
        must(w.last().getString("k").equals("tocar") && w.last().getInt("lanes") == 4 && w.last().getString("mode").equals("braco") && w.last().getJSONObject("arm").getDouble("size") == 0.3, "pedido de tocar: " + w.last());
        w.open(); p.step(16); p.step(16);
        must(p.g.screen == Game.Screen.PLAY && p.g.rules.lanes == 4 && w.how == Hand.SMALL, "quatro notas: " + p.g.screen);
        play(p, 1 << 20);
        while (p.g.screen == Game.Screen.PLAY) p.step(16);
        must(p.g.screen == Game.Screen.END && p.g.rules.pct() > 95, "partida inteira: " + p.g.rules.hits);
        boolean kept = false;
        for (String k : prefs.keySet()) if (k.startsWith("best2/")) { must(k.endsWith("/4/braco"), "recorde à parte: " + k); kept = true; }
        must(kept, "recorde guardado");
        p.g.hand.close();
    }

    /** Quem escolhe Libras: primeiro a escolinha, depois um sinal por compasso. */
    private static void libras(float vw) throws Exception {
        Map<String, String> prefs = new HashMap<>();
        prefs.put("lanes", "5"); prefs.put("mao", "1 12");   // guardado antes de Libras existir
        Check.Phone.camera = true;
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        Check.Phone.camera = false;
        String tail = "-" + (int) vw;
        float x = (vw - 480) / 2 + 12 * 0.9375f + 11.25f;
        p.step(16); Check.plank(p, 0); Check.part(p, "Com gestos");
        Page w = p.page0;
        w.say("pronto"); p.step(16);
        must(w.last().getString("mode").equals("pinca") && w.last().getJSONArray("known").length() == 0 && w.last().getBoolean("on") && w.last().getInt("fix") == 12, "o que estava guardado vale: " + w.asked);
        w.say("modo", "mode", "libras"); w.say("sair"); p.step(16);
        must("1 12 libras 0".equals(prefs.get("mao")), "jeito guardado: " + prefs);
        Check.on(p, "Tocar"); p.step(16);
        must(p.g.screen == Game.Screen.SONGS && p.g.hand.adjusting && w.how == Hand.FULL && w.last().getString("k").equals("abrir") && w.last().getString("mode").equals("libras"), "sem letra nenhuma, Tocar leva à escolinha: " + p.g.screen);
        w.say("aprendeu", "known", new JSONArray("[3]")); w.say("sair"); p.step(16); Check.on(p, "Tocar");
        must(p.g.hand.adjusting && w.last().getJSONArray("known").toString().equals("[3]"), "uma letra ainda não basta");
        w.say("aprendeu", "known", new JSONArray("[0,3,4]")); w.say("sair"); p.step(16);
        must("1 12 libras 25".equals(prefs.get("mao")), "letras guardadas: " + prefs);
        p.shot("libras-musicas" + tail);
        prefs.put("diff", "2");
        Check.Phone.camera = true; p = new Check.Phone(vw, prefs, null, true); Check.Phone.camera = false;      // outra visita, no Difícil: há sinais das duas mãos
        p.step(16); Check.plank(p, 0); Check.on(p, "Tocar");
        w = p.page0; w.say("pronto");
        must(w.last().getString("k").equals("tocar") && w.last().getString("mode").equals("libras"), "pedido de tocar: " + w.asked);
        w.open();
        final Check.Phone q = p;
        p.until(() -> q.g.screen == Game.Screen.PLAY, 16, "partida em Libras");
        must(p.g.rules.lanes == 6 && p.g.rules.late == Libras.LATE, "seis pistas: " + p.g.rules.lanes);
        int two = 0;
        for (Rules.Note n : p.g.rules.notes) { must((n.mask & ~25) == 0 && n.sus == 0 && n.pull == null, "só as letras aprendidas"); two += Integer.bitCount(n.mask) - 1; }
        must(two > 0, "nenhum sinal das duas mãos");
        while (p.snd.pos < p.g.rules.notes[0].ms - 300) p.step(16);
        must(w.last().getString("k").equals("vez") && w.last().getInt("mask") == p.g.rules.notes[0].mask, "o próximo sinal vai para o quadrinho: " + w.last());
        p.shot("libras-partida" + tail);
        List<Integer> told = new ArrayList<>(), due = new ArrayList<>();
        int held = 0;
        while (p.g.screen == Game.Screen.PLAY && p.g.rules.first < p.g.rules.notes.length) {       // a mão já fica pronta para o sinal que o quadrinho mostra
            int want = w.last().getString("k").equals("vez") ? w.last().getInt("mask") : held;
            if (want != 0 && want != held) w.say("e", "age", 200, "held", held = want);
            p.step(16);
        }
        must(p.g.rules.hits == p.g.rules.notes.length && p.g.rules.misses == 0, "sinais: " + p.g.rules.hits + " de " + p.g.rules.notes.length + ", erros " + p.g.rules.misses);
        for (JSONObject o : w.asked) if (o.getString("k").equals("vez")) told.add(o.getInt("mask"));
        for (Rules.Note n : p.g.rules.notes) due.add(n.mask);
        due.add(0);
        must(told.equals(due), "um aviso por sinal, e só quando muda: " + told.size() + " x " + due.size());
        while (p.g.screen == Game.Screen.PLAY) p.step(16);
        must(p.g.screen == Game.Screen.END && prefs.containsKey("best2/" + p.g.song.map() + "/2/5/libras"), "recorde à parte: " + prefs.keySet());
        p.step(16);
        p.tap(vw / 2 + 189, 319);                        // Tocar de novo
        w.open(); p.step(16);
        must(p.g.screen == Game.Screen.PLAY && p.g.rules.lanes == 6 && p.g.rules.notes.length == due.size() - 1, "de novo: " + p.g.screen);
        p.g.key(Game.Key.BACK); p.step(16); p.step(16);
        p.tap(vw / 2 - 30, (360 - 286) / 2f + 14 + 228);     // Sair

        Check.on(p, "Tocar");                                    // a câmera não abre, e a pessoa segue sem a mão: voltam as cordas dela
        w.say("aberta", "n", w.last().getInt("n"), "ok", false, "why", "Não achei uma câmera neste aparelho.");
        for (int i = 0; i < 40; i++) { p.step(16); Thread.sleep(3); }
        p.tap(vw / 2 + 110, 95 + 129);
        p.until(() -> q.g.screen == Game.Screen.PLAY, 16, "tocar sem gestos");
        must(p.g.rules.lanes == 5 && p.g.rules.late == Rules.WINDOW && p.g.board.letters == null && p.g.rules.notes.length > due.size(), "sem a mão, a música inteira em 5 cordas");
    }
}
