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

import numpy as np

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
    same = sum(chord(true, t)[:2].rstrip("dm57") == chord(got, t)[:2].rstrip("dm57") for t in mids) / len(mids)      # só a raiz: C, C# ou Db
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


def apart():
    """Com o Node, o conversor separa os instrumentos e dá as mesmas notas da web; sem ele, segue a banda inteira e avisa."""
    src = ROOT / "tests/songs/songs/rock-da-mula-sem-cabeca.mp3"
    out = OUT / "separada.chart"
    mp3_transpiler.write(out, "separada", "", *mp3_transpiler.listen([src]))
    whole = mp3_transpiler.transcribe([src])
    c = chart.parse(out)
    n = [len(d) for d in c["diffs"]]
    assert n[0] < n[1] < n[2] < n[3] == n[4] and n[3] > 150 and c["chords"], n
    assert [q[0] for q in mp3_transpiler.listen([src])[2]["Expert"]] != [q[0] for q in whole[2]["Expert"]], "não separou nada"
    which, mp3_transpiler.shutil.which = mp3_transpiler.shutil.which, lambda _: None
    try:
        assert mp3_transpiler.listen([src])[2]["Expert"] == whole[2]["Expert"]
    finally:
        mp3_transpiler.shutil.which = which
    print(f"  ok  instrumentos separados: {'/'.join(map(str, n))} notas de guitarra; sem Node, segue a banda inteira")


def fade():
    """Melodia e, no fim, um acorde só que some em 15 s, com coro e chiado: uma nota longa e nada depois dela (issue 40)."""
    rate, rng, scale = mp3_transpiler.SR, np.random.default_rng(2), (220, 262, 330, 392, 440, 349)
    x, k = np.zeros(rate * 45), np.arange(int(rate * .3)) / rate
    for b in range(56):
        hz, i = scale[rng.integers(6)] * 2, int(b * rate / 2)
        x[i:i + len(k)] += .4 * np.minimum(1, k / .005) * np.exp(-4 * k) * sum(np.sin(2 * np.pi * hz * h * k) / h for h in (1, 2, 3))
    k = np.arange(rate * 15) / rate
    for hz in (110, 165, 220, 277, 330, 440):                       # três vozes quase afinadas: treme como o fim de uma gravação de verdade
        x[28 * rate:43 * rate] += .1 * np.exp(-k / 5) * np.minimum(1, (15 - k) / 3) * sum(v * np.sin(2 * np.pi * hz * d * h * k + rng.uniform(0, 6)) / h for d, v in ((1, 1), (1.004, .45), (.997, .45)) for h in (1, 2, 3))
    x[28 * rate:43 * rate] += .02 * np.exp(-k / 5) * rng.normal(0, 1, len(k))
    decode, mp3_transpiler.decode = mp3_transpiler.decode, lambda _: x.astype(np.float32)
    try:
        out = OUT / "sumindo.chart"
        mp3_transpiler.write(out, "sumindo", "", *mp3_transpiler.transcribe([Path("sumindo")]))
    finally:
        mp3_transpiler.decode = decode
    end = [n for n in chart.parse(out)["diffs"][3] if n[0] > 27900]
    assert len(end) == 1 and abs(end[0][0] - 28000) < 80 and end[0][1] > 2000, f"fim: {end}"
    print(f"  ok  som sumindo: uma nota só, de {end[0][1]} ms")


def crowded():
    """Som cheio, trecho baixinho e bateria sozinha: sem nota esticada, sem vazio e sem nota de tambor (issue 40)."""
    rate, rng, scale = mp3_transpiler.SR, np.random.default_rng(1), (220, 247, 262, 294, 330, 349, 392, 440)

    def song(kind):
        x, true = np.zeros(rate * 40), []

        def add(t, y):
            i = int(t * rate)
            x[i:i + len(y)] += y[:len(x) - i]

        def tone(t, hz, dur, vol):
            k = np.arange(int(dur * rate)) / rate
            add(t, vol * np.minimum(1, k / .005) * np.exp(-1.5 * k) * sum(np.sin(2 * np.pi * hz * h * k) / h for h in (1, 2, 3)))

        for b in range(78):
            t, mid = b / 2, 12 <= b / 2 < 26
            if kind != "baixinho" or not mid:                       # bumbo no tempo, caixa entre as notas
                k = np.arange(int(.12 * rate)) / rate
                add(t, .6 * np.exp(-30 * k) * np.sin(2 * np.pi * 70 * k) + .1 * np.exp(-200 * k) * rng.normal(0, 1, len(k)))      # corpo grave e estalo
            if kind == "bateria":
                add(t + .125, .4 * np.exp(-40 * k) * np.diff(rng.normal(0, .5, len(k) + 1)) + .2 * np.exp(-40 * k) * np.sin(2 * np.pi * 190 * k))
            if kind == "cheio" and b % 4 == 0:
                for hz in (110, 165, 220, 277, 330):
                    tone(t, hz, 2.1, .18)
            for h in (0, .25):
                tone(t + h, scale[rng.integers(8)] * 2, .3, .012 if kind == "baixinho" and mid else .25)
                true.append(int((t + h) * 1000))
        return (x + rng.normal(0, .12, len(x)) if kind == "cheio" else x).astype(np.float32), true

    decode = mp3_transpiler.decode
    for kind in ("cheio", "baixinho", "bateria"):
        x, true = song(kind)
        mp3_transpiler.decode = lambda _: x
        try:
            out = OUT / f"{kind}.chart"
            mp3_transpiler.write(out, kind, "", *mp3_transpiler.transcribe([Path(kind)]))
        finally:
            mp3_transpiler.decode = decode
        d = chart.parse(out)["diffs"][3]
        big = [n[0] for n in d if bin(n[2]).count("1") > 2]             # em volta destas o gerador abre 300 ms de propósito (issue 42)
        true = [t for t in true if not any(20 < abs(t - b) < 320 for b in big)]
        hit, right = near(true, [n[0] for n in d]), near([n[0] for n in d], true)
        hole = max(b[0] - a[0] - a[1] for a, b in zip(d, d[1:]))
        long = max(n[1] for n in d)
        assert hit >= .8 and right >= .9 and hole <= 1000 and long <= 1000, f"{kind}: achou {hit:.0%}, certas {right:.0%}, vazio {hole} ms, nota de {long} ms"
        print(f"  ok  som {kind}: {hit:.0%} das notas achadas, {right:.0%} certas, maior vazio {hole} ms, maior nota {long} ms")


OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)

if __name__ == "__main__":
    paths = sorted(Path(sys.argv[1]).glob("*/notes.chart"))
    assert paths, "nenhuma música"
    artists()
    crowded()
    fade()
    apart()
    imported(Path(sys.argv[1]))
    bad = 0
    with ProcessPoolExecutor() as ex:
        for p, n, (hit, beat, total, tone) in zip(paths, ex.map(reduced, paths), ex.map(heard, paths)):
            ok = hit >= 0.85 and beat >= 0.9 and tone >= 0.8
            bad += not ok
            print(f"  {'ok ' if ok else 'RUIM'} {p.parent.name}: redutor {n}; transpilador achou {hit:.0%} das notas e {beat:.0%} das batidas ({total} notas), e {tone:.0%} dos acordes")
    sys.exit(bool(bad))
