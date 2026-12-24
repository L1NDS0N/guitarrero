#!/usr/bin/env python3
"""Compõe músicas de demonstração (baião + rock) em áudio e notes.chart."""
import wave
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

SR = 44100
SCALE = [0, 2, 4, 6, 7, 9, 10]      # lídio b7, a "escala nordestina"
RES = 192


def midi(deg, root):
    return root + 12 * (deg // 7) + SCALE[deg % 7]


def tone(f, dur, partials, decay, vib=0.0):
    t = np.arange(int(dur * SR)) / SR
    ph = 2 * np.pi * f * t + vib * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t * 3)
    s = sum(np.sin(ph * k) / k ** 0.9 * np.exp(-t * decay * (1 + k * 0.12))
            for k in range(1, partials + 1) if f * k < 16000)
    env = np.minimum(1, t / 0.003) * np.minimum(1, (dur - t) / 0.015).clip(0)
    return s * env


def accordion(f, dur):
    """Palheta de sanfona: duas palhetas desafinadas e o tremor do fole."""
    t = np.arange(int(dur * SR)) / SR
    s = sum(np.sin(2 * np.pi * f * d * k * t + k) / k ** (.8 if k % 2 else 1.25)
            for d in (.9965, 1.0035) for k in range(1, 15) if f * k < 9000)
    env = np.minimum(1, t / .022) * np.minimum(1, (dur - t) / .03).clip(0)
    return s * env * (.86 + .14 * np.sin(2 * np.pi * 5.8 * t))


class Mix:
    def __init__(self, seconds):
        self.b = np.zeros((int(seconds * SR), 2))

    def add(self, t, s, gain=1.0, pan=0.0):
        i = int(t * SR)
        s = s[: max(0, len(self.b) - i)]
        self.b[i:i + len(s), 0] += s * gain * (1 - max(0, pan))
        self.b[i:i + len(s), 1] += s * gain * (1 + min(0, pan))


# Compassos de 16 semicolcheias: (posição, duração, grau da escala)
RIFF_A = [(0, 3, 0), (3, 1, 2), (4, 2, 4), (6, 2, 3), (8, 3, 2), (11, 1, 1), (12, 2, 0), (14, 2, -1)]
RIFF_B = [(0, 2, 4), (2, 1, 4), (3, 3, 6), (6, 2, 5), (8, 2, 4), (10, 1, 3), (11, 1, 2), (12, 4, 0)]
LEAD = [(i, 1, d) for i, d in enumerate([7, 6, 5, 4, 5, 6, 7, 9, 8, 7, 6, 5, 4, 3, 2, 4])]
LEAD2 = [(0, 2, 7), (2, 1, 8), (3, 1, 9), (4, 4, 11), (8, 1, 10), (9, 1, 9), (10, 1, 8), (11, 1, 7), (12, 4, 9)]
CHORDS = [0, 0, -1, 3]              # graus dos acordes do refrão


def compose(name, bpm, root, form, seed):
    rng = np.random.default_rng(seed)
    s16 = 60 / bpm / 4
    bar = s16 * 16
    m = Mix(bar * len(form) + 2.5)
    gtr = Mix(bar * len(form) + 2.5)
    ev, bs, sp, solos = [], [], [], []   # ev e bs (baixo): (tick16, dur16, grau, tipo)
    noise = rng.standard_normal(SR)
    for b, part in enumerate(form):
        t0 = b * bar
        # --- cozinha: zabumba, triângulo e, no refrão, bateria de rock
        t = np.arange(int(0.32 * SR)) / SR
        zab = np.sin(2 * np.pi * (55 * t + 6 * (1 - np.exp(-t * 28)))) * np.exp(-t * 11)
        for p in (0, 3, 8, 11):
            m.add(t0 + p * s16, zab, 0.75)
        rim = noise[:2600] * np.exp(-np.arange(2600) / 420)
        for p in (6, 14):
            m.add(t0 + p * s16, rim, 0.13, 0.2)
        if part != "I":
            for p in range(16):
                op = p % 4 == 2
                n = int((0.16 if op else 0.035) * SR)
                tt = np.arange(n) / SR
                tri = (np.sin(2 * np.pi * 5230 * tt) + .6 * np.sin(2 * np.pi * 7810 * tt)) * np.exp(-tt * (14 if op else 70))
                m.add(t0 + p * s16, tri, 0.05, -0.4)
        if part in "CS":
            sn = noise[3000:9000] * np.exp(-np.arange(6000) / 1300) + .8 * np.sin(2 * np.pi * 190 * np.arange(6000) / SR) * np.exp(-np.arange(6000) / 900)
            for p in (4, 12):
                m.add(t0 + p * s16, sn, 0.24)
            for p in range(0, 16, 2):
                h = np.diff(noise[9000:11001]) * np.exp(-np.arange(2000) / 350)
                m.add(t0 + p * s16, h, 0.05, 0.3)
        # --- baixo
        rootdeg = CHORDS[b % 4] if part in "CS" else 0
        for p, d in ((0, 3), (3, 3), (6, 2), (8, 3), (11, 3), (14, 2)):
            f = 440 * 2 ** ((midi(rootdeg + (4 if p in (6, 14) else 0), root - 24) - 69) / 12)
            m.add(t0 + p * s16, tone(f, d * s16 * .95, 6, 3), 0.26)
            bs.append((b * 16 + p, d, rootdeg + (2 if p in (6, 14) else 0), "n"))
        # --- sanfona: resfolego nos contratempos e floreio no fim da frase
        if part != "I":
            for p, d in ((2, 2), (6, 1), (7, 1), (10, 2), (14, 2)):
                for iv in (0, 2, 4):
                    f = 440 * 2 ** ((midi(rootdeg + iv, root) - 69) / 12)
                    m.add(t0 + p * s16, accordion(f, d * s16 * .9), 0.045, 0.45)
            if b % 4 == 3:
                for i, g in enumerate((9, 8, 7, 6, 7, 4)):
                    f = 440 * 2 ** ((midi(g, root) - 69) / 12)
                    m.add(t0 + (10 + i) * s16, accordion(f, s16), 0.08, 0.45)
        # --- guitarra (é o que se toca)
        if part == "I":
            pat = [(0, 8, 0, "p"), (8, 8, 4, "p")]
        elif part == "A":
            pat = [(p, d, g, "n") for p, d, g in (RIFF_A if b % 2 == 0 else RIFF_B)]
        elif part == "C":
            c = CHORDS[b % 4]
            pat = [(0, 3, c, "p"), (3, 3, c, "p"), (6, 2, c, "p"), (8, 8, c, "p")]
        else:
            pat = [(p, d, g, "n") for p, d, g in (LEAD if b % 2 == 0 else LEAD2)]
        for p, d, g, kind in pat:
            for iv in ((0, 4, 7) if kind == "p" else (0,)):
                deg = g + iv
                r = root - 12 if kind == "p" else root
                f = 440 * 2 ** ((midi(deg, r) - 69) / 12)
                gtr.add(t0 + p * s16, tone(f, d * s16 * .97, 14, 1.6, 0.25 if d >= 4 else 0),
                        0.34 if kind == "p" else 0.6)
            ev.append((b * 16 + p, d, g, kind))
        if part == "S" and (b == 0 or form[b - 1] != "S"):
            solos.append([b * 16, None])
        if part == "S" and (b + 1 == len(form) or form[b + 1] != "S"):
            solos[-1][1] = b * 16 + 16
        if b % 4 == 2:
            sp.append((b * 16, 16))
    g = np.tanh(gtr.b * 3.2) * 0.42
    k = np.hanning(9); k /= k.sum()   # "caixa" da guitarra: corta o chiado
    g = np.stack([np.convolve(g[:, c], k, "same") for c in (0, 1)], 1)
    d = int(0.017 * SR)
    g[d:, 1] = g[d:, 1] * .7 + g[:-d, 0] * .5
    out = np.tanh((m.b + g) * 0.95) * 0.9
    return out, ev, bs, sp, solos


def lane_of(g):
    return [0, 1, 2, 3, 4][(g + 1) % 5] if g >= -1 else 0


NOTES = "C C# D Eb E F F# G Ab A Bb B".split()


def chord_events(root, form):
    """Os acordes que a sanfona faz: [Events] do notes.chart, só quando muda."""
    out, last = [], None
    for b, part in enumerate(form):
        deg = CHORDS[b % 4] if part in "CS" else 0
        name = NOTES[midi(deg, root) % 12] + ("dim" if deg == 3 else "")
        if name != last:
            out.append(f'  {b * RES * 4} = E "chord {name}"')
        last = name
    return out


def make_chart(name, bpm, ev, bs, sp, solos, chords=()):
    q = RES // 4
    L = ["[Song]", "{", f'  Name = "{name}"', '  Artist = "Trio Fogueira"', "  Offset = 0",
         f"  Resolution = {RES}", "}", "[SyncTrack]", "{", "  0 = TS 4", f"  0 = B {int(bpm * 1000)}", "}",
         "[Events]", "{", *chords, "}"]
    for inst, diff, step, lanes in ((i, *d) for i in ("Single", "DoubleBass") for d in
                                    (("Expert", 1, 5), ("Hard", 2, 5), ("Medium", 4, 4), ("Easy", 8, 3))):
        L += [f"[{diff}{inst}]", "{"]
        rows = []
        for t, d, g, kind in ev if inst == "Single" else bs:
            if t % step and not (diff == "Hard" and t % 16 in (3, 11)):
                continue
            a = lane_of(g) % lanes
            fr = [a]
            if kind == "p" and diff != "Easy":
                fr = [min(a, lanes - 2), min(a, lanes - 2) + (2 if diff == "Expert" and a < 3 else 1)]
            ln = d * q - q // 2 if d >= 4 else 0
            rows += [(t * q, f"N {f} {ln}") for f in fr]
        rows += [(a * q, f"S 2 {n * q}") for a, n in sp]
        for a, b in solos if inst == "Single" else ():
            rows += [(a * q, "E solo"), (b * q, "E soloend")]
        L += [f"  {t} = {r}" for t, r in sorted(rows, key=lambda x: x[0])] + ["}"]
    return "\r\n".join(L) + "\r\n"


SONGS = [
    ("Baião do Quintal", 126, 64, "IIAAAACCCCAAAACCCCSSSSSSSSCCCCAACC", 7),
    ("Rock da Mula sem Cabeça", 148, 62, "IIAAAAAACCCCAAAACCCCSSSSSSSSSSCCCCCCAACC", 11),
    ("Coco do Lobisomem", 138, 60, "IIAAAACCCCAASSSSCCCCAACC", 21),
    ("Frevo do Saci", 164, 67, "IIAAAACCCCSSSSAAAACCCCSSSSCC", 5),
    ("Xote da Lua Cheia", 98, 62, "IIAAAACCCCAASSSSCCAA", 3),
]


def make_song(dest, name, bpm, root, form, seed):
    d = dest / name
    wav = d / "song.wav"
    if not wav.exists() or wav.stat().st_mtime < Path(__file__).stat().st_mtime:
        d.mkdir(parents=True, exist_ok=True)
        pcm, ev, bs, sp, solos = compose(name, bpm, root, form, seed)
        lrc = Path(__file__).resolve().parent.parent / "assets/lyrics" / f"{name}.lrc"
        if lrc.exists():
            (d / "lyrics.lrc").write_bytes(lrc.read_bytes())
        (d / "notes.chart").write_text(make_chart(name, bpm, ev, bs, sp, solos, chord_events(root, form)), encoding="utf-8")
        with wave.open(str(d / "song.wav"), "wb") as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes((pcm.clip(-1, 1) * 32767).astype("<i2").tobytes())
    return d


def generate(dest):
    with ProcessPoolExecutor() as ex:
        return [f.result() for f in [ex.submit(make_song, dest, *s) for s in SONGS]]
