#!/usr/bin/env python3
"""Organiza as músicas de raw_downloads/ nos discos temáticos.

  import_library.py [--from PASTA] [--to songs_input]   importa .zip, pastas e áudio solto
  import_library.py --missing [Vol2]                    mostra o que falta do catálogo

Cada música vai para <destino>/<Disco>/<Categoria>/<Artista - Música>/. Quem não está nas regras de
catalog_manifest.json vai para Vol_Extras/<Gênero>/. Os originais não são alterados, e rodar de novo só
acrescenta o que for novo. Da internet só vem a letra sincronizada (LRCLIB), e LYRICS=off dispensa até isso.
"""
import argparse
import configparser
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import zipfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path, PurePosixPath

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import chart                                      # noqa: E402
from common import AUDIO_EXT, LEADIN_MS, ROOT     # noqa: E402
from pipeline import lyrics_baker, mp3_transpiler               # noqa: E402

MANIFEST = json.loads(Path(__file__).with_name("catalog_manifest.json").read_text(encoding="utf-8"))
EXTRAS = "Vol_Extras"
SKIP = ("preview", "crowd")
MAX_FILE = 400 << 20                              # bytes; um arquivo maior que isso num zip não é música


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower().replace("&", " and ")
    s = re.sub(r"\(.*?\)|\[.*?\]", " ", s)        # (Remastered), [Live]...
    return re.sub(r"^the(?=.)", "", "".join(re.findall(r"[a-z0-9]+", s)))   # P.O.D. = POD, The Beatles = Beatles


def key(artist, title):
    """A mesma música com outra grafia: apelido, maiúsculas, (Remastered)."""
    a = norm(artist)
    return SAME.get(a, a), norm(title) or title


def rules():
    """artista normalizado -> (disco, categoria)"""
    out = {norm(a): (vol, cat) for vol, d in MANIFEST["discs"].items() for cat, songs in d["categories"].items() for a in songs}
    for where, artists in MANIFEST["more_artists"].items():
        out |= {norm(a): tuple(where.split("/", 1)) for a in artists}
    return out | {norm(k): out[norm(v)] for k, v in MANIFEST["aliases"].items()}


RULES = rules()
SAME = {norm(k): norm(v) for k, v in MANIFEST["aliases"].items()}


def place(artist, genre):
    names = [artist, *re.split(r"\s+(?:feat\.?|ft\.?|featuring|with|part\.?|e|x)\s+|\s*[,;/&+]\s*", artist, flags=re.I)]
    for n in names:
        if norm(n) in RULES:
            return RULES[norm(n)]
    return EXTRAS, safe(genre.title()) or "Sem Gênero"


def safe(s):
    """Nome de pasta a partir de texto que veio de arquivo alheio."""
    s = "".join(c for c in s if c.isprintable())
    return re.sub(r'[\\/:*?"<>|]', "_", s).strip(". ")[:80]


def clean(s):
    return re.sub(r"<[^<>]*>", "", s or "").strip().strip('"').strip()       # <color=...> do Clone Hero


# ---------------------------------------------------------------- leitura das fontes

def wanted(name):
    n = name.lower()
    return n in ("notes.chart", "notes.mid", "song.ini") or n.endswith(".lrc") or (Path(n).suffix in AUDIO_EXT and not n.startswith(SKIP))


def split(label, files):
    """files: {nome: caminho} de uma pasta. Devolve [(nome da música, {nome: caminho})]."""
    low = {n.lower() for n in files}
    audio = [n for n in files if Path(n).suffix.lower() in AUDIO_EXT]
    if not audio:
        if "notes.chart" in low or "notes.mid" in low:
            print(f"  AVISO: '{label}' não tem áudio; pulada")
        return []
    if low & {"notes.chart", "notes.mid", "song.ini"} or {Path(n).stem.lower() for n in audio} & {"song", "guitar"}:
        return [(label, files)]
    return [(Path(n).stem, {m: files[m] for m in files if m == n or m.lower() == f"{Path(n).stem.lower()}.lrc"}) for n in audio]


def from_dir(src):
    for d in [src, *sorted(p for p in src.rglob("*") if p.is_dir() and not p.is_symlink())]:
        yield from split(d.name, {p.name: p for p in sorted(d.iterdir()) if p.is_file() and not p.is_symlink() and wanted(p.name)})


def from_zip(path, tmp):
    """O zip é de terceiros: só saem arquivos de música, com nome próprio, para pastas criadas aqui."""
    try:
        with zipfile.ZipFile(path) as z:
            dirs = {}
            for i in z.infolist():
                p = PurePosixPath(i.filename.replace("\\", "/"))
                if i.is_dir() or p.name.startswith("._") or "__MACOSX" in p.parts:
                    continue
                if p.suffix.lower() in (".zip", ".sng", ".rar", ".7z"):
                    print(f"  AVISO: '{p.name}' dentro de {path.name}: extraia antes de importar")
                elif wanted(p.name):
                    if i.file_size > MAX_FILE:
                        print(f"  AVISO: '{p.name}' em {path.name} é grande demais; pulado")
                    else:
                        dirs.setdefault(p.parent, []).append((p.name, i))
            for k, (d, items) in enumerate(sorted(dirs.items())):
                box, files = Path(tempfile.mkdtemp(dir=tmp)), {}
                for n, i in items:
                    out = box / f"{len(files)}{Path(n).suffix.lower()}"
                    with z.open(i) as a, out.open("wb") as b:
                        left = i.file_size            # não confia no tamanho declarado
                        while left > 0 and (chunk := a.read(min(1 << 20, left))):
                            b.write(chunk)
                            left -= len(chunk)
                    files[n] = out
                yield from split(d.name or path.stem, files)
    except (zipfile.BadZipFile, RuntimeError, NotImplementedError, EOFError) as e:
        print(f"  AVISO: {path.name} não abriu ({e}); pulado")


def read_ini(path):
    cp = configparser.ConfigParser(interpolation=None, strict=False)
    try:
        cp.read_string(chart.read_text(path))
    except configparser.Error:
        return {}
    return next((dict(cp[s]) for s in cp.sections() if s.lower() == "song"), {})


def tags(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format_tags=artist,title,genre", "-of", "json", str(path)],
                       capture_output=True, text=True)
    return {k.lower(): v for k, v in json.loads(r.stdout or "{}").get("format", {}).get("tags", {}).items()}


def metadata(label, files):
    low = {n.lower(): p for n, p in files.items()}
    ini = read_ini(low["song.ini"]) if "song.ini" in low else {}
    head = dict(chart.sections(chart.read_text(low["notes.chart"])).get("Song", [])) if "notes.chart" in low else {}
    t = {} if ini.get("artist") and ini.get("name") else tags(next(p for n, p in files.items() if Path(n).suffix.lower() in AUDIO_EXT))
    a, sep, s = label.partition(" - ")
    first = lambda *v: next((c for c in map(clean, v) if c), "")
    return (first(ini.get("artist"), head.get("Artist"), t.get("artist"), a if sep else "") or "Desconhecido",
            first(ini.get("name"), head.get("Name"), t.get("title"), s if sep else label),
            first(ini.get("genre"), head.get("Genre"), t.get("genre")))


# ---------------------------------------------------------------- uma música

def install(job):
    """Copia para uma pasta provisória, cria o chart se faltar, passa pelo redutor e só então põe no lugar."""
    artist, title, genre, files, dst, unzipped = job
    tmp = dst.with_name(f".{dst.name}.tmp")
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    try:
        for n, p in files.items():
            if n.lower() != "notes.mid":
                put = shutil.move if p.is_relative_to(unzipped) else shutil.copyfile      # os originais ficam intactos
                put(p, tmp / (n.lower() if n.lower() in ("notes.chart", "song.ini") else "lyrics.lrc" if n.lower().endswith(".lrc") else safe(n)))
        audio = sorted(p for p in tmp.iterdir() if p.suffix.lower() in AUDIO_EXT)
        cht, made = tmp / "notes.chart", False
        if not cht.exists():
            mp3_transpiler.write(cht, title.replace('"', "'"), artist.replace('"', "'"), *mp3_transpiler.transcribe(audio))
            made = True
        if not (tmp / "song.ini").exists():
            one = lambda s: " ".join(s.split())
            (tmp / "song.ini").write_text(f"[song]\nname = {one(title)}\nartist = {one(artist)}\ngenre = {one(genre)}\n", encoding="utf-8")
        ch = chart.parse(cht, 0, LEADIN_MS)       # completa dificuldades e pistas
        assert all(len(m) == 4 and all(m) for d in ch["by_lanes"] for m in d), "pistas incompletas"
        info = {"artist": artist, "title": title, "genre": genre, "notes": [len(d) for d in ch["diffs"]], "transcribed": made}
        info["lyrics"] = lyrics_baker.find(audio, ch, artist, title, seconds(tmp), LEADIN_MS)[1]
        (tmp / "import.json").write_text(json.dumps(info, ensure_ascii=False) + "\n", encoding="utf-8")
        tmp.rename(dst)
        return info, None
    except (Exception, SystemExit) as e:          # uma música ruim não derruba as outras
        shutil.rmtree(tmp, ignore_errors=True)
        return None, str(e) or type(e).__name__


def seconds(folder):
    """Duração da faixa: o áudio mais longo da pasta."""
    best = 0
    for p in folder.iterdir():
        if p.suffix.lower() in AUDIO_EXT and not p.name.lower().startswith(SKIP):
            r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)], capture_output=True, text=True)
            try:
                best = max(best, float(r.stdout))
            except ValueError:
                pass
    return best


def inventory(dest):
    """songs_input/library.json: tudo o que está pronto para virar disco."""
    out = {}
    print("\nDiscos")
    for vol, d in MANIFEST["discs"].items():
        songs = []
        for f in sorted(p for p in (dest / vol).glob("*/*") if p.is_dir() and not p.name.startswith(".")):
            info = json.loads((f / "import.json").read_text(encoding="utf-8")) if (f / "import.json").exists() else {"title": f.name}
            songs.append(info | {"category": f.parent.name, "folder": str(f.relative_to(dest)), "seconds": round(seconds(f))})
        if not songs:
            continue
        mins, cap = sum(s["seconds"] + LEADIN_MS / 1000 + 3 for s in songs) / 60, d.get("max_minutes", MANIFEST["max_minutes"])
        out[vol] = {"title": d["title"], "minutes": round(mins, 1), "songs": songs}
        print(f"  {vol}: {len(songs)} músicas, {mins:.0f} de {cap} min{'  (passa do limite: as últimas ficam de fora do disco)' if mins > cap else ''}")
    dest.mkdir(parents=True, exist_ok=True)
    (dest / "library.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def run(src, dest):
    src.mkdir(parents=True, exist_ok=True)
    dest.mkdir(parents=True, exist_ok=True)
    have = {key(*p.name.partition(" - ")[::2]) for p in dest.glob("*/*/*") if p.is_dir() and not p.name.startswith(".")}
    with tempfile.TemporaryDirectory(prefix=".import-", dir=dest) as tmp:      # mesmo disco: os arquivos do zip são movidos
        found = list(from_dir(src))
        for z in sorted(p for p in src.rglob("*") if p.is_file() and p.suffix.lower() == ".zip"):
            found += from_zip(z, tmp)
        for p in src.rglob("*.sng"):
            print(f"  AVISO: '{p.name}' é .sng (sem suporte); use a música em pasta ou .zip")
        if not found:
            print(f"Nada para importar em {src}. Coloque ali os .zip ou as pastas das músicas.")
        # Versão com chart ganha da que só tem áudio
        found.sort(key=lambda f: "notes.chart" not in {n.lower() for n in f[1]})
        jobs, seen, old = [], set(), 0
        for label, files in found:
            artist, title, genre = metadata(label, files)
            vol, cat = place(artist, genre)
            dst = dest / vol / cat / (safe(f"{artist} - {title}") or "Sem Nome")
            k = key(*dst.name.partition(" - ")[::2])
            if k in have or dst.exists():
                old += 1
            elif k in seen:
                print(f"  repetida: {artist} - {title}")
            else:
                seen.add(k)
                jobs.append((artist, title, genre, files, dst, Path(tmp)))
        ok = 0
        with ProcessPoolExecutor(4) as ex:
            for (artist, title, _, _, dst, _), (info, err) in zip(jobs, ex.map(install, jobs)):
                if err:
                    print(f"  AVISO: {artist} - {title} ficou de fora ({err})")
                    continue
                ok += 1
                print(f"  {dst.parent.parent.name} / {dst.parent.name}: {artist} - {title}  notas {info['notes']}{'  (notas criadas do áudio)' if info['transcribed'] else ''}{'  + letra' if info['lyrics'] else ''}")
    print(f"{ok} músicas importadas, {old} já estavam no lugar")
    inventory(dest)


def missing(dest, only):
    for vol, d in MANIFEST["discs"].items():
        if only not in ("todos", vol) or not d["categories"]:
            continue
        have = {key(*p.name.partition(" - ")[::2]) for p in (dest / vol).glob("*/*")}
        items = [(a, s) for c in d["categories"].values() for a, songs in c.items() for s in songs]
        lack = [f"  falta {a} - {s}" for a, s in items if key(a, s) not in have]
        print(f"{vol} {d['title']}: {len(items) - len(lack)} de {len(items)}", *lack, sep="\n")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--from", dest="src", type=Path, default=ROOT / "raw_downloads")
    ap.add_argument("--to", dest="dest", type=Path, default=ROOT / "songs_input")
    ap.add_argument("--missing", nargs="?", const="todos", metavar="DISCO")
    a = ap.parse_args()
    dest = a.dest.expanduser().resolve()
    missing(dest, a.missing) if a.missing else run(a.src.expanduser().resolve(), dest)
