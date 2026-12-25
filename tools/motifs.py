"""Gravuras dos pinos: um desenho do sertão para cada cor, em filete de latão sobre o esmalte. Medidas: raio 1 = beira do esmalte."""
import numpy as np
from PIL import Image, ImageDraw

M = 1100                                          # pontos do recorte
rot = lambda pts, a: [(x * np.cos(a) - y * np.sin(a), x * np.sin(a) + y * np.cos(a)) for x, y in pts]
move = lambda pts, dx, dy, k=1: [(x * k + dx, y * k + dy) for x, y in pts]
circle = lambda cx, cy, r, a=0, b=2 * np.pi, n=60: [(cx + r * np.cos(t), cy + r * np.sin(t)) for t in np.linspace(a, b, n)]


class Cut:
    def __init__(self):
        self.im = Image.new("L", (M, M))
        self.d = ImageDraw.Draw(self.im)
    def _p(self, pts): return [((x * .98 + 1) * M / 2, (1 - y * .98) * M / 2) for x, y in pts]
    def fill(self, pts, on=1): self.d.polygon(self._p(pts), fill=255 * on)
    def line(self, pts, w=.05, on=1):
        q = self._p(pts)
        self.d.line(q, fill=255 * on, width=int(w * M / 2), joint="curve")
        for x, y in (q[0], q[-1]):
            r = w * M / 4
            self.d.ellipse((x - r, y - r, x + r, y + r), fill=255 * on)
    def dot(self, x, y, r, on=1): self.fill(circle(x, y, r), on)
    def spin(self, n, f, a0=0.):
        for i in range(n):
            f(lambda pts, a=a0 + i * 2 * np.pi / n: rot(pts, a), i)
    def petal(self, tr, r0, r1, w, line=.045):
        t = np.linspace(0, 1, 24)
        side = [(r0 + (r1 - r0) * q, w * np.sin(np.pi * q ** .8)) for q in t]
        self.line(tr(side + [(x, -y) for x, y in side[::-1]]), line)


# ------------------------------------------------------------------ figuras
def mandacaru(c):
    def arm(pts, w):
        c.line(pts, w); c.line(pts, w * .56, 0)
        c.line(pts, w * .14)
    arm([(-.44, .28), (-.44, -.02), (-.36, -.12), (0, -.14)], .26)
    arm([(.44, .44), (.44, .16), (.36, .04), (0, .02)], .26)
    arm([(0, .62), (0, -.60)], .34)
    for x, y in ((0, .84), (-.44, .47), (.44, .63)):
        c.dot(x, y, .085)
    c.line([(-.60, -.70), (.60, -.70)], .07)
    for x in (-.45, -.27, .27, .45): c.line([(x, -.70), (x + .04, -.58)], .045)


def sol(c):
    c.spin(12, lambda tr, i: c.fill(tr([(.50, -.115), (.50, .115), (.94 if i % 2 == 0 else .76, 0)])))
    c.dot(0, 0, .44); c.dot(0, 0, .37, 0)
    for s in (-1, 1):
        c.dot(s * .14, .07, .048); c.line(circle(s * .14, .10, .09, .5, 2.6, 10), .035)
    c.line([(0, .08), (-.03, -.05), (.04, -.06)], .035)
    c.line(circle(0, -.08, .15, np.pi * 1.15, np.pi * 1.85, 14), .045)


def cangaco(c):                                   # estrela de chapéu de couro, com pespontos
    c.spin(8, lambda tr, i: (c.fill(tr([(0, -.17), (0, .17), (.88 if i % 2 == 0 else .62, 0)])), c.fill(tr([(.16, .0), (.20, .055), (.70 if i % 2 == 0 else .46, 0)]), 0)))
    c.dot(0, 0, .19); c.dot(0, 0, .12, 0); c.dot(0, 0, .06)
    c.spin(8, lambda tr, i: c.dot(*tr([(.74, 0)])[0], .065), np.pi / 8)


def asabranca(c):
    c.fill([(-.90, .02), (-.52, .13), (-.20, .16), (.02, .06), (.44, -.12), (.86, -.46), (.60, -.44), (.70, -.60), (.40, -.36), (.0, -.26), (-.34, -.14), (-.56, .0)])
    c.fill([(-.16, .10), (-.20, .52), (.06, .88), (.10, .66), (.30, .76), (.28, .54), (.48, .56), (.40, .34), (.54, .28), (.30, .02)])
    c.fill([(-.22, -.14), (-.34, -.42), (-.24, -.74), (-.10, -.54), (.0, -.66), (.06, -.44), (.16, -.50), (.14, -.28)])
    for a, b in (((-.06, .20), (.02, .62)), ((.06, .16), (.18, .54)), ((.17, .10), (.34, .38))): c.line([a, b], .038, 0)
    c.dot(-.60, .055, .035, 0); c.line([(-.30, .08), (.10, -.10), (.40, -.24)], .036, 0)
    c.dot(-.62, .56, .07); c.dot(.66, .08, .05); c.dot(-.62, -.46, .05)


def sanfona(c):
    for s in (-1, 1):
        box = [(s * .46, .50), (s * .84, .40), (s * .84, -.46), (s * .46, -.52)]
        c.fill(box)
    c.fill([(-.76, .32), (-.55, .38), (-.55, -.40), (-.76, -.35)], 0)
    for y in (-.28, -.14, 0, .14, .28): c.line([(-.74, y - .01), (-.62, y)], .055)
    for y in (-.30, -.10, .10, .30):
        for x in (.57, .72): c.dot(x, y, .045, 0)
    for i in range(6):
        x = -.38 + i * .152
        c.line([(x, .52 + .07 * (i % 2)), (x, -.54 - .07 * (i % 2))], .05)
    c.line([(-.40, .50)] + [(-.38 + i * .152, .52 + .10 * (i % 2)) for i in range(6)] + [(.46, .48)], .045)
    c.line([(-.40, -.52)] + [(-.38 + i * .152, -.54 - .10 * (i % 2)) for i in range(6)] + [(.46, -.50)], .045)


def boi(c):
    for s in (-1, 1):
        t = np.linspace(0, 1, 20)
        horn = [(s * (.24 + .56 * np.sin(q * 1.7)), .28 + .56 * q ** 1.6) for q in t]
        for i, (x, y) in enumerate(horn): c.dot(x, y, .10 * (1 - i / 22))
        c.fill([(s * .30, .16), (s * .66, .22), (s * .78, .06), (s * .60, -.04), (s * .32, .0)])
        c.fill([(s * .40, .11), (s * .60, .14), (s * .64, .07), (s * .42, .05)], 0)
    c.fill([(-.34, .30), (.34, .30), (.30, -.10), (.23, -.46), (.12, -.60), (-.12, -.60), (-.23, -.46), (-.30, -.10)])
    for s in (-1, 1): c.dot(s * .18, .05, .06, 0); c.dot(s * .09, -.47, .04, 0)
    c.spin(5, lambda tr, i: c.fill(move(tr([(0, -.035), (0, .035), (.13, 0)]), 0, .14), 0), np.pi / 2)
    c.line([(-.17, -.26), (0, -.32), (.17, -.26)], .035, 0)
    for x in (-.52, -.26, 0, .26, .52): c.dot(x, -.80 + abs(x) * .24, .055)


# ------------------------------------------------------------------ padrões
def chita(c):
    c.spin(6, lambda tr, i: (c.petal(tr, .24, .92, .25, .05), c.line(tr([(.34, 0), (.66, 0)]), .04), c.dot(*tr([(.76, 0)])[0], .035)))
    c.dot(0, 0, .20); c.dot(0, 0, .13, 0); c.spin(5, lambda tr, i: c.dot(*tr([(.07, 0)])[0], .028))


def losango(c):                                   # cestaria e couro: losangos dentro de losangos
    for k in (.92, .66, .40): c.line([(0, k), (k, 0), (0, -k), (-k, 0), (0, k)], .055)
    c.fill([(0, .20), (.20, 0), (0, -.20), (-.20, 0)])
    c.spin(4, lambda tr, i: [c.fill(tr(move([(0, .09), (.09, 0), (0, -.09), (-.09, 0)], x, 0))) for x in (.53, .79)])
    c.spin(4, lambda tr, i: (c.line(tr([(.68, -.22), (.58, 0), (.68, .22)]), .05), c.dot(*tr([(.76, 0)])[0], .05)), np.pi / 4)


def renda(c):                                     # renda de bilro
    for r in (.24, .56): c.line(circle(0, 0, r), .035)
    c.spin(8, lambda tr, i: (c.line(tr(circle(.74, 0, .20, -np.pi * .72, np.pi * .72, 24)), .042), c.dot(*tr([(.74, 0)])[0], .055), c.petal(tr, .26, .54, .075, .032)))
    c.spin(16, lambda tr, i: c.dot(*tr([(.40, 0)])[0], .022), np.pi / 16)
    c.dot(0, 0, .10)


def palha(c):                                     # chapéu de palha: espinhas trançadas em volta
    for r0, r1, n in ((.62, .92, 16), (.30, .58, 10)):
        for i in range(n):
            a = i * 2 * np.pi / n
            q = lambda r, d: (r * np.cos(a + d), r * np.sin(a + d))
            c.line([q(r0, -np.pi / n), q((r0 + r1) / 2, 0), q(r0, np.pi / n)], .045)
            c.line([q((r0 + r1) / 2, -np.pi / n), q(r1, 0), q((r0 + r1) / 2, np.pi / n)], .045)
    c.dot(0, 0, .22); c.dot(0, 0, .155, 0); c.dot(0, 0, .075)


def flordelis(c):                                 # testeira do chapéu de cangaceiro
    def leaf(tr, i):
        c.fill(tr([(.12, 0), (.30, .11), (.52, .13), (.92, 0), (.52, -.13), (.30, -.11)])); c.line(tr([(.34, 0), (.68, 0)]), .035, 0)
        for s in (-1, 1): c.line(tr([(.24, s * .04), (.44, s * .24), (.60, s * .30), (.66, s * .20), (.57, s * .18)]), .055)
    c.spin(4, leaf)
    c.dot(0, 0, .15); c.dot(0, 0, .09, 0); c.dot(0, 0, .045)


def catavento(c):                                 # brinquedo de feira
    def blade(tr, i):
        t = np.linspace(0, 1, 18)
        edge = [(.90 * q, .40 * np.sin(np.pi * q) ** .8 * (1 - .25 * q)) for q in t]
        c.fill(tr(edge + [(.90 * q, -.06 * np.sin(np.pi * q)) for q in t[::-1]]))
        c.fill(tr([(x * .72 + .17, y * .58 + .035) for x, y in edge] + [(.80, .035), (.19, .035)]), 0)
        c.dot(*tr([(.55, .115)])[0], .045)
        c.dot(*tr([(.80, -.30)])[0], .045)
    c.spin(6, blade)
    c.dot(0, 0, .16); c.dot(0, 0, .10, 0); c.dot(0, 0, .05)


FIGURES = [mandacaru, sol, cangaco, asabranca, sanfona, boi]
PATTERNS = [chita, flordelis, losango, catavento, palha, renda]


def mask(f):
    c = Cut()
    f(c)
    return np.asarray(c.im) / 255.
