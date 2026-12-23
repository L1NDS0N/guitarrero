#!/usr/bin/env python3
"""Gera toda a arte (xilogravura/cordel), grava .TIM, TEX.PAK e assets_gen.h."""
import math
import random
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

from common import LEADIN_MS, ROOT
from tim import Vram, rgb555

INK = (26, 16, 14)
CREAM = (240, 218, 172)
RUST = (178, 52, 28)
FIRE = [(255, 244, 170), (255, 196, 60), (250, 120, 20), (200, 48, 12)]
FONT = str(ROOT / "assets/raw/DejaVuSerif-Bold.ttf")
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


def carve(img, seed, color, density=.10, angle=.35, length=9):
    """Entalhes finos dentro da silhueta: a assinatura da xilogravura."""
    w, h = img.size
    big = img.resize((w * 3, h * 3), Image.Resampling.NEAREST)
    mask = big.getchannel("A").filter(ImageFilter.MinFilter(9))
    cut = Image.new("L", big.size, 0)
    d = ImageDraw.Draw(cut)
    r = random.Random(seed)
    for _ in range(int(w * h * density / 6)):
        x, y = r.uniform(0, w * 3), r.uniform(0, h * 3)
        a = angle + r.uniform(-.25, .25)
        l = r.uniform(.5, 1) * length * 3
        d.line([x, y, x + math.cos(a) * l, y + math.sin(a) * l], fill=255, width=3)
    cut = ImageChops.multiply(cut, mask)
    layer = Image.new("RGBA", big.size, color + (255,))
    big.paste(layer, (0, 0), cut)
    out = big.resize((w, h), Image.Resampling.BOX)
    out.putalpha(img.getchannel("A"))
    return out


def rim(img, color, dx=-1, dy=-1, s=.8):
    """Filete de luz da fogueira na borda da silhueta."""
    a = np.asarray(img).astype(float)
    al = a[..., 3] / 255
    edge = (al - np.roll(np.roll(al, -dx, 1), -dy, 0)).clip(0, 1) * s
    a[..., :3] = a[..., :3] * (1 - edge[..., None]) + np.array(color) * edge[..., None]
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


V = Vram()
MANIFEST = {}


def add(name, img, **kw):
    MANIFEST[name] = img
    V.add(name, img, **kw)


# ---------------------------------------------------------------- notas e esteira
LANES = [(20, 190, 60), (225, 35, 35), (250, 205, 20), (35, 95, 240), (250, 125, 15)]
SPECTRAL = (90, 215, 255)


def mix(a, b, t):
    return tuple(int(x + (y - x) * t) for x, y in zip(a, b))


def gem(color, hopo=False, star=False):
    p = Pen(64, 32, 128, 64)
    p.ell(64, 36, 62, 27, (10, 8, 8))                      # sombra/contorno
    p.ell(64, 33, 60, 26, (92, 88, 96))                    # aro metálico
    p.ell(64, 30, 58, 24, (225, 225, 235))
    p.ell(64, 31, 51, 20, (60, 52, 56))
    p.ell(64, 30, 47, 18, mix(color, (0, 0, 0), .35))
    p.ell(64, 28, 45, 16, color)
    p.ell(64, 25, 36, 10, mix(color, (255, 255, 255), .28))
    if star:                                               # nota de Star Power
        pts = []
        for i in range(16):
            a = i * math.pi / 8 - math.pi / 2
            r = 1 if i % 2 == 0 else .42
            pts.append((64 + 44 * r * math.cos(a), 27 + 17 * r * math.sin(a)))
        p.poly(pts, (255, 255, 255))
        p.ell(64, 27, 11, 4.5, color)
    elif hopo:
        p.ell(64, 26, 27, 10, mix(color, (255, 255, 255), .7))
        p.ell(64, 26, 20, 7, (255, 255, 255))
    else:
        p.ell(64, 27, 19, 7, (24, 18, 20))
        p.ell(64, 25.5, 16, 5, (200, 200, 210))
    return p.done()


def target(color, on):
    p = Pen(64, 32, 128, 64)
    p.ell(64, 34, 62, 28, (10, 8, 8))
    p.ell(64, 32, 60, 26, mix(color, (70, 40, 20), .45))
    p.ell(64, 30, 57, 23, mix(color, (255, 255, 255), .25 if on else 0))
    p.ell(64, 32, 44, 17, (16, 12, 12))
    if on:
        p.ell(64, 33, 39, 14, mix(color, (255, 255, 255), .55))
        p.ell(64, 33, 24, 8, (255, 255, 255))
    else:
        p.ell(64, 34, 36, 12, mix(color, (0, 0, 0), .72))
        p.ell(64, 33, 20, 6, (120, 84, 60))
    return p.done()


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
    n = tile_noise(128, 128, [(2, 24), (4, 48), (8, 64)], 3)      # veio ao comprido
    m = tile_noise(128, 128, [(4, 4), (9, 9)], 5)                 # manchas de queimado
    v = .30 + .55 * n - .38 * m
    v = v.clip(0, 1)[..., None]
    img = np.array([20, 11, 9]) + v * np.array([98, 58, 34])
    for x in range(0, 128, 32):                                   # frestas das tábuas
        img[:, x] *= .25
        img[:, x + 1] *= .65
        img[:, x + 2] *= 1.25
    im = Image.fromarray(img.clip(0, 255).astype(np.uint8)).convert("RGBA")
    add("WOOD", im)
    p = Pen(64, 8)                                                # traste de cobre
    for i, c in enumerate([(70, 32, 14), (150, 78, 34), (245, 176, 104), (214, 128, 66), (150, 74, 32), (86, 38, 18), (30, 14, 8)]):
        p.poly([(0, i + .5), (64, i + .5), (64, i + 1.5), (0, i + 1.5)], c)
    add("FRET", p.done())


# ---------------------------------------------------------------- fogo e brilhos
def ramp(stops, n=16):
    xs = np.linspace(0, 1, n)
    k = np.linspace(0, 1, len(stops))
    return [0] + [rgb555([np.interp(x, k, [s[c] for s in stops]) for c in range(3)]) for x in xs[1:]]


ORANGE = ramp([(0, 0, 0), (120, 20, 0), (230, 80, 6), (255, 150, 26), (255, 214, 90), (255, 250, 210)])
BLUE = ramp([(0, 0, 0), (8, 20, 110), (16, 80, 220), (50, 160, 255), (140, 226, 255), (240, 255, 255)])


def flame_frames(name, w, h, frames, seed, width=.40, base=.03):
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
        idx = np.round(v ** .8 * 15).astype(np.uint8)
        V.add_indexed(f"{name}{f}", idx, ORANGE, 4)
        MANIFEST[f"{name}{f}"] = idx_img(idx, ORANGE)
    for f in range(frames):
        V.alias(f"{name}_SP{f}", f"{name}{f}", BLUE)


def idx_img(idx, pal):
    lut = np.array([((c & 31) << 3, (c >> 5 & 31) << 3, (c >> 10 & 31) << 3, 255 if c else 0) for c in pal], np.uint8)
    return Image.fromarray(lut[idx], "RGBA")


def make_fire():
    flame_frames("BONFIRE", 64, 96, 6, 21)
    flame_frames("HIT", 48, 64, 4, 33, width=.44)
    y, x = np.mgrid[-1:1:64j, -1:1:64j]
    g = (1 - np.sqrt(x * x + y * y)).clip(0, 1) ** 1.7
    gray = ramp([(0, 0, 0), (255, 255, 255)])
    V.add_indexed("GLOW", np.round(g * 15).astype(np.uint8), gray, 4)
    y, x = np.mgrid[-1:1:8j, -1:1:8j]
    V.add_indexed("SPARK", np.round((1 - np.sqrt(x * x + y * y)).clip(0, 1) ** .8 * 15).astype(np.uint8), gray, 4)
    p = Pen(48, 12, 96, 24)                                       # par de olhos
    for cx in (26, 70):
        p.blob([(cx - 18, 14), (cx, 3), (cx + 18, 10), (cx, 21)], (255, 190, 40))
        p.ell(cx, 12, 5, 9, (255, 255, 235))
    add("EYES", p.done(), additive=True)


# ---------------------------------------------------------------- assombrações
SIL = (16, 12, 20)
CUT = (120, 62, 34)


def ghost(name, img, seed, angle=.35, dens=.10):
    img = carve(img, seed, CUT, density=dens, angle=angle)
    add(name, rim(img, (255, 140, 50), -1, -1, .75))


def mula(f):
    p = Pen(124, 92, 124, 92)
    b = [0, -4, -2, 2][f]
    legs = [  # (quadril, joelho, casco) por quadro do galope
        [((36, 56), (22, 66), (8, 74)), ((40, 56), (30, 70), (18, 82)), ((82, 54), (100, 58), (114, 66)), ((78, 56), (96, 66), (108, 78))],
        [((36, 56), (32, 72), (18, 82)), ((40, 56), (44, 70), (34, 84)), ((82, 54), (98, 66), (94, 82)), ((78, 56), (88, 70), (80, 84))],
        [((36, 56), (50, 66), (58, 80)), ((40, 56), (54, 70), (66, 84)), ((82, 54), (78, 68), (66, 78)), ((78, 56), (72, 70), (58, 76))],
        [((36, 56), (44, 70), (36, 86)), ((40, 56), (36, 72), (24, 84)), ((82, 54), (96, 60), (98, 76)), ((78, 56), (90, 68), (100, 82))],
    ][f]
    p.flame(16, 50 + b, 20, 30, f + 40, lean=-.5)                 # rabo de fogo
    for i, (a, k, c) in enumerate(legs):
        a, k = (a[0], a[1] + b), (k[0], k[1] + b * .5)
        p.limb([a, k, c], 12, 4.5, SIL)
        p.poly([(c[0] - 4, c[1] - 2), (c[0] + 4, c[1] - 2), (c[0] + 5, c[1] + 4), (c[0] - 4, c[1] + 4)], SIL)
    p.blob([(22, 44 + b), (40, 36 + b), (64, 40 + b), (84, 36 + b), (94, 46 + b), (86, 62 + b), (62, 62 + b), (38, 66 + b), (24, 58 + b)], SIL)
    p.limb([(82, 48 + b), (94, 36 + b), (100, 26 + b)], 22, 13, SIL)
    p.flame(103, 27 + b, 32, 27, f + 4, lean=-.35)                # no lugar da cabeça
    p.ell(100, 27 + b, 7, 2.6, (255, 210, 90))
    return p.done()


def boitata(f):
    p = Pen(124, 60)
    ph = f * math.pi / 2
    pts = [(x, 34 + (13 - x * .04) * math.sin(x * .075 - ph)) for x in range(6, 102, 4)]
    for i in range(1, len(pts) - 1, 2):                           # crista de labaredas
        x, y = pts[i]
        p.flame(x, y + 2, 13, 15 + (i * 7 + f * 5) % 7, i + f * 31, lean=-.3)
    for w, c in ((15, FIRE[3]), (11, FIRE[2]), (6, FIRE[1]), (2, FIRE[0])):
        p.limb(pts, w * .25, w, c, False)
    hx, hy = pts[-1]
    p.blob([(hx - 5, hy - 9), (hx + 10, hy - 10), (hx + 21, hy - 1), (hx + 12, hy + 4), (hx + 20, hy + 9), (hx + 4, hy + 10), (hx - 6, hy + 5)], FIRE[3])
    p.blob([(hx - 2, hy - 7), (hx + 9, hy - 8), (hx + 17, hy - 1), (hx + 7, hy + 2), (hx - 2, hy + 3)], FIRE[2])
    p.ell(hx + 7, hy - 4, 4.4, 3.8, (255, 255, 240))
    p.ell(hx + 8.2, hy - 4, 1.6, 3, (20, 6, 6))
    return p.done()


def lobisomem(f):
    p = Pen(76, 108)
    h = f * 2
    p.limb([(30, 60), (20, 80), (28, 104)], 19, 7, SIL)
    p.limb([(42, 62), (50, 82), (44, 104)], 19, 7, SIL)
    p.poly([(20, 101), (34, 101), (40, 107), (18, 107)], SIL)
    p.poly([(38, 101), (50, 101), (58, 107), (36, 107)], SIL)
    p.blob([(18, 42 + h), (28, 24 + h), (46, 22 + h), (56, 34 + h), (52, 54), (42, 70), (26, 68), (16, 58)], SIL)
    for i in range(7):                                            # pelo eriçado nas costas
        y = 26 + i * 5 + h
        x = 27 - i * 1.9
        p.poly([(x + 6, y - 3), (x - 8, y - 5), (x + 4, y + 5)], SIL)
    p.limb([(48, 34 + h), (62, 50 + h), (58, 70 + h * 2)], 13, 6, SIL)
    p.limb([(26, 38 + h), (12, 58 + h), (16, 78 - h * 2)], 13, 6, SIL)
    for x, y in ((58, 71 + h * 2), (16, 79 - h * 2)):
        for k in (-4, 0, 4):
            p.poly([(x + k - 2, y), (x + k + 2, y), (x + k * 1.6, y + 10)], SIL)
    p.blob([(40, 12 + h), (54, 8 + h), (62, 15 + h), (75, 20 + h), (73, 25 + h), (60, 29 + h), (46, 30 + h), (38, 22 + h)], SIL)
    p.poly([(42, 14 + h), (41, 0 + h), (50, 10 + h)], SIL)
    p.poly([(51, 11 + h), (55, -1 + h), (58, 12 + h)], SIL)
    for k in range(3):
        p.poly([(63 + k * 3.4, 23 + h), (66 + k * 3.4, 23 + h), (64.5 + k * 3.4, 27 + h)], (235, 225, 200))
    im = p
    out = im
    out.ell(56, 17 + h, 3.6, 2.6, (255, 60, 10))
    out.ell(56.4, 17 + h, 1.6, 1.8, (255, 240, 110))
    return p.done()


def curupira(f):
    p = Pen(56, 68)
    s = f * 2 - 1
    p.flame(27, 25, 36, 26, 70 + f, lean=.12 * s)                 # cabelo de fogo
    p.limb([(22, 46), (19, 56), (20, 64)], 8, 5, SIL)
    p.limb([(32, 46), (36, 56), (35, 64)], 8, 5, SIL)
    p.poly([(22, 61), (22, 67), (6, 67), (8, 63)], SIL)           # pés virados para trás
    p.poly([(37, 61), (37, 67), (21, 67), (24, 63)], SIL)
    p.blob([(18, 34), (27, 30), (37, 34), (36, 48), (27, 52), (18, 48)], SIL)
    p.ell(27, 24, 10, 10, SIL)
    p.limb([(35, 36), (46, 34 - f * 4), (47, 22 - f * 4)], 6, 4, SIL)
    p.limb([(19, 36), (9, 42), (11, 50 + f * 2)], 6, 4, SIL)
    for x in (23, 32):
        p.ell(x, 24, 2.7, 2.4, (255, 225, 60))
    p.poly([(22, 29), (33, 29), (30, 32), (25, 32)], (240, 220, 180))
    return p.done()


def caipora(f):
    p = Pen(92, 76)
    b = f * 2
    for (a, k, c) in ([((24, 54), (18, 62), (12, 72)), ((32, 56), (36, 64), (34, 74)), ((58, 54), (64, 62), (72, 70)), ((52, 56), (50, 64), (44, 72))] if f == 0 else
                      [((24, 54), (28, 62), (30, 74)), ((32, 56), (28, 64), (20, 72)), ((58, 54), (56, 64), (54, 74)), ((52, 56), (58, 64), (66, 72))]):
        p.limb([a, k, c], 8, 4, SIL)
    p.blob([(12, 48 - b), (26, 40 - b), (48, 40 - b), (66, 40 - b), (84, 50 - b), (87, 56 - b), (70, 60), (46, 62), (22, 60)], SIL)  # queixada
    p.poly([(64, 42 - b), (66, 32 - b), (72, 43 - b)], SIL)
    p.poly([(79, 57 - b), (83, 49 - b), (84, 58 - b)], (240, 225, 190))
    p.ell(73, 47 - b, 2, 1.8, (255, 70, 20))
    for i in range(8):
        p.poly([(18 + i * 6, 43 - b), (17 + i * 6, 34 - b), (23 + i * 6, 42 - b)], SIL)
    p.blob([(33, 22 - b), (42, 19 - b), (50, 24 - b), (49, 42 - b), (34, 42 - b)], SIL)     # caipora montada
    p.flame(40, 13 - b, 26, 13, 90 + f, lean=-.3)
    p.ell(42, 14 - b, 8, 8, SIL)
    p.limb([(46, 38 - b), (56, 44 - b), (54, 54 - b)], 7, 4, SIL)
    p.limb([(47, 25 - b), (57, 26 - b), (62, 20 - b)], 5, 4, SIL)
    p.limb([(50, 48 - b), (74, 2)], 2.2, 1.6, (90, 58, 36), False)
    p.poly([(71, 4), (79, -2), (76, 8)], (220, 200, 170))
    p.ell(45, 13 - b, 2.3, 2, (255, 230, 70))
    p.ell(39.5, 13 - b, 2, 2, (255, 230, 70))
    return p.done()


def make_ghosts():
    for f in range(4):
        ghost(f"MULA{f}", mula(f), f, .2)
    for f in range(4):
        add(f"BOITATA{f}", boitata(f))
    for f in range(2):
        ghost(f"LOBO{f}", lobisomem(f), 8, 1.2)
    for f in range(2):
        ghost(f"CURUPIRA{f}", curupira(f), 9, 1.3, .08)
    for f in range(2):
        ghost(f"CAIPORA{f}", caipora(f), 10, .4, .08)


# ---------------------------------------------------------------- quintal
def make_yard():
    leaf = (30, 34, 26)

    def tree(seed, w, h, spread):
        p = Pen(w, h)
        r = random.Random(seed)

        def grow(x, y, a, l, t, d):
            nx, ny = x + math.cos(a) * l, y + math.sin(a) * l
            p.limb([(x, y), ((x + nx) / 2 + r.uniform(-3, 3), (y + ny) / 2), (nx, ny)], t, t * .65, leaf)
            if d == 0:
                for _ in range(4):
                    p.ell(nx + r.uniform(-9, 9), ny + r.uniform(-6, 5), r.uniform(4, 8), r.uniform(3, 6), leaf)
                return
            for s in (-1, 1) if d < 4 else (-1, .1, 1):
                grow(nx, ny, a + s * r.uniform(.3, spread), l * r.uniform(.68, .85), t * .65, d - 1)
        grow(w * .5, h, -math.pi / 2, h * .25, 11, 4)
        return p.done()
    add("TREE", rim(carve(tree(4, 124, 112, .75), 2, (86, 66, 40), .06, 1.2), (150, 92, 40), 0, 1, .5))

    p = Pen(64, 100)                                              # mandacaru
    c, hi = (32, 44, 30), (92, 104, 52)
    for pts, w in (([(32, 100), (31, 60), (32, 8)], 14), ([(32, 66), (12, 60), (11, 30)], 10), ([(32, 54), (52, 48), (53, 18)], 10)):
        p.limb(pts, w, w * .9, c)
        for o in (-w * .22, w * .22):
            p.limb([(x + o, y) for x, y in pts], .9, .9, hi)
    p.ell(32, 5, 4, 4, (190, 60, 50))
    add("CACTUS", rim(p.done(), (200, 120, 50), -1, 0, .5))

    p = Pen(100, 124)                                             # carnaúba
    p.limb([(52, 124), (48, 80), (50, 36)], 8, 5, leaf)
    for i in range(15):
        a = math.pi * (1.0 + i / 14) if i % 2 else math.pi * (.85 + 1.3 * i / 14)
        l = 36 + (i * 7) % 9
        ex, ey = 50 + math.cos(a) * l * 1.2, 34 + math.sin(a) * l * .8
        p.limb([(50, 36), ((50 + ex) / 2, (36 + ey) / 2 - 3), (ex, ey)], 2, 1.4, leaf)
        for k in range(-3, 4):
            aa = a + k * .2
            p.poly([(ex - 6 * math.cos(a), ey - 6 * math.sin(a)), (ex + math.cos(aa) * 13, ey + math.sin(aa) * 11), (ex + math.cos(aa + .1) * 9, ey + math.sin(aa + .1) * 8)], leaf)
    add("PALM", p.done())

    p = Pen(124, 40)                                              # moita
    r = random.Random(3)
    for i in range(110):
        x = r.uniform(4, 120)
        hgt = r.uniform(12, 34) * (1 - (abs(x - 62) / 70) ** 2 * .5)
        p.poly([(x - 2.4, 40), (x + 2.4, 40), (x + r.uniform(-9, 9), 40 - hgt)], (26, 32, 22) if i % 4 else (52, 52, 30))
    add("BUSH", p.done())

    p = Pen(124, 52)                                              # cerca de varas
    for y in (16, 34):
        p.poly([(0, y), (124, y + 1), (124, y + 5), (0, y + 4)], (84, 52, 32))
    r = random.Random(8)
    for i in range(12):
        x = i * 10.3 + 1
        t = r.uniform(0, 7)
        col = mix((112, 72, 44), (66, 40, 26), r.random())
        p.poly([(x, 52), (x + r.uniform(-1, 1), t + 4), (x + 3.5, t), (x + 7, t + 4), (x + 7, 52)], col)
        p.limb([(x + 2.3, t + 8), (x + 2.6, 50)], .9, .9, (40, 24, 18))
    add("FENCE", carve(p.done(), 6, (150, 98, 58), .06, 1.55))

    p = Pen(124, 84)                                              # casinha de taipa
    wall, roof = (150, 96, 60), (120, 44, 26)
    p.poly([(12, 34), (112, 34), (112, 84), (12, 84)], wall)
    for i in range(7):
        p.poly([(12, 38 + i * 7), (112, 37 + i * 7), (112, 38 + i * 7), (12, 39 + i * 7)], (112, 68, 42))
    p.poly([(0, 38), (24, 8), (100, 8), (124, 38)], roof)
    for i in range(12):
        p.limb([(26 + i * 6.6, 9), (3 + i * 10.7, 37)], 1.2, 1.2, (74, 26, 18))
    p.poly([(52, 48), (72, 48), (72, 84), (52, 84)], (60, 34, 22))
    for x in (22, 86):
        p.poly([(x, 48), (x + 18, 48), (x + 18, 64), (x, 64)], (255, 196, 84))
        p.poly([(x + 8, 48), (x + 10, 48), (x + 10, 64), (x + 8, 64)], (70, 38, 22))
        p.poly([(x, 55), (x + 18, 55), (x + 18, 57), (x, 57)], (70, 38, 22))
    add("HOUSE", p.done())

    p = Pen(56, 36, 36, 36)                                       # lua cheia de cordel
    p.ell(18, 18, 17, 17, (244, 232, 196))
    for x, y, a in ((12, 12, 4), (23, 21, 5), (13, 25, 3), (25, 10, 2.4)):
        p.ell(x, y, a, a, (206, 190, 150))
    add("MOON", p.done())


# ---------------------------------------------------------------- banda
def make_band():
    p = Pen(76, 40)                                               # chapéu de couro (aba de meia-lua)
    lt, dk, st = (170, 104, 52), (92, 50, 24), (246, 214, 130)
    p.blob([(2, 27), (10, 10), (38, 1), (66, 10), (74, 27), (60, 31), (38, 25), (16, 31)], dk)
    p.blob([(6, 25), (13, 12), (38, 5), (63, 12), (70, 25), (58, 27), (38, 21), (18, 27)], lt)
    p.blob([(17, 38), (17, 27), (38, 21), (59, 27), (59, 38)], dk)
    for x, y, r_ in ((38, 13, 6), (20, 17, 4.5), (56, 17, 4.5)):
        p.poly([(x + r_ * (1 if i % 2 == 0 else .45) * math.cos(i * math.pi / 5 - math.pi / 2),
                 y + r_ * (1 if i % 2 == 0 else .45) * math.sin(i * math.pi / 5 - math.pi / 2)) for i in range(10)], st)
    for i in range(9):
        p.ell(20 + i * 4.5, 33, 1.2, 1.2, st)
    add("HAT", p.done())

    def instrument(body, top, dark, elec):
        q = Pen(124, 44)
        q.poly([(50, 18), (110, 18), (110, 24), (50, 24)], (110, 66, 36))
        for i in range(9):
            q.poly([(56 + i * 6, 18), (57 + i * 6, 18), (57 + i * 6, 24), (56 + i * 6, 24)], (210, 180, 120))
        q.poly([(108, 14), (123, 12), (123, 29), (108, 27)], dark)
        if elec:
            q.blob([(4, 24), (10, 8), (26, 10), (44, 3), (58, 5), (50, 14), (52, 27), (60, 37), (42, 40), (26, 34), (10, 38)], dark)
            q.blob([(7, 24), (12, 11), (27, 13), (44, 6), (52, 7), (46, 15), (48, 28), (54, 35), (42, 37), (26, 31), (12, 35)], body)
            for x in (24, 34, 42):
                q.poly([(x, 15), (x + 4, 15), (x + 4, 27), (x, 27)], (235, 235, 225))
        else:
            q.blob([(2, 21), (10, 3), (26, 4), (36, 9), (48, 6), (58, 21), (48, 36), (36, 33), (26, 38), (10, 39)], dark)
            q.blob([(5, 21), (12, 6), (26, 7), (36, 12), (47, 9), (55, 21), (47, 33), (36, 30), (26, 35), (12, 36)], body)
            q.ell(39, 21, 7, 7, top)
            q.ell(39, 21, 5, 5, (20, 10, 8))
            q.poly([(16, 14), (20, 14), (20, 28), (16, 28)], dark)
        q.poly([(18, 20.4), (118, 20.4), (118, 21.4), (18, 21.4)], (245, 235, 210))
        return q.done()
    add("GUITAR", instrument((206, 30, 24), CREAM, (40, 12, 12), True))
    add("BASS", instrument((36, 92, 150), CREAM, (14, 24, 44), True))
    add("VIOLAO", instrument((214, 142, 66), CREAM, (92, 48, 22), False))

    p = Pen(60, 60)                                               # pele da zabumba
    p.ell(30, 30, 29, 29, (120, 34, 22))
    p.ell(30, 30, 25, 25, (236, 214, 170))
    for i in range(12):
        a = i * math.pi / 6
        p.ell(30 + 27 * math.cos(a), 30 + 27 * math.sin(a), 1.7, 1.7, (246, 206, 90))
    p.poly([(30 + (13 if i % 2 == 0 else 6) * math.cos(i * math.pi / 8), 30 + (13 if i % 2 == 0 else 6) * math.sin(i * math.pi / 8)) for i in range(16)], INK)
    add("DRUM", p.done())
    make_faces()


FACES = {  # pele, cabelo, barba, extra
    "guitarist": ((196, 128, 84), (30, 20, 16), "bigode", None),
    "bassist": ((150, 92, 58), (24, 16, 14), "barba", "oculos"),
    "drummer": ((222, 160, 114), (92, 48, 24), None, "sardas"),
    "vo": ((186, 122, 84), (214, 210, 204), None, "ruga"),
    "menino": ((168, 104, 66), (34, 22, 18), None, "dente"),
}


def default_face(key):
    skin, hair, beard, extra = FACES[key]
    p = Pen(64, 64)
    dk, lt = mix(skin, (60, 16, 10), .4), mix(skin, (255, 226, 180), .35)
    p.poly([(0, 0), (64, 0), (64, 64), (0, 64)], skin)
    p.poly([(0, 0), (64, 0), (64, 9), (50, 13), (32, 10), (14, 13), (0, 9)], hair)
    p.poly([(0, 0), (5, 0), (4, 34), (0, 36)], hair)
    p.poly([(64, 0), (59, 0), (60, 34), (64, 36)], hair)
    p.blob([(8, 44), (18, 38), (24, 46), (14, 52)], lt)
    p.blob([(56, 44), (46, 38), (40, 46), (50, 52)], lt)
    for x in (20, 44):
        p.ell(x, 28, 8, 6.4, INK)
        p.ell(x, 28.4, 6.8, 5.2, (250, 244, 230))
        p.ell(x + 1, 28.6, 3, 3.8, (48, 26, 16))
        p.ell(x + 2, 27, 1.1, 1.2, (255, 255, 255))
        p.limb([(x - 9, 20.5 + (x < 30)), (x, 18), (x + 9, 20.5 + (x > 30))], 3.2, 2.6, hair)
    p.blob([(32, 28), (39, 41), (32, 45), (25, 41)], dk)
    p.blob([(32, 27), (37, 39), (32, 42), (27, 39)], mix(skin, lt, .5))
    if beard == "barba":
        p.blob([(3, 36), (12, 47), (32, 45), (52, 47), (61, 36), (60, 60), (32, 66), (4, 60)], hair)
    p.blob([(20, 50), (32, 48), (44, 50), (32, 59)], INK)
    p.poly([(23, 50.5), (41, 50.5), (39, 53.5), (25, 53.5)], (250, 244, 230))
    if beard == "bigode":
        p.blob([(12, 50), (24, 43), (32, 46), (40, 43), (52, 50), (40, 49), (32, 49), (24, 49)], hair)
    if extra == "oculos":
        for x in (20, 44):
            p.ell(x, 28, 11, 9, (20, 14, 14))
            p.ell(x, 28, 9, 7, (44, 40, 60))
            p.poly([(x - 5, 24), (x, 24), (x - 5, 31)], (150, 150, 190))
        p.poly([(29, 26), (35, 26), (35, 28), (29, 28)], (20, 14, 14))
    if extra == "sardas":
        for x, y in ((11, 40), (15, 43), (9, 45), (49, 43), (53, 40), (55, 45)):
            p.ell(x, y, 1.1, 1, dk)
    if extra == "ruga":
        for y in (14, 16.5):
            p.limb([(18, y + 1), (32, y), (46, y + 1)], .9, .9, dk)
        for s in (0, 64):
            q = lambda x: abs(s - x)
            p.limb([(q(11), 40), (q(16), 47), (q(15), 54)], 1.2, 1, dk)
    if extra == "dente":
        p.poly([(31, 50.5), (35, 50.5), (35, 53.5), (31, 53.5)], INK)
    return p.done().convert("RGB")


def make_faces():
    for key in FACES:
        src = next((q for e in ("png", "jpg", "jpeg", "webp")
                    for q in [ROOT / "assets/faces" / f"{key}.{e}"] if q.exists()), None)
        if src:
            im = ImageOps.exif_transpose(Image.open(src)).convert("RGBA")
            bg = Image.new("RGBA", im.size, (120, 78, 52, 255))
            im = Image.alpha_composite(bg, im).convert("RGB")
            im = ImageOps.fit(im, (64, 64), Image.Resampling.LANCZOS)
            im = ImageOps.autocontrast(im, 1)
            print(f"  rosto {key}: {src.name}")
        else:
            im = default_face(key)
        a = np.asarray(im).astype(float)                          # reflexo quente da fogueira
        glow = np.linspace(.10, .30, 64)[:, None, None]
        a = a * np.array([1.08, .93, .76])
        a = a * (1 - glow) + np.array([255, 128, 36]) * (a.mean(-1, keepdims=True) / 200) * glow
        im = Image.fromarray(a.clip(8, 255).astype(np.uint8)).convert("RGBA")
        add(f"FACE_{key.upper()}", im, bpp=8)


# ---------------------------------------------------------------- HUD de cordel
def make_hud():
    n = tile_noise(112, 112, [(5, 5), (14, 14), (56, 56)], 12)
    f = tile_noise(112, 112, [(56, 7), (112, 14)], 13)
    img = np.array(CREAM) * (.80 + .17 * n + .08 * f)[..., None]
    add("PAPER", Image.fromarray(img.clip(0, 255).astype(np.uint8)).convert("RGBA"), bpp=8)

    def strip(vert):
        q = Pen(12, 64) if vert else Pen(64, 12)
        k = (lambda x, y: (y, x)) if vert else (lambda x, y: (x, y))
        q.poly([k(0, 0), k(64, 0), k(64, 12), k(0, 12)], INK)
        for i in range(4):
            x = i * 16
            q.poly([k(x + 1.5, 6), k(x + 8, 2.2), k(x + 14.5, 6), k(x + 8, 9.8)], CREAM)
            q.poly([k(x + 5, 6), k(x + 8, 4.3), k(x + 11, 6), k(x + 8, 7.7)], RUST)
            q.poly([k(x - 2, 0.8), k(x + 2, 0.8), k(x, 3)], CREAM)
            q.poly([k(x - 2, 11.2), k(x + 2, 11.2), k(x, 9)], CREAM)
        return q.done()
    add("BORDER_H", strip(False))
    add("BORDER_V", strip(True))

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
    m = Image.new("L", (W, H), 0)
    m.paste(tmp.resize((W - 60, H - 48), Image.Resampling.LANCZOS), (30, 24))
    p.im.paste(INK + (255,), (0, 0), m.filter(ImageFilter.MaxFilter(23)))
    p.im.paste(CREAM + (255,), (0, 0), m)
    grad = Image.new("RGBA", (W, H))
    gd = ImageDraw.Draw(grad)
    for y in range(H):
        gd.line([0, y, W, y], fill=mix((255, 214, 96), (214, 60, 24), max(0, min(1, (y / H - .2) / .65))) + (255,))
    p.im.paste(grad, (0, 0), m)
    cut = Image.new("L", (W, H), 0)
    cd = ImageDraw.Draw(cut)
    for _ in range(330):
        a, b = r.uniform(0, W), r.uniform(H * .45, H)
        l = r.uniform(20, 70)
        cd.line([a, b, a + l, b - l * .3], fill=255, width=5)
    p.im.paste(INK + (255,), (0, 0), ImageChops.multiply(cut, m.filter(ImageFilter.MinFilter(9))))
    add("LOGO", p.done())

    p = Pen(120, 64, 120, 102)                                    # medidor em ferro e cobre
    cx, cy = 60, 88
    arc = lambda r0, r1, a0, a1, c: p.poly(
        [(cx + r0 * math.cos(math.radians(a)), cy - r0 * math.sin(math.radians(a))) for a in range(a0, a1 + 1, 3)]
        + [(cx + r1 * math.cos(math.radians(a)), cy - r1 * math.sin(math.radians(a))) for a in range(a1, a0 - 1, -3)], c)
    arc(0, 60, 0, 180, (46, 28, 20))
    p.poly([(0, 88), (120, 88), (116, 102), (4, 102)], (46, 28, 20))
    arc(0, 57, 0, 180, (170, 96, 50))
    arc(0, 53, 0, 180, (108, 58, 32))
    p.poly([(4, 87), (116, 87), (112, 99), (8, 99)], (150, 84, 44))
    arc(0, 50, 0, 180, (30, 22, 22))
    arc(29, 47, 120, 180, (206, 34, 24))
    arc(29, 47, 60, 120, (238, 190, 36))
    arc(29, 47, 0, 60, (44, 168, 62))
    for a in range(12, 180, 12):
        arc(41, 47, a, a + 3, (30, 22, 22))
    for a in range(9, 180, 18):
        p.ell(cx + 55 * math.cos(math.radians(a)), cy - 55 * math.sin(math.radians(a)), 1.8, 1.8, (244, 190, 130))
    p.ell(cx, cy, 11, 11, (190, 112, 60))
    p.ell(cx, cy, 7, 7, (60, 34, 24))
    add("METER", p.done(), bpp=8)

    def hatstar(on):
        q = Pen(48, 30, 48, 48)
        pt = lambda r_, k: [(24 + r_ * (1 if i % 2 == 0 else k) * math.cos(i * math.pi / 5 - math.pi / 2),
                             25 + r_ * (1 if i % 2 == 0 else k) * math.sin(i * math.pi / 5 - math.pi / 2)) for i in range(10)]
        a, b, c = ((92, 50, 24), (206, 132, 62), (255, 222, 130)) if on else ((60, 44, 36), (120, 96, 76), (150, 124, 98))
        q.poly(pt(24, .5), INK)
        q.poly(pt(21, .5), a)
        q.poly(pt(18, .5), b)
        q.poly(pt(9, .45), c)
        for i in range(5):
            t = i * 2 * math.pi / 5 - math.pi / 2
            q.ell(24 + 13.5 * math.cos(t), 25 + 13.5 * math.sin(t), 1.6, 1.6, c)
        return q.done()
    add("STAR_ON", hatstar(True))
    add("STAR_OFF", hatstar(False))
    make_vignette()


def make_vignette():
    """Gravura do menu: sol, mandacaru e tocador, só tinta sobre papel."""
    p = Pen(160, 116, 160, 186)
    cx, cy = 80, 78
    for i in range(24):
        a = i * math.pi / 12
        l = 74 if i % 2 else 62
        p.poly([(cx + 44 * math.cos(a - .07), cy + 44 * math.sin(a - .07)), (cx + l * math.cos(a), cy + l * math.sin(a)),
                (cx + 44 * math.cos(a + .07), cy + 44 * math.sin(a + .07))], RUST)
    p.ell(cx, cy, 41, 41, RUST)
    p.ell(cx, cy, 37, 37, (232, 176, 86))
    p.poly([(0, 164), (30, 156), (80, 161), (130, 155), (160, 163), (160, 186), (0, 186)], INK)
    for i in range(16):
        p.limb([(6 + i * 10, 170 + i % 3 * 4), (12 + i * 10, 168 + i % 3 * 4)], 1.4, .6, CREAM)
    for bx, s in ((20, 1), (143, .8)):
        for pts, w in (([(0, 0), (0, -44), (0, -84)], 13), ([(0, -30), (-14, -36), (-14, -60)], 8), ([(0, -40), (13, -46), (13, -72)], 8)):
            q = [(bx + x * s, 162 + y * s) for x, y in pts]
            p.limb(q, w * s, w * s * .9, INK)
            p.limb(q, 1.2, 1.2, CREAM)
    p.limb([(72, 128), (60, 146), (62, 170)], 15, 9, INK)
    p.limb([(86, 128), (102, 144), (100, 170)], 15, 9, INK)
    p.blob([(62, 88), (80, 82), (98, 88), (96, 128), (80, 136), (64, 128)], INK)
    for i in range(6):
        p.limb([(68, 96 + i * 6), (92, 94 + i * 6)], 1.3, .7, CREAM)
    p.ell(80, 66, 14, 16, INK)
    p.blob([(68, 62), (80, 57), (92, 62), (90, 77), (80, 82), (70, 77)], CREAM)
    for x in (75, 86):
        p.ell(x, 67, 2, 2, INK)
    p.limb([(73, 74), (80, 72), (87, 74)], 2.4, 2.4, INK)
    p.blob([(46, 58), (54, 42), (80, 32), (106, 42), (114, 58), (98, 60), (80, 53), (62, 60)], INK)
    for x, y in ((80, 43), (62, 49), (98, 49)):
        p.poly([(x + (6 if i % 2 == 0 else 2.6) * math.cos(i * math.pi / 5 - math.pi / 2),
                 y + (6 if i % 2 == 0 else 2.6) * math.sin(i * math.pi / 5 - math.pi / 2)) for i in range(10)], CREAM)
    p.limb([(66, 124), (142, 78)], 5, 5, CREAM, False)
    p.limb([(66, 124), (142, 78)], 3.4, 3.4, INK, False)
    p.blob([(44, 128), (54, 108), (70, 114), (88, 102), (92, 116), (80, 126), (78, 142), (56, 146)], CREAM)
    p.blob([(47, 128), (56, 112), (70, 117), (86, 106), (88, 115), (77, 124), (75, 139), (58, 142)], RUST)
    p.limb([(62, 94), (48, 112), (68, 124)], 9, 6, INK)
    p.limb([(97, 94), (114, 108), (116, 96)], 9, 6, INK)
    add("VIGNETTE", p.done())


# ---------------------------------------------------------------- fontes
def make_font(name, size, sx, chars, outline):
    """Fonte proporcional; o alongamento sx compensa o pixel estreito de 512x240."""
    k = 4
    font = ImageFont.truetype(FONT, size * k)
    asc, desc = font.getmetrics()
    top = int(asc * .02)
    H = size + 4 + int(size * .22)
    glyphs, x, y, W = {}, 0, 0, 248
    sheet = np.zeros((254, W), np.uint8)
    for ch in chars:
        adv = font.getlength(ch) / k * sx
        w = max(3, int(round(adv)) + 2)
        g = Image.new("L", (int(w / sx * k) + 1, H * k), 0)
        ImageDraw.Draw(g).text((k / sx, k - top), ch, font=font, fill=255)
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


def main(outdir):
    outdir.mkdir(parents=True, exist_ok=True)
    make_notes()
    make_highway()
    make_fire()
    make_ghosts()
    make_yard()
    make_band()
    make_hud()
    latin = "".join(chr(c) for c in range(33, 127)) + "ÀÁÂÃÄÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜàáâãäçèéêëìíîïñòóôõöùúûüºª"
    big = "".join(chr(c) for c in range(33, 97)) + "ÁÂÃÇÉÊÍÓÔÕÚabcdefghijklmnopqrstuvwxyzáãéêíóú"
    fonts = [make_font("FONT_S", 11, 1.32, latin, True), make_font("FONT_L", 17, 1.40, big, True)]

    tdir = ROOT / "assets/tim"
    for old in tdir.glob("*.tim"):
        old.unlink()
    pak = b""
    for name, data in V.tims.items():
        (tdir / f"{name.lower()}.tim").write_bytes(data)
        data += b"\0" * (-len(data) % 4)
        pak += data
    # TEX.PAK: 'TEXP', qtd, depois os TIMs em sequência (cada bloco informa o próprio tamanho)
    (outdir / "TEX.PAK").write_bytes(b"TEXP" + struct.pack("<I", len(V.tims)) + pak)

    L = ["// Gerado por tools/generate_assets.py. Não edite.", "#pragma once", "#include <stdint.h>",
         f"#define LEADIN_MS {LEADIN_MS}", f"#define TEXPAK_BYTES {len(pak) + 8}",
         "typedef struct { uint8_t u, v, w, h; uint16_t tpage, clut; } Sprite;",
         "typedef struct { uint8_t u, v, w, adv; } Glyph;", "enum {"]
    L += [f"\tSPR_{n}," for n, _ in V.items] + ["\tSPR_COUNT", "};", "extern const Sprite spr[SPR_COUNT];",
          "extern const Glyph glyphs[2][256];"]
    L += [f"#define FONT_{'SL'[i]}_H {h}" for i, (h, _) in enumerate(fonts)]
    (outdir / "assets_gen.h").write_text("\n".join(L) + "\n")
    C = ['#include "assets_gen.h"', "const Sprite spr[SPR_COUNT] = {"]
    C += [f"\t{{{i['u']}, {i['v']}, {i['w']}, {i['h']}, 0x{i['tpage']:x}, 0x{i['clut']:x}}}, // {n}" for n, i in V.items]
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
    used = sum(p["bpp"] > 0 for p in V.pages)
    print(f"  {len(V.tims)} TIMs, {len(pak) // 1024} KB, {used}/16 páginas de textura")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
