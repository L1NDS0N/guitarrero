"""O polegar de mamulengo da apresentação (#86): madeira torneada, junta de barbante e unha pintada.

Uso, à mão: python3 tools/thumb.py web/assets/polegar.webp. O ponto que toca a tela fica em TIP, em partes do desenho.
"""
import sys

import numpy as np
from PIL import Image

from sculpt import blur, light, noise

W, H, K = 168, 330, 2                             # 3 pontos para cada um da tela, que tem 360 de altura
TIP = (.5, .20)


def thumb():
    y, x = (np.mgrid[0:H * K, 0:W * K] + .5) / K
    x = x - W / 2
    # meia largura ao longo do dedo: ponta redonda, junta mais fina, base grossa
    half = np.interp(y, [6, 12, 24, 44, 78, 118, 150, 172, 200, 250, 330], [0, 34, 44, 51, 56, 54, 47, 46, 53, 60, 64])
    half = blur(half, 2 * K)
    t = (x / half.clip(1)).clip(-1, 1)
    d = half - np.abs(x)
    d = np.minimum(d, y - 6)
    vein = noise(H * K, W * K, [(7, 26), (12, 60), (5, 110)], 21)
    h = 46 * np.sqrt((1 - t ** 2).clip(0)) * np.sqrt((1 - ((40 - y) / 36).clip(0, 1) ** 2)) + 1.6 * vein
    a = np.array((176, 118, 78), float) * (.62 + .56 * vein)[..., None]
    # a faca deixa facetas no pau
    h += .9 * np.abs(np.sin(t * 7 + np.sin(y / 40) * .6))
    # unha: plaquinha rebaixada na madeira, mais clara
    q = np.maximum(np.abs(x) / 30, 0) ** 3 + (np.abs(y - 60) / 32) ** 3
    h += 5 * ((1 - q) / .35).clip(0, 1) - 3.5 * np.exp(-((q - 1.16) / .13) ** 2)
    a = np.where((q < 1)[..., None], np.array([222, 186, 144]) * (.74 + .36 * vein)[..., None], a)
    a = np.where((np.abs(q - 1.1) < .12)[..., None], a * .45, a)
    # junta: três voltas de barbante
    s = (y + 5 * t ** 2 - 146) / 9
    cord = (np.abs(s) < 1.5) & (d > 0)
    r = np.sqrt((1 - ((s + .5) % 1 * 2 - 1) ** 2).clip(0))
    h = np.where(cord, h + 4 * r + .9 * np.sin(x * .9 + y * .7), h - 5 * np.exp(-((np.abs(s) - 1.9) / .35) ** 2))
    a = np.where(cord[..., None], np.array([214, 170, 96]) * (.45 + .6 * r)[..., None], a)
    c = light(a, blur(h * K, 1), .62, gloss=.16, amb=.60, moon=.55, shin=18) * (.72, .74, .76)
    c *= (.42 + .58 * (d / 9).clip(0, 1) ** .6)[..., None]                       # a beira escurece, como o contorno dos pinos
    al = (d * 1.1).clip(0, 1)
    al[:6 * K] = 0
    sh = np.roll(blur(al, 5 * K), (4 * K, 0), (0, 1)) * .55                       # sombra curta na madeira de baixo
    out = al + sh * (1 - al)
    out[:5 * K] = 0                               # o borrão dá a volta por cima
    im = np.dstack([c.clip(0, 255) * al[..., None], out * 255]).reshape(H, K, W, K, 4).mean((1, 3))
    im[..., :3] = im[..., :3] * 255 / im[..., 3:].clip(1)
    return Image.fromarray(im.clip(0, 255).astype(np.uint8), "RGBA")


if __name__ == "__main__":
    thumb().save(sys.argv[1], quality=84, alpha_quality=88, method=6)
