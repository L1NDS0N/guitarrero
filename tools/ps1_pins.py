"""Os botões que o PS1 vende na Barraca do Seu Zé (#210): estilo e bichos da Oficina no pino de ps1_board.py, um jogo inteiro por vez, porque lá não dá para pintar na hora.

À mão: python3 tools/ps1_pins.py [folha.png]  grava assets/raw/ps1_pins.webp e .json; quem reduz e põe no lugar dos pinos da casa é ps1_hud.py.
Bicho escolhido pelo que se lê em 47x23. Nome e preço de cada jogo estão em menu.c, na mesma ordem.
"""
import json
import subprocess
import sys
import tempfile
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image

import pins
from common import ROOT
from ps1_board import BOX

SETS = [("xilo", ["guaiamum", "zebu", "boi", "cigarra", "coruja", "pirilampo"]),
        ("metal", ["urubu", "morcego", "zebu", "guaiamum", "besouro", "pirilampo"]),
        ("neon", ["cururu", "tatu", "boi", "morcego", "coruja", "chibarro"])]
FACE, RAY = (157, 147), .74                       # o miolo visto de cima, de pintor.js; o raio que ele ocupa na cúpula


@lru_cache
def body(i):
    return np.asarray(pins.shade(lambda c: None, pins.LANES[i] if i < 6 else pins.SPECTRAL, 0 if i < 6 else .2, 2)).astype(float)


def pin(face, i):
    """O miolo deitado na cúpula do pino, na vista da esteira: a mesma conta de engrave, em ps1_board.py."""
    y, x = np.mgrid[0:256, 0:256]
    u, v = (x + .5 - 128) / pins.UNIT, (138 - y - .5) / pins.UNIT
    w = (v - .4 * .694) / .72
    for _ in range(12):
        w = (v - (.26 + .19 * np.sqrt((1 - (np.hypot(u, w) / .8) ** 2).clip(0))) * .694) / .72
    at = lambda q, n: ((q / RAY + 1) / 2 * (n - 1)).round().clip(0, n - 1).astype(int)
    f = face[at(-w, FACE[1]), at(u, FACE[0])]
    k = ((RAY - np.hypot(u, w)) / .03).clip(0, 1)[..., None] * f[..., 3:] / 255
    a = body(i).copy()
    a[..., :3] = a[..., :3] * (1 - k) + f[..., :3] * k
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA").crop(BOX).resize((128, 96), Image.Resampling.BOX)


def wave(shape):
    """Onda do acerto: o anel com o bicho dentro, só a luz; a cor vem do jogo."""
    y, x = np.mgrid[-1:1:96j, -1:1:192j]
    big = Image.new("L", (192, 96))
    s = shape.copy()
    k = min(120 / s.width, 66 / s.height)
    s = s.resize((round(s.width * k * 1.15), round(s.height * k)), Image.Resampling.BOX)
    big.paste(s, ((192 - s.width) // 2, (96 - s.height) // 2))
    v = np.exp(-((np.hypot(x, y) - .90) / .055) ** 2) + .55 * np.asarray(big) / 255
    v = (v * 255).clip(0, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([v, v, v, np.full_like(v, 255)]), "RGBA")


if __name__ == "__main__":
    beasts = {b["id"]: b for b in json.loads((ROOT / "shared/oficina.json").read_text(encoding="utf-8"))["bichos"]}
    art = []
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["node", ROOT / "tools/ps1_pins.mjs", json.dumps(SETS), tmp], check=True)
        for k, (style, list_) in enumerate(SETS):
            for i, b in enumerate(list_):
                for n in ("GEM", "GEM_SP"):
                    face = np.frombuffer((Path(tmp) / f"{style}_{n}{i}.rgba").read_bytes(), np.uint8).reshape(FACE[1], FACE[0], 4).astype(float)
                    art.append((f"{k}.{n}{i}", pin(face, i if n == "GEM" else 6)))
                art.append((f"{k}.WAVE{i}", wave(Image.frombytes("L", (beasts[b]["w"], beasts[b]["h"]), (Path(tmp) / f"{b}.gray").read_bytes()))))
    sheet, pos, x, y = Image.new("RGBA", (128 * 12 + 192 * 6 >> 1, 96 * 2 * len(SETS))), {}, 0, 0
    for n, im in art:
        if x + im.width > sheet.width:
            x, y = 0, y + 96
        pos[n], x = [x, y, im.width, im.height], x + im.width
        sheet.paste(im, tuple(pos[n][:2]))
    sheet = sheet.crop((0, 0, sheet.width, y + 96))
    sheet.save(ROOT / "assets/raw/ps1_pins.webp", quality=92, alpha_quality=95, method=6)
    (ROOT / "assets/raw/ps1_pins.json").write_text(json.dumps(pos, separators=(",", ":")) + "\n")
    if len(sys.argv) > 1:
        back = Image.new("RGBA", sheet.size, (60, 36, 24, 255))
        back.alpha_composite(sheet)
        back.save(sys.argv[1])
