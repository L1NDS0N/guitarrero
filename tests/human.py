#!/usr/bin/env python3
"""Joga pelo controle, como uma pessoa, no disco final.

  human.py solo  jogo.cue pasta_das_musicas   acertos, erro proposital, pausa, recomeço e saída
  human.py dupla jogo.cue pasta_das_musicas   Co-op com dois controles e Star Power junto
  human.py morte jogo.cue pasta_das_musicas   duelo entre duas pessoas paradas: empate e Morte Súbita
  human.py menus jogo.cue pasta_das_musicas   todo item do menu em árvore, a volta de um nível e a última escolha
  human.py grito jogo.cue pasta_das_musicas   fim de jogo: "taca o pau, doido!" 1 s depois da pancada, menos para quem já saiu
"""
import json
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
QUICK = ["300:x", "360:x", "400:x"]               # Tocar já vem marcado; primeira música; Começar
JUNTO = ["265:down", "275:down", "285:x"]
COOP = JUNTO + ["305:x", "340:down", "360:x", "400:x"]   # segunda música
DUEL = JUNTO + ["305:down", "320:x", "360:x", "375:triangle", "387:triangle", "400:x"]   # rival: J2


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
    tty = play(cue, a + 2000, QUICK + [f"{a}:start", f"{a + 60}:triangle", f"{a + 700}:start", f"{a + 760}:select", f"{a + 1000}:x", f"{a + 1040}:x"])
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
    assert 95 <= cry - over <= 110, f"grito {cry - over} quadros depois do fim"
    heard = loud(wav, cry + 5)
    for key, at in (("circle", over + 70), ("x", over + 70)):        # depois da pancada (40) e antes do grito (100)
        quiet = play(cue, over + 200, QUICK + [f"{at}:{key}"], "", "--wav", wav)
        assert "[GRITO]" not in quiet, quiet
    play(cue, cry + 70, QUICK + [f"{cry + 10}:circle"], "", "--wav", wav)        # saiu no meio: cala
    cut = loud(wav, cry + 25, 40)
    print(f"  grito {cry - over} quadros depois do fim, volume {heard:.0f}; saindo no meio cai para {cut:.0f}; saindo antes, não toca")
    assert cut < heard * 0.6, (heard, cut)


def screens(cue, keys, card=None):
    """Aperta uma tecla a cada 16 quadros a partir do menu; devolve o que o jogo escreveu desde ali."""
    tty = play(cue, 330 + 16 * len(keys), [f"{300 + 16 * i}:{k}" for i, k in enumerate(keys)], "", *(["--card", card] if card else []))
    return re.findall(r"\[(?:TELA|LETRA|SEMOUVIR|SAVE)\] ([^\n]*)", tty)


def menus(cue, songs):
    tree = json.loads((ROOT / "shared/menus.json").read_text())["telas"]
    opens = {"tocar": "jogo rapido", "solo": "carreira solo", "cdupla": "carreira dupla", "coop": "coop", "duelo": "duelo", "barraca": "loja"}
    n = 0
    for i, item in enumerate(tree["principal"]["ps1"]):
        down = ["down"] * i + ["x"]
        if item not in tree:                       # abre a tela, volta e cai no mesmo item
            got = screens(cue, down + ["circle", "x"])
            assert got[-3:] == [opens[item], "menu", opens[item]], (item, got)
            n += 1
            continue
        for k, sub in enumerate(tree[item]["ps1"]):
            n += 1
            if sub not in opens:
                continue                           # os ajustes vêm logo abaixo
            # entra, volta um nível por vez até a raiz e refaz o caminho só com X: a última escolha ficou marcada
            got = screens(cue, down + ["down"] * k + ["x", "circle", "circle", "x", "x"])
            assert got[-6:] == ["menu " + item, opens[sub], "menu " + item, "menu", "menu " + item, opens[sub]], (sub, got)
    # Opções muda com as setas e com o X, e grava no cartão ao voltar
    card = ROOT / "build/shots/menus.mcr"
    card.unlink(missing_ok=True)
    at = tree["principal"]["ps1"].index("opcoes")
    got = screens(cue, ["down"] * at + ["x", "right", "down", "left", "left", "down", "x", "down", "right", "circle"] + ["left"] * 20, card)
    assert "ligada=0" in got and "ligado=1" in got and got[-2].startswith("gravado"), got
    got = screens(cue, ["down"] * at + ["x", "down", "down", "x"], card)
    assert "ligada=1" in got, ("o cartão não guardou a letra desligada", got)
    # Da tela da música, a volta é para a lista, e dela para onde a pessoa estava
    got = screens(cue, ["x", "x", "down", "right", "circle", "circle"])
    assert got[-4:] == ["jogo rapido", "musica", "jogo rapido", "menu"], got
    print(f"  {n} itens abertos pelo controle; a volta sobe um nível e a última escolha fica marcada; ajustes gravados")


{"solo": solo, "menus": menus, "dupla": dupla, "morte": morte, "grito": grito}[sys.argv[1]](*sys.argv[2:4])
