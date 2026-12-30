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


# ------------------------------------------------ figuras
def sapo(t):                                                 # cururu, de boca aberta
    rnd = np.random.default_rng(4)
    for s in (1, -1):
        t.tube(curve([(s * .7, -.35, .3, .1), (s * 1.08, -.5, .24, .12), (s * 1.02, -.82, .15, .1)]), MOSS, .06)
        for x, y in ((1.28, -.9), (1.12, -.98), (.92, -1.), (.76, -.94)): t.tube([(s * 1.02, -.8, .09, .1), (s * x, y, .05, .07)], MOSS, .03); t.ball(s * x, y, .065, .055, .07, .07, tint=MOSS)
    t.ball(0, -.38, .98, .68, .42, tint=MOSS, k=.06)
    t.ball(0, .06, .94, .5, .55, .06, tint=MOSS, k=.1)
    for s in (1, -1):
        t.ball(s * .9, .16, .23, .34, .3, .16, a=-s * .35, tint=MOSS, k=.08)
        t.ball(s * .5, .5, .31, .28, .42, .3, tint=MOSS, k=.08)
        t.ball(s * .52, .5, .205, .19, .3, .52, tint=GOLD, k=.01)
        t.hole(s * .52, .49, .17, .055, .06)
        t.tube(curve([(s * .2, .44, .05, .6), (s * .4, .69, .075, .7), (s * .64, .7, .07, .66), (s * .8, .5, .04, .52)]), MOSS, .03)
        t.hole(s * .11, .3, .04, .03, .14)
    skin = np.random.default_rng(8)
    for _ in range(170):
        x, y, r = skin.uniform(-1.2, 1.2), skin.uniform(-.95, .75), skin.uniform(.018, .055)
        i, j = int((1.05 - y) * R), int((x + 1.35) * R)
        if .2 < t.h[i, j] and math.hypot(abs(x) - .52, y - .5) > .27: t.ball(x, y, r, r * .9, r * .8, float(t.h[i, j]) - r * .1, tint=MOSS, k=.012)
    top, low = curve([(-.86, .02), (-.5, .1), (0, .13), (.5, .1), (.86, .02)]), curve([(.86, .02), (.56, -.46), (0, -.64), (-.56, -.46), (-.86, .02)])
    m, d = t.within([*top, *low]); d = (d / .12).clip(0, 1)
    t.h = np.where(m, t.h * (1 - d) + .1 * d, t.h); t.c = np.where((d > .15)[..., None], np.array([70, 14, 12], np.float32), t.c)
    t.tube([(x, y, .05, .5 - abs(x) * .22) for x, y in top], MOSS, .02); t.tube([(x, y, .055, .42 - abs(x) * .16) for x, y in low], MOSS, .02)
    t.tube(curve([(0, -.34, .2, .14), (.05, -.6, .17, .34), (.14, -.82, .12, .4), (.3, -.94, .06, .36)]), RED, .02, .7); t.cut([(0, -.36), (.05, -.6), (.14, -.82)], .025, .05)
    for i in range(9):
        x = -.68 + i * .17; q = .24 if i in (1, 7) else .13
        t.tube([(x, .1 - abs(x) * .06, .06, .42 - abs(x) * .16), (x * .97, .08 - q, .008, .36 - abs(x) * .1)], BONE, .008)
    for i in range(8):
        x = -.56 + i * .16; y = -.62 + abs(x) ** 2 * .75
        t.tube([(x, y, .05, .36 - abs(x) * .1), (x * .97, y + .15, .008, .3)], BONE, .008)


def fogo(t):                                                 # a caveira no meio da lenha
    rnd = np.random.default_rng(3)
    for x, tall, r, z, lean in ((-.98, .3, .17, .02, -.2), (.98, .36, .17, .02, .2), (-.66, .78, .2, .04, -.1), (.68, .72, .2, .04, .14), (-.3, .98, .2, .03, .06), (.34, 1.0, .2, .03, -.1), (0, 1.03, .16, .06, .05)):
        p = curve([(x * .8, -.7, r, z), (x + lean, -.25, r * 1.05, z + .05), (x - lean * .5, .2 * tall + .05, r * .72, z + .07), (x + lean * .7, tall, .012, z + .03)])
        t.tube(p, RED, .02, .75, lambda s, side, d: .018 * np.sin(side * 5 + s * 9))
        t.tube([(u + .02, v - .05, q * .5, w + .1) for u, v, q, w in p[:-7]], FIRE, .015, .5)
    for x0, y0, x1, y1 in ((-1.2, -.92, .55, -.5), (1.2, -.92, -.55, -.5), (-.75, -.98, .8, -.9)):
        bark = lambda s, side, d: .02 * np.sin(side * 14 + np.sin(s * 9) * 1.5) + .008 * np.sin(s * 60)
        t.tube([(x0, y0, .15, .16), (x1, y1, .13, .2)], WOOD, .01, 1, bark)
        t.ball(x0, y0, .1, .14, .12, .2, tint=BONE); 
        for q in (.03, .06, .09): t.cut([(x0 + q * math.cos(a) * .7, y0 + q * math.sin(a)) for a in np.linspace(0, math.tau, 14)], .012, .03)
    t.skull(0, .1, .62, .2, eyes=FIRE)
    for i in range(16): x, y = rnd.uniform(-1.2, 1.2), rnd.uniform(.3, 1.); t.ball(x, y, .02, .03, .05, .01, tint=FIRE)


def sino(t):                                                 # quem bate o sino é o morto
    for s in (1, -1):
        t.tube(curve([(0, .92, .05, .1), (s * .6, .98, .05, .06), (s * 1.0, .74, .045, .05), (s * 1.12, .2, .045, .05), (s * 1.06, -.5, .045, .05), (s * 1.16, -1.02, .04, .04)]), GOLD, .01, 1, lambda u, side, d: .018 * np.sin(u * 60 + side * 3))
    t.tube([(-.62, .84, .13, .14), (.62, .84, .13, .14)], WOOD, .02, 1, lambda s, side, d: .012 * np.sin(side * 12))
    y = ((YY + .62) / 1.34).clip(0, 1)                       # o perfil do sino, girado
    rad = .3 + .44 * (1 - y) ** 1.1 + .16 * np.exp(-y * 9) - .3 * (y > .9) * ((y - .9) / .1) ** 2
    inside = (np.abs(XX) < rad) & (YY > -.62) & (YY < .72)
    body = np.where(inside, .08 + .62 * np.sqrt((1 - (XX / rad) ** 2).clip(0)), -1)
    for at, w, z in ((.08, .035, .05), (.2, .015, .025), (.25, .015, .025), (.74, .02, .03), (.79, .02, .03)): body += np.where(inside, z * np.exp(-((y - at) / w) ** 2), 0)
    body += np.where(inside, noise(9, 6) * .004, 0)
    t.add(body, IRON, .01)
    skin = np.random.default_rng(2)
    t.ball(0, -.62, .86, .17, .34, .12, tint=IRON, k=.03); t.hole(0, -.66, .72, .115, .5)
    t.cut([(.0, .44), (0, -.12)], .05, .07, COAL); t.cut([(-.17, .27), (.17, .27)], .05, .07, COAL)
    t.cut([(.5, -.6), (.42, -.36), (.52, -.22), (.38, .02), (.44, .14)], .035, .16, COAL); t.cut([(.42, -.3), (.3, -.2), (.32, -.08)], .02, .1, COAL)
    t.tube([(0, -.5, .05, .2), (0, -.7, .05, .3)], IRON, .01); t.skull(0, -.78, .24, .2)
    for i in range(26):
        x, y0 = skin.uniform(-.7, .7), skin.uniform(-.4, .6); t.hole(x, y0, .025, .02, .02, tint=None)


def cobra(t):                                                # Boitatá: enrolada no que sobrou
    def scales(k=1.):
        def f(s, side, d):
            a, b = s * 17 / k + side * 2.6, s * 17 / k - side * 2.6
            return .035 * k * np.maximum(np.abs(np.sin(a)) * np.abs(np.sin(b)), 0) ** .6 * (1 - d * d * .6) - .012
        return f
    ring = lambda rx, ry, y, r, z, a0, a1: [(rx * math.cos(a), y + ry * math.sin(a), r, z + .1 * (1 - math.sin(a))) for a in np.linspace(a0, a1, 40)]
    t.tube(ring(1.02, .26, -.7, .21, .04, 0, math.tau), MOSS, .01, 1, scales())
    t.tube(curve([(.98, -.62, .17, .14), (1.2, -.36, .11, .14), (1.16, -.06, .07, .12), (1.24, .16, .02, .1)]), MOSS, .01, 1, scales(.8))
    t.tube(ring(.74, .22, -.42, .2, .16, 0, math.tau), MOSS, .01, 1, scales())
    t.tube(curve([(-.6, -.36, .2, .22), (-.3, -.22, .2, .34), (.3, -.14, .2, .32), (.52, .12, .18, .26), (.3, .38, .17, .3), (.02, .42, .19, .36)]), MOSS, .01, 1, scales())
    for s, x in ((1, -.95), (1, -.62), (-1, .9), (-1, 1.12)):
        t.tube(curve([(x, -.2, .09, .0), (x + s * .09, .14, .1, .03), (x - s * .05, .44, .06, .04), (x + s * .06, .78, .01, .02)]), FIRE, .015, .7)
    P = lambda u, v: (-.14 + u, .42 + v)                     # a cabeça, de frente
    t.ball(*P(0, .22), .5, .3, .42, .36, tint=MOSS, k=.05)
    for s in (1, -1):
        t.ball(*P(s * .36, .1), .24, .22, .32, .34, a=s * .5, tint=MOSS, k=.06)
        t.tube(curve([(*P(s * .08, .3), .05, .7), (*P(s * .28, .4), .06, .72), (*P(s * .48, .3), .04, .58)]), MOSS, .03)
        t.ball(*P(s * .28, .27), .1, .085, .14, .64, tint=FIRE, k=.01); t.hole(*P(s * .28, .27), .02, .08, .08)
        t.hole(*P(s * .07, .16), .025, .02, .1)
    t.hole(*P(0, -.16), .36, .3, .5); t.c = np.where(((((XX + .14) / .33) ** 2 + ((YY - .26) / .27) ** 2) < 1)[..., None], np.array([96, 16, 14], np.float32), t.c)
    t.tube([(*P(.38 * math.cos(a), -.14 + .31 * math.sin(a)), .06, .52 + .06 * math.sin(a)) for a in np.linspace(0, math.tau, 36)], MOSS, .02)
    for s in (1, -1):
        t.tube(curve([(*P(s * .2, .1), .055, .56), (*P(s * .23, -.08), .04, .62), (*P(s * .17, -.28), .006, .6)]), BONE, .008)
        t.tube([(*P(s * .16, -.4), .035, .5), (*P(s * .15, -.26), .006, .5)], BONE, .008)
    t.tube(curve([(*P(0, -.24), .045, .4), (*P(.02, -.42), .035, .6), (*P(-.02, -.6), .03, .58)]), RED, .01)
    for s in (1, -1): t.tube(curve([(*P(-.02, -.6), .026, .58), (*P(s * .07, -.7), .02, .54), (*P(s * .15, -.72), .008, .5)]), RED, .01)


def dupla(t):                                                # Dois Cabras: ninguém contou a eles que acabou
    for x, y, k, z in ((-.62, -.2, .5, .06), (.62, -.2, .5, .06)):
        t.ball(x, -1.05, .66, .36, .24, tint=WOOD, k=.04)
        for i in range(7): u = x - .42 + i * .14; t.tube([(u, -.96 + .16 * i / 7 * (1 if x < 0 else -1), .042, .24), (u, -.8 + .16 * i / 7 * (1 if x < 0 else -1), .026, .24)], GOLD, .008)
        t.tube(curve([(x - .36, -.72, .1, .2), (x, -.86, .13, .28), (x + .36, -.72, .1, .2)]), RED, .02, 1, lambda s, side, d: .015 * np.sin(side * 7 + s * 6))
        t.skull(x, y, k, z)
        P = lambda u, v: (x + u * k, y + v * k)
        t.plate([P(*p) for p in curve([(-1.42, .42), (-1.12, 1.22), (-.6, 1.66), (0, 1.76), (.6, 1.66), (1.12, 1.22), (1.42, .42), (.8, .62), (0, .7), (-.8, .62), (-1.42, .42)])], .3, .24, .14, tint=WOOD)
        t.tube([(*P(u, v), .035, .5) for u, v in curve([(-1.34, .56), (-.8, .78), (0, .86), (.8, .78), (1.34, .56)])], GOLD, .01)
        for i in range(-6, 7): u = i * .19; t.ball(*P(u, 1.0 - abs(u) * .1), .02, .02, .03, .52, tint=GOLD)
        for u, v, q in ((-.6, 1.24, .15), (0, 1.34, .2), (.6, 1.24, .15)):
            c, n = P(u, v), 8
            t.plate([(c[0] + (q if i % 2 == 0 else q * .42) * k * 1.1 * math.sin(i * math.pi / n), c[1] + (q if i % 2 == 0 else q * .42) * k * 1.1 * math.cos(i * math.pi / n)) for i in range(2 * n)], .07, .52, .05, tint=BONE)


def fole(t):                                                 # a sanfona que não quer calar
    n = 9
    for i in range(n):
        a0 = (i / (n - 1) - .5) * 1.0
        x, y = 1.72 * math.sin(a0), -1.5 + 1.72 * math.cos(a0)
        dx, dy = math.sin(a0), math.cos(a0)
        p = [(x - dx * .56, y - dy * .56 + .0, .085, .16), (x + dx * .5, y + dy * .5, .11, .2)]
        t.tube(p, RED if i % 2 else COAL, .006, 1.4)
        for q in (0, 1): t.ball(p[q][0], p[q][1], .075, .06, .1, .24, a=-a0, tint=GOLD, k=.01)
    for s in (1, -1):
        a = s * .3
        Q = lambda u, v: (s * 1.03 + (u * math.cos(a) + v * math.sin(a)), -.12 + (-u * math.sin(a) + v * math.cos(a)))
        t.plate([Q(*p) for p in ((-.2, -.72), (.24, -.72), (.24, .72), (-.2, .72))], .34, .06, .05, tint=WOOD)
        if s < 0:
            for i in range(9): t.plate([Q(*p) for p in ((-.18, -.66 + i * .147), (.1, -.66 + i * .147), (.1, -.53 + i * .147), (-.18, -.53 + i * .147))], .06, .4, .02, tint=BONE)
            for i in (0, 1, 3, 4, 5, 7): t.plate([Q(*p) for p in ((-.06, -.57 + i * .147), (.12, -.57 + i * .147), (.12, -.49 + i * .147), (-.06, -.49 + i * .147))], .07, .45, .02, tint=COAL)
        else:
            for i in range(8):
                for j in range(3): t.ball(*Q(-.1 + j * .12, -.56 + i * .16 + j * .03), .035, .035, .05, .4, tint=BONE, k=.005)
        for i in range(4):                                   # a mão de osso, por cima
            y0 = .3 - i * .2
            pts = [Q(.34, y0 * .7), Q(.2, y0 + .05), Q(.0, y0 + .04), Q(-.14, y0 - .04)] if s > 0 else [Q(-.32 + .0, y0 * .7), Q(-.2, y0 + .05), Q(-.0, y0 + .04), Q(.12, y0 - .04)]
            zs = (.42, .58, .58, .5)
            for q in range(3):
                (x0, y1), (x1, y2) = pts[q], pts[q + 1]
                t.tube([(x0 + (x1 - x0) * u, y1 + (y2 - y1) * u, .036 - .012 * math.sin(u * math.pi), zs[q] + (zs[q + 1] - zs[q]) * u) for u in (0, .25, .5, .75, 1)], BONE, .008)
                t.ball(x1, y2, .043, .043, .05, zs[q + 1], tint=BONE, k=.01)
        bx = Q(.42 if s > 0 else -.42, -.1)
        for q in (-.05, .05): t.tube([(bx[0], bx[1] + q, .05, .34), (s * 1.34, -.62 + q * 2, .06, .2)], BONE, .01)
    t.skull(0, .1, .36, .3)


def arquejo(t):                                             # sapo + terra rachada
    sapo(t)
    keep = (np.abs(t.c - TINT[MOSS]).sum(2) < 60)
    t.c = np.where(keep[..., None], TINT[CLAY], t.c)
    t.crack(.27, .035, .1, .1, 5, FIRE, gaussian_filter(keep.astype(np.float32), 3))


def bumba(t):                                                # caveira de boi + renda
    n = 14
    for i in range(n):
        a = i * math.tau / n; b, m = a + math.tau / n, a + math.pi / n
        for q, r in ((.52, .02), (.8, .022), (1.06, .026)):
            E = lambda ang, k: (q * k * 1.24 * math.cos(ang), q * k * math.sin(ang) - .02)
            t.tube(curve([(*E(a, 1), r, .05), (*E(m, .84), r, .05), (*E(b, 1), r, .05)], 5), BONE, .008)
            t.ball(*E(a, 1), .042, .042, .06, .04, tint=BONE, k=.008); t.hole(*E(a, 1), .018, .018, .05)
            if q > .6: t.tube([(*E(m + .17 * math.cos(w), .93 + .05 * math.sin(w)), .013, .05) for w in np.linspace(0, math.tau, 12)], BONE, .006)
        t.tube([(0, 0, .016, .05), (1.4 * math.cos(a), 1.1 * math.sin(a), .016, .05)], BONE, .006)
    for s in (1, -1):
        t.tube(curve([(s * .28, .36, .15, .3), (s * .68, .42, .15, .34), (s * 1.04, .56, .115, .36), (s * 1.14, .84, .06, .36), (s * 1.0, 1.02, .012, .34)]), COAL, .03, 1, lambda u, side, d: .016 * np.sin(u * 46) * (u < .62))
        t.ball(s * .4, .2, .2, .09, .16, .14, a=-s * .4, tint=BONE)
    t.ball(0, .3, .45, .4, .44, .12, tint=BONE); t.ball(0, .02, .36, .4, .42, .16, tint=BONE, k=.1)
    t.tube([(0, .1, .3, .3), (0, -.4, .22, .26), (0, -.78, .24, .24)], BONE, .08); t.ball(0, -.84, .27, .17, .3, .2, tint=BONE, k=.06)
    for s in (1, -1):
        t.tube(curve([(s * .1, .24, .05, .54), (s * .28, .3, .06, .54), (s * .44, .2, .05, .42)]), BONE, .04)
        t.hole(s * .28, .1, .13, .12, .46, s * .4); t.ball(s * .27, .1, .05, .05, .08, .24, tint=RED, k=.01)
        t.hole(s * .1, -.7, .06, .17, .4, -s * .25); t.cut([(s * .2, -.05), (s * .13, -.45)], .035, .09)
    for i in range(8):                                       # a flor da renda, riscada na testa
        a = i * math.tau / 8
        t.cut([(.02 * math.cos(a), .42 + .02 * math.sin(a)), (.13 * math.cos(a + .28), .42 + .13 * math.sin(a + .28)), (.19 * math.cos(a), .42 + .19 * math.sin(a)), (.13 * math.cos(a - .28), .42 + .13 * math.sin(a - .28)), (.02 * math.cos(a), .42 + .02 * math.sin(a))], .016, .05, RED)
    for y in (-.1, -.2, -.3, -.4): t.cut([(-.09, y + .04), (0, y - .02), (.09, y + .04)], .018, .05, RED)


def labirinto(t):                                            # cobra + labirinto
    way = [(1.24, -.98), (-1.12, -.88), (-1.14, .84), (1.12, .84), (1.12, -.5), (-.74, -.5), (-.74, .46), (.76, .46), (.76, -.05), (.06, -.05)]
    pts = []
    for (a, b), (c, d) in zip(way, way[1:]):                  # quinas moles
        n = math.hypot(c - a, d - b); q = min(.16, n / 2.5) / n
        pts += [(a + (c - a) * u, b + (d - b) * u) for u in np.linspace(q, 1 - q, 5)]
    full = [(x, y, .03 + .145 * min(1, i / 9), .1 + .0015 * i) for i, (x, y) in enumerate(pts)]
    a = lambda s, side: (np.abs(((s * 3.4) % 1) - .5) * 2 + np.abs(side) * .9)
    sk = lambda s, side, d: .022 * np.abs(np.sin(s * 20 + side * 2.4) * np.sin(s * 20 - side * 2.4)) ** .6 - .018 * (np.abs(a(s, side) - .8) < .07)
    t.tube(full, WOOD, .01, 1, sk, (lambda s, side: (a(s, side) < .8) * .9, RED))
    x, y = -.16, -.04                                         # a cabeça, vista de cima
    t.plate([(x + u, y + v) for u, v in curve([(.26, .12), (.08, .27), (-.14, .25), (-.38, .1), (-.44, 0), (-.38, -.1), (-.14, -.25), (.08, -.27), (.26, -.12), (.26, .12)])], .34, .2, .22, tint=RED)
    for s in (1, -1):
        t.tube(curve([(x + .1, y + s * .15, .03, .44), (x - .1, y + s * .15, .035, .47), (x - .3, y + s * .06, .02, .4)]), WOOD, .02)
        t.ball(x - .12, y + s * .14, .08, .055, .09, .5, tint=GOLD, k=.006); t.cut([(x - .19, y + s * .14), (x - .05, y + s * .14)], .018, .06, COAL)
        t.cut([(x + .2, y + s * .02), (x + .02, y + s * .08), (x - .2, y + s * .02)], .018, .05, COAL); t.hole(x - .37, y + s * .03, .015, .012, .05)
        t.tube(curve([(x - .42, y, .024, .24), (x - .49, y + s * .01, .02, .2), (x - .52, y + s * .08, .008, .16)]), RED, .005)


def espelho(t):                                              # caveira de cangaceiro + carta de baralho
    for i in range(28):
        a = (i + .5) * math.tau / 28
        t.tube([(.3 * math.cos(a), .3 * math.sin(a), .02, .03), (1.5 * math.cos(a), 1.5 * math.sin(a), .1, .05)], RED if i % 2 else WOOD, .006, .6)
    x, y, k, z = 0, .34, .5, .12
    P = lambda u, v: (x + u * k, y + v * k)
    t.skull(x, y - .02, k, z, jaw=False)
    t.plate([P(*p) for p in curve([(-2.1, .28), (-1.5, .98), (-.8, 1.36), (0, 1.44), (.8, 1.36), (1.5, .98), (2.1, .28), (1.1, .56), (0, .66), (-1.1, .56), (-2.1, .28)])], .26, .3, .13, tint=COAL)
    t.tube([(*P(u, v), .026, .52) for u, v in curve([(-1.9, .4), (-1.1, .68), (0, .78), (1.1, .68), (1.9, .4)])], GOLD, .008)
    for u, v, q in ((-.86, 1.0, .2), (0, 1.1, .27), (.86, 1.0, .2)):
        c = P(u, v); t.plate([(c[0] + (q if i % 2 == 0 else q * .4) * k * math.sin(i * math.pi / 8), c[1] + (q if i % 2 == 0 else q * .4) * k * math.cos(i * math.pi / 8)) for i in range(16)], .06, .54, .04, tint=GOLD)
    up = 1 / (1 + np.exp(-(YY * 90).clip(-40, 40)))
    h, c = t.h.copy(), t.c.copy()
    t.h = h * up + h[::-1, ::-1] * (1 - up); t.c = c * up[..., None] + c[::-1, ::-1] * (1 - up[..., None])
    for s in (1, -1):
        t.tube([(s * .36, 0, .05, .22), (s * 1.4, 0, .05, .1)], COAL, .01)
        for i in range(8): q = s * (.44 + i * .12); t.tube([(q, -.075, .035, .2), (q, .05, .035, .2), (q, .1, .012, .2)], GOLD, .006)
    t.cut([(-.36, 0), (-.1, .02), (.1, -.02), (.36, 0)], .03, .16, COAL)


def carranca(t):                                             # carranca do São Francisco + sanfona
    for s in (1, -1):
        for i in range(7):                                   # a juba é o fole
            x = .64 + i * .115
            t.tube(curve([(s * (x - .06), .96 - i * .05, .06, .3 - i * .03), (s * (x + .06), .2, .085, .36 - i * .035), (s * x, -.98 + i * .03, .06, .3 - i * .03)]), (RED, COAL)[i % 2], .006, 1.2)
    t.plate(curve([(-.62, .98), (0, 1.06), (.62, .98), (.74, .3), (.7, -.4), (.6, -.98), (0, -1.06), (-.6, -.98), (-.7, -.4), (-.74, .3), (-.62, .98)]), .3, .08, .3, tint=WOOD)
    for s in (1, -1):
        t.ball(s * .36, .36, .27, .24, .24, .3, tint=BONE, k=.02); t.ball(s * .33, .34, .13, .13, .12, .5, tint=RED, k=.01); t.hole(s * .33, .34, .06, .06, .14)
        t.tube(curve([(s * .06, .42, .1, .5), (s * .3, .68, .12, .54), (s * .62, .66, .1, .46), (s * .74, .84, .06, .4), (s * .6, .94, .05, .4), (s * .52, .84, .035, .42)]), COAL, .02)
        t.tube(curve([(s * .1, .1, .045, .5), (s * .36, .1, .05, .46), (s * .6, .22, .035, .4)]), WOOD, .02)
        t.ball(s * .19, -.04, .15, .11, .3, .4, tint=RED, k=.03); t.hole(s * .19, -.09, .07, .05, .2)
    t.tube([(0, .52, .07, .5), (0, .05, .13, .54)], RED, .04); t.ball(0, -.03, .15, .14, .34, .42, tint=RED, k=.04)
    m, d = t.within([(-.62, -.24), (.62, -.24), (.56, -.88), (-.56, -.88)]); d = (d / .05).clip(0, 1)
    t.h = np.where(m, t.h * (1 - d) + .12 * d, t.h); t.c = np.where((d > .3)[..., None], TINT[COAL] * .6, t.c)
    t.tube([(-.62, -.2, .06, .44), (0, -.17, .07, .54), (.62, -.2, .06, .44)], RED, .02); t.tube([(-.56, -.9, .06, .44), (0, -.95, .07, .5), (.56, -.9, .06, .44)], RED, .02)
    for i in range(9):                                       # os dentes são o teclado
        x = -.5 + i * .125
        for y0, y1, z in ((-.26, -.5, .42), (-.86, -.62, .4)): t.plate([(x - .056, y0), (x + .056, y0), (x + .05, y1), (x - .05, y1)], .1, z - abs(x) * .2, .03, tint=BONE)
        if i < 8 and i not in (2, 6): t.plate([(x + .032, -.25), (x + .094, -.25), (x + .09, -.4), (x + .036, -.4)], .09, .46 - abs(x) * .2, .02, tint=COAL)
    for s in (1, -1): t.tube(curve([(s * .55, -.28, .06, .5), (s * .57, -.5, .05, .56), (s * .5, -.72, .01, .54)]), BONE, .01)


def mortalha(t):                                             # coruja rasga-mortalha + escamas e círculos
    size = .19
    row = np.floor(-YY / size * 1.25); best = np.full((H, W), -1., np.float32); line = np.zeros((H, W), np.float32)
    for q in (0, 1, 2):                                      # penas em fileira, uma por cima da outra
        rw = row - q
        cx = (np.floor(XX / size + (rw % 2) * .5) + .5 - (rw % 2) * .5) * size
        dy = -YY - (rw + .2) * size / 1.25
        d = np.hypot((XX - cx) / (size * .56), np.where(dy > 0, dy / (size * 1.3), 0))
        h = np.where(d < 1, .1 + .1 * (dy / size).clip(0, 1.4) + .05 * (1 - d * d), -1)
        up = h > best
        line = np.where(up, np.maximum((np.abs(d - .72) < .06) * 1., (np.abs(XX - cx) < .008) * (d < .7)), line); best = np.maximum(best, h)
    m, d = t.within(curve([(0, .3), (.5, .5), (.98, .98), (1.32, .8), (1.28, .1), (1.0, -.5), (.52, -.72), (.24, -.96), (0, -1.02), (-.24, -.96), (-.52, -.72), (-1.0, -.5), (-1.28, .1), (-1.32, .8), (-.98, .98), (-.5, .5), (0, .3)]))
    body = .2 * np.exp(-(XX / .36) ** 2)
    t.add(np.where(m, (best - line * .03 + body) * (d / .05).clip(0, 1) ** .4, -1), COAL, .01)
    t.c += (TINT[GOLD] - t.c) * (line * m)[..., None] * .85
    t.ball(0, .42, .62, .5, .34, .2, tint=COAL, k=.05)
    for s in (1, -1):
        t.tube(curve([(s * .06, .42, .06, .5), (s * .3, .78, .09, .5), (s * .56, 1.02, .02, .4)]), COAL, .03)
        x, y = s * .28, .42
        g = np.hypot(XX - x, YY - y)
        t.add(np.where(g < .3, .5 + .03 * np.cos(g * 96) - g * .1, -1), COAL, .01); t.c += (TINT[GOLD] - t.c) * ((g < .3) * (np.cos(g * 96) > .1))[..., None] * .85
        t.ball(x, y, .11, .11, .14, .5, tint=RED, k=.01); t.hole(x, y, .045, .045, .1)
        for u in (-.09, 0, .09): t.tube(curve([(s * .2 + u * .6, -.84, .05, .3), (s * .2 + u, -.96, .045, .34), (s * .2 + u * 1.2, -1.04, .01, .26)]), GOLD, .01)
    t.tube(curve([(0, .44, .075, .52), (0, .28, .07, .66), (0, .08, .008, .6)]), GOLD, .02)


def mandacaru(t):                                            # mandacaru + mão, com raiz de raio
    t.ball(.78, .62, .3, .3, .05, .03, tint=BONE, k=.005)
    ribs = lambda s, side, d: .03 * np.cos(side * 9.5) + .006 * np.sin(s * 50)
    for pts in ([(-.3, -.3, .2, .2), (-.62, -.02, .13, .2), (-.86, .12, .12, .18), (-.9, .4, .1, .16)], [(-.2, -.1, .16, .24), (-.32, .32, .135, .24), (-.36, .62, .125, .22), (-.38, .86, .1, .2)], [(0, -.1, .17, .28), (0, .36, .145, .28), (.02, .7, .135, .26), (.02, .94, .1, .24)],
                [(.2, -.1, .16, .24), (.32, .3, .135, .24), (.37, .54, .125, .22), (.4, .76, .1, .2)], [(.28, -.22, .15, .2), (.56, .06, .12, .2), (.68, .24, .11, .18), (.72, .42, .09, .16)]):
        q = curve(pts)
        t.tube(q, MOSS, .03, 1, ribs)
        for i in range(3, len(q) - 3, 4):
            (x, y, r, z), (u, v, *_ ) = q[i], q[i + 1]
            a = math.atan2(v - y, u - x)
            for s in (-1, -.35, .35, 1):
                bx, by = x - math.sin(a) * r * s * .92, y + math.cos(a) * r * s * .92
                t.tube([(bx, by, .014, z + r * math.sqrt(1.02 - (s * .92) ** 2)), (bx - math.sin(a) * s * .1 + .02, by + math.cos(a) * s * .1 + .04, .003, z + r * 1.1)], BONE, .003)
    t.ball(0, -.24, .42, .38, .4, .1, tint=MOSS, k=.08)
    t.ball(0, -.22, .27, .15, .12, .44, tint=BONE, k=.01); t.ball(0, -.22, .12, .12, .08, .52, tint=RED, k=.005); t.hole(0, -.22, .03, .1, .1)
    for s in (1, -1): t.tube(curve([(-.3, -.22, .03, .46), (0, -.22 + s * .17, .045, .54), (.3, -.22, .03, .46)]), MOSS, .01)
    m = YY < -.5 + .03 * np.sin(XX * 5)
    t.add(np.where(m, .2 + noise(3, 30) * .008, -1), CLAY, .02); t.crack(.24, .03, .1, .1, 7, COAL, m * 1.)
    for pts in ([(0, -.5), (.08, -.68), (-.06, -.74), (.04, -1.05)], [(-.12, -.52), (-.4, -.66), (-.36, -.78), (-.74, -.9), (-.8, -1.05)], [(.12, -.52), (.42, -.64), (.4, -.78), (.8, -.86), (.92, -1.05)]):
        g = (1 - t._tube([(x, y, .04, 0) for x, y in pts])[0]).clip(0); t.h -= g * .16; t.c += (TINT[FIRE] - t.c) * (g[..., None] * 1.8).clip(0, 1); t.glow = np.maximum(getattr(t, "glow", 0), g)


def tatu(t):                                                 # tatu-bola + espiral
    pts = []
    for u in np.linspace(0, 1, 110):
        a = -.5 + u * math.tau * 2.1
        q = .14 + .74 * u
        pts.append((q * 1.12 * math.cos(a) - .06, q * .98 * math.sin(a), .07 + .13 * u, .34 - .2 * u))
    t.tube(pts, CLAY, .01, 1, lambda s, side, d: -.05 * (np.abs(((s * 5) % 1) - .5) < .07) + .012 * np.cos(side * 12) * (d < .9), (lambda s, side: ((s * 5) % 2 < 1) * .75, COAL))
    x, y, r, z = pts[-1]
    t.tube(curve([(x, y, .2, .16), (x + .1, y + .26, .17, .22), (x + .06, y + .5, .1, .24), (x - .08, y + .7, .045, .22)]), WOOD, .04)
    for q in (.0, .16): t.ball(x + .16 - q * 1.5, y + .2 + q * .2, .07, .15, .16, .26, a=.4, tint=WOOD, k=.01)
    t.ball(x - .02, y + .42, .035, .035, .05, .33, tint=RED, k=.004)
    for i in range(3): t.tube([(x + .14, y - .2 - i * .11, .045, .16), (x + .3, y - .28 - i * .12, .008, .1)], BONE, .008)
    t.ball(pts[0][0], pts[0][1], .13, .13, .14, .3, tint=RED, k=.02); t.hole(pts[0][0], pts[0][1], .03, .1, .1)


def brasa(t):                                                # caveira + fogo
    fogo(t)


def sineiro(t):                                              # sino + ondas do som
    for i in range(6): q = .5 + i * .17; t.tube([(q * 1.15 * math.cos(a), -.1 + q * math.sin(a), .026, .03) for a in np.linspace(0, math.tau, 60)], RED if i % 2 else GOLD, .006)
    sino(t)


def bruxa(t):                                                # mariposa + olhos
    for s in (1, -1):
        for pts, z in (([(.1, -.02), (.6, -.1), (.98, -.28), (.94, -.66), (.66, -.98), (.38, -.7), (.12, -.34)], .06), ([(.08, .2), (.42, .62), (.98, 1.0), (1.32, .92), (1.26, .46), (1.04, .06), (.6, -.12), (.1, -.06)], .14)):
            p = [(s * x, y) for x, y in curve([*pts, pts[0]])]
            t.plate(p, .12, z, .06, tint=WOOD)
            m, d = t.within(p)
            t.h -= .03 * m * (np.abs((d * 9) % 1 - .5) < .1) * (d < .24); t.c += (TINT[COAL] - t.c) * (m * (np.abs((d * 9) % 1 - .5) < .22) * (d < .24))[..., None] * .8
        for x, y, r, z in ((.86, .48, .25, .26), (.62, -.46, .19, .18)):
            for q, c in ((1, COAL), (.78, GOLD), (.56, COAL), (.36, RED)): t.ball(s * x, y, r * q, r * q, .05, z + .04 * (1 - q), tint=c, k=.004)
            t.hole(s * x, y, r * .1, r * .3, .08)
        for a, b in (((.16, .1), (.6, .3)), ((.16, .04), (.72, .04)), ((.16, -.12), (.42, -.28))): t.cut([(s * a[0], a[1]), (s * b[0], b[1])], .02, .05, COAL)
        t.tube(curve([(s * .06, .6, .025, .3), (s * .2, .86, .02, .24), (s * .46, 1.0, .012, .2)]), COAL, .01)
        for i in range(6): t.tube([(s * (.1 + i * .055), .7 + i * .045, .012, .25), (s * (.06 + i * .06), .8 + i * .045, .004, .22)], COAL, .004)
    t.tube([(0, .1, .17, .24), (0, -.3, .16, .24), (0, -.96, .05, .16)], COAL, .02, 1, lambda s, side, d: .02 * np.sin(s * 44), (lambda s, side: (np.sin(s * 44) > .3) * .9, GOLD))
    t.skull(0, .34, .34, .28)


def perere(t):                                               # Saci + vento
    for i in range(9):
        a0 = i * math.tau / 9
        t.tube([(q * 1.25 * math.cos(a0 + 1.7 * (1.2 - q)), q * math.sin(a0 + 1.7 * (1.2 - q)), .02 + .1 * (q - .3) * 1.1, .04 + .05 * q) for q in np.linspace(.32, 1.25, 26)], (WOOD, IRON, COAL)[i % 3], .008, 1, lambda s, side, d: .012 * np.cos(side * 9))
    t.skull(0, -.2, .6, .16, eyes=FIRE)
    t.plate(curve([(-.56, .06), (-.6, .4), (-.36, .8), (.1, 1.02), (.62, .94), (.96, .62), (.92, .46), (.66, .56), (.54, .34), (.56, .06), (0, .2), (-.56, .06)]), .34, .34, .26, tint=RED)
    t.tube(curve([(-.58, .05, .075, .58), (0, .19, .085, .68), (.58, .05, .075, .58)]), RED, .01, 1, lambda s, side, d: .012 * np.sin(s * 40 + side * 3))
    t.cut(curve([(.1, .92), (.3, .7), (.34, .4)]), .03, .07, COAL); t.cut(curve([(-.2, .8), (-.06, .6), (-.08, .36)]), .026, .06, COAL)
    t.tube(curve([(.1, -.6, .03, .5), (.42, -.72, .03, .5), (.66, -.7, .03, .46)]), WOOD, .008); t.ball(.72, -.6, .1, .13, .18, .4, tint=WOOD, k=.02); t.hole(.72, -.52, .065, .04, .1, tint=FIRE)


def radiola(t):                                              # rádio + chiado
    xs = np.linspace(-1.3, 1.3, 60); rnd = np.random.default_rng(5)
    for i in range(5):
        t.tube([(x, .98 - i * .1 + .16 * math.exp(-(x * 1.6) ** 2) * abs(math.sin(x * (8 + i) + i)) + .015 * rnd.random(), .02, .05) for x in xs], GOLD if i % 2 else BONE, .005)
    t.tube([(.7, .5, .035, .2), (1.06, .84, .026, .2), (.98, .9, .024, .2), (1.24, 1.03, .012, .2)], IRON, .006)
    t.plate(curve([(-1.16, -.96), (-1.2, .3), (-1.0, .56), (0, .62), (1.0, .56), (1.2, .3), (1.16, -.96), (0, -1.0), (-1.16, -.96)]), .3, .08, .16, tint=WOOD)
    for s in (1, -1):
        for q, c, z in ((.36, COAL, .36), (.3, GOLD, .38), (.23, COAL, .4), (.13, RED, .42)): t.ball(s * .58, .12, q, q, .07, z, tint=c, k=.004)
        t.hole(s * .58, .12, .03, .09, .1)
        for i in range(16): a = i * math.tau / 16; t.cut([(s * .58 + .31 * math.cos(a), .12 + .31 * math.sin(a)), (s * .58 + .35 * math.cos(a), .12 + .35 * math.sin(a))], .012, .05)
        t.tube(curve([(s * .12, .34, .07, .46), (s * .5, .5, .09, .5), (s * .98, .52, .05, .42)]), COAL, .02)
    t.plate([(-.08, .1), (0, .32), (.08, .1)], .1, .36, .05, tint=RED)
    lip = curve([(-1.0, -.34), (0, -.26), (1.0, -.34), (.84, -.84), (0, -.76), (-.84, -.84), (-1.0, -.34)])
    m, d = t.within(lip); d = (d / .05).clip(0, 1); t.h = np.where(m, t.h * (1 - d) + .12 * d, t.h); t.c = np.where((d > .3)[..., None], TINT[COAL] * .6, t.c)
    for i in range(12):
        x = -.88 + i * .16
        t.tube([(x, -.31, .055, .34), (x * .98, -.5 - .05 * (i % 2), .012, .32)], BONE, .008); t.tube([(x * .86, -.8, .05, .34), (x * .86, -.63, .012, .32)], BONE, .008)
    t.tube([(x, y, .045, .38) for x, y in lip], IRON, .01)


def bode(t):                                                 # bode + triângulo de ferro
    c = [(-1.2, -.94), (0, 1.0), (1.2, -.94)]
    for k, tint in ((1, IRON), (.76, RED)):
        p = [(x * k, (y + .3) * k - .3) for x, y in c]
        t.tube([(*q, .07 * k, .1) for q in (*p, p[0])], tint, .01, 1, lambda s, side, d: .008 * np.sin(s * 70))
    for s in (1, -1):
        t.tube(curve([(s * .16, .24, .12, .34), (s * .4, .66, .12, .34), (s * .82, .8, .1, .32), (s * 1.12, .5, .085, .3), (s * 1.08, .12, .065, .3), (s * .84, .02, .045, .32), (s * .8, .22, .015, .32)]), COAL, .02, 1, lambda u, side, d: .022 * np.sin(u * 42))
        t.tube(curve([(s * .28, .1, .1, .26), (s * .58, -.02, .1, .24), (s * .8, -.2, .02, .2)]), WOOD, .03)
    t.ball(0, .12, .36, .34, .4, .16, tint=BONE); t.tube([(0, .05, .27, .3), (0, -.36, .19, .3), (0, -.62, .17, .28)], BONE, .06)
    for s in (1, -1):
        t.tube(curve([(s * .08, .2, .045, .54), (s * .24, .26, .055, .54), (s * .36, .12, .04, .44)]), BONE, .03)
        t.hole(s * .23, .08, .11, .1, .4, s * .4); t.ball(s * .22, .08, .055, .04, .08, .28, tint=FIRE, k=.006); t.cut([(s * .18, .08), (s * .26, .08)], .014, .04, COAL)
        t.hole(s * .075, -.56, .04, .09, .26, -s * .4)
    for i in range(7): x = (i - 3) * .06; t.tube(curve([(x, -.7, .04, .3), (x * 1.3 + .02, -.88, .034, .28), (x * .6, -1.05, .008, .2)]), WOOD, .008)
    t.plate([(.1 * math.sin(i * math.pi / 5) * (1 if i % 2 == 0 else .4), .3 + .1 * math.cos(i * math.pi / 5) * (1 if i % 2 == 0 else .4)) for i in range(10)], .04, .54, .03, tint=RED)


def rendeira(t):                                             # aranha + renda de bilro
    n = 16
    for i in range(n):
        a = i * math.tau / n; b, m = a + math.tau / n, a + math.pi / n
        t.tube([(0, 0, .012, .04), (1.5 * math.cos(a), 1.15 * math.sin(a), .014, .04)], BONE, .005)
        for q in (.5, .72, .94, 1.14):
            E = lambda ang, k: (q * k * 1.16 * math.cos(ang), q * k * math.sin(ang))
            t.tube(curve([(*E(a, 1), .016, .04), (*E(m, .88), .016, .04), (*E(b, 1), .016, .04)], 4), BONE, .005)
        t.ball(.94 * 1.16 * math.cos(a), .94 * math.sin(a), .035, .035, .05, .03, tint=RED if i % 2 else BONE, k=.005)
    hair = lambda s, side, d: .012 * np.sin(s * 90 + side * 20)
    for s in (1, -1):
        for p in ([(.1, .24), (.44, .76), (.62, .98)], [(.14, .16), (.7, .5), (1.12, .74)], [(.14, .04), (.74, .08), (1.18, -.3)], [(.12, -.04), (.6, -.3), (.86, -.96)]):
            (x0, y0), (x1, y1), (x2, y2) = p
            t.tube([(s * x0, y0, .06, .2), (s * x1, y1, .06, .44)], COAL, .01, 1, hair); t.tube([(s * x1, y1, .055, .44), (s * x2, y2, .02, .08)], COAL, .01, 1, hair)
            t.ball(s * x1, y1, .065, .065, .07, .43, tint=RED, k=.01)
        t.tube(curve([(s * .07, .3, .05, .34), (s * .13, .48, .05, .38), (s * .06, .62, .012, .34)]), COAL, .01)
    t.ball(0, -.36, .38, .46, .5, .16, tint=COAL, k=.03); t.ball(0, .14, .24, .22, .34, .18, tint=COAL, k=.03)
    t.ball(0, -.34, .15, .2, .08, .62, tint=RED, k=.004); t.hole(0, -.34, .05, .14, .1)
    for i in range(5): t.cut(curve([(-.26 + i * .02, -.1 - i * .15), (0, -.02 - i * .16), (.26 - i * .02, -.1 - i * .15)]), .014, .04, GOLD)
    for x, y, r in ((-.09, .24, .035), (.09, .24, .035), (-.035, .28, .045), (.035, .28, .045), (-.14, .18, .025), (.14, .18, .025)): t.ball(x, y, r, r, .05, .48, tint=FIRE, k=.004)


def goela(t):                                                # corneta + círculos de dente
    for i in range(18):
        a = i * math.tau / 18
        t.plate([(q * 1.14 * math.cos(a + w), q * math.sin(a + w)) for q, w in ((.8, -.15), (1.12, -.13), (1.22, 0), (1.12, .13), (.8, .15))], .12, .1, .05, tint=GOLD if i % 2 else RED)
    q = np.hypot(XX / 1.1, YY)
    t.add(np.where(q < .96, .34 - .36 * (1 - q / .96) ** .6 + .02 * np.cos(q * 60), -1), RED, .02)
    t.tube([(1.02 * math.cos(a), .93 * math.sin(a), .06, .3) for a in np.linspace(0, math.tau, 60)], GOLD, .01, 1, lambda s, side, d: .01 * np.sin(s * 50))
    for r, n, size, z in ((.88, 20, .3, .36), (.62, 15, .24, .26), (.38, 10, .17, .16)):
        for i in range(n):
            a = i * math.tau / n + r * 5
            P = lambda k, w: (k * 1.1 * math.cos(a + w), k * math.sin(a + w))
            t.tube(curve([(*P(r, 0), .062 * size / .24, z), (*P(r - size * .5, .06), .045 * size / .24, z + .12), (*P(r - size, .22), .006, z + .1)], 5), BONE, .01)
    t.ball(0, 0, .16, .15, .12, .06, tint=FIRE, k=.01); t.hole(0, 0, .035, .11, .1)


def louva(t):                                                # louva-a-deus + tubos do órgão
    for i in range(11):
        x = (i - 5) * .25; top = .98 - abs(i - 5) * .17
        t.tube([(x, -1.2, .1, .06), (x, top, .1, .06)], IRON if i % 2 else GOLD, .006); t.plate([(x - .06, -.62), (x, -.44), (x + .06, -.62), (x, -.68)], .02, .15, .03, tint=COAL); t.hole(x, -.6, .05, .06, .1)
    t.tube(curve([(0, .3, .1, .3), (0, -.2, .13, .3), (0, -.6, .2, .28), (0, -1.1, .22, .26)]), MOSS, .03, 1, lambda s, side, d: .02 * np.sin(s * 26) * (s > .7))
    for s in (1, -1):
        t.tube([(s * .08, .04, .06, .34), (s * .52, -.3, .085, .42)], MOSS, .02)
        t.tube(curve([(s * .52, -.3, .1, .42), (s * .66, .1, .1, .44), (s * .58, .52, .06, .42)]), MOSS, .02)
        t.tube(curve([(s * .58, .54, .05, .46), (s * .4, .3, .05, .52), (s * .3, -.06, .012, .5)]), MOSS, .01)
        for i in range(6): y = -.16 + i * .1; t.tube([(s * .58, y, .022, .5), (s * .47, y + .05, .003, .54)], BONE, .004)
        for y, v in ((-.42, -.72), (-.66, -1.0)): t.tube([(s * .14, y, .04, .3), (s * .7, y + .14, .035, .34)], MOSS, .01); t.tube([(s * .7, y + .14, .03, .34), (s * 1.12, v, .012, .16)], MOSS, .01)
        t.tube(curve([(s * .06, .86, .018, .36), (s * .3, 1.02, .014, .3), (s * .7, 1.0, .006, .24)]), MOSS, .006)
    t.plate(curve([(-.44, .78), (-.2, .86), (0, .82), (.2, .86), (.44, .78), (.3, .54), (.08, .28), (-.08, .28), (-.3, .54), (-.44, .78)]), .26, .3, .16, tint=MOSS)
    for s in (1, -1): t.ball(s * .33, .74, .16, .13, .2, .44, a=s * .5, tint=RED, k=.01); t.hole(s * .31, .73, .025, .04, .08); t.cut([(s * .02, .34), (s * .12, .46)], .016, .06, COAL)
    t.cut([(0, .78), (0, .5)], .014, .05, COAL)


def besouro(t):                                              # besouro + couro e corda da zabumba
    for i in range(20):
        a, b = i * math.tau / 20, (i + .5) * math.tau / 20
        t.tube([(1.24 * math.cos(a), 1.0 * math.sin(a), .035, .08), (.86 * math.cos(b), .72 * math.sin(b), .035, .12), (1.24 * math.cos(b * 2 - a), 1.0 * math.sin(b * 2 - a), .035, .08)], RED if i % 2 else BONE, .006)
    for k, r in ((1, .06), (.68, .05)): t.tube([(1.26 * k * math.cos(a), 1.02 * k * math.sin(a), r, .1) for a in np.linspace(0, math.tau, 60)], WOOD, .01, 1, lambda s, side, d: .01 * np.sin(s * 30 + side * 4))
    for s in (1, -1):
        for p in ([(.3, .28), (.7, .5), (.92, .84)], [(.4, -.04), (.88, .04), (1.14, -.16)], [(.36, -.34), (.74, -.56), (.86, -.94)]):
            for (x0, y0), (x1, y1), r in zip(p, p[1:], (.06, .045)): t.tube([(s * x0, y0, r, .3), (s * x1, y1, r * .7, .26)], COAL, .01)
            for u in (.3, .5, .7, .9): x, y = p[1][0] + (p[2][0] - p[1][0]) * u, p[1][1] + (p[2][1] - p[1][1]) * u; t.tube([(s * x, y, .016, .28), (s * (x + .08), y - .05, .003, .26)], COAL, .003)
    t.ball(0, -.3, .5, .64, .46, .16, tint=COAL, k=.02)
    m = ((XX / .47) ** 2 + ((YY + .3) / .61) ** 2 < 1) & (YY < .12)
    z = np.abs(((YY + np.abs(((XX * 6) % 2) - 1) * .1) * 5.4) % 1 - .5)
    t.h -= m * (z < .1) * .025; t.c += (TINT[GOLD] - t.c) * (m * (z < .15))[..., None] * .9
    t.cut([(0, .14), (0, -.92)], .03, .1, COAL)
    t.ball(0, .3, .42, .24, .42, .2, tint=RED, k=.02); t.ball(0, .56, .24, .16, .3, .22, tint=COAL, k=.02)
    t.tube(curve([(0, .6, .11, .42), (.02, .84, .085, .5), (-.02, 1.02, .02, .46)]), COAL, .03)
    for s in (1, -1):
        t.ball(s * .2, .54, .06, .055, .08, .4, tint=FIRE, k=.006); t.tube(curve([(s * .14, .66, .045, .34), (s * .34, .84, .045, .34), (s * .22, 1.0, .01, .32)]), COAL, .01)
        t.ball(s * .2, .32, .09, .07, .04, .56, a=s * .4, tint=GOLD, k=.006); t.hole(s * .2, .32, .035, .035, .06)


def arua(t):                                                 # sapo-boi + água parada
    for s in (1, -1):
        t.tube(curve([(s * .5, .5, .17, .3), (s * .9, .5, .16, .34), (s * 1.18, .68, .11, .34), (s * 1.14, .96, .05, .32), (s * .98, 1.04, .01, .3)]), COAL, .03, 1, lambda u, side, d: .018 * np.sin(u * 44) * (u < .7))
    t.ball(0, .06, .98, .5, .5, .06, tint=MOSS, k=.06)
    for s in (1, -1):
        t.ball(s * .48, .4, .32, .27, .42, .28, tint=MOSS, k=.08); t.ball(s * .5, .38, .21, .17, .28, .5, tint=FIRE, k=.01); t.hole(s * .5, .38, .035, .14, .1)
        t.tube(curve([(s * .16, .34, .06, .58), (s * .4, .57, .08, .7), (s * .66, .55, .07, .64), (s * .8, .36, .04, .5)]), MOSS, .03); t.hole(s * .12, .2, .04, .03, .14)
    skin = np.random.default_rng(6)
    for _ in range(90):
        x, y, r = skin.uniform(-1, 1), skin.uniform(-.2, .7), skin.uniform(.02, .055); i, j = int((1.05 - y) * R), int((x + 1.35) * R)
        if .2 < t.h[i, j] and math.hypot(abs(x) - .5, y - .38) > .25: t.ball(x, y, r, r * .9, r * .8, float(t.h[i, j]) - r * .1, tint=MOSS, k=.012)
    q = np.hypot(XX * .62, (YY + .16) * 1.5)
    water = YY < -.1 - .05 * np.cos(XX * 2.4)
    t.add(np.where(water, .36 + .05 * np.sin(q * 34) - (-.1 - YY).clip(0) * .06, -1), IRON, .02)
    t.c += (TINT[COAL] - t.c) * (water * (np.sin(q * 34) < -.2))[..., None] * .8
    for s in (1, -1): t.plate([(s * (.62 + .3 * math.cos(a)), -.72 + .13 * math.sin(a)) for a in np.linspace(.5, math.tau - .3, 24)], .06, .4, .03, tint=MOSS); t.cut([(s * .62, -.72), (s * .4, -.72)], .014, .05); t.cut([(s * .62, -.72), (s * .7, -.62)], .014, .05)


#          gravura -> figura, fundo, gasto (quanto menor, mais tinta saiu)
FIGURES = dict(roda=(tatu, COAL, .8), sapo=(arquejo, COAL, 1.1), fogo=(brasa, COAL, .9), sino=(sineiro, COAL, .8), vagalume=(bruxa, COAL, .9), serra=(mortalha, COAL, .9), redemoinho=(perere, COAL, .8),
               radio=(radiola, COAL, .7), dupla=(espelho, COAL, .6), cobra=(labirinto, COAL, .8), triangulo=(bode, COAL, .8), raio=(mandacaru, COAL, .8), fole=(carranca, COAL, .55), caixinha=(rendeira, COAL, .9),
               corneta=(goela, COAL, .8), tubos=(louva, COAL, .8), zabumba=(besouro, COAL, .8), sapoboi=(arua, COAL, .9), carro=(bumba, COAL, .8))


def carved(name):
    f, floor, wear = FIGURES[name]
    t = Talha(sum(map(ord, name)), floor, wear)
    f(t)
    return t.light()


if __name__ == "__main__":                                   # python3 tools/talha.py pasta [nomes]
    import sys
    from concurrent.futures import ProcessPoolExecutor
    names = sys.argv[2:] or list(FIGURES)
    with ProcessPoolExecutor(4) as pool:
        for n, im in zip(names, pool.map(carved, names)): im.save(f"{sys.argv[1]}/{n}.png")
