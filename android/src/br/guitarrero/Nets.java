package br.guitarrero;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/** As redes que separam os instrumentos (web/assets/ouvido): uns 6 MB cada, baixadas uma vez só e guardadas depois de conferidas. */
final class Nets {
    static String[] sites = {"https://play-guitarrero.vercel.app/assets/ouvido/", "https://raw.githubusercontent.com/L1NDS0N/guitarrero/main/web/assets/ouvido/"};
    private Nets() { }

    /** A rede, do aparelho ou da internet. Quem lê até o fim deixa o arquivo guardado, se a soma bater. */
    static InputStream open(File dir, String name, long size, String sum) throws IOException {
        File have = new File(dir, name + "." + sum.substring(0, 12));
        if (have.length() == size) return new FileInputStream(have);
        dir.mkdirs();
        File[] old = dir.listFiles();                       // de uma versão anterior, ou pela metade
        if (old != null) for (File f : old) if (f.getName().startsWith(name + ".")) f.delete();
        IOException why = null;
        for (String s : sites) try {
            HttpURLConnection h = (HttpURLConnection) new URL(s + name + ".net").openConnection();
            h.setConnectTimeout(15000); h.setReadTimeout(30000);
            h.setRequestProperty("User-Agent", "rhythm-game/1.0");         // o padrão diria o modelo do aparelho
            if (h.getResponseCode() != 200) { h.disconnect(); throw new IOException("HTTP " + h.getResponseCode()); }
            return new Kept(h, have, size, sum);
        } catch (IOException e) { why = e; }
        throw why == null ? new IOException("sem endereço") : why;
    }

    private static final class Kept extends FilterInputStream {
        private final HttpURLConnection from;
        private final File to, part;
        private final long size;
        private final String sum;
        private final MessageDigest md;
        private FileOutputStream out;
        private long all;
        Kept(HttpURLConnection h, File to, long size, String sum) throws IOException {
            super(h.getInputStream());
            from = h; this.to = to; this.size = size; this.sum = sum; part = new File(to.getPath() + ".novo");
            try { md = MessageDigest.getInstance("SHA-256"); } catch (NoSuchAlgorithmException e) { throw new IOException(e); }
            try { out = new FileOutputStream(part); } catch (IOException e) { out = null; }          // sem espaço: serve só desta vez
        }
        @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }
        @Override public int read(byte[] b, int at, int len) throws IOException {
            int n = super.read(b, at, len);
            if (n > 0) {
                md.update(b, at, n);
                if ((all += n) > size) { drop(); throw new IOException("maior que o combinado"); }
                if (out != null) try { out.write(b, at, n); } catch (IOException e) { drop(); }
            }
            if (all == size && out != null) keep();
            return n;
        }
        private void keep() {
            try { out.close(); } catch (IOException e) { drop(); return; }
            out = null;
            StringBuilder s = new StringBuilder();
            for (byte x : md.digest()) s.append(String.format("%02x", x));
            if (!s.toString().equals(sum) || !part.renameTo(to)) part.delete();
        }
        private void drop() { if (out != null) try { out.close(); } catch (IOException e) { /* já perdido */ } out = null; part.delete(); }
        @Override public boolean markSupported() { return false; }
        @Override public void close() throws IOException { drop(); super.close(); from.disconnect(); }
    }
}
