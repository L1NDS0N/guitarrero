"""Pinos, alvos e setas da web e do Android: relevo em 3D, visto de cima a 30 graus, em latão martelado, esmalte e madeira.

O disco do PS1 usa o mesmo relevo, por ps1_board.py. Folha para conferir: python3 tools/pins.py folha.png
"""
import sys

import numpy as np
from PIL import Image

from sculpt import blur, light, noise, norm
import motifs

W, H, SS, MID = 256, 192, 2, 126                  # tamanho do desenho; linha do centro do pino na mesa
UNIT, N, TOP = 112, 900, .64                      # pontos por raio (sobra a sombra); malha do relevo; altura máxima
LANES = [(18, 176, 58), (222, 32, 30), (246, 190, 14), (30, 92, 236), (244, 112, 12), (146, 44, 220)]
SPECTRAL = (70, 205, 255)
BRASS, IRON, WOODEN, ENAMEL, CREAM, FIRE = range(6)
ALB = {BRASS: (226, 164, 74), IRON: (120, 112, 112), WOODEN: (92, 50, 27), CREAM: (255, 238, 200)}

g = np.linspace(-1.06, 1.06, N)
X, Y = np.meshgrid(g, g)
R, T = np.hypot(X, Y), np.arctan2(Y, X)
STEP = g[1] - g[0]
HAMMER = noise(N, N, [(26, 26), (54, 54)], 8)
FIBER = noise(N, N, [(9, 130), (20, 300)], 12)


def smooth(a, b, v):
    t = ((v - a) / (b - a)).clip(0, 1)
    return t * t * (3 - 2 * t)


def base():
    """Aro de latão com corda torcida na beira e uma canaleta escura por dentro."""
    h = np.zeros((N, N))
    m = np.full((N, N), BRASS)
    rope = np.sqrt((1 - ((R - .905) / .088) ** 2).clip(0, 1))
    h += rope * (.15 + .034 * np.sin(T * 30 + (R - .9) * 46))
    h = np.maximum(h, (R < .99) * .035)
    h = np.maximum(h, (R < .815) * .10 + (HAMMER - .5) * .012 * (R < .815))
    return h, m


def pin(kind):
    h, m = base()
    if kind == "target":                                    # assento vazado: madeira no fundo, esmalte em volta
        h = np.where(R < .80, .10 + .075 * np.sin(np.pi * ((R - .55) / .25).clip(0, 1)), h)
        m[(R < .775) & (R > .565)] = ENAMEL
        well = R < .54
        h = np.where(well, .012 + .012 * FIBER + .03 * smooth(.16, .10, R), h)
        m[well] = WOODEN
        m[R < .15] = IRON
        return h, m
    if kind == "target_on":                                 # o miolo sobe, aceso
        h = np.where(R < .80, .10 + .075 * np.sin(np.pi * ((R - .55) / .25).clip(0, 1)), h)
        m[(R < .775) & (R > .565)] = ENAMEL
        top = R < .53
        h = np.where(top, .13 + .15 * np.sqrt((1 - (R / .56) ** 2).clip(0, 1)), h)
        m[top] = FIRE
        return h, m
    body = R < .74                                          # tambor com cúpula: a lateral aparece
    dome = .26 + .19 * np.sqrt((1 - (R / .80) ** 2).clip(0, 1))
    h = np.where(body, dome, h)
    m[body] = ENAMEL
    rim = (R > .645) & (R < .70)                            # cercadura; a lateral fica no esmalte, para a cor aparecer de longe
    m[rim] = BRASS
    h += .018 * rim
    if callable(kind):                                      # gravura em filetes de latão
        e = look_up(motifs.mask(kind), X / .63, Y / .63)
        h += .030 * e
        m[e > .5] = BRASS
    elif kind == "hopo":                                    # lamparina: o miolo é luz
        ring = np.abs(R - .50) < .036
        h += .03 * ring
        m[ring] = BRASS
        lamp = R < .465
        h = np.where(lamp, .37 + .13 * np.sqrt((1 - (R / .50) ** 2).clip(0, 1)), h)
        m[lamp] = FIRE
    elif kind == "star":                                    # estrela de osso, facetada, com filete de latão
        s, k = R / .70, np.pi / 5
        a = np.abs((T - np.pi / 2 + k) % (2 * k) - k)
        px, py = .45 * np.cos(k), .45 * np.sin(k)           # reentrância da estrela
        lim = py / (py * np.cos(a) + (1 - px) * np.sin(a))  # beira da estrela em cada ângulo
        f = s / lim                                         # 0 no centro, 1 na beira da estrela
        h = np.where(f < 1.0, np.maximum(h, .44) + .02, h)
        m[f < 1.0] = BRASS
        bone = f < .86
        h = np.where(bone, .47 + .12 * (1 - f / .86), h)
        m[bone] = CREAM
        gemm = R < .15
        h = np.where(gemm, .575 + .05 * np.sqrt((1 - (R / .16) ** 2).clip(0, 1)), h)
        m[gemm] = ENAMEL
    return h, m


def look_up(a, x, y):
    """Recorte de motifs.py nas posições x, y (de -1 a 1); fora dele, zero."""
    k = len(a) - 1
    i, j = ((1 - y) / 2 * k).round(), ((x + 1) / 2 * k).round()
    ok = (i >= 0) & (i <= k) & (j >= 0) & (j <= k)
    return np.where(ok, blur(a, 2)[i.clip(0, k).astype(int), j.clip(0, k).astype(int)], 0)


def look(a, x, y):
    fx, fy = ((x + 1.06) / STEP).clip(0, N - 1.01), ((y + 1.06) / STEP).clip(0, N - 1.01)
    ix, iy = fx.astype(int), fy.astype(int)
    fx, fy = fx - ix, fy - iy
    if a.ndim == 3:
        fx, fy = fx[..., None], fy[..., None]
    return (a[iy, ix] * (1 - fx) + a[iy, ix + 1] * fx) * (1 - fy) + (a[iy + 1, ix] * (1 - fx) + a[iy + 1, ix + 1] * fx) * fy


def march(h, up):
    """Raio por ponto da imagem, de cima para baixo: onde encosta no relevo. up: visto bem de cima, como botão da lateral; 2: do alto, como na esteira do PS1."""
    SIN, COS = ((.5, .8660254), (.94, .3412), (.72, .694))[up]
    size, mid = (W, 138) if up else (H, MID)
    py, px = np.mgrid[0:size * SS, 0:W * SS]
    u, v = ((px + .5) / SS - W / 2) / UNIT, (mid - (py + .5) / SS) / UNIT
    hit, z = np.zeros(u.shape, bool), np.zeros(u.shape)
    for q in np.linspace(TOP, 0, 260):
        new = ~hit & (look(h, u, (v - q * COS) / SIN) >= q) & (np.hypot(u, (v - q * COS) / SIN) < 1)
        z[new] = q
        hit |= new
    return hit, u, (v - z * COS) / SIN, np.hypot(u * .97, (v + .035) / SIN * .97), np.array([0, -COS, SIN])


def shade(kind, color, glow=0., up=False):
    h, m = pin(kind)
    s = blur(h, 2)
    ao = (1 - (blur(s, 26) - s).clip(0, 1) * 5.5).clip(.25, 1)
    bump = s + (HAMMER - .5) * .012 * (m == BRASS)
    gy, gx = np.gradient(bump, STEP)
    n = np.dstack([-gx, -gy, np.ones_like(gx)])
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    hit, x, y, far, eye = march(s, up)
    n = look(n, x, y)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    k = m[((y + 1.06) / STEP).round().clip(0, N - 1).astype(int), ((x + 1.06) / STEP).round().clip(0, N - 1).astype(int)]
    ao = look(ao, x, y)
    hot = tuple(c + (255 - c) * .5 for c in color)
    alb = np.zeros((*x.shape, 3))
    for i, c in {**ALB, ENAMEL: color, FIRE: hot}.items():
        alb[k == i] = c
    fib = look(FIBER, x, y)[..., None]
    alb = np.where((k == WOODEN)[..., None], alb * (.45 + 1.1 * fib), alb)
    key, fire, moon = norm((-.42, -.38, .84)), norm((.25, .92, .42)), norm((.85, -.25, .38))      # a fogueira fica no fundo da esteira
    dot = lambda l: (n @ l).clip(0, 1)[..., None]
    c = alb * (.20 + .80 * dot(key) + dot(fire) * np.array([.62, .34, .14]) + dot(moon) * np.array([.05, .08, .16]))
    r = 2 * (n @ eye)[..., None] * n - eye
    rz, ry = r[..., 2], r[..., 1]
    sky = np.interp(rz, [-1, -.15, .05, .30, .55, .80, 1], [18, 26, 46, 120, 235, 150, 90])[..., None] * np.array([1, .95, .88])
    sky += ((ry - .35).clip(0, 1) * 210)[..., None] * np.array([1, .52, .16])                     # reflexo do fogo
    metal = np.isin(k, (BRASS, IRON))[..., None]
    c = np.where(metal, c * .42 + sky * alb / 255 * .95, c)
    half = lambda l: (n @ norm(l + eye)).clip(0, 1)
    gloss = np.select([k == ENAMEL, k == CREAM, k == BRASS, k == FIRE], [1., .35, .55, .5], .12)[..., None]
    c += gloss * (half(key)[..., None] ** 90 * np.array([255, 250, 238]) + half(key)[..., None] ** 12 * 34 + half(fire)[..., None] ** 34 * np.array([210, 116, 44]))
    fres = (1 - (n @ eye).clip(0, 1))[..., None] ** 3
    c += np.where((k == ENAMEL)[..., None], fres * (np.array(color) * .55 + 30), 0)               # a beira do esmalte acende
    c *= ao[..., None] ** 1.25
    lit = (k == FIRE)[..., None]
    core = (1 - np.hypot(x, y)[..., None] / .55).clip(0, 1) ** .5
    c = np.where(lit, c * .30 + np.array(hot) * .62 + core ** 1.6 * 165, c)
    if glow:                                                # luz da própria cor nos vizinhos do miolo e no Fogo Assombrado
        c += np.where(lit, 0, np.array(color) * glow * (1.15 - np.hypot(x, y)[..., None]).clip(0, 1))
    a = np.where(hit, 255., 150 * smooth(1.13, .92, far))    # em volta, a sombra na madeira
    im = np.dstack([c.clip(0, 255) * hit[..., None], a])
    im = im.reshape(-1, SS, W, SS, 4).mean((1, 3))
    al = im[..., 3:]
    im[..., :3] = im[..., :3] * 255 / al.clip(1)
    return Image.fromarray(im.clip(0, 255).astype(np.uint8), "RGBA")


RED, CREAM_F, COAL, ROPE = (222, 46, 30), (255, 240, 206), (62, 54, 62), (212, 160, 66)


def _shaft(x0, x1, r):
    return lambda x, y, a: np.hypot(x - x.clip(x0, x1), y) - r


def _tip(back, half, barb):
    n = np.hypot(.95 - back, half)
    return lambda x, y, a: np.maximum(((x - .95) * half + a * (.95 - back)) / n, back - x - barb * a / half)


def _feather(x0, x1, half):
    def f(x, y, a):
        q = x + a * .9
        t = ((q - x0) / (x1 - x0)).clip(0, 1)
        return np.maximum(np.maximum(np.maximum(x0 - q, q - x1), a - half * np.sin(np.pi * t * .62 + .35).clip(0, 1)), .012 - a)
    return f


def _bound(x0, x1):
    return lambda x, y, a: np.maximum(np.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2, a - .056)


def _stripe(c, d, thin=.2, slope=.9, rate=16, both=True):
    return lambda x, y, a: np.where((((x + (a if both else y) * slope) * rate % 1) < thin)[..., None], np.array(d, float), np.array(c, float))


# forma, cor, altura, brilho; a última peça fica por cima
ARROWS = {
    "indigena": [(_feather(-.92, -.45, .24), _stripe(RED, (120, 16, 14)), .03, .1), (_feather(-.70, -.55, .23), _stripe(CREAM_F, (190, 160, 110)), .03, .1),
                 (_shaft(-.92, .62, .034), (178, 108, 56), .04, .3), (_tip(.46, .21, .06), (176, 188, 202), .10, .8), (_bound(.38, .54), _stripe(RED, (98, 18, 12), .35, .5, 26, False), .05, .3)],
    "cangaco": [(_feather(-.92, -.42, .25), _stripe(COAL, (168, 150, 150)), .03, .1), (_shaft(-.92, .55, .034), (214, 146, 82), .04, .3), (_tip(.42, .19, -.10), (206, 212, 226), .10, 1.),
                (_bound(.28, .46), _stripe(ROPE, (92, 62, 22), .35, .5, 26, False), .05, .3), (_bound(-.40, -.28), _stripe(RED, (98, 18, 12), .35, .5, 26, False), .05, .3)],
}


def arrow(style, left=False):
    """Flecha deitada, de 256x128: pena, haste, ponta e amarração. A de apontar para cima é girada pelo jogo."""
    s, w, h = 2, 256, 128
    y, x = np.mgrid[0:h * s, 0:w * s].astype(float)
    x, y = (x + .5) / (w * s / 2) - 1, ((y + .5) / (h * s / 2) - 1) * h / w
    if left:
        x = -x
    a = np.abs(y)
    grain = noise(h * s, w * s, [(60, 8), (130, 18)], 4)[..., None]
    out, hgt, alb, shine = np.full(x.shape, 9.), np.zeros(x.shape), np.zeros((*x.shape, 3)), np.zeros(x.shape)
    for f, c, top, g in ARROWS[style]:
        d = f(x, y, a)
        m = d < 0
        out = np.minimum(out, d)
        alb = np.where(m[..., None], (c(x, y, a) if callable(c) else np.array(c, float)) * (.84 + .32 * grain), alb)
        hgt, shine = np.where(m, top * .4 + np.minimum(-d, top), hgt), np.where(m, g, shine)
    gy, gx = np.gradient(blur(hgt * 1.6, 1), 2 / (w * s))
    n = np.dstack([-gx, -gy, np.ones_like(gx)])
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    dot = lambda l: (n @ norm(l)).clip(0, 1)[..., None]
    c = alb * (.50 + .74 * dot((-.35, -.75, .55)) + dot((.1, .9, .4)) * np.array([.5, .26, .08])) + shine[..., None] * dot((-.2, -.5, .84)) ** 30 * 190
    al = np.maximum((out < .030) * 1., (blur((out < .02).astype(float), 9) * 1.3).clip(0, .7))      # contorno de tinta e sombra
    c = np.where((out < 0)[..., None], c, np.array([22, 10, 10]))
    im = np.dstack([c.clip(0, 255) * al[..., None], al * 255]).reshape(h, s, w, s, 4).mean((1, 3))
    im[..., :3] = im[..., :3] * 255 / im[..., 3:].clip(1)
    return Image.fromarray(im.clip(0, 255).astype(np.uint8), "RGBA")


def deck():
    """Tábua da esteira (metade de cima do ladrilho emenda com a de baixo) e, à direita, o trilho entalhado das bordas."""
    P, L, w = 896, 512, 1024
    out = np.zeros((L, w, 3))
    y, x = np.mgrid[0:L, 0:P].astype(float)
    n = 7                                                   # tábuas estreitas, com emendas desencontradas
    pw = P // n
    r = np.random.default_rng(6)
    alb, hgt = np.zeros((L, P, 3)), np.zeros((L, P))
    for i in range(n):
        q = slice(i * pw, (i + 1) * pw)
        px, py = x[:, q] - i * pw, y[:, q]
        joint = int(r.integers(40, L - 40))
        far = np.abs((py - joint + L / 2) % L - L / 2)
        warp = noise(L, pw, [(3, 2), (7, 3)], 60 + i) * 26
        for cx, cy, rad in [(r.uniform(.25, .75) * pw, r.uniform(0, L), r.uniform(9, 16)) for _ in range(1 + i % 2)]:      # nós: o veio desvia deles
            dy = (py - cy + L / 2) % L - L / 2
            d = np.hypot((px - cx) * 1.0, dy * .42)
            warp += 34 * np.exp(-(d / rad / 1.5) ** 2) * np.sign(px - cx + .1)
            hgt[:, q] -= 2.4 * np.exp(-(d / rad) ** 4)
            alb[:, q] -= (np.exp(-(d / rad) ** 4) * 34)[..., None]
        ring = .5 + .5 * np.sin((px + warp) * .42 + i * 9)
        thin = noise(L, pw, [(6, 56), (12, 120)], 30 + i)
        stain = noise(L, pw, [(4, 2), (9, 5), (24, 11)], 90 + i)
        tone = (.50 + .20 * ring ** 2 + .42 * (thin - .5) + .55 * (stain - .5)) * r.uniform(.80, 1.12)
        edge = np.minimum(px, pw - 1 - px)
        alb[:, q] += np.array([22, 11, 8]) + tone[..., None].clip(.08) * np.array([150, 84, 46])
        hgt[:, q] += ring * .9 + thin * 1.9 + np.minimum(1, edge / 9) * 6 + np.minimum(1, far / 6) * 4
        dark = np.minimum(np.minimum(1, (edge + .6) / 4), np.minimum(1, (far + .4) / 3))
        alb[:, q] *= (.16 + .84 * dark)[..., None]
        for nx in (.24, .76):                               # cravos de ferro, dois em cada ponta de tábua
            for s in (-17, 17):
                d = np.hypot(px - nx * pw, (py - joint - s + L / 2) % L - L / 2)
                hgt[:, q] += 3.4 * np.sqrt((1 - (d / 6.2) ** 2).clip(0))
                alb[:, q] = np.where((d < 6.2)[..., None], np.array([92, 82, 80]), alb[:, q] * (1 - .55 * np.exp(-(d / 10) ** 2))[..., None])
    wrap = lambda a: np.concatenate([a[-32:], a, a[:32]])
    out[:, :P] = light(wrap(alb), wrap(hgt), .62, gloss=.16, amb=.40, moon=.7, shin=18)[32:-32]
    ry, rx = np.mgrid[0:L, 0:w - P].astype(float)           # trilho: madeira escura, corda e losangos de latão
    t = rx / (w - P) * 2 - 1
    h = np.sqrt((1 - (t * .96) ** 2).clip(0)) * 20
    a = np.array([92, 46, 24]) * (.72 + .5 * noise(L, w - P, [(8, 24), (16, 60)], 77))[..., None]
    di = np.abs(t) / .52 + np.abs((ry % 64) - 32) / 24
    h += 5 * (di < 1) + 3 * np.sqrt((1 - ((np.abs(t) - .80) / .13) ** 2).clip(0)) * (1 + .5 * np.sin(ry * np.pi / 8 + t * 6))
    a = np.where((di < 1)[..., None], np.array([236, 164, 66]) * (.75 + .4 * (1 - di.clip(0, 1)))[..., None], a)
    a = np.where((np.abs(np.abs(t) - .80) < .13)[..., None], np.array([214, 142, 62]), a)
    out[:, P:] = light(wrap(a), wrap(blur(h, 1)), .55, gloss=.5, amb=.40, moon=.7, shin=26)[32:-32]
    out[:, :P] *= (.50, .56, .64)                           # à noite, longe do fogo: a madeira não compete com os pinos
    out[:, P:] *= (.66, .66, .72)
    return Image.fromarray(out.clip(0, 255).astype(np.uint8)).convert("RGBA")


def _grain(h, w, seed, base=(118, 66, 36)):
    return np.array(base, float) * (.50 + .55 * noise(h, w, [(9, 5), (30, 9), (70, 16)], seed) + .28 * (noise(h, w, [(4, 2), (7, 4)], seed + 1) - .5))[..., None]


def rail(vert):
    """Moldura do menu, a mesma do trilho da esteira: madeira, losangos pintados e corda dos dois lados."""
    k = 3
    along, across = (np.mgrid[0:256 * k, 0:48 * k] + .5) / k if vert else (np.mgrid[0:48 * k, 0:256 * k][::-1] + .5) / k
    t = across / 24 - 1
    di = np.abs(t) / .60 + np.abs(along % 32 - 16) / 13
    rope = np.sqrt((1 - ((np.abs(t) - .84) / .15) ** 2).clip(0))
    h = 5 * np.sqrt((1 - t ** 2).clip(0)) + 2.4 * (di < 1) * (1.6 - di) + rope * (3 + 1.5 * np.sin(along * np.pi / 4 + t * 9))
    a = _grain(*t.shape, 5, (84, 44, 25))
    a = np.where((di < 1)[..., None], np.array([248, 214, 150]), a)
    a = np.where((di < .62)[..., None], np.array([206, 48, 26]), a)
    a = np.where((rope > 0)[..., None], np.array([222, 152, 66]), a)
    wrap = (lambda z: np.concatenate([z[-30:], z, z[:30]], 0)) if vert else (lambda z: np.concatenate([z[:, -30:], z, z[:, :30]], 1))
    im = light(wrap(a), blur(wrap(h * k), 1), .9, gloss=.35, amb=.52, moon=.6, shin=24) * (.74, .70, .70)
    im = im[30:-30] if vert else im[:, 30:-30]
    im = im.reshape(t.shape[0] // k, k, t.shape[1] // k, k, 3).mean((1, 3))
    return Image.fromarray(im.clip(0, 255).astype(np.uint8)).convert("RGBA")


def board(w, h, look):
    """Tabuleta de madeira com cravos (look 0), pintada de urucum (1) ou a tira pintada do item escolhido (2)."""
    k = 2
    y, x = (np.mgrid[0:h * k, 0:w * k] + .5) / k
    wob = (noise(h * k, w * k, [(6, 14), (13, 30)], 40 + look) - .5) * (9 if look == 2 else 5)
    d = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)) + wob - (3 if look < 2 else 2)       # beirada irregular, de facão
    g = noise(h * k, w * k, [(12, 4), (34, 9), (80, 18)], 50 + look)
    a = np.array((118, 66, 36), float) * (.52 + .75 * g)[..., None]
    if look:
        worn = (g + .5 * noise(h * k, w * k, [(20, 40)], 9) > .56 + .5 * (d < 5))[..., None]
        a = np.where(worn, np.array([186, 44, 24]) * (.80 + .34 * g)[..., None], a)                    # a tinta gasta deixa ver a madeira
    hgt = (d / 7).clip(0, 1) * 5 + g * 2.2
    if look < 2:
        ring = np.abs(d - 11) < 1.6
        hgt -= 2.2 * ring
        a = np.where(ring[..., None], a * .55, a)
        for cx in (22, w - 22):
            q = np.hypot(x - cx, y - h / 2)
            hgt += 4 * np.sqrt((1 - (q / 6.5) ** 2).clip(0))
            a = np.where((q < 6.5)[..., None], np.array([216, 152, 70]), a * (1 - .5 * np.exp(-(q / 9) ** 2))[..., None])
    c = light(a, blur(hgt * k, 1), .55, gloss=.22, amb=.58, moon=.6, shin=20) * ((.60, .62, .66) if look == 0 else (.80, .72, .72))
    al = (d * 1.2).clip(0, 1)
    im = np.dstack([c.clip(0, 255) * al[..., None], al * 255]).reshape(h, k, w, k, 4).mean((1, 3))
    im[..., :3] = im[..., :3] * 255 / im[..., 3:].clip(1)
    return Image.fromarray(im.clip(0, 255).astype(np.uint8), "RGBA")


def corner():
    """Canto da moldura: chapa de latão com um cravo facetado."""
    k, n = 4, 48
    y, x = (np.mgrid[0:n * k, 0:n * k] + .5) / (n * k / 2) - 1
    e, q = np.maximum(np.abs(x), np.abs(y)), np.abs(x) + np.abs(y)
    h = 5 * ((1 - e) / .14).clip(0, 1) + 13 * (.62 - q).clip(0) / .62
    a = np.where((q < .62)[..., None], np.array([250, 196, 98]), np.array([186, 116, 50])) * (.85 + .3 * noise(n * k, n * k, [(9, 9), (20, 20)], 3))[..., None]
    a = np.where((np.abs(q - .66) < .05)[..., None], a * .35, a)
    c = light(a, blur(h * k, 1), .8, gloss=.8, amb=.48, moon=.6, shin=26).__mul__((.82, .78, .76)).reshape(n, k, n, k, 3).mean((1, 3))
    return Image.fromarray(c.clip(0, 255).astype(np.uint8)).convert("RGBA")


FLAT = {"deck": deck, "arrow": arrow, "rail": rail, "board": board, "corner": corner}


def jobs():
    j = [(f"{n}{i}", k, c, gl) for n, k, gl in (("HOPO", "hopo", .5), ("STARGEM", "star", 0), ("TARGET", "target", 0), ("TARGET_ON", "target_on", .7)) for i, c in enumerate(LANES)]
    j += [(n + str(i), k, c, gl, True) for n, k, gl in (("PAD_ON", "hopo", .6),) for i, c in enumerate(LANES)]
    for i, (f, b, c) in enumerate(zip(motifs.FIGURES, motifs.PATTERNS, LANES)):         # uma gravura para cada cor; no Fogo Assombrado, os padrões
        j += [(f"GEM{i}", f, c, 0), (f"PAD{i}", f, c, 0, True), (f"GEM_SP{i}", b, SPECTRAL, .35)]
    return j + [("DECK", "deck"), ("BORDER_H", "rail", False), ("BORDER_V", "rail", True), ("CORNER", "corner"), ("PLATE", "board", 256, 80, 0), ("PLATE_ON", "board", 256, 80, 1), ("BAR", "board", 560, 60, 2), ("HOPO_SP", "hopo", SPECTRAL, .8)] + [("ARROW_R", "arrow", "cangaco"), ("ARROW_L", "arrow", "cangaco", True), ("ARROW_U", "arrow", "indigena")]


def make(job):
    n, k, *a = job
    return n, FLAT[k](*a) if k in FLAT else shade(k, *a)


if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    pick = [j for j in jobs() if j[0][-1:] in "135PLRUK"]
    with ProcessPoolExecutor(4) as ex:
        art = list(ex.map(make, pick))
    o = Image.new("RGBA", (1056, 2200), (58, 34, 24, 255))
    x = y = 0
    for n, im in sorted(art, key=lambda r: r[1].height):
        if x + im.width > o.width:
            x, y = 0, y + row + 8
        o.alpha_composite(im, (x, y))
        x, row = x + im.width + 8, im.height
    o.save(sys.argv[1])
