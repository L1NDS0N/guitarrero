#!/usr/bin/env python3
"""As letras dos estilos Cartaz, Prancha e VHS da Oficina (#208) -> shared/oficina/letras_gen.h. À mão: python3 tools/oficina_letras.py; depois, tools/build_oficina.sh.
Só entram as letras usadas em shared/oficina.json (`grita`, o que o cartaz diz, e `latim`, o nome na prancha). Cada uma vai como distância até o contorno, em ALTO linhas: sai nítida em qualquer tamanho.
Letras: Noto Sans, Noto Serif e Noto Sans Mono, do Google, licença SIL OFL 1.1."""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
D = "/usr/share/fonts/truetype/noto/"
ALTO, FINO, BEIRA = 26, 8, 3                                # linhas por letra; quantas vezes maior se mede; distância guardada, em linhas
B = json.loads((ROOT / "shared/oficina.json").read_text(encoding="utf-8"))["bichos"]
SETS = [(D + "NotoSans-ExtraCondensedBlack.ttf", "".join(b["grita"] for b in B)), (D + "NotoSerif-CondensedItalic.ttf", " ".join(b["latim"] for b in B)), (D + "NotoSansMono-Bold.ttf", "PLAY SP 0:13:06")]


def far(m):
    """De cada ponto de m, a distância até o ponto mais perto fora dela, até um pouco além de BEIRA."""
    n = (BEIRA + 1) * FINO
    out, p = np.full(m.shape, float(n)), np.pad(m, n, mode="edge")
    for y in range(-n, n + 1):
        for x in range(-n, n + 1):
            d = np.hypot(x, y)
            if d < n: out = np.where(p[n + y:n + y + m.shape[0], n + x:n + x + m.shape[1]], out, np.minimum(out, d))
    return out


def glyph(font, ch):
    """(avanço em linhas, folha de distâncias), com BEIRA de folga de cada lado."""
    step = font.getlength(ch) / FINO
    w = int(np.ceil(step)) + 2 * BEIRA
    im = Image.new("L", (w * FINO, ALTO * FINO))
    ImageDraw.Draw(im).text((BEIRA * FINO, 20 * FINO), ch, font=font, fill=255, anchor="ls")
    m = np.asarray(im) > 127
    d = (far(m) - far(~m)) / FINO if m.any() else np.full(m.shape, -9.0)
    d = d.reshape(ALTO, FINO, w, FINO).mean((1, 3))
    return step, np.clip(128 + d * 127 / BEIRA, 0, 255).round().astype(int)


ink, table = [], []
for f, (path, text) in enumerate(SETS):
    font = ImageFont.truetype(path, 19 * FINO)              # maiúscula de uns 14, e lugar para o til e a cedilha
    for ch in sorted(set(text) - {"\n"}):
        step, g = glyph(font, ch)
        table.append((f, ord(ch), g.shape[1], len(ink), step))
        ink += g.flatten().tolist()
rows = [",".join(map(str, ink[i:i + 60])) for i in range(0, len(ink), 60)]
(ROOT / "shared/oficina/letras_gen.h").write_text(
    "// Feito por tools/oficina_letras.py: não edite. Letras Noto (SIL OFL 1.1).\n"
    f"enum {{ ALTO = {ALTO}, BEIRA = {BEIRA}, TIPOS = {len(table)} }};\n"
    "static const struct { int font, code, w, at; float step; } TIPO[TIPOS] = {" + ", ".join(f"{{{f}, {c}, {w}, {a}, {s:.3f}f}}" for f, c, w, a, s in table) + "};\n"
    "static const u8 TINTA[] = {\n" + ",\n".join(rows) + "};\n", encoding="utf-8")
print(len(table), "letras,", len(ink), "bytes")
