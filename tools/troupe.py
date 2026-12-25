"""Foto da turma de mamulengo no quadro do menu, em assets/raw/turma.png: python3 tools/troupe.py assets/raw/turma.png 620 806 2 (uns minutos)."""

import sys, math
import numpy as np
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
from render3d import V, length, capsule, ellipsoid, box, smin, rot, star
from sculpt import fire_rgba, noise

CAM, LOOK, FOV = V(0, 1.9, -9.4), V(0.03, 2.16, 0), 0.312
FIRE = V(-0.62, 0.62, -2.9)
MULA = rot("y", 18) @ V(-1.04, 2.35, -0.35) * 1.2 + V(-3.55 + 2.4, 1.7, 2.2 + 0.6)
MOON = V(0.45, 0.8, 0.5) / np.linalg.norm([0.45, 0.8, 0.5])
mn = np.minimum
mx = np.maximum
RED, CREAM, BLUE, BLACK, YEL, PURP, GREEN, JEANS, LEATH, STRAW = (
    (0.50, 0.045, 0.03),
    (0.66, 0.58, 0.42),
    (0.06, 0.20, 0.48),
    (0.03, 0.03, 0.04),
    (0.70, 0.47, 0.10),
    (0.30, 0.09, 0.33),
    (0.05, 0.28, 0.14),
    (0.07, 0.11, 0.26),
    (0.17, 0.075, 0.035),
    (0.80, 0.58, 0.24),
)


def cyl(p, c, ax, r, h, k=0.02):
    q = p - c
    a = q[:, ax]
    o = [i for i in (0, 1, 2) if i != ax]
    rr = np.hypot(q[:, o[0]], q[:, o[1]])
    d = np.stack([rr - r, abs(a) - h], -1) + k
    return d.max(-1).clip(None, 0) + length(d.clip(0)) - k


def person(p, C):
    """[(cor, brilho, desenho, distancia)] ; pes em y=0, frente -z"""
    o = []
    add = lambda c, g, d, pat=None: o.append((c, g, pat, d))
    sk = C["skin"]
    dip = C.get("dip", 0)
    hr = C.get("hc", (0.035, 0.025, 0.022))
    b = p.copy()
    b[:, 0] -= C.get("lean", 0) * b[:, 1].clip(0, 2) / 1.5
    H = V(C.get("hx", 0), 1.90 - dip, -0.05)
    R = rot("y", C.get("look", 0)) @ rot("z", C.get("tilt", 0)) @ rot("x", C.get("nod", 4))
    s = 1.22
    h = ((b - H) @ R) / s
    fat = C.get("fat", 1.0)
    w = C.get("wide", 1.0)
    hd = smin(ellipsoid(h, V(0, 0.03, 0), V(0.195, 0.245, 0.215)), ellipsoid(h, V(0, -0.13, -0.045), V(0.15 * w, 0.125, 0.15)), 0.07)
    hd = smin(hd, capsule(h, V(0, 0.04, -0.20), V(0, -0.045, -0.262), 0.022, 0.040 * C.get("nose", 1)), 0.03)
    for q in (-1, 1):
        hd = smin(hd, ellipsoid(h, V(q * 0.10, -0.055, -0.15), V(0.065, 0.05, 0.055)), 0.05)
        hd = smin(hd, ellipsoid(h, V(q * 0.2, -0.01, 0.01), V(0.028, 0.06, 0.042)), 0.02)
        hd = mx(hd, -ellipsoid(h, V(q * 0.078, 0.05, -0.235), V(0.05, 0.034, 0.036)))
        hd = smin(hd, capsule(h, V(q * 0.035, 0.092, -0.212), V(q * 0.125, 0.09, -0.178), 0.014, 0.012), 0.02)
    op = C.get("sing", 0)
    if op:
        hd = mx(hd, -ellipsoid(h, V(0, -0.142, -0.20), V(0.045, 0.012 + 0.034 * op, 0.08)))
    neck = capsule(b, V(0, 1.48 - dip, 0.02), V(0, 1.72 - dip, -0.01), 0.095)
    add(sk, 0.18, smin(hd * s * 0.9, neck, 0.05), "pele")
    if op:
        add((0.09, 0.015, 0.015), 0.1, ellipsoid(h, V(0, -0.142, -0.13), V(0.055, 0.05, 0.05)) * s)
    if op:
        add((0.9, 0.86, 0.76), 0.6, box(h, V(0, -0.112, -0.178), V(0.034, 0.010, 0.012), 0.006) * s)
    if C.get("oculos"):
        g = mn(*[ellipsoid(h, V(q * 0.082, 0.047, -0.215), V(0.066, 0.046, 0.022)) for q in (-1, 1)])
        g = mn(g, capsule(h, V(-0.19, 0.062, -0.13), V(-0.12, 0.062, -0.215), 0.009))
        g = mn(g, capsule(h, V(0.19, 0.062, -0.13), V(0.12, 0.062, -0.215), 0.009))
        add((0.012, 0.012, 0.016), 2.2, mn(g, capsule(h, V(-0.03, 0.06, -0.236), V(0.03, 0.06, -0.236), 0.009)) * s)
    else:
        add(
            (0.92, 0.88, 0.80),
            1.2,
            mn(*[ellipsoid(h, V(q * 0.079, 0.044, -0.188), V(0.036, 0.021, 0.026)) for q in (-1, 1)]) * s,
            ("olho", H, R, s, C.get("iris", (0.10, 0.045, 0.02)), C.get("eyex", 0)),
        )
    f = 9.0 * np.ones(len(p))
    if not C.get("oculos"):
        add(
            tuple(np.array(sk) * 0.80),
            0.18,
            mn(
                *[
                    mx(
                        ellipsoid(h, V(q * 0.079, 0.047, -0.185), V(0.045, 0.033, 0.032)),
                        -(h[:, 1] - 0.056 - C.get("lid", 0) + 0.08 * abs(h[:, 0] - q * 0.075)),
                    )
                    for q in (-1, 1)
                ]
            )
            * s,
        )
    for q in (-1, 1):
        f = mn(
            f,
            smin(
                capsule(h, V(q * 0.034, 0.122, -0.222), V(q * 0.085, 0.138, -0.212), C.get("brow", 0.016), C.get("brow", 0.016) * 0.9),
                capsule(h, V(q * 0.085, 0.138, -0.212), V(q * 0.138, 0.106, -0.178), C.get("brow", 0.016) * 0.9, 0.007),
                0.01,
            ),
        )
    m = C.get("mous", 0)
    if m:
        for q in (-1, 1):
            f = mn(f, capsule(h, V(q * 0.012, -0.092, -0.236), V(q * 0.115, -0.12 - 0.02 * m, -0.182), 0.026 * m, 0.011))
    if C.get("beard"):
        bd = smin(ellipsoid(h, V(0, -0.20, -0.10), V(0.165, 0.15, 0.125)), ellipsoid(h, V(0, -0.36, -0.12), V(0.11, 0.17, 0.08)), 0.08)
        bd = mx(bd, -ellipsoid(h, V(0, -0.10, -0.2), V(0.075, 0.045, 0.12)))
        f = mn(f, bd + 0.008 * np.sin(h[:, 0] * 95 + 3 * np.sin(h[:, 1] * 20)))
        for q in (-1, 1):
            f = mn(f, capsule(h, V(q * 0.01, -0.085, -0.24), V(q * 0.12, -0.17, -0.18), 0.03, 0.02))
    add(hr, 0.35, f * s * 0.8)
    if C.get("lips"):
        add(
            C["lips"],
            0.8,
            mn(
                capsule(h, V(-0.052, -0.108, -0.192), V(0.052, -0.108, -0.192), 0.011),
                capsule(h, V(-0.038, -0.170 if op else -0.137, -0.19), V(0.038, -0.170 if op else -0.137, -0.19), 0.012),
            )
            * s,
        )
    elif not m:
        add(
            tuple(np.array(sk) * (0.62, 0.42, 0.42)),
            0.3,
            capsule(h, V(-0.05, -0.168 if op else -0.135, -0.186), V(0.05, -0.168 if op else -0.135, -0.186), 0.010) * s,
        )
    # cabelo
    L = C.get("hair", 0)
    cap = mx(ellipsoid(h, V(0, 0.055, 0.022), V(0.212, 0.245, 0.225)), -(h[:, 2] * 0.75 + h[:, 1] * 0.62 - 0.035))
    if L != 9:
        add(hr, 0.4, (cap + 0.006 * np.sin(h[:, 0] * 80)) * s * 0.85, "fio")
    if L == 1:  # longo
        k = 9.0
        for q in (-1, 1):
            k = mn(
                k,
                smin(
                    capsule(h, V(q * 0.19, 0.05, 0.03), V(q * 0.24, -0.40, -0.05), 0.075, 0.085),
                    capsule(h, V(q * 0.24, -0.40, -0.05), V(q * 0.20, -0.72, -0.13), 0.085, 0.035),
                    0.05,
                ),
            )
        k = smin(k, ellipsoid(h, V(0, -0.25, 0.13), V(0.24, 0.42, 0.12)), 0.06)
        add(hr, 0.45, (k + 0.010 * np.sin(h[:, 0] * 70 + 4 * np.sin(h[:, 1] * 9))) * s * 0.8, "fio")
    if L == 2:
        k = 9.0
        for q in (-1, 1):
            k = mn(
                k,
                smin(
                    ellipsoid(h, V(q * 0.25, -0.06, 0.02), V(0.085, 0.09, 0.08)),
                    capsule(h, V(q * 0.28, -0.12, 0.0), V(q * 0.31, -0.40, -0.03), 0.07, 0.03),
                    0.04,
                ),
            )
        add(hr, 0.4, (k + 0.008 * np.sin(h[:, 1] * 60 + h[:, 0] * 40)) * s * 0.8, "fio")
        add((0.75, 0.06, 0.05), 0.6, mn(*[ellipsoid(h, V(q * 0.225, 0.02, -0.02), V(0.05, 0.035, 0.05)) for q in (-1, 1)]) * s)
    # chapeu
    t = C.get("hat")
    if t in ("cangaco", "couro"):
        cr = ellipsoid(h, V(0, 0.19, 0.02), V(0.232, 0.19, 0.235))
        q = h - V(0, 0.235, -0.16)
        W, E = (0.44, 0.62) if t == "cangaco" else (0.37, 0.55)
        br = mx((np.hypot(q[:, 0], q[:, 1] / E) - W) * 0.62, abs(q[:, 2] - 0.10 * (q[:, 0] / 0.44) ** 2) - 0.012) - 0.012
        br = mx(br, -(h[:, 1] - 0.115 - 0.10 * (h[:, 0] / 0.3) ** 2 * (abs(h[:, 0]) > 0.2)))
        add((0.50, 0.27, 0.11), 0.35, mn(cr, br) * s * 0.9, ("cangaco", H, R, s, W, E))
    if t == "cowboy":
        cr = smin(ellipsoid(h, V(-0.07, 0.28, 0.02), V(0.15, 0.17, 0.20)), ellipsoid(h, V(0.07, 0.28, 0.02), V(0.15, 0.17, 0.20)), 0.05)
        rr = np.hypot(h[:, 0] / 1.35, h[:, 2] - 0.0) - 0.29
        y = h[:, 1] - 0.150 - 0.55 * h[:, 0] ** 2 + 0.5 * (h[:, 2]) ** 2 * (h[:, 2] < 0)
        br = mx(rr * 0.8, abs(y) * 0.8 - 0.012) - 0.010
        add((0.30, 0.14, 0.07), 0.35, mn(cr, br) * s * 0.8, ("faixa", H, R, s, (0.85, 0.78, 0.62)))
        hn = 9.0
        for q in (-1, 1):
            hn = mn(
                hn,
                smin(
                    capsule(h, V(q * 0.19, 0.24, 0.0), V(q * 0.36, 0.28, -0.02), 0.045, 0.036),
                    capsule(h, V(q * 0.36, 0.28, -0.02), V(q * 0.43, 0.47, -0.03), 0.036, 0.006),
                    0.03,
                ),
            )
        add((0.82, 0.74, 0.58), 0.7, hn * s)
    if t == "palha":
        cr = mx(ellipsoid(h, V(0, 0.17, 0.02), V(0.215, 0.23, 0.23)), h[:, 1] - 0.33)
        rr = np.hypot(h[:, 0], h[:, 2] - 0.01) - 0.40
        br = mx(rr * 0.9, abs(h[:, 1] - 0.145 + 0.10 * (np.hypot(h[:, 0], h[:, 2]) - 0.2).clip(0)) - 0.010) - 0.008
        add(STRAW, 0.12, mn(cr, br) * s * 0.9, ("palha", H, R, s))
    if t == "quenga":
        add(
            (0.30, 0.16, 0.07),
            0.5,
            (mx(ellipsoid(h, V(0, 0.10, 0.02), V(0.235, 0.25, 0.25)), -(h[:, 1] - 0.125)) + 0.005 * np.sin(h[:, 0] * 60) * np.sin(h[:, 1] * 50))
            * s
            * 0.9,
            "fio",
        )
    if t == "lenco":
        k = mx(ellipsoid(h, V(0, 0.04, 0.03), V(0.225, 0.262, 0.24)), -(h[:, 2] * 0.8 - h[:, 1] * 0.5 + 0.165))
        k = smin(k, ellipsoid(h, V(0, -0.215, -0.09), V(0.06, 0.035, 0.05)), 0.03)
        add((0.70, 0.10, 0.08), 0.2, k * s * 0.85, ("bolinha", H, R, s))
    if t == "gorro":
        add(
            (0.75, 0.04, 0.03),
            0.3,
            smin(
                ellipsoid(h, V(0, 0.16, 0.02), V(0.225, 0.15, 0.235)),
                smin(
                    capsule(h, V(0, 0.25, 0.05), V(0.16, 0.42, 0.06), 0.13, 0.07),
                    capsule(h, V(0.16, 0.42, 0.06), V(0.30, 0.33, 0.02), 0.07, 0.04),
                    0.05,
                ),
                0.06,
            )
            * s
            * 0.9,
        )
    # tronco
    wr = 0.007 * np.sin(b[:, 1] * 36 + 4 * b[:, 0]) * np.sin(b[:, 0] * 17 + b[:, 1] * 9)
    top = C["shirt"]
    el1, ha1, el2, ha2 = [V(*v) for v in C["arms"]]
    sh = 0.34 * fat**0.5 * C.get("sh", 1)
    y = 1.42 - dip
    t1 = smin(
        ellipsoid(b, V(0, 1.28 - dip, 0.03), V(0.33 * fat * C.get("sh", 1), 0.30, 0.205 * fat)),
        ellipsoid(b, V(0, 0.98 - dip, 0.03), V(0.265 * fat, 0.28, 0.20 * fat)),
        0.12,
    )
    sl = C.get("sleeve", 1)
    a1, a2 = V(-sh, y, 0.03), V(sh, y, 0.03)
    e1 = a1 + (el1 - a1) * sl
    e2 = a2 + (el2 - a2) * sl
    add(
        top,
        0.08,
        mx(
            smin(t1, mn(capsule(b, a1, e1, 0.112, 0.095), capsule(b, a2, e2, 0.112, 0.095)), 0.06) + wr,
            (-9 if C.get("skirt") else 0.93 - dip) - b[:, 1],
        )
        * 0.9,
        C.get("pat"),
    )
    if C.get("vest"):
        add(
            C["vest"],
            0.35,
            mx(t1 - 0.028, -(abs(b[:, 0]) - 0.11 - 0.10 * (1.5 - dip - b[:, 1]).clip(0)) * (b[:, 2] < 0.1) - 9 * (b[:, 2] >= 0.1)) * 0.9,
            "costura",
        )
    arm = mn(
        mn(capsule(b, a1, el1, 0.072, 0.066), capsule(b, el1, ha1, 0.066, 0.05)),
        mn(capsule(b, a2, el2, 0.072, 0.066), capsule(b, el2, ha2, 0.066, 0.05)),
    )
    for hnd, q in ((ha1, -1), (ha2, 1)):
        arm = smin(arm, ellipsoid(b, hnd, V(0.075, 0.07, 0.06)), 0.03)
        for k in range(4):
            arm = smin(
                arm, capsule(b, hnd + V((k - 1.5) * 0.032, 0.03, -0.045), hnd + V((k - 1.5) * 0.034, 0.085 * C.get("grip", 1), -0.03), 0.019), 0.014
            )
    add(sk, 0.16, arm, "pele")
    # pernas
    if C.get("skirt"):
        r = 0.20 + (1.0 - dip - b[:, 1]).clip(0, 1) * 0.42
        a = np.arctan2(b[:, 0], b[:, 2])
        k = np.hypot(b[:, 0], b[:, 2] - 0.03) - r - 0.022 * np.sin(a * 11)
        add(C["skirt"], 0.08, mx(k * 0.72, mx(b[:, 1] - 1.02 + dip, 0.16 - b[:, 1])), C.get("spat"))
        add(LEATH, 0.3, mn(*[ellipsoid(b, V(q * 0.14, 0.06, -0.08), V(0.075, 0.06, 0.15)) for q in (-1, 1)]))
    else:
        lg = bt = 9.0
        for q in (1,) if C.get("oneleg") else (-1, 1):
            fx = q * C.get("st", 0.19)
            kn = V(q * (0.16 + 0.03), 0.52 - dip * 0.4, -0.05 - dip * 0.5)
            lg = mn(lg, smin(capsule(b, V(q * 0.125, 0.92 - dip, 0.03), kn, 0.135 * fat, 0.105), capsule(b, kn, V(fx, 0.14, 0.0), 0.10, 0.088), 0.05))
            bt = mn(
                bt,
                smin(
                    capsule(b, V(fx, 0.16, 0.0), V(fx, 0.08, 0), 0.092, 0.088),
                    ellipsoid(b, V(fx + q * 0.02, 0.06, -0.11), V(0.085, 0.065, 0.17)),
                    0.05,
                ),
            )
        lg = smin(lg, mx(ellipsoid(b, V(0, 0.92 - dip, 0.03), V(0.272 * fat, 0.20, 0.205 * fat)), b[:, 1] - 0.95 + dip), 0.05)
        add(C["pants"], 0.06, lg + wr, "jeans" if C["pants"] == JEANS else None)
        add(C.get("boot", LEATH), 0.45, bt)
    if not C.get("skirt") and not C.get("nobelt"):
        add((0.10, 0.05, 0.03), 0.5, mx(ellipsoid(b, V(0, 0.95 - dip, 0.03), V(0.285 * fat, 0.30, 0.215 * fat)), abs(b[:, 1] - 0.94 + dip) - 0.03))
        add((0.85, 0.62, 0.2), 1.6, box(b, V(0, 0.94 - dip, -0.195 * fat), V(0.05, 0.035, 0.016), 0.01))
    # instrumentos
    I = C.get("inst")
    if I in ("violao", "baixo"):
        G, Rg = V(*C.get("ip", (0.03, 1.02 - dip, -0.36))), rot("z", C.get("ir", 24)) @ rot("x", -6)
        z = C.get("is", 1.0)
        g = ((b - G) @ Rg) / z
        lob = lambda x, yy, r: np.hypot(g[:, 0] - x, g[:, 1] - yy) - r
        if I == "violao":
            u = smin(lob(-0.20, 0, 0.245), lob(0.14, 0, 0.185), 0.10)
            th = 0.07
            col, pt = (0.80, 0.40, 0.11), ("violao", G, Rg, z)
        else:
            u = smin(lob(-0.20, 0, 0.20), lob(0.05, 0, 0.15), 0.10)
            u = smin(u, capsule(g * V(1, 1, 0), V(0.05, 0.10, 0), V(0.30, 0.20, 0), 0.06, 0.03), 0.07)
            u = smin(u, capsule(g * V(1, 1, 0), V(0.05, -0.10, 0), V(0.22, -0.20, 0), 0.06, 0.03), 0.07)
            th = 0.045
            col, pt = (0.03, 0.20, 0.62), ("baixo", G, Rg, z)
        q = np.stack([u, abs(g[:, 2]) - th], -1) + 0.02
        add(col, 1.0, (q.max(-1).clip(None, 0) + length(q.clip(0)) - 0.02) * z, pt)
        nl = 0.40 if I == "violao" else 0.52
        add(
            (0.17, 0.085, 0.045),
            0.5,
            mn(box(g, V(0.22 + nl, 0, -th - 0.005), V(nl, 0.034, 0.02), 0.01), box(g, V(0.30 + 2 * nl, 0, -th + 0.01), V(0.11, 0.06, 0.02), 0.01))
            * z,
            pt,
        )
        add(
            (0.75, 0.55, 0.30),
            1.2,
            np.minimum.reduce(
                [ellipsoid(g, V(0.24 + 2 * nl + 0.06 * i, q2 * 0.085, -th + 0.01), V(0.018, 0.026, 0.018)) for i in range(3) for q2 in (-1, 1)]
            )
            * z,
        )
    if I == "sanfona":
        G = V(0, 1.10 - dip, -0.40)
        g = (b - G) @ rot("z", C.get("ir", -6))
        wv = 0.016 * np.cos(g[:, 0] * 105)
        add((0.55, 0.03, 0.03), 0.25, (box(g, V(0.03, 0, 0), V(0.17, 0.235, 0.125), 0.02) + wv) * 0.6, "fole")
        add(
            (0.62, 0.03, 0.04),
            1.4,
            mn(box(g, V(-0.26, 0, -0.0), V(0.105, 0.265, 0.15), 0.03), box(g, V(0.31, 0, 0), V(0.10, 0.265, 0.15), 0.03)),
            ("sanfona", G, rot("z", C.get("ir", -6)), 1.0),
        )
        add((0.92, 0.90, 0.82), 1.1, box(g, V(-0.385, 0, -0.09), V(0.045, 0.235, 0.05), 0.01), ("teclas", G, rot("z", C.get("ir", -6)), 1.0))
    if I == "zabumba":
        G = V(0, 0.98 - dip, -0.44)
        g = (b - G) @ rot("y", 14) @ rot("x", -8)
        add((0.60, 0.10, 0.05), 0.6, cyl(g, V(0, 0, 0), 2, 0.31, 0.15), ("zab", G, rot("y", 14) @ rot("x", -8), 1.0))
        add((0.88, 0.80, 0.62), 0.25, cyl(g, V(0, 0, -0.005), 2, 0.285, 0.163))
        add((0.88, 0.70, 0.28), 1.3, mn(cyl(g, V(0, 0, -0.135), 2, 0.325, 0.022, 0.01), cyl(g, V(0, 0, 0.135), 2, 0.325, 0.022, 0.01)))
        add(
            (0.62, 0.40, 0.18),
            0.3,
            mn(
                capsule(b, ha1 + V(0, 0.02, -0.03), V(-0.04, 1.06 - dip, -0.68), 0.018),
                ellipsoid(b, V(-0.03, 1.06 - dip, -0.69), V(0.055, 0.055, 0.055)),
            ),
        )
    if I == "triangulo":
        c0 = ha2 + V(0.0, -0.05, -0.06)
        A, B, D = c0, c0 + V(-0.17, -0.32, 0), c0 + V(0.17, -0.32, 0)
        add(
            (0.80, 0.82, 0.88),
            3.0,
            mn(
                mn(capsule(b, A, B, 0.015), capsule(b, B, D, 0.015)),
                mn(capsule(b, A + V(0.02, -0.02, 0), D + V(0, 0.05, 0), 0.015), capsule(b, ha1, ha1 + V(0.24, 0.08, -0.06), 0.012)),
            ),
        )
    if C.get("mic"):
        X = V(0.20, 0, -0.62)
        add((0.14, 0.14, 0.16), 1.0, mn(capsule(b, X, V(0.13, 1.60, -0.52), 0.016), cyl(b, X + V(0, 0.02, 0), 1, 0.17, 0.02, 0.01)))
        add(
            (0.42, 0.43, 0.47),
            1.4,
            smin(capsule(b, V(0.13, 1.60, -0.52), V(0.08, 1.69, -0.44), 0.03), ellipsoid(b, V(0.075, 1.70, -0.43), V(0.058, 0.058, 0.058)), 0.01),
            "tela",
        )
    if C.get("pipe"):
        add(
            (0.30, 0.14, 0.05),
            0.5,
            mn(capsule(h, V(0.03, -0.13, -0.20), V(0.12, -0.19, -0.34), 0.011), capsule(h, V(0.12, -0.20, -0.34), V(0.12, -0.13, -0.35), 0.032)) * s,
        )
    return o


def wolf(p, C):
    o = []
    fur = 0.011 * np.sin(p[:, 0] * 96 + 7 * np.sin(p[:, 1] * 5.3 + p[:, 0] * 3) + p[:, 2] * 40) * (
        0.55 + 0.45 * np.sin(p[:, 1] * 23 + 5 * np.sin(p[:, 0] * 11))
    ) + 0.013 * np.sin(p[:, 1] * 13 + 6 * np.sin(p[:, 0] * 9 + p[:, 2] * 7))
    H = V(0, 2.62, -0.50)
    h = (p - H) @ rot("y", C.get("look", 0)) @ rot("x", 8)
    bd = smin(ellipsoid(p, V(0, 1.95, -0.02), V(0.66, 0.52, 0.42)), ellipsoid(p, V(0, 1.25, 0.05), V(0.42, 0.55, 0.34)), 0.2)
    bd = smin(bd, ellipsoid(p, V(0, 2.35, -0.22), V(0.34, 0.30, 0.34)), 0.15)
    hd = smin(ellipsoid(h, V(0, 0.05, 0.02), V(0.27, 0.25, 0.28)), capsule(h, V(0, -0.02, -0.18), V(0, -0.05, -0.52), 0.15, 0.085), 0.10)
    hd = mx(hd, -ellipsoid(h, V(0, -0.155, -0.46), V(0.085, 0.06, 0.24)))
    jaw = capsule(h, V(0, -0.17, -0.12), V(0, -0.245, -0.44), 0.09, 0.055)
    hd = smin(hd, jaw, 0.03)
    for q in (-1, 1):
        hd = smin(hd, capsule(h, V(q * 0.15, 0.20, 0.05), V(q * 0.23, 0.50, 0.06), 0.09, 0.012), 0.05)
        hd = smin(hd, ellipsoid(h, V(q * 0.11, 0.14, -0.17), V(0.09, 0.04, 0.09)), 0.04)
        el, ha = V(q * 1.02, 1.95, -0.35), V(q * 0.98, 2.60, -0.62)
        bd = smin(bd, smin(capsule(p, V(q * 0.56, 2.12, -0.05), el, 0.20, 0.15), capsule(p, el, ha, 0.14, 0.11), 0.08), 0.12)
        bd = smin(bd, ellipsoid(p, ha + V(0, 0.06, 0), V(0.14, 0.12, 0.09)), 0.06)
        bd = smin(
            bd,
            smin(
                capsule(p, V(q * 0.22, 1.0, 0.05), V(q * 0.34, 0.62, -0.18), 0.21, 0.14),
                capsule(p, V(q * 0.34, 0.62, -0.18), V(q * 0.32, 0.1, 0.05), 0.13, 0.10),
                0.08,
            ),
            0.1,
        )
    o.append(((0.22, 0.15, 0.115), 0.22, "pelo", (smin(bd, hd, 0.10) + fur) * 0.7))
    cl = 9.0
    for q in (-1, 1):
        for k in range(4):
            b0 = V(q * 0.98 + (k - 1.5) * 0.065, 2.72, -0.66)
            cl = mn(cl, mn(capsule(p, b0, b0 + V((k - 1.5) * 0.03, 0.13, -0.03), 0.036, 0.026) + 0.0, 9))
    o.append(((0.13, 0.09, 0.08), 0.4, None, cl))
    cl = 9.0
    for q in (-1, 1):
        for k in range(4):
            b0 = V(q * 0.98 + (k - 1.5) * 0.095, 2.85, -0.69)
            cl = mn(cl, capsule(p, b0, b0 + V((k - 1.5) * 0.015, 0.12, -0.07), 0.022, 0.003))
    te = 9.0
    for q in (-1, 1):
        te = mn(te, capsule(h, V(q * 0.055, -0.10, -0.52), V(q * 0.055, -0.185, -0.525), 0.018, 0.003))
        te = mn(te, capsule(h, V(q * 0.045, -0.225, -0.42), V(q * 0.045, -0.14, -0.44), 0.016, 0.003))
        for k in range(3):
            te = mn(te, capsule(h, V(q * 0.075, -0.105, -0.42 + k * 0.075), V(q * 0.075, -0.15, -0.42 + k * 0.075), 0.013, 0.003))
    o.append(((0.92, 0.88, 0.74), 0.9, None, mn(cl, te)))
    o.append(((0.30, 0.03, 0.03), 0.4, None, ellipsoid(h, V(0, -0.19, -0.32), V(0.05, 0.02, 0.16))))
    o.append(((0.02, 0.015, 0.015), 1.6, None, ellipsoid(h, V(0, -0.01, -0.60), V(0.055, 0.04, 0.045))))
    o.append(((5.0, 2.9, 0.12), 0, None, mn(*[ellipsoid(h, V(q * 0.112, 0.105, -0.262), V(0.044, 0.026, 0.03)) for q in (-1, 1)])))
    pt = mx(
        smin(
            capsule(p, V(-0.2, 1.0, 0.05), V(-0.34, 0.62, -0.17), 0.235, 0.17), capsule(p, V(0.2, 1.0, 0.05), V(0.34, 0.62, -0.17), 0.235, 0.17), 0.1
        ),
        0.62 + 0.05 * np.sin(p[:, 0] * 40) - p[:, 1],
    )
    o.append((JEANS, 0.06, "jeans", pt))
    return o


def mula(p, C):
    o = []
    q0 = p @ rot("y", C.get("yaw2", 0))
    p = q0
    bd = smin(ellipsoid(p, V(0, 1.25, 0), V(0.72, 0.38, 0.33)), ellipsoid(p, V(0.55, 1.32, 0), V(0.34, 0.36, 0.29)), 0.2)
    bd = smin(bd, ellipsoid(p, V(-0.55, 1.30, 0), V(0.34, 0.38, 0.31)), 0.2)
    nk = smin(capsule(p, V(-0.72, 1.40, 0), V(-1.02, 1.98, 0), 0.24, 0.155), bd, 0.15)
    for x, z, f, y0 in ((-0.62, -0.16, -0.42, 0.45), (-0.55, 0.16, 0.0, 0), (0.62, -0.16, 0.06, 0), (0.70, 0.16, 0.04, 0)):
        kn = V(x + f * 0.8 - 0.04, 0.68 + y0 * 0.45, z)
        nk = smin(nk, smin(capsule(p, V(x, 1.15, z), kn, 0.15, 0.085), capsule(p, kn, V(x + f * 0.6, 0.12 + y0, z), 0.07, 0.055), 0.05), 0.10)
    o.append(((0.24, 0.11, 0.06), 0.7, None, nk))
    ho = np.minimum.reduce(
        [
            cyl(p, V(x + f * 0.6, 0.07 + y0, z), 1, 0.085, 0.07)
            for x, z, f, y0 in ((-0.62, -0.16, -0.42, 0.45), (-0.55, 0.16, 0.0, 0), (0.62, -0.16, 0.06, 0), (0.70, 0.16, 0.04, 0))
        ]
    )
    o.append(((0.05, 0.04, 0.04), 0.8, None, ho))
    o.append(((6.0, 2.2, 0.3), 0, None, ellipsoid(p, V(-1.04, 2.03, 0), V(0.13, 0.07, 0.13))))
    return o


def paint(c, pat, p, b):
    if pat is None:
        return c
    k = pat if isinstance(pat, str) else pat[0]
    if k == "pele":
        return c * (1 + 0.05 * np.sin(p[:, :1] * 60) * np.sin(p[:, 1:2] * 70))
    if k == "fio":
        return c * (1 + 0.5 * (np.sin(p[:, :1] * 150 + 5 * np.sin(p[:, 1:2] * 14)) > 0.3))
    if k == "pelo":
        return c * (0.8 + 0.6 * (np.sin(p[:, :1] * 90 + 6 * np.sin(p[:, 1:2] * 25)) * np.sin(p[:, 1:2] * 45)).clip(0, 1))
    if k == "jeans":
        return c * (1 + 0.12 * np.sin(p[:, :1] * 210) * np.sin(p[:, 1:2] * 230))
    if k == "xadrez":
        c = c.copy()
        c[((p[:, 1] * 8) % 1) < 0.25] *= (0.35, 0.35, 0.35)
        c[((p[:, 0] * 8 + 0.3) % 1) < 0.25] *= (0.5, 0.5, 0.5)
        return c
    if k == "flor":
        c = c.copy()
        q = np.stack([p[:, 0] * 7 + np.floor(p[:, 1] * 7) % 2 * 0.5, p[:, 1] * 7], -1) % 1 - 0.5
        c[np.hypot(q[:, 0], q[:, 1]) < 0.17] = (0.95, 0.80, 0.5)
        return c
    if k == "costura":
        c = c.copy()
        c[abs(((p[:, 1] * 5) % 1) - 0.5) < 0.03] *= 1.8
        return c
    if k == "fole":
        c = c.copy()
        m = np.cos(p[:, 0] * 105) > 0.5
        c[m] = (0.06, 0.01, 0.01)
        return c
    if k == "tela":
        return c * (0.6 + 0.6 * ((np.sin(p[:, :1] * 400) * np.sin(p[:, 1:2] * 400)) > 0))
    G, R, s = pat[1:4]
    g = ((p - G) @ R) / s
    c = c.copy()
    if k == "olho":
        for q in (-1, 1):
            r = np.hypot(g[:, 0] - q * 0.079 - pat[5], g[:, 1] - 0.047)
            c[r < 0.0205] = pat[4]
            c[r < 0.0105] = (0.01, 0.01, 0.01)
            c[np.hypot(g[:, 0] - q * 0.079 - pat[5] + 0.007, g[:, 1] - 0.055) < 0.0052] = (3, 3, 3)
    if k == "cangaco":
        m = np.zeros(len(p), bool)
        for x, y, r in ((0, 0.36, 0.085), (-0.23, 0.30, 0.06), (0.23, 0.30, 0.06)):
            m |= star(g[:, 0] - x, g[:, 1] - y, r)
        fr = g[:, 2] < -0.08
        c[m & fr] = (1.0, 0.74, 0.28)
        q = np.hypot(g[:, 0], (g[:, 1] - 0.235) / pat[5])
        c[(abs(q - pat[4] + 0.035) < 0.012) & fr & (np.sin(np.arctan2(g[:, 0], g[:, 1] - 0.235) * 46) > -0.2)] = (0.95, 0.8, 0.5)
        c[(abs(g[:, 1] - 0.155) < 0.016) & fr & (((g[:, 0] * 22) % 1) < 0.6)] = (0.95, 0.82, 0.5)
    if k == "faixa":
        c[abs(g[:, 1] - 0.185 - 0.4 * g[:, 0] ** 2) < 0.022] = (0.10, 0.06, 0.05)
        c[(abs(g[:, 1] - 0.185 - 0.4 * g[:, 0] ** 2) < 0.018) & (((g[:, 0] * 20) % 1) < 0.5)] = pat[4]
    if k == "palha":
        a = np.arctan2(g[:, 0], g[:, 2])
        r = np.hypot(g[:, 0], g[:, 2])
        c *= (0.82 + 0.28 * (np.sin(a * 70) * np.sin(r * 160 + g[:, 1] * 160) > 0))[:, None]
        c[(abs(g[:, 1] - 0.185) < 0.026) & (r < 0.27)] = (0.55, 0.06, 0.05)
    if k == "bolinha":
        q = np.stack([g[:, 0] * 14, g[:, 1] * 14], -1) % 1 - 0.5
        c[np.hypot(q[:, 0], q[:, 1]) < 0.2] = (0.95, 0.88, 0.72)
    if k in ("violao", "baixo"):
        th = 0.07 if k == "violao" else 0.045
        fr = g[:, 2] < -th + 0.012
        st = (((g[:, 1] / 0.0115 + 0.5) % 1) < 0.26) & (abs(g[:, 1]) < (0.03 if k == "violao" else 0.02)) & (g[:, 0] > -0.24)
        nk = g[:, 0] > 0.36
        if k == "violao":
            c[~nk] *= (0.86 + 0.16 * np.sin(g[~nk, 1] * 90 + 3 * np.sin(g[~nk, 0] * 4)))[:, None]
            c[~nk & ~fr] = (0.34, 0.14, 0.06)
            r = np.hypot(g[:, 0] - 0.05, g[:, 1])
            c[fr & (r < 0.092) & ~nk] = (0.18, 0.08, 0.04)
            c[fr & (r < 0.076) & ~nk] = (0.012, 0.008, 0.006)
            c[fr & (abs(g[:, 0] + 0.24) < 0.02) & (abs(g[:, 1]) < 0.11)] = (0.10, 0.05, 0.03)
        else:
            pg = (np.hypot(g[:, 0] + 0.10, g[:, 1] + 0.06) < 0.13) & fr
            c[pg] = (0.85, 0.80, 0.68)
            c[fr & (abs(g[:, 1]) < 0.05) & ((abs(g[:, 0] + 0.02) < 0.025) | (abs(g[:, 0] + 0.14) < 0.025))] = (0.02, 0.02, 0.02)
        c[nk & (((g[:, 0] / 0.062) % 1) < 0.13)] = (0.8, 0.7, 0.5)
        c[fr & st] = (0.95, 0.88, 0.7)
    if k == "sanfona":
        c[(g[:, 2] < -0.12) & (((g[:, 0] * 26) % 1) < 0.45) & (((g[:, 1] * 17) % 1) < 0.45) & (abs(g[:, 1]) < 0.2) & (g[:, 0] > 0)] = (
            0.95,
            0.92,
            0.85,
        )
        c[(g[:, 2] < -0.12) & (abs(abs(g[:, 1]) - 0.235) < 0.012)] = (0.95, 0.75, 0.3)
        c[(g[:, 2] < -0.12) & (g[:, 0] < 0) & (abs(g[:, 1]) < 0.18) & (abs(((g[:, 1] * 13) % 1) - 0.5) < 0.16)] = (0.95, 0.75, 0.3)
    if k == "teclas":
        c[((g[:, 1] * 17) % 1) < 0.12] = (0.03, 0.03, 0.03)
        c[(((g[:, 1] * 17 + 0.5) % 1) < 0.42) & (g[:, 0] > -0.385)] = (0.02, 0.02, 0.02)
    if k == "zab":
        a = np.arctan2(g[:, 1], g[:, 0])
        c[abs(((a * 16 / np.pi) % 1) - abs(((g[:, 2] * 6) % 1) - 0.0)) < 0.12] = (0.95, 0.88, 0.7)
    return c


SK1, SK2, SK3, SK4, SK5 = (0.60, 0.33, 0.19), (0.42, 0.22, 0.12), (0.68, 0.40, 0.25), (0.24, 0.125, 0.07), (0.50, 0.27, 0.15)
CAST = [
    ("mula", mula, -3.55, 2.2, 0, 1.2, dict(yaw2=18), (1.7, 2.5)),
    ("lobisomem", wolf, 0.8, 1.75, 6, 1.32, dict(look=10), (1.5, 3.5)),
    (
        "vo",
        person,
        -3.25,
        0.55,
        -14,
        0.9,
        dict(
            skin=(0.55, 0.31, 0.19),
            shirt=PURP,
            skirt=(0.30, 0.09, 0.32),
            spat="flor",
            pat="flor",
            hat="lenco",
            hc=(0.55, 0.53, 0.52),
            fat=1.12,
            hair=0,
            sing=0.5,
            arms=((-0.42, 1.08, -0.18), (-0.07, 1.24, -0.36), (0.42, 1.08, -0.18), (0.07, 1.24, -0.36)),
            sleeve=0.75,
            look=-6,
        ),
        0,
    ),
    (
        "saci",
        person,
        3.45,
        0.0,
        12,
        0.88,
        dict(
            skin=SK4,
            shirt=SK4,
            pants=(0.72, 0.05, 0.04),
            boot=SK4,
            hat="gorro",
            hair=9,
            oneleg=1,
            st=0.05,
            pipe=1,
            arms=((-0.52, 1.18, -0.1), (-0.22, 0.98, -0.22), (0.56, 1.42, -0.1), (0.70, 1.78, -0.16)),
            sleeve=1,
            nobelt=1,
            tilt=-8,
            look=14,
            sing=0.35,
            sh=0.9,
            brow=0.011,
        ),
        0,
    ),
    (
        "zabumba",
        person,
        -2.32,
        -0.05,
        -12,
        0.96,
        dict(
            skin=SK3,
            shirt=YEL,
            pants=(0.30, 0.20, 0.14),
            hat="quenga",
            hc=(0.22, 0.09, 0.03),
            hair=2,
            inst="zabumba",
            lips=(0.62, 0.10, 0.10),
            sing=0.7,
            arms=((-0.50, 1.14, -0.22), (-0.32, 1.24, -0.56), (0.50, 1.12, -0.22), (0.36, 1.02, -0.52)),
            sleeve=0.6,
            look=-10,
            tilt=5,
            sh=0.92,
            brow=0.010,
        ),
        0,
    ),
    (
        "triangulo",
        person,
        2.55,
        0.15,
        12,
        0.99,
        dict(
            skin=SK2,
            shirt=BLUE,
            pants=(0.74, 0.66, 0.50),
            hat="palha",
            inst="triangulo",
            arms=((-0.44, 1.10, -0.22), (-0.16, 1.16, -0.46), (0.46, 1.12, -0.24), (0.26, 1.48, -0.46)),
            sleeve=0.6,
            look=14,
            tilt=-6,
            nose=1.2,
            sing=0.4,
        ),
        0,
    ),
    (
        "cantora",
        person,
        -0.66,
        0.85,
        -4,
        1.04,
        dict(
            skin=SK5,
            shirt=(0.72, 0.05, 0.07),
            skirt=(0.82, 0.76, 0.66),
            hair=1,
            hc=(0.05, 0.028, 0.02),
            lips=(0.70, 0.05, 0.06),
            sing=1.0,
            arms=((-0.46, 1.16, -0.12), (-0.52, 1.60, -0.22), (0.44, 1.10, -0.16), (0.24, 1.18, -0.36)),
            sleeve=0.35,
            look=4,
            tilt=-5,
            sh=0.9,
            brow=0.009,
            nose=0.85,
        ),
        0,
    ),
    (
        "menino",
        person,
        0.88,
        -1.35,
        10,
        0.66,
        dict(
            skin=SK5,
            shirt=GREEN,
            pants=(0.50, 0.42, 0.28),
            hair=0,
            inst="violao",
            ip=(0.02, 1.02, -0.34),
            ir=20,
            arms=((-0.46, 1.08, -0.18), (-0.12, 1.0, -0.52), (0.46, 1.08, -0.18), (0.52, 1.24, -0.46)),
            sleeve=0.5,
            look=10,
            nose=0.8,
            sh=0.95,
            sing=0.5,
        ),
        0,
    ),
    (
        "sanfoneiro",
        person,
        -1.36,
        -0.35,
        -9,
        1.01,
        dict(
            skin=SK1,
            shirt=CREAM,
            pants=(0.28, 0.17, 0.10),
            hat="couro",
            mous=0.9,
            inst="sanfona",
            fat=1.12,
            wide=1.08,
            arms=((-0.54, 1.10, -0.16), (-0.44, 1.10, -0.55), (0.56, 1.10, -0.16), (0.47, 1.10, -0.52)),
            look=-12,
            tilt=4,
            nose=1.15,
            sing=0.4,
        ),
        0,
    ),
    (
        "baixista",
        person,
        1.62,
        -0.1,
        10,
        1.08,
        dict(
            skin=SK1,
            shirt=BLACK,
            pants=(0.10, 0.09, 0.10),
            vest=(0.22, 0.11, 0.06),
            hat="cowboy",
            hair=1,
            hc=(0.14, 0.07, 0.035),
            beard=1,
            oculos=1,
            inst="baixo",
            ip=(0.02, 0.98, -0.34),
            ir=22,
            arms=((-0.50, 1.08, -0.18), (-0.16, 0.98, -0.50), (0.56, 1.14, -0.22), (0.62, 1.24, -0.48)),
            sleeve=0.45,
            look=12,
        ),
        0,
    ),
    (
        "cantor",
        person,
        0.1,
        -1.0,
        1,
        1.05,
        dict(
            skin=SK1,
            shirt=RED,
            pants=JEANS,
            hat="cangaco",
            mous=1.15,
            inst="violao",
            mic=1,
            ip=(0.02, 0.99, -0.36),
            ir=24,
            arms=((-0.52, 1.08, -0.18), (-0.13, 0.96, -0.56), (0.56, 1.10, -0.22), (0.60, 1.24, -0.50)),
            sleeve=0.7,
            look=3,
            nod=8,
            sing=1.0,
            nose=1.15,
            wide=1.05,
        ),
        0,
    ),
]
# Onde cada um fica: x, z, giro, tamanho e degrau (a turma posa em três)
PLACE = dict(
    mula=(-1.15, 2.8, 0, 1.0, 1.75),
    lobisomem=(0.42, 2.2, 2, 1.12, 1.75),
    vo=(-1.34, 1.1, -8, 0.90, 1.36),
    saci=(1.42, 1.3, 6, 0.90, 1.72),
    zabumba=(-1.36, -0.1, -12, 0.92, 0.42),
    triangulo=(1.52, 0.45, 10, 0.92, 0.80),
    cantora=(-0.46, 0.95, -2, 0.98, 1.22),
    menino=(0.86, -1.3, 8, 0.66, 0),
    sanfoneiro=(-0.76, -0.75, -6, 0.96, -0.05),
    baixista=(0.92, 0.0, 6, 1.0, 0.66),
    cantor=(0.14, -1.05, 1, 1.02, -0.05),
)
CAST = [(n, f, *PLACE[n][:4], dict(C, up=PLACE[n][4]), b) for n, f, _, _, _, _, C, b in CAST]


GRAIN = np.random.default_rng(7).random((64, 64, 64))


def lump(p, f):
    """Ruído em volume; f diz quantas ondas por unidade em cada eixo."""
    q = p * V(*f)
    i = np.floor(q).astype(int)
    t = q - i
    t = t * t * (3 - 2 * t)
    return sum(
        GRAIN[(i[:, 0] + a) & 63, (i[:, 1] + b) & 63, (i[:, 2] + c) & 63]
        * np.where(a, t[:, 0], 1 - t[:, 0])
        * np.where(b, t[:, 1], 1 - t[:, 1])
        * np.where(c, t[:, 2], 1 - t[:, 2])
        for a in (0, 1)
        for b in (0, 1)
        for c in (0, 1)
    )


def knife(p, size):
    """Cortes de faca: o centro do plano a que cada ponto pertence."""
    q = p / size
    i = np.floor(q).astype(int)
    best, at = np.full(len(p), 9e9), q.copy()
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                j = i + (a, b, c)
                g = np.stack([GRAIN[(j[:, 0] + k * 17) & 63, (j[:, 1] + k * 5) & 63, (j[:, 2] + k * 29) & 63] for k in (0, 1, 2)], -1)
                o = j + 0.15 + 0.7 * g
                d = ((o - q) ** 2).sum(-1)
                m = d < best
                best[m], at[m] = d[m], o[m]
    return at * size


def cam(W, H):
    f = LOOK - CAM
    f /= np.linalg.norm(f)
    r = np.cross(V(0, 1, 0), f)
    r /= np.linalg.norm(r)
    return f, r, np.cross(f, r)


def shade(p, n, vd, alb, gl, ao, dist, fog):
    L = FIRE - p
    dl = length(L)
    L /= dl[:, None]
    t, s = np.full(len(p), 0.05), np.ones(len(p))
    q = p + n * 0.012
    for _ in range(14):
        r = dist(q + L * t[:, None])
        s = mn(s, np.where(t < mn(dl, 2.2), 9 * r / t, 1)).clip(0, 1)
        t += r.clip(0.04, 0.3)
    at = 6.4 / (1 + dl * dl * 0.26)
    dif = ((n * L).sum(-1) * 0.8 + 0.2).clip(0) * (0.12 + 0.88 * s) * at
    hv = L + vd
    hv /= length(hv)[:, None]
    sp = (n * hv).sum(-1).clip(0) ** 36 * s * at * gl
    dm = (n @ MOON).clip(0)
    rim = (1 - (n * vd).sum(-1).clip(0, 1)) ** 2.6 * (0.3 + 0.9 * dm)
    em = alb.max(-1) > 2
    c = (
        alb
        * (
            dif[:, None] * V(1.0, 0.56, 0.26)
            + dm[:, None] * V(0.26, 0.36, 0.70)
            + ao[:, None] * V(0.10, 0.10, 0.17)
            + (0.5 + 0.5 * n @ V(-0.4, 0.5, -0.76)).clip(0)[:, None] * ao[:, None] * V(0.12, 0.075, 0.06)
        )
        + sp[:, None] * V(1, 0.72, 0.42) * 0.8
        + rim[:, None] * V(0.24, 0.38, 0.75) * 0.85
    )
    if fog:
        q = MULA - p
        m2 = length(q)
        c += alb * ((n * (q / m2[:, None])).sum(-1).clip(0) * 3.2 / (1 + m2 * m2 * 2.2))[:, None] * V(1, 0.5, 0.2) * 2
    c[em] = alb[em]
    return c


def actor(a):
    i, W, H = a
    nm, fn, x, z, yaw, sc, C, big = CAST[i]
    f, r, up = cam(W, H)
    R = rot("y", yaw)
    T = V(x, C.get("up", 0), z)
    half, hi = big or (1.12, 2.62)
    # recorte na tela
    P = np.array([[x + sx * half * sc, y * sc + T[1], z + sz * 0.8] for sx in (-1, 1) for y in (0, hi) for sz in (-1, 1)]) - CAM
    zc = P @ f
    u = P @ r / zc / FOV / (W / H)
    v = P @ up / zc / FOV
    x0, x1 = int((u.min() + 1) / 2 * W), int((u.max() + 1) / 2 * W)
    y0, y1 = int((1 - v.max()) / 2 * H), int((1 - v.min()) / 2 * H)
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
    y, xx = np.mgrid[y0:y1, x0:x1]
    uu = ((xx + 0.5) / W * 2 - 1) * W / H
    vv = 1 - (y + 0.5) / H * 2
    d = f + FOV * (uu[..., None] * r + vv[..., None] * up)
    d = (d / np.linalg.norm(d, axis=-1, keepdims=True)).reshape(-1, 3)
    lo = ((CAM - T) @ R) / sc
    ld = d @ R
    dist = lambda p: np.minimum.reduce([k[3] for k in fn(p, C)])
    t0 = max(0.1, np.linalg.norm(CAM - T - V(0, 1.2, 0)) / sc - 3.0)
    t = np.full(len(d), t0)
    live = np.arange(len(d))
    hit = np.zeros(len(d), bool)
    for _ in range(70):
        q = dist(lo + ld[live] * t[live, None])
        t[live] += q * 0.9
        ok = q < 0.0035
        hit[live[ok]] = True
        live = live[~ok & (t[live] < t0 + 6.5)]
        if not len(live):
            break
    p = lo + ld[hit] * t[hit, None]
    ps = fn(p, C)
    D = np.stack([k[3] for k in ps])
    m = D.argmin(0)
    alb = np.zeros((len(p), 3))
    gl = np.zeros(len(p))
    for k, (c, g, pat, _) in enumerate(ps):
        s = m == k
        if s.any():
            alb[s] = paint(np.tile(np.array(c, float), (s.sum(), 1)), pat, p[s], None)
            gl[s] = g
    e = 0.004
    n = np.stack([dist(p + V(*(e if j == k else 0 for j in range(3)))) - dist(p - V(*(e if j == k else 0 for j in range(3)))) for k in range(3)], -1)
    n /= mx(length(n), 1e-9)[:, None]
    ao = (1 - 6 * sum((0.06 * j - dist(p + n * 0.06 * j)).clip(0) / 2**j for j in (1, 2, 3))).clip(0.25, 1)
    wp = (p * sc) @ R.T + T
    wn = n @ R.T
    wd = lambda q: dist(((q - T) @ R) / sc) * sc
    # madeira: planos de faca no lugar das curvas, veio comprido e a tinta gasta mostrando o pau
    size = V(0.085, 0.15, 0.085) * (1.8 if big else 1)
    ctr = knife(p, size)
    grad = lambda q: np.stack([dist(q + V(*(0.02 if j == k else 0 for j in range(3)))) - dist(q - V(*(0.02 if j == k else 0 for j in range(3)))) for k in range(3)], -1)
    fn_ = grad(ctr)
    fn_ /= mx(length(fn_), 1e-9)[:, None]
    ok = ((fn_ * n).sum(-1) > 0.72)[:, None]                 # peça miúda (dedo, corda, dente) fica como está
    n = np.where(ok, 0.22 * n + 0.78 * fn_, n)
    n /= length(n)[:, None]
    wn = n @ R.T
    v = 0.55 * lump(p, (46, 3.2, 46)) + 0.45 * lump(p, (120, 7, 120))
    glow_ = alb.max(-1) > 2
    chip = lump(p, (16, 5, 16)) * 0.7 + v * 0.45
    worn = ((chip - np.where(p[:, 1] > 1.66 - C.get("dip", 0), 0.76, 0.70)) * 14).clip(0, 1) * (alb.mean(-1) > 0.035) * ~glow_
    raw = V(0.44, 0.25, 0.115) * (0.5 + 0.9 * v)[:, None]
    alb = np.where(glow_[:, None], alb, alb * (0.62 + 0.72 * v)[:, None] * (1 - worn[:, None]) + raw * worn[:, None])
    gl = gl * (1 - 0.7 * worn)
    c = shade(wp, wn, -d[hit], alb, gl, ao, wd, nm == "mula")
    fg = (1 - np.exp(-(wp[:, 2] - 0.8).clip(0) * 0.20))[:, None]
    c = c * (1 - fg) + V(0.05, 0.055, 0.12) * fg * (alb.max(-1) < 2)[:, None] + c * fg * (alb.max(-1) > 2)[:, None]
    im = np.zeros((len(d), 4))
    im[hit, :3] = c
    im[hit, 3] = 1
    return i, x0, y0, im.reshape(y1 - y0, x1 - x0, 4), z


def scene(w, h, ss=2, only=None):
    W, H = w * ss, h * ss
    f, r, up = cam(W, H)
    y, x = np.mgrid[0:H, 0:W]
    u = ((x + 0.5) / W * 2 - 1) * W / H
    v = 1 - (y + 0.5) / H * 2
    d = f + FOV * (u[..., None] * r + v[..., None] * up)
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    el = d[..., 1:2]
    sky = V(0.05, 0.07, 0.22) * np.exp(-el.clip(0) * 6) * 1.6 + V(0.012, 0.016, 0.055) + V(0.42, 0.17, 0.06) * np.exp(-abs(el) * 16) * 0.9
    md = np.hypot(u - 1.02, v - 0.60) / 0.27
    sea = noise(H, W, [(14, 9), (30, 20), (66, 44)], 5)
    moon = V(1.0, 0.95, 0.80) * (0.78 + 0.3 * np.sqrt((1 - md**2).clip(0)))[..., None] * (1 - 0.45 * ((sea - 0.5) * 3.4).clip(0, 1))[..., None]
    rng = np.random.default_rng(4)
    st = np.zeros((H, W, 1))
    st[rng.integers(0, H // 2, 160), rng.integers(0, W, 160)] = 1
    sky = sky + st * rng.random((H, W, 1)) + V(0.20, 0.26, 0.44) * np.exp(-(md - 1).clip(0) * 2.4)[..., None] * 0.8
    m = (1 - (md - 1) * 40).clip(0, 1)[..., None]
    col = sky * (1 - m) + moon * m
    # serra, mandacarus e chao
    ridge = 0.035 + 0.03 * np.sin(u * 2.1 + 1) + 0.018 * np.sin(u * 5.3)
    hv = el[..., 0] * 3.1
    s = (hv < ridge) & (el[..., 0] > -0.02)
    col[s] = V(0.035, 0.035, 0.075)

    def cact(cx, hh, k):
        q = np.stack([u - cx, v + 0.07], -1) / k
        a = np.zeros((H, W))
        a = 9 + a
        seg = lambda ax, ay, bx, by, rr: (
            np.hypot(
                q[..., 0]
                - ax
                - (bx - ax) * np.clip(((q[..., 0] - ax) * (bx - ax) + (q[..., 1] - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1),
                q[..., 1]
                - ay
                - (by - ay) * np.clip(((q[..., 0] - ax) * (bx - ax) + (q[..., 1] - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1),
            )
            - rr
        )
        for g in (
            (0, -0.4, 0, hh, 0.075),
            (0, 0.25, -0.25, 0.3, 0.05),
            (-0.25, 0.3, -0.25, 0.62, 0.055),
            (0, 0.42, 0.25, 0.46, 0.05),
            (0.25, 0.46, 0.25, 0.80, 0.055),
        ):
            a = mn(a, seg(*g))
        return a < 0, (q[..., 0] * 70)

    for cx, hh, k in ((-1.62, 1.1, 0.52), (-0.25, 0.95, 0.34), (1.66, 1.2, 0.6)):
        a, rb = cact(cx, hh, k)
        col[a] = V(0.045, 0.10, 0.07) * (1 + 0.5 * np.sin(rb[a]))[:, None]
    gr = d[..., 1] < -0.004
    tt = -CAM[1] / np.where(gr, d[..., 1], -1)
    g = CAM + d * tt[..., None]
    gx, gz = g[..., 0], g[..., 2]
    fd = np.sqrt((gx - FIRE[0]) ** 2 + (gz - FIRE[2]) ** 2 + 0.4)
    n = noise(H, W, [(120, 20), (260, 60), (500, 140)], 8)
    base = V(0.40, 0.23, 0.13) * (0.7 + 0.6 * n)[..., None] * (1 + 0.18 * np.sin(gx * 9 + 3 * np.sin(gz * 7)) * np.sin(gz * 13))[..., None]
    lit = (3.4 / (1 + fd * fd * 0.33))[..., None] * V(1, 0.55, 0.25) + V(0.07, 0.075, 0.14)
    sh = np.ones((H, W))
    for nm, fn, x, z, yaw, sc, C, big in CAST:
        q = V(x - FIRE[0], 0, z - FIRE[2])
        q /= np.linalg.norm(q)
        dx, dz = gx - x, gz - z
        al = dx * q[0] + dz * q[2]
        ac = abs(dx * q[2] - dz * q[0])
        sh *= 1 - 0.72 * np.exp(-((ac / (0.30 * sc * (1.6 if big else 1))) ** 2)) * (1 / (1 + np.exp(-(al + 0.12) * 9))) * np.exp(-(al.clip(0) / 2.6))
        sh *= 1 - 0.5 * np.exp(-(dx**2 + dz**2) / 0.10)
    fog = (1 - np.exp(-(gz - 1).clip(0) * 0.12))[..., None]
    gc = (base * lit * sh[..., None]) * (1 - fog) + V(0.06, 0.05, 0.09) * fog
    col = np.where(gr[..., None], gc, col)
    ids = [i for i in range(len(CAST)) if not only or CAST[i][0] in only]
    with ProcessPoolExecutor(4) as ex:
        L = list(ex.map(actor, [(i, W, H) for i in ids]))

    def flame(cx, cy, fw, fh, seed, k=1.0):  # posto em (u,v) da base
        nonlocal col
        a = np.asarray(fire_rgba(int(fw), int(fh), seed)).astype(float) / 255
        a = a[..., :3] * a[..., 3:]
        yy, xx = np.mgrid[0 : a.shape[0], 0 : a.shape[1]]
        by = 1 - yy / a.shape[0]
        bx = abs(xx / a.shape[1] - 0.5) * 2
        a = a * (((by - 0.03 - 0.22 * bx**2) / 0.13).clip(0, 1) ** 0.8)[..., None]
        X = int((cx / (W / H) + 1) / 2 * W - fw / 2)
        Y = int((1 - cy) / 2 * H - fh)
        x0, y0 = max(0, X), max(0, Y)
        q = a[y0 - Y : H - Y, x0 - X : W - X]
        rg = col[y0 : y0 + q.shape[0], x0 : x0 + q.shape[1]]
        q = q[: rg.shape[0], : rg.shape[1]]
        rg[:] = rg * (1 - q.max(-1, keepdims=True) * 0.85) + q**1.4 * V(3.6, 2.1, 1.0) * k

    proj = lambda P: (lambda q: (q @ r / (q @ f) / FOV, q @ up / (q @ f) / FOV))(np.array(P) - CAM)
    for i, x0, y0, im, z in sorted(L, key=lambda q: -q[4]):
        rg = col[y0 : y0 + im.shape[0], x0 : x0 + im.shape[1]]
        a = im[..., 3:]
        rg[:] = rg * (1 - a) + im[..., :3] * a
        if CAST[i][0] == "mula":
            nm, fn, x, z, yaw, sc, C, _ = CAST[i]
            R = rot("y", 18)
            a = proj((R @ V(-1.04, 2.0, 0)) * sc + V(x, C.get("up", 0), z))
            flame(a[0], a[1] - 0.075, H * 0.17, H * 0.25, 3, 0.6)
            a = proj((R @ V(0.92, 1.3, 0)) * sc + V(x, C.get("up", 0), z))
            flame(a[0] + 0.06, a[1] - 0.10, H * 0.09, H * 0.17, 9, 0.55)
        if nm_ := {"vo": 0.3, "cantora": 0.3}.get(CAST[i][0], 0.52) if CAST[i][1] is person else 0:       # as cordas: cabeça e mãos
            nm, fn, x, z_, yaw, sc, C, _ = CAST[i]
            R, T = rot("y", yaw), V(x, C.get("up", 0), z_)
            arms = C.get("arms") or ((0, 0, 0), (-nm_, 1.1, -0.35), (0, 0, 0), (nm_, 1.1, -0.35))
            for q in (V(0, 2.30 - C.get("dip", 0), -0.02), V(*arms[1]), V(*arms[3])):
                a = proj(R @ q * sc + T)
                b = (a[0] + (a[0] - u[0, W // 2]) * 0.05, 1.05)
                t_ = ((v - a[1]) / (b[1] - a[1])).clip(0, 1)
                sway = 0.010 * np.sin(t_ * math.pi) * (1 if q[0] > 0 else -1)
                on = (1 - (abs(u - a[0] - (b[0] - a[0]) * t_ - sway) - 0.0007) / 0.0016).clip(0, 1) * (v > a[1]) * (0.34 - 0.30 * t_)
                col = col * (1 - on[..., None]) + V(0.50, 0.36, 0.20) * on[..., None]
    # lenha e fogueira na frente
    a = proj(FIRE * V(1, 0, 1))
    cx, cy = a
    for k in range(5):
        ang = (k - 2) * 0.5
        q0 = np.stack([u - cx, v - cy - 0.02], -1)
        dx, dy = math.cos(ang * 0.7), math.sin(ang * 0.7) * 0.35
        L1 = (q0[..., 0] * dx + q0[..., 1] * dy).clip(-0.17, 0.17)
        dd = np.hypot(q0[..., 0] - L1 * dx, q0[..., 1] - L1 * dy)
        s = dd < 0.026
        col[s] = (V(0.30, 0.13, 0.06) * (0.4 + 2.2 * (1 - dd / 0.026))[..., None])[s]
    for dx, sz, sd in ((-0.07, 0.62, 32), (0.08, 0.58, 33), (0, 1.0, 31)):
        flame(cx + dx, cy - 0.03, H * 0.25 * sz, H * 0.27 * sz, sd, 0.55)
    col = col + (np.exp(-(((u - cx) / 0.75) ** 2 + ((v - cy - 0.10) / 0.42) ** 2))[..., None] * V(0.55, 0.24, 0.07))
    for _ in range(70):
        sx, sy, b = rng.normal(cx, 0.42), rng.uniform(cy, 0.75), rng.uniform(0.5, 2)
        q = np.exp(-(((u - sx) / 0.0045) ** 2 + ((v - sy) / 0.0045) ** 2))[..., None]
        col = col + q * V(1.6, 0.8, 0.25) * b
    # brilho de filme
    out = 1 - np.exp(-col * 1.5)
    out = out ** (1 / 1.32)
    vg = 1 - 0.30 * ((u / 1.9) ** 2 + (v * 0.9) ** 2)
    out = (out * vg[..., None]).clip(0, 1)
    return Image.fromarray((out * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)


if __name__ == "__main__":
    w, h, ss = map(int, sys.argv[2:5])
    scene(w, h, ss, sys.argv[5:] or None).save(sys.argv[1])
