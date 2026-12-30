#!/usr/bin/env python3
"""Sons da noite no menu (#51), só na web e no Android: python3 tools/night_sfx.py [pasta] (à mão, com ffmpeg) -> web/assets/fogueira.mp3, coruja.mp3 e angola.mp3

A fogueira é uma gravação em domínio público (origem em assets/sfx/ORIGENS.md), sem o chiado do gravador e com a volta ao começo sem emenda.
A rasga-mortalha e as galinhas-d'angola ("tô fraco!") são sintetizadas aqui, já de longe: não achamos gravação livre das duas. Os grilos continuam em assets/sfx/ambience.wav.
"""
import subprocess
import sys
import urllib.request

import numpy as np

from common import ROOT

SR = 32000
FIRE = "https://raw.githubusercontent.com/rafaelmardojai/blanket/88127f234de8471d5593dc482e2f2fddf1981045/data/resources/sounds/fireplace.ogg"
rng = np.random.default_rng(51)


def t_(sec):
    return np.arange(int(sec * SR)) / SR


def band(x, lo, hi):
    f = np.fft.rfft(x)
    hz = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(f / (1 + (lo / np.maximum(hz, 1)) ** 4) / (1 + (hz / hi) ** 4), len(x))


def smooth(x, sec):
    """Média corrida: tira o serrilhado de uma curva sorteada."""
    k = max(1, int(sec * SR))
    return np.convolve(x, np.ones(k) / k, "same")


def far(x, hi, wet, sec=1.5):
    """Longe, no terreiro: o agudo se perde no caminho, e o que volta das árvores vem espalhado."""
    x = np.concatenate([x, np.zeros(int(sec * SR))])
    t = t_(sec)
    ir = band(rng.standard_normal(len(t)), 300, hi * .6) * np.exp(-t * 5.2 / sec) * np.minimum(1, t / .03)
    n = 2 * len(x)
    tail = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir / np.sqrt((ir ** 2).sum()), n), n)[:len(x)]
    return band(x, 250, hi) + tail * wet


def coruja():
    """Rasga-mortalha, a coruja-das-torres: um pano rasgando. Ruído áspero que abre depressa, treme e acaba de repente."""
    out = []
    for sec, force in ((1.25, 1.), (.85, .55)):
        t = t_(sec)
        u = t / sec
        rate = 130 + 70 * u + 500 * smooth(rng.standard_normal(len(t)), .015)
        rasp = (.5 + .5 * np.sin(2 * np.pi * np.cumsum(rate) / SR)) ** 3 + .12                      # as fibras do pano, uma a uma
        voice = np.cumsum(2900 * (1 + .16 * np.sin(np.pi * u ** .6)) + 5000 * smooth(rng.standard_normal(len(t)), .002)) / SR
        body = np.sin(2 * np.pi * voice) * .9 + np.sin(2 * np.pi * voice * 1.5 + 1) * .5 + band(rng.standard_normal(len(t)), 2300, 6500) * .55
        env = np.minimum(1, t / .05) * np.clip((sec - t) / .04, 0, 1) * (.5 + .5 * np.sin(np.pi * u ** .8))
        out += [rasp * body * env * force, np.zeros(int(.5 * SR))]
    return far(np.concatenate(out[:-1]), 5600, .3, 1.1)


def angola():
    """Galinhas-d'angola: duas notas, a segunda subindo ("tô FRACO"), uma puxando a outra."""
    out = np.zeros(int(2.9 * SR))

    def call(at, pitch, force):
        for start, sec, f0, f1, v in ((0, .11, 930, 860, .6), (.15, .24, 980, 1420, 1.)):
            t = t_(sec)
            u = t / sec
            f = pitch * (f0 + (f1 - f0) * u ** 1.6) * (1 + .012 * np.sin(2 * np.pi * 47 * t))
            ph = 2 * np.pi * np.cumsum(f) / SR
            x = sum(np.sin(n * ph + n) * a for n, a in ((1, .55), (2, 1.), (3, .7), (4, .35), (5, .2)))
            x = np.tanh(x * 1.6) + band(rng.standard_normal(len(t)), 1500, 5000) * .25
            x *= np.minimum(1, t / .012) * np.clip((sec - t) / .05, 0, 1) * v * force
            i = int((at + start) * SR)
            out[i:i + len(x)] += x[:len(out) - i]
    at = 0.
    for k in range(5):
        call(at, 1 + rng.normal(0, .015), (.6, .9, 1., .95, .7)[k])
        if k in (1, 2, 3):
            call(at + .27, 1.13 + rng.normal(0, .02), .4)                 # outra, mais atrás
        at += .56 - .02 * k
    return far(out, 4200, .32, 1.)


def fogueira():
    """Seis segundos de lenha: o chiado do gravador baixa quando nada estala, e as pontas se cruzam."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", "-", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-"], input=urllib.request.urlopen(FIRE, timeout=60).read(), capture_output=True, check=True).stdout
    x = band(np.frombuffer(raw, "<f4").astype(np.float64), 160, 9000)
    k = SR // 200
    p = np.abs(x[:len(x) // k * k]).reshape(-1, k).max(1)
    soft = np.percentile(p, 60)
    gate = np.clip((p / soft) ** 2 / 6, .05, 1)
    gate = np.maximum.reduce([np.roll(gate, s) * d for s, d in ((-1, .8), (0, 1), (1, .8), (2, .6), (3, .45), (4, .3), (6, .15))])
    x = x[:len(gate) * k] * np.interp(np.arange(len(gate) * k), np.arange(len(gate)) * k + k / 2, gate)
    low = band(np.random.default_rng(3).standard_normal(len(x)), 70, 260) * (.6 + .4 * smooth(rng.standard_normal(len(x)), .25) * 60)      # o fogo respirando
    x = x / np.abs(x).max() + low * .012
    n, c = int(6 * SR), int(.5 * SR)
    at = int(2 * SR)
    y = x[at:at + n].copy()
    r = np.linspace(0, 1, c)
    y[:c] = y[:c] * np.sqrt(r) + x[at + n:at + n + c] * np.sqrt(1 - r)
    return np.tanh(y * 2.2)


if __name__ == "__main__":
    dst = sys.argv[1] if len(sys.argv) > 1 else ROOT / "web/assets"
    for f in (fogueira, coruja, angola):
        x = f()
        x = x / np.abs(x).max() * .8
        if f is not fogueira:
            x[-int(.3 * SR):] *= np.linspace(1, 0, int(.3 * SR))
        out = f"{dst}/{f.__name__}.mp3"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-b:a", "56k", "-map_metadata", "-1", out], input=x.astype("<f4").tobytes(), check=True)
        print(f"  {f.__name__}: {len(x) / SR:.2f}s")
