#!/usr/bin/env python3
"""Aros dos botões da Oficina (#210): o botão sem figura, para a pintura do aparelho entrar no miolo. À mão, uns 40 s: python3 tools/oficina_art.py

Escreve web/assets/oficina/aros.webp: uma coluna por cor (as seis das pistas e a do Fogo Assombrado) e quatro linhas: inclinado de latão, inclinado de chapa, de cima de latão, de cima de chapa.
Os relevos dos bichos, na mesma pasta, saem dos moldes de tools/bichos.py; os passos estão em docs/oficina.md.
"""
import math
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

import pins as P
from sculpt import blur, norm

ROOT = Path(__file__).resolve().parent.parent
FACE = .70                                                  # raio do miolo pintado, em raios do botão
ROWS = [(0, 0), (1, 0), (0, 1), (1, 1)]                     # (chapa, de cima)


def rim(job):
    plate, up, color = job
    col, R, T, one = np.array(color, float), P.R, P.T, np.ones((P.N, P.N, 1))
    body = R < .76
    if not plate:                                           # latão com corda torcida, como o do jogo
        h = np.sqrt((1 - ((R - .905) / .088) ** 2).clip(0, 1)) * (.15 + .034 * np.sin(T * 30 + (R - .9) * 46))
        h, a, metal = np.maximum(h, (R < .82) * .1), one * np.array([226, 164, 74]), np.ones_like(R)
    else:                                                   # chapa de ferro com rebites, para o neon e o vitral
        h = np.maximum((R < .99) * .12 * P.smooth(1., .94, R), (R < .80) * .1)
        q = np.hypot(R - .885, (T / (math.tau / 12) % 1 - .5) * math.tau / 12 * .89)
        h = np.maximum(h, .12 + .07 * np.sqrt((1 - (q / .05) ** 2).clip(0, 1)) * (q < .05))
        a, metal = np.where((q < .05)[..., None], np.array([150, 140, 132]), one * np.array([74, 68, 70])), np.full_like(R, .7)
    h = np.where(body, np.maximum(.30 * np.sqrt(1 - ((R - FACE) / .06).clip(0, 1) ** 2), .1), h)
    a, metal, gloss = np.where(body[..., None], col * (.45 if plate else .85), a), np.where(body, 0, metal), np.where(body, .8, .3)
    s = blur(h, 2)
    ao = (1 - (blur(s, 26) - s).clip(0, 1) * 5.5).clip(.25, 1)
    gy, gx = np.gradient(s + (P.HAMMER - .5) * .01 * (metal > .5), P.STEP)
    n = np.dstack([-gx, -gy, np.ones_like(gx)])
    hit, x, y, far, eye = P.march(s, up)
    look = lambda v: P.look(v, x, y)
    n = look(n / np.linalg.norm(n, axis=-1, keepdims=True))
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    alb, mt, gl, ao = look(a), look(metal)[..., None], look(gloss)[..., None], look(ao)
    key, fire, moon = norm((-.42, -.38, .84)), norm((.25, .92, .42)), norm((.85, -.25, .38))
    dot, half = lambda l: (n @ l).clip(0, 1)[..., None], lambda l: (n @ norm(l + eye)).clip(0, 1)[..., None]
    c = alb * (.24 + .84 * dot(key) + dot(fire) * np.array([.55, .32, .14]) + dot(moon) * np.array([.05, .08, .16]))
    r = 2 * (n @ eye)[..., None] * n - eye
    sky = np.interp(r[..., 2], [-1, -.15, .05, .3, .55, .8, 1], [18, 26, 46, 120, 235, 150, 90])[..., None] * np.array([1, .95, .88]) + (r[..., 1:2] - .35).clip(0, 1) * 210 * np.array([1, .52, .16])
    c = c * (1 - mt * .58) + mt * sky * alb / 255 * .95
    c += gl * (half(key) ** 90 * np.array([255, 250, 238]) + half(key) ** 12 * 26 + half(fire) ** 34 * np.array([150, 84, 32]))
    c = (c * ao[..., None] ** 1.25).clip(0, 255) * hit[..., None]
    al = np.where(hit, 255., 150 * P.smooth(1.13, .92, far))
    im = np.dstack([c, al])
    im = im.reshape(im.shape[0] // P.SS, P.SS, P.W, P.SS, 4).mean((1, 3))
    im[..., :3] = im[..., :3] * 255 / im[..., 3:].clip(1)
    return Image.fromarray(im.clip(0, 255).astype(np.uint8), "RGBA")


def middle(up):
    """Onde o miolo cai no desenho: meio e meias medidas, em pontos."""
    s, c, mid = ((.5, .8660254, P.MID), (.94, .3412, 138))[up]
    return [P.W / 2, round(mid - .30 * c * P.UNIT, 1), round(FACE * P.UNIT, 1), round(FACE * P.UNIT * s, 1)]


if __name__ == "__main__":
    colors = [*P.LANES, P.SPECTRAL]
    with ProcessPoolExecutor(4) as ex:
        art = list(ex.map(rim, [(p, u, c) for p, u in ROWS for c in colors]))
    tops = [0, P.H, 2 * P.H, 2 * P.H + P.W]
    sheet = Image.new("RGBA", (P.W * len(colors), 2 * P.H + 2 * P.W))
    for i, im in enumerate(art):
        sheet.paste(im, (i % len(colors) * P.W, tops[i // len(colors)]))
    out = ROOT / "web/assets/oficina/aros.webp"
    sheet.save(out, quality=84, method=6)
    print(sheet.size, out.stat().st_size, "bytes; miolo inclinado", middle(0), "e de cima", middle(1))
