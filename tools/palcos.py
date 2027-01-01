#!/usr/bin/env python3
"""Os palcos da história da carreira (issue 168), só para a web e o Android: a rua de Pedra do Causo, o quintal e o quarto de Vó Bastiana, e os do capítulo 2 (#33).

À mão: python3 tools/palcos.py (uns 20 minutos em 4 núcleos); grava web/assets/causo/<palco>.webp.
Um só, ou rascunho: python3 tools/palcos.py rua quarto | python3 tools/palcos.py 12 pasta rua (12 amostras por ponto).

São as formas da Feira (feira.py) e o mesmo pintor (raio.c), com outra câmera e outro céu. Medidas: as da Feira, com uma pessoa de 430 de altura.
Os bonecos são de causo.py e entram por cima, no jogo; por isso ninguém aparece aqui.
"""
import hashlib
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

import feira as f
import motifs
from common import ROOT
from feira import BLUE, CLAYS, DARK, LEATHER, ORANGE, PINE, PINK, RED, STRAW, TEAL, WHITE, YELLOW, GREEN, BULB, CLAY, CLOTH, FAR, LEAF, PRINT, RAW, SHINY, WOOD, hexa, vary

W, H = 1280, 576
EYE, VIEW = 330, (369, 166, 74)                                    # altura do olho; largura, altura e horizonte da vista, com o foco em 256
quad = [(0, 1, 2), (0, 2, 3)]


def sun(d, c, power):
    """Sol ou lua: uma lâmpada muito longe, na direção d."""
    d = np.array(d, float) / np.linalg.norm(d) * 30000
    f.W.lamps.append((*d, 700, *(np.array(c) * power * 9e8), 0))


def wall(x0, x1, y0, y1, z, c, mat=None):
    """Parede de frente para a câmera."""
    f.W.box((x0 + x1) / 2, (y0 + y1) / 2, z + 20, (x1 - x0) / 2, (y1 - y0) / 2, 20, c, mat or f.clay(), 1)


def picture(im, x, y, z, w, h, frame=PINE):
    f.W.box(x, y, z + 5, w / 2 + 9, h / 2 + 9, 5, vary(frame), f.paint(), 3)
    f.W.put([(x - w / 2, y + h / 2, z - 2), (x + w / 2, y + h / 2, z - 2), (x + w / 2, y - h / 2, z - 2), (x - w / 2, y - h / 2, z - 2)], [(0, 0, -1)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], (1, 1, 1), quad, f.W.mat(PRINT, f.W.picture(im)))


def gravura(fig, paper, ink=(28, 16, 12), n=200):
    im = Image.new("RGB", (n, n), paper)
    m = Image.fromarray((motifs.mask(fig) * 255).astype(np.uint8)).resize((n - 40, n - 40), Image.Resampling.LANCZOS)
    im.paste(ink, (20, 20), m)
    return im


def bunting(a, b, sag, n, size=30):
    """Bandeirinhas de São João no barbante."""
    a, b = np.array(a, float), np.array(b, float)
    line = lambda t: a + (b - a) * t - np.array([0, 1, 0]) * sag * 4 * t * (1 - t)
    f.W.tube(line(np.linspace(0, 1, 24)[:, None]), 1.8, STRAW, f.raw(), 4)
    s = (b - a) / np.linalg.norm(b - a) * size / 2
    for i in range(n):
        p, c = line((i + .5) / n), vary((RED, YELLOW, BLUE, GREEN, PINK, WHITE)[i % 6], .1)
        q = f.R.uniform(-9, 9)
        f.W.put([p - s, p + s, p + s + [0, -size * 1.3, q], p + [0, -size * .85, q], p - s + [0, -size * 1.3, q]], [(0, 0, -1)] * 5, [(0, 0)] * 5, c, [(0, 1, 3), (1, 2, 3), (0, 3, 4)], f.cloth(.6))


def dirt(c, z0=300):
    s = 14000
    f.W.put([(-s, 0, z0), (s, 0, z0), (s, 0, 26000), (-s, 0, 26000)], [(0, 1, 0)] * 4, [(0, 0)] * 4, c, quad, f.clay())


def hills(cols):
    for (z, h, seed), c in zip(((24000, 1500, 3), (15000, 760, 8)), cols):
        r = np.random.default_rng(seed)
        x = np.linspace(-30000, 30000, 240)
        y = sum(h * a * np.sin(x / b + r.uniform(0, 6)) for a, b in ((.32, 5200), (.18, 2300), (.09, 900), (.035, 330))) + h * .62
        P = np.stack([np.stack([x, y, x * 0 + z], 1), np.stack([x, x * 0 - 300, x * 0 + z], 1)])
        f.W.grid(P, np.broadcast_to([0, 0, -1.], P.shape), P[..., :2], c, f.W.mat(FAR))


def cactus(x, z, k=1.):
    """Mandacaru."""
    c, m = hexa("3f7a3c"), f.W.mat(CLAY, spec=.05)
    with f.W.at(x, 0, z, k=k):
        for pts, r in ((((0, 0, 0), (4, 300, 0), (0, 610, 0)), 40), (((0, 200, 0), (120, 230, 0), (140, 330, 0), (136, 500, 0)), 28), (((0, 260, 0), (-110, 290, 0), (-128, 380, 0), (-126, 470, 0)), 26)):
            f.W.tube(pts, [r] * (len(pts) - 1) + [r * .7], vary(c, .1), m, 10)
            f.W.ball(*pts[-1], r * .72, vary(c, .1), m, seg=10)
            for i in range(9):                                       # as quinas claras e a flor
                a = i * .698
                f.W.tube([np.array(q) + [math.cos(a) * r, 0, math.sin(a) * r] for q in pts], 2.6, hexa("a8c07a"), m, 4)
        f.W.ball(0, 650, 0, 20, WHITE, m, (1, 1.3, 1), 8)


def hen(x, z, yaw, c):
    m = f.W.mat(CLAY, spec=.04)
    with f.W.at(x, 0, z, yaw=yaw):
        f.W.ball(0, 52, 0, 34, c, m, (1.25, .9, .85), 12); f.W.ball(-40, 78, 0, 20, c, m, (.6, 1.3, .8), 10); f.W.ball(40, 80, 0, 20, np.array(c) * .6, m, (.5, 1.2, .3), 8)
        f.W.ball(-46, 104, 0, 13, c, m, seg=8); f.W.ball(-46, 120, 0, 7, RED, m, (1.2, .9, .4), 6); f.W.ball(-61, 102, 0, 5, YELLOW, m, (1.6, .7, .7), 6)
        for s in (-1, 1): f.W.tube([(2, 28, s * 9), (0, 0, s * 9)], 3, YELLOW, m, 5)


# ---------------------------------------------------------------- a rua de Pedra do Causo
def rua(night, far=True):
    """far: o carro do Sul chegando, lá no fim."""
    f.ground()
    hills(((.030, .026, .062), (.018, .016, .040)) if night else ((.62, .36, .30), (.34, .20, .16)))
    f.covers()
    # a casa das vizinhas, de frente, com a calçada alta
    f.house(-560, 1700, 0, 1240, 560, hexa("d98a2c"), top="curva", lit=night, doors=3)
    f.W.box(-560, 14, 1590, 700, 14, 110, hexa("a89a86"), f.clay(), 6)
    for x, c in ((-1130, CLAYS), (-30, TEAL)):                         # vasos de planta na calçada
        f.pot("pote", x, 28, 1610, 1.1, c)
        for i in range(16):
            a = i * 2.4
            f.W.tube([(x, 120, 1610), (x + math.cos(a) * 26, 180 + i * 3, 1610 + math.sin(a) * 20), (x + math.cos(a) * 62, 176 + i * 5, 1610 + math.sin(a) * 40)], [5, 6, .8], vary(hexa("3f8a3a"), .25), f.leaf(), 4)
    # a rua desce para a capela, com casas dos dois lados
    for i, (c, t) in enumerate((("3f8f8c", "reta"), ("c4574a", "degrau"), ("7aa35a", "curva"), ("4a6fa8", "reta"))):
        f.house(-60 + i * 70, 2650 + i * 900, -.95, 760, 520 + 30 * (i % 2), hexa(c), top=t, lit=night)
    for i, (c, t) in enumerate((("c9788a", "curva"), ("d9c27a", "reta"), ("5f9a94", "degrau"), ("b8623a", "reta"))):
        f.house(2100 - i * 110, 3000 + i * 850, .95, 740, 500 + 40 * (i % 2), hexa(c), top=t, lit=night)
    f.church(1040, 7600, 1.05)
    f.tree(1720, 5200, 1.2, 9)
    f.stall(1230, 2060, .34, 620, 280, (GREEN, WHITE), f.clayware(620, 280), h=500, sign="Seu Zé", light=1. if night else .02, k=1.)
    bunting((-150, 620, 1700), (1500, 700, 2700), 90, 17); bunting((-60, 640, 2700), (1700, 700, 3400), 90, 17); bunting((60, 640, 3700), (1600, 700, 4300), 80, 15)
    f.pole(560, 2500, 900)
    if night:
        f.string_lights((-60, 600, 1690), (560, 860, 2500), 60, 6); f.string_lights((560, 860, 2500), (1380, 560, 2000), 80, 6)
        sun((.35, .7, -.4), (.42, .55, 1.), .16)
        f.W.lamp(-560, 560, 980, 5.5e5, (1, .60, .28), 20, glass=False)
        # o carro do Sul, lá no fim da rua: dois faróis e o clarão
        if not far: return
        with f.W.at(760, 0, 5600, yaw=.05):
            m = f.clay()
            f.W.box(0, 120, 150, 150, 52, 260, hexa("1a2028"), m, 26); f.W.box(0, 205, 210, 122, 48, 150, hexa("10141c"), m, 30)
            for s in (-1, 1):
                f.W.ball(s * 104, 128, -120, 40, (1, 1, 1), f.W.mat(BULB, emit=(6, 5.6, 4.4)), (1, 1, .5), 14)
                f.W.lamp(s * 104, 150, -760, 1.5e6, (1, .92, .72), 24, glass=False)
    else:
        hen(330, 1500, .4, WHITE); hen(480, 1660, 2.6, hexa("a8512c"))
        sun((-.52, .62, -.60), (1, .72, .42), 2.9)


# ---------------------------------------------------------------- o quintal de Vó Bastiana
def fence(z, x0, x1):
    for i, x in enumerate(np.arange(x0, x1, 58)):
        h = 210 + f.R.uniform(-26, 26)
        f.W.box(x, h / 2, z + f.R.uniform(-6, 6), 23, h / 2, 6, vary(PINE, .3), f.raw(), 3)
    for y in (70, 160): f.W.box((x0 + x1) / 2, y, z + 14, (x1 - x0) / 2, 9, 7, vary(PINE), f.raw(), 2)


def amp(x, z, yaw, k=1.):
    """Caixa de som da guitarra."""
    with f.W.at(x, 0, z, yaw=yaw, k=k):
        f.W.box(0, 130, 60, 130, 130, 60, hexa("2a2422"), f.W.mat(CLAY, spec=.12), 8); f.W.box(0, 112, -2, 112, 96, 3, hexa("8a7a58"), f.cloth(0), 2)
        for sx in (-1, 1):
            for sy in (-1, 1): f.W.ball(sx * 54, 112 + sy * 46, -4, 38, hexa("4a4030"), f.cloth(0), (1, 1, .10), 18)
        f.W.box(0, 232, -4, 112, 18, 4, hexa("c8b070"), f.W.mat(SHINY, spec=.3), 2)
        for i in range(6): f.W.ball(-86 + i * 34, 232, -11, 7, DARK, f.raw(), seg=8)
        f.W.ball(98, 232, -11, 5, (1, 1, 1), f.W.mat(BULB, emit=(4, .5, .2)), seg=8)


def zabumba(x, z, yaw):
    with f.W.at(x, 96, z, yaw=yaw):
        m = f.W.mat(SHINY, spec=.10, gloss=20)
        a = np.linspace(0, 2 * math.pi, 37)
        P = np.stack([np.stack([np.cos(a) * 96, np.sin(a) * 96, a * 0 + q], 1) for q in (-56, 56)])
        N = np.broadcast_to(np.stack([np.cos(a), np.sin(a), a * 0], 1), P.shape)
        f.W.grid(P, N, P[..., :2], RED, m)
        for q in (-56, 56):
            f.W.tube(np.stack([np.cos(a) * 98, np.sin(a) * 98, a * 0 + q], 1), 8, YELLOW, m, 7)
            f.W.put([(*p[:2], q * 1.02) for p in P[0]] + [(0, 0, q * 1.02)], [(0, 0, math.copysign(1, q))] * 38, [(0, 0)] * 38, hexa("e8d8b0"), [(i, i + 1, 37) for i in range(36)], f.clay())
        for i in range(12):
            t = i * math.pi / 6
            f.W.tube([(math.cos(t) * 100, math.sin(t) * 100, -54), (math.cos(t + .26) * 100, math.sin(t + .26) * 100, 54), (math.cos(t + .52) * 100, math.sin(t + .52) * 100, -54)], 2.6, WHITE, f.raw(), 4)


def quintal(night, band=True):
    """band: o varal e os instrumentos do ensaio."""
    dirt(hexa("7a5232"))
    hills(((.030, .026, .062), (.018, .016, .040)) if night else ((.42, .50, .62), (.26, .36, .30)))
    # os fundos da casa: parede caiada, barra azul, porta e janela
    blue, white = hexa("3a78a8"), hexa("e0d6c0")
    with f.W.at(-820, 0, 1650, yaw=.30):
        f.W.box(0, 250, 200, 560, 250, 200, white, f.clay(), 4); f.W.box(0, 48, -4, 563, 48, 6, blue, f.clay(), 2)
        for i in range(34): f.W.tube([(-600 + i * 36, 560, 420), (-600 + i * 36, 480, -90)], 21, vary(CLAYS, .25), f.clay(), 8)      # telhado de barro
        f.W.box(0, 474, -40, 600, 9, 12, PINE, f.raw(), 3)
        for x, w, y, h in ((250, 82, 185, 185), (-190, 92, 270, 84)):
            f.W.box(x, y, -6, w + 12, h + 12, 8, blue, f.paint(), 2)
            if night: f.W.put([(x - w, y + h, -16), (x + w, y + h, -16), (x + w, y - h, -16), (x - w, y - h, -16)], [(0, 0, -1)] * 4, [(0, 0)] * 4, (1, 1, 1), quad, f.W.mat(BULB, emit=(1.5, .72, .24)))
            else: f.W.box(x, y, -14, w, h, 3, vary(DARK), f.paint(), 1)
            f.W.box(x, y, -18, 4, h, 3, blue, f.paint(), 1)
        for x in (-420, -480): f.pot("moringa", x, 0, -60, 1.2)
        if night: f.W.lamp(250, 330, -420, 3e5, glass=False)
    fence(2500, -300, 2700)
    cactus(1330, 2150, .95)
    f.tree(620, 3300, 1.45, 4); f.tree(2300, 3700, 1.5, 12)
    if band:
        f.pole(-60, 2050, 640); f.pole(1120, 1900, 640)
        a, b = np.array([-60, 590, 2050.]), np.array([1120, 590, 1900.])      # varal
        f.W.tube([a + (b - a) * t - [0, 60 * 4 * t * (1 - t), 0] for t in np.linspace(0, 1, 16)], 2.4, WHITE, f.raw(), 4)
        for i, (w, h, cols) in enumerate(((150, 190, (RED, WHITE)), (120, 150, (YELLOW, YELLOW)), (190, 210, (BLUE, WHITE, TEAL)), (110, 140, (PINK, PINK)), (170, 180, (GREEN, YELLOW, WHITE)))):
            t = .12 + i * .19
            p = a + (b - a) * t - [0, 60 * 4 * t * (1 - t) + 2, 0]
            f.W.sheet(lambda u, v: (p[0] + (u - .5) * w, p[1] - v * h, p[2] + 9 * np.sin(u * 13 + i) * (.3 + v)), 30, 12, f.stripes(cols, 6), f.cloth(.5))
        amp(560, 1720, -.18, 1.15); amp(870, 1800, .20)
        zabumba(230, 1640, .35)
        f.W.tube([(400, 6, 1520), (400, 300, 1520), (372, 330, 1500)], 5, DARK, f.W.mat(SHINY, spec=.5), 7); f.W.ball(366, 338, 1494, 17, hexa("55585c"), f.W.mat(SHINY, spec=.5), seg=10)
        with f.W.at(1130, 0, 1560):                                        # tamborete com a quartinha
            for sx in (-1, 1):
                for sz in (-1, 1): f.W.tube([(sx * 62, 0, sz * 50), (sx * 46, 150, sz * 38)], 9, PINE, f.raw(), 6)
            f.W.box(0, 156, 0, 66, 9, 56, LEATHER, f.W.mat(CLAY, spec=.1), 4)
            f.pot("quartinha", 0, 165, 0, 1.2)
    if night:
        f.pole(1500, 1700, 700)
        f.string_lights((-420, 560, 1600), (-60, 630, 2050), 40, 4, True); band and f.string_lights((-60, 630, 2050), (1500, 690, 1700), 130, 12, True)
        if band: f.string_lights((-420, 560, 1600), (1120, 630, 1900), 150, 11, False)
        f.W.lamp(420, 560, 1250, 5e5, (1, .62, .30), 24, glass=False)
        sun((-.3, .8, -.5), (.42, .55, 1.), .16)
    else:
        hen(-120, 1500, .2, WHITE); hen(60, 1560, 2.8, hexa("a8512c")); hen(1250, 1900, .8, hexa("3a2a22"))
        sun((-.52, .50, -.62), (1, .84, .62), 2.7)


# ---------------------------------------------------------------- o quarto de Vó Bastiana
def quarto(_):
    lime, sky_, floor = hexa("a8c4b0"), hexa("3f7f92"), hexa("8a3420")
    z, side = 1560, 1130
    f.W.box(0, -20, 900, side, 20, 900, floor, f.W.mat(CLAY, spec=.16, gloss=26), 1)
    for x in np.arange(-side, side, 150): f.W.box(x, 0, 900, 1.6, 1.2, 900, np.array(floor) * .35, f.clay(), .5)
    for q in np.arange(100, z, 150): f.W.box(0, 0, q, side, 1.2, 1.6, np.array(floor) * .35, f.clay(), .5)
    wx, wy, ww, wh = -520, 420, 170, 150                              # a janela aberta, com a lua
    wall(-side, wx - ww, 0, 900, z, lime); wall(wx + ww, side, 0, 900, z, lime); wall(wx - ww, wx + ww, 0, wy - wh, z, lime); wall(wx - ww, wx + ww, wy + wh, 900, z, lime)
    f.W.box(0, 62, z - 6, side, 62, 6, sky_, f.clay(), 2); f.W.box(0, 128, z - 8, side, 5, 8, WHITE, f.clay(), 2)
    for s in (-1, 1): f.W.box(s * (side + 10), 450, 900, 10, 450, 900, lime, f.clay(), 1)
    for i in range(9): f.W.tube([(-side, 860 + (i % 2) * 4, z - 60 - i * 170), (side, 860, z - 60 - i * 170)], 17, vary(PINE, .2), f.raw(), 8)
    f.W.box(0, 905, 900, side, 12, 900, hexa("6a3a22"), f.clay(), 1)
    for s in (-1, 1):                                                 # batentes e as folhas abertas
        f.W.box(wx + s * (ww + 8), wy, z - 6, 12, wh + 20, 14, sky_, f.paint(), 2); f.W.box(wx, wy + s * (wh + 8), z - 6, ww + 20, 12, 14, sky_, f.paint(), 2)
        with f.W.at(wx + s * (ww + 14), wy, z - 14, yaw=s * -1.0):
            f.W.box(s * 84, 0, -8, 84, wh, 6, sky_, f.paint(), 3)
            for y in (-90, 0, 90): f.W.box(s * 84, y, -16, 66, 32, 4, vary(sky_, .1), f.paint(), 3)
    f.W.sheet(lambda u, v: (wx - ww - 40 + (u * 90) * (1 - .35 * np.sin(v * 3)), wy + wh + 40 - v * 330, z - 34 + 8 * np.sin(u * 24)), 40, 12, hexa("e8e0d0"), f.cloth(.7))
    # a cama de madeira torneada, com colcha de retalhos
    with f.W.at(560, 0, 1130, yaw=-.12):
        for sx, h in ((-1, 250), (1, 330)):
            for sz in (-1, 1): f.W.tube([(sx * 400, 0, sz * 170), (sx * 400, h * .5, sz * 170), (sx * 400, h, sz * 170)], [15, 18, 13], hexa("6a3a1c"), f.paint(), 10); f.W.ball(sx * 400, h + 14, sz * 170, 22, hexa("6a3a1c"), f.paint(), seg=10)
            f.W.box(sx * 400, h * .66, 0, 9, h * .26, 168, hexa("7a4522"), f.paint(), 4)
        f.W.box(0, 110, 0, 392, 22, 168, hexa("6a3a1c"), f.paint(), 5); f.W.box(0, 160, 0, 386, 36, 162, WHITE, f.cloth(0), 26)
        cols = [hexa(c) for c in ("b8322a", "d9a53a", "2f6a8c", "e6d8b8", "7a3a78", "3f7a48", "d8648a")]
        def quilt(u, v):
            i, j = np.floor(u * 13).astype(int), np.floor(v * 10).astype(int)
            k = (i * 5 + j * 3 + (i * j) % 4) % 7
            return [np.choose(k, [c[q] for c in cols]) for q in range(3)]
        def drape(u, v):                                              # por cima do colchão e caindo na frente
            s = v * 470
            y = np.where(s < 300, 202 + 5 * np.sin(u * 17) * np.sin(v * 21), 202 - (s - 300))
            return (-380 + u * 560, y, np.where(s < 300, 158 - s * 1.12, -178 - 5 * np.sin(u * 30) * (s - 300) / 170))
        f.W.sheet(drape, 118, 70, quilt, f.cloth(0))
        f.W.box(300, 226, 10, 76, 28, 118, hexa("f0e8dc"), f.cloth(0), 26)
    f.W.sheet(lambda u, v: (560 + (u - .5) * (120 + 560 * v ** 1.4), 860 - v * 560, 1230 + 190 * v + 14 * np.sin(u * 37)), 80, 20, hexa("e8ecec"), f.cloth(1.))      # mosquiteiro, preso no caibro
    # o oratório na mesinha, com vela, fita e fotografia
    with f.W.at(-60, 0, 1440):
        for sx in (-1, 1): f.W.box(sx * 105, 105, 0, 10, 105, 60, hexa("7a4522"), f.paint(), 3)
        f.W.box(0, 214, 0, 134, 8, 80, hexa("8a5228"), f.paint(), 3)
        f.W.sheet(lambda u, v: ((u - .5) * 250, 223 - 46 * v * (v > .02) * (.7 + .3 * np.abs(np.sin(u * 19))), -82 - 3 * v), 60, 6, hexa("f2ead8"), f.cloth(.5))
        f.W.box(0, 326, 30, 76, 100, 34, hexa("2f5f8c"), f.paint(), 5); f.W.box(0, 326, -2, 60, 84, 6, hexa("c8a040"), f.paint(), 3); f.W.box(0, 324, -9, 52, 76, 3, hexa("1c2c50"), f.clay(), 2)
        P = np.array([(-84, 426, -8), (0, 486, -8), (84, 426, -8)], float)
        f.W.put(P, [(0, 0, -1)] * 3, P[:, :2], hexa("2f5f8c"), [(0, 1, 2)], f.paint()); f.W.tube(P, 7, hexa("c8a040"), f.paint(), 6)
        with f.W.at(0, 0, -20): f.W.lathe([(24, 250), (26, 262), (19, 312), (11, 338), (13, 350), (10, 364), (0, 368)], hexa("a86a3a"), f.clay(), 16, squash=(1, .7))
        for x, h in ((-100, 40), (104, 28)):
            f.W.tube([(x, 222, -40), (x, 222 + h, -40)], 8, WHITE, f.clay(), 8); f.W.ball(x, 236 + h, -40, 6, (1, 1, 1), f.W.mat(BULB, emit=(7, 3.6, 1.1)), (1, 2.1, 1), 8)
            f.W.lamp(x, 262 + h, -70, 7e4, (1, .56, .22), 10, glass=False)
    picture(gravura(motifs.FIGURES[3], (216, 178, 60)), -250, 420, z - 12, 110, 110)
    picture(gravura(motifs.FIGURES[1], (217, 138, 60)), 190, 560, z - 12, 96, 96); picture(gravura(motifs.FIGURES[5], (134, 166, 196)), 330, 500, z - 12, 120, 120)
    with f.W.at(-850, 0, 1330, yaw=.45):                                # baú, com a moringa e o lampião
        f.W.box(0, 90, 0, 170, 90, 90, hexa("5a3018"), f.paint(), 8); f.W.box(0, 190, 0, 176, 16, 96, hexa("6a3a1c"), f.paint(), 8)
        for x in (-110, 110): f.W.box(x, 105, -92, 12, 104, 4, hexa("b88a3c"), f.W.mat(SHINY, spec=.4), 2)
        f.pot("moringa", 80, 206, 0, .9)
        f.lantern(-60, 240, -10, 2.6e5)
    with f.W.at(-330, 0, 1000): f.W.box(0, 3, 0, 240, 3, 110, RED, f.cloth(0), 2); [f.W.box(0, 7, q, 236, 1, 9, YELLOW if i % 2 else WHITE, f.cloth(0), .5) for i, q in enumerate(range(-90, 100, 36))]      # tapete
    f.W.lamp(150, 520, 620, 1.7e5, (.62, .74, 1.), 90, glass=False)       # a claridade da alma, do lado de cá
    sun((-.10, .55, 1.), (.50, .66, 1.), 1.5)


# ---------------------------------------------------------------- o capítulo 2: o carro atolado, a mesa posta, a filmagem, os buracos e o filme no lençol (#33)
def mud(x, z, rx, rz, water=True):
    """Poça de lama: a beira pisada e, no meio, a água parada."""
    a = np.linspace(0, 2 * math.pi, 49)
    edge = lambda k: np.stack([x + np.cos(a) * rx * k * (1 + .10 * np.sin(a * 5 + 1) + .05 * np.sin(a * 9)), a * 0, z + np.sin(a) * rz * k * (1 + .08 * np.sin(a * 4))], 1)
    for k, y, c, m in ((1, 3, "4a2f1a", f.clay()), (.86, 6, "2c1a0e", f.W.mat(SHINY, spec=.35, gloss=30))) + (((.62, 9, "15100c", f.W.mat(SHINY, spec=.9, gloss=70)),) if water else ()):
        P = np.vstack([edge(k) + [0, y, 0], [[x, y, z]]])
        f.W.put(P, [(0, 1, 0)] * 50, P[:, [0, 2]], hexa(c), [(i + 1, i, 49) for i in range(48)], m)
    for i in range(26):
        q = i * 2.4
        f.W.ball(x + math.cos(q) * rx * f.R.uniform(.86, 1.12), 4, z + math.sin(q) * rz * f.R.uniform(.86, 1.12), f.R.uniform(10, 26), vary(hexa("4a2f1a")), f.clay(), (1.3, .6, 1), 8)


def plate(text, w=256, h=96, paper=(236, 226, 196), ink=(60, 22, 16)):
    from PIL import ImageDraw, ImageFont
    im = Image.new("RGB", (w, h), paper)
    d, n = ImageDraw.Draw(im), h
    face = str(ROOT / "assets/raw/Sancreek-Regular.ttf")
    while d.textlength(text, ImageFont.truetype(face, n)) > w - 24: n -= 2
    d.rectangle((3, 3, w - 4, h - 4), outline=ink, width=4)
    d.text((w / 2, h / 2), text, ink, ImageFont.truetype(face, n), "mm")
    return im


def sheetpic(im, x, y, z, w, h, mat=None):
    """Um desenho colado, de frente."""
    f.W.put([(x - w / 2, y + h / 2, z), (x + w / 2, y + h / 2, z), (x + w / 2, y - h / 2, z), (x - w / 2, y - h / 2, z)], [(0, 0, -1)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], (1, 1, 1), quad, mat or f.W.mat(PRINT, f.W.picture(im)))


def suitcase(x, y, z, w, h, d, c, yaw=0.):
    with f.W.at(x, y, z, yaw=yaw):
        f.W.box(0, h, 0, w, h, d, hexa(c), f.W.mat(CLAY, spec=.10), 9)
        for s in (-.55, .55): f.W.box(w * s, h, 0, 9, h + 2, d + 2, DARK, f.W.mat(CLAY, spec=.2), 2)
        f.W.tube([(-26, h * 1.1, -d - 2), (-20, h * 1.1, -d - 16), (20, h * 1.1, -d - 16), (26, h * 1.1, -d - 2)], 5, DARK, f.raw(), 6)


def car(x, z, yaw, lit, sunk=0., roll=0., pitch=0.):
    """O carro do doutor: um sedã redondo dos antigos, com as malas no teto. De frente para -z."""
    body, glass, chrome = hexa("2f5a52"), hexa("18242c"), hexa("c8c4b8")
    m, s = f.W.mat(SHINY, spec=.30, gloss=34), f.W.mat(SHINY, spec=.8, gloss=70)
    with f.W.at(x, -sunk, z, yaw=yaw, roll=roll, pitch=pitch):
        f.W.box(0, 150, 60, 138, 62, 330, body, m, 44)                # carroceria
        f.W.box(0, 262, 110, 122, 74, 176, body, m, 48)                # cabine
        f.W.box(0, 180, -215, 86, 56, 150, body, m, 46)                # o nariz comprido
        f.W.box(0, 274, -62, 98, 42, 14, glass, s, 10); f.W.box(0, 274, -74, 4, 46, 8, body, m, 2)
        for q in (-1, 1):
            f.W.box(q * 118, 274, 62, 10, 38, 62, glass, s, 8); f.W.box(q * 118, 274, 196, 10, 38, 54, glass, s, 8)
            f.W.box(q * 140, 196, 60, 4, 4, 190, chrome, s, 2); f.W.box(q * 142, 190, 120, 5, 6, 24, chrome, s, 2)
            for w, y in ((-225, 108), (255, 108)):                     # para-lama e roda
                f.W.ball(q * 120, y + 28, w, 104, body, m, (.52, .80, 1.12), 24)
                a = np.linspace(0, 2 * math.pi, 25)
                f.W.tube(np.stack([a * 0 + q * 150, 78 + np.sin(a) * 56, w + np.cos(a) * 56], 1), 24, hexa("16130f"), f.W.mat(CLAY, spec=.08), 9)
                f.W.ball(q * 158, 78, w, 36, chrome, s, (.35, 1, 1), 16)
            f.W.box(q * 142, 84, 20, 24, 9, 150, hexa("16130f"), f.raw(), 4)      # estribo
            f.W.ball(q * 116, 190, -318, 42, chrome, s, (1, 1, 1.1), 18)
            f.W.ball(q * 116, 190, -342, 35, (1, 1, 1), f.W.mat(BULB, emit=(6.5, 5.6, 3.6)) if lit else s, (1, 1, .7), 18)
            if lit: f.W.lamp(q * 116, 190, -520, 2.4e5, (1, .84, .55), 22, glass=False)
        for i in range(9): f.W.box(-56 + i * 14, 160, -368 + abs(i - 4) * 2, 3.4, 52, 6, chrome, s, 2)
        f.W.box(0, 216, -360, 66, 7, 10, chrome, s, 3); f.W.box(0, 84, -388, 164, 15, 12, chrome, s, 8)
        sheetpic(plate("SUL 1950"), 0, 122, -390, 116, 42)
        for q in (-1, 1): f.W.box(q * 98, 342, 110, 5, 9, 150, chrome, s, 2)
        for q in (-20, 110, 240): f.W.box(0, 352, q, 104, 5, 6, chrome, s, 2)
        suitcase(-34, 358, 40, 66, 36, 60, "8a4a24"); suitcase(54, 358, 190, 50, 30, 62, "a88a4c", .2); suitcase(-40, 430, 60, 46, 24, 44, "5a2a2c", -.15)
        for q in (-1, 1): f.W.tube([(q * 16, 376, 300), (q * 30, 392, -60)], 6, PINE, f.raw(), 6)      # o tripé


def tripod(x, z, k=1., yaw=0.):
    """A câmera de filmar, no tripé."""
    dark, steel = hexa("1a1818"), hexa("b8b0a0")
    s = f.W.mat(SHINY, spec=.5, gloss=40)
    with f.W.at(x, 0, z, yaw=yaw, k=k):
        for a in (.5, 2.6, 4.7): f.W.tube([(math.cos(a) * 130, 0, math.sin(a) * 130), (math.cos(a) * 12, 330, math.sin(a) * 12)], [8, 11], PINE, f.raw(), 7)
        f.W.box(0, 340, 0, 34, 10, 34, steel, s, 4); f.W.box(0, 412, 0, 46, 60, 84, dark, s, 8)
        f.W.tube([(0, 412, -84), (0, 412, -128)], 26, dark, s, 16); f.W.tube([(0, 412, -120), (0, 412, -150)], [34, 42], dark, s, 16); f.W.ball(0, 412, -140, 30, hexa("28445c"), f.W.mat(SHINY, spec=1., gloss=90), (1, 1, .3), 16)
        for q in (-52, 56):                                            # os rolos de fita
            a = np.linspace(0, 2 * math.pi, 29)
            f.W.tube(np.stack([a * 0, 530 + np.sin(a) * 52, q + np.cos(a) * 52], 1), 8, steel, s, 7); f.W.ball(0, 530, q, 50, dark, s, (.22, 1, 1), 20); f.W.ball(0, 530, q, 14, steel, s, (1.5, 1, 1), 10)
        f.W.tube([(46, 400, 20), (70, 400, 20), (70, 360, 20), (92, 360, 20)], 5, steel, s, 6)


def food_table(x, z, w, k=1.):
    """A mesa de Vó Bastiana: toalha de chita e comida até a beira."""
    chita = lambda u, v: [np.where((((u * w / 34) % 1 - .5) ** 2 + ((v * 9) % 1 - .5) ** 2) < .075, a, b) for a, b in zip(hexa("f0d8b0"), hexa("b02a24"))]
    with f.W.at(x, 0, z, k=k):
        for q in (-1, 1):
            for e in (-1, 1): f.W.tube([(q * (w / 2 - 40), 0, e * 90), (q * (w / 2 - 60), 190, e * 80)], 13, PINE, f.raw(), 7)
        f.W.box(0, 196, 0, w / 2, 8, 125, PINE, f.raw(), 3)
        f.W.sheet(lambda u, v: ((u - .5) * (w + 24), np.where(v < .55, 208, 208 - (v - .55) * 300 - 5 * np.sin(u * 60) * (v - .55)), np.where(v < .55, 128 - v / .55 * 262, -136 - 9 * np.sin(u * 47) * (v - .55) * 2)), 220, 30, chita, f.cloth(.1))
        y, span = 208, lambda t: (t - .5) * (w - 110)
        dish = lambda u, r: f.W.lathe([(r * .5, 0), (r * .8, 4), (r, 12), (r * .96, 14), (r * .5, 7)], WHITE, f.W.mat(SHINY, spec=.25, gloss=40), 24) if u else None
        def on(t, q, r=54):
            return f.W.at(span(t), y, q)
        with on(.05, -20): dish(1, 78); f.W.lathe([(56, 8), (52, 50), (34, 84), (0, 92)], hexa("e8b83a"), f.clay(), 22)      # cuscuz
        with on(.17, 30): dish(1, 78); [f.W.lathe([(58 - i * 10, 10 + i * 34), (58 - i * 10, 42 + i * 34), (0, 44 + i * 34)], hexa(c), f.clay(), 24) for i, c in enumerate(("7a4220", "8a5028", "6a3618"))]      # bolo de rolo em andares
        with on(.28, -50): dish(1, 70); [f.W.box(-24 + (i % 3) * 24, 20 + (i // 3) * 22, (i % 2) * 12, 15, 11, 22, vary(hexa("f0e4b8"), .05), f.W.mat(SHINY, spec=.15), 4) for i in range(6)]      # queijo coalho
        with on(.38, 40): f.pot("panela", 0, 0, 0, 1.5, hexa("3a2a22"), False); [f.W.ball(math.cos(i * 2.4) * 34, 74 + (i % 3) * 5, math.sin(i * 2.4) * 30, 15, vary(hexa("6a2c14"), .3), f.W.mat(SHINY, spec=.3), seg=8) for i in range(11)]      # bode guisado
        with on(.49, -40): dish(1, 84); [f.W.tube([(-50 + i * 16, 18 + (i % 2) * 16, -18), (-44 + i * 14, 20 + (i % 2) * 16, 24)], [13, 10], vary(hexa("f0e6c4"), .06), f.clay(), 8) for i in range(7)]      # macaxeira
        with on(.60, 30): dish(1, 80); f.W.lathe([(62, 10), (66, 44), (58, 62), (22, 62), (18, 30)], hexa("d89a3a"), f.clay(), 24); [f.W.ball(math.cos(i) * 42, 66, math.sin(i) * 42, 6, WHITE, f.clay(), seg=6) for i in range(9)]      # bolo de milho
        with on(.71, -55): [f.W.tube([(-40 + i * 20, 10 + (i % 2) * 14, 24), (-44 + i * 21, 12 + (i % 2) * 14, -34)], [13, 9], vary(YELLOW, .12), f.W.mat(SHINY, spec=.15), 9) for i in range(5)]      # milho cozido
        f.melon(span(.82), y, 20, 50); f.melon(span(.83), y, -70, 40, True, .1)
        with on(.95, -10): dish(1, 78); f.W.lathe([(58, 10), (58, 46), (0, 48)], hexa("4a2412"), f.clay(), 24); [f.caju(math.cos(i * 2.1) * 26, 46, math.sin(i * 2.1) * 26) for i in range(3)]      # bolo de caju
        f.pineapple(span(.445), y, 70); f.bananas(span(.66), y, 50); f.pot("moringa", span(.11), y, 80, 1.1); f.pot("quartinha", span(.55), y, -95, .8); f.pot("jarro", span(.89), y, 80, .9)
        for t in (.02, .22, .335, .44, .655, .77, .90):
            with on(t, -104): f.W.lathe([(17, 0), (20, 4), (22, 44), (20, 44), (18, 6)], hexa("c8d8d4"), f.W.mat(SHINY, spec=.6, gloss=60), 14)
        for q in np.linspace(-w / 2 + 120, w / 2 - 120, max(2, int(w / 290))):      # tamboretes
            with f.W.at(q, 0, -230):
                for a in (-1, 1):
                    for b in (-1, 1): f.W.tube([(a * 44, 0, b * 40), (a * 32, 112, b * 30)], 8, PINE, f.raw(), 6)
                f.W.box(0, 118, 0, 50, 8, 44, LEATHER, f.W.mat(CLAY, spec=.1), 4)


def atolado(_):
    rua(True, False)
    mud(600, 1400, 620, 270)
    car(650, 1560, .62, True, sunk=78, roll=.10, pitch=.035)
    for i in range(46): f.W.ball(f.R.uniform(330, 900), f.R.uniform(0, 14), f.R.uniform(1180, 1300), f.R.uniform(8, 26), vary(hexa("3e2614"), .2), f.W.mat(SHINY, spec=.25), (1.4, .5, 1), 8)
    for x, z, r in ((250, 1270, 30), (1120, 1330, 42), (900, 1210, 24)): f.W.ball(x, 4, z, r, vary(hexa("4a2f1a")), f.clay(), (1.5, .5, 1), 10)
    f.W.box(330, 16, 1330, 190, 9, 34, PINE, f.raw(), 3)                 # a tábua de desatolar
    f.W.lamp(420, 640, 900, 4.5e5, (1, .66, .34), 26, glass=False)


def almoco(_):
    quintal(False, False)
    f.tree(1250, 2050, 1.35, 21)
    food_table(230, 1560, 1760)
    bunting((-400, 640, 1900), (1250, 760, 1950), 110, 20, 38)


def filmagem(_):
    quintal(False, False)
    tripod(640, 1330, 1.12, .75)
    for x, z, yaw in ((-900, 1500, .7), (1120, 1750, -.6)):               # rebatedores de lençol
        with f.W.at(x, 0, z, yaw=yaw):
            for s in (-1, 1): f.W.tube([(s * 165, 0, 20), (s * 165, 640, 0)], 9, PINE, f.raw(), 7)
            f.W.sheet(lambda u, v: ((u - .5) * 330, 630 - v * 400, 10 * np.sin(u * 9 + v * 4)), 24, 20, hexa("f4f0e4"), f.cloth(.3))
    with f.W.at(300, 0, 1560, yaw=.5, k=1.1):                             # a cadeira do diretor
        for z in (-52, 52): f.W.tube([(-62, 0, z), (62, 170, z)], 8, PINE, f.raw(), 6); f.W.tube([(62, 0, z), (-62, 170, z)], 8, PINE, f.raw(), 6)
        for x in (-64, 64): f.W.tube([(x, 165, 52), (x, 360, 58)], 8, PINE, f.raw(), 6); f.W.box(x, 236, 0, 9, 6, 62, PINE, f.raw(), 3)
        f.W.box(0, 172, 0, 66, 5, 54, RED, f.cloth(.2), 3)
        f.W.box(0, 318, 56, 70, 38, 4, RED, f.cloth(.2), 2); sheetpic(plate("DOUTOR", 256, 120, (184, 36, 28), (250, 232, 190)), 0, 318, 50, 128, 66)
    with f.W.at(860, 0, 1290, yaw=-.3, k=1.15):                           # a claquete no tamborete
        for a in (-1, 1):
            for b in (-1, 1): f.W.tube([(a * 44, 0, b * 40), (a * 32, 112, b * 30)], 8, PINE, f.raw(), 6)
        f.W.box(0, 118, 0, 50, 8, 44, LEATHER, f.W.mat(CLAY, spec=.1), 4)
        sheetpic(plate("CENA 1", 220, 130, (24, 22, 22), (236, 230, 214)), 0, 176, -12, 130, 84); f.W.box(0, 176, -4, 66, 44, 5, DARK, f.raw(), 2)
        for i in range(6): f.W.box(-55 + i * 22, 226, -12, 11, 8, 5, WHITE if i % 2 else (.02, .02, .02), f.raw(), 1)
    mud(-250, 1430, 210, 90); mud(1050, 1180, 170, 70)                     # a chuva que não estava no roteiro


def buracos(_):
    rua(True, False)
    for i, (x, z, r) in enumerate(((620, 1420, 170), (-330, 1380, 120), (1000, 1820, 170), (160, 1900, 150), (720, 2450, 190), (1250, 2750, 190), (300, 2950, 170), (-780, 1330, 120))):
        hole = np.linspace(0, 2 * math.pi, 41)
        P = np.vstack([np.stack([x + np.cos(hole) * r, hole * 0 + 7, z - 40 + np.sin(hole) * r * .42], 1), [[x, 7, z - 40]]])
        f.W.put(P, [(0, 1, 0)] * 42, P[:, [0, 2]], (.006, .004, .003), [(k + 1, k, 41) for k in range(40)], f.clay())
        side = 1 if i % 2 else -1
        for k in range(330):                                               # a terra tirada: um anel baixo em volta e o monte de um lado
            a, q = f.R.uniform(0, 2 * math.pi), abs(f.R.normal(0, .16))
            f.W.ball(x + math.cos(a) * r * (1.04 + q), 4 + 16 * math.exp(-q * 9), z - 40 + math.sin(a) * r * (.46 + q * .6), f.R.uniform(6, 17), vary(hexa("6a4426"), .28), f.clay(), (1.2, .8, 1), 6)
        for k in range(420):
            a, q = f.R.uniform(0, 2 * math.pi), math.sqrt(f.R.uniform(0, 1))
            f.W.ball(x - side * r * 1.05 + math.cos(a) * q * r * .62, (1 - q) * r * .62 + 6, z + 30 + math.sin(a) * q * r * .42, f.R.uniform(9, 24), vary(hexa("70482a"), .28), f.clay(), (1.2, .85, 1), 6)
        with f.W.at(x - side * r * 1.0, r * .45, z + 30, roll=side * .2):      # a pá fincada
            f.W.tube([(0, 40, 0), (0, 300, 0)], 8, PINE, f.raw(), 7); f.W.tube([(-26, 300, 0), (26, 300, 0)], 8, PINE, f.raw(), 7)
            f.W.box(0, 50, 0, 34, 52, 4, hexa("7a7e84"), f.W.mat(SHINY, spec=.5), 3)
        if i in (0, 1, 3, 4, 6): f.lantern(x + side * r * 1.35, 42, z - 70, 3.4e5)
    f.W.lamp(420, 640, 900, 2.6e5, (1, .66, .34), 26, glass=False)


def film():
    """O quadro que passa no lençol: Tião de mão na cabeça, na chuva que não devia estar lá."""
    at, dolls = ROOT / "web/assets/causo", json.loads((ROOT / "shared/causo-bonecos.json").read_text())
    where = json.loads((ROOT / "shared/causo-arquivos.json").read_text())
    im = Image.open(at / where["manha"]["file"]).convert("RGB").crop((420, 40, 1120, 440)).resize((700, 400))
    sheet = Image.open(at / where["bonecos"]["file"]).convert("RGBA")
    for who, x in (("vo", 60), ("tiao_fala", 235), ("dorinha", 430)):
        a, b, w, h = dolls[who][:4]
        im.paste(sheet.crop((a, b, a + w, b + h)).resize((int(w * .92), int(h * .92))), (x, 50), sheet.crop((a, b, a + w, b + h)).resize((int(w * .92), int(h * .92))))
    g = np.asarray(im.convert("L")).astype(float)
    r = np.random.default_rng(7)
    from PIL import ImageDraw
    rain = Image.new("L", im.size)
    d = ImageDraw.Draw(rain)
    for _ in range(330):
        x, y, n = r.uniform(-20, 720), r.uniform(-30, 400), r.uniform(16, 40)
        d.line((x, y, x - n * .28, y + n), int(r.uniform(70, 190)), 1)
    yy, xx = np.mgrid[0:400, 0:700]
    g = (((g - 120) * 1.25 + 105).clip(0, 255) * .9 + 12 + np.asarray(rain) * .62) * (1 - .45 * (((xx - 350) / 430) ** 2 + ((yy - 200) / 260) ** 2).clip(0, 1))
    return Image.fromarray(np.stack([g * 1.0, g * .93, g * .80], -1).clip(0, 255).astype(np.uint8))


def lencol(_):
    quintal(True, False)
    x, y, z, w, h = 430, 560, 1900, 900, 520
    for s in (-1, 1): f.pole(x + s * (w / 2 + 34), z + 12, 880)
    f.W.tube([(x + (t - .5) * (w + 70), 862 - 26 * 4 * t * (1 - t), z + 8) for t in np.linspace(0, 1, 16)], 3, WHITE, f.raw(), 4)
    f.W.sheet(lambda u, v: (x + (u - .5) * (w + 24), y + h / 2 + 16 - 24 * 4 * u * (1 - u) * (1 - v) - v * (h + 42), z + 8 + 7 * np.sin(u * 21) * v), 70, 20, hexa("f2eee0"), f.cloth(.2))
    for t in np.linspace(.04, .96, 9): f.W.box(x + (t - .5) * w, 846 - 26 * 4 * t * (1 - t), z - 2, 5, 17, 6, PINE, f.raw(), 2)
    sheetpic(film(), x, y - 14, z - 12, w - 50, h - 50)
    f.W.lamp(x, y, z - 620, 1.5e6, (.95, .97, 1.), 20, glass=False)
    with f.W.at(-250, 0, 1330, yaw=.35):                                  # o projetor no caixote
        f.crate(0, 0, 0, 190, 130, 150)
        m = f.W.mat(SHINY, spec=.4)
        f.W.box(0, 190, 0, 46, 56, 84, hexa("3a4a44"), m, 8)
        for q in (-60, 64):
            a = np.linspace(0, 2 * math.pi, 29)
            f.W.tube(np.stack([a * 0 - 20, 306 + np.sin(a) * 56, q + np.cos(a) * 56], 1), 8, hexa("b8b0a0"), m, 7); f.W.ball(-20, 306, q, 50, DARK, m, (.2, 1, 1), 18)
    for x_, z_ in ((560, 1330), (800, 1300), (1040, 1360)):                # bancos da plateia
        f.W.box(x_, 92, z_, 100, 9, 34, PINE, f.raw(), 3)
        for s in (-1, 1): f.W.box(x_ + s * 78, 44, z_, 8, 44, 28, PINE, f.raw(), 2)


SETS = dict(rua=(rua, 0, "TARDE"), noitinha=(rua, 1, "NOITE"), quintal=(quintal, 1, "NOITE"), manha=(quintal, 0, "MANHA"), quarto=(quarto, 1, "NOITE"),
            atolado=(atolado, 0, "NOITE"), almoco=(almoco, 0, "MANHA"), filmagem=(filmagem, 0, "MANHA"), buracos=(buracos, 0, "NOITE"), lencol=(lencol, 0, "NOITE"))
MOON = dict(atolado=(.30, .19), buracos=(.30, .19), lencol=(-.36, .10), noitinha=(.30, .19), quintal=(.46, .215), quarto=(-.355, .085))


def paint(name, n, out):
    make, arg, sky = SETS[name]
    f.W = f.World()
    for l in (f.COVERS, f.BULBS, f.FLAGS, f.PEOPLE): l.clear()
    f.LOOKS.clear()
    f.R = np.random.default_rng(168)
    make(arg)
    mx, my = MOON.get(name, (0, 0))
    with tempfile.TemporaryDirectory() as tmp:
        tool, scene = Path(tmp) / "raio", Path(tmp) / "cena.bin"
        subprocess.run(["clang", "-O3", "-march=native", "-ffast-math", "-w", f"-D{sky}", f"-DEYE={EYE}", f"-DVIEW_W={VIEW[0]}", f"-DVIEW_H={VIEW[1]}", f"-DVIEW_Y={VIEW[2]}", f"-DMOON_X={mx}f", f"-DMOON_Y={my}f",
                        "-o", tool, ROOT / "tools/raio.c", "-lm", "-lpthread"], check=True)
        print(name, f.W.save(scene), "triângulos", flush=True)
        c = f.shoot(tool, scene, W, H, n, 3, -1)[..., :3]
    im = Image.fromarray((f.tone(c) * 255 + f.R.uniform(0, 1, c.shape)).clip(0, 255).astype(np.uint8))
    out.mkdir(parents=True, exist_ok=True)
    for q in range(86, 40, -4):
        im.save(out / f"{name}.webp", quality=q, method=6)
        if (out / f"{name}.webp").stat().st_size < 110e3: break
    print(name, "qualidade", q, (out / f"{name}.webp").stat().st_size // 1024, "KB", flush=True)


def files():
    """Dá a cada desenho novo (rua.webp) o nome com a soma dele (rua-e37ac21c.webp) e anota em shared/causo-arquivos.json, que a web e o Android leem.
    O de antes fica no site: o aplicativo já instalado e a página em cache ainda pedem por ele."""
    at, note = ROOT / "web/assets/causo", ROOT / "shared/causo-arquivos.json"
    now = json.loads(note.read_text()) if note.exists() else {}
    for p in at.glob("*.webp"):
        if "-" in p.stem: continue
        b = p.read_bytes()
        sha = hashlib.sha256(b).hexdigest()
        now[p.stem] = dict(file=f"{p.stem}-{sha[:8]}.webp", size=len(b), sha=sha)
        p.replace(at / now[p.stem]["file"])
    note.write_text(json.dumps(dict(sorted(now.items())), separators=(",", ":")) + "\n")


if __name__ == "__main__":
    a = sys.argv[1:]
    n, out = (int(a[0]), Path(a[1])) if a and a[0].isdigit() else (320, ROOT / "web/assets/causo")
    for name in (a[2:] if a and a[0].isdigit() else a) or SETS: paint(name, n, out)
    if out == ROOT / "web/assets/causo": files()
