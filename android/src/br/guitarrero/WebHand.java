package br.guitarrero;

import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.net.Uri;
import android.util.Log;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import org.json.JSONException;
import org.json.JSONObject;

/** WebView do sistema que lê a mão pela câmera, com os mesmos arquivos da web (maos.js): de tela inteira ao ajustar, um quadrinho na partida e um ponto no resto do tempo. */
@TargetApi(26)
final class WebHand implements Hand.Wire {
    private static final String HOME = "https://appassets.androidplatform.net/", TAG = "Guitarrero";
    private final MainActivity act;
    private final Hand hand;
    private WebView web;                                    // só na thread da tela
    private volatile boolean closed;
    private volatile int how;
    /** A página tapa o jogo inteiro. */
    boolean covers() { return how == Hand.FULL && !closed; }

    /** Uma vista por cima do jogo. Fora do ajuste o toque passa por ela. */
    WebHand(MainActivity act, FrameLayout in, Hand hand) {
        this.act = act; this.hand = hand;
        act.runOnUiThread(() -> {
            if (closed) return;
            try { open(in); } catch (RuntimeException e) { Log.w(TAG, "mão sem WebView: " + e); hand.close(); }      // aparelho sem WebView, ou ele se atualizando
        });
    }
    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void open(FrameLayout in) {
        File[] old = new File(act.getNoBackupFilesDir(), "mao").listFiles();       // o leitor de antes da 0.44, 17 MB que não servem mais
        if (old != null) for (File f : old) if (f.getName().startsWith("motor.") || f.getName().startsWith("modelo.")) f.delete();
        web = new WebView(act) { @Override public boolean dispatchTouchEvent(MotionEvent e) { return how == Hand.FULL && super.dispatchTouchEvent(e); } };
        if (WebEar.old(web)) {
            Log.w(TAG, "ERRO mão: WebView velho");
            android.widget.Toast.makeText(act, "Para tocar com gestos, atualize o Android System WebView na loja de aplicativos.", android.widget.Toast.LENGTH_LONG).show();
            web.destroy(); web = null; hand.close();
            return;
        }
        web.setBackgroundColor(0xff0b0a18);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.getSettings().setBlockNetworkLoads(true);       // quem vai à rede é o Java, em Nets
        web.addJavascriptInterface(new Object() { @JavascriptInterface public void say(String s) { if (s != null && s.length() < 2000) hand.said(s); } }, "app");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return file(r.getUrl()); }
            @SuppressWarnings("deprecation") @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return true; }
            /* Android 8 */ public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { Log.w(TAG, "mão: a página caiu"); hand.close(); return true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest q) {
                boolean video = q.getResources().length == 1 && q.getResources()[0].equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE) && q.getOrigin().toString().startsWith(HOME.substring(0, HOME.length() - 1));
                if (!video) { q.deny(); return; }
                act.permit(android.Manifest.permission.CAMERA, yes -> { if (yes) q.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE}); else q.deny(); });
            }
            @Override public boolean onConsoleMessage(ConsoleMessage m) { Log.i(TAG, "MAO " + m.message()); return true; }
        });
        in.addView(web);
        place();
        web.loadUrl(HOME + "mao.html");
    }

    private WebResourceResponse file(Uri u) {
        String p = u.toString().startsWith(HOME) && u.getPath() != null ? u.getPath() : "";
        try {
            if (p.equals("/mao.html")) return give("text/html", asset("mao.html"));
            if (p.matches("/css/[a-z]+\\.css")) return give("text/css", asset(p.substring(5)));
            if (p.matches("/assets/(papel|borda)\\.webp")) return give("image/webp", asset(p.substring(8)));
            if (p.equals("/assets/moldura.webp")) return give("image/webp", act.getAssets().open("moldura.webp"));
            if (p.matches("/assets/(GermaniaOne|Sancreek)-Regular\\.ttf")) return give("font/ttf", act.getAssets().open(p.substring(8)));
            if (p.matches("/js/[a-z-]+\\.js")) return give("text/javascript", asset(p.substring(4)));
            if (p.matches("/assets/mao/olho(-rapido)?\\.wasm")) return give("application/wasm", asset(p.substring(12)));
            if (p.equals("/assets/mao/sinais.webp")) return give("image/webp", asset("sinais.webp"));
            if (p.matches("/assets/mao/(mao|fina)\\.net")) {
                String n = p.substring(12);
                JSONObject o = new JSONObject(Library.text(asset("arquivos.json"))).getJSONObject(n);
                File dir = new File(act.getNoBackupFilesDir(), "mao");
                boolean kept = Nets.kept(dir, "mao/" + n, o.getLong("size"), o.getString("sha"));
                WebResourceResponse r = give("application/octet-stream", Nets.open(dir, "mao/" + n, o.getLong("size"), o.getString("sha")));
                r.setResponseHeaders(Nets.note(kept));
                return r;
            }
        } catch (IOException | JSONException e) { Log.w(TAG, "mão: " + e); }
        WebResourceResponse no = give("text/plain", new ByteArrayInputStream(new byte[0]));
        no.setStatusCodeAndReasonPhrase(404, "Nao achei");
        return no;
    }
    private InputStream asset(String n) throws IOException { return act.getAssets().open("mao/" + n); }
    private static WebResourceResponse give(String type, InputStream s) { return new WebResourceResponse(type, type.startsWith("text") ? "utf-8" : null, s); }

    @Override public void run(String json) {
        String safe = json.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
        act.runOnUiThread(() -> { if (web != null) web.evaluateJavascript("run(" + safe + ")", null); });
    }
    @Override public void show(int how) { act.runOnUiThread(() -> { this.how = how; place(); }); }
    /** Na thread da tela: põe a vista no lugar. Chamada também quando a tela muda de tamanho. */
    void place() {
        if (web == null) return;
        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(1, 1);
        if (how == Hand.FULL) p.width = p.height = ViewGroup.LayoutParams.MATCH_PARENT;
        else if (how == Hand.SMALL && hand.spot(act.up()) != null) { float[] f = hand.spot(act.up()); int[] r = act.pixels(f[0], f[1], f[2], f[3]); p.leftMargin = r[0]; p.topMargin = r[1]; p.width = r[2]; p.height = r[3]; }
        web.setLayoutParams(p);
        web.setFocusable(how == Hand.FULL); web.setFocusableInTouchMode(how == Hand.FULL);      // sem isso, quem abre a tela com o dedo fica sem teclado e controle nela
        if (how == Hand.FULL) web.requestFocus(); else web.clearFocus();
    }
    /** No ajuste as teclas são da página; Voltar sai dela. */
    boolean key(KeyEvent e) {
        if (e.getKeyCode() != KeyEvent.KEYCODE_BACK && e.getKeyCode() != KeyEvent.KEYCODE_BUTTON_B) return false;
        if (e.getAction() == KeyEvent.ACTION_UP) hand.back();
        return true;
    }
    @Override public void close() {
        act.runOnUiThread(() -> {
            closed = true;
            if (web == null) return;
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();                                  // solta a câmera
            web = null;
        });
    }
}
