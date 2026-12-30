package br.guitarrero;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeSet;

/** Procurar, letras e a ordem de Minhas Músicas (#192): só contas sobre os nomes. Igual a web/js/find.js, conferido por HomeCheck.java. */
final class Find {
    /** Um achado: um artista de duas músicas ou mais, com as posições delas, ou uma música (artist nulo), na posição at. */
    static final class Hit { String artist; List<Integer> of; int at; }

    /** Sem acento nem maiúscula, e com um espaço no lugar de cada sinal. */
    static String plain(String s) { return s == null ? "" : Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", " ").trim(); }
    /** 0: o texto começa assim; 1: uma palavra dele; 2: está no meio; 3: não está. Sinais e espaços não atrapalham: "acdc" acha AC/DC. */
    private static int rank(String s, String q) { return s.startsWith(q) ? 0 : (" " + s).contains(" " + q) ? 1 : s.contains(q) || s.replace(" ", "").contains(q.replace(" ", "")) ? 2 : 3; }

    /** O que combina com o que se escreveu, do mais para o menos parecido: primeiro os artistas, depois as músicas. songs: [nome, artista]. */
    static List<Hit> find(List<String[]> songs, String text) {
        final String q = plain(text);
        List<Hit> out = new ArrayList<>();
        if (q.isEmpty()) return out;
        final List<String> names = new ArrayList<>();
        Map<String, Hit> by = new LinkedHashMap<>();
        List<int[]> l = new ArrayList<>();
        for (int i = 0; i < songs.size(); i++) {
            String title = plain(songs.get(i)[0]), who = plain(songs.get(i)[1]), n = Tags.lead(songs.get(i)[1] == null ? "" : songs.get(i)[1]), k = Tags.fold(n), all = title + " " + who;
            names.add(title);
            if (!k.isEmpty()) { Hit h = by.get(k); if (h == null) { h = new Hit(); h.artist = n; h.of = new ArrayList<>(); by.put(k, h); } h.of.add(i); }
            int a = rank(title, q), b = rank(who, q);
            if (Math.min(a, b) < 3) l.add(new int[] {Math.min(a, 2 + b), i});
            else { boolean every = true; for (String w : q.split(" ")) every &= all.contains(w); if (every) l.add(new int[] {5, i}); }
        }
        for (Hit h : by.values()) if (h.of.size() > 1 && rank(plain(h.artist), q) < 2) out.add(h);
        Collections.sort(out, (a, b) -> { int d = rank(plain(a.artist), q) - rank(plain(b.artist), q); return d != 0 ? d : a.of.get(0) - b.of.get(0); });
        Collections.sort(l, (a, b) -> { int d = a[0] - b[0]; if (d == 0) d = names.get(a[1]).compareTo(names.get(b[1])); return d != 0 ? d : a[1] - b[1]; });
        for (int[] x : l) out.add(song(x[1]));
        return out;
    }
    static Hit song(int at) { Hit h = new Hit(); h.at = at; return h; }
    /** A letra em que o nome começa, como está escrito; número, sinal e outros alfabetos são #. */
    static String initial(String title) { String p = plain(title); char c = p.isEmpty() ? '#' : p.charAt(0); return c >= 'a' && c <= 'z' ? "" + (char) (c - 32) : "#"; }
    /** As letras que existem em todas as músicas. */
    static List<String> letters(List<String> all) { TreeSet<String> l = new TreeSet<>(); for (String s : all) l.add(initial(s)); return new ArrayList<>(l); }
    /** A posição da primeira música daquela letra na fileira de agora; -1: nenhuma ali, e a letra fica apagada. */
    static int first(List<String> row, String letter) { for (int i = 0; i < row.size(); i++) if (initial(row.get(i)).equals(letter)) return i; return -1; }

    /* Minhas Músicas: em ordem alfabética, ou por artista */

    /** As posições em ordem alfabética do nome, sem ligar para acento nem maiúscula. */
    static List<Integer> sorted(List<String> names) {
        final List<String> n = new ArrayList<>();
        List<Integer> l = new ArrayList<>();
        for (String s : names) { l.add(n.size()); n.add(plain(s)); }
        Collections.sort(l, (a, b) -> { int d = n.get(a).compareTo(n.get(b)); return d != 0 ? d : a - b; });
        return l;
    }
    /** Por artista: uma pilha para quem tem duas músicas ou mais, com as grafias parecidas juntas e sem contar os convidados; o resto, e o que não tem artista, vai para alone. songs: [nome, artista]. */
    static List<Hit> shelf(List<String[]> songs, List<Integer> alone) {
        List<String> names = new ArrayList<>(), who = new ArrayList<>();
        for (String[] s : songs) names.add(s[0]);
        Map<String, Hit> by = new LinkedHashMap<>();
        List<Integer> order = sorted(names);
        for (int i : order) { String n = Tags.lead(songs.get(i)[1] == null ? "" : songs.get(i)[1]), k = Tags.fold(n); Hit h = by.get(k); if (h == null) { h = new Hit(); h.artist = n; h.of = new ArrayList<>(); by.put(k, h); } h.of.add(i); }
        List<Hit> piles = new ArrayList<>(), out = new ArrayList<>();
        List<Integer> stacked = new ArrayList<>();
        for (Map.Entry<String, Hit> e : by.entrySet()) if (!e.getKey().isEmpty() && e.getValue().of.size() > 1) { piles.add(e.getValue()); stacked.addAll(e.getValue().of); }
        for (int i : order) if (!stacked.contains(i)) alone.add(i);
        for (Hit h : piles) who.add(h.artist);
        for (int i : sorted(who)) out.add(piles.get(i));
        return out;
    }
    /** O artista com outro nome; os convidados da música continuam. */
    static String renamed(String artist, String name) {
        String s = artist == null ? "" : artist.trim(), n = name.trim();
        if (n.isEmpty()) return s;
        n += s.substring(Tags.lead(s).length());
        return n.substring(0, Math.min(60, n.length())).trim();
    }
}
