#!/usr/bin/env python3
"""Banco de provas do ouvido (web/js/ear.js): bandas com a resposta conhecida, para medir as notas e ajustar os pesos. À mão.

  ear_fit.py PASTA            faz 24 músicas (8 estilos, 3 de cada), separa os instrumentos e mede as notas
  ear_fit.py PASTA --ajusta   refaz também os pesos, web/js/ear-fit.js

Pede fluidsynth, um banco de sons General MIDI (SF2, abaixo) e node. As músicas são sorteadas aqui: nada de gravação de ninguém.
Os pesos de hoje viram, além destas, 8 misturas com bateria, baixo e voz de gravação de verdade, que não vão para o repositório:
refazer só com as daqui muda um pouco. Ajustou, some 1 em GEN (transcribe.js e Transcriber.java) e em VERSION (mp3_transpiler.py).
"""
import json
import os
import random
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
SF2 = os.environ.get("SF2", "/usr/share/sounds/sf2/FluidR3_GM.sf2")
TPQ, EIGHTHS = 480, [i / 2 for i in range(8)]
GUITARS = [25, 26, 27, 28, 29, 30, 30, 29]
# estilo: andamento, compassos da guitarra (tempo, duração, tipo), volume da bateria e da voz. p: quinta; r: nota só; c: acorde; a: dedilhado; m: melodia
STYLES = {
    "rock": (116, [[(0, 1.5, "p"), (1.5, .5, "p"), (2, 2, "p")], [(0, .5, "p"), (.5, .5, "p"), (1.5, .5, "p"), (2, 1, "p"), (3, 1, "p")]], 1, .8),
    "punk": (168, [[(t, .5, "p") for t in EIGHTHS], [(0, 2, "p"), (2, 2, "p")]], 1, .8),
    "sustenta": (92, [[(0, 4, "p")], [(0, 2, "p"), (2, 2, "p")], [(0, 3, "p"), (3, 1, "p")]], 1.2, .9),
    "dedilha": (84, [[(t, .5, "a") for t in EIGHTHS], [(t, .5, "a") for t in EIGHTHS[:6]], [(0, 4, "c")]], .7, .9),
    "solo": (124, [[(0, 1, "m"), (1, .5, "m"), (1.5, .5, "m"), (2, 2, "m")], [(t / 4, .25, "m") for t in range(8)] + [(2, 2, "m")],
                   [(0, .5, "m"), (.5, .5, "m"), (1, 1, "m"), (2, .5, "m"), (2.5, 1.5, "m")]], 1, 0),
    "riff": (138, [[(0, .25, "r"), (.5, .25, "r"), (.75, .25, "r"), (1.5, .5, "p"), (2, .25, "r"), (2.5, .5, "p"), (3, 1, "p")],
                   [(0, .25, "r"), (.5, .25, "r"), (.75, .25, "r"), (1.5, .5, "p"), (2.5, 1.5, "p")]], 1.1, .7),
    "limpa": (104, [[(t + .5, .25, "c") for t in range(4)], [(0, 1, "c"), (1.5, .5, "c"), (2, 1, "c"), (3, .5, "c")]], .9, 1),
    "contra": (120, [[(.5, 1.5, "p"), (2.75, 1.25, "p")], [(.75, .75, "p"), (2.25, 1.75, "p")]], 1.2, .9),
}


def midi(path, notes, program, channel, bpm):
    ev = [(0, 0, b"\xff\x51\x03" + int(6e7 / bpm).to_bytes(3, "big"))]
    if channel != 9:
        ev.append((0, 1, bytes([0xC0 | channel, program])))
    for t, ln, p, v in notes:
        ev += [(round(t * TPQ), 3, bytes([0x90 | channel, p, v])), (round((t + ln) * TPQ) - 5, 2, bytes([0x80 | channel, p, 0]))]

    def size(n):
        b = [n & 127]
        while n := n >> 7:
            b.append(n & 127 | 128)
        return bytes(b[::-1])

    out, last = b"", 0
    for t, _, b in sorted(ev, key=lambda e: e[:2]):
        out, last = out + size(t - last) + b, t
    out += size(TPQ * 4) + b"\xff\x2f\0"
    head = b"MThd" + b"".join(n.to_bytes(k, "big") for n, k in ((6, 4), (0, 2), (1, 2), (TPQ, 2)))
    path.write_bytes(head + b"MTrk" + len(out).to_bytes(4, "big") + out)


def play(path, notes, program, channel, bpm):
    mid, wav = path.with_suffix(".mid"), path.with_suffix(".wav")
    midi(mid, notes, program, channel, bpm)
    subprocess.run(["fluidsynth", "-ni", "-g", "0.6", "-r", "44100", "-F", str(wav), SF2, str(mid)], capture_output=True, check=True)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(wav), "-ac", "2", "-ar", "44100", "-f", "f32le", "-"], capture_output=True, check=True)
    return np.frombuffer(raw.stdout, np.float32).reshape(-1, 2)


def song(folder, style, seed, bars=12):
    bpm, pats, drum, voice = STYLES[style]
    rnd = random.Random(f"{style}{seed}")
    bpm, program = round(bpm * rnd.uniform(.88, 1.14)), rnd.choice(GUITARS)
    drum, voice = drum * rnd.uniform(.7, 1.4), voice and voice * rnd.uniform(.6, 1.2)
    parts = {"guitarra": [], "baixo": [], "bateria": [], "voz": []}
    chords, mel = [rnd.choice([40, 45, 43, 38, 41]) for _ in range(4)], 64
    for k in range(bars):
        r, o = chords[k % 4], k * 4
        for i, (t, ln, kind) in enumerate(pats[k // 2 % len(pats)] if k not in (8, 9) else []):      # dois compassos calada: ali não pode sair nota
            ln *= .55 if kind == "r" else .84 if kind in "pa" and ln <= 1 else .95                    # solta a corda antes de tocar de novo
            if kind == "m":
                mel = min(84, max(59, mel + rnd.choice([-5, -3, -2, 2, 3, 5])))
            tones = {"p": [r, r + 7, r + 12], "r": [r], "c": [r + 12, r + 16, r + 19, r + 24], "a": [r + (12, 19, 24, 28, 31, 28, 24, 19)[i % 8]], "m": [mel]}[kind]
            vel = rnd.randint(88, 112)
            parts["guitarra"] += [(o + t, ln, p, vel) for p in tones]
        parts["baixo"] += [(o + t, .48, r - 12 if r >= 40 else r, rnd.randint(80, 100)) for t in ([0, 1, 2, 2.5, 3] if k % 2 else [0, 1.5, 2, 3])]
        beat = [(t / 2, 42 if k % 8 < 6 else 46, rnd.randint(60, 90)) for t in range(8)] + [(t, 38, 110) for t in (1, 3)]
        beat += [(t, 36, 110) for t in ([0, 2, 2.5] if k % 2 else [0, 1.5, 2.25])] + [(0, 49, 110)] * (k % 8 == 0)
        if k % 4 == 3:
            beat += [(3 + t / 4, p, 100) for t, p in enumerate((50, 48, 45, 43))]
        parts["bateria"] += [(o + t, .1, p, v) for t, p, v in beat]
        x = .25
        while voice and k % 4 != 3 and x < 3.6:
            ln = rnd.choice([.25, .5, .5, .75, 1])
            parts["voz"].append((o + x, ln * .9, rnd.choice([60, 62, 64, 65, 67, 69]), rnd.randint(85, 110)))
            x += ln + rnd.choice([0, 0, .25])
    folder.mkdir(parents=True, exist_ok=True)
    tone = {"guitarra": (program, 0), "baixo": (33, 1), "bateria": (0, 9), "voz": (rnd.choice([52, 53, 85]), 2)}
    force = {"guitarra": .09, "baixo": .09, "bateria": .1 * drum, "voz": .09 * (voice or 0)}
    parts = {k: v for k, v in parts.items() if v}
    sound = {k: play(folder / k, v, *tone[k], bpm) for k, v in parts.items()}
    mix = np.zeros((max(map(len, sound.values())), 2))
    for k, s in sound.items():
        mix[:len(s)] += s / (np.sqrt((s ** 2).mean()) + 1e-9) * force[k]
    mix = np.tanh(mix * 1.3)
    (folder / "mix.f32").write_bytes((mix / np.abs(mix).max() / 1.05).astype("<f4").tobytes())
    true, ms = {}, 60000 / bpm
    for k, v in parts.items():
        at = {}
        for t, ln, p, _ in v:
            a = at.setdefault(round(t * ms, 1), [0, []])
            a[0] = max(a[0], round(ln * ms, 1))
            a[1].append(p)
        true[k] = [[t, *a] for t, a in sorted(at.items())]
    (folder / "partes.json").write_text(json.dumps(true))


def fit(rows):
    def terms(x, mean, dev):
        z = (x - mean) / dev
        return np.c_[np.ones(len(z)), z, z[:, [0]] * z[:, [5]], z[:, [2]] * z[:, [5]], z[:, [7]] * z[:, [5]], z ** 2]

    def solve(f, y):
        w = np.zeros(f.shape[1])
        for _ in range(30):
            p = 1 / (1 + np.exp(-f @ w))
            w -= np.linalg.solve((f * (p * (1 - p))[:, None]).T @ f + 2 * np.eye(len(w)), f.T @ (p - y) + 2 * w)
        return w

    out = {}
    for part in ("guitarra", "baixo", "voz"):
        x, y, style = [], [], []
        for s in (s for s in rows if s["part"] == part):
            c, true = np.array(s["doubts"]), np.array(s["true"])
            right = np.zeros(len(c))
            for g in true:                        # de várias dúvidas perto da nota, a certa é a mais forte; as outras não ensinam nada
                j = np.nonzero(np.abs(c[:, 0] - g) <= 50)[0]
                if len(j):
                    right[j[np.argmax(c[j, 1])]] = 1
            keep = (np.abs(c[:, :1] - true[None]).min(1) > 50) | (right > 0)
            x.append(c[keep, 1:])
            y.append(right[keep])
            style += [s["style"]] * int(keep.sum())
        x, y, style = np.concatenate(x), np.concatenate(y), np.array(style)
        mean, dev = x.mean(0), x.std(0)
        f, guess = terms(x, mean, dev), np.zeros(len(y))
        for k in set(style):                      # cada estilo julgado por quem não o ouviu
            guess[style == k] = f[style == k] @ solve(f[style != k], y[style != k])
        yes = guess > np.log(.28 / .72)
        print(f"  {part}: {100 * y[yes].mean():.0f}% certas, acha {100 * y[yes].sum() / y.sum():.0f}%, com o estilo de fora")
        out[part] = (mean, dev, solve(f, y))
    row = lambda v: "[" + ", ".join(f"{n:.4g}" for n in v) + "]"
    text = "".join(f"  {k}: {{ mean: {row(m)}, dev: {row(d)},\n    w: {row(w)} }},\n" for k, (m, d, w) in out.items())
    (HERE.parent.parent / "web/js/ear-fit.js").write_text(
        "// Ajuste de ear.js por instrumento: média e desvio de cada medida e o peso de cada parcela. Feito por tools/pipeline/ear_fit.py.\n"
        f"export const FIT = {{\n{text}}};\n")


def main():
    if len(sys.argv) not in (2, 3) or sys.argv[2:] not in ([], ["--ajusta"]):
        raise SystemExit(__doc__)
    folder = Path(sys.argv[1])
    jobs = [(folder / f"{s}{n}", s, n) for s in STYLES for n in (1, 2, 3)]
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(lambda j: (j[0] / "partes.json").exists() or song(*j), jobs))

    def bench():
        def some(i):
            r = subprocess.run(["node", str(HERE / "ear_bench.mjs"), *(str(j[0]) for j in jobs[i::3])], stdout=subprocess.PIPE, text=True, check=True)
            return [json.loads(line) for line in r.stdout.splitlines()]

        with ThreadPoolExecutor(3) as pool:
            rows = sum(pool.map(some, range(3)), [])
        for part in ("guitarra", "baixo", "voz", "bateria"):
            t = {k: sum(s["score"][k] for s in rows if s["part"] == part) for k in ("notes", "true", "right", "found", "long", "cut")}
            print(f"{part}: {100 * t['right'] / t['notes']:.0f}% certas, acha {100 * t['found'] / t['true']:.0f}%, longas sem cauda {100 * t['cut'] / max(1, t['long']):.0f}%")
        return rows

    rows = bench()
    if len(sys.argv) == 3:
        for s in rows:
            s["style"] = s["song"].rstrip("0123456789")
        fit([s for s in rows if s["doubts"]])
        bench()


if __name__ == "__main__":
    main()
