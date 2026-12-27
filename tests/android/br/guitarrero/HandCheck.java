package br.guitarrero;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Tocar com a mão: a mesma conta da web, e as telas com uma página de mentira no lugar do WebView. */
final class HandCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }

    static void all(File script) throws Exception {
        air(new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8")));
        for (float vw : new float[] {640, 800}) screens(vw);
        System.out.println("  ok   mão: botões, câmera negada, espera, partida, pausa com a câmera caída, recorde à parte e câmera solta");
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
            Rules r = new Rules(notes, o.getInt("diff"), o.getInt("lanes"), false, null, new Rules.Events() { public void hit() { } public void miss() { } public void star() { } public void say(String s) { } public void phrase(String s) { } public void cast(String s) { } });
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
        float x = (vw - 480) / 2 + 12 * 0.9375f + 11.25f, side = (vw - 480) / 2 + 332 * 0.9375f, hx = side + 80, hy = 278, play = side + 40;
        p.step(16); p.tap(x + 60, 87 + 15); p.tap(x + 60, 87 + 33 + 15);
        must(p.g.screen == Game.Screen.SONGS, "músicas");
        p.shot("mao-musicas-desligada" + tail);
        p.tap(hx, hy); p.step(16);
        Page w = p.page0;
        must(w != null && w.asked.isEmpty() && p.g.hand.adjusting, "o botão abre a tela da câmera");
        w.say("pronto"); p.step(16);
        must(w.last().getString("k").equals("abrir") && w.last().getInt("lanes") == 5 && !w.last().getBoolean("on") && w.how == Hand.FULL, "pedido de abrir: " + w.asked);
        w.say("salvar", "on", true, "fix", 12);
        w.say("sair"); p.step(16);
        must("1 12".equals(prefs.get("mao")) && w.how == Hand.AWAY && !w.shut, "ligada e guardada: " + prefs);
        p.shot("mao-musicas" + tail);

        p.tap(play, 333);                                    // Tocar: a música espera a câmera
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
        p.tap(hx, hy);
        must("0 12".equals(prefs.get("mao")), "desligar na tela de músicas: " + prefs);

        prefs.put("mao", "1 0");
        Check.Phone.camera = true; p = new Check.Phone(vw, prefs, null, true); Check.Phone.camera = false;
        p.step(16); p.tap(x + 60, 87 + 15); p.tap(play, 333);
        p.page0.say("pronto");
        p.page0.say("aberta", "n", p.page0.last().getInt("n"), "ok", false, "why", "Não achei uma câmera neste aparelho.");
        for (int i = 0; i < 40; i++) { p.step(16); Thread.sleep(3); }
        p.tap(vw / 2 + 110, 95 + 129);                       // Tocar sem a mão
        final Check.Phone q = p;
        p.until(() -> q.g.screen == Game.Screen.PLAY, 16, "tocar sem a mão");
        while (p.snd.pos < 500) p.step(16);
        p.g.touch(0, p.g.board.pads[0][0], p.g.board.pads[0][1], 0); p.step(16);
        must(p.g.rules.held == 1, "sem a mão, a tela volta a valer");
        p.g.touch(0, 0, 0, 3); p.g.key(Game.Key.BACK); p.step(16); p.step(16);
        p.tap(vw / 2 - 30, (360 - 286) / 2f + 14 + 228); p.tap(side + 120, 333); p.step(16);
        must(p.g.screen == Game.Screen.MENU && p.page0.shut, "no menu a câmera desliga: " + p.g.screen);
        for (int i = 0; i < 9; i++) { p.g.key(Game.Key.DOWN); p.step(16); }
        p.g.key(Game.Key.OK); p.step(16);
        must(p.g.screen == Game.Screen.OPTIONS, "opções");
        p.tap(vw / 2 + 100, 7 + 52 + 5 * 41 + 18);
        p.shot("mao-opcoes" + tail);
        p.tap(vw / 2 + 100 - 270, 7 + 52 + 41 + 18);
        must(p.g.hand.adjusting, "o botão das opções abre a tela da câmera");
    }
}
