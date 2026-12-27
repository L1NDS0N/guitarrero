package br.guitarrero;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.util.Log;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.channels.FileChannel;

/** Onde o disco de PS1 fica, sem permissão nenhuma: em Downloads/Guitarrero do Android 10 em diante; antes, na pasta do aplicativo. */
final class DeviceDisc implements Burn.Place {
    // android.provider.MediaStore.Downloads é da API 29; aqui se compila com a 23
    private static final Uri DOWNLOADS = Uri.parse("content://media/external/downloads");
    private static final String HALF = ".parte";
    private final Context c;
    private final SharedPreferences prefs;                  // o endereço do que está sendo gravado: se o Android fechar o jogo, a próxima abertura apaga
    private ParcelFileDescriptor fd;
    private Uri uri;
    private File file;

    DeviceDisc(Context c) { this.c = c.getApplicationContext(); prefs = this.c.getSharedPreferences("disco", Context.MODE_PRIVATE); }
    private static boolean shared() { return Build.VERSION.SDK_INT >= 29; }
    private File dir() { return c.getExternalFilesDir("discos"); }

    @Override public long free() {
        File d = shared() ? Environment.getExternalStorageDirectory() : dir();
        return d == null ? 0 : d.getUsableSpace();
    }
    @Override public synchronized FileChannel[] create(String name) throws IOException {
        if (shared()) try {
            ContentValues v = new ContentValues();
            v.put("_display_name", name); v.put("mime_type", "application/zip"); v.put("relative_path", "Download/Guitarrero"); v.put("is_pending", 1);
            ContentResolver r = c.getContentResolver();
            uri = r.insert(DOWNLOADS, v);
            if (uri == null) throw new IOException("Downloads não aceitou");
            prefs.edit().putString("meio", uri.toString()).commit();
            fd = r.openFileDescriptor(uri, "rw");
            if (fd == null) throw new IOException("Downloads não abriu");
            return new FileChannel[] {new FileOutputStream(fd.getFileDescriptor()).getChannel(), new FileInputStream(fd.getFileDescriptor()).getChannel()};
        } catch (RuntimeException e) { throw new IOException(e); }      // sem cartão, volume fora do ar
        File d = dir();
        if (d == null || !d.isDirectory() && !d.mkdirs()) throw new IOException("sem armazenamento");
        file = new File(d, name);
        for (int i = 2; file.exists(); i++) file = new File(d, name.replaceFirst("\\.zip$", "-" + i + ".zip"));       // o de antes fica
        File half = new File(file.getPath() + HALF);
        return new FileChannel[] {new FileOutputStream(half).getChannel(), new FileInputStream(half).getChannel()};
    }
    @Override public synchronized String keep() throws IOException {
        if (!shared()) {
            if (!new File(file.getPath() + HALF).renameTo(file)) throw new IOException("não deu para dar o nome");
            return "arquivo " + file.getName() + ", na pasta Android/data/" + c.getPackageName() + "/files/discos.";
        }
        fd.close();
        fd = null;
        try {
            ContentValues v = new ContentValues();
            v.put("is_pending", 0);
            if (c.getContentResolver().update(uri, v, null, null) < 1) throw new IOException("sumiu de Downloads");
            String name = "";                               // com nome repetido, o Android põe um número
            try (android.database.Cursor q = c.getContentResolver().query(uri, new String[] {"_display_name"}, null, null, null)) { if (q != null && q.moveToFirst()) name = q.getString(0); }
            prefs.edit().remove("meio").commit();
            return "arquivo " + name + ", na pasta Guitarrero de Downloads.";
        } catch (RuntimeException e) { throw new IOException(e); }
    }
    @Override public synchronized void drop() {
        try { if (fd != null) fd.close(); } catch (IOException e) { Log.w("Guitarrero", "disco: " + e); }
        fd = null;
        String half = prefs.getString("meio", "");
        if (!half.isEmpty()) try { c.getContentResolver().delete(Uri.parse(half), null, null); prefs.edit().remove("meio").apply(); } catch (RuntimeException e) { Log.w("Guitarrero", "disco: " + e); }
        File[] l = shared() || dir() == null ? null : dir().listFiles();
        if (l != null) for (File f : l) if (f.getName().endsWith(HALF) && !f.delete()) Log.w("Guitarrero", "disco: ficou " + f);
    }
}
