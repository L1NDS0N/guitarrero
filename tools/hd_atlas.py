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
import fire
import generate_assets as g
import motifs
import pins
import wood

K, PAD, W = 4, 4, 4096
small = g.finish


def big(job):
    """Roda uma seção do gerador com tudo maior; devolve {nome: imagem}."""
    out = {}
    g.HD = K
    g.finish = lambda im, w, h: small(im, w * K, h * K)
    g.add = lambda n, im, **k: out.__setitem__(n, im.convert("RGBA"))
    getattr(g, job[0])(*job[1:])
    return out


def glows():
    """Brilho e fagulha, com a cor contínua."""
    out = {}
    for i, (f, b, c) in enumerate(zip(motifs.FIGURES, motifs.PATTERNS, pins.LANES)):
        out[f"WAVE{i}"], out[f"WAVE_SP{i}"] = fire.wave(f, c), fire.wave(b, pins.SPECTRAL)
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
    art = glows()
    with ProcessPoolExecutor(3) as ex:
        for part in ex.map(big, jobs):
            art.update(part)
        for part in ex.map(fire.make, fire.JOBS):
            art.update(part)
        art.update(ex.map(pins.make, pins.jobs()))                # pinos, setas e tábua próprios: aqui a memória não aperta
    beasts = tuple({n.rstrip("0123456789") for n in names if n.startswith(("MULA", "BOITATA", "LOBO", "CURUPIRA", "CAIPORA"))} | {j[1].upper() for j in g.animal_jobs()})
    for n in art:                                                 # a turma e o quintal viram mamulengo
        k = n[5:].lower()
        photo = any((g.ROOT / "assets/faces" / f"{k}.{e}").exists() for e in ("png", "jpg", "jpeg", "webp"))
        art[n] = wood.face(*g.FACES[k], seed=len(k)) if n.startswith("FACE_") and not photo else wood.work(n, art[n], beasts)
    for n in art:                                                 # luz: transparente onde é preto, para somar também por cima de uma tela vazia
        if n.startswith(("BONFIRE", "FLAME", "WAVE", "GLOW", "SPARK", "GLASS", "EYES")):
            c = np.asarray(art[n]).astype(float)
            c = c[..., :3] * c[..., 3:] / 255
            m = c.max(-1, keepdims=True)
            art[n] = Image.fromarray(np.dstack([c * 255 / m.clip(1), m]).clip(0, 255).astype(np.uint8), "RGBA")
    white = Image.new("RGBA", (8, 8), (255, 255, 255, 255))
    skip = {n for n in names if n.startswith(("FONT", "PIC_", "HIT"))}   # letras, foto e fogo do acerto a web tem de outro jeito
    miss = [n for n in names if n not in art and n not in skip]
    assert not miss, f"sem versão em alta: {miss}"
    items = sorted([(n, art[n]) for n in names if n not in skip] + [("WHITE", white)] + [(n, im) for n, im in art.items() if n not in names], key=lambda r: -r[1].height)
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
