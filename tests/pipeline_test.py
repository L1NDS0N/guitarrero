#!/usr/bin/env python3
"""Confere o redutor de dificuldades e o transpilador contra os charts das músicas de demonstração.

  pipeline_test.py pasta_das_musicas pasta_de_saida
"""
import shutil
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import chart                                      # noqa: E402
from pipeline import library, mp3_transpiler               # noqa: E402

TOL = 50                                          # ms; a janela do jogo é de 110


def near(a, b):
    """Fração dos instantes de a que têm um de b a até TOL ms."""
    return sum(any(abs(x - y) <= TOL for y in b) for x in a) / max(1, len(a))


def reduced(path):
    """Apaga tudo menos o Expert e deixa o redutor refazer o resto."""
    txt = chart.read_text(path)
    for d in ("Easy", "Medium", "Hard"):
        txt = txt.replace(f"[{d}Single]", f"[{d}Ignorado]")
    tmp = OUT / f"{path.parent.name}.so_expert.chart"
    tmp.write_text(txt, encoding="utf-8")
    d = chart.parse(tmp)["diffs"]
    n = [len(x) for x in d]
    assert 0 < n[0] < n[1] < n[2] <= n[3] == n[4], n
    ex = {a[0] for a in d[3]}
    for k, (gap, width) in enumerate(((600, 3), (300, 4), (150, 5))):
        assert all(a[0] in ex for a in d[k]), "nota inventada"
        assert max(a[2] for a in d[k]) < 1 << width, "pista fora da dificuldade"
        assert min(b[0] - a[0] for a, b in zip(d[k], d[k][1:])) >= gap, "notas perto demais"
    assert any(a[2] & 32 for a in d[4]) and all(bin(a[2]).count("1") == bin(b[2]).count("1") for a, b in zip(d[3], d[4]))
    return n


def heard(path):
    """Transcreve só o áudio e compara com o chart que gerou a música."""
    true = chart.parse(path)
    out = OUT / f"{path.parent.name}.chart"
    mp3_transpiler.write(out, path.parent.name, "", *mp3_transpiler.transcribe([next(path.parent.glob("song.*"))]))
    got = chart.parse(out)
    a, b = ([n[0] for n in c["diffs"][3]] for c in (true, got))
    grid = [x & 0x7FFFFFFF for x in true["beats"] if x & 0x7FFFFFFF < true["end_ms"]]
    assert all(got["diffs"]) and any(n[2] & 32 for n in got["diffs"][4])
    return near(a, b), near(grid, [x & 0x7FFFFFFF for x in got["beats"]]), len(b)


def imported(songs):
    """Uma pasta com chart e um áudio solto do catálogo vão para o volume e a categoria certos."""
    box, library.DEST = OUT / "colecao", OUT / "songs_input"
    for d in (box, library.DEST):
        shutil.rmtree(d, ignore_errors=True)
    box.mkdir()
    wav = next(songs.glob("Coco*/song.wav"))
    shutil.copy(wav, box / "SOUNDGARDEN - Spoonman (Remastered).wav")
    (box / "x").mkdir()
    shutil.copy(wav, box / "x/song.wav")
    (box / "x/notes.chart").write_text('[Song]\n{\n  Name = "Epitafio"\n  Artist = "Titas"\n}\n')
    library.importar(box)
    got = sorted(str(p.relative_to(library.DEST)) for p in library.DEST.glob("*/*/*"))
    assert got == ["Vol2/1 Audioslave e Soundgarden/Soundgarden - Spoonman", "Vol4/1 Rock Brasil 80-90/Titãs - Epitáfio"], got


OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)

if __name__ == "__main__":
    paths = sorted(Path(sys.argv[1]).glob("*/notes.chart"))
    assert paths, "nenhuma música"
    imported(Path(sys.argv[1]))
    bad = 0
    with ProcessPoolExecutor() as ex:
        for p, n, (hit, beat, total) in zip(paths, ex.map(reduced, paths), ex.map(heard, paths)):
            ok = hit >= 0.85 and beat >= 0.9
            bad += not ok
            print(f"  {'ok ' if ok else 'RUIM'} {p.parent.name}: redutor {n}; transpilador achou {hit:.0%} das notas e {beat:.0%} das batidas ({total} notas)")
    sys.exit(bool(bad))
