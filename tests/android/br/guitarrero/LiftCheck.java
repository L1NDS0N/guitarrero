package br.guitarrero;

import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** O instrumento mais alto: as contas de web/js/lift.js, a soma enquanto o som ainda chega, e o que o Estúdio guarda. */
final class LiftCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static short[] raw(File f) throws IOException { byte[] b = Files.readAllBytes(f.toPath()); short[] s = new short[b.length / 2]; ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(s); return s; }

    /** Os números de tests/lift_test.mjs. */
    static void rules(File script) throws Exception {
        JSONObject o = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        must(Math.abs(o.getDouble("play") - Lift.PLAY) < 1e-6 && Math.abs(o.getDouble("blue") - Lift.BLUE) < 1e-6, "quanto o instrumento sobe é diferente do da web");
        must(Math.abs(o.getDouble("gone") - Lift.GONE) < 1e-6 && Math.abs(o.getDouble("rest") - Lift.REST) < 1e-6 && Math.abs(o.getDouble("alone") - Lift.ALONE) < 1e-6, "o que baixa no erro é diferente do da web");
        JSONArray l = o.getJSONArray("soft"), r = o.getJSONArray("room"), f = o.getJSONArray("fit");
        for (int i = 0; i < l.length(); i++) must(Math.abs(Lift.soft((float) l.getJSONArray(i).getDouble(0)) - l.getJSONArray(i).getDouble(1)) < 1e-6, "teto " + l.get(i));
        for (int i = 0; i < r.length(); i++) must(Math.abs(Lift.room(r.getJSONArray(i).getDouble(0), r.getJSONArray(i).getDouble(1)) - r.getJSONArray(i).getDouble(2)) < 1e-6, "volume " + r.get(i));
        String base = script.getPath().replaceAll("\\.json$", "");
        short[] mix = raw(new File(base + "-mix.raw"));
        for (int i = 0; i < f.length(); i++) {
            short[] s = raw(new File(base + "-" + i + ".raw"));
            double got = Lift.fit(mix, mix.length, s, s.length);
            Object want = f.getJSONArray(i).get(1);
            must(want == JSONObject.NULL ? Double.isNaN(got) : Math.abs(got - ((Number) want).doubleValue()) < 1e-3, "encaixe de " + f.getJSONArray(i).get(0) + ": " + got + ", e na web " + want);
        }
    }

    private static final double LAG = 0.0371;               // a faixa começa este tanto depois
    private static double mixAt(double t, int c) { return 0.4 * Math.sin(2 * Math.PI * (c == 0 ? 440 : 523) * t); }
    private static double stemAt(double t) { return 0.3 * Math.sin(2 * Math.PI * 1700 * t + 1); }
    private static Blend.Tape tape(double seconds, int rate, int ch, double lag, long nap, boolean[] left) {
        Blend.Tape t = new Blend.Tape();
        Thread w = new Thread(() -> {
            java.util.Random rnd = new java.util.Random(rate);
            try {
                for (int at = 0, n = (int) (seconds * rate); at < n; ) {
                    int k = Math.min(n - at, 200 + rnd.nextInt(3000));
                    short[] b = new short[k * ch + 7];
                    for (int i = 0; i < k; i++) for (int c = 0; c < ch; c++) b[i * ch + c] = (short) Math.round(32767 * (ch == 2 ? mixAt((at + i) / (double) rate, c) : stemAt((at + i) / (double) rate - lag)));
                    t.add(b, k * ch, ch, rate); at += k;
                    if (nap > 0) Thread.sleep(nap);
                }
            } catch (Transcriber.Refused | InterruptedException e) { left[0] = true; }
            finally { t.finish(); }
        });
        w.setDaemon(true); w.start();
        return t;
    }
    /** Lê quadros de b e devolve o maior erro contra a soma certa; gain: quanto da faixa se espera, -1 enquanto muda, ou -2 no erro, quando ela é subtraída. */
    private static double worst(Blend b, double[] at, double seconds, double gain, double stemEnd, float room) throws InterruptedException {
        java.util.Random rnd = new java.util.Random(4);
        double bad = 0;
        for (int todo = (int) (seconds * 44100); todo > 0; ) {
            int n = Math.min(todo, 1 + rnd.nextInt(900));
            short[] out = new short[n * 2];
            int got = b.read(out, n);
            must(got >= 0, "acabou antes da hora, em " + at[0]);
            if (got == 0) { Thread.sleep(1); continue; }
            for (int i = 0; i < got; i++) for (int c = 0; c < 2; c++) {
                double t = at[0] + i / 44100.0, want = room * (mixAt(t, c) + (gain == -2 ? Lift.GONE : gain) * (t + LAG < stemEnd - 0.001 ? stemAt(t) : 0));
                if (gain != -1 && Math.abs(t + LAG - stemEnd) > 0.002) bad = Math.max(bad, Math.abs(out[i * 2 + c] / 32767.0 - want));
            }
            at[0] += got / 44100.0; todo -= got;
        }
        return bad;
    }
    static void blend() throws Exception {
        boolean[] left = {false};
        Lift own = new Lift(null, LAG, 0.95);
        Blend b = new Blend(tape(20, 44100, 2, 0, 1, left), tape(18, 48000, 1, LAG, 2, left), own);
        must(b.mix.await(0.3, 4000) && b.stem.await(0.3, 4000) && b.seek(0), "abrir");
        double[] at = {0};
        double e = worst(b, at, 2, Lift.PLAY, 18, 0.95f);
        must(e < 0.0015, "na partida: erro de " + e);
        b.blue(true); worst(b, at, 1.2, -1, 18, 0.95f);
        e = worst(b, at, 1.5, Lift.BLUE, 18, 0.95f);
        must(e < 0.0015, "no fogo azul: erro de " + e);
        b.missed(true); worst(b, at, 0.15, -1, 18, 0.95f);
        e = worst(b, at, 0.5, -2, 18, 0.95f);
        must(e < 0.0015, "no erro, o instrumento some da gravação: erro de " + e);
        b.missed(false); worst(b, at, 0.15, -1, 18, 0.95f);
        e = worst(b, at, 0.3, Lift.BLUE, 18, 0.95f);
        must(e < 0.0015, "no acerto, volta ao volume do fogo azul: erro de " + e);
        b.blue(false);
        must(b.seek(at[0] -= 1.3), "voltar de uma pausa"); at[0] = Math.round(at[0] * 44100) / 44100.0;
        e = worst(b, at, 13, Lift.PLAY, 18, 0.95f);
        must(e < 0.0015, "depois da pausa: erro de " + e);
        must(!b.seek(0), "o começo já passou: é preciso abrir de novo");
        e = worst(b, at, 20 - at[0] - 0.001, Lift.PLAY, 18, 0.95f);       // a faixa acaba antes, e a música segue sozinha
        must(e < 0.0015, "sem a faixa: erro de " + e);
        short[] out = new short[2000];
        for (int i = 0; i < 100 && b.read(out, 1000) >= 0; i++) Thread.sleep(1);
        must(b.read(out, 1000) == -1 && !left[0], "o fim da música");
        // A pedaleira (#202): só com nota longa na mão; sem ela, ou sem pedal, a música é a mesma amostra por amostra
        b = new Blend(tape(20, 44100, 2, 0, 1, left), tape(18, 48000, 1, LAG, 2, left), own);
        must(b.mix.await(0.3, 4000) && b.stem.await(0.3, 4000) && b.seek(0), "abrir com pedais");
        b.pedals(java.util.Collections.singletonList(new org.json.JSONArray("[{\"op\":\"ring\",\"hz\":300}]")), null, false);
        at[0] = 0;
        e = worst(b, at, 1.5, Lift.PLAY, 18, 0.95f); must(e < 0.0015, "pedal ligado, sem nota longa: erro de " + e);
        b.sway(true, 0.5); worst(b, at, 0.1, -1, 18, 0.95f);
        e = worst(b, at, 0.5, Lift.PLAY, 18, 0.95f); must(e > 0.02, "o pedal não entrou: " + e);
        b.pedals(java.util.Collections.<org.json.JSONArray>emptyList(), null, false);
        e = worst(b, at, 0.5, Lift.PLAY, 18, 0.95f); must(e < 0.0015, "sem pedais: erro de " + e);
        // O som dos gestos (#207): dura o que diz e vai embora sem deixar nada
        b.gesture(Gesto.LEFT, 0.5); worst(b, at, 0.1, -1, 18, 0.95f);
        e = worst(b, at, 0.2, Lift.PLAY, 18, 0.95f); must(e > 0.02, "o gesto não soou: " + e);
        worst(b, at, 0.4, -1, 18, 0.95f); e = worst(b, at, 0.5, Lift.PLAY, 18, 0.95f); must(e < 0.0015, "o gesto ficou soando: " + e);
        // O amplificador (#206) soa sem nota longa; no erro, some com o instrumento e fica só a banda
        b.sway(false, 0); worst(b, at, 0.2, Lift.PLAY, 18, 0.95f);
        b.pedals(java.util.Collections.<org.json.JSONArray>emptyList(), new org.json.JSONObject("{\"vol\":0,\"chain\":[{\"op\":\"filter\",\"hz\":300}]}"), false);
        e = worst(b, at, 0.5, Lift.PLAY, 18, 0.95f); must(e > 0.02, "o amplificador não entrou: " + e);
        b.missed(true); worst(b, at, 0.2, -1, 18, 0.95f);
        e = worst(b, at, 0.5, -2, 18, 0.95f); must(e < 0.0015, "no erro, o amplificador ficou: " + e);
        // Recomeçar depois de 5 s abre os arquivos de novo: pedais e amplificador continuam ligados
        b.missed(false);
        for (boolean box : new boolean[] {true, false}) {
            b.pedals(box ? java.util.Collections.<org.json.JSONArray>emptyList() : java.util.Collections.singletonList(new org.json.JSONArray("[{\"op\":\"ring\",\"hz\":300}]")), box ? new org.json.JSONObject("{\"vol\":0,\"chain\":[{\"op\":\"filter\",\"hz\":300}]}") : null, false);
            Blend two = new Blend(tape(20, 44100, 2, 0, 1, left), tape(18, 48000, 1, LAG, 2, left), own, b);
            must(two.mix.await(0.3, 4000) && two.stem.await(0.3, 4000) && two.seek(0), "abrir no recomeço");
            at[0] = 0; two.sway(!box, 0.5); worst(two, at, 0.1, -1, 18, 0.95f);
            e = worst(two, at, 0.5, Lift.PLAY, 18, 0.95f); must(e > 0.02, (box ? "o amplificador" : "o pedal") + " sumiu no recomeço: " + e);
            b.mix.close(); b.stem.close(); b = two;
        }
        b.missed(false); b.pedals(java.util.Collections.<org.json.JSONArray>emptyList(), null, false);
        // Fechar no meio solta quem está escrevendo; gravação no teto não estoura
        b = new Blend(tape(60, 44100, 2, 0, 0, left), tape(60, 48000, 1, LAG, 0, left), own);
        b.mix.await(1, 4000); Thread.sleep(50); b.mix.close(); b.stem.close();
        for (int i = 0; i < 200 && !left[0]; i++) Thread.sleep(5);
        must(left[0], "quem escreve ficou preso");
        Blend.Tape loud = new Blend.Tape(), top = new Blend.Tape();
        short[] full = new short[8820];
        java.util.Arrays.fill(full, (short) 32767);
        loud.add(full, 8820, 2, 44100); top.add(full, 8820, 1, 44100); loud.finish(); top.finish();
        b = new Blend(loud, top, new Lift(null, 0, Lift.room(1, 1)));
        b.blue(true); b.seek(0);
        must(b.read(full, 4000) == 4000 && full[7000] > 32000, "gravação no teto: " + full[7000]);
        System.out.println("  ok   instrumento mais alto: encaixe igual ao da web, 25% e 60% na amostra certa, sumiço no erro, volta da pausa, nada estoura");
    }

    /** O que o Estúdio guarda: a faixa entra junto com as notas, por instrumento, e nunca custa a música nem os recordes. */
    static void studio(File raw) throws Exception {
        File dir = new File(Check.out, "faixa");
        StudioCheck.copy(empty(), dir);
        Map<String, String> prefs = new HashMap<>();
        final Check.Phone p = Check.phone(dir, prefs);
        p.stems = 100;                                      // o separador de mentira passa a dar a faixa, 100 amostras depois
        File in = new File(dir, "entra.tmp");
        Files.copy(new File(raw, "coco-do-lobisomem.raw").toPath(), in.toPath());
        Studio.Item x = p.g.studio.add(in, "Coco", "Zé", Studio.TAB, "coco|1", p.decoder(), (v, w) -> true, false, java.util.Arrays.asList("guitarra", "baixo"));
        must(x.lifts.keySet().equals(new java.util.HashSet<>(java.util.Arrays.asList("guitarra", "baixo", "bateria"))) && x.split.size() == 4 && x.quiet.toString().equals("[voz]") && !x.flat() && Math.abs(x.lifts.get("guitarra")[0] * Transcriber.RATE - 100) < 0.01, "faixas guardadas ao trazer: " + x.lifts.keySet());
        File f = Studio.stem(dir, x.id, "guitarra");
        must(f.isFile() && p.g.studio.files(x).contains(f) && Clean.size(p.g.studio.files(x)) > x.length, "a faixa conta no espaço da música");
        File again = new File(Check.out, "faixa-reaberta");
        StudioCheck.copy(dir, again);
        must(new Studio(again).list().get(0).lifts.size() == 3 && new Studio(again).list().get(0).split.size() == 4 && new Studio(again).list().get(0).quiet.contains("voz") && Studio.stem(again, x.id, "baixo").isFile(), "reabrir não perde a faixa");
        Library.Song s = song(p);
        must(s.lift != null && s.lift.file.equals(f) && s.lift.room > 0.88 && s.lift.room <= 1, "a música vai para a partida com a faixa");
        p.g.studio.use(x, "baixo");
        must(song(p).lift.file.equals(Studio.stem(dir, x.id, "baixo")), "outro instrumento, outra faixa");

        // Somar outro com as faixas guardadas não separa de novo, nem precisa de internet
        p.offline = true; p.g.studio.addPart(x, "bateria", p.decoder(), (v, w) -> true); p.offline = false;
        must(p.reused == 1 && x.has("bateria") && x.lifts.size() == 3, "as faixas guardadas serviram: " + p.reused);
        // Teclado feito sem faixa (guardada numa versão antiga, por exemplo): toca como sempre, e o cartão oferece separar
        p.stems = -1;
        p.g.studio.addPart(x, "teclado", p.decoder(), (v, w) -> true); p.g.studio.use(x, "teclado");
        must(x.flat() && song(p).lift == null, "sem a faixa, toca como sempre");
        prefs.put("best2/" + x.map() + "/1/4", "5000 4");
        String notes = StudioCheck.chart(dir), map = x.map();
        p.stems = 100;
        p.g.changed(); p.step(16); Check.plank(p, 1); p.step(16);
        p.shot("faixa-lista"); Check.fix(p, p.g.studio.list().get(0).title); Check.on(p, "Atualizar música  >"); p.step(16); p.shot("faixa-cartao");
        must(p.g.redo.of != null, "abrir o cartão");
        p.tap(400, 30 + 162);                               // Atualizar música: sem pergunta, porque nada se perde
        p.until(() -> !p.g.redo.busy() && !x.flat(), 16, "separar o teclado pelo cartão"); p.step(16); p.shot("faixa-pronta");
        must(StudioCheck.chart(dir).equals(notes) && x.map().equals(map) && "5000 4".equals(prefs.get("best2/" + map + "/1/4")) && song(p).lift != null, "separar mexeu nas notas ou nos recordes");
        p.g.redo.of = null;

        // Faixa de outra gravação, faixa ilegível e disco cheio: as notas entram do mesmo jeito
        for (int bad : new int[] {-2, -3}) {
            x.lifts.remove("teclado"); Studio.stem(dir, x.id, "teclado").delete(); p.stems = bad;
            must(x.flat() && !p.g.studio.update(x, p.decoder(), (v, w) -> true, false), "só o volume");
            must(!x.lifts.containsKey("teclado") && x.dull.contains("teclado") && x.split.isEmpty() && !x.flat() && x.lacks().isEmpty() && StudioCheck.chart(dir).equals(notes), "faixa que não serve: " + bad);       // e não se oferece à toa outra vez
            x.gen = 2; p.g.studio.update(x, p.decoder(), (v, w) -> true, false);
            must(!x.lifts.containsKey("teclado") && !x.stale() && x.rev > 0, "refazer com a faixa que não serve: " + bad);
            p.g.studio.undo(x); must(x.rev == 0 && x.map().equals(map), "voltar devolve o mapa, e o recorde: " + x.map()); x.gen = Transcriber.GEN; x.dull.clear();
        }
        // Acertar os acordes traz a faixa junto; a que veio de outra pessoa, não: não se sabe de que instrumento são as notas
        p.stems = 100; x.cifra = 0;
        p.g.studio.update(x, p.decoder(), (v, w) -> true, false);
        must(!x.flat() && !x.untuned(), "acertar os acordes traz a faixa");
        x.lifts.remove("teclado"); x.split.clear(); x.src = "sala|" + new String(new char[64]).replace('\0', 'a'); x.cifra = 0;
        p.g.studio.update(x, p.decoder(), (v, w) -> true, false);
        must(!x.flat() && !x.untuned() && x.lifts.size() == 3, "recebida: sem faixa");
        x.src = "coco|1"; p.g.studio.update(x, p.decoder(), (v, w) -> true, false);
        p.g.studio.remove(x);
        for (File k : dir.listFiles()) must(!k.getName().endsWith(".faixa"), "sobrou " + k);
        System.out.println("  ok   faixa do instrumento: guardada por instrumento, some com a música, e quando falha a música toca como sempre");
    }
    private static File empty() { File d = new File(Check.out, "vazia"); d.mkdirs(); return d; }
    private static Library.Song song(Check.Phone p) throws Exception { List<Library.Song> l = new Library(p).songs; return l.get(l.size() - 1); }
}
