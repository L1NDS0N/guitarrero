package br.guitarrero;

import java.nio.ByteBuffer;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** O quintal é o cenário do PS1 (src/scene.c): Cena.java, feita de web/assets/cena.wasm por tools/wasm2java.py. Aqui ele anda; quem pinta é o Stage. */
final class Yard {
    /** Quem pinta por baixo das notas: a placa de vídeo no aparelho (GlStage), a CPU nos testes. */
    interface Stage {
        void yard(int figures, int width);                  // figuras em Cena.vtx_at(), numa tela de width x 240
        /** Vem aí a Feira: a folha dela fica pronta. want falso: pode largar. Falso: não deu, e a cena é no quintal. */
        boolean fair(boolean want);
        boolean wood(float[] v, float vw);                  // tábua e trilhos da esteira: 5 peças de 4 cantos, com x, y, u, v, cor e distância; falso: não sabe
    }

    static final String[] PLACES = {"Quintal", "Feira"};
    int place;                                              // um de PLACES; as contas são as de venue(), em shared/cena/web.c
    private int shown;
    Stage stage;
    double beat;
    int mult = 1;
    boolean starOn, scared, menu = true, fail, solo, sing, lead;
    int lamp;                                               // luz dos cantos na batida, 0xRRGGBB
    private int width = 683, figures;
    private long last;
    private double owed, cost;

    /** atlas: onde está cada desenho, na ordem em que a cena os chama. */
    static void load(byte[] data, JSONObject atlas) throws JSONException {
        Cena.data(data);
        Cena.init();
        JSONArray ids = atlas.getJSONArray("ids");
        JSONObject pos = atlas.getJSONObject("pos");
        float w = atlas.getInt("w"), h = atlas.getInt("h");
        ByteBuffer m = Cena.M;
        int at = Cena.rect_at();
        for (int i = 0; i <= ids.length(); i++) {
            JSONArray r = pos.optJSONArray(i == ids.length() ? "WHITE" : ids.optString(i));
            if (r != null) for (int k = 0; k < 4; k++) m.putFloat(at + i * 16 + k * 4, r.getInt(k) / (k % 2 == 0 ? w : h));
        }
    }

    void size(float vw) { width = Math.round(vw * 683 / 640); Cena.width(width); }

    /** Quem vai para o microfone: o músico do instrumento. calm: já no lugar, sem ir aos pulinhos. Vale até a próxima chamada. */
    void front(String part, boolean calm) { Cena.lead(Math.max(0, java.util.Arrays.asList(Studio.PARTS).indexOf(part)), calm ? 1 : 0); }

    void draw(long t) {
        owed = Math.min(6, owed + Math.max(0, t - last) * 60 / 1000.0);
        last = t;
        int now = stage != null && stage.fair(place == 1) && place == 1 ? 1 : 0;
        if (now != shown) { Cena.venue(shown = now); figures = 0; }
        if (owed >= (cost > 6 ? 1.8 : 0.8) || figures == 0) {       // aparelho lento: o cenário a 30 por segundo, as notas a 60
            int dt = (int) Math.max(1, Math.round(owed));
            long t0 = System.nanoTime();
            owed -= dt;
            Cena.draw(dt, fail ? 0 : mult, (int) (Math.round(beat * 4096) & 0xffffff),
                (starOn ? 1 : 0) | (scared ? 2 : 0) | (menu ? 64 : 4) | (fail ? 8 : 0) | (solo ? 16 : 0) | (sing ? 32 : 0) | (lead ? 128 : 0), lamp);
            figures = Cena.list();
            cost += ((System.nanoTime() - t0) / 1e6 - cost) / 30;
        }
        if (stage != null) stage.yard(figures, width);
    }
    double cost() { return cost; }
}
