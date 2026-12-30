package br.guitarrero;

import static br.guitarrero.Check.must;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/** Manobras do manche (#22): o mesmo roteiro da web (tests/moves_test.mjs), partidas com o controle na mão e a opção. */
final class MovesCheck {
    static void run(File script) throws Exception {
        JSONArray all = new JSONArray(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        int won = 0;
        for (int s = 0; s < all.length(); s++) {
            JSONObject o = all.getJSONObject(s);
            int diff = o.getInt("diff"), lanes = o.getInt("lanes");
            JSONArray b = o.getJSONArray("beats"), r = o.getJSONArray("bars"), l = o.getJSONArray("notes"), steps = o.getJSONArray("steps"), want = o.getJSONArray("want");
            int[] beats = new int[b.length()]; boolean[] bar = new boolean[beats.length];
            for (int i = 0; i < beats.length; i++) beats[i] = b.getInt(i);
            for (int i = 0; i < r.length(); i++) bar[r.getInt(i)] = true;
            Rules.Note[] notes = new Rules.Note[l.length()];
            for (int i = 0; i < notes.length; i++) { JSONArray n = l.getJSONArray(i); notes[i] = new Rules.Note(n.getInt(0), n.getInt(1), n.getInt(2), n.getInt(3)); }
            Rules p = new Rules(notes, diff, lanes, false, null, CrowdCheck.QUIET);
            Moves m = new Moves(notes, new Moons(notes, beats, bar, lanes, null), beats, bar, lanes, diff);
            JSONArray list = new JSONArray();
            for (Moves.Move x : m.list) list.put(new JSONArray(new int[] {x.n.ms, x.kind, x.dir, (int) Math.round(x.beat * 100)}));
            must(list.toString().equals(o.getJSONArray("list").toString()), "manobras do roteiro " + s + ": " + list + " x " + o.getJSONArray("list"));
            for (int i = 0, k = 0; i < steps.length(); i++) {
                JSONArray q = steps.getJSONArray(i);
                double t = q.getDouble(0);
                p.step(t, q.getInt(1), q.getInt(2));
                m.on = q.getInt(5) == 1; m.stick(0, q.getDouble(3)); m.stick(1, q.getDouble(4));
                Moves.Move ok = m.step(t, p.hold);
                if (ok != null) p.trick(ok.n);
                if (k >= want.length() || want.getJSONArray(k).getInt(0) != i) continue;
                JSONArray w = want.getJSONArray(k++);
                Moves.Move at = m.of(notes[Math.min(notes.length - 1, p.first + 1)]);
                double[] got = {i, m.i, m.count, m.part, m.busy(t) ? 1 : 0, at == null ? 0 : at.kind, m.last == null ? -1 : m.lastAt, m.lastOk ? 1 : 0, p.sp};
                for (int j = 0; j < got.length; j++) must(Math.abs(got[j] - w.getDouble(j)) < 1e-6, "manobras, roteiro " + s + " passo " + i + " campo " + j + ": " + got[j] + " x " + w.getDouble(j));
            }
            must(m.count == o.getInt("count"), "manobras certas");
            won += m.count;
        }
        System.out.println("  ok   manobras: escolhas iguais às da web em " + all.length() + " roteiros, com " + won + " certas");
    }

    private static final String[] NAME = {"", "puxada", "fole", "empurrao", "abre"};
    /** Uma partida no controle até a manobra last. does: faz os gestos; se não, deixa o manche parado. */
    private static Check.Phone play(int vw, int diff, int last, boolean does, Map<String, String> prefs, String tag) throws Exception {
        Check.Phone p = vw == 440 ? UprightCheck.phone(440, 978, prefs) : new Check.Phone(vw, prefs, null, true);
        p.step(16);
        p.g.pad(0, true); p.g.pad(0, false); p.g.stick();
        p.g.open("baiao-do-quintal", diff, 4, 1);
        p.until(() -> p.g.screen == Game.Screen.PLAY, 16, "abrir");
        p.until(() -> p.snd.on, 16, "entrada");
        Rules r = p.g.rules;
        Moves m = p.g.board.moves;
        must(m.list.size() > last, "manobras da música: " + m.list.size());
        if (diff == 2 && last > 1) {                                    // a música de teste não tem nota para o fole: a terceira cresce, e as do meio saem da frente
            Moves.Move x = m.list.get(last);
            x.n.sus = 1900;
            for (Rules.Note n : r.notes) if (n.ms > x.n.ms && n.ms < x.n.ms + 2000) n.st = 1;
            m.list.set(last, new Moves.Move(x.n, Moves.PUMP, x.dir, x.beat));
        }
        double[] up = new double[4];
        Set<String> shots = new HashSet<>();
        int next = 0, asked = 0;
        double wasSp = 0;
        while (p.g.screen == Game.Screen.PLAY && m.i <= last || r.now < m.lastAt + 200) {
            for (; next < r.notes.length && r.notes[next].ms <= p.snd.pos; next++) for (int l = 0; l < 4; l++) if ((r.notes[next].mask >> l & 1) != 0 && r.notes[next].st == 0) { p.g.pad(l, false); p.g.pad(l, true); up[l] = r.notes[next].ms + Math.max(60, r.notes[next].sus + 40); }
            Moves.Move w = m.next();
            double t = w == null ? -1e9 : r.now - w.n.ms, a = 0, b = 0;
            if (does && w != null && t > 60) {
                if (w.kind == Moves.LEAN && t > 200) a = w.dir; else if (w.kind == Moves.FLICK) b = w.dir * 0.9; else if (w.kind == Moves.PUMP) a = Math.cos(Math.PI * t / w.beat); else if (w.kind == Moves.WIDE && t > 200) { a = -1; b = 0.9; }
            }
            p.g.stick(0, (float) a, -0.3f); p.g.stick(1, (float) b, 0);
            int i = m.i, count = m.count;
            wasSp = r.sp;
            p.step(16);
            for (int l = 0; l < 4; l++) if (up[l] > 0 && p.snd.pos >= up[l]) { p.g.pad(l, false); up[l] = 0; }
            if (m.i > i) { asked++; must((m.count > count) == does, tag + ": manobra " + NAME[m.last.kind]); if (does) must(r.sp >= Math.min(Rules.SP_MAX, wasSp + Rules.SP_MAX / 16.0) || r.spOn, "a garrafa não encheu"); }
            String k = tag == null ? "" : tag + "-" + vw + "-";
            if (tag == null) continue;
            if (w != null && t > -700 && t < 0 && shots.add(NAME[w.kind] + 0)) p.shot(k + NAME[w.kind] + "-longe");
            if (w != null && t > -330 && t < 0 && shots.add(NAME[w.kind] + 1)) p.shot(k + NAME[w.kind] + "-vem");
            if (does && w != null && m.next() == w && m.part > 0.4 && m.part < 1 && shots.add(NAME[w.kind] + 2)) p.shot(k + NAME[w.kind] + "-meio");
            if (m.last != null && r.now - m.lastAt > 100 && r.now - m.lastAt < 200 && shots.add(NAME[m.last.kind] + 3)) p.shot(k + NAME[m.last.kind] + (does ? "-valeu" : "-passou"));
        }
        must(asked == last + 1 && m.count == (does ? last + 1 : 0), tag + ": " + m.count + " de " + asked);
        must(r.misses == 0 && r.combo == r.hits, tag + ": a manobra custou " + r.misses + " notas");
        return p;
    }

    static void screens() throws Exception {
        for (int vw : new int[] {640, 800}) {
            play(vw, 2, 2, true, new HashMap<>(), "manobra");
            play(vw, 3, 0, true, new HashMap<>(), "manobra");
        }
        play(440, 2, 2, true, new HashMap<>(), "manobra");
        play(640, 2, 2, true, new HashMap<>(Map.of("calm", "1")), "manobra-parada");
        Check.Phone p = play(800, 2, 1, false, new HashMap<>(), "manobra-errada");
        p.g.touch(0, 40, 200, 0); p.step(16);
        must(!p.g.board.moves.on, "no toque, as manobras somem");
        Check.Phone q = play(640, 2, 0, false, new HashMap<>(Map.of("moves", "0")), null);
        q.g.stick(); q.step(16);
        must(!q.g.board.moves.on && q.g.board.moons.on, "desligadas em Opções, ficam só as luas");

        Map<String, String> prefs = new HashMap<>();         // a opção só aparece para quem está com o manche
        Check.Phone o = new Check.Phone(640, prefs, null, true);
        o.step(16);
        Check.openOptions(o);
        must(o.g.panel.find(640, "moves") == null, "sem o manche, a opção não aparece");
        o.g.stick(0, 0.9f, 0); o.g.stick(0, 0, 0); o.step(16);
        for (Game.Key k : new Game.Key[] {Game.Key.DOWN, Game.Key.DOWN, Game.Key.DOWN, Game.Key.RIGHT, Game.Key.DOWN, Game.Key.DOWN, Game.Key.OK}) { o.g.key(k); o.step(16); }
        must("0".equals(prefs.get("moves")), "Manobras em Opções: " + prefs);
        o.shot("manobra-opcao");
        System.out.println("  ok   manobras: puxada, empurrão, fole e dois manches no controle enchem a garrafa; quem não faz não perde nada; no toque e com a opção desligada elas somem");
    }
}
