#!/usr/bin/env python3
"""Banco de provas dos acordes (web/js/cifra.js): bandas sorteadas aqui, com cada acorde e a hora de cada troca conhecidos. À mão.

  cifra_bench.py PASTA [PRIMEIRA]      faz 16 músicas (4 estilos, 4 de cada), separa os instrumentos e mede os acordes

As trocas caem também no contratempo, a contagem nem sempre começa no compasso, a guitarra às vezes sola por cima do baixo
e em "quinta" ela só toca quintas, sem terça. Pede o mesmo que ear_fit.py: fluidsynth, um banco de sons e node.
"""
import json
import random
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from pipeline.ear_fit import HERE, drive, play  # noqa: E402

NAME = "C C# D Eb E F F# G Ab A Bb B".split()
TONES = {"": (0, 4, 7), "m": (0, 3, 7), "5": (0, 7), "7": (0, 4, 7, 10), "m7": (0, 3, 7, 10), "7M": (0, 4, 7, 11)}
# graus em semitons acima do tom e o tipo de cada acorde
WAYS = {
    "violao": [[(0, ""), (7, ""), (9, "m"), (5, "")], [(0, "m"), (8, ""), (3, ""), (10, "")], [(0, ""), (9, "m"), (2, "m7"), (7, "7")], [(0, "7M"), (5, "7M"), (2, "m7"), (7, "")]],
    "banda": [[(0, "m"), (10, ""), (8, "7M"), (8, "7M")], [(0, ""), (5, ""), (9, "m"), (7, "")], [(0, "m"), (3, ""), (10, ""), (5, "m")], [(0, "7M"), (9, "m"), (5, ""), (7, "")]],
    "quinta": [[(0, "5"), (3, "5"), (5, "5"), (0, "5")], [(0, "5"), (7, "5"), (6, "5"), (5, "5")], [(0, "5"), (8, "5"), (10, "5"), (0, "5")], [(0, "5"), (5, "5"), (3, "5"), (7, "5")]],
}
WAYS["solo"] = WAYS["banda"]


def song(folder, style, seed):
    rnd = random.Random(f"cifra{style}{seed}")
    bpm, key, way, pick = rnd.randint(84, 152), rnd.randrange(12), WAYS[style][(seed - 1) % 4], rnd.randrange(4)      # pick: batidas de contagem antes do primeiro compasso
    push, step = rnd.choice([0, .5, .5]), rnd.choice([4, 4, 2])
    parts, true, t, k, bars = {"base": [], "baixo": [], "bateria": [], "voz": [], "solo": []}, [], pick, 0, 20
    end = pick + bars * 4
    plan = []
    while t < end:                                                # [começo, começo no compasso, duração, raiz, tipo]
        up, kind = way[k % 4]
        ln = min(end - t, step * (2 if step == 4 and k % 4 == 3 and rnd.random() < .4 else 1))
        plan.append([t - (push if k and k % 4 in (1, 2) else 0), t, ln, (key + up) % 12, kind])
        t += ln
        k += 1
    for (a, t, ln, root, kind), z in zip(plan, [p[0] for p in plan[1:]] + [end]):
        low = 40 + (root - 4) % 12
        true.append([a, NAME[root] + kind])
        lead = style == "solo" and 32 <= t - pick < 56
        for h in np.arange(a, z, .5):
            if h > a and rnd.random() < .3:
                continue
            tones = [low + d for d in ((0, 7, 12) if kind == "5" else (0, 7, 12, *(12 + d for d in TONES[kind][1:])))]
            if not lead:
                parts["base"] += [(h, .46, p, rnd.randint(80, 108)) for p in tones]
        for h in np.arange(a, z, 1 if rnd.random() < .5 else .5):
            tone = low - 12 + (rnd.choice([7, 12, 0, 0]) if h - a >= 1 and h % 2 == 1.5 else 0)
            parts["baixo"].append((h, min(.45, z - h), tone if tone > 27 else tone + 12, rnd.randint(85, 105)))
        if rnd.random() < .5 and ln >= 4:                         # nota de passagem antes da próxima
            parts["baixo"].append((z - .5, .45, low - 12 + 10 if low > 41 else low, 90))
        scale = [key + 60 + d for d in ((0, 3, 5, 7, 10) if way[0][1] in ("m", "5") else (0, 2, 4, 7, 9))]
        h = t
        while h < z:
            d = rnd.choice([.25, .25, .5, 1]) if lead else rnd.choice([.5, .5, 1, 1.5])
            if lead:
                parts["solo"].append((h, d * .95, rnd.choice(scale) + 12, 108))
            elif rnd.random() < .6 and style != "quinta":
                parts["voz"].append((h, d * .9, rnd.choice(scale), rnd.randint(85, 110)))
            h += d
    for b in range(end):
        parts["bateria"] += [(b, .1, 42, 80), (b + .5, .1, 42, 65), (b, .1, 38 if (b - pick) % 2 else 36, 110)]
    folder.mkdir(parents=True, exist_ok=True)
    tone = {"base": (rnd.choice([25, 26, 27]) if style in ("violao", "banda", "solo") else 27, 0), "baixo": (33, 1), "bateria": (0, 9), "voz": (rnd.choice([52, 53, 85]), 2), "solo": (27, 3)}
    force = {"base": .1, "baixo": .09, "bateria": .08, "voz": .08, "solo": .12}
    mix = None
    for p, notes in parts.items():
        if not notes:
            continue
        s = play(folder / p, notes, *tone[p], bpm)
        if p == "solo" or style == "quinta" and p == "base":
            s = drive(s, rnd.uniform(12, 40), rnd.uniform(3500, 5500))
        s = s / (np.sqrt((s ** 2).mean()) + 1e-9) * force[p] * rnd.uniform(.75, 1.25)
        if mix is None:
            mix = np.zeros((int((end + 6) * 60 / bpm * 44100), 2))
        n = min(len(s), len(mix))
        mix[:n] += s[:n]
    mix = np.tanh(mix * 1.3)
    (folder / "mix.f32").write_bytes((mix / np.abs(mix).max() / 1.05).astype("<f4").tobytes())
    ms = 60000 / bpm
    (folder / "acordes.json").write_text(json.dumps([[round(a * ms), n] for a, n in true] + [[round(end * ms), "X"]]))


def main():
    if len(sys.argv) not in (2, 3):
        raise SystemExit(__doc__)
    folder, first = Path(sys.argv[1]), int((sys.argv + [1])[2])
    jobs = [(folder / f"{s}{n}", s, n) for s in WAYS for n in range(first, first + 4)]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda j: (j[0] / "acordes.json").exists() or song(*j), jobs))
        out = list(pool.map(lambda i: subprocess.run(["node", str(HERE / "cifra_bench.mjs"), *(str(j[0]) for j in jobs[i::4])], stdout=subprocess.PIPE, text=True, check=True).stdout, range(4)))
    rows = sorted((json.loads(line) for o in out for line in o.splitlines()), key=lambda r: r["song"])
    for r in rows:
        print(r)
    for s in WAYS:
        some = [r for r in rows if r["song"].startswith(s)]
        print(s, {k: round(sum(r[k] for r in some) / len(some)) for k in ("raiz", "tipo", "achadas", "no_tempo", "sobram")})


if __name__ == "__main__":
    main()
