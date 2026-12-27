package br.guitarrero;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/** Versão nova: procura nas publicações do projeto, baixa e confere. Quem instala é o Android (MainActivity). */
final class Update {
    static String api = "https://api.github.com/repos/L1NDS0N/guitarrero/releases/latest", from = "https://github.com/L1NDS0N/guitarrero/releases/download/";
    static final int MAX = 60 << 20;

    static volatile String said;                            // resposta do Android (Installed); null: nada de novo
    final String here;                                      // versão instalada
    volatile String version = "", status = "";              // version: a nova, ou vazio
    volatile List<String> news = new ArrayList<>();
    volatile float progress;
    volatile boolean busy, stop;                            // stop: a pessoa desistiu do que está baixando
    private String url, sum;

    Update(String here) { this.here = here; }

    /** {1, 2, 3} de "v1.2.3" ou "1.2.3-4-gabc"; null: compilada fora de uma versão. */
    static int[] parse(String v) {
        Matcher m = Pattern.compile("^v?(\\d{1,4})\\.(\\d{1,4})\\.(\\d{1,4})(?:-.*)?$").matcher(v);
        return m.matches() ? new int[] {Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3))} : null;
    }
    static boolean newer(String there, String here) {
        int[] a = parse(there), b = parse(here);
        if (a == null || b == null) return false;
        for (int i = 0; i < 3; i++) if (a[i] != b[i]) return a[i] > b[i];
        return false;
    }
    /** As novidades sem prefixo de commit, autor, endereço nem número de issue. */
    static List<String> tidy(String body) {
        List<String> l = new ArrayList<>();
        for (String s : body.split("\r?\n")) {
            if (!s.startsWith("* ") || s.contains("made their first contribution")) continue;
            s = s.substring(2).replaceFirst(" by @\\S+ in https://\\S+$", "").replaceFirst("^[a-z]+(\\([^)]*\\))?!?: *", "").replaceAll(" *\\(#[^)]*\\)", "").trim();
            if (!s.isEmpty()) l.add(s.substring(0, 1).toUpperCase(java.util.Locale.ROOT) + s.substring(1));
        }
        return l;
    }

    private static HttpURLConnection open(String u) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection();
        if (h instanceof javax.net.ssl.HttpsURLConnection) ((javax.net.ssl.HttpsURLConnection) h).setSSLSocketFactory(Net.ssl());
        h.setConnectTimeout(10000);
        h.setReadTimeout(20000);
        h.setRequestProperty("User-Agent", "rhythm-game-update/1.0");      // o padrão diria o modelo do aparelho
        if (h.getResponseCode() != 200) { int c = h.getResponseCode(); h.disconnect(); throw new IOException("HTTP " + c); }
        return h;
    }

    /** Procura. Com asked, a pessoa pediu: conta também quando não há nada ou não deu certo. */
    void check(boolean asked) {
        synchronized (this) { if (busy) return; busy = true; }
        if (asked) status = "Procurando...";
        try {
            HttpURLConnection h = open(api);
            JSONObject o;
            try { o = new JSONObject(Library.text(h.getInputStream())); } finally { h.disconnect(); }
            String tag = o.getString("tag_name");
            if (!newer(tag, here)) { status = !asked ? "" : parse(here) == null ? "Esta é uma versão de teste." : "Você já tem a versão mais nova."; return; }
            JSONArray files = o.getJSONArray("assets");
            for (int i = 0; i < files.length(); i++) {
                JSONObject f = files.getJSONObject(i);
                String u = f.getString("browser_download_url"), d = f.optString("digest");
                if (!u.startsWith(from) || !u.endsWith(".apk") || !d.matches("sha256:[0-9a-f]{64}")) continue;
                url = u; sum = d.substring(7);
                news = tidy(o.optString("body"));
                status = "";
                version = tag.replaceFirst("^v", "");
                return;
            }
            if (asked) status = "A versão nova ainda está sendo publicada.";
        } catch (Exception e) { status = asked ? "Não deu para procurar. Veja a internet." : ""; }
        finally { busy = false; }
    }

    /** Baixa para to e confere a soma publicada; false: não serve, e o arquivo já foi apagado. */
    boolean download(File to) {
        synchronized (this) { if (busy || version.isEmpty()) return false; busy = true; }
        progress = 0; stop = false;
        status = "Baixando...";
        boolean good = false;
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            HttpURLConnection h = open(url);
            try (InputStream in = h.getInputStream(); FileOutputStream f = new FileOutputStream(to)) {
                byte[] b = new byte[65536];
                long all = 0, len = Math.max(1, h.getContentLength());
                for (int n; (n = in.read(b)) > 0; ) {
                    if (stop) throw new IOException("parado");
                    if ((all += n) > MAX) throw new IOException("grande demais");
                    f.write(b, 0, n);
                    md.update(b, 0, n);
                    progress = Math.min(1, all / (float) len);
                }
            } finally { h.disconnect(); }
            StringBuilder s = new StringBuilder();
            for (byte x : md.digest()) s.append(String.format("%02x", x));
            good = s.toString().equals(sum);
            if (!good) to.delete();                         // antes do recado: quem o lê já não acha o arquivo
            status = good ? "Conferido. O Android vai instalar." : "O arquivo chegou com defeito. Tente de novo.";
        } catch (IOException | NoSuchAlgorithmException | RuntimeException e) { status = stop ? "Parado." : "A internet caiu no meio. Tente de novo."; }
        finally { if (!good) to.delete(); busy = false; }
        return good;
    }
}
