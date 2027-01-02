package br.guitarrero;

import android.app.ActivityManager;
import android.content.Context;
import android.os.Build;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Liga Falls ao aparelho: anota o erro que fecharia o jogo e, do Android 11 em diante, lê por que o processo acabou das outras vezes (getHistoricalProcessExitReasons, por reflexão). */
final class DeviceFalls {
    private static final String TAG = "Guitarrero";
    private static Falls falls;                             // um por processo: a tela pode ser refeita
    static synchronized Falls of(Context c) {
        if (falls != null) return falls;
        String name = "?";
        try { name = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (android.content.pm.PackageManager.NameNotFoundException e) { Log.w(TAG, "quedas: " + e); }
        final String version = name;
        final Falls f = falls = new Falls(new File(c.getNoBackupFilesDir(), "quedas.json"), version);
        final Thread.UncaughtExceptionHandler was = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((t, e) -> {
            try { f.crash(t.getName(), e, System.currentTimeMillis()); } catch (Throwable x) { /* sem memória até para anotar: segue o fim de sempre */ }
            if (was != null) was.uncaughtException(t, e);   // o Android mostra o aviso dele e fecha
        });
        final Context app = c.getApplicationContext();
        Thread t = new Thread(() -> { try { past(app, f, version); for (Falls.Fall x : f.list()) Log.i(TAG, "QUEDAS " + x.kind + ", tela " + x.screen + ": " + x.text.split("\n")[0]); } catch (ReflectiveOperationException | RuntimeException e) { Log.w(TAG, "quedas: " + e); } }, "quedas");
        t.setDaemon(true); t.start();
        return f;
    }
    private static String shown = "";
    /** O Android guarda junto do processo a tela em que ele está: se acabar sem aviso, sabe-se onde foi. */
    static void at(Context c, String screen) {
        if (falls == null || screen.equals(shown)) return;
        falls.at(shown = screen);
        if (Build.VERSION.SDK_INT >= 30) try { ActivityManager.class.getMethod("setProcessStateSummary", byte[].class).invoke(c.getSystemService(Context.ACTIVITY_SERVICE), (Object) screen.getBytes()); }
        catch (ReflectiveOperationException | RuntimeException e) { Log.w(TAG, "quedas: " + e); }
    }

    private static void past(Context c, Falls f, String version) throws ReflectiveOperationException {
        if (Build.VERSION.SDK_INT < 30) return;
        List<?> all = (List<?>) ActivityManager.class.getMethod("getHistoricalProcessExitReasons", String.class, int.class, int.class).invoke(c.getSystemService(Context.ACTIVITY_SERVICE), c.getPackageName(), 0, 10);
        long read = f.read(), last = read;
        for (Object o : all) {
            Class<?> k = o.getClass();
            long at = (Long) k.getMethod("getTimestamp").invoke(o);
            last = Math.max(last, at);
            if (at <= read || !c.getPackageName().equals(k.getMethod("getProcessName").invoke(o))) continue;       // o processo das páginas é do WebView
            int why = (Integer) k.getMethod("getReason").invoke(o), level = (Integer) k.getMethod("getImportance").invoke(o), status = (Integer) k.getMethod("getStatus").invoke(o);
            String kind = kind(why);
            if (kind == null || level >= 400 && !kind.equals(Falls.CRASH) && !kind.equals(Falls.NATIVE)) continue;      // guardado, fora da tela: o Android fecha quando quer, e não é queda
            byte[] s = (byte[]) k.getMethod("getProcessStateSummary").invoke(o);
            long pss = (Long) k.getMethod("getPss").invoke(o), rss = (Long) k.getMethod("getRss").invoke(o);
            String said = (String) k.getMethod("getDescription").invoke(o);
            StringBuilder t = new StringBuilder("motivo " + why + ", código " + status + ", importância " + level + ", memória " + Math.max(pss, rss) / 1024 + " MB");
            if (said != null) t.append("\n").append(Falls.clean(said));
            if (kind.equals(Falls.STUCK) || kind.equals(Falls.NATIVE)) try (InputStream in = (InputStream) k.getMethod("getTraceInputStream").invoke(o)) { if (in != null) t.append(kind.equals(Falls.STUCK) ? stuck(text(in)) : tomb(text(in))); }
            catch (IOException e) { Log.w(TAG, "quedas: " + e); }
            f.system(kind, "até " + version, s == null ? "" : new String(s), t.toString(), at);
        }
        f.readTo(last);
    }
    /** As constantes de ApplicationExitInfo. Sair por vontade da pessoa, atualizar e trocar permissão não contam. */
    private static String kind(int why) {
        switch (why) {
            case 3: return Falls.MEMORY;
            case 4: case 7: return Falls.CRASH;
            case 5: return Falls.NATIVE;
            case 6: return Falls.STUCK;
            case 2: case 9: case 12: case 13: return Falls.KILLED;
            default: return null;
        }
    }
    private static String text(InputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) > 0 && o.size() < 2000000; ) o.write(b, 0, n);
        return o.toString("ISO-8859-1");
    }
    /** Da foto que o Android tira de um travamento, só onde estavam a linha da tela e a do desenho. */
    private static String stuck(String s) {
        StringBuilder t = new StringBuilder();
        for (String who : new String[] {"main", "desenho"}) {
            int at = s.indexOf("\n\"" + who + "\" ");
            if (at < 0) continue;
            t.append("\n").append(who).append(":");
            Matcher m = Pattern.compile("^  (?:at ([\\w.$]+)\\(.*?(:\\d+)?\\)|- (waiting [a-z ]+))", Pattern.MULTILINE).matcher(s.substring(at, Math.max(at, s.indexOf("\n\n", at + 1) < 0 ? s.length() : s.indexOf("\n\n", at + 1))));
            for (int n = 0; n < 11 && m.find(); n++) t.append("\n  ").append(m.group(1) != null ? m.group(1).replace("br.guitarrero.", "") + (m.group(2) == null ? "" : m.group(2)) : m.group(3).trim());
        }
        return t.toString();
    }
    /** O registro de uma queda nativa traz pedaços da memória do jogo: dele só se tiram o sinal e os nomes das bibliotecas. */
    private static String tomb(String s) {
        java.util.LinkedHashSet<String> l = new java.util.LinkedHashSet<>();
        Matcher m = Pattern.compile("SIG[A-Z]{3,6}|lib[A-Za-z0-9_+-]{2,40}\\.so").matcher(s);
        while (l.size() < 14 && m.find()) l.add(m.group());
        return l.isEmpty() ? "" : "\n" + l.toString().replaceAll("[\\[\\]]", "");
    }
}
