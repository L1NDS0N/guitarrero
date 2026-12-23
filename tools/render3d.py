"""Ray marcher em numpy: pré-renderiza a ilustração do menu (como as CGs da era PS1)."""
import math

import numpy as np
from PIL import Image

from sculpt import fire_rgba, noise

V = lambda *a: np.array(a, float)
FIRE_P, MOON_D = V(-1.25, .35, -1.35), V(.55, .75, .62) / np.linalg.norm([.55, .75, .62])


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


G_O, G_R = V(.02, .86, -.46), rot("z", 24) @ rot("x", -10)      # violão: origem e orientação
H_O, H_R = V(0, 1.98, -.03), rot("z", -5) @ rot("x", 9)          # cabeça levemente baixa
SKIN, SHIRT, VEST, PANTS, BOOT, HAT, WOOD, NECK, LOG, DIRT, CACT, HAIR, EYE, STONE = range(14)


def parts(p):
    """Lista (material, distância)."""
    g = (p - G_O) @ G_R
    h = (p - H_O) @ H_R
    out = []
    head = smin(ellipsoid(h, V(0, .02, 0), V(.20, .26, .22)), ellipsoid(h, V(0, -.13, -.05), V(.15, .13, .15)), .06)
    head = smin(head, capsule(h, V(0, .05, -.20), V(0, -.045, -.265), .026, .042), .035)
    for s in (-1, 1):
        head = smin(head, ellipsoid(h, V(s * .10, -.05, -.155), V(.065, .055, .05)), .04)
        head = smin(head, ellipsoid(h, V(s * .20, .0, .0), V(.03, .06, .04)), .02)
        head = np.maximum(head, -ellipsoid(h, V(s * .082, .055, -.235), V(.045, .03, .035)))
    head = smin(head, capsule(p, V(0, 1.60, .02), V(0, 1.82, 0), .10), .04)
    hand1 = smin(ellipsoid(p, V(-.13, .80, -.62), V(.085, .07, .06)), capsule(p, V(-.13, .80, -.64), V(-.02, .75, -.66), .025), .05)
    hand2 = ellipsoid(p, V(.64, 1.12, -.56), V(.075, .085, .07))
    for k in range(4):
        hand2 = smin(hand2, capsule(p, V(.60 + k * .032, 1.13 + k * .012, -.60), V(.585 + k * .034, 1.20 + k * .012, -.62), .017), .012)
    arms = np.minimum(capsule(p, V(-.52, 1.0, -.26), V(-.17, .81, -.60), .072, .05), capsule(p, V(.60, 1.02, -.22), V(.64, 1.09, -.54), .07, .05))
    out.append((SKIN, np.minimum(np.minimum(head, arms), np.minimum(hand1, hand2))))
    eyes = np.minimum(*[ellipsoid(h, V(s * .082, .05, -.195), V(.034, .024, .022)) for s in (-1, 1)])
    out.append((EYE, eyes))
    st = 9.
    for s in (-1, 1):
        st = np.minimum(st, capsule(h, V(s * .008, -.082, -.232), V(s * .11, -.115, -.185), .026, .012))
        st = np.minimum(st, capsule(h, V(s * .04, .10, -.212), V(s * .125, .102, -.175), .013, .009))
    out.append((HAIR, st))
    # chapéu de cangaceiro: aba em meia-lua virada para cima
    crown = ellipsoid(h, V(0, .20, .02), V(.235, .19, .235))
    q = h - V(0, .235, -.17)
    disc = np.sqrt((q[:, 0] / 1.0) ** 2 + (q[:, 1] / .62) ** 2) - .44
    brim = np.maximum(disc * .62, abs(q[:, 2] - .10 * (q[:, 0] / .44) ** 2) - .012) - .012
    brim = np.maximum(brim, -(h[:, 1] - .115 - .10 * (h[:, 0] / .3) ** 2 * (abs(h[:, 0]) > .2)))
    out.append((HAT, np.minimum(crown, brim)))
    wr = .010 * np.sin(p[:, 1] * 38 + 4 * p[:, 0]) * np.sin(p[:, 0] * 17 + p[:, 1] * 9)
    torso = smin(ellipsoid(p, V(0, 1.32, .06), V(.36, .34, .22)), ellipsoid(p, V(0, .86, .06), V(.30, .34, .24)), .12)
    slv = np.minimum(capsule(p, V(-.34, 1.50, .05), V(-.53, 1.02, -.22), .115, .10), capsule(p, V(.34, 1.50, .05), V(.60, 1.04, -.18), .115, .10))
    out.append((SHIRT, smin(torso, slv, .05) + wr))
    vest = np.maximum(torso - .025, -(abs(p[:, 0]) - .13 - .10 * (1.55 - p[:, 1]).clip(0)) * (p[:, 2] < .1) - 9 * (p[:, 2] >= .1))
    out.append((VEST, np.maximum(vest, .62 - p[:, 1])))
    legs = 9.
    for s in (-1, 1):
        k = V(s * .40, .66, -.62)
        legs = np.minimum(legs, smin(capsule(p, V(s * .16, .62, .02), k, .165, .13), capsule(p, k, V(s * .42, .20, -.56), .125, .10), .05))
    out.append((PANTS, legs + wr * 1.2))
    boots = 9.
    for s in (-1, 1):
        a = V(s * .42, .26, -.56)
        boots = np.minimum(boots, smin(capsule(p, a, V(s * .42, .10, -.57), .115, .10), ellipsoid(p, V(s * .45, .07, -.72), V(.10, .075, .20)), .05))
    out.append((BOOT, boots))
    lob = lambda x, r: np.sqrt((g[:, 0] - x) ** 2 + g[:, 1] ** 2) - r
    o = smin(lob(-.20, .245), lob(.14, .185), .10)
    q = np.stack([o, abs(g[:, 2]) - .07], -1) + .02
    out.append((WOOD, q.max(-1).clip(None, 0) + length(q.clip(0)) - .02))
    out.append((NECK, np.minimum(box(g, V(.60, 0, -.075), V(.40, .036, .022), .01), box(g, V(1.08, .0, -.06), V(.10, .058, .02), .01))))
    out.append((LOG, capsule(p, V(-1.0, .30, .16), V(1.05, .30, .16), .29) + .014 * np.sin(np.arctan2(p[:, 1] - .3, p[:, 2] - .16) * 17)))
    c = 9.
    for (x, z, hh, r) in ((1.35, 2.6, 2.7, .17), (-1.75, 3.4, 2.4, .16)):
        w = r + .018 * np.cos(np.arctan2(p[:, 2] - z, p[:, 0] - x) * 9)
        c = np.minimum(c, capsule(p, V(x, 0, z), V(x, hh, z), 0) - w)
        for s, y0 in ((-1, 1.1), (1, 1.4)):
            c = np.minimum(c, np.minimum(capsule(p, V(x, y0, z), V(x + s * .48, y0 + .1, z), .11), capsule(p, V(x + s * .48, y0 + .1, z), V(x + s * .5, y0 + .85, z), .12)))
    out.append((CACT, c))
    gr = .03 * np.sin(p[:, 0] * 5.1 + 1.3 * np.sin(p[:, 2] * 3.7)) * np.sin(p[:, 2] * 4.3) + .008 * np.sin(p[:, 0] * 31) * np.sin(p[:, 2] * 27)
    out.append((DIRT, p[:, 1] - gr))
    s = 9.
    for i in range(7):
        a = i * .9 + .2
        s = np.minimum(s, ellipsoid(p, V(-1.25 + .42 * math.cos(a), .05, -1.0 + .34 * math.sin(a)), V(.12, .09, .10)))
    out.append((STONE, s))
    return out


def dist(p):
    return np.minimum.reduce([d for _, d in parts(p)])


def march(o, d, tmax, steps=80):
    t = np.zeros(len(d)) + .02
    live = np.arange(len(d))
    hit = np.zeros(len(d), bool)
    for _ in range(steps):
        r = dist(o[live] + d[live] * t[live, None])
        t[live] += r * .85
        ok = r < .0022 * (1 + t[live])
        hit[live[ok]] = True
        live = live[~ok & (t[live] < tmax)]
        if not len(live):
            break
    return t, hit


def shadow(p, l, tmax):
    t, s = np.full(len(p), .04), np.ones(len(p))
    for _ in range(22):
        r = dist(p + l * t[:, None])
        s = np.minimum(s, np.where(t < tmax, (9 * r / t), 1)).clip(0, 1)
        t += r.clip(.03, .3)
    return s


BASE = {SKIN: (.62, .34, .20), SHIRT: (.80, .72, .56), VEST: (.34, .17, .08), PANTS: (.18, .22, .34), BOOT: (.26, .13, .07), HAT: (.52, .29, .13),
        WOOD: (.82, .42, .12), NECK: (.16, .08, .05), LOG: (.36, .23, .15), DIRT: (.42, .26, .16), CACT: (.17, .30, .16), HAIR: (.05, .035, .03),
        EYE: (.9, .85, .75), STONE: (.38, .34, .33)}
GLOSS = {SKIN: .16, HAT: .28, WOOD: .75, NECK: .4, VEST: .3, BOOT: .5, EYE: 1.2, STONE: .15}


def star(u, v, r):
    a = np.arctan2(u, v)
    k = np.abs(((a / (2 * math.pi) * 5) % 1) - .5) * 2
    return np.hypot(u, v) < r * (.42 + .58 * k ** 1.4)


def colors(p, mat):
    c = np.zeros((len(p), 3))
    for m, b in BASE.items():
        c[mat == m] = b
    h, g = (p - H_O) @ H_R, (p - G_O) @ G_R
    hat = mat == HAT
    s = np.zeros(len(p), bool)
    for x, y, r in ((0, .36, .085), (-.24, .30, .062), (.24, .30, .062)):
        s |= star(h[:, 0] - x, h[:, 1] - y, r)
    s &= h[:, 2] < -.1
    c[hat & s] = (.95, .76, .36)
    q = np.sqrt(h[:, 0] ** 2 + ((h[:, 1] - .235) / .62) ** 2)
    stitch = (abs(q - .405) < .012) & (np.sin(np.arctan2(h[:, 0], h[:, 1] - .235) * 46) > -.2)
    c[hat & stitch & (h[:, 2] < -.05)] = (.92, .78, .5)
    w = mat == WOOD
    front = g[:, 2] < -.05
    c[w] *= (.86 + .16 * np.sin(g[w, 1] * 90 + 3 * np.sin(g[w, 0] * 4)))[:, None]
    c[w & ~front] = (.34, .14, .06)
    hr = np.hypot(g[:, 0] - .05, g[:, 1])
    c[w & front & (hr < .092)] = (.20, .09, .04)
    c[w & front & (hr < .076)] = (.015, .01, .008)
    c[w & front & (abs(g[:, 0] + .24) < .02) & (abs(g[:, 1]) < .11)] = (.10, .05, .03)
    st = front & (g[:, 0] > -.24) & (g[:, 0] < 1.0) & (((g[:, 1] / .0115 + .5) % 1) < .24) & (abs(g[:, 1]) < .030)
    c[(w | (mat == NECK)) & st] = (.95, .88, .7)
    fr = (mat == NECK) & (((g[:, 0] / .062) % 1) < .12) & (g[:, 0] < .98)
    c[fr] = (.8, .7, .5)
    e = mat == EYE
    for sg in (-1, 1):
        r = np.hypot(h[:, 0] - sg * .080, h[:, 1] - .047)
        c[e & (r < .017)] = (.05, .025, .015)
    lips = (mat == SKIN) & (abs(h[:, 1] + .135 + .15 * h[:, 0] ** 2) < .012) & (abs(h[:, 0]) < .06) & (h[:, 2] < -.1)
    c[lips] = (.22, .07, .05)
    sh = mat == SHIRT                                    # xadrez da camisa
    c[sh & (((p[:, 1] * 9) % 1) < .22)] = (.62, .16, .10)
    c[sh & (((p[:, 0] * 9 + .3) % 1) < .22)] *= (.80, .42, .36)
    d = mat == DIRT
    n = np.sin(p[:, 0] * 23 + 3 * np.sin(p[:, 2] * 11)) * np.sin(p[:, 2] * 29)
    c[d] *= (1 + .22 * n[d])[:, None]
    lg = mat == LOG
    c[lg] *= (.8 + .3 * np.sin(p[lg, 0] * 7 + 40 * p[lg, 1]))[:, None]
    return c


def menu_picture(w, h, sx=2, sy=3):
    W, H = w * sx, h * sy
    asp = w * .625 / h
    y, x = np.mgrid[0:H, 0:W]
    u, v = ((x + .5) / W * 2 - 1) * asp, 1 - (y + .5) / H * 2
    cam, look = V(-.32, 1.42, -4.3), V(-.04, 1.17, 0)
    f = (look - cam) / np.linalg.norm(look - cam)
    r = np.cross(V(0, 1, 0), f); r /= np.linalg.norm(r)
    up = np.cross(f, r)
    d = f + .335 * (u[..., None] * r + v[..., None] * up)
    d = (d / np.linalg.norm(d, axis=-1, keepdims=True)).reshape(-1, 3)
    o = np.tile(cam, (len(d), 1))
    t, hit = march(o, d, 16)

    # céu: degradê, lua com halo, estrelas
    el = d[:, 1]
    sky = V(.075, .10, .26) * np.exp(-el.clip(0)[:, None] * 5) * 1.5 + V(.012, .016, .055) + V(.30, .13, .05) * np.exp(-abs(el[:, None]) * 13) * .8
    mu, mv = u.ravel() - .36, v.ravel() - .56
    md = np.hypot(mu, mv) / .27
    sea = noise(H, W, [(14, 9), (30, 20), (66, 44)], 5).ravel()
    moon = V(1.0, .95, .80) * (.72 + .3 * np.sqrt((1 - md ** 2).clip(0)))[:, None] * (1 - .5 * ((sea - .5) * 3.4).clip(0, 1))[:, None]
    sky += V(.22, .26, .40) * np.exp(-(md - 1).clip(0) * 2.1)[:, None] * .8
    rng = np.random.default_rng(4)
    sky[rng.integers(0, len(sky), 90)] += rng.random((90, 1)) * .8
    m = (1 - (md - 1) * 30).clip(0, 1)[:, None]
    col = sky * (1 - m) + moon * m

    p = (o + d * t[:, None])[hit]
    ds = parts(p)
    mat = np.array([k for k, _ in ds])[np.argmin(np.stack([q for _, q in ds]), 0)]
    e = .003
    n = np.stack([dist(p + V(*(e if i == k else 0 for i in range(3)))) - dist(p - V(*(e if i == k else 0 for i in range(3)))) for k in range(3)], -1)
    n /= np.maximum(length(n), 1e-9)[:, None]
    alb = colors(p, mat)
    g = np.vectorize(lambda k: GLOSS.get(k, 0.))(mat)
    vd = -d[hit]
    ao = (1 - 2.2 * sum((.05 * i - dist(p + n * .05 * i)).clip(0) / 2 ** i for i in range(1, 5)) * 3).clip(.15, 1)
    L = FIRE_P - p
    dl = length(L)
    L /= dl[:, None]
    s1 = shadow(p + n * .01, L, dl)
    at = 5.2 / (1 + dl * dl * .62)
    dif = ((n * L).sum(-1) * .85 + .15).clip(0) * s1 * at
    hv = L + vd; hv /= length(hv)[:, None]
    sp = (n * hv).sum(-1).clip(0) ** 34 * s1 * at * g
    s2 = shadow(p + n * .01, np.tile(MOON_D, (len(p), 1)), 6)
    dm = (n @ MOON_D).clip(0) * s2
    rim = (1 - (n * vd).sum(-1).clip(0, 1)) ** 3 * (.25 + .75 * (n @ MOON_D).clip(0))
    c = alb * (dif[:, None] * V(1.0, .55, .24) + dm[:, None] * V(.30, .42, .78) + ao[:, None] * V(.10, .10, .17)
               + (1 - n[:, 1:2]).clip(0) * .05 * V(1, .5, .2))
    c += sp[:, None] * V(1, .72, .42) + rim[:, None] * V(.22, .34, .66) * 1.1
    fog = (1 - np.exp(-((t[hit] - 5).clip(0)) * .16))[:, None]
    col[hit] = c * (1 - fog) + V(.06, .06, .13) * fog
    col = 1 - np.exp(-col * 1.25)                       # exposição de filme
    im = Image.fromarray(((col ** (1 / 1.62)).clip(0, 1) * 255).astype(np.uint8).reshape(H, W, 3))

    # fogueira em primeiro plano (soma luz) e fagulhas
    a = np.asarray(im).astype(float)
    fw, fh = int(W * .46), int(H * .42)
    fl = np.zeros_like(a)
    for k, (dx, s) in enumerate(((0, 1.), (-.09, .72), (.10, .66))):
        q = np.asarray(fire_rgba(int(fw * s), int(fh * s), 31 + k)).astype(float)
        q = q[..., :3] * q[..., 3:] / 255
        x0, y0 = int(W * (.165 + dx) - fw * s / 2), int(H * .975 - fh * s)
        sx0 = max(0, -x0)
        reg = fl[y0:y0 + q.shape[0], x0 + sx0:x0 + q.shape[1]]
        reg[:] = np.maximum(reg, .92 * q[:reg.shape[0], sx0:sx0 + reg.shape[1]])
    gl = np.exp(-(((x / W - .165) / .34) ** 2 + ((y / H - .84) / .24) ** 2))[..., None] * V(120, 58, 16)
    fl = fl * V(.96, .80, .62)
    a = 255 - (255 - a) * (1 - fl / 255) * (1 - gl / 255)
    for _ in range(46):
        cx, cy = rng.normal(.18, .10), rng.uniform(.18, .78)
        q = np.exp(-(((x / W - cx) * W / sx / .8) ** 2 + ((y / H - cy) * H / sy / .6) ** 2))[..., None]
        a = a + q * V(255, 160, 60) * rng.uniform(.5, 1)
    vig = 1 - .38 * (((x / W - .5) * 1.7) ** 2 + ((y / H - .5) * 1.6) ** 2)[..., None]
    a = (a * vig).clip(0, 255).astype(np.uint8)
    return Image.fromarray(a).resize((w, h), Image.Resampling.LANCZOS)


if __name__ == "__main__":
    import sys
    menu_picture(152, 124).resize((152 * 5, 124 * 8), 0).save(sys.argv[1])
