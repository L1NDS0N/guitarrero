#!/usr/bin/env python3
"""Suvenires da estante e adornos do rosto, na web e no Android. python3 tools/vida_art.py [folha.png] (à mão, depois de hd_atlas.py)

Escreve web/assets/vida.webp, na ordem de "suvenires" e depois "adornos" em shared/vida.json: COLS por linha, SIDE de lado.
O adorno é desenhado para um rosto de frente no meio do quadro (medidas em centésimos; a folha guarda de -12,5 a 112,5); quem o põe no
lugar em cada retrato é "ancoras", no mesmo arquivo: [x, y, tamanho, giro]. Com folha.png, grava também os vinte rostos vestidos.
"""
import json
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

import retratos as r
import wood
from common import ROOT

SIDE, COLS, K = 160, 6, 4
N = SIDE * K
T = json.loads((ROOT / "shared/vida.json").read_text())
WOOD, CLAY, IRON, STRAW, RED, BONE, GOLD, DARK = (150, 92, 48), (190, 96, 56), (120, 122, 134), (226, 186, 104), (178, 36, 26), (240, 224, 186), (236, 178, 60), (42, 22, 16)


def shape(draw, lo=0., hi=100.):
    im = Image.new("RGBA", (N, N))
    s = N / (hi - lo)
    draw(ImageDraw.Draw(im), lambda *p: [(v - lo) * s for v in p], s)
    return im


def carve(draw, wear=.25, seed=3, lo=0., hi=100., round_=2.2):
    """Peça maciça: o veio da madeira por dentro da tinta e a quina arredondada pela luz da fogueira."""
    im = shape(draw, lo, hi)
    out = np.asarray(wood.paint(im, wear, seed)).astype(float)
    al = np.asarray(im)[..., 3] / 255.
    hgt = np.sqrt(wood.blur(al, N * .028).clip(0, 1)) * 26
    lum = np.asarray(im.convert("L")).astype(float)
    hgt = wood.blur(hgt + lum * .035, N * .004)
    light = wood.shine(hgt, round_)
    out[..., :3] = (out[..., :3] * light * 1.02).clip(0, 255)
    return Image.fromarray(out.astype(np.uint8), "RGBA")


def stack(*parts, drop=True):
    im = Image.new("RGBA", (N, N))
    for p in parts:
        if drop:
            dark = Image.new("RGBA", im.size)
            dark.paste((8, 4, 6, 150), (N // 90, N // 60), p)
            im.alpha_composite(dark.filter(ImageFilter.GaussianBlur(N / 70)))
        im.alpha_composite(p)
    return im


def glow(x, y, rad, color, k=1.):
    yy, xx = np.mgrid[0:N, 0:N] / N * 100
    a = (1 - np.hypot(xx - x, yy - y) / rad).clip(0, 1) ** 1.8 * 255 * k
    return Image.fromarray(np.dstack([np.full((N, N, 3), color, float), a]).astype(np.uint8), "RGBA")


def line(d, q, s, pts, color, w):
    d.line(q(*pts), fill=color, width=round(w * s), joint="curve")
    for i in range(0, len(pts), 2):
        x, y = q(pts[i], pts[i + 1])
        d.ellipse((x - w * s / 2, y - w * s / 2, x + w * s / 2, y + w * s / 2), fill=color)


# ------------------------------------------------ suvenires

def pife():
    def tube(d, q, s):
        line(d, q, s, (14, 76, 86, 26), (206, 158, 84), 13)
        for t in (.06, .5, .95):
            x, y = 14 + 72 * t, 76 - 50 * t
            line(d, q, s, (x - 3.6, y - 5.4, x + 3.6, y + 5.4), RED, 4.4)

    def holes(d, q, s):
        for t in (.2, .58, .66, .74, .82, .89):
            x, y = 14 + 72 * t, 74.5 - 50 * t
            d.ellipse(q(x - 2.5, y - 2.3, x + 2.5, y + 2.3), fill=DARK)
    return stack(carve(tube, .15, 4), carve(holes, 0, 2))


def ganza():
    def body(d, q, s):
        d.rounded_rectangle(q(16, 34, 84, 66), 15 * s, fill=(176, 180, 190))
        for x in (30, 50, 70):
            d.rectangle(q(x - 2, 34, x + 2, 66), fill=(120, 124, 136))
        for x in (19, 81):
            d.rounded_rectangle(q(x - 5, 32, x + 5, 68), 4 * s, fill=RED)

    def dots(d, q, s):
        for i in range(4):
            for j in range(3):
                x, y = 25 + i * 16 + (j % 2) * 4, 42 + j * 8
                d.ellipse(q(x - 1.1, y - 1.1, x + 1.1, y + 1.1), fill=(70, 72, 82))
    im = stack(carve(body, 0, 8, round_=2.8), shape(dots))
    return im.rotate(24, Image.Resampling.BICUBIC)


def candeeiro():
    def base(d, q, s):
        d.polygon(q(30, 88, 36, 58, 64, 58, 70, 88), fill=(186, 60, 36))
        d.ellipse(q(28, 82, 72, 94), fill=(150, 40, 26))
        d.rectangle(q(43, 48, 57, 60), fill=GOLD)
        line(d, q, s, (68, 66, 82, 62, 82, 78, 70, 80), (150, 40, 26), 4)

    def wick(d, q, s):
        d.rectangle(q(47, 41, 53, 49), fill=(80, 60, 50))

    def fire(d, q, s):
        d.polygon(q(50, 8, 58, 24, 60, 34, 55, 42, 45, 42, 40, 34, 43, 24), fill=(255, 150, 40))
        d.polygon(q(50, 20, 55, 31, 54, 40, 46, 40, 45, 31), fill=(255, 236, 150))
    return stack(glow(50, 28, 40, (255, 140, 40), .8), carve(base, .3, 6), carve(wick, 0, 1), shape(fire).filter(ImageFilter.GaussianBlur(N / 160)), drop=False)


def boi():
    def body(d, q, s):
        for x in (27, 38, 62, 73):
            d.rounded_rectangle(q(x - 5, 58, x + 5, 86), 3 * s, fill=(170, 80, 46))
        d.ellipse(q(18, 36, 80, 74), fill=CLAY)
        d.ellipse(q(52, 28, 78, 54), fill=CLAY)
        line(d, q, s, (20, 48, 12, 60, 14, 72), (150, 70, 40), 3)

    def head(d, q, s):
        for a in (-1, 1):
            line(d, q, s, (74 + a * 7, 33, 74 + a * 15, 27, 74 + a * 13, 17), BONE, 4.6)
            d.ellipse(q(74 + a * 13 - 6, 34, 74 + a * 13 + 6, 42), fill=(170, 80, 46))
        d.rounded_rectangle(q(62, 28, 86, 62), 10 * s, fill=(206, 110, 66))
        d.rounded_rectangle(q(64, 50, 84, 64), 6 * s, fill=(230, 160, 116))

    def look(d, q, s):
        for a in (-1, 1):
            d.ellipse(q(74 + a * 6 - 2.4, 39, 74 + a * 6 + 2.4, 44), fill=DARK)
            d.ellipse(q(74 + a * 4 - 1.3, 55, 74 + a * 4 + 1.3, 59), fill=DARK)
        for x, y in ((30, 48), (40, 54), (50, 47), (36, 62), (56, 60)):                  # florzinhas pintadas a palito
            for k in range(5):
                u, v = x + 2.6 * np.cos(k * 1.257), y + 2.6 * np.sin(k * 1.257)
                d.ellipse(q(u - 1.3, v - 1.3, u + 1.3, v + 1.3), fill=BONE)
            d.ellipse(q(x - 1.2, y - 1.2, x + 1.2, y + 1.2), fill=RED)
    return stack(carve(body, .12, 5, round_=3), carve(head, .1, 7, round_=2.6), shape(look))


def cordel():
    def rope(d, q, s):
        line(d, q, s, (0, 20, 25, 25, 50, 27, 75, 25, 100, 20), (184, 154, 104), 2.2)

    def paper(d, q, s):
        d.polygon(q(26, 24, 74, 26, 73, 92, 25, 90), fill=(226, 200, 143))
        d.line(q(29, 27.5, 71, 29.2, 70, 89, 28.5, 87.3, 29, 27.5), fill=DARK, width=round(1.4 * s))

    def cut(d, q, s):                                                                   # xilogravura: sol, mandacaru e chão
        d.rectangle(q(33, 33, 67, 38), fill=DARK)
        d.rectangle(q(33, 41, 58, 43), fill=DARK)
        d.ellipse(q(52, 50, 64, 62), fill=DARK)
        for k in range(12):
            a = k * np.pi / 6
            line(d, q, s, (58 + 8 * np.cos(a), 56 + 8 * np.sin(a), 58 + 11 * np.cos(a), 56 + 11 * np.sin(a)), DARK, 1.3)
        line(d, q, s, (40, 82, 40, 52), DARK, 5)
        line(d, q, s, (40, 70, 33, 70, 33, 60), DARK, 3.6)
        line(d, q, s, (40, 65, 47, 65, 47, 57), DARK, 3.6)
        d.rectangle(q(31, 80, 68, 84), fill=DARK)

    def pin(d, q, s):
        for x in (35, 65):
            d.polygon(q(x - 3, 17, x + 3, 17, x + 4, 35, x - 4, 35), fill=(201, 143, 82))
            d.rectangle(q(x - 4, 24, x + 4, 26.5), fill=IRON)
    return stack(carve(rope, 0, 1), carve(paper, .05, 11, round_=.9), shape(cut), carve(pin, .1, 2))


def rapadura():
    def block(d, q, s):
        d.polygon(q(16, 48, 30, 36, 86, 36, 86, 60, 72, 76, 16, 76), fill=(150, 78, 30))
        d.polygon(q(16, 48, 30, 36, 86, 36, 72, 48), fill=(202, 122, 54))
        d.polygon(q(72, 48, 86, 36, 86, 60, 72, 76), fill=(112, 54, 20))

    def leaf(d, q, s):
        d.polygon(q(34, 45, 48, 34, 62, 36, 50, 48, 50, 77, 34, 77), fill=(196, 178, 104))
        line(d, q, s, (42, 46, 42, 77), (150, 130, 70), 1.4)
        line(d, q, s, (42, 46, 55, 35), (150, 130, 70), 1.4)
        line(d, q, s, (14, 62, 73, 62), (110, 84, 44), 2.4)
        line(d, q, s, (73, 62, 88, 48), (110, 84, 44), 2.4)
    return stack(carve(block, .1, 21, round_=1.4), carve(leaf, 0, 9))


def triangulo():
    def bar(d, q, s):
        line(d, q, s, (47, 20, 16, 80, 84, 80, 56, 26), (196, 200, 212), 7)

    def cord(d, q, s):
        line(d, q, s, (47, 20, 50, 4), RED, 2.6)

    def stick(d, q, s):
        line(d, q, s, (40, 58, 92, 40), (150, 154, 166), 4.6)
        line(d, q, s, (80, 44, 94, 39), WOOD, 7)
    return stack(carve(cord, 0, 1), carve(bar, 0, 14, round_=3.4), carve(stick, 0, 3, round_=3))


def pilao():
    def hand(d, q, s):
        line(d, q, s, (58, 50, 74, 8), (176, 116, 64), 7)
        line(d, q, s, (71, 16, 75, 6), (150, 92, 48), 10)

    def cup(d, q, s):
        d.polygon(q(24, 40, 76, 40, 70, 60, 58, 68, 58, 74, 72, 90, 28, 90, 42, 74, 42, 68, 30, 60), fill=WOOD)
        d.ellipse(q(28, 84, 72, 95), fill=WOOD)

    def mouth(d, q, s):
        d.ellipse(q(24, 32, 76, 48), fill=(190, 128, 72))
        d.ellipse(q(29, 35, 71, 46), fill=(60, 32, 18))

    def corn(d, q, s):
        g = np.random.default_rng(5)
        for _ in range(26):
            a, t = g.uniform(0, 6.28), g.uniform(0, 1) ** .5
            x, y = 50 + 17 * t * np.cos(a), 41.5 + 3.4 * t * np.sin(a)
            d.ellipse(q(x - 2, y - 1.6, x + 2, y + 1.6), fill=(250, 200, 70))
    return stack(carve(cup, .3, 13), carve(mouth, .2, 6), shape(corn), carve(hand, .25, 8))


def chocalho():
    def strap(d, q, s):
        line(d, q, s, (38, 24, 38, 12, 62, 12, 62, 24), (110, 62, 34), 7)

    def bell(d, q, s):
        d.polygon(q(34, 24, 66, 24, 78, 76, 22, 76), fill=(150, 116, 70))
        d.ellipse(q(22, 68, 78, 84), fill=(110, 82, 48))
        d.rectangle(q(33, 22, 67, 30), fill=(120, 90, 54))

    def tongue(d, q, s):
        d.ellipse(q(27, 71, 73, 82), fill=(34, 22, 16))
        d.ellipse(q(43, 74, 57, 92), fill=(170, 172, 180))

    def nail(d, q, s):
        for x, y in ((30, 60), (70, 60), (50, 36)):
            d.ellipse(q(x - 2, y - 2, x + 2, y + 2), fill=(210, 176, 110))
    return stack(carve(strap, .2, 3), carve(bell, .5, 17), carve(tongue, 0, 4), carve(nail, 0, 1))


def carranca():
    def neck(d, q, s):
        d.polygon(q(30, 70, 70, 70, 78, 98, 22, 98), fill=(150, 30, 24))

    def mane(d, q, s):
        d.polygon(q(16, 22, 32, 6, 50, 14, 68, 6, 84, 22, 88, 66, 74, 84, 26, 84, 12, 66), fill=(36, 26, 26))

    def head(d, q, s):
        d.polygon(q(26, 24, 50, 18, 74, 24, 78, 58, 66, 80, 34, 80, 22, 58), fill=(206, 60, 36))
        for a in (-1, 1):
            d.polygon(q(50 + a * 22, 28, 50 + a * 36, 14, 50 + a * 33, 38), fill=(206, 60, 36))
            d.polygon(q(50 + a * 5, 34, 50 + a * 25, 25, 50 + a * 25, 32, 50 + a * 6, 40), fill=DARK)

    def look(d, q, s):
        for a in (-1, 1):
            d.ellipse(q(50 + a * 14 - 8, 36, 50 + a * 14 + 8, 52), fill=BONE)
            d.ellipse(q(50 + a * 13 - 3.4, 40, 50 + a * 13 + 3.4, 49), fill=DARK)

    def nose(d, q, s):
        d.polygon(q(45, 38, 55, 38, 62, 58, 38, 58), fill=(226, 84, 50))
        for a in (-1, 1):
            d.ellipse(q(50 + a * 6 - 2.6, 52, 50 + a * 6 + 2.6, 57), fill=DARK)

    def mouth(d, q, s):
        d.rounded_rectangle(q(28, 61, 72, 78), 5 * s, fill=(60, 12, 12))
        for k in range(6):
            x = 31.5 + k * 7.4
            d.polygon(q(x - 3.2, 61.5, x + 3.2, 61.5, x, 69.5), fill=BONE)
            d.polygon(q(x - 3.2, 77.5, x + 3.2, 77.5, x, 70), fill=BONE)
    return stack(carve(neck, .4, 9), carve(mane, .2, 10), carve(head, .5, 12, round_=1.8), carve(look, .05, 2), carve(nose, .4, 5), carve(mouth, .05, 4, round_=1))


def botija():
    def pot(d, q, s):
        d.polygon(q(36, 34, 64, 34, 84, 56, 80, 82, 64, 95, 36, 95, 20, 82, 16, 56), fill=(170, 88, 50))
        d.ellipse(q(15, 40, 85, 95), fill=(170, 88, 50))
        d.rounded_rectangle(q(30, 26, 70, 37), 4 * s, fill=(196, 108, 64))

    def band(d, q, s):
        for k in range(9):
            x = 21 + k * 7.2
            d.polygon(q(x - 3, 66, x, 60, x + 3, 66, x, 72), fill=BONE)

    def gold(d, q, s):
        for x, y, w in ((38, 25, 8), (50, 21, 9), (62, 25, 8), (45, 15, 7), (56, 14, 7), (86, 92, 7), (12, 93, 6)):
            d.ellipse(q(x - w, y - w * .72, x + w, y + w * .72), fill=GOLD)
            d.ellipse(q(x - w * .62, y - w * .42, x + w * .62, y + w * .42), fill=(250, 214, 110))
    return stack(glow(50, 20, 34, (255, 190, 60), .55), carve(gold, 0, 2, round_=3), carve(pot, .15, 15, round_=3), shape(band))


def vagalume():
    def glass(d, q, s):
        d.rounded_rectangle(q(24, 26, 76, 92), 13 * s, fill=(120, 170, 180, 92))
        d.rounded_rectangle(q(24, 26, 76, 92), 13 * s, outline=(196, 226, 226, 210), width=round(2 * s))
        line(d, q, s, (32, 38, 32, 74), (240, 252, 250, 170), 3)

    def lid(d, q, s):
        d.rounded_rectangle(q(28, 14, 72, 29), 3 * s, fill=(150, 92, 48))
        line(d, q, s, (27, 31, 73, 31), (196, 160, 100), 3)

    def grass(d, q, s):
        for x, t, h in ((36, -4, 20), (42, 2, 28), (52, -2, 24), (60, 5, 30), (66, 2, 18)):
            line(d, q, s, (x, 88, x + t, 88 - h), (70, 120, 52), 2.4)

    def bug(d, q, s):
        for x, y in ((44, 50), (60, 62), (40, 72), (57, 42)):
            d.ellipse(q(x - 2.6, y - 2, x + 2.6, y + 2), fill=(255, 252, 190))
    lights = [glow(x, y, w, (214, 255, 90), .95) for x, y, w in ((44, 50, 17), (60, 62, 15), (40, 72, 13), (57, 42, 13))]
    return stack(glow(50, 58, 46, (180, 230, 80), .35), shape(glass), carve(grass, 0, 3), *lights, shape(bug), carve(lid, .3, 6), drop=False)


# ------------------------------------------------ adornos: rosto de 66 no meio do quadro

LO, HI = -12.5, 112.5
worn = lambda draw, wear=.25, seed=3, k=2.2: carve(draw, wear, seed, LO, HI, k)


def hat(name, cx, cy, w, ang=0):
    im = Image.new("RGBA", (N, N))
    s = N / (HI - LO)
    q = r.spr(name)
    q = q.resize((round(w * s), round(q.height * w * s / q.width)), Image.Resampling.LANCZOS).rotate(ang, Image.Resampling.BICUBIC, expand=True)
    im.paste(q, (round((cx - LO) * s - q.width / 2), round((cy - LO) * s - q.height / 2)))
    return stack(im)


def faixa():
    def band(d, q, s):
        d.polygon(q(14, 27, 50, 22, 86, 27, 86, 37, 50, 32, 14, 37), fill=(190, 34, 30))
        d.polygon(q(84, 29, 98, 44, 92, 50, 83, 36), fill=(160, 26, 24))
        d.polygon(q(84, 30, 104, 34, 103, 42, 83, 36), fill=(206, 44, 36))

    def cut(d, q, s):
        for k in range(7):
            x, y = 21 + k * 9.6, 30.4 - 4.2 * (1 - abs(k - 3) / 3.) - .6
            d.polygon(q(x - 3, y, x, y - 3.4, x + 3, y, x, y + 3.4), fill=GOLD)
    return stack(worn(band, .2, 4), shape(cut, LO, HI))


def flor():
    def leaf(d, q, s):
        for a in (-150, -30, 100):
            x, y = 76 + 19 * np.cos(np.radians(a)), 24 + 19 * np.sin(np.radians(a))
            d.polygon(q(76 + 6 * np.cos(np.radians(a + 70)), 24 + 6 * np.sin(np.radians(a + 70)), x, y, 76 + 6 * np.cos(np.radians(a - 70)), 24 + 6 * np.sin(np.radians(a - 70))), fill=(60, 120, 56))

    def petal(n, rad, wid, color, turn):
        def go(d, q, s):
            for k in range(n):
                a = 2 * np.pi * k / n + turn
                x, y = 76 + rad * np.cos(a), 24 + rad * np.sin(a)
                d.polygon(q(76, 24, *(v for t in (-1, 0, 1) for v in (76 + (rad * (.72 if t else 1.06)) * np.cos(a + t * wid), 24 + (rad * (.72 if t else 1.06)) * np.sin(a + t * wid)))), fill=color)
        return go

    def heart(d, q, s):
        d.ellipse(q(71, 19, 81, 29), fill=GOLD)
    return stack(worn(leaf, .1, 5), worn(petal(10, 17, .24, (244, 236, 220), 0), .05, 6, 1.6), worn(petal(8, 11, .28, (252, 250, 240), .3), .02, 7, 1.6), worn(heart, 0, 2))


def escuros():
    def frame(d, q, s):
        line(d, q, s, (15, 41, 85, 41), (206, 156, 72), 3)
        for a in (-1, 1):
            d.rounded_rectangle(q(50 + a * 14.5 - 11.5, 38, 50 + a * 14.5 + 11.5, 54), 5 * s, fill=(206, 156, 72))

    def lens(d, q, s):
        for a in (-1, 1):
            d.rounded_rectangle(q(50 + a * 14.5 - 9.6, 40, 50 + a * 14.5 + 9.6, 52.2), 4 * s, fill=(18, 14, 24))
            d.polygon(q(50 + a * 14.5 - 5, 40, 50 + a * 14.5, 40, 50 + a * 14.5 - 5, 52, 50 + a * 14.5 - 9, 52), fill=(140, 96, 92))
    return stack(worn(frame, .2, 3), shape(lens, LO, HI))


def redondos():
    def frame(d, q, s):
        line(d, q, s, (39, 43, 61, 43), (214, 170, 84), 2.4)
        for a in (-1, 1):
            line(d, q, s, (50 + a * 24, 44, 50 + a * 34, 42), (214, 170, 84), 2.4)
            d.ellipse(q(50 + a * 13 - 11, 34, 50 + a * 13 + 11, 56), outline=(214, 170, 84), width=round(2.6 * s))

    def lens(d, q, s):
        for a in (-1, 1):
            d.ellipse(q(50 + a * 13 - 9, 36, 50 + a * 13 + 9, 54), fill=(190, 226, 240, 60))
            d.pieslice(q(50 + a * 13 - 8, 37, 50 + a * 13 + 8, 53), 200, 250, fill=(255, 255, 255, 130))
    return stack(shape(lens, LO, HI), worn(frame, 0, 3, 3), drop=False)


def argola():
    def ring(d, q, s):
        for x in (14, 86):
            d.ellipse(q(x - 7, 58, x + 7, 73), outline=GOLD, width=round(3.2 * s))
            d.ellipse(q(x - 2.4, 55, x + 2.4, 60), fill=(250, 214, 110))
    return stack(worn(ring, 0, 3, 3.4))


def contas():
    colors = [RED, BONE, (46, 110, 70), GOLD]

    def beads(d, q, s):
        for k in range(15):
            a = np.pi * (.06 + .88 * k / 14)
            x, y, w = 50 + 36 * np.cos(a), 80 + 17 * np.sin(a), 3.7 if k != 7 else 5.4
            d.ellipse(q(x - w, y - w, x + w, y + w), fill=colors[k % 4] if k != 7 else GOLD)
    return stack(worn(beads, .08, 5, 3.2))


def lenco():
    def cloth(d, q, s):
        d.polygon(q(14, 80, 50, 90, 86, 80, 88, 89, 60, 98, 50, 111, 40, 98, 12, 89), fill=(196, 40, 34))
        d.polygon(q(43, 88, 57, 88, 60, 97, 40, 97), fill=(150, 24, 24))

    def dots(d, q, s):
        for x, y in ((22, 86), (32, 90), (68, 90), (78, 86), (50, 103), (50, 93)):
            d.ellipse(q(x - 1.8, y - 1.8, x + 1.8, y + 1.8), fill=BONE)
    return stack(worn(cloth, .12, 8), shape(dots, LO, HI))


def medalha():
    def ribbon(d, q, s):
        d.polygon(q(18, 74, 28, 72, 55, 96, 48, 101), fill=(196, 40, 34))
        d.polygon(q(82, 74, 72, 72, 45, 96, 52, 101), fill=(34, 92, 150))

    def coin(d, q, s):
        d.ellipse(q(38, 88, 62, 112), fill=GOLD)
        d.ellipse(q(41, 91, 59, 109), fill=(206, 140, 36))

    def star(d, q, s):
        pts = [v for k in range(10) for a, r_ in [(np.pi * (k / 5 - .5), 7.6 if k % 2 == 0 else 3.4)] for v in (50 + r_ * np.cos(a), 100 + r_ * np.sin(a))]
        d.polygon(q(*pts), fill=(255, 232, 150))
    return stack(worn(ribbon, .1, 6), worn(coin, 0, 3, 3.2), shape(star, LO, HI))


def coroa():
    def back(d, q, s):
        d.polygon(q(22, 20, 32, 6, 41, 16, 50, 2, 59, 16, 68, 6, 78, 20, 78, 26, 22, 26), fill=(176, 118, 30))

    def front(d, q, s):
        d.polygon(q(15, 28, 9, -2, 27, 12, 33, -8, 43, 13, 50, -12, 57, 13, 67, -8, 73, 12, 91, -2, 85, 28, 68, 32, 50, 33.5, 32, 32), fill=GOLD)

    def band(d, q, s):
        d.polygon(q(14.5, 23, 32, 27, 50, 28.4, 68, 27, 85.5, 23, 85, 30, 68, 34, 50, 35.4, 32, 34, 15, 30), fill=(214, 148, 40))

    def gems(d, q, s):
        for x, y, w, c in ((50, 20, 4.4, RED), (30, 18.6, 3.2, (40, 120, 190)), (70, 18.6, 3.2, (40, 120, 190)), (9, -3, 3, BONE), (33, -9, 3, BONE), (50, -9, 3.2, BONE), (67, -9, 3, BONE), (91, -3, 3, BONE)):
            d.ellipse(q(x - w, y - w, x + w, y + w), fill=c)
    return stack(worn(back, .1, 5), worn(front, .06, 9, 3), worn(band, .06, 4, 3), worn(gems, 0, 3, 3))


def aura(inner, outer, seed, moon=False):
    """Luz em volta da moldura, com línguas de fogo; o meio fica livre para o rosto."""
    y, x = (np.mgrid[0:N, 0:N] + .5) / N * (HI - LO) + LO
    ax, ay = np.abs(x - 50) - 38, np.abs(y - 50) - 38                                    # distância à moldura de cantos redondos
    d = np.hypot(ax.clip(0), ay.clip(0)) + np.minimum(np.maximum(ax, ay), 0) - 10
    ang = np.arctan2(y - 50, x - 50)
    g = np.random.default_rng(seed)
    wave = sum(np.sin(ang * n + p) * h for n, p, h in zip((5, 9, 14, 23), g.uniform(0, 6.3, 4), (1.6, 1.4, 1., .7)))
    up = (1.15 - (y - 50) / 90) if not moon else 1
    reach = np.maximum(1, (7.2 + (0 if moon else wave)) * up)
    a = np.where(d < 0, np.exp(d / 5.5) * .75, (1 - d / reach).clip(0, 1) ** 1.25)
    mix = (d / 9 + .35).clip(0, 1)[..., None]
    col = np.array(inner) * (1 - mix) + np.array(outer) * mix
    im = Image.fromarray(np.dstack([col.clip(0, 255), a * 240]).astype(np.uint8), "RGBA")
    if moon:
        def lua(d_, q, s):
            d_.ellipse(q(76, -8, 104, 20), fill=(250, 244, 214))
            d_.ellipse(q(70, -11, 95, 14), fill=(0, 0, 0, 0))
        im.alpha_composite(stack(carve(lua, 0, 4, LO, HI, 1.6)))
    else:
        def spark(d_, q, s):
            for _ in range(16):
                a_ = g.uniform(np.pi * 1.02, np.pi * 1.98)
                u, v, w = 50 + 56 * np.cos(a_), 46 + g.uniform(50, 57) * np.sin(a_), g.uniform(.5, 1.2)
                d_.ellipse(q(u - w, v - w, u + w, v + w), fill=tuple(int(c) for c in inner) + (255,))
        im.alpha_composite(shape(spark, LO, HI))
    return im


DRAW = {"pife": pife, "ganza": ganza, "candeeiro": candeeiro, "boi": boi, "cordel": cordel, "rapadura": rapadura, "triangulo": triangulo, "pilao": pilao, "chocalho": chocalho, "carranca": carranca, "botija": botija, "vagalume": vagalume,
        "palha": lambda: hat("HAT_PALHA", 50, 18, 98), "faixa": faixa, "couro": lambda: hat("HAT", 50, 16, 94), "flor": flor, "escuros": escuros, "redondos": redondos, "argola": argola, "contas": contas, "lenco": lenco,
        "brasa": lambda: aura((255, 226, 120), (255, 96, 20), 3), "azul": lambda: aura((190, 240, 255), (40, 110, 255), 8), "lua": lambda: aura((255, 252, 224), (150, 170, 220), 5, True), "medalha": medalha, "coroa": coroa}


def main():
    keys = [x["id"] for x in T["suvenires"] + T["adornos"]]
    assert set(keys) == set(DRAW), set(keys) ^ set(DRAW)
    sheet = Image.new("RGBA", (COLS * SIDE, -(-len(keys) // COLS) * SIDE))
    cells = {}
    for i, k in enumerate(keys):
        cells[k] = DRAW[k]().resize((SIDE, SIDE), Image.Resampling.LANCZOS)
        sheet.paste(cells[k], (i % COLS * SIDE, i // COLS * SIDE))
    dst = ROOT / "web/assets/vida.webp"
    sheet.save(dst, quality=84, method=6, alpha_quality=88)
    print(f"  vida: {sheet.size}, {dst.stat().st_size} bytes")
    if len(sys.argv) < 2:
        return
    faces = Image.open(ROOT / "web/assets/retratos.webp").convert("RGBA")
    names = [x[0] for x in json.loads((ROOT / "shared/nomes.json").read_text())["retratos"]]
    sets = [["palha", "escuros", "contas"], ["couro", "redondos", "lenco"], ["faixa", "argola", "brasa"], ["flor", "contas", "azul"], ["lua", "escuros", "medalha"], ["coroa", "medalha"]]
    out = Image.new("RGBA", (max(sheet.width, 10 * 180), sheet.height + 4 * 180 + 20), (150, 116, 72, 255))
    out.alpha_composite(sheet, (0, 0))
    S = 128
    for i, k in enumerate(names):
        for row in (0, 1):
            f = Image.new("RGBA", (180, 180))
            f.alpha_composite(faces.crop((i % 5 * S, i // 5 * S, i % 5 * S + S, i // 5 * S + S)), (26, 26))
            x, y, z, turn = T["ancoras"][k]
            for a in sets[(i + row * 2) % len(sets)]:
                slot = next(q["slot"] for q in T["adornos"] if q["id"] == a)
                c = cells[a]
                if slot == "aura":
                    f.alpha_composite(c, (26 + 64 - 80, 26 + 64 - 80))
                    continue
                c = c.resize((round(SIDE * z),) * 2, Image.Resampling.LANCZOS).rotate(-turn, Image.Resampling.BICUBIC)
                f.alpha_composite(c, (max(0, round(26 + x * 1.28 - c.width / 2)), max(0, round(26 + y * 1.28 - c.height / 2))))
            out.alpha_composite(f, (i % 10 * 180, sheet.height + 20 + (i // 10 * 2 + row) * 180))
    out.convert("RGB").save(sys.argv[1])


if __name__ == "__main__":
    main()
