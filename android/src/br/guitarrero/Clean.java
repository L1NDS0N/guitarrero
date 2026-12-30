package br.guitarrero;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/** O que se conta e o que se pode apagar, nome por nome: o que não está aqui não some. Igual a web/js/clean.js; a tela é CleanScreen. */
final class Clean {
    static final String APK = "guitarrero.apk";
    /** As opções de fábrica. Nome, rosto, recordes, dicas, mapas de controle e a conversa (quem desligou não a quer de volta) não são opção. */
    static final String[][] BASE = {{"diff", "1"}, {"lanes", "4"}, {"olhar", "0 0 1"}, {"take", "0"}, {"rival", "0"}, {"place", "0"}, {"theme", "2"}, {"speed", "0"}, {"offset", "0"}, {"lyrics", "1"}, {"silent", "0"}, {"bar", "1"}, {"chords", "1"}, {"tint", "1"}, {"strings", "1"}, {"split", "1"}, {"kit", "1"}, {"slide", "1"}, {"tie", "1"}, {"moon", "1"}, {"arrow", "1"}, {"pulls", "0"}, {"pins", "0"}, {"up", "0"}, {"botoes", "0"},
        {"graficos", "-1"}, {"calm", "0"}, {"shake", "2"}, {"lean", "2"}, {"buzz", "1"}, {"hum", "1"}, {"cry", "1"}, {"gest", "1"}, {"coro", "1"}, {"clicks", "2"}, {"wide", "1"}, {"cam", "1"}, {"moves", "1"}, {"sample", "1"}, {"vroom", "1"}, {"vfx", "normal"}, {"vlevel", "-45"}, {"vvol", "100"}, {"vmute", "0"}, {"vduck", "0"}, {"vclean", "1"}, {"memes", "1"}, {"memeOut", "1"}, {"memeOk", "0"}, {"memeVol", "70"}};
    /** Onde a pessoa pôs cada botão da tela, por quantidade de notas (Arrange): some junto com as opções. */
    static final List<String> PLACES = java.util.Arrays.asList("botoes/2", "botoes/3", "botoes/4", "botoes/5", "botoes/6");
    private static final Pattern BLOCK = Pattern.compile("[an][0-9a-f]{64}(\\.parte|\\.json)?"), NET = Pattern.compile("(voz|bateria|baixo|guitarra|teclado)\\.[0-9a-f]{12}"),
        HALF = Pattern.compile(NET + "\\.novo"), LYRICS = Pattern.compile("letra-[A-Za-z0-9_-]+\\.lrc"), RECORD = Pattern.compile("best2?/.+"), RECEIVED = Pattern.compile("sala\\|[0-9a-f]{64}");
    private Clean() { }

    private static List<File> pick(File dir, Pattern p) {
        List<File> l = new ArrayList<>();
        File[] all = dir == null ? null : dir.listFiles();
        if (all != null) for (File f : all) if (f.isFile() && p.matcher(f.getName()).matches()) l.add(f);
        return l;
    }
    /** Provisórios: o que veio pela metade numa sala, a atualização já entregue, e downloads interrompidos. O arquivo que a pessoa acabou de escolher (entra*.tmp) fica de fora: pode estar sendo copiado agora. */
    static List<File> temp(File cache, File nets, List<Library.Song> songs) {
        List<File> l = pick(new File(cache, "bloco"), BLOCK);
        l.addAll(pick(nets, HALF));
        l.addAll(Half.files(cache));                        // separação que parou no meio
        List<String> names = new ArrayList<>();
        names.add(APK);
        for (String p : Studio.PARTS) names.add("faixa-" + p + ".ogg");      // sobra de uma conversão interrompida
        for (Library.Song s : songs) if (s.root == null) names.add(s.id + ".part");
        for (String n : names) { File f = new File(cache, n); if (f.isFile()) l.add(f); }
        return l;
    }
    static List<File> nets(File dir) { return pick(dir, NET); }
    static List<File> lyrics(File cache) { return pick(cache, LYRICS); }
    static long size(List<File> l) { long n = 0; for (File f : l) n += f.length(); return n; }
    /** false: sobrou algum. */
    static boolean wipe(List<File> l) { boolean all = true; for (File f : l) all &= f.delete() || !f.exists(); return all; }

    /** Quanto ocupam as preferências: recordes, opções, controles e, com o #103, os números e as conquistas (life, prize, last). */
    static long weigh(Map<String, ?> all) { long n = 0; for (Map.Entry<String, ?> e : all.entrySet()) n += (e.getKey() + e.getValue()).getBytes(StandardCharsets.UTF_8).length; return n; }
    /** Os recordes de todas as músicas, também os da regra antiga; com id, só os desta, em todos os mapas e instrumentos. */
    static List<String> records(Map<String, ?> all, String id) {
        List<String> l = new ArrayList<>();
        for (String k : all.keySet()) if (RECORD.matcher(k).matches()) { String s = k.substring(k.indexOf('/') + 1); if (id == null || s.startsWith(id + "/") || s.startsWith(id + "~")) l.add(k); }
        return l;
    }

    /** Veio de outra pessoa, numa sala: a aba pode ter mudado, a origem não. */
    static boolean received(Studio.Item x) { return RECEIVED.matcher(x.src).matches(); }
    static String size(long n) { return n < 100_000 ? (n + 999) / 1000 + " KB" : Block.mb(n); }
    static String names(List<Studio.Item> l) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < Math.min(3, l.size()); i++) s.append(i == 0 ? "" : ", ").append(l.get(i).title);
        return l.size() > 3 ? s + " e mais " + (l.size() - 3) : s.toString();
    }
}
