#!/usr/bin/env python3
"""Compara os mapas dos dois geradores (#159): o de sempre e o de web/js/cura.js. À mão.

  mapas.py PASTA             as seis músicas da casa: monta, separa, mede os dois e desenha os mapas em PASTA/*.png
  mapas.py PASTA --pronta    o que já houver em PASTA: uma pasta por música com mix.f32 (as de ear_fit.py servem) e, se houver resposta, partes.json

O que cada medida quer dizer, e o que é um bom mapa: docs/mapas.md. Gravação comercial se mede assim, na máquina de quem a tem, e nada dela sai de lá.
Pede ffmpeg (músicas da casa), node, numpy e PIL.
"""
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
LEVELS = {1: "Médio", 2: "Difícil", 3: "Expert"}
SHOW = {"notas": "notas", "acha": "acha", "certas": "certas", "fortes": "golpes", "fim": "golpes do fim", "duplaEmAcorde": "acorde em dupla", "duplaEmSolta": "solta em dupla",
        "rumo": "rumo", "volta": "volta igual", "longaCerta": "longa certa", "aperto": "aperto"}
COLORS = ["#2fae5b", "#d8443c", "#e2b93b", "#3f7fd6"]


def answer(chart):
    """A guitarra do Expert de um notes.chart: [ms, duração, notas]."""
    text = chart.read_text(encoding="utf-8")
    part = lambda name: re.search(r"\[" + name + r"\]\s*\{(.*?)\}", text, re.S).group(1)
    tempo = [(int(a), int(b)) for a, b in re.findall(r"(\d+) = B (\d+)", part("SyncTrack"))]

    def ms(tick):
        return sum((min(tick, tempo[i + 1][0] if i + 1 < len(tempo) else tick) - a) / 192 * 6e7 / b for i, (a, b) in enumerate(tempo) if tick > a)
    notes = {}
    for tick, lane, size in re.findall(r"(\d+) = N ([0-4]) (\d+)", part("ExpertSingle")):
        n = notes.setdefault(int(tick), [0, []])
        n[0] = max(n[0], ms(int(tick) + int(size)) - ms(int(tick)))
        n[1].append(int(lane))
    return [[round(ms(t), 1), round(size, 1), sorted(lanes)] for t, (size, lanes) in sorted(notes.items())]


def house(folder):
    import demo_songs
    import house_song
    for d in map(Path, [*demo_songs.generate(folder), house_song.generate(folder)]):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", d / "song.wav", "-ac", "2", "-ar", "44100", "-f", "f32le", d / "mix.f32"], check=True)
        (d / "partes.json").write_text(json.dumps({"guitarra": answer(d / "notes.chart")}))


def draw(folder, level=2, seconds=14):
    """O fim da música nos dois mapas, com a força da banda e, se houver, a resposta: tempo da esquerda para a direita."""
    maps = {k: json.loads((folder / f"{k}.json").read_text()) for k in ("hoje", "ia")}
    want = json.loads((folder / "partes.json").read_text())["guitarra"] if (folder / "partes.json").exists() else []
    sound = np.abs(np.fromfile(folder / "mono.f32", np.float32))
    last = max(n[0] + n[1] for m in maps.values() for n in m["notes"][level]) + 1500
    first, wide, left = max(0, last - seconds * 1000), 1400, 90
    x = lambda t: left + (t - first) * (wide - left - 10) / (last - first)
    img = Image.new("RGB", (wide, 400), "#14161a")
    pen, font = ImageDraw.Draw(img), ImageFont.load_default(15)
    for b in maps["hoje"]["beats"]:
        if first <= b < last:
            pen.line((x(b), 0, x(b), 400), fill="#2a2e36")
    top = sound.max() or 1
    for px in range(left, wide - 10):
        a = int((first + (px - left) * (last - first) / (wide - left - 10)) * 22.05)
        v = sound[a:a + 200].max(initial=0) / top * 50
        pen.line((px, 60 - v, px, 60), fill="#8a93a3")
    pen.text((8, 35), "som", "#c9d1dd", font)
    pen.text((8, 80), "tocado", "#c9d1dd", font)
    for t, size, notes in want:
        if first <= t < last:
            pen.rectangle((x(t), 84, max(x(t) + 3, x(min(last, t + size))), 92), fill="#c9d1dd" if len(notes) == 1 else "#e58be0")
    for k, y, name in (("hoje", 115, "de sempre"), ("ia", 260, "novo")):
        pen.text((8, y + 50), name, "#c9d1dd", font)
        for t, size, _, _, four, *_ in maps[k]["notes"][level]:
            for lane in range(4):
                if first <= t < last and four >> lane & 1:
                    at = y + 15 + lane * 32
                    pen.rectangle((x(t), at - 2, x(t + size), at + 2), fill=COLORS[lane])
                    pen.ellipse((x(t) - 7, at - 7, x(t) + 7, at + 7), fill=COLORS[lane])
    img.save(folder.parent / f"{folder.name}.png")


def main():
    folder = Path(sys.argv[1]).resolve()
    folder.mkdir(parents=True, exist_ok=True)
    if "--pronta" not in sys.argv:
        house(folder)
    songs = sorted(d for d in folder.iterdir() if (d / "mix.f32").exists())
    crew = min(4, os.cpu_count() or 1)

    def run(some):
        return [json.loads(line) for line in subprocess.run(["node", HERE / "mapas.mjs", *some], check=True, stdout=subprocess.PIPE, text=True).stdout.splitlines()]
    with ThreadPoolExecutor(crew) as pool:
        rows = [r for some in pool.map(run, [songs[i::crew] for i in range(min(crew, len(songs)))]) for r in some if not r.get("nada")]
    print(f"{len(rows)} músicas; tempo de fazer as notas: {sum(r['hoje_ms'] for r in rows) / 1000:.1f} s no de sempre, {sum(r['ia_ms'] for r in rows) / 1000:.1f} s no novo\n")
    print("| | " + " | ".join(SHOW.values()) + " |\n|---|" + "---|" * len(SHOW))
    for level, name in LEVELS.items():
        for k, who in (("hoje", "de sempre"), ("ia", "novo")):
            got = [[r[k][level][m] for r in rows if r[k][level].get(m) is not None] for m in SHOW]
            print(f"| {name}, {who} | " + " | ".join(f"{sum(v) / len(v):.0f}" if v else "-" for v in got) + " |")
    for d in songs:
        if (d / "ia.json").exists():
            draw(d)


if __name__ == "__main__":
    main()
