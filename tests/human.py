#!/usr/bin/env python3
"""Joga pelo controle, como uma pessoa, no disco final.

  human.py solo  jogo.cue pasta_das_musicas   acertos, erro proposital, pausa, recomeço e saída
  human.py dupla jogo.cue pasta_das_musicas   Co-op com dois controles e Star Power junto
  human.py baixo jogo.cue pasta_das_musicas   solo no baixo, escolhido com o Triângulo
  human.py morte jogo.cue pasta_das_musicas   duelo entre duas pessoas paradas: empate e Morte Súbita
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
QUICK = ["300:x", "400:x"]                        # Jogo Rápido já vem marcado; primeira música
COOP = ["270:down", "300:x", "370:down", "400:x"]   # segunda música
DUEL = ["265:down", "280:down", "300:x", "350:triangle", "365:triangle", "400:x"]   # rival: J2


def play(cue, frames, press, shots=""):
    r = subprocess.run([sys.executable, ROOT / "tests/headless.py", cue, "--frames", str(frames), "--stamp", "--shot", shots,
                        "--out", ROOT / f"build/shots/{sys.argv[1]}", "--press", ",".join(press)], capture_output=True, text=True, timeout=300)
    return r.stdout


def som(tty):
    return [(int(f), int(t)) for f, t in re.findall(r"@(\d+) \[SOM\] t=(\d+)", tty)]


def load(songs, name):
    return chart.parse(next(Path(songs).glob(name + "*/notes.chart")), 0, LEADIN_MS)


def notes_press(notes, f0, t0, skip=(), pad=""):
    out = []
    for i, (ms, sus, mask, _) in enumerate(notes):
        if i in skip:
            continue
        a = round(f0 + (ms - t0) / FRAME_MS)
        out.append(f"{a}-{a + max(3, round(sus / FRAME_MS))}:" + "+".join(pad + LANE[k] for k in range(5) if mask >> k & 1))
    return out


def result(tty, tag="FIM"):
    m = re.search(rf"\[{tag}\] .*?acertos=(\d+)/(\d+)", tty)
    assert m, "a música não chegou ao fim:\n" + tty
    return int(m[1]), int(m[2])


def solo(cue, songs):
    notes = load(songs, "Bai")["diffs"][MEDIUM]
    f0, t0 = som(play(cue, 900, QUICK))[0]
    print(f"  música começa no quadro {f0} (t={t0} ms); {len(notes)} notas no Médio")

    skip = set(range(10, 15))                     # deixa passar 5 de propósito
    tty = play(cue, f0 + 4500, QUICK + notes_press(notes, f0, t0, skip))
    hits, total = result(tty)
    print(f"  apertando botões: {hits}/{total} (esperado {total - len(skip)})")
    assert "[FIM] fim=0" in tty and total == len(notes) and hits == total - len(skip), tty

    a = f0 + 60
    tty = play(cue, a + 2000, QUICK + [f"{a}:start", f"{a + 60}:triangle", f"{a + 700}:start", f"{a + 760}:select", f"{a + 1000}:x"])
    n = len(som(tty))
    print(f"  pausa -> recomeçar, pausa -> sair, tocar de novo: a música começou {n} vezes")
    assert n == 3, tty


def dupla(cue, songs):
    c = load(songs, "Coco")
    guitar, bass = c["diffs"][MEDIUM], c["bass"][MEDIUM]
    f0, t0 = som(play(cue, 900, COOP))[0]
    sp = round(f0 + (guitar[-1][0] * 4 // 5 - t0) / FRAME_MS)
    skip = {20, 21, 22}
    tty = play(cue, f0 + 3200, COOP + notes_press(guitar, f0, t0) + notes_press(bass, f0, t0, skip, "2.")
               + [f"{sp}:select", f"{sp + 30}:2.select"], f"{f0 + 900},{sp + 60}")
    g, b = result(tty), result(tty, "FIM2")
    print(f"  J1 {g[0]}/{g[1]}, J2 {b[0]}/{b[1]} (esperado {len(bass) - len(skip)}); Star Power: {re.findall(r'.SP. (J.)', tty)}")
    assert g == (len(guitar), len(guitar)) and b == (len(bass) - len(skip), len(bass)), tty
    assert {"J1", "J2"} <= set(re.findall(r"\[SP\] (J.)", tty)), tty


def baixo(cue, songs):
    pick = QUICK[:1] + ["370:triangle"] + QUICK[1:]
    c = load(songs, "Bai")
    guitar, bass = c["diffs"][MEDIUM], c["bass"][MEDIUM]
    assert len(guitar) != len(bass)
    f0, t0 = som(play(cue, 900, pick, "390"))[0]
    skip = {7, 8}
    b = result(play(cue, f0 + 4500, pick + notes_press(bass, f0, t0, skip), f"{f0 + 900}"))
    twice = result(play(cue, f0 + 4500, QUICK[:1] + ["350:triangle", "370:triangle"] + QUICK[1:] + notes_press(guitar, f0, t0)))
    print(f"  no baixo {b[0]}/{b[1]} (esperado {len(bass) - len(skip)}); de volta à guitarra {twice[0]}/{twice[1]}")
    assert b == (len(bass) - len(skip), len(bass)) and twice == (len(guitar), len(guitar))


def morte(cue, songs):
    tty = play(cue, 4200, DUEL, "2200,3000")
    assert "[TELA] morte subita" in tty and "vencedor=-1" in tty, tty
    print("  duas pessoas paradas: empate, Morte Súbita e novo empate")


{"solo": solo, "dupla": dupla, "baixo": baixo, "morte": morte}[sys.argv[1]](*sys.argv[2:4])
