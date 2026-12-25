package br.guitarrero;

import android.annotation.TargetApi;
import android.content.Context;
import android.media.midi.MidiDevice;
import android.media.midi.MidiDeviceInfo;
import android.media.midi.MidiManager;
import android.media.midi.MidiOutputPort;
import android.media.midi.MidiReceiver;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Instrumentos MIDI no USB, do Android 6 em diante. O Android 5 não tem android.media.midi: só start() é chamado de fora, e nunca nele. */
@TargetApi(23)
final class DeviceMidi extends MidiManager.DeviceCallback {
    private static final String TAG = "Guitarrero";
    private static final class Line { MidiDevice dev; final List<MidiOutputPort> from = new ArrayList<>(); Midi.Port to; }
    private final MidiManager man;
    private final Midi midi;
    private final Handler main = new Handler(Looper.getMainLooper());       // tudo aqui corre nela, menos os bytes
    private final Map<Integer, Line> lines = new HashMap<>();
    private boolean closed;

    /** Devolve quem desliga tudo. */
    static Runnable start(Context c, Midi midi) {
        MidiManager m = (MidiManager) c.getSystemService(Context.MIDI_SERVICE);
        if (m == null) return () -> { };
        DeviceMidi d = new DeviceMidi(m, midi);
        m.registerDeviceCallback(d, d.main);
        for (MidiDeviceInfo i : m.getDevices()) d.onDeviceAdded(i);
        return d::close;
    }
    private DeviceMidi(MidiManager m, Midi midi) { man = m; this.midi = midi; }

    @Override public void onDeviceAdded(MidiDeviceInfo i) {
        if (closed || i.getType() != MidiDeviceInfo.TYPE_USB || i.getOutputPortCount() == 0 || lines.containsKey(i.getId())) return;
        Line l = new Line();
        lines.put(i.getId(), l);
        try { man.openDevice(i, dev -> opened(i, l, dev), main); }
        catch (RuntimeException e) { Log.w(TAG, "midi: " + e); lines.remove(i.getId()); }
    }
    private void opened(MidiDeviceInfo i, Line l, MidiDevice dev) {
        if (dev == null) { lines.remove(i.getId()); midi.error = "O instrumento não abriu. Desligue e ligue de novo."; return; }
        l.dev = dev;
        if (closed || lines.get(i.getId()) != l) { shut(l); return; }       // foi desligado enquanto abria
        Bundle p = i.getProperties();
        String name = p.getString(MidiDeviceInfo.PROPERTY_NAME, "Instrumento MIDI");
        l.to = midi.open(p.getString(MidiDeviceInfo.PROPERTY_MANUFACTURER, "") + "/" + p.getString(MidiDeviceInfo.PROPERTY_PRODUCT, name) + "/" + p.getString(MidiDeviceInfo.PROPERTY_SERIAL_NUMBER, ""), name);
        for (int k = 0; k < i.getOutputPortCount(); k++) {
            MidiOutputPort o = dev.openOutputPort(k);
            if (o == null) continue;                        // outro aplicativo está com ela
            o.connect(new MidiReceiver() { @Override public void onSend(byte[] b, int from, int n, long at) { l.to.bytes(b, from, n); } });
            l.from.add(o);
        }
        Log.i(TAG, "midi: " + name + ", " + l.from.size() + " saídas");
        if (l.from.isEmpty()) { shut(l); lines.remove(i.getId()); midi.error = "Outro aplicativo está usando o instrumento."; }
    }
    @Override public void onDeviceRemoved(MidiDeviceInfo i) { Line l = lines.remove(i.getId()); if (l != null) shut(l); }
    private void shut(Line l) {
        if (l.to != null) midi.close(l.to);
        try {
            for (MidiOutputPort o : l.from) o.close();
            if (l.dev != null) l.dev.close();
        } catch (IOException e) { Log.w(TAG, "midi: " + e); }
    }
    private void close() {
        closed = true;
        man.unregisterDeviceCallback(this);
        for (Line l : lines.values()) shut(l);
        lines.clear();
    }
}
