#!/usr/bin/env python3
"""Relevos dos bichos da Oficina (#208): o que o motor de shared/oficina lê para pintar qualquer estilo em qualquer bicho. À mão, uns 10 s cada:
python3 tools/oficina_relevos.py [bicho...] [--em pasta]

Cada bicho de tools/bichos.py vira dez folhas cinza numa imagem só, em duas colunas (web/assets/oficina/<bicho>.webp): inclinação em x e y, altura, máscara, contorno, sombra dos vãos,
vermelho, chifre, tom e calor da cor. A ordem é a de ORDER em pintor.js e Pintor.java; a largura e a altura que ele mostra vão em shared/oficina.json.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAY = 110                                                   # pontos por raio do bicho
ORDER = [0, 1, 2, 3, 4, 7, 5, 6, 8, 9]


def shape(n):
    """As oito folhas da forma, e o canto do recorte."""
    import estilos as E
    k = RAY / E.R
    E.esculpe(n)
    w, h = round(E.W * k), round(E.H * k)

    def small(a):
        return np.asarray(Image.fromarray(np.asarray(a, np.float32)).resize((w, h), Image.Resampling.BOX))

    def q(a, lo, hi):
        return np.clip((a - lo) / (hi - lo) * 255 + .5, 0, 255).astype(np.uint8)
    on = small(E.M)
    ys, xs = np.nonzero(on > .5)
    x0, x1, y0, y1 = max(xs.min() - 2, 0), min(xs.max() + 3, w), max(ys.min() - 2, 0), min(ys.max() + 3, h)
    p = [q(small(E.n[..., 0]), -1, 1), q(small(E.n[..., 1]), -1, 1), q(small(np.minimum(E.h, 1.2)), 0, 1.2), q(on, 0, 1), q(small(E.edge), 0, 1),
         q(small(np.maximum(E.red, 0)), 0, 1), q(small(E.horn), 0, 1), q(small(E.ao.clip(.1, 1)), 0, 1)]
    p = [a[y0:y1, x0:x1] for a in p]
    p = [(a >> 2) << 2 if i > 2 else a for i, a in enumerate(p)]
    for i in (0, 1, 2, 4, 5, 6, 7):
        p[i] = np.where(p[3] > 0, p[i], 128 if i < 2 else 0).astype(np.uint8)
    return p, round((x0 + x1) / 2 - w / 2) / RAY, round(h * E.CY - (y0 + y1) / 2) / RAY


def tint(n, p, cx, cy):
    """Tom e calor da cor, na mesma medida das folhas da forma."""
    import bichos as B
    import talha as T
    T.W, T.H, T.R = 440, 760, 160
    T.YY, T.XX = np.mgrid[0:760, 0:440].astype(np.float32)
    T.XX, T.YY = (T.XX - 220) / 160, (760 * .555 - T.YY) / 160
    t = T.Talha(5, T.COAL, .85)
    t.h = np.zeros((760, 440), np.float32)
    B.FIG[n][0](t)
    lum = t.c @ np.array([.3, .59, .11])
    warm = (t.c[..., 0] - t.c[..., 2]) / np.maximum(lum, 8)
    h, w = p[0].shape
    k = 160 / RAY
    ix = np.clip((np.arange(w) - w / 2 + .5) * k + 220 + cx * 160, 0, 439).astype(int)
    iy = np.clip((np.arange(h) - h / 2 + .5) * k + 760 * .555 - cy * 160, 0, 759).astype(int)
    on, out = p[3] > 90, []
    for v in (np.clip(lum[iy][:, ix] * 1.2, 0, 255), np.clip(warm[iy][:, ix] * 125, 0, 255)):
        a, m = np.where(on, v, 0).astype(np.float32), on.astype(np.float32)
        for _ in range(24):                                 # fora do bicho segue a cor da beira: sem degrau, o WebP não borra o contorno
            a, m = [np.roll(b, 1, 0) + np.roll(b, -1, 0) + np.roll(b, 1, 1) + np.roll(b, -1, 1) + b for b in (a, m)]
            a = np.where(on, v, np.where(m > 0, a / np.maximum(m, 1e-6), 0))
            m = ((m > 0) * 1.).astype(np.float32)
        out.append(a.clip(0, 255).astype(np.uint8))
    return out


def one(job):
    n, to = job
    p, cx, cy = shape(n)
    # As duas partes usam a mesma goiva em medidas diferentes: a cor sai num processo à parte
    with ProcessPoolExecutor(1) as e:
        p += e.submit(tint, n, p, cx, cy).result()
    h, w = p[0].shape
    wide = w + w % 2
    s = np.zeros((h * 5, wide * 2), np.uint8)
    for i, z in enumerate(ORDER):
        s[(i >> 1) * h:(i >> 1) * h + h, i % 2 * wide:i % 2 * wide + w] = p[z]
    f = to / f"{n}.webp"
    Image.fromarray(s).convert("RGB").save(f, "WEBP", quality=75, method=6)
    return n, w, h, f.stat().st_size


def main(args):
    import bichos as B
    to = ROOT / "web/assets/oficina"
    if "--em" in args:
        i = args.index("--em")
        to = Path(args[i + 1])
        args = args[:i] + args[i + 2:]
    to.mkdir(parents=True, exist_ok=True)
    for n in args or B.FIG:
        print('"%s": "w": %d, "h": %d, %d bytes' % one((n, to)), flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
