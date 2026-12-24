"""Formas para cena 3D por distância, em numpy, como as CGs da era PS1. Quem usa: troupe.py."""
import math

import numpy as np

V = lambda *a: np.array(a, float)


def length(p): return np.sqrt((p * p).sum(-1))


def capsule(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    pa, ba = p - a, b - a
    h = (pa @ ba / (ba @ ba)).clip(0, 1)
    return length(pa - h[:, None] * ba) - (ra + (rb - ra) * h)


def ellipsoid(p, c, r):
    q = p - c
    k0, k1 = length(q / r), length(q / (r * r))
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def box(p, c, b, r):
    q = abs(p - c) - b + r
    return length(q.clip(0)) + q.max(-1).clip(None, 0) - r


def smin(a, b, k):
    h = (.5 + .5 * (b - a) / k).clip(0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def rot(ax, deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return {"x": V([1, 0, 0], [0, c, -s], [0, s, c]), "y": V([c, 0, s], [0, 1, 0], [-s, 0, c]), "z": V([c, -s, 0], [s, c, 0], [0, 0, 1])}[ax]


def star(u, v, r):
    a = np.arctan2(u, v)
    k = np.abs(((a / (2 * math.pi) * 5) % 1) - .5) * 2
    return np.hypot(u, v) < r * (.42 + .58 * k ** 1.4)
