package br.guitarrero;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Os desenhos do PS1 com o dobro dos pontos e os pincéis. As medidas são da tela virtual, com 360 de altura. */
final class Art {
    static final int H = 360, INK = 0xff2a1510, RED = 0xffa32a16, CREAM = 0xffffe9c0;
    final Bitmap atlas;
    final Typeface plain, fancy;
    private final Map<String, Rect> pos = new HashMap<>();
    private final Map<Integer, Bitmap> glows = new HashMap<>();
    private final Paint img = new Paint(), add = new Paint(), fill = new Paint(Paint.ANTI_ALIAS_FLAG), text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF dst = new RectF();
    private final Rect row = new Rect();
    private final Path path = new Path();
    Canvas c;
    Names names;                                            // e a folha dos rostos, na ordem deles
    Bitmap faces;
    /** A folha da HUD (tools/hud_art.py): peças, o canto de cada uma no conjunto dela e os eixos. */
    private Bitmap hud;
    private final Map<String, Rect> hudPos = new HashMap<>();
    private final Map<String, int[]> hudAt = new HashMap<>();
    final Map<String, float[]> marks = new HashMap<>();     // "Z.knee": pontos da folha de peças
    private float hudK, hudS;
    float fade = 1;                                         // transparência de bit, piece e image da HUD

    void hud(Bitmap b, JSONObject o) throws JSONException {
        hud = b; hudK = (float) o.getDouble("k"); hudS = (float) o.getDouble("s");
        rects(o.getJSONObject("pos"), hudPos);
        JSONObject at = o.getJSONObject("at"), m = o.getJSONObject("marks");
        for (Iterator<String> k = at.keys(); k.hasNext(); ) { String n = k.next(); hudAt.put(n, new int[] {at.getJSONArray(n).getInt(0), at.getJSONArray(n).getInt(1)}); }
        for (Iterator<String> k = m.keys(); k.hasNext(); ) {
            String g = k.next();
            for (Iterator<String> j = m.getJSONObject(g).keys(); j.hasNext(); ) {
                String n = j.next();
                JSONArray v = m.getJSONObject(g).optJSONArray(n);
                marks.put(g + "." + n, v == null ? new float[] {(float) m.getJSONObject(g).getDouble(n)} : new float[] {(float) v.getDouble(0), (float) v.getDouble(1)});
            }
        }
    }
    /** Camada esculpida: (x, y) é o canto do conjunto e s, o tamanho; o que fica acima de top, em pontos do conjunto, não aparece. */
    void piece(String n, float x, float y, float s, float top, float alpha) {
        Rect p = hudPos.get(n);
        int[] at = hudAt.get(n);
        int o = Math.min(p.height() - 1, Math.max(0, Math.round((top - at[1]) * hudS)));
        row.set(p.left, p.top + o, p.right, p.bottom);
        float px = x + at[0] * s, py = y + (at[1] + o / hudS) * s;
        dst.set(px, py, px + p.width() / hudS * s, py + (p.height() - o) / hudS * s);
        img.setAlpha((int) (255 * fade * alpha));
        c.drawBitmap(hud, row, dst, img);
    }
    void piece(String n, float x, float y, float s) { piece(n, x, y, s, 0, 1); }
    /** Placa da HUD; sx e sw escolhem uma fatia na largura, em pontos da tela. */
    void bit(String n, float x, float y, float w, float h, float sx, float sw) {
        Rect p = hudPos.get(n);
        int l = p.left + Math.round(sx * hudK);
        row.set(l, p.top, sw > 0 ? Math.min(p.right, l + Math.round(sw * hudK)) : p.right, p.bottom);
        dst.set(x, y, x + w, y + h);
        img.setAlpha((int) (255 * fade));
        c.drawBitmap(hud, row, dst, img);
    }
    void bit(String n, float x, float y, float w, float h) { bit(n, x, y, w, h, 0, 0); }
    /** Luz da folha da HUD, somada ao que está embaixo. */
    void lit(String n, float x, float y, float w, float h, float al) {
        add.setAlpha((int) (255 * Math.min(1, Math.max(0, al))));
        dst.set(x, y, x + w, y + h);
        c.drawBitmap(hud, hudPos.get(n), dst, add);
    }
    /** Cores de uma peça da HUD: devolve largura e altura em size. */
    int[] pixels(String n, int[] size) {
        Rect p = hudPos.get(n);
        int[] px = new int[p.width() * p.height()];
        hud.getPixels(px, 0, p.width(), p.left, p.top, p.width(), p.height());
        size[0] = p.width(); size[1] = p.height();
        return px;
    }
    private static void rects(JSONObject o, Map<String, Rect> to) throws JSONException {
        for (Iterator<String> k = o.keys(); k.hasNext(); ) {
            String n = k.next();
            JSONArray r = o.getJSONArray(n);
            to.put(n, new Rect(r.getInt(0), r.getInt(1), r.getInt(0) + r.getInt(2), r.getInt(1) + r.getInt(3)));
        }
    }
    /** Número ou palavra pintada na madeira: uma sombra funda e a tinta por cima. room: a largura que tem; 0 não encolhe. */
    void painted(String s, float x, float y, float size, float room, int color, int align, boolean fancyFont) {
        if (room > 0) { text.setTypeface(fancyFont ? fancy : plain); text.setTextSize(size); size *= Math.min(1, room / Math.max(1, text.measureText(s))); }
        text(s, x + size * 0.03f, y + size * 0.075f + 0.5f, size, 0xd9120603, align, fancyFont, false);
        text(s, x, y, size, color, align, fancyFont, false);
    }

    Art(Bitmap atlas, JSONObject json, Typeface plain, Typeface fancy) throws JSONException {
        this.atlas = atlas; this.plain = plain; this.fancy = fancy;
        rects(json.getJSONObject("pos"), pos);
        add.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.ADD));
        add.setFilterBitmap(true);
        img.setFilterBitmap(true);
    }
    Rect at(String n) { return pos.get(n); }

    void spr(String n, float x, float y, float w, float h) { spr(n, x, y, w, h, 255); }
    void spr(String n, float x, float y, float w, float h, int alpha) {
        img.setAlpha(alpha);
        dst.set(x, y, x + w, y + h);
        c.drawBitmap(atlas, pos.get(n), dst, img);
    }
    /** Desenho girado em volta de (x, y), em graus; half: 0 inteiro, -1 metade esquerda, 1 metade direita. */
    void turn(String n, float x, float y, float w, float h, float angle, int half, int alpha) {
        Rect p = pos.get(n);
        row.set(p.left, p.top, p.right, p.bottom);
        int mid = (row.left + row.right) / 2;
        dst.set(-w / 2, -h / 2, w / 2, h / 2);
        if (half < 0) { row.right = mid; dst.right = 0; } else if (half > 0) { row.left = mid; dst.left = 0; }
        img.setAlpha(alpha);
        c.save(); c.translate(x, y); c.rotate(angle);
        c.drawBitmap(atlas, row, dst, img);
        c.restore();
    }
    void image(Bitmap b, float x, float y, float w, float h, int alpha) {
        img.setAlpha(alpha);
        dst.set(x, y, x + w, y + h);
        c.drawBitmap(b, null, dst, img);
    }
    /** Rosto de quem joga em rede; o desconhecido vira o primeiro. */
    void face(String pic, float x, float y, float size) {
        int i = names.at(pic), s = faces.getWidth() / Names.COLS;
        row.set(i % Names.COLS * s, i / Names.COLS * s, (i % Names.COLS + 1) * s, (i / Names.COLS + 1) * s);
        dst.set(x, y, x + size, y + size);
        img.setAlpha(255);
        c.drawBitmap(faces, row, dst, img);
    }
    Prize.Table life;                                       // âncoras e ordem dos adornos na folha: vida.json
    private static final String[] SLOTS = {"aura", "pescoco", "orelha", "rosto", "cabeca"};
    /** O rosto com os adornos; a aura passa um pouco da moldura. Chave desconhecida, de um jogo mais novo, não aparece. */
    void face(String pic, float x, float y, float size, java.util.List<String> wear) {
        face(pic, x, y, size);
        if (keeps == null || wear.isEmpty()) return;
        org.json.JSONArray at = life.raw.optJSONObject("ancoras").optJSONArray(pic);
        for (String slot : SLOTS) for (String id : wear) {
            Prize.Worn w = life.worn(id);
            if (w == null || !w.slot.equals(slot)) continue;
            boolean aura = slot.equals("aura") || at == null;
            float u = size / 100, k = aura ? 1 : (float) at.optDouble(2), half = 62.5f * u * k;
            c.save();
            c.translate(x + (aura ? 50 : (float) at.optDouble(0)) * u, y + (aura ? 50 : (float) at.optDouble(1)) * u);
            if (!aura) c.rotate((float) at.optDouble(3));
            keep(life.keeps.size() + life.worn.indexOf(w), -half, -half, half * 2);
            c.restore();
        }
    }
    Bitmap moons;                                           // luas do manche: tools/moons.py, dez quadros quadrados
    Bitmap drums;                                           // peças da bateria: tools/drums.py
    Bitmap mold;                                            // a moldura da câmera dos gestos: tools/moldura.py
    Bitmap signs;                                           // os sinais de Libras, V E A U L O, a mão direita vista de frente
    /** A luz que cai no que image e part desenham daqui em diante: a cor multiplica o desenho. Branco: como ele é. */
    void light(int rgb) { img.setColorFilter(rgb == 0xffffff ? null : new android.graphics.LightingColorFilter(rgb, 0)); }
    /** Um pedaço de uma folha à parte, nas medidas dela na web; k: quanto a daqui é menor. */
    void part(Bitmap b, float k, int x, int y, int w, int h, float dx, float dy, float dw, float dh, int alpha) {
        row.set(Math.round(x * k), Math.round(y * k), Math.round((x + w) * k), Math.round((y + h) * k));
        dst.set(dx, dy, dx + dw, dy + dh);
        img.setAlpha(alpha);
        c.drawBitmap(b, row, dst, img);
    }
    Bitmap pictures;                                        // os desenhos de Opções: tools/opcoes_art.py, um embaixo do outro
    void picture(int i, int n, float x, float y, float w, float h) {
        int s = pictures.getHeight() / n;
        row.set(0, i * s, pictures.getWidth(), (i + 1) * s);
        dst.set(x, y, x + w, y + h);
        img.setAlpha(255);
        c.drawBitmap(pictures, row, dst, img);
    }
    private Bitmap dyed;
    /** Labareda roxa, a da sexta trilha, somada ao que está embaixo: a laranja com as cores trocadas, porque a folha daqui não a traz. Pintada uma vez, quando a primeira acende. */
    void dyed(int i, float x, float y, float w, float h, float al) {
        Rect p = pos.get("FLAME0");
        int pw = p.width(), ph = p.height();
        if (dyed == null) {
            int[] px = new int[pw * 8 * ph];
            for (int k = 0; k < 8; k++) { Rect q = pos.get("FLAME" + k); atlas.getPixels(px, k * pw, pw * 8, q.left, q.top, pw, ph); }
            for (int k = 0; k < px.length; k++) { int v = px[k], r = v >> 16 & 255, g = v >> 8 & 255, b = v & 255; px[k] = v & 0xff000000 | (r * 2 + g * 3) / 5 << 16 | (g + b) / 2 << 8 | r; }
            dyed = Bitmap.createBitmap(px, pw * 8, ph, Bitmap.Config.ARGB_8888);
        }
        add.setAlpha((int) (255 * Math.min(1, Math.max(0, al))));
        row.set(i * pw, 0, (i + 1) * pw, ph);
        dst.set(x, y, x + w, y + h);
        c.drawBitmap(dyed, row, dst, add);
    }
    /** Um pedaço de uma folha à parte: do alto, a partir de left, com a altura da folha de largura e h de altura. */
    void cut(Bitmap b, int left, int h, float x, float y, float w, float tall, int alpha) {
        row.set(left, 0, left + b.getHeight(), h);
        dst.set(x, y, x + w, y + tall);
        img.setAlpha(alpha);
        c.drawBitmap(b, row, dst, img);
    }
    volatile Map<String, Bitmap> skins = java.util.Collections.emptyMap();       // desenhos que a pessoa trocou, os botões da Oficina: só a esteira de quem joga os usa
    /** Os desenhos de uma pista; null volta aos do jogo. */
    synchronized void skin(int lane, Map<String, Bitmap> art) {
        Map<String, Bitmap> m = new HashMap<>(skins);
        for (String n : new String[] {"GEM", "GEM_SP", "PAD", "WAVE", "WAVE_SP"}) m.remove(n + lane);
        if (art != null) m.putAll(art);
        skins = m;
    }
    /** Um quadro quadrado de uma tira, do alto para baixo; light: soma ao que está embaixo. */
    void frame(Bitmap b, int i, float x, float y, float w, float h, boolean light) {
        int s = b.getWidth();
        row.set(0, i * s, s, (i + 1) * s);
        dst.set(x, y, x + w, y + h);
        Paint p = light ? add : img;
        p.setAlpha(255);
        c.drawBitmap(b, row, dst, p);
    }
    Bitmap stomps;                                          // os pedais: tools/pedais_art.py, seis por linha
    Bitmap amps;                                            // os amplificadores, lado a lado: o mesmo gerador, com --amps
    /** set: os três botões; o risco de cada um e a luz ficam nos lugares marcados em tools/pedais_art.py. */
    void amp(int i, float x, float y, float w, int alpha, int[] set, boolean lit) {
        int s = amps.getHeight();
        row.set(i * s, 0, (i + 1) * s, s); dst.set(x, y, x + w, y + w);
        img.setAlpha(alpha);
        c.drawBitmap(amps, row, dst, img);
        dials(x, y, w, alpha, set, lit);
    }
    /** O risco de cada botão do amplificador e a luz. */
    void dials(float x, float y, float w, int alpha, int[] set, boolean lit) {
        for (int k = 0; k < 3; k++) { c.save(); c.translate(x + w * (0.26f + k * 0.18f), y + w * 0.2f); c.rotate((set[k] - Pedal.MIDDLE) * 27); rect(-w * 0.011f, -w * 0.042f, w * 0.022f, w * 0.042f, alpha << 24 | 0xf3deab); c.restore(); }
        if (lit) glow(x + w * 0.84f, y + w * 0.2f, w * 0.09f, 0xff5a2a, 1);
    }
    volatile Bitmap kit;                                    // a ferragem dos pedais e do amplificador, transparente (tools/pedais_art.py --ferragem)
    /** Uma peça enfeitada: a pintura e, por cima, a ferragem que começa em at. */
    void whole(Bitmap paint, Pintor.Box b, int at, float x, float y, float w, int alpha) {
        float s = w / b.w;
        img.setAlpha(alpha);
        row.set(0, 0, paint.getWidth(), paint.getHeight()); dst.set(x + b.x * s, y + b.y * s, x + (b.x + b.W) * s, y + (b.y + b.H) * s);
        c.drawBitmap(paint, row, dst, img);
        float k = kit.getHeight() / 432f;
        row.set(Math.round(at * k), 0, Math.round((at + b.w) * k), Math.round(b.h * k)); dst.set(x, y, x + w, y + b.h * s);
        c.drawBitmap(kit, row, dst, img);
    }
    void pedal(int i, float x, float y, float w, int alpha) {
        int s = stomps.getWidth() / 6, tall = s * 288 / 168;
        row.set(i % 6 * s, i / 6 * tall, (i % 6 + 1) * s, (i / 6 + 1) * tall);
        dst.set(x, y, x + w, y + w * 288 / 168);
        img.setAlpha(alpha);
        c.drawBitmap(stomps, row, dst, img);
    }
    Bitmap keeps;                                           // suvenires e adornos: tools/vida_art.py, seis por linha
    void keep(int i, float x, float y, float size) {
        int s = keeps.getWidth() / 6;
        row.set(i % 6 * s, i / 6 * s, (i % 6 + 1) * s, (i / 6 + 1) * s);
        dst.set(x, y, x + size, y + size);
        img.setAlpha(255);
        c.drawBitmap(keeps, row, dst, img);
    }
    void light(String n, float x, float y, float w, float h) { light(n, x, y, w, h, 1); }
    void light(String n, float x, float y, float w, float h, float a) {
        add.setAlpha((int) (255 * Math.min(1, Math.max(0, a))));
        dst.set(x, y, x + w, y + h);
        c.drawBitmap(atlas, pos.get(n), dst, add);
    }
    void strip(String n, int v, float x, float y, float w) {
        Rect p = pos.get(n);
        int k = p.height() / 128;
        row.set(p.left, p.top + v * k, p.right, p.top + (v + 1) * k);
        dst.set(x, y, x + w, y + 1.2f);
        img.setAlpha(255);
        c.drawBitmap(atlas, row, dst, img);
    }
    void glow(float x, float y, float r, int rgb, float a) { glow(x, y, r, r, rgb, a); }
    void glow(float x, float y, float rx, float ry, int rgb, float a) {
        rgb &= 0xffffff;
        Bitmap b = glows.get(rgb);
        if (b == null) {
            int[] px = new int[64 * 64];
            for (int i = 0; i < px.length; i++) {
                double d = Math.hypot(i % 64 - 31.5, i / 64 - 31.5) / 31.5;
                px[i] = (int) (255 * Math.max(0, 1 - d)) << 24 | rgb;
            }
            glows.put(rgb, b = Bitmap.createBitmap(px, 64, 64, Bitmap.Config.ARGB_8888));
        }
        add.setAlpha((int) (255 * Math.min(1, Math.max(0, a))));
        dst.set(x - rx, y - ry, x + rx, y + ry);
        c.drawBitmap(b, null, dst, add);
    }

    void rect(float x, float y, float w, float h, int color) {
        fill.setStyle(Paint.Style.FILL); fill.setColor(color);
        c.drawRect(x, y, x + w, y + h, fill);
    }
    void round(float x, float y, float w, float h, float r, int color) {
        fill.setStyle(Paint.Style.FILL); fill.setColor(color);
        dst.set(x, y, x + w, y + h);
        c.drawRoundRect(dst, r, r, fill);
    }
    /** Só o contorno, de canto redondo. */
    void border(float x, float y, float w, float h, float r, float line, int color) {
        fill.setStyle(Paint.Style.STROKE); fill.setStrokeWidth(line); fill.setColor(color);
        dst.set(x, y, x + w, y + h);
        c.drawRoundRect(dst, r, r, fill);
    }
    void circle(float x, float y, float r, int color) {
        fill.setStyle(Paint.Style.FILL); fill.setColor(color);
        c.drawCircle(x, y, r, fill);
    }
    void ring(float x, float y, float r, float w, int color) {
        fill.setStyle(Paint.Style.STROKE); fill.setStrokeWidth(w); fill.setColor(color);
        c.drawCircle(x, y, r, fill);
    }
    void oval(float x, float y, float rx, float ry, int color) {
        c.save(); c.translate(x, y); c.scale(1, ry / rx);
        circle(0, 0, rx, color);
        c.restore();
    }
    void line(float x0, float y0, float x1, float y1, float w, int color) {
        fill.setStyle(Paint.Style.STROKE); fill.setStrokeWidth(w); fill.setColor(color);
        c.drawLine(x0, y0, x1, y1, fill);
    }
    void quad(float x0, float y0, float x1, float y1, float x2, float y2, float x3, float y3, int color) {
        path.reset();
        path.moveTo(x0, y0); path.lineTo(x1, y1); path.lineTo(x2, y2); path.lineTo(x3, y3); path.close();
        fill.setStyle(Paint.Style.FILL); fill.setColor(color);
        c.drawPath(path, fill);
    }

    void poly(float[] xy, int n, int color) {
        path.reset();
        path.moveTo(xy[0], xy[1]);
        for (int i = 1; i < n; i++) path.lineTo(xy[i * 2], xy[i * 2 + 1]);
        path.close();
        fill.setStyle(Paint.Style.FILL); fill.setColor(color);
        c.drawPath(path, fill);
    }

    boolean plainText;
    /** align: -1 esquerda, 0 centro, 1 direita. outline pinta o contorno escuro usado sobre o cenário. */
    void text(String s, float x, float y, float size, int color, int align, boolean fancyFont, boolean outline) {
        text.setTypeface(fancyFont ? fancy : plain);
        text.setTextSize(size);
        text.setTextAlign(align < 0 ? Paint.Align.LEFT : align == 0 ? Paint.Align.CENTER : Paint.Align.RIGHT);
        y += size * 0.35f;
        if (outline && plainText) { text.setStyle(Paint.Style.FILL); text.setColor(0xe6140806); c.drawText(s, x + 1, y + 1.4f, text); }      // contorno de letra pesa: no perfil Mínimo, só a sombra
        else if (outline) {
            text.setStyle(Paint.Style.STROKE); text.setStrokeJoin(Paint.Join.ROUND); text.setStrokeWidth(Math.max(2.6f, size / 6)); text.setColor(0xe6140806);
            c.drawText(s, x, y, text);
        }
        text.setStyle(Paint.Style.FILL); text.setColor(color);
        c.drawText(s, x, y, text);
    }
    float width(String s, float size) { text.setTypeface(plain); text.setTextSize(size); return text.measureText(s); }
    /** Uma linha se couber em w; senão, as duas mais parelhas. */
    String[] wrap(String s, float size, float w) {
        text.setTypeface(fancy); text.setTextSize(size);
        String[] best = {s};
        if (text.measureText(s) <= w) return best;
        float min = Float.MAX_VALUE;
        for (int i = s.indexOf(' '); i > 0; i = s.indexOf(' ', i + 1)) {
            float m = Math.max(text.measureText(s.substring(0, i)), text.measureText(s.substring(i + 1)));
            if (m < min) { min = m; best = new String[] {s.substring(0, i), s.substring(i + 1)}; }
        }
        return best;
    }
    /** Maior tamanho até size em que todas as linhas cabem em w. */
    float shrink(String[] lines, float size, float w) {
        text.setTypeface(fancy); text.setTextSize(size);
        float m = 1;
        for (String s : lines) m = Math.max(m, text.measureText(s));
        return Math.min(size, size * w / m);
    }
    String fit(String s, float size, float w) {
        if (width(s, size) <= w) return s;
        while (s.length() > 1 && width(s + "...", size) > w) s = s.substring(0, s.length() - 1);
        return s.trim() + "...";
    }

    void paper(float x, float y, float w, float h) {
        c.save(); c.clipRect(x, y, x + w, y + h);
        for (float j = y; j < y + h; j += 112) for (float i = x; i < x + w; i += 112) spr("PAPER", i, j, 112.6f, 112.6f);
        for (float i = x; i < x + w; i += 48) { spr("BORDER_H", i, y, 48, 9); spr("BORDER_H", i, y + h - 9, 48, 9); }
        for (float j = y; j < y + h; j += 48) { spr("BORDER_V", x, j, 9, 48); spr("BORDER_V", x + w - 9, j, 9, 48); }
        corners(x, y, w, h, 10, 10);
        c.restore();
    }

    /** Tábua com veio, contorno e, na escolhida, tinta vermelha. */
    void wood(float x, float y, float w, float h, boolean on) {
        Rect p = pos.get("WOOD");
        round(x - 1, y - 1, w + 2, h + 2, 5, INK);
        img.setAlpha(255);
        for (float j = 0; j < h - 1; j += 128) for (float i = 0; i < w - 1; i += 128) {
            float cw = Math.min(128, w - i), ch = Math.min(128, h - j);
            row.set(p.left, p.top, p.left + (int) (cw / 128 * p.width()), p.top + (int) (ch / 128 * p.height())); dst.set(x + i + 1, y + j + 1, x + i + cw - 1, y + j + ch + (j + ch < h - 1 ? 1 : -1));
            c.drawBitmap(atlas, row, dst, img);
        }
        rect(x + 1, y + 1, w - 2, h - 2, on ? 0xd8b0200f : 0x59301206);
    }
    /** Uma capa num quadrado, enchendo-o sem esticar. */
    void shot(Bitmap b, float x, float y, float s) {
        int k = Math.min(b.getWidth(), b.getHeight()), dx = (b.getWidth() - k) / 2, dy = (b.getHeight() - k) / 2;
        row.set(dx, dy, dx + k, dy + k); dst.set(x, y, x + s, y + s);
        img.setAlpha(255);
        c.drawBitmap(b, row, dst, img);
    }
    /** Quadro do menu do PS1: moldura de 12 pontos dele. */
    void frame(float x, float y, float w, float h) {
        rect(x + 5, y + 7, w, h, 0x80000000);
        c.save(); c.clipRect(x, y, x + w, y + h);
        for (float j = y; j < y + h; j += 168) for (float i = x; i < x + w; i += 105) spr("PAPER", i, j, 105.6f, 168.6f);
        float bw = w / Math.max(1, Math.round(w / 45)), bh = h / Math.max(1, Math.round(h / 72));
        for (float j = y; j < y + h - 1; j += bh) { spr("BORDER_V", x, j, 11.25f, bh); spr("BORDER_V", x + w - 11.25f, j, 11.25f, bh); }
        for (float i = x; i < x + w - 1; i += bw) { spr("BORDER_H", i, y, bw, 18); spr("BORDER_H", i, y + h - 18, bw, 18); }
        corners(x, y, w, h, 15, 20);
        c.restore();
    }

    private void corners(float x, float y, float w, float h, float cw, float ch) {
        for (int i = 0; i < 4; i++) spr("CORNER", i % 2 == 0 ? x - 1 : x + w - cw + 1, i < 2 ? y - 1 : y + h - ch + 1, cw, ch);
    }
    static int alpha(int rgb, float a) { return (int) (255 * Math.min(1, Math.max(0, a))) << 24 | rgb & 0xffffff; }
}
