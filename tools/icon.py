#!/usr/bin/env python3
"""Ícone do aplicativo e do site: a turma da foto, numa moldura de corda. Feito à mão: python3 tools/icon.py

Lê assets/raw/turma.png (tools/troupe.py) e escreve assets/raw/icone.png e web/assets/icone.png.
"""
import numpy as np
from PIL import Image, ImageEnhance

from common import ROOT

N = 512
photo = Image.open(ROOT / "assets/raw/turma.png").convert("RGB").crop((72, 178, 552, 658)).resize((N, N), Image.Resampling.LANCZOS)
photo = ImageEnhance.Contrast(ImageEnhance.Color(ImageEnhance.Brightness(photo).enhance(1.12)).enhance(1.12)).enhance(1.06)
y, x = np.mgrid[-1:1:N * 1j, -1:1:N * 1j]
a = np.asarray(photo).astype(float)
r = np.maximum(abs(x), abs(y))
a *= (1 - .55 * ((np.hypot(x, y) - .75).clip(0, 1) / .6))[..., None]
a += np.exp(-((y - 1.05) / .32) ** 2 - (x / .8) ** 2)[..., None] * np.array([120, 52, 8])      # clarão da fogueira, de baixo
corner = lambda k: np.hypot((abs(x) - (k - .24)).clip(0), (abs(y) - (k - .24)).clip(0)) - .24   # distância até um quadrado arredondado
d = corner(.945)
rope = np.sqrt((1 - (d / .05) ** 2).clip(0))
turn = np.sin(np.where(abs(x) > abs(y), y, x) * 46 + d * 34) * .5 + .5
gold = np.array([244, 176, 76]) * (.30 + .75 * rope * (.45 + .55 * turn))[..., None]
a = np.where((abs(d) < .05)[..., None], gold, np.where((d > 0)[..., None], np.array([46, 20, 16]), a))
a *= (1 - .6 * np.exp(-((d + .075) / .03) ** 2) * (d < -.05))[..., None]
im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
im.save(ROOT / "assets/raw/icone.png", optimize=True)
im.resize((128, 128), Image.Resampling.LANCZOS).quantize(128).save(ROOT / "web/assets/icone.png", optimize=True)
