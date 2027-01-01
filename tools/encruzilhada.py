#!/usr/bin/env python3
"""A Encruzilhada, o terceiro cenário da web e do Android (issue 31): meia-noite, três estradas de terra, o cruzeiro com fitas, o oratório e as velas.
À mão: python3 tools/encruzilhada.py; grava web/assets/encruzilhada.webp e shared/cena/encruzilhada_gen.h (depois, tools/build_cena.sh).

São as formas da Feira (feira.py) e o mesmo pintor (raio.c), na câmera da cena, em três folhas de luz: a da lua, a das velas e a do fogo.
As fitas, a neblina, as chamas das velas e a procissão das almas são da cena (shared/cena/encruzilhada.c): aqui sai só o desenho de cada uma.
Rascunho: python3 tools/encruzilhada.py 12 pasta.
"""
import math
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

import feira as f
from common import ROOT
from feira import BULB, CLAY, FAR, H0, LEAF, PINE, PRINT, SHINY, W0, WHITE, hexa, tone, vary

MOON = (.60, .150)                                                 # onde a lua está, vista do olho: para o lado e para cima
CROSS = (-1250, 2950, 1010)                                        # o cruzeiro: x, z e altura; o braço é onde a coruja pousa
ARM = .76                                                          # a altura do braço, na do cruzeiro
LOG = (330, 3940)                                                  # o tronco caído em que o soim se senta
quad = [(0, 1, 2), (0, 2, 3)]
CANDLES, RIBBONS = [], []
bez = lambda pts: lambda t: sum(np.outer(c * t ** i * (1 - t) ** (3 - i), p) for i, (c, p) in enumerate(zip((1, 3, 3, 1), np.array(pts, float))))
ROADS = [(bez(((0, 100), (0, 2200), (-200, 4200), (-1500, 9500))), 330), (bez(((0, 2400), (900, 3300), (1700, 4100), (5200, 5600))), 250), (bez(((-200, 2600), (-1500, 3500), (-3000, 3900), (-6500, 4300))), 240)]


def ground():
    """Malha com a cor de cada lugar: as três estradas claras, com o rastro das rodas, e o mato em volta."""
    x = np.concatenate([np.linspace(-14000, -3400, 40)[:-1], np.linspace(-3400, 3400, 341), np.linspace(3400, 14000, 40)[1:]])
    z = np.concatenate([np.linspace(150, 5200, 260)[:-1], np.linspace(5200, 12000, 90)[:-1], np.linspace(12000, 26000, 20)])
    X, Z = np.meshgrid(x, z)
    path, ruts = np.zeros_like(X), np.zeros_like(X)
    for go, w in ROADS:
        p = go(np.linspace(0, 1, 160))
        d = np.full(X.shape, 1e9)
        for a, b in zip(p[:-1], p[1:]):
            v = b - a
            t = (((X - a[0]) * v[0] + (Z - a[1]) * v[1]) / (v @ v)).clip(0, 1)
            d = np.minimum(d, np.hypot(X - a[0] - v[0] * t, Z - a[1] - v[1] * t))
        wob = 34 * np.sin(X * .006 + Z * .004) + 18 * np.sin(X * .017 - Z * .013)
        path = np.maximum(path, 1 - ((d + wob - w * .72) / (w * .5)).clip(0, 1))
        ruts = np.maximum(ruts, np.exp(-((np.abs(d) - w * .42) / 42) ** 2) * (d < w))
    path = path ** 2 * (3 - 2 * path)
    c = np.array(hexa("4e4128")) * (1 - path[..., None]) + np.array(hexa("b98d5e")) * path[..., None]
    c = c * (1 - .38 * ruts[..., None] * path[..., None])
    P = np.stack([X, -9 * path - 7 * ruts * path, Z], -1)
    N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    f.W.grid(P, N * np.sign(N[..., 1:2]), P[..., [0, 2]], c, f.W.mat(10))
    return lambda a, b: path[np.abs(z - b).argmin(), np.abs(x - a).argmin()]


def hills():
    for z, h, seed, c in ((24000, 1250, 5, (.022, .024, .060)), (15000, 640, 8, (.012, .013, .034))):
        r = np.random.default_rng(seed)
        x = np.linspace(-30000, 30000, 260)
        y = sum(h * a * np.sin(x / b + r.uniform(0, 6)) for a, b in ((.32, 5200), (.18, 2300), (.09, 900), (.035, 330))) + h * .62
        P = np.stack([np.stack([x, y, x * 0 + z], 1), np.stack([x, x * 0 - 300, x * 0 + z], 1)])
        f.W.grid(P, np.broadcast_to([0, 0, -1.], P.shape), P[..., :2], c, f.W.mat(FAR))


def grass(path):
    """Capim seco nas beiras: três folhas curvas por touceira."""
    r = np.random.default_rng(7)
    P, N, C, T = [], [], [], []
    for _ in range(9000):
        z = 560 + 5900 * r.random() ** 1.7
        x = r.uniform(-1.35, 1.35) * z
        if path(x, z) > .35 or abs(x) < 260 and abs(z - 2640) < 330: continue
        k, a0 = r.uniform(.5, 1.25), r.uniform(0, 6)
        col = np.array(hexa(("8a7440", "6f6a38", "9a7c48")[r.integers(3)])) * r.uniform(.6, 1.1)
        for j in range(5):
            a = a0 + j * 1.3 + r.uniform(-.3, .3)
            d, h, w = np.array([math.cos(a), 0, math.sin(a)]), 78 * k * r.uniform(.6, 1.2), 3.4 * k
            s, b = np.array([-d[2], 0, d[0]]) * w, np.array([x, 0, z]) + d * 7
            m, e = b + d * h * .22 + [0, h * .62, 0], b + d * h * .62 + [0, h, 0]
            i = len(P)
            P += [b - s, b + s, m - s * .8, m + s * .8, e]; N += [(-d[0], .5, -d[2])] * 5; C += [col * .6, col * .6, col, col, col * 1.25]
            T += [(i, i + 1, i + 3), (i, i + 3, i + 2), (i + 2, i + 3, i + 4)]
    f.W.put(P, N, np.zeros((len(P), 2)), np.array(C), T, f.W.mat(LEAF, thin=.4))


def bare(x, z, k, seed, c="8a7f74", lean=.12):
    """Pé de pau da caatinga, seco e torto."""
    r = np.random.default_rng(seed)

    def go(q, d, l, w, n):
        a = q + d * l * .5 + r.normal(0, l * .10, 3)
        e = a + d * l * .5
        f.W.tube([q, a, e], [w, w * .85, w * .68], vary(hexa(c), .08), f.raw(), 7)
        if n:
            for _ in range(3 if n > 3 else 2):
                g = d + r.normal(0, .62, 3) * [1, .6, 1]
                g[1] += .12
                go(e, g / np.linalg.norm(g), l * r.uniform(.60, .84), w * .62, n - 1)
    with f.W.at(x, 0, z, k=k): go(np.zeros(3), np.array([lean, .98, .05]), 230, 36, 7)


def cactus(x, z, k=1.):
    """Mandacaru, com a flor que só abre de noite."""
    c, m = hexa("3f6a3c"), f.W.mat(CLAY, spec=.05)
    with f.W.at(x, 0, z, k=k):
        for pts, r in ((((0, 0, 0), (4, 300, 0), (0, 610, 0)), 40), (((0, 200, 0), (120, 230, 0), (140, 330, 0), (136, 500, 0)), 28), (((0, 260, 0), (-110, 290, 0), (-128, 380, 0), (-126, 470, 0)), 26)):
            f.W.tube(pts, [r] * (len(pts) - 1) + [r * .7], vary(c, .1), m, 10)
            f.W.ball(*pts[-1], r * .72, vary(c, .1), m, seg=10)
            for i in range(9):
                a = i * .698
                f.W.tube([np.array(q) + [math.cos(a) * r, 0, math.sin(a) * r] for q in pts], 2.6, hexa("8a9c68"), m, 4)
        f.W.lathe([(4, 636), (12, 652), (24, 672)], WHITE, m, 9)


def cross(x, z, h, k=1., yaw=0., roll=0., ribbons=False):
    c = hexa("5a3d28")
    with f.W.at(x, 0, z, k=k, yaw=yaw, roll=roll):
        t = h / 40 if ribbons else 13
        f.W.box(0, h / 2, 0, t, h / 2, t * .8, c, f.raw(), 4)
        f.W.box(0, h * ARM, -t * .5, h * .27, t * .85, t * .7, vary(c), f.raw(), 4)
        if not ribbons: return
        for s in (-1, 1): f.W.tube([(s * t * 1.5, h * ARM - t * 1.5, -t * 1.5), (-s * t * 1.5, h * ARM + t * 1.5, -t * 1.5)], 4, hexa("c2a878"), f.raw(), 5)      # a corda que amarra
        im = Image.new("RGB", (300, 90), (214, 196, 150))         # a tabuleta, com o ano e as letras de quem fincou
        ImageDraw.Draw(im).text((150, 45), "1877  S. C.", (66, 30, 18), ImageFont.truetype(str(ROOT / "assets/raw/Sancreek-Regular.ttf"), 50), "mm")
        f.W.box(0, h * .90, -t - 3, h * .085, h * .028, 4, hexa("c8b48a"), f.paint(), 2)
        picture(im, 0, h * .90, -t - 8, h * .16, h * .048)
        for i in range(13):                                       # onde nasce cada fita: a cena desenha e balança
            u = (i - 6) / 6 * h * .245
            if abs(u) > t * 1.6: RIBBONS.append((*f.W.spot(u, h * ARM - t * .6, -t * 1.4), (190, 250, 150, 290, 210, 170)[i % 6], i % 7))


def picture(im, x, y, z, w, h):
    f.W.put([(x - w / 2, y + h / 2, z), (x + w / 2, y + h / 2, z), (x + w / 2, y - h / 2, z), (x - w / 2, y - h / 2, z)], [(0, 0, -1)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], (1, 1, 1), quad, f.W.mat(PRINT, f.W.picture(im)))


def candle(x, z, h=36, y=0., power=5.5e4, r=8):
    """Vela com a cera escorrida; a chama é da cena, para tremer e apagar."""
    m, c = f.W.mat(SHINY, spec=.12, gloss=14, thin=.5), hexa("efe2c4")
    f.W.tube([(x, y, z), (x, y + h * .6, z), (x, y + h, z)], [r * 1.12, r, r * .92], c, m, 9)
    f.W.ball(x, y + 2, z, r * 1.9, c, m, (1, .3, 1), 10)
    for a in (.4, 2.5, 4.4): f.W.tube([(x + math.cos(a) * r * .9, y + h, z + math.sin(a) * r * .9), (x + math.cos(a) * r * 1.1, y + h * (.35 + .1 * a), z + math.sin(a) * r * 1.1)], [2, 3], c, m, 5)
    p = f.W.spot(x, y + h + 13, z)
    f.W.lamps.append((*(p + [0, 6, -12]), 8, *(np.array((1, .56, .22)) * power), 0))
    CANDLES.append(tuple(p))


def oratory(x, z, yaw, k=1.):
    """Oratório de beira de estrada: casinha caiada, com a cruz em cima, o santo no nicho e as promessas em volta."""
    white, blue = hexa("d8d0bc"), hexa("3a6a98")
    with f.W.at(x, 0, z, yaw=yaw, k=k):
        m = f.clay()
        f.W.box(0, 26, 60, 176, 26, 130, hexa("8a7c6c"), m, 6)
        for s in (-1, 1): f.W.box(s * 118, 200, 70, 34, 150, 90, white, m, 5)
        f.W.box(0, 92, 70, 90, 42, 90, white, m, 4); f.W.box(0, 335, 70, 152, 40, 92, white, m, 5); f.W.box(0, 220, 140, 90, 100, 12, hexa("5f86a8"), m, 2)
        for s in (-1, 1): f.W.sheet(lambda u, v: (s * 184 * v, 478 - 112 * v, -34 + 210 * u), 12, 10, lambda u, v: [np.where((v * 7) % 1 < .16, .4, 1) * q for q in hexa("a8583a")], m)      # telhado de duas águas
        P = [(-152, 372, -21), (152, 372, -21), (0, 466, -21)]
        f.W.put(P, [(0, 0, -1)] * 3, [(0, 0)] * 3, white, [(0, 1, 2)], m)
        f.W.box(0, 136, -26, 100, 5, 6, blue, m, 2)
        t = np.linspace(0, math.pi, 15)
        f.W.tube(np.stack([88 * np.cos(t), 254 + 62 * np.sin(t), t * 0 - 23], 1), 7, blue, m, 6)
        for s in (-1, 1): f.W.tube([(s * 88, 138, -23), (s * 88, 254, -23)], 7, blue, m, 6)
        f.W.tube([(0, 470, 0), (0, 574, 0)], 7, blue, m, 6); f.W.tube([(-32, 540, 0), (32, 540, 0)], 7, blue, m, 6)
        wood = f.W.mat(f.WOOD, spec=.08, gloss=18, scale=.8)      # o santo de madeira, de manto
        f.W.lathe([(34, 136), (38, 160), (28, 206), (16, 232)], hexa("7a3a24"), wood, 16)
        f.W.ball(0, 250, 40, 17, hexa("a87450"), wood, (1, 1.15, 1), 12); f.W.ball(0, 258, 47, 19, hexa("2a1a12"), wood, (1, 1, .9), 12)
        t = np.linspace(0, 2 * math.pi, 21)
        f.W.tube(np.stack([30 * np.cos(t), 252 + 30 * np.sin(t), t * 0 + 56], 1), 3, hexa("d8a83c"), f.W.mat(SHINY, spec=.5), 5)
        for i, (a, h) in enumerate(((-66, 26), (-46, 38), (48, 34), (68, 22))): candle(a, 10 + 14 * (i % 2), h, 136, 4.2e4, 6)
        for a, h, zz in ((-150, 30, -20), (136, 40, -26), (60, 24, -46)): candle(a, zz, h, 52, 5e4)
        for i, a in enumerate((-126, -104, 104, 128)):            # ex-votos: pé, mão e cabeça de pau, pendurados
            f.W.tube([(a, 330, -24), (a, 300, -28)], 1.5, hexa("c2a878"), f.raw(), 4)
            c = vary(hexa("a87848"))
            if i % 2: f.W.ball(a, 282, -34, 15, c, wood, (.85, 1.2, .85), 12); f.W.box(a, 262, -34, 6, 7, 6, c, wood, 2)
            else: f.W.tube([(a, 300, -34), (a + 2, 258, -34)], [8, 9], c, wood, 8); f.W.box(a + 2, 250, -44, 9, 7, 19, c, wood, 4)
        f.pot("quartinha", -96, 52, -36, .9); f.pot("moringa", 168, 0, -90, 1.)


def wheel(x, z, yaw, r=150):
    """Roda de carro de boi, encostada no pau."""
    m = f.raw()
    with f.W.at(x, r * .97, z, yaw=yaw, pitch=.20):
        a = np.linspace(0, 2 * math.pi, 41)
        for q in (r, r * .86): f.W.tube(np.stack([np.cos(a) * q, np.sin(a) * q, a * 0], 1), 13 if q == r else 8, hexa("5c4028"), m, 7)
        for i in range(3): f.W.box((i - 1) * r * .52, 0, 0, r * .245, r * (.78, .93, .78)[i], 9, vary(hexa("6d4a2e")), m, 3)
        with f.W.at(0, 0, 0, pitch=math.pi / 2): f.W.lathe([(24, -26), (30, -8), (30, 8), (22, 30)], hexa("4a3220"), m, 14)


def signpost(x, z):
    f.pole(x, z, 470)
    font = ImageFont.truetype(str(ROOT / "assets/raw/Sancreek-Regular.ttf"), 62)
    for y, s, text, yaw, c in ((418, 1, "Pedra do Causo", .10, "c9b184"), (346, -1, "Serra da Lua", -.12, "b99c6c"), (276, 1, "Fim do Mundo", .06, "a88a62")):
        with f.W.at(x, y, z - 18, yaw=yaw, roll=.03 * s):
            w = 330
            f.W.box(s * 60, 0, 6, w / 2, 27, 6, hexa(c), f.paint(), 2)
            im = Image.new("RGB", (520, 84), "#" + c)
            d = ImageDraw.Draw(im)
            f0, n = font, 62
            while d.textlength(text, f0) > 480: n -= 2; f0 = font.font_variant(size=n)
            d.text((260, 42), text, (52, 26, 16), f0, "mm")
            picture(im.filter(ImageFilter.GaussianBlur(.6)), s * 60, 0, -1, w - 8, 50)
            tip = s * 60 + s * w / 2
            f.W.put([(tip, 27, 1), (tip, -27, 1), (tip + s * 40, 0, 1)], [(0, 0, -1)] * 3, [(0, 0)] * 3, hexa(c), [(0, 1, 2)], f.paint())


def fence(x0, z0, x1, z1, n):
    """Mourões tortos e arame farpado."""
    tops = []
    for i in range(n):
        t = i / (n - 1)
        x, z, h = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, f.R.uniform(190, 250)
        lean = f.R.uniform(-26, 26)
        f.W.tube([(x, 0, z), (x + lean * .5, h * .5, z), (x + lean, h, z)], [13, 12, 10], vary(hexa("7a6a5a")), f.raw(), 7)
        tops.append(np.array([x, h, z, lean]))
    for a, b in zip(tops[:-1], tops[1:]):
        for k in (.42, .68, .92):
            t = np.linspace(0, 1, 9)[:, None]
            p, q = np.array([a[0] + a[3] * k, a[1] * k, a[2] - 12]), np.array([b[0] + b[3] * k, b[1] * k, b[2] - 12])
            f.W.tube(p + (q - p) * t - [0, 1, 0] * (14 * 4 * t * (1 - t)), 1.8, hexa("6a5648"), f.W.mat(SHINY, spec=.4), 4)


def build():
    path = ground()
    hills(); grass(path)
    x, z, h = CROSS
    for i in range(26):                                           # o pé do cruzeiro: pedras que cada um traz e deixa
        a, q = i * 2.4, 34 + 15 * math.sqrt(i) * 1.5
        f.W.ball(x + math.cos(a) * q, 26 * max(0, 1 - q / 170) + 14, z + math.sin(a) * q * .8, f.R.uniform(20, 38), vary(hexa("8a8078"), .3), f.clay(), (1.1, .75, 1), 10, yaw=a)
    cross(x, z, h, ribbons=True)
    for dx, dz, c in ((-96, -128, 44), (-52, -150, 30), (-14, -140, 54), (40, -152, 26), (84, -126, 40), (128, -100, 34), (-138, -92, 28)): candle(x + dx, z + dz, c, 3, 7e4)
    f.pot("quartinha", x + 172, 0, z - 120, 1.2); f.pot("panela", x - 196, 0, z - 96, .9)
    oratory(-2480, 3150, -.42, 1.25)                              # cada peça fica num vão entre os músicos, que tapam o resto
    for i, (a, b, c, r) in enumerate(((-1560, 3500, 300, .08), (-1330, 3760, 260, -.10), (-1780, 3860, 280, .05), (-560, 3900, 240, .12), (-960, 4150, 270, -.05))): cross(a, b, c, yaw=.2 * (i % 3 - 1), roll=r)
    candle(-1545, 3430, 32, 0, 8e4); candle(-550, 3850, 30, 0, 8e4)
    bare(1760, 3050, 1.75, 3); bare(-2600, 3700, 1.6, 8); bare(2700, 4300, 1.7, 5); bare(-420, 5600, 1.5, 12); bare(3700, 3500, 1.9, 21)
    cactus(2900, 3300, 1.35); cactus(-3560, 3100, 1.3); cactus(820, 5200, 1.2); cactus(-1700, 5000, 1.3)
    wheel(2330, 2900, .22)
    signpost(1370, 3180)
    fence(1750, 3500, 4300, 3150, 9); fence(-2200, 4600, -5600, 3500, 10)
    f.W.tube([(LOG[0] - 250, 74, LOG[1] + 40), (LOG[0], 78, LOG[1]), (LOG[0] + 230, 70, LOG[1] - 10)], [46, 44, 36], hexa("6a5a4a"), f.raw(), 12)       # o tronco do soim
    f.W.tube([(LOG[0] - 150, 90, LOG[1] + 20), (LOG[0] - 200, 190, LOG[1] + 10), (LOG[0] - 170, 260, LOG[1])], [18, 12, 5], hexa("6a5a4a"), f.raw(), 7)
    for i in range(11):                                           # as pedras da fogueira e o carvão no meio
        a = i * 2 * math.pi / 11
        f.W.ball(math.cos(a) * 178, 18, 2640 + math.sin(a) * 178, 36, vary(hexa("6f655c"), .3), f.clay(), (1.1, .8, 1), 12, yaw=a)
    f.W.ball(0, -2, 2640, 150, (.015, .012, .012), f.clay(), (1, .08, 1), 20)
    f.W.lamps.append((0, 200, 2640, 70, 1, 1, 1, 1))
    # a lua que clareia vem das costas de quem olha, senão tudo seria contraluz
    d = np.array([.55, .95, -.35])
    f.W.lamps.append((*(d * 60000), 900, *(np.array((.40, .52, 1.)) * .55 * (60000 ** 2) * (d @ d)), 2))


def soul(kind):
    """Uma alma da procissão: túnica e capuz de pano branco, o rosto no escuro e a vela na mão."""
    c = f.W.mat(f.CLOTH, thin=.35)
    white = hexa("d8d6d0")
    fold = lambda u, v: np.array(white) * (.82 + .18 * math.sin(u * 2 * math.pi * 11 + v * 2))
    f.W.lathe([(96, 6), (86, 60), (70, 160), (62, 236), (50, 292), (30, 318)], white, c, 44, squash=(1, .8), bands=fold)
    if kind < 2:
        f.W.lathe([(50, 292), (60, 330), (56, 380), (34, 424), (8, 452 + 30 * kind)], white, c, 30, squash=(1, .95), bands=fold)
        f.W.ball(0, 352, -44, 31, (.006, .006, .010), f.clay(), (1, 1.25, .7), 16)
    else:                                                        # a mulher de véu comprido
        f.W.lathe([(92, 150), (76, 230), (62, 320), (52, 390), (20, 428), (0, 432)], hexa("b8bccb"), c, 34, squash=(1, .9), bands=fold)
        f.W.ball(0, 352, -47, 29, (.006, .006, .010), f.clay(), (1, 1.3, .6), 16)
    for s in (-1, 1): f.W.tube([(s * 58, 276, 0), (s * 62, 214, -52), (s * 12, 232, -104)], [22, 22, 25], white, c, 10)
    f.W.tube([(0, 226, -112), (0, 300, -112)], 7, hexa("efe2c4"), f.W.mat(SHINY, thin=.5), 8)
    f.W.lamp(0, 322, -178, 8.5e4, (1, .62, .28), 9, glass=False); f.W.lamp(0, 250, -520, 9e4, (.62, .74, 1), 40, glass=False)
    if kind == 1: f.W.tube([(96, 0, -60), (96, 560, -60)], 6, PINE, f.raw(), 7); f.W.tube([(52, 480, -60), (140, 480, -60)], 6, PINE, f.raw(), 7)      # quem puxa leva a cruz


def fita(n=32, m=64):
    """Cetim: brilho no meio, sombra nas beiras."""
    x, y = np.linspace(-1, 1, n)[None], np.linspace(0, 1, m)[:, None]
    v = (.62 + .38 * np.exp(-((x - .25) / .4) ** 2)) * (1 - .25 * y) * np.ones((m, n))
    a = ((1 - np.abs(x)) * n / 3).clip(0, 1) * np.ones((m, n))
    return Image.fromarray((np.dstack([v, v, v, a]) * 255).astype(np.uint8), "RGBA")


def flame(n=64):
    """A chama da vela: pavio azulado, miolo branco, ponta laranja."""
    y, x = np.mgrid[0:1:n * 1j, -1:1:n * 1j]
    w = .30 * np.sin(np.pi * y.clip(0, 1) ** 1.5) ** .8 + .001
    k = np.exp(-(x / w) ** 2 * 1.2) * (y > .03) * (1 - ((y - .93) / .07).clip(0, 1))
    c = np.stack([k * 1.2, k * (.35 + .65 * y), k ** 2 * (.15 + .5 * y)], -1).clip(0, 1)
    h = (1 - np.hypot(x, (y - .62) * 2)).clip(0, 1) ** 2.6
    c = np.maximum(c, h[..., None] * np.array([.45, .22, .07]))
    return Image.fromarray(np.dstack([c * 255, np.full((n, n), 255)]).astype(np.uint8), "RGBA")


def compile_(tmp):
    tool = tmp / "raio"
    subprocess.run(["clang", "-O3", "-march=native", "-ffast-math", "-w", "-DNOITE", f"-DMOON_X={MOON[0]}f", f"-DMOON_Y={MOON[1]}f", "-o", tool, ROOT / "tools/raio.c", "-lm", "-lpthread"], check=True)
    return tool


def main():
    draft = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 260
    f.W, f.R = f.World(), np.random.default_rng(77)
    build()
    with tempfile.TemporaryDirectory() as tmp:
        tmp = draft or Path(tmp)
        tmp.mkdir(parents=True, exist_ok=True)
        tool, scene = compile_(tmp), tmp / "cena.bin"
        print(f.W.save(scene), "triângulos,", len(f.W.lamps), "luzes", flush=True)
        a, c = (f.shoot(tool, scene, W0, H0, n, m)[..., :3] for m in (0, 1))
        b = f.shoot(tool, scene, W0 // 2, H0 // 2, n, 2)[..., :3] * f.KF * 1.25
        sheet = Image.new("RGBA", (W0, 2048), (0, 0, 0, 0))
        img = lambda v: Image.fromarray((v.clip(0, 1) * 255 + f.R.uniform(0, 1, v.shape)).clip(0, 255).astype(np.uint8))
        half = lambda v: v.reshape(H0 // 2, 2, W0 // 2, 2, 3).mean((1, 3))
        edge = np.linspace(0, 240, H0)[:, None, None]
        dim = 1 - .70 * ((edge - 108) / 126).clip(0, 1) ** .8            # o chão some no escuro perto de quem joga
        a, c = a * dim, c * dim
        A, rects = tone(a), []

        def put(im, x, y):
            sheet.paste(im, (x, y))
            rects.append([x, y, *im.size])
        put(img(A), 0, 0); put(img(tone(a + c) - A), 0, H0)
        ac = half(a + c)
        glow = tone(ac + b) - tone(ac)
        ys, xs = np.nonzero((glow.max(-1) > 6 / 255).mean(1) > .02)[0], np.nonzero((glow.max(-1) > 6 / 255).mean(0) > .02)[0]
        fx, fy, fw, fh = int(xs[0]), int(ys[0]), int(xs[-1] - xs[0] + 1), int(ys[-1] - ys[0] + 1)
        soft = np.minimum(np.arange(fw), np.arange(fw)[::-1]).clip(0, 24) / 24
        put(img(glow[fy:fy + fh, fx:fx + fw] * soft[None, :, None]), 0, 2 * H0)
        k = 2 * np.array([1000 * 8 / W0, 240 * 8 / H0])
        warm = [round((fx - W0 / 4) * k[0]), round(fy * k[1]), round(fw * k[0]), round(fh * k[1])]
        x, y = W0 // 2 + 4, 2 * H0 + 4
        for im in (fita(), f.halo(), flame()): put(im, x, y); x += im.width + 6
        sizes = []
        for kind in range(3):                                         # as almas, com a luz da própria vela, sobre o preto: na cena, elas se somam
            f.W = f.World()
            with f.W.at(0, 0, 1000, yaw=.35): soul(kind)
            f.W.save(scene)
            lo, hi = (seen(q) for q in ((-190, 620, 1000), (190, -10, 1000)))
            lo, hi = lo.astype(int), hi.astype(int)
            s = f.shoot(tool, scene, W0, H0, n, 1, 0, (*lo, *hi))[..., :3]
            im = img(tone(s * 1.3 + 0)).convert("RGBA").resize((144, 288), Image.Resampling.LANCZOS)
            put(im, x, y); x += 150
            sizes.append((380, 630))
        f.W = f.World()
        sheet.save(ROOT / "web/assets/encruzilhada.webp", quality=84, alpha_quality=90, method=6)
        if draft: sheet.save(tmp / "folha.png"); Image.fromarray((tone(a + c * .8 + np.kron(b, np.ones((2, 2, 1))) * np.array((1, .45, .16)) * .5) * 255).astype(np.uint8)).resize((1600, 614)).save(tmp / "tudo.png")
    uv = ", ".join("{" + ", ".join(f"{v:.6f}f" for v in ((x + .5) / W0, (y + .5) / 2048, (w - 1) / W0, (h - 1) / 2048)) + "}" for x, y, w, h in rects)
    line = lambda rows: ", ".join("{" + ", ".join(str(round(v)) for v in r) + "}" for r in rows)
    p = bez(((-6200, 4250), (-3000, 4350), (400, 4700), (5600, 5500)))(np.linspace(0, 1, 400))      # vêm pela estrada da esquerda e vão pela da direita, de lado para quem olha
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    walk = np.stack([np.interp(np.linspace(0, s[-1], 48), s, p[:, i]) for i in (0, 1)], 1)
    (ROOT / "shared/cena/encruzilhada_gen.h").write_text(f"""// Feito por tools/encruzilhada.py: onde está cada peça na folha web/assets/encruzilhada.webp, e onde ela fica no mundo.
enum {{ WAY_SKY, WAY_WAX, WAY_FIRE, WAY_RIBBON, WAY_GLOW, WAY_FLAME, WAY_SOUL, WAY_RIBBONS = {len(RIBBONS)}, WAY_CANDLES = {len(CANDLES)}, WAY_STEPS = {len(walk)} }};
static const float way_at[][4] = {{{uv}}};
static const int16_t blaze[4] = {{{", ".join(map(str, warm))}}};      // onde o fogo clareia: x contado do meio, y, w, h, em 1/8 de ponto
static const struct {{ int16_t x, y, z, len; uint8_t c; }} ribbons[] = {{{line(RIBBONS)}}};
static const int16_t wicks[][3] = {{{line(CANDLES)}}};
static const int16_t path[][2] = {{{line(walk)}}};      // a estrada por onde vem a procissão das almas: x, z
""")
    print("folha:", (ROOT / "web/assets/encruzilhada.webp").stat().st_size // 1024, "KB")


def seen(p): return f.seen(np.array(p, float), W0, H0)


if __name__ == "__main__":
    main()
