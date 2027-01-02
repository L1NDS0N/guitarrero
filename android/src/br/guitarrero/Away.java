package br.guitarrero;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * O jogo fora da tela: enquanto houver trabalho (Job), um serviço em primeiro plano impede o Android de congelar o processo, e cada trabalho
 * tem uma notificação muda, com andamento e botão de parar. Com o jogo na tela não há serviço nem notificação. Avisos avulsos: tell.
 * Tudo aqui corre na linha da tela.
 */
public final class Away extends Service {
    static final String TO = "ir";                          // no Intent que abre o jogo: a tela (Game.visit)
    private static final String TAG = "Guitarrero", STOP = "parar", WORK = "andamento", NEWS = "avisos";
    private static final long AWAKE = 10 * 60_000;          // sem andar por esse tempo, o aparelho pode dormir

    private static final Handler ui = new Handler(Looper.getMainLooper());
    private static final Map<Job, Integer> jobs = new LinkedHashMap<>();       // e o número da notificação de cada um
    private static int last = 100;
    private static boolean seen, refused;                   // seen: o jogo está na tela; refused: o Android não deixou desta vez
    private static Context app;
    private static Away on;
    private static PowerManager.WakeLock awake;
    private static final Runnable tick = Away::look;

    static void begin(Context c, Job j) { ui.post(() -> { app = c.getApplicationContext(); jobs.put(j, ++last); look(); }); }
    /** title null: acabou porque a pessoa quis, e não há o que contar. */
    static void end(Context c, Job j, String title, String text) {
        ui.post(() -> {
            app = c.getApplicationContext();
            Integer id = jobs.remove(j);
            if (id == null) return;                         // o jogo já fechou, e já se disse
            look();
            manager(app).cancel(id);
            if (title != null) tell(app, j.at, title, text);
        });
    }
    static boolean away() { return !seen; }
    static boolean busy() { return !jobs.isEmpty(); }
    /** O jogo saiu da tela ou voltou para ela. */
    static void seen(Context c, boolean now) {
        app = c.getApplicationContext();
        seen = now; refused = false;
        look();
        if (now) { manager(app).cancelAll(); note(app).edit().clear().apply(); }        // a tela já mostra tudo
    }
    /** O jogo foi fechado: quem trabalhava dependia dele. */
    static void close(Context c) {
        app = c.getApplicationContext();
        List<Job> all = new ArrayList<>(jobs.keySet());
        for (Job j : all) { j.leave(); manager(app).cancel(jobs.get(j)); }
        jobs.clear();
        look();
        if (!all.isEmpty()) closed(all.get(0).at, all.get(0).title() + ". " + all.get(0).later());
    }
    private static void closed(String to, String text) { tell(app, to, "O jogo foi fechado antes de acabar", text); }

    // O Android pode matar o processo sem avisar ninguém e reabrir só este serviço, já sem os trabalhos (#182). O que andava fica anotado, para o aviso sair mesmo assim
    private static SharedPreferences note(Context c) { return c.getSharedPreferences("fora", MODE_PRIVATE); }
    private void lost() {
        app = getApplicationContext();
        SharedPreferences n = note(this);
        String to = n.getString("at", null), text = n.getString("text", "");
        if (to == null || !jobs.isEmpty()) return;
        n.edit().clear().commit();
        manager(this).cancelAll();                          // a do trabalho ficaria parada na tela
        closed(to, text);
    }

    /** Um aviso com som, que fica até a pessoa ver. Só com o jogo fora da tela; um por tela, o mais novo, e um por música pronta. false: não avisou. */
    static boolean tell(Context c, String to, String title, String text) {
        Log.i(TAG, "AVISO " + (seen ? "na tela: " : "") + title);
        if (seen) return false;
        Notification.Builder b = base(c, NEWS, "Avisos do jogo", 3, to, title, text).setAutoCancel(true);
        if (Build.VERSION.SDK_INT < 26) sound(b);
        manager(c).notify(to.startsWith("musica ") ? to : to.split(" ")[0], 1, b.build());
        return true;
    }
    @SuppressWarnings("deprecation") private static void sound(Notification.Builder b) { b.setDefaults(Notification.DEFAULT_SOUND); }

    /* ---------------------------------------------- serviço */

    private static void look() {
        ui.removeCallbacks(tick);
        if (seen || jobs.isEmpty() || refused) { if (on != null) on.quit(); return; }
        if (on != null) on.show();
        else try { app.startService(new Intent(app, Away.class)); } catch (IllegalStateException e) { refuse(e); return; }     // saiu da tela há muito tempo
        if (!refused) ui.postDelayed(tick, 1000);
    }
    private static void refuse(RuntimeException e) { refused = true; Log.w(TAG, "ERRO segundo plano: " + e); }

    private final Map<Integer, String> shown = new java.util.HashMap<>();       // o que cada notificação diz agora
    private int front;                                      // a notificação do próprio serviço

    @Override public void onCreate() { super.onCreate(); DeviceFalls.of(this); }       // o Android pode abrir só o serviço, sem a tela
    @Override public int onStartCommand(Intent i, int flags, int start) {
        on = this;
        if (i == null) lost();                              // reaberto pelo Android
        int stop = i == null ? 0 : i.getIntExtra(STOP, 0);
        for (Map.Entry<Job, Integer> e : jobs.entrySet()) if (e.getValue() == stop) { Log.i(TAG, "PARAR " + e.getKey().at); e.getKey().stop(); }
        look();
        return START_STICKY;
    }
    @Override public void onTaskRemoved(Intent i) { lost(); close(this); }      // tirado da lista de aplicativos: o Android pode encerrar o processo antes do onDestroy da tela
    @Override public IBinder onBind(Intent i) { return null; }
    @Override public void onDestroy() { super.onDestroy(); if (on == this) on = null; sleep(); }

    private void show() {
        boolean first = true, moved = false;
        for (Map.Entry<Job, Integer> e : jobs.entrySet()) {
            Job j = e.getKey();
            int id = e.getValue(), done = Math.round(Math.max(0, Math.min(1, j.done())) * 100);
            String now = j.title() + "|" + j.text() + "|" + done;
            boolean head = first && front != id, fresh = !now.equals(shown.put(id, now));
            first = false;
            moved |= fresh;
            if (!head && !fresh) continue;
            Notification.Builder b = base(this, WORK, "Trabalho em andamento", 2, j.at, j.title(), j.text()).setOngoing(true).setOnlyAlertOnce(true).setProgress(100, done, done == 0)
                .setCategory(Notification.CATEGORY_PROGRESS);
            button(b, id);
            if (Build.VERSION.SDK_INT >= 31) call(b, "setForegroundServiceBehavior", int.class, 1);        // aparece logo, e não 10 s depois
            if (!head) { manager(this).notify(id, b.build()); continue; }
            try { startForeground(id, b.build()); front = id; note(this).edit().putString("at", j.at).putString("text", j.title() + ". " + j.later()).commit(); Log.i(TAG, "FORA " + j.at); }
            catch (RuntimeException x) { refuse(x); quit(); return; }
        }
        if (moved) stay();
    }
    private void quit() { note(this).edit().clear().commit(); stopForeground(true); stopSelf(); if (on == this) on = null; sleep(); Log.i(TAG, "FORA fim"); }

    /** Com a tela apagada o processador dormiria com o trabalho no meio. */
    private void stay() {
        if (awake == null) {
            awake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "guitarrero:trabalho");
            awake.setReferenceCounted(false);
        }
        awake.acquire(AWAKE);
    }
    private static void sleep() { if (awake != null && awake.isHeld()) awake.release(); }

    /* ---------------------------------------------- notificação: o que é mais novo que a API 23 vai por reflexão */

    private static NotificationManager manager(Context c) { return (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE); }
    private static final int SAFE = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);

    @SuppressWarnings("deprecation")
    private static Notification.Builder base(Context c, String channel, String name, int level, String to, String title, String text) {
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra(TO, to);
        Notification.Builder b = new Notification.Builder(c).setSmallIcon(c.getResources().getIdentifier("aviso", "drawable", c.getPackageName())).setColor(0xffc8351f)
            .setContentTitle(title).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text)).setContentIntent(PendingIntent.getActivity(c, to.hashCode(), open, SAFE));
        if (Build.VERSION.SDK_INT < 26) return b.setPriority(level == 2 ? Notification.PRIORITY_LOW : Notification.PRIORITY_DEFAULT);
        try {
            Class<?> k = Class.forName("android.app.NotificationChannel");
            Object ch = k.getConstructor(String.class, CharSequence.class, int.class).newInstance(channel, name, level);
            NotificationManager.class.getMethod("createNotificationChannel", k).invoke(manager(c), ch);
        } catch (ReflectiveOperationException e) { Log.w(TAG, "ERRO canal: " + e); }
        call(b, "setChannelId", String.class, channel);
        return b;
    }
    @SuppressWarnings("deprecation")
    private void button(Notification.Builder b, int id) {
        b.addAction(0, "Parar", PendingIntent.getService(this, id, new Intent(this, Away.class).putExtra(STOP, id), SAFE));
    }
    private static void call(Object o, String name, Class<?> kind, Object value) {
        try { o.getClass().getMethod(name, kind).invoke(o, value); } catch (ReflectiveOperationException e) { Log.w(TAG, "ERRO aviso: " + e); }
    }
}
