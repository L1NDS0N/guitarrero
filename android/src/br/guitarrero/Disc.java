package br.guitarrero;

import java.io.ByteArrayOutputStream;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;

/** Formatos do disco de PS1: setores, ISO 9660, notas, letra, lista de músicas e .cue. É web/js/disc.js, byte a byte (conferido em tests/disc_android.mjs). */
final class Disc {
    static final int LEAD = 3000, TAIL = 1000, SECTOR = 2352, MAX_SONGS = 98, CDR_MS = 74 * 60000, MAX_MS = 98 * 60000, GAP = 150;       // LEAD: LEADIN_MS em tools/common.py
    private static final int MAX_CHART = 384 * 1024, MAX_VERSES = 146, DUMMY = 300;

    static final class Entry {
        final String name; final byte[] data; int lba;
        Entry(String name, byte[] data) { this.name = name; this.data = data; }
    }
    /** Uma música pronta para o disco; track, em setores, só se sabe depois de gravar o som. */
    static final class Song {
        String title, artist, tab;
        byte[] chart, lyrics;
        int[] counts;
        boolean bass;                                       // a segunda pessoa tem notas próprias
        int last;                                           // fim da última nota, já no tempo do disco
        long track, length;
    }

    static void put16(byte[] o, int at, int v) { o[at] = (byte) v; o[at + 1] = (byte) (v >> 8); }
    static void put32(byte[] o, int at, long v) { put16(o, at, (int) v); put16(o, at + 2, (int) (v >> 16)); }
    private static void big32(byte[] o, int at, long v) { for (int i = 0; i < 4; i++) o[at + i] = (byte) (v >> 24 - i * 8); }

    /* ---------------------------------------------- setores (Mode 2 Form 1) */

    private static final int[] EDC = new int[256], F = new int[256], B = new int[256];
    static {
        for (int i = 0; i < 256; i++) {
            int e = i, j = i << 1 ^ ((i & 0x80) != 0 ? 0x11d : 0);
            for (int k = 0; k < 8; k++) e = e >>> 1 ^ ((e & 1) != 0 ? 0xd8018001 : 0);
            EDC[i] = e; F[i] = j; B[i ^ j] = i;
        }
    }
    private static void ecc(byte[] s, int at, int major, int minor, int mult, int inc, int to) {
        int size = major * minor;
        for (int m = 0; m < major; m++) {
            int i = (m >> 1) * mult + (m & 1), a = 0, b = 0;
            for (int n = 0; n < minor; n++) {
                int v = i < 4 ? 0 : s[at + 12 + i] & 255;   // no Mode 2 o endereço do setor não entra na conta
                if ((i += inc) >= size) i -= size;
                a = F[a ^ v]; b ^= v;
            }
            a = B[F[a] ^ b];
            s[at + to + m] = (byte) a; s[at + to + m + major] = (byte) (a ^ b);
        }
    }
    private static byte bcd(int n) { return (byte) (n / 10 << 4 | n % 10); }
    /** Escreve em img o setor lba, com até 2048 bytes de data a partir de from. sub: 8 dados, 9 fim de registro, 0x89 fim do arquivo, 0 enchimento, 0x20 Form 2 (sem correção). */
    static void sector(byte[] img, int lba, byte[] data, int from, int sub) {
        int s = lba * SECTOR, t = lba + 150, end = (sub & 0x20) != 0 ? 2348 : 2072, e = 0;
        for (int i = 1; i < 11; i++) img[s + i] = -1;
        img[s + 12] = bcd(t / 4500); img[s + 13] = bcd(t / 75 % 60); img[s + 14] = bcd(t % 75);
        img[s + 15] = 2; img[s + 18] = img[s + 22] = (byte) sub;
        if (data != null) System.arraycopy(data, from, img, s + 24, Math.min(2048, data.length - from));
        for (int i = 16; i < end; i++) e = e >>> 8 ^ EDC[(e ^ img[s + i]) & 255];
        put32(img, s + end, e);
        if ((sub & 0x20) != 0) return;
        ecc(img, s, 86, 24, 2, 86, 2076);
        ecc(img, s, 52, 43, 86, 88, 2248);
    }

    /* ---------------------------------------------- sistema de arquivos (ISO 9660) */

    private static void ascii(byte[] o, int at, String s, int n, int pad) { for (int i = 0; i < n; i++) o[at + i] = (byte) (i < s.length() ? s.charAt(i) : pad); }
    private static byte[] ascii(String s) { byte[] o = new byte[s.length()]; ascii(o, 0, s, o.length, 0); return o; }
    private static void both(byte[] o, int at, long v) { put32(o, at, v); big32(o, at + 4, v); }
    private static void both16(byte[] o, int at, int v) { put16(o, at, v); o[at + 2] = (byte) (v >> 8); o[at + 3] = (byte) v; }
    private static int sectors(int n) { return (n + 2047) / 2048; }
    private static int room(Entry f) { return Math.max(1, sectors(f.data.length)); }

    private static byte[] record(String id, int lba, int size, boolean dir) {
        int n = id.length(), at = 33 + n + ((n & 1) != 0 ? 0 : 1);
        byte[] o = new byte[at + 14], date = {126, 1, 1, 0, 0, 0, 0, (byte) (dir ? 2 : 0)}, xa = {0, 0, 0, 0, (byte) (dir ? 0x8d : 0x0d), 0x55, 0x58, 0x41};      // atributos XA, que o PS1 espera
        o[0] = (byte) o.length;
        both(o, 2, lba); both(o, 10, size);
        System.arraycopy(date, 0, o, 18, 8);
        o[28] = 1; o[31] = 1; o[32] = (byte) n;
        ascii(o, 33, id, n, 0);
        System.arraycopy(xa, 0, o, at, 8);
        return o;
    }
    private static byte[] directory(List<byte[]> rows) {    // um registro não atravessa dois setores
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        for (byte[] r : rows) { if (o.size() % 2048 + r.length > 2048) fill(o); o.write(r, 0, r.length); }
        fill(o);
        return o.toByteArray();
    }
    private static void fill(ByteArrayOutputStream o) { while (o.size() % 2048 != 0) o.write(0); }
    private static List<Entry> sorted(List<Entry> l) { List<Entry> s = new ArrayList<>(l); Collections.sort(s, (a, b) -> a.name.compareTo(b.name)); return s; }
    private static byte[] chartRows(List<Entry> charts, int dir, int size) {
        List<byte[]> rows = new ArrayList<>();
        rows.add(record("\0", dir, size, true)); rows.add(record("\1", 22, 2048, true));
        for (Entry f : sorted(charts)) rows.add(record(f.name + ";1", f.lba, f.data.length, false));
        return directory(rows);
    }
    private static byte[] table(int dir, boolean big) {
        byte[] o = new byte[2048];
        o[0] = 1; o[10] = 6;
        if (big) { big32(o, 2, 22); o[7] = 1; big32(o, 12, dir); o[17] = 1; } else { put32(o, 2, 22); o[6] = 1; put32(o, 12, dir); o[16] = 1; }
        ascii(o, 18, "CHARTS", 6, 0);
        return o;
    }

    private static int place(List<Entry> all, int from) { for (Entry f : all) { f.lba = from; from += room(f); } return from; }
    /** Trilha de dados: files na raiz e charts em CHARTS; tracks, os setores de todas as faixas com os intervalos. Sem o intervalo antes do som. */
    private static byte[] dataTrack(List<Entry> files, List<Entry> charts, long tracks) {
        List<Entry> all = new ArrayList<>(files);
        all.addAll(charts);
        int dir = 23, dirSize = chartRows(charts, 0, 0).length, lba = place(all, dir + dirSize / 2048), size = lba + DUMMY;
        byte[] img = new byte[size * SECTOR], pvd = new byte[2048], end = new byte[2048];

        pvd[0] = 1; ascii(pvd, 1, "CD001", 5, 0); pvd[6] = 1;
        ascii(pvd, 8, "PLAYSTATION", 32, 32); ascii(pvd, 40, "GUITARRERO", 32, 32);
        both(pvd, 80, size + tracks);
        both16(pvd, 120, 1); both16(pvd, 124, 1); both16(pvd, 128, 2048);
        both(pvd, 132, 24);
        put32(pvd, 140, 18); put32(pvd, 144, 19); big32(pvd, 148, 20); big32(pvd, 152, 21);
        System.arraycopy(record("\0", 22, 2048, true), 0, pvd, 156, 34); pvd[156] = 34;
        String[] who = {"GUITARRERO", "QUINTAL", "GUITARRERO WEB", "PLAYSTATION"};       // o mesmo nome da web: os dois discos são iguais
        for (int i = 0; i < 4; i++) ascii(pvd, 190 + i * 128, who[i], 128, 32);
        ascii(pvd, 702, "", 111, 32);
        for (int i = 0; i < 4; i++) ascii(pvd, 813 + i * 17, "", 16, '0');
        pvd[881] = 1;
        ascii(pvd, 1024, "CD-XA001", 8, 0);

        for (int i = 0; i < 16; i++) sector(img, i, null, 0, 0x20);
        sector(img, 16, pvd, 0, 9);
        end[0] = -1; ascii(end, 1, "CD001", 5, 0); end[6] = 1;
        sector(img, 17, end, 0, 0x89);
        for (int i = 0; i < 4; i++) sector(img, 18 + i, table(dir, i > 1), 0, 0x89);
        List<byte[]> root = new ArrayList<>();
        root.add(record("\0", 22, 2048, true)); root.add(record("\1", 22, 2048, true));
        List<Entry> up = new ArrayList<>(files);
        up.add(new Entry("CHARTS", null));
        for (Entry f : sorted(up)) root.add(f.data != null ? record(f.name + ";1", f.lba, f.data.length, false) : record("CHARTS", dir, dirSize, true));
        put(img, 22, directory(root));
        put(img, dir, chartRows(charts, dir, dirSize));
        for (Entry f : all) put(img, f.lba, f.data);
        for (int i = lba; i < size; i++) sector(img, i, null, 0, 0);
        return img;
    }
    private static void put(byte[] img, int at, byte[] data) { int n = Math.max(1, sectors(data.length)); for (int i = 0; i < n; i++) sector(img, at + i, data, i * 2048, i == n - 1 ? 0x89 : 8); }

    /* ---------------------------------------------- arquivos do jogo */

    private static final String ODD = "‘’“”–—…łŁßÆæØø", SPACE = "[ \\t\\n\\x0B\\f\\r\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff]+";      // SPACE: o \s do JavaScript
    private static final String[] EXTRA = {"'", "'", "\"", "\"", "-", "-", "...", "l", "L", "ss", "AE", "ae", "O", "o"};
    private static String swap(String s, int n) {           // só as n primeiras de ODD
        StringBuilder o = new StringBuilder();
        for (char c : s.toCharArray()) { int k = ODD.indexOf(c); if (k >= 0 && k < n) o.append(EXTRA[k]); else o.append(c); }
        return o.toString();
    }
    private static String plain(String s) { return Normalizer.normalize(swap(s, ODD.length()), Normalizer.Form.NFKD).replaceAll(SPACE, " ").replaceAll("[^\\x20-\\x7e]", "").replaceAll(" +", " ").trim(); }
    /** Texto do menu: Latin-1, com zero no fim, em n bytes. */
    private static void latin(byte[] o, int at, String s, int n) {
        s = swap(Normalizer.normalize(s, Normalizer.Form.NFC), 9);
        for (int i = 0, k = 0; i < s.length() && k < n - 1; k++) {
            int v = s.codePointAt(i);
            i += Character.charCount(v);
            o[at + k] = (byte) (v < 256 && (v > 31 && v < 127 || v > 159) ? v : 63);
        }
    }
    static String fileName(String s) {
        s = Normalizer.normalize(s, Normalizer.Form.NFKD).replaceAll("[^A-Za-z0-9_ ]", "").trim().replaceAll(" +", "_");
        return s.isEmpty() ? "Meu_Disco" : s.substring(0, Math.min(40, s.length()));
    }

    /** Notas e letra do jogo -> .CHT e .LYR. shift: quanto o silêncio da largada do PS1 é maior que o das notas. */
    static Song song(String title, String artist, String tab, Library.Chart ch, List<Lyrics.Line> verses, int shift) throws JSONException, Transcriber.Refused {
        Song s = new Song();
        s.title = title; s.artist = artist; s.tab = tab;
        s.counts = new int[5];
        JSONArray lead = ch.all.get("guitarra"), low = ch.all.get("baixo");
        int size = 112 + ch.beats.length * 4 + ch.solos.length * 8, more = 0;
        for (int i = 0; i < 5; i++) size += 8 * (s.counts[i] = lead.getJSONArray(Math.min(i, 3)).length());
        for (int i = 0; low != null && i < 5; i++) { int n = low.getJSONArray(Math.min(i, 3)).length(); if (n == 0) { low = null; more = 0; } more += 8 * n; }
        if (size + more > MAX_CHART) { low = null; more = 0; }      // a primeira pessoa vem antes
        s.bass = low != null;
        size += more;
        if (size > MAX_CHART) throw new Transcriber.Refused(title + " tem notas demais para o PS1.");
        byte[] o = new byte[size];
        int at = 112, slot = 12;
        int[] starts = new int[5];
        ascii(o, 0, "PSXC", 4, 0); put16(o, 4, 3);
        for (int i = 0; i < 5; i++, slot += 8) { starts[i] = at; at = notes(o, slot, at, lead, i, shift, s); }
        put32(o, slot, at); put32(o, slot + 4, ch.beats.length); slot += 8;
        for (int i = 0; i < ch.beats.length; i++, at += 4) put32(o, at, Math.max(0, ch.beats[i] + shift) | (ch.bar[i] ? 0x80000000 : 0));
        put32(o, slot, at); put32(o, slot + 4, ch.solos.length); slot += 8;
        for (int[] x : ch.solos) { put32(o, at, Math.max(0, x[0] + shift)); put32(o, at + 4, Math.max(0, x[1] + shift)); at += 8; }
        for (int i = 0; i < 5; i++, slot += 8) {
            if (low != null) { at = notes(o, slot, at, low, i, shift, s); continue; }
            put32(o, slot, starts[i]); put32(o, slot + 4, s.counts[i]);       // sem baixo próprio: a segunda pessoa toca a guitarra
        }
        if (low != null) put32(o, 108, 1);
        s.chart = o;

        List<Lyrics.Line> rows = new ArrayList<>();
        for (Lyrics.Line l : verses) rows.add(new Lyrics.Line(l.start + shift, l.end + shift, plain(l.text)));
        rows = Lyrics.cut(rows);
        int n = Math.min(MAX_VERSES, rows.size());
        o = new byte[2 + n * 56];
        put16(o, 0, n);
        for (int i = 0; i < n; i++) { Lyrics.Line l = rows.get(i); put32(o, 2 + i * 56, l.start); put32(o, 6 + i * 56, l.end); ascii(o, 10 + i * 56, l.text, 48, 0); }
        s.lyrics = o;
        return s;
    }

    /** Um jogo de notas: as quatro dificuldades com cinco cores, e o Expert com seis. Devolve onde acabou. */
    private static int notes(byte[] o, int slot, int at, JSONArray all, int i, int shift, Song s) throws JSONException {
        JSONArray l = all.getJSONArray(Math.min(i, 3));
        put32(o, slot, at); put32(o, slot + 4, l.length());
        for (int k = 0; k < l.length(); k++, at += 8) {
            JSONArray n = l.getJSONArray(k);
            put32(o, at, Math.max(0, n.getInt(0) + shift)); put16(o, at + 4, Math.min(65535, n.getInt(1))); o[at + 6] = (byte) n.getInt(i == 4 ? 6 : 5); o[at + 7] = (byte) n.getInt(2);
            if (k == l.length() - 1) s.last = Math.max(s.last, n.getInt(0) + n.getInt(1) + shift);
        }
        return at;
    }

    /** As seis primeiras abas viram abas do menu. */
    private static byte[] listFile(List<Song> songs, String title) {
        List<String> tabs = new ArrayList<>();
        for (Song s : songs) if (!s.tab.isEmpty() && !tabs.contains(s.tab) && tabs.size() < 6) tabs.add(s.tab);
        byte[] o = new byte[240 + songs.size() * 96];
        ascii(o, 0, "GSNG", 4, 0); put32(o, 4, songs.size()); o[8] = (byte) tabs.size();
        latin(o, 16, title, 32);
        for (int i = 0; i < tabs.size(); i++) latin(o, 48 + i * 32, tabs.get(i), 32);
        for (int i = 0, at = 240; i < songs.size(); i++, at += 96) {
            Song s = songs.get(i);
            latin(o, at, s.title, 40); latin(o, at + 40, s.artist, 32);
            o[at + 72] = (byte) (i + 2);
            put16(o, at + 74, s.bass ? 1 : 0);
            put32(o, at + 76, s.length);
            for (int k = 0; k < 5; k++) { if (s.counts[k] > 0) o[at + 73] |= 1 << k; put16(o, at + 80 + k * 2, s.counts[k]); }
            o[at + 90] = (byte) tabs.indexOf(s.tab);
        }
        return o;
    }

    /** O que o molde traz. Formato: u32 quantos; cada um com nome[16] e u32 tamanho; depois os bytes. */
    static Map<String, byte[]> unpack(byte[] b) {
        java.nio.ByteBuffer d = java.nio.ByteBuffer.wrap(b).order(java.nio.ByteOrder.LITTLE_ENDIAN);
        Map<String, byte[]> out = new HashMap<>();
        for (int i = 0, n = d.getInt(0), at = 4 + n * 20; i < n; i++) {
            StringBuilder name = new StringBuilder();
            for (int k = 4 + i * 20; k < 20 + i * 20 && b[k] != 0; k++) name.append((char) b[k]);
            int size = d.getInt(20 + i * 20);
            out.put(name.toString(), java.util.Arrays.copyOfRange(b, at, at + size));
            at += size;
        }
        return out;
    }

    private static String two(long n) { return (n < 10 ? "0" : "") + n; }
    private static List<Entry> root(Map<String, byte[]> pak, byte[] list) {
        List<Entry> l = new ArrayList<>();
        l.add(new Entry("SYSTEM.CNF", ascii("BOOT=cdrom:\\GUITAR.EXE;1\r\nTCB=4\r\nEVENT=10\r\nSTACK=801FFFF0\r\n")));
        l.add(new Entry("GUITAR.EXE", pak.get("GUITAR.EXE"))); l.add(new Entry("SONGS.BIN", list));
        l.add(new Entry("TEX.PAK", pak.get("TEX.PAK"))); l.add(new Entry("SFX.PAK", pak.get("SFX.PAK")));
        return l;
    }
    private static List<Entry> charts(List<Song> songs) {
        List<Entry> l = new ArrayList<>();
        for (int i = 0; i < songs.size(); i++) { l.add(new Entry("SONG" + two(i) + ".CHT", songs.get(i).chart)); l.add(new Entry("SONG" + two(i) + ".LYR", songs.get(i).lyrics)); }
        return l;
    }
    /** Setores da trilha de dados, antes de saber quanto dura o som: o tamanho dela não depende disso. */
    static int dataSectors(Map<String, byte[]> pak, List<Song> songs) {
        List<Entry> charts = charts(songs), all = root(pak, listFile(songs, ""));
        all.addAll(charts);
        return place(all, 23 + chartRows(charts, 0, 0).length / 2048) + DUMMY;
    }
    /** A trilha de dados inteira, com track já preenchido em cada música. */
    static byte[] gameFiles(Map<String, byte[]> pak, List<Song> songs, String title) {
        long tracks = 0;
        for (Song s : songs) {
            long audio = s.track * SECTOR / 4 * 1000 / 44100;
            put32(s.chart, 8, s.length = Math.min(audio, Math.max(s.last + 2500, audio - 1500)));
            tracks += GAP + s.track;
        }
        return dataTrack(root(pak, listFile(songs, title)), charts(songs), tracks);
    }

    private static String clock(long s) { return two(s / 4500) + ":" + two(s / 75 % 60) + ":" + two(s % 75); }
    static String cueSheet(String name, long data, List<Song> songs) {
        StringBuilder o = new StringBuilder("FILE \"" + name + ".bin\" BINARY\n  TRACK 01 MODE2/2352\n    INDEX 01 00:00:00\n");
        for (int i = 0; i < songs.size(); i++) {
            o.append("  TRACK ").append(two(i + 2)).append(" AUDIO\n    INDEX 00 ").append(clock(data)).append("\n    INDEX 01 ").append(clock(data + GAP)).append('\n');
            data += GAP + songs.get(i).track;
        }
        return o.toString();
    }
}
