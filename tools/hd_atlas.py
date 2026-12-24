"""Os desenhos do jogo em alta, para a web: o mesmo gerador do disco, 4 vezes maior e sem reduzir as cores.

Uso: hd_atlas.py build/gen saida/  (depois de generate_assets.py; escreve hd.webp, sd.webp, hd.json e turma.webp)
"""
import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

import animals  # antes de trocar g.finish: ele guarda o original
import generate_assets as g

K, PAD, W = 4, 4, 4096
small = g.finish
FIRE = {"": [(0, 0, 0), (120, 20, 0), (230, 80, 6), (255, 150, 26), (255, 214, 90), (255, 250, 210)],
        "_SP": [(0, 0, 0), (8, 20, 110), (16, 80, 220), (50, 160, 255), (140, 226, 255), (240, 255, 255)],
        "_RX": [(0, 0, 0), (50, 8, 96), (130, 30, 200), (200, 80, 255), (236, 170, 255), (255, 246, 255)],
        "_GR": [(0, 0, 0), (0, 44, 14), (8, 130, 30), (70, 220, 50), (190, 255, 130), (250, 255, 232)]}


def big(job):
    """Roda uma seção do gerador com tudo maior; devolve {nome: imagem}."""
    out = {}
    g.HD = K
    g.finish = lambda im, w, h: small(im, w * K, h * K)
    g.add = lambda n, im, **k: out.__setitem__(n, im.convert("RGBA"))
    getattr(g, job[0])(*job[1:])
    return out


def fire():
    """Fogo, brilho e fagulha: em alta e com a cor contínua, no lugar dos 16 tons do disco."""
    out = {}
    paint = lambda v, c: Image.fromarray(np.dstack([np.interp(v, np.linspace(0, 1, 6), [s[i] for s in FIRE[c]]) for i in range(3)]).astype(np.uint8)).convert("RGBA")
    for name, w, h, n, seed, kw, looks in (("BONFIRE", 64, 96, 6, 21, {}, ("", "_SP", "_GR")), ("HIT", 48, 64, 4, 33, {"width": .44}, ("", "_SP", "_RX"))):
        for f, v in enumerate(g.flame(w * 2, h * 2, n, seed, **kw)):
            for c in looks:
                out[f"{name}{c}{f}"] = paint(v, c)
    for name, n, p in (("GLOW", 128, 1.7), ("SPARK", 32, .8)):
        y, x = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]
        v = (1 - np.hypot(x, y)).clip(0, 1) ** p * 255
        out[name] = Image.fromarray(np.dstack([v, v, v]).astype(np.uint8)).convert("RGBA")
    return out


def main(gen, outdir):
    names = [n for n in re.findall(r"SPR_(\w+),", (gen / "assets_gen.h").read_text()) if n != "COUNT"]
    jobs = [(f"make_{n}",) for n in ("eyes", "yard", "band", "notes", "highway", "faces", "hud", "powers")]
    jobs += [("make_ghost", n, f) for n, k in g.GAIT.items() for f in range(k)]
    jobs += g.animal_jobs()
    g.CROPS = json.loads((gen / "crops.json").read_text())
    art = fire()
    with ProcessPoolExecutor(3) as ex:
        for part in ex.map(big, jobs):
            art.update(part)
    for n in art:                                                 # luz: transparente onde é preto, para somar também por cima de uma tela vazia
        if n.startswith(("BONFIRE", "HIT", "GLOW", "SPARK", "GLASS", "EYES")):
            c = np.asarray(art[n]).astype(float)
            c = c[..., :3] * c[..., 3:] / 255
            m = c.max(-1, keepdims=True)
            art[n] = Image.fromarray(np.dstack([c * 255 / m.clip(1), m]).clip(0, 255).astype(np.uint8), "RGBA")
    white = Image.new("RGBA", (8, 8), (255, 255, 255, 255))
    skip = {n for n in names if n.startswith(("FONT", "PIC_"))}   # letras e foto a web tem de outro jeito
    miss = [n for n in names if n not in art and n not in skip]
    assert not miss, f"sem versão em alta: {miss}"
    items = sorted([(n, art[n]) for n in names if n not in skip] + [("WHITE", white)], key=lambda r: -r[1].height)
    sheet, pos, x, y, row = np.zeros((4096, W, 4), np.uint8), {}, 0, 0, 0
    for n, im in items:
        a = np.pad(np.asarray(im), ((PAD, PAD), (PAD, PAD), (0, 0)), "edge")   # borda repetida: o filtro não puxa o vizinho
        h, w = a.shape[:2]
        if x + w > W:
            x, y, row = 0, y + row, 0
        sheet[y:y + h, x:x + w] = a
        pos[n] = [x + PAD, y + PAD, im.width, im.height]
        x, row = x + w, max(row, h)
    H = -(-(y + row) // K) * K
    assert H <= 4096, "atlas em alta passou de 4096"
    full = Image.fromarray(sheet[:H])
    full.save(outdir / "hd.webp", quality=88, alpha_quality=90, method=6)
    full.resize((W // K, H // K), Image.Resampling.BOX).save(outdir / "sd.webp", quality=92, method=6)   # aparelho sem placa de vídeo
    # na ordem dos SPR_ do C, que é como o cenário pede; null = não tem em alta
    (outdir / "hd.json").write_text(json.dumps({"w": W, "h": H, "k": K, "ids": [n if n in pos else None for n in names], "pos": pos}, separators=(",", ":")) + "\n")
    Image.open(g.ROOT / "assets/raw/turma.png").convert("RGB").save(outdir / "turma.webp", quality=88, method=6)
    print(f"  atlas em alta: {len(pos)} desenhos, {W}x{H}, {(outdir / 'hd.webp').stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
