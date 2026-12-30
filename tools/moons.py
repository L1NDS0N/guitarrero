"""As luas do manche (#22), com o relevo e a luz de pins.py: python3 tools/moons.py -> web/assets/luas.webp

Dez quadros de 256x256: a meia-lua à esquerda, em cima, à direita e embaixo, e a lua cheia, deitadas na esteira; e as cinco de frente, para a hora do giro. O dono escolheu a prata cravejada;
as outras duas da proposta (docs/propostas/) saem com: python3 tools/moons.py proposta
"""
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import pins
from common import ROOT
from pins import BRASS, CREAM, ENAMEL, FIBER, IRON, R, WOODEN, smooth
from sculpt import noise

LEATHER, NIGHT = 6, (26, 24, 74)
N = pins.N
GRAIN = noise(N, N, [(60, 60), (140, 140)], 21)
STYLES = [("couro", "Couro e tachas"), ("prata", "Prata cravejada"), ("latao", "Latão com rosto")]
F = ROOT / "web/assets"


def moon(style, full, side=0):
    """side: quantos quartos de volta, como o relógio, a partir da meia-lua à esquerda."""
    h, m = pins.base()
    X, Y, T = pins.X, pins.Y, pins.T
    for _ in range(side):
        X, Y = -Y, X
    if side:
        T = np.arctan2(Y, X)
    plate = R < .80
    h = np.where(plate, .07, h)
    m[plate] = ENAMEL
    cut = np.hypot(X - .34, Y - .06)                        # o que falta para a lua ser cheia
    edge = .72 - R if full else np.minimum(.72 - R, cut - .56)            # distância até a beira, positiva por dentro
    on = edge > 0
    body = .07 + .17 * np.sqrt((edge / (.36 if full else .20)).clip(0, 1))
    dots = []
    if style == "couro":
        body = .07 + .13 * smooth(0, .10, edge) + .016 * (GRAIN - .5)
        mat = np.full((N, N), LEATHER)
        seam = np.abs(edge - .075) < .014
        body = np.where(seam, body - .012 + .024 * (np.sin(T * 56) > -.2), body)
        mat[seam & (np.sin(T * 56) > -.2)] = CREAM
        dots = [(a, .50, .042) for a in np.linspace(0, 2 * np.pi, 13)[:-1]] if full else [(a, .545, .040) for a in np.linspace(.62 * np.pi, 1.52 * np.pi, 7)]
        if full:
            star = np.cos(np.arccos(np.sin(5 * (T - np.pi / 2) + np.pi / 2).clip(-1, 1)) / 5)
            s = .30 - R * (1.42 - .62 * (star - .81) / .19)
            body = np.where(s > 0, body + .05 * smooth(0, .05, s), body)
            mat[s > 0] = BRASS
    elif style == "prata":
        mat = np.full((N, N), IRON)
        for x, y, r in ((-.42, .22, .10), (-.36, -.30, .13), (-.52, -.04, .06)) + (((.18, .30, .15), (.30, -.22, .11), (-.02, -.02, .08), (.06, -.48, .07)) if full else ()):
            d = np.hypot(X - x, Y - y) / r
            body = body - .040 * smooth(1, .6, d) + .018 * np.exp(-((d - 1.05) / .16) ** 2)
        dots = [(a, .66, .046) for a in np.linspace(0, 2 * np.pi, 19)[:-1]] if full else [(a, .665, .044) for a in np.linspace(.50 * np.pi, 1.62 * np.pi, 10)]
    else:
        mat = np.full((N, N), BRASS)
        if full:                                            # rosto de lua de folheto: olhos, nariz e riso
            eye = lambda x: np.hypot((X - x) / 1.5, Y - .16) / .075
            line = np.abs(np.hypot(X, Y - .02) - .34) < .022
            parts = [eye(-.24), eye(.24)]
            dark = (parts[0] < 1) | (parts[1] < 1) | line & (Y < -.12)
            body += .05 * np.exp(-((X / .07) ** 2 + ((Y - .0) / .16) ** 2)) + .035 * np.exp(-((np.abs(X) - .36) ** 2 + (Y + .10) ** 2) / .010)
            brow = (np.abs(np.hypot(np.abs(X) - .24, Y - .10) - .20) < .018) & (Y > .22)
            body = np.where(brow, body + .025, body)
        else:                                               # de perfil, olhando para dentro
            dark = (np.hypot((X + .37) / 1.4, Y - .16) < .050) | (np.abs(np.hypot(X + .20, Y + .16) - .16) < .018) & (X < -.17) & (Y < -.20)
            nose = np.hypot((X + .20) / 1.5, Y - .02) - .085
            body = np.where((nose < 0), np.maximum(body, .07 + .17 * np.sqrt((-nose / .085).clip(0, 1))), body)
            on = on | (nose < 0)
        body = np.where(dark, body - .045, body)
        mat[dark] = WOODEN
    for a, r, s in dots:
        d = np.hypot(X - r * np.cos(a), Y - r * np.sin(a)) / s
        body = np.where(d < 1, body + .055 * np.sqrt((1 - d ** 2).clip(0, 1)), body)
        mat[d < 1] = CREAM if style == "prata" else BRASS
    h = np.where(on, body, h)
    m = np.where(on, mat, m)
    return h, m


def make(job):
    style, full, up, *side = job
    pins.ALB = {**pins.ALB, LEATHER: (150, 74, 34), IRON: (206, 214, 232) if style == "prata" else (120, 112, 112)}
    pins.pin = lambda k: moon(style, full, *side)
    return pins.shade("lua", NIGHT, up=up)


def swing(im, k, full, mid=138):
    """O gesto: um cometa de brasa corre pela beira, meia volta ou a volta inteira. k de 0 a 1."""
    w, h = im.size
    y, x = np.mgrid[0:h, 0:w]
    dx, dy = (x + .5 - w / 2) / pins.UNIT, (mid - y - .5) / pins.UNIT * 1.06
    r, turn = np.hypot(dx, dy), (np.pi / 2 - np.arctan2(dy, dx)) % (2 * np.pi)
    end = k * (2 if full else 1) * np.pi
    tail = np.where(turn <= end, np.exp(-(end - turn) / (.9 if full else .6)), 0) + np.exp(-((turn - end) / .10) ** 2) * 1.2
    a = np.asarray(im.convert("RGBa")).astype(float)
    a[..., :3] += tail[..., None] * (np.exp(-((r - .90) / .075) ** 2)[..., None] * np.array([255, 176, 70]) + np.exp(-((r - .90) / .20) ** 2)[..., None] * np.array([150, 52, 8]))
    a[..., 3] = np.maximum(a[..., 3], a[..., :3].max(-1).clip(0, 255))
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBa").convert("RGBA")


def sheet(art, k):
    o = Image.new("RGBA", (1120, 1010), (58, 34, 24, 255))
    d = ImageDraw.Draw(o)
    big, small = (ImageFont.truetype(str(F / f), s) for f, s in (("Sancreek-Regular.ttf", 34), ("GermaniaOne-Regular.ttf", 21)))
    for x, t in ((40, "Meia-lua: meio giro"), (580, "Lua cheia: volta inteira")):
        d.text((x, 14), t, font=small, fill=(255, 222, 160))
    for i, (s, name) in enumerate(STYLES):
        y = 50 + i * 320
        d.text((40, y), name, font=big, fill=(255, 233, 192))
        for full in (False, True):
            x = 40 + full * 540
            o.alpha_composite(swing(art[s, full, True], k, full), (x, y + 44))
            o.alpha_composite(art[s, full, False].resize((192, 144), Image.Resampling.LANCZOS), (x + 276, y + 104))
    return o.convert("RGB")


def game():
    """A folha que o jogo usa. As deitadas têm 192 de altura e ficam no alto do quadro."""
    o = Image.new("RGBA", (2560, 256))
    with ProcessPoolExecutor(4) as ex:
        for i, im in enumerate(ex.map(make, [("prata", f, u, k) for u in (False, True) for f, k in [(False, 0), (False, 1), (False, 2), (False, 3), (True, 0)]])):
            o.paste(im, (i * 256, 0))
    o.save(F / "luas.webp", quality=88, alpha_quality=90, method=6)


def proposal():
    j = [(s, f, u) for s, _ in STYLES for f in (False, True) for u in (False, True)]
    with ProcessPoolExecutor(4) as ex:
        art = dict(zip(j, ex.map(make, j)))
    out = ROOT / "docs/propostas"
    out.mkdir(exist_ok=True)
    sheet(art, .8).quantize(200, dither=Image.Dither.FLOYDSTEINBERG).save(out / "luas.png", optimize=True)
    fr = [sheet(art, k).resize((840, 758), Image.Resampling.LANCZOS) for k in [*np.linspace(.03, 1, 18), 1, 1, 1]]
    fr[0].save(out / "luas.webp", save_all=True, append_images=fr[1:], duration=55, loop=0, quality=72, method=6)


if __name__ == "__main__":
    proposal() if sys.argv[1:] == ["proposta"] else game()
