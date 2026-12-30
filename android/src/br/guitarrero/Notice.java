package br.guitarrero;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Os avisos que chamam para tocar (#172): torneio, desafio, prática e recorde da turma. Só contas: ao sair do jogo, plan diz o que avisar nos próximos dias,
 * e quem acorda na hora é a Bell. No máximo um por dia somando todos, nunca de noite, e nenhum no dia em que a pessoa já tocou.
 * Sem tocar por GIVE dias, o jogo para de lembrar da prática e do desafio. Só no Android: na web não há como avisar com a página fechada.
 */
final class Notice {
    private Notice() { }
    static final int CUP = 0, DARE = 1, DAILY = 2, CREW = 3, FROM = 8, TO = 21, GIVE = 7, DAYS = 14, FRESH = 7;      // hora escolhida: de FROM a TO; FRESH: dias em que a marca da turma ainda é notícia
    static final String PLAN = "recados", FIRED = "avisado", PASSED = "passou";      // guardados: o plano, o dia do último aviso e quem passou a pessoa
    static final String[] KIND = {"torneio", "desafio", "pratica", "turma"};
    static final String BASE = "1 0 0 1 18";                // o que é raro vem ligado; o que é de todo dia, só para quem pede. E a hora
    static final long HOUR = 3600_000, DAY = 24 * HOUR;
    // Do servidor (RULES em week.js): segunda a sábado há torneio, em Brasília, e o placar final sai domingo às 17h
    private static final long ZONE = -3 * HOUR, END = 6 * DAY + 17 * HOUR;

    /** O que a pessoa escolheu: quatro ligados ou não, e a hora. */
    static final class Set {
        final boolean[] on = new boolean[4];
        int hour = 18;
        Set(String s) {
            String[] v = (s.matches("([01] ){4}\\d{1,2}") ? s : BASE).split(" ");
            for (int i = 0; i < 4; i++) on[i] = v[i].equals("1");
            hour = Math.max(FROM, Math.min(TO, Integer.parseInt(v[4])));
        }
        boolean any() { return on[0] || on[1] || on[2] || on[3]; }
        @Override public String toString() { StringBuilder b = new StringBuilder(); for (boolean x : on) b.append(x ? "1 " : "0 "); return b.append(hour).toString(); }
    }
    /** Uma música que pode virar desafio: a melhor porcentagem na dificuldade e nas cordas de agora, 0 se nunca foi até o fim. */
    static final class Tune {
        final String id, title; final int best;
        Tune(String id, String title, int best) { this.id = id; this.title = title; this.best = best; }
    }
    static final class Dare {
        int day, diff, goal; String id = "", title = ""; boolean done;
        String text(String[] level) { return "Faça " + goal + "% no " + level[diff] + "."; }
        JSONObject json() throws JSONException { return new JSONObject().put("day", day).put("id", id).put("title", title).put("diff", diff).put("goal", goal).put("done", done); }
        static Dare read(JSONObject o) {
            if (o == null || o.optString("id").isEmpty()) return null;
            Dare d = new Dare();
            d.day = o.optInt("day"); d.id = o.optString("id"); d.title = o.optString("title"); d.diff = o.optInt("diff") & 3; d.goal = o.optInt("goal"); d.done = o.optBoolean("done");
            return d;
        }
    }
    /** Tudo o que as contas olham. */
    static final class Now {
        long at; TimeZone zone = TimeZone.getDefault();
        Set set = new Set(BASE);
        List<Integer> played = new ArrayList<>();           // dias em que se tocou, do mais novo ao mais velho
        int fired;                                          // o dia do último aviso
        boolean cups;                                       // este aparelho fala com o servidor
        long joined;                                        // a semana (fim dela, em ms) em que a pessoa entrou no torneio
        int diff; String[] level = {"Fácil", "Médio", "Difícil", "Expert"};
        List<Tune> songs = new ArrayList<>();
        Dare dare;                                          // o de hoje, se já foi mostrado
        JSONObject crew;                                    // quem passou a pessoa: { name, title, score, mine, day }
        int today() { return day(at, zone); }
    }

    static int day(long at, TimeZone z) { return (int) Math.floorDiv(at + z.getOffset(at), DAY); }
    private static int hour(long at, TimeZone z) { return (int) (Math.floorMod(at + z.getOffset(at), DAY) / HOUR); }
    /** A hora h do dia d no relógio da pessoa. */
    static long when(int d, int h, TimeZone z) { long t = d * DAY + h * HOUR; return t - z.getOffset(t - z.getRawOffset()); }
    /** Pode tocar agora? Um aviso atrasado pelo aparelho não sai de noite. */
    static boolean awake(long at, TimeZone z) { int h = hour(at, z); return h >= FROM && h < TO + 1; }
    /** O fim da semana de torneio (o placar final) de uma hora qualquer; a semana vai de segunda a domingo, em Brasília. */
    static long week(long t) { long d = Math.floorDiv(t + ZONE, DAY); return (d - Math.floorMod(d + 3, 7L)) * DAY - ZONE + END; }

    /** Quantos dias seguidos até hoje, ou até ontem se hoje ainda não se tocou. */
    static int streak(List<Integer> played, int today) {
        int n = 0, d = played.contains(today) ? today : today - 1;
        while (played.contains(d)) { n++; d--; }
        return n;
    }
    /** A mesma música o dia inteiro, e outra no dia seguinte. A meta é um passo acima do melhor que a pessoa já fez. */
    static Dare dare(int day, int diff, List<Tune> songs) {
        if (songs.isEmpty()) return null;
        Tune t = songs.get(Math.floorMod(day, songs.size()));
        Dare d = new Dare();
        d.day = day; d.diff = diff; d.id = t.id; d.title = t.title;
        d.goal = t.best == 0 ? 70 : Math.max(50, Math.min(100, t.best / 5 * 5 + 5));
        return d;
    }

    static final class Ring {
        int day, kind; long at; String to, title, text; Dare dare;
        Ring(int kind, long at, String title, String text) { this.kind = kind; this.at = at; this.title = title; this.text = text; to = KIND[kind]; }
    }
    private static String clock(long at, TimeZone z) { int h = hour(at, z); return h == 0 ? "à meia-noite" : h == 1 ? "à 1h" : "às " + h + "h"; }
    private static String num(long n) { return String.format(Locale.GERMANY, "%,d", n); }

    /** O do torneio que cabe neste dia, ou null. */
    private static Ring cup(Now n, int day) {
        long slot = when(day, n.set.hour, n.zone);
        for (long end = week(slot) - 7 * DAY, last = end + 14 * DAY; end <= last; end += 7 * DAY) {
            long start = end - END, late = end + HOUR / 6;                      // o resultado leva uns minutos
            if (n.joined == end) {
                long t = Math.max(slot, late);
                if (day(t, n.zone) == day && awake(t, n.zone) && t - late < DAY && (day(late, n.zone) == day || !awake(late, n.zone))) return new Ring(CUP, t, "Saiu o resultado do torneio", "Veja quem venceu a semana.");
            }
            if (slot >= start && slot < start + DAY) return new Ring(CUP, slot, "Torneio da semana aberto", "Três músicas por dia, e quem vence ganha vaga na final de domingo.");
            if (slot >= start + 5 * DAY && slot < start + 6 * DAY) return new Ring(CUP, slot, "Falta um dia para a final", "Última chance de ganhar vaga: os torneios de hoje fecham " + clock(start + 6 * DAY, n.zone) + ".");
        }
        return null;
    }
    private static Ring daily(Now n, int day, int gap) {
        int run = streak(n.played, n.today());
        long at = when(day, n.set.hour, n.zone);
        if (gap > 1 || run == 0) return new Ring(DAILY, at, "Hora de praticar", "Uma música hoje já começa uma sequência nova.");
        return new Ring(DAILY, at, run == 1 ? "Você tocou ontem" : "Você tem " + run + " dias seguidos", "Toque uma música hoje para chegar a " + (run + 1) + ".");
    }

    /** Os avisos dos próximos dias, um por dia, na ordem. */
    static List<Ring> plan(Now n) {
        List<Ring> l = new ArrayList<>();
        int today = n.today(), last = n.played.isEmpty() ? today : n.played.get(0);
        boolean told = false;
        for (int day = today; day < today + DAYS; day++) {
            if (day == today && (n.played.contains(day) || n.fired == day)) continue;
            Ring r = n.set.on[CUP] && n.cups ? cup(n, day) : null;
            if (r != null && r.at <= n.at) r = null;
            boolean free = when(day, n.set.hour, n.zone) > n.at;
            if (r == null && free && !told && n.set.on[CREW] && n.crew != null && day <= n.crew.optInt("day") + FRESH) {
                told = true;
                r = new Ring(CREW, when(day, n.set.hour, n.zone), n.crew.optString("name") + " passou você em " + n.crew.optString("title"), num(n.crew.optLong("score")) + " pontos, contra " + num(n.crew.optLong("mine")) + " seus. Quer tomar de volta?");
            }
            int gap = day - last;
            if (r == null && free && gap <= GIVE) {
                Dare d = !n.set.on[DARE] ? null : n.dare != null && n.dare.day == day ? n.dare : dare(day, n.diff, n.songs);
                if (d != null && d.done) d = null;
                if (d != null && (!n.set.on[DAILY] || day % 2 == 0)) { r = new Ring(DARE, when(day, n.set.hour, n.zone), "Desafio de hoje: " + d.title, d.text(n.level)); r.dare = d; }
                else if (n.set.on[DAILY]) r = daily(n, day, gap);
            }
            if (r != null) { r.day = day; l.add(r); }
        }
        return l;
    }

    /* ---------------------------------------------- guardar: quem toca o aviso não tem o jogo aberto */

    static String text(List<Ring> l) {
        try {
            JSONArray a = new JSONArray();
            for (Ring r : l) { JSONObject o = new JSONObject().put("at", r.at).put("day", r.day).put("kind", r.kind).put("title", r.title).put("text", r.text); if (r.dare != null) o.put("dare", r.dare.json()); a.put(o); }
            return a.toString();
        } catch (JSONException e) { throw new IllegalStateException(e); }
    }
    static List<Ring> read(String s) {
        List<Ring> l = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(s);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Ring r = new Ring(o.getInt("kind") & 3, o.getLong("at"), o.getString("title"), o.getString("text"));
                r.day = o.getInt("day"); r.dare = Dare.read(o.optJSONObject("dare"));
                l.add(r);
            }
        } catch (JSONException e) { l.clear(); }            // nada guardado, ou estragado
        return l;
    }
    /** O que tocar agora; null: nada. O que passou do dia ou da hora boa fica para trás. */
    static Ring due(List<Ring> l, long at, TimeZone z, int fired, boolean played) {
        int today = day(at, z);
        if (fired == today || played || !awake(at, z)) return null;
        for (Ring r : l) if (r.at <= at && r.day == today) return r;
        return null;
    }
    /** Quando acordar de novo; 0: nunca. */
    static long next(List<Ring> l, long at) { for (Ring r : l) if (r.at > at) return r.at; return 0; }
}
