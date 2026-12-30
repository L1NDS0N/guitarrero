#!/usr/bin/env python3
"""Sons das luas do toque (#164), só na web e no Android: python3 tools/moon_sfx.py (à mão, com ffmpeg) -> web/assets/uivo.mp3, alavanca.mp3 e volta.mp3

uivo: o lobo de assets/sfx/starpower.wav (origem em ORIGENS.md) sem o vidro do começo, para os fogos que não vêm da garrafa.
alavanca e volta: guitarra com distorção sintetizada aqui, em mi; o tom desce quando a lua entra na mão e sobe quando a volta termina. O jogo a afina pelo acorde da hora.
"""
import subprocess

import numpy as np

from common import ROOT
from end_sfx import SR, band, rng, t_

E2 = 82.41
GLASS = .17                                                 # s: até aqui, em starpower.wav, só há vidro


def lead(semis, amp):
    """Quinta com distorção. semis: a altura a cada instante, em semitons a partir do mi; amp: o volume."""
    hz = E2 * 2 * 2 ** (semis / 12)
    x = np.zeros(len(hz))
    for ratio, g in ((1, 1), (1.4983, .7), (2, .5), (1.003, .6)):
        ph = 2 * np.pi * np.cumsum(hz * ratio) / SR + rng.random() * 6
        x += g * sum(np.sin(ph * n) / n for n in range(1, 22))
    x = band(x, 90, 5200) * amp
    x = np.tanh(x * 2.6) * .7 + np.tanh(x * 7) * .3         # válvula, e o chiado de quem aperta mais
    x = band(x, 110, 4300) * np.minimum(1, amp * 6)
    d = int(.11 * SR)                                       # um eco curto, de amplificador na sala
    x[d:] += x[:-d] * .22
    return x


def down():
    t = t_(1.6)
    fall = np.clip((t - .05) / .38, 0, 1)
    semis = -12 * fall ** 1.5 + .35 * np.sin(2 * np.pi * 8.5 * t) * fall
    return lead(semis, np.minimum(1, t / .006) * np.exp(-t * 1.1) * np.clip((1.6 - t) / .5, 0, 1))


def back():
    t = t_(1.7)
    up = np.clip(t / .17, 0, 1)
    semis = -12 * (1 - up) ** 1.4 + .9 * np.exp(-((t - .2) / .06) ** 2) + .55 * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - .3) / .2, 0, 1)
    return lead(semis, np.minimum(1, t / .006) * np.exp(-t * 1.3) * np.clip((1.7 - t) / .7, 0, 1))


def howl():
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(ROOT / "assets/sfx/starpower.wav"), "-ar", str(SR), "-ac", "2", "-f", "f32le", "-"], capture_output=True, check=True)
    x = np.frombuffer(r.stdout, "<f4").reshape(-1, 2).astype(float)[int(GLASS * SR):]
    clean = np.stack([band(c, 60, 1500) for c in x.T], 1)     # o resto de caco é todo agudo: some nos primeiros instantes
    k = np.clip((np.arange(len(x)) / SR - .1) / .25, 0, 1)[:, None]
    return (clean * (1 - k) + x * k) * np.minimum(1, np.arange(len(x)) / (.03 * SR))[:, None]


def save(name, x, rate):
    x = x / np.abs(x).max() * .92
    x = x if x.ndim > 1 else x[:, None]
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-", "-map_metadata", "-1", "-b:a", rate, str(ROOT / "web/assets" / f"{name}.mp3")], input=x.astype("<f4").tobytes(), check=True)


if __name__ == "__main__":
    save("uivo", howl(), "64k")
    save("alavanca", down(), "64k")
    save("volta", back(), "64k")
