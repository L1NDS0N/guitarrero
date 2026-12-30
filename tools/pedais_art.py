#!/usr/bin/env python3
"""Pedais da pedaleira (#202), na web e no Android. python3 tools/pedais_art.py [folha.png] (à mão)

Escreve web/assets/pedais.webp, na ordem de "pedais" em shared/pedais.json: COLS por linha, WIDE x TALL cada um. O desenho sai de "look": a cor da caixa,
a gravura (uma função daqui; sem ela, losangos) e quantos botões de girar. A luz acesa e a apagada são do jogo, em cima do furo em (50, 12).
"""
import json
import math
import sys

from PIL import Image, ImageColor

from common import ROOT
from vida_art import BONE, DARK, GOLD, IRON, N, carve, line, shape, stack

COLS, WIDE, TALL = 6, 168, 288
T = json.loads((ROOT / "shared/pedais.json").read_text())
INK = (38, 20, 14)
X0, X1, Y0, Y1 = 30, 70, 39, 69                              # a chapa da gravura


def roda(d, q, s):
    for r, w in ((13, 2), (8.5, 1.4), (4, 1.4)):
        d.ellipse(q(50 - r, 55 - r * .8, 50 + r, 55 + r * .8), outline=INK, width=round(w * s))
    line(d, q, s, (50, 55, 61, 50), INK, 1.6)
    for a in (40, 160, 280):
        x, y = 50 + 16.5 * math.cos(math.radians(a)), 55 + 13 * math.sin(math.radians(a))
        line(d, q, s, (x - 1.5, y, x + 1.5, y), INK, 1.4)


def sapo(d, q, s):
    d.ellipse(q(35, 46, 65, 67), fill=INK)
    for x in (41, 59):
        d.ellipse(q(x - 5, 41, x + 5, 51), fill=INK)
        d.ellipse(q(x - 2.6, 43.4, x + 2.6, 48.6), fill=BONE)
        d.ellipse(q(x - 1.1, 44.9, x + 1.1, 47.1), fill=INK)
    d.chord(q(38, 48, 62, 65), 8, 172, fill=BONE)
    d.chord(q(43, 57, 57, 65), 10, 170, fill=(168, 44, 34))


def fogo(d, q, s):
    d.polygon(q(36, 66, 34, 56, 40, 47, 42, 53, 49, 40, 53, 50, 58, 45, 66, 57, 63, 66), fill=INK)
    d.polygon(q(44, 66, 43, 60, 50, 50, 54, 58, 57, 56, 56, 66), fill=BONE)
    d.polygon(q(48, 66, 50, 59, 53, 66), fill=(188, 58, 28))


def sino(d, q, s):
    d.pieslice(q(38, 42, 62, 70), 180, 360, fill=INK)
    d.polygon(q(38, 55, 62, 55, 66, 63, 34, 63), fill=INK)
    d.ellipse(q(46, 61, 54, 68), fill=INK)
    line(d, q, s, (40, 58.6, 60, 58.6), BONE, 1.2)
    d.ellipse(q(48, 40, 52, 44), outline=INK, width=round(1.2 * s))


def vagalume(d, q, s):
    for a in range(0, 360, 30):
        c, v = math.cos(math.radians(a)), math.sin(math.radians(a))
        line(d, q, s, (50 + 7.5 * c, 60 + 6 * v, 50 + 12 * c, 60 + 9 * v), (196, 140, 30), 1.2)
    d.polygon(q(50, 48, 36, 43, 38, 53), fill=INK)
    d.polygon(q(50, 48, 64, 43, 62, 53), fill=INK)
    d.ellipse(q(46, 43, 54, 57), fill=INK)
    d.ellipse(q(45.5, 54, 54.5, 66), fill=(222, 168, 40), outline=INK, width=round(1.2 * s))


def serra(d, q, s):
    d.polygon(q(31, 68, 40, 46, 45, 52, 52, 41, 60, 54, 64, 50, 69, 68), fill=INK)
    for k, r in enumerate((4, 8, 12)):
        d.arc(q(50 - r, 60 - r, 50 + r, 60 + r), 200, 340, fill=BONE, width=round(1.3 * s))


def redemoinho(d, q, s):
    pts = []
    for i in range(60):
        t = i / 59
        r = 2 + 13 * (1 - t)
        pts += [50 + r * math.cos(t * 20), 42 + 25 * t + r * .22 * math.sin(t * 20)]
    line(d, q, s, pts, INK, 1.7)


def radio(d, q, s):
    d.rounded_rectangle(q(34, 46, 66, 66), 2 * s, fill=INK)
    d.ellipse(q(37, 49, 51, 63), outline=BONE, width=round(1.3 * s))
    d.ellipse(q(41, 53, 47, 59), fill=BONE)
    for y in (50.5, 54.5):
        line(d, q, s, (54, y, 63, y), BONE, 1.2)
    d.ellipse(q(56, 58, 61, 63), fill=BONE)
    line(d, q, s, (60, 46, 66, 41), INK, 1.2)


def dupla(d, q, s):
    for x, y in ((42, 50), (58, 54)):
        d.polygon(q(x - 8.5, y - 1.5, x, y - 9, x + 8.5, y - 1.5), fill=INK)
        d.ellipse(q(x - 4.5, y - 4, x + 4.5, y + 6), fill=INK)
        d.ellipse(q(x - 1.8, y + .8, x + 1.8, y + 4), fill=BONE)
        d.pieslice(q(x - 7.5, y + 5, x + 7.5, y + 25), 180, 360, fill=INK)


def cobra(d, q, s):
    pts = []
    for i in range(40):
        t = i / 39
        pts += [34 + 27 * t, 55 + 7.5 * math.sin(t * 9.4) * (1 - .3 * t)]
    line(d, q, s, pts, INK, 5)
    line(d, q, s, pts[4:-4], BONE, .9)
    d.ellipse(q(57, 48, 68, 57), fill=INK)
    d.ellipse(q(62, 50, 65, 53), fill=(222, 128, 30))
    line(d, q, s, (67, 53, 69.4, 51.6), (188, 58, 28), .9)


def triangulo(d, q, s):
    line(d, q, s, (58, 64, 36, 64, 49, 43, 62, 61), INK, 2.4)
    line(d, q, s, (57, 46, 66, 41), INK, 1.6)
    for a in ((54, 50, 58, 48), (55, 53, 60, 53), (53, 47, 55, 43)):
        line(d, q, s, a, (188, 58, 28), 1.1)


def raio(d, q, s):
    d.ellipse(q(34, 42, 50, 54), fill=INK)
    d.ellipse(q(43, 40, 60, 54), fill=INK)
    d.ellipse(q(53, 43, 67, 54), fill=INK)
    d.polygon(q(52, 50, 43, 60, 49, 60, 45, 69, 58, 57, 52, 57, 57, 50), fill=(222, 168, 40), outline=INK, width=round(.8 * s))


def fole(d, q, s):
    for x, w in ((31, 7), (62, 7)):
        d.rounded_rectangle(q(x, 43, x + w, 66), 1.2 * s, fill=INK)
    for i in range(6):
        x = 39.5 + i * 3.8
        d.polygon(q(x, 44, x + 1.9, 47, x + 1.9, 62, x, 65, x - 1.2, 62, x - 1.2, 47), fill=INK if i % 2 else (168, 44, 34))
    for y in (48, 52.5, 57, 61.5):
        d.ellipse(q(64.2, y - 1.3, 66.8, y + 1.3), fill=BONE)
        d.ellipse(q(33.2, y - 1.3, 35.8, y + 1.3), fill=BONE)


def caixinha(d, q, s):
    d.rectangle(q(36, 54, 64, 67), fill=INK)
    d.polygon(q(36, 53, 64, 53, 67, 44, 39, 44), fill=INK)
    for i in range(6):
        line(d, q, s, (40 + i * 4, 57, 40 + i * 4, 64 - i), BONE, 1.3)
    line(d, q, s, (64, 60, 68, 60, 68, 55), INK, 1.6)


def corneta(d, q, s):
    d.polygon(q(40, 51, 58, 43, 58, 65, 40, 57), fill=INK)
    d.ellipse(q(54.5, 42.5, 62, 65.5), fill=INK)
    d.ellipse(q(56, 46, 60.5, 62), fill=(196, 140, 30))
    for r in (4, 8):
        d.arc(q(37 - r, 54 - r, 37 + r, 54 + r), 110, 250, fill=INK, width=round(1.4 * s))


def tubos(d, q, s):
    for i, h in enumerate((13, 18, 24, 18, 13)):
        x = 36 + i * 7
        d.rectangle(q(x - 2.4, 66 - h, x + 2.4, 67), fill=INK)
        d.ellipse(q(x - 1.5, 60, x + 1.5, 63.4), fill=BONE)


def zabumba(d, q, s):
    d.rectangle(q(35, 47, 65, 62), fill=(168, 44, 34))
    for a in range(5):
        line(d, q, s, (35 + a * 6, 47, 38 + a * 6, 64), INK, 1.2)
        line(d, q, s, (41 + a * 6, 47, 38 + a * 6, 64), INK, 1.2)
    d.ellipse(q(34, 58, 66, 68), fill=INK)
    d.ellipse(q(34, 41, 66, 52), fill=INK)
    d.ellipse(q(37, 42.6, 63, 50.4), fill=BONE)


def carro(d, q, s):
    d.ellipse(q(37, 41, 63, 67), fill=INK)
    d.ellipse(q(40, 44, 60, 64), fill=BONE)
    for a in range(0, 180, 45):
        x, y = 11 * math.cos(math.radians(a)), 11 * math.sin(math.radians(a))
        line(d, q, s, (50 - x, 54 - y, 50 + x, 54 + y), INK, 2.2)
    d.ellipse(q(46, 50, 54, 58), fill=(168, 44, 34), outline=INK, width=round(1.4 * s))


def losango(d, q, s):
    for r, c in ((14, INK), (10, BONE), (6, INK), (2.5, BONE)):
        d.polygon(q(50, 54 - r, 50 + r * 1.3, 54, 50, 54 + r, 50 - r * 1.3, 54), fill=c)


def pedal(p):
    color, motif, knobs = p["look"]
    body = ImageColor.getrgb(color)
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
        d.rounded_rectangle(q(X0 - 1.5, Y0 - 1.5, X1 + 1.5, Y1 + 1.5), 2 * s, fill=INK)
        d.rounded_rectangle(q(X0, Y0, X1, Y1), 1.4 * s, fill=BONE)

    def turn(d, q, s):
        for i in range(knobs):
            x = 50 + (i - (knobs - 1) / 2) * 15
            d.ellipse(q(x - 6, 20, x + 6, 32), fill=(48, 34, 30))

    def mark(d, q, s):
        for i in range(knobs):
            x, a = 50 + (i - (knobs - 1) / 2) * 15, math.radians((-60, 25, -110)[i])
            line(d, q, s, (x + math.cos(a), 26 + math.sin(a), x + 4.6 * math.cos(a), 26 + 4.6 * math.sin(a)), BONE, 1.4)

    def foot(d, q, s):
        d.ellipse(q(42, 75, 58, 91), fill=(196, 194, 188))

    def cap(d, q, s):
        d.ellipse(q(45, 78, 55, 88), fill=(228, 226, 220))
    im = stack(carve(rim, .05, 5), carve(box, .3, 7 + len(p["id"]), round_=2.6))
    im.alpha_composite(shape(edge))
    im = stack(im, drop=True)
    for q_ in (carve(plate, .12, 3, round_=1.2), shape(globals().get(motif, losango)), carve(turn, 0, 4, round_=3), shape(mark), carve(foot, 0, 2, round_=2.4), carve(cap, 0, 2, round_=2.8)):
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
