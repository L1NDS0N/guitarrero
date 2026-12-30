package br.guitarrero;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Plateia: assistir a uma sala em jogo (Wi-Fi ou internet) e, para quem joga, ver quantos assistem e fechar. Igual a web/js/stands.js.
 * Quem assiste refaz a partida dos dois pelos eventos (Tape), WAIT ms atrás; nada daqui encosta no relógio de quem joga.
 */
final class Stands {
    private static final int BACK = 20000, FRESH = 400, DRIFT = 300, SURE = 2500;      // ms tentando voltar; evento mais velho que isso não faz som; som fora do lugar; segundo toque para fechar

    /** Uma música em jogo na sala, vista daqui. */
    private static final class Round {
        double at;
        int lanes;
        String mode;
        JSONArray players;
        final Tape.Feed[] feeds = {new Tape.Feed(), new Tape.Feed()};
        final int[] k = new int[2], used = new int[2];
        final Rules[] plays = new Rules[2];
    }

    private final Game g;
    private final Art a;
    private JSONObject code;                                // o pedido para assistir, com as letras da sala ou o id da lista; null: não estou na plateia
    private String key = "";
    JSONObject seat;
    private JSONObject over, last;                          // o resultado na tela; o que chegou e ainda não é hora de mostrar
    private Round round;
    private boolean want, running, sounding;
    private int eye, beat;
    private double now;
    private long lastAt, lostAt, againAt, pingAt, seekAt, frameAt;   // horas, no relógio dos quadros
    private volatile boolean away;                          // saiu do aplicativo
    // A música: de quem é a conferência, o que ela achou e o que já está carregado
    private String asked = "";
    private volatile String checked = "", failed = "";
    private volatile Library.Song mine;
    private volatile Object[] loaded;                       // {ficha, notas}
    private volatile boolean loading;
    // Quem joga
    private volatile int n;
    private boolean told, open = true, on = true, near;     // near: a outra pessoa da sala quer ver a minha esteira
    private Tape tape;
    private volatile long sure = -SURE;
    JSONArray cheers = new JSONArray();             // a última conta de reações, e quando chegou
    private long cheerAt = -Crowd.SHOWN, sentAt = -Crowd.CALM;

    Stands(Game g, Art a) { this.g = g; this.a = a; }

    /* ---------------------------------------------- quem joga */

    /** Começou a música: anota os eventos. Sem plateia, e sem a outra pessoa querendo ver (near), nada é mandado. */
    void start(Rules r, int off, int k) { r.tape = tape = new Tape(off, k); tape.back(n > 0, 0, near); }
    void step(long t, Rules r) { JSONObject m = r.tape == null ? null : r.tape.step(t, r); if (m != null) g.net.send(m); }
    void end(Rules r) { if (r.tape != null) for (JSONObject m : r.tape.end(r)) g.net.send(m); }
    /** Na sala: quantos assistem, e abrir ou fechar. Sala antiga não tem. */
    void button(float x, float y, float w) {
        if (told && g.room.optInt("size", 2) < 3) g.button(n > 0 ? n + " assistindo" : open ? "Plateia aberta" : "Plateia fechada", x, y, w, 30, false, false, () -> g.net.send(Online.msg("stands", "on", !on)));
    }
    // Na ponta da verga, antes da barra da música: embaixo dela estão a esteira, a placa e o nome de cada um
    // com a tela em pé, embaixo do placar, acima da placa da outra pessoa
    private float tagY() { return g.upright() ? 205 : 4; }
    private float tagW() { return g.upright() ? 96 : Math.min(96, g.width() / 2 - Hud.BAR_W / 2 - 4); }
    /** No meio da música, com gente assistindo. */
    void tag(long t) {
        if (n == 0) return;
        boolean ask = t - sure < SURE;
        float w = tagW();
        String s = ask ? "De novo fecha" : t - cheerAt < Crowd.SHOWN ? Crowd.said(cheers) : n + " assistindo";
        float x = g.upright() ? 5 : 2, y = tagY();
        a.rect(x, y, w, 22, ask ? 0xe6a32a16 : 0xcc140806);
        a.text(s, x + w / 2, y + 11, Math.min(13, 13 * (w - 6) / a.width(s, 13)), Art.CREAM, 0, false, false);
    }
    /** Dois toques no aviso fecham a plateia: um só pode ser dedo solto. */
    boolean tap(float x, float y, long t) {
        if (n == 0 || x > tagW() + 8 || y > tagY() + 30 || y < tagY() - 8) return false;
        if (t - sure < SURE) { g.net.send(Online.msg("stands", "on", false)); sure = -SURE; } else sure = t;
        return true;
    }

    boolean free() { return told && open; }                 // para os testes
    Rules[] plays() { return round.plays; }                 // idem

    /* ---------------------------------------------- recados da sala */

    /** true: era daqui. */
    boolean hear(JSONObject m, long t) throws JSONException {
        String k = m.getString("t");
        String at = m.optString("room") + m.optString("key");     // no torneio a chave é a mesma, e a sala muda a cada fase
        if (k.equals("room") && !at.equals(key)) {      // é assim que a sala sabe que este jogo tem plateia
            key = at; told = near = false; n = 0; open = on = true;
            g.net.send(Online.msg("stands", "on", true));
        }
        if (k.equals("stands")) {
            told = true; n = m.getInt("n"); open = m.getBoolean("open"); on = m.getBoolean("on");
            near = m.optBoolean("view");
            if (tape != null) tape.back(n > 0, m.getInt("next"), near);
            return true;
        }
        boolean ours = k.equals("seat") || k.equals("tape") || k.equals("final") || k.equals("out");
        if (k.equals("cheer")) { if (Crowd.cheer(m)) { cheers = m.getJSONArray("n"); cheerAt = t; } return true; }
        if (code == null) { if (k.equals("seat")) g.net.send(Online.msg("leave")); return ours; }      // desisti antes de a resposta chegar
        if (k.equals("seat")) seat(m);
        else if (k.equals("tape")) {
            if (round == null || m.getDouble("at") != round.at || !Crowd.tape(m)) return true;
            round.k[m.getInt("who")] = m.getInt("k");
            if (!round.feeds[m.getInt("who")].push(m.getInt("n"), m.getJSONArray("e"))) againAt = t;
        } else if (k.equals("final")) { last = m; lastAt = t + Tape.WAIT; }      // aqui a música ainda não acabou
        else if (k.equals("out")) leave(m.optString("why").equals("fechada") ? "Quem está tocando fechou a plateia." : "A sala acabou.");
        else if (k.equals("err")) leave(m.getString("text"));
        else if (k.equals("lost")) {
            if (lostAt == 0) lostAt = t;
            if (t - lostAt > BACK) leave(g.onLan() ? "A sala da Wi-Fi acabou ou saiu do alcance. Tente de novo." : "Sem conexão com o servidor. Tente de novo."); else againAt = t + 1200;
        } else return false;
        return true;
    }

    /* ---------------------------------------------- quem assiste */

    /** ask: watch com room, as quatro letras, ou com id, da lista de salas. */
    void enter(JSONObject ask, long t) {
        code = ask; want = false; lostAt = 0; seat = null; round = null; over = last = null; pingAt = t + 4000;
        asked = checked = failed = ""; mine = null; loaded = null; loading = false; away = false; cheerAt = t - Crowd.SHOWN; sentAt = t - Crowd.CALM;
        g.net.ask(code);
    }
    /** Sai da plateia; com texto, volta à tela das salas e diz por quê. */
    void leave(String text) {
        if (code == null) return;
        code = null; seat = null; round = null; over = last = null; asked = "";
        halt();
        g.net.send(Online.msg("leave"));
        g.stood(text);
    }
    void away() { if (code != null) away = true; }
    private void halt() { if (running) { running = sounding = false; g.snd.wide(false); g.snd.stop(); } }

    private void seat(JSONObject m) throws JSONException {
        boolean first = seat == null;
        seat = m; lostAt = 0;
        if (m.getString("phase").equals("tocando") && (round == null || round.at != m.getDouble("at"))) {
            halt();
            round = new Round();
            round.at = m.getDouble("at"); round.lanes = m.getInt("lanes"); round.mode = m.getString("mode"); round.players = m.getJSONArray("players");
            over = last = null;
        }
        if (first) g.go(Game.Screen.SEAT);
        final JSONObject card = m.getJSONObject("song");
        final String id = card.getString("id");
        if (id.equals(asked)) return;
        asked = id; mine = null; failed = ""; loaded = null;
        for (Library.Song s : g.lib.songs) if (s.root == null && s.id.equals(id)) mine = s;
        if (mine != null || !Card.own(card)) { checked = id; return; }
        checked = "";                                       // a do Estúdio é conferida pela soma do arquivo e das notas
        final List<Studio.Item> all = new ArrayList<>(g.studio.list());
        work(() -> {
            Library.Song s = null;
            try { s = g.block.find(card, all); } catch (IOException e) { g.host.log("ERRO plateia " + e); }
            if (id.equals(asked)) { mine = s; checked = id; }
        });
    }
    private static void work(Runnable r) { Thread t = new Thread(r, "plateia"); t.setDaemon(true); t.start(); }

    /** Tempo da música para quem assiste. */
    private double clock() { return g.net.now(false) - round.at - Tape.WAIT; }
    private boolean playing() { return seat != null && round != null && over == null && seat.optString("phase").equals("tocando"); }

    private void load() {
        final Library.Song s = mine;
        final String id = asked;
        loading = true; failed = "";
        work(() -> {
            try {
                Library.Chart c = g.lib.chart(s);
                File f = g.lib.audio(s, v -> id.equals(asked));
                g.snd.load(s.bundled, f, s.silence, null);
                if (id.equals(asked)) loaded = new Object[] {s, c, id};
            } catch (Exception e) { g.host.log("ERRO plateia " + e); if (id.equals(asked)) { failed = "A música não abriu. Dá para ver só o placar."; want = false; } }
            loading = false;
        });
    }

    /** A cada quadro, em qualquer tela. */
    void poll(long t) {
        if (code == null) return;
        if (away) { away = false; leave(""); return; }
        if (againAt != 0 && t >= againAt) { againAt = 0; g.net.ask(code); }
        if (t >= pingAt) { pingAt = t + 4000; g.net.ping(); }        // o relógio segue sendo conferido
        if (last != null && t >= lastAt) {
            over = last; last = null;
            now = 1e9;
            if (running) for (int i = 0; i < 2; i++) if (round.plays[i] != null) round.feeds[i].step(round.plays[i], now);      // o que faltava, se o som daqui vinha uns milissegundos atrás
            halt();
            if (g.screen == Game.Screen.WATCH) { g.snd.ambience(true); g.go(Game.Screen.SEAT); }
        }
        if (!want || !playing() || running || mine == null || loading || !g.net.synced()) return;
        Object[] l = loaded;
        if (l == null || l[2] != asked) { load(); return; }
        g.stage((Library.Song) l[0], (Library.Chart) l[1], round.lanes);
        running = true; sounding = false; beat = 0; frameAt = t;
        look(eye);
        g.go(Game.Screen.WATCH);
    }

    private void look(int i) {
        eye = round != null && i < round.players.length() ? i : 0;
        g.board.reset(); g.snd.duck(false);
        g.board.duo = round != null && round.players.length() == 2 ? new Duo(round.players, eye, round.mode) : null;
    }
    /** As notas da pessoa q, no instrumento e na dificuldade dela e como a tela dela as mudou (k, em Tape). */
    Rules.Note[] notes(JSONObject q, int k, int lanes) throws JSONException {
        int diff = q.getInt("diff");
        JSONArray own = g.chart.all.get(q.optString("part", "guitarra"));
        if (own == null && g.song.root == null) throw new JSONException("sem notas do instrumento");
        Rules.Note[] notes = g.song.root == null ? Library.Chart.notes(own, diff, lanes) : g.chart.notes(diff, lanes);
        Thumbs.dress(notes, lanes, diff, k, g.chart.beats, g.chart.bar, g.chart.moves, g.chart.climax);
        return notes;
    }
    /** A partida da pessoa i; refeita do começo se a tela dela muda as notas. */
    private Rules play(final int i) throws JSONException {
        final Round r = round;
        int k = r.k[i], diff = r.players.getJSONObject(i).getInt("diff");
        if (r.plays[i] != null && r.used[i] == k) return r.plays[i];
        r.used[i] = k;
        r.feeds[i].rewind();
        return r.plays[i] = new Rules(notes(r.players.getJSONObject(i), k, r.lanes), diff, r.lanes, false, r.mode, new Rules.Events() {
            private boolean live() { return i == eye && r.plays[i] != null && now - r.plays[i].now < FRESH; }      // nem da outra pessoa, nem de antes de eu chegar
            public void hit() { if (live()) g.snd.duck(false); }
            public void snap() { if (live()) g.snd.fx("snap", 1, 0.7f); }
            public void miss() { if (live()) g.missed(); }
            public void star() { if (live()) g.star(); }
            public void say(String s) { if (live()) g.say(s); }
            public void phrase(String kind) { if (live()) g.phrase(kind); }
            public void cast(String power) { }
        });
    }

    /** Um quadro da esteira de quem toca. */
    void frame(float vw, long t) {
        Round r = round;
        if (!running || r == null) { g.go(code == null ? Game.Screen.MENU : Game.Screen.SEAT); return; }
        double at = g.net.synced() ? clock() : now + g.offset() + t - frameAt;
        frameAt = t;
        if (!sounding && at >= 0 && at < g.song.length - 500) { sounding = true; seekAt = t; g.snd.start((int) at); }
        if (sounding && g.snd.playing()) {                  // o som manda, e o relógio da sala confere
            double p = g.snd.position();
            if (Math.abs(p - at) > DRIFT && t - seekAt > 4000) { seekAt = t; g.snd.start((int) Math.max(0, at)); } else if (Math.abs(p - at) < 2000) at = p;
        }
        now = at - g.offset();
        try {
            for (int i = 0; i < r.players.length(); i++) r.feeds[i].step(play(i), now);
            Rules p = r.plays[eye], q = r.players.length() > 1 ? r.plays[1 - eye] : null;
            if (q == null) g.board.mate = null;
            else {
                Board.Mate m = g.board.mate == null ? g.board.mate = new Board.Mate() : g.board.mate;
                JSONObject who = seat.getJSONArray("players").optJSONObject(1 - eye);
                m.name = Names.shown(r.players, 1 - eye); m.pic = r.players.getJSONObject(1 - eye).optString("pic"); m.online = who == null || who.optBoolean("online");
                m.score = q.score; m.mult = q.mult(); m.rock = (int) q.rock;
                if (g.board.duo != null) { g.board.duo.play(0, p, t); g.board.duo.play(1, q, t); g.board.duo.step(t, m.online); }
            }
            int[] b = g.chart.beats;
            while (beat + 1 < b.length && b[beat + 1] <= now) beat++;
            double b1 = beat + 1 < b.length ? b[beat + 1] : b[beat] + 500;
            g.watch(p, now, t, beat + Math.min(1, Math.max(0, (now - b[beat]) / (b1 - b[beat]))), g.song.root != null ? g.song.playing() : r.players.getJSONObject(eye).optString("part"));
            float w = 128, x = vw / 2 - (r.players.length() * (w + 6) + 70) / 2, y = g.upright() ? g.board.H - 92 : 318;
            for (int i = 0; i < r.players.length(); i++) { final int k = i; g.button(a.fit(Names.shown(r.players, i), 15, w - 12), x + i * (w + 6), y, w, 36, i == eye, false, () -> look(k)); }
            g.button("Sair", x + r.players.length() * (w + 6), y, 70, 36, false, false, () -> leave(""));
            if (g.upright()) torcida(vw / 2 - 153, y + 44, 98, 36, true, t); else torcida(vw - 104, 108, 98, 40, false, t);
        } catch (JSONException e) { leave("Esta partida veio com defeito."); }
    }

    /** Os botões de reagir, lado a lado (row) ou empilhados, com a conta do que acabou de chegar. Sala ou servidor antigo não sabe deles. */
    private void torcida(float x, float y, float w, float h, boolean row, long t) {
        if (!seat.optBoolean("cheer")) return;
        for (int i = 0; i < Crowd.CHEERS.size(); i++) {
            final String k = Crowd.CHEERS.get(i);
            g.button(Crowd.said(i, t - cheerAt < Crowd.SHOWN ? cheers.optInt(i) : 0), row ? x + i * (w + 6) : x, row ? y : y + i * (h + 8), w, h, false, false, () -> { if (t - sentAt >= Crowd.CALM) { sentAt = t; g.net.send(Online.msg("cheer", "k", k)); } });
        }
    }

    /** A folha: quem toca, a música, se dá para ver tudo ou só o placar, e o resultado. */
    void draw(float vw, long t) {
        if (seat == null) return;
        try {
            JSONObject o = over;
            JSONArray p = (o != null ? o : seat).getJSONArray("players");
            JSONObject card = seat.getJSONObject("song");
            boolean live = playing(), wait = !checked.equals(asked), have = mine != null;
            float w = 500, x = vw / 2 - w / 2, y = g.card(w + 40, 330, "Plateia");
            for (int i = 0; i < p.length(); i++) {
                JSONObject q = p.getJSONObject(i);
                float ry = y + 72 + i * 48;
                a.rect(x, ry - 22, w, 44, 0x222a1510);
                a.face(q.optString("pic"), x + 3, ry - 20, 40);
                String how = o == null ? q.getBoolean("online") ? (q.optString("part", "guitarra").equals("guitarra") ? "" : Studio.name(q.getString("part")) + ", ") + g.lib.difficulties[q.getInt("diff")] : "caiu, esperando voltar" : (o.optInt("win", -1) == i ? "venceu, " : "") + (q.optBoolean("left") ? "saiu" : q.optBoolean("failed") ? "apagou" : q.isNull("pct") ? "" : q.getInt("pct") + "%");
                a.text(a.fit(Names.shown(p, i), 17, 260), x + 52, ry - 7, 17, Art.INK, -1, false, false);
                a.text(how, x + 52, ry + 12, 13, 0xe62a1510, -1, false, false);
                Tape.Feed f = o == null && live && i < 2 && g.net.synced() ? round.feeds[i].sum(clock()) : null;
                if (o != null || f != null) a.text(String.format(java.util.Locale.GERMANY, "%,d", o != null ? q.getLong("score") : f.score), x + w - 10, ry - (f != null && f.combo > 9 ? 7 : 0), 20, Art.RED, 1, false, false);
                if (f != null && f.combo > 9) a.text(f.combo + " seguidas", x + w - 10, ry + 12, 13, 0xe62a1510, 1, false, false);
            }
            String title = have ? mine.title : Card.own(card) ? card.optString("title") : "Música nova: atualize o jogo";
            a.text(a.fit(title + ". " + (seat.optString("mode").equals("dupla") ? "Dupla" : "Duelo") + ", " + seat.getInt("lanes") + " cordas.", 16, w), vw / 2, y + 162, 16, Art.INK, 0, false, false);
            a.text(o != null ? "Acabou. Esperando a próxima música." : live ? "Tocando agora." : "Ainda não começou. Esperando os dois.", vw / 2, y + 184, 14, Art.INK, 0, false, false);
            String say = !failed.isEmpty() ? failed : loading ? "Abrindo a música..." : wait ? "Conferindo se você tem esta música..." : have ? "Você tem esta música: vê as notas e ouve o som daqui, cerca de 2 segundos depois." : "Você não tem esta música neste aparelho: dá para ver só o placar, sem as notas e sem som.";
            float ty = y + 210;
            for (String l : a.wrap(say, 14, w)) { a.text(l, vw / 2, ty, 14, 0xff7a1f12, 0, false, false); ty += 18; }
            g.button("Sair", x, y + 266, 120, 42, false, false, () -> leave(""));
            if (have && live) { if (!loading) g.button("Assistir", x + 130, y + 262, w - 130, 48, true, true, () -> want = true); }
            else torcida(x + 130, y + 266, (w - 142) / 3, 42, true, t);      // sem as notas na tela, é daqui que se reage
        } catch (JSONException e) { leave("Esta sala veio com defeito."); }
    }
}
