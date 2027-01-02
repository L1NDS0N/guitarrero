"""Os bonecos da história da carreira (issue 168): a gente de Pedra do Causo, só para a web e o Android. Os palcos são de palcos.py.

À mão: python3 tools/causo.py (uns 15 minutos em 4 núcleos); grava web/assets/causo/bonecos-<soma>.webp, shared/causo-bonecos.json e shared/causo-arquivos.json.
Prova: python3 tools/causo.py prova saida.png 1 vo vo_fala (1 = amostras por lado).

A gente é a da foto da turma (troupe.py), um boneco por recorte, na luz do fim da tarde. Cada um tem a pose de quem ouve e a de quem fala (_fala, ou _pa, com a pá na mão);
_boca é só o pedaço que muda quando o queixo de mamulengo abre, posto por cima da de quem fala.
"""
import functools
import json
import math
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

import generate_assets
import motifs
import palcos
import troupe
from common import ROOT
from render3d import V, box, capsule, ellipsoid, length, rot, smin
from troupe import HD_, HH, HW, JEANS, LEATH, beam, cyl, lump, mn, mx, slab

W, H, UNIT = 276, 412, 186.                                        # recorte e pontos por unidade do mundo
EYE = V(0, 1.75, -9.0)
SUN, BACK = V(-.52, .62, -.60), V(.75, .42, .50)
SUN, BACK = SUN / length(SUN), BACK / length(BACK)
WHITE, SKIN = (.74, .70, .62), dict(clara=(.62, .36, .21), morena=(.42, .22, .12))
rgb = lambda s: tuple((int(s[i:i + 2], 16) / 255) ** 2.0 for i in (0, 2, 4))
turma = {c[0]: c[6] for c in troupe.CAST}
FACE = dict(                                                       # pele, cabelo, barba, extra, idade (wood.face)
    zefinha=((196, 134, 98), (168, 164, 160), None, "batom", .9),
    nenzinha=((138, 84, 56), (64, 50, 46), None, "batom", .7),
    pitoco=((150, 92, 60), (226, 222, 214), "bigode", None, 1.0),
    seuze=((112, 68, 44), (236, 230, 218), None, None, 1.0),
    astolfo=((226, 168, 138), (92, 58, 36), None, None, .5),
)
generate_assets.FACES.update(FACE)
troupe.WHO.update({k: k for k in FACE})


# ---------------------------------------------------------------- tintas: f(cor, pontos) -> cor; "liso" não descasca
def spots(c, hit, col): c[hit] = col; return c


def floral(ground, petal, heart, f=5.2):
    """Chita: flor de cinco pétalas, uma sim outra não."""
    def go(c, p):
        c = np.tile(V(*ground), (len(p), 1))
        u, v = p[:, 0] + p[:, 2] * .9, p[:, 1]
        i = np.floor(v * f)
        x, y = (u * f + i % 2 * .5) % 1 - .5, (v * f) % 1 - .5
        r, a = np.hypot(x, y), np.arctan2(y, x)
        c = spots(c, r < .22 + .13 * np.cos(a * 5 + i), petal)
        c = spots(c, r < .10, heart)
        return spots(c, np.hypot((x + .5) % 1 - .5, (y + .08) % 1 - .5) < .07, (.10, .30, .10))
    return go


def linen(c, p): return c * (.80 + .26 * lump(p, (40, 5, 40)))[:, None]


def patchwork(c, p):
    k = np.array([rgb(s) for s in ("b8322a", "d9a53a", "2f6a8c", "e6d8b8", "7a3a78", "3f7a48")])
    i, j = np.floor(p[:, 0] * 7).astype(int), np.floor(p[:, 1] * 7).astype(int)
    return k[(i * 5 + j * 3) % 6]


def crochet(ground, thread):
    def go(c, p):
        u, v = (p[:, 0] + p[:, 1]) * 11, (p[:, 0] - p[:, 1]) * 11
        m = np.minimum(abs(u % 1 - .5), abs(v % 1 - .5)) < .16
        return np.where(m[:, None], V(*thread), V(*ground))
    return go


def figure(f, G, R, size, ink, only=None):
    m = motifs.mask(f)

    def go(c, p):
        q = (p - G) @ R / size
        n = len(m)
        on = (abs(q[:, 0]) < .5) & (abs(q[:, 1]) < .5) & (q[:, 2] < .1)
        v = m[((.5 - q[:, 1]) * n).astype(int).clip(0, n - 1), ((q[:, 0] + .5) * n).astype(int).clip(0, n - 1)]
        return np.where((on & (v > .5))[:, None], V(*ink), c)
    return go


def suit(c, p):
    """Terno de linho: o veio do pano, a camisa aparecendo no decote e o bolso com lenço."""
    x, y = p[:, 0], p[:, 1]
    c = c * (.82 + .22 * lump(p, (70, 9, 70)))[:, None]
    return spots(c, (p[:, 2] < -.02) & (abs(x) < .135 * ((y - 1.06) / .42).clip(0, 1)) & (y > 1.06), WHITE)


# ---------------------------------------------------------------- pedaços
def head(b, C):
    """Pontos na medida da cabeça de troupe.person, com o giro dela."""
    G = V(C.get("hx", 0), 1.88 - C.get("dip", 0), -.05)
    R = rot("y", C.get("look", 0)) @ rot("z", C.get("tilt", 0)) @ rot("x", C.get("nod", 4) * .5)
    return (b - G) @ R / 1.36, G, R


def jaw(o, b, C, drop):
    """O queixo de abrir: a tábua entre os dois cortes da boca desce, e atrás dela fica o escuro com a língua."""
    h, G, R = head(b, C)
    wide = (.40 if generate_assets.FACES[troupe.WHO[C["who"]]][2] else .315) * HW
    hole = box(h, V(0, -.1225 - .10, -.25), V(wide, .10, .11), .002)
    plank = mx(slab(h + V(0, drop, 0), (0, 0, 0), (HW, HH, HD_), -.05), box(h, V(0, -.1255 - drop - .10, -.25), V(wide - .004, .10, .11), .002))
    o = [(c, g, t, mx(d, -hole * 1.36) if isinstance(t, tuple) and t[0] == "rosto" else d) for c, g, t, d in o]
    o.append((C["skin"], .2, ("rosto", G - R @ V(0, drop * 1.36, 0) - V(0, .30 * ("sit" in C), 0), R, 1.36, C["who"]), plank * 1.36))
    o.append(((.10, .012, .012), .1, ("liso", None), box(h, V(0, -.18, -.135), V(wide, .07, .012), .002) * 1.36))
    o.append(((.55, .10, .09), .5, ("liso", None), slab(h, (0, -.118 - drop, -.170), (wide * .72, .022, .035)) * 1.36))
    if drop > .03: o.append((WHITE, .8, ("liso", None), box(h, V(0, -.128, -.185), V(wide * .8, .011, .012), .003) * 1.36))
    return o


def specs(h, col, r=.066):
    d = 9.
    for q in (-1, 1):
        e = h - V(q * .085, .038, -HD_ - .026)
        d = mn(d, np.hypot(np.hypot(e[:, 0], e[:, 1]) - r, e[:, 2]) - .0085)
        d = mn(d, capsule(h, V(q * .150, .046, -HD_ - .024), V(q * (HW + .012), .05, -.06), .007))
    return col, 1.6, ("liso", None), mn(d, capsule(h, V(-.022, .05, -HD_ - .028), V(.022, .05, -HD_ - .028), .008)) * 1.36


def person(p, C):
    """troupe.person mais o que é daqui: queixo aberto, óculos, bobes, avental, xale, pá, cordel, leque, gente sentada."""
    sit = C.get("sit")
    out = []
    add = lambda c, g, d, t=None: out.append((c, g, t, d))
    if sit is not None:
        chair(p, C, add)
    b = p + V(0, .30, 0) if sit is not None else p
    o = troupe.person(b, C)
    if sit is not None:                                            # fica o que vai até a cintura; as pernas são outras
        o = o[:max(i for i, k in enumerate(o) if k[2] == "pele") + 1]
        o = [(c, g, (t[0], t[1] - V(0, .30, 0), *t[2:]) if isinstance(t, tuple) and t[0] == "rosto" else t, d) for c, g, t, d in o]
        lap(p, C, add)
    if C.get("open"): o = jaw(o, b, C, C["open"])
    out += o
    h, G, R = head(b, C)
    fat, sk, a = C.get("fat", 1), C["skin"], [V(*v) for v in C["arms"]]
    if C.get("brow"):                                              # sobrancelha de tábua, caída por fora: cara de gente boa
        up, w = C["brow"]
        up += .014 * bool(C.get("open"))
        add(tuple(np.array(C.get("hc", (.035, .025, .022))) * C.get("brown", 1)), .3, mn(*[beam(h, V(q * .046, .108 + up, -HD_ - .008), V(q * .130, .092 + up, -HD_ - .006), w, w * .8) for q in (-1, 1)]) * 1.36, "fio")
    if C.get("specs"): out.append(specs(h, C["specs"]))
    if C.get("bun"):
        hc = C["hc"]
        add(hc, .35, mn(slab(h, (0, .33, .05), (.105, .085, .10), .15, .03), slab(h, (0, .262, .05), (.075, .03, .075))) * 1.36, "fio")
        add((.62, .07, .06), .5, slab(h, (0, .262, .05), (.088, .016, .088)) * 1.36)
    if C.get("curlers"):
        d, e = 9., 9.
        for j, (y, z) in enumerate(((.275, -.13), (.325, .0), (.30, .13))):
            for i in (-1, 0, 1):
                q = h - V(i * .152, y, z)
                r = np.hypot(q[:, 1], q[:, 2])
                k = mx(r - .062, abs(q[:, 0]) - .068) * .9
                if (i + j) % 2: d = mn(d, k)
                else: e = mn(e, k)
        ring = lambda c, q: c * np.where((abs(((q - G) @ R / 1.36)[:, 0] * 46 % 1 - .5) < .2)[:, None], .55, 1.)
        add(rgb("e0567c"), .7, d * 1.36, ("liso", ring)); add(rgb("4f9fc0"), .7, e * 1.36, ("liso", ring))
    if C.get("cheeks"):
        add((.70, .10, .07), .3, mn(*[mx(np.hypot(h[:, 0] - q * .168, h[:, 1] + .052) - .036, abs(h[:, 2] + HD_ + .004) - .010) for q in (-1, 1)]) * 1.36)
    if C.get("stache"):                                            # bigodão de duas tábuas, de ponta virada
        d = 9.
        for q in (-1, 1):
            d = mn(d, beam(h, V(q * .012, -.088, -HD_ - .022), V(q * .118, -.112, -HD_ - .016), .030, .026))
            d = mn(d, beam(h, V(q * .118, -.112, -HD_ - .016), V(q * .182, -.070, -HD_ - .010), .024, .008))
        add(WHITE, .3, d * 1.36, "fio")
    if C.get("shawl"):
        d = next(k[3] for k in o if k[2] is C["pat"]) / .9 - .034     # por cima da roupa, até o cotovelo
        hem = 1.09 + .10 * mn(abs(b[:, 0]) / .3, 1) + .016 * np.sin((b[:, 0] + b[:, 2]) * 70)
        add(C["shawl"], .06, mx(d, (hem - b[:, 1]) * .55) * .85, ("liso", crochet(C["shawl"], tuple(np.array(C["shawl"]) * .42))))
        add(rgb("e2b23c"), 1.2, slab(b, (0, 1.24, -.27 * fat), (.035, .035, .02)))
    if C.get("apron"):
        f, z = fat, -.185 * fat - .035
        d = box(b, V(0, 1.18, z), V(.165 * f, .20, .014), .01)
        if sit is None:
            d = mn(d, box(b, V(0, .70, z - .012), V(.262 * f, .30, .014), .01))
            add(tuple(np.array(C["apron"]) * .55), .08, box(b, V(0, .62, z - .026), V(.13 * f, .085, .012), .01))
        d = mn(d, box(b, V(0, .985, 0), V(.293 * f, .022, .205 * f), .01))
        for q in (-1, 1): d = mn(d, capsule(b, V(q * .15, 1.36, z), V(q * .20, 1.50, -.05), .016))
        add(C["apron"], .08, d, ("liso", figure(motifs.mandacaru, V(0, 1.17, z), np.eye(3), .30, rgb("f0d060")) if C["who"] == "seuze" else linen))
    if C.get("scarf"):
        add(C["scarf"], .1, mn(slab(b, (0, 1.485, .0), (.20, .045, .19)), slab((b - V(.03, 1.40, -.205)) @ rot("z", 8), (0, 0, 0), (.045, .075, .02), .3)))
    if C.get("goatee"):                                            # a barba vai com o queixo
        y = -.262 - C.get("open", 0)
        add(C["hc"], .3, mn(slab(h, (0, y, -.150), (.135, .050, .085), -.10, .02), slab(h, (0, y - .070, -.150), (.090, .045, .060), -.25, .02)) * 1.36, "fio")
    if C.get("book"):                                              # folheto de cordel aberto na mão
        Q, S = a[3] + V(-.02, .16, -.09), rot("y", -10) @ rot("x", -14) @ rot("z", 6)
        q = (b - Q) @ S
        add(rgb("d9a24a"), .1, box(q, V(0, 0, 0), V(.150, .200, .010), .004), ("liso", cover(Q, S)))
        add(WHITE, .1, box(q, V(.006, 0, .014), V(.146, .194, .010), .004), ("liso", None))
        add(sk, .16, slab(q, (.03, -.17, -.025), (.045, .03, .025)))
    if C.get("fan") is not None:                                   # leque de palha trançada
        Q, S = a[3] + V(0, .03, -.05), rot("z", C["fan"]) @ rot("y", 12)
        q = (b - Q) @ S
        e = np.stack([q[:, 0], q[:, 1] - .27, q[:, 2]], -1)
        k = 1 + .22 * (e[:, 1] / .18).clip(-1, 1)                    # abano: mais largo em cima
        r = ((abs(e[:, 0]) / k) ** 4 + abs(e[:, 1]) ** 4) ** .25

        def weave(c, w):
            v = (w - Q) @ S
            i, j = np.floor((v[:, 0] + v[:, 1]) * 26), np.floor((v[:, 0] - v[:, 1]) * 26)
            red = (i % 5 == 0) | (j % 5 == 0)
            return np.where(red[:, None], V(*rgb("c8442c")), c) * np.where((i + j) % 2 > 0, 1.1, .66)[:, None]
        add(rgb("e0bc74"), .1, mx(r - .165, abs(e[:, 2] + .25 * e[:, 0] ** 2) - .012) * .8, ("liso", weave))
        add(rgb("a87838"), .1, (np.hypot(r - .165, e[:, 2] + .25 * e[:, 0] ** 2) - .013) * .8)
        add(LEATH, .3, capsule(q, V(0, -.10, 0), V(0, .12, 0), .016))
    if C.get("suit"):                                              # lapela, gravata e botão; boina de cineasta e bigodinho de ponta virada
        z, dark = -.185 * fat - .018, tuple(np.array(C["shirt"]) * .62)
        add(dark, .1, mn(*[beam(b, V(q * .155, 1.475, z + .05), V(q * .020, 1.075, z - .010), .040, .026) for q in (-1, 1)]), ("liso", None))
        tie = lambda c, w: np.where((np.sin((w[:, 0] + w[:, 1]) * 95) > .35)[:, None], V(*rgb("f0c83c")), c)
        add(rgb("c0241c"), .5, mn(slab(b, (0, 1.455, z - .005), (.040, .032, .026), -.2), slab(b, (.006, 1.265, z - .012), (.046, .165, .014), .35)), ("liso", tie))
        add(rgb("4a2c14"), .8, mn(*[slab(b, (.0, y, z - .012), (.018, .018, .012)) for y in (1.03, .93)]), ("liso", None))
        add(WHITE, .1, slab(b, (.175, 1.36, z + .012), (.048, .030, .014), .3), ("liso", None))
        for e, w in ((a[0], a[1]), (a[2], a[3])):                      # a manga vai até o punho, com a camisa aparecendo
            add(C["shirt"], .1, beam(b, e, e + (w - e) * .74, .092, .084), suit)
            add(WHITE, .1, beam(b, e + (w - e) * .74, e + (w - e) * .84, .078, .078), ("liso", None))
        q = (h - V(.045, .245, .01)) @ rot("z", -13)
        add(rgb("7a1f2c"), .12, smin(ellipsoid(q, V(0, 0, 0), V(.315, .088, .285)), slab(q, (-.03, -.055, 0), (HW + .012, .035, HD_ + .012)), .03) * 1.30, ("liso", lambda c, w: c * (.80 + .3 * lump(w, (60, 60, 60)))[:, None]))
        add(rgb("7a1f2c"), .12, capsule(q, V(0, .07, 0), V(.03, .125, 0), .016) * 1.36, ("liso", None))
        m = [capsule(h, V(s * .010, -.086, -HD_ - .020), V(s * .085, -.098, -HD_ - .018), .013, .011) for s in (-1, 1)]
        m += [capsule(h, V(s * .085, -.098, -HD_ - .018), V(s * .132, -.062, -HD_ - .016), .011, .005) for s in (-1, 1)]
        add(C["hc"], .4, mn(*m[:2]) * 1.36, "fio"); add(C["hc"], .4, mn(*m[2:]) * 1.36, "fio")
    if C.get("film"):                                              # a câmera de manivela, com os dois rolos em cima
        Q, S = V(*C["film"]), rot("y", C.get("pan", -28))
        q = (b - Q) @ S
        add((.055, .050, .055), .9, box(q, V(0, 0, 0), V(.085, .115, .160), .014), ("liso", None))
        rim = lambda g: mx(np.hypot(g[:, 1], g[:, 2]) - .098, abs(g[:, 0]) - .030)
        for z in (-.088, .098):
            g = q - V(0, .205, z)
            add((.10, .095, .10), 1.0, rim(g), ("liso", None))
            add((.55, .50, .42), 1.8, mn(mx(abs(np.hypot(g[:, 1], g[:, 2]) - .078) - .007, abs(g[:, 0]) - .036), mx(np.hypot(g[:, 1], g[:, 2]) - .022, abs(g[:, 0]) - .042)), ("liso", None))
        e = np.hypot(q[:, 0], q[:, 1] - .01)
        add((.50, .46, .40), 1.8, mn(mx(e - .056, abs(q[:, 2] + .205) - .050), mx(e - .070, abs(q[:, 2] + .262) - .016)), ("liso", None))
        add((.05, .10, .22), 2.6, mx(e - .050, abs(q[:, 2] + .276) - .006), ("liso", None))
        add((.50, .28, .12), .4, mn(capsule(q, V(0, -.11, .02), V(0, -.25, .03), .026), capsule(q, V(.09, -.01, .05), V(.15, -.01, .05), .010)), ("liso", None))
        add((.60, .42, .16), 1.6, mn(box(q, V(.088, .045, 0), V(.004, .014, .100), .002), ellipsoid(q, V(.155, -.01, .05), V(.022, .022, .022))), ("liso", None))
        add(sk, .16, slab(q, (.0, -.175, -.01), (.050, .045, .050), 0, .02))
    if C.get("spade"):                                             # a pá mal escondida atrás das costas
        Q, S = V(.20, 1.05, .36), rot("z", -24)
        q = (b - Q) @ S
        add((.42, .24, .10), .3, mn(capsule(q, V(0, -.62, 0), V(0, .74, 0), .026), capsule(q, V(-.085, -.63, 0), V(.085, -.63, 0), .024)))
        u = q - V(0, .98, .03 * np.cos(0))
        tip = mx(abs(u[:, 0]) - .155 + .10 * (u[:, 1] / .25).clip(0, 1) ** 2, abs(u[:, 1]) - .24)
        add((.30, .31, .33), 2.2, mx(tip, abs(u[:, 2] - 1.6 * u[:, 0] ** 2) - .012) * .8)
        add((.24, .13, .06), .1, slab(u, (.0, .215, -.01), (.10, .035, .03), .3))
    return out


def cover(Q, S):
    m = motifs.mask(motifs.sanfona)

    def go(c, p):
        q = (p - Q) @ S
        n = len(m)
        x, y = q[:, 0] / .26, (q[:, 1] + .035) / .26
        on = (abs(x) < .5) & (abs(y) < .5)
        v = on & (m[((.5 - y) * n).astype(int).clip(0, n - 1), ((x + .5) * n).astype(int).clip(0, n - 1)] > .5)
        v |= (abs(q[:, 1] - .150) < .016) & (abs(q[:, 0]) < .11) & ((q[:, 0] * 34) % 1 < .72)
        v |= ((abs(q[:, 0]) > .136) & (abs(q[:, 0]) < .144)) | ((abs(q[:, 1]) > .186) & (abs(q[:, 1]) < .194))
        return np.where((v & (q[:, 2] < 0))[:, None], V(.05, .02, .015), c)
    return go


def lap(p, C, add):
    """Sentada: coxas, saia caindo do joelho, canela e chinelo."""
    f = C.get("fat", 1) ** .6
    d = mn(slab(p, (0, .665, -.20), (.33 * f, .135, .36), 0, .05), slab(p, (0, .54, -.52), (.345 * f, .23, .085), -.10, .04))
    add(C["skirt"], .08, d, C.get("spat"))
    if C.get("apron"): add(C["apron"], .08, mn(slab(p, (0, .70, -.24), (.225 * f, .118, .36)), slab(p, (0, .56, -.545), (.225 * f, .15, .085))), ("liso", linen))
    add(C["skin"], .16, mn(*[beam(p, (q * .15, .36, -.50), (q * .15, .08, -.52), .055) for q in (-1, 1)]), "pele")
    add(C["skin"], .16, mn(*[slab(p, (q * .155, .062, -.60), (.066, .036, .125)) for q in (-1, 1)]), "pele")
    add(C["shoe"], .4, mn(mn(*[slab(p, (q * .155, .018, -.60), (.080, .018, .150)) for q in (-1, 1)]), mn(*[slab(p, (q * .155, .085, -.63), (.074, .022, .030)) for q in (-1, 1)])))


def chair(p, C, add):
    """Cadeira de balanço de calçada: cano pintado e fio de plástico, encosto redondo."""
    steel, cord = C["chair"]
    q = (p - V(0, 1.14, .33)) @ rot("x", 10)
    e = np.hypot(q[:, 0] / .60, q[:, 1] / .66)
    ring = np.hypot((e - 1) * .60, q[:, 2]) - .026
    s = np.hypot((q[:, 0] + .023) % .046 - .023, q[:, 2]) - .0125
    u = p - V(0, .53, -.10)
    f = np.hypot(u[:, 0] / .52, u[:, 2] / .46)
    ring = mn(ring, np.hypot((f - 1) * .46, u[:, 1]) - .026)
    for x in (-1, 1):
        ring = mn(ring, np.hypot(np.hypot(p[:, 1] - 1.53, p[:, 2]) - 1.50, p[:, 0] - x * .47).clip(0) - .027 + 9 * (abs(p[:, 2]) - .60).clip(0))
        ring = mn(ring, capsule(p, V(x * .47, .08, -.36), V(x * .55, .84, -.40), .024))
        ring = mn(ring, capsule(p, V(x * .55, .84, -.40), V(x * .585, .92, .27), .030))
        ring = mn(ring, capsule(p, V(x * .47, .08, .36), V(x * .50, .56, .10), .024))
    add(steel, 1.2, ring * .85, ("liso", None))
    weave = lambda c, w: np.where((np.floor((w[:, 0] + .023) / .046) % 6 < 3)[:, None], V(*cord[0]), V(*cord[1]))
    add(cord[0], .9, mn(mx(s, (e - 1) * .60), mx(np.hypot((u[:, 0] + .023) % .046 - .023, u[:, 1]) - .0125, (f - 1) * .46)) * .9, ("liso", weave))


# ---------------------------------------------------------------- bichos e alma
def ghost(p, C):
    """Alma penada boazinha: lençol antigo, bracinho e chapéu de couro."""
    o, a = [], C.get("open", 0)
    y = p[:, 1]
    ang = np.arctan2(p[:, 0], -p[:, 2])
    r = .40 + .16 * ((1.35 - y) / 1.1).clip(0, 1) ** 1.3 + .035 * np.sin(ang * 7 + 2 * y) * ((1.4 - y) / 1.0).clip(0, 1)
    top = 1.62
    k = (y - top).clip(0)
    d = np.where(y > top, np.sqrt(np.hypot(p[:, 0], p[:, 2]) ** 2 + (k * .92) ** 2) - .40, (np.hypot(p[:, 0], p[:, 2]) - r) * .9)
    d = mx(d, (.44 + .10 * np.sin(ang * 5 + 1) + .05 * np.sin(ang * 9)) - y) * .8
    for q, v in ((-1, C["arms"][0]), (1, C["arms"][1])):
        d = smin(d, capsule(p, V(q * .34, 1.22, -.10), V(*v), .10, .062), .10)
    o.append(((.74, .82, .92), .3, ("liso", lambda c, w: c * (.84 + .30 * lump(w, (34, 2.6, 34)))[:, None]), d))
    f = p - V(0, 1.60, 0)
    z = -np.sqrt((.172 - f[:, 0] ** 2 - (f[:, 1].clip(0)) ** 2).clip(0)) - f[:, 2]
    eye = mn(*[np.hypot((f[:, 0] - q * .135) / .78, f[:, 1] - .04) - .082 for q in (-1, 1)])
    k = f[:, 1] + .13                                                 # sorriso; falando, a boca toda
    mouth = mx(np.hypot(f[:, 0], k * (1 - 6 * a)) - .095, k) if a else mx(abs(np.hypot(f[:, 0], k) - .080) - .016, k)
    shell = abs(d) - .012
    glow = mn(*[np.hypot(f[:, 0] - q * .135, f[:, 1] - .035) - .030 for q in (-1, 1)])
    o.append(((.02, .035, .07), .9, ("liso", None), mx(mx(shell, mn(eye, mouth)), p[:, 2])))
    o.append(((.30, 1.05, 2.6), 0, None, mx(mx(abs(d) - .022, glow), p[:, 2])))
    H_ = dict(who="cantor", skin=WHITE, look=C.get("look", 0), tilt=C.get("tilt", 0), nod=0, dip=.24, hat="couro", hair=9, shirt=WHITE, pants=WHITE, arms=((0, 1, 0),) * 4)
    hat = [k for k in troupe.person(p @ rot("y", 0) * V(1, 1, 1), H_) if isinstance(k[2], tuple) and k[2][0] == "cangaco"]
    return o + hat


def parrot(p, C):
    """Papagaio de madeira num poleiro."""
    o, a = [], C.get("open", 0)
    add = lambda c, g, d, t=None: o.append((c, g, t, d))
    G, LIM, YEL, BLU, RED = rgb("2f8a3c"), rgb("7fb83a"), rgb("ecc02e"), rgb("2f6fb4"), rgb("c8321f")
    add((.36, .19, .08), .3, mn(mn(capsule(p, V(-.52, .78, .0), V(.52, .78, .0), .038), capsule(p, V(0, .0, .06), V(0, .80, .03), .040)), mn(cyl(p, V(-.52, .78, 0), 0, .052, .03), cyl(p, V(.52, .78, 0), 0, .052, .03))))
    q = p @ rot("z", -6)
    body = smin(ellipsoid(q, V(0, 1.18, 0), V(.27, .40, .25)), ellipsoid(q, V(-.02, 1.50, -.05), V(.20, .20, .20)), .10)
    feather = lambda c, w: c * (.72 + .5 * (np.sin(w[:, 1] * 62 + 3 * np.sin(w[:, 0] * 40)) > -.2))[:, None]
    add(G, .25, body, feather)
    add(LIM, .2, ellipsoid(q, V(-.03, 1.14, -.09), V(.19, .30, .19)), feather)
    h = (q - V(-.02, 1.70, -.08)) @ rot("y", C.get("look", 24)) @ rot("z", C.get("tilt", 0))
    add(YEL, .25, smin(ellipsoid(h, V(0, 0, 0), V(.215, .215, .215)), slab(h, (0, -.10, .02), (.15, .10, .14), 0, .05), .05), feather)
    add(BLU, .25, ellipsoid(h, V(0, .125, -.075), V(.150, .115, .150)), feather)
    add((.92, .90, .84), .3, mn(*[ellipsoid(h, V(s * .135, .02, -.125), V(.062, .072, .062)) for s in (-1, 1)]), ("liso", None))
    add((.62, .22, .03), .9, mn(*[ellipsoid(h, V(s * .160, .025, -.158), V(.034, .040, .034)) for s in (-1, 1)]), ("liso", None))
    add((.01, .01, .01), 2., mn(*[ellipsoid(h, V(s * .170, .027, -.180), V(.019, .023, .017)) for s in (-1, 1)]), ("liso", None))
    up = smin(ellipsoid(h, V(0, -.015, -.235), V(.072, .078, .105)), capsule(h, V(0, -.02, -.32), V(0, -.125 + .3 * a, -.345), .045, .010), .04)
    low = capsule(h @ rot("x", 1), V(0, -.085, -.17), V(0, -.105 - 1.6 * a, -.255 + .5 * a), .046, .020)
    add((.055, .048, .05), 1.2, mn(up, low), ("liso", None))
    if a: add((.45, .10, .09), .5, capsule(h, V(0, -.075, -.18), V(0, -.09 - .8 * a, -.25), .022), ("liso", None))
    w = C.get("wing", 0)
    for s in (-1, 1):
        S = rot("z", s * (8 + w * (1 if s > 0 else .25)))
        g = (q - V(s * .245, 1.36, .02)) @ S
        for c, y0, y1, r in ((RED, .03, -.12, .100), (G, -.08, -.34, .098), (YEL, -.30, -.44, .078), (BLU, -.38, -.62, .064)):
            add(c, .25, mx(capsule(g * V(1, 1, .62), V(0, y0, 0), V(0, y1, .02), r, r * .78), abs(g[:, 0]) - .042) * .8, feather)
    for i, c in enumerate((BLU, RED, G)):
        add(c, .25, slab((q - V((i - 1) * .085, .60 - .05 * (i == 1), .16)) @ rot("x", -10) @ rot("z", (i - 1) * 5), (0, 0, 0), (.046, .30, .018), .25), feather)
    add((.30, .26, .24), .4, mn(*[slab(q, (s * .10, .80, -.045), (.052, .045, .055), 0, .02) for s in (-1, 1)]))
    return o


def donkey(p, C):
    """Doutor, o jumento: cabeça e pescoço, com cabresto e uma flor no pé da orelha."""
    o, a = [], C.get("open", 0)
    add = lambda c, g, d, t=None: o.append((c, g, t, d))
    GREY, PALE, DARK = (.25, .205, .185), (.62, .55, .46), (.085, .065, .06)
    b = p @ rot("y", -34)
    fur = lambda c, w: c * (.70 + .55 * lump(w, (60, 14, 60)))[:, None]
    add(GREY, .15, smin(beam(b, V(0, .30, .50), V(0, 1.36, .10), .33, .19), slab(b, (0, .35, .55), (.40, .40, .46), 0, .12), .12), fur)
    h = (b - V(0, 1.50, .02)) @ rot("x", C.get("nod", -26)) @ rot("z", C.get("tilt", 0))
    skull = smin(slab(h, (0, .0, -.02), (.205, .215, .22), .04, .05), beam(h, V(0, -.03, -.10), V(0, -.075, -.56), .170, .118), .07)
    add(GREY, .15, skull, fur)
    add(PALE, .15, smin(slab(h, (0, -.055, -.60), (.140, .108, .130), 0, .045), slab(h, (0, -.03, -.68), (.125, .085, .07), 0, .035), .03), "pelo")
    j = (h - V(0, -.12, -.16)) @ rot("x", -a * 250)
    add(PALE, .15, smin(beam(j, V(0, -.05, -.02), V(0, -.045, -.40), .095, .080), slab(j, (0, -.045, -.46), (.105, .050, .095), 0, .035), .03), "pelo")
    add((.25, .04, .04), .3, box(j, V(0, .012, -.28), V(.075, .012, .22), .01), ("liso", None))
    if a:
        add((.86, .80, .64), .8, mn(slab(h, (0, -.165, -.665), (.080, .028, .022)), slab(j, (0, .028, -.505), (.075, .030, .020))), ("liso", None))
        add((.60, .16, .15), .5, slab(j, (0, .022, -.34), (.052, .018, .12), 0, .015), ("liso", None))
    add((.03, .02, .02), .5, mn(*[ellipsoid(h, V(s * .070, -.005, -.735), V(.026, .034, .026)) for s in (-1, 1)]), ("liso", None))
    add(PALE, .15, mn(*[slab((h - V(s * .190, .055, -.13)), (0, 0, 0), (.030, .078, .092), 0, .02) for s in (-1, 1)]), "pelo")
    add((.93, .90, .84), .5, mn(*[ellipsoid(h, V(s * .205, .055, -.145), V(.032, .052, .062)) for s in (-1, 1)]), ("liso", None))
    add((.03, .018, .014), 2.2, mn(*[ellipsoid(h, V(s * .222, .050, -.160), V(.024, .038, .038)) for s in (-1, 1)]), ("liso", None))
    lid = .042 if not a else .075
    add(GREY, .15, mn(*[slab(h, (s * .205, .055 + lid + .02, -.14), (.045, .026, .080), 0, .015) for s in (-1, 1)]))
    for s in (-1, 1):
        t = C.get("ear", (12, 26))[(s + 1) // 2]
        e = (h - V(s * .125, .20, .06)) @ rot("z", -s * t) @ rot("x", -18)
        ear = mx(ellipsoid(e, V(0, .30, 0), V(.092, .34, .062)), -ellipsoid(e, V(0, .31, -.055), V(.058, .27, .045)))
        add(GREY, .15, ear * .9, fur)
        add((.46, .27, .22), .1, ellipsoid(e, V(0, .30, .000), V(.066, .28, .034)))
    mane = [capsule(b, V(0, 1.72 - .13 * i, .17 + .055 * i), V(.02 * (-1) ** i, 1.90 - .13 * i, .24 + .055 * i), .050, .020) for i in range(9)]
    add(DARK, .2, np.minimum.reduce(mane + [capsule(h, V(x, .22, -.02), V(x * 1.4, .15, -.20), .040, .014) for x in (-.06, 0, .06)]), "fio")
    band = lambda d, t, m: mx(d - .016, m - t)
    halter = mn(band(skull, .022, abs(h[:, 2] + .38)), band(skull, .022, abs(h[:, 2] - .10 + .0 * h[:, 1])))
    add(rgb("b0301f"), .3, halter, ("liso", lambda c, w: np.where((np.sin(w[:, 1] * 60) > .2)[:, None], c, V(*rgb("e2b23c")))))
    add((.80, .60, .22), 1.8, mn(*[np.hypot(np.hypot(h[:, 1] + .06, h[:, 2] + .38) - .032, h[:, 0] - s * .165) - .011 for s in (-1, 1)]), ("liso", None))
    f = (h - V(-.225, .205, -.05)) @ rot("y", -20)
    r, t = np.hypot(f[:, 0], f[:, 1]), np.arctan2(f[:, 1], f[:, 0])
    add(rgb("e8c02c"), .2, mx(r - .070 - .030 * np.cos(t * 6), abs(f[:, 2]) - .014) * .6, ("liso", None)); add((.30, .13, .04), .2, ellipsoid(f, V(0, 0, -.012), V(.030, .030, .020)))
    return o


# ---------------------------------------------------------------- quem é quem
DOWN = ((-.47, 1.08, -.06), (-.44, .80, -.22), (.47, 1.08, -.06), (.44, .80, -.22))
BEHIND = ((-.50, 1.10, .10), (-.34, .84, .24), (.50, 1.10, .10), (.34, .90, .26))
lift = lambda e, h: DOWN[:2] + (e, h)                               # só o braço da direita da tela
both = lambda e, h: ((-e[0], e[1], e[2]), (-h[0], h[1], h[2]), e, h)
bare = lambda one, /, **k: dict({q: v for q, v in turma[one].items() if q not in ("inst", "mic", "up", "ip", "ir", "sing")}, **k)
FLOWER = floral(rgb("f0dcc0"), rgb("c8382c"), rgb("e8b430"), 4.6)
CHITA = floral(rgb("234f86"), rgb("f0c83c"), rgb("d0402c"), 4.2)
NIGHT = floral(rgb("e8d4d0"), rgb("9a5c86"), rgb("d8a848"), 5.4)
LAP = ((-.45, 1.10, -.16), (-.18, .99, -.42), (.45, 1.10, -.16), (.18, .99, -.42))
OLD, MAN, LADY = (.004, .017), (.002, .019), (.004, .009)
zefinha = dict(who="zefinha", brow=OLD, skin=(.58, .33, .20), hc=(.44, .42, .40), hair=0, shirt=rgb("f0dcc0"), pat=FLOWER, skirt=rgb("f0dcc0"), spat=FLOWER, fat=.86, sh=.94, sleeve=.62, dip=0,
               specs=(.60, .36, .08), bun=1, shoe=rgb("b8322a"), chair=(rgb("e8e0cc"), (rgb("2f9a5a"), rgb("e8c43c"))), nod=4)
nenzinha = dict(who="nenzinha", brow=OLD, skin=(.36, .185, .105), hc=(.075, .05, .045), hair=0, shirt=rgb("234f86"), pat=CHITA, skirt=rgb("234f86"), spat=CHITA, fat=1.34, sh=1, sleeve=.72, dip=0,
                curlers=1, apron=rgb("efe4cc"), shoe=rgb("3a7ab0"), chair=(rgb("d8d4cc"), (rgb("d8406c"), rgb("3a8ac0"))), nod=4)
pitoco = bare("menino", who="pitoco", brow=OLD, hc=(.72, .70, .66), specs=(.20, .10, .04), nose=1, sleeve=.6, sh=1)
vo = bare("vo", brow=OLD, shirt=rgb("eadcd2"), skirt=rgb("eadcd2"), pat=NIGHT, spat=NIGHT, shawl=rgb("8a4a96"), dip=0)
seuze = dict(who="seuze", brow=(.004, .022), skin=(.20, .095, .05), hc=(.74, .70, .62), hair=0, hat="palha", shirt=rgb("eee6d2"), pants=rgb("35507c"), apron=rgb("2f7a48"), scarf=rgb("c0322a"), stache=1, cheeks=1, fat=1.12, sleeve=.72)
astolfo = dict(who="astolfo", brow=(.006, .010), skin=(.66, .36, .25), hc=(.13, .06, .03), hair=0, shirt=rgb("dcc79a"), pat=suit, pants=rgb("c8b084"), suit=1, specs=(.04, .03, .03), cheeks=1, fat=1.06, sleeve=1, sh=1)
JAW = .050
P = {
    "zefinha": (person, 16, dict(zefinha, sit=0, look=10, tilt=-3, arms=LAP)),
    "zefinha_fala": (person, 16, dict(zefinha, sit=-4, look=16, tilt=5, open=JAW, arms=LAP[:2] + ((.50, 1.10, -.22), (.30, 1.52, -.52)))),
    "nenzinha": (person, -16, dict(nenzinha, sit=0, look=-10, tilt=3, fan=10, arms=((-.52, 1.10, -.16), (-.20, .98, -.46), (.56, 1.08, -.20), (.30, 1.10, -.56)))),
    "nenzinha_fala": (person, -16, dict(nenzinha, sit=4, look=-16, tilt=-5, open=JAW, fan=-14, arms=((-.56, 1.12, -.22), (-.50, 1.46, -.50), (.56, 1.08, -.20), (.36, 1.20, -.56)))),
    "pitoco": (person, 6, dict(pitoco, look=4, tilt=-3, book=1, arms=DOWN[:2] + ((.48, 1.08, -.16), (.26, 1.02, -.44)))),
    "pitoco_fala": (person, 6, dict(pitoco, look=-4, tilt=4, open=JAW, book=1, arms=((-.50, 1.14, -.20), (-.52, 1.50, -.38), (.48, 1.08, -.16), (.30, 1.04, -.44)))),
    "vo": (person, -6, dict(vo, look=-4, tilt=2, arms=((-.45, 1.12, -.16), (-.10, 1.02, -.40), (.45, 1.12, -.16), (.10, 1.02, -.40)))),
    "vo_fala": (person, -6, dict(vo, look=6, tilt=-5, open=JAW, arms=((-.45, 1.12, -.16), (-.10, 1.02, -.40), (.50, 1.14, -.22), (.52, 1.50, -.40)))),
    "tiao": (person, 8, bare("cantor", brow=MAN, look=4, arms=DOWN)),
    "tiao_fala": (person, 8, bare("cantor", brow=MAN, look=-4, tilt=4, open=JAW, arms=both((.54, 1.12, -.20), (.56, 1.44, -.42)))),
    "tiao_pa": (person, 8, bare("cantor", brow=MAN, look=-14, tilt=-5, spade=1, open=JAW, arms=BEHIND)),
    "biu": (person, -8, bare("baixista", brow=MAN, beard=0, goatee=1, look=-4, arms=DOWN)),
    "biu_fala": (person, -8, bare("baixista", brow=MAN, beard=0, goatee=1, look=6, tilt=-4, open=JAW, arms=lift((.55, 1.14, -.20), (.60, 1.50, -.38)))),
    "biu_pa": (person, -8, bare("baixista", brow=MAN, beard=0, goatee=1, look=12, tilt=5, spade=1, open=JAW, arms=BEHIND)),
    "dorinha": (person, 8, bare("zabumba", brow=LADY, look=4, tilt=2, arms=DOWN)),
    "dorinha_fala": (person, 8, bare("zabumba", brow=LADY, look=-6, tilt=-6, open=JAW, arms=both((.52, 1.16, -.16), (.60, 1.54, -.30)))),
    "dorinha_pa": (person, 8, bare("zabumba", brow=LADY, look=-14, tilt=6, spade=1, open=JAW, arms=BEHIND)),
    "mundinho": (person, 6, bare("sanfoneiro", brow=MAN, look=2, tilt=-2, arms=((-.52, 1.08, -.14), (-.14, .98, -.40), (.52, 1.08, -.14), (.14, .98, -.40)))),
    "mundinho_fala": (person, 6, bare("sanfoneiro", brow=MAN, look=-6, tilt=4, open=JAW, arms=((-.52, 1.08, -.14), (-.14, .98, -.40), (.56, 1.12, -.22), (.50, 1.46, -.48)))),
    "tonho": (person, -8, bare("triangulo", brow=MAN, look=-4, tilt=3, arms=DOWN)),
    "tonho_fala": (person, -8, bare("triangulo", brow=MAN, look=6, tilt=-5, open=JAW, arms=((-.54, 1.16, -.18), (-.60, 1.52, -.34)) + DOWN[2:])),
    "tonho_pa": (person, -8, bare("triangulo", brow=MAN, look=14, tilt=-6, spade=1, open=JAW, arms=BEHIND)),
    "rosa": (person, -6, bare("cantora", brow=LADY, look=-2, tilt=2, arms=DOWN[:2] + ((.52, 1.12, -.10), (.34, .96, -.26)))),
    "rosa_fala": (person, -6, bare("cantora", brow=LADY, look=6, tilt=-5, open=JAW, arms=((-.50, 1.14, -.20), (-.52, 1.48, -.40), (.52, 1.12, -.10), (.34, .96, -.26)))),
    "seuze": (person, 6, dict(seuze, look=2, tilt=-2, arms=((-.54, 1.12, -.02), (-.34, .94, -.24), (.54, 1.12, -.02), (.34, .94, -.24)))),
    "seuze_fala": (person, 6, dict(seuze, look=-6, tilt=5, open=JAW, arms=((-.54, 1.12, -.02), (-.34, .94, -.24), (.56, 1.14, -.20), (.60, 1.52, -.34)))),
    "astolfo": (person, 8, dict(astolfo, look=4, tilt=-3, film=(.24, 1.18, -.44), arms=DOWN[:2] + ((.50, 1.08, -.12), (.25, 1.00, -.42)))),
    "astolfo_fala": (person, 8, dict(astolfo, look=-6, tilt=5, open=JAW, film=(.26, 1.14, -.44), arms=((-.52, 1.16, -.18), (-.56, 1.56, -.34), (.50, 1.06, -.12), (.27, .96, -.42)))),
    "astolfo_pa": (person, 8, dict(astolfo, look=-14, tilt=-5, spade=1, open=JAW, arms=BEHIND)),
    "alma": (ghost, 8, dict(look=0, tilt=-4, arms=((-.56, 1.06, -.22), (.56, 1.06, -.22)))),
    "alma_fala": (ghost, 8, dict(look=0, tilt=6, open=.035, arms=((-.62, 1.40, -.24), (.62, 1.44, -.24)))),
    "repente": (parrot, 14, dict(look=22, tilt=6)),
    "repente_fala": (parrot, 14, dict(look=22, tilt=-8, open=.055, wing=52)),
    "doutor": (donkey, 0, dict(nod=-30, tilt=-3)),
    "doutor_fala": (donkey, 0, dict(nod=-8, tilt=4, open=.085, ear=(30, 8))),
}
for k in [k for k in P if P[k][2].get("open")]:                       # quem fala: a pose de boca fechada, e a de queixo aberto
    fn, yaw, C = P[k]
    P[k], P[k + "_boca"] = (fn, yaw, {q: v for q, v in C.items() if q != "open"}), (fn, yaw, C)
ZOOM = dict(zefinha=.90, nenzinha=.90, repente=1.32, doutor=1.22, alma=1)
BASE = dict(zefinha=-.13, nenzinha=-.13, repente=.42, doutor=.80, alma=.30)  # altura do mundo na beira de baixo; quem está em pé é cortado abaixo do joelho


def warm(p, n, vd, alb, gl, ao, dist):
    """Sol baixo, vindo da esquerda e da frente; o céu enche a sombra, e o clarão do poente acende a beira de trás."""
    t, s = np.full(len(p), .05), np.ones(len(p))
    q = p + n * .012
    for _ in range(14):
        r = dist(q + SUN * t[:, None])
        s = mn(s, np.where(t < 2.2, 10 * r / t, 1)).clip(0, 1)
        t += r.clip(.04, .3)
    dif = (n @ SUN).clip(0) * s
    hv = SUN + vd
    hv /= length(hv)[:, None]
    sp = (n * hv).sum(-1).clip(0) ** 34 * s * gl
    rim = (1 - (n * vd).sum(-1).clip(0, 1)) ** 2.4 * (.25 + 1.1 * (n @ BACK).clip(0))
    c = alb * (dif[:, None] * V(1.75, 1.18, .66) + ao[:, None] * ((.5 + .5 * n[:, 1:2]) * V(.34, .38, .50) + (.5 - .5 * n[:, 1:2]) * V(.30, .17, .10)) + (n @ BACK).clip(0)[:, None] * ao[:, None] * V(.55, .30, .26))
    c += sp[:, None] * V(1, .80, .52) * .6 + rim[:, None] * V(.85, .42, .22) * .55 * ao[:, None]
    return np.where((alb.max(-1) > 1.5)[:, None], alb, c)


def shoot(a):
    """Um recorte: (nome, amostras por lado) -> imagem H x W."""
    name, ss = a
    fn, yaw, C = P[name]
    who = name.split("_")[0]
    w, h, u = W * ss, H * ss, UNIT * ss * ZOOM.get(who, .93)
    y, x = np.mgrid[0:h, 0:w] + .5
    lo = BASE.get(who, .30)
    at = np.stack([(x - w / 2) / u, lo + (h - y) / u, x * 0], -1)       # o ponto em z = 0 que cada raio atravessa
    R = rot("y", yaw) @ rot("x", C.get("sit") or 0)                    # a cadeira balança com a pessoa
    d = at - EYE
    d = (d / np.linalg.norm(d, axis=-1, keepdims=True)).reshape(-1, 3)
    o, ld = EYE @ R, d @ R
    dist = lambda p: np.minimum.reduce([k[3] for k in fn(p, C)])
    t = np.full(len(d), 7.6)
    live, hit = np.arange(len(d)), np.zeros(len(d), bool)
    for _ in range(80):
        q = dist(o + ld[live] * t[live, None])
        t[live] += q * .9
        ok = q < .0028
        hit[live[ok]] = True
        live = live[~ok & (t[live] < 10.7)]
        if not len(live): break
    p = o + ld[hit] * t[hit, None]
    parts = fn(p, C)
    m = np.stack([k[3] for k in parts]).argmin(0)
    alb, gl, keep = np.zeros((len(p), 3)), np.zeros(len(p)), np.zeros(len(p), bool)
    for k, (c, g, pat, _) in enumerate(parts):
        s = m == k
        if not s.any(): continue
        base = np.tile(np.array(c, float), (s.sum(), 1))
        clean = isinstance(pat, tuple) and pat[0] in ("liso", "rosto")
        f = pat[1] if isinstance(pat, tuple) and pat[0] == "liso" else pat
        alb[s] = f(base, p[s]) if callable(f) else troupe.paint(base, f, p[s], None)
        gl[s], keep[s] = g, clean
    side = lambda q, e: np.stack([dist(q + V(*(e if j == k else 0 for j in range(3)))) - dist(q - V(*(e if j == k else 0 for j in range(3)))) for k in range(3)], -1)
    unit = lambda v: v / mx(length(v), 1e-9)[:, None]
    n = unit(side(p, .004))
    ao = (1 - 5 * sum((.06 * j - dist(p + n * .06 * j)).clip(0) / 2 ** j for j in (1, 2, 3))).clip(.22, 1)
    cut = unit(side(troupe.knife(p, V(.085, .15, .085)), .02))
    n = unit(np.where((((cut * n).sum(-1) > .72) & ~keep)[:, None], .72 * n + .28 * cut, n))
    v = .55 * lump(p, (46, 3.2, 46)) + .45 * lump(p, (120, 7, 120))
    glow = alb.max(-1) > 1.5
    chip = lump(p, (16, 5, 16)) * .7 + v * .45
    worn = ((chip - .74) * 14).clip(0, 1) * (alb.mean(-1) > .035) * ~glow * ~keep
    bare_ = V(.44, .25, .115) * (.5 + .9 * v)[:, None]
    alb = np.where((glow | keep)[:, None], alb, alb * (.62 + .72 * v)[:, None] * (1 - worn[:, None]) + bare_ * worn[:, None])
    c = warm(p @ R.T, n @ R.T, -d[hit], alb, gl * (1 - .7 * worn), ao, lambda q: dist(q @ R))
    im = np.zeros((len(d), 4))
    im[hit, :3], im[hit, 3] = c, 1
    if fn is ghost:                                                 # lençol de luz: mais ralo no meio e embaixo
        cloth = m == 0
        face = (n @ R.T * -d[hit]).sum(-1).clip(0, 1)
        yy = p[:, 1]
        al = (.62 + .36 * (1 - face) ** 1.2) * ((yy - .40) / .75).clip(0, 1) ** .8
        im[hit, 3] = np.where(cloth, al, np.where(m == 1, .86, 1))
        lum = c.mean(-1, keepdims=True)
        im[hit, :3] = np.where(cloth[:, None], (.45 * c + .55 * lum) * V(.72, .98, 1.32) + V(.10, .22, .42) * ((1 - face) ** 1.5)[:, None], c)
    im = im.reshape(h, w, 4)
    rgb_ = (1 - np.exp(-im[..., :3] * 1.5)) ** (1 / 1.45)
    if fn is person: rgb_, im[..., 3] = strings(rgb_, im[..., 3], C, R, lo, u, w, h, x, y)
    k = im[..., 3:]                                                  # reduz com a cor já multiplicada pelo alfa: beira limpa
    q = np.dstack([rgb_ * k, k]).reshape(H, ss, W, ss, 4).mean((1, 3))
    if fn is ghost:
        b = np.asarray(Image.fromarray((q[..., 3] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))) / 255.
        halo = (b * .42 * (1 - q[..., 3]))[..., None]
        q = np.dstack([q[..., :3] + halo * V(.45, .75, 1.), q[..., 3:] + halo])
    al = q[..., 3:].clip(0, 1)
    return name, Image.fromarray((np.dstack([(q[..., :3] / mx(al, 1e-3)).clip(0, 1), al]) * 255 + .5).astype(np.uint8), "RGBA")


def strings(c, a, C, R, lo, u, w, h, x, y):
    """As cordinhas, da cabeça e das mãos, sumindo antes do alto do recorte."""
    sit = C.get("sit")
    for q in (V(0, 2.36, -.02), V(*C["arms"][1]), V(*C["arms"][3])):
        if sit is not None: q = q - V(0, .30, 0)
        q = R @ q
        k = 9 / (9 + q[2])
        X, Y = w / 2 + q[0] * k * u, h - ((q[1] - EYE[1]) * k + EYE[1] - lo) * u
        t = ((Y - y) / max(Y, 1)).clip(0, 1)
        on = (1.15 - abs(x - X - (X - w / 2) * .05 * t) / (.0042 * u)).clip(0, 1) * (y < Y) * (.62 * (1 - t) ** .7) * (y / (.10 * h)).clip(0, 1)
        c = c * (1 - on[..., None]) + V(.93, .82, .62) * on[..., None]
        a = a + (1 - a) * on
    return c, a


def mouth(shut, wide):
    """Só os pontos que mudam quando a boca abre, e onde eles ficam no recorte."""
    a, b = (np.asarray(im).astype(int) for im in (shut, wide))
    on = abs(a - b).max(-1) > 3
    ys, xs = np.nonzero(on.any(1))[0], np.nonzero(on.any(0))[0]
    box_ = (int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1)
    return Image.fromarray((b * on[..., None]).astype(np.uint8), "RGBA").crop(box_), box_


def dolls(ss=2):
    with ProcessPoolExecutor(4) as ex:
        shots = dict(ex.map(shoot, [(k, ss) for k in P]))
    boxes, at = {}, {}
    for who in dict.fromkeys(k.split("_")[0] for k in P):           # as poses da mesma pessoa saem do mesmo tamanho: a troca não pula
        mine = [k for k in P if k.split("_")[0] == who]
        a = np.max([np.asarray(shots[k])[..., 3] for k in mine], 0) > 10
        xs = np.nonzero(a.any(0))[0]
        half = int(min(W // 2, max(W // 2 - xs[0], xs[-1] + 1 - W // 2) + 1))
        for k in mine:
            if k.endswith("_boca"):
                boxes[k], (x, y, *_) = mouth(shots[k[:-5]], shots[k])
                at[k] = [x - int(W // 2 - half), y]
            else: boxes[k] = shots[k].crop((W // 2 - half, 0, W // 2 + half, H))
    wide, x, y, row, pos = 2048, 2, 2, 0, {}
    for k in sorted(boxes, key=lambda k: -boxes[k].height):
        im = boxes[k]
        if x + im.width + 2 > wide: x, y, row = 2, y + row + 4, 0
        pos[k] = [x, y, im.width, im.height, *at.get(k, ())]
        x, row = x + im.width + 4, max(row, im.height)
    sheet = Image.new("RGBA", (wide, y + row + 2), (0, 0, 0, 0))
    for k, (a, b, *_) in pos.items(): sheet.paste(boxes[k], (a, b))
    out = ROOT / "web/assets/causo"
    out.mkdir(parents=True, exist_ok=True)
    save(sheet, out / "bonecos.webp", 440)
    palcos.files()
    (ROOT / "shared/causo-bonecos.json").write_text(json.dumps(dict(sorted(pos.items())), separators=(",", ":")) + "\n")


def save(im, f, kb):
    """A maior qualidade que cabe no orçamento."""
    for q in range(88, 20, -4):
        im.save(f, quality=q, alpha_quality=80, method=6)
        if f.stat().st_size <= kb * 1024: break
    print(f.name, im.size, "qualidade", q, f.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    what = sys.argv[1:]
    if what and what[0] == "prova":
        ss, names = int(what[2]), what[3:]
        with ProcessPoolExecutor(4) as ex: ims = [im for _, im in ex.map(shoot, [(k, ss) for k in names])]
        n = min(8, len(ims))
        im = Image.new("RGBA", (W * n, H * -(-len(ims) // n)), (150, 128, 112, 255))
        for i, q in enumerate(ims): im.alpha_composite(q, (i % n * W, i // n * H))
        im.convert("RGB").save(what[1])
    else: dolls()
