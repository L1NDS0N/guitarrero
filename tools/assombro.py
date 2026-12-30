"""As gravuras dos pedais: o sertão em traço abstrato, e do lado de lá. Terra rachada, renda que é teia, alma penada. Cada figura desenha numa pena com
fill, line e dot, de -1 a 1 (1,3 para os lados), y para cima. on: 1 o traço, 0 o fundo, 2 a brasa."""
import math

import numpy as np


def curve(pts, close=True, n=8):
    """Linha mole que passa por todos os pontos."""
    p = [tuple(map(float, v)) for v in pts]
    p = [p[-1], *p, p[0], p[1]] if close else [p[0], *p, p[-1]]
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for t in np.arange(n) / n:
            out.append(tuple(.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3) for i in (0, 1)))
    return out if close else [*out, p[-2]]


both = lambda half: [*half, *((-x, y) for x, y in reversed(half) if x)]
ring = lambda r, n=48, x=0, y=0, a=0.: [(x + r * math.cos(a + i * math.tau / n), y + r * math.sin(a + i * math.tau / n)) for i in range(n)]


class At:
    """A mesma pena, noutro lugar, tamanho e giro."""
    def __init__(self, c, x=0., y=0., k=1., a=0., flip=1):
        self.c, self.k = c, k
        self.f = lambda pts: [(x + k * (flip * u * math.cos(a) - v * math.sin(a)), y + k * (flip * u * math.sin(a) + v * math.cos(a))) for u, v in pts]
    def fill(self, pts, on=1): self.c.fill(self.f(pts), on)
    def line(self, pts, w=.06, on=1): self.c.line(self.f(pts), w * self.k, on)
    def dot(self, x, y, r, on=1): self.fill(ring(r, 28, x, y), on)


def skull(c, x=0., y=0., k=1., a=0., eyes=2, jaw=True, crack=True):
    c = At(c, x, y, k, a)
    c.fill(curve(both([(0, 1), (.48, .94), (.82, .62), (.88, .2), (.78, -.06), (.8, -.24), (.56, -.36), (.46, -.5), (.44, -.68), (0, -.72)])))
    for s in (1, -1):
        c.fill([(s * u, v) for u, v in curve([(.1, .0), (.36, .24), (.68, .42), (.72, .1), (.52, -.12), (.24, -.12)])], 0)
        if eyes: c.dot(s * .44, .08, .1, eyes)
        c.line([(s * .62, -.26), (s * .4, -.36)], .05, 0)
    c.fill([(0, -.02), (.13, -.3), (.04, -.25), (0, -.32), (-.04, -.25), (-.13, -.3)], 0)
    for u in (-.3, -.15, 0, .15, .3): c.line([(u, -.46), (u * .95, -.72)], .045, 0)
    if jaw:
        c.fill(curve(both([(0, -.8), (.36, -.76), (.54, -.5), (.62, -.52), (.56, -.86), (.34, -1.1), (0, -1.14)]), n=6))
        for u in (-.24, -.08, .08, .24): c.line([(u, -.78), (u * .95, -.92)], .045, 0)
    if crack: c.line([(.26, 1), (.16, .8), (.3, .68), (.2, .5)], .04, 0)


def fangs(c, x0, x1, y, h, n, on=1):
    """Uma fileira de dentes de x0 a x1; os das pontas, maiores."""
    w = (x1 - x0) / n
    for i in range(n):
        k = 1 if i in (0, n - 1) else .6
        c.fill([(x0 + i * w, y), (x0 + (i + 1) * w, y), (x0 + (i + .5) * w, y + h * k)], on)


def oxhead(c, x=0., y=0., k=1., eyes=2):
    c = At(c, x, y, k)
    for s in (1, -1):
        c.fill([(s * u, v) for u, v in curve([(.2, .52), (.62, .56), (1.02, .7), (1.2, 1.1), (1.42, .72), (1.2, .36), (.7, .22), (.3, .2)])])
        for u, v in ((.66, .4), (.84, .45), (1., .54)): c.line([(s * u, v + .12), (s * (u + .06), v - .12)], .04, 0)
    c.fill(curve(both([(0, .62), (.34, .58), (.46, .3), (.36, -.1), (.24, -.5), (.27, -.86), (.12, -1.04), (0, -1)])))
    for s in (1, -1):
        c.fill([(s * u, v) for u, v in curve([(.1, .1), (.38, .3), (.36, .02), (.2, -.06)])], 0)
        if eyes: c.dot(s * .27, .11, .06, eyes)
        c.fill([(s * u, v) for u, v in curve([(.04, -.62), (.16, -.56), (.18, -.8), (.07, -.84)])], 0)
    c.line([(0, .5), (.06, .34), (-.04, .22), (.03, .02)], .04, 0)
    c.line([(0, -.1), (0, -.5)], .04, 0)


def hat(c):
    """Chapéu de cangaceiro, com a aba virada, em cima da caveira."""
    c.fill(curve(both([(0, 1.5), (.5, 1.48), (.98, 1.2), (1.36, .5), (1.18, .42), (.7, .5), (0, .56)])))
    for x in (-.62, 0, .62):
        c.fill([(x + (.2 if i % 2 == 0 else .085) * math.sin(i * math.pi / 5), .98 + (.2 if i % 2 == 0 else .085) * math.cos(i * math.pi / 5)) for i in range(10)], 0)
    c.line(curve([(-1.12, .6), (-.6, .66), (0, .7), (.6, .66), (1.12, .6)], False), .05, 0)


def mariposa(c):                                             # Vaga-lume: a bruxa de casa, que traz recado de morte
    for s in (1, -1):
        w = At(c, flip=s)
        w.fill(curve([(.1, .3), (.5, .7), (1.0, .98), (1.34, .9), (1.24, .5), (1.02, .12), (.6, -.04), (.12, 0)]))
        w.fill(curve([(.1, .02), (.6, -.06), (.92, -.24), (.84, -.62), (.6, -.9), (.36, -.62), (.12, -.3)]))
        w.dot(.86, .52, .2, 0); w.dot(.86, .52, .12, 2)
        w.dot(.58, -.42, .13, 0)
        for a, b in (((.24, .3), (.6, .5)), ((.24, .16), (.7, .2)), ((.22, -.12), (.46, -.2))): w.line([a, b], .045, 0)
        w.line(curve([(.05, .62), (.18, .9), (.4, 1.04)], False), .045)
    c.fill(curve(both([(0, .1), (.17, -.1), (.15, -.6), (0, -1.02)])), 0); c.fill(curve(both([(0, .1), (.12, -.1), (.1, -.58), (0, -.96)])))
    for y in (-.3, -.46, -.62): c.line([(-.12, y), (.12, y)], .04, 0)
    c.dot(0, .32, .36, 0); skull(c, 0, .32, .33, crack=False)


def grota(c):                                                # Eco da Grota: quem responde lá de dentro
    c.fill([(-1.36, -1), (-1.14, -.1), (-.92, .1), (-.66, .74), (-.4, .6), (-.06, 1.02), (.26, .62), (.5, .8), (.86, .12), (1.1, .06), (1.36, -1)])
    c.fill(curve([(-.96, -.92), (-.84, -.16), (-.44, .3), (0, .4), (.46, .28), (.86, -.18), (.96, -.92)], False), 0)
    for x, y, h in ((-.6, .16, .4), (-.34, .34, .3), (-.08, .42, .46), (.18, .4, .28), (.42, .3, .44), (.66, .1, .3)): c.fill([(x - .13, y), (x + .13, y), (x, y - h)])
    for x, h in ((-.62, .34), (-.3, .22), (0, .3), (.32, .2), (.64, .34)): c.fill([(x - .13, -.96), (x + .13, -.96), (x, -.96 + h)])
    for s in (1, -1): c.fill([(s * u, v - .3) for u, v in ((.1, -.06), (.4, .16), (.36, -.06), (.22, -.12))], 2)


def triangulo(c):                                            # de osso, com o olho que não fecha
    for a, b in (((-1.02, -.74), (0, .92)), ((0, .92), (1.02, -.74)), ((1.02, -.74), (-1.02, -.74))): bone(c, *a, *b, .13)
    c.fill([*curve([(-.52, -.2), (-.24, .02), (0, .08), (.24, .02), (.52, -.2)], False), *curve([(.52, -.2), (.24, -.42), (0, -.48), (-.24, -.42), (-.52, -.2)], False)])
    c.dot(0, -.2, .23, 0); c.dot(0, -.2, .19, 2); c.fill([(-.05, -.2), (0, -.02), (.05, -.2), (0, -.38)], 0)
    for x in (-.3, 0, .3): c.line([(x, .12 - abs(x) * .3), (x * 1.4, .3 - abs(x) * .3)], .045)
    for x, y in ((-.62, -1.02), (-.2, -.94), (.5, -1.04)): c.line([(x, -.8), (x, y)], .055, 2)


def fole(c):                                                 # o fole é um peito aberto
    for s in (1, -1):
        c.fill([(s * u, v) for u, v in ((1.34, .86), (.94, .78), (.94, -.86), (1.34, -.94))])
        for y in (.52, .18, -.16, -.5): c.dot(s * 1.14, y, .085, 0)
        for i, y in enumerate((.66, .34, .02, -.3)):
            k = .82 - .05 * i
            c.line(curve([(s * .06, y), (s * k * .62, y + .14), (s * k, y - .06), (s * k * .86, y - .32), (s * k * .42, y - .4)], False), .1)
    for y in np.arange(-.86, .92, .2): c.fill([(-.09, y), (.09, y), (.06, y + .15), (-.06, y + .15)])
    c.fill(curve([(.02, .3), (.2, .4), (.34, .22), (.2, -.06), (.02, -.24), (-.14, .02), (-.18, .26)]), 0); c.fill(curve([(.02, .24), (.17, .33), (.27, .2), (.16, -.02), (.02, -.16), (-.08, .04), (-.11, .22)]), 2)


def lampreia(c):                                             # Corneta Giratória: a boca que gira
    c.dot(0, 0, 1.02)
    for r, n, h, a in ((.88, 16, .26, 0), (.56, 11, .22, .3)):
        c.dot(0, 0, r, 0)
        for i in range(n):
            t = a + i * math.tau / n
            c.fill([(r * math.cos(t - .15), r * math.sin(t - .15)), (r * math.cos(t + .15), r * math.sin(t + .15)), ((r - h) * math.cos(t + .22), (r - h) * math.sin(t + .22))])
    c.dot(0, 0, .2, 2); c.dot(0, 0, .1, 0)
    for s in (1, -1):
        for r in (1.14, 1.3): c.line([(s * r * math.cos(t), r * math.sin(t)) for t in np.linspace(-.42, .42, 9)], .05)


def bone(c, x0, y0, x1, y1, w=.1):
    c.line([(x0, y0), (x1, y1)], w)
    a = math.atan2(y1 - y0, x1 - x0)
    for x, y in ((x0, y0), (x1, y1)):
        for s in (1, -1): c.dot(x - s * w * .75 * math.sin(a), y + s * w * .75 * math.cos(a), w * .85)


def espiral(c):                                              # Roda de Oleiro: o barro que gira, com espinho por fora
    for i in range(18):
        a = i * math.tau / 18
        c.fill([(.9 * math.cos(a - .16), .9 * math.sin(a - .16)), (1.12 * math.cos(a + .2), 1.12 * math.sin(a + .2)), (.9 * math.cos(a + .16), .9 * math.sin(a + .16))])
    c.dot(0, 0, .95); c.dot(0, 0, .82, 0)
    out = [((.1 + .74 * u) * math.cos(u * math.tau * 2.6), (.1 + .74 * u) * math.sin(u * math.tau * 2.6)) for u in np.linspace(0, 1, 160)]
    for i in range(len(out) - 1): c.line([out[i], out[i + 1]], .05 + .13 * i / len(out))
    c.dot(0, 0, .15, 2)


def bocarra(c):                                              # Boca de Sapo: uma boca dentro da outra
    for k, on in ((1, 1), (.86, 0)): c.fill([(1.3 * k * math.cos(a), k * math.sin(a)) for a in np.linspace(0, math.tau, 48, endpoint=False)], on)
    for i in range(9):
        x = -.96 + i * .24
        y = .84 * math.sqrt(max(0, 1 - (x / 1.12) ** 2))
        for s in (1, -1): c.fill([(x - .13, s * (y + .06)), (x + .13, s * (y + .06)), (x * .86, s * y * (.5 if i % 2 else .3))])
    c.fill([(-.62, 0), (0, .3), (.62, 0), (0, -.3)], 0); c.fill([(-.5, 0), (0, .22), (.5, 0), (0, -.22)], 2); c.fill([(-.07, 0), (0, .2), (.07, 0), (0, -.2)], 0)


def rachada(c):                                              # Brasa Viva: o chão da seca, e o fogo por baixo
    c.fill([(-1.4, -1.1), (1.4, -1.1), (1.4, 1.1), (-1.4, 1.1)], 2)
    rnd = np.random.default_rng(11)
    seeds = [(x * .56 + (.28 if y % 2 else 0) + rnd.uniform(-.15, .15), y * .5 + rnd.uniform(-.13, .13)) for y in range(-3, 4) for x in range(-4, 4)]
    for i, (x, y) in enumerate(seeds):                       # cada torrão é o que está mais perto da sua semente
        cell = [(x - 1, y - 1), (x + 1, y - 1), (x + 1, y + 1), (x - 1, y + 1)]
        for j, (u, v) in enumerate(seeds):
            if i == j or math.hypot(u - x, v - y) > 1.8: continue
            nx, ny = u - x, v - y
            gap = .035 + .1 * math.exp(-((x + u) ** 2 + (y + v) ** 2) / 1.6)       # a brasa abre mais no meio
            m = (nx * (x + u) + ny * (y + v)) / 2 - gap * math.hypot(nx, ny)
            new = []
            for a, b in zip(cell, [*cell[1:], cell[0]]):
                p, q = nx * a[0] + ny * a[1] - m, nx * b[0] + ny * b[1] - m
                if p <= 0: new.append(a)
                if p * q < 0: new.append((a[0] + (b[0] - a[0]) * p / (p - q), a[1] + (b[1] - a[1]) * p / (p - q)))
            cell = new
            if not cell: break
        if len(cell) > 2:
            c.fill(cell, 0 if (i * 7) % 5 == 0 else 1)


def almas(c):                                                # Coro de Novena: a encomendação das almas
    for x, y, k in ((-1.02, -.1, .72), (1.02, -.1, .72), (-.54, -.06, .86), (.54, -.06, .86), (0, 0, 1)):
        p = At(c, x, y, k)
        p.fill(curve(both([(0, 1.06), (.36, .92), (.56, .5), (.56, .1), (.7, -.4), (.78, -1.4), (0, -1.4)])), 0)
        p.fill(curve(both([(0, .96), (.3, .84), (.47, .46), (.46, .08), (.6, -.4), (.68, -1.4), (0, -1.4)])))
        p.fill(curve(both([(0, .74), (.26, .58), (.32, .22), (.18, -.2), (0, -.34)])), 0)
        for s in (1, -1): p.fill([(s * .05, .2), (s * .22, .34), (s * .2, .2), (s * .12, .15)], 2); p.line([(s * .22, -.36), (s * .3, -1.2)], .05, 0)


def vento(c):                                                # Redemoinho: visto de cima, com quem mora no meio
    for i in range(7):
        a = i * math.tau / 7
        out = [(r * math.cos(a + 1.9 * (1 - r)), r * math.sin(a + 1.9 * (1 - r))) for r in np.linspace(.36, 1.16, 16)]
        back = [(r * math.cos(a + .5 * (1.16 - r) / .8 + .06 + 1.9 * (1 - r)), r * math.sin(a + .5 * (1.16 - r) / .8 + .06 + 1.9 * (1 - r))) for r in np.linspace(1.16, .36, 16)]
        c.fill([(x * 1.14, y) for x, y in [*out, *back]])
    c.fill([(-.42, 0), (-.16, .2), (.16, .2), (.42, 0), (.16, -.2), (-.16, -.2)], 0)
    c.fill([(-.36, 0), (-.14, .16), (.14, .16), (.36, 0), (.14, -.16), (-.14, -.16)], 2); c.fill([(-.055, 0), (0, .15), (.055, 0), (0, -.15)], 0)


def chiado(c):                                               # Rádio de Pilha: a serra dentro da estática
    rnd = np.random.default_rng(5)
    xs = np.linspace(-1.24, 1.24, 63)
    for i in range(8):
        y0 = .62 - i * .22
        amp = [math.exp(-(x * 1.7) ** 2) * (.16 + .34 * abs(math.sin(x * (5 + i) + i * 1.7))) + .02 * rnd.random() for x in xs]
        top = [(x, y0 + h * 1.15) for x, h in zip(xs, amp)]
        c.fill([*top, (1.24, y0 - .2), (-1.24, y0 - .2)], 0)
        for a, b in zip(top, top[1:]): c.line([a, b], .06, 2 if i == 4 else 1)


def baralho(c):                                              # Dois Cabras: um em cima, o outro responde embaixo
    for turn in (0, math.pi):
        p = At(c, 0, .1 * math.cos(turn), .66, turn)
        p.fill(curve(both([(0, 1.42), (.62, 1.34), (1.24, .98), (1.86, .2), (1.5, .28), (.9, .5), (0, .56)])))
        for x in (-.7, 0, .7):
            c_ = At(p, x, .92, .22); c_.fill([(r * math.cos(i * math.pi / 4 + math.pi / 2), r * math.sin(i * math.pi / 4 + math.pi / 2)) for i in range(8) for r in ((1, .42)[i % 2],)], 0)
        p.fill([(-.72, .4), (.72, .4), (.62, .02), (-.62, .02)])
        for s in (1, -1): p.fill([(s * .08, .1), (s * .52, .34), (s * .5, .12), (s * .3, .02)], 2)
    c.line([(-1.24, .0), (1.24, .0)], .07, 0)
    for s in (1, -1): c.fill([(s * .62, 0), (s * .96, .12), (s * 1.3, 0), (s * .96, -.12)])


def boitata(c):                                              # a cobra que comeu os olhos dos bichos
    path = [(x, .5 * math.sin(x * 3.5 + .5)) for x in np.linspace(-1.6, 1.6, 90)]
    for i in range(3, 87, 5):
        (x, y), (u, v) = path[i], path[i + 1]
        a = math.atan2(v - y, u - x)
        for s in (1, -1):
            nx, ny = -math.sin(a) * s, math.cos(a) * s
            c.fill([(x + nx * .2 - .14 * math.cos(a), y + ny * .2 - .14 * math.sin(a)), (x + nx * .54 + .12 * math.cos(a), y + ny * .54 + .12 * math.sin(a)), (x + nx * .2 + .14 * math.cos(a), y + ny * .2 + .14 * math.sin(a))])
    for a, b in zip(path, path[1:]): c.line([a, b], .52)
    for i in range(8, 88, 12):
        x, y = path[i]; c.fill([(x - .19, y), (x, y + .17), (x + .19, y), (x, y - .17)], 0); c.dot(x, y, .085, 2)


def seca(c):                                                 # Trovoada: o mandacaru, e a raiz dele é raio
    for pts, w in ((((0, -.1), (0, .98)), .26), (((-.02, .18), (-.46, .18), (-.46, .74)), .2), (((.02, .02), (.5, .02), (.5, .56)), .2), (((-.46, .3), (-.84, .3), (-.84, .56)), .15), (((.5, .16), (.9, .16), (.9, .42)), .15)):
        for a, b in zip(pts, pts[1:]): c.line([a, b], w)
        (x, y), (u, v) = pts[-2:]
        for i in range(int((v - y) / .15) + 1):
            for s in (1, -1): c.fill([(u + s * w * .4, y + i * .15 + .06), (u + s * (w * .5 + .11), y + i * .15 + .09), (u + s * w * .4, y + i * .15 - .02)])
        c.line([(u, y + .06), (u, v - .04)], .035, 0)
    c.fill([(-1.3, -.06), (-.3, -.02), (.3, -.02), (1.3, -.06), (1.3, -.18), (-1.3, -.18)])
    c.fill([(-.14, -.24), (.16, -.24), (.04, -.52), (.24, -.52), (-.12, -1.12), (-.02, -.66), (-.22, -.66)], 2)
    for s in (1, -1): c.fill([(s * .3, -.24), (s * .5, -.24), (s * .56, -.46), (s * .8, -.46), (s * 1.14, -.92), (s * .72, -.6), (s * .42, -.6)], 2)


def teia(c):                                                 # Caixinha de Música: renda de bilro, ou teia
    n = 12
    for i in range(n):
        a = i * math.tau / n
        c.line([(0, 0), (1.3 * math.cos(a), 1.02 * math.sin(a))], .035)
        for r in (.42, .68, .94):
            b, m = a + math.tau / n, a + math.pi / n
            c.line(curve([(r * 1.24 * math.cos(a), r * math.sin(a)), (r * .84 * 1.24 * math.cos(m), r * .84 * math.sin(m)), (r * 1.24 * math.cos(b), r * math.sin(b))], False, 5), .05)
        c.dot(.94 * 1.24 * math.cos(a), .94 * math.sin(a), .065)
    for s in (1, -1):
        for a, r in ((.95, .5), (.4, .56), (-.3, .56), (-.85, .5)):
            c.line([(s * .08, .02), (s * r * .8 * math.cos(a * 1.1 + .25), r * .9 * math.sin(a * 1.1 + .25) + .06), (s * r * 1.1 * math.cos(a), r * 1.05 * math.sin(a))], .06)
    c.fill([(0, .06), (.2, -.12), (.15, -.38), (0, -.52), (-.15, -.38), (-.2, -.12)]); c.dot(0, .1, .13)
    c.fill([(0, -.2), (.08, -.32), (0, -.44), (-.08, -.32)], 2)


def nave(c):                                                 # Órgão de Igreja: porta dentro de porta, e uma luz acesa
    arch = lambda w, h: [(-w, -1.02), *[(-w + 2 * w * (1 - math.cos(t)), h - w * 1.5 + 1.75 * w * math.sin(t)) for t in np.linspace(0, math.pi / 3, 9)], *[(w - 2 * w * (1 - math.cos(t)), h - w * 1.5 + 1.75 * w * math.sin(t)) for t in np.linspace(math.pi / 3, 0, 9)], (w, -1.02)]
    for w, h, on in ((.78, 1.06, 1), (.66, .92, 0), (.55, .76, 1), (.43, .6, 0), (.33, .44, 1), (.22, .27, 0)): c.fill(arch(w, h), on)
    c.fill(curve([(0, -.1), (.12, -.46), (.09, -.76), (0, -.84), (-.09, -.76), (-.12, -.46)]), 2)
    for s in (1, -1):
        for x, h in ((.93, .5), (1.12, .16), (1.29, -.18)): c.fill([(s * (x - .07), -1.02), (s * (x + .07), -1.02), (s * (x + .07), h), (s * x, h + .3), (s * (x - .07), h)])


def couro(c):                                                # Zabumba: o couro esticado na corda
    for i in range(16):
        a, b = i * math.tau / 16, (i + .5) * math.tau / 16
        c.line([(1.08 * math.cos(a), 1.08 * math.sin(a)), (.74 * math.cos(b), .74 * math.sin(b)), (1.08 * math.cos(a + math.tau / 16), 1.08 * math.sin(a + math.tau / 16))], .07)
    c.dot(0, 0, .74); c.dot(0, 0, .62, 0)
    for k, on in ((.62, 1), (.4, 0)): c.fill([(r * k * math.cos(i * math.pi / 8), r * k * math.sin(i * math.pi / 8)) for i in range(16) for r in ((1, .52)[i % 2],)], on)
    c.dot(0, 0, .15, 2)
    for s in (1, -1): bone(c, s * 1.24, .62, s * 1.24, -.62, .09)


def brejo(c):                                                # Sapo-Boi: só o que passa da água
    for s in (1, -1):
        c.fill([(s * u, v) for u, v in curve([(.28, .1), (.72, .16), (1.0, .4), (.98, .78), (.78, 1.08), (1.22, .82), (1.32, .34), (1.04, -.04), (.5, -.16)])])
        c.fill([(s * .1, -.14), (s * .34, .3), (s * .74, .2), (s * .8, -.14)]); c.fill([(s * .2, -.08), (s * .4, .18), (s * .68, .1), (s * .7, -.08)], 2); c.fill([(s * .4, .16), (s * .48, .12), (s * .46, -.08), (s * .4, -.08)], 0)
    for i, (y, w) in enumerate(((-.24, 1.3), (-.46, 1.1), (-.68, .84), (-.9, .5))):
        c.line([(x, y + .05 * math.sin(x * 9 + i * 1.6)) for x in np.linspace(-w, w, 40)], .1 - .012 * i)


def carcaca(c):                                              # Carro de Boi: o que sobrou da junta
    for a in np.linspace(math.pi, math.tau, 9): c.line([(.3 * math.cos(a), -.1 + .3 * math.sin(a)), (1.1 * math.cos(a), -.1 + .9 * math.sin(a))], .06)
    c.line([(1.12 * math.cos(t), -.1 + .92 * math.sin(t)) for t in np.linspace(math.pi, math.tau, 40)], .14)
    c.fill(curve(both([(0, .7), (.6, .6), (.56, .1), (.4, -.4), (.36, -1.04), (0, -1.14)])), 0)
    oxhead(c, 0, .02, .92)


PEDALS = dict(roda=espiral, sapo=bocarra, fogo=rachada, sino=almas, vagalume=mariposa, serra=grota, redemoinho=vento, radio=chiado, dupla=baralho, cobra=boitata, triangulo=triangulo,
              raio=seca, fole=fole, caixinha=teia, corneta=lampreia, tubos=nave, zabumba=couro, sapoboi=brejo, carro=carcaca)
