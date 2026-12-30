#!/usr/bin/env python3
"""Trilha do menu (#190): python3 tools/trilha.py (à mão, com ffmpeg; baixa os instrumentos na primeira vez) -> web/assets/tema.mp3

Um baião em ré: o violão base bate os acordes do começo ao fim, e o resto entra em volta dele. A volta ao começo não tem emenda.
"""
import hashlib
import re

import numpy as np

import gravados as g
from common import ROOT
from violao import SR, Violao, nasala

g.SR = SR
BASE = [(60, -8), (110, -2), (160, -4), (250, -4), (420, 0), (800, 1), (1800, 5), (3500, -1), (6500, 3), (11000, 6)]      # acertado pela gravação de um violão de verdade: menos caixa, mais corda
BPM, SWING = 102, .09
S16 = 60 / BPM / 4

# Casa em cada corda, da sexta para a primeira (x é muda)
CHORD = {"D": "x00232", "D9": "x00230", "C": "x32010", "C9": "x32030", "G": "320033", "A7": "x02020", "Em": "022000", "G/B": "x20033", "A4": "x02230"}
LOW = {"D": (5, 4), "D9": (4, 5), "C": (5, 4), "C9": (5, 4), "G": (6, 4), "A7": (5, 6), "Em": (6, 5), "G/B": (5, 4), "A4": (5, 6)}
BASS = {"D": (38, 45), "D9": (38, 45), "C": (36, 43), "C9": (36, 43), "G": (43, 38), "A7": (45, 40), "Em": (40, 47), "G/B": (47, 43), "A4": (45, 40)}

# A mão direita não para: desce nas posições pares, sobe nas ímpares. b: só o baixo; número: a batida, com a força; x: corda presa; ~: só de raspão nas agudas
MAO = ["0:b.84 2:.42 3:.7 4:.36 5:~.28 6:.76 7:~.34 8:b.62 10:.4 11:.64 12:x.6 13:~.3 14:.66 15:~.38",
       "0:b.8 2:.38 3:.72 4:.4 6:.78 7:~.32 8:b.6 9:~.24 10:.44 11:.68 12:.34 13:~.28 14:.7 15:.4"]
VIRADA = "0:b.86 2:.42 3:.74 4:.4 5:~.28 6:.8 7:~.34 8:b.62 10:.5 11:.7 12:x.62 13:.5 14:.78 15:.56"
LEVE = "0:b.66 2:.34 3:.5 6:.52 7:~.26 8:b.5 10:.32 11:.48 14:.5 15:~.28"

# compasso: acordes (posição, acorde); viola (posição:corda.casa, + junta outra corda, >casa~n é ligado n semicolcheias depois, ! acento)
MUSIC = [
    ([(0, "D")], ""),                                              # 0: o violão base sozinho
    ([(0, "D9"), (8, "D")], "12:1.0 14:1.2"),
    ([(0, "D")], "0:1.5! 3:1.7 6:1.8>7~1 9:1.5 11:1.2 14:1.4"),      # 2: primeira parte
    ([(0, "D")], "0:1.5! 6:1.2 8:1.0 11:2.3!"),
    ([(0, "C")], "2:1.3 3:1.5 6:1.8! 9:1.7 11:1.5 14:1.3"),
    ([(0, "G"), (8, "D")], "0:1.3! 3:1.2>0~1 6:2.3 8:1.2!"),
    ([(0, "D")], "3:1.5+2.7 6:1.7+2.8! 9:1.5+2.7 12:1.2+2.3 14:1.5+2.7"),
    ([(0, "C9")], "0:1.8+2.10! 3:1.7+2.8 6:1.8+2.10! 10:1.7+2.8 12:1.3+2.5"),
    ([(0, "G"), (8, "D")], "0:1.7+2.8! 3:1.5+2.7 6:1.3+2.5 8:1.2+2.3!"),
    ([(0, "D9"), (8, "D")], "10:1.2 11:1.4 13:1.5 14:1.7"),
    ([(0, "C")], "0:1.10! 3:1.8 6:1.7 8:1.8>7~1 11:1.5 14:1.3"),
    ([(0, "G"), (8, "Em")], "0:1.7! 3:1.5>3~1 6:1.2 8:1.3! 11:1.2 14:1.0"),
    ([(0, "C"), (8, "G/B")], "0:1.0+2.1! 3:1.3+2.5 6:1.0+2.1 8:1.3+2.3!"),
    ([(0, "A4"), (8, "A7")], "0:1.5! 3:1.3 6:1.0! 8:2.5 10:1.0 11:2.3 13:2.2 14:2.0"),
    ([(0, "Em")], "0:2.0!"),                                         # 14: respiro, o violão de náilon vem para a frente
    ([(0, "C9")], ""),
    ([(0, "G")], ""),
    ([(0, "D9"), (8, "D")], "11:1.0 13:1.2 14:1.4"),
    ([(0, "D")], "0:1.5! 2:1.2 3:1.5 6:1.8>7~1 9:1.5 11:1.4 14:1.2"),      # 18: a primeira parte de novo, mais solta
    ([(0, "D")], "0:1.0! 3:1.2 6:2.3 8:1.2>0~1 11:2.3!"),
    ([(0, "C")], "2:1.0 3:1.3 6:1.5! 8:1.8 10:1.7 11:1.5 14:1.3"),
    ([(0, "G"), (8, "D")], "0:1.7! 3:1.5>3~1 6:1.0 8:1.2! 14:1.5"),
    ([(0, "G")], "0:1.7+2.8! 3:1.7+2.8 6:1.10+2.12! 10:1.7+2.8 14:1.5+2.7"),      # 22: a parte alta
    ([(0, "D")], "0:1.5+2.7! 6:1.2+2.3 8:1.5+2.7 11:1.7+2.8 14:1.10+2.10"),
    ([(0, "Em")], "0:1.12+2.12! 3:1.10+2.12 6:1.7+2.8! 10:1.3+2.5 12:1.7+2.8"),
    ([(0, "A4"), (8, "A7")], "0:1.10+2.10! 3:1.9+2.10 6:1.7+2.8 8:1.5+2.5! 11:1.3+2.2 14:1.5+2.5"),
    ([(0, "D")], "0:1.10! 3:1.8 6:1.7 8:1.5! 11:1.2 14:1.5"),
    ([(0, "C9")], "0:1.8+2.10! 6:1.7+2.8 10:1.8+2.10 12:1.7+2.8 14:1.3+2.5"),
    ([(0, "G"), (8, "D")], "0:1.7+2.8! 3:1.5+2.7 6:1.3+2.5 8:1.2+2.3!"),
    ([(0, "D9"), (8, "D")], "6:2.3 8:1.0 10:1.2 12:1.5!"),
    ([(0, "D"), (8, "C")], "0:1.2+2.3! 3:1.2+2.3 6:1.5+2.7! 8:1.3+2.5! 11:1.0+2.1"),      # 30: pergunta e resposta, no balanço do rock de estrada
    ([(0, "G"), (8, "D")], "0:1.3+2.3! 3:1.3+2.3 6:1.0 8:1.2+2.3!"),
    ([(0, "D"), (8, "C")], "0:1.2+2.3! 3:1.5+2.7 6:1.7+2.8! 8:1.8+2.10! 11:1.7+2.8 14:1.3+2.5"),
    ([(0, "G"), (8, "A7")], "0:1.7+2.8! 3:1.3+2.3 8:1.5! 10:1.3 11:1.0 13:2.2 14:2.5"),
    ([(0, "C")], "0:1.8! 3:1.7 6:1.5 8:1.3! 11:1.5 14:1.7"),        # 34: o fecho
    ([(0, "G"), (8, "Em")], "0:1.7! 3:1.5>3~1 6:1.2 8:1.3! 11:1.2 14:1.0"),
    ([(0, "C"), (8, "G/B")], "0:1.0+2.1! 3:1.3+2.5 6:1.0+2.1 8:1.3+2.3!"),
    ([(0, "A4"), (8, "A7")], "0:1.5! 3:1.3 6:1.0! 8:2.5 10:2.2 11:2.0 14:2.2"),
    ([(0, "D")], "0:2.3!"),                                          # 38: baixa, e volta ao começo
    ([(0, "C9"), (8, "A7")], ""),
]
BARS = len(MUSIC)
LOOP = round(BARS * 16 * S16 * SR)                                  # em amostras: a volta é exata
CALMO = (14, 15, 16, 17, 38)                                       # compassos em que a mão alivia


def frets(name):
    return {6 - i: None if c == "x" else int(c) for i, c in enumerate(CHORD[name])}


def at(bar, pos):
    return .35 + (bar * 16 + pos + (SWING if pos == int(pos) and int(pos) % 2 else 0)) * S16


def chord_at(chords, pos):
    return [c for p, c in chords if p <= pos][-1]


def base(sec):
    """O violão base: baixo no polegar, acorde inteiro na palheta."""
    v = Violao(sec, "aco", 21, LOOP / SR)
    was = MUSIC[-1][0][-1][1]
    for b, (chords, _) in enumerate(MUSIC):
        for p, c in chords:
            if was != c:                                   # a mão esquerda solta o acorde um pouco antes e pousa no outro: cala as cordas presas e raspa de leve
                old, new = frets(was), frets(c)
                move = [s for s in old if old[s] != new[s]]
                v.solta(at(b, p) - .035, [s for s in move if old[s]], .02)
                v.solta(at(b, p) - .004, [s for s in move if not old[s]], .012)
                for s in move[:3]:
                    v.nota(at(b, p) - .024 + .006 * v.r.random(), s, 0, .1 + .06 * v.r.random(), "x")
            was = c
        for word in (LEVE if b in CALMO else VIRADA if b % 4 == 1 or b == BARS - 1 else MAO[b % 2]).split():
            pos, how = re.fullmatch(r"(\d+):(.*)", word).groups()
            pos, f, c = int(pos), float(re.sub(r"[bx~]", "", how)), chord_at(chords, int(pos))
            t, fr = at(b, pos), frets(c)
            if how[0] == "b":
                s = LOW[c][0 if pos == 0 or len(chords) > 1 else 1]
                if fr[s] is None:
                    s = LOW[c][0]
                v.nota(t + v.lean(t) + v.r.normal(0, .002), s, fr[s], f + v.feel(t))
                if f > .7 and s - 1 > 3:                           # a palheta quase sempre leva a corda de baixo junto
                    v.nota(t + v.lean(t) + .012, s - 1, fr[s - 1], f * .6)
            elif how[0] == "x":
                v.solta(t - .006, (6, 5, 4, 3, 2, 1), .03)
                v.batida(t, {s: 0 for s in (5, 4, 3, 2, 1)}, f, how="x")
            else:
                v.batida(t, fr, f, up=pos % 2 == 1, strings=(3, 2, 1) if how[0] == "~" else (4, 3, 2, 1) if f < .6 or pos % 2 else None)
    return v.som()


def viola(sec):
    """A melodia, em cordas de aço de verdade, uma de cada vez: sem a corda irmã em oitava, que é o que lembrava cítara."""
    v = Violao(sec, "aco", 77, LOOP / SR)
    for b, (_, tune) in enumerate(MUSIC):
        for word in tune.split():
            pos, notes = word.split(":")
            t = at(b, int(pos))
            t += v.lean(t) + .006
            for k, note in enumerate(notes.rstrip("!").split("+")):
                s, f, to, dt = re.fullmatch(r"(\d)\.(\d+)(?:>(\d+)~([\d.]+))?", note).groups()
                f0 = (.64 if "!" in notes else .52) - .1 * k + v.r.normal(0, .025)
                v.nota(t + .009 * k, int(s), int(f), f0)
                if to:
                    v.nota(t + float(dt) * S16, int(s), int(to), f0 * .8, "l")
                last = t
            v.solta(last + 1.5, [int(n[0]) for n in re.findall(r"\d\.", notes)], .12)
    v.ev = [e for i, e in enumerate(v.ev) if e[4] != "calar" or not any(o[1] == e[1] and o[4] != "calar" and e[0] - 1.5 < o[0] - 1e-6 <= e[0] and o[0] > e[0] - 1.49 for o in v.ev)]
    return v.som()


def dedilhado(sec):
    """Segundo violão, de náilon, nos dedos: enche o meio bem atrás e, no respiro, vem para a frente."""
    v = Violao(sec, "nailon", 33, LOOP / SR)
    for b in [*range(6, 14), *range(14, 18), *range(22, 38)]:
        near = 14 <= b < 18
        for pos, s in ((0, 0), (2, 3), (3, 2), (4, 1), (6, 3), (7, 2), (8, 4), (10, 2), (11, 1), (13, 3), (14, 2), (15, 1)) if near else ((0, 4), (2, 3), (3, 2), (5, 3), (6, 1), (8, 4), (10, 3), (11, 2), (13, 3), (14, 1)):
            t, c = at(b, pos), chord_at(MUSIC[b][0], pos)
            fr = frets(c)
            s = s or LOW[c][0]
            if fr[s] is not None:
                v.nota(t + v.lean(t) + v.r.normal(0, .004), s, fr[s], (.4 if pos % 8 else .52) + (.14 if near else 0) + (.1 if near and s == 1 else 0) + v.feel(t))
    return v.som()


def baixo(sec):
    out, r = g.Track(sec), np.random.default_rng(3)

    def note(n, v, long, t):
        x, b = g.baixo(n - 12, v)
        n = n - 12
        y = g.play(x, np.full(int((long + .06) * SR), 2 ** ((n - b) / 12)))
        y *= np.clip((len(y) - np.arange(len(y))) / (.06 * SR), 0, 1)
        out.put(y / g.level(x) * .1 * v, t + r.normal(0, .004))
    for b in [*range(2, 14), *range(16, BARS - 2)]:
        for pos, k, v, n in ((0, 0, .9, 2.8), (3, 0, .62, 4.4), (8, 1, .78, 2.8), (11, 0, .6, 4)):
            c = chord_at(MUSIC[b][0], pos)
            note(BASS[c][0 if len(MUSIC[b][0]) > 1 else k], v, S16 * n, at(b, pos))
        if b % 4 == 1:                                             # anda até o compasso seguinte
            note(BASS[MUSIC[(b + 1) % BARS][0][0][1]][1], .5, S16 * 1.8, at(b, 14))
    note(38, .8, S16 * 7, at(BARS - 2, 0))
    return out.x


def cajon(sec):
    """Cajón tocado leve, com a palma e as pontas dos dedos, e o triângulo de longe."""
    out, tri, r = g.Track(sec), g.Track(sec), np.random.default_rng(7)

    def hit(kind, force, t, v):
        x = g.sample("vcsl", f"Idiophones/Struck Idiophones/Cajon/Cajon_{kind}_{force}_rr{g.take(kind + force, 2)}.wav")
        y = g.play(x, np.full(int(.8 * SR), 2 ** (r.normal(0, .2) / 12)))
        out.put(y / g.level(x, .06) * .16 * v * r.uniform(.88, 1.08), t + r.normal(0, .005))
    for b in range(2, BARS):
        calm = b in CALMO or b == BARS - 1
        for pos, how in {0: "g.9", 3: "g.7", 6: "q.34", 8: "g.62", 11: "g.72", 14: "q.42", 2: "p.14", 4: "p.24", 7: "p.2", 10: "p.15", 12: "p.26", 15: "p.2"}.items():
            v = float(how[1:])
            if calm and (how[0] == "g" and pos or how[0] == "q"):
                continue
            hit(*{"g": ("hit3", "mp"), "q": ("hit1", "f"), "p": ("hit1", "mp")}[how[0]], at(b, pos), v * (.7 if calm else 1))
        if b in (5, 13, 17, 21, 29, 33, 37):                       # repique que chama a parte seguinte
            for pos, v in ((12, .26), (13, .3), (14, .44), (15, .36)):
                hit("hit1", "f", at(b, pos), v)
        if 6 <= b < 14 or 18 <= b < BARS - 2:
            for pos in range(0, 16, 2):
                loud = pos % 4 == 2
                x = g.sample("vcsl", "Idiophones/Struck Idiophones/Triangles/Triangle3_Hit%s_v2_rr%d_Mid.wav" % ("" if loud else "FM", g.take("tri", 2)))
                n = int((S16 * 1.8 if loud else .07) * SR)
                y = x[:n] / np.abs(x).max() * np.linspace(1, 0, min(n, len(x))) ** .7
                tri.put(y, at(b, pos) + r.normal(0, .004), (1. if loud else .45) * r.uniform(.8, 1.1))
    return out.x, tri.x


def microfones(x):
    """O violão de perto, com dois microfones: um na boca, mais cheio, e um no braço, com mais dedo."""
    n = len(x)
    boca = g.tone(x, [(60, -4), (110, 1), (220, 1), (500, 0), (2000, -1), (6000, -2)])
    braco = g.tone(x, [(60, -10), (110, -4), (220, -2), (500, 0), (2000, 2), (6000, 3)])
    k = int(.00055 * SR)                                           # o som chega ao braço uns 19 cm depois
    braco = np.concatenate([np.zeros(k), braco[:n - k]])
    a, b = .86, .5
    return np.stack([a * boca + b * braco, b * boca + a * braco])


def eq(y, curve):
    return np.stack([g.tone(c, curve) for c in y])


def loud(x):
    y = eq(x, [(40, -20), (100, -4), (400, 0), (2000, 3), (8000, 4)])
    p = (y[:, :y.shape[1] // 4800 * 4800].reshape(2, -1, 4800) ** 2).mean((0, 2))
    return 10 * np.log10(p[p > p.max() * 1e-3].mean())


def finish(x):
    """Volta sobre si mesma: o que sobra do fim soa por cima do começo. O acerto final é feito com três voltas seguidas, e fica a do meio."""
    y = np.zeros((2, LOOP))
    for i in range(0, x.shape[1], LOOP):
        part = x[:, i:i + LOOP]
        y[:, :part.shape[1]] += part
    y = np.tile(np.roll(y, -int((at(0, 0) - .06) * SR), 1), 3)
    y = eq(y, [(30, -30), (45, -6), (70, 0), (1000, 0), (12000, 1), (17000, 0)])
    y = g.squeeze(y, .45, 1.5, .03, .25)
    return g.ceiling(y * 10 ** ((-17 - loud(y)) / 20), .87)[:, LOOP:2 * LOOP]


def render():
    sec = LOOP / SR + 5
    caj, tri = cajon(sec)
    raw = {"base": base(sec), "viola": viola(sec), "dedilhado": dedilhado(sec), "baixo": baixo(sec), "cajon": caj, "triangulo": tri}
    # canal: (volume em relação ao violão base, em dB; lugar na sala; quanto da sala; timbre)
    mesa = {
        "base": (0, (2.3, 1.7, 1.), .55, BASE),
        "viola": (-4, (1.7, 1.5, 1.05), .8, [(150, -18), (300, -2), (800, 0), (2500, -2), (5000, -4), (10000, -6)]),
        "dedilhado": (-6.5, (3.5, 1.5, 1.), .9, [(80, -14), (160, -4), (400, 0), (3000, 0), (8000, 0)]),
        "baixo": (-8, (2.6, 1.4, .8), .15, [(32, -30), (50, 0), (120, 1), (400, -3), (1000, -2), (4000, -10)]),
        "cajon": (-11, (2.9, 1.2, .5), .7, [(40, -12), (65, 0), (120, 1), (300, -3), (1500, 0), (5000, 0), (9000, -2)]),
        "triangulo": (-22, (3.4, .9, 1.5), 1., [(500, -20), (2000, 0), (7000, -2), (12000, -8)]),
    }
    out, stems = 0, {}
    for k, x in raw.items():
        db, pos, wet, curve = mesa[k]
        x = g.tone(x, curve)
        y = nasala(x, pos, wet)
        if k == "base":
            y += microfones(x) - x                                 # o direto sai dos dois microfones de perto; a sala fica
        stems[k] = y * 10 ** ((-20 + db - loud(y)) / 20)
        out = out + stems[k]
    return finish(out), stems


if __name__ == "__main__":
    x, _ = render()
    dst, spare = ROOT / "web/assets/tema.mp3", int(.3 * SR)         # sobra dos dois lados da volta: SPARE em web/js/sound.js e DeviceTheme.java
    g.save(np.concatenate([x[:, -spare:], x, x[:, :spare]], 1), dst)
    data = dst.read_bytes()
    print(f"  volta de {LOOP / SR:.4f} s; em DeviceTheme.java: SIZE = {len(data)}, SUM = {hashlib.sha256(data).hexdigest()}")
