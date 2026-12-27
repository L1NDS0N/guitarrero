#!/usr/bin/env python3
"""Desenhos da tela Opções: um pedaço da tela de verdade para cada ajuste em que ele ajuda, um embaixo do outro, em web/assets/opcoes.webp. À mão, quando a tela do jogo mudar:
    JAVA_TOOL_OPTIONS=-Dfoto=4 tests/android_test.sh && python3 tools/opcoes_art.py
A ordem é a de PICTURES, em web/js/options.js e OptionsScreen.java; as fotos são as de build/shots/android."""
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
W, H = 476, 168
CUT = {  # chave: foto e o canto e a largura do recorte, na medida do jogo (360 de alto)
    "split": ("4-trilhas", 0, 78, 800),
    "pulls": ("arrastar", 0, 175, 370),
    "rever": ("intro-ola", 230, 60, 400),
    "bar": ("gruta", 150, 0, 115),
    "lyrics": ("letra", 270, 22, 340),
    "chords": ("gruta", 164, 25, 122),
    "tint": ("lua-800-cheia", 250, 215, 260),
    "strings": ("gruta", 270, 190, 240),
    "calm": ("entrada-cortina", 0, 60, 800),
    "buzz": ("gestos-ondula-800", 270, 235, 240),
    "hum": ("4-trilhas", 285, 70, 230),
    "silent": ("sem-ouvir", 110, 130, 330),
    "wide": ("4-trilhas", 100, 30, 600),
    "pads": ("controle-800", 220, 220, 360),
    "shake": ("gestos-sacode-800", 618, 131, 130),
}


def main(shots):
    order = re.findall(r"'(\w+)'", re.search(r"PICTURES = \[(.*?)\]", (ROOT / "web/js/options.js").read_text()).group(1))
    assert set(order) == set(CUT), set(order) ^ set(CUT)
    sheet = Image.new("RGB", (W, H * len(order)))
    for i, k in enumerate(order):
        name, x, y, w = CUT[k]
        shot = Image.open(shots / f"{name}.png").convert("RGB")
        s = shot.height / 360
        sheet.paste(shot.crop((round(x * s), round(y * s), round((x + w) * s), round((y + w * H / W) * s))).resize((W, H), Image.Resampling.LANCZOS), (0, i * H))
    out = ROOT / "web/assets/opcoes.webp"
    sheet.save(out, quality=78, method=6)
    print(f"{out.relative_to(ROOT)}: {len(order)} desenhos, {out.stat().st_size} bytes")


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "build/shots/android")
