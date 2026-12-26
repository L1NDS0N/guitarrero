package br.guitarrero;

import static br.guitarrero.Check.must;

import java.io.File;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Plateia: eventos iguais aos da web, a mesma conferência do servidor, a sala da Wi-Fi com gente assistindo e as telas. */
final class CrowdCheck {
    private static final Rules.Events QUIET = new Rules.Events() { public void hit() { } public void miss() { } public void star() { } public void say(String s) { } public void phrase(String s) { } public void cast(String s) { } };

    private static Rules rules(JSONObject o) {
        JSONArray a = o.getJSONArray("notes");
        Rules.Note[] notes = new Rules.Note[a.length()];
        for (int i = 0; i < notes.length; i++) { JSONArray n = a.getJSONArray(i); notes[i] = new Rules.Note(n.getInt(0), n.getInt(1), n.getInt(2), n.getInt(3)); }
        if (!o.isNull("touch")) Thumbs.fit(notes, o.getInt("lanes"), o.getInt("diff"), o.getJSONObject("touch").getBoolean("split"), o.getJSONObject("touch").getBoolean("easy"));
        return new Rules(notes, o.getInt("diff"), o.getInt("lanes"), false, o.isNull("mode") ? null : o.getString("mode"), QUIET);
    }
    /** O que se vê na tela, em números: look() de tests/tape_test.mjs. */
    private static double[] look(Rules p) {
        double pow = 0, flame = 0, cord = 0, end = 0;
        for (String k : p.powers) pow = pow * 4 + java.util.Arrays.asList(Rules.POWERS).indexOf(k) + 1;
        for (double v : p.flame) flame = flame * 3 + v;
        for (int l = 0; l < p.lanes; l++) cord = cord * 3 + p.cord[l] + p.cordAt[l] / 1000;
        for (Rules.Note n : p.notes) if (n.end != null) for (double v : n.end) if (v >= 0) end += v;
        return new double[] {p.hits, p.misses, p.combo, p.best, p.level, p.mult(), p.score, p.rock, p.sp, p.spOn ? 1 : 0, p.first, p.missFlash, p.slipFlash, p.spFlash, p.breu, p.susto, p.dead, p.deadHits, p.held, p.gone.size(), pow, flame, cord, end};
    }

    static void run(File f) throws Exception {
        JSONObject all = new JSONObject(new String(Files.readAllBytes(f.toPath()), "UTF-8"));
        JSONArray tapes = all.getJSONArray("tapes"), logs = all.getJSONArray("logs");
        int seen = 0, same = 0;
        for (int k = 0; k < tapes.length(); k++) {
            JSONObject o = tapes.getJSONObject(k);
            JSONArray log = o.getJSONArray("log"), want = o.getJSONArray("want");
            Rules p = rules(o);
            Tape.Feed feed = new Tape.Feed();
            must(feed.push(0, log), "começo da lista");
            for (int i = 0; i < want.length(); i++, seen++) {
                JSONArray w = want.getJSONArray(i);
                feed.step(p, w.getDouble(0));
                double[] got = look(p);
                for (int j = 0; j < got.length; j++) must(Math.abs(got[j] - w.getDouble(j + 1)) < 1e-6, "partida " + k + " em " + w.getDouble(0) + " ms, campo " + j + ": " + got[j] + " x " + w.get(j + 1));
            }
            if (o.isNull("steps")) continue;
            int off = o.getInt("off");                      // e quem toca aqui anota os mesmos eventos
            for (int i = 0; off != 0 && i < o.getJSONArray("notes").length(); i++) { JSONArray n = o.getJSONArray("notes").getJSONArray(i); n.put(0, n.getInt(0) + off); }
            Rules q = rules(o);
            JSONObject th = o.optJSONObject("touch");
            q.tape = new Tape(off, th != null, th != null && th.getBoolean("split"), th != null && th.getBoolean("easy"));
            q.now = 0;
            JSONArray steps = o.getJSONArray("steps");
            for (int i = 0; i < steps.length(); i++) {
                JSONArray s = steps.getJSONArray(i);
                q.step(s.getDouble(0), s.getInt(1), s.getInt(2), s.getInt(4));
                if (s.getInt(3) == 1) q.star();
                if (q.team) q.rock = s.getDouble(5);
                q.tape.step(i, q);
            }
            q.tape.end(q);
            must(q.tape.l.n == log.length(), "partida " + k + ": anotou " + q.tape.count() + " eventos, e a web " + log.length() / 3);
            for (int i = 0; i < log.length(); i++) must(q.tape.l.a[i] == log.getLong(i), "partida " + k + ", número " + i + ": " + q.tape.l.a[i] + " x " + log.getLong(i));
            same++;
        }
        for (int k = 0; k < logs.length(); k++) {
            JSONArray c = logs.getJSONArray(k), l = c.getJSONArray(0);
            Crowd.Log g = new Crowd.Log(1000000, 10, 5);
            int got = 9;
            for (int i = 0; i < l.length(); i++) got = g.add(l.getJSONArray(i).getJSONObject(0), l.getJSONArray(i).getLong(1));
            must(got == c.getInt(1) && g.next() == c.getInt(2), "lote " + k + ": " + got + " e " + g.next() + ", e no servidor " + c.getInt(1) + " e " + c.getInt(2) + ": " + l.getJSONArray(l.length() - 1));
        }
        must(same > 5, "poucas partidas anotadas: " + same);
        System.out.println("  ok   eventos: " + tapes.length() + " partidas refeitas igual à web em " + seen + " momentos, " + same + " anotadas aqui, " + logs.length() + " lotes conferidos como no servidor");
    }
}
