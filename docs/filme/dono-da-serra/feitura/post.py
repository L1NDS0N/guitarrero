"""Acabamento: python post.py [ini fim]  junta v1, v2 e v3, com brilho, grão, faixa de cinema, legenda, cortina e título; grava final/NNNNN.jpg"""
import sys, os, json, numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter
W, H, FPS = 1280, 720, 24
WEB = "@REPO@/web/assets/"
FIM = 44.6; BAR = 62
LEG = [(1.3, 5.25, "Em Pedra do Causo, quando a lua enche, a serra tem dono."), (14.7, 18.35, "Dizem que ele desce pelo mato sem pisar em folha seca."), (20.05, 21.35, "Quase nunca."),
       (30.6, 32.45, "Nenzinha! Isso foi lobisomem?"), (32.75, 35.9, "Foi não, Zefinha. É Tião afinando a guitarra."), (37.55, 39.5, "Pois hoje afinou melhor do que ontem.")]
suave = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
F = ImageFont.truetype(WEB + "GermaniaOne-Regular.ttf", 32)
F2 = ImageFont.truetype(WEB + "GermaniaOne-Regular.ttf", 34)
def cortina(p, t):
    """Duas bandas de veludo com franja de ouro. p: 0 aberta, 1 fechada. Devolve cor e máscara."""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); x = x + .5; out = np.zeros((H, W, 3), np.float32); al = np.zeros((H, W), np.float32)
    for lado in (0, 1):
        q = x if lado == 0 else W - x; v = y / H
        beira = (W / 2 + 6) * p - 70 * (1 - p) - 46 * np.sin(np.pi * v) * np.sin(np.pi * p) * (.6 + .4 * v) + 5 * np.sin(v * 7 + t * 5) * (p < .999)
        u = q / np.maximum(beira, 1); on = np.clip(beira - q + .5, 0, 1) * (beira > 1); n = 8
        f = u * n + .10 * np.sin(v * 5 + lado); s = np.sin(f * 2 * np.pi); c = np.cos(f * 2 * np.pi)
        luz = .40 + .34 * c + .16 * s + .10 * np.sin(f * 4 * np.pi + 1); luz = np.clip(luz, .04, 1) * (1 - .35 * v) * (.75 + .25 * np.sin(np.pi * np.clip(u, 0, 1)))
        cor = np.stack([.74 * luz + .10 * luz ** 5, .055 * luz + .07 * luz ** 5, .05 * luz + .05 * luz ** 5], -1)
        ouro = np.stack([.86 * luz + .22, .60 * luz + .12, .16 * luz + .02], -1) * (.7 + .3 * np.sin(y * .9 + q * .25))[..., None]
        fr = np.clip(1 - abs(beira - q - 9) / 7, 0, 1) > .15; cor = np.where(fr[..., None], ouro, cor)
        ba = (y > H - BAR - 34) & (y < H - BAR - 6); cor = np.where(ba[..., None], ouro * (.75 + .25 * np.sin(q * 1.3))[..., None], cor)
        out = out * (1 - on[..., None]) + cor * on[..., None]; al = np.maximum(al, on)
    return out, al
def quadro(t):
    f = int(round(t * FPS))
    if t < 10: im = Image.open(f"v1/{f:05d}.png")
    elif t < 30: im = Image.open(f"v2/{f:05d}.png")
    else: im = Image.open(f"v3/{min(1002, 720 + (f - 720) // 2 * 2):05d}.png")
    return im.convert("RGB")
LOGO = None
def faz(f):
    global LOGO
    t = f / FPS; im = quadro(min(t, 41.7))
    if im.size != (W, H):
        im = im.resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6, 55, 2))
    a = np.asarray(im).astype(np.float32) / 255
    # brilho em volta do que é claro
    l = np.clip(a.max(-1, keepdims=True) - .72, 0, 1) / .28; b = a * l
    p = b[::4, ::4]; g = sum(np.stack([gaussian_filter(p[..., c], s) for c in range(3)], -1) * k for s, k in ((3, .30), (10, .30), (26, .25)))
    g = np.asarray([np.asarray(Image.fromarray(g[..., c]).resize((W, H), Image.BICUBIC)) for c in range(3)]).transpose(1, 2, 0)
    a = 1 - (1 - a) * (1 - np.clip(g * (.85 if t < 10 else .7), 0, 1))
    y, x = np.mgrid[0:H, 0:W]; r = np.hypot((x - W / 2) / W, (y - H / 2) / H * .8); a *= (1 - .75 * np.clip(r - .22, 0, 1) ** 1.6)[..., None]
    a = np.clip(a, 0, 1); a = a + .045 * (a - .5) * 4 * a * (1 - a)                      # um pouco mais de contraste
    if 9.86 < t < 10.12: a = a * float(np.clip(abs(t - 10.0) / .14, .0, 1)) ** .7
    a += np.random.default_rng(f).normal(0, .014, (H, W, 1)) * (1 - .5 * a)
    pc = 1 - float(suave(.35, 2.1, t)) if t < 3 else float(suave(39.9, 41.25, t))
    if pc > 0: c, al = cortina(pc, t); a = a * (1 - al[..., None]) + c * al[..., None]
    a[:BAR] = 0; a[H - BAR:] = 0
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); d = ImageDraw.Draw(im)
    for i, j, s in LEG:
        if i <= t < j:
            w = d.textlength(s, font=F); d.text(((W - w) / 2, H - BAR + 10), s, font=F, fill=(244, 226, 178))
    if t > 41.2:                                                    # título na cortina
        if LOGO is None:
            q = json.load(open(WEB + "hd.json"))["pos"]["LOGO"]; LOGO = Image.open(WEB + "hd.webp").convert("RGBA").crop((q[0], q[1], q[0] + q[2], q[1] + q[3]))
        k = float(suave(41.25, 41.8, t)); s = (.86 + .14 * k) * .78; L = LOGO.resize((int(LOGO.width * s), int(LOGO.height * s)), Image.LANCZOS)
        som = Image.new("RGBA", (W, H), (0, 0, 0, 0)); m = L.split()[3].point(lambda v: int(v * k * .75)); som.paste((10, 0, 0, 255), ((W - L.width) // 2 + 4, 236 + 10), m); som = som.filter(ImageFilter.GaussianBlur(9)); im = Image.alpha_composite(im.convert("RGBA"), som)
        L.putalpha(L.split()[3].point(lambda v: int(v * k))); lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); lay.paste(L, ((W - L.width) // 2, 236)); im = Image.alpha_composite(im, lay).convert("RGB"); d = ImageDraw.Draw(im)
        s = "O dono da serra"; w = d.textlength(s, font=F2); c = tuple(int(v * k + 60 * (1 - k)) for v in (250, 226, 160)); d.text(((W - w) / 2 + 2, 452), s, font=F2, fill=(40, 4, 4)); d.text(((W - w) / 2, 450), s, font=F2, fill=c)
    e = float(np.clip((FIM - t) / .7, 0, 1) * np.clip(t / .3, 0, 1))
    if e < 1: im = Image.fromarray((np.asarray(im) * e).astype(np.uint8))
    im.save(f"final/{f:05d}.jpg", quality=95, subsampling=0)
if __name__ == "__main__":
    os.makedirs("final", exist_ok=True); fs = [int(v) for v in sys.argv[2:]] if len(sys.argv) > 1 and sys.argv[1] == "so" else range(0, int(FIM * FPS))
    with ProcessPoolExecutor(4) as ex: list(ex.map(faz, fs, chunksize=4))
