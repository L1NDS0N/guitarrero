package br.guitarrero;

import java.io.File;
import java.net.ServerSocket;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** A conversa no Quintal: as contas iguais às da web (tests/roda_test.mjs) e as telas, com as mensagens entrando à mão. */
final class RodaCheck {
    private static void must(boolean ok, String what) { Check.must(ok, "conversa: " + what); }
    static void run(File script) throws Exception {
        JSONObject all = new JSONObject(new String(Files.readAllBytes(script.toPath()), "UTF-8"));
        JSONArray steps = all.getJSONArray("steps"), places = all.getJSONArray("places");
        Roda f = new Roda();
        for (int k = 0; k < steps.length(); k++) {
            JSONObject o = steps.getJSONObject(k), want = o.getJSONObject("want");
            long now = o.getLong("now");
            String say = o.isNull("m") ? "" : f.got(o.getJSONObject("m"), now);
            f.tick(now);
            JSONArray seats = new JSONArray(), bits = new JSONArray(), balloons = new JSONArray();
            for (int i = 0; i < Roda.SEATS; i++) { seats.put(f.seats[i] == null ? "" : f.seats[i].getString("id")); bits.put(f.bits(i, now)); }
            for (Roda.Balloon b : f.balloons()) balloons.put(new JSONArray().put(b.seat).put(b.text));
            must(say.equals(o.getString("say")) && f.inside == want.getBoolean("inside") && f.total == want.getInt("total"), "passo " + k + ": " + say + " " + o);
            must(seats.toString().equals(want.getJSONArray("seats").toString()) && bits.toString().equals(want.getJSONArray("bits").toString()) && balloons.toString().equals(want.getJSONArray("balloons").toString()), "passo " + k + ": " + seats + bits + balloons + "\n" + o);
        }
        for (int k = 0; k < places.length(); k++) {
            JSONObject o = places.getJSONObject(k);
            JSONArray in = o.getJSONArray("items"), want = o.getJSONArray("want"), tags = o.getJSONArray("tags"), low = o.getJSONArray("low");
            double[][] items = new double[in.length()][], plates = new double[in.length()][];
            for (int i = 0; i < items.length; i++) {
                JSONObject m = in.getJSONObject(i), t = tags.getJSONObject(i);
                items[i] = new double[] {m.getDouble("x"), m.getDouble("top"), m.getDouble("w"), m.getDouble("h")}; plates[i] = new double[] {t.getDouble("x"), t.getDouble("foot"), t.getDouble("w")};
            }
            List<Roda.Box> put = Roda.place(items, o.getDouble("width"), 8, 110, 58);
            double[][] got = Roda.plates(plates, o.getDouble("width"), 20);
            for (int i = 0; i < items.length; i++) {
                JSONObject w = want.getJSONObject(i); Roda.Box b = put.get(i);
                must(b.x == w.getDouble("x") && b.y == w.getDouble("y") && b.under == w.getBoolean("under"), "balão " + k + "/" + i + " em outro lugar");
                must(got[i][0] == low.getJSONArray(i).getDouble(0) && got[i][1] == low.getJSONArray(i).getDouble(1), "nome " + k + "/" + i + " em outro lugar");
            }
        }
        System.out.println("  ok   conversa: " + steps.length() + " passos e " + places.length() + " arrumações iguais aos da web");
    }

    private static final String[][] CROWD = {{"Zé do Pífano", "sanfoneiro"}, {"Maria", "et"}, {"Ribamar", "lobisomem"}, {"Dona Zefa", "vo"}, {"Tonho do Riacho", "radio"}, {"Lia", "cantora"}, {"Penada", "alma"}, {"Chico", "saci"}};
    private static JSONObject yard(int from, int n) {
        JSONArray l = new JSONArray();
        l.put(Online.msg("", "id", "p0", "name", CROWD[0][0], "pic", CROWD[0][1], "me", true));
        for (int i = from; i < n; i++) l.put(Online.msg("", "id", "p" + i, "name", CROWD[i][0], "pic", CROWD[i][1]));
        return Online.msg("yard", "total", l.length() + (n == 8 ? 4 : 0), "list", l);
    }
    private static void say(Check.Phone p, JSONObject m) { p.g.pals.retryAt = 0; p.g.net.inbox.add(new JSONObject(m.toString())); p.step(16); }
    private static void press(Check.Phone p, String name) {
        for (Game.Button b : p.g.buttons) if (name.equals(b.text)) { p.tap(b.x + b.w / 2, b.y + b.h / 2); p.step(16); return; }
        StringBuilder s = new StringBuilder();
        for (Game.Button b : p.g.buttons) s.append(b.text).append(" | ");
        must(false, "não achei " + name + " em " + p.g.screen + ": " + s);
    }
    private static void run(Check.Phone p, int n) { for (int i = 0; i < n; i++) p.step(16); }
    static void screens() throws Exception {
        try (ServerSocket mute = new ServerSocket(0)) {      // atende e não responde: a conexão fica esperando, e as mensagens entram à mão
            Check.server = "http://127.0.0.1:" + mute.getLocalPort();
            for (float vw : new float[] {640, 800}) one(vw);
        } finally { Check.server = null; Check.vault = null; }
        System.out.println("  ok   conversa: aviso, bonecos, balões, escrita, perfil, denúncia, queda e saída");
    }
    private static void one(float vw) throws Exception {
        String size = "-" + (int) vw;
        Map<String, String> prefs = new HashMap<>(Map.of("name", CROWD[0][0], "pic", CROWD[0][1]));
        Check.vault = new File(Check.out, "conversa-sem-conta.json"); Check.vault.delete();
        Check.Phone p = new Check.Phone(vw, prefs, null, true);
        p.step(16); p.g.folk.open(); run(p, 30); p.shot("conversa-convite" + size);
        press(p, "Conversar"); must(!p.g.roda.on() && p.g.net.me == null, "sem conta, só explica"); p.shot("conversa-sem-conta" + size);
        press(p, "Agora não"); must(p.g.screen == Game.Screen.YARD, "continua no Quintal"); press(p, "Conversar"); press(p, "Abrir minha conta"); must(p.g.screen == Game.Screen.CLOUD, "a conta se faz daqui: " + p.g.screen); p.g.close();

        PalsCheck.account("Roda", "sanfoneiro");
        p = new Check.Phone(vw, prefs, null, true);
        Game g = p.g;
        RodaScreen r = g.roda;
        p.step(16); p.step(16); g.folk.open(); run(p, 10);
        press(p, "Conversar"); must(!r.on() && !"1".equals(prefs.get("folk")), "o aviso vem antes"); p.shot("conversa-aviso" + size);
        press(p, "Entrar na conversa"); must(r.on() && "1".equals(prefs.get("folk")) && !g.net.me.getBoolean("show"), "entrar não põe ninguém na lista de jogadores"); p.shot("conversa-chamando" + size);
        say(p, Online.msg("me", "id", "p0", "show", false, "chat", true)); say(p, yard(1, 1)); run(p, 160); must(r.data.inside && g.folk.box(0) != null && g.folk.box(3) == null, "só o meu boneco"); p.shot("conversa-so" + size);
        say(p, yard(1, 8)); run(p, 60); p.shot("conversa-chegando" + size); run(p, 120);
        for (int i = 0; i < 8; i++) must(g.folk.box(i) != null, "faltou o boneco de " + CROWD[i][0]);
        for (String[] t : new String[][] {{"p2", "Auuu! Quem trouxe a sanfona?"}, {"p0", "Boa noite!"}, {"p4", "Notícia da hora: a fogueira pegou, e a paçoca acabou."}}) say(p, Online.msg("yard-said", "id", t[0], "name", "", "pic", "", "text", t[1]));
        say(p, Online.msg("yard-dots", "id", "p5", "on", true)); say(p, Online.msg("yard-dots", "id", "p6", "on", true)); run(p, 30); p.shot("conversa" + size);
        press(p, "Falar"); run(p, 2); must(p.typing != null, "tocar em Falar sem nada escrito abre o campo");
        p.typing.got("Toco eu, uai"); run(p, 3); must(r.data.bits(0, PalsScreen.clock()) != 0, "enquanto escrevo, o meu boneco pensa ou fala"); p.shot("conversa-escrevendo" + size);
        g.key(Game.Key.BACK); run(p, 2); must(g.screen == Game.Screen.YARD && r.on() && p.typing == null, "voltar fecha o campo antes de sair");
        press(p, "Ribamar"); p.shot("conversa-quem" + size); press(p, "Ver perfil"); must(g.screen == Game.Screen.PALS && r.on(), "ver o perfil não sai da conversa");
        g.key(Game.Key.BACK); run(p, 2); must(g.screen == Game.Screen.YARD && r.on(), "e a volta é para cá: " + g.screen);
        press(p, "Ribamar"); press(p, "Denunciar"); press(p, "Tem certeza?"); say(p, Online.msg("yard-reported", "id", "p2", "name", "Ribamar")); say(p, yard(3, 8)); run(p, 170); must(g.folk.box(r.data.seat("p3")) != null && r.data.seat("p2") < 0, "a pessoa denunciada some"); p.shot("conversa-denuncia" + size);
        g.net.inbox.add(Online.msg("lost")); p.step(16); must(r.on() && !r.data.inside, "a queda não tira ninguém do Quintal"); p.shot("conversa-queda" + size);
        say(p, Online.msg("me", "id", "p0", "show", false, "chat", true)); say(p, yard(1, 3)); must(r.data.inside, "voltou sozinho");
        g.key(Game.Key.BACK); run(p, 40); must(g.screen == Game.Screen.MENU && !r.on() && g.folk.box(7) != null, "sair traz a turma de volta: " + g.screen);
        g.close();
    }
}
