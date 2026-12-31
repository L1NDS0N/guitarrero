package android.graphics;
public class Paint {
    public static final int ANTI_ALIAS_FLAG = 1;
    public enum Style { FILL, STROKE }
    public enum Align { LEFT, CENTER, RIGHT }
    public enum Join { ROUND }
    int color = 0xff000000; float stroke = 1, size = 12; Style style = Style.FILL; Align align = Align.LEFT; boolean add, clear; LightingColorFilter filter; Typeface face;
    public Paint() { }
    public Paint(int flags) { }
    public void setXfermode(PorterDuffXfermode x) { add = x != null && x.mode == PorterDuff.Mode.ADD; clear = x != null && x.mode == PorterDuff.Mode.CLEAR; }
    public void setFilterBitmap(boolean b) { }
    public void setColorFilter(LightingColorFilter f) { filter = f; }
    public void setAlpha(int a) { color = color & 0xffffff | a << 24; }
    public void setColor(int c) { color = c; }
    public void setStyle(Style s) { style = s; }
    public void setStrokeWidth(float w) { stroke = w; }
    public void setStrokeJoin(Join j) { }
    public void setTypeface(Typeface t) { face = t; }
    public void setTextSize(float s) { size = s; }
    public void setTextAlign(Align a) { align = a; }
    java.awt.Font font() { return face.font.deriveFont(size); }
    public float measureText(String s) { return (float) font().getStringBounds(s, new java.awt.font.FontRenderContext(null, true, true)).getWidth(); }
}
