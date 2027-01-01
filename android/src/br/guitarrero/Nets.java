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

/** O que é grande demais para o APK, baixado uma vez só e guardado depois de conferido: as redes que separam os instrumentos (web/assets/ouvido), o leitor de mãos (web/assets/mao), os relevos da Oficina e a folha da Feira. */
final class Nets {
    static String[] sites = {"https://play-guitarrero.vercel.app/assets/", "https://raw.githubusercontent.com/L1NDS0N/guitarrero/main/web/assets/"};
    private static final java.util.Set<String> wrong = java.util.Collections.synchronizedSet(new java.util.HashSet<String>());      // soma e endereço que serviram outra versão do arquivo
    private Nets() { }
    /** Todos os endereços já serviram outra coisa: perguntar de novo agora só faz esperar. É o caso da Wi-Fi que responde com a página de login dela. */
    private static boolean spent(String sum, String path) { for (String s : sites) if (!wrong.contains(sum + s + path)) return false; return true; }
    private static String path(String what) { return what.indexOf('.') < 0 ? "ouvido/" + what + ".net" : what; }
    /** O site e a main andam: quem ficou com um aplicativo de antes ainda acha tudo no commit em que ele foi feito. */
    static void pin(String commit) {
        if (!commit.matches("[0-9a-f]{40}")) return;
        String[] s = java.util.Arrays.copyOf(sites, sites.length + 1);
        s[sites.length] = "https://raw.githubusercontent.com/L1NDS0N/guitarrero/" + commit + "/web/assets/";
        sites = s;
    }

    /** O nome no aparelho, sem a pasta e sem a soma que o desenho da história traz: rua-e37ac21c.webp fica como rua.webp, e o de antes é apagado em open. */
    private static String name(String what) { return what.substring(what.lastIndexOf('/') + 1).replaceFirst("-[0-9a-f]{8}\\.", "."); }
    private static File at(File dir, String what, String sum) { return new File(dir, name(what) + "." + sum.substring(0, 12)); }
    /** Já está no aparelho: open não vai à internet. */
    static boolean kept(File dir, String what, long size, String sum) { return at(dir, what, sum).length() == size; }
    /** O recado para a página, que só assim sabe se é download: X-Guardado, 1 ou 0. */
    static java.util.Map<String, String> note(boolean kept) { return java.util.Collections.singletonMap("X-Guardado", kept ? "1" : "0"); }

    /** O arquivo, do aparelho ou da internet: "voz" é ouvido/voz.net; com ponto, o nome é o próprio endereço. Quem lê até o fim o deixa guardado; se a soma não bate, a leitura falha. */
    static InputStream open(File dir, String what, long size, String sum) throws IOException {
        String path = path(what), name = name(what);
        File have = at(dir, what, sum);
        if (kept(dir, what, size, sum)) return new FileInputStream(have);
        dir.mkdirs();
        File[] old = dir.listFiles();                       // de uma versão anterior, ou pela metade
        if (old != null) for (File f : old) if (f.getName().startsWith(name + ".")) f.delete();
        if (spent(sum, path)) forget(sum);       // a leitura de antes esgotou os endereços; esta é outra vez
        IOException why = null;
        boolean worth = true;                               // nesta volta, algum erro pode passar sozinho?
        for (int i = 0; i < 3 * sites.length; i++) try {     // três voltas: site ocupado (503) costuma voltar logo
            if (i % sites.length == 0) { if (!worth) break; worth = false; if (i > 0) Thread.sleep(1000L * i / sites.length); }
            String url = sites[i % sites.length] + path;
            if (wrong.contains(sum + url)) { if (why == null) why = new Other(); continue; }
            HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
            h.setConnectTimeout(15000); h.setReadTimeout(30000);
            h.setRequestProperty("User-Agent", "rhythm-game/1.0");         // o padrão diria o modelo do aparelho
            if (h.getResponseCode() != 200) { h.disconnect(); throw new IOException("HTTP " + h.getResponseCode()); }
            if (h.getContentLength() >= 0 && h.getContentLength() != size) { h.disconnect(); wrong.add(sum + url); throw new Other(); }
            return new Kept(h, have, size, sum, url);
        } catch (IOException e) { why = e; worth |= !firm(e); if (spent(sum, path)) break; } catch (InterruptedException e) { break; }
        forget(sum);             // nenhum serviu: da próxima vez, pergunta a todos de novo
        throw why == null ? new IOException("sem endereço") : why;
    }

    /** O arquivo inteiro. Endereço com outra versão, do mesmo tamanho, só se descobre no fim: aí vale o seguinte. */
    static byte[] all(File dir, String what, int size, String sum) throws IOException {
        while (true) {
            InputStream from = open(dir, what, size, sum);      // fora do try: se nem abre, já perguntou a todos
            try (InputStream in = from) {
                byte[] b = new byte[size];
                for (int at = 0, n; at < size; at += n) if ((n = in.read(b, at, size - at)) < 0) throw new IOException("veio pela metade");
                return b;
            } catch (Other e) { if (spent(sum, path(what))) throw e; }
        }
    }
    /** Insistir não muda: outra versão do arquivo, ou certificado que não é o do site. É o caso da Wi-Fi com página de login, que atende o https com o certificado dela. */
    private static boolean firm(Throwable e) {
        for (int i = 0; e != null && i < 8; i++, e = e.getCause())
            if (e instanceof Other || e instanceof java.security.cert.CertificateException || e instanceof javax.net.ssl.SSLPeerUnverifiedException) return true;
        return false;
    }
    /** O endereço tem outra versão do arquivo. */
    private static final class Other extends IOException { Other() { super("a soma não bate"); } }

    private static final class Kept extends FilterInputStream {
        private final HttpURLConnection from;
        private final File to, part;
        private final long size;
        private final String sum, url;
        private final MessageDigest md;
        private FileOutputStream out;
        private long all;
        Kept(HttpURLConnection h, File to, long size, String sum, String url) throws IOException {
            super(h.getInputStream());
            from = h; this.to = to; this.size = size; this.sum = sum; this.url = url; part = new File(to.getPath() + ".novo");
            try { md = MessageDigest.getInstance("SHA-256"); } catch (NoSuchAlgorithmException e) { throw new IOException(e); }
            try { out = new FileOutputStream(part); } catch (IOException e) { out = null; }          // sem espaço: serve só desta vez
        }
        @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }
        @Override public int read(byte[] b, int at, int len) throws IOException {
            int n = super.read(b, at, len);
            if (n < 0 && all < size) { drop(); throw new IOException("veio pela metade"); }
            if (n > 0) {
                md.update(b, at, n);
                if ((all += n) > size) { drop(); throw new IOException("maior que o combinado"); }
                if (out != null) try { out.write(b, at, n); } catch (IOException e) { drop(); }
            }
            if (n > 0 && all == size) check();
            return n;
        }
        private void check() throws IOException {
            StringBuilder s = new StringBuilder();
            for (byte x : md.digest()) s.append(String.format("%02x", x));
            if (!s.toString().equals(sum)) { drop(); wrong.add(sum + url); throw new Other(); }
            if (out != null) try { out.close(); if (!part.renameTo(to)) part.delete(); } catch (IOException e) { drop(); }
            out = null;
        }
        private void drop() { if (out != null) try { out.close(); } catch (IOException e) { /* já perdido */ } out = null; part.delete(); }
        @Override public boolean markSupported() { return false; }
        @Override public void close() throws IOException { drop(); super.close(); from.disconnect(); }
    }
    /** Sem removeIf: o jogo compila com a API 23. */
    private static void forget(String sum) { synchronized (wrong) { for (java.util.Iterator<String> i = wrong.iterator(); i.hasNext(); ) if (i.next().startsWith(sum)) i.remove(); } }
}
