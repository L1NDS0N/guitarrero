package br.guitarrero;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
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

/** Atlas de sprites do PS1 e os pincéis. As medidas são da tela virtual, com 360 de altura. */
final class Art {
    static final int H = 360, INK = 0xff2a1510, RED = 0xffa32a16, CREAM = 0xffffe9c0;
    final Bitmap atlas;
    final Typeface plain, fancy;
    private final Map<String, Rect> pos = new HashMap<>();
    private final Map<String, Bitmap> tint = new HashMap<>();
    private final Map<Integer, Bitmap> glows = new HashMap<>();
    private final Paint img = new Paint(), add = new Paint(), fill = new Paint(Paint.ANTI_ALIAS_FLAG), text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF dst = new RectF();
    private final Rect row = new Rect();
    private final Path path = new Path();
    Canvas c;

    Art(Bitmap atlas, String json, Typeface plain, Typeface fancy) throws JSONException {
        this.atlas = atlas; this.plain = plain; this.fancy = fancy;
        JSONObject o = new JSONObject(json);
        for (Iterator<String> k = o.keys(); k.hasNext(); ) {
            String n = k.next();
            JSONArray r = o.getJSONArray(n);
            pos.put(n, new Rect(r.getInt(0), r.getInt(1), r.getInt(0) + r.getInt(2), r.getInt(1) + r.getInt(3)));
        }
        add.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.ADD));
        add.setFilterBitmap(true);
        for (int f = 0; f < 6; f++) recolor("BONFIRE", "SP", f);
        for (int f = 0; f < 4; f++) { recolor("HIT", "SP", f); recolor("HIT", "RX", f); }
    }

    private void recolor(String name, String to, int f) {   // fogo azul do Star Power e roxo da 6ª pista
        Rect r = pos.get(name + f);
        int w = r.width(), h = r.height();
        int[] px = new int[w * h];
        atlas.getPixels(px, 0, w, r.left, r.top, w, h);
        for (int i = 0; i < px.length; i++) {
            int a = px[i] & 0xff000000, R = px[i] >> 16 & 255, G = px[i] >> 8 & 255, B = px[i] & 255;
            px[i] = a | (to.equals("SP") ? B << 16 | (G + R >> 1) << 8 | R : (R * 3 + B >> 2) << 16 | (G >> 2) << 8 | R);
        }
        tint.put(name + "_" + to + f, Bitmap.createBitmap(px, w, h, Bitmap.Config.ARGB_8888));
    }

    void spr(String n, float x, float y, float w, float h) { spr(n, x, y, w, h, 255); }
    void spr(String n, float x, float y, float w, float h, int alpha) {
        Bitmap t = tint.get(n);
        img.setAlpha(alpha);
        dst.set(x, y, x + w, y + h);
        c.drawBitmap(t != null ? t : atlas, t != null ? null : pos.get(n), dst, img);
    }
    void flip(String n, float x, float y, float w, float h, int alpha) {
        c.save(); c.translate(x + w, y); c.scale(-1, 1);
        spr(n, 0, 0, w, h, alpha);
        c.restore();
    }
    void light(String n, float x, float y, float w, float h) {
        add.setAlpha(255);
        dst.set(x, y, x + w, y + h);
        c.drawBitmap(atlas, pos.get(n), dst, add);
    }
    void strip(String n, int v, float x, float y, float w) {
        Rect p = pos.get(n);
        row.set(p.left, p.top + v, p.right, p.top + v + 1);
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
    void circle(float x, float y, float r, int color) {
        fill.setStyle(Paint.Style.FILL); fill.setColor(color);
        c.drawCircle(x, y, r, fill);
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

    /** align: -1 esquerda, 0 centro, 1 direita. outline pinta o contorno escuro usado sobre o cenário. */
    void text(String s, float x, float y, float size, int color, int align, boolean fancyFont, boolean outline) {
        text.setTypeface(fancyFont ? fancy : plain);
        text.setTextSize(size);
        text.setTextAlign(align < 0 ? Paint.Align.LEFT : align == 0 ? Paint.Align.CENTER : Paint.Align.RIGHT);
        y += size * 0.35f;
        if (outline) {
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
        for (int k = 0; k < 4; k++) rect(k % 2 == 0 ? x : x + w - 9, k < 2 ? y : y + h - 9, 9, 9, 0xff7a1f12);
        c.restore();
    }

    static int alpha(int rgb, float a) { return (int) (255 * Math.min(1, Math.max(0, a))) << 24 | rgb & 0xffffff; }
    static int shade(int rgb, float k) {
        return Color.rgb(Math.min(255, (int) ((rgb >> 16 & 255) * k)), Math.min(255, (int) ((rgb >> 8 & 255) * k)), Math.min(255, (int) ((rgb & 255) * k)));
    }
}
