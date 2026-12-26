#!/usr/bin/env python3
"""A HUD da web e do Android: madeira talhada, cortina e plaquinhas geradas aqui, mais as peças de assets/raw/hud3d.webp (tools/hud3d.py, à mão).

Uso: python3 tools/hud_art.py web/assets (escreve hud.webp e hud.json). Medidas em pontos da tela de 640x360, vezes HD. O PS1 fica com a HUD dele.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pins import arrow                                          # noqa: E402
from sculpt import noise                                        # noqa: E402
from wood import blur, shine, vein                              # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
HD, W = 4, 2048
CREAM, GOLD, OAK, DARK = (255, 236, 196), (238, 176, 78), (150, 84, 44), (36, 16, 11)


def mask(w, h, draw):
    """Recorte em w x h pontos da tela; draw(d, k) desenha com k pixels por ponto."""
    im = Image.new("L", (w * HD * 2, h * HD * 2))
    draw(ImageDraw.Draw(im), HD * 2)
    return im.resize((w * HD, h * HD), Image.Resampling.LANCZOS)


def plank(w, h, seed, wobble=1.3):
    """Tábua cortada à faca: as beiradas não são retas."""
    r = np.random.default_rng(seed)
    c, p = [(1, 1), (w - 1, 1), (w - 1, h - 1), (1, h - 1)], []
    for (x0, y0), (x1, y1) in zip(c, c[1:] + c[:1]):
        n = max(2, int(math.hypot(x1 - x0, y1 - y0) / 18))
        p += [(x0 + (x1 - x0) * i / n + r.uniform(-1, 1) * wobble * .6, y0 + (y1 - y0) * i / n + r.uniform(-1, 1) * wobble * .6) for i in range(n)]
    return mask(w, h, lambda d, k: d.polygon([(x * k, y * k) for x, y in p], fill=255))


def words(w, h, *lines):
    """Letreiro: (texto, x, y, fonte, corpo)."""
    font = {"g": "GermaniaOne-Regular.ttf", "s": "Sancreek-Regular.ttf"}
    return mask(w, h, lambda d, k: [d.text((x * k, y * k), s, font=ImageFont.truetype(str(ROOT / "web/assets" / font[f]), int(z * k)), anchor="mm", fill=255) for s, x, y, f, z in lines])


def carve(shape, color=OAK, thick=1.7, cuts=(), seed=1, flat=False):
    """Madeira talhada. cuts: (recorte, profundidade, cor da tinta ou None); profundidade negativa salta. flat: veio deitado."""
    a = np.asarray(shape) / 255.
    h, w = a.shape
    g = vein(w, h, seed, 220).T if flat else vein(h, w, seed, 220)
    r = thick * HD
    hgt = blur(np.pad(a, 40), r)[40:-40, 40:-40] * r * 2.6 + g * 2.2
    c = np.array(color, float) * (.52 + .78 * g)[..., None]
    for m, depth, tint in cuts:
        m = np.asarray(m) / 255.
        hgt = hgt - blur(m, 2) * depth * 1.6
        if tint is None:
            c = c * (1 - .45 * m[..., None])
        else:
            c = c * (1 - m[..., None]) + np.array(tint, float) * (.80 + .34 * g)[..., None] * m[..., None]
    c = c * shine(hgt, .9) * np.array([1, .95, .9])
    return Image.fromarray(np.dstack([c.clip(0, 255), a * 255]).astype(np.uint8), "RGBA")


def ring(s, r, w):
    return mask(s, s, lambda d, k: d.ellipse(((s / 2 - r) * k, (s / 2 - r) * k, (s / 2 + r) * k, (s / 2 + r) * k), outline=255, width=int(w * k)))


def disc(s, r):
    return mask(s, s, lambda d, k: d.ellipse(((s / 2 - r) * k, (s / 2 - r) * k, (s / 2 + r) * k, (s / 2 + r) * k), fill=255))


def lintel():
    """Verga com losangos de ouro; 48 pontos que se emendam, porque a tira vai e volta espelhada."""
    w, h, cut = 60, 31, 6 * HD                                  # cut: a beirada da tábua, que escurece, fica de fora
    edge = mask(w, h, lambda d, k: d.polygon([(0, 0), (w * k, 0)] + [((w - i * w / 12) * k, (29 + math.sin(i * 1.7) * .9) * k) for i in range(13)], fill=255))
    gems = mask(w, h, lambda d, k: [d.polygon([((x - 4) * k, 14.5 * k), (x * k, 10.5 * k), ((x + 4) * k, 14.5 * k), (x * k, 18.5 * k)], fill=255) for x in (12, 24, 36, 48)])
    lines = mask(w, h, lambda d, k: [d.rectangle((0, y * k, w * k, (y + .9) * k), fill=255) for y in (4, 24)])
    a = np.asarray(carve(edge, (140, 76, 40), 1.6, [(lines, 3, None), (gems, 4, GOLD)], 17, True))
    return Image.fromarray(np.hstack([a[:, cut:-cut], a[:, cut:-cut][:, ::-1]]))


def curtain():
    """Pano da cortina: duas pregas que se emendam. O jogo estica na altura e aperta na largura."""
    w, h = 40 * HD, 8 * HD
    x = np.arange(w) / w * 2 * np.pi
    v = .58 + .30 * np.cos(x * 2) + .10 * np.cos(x * 4 + .6) + .06 * np.cos(x * 6 + 2)
    c = np.array([176, 22, 16])[None] * v[:, None] + np.array([255, 120, 70])[None] * (v[:, None] - .78).clip(0) * .5
    return Image.fromarray(np.dstack([np.repeat(c[None], h, 0), np.full((h, w), 255)]).clip(0, 255).astype(np.uint8), "RGBA")


def hem():
    """Barra dourada do pano, com as mesmas pregas."""
    w, h = 40 * HD, 12 * HD
    x, y = np.arange(w) / w * 2 * np.pi, np.arange(h)[:, None] / h
    v = (.84 + .20 * np.cos(x * 2) + .08 * np.cos(x * 4 + .6))[None] * (.92 + .16 * np.sin(y * 9).clip(-.6, 1)) * (.9 + .1 * np.cos(np.arange(w)[None] * .8))
    return Image.fromarray(np.dstack([np.array([244, 166, 44]) * v[..., None], np.full((h, w), 255)]).clip(0, 255).astype(np.uint8), "RGBA")


def wheel():
    """Medalhão do multiplicador, com dez furos: os cravos acesos entram por cima."""
    s = 60
    edge = mask(s, s, lambda d, k: d.polygon([((s / 2 + math.cos(i * math.pi / 20) * s * (.49 if i % 2 else .465)) * k, (s / 2 + math.sin(i * math.pi / 20) * s * (.49 if i % 2 else .465)) * k) for i in range(40)], fill=255))
    holes = mask(s, s, lambda d, k: [d.ellipse(((x - 2.9) * k, (y - 2.9) * k, (x + 2.9) * k, (y + 2.9) * k), fill=255) for x, y in studs(s)])
    return carve(edge, (160, 88, 44), 2, [(disc(s, 16.5), 5, (92, 28, 18)), (holes, 4, (58, 30, 20))], 4)


def studs(s=60):
    return [(s / 2 + math.cos(-math.pi / 2 + i * math.pi / 5) * s * .37, s / 2 + math.sin(-math.pi / 2 + i * math.pi / 5) * s * .37) for i in range(10)]


def stud():
    n = 8 * HD
    y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]
    r, hot = np.hypot(x, y), np.exp(-((x + .15) ** 2 + (y + .2) ** 2) * 9)[..., None]
    c = np.array([255, 178, 70]) * (1.1 - .45 * r[..., None]) * (1 - hot) + np.array([255, 250, 220]) * hot
    return Image.fromarray(np.dstack([c, (1 - ((r - .72) / .12).clip(0, 1)) * 255]).clip(0, 255).astype(np.uint8), "RGBA")


FLAME = {"": ((255, 232, 150), (255, 118, 24), (190, 34, 6)), "_SP": ((226, 250, 255), (70, 170, 255), (20, 60, 220))}      # do miolo para fora: fogueira e chama azul


def halo(style, colors):
    """Luz da fogueira em volta da flecha de arrastar: um fio aceso rente ao desenho e, por fora, fuligem, que separa a flecha do pino de qualquer cor. Uma vez e meia a caixa da flecha."""
    k, w, h = 2, 192, 96                                        # a flecha tem 128x64 aqui
    a = np.asarray(arrow(style).resize((128 * k, 64 * k), Image.Resampling.LANCZOS).getchannel("A")) / 255.
    a = np.pad((a > .8).astype(float), ((16 * k, 16 * k), (32 * k, 32 * k)))
    near, mid, far = [(blur(a, r * k) * g).clip(0, 1) for r, g in ((2.4, 3.2), (4.6, 4.0), (8, 3.0))]
    hot, warm, _ = [np.array(c, float) for c in colors]
    fire = (near ** 1.5)[..., None]
    c = (warm * (1 - fire) + hot * fire) * mid[..., None] + np.array([12, 5, 8]) * (1 - mid[..., None])
    im = np.dstack([c, np.maximum(mid, far * .75) * 255]).clip(0, 255).astype(np.uint8)
    return Image.fromarray(im, "RGBA").resize((w, h), Image.Resampling.LANCZOS)


def ember(colors, n=64, core=.10):
    """Clarão de brasa: o miolo claro, a cor da chama e o vermelho que some."""
    y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]
    r = np.hypot(x, y)[..., None].clip(0, 1)
    hot, warm, deep = [np.array(c, float) for c in colors]
    k, q = np.exp(-(r / core) ** 2), r ** .7
    c = (warm * (1 - q) + deep * q) * (1 - k) + hot * k
    return Image.fromarray(np.dstack([c, ((1 - r) ** 1.4 * 255)]).clip(0, 255).astype(np.uint8), "RGBA")


def puff(n=48):
    y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]
    a = (1 - np.hypot(x, y)).clip(0, 1) * (.75 + .5 * blur(np.random.default_rng(3).uniform(0, 1, (n, n)), 5))
    return Image.fromarray(np.dstack([np.full((n, n, 3), (150, 138, 132)), a * 255]).clip(0, 255).astype(np.uint8), "RGBA")


def pieces():
    out = {"LINTEL": lintel(), "CURTAIN": curtain(), "HEM": hem(), "WHEEL": wheel(), "STUD": stud()}
    for n, c in FLAME.items():
        out |= {f"HALO_R{n}": halo("cangaco", c), f"HALO_U{n}": halo("indigena", c), f"EMBER{n}": ember(c), f"FAISCA{n}": ember(c, 24, .5)}
    out["PUFF"] = puff()
    w, h = 76, 28                                               # moldura da barra: as pontas ficam, o meio estica
    hole = mask(w, h, lambda d, k: d.rounded_rectangle((5 * k, 2.6 * k, (w - 5) * k, 22 * k), 2.4 * k, fill=255))
    slot = mask(w, h, lambda d, k: d.rectangle((5 * k, 23.6 * k, (w - 5) * k, 25.6 * k), fill=255))
    out["FRAME"] = carve(mask(w, h, lambda d, k: d.rounded_rectangle((k, 0, (w - 1) * k, (h - 1) * k), 4 * k, fill=255)), (104, 54, 30), 1.4, [(hole, 4, DARK), (slot, 3, (62, 32, 20))], 6, True)
    w, h = 76, 22
    gild = mask(w, h, lambda d, k: d.rounded_rectangle((3.4 * k, 3 * k, (w - 3.4) * k, (h - 3) * k), 2 * k, outline=255, width=int(1.1 * k)))
    out["SCORE"] = carve(plank(w, h, 3), (104, 54, 30), 1.6, [(gild, 3, GOLD)], 5, True)
    w, h = 58, 28
    out["ROW"] = carve(plank(w, h, 8), (140, 78, 42), 1.6, [(words(w, h, ("SEGUIDAS", w / 2, 21.6, "g", 9)), 3, CREAM)], 8, True)
    w, h = 54, 20
    out["DALE"] = carve(plank(w, h, 3), (28, 52, 104), 1.4, [(words(w, h, ("DALE!", w / 2, 10.4, "g", 15)), -3, (200, 240, 255))], 5, True)
    w, h = 112, 52
    out["MATE"] = carve(plank(w, h, 12), (124, 68, 38), 1.7, [(mask(w, h, lambda d, k: d.rounded_rectangle((4 * k, 4 * k, (w - 4) * k, (h - 4) * k), 3 * k, outline=255, width=int(.9 * k))), 3, None)], 9, True)
    s = 38
    bars = mask(s, s, lambda d, k: [d.rounded_rectangle((s * a * k, s * .30 * k, s * (a + .12) * k, s * .70 * k), k, fill=255) for a in (.32, .56)])
    out["PAUSE"] = carve(disc(s, 18), (170, 96, 50), 1.8, [(ring(s, 15.6, 1.1), 3, None), (bars, -3, CREAM)], 9)
    s = 28
    for n, c in (("DISC", (120, 66, 36)), ("DISC_ON", (158, 58, 34))):
        out[n] = carve(disc(s, 13), c, 1.3, [(ring(s, 11.4, 1.2), 3, None)], 20)
    s = 44
    out["SLOT"] = carve(plank(s, s, 6), (112, 60, 34), 1.7, [(mask(s, s, lambda d, k: d.rounded_rectangle((5 * k, 5 * k, (s - 5) * k, (s - 5) * k), 3 * k, fill=255)), 5, DARK)], 14)
    return out


def ground():
    """Calçamento de pedra em perspectiva, cada pedra de um tamanho, com a luz da tolda caindo no meio."""
    w, h = 1300, 190
    y, x = np.mgrid[0:h, 0:w].astype(float)
    z = 260 / (y + 34)                                          # distância de cada linha do chão
    gx, gy = (x - w / 2) * z / 46, z * 7.2
    rd = np.random.default_rng(5)
    jit, tone = rd.uniform(.02, .98, (256, 256, 2)), rd.uniform(0, 1, (256, 256))
    near, second, who = np.full((h, w), 9.), np.full((h, w), 9.), np.zeros((h, w))
    ix, iy = np.floor(gx).astype(int), np.floor(gy).astype(int)
    for i in (-2, -1, 0, 1, 2):
        for j in (-2, -1, 0, 1, 2):
            a, b = ix + i, iy + j
            p = jit[a % 256, b % 256]
            d = np.hypot(a + p[..., 0] - gx, b + p[..., 1] - gy)
            closer = d < near
            second = np.where(closer, near, np.minimum(second, d))
            who, near = np.where(closer, tone[a % 256, b % 256], who), np.where(closer, d, near)
    top = ((second - near) / .30).clip(0, 1)                    # 0 na junta de barro, 1 no alto da pedra
    top = top * top * (3 - 2 * top)
    far = (y / 60).clip(.25, 1)
    light = .62 + .38 * top + (np.roll(top, 2, 0) - np.roll(top, -1, 0)) * -.55 * far      # a luz vem do fundo: clareia a beirada de lá
    pool = np.exp(-((x - w / 2) / 330) ** 2 - (y / 120) ** 2)[..., None]
    c = (np.array([26, 21, 32]) * (1 - pool) + np.array([148, 78, 40]) * pool) * ((.55 + .75 * who) * (.35 + .65 * top) * light)[..., None]
    c *= (1 - .55 * (y / h))[..., None] * (1 + .10 * blur(rd.normal(0, 1, (h, w)), 1.2) * 3)[..., None]
    edge = ((h - y) / 8).clip(0, 1)
    return Image.fromarray(np.dstack([c, edge * 255]).clip(0, 255).astype(np.uint8), "RGBA")


def main(out):
    raw = json.loads((ROOT / "assets/raw/hud3d.json").read_text())
    sheet3d = Image.open(ROOT / "assets/raw/hud3d.webp").convert("RGBA")
    art = pieces() | {"GROUND": ground()}
    art |= {n: sheet3d.crop((x, y, x + w, y + h)) for n, (x, y, w, h) in raw["pos"].items()}
    tx, ty = raw["at"].pop("T_TENT")                            # a tolda sai menor e com a luz da noite; o vão da cortina vai em frações dela
    im = art["T_TENT"]
    raw["marks"]["T"] = {k: [round((a - tx) / im.width, 4), round((b - ty) / im.height, 4)] for k, (a, b) in raw["marks"]["T"].items()} | {"tall": round(im.height / im.width, 4)}
    im = im.resize((round(im.width * .72), round(im.height * .72)), Image.Resampling.LANCZOS)
    a = np.asarray(im).astype(float) * [.80, .72, .70, 1]
    art["T_TENT"] = Image.fromarray(a.astype(np.uint8), "RGBA")
    for n in [n for n in art if n.startswith(("T_HOUSE", "T_CROWD"))]:      # o casario some na noite, menos perto da tolda; a plateia escurece para baixo
        raw["at"].pop(n)
        a = np.asarray(art[n]).astype(float)
        if n.startswith("T_HOUSE"):
            hot = ((a[..., 0] - 205) / 40).clip(0, 1)[..., None]           # a janela acesa não perde a luz
            a[..., :3] *= np.array([.62, .60, .72]) * (1 - hot) + hot
        else:
            a[..., :3] *= (1.12 - .66 * np.linspace(0, 1, a.shape[0]) ** 1.3)[:, None, None]
        art[n] = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")
    a = np.array(art["Z_LIT"]).astype(float)                      # o clarão azulado é só o contorno: o miolo deixa ver a cachaça
    core = (blur((a[..., 3] > 20).astype(float), 7) - .62).clip(0, .3) / .3
    a[..., 3] *= 1 - .92 * core
    art["Z_LIT"] = Image.fromarray(a.astype(np.uint8), "RGBA")
    pos, x, y, row, pad = {}, 0, 0, 0, 3
    sheet = np.zeros((4096, W, 4), np.uint8)
    for n, im in sorted(art.items(), key=lambda r: -r[1].height):
        a = np.pad(np.asarray(im), ((pad, pad), (pad, pad), (0, 0)), "edge")      # borda repetida: o filtro não puxa o vizinho
        h, w = a.shape[:2]
        if x + w > W:
            x, y, row = 0, y + row, 0
        sheet[y:y + h, x:x + w] = a
        pos[n] = [x + pad, y + pad, im.width, im.height]
        x, row = x + w, max(row, h)
    full = Image.fromarray(sheet[:y + row + (y + row) % 2])
    full.save(out / "hud.webp", quality=86, alpha_quality=88, method=6)
    (out / "hud.json").write_text(json.dumps({"k": HD, "s": 1, "pos": pos, "at": raw["at"], "marks": raw["marks"]}, separators=(",", ":")) + "\n")
    print(f"  HUD: {len(pos)} desenhos, {full.width}x{full.height}, {(out / 'hud.webp').stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
