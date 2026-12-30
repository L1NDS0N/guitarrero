package br.guitarrero;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.List;

/** Separação pela metade (#172): cada trecho pronto fica no aparelho, e a música cujo trabalho foi cortado continua dele. Só uma por vez; outra música, ou outra versão do jogo, apaga a anterior. */
final class Half {
    private static final long ROOM = 400_000_000L;          // só guarda com folga: uma música longa ocupa uns 150 MB até acabar
    private final File dir;
    private boolean on;

    Half(File cache) { dir = new File(cache, "meio"); }

    /** De quem são os trechos: o som, byte por byte, e tudo o que muda o resultado. */
    static String key(File sound, String rest) throws IOException {
        try (InputStream in = new BufferedInputStream(new FileInputStream(sound))) {
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0; ) d.update(b, 0, n);
            StringBuilder s = new StringBuilder();
            for (byte x : d.digest()) s.append(String.format("%02x", x));
            return s + "|" + rest;
        } catch (NoSuchAlgorithmException e) { throw new IOException(e); }
    }
    static List<File> files(File cache) {
        List<File> l = new ArrayList<>();
        File[] all = new File(cache, "meio").listFiles();
        if (all != null) for (File f : all) if (f.isFile() && f.getName().matches("de|\\d{1,4}(\\.novo)?")) l.add(f);
        return l;
    }

    /** Quantos trechos seguidos, do primeiro em diante, já estão prontos para este trabalho. */
    synchronized int open(String key) {
        int n = 0;
        try {
            File of = new File(dir, "de");
            if (of.isFile() && Library.text(new FileInputStream(of)).equals(key)) { while (piece(n).isFile()) n++; on = dir.getUsableSpace() > ROOM; }      // também sem trecho nenhum: fechou antes do primeiro
            else { wipe(); on = dir.mkdirs() && dir.getUsableSpace() > ROOM; if (on) write(of, key.getBytes(StandardCharsets.UTF_8)); }
        } catch (IOException e) { wipe(); n = 0; }
        return n;
    }
    File piece(int i) { return new File(dir, String.valueOf(i)); }
    /** Guarda um trecho. Não coube: larga tudo, e a música segue sem isto. */
    synchronized void put(int i, byte[] b) {
        if (!on || i < 0) return;
        File f = new File(dir, i + ".novo");
        try { write(f, b); if (!f.renameTo(piece(i))) throw new IOException("trocar"); } catch (IOException e) { wipe(); }
    }
    /** A música ficou pronta, ou os trechos não serviram. */
    synchronized void wipe() { on = false; for (File f : files(dir.getParentFile())) f.delete(); dir.delete(); }

    private static void write(File f, byte[] b) throws IOException { try (FileOutputStream o = new FileOutputStream(f)) { o.write(b); o.getFD().sync(); } }
}
