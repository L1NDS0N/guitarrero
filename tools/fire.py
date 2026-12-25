"""Fogo da web e do Android: um fluido de verdade em duas dimensões. Calor sobe, gira, esfria; a cor sai da temperatura.

O disco do PS1 fica com o de generate_assets.py. Folha para conferir: python3 tools/fire.py folha.png
"""
import sys

import numpy as np
from PIL import Image, ImageFilter

import motifs
from sculpt import noise

RAMP = {"": [(0, 0, 0), (70, 8, 0), (190, 42, 2), (255, 112, 12), (255, 186, 56), (255, 238, 160), (255, 255, 240)],
        "_SP": [(0, 0, 0), (4, 10, 70), (8, 50, 190), (26, 124, 255), (96, 204, 255), (200, 244, 255), (250, 255, 255)],
        "_RX": [(0, 0, 0), (34, 4, 70), (104, 18, 180), (186, 62, 255), (226, 140, 255), (250, 220, 255), (255, 252, 255)],
        "_GR": [(0, 0, 0), (0, 32, 10), (4, 104, 26), (50, 206, 44), (160, 250, 100), (232, 255, 190), (252, 255, 240)]}


def sample(a, y, x):
    h, w = a.shape
    y, x = y.clip(0, h - 1.01), x % w
    i, j = y.astype(int), x.astype(int)
    fy, fx, k = y - i, x - j, (j + 1) % w
    return (a[i, j] * (1 - fx) + a[i, k] * fx) * (1 - fy) + (a[i + 1, j] * (1 - fx) + a[i + 1, k] * fx) * fy


def burn(w, h, frames, seed, base=.5, gap=5, warm=90, height=.8, wind=.0):
    """Lista de temperaturas (0 a 1), w x h, calculadas na metade do tamanho. base: largura da brasa; height: até onde sobe; gap: passos entre quadros."""
    w, h = w // 2, h // 2
    H, W = h + 16, w + 64                                   # folga: o fluido dá a volta nas bordas
    r = np.random.default_rng(seed)
    Y, X = np.mgrid[0:H, 0:W].astype(float)
    T, u, v = np.zeros((H, W)), np.zeros((H, W)), np.zeros((H, W))
    ky, kx = np.meshgrid(np.fft.fftfreq(H), np.fft.fftfreq(W), indexing="ij")
    k2 = kx ** 2 + ky ** 2
    soft = np.exp(-k2 * 26)                                 # tira o serrilhado da grade
    k2[0, 0] = 1
    s, out, floor = w / 64, [], H - 8 - 5 * w / 64
    ember = noise(400, W, [(60, 9), (120, 17)], seed)       # brasa que acende e apaga ao longo da base
    x = (X - W / 2) / (w * base / 2)
    bed = np.exp(-x ** 4) * np.exp(-((Y - floor) / (4 * s)) ** 2)
    up = ((floor - Y) / h).clip(0, 1)
    for step in range(warm + frames * gap):
        puff = ember[step % 400][None]
        T = np.maximum(T, bed * (.45 + .95 * puff).clip(0, 1.15))
        v -= T * .085 * s
        u -= x * T * .012 * s                               # o fogo chupa o ar para o meio e afina em cima
        fu, fv = np.fft.fft2(u), np.fft.fft2(v)
        curl = np.fft.ifft2((fv * kx - fu * ky) * 6.283j * soft).real      # rodopios que a grade apagaria
        gy, gx = np.gradient(np.abs(curl))
        m = np.hypot(gy, gx) + 1e-3
        u, v = u + .55 * gy / m * curl * s, v - .55 * gx / m * curl * s
        fu, fv = np.fft.fft2(u) * np.exp(-k2 * 2), np.fft.fft2(v) * np.exp(-k2 * 2)
        d = (fu * kx + fv * ky) / k2
        u, v = np.fft.ifft2(fu - d * kx).real * .985, np.fft.ifft2(fv - d * ky).real * .985
        by, bx = Y - v, X - u
        T = (sample(T, by, bx) - (.006 + .034 * (up / height) ** 1.6) / s * 1.4 - .010 * np.abs(x).clip(0, 3) ** 2 * up / s).clip(0)
        u, v = sample(u, by, bx), sample(v, by, bx)
        if step >= warm and (step - warm) % gap == 0:
            t = (T * 1.12).clip(0, 1)[8:8 + h, 32:32 + w]
            out.append(np.asarray(Image.fromarray(t.astype(np.float32)).resize((w * 2, h * 2), Image.Resampling.BICUBIC)).clip(0, 1))
    return out


def paint(t, look):
    """Temperatura -> cor, com o alfa na própria luz, para somar por cima do cenário."""
    c = np.dstack([np.interp(t, np.linspace(0, 1, 7), [q[i] for q in RAMP[look]]) for i in range(3)])
    h, w = t.shape
    edge = np.minimum(1, np.minimum(np.arange(w), np.arange(w)[::-1]) / (w * .08))[None, :, None] * np.minimum(1, np.minimum(np.arange(h), np.arange(h)[::-1] * 2.5) / (h * .06))[:, None, None]
    return Image.fromarray((c * edge).clip(0, 255).astype(np.uint8)).convert("RGBA")


def make(job):
    kind, w, h, n, seed, kw, looks = job
    return {f"{kind}{c}{f}": paint(t, c) for f, t in enumerate(burn(w, h, n, seed, **kw)) for c in looks}


def wave(fig, color):
    """Onda do acerto, deitada na esteira: o anel leva dentro a gravura do pino, em luz."""
    k = 3
    y, x = np.mgrid[-1:1:128j * k, -1:1:256j * k]
    r = np.hypot(x, y)
    v = np.exp(-((r - .90) / .030) ** 2) + .35 * np.exp(-((r - .86) / .10) ** 2) * (r < .91)
    v = (v * np.minimum(1, (1 - r).clip(0) / .05)).clip(0, 1)
    m = motifs.mask(fig)
    at = lambda q: ((q / .74 + 1) / 2 * (len(m) - 1)).round().clip(0, len(m) - 1).astype(int)
    seal = m[at(y), at(x)] * (np.maximum(abs(x), abs(y)) < .74)
    im = Image.fromarray((seal * 255).astype(np.uint8))
    line = (seal - np.asarray(im.filter(ImageFilter.MinFilter(9))) / 255.).clip(0, 1)          # o traço; o miolo fica quase vazado, senão o fogo estoura
    seal = line + .16 * seal
    halo = np.asarray(im.filter(ImageFilter.GaussianBlur(5 * k))) / 255.
    c = np.array(color) * .72 + np.array([255, 236, 200]) * .28                 # da cor do pino, puxada para o claro
    out = v[..., None] * c * .8 + seal[..., None] * c + halo[..., None] * np.array(color) * .28
    return Image.fromarray(out.clip(0, 255).astype(np.uint8)).resize((256, 128), Image.Resampling.LANCZOS).convert("RGBA")


JOBS = [("BONFIRE", 192, 288, 6, 20, dict(base=0.8, gap=8, warm=150, height=1.3), ("", "_SP", "_GR")),
        ("FLAME", 128, 192, 8, 33, dict(base=.50, gap=7, warm=150, height=.9), ("", "_SP", "_RX"))]

if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(2) as ex:
        a, b = ex.map(make, JOBS)
    o = Image.new("RGB", (1536, 1100), (20, 14, 24))
    for i in range(6):
        o.paste(a[f"BONFIRE{i}"].convert("RGB"), (i * 200, 0))
    for i in range(8):
        o.paste(b[f"FLAME{i}"].convert("RGB"), (i * 170, 400))
        o.paste(b[f"FLAME_SP{i}"].convert("RGB"), (i * 170, 650))
    o.save(sys.argv[1])
