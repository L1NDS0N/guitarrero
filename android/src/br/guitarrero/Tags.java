package br.guitarrero;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.Charset;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** O que o arquivo diz da música (artista, álbum, gênero, ano) e a aba em que ela cai sozinha. Igual a web/js/tags.js, conferido por roteiro. */
final class Tags {
    static final String[] ORDERS = {"artista", "genero", "aba"}, ORDER_NAME = {"Artista", "Gênero", "Não organizar"};
    static final int TITLE = 0, ARTIST = 1, ALBUM = 2, GENRE = 3, YEAR = 4;
    private static final String[] ID3 = ("Blues|Classic Rock|Country|Dance|Disco|Funk|Grunge|Hip-Hop|Jazz|Metal|New Age|Oldies|Other|Pop|R&B|Rap|Reggae|Rock|Techno|Industrial|Alternative|Ska|Death Metal|Pranks|Soundtrack|Euro-Techno|Ambient|Trip-Hop|Vocal|Jazz+Funk|Fusion|Trance|Classical|Instrumental|Acid|House|Game|Sound Clip|Gospel|Noise|Alternative Rock|Bass|Soul|Punk|Space|Meditative|Instrumental Pop|Instrumental Rock|Ethnic|Gothic|Darkwave|Techno-Industrial|Electronic|Pop-Folk|Eurodance|Dream|Southern Rock|Comedy|Cult|Gangsta|Top 40|Christian Rap|Pop/Funk|Jungle|Native American|Cabaret|New Wave|Psychedelic|Rave|Showtunes|Trailer|Lo-Fi|Tribal|Acid Punk|Acid Jazz|Polka|Retro|Musical|Rock & Roll|Hard Rock").split("\\|");
    private static final String[][] FAMILY = {{"sertanej|caipira|moda de viola", "Sertanejo"}, {"forro|baiao|xote|xaxado|piseiro|pe de serra", "Forró"}, {"samba|pagode|chor(o|inho)", "Samba"}, {"mpb|bossa|brasil|brazil", "MPB"}, {"gospel|christian|worship|louvor|crista", "Gospel"},
        {"\\brap|trap|hip.?hop|gangsta", "Rap"}, {"metal", "Metal"}, {"punk|hardcore", "Punk"}, {"rock|grunge|alternativ|indie", "Rock"}, {"reggae|\\bska\\b", "Reggae"}, {"blues", "Blues"}, {"jazz", "Jazz"}, {"funk", "Funk"}, {"soul|r ?& ?b", "Soul"},
        {"eletron|electro|techno|house|trance|dance|dubstep", "Eletrônica"}, {"country", "Country"}, {"classic|orquestr|opera", "Clássica"}, {"soundtrack|trilha", "Trilha sonora"}, {"pop", "Pop"}, {"^(other|outros?|unknown|genre|misc)", ""}};
    private static final Charset UTF8 = Charset.forName("UTF-8"), LATIN = Charset.forName("windows-1252");

    private static final int LONG = 4096, DEEP = 8;         // bytes de um texto que se leem: a ficha guarda 60 letras; caixas uma dentro da outra: o nome fica na quarta
    private final ByteBuffer b;
    private final int size;
    private final String[] out = {"", "", "", "", ""};
    private long[] pic;                                     // onde está a capa
    private Tags(ByteBuffer b) { this.b = b; size = b.limit(); }

    static String[] read(File f, String name) {
        try (RandomAccessFile r = new RandomAccessFile(f, "r")) { return read(map(r), name); }
        catch (IOException | RuntimeException e) { return read(ByteBuffer.allocate(0), name); }
    }
    private static ByteBuffer map(RandomAccessFile r) throws IOException { return r.getChannel().map(FileChannel.MapMode.READ_ONLY, 0, Math.min(r.length(), Integer.MAX_VALUE)); }
    /** Onde está a imagem da capa no arquivo, {começo, fim}, ou null. Só JPEG e PNG, até 8 MB; a do OGG, que vem em texto, não. */
    static long[] cover(File f) {
        try (RandomAccessFile r = new RandomAccessFile(f, "r")) { return cover(map(r)); }
        catch (IOException | RuntimeException e) { return null; }
    }
    static long[] cover(ByteBuffer b) {
        Tags t = new Tags(b);
        try { t.file(); } catch (RuntimeException e) { /* etiqueta estragada: fica o que deu para ler */ }
        if (t.pic == null) return null;
        long n = t.pic[1] - t.pic[0], id = t.big(t.pic[0]);
        return t.pic[1] <= t.size && n > 100 && n < 8000000 && (id >> 8 == 0xffd8ff || id == 0x89504e47L) ? t.pic : null;
    }
    static String[] read(ByteBuffer b, String name) {
        Tags t = new Tags(b);
        try { t.file(); } catch (RuntimeException e) { /* etiqueta estragada: fica o que deu para ler */ }
        String n = name.replaceAll("\\.[^.]+$", "").replace('_', ' ');
        int i = n.indexOf(" - ");
        t.put(TITLE, i < 0 ? n : n.substring(i + 3));
        if (i >= 0) t.put(ARTIST, n.substring(0, i));
        return t.out;
    }

    private int at(long i) { return i >= 0 && i < size ? b.get((int) i) & 255 : 0; }
    private int seven(long i) { return (at(i) & 127) << 21 | (at(i + 1) & 127) << 14 | (at(i + 2) & 127) << 7 | at(i + 3) & 127; }
    private long big(long i) { return (long) at(i) << 24 | at(i + 1) << 16 | at(i + 2) << 8 | at(i + 3); }
    private long little(long i) { return (long) at(i + 3) << 24 | at(i + 2) << 16 | at(i + 1) << 8 | at(i); }
    private String word(long i, int n) { StringBuilder s = new StringBuilder(); for (int k = 0; k < n && i + k < size; k++) s.append((char) at(i + k)); return s.toString(); }
    private String text(long a, long z, Charset c) {
        z = Math.min(Math.min(z, a + LONG), size);
        if (z <= a) return "";
        byte[] d = new byte[(int) (z - a)];
        for (int i = 0; i < d.length; i++) d[i] = b.get((int) a + i);
        return new String(d, c);
    }
    private static String neat(String s, int n) {
        if (s.startsWith("\ufeff")) s = s.substring(1);
        int z = s.indexOf(0);
        if (z >= 0) s = s.substring(0, z);
        s = trim(s.replaceAll("[\\s\\u00a0\\ufeff]+", " "));
        return trim(s.length() > n ? s.substring(0, n) : s);
    }
    private static String trim(String s) { return s.replaceAll("^[\\s\\u00a0\\ufeff]+|[\\s\\u00a0\\ufeff]+$", ""); }
    private static String id3(int n) { return n >= 0 && n < ID3.length ? ID3[n] : ""; }
    private void put(int key, String s) {
        s = neat(s, key == GENRE ? 30 : 60);
        if (key == YEAR) { Matcher m = Pattern.compile("[0-9]{4}").matcher(s); s = m.find() ? m.group() : ""; }
        if (key == GENRE) {
            Matcher m = Pattern.compile("^\\(?([0-9]+)\\)?").matcher(s);
            if (m.find()) { String rest = trim(s.substring(m.end())); s = !rest.isEmpty() ? rest : m.group(1).length() < 4 ? id3(Integer.parseInt(m.group(1))) : ""; }
        }
        if (!s.isEmpty() && out[key].isEmpty()) out[key] = s;
    }

    private void file() {
        long i = word(0, 3).equals("ID3") ? head() : 0;
        if (word(i, 4).equals("fLaC")) flac(i);
        else if (word(i, 4).equals("OggS")) ogg();
        else if (word(4, 4).equals("ftyp")) mp4(0, size, "", 0);
        i = size - 128;
        if (i > 0 && word(i, 3).equals("TAG")) {
            put(TITLE, text(i + 3, i + 33, LATIN)); put(ARTIST, text(i + 33, i + 63, LATIN)); put(ALBUM, text(i + 63, i + 93, LATIN)); put(YEAR, text(i + 93, i + 97, LATIN)); put(GENRE, id3(at(i + 127)));
        }
    }
    /** A capa no quadro do MP3: depois do tipo e da descrição, que acaba em zero (em dois, no UTF-16). */
    private long[] drawing(long a, long z, boolean old) {
        int e = at(a++), wide = e == 1 || e == 2 ? 2 : 1;
        if (old) a += 3; else { while (a < z && at(a) != 0) a++; a++; }
        for (a++; a < z && (at(a) != 0 || wide == 2 && at(a + 1) != 0);) a += wide;
        return new long[] {a + wide, z};
    }
    private long head() {
        int v = at(3), head = v == 2 ? 6 : 10;
        long end = Math.min(size, 10L + seven(6)), i = 10;
        if ((at(5) & 64) != 0) i += v == 4 ? seven(10) : big(10) + 4;
        while (i + head < end && at(i) != 0) {
            String id = word(i, v == 2 ? 3 : 4);
            long n = v == 2 ? at(i + 3) << 16 | at(i + 4) << 8 | at(i + 5) : v == 4 ? seven(i + 4) : big(i + 4), a = i + head;
            int key;
            switch (id) {
                case "TIT2": case "TT2": key = TITLE; break;
                case "TPE1": case "TP1": key = ARTIST; break;
                case "TALB": case "TAL": key = ALBUM; break;
                case "TCON": case "TCO": key = GENRE; break;
                case "TYER": case "TYE": case "TDRC": key = YEAR; break;
                default: key = -1;
            }
            if (a + n > end) break;
            int odd = v == 4 ? at(i + 9) & 15 : v == 3 ? at(i + 9) & 192 : 0, skip = v == 4 && odd == 1 ? 4 : 0;       // quadro comprimido ou com bytes trocados: sem capa
            if (pic == null && id.equals(v == 2 ? "PIC" : "APIC") && (at(5) & 128) == 0 && (odd == 0 || skip > 0)) pic = drawing(a + skip, a + n, v == 2);
            if (key >= 0 && n > 1) { int e = at(a); put(key, text(a + 1, a + n, e == 3 ? UTF8 : e == 0 ? LATIN : Charset.forName(e == 2 || at(a + 1) == 0xfe ? "UTF-16BE" : "UTF-16LE"))); }
            i = a + n;
        }
        return end;
    }
    private void notes(long i, long end) {
        i += 4 + little(i);
        long n = little(i);
        for (i += 4; n-- > 0 && i + 4 <= end;) {
            long len = little(i), a = i + 4;
            if (a + len > end) break;
            String s = len < 4096 ? text(a, a + len, UTF8) : "";
            int eq = s.indexOf('=');
            switch (s.substring(0, Math.max(0, eq)).toLowerCase(Locale.ROOT)) {
                case "title": put(TITLE, s.substring(eq + 1)); break;
                case "artist": put(ARTIST, s.substring(eq + 1)); break;
                case "album": put(ALBUM, s.substring(eq + 1)); break;
                case "genre": put(GENRE, s.substring(eq + 1)); break;
                case "date": case "year": put(YEAR, s.substring(eq + 1)); break;
                default:
            }
            i = a + len;
        }
    }
    private void ogg() {
        ByteArrayOutputStream all = new ByteArrayOutputStream();
        long i = 0;
        for (int at = 0; at < 2 && word(i, 4).equals("OggS") && all.size() < 1 << 20;) {
            int n = at(i + 26);
            long p = i + 27 + n;
            for (int k = 0; k < n && at < 2; k++) { int len = at(i + 27 + k); if (at == 1) for (int j = 0; j < len; j++) all.write(at(p + j)); p += len; if (len < 255) at++; }
            i = p;
        }
        Tags t = new Tags(ByteBuffer.wrap(all.toByteArray()));
        int skip = t.word(0, 8).equals("OpusTags") ? 8 : t.word(1, 6).equals("vorbis") ? 7 : 0;
        if (skip == 0) return;
        try { t.notes(skip, t.size); } finally { for (int k = 0; k < out.length; k++) put(k, t.out[k]); }
    }
    private void flac(long i) {
        for (i += 4; i + 4 < size;) {
            int kind = at(i), n = at(i + 1) << 16 | at(i + 2) << 8 | at(i + 3);
            if ((kind & 127) == 4) notes(i + 4, Math.min(size, i + 4 + n));
            if ((kind & 127) == 6 && pic == null) { long a = i + 8; a += 4 + big(a); a += 4 + big(a) + 16; pic = new long[] {a + 4, a + 4 + big(a)}; }       // tipo, formato, descrição, medidas e a imagem
            if ((kind & 128) != 0) return;
            i += 4 + n;
        }
    }
    private void mp4(long i, long end, String path, int deep) {
        if (deep > DEEP) return;
        while (i + 8 <= end) {
            String id = word(i + 4, 4);
            long n = big(i);
            int head = 8;
            if (n == 1) { n = big(i + 8) << 32 | big(i + 12); head = 16; }
            if (n == 0) n = end - i;
            if (n < head || i + n > end) return;
            long a = i + head, z = i + n;
            if (id.equals("moov") || id.equals("udta") || id.equals("ilst")) mp4(a, z, id, deep + 1);
            else if (id.equals("meta")) mp4(a + 4, z, id, deep + 1);
            else if (path.equals("ilst") && word(a + 4, 4).equals("data")) {
                int key = id.equals("\u00a9nam") ? TITLE : id.equals("\u00a9ART") ? ARTIST : id.equals("\u00a9alb") ? ALBUM : id.equals("\u00a9gen") ? GENRE : id.equals("\u00a9day") ? YEAR : -1;
                if (key >= 0) put(key, text(a + 16, Math.min(z, a + big(a)), UTF8));
                if (id.equals("covr") && pic == null) pic = new long[] {a + 16, a + big(a)};
                if (id.equals("gnre") && at(a + 17) > 0) put(GENRE, id3(at(a + 17) - 1));
            }
            i = z;
        }
    }

    /* ------------------------------------------------ em que aba */

    private static String plain(String s) { return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT); }
    static String fold(String s) { return plain(s).replaceAll("^the ", "").replaceAll("[^\\p{L}\\p{N}]", ""); }
    static String lead(String s) { String[] p = Pattern.compile("\\s*;\\s*|,?\\s+\\(?(?:feat|ft|featuring)\\b", Pattern.CASE_INSENSITIVE).split(s, -1); return trim(p[0]).isEmpty() ? trim(s) : trim(p[0]); }
    static String family(String s) { String p = plain(s); for (String[] f : FAMILY) if (Pattern.compile(f[0]).matcher(p).find()) return f[1]; return trim(s); }
    private static String name(Studio.Item x, String by) {
        String s = by.equals("artista") ? lead(x.artist) : by.equals("genero") ? family(x.genre == null ? "" : x.genre) : "";
        return trim(s.length() > 30 ? s.substring(0, 30) : s);
    }
    /** Aba de cada música: a da pessoa fica; as outras vão para a do artista ou do gênero, se ele tem duas ou mais. */
    static List<String> places(List<Studio.Item> songs, String by) {
        Map<String, Map<String, Integer>> all = new HashMap<>();
        for (Studio.Item x : songs) if (x.tab.equals(Studio.TAB)) {
            String n = name(x, by), k = fold(n);
            if (k.isEmpty()) continue;
            if (!all.containsKey(k)) all.put(k, new LinkedHashMap<>());
            Integer c = all.get(k).get(n);
            all.get(k).put(n, c == null ? 1 : c + 1);
        }
        List<String> out = new ArrayList<>();
        for (Studio.Item x : songs) {
            Map<String, Integer> names = x.tab.equals(Studio.TAB) ? all.get(fold(name(x, by))) : null;
            int sum = 0, most = 0;
            String best = x.tab;
            if (names != null) for (int c : names.values()) sum += c;
            if (sum >= 2) for (Map.Entry<String, Integer> e : names.entrySet()) if (e.getValue() > most) { most = e.getValue(); best = e.getKey(); }
            out.add(best);
        }
        return out;
    }
}
