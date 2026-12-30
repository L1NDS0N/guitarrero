"""Talha: figuras esculpidas em relevo na madeira do pedal. Cada uma é um mapa de alturas somado com bolas, tubos e chapas, riscado de goiva e iluminado de lado.
Medidas: x de -1,35 a 1,35, y de -1,05 a 1,05 (para cima), altura 0 no fundo do rebaixo."""
import math

import numpy as np
from PIL import Image, ImageDraw

R = 330                                                      # pontos por unidade
W, H = round(2.7 * R), round(2.1 * R)
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)
XX, YY = XX / R - 1.35, 1.05 - YY / R
WOOD, BONE, RED, COAL, GOLD, IRON, MOSS, FIRE, CLAY = range(9)
TINT = np.array([(142, 92, 52), (206, 184, 142), (128, 30, 20), (46, 34, 30), (176, 124, 46), (98, 94, 92), (72, 84, 48), (232, 84, 18), (168, 96, 58)], np.float32)


def gaussian_filter(a, s):
    """Borrão, pela transformada de Fourier; as beiras se repetem."""
    sy, sx = s if isinstance(s, tuple) else (s, s)
    fy, fx = np.fft.fftfreq(H)[:, None], np.fft.rfftfreq(W)[None]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * np.pi ** 2 * ((sy * fy) ** 2 + (sx * fx) ** 2)), (H, W)).astype(np.float32)


def noise(seed, sx, sy=None):
    n = gaussian_filter(np.random.default_rng(seed).standard_normal((H, W)).astype(np.float32), (sy or sx, sx))
    return n / n.std()


def curve(pts, n=10):
    p = [pts[0], *pts, pts[-1]]
    out = [tuple(.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3) for i in range(len(b))) for a, b, c, d in zip(p, p[1:], p[2:], p[3:]) for t in np.arange(n) / n]
    return [*out, tuple(pts[-1])]


class Talha:
    def __init__(self, seed=1, floor=COAL, wear=.9):
        a, q = np.arctan2(YY, XX), np.hypot(XX, YY)          # o fundo, com as mordidas da goiva, do meio para fora
        row = np.floor(q * 5 + noise(seed, 40) * .5)
        self.h = (-.05 * np.abs(np.sin(a * (10 + row * 4) + row * 2.4)) ** .5 * np.abs(np.sin((q * 5 - row) * np.pi)).clip(.2) + noise(seed + 9, 9) * .004).astype(np.float32)
        self.c = np.zeros((H, W, 3), np.float32) + TINT[floor] * .8
        self.seed, self.wear = seed, wear

    def add(self, h, tint=WOOD, k=.02):
        on = 1 / (1 + np.exp(-((h - self.h) / max(k * .4, .004)).clip(-30, 30)))
        d = (k - np.abs(h - self.h)).clip(0) / k
        self.h = np.maximum(self.h, h) + d * d * k * .25
        self.c += (TINT[tint] - self.c) * on[..., None]

    def ball(self, x, y, rx, ry, z, base=0., a=0., tint=WOOD, k=.03):
        u, v = XX - x, YY - y
        u, v = (u * math.cos(a) + v * math.sin(a)) / rx, (v * math.cos(a) - u * math.sin(a)) / ry
        r = u * u + v * v
        self.add(np.where(r < 1, base + z * np.sqrt((1 - r).clip(0)), base - (np.sqrt(r) - 1) * 2 - .02), tint, k)

    def _tube(self, pts):
        """Do caminho [(x, y, raio, altura)]: para cada ponto da folha, distância pelo raio, raio, altura do eixo, comprimento andado e lado."""
        best, out, s = np.full((H, W), 1e9, np.float32), [np.zeros((H, W), np.float32) for _ in range(4)], 0.
        for (x0, y0, r0, z0), (x1, y1, r1, z1) in zip(pts, pts[1:]):
            dx, dy = x1 - x0, y1 - y0
            n = math.hypot(dx, dy) or 1e-6
            t = (((XX - x0) * dx + (YY - y0) * dy) / (n * n)).clip(0, 1)
            r = r0 + (r1 - r0) * t
            d = np.hypot(XX - x0 - t * dx, YY - y0 - t * dy) / np.maximum(r, 1e-4)
            m = d < best
            best[m] = d[m]
            for o, v in zip(out, (r, z0 + (z1 - z0) * t, s + t * n, np.sign((XX - x0) * dy - (YY - y0) * dx) * d)): o[m] = np.broadcast_to(v, (H, W))[m]
            s += n
        return [best, *out]

    def tube(self, pts, tint=WOOD, k=.02, flat=1., skin=None, dye=None):
        d, r, z, s, side = self._tube(pts)
        h = np.where(d < 1, z + r * flat * np.sqrt((1 - d * d).clip(0)), z - (d - 1) * np.maximum(r * 3, .22) - .02)
        if skin is not None: h = h + np.where(d < 1, skin(s, side, d), 0)
        self.add(h, tint, k)
        if dye is not None:
            q = (dye[0](s, side) * (d < 1) * (np.abs(h - self.h) < .02))[..., None]
            self.c += (TINT[dye[1]] - self.c) * q

    def crack(self, size, w=.03, z=.12, low=.05, seed=1, tint=FIRE, where=None):
        """Racha a peça em torrões, com a brasa por baixo."""
        rnd = np.random.default_rng(seed)
        n = [(x * size + rnd.uniform(-.32, .32) * size, y * size + rnd.uniform(-.32, .32) * size) for x in range(-round(1.5 / size), round(1.5 / size) + 1) for y in range(-round(1.2 / size), round(1.2 / size) + 1)]
        u, v = XX + noise(seed, 9) * .008, YY + noise(seed + 1, 9) * .008
        a, b = np.full((H, W), 9., np.float32), np.full((H, W), 9., np.float32)
        for x, y in n:
            d = np.hypot(u - x, v - y)
            b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
        g = (1 - (b - a) / w).clip(0) * ((self.h - low) * 12).clip(0, 1)
        if where is not None: g = g * where.clip(0, 1)
        self.h -= g ** .6 * z
        if tint is not None: self.c += (TINT[tint] - self.c) * (g[..., None] * 1.7).clip(0, 1)
        if tint == FIRE: self.glow = np.maximum(getattr(self, "glow", 0), g)

    def plate(self, pts, z, base=0., round_=.08, tint=WOOD, k=.01):
        """Chapa de contorno livre, com a beira arredondada até round_."""
        m, d = self.within(pts)
        d = (d / round_).clip(0, 1)
        self.add(np.where(m, base + z * np.sqrt(1 - (1 - d) ** 2), -1), tint, k)

    def within(self, pts):
        """Onde é dentro do contorno, e a distância até a beira."""
        im = Image.new("L", (W, H))
        ImageDraw.Draw(im).polygon([((x + 1.35) * R, (1.05 - y) * R) for x, y in pts], fill=255)
        m = np.asarray(im) > 127
        return m, np.where(m, self._tube([(x, y, 1, 0) for x, y in [*pts, pts[0]]])[0], 0)

    def cut(self, pts, w=.03, z=.06, tint=None):
        """Sulco em V."""
        d = self._tube([(x, y, w, 0) for x, y in pts])[0]
        g = (1 - d).clip(0)
        self.h -= g * z
        if tint is not None: self.c += (TINT[tint] - self.c) * (g[..., None] * 1.6).clip(0, 1)

    def hole(self, x, y, rx, ry, z, a=0., tint=COAL):
        u, v = XX - x, YY - y
        u, v = (u * math.cos(a) + v * math.sin(a)) / rx, (v * math.cos(a) - u * math.sin(a)) / ry
        g = (1 - u * u - v * v).clip(0)
        self.h -= np.sqrt(g) * z
        if tint is not None: self.c += (TINT[tint] - self.c) * (g[..., None] * 3).clip(0, 1)

    def skull(self, x, y, k, base=0., jaw=True, eyes=RED):
        P = lambda u, v: (x + u * k, y + v * k)
        B = lambda u, v, rx, ry, z, b=0., **q: self.ball(*P(u, v), rx * k, ry * k, z * k, base + b * k, tint=BONE, **q)
        if jaw:
            for s in (1, -1): self.tube([(*P(s * .6, -.3), .1 * k, base + .2 * k), (*P(s * .52, -.86), .12 * k, base + .22 * k), (*P(s * .2, -1.08), .13 * k, base + .36 * k), (*P(0, -1.1), .13 * k, base + .4 * k)], BONE, .06 * k)
        B(0, .34, .8, .74, .8); B(0, .02, .62, .5, .62, .14, k=.08)
        for s in (1, -1):
            B(s * .52, -.14, .24, .15, .3, .5, a=-s * .5, k=.06)          # maçã do rosto
            B(s * .34, .3, .36, .1, .3, .62, a=s * .3, k=.08)              # sobrancelha caída para o meio
        B(0, -.44, .38, .3, .5, .2, k=.08)
        for s in (1, -1):
            self.hole(*P(s * .32, .06), .24 * k, .2 * k, .62 * k, s * .3)
            if eyes is not None: self.ball(*P(s * .3, .04), .075 * k, .075 * k, .1 * k, base + .42 * k, tint=eyes, k=.01)
            self.hole(*P(s * .075, -.24), .065 * k, .13 * k, .4 * k, -s * .3)
            self.hole(*P(s * .66, .3), .14 * k, .22 * k, .14 * k, tint=None)
        for i in range(6):                                   # dentes, um a um
            u = (i - 2.5) * .115
            z = .52 - abs(u) * .45
            self.tube([(*P(u, -.5), .055 * k, base + z * k), (*P(u * .97, -.7), .045 * k, base + z * k)], BONE, .01 * k)
            if jaw: self.tube([(*P(u * .95, -.82), .045 * k, base + (z - .08) * k), (*P(u * .95, -.96), .05 * k, base + (z - .1) * k)], BONE, .01 * k)
        self.cut([P(.2, 1.02), P(.12, .8), P(.26, .66), P(.16, .5)], .03 * k, .1 * k, COAL)

    def light(self):
        rng = self.seed
        wear = noise(rng + 1, 14) * .5 + noise(rng + 2, 3) * .35
        grain = noise(rng + 3, 1.3, 90) * .6 + noise(rng + 4, 5, 160) * .7
        h = self.h + noise(rng + 5, 2.2, 14) * .0016 + noise(rng + 6, 11) * .003 + grain * .0011          # veio e corte da faca
        soft = gaussian_filter(h, .8)
        gy, gx = np.gradient(soft * R)
        n = np.dstack([-gx, -gy, np.ones_like(gx) * .8])
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        L = np.array([-.52, -.6, .6]); L /= np.linalg.norm(L)
        diff = (n @ L).clip(0)
        shade = np.ones((H, W), np.float32)                   # sombra que uma peça joga na outra
        for i in range(1, 34):
            t = i * 5.
            up = np.roll(soft, (round(-L[1] * t), round(-L[0] * t)), (0, 1))
            shade = np.minimum(shade, 1 - ((up - soft - L[2] * t / R / math.hypot(L[0], L[1]) * .8) / .05).clip(0, 1))
        shade = gaussian_filter(shade, 2.5) * .72 + .28
        ao = 1 - sum(((gaussian_filter(soft, s) - soft) * w).clip(0, .5) for s, w in ((5, 6), (16, 2.6), (45, 1.2)))
        edge = ((soft - gaussian_filter(soft, 3)) * 26).clip(0, 1)      # a quina, onde a tinta saiu
        bare = (edge * 1.1 + (wear - self.wear).clip(0) * .9).clip(0, .85)[..., None]
        alb = self.c * (1 - bare) + (TINT[WOOD] * 1.15) * bare
        alb = alb * (1 + grain[..., None] * .07 + wear[..., None] * .05)
        half = L + np.array([0, 0, 1]); half /= np.linalg.norm(half)
        spec = (n @ half).clip(0) ** 38 * shade * .28
        back = (n @ np.array([.6, .45, .45])).clip(0) * .16
        lit = alb * ((diff * shade * 1.35 + .2)[..., None] * np.array([1.08, 1, .88]) + back[..., None] * np.array([1.2, .55, .3])) * ao.clip(.12, 1)[..., None] + spec[..., None] * np.array([255, 226, 180])
        if hasattr(self, "glow"): lit = lit + (self.glow ** 1.4)[..., None] * np.array([190, 60, 8]) + gaussian_filter(self.glow.astype(np.float32), 9)[..., None] * np.array([80, 20, 2])
        return Image.fromarray(lit.clip(0, 255).astype(np.uint8))
