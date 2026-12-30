#!/usr/bin/env python3
"""Sons do fim da partida (#100, #188), só na web e no Android: python3 tools/end_sfx.py (à mão, com ffmpeg) -> web/assets/fim.mp3 e cem.mp3

Composição da casa, com instrumentos gravados (gravados.py): guitarras em acordes cheios, uma de cada lado, e outra limpa no meio, com chorus e eco;
por baixo, sanfona, zabumba e triângulo. fim fecha a música; cem, dos 100%, sobe mais e tem o rojão de São João, que é sintetizado aqui.
O Android os guarda abertos na memória, no SoundPool: cada um em até 5,9 s (LIMIT). O PS1 não leva estes dois.
"""
import sys

import numpy as np

import gravados as g
from common import ROOT

SR = g.SR
LIMIT = 5.9
rng = np.random.default_rng(24)

# Acorde: o corpo, que vai para o drive (fundamental, quinta, oitava e, de leve, a terça), e o desenho aberto da guitarra limpa
CHORDS = {
    "D": ((38, 45, 50, 57, 66), (62, 66, 69, 74)),
    "C": ((36, 43, 48, 55, 64), (60, 64, 67, 72)),
    "G": ((43, 50, 55, 59), (59, 62, 67, 71)),
    "Bb": ((34, 46, 53, 58, 62), (58, 62, 65, 70)),
    "D+": ((38, 45, 50, 57, 62, 66), (62, 66, 69, 74, 78)),
}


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


def strum(track, notes, at, sec, vel, up=False, gap=.007, slide=0):
    """Um acorde, corda por corda, na ordem da mão. slide: chega de tantos semitons abaixo."""
    for k, n in enumerate(sorted(notes, reverse=up)):
        bends = [(0, -slide, .004), (.05, 0, .07)] if slide else ()
        soft = .55 if n >= 62 and vel > .7 and len(notes) > 4 and min(notes) < 48 else 1         # a terça mais fraca: no drive ela embola
        track.put(g.pluck(g.emily(n, vel), n, vel * soft, sec, bends, fade=.05), at + k * gap + abs(rng.normal(0, .002)))


def sanfona(track, notes, at, sec, vel):
    """Palheta gravada de gaita, em dois registros quase afinados, como os da sanfona, e sem o vibrato."""
    for n in notes:
        for cents, v in ((-6, .6), (7, .6), (1200, .28)):
            track.put(g.blow(n + cents / 100, vel * v / len(notes) ** .6, sec, "Normal", attack=.02, tail=.1), at)


def hit(track, name, at, vol, sec=2., ratio=1.):
    x = g.sample("vcsl", name)
    track.put(g.play(x, np.full(int(sec * SR), ratio)) / np.abs(x).max() * vol, at + rng.normal(0, .002))


def zabumba(track, at, vol):
    hit(track, "Membranophones/Struck Membranophones/Bass Drum 1/BDrumNew_hit_v5_rr%d_Sum.wav" % g.take("zab", 2), at, vol, .9, 1.12)


def bacalhau(track, at, vol):
    hit(track, "Membranophones/Struck Membranophones/Frame Drum/HDrumS_HitMuted_v3_rr%d_Sum.wav" % g.take("bac", 2), at, vol, .3, 1.5)


def triangulo(track, at, vol, open_=False):
    hit(track, "Idiophones/Struck Idiophones/Triangles/Triangle3_Hit%s_v2_rr%d_Mid.wav" % ("" if open_ else "FM", g.take("tri", 2)), at, vol, 2.2 if open_ else .25)


def tocar(hits, q, sec, lead=(), boom=0.):
    """hits: [(posição, acorde, duração em q, força)], o último é o acorde que fica. lead: passagens da guitarra limpa, em terças e sextas."""
    left, right, clean, low, sanf, drums, iron = (g.Track(sec) for _ in range(7))
    last = hits[-1][0] * q
    for pos, name, n, v in hits:
        body, top = CHORDS[name]
        at, end = pos * q, pos * q == last
        dur = sec - at - .1 if end else n * q * .94
        for side in (left, right):                                                              # dobradas de verdade: outra gravação e outra mão de cada lado
            strum(side, body, at + abs(rng.normal(0, .004)), dur, v, slide=2 if end else 0)
        strum(clean, top, at + .006, dur, v * .85, up=pos % 2 == 1, gap=.016 if end else .008)
        note = body[0]
        low.put(g.pluck(g.baixo(note, v), note, v, min(dur, 1.8), fade=.08), at)
        sanfona(sanf, top[:3], at, min(dur, sec - at - .5), .9 if end else .7)
    for pos, notes, n, v in lead:
        strum(clean, notes, pos * q, n * q, v, gap=.004)
    for k in range(int(hits[-1][0])):                                                           # baião: zabumba no 1 e no 'a' do 1, bacalhau respondendo, triângulo por cima
        if k % 8 in (0, 3, 6):
            zabumba(drums, k * q, .8 if k % 8 == 0 else .6)
        if k % 8 in (4, 7):
            bacalhau(drums, k * q, .3)
        triangulo(iron, k * q, .16 if k % 4 == 2 else .09, k % 4 == 2)
    zabumba(drums, last, 1.)
    triangulo(iron, last, .24, True)
    if boom:
        for k in range(16):                                                                     # repique no acorde que fica
            triangulo(iron, last + q * 2 + k * .07, .06 + .006 * k)
        triangulo(iron, last + q * 2 + 16 * .07, .26, True)

    out = np.zeros((2, int(sec * SR)))
    for x, p in ((left.x, -.86), (right.x, .86)):
        y = g.drive(g.squeeze(x, .1, 4., .004, .2), 4.2 if p < 0 else 3.7)
        out += g.pan(y, p) * .3
    lead_ = g.tone(g.squeeze(clean.x, .1, 3.), [(90, -20), (200, -3), (500, 0), (2000, 3), (4500, 8), (8000, 7), (14000, 0)])
    lead_ = g.chorus(lead_)
    out += lead_ * .5
    out += g.echo(lead_, q * 3, .36) * .5
    bed = g.pan(g.tone(low.x, [(35, -20), (55, 0), (200, 0), (900, 2), (4000, -12)]), 0) * .55
    bed += g.wide(g.tone(sanf.x, [(150, -20), (350, 0), (1500, 0), (3500, -6), (8000, -16)]), 13, .7) * .17
    bed += g.pan(g.tone(drums.x, [(35, -10), (70, 2), (200, 0), (2000, 3), (8000, 0)]), .05) * .42
    bed += g.pan(iron.x, .4) * .3
    wet = g.room(out * .8 + bed * .35, 1.7, 7500, .02)
    out = out + bed + wet * .42
    if boom:
        r = rocket()
        for at, v, p in ((last - .66, .34, .45), (last + .75, .24, -.6)):
            y = np.zeros(int(sec * SR))
            put(y, r, at, v)
            y = g.wide(y, 17, .5) * [[1 - max(0, p)], [1 + min(0, p)]]
            out += y + g.room(y, 1.7, 7500, .02) * .5
    out = g.tone(out, [(35, -8), (70, -4), (150, -2.5), (300, -1), (800, 0), (2000, 3.5), (5000, 5), (9000, 4), (15000, 0)])      # menos peso e mais brilho: sai no alto-falante do celular
    out = g.squeeze(out / np.abs(out).max(), .4, 2.4, .008, .2)
    out = out / np.abs(out).max() * 1.5
    out = g.ceiling(out, .84)
    n = int(.9 * SR)
    out[:, -n:] *= np.linspace(1, 0, n) ** 1.6
    return out


def fim():
    return tocar([(0, "D", 3, .8), (3, "C", 3, .75), (6, "G", 2, .85), (8, "D+", 0, .95)], .128, 4.1,
                 [(4.5, (64, 67), .5, .5), (5, (66, 69), 1, .6), (7, (67, 71), 1, .7)])


def cem():
    return tocar([(0, "D", 3, .8), (3, "C", 3, .75), (6, "G", 2, .85), (8, "Bb", 3, .85), (11, "C", 3, .9), (14, "D+", 0, .97)], .118, 5.8,
                 [(5, (66, 69), 1, .6), (10, (65, 70), 1, .65), (12.5, (67, 72), .5, .6), (13, (69, 74), 1, .75), (18, (74, 78), 1.5, .55), (19.5, (76, 79), 1.5, .55), (21, (78, 81), 6, .65)], 1.)


if __name__ == "__main__":
    dst = sys.argv[1] if len(sys.argv) > 1 else ROOT / "web/assets"
    for name, make in (("fim", fim), ("cem", cem)):
        x = make()
        assert x.shape[1] / SR <= LIMIT
        g.save(x, f"{dst}/{name}.mp3", kbps=96)
        mid, side = x.mean(0), (x[0] - x[1]) / 2
        print(f"  {name}: {x.shape[1] / SR:.2f}s, lados {np.std(side) / np.std(mid):.2f} do meio, pico {np.abs(x).max():.2f}")
