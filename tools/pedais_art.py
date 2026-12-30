#!/usr/bin/env python3
"""Pedais da pedaleira (#202), na web e no Android. python3 tools/pedais_art.py [folha.png] (à mão, uns dois minutos)

Escreve web/assets/pedais.webp, na ordem de "pedais" em shared/pedais.json: COLS por linha, WIDE x TALL cada um. O desenho sai de "look": o estilo (de estilos.py),
a figura (de bichos.py) e quantos botões de girar. Qualquer figura serve em qualquer estilo. A luz acesa e a apagada são do jogo, em cima do furo em (50, 12).
Para ver combinações sem mexer no jogo: python3 tools/pedais_art.py --prova folha.png xilo:morcego neon:boi ..."""
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

import estilos as E
from common import ROOT
from vida_art import BONE, IRON, N, carve, line, shape

COLS, WIDE, TALL = 6, 252, 432
T = json.loads((ROOT / "shared/pedais.json").read_text())


def caixa(art, knobs):
    """A pintura na caixa de metal, com os botões, a luz e o pedal de pisar."""
    W, H = E.W, E.H
    k = H / 95.                                              # a caixa tem 95 de altura, numa folha de 100
    round_ = Image.new("L", (W, H))
    ImageDraw.Draw(round_).rounded_rectangle((0, 0, W - 1, H - 1), 50, fill=255)
    lift = np.asarray(round_.filter(ImageFilter.GaussianBlur(9))).astype(np.float32) / 255
    light = E.lam(E.normal(np.sqrt(lift.clip(0, 1)) * .05, .9), (-.5, -.6, .7)) / .67
    im = Image.fromarray((art.clip(0, 255).astype(np.uint8) * (.25 + .75 * light)[..., None]).clip(0, 255).astype(np.uint8)).convert("RGBA")
    im.putalpha(round_)
    at = lambda i: 50 + (i - (knobs - 1) / 2) * 16

    def turn(d, q, s):
        for i in range(knobs): d.ellipse(q(at(i) - 5.6, 19, at(i) + 5.6, 30.2), fill=(34, 30, 30))

    def mark(d, q, s):
        for i in range(knobs):
            a = math.radians((-60, 25, -110)[i])
            line(d, q, s, (at(i) + math.cos(a), 24.6 + math.sin(a), at(i) + 4.6 * math.cos(a), 24.6 + 4.6 * math.sin(a)), BONE, 1.3)

    def lamp(d, q, s):
        d.ellipse(q(46.6, 8.6, 53.4, 15.4), fill=(170, 166, 156))
        d.ellipse(q(47.8, 9.8, 52.2, 14.2), fill=(24, 14, 12))
    foot = lambda r, c: lambda d, q, s: d.ellipse(q(50 - r, 85.5 - r, 50 + r, 85.5 + r), fill=c)
    top = Image.new("RGBA", (N, N))
    for layer in (carve(turn, 0, 4, round_=3), shape(mark), shape(lamp), carve(foot(7.6, (150, 146, 140)), 0, 2, round_=2.4), carve(foot(4.8, (196, 192, 184)), 0, 2, round_=2.8)):
        top.alpha_composite(layer)
    x, y = round(50 * k - W / 2), round(2.5 * k)
    top = top.resize((round(100 * k),) * 2, Image.Resampling.BICUBIC).crop((x, y, x + W, y + H))
    shade = Image.new("RGBA", (W, H))
    shade.paste((0, 0, 0, 170), (10, 16), top.getchannel("A"))
    im.alpha_composite(Image.composite(shade.filter(ImageFilter.GaussianBlur(9)), Image.new("RGBA", (W, H)), round_))
    im.alpha_composite(top)
    out = Image.new("RGBA", (round(100 * k * WIDE / TALL), round(100 * k)))

    def plugs(d, q, s):
        for v in (22, 72):
            d.rounded_rectangle(q(20.5, v - 4, 25, v + 4), 1 * s, fill=IRON)
            d.rounded_rectangle(q(75, v - 4, 79.5, v + 4), 1 * s, fill=IRON)
    side = carve(plugs, .05, 5).resize((out.height,) * 2, Image.Resampling.BICUBIC)
    out.alpha_composite(side.crop(((side.width - out.width) // 2, 0, (side.width - out.width) // 2 + out.width, out.height)))
    out.alpha_composite(im, ((out.width - W) // 2, (out.height - H) // 2))
    return out.resize((WIDE, TALL), Image.Resampling.LANCZOS)


def feitos(job):
    """Uma figura em vários estilos: esculpe uma vez só."""
    figure, looks = job
    E.esculpe(figure)
    return [(i, caixa(E.pinta(style), knobs)) for i, style, knobs in looks]


def folha(looks, cols=COLS):
    jobs = {}
    for i, (style, figure, knobs) in enumerate(looks): jobs.setdefault(figure, []).append((i, style, knobs))
    out = Image.new("RGBA", (cols * WIDE, -(-len(looks) // cols) * TALL))
    with ProcessPoolExecutor(4) as pool:
        for done in pool.map(feitos, jobs.items()):
            for i, im in done: out.paste(im, (i % cols * WIDE, i // cols * TALL))
    return out


if __name__ == "__main__":
    proof = sys.argv[1:2] == ["--prova"]
    im = folha([(*v.split(":"), 2) for v in sys.argv[3:]] if proof else [p["look"] for p in T["pedais"]])
    if not proof: im.save(ROOT / "web/assets/pedais.webp", quality=84, method=6)
    if proof or len(sys.argv) > 1:
        bg = Image.new("RGBA", im.size, (58, 34, 22, 255))
        bg.alpha_composite(im)
        bg.convert("RGB").save(sys.argv[2 if proof else 1])
