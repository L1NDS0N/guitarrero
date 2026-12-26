#!/usr/bin/env python3
"""Sons do fim da partida, só na web e no Android: python3 tools/end_sfx.py (à mão, com ffmpeg) -> web/assets/fim.mp3 e cem.mp3

Tudo sintetizado aqui, sem gravação de ninguém. fim: a sanfona fecha a música, com zabumba e triângulo. cem, dos 100%: a mesma
frase subindo, e um rojão de São João por cima. O PS1 não leva estes dois.
"""
import subprocess

import numpy as np

from common import ROOT

SR = 32000
rng = np.random.default_rng(24)


def t_(sec):
    return np.arange(int(sec * SR)) / SR


def band(x, lo, hi):
    f = np.fft.rfft(x)
    hz = np.fft.rfftfreq(len(x), 1 / SR)
    f *= 1 / (1 + (lo / np.maximum(hz, 1)) ** 4) / (1 + (hz / hi) ** 4)
    return np.fft.irfft(f, len(x))


def put(out, x, at, g=1.0):
    i = int(at * SR)
    x = x[:max(0, len(out) - i)]
    out[i:i + len(x)] += x * g


def reed(midi, sec, attack=.025):
    """Palheta de sanfona: duas vozes desafinadas, que batem uma na outra, e o fole abrindo."""
    t = t_(sec + .12)
    hz = 440 * 2 ** ((midi - 69) / 12)
    out = sum(np.sin(2 * np.pi * hz * d * n * t + n * p) * a for d, p in ((1, 0), (1.0062, 1.3))
              for n, a in ((1, .8), (2, .62), (3, .5), (4, .24), (5, .22), (6, .1), (7, .08), (9, .04)) if hz * n < 9000)
    env = np.minimum(1, t / attack) * np.minimum(1, np.maximum(0, (sec + .12 - t) / .12)) * (.82 + .18 * np.sin(np.pi * t / sec))
    return out * env


def chord(notes, sec):
    return sum(reed(n, sec) for n in notes) / len(notes) ** .7


def drum(low=True):
    """Zabumba: a batida grave do couro de cima, ou o bacalhau, seco, no de baixo."""
    t = t_(.5 if low else .12)
    if low:
        return np.sin(2 * np.pi * (68 * t + 3.2 * (1 - np.exp(-t * 34)))) * np.exp(-t * 8.5) + band(rng.standard_normal(len(t)), 200, 1400) * np.exp(-t * 70) * .8
    return band(rng.standard_normal(len(t)), 900, 5200) * np.exp(-t * 48) * 1.4


def iron(open_):
    """Triângulo: parciais de ferro que não formam nota."""
    t = t_(1.1 if open_ else .09)
    f = [(3010, 1), (4480, .8), (6230, .7), (7890, .5), (9900, .35), (12100, .2)]
    return sum(np.sin(2 * np.pi * h * t + i) * a * np.exp(-t * (3.2 if open_ else 42) * (1 + i * .25)) for i, (h, a) in enumerate(f)) * .3


def rocket():
    """Rojão: o chiado que sobe e o estouro, com as faíscas caindo."""
    out = np.zeros(int(2.6 * SR))
    t = t_(.62)
    f = np.interp(t, [0, .62], [900, 2900])
    up = (np.sin(2 * np.pi * np.cumsum(f) / SR) * .35 + band(rng.standard_normal(len(t)), 1200, 6000) * .5) * np.interp(t, [0, .08, .5, .62], [0, .5, .9, 0])
    put(out, up, 0, .42)
    t = t_(1.0)
    put(out, np.sin(2 * np.pi * (54 * t + 4 * (1 - np.exp(-t * 26)))) * np.exp(-t * 7) + band(rng.standard_normal(len(t)), 120, 5200) * np.exp(-t * 15) * 1.3, .66, .95)
    for _ in range(70):
        at = .74 + rng.random() ** 1.5 * 1.5
        c = band(rng.standard_normal(700), 1800, 9000) * np.exp(-np.arange(700) / rng.uniform(40, 130))
        put(out, c, at, rng.uniform(.12, .5) * (1 - (at - .7) / 2.2))
    return out


def room(x):
    """O quintal: três ecos curtos e abafados."""
    out = x.copy()
    for d, g in ((.031, .2), (.067, .14), (.118, .09)):
        i = int(d * SR)
        out[i:] += band(x, 120, 3600)[:-i] * g
    return out


def beat(out, start, step, n, last):
    """Baião: zabumba no 1 e no 'e' do 2, bacalhau respondendo, triângulo por cima."""
    for k in range(n):
        at = start + k * step
        if k % 8 in (0, 3):
            put(out, drum(), at, .85)
        if k % 8 in (4, 6):
            put(out, drum(False), at, .3)
        put(out, iron(k % 4 == 2), at, .16 if k % 4 == 2 else .1)
    put(out, drum(), last, 1.1)
    put(out, iron(True), last, .3)


def fim():
    out = np.zeros(int(2.7 * SR))
    q = .125
    for k, n in enumerate((69, 72, 74, 76, 74, 72)):               # lá, dó, ré, mi: a escala do baião, com a sétima abaixada no acorde
        put(out, reed(n, q * .92, .012), k * q, .3)
    put(out, chord((50, 57, 62, 66, 69), .5), 6 * q, .34)
    put(out, chord((50, 57, 62, 66, 74), 1.25), 10 * q, .42)
    beat(out, 0, q, 10, 10 * q)
    return room(out)


def cem():
    out = np.zeros(int(4.4 * SR))
    q = .115
    for k, n in enumerate((62, 66, 69, 72, 69, 72, 74, 78, 76, 74, 76, 78, 81)):
        put(out, reed(n, q * .92, .012), k * q, .3)
        put(out, reed(n - 12, q * .92, .012), k * q, .14)
    for at, notes in ((0, (50, 57)), (4, (48, 55)), (8, (55, 59, 62))):
        put(out, chord(notes, q * 3.6), at * q, .22)
    last = 14 * q
    put(out, chord((50, 57, 62, 66, 69, 74, 78, 81), 1.9), last, .5)
    beat(out, 0, q, 14, last)
    for k in range(18):                                            # repique de triângulo no acorde final
        put(out, iron(False), last + .16 + k * .062, .11 + .004 * k)
    put(out, iron(True), last + 1.3, .3)
    boom = rocket()
    put(out, boom, last - .66, .62)                                # o estouro cai junto com o acorde
    put(out, boom, last + .34, .4)
    return room(out)


def write(name, x):
    x = np.tanh(x / np.abs(x).max() * 1.25) * .9
    x[-int(.25 * SR):] *= np.linspace(1, 0, int(.25 * SR)) ** 2
    dst = ROOT / f"web/assets/{name}.mp3"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-b:a", "64k", "-map_metadata", "-1", str(dst)], input=x.astype("<f4").tobytes(), check=True)
    print(f"  {name}: {len(x) / SR:.2f}s, {dst.stat().st_size} bytes")


if __name__ == "__main__":
    write("fim", fim())
    write("cem", cem())
