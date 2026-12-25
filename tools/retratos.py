#!/usr/bin/env python3
"""Retratos de quem joga em rede, na web e no Android: a turma, as assombrações e os bichos. python3 tools/retratos.py (depois de hd_atlas.py)

Escreve web/assets/retratos.webp, na ordem de "retratos" em shared/nomes.json: 5 por linha, SIDE de lado. Os rostos são os do jogo; só a
alma penada, o ET e o rádio, que são também filtros de voz, nascem aqui.
"""
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

import generate_assets as g
import wood
from common import ROOT

SIDE, COLS, K = 128, 5, 4                                         # K: quanto maior se desenha
N = SIDE * K
SHEET = Image.open(ROOT / "web/assets/hd.webp").convert("RGBA")
POS = json.loads((ROOT / "web/assets/hd.json").read_text())["pos"]


def spr(name, box=None):
    x, y, w, h = POS[name]
    im = SHEET.crop((x, y, x + w, y + h))
    return im.crop(box) if box else im


def put(im, what, cx, cy, w, ang=0):
    """Cola what com w de largura, o centro em (cx, cy); medidas em centésimos do quadro."""
    w = round(w * N / 100)
    q = what.resize((w, round(what.height * w / what.width)), Image.Resampling.LANCZOS).rotate(ang, Image.Resampling.BICUBIC, expand=True)
    x, y = round(cx * N / 100 - q.width / 2), round(cy * N / 100 - q.height / 2)
    dark = Image.new("RGBA", im.size)
    dark.paste((8, 4, 10, 170), (x + 10, y + 12), q)              # sombra curta, para soltar do fundo
    im.alpha_composite(dark.filter(ImageFilter.GaussianBlur(9)))
    layer = Image.new("RGBA", im.size)
    layer.paste(q, (x, y))
    im.alpha_composite(layer)


def back(top, low):
    y, x = np.mgrid[0:1:N * 1j, 0:1:N * 1j]
    v = y[..., None]
    a = np.array(top) * (1 - v) + np.array(low) * v
    a *= (1.12 - .55 * np.hypot(x - .5, y - .5))[..., None] * (.9 + .2 * wood.vein(N, N, 3))[..., None]
    return Image.fromarray(np.dstack([a.clip(0, 255), np.full((N, N), 255.)]).astype(np.uint8), "RGBA")


def shape(draw):
    im = Image.new("RGBA", (N, N))
    s = N / 100
    draw(ImageDraw.Draw(im), lambda *p: [v * s for v in p])
    return im


def shoulders(color):
    return wood.paint(shape(lambda d, q: d.rounded_rectangle(q(16, 84, 84, 112), 24, fill=color)), .3, 4)


def person(key, sky, shirt, hat=None, hat_at=(50, 24, 86), extra=None):
    im = back(*sky)
    put(im, shoulders(shirt), 50, 50, 100)
    if extra:
        extra(im, False)
    put(im, wood.face(*g.FACES[key], seed=len(key)), 50, 57 if hat else 52, 66)
    if hat:
        put(im, spr(hat), *hat_at)
    if extra:
        extra(im, True)
    return im


NIGHT, DUSK, BLOOD, LEAF, GOLD, WINE = ((34, 40, 92), (92, 52, 84)), ((60, 44, 96), (196, 96, 52)), ((70, 18, 26), (150, 46, 30)), ((20, 54, 48), (56, 96, 50)), ((120, 66, 24), (214, 140, 46)), ((64, 24, 64), (134, 44, 78))


def braids(im, front):
    if not front:
        for s in (-1, 1):
            put(im, spr("CHIQUINHA"), 50 + s * 37, 62, 15, s * 10)


def scarf(im, front):
    if front:                                                     # lenço de bolinha da vó
        def draw(d, q):
            d.polygon(q(17, 42, 20, 22, 32, 11, 50, 8, 68, 11, 80, 22, 83, 42, 76, 32, 50, 28, 24, 32), fill=(190, 40, 44))
            for i in range(7):
                a, y = 24 + i * 8.7, 19 + abs(i - 3) * 2.4
                d.ellipse(q(a - 1.7, y - 1.7, a + 1.7, y + 1.7), fill=(244, 230, 200))
        put(im, wood.paint(shape(draw), .3, 6), 50, 50, 100)


def saci():
    im = back(*LEAF)
    put(im, shoulders((150, 30, 26)), 50, 50, 100)
    put(im, wood.face((96, 56, 38), (16, 12, 12), None, "dente", 0, seed=4), 48, 60, 60)

    def cap(d, q):
        d.polygon(q(15, 38, 20, 22, 42, 9, 66, 7, 88, 22, 92, 40, 80, 32, 82, 40), fill=(206, 30, 24))
        d.rounded_rectangle(q(13, 32, 83, 42), 20, fill=(166, 20, 18))
    put(im, wood.paint(shape(cap), .35, 9), 50, 50, 100)

    def pipe(d, q):
        d.line(q(54, 81, 78, 84), fill=(120, 74, 40), width=round(N * .03))
        d.rounded_rectangle(q(75, 72, 87, 88), 12, fill=(96, 54, 28))
        d.ellipse(q(76, 70, 86, 75), fill=(255, 150, 50))
    put(im, wood.paint(shape(pipe), .2, 3), 50, 50, 100)
    return im


def beast(sky, name, box, cx, cy, w, ang=0):
    im = back(*sky)
    put(im, spr(name, box), cx, cy, w, ang)
    return im


def soul():
    im = back((16, 26, 58), (40, 76, 104))
    im.alpha_composite(shape(lambda d, q: d.ellipse(q(10, 8, 90, 100), fill=(150, 220, 236, 120))).filter(ImageFilter.GaussianBlur(N // 12)))
    sheet = shape(lambda d, q: (d.ellipse(q(20, 11, 80, 75), fill=(214, 226, 226)), d.polygon(q(20, 43, 80, 43, 86, 104, 14, 104), fill=(214, 226, 226))))
    put(im, wood.paint(sheet, .1, 12), 50, 50, 100)

    def look(d, q):
        for s in (-1, 1):
            d.ellipse(q(50 + s * 14 - 8.5, 34, 50 + s * 14 + 8.5, 56), fill=(20, 22, 34))
            d.ellipse(q(50 + s * 14 - 3, 42, 50 + s * 14 + 3, 48), fill=(120, 226, 255))
        d.ellipse(q(41, 63, 59, 87), fill=(20, 22, 34))
    im.alpha_composite(shape(look))
    return im


def alien():
    im = back((30, 20, 66), (70, 40, 110))
    im.alpha_composite(shape(lambda d, q: [d.ellipse(q(x - 1, y - 1, x + 1, y + 1), fill=(255, 244, 200)) for x, y in ((12, 18), (24, 12), (82, 14), (89, 30), (12, 50), (88, 62))]))

    def body(d, q):
        for s in (-1, 1):
            d.line(q(50 + s * 13, 28, 50 + s * 22, 14), fill=(92, 150, 70), width=round(N * .025))
            d.ellipse(q(50 + s * 22 - 5, 9, 50 + s * 22 + 5, 19), fill=(250, 200, 70))
        d.polygon(q(30, 104, 40, 82, 60, 82, 70, 104), fill=(86, 146, 66))
        d.polygon(q(16, 44, 22, 30, 38, 21, 62, 21, 78, 30, 84, 44, 80, 62, 64, 82, 50, 90, 36, 82, 20, 62), fill=(122, 190, 84))
    put(im, wood.paint(shape(body), .28, 15), 50, 50, 100)

    def look(d, q):
        for s in (-1, 1):
            d.polygon(q(50 + s * 5, 61, 50 + s * 9, 45, 50 + s * 26, 37, 50 + s * 29, 45, 50 + s * 22, 58), fill=(14, 12, 24))
            d.ellipse(q(50 + s * 20 - 3, 43, 50 + s * 20 + 3, 48), fill=(214, 240, 255))
            d.ellipse(q(50 + s * 3 - 1, 67, 50 + s * 3 + 1, 69), fill=(30, 60, 26))
        d.line(q(42, 76, 58, 76), fill=(30, 60, 26), width=round(N * .02))
    im.alpha_composite(shape(look))
    return im


def radio():
    im = back(*WINE)

    def box(d, q):
        d.line(q(70, 32, 84, 13), fill=(206, 206, 214), width=round(N * .02))
        d.ellipse(q(81, 10, 87, 16), fill=(230, 230, 236))
        d.rounded_rectangle(q(11, 30, 89, 86), 44, fill=(178, 52, 30))
        d.rounded_rectangle(q(16, 35, 84, 81), 28, fill=(224, 190, 130))
    put(im, wood.paint(shape(box), .35, 7), 50, 50, 100)

    def face(d, q):
        d.ellipse(q(19, 39, 55, 77), fill=(62, 34, 24))
        for x in range(25, 50, 6):
            for y in range(46, 71, 6):
                if (x - 37) ** 2 + (y - 58) ** 2 < 250:
                    d.ellipse(q(x - 1.6, y - 1.6, x + 1.6, y + 1.6), fill=(206, 150, 80))
        d.rounded_rectangle(q(59, 41, 81, 53), 12, fill=(40, 30, 26))
        d.line(q(62, 47, 78, 47), fill=(250, 220, 150), width=8)
        d.line(q(72, 43, 72, 51), fill=(236, 60, 36), width=12)
        for x in (64, 76):
            d.ellipse(q(x - 5, 60, x + 5, 70), fill=(96, 48, 28))
            d.line(q(x, 65, x + 2.5, 61.5), fill=(250, 220, 150), width=10)
    im.alpha_composite(shape(face))
    return im


DRAW = {
    "guitarrista": lambda: person("guitarist", BLOOD, (172, 34, 28), "HAT"),
    "baixista": lambda: person("bassist", NIGHT, (40, 40, 50), "HAT_COWBOY"),
    "zabumbeira": lambda: person("drummer", GOLD, (206, 170, 90), extra=braids),
    "sanfoneiro": lambda: person("sanfoneiro", DUSK, (120, 96, 72), "HAT_QUENGA", (50, 27, 72)),
    "triangulo": lambda: person("triangulo", NIGHT, (52, 104, 168), "HAT_PALHA", (50, 27, 90)),
    "cantora": lambda: person("cantora", WINE, (214, 40, 50)),
    "vo": lambda: person("vo", LEAF, (150, 60, 120), extra=scarf),
    "menino": lambda: person("menino", GOLD, (40, 130, 80)),
    "saci": saci,
    "lobisomem": lambda: beast(NIGHT, "LOBO0", (92, 0, 304, 212), 47, 56, 100),
    "mula": lambda: beast(BLOOD, "MULA0", (270, 0, 496, 226), 48, 50, 100),
    "curupira": lambda: beast(LEAF, "CURUPIRA0", (18, 0, 186, 168), 50, 52, 100),
    "caipora": lambda: beast(DUSK, "CAIPORA0", (102, 0, 238, 136), 50, 52, 100),
    "boitata": lambda: beast(NIGHT, "BOITATA1", (300, 40, 496, 236), 48, 50, 100),
    "alma": soul,
    "et": alien,
    "papagaio": lambda: beast(GOLD, "PAPAGAIO9", (0, 0, 75, 75), 50, 58, 92),
    "coruja": lambda: beast(NIGHT, "CORUJA11", (0, 0, 96, 96), 50, 60, 92),
    "jumento": lambda: beast(DUSK, "JUMENTO0", (178, 0, 309, 131), 48, 54, 100),
    "radio": radio,
}


def frame(im):
    """Beirada de madeira com friso dourado e os cantos redondos."""
    y, x = np.mgrid[-1:1:N * 1j, -1:1:N * 1j]
    r = .22
    d = np.hypot((abs(x) - (1 - r)).clip(0), (abs(y) - (1 - r)).clip(0)) - r          # > 0: fora do quadro
    a = np.asarray(im).astype(float)
    a[..., :3] *= (1 - .5 * np.exp(-((d + .10) / .05) ** 2))[..., None]
    grain = (.62 + .6 * wood.vein(N, N, 8))[..., None]
    for lo, hi, c in ((-.085, 1, (104, 52, 28)), (-.085, -.055, (240, 178, 82))):
        a[..., :3] = np.where(((d > lo) & (d <= hi))[..., None], np.array(c) * grain, a[..., :3])
    a[..., 3] = (-d * N / 2).clip(0, 1) * 255
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA").resize((SIDE, SIDE), Image.Resampling.LANCZOS)


if __name__ == "__main__":
    keys = [k for k, _ in json.loads((ROOT / "shared/nomes.json").read_text())["retratos"]]
    assert sorted(keys) == sorted(DRAW), "retratos: nomes.json e DRAW não batem"
    sheet = Image.new("RGBA", (COLS * SIDE, -(-len(keys) // COLS) * SIDE))
    for i, k in enumerate(keys):
        sheet.paste(frame(DRAW[k]()), (i % COLS * SIDE, i // COLS * SIDE))
    out = ROOT / "web/assets/retratos.webp"
    sheet.save(out, quality=76, alpha_quality=70, method=6)
    print(f"{len(keys)} retratos, {out.stat().st_size} bytes")
