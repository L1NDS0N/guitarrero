package br.guitarrero;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.util.Log;

/** O que o Android respondeu sobre a atualização. Só o sistema fala com esta classe: ela não é exportada. */
public final class Installed extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        int k = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        Log.i("Guitarrero", "INSTALAR " + k + " " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
        if (k == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ask != null) c.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            Update.said = "Confirme na janela do Android.";
        } else if (k == PackageInstaller.STATUS_FAILURE_ABORTED) Update.said = "Atualização cancelada.";
        else if (k == PackageInstaller.STATUS_FAILURE_STORAGE) Update.said = "Falta espaço no aparelho.";
        else if (k != PackageInstaller.STATUS_SUCCESS) Update.said = "O Android não aceitou a atualização.";
    }
}
