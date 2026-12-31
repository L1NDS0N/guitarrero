package br.guitarrero;

import java.nio.ByteBuffer;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** O quintal é o cenário do PS1 (src/scene.c): Cena.java, feita de web/assets/cena.wasm por tools/wasm2java.py. Aqui ele anda; quem pinta é o Stage. */
final class Yard {
    /** Quem pinta por baixo das notas: a placa de vídeo no aparelho (GlStage), a CPU nos testes. */
    interface Stage {
        void yard(int figures, int width, float[] at);      // figuras em Cena.vtx_at(), numa tela de width x 240, que cai no pedaço at da tela: x, y, largura e altura
        void night(float from, float to);                   // embaixo do quintal, na tela em pé: o breu do chão, que começa em from e fecha em to
        boolean wood(float[] v);                            // tábua e trilhos da esteira: 5 peças de 4 cantos, com x, y, u, v, cor e distância; falso: não sabe
        /** Vem aí outro lugar: a folha dele fica pronta. 0, o quintal: pode largar a que houver. Falso: não deu, e a cena é no quintal. */
        boolean fair(int place);
    }

    static final float[] white = new float[2];              // um ponto branco do atlas, para pintar cor pura
    static final String[] PLACES = {"Quintal", "Feira", "Encruzilhada"};
    static final int[] OVER = {0x02030e, 0x323053, 0x2c2d58};      // a cor do céu de cada um, lá no alto, para a tela em pé
    int place;                                              // um de PLACES; as contas são as de venue(), em shared/cena/web.c
    boolean inside;                                         // a roda de conversa (RodaScreen) é sempre no quintal
    private int shown;
    Stage stage;
    double beat;
    int mult = 1;
    boolean starOn, scared, menu = true, fail, solo, sing, lead;
    int voice = -1;                                         // abertura da boca de quem canta (Acts.Mouth); -1: não se sabe. Vale um quadro
    int detail;                                             // perfil gráfico: nos leves, o cenário anda menos vezes por segundo
    int lamp;                                               // luz dos cantos na batida, 0xRRGGBB
    int near, gaze;                                         // o quanto a câmera chega perto, e de quê (Lens); valem por um quadro
    int fire;                                               // a cor que as luas dão à fogueira (Moons.fire); vale por um quadro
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
            if (r != null && i == ids.length()) { white[0] = (r.getInt(0) + r.getInt(2) / 2f) / w; white[1] = (r.getInt(1) + r.getInt(3) / 2f) / h; }
        }
    }

    /** Com a tela em pé, o quintal de sempre fica atrás do começo da esteira, um pouco menor, com o céu por cima e o breu por baixo. */
    private static final float SMALL = 0.92f, DOWN = 84;
    private float[] at = {0, 0, 640, 360};
    void size(float vw, float vh) {
        boolean tall = vh > vw;
        width = tall ? 683 : Math.round(vw * 683 / 640);
        Cena.width(width);
        at = tall ? new float[] {(vw - 640 * SMALL) / 2, DOWN, 640 * SMALL, 360 * SMALL} : new float[] {0, 0, vw, 360};
        night = tall;
    }
    private boolean night;

    /** Quem vai para o microfone: o músico do instrumento. calm: já no lugar, sem ir aos pulinhos. Vale até a próxima chamada. */
    void front(String part, boolean calm) { Cena.lead(Math.max(0, java.util.Arrays.asList(Studio.PARTS).indexOf(part)), calm ? 1 : 0); }

    /** O cenário escolhido ainda não chegou: aparece o quintal. */
    boolean waiting() { return place > 0 && shown != place && stage != null; }
    void draw(long t) {
        owed = Math.min(6, owed + Math.max(0, t - last) * 60 / 1000.0);
        last = t;
        int now = stage != null && stage.fair(place) && !inside ? place : 0;
        if (now != shown) { Cena.venue(shown = now); figures = 0; }
        if (owed >= Math.max(cost > 6 ? 2 : 1, detail > 1 ? detail : 1) - 0.2 || figures == 0) {      // aparelho lento ou perfil leve: o cenário a 30 ou 20 por segundo, as notas a 60
            int dt = (int) Math.max(1, Math.round(owed));
            long t0 = System.nanoTime();
            owed -= dt;
            Cena.closeup(4096 + near); Cena.gaze(gaze); near = gaze = 0; Cena.flame(fire); fire = 0;
            Cena.draw(dt, fail ? 0 : mult, (int) (Math.round(beat * 4096) & 0xffffff),
                (starOn ? 1 : 0) | (scared ? 2 : 0) | (menu ? 64 : 4) | (fail ? 8 : 0) | (solo ? 16 : 0) | (sing ? 32 : 0) | (lead ? 128 : 0) | voice + 1 << 8, lamp);
            voice = -1;
            figures = Cena.list();
            cost += ((System.nanoTime() - t0) / 1e6 - cost) / 30;
        }
        if (stage == null) return;
        stage.yard(figures, width, at);
        if (night) stage.night(at[1] + at[3] - 90, at[1] + at[3]);
    }
    double cost() { return cost; }
}
