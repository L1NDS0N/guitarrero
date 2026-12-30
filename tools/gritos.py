#!/usr/bin/env python3
"""Gritos do erro e o "taca o pau, doido!" (#187): python3 tools/gritos.py (à mão, com ffmpeg e node) -> web/assets/gritos/*.mp3, taca*.mp3, azul.mp3 e roxo.mp3

Tudo sai das gravações de assets/sfx (origem em ORIGENS.md). go.mp3 são duas coisas: a fala, até CUT, e mais um grito.
miss, miss2 e miss3: os três gritos; miss-saci e os outros, cada um deles num filtro de voz do jogo (web/js/filters.js).
taca: a fala como foi gravada, para o fim de jogo. Nos fogos da fogueira ela é assombrada, uma voz para cada cor (FIRES); taca-saci, taca-et e taca-lobisomem são os das luas, e taca-alma, o do PS1 (build_sfx.py).
azul e roxo: a garrafa quebra e a voz daquele fogo fala por cima do uivo, num arquivo só, para os dois baterem sempre juntos; o roxo é a garrafa quebrada com o fogo verde aceso.
"""
import json
import subprocess

import numpy as np

from common import ROOT
from end_sfx import SR as LOW, band
from moon_sfx import GLASS, howl

SR = 48000
CUT = 1.163                                                 # s: o tom salta de 480 para 850 Hz; antes é a fala, depois é grito
FILTERS = ["lobisomem", "saci", "papagaio", "alma", "et", "boitata", "radio"]        # na ordem de filters.js, depois do normal
TAIL = {"alma": .45, "saci": .15}
FIRES = {"laranja": "saci", "verde": "et", "azul": "alma", "roxo": "lobisomem"}
SAY, UNDER, RISE = .13, .45, .35                             # a fala e o uivo começam juntos aqui, depois do estalo do vidro; o uivo fica nesta força embaixo dela, e sobe neste tempo quando ela acaba (o eco da alma penada fica por baixo dele)
SOFT, OVER = -14, -9                                        # dB: os gritos ficam no volume que sempre tiveram; a fala do fim de jogo, um pouco acima
OUT = ROOT / "web/assets"


def read(name, ch=1):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(ROOT / "assets/sfx" / name), "-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True)
    x = np.frombuffer(r.stdout, "<f4").astype(float)
    return x if ch == 1 else x.reshape(-1, ch)


def edges(x, a=.004, z=.02):
    t = np.arange(len(x)) / SR
    k = np.minimum(1, t / a) * np.minimum(1, t[::-1] / z)
    return x * (k if x.ndim == 1 else k[:, None])


def level(x, db=0, top=.9):
    """Todos na mesma força, a do ouvido e não a do pico. db: quanto baixar depois."""
    loud = np.sqrt(np.sort(x ** 2)[-len(x) // 2:].mean())
    x = x * (.3 / loud)
    return np.where(abs(x) < .7, x, np.sign(x) * (.7 + (top - .7) * np.tanh((abs(x) - .7) / (top - .7)))) * 10 ** (db / 20)


def mask(x, name):
    x = x / abs(x).max() * .7                               # a força de quem fala perto do microfone, que é a que os filtros esperam
    r = subprocess.run(["node", str(ROOT / "tools/filtro.mjs"), str(FILTERS.index(name) + 1), str(TAIL.get(name, .08))], input=x.astype("<f4").tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, "<f4").astype(float)


def save(name, x, rate, hz):
    x = x[:, None] if x.ndim == 1 else x
    (OUT / name).parent.mkdir(exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-", "-map_metadata", "-1", "-ar", str(hz), "-b:a", rate, str(OUT / f"{name}.mp3")], input=x.astype("<f4").tobytes(), check=True)


def resample(x):
    n = int(len(x) * SR / LOW)
    return np.stack([np.interp(np.arange(n) * LOW / SR, np.arange(len(x)), c) for c in x.T], 1)


def star(say):
    glass = read("starpower.wav", 2)[:int(1.2 * SR)]
    t = np.arange(len(glass)) / SR
    k = np.clip((t - GLASS + .06) / .1, 0, 1)[:, None]      # depois do estalo, só os cacos: o lobo, que está embaixo, espera a vez
    high = np.stack([band(c, 2200 * LOW / SR, 16000 * LOW / SR) for c in glass.T], 1)
    glass = (glass * (1 - k) + high * k * 4) * np.clip((1.1 - t) / .5, 0, 1)[:, None]
    wolf = resample(howl())
    wolf = wolf / abs(wolf).max() * .75
    wolf *= (UNDER + (1 - UNDER) * np.clip((np.arange(len(wolf)) - min(len(say), int((CUT + .08) * SR))) / SR / RISE + .3, 0, 1))[:, None]
    at = int(SAY * SR)
    out = np.zeros((at + len(wolf), 2))
    out[:len(glass)] += glass / abs(glass).max() * .7
    out[at:at + len(say)] += (say * .8)[:, None]
    out[at:] += wolf
    return np.tanh(out * 1.1) / np.tanh(1.1) * .92


if __name__ == "__main__":
    go = read("go.mp3")
    cut = int(CUT * SR)
    cries = {"miss": read("miss.mp3"), "miss2": read("miss2.mp3"), "miss3": go[cut:]}
    long = {}
    for name, x in cries.items():
        for f in [None, *FILTERS]:
            y = edges(level(mask(x, f) if f else x, SOFT))
            k = f"{name}-{f}" if f else name
            save(f"gritos/{k}", y, "24k" if f else "48k", 22050 if f else 32000)
            long[k] = round(len(y) / SR * 1000)
    save("taca", edges(level(go[:cut], OVER), z=.06), "48k", 32000)
    for fire, f in FIRES.items():
        say = edges(level(mask(go[:cut], f)), z=.06)
        save(f"taca-{f}", say, "48k", 32000)
        if fire in ("azul", "roxo"):
            save(fire, star(say), "80k", 32000)
    print(json.dumps(long), sum(p.stat().st_size for p in (OUT / "gritos").iterdir()), [(n, (OUT / f"{n}.mp3").stat().st_size) for n in ("taca", "azul", "roxo")])
