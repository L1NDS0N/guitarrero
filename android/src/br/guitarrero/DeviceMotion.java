package br.guitarrero;

import android.app.Activity;
import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;

/** O acelerômetro do aparelho -> Tilt. Só fica ligado com a música tocando. Aparelho sem sensor: nada acontece. */
final class DeviceMotion implements SensorEventListener {
    private final Activity on;
    private final Tilt to;
    DeviceMotion(Activity on, Tilt to) { this.on = on; this.to = to; }

    void listen(boolean yes) {
        SensorManager m = (SensorManager) on.getSystemService(Context.SENSOR_SERVICE);
        Sensor s = m == null ? null : m.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        if (s == null) return;
        m.unregisterListener(this);
        to.reset();
        if (yes) m.registerListener(this, s, SensorManager.SENSOR_DELAY_GAME);       // 50 vezes por segundo
    }
    @SuppressWarnings("deprecation")
    @Override public void onSensorChanged(SensorEvent e) {
        double[] v = Tilt.upright(e.values[0], e.values[1], on.getWindowManager().getDefaultDisplay().getRotation() * 90);
        to.move(v[0], v[1], e.values[2], e.timestamp / 1e6);
    }
    @Override public void onAccuracyChanged(Sensor s, int accuracy) { }
}
