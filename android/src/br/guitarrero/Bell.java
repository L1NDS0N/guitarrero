package br.guitarrero;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;
import java.util.List;
import java.util.TimeZone;

/** Acorda na hora do próximo aviso (Notice), com o jogo fechado, e marca o seguinte. O Android esquece a hora marcada ao desligar ou ao atualizar o jogo: aí também se marca de novo. */
public final class Bell extends BroadcastReceiver {
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("MainActivity", Context.MODE_PRIVATE); }       // a mesma de getPreferences

    static void set(Context c, long at) {
        PendingIntent p = PendingIntent.getBroadcast(c, 0, new Intent(c, Bell.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager m = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (at == 0) m.cancel(p); else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);       // sem hora exata: não pede licença
    }
    @Override public void onReceive(Context c, Intent i) {
        DeviceFalls.of(c);                                  // com o jogo fechado também se anota
        SharedPreferences s = prefs(c);
        List<Notice.Ring> l = Notice.read(s.getString(Notice.PLAN, ""));
        long now = System.currentTimeMillis();
        int today = Life.today();
        Notice.Ring r = Notice.due(l, now, TimeZone.getDefault(), (int) Long.parseLong(s.getString(Notice.FIRED, "0")), Life.read(s.getString("life", "")).day(today) != null);
        Log.i("Guitarrero", "SINO " + (r == null ? "nada" : r.to));
        if (r != null && Away.tell(c, r.to, r.title, r.text)) {
            SharedPreferences.Editor e = s.edit().putString(Notice.FIRED, "" + today);
            if (r.kind == Notice.CREW) e.remove(Notice.PASSED);
            e.commit();                                     // o processo pode acabar logo depois
        }
        set(c, Notice.next(l, now));
    }
}
