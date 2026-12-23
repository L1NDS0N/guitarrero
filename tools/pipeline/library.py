#!/usr/bin/env python3
"""Organiza a coleção que você já tem nos discos temáticos do catálogo.

  library.py importar PASTA [DESTINO]
                              procura as músicas do catálogo em PASTA (músicas em pasta com notes.chart
                              ou arquivos de áudio soltos) e copia para DESTINO (songs_input)/<disco>/<categoria>/
  library.py faltando [Vol2]  mostra o que cada disco já tem e o que falta

Não baixa nada: o áudio é seu e fica fora do Git.
"""
import json
import re
import shutil
import subprocess
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import AUDIO_EXT, ROOT                # noqa: E402

CATALOG = Path(__file__).with_name("catalog_manifest.json")
DEST = ROOT / "songs_input"


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower().replace("&", " and ")
    s = re.sub(r"\(.*?\)|\[.*?\]", " ", s)        # (Remastered), [Live]...
    return "".join(re.findall(r"[a-z0-9]+", s))    # P.O.D. = POD, AC/DC = ACDC


def safe(s):
    return re.sub(r'[\\/:*?"<>|]', "_", s).strip(". ")


def wanted(dest=DEST):
    """(disco, categoria, artista, música, pasta de destino)"""
    for vol, d in json.loads(CATALOG.read_text(encoding="utf-8"))["discs"].items():
        for cat, artists in d["categories"].items():
            for artist, songs in artists.items():
                for s in songs:
                    yield vol, cat, artist, s, dest / vol / cat / safe(f"{artist} - {s}")


def tags(audio):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format_tags=artist,title", "-of", "json", str(audio)],
                       capture_output=True, text=True)
    t = {k.lower(): v for k, v in json.loads(r.stdout or "{}").get("format", {}).get("tags", {}).items()}
    return t.get("artist", ""), t.get("title", "")


def candidates(src):
    """(artista, título, caminho) de cada pasta de música e de cada áudio solto."""
    import chart
    for f in [src, *(p for p in src.rglob("*") if p.is_dir())]:
        cht = next((p for p in f.iterdir() if p.name.lower() == "notes.chart"), None)
        if cht:
            m = dict(chart.sections(chart.read_text(cht)).get("Song", []))
            yield m.get("Artist", "").strip('"'), m.get("Name", "").strip('"'), f
        else:
            for p in f.iterdir():
                if p.is_file() and p.suffix.lower() in AUDIO_EXT:
                    yield (*tags(p), p)


def importar(src, dest=DEST):
    index = {}
    for artist, title, path in candidates(src):
        base = path.name if path.is_dir() else path.stem
        a, _, t = base.partition(" - ")
        for key in ((norm(artist), norm(title)), (norm(a), norm(t))):
            if key[1] and (key not in index or path.is_dir()):    # quem tem chart ganha do áudio solto
                index[key] = path
    n = 0
    for vol, _, artist, song, dst in wanted(dest):
        path = index.get((norm(artist), norm(song)))
        if not path or dst.exists():
            continue
        if path.is_dir():
            shutil.copytree(path, dst)
        else:
            dst.mkdir(parents=True)
            shutil.copy2(path, dst / f"song{path.suffix.lower()}")
            (dst / "song.ini").write_text(f"[song]\nname = {song}\nartist = {artist}\n", encoding="utf-8")
        n += 1
        print(f"  {vol}: {artist} - {song}")
    print(f"{n} músicas importadas")


def faltando(only=None):
    vols = {}
    for vol, _, artist, song, dst in wanted():
        vols.setdefault(vol, []).append((dst.exists(), f"{artist} - {song}"))
    for vol, items in vols.items():
        if only in (None, vol):
            print(f"{vol}: {sum(ok for ok, _ in items)}/{len(items)}")
            print("\n".join(f"  falta {name}" for ok, name in items if not ok))


if __name__ == "__main__":
    if len(sys.argv) in (3, 4) and sys.argv[1] == "importar":
        importar(*(Path(p).expanduser().resolve() for p in sys.argv[2:]))
    elif len(sys.argv) in (2, 3) and sys.argv[1] == "faltando":
        faltando(*sys.argv[2:])
    else:
        raise SystemExit(__doc__)
