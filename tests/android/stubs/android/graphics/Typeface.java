package android.graphics;
public class Typeface {
    public final java.awt.Font font;
    public Typeface(java.io.File f) throws Exception { font = java.awt.Font.createFont(java.awt.Font.TRUETYPE_FONT, f); }
}
