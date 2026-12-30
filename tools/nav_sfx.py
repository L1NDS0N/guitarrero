#!/usr/bin/env python3
"""Sons de navegação dos menus (#189), só na web e no Android: python3 tools/nav_sfx.py [pasta] (à mão, com ffmpeg) -> web/assets/nav/*.mp3

Uma família só: corda abafada, corda solta e aguda como harmônico, batida de mão no couro, seca como madeira, e triângulo, tudo gravado em CC0 (gravados.py):
a guitarra é a Emilyguitar, da Karoryfer; o couro, o bumbo e o triângulo são da VCSL, da Versilian Studios.
Todos na mesma escala do baião, em Ré: o que entra sobe, o que volta desce, e o que não pode é só o abafado. Os que mais se repetem têm variações.
"""
import sys
from pathlib import Path

import numpy as np

import gravados as g
from common import ROOT

SR = g.SR
FRAME = "Membranophones/Struck Membranophones/Frame Drum/HDrumS_HitMuted_v3_rr%d_Sum.wav"
DRUM = "Membranophones/Struck Membranophones/Bass Drum 1/BDrumNew_hit_v5_rr%d_Sum.wav"
IRON = "Idiophones/Struck Idiophones/Triangles/Triangle3_Hit%s_v2_rr%d_Mid.wav"


def mute(note, vel, sec=.1):
    """Corda abafada com a palma: o ataque inteiro, e a corda morre logo, primeiro no agudo."""
    y = g.pluck(g.emily(note, vel), note, vel, sec * 2.2, fade=.02)
    t = np.arange(len(y)) / SR
    dark = g.tone(y, [(80, -6), (200, 0), (900, 0), (2200, -14), (6000, -30)])
    return (y * np.exp(-t / .012) * .6 + dark * np.exp(-t / (sec / 2.2))) * 1.25


def ring(note, vel, sec, bends=()):
    """Corda solta, com o corpo de lado: sobra o brilho, como num harmônico."""
    y = g.pluck(g.emily(note, vel), note, vel, sec, bends, fade=sec * .5)
    return g.tone(y, [(150, -16), (500, -3), (1400, 2), (4000, 3), (9000, -6)]) * np.exp(-np.arange(len(y)) / SR / (sec * .55))


def hit(name, vol, sec, ratio, curve):
    x = g.sample("vcsl", name)
    y = g.play(x, np.full(int(sec * SR), ratio))
    y = g.tone(y / np.abs(x).max(), curve)
    n = min(len(y), int(.3 * sec * SR))
    y[len(y) - n:] *= np.linspace(1, 0, n) ** 2
    return y * vol


def wood(vol, ratio=2.6):
    return hit(FRAME % g.take("couro", 2), vol, .09, ratio, [(150, -24), (400, -4), (900, 3), (2400, 3), (6000, -4), (12000, -18)])


def iron(vol, open_=False, sec=.16):
    return hit(IRON % ("" if open_ else "FM", g.take("ferro", 2)), vol, sec, 1., [(500, -30), (2500, -2), (9000, 0)])


def mix(sec, parts, air=.1, size=.35):
    """parts: [(som, quando, volume, lado)]. air: o quanto de sala; o mesmo quarto para todos."""
    out = np.zeros((2, int(sec * SR)))
    for y, at, vol, side in parts:
        i = int(at * SR)
        y = y[:max(0, out.shape[1] - i)]
        out[:, i:i + len(y)] += g.pan(y, side) * vol
    out += g.room(out, size, 5200, .004) * air
    n = int(min(.12, sec * .35) * SR)
    out[:, -n:] *= np.linspace(1, 0, n) ** 2
    return out


D, E, FS, G, A, B, C = 62, 64, 66, 67, 69, 71, 72
# nome: (volume de pico, som). O volume é o do arquivo: o jogo toca todos igual, e a escada entre eles mora aqui
SOUNDS = {
    # selecionar: de leve, porque é o que mais se ouve
    "passa1": (.16, lambda: mix(.13, [(mute(D, .5, .06), 0, 1, -.1), (wood(.03), 0, 1, .1)])),
    "passa2": (.15, lambda: mix(.13, [(mute(E, .45, .06), 0, 1, .05), (wood(.03, 2.8), 0, 1, -.1)])),
    "passa3": (.16, lambda: mix(.13, [(mute(D, .55, .055), 0, 1, 0), (wood(.03, 2.4), 0, 1, .1)])),
    # clicar e entrar, em duas alturas; voltar é o mesmo caminho, descendo
    "entra1": (.34, lambda: mix(.34, [(wood(.12), 0, 1, 0), (mute(D, .7), 0, 1, -.15), (ring(A, .7, .28), .045, .9, .15)])),
    "entra2": (.34, lambda: mix(.34, [(wood(.12, 2.4), 0, 1, 0), (mute(D, .65), 0, 1, -.15), (ring(B, .65, .28), .05, .9, .15)])),
    "volta1": (.28, lambda: mix(.3, [(wood(.1, 2.1), 0, 1, 0), (mute(A, .6), 0, .9, .15), (mute(D, .65, .16), .055, 1.1, -.15)])),
    "volta2": (.28, lambda: mix(.3, [(wood(.1, 2.2), 0, 1, 0), (mute(G, .6), 0, .9, .15), (mute(D, .6, .16), .06, 1.1, -.15)])),
    # a janela que abre, e a que fecha
    "abre": (.32, lambda: mix(.6, [(wood(.09, 1.9), 0, 1, 0), (ring(D, .55, .4), 0, .8, -.3), (ring(A, .55, .42), .05, .8, 0), (ring(D + 12, .6, .48), .1, .9, .3), (iron(.05), .1, 1, .4)], .16)),
    "fecha": (.26, lambda: mix(.34, [(ring(A, .5, .16), 0, .7, .2), (mute(D, .6, .14), .05, 1, -.15), (wood(.12, 1.7), .1, 1, 0)])),
    # os recados: a pergunta fica no ar, o certo resolve, o erro cai
    "pergunta": (.34, lambda: mix(.75, [(mute(G, .6), 0, .9, -.2), (ring(G, .6, .3), 0, .6, -.2), (ring(C, .65, .62), .13, 1, .2), (ring(E, .45, .62), .13, .5, -.1)], .16)),
    "certo": (.36, lambda: mix(.95, [(ring(D, .6, .4), 0, .8, -.3), (ring(FS, .6, .4), .065, .8, -.1), (ring(A, .65, .5), .13, .9, .1), (ring(D + 12, .75, .75), .195, 1, .3), (iron(.09, True, .7), .195, 1, .4)], .18)),
    "erro": (.36, lambda: mix(.5, [(mute(48, .8, .13), 0, 1, -.1), (wood(.12, 1.4), 0, 1, 0), (mute(45, .85, .22), .13, 1.2, .1), (wood(.14, 1.2), .13, 1, 0)], .08)),
    # ajustes: trocar de aba ou de valor, ligar (o dedo bate na corda e a nota sobe) e desligar (solta, e ela desce)
    "muda1": (.24, lambda: mix(.22, [(ring(A, .5, .18), 0, 1, .1), (wood(.05, 3), 0, 1, -.1)])),
    "muda2": (.24, lambda: mix(.22, [(ring(B, .5, .18), 0, 1, .1), (wood(.05, 3.1), 0, 1, -.1)])),
    "liga": (.3, lambda: mix(.36, [(ring(D, .65, .32, [(.07, 5, .008)]), 0, 1, 0), (wood(.08), .07, 1, 0)])),
    "desliga": (.26, lambda: mix(.32, [(ring(G, .6, .24, [(.07, -5, .008)]), 0, 1, 0), (wood(.08, 1.8), .07, 1, 0)])),
    # não pode: duas batidas mortas, sem nota
    "nao": (.26, lambda: mix(.26, [(mute(43, .6, .045), 0, 1, 0), (wood(.12, 1.5), 0, 1, -.1), (mute(43, .7, .05), .085, 1, 0), (wood(.13, 1.35), .085, 1, .1)], .05)),
}


def start():
    """A largada: o acorde que sobe corda por corda, o couro grave embaixo e o triângulo aberto, que morre na entrada da praça."""
    parts = [(hit(DRUM % 1, .5, .8, 1.12, [(40, 0), (3000, 0), (8000, -10)]), .19, 1, 0), (wood(.12, 2.), 0, 1, 0), (iron(.12, True, 1.4), .19, 1, .45)]
    for i, n in enumerate((38, 45, 50, 57, 62, 66, 69, 74)):
        y = g.pluck(g.emily(n, .75), n, .75, 1.7, [(0, -2, .001), (.1, 0, .09)] if n > 60 else (), fade=.7)
        parts.append((g.tone(y, [(70, -4), (200, 0), (3000, 3), (9000, -4)]), .028 * i, .8, (i - 3.5) / 7))
    return mix(1.9, parts, .22, 1.1)


SOUNDS["largada"] = (.5, start)


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "web/assets/nav"
    out.mkdir(parents=True, exist_ok=True)
    for name, (top, make) in SOUNDS.items():
        g.rng, g.turn = np.random.default_rng(sum(map(ord, name)) + 189), {}       # cada um sai igual, com ou sem os outros
        x = make()
        x = g.tone(x, [(60, -30), (110, -3), (180, 0), (12000, 0), (16000, -12)])
        x = x / np.abs(x).max() * top
        first = int(np.argmax(np.abs(x).max(0) > .02 * top))
        x = x[:, max(0, first - 30):]
        g.save(x, out / f"{name}.mp3", kbps=64)
        k = x.shape[1] / SR
        print(f"{name:9s} {k * 1000:5.0f} ms  pico {top:.2f}  média {20 * np.log10(np.sqrt((x ** 2).mean())):6.1f} dB  {(out / f'{name}.mp3').stat().st_size} bytes")


if __name__ == "__main__":
    main()
