#!/usr/bin/env python3
"""Pedais da pedaleira (#202), na web e no Android. python3 tools/pedais_art.py [folha.png] (à mão, uns dois minutos)

Escreve web/assets/pedais.webp, na ordem de "pedais" em shared/pedais.json: COLS por linha, WIDE x TALL cada um. O desenho sai de "look": o estilo (de estilos.py),
a figura (de bichos.py) e quantos botões de girar. Qualquer figura serve em qualquer estilo. A luz acesa e a apagada são do jogo, em cima do furo em (50, 12).
Os amplificadores (#206) saem do mesmo jeito para web/assets/amps.webp, um ao lado do outro, SIDE x SIDE cada um; o risco dos botões e a luz acesa são do jogo: python3 tools/pedais_art.py --amps [folha.png]
A ferragem sem pintura, para o que a pessoa monta no aparelho (web/assets/oficina/ferragem.webp): python3 tools/pedais_art.py --ferragem
Para ver combinações sem mexer no jogo: python3 tools/pedais_art.py --prova folha.png xilo:morcego neon:boi ..."""
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

import estilos as E
from common import ROOT
from vida_art import BONE, IRON, N, carve, line, shape

COLS, WIDE, TALL, SIDE = 6, 252, 432, 420
T = json.loads((ROOT / "shared/pedais.json").read_text())


def dark(light, mask):
    """A sombra da luz, em preto transparente: por cima da pintura dá o mesmo que multiplicar."""
    a = np.zeros(light.shape + (4,), np.uint8)
    a[..., 3] = ((1 - light).clip(0, 1) * np.asarray(mask)).astype(np.uint8)
    return Image.fromarray(a, "RGBA")


def caixa(art, knobs):
    """A pintura na caixa de metal, com os botões, a luz e o pedal de pisar."""
    W, H = E.W, E.H
    k = H / 95.                                              # a caixa tem 95 de altura, numa folha de 100
    round_ = Image.new("L", (W, H))
    ImageDraw.Draw(round_).rounded_rectangle((0, 0, W - 1, H - 1), 50, fill=255)
    lift = np.asarray(round_.filter(ImageFilter.GaussianBlur(9))).astype(np.float32) / 255
    light = E.lam(E.normal(np.sqrt(lift.clip(0, 1)) * .05, .9), (-.5, -.6, .7)) / .67
    if art is None: im = dark(.25 + .75 * light, round_)
    else:
        im = Image.fromarray((art.clip(0, 255).astype(np.uint8) * (.25 + .75 * light)[..., None]).clip(0, 255).astype(np.uint8)).convert("RGBA")
        im.putalpha(round_)
    at = lambda i: 50 + (i - (knobs - 1) / 2) * 16

    def turn(d, q, s):
        for i in range(knobs): d.ellipse(q(at(i) - 5.6, 19, at(i) + 5.6, 30.2), fill=(34, 30, 30))

    def mark(d, q, s):
        for i in range(knobs):
            a = math.radians((-60, 25, -110)[i])
            line(d, q, s, (at(i) + math.cos(a), 24.6 + math.sin(a), at(i) + 4.6 * math.cos(a), 24.6 + 4.6 * math.sin(a)), BONE, 1.3)

    def lamp(d, q, s):
        d.ellipse(q(46.6, 8.6, 53.4, 15.4), fill=(170, 166, 156))
        d.ellipse(q(47.8, 9.8, 52.2, 14.2), fill=(24, 14, 12))
    foot = lambda r, c: lambda d, q, s: d.ellipse(q(50 - r, 85.5 - r, 50 + r, 85.5 + r), fill=c)
    top = Image.new("RGBA", (N, N))
    for layer in (carve(turn, 0, 4, round_=3), shape(mark), shape(lamp), carve(foot(7.6, (150, 146, 140)), 0, 2, round_=2.4), carve(foot(4.8, (196, 192, 184)), 0, 2, round_=2.8)):
        top.alpha_composite(layer)
    x, y = round(50 * k - W / 2), round(2.5 * k)
    top = top.resize((round(100 * k),) * 2, Image.Resampling.BICUBIC).crop((x, y, x + W, y + H))
    shade = Image.new("RGBA", (W, H))
    shade.paste((0, 0, 0, 170), (10, 16), top.getchannel("A"))
    im.alpha_composite(Image.composite(shade.filter(ImageFilter.GaussianBlur(9)), Image.new("RGBA", (W, H)), round_))
    im.alpha_composite(top)
    out = Image.new("RGBA", (round(100 * k * WIDE / TALL), round(100 * k)))

    def plugs(d, q, s):
        for v in (22, 72):
            d.rounded_rectangle(q(20.5, v - 4, 25, v + 4), 1 * s, fill=IRON)
            d.rounded_rectangle(q(75, v - 4, 79.5, v + 4), 1 * s, fill=IRON)
    side = carve(plugs, .05, 5).resize((out.height,) * 2, Image.Resampling.BICUBIC)
    out.alpha_composite(side.crop(((side.width - out.width) // 2, 0, (side.width - out.width) // 2 + out.width, out.height)))
    if art is None: out.paste((0, 0, 0, 0), ((out.width - W) // 2, (out.height - H) // 2), round_)      # atrás da caixa não se vê
    out.alpha_composite(im, ((out.width - W) // 2, (out.height - H) // 2))
    return out.resize((WIDE, TALL), Image.Resampling.LANCZOS)


def tela(art, W, H, u, y, x, edge, lip, gold, cx, cy):
    """O bicho na tela do alto-falante e a textura em volta. -> as cores e quanto escurece cada ponto."""
    free = int(np.argmax((E.M > .1).any(1))) - 20            # até aqui, em cima, só há fundo: é o que cobre a caixa, indo e voltando
    rows = np.abs((np.arange(H) + free) % (2 * free) - free).clip(0, free - 1)
    ys, xs = np.nonzero(E.M > .5)
    S = min(.76, 55 * u / np.ptp(ys), 74 * u / np.ptp(xs))   # o tamanho em que o bicho cabe na tela
    small = lambda i: np.asarray(i.resize((round(W * S), round(E.H * S)), Image.Resampling.LANCZOS)).astype(np.float32)
    to_x, to_y = round(cx * u - (xs.min() + xs.max()) / 2 * S), round(cy * u - (ys.min() + ys.max()) / 2 * S)

    def place(a, mirror):                                    # o que falta dos lados é a pintura ao contrário
        row, col = np.arange(H) - to_y, np.arange(W) - to_x
        back = lambda v, n: np.where((v % (2 * n)) < n, v % (2 * n), 2 * n - 1 - v % (2 * n))
        out = a[back(row, a.shape[0])][:, back(col, a.shape[1])]
        return out if mirror else out * ((row >= 0) & (row < a.shape[0]))[:, None] * ((col >= 0) & (col < a.shape[1]))
    inside, M = place(small(Image.fromarray(art.astype(np.uint8))), True), place(small(Image.fromarray((E.M * 255).astype(np.uint8))), False) / 255
    d = np.hypot(x - cx, y - cy) / 27.5
    weave = .5 + .5 * np.where((np.floor(x * 2.2) + np.floor(y * 2.2)) % 2 > 0, 1, .35)
    cone = np.where(d < 1, .3 + .5 * np.abs((d * 3.5) % 1 - .5) * 2 * d, .9) * np.where((d >= 1) & (d < 1.05), 1.6, 1)
    cloth = (.62 * weave + .1) * cone * (.35 + .65 * np.clip(edge / 4, 0, 1))
    rim = np.asarray(Image.fromarray((M * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))).astype(np.float32) / 255
    if E.TUBE: k = np.maximum(cloth, np.clip((inside.max(2) - 105) / 60, 0, 1))        # o tubo aceso fica por cima da tela
    else: k = M + (1 - M) * cloth * (1 - .6 * rim)
    cover = art[rows] * np.where(y < 19, .4, 1)[..., None]   # o painel, escuro, para os botões aparecerem
    out_ = np.clip((np.maximum(to_x - np.arange(W), np.arange(W) - to_x - W * S) + 12) / 24, 0, 1)[None, :, None]
    inside = inside * (1 - out_) + art[rows] * out_          # dos lados, onde a pintura acaba, a textura da caixa
    cover = cover * (1 - lip[..., None]) + lip[..., None] * gold
    return np.where((edge > 0)[..., None], inside, cover), np.where(edge > 0, k, 1)


def caixote(art):
    """A pintura no amplificador: alça, painel com três botões e a luz, e a tela do alto-falante, com o bicho por cima dela."""
    W = E.W
    u = W / 92.                                              # o caixote tem 92 de largura, numa folha de 100
    H = round(86 * u)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32) / u
    x0, y0, x1, y1, cx, cy = 7., 22., 85., 80., 46., 51.
    edge = np.minimum(np.minimum(x - x0, x1 - x), np.minimum(y - y0, y1 - y))
    lip = np.clip(1 - np.abs(edge + 1.1) / 1.1, 0, 1)        # o friso da tela
    gold = np.array((206, 184, 140), np.float32) * (.55 + .45 * np.where(y - x * .7 < 20, 1, .4))[..., None]
    if art is not None: art, k = tela(art.clip(0, 255), W, H, u, y, x, edge, lip, gold, cx, cy)
    round_ = Image.new("L", (W, H))
    ImageDraw.Draw(round_).rounded_rectangle((0, 0, W - 1, H - 1), 46, fill=255)
    lift = np.asarray(round_.filter(ImageFilter.GaussianBlur(9))).astype(np.float32) / 255
    light = E.lam(E.normal(np.sqrt(lift.clip(0, 1)) * .05, .9), (-.5, -.6, .7)) / .67
    if art is None:                                          # o painel escuro, o friso e a sombra, sem a pintura
        im = dark((.25 + .75 * light) * np.where((y < 19) & (edge <= 0), .4, 1), round_)
        trim = Image.fromarray(np.dstack([gold * (.25 + .75 * light)[..., None], lip * 255]).clip(0, 255).astype(np.uint8), "RGBA")
        im.alpha_composite(trim)
    else:
        im = Image.fromarray((art * (k * (.25 + .75 * light))[..., None]).clip(0, 255).astype(np.uint8)).convert("RGBA")
        im.putalpha(round_)

    def turn(d, q, s):
        for v in (26, 44, 62): d.ellipse(q(v - 6, 14, v + 6, 26), fill=(196, 188, 170))

    def cap(d, q, s):
        for v in (26, 44, 62): d.ellipse(q(v - 4.2, 15.8, v + 4.2, 24.2), fill=(40, 34, 32))

    def lamp(d, q, s):
        d.ellipse(q(80.2, 16.2, 87.8, 23.8), fill=(170, 166, 156))
        d.ellipse(q(81.6, 17.6, 86.4, 22.4), fill=(24, 14, 12))

    def grip(d, q, s):
        d.arc(q(33, 2, 67, 24), 180, 360, fill=(52, 34, 26), width=round(4 * s))
        d.rounded_rectangle(q(31, 9, 38, 12.5), 1 * s, fill=IRON)
        d.rounded_rectangle(q(62, 9, 69, 12.5), 1 * s, fill=IRON)

    def feet(d, q, s):
        for v in (12, 80): d.rounded_rectangle(q(v, 95, v + 8, 99.4), 1 * s, fill=IRON)
    size = round(100 * u)
    big = lambda i: i.resize((size, size), Image.Resampling.BICUBIC)
    out = big(carve(grip, .05, 5))
    out.alpha_composite(big(carve(feet, .05, 6)))
    if art is None: out.paste((0, 0, 0, 0), (round(4 * u), round(11 * u)), round_)
    out.alpha_composite(im, (round(4 * u), round(11 * u)))
    for layer in (carve(turn, 0, 4, round_=3), carve(cap, 0, 2, round_=2.4), shape(lamp)): out.alpha_composite(big(layer))
    return out.resize((SIDE, SIDE), Image.Resampling.LANCZOS)


def ferragem():
    """Pedal com um, dois e três botões e o amplificador, sem pintura: o motor da Oficina pinta por baixo."""
    out = Image.new("RGBA", (3 * WIDE + SIDE, TALL))
    for i in range(3): out.paste(caixa(None, i + 1), (i * WIDE, 0))
    out.paste(caixote(None), (3 * WIDE, 0))
    return out


def feitos(job):
    """Uma figura em vários estilos: esculpe uma vez só."""
    figure, looks = job
    E.esculpe(figure)
    done = []
    for i, style, knobs in looks:
        E.TUBE = style == "neon"
        art = E.pinta(style)
        done.append((i, caixa(art, knobs) if knobs else caixote(art)))
    return done


def folha(looks, cols=COLS, wide=WIDE, tall=TALL):
    jobs = {}
    for i, (style, figure, knobs) in enumerate(looks): jobs.setdefault(figure, []).append((i, style, knobs))
    out = Image.new("RGBA", (cols * wide, -(-len(looks) // cols) * tall))
    with ProcessPoolExecutor(4) as pool:
        for done in pool.map(feitos, jobs.items()):
            for i, im in done: out.paste(im, (i % cols * wide, i // cols * tall))
    return out


if __name__ == "__main__":
    if sys.argv[1:2] == ["--ferragem"]:
        ferragem().save(ROOT / "web/assets/oficina/ferragem.webp", quality=88, method=6)
        sys.exit()
    proof = sys.argv[1:2] == ["--prova"]
    amps = sys.argv[1:2] == ["--amps"]
    if amps: sys.argv.pop(1)
    im = folha([(*a["look"], 0) for a in T["amps"]], len(T["amps"]), SIDE, SIDE) if amps else folha([(*v.split(":"), 2) for v in sys.argv[3:]] if proof else [p["look"] for p in T["pedais"]])
    if not proof: im.save(ROOT / f"web/assets/{'amps' if amps else 'pedais'}.webp", quality=84, method=6)
    if proof or len(sys.argv) > 1:
        bg = Image.new("RGBA", im.size, (58, 34, 22, 255))
        bg.alpha_composite(im)
        bg.convert("RGB").save(sys.argv[2 if proof else 1])
