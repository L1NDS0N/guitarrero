"""Bichos do dia a dia do sertão, nas mesmas tintas das lendas. Cada função devolve um quadro.

Folha de conferência: python3 tools/animals.py folha.png
"""
import math
import random
import sys

import generate_assets as g
from generate_assets import SS, Sculpt, foot, knee, mix, noise

TAU = 2 * math.pi


def fur(p, seed, bump=1.6, ang=.25):
    return dict(grain=p.grain(seed, ang, 1.6, 7), bump=bump)


def skin(p, seed):
    return dict(grain=noise(p.h * SS, p.w * SS, [(20, 24), (60, 70)], seed), bump=1.2, gloss=.15)


def legs(p, spec, t, floor, reach, lift, duty, l1, l2, w, col, hoof, kw):
    """Patas de um lado: spec = [(x, y do quadril, fase, para que lado o joelho dobra)]."""
    for hx, hy, ph, sd in spec:
        dx, up = foot(t, ph, reach, lift, duty) if reach else (0, 0)
        c = (hx + dx, floor - up)
        k = knee((hx, hy), c, l1, l2, sd)
        p.limb([(hx, hy), k, c], w, w * .5, col)
        p.flush(2.4, **kw)
        if hoof:
            p.poly([(c[0] - w * .32, c[1] - 1), (c[0] + w * .32, c[1] - 1), (c[0] + w * .42, c[1] + 3), (c[0] - w * .34, c[1] + 3)], hoof)
            p.flush(1.2, gloss=.4)


def eye(p, x, y, r=1.5, iris=(24, 14, 10), ring=None):
    if ring:
        p.ell(x, y, r * 1.5, r * 1.5, ring)
    p.ell(x, y, r, r, iris)
    p.flush(.8, lit=False, contact=0)
    p.ell(x + r * .3, y - r * .4, r * .35, r * .35, (255, 240, 210))
    p.flush(.5, lit=False, contact=0)


# ------------------------------------------------------------ jumento
GREY, DARK, PALE = (134, 122, 114), (92, 82, 78), (222, 210, 192)


def donkey_head(p, x, y, a, chew=0.):
    """Cabeça comprida; a = ângulo do focinho (0 = para a frente, 90 = no chão)."""
    c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
    q = lambda u, v: (x + u * c - v * s, y + u * s + v * c)
    kw = fur(p, 7, 1.2, math.radians(a))
    p.limb([q(-1, -3), q(-9, -13), q(-14, -20)], 6, 3, DARK)
    p.flush(1.8, **kw)
    p.blob([q(-5, -5), q(5, -7), q(17, -4), q(24, -1), q(25, 4 + chew), q(17, 6 + chew), q(5, 7), q(-5, 6)], GREY)
    p.flush(3.6, **kw)
    p.blob([q(16, -3.6), q(24, -1.4), q(25.4, 3 + chew), q(18, 5.8 + chew), q(15, 2)], PALE)
    p.flush(2, **kw)
    p.ell(*q(23, .4), 1, .8, (50, 34, 32))
    p.limb([q(18, 3.6 + chew * .4), q(24.4, 3 + chew * .4)], .9, .7, (60, 40, 36), False)
    p.flush(.6, lit=False, contact=0)
    p.limb([q(1, -4), q(-4, -13), q(-6, -23)], 6.6, 3, GREY)
    p.flush(1.8, **kw)
    p.limb([q(.8, -7), q(-3, -14), q(-5, -20)], 2.6, 1.2, (196, 160, 146))
    p.flush(1)
    p.ell(*q(7, -2.2), 2.4, 2.1, PALE)
    p.flush(.8, contact=.1)
    eye(p, *q(7.4, -2), 1.4)


def donkey(kind, t):
    p = Sculpt(108, 84)
    kw = fur(p, 5)
    if kind == "deita":                                           # patas dobradas, orelha em pé
        p.limb([(30, 70), (44, 79), (30, 81)], 11, 5, DARK); p.limb([(66, 72), (82, 80), (70, 82)], 9, 5, DARK)
        p.flush(3, **kw)
        p.blob([(12, 66), (20, 54), (42, 50), (64, 52), (76, 60), (76, 76), (58, 82), (28, 82), (14, 78)], GREY)
        p.flush(8, **kw)
        p.blob([(24, 76), (46, 74), (66, 76), (54, 82), (30, 82)], PALE)
        p.flush(3, **kw)
        p.limb([(14, 64), (6, 72), (10, 80)], 4, 2.4, DARK); p.ell(11, 80, 3, 3.6, (44, 36, 34))
        p.flush(1.6, **kw)
        n, a = (80, 38 + 1.2 * math.sin(t * TAU)), 14
        p.limb([(68, 62), (75, 50), n], 19, 11, GREY)
    else:
        walk = kind == "anda"
        b = 1.2 * math.cos(t * 2 * TAU) if walk else 0
        spec = [(28, 46, .5, -1), (68, 46, .25, 1)], [(23, 46, 0, -1), (63, 46, .75, 1)]
        legs(p, spec[0], t, 79, 11 * walk, 5, .62, 17, 18, 11, DARK, (50, 42, 40), kw)
        p.limb([(13, 34 + b), (7, 46), (9 + 3 * math.sin(t * TAU), 58)], 4, 2.4, DARK); p.ell(9 + 3 * math.sin(t * TAU), 60, 3, 4.6, (44, 36, 34))
        p.flush(1.6, **kw)
        p.blob([(11, 38 + b), (18, 27 + b), (40, 29 + b), (62, 26 + b), (75, 34 + b), (74, 48 + b), (58, 55 + b), (34, 57 + b), (16, 50 + b)], GREY)
        p.flush(8, **kw)
        p.blob([(24, 53 + b), (44, 51 + b), (62, 52 + b), (46, 57.4 + b), (32, 57 + b)], PALE)
        p.flush(2.4, **kw)
        if kind == "come":
            n, a = (88, 55 + 1.4 * math.sin(t * TAU)), 62
            mid = (82, 46)
        else:
            n, a = (84 + 1.4 * math.cos(t * 2 * TAU), 27 + b + 2.2 * math.sin(t * 2 * TAU)), 28 + 4 * math.sin(t * 2 * TAU + .6)
            mid = (78, 30 + b)
        p.limb([(66, 38 + b), mid, n], 21, 11, GREY)
        p.flush(4.6, **kw)
        legs(p, spec[1], t, 80, 11 * walk, 5, .62, 17, 18, 12, GREY, (50, 42, 40), kw)
    p.flush(4.6, **kw)
    q0 = (66, 52) if kind == "deita" else (63, 27)
    p.limb([q0, ((q0[0] + n[0]) / 2 - 3, (q0[1] + n[1]) / 2 - 6), (n[0] - 6, n[1] - 5)], 4, 3, (54, 44, 42))   # crina
    p.flush(1.4, **kw)
    if kind != "deita":
        p.limb([(56, 28), (54, 38), (53, 46)], 2.6, 1.2, (70, 58, 54))      # a cruz que todo jumento carrega
        p.flush(.9, contact=.1)
    donkey_head(p, n[0], n[1], a, 1.6 * (kind == "come") * (math.sin(t * 2 * TAU) > 0))
    return p.done()


# ------------------------------------------------------------ bode, cachorro, tatu, preá
def goat(kind, t):
    p = Sculpt(76, 68)
    kw = fur(p, 11)
    coat, dark, white = (176, 126, 84), (92, 60, 42), (236, 224, 202)
    walk = kind == "anda"
    b = 1.3 * math.cos(t * 2 * TAU) if walk else 0
    nod = 1.8 * math.sin(t * 2 * TAU) if walk else 0              # a cabeça vai e vem com o passo
    spec = [(20, 42, .5, -1), (46, 42, .25, 1)], [(16, 42, 0, -1), (42, 42, .75, 1)]
    legs(p, spec[0], t, 63, 8 * walk, 4, .6, 11, 13, 7, dark, (40, 32, 30), kw)
    p.poly([(9, 31 + b), (4, 21 + b), (12, 26 + b)], white)
    p.flush(1.4, **kw)
    p.blob([(8, 32 + b), (16, 25 + b), (34, 26 + b), (49, 24 + b), (53, 34 + b), (46, 46 + b), (26, 48 + b), (11, 43 + b)], coat)
    p.flush(6, **kw)
    p.blob([(22, 27 + b), (34, 26 + b), (37, 40 + b), (30, 47 + b), (22, 45 + b)], white)
    p.flush(3, contact=.08, **kw)
    legs(p, spec[1], t, 64, 8 * walk, 4, .6, 11, 13, 8, coat, (40, 32, 30), kw)
    up = kind == "puxa"                                           # pescoço esticado para o chapéu
    n = (62, 9 + 1.4 * math.sin(t * TAU)) if up else (58 + nod, 17 - b * .8)
    p.limb([(47, 34 + b), (54, 26 + b), n], 14, 9, coat)
    p.flush(3.4, **kw)
    x, y, k = n[0], n[1], -.45 if up else .32
    q = lambda u, v: (x + u - v * k, y + v + u * k)
    p.limb([q(-1, -4), q(-7, -10), q(-13, -9)], 4, 1.4, (96, 82, 66))      # chifre
    p.flush(1.2, gloss=.4)
    p.blob([q(-5, -4), q(3, -5), q(12, -1), q(13, 3), q(4, 5), q(-4, 5)], coat)
    p.flush(2.6, **kw)
    p.blob([q(3, -4), q(12, -1), q(12, 1), q(3, 0)], white)
    p.flush(1, contact=.05)
    p.limb([q(-3, 0), q(-8, 4), q(-10, 8)], 4, 2, dark)                    # orelha caída
    p.flush(1.2, **kw)
    p.poly([q(7, 4), q(11, 4), q(8, 13)], dark)                            # barbicha
    p.flush(1, **kw)
    eye(p, *q(3, -1), 1.3, (30, 20, 8), (226, 180, 70))
    if up:
        p.limb([q(12, 3), q(15, 3.4)], 1.4, 1, (120, 50, 50)); p.flush(.6)
    return p.done()


def dog(kind, t):
    """Vira-lata caramelo, deitado perto do fogo."""
    p = Sculpt(72, 40)
    kw = fur(p, 13, 1.4)
    c, d, w = (206, 140, 74), (150, 92, 48), (246, 214, 164)
    b = 1.1 * math.sin(t * TAU)                                   # respira
    wag = 5 * math.sin(t * 2 * TAU) if kind == "olha" else 0
    p.limb([(10, 30), (3, 27 - wag * .5), (4 + wag * .4, 17 - abs(wag) * .4)] if kind == "olha" else [(10, 32), (3, 34), (10, 37), (18, 37)], 5, 3, c)
    p.flush(1.6, **kw)
    p.blob([(7, 30), (14, 19 - b), (32, 17 - b), (46, 20 - b * .6), (50, 32), (44, 37), (14, 37.4)], c)
    p.flush(5.5, **kw)
    p.blob([(9, 32), (13, 24), (23, 24), (28, 33), (24, 37.4), (12, 37.4)], d)
    p.flush(3, contact=.2, **kw)
    p.limb([(20, 35), (32, 37)], 5, 4.4, c); p.limb([(44, 33), (55, 36), (65, 37)], 6, 4.6, c)
    p.flush(1.8, **kw)
    p.ell(65, 37, 3, 2, w); p.flush(1)
    x, y, s = (53, 13, 0) if kind == "olha" else (55, 29 - b * .3, 1)
    if kind == "olha":
        p.limb([(44, 26), (48, 20), (51, 15)], 13, 10, c); p.flush(3, **kw)
        p.blob([(44, 23), (50, 20), (52, 28), (47, 33)], w); p.flush(2, contact=.1, **kw)
    p.blob([(x - 7, y - 4), (x, y - 7), (x + 7, y - 3), (x + 15, y + 1), (x + 15, y + 5), (x + 4, y + 7), (x - 6, y + 5)], c)
    p.flush(3, **kw)
    p.blob([(x + 6, y), (x + 15, y + 1), (x + 15, y + 5), (x + 5, y + 6.6)], w); p.flush(1.6, contact=.15, **kw)
    p.ell(x + 15, y + 1.4, 1.9, 1.5, (24, 18, 18)); p.flush(.8, gloss=.9)
    p.limb([(x + 7, y + 4.6), (x + 14, y + 4.4)], .9, .6, (90, 50, 36), False); p.flush(.5, lit=False, contact=0)
    p.blob([(x - 6, y - 6), (x - 1, y - 6), (x - 2, y + 3), (x - 7, y + 5), (x - 9, y)], d); p.flush(1.8, **kw)
    if s:
        p.limb([(x + 2.4, y - .6), (x + 5.6, y)], 1, .7, (60, 34, 24)); p.flush(.5, lit=False, contact=0)   # dormindo
    else:
        eye(p, x + 4, y - 1.6, 1.4)
    return p.done()


def armadillo(kind, t):
    p = Sculpt(60, 34)
    c, d = (178, 144, 106), (116, 88, 66)
    kw = skin(p, 3)
    dig = kind == "cava"
    a = math.sin(t * TAU)
    tilt = 5 if dig else 0
    p.limb([(10, 24 - tilt), (4, 27 - tilt), (0, 29)], 4, 1.4, d); p.flush(1.2, **kw)
    legs(p, [(18, 24, .5, -1), (38, 24, 0, 1)], t, 31, 0 if dig else 5, 3, .55, 4, 5, 5, d, None, kw)
    if not dig:
        tilt = 1.2 * math.sin(t * 2 * TAU)                        # gingado
    p.blob([(8, 26 - tilt), (11, 14 - tilt), (24, 7 - tilt * .5), (38, 10 + tilt * .4), (45, 20 + tilt), (42, 28), (12, 29)], c)
    p.flush(5, **(kw | {"gloss": .3}))
    for i in range(9):                                            # cintas da carapaça
        x = 15 + i * 3
        p.limb([(x + 2, 8.6 + abs(i - 4) * .7 - tilt * (1 - i / 8)), (x - .6, 18), (x, 28)], 1, 1, d)
    p.flush(.8, contact=.3)
    legs(p, [(15, 25, 0, -1), (36, 25, .5, 1)], t, 32, 0 if dig else 5, 3, .55, 4, 5, 5, c, None, kw)
    hy = 27 if dig else 21 + 1.4 * math.sin(t * 2 * TAU + 1)
    p.blob([(40, hy - 6), (47, hy - 5), (57, hy + 3), (56, hy + 5), (46, hy + 5), (40, hy + 3)], d); p.flush(2, **kw)
    p.poly([(41, hy - 4), (41, hy - 11), (45, hy - 5)], c); p.flush(1, **kw)
    eye(p, 48, hy - 1, 1)
    if dig:
        r = random.Random(int(t * 8))
        for _ in range(12):                                       # a terra voa para trás, por cima do lombo
            k = r.random()
            p.ell(40 - k * 34, 27 - 25 * math.sin(k * 2.6 + .3) + r.uniform(-2, 2), r.uniform(.7, 1.6), r.uniform(.6, 1.3), mix((120, 74, 44), (84, 52, 34), r.random()))
        p.limb([(44, 26), (47 + 4 * a, 31)], 4, 3, c)
        p.flush(1)
    return p.done()


def cavy(t):
    p = Sculpt(40, 24)
    kw = fur(p, 17, 1.6)
    b = 1.6 * math.sin(t * TAU)
    legs(p, [(12, 16, .5, -1), (27, 16, 0, 1)], t, 22, 6, 3, .4, 3.4, 3.8, 3.4, (92, 70, 52), None, kw)
    p.blob([(3, 17), (6, 8 - b), (17, 4 - b), (28, 7), (37, 12 + b * .4), (38, 15), (30, 19), (9, 20)], (150, 120, 88))
    p.flush(4, **kw)
    p.blob([(8, 18), (20, 16), (32, 17), (24, 20), (12, 20.4)], (206, 184, 150)); p.flush(1.6, contact=.1)
    p.ell(27, 7.4, 2.4, 2.2, (110, 82, 62)); p.flush(.9, **kw)
    eye(p, 32, 11 + b * .3, 1.2)
    p.ell(37.6, 13.4 + b * .4, .9, .8, (50, 30, 28)); p.flush(.5, lit=False, contact=0)
    return p.done()


# ------------------------------------------------------------ aves
def wing(p, x, y, t, side, arm, hand, chord, cols, kw, brake=False):
    """Asa articulada, em três dimensões: braço e mão. Na descida abre inteira; na subida a mão atrasa e dobra para trás.

    side: 1 a de cá, -1 a de lá. cols: mão, braço, penas de cima."""
    a = t * TAU
    if brake:                                                     # freando: asas altas e abertas, contra o vento
        e1, e2, fold = .75 + .25 * math.sin(a), 1.0 + .3 * math.sin(a), 0
    else:
        e1, fold = .06 + .8 * math.sin(a), max(0, math.cos(a))
        e2 = e1 + .75 * math.sin(a - 1.25) - .2 * fold
    q = lambda v: (x + v[0] + .06 * v[2], y - v[1] + side * v[2] * .42)
    E = (arm * .16, arm * math.sin(e1), arm * math.cos(e1))
    ln = hand * (1 - .22 * fold)
    H = (-.25 - .8 * fold, math.sin(e2), math.cos(e2))
    W = tuple(E[k] + ln * H[k] for k in range(3))
    dark = .74 if side < 0 else 1
    tone = lambda c: tuple(int(v * dark) for v in c)
    line = lambda a_, b_, u: tuple(a_[k] + (b_[k] - a_[k]) * u for k in range(3))
    for i in range(5):                                            # penas do braço
        b = line((0, 0, 0), E, i / 4)
        p.limb([q(b), q((b[0] - chord, b[1] - chord * .12, b[2]))], chord * .42, chord * .32, tone(cols[1]))
        p.flush(1.2, **kw)
    for i in range(7):                                            # penas da mão, em leque até a ponta
        u = i / 6
        b = line(E, W, .15 + .75 * u)
        d = [(-1 * (1 - u) + H[0] * u * .7), (-.1 * (1 - u) + H[1] * u), H[2] * u]
        n = math.sqrt(sum(v * v for v in d)) or 1
        ln2 = chord * (1.02 + .1 * math.sin(u * 3)) if u < .95 else chord * .5
        p.limb([q(b), q(tuple(b[k] + d[k] / n * ln2 for k in range(3)))], chord * .42, chord * .24, tone(mix(cols[1], cols[0], .35 + .65 * u)))
        p.flush(1.2, **kw)
    p.limb([q((-chord * .16, 0, 0)), q((E[0] - chord * .16, E[1], E[2])), q((W[0] * .94 - chord * .06, W[1] * .97, W[2] * .97))], chord * .5, chord * .2, tone(cols[2]))
    p.flush(2, **kw)


def lift(t):
    """O corpo sobe quando a asa desce."""
    return 1.6 * math.sin(t * TAU + .5)


def parrot(kind, t):
    """Papagaio; menor e mais claro, é o periquito (src/pets.c)."""
    p = Sculpt(60, 60)
    g, dk = (52, 164, 62), (26, 104, 56)
    top, blue = (246, 206, 56), (56, 120, 214)
    kw = dict(grain=p.grain(19, 1.2, 1.3, 4), bump=1.2, gloss=.2)
    cols = (blue, (190, 40, 34), dk)
    if kind == "voa":
        y = lift(t)
        wing(p, 32, 27 + y, t, -1, 8, 11, 11, cols, kw)
        p.limb([(26, 30 + y), (15, 32 + y * .6), (3, 32 - y * .5)], 7, 2.2, dk); p.flush(1.6, **kw)
        p.blob([(20, 28 + y), (30, 24 + y), (40, 24 + y), (42, 29 + y), (33, 34 + y), (23, 33 + y)], g); p.flush(3, **kw)
        hx, hy = 43, 24 + y * .6
        front = lambda: wing(p, 33, 28 + y, t, 1, 8, 11, 11, cols, kw)
    elif kind == "freia":                                         # corpo em pé, pés para a frente
        wing(p, 28, 27, t, -1, 8, 11, 11, cols, kw, True)
        p.limb([(25, 38), (17, 45), (11, 52)], 8, 5, dk); p.flush(1.6, **kw)
        p.limb([(31, 40), (37, 44)], 1.8, 1.8, (90, 84, 84)); p.limb([(28, 41), (33, 46)], 1.8, 1.8, (90, 84, 84)); p.flush(.7)
        p.blob([(24, 27), (31, 21), (37, 25), (35, 36), (27, 42), (22, 37)], g); p.flush(3.2, **kw)
        hx, hy = 36, 20
        front = lambda: wing(p, 28, 29, t, 1, 8, 11, 11, cols, kw, True)
    else:
        b = 1.2 * math.sin(t * TAU)
        p.limb([(26, 46), (23, 54), (21, 59)], 6, 3, dk); p.flush(1.6, **kw)
        p.blob([(25, 34 + b), (32, 30 + b), (38, 35 + b), (37, 47), (30, 52), (24, 46)], g); p.flush(3.4, **kw)
        p.blob([(23, 36 + b), (30, 35 + b), (31, 46), (25, 54), (22, 46)], dk); p.flush(1.8, **kw)
        p.limb([(24, 45), (24, 53)], 3, 2, blue); p.flush(1, **kw)
        p.limb([(32, 51), (32, 54)], 1.8, 1.8, (90, 84, 84)); p.limb([(35, 50), (36, 54)], 1.8, 1.8, (90, 84, 84)); p.flush(.7)
        hx, hy, front = 35, 28 + b, None
    p.ell(hx, hy, 6.4, 6.6, g); p.flush(2.6, **kw)
    p.blob([(hx - 3, hy - 5.6), (hx + 2, hy - 6.6), (hx + 6, hy - 2), (hx + 3, hy + 3), (hx - 1, hy)], top); p.flush(1.6, contact=.1, **kw)
    p.blob([(hx + 3.6, hy - 2.6), (hx + 9, hy - .6), (hx + 8.6, hy + 4.4), (hx + 6.4, hy + 2), (hx + 3.4, hy + 2.4)], (64, 58, 60)); p.flush(1.2, gloss=.6)
    eye(p, hx + 1.4, hy - 1, 1.2, ring=(240, 232, 214))
    if front:
        front()
    return p.done()


def dove(kind, t):
    p = Sculpt(50, 44)
    c, d, w = (172, 142, 122), (116, 94, 86), (224, 196, 180)
    kw = dict(grain=p.grain(23, .3, 1.2, 4), bump=1)
    cols, front = (d, c, c), None
    if kind == "voa":
        y = lift(t) * .8
        wing(p, 28, 20 + y, t, -1, 6, 9, 8.6, cols, kw)
        p.limb([(21, 23 + y), (13, 24 + y), (5, 24 - y * .4)], 5, 3.4, d); p.flush(1.2, **kw)
        p.blob([(16, 22 + y), (25, 18 + y), (34, 19 + y), (35, 23 + y), (27, 26 + y), (19, 25 + y)], c); p.flush(2.4, **kw)
        hx, hy = 36, 18 + y * .7
        front = lambda: wing(p, 28, 21 + y, t, 1, 6, 9, 8.6, cols, kw)
    elif kind == "freia":
        wing(p, 25, 21, t, -1, 6, 9, 8.6, cols, kw, True)
        p.limb([(21, 28), (15, 33), (10, 38)], 6, 6, d); p.flush(1.2, **kw)
        p.limb([(26, 29), (30, 34)], 1.2, 1.2, (190, 80, 70)); p.limb([(24, 30), (27, 36)], 1.2, 1.2, (190, 80, 70)); p.flush(.6)
        p.blob([(20, 24), (26, 16), (32, 18), (31, 26), (24, 32), (19, 30)], c); p.flush(2.6, **kw)
        hx, hy = 31, 14
        front = lambda: wing(p, 25, 22, t, 1, 6, 9, 8.6, cols, kw, True)
    else:
        peck = t >= .5                                            # um quadro de cabeça em pé, outro bicando
        p.limb([(24, 36), (24, 42)], 1.2, 1.2, (190, 80, 70)); p.limb([(27, 36), (28, 42)], 1.2, 1.2, (190, 80, 70)); p.flush(.6)
        p.limb([(19, 31), (12, 33), (8, 34)], 5, 2.6, d); p.flush(1.2, **kw)
        p.blob([(14, 31), (22, 25), (32, 27), (34, 33), (26, 38), (17, 36)], c); p.flush(2.8, **kw)
        p.blob([(13, 32), (21, 27), (27, 30), (21, 35), (15, 34)], d); p.flush(1.4, **kw)
        hx, hy = (37, 37) if peck else (35, 23)
        p.limb([(31, 29), (hx - 1, hy)], 7, 5, w); p.flush(1.8, **kw)
    p.ell(hx, hy, 3.7, 3.6, c if front else w); p.flush(1.6, **kw)
    down = not front and t >= .5
    p.poly([(hx + 3, hy - 1), (hx + (4 if down else 7.4), hy + (6.6 if down else .8)), (hx + (0 if down else 3), hy + (3 if down else 1.6))], (60, 48, 48)); p.flush(.6)
    eye(p, hx + 1, hy - .7, .9)
    p.ell(hx - 3.4, hy + 2.6, 1.4, .7, (40, 34, 40)); p.flush(.5, contact=0)
    if front:
        front()
    return p.done()


def owl(kind, t):
    """Rasga-mortalha: coruja branca. Voa de lado, com a cara virada para o quintal; freia, pousa e encara."""
    p = Sculpt(84, 80)
    kw = dict(grain=p.grain(29, 1.2, 1.4, 5), bump=1.2)
    cream, tan, brown = (246, 238, 220), (206, 160, 100), (150, 108, 66)
    cols, front = (tan, mix(cream, tan, .45), mix(tan, brown, .35)), None

    def face(x, y, turn):                                         # turn: 0 de perfil, 1 de frente
        p.ell(x, y, 9.4, 9, tan); p.flush(2.8, **kw)
        o = 3.4 * (1 - turn)
        p.blob([(x - 7.6 + o * 1.4, y - 2), (x - 3 + o, y - 6), (x + o, y - 3.4), (x + 3 + o * .8, y - 6), (x + 7.6 + o * .3, y - 2), (x + 6 + o * .4, y + 4), (x + o, y + 8), (x - 6 + o * 1.4, y + 4)], (255, 250, 238)); p.flush(1.8, contact=.4, **kw)
        eye(p, x - 3.6 + o * 1.2, y, 1.9 - .5 * (1 - turn), (16, 10, 12)); eye(p, x + 3.6 + o * .7, y, 1.9, (16, 10, 12))
        p.poly([(x - 1.2 + o, y + 1.6), (x + 1.2 + o, y + 1.6), (x + o * 1.2, y + 5.6)], (226, 178, 130)); p.flush(.8)

    if kind in ("voa", "plana"):
        y = 4 + (lift(t) * 1.3 if kind == "voa" else 0)
        t = t if kind == "voa" else .03
        wing(p, 46, 34 + y, t, -1, 12, 17, 15, cols, kw)
        p.poly([(24, 34 + y), (24, 41 + y), (8, 43 - y * .5), (7, 36 - y * .5)], tan); p.flush(1.8, **kw)
        p.limb([(28, 42 + y), (18, 44 + y)], 3.4, 2.4, cream); p.flush(1.2, **kw)           # pés recolhidos
        p.blob([(20, 36 + y), (34, 29 + y), (52, 29 + y), (56, 37 + y), (46, 44 + y), (28, 44 + y)], cream); p.flush(4.4, **kw)
        p.blob([(21, 35 + y), (34, 28.6 + y), (51, 29 + y), (48, 34 + y), (30, 37 + y)], tan); p.flush(2, contact=.1, **kw)
        face(59, 32 + y * .6, .35)
        front = lambda: wing(p, 46, 35 + y, t, 1, 12, 17, 15, cols, kw)
    elif kind == "freia":
        wing(p, 38, 41, t, -1, 12, 17, 15, cols, kw, True)
        p.poly([(28, 52), (36, 56), (24, 70), (14, 64)], tan); p.flush(1.8, **kw)
        for x in (40, 45):
            p.limb([(x - 3, 53), (x + 5, 60)], 3.6, 2.4, cream); p.limb([(x + 5, 60), (x + 8, 62)], 1.6, .8, (120, 100, 90)); p.flush(1.2, **kw)
        p.blob([(31, 38), (40, 29), (50, 32), (50, 46), (41, 57), (30, 53)], cream); p.flush(4.4, **kw)
        face(47, 27, .5)
        front = lambda: wing(p, 37, 43, t, 1, 12, 17, 15, cols, kw, True)
    else:                                                         # pousada; "olha" encara, "agacha" toma impulso
        low = 5 if kind == "agacha" else 0
        p.poly([(36, 60), (48, 60), (46, 75), (38, 75)], tan); p.flush(1.6, **kw)
        for x in (39, 45):
            p.limb([(x, 64), (x, 70)], 4, 2.6, cream); p.limb([(x - 2, 70.6), (x + 2.6, 70.6)], 1.8, 1.4, (120, 100, 90)); p.flush(1, **kw)
        p.blob([(31, 40 + low), (42, 33 + low), (53, 40 + low), (52, 56), (42, 67), (32, 56)], cream); p.flush(4.6, **kw)
        for k in (-1, 1):                                         # asas fechadas, abraçando o corpo
            o = 3 if low else 0
            p.blob([(42 + k * 7, 38 + low), (42 + k * (12.5 + o), 42 + low), (42 + k * (12 + o), 56), (42 + k * 6, 69 - o), (42 + k * 6.6, 54)], mix(tan, brown, .25)); p.flush(2.2, **kw)
        r = random.Random(4)
        for _ in range(16):
            p.ell(42 + r.uniform(-5, 5), r.uniform(47, 60), .7, .7, brown)
        p.flush(.5, contact=.1)
        face(42 + (3 if kind == "pousa" else 0), 29 + low, 1 if kind != "pousa" else .2)
    if front:
        front()
    return p.done()


def guinea(kind, t):
    """Galinha-de-angola: pintadinha, e o grito é "tô fraco"."""
    p = Sculpt(46, 44)
    kw = skin(p, 5)
    c = (74, 74, 90)
    yell = kind == "grita"
    b = .8 * math.cos(t * 2 * TAU)
    for ph, col in ((.5, (150, 100, 60)), (0, (196, 136, 80))):
        dx, up = foot(t, ph, 5 if not yell else 0, 4, .6)
        if yell:
            dx = 4 * (ph - .25) * 2
        p.limb([(20, 30), (21 + dx * .4, 34), (21 + dx, 41 - up)], 2.4, 1.6, col); p.limb([(19 + dx, 42 - up), (25 + dx, 42 - up)], 1.6, 1.2, col); p.flush(.8)
    p.blob([(2, 27 + b), (6, 17 + b), (17, 11 + b), (29, 15 + b), (34, 23 + b), (28, 33 + b), (14, 35 + b), (6, 32 + b)], c); p.flush(5, **kw)
    r = random.Random(9)
    for _ in range(150):
        x, y = r.uniform(5, 32), r.uniform(13, 34)
        if ((x - 18) / 14) ** 2 + ((y - 23) / 10.4) ** 2 < 1:
            p.ell(x, y + b, .75, .7, (240, 238, 232))
    p.flush(.5, contact=.1)
    n = (34, 7 + 1.5 * math.sin(t * TAU)) if yell else (34 + 3 * math.sin(t * 2 * TAU), 11 - b)
    p.limb([(28, 18 + b), (32, 13 + b), n], 8, 4.4, (96, 98, 126)); p.flush(1.8, **kw)
    p.ell(n[0] + 1, n[1], 4, 3.8, (206, 222, 232)); p.flush(1.6)
    p.poly([(n[0] - 2, n[1] - 3), (n[0], n[1] - 8), (n[0] + 3, n[1] - 3)], (190, 110, 60)); p.flush(.9)
    o = 2.4 if yell else 0
    p.poly([(n[0] + 4, n[1] - 1.6 - o * .4), (n[0] + 9.6, n[1] - o), (n[0] + 4, n[1] + .8)], (226, 170, 80)); p.poly([(n[0] + 4, n[1] + .2), (n[0] + 8.4, n[1] + 1.6 + o), (n[0] + 3, n[1] + 2.2)], (200, 140, 60)); p.flush(.7)
    p.ell(n[0] + 3, n[1] + 4.4, 1.5, 2.1, (214, 40, 40)); p.flush(.8, gloss=.4)
    eye(p, n[0] + 1.6, n[1] - .6, 1)
    return p.done()


# ------------------------------------------------------------ rastejantes e os miúdos
def snake(kind, t):
    """Rente ao chão, em ondas que correm para trás enquanto ela vai."""
    p = Sculpt(92, 22)
    pts = [(x, 13 + (4.6 - x * .012) * math.sin(x * .17 + t * TAU)) for x in range(4, 82, 2)]
    base, side = ((206, 34, 26), None) if kind == "coral" else ((118, 132, 82), (196, 190, 130))
    p.limb(pts, 1.6, 6.6, base, False)
    if kind == "coral":
        for i in range(2, len(pts) - 2, 6):                       # preto, branco, preto: a verdadeira
            for j, c in ((0, (18, 14, 16)), (1, (244, 236, 214)), (2, (18, 14, 16))):
                if i + j < len(pts):
                    x, y = pts[i + j]
                    p.ell(x, y, 1.1, 1 + 2.5 * (i + j) / len(pts), c)
    p.flush(2, **(skin(p, 7) | {"gloss": .7}))
    if side:
        p.limb([(x, y + .9) for x, y in pts], .6, 1.6, side, False); p.flush(.8, contact=.1)
    x, y = pts[-1]
    p.blob([(x - 2, y - 3), (x + 5, y - 2.6), (x + 9, y), (x + 5, y + 2.8), (x - 2, y + 3)], (22, 16, 18) if kind == "coral" else base); p.flush(1.8, gloss=.6)
    eye(p, x + 4.6, y - 1, .9, ring=(236, 200, 90) if side else None)
    if (t * 4) % 2 < 1:
        p.limb([(x + 8, y + .4), (x + 12, y + 1)], .7, .5, (220, 60, 70), False); p.flush(.4, lit=False, contact=0)
    return p.done()


def lizard(kind, t):
    """Calango: balança a cabeça como quem diz que sim."""
    p = Sculpt(56, 24)
    c, d = (112, 154, 76), (78, 98, 60)
    kw = skin(p, 11)
    run = kind == "corre"
    w = math.sin(t * TAU)
    up = 0 if run else 5 * max(0, w)
    p.limb([(26, 16), (12, 18 + 2 * w * run), (0, 20 - 2 * w * run)], 6, 1.2, d); p.flush(1.4, **kw)
    for hx, s in ((26, 1), (39, -1)):
        k = s * w * 4 * run
        p.limb([(hx, 16), (hx - 3 + k, 18), (hx - 1 + k * 1.4, 22)], 3, 1.8, d)
    p.flush(1, **kw)
    p.blob([(22, 17), (27, 12), (38, 12 - up * .6), (42, 15 - up * .6), (38, 20), (26, 20)], c); p.flush(2.6, **kw)
    for i in range(6):
        p.ell(26 + i * 2.6, 14 - up * .1 * i, .8, .8, (230, 224, 130))
    p.flush(.5, contact=.1)
    y = 13 - up
    p.blob([(39, y - 2), (45, y - 3.6), (53, y), (52, y + 2.4), (44, y + 4), (39, y + 4)], c); p.flush(1.8, **kw)
    p.blob([(40, y + 3), (46, y + 3), (43, y + 6 + (up > 1))], (236, 160, 60)); p.flush(.9)
    eye(p, 46.6, y - .8, 1.1, ring=(240, 200, 90))
    return p.done()


def toad(kind, t):
    p = Sculpt(40, 34)
    c, d, w = (138, 112, 70), (98, 78, 50), (220, 200, 150)
    kw = skin(p, 13)
    hop = kind == "pula"
    if hop:
        p.limb([(12, 18), (5, 25), (1, 32)], 6, 3, d); p.limb([(28, 18), (34, 24), (36, 27)], 4, 2.4, d)
    else:
        p.blob([(4, 26), (9, 19), (16, 24), (14, 32), (4, 32)], d); p.limb([(28, 24), (30, 32), (34, 32.6)], 4, 2.4, d)
    p.flush(2, **kw)
    y = -4 if hop else 0
    p.blob([(6, 26 + y), (11, 14 + y), (22, 9 + y), (32, 11 + y), (37, 18 + y), (32, 27 + y), (18, 31 + y)], c); p.flush(4.4, **kw)
    r = random.Random(3)
    for _ in range(26):
        x, q = r.uniform(10, 28), r.uniform(13, 24)
        p.ell(x, q + y, r.uniform(.6, 1.4), r.uniform(.6, 1.2), mix(d, (170, 140, 90), r.random()))
    p.flush(.8, contact=.3, gloss=.4)
    g = 0 if hop else 3.4 * max(0, math.sin(t * TAU))
    p.blob([(22, 23 + y), (32, 20 + y), (37 + g * .5, 23 + y), (33, 29 + y + g), (24, 29 + y + g * .7)], w); p.flush(2.2, **kw)
    p.limb([(26, 20.4 + y), (32, 20 + y), (37, 18 + y)], 1, .8, (70, 44, 30)); p.flush(.5, lit=False, contact=0)
    p.ell(29, 10.4 + y, 3.6, 3.2, c); p.flush(1.4, **kw)
    eye(p, 30, 10.4 + y, 2, (20, 14, 8), (224, 170, 50))
    return p.done()


def marmoset(t):
    """Soim: tufos brancos na orelha e rabo anelado, agachado no galho."""
    p = Sculpt(44, 60)
    kw = fur(p, 31, 1.8, 1.2)
    c, d, w = (150, 132, 112), (84, 70, 62), (246, 240, 228)
    s = math.sin(t * TAU)
    tail = [(14, 34), (7, 42), (9 + 2 * s, 51), (15 + 4 * s, 58)]
    p.limb(tail, 5, 4, d); p.flush(1.6, **kw)
    for i in range(5):
        x, y = tail[1][0] + (tail[3][0] - tail[1][0]) * (i / 4) ** 1.4, 41 + i * 4
        p.ell(x + .4, y, 2.4, .9, (206, 196, 178))
    p.flush(.7, contact=.1)
    p.blob([(11, 24), (20, 18), (29, 22), (30, 34), (22, 40), (12, 37)], c); p.flush(4, **kw)
    p.limb([(16, 33), (22, 37), (27, 38)], 6, 3, c); p.limb([(26, 25), (32, 30), (30, 36)], 4.4, 2.6, d); p.flush(1.6, **kw)
    x, y = 26 + 1.4 * s, 13
    for q in (-1, 1):
        for i in range(5):
            p.limb([(x + q * 6, y - 1), (x + q * 11 + q * i * .4, y - 6 + i * 2.6)], 2.4, .8, w)
    p.flush(1.2, **kw)
    p.ell(x, y, 7, 6.8, d); p.flush(2.4, **kw)
    p.ell(x + 1, y - 3.6, 2.6, 1.6, w); p.flush(.8, contact=.05)
    p.blob([(x - 3.6, y), (x + 1, y - 2), (x + 5.4, y), (x + 3, y + 5), (x - 1, y + 5)], (214, 176, 144)); p.flush(1.4, contact=.2)
    eye(p, x - 1, y + .4, 1.3); eye(p, x + 3.6, y + .4, 1.3)
    p.limb([(x, y + 3.6), (x + 3, y + 3.4)], .7, .6, (90, 40, 36)); p.flush(.4, lit=False, contact=0)
    return p.done()


# nome -> (tamanho no disco, [(função, argumentos, quadros por ciclo)]). No PS1 cada bicho é gravado do tamanho em que
# aparece na tela; na web, HI vezes maior que o desenho. No C, os quadros saem nesta ordem (src/pets.c).
HI = 3
BICHOS = {
    "JUMENTO": (.6, [(donkey, ("anda",), 6), (donkey, ("come",), 2), (donkey, ("deita",), 2)]),
    "BODE": (.58, [(goat, ("anda",), 6), (goat, ("puxa",), 2)]),
    "TATU": (.6, [(armadillo, ("anda",), 6), (armadillo, ("cava",), 2)]),
    "PREA": (.6, [(cavy, (), 6)]),
    "GUINE": (.56, [(guinea, ("anda",), 6), (guinea, ("grita",), 2)]),
    "CORAL": (.68, [(snake, ("coral",), 4)]),
    "CORRECAMPO": (.62, [(snake, ("campo",), 4)]),
    "CALANGO": (.75, [(lizard, ("corre",), 4), (lizard, ("diz",), 4)]),
    "SAPO": (.56, [(toad, ("pula",), 1), (toad, ("papo",), 2)]),
    "PAPAGAIO": (.6, [(parrot, ("voa",), 6), (parrot, ("freia",), 2), (parrot, ("pousa",), 2)]),
    "RIBACA": (.62, [(dove, ("voa",), 6), (dove, ("freia",), 2), (dove, ("cisca",), 2)]),
    "CORUJA": (.62, [(owl, ("voa",), 6), (owl, ("plana",), 1), (owl, ("freia",), 2), (owl, ("pousa",), 1), (owl, ("olha",), 1), (owl, ("agacha",), 1)]),
    "CACHORRO": (.6, [(dog, ("dorme",), 2), (dog, ("olha",), 4)]),
    "SAGUI": (.5, [(marmoset, (), 4)]),
}
reduce = g.finish


def draw(name, i, k):
    g.finish = lambda im, w, h: reduce(im, round(w * k), round(h * k))
    for f, a, n in BICHOS[name][1]:
        if i < n:
            t = (i + (.5 if n == 2 else 0)) / n                   # ciclo de duas poses: os extremos (1/4 e 3/4), senão saem iguais
            return f(a[0], t, *a[1:]) if a else f(t)
        i -= n
    raise IndexError(name)


def frames(name):
    return sum(n for _, _, n in BICHOS[name][1])


if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor

    from PIL import Image

    disc = "--disco" in sys.argv                                  # do tamanho que vai no PS1
    with ProcessPoolExecutor(3) as ex:
        rows = {n: [ex.submit(draw, n, i, BICHOS[n][0] if disc else HI) for i in range(frames(n))] for n in BICHOS}
        W = 500 if disc else 2000
        sheet, x, y, row = Image.new("RGBA", (W, 1700), (38, 34, 58, 255)), 8, 8, 0
        for l in rows.values():
            for f in l:
                im = f.result()
                if x + im.width > W - 8:
                    x, y, row = 8, y + row + 8, 0
                sheet.alpha_composite(im, (x, y))
                x, row = x + im.width + 8, max(row, im.height)
        sheet.crop((0, 0, W, min(1700, y + row + 8))).save(sys.argv[1])
