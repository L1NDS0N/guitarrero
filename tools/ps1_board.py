"""Pinos, alvos, tábua e onda do acerto da esteira do PS1: o relevo de pins.py visto do alto, com a gravura de cada cor refeita em traço cheio, para se ler em 47x23.

À mão, pouco mais de um minuto: python3 tools/ps1_board.py  grava assets/raw/ps1_board.webp e .json; quem reduz e põe na VRAM é ps1_hud.py.
"""
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

import pins
from common import ROOT
from motifs import circle, mask, move
from sculpt import blur

BOX = (0, 48, 256, 240)                           # o pino com a sombra, dentro do desenho de 256x256
GOLD, SOOT = np.array([255, 236, 178.]), np.array([104, 42, 6.])      # ouro claro; no amarelo, onde ele some, tinta queimada


# ------------------------------------------------------------------ figuras, uma por cor
def mandacaru(c):
    c.line([(-.50, .34), (-.50, -.06), (0, -.06)], .24)
    c.line([(.50, .52), (.50, .12), (0, .12)], .24)
    c.line([(0, .72), (0, -.72)], .34)
    c.line([(-.42, -.80), (.42, -.80)], .16)


def sol(c):
    c.spin(8, lambda tr, i: c.fill(tr([(.52, -.19), (.52, .19), (1.02, 0)])))
    c.dot(0, 0, .42)


def estrela(c):
    c.spin(8, lambda tr, i: c.fill(tr([(0, -.24), (0, .24), (.62 if i % 2 else 1.04, 0)])))


def asabranca(c):
    c.fill([(-1.0, .04), (-.52, .22), (-.16, .20), (.50, -.16), (.98, -.62), (.54, -.50), (.10, -.30), (-.40, -.16)])
    c.fill([(-.26, .10), (-.34, .52), (.10, 1.0), (.62, .62), (.36, -.06)])
    c.fill([(-.28, -.12), (-.40, -.52), (-.18, -.92), (.22, -.62), (.20, -.20)])


def sanfona(c):
    for s in (-1, 1): c.fill([(s * .56, .62), (s * .94, .50), (s * .94, -.50), (s * .56, -.62)])
    for x in (-.33, 0, .33): c.line([(x, .50), (x, -.50)], .15)


def boi(c):
    for s in (-1, 1): c.line([(s * .16, .22), (s * .60, .30), (s * .82, .54), (s * .78, .84)], .22)
    c.fill([(-.40, .36), (.40, .36), (.34, -.20), (.20, -.84), (-.20, -.84), (-.34, -.20)])


# ------------------------------------------------------------------ padrões do Fogo Assombrado
def flor(c): c.spin(6, lambda tr, i: c.fill(tr(move(circle(0, 0, .25), .62, 0)))); c.dot(0, 0, .24)
def lis(c): c.spin(4, lambda tr, i: c.fill(tr([(.12, 0), (.46, .30), (1.0, 0), (.46, -.30)]))); c.dot(0, 0, .16)
def losango(c): c.fill([(0, .98), (.98, 0), (0, -.98), (-.98, 0)]); c.fill([(0, .66), (.66, 0), (0, -.66), (-.66, 0)], 0); c.fill([(0, .38), (.38, 0), (0, -.38), (-.38, 0)])
def cata(c): c.spin(4, lambda tr, i: c.fill(tr([(0, 0), (.44, .52), (1.0, .06)])))
def palha(c): c.dot(0, 0, .96); c.dot(0, 0, .70, 0); c.dot(0, 0, .42)
def renda(c): c.spin(8, lambda tr, i: c.dot(*tr([(.76, 0)])[0], .19)); c.dot(0, 0, .40); c.dot(0, 0, .16, 0)


FIGURES = [mandacaru, sol, estrela, asabranca, sanfona, boi]
PATTERNS = [flor, lis, losango, cata, palha, renda]


def engrave(im, fig, color):
    """Figura deitada na cúpula do pino, na mesma vista: ouro claro com contorno escuro do próprio esmalte; no pino amarelo, tinta queimada."""
    sin, cos = .72, .694
    y, x = np.mgrid[0:256, 0:256]
    u, v = (x + .5 - 128) / pins.UNIT, (138 - y - .5) / pins.UNIT
    w = (v - .4 * cos) / sin
    for _ in range(12):                           # a altura da cúpula depende do ponto, e o ponto da altura
        w = (v - (.26 + .19 * np.sqrt((1 - (np.hypot(u, w) / .8) ** 2).clip(0))) * cos) / sin
    m = mask(fig)
    k = len(m) - 1
    i, j = ((1 - w / .60) / 2 * k).round().astype(int), ((u / .60 + 1) / 2 * k).round().astype(int)
    ok = (i >= 0) & (i <= k) & (j >= 0) & (j <= k)
    e = np.where(ok, m[i.clip(0, k), j.clip(0, k)], 0)
    ink = (blur(e, 3) * 2.2).clip(0, .78)[..., None]
    e, tint = blur(e, .8)[..., None], SOOT if min(color[:2]) > 150 > color[2] else GOLD
    a = np.asarray(im).astype(float)
    if tint is GOLD: a[..., :3] = a[..., :3] * (1 - ink) + np.array(color) * .30 * ink
    a[..., :3] = a[..., :3] * (1 - e) + tint * (.86 + .14 * (v[..., None] * 1.6).clip(-1, 1)) * e
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def wave(fig):
    """Onda do acerto: o anel com a gravura dentro, só a luz; a cor vem do jogo."""
    y, x = np.mgrid[-1:1:96j, -1:1:192j]
    r = np.hypot(x, y)
    m = np.asarray(Image.fromarray((mask(fig) * 255).astype(np.uint8)).resize((192, 96), Image.Resampling.BOX)) / 255
    at = lambda q, n: ((q / .66 + 1) / 2 * (n - 1)).round().clip(0, n - 1).astype(int)
    seal = m[at(y, 96), at(x, 192)] * (np.maximum(abs(x), abs(y)) < .66)
    v = np.exp(-((r - .90) / .055) ** 2) + .55 * seal
    v = (v * 255).clip(0, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([v, v, v, np.full_like(v, 255)]), "RGBA")


def make(job):
    name, kind, color, glow, fig = job
    im = pins.shade((lambda c: None) if fig else kind, color, glow, 2)
    return name, (engrave(im, fig, color) if fig else im).crop(BOX).resize((128, 96), Image.Resampling.BOX)


def deck():
    """A tábua, com o ladrilho que cabe em quatro fileiras da esteira, e um pedaço do trilho com dois losangos."""
    im = pins.deck()
    return [("DECK", im.crop((0, 0, 896, 512)).resize((448, 256), Image.Resampling.BOX)), ("RAIL", im.crop((896, 0, 1024, 128)).resize((64, 64), Image.Resampling.BOX))]


def jobs():
    L, S = pins.LANES, pins.SPECTRAL
    j = [(f"GEM{i}", None, c, 0, f) for i, (c, f) in enumerate(zip(L, FIGURES))] + [(f"GEM_SP{i}", None, S, .2, f) for i, f in enumerate(PATTERNS)]
    for n, k, gl in (("HOPO", "hopo", .5), ("STARGEM", "star", 0), ("TARGET", "target", 0), ("TARGET_ON", "target_on", .7)):
        j += [(f"{n}{i}", k, c, gl, None) for i, c in enumerate(L)]
    return j + [("HOPO_SP", "hopo", S, .8, None)]


if __name__ == "__main__":
    with ProcessPoolExecutor() as ex:
        art = list(ex.map(make, jobs()))
    sheet, pos, x, y = Image.new("RGBA", (896, 96 * 9 + 256)), {}, 0, 0
    for n, im in art + [(f"WAVE{i}", wave(f)) for i, f in enumerate(FIGURES)] + [(f"WAVE_SP{i}", wave(f)) for i, f in enumerate(PATTERNS)] + deck():
        if x + im.width > sheet.width:
            x, y = 0, y + 96
        pos[n], x = [x, y, im.width, im.height], x + im.width
        sheet.paste(im, tuple(pos[n][:2]))
    sheet = sheet.crop((0, 0, sheet.width, y + 256))
    sheet.save(ROOT / "assets/raw/ps1_board.webp", quality=92, alpha_quality=95, method=6)
    (ROOT / "assets/raw/ps1_board.json").write_text(json.dumps(pos, separators=(",", ":")) + "\n")
