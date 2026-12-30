package br.guitarrero;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;
import org.json.JSONObject;

/** Avisos com o jogo fechado (#172): um por dia, nunca de noite, nenhum em dia tocado; as horas do torneio; e a tela. */
final class NoticeCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static final TimeZone BR = TimeZone.getTimeZone("America/Sao_Paulo");
    private static final int MON = 20454;                   // 1/1/2026 foi quinta; esta é segunda, 5/1/2026 menos 4 dias, acertada abaixo
    private static int monday() { int d = MON; while (Math.floorMod(d + 3, 7) != 0) d++; return d; }
    private static Notice.Now now(int day, int hour, String set, Integer... played) {
        Notice.Now n = new Notice.Now();
        n.zone = BR; n.at = Notice.when(day, hour, BR); n.set = new Notice.Set(set); n.cups = true; n.diff = 2;
        n.played = Arrays.asList(played);
        n.songs = Arrays.asList(new Notice.Tune("a", "Coco", 0), new Notice.Tune("b", "Baião", 83), new Notice.Tune("c", "Frevo", 100));
        return n;
    }
    private static String days(List<Notice.Ring> l, int from) { StringBuilder s = new StringBuilder(); for (Notice.Ring r : l) s.append(r.day - from).append(r.to.charAt(0)).append(' '); return s.toString().trim(); }

    private static void sums() throws Exception {
        int m = monday();
        // Torneio: segunda abre, sábado é o último dia, e o resultado só para quem jogou
        Notice.Now n = now(m, 9, "1 0 0 0 18");
        must(days(Notice.plan(n), m).equals("0t 5t 7t 12t"), "semana sem jogar: " + days(Notice.plan(n), m));
        n.joined = Notice.week(n.at);
        List<Notice.Ring> l = Notice.plan(n);
        must(days(l, m).equals("0t 5t 6t 7t 12t") && l.get(2).title.startsWith("Saiu o resultado"), "com o resultado: " + days(l, m));
        must(n.joined == Notice.when(m + 6, 17, BR) && l.get(2).at == Notice.when(m + 6, 18, BR), "domingo, depois das 17h");
        must(l.get(1).text.contains("fecham à meia-noite"), l.get(1).text);
        n.set.hour = 9; must(Notice.plan(n).get(1).at == Notice.when(m + 6, 17, BR) + 600_000, "o resultado não sai antes de existir");
        for (String z : new String[] {"Asia/Tokyo", "America/Rio_Branco", "Europe/Lisbon", "Pacific/Auckland"}) for (int h = Notice.FROM; h <= Notice.TO; h++) {      // longe daqui, tudo continua valendo
            n = now(m, 0, "1 1 1 1 " + h, m); n.zone = TimeZone.getTimeZone(z); n.at = Notice.when(m, 20, n.zone); n.joined = Notice.week(n.at);
            int last = -1, results = 0;
            for (Notice.Ring r : Notice.plan(n)) {
                must(r.day > last && Notice.day(r.at, n.zone) == r.day && Notice.awake(r.at, n.zone) && r.day != m, z + " " + h + "h: fora de hora, repetido ou em dia tocado");
                if (r.title.startsWith("Saiu")) { results++; must(r.at > n.joined, "resultado antes da hora em " + z); }
                last = r.day;
            }
            must(results == 1, z + " às " + h + "h: " + results + " resultados");
        }
        // Prática e desafio: para de lembrar de quem sumiu, e não fala em dia tocado
        n = now(m + 1, 9, "0 0 1 0 18", m, m - 1, m - 2, m - 5);
        l = Notice.plan(n);
        must(days(l, m).equals("1p 2p 3p 4p 5p 6p 7p"), "sete dias: " + days(l, m));
        must(l.get(0).title.equals("Você tem 3 dias seguidos") && l.get(0).text.endsWith("chegar a 4.") && l.get(1).title.equals("Hora de praticar"), "sequência: " + l.get(0).title);
        n.played = Arrays.asList(m + 1, m); must(days(Notice.plan(n), m).startsWith("2p"), "hoje já tocou");
        n = now(m + 1, 9, "0 0 1 0 18", m); n.fired = m + 1; must(days(Notice.plan(n), m).startsWith("2p"), "hoje já avisou");
        n = now(m + 1, 19, "0 0 1 0 18", m); must(days(Notice.plan(n), m).startsWith("2p"), "a hora de hoje já passou");
        n = now(m + 1, 9, "0 1 1 0 18", m); must(days(Notice.plan(n), m).matches("1[pd] 2[pd] .*") && days(Notice.plan(n), m).contains("d") && days(Notice.plan(n), m).contains("p"), "os dois se revezam");
        n = now(m, 9, "0 0 0 0 18"); must(Notice.plan(n).isEmpty() && Notice.next(Notice.plan(n), n.at) == 0, "tudo desligado");
        // Metas
        for (int d = 0; d < 6; d++) { Notice.Dare x = Notice.dare(d, 2, n.songs); must(x.goal == (x.id.equals("a") ? 70 : x.id.equals("b") ? 85 : 100), x.title + " " + x.goal); }
        must(Notice.dare(3, 2, Collections.<Notice.Tune>emptyList()) == null, "sem música não há desafio");
        // Turma: uma vez, e só enquanto é notícia
        n = now(m + 1, 9, "0 0 0 1 18", m); n.crew = new JSONObject().put("name", "Ana").put("title", "Coco").put("score", 120000).put("mine", 98000).put("day", m);
        l = Notice.plan(n); must(days(l, m).equals("1t") && l.get(0).kind == Notice.CREW && l.get(0).text.startsWith("120.000 pontos, contra 98.000 seus"), "turma: " + days(l, m));
        n = now(m + 9, 9, "0 0 0 1 18", m); n.crew = new JSONObject().put("name", "Ana").put("day", m); must(Notice.plan(n).isEmpty(), "notícia velha");
        // A hora de tocar, com o jogo fechado
        n = now(m + 1, 9, "0 1 0 0 20", m); l = Notice.read(Notice.text(Notice.plan(n)));
        long at = Notice.when(m + 1, 20, BR);
        must(l.size() == Notice.plan(n).size() && l.get(0).dare != null && Notice.next(l, n.at) == at && Notice.next(l, at) == Notice.when(m + 2, 20, BR), "guardar e ler");
        must(Notice.due(l, at, BR, 0, false) != null && Notice.due(l, at - 1, BR, 0, false) == null, "na hora");
        must(Notice.due(l, at, BR, m + 1, false) == null && Notice.due(l, at, BR, 0, true) == null, "um por dia, e nenhum em dia tocado");
        must(Notice.due(l, at + 3 * Notice.HOUR, BR, 0, false) == null, "atrasado, de noite, não toca"); must(Notice.due(l, at + 6 * Notice.HOUR, BR, 0, false) == null, "nem de madrugada");
        for (String s : new String[] {"", "[1]", "{", "[{\"at\":1}]"}) must(Notice.read(s).isEmpty(), "plano estragado: " + s);
        must(new Notice.Set("x").toString().equals(Notice.BASE) && new Notice.Set("1 1 1 1 3").hour == Notice.FROM && new Notice.Set("1 1 1 1 23").hour == Notice.TO, "ajuste");
    }

    static void run() throws Exception {
        sums();
        for (float[] s : new float[][] {{640, 360}, {800, 360}}) {
            Map<String, String> prefs = new HashMap<>();
            Check.Phone p = new Check.Phone(s[0], prefs, null, true);
            p.step(16);
            must(p.ring > System.currentTimeMillis() == !Notice.read(prefs.get(Notice.PLAN)).isEmpty(), "hora marcada ao abrir");
            Check.openOptions(p); p.step(16); Check.option(p, "bells"); p.step(16);
            must(p.g.screen == Game.Screen.BELLS, "abrir: " + p.g.screen);
            float vw = s[0], ox = Math.max(12, (vw - 720) / 2), lw = (vw - ox * 2) * 0.58f, on = ox + lw - 16 - 40;
            p.tap(on, 54 + 16 + 46 + 18); p.step(16); p.tap(on, 54 + 16 + 92 + 18); p.step(16);      // Desafio e Prática
            p.tap(on, 54 + 206 + 17); p.step(16);
            must(prefs.get("aviso").equals("1 1 1 1 19") && p.asked == 2, "ajustes: " + prefs.get("aviso") + " " + p.asked);
            must(p.ring > System.currentTimeMillis(), "sem hora marcada");
            p.shot("avisos-" + (int) vw);
            p.may = false; p.step(16); p.shot("avisos-sem-licenca-" + (int) vw); p.may = true; p.step(16);
            Notice.Dare d = p.g.bells.today();
            must(d != null && d.goal == 70, "desafio");
            p.tap(ox + lw + 60, 54 + 298 - 34); p.step(16);
            must(p.g.song.id.equals(d.id) && p.g.screen != Game.Screen.BELLS, "Tocar abre a música: " + p.g.screen);
            p.g.auto = false;
            p.g.toMenu(); p.step(16);
            for (String[] to : new String[][] {{"desafio", "BELLS"}, {"pratica", "SONGS"}, {"turma", "SONGS"}}) { p.g.toMenu(); p.step(16); p.g.visit(to[0]); p.step(16); must(p.g.screen.name().equals(to[1]), to[0] + " abre " + p.g.screen); }
            p.g.bells.reset(); must(!prefs.containsKey("aviso") && p.g.bells.any(), "padrão");
        }
        Map<String, String> prefs = new HashMap<>(); prefs.put("up", "1");
        Check.high = 800;                                   // em pé, uma folha embaixo da outra
        try { Check.Phone p = new Check.Phone(360, prefs, null, true); p.step(16); p.g.visit("desafio"); p.step(16); must(p.g.screen == Game.Screen.BELLS, "em pé: " + p.g.screen); p.shot("avisos-em-pe"); p.g.key(Game.Key.BACK); p.step(16); must(p.g.screen == Game.Screen.OPTIONS, "voltar: " + p.g.screen); }
        finally { Check.high = 360; }
        System.out.println("  ok   avisos: um por dia em 4 fusos e 14 horas, sem noite, sem dia tocado, resultado do torneio, desafio, e a tela");
    }
}
