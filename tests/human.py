#!/usr/bin/env python3
"""Joga pelo controle, como uma pessoa, no disco final.

  human.py solo  jogo.cue pasta_das_musicas   acertos, erro proposital, pausa, recomeço e saída
  human.py baixo jogo.cue pasta_das_musicas   Jogo Rápido no baixo: Triângulo escolhe, e volta à guitarra
  human.py dupla jogo.cue pasta_das_musicas   Co-op com dois controles e Star Power junto
  human.py manche jogo.cue pasta_das_musicas  controle de manche: as manobras valem, errar uma não custa nada, e a pausa as desliga
  human.py morte jogo.cue pasta_das_musicas   duelo entre duas pessoas paradas: empate e Morte Súbita
  human.py grito jogo.cue pasta_das_musicas   os gritos do erro, sem repetir o de antes; e, no fim, "taca o pau, doido!" 1 s depois da pancada, menos para quem já saiu
"""
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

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


def play(cue, frames, press, shots="", *more):
    r = subprocess.run([sys.executable, ROOT / "tests/headless.py", cue, "--frames", str(frames), "--stamp", "--shot", shots,
                        "--out", ROOT / f"build/shots/{sys.argv[1]}", "--press", ",".join(press), *map(str, more)], capture_output=True, text=True, timeout=300)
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


def manche(cue, songs):
    notes = load(songs, "Bai")["diffs"][MEDIUM]
    tty = play(cue, 900, QUICK, "", "--stick", "")
    f0, t0 = som(tty)[0]
    moves = [tuple(map(int, m)) for m in re.findall(r"\[MANCHE\] ms=(\d+) tipo=(\d) lado=(-?\d) ida=(\d+)", tty)]
    assert len(moves) >= 3 and {k for _, k, _, _ in moves} <= {1, 3}, tty
    assert "[MANCHE]" not in play(cue, 900, QUICK), "manobra sem manche"
    stick = []
    for i, (ms, kind, side, _) in enumerate(moves):   # a segunda, para o lado errado; os manches se revezam
        a = round(f0 + (ms - t0) / FRAME_MS) + (0 if kind == 3 else 8)
        stick.append(f"{a}-{a + 30}:{'lr'[i & 1]}{-side if i == 1 else side}")
    press = QUICK + notes_press(notes, f0, t0)
    shot = f"{round(f0 + (moves[0][0] - t0) / FRAME_MS) - 40},{round(f0 + (moves[0][0] - t0) / FRAME_MS) + 30}"
    tty = play(cue, f0 + 4500, press, shot, "--stick", ",".join(stick))
    won, (hits, total) = len(re.findall(r"\[MANOBRA\]", tty)), result(tty)
    print(f"  manche: {won} de {len(moves)} manobras (esperado {len(moves) - 1}), {hits}/{total} notas")
    assert won == len(moves) - 1 and hits == total == len(notes), tty
    a = f0 + 60
    off = play(cue, a + 300, QUICK + [f"{a}:start"] + [f"{a + 20 + 10 * i}:down" for i in range(4)] + [f"{a + 80}:right", f"{a + 110}:start"], str(a + 100), "--stick", "")
    assert "[MANOBRAS] ligadas=0" in off, off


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


def baixo(cue, songs):
    c = load(songs, "Bai")
    low, press = c["bass"][MEDIUM], [QUICK[0], "360:triangle", QUICK[1]]
    f0, t0 = som(play(cue, 900, press))[0]
    tty = play(cue, f0 + 4500, press + notes_press(low, f0, t0), "390")
    hits, total = result(tty)
    print(f"  sozinho no baixo: {hits}/{total}")
    assert "[FIM] fim=0" in tty and hits == total == len(low) != len(c["diffs"][MEDIUM]), tty
    tty = play(cue, f0 + 4500, [press[0], "350:triangle", "365:triangle", press[2]])
    assert result(tty)[1] == len(c["diffs"][MEDIUM]), tty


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


def morte(cue, songs):
    tty = play(cue, 4200, DUEL, "2200,3000")
    assert "[TELA] morte subita" in tty and "vencedor=-1" in tty, tty
    print("  duas pessoas paradas: empate, Morte Súbita e novo empate")


def loud(wav, frame, n=45):
    """Volume (RMS) de n quadros a partir de um quadro."""
    with wave.open(str(wav)) as w:
        w.setpos(frame * 735)
        return float(np.sqrt(np.mean(np.frombuffer(w.readframes(n * 735), np.int16).astype(float) ** 2)))


def grito(cue, songs):
    wav = ROOT / "build/shots/grito.wav"
    tty = play(cue, 3000, QUICK, "", "--wav", wav)
    over, cry = (int(re.search(rf"@(\d+) \[{k}", tty)[1]) for k in (r"TELA\] game over", r"GRITO\]"))
    cries = [int(n) for n in re.findall(r"\[VAIA\] (\d+)", tty)]      # grito * 8 + filtro, 0 sem filtro
    assert len(cries) > 10 and max(cries) < 24 and all(a // 8 != b // 8 for a, b in zip(cries, cries[1:])), cries
    assert {n // 8 for n in cries} == {0, 1, 2} and 0 < sum(n % 8 > 0 for n in cries) < len(cries), cries
    assert 95 <= cry - over <= 110, f"fala {cry - over} quadros depois do fim"
    heard = loud(wav, cry + 5)
    for key, at in (("circle", over + 70), ("x", over + 70)):        # depois da pancada (40) e antes do grito (100)
        quiet = play(cue, over + 200, QUICK + [f"{at}:{key}"], "", "--wav", wav)
        assert "[GRITO]" not in quiet, quiet
    play(cue, cry + 70, QUICK + [f"{cry + 10}:circle"], "", "--wav", wav)        # saiu no meio: cala
    cut = loud(wav, cry + 25, 40)
    print(f"  {len(cries)} gritos do erro, {len(set(cries))} diferentes, sem repetir")
    print(f"  fala {cry - over} quadros depois do fim, volume {heard:.0f}; saindo no meio cai para {cut:.0f}; saindo antes, não toca")
    assert cut < heard * 0.6, (heard, cut)


{"solo": solo, "baixo": baixo, "dupla": dupla, "manche": manche, "morte": morte, "grito": grito}[sys.argv[1]](*sys.argv[2:4])
