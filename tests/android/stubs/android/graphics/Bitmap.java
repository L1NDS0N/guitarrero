package android.graphics;
import java.awt.image.BufferedImage;
public class Bitmap {
    public enum Config { ARGB_8888 }
    public final BufferedImage img;
    public Bitmap(BufferedImage i) { img = new BufferedImage(i.getWidth(), i.getHeight(), BufferedImage.TYPE_INT_ARGB); img.createGraphics().drawImage(i, 0, 0, null); }
    public static Bitmap createBitmap(int w, int h, Config c) { return new Bitmap(new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB)); }
    public static Bitmap createBitmap(int[] px, int w, int h, Config c) { Bitmap b = createBitmap(w, h, c); b.img.setRGB(0, 0, w, h, px, 0, w); return b; }
    private BufferedImage lit; private int mul;
    /** Com o filtro de cor; guardado, porque a mesma folha é desenhada muitas vezes por quadro. */
    BufferedImage lit(int m) {
        if (lit == null || mul != m) lit = new java.awt.image.RescaleOp(new float[] {(m >> 16 & 255) / 255f, (m >> 8 & 255) / 255f, (m & 255) / 255f, 1}, new float[4], null).filter(img, null);
        mul = m;
        return lit;
    }
    public void eraseColor(int c) { for (int y = 0; y < img.getHeight(); y++) for (int x = 0; x < img.getWidth(); x++) img.setRGB(x, y, c); }
    public int getWidth() { return img.getWidth(); }
    public int getHeight() { return img.getHeight(); }
    public void setPixels(int[] px, int off, int stride, int x, int y, int w, int h) { img.setRGB(x, y, w, h, px, off, stride); lit = null; }
    public void getPixels(int[] px, int off, int stride, int x, int y, int w, int h) { img.getRGB(x, y, w, h, px, off, stride); }
}
