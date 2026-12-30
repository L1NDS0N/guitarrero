package br.guitarrero;

import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.net.Uri;
import android.util.Log;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Separa os instrumentos num WebView de um ponto, com os mesmos arquivos da web (band.js). Do Android 8 em diante: lá, se faltar memória, cai só a página. */
@TargetApi(26)
final class WebEar {
    private static final String HOME = "https://appassets.androidplatform.net/", TAG = "Guitarrero";
    private final Activity act;
    private final ViewGroup in;
    private final File sound, nets;
    private final List<String> want, by;
    private final JSONObject was;
    private final Studio.Kept kept;
    private final Studio.Says says;
    private final Desk desk;
    private final CountDownLatch end = new CountDownLatch(1);
    private volatile String out, code = "parou";              // por que não deu, até a página dizer outra coisa: ela pode cair sem dizer nada
    private volatile long moved = System.nanoTime();        // quando a separação andou pela última vez
    private volatile double far = -1;
    private final int crew;                                 // trabalhadores; 0: a página escolhe
    private volatile boolean stopped;
    private final Map<String, String> stems = new java.util.concurrent.ConcurrentHashMap<>();
    private int tenth = -1;                                 // o andamento vai para o registro de 10 em 10%
    private final Half half;                                // os trechos já separados, para continuar se o jogo fechar
    private WebView web;                                    // só na thread da tela

    /** O resto do aplicativo: se há alguém na esteira agora, e onde guardar o tempo que levou. */
    interface Desk { boolean playing(); void took(String text); }

    private WebEar(Activity act, ViewGroup in, File sound, File nets, List<String> want, JSONObject was, Studio.Kept kept, List<String> by, Studio.Says says, Desk desk, int crew) { this.crew = crew; this.was = was; this.by = by; this.kept = kept; this.desk = desk; this.act = act; this.in = in; this.sound = sound; this.nets = nets; this.want = want; this.says = says; half = new Half(act.getCacheDir()); }

    /** O WebView se atualiza pela loja, à parte do Android: num aparelho sem ela, o do Android 9 é de 2018 e nem abre a página, que ficaria muda. */
    static boolean old(WebView w) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("Chrome/(\\d+)").matcher(String.valueOf(w.getSettings().getUserAgentString()));
        return m.find() && Integer.parseInt(m.group(1)) < 91;
    }
    static boolean able(Activity a) {
        ActivityManager.MemoryInfo m = new ActivityManager.MemoryInfo();
        ((ActivityManager) a.getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(m);
        return m.totalMem > 1_700_000_000L;                 // vendido como 2 GB ou mais
    }

    /** Uma faixa separada, ou Band.why, por que não deu. Se a página cai ou para, tenta mais uma vez, com um trabalhador só, do trecho em que parou. Chame fora da thread da tela. */
    static Studio.Band hear(Activity act, ViewGroup in, File sound, File nets, List<String> want, JSONObject was, Studio.Kept kept, List<String> by, Studio.Says says, Desk desk) throws Transcriber.Refused, IOException {
        Studio.Band b = once(act, in, sound, nets, want, was, kept, by, says, desk, 0);
        if (!"parou".equals(b.why)) return b;
        Log.i(TAG, "OUVIDO de novo, com um trabalhador");
        return once(act, in, sound, nets, want, was, kept, by, says, desk, 1);
    }
    private static final long STILL = TimeUnit.MINUTES.toNanos(20);       // parada, e não longa: música grande com o jogo fora da tela passa disso, andando
    private static Studio.Band once(Activity act, ViewGroup in, File sound, File nets, List<String> want, JSONObject was, Studio.Kept kept, List<String> by, Studio.Says says, Desk desk, int crew) throws Transcriber.Refused, IOException {
        WebEar e = new WebEar(act, in, sound, nets, want, was, kept, by, says, desk, crew);
        act.runOnUiThread(e::open);
        try { while (!e.end.await(10, TimeUnit.SECONDS)) if (System.nanoTime() - e.moved > STILL) { Log.w(TAG, "ouvido: parou de andar"); break; } }
        catch (InterruptedException x) { Thread.currentThread().interrupt(); e.stopped = true; }
        act.runOnUiThread(e::close);
        if (e.stopped) throw new Transcriber.Refused("cancelada");
        if (e.out == null) {
            if (e.code.equals("muda")) throw new Transcriber.Refused("não achei batidas nesta gravação.");
            Log.w(TAG, "ERRO ouvido: " + e.code);
            Studio.Band no = new Studio.Band();
            no.why = e.code;
            return no;
        }
        try {
            JSONObject o = new JSONObject(e.out), charts = o.getJSONObject("charts");
            Studio.Band b = new Studio.Band();
            for (String k : Studio.PARTS) { if (charts.optJSONObject(k) != null) b.charts.put(k, charts.getJSONObject(k)); if (e.stems.containsKey(k)) b.stems.put(k, new File(e.stems.get(k))); }
            b.names = Studio.only(o.optJSONArray("names")); b.quiet = Studio.only(o.optJSONArray("quiet"));
            return b;
        } catch (JSONException x) { throw new IOException(x); }
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void open() {
        try { web = new WebView(act); }
        catch (RuntimeException e) { Log.w(TAG, "ouvido sem WebView: " + e); code = "velho"; end.countDown(); return; }
        if (old(web)) { Log.w(TAG, "ERRO ouvido: WebView velho"); web.destroy(); web = null; code = "velho"; end.countDown(); return; }      // vale o gerador antigo
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setFocusable(false);
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public String job() throws JSONException { JSONObject own = new JSONObject(); for (String k : by) own.put(k, Studio.MAKER); return new JSONObject().put("crew", crew).put("by", own).put("want", new JSONArray(want)).put("lead", Studio.LEAD).put("was", was == null ? JSONObject.NULL : was).put("kept", kept == null ? JSONObject.NULL : new JSONObject().put("names", new JSONArray(kept.names)).put("quiet", new JSONArray(kept.quiet)).putOpt("held", kept.held)).toString(); }
            @JavascriptInterface public boolean at(double v, String text) { if (v != far) { far = v; moved = System.nanoTime(); } if ((int) (v * 10) != tenth) Log.i(TAG, "OUVIDO " + (tenth = (int) (v * 10)) * 10 + "% " + text); if (!stopped && !says.at((float) v, text)) { stopped = true; end.countDown(); } return !stopped; }
            /** Quantos trechos deste mesmo trabalho já estão prontos. what: o que muda as faixas, dito pela página. */
            @JavascriptInterface public int half(String what) {
                try { return half.open(Half.key(sound, what + "|" + act.getPackageManager().getPackageInfo(act.getPackageName(), 0).lastUpdateTime)); }
                catch (IOException | android.content.pm.PackageManager.NameNotFoundException e) { Log.w(TAG, "ouvido, meio: " + e); return 0; }
            }
            @JavascriptInterface public void piece(int i, String b64) { try { if (!stopped) half.put(i, android.util.Base64.decode(b64, android.util.Base64.DEFAULT)); } catch (IllegalArgumentException e) { Log.w(TAG, "ouvido, meio: " + e); } }
            @JavascriptInterface public void whole() { half.wipe(); }
            /** A faixa separada de um instrumento, em Opus. Vai para um arquivo provisório, e o Estúdio a guarda junto com a música. */
            @JavascriptInterface public void stem(String part, String b64) {
                File f = new File(act.getCacheDir(), "faixa-" + part + ".ogg");
                if (java.util.Arrays.asList(Studio.PARTS).contains(part)) try (java.io.FileOutputStream o = new java.io.FileOutputStream(f)) { o.write(android.util.Base64.decode(b64, android.util.Base64.DEFAULT)); stems.put(part, f.getPath()); }
                catch (IOException | IllegalArgumentException e) { Log.w(TAG, "ouvido, faixa: " + e); }
            }
            @JavascriptInterface public boolean playing() { return desk.playing(); }
            @JavascriptInterface public void took(String text) { desk.took(text); }
            @JavascriptInterface public void done(String s) { out = s; end.countDown(); }
            @JavascriptInterface public void fail(String s) { code = s; end.countDown(); }
        }, "app");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return file(r.getUrl()); }
            @SuppressWarnings("deprecation") @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return true; }
            /* Android 8 */ public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { Log.w(TAG, "ouvido: faltou memória"); end.countDown(); return true; }
        });
        web.setWebChromeClient(new WebChromeClient() { @Override public boolean onConsoleMessage(ConsoleMessage m) { Log.i(TAG, "OUVIDO " + m.message()); return true; } });
        in.addView(web, 0, new ViewGroup.LayoutParams(1, 1));
        web.loadUrl(HOME + "ouvido.html");
    }
    private void close() {
        if (web == null) return;
        in.removeView(web);
        web.destroy();
        web = null;
    }

    private WebResourceResponse file(Uri u) {
        String p = u.toString().startsWith(HOME) && u.getPath() != null ? u.getPath() : "";
        try {
            if (p.equals("/som")) return give("application/octet-stream", new FileInputStream(sound));
            if (p.matches("/meio/\\d{1,4}")) return give("application/octet-stream", new FileInputStream(half.piece(Integer.parseInt(p.substring(6)))));
            if (p.startsWith("/faixa/") && kept != null && kept.files.containsKey(p.substring(7))) return give("application/octet-stream", new FileInputStream(kept.files.get(p.substring(7))));
            if (p.equals("/ouvido.html")) return give("text/html", act.getAssets().open("ouvido/ouvido.html"));
            if (p.matches("/js/[a-z-]+\\.js")) return give("text/javascript", act.getAssets().open("ouvido/" + p.substring(4)));
            if (p.matches("/assets/ouvido/(motor|rapido)\\.wasm")) return give("application/wasm", act.getAssets().open("ouvido/" + p.substring(15)));
            if (p.equals("/assets/ouvido/redes.json")) return give("application/json", act.getAssets().open("ouvido/redes.json"));
            if (p.matches("/assets/ouvido/[a-z]+\\.net")) {
                String n = p.substring(15, p.length() - 4);
                JSONObject o = new JSONObject(Library.text(act.getAssets().open("ouvido/redes.json"))).getJSONObject(n);
                boolean have = Nets.kept(nets, n, o.getLong("size"), o.getString("sha"));
                WebResourceResponse r = give("application/octet-stream", Nets.open(nets, n, o.getLong("size"), o.getString("sha")));
                r.setResponseHeaders(Nets.note(have));
                Log.i(TAG, "OUVIDO rede " + n + (have ? ": guardada" : ": baixada"));
                return r;
            }
        } catch (IOException | JSONException e) { Log.w(TAG, "ouvido: " + e); }
        WebResourceResponse no = give("text/plain", new ByteArrayInputStream(new byte[0]));
        no.setStatusCodeAndReasonPhrase(404, "Nao achei");
        return no;
    }
    private static WebResourceResponse give(String type, InputStream s) { return new WebResourceResponse(type, type.startsWith("text") ? "utf-8" : null, s); }
}
