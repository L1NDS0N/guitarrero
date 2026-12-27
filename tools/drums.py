"""As peças da esteira de bateria (#75), com o relevo e a luz de pins.py: python3 tools/drums.py -> web/assets/bateria.webp

Folha de 1280x1024. Colunas de 256: caixa, chimbal, tambor e prato. Linhas: a nota (192), a nota no Fogo Assombrado (192) e o botão da tela (256), que tem uma quinta coluna, a zabumba.
Embaixo, três faixas de 1024x128 que atravessam a esteira: o bumbo, o do Fogo Assombrado e o cocho vazio onde ele cai.
"""
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

import pins
from common import ROOT
from pins import BRASS, CREAM, ENAMEL, FIBER, IRON, LANES, R, SPECTRAL, T, WOODEN, X, Y, smooth
from sculpt import blur, light, noise

HIDE, PAINT, STICK, CORD = 6, 7, 8, 9                       # couro, couro pintado, baqueta e corda
N = pins.N
GREEN, RED, YELLOW, BLUE, ORANGE = LANES[:5]


def around(n, off=0.):
    """Distância, em radianos, até o mais perto de n raios iguais."""
    k = 2 * np.pi / n
    return np.abs((T - off + k / 2) % k - k / 2)


def rod(x0, y0, x1, y1, r):
    """Capsula deitada: quanto falta para a beira dela (positivo por dentro) e em que ponto do comprimento, de 0 a 1."""
    dx, dy = x1 - x0, y1 - y0
    t = (((X - x0) * dx + (Y - y0) * dy) / (dx * dx + dy * dy)).clip(0, 1)
    return r - np.hypot(X - x0 - t * dx, Y - y0 - t * dy), t


def lay(h, m, d, r, at, mat):
    """Põe um cilindro de raio r, com o meio na altura at."""
    on = d > 0
    m[on] = mat
    return np.where(on, np.maximum(h, at + np.sqrt((r * r - (r - d.clip(0)) ** 2).clip(0))), h)


def drum(tall, hoop, lugs, wide):
    """Tambor em pé: parede na cor da pista com as ferragens, aro e couro."""
    h, m = np.zeros((N, N)), np.full((N, N), ENAMEL)         # o pé da parede também é parede
    wall = R < .96
    h[wall], m[wall] = tall - .05, ENAMEL
    m[(R > .8) & (around(lugs, .13) * R < wide)] = hoop         # na parede só se vê a beira: a ferragem vira risco em pé
    ring = np.sqrt((1 - ((R - .82) / .085) ** 2).clip(0, 1))
    h = np.maximum(h, (ring > 0) * (tall - .05) + ring * .10)
    m[ring > 0] = hoop
    skin = R < .745
    h[skin] = tall + .006 * FIBER[skin]
    m[skin] = CREAM
    return h, m


def piece(kind):
    if kind == "caixa":                                     # couro claro, faixa pintada, duas baquetas cruzadas
        h, m = drum(.36, BRASS, 8, .05)
        m[(R < .67) & (R > .47)] = PAINT
        for s in (-1, 1):
            d, t = rod(-.56 * s, -.56, .50 * s, .50, .062)
            h = lay(h, m, d, .062, .40 + .03 * s, STICK)
            tip = .105 - np.hypot(X - .52 * s, Y - .52)
            h = lay(h, m, tip, .105, .41 + .03 * s, STICK)
        return h, m
    if kind == "tambor":                                    # alto, amarrado de corda, com um sol no couro
        h, m = drum(.58, CORD, 9, .055)
        m[R < .745] = HIDE
        m[(R < .69) & (R > .56)] = PAINT
        ray = .40 + .11 * np.cos(T * 8)
        m[R < ray] = PAINT
        m[R < .20] = CREAM
        h += .012 * ((R < ray) | (R < .69) & (R > .56))
        return h, m
    if kind == "chimbal":                                   # dois pratos fechados, com a haste no meio
        h, m = np.zeros((N, N)), np.full((N, N), BRASS)
        low = R < .97
        h[low] = .03 + .10 * (1 - R[low])
        top = R < .87
        h[top] = .17 + .17 * (1 - R[top] / .87) + .007 * np.sin(R[top] * 95) * (R[top] > .30)
        bell = R < .27
        h[bell] = np.maximum(h[bell], .28 + .13 * np.sqrt((1 - (R[bell] / .28) ** 2).clip(0, 1)))
        m[R < .10] = IRON
        h[R < .10] = .54
        return h, m
    if kind == "prato":                                     # um só, grande, com raios de sol na cor da pista
        h, m = np.zeros((N, N)), np.full((N, N), BRASS)
        disc = R < .99
        h[disc] = .05 + .20 * (1 - R[disc]) ** .7
        ray = smooth(.10, .02, around(12) - .17 * (1 - ((R - .62) / .34).clip(-1, 1) ** 2)) * ((R > .30) & (R < .94))
        m[ray > .5] = ENAMEL
        h += .020 * ray
        m[(R > .955) & disc] = ENAMEL
        bell = R < .28
        h[bell] = np.maximum(h[bell], .22 + .15 * np.sqrt((1 - (R[bell] / .29) ** 2).clip(0, 1)))
        m[R < .075] = IRON
        h[R < .075] = .42
        return h, m
    h, m = np.zeros((N, N)), np.full((N, N), WOODEN)        # a zabumba, de frente: aro pintado, corda, couro e a maçaneta
    out = np.sqrt((1 - ((R - .88) / .105) ** 2).clip(0, 1))
    h = out * .24
    m[out > 0] = ENAMEL
    m[(out > 0) & (around(12) < .085)] = CORD
    skin = R < .775
    h[skin] = .10 + .006 * FIBER[skin]
    m[skin] = CREAM
    m[(R < .72) & (R > .60)] = PAINT
    k = np.pi / 5
    a = np.abs((T - np.pi / 2 + k) % (2 * k) - k)
    m[R < .44 * .42 / (.42 * np.cos(a) + .55 * np.sin(a))] = PAINT
    d, _ = rod(.62, -.66, .16, -.12, .055)
    h = lay(h, m, d, .055, .20, STICK)
    d = .20 - np.hypot(X - .08, Y - .02)
    return lay(h, m, d, .20, .14, HIDE), m


def make(job):
    kind, color, glow, up = job
    metal = {"chimbal": (255, 214, 40), "prato": (255, 168, 66)}.get(kind, (226, 164, 74))
    if color == SPECTRAL:
        metal = (120, 205, 255)
    pins.ALB = {**pins.ALB, BRASS: metal, HIDE: (196, 130, 76), PAINT: color, STICK: (206, 142, 78), CORD: (226, 190, 130), WOODEN: (58, 30, 18)}
    pins.pin = piece
    return pins.shade(kind, color, glow, up)


def bar(color, empty=False):
    """O bumbo deitado de lado a lado: barril pintado, aros de madeira nas pontas e corda em zigue-zague. empty: o cocho onde ele cai."""
    k, w, h = 2, 1024, 128
    y, x = (np.mgrid[0:h * k, 0:w * k] + .5) / k
    v, u = (y - 62) / 44, np.minimum(x - 14, w - 14 - x)    # altura no barril, de -1 a 1; distância até a ponta
    on = (np.abs(v) < 1) & (u > 0)
    grain = noise(h * k, w * k, [(10, 40), (24, 130)], 5)
    if empty:
        hgt = np.where(on, -26 * np.sqrt((1 - v ** 2).clip(0)), 0)
        lip = (np.abs(v) > .74) & on | on & (u < 14)
        hgt = np.where(lip, 9 * np.sin(np.pi * ((np.abs(v) - .74) / .26).clip(0, 1)), hgt)
        a = np.where(lip[..., None], np.array(color, float) * (.55 + .4 * grain)[..., None], np.array([40, 22, 16]) * (.5 + grain)[..., None])
    else:
        hgt = 40 * np.sqrt((1 - v ** 2).clip(0))
        a = np.array(color, float) * (.78 + .34 * grain)[..., None]
        zig = np.abs(np.abs((x - w / 2) / 62 % 2 - 1) * 1.7 - .85 - v) < .17                    # a corda, de um aro ao outro
        hgt += 6 * zig
        a = np.where(zig[..., None], np.array([240, 212, 156]) * (.8 + .3 * np.sin(x * 1.1 + y))[..., None], a)
        hoop = u < 44
        hgt += 9 * hoop
        a = np.where(hoop[..., None], np.array([166, 92, 42]) * (.6 + .8 * grain)[..., None], a)
        a = np.where((hoop & (np.abs(u - 22) < 7))[..., None], np.array([248, 214, 150]), a)
    c = light(a, blur(hgt * k, 2), .62, gloss=.45, amb=.42, moon=.7, shin=24)
    al = on * 1.
    shade = blur((on * 1.)[:, :], 14) * .75
    back = np.maximum(al, np.roll(shade, 12 * k, 0) * (0 if empty else 1))
    im = np.dstack([c.clip(0, 255) * al[..., None], back * 255]).reshape(h, k, w, k, 4).mean((1, 3))
    im[..., :3] = im[..., :3] * 255 / im[..., 3:].clip(1)
    return Image.fromarray(im.clip(0, 255).astype(np.uint8), "RGBA")


def sheet():
    kinds = list(zip(("caixa", "chimbal", "tambor", "prato"), (RED, YELLOW, BLUE, ORANGE)))
    jobs = [(k, c, 0, False) for k, c in kinds] + [(k, SPECTRAL, .35, False) for k, _ in kinds] + [(k, c, 0, True) for k, c in [*kinds, ("bumbo", GREEN)]]
    o = Image.new("RGBA", (1280, 1024))
    with ProcessPoolExecutor(4) as ex:
        for i, im in enumerate(ex.map(make, jobs)):
            o.paste(im, ((i if i > 7 else i % 4) * 256 - (2048 if i > 7 else 0), [0, 192, 384][min(2, i // 4)]))
    for i, im in enumerate((bar(GREEN), bar(SPECTRAL), bar(GREEN, True))):
        o.paste(im, (0, 640 + i * 128))
    return o


if __name__ == "__main__":
    o = sheet()
    if sys.argv[1:]:                                        # folha para conferir, sobre a cor da madeira
        b = Image.new("RGBA", o.size, (58, 34, 24, 255)); b.alpha_composite(o); b.save(sys.argv[1])
    else:
        o.save(ROOT / "web/assets/bateria.webp", quality=88, alpha_quality=90, method=6)
