#!/usr/bin/env python3
"""Gritos do erro e o "taca o pau, doido!" (#187): python3 tools/gritos.py (à mão, com ffmpeg e node) -> web/assets/gritos/*.mp3, taca*.mp3, azul.mp3 e roxo.mp3

Tudo sai das gravações de assets/sfx (origem em ORIGENS.md). go.mp3 são duas coisas: a fala, até CUT, e mais um grito.
miss, miss2 e miss3: os três gritos; miss-saci e os outros, cada um deles num filtro de voz do jogo (web/js/filters.js).
taca: a fala como foi gravada, para o fim de jogo. Nos fogos da fogueira ela é assombrada, uma voz para cada cor (FIRES), e cada voz traz o seu barulho, num arquivo só, para os dois baterem sempre juntos:
taca-saci, assobio e redemoinho; taca-et, disco voador; azul, a garrafa quebra e a alma penada arrasta corrente na ventania; roxo, a garrafa quebra e o lobo uiva. O uivo é só do fogo roxo (decisão do dono).
taca-lobisomem é a fala do fogo roxo que vem da lua: o uivo dela é o uivo.mp3, tocado junto. roxo é a garrafa quebrada com o fogo verde aceso. azul é também o do PS1 (build_sfx.py).
"""
import json
import subprocess

import numpy as np

from common import ROOT
from end_sfx import SR as LOW, band as low_band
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


def band(x, lo, hi):
    return low_band(x, lo * LOW / SR, hi * LOW / SR)


def pitch(x, ratio):
    return np.interp(np.arange(0, len(x) - 1, ratio), np.arange(len(x)), x)


def pan(x, side):
    """side: -1 à esquerda, 1 à direita, um número ou um por instante."""
    a = (np.asarray(side) + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2


def add(out, x, at, g):
    i = int(at * SR)
    x = x[:len(out) - i]
    out[i:i + len(x)] += x * g


def rise_fall(t, up, down):
    return np.clip(t / up, 0, 1) * np.clip((t[-1] - t) / down, 0, 1)


def wind(sec, lo, hi):
    x = band(read("ventania.ogg"), lo, hi)[:int(sec * SR)]
    return x / abs(x).max()


def whirl(sec=2.7):
    """O redemoinho gira em volta de quem joga, cada vez mais depressa; o saci assobia na chegada e, já longe, na saída."""
    t = np.arange(int(sec * SR)) / SR
    turn = 2 * np.pi * (1.3 * t + .55 * t * t)
    air = wind(sec, 250, 1100) * (.6 + .4 * np.sin(turn)) + wind(sec, 1100, 5000) * (.5 + .5 * np.sin(turn)) * .8
    out = pan(air * rise_fall(t, .25, .8), .8 * np.cos(turn)) * .55
    pipe = band(read("assobio.ogg"), 900, 9000)
    pipe = edges(pipe / abs(pipe).max(), z=.05)
    add(out, pan(pitch(pipe, 1.12), -.3), 0, .5)
    for d, g in ((0, .3), (.16, .15), (.32, .07)):
        add(out, pan(pitch(pipe, 1.25), .6 - d * 3), 1.6 + d, g)
    return out


def saucer(sec=2.7):
    """O disco chega zumbindo, para em cima do quintal e vai embora de uma vez. É o único feito aqui: disco voador ninguém gravou."""
    t = np.arange(int(sec * SR)) / SR
    near = np.interp(t, [0, .45, 1.7, sec], [0, 1, 1, 0])
    hz = np.interp(t, [0, .45, 1.6, sec], [150, 98, 98, 330])
    beat = .62 + .38 * np.sin(2 * np.pi * np.cumsum(np.interp(t, [0, .45, 1.6, sec], [15, 8, 8, 24])) / SR)
    hum = sum(np.sin(2 * np.pi * np.cumsum(hz * r) / SR + r) * g for r, g in ((1, 1), (1.012, .8), (2.01, .5), (3.02, .3), (5.03, .14)))
    song = np.sin(2 * np.pi * np.cumsum(hz * 6 * (1 + .09 * np.sin(2 * np.pi * 6.5 * t))) / SR)
    x = (hum * beat * .3 + song * (.55 + .45 * beat) * .13 + wind(sec, 300, 1800) * beat * .25) * near ** 1.4
    out = pan(x, .7 * np.sin(2 * np.pi * .45 * t - .9))
    d = int(.09 * SR)
    out[d:] += out[:-d, ::-1] * .35                          # o quintal devolve
    return out


def chains(sec=3.3):
    """A corrente vem arrastada, um puxão de cada vez, e a ventania em volta."""
    t = np.arange(int(sec * SR)) / SR
    x = read("correntes.ogg")
    pull = [band(x[i * SR:(i + 1) * SR], 250, 9000) for i in range(3)]
    out = pan(wind(sec, 180, 1500) * rise_fall(t, .3, 1) * (.75 + .25 * np.sin(2 * np.pi * .9 * t - 1)), .5 * np.sin(2 * np.pi * .4 * t)) * .5
    for at, k, ratio, side, g in ((.1, 2, .8, -.7, .5), (.75, 0, .75, -.4, .4), (1.3, 2, .72, 0, .75), (1.95, 1, .7, .3, .6), (2.3, 2, .78, .6, .6)):
        for d, echo in ((0, 1), (.13, .3), (.27, .12)):
            add(out, pan(pitch(pull[k], ratio) / abs(pull[k]).max(), side), at + d, g * echo)
    return out


def wolf():
    x = resample(howl())
    return x / abs(x).max() * .75


def broken():
    glass = read("starpower.wav", 2)[:int(1.2 * SR)]
    t = np.arange(len(glass)) / SR
    k = np.clip((t - GLASS + .06) / .1, 0, 1)[:, None]      # depois do estalo, só os cacos: ali embaixo há um lobo
    high = np.stack([band(c, 2200, 16000) for c in glass.T], 1)
    glass = (glass * (1 - k) + high * k * 4) * np.clip((1.1 - t) / .5, 0, 1)[:, None]
    return glass / abs(glass).max() * .7


def haunt(say, noise, lead=0., glass=False):
    """A fala por cima do barulho daquele fogo, que fica embaixo dela e sobe quando ela acaba. lead: quanto do barulho se ouve antes da fala."""
    at = SAY if glass else 0
    t = np.arange(len(noise)) / SR - lead
    k = np.clip((t - min(len(say) / SR, CUT + .08)) / RISE + .3, 0, 1)
    k = np.maximum(UNDER + (1 - UNDER) * k, np.clip(-t / .1, 0, 1))
    out = np.zeros((int(at * SR) + len(noise), 2))
    if glass:
        add(out, broken(), 0, 1)
    add(out, say[:, None], at + lead, .8)
    add(out, noise * k[:, None], at, 1)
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
    say = {fire: edges(level(mask(go[:cut], f)), z=.06) for fire, f in FIRES.items()}
    save("taca-lobisomem", say["roxo"], "48k", 32000)
    save("taca-saci", haunt(say["laranja"], whirl(), .32), "64k", 32000)
    save("taca-et", haunt(say["verde"], saucer(), .25), "64k", 32000)
    save("azul", haunt(say["azul"], chains(), glass=True), "80k", 32000)
    save("roxo", haunt(say["roxo"], wolf(), glass=True), "80k", 32000)
    print(json.dumps(long), sum(p.stat().st_size for p in (OUT / "gritos").iterdir()), [(n, (OUT / f"{n}.mp3").stat().st_size) for n in ("taca", "taca-saci", "taca-et", "azul", "roxo")])
