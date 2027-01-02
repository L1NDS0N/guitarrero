package br.guitarrero;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;

/** WebView do sistema, de um ponto, só para o WebRTC: assim o APK não leva uma biblioteca de vários MB. Abre só arquivos do APK. */
final class WebVoice implements Talk.Wire {
    interface Mic { void ask(Answer to); }
    interface Answer { void got(boolean yes); }
    // Endereço reservado pelo Google para arquivos do aplicativo: é https, e o microfone só abre em origem segura. Nada vai à rede.
    private static final String ORIGIN = "https://appassets.androidplatform.net", TAG = "Guitarrero";
    private final Activity act;
    private WebView web;                                    // só na thread da tela
    private boolean closed;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    WebVoice(Activity act, ViewGroup in, Talk talk, Mic mic) {
        this.act = act;
        act.runOnUiThread(() -> {
            if (closed) return;
            try { web = new WebView(act); }
            catch (RuntimeException e) { Log.w(TAG, "voz sem WebView: " + e); return; }      // aparelho sem WebView, ou ele se atualizando
            web.getSettings().setJavaScriptEnabled(true);
            web.getSettings().setAllowFileAccess(false);
            web.getSettings().setAllowContentAccess(false);
            web.getSettings().setMediaPlaybackRequiresUserGesture(false);
            web.setFocusable(false);
            web.addJavascriptInterface(new Object() { @JavascriptInterface public void say(String s) { if (s != null && s.length() < 20000) talk.said(s); }
                @JavascriptInterface public double size(String f) { return talk.files.size(f); }
                @JavascriptInterface public boolean write(String f, int i, String b) { return b != null && talk.files.write(f, i, android.util.Base64.decode(b, android.util.Base64.NO_WRAP)); }
                @JavascriptInterface public boolean finish(String f) { return talk.files.finish(f); }
                @JavascriptInterface public boolean notes(String f, String s) { return s != null && talk.files.notes(f, s); }
            }, "app");
            web.setWebViewClient(new WebViewClient() {
                @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return file(r.getUrl(), talk.files); }
                @SuppressWarnings("deprecation") @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return true; }
                // Android 8: sem isto, a página que cai leva o jogo junto (#283). Fica sem voz até a próxima sala
                public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { Log.w(TAG, "voz: a página caiu"); close(); talk.fell(); return true; }
            });
            web.setWebChromeClient(new WebChromeClient() {
                @Override public void onPermissionRequest(PermissionRequest q) {
                    boolean audio = q.getResources().length == 1 && q.getResources()[0].equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE) && q.getOrigin().toString().startsWith(ORIGIN);
                    if (!audio) { q.deny(); return; }
                    mic.ask(yes -> { if (yes) q.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else q.deny(); });
                }
                @Override public boolean onConsoleMessage(ConsoleMessage m) { Log.i(TAG, "VOZ " + m.message()); return true; }
            });
            in.addView(web, 0, new ViewGroup.LayoutParams(1, 1));
            web.loadUrl(ORIGIN + "/voz/voz.html");
        });
    }

    private WebResourceResponse file(Uri u, Talk.Files files) {
        String p = u.getPath(), type = p == null ? null : p.endsWith(".js") ? "text/javascript" : p.endsWith(".html") ? "text/html" : null;
        if (u.toString().startsWith(ORIGIN + "/voz/arquivo/") && p != null && p.matches("/voz/arquivo/[an][0-9a-f]{64}/(tudo|[0-9]{1,4})")) {
            String[] n = p.split("/");
            return new WebResourceResponse("application/octet-stream", null, new ByteArrayInputStream(files.read(n[3], n[4].equals("tudo") ? -1 : Integer.parseInt(n[4]))));
        }
        if (u.toString().startsWith(ORIGIN + "/voz/") && type != null && p.matches("/voz/[a-z]+\\.(js|html)"))
            try { return new WebResourceResponse(type, "utf-8", act.getAssets().open(p.substring(1))); } catch (IOException e) { Log.w(TAG, "voz: " + e); }
        return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
    }

    @Override public void run(String json) {
        String safe = json.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");         // JSON aceita, JavaScript antigo não
        act.runOnUiThread(() -> { if (web != null) web.evaluateJavascript("run(" + safe + ")", null); });
    }
    /** Um pedaço da voz de quem canta. */
    @Override public void pcm(byte[] b) {
        String s = android.util.Base64.encodeToString(b, android.util.Base64.NO_WRAP);
        act.runOnUiThread(() -> { if (web != null) web.evaluateJavascript("pcm('" + s + "')", null); });
    }
    @Override public void close() {
        act.runOnUiThread(() -> {
            closed = true;
            if (web == null) return;
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();                                  // solta o microfone
            web = null;
        });
    }
    static boolean allowed(Activity a, String what) { return a.checkPermission(what, android.os.Process.myPid(), android.os.Process.myUid()) == android.content.pm.PackageManager.PERMISSION_GRANTED; }
    static boolean asks() { return Build.VERSION.SDK_INT >= 23; }
}
