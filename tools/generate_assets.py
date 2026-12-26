#!/usr/bin/env python3
"""Gera toda a arte (xilogravura/cordel), grava .TIM, TEX.PAK e assets_gen.h."""
import json
import math
import random
import struct
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

from common import LEADIN_MS, ROOT
from sculpt import Layers, blur, face, fire_rgba, lathe, light, noise, strands

from tim import Vram, rgb555

INK = (26, 16, 14)
CREAM = (240, 218, 172)
RUST = (178, 52, 28)
FIRE = [(255, 244, 170), (255, 196, 60), (250, 120, 20), (200, 48, 12)]
FONT = str(ROOT / "assets/raw/Sancreek-Regular.ttf")       # tipo de madeira: logo e títulos
FONT_ALT = str(ROOT / "assets/raw/GermaniaOne-Regular.ttf")     # L e 1 mais legíveis
FONT_TEXT = str(ROOT / "assets/raw/NewRocker-Regular.ttf")   # texto miúdo
SS = 6                                   # fator de supersampling


def canvas(w, h):
    im = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def finish(im, w, h):
    """Reduz com alfa pré-multiplicado para não criar bordas escuras."""
    a = np.asarray(im).astype(np.float32)
    a[..., :3] *= a[..., 3:] / 255
    chans = [np.asarray(Image.fromarray(a[..., i]).resize((w, h), Image.Resampling.BOX)) for i in range(4)]
    o = np.stack(chans, -1)
    o[..., :3] = o[..., :3] / np.maximum(o[..., 3:], 1) * 255
    return Image.fromarray(o.clip(0, 255).astype(np.uint8), "RGBA")


def spline(pts, closed=True, n=10):
    out, m = [], len(pts)
    for i in range(m if closed else m - 1):
        g = (lambda k: pts[k % m]) if closed else (lambda k: pts[min(max(k, 0), m - 1)])
        p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2)
        for s in range(n):
            t = s / n
            out.append(tuple(.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t
                                   + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t ** 3) for a in (0, 1)))
    return out


class Pen:
    """Desenha em coordenadas lógicas (0..w, 0..h) sobre a tela ampliada."""

    def __init__(self, w, h, lw=None, lh=None):
        self.w, self.h = w, h
        self.im, self.d = canvas(w, h)
        self.kx, self.ky = w * SS / (lw or w), h * SS / (lh or h)

    def p(self, pts):
        return [(x * self.kx, y * self.ky) for x, y in pts]

    def poly(self, pts, fill):
        self.d.polygon(self.p(pts), fill=fill)

    def blob(self, pts, fill):
        self.d.polygon(self.p(spline(pts)), fill=fill)

    def ell(self, x, y, rx, ry, fill):
        self.d.ellipse([(x - rx) * self.kx, (y - ry) * self.ky, (x + rx) * self.kx, (y + ry) * self.ky], fill=fill)

    def limb(self, pts, w0, w1, fill, smooth=True):
        """Traço que afina de w0 até w1."""
        q = spline(pts, False, 12) + [pts[-1]] if smooth else pts
        for i, (x, y) in enumerate(q):
            r = (w0 + (w1 - w0) * i / max(1, len(q) - 1)) / 2
            self.ell(x, y, r, r, fill)
            if i:
                a, b = q[i - 1], (x, y)
                dx, dy = b[0] - a[0], b[1] - a[1]
                l = math.hypot(dx, dy) or 1
                nx, ny = -dy / l * r, dx / l * r
                self.poly([(a[0] + nx, a[1] + ny), (b[0] + nx, b[1] + ny), (b[0] - nx, b[1] - ny), (a[0] - nx, a[1] - ny)], fill)

    def flame(self, x, y, w, h, seed, lean=0.0):
        """Labareda recortada em camadas, como carimbo de cordel."""
        r = random.Random(seed)
        for k, c in enumerate(reversed(FIRE)):
            s = 1 - k * .23
            pts = [(x - w * .5 * s, y)]
            n = 5
            for i in range(n):
                u = (i + .5) / n
                top = (1 - abs(u - .5) * 1.3) * h * s * r.uniform(.75, 1.1)
                pts += [(x + (u - .5) * w * s + lean * top, y - top),
                        (x + (u - .5 + .5 / n) * w * s + lean * top * .4, y - top * .42)]
            pts[-1] = (x + w * .5 * s, y)
            self.poly(pts, c)

    def done(self):
        return finish(self.im, self.w, self.h)


class Sculpt(Pen):
    """Pen em camadas: cada flush() esculpe o que foi desenhado desde o anterior."""

    def __init__(self, w, h, lw=None, lh=None):
        super().__init__(w, h, lw, lh)
        self.L = Layers(w * SS, h * SS)

    def flush(self, r, **kw):
        self.L.add(self.im, r * SS, **kw)
        self.im, self.d = canvas(self.w, self.h)

    def fire(self, x, y, w, h, seed, phase=0., lean=0., ang=0):
        f = fire_rgba(int(w * SS), int(h * SS), seed, phase, lean)
        pad = Image.new("RGBA", (f.width * 3, f.height * 3))
        pad.paste(f, (f.width, f.height))
        pad = pad.rotate(ang, Image.Resampling.BICUBIC, center=(f.width * 1.5, f.height * 1.5))
        ox, oy = int(x * SS - f.width * 1.5), int(y * SS - f.height * 1.5)
        full = Image.new("RGBA", self.im.size)
        full.paste(pad, (ox, oy))
        self.L.add(full, 1, lit=False, contact=0)

    def grain(self, seed, ang, fine=2.2, length=14):
        return strands(self.h * SS, self.w * SS, seed, ang, fine * SS / 4, length * SS / 4)

    def done(self):
        return finish(self.L.image(), self.w, self.h)


CROPS = {}                  # bicho -> (x, y, w, h do recorte, largura e altura do desenho inteiro)
HD = 1                      # hd_atlas.py aumenta: os desenhos da web saem maiores que os do disco
V = Vram()
MANIFEST = {}


RECORD = None               # nos processos auxiliares, só anota o que seria alocado


def section(job):
    """Desenha uma seção num processo à parte e devolve os sprites prontos."""
    global RECORD
    RECORD = []
    globals()[job[0]](*job[1:])
    return RECORD


def add(name, img, **kw):
    if RECORD is not None:
        RECORD.append((name, img, kw))
        return
    MANIFEST[name] = img
    if "crop" in kw:
        CROPS[name] = kw.pop("crop")
    V.add(name, img, **kw)


# ---------------------------------------------------------------- notas e esteira
LANES = [(20, 190, 60), (225, 35, 35), (250, 205, 20), (35, 95, 240), (250, 125, 15), (150, 45, 225)]
SPECTRAL = (90, 215, 255)


def mix(a, b, t):
    return tuple(int(x + (y - x) * t) for x, y in zip(a, b))


DOME = lambda a: (lambda t: a * math.sqrt(max(0, 1 - (t * .93) ** 2)))
FLAT = lambda a: (lambda t: a)
RING = lambda a: (lambda t: a * math.sin(math.pi * t))


def small(im, w=64, h=32):
    return finish(im, w, h)


def gem(color, hopo=False, star=False):
    """Botão torneado: aro cromado, cúpula de acrílico e pino de metal."""
    hot = mix(color, (255, 255, 255), .15)
    if hopo:
        core = [(0, .40, DOME(.42), (255, 255, 255), 0, .9), (.40, .50, FLAT(.3), mix(color, (255, 255, 255), .75), 0, 0)]
    else:
        core = [(0, .27, DOME(.46), (250, 250, 255), 1, .8), (.27, .34, FLAT(.28), (18, 14, 14), 0, 0), (.34, .50, FLAT(.32), color, 0, .5)]
    im = lathe(64, 32, core + [(.50, .75, lambda t: .32 * math.sqrt(1 - (t * .95) ** 2) + .02, hot, 0, .9),
                               (.75, .81, FLAT(.02), (14, 10, 12), 0, 0), (.81, .97, RING(.17), (235, 235, 245), 1, .5),
                               (.97, 1, FLAT(0), (12, 10, 12), 0, 0)])
    if hopo:                                               # núcleo aceso
        g = Image.new("RGBA", im.size, (255, 255, 255, 0))
        y, x = np.mgrid[-1:1:im.height * 1j, -1:1:im.width * 1j]
        g.putalpha(Image.fromarray(((1 - np.hypot(x, y) / .56).clip(0, 1) ** .55 * 255).astype(np.uint8)))
        im = Image.alpha_composite(im, g)
    if star:
        q = Pen(64, 32, 128, 64)
        for k, c in ((1.12, (30, 20, 24)), (1, (255, 250, 232))):
            q.poly([(64 + 46 * k * (1 if i % 2 == 0 else .42) * math.cos(i * math.pi / 5 - math.pi / 2),
                     30 + 21 * k * (1 if i % 2 == 0 else .42) * math.sin(i * math.pi / 5 - math.pi / 2)) for i in range(10)], c)
        q.ell(64, 29, 10, 4.4, color)
        im = Image.alpha_composite(im, q.im)
    return small(im)


def target(color, on):
    c = mix(color, (255, 255, 255), .25) if on else mix(color, (30, 20, 16), .18)
    core = ([(0, .52, DOME(.2), mix(color, (255, 255, 255), .8), 0, .9)] if on else
            [(0, .24, DOME(.3), (190, 128, 84), 1, .6), (.24, .52, lambda t: -.12 + .1 * t, mix(color, (0, 0, 0), .8), 0, .2)])
    return small(lathe(64, 32, core + [(.52, .58, FLAT(0), (12, 8, 8), 0, 0), (.58, .86, RING(.24), c, .25 if not on else 0, .9),
                                       (.86, .97, RING(.09), (214, 140, 84), 1, .5), (.97, 1, FLAT(0), (10, 8, 8), 0, 0)]))


def make_notes():
    for i, c in enumerate(LANES):
        add(f"GEM{i}", gem(c))
    for i, c in enumerate(LANES):
        add(f"HOPO{i}", gem(c, hopo=True))
    for i, c in enumerate(LANES):
        add(f"STARGEM{i}", gem(c, star=True))
    add("GEM_SP", gem(SPECTRAL))
    add("HOPO_SP", gem(SPECTRAL, hopo=True))
    for i, c in enumerate(LANES):
        add(f"TARGET{i}", target(c, False))
    for i, c in enumerate(LANES):
        add(f"TARGET_ON{i}", target(c, True))


def tile_noise(h, w, cells, seed):
    """Ruído suave que emenda nos dois eixos."""
    r = np.random.default_rng(seed)
    out, amp = np.zeros((h, w)), 1.0
    for cy, cx in cells:
        g = r.random((cy, cx))
        y, x = np.arange(h) * cy / h, np.arange(w) * cx / w
        y0, x0 = y.astype(int), x.astype(int)
        fy, fx = (y - y0)[:, None], (x - x0)[None]
        fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
        a, b = g[y0][:, x0], g[y0][:, (x0 + 1) % cx]
        c, d = g[(y0 + 1) % cy][:, x0], g[(y0 + 1) % cy][:, (x0 + 1) % cx]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        amp *= .55
    return (out - out.min()) / (out.max() - out.min())


def make_highway():
    H = 128 * HD
    a = tile_noise(H, H, [(2, 26), (4, 52), (8, 90)], 3)          # veio ao comprido
    m = tile_noise(H, H, [(4, 4), (9, 9), (20, 20)], 5)           # queimado
    f = tile_noise(H, H, [(3, 64), (6, 127)], 9)                  # fibras
    y, x = np.mgrid[0:H, 0:H] / HD
    hgt = a * 2.2 + f * 1.6 + np.minimum(1, np.minimum(x % 32, 32 - x % 32) / 2.2) * 3.2
    for cx, cy, r in ((10, 34, 4), (75, 90, 5), (106, 20, 3.4), (46, 70, 3)):       # nós da madeira
        d = np.hypot((x - cx), (y - cy) * .55)
        hgt -= 2 * np.exp(-(d / r) ** 2)
        a = a + .35 * np.sin(d * 1.9) * np.exp(-(d / r / 2.2) ** 2)
    tone = (.42 + .55 * a - .42 * m + .12 * f).clip(.04, 1.1)[..., None]
    alb = np.array([14, 8, 7]) + tone * np.array([112, 66, 38])
    for k in range(4):
        alb[:, k * H // 4:(k + 1) * H // 4] *= (1.0, .86, 1.08, .92)[k]
    img = light(alb, hgt * HD, .55, gloss=.10, amb=.42, moon=.6, shin=14)
    for k in range(0, H, H // 4):
        img[:, k:k + HD] *= .22
    add("WOOD", Image.fromarray(img.clip(0, 255).astype(np.uint8)).convert("RGBA"), dither=True)
    p = Pen(64, 8)                                                # traste de cobre
    for i, c in enumerate([(70, 32, 14), (150, 78, 34), (255, 206, 140), (228, 140, 74), (150, 74, 32), (86, 38, 18), (30, 14, 8)]):
        p.poly([(0, i + .5), (64, i + .5), (64, i + 1.5), (0, i + 1.5)], c)
    add("FRET", p.done())

    # Texturas cinzentas que a luz do cenário colore: tecido com dobras, couro e terra batida
    T = 64 * HD
    y, x = np.mgrid[0:T, 0:T] / HD
    fold = tile_noise(T, T, [(3, 5), (6, 11)], 41)
    weave = .5 + .25 * (np.sin(x * math.pi) + np.sin(y * math.pi))
    gy, gx = np.gradient(blur(np.pad(fold, 8 * HD, mode="wrap"), 2 * HD)[8 * HD:72 * HD, 8 * HD:72 * HD] * 26 * HD)
    cl = 186 + (gx * -34 + gy * -20) + weave * 10 + (tile_noise(T, T, [(32, 32)], 4) - .5) * 26
    add("CLOTH", gray(cl))
    k = tile_noise(T, T, [(13, 13), (29, 29)], 43)
    gy, gx = np.gradient(k * 9 * HD)
    lt = 178 + (gx + gy) * -26 - (abs(k - .5) < .05) * 42
    lt[:, 3 * HD:5 * HD] -= 50
    lt[(y % 4 < 1) & (x >= 2) & (x < 6)] += 60
    add("LEATHER", gray(lt))
    k = tile_noise(T, T, [(5, 5), (16, 16), (40, 40)], 45)
    st = (tile_noise(T, T, [(21, 21)], 46) > .80) * 1.
    gy, gx = np.gradient((k * 10 + st * 2.2) * HD)
    add("DIRT", gray(172 + (gx * -20 - gy * 30) + (k - .5) * 74 + st * 22))


def gray(a):
    a = a.clip(24, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([a, a, a])).convert("RGBA")


# ---------------------------------------------------------------- fogo e brilhos
def ramp(stops, n=16):
    xs = np.linspace(0, 1, n)
    k = np.linspace(0, 1, len(stops))
    return [0] + [rgb555([np.interp(x, k, [s[c] for s in stops]) for c in range(3)]) for x in xs[1:]]


ORANGE = ramp([(0, 0, 0), (120, 20, 0), (230, 80, 6), (255, 150, 26), (255, 214, 90), (255, 250, 210)])
BLUE = ramp([(0, 0, 0), (8, 20, 110), (16, 80, 220), (50, 160, 255), (140, 226, 255), (240, 255, 255)])
VIOLET = ramp([(0, 0, 0), (50, 8, 96), (130, 30, 200), (200, 80, 255), (236, 170, 255), (255, 246, 255)])
GREEN = ramp([(0, 0, 0), (0, 44, 14), (8, 130, 30), (70, 220, 50), (190, 255, 130), (250, 255, 232)])


def flame(w, h, frames, seed, width=.40, base=.03):
    """Quadros da labareda, de 0 a 1."""
    noise = tile_noise(h * 2, w, [(6, 4), (12, 8), (24, 14)], seed)
    y = np.linspace(1, 0, h)[:, None]                             # 1 = topo
    x = np.linspace(-1, 1, w)[None]
    for f in range(frames):
        n = np.roll(noise, -int(f * 2 * h / frames), 0)[:h]
        sway = .14 * np.sin(y * 5 - f * 2 * np.pi / frames) * y
        wid = width * 2 * (1 - y) ** .62 * (.55 + 1.3 * np.minimum(y * 3.2, 1) * .5) + .02
        body = 1 - ((x - sway) / wid) ** 2
        v = body * 1.25 - y * .55 - (n - .35) * (0.55 + 1.5 * y)
        v = (v * (1 - np.exp(-(1 - y) * 14)) * np.minimum(1, (y + base) * 14)).clip(0, 1)
        yield v ** .8


def flame_frames(name, w, h, frames, seed, **kw):
    for f, v in enumerate(flame(w, h, frames, seed, **kw)):
        idx = np.round(v * 15).astype(np.uint8)
        V.add_indexed(f"{name}{f}", idx, ORANGE, 4)
        MANIFEST[f"{name}{f}"] = idx_img(idx, ORANGE)
    for f in range(frames):
        V.alias(f"{name}_SP{f}", f"{name}{f}", BLUE)
    for f in range(frames if name == "HIT" else 0):
        V.alias(f"{name}_RX{f}", f"{name}{f}", VIOLET)
    for f in range(frames if name == "BONFIRE" else 0):
        V.alias(f"{name}_GR{f}", f"{name}{f}", GREEN)


def idx_img(idx, pal):
    lut = np.array([((c & 31) << 3, (c >> 5 & 31) << 3, (c >> 10 & 31) << 3, 255 if c else 0) for c in pal], np.uint8)
    return Image.fromarray(lut[idx], "RGBA")


def make_fire():
    flame_frames("BONFIRE", 64, 96, 6, 21)
    flame_frames("HIT", 48, 64, 4, 33, width=.44)
    y, x = np.mgrid[-1:1:64j, -1:1:64j]
    g = (1 - np.sqrt(x * x + y * y)).clip(0, 1) ** 1.7
    gray = ramp([(0, 0, 0), (255, 255, 255)])
    V.add_indexed("GLOW", np.floor(g * 15 + np.random.default_rng(1).random(g.shape) * (g > .004)).astype(np.uint8), gray, 4)
    y, x = np.mgrid[-1:1:8j, -1:1:8j]
    V.add_indexed("SPARK", np.round((1 - np.sqrt(x * x + y * y)).clip(0, 1) ** .8 * 15).astype(np.uint8), gray, 4)
    make_eyes()


def make_eyes():
    p = Pen(48, 12, 96, 24)                                       # par de olhos
    for cx in (26, 70):
        p.blob([(cx - 18, 14), (cx, 3), (cx + 18, 10), (cx, 21)], (255, 190, 40))
        p.ell(cx, 12, 5, 9, (255, 255, 235))
    add("EYES", p.done(), additive=True)


# ---------------------------------------------------------------- assombrações
FUR, HIDE = (78, 56, 46), (58, 42, 38)


GAIT = {"MULA": 4, "BOITATA": 4, "LOBO": 6, "CURUPIRA": 4, "CAIPORA": 4}   # quadros por ciclo de passos (o que cabe na VRAM)


def foot(t, phase, reach, lift, duty):
    """Pé no ciclo: apoiado, recua por igual com o chão; no ar, volta à frente num arco. (dx, altura)"""
    u = (t + phase) % 1
    if u < duty:
        return reach * (1 - 2 * u / duty), 0
    v = (u - duty) / (1 - duty)
    return reach * (1 - 2 * (v * v * (3 - 2 * v))) * -1, lift * math.sin(math.pi * v)


def knee(a, c, l1, l2, side):
    """Joelho entre o quadril e o pé (dois ossos); side = para que lado dobra."""
    dx, dy = c[0] - a[0], c[1] - a[1]
    d = min(math.hypot(dx, dy), l1 + l2 - .3)
    k = (d * d + l1 * l1 - l2 * l2) / (2 * d)
    h = math.sqrt(max(0, l1 * l1 - k * k)) * side
    d0 = math.hypot(dx, dy)
    return a[0] + (dx * k + dy * h) / d0, a[1] + (dy * k - dx * h) / d0


def mula(t):
    p = Sculpt(124, 92)
    b = -2.5 + 2.5 * math.cos((t - .25) * 2 * math.pi)
    legs = []                                                     # galope: as de trás quase juntas, depois as da frente
    for hx, hy, ph, sd in ((36, 56, 0, -1), (41, 56, .10, -1), (82, 55, .48, 1), (78, 56, .58, 1)):
        dx, up = foot(t, ph, 20, 13, .40)
        c = (hx + dx, 84 - up)
        legs.append(((hx, hy), knee((hx, hy + b), c, 17, 19, sd), c))
    gr = p.grain(5, .25, 1.8, 9)

    def leg(i, col):
        a, k, c = legs[i]
        a, k = (a[0], a[1] + b), k
        p.limb([a, k], 15 if i < 2 else 13, 7, col)
        p.limb([k, c], 6.6, 4.2, col)
        p.ell(k[0], k[1], 4, 4, col)
        p.flush(3.2, grain=gr, bump=2)
        d = 1 if c[0] >= k[0] else -1
        p.poly([(c[0] - 3.2, c[1] - 1), (c[0] + 3.2, c[1] - 1), (c[0] + 4 + d, c[1] + 5), (c[0] - 4 + d, c[1] + 5)], (70, 62, 60))
        p.flush(1.6, gloss=.4)
    for i in (0, 2):
        leg(i, HIDE)
    p.fire(15, 47 + b, 22, 34, 40, t, 0, 62)                  # rabo de fogo
    p.blob([(22, 45 + b), (38, 36 + b), (60, 41 + b), (82, 37 + b), (93, 46 + b), (86, 61 + b), (64, 61 + b), (40, 65 + b), (24, 58 + b)], FUR)
    p.flush(8, grain=gr, bump=2, gloss=.12)
    p.ell(35, 50 + b, 13, 13, FUR)                                # garupa e paleta
    p.flush(6, grain=gr, bump=2, contact=.12, gloss=.10)
    p.ell(82, 49 + b, 11, 12, FUR)
    p.flush(5, grain=gr, bump=2, contact=.12, gloss=.10)
    p.limb([(82, 48 + b), (94, 37 + b), (101, 26 + b)], 24, 14, FUR)
    p.flush(5, grain=p.grain(6, .9, 1.8, 9), bump=2, contact=.2)
    for i in (1, 3):
        leg(i, FUR)
    p.ell(102, 25 + b, 7.6, 3.6, (190, 30, 10))                   # corte do pescoço em brasa
    p.ell(102, 24.6 + b, 6, 2.4, (255, 190, 70))
    p.flush(1, lit=False, contact=0)
    p.fire(100, 9 + b, 34, 36, 7, t, -.55, 18)
    return p.done()


def boitata(f):
    p = Sculpt(124, 60)
    ph = f * math.pi / 2
    pts = [(x, 36 + (12 - x * .04) * math.sin(x * .075 - ph)) for x in range(8, 102, 3)]
    for i in range(3, len(pts) - 2, 3):                           # crista de labaredas
        x, y = pts[i]
        p.fire(x - 2, y - 11, 15, 21, i * 7, f / 4 + i * .13, -.7)
    p.limb(pts, 4, 18, (255, 120, 26), False)
    sc = np.sin(np.mgrid[0:60 * SS, 0:124 * SS][1] * 1.0 / SS * 2.1 + np.mgrid[0:60 * SS, 0:124 * SS][0] / SS * 1.4)
    sc2 = np.sin(np.mgrid[0:60 * SS, 0:124 * SS][1] * 1.0 / SS * 2.1 - np.mgrid[0:60 * SS, 0:124 * SS][0] / SS * 1.4)
    scale = ((sc * sc2) * .5 + .5) ** .6
    p.flush(5, grain=scale, bump=4, gloss=.5, amb=.52)
    p.limb([(x, y + 3.2) for x, y in pts], 1.4, 6, (255, 226, 120), False)
    p.flush(3, amb=.75, contact=0)
    hx, hy = pts[-1]
    p.blob([(hx - 6, hy + 2), (hx + 6, hy + 4), (hx + 18, hy + 8), (hx + 10, hy + 11), (hx - 2, hy + 10)], (214, 70, 14))
    p.flush(3, gloss=.3, amb=.4)
    p.poly([(hx + 9, hy + 1), (hx + 11, hy + 8), (hx + 13, hy + 1)], (255, 246, 220))
    p.poly([(hx + 14, hy + 1), (hx + 15.4, hy + 6), (hx + 17, hy + 1)], (255, 246, 220))
    p.flush(1, amb=.8)
    p.blob([(hx - 8, hy - 9), (hx + 3, hy - 13), (hx + 12, hy - 9), (hx + 21, hy - 3), (hx + 18, hy + 3), (hx + 4, hy + 4), (hx - 6, hy + 6)], (255, 110, 22))
    p.flush(5, grain=scale, bump=4, gloss=.6, amb=.46)
    p.ell(hx + 6, hy - 4.6, 4.6, 4, (60, 14, 4))
    p.ell(hx + 6, hy - 4.6, 3.8, 3.3, (255, 255, 170))
    p.ell(hx + 6.8, hy - 4.6, 1.1, 3, (20, 6, 2))
    p.flush(1, lit=False, contact=0)
    return p.done()


def lobisomem(t):
    p = Sculpt(76, 108)
    w = t * 2 * math.pi
    h = 1.5 + 1.5 * math.cos(2 * w - .9)                          # o peso cai a cada passo
    g1, g2 = p.grain(8, 1.3, 1.9, 12), p.grain(9, .7, 1.9, 12)
    kw = dict(grain=g1, bump=4)

    def claw(x, y):
        for k in (-4, -1.3, 1.3, 4):
            p.limb([(x + k * .7, y - 2), (x + k * 1.2, y + 4)], 2.8, 2, HIDE)
        p.flush(1.4, **kw)
        for k in (-4, -1.3, 1.3, 4):
            p.poly([(x + k * 1.2 - 1, y + 3), (x + k * 1.2 + 1, y + 3), (x + k * 1.5, y + 10)], (222, 208, 180))
        p.flush(.8, amb=.4)
    sw = math.cos(w)                                              # os braços pendem e vão ao contrário das pernas
    hand = (55 + 9 * sw, 73 + h - 3 * abs(sw))
    p.limb([(46, 36 + h), (58 + 4 * sw, 53 + h), hand], 13, 7, HIDE)
    p.flush(4, **kw); claw(hand[0], hand[1] + 2)
    for a, ph, col in (((41, 60 + h), .5, HIDE), ((32, 60 + h), 0, FUR)):
        dx, up = foot(t, ph, 15, 9, .6)
        c = (36 + dx, 102 - up)
        k = knee(a, (c[0] - 5, c[1] - 11), 21, 19, -1)
        p.limb([a, k], 21, 11, col)
        p.limb([k, (c[0] - 5, c[1] - 11)], 10, 7, col)            # jarrete alto, de bicho
        p.limb([(c[0] - 5, c[1] - 11), c], 7, 6, col)
        p.flush(5, **kw)
        p.blob([(c[0] - 7, c[1] + 5), (c[0] - 4, c[1] - 2), (c[0] + 5, c[1] - 1), (c[0] + 12, c[1] + 5)], col)
        p.flush(2, **kw)
    p.blob([(17, 44 + h), (25, 25 + h), (44, 21 + h), (57, 34 + h), (52, 54), (43, 71), (26, 69), (17, 58)], FUR)
    r = random.Random(2)
    for i in range(26):                                           # pelo eriçado nas costas
        t = i / 26
        x, y = 30 - 13 * math.sin(t * 2.6), 22 + t * 46 + h
        p.poly([(x + 5, y - 3), (x - r.uniform(4, 9), y - r.uniform(1, 5)), (x + 5, y + 4)], FUR)
    p.flush(8, **kw)
    p.blob([(36, 34 + h), (52, 36 + h), (50, 52), (42, 62), (33, 52)], (120, 84, 62))    # peito
    p.flush(5, grain=g2, bump=3, contact=.1)
    hand = (20 - 9 * sw, 77 + h - 3 * abs(sw))
    p.limb([(26, 38 + h), (15 - 4 * sw, 58 + h), hand], 15, 8, FUR)
    p.flush(4, **kw); claw(hand[0], hand[1] + 3)
    p.poly([(41, 16 + h), (38, -1 + h), (51, 10 + h)], HIDE)
    p.poly([(51, 11 + h), (55, -2 + h), (60, 13 + h)], HIDE)
    p.flush(2, **kw)
    p.blob([(58, 23 + h), (73, 27 + h), (70, 31 + h), (56, 32 + h)], HIDE)                # queixo
    p.flush(2, **kw)
    p.blob([(37, 20 + h), (44, 9 + h), (55, 8 + h), (62, 14 + h), (74, 18 + h), (74, 23 + h), (60, 27 + h), (48, 32 + h), (38, 28 + h)], FUR)
    p.flush(4.5, grain=g2, bump=3.4)
    p.ell(73.4, 19 + h, 2.4, 2, (20, 14, 16))
    p.flush(1, gloss=.8)
    for k in range(4):
        p.poly([(61 + k * 3.2, 24 + h), (63.6 + k * 3.2, 23.4 + h), (62.4 + k * 3.2, 29 + h)], (244, 234, 208))
    p.flush(.8, amb=.6, contact=0)
    p.ell(57, 16.4 + h, 4.6, 3.2, (150, 20, 0))
    p.ell(57, 16.4 + h, 3.2, 2.1, (255, 196, 40))
    p.ell(57.6, 16.4 + h, 1, 1.9, (40, 4, 0))
    p.flush(1, lit=False, contact=0)
    return p.done()


def curupira(t):
    p = Sculpt(56, 68)
    w = t * 2 * math.pi
    s, b = math.sin(w), 1.6 * math.cos(2 * w) - 1
    sk, dk = (150, 84, 48), (120, 66, 38)
    kw = dict(grain=noise(68 * SS, 56 * SS, [(20, 18), (60, 50)], 3), bump=1.2, gloss=.18)
    for hx, ph, col in ((30, .5, dk), (25, 0, sk)):               # pés virados para trás
        dx, up = foot(t, ph, 9, 7, .5)
        x, y = 30 + dx, 63 - up
        p.limb([(hx, 46), knee((hx, 46), (x, y), 10, 10, -1), (x, y)], 9, 5.4, col)
        p.flush(3, **kw)
        p.blob([(x + 3, y - 2), (x + 3, y + 4), (x - 12, y + 4.4), (x - 13, y + 2), (x - 4, y - 1)], col)
        p.flush(2, **kw)
    p.limb([(20, 36), (11 - 3 * s, 43), (13 + 5 * s, 50 - 2 * abs(s))], 6, 4.6, dk)
    p.flush(2, **kw)
    p.blob([(18, 35), (27, 31), (37, 35), (35, 47), (27, 52), (19, 47)], sk)
    p.flush(4.5, **kw)
    r = random.Random(4)
    for i in range(16):                                           # tanga de folhas
        x = 18 + i * 1.2
        p.poly([(x - 1.6, 46), (x + 1.6, 46), (x + r.uniform(-2, 2), 56 + r.uniform(-2, 1))], mix((58, 96, 40), (96, 110, 44), r.random()))
    p.flush(1.5)
    p.limb([(35, 37), (46, 34 - 2 * s), (47, 23 - 3 * s)], 6, 4.6, sk)
    p.ell(47, 21 - 3 * s, 3, 3.4, sk)
    p.flush(2.2, **kw)
    p.fire(27, 10, 40, 36, 70, t, .3 * s)                     # cabelo de fogo
    p.ell(16.5, 26, 3, 4, dk); p.ell(38, 26, 3, 4, dk)
    p.flush(1.5, **kw)
    p.blob([(17, 24), (20, 16), (27, 14), (35, 16), (38, 24), (34, 33), (27, 36.5), (20, 33)], sk)
    p.flush(5, **kw)
    p.blob([(27.4, 24), (30, 29), (27.4, 30.4), (25, 29)], sk)
    p.flush(1.3, contact=.25)
    for x in (22.6, 32.4):
        p.ell(x, 24, 3.5, 2.7, (30, 14, 8))
        p.ell(x, 24, 2.8, 2.1, (255, 232, 120))
        p.ell(x + .3, 24, 1.1, 1.7, (30, 60, 10))
    p.blob([(21, 30.6), (27.4, 32), (34, 30.6), (27.4, 35)], (44, 10, 8))
    p.poly([(23, 31.4), (32, 31.4), (30, 33), (25, 33)], (244, 232, 206))
    p.flush(1, lit=False, contact=0)
    return p.done()


def caipora(t):
    p = Sculpt(92, 76)
    b = 1.2 + 1.2 * math.cos(t * 4 * math.pi)
    gr = p.grain(12, .3, 1.8, 8)
    legs = []                                                     # trote: as patas andam em diagonal
    for hx, hy, ph, sd in ((30, 56, .5, -1), (24, 55, 0, -1), (58, 55, 0, 1), (53, 56, .5, 1)):
        dx, up = foot(t, ph, 8, 6, .5)
        c = (hx + dx, 74 - up)
        legs.append(((hx, hy), knee((hx, hy), c, 10, 11, sd), c))
    boar, sk = (104, 82, 66), (138, 78, 46)
    for i, (a, k, c) in enumerate(legs):
        p.limb([a, k, c], 9, 4, boar)
        p.flush(2.4, grain=gr, bump=2)
    r = random.Random(6)
    p.blob([(10, 49 - b), (24, 40 - b), (48, 39 - b), (64, 41 - b), (70, 52 - b), (62, 61), (42, 63), (20, 61)], boar)
    for i in range(34):                                           # cerdas do queixada
        x = 14 + i * 1.5
        p.poly([(x - 1.6, 45 - b), (x - 3 - r.random() * 3, 35 - b + r.uniform(-2, 4)), (x + 2, 43 - b)], boar)
    p.flush(7, grain=gr, bump=3.4)
    p.poly([(63, 42 - b), (65, 31 - b), (72, 43 - b)], boar)
    p.flush(1.6, grain=gr, bump=2)
    p.blob([(60, 43 - b), (72, 41 - b), (84, 50 - b), (88, 55 - b), (84, 60 - b), (68, 60 - b), (60, 54 - b)], boar)
    p.flush(4, grain=gr, bump=2.4)
    p.ell(87, 55.4 - b, 2.6, 3.6, (150, 92, 80))
    p.flush(1.4, gloss=.3)
    p.poly([(79, 58 - b), (82.6, 49 - b), (83.4, 59 - b)], (246, 234, 204))
    p.flush(1, amb=.5)
    p.ell(73, 47 - b, 2.5, 2.1, (60, 8, 0)); p.ell(73, 47 - b, 1.7, 1.4, (255, 120, 30))
    p.flush(1, lit=False, contact=0)
    p.limb([(47, 52 - b), (74, 3)], 2.6, 1.8, (128, 84, 48), False)
    p.flush(1)
    p.poly([(70, 5), (79, -3), (77, 8)], (190, 186, 180))
    p.flush(1, gloss=.6)
    kw = dict(grain=noise(76 * SS, 92 * SS, [(20, 24), (60, 70)], 3), bump=1.2, gloss=.18)
    p.blob([(33, 24 - b), (41, 20 - b), (50, 25 - b), (48, 42 - b), (35, 42 - b)], sk)
    p.flush(4, **kw)
    p.limb([(43, 40 - b), (55, 45 - b), (53, 55 - b)], 8, 5, sk)
    p.limb([(47, 26 - b), (58, 30 - b), (62, 24 - b)], 5.6, 4.4, sk)
    p.flush(2.4, **kw)
    p.fire(39, 5 - b, 32, 25, 90, t, -.6)
    p.ell(42, 14 - b, 8, 8.6, sk)
    p.flush(4, **kw)
    for x in (40, 46.4):
        p.ell(x, 13 - b, 2.5, 2, (30, 14, 8)); p.ell(x, 13 - b, 1.9, 1.5, (255, 236, 120))
    p.blob([(40, 18 - b), (43.6, 19 - b), (47, 18 - b), (43.6, 20.6 - b)], (50, 12, 10))
    p.flush(1, lit=False, contact=0)
    return p.done()


GHOSTS = {"MULA": mula, "BOITATA": boitata, "LOBO": lobisomem, "CURUPIRA": curupira, "CAIPORA": caipora}


def make_ghost(name, f):
    add(f"{name}{f}", GHOSTS[name](f if name == "BOITATA" else f / GAIT[name]), dither=True)


def make_animal(name, i):
    import animals
    im = animals.draw(name, i, animals.HI if HD > 1 else animals.BICHOS[name][0])
    if HD > 1:                                                    # o mesmo recorte do disco, na proporção
        x, y, w, h, fw, fh = CROPS[f"{name}{i}"]
        box = [round(v * n / f) for v, n, f in ((x, im.width, fw), (y, im.height, fh), (x + w, im.width, fw), (y + h, im.height, fh))]
        return add(f"{name}{i}", im.crop(box))
    a = np.asarray(im)[..., 3] >= 128                             # sem as bordas vazias; o C devolve ao lugar (figure, pets.c)
    ys, xs = np.nonzero(a.any(1))[0], np.nonzero(a.any(0))[0]
    x, y, w, h = int(xs[0]), int(ys[0]), int(xs[-1] - xs[0] + 1), int(ys[-1] - ys[0] + 1)
    add(f"{name}{i}", im.crop((x, y, x + w, y + h)), dither=True, small=True, crop=(x, y, w, h, *im.size))


# ---------------------------------------------------------------- quintal
def make_yard():
    def tree(seed, w, h, spread):
        p = Sculpt(w, h)
        r = random.Random(seed)
        tips = []

        def grow(x, y, a, l, t, d):
            nx, ny = x + math.cos(a) * l, y + math.sin(a) * l
            p.limb([(x, y), ((x + nx) / 2 + r.uniform(-3, 3), (y + ny) / 2), (nx, ny)], t, t * .65, (112, 84, 60))
            if d <= 1:
                tips.append((nx, ny))
            if d == 0:
                return
            for s in (-1, 1) if d < 4 else (-1, .1, 1):
                grow(nx, ny, a + s * r.uniform(.3, spread), l * r.uniform(.68, .85), t * .65, d - 1)
        grow(w * .5, h, -math.pi / 2, h * .25, 12, 4)
        p.flush(3, grain=p.grain(seed, 1.45, 2, 10), bump=4)
        for k in range(4):                                        # copa em tufos, de trás para a frente
            for x, y in tips:
                for _ in range(9):
                    a, b = x + r.gauss(0, 7), y + r.gauss(0, 4.4) + k
                    u = r.uniform(1.0, 2.4)
                    p.ell(a, b, u * 1.4, u, mix((44, 62, 30), (112, 116, 52), r.random() * (.4 + k * .2)))
            p.flush(1.1, k=1.4, contact=.35)
        return p.done()
    add("TREE", tree(4, 124, 112, .75), dither=True)

    p = Sculpt(64, 100)                                           # mandacaru
    c = (74, 116, 62)
    for pts, w in (([(32, 66), (12, 60), (11, 30)], 11), ([(32, 54), (52, 48), (53, 18)], 11), ([(32, 100), (31, 60), (32, 8)], 15)):
        p.limb(pts, w, w * .9, c)
        p.flush(4, k=1.2)
        for o in (-.30, 0, .30):                                  # gomos e espinhos
            q = [(x + o * w, y) for x, y in pts]
            p.limb(q, 1.4, 1.2, (104, 146, 84))
            p.flush(.8, contact=.45)
            for x, y in spline(q, False, 7):
                p.ell(x, y, .7, .7, (236, 226, 180))
            p.flush(.5, amb=.4, contact=.1)
    for x, y in ((32, 5), (11, 27), (53, 15)):
        p.ell(x, y, 4, 4.4, (206, 50, 60))
        p.flush(2, gloss=.5)
    add("CACTUS", p.done(), dither=True)

    p = Sculpt(100, 124)                                          # carnaúba
    p.limb([(52, 124), (48, 80), (50, 36)], 8, 5.4, (118, 92, 68))
    ring = np.sin(np.mgrid[0:124 * SS, 0:100 * SS][0] / SS * 1.5) * .5 + .5
    p.flush(3, grain=ring, bump=3)
    for i in range(19):
        a = math.pi * (.80 + 1.4 * ((i * 7) % 19) / 18)
        l = 27 + (i * 7) % 8
        ex, ey = 50 + math.cos(a) * l * 1.05, 34 + math.sin(a) * l * .72
        col = mix((58, 82, 40), (124, 130, 62), (i * 5 % 9) / 9)
        p.limb([(50, 36), ((50 + ex) / 2, (36 + ey) / 2 - 3), (ex, ey)], 1.8, 1.3, col)
        for k in range(-5, 6):
            aa = a + k * .17
            p.poly([(ex - 7 * math.cos(a), ey - 7 * math.sin(a)), (ex + math.cos(aa - .035) * 11, ey + math.sin(aa - .035) * 9.4),
                    (ex + math.cos(aa) * 15, ey + math.sin(aa) * 12), (ex + math.cos(aa + .035) * 11, ey + math.sin(aa + .035) * 9.4)], mix(col, (30, 44, 24), abs(k) % 2 * .35))
        p.flush(1, k=1.3, contact=.3)
    add("PALM", p.done(), dither=True)

    p = Sculpt(124, 40)                                           # moita de capim
    r = random.Random(3)
    for k in range(5):
        for i in range(60):
            x = r.uniform(4, 120)
            hgt = r.uniform(14, 36) * (1 - (abs(x - 62) / 70) ** 2 * .6) * (1.1 - k * .13)
            t = x + r.uniform(-10, 10)
            p.limb([(x, 41), ((x + t) / 2 - (t - x) * .2, 41 - hgt * .6), (t, 41 - hgt)], 2.2, .5, mix((50, 66, 30), (150, 140, 70), r.random() * (.3 + k * .17)))
        p.flush(1, contact=.4)
    add("BUSH", p.done(), dither=True)

    p = Sculpt(124, 52)                                           # cerca de varas
    r = random.Random(8)
    gr = p.grain(3, 1.55, 1.8, 26)
    for y in (16, 34):
        p.limb([(-3, y + 2), (60, y + 3), (127, y + 2)], 5, 5, (120, 80, 50))
    p.flush(2, grain=p.grain(4, .0, 1.8, 22), bump=3)
    for i in range(12):
        x = i * 10.3 + 1
        t = r.uniform(0, 7)
        p.poly([(x, 53), (x + r.uniform(-1, 1), t + 5), (x + 3.5, t), (x + 7.4, t + 5), (x + 7.6, 53)], mix((158, 112, 72), (96, 66, 46), r.random()))
        p.flush(2.4, grain=gr, bump=4, contact=.5)
    for i in range(12):                                           # amarras de cipó
        for y in (18, 36):
            p.limb([(i * 10.3 + 1.6, y - 2), (i * 10.3 + 8, y + 2)], 1.4, 1.4, (196, 162, 100))
    p.flush(.8, contact=.5)
    add("FENCE", p.done(), dither=True)

    p = Sculpt(124, 84)                                           # casinha de taipa
    r = random.Random(12)
    mud = noise(84 * SS, 124 * SS, [(12, 18), (30, 44), (80, 120)], 14)
    p.poly([(12, 32), (112, 32), (112, 84), (12, 84)], (196, 134, 88))
    p.flush(1.2, grain=mud, bump=5)
    for i in range(9):                                            # varas aparecendo no barro caído
        x0 = r.uniform(14, 96)
        y0 = r.uniform(42, 80)
        p.limb([(x0, y0), (x0 + r.uniform(8, 16), y0 + r.uniform(-1, 1))], 1.3, 1, (120, 78, 48))
    p.flush(.8, contact=.4)
    p.poly([(53, 47), (72, 47), (72, 84), (53, 84)], (112, 70, 44))
    p.flush(1.2, grain=p.grain(5, 1.57, 2, 30), bump=3)
    for x in (22, 86):
        p.poly([(x - 2, 46), (x + 20, 46), (x + 20, 66), (x - 2, 66)], (104, 64, 40))
        p.flush(1, grain=p.grain(6, 1.57, 2, 30), bump=2)
        p.poly([(x, 48), (x + 18, 48), (x + 18, 64), (x, 64)], (255, 190, 86))
        p.ell(x + 9, 58, 5, 5, (255, 236, 160))
        p.poly([(x + 8, 48), (x + 10, 48), (x + 10, 64), (x + 8, 64)], (70, 38, 22))
        p.poly([(x, 55), (x + 18, 55), (x + 18, 57), (x, 57)], (70, 38, 22))
        p.flush(1, lit=False, contact=.2)
    for row in range(7):                                          # telhas de barro
        t = row / 7
        for i in range(17):
            u = (i + (row % 2) * .5) / 16.5
            y = 5 + t * 30
            x = (24 - 24 * t) + (76 + 48 * t) * u
            p.limb([(x, y), (x + (u - .5) * 6, y + 6)], 7, 7.6, mix((186, 82, 48), (128, 52, 34), r.random()))
        p.flush(1.7, k=1.2, contact=.6)
    add("HOUSE", p.done(), dither=True)

    N = 36 * SS                                                   # lua com mares e crateras
    y, x = np.mgrid[-1:1:N * 1j, -1:1:56 * SS * 1j]
    d = np.sqrt((x * x + y * y)).clip(0, 1)
    sea = noise(N, 56 * SS, [(4, 4), (9, 9), (22, 22)], 5)
    c = np.array([246, 238, 214]) * (.62 + .42 * np.sqrt(1 - d * d))[..., None] * (1 - .42 * ((sea - .5) * 4).clip(0, 1))[..., None]
    q = random.Random(9)
    for _ in range(16):
        a, b, s = q.uniform(-.8, .8), q.uniform(-.8, .8), q.uniform(.04, .12)
        k = np.hypot(x - a, y - b) / s
        c += (np.exp(-((k - 1) / .3) ** 2) * 26 - np.exp(-(k / .8) ** 2) * 22)[..., None]
    im = Image.fromarray(np.dstack([c.clip(0, 255), (np.hypot(x, y) < .97) * 255.]).astype(np.uint8), "RGBA")
    add("MOON", finish(im, 56, 36))


# ---------------------------------------------------------------- banda
def make_band():
    p = Sculpt(76, 40)                                            # chapéu de couro (aba de meia-lua)
    lt, dk, st = (186, 116, 62), (120, 70, 38), (250, 222, 140)
    lea = noise(40 * SS, 76 * SS, [(14, 26), (40, 76)], 7)
    p.blob([(17, 39), (17, 27), (38, 20), (59, 27), (59, 39)], dk)
    p.flush(5, grain=lea, bump=2.4, gloss=.2)
    p.blob([(2, 27), (10, 10), (38, 1), (66, 10), (74, 27), (60, 31), (38, 25), (16, 31)], lt)
    p.flush(4, grain=lea, bump=2.6, gloss=.28, k=1.3)
    for q in ([(6, 25), (13, 12), (38, 4.4), (63, 12), (70, 25)], [(17, 28), (38, 22), (59, 28)]):   # costura
        for x, y in spline(q, False, 9):
            p.ell(x, y, .75, .75, (250, 220, 160))
    p.flush(.5, contact=.5, amb=.3)
    for x, y, r_ in ((38, 13, 6.4), (20, 17, 4.8), (56, 17, 4.8)):
        p.poly([(x + r_ * (1 if i % 2 == 0 else .45) * math.cos(i * math.pi / 5 - math.pi / 2),
                 y + r_ * (1 if i % 2 == 0 else .45) * math.sin(i * math.pi / 5 - math.pi / 2)) for i in range(10)], st)
    for i in range(9):
        p.ell(20 + i * 4.5, 34, 1.5, 1.5, st)
    p.flush(1.3, gloss=.8, amb=.3)
    add("HAT", p.done(), dither=True)

    weave = noise(40 * SS, 76 * SS, [(40, 26), (26, 76)], 3)
    p = Sculpt(76, 40)                                            # chapéu de palha: aba larga e desfiada
    r = random.Random(8)
    for i in range(70):
        a = i / 69 * math.pi
        x, y = 38 - 34 * math.cos(a), 28 + 7 * math.sin(a)
        p.limb([(x, y), (x + r.uniform(-1, 1) - 2.6 * math.cos(a), y + r.uniform(1, 4.4) * math.sin(a))], 1, .5, mix((236, 200, 116), (170, 124, 58), r.random()), smooth=False)
    p.flush(.5)
    p.ell(38, 28, 37, 8, (232, 194, 108))
    p.flush(2.4, grain=weave, bump=2)
    for k in (31, 24):
        p.ell(38, 27.4, k, 8 * k / 38, mix((206, 164, 84), (236, 200, 116), k % 2))
        p.flush(.8, grain=weave, bump=1.6, contact=.3)
    p.blob([(20, 28), (22, 9), (30, 3), (38, 5), (46, 3), (54, 9), (56, 28), (38, 31)], (238, 202, 118))
    p.flush(4, grain=weave, bump=2.4)
    p.poly([(20.4, 20), (38, 23), (55.6, 20), (56, 26), (38, 29.4), (20, 26)], (176, 40, 30))
    p.flush(1.2, contact=.5)
    add("HAT_PALHA", p.done(), dither=True)

    p = Sculpt(76, 40)                                            # chapéu de cowboy: aba virada, copa vincada
    felt = noise(40 * SS, 76 * SS, [(30, 60), (70, 130)], 12)
    p.blob([(1, 11), (6, 9), (15, 21), (38, 26), (61, 21), (70, 9), (75, 11), (68, 30), (54, 37), (38, 39), (22, 37), (8, 30)], (92, 58, 40))
    p.flush(3, grain=felt, bump=.8, gloss=.2)
    p.blob([(17, 29), (20, 11), (26, 2), (33, 2), (38, 6), (43, 2), (50, 2), (56, 11), (59, 29), (38, 33)], (128, 82, 54))
    p.flush(4.4, grain=felt, bump=.8, gloss=.25, k=1.3)
    p.poly([(17.4, 22), (38, 26), (58.6, 22), (59, 28), (38, 32), (17, 28)], (30, 22, 22))
    p.flush(1, gloss=.4)
    for i in range(7):
        p.ell(22 + i * 5.3, 26 + 3 * math.sin((i + .5) / 7 * math.pi), 1.5, 1.7, (226, 222, 214))
    p.flush(.8, gloss=1)
    add("HAT_COWBOY", p.done(), dither=True)

    p = Sculpt(76, 40)                                            # chapéu de quenga: meia cuia de coco
    fib = strands(40 * SS, 76 * SS, 14, 1.3, 1.6, 18)
    p.blob([(13, 34), (14, 20), (24, 7), (38, 3), (52, 7), (62, 20), (63, 34), (38, 37)], (112, 70, 42))
    p.flush(6, grain=fib, bump=4, gloss=.35, k=1.4)
    p.ell(38, 33.5, 29, 4.6, (150, 100, 60))
    p.flush(1.6, grain=fib, bump=2)
    for i in range(17):                                           # costura de palha na borda
        x = 11 + i * 3.4
        p.limb([(x, 32 + 3 * math.sin(i / 16 * math.pi)), (x + 2, 35.4 + 3 * math.sin(i / 16 * math.pi))], 1.3, 1.3, (236, 202, 130), smooth=False)
    p.flush(.6)
    for x, y in ((38, 12), (32.6, 19), (43.4, 19)):               # os três olhos do coco
        p.ell(x, y, 2.3, 2.1, (40, 22, 16))
    p.flush(.8, k=-1, contact=.2)
    add("HAT_QUENGA", p.done(), dither=True)

    p = Sculpt(76, 40)                                            # cartola de coronel
    p.ell(38, 33, 35, 6.4, (52, 44, 50))
    p.flush(2, grain=felt, bump=.8, gloss=.4)
    p.blob([(18, 33), (17, 14), (15, 3), (38, 0), (61, 3), (59, 14), (58, 33), (38, 37)], (62, 52, 60))
    p.flush(4, grain=felt, bump=.8, gloss=.6, k=1.3)
    p.ell(38, 4, 22, 3, (84, 72, 80))
    p.flush(1.4, grain=felt, bump=.6)
    p.poly([(17.6, 24), (38, 28), (58.4, 24), (58.4, 31), (38, 35), (17.6, 31)], (168, 30, 34))
    p.flush(1, gloss=.4)
    p.poly([(47, 23), (54, 22), (54, 31), (47, 33)], (250, 206, 100))
    p.flush(1, gloss=1)
    add("HAT_CARTOLA", p.done(), dither=True)

    p = Sculpt(76, 40)                                            # coroa de fogo: aro de ferro em brasa
    for i in range(5):
        p.fire(15 + i * 11.5, 15 - (3 if i == 2 else 0), 17, 30 + (6 if i == 2 else 0), 40 + i, i * .2)
    p.blob([(8, 26), (38, 31), (68, 26), (68, 35), (38, 40), (8, 35)], (84, 44, 38))
    p.flush(2, gloss=.8, grain=noise(40 * SS, 76 * SS, [(20, 40)], 5), bump=2)
    for i in range(7):
        p.ell(14 + i * 8, 31.5 + 2.6 * math.sin(i / 6 * math.pi), 2.2, 2.4, (255, 176, 50))
    p.flush(1, lit=False, contact=.4)
    add("HAT_COROA", p.done(), dither=True)

    p = Sculpt(56, 80)                                            # cabelão solto, em cinza para tingir
    p.blob([(6, 4), (28, 0), (50, 4), (54, 26), (51, 50), (55, 68), (44, 78), (38, 72), (28, 79), (19, 72), (11, 78), (1, 67), (5, 48), (2, 26)], (206, 206, 206))
    p.flush(5, grain=strands(80 * SS, 56 * SS, 6, 1.5, 2, 40), bump=5, gloss=.5, moon=.5)
    add("HAIR", p.done(), dither=True)

    p = Sculpt(24, 56)                                            # maria-chiquinha com laço
    p.blob([(8, 8), (16, 8), (22, 22), (19, 40), (12, 55), (5, 42), (2, 22)], (150, 82, 42))
    p.flush(4, grain=strands(56 * SS, 24 * SS, 9, 1.45, 1.8, 30), bump=4, gloss=.5)
    p.poly([(12, 8), (1, 1), (2, 14)], (222, 40, 60)); p.poly([(12, 8), (23, 1), (22, 14)], (222, 40, 60))
    p.flush(1.6, gloss=.4)
    p.ell(12, 8, 3, 3, (246, 90, 100))
    p.flush(1.2, gloss=.5)
    add("CHIQUINHA", p.done(), dither=True)

    def instrument(body, dark, elec):
        q = Sculpt(124, 44)
        q.poly([(106, 14), (123, 11), (123, 30), (106, 28)], dark)
        for i in range(3):
            q.ell(110 + i * 5, 10, 2, 2, (230, 226, 220)); q.ell(110 + i * 5, 32, 2, 2, (230, 226, 220))
        q.flush(1.6, gloss=.5)
        wood = q.grain(3, .0, 2, 26)
        if elec:
            q.blob([(3, 24), (9, 7), (26, 9), (44, 2), (60, 4), (50, 14), (52, 27), (62, 38), (42, 41), (26, 35), (10, 39)], body)
            q.flush(4.4, gloss=.9, k=1.2, shin=30)
            q.blob([(26, 14), (44, 11), (46, 30), (30, 32), (22, 26)], (236, 230, 214))        # escudo
            q.flush(1, gloss=.4)
        else:
            q.blob([(2, 21), (10, 3), (26, 4), (36, 9), (48, 6), (58, 21), (48, 36), (36, 33), (26, 38), (10, 39)], dark)
            q.flush(2, gloss=.4)
            q.blob([(4, 21), (12, 5), (26, 6), (36, 11), (47, 8), (56, 21), (47, 34), (36, 31), (26, 36), (12, 37)], body)
            q.flush(1.8, grain=wood, bump=.8, gloss=.6)
            q.ell(39, 21, 7.6, 7.6, (90, 50, 26)); q.flush(1)
            q.ell(39, 21, 5.6, 5.6, (14, 8, 6)); q.flush(1, lit=False, contact=0)
        q.poly([(46, 17), (108, 17.6), (108, 24.4), (46, 25)], (104, 66, 42))
        q.flush(1.6, grain=wood, bump=1)
        for i in range(10):
            q.poly([(51 + i * 5.7, 17.2), (52 + i * 5.7, 17.2), (52 + i * 5.7, 24.8), (51 + i * 5.7, 24.8)], (240, 226, 190))
        if elec:
            for x in (28, 36):
                q.poly([(x, 14), (x + 5, 14), (x + 5, 28), (x, 28)], (40, 38, 42))
        q.poly([(15, 14), (19, 14), (19, 28), (15, 28)], (220, 216, 210))
        q.flush(.9, gloss=.8)
        for y in (18.6, 20.4, 22.2, 24):
            q.poly([(17, y), (112, y - .2), (112, y + .35), (17, y + .55)], (255, 246, 224))
        q.flush(.5, lit=False, contact=.1)
        return q.done()
    def lespaul():                                                # rústica: sunburst gasto, um só recorte
        q = Sculpt(124, 44)
        q.poly([(106, 13), (112, 9), (123, 11), (123, 31), (112, 33), (106, 29)], (58, 30, 20))
        for i in range(3):
            q.ell(110 + i * 5, 8.6, 2, 2, (232, 210, 160)); q.ell(110 + i * 5, 33.4, 2, 2, (232, 210, 160))
        q.flush(1.6, gloss=.5)
        wood = q.grain(3, .0, 2, 26)
        out = [(2, 22), (6, 6), (20, 3), (34, 9), (46, 6), (58, 10), (57, 18), (50, 26), (54, 36), (44, 40), (33, 35), (20, 41), (6, 37)]
        q.blob(out, (72, 24, 14))
        q.flush(3, gloss=.8, k=1.3, shin=30, grain=wood, bump=.6)
        for k, c in ((.82, (176, 62, 20)), (.60, (236, 142, 40))):
            q.blob([(28 + (x - 28) * k, 22 + (y - 22) * k) for x, y in out], c)
            q.flush(5, gloss=.5, k=.6, contact=0, grain=wood, bump=.8)
        q.poly([(46, 17), (108, 17.6), (108, 24.4), (46, 25)], (74, 44, 30))
        q.flush(1.6, grain=wood, bump=1)
        for i in range(10):
            q.poly([(51 + i * 5.7, 17.2), (52 + i * 5.7, 17.2), (52 + i * 5.7, 24.8), (51 + i * 5.7, 24.8)], (240, 214, 150))
        for x in (27, 37):
            q.poly([(x, 14), (x + 6, 14), (x + 6, 28), (x, 28)], (232, 200, 120))
        q.poly([(14, 14), (18, 14), (18, 28), (14, 28)], (226, 214, 190))
        q.flush(.9, gloss=.8)
        for x, y in ((18, 34), (26, 36), (24, 31)):
            q.ell(x, y, 2, 2, (250, 200, 90))
        q.flush(.9, gloss=.9)
        for y in (18.6, 20.4, 22.2, 24):
            q.poly([(16, y), (112, y - .2), (112, y + .35), (16, y + .55)], (255, 246, 224))
        q.flush(.5, lit=False, contact=.1)
        return q.done()

    def viola():                                                  # viola caipira de dez cordas, com pintura de cordel
        q = Sculpt(124, 44)
        q.poly([(104, 12), (123, 8), (121, 21), (123, 34), (104, 30)], (40, 70, 60))
        for i in range(4):
            q.ell(107 + i * 4.6, 8, 1.8, 1.8, (236, 220, 180)); q.ell(107 + i * 4.6, 34, 1.8, 1.8, (236, 220, 180))
        q.flush(1.6, gloss=.5)
        wood = q.grain(5, .0, 2, 26)
        out = [(2, 21), (9, 4), (24, 4), (34, 14), (46, 9), (56, 21), (46, 33), (34, 28), (24, 38), (9, 38)]
        q.blob(out, (30, 66, 58)); q.flush(2, gloss=.4)
        q.blob([(28 + (x - 28) * .9, 21 + (y - 21) * .88) for x, y in out], (206, 72, 38))
        q.flush(2, grain=wood, bump=1, gloss=.6)
        for i in range(8):                                        # flor em volta da boca
            a = i * math.pi / 4
            q.ell(38 + 8 * math.cos(a), 21 + 8 * math.sin(a), 2.7, 2.7, (250, 206, 90))
        for x, y in ((9, 12), (9, 30), (20, 8), (20, 34)):
            q.poly([(x, y - 3), (x + 3.4, y), (x, y + 3), (x - 3.4, y)], (240, 226, 180))
        q.flush(.8, contact=.3)
        q.ell(38, 21, 6, 6, (16, 9, 8)); q.flush(1, lit=False, contact=0)
        q.poly([(46, 16), (106, 16.6), (106, 25.4), (46, 26)], (90, 54, 36))
        q.flush(1.6, grain=wood, bump=1)
        for i in range(10):
            q.poly([(51 + i * 5.5, 16.2), (52 + i * 5.5, 16.2), (52 + i * 5.5, 25.8), (51 + i * 5.5, 25.8)], (240, 226, 190))
        q.poly([(13, 13), (17, 13), (17, 29), (13, 29)], (40, 26, 20))
        q.flush(.9, gloss=.6)
        for y in (17.6, 19.2, 20.8, 22.4, 24):
            q.poly([(15, y), (110, y - .2), (110, y + .35), (15, y + .55)], (255, 246, 224))
        q.flush(.5, lit=False, contact=.1)
        return q.done()

    def osso():                                                   # guitarra de osso: crânio de boi, vértebras e costelas
        q = Sculpt(124, 44)
        bone, dk = (236, 226, 196), (150, 132, 104)
        q.limb([(106, 20), (114, 8), (123, 3)], 6, 1.4, bone); q.limb([(106, 23), (114, 35), (123, 41)], 6, 1.4, bone)
        q.flush(2, gloss=.4)
        cr = noise(44 * SS, 124 * SS, [(16, 40), (40, 110)], 3)
        for s in (-1, 1):                                         # chifres e costelas
            q.limb([(40, 21 + s * 9), (50, 21 + s * 18), (62, 21 + s * 19)], 6, 1.4, dk)
            for i in range(3):
                q.limb([(10 + i * 8, 21 + s * 9), (5 + i * 8, 21 + s * 17), (11 + i * 8, 21 + s * 20)], 4, 2, bone)
        q.flush(2, grain=cr, bump=1.6, gloss=.4)
        q.blob([(2, 21), (6, 12), (20, 12), (34, 7), (46, 10), (49, 21), (46, 32), (34, 35), (20, 30), (6, 30)], bone)
        q.flush(4.6, grain=cr, bump=2, gloss=.4, k=1.2)
        for s in (-1, 1):
            q.ell(35, 21 + s * 7.6, 4.6, 3.6, (24, 12, 16)); q.ell(9, 21 + s * 3.4, 2.4, 1.6, (40, 24, 20))
        q.flush(1, lit=False, contact=0)
        for s in (-1, 1):
            q.ell(35, 21 + s * 7.6, 1.8, 1.4, (90, 255, 150))
        q.flush(.6, lit=False, contact=0)
        for i in range(11):                                       # o braço é uma espinha
            x = 50 + i * 5.3
            q.poly([(x, 17), (x + 4.4, 17), (x + 4.4, 25), (x, 25)], bone)
            q.limb([(x + 2, 17), (x + 1, 13.6)], 2.2, 1, bone); q.limb([(x + 2, 25), (x + 1, 28.4)], 2.2, 1, bone)
        q.flush(1.4, grain=cr, bump=1, gloss=.3)
        for y in (18.6, 20.4, 22.2, 24):
            q.poly([(14, y), (110, y - .2), (110, y + .35), (14, y + .55)], (150, 255, 190))
        q.flush(.5, lit=False, contact=.1)
        return q.done()
    add("GUITAR", lespaul(), dither=True)
    add("VIOLA", viola(), dither=True)
    add("OSSO", osso(), dither=True)
    add("BASS", instrument((30, 98, 176), (24, 32, 54), True), dither=True)
    add("VIOLAO", instrument((226, 154, 78), (104, 56, 28), False), dither=True)

    p = Sculpt(60, 60)                                            # pele da zabumba
    p.ell(30, 30, 29, 29, (150, 44, 30))
    p.flush(3, gloss=.4)
    p.ell(30, 30, 25.5, 25.5, (236, 212, 168))
    p.flush(2, grain=noise(60 * SS, 60 * SS, [(5, 5), (13, 13), (50, 50)], 4), bump=1.6)
    for i in range(12):
        a = i * math.pi / 6
        p.ell(30 + 27 * math.cos(a), 30 + 27 * math.sin(a), 2, 2, (246, 206, 110))
    p.flush(1, gloss=.8)
    p.poly([(30 + (13 if i % 2 == 0 else 6) * math.cos(i * math.pi / 8), 30 + (13 if i % 2 == 0 else 6) * math.sin(i * math.pi / 8)) for i in range(16)], (110, 40, 26))
    p.flush(.5, contact=.1, grain=noise(60 * SS, 60 * SS, [(30, 30)], 4), bump=0)
    add("DRUM", p.done(), dither=True)

    red = lambda q, w: (q.poly([(1, 3), (4, 0), (w - 4, 0), (w - 1, 3), (w - 1, 61), (w - 4, 64), (4, 64), (1, 61)], (178, 26, 30)),
                        q.flush(3, gloss=.9, k=1.2, shin=30, grain=noise(64 * SS, w * SS, [(12, 6), (40, 20)], 5), bump=.5))
    p = Sculpt(32, 64)                                            # sanfona: caixa do teclado
    red(p, 32)
    p.poly([(2, 5), (16, 5), (16, 59), (2, 59)], (238, 228, 204))
    p.flush(1.6, gloss=.5)
    for i in range(1, 10):
        p.poly([(2, 5 + i * 5.4), (16, 5 + i * 5.4), (16, 5.8 + i * 5.4), (2, 5.8 + i * 5.4)], (70, 54, 48))
    p.flush(.4, lit=False, contact=0)
    for i in (1, 2, 4, 5, 6, 8, 9):
        p.poly([(8, 3.6 + i * 5.4), (16, 3.6 + i * 5.4), (16, 7 + i * 5.4), (8, 7 + i * 5.4)], (24, 20, 24))
    p.flush(1, gloss=.8)
    for i in range(7):                                            # grade cromada
        p.poly([(19, 8 + i * 7), (28, 6 + i * 7), (28, 9.4 + i * 7), (19, 11.4 + i * 7)], (232, 206, 140))
    p.flush(1, gloss=.9)
    add("SANF_T", p.done(), dither=True)
    p = Sculpt(28, 64)                                            # caixa dos baixos
    red(p, 28)
    for i in range(8):
        for j in range(3):
            p.ell(8 + j * 6, 8 + i * 6.8 + j * 1.2, 1.9, 1.9, (240, 232, 214))
    p.flush(1, gloss=.8)
    add("SANF_B", p.done(), dither=True)
    p = Sculpt(48, 64)                                            # fole
    for i in range(8):
        p.poly([(i * 6, 1), (i * 6 + 3, 3), (i * 6 + 3, 61), (i * 6, 63)], (96, 18, 24))
        p.poly([(i * 6 + 3, 3), (i * 6 + 6, 1), (i * 6 + 6, 63), (i * 6 + 3, 61)], (214, 60, 44))
    p.flush(.8, contact=0, gloss=.2)
    for i in range(8):
        for y in (6, 58):
            p.poly([(i * 6 + 3.4, y - 3), (i * 6 + 5.8, y - 4), (i * 6 + 5.8, y + 3), (i * 6 + 3.4, y + 4)], (244, 212, 130))
        p.poly([(i * 6 + 4.5, 28), (i * 6 + 6, 32), (i * 6 + 4.5, 36), (i * 6 + 3, 32)], (244, 224, 170))
    p.flush(.7, gloss=.8, contact=.3)
    add("SANF_F", p.done(), dither=True)
    p = Sculpt(40, 40)                                            # triângulo de ferro
    p.limb([(26, 35), (4, 35)], 4, 4, (206, 212, 226), smooth=False)
    p.limb([(4, 35), (20, 6)], 4, 4, (206, 212, 226), smooth=False)
    p.limb([(20, 6), (36, 35), (33, 35.4)], 4, 4, (206, 212, 226), smooth=False)
    p.flush(1.5, gloss=1, k=1.4, amb=.45)
    p.limb([(20, 0), (20, 7)], 1.6, 1.6, (226, 190, 130), smooth=False)
    p.flush(.6)
    add("TRIANG", p.done(), dither=True)


FACES = {  # pele, cabelo, barba, extra, idade
    "guitarist": ((184, 116, 76), (34, 22, 16), "bigode", None, 0),
    "bassist": ((132, 80, 52), (22, 16, 14), "barba", "oculos", 0),
    "drummer": ((206, 146, 106), (112, 58, 28), None, "sardas batom", 0),
    "sanfoneiro": ((158, 98, 62), (72, 66, 62), "bigode", None, .7),
    "triangulo": ((112, 66, 44), (18, 14, 14), None, "dente", 0),
    "cantora": ((172, 108, 72), (30, 16, 14), None, "batom", 0),
    "vo": ((176, 114, 78), (205, 200, 194), None, None, 1.0),
    "menino": ((150, 92, 60), (26, 18, 14), None, "dente", 0),
}


def make_faces():
    for key in FACES:
        src = next((q for e in ("png", "jpg", "jpeg", "webp")
                    for q in [ROOT / "assets/faces" / f"{key}.{e}"] if q.exists()), None)
        if src:
            im = ImageOps.exif_transpose(Image.open(src)).convert("RGBA")
            bg = Image.new("RGBA", im.size, (120, 78, 52, 255))
            im = Image.alpha_composite(bg, im).convert("RGB")
            im = ImageOps.fit(im, (64 * HD, 64 * HD), Image.Resampling.LANCZOS)
            im = ImageOps.autocontrast(im, 1)
            print(f"  rosto {key}: {src.name}")
        else:
            sk, hr, bd, ex, age = FACES[key]
            im = face(sk, hr, bd, ex, age, seed=len(key), size=64 * HD)
        a = np.asarray(im).astype(float)                          # reflexo quente da fogueira
        glow = np.linspace(.10, .30, im.height)[:, None, None]
        if src:                                                   # o rosto esculpido já vem iluminado
            a = a * np.array([1.08, .93, .76])
            a = a * (1 - glow) + np.array([255, 128, 36]) * (a.mean(-1, keepdims=True) / 200) * glow
        im = Image.fromarray(a.clip(8, 255).astype(np.uint8)).convert("RGBA")
        add(f"FACE_{key.upper()}", im, bpp=8)


# ---------------------------------------------------------------- HUD de cordel
def make_hud():
    T = 112 * HD
    n = tile_noise(T, T, [(5, 5), (14, 14), (56, 56)], 12)
    f = tile_noise(T, T, [(56, 7), (112, 14)], 13)
    st = tile_noise(T, T, [(3, 3), (7, 7), (17, 17)], 19)       # manchas de umidade e café
    sp = tile_noise(T, T, [(60, 60)], 23) > .90
    gy, gx = np.gradient(tile_noise(T, T, [(9, 9), (30, 30), (80, 80)], 27) * 5 * HD)
    img = np.array(CREAM) * (.84 + .10 * n + .07 * f + (gx + gy) * .10)[..., None]
    img = img * (1 - np.array([.10, .20, .34]) * ((st - .52) * 2.4).clip(0, 1)[..., None]) * (1 - .16 * sp[..., None])
    add("PAPER", Image.fromarray(img.clip(0, 255).astype(np.uint8)).convert("RGBA"), bpp=8)

    def strip(vert):                                              # madeira entalhada e pintada
        q = Sculpt(12, 64) if vert else Sculpt(64, 12)
        k = (lambda x, y: (y, x)) if vert else (lambda x, y: (x, y))
        q.poly([k(-9, 0), k(73, 0), k(73, 12), k(-9, 12)], (66, 38, 24))
        q.flush(1.6, grain=q.grain(2, 1.57 if vert else 0, 1.6, 22), bump=1.4, gloss=.2)
        for i in range(-1, 5):
            x = i * 16
            q.poly([k(x + 1.5, 6), k(x + 8, 2.0), k(x + 14.5, 6), k(x + 8, 10.0)], (244, 216, 164))
            q.poly([k(x - 2.4, 1.2), k(x + 2.4, 1.2), k(x, 3.6)], (236, 190, 110))
            q.poly([k(x - 2.4, 10.8), k(x + 2.4, 10.8), k(x, 8.4)], (236, 190, 110))
        q.flush(.9, amb=.42, contact=.6, moon=.5)
        for i in range(-1, 5):
            x = i * 16
            q.poly([k(x + 4.6, 6), k(x + 8, 4.0), k(x + 11.4, 6), k(x + 8, 8.0)], (214, 52, 30))
        q.flush(.8, amb=.42, contact=.45, gloss=.3)
        return q.done()
    add("BORDER_H", strip(False), dither=True)
    add("BORDER_V", strip(True), dither=True)

    p = Pen(248, 60, 1240, 330)                                   # logotipo talhado
    size = 270
    font = ImageFont.truetype(FONT, size)
    word = "GUITARRÊRO"
    tmp = Image.new("L", (2600, 520), 0)
    d = ImageDraw.Draw(tmp)
    x = 60
    r = random.Random(5)
    for i, ch in enumerate(word):
        cw = d.textlength(ch, font=font)
        g = Image.new("L", (int(cw) + 160, 520), 0)
        ImageDraw.Draw(g).text((80, 70), ch, font=font, fill=255, stroke_width=9, stroke_fill=255)
        g = g.rotate(r.uniform(-5, 5), Image.Resampling.BICUBIC)
        tmp.paste(255, (int(x) - 80, r.randint(-12, 12)), g)
        x += cw + 20
    tmp = tmp.crop(tmp.getbbox())
    W, H = p.im.size
    m = Image.new("L", (W, H), 0)                                # letras de madeira em brasa
    m.paste(tmp.resize((W - 60, H - 48), Image.Resampling.LANCZOS), (30, 24))
    lay = Layers(W, H)
    lay.add(Image.merge("RGBA", (*Image.new("RGB", (W, H), (30, 14, 10)).split(), m.filter(ImageFilter.MaxFilter(23)))), 8, gloss=.2)
    t = ((np.arange(H) / H - .18) / .68).clip(0, 1)[:, None, None]
    gr = strands(H, W, 5, .06, 7, 90)
    base = (np.array([255, 214, 104]) * (1 - t) + np.array([214, 62, 20]) * t) * np.ones((H, W, 1))
    crack = strands(H, W, 9, .10, 13, 60)
    burn = ((.36 - crack) * 6).clip(0, 1)[..., None] * (.25 + .75 * t)
    base = base * (1 - burn * .85)
    lay.add(Image.fromarray(np.dstack([base.clip(0, 255), np.asarray(m)]).astype(np.uint8), "RGBA"), 11, k=1.5, grain=.35 + gr * .5, bump=9,
            gloss=.55, amb=.55, moon=.5, contact=.3)
    add("LOGO", finish(lay.image(), 248, 60), dither=True)
    make_props()

    def hatstar(on):
        q = Sculpt(48, 30, 48, 48)
        pt = lambda r_, k: [(24 + r_ * (1 if i % 2 == 0 else k) * math.cos(i * math.pi / 5 - math.pi / 2),
                             25 + r_ * (1 if i % 2 == 0 else k) * math.sin(i * math.pi / 5 - math.pi / 2)) for i in range(10)]
        a, b, c = ((108, 60, 32), (224, 146, 70), (255, 226, 140)) if on else ((62, 48, 42), (112, 94, 82), (140, 122, 106))
        lea = noise(30 * SS, 48 * SS, [(12, 18), (34, 50)], 7)
        q.poly(pt(24, .5), a)
        q.flush(2, grain=lea, bump=1.4, gloss=.2)
        q.poly(pt(19, .5), b)
        q.flush(2.4, grain=lea, bump=1.4, gloss=.5, k=1.3)
        q.poly(pt(9, .45), c)
        for i in range(5):
            t = i * 2 * math.pi / 5 - math.pi / 2
            q.ell(24 + 13.5 * math.cos(t), 25 + 13.5 * math.sin(t), 1.7, 1.7, c)
        q.flush(1, gloss=.9 if on else .2, amb=.4)
        return q.done()
    add("STAR_ON", hatstar(True), dither=True)
    add("STAR_OFF", hatstar(False), dither=True)


def make_props():
    """HUD como objetos do quintal: placa, barril com manômetro e garrafa."""
    # --- placa de tábuas numa estaca (pontos e multiplicador)
    p = Sculpt(122, 74, 122, 118)
    gh = p.grain(21, 0, 2, 40)
    gv = p.grain(22, 1.57, 2, 40)
    p.poly([(53, 2), (61, -3), (69, 3), (70, 118), (52, 118)], (112, 74, 46))
    p.flush(5, grain=gv, bump=4)
    for y0, y1, c, tilt in ((8, 45, (156, 104, 62), 1.5), (48, 102, (138, 88, 52), -1.2)):
        p.poly([(3, y0 + 3 + tilt), (20, y0 + tilt), (62, y0 + 1), (119, y0 - tilt), (121, (y0 + y1) / 2 - 4), (118, y1 - tilt), (70, y1 - 1), (4, y1 + tilt), (1, y1 - 14), (5, (y0 + y1) / 2)], c)
        p.flush(3, grain=gh, bump=5, contact=.6)
        for x, y in ((57, y0 + 5), (65, y1 - 6)):                # pregos
            p.ell(x, y, 2, 2, (170, 166, 170))
        p.flush(1, gloss=.8, contact=.7)
    p.poly([(9, 53), (113, 51), (113, 96), (9, 98)], (44, 26, 18))  # rebaixo queimado
    p.flush(1.4, grain=gh, bump=2.4, contact=.3, amb=.3, k=-1)
    p.poly([(9, 15), (113, 13), (113, 39), (9, 41)], (50, 30, 20))
    p.flush(1.4, grain=gh, bump=2.4, contact=.3, amb=.3, k=-1)
    for y in (88, 93, 98):                                       # corda amarrando a estaca
        p.limb([(49, y + 14), (61, y + 16), (73, y + 13)], 3.6, 3.6, (206, 170, 110))
    p.flush(1.2, grain=p.grain(4, .9, 1.4, 4), bump=2)
    r = random.Random(4)
    for i in range(46):
        x = r.uniform(36, 86)
        p.limb([(x, 119), (x + r.uniform(-5, 5), 119 - r.uniform(4, 15))], 1.8, .5, mix((58, 74, 34), (150, 136, 70), r.random()))
    p.flush(.8)
    add("SIGN", p.done(), bpp=8)

    # --- barril de cachaça com manômetro de alambique
    p = Sculpt(124, 80, 124, 128)
    gv = p.grain(31, 1.57, 2.4, 40)
    for i in range(9):                                           # aduelas
        a0, a1 = -1 + i * 2 / 9, -1 + (i + 1) * 2 / 9
        f = lambda a: math.sin(a * math.pi / 2)
        x0, x1 = 62 + 54 * f(a0), 62 + 54 * f(a1)
        b0, b1 = 62 + 61 * f(a0), 62 + 61 * f(a1)
        p.blob([(x0, 40), (x1, 40), (b1, 84), (b1, 128), (b0, 128), (b0, 84)], mix((150, 92, 52), (112, 66, 38), i * 5 % 4 / 3))
        p.poly([(x0, 38), (x1, 38), (b1, 84), (b1, 129), (b0, 129), (b0, 84)], mix((150, 92, 52), (112, 66, 38), i * 5 % 4 / 3))
        p.flush(3, grain=gv, bump=4, contact=.3)
    for y, w in ((50, 56.5), (108, 61.5)):                        # aros de ferro
        p.poly([(62 - w, y), (62, y + 6), (62 + w, y), (62 + w, y + 9), (62, y + 15), (62 - w, y + 9)], (104, 98, 100))
        p.flush(2, grain=noise(80 * SS, 124 * SS, [(30, 40), (90, 120)], 8), bump=1.4, gloss=.7)
    p.ell(62, 38, 54, 9, (176, 116, 68))
    p.flush(2, grain=p.grain(5, 0, 2, 40), bump=2)
    p.ell(62, 38, 49, 6.4, (96, 58, 36))
    p.flush(1.4, grain=p.grain(5, 0, 2, 40), bump=2, contact=.2)
    cx, cy = 62, 68
    p.ell(cx, cy, 53, 53, (206, 118, 66))                        # corpo de cobre
    p.flush(5, gloss=.8, k=1.5, grain=noise(80 * SS, 124 * SS, [(8, 8), (30, 40)], 9), bump=.8)
    p.ell(cx, cy, 46.5, 46.5, (120, 62, 34))
    p.flush(2, k=-1.6, contact=.5)
    p.ell(cx, cy, 44.5, 44.5, (226, 208, 170))                   # mostrador esmaltado, amarelado
    p.flush(1, grain=noise(80 * SS, 124 * SS, [(5, 5), (14, 14), (40, 40)], 12), bump=.3, amb=.42, contact=.2)
    arc = lambda r0, r1, a0, a1, c: p.poly(
        [(cx + r0 * math.cos(math.radians(a)), cy - r0 * math.sin(math.radians(a))) for a in range(a0, a1 + 1, 3)]
        + [(cx + r1 * math.cos(math.radians(a)), cy - r1 * math.sin(math.radians(a))) for a in range(a1, a0 - 1, -3)], c)
    for a0, a1, c in ((120, 180, (190, 36, 26)), (60, 120, (226, 172, 40)), (0, 60, (44, 140, 62))):
        arc(27, 41, a0, a1, c)
    p.flush(1, amb=.5, contact=.1, grain=noise(80 * SS, 124 * SS, [(30, 40), (80, 110)], 13), bump=.2)
    for a in range(0, 181, 12):
        arc(33 if a % 60 else 25, 42, a - 1, a + 2, (30, 18, 14))
    p.flush(.5, lit=False, contact=0)
    p.poly([(28, 81), (96, 81), (89, 98), (35, 98)], (196, 140, 74))   # plaqueta de latão
    p.flush(1.2, gloss=.7)
    im = Image.new("L", p.im.size, 0)
    ImageDraw.Draw(im).text((cx * p.kx, 90 * p.ky), "ROCHEDA", font=ImageFont.truetype(str(ROOT / "assets/raw/GermaniaOne-Regular.ttf"), int(15 * p.ky)), fill=255, anchor="mm")
    im = im.transform(im.size, Image.Transform.AFFINE, (.94, 0, cx * p.kx * .06, 0, 1, 0))
    p.im.paste((60, 26, 14, 255), (0, 0), im)
    p.flush(.5, lit=False, contact=0)
    for i in range(12):                                          # rebites
        a = i * math.pi / 6 + .26
        p.ell(cx + 49.6 * math.cos(a), cy + 49.6 * math.sin(a), 1.9, 1.9, (250, 190, 130))
    p.flush(1, gloss=.9, contact=.6)
    p.ell(cx, cy, 7, 7, (190, 112, 62))
    p.flush(2.4, gloss=1, k=1.4)
    g = np.asarray(p.done()).astype(float)                       # reflexos no vidro
    y, x = np.mgrid[0:80 * HD, 0:124 * HD] / HD
    x, y = (x - cx) / 44.5, (y * 1.6 - cy) / 44.5
    d = np.hypot(x, y)
    k = ((d < .96) * (np.exp(-((np.hypot(x + .25, y + .32) - .62) / .09) ** 2) * (y < -.25) * (x < .4) * 70 + np.exp(-((x - .5) ** 2 + (y - .62) ** 2) / .03) * 60))
    g[..., :3] += k[..., None] * np.array([1, .86, .66])
    add("METER", Image.fromarray(g.clip(0, 255).astype(np.uint8), "RGBA"), bpp=8)

    # --- garrafa de cachaça: fundo escuro + brilho aditivo por cima do fogo-fátuo
    prof = lambda y: 4.2 if y < 40 else 4.2 + 8.6 * (1 - math.cos(min(1, (y - 40) / 22) * math.pi)) / 2   # meia-largura
    def outline(k, y0, y1):
        ys = [y0 + (y1 - y0) * i / 40 for i in range(41)]
        return [(15 - prof(y) - k, y) for y in ys] + [(15 + prof(y) + k, y) for y in reversed(ys)]
    p = Sculpt(30, 104, 30, 166)
    p.poly(outline(0, 14, 163), (52, 92, 84))
    p.flush(3, gloss=.3, amb=.4)
    p.poly(outline(-1.8, 20, 159), (10, 20, 26))
    p.flush(1, lit=False, contact=0)
    p.poly([(9.4, 14), (20.6, 14), (20.6, 19), (9.4, 19)], (90, 140, 128))
    p.flush(1.2, gloss=.7)
    for y in (32, 35, 38):
        p.limb([(9.6, y), (15, y + 1.2), (20.4, y)], 2.6, 2.6, (214, 176, 112))
    p.flush(1, grain=p.grain(4, .9, 1.4, 4), bump=2)
    add("BOTTLE", p.done(), bpp=8)
    y, x = np.mgrid[0:104 * HD, 0:30 * HD] / HD
    hw = np.array([prof(v / HD * 1.6) - 1 for v in range(104 * HD)])[:, None]
    u = (x + .5 - 15) / hw
    v = np.exp(-((u + .58) / .13) ** 2) * .95 + np.exp(-((u - .72) / .10) ** 2) * .45 + np.exp(-((abs(u) - .97) / .10) ** 2) * .35
    v = v * (abs(u) < 1.02) * ((y > 13) & (y < 99)) * (.7 + .3 * np.sin(y * .11 + 1))
    V_im = np.round(v.clip(0, 1) * 12).astype(np.uint8)
    im = Image.fromarray(np.dstack([V_im * 14, V_im * 19, V_im * 18, np.full_like(V_im, 255)]), "RGBA")
    add("GLASS", im, additive=True)

    lb = Image.new("L", (64 * 8, 16 * 8), 0)                      # rótulo em pé, papel velho
    f = ImageFont.truetype(FONT, 104)
    t = Image.new("L", (900, 160), 0)
    ImageDraw.Draw(t).text((450, 80), "CACHA\xc7A", font=f, fill=255, anchor="mm")
    t = t.crop(t.getbbox()).resize((57 * 8, 11 * 8), Image.Resampling.LANCZOS)
    lb.paste(t, (28, 22))
    lb = np.asarray(lb.rotate(90, expand=True).resize((16 * SS, 64 * SS))).astype(float)[..., None] / 255
    pap = np.array([240, 222, 176]) * (.78 + .34 * noise(64 * SS, 16 * SS, [(6, 3), (30, 9)], 6))[..., None]
    e = np.zeros((64 * SS, 16 * SS, 1)); e[:int(1.3 * SS)] = e[-int(1.3 * SS):] = 1
    pap = pap * (1 - e) + np.array([176, 34, 26]) * e
    pap = pap * (1 - lb) + np.array([96, 16, 12]) * lb
    cur = np.cos(np.linspace(-1.1, .9, 16 * SS))[None, :, None]   # curva do vidro
    add("ROTULO", finish(Image.fromarray(np.dstack([(pap * cur).clip(0, 255), np.full((64 * SS, 16 * SS), 255)]).astype(np.uint8), "RGBA"), 16, 64), dither=True)

    p = Sculpt(34, 22, 34, 35)                                    # bica de cobre do alambique
    p.limb([(36, 8), (24, 7), (17, 10), (15, 20), (15, 27)], 9, 7.4, (214, 122, 66))
    p.flush(2.6, gloss=1, k=1.3)
    p.poly([(9.6, 25), (20.4, 25), (21, 30), (9, 30)], (240, 176, 90))
    p.poly([(25, 1), (30, 1), (30, 14), (25, 14)], (240, 176, 90))
    p.flush(1.3, gloss=.9)
    add("BICA", p.done(), dither=True)


def make_powers():
    """Ícones dos ataques da Batalha, como selos de xilogravura."""
    def seal(c):
        p = Sculpt(28, 20, 28, 32)
        p.poly([(1, 3), (14, 0), (27, 3), (28, 29), (14, 32), (0, 29)], (70, 40, 24))
        p.flush(1.4, grain=p.grain(3, 0, 1.4, 16), bump=1.6)
        p.poly([(3, 5), (14, 3), (25, 5), (25, 27), (14, 29), (3, 27)], c)
        p.flush(1, contact=.4)
        return p
    p = seal((34, 36, 74))                                        # Breu: lua minguante e olhos
    p.ell(14, 13, 8, 8, (246, 226, 150)); p.flush(1.4, gloss=.3)
    p.ell(18, 11, 7, 7, (34, 36, 74)); p.flush(1, contact=0)
    p.ell(9, 24, 1.7, 1.4, (255, 90, 40)); p.ell(15, 24, 1.7, 1.4, (255, 90, 40)); p.flush(.5, lit=False, contact=0)
    add("POW_BREU", p.done(), dither=True)
    p = seal((150, 44, 34))                                       # Corda arrebentada
    for y in (10, 22):
        p.limb([(4, y), (24, y)], 1.4, 1.4, (250, 236, 200), smooth=False)
    p.limb([(4, 16), (10, 16), (12, 10), (9, 7)], 2.2, 1.2, (255, 214, 90)); p.limb([(24, 16), (18, 16), (16, 22), (20, 25)], 2.2, 1.2, (255, 214, 90))
    p.flush(.8, gloss=.6)
    add("POW_CORDA", p.done(), dither=True)
    p = seal((222, 204, 160))                                     # Saci: gorro vermelho e cachimbo
    p.ell(14, 19, 6, 7, (60, 34, 26)); p.flush(1.6)
    p.blob([(7, 16), (9, 8), (16, 4), (22, 7), (19, 9), (21, 16), (14, 14)], (214, 24, 26)); p.flush(1.6, gloss=.3)
    p.limb([(16, 23), (21, 24), (22, 21)], 1.6, 2.6, (120, 70, 30)); p.ell(12, 19, 1.1, 1.3, (255, 240, 210)); p.ell(16.6, 19, 1.1, 1.3, (255, 240, 210))
    p.flush(.6)
    add("POW_SACI", p.done(), dither=True)
    p = seal((40, 96, 60))                                        # Dificuldade dobrada: notas despencando
    for y in (7, 15):
        p.poly([(6, y), (14, y + 8), (22, y), (22, y + 5), (14, y + 13), (6, y + 5)], (255, 220, 80))
    p.flush(1, gloss=.4)
    add("POW_DOBRO", p.done(), dither=True)
    p = Sculpt(16, 10, 16, 16)                                    # conto de réis
    p.ell(8, 8, 7.6, 7.6, (214, 150, 50)); p.flush(1.4, gloss=.8)
    p.ell(8, 8, 5.2, 5.2, (250, 206, 100)); p.flush(1, gloss=.8)
    p.poly([(7, 4.6), (9.4, 4.6), (9.4, 11.4), (7, 11.4)], (150, 90, 30)); p.flush(.5)
    add("CONTO", p.done(), dither=True)


def make_picture():
    im = Image.open(ROOT / "assets/raw/turma.png").resize((152, 124), Image.Resampling.LANCZOS).convert("RGBA")   # duas metades: página de 8 bits tem 128 px
    add("PIC_L", im.crop((0, 0, 76, 124)), bpp=8, dither=True)
    add("PIC_R", im.crop((76, 0, 152, 124)), bpp=8, dither=True)


# ---------------------------------------------------------------- fontes
def make_font(name, path, size, sx, chars, outline):
    """Fonte proporcional; o alongamento sx compensa o pixel estreito de 512x240."""
    k = 4
    font = ImageFont.truetype(path, size * k)
    asc, desc = font.getmetrics()
    top = int(asc * .02)
    H = size + 4 + int(size * .22)
    glyphs, x, y, W = {}, 0, 0, 248
    sheet = np.zeros((254, W), np.uint8)
    main_font, alt = font, ImageFont.truetype(FONT_ALT, int(size * k * .98))
    for ch in chars:
        font = alt if ch in ("L" if path == FONT_TEXT else "1") else main_font
        adv = font.getlength(ch) / k * sx
        w = max(3, int(round(adv)) + 2)
        g = Image.new("L", (int(w / sx * k) + 1, H * k), 0)
        ImageDraw.Draw(g).text((k / sx, k - top + asc), ch, font=font, fill=255, anchor="ls")
        g = np.asarray(g.resize((w, H), Image.Resampling.BOX)).astype(float) / 255
        g = (g * 1.35).clip(0, 1)
        if x + w > W:
            x, y = 0, y + H
        ink = np.round(g * 13).astype(int)
        if outline:
            pad = np.pad(g > .35, 1)
            near = np.zeros_like(g, bool)
            for dy in (0, 1, 2):
                for dx in (0, 1, 2):
                    near |= pad[dy:dy + H, dx:dx + w]
            cell = np.where(ink >= 3, ink + 2, np.where(near, 1, 0))
        else:
            cell = np.where(ink >= 3, ink + 2, 0)
        sheet[y:y + H, x:x + w] = cell
        glyphs[ord(ch)] = (x, y, w, max(2, w - 2))
        x += w
    sheet = sheet[: y + H]
    gray = [0, rgb555((10, 6, 10))] + [rgb555((v, v, v)) for v in np.linspace(40, 255, 14)]
    V.add_indexed(name, sheet, gray, 4)
    MANIFEST[name] = idx_img(sheet, gray)
    ink = [0, 0, 0, 0, 0] + [rgb555(mix(CREAM, INK, min(1, .35 + i / 9))) for i in range(11)]
    V.alias(name + "_INK", name, ink)
    return H, glyphs


def web_atlas(outdir):
    """Os mesmos sprites num PNG só, com a posição de cada um, para a versão web."""
    items = sorted(((n, im.convert("RGBA")) for n, im in MANIFEST.items() if not n.startswith("FONT")), key=lambda r: -r[1].height)
    sheet, pos = Image.new("RGBA", (1024, 1024)), {}
    x = y = rowh = 0
    for n, im in items:
        if x + im.width > 1024:
            x, y, rowh = 0, y + rowh + 2, 0
        sheet.paste(im, (x, y))
        pos[n] = [x, y, im.width, im.height]
        x, rowh = x + im.width + 2, max(rowh, im.height)
    assert y + rowh <= 1024, "atlas da web cheio"
    sheet.crop((0, 0, 1024, y + rowh)).save(outdir / "atlas.png", optimize=True)
    (outdir / "atlas.json").write_text(json.dumps(pos, separators=(",", ":")) + "\n")


def animal_jobs():
    import animals
    return [("make_animal", n, i) for n in animals.BICHOS for i in range(animals.frames(n))]


def main(outdir):
    outdir.mkdir(parents=True, exist_ok=True)
    make_fire()
    latin = "".join(chr(c) for c in range(33, 127)) + "ÀÁÂÃÄÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜàáâãäçèéêëìíîïñòóôõöùúûüºª"
    big = "0123456789!%():.,-+?ABCDEFGHIJKLMNOPQRSTUVWXYZÁÂÃÇÉÊÍÓÔÕÚabcdefghijklmnopqrstuvwxyzáãçéêíóôõú"
    fonts = [make_font("FONT_S", FONT_TEXT, 13, 1.30, latin, True), make_font("FONT_L", FONT, 19, 1.55, big, True)]
    jobs = [("make_yard",), ("make_band",)] + [("make_ghost", n, f) for n, k in GAIT.items() for f in range(k)]
    jobs += [("make_notes",), ("make_highway",), ("make_faces",), ("make_hud",), ("make_powers",)]
    jobs.insert(0, ("make_picture",))
    jobs += animal_jobs()
    with ProcessPoolExecutor() as ex:
        todo = [r for rec in ex.map(section, jobs) for r in rec]
    first = len(V.items)
    for name, img, kw in sorted(todo, key=lambda r: ("small" in r[2], -r[1].height)):   # os altos primeiro: sobra menos VRAM vazia
        add(name, img, **kw)
    order = {r[0]: i for i, r in enumerate(todo)}                 # o enum em C conta com quadros consecutivos
    V.items[first:] = sorted(V.items[first:], key=lambda it: order[it[0]])
    for n in sorted(CROPS, key=order.get):
        CROPS[n] = CROPS.pop(n)

    tdir = ROOT / "assets/tim"
    for old in tdir.glob("*.tim"):
        old.unlink()
    pak = b""
    for name, data in V.tims.items():
        (tdir / f"{name.lower()}.tim").write_bytes(data)
        pak += data + b"\0" * (-len(data) % 4)
    # TEX.PAK: 'TEXP', qtd, depois os TIMs em sequência (cada bloco informa o próprio tamanho)
    (outdir / "TEX.PAK").write_bytes(b"TEXP" + struct.pack("<I", len(V.tims)) + pak)
    assert len(pak) + 8 <= 512 << 10, "TEX.PAK não cabe em io[] (IO_BYTES, main.c)"

    L = ["// Gerado por tools/generate_assets.py. Não edite.", "#pragma once", "#include <stdint.h>",
         f"#define LEADIN_MS {LEADIN_MS}", f"#define TEXPAK_BYTES {len(pak) + 8}",
         "typedef struct { uint8_t u, v, w, h; uint16_t tpage, clut; } Sprite;",
         "typedef struct { uint8_t u, v, w, adv; } Glyph;", "enum {"]
    L += [f"\tSPR_{n}," for n, _ in V.items] + ["\tSPR_COUNT", "};", "extern const Sprite spr[SPR_COUNT];",
          "extern const Glyph glyphs[2][256];",
          "typedef struct { uint8_t x, y, w, h, fw, fh; } Crop;      // recorte dos bichos dentro do desenho inteiro",
          f"#define CROP_FIRST SPR_{next(iter(CROPS))}", f"extern const Crop crop[{len(CROPS)}];"]
    L += [f"#define FONT_{'SL'[i]}_H {h}" for i, (h, _) in enumerate(fonts)]
    (outdir / "assets_gen.h").write_text("\n".join(L) + "\n")
    C = ['#include "assets_gen.h"', "const Sprite spr[SPR_COUNT] = {"]
    C += [f"\t{{{i['u']}, {i['v']}, {i['w']}, {i['h']}, 0x{i['tpage']:x}, 0x{i['clut']:x}}}, // {n}" for n, i in V.items]
    C += ["};", f"const Crop crop[{len(CROPS)}] = {{"] + [f"\t{{{', '.join(map(str, c))}}}, // {n}" for n, c in CROPS.items()]
    (outdir / "crops.json").write_text(json.dumps(CROPS))
    C += ["};", "const Glyph glyphs[2][256] = {"]
    items = dict(V.items)
    for i, (h, g) in enumerate(fonts):
        base = items["FONT_" + "SL"[i]]
        C.append("\t{")
        sp = 5 if i == 0 else 9
        C.append(f"\t\t[32] = {{0, 0, 0, {sp}}},")
        C += [f"\t\t[{c}] = {{{base['u'] + x}, {base['v'] + y}, {w}, {a}}}," for c, (x, y, w, a) in g.items()]
        C.append("\t},")
    (outdir / "assets_gen.c").write_text("\n".join(C + ["};"]) + "\n")

    sheet = Image.new("RGBA", (1040, 1500), (54, 60, 84, 255))    # folha de conferência
    x = y = rowh = 0
    for n, im in MANIFEST.items():
        if x + im.width > 1040:
            x, y, rowh = 0, y + rowh + 4, 0
        sheet.alpha_composite(im.convert("RGBA"), (x, y))
        x, rowh = x + im.width + 4, max(rowh, im.height)
    sheet.crop((0, 0, 1040, y + rowh)).save(outdir / "contact_sheet.png")
    web_atlas(outdir)
    import ps1_hud
    ps1_hud.build(V, outdir)
    used = sum(p["bpp"] > 0 for p in V.pages)
    print(f"  {len(V.tims)} TIMs, {len(pak) // 1024} KB, {used}/16 páginas de textura, "
          f"{sum((~p['busy']).mean() for p in V.pages) * 100 // 16:.0f}% de sobra")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
