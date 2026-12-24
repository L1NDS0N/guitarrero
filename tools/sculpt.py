"""Escultura digital: transforma recortes chapados em volumes iluminados.

Cada camada vira um relevo (alfa borrado em várias escalas), que gera normais. A luz
principal é a fogueira (quente, de frente e de baixo); a lua entra fria por trás.
"""
import math

import numpy as np
from PIL import Image


def norm(v):
    v = np.array(v, float)
    return v / np.linalg.norm(v)


FIRE_L, MOON_L = norm((-.45, .35, .82)), norm((.55, -.80, .10))
FIRE_C, MOON_C = np.array([1.35, .86, .50]), np.array([.34, .46, .78])


def blur(a, r):
    """Três passadas de caixa: quase gaussiano, em ponto flutuante."""
    r = max(1, int(round(r)))
    for _ in range(3):
        for ax in (0, 1):
            p = np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in range(a.ndim)], mode="constant")
            c = np.cumsum(p, ax)
            n = a.shape[ax]
            a = (np.take(c, range(2 * r + 1, 2 * r + 1 + n), ax) - np.take(c, range(0, n), ax)) / (2 * r + 1)
    return a


def noise(h, w, cells, seed):
    r = np.random.default_rng(seed)
    out, amp = np.zeros((h, w)), 1.0
    for cy, cx in cells:
        cy, cx = max(1, int(cy)), max(1, int(cx))
        g = r.random((cy, cx))
        y, x = np.arange(h) * cy / h, np.arange(w) * cx / w
        y0, x0 = y.astype(int) % cy, x.astype(int) % cx
        fy, fx = (y % 1)[:, None], (x % 1)[None]
        fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
        a, b = g[y0][:, x0], g[y0][:, (x0 + 1) % cx]
        c, d = g[(y0 + 1) % cy][:, x0], g[(y0 + 1) % cy][:, (x0 + 1) % cx]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        amp *= .6
    return (out - out.min()) / (np.ptp(out) or 1)


def strands(h, w, seed, angle=1.2, fine=2.2, length=14):
    """Textura de fios (pelo, casca, capim) numa direção."""
    n = max(h, w) * 2
    a = noise(n, n, [(n / length, n / fine), (n / length * 2, n / fine * 1.7)], seed)
    im = Image.fromarray((a * 255).astype(np.uint8)).rotate(math.degrees(math.pi / 2 - angle), Image.Resampling.BICUBIC)
    c = (n - h) // 2, (n - w) // 2
    return np.asarray(im)[c[0]:c[0] + h, c[1]:c[1] + w] / 255.


def light(albedo, height, k=1.0, gloss=0., amb=.20, fire=1.0, moon=1.0, shin=22):
    gy, gx = np.gradient(height * k)
    nz = 1 / np.sqrt(gx * gx + gy * gy + 1)
    n = np.stack([-gx * nz, -gy * nz, nz], -1)
    d1 = (n @ FIRE_L).clip(0, 1)[..., None]
    d2 = (n @ MOON_L).clip(0, 1)[..., None]
    rimk = ((1 - nz) ** 2)[..., None]
    c = albedo * (amb + d1 * FIRE_C * fire + d2 * MOON_C * 1.5 * moon + rimk * MOON_C * .7 * moon)
    if gloss:
        half = norm(FIRE_L + np.array([0, 0, 1]))
        c = c + (n @ half).clip(0, 1)[..., None] ** shin * gloss * 255 * np.array([1, .86, .66])
    return c


class Layers:
    """Empilha camadas RGBA grandes, cada uma com seu próprio relevo."""

    def __init__(self, w, h):
        self.rgb, self.a = np.zeros((h, w, 3)), np.zeros((h, w))

    def add(self, img, r, k=1.0, grain=None, bump=.0, gloss=0., amb=.2, contact=.55, lit=True, **kw):
        s = np.asarray(img).astype(float)
        al = s[..., 3] / 255
        col = s[..., :3]
        if lit:
            hgt = (blur(al, r) + .6 * blur(al, r * .5) + .35 * blur(al, r * .22)) * r
            if grain is not None:
                hgt = hgt + grain * bump
                col = col * (.55 + .9 * grain[..., None])
            col = light(col, hgt, k * 1.5, gloss, amb, **kw)
        if contact:                     # sombra de contato sobre a camada de baixo
            sh = blur(al, max(1, r * .6))[..., None]
            self.rgb *= 1 - contact * sh
        a = al[..., None]
        self.rgb = self.rgb * (1 - a) + col * a
        self.a = np.maximum(self.a, al)

    def image(self):
        o = np.dstack([self.rgb.clip(0, 255), self.a * 255])
        return Image.fromarray(o.astype(np.uint8), "RGBA")


RAMP = np.array([(0, 0, 0), (120, 20, 0), (225, 74, 6), (255, 142, 24), (255, 208, 84), (255, 250, 214)], float)


def fire_rgba(w, h, seed, phase=0., lean=0., width=.42):
    """Labareda contínua (mesma matemática da fogueira), com alfa."""
    n = np.roll(noise(h * 2, w, [(5, 3), (11, 7), (24, 15)], seed), -int(phase * 2 * h), 0)[:h]
    y = np.linspace(1, 0, h)[:, None]
    x = np.linspace(-1, 1, w)[None] - lean * y ** 1.3
    wid = width * 2 * (1 - y) ** .55 * (.6 + .7 * np.minimum(y * 3, 1)) + .02
    v = (1 - (x / wid) ** 2) * 1.35 - y * .5 - (n - .35) * (.6 + 1.7 * y)
    v = v.clip(0, 1) ** .8
    c = np.stack([np.interp(v, np.linspace(0, 1, 6), RAMP[:, i]) for i in range(3)], -1)
    return Image.fromarray(np.dstack([c, (v * 3.2).clip(0, 1) * 255]).astype(np.uint8), "RGBA")


# ------------------------------------------------------------------ peças torneadas

def lathe(w, h, bands, tilt=.46, ss=6):
    """Disco torneado visto em perspectiva. bands: (raio0, raio1, altura(t), cor, metal, brilho)."""
    W, H = w * ss, h * ss
    y, x = np.mgrid[0:H, 0:W].astype(float)
    x = (x + .5) / W * 2 - 1
    y = ((y + .5) / H * 2 - 1)
    r = np.sqrt(x * x + y * y) / .98
    prof_r = np.linspace(0, 1, 512)
    prof = np.zeros(512)
    col, metal, gloss = np.zeros((H, W, 3)), np.zeros((H, W)), np.zeros((H, W))
    for r0, r1, f, c, m, g in bands:
        k = (prof_r >= r0) & (prof_r <= r1)
        prof[k] = [f((q - r0) / (r1 - r0)) for q in prof_r[k]]
        s = (r >= r0) & (r <= r1)
        col[s], metal[s], gloss[s] = c, m, g
    slope = np.interp(r, prof_r, np.gradient(prof, prof_r))
    rr = np.maximum(r, 1e-6)
    n = np.stack([-slope * x / rr, -slope * y / rr * tilt - .25, np.ones_like(x)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    key = (n @ norm((-.35, -.75, .55))).clip(0, 1)
    warm = (n @ norm((.2, .9, .35))).clip(0, 1)
    c = col * (.22 + key[..., None] * 1.05 + warm[..., None] * np.array([.42, .22, .08]))
    # cromado: reflete um céu claro em cima e o fogo embaixo
    ref = n[..., 1]
    env = np.interp(ref, [-1, -.62, -.42, -.30, -.1, .25, .7, 1], [235, 255, 150, 60, 34, 90, 200, 120])[..., None] * np.array([1, .97, .95])
    env = env + (ref[..., None] > .2) * np.array([40, 8, -20])
    c = c * (1 - metal[..., None]) + env * (.35 + .65 * col / 255) * metal[..., None]
    sp = (n @ norm((-.25, -.62, .74))).clip(0, 1)
    c = c + (sp ** 60 * gloss)[..., None] * 255
    a = (r <= 1) * 255.
    return Image.fromarray(np.dstack([c.clip(0, 255), a]).astype(np.uint8), "RGBA")


# ------------------------------------------------------------------ rosto esculpido

def face(skin, hair, beard=None, extra=None, age=0, seed=1, S=6, size=64):
    """Relevo analítico de um rosto de frente (64x64), iluminado pela fogueira."""
    N, extra = 64 * S, extra or ""
    fem = "batom" in extra
    y, x = np.mgrid[0:N, 0:N].astype(float) / S
    g = lambda cx, cy, sx, sy, a: a * np.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2))
    two = lambda cx, cy, sx, sy, a: g(32 - cx, cy, sx, sy, a) + g(32 + cx, cy, sx, sy, a)
    H = 26 * np.sqrt((1 - ((x - 32) / 40) ** 2 - ((y - 32) / 50) ** 2).clip(.02, 1))
    H += two(12, 28, 8, 5, -4.2) + two(12, 29, 5.2, 3.6, 3.4)                 # órbitas e globos
    H += two(11, 21, 9, 2.6, 2.2) + g(32, 22, 5, 5, .6)                       # sobrancelhas
    H += g(32, 34, 3.0, 9, 5.2) + g(32, 40.5, 4.2, 3.2, 4.6) + two(4.8, 41.5, 2.4, 2.2, 2.2)   # nariz
    H += two(17, 39, 7, 6, 2.8) + two(12, 47, 3, 7, -1.3)                     # maçãs e sulcos
    H += g(32, 49.3, 8.6, 1.7, 2.0) + g(32, 53.2, 7.4, 2.0, 2.5) - g(32, 51.2, 8.6, .8, 2.6)   # lábios
    H += g(32, 59.5, 8, 4, 2.6)
    if age:
        for i in range(4):
            H -= .55 * age * np.exp(-((y - (12 + i * 2.6) - .8 * np.cos((x - 32) / 9)) / .55) ** 2) * (abs(x - 32) < 18)
        for s in (-1, 1):
            for i in range(3):
                H -= .5 * age * np.exp(-((y - 29 - (i - 1) * 2.4 * ((x - 32) * s - 19) / 6) / .5) ** 2) * ((x - 32) * s > 20)
            H -= 1.1 * age * np.exp(-(((x - 32) * s - 9 - (y - 42) * .35) / 1.0) ** 2) * ((y > 41) & (y < 55))
    pores = noise(N, N, [(64, 64), (150, 150)], seed)
    H += pores * .28
    skin = np.array(skin, float)
    A = np.tile(skin, (N, N, 1)) * (.90 + .2 * noise(N, N, [(7, 7), (18, 18)], seed + 1))[..., None]
    blush = (two(17, 40, 7, 6, .35) + g(32, 41, 5, 4, .35)).clip(0, .5)[..., None]
    A = A * (1 - blush) + np.array([205, 84, 56]) * blush
    lip = (g(32, 49.6, 8.4, 1.8, 1) + g(32, 53, 7.6, 2.1, 1)).clip(0, 1)[..., None] ** (.8 if fem else 1.5) * (.95 if fem else .7)
    A = A * (1 - lip) + np.array([206, 26, 40] if fem else [150, 58, 50]) * lip
    mouth = (g(32, 51.2, 8.4, .75, 1.3)).clip(0, 1)[..., None]
    A = A * (1 - mouth) + np.array([42, 12, 12]) * mouth

    fib = strands(N, N, seed + 5, 1.45, 3.2, 30)
    hair = np.array(hair, float)

    def hairy(m, ang=None, lift=1.6, dens=1.0):
        nonlocal A, H
        f = fib if ang is None else strands(N, N, seed + 6, ang, 3.0, 24)
        m = (m * 1.6 - (1 - f) * .75 * dens).clip(0, 1)
        A = A * (1 - m[..., None]) + hair * (.45 + 1.0 * f)[..., None] * m[..., None]
        H = H + m * (lift + f * 1.6)
    top = 9 + 3.2 * np.cos((x - 32) / 7) + 1.5 * np.sin(x / 3)
    hairy(1 / (1 + np.exp((y - top) * 1.6)))
    hairy((abs(x - 32) > 28.5 - (y < 26) * 1.2) * (y < 40) * 1.)
    brow = sum(np.exp(-((y - (20.3 + .035 * ((x - 32) * s - 10) ** 2 * .6 - .5)) / (.75 if fem else 1.35)) ** 2) * (((x - 32) * s > 3.6) & ((x - 32) * s < 20)) for s in (-1, 1))
    hairy(brow * (1.0 if not age else .8), .25, 1.0, .7)
    if beard == "bigode":
        hairy(sum(np.exp(-((y - 46.3 - .028 * ((x - 32) * s).clip(0) ** 1.9) / 2.3) ** 2) * (((x - 32) * s > -.5) & ((x - 32) * s < 15)) for s in (-1, 1)).clip(0, 1), .5, 2.4, .6)
    if beard == "barba":
        d = ((x - 32) / 31) ** 2 + ((y - 34) / 30) ** 2
        m = ((y > 41 - 3 * np.cos((x - 32) / 9)) & (d > .22)) * (1 - g(32, 51.4, 9, 3.4, 1.15).clip(0, 1))
        m = np.maximum(m, np.exp(-((y - 46) / 1.9) ** 2) * (abs(x - 32) < 12))
        hairy(blur(m.astype(float), 3), 1.5, 2.6, .7)
    c = light(A, H * S * .9, .62, gloss=.08, amb=.20, moon=.6, shin=16, fire=.80)

    # olhos: íris, pupila, pálpebra e reflexo do fogo
    for s in (-1, 1):
        ex, ey = 32 + s * 12, 28.8
        u, v = (x - ex) / 6.4, (y - ey)
        up, lo = -3.0 * (1 - u * u).clip(0), 2.3 * (1 - u * u).clip(0)
        op = ((v > up) & (v < lo) & (abs(u) < 1))
        if age:
            op &= v > up * .55
        m = blur(op.astype(float), 2)[..., None]
        ri = np.hypot(x - ex - .4, (y - ey + .3))
        white = np.array([232, 214, 190]) * (1 - .30 * abs(u)[..., None]) * (1 - .45 * np.exp(-((v - up) / 1.1) ** 2))[..., None]
        iris = np.where(ri[..., None] < 2.75, np.array([92, 50, 22]) * (.7 + .22 * ri[..., None]), white)
        iris = np.where(ri[..., None] < 1.25, 10., iris)
        gl = np.hypot(x - ex + .9, y - ey + 1.2)
        iris = np.where(gl[..., None] < .85, np.array([255, 236, 190]), iris)
        c = c * (1 - m) + iris * m
        lid = (np.exp(-((v - up) / .55) ** 2) * (abs(u) < 1.02))[..., None] * .85
        c = c * (1 - lid) + np.array([26, 12, 10]) * lid
        if fem:                          # delineado e cílios puxados para fora
            cil = np.exp(-(((v - up + .5) + .45 * (u * s - .9).clip(0) * 6) / .95) ** 2) * (u * s > -.9) * (u * s < 1.55)
            sh_ = np.exp(-((v - up + 2.2) / 1.5) ** 2) * (abs(u) < 1.1) * .45
            c = c * (1 - sh_[..., None]) + np.array([60, 90, 150]) * sh_[..., None]
            c = c * (1 - cil[..., None]) + np.array([16, 8, 10]) * cil[..., None]
    if "oculos" in extra:
        for s in (-1, 1):
            u, v = (x - 32 - s * 12.3) / 10.4, (y - 28.6) / 8.2
            d = abs(u) ** 2.6 + abs(v) ** 2.6
            lens = np.array([16, 14, 22]) + np.exp(-((u * .8 + v + .55) / .16) ** 2)[..., None] * np.array([190, 130, 80]) + (v[..., None] > .1) * np.exp(-((u - .2) ** 2 + (v - .55) ** 2) / .05)[..., None] * np.array([255, 120, 20])
            c = np.where((d < 1)[..., None], lens, c)
            rim_ = np.exp(-((d - 1) / .16) ** 2)[..., None]
            c = c * (1 - rim_) + np.array([200, 150, 80]) * rim_
        br = (abs(x - 32) < 3) & (abs(y - 26.5) < .9)
        c = np.where(br[..., None], np.array([200, 150, 80]), c)
    if "sardas" in extra:
        r = np.random.default_rng(3)
        for _ in range(46):
            s = r.choice([-1, 1])
            a, b = 32 + s * r.normal(14, 5), r.normal(38, 3.4)
            q = np.exp(-(((x - a) ** 2 + (y - b) ** 2) / r.uniform(.25, .7)))[..., None] * .5
            c = c * (1 - q) + np.array([120, 58, 30]) * q
    if "dente" in extra:                 # sorriso aberto, faltando um dente
        m = ((x - 32) / 9.5) ** 2 + ((y - 50.6) / 3.6) ** 2 < 1
        m &= y > 48.6
        teeth = np.where(((y < 51.6) & (abs(x - 34.5) > 1.7) & ((x * .62) % 1 > .12))[..., None], np.array([238, 226, 200]), np.array([44, 12, 14]))
        c = np.where(m[..., None], teeth, c)
    im = Image.fromarray(c.clip(0, 255).astype(np.uint8))
    return im.resize((size, size), Image.Resampling.LANCZOS)
