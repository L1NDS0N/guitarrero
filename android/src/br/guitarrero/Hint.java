package br.guitarrero;

import android.content.Context;
import android.os.Process;
import android.util.Log;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;

/** Diz ao Android quanto cada quadro deveria levar e quanto levou (PerformanceHintManager, do Android 12 em diante), para os núcleos rápidos ficarem com o desenho (#172). Sem isso no aparelho, nada muda. */
final class Hint {
    private static final long FRAME = 16_600_000L;          // o jogo fica em 60 quadros também nas telas mais rápidas
    private Object session;
    private Method report;

    /** Chame da thread que desenha. */
    Hint(Context c) {
        try {
            Object m = c.getSystemService("performance_hint");
            if (m == null) return;
            session = Class.forName("android.os.PerformanceHintManager").getMethod("createHintSession", int[].class, long.class).invoke(m, new int[] {Process.myTid()}, FRAME);
            if (session != null) report = Class.forName("android.os.PerformanceHintManager$Session").getMethod("reportActualWorkDuration", long.class);
        } catch (ReflectiveOperationException | RuntimeException e) { session = null; Log.w("Guitarrero", "ritmo do quadro: " + e); }
        Log.i("Guitarrero", "RITMO do quadro " + (session != null ? "avisado ao Android" : "sem aviso neste aparelho"));
    }
    void frame(long nanos) {
        if (session == null) return;
        try { report.invoke(session, Math.max(1, nanos)); }
        catch (IllegalAccessException | InvocationTargetException | RuntimeException e) { Log.w("Guitarrero", "ritmo do quadro: " + e); close(); }
    }
    void close() {
        Object s = session;
        session = null;
        if (s != null) try { s.getClass().getMethod("close").invoke(s); } catch (ReflectiveOperationException | RuntimeException e) { Log.w("Guitarrero", "ritmo do quadro: " + e); }
    }
}
