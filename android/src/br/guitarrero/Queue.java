package br.guitarrero;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Fila do Estúdio (#156): trazer músicas, refazer notas, acertar acordes, separar o som e fazer outro instrumento, um de cada vez, na ordem em que foram pedidos,
 * com a pessoa no menu, tocando ou fora do jogo. A tela dela mostra o que anda, o que falta e o que ficou pronto. A fila fica guardada: se o jogo fechar, continua ao abrir.
 */
final class Queue {
    static final int SONG = 0, PART = 1, NOTES = 2, CHORDS = 3, SOUND = 4, TUNE = 5;       // o que fazer
    static final int WAIT = 0, RUN = 1, GOOD = 2, BAD = 3, STOP = 4;             // em que pé está
    private static final int FALLS = 3, KEEP = 40;          // quantas vezes o jogo pode cair com a mesma música; quantas acabadas ficam na lista

    static final class Step {
        int kind;
        String id = "", title = "", artist = "", src = "", tab = "", part = "";     // id: a música do Estúdio; a que está entrando só ganha o seu quando fica pronta
        List<String> want;                                  // instrumentos pedidos ao trazer; null: em branco
        File file;                                          // o som que está entrando
        int falls;
        Game.Taken who;                                     // a apresentação espera por ela
        private Job batch;
        volatile int state;
        volatile float done;
        volatile String doing = "", end = "";
        volatile boolean stop;
        boolean over() { return state > RUN; }
        private boolean same(Step o) { return kind == o.kind && kind != SONG && id.equals(o.id) && part.equals(o.part); }
    }

    private final Game g;
    private final File dir;                                 // os sons que esperam a vez
    private final List<Step> steps = new ArrayList<>();
    private Job job;                                        // a fila andando, na notificação; null: parada
    private volatile Step now;
    private volatile boolean halt, gone;                    // a pessoa mandou parar tudo; o jogo fechou
    boolean open;                                           // a tela da fila
    private boolean ask;                                    // a pergunta de atualizar todas
    private int page;

    Queue(Game g) { this.g = g; dir = new File(g.studio.dir, "fila"); load(); }

    /* ---------------------------------------------- guardada */

    private void load() {
        try {
            JSONArray l = new JSONArray(g.host.load("fila", "[]"));
            for (int i = 0; i < l.length(); i++) {
                JSONObject o = l.getJSONObject(i);
                Step s = new Step();
                s.kind = o.getInt("kind"); s.id = o.optString("id"); s.title = o.optString("title"); s.artist = o.optString("artist"); s.src = o.optString("src"); s.tab = o.optString("tab"); s.part = o.optString("part"); s.end = o.optString("end");
                s.falls = o.optInt("falls"); s.state = o.optInt("state");
                if (o.has("want")) { s.want = new ArrayList<>(); for (String k : Studio.PARTS) if (("," + o.getString("want") + ",").contains("," + k + ",")) s.want.add(k); }
                if (!o.optString("file").isEmpty()) s.file = new File(dir, new File(o.getString("file")).getName());
                if (s.state == RUN) s.state = WAIT;
                if (s.kind != SONG && g.studio.find(s.id) == null || s.kind == SONG && s.state == GOOD && g.studio.find(s.id) == null) continue;      // a música foi apagada
                if (s.state == WAIT && s.kind == SONG && !can(s)) { s.state = BAD; s.end = "O arquivo se perdeu. Escolha a música de novo."; }
                if (s.state == WAIT && s.falls >= FALLS) { s.state = BAD; s.end = "O jogo fechou no meio desta música " + s.falls + " vezes."; }
                steps.add(s);
            }
        } catch (JSONException e) { g.host.log("ERRO fila " + e); }
        File[] files = dir.listFiles();
        if (files != null) for (File f : files) { boolean used = false; for (Step s : steps) used |= f.equals(s.file); if (!used) f.delete(); }
        dir.delete();                                       // só sai vazia
    }
    private void save() {
        if (gone) return;
        try {
            JSONArray l = new JSONArray();
            for (Step s : steps) if (s.who == null) {
                JSONObject o = new JSONObject().put("kind", s.kind).put("id", s.id).put("title", s.title).put("artist", s.artist).put("src", s.src).put("tab", s.tab).put("part", s.part).put("end", s.end).put("falls", s.falls).put("state", s.state);
                if (s.want != null) o.put("want", String.join(",", s.want));
                if (s.file != null) o.put("file", s.file.getName());
                l.put(o);
            }
            g.host.save("fila", l.toString());
        } catch (JSONException e) { g.host.log("ERRO fila " + e); }
    }
    /** Continua o que o jogo deixou no meio quando fechou. */
    synchronized void resume() {
        int n = left();
        if (n == 0) return;
        g.host.log("FILA continua: " + n);
        for (Step s : steps) if (!s.over()) start(s);
        save();
    }

    /* ---------------------------------------------- pedir */

    /** Uma música que entra. copy null: não deu para ler o arquivo. */
    void song(File copy, String file, String title, String artist, Game.Taken who, List<String> want) {
        String[] n = Studio.names(file, title, artist), t = copy == null ? n : Tags.read(copy, file);
        Step s = new Step();
        s.title = title == null || title.trim().isEmpty() ? t[Tags.TITLE] : n[0];
        s.artist = n[1].isEmpty() || artist == null || artist.trim().isEmpty() ? t[Tags.ARTIST] : n[1];
        s.src = file + "|" + (copy == null ? 0 : copy.length()); s.tab = g.host.load("aba", Studio.TAB);
        s.want = want; s.who = who; s.file = copy;
        if (copy != null) { dir.mkdirs(); File to = new File(dir, copy.getName()); if (copy.renameTo(to)) s.file = to; }
        add(s);
    }
    /** Um trabalho numa música que já está no Estúdio. part: o instrumento, em PART e NOTES. */
    void ask(int kind, Studio.Item x, String part) {
        Step s = new Step();
        s.kind = kind; s.id = x.id; s.title = x.title; s.artist = x.artist; s.part = part;
        add(s);
    }
    private synchronized void add(Step s) {
        for (int i = steps.size() - 1; i >= 0; i--) if (steps.get(i).same(s)) { if (!steps.get(i).over()) return; steps.remove(i); }       // já pedido; ou pedido de novo, e o fim de antes não interessa mais
        steps.add(s);
        start(s);
        save();
    }
    private void start(Step s) {
        s.state = WAIT; s.done = 0; s.stop = false; s.end = ""; s.doing = doing(s);
        if (job == null) {
            halt = false; now = s;
            job = new Job("fila") {
                String title() { return now.title; }
                String text() { return halt ? "Parando..." : line(now) + rest(); }
                float done() { return now.done; }
                void stop() { stopAll(); }
                void leave() { Queue.this.leave(); }
                String later() { return "A fila continua quando você abrir o jogo."; }
            };
            g.studio.busy = true;
            g.host.begin(job);
        }
        s.batch = job;
        g.work(this::next);
    }
    /** De novo, a que não deu ou foi parada: volta para o fim da fila. */
    private synchronized void again(Step s) { if (!s.over() || !can(s)) return; s.falls = 0; steps.remove(s); steps.add(s); start(s); save(); }
    private boolean can(Step s) { return s.kind == SONG ? s.file != null && s.file.isFile() : g.studio.find(s.id) != null; }

    /* ---------------------------------------------- parar */

    private synchronized void stopAll() {
        halt = true;
        for (Step s : new ArrayList<>(steps)) if (s.state == RUN) s.stop = true; else if (s.state == WAIT) { s.state = STOP; s.end = "Parada antes de começar."; told(s, null); }
        settle(); save();
    }
    synchronized void stop(Step s) {
        if (s.state == RUN) { s.stop = true; return; }
        steps.remove(s); lose(s); settle(); save();
    }
    /** A música foi apagada: o que se faria com ela também sai. */
    synchronized void drop(String id) { for (Step s : new ArrayList<>(steps)) if (s.id.equals(id)) if (s.state == RUN) s.stop = true; else steps.remove(s); settle(); save(); }
    /** Os sons que ficaram na fila: os das que não deram ou foram paradas. */
    synchronized List<File> files() { List<File> l = new ArrayList<>(); for (Step s : steps) if (s.over() && s.file != null && s.file.isFile()) l.add(s.file); return l; }
    private synchronized void clear() { for (Step s : new ArrayList<>(steps)) if (s.over()) { steps.remove(s); lose(s); } page = 0; save(); }
    private void lose(Step s) { if (s.file != null) s.file.delete(); s.file = null; dir.delete(); }
    /** O jogo fechou, e não a fila: o que falta fica guardado, e a da vez recomeça sem contar como queda. */
    private synchronized void leave() {
        for (Step s : steps) if (s.state == RUN) { s.falls--; s.stop = true; }
        save();
        gone = true;
    }

    /* ---------------------------------------------- andar */

    synchronized int left() { int n = 0; for (Step s : steps) if (!s.over()) n++; return n; }
    /** No meio de várias: quantas já ficaram prontas. */
    private synchronized String rest() {
        int all = 0, good = 0;
        for (Step s : steps) if (s.batch == job && s.state != STOP) { all++; if (s.state == GOOD) good++; }
        return all < 2 ? "" : ". " + good + " de " + all + (good == 1 ? " pronta" : " prontas");
    }
    static String name(String part) { return Studio.name(part).toLowerCase(); }
    private static String doing(Step s) { return s.kind == SONG ? "Escutando" : s.kind == PART ? "Fazendo as notas de " + name(s.part) : s.kind == NOTES ? "Refazendo as notas" : s.kind == TUNE ? "Escutando a voz" : s.kind == CHORDS ? "Acertando os acordes" : "Separando os instrumentos"; }
    private static String line(Step s) { return s.stop ? "Parando..." : s.doing + ": " + Math.round(s.done * 100) + "%"; }

    private void next() {
        Step s = null;
        synchronized (this) {
            if (gone) return;
            for (Step o : steps) if (o.state == WAIT) { s = o; break; }
            if (s == null) return;                          // tirada da fila antes da vez
            s.state = RUN; s.falls++; now = s;
            save();
        }
        Studio.Item x = null;
        String end;
        try {
            x = s.kind == SONG ? take(s) : make(s);
            end = s.end;
        } catch (Transcriber.Refused e) { end = s.stop ? s.kind == SONG ? "Parada." : "Parado. " + kept(s) : e.getMessage(); }
        catch (IOException e) { end = s.kind == SONG ? "não coube no aparelho." : "Não deu para guardar. " + kept(s); g.host.log("ERRO fila " + e); }
        catch (OutOfMemoryError e) { end = "é grande demais para a memória deste aparelho."; }
        catch (RuntimeException e) { end = "a conversão falhou. " + (s.kind == SONG ? "" : kept(s)); g.host.log("ERRO fila " + e); }
        synchronized (this) {
            s.end = end.isEmpty() ? "" : (Character.toUpperCase(end.charAt(0)) + end.substring(1)).trim();
            s.state = x != null ? GOOD : s.stop ? STOP : BAD;
            if (x != null) { s.file = null; dir.delete(); }
            if (s.kind != SONG && g.studio.find(s.id) == null || s.who != null && s.state == STOP) { steps.remove(s); lose(s); }      // apagada no meio: não há o que contar
            else if (s.kind != SONG) { g.redo.tell(s.id, s.end); g.parts.tell(s.id, s.end); }
            for (int i = 0, n = steps.size() - left() - KEEP; n > 0; ) if (steps.get(i).over()) { lose(steps.remove(i)); n--; } else i++;
            g.changed();
            told(s, x);
            if (x != null && s.kind == SONG && left() > 0 && !gone) g.host.tell("musica " + s.id, s.title + (x.empty() ? " está pronta para editar" : " está pronta"), (left() == 1 ? "Falta 1" : "Faltam " + left()) + " na fila.");       // a última vai no aviso do fim
            if (!gone) settle();
            save();
        }
    }
    private static String kept(Step s) { return s.kind == CHORDS ? "Os acordes continuam os de antes." : s.kind == TUNE ? "" : s.kind == SOUND ? "A música toca como antes." : "As notas continuam as de antes."; }
    private void told(Step s, Studio.Item x) { if (s.who != null) { Game.Taken t = s.who; s.who = null; t.done(x, x != null ? "" : halt ? "Parado." : s.state == STOP ? "" : s.end); } }
    private boolean at(Step s, float v, String what) {
        if (what != null && !what.isEmpty() && s.kind == SONG) s.doing = what;
        s.done = v;
        if (s.who != null && !s.who.at(v)) s.stop = true;
        g.studio.status = s.doing + ": " + s.title + ": " + Math.round(v * 100) + "%" + rest();
        return !s.stop && !gone;
    }

    private Studio.Item take(Step s) throws IOException, Transcriber.Refused {
        at(s, 0, "");
        if (s.file == null || !s.file.isFile()) throw new Transcriber.Refused("não deu para ler o arquivo.");
        Studio.Item x = null;
        for (Studio.Item o : g.studio.list()) if (o.src.equals(s.src)) x = o;
        if (x != null) {
            if (s.who == null) { lose(s); throw new Transcriber.Refused("já está na lista."); }
            s.file.delete();                                // na apresentação, a que já está na lista serve
        } else {
            boolean blank = s.want == null;
            x = g.studio.add(s.file, s.title, s.artist, s.tab, s.src, g.host.decoder(), (v, w) -> at(s, v, w), blank, blank ? Collections.singletonList(Studio.PARTS[0]) : s.want);
            g.host.log("ESTUDIO " + x.id + " " + x.notes[0] + " " + x.notes[1] + " " + x.notes[2] + " " + x.notes[3] + " " + x.length + " " + x.gen);
        }
        s.id = x.id; s.title = x.title; s.part = x.part;
        s.end = x.empty() ? "Pronta para editar." : "Pronta para tocar." + (x.gen < Transcriber.GEN ? " Não consegui separar os instrumentos: com internet, toque em refazer." : "");
        g.arrived(x);
        return x;
    }
    private Studio.Item make(Step s) throws IOException, Transcriber.Refused {
        Studio.Item x = g.studio.find(s.id);
        if (x == null) throw new Transcriber.Refused("a música foi apagada.");
        Studio.Decoder d = g.host.decoder();
        at(s, 0, "");
        if (s.kind == SOUND) { g.studio.redoLift(x, d, v -> at(s, v, "")); s.end = "Pronto: na partida você ouve " + Redo.louder(x.part) + "."; }
        else if (s.kind == TUNE) { g.studio.melody(x, d, (v, w) -> at(s, v, "")); s.end = "Pronta para cantar."; }
        else if (s.kind == CHORDS) { g.studio.redoChords(x, d, v -> at(s, v, "")); s.end = "Acordes novos prontos. As notas e os recordes são os mesmos."; }
        else if (s.kind == PART) { g.studio.addPart(x, s.part, d, (v, w) -> at(s, v, "")); s.end = "Notas de " + name(s.part) + " prontas. Toque nele para usar."; }
        else {
            boolean fresh = !s.part.equals(x.part) && !x.has(s.part);
            if (fresh) g.studio.addPart(x, s.part, d, (v, w) -> at(s, v, ""));
            if (!s.part.equals(x.part)) g.studio.use(x, s.part);
            if (!fresh) g.studio.redo(x, d, v -> at(s, v, ""));
            s.end = "Notas novas prontas. Você está tocando " + name(s.part) + ".";
        }
        if (s.kind == TUNE) g.host.log("MELODIA " + x.id + " " + x.melody);
        else if (s.kind == PART) g.host.log("INSTRUMENTO " + x.id + " " + s.part + " " + (x.part.equals(s.part) ? x : x.others.get(s.part)).notes[3]);
        else g.host.log((s.kind == CHORDS ? "ACORDES " : s.kind == SOUND ? "FAIXA " : "REFEITA ") + x.id + " " + x.notes[0] + " " + x.notes[3] + " " + x.rev);
        return x;
    }

    /** Nada mais na fila: diz como foi, na tela e num aviso, e o toque leva ao que ficou pronto. */
    private void settle() {
        if (job == null || left() > 0) return;
        Job was = job;
        job = null;
        int good = 0, all = 0, whole = 0;
        boolean songs = true, blank = false;
        Step one = null;
        StringBuilder bad = new StringBuilder();
        for (Step s : steps) if (s.batch == was) {
            all++;
            songs &= s.kind == SONG;
            if (s.state == GOOD) { good++; one = s; blank |= s.kind == SONG && s.want == null; if (s.end.contains("separar os instrumentos:")) whole++; }
            else if (s.state == BAD) { bad.append(' ').append(s.title).append(": ").append(s.end); if (one == null) one = s; }
        }
        String todo = blank ? " para editar" : " para tocar", more = ((whole > 0 ? " Não consegui separar os instrumentos: com internet, toque em refazer." : "") + bad).trim(), title, text = more;
        if (all == 1 && one != null && one.kind != SONG) {
            boolean ok = good == 1;
            title = one.kind == PART ? (ok ? "Notas de " : "Não deu para fazer as notas de ") + name(one.part) + (ok ? " prontas" : "")
                : one.kind == TUNE ? ok ? "Pronta para cantar" : "Não deu para escutar a voz" : one.kind == CHORDS ? ok ? "Acordes novos prontos" : "Os acordes não foram acertados" : one.kind == SOUND ? ok ? "Instrumento mais alto pronto" : "O instrumento não foi separado" : ok ? "Notas novas prontas" : "As notas não foram refeitas";
            text = ok ? one.title : one.title + ": " + one.end;
            g.studio.status = one.title + ": " + one.end;
        } else if (songs) {
            title = good > 1 ? good + " músicas prontas" + todo : good == 1 ? "Música pronta" + todo : "A música não entrou";
            text = ((good == 1 ? one.title + ". " : "") + more).trim();
            g.studio.status = ((good == 0 ? "" : good == 1 ? "1 música pronta" + todo + ". " : good + " músicas prontas" + todo + ". ") + more + (halt ? " Parado: o que faltava não entrou." : "")).trim();
        } else {
            title = good == all ? "Fila pronta: " + good + " músicas" : "Fila pronta: " + good + " de " + all;
            g.studio.status = (title + ". " + more).trim();
        }
        was.at = good == 1 && all == 1 ? (one.kind == SONG ? "musica " : one.kind == PART || one.kind == TUNE ? "instrumento " : "notas ") + one.id : "fila";
        g.studio.busy = false;
        g.host.end(was, halt || good == 0 && bad.length() == 0 ? null : title, text);
    }

    /* ---------------------------------------------- telas */

    /** O que se faz ou se vai fazer com as notas, os acordes ou o som desta música; null: nada. */
    synchronized Step of(String id) { for (Step s : steps) if (!s.over() && s.kind >= NOTES && s.id.equals(id)) return s; return null; }
    /** O pedido de escutar a voz desta música, também o que já acabou; null: ninguém pediu. */
    synchronized Step tune(String id) { for (Step s : steps) if (s.kind == TUNE && s.id.equals(id)) return s; return null; }
    synchronized Step of(String id, String part) { for (Step s : steps) if (!s.over() && (s.kind == PART || s.kind == NOTES) && s.id.equals(id) && s.part.equals(part)) return s; return null; }
    /** A vez dela, em palavras. */
    String turn(Step s) {
        if (s.state == RUN) return line(s);
        int n = 0;
        synchronized (this) { for (Step o : steps) if (o == s) break; else if (!o.over()) n++; }
        return n < 1 ? "Na fila, é a próxima" : n == 1 ? "Na fila, com 1 na frente" : "Na fila, com " + n + " na frente";
    }
    private static String what(Step s) {
        if (s.kind == SONG) { StringBuilder l = new StringBuilder(); if (s.want != null) for (String k : s.want) l.append(l.length() == 0 ? ": " : ", ").append(name(k)); return s.want == null ? "Trazer em branco" : "Trazer" + l; }
        return s.kind == PART ? "Fazer " + name(s.part) : s.kind == NOTES ? "Refazer as notas: " + name(s.part) : s.kind == CHORDS ? "Acertar os acordes" : s.kind == TUNE ? "Escutar a voz, para cantar" : "Separar o som";
    }

    void show() { open = true; ask = false; page = 0; g.first(); }
    void back() { if (ask) ask = false; else open = false; g.first(); }

    /** As de versão antiga que ainda não estão na fila. As que a pessoa editou ficam de fora: são dela. */
    private List<Studio.Item> old() { List<Studio.Item> l = new ArrayList<>(); for (Studio.Item x : g.studio.list()) if ((x.stale() ? !x.hand : x.untuned() || x.flat()) && of(x.id) == null) l.add(x); return l; }
    private void renew() { ask = false; for (Studio.Item x : old()) ask(x.stale() ? NOTES : x.untuned() ? CHORDS : SOUND, x, x.stale() ? x.part : ""); page = 0; g.first(); }

    void draw() {
        final List<Studio.Item> old = old();
        if (ask && old.isEmpty()) ask = false;
        if (ask) { question(old); return; }
        boolean up = g.upright();
        float vw = g.width(), ox = Math.max(12, (vw - 720) / 2), full = vw - ox * 2, top = up ? -g.lift() : 0, y0 = top + 54, h = up ? 360 + 2 * g.lift() - 66 : 298, x = ox + 14, w = full - 28;
        final List<Step> list = new ArrayList<>();
        synchronized (this) { for (Step s : steps) if (!s.over()) list.add(s); for (int i = steps.size() - 1; i >= 0; i--) if (steps.get(i).over()) list.add(steps.get(i)); }
        int left = left(), foot = up ? 84 : 44, rows = Math.max(1, (int) ((h - foot - 50) / 41)), pages = Math.max(1, (list.size() + rows - 1) / rows);
        page = Math.min(page, pages - 1);
        g.a.text("Fila", ox + 6, top + 28, 25, Art.CREAM, -1, true, true);
        g.a.text(g.a.fit(left == 0 ? "Nada andando." : (left == 1 ? "Falta 1." : "Faltam " + left + ".") + " Pode tocar ou sair do jogo: a fila continua.", 14, full - 170), ox + 74, top + 30, 14, Art.CREAM, -1, false, true);
        g.button("Voltar", ox + full - 84, top + 11, 84, 34, false, false, this::back);
        g.a.paper(ox, y0, full, h);
        for (int i = page * rows; i < Math.min(list.size(), (page + 1) * rows); i++) row(list.get(i), x, y0 + 14 + (i - page * rows) * 41, w);
        if (list.isEmpty()) {
            String[] t = {"Escolha músicas para trazer, quantas quiser,", "ou ponha as antigas para refazer.", "O jogo faz uma por vez, e você joga enquanto isso."};
            for (int i = 0; i < t.length; i++) g.a.text(t[i], ox + full / 2, y0 + 80 + i * 24, 15, Art.INK, 0, false, false);
        }
        float by = y0 + h - 44, py = y0 + 14 + rows * 41;
        if (pages > 1) {
            g.button("<", x, py, 44, 30, false, false, () -> page = Math.max(0, page - 1));
            g.a.text(page + 1 + " de " + pages, ox + full / 2, py + 15, 13, Art.INK, 0, false, false);
            g.button(">", x + w - 44, py, 44, 30, false, false, () -> page = Math.min(pages - 1, page + 1));
        }
        float bw = up ? (w - 8) / 2 : (w - 16) / 3;
        if (left > 0) g.button("Parar tudo", x, by, bw, 32, false, false, this::stopAll);
        else if (!list.isEmpty()) g.button("Limpar a lista", x, by, bw, 32, false, false, this::clear);
        if (!old.isEmpty()) g.button(g.a.fit("Atualizar " + (old.size() == 1 ? "1 antiga" : "as " + old.size() + " antigas"), 14.5f, bw - 12), x + bw + 8, by, bw, 32, false, false, () -> { ask = true; g.first(); });
        g.button("Trazer músicas", up ? x : x + (bw + 8) * 2, up ? by - 40 : by, up ? w : bw, 32, true, false, g::pick);
    }
    private void row(Step s, float x, float y, float w) {
        boolean good = s.state == GOOD, song = !s.id.isEmpty() && g.studio.find(s.id) != null, act = s.state == RUN || s.state == WAIT || good && song || !good && can(s);
        float in = w - (act ? 92 : 0);
        g.a.rect(x, y, in, 37, s.state == RUN ? 0x50c8351f : 0x1e14376e);
        if (song) g.button(null, x, y, in, 37, false, false, () -> { open = false; g.show(s.id); });
        int ink = Art.INK;
        g.a.text(g.a.fit(s.title + (s.artist.isEmpty() ? "" : ", " + s.artist), 15.5f, in - 20), x + 10, y + 12, 15.5f, ink, -1, false, false);
        if (s.state == RUN) {
            float bar = in * 0.36f, bx = x + in - bar - 10;
            g.a.text(g.a.fit(line(s), 11.5f, in - bar - 30), x + 10, y + 28, 11.5f, ink, -1, false, false);
            g.a.rect(bx, y + 22, bar, 10, Art.INK); g.a.rect(bx + 1.5f, y + 23.5f, bar - 3, 7, 0xfff3deab); g.a.rect(bx + 1.5f, y + 23.5f, (bar - 3) * s.done, 7, Art.RED);
        } else g.a.text(g.a.fit(s.state == WAIT ? what(s) + ". " + turn(s) + "." : s.end, 11.5f, in - 20), x + 10, y + 28, 11.5f, s.state == BAD ? 0xff7a1f12 : ink, -1, false, false);
        if (!act) return;
        g.button(s.state == RUN ? "Parar" : s.state == WAIT ? "Tirar" : good ? "Tocar" : "De novo", x + w - 86, y + 1, 86, 35, good, false, () -> { if (good) { open = false; g.play(s.id, s.part); } else if (s.over()) again(s); else stop(s); });
    }
    private void question(List<Studio.Item> old) {
        int notes = 0;
        for (Studio.Item x : old) if (x.stale()) notes++;
        int rest = old.size() - notes;
        float w = 440, x = g.width() / 2 - w / 2 + 20, in = w - 40, half = (in - 8) / 2, y = g.card(w, 300, "Atualizar as antigas?");
        float at = y + 72;
        if (notes > 0) at = g.redo.text((notes == 1 ? "1 música ganha" : notes + " músicas ganham") + " notas novas, e os recordes " + (notes == 1 ? "dela" : "delas") + " são apagados: com outras notas, os pontos não se comparam.", x, at, in, 15, Art.RED) + 8;
        if (rest > 0) at = g.redo.text((rest == 1 ? "1 música só acerta" : rest + " músicas só acertam") + " os acordes ou o som, sem mexer em notas nem recordes.", x, at, in, 15, Art.INK) + 8;
        if (notes > 0) g.redo.text("As notas de agora ficam guardadas para voltar. As que você editou não entram.", x, at, in, 14, Art.INK);
        g.button("Deixar como está", x, y + 242, half, 40, false, false, this::back);
        g.button(old.size() == 1 ? "Pôr na fila" : "Pôr as " + old.size() + " na fila", x + half + 8, y + 242, half, 40, true, false, this::renew);
    }
}
