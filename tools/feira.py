#!/usr/bin/env python3
"""A Feira, o segundo cenário da web e do Android (issue 31): barracas, casario, gente e lampiões modelados aqui e pintados por tools/raio.c
na mesma câmera da cena (src/scene.c). À mão: python3 tools/feira.py; grava web/assets/feira.webp e shared/cena/feira_gen.h (depois, tools/build_cena.sh).

São três luzes em três folhas, que a cena soma: a do céu, a das lâmpadas e a do fogo (em branco: a cor quem dá é o jogo). A gente da feira vai em recortes, para se mexer.
Medidas do mundo: as da cena, com y para cima. Uma pessoa tem 430 de altura; a câmera fica em (0, 411, 0) e olha para z.
"""
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import motifs
import wood
from common import ROOT

R = np.random.default_rng(31)
WOOD, CLOTH, CLAY, PRINT, BULB, GROUND, SHINY, LEAF, RAW, FAR = range(10)
hexa = lambda s: tuple((int(s[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))
RED, YELLOW, BLUE, GREEN, WHITE, ORANGE, PINK, TEAL = map(hexa, ("b8241c", "e0a41c", "1f4f9c", "2c7a3c", "e6d9bd", "d4641a", "c23a6e", "1d7f80"))
STRAW, PINE, DARK, CLAYS, LEATHER = map(hexa, ("c79a4c", "8a5c34", "4a2d1b", "a8512c", "7a4522"))


class World:
    def __init__(self):
        self.v, self.t, self.mats, self.lamps, self.tex, self.n, self.tag = [], [], [], [], [], 0, 0
        self.stack = [np.eye(4)]
        self.known = {}

    # materiais e lugar
    def mat(self, kind, tex=0, spec=0., gloss=20., scale=1., thin=0., emit=(0, 0, 0)):
        k = (kind, tex, spec, gloss, scale, thin, *emit)
        if k not in self.known:
            self.known[k] = len(self.mats)
            self.mats.append(k)
        return self.known[k]

    def picture(self, im):
        self.tex.append(im.convert("RGB"))
        return len(self.tex) - 1

    def at(self, x=0, y=0, z=0, yaw=0, k=1, pitch=0, roll=0):
        w = self
        c, s = math.cos(yaw), math.sin(yaw)
        a, b = math.cos(pitch), math.sin(pitch)
        e, f = math.cos(roll), math.sin(roll)
        m = np.array([[c, 0, s, x], [0, 1, 0, y], [-s, 0, c, z], [0, 0, 0, 1.]]) @ np.array([[1, 0, 0, 0], [0, a, -b, 0], [0, b, a, 0], [0, 0, 0, 1.]]) @ np.array([[e, -f, 0, 0], [f, e, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1.]]) @ np.diag([k, k, k, 1.])

        class Here:
            def __enter__(_): w.stack.append(w.stack[-1] @ m)
            def __exit__(_, *a): w.stack.pop()
        return Here()

    def spot(self, x, y, z): return (self.stack[-1] @ np.array([x, y, z, 1.]))[:3]

    def put(self, p, n, uv, c, tri, mat):
        m = self.stack[-1]
        p, n = np.asarray(p, float), np.asarray(n, float)
        c = np.broadcast_to(np.asarray(c, float), p.shape)
        r = m[:3, :3]
        n = n @ np.linalg.inv(r)
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
        self.v.append(np.hstack([p @ r.T + m[:3, 3], n, c, np.asarray(uv, float)]).astype(np.float32))
        tri = np.asarray(tri, int) + self.n
        self.t.append(np.hstack([tri, np.full((len(tri), 1), mat), np.full((len(tri), 1), self.tag)]).astype(np.int32))
        self.n += len(p)

    # formas
    def box(self, x, y, z, hx, hy, hz, c, mat, bev=None, top=1.):
        """Caixa de quinas chanfradas; o veio corre no lado mais comprido."""
        h = np.array([hx, hy, hz], float)
        b = min(h) * .22 if bev is None else bev
        long = int(np.argmax(h))
        P, N, U, idx = [], [], [], {}
        for s in np.ndindex(2, 2, 2):
            s = np.array(s) * 2 - 1
            for ax in range(3):
                q = h - b
                q[ax] = h[ax]
                p = s * q
                n = np.zeros(3)
                n[ax] = s[ax]
                idx[(*s, ax)] = len(P)
                o = [a for a in range(3) if a != ax]
                u, v = (o[1], o[0]) if o[0] == long else (o[0], o[1])
                k = 1 if p[1] < 0 else top
                P.append(p * [k, 1, k] + [x, y, z]); N.append(n); U.append((p[u] + x + ax * 37, p[v] + y))
        T = []

        def quad(a, b_, c_, d): T.extend([(a, b_, c_), (a, c_, d)])
        for ax in range(3):
            o = [a for a in range(3) if a != ax]
            for s in (-1, 1):
                g = lambda i, j: idx[tuple(s if k == ax else (i if k == o[0] else j) for k in range(3)) + (ax,)]
                quad(g(-1, -1), g(1, -1), g(1, 1), g(-1, 1))
            for i in (-1, 1):                                    # as quinas ao longo de ax
                for j in (-1, 1):
                    g = lambda e, f: idx[tuple(e if k == ax else (i if k == o[0] else j) for k in range(3)) + (f,)]
                    quad(g(-1, o[0]), g(1, o[0]), g(1, o[1]), g(-1, o[1]))
        for s in np.ndindex(2, 2, 2):
            s = tuple(np.array(s) * 2 - 1)
            T.append(tuple(idx[(*s, a)] for a in range(3)))
        self.put(P, N, U, c, T, mat)

    def tube(self, pts, r, c, mat, seg=7):
        pts = np.asarray(pts, float)
        r = np.broadcast_to(np.asarray(r, float), len(pts))
        d = np.gradient(pts, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        a = np.linspace(0, 2 * math.pi, seg + 1)
        P, N, U = [], [], []
        up = np.array([0, 1., 0]) if abs(d[0][1]) < .9 else np.array([1., 0, 0])
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
        for i in range(len(pts)):
            s = np.cross(up, d[i]); s /= np.linalg.norm(s) + 1e-9
            t = np.cross(d[i], s)
            n = np.cos(a)[:, None] * s + np.sin(a)[:, None] * t
            P.append(pts[i] + n * r[i]); N.append(n); U.append(np.stack([a * r[i], np.full(seg + 1, run[i])], 1))
        self.grid(np.array(P), np.array(N), np.array(U), c, mat)

    def grid(self, P, N, U, c, mat):
        h, w = P.shape[:2]
        i = np.arange(h * w).reshape(h, w)
        a, b, d, e = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel()
        c = np.asarray(c, float)
        self.put(P.reshape(-1, 3), N.reshape(-1, 3), U.reshape(-1, 2), c.reshape(-1, 3) if c.ndim == 3 else c, np.concatenate([np.stack([a, b, e], 1), np.stack([a, e, d], 1)]), mat)

    def lathe(self, prof, c, mat, seg=18, squash=(1, 1), bands=None):
        """Peça de torno: prof = [(raio, altura)]; bands(u, v) -> cor."""
        q = np.asarray(prof, float)
        s = np.linspace(0, len(q) - 1, len(q) * 3 - 2)
        r = np.interp(s, range(len(q)), q[:, 0]); y = np.interp(s, range(len(q)), q[:, 1])
        k = np.array([.25, .5, .25])
        for _ in range(1):
            r[1:-1] = np.convolve(r, k, "valid"); y[1:-1] = np.convolve(y, k, "valid")
        a = np.linspace(0, 2 * math.pi, seg + 1)
        dr, dy = np.gradient(r), np.gradient(y)
        P = np.stack([np.outer(r, np.cos(a)) * squash[0], np.repeat(y[:, None], seg + 1, 1), np.outer(r, np.sin(a)) * squash[1]], -1)
        N = np.stack([np.outer(dy, np.cos(a)), np.repeat(-dr[:, None], seg + 1, 1), np.outer(dy, np.sin(a))], -1)
        U = np.stack(np.broadcast_arrays(a * max(q[:, 0]), y[:, None]), -1)
        if bands is not None:
            c = np.array([[bands(j / seg, i / (len(y) - 1)) for j in range(seg + 1)] for i in range(len(y))])
        self.grid(P, N, U, c, mat)

    def ball(self, x, y, z, r, c, mat, sq=(1, 1, 1), seg=12, yaw=0, roll=0, bands=None):
        t = np.linspace(-math.pi / 2, math.pi / 2, seg // 2 + 2)
        a = np.linspace(0, 2 * math.pi, seg + 1)
        n = np.stack([np.outer(np.cos(t), np.cos(a)), np.repeat(np.sin(t)[:, None], seg + 1, 1), np.outer(np.cos(t), np.sin(a))], -1)
        U = np.stack(np.broadcast_arrays(a * r, (t * r)[:, None]), -1)
        if bands is not None:
            c = np.array([[bands(j / seg, i / (len(t) - 1)) for j in range(seg + 1)] for i in range(len(t))])
        with self.at(x, y, z, yaw=yaw, roll=roll):
            self.grid(n * r * sq, n / sq, U, c, mat)

    def sheet(self, f, nu, nv, c, mat, uv=None):
        """Pano: f(u, v) -> ponto, com u e v de 0 a 1; c: cor ou c(u, v)."""
        u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv))
        P = np.stack(np.broadcast_arrays(*f(u, v)), -1).astype(float)
        N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
        N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9
        U = np.stack([u, v], -1) if uv else np.stack([P[..., 0], P[..., 1] + P[..., 2]], -1)
        if callable(c): c = np.stack(np.broadcast_arrays(*c(u, v)), -1)
        self.grid(P, N, U, c, mat)

    def lamp(self, x, y, z, power, c=(1, .58, .24), r=9, group=0, glass=True):
        p = self.spot(x, y, z)
        self.lamps.append((*p, r, *(np.array(c) * power), group))
        if glass: self.ball(x, y, z, r, (1, 1, 1), self.mat(BULB, emit=tuple(np.array(c) ** .55 * 5)), seg=8)
        return p

    def save(self, f):
        v, t = np.concatenate(self.v), np.concatenate(self.t)
        with open(f, "wb") as o:
            o.write(np.array([len(v), len(t), len(self.mats), len(self.lamps), len(self.tex)], np.int32).tobytes())
            o.write(v.tobytes()); o.write(t.tobytes())
            for m in self.mats: o.write(np.array(m[:2], np.int32).tobytes() + np.array(m[2:], np.float32).tobytes())
            for l in self.lamps: o.write(np.array(l[:7], np.float32).tobytes() + np.array(l[7:], np.int32).tobytes())
            for im in self.tex: o.write(np.array(im.size, np.int32).tobytes() + im.tobytes())
        return len(t)


W = World()
paint = lambda: W.mat(WOOD, spec=.05, gloss=18)
raw = lambda: W.mat(RAW)
cloth = lambda thin=.55: W.mat(CLOTH, thin=thin)
clay = lambda: W.mat(CLAY, spec=.04, gloss=12)
skin = lambda: W.mat(SHINY, spec=.10, gloss=16)
leaf = lambda: W.mat(LEAF, thin=.35)
vary = lambda c, k=.18: np.array(c) * (1 + R.uniform(-k, k)) * R.uniform(1 - k / 2, 1 + k / 2, 3)
stripes = lambda cols, n, axis=0: lambda u, v: [np.choose((np.floor((u, v)[axis] * n).astype(int)) % len(cols), [c[i] for c in cols]) for i in range(3)]


# ---------------------------------------------------------------- mercadoria
def orange(x, y, z, c=ORANGE, r=15): W.ball(x, y + r * .95, z, r, vary(c), W.mat(SHINY, spec=.16, gloss=30), seg=10)


def heap(x, y, z, w, d, layers, c, r=15):
    for k in range(layers):
        nx, nz = int((w - k * r * 2) / (r * 1.9)), int((d - k * r * 2) / (r * 1.9))
        for i in range(max(1, nx)):
            for j in range(max(1, nz)):
                orange(x + (i - (nx - 1) / 2) * r * 1.95 + R.uniform(-2, 2), y + k * r * 1.45, z + (j - (nz - 1) / 2) * r * 1.95 + R.uniform(-2, 2), c, r * R.uniform(.9, 1.06))


def crate(x, y, z, w=150, h=46, d=100, c=PINE):
    m = raw()
    for s in (-1, 1):
        for k in range(2):
            W.box(x, y + h * (.28 + .5 * k), z + s * d / 2, w / 2, h * .19, 3, vary(c), m)
            W.box(x + s * w / 2, y + h * (.28 + .5 * k), z, 3, h * .19, d / 2, vary(c), m)
    W.box(x, y + 4, z, w / 2, 3, d / 2, vary(c), m)
    for a in (-1, 1):
        for b in (-1, 1): W.box(x + a * (w / 2 - 6), y + h / 2, z + b * (d / 2 - 6), 5, h / 2, 5, c, m)


def melon(x, y, z, r=44, cut=False, yaw=0.):
    rind = lambda u, v: np.array(hexa("2f6b2c")) if (u * 9 + .35 * math.sin(v * 17 + u * 40)) % 1 < .5 else np.array(hexa("8fb45c"))
    m = W.mat(SHINY, spec=.15, gloss=35)
    if not cut:
        W.ball(x, y + r * .9, z, r, None, m, (1.3, .95, 1), 26, yaw, bands=rind)
        return
    with W.at(x, y + r * .72, z, yaw=yaw, pitch=-.5):                 # metade, com a polpa virada para a rua
        a = np.linspace(0, 2 * math.pi, 25)
        rr = np.array([0, .5, .84, .90, .97, 1.])
        cols = [hexa("e02a2c"), hexa("e8383a"), hexa("e0484a"), hexa("f2e6c8"), hexa("dcecb8"), hexa("2f6b2c")]
        P = np.stack([np.outer(rr, np.cos(a)) * r, np.outer(rr, np.sin(a)) * r, np.zeros((6, 25))], -1)
        W.grid(P, np.broadcast_to([0, 0, -1.], P.shape), P[..., :2], np.repeat(np.array(cols)[:, None], 25, 1), W.mat(SHINY, spec=.25, gloss=40))
        for i in range(16):
            q, s = i * 2.4, (.35 + .4 * (i % 3) / 2) * r
            W.ball(math.cos(q) * s, math.sin(q) * s, -1, 2.4, (.01, .008, .006), m, (1, 1.6, .6), 6)
        t = np.linspace(0, math.pi / 2, 7)
        P = np.stack([np.outer(np.cos(t), np.cos(a)) * r, np.outer(np.cos(t), np.sin(a)) * r, np.repeat(np.sin(t)[:, None], 25, 1) * r], -1)
        W.grid(P, P / r, P[..., :2], hexa("2f6b2c"), m)


def bananas(x, y, z, n=9, hang=False, c=YELLOW):
    m = W.mat(SHINY, spec=.10, gloss=22)
    for k in range(3 if hang else 1):
        for i in range(n):
            a = (i / (n - 1) - .5) * (4.6 if hang else 1.7) + k * .3
            t = np.linspace(0, 1, 7)
            out = 10 + 34 * np.sin(t * 1.9)
            pts = np.stack([x + np.sin(a) * out, y - k * 30 + (t * 46 - 10 if hang else 12 + 26 * np.sin(t * 2.4)), z - np.cos(a) * out], 1)
            W.tube(pts, 8.4 * np.sin(np.linspace(.35, 2.85, 7)) ** .5, vary(c, .12), m, 6)
    if hang: W.tube([(x, y + 90, z), (x, y - 80, z)], 7, hexa("5f7a34"), leaf())


def pineapple(x, y, z):
    m = W.mat(CLAY, spec=.05)
    W.ball(x, y + 32, z, 23, None, m, (1, 1.45, 1), 16, bands=lambda u, v: np.array(hexa("c98a26")) * (1.15 if (int(u * 16) + int(v * 9)) % 2 else .55))
    for i in range(12):
        a, l = i * 2.4, 40 - i * 1.6
        W.tube([(x, y + 60, z), (x + math.cos(a) * 9, y + 60 + l * .6, z + math.sin(a) * 9), (x + math.cos(a) * 22, y + 60 + l, z + math.sin(a) * 22)], [5, 4, .6], vary(hexa("3f7a34")), leaf(), 4)


def caju(x, y, z, c=None):
    c = c or (hexa("d8401c") if R.random() < .55 else hexa("e8a81c"))
    W.ball(x, y + 14, z, 13, vary(c), W.mat(SHINY, spec=.2, gloss=30), (.95, 1.2, .95), 10)
    W.ball(x + 2, y + 33, z, 6, hexa("6d5a40"), clay(), (1.3, .8, .8), 7)


POTS = {"pote": [(20, 0), (34, 14), (44, 38), (40, 62), (24, 78), (22, 86), (29, 94)], "moringa": [(18, 0), (30, 12), (36, 32), (28, 54), (12, 66), (10, 84), (15, 92)],
        "panela": [(26, 0), (44, 10), (50, 26), (44, 42), (47, 48)], "quartinha": [(14, 0), (24, 10), (28, 26), (20, 42), (12, 52), (17, 64)], "jarro": [(30, 0), (46, 26), (56, 70), (50, 112), (30, 140), (27, 152), (38, 164)]}


def pot(kind, x, y, z, k=1., c=None, deco=True):
    c = vary(c or CLAYS, .16)
    white = np.array(hexa("e8d6b4"))
    top = POTS[kind][-1][1]
    band = (lambda u, v: white if .50 < v < .56 or (.40 < v < .50 and (u * 14 + (v - .40) * 9) % 1 < .32) else c) if deco else None
    with W.at(x, y, z, k=k, yaw=R.uniform(0, 6)):
        W.lathe(POTS[kind], c, clay(), 22, bands=band)
        W.ball(0, top - 3, 0, POTS[kind][-1][0] * .8, (.02, .012, .01), clay(), (1, .06, 1), 12)
        if kind in ("moringa", "panela"):
            r = POTS[kind][2][0]
            for s in (-1, 1) if kind == "panela" else (1,): W.tube([(s * r * .8, top * .55, 0), (s * r * 1.35, top * .7, 0), (s * r * .7, top * .93, 0)], 4.5, c, clay(), 6)


def basket(x, y, z, r=40, h=46, fill=None, handle=False):
    weave = lambda u, v: np.array(STRAW) * (1.15 if (int(u * 26) + int(v * 8)) % 2 else .60)
    with W.at(x, y, z):
        W.lathe([(r * .72, 0), (r * .92, h * .4), (r, h * .9), (r * 1.06, h)], STRAW, W.mat(CLAY), 26, bands=weave)
        W.ball(0, h * .8, 0, r * .92, (.05, .03, .015), clay(), (1, .1, 1), 14)
        if handle: W.tube([(r * math.cos(a), h + r * 1.1 * math.sin(a), 0) for a in np.linspace(0, math.pi, 12)], 3.6, STRAW, raw(), 6)
    if fill:
        for i in range(16):
            a, q = i * 2.4, r * .8 * math.sqrt(i / 16)
            fill(x + math.cos(a) * q, y + h * .78 + (1 - q / r) * 14, z + math.sin(a) * q)


def sack(x, y, z, c, k=1.):
    """Saca aberta de feijão, farinha ou milho."""
    with W.at(x, y, z, k=k, yaw=R.uniform(0, 6)):
        W.lathe([(34, 0), (46, 14), (48, 46), (42, 74), (47, 84), (50, 80)], hexa("b79a6c"), cloth(0), 16, squash=(1, .9))
        W.ball(0, 74, 0, 42, c, clay(), (1, .45, .9), 16)


def leather_hat(x, y, z, k=1., yaw=0., c=None):
    """Chapéu de couro: a aba da frente virada para cima, em meia-lua, com estrelas."""
    m, c = W.mat(CLAY, spec=.14, gloss=18), vary(c or LEATHER)
    star = [(math.sin(i * math.pi / 5) * (7.5 if i % 2 == 0 else 3.2), math.cos(i * math.pi / 5) * (7.5 if i % 2 == 0 else 3.2)) for i in range(10)]
    with W.at(x, y, z, yaw=yaw, k=k):
        W.lathe([(30, 0), (31, 16), (24, 31), (0, 34)], c * .8, m, 18)
        W.sheet(lambda u, v: ((u - .5) * 106, -2 + 6 * v + 44 * np.sin(u * math.pi) ** .8 * v, -33 + 5 * np.cos(u * 6.3)), 28, 6, c, m)
        W.tube([((u - .5) * 106, 4 + 44 * math.sin(u * math.pi) ** .8, -34 + 5 * math.cos(u * 6.3)) for u in np.linspace(0, 1, 20)], 2.4, c * 1.5, m, 5)
        for i in (-1, 0, 1):
            W.put([(i * 27 + a, 25 - 5 * abs(i) + b, -39) for a, b in star] + [(i * 27, 25 - 5 * abs(i), -40)], [(0, 0, -1)] * 11, [(0, 0)] * 11, hexa("ecd08a"), [(j, (j + 1) % 10, 10) for j in range(10)], clay())


def rapadura(x, y, z, nx=4, nz=2, ny=3):
    for k in range(ny):
        for i in range(nx - (k > 1)):
            for j in range(nz):
                W.box(x + (i - (nx - 1) / 2) * 38 + R.uniform(-2, 2), y + 11 + k * 22, z + j * 30, 17, 10, 13, vary(hexa("8a4a1c"), .2), W.mat(SHINY, spec=.08), 3)


COVERS = []


def covers():
    paper = ["d98a3c", "7fb08a", "cfc08a", "c9788a", "86a6c4", "d8b23c"]
    font = lambda n: ImageFont.truetype(str(ROOT / "assets/raw/Sancreek-Regular.ttf"), n)
    for i, (f, t) in enumerate(zip(motifs.FIGURES + motifs.PATTERNS[:2], ("O MANDACARU", "O SOL", "O CHAPEU", "ASA BRANCA", "A SANFONA", "O BOI", "A CHITA", "A FLOR"))):
        im = Image.new("RGB", (120, 170), "#" + paper[i % 6])
        d = ImageDraw.Draw(im)
        m = Image.fromarray((motifs.mask(f) * 255).astype(np.uint8)).resize((104, 104), Image.Resampling.LANCZOS)
        im.paste((28, 16, 12), (8, 44), m)
        d.rectangle((3, 3, 116, 166), outline=(28, 16, 12), width=3)
        n = 24
        while d.textlength(t, font(n)) > 104: n -= 1
        d.text((60, 24), t, (28, 16, 12), font(n), "mm")
        COVERS.append(W.picture(im))


def cordel(x0, y0, z0, x1, z1, n, rows=1, size=58, sag=14):
    """Folhetos montados no barbante."""
    for r in range(rows):
        y = y0 - r * size * 1.62
        t = np.linspace(0, 1, 20)
        W.tube(np.stack([x0 + (x1 - x0) * t, y - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t], 1), 1.6, hexa("d8c090"), raw(), 4)
        for i in range(n):
            t = (i + .5) / n
            x, z, yy = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, y - sag * 4 * t * (1 - t)
            a, b, c = R.uniform(-.22, .22), R.uniform(-.05, .05), COVERS[int(R.integers(len(COVERS)))]
            for s in (-1, 1):                                   # capa e contracapa, abertas em V
                with W.at(x, yy + 2, z, yaw=math.atan2(z0 - z1, x1 - x0) + a, pitch=s * .10, roll=b):
                    w, h = size * .70, size
                    W.put([(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, -h, 0), (-w / 2, -h, 0)], [(0, 0, -1)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], (1, 1, 1), [(0, 1, 2), (0, 2, 3)], W.mat(PRINT, c, thin=.35))


def hammock(x, y, z, w, h, cols, yaw=0.):
    """Rede dobrada, pendurada para mostrar o pano e a varanda."""
    n = 9 + int(R.integers(5))
    with W.at(x, y, z, yaw=yaw):
        fold = lambda u: 7 * np.sin(u * 19 + x) + 4 * np.sin(u * 41)
        W.sheet(lambda u, v: ((u - .5) * w * (1 - .16 * np.sin(v * 3.14)), -v * h, fold(u) * (.4 + v)), 40, 14, stripes(cols, n), cloth(.45))
        W.sheet(lambda u, v: ((u - .5) * w, -h - v * 46 * (.65 + .35 * np.abs(np.sin(u * math.pi * 6))), fold(u) * 1.4 - 4), 60, 5, lambda u, v: [np.where((u * 48) % 1 < .62 - v * .3, WHITE[i], cols[0][i] * .7) for i in range(3)], cloth(.6))


def lantern(x, y, z, power=2.6e5):
    """Lampião de querosene."""
    m = W.mat(SHINY, spec=.5, gloss=40)
    W.lathe([(0, 0)] * 2, DARK, m, 3) if False else None
    with W.at(x, y, z):
        W.lathe([(17, -30), (18, -20), (10, -14)], hexa("a03020"), m, 12)
        W.lathe([(13, 14), (15, 18), (6, 28)], hexa("a03020"), m, 12)
        for s in (-1, 1): W.tube([(s * 16, -22, 0), (s * 20, 4, 0), (s * 10, 30, 0)], 1.8, DARK, m, 4)
        W.tube([(-10, 30, 0), (0, 46, 0), (10, 30, 0)], 1.6, DARK, m, 4)
        W.lamp(0, 0, 0, power, (1, .56, .20), 12)
    BULBS.append((*W.spot(x, y, z), 1, 0))


BULBS, FLAGS = [], []


def string_lights(a, b, sag, n, colored=False, power=3.2e4):
    """Gambiarra: fio com barriga e lâmpadas."""
    a, b = np.array(a, float), np.array(b, float)
    t = np.linspace(0, 1, 24)[:, None]
    line = lambda t: a + (b - a) * t - np.array([0, 1, 0]) * sag * 4 * t * (1 - t)
    W.tube(line(t), 2.2, (.02, .015, .015), raw(), 4)
    hues = [(1, .60, .26), (1, .22, .10), (.25, .9, .35), (.25, .5, 1), (1, .8, .2)]
    for i in range(n):
        p = line((i + .5) / n)
        W.tube([p, p - [0, 9, 0]], 3.4, DARK, raw(), 5)
        c = hues[i % 5] if colored else hues[0]
        W.lamp(p[0], p[1] - 17, p[2], power, c, 9)
        BULBS.append((p[0], p[1] - 17, p[2], 0, colored))


# ---------------------------------------------------------------- barraca
def stall(x, z, yaw, w, d, cols, goods, h=560, counter=195, gable=False, sign=None, board=None, light=1., k=1.):
    """Barraca de feira: quatro caibros, balcão de tábua, lona e lampião. goods(y) arruma a mercadoria no chão de y, com x de -w/2 a w/2 e z de 0 (frente) a d."""
    with W.at(x, 0, z, yaw=yaw, k=k):
        m, p = raw(), paint()
        back = h + (0 if gable else 120)
        for sx in (-1, 1):
            for zz, hh in ((6, h), (d, back)):
                W.tube([(sx * w / 2, 0, zz), (sx * w / 2 + R.uniform(-6, 6), hh * .5, zz + R.uniform(-5, 5)), (sx * w / 2, hh + 14, zz)], [11, 10, 9], vary(PINE), m, 8)
            W.tube([(sx * w / 2, h, 0), (sx * w / 2, back, d)], 8, vary(PINE), m, 6)
        for zz, hh in ((6, h), (d, back)): W.tube([(-w / 2 - 20, hh, zz), (w / 2 + 20, hh, zz)], 8, vary(PINE), m, 6)
        n = max(4, int(w / 74))
        for i in range(n):                                       # frente do balcão em tábuas pintadas
            c = vary(cols[0] if (i % 2 == 0) else cols[1], .14) if board is None else vary(board, .14)
            W.box((i - (n - 1) / 2) * w / n, counter / 2, 16, w / n / 2 - 1.5, counter / 2 - 6, 5, c, p, 2)
        for k in range(3): W.box(0, counter, 20 + (k + .5) * d * .20, w / 2 + 14, 6, d * .10 - 1, vary(PINE), m, 2)
        for sx in (-1, 1): W.box(sx * (w / 2 - 14), counter / 2, d * .3, 8, counter / 2, d * .28, vary(PINE), m)
        # lona: barriga entre os caibros e babado recortado
        ns = max(6, 2 * int(w / 110))
        over = 46
        if gable:
            ridge = h + 170
            for s in (-1, 1):
                W.sheet(lambda u, v: (s * ((w / 2 + 34) * v), ridge - (ridge - h + 6) * v - 22 * np.sin(v * math.pi) * (.6 + .4 * np.cos(u * math.pi * 4)), -over + (d + 2 * over) * u), 26, 12, stripes(cols, 6), cloth())
            W.sheet(lambda u, v: ((u - .5) * 2 * (w / 2 + 34), ridge - (ridge - h + 6) * np.abs(u - .5) * 2 - v * (12 + 34 * np.abs(np.sin(u * math.pi * ns / 2))), -over - 1 + 0 * u), 90, 4, stripes([cols[1], cols[0]], ns), cloth())
        else:
            belly = lambda u, v: 26 * np.sin(v * math.pi) * (.5 + .5 * np.cos(u * 2 * math.pi)) + 9 * np.sin(u * 23) * v * (1 - v)
            W.sheet(lambda u, v: ((u - .5) * (w + 70), h - 10 + (back - h) * v - belly(u, v) + (v < .02) * -4, -over + (d + over + 24) * v), 60, 14, stripes(cols, ns), cloth())
            W.sheet(lambda u, v: ((u - .5) * (w + 70), h - 12 - v * (16 + 40 * np.abs(np.sin(u * math.pi * ns))), -over - 2 + 8 * np.sin(u * 31) * v), 16 * ns + 1, 5, stripes(cols, ns), cloth())
        goods(counter + 6)
        if light:
            lantern(-w * .22, h - 84, d * .30, 2.7e5 * light)
            lantern(w * .27, h - 78, d * .34, 2.7e5 * light)
        if sign:
            im = Image.new("RGB", (512, 104), tuple(int(255 * c ** (1 / 2.2)) for c in cols[1 if board is None else 0]))
            dr = ImageDraw.Draw(im)
            f, n = str(ROOT / "assets/raw/Sancreek-Regular.ttf"), 86
            while dr.textlength(sign, ImageFont.truetype(f, n)) > 470: n -= 2
            dr.text((256, 52), sign, (250, 232, 190) if cols[1][1] < .2 else (120, 24, 16), ImageFont.truetype(f, n), "mm")
            t = W.picture(im)
            sw = min(w * .62, 420)
            for sx in (-1, 1): W.lamp(sx * sw * .3, h + 128, -over - 150, 5.5e4 * light, (1, .66, .36), glass=False)       # quem ilumina a placa e a frente da banca
            W.lamp(0, h - 170, -over - 330, 1.5e5 * light, (1, .62, .32), 30, glass=False)
            with W.at(0, h + 46, -over - 8, pitch=.08):
                W.box(0, 0, 6, sw / 2 + 8, sw * .102 + 8, 4, vary(DARK), p, 2)
                W.put([(-sw / 2, sw * .102, 0), (sw / 2, sw * .102, 0), (sw / 2, -sw * .102, 0), (-sw / 2, -sw * .102, 0)], [(0, 0, -1)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], (1, 1, 1), [(0, 1, 2), (0, 2, 3)], W.mat(PRINT, t))


def fruits(w, d):
    def go(y):
        for i, (c, r) in enumerate(((ORANGE, 15), (hexa("d9b51f"), 13), (hexa("3f8a32"), 16), (RED, 14))):
            x = -w / 2 + 92 + i * 158
            if x > w / 2 - 80: break
            with W.at(x, y + 16, 66, pitch=-.24):
                crate(0, 0, 0, 146, 40, 100)
                heap(0, 10, 0, 134, 88, 3, c, r)
        for i, x in enumerate(np.linspace(-w / 2 + 70, w / 2 - 70, 5)):
            if i % 2 == 0: melon(x, y + 40, 168, 44, i == 2, .3)
            else: pineapple(x - 24, y + 36, 160); pineapple(x + 28, y + 36, 168)
        for x in np.linspace(-w / 2 + 60, w / 2 - 60, 5): bananas(x, 470, 26, 9, True, YELLOW if int(x) % 2 else hexa("b8b030"))
        melon(-w / 2 + 70, 0, -58, 54); melon(-w / 2 + 178, 0, -84, 50, True, -.2); melon(-w / 2 + 128, 62, -60, 46, False, .7)
        basket(w / 2 - 80, 0, -80, 62, 66, lambda a, b, c: caju(a, b, c))
        crate(w / 2 - 236, 0, -70, 150, 62, 100); heap(w / 2 - 236, 40, -70, 130, 84, 2, hexa("c9551c"), 18)
    return go


def books(w, d):
    def go(y):
        cordel(-w / 2 + 10, 500, 2, w / 2 - 10, 2, int(w / 74), 2, 70)
        rapadura(w * .30, y, 44, 5, 2, 4)
        for i in range(int(w / 62)):                             # folhetos deitados e chapéus no balcão
            if -w / 2 + 50 + i * 60 > w * .16: break
            with W.at(-w / 2 + 50 + i * 60, y + 3, 54, yaw=R.uniform(-.2, .2), pitch=1.15):
                W.put([(-22, 32, 0), (22, 32, 0), (22, -32, 0), (-22, -32, 0)], [(0, 0, -1)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], (1, 1, 1), [(0, 1, 2), (0, 2, 3)], W.mat(PRINT, COVERS[i % len(COVERS)]))
        for i, x in enumerate(np.linspace(-w / 2 + 70, w / 2 - 70, 5)): leather_hat(x, y + 6 + 40 * (i % 2), 134, 1.35, R.uniform(-.3, .3))
        for k in (0, 1):
            for i in range(int(w / 120)): leather_hat(-w / 2 + 80 + i * 120, 330 + k * 92, d - 40, 1.35)
        with W.at(0, 0, 0):
            sack(-w / 2 + 60, 0, -66, hexa("d8c8a0")); sack(-w / 2 + 168, 0, -84, hexa("5a2c18")); sack(w / 2 - 74, 0, -70, hexa("c98a26"))
            basket(w / 2 - 190, 0, -80, 52, 60)
    return go


def clayware(w, d):
    def go(y):
        for i, x in enumerate(np.linspace(-w / 2 + 60, w / 2 - 60, int(w / 104))): pot(("pote", "moringa", "panela", "quartinha")[i % 4], x, y, 60 + 14 * (i % 2), 1.05)
        W.box(0, y + 128, d - 60, w / 2 - 20, 5, 34, vary(PINE), raw())
        for i, x in enumerate(np.linspace(-w / 2 + 70, w / 2 - 70, int(w / 90))): pot(("moringa", "quartinha", "pote")[i % 3], x, y + 134, d - 62, .95)
        for i, x in enumerate(np.linspace(-w / 2 + 50, w / 2 - 50, 6)): pot(("jarro", "pote", "jarro", "panela", "jarro", "pote")[i], x, 0, -66 - 26 * (i % 2), (.82, 1.2, .95, 1.2, .74, 1.3)[i])
        for x in np.linspace(-w / 2 + 80, w / 2 - 80, 4): basket(x, 440, 26, 34, 40, None, True)
    return go


def hammocks(w, d):
    sets = [(RED, YELLOW, WHITE), (BLUE, WHITE, TEAL), (GREEN, YELLOW, WHITE), (PINK, ORANGE, WHITE), (hexa("5a2c7a"), PINK, YELLOW), (ORANGE, WHITE, RED)]

    def go(y):
        n = int(w / 118)
        for i in range(n): hammock(-w / 2 + (i + .5) * w / n, 548, -30 + 16 * (i % 2), w / n * .92, 226 + 24 * (i % 2), sets[i % 6])
        for i in range(n + 1):                                   # dobradas no balcão
            for k in range(3): W.box(-w / 2 + 50 + i * (w - 100) / n, y + 9 + k * 17, 70, 46, 8, 36, vary(sets[(i + k) % 6][k % 2]), cloth(0), 5)
        for i in range(n): hammock(-w / 2 + (i + .5) * w / n, 560, d - 10, w / n * .95, 300, sets[(i + 3) % 6])
    return go


def food(w, d):
    def go(y):
        rapadura(-w / 2 + 110, y, 50, 4, 2, 4)
        for i, x in enumerate((0, 110, 220)):
            if x < w / 2 - 50: pot("panela", x, y, 76, 1.25, DARK, False)
        for i in range(8): W.tube([(-w / 2 + 70 + i * 30, y + 6 + (i % 3) * 10, 128), (-w / 2 + 88 + i * 30, y + 20 + (i % 3) * 12, 132), (-w / 2 + 110 + i * 30, y + 12, 128)], [5, 12, 4], vary(hexa("e2b430")), W.mat(CLAY, spec=.05), 8)
        for x in np.linspace(-w / 2 + 60, w / 2 - 60, 6): W.tube([(x, 500, 30), (x + 5, 440, 30), (x - 4, 380, 30)], [5, 11, 6], vary(hexa("6d2416")), W.mat(SHINY, spec=.15), 8)
        sack(-w / 2 + 60, 0, -60, WHITE); sack(-w / 2 + 160, 0, -72, hexa("caa040")); sack(w / 2 - 70, 0, -66, hexa("7a3018"))
    return go


# ---------------------------------------------------------------- a praça
def ground():
    s = 14000
    W.put([(-s, 0, 200), (s, 0, 200), (s, 0, 26000), (-s, 0, 26000)], [(0, 1, 0)] * 4, [(0, 0)] * 4, (1, 1, 1), [(0, 1, 2), (0, 2, 3)], W.mat(GROUND, spec=.22, gloss=14))


def hills():
    for z, h, seed, c in ((24000, 1150, 3, (.115, .052, .092)), (17000, 620, 8, (.060, .032, .062))):
        r = np.random.default_rng(seed)
        x = np.linspace(-30000, 30000, 240)
        y = sum(h * a * np.sin(x / b + r.uniform(0, 6)) for a, b in ((.32, 5200), (.18, 2300), (.09, 900), (.035, 330), (.02, 120))) + h * .62
        P = np.stack([np.stack([x, y, x * 0 + z], 1), np.stack([x, x * 0 - 300, x * 0 + z], 1)])
        W.grid(P, np.broadcast_to([0, 0, -1.], P.shape), P[..., :2], c, W.mat(FAR))


def house(x, z, yaw, w, h, c, trim=WHITE, top="reta", lit=True, doors=3):
    """Casa de rua do interior: platibanda, portas compridas e moldura."""
    d = 500
    with W.at(x, 0, z, yaw=yaw):
        m, p = clay(), paint()
        W.box(0, h / 2, d / 2, w / 2, h / 2, d / 2, vary(c, .1), m, 4)
        W.box(0, h * .80, -4, w / 2 + 6, 7, 10, trim, m, 3); W.box(0, 20, -4, w / 2 + 3, 22, 6, np.array(c) * .4, m, 2)
        if top == "reta":
            W.box(0, h + 6, -2, w / 2 + 12, 9, 16, trim, m, 3)
        else:                                                    # frontão recortado
            t = np.linspace(-1, 1, 41)
            y = h + 95 * (np.cos(t * math.pi / 2) ** .7 if top == "curva" else np.clip(1.15 - np.abs(t) * 1.15, 0, 1).round(1))
            P = np.stack([np.stack([t * w / 2, y, t * 0], 1), np.stack([t * w / 2, t * 0 + h - 4, t * 0], 1)])
            W.grid(P, np.broadcast_to([0, 0, -1.], P.shape), P[..., :2], vary(c, .08), m)
            W.tube(np.stack([t * w / 2, y, t * 0 - 4], 1), 8, trim, m, 6)
        for i in range(doors):
            dx = (i - (doors - 1) / 2) * w / doors
            door = i == doors // 2
            hh, y0 = (h * .62, 0) if door else (h * .36, h * .24)
            dw = min(52, w / doors * .30)
            W.box(dx, y0 + hh / 2, -3, dw + 10, hh / 2 + 10, 5, trim, m, 2)
            on = lit and (i + int(abs(x))) % 3 != 0
            if on: W.put([(dx - dw, y0 + hh, -9), (dx + dw, y0 + hh, -9), (dx + dw, y0, -9), (dx - dw, y0, -9)], [(0, 0, -1)] * 4, [(0, 0)] * 4, (1, 1, 1), [(0, 1, 2), (0, 2, 3)], W.mat(BULB, emit=(1.25, .60, .20)))
            else: W.box(dx, y0 + hh / 2, -9, dw, hh / 2, 3, vary(TEAL if sum(c) > .9 else DARK), p, 2)
            for k in (-1, 0, 1): W.box(dx + k * dw * .98, y0 + hh / 2, -11, 3, hh / 2, 2, DARK, p, 1)
            W.box(dx, y0 + hh * .68, -11, dw, 3, 2, DARK, p, 1)
        if lit: W.lamp(0, h * .72, -70, 1.6e5, glass=False)


def church(x, z, k=1.):
    """Capela branca de uma torre só, com o cruzeiro e a fachada recortada."""
    white, blue = hexa("d9d2c2"), hexa("3a6a98")
    with W.at(x, 0, z, k=k):
        m = clay()
        W.box(0, 330, 420, 300, 330, 420, white, m, 4)
        t = np.linspace(-1, 1, 81)
        y = 660 + 210 * np.clip(np.cos(t * math.pi / 2), 0, 1) ** .55 + 34 * np.cos(t * math.pi * 4) * (np.abs(t) < .9)
        P = np.stack([np.stack([t * 320, y, t * 0 - 6], 1), np.stack([t * 320, t * 0, t * 0 - 6], 1)])
        W.grid(P, np.broadcast_to([0, 0, -1.], P.shape), P[..., :2], white, m)
        W.tube(np.stack([t * 320, y, t * 0 - 12], 1), 12, blue, m, 6)
        for yy in (30, 640): W.box(0, yy, -10, 326, 12 if yy > 99 else 30, 12, blue, m, 3)
        for sx in (-1, 1): W.box(sx * 306, 330, -10, 16, 330, 12, blue, m, 3)
        W.box(0, 150, -12, 84, 160, 10, blue, m, 4)
        W.put([(-62, 280, -24), (62, 280, -24), (62, 0, -24), (-62, 0, -24)], [(0, 0, -1)] * 4, [(0, 0)] * 4, (1, 1, 1), [(0, 1, 2), (0, 2, 3)], W.mat(BULB, emit=(1.5, .74, .26)))
        for sx in (-1, 1):
            W.box(sx * 170, 430, -12, 52, 74, 9, blue, m, 3)
            W.put([(sx * 170 - 36, 490, -23), (sx * 170 + 36, 490, -23), (sx * 170 + 36, 370, -23), (sx * 170 - 36, 370, -23)], [(0, 0, -1)] * 4, [(0, 0)] * 4, (1, 1, 1), [(0, 1, 2), (0, 2, 3)], W.mat(BULB, emit=(1.1, .52, .18)))
        W.lathe([(1, 0), (40, 0)], blue, m, 20) if False else None
        W.tube([(0, 860, -8), (0, 1000, -8)], 8, blue, m, 6); W.tube([(-44, 960, -8), (44, 960, -8)], 8, blue, m, 6)
        W.box(420, 480, 110, 112, 480, 112, white, m, 5)          # a torre, com o sino
        for yy in (640, 960): W.box(420, yy, 110, 122, 13, 122, blue, m, 3)
        W.box(420, 790, -2, 48, 90, 6, (.012, .01, .02), m, 2)
        W.lathe([(0, 0)] * 2, blue, m, 3) if False else None
        with W.at(420, 0, 110): W.lathe([(118, 970), (92, 1030), (44, 1110), (10, 1170), (4, 1240)], blue, m, 16)
        with W.at(420, 800, -14): W.lathe([(34, -34), (28, -20), (22, 14), (8, 28)], hexa("b8862c"), W.mat(SHINY, spec=.5), 14)
        W.lamp(-240, 80, -190, 4.6e5, (1, .62, .30), glass=False); W.lamp(260, 80, -190, 4.6e5, (1, .62, .30), glass=False)


def tree(x, z, k, seed):
    r = np.random.default_rng(seed)
    with W.at(x, 0, z, k=k):
        W.tube([(0, 0, 0), (12, 150, 5), (-10, 320, 0), (14, 470, 8)], [38, 28, 22, 16], hexa("5a4230"), raw(), 9)
        tips = []
        for i in range(7):
            a = i * 2.4
            e = np.array([math.cos(a) * r.uniform(120, 260), 520 + r.uniform(-30, 190), math.sin(a) * r.uniform(100, 220)])
            W.tube([(0, 340 + i * 14, 0), e * [.5, .86, .5], e], [14, 9, 4], hexa("5a4230"), raw(), 6)
            tips.append(e)
        n = 7600
        c = np.array(tips)[r.integers(7, size=n)] + r.normal(0, 1, (n, 3)) * [92, 58, 92]
        a, b = r.uniform(0, 2 * math.pi, n), r.uniform(-1, 1, n)
        u = np.stack([np.cos(a), b * .5, np.sin(a)], 1); u /= np.linalg.norm(u, axis=1, keepdims=True)
        v = np.cross(u, r.normal(0, 1, (n, 3))); v /= np.linalg.norm(v, axis=1, keepdims=True)
        s = r.uniform(15, 30, (n, 1))
        P = np.stack([c - u * s, c + v * s * .45, c - v * s * .45, c + u * s], 1).reshape(-1, 3)
        N = np.repeat(np.cross(u, v), 4, 0)
        col = np.repeat(np.array(hexa("4a7030")) * r.uniform(.5, 1.25, (n, 1)) * r.uniform(.85, 1.15, (n, 3)), 4, 0)
        i = np.arange(n)[:, None] * 4
        W.put(P, N, np.zeros((len(P), 2)), col, np.concatenate([i + [0, 1, 3], i + [0, 3, 2]]), leaf())


def pole(x, z, h=960):
    W.tube([(x, 0, z), (x + R.uniform(-12, 12), h / 2, z), (x, h, z)], [15, 12, 9], PINE, raw(), 8)


RIM = 232


def brazier(z=2640, rim=RIM):
    """O fogo da Feira: tacho de ferro num tripé de pedra. As chamas são as mesmas da fogueira, erguidas até a borda."""
    m = W.mat(CLAY, spec=.30, gloss=22)
    with W.at(0, 0, z):
        W.lathe([(120, rim - 104), (168, rim - 70), (196, rim - 14), (206, rim), (190, rim + 2), (150, rim - 30), (10, rim - 34)], hexa("3a3034"), m, 32)
        for i in range(3):
            a = i * 2.094 + .5
            W.tube([(math.cos(a) * 190, 0, math.sin(a) * 190), (math.cos(a) * 120, rim - 96, math.sin(a) * 120)], [15, 12], hexa("2c2426"), m, 8)
        for i in range(14):
            a = i * 2 * math.pi / 14
            W.box(math.cos(a) * 150, 14, math.sin(a) * 150, 30, 18, 26, vary(hexa("6a5a50"), .3), clay(), 9)
        W.lamps.append((*W.spot(0, rim + 170, 0), 70, 1, 1, 1, 1))


# ---------------------------------------------------------------- gente de madeira
LOOKS = {}
PEOPLE = []


def person(x, z, yaw, shirt, legs, face, y=0, k=1., hat=None, dress=False, pose="solto", carry=None, hair=None):
    """Mamulengo como os da turma: cabeça e corpo de bloco, braços de pau. Cada um vira um recorte, que se mexe na cena."""
    tone, tint = face[0], face[1]
    key = json.dumps(face)
    if key not in LOOKS: LOOKS[key] = W.picture(wood.face(*face, seed=len(LOOKS) + 3, size=200))
    W.tag = len(PEOPLE) + 1
    s, h = tuple((np.array(tone) / 255) ** 2.2 * .9), tuple((np.array(tint) / 255) ** 2.2)
    with W.at(x, y, z, yaw=yaw, k=k):
        c, p, m = cloth(0), W.mat(WOOD, spec=.08, gloss=20, scale=.8), W.mat(RAW, spec=.08, scale=.8)
        if dress: W.lathe([(84, 4), (78, 40), (62, 110), (44, 176)], legs, c, 20, squash=(1, .8), bands=lambda u, v: np.array(legs) * (1.25 if .10 < v < .17 else 1) if v < .9 else np.array(shirt))
        else:
            for q in (-1, 1):
                W.box(q * 28, 88, 0, 22, 74, 24, legs, p, 5); W.box(q * 30, 11, -12, 23, 11, 38, LEATHER, p, 5)
        W.box(0, 226, 0, 52, 64, 34, shirt, p, 7, .88)
        W.box(0, 356, 0, 56, 60, 50, s, m, 5)
        W.put([(-55, 414, -51), (55, 414, -51), (55, 298, -51), (-55, 298, -51)], [(0, 0, -1)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], (1, 1, 1), [(0, 1, 2), (0, 2, 3)], W.mat(PRINT, LOOKS[key]))
        if hat == "couro":
            with W.at(0, 402, 4): W.lathe([(62, 0), (64, 40), (40, 52), (0, 54)], LEATHER, W.mat(CLAY, spec=.1), 20)
            W.sheet(lambda u, v: ((u - .5) * 190, 396 + 74 * np.sin(u * math.pi) * v + 16 * v, -58 + 6 * np.cos(u * 6)), 24, 5, LEATHER, W.mat(CLAY, spec=.1))
            for i in range(5): W.ball((i - 2) * 24, 428 + 12 * math.sin((i + .5) / 5 * math.pi), -64, 5, hexa("e2c27a"), clay(), seg=6)
        elif hat == "palha":
            with W.at(0, 404, 0): W.lathe([(118, -6), (112, 2), (62, 6), (58, 44), (44, 58), (0, 60)], STRAW, W.mat(CLAY), 24, bands=lambda u, v: np.array(RED) if .42 < v < .56 else np.array(STRAW) * (1.1 if (int(u * 30) + int(v * 16)) % 2 else .75))
        elif hat == "lenco":
            W.box(0, 400, 6, 60, 30, 52, hair or RED, c, 14)
        else:
            W.box(0, 408, 8, 60, 16, 50, h, m, 6); W.box(0, 372, 36, 60, 50, 22, h, m, 6)
            if hair: W.box(0, 320, 44, 62, 90, 16, h, m, 8)
        arms = {"solto": ((-92, 178, -20), (-88, 120, -46), (92, 178, -20), (88, 120, -46)), "palma": ((-92, 206, -34), (-20, 238, -96), (92, 206, -34), (20, 238, -96)), "aceno": ((-92, 178, -20), (-80, 122, -50), (118, 262, -20), (134, 384, -34)),
                "segura": ((-92, 186, -30), (-44, 190, -106), (92, 186, -30), (44, 190, -106)), "alto": ((-116, 268, -14), (-116, 392, -24), (116, 268, -14), (116, 392, -24)), "cintura": ((-116, 200, -4), (-58, 166, -34), (92, 178, -20), (88, 120, -46))}[pose]
        for q, (e, w) in ((-1, arms[:2]), (1, arms[2:])):
            W.tube([(q * 58, 274, 0), e], [18, 15], shirt, c, 8); W.ball(*e, 14, s, m, seg=8); W.tube([e, w], [12, 11], s, m, 8); W.ball(*w, 15, s, m, seg=8)
        if carry == "cesto": basket(0, 176, -112, 46, 44, lambda a, b, c: orange(a, b, c, ORANGE, 12))
        if carry == "pote": pot("pote", 0, 412, 0, 1.05)
        if carry == "balao": W.tube([(134, 392, -34), (150, 520, -30)], 1.4, WHITE, m, 4)
    W.tag = 0
    PEOPLE.append({"foot": (x, y, z)})


MORENA, CLARA, PRETA, PARDA, VELHO, MOCA = [((146, 92, 60), (30, 18, 14), None, "batom", 0), ((206, 150, 110), (90, 52, 30), "bigode", None, 0), ((96, 58, 40), (18, 14, 14), None, "dente", 0),
                                          ((168, 108, 70), (40, 26, 20), "barba", None, 0), ((150, 100, 70), (190, 184, 176), "bigode", None, .9), ((190, 128, 90), (54, 30, 20), None, "sardas batom", 0)]


def build():
    covers()
    ground(); hills()
    # o fim da rua: capela e casario
    church(-620, 6400, 1.0)
    street = [("d99a3a", "reta"), ("3f8f8c", "curva"), ("c4574a", "reta"), ("7aa35a", "degrau"), ("d9c27a", "curva"), ("4a6fa8", "reta"), ("c9788a", "degrau")]
    x = -1200
    for i, (c, t) in enumerate(street[:5]):
        w = (430, 520, 470, 540, 480)[i]
        x -= w / 2; house(x, 6300 - i * 260, -.16, w, (430, 520, 400, 470, 430)[i], hexa(c), top=t); x -= w / 2 + 6
    x = 60
    for i, (c, t) in enumerate(street[::-1]):
        w = (470, 430, 520, 480, 540, 450, 470)[i]
        x += w / 2; house(x, 6500 - i * 330, .20, w, (440, 520, 410, 480, 430, 500, 430)[i], hexa(c), top=t); x += w / 2 + 6
    tree(-1750, 5000, 1.25, 4); tree(1480, 5100, 1.3, 9); tree(-3300, 4300, 1.5, 12); tree(3300, 4300, 1.4, 15)
    # as duas fileiras de barracas
    stall(-1470, 2330, -.50, 900, 330, (RED, WHITE), fruits(900, 330), sign="Frutas do Sertão", k=1.25)
    stall(1480, 2310, .50, 900, 330, (BLUE, YELLOW), books(900, 330), sign="Cordel e Couro", k=1.25)
    stall(-1330, 3560, -.38, 820, 320, (YELLOW, GREEN), clayware(820, 320), h=580, sign="Barro", k=1.25)
    stall(1360, 3520, .38, 860, 320, (PINK, WHITE), hammocks(860, 320), h=600, sign="Redes", k=1.25)
    stall(-1130, 4760, -.25, 700, 300, (TEAL, WHITE), food(700, 300), gable=True, k=1.25)
    stall(1120, 4760, .25, 700, 300, (ORANGE, WHITE), food(700, 300), gable=True, k=1.25)
    stall(-2560, 2560, -.80, 760, 320, (GREEN, WHITE), clayware(760, 320), h=600, k=1.25)
    stall(2580, 2540, .80, 760, 320, (RED, YELLOW), fruits(760, 320), h=600, k=1.25)
    # miudezas no pé do cruzamento
    for px, pz in ((300, 3930), (420, 3960)): crate(px, 0, pz, 130, 62, 100); crate(px + 8, 62, pz, 120, 56, 90)
    heap(424, 60, 3960, 100, 70, 2, ORANGE)
    # gambiarras: dos postes de um lado aos do outro, e até a capela; por baixo de cada fio, bandeirinhas
    for p in ((-830, 2950), (810, 2950), (-800, 4150), (800, 4150), (-2040, 2150), (2040, 2150)): pole(*p, 1010)
    lines = [((-830, 1000, 2950), (810, 1000, 2950), 150, 13, True), ((-800, 1000, 4150), (800, 1000, 4150), 150, 13, True), ((-830, 1000, 2950), (-800, 1000, 4150), 90, 8, False), ((810, 1000, 2950), (800, 1000, 4150), 90, 8, False),
             ((-830, 1000, 2950), (-2040, 1000, 2150), 130, 9, True), ((810, 1000, 2950), (2040, 1000, 2150), 130, 9, True), ((-800, 1000, 4150), (-620, 1010, 6300), 160, 12, False), ((800, 1000, 4150), (100, 560, 6400), 140, 12, False)]
    for a, b, sag, n, c in lines: string_lights(a, b, sag, n, c)
    for a, b, sag, n in (((-830, 930, 2950), (810, 930, 2950), 150, 19), ((-830, 960, 2950), (800, 960, 4150), 130, 17), ((810, 960, 2950), (-800, 960, 4150), 130, 17), ((-800, 900, 4150), (800, 900, 4150), 120, 17)):
        a, b = np.array(a, float), np.array(b, float)
        for i in range(n):
            t = (i + .5) / n
            FLAGS.append((*(a + (b - a) * t - np.array([0, sag * 4 * t * (1 - t), 0])), (i * 5 + n) % 6))
        t = np.linspace(0, 1, 24)[:, None]
        W.tube(a + (b - a) * t - np.array([0, 1, 0]) * sag * 4 * t * (1 - t), 1.6, hexa("b8a070"), raw(), 4)
    brazier()
    # a gente: quem vende, quem compra, quem veio ver a turma tocar
    person(-1900, 2440, -.45, YELLOW, BLUE, MORENA, y=80, hat="lenco", hair=RED, pose="aceno", dress=True)
    person(-1500, 2640, -.45, TEAL, DARK, VELHO, y=80, hat="palha", pose="cintura")
    person(1880, 2440, .45, WHITE, DARK, PARDA, y=80, hat="couro", pose="cintura")
    person(1480, 2620, .45, PINK, BLUE, MOCA, y=80, pose="aceno", dress=True, hair=True)
    person(-1410, 3790, -.35, GREEN, DARK, CLARA, y=80, hat="palha", pose="palma")
    person(1450, 3750, .35, ORANGE, PINK, MOCA, y=80, pose="alto", dress=True, hair=True)
    person(-1000, 2470, -.55, WHITE, RED, MORENA, hat="lenco", hair=YELLOW, pose="segura", dress=True, carry="cesto")
    person(1045, 2470, .45, BLUE, PINE, PRETA, hat="palha", pose="palma")
    person(-1690, 1960, -.62, RED, WHITE, CLARA, hat="palha", pose="cintura")
    person(1680, 1960, .62, GREEN, YELLOW, MORENA, pose="aceno", dress=True, hair=True)
    person(-800, 3560, -.10, RED, PINE, PARDA, hat="couro", pose="palma")
    person(-1010, 4020, .1, PINK, WHITE, MOCA, pose="aceno", dress=True, hair=True)
    person(790, 3620, .10, YELLOW, DARK, VELHO, hat="couro", pose="palma")
    person(1010, 4000, -.2, WHITE, TEAL, MORENA, pose="alto", dress=True, hair=True)
    person(-560, 4300, .05, ORANGE, BLUE, PRETA, hat="palha", pose="alto")
    person(-330, 4460, .05, GREEN, DARK, CLARA, pose="palma")
    person(-150, 4380, -.05, YELLOW, RED, MORENA, pose="palma", dress=True, hat="lenco", hair=BLUE)
    person(215, 4500, 0, TEAL, DARK, VELHO, hat="palha", pose="alto")
    person(620, 4350, .1, PINK, YELLOW, MOCA, pose="alto", dress=True, hair=True)


def shoot(tool, scene, w, h, spp, mode, aim=0, box=None, threads=4):
    out = scene.with_name(f"{mode}-{aim}.f32")
    subprocess.run([tool, scene, out, *map(str, (w, h, spp, mode, aim, threads, *(box or ())))], check=True)
    return np.fromfile(out, np.float32).reshape(*((box[3] - box[1], box[2] - box[0]) if box else (h, w)), 4)


tone = lambda c: (1 - np.exp(-c)).clip(0, 1) ** (1 / 2.2)            # filme: segura o claro sem estourar
W0, H0 = 2048, 786                                                 # a praça na folha; na tela, 1000 x 240 pontos do jogo
KF = 9.5e5                                                         # força do fogo no multiplicador cheio


def seen(p, w, h):
    """Mundo -> ponto da imagem."""
    p = np.asarray(p, float)
    return np.stack([(p[..., 0] * 256 / p[..., 2] / 625 + .5) * w, (64 + (411 - p[..., 1]) * 256 / p[..., 2]) / 240 * h], -1)


def flag(n=64):
    im = Image.new("RGBA", (n, n))
    d = ImageDraw.Draw(im)
    d.polygon([(2, 1), (n - 3, 1), (n - 3, n - 2), (n // 2, n - n // 3), (2, n - 2)], fill=(150, 146, 140, 255))
    d.rectangle((2, 1, n - 3, 6), fill=(196, 190, 180, 255))
    return im


def halo(n=64):
    y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]
    v = (1 - np.hypot(x, y)).clip(0, 1) ** 2.4 * 255
    return Image.fromarray(np.dstack([v, v, v, v * 0 + 255]).astype(np.uint8), "RGBA")


def main():
    draft = Path(sys.argv[2]) if len(sys.argv) > 2 else None       # python3 tools/feira.py N pasta: N amostras por ponto, e as contas ficam na pasta
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 220
    build()
    with tempfile.TemporaryDirectory() as tmp:
        tmp = draft or Path(tmp)
        tool, scene = tmp / "raio", tmp / "cena.bin"
        subprocess.run(["clang", "-O3", "-march=native", "-ffast-math", "-w", "-o", tool, ROOT / "tools/raio.c", "-lm", "-lpthread"], check=True)
        print(W.save(scene), "triângulos,", len(W.lamps), "lâmpadas")
        a, c = (shoot(tool, scene, W0, H0, n, m)[..., :3] for m in (0, 1))
        b = shoot(tool, scene, W0 // 2, H0 // 2, n, 2)[..., :3] * KF
        sheet = Image.new("RGBA", (W0, 2048), (0, 0, 0, 0))
        img = lambda v: Image.fromarray((v.clip(0, 1) * 255 + R.uniform(0, 1, v.shape)).clip(0, 255).astype(np.uint8))      # o acaso no lugar do degrau
        half = lambda v: v.reshape(H0 // 2, 2, W0 // 2, 2, 3).mean((1, 3))
        edge = np.linspace(0, 240, H0)[:, None, None]
        dim = 1 - .74 * ((edge - 104) / 130).clip(0, 1) ** .8                # o chão some no escuro perto de quem joga: a esteira e a turma na frente
        a, c = a * dim, c * dim
        A = tone(a)
        rects, folk = [], []

        def put(im, x, y):
            sheet.paste(im, (x, y))
            rects.append([x, y, *im.size])
        put(img(A), 0, 0); put(img(tone(a + c) - A), 0, H0)
        ac = half(a + c)
        glow = tone(ac + b) - tone(ac)
        on = glow.max(-1) > 6 / 255                                    # só o pedaço que o fogo clareia
        ys, xs = np.nonzero(on.mean(1) > .02)[0], np.nonzero(on.mean(0) > .02)[0]
        fx, fy, fw, fh = int(xs[0]), int(ys[0]), int(xs[-1] - xs[0] + 1), int(ys[-1] - ys[0] + 1)
        soft = lambda n: np.minimum(np.arange(n), np.arange(n)[::-1]).clip(0, 24) / 24
        put(img(glow[fy:fy + fh, fx:fx + fw] * np.minimum(soft(fw)[None], 1)[..., None]), 0, 2 * H0)
        k = 2 * np.array([1000 * 8 / W0, 240 * 8 / H0])
        warm = [round((fx - W0 / 4) * k[0]), round(fy * k[1]), round(fw * k[0]), round(fh * k[1])]
        put(flag(), W0 // 2 + 2, 2 * H0 + 2); put(halo(), W0 // 2 + 70, 2 * H0 + 2)
        verts, tris = np.concatenate(W.v), np.concatenate(W.t)
        x, y, row = W0 // 2 + 140, 2 * H0 + 2, 0
        for i, q in enumerate(PEOPLE):
            p = seen(verts[np.unique(tris[tris[:, 4] == i + 1][:, :3])][:, :3], W0, H0)
            lo, hi = np.floor(p.min(0)).astype(int) - 2, np.ceil(p.max(0)).astype(int) + 3
            lo, hi = lo.clip(0), hi.clip(0, (W0, H0))
            s = shoot(tool, scene, W0, H0, n, 3, i + 1, (*lo, *hi))
            al = s[..., 3:]
            rgb = tone(s[..., :3] / al.clip(1e-3))
            solid = np.nonzero((al[..., 0] > .5).mean(1) > .14)[0]        # o balcão esconde as pernas: só o que se vê, sem as frestas da tábua
            hi[1] = lo[1] + solid[-1] + 2; s, al, rgb = (v[:solid[-1] + 2] for v in (s, al, rgb))
            im = Image.fromarray((np.dstack([rgb, al]) * 255).clip(0, 255).astype(np.uint8), "RGBA")
            if x + im.width > W0: x, y, row = W0 // 2 + 2, y + row + 4, 0
            put(im, x, y)
            x, row = x + im.width + 4, max(row, im.height)
            foot = seen(np.array(q["foot"]), W0, H0)
            k = np.array([1000 * 8 / W0, 240 * 8 / H0])                   # ponto da imagem -> 1/8 de ponto do jogo
            folk.append([*np.round((lo - foot) * k), *np.round((hi - lo) * k), round((foot[0] - W0 / 2) * k[0]), round(foot[1] * k[1])])
        assert y + row <= 2048, "folha cheia"
        order = sorted(range(len(PEOPLE)), key=lambda i: PEOPLE[i]["foot"][2])       # quem está perto entra primeiro: a lista de desenho anda ao contrário
        folk, rects = [folk[i] for i in order], rects[:5] + [rects[5 + i] for i in order]
        sheet.save(ROOT / "web/assets/feira.webp", quality=84, alpha_quality=90, method=6)
        if draft: sheet.save(tmp / "folha.png")
    uv = ", ".join("{" + ", ".join(f"{v:.6f}f" for v in ((x + .5) / W0, (y + .5) / 2048, (w - 1) / W0, (h - 1) / 2048)) + "}" for x, y, w, h in rects)
    line = lambda rows: ", ".join("{" + ", ".join(str(int(v)) for v in r) + "}" for r in rows)
    bulbs = [(x, y, z, 9 if big else (i % 5 if c else 0)) for i, (x, y, z, big, c) in enumerate(BULBS) if big or z < 4300]
    (ROOT / "shared/cena/feira_gen.h").write_text(f"""// Feito por tools/feira.py: onde está cada peça na folha web/assets/feira.webp, e onde ela fica na praça.
enum {{ FAIR_SKY, FAIR_LAMPS, FAIR_FIRE, FAIR_FLAG, FAIR_GLOW, FAIR_P0, FAIR_FOLK = {len(folk)}, FAIR_FLAGS = {len(FLAGS)}, FAIR_BULBS = {len(bulbs)}, FAIR_RIM = {RIM} }};
static const float fair_at[][4] = {{{uv}}};
static const int16_t warm[4] = {{{", ".join(map(str, warm))}}};      // onde o fogo clareia: x contado do meio, y, w, h, em 1/8 de ponto
// x, y, w, h: do pé ao canto do recorte; px, py: o pé, contado do meio e do alto da tela; tudo em 1/8 de ponto
static const struct {{ int16_t x, y, w, h, px, py; }} folk[] = {{{line(folk)}}};
static const struct {{ int16_t x, y, z; uint8_t c; }} flags[] = {{{line(FLAGS)}}};
static const struct {{ int16_t x, y, z; uint8_t c; }} bulbs[] = {{{line(bulbs)}}};      // c: 9 é lampião
""")
    print("folha:", (ROOT / "web/assets/feira.webp").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
