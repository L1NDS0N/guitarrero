#!/usr/bin/env python3
"""Pedais da pedaleira (#202), na web e no Android. python3 tools/pedais_art.py [folha.png] (à mão)

Escreve web/assets/pedais.webp, na ordem de "pedais" em shared/pedais.json: COLS por linha, WIDE x TALL cada um. O desenho sai de "look": a cor da caixa,
a gravura (de assombro.py; sem ela, o triângulo de osso) e quantos botões de girar. A luz acesa e a apagada são do jogo, em cima do furo em (50, 12).
"""
import json
import math
import sys

from PIL import Image, ImageColor, ImageDraw

from assombro import PEDALS, ring, triangulo
from common import ROOT
from vida_art import BONE, IRON, N, carve, line, shape, stack

COLS, WIDE, TALL = 6, 168, 288
T = json.loads((ROOT / "shared/pedais.json").read_text())
INK = (16, 10, 9)
INKS = {1: (232, 214, 172), 0: INK, 2: (206, 34, 18)}
X0, X1, Y0, Y1 = 28, 72, 36.5, 71.5                              # a chapa da gravura
K = 16.2


class Pen:
    """A goiva: figura de assombro.py na placa preta."""
    def __init__(self, d, q, s): self.d, self.q, self.s = d, lambda pts: q(*[v for x, y in pts for v in (50 + x * K, (Y0 + Y1) / 2 - y * K)]), s * K
    def fill(self, pts, on=1): self.d.polygon(self.q(pts), fill=INKS[on])
    def dot(self, x, y, r, on=1): self.fill(ring(r, 40, x, y), on)
    def line(self, pts, w=.06, on=1):
        q, r = self.q(pts), w * self.s / 2
        self.d.line(q, fill=INKS[on], width=round(2 * r), joint="curve")
        for x, y in ((q[0], q[1]), (q[-2], q[-1])):
            self.d.ellipse((x - r, y - r, x + r, y + r), fill=INKS[on])


def grave(name):
    im = shape(lambda d, q, s: PEDALS.get(name, triangulo)(Pen(d, q, s)))
    hole = Image.new("L", im.size)                           # só dentro da chapa
    ImageDraw.Draw(hole).rounded_rectangle([v * N / 100 for v in (X0, Y0, X1, Y1)], 1.4 * N / 100, fill=255)
    return Image.composite(im, Image.new("RGBA", im.size), hole)


def pedal(p):
    color, motif, knobs = p["look"]
    body = tuple(round(v * .72) for v in ImageColor.getrgb(color))
    dark = tuple(round(v * .6) for v in body)

    def box(d, q, s):
        d.rounded_rectangle(q(24, 3, 76, 97), 5 * s, fill=body)

    def rim(d, q, s):
        for y in (22, 72):                                   # os lados dos plugues
            d.rounded_rectangle(q(20.5, y - 4, 25, y + 4), 1 * s, fill=IRON)
            d.rounded_rectangle(q(75, y - 4, 79.5, y + 4), 1 * s, fill=IRON)

    def edge(d, q, s):
        d.rounded_rectangle(q(26, 5, 74, 95), 4 * s, outline=dark, width=round(.8 * s))
        for x in (29, 71):
            for y in (8, 92):
                d.ellipse(q(x - 1.2, y - 1.2, x + 1.2, y + 1.2), fill=(150, 146, 140))
        d.ellipse(q(47.4, 9.4, 52.6, 14.6), fill=(24, 14, 12))

    def plate(d, q, s):
        d.rounded_rectangle(q(X0 - 1.5, Y0 - 1.5, X1 + 1.5, Y1 + 1.5), 2 * s, fill=IRON)
        d.rounded_rectangle(q(X0, Y0, X1, Y1), 1.4 * s, fill=INK)

    def turn(d, q, s):
        for i in range(knobs):
            x = 50 + (i - (knobs - 1) / 2) * 15
            d.ellipse(q(x - 5.6, 19, x + 5.6, 30.2), fill=(48, 34, 30))

    def mark(d, q, s):
        for i in range(knobs):
            x, a = 50 + (i - (knobs - 1) / 2) * 15, math.radians((-60, 25, -110)[i])
            line(d, q, s, (x + math.cos(a), 24.6 + math.sin(a), x + 4.6 * math.cos(a), 24.6 + 4.6 * math.sin(a)), BONE, 1.4)

    def foot(d, q, s):
        d.ellipse(q(42.5, 76, 57.5, 91), fill=(196, 194, 188))

    def cap(d, q, s):
        d.ellipse(q(45, 78.5, 55, 88.5), fill=(228, 226, 220))
    im = stack(carve(rim, .05, 5), carve(box, .5, 7 + len(p["id"]), round_=2.6))
    im.alpha_composite(shape(edge))
    im = stack(im, drop=True)
    for q_ in (carve(plate, .12, 3, round_=1.2), grave(motif), carve(turn, 0, 4, round_=3), shape(mark), carve(foot, 0, 2, round_=2.4), carve(cap, 0, 2, round_=2.8)):
        im.alpha_composite(q_)
    w = N * 58 // 100
    return im.crop(((N - w) // 2, 0, (N + w) // 2, N)).resize((WIDE, TALL), Image.Resampling.LANCZOS)


def sheet():
    out = Image.new("RGBA", (COLS * WIDE, -(-len(T["pedais"]) // COLS) * TALL))
    for i, p in enumerate(T["pedais"]):
        out.paste(pedal(p), (i % COLS * WIDE, i // COLS * TALL))
    return out


if __name__ == "__main__":
    im = sheet()
    im.save(ROOT / "web/assets/pedais.webp", quality=88, method=6)
    if len(sys.argv) > 1:
        bg = Image.new("RGBA", im.size, (58, 34, 22, 255))
        bg.alpha_composite(im)
        bg.convert("RGB").save(sys.argv[1])
