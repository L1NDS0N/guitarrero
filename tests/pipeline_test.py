#!/usr/bin/env python3
"""Confere o redutor de dificuldades e o transpilador contra os charts das músicas de demonstração.

  pipeline_test.py pasta_das_musicas pasta_de_saida
"""
import json
import shutil
import subprocess
import sys
import zipfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import chart                                      # noqa: E402
from pipeline import import_library, mp3_transpiler               # noqa: E402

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
    def chord(c, t):
        return ([""] + [n for m, n in c["chords"] if m <= t])[-1]

    mids = [(x + y) / 2 for x, y in zip(grid, grid[1:])]
    same = sum(chord(true, t)[:2].rstrip("dm") == chord(got, t)[:2].rstrip("dm") for t in mids) / len(mids)      # só a raiz: C, C# ou Db
    return near(a, b), near(grid, [x & 0x7FFFFFFF for x in got["beats"]]), len(b), same


def artists():
    """Regras pedidas na issue 7: cada artista no seu disco."""
    want = {"Vol1": "Queen,AC/DC,Led Zeppelin,Guns N' Roses,Pink Floyd,Beatles,The Beatles,Hendrix,Jimi Hendrix,Creedence",
            "Vol2": "Soundgarden,Audioslave,Nirvana,Pearl Jam,Alice in Chains,Foo Fighters,RHCP,RATM",
            "Vol3": "Metallica,Iron Maiden,Black Sabbath,Megadeth,Ozzy,Pantera,System of a Down,Slipknot,Linkin Park,Green Day,Offspring",
            "Vol4": "Legião Urbana,Raul Seixas,Raimundos,Charlie Brown Jr.,Sepultura,Titãs,Paralamas,Alceu Valença,Zé Ramalho",
            "Vol5": "Oficina G3,Resgate,Rosa de Saron,Katsbarnea,Fruto Sagrado,Rodolfo Abrantes",
            "Vol6": "Skillet,Pillar,12 Stones,Fireflight,For Today,RED,Thousand Foot Krutch,August Burns Red,Demon Hunter,Switchfoot,P.O.D.,POD,Flyleaf,Stryper",
            "Vol_Extras": "Red Velvet,Queensrÿche,Banda Qualquer"}
    wrong = [f"{a}: {import_library.place(a, '')[0]}, devia ser {v}" for v, names in want.items() for a in names.split(",") if import_library.place(a, "")[0] != v]
    assert not wrong, "\n".join(wrong)
    print("  ok  artistas nos discos certos")


def imported(songs):
    """Zip, pasta, áudio solto, apelido, participação, gênero, repetida e arquivo malicioso."""
    box, dest = OUT / "raw", OUT / "songs_input"
    for d in (box, dest):
        shutil.rmtree(d, ignore_errors=True)
    box.mkdir()
    src = next(songs.glob("Coco*"))
    wav, cht = src / "song.wav", (src / "notes.chart").read_text(encoding="utf-8")
    ini = lambda artist, name, genre="": f"[song]\nartist = {artist}\nname = {name}\ngenre = {genre}\n"
    with zipfile.ZipFile(box / "pacote.zip", "w") as z:
        for d, a, n in (("a", "RHCP", "Can't Stop"), ("fundo/b", "<color=red>Titãs</color>", "Polícia"), ("c", "Skillet feat. Fulano", "Hero")):
            z.write(wav, f"{d}/song.wav")
            z.writestr(f"{d}/notes.chart", cht)
            z.writestr(f"{d}/song.ini", ini(a, n))
        z.write(wav, "../../../fora/song.wav")                      # tentativa de escapar da pasta
        z.writestr("../../../fora/song.ini", ini("../../../../x", "../fuga", "../../tmp"))
        z.writestr("a/leia.exe", "nada")
    (box / "quebrado.zip").write_text("isto não é um zip")
    (box / "pasta").mkdir()
    shutil.copy(wav, box / "pasta/song.wav")
    (box / "pasta/song.ini").write_text(ini("Banda Qualquer", "Inédita", "indie rock"), encoding="utf-8")
    shutil.copy(wav, box / "SOUNDGARDEN - Spoonman (Remastered).wav")
    shutil.copy(wav, box / "rhcp - can't stop.wav")                 # repetida e sem chart: perde para a do zip
    run = lambda: subprocess.run([sys.executable, ROOT / "tools/pipeline/import_library.py", "--from", box, "--to", dest],
                                 capture_output=True, text=True, check=True).stdout
    first = run()
    got = sorted(str(p.relative_to(dest)) for p in dest.glob("*/*/*"))
    assert got == sorted(["Vol2/2 Grunge e Alternativo/RHCP - Can't Stop", "Vol2/1 Audioslave e Soundgarden/SOUNDGARDEN - Spoonman (Remastered)",
                          "Vol4/1 Rock Brasil 80-90/Titãs - Polícia", "Vol6/1 Hard Rock/Skillet feat. Fulano - Hero",
                          "Vol_Extras/Indie Rock/Banda Qualquer - Inédita", "Vol_Extras/_.._Tmp/_.._.._.._x - .._fuga"]), got
    assert not (OUT.parent / "fora").exists() and not list(dest.rglob("*.exe"))
    lib = json.loads((dest / "library.json").read_text(encoding="utf-8"))
    made = {s["title"]: s["transcribed"] for v in lib.values() for s in v["songs"]}
    assert not made["Can't Stop"] and made["Inédita"] and made["Spoonman (Remastered)"], made
    assert "6 músicas importadas" in first and "quebrado.zip não abriu" in first, first
    assert "0 músicas importadas" in run()
    print("  ok  importador: zip, pasta e áudio solto nos discos certos; repetir não duplica")


OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)

if __name__ == "__main__":
    paths = sorted(Path(sys.argv[1]).glob("*/notes.chart"))
    assert paths, "nenhuma música"
    artists()
    imported(Path(sys.argv[1]))
    bad = 0
    with ProcessPoolExecutor() as ex:
        for p, n, (hit, beat, total, tone) in zip(paths, ex.map(reduced, paths), ex.map(heard, paths)):
            ok = hit >= 0.85 and beat >= 0.9 and tone >= 0.8
            bad += not ok
            print(f"  {'ok ' if ok else 'RUIM'} {p.parent.name}: redutor {n}; transpilador achou {hit:.0%} das notas e {beat:.0%} das batidas ({total} notas), e {tone:.0%} dos acordes")
    sys.exit(bool(bad))
