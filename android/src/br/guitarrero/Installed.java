package br.guitarrero;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.util.Log;

/** O que o Android respondeu sobre a atualização. Só o sistema fala com esta classe: ela não é exportada. */
public final class Installed extends BroadcastReceiver {
    static volatile Intent ask;                             // a janela de confirmação, à espera de o jogo voltar à tela
    @Override public void onReceive(Context c, Intent i) {
        int k = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        Log.i("Guitarrero", "INSTALAR " + k + " " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
        if (k == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ask != null && Away.away()) {               // o Android não deixa abrir janela com o jogo fora da tela
                Installed.ask = ask;
                Away.tell(c, "versao", "Versão nova baixada", "Toque para instalar.");
            } else if (ask != null) c.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            Update.said = "Confirme na janela do Android.";
        } else if (k == PackageInstaller.STATUS_FAILURE_ABORTED) Update.said = "Atualização cancelada.";
        else if (k == PackageInstaller.STATUS_SUCCESS) { if (Away.away()) Away.tell(c, "", "Guitarrêro atualizado", "Toque para abrir a versão nova."); }        // o Android fechou o jogo para trocá-lo
        else if (k == PackageInstaller.STATUS_FAILURE_STORAGE) Update.said = "Falta espaço no aparelho.";
        else Update.said = "O Android não aceitou a atualização.";
    }
}
