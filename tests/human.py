#!/usr/bin/env python3
"""Joga pelo controle, como uma pessoa, e confere acertos, erro proposital, pausa, recomeço e saída.

  human.py jogo.cue notes.chart
"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import chart                                      # noqa: E402
from common import LEADIN_MS                      # noqa: E402

LANE = ["l2", "l1", "r1", "r2", "x"]
FRAME_MS = 1000 / 60                              # o core roda a 60 Hz cravados (o console, a 59,83)
MEDIUM = 1                                        # dificuldade inicial do menu


def play(cue, frames, press):
    r = subprocess.run([sys.executable, ROOT / "tests/headless.py", cue, "--frames", str(frames), "--stamp",
                        "--out", ROOT / "build/shots/human", "--press", press], capture_output=True, text=True, timeout=300)
    return r.stdout


def som(tty):
    return [(int(f), int(t)) for f, t in re.findall(r"@(\d+) \[SOM\] t=(\d+)", tty)]


def notes_press(notes, f0, t0, skip=()):
    out = []
    for i, (ms, sus, mask, _) in enumerate(notes):
        if i in skip:
            continue
        a = round(f0 + (ms - t0) / FRAME_MS)
        out.append(f"{a}-{a + max(3, round(sus / FRAME_MS))}:" + "+".join(LANE[k] for k in range(5) if mask >> k & 1))
    return out


def main():
    cue, path = sys.argv[1:3]
    notes = chart.parse(Path(path), 0, LEADIN_MS)["diffs"][MEDIUM]
    f0, t0 = som(play(cue, 900, "300:x"))[0]
    print(f"  música começa no quadro {f0} (t={t0} ms); {len(notes)} notas no Médio")

    skip = set(range(10, 15))                     # deixa passar 5 de propósito
    tty = play(cue, f0 + 4500, ",".join(["300:x"] + notes_press(notes, f0, t0, skip)))
    m = re.search(r"\[FIM\] fim=(\d+) acertos=(\d+)/(\d+)", tty)
    assert m, "a música não chegou ao fim:\n" + tty
    fim, hits, total = map(int, m.groups())
    print(f"  apertando botões: {hits}/{total} (esperado {total - len(skip)})")
    assert fim == 0 and total == len(notes) and hits == total - len(skip), m[0]

    a = f0 + 60
    tty = play(cue, a + 2000, f"300:x,{a}:start,{a + 60}:triangle,{a + 700}:start,{a + 760}:select,{a + 1000}:x")
    n = len(som(tty))
    print(f"  pausa -> recomeçar, pausa -> sair, tocar de novo: a música começou {n} vezes")
    assert n == 3, tty


main()
