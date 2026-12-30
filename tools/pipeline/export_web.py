#!/usr/bin/env python3
"""Gera os dados das versões web e Android: catálogo, notas, sprites, sons e áudio.

  export_web.py                  a música de fábrica (a que vai para o site)
  export_web.py --songs PASTA    também as de PASTA: use só músicas que você pode publicar

shared/ é a fonte (catalog.json e charts/); web/data recebe uma cópia, para o deploy ser só estático.
O formato está em shared/README.md.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import build_disc                                 # noqa: E402
import chart                                      # noqa: E402
import house_song                                 # noqa: E402
from pipeline import lyrics_baker                 # noqa: E402
from common import ROOT, find_audio, run          # noqa: E402

SHARED, WEB, GEN = ROOT / "shared", ROOT / "web", ROOT / "build/gen"
LEAD = 2000                                       # ms de silêncio no começo de cada áudio
DEMO = "quintal"
CATS = {DEMO: "Da Casa", "Vol1": "Rock Clássico", "Vol2": "Grunge e Alternativo", "Vol3": "Metal e Hardcore",
        "Vol4": "Rock Brasil", "Vol5": "Gospel Brasil", "Vol6": "Gospel Internacional", "Vol_Extras": "Extras"}


def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def mp3(srcs, dst, af, rate="112k", channels="2"):
    if dst.exists() and dst.stat().st_mtime > max(s.stat().st_mtime for s in srcs):
        return
    cmd = ["ffmpeg", "-v", "error", "-y"]
    for s in srcs:
        cmd += ["-i", s]
    mix = "".join(f"[{i}:a]" for i in range(len(srcs))) + f"amix=inputs={len(srcs)}:normalize=0:duration=longest,"
    run(cmd + ["-filter_complex", mix + af, "-map_metadata", "-1", "-fflags", "+bitexact", "-ac", channels, "-ar", "44100", "-b:a", rate, dst])


def length_ms(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    return round(float(r.stdout) * 1000)


def web_notes(diffs, by_lanes):
    """[ms, duração, marcas, m2, m4, m5, m6] das quatro dificuldades."""
    return [[[ms, sus, fl, *w] for (ms, sus, _, fl), w in zip(d, ws)] for d, ws in zip(diffs[:4], by_lanes)]


def song(item, cat, private=False):
    name, cpath, audio, _, ini = item
    ch = chart.parse(cpath, float(ini.get("delay", 0) or 0), LEAD)
    title = ini.get("name") or ch["meta"].get("Name") or name
    artist = ini.get("artist") or ch["meta"].get("Artist") or ""
    sid = slug(f"{artist} {title}" if cat != DEMO else title)
    mp3(audio, WEB / "songs" / f"{sid}.mp3", f"loudnorm=I=-15:TP=-1.5:LRA=11,adelay={LEAD}:all=1")
    data = {"v": 1, "id": sid, "beats": [b & 0x7FFFFFFF for b in ch["beats"]],
            "bars": [i for i, b in enumerate(ch["beats"]) if b >> 31], "solos": ch["solos"],
            "notes": web_notes(ch["diffs"], ch["by_lanes"])}
    low = web_notes(ch["bass"], ch["bass_lanes"])
    if all(low):
        data["parts"] = {"baixo": {"notes": low}}
    if ch["chords"]:
        data["chords"] = ch["chords"]
    tune = cpath.with_name("melody.json")
    if tune.exists():
        data["melody"] = [[ms + LEAD, sus, tall] for ms, sus, tall in json.loads(tune.read_text())]
    if cat == DEMO or private:                    # letra de terceiros não vai para o site: o jogo busca na hora
        lines, _ = lyrics_baker.find(audio, ch, artist, title, build_disc.seconds(audio), LEAD, folder=cpath.parent == audio[0].parent, net=private)
        if lines:
            data["lyrics"] = lines
    (SHARED / "charts" / f"{sid}.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
    return {"id": sid, "title": title, "artist": artist, "category": cat, "length_ms": length_ms(WEB / "songs" / f"{sid}.mp3"),
            "notes": [len(d) for d in ch["diffs"][:4]], **({"parts": {"baixo": {"notes": [len(d) for d in low]}}} if all(low) else {}), **({"melody": len(data["melody"])} if "melody" in data else {}), "chart": f"charts/{sid}.json", "audio": f"songs/{sid}.mp3"}


def main():
    global SHARED, WEB
    ap = argparse.ArgumentParser()
    ap.add_argument("--songs", type=Path)
    ap.add_argument("--pack", type=Path, help="só as músicas de --songs, numa pasta para copiar para o celular")
    a = ap.parse_args()
    if a.pack:
        SHARED = WEB = a.pack.resolve()
    for d in (SHARED / "charts", WEB / "songs", *(() if a.pack else (WEB / "data", WEB / "assets"))):
        d.mkdir(parents=True, exist_ok=True)
    work = ROOT / "build/web"
    demo = house_song.generate(work / "casa").parent
    todo = [] if a.pack else [(s, DEMO) for s in build_disc.find_songs(demo)]
    if a.songs:
        for vol in list(CATS)[1:]:
            if (a.songs / vol).is_dir():
                todo += [(s, vol) for s in build_disc.find_songs((a.songs / vol).resolve(), work)]
    for old in (SHARED / "charts").glob("*.json"):
        old.unlink()
    with ThreadPoolExecutor(4) as ex:
        songs = list(ex.map(lambda t: song(*t, private=bool(a.pack)), todo))
    used = {s["category"] for s in songs}
    cat = {"v": 1, "lead_ms": LEAD, "difficulties": ["Fácil", "Médio", "Difícil", "Expert"], "lanes": [2, 4, 5, 6],
           "categories": [{"id": k, "name": v} for k, v in CATS.items() if k in used], "songs": songs}
    (SHARED / "catalog.json").write_text(json.dumps(cat, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    if a.pack:
        print(f"{len(songs)} músicas em {WEB}")
        return
    shutil.rmtree(WEB / "data")
    (WEB / "data").mkdir()
    for f in ("catalog.json", "server.json", "phrases.json", "nomes.json", "apresenta.json", "vida.json", "quintal.json", "treino.json", "causo.json", "causo-bonecos.json", "causo-arquivos.json"):
        shutil.copy(SHARED / f, WEB / "data")
    shutil.copytree(SHARED / "charts", WEB / "data/charts")

    for f in ("atlas.png", "atlas.json"):
        shutil.copy(GEN / f, WEB / "assets")
    for f in ("Sancreek-Regular", "NewRocker-Regular", "GermaniaOne-Regular"):
        shutil.copy(ROOT / f"assets/raw/{f}.ttf", WEB / "assets")
    for n in ("miss", "miss2", "go", "ambience", "starpower", "gameover", "snap", "wrong"):
        mp3([find_audio(ROOT / "assets/sfx", n) or GEN / f"{n.upper()}.VAG"], WEB / "assets" / f"{n}.mp3", "anull", "80k", "2" if n == "starpower" else "1")          # o uivo se espalha nos dois ouvidos
    for s in songs:
        print(f"  {s['category']:8s} {s['title']} - {s['artist']}  notas {s['notes']}")


if __name__ == "__main__":
    main()
