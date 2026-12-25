#!/usr/bin/env python3
"""Mamulengo: a turma, os bichos e o quintal em madeira talhada e pintada, na web e no Android. Folha: python3 tools/wood.py folha.png

Rosto é escultura (relevo de peças retas, com o queixo de abrir); o resto ganha veio comprido, corte de faca e tinta descascada nas quinas.
O disco do PS1 fica com os desenhos dele.
"""
import sys

import numpy as np
from PIL import Image, ImageFilter

from sculpt import noise

RAW = np.array([196, 134, 74.])
WEAR = {"HAT": .55, "HAIR": .15, "CHIQUINHA": .15, "FENCE": .35, "HOUSE": .45, "TREE": .10, "PALM": .10, "CACTUS": .40, "BUSH": .05,
        "VIOL": .25, "GUITAR": .45, "BASS": .45, "DRUM": .30, "SANF": .30}


def blur(a, r):
    lo, hi = float(a.min()), float(a.max())
    return np.asarray(Image.fromarray((a - lo).astype(np.float32) / max(hi - lo, 1e-6) * 255).convert("L").filter(ImageFilter.GaussianBlur(r))) / 255. * (hi - lo) + lo


def vein(h, w, seed, size=256):
    """Veio da madeira, em pé: fios finos e largos, com uma onda leve em volta dos nós."""
    y, x = np.mgrid[0:h, 0:w] / size
    x = x + .022 * np.sin(y * 3.7 + seed) + .009 * np.sin(y * 9 + x * 9 + seed * 2)
    r = np.random.default_rng(seed)
    out = np.zeros((h, w))
    for n, f, amp in ((26, 2, .5), (70, 5, .3), (150, 9, .2)):
        g = r.random((f + 2, n + 1))
        u, v = (x * n) % n, (y * f) % f
        i, j = u.astype(int), v.astype(int)
        fu, fv = u - i, v - j
        fu, fv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
        at = lambda a, b: g[a % f, b % n]
        out += amp * ((at(j, i) * (1 - fu) + at(j, i + 1) * fu) * (1 - fv) + (at(j + 1, i) * (1 - fu) + at(j + 1, i + 1) * fu) * fv)
    return out


def shine(hgt, k):
    """Luz da lua por cima, à esquerda, e da fogueira por baixo, à direita."""
    gy, gx = np.gradient(hgt)
    n = np.dstack([-gx * k, -gy * k, np.ones_like(gx)])
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    dot = lambda x, y, z: (n @ (np.array([x, y, z]) / np.linalg.norm([x, y, z]))).clip(0, 1)[..., None]
    return .34 + .78 * dot(-.45, -.55, .70) + dot(.5, .75, .35) * np.array([.50, .26, .10])


def paint(im, wear=.3, seed=1):
    """Desenho pronto -> pintado na madeira: veio por dentro da tinta, e a madeira crua aparecendo na beira e em lascas."""
    a = np.asarray(im.convert("RGBA")).astype(float)
    c, al = a[..., :3], a[..., 3] / 255
    h, w = al.shape
    g = vein(h, w, seed)
    lum = c.mean(-1)
    out = c * (.72 + .52 * g)[..., None] * (1 + (shine(g * 5, .8).mean(-1) - 1.02).clip(-.22, .22))[..., None]
    edge = (1 - blur(np.pad(al, 12), 5)[12:-12, 12:-12]).clip(0, 1) * 2 * (al > .5)
    chip = noise(h, w, [(max(2, h // 34), max(3, w // 12)), (max(3, h // 14), max(6, w // 5))], seed + 5)
    off = ((edge * .42 + chip * .75 + g * .38 - 1.22 + wear * .42) * 14).clip(0, 1)
    lip = (off - np.roll(off, (2, 1), (0, 1))).clip(-1, 1)[..., None]
    bare = RAW * (.40 + .85 * g)[..., None] * (.25 + .75 * (lum / 150).clip(.25, 1.15))[..., None]
    out = out * (1 - off[..., None]) + bare * off[..., None]
    out *= 1 - .35 * lip.clip(0, 1) + .25 * (-lip).clip(0, 1)
    return Image.fromarray(np.dstack([out.clip(0, 255), a[..., 3]]).astype(np.uint8), "RGBA")


def cloth(leather=False, n=256):
    """Madeira pintada, cinzenta, que a luz da cena colore: serve de roupa e de pele. Só aparece em pedaço, então não precisa emendar."""
    g = vein(n, n, 8 if leather else 5)
    chip = noise(n, n, [(5, 16), (16, 44)], 3)
    off = ((chip + g * .5 - (.98 if leather else .90)) * 12).clip(0, 1)
    v = 150 + 78 * g + (shine(g * 5, .8).mean(-1) - 1) * 70
    lip = off - np.roll(off, (2, 1), (0, 1))
    v = v * (1 - off) + (212 + 60 * (g - .5)) * off - 44 * lip.clip(0, 1) + 20 * (-lip).clip(0, 1)
    y, x = np.mgrid[0:n, 0:n] / n
    v *= 1 - .30 * np.exp(-((np.minimum(np.minimum(x, .75 - x), np.minimum(y, 1 - y)).clip(0) / .035) ** 2))   # quina do pedaço que as caixas usam
    if leather:
        v[(y * 64 % 4 < 1.6) & (abs(x * 64 - 4) < .7)] += 60
    v = v.clip(24, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([v, v, v])).convert("RGBA")


def face(skin, hair, beard=None, extra=None, age=0, seed=1, size=256):
    """Cabeça de mamulengo, de frente: cada peça é um relevo de lados retos, e a mais alta aparece."""
    k = 3
    n = size * k
    y, x = (np.mgrid[0:n, 0:n] + .5) / n * 2 - 1
    extra = extra or ""
    skin, hair = np.array(skin, float) * 1.12, np.array(hair, float) * (1.25 if sum(hair) < 400 else .86) + 8
    H = 10 - 9 * (np.abs(x) - .62).clip(0) / .38 - 5 * (y - .72).clip(0) / .28          # o bloco, com as quinas de lado chanfradas
    C = np.tile(skin, (n, n, 1))
    P = np.ones((n, n))                                                                 # quanto a tinta pode descascar

    def piece(cx, cy, w, h, top, color, ang=0, slope=60, taper=0, wear=1.):
        nonlocal H, C, P
        s, c = np.sin(np.radians(ang)), np.cos(np.radians(ang))
        u, v = (x - cx) * c + (y - cy) * s, (y - cy) * c - (x - cx) * s
        ww = w * (1 + taper * v / h)
        h_ = top - slope * np.maximum((np.abs(u) - ww).clip(0), (np.abs(v) - h).clip(0))
        m = h_ > H
        H = np.where(m, h_, H)
        if color is not None:
            C = np.where(m[..., None], np.array(color, float), C)
            P = np.where(m, wear, P)

    def flat(m, color, dz=0, wear=.25):
        nonlocal H, C, P
        C = np.where(m[..., None], np.array(color, float), C)
        P = np.where(m, wear, P)
        H = H + dz * m

    lady = "batom" in extra
    dark = skin * .55
    for s in (-1, 1):                                                                   # maçãs do rosto e órbitas
        piece(s * .44, .20, .15, .12, 12, skin * np.array([1.08, .93, .90]) if lady else skin, s * -14, 26)
        H -= 6 * np.exp(-(((x - s * .36) / .26) ** 2 + ((y + .17) / .17) ** 2) ** 2)
    piece(0, .66, .24, .13, 13, skin, 0, 34)                                            # queixo
    piece(0, .07, .075, .27, 27, skin * 1.06, 0, 120, .75)                               # nariz em cunha
    piece(0, .27, .145, .05, 26, skin * 1.03, 0, 150)
    for s in (-1, 1):
        ex, ey = s * .36, -.16
        if "oculos" not in extra:
            al = np.maximum(np.abs(x - ex) / .195 + .25 * np.abs(y - ey) / .12, np.abs(y - ey) / .125)
            flat(al < 1.22, (34, 20, 16), -1)
            flat(al < 1, (240, 226, 196), 2, .1)
            ir = np.hypot(x - ex + s * .015, y - ey)
            flat(ir < .098, (92, 50, 24), .5, 0)
            flat(ir < .052, (14, 9, 9), 0, 0)
            flat(np.hypot(x - ex + .03, y - ey + .03) < .020, (255, 250, 236), 0, 0)
            piece(ex, ey - .165, .19, .012, 11.5, skin * (.55 if lady else .82), s * 5, 90)      # pálpebra
            if lady:
                for t in (0, 1, 2):
                    piece(ex + s * (.17 + t * .035), ey - .06 - t * .045, .008, .035, 13, (22, 14, 14), s * (38 + t * 9), 90, 0, 0)
        w = .010 if lady else .036
        piece(ex + s * .01, -.40, .185, w, 17, hair if age < .9 else (214, 208, 200), s * (-9 if lady else 12 if age < .5 else -8), 95, 0, .5)
    lip = (176, 34, 30) if lady else skin * np.array([.80, .56, .52])
    if "dente" in extra:
        piece(0, .47, .20, .062, 13, (70, 18, 16), 0, 90)
        for t in range(4):
            if t != 2:
                piece(-.135 + t * .09, .452, .036, .034, 15, (244, 232, 202), 0, 120, 0, .1)
    else:
        piece(0, .455, .15 if not lady else .13, .030, 14.5, lip, 0, 90, .3, .3)
        piece(0, .525, .13 if not lady else .105, .032, 14.5, lip, 0, 90, -.3, .3)
        flat((np.abs(x) < .15) & (np.abs(y - .490) < .011), (30, 8, 8), -2, 0)
    groove = lambda f, a: a * (np.abs(((x * f) % 1) - .5) * 2)
    if beard == "barba":
        piece(0, .74, .50, .30, 15.5, hair, 0, 60, 0, .35)
        for s in (-1, 1):
            piece(s * .78, .42, .10, .60, 14, hair, s * 3, 60, 0, .35)
        piece(0, .475, .15, .030, 17, (150, 66, 52), 0, 90, 0, .2)
    if beard:
        for s in (-1, 1):
            piece(s * .175, .375, .185, .058, 19, hair, s * 15, 95, 0, .4)
            piece(s * .385, .405, .055, .040, 18, hair, s * -34, 95, 0, .4)
    if "oculos" in extra:
        piece(0, -.19, .62, .022, 19, (206, 156, 72), 0, 120, 0, .3)
        for s in (-1, 1):
            piece(s * .34, -.15, .235, .145, 19, (206, 156, 72), 0, 90, -.12, .3)
            q = (np.abs(x - s * .34) < .20 - .02 * (y + .15) / .1) & (np.abs(y + .15) < .112)
            flat(q, (16, 14, 20), 0, 0)
            flat(q & (np.abs((x - s * .34) + (y + .15) * 1.1 + .07) < .035), (150, 120, 92), 0, 0)
    if "sardas" in extra:
        r = np.random.default_rng(4)
        for _ in range(18):
            a, b = r.choice([-1, 1]) * r.uniform(.2, .58), r.uniform(.02, .24)
            flat(np.hypot(x - a, y - b) < r.uniform(.011, .019), skin * .62, 0, 0)
    if age:                                                                             # rugas a goiva
        for t in range(3):
            H -= 3.4 * age * np.exp(-((y + .62 - t * .075 + .03 * np.cos(x * 5)) / .013) ** 2) * (np.abs(x) < .42)
        for s in (-1, 1):
            H -= 3.4 * age * np.exp(-((np.abs(x - s * (.30 + (y - .30) * .35))) / .015) ** 2) * (np.abs(y - .42) < .16)
    top = y < -.70 + .10 * np.abs(((x * 2.5) % 1) - .5) * 2 + .12 * np.abs(x)            # cabelo: franja recortada e costeletas
    side = (np.abs(x) > .83 - .05 * np.sin(y * 6)) & (y < (.75 if lady else .12))
    hr = top | side
    C = np.where(hr[..., None], hair, C)
    P = np.where(hr, .35, P)
    H = np.where(hr, 16 + groove(9, 2.6) + 2 * np.sin(x * 60 + 4 * np.sin(y * 7)), H)
    if beard:
        same = np.abs(C - hair).sum(-1) < 2
        H += (same & ~hr) * groove(13, 2.2)
    if beard != "barba" or True:                                                        # queixo de abrir: dois cortes, do canto da boca para baixo
        for s in (-1, 1):
            cut = (np.abs(x - s * (.40 if beard else .315)) < .011) & (y > .47)
            C, H, P = np.where(cut[..., None], np.array([26, 13, 10.]), C), H - 5 * cut, np.where(cut, 0, P)
    g = vein(n, n, seed, n)
    base = H
    soft = blur(base, 1.6 * k)
    ao = (1 - (blur(base, 9 * k) - soft).clip(0) * .11).clip(.35, 1)
    chip = noise(n, n, [(7, 17), (18, 44)], seed + 5)
    crest = (soft - blur(base, 5 * k)).clip(0) * .16                                    # nas quinas a tinta gasta primeiro
    off = ((crest + chip * .62 + g * .36 - .74) * 12).clip(0, 1) * P
    col = C * (.80 + .36 * g)[..., None]
    bare = RAW * (.50 + .75 * g)[..., None]
    col = col * (1 - off[..., None]) + bare * off[..., None]
    out = col * shine(soft + g * 1.1 - off * .7, .95 / k * 1.1) * ao[..., None]
    spec = (shine(soft, .95 / k).mean(-1) - 1.10).clip(0) * 210
    out += spec[..., None] * np.array([1, .86, .66]) * (1 - off[..., None])
    return Image.fromarray(out.clip(4, 255).astype(np.uint8)).resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")


def work(name, im, beasts=()):
    """O desenho em alta, já em madeira; o que não é da cena volta como veio."""
    if name in ("CLOTH", "LEATHER"):
        return cloth(name == "LEATHER")
    stem = name.rstrip("0123456789")
    if name.startswith(tuple(beasts)):
        return paint(im, .12, sum(map(ord, stem)) % 97)                                 # o mesmo veio em todos os quadros
    for k, v in WEAR.items():
        if name.startswith(k):
            return paint(im, v, sum(map(ord, name)) % 97)
    return im


if __name__ == "__main__":
    import json
    import generate_assets as g
    from common import ROOT
    sheet = Image.open(ROOT / "web/assets/hd.webp").convert("RGBA")
    pos = json.loads((ROOT / "web/assets/hd.json").read_text())["pos"]
    out, x, y, row = Image.new("RGB", (1560, 3000), (28, 22, 34)), 0, 0, 0
    ims = [face(*v, seed=len(k)) for k, v in g.FACES.items()]
    ims += [work(n, sheet.crop((pos[n][0], pos[n][1], pos[n][0] + pos[n][2], pos[n][1] + pos[n][3]))) for n in
            ("CLOTH", "LEATHER", "FENCE", "HOUSE", "TREE", "CACTUS", "VIOLAO", "BASS", "SANF_T", "DRUM", "HAIR", "HAT", "HAT_PALHA", "HAT_COWBOY")]
    for q in ims:
        if x + q.width > 1560:
            x, y, row = 0, y + row + 8, 0
        out.paste(q, (x, y), q)
        x, row = x + q.width + 8, max(row, q.height)
    out.crop((0, 0, 1560, y + row)).save(sys.argv[1])
