package android.graphics;
import java.awt.AlphaComposite; import java.awt.BasicStroke; import java.awt.Composite; import java.awt.CompositeContext; import java.awt.Graphics2D; import java.awt.RenderingHints; import java.awt.Shape;
import java.awt.geom.*;
import java.awt.image.*;
import java.util.ArrayDeque;
/** O bastante de android.graphics, em cima do Java2D, para desenhar o jogo sem aparelho. */
public class Canvas {
    private Graphics2D g;
    private final ArrayDeque<Graphics2D> stack = new ArrayDeque<>();
    public Canvas(Bitmap b) { this(b.img); }
    public Canvas(BufferedImage i) { g = i.createGraphics(); g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON); }
    public int depth() { return stack.size(); }
    public int save() { stack.push(g); g = (Graphics2D) g.create(); return 0; }
    public void restore() { g = stack.pop(); }
    public void translate(float x, float y) { g.translate(x, y); }
    public void scale(float x, float y) { g.scale(x, y); }
    public void rotate(float d) { g.rotate(Math.toRadians(d)); }
    public boolean clipRect(float l, float t, float r, float b) { g.clip(new Rectangle2D.Float(l, t, r - l, b - t)); return true; }
    public boolean clipPath(Path p) { g.clip(p.p); return true; }
    private void ink(Paint p) { g.setComposite(p.clear ? AlphaComposite.Clear : AlphaComposite.SrcOver); g.setColor(new java.awt.Color(p.color, true)); g.setStroke(new BasicStroke(p.stroke, BasicStroke.CAP_BUTT, BasicStroke.JOIN_ROUND)); }
    public void drawRect(float l, float t, float r, float b, Paint p) { ink(p); g.fill(new Rectangle2D.Float(l, t, r - l, b - t)); }
    public void drawRoundRect(RectF r, float x, float y, Paint p) { ink(p); Shape s = new RoundRectangle2D.Float(r.left, r.top, r.right - r.left, r.bottom - r.top, x * 2, y * 2); if (p.style == Paint.Style.STROKE) g.draw(s); else g.fill(s); }
    public void drawCircle(float x, float y, float r, Paint p) { ink(p); Shape s = new Ellipse2D.Float(x - r, y - r, r * 2, r * 2); if (p.style == Paint.Style.STROKE) g.draw(s); else g.fill(s); }
    public void drawLine(float a, float b, float c, float d, Paint p) { ink(p); g.draw(new Line2D.Float(a, b, c, d)); }
    public void drawPath(Path s, Paint p) { ink(p); g.fill(s.p); }
    public void drawText(String s, float x, float y, Paint p) {
        ink(p);
        float w = p.measureText(s);
        Shape o = p.font().createGlyphVector(new java.awt.font.FontRenderContext(null, true, true), s).getOutline(p.align == Paint.Align.LEFT ? x : p.align == Paint.Align.CENTER ? x - w / 2 : x - w, y);
        if (p.style == Paint.Style.STROKE) g.draw(o); else g.fill(o);
    }
    public void drawBitmap(Bitmap b, float x, float y, Paint p) { g.setComposite(AlphaComposite.SrcOver); g.drawImage(b.img, (int) x, (int) y, null); }
    public void drawBitmap(Bitmap b, Rect s, RectF d, Paint p) {
        if (s == null) s = new Rect(0, 0, b.img.getWidth(), b.img.getHeight());
        float al = (p.color >>> 24) / 255f;
        g.setComposite(p.add ? new Add(al) : AlphaComposite.getInstance(AlphaComposite.SRC_OVER, al));
        AffineTransform t = AffineTransform.getTranslateInstance(d.left, d.top);
        t.scale((d.right - d.left) / (double) s.width(), (d.bottom - d.top) / (double) s.height());
        g.drawImage((p.filter == null ? b.img : b.lit(p.filter.mul)).getSubimage(s.left, s.top, s.width(), s.height()), t, null);
    }
    private static final class Add implements Composite, CompositeContext {
        final float al;
        Add(float a) { al = a; }
        public CompositeContext createContext(ColorModel s, ColorModel d, RenderingHints h) { src = s; dst = d; return this; }
        ColorModel src, dst;
        public void dispose() { }
        public void compose(Raster s, Raster in, WritableRaster out) {
            Object a = null, b = null;
            for (int y = 0; y < Math.min(s.getHeight(), in.getHeight()); y++) for (int x = 0; x < Math.min(s.getWidth(), in.getWidth()); x++) {
                a = s.getDataElements(x + s.getMinX(), y + s.getMinY(), a); b = in.getDataElements(x + in.getMinX(), y + in.getMinY(), b);
                int p = src.getRGB(a), q = dst.getRGB(b), v = 0xff000000;
                float k = (p >>> 24) / 255f * al;
                for (int i = 0; i < 24; i += 8) v |= Math.min(255, (q >> i & 255) + (int) ((p >> i & 255) * k)) << i;
                out.setDataElements(x + out.getMinX(), y + out.getMinY(), dst.getDataElements(v, null));
            }
        }
    }
}
