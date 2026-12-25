#!/usr/bin/env python3
"""Varre songs_input, converte áudio/charts e monta dist/guitarrero.{bin,cue,chd}."""
import argparse
import configparser
import json
import re
import shutil
import struct
import subprocess
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from xml.sax.saxutils import quoteattr

import chart
import demo_songs
import house_song
from pipeline import lyrics_baker, mp3_transpiler
from common import AUDIO_EXT, LEADIN_MS, MAX_CHART_BYTES, ROOT, SDK_BIN, run

SKIP_STEMS = ("preview", "crowd")
MANIFEST = json.loads((ROOT / "tools/pipeline/catalog_manifest.json").read_text(encoding="utf-8"))
VOLUMES = MANIFEST["discs"]


def read_ini(folder):
    for p in folder.iterdir():
        if p.name.lower() == "song.ini":
            cp = configparser.ConfigParser(interpolation=None, strict=False)
            try:
                cp.read_string(chart.read_text(p))
            except configparser.Error:
                return {}
            for s in cp.sections():
                if s.lower() == "song":
                    return dict(cp[s])
    return {}


def is_audio(p):
    return p.is_file() and p.suffix.lower() in AUDIO_EXT and not p.name.lower().startswith(SKIP_STEMS)


def find_songs(src, work=None):
    """Devolve (nome, chart, áudios, categoria, ini). Cada pasta com áudio é uma música; áudio solto numa
    pasta que não é de música vira uma música por arquivo. Sem .chart, o transpilador escuta e cria um."""
    ok, skip = [], (() if src != ROOT / "songs_input" else tuple(src / d for d in VOLUMES))
    for f in sorted([src, *(p for p in src.rglob("*") if p.is_dir())]):
        if any(f == s or s in f.parents for s in skip):
            continue
        names = {p.name.lower(): p for p in f.iterdir()}
        audio = [p for _, p in sorted(names.items()) if is_audio(p)]
        cpath = names.get("notes.chart")
        if not audio:
            if cpath:
                print(f"  AVISO: '{f.name}' não tem áudio; pulada")
            continue
        # Pasta de uma música só: tem chart, song.ini ou as faixas separadas do Clone Hero
        one = f != src and (cpath or "song.ini" in names or any(p.stem.lower() in ("song", "guitar") for p in audio))
        groups = [(f, audio)] if one else [(p, [p]) for p in audio]
        for item, au in groups:
            up = [q.name for q in item.relative_to(src).parents if q.name]     # pasta mais externa = categoria
            cat = up[-1] if up else ""
            chart_path = cpath if one else None
            if not chart_path:
                chart_path = mp3_transpiler.cached(au, work / "transpilados") if work else None
            if chart_path:
                ok.append((item.name if one else item.stem, chart_path, au, cat, read_ini(f) if one else {}))
    for p in src.rglob("*.sng"):
        print(f"  AVISO: '{p.name}' é .sng (sem suporte); use a música em pasta")
    return ok


def seconds(audio):
    """Duração da música: o mais longo dos áudios."""
    out = [subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)], capture_output=True, text=True).stdout for p in audio]
    return max((float(s) for s in out if re.fullmatch(r"[\d.]+\s*", s)), default=0)


def convert_audio(audio, dst):
    if dst.exists() and dst.stat().st_mtime > max(a.stat().st_mtime for a in audio):
        return
    cmd = ["ffmpeg", "-v", "error", "-y"]
    for a in audio:
        cmd += ["-i", a]
    pre = "".join(f"[{i}:a]" for i in range(len(audio)))
    mix = f"{pre}amix=inputs={len(audio)}:normalize=0:duration=longest," if len(audio) > 1 else "[0:a]"
    fc = (f"{mix}aformat=channel_layouts=stereo,loudnorm=I=-15:TP=-1.5:LRA=11,"
          f"aresample=44100,adelay={LEADIN_MS}:all=1,apad=pad_dur=1[o]")
    tmp = dst.with_suffix(".tmp.wav")
    run(cmd + ["-filter_complex", fc, "-map", "[o]", "-map_metadata", "-1", "-fflags", "+bitexact",
               "-flags:a", "+bitexact", "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le", tmp])
    tmp.rename(dst)


def latin(s, n):
    s = "".join(c if c.encode("latin-1", "ignore") else "?" for c in s)
    return s.encode("latin-1")[: n - 1].ljust(n, b"\0")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--exe", required=True)
    ap.add_argument("--assets", required=True)
    ap.add_argument("--work")
    ap.add_argument("--out", help="caminho sem extensão")
    ap.add_argument("--disc", choices=VOLUMES, help="volume do catálogo: sai em build/discs/")
    ap.add_argument("--songs", type=Path, default=ROOT / "songs_input")
    ap.add_argument("--title", default="", help="nome do disco, mostrado no menu")
    ap.add_argument("--max-min", type=float, default=98, help="minutos de áudio; o que passar fica de fora")
    ap.add_argument("--no-chd", action="store_true")
    ap.add_argument("--demo", action="store_true", help="disco de teste, com as músicas de demo_songs.py")
    a = ap.parse_args()
    if a.disc:
        v = VOLUMES[a.disc]
        a.songs, a.title = a.songs / a.disc, v["title"]
        a.max_min = v.get("max_minutes", MANIFEST["max_minutes"])
        a.work, a.out = ROOT / "build/disc_vol" / a.disc, ROOT / "build/discs" / v["file"]
        if not a.songs.is_dir():
            raise SystemExit(f"ERRO: {a.songs} não existe. Veja o que falta com: make missing DISC={a.disc}")
    work, out, assets = Path(a.work).resolve(), Path(a.out).resolve(), Path(a.assets).resolve()
    work.mkdir(parents=True, exist_ok=True)
    out.parent.mkdir(parents=True, exist_ok=True)

    songs = [] if a.demo else find_songs(a.songs.resolve(), work)
    if not songs and a.disc:
        raise SystemExit(f"ERRO: nenhuma música em {a.songs}")
    demo = not songs
    if demo:
        if not a.demo:
            print("  songs_input vazia: o disco sai com a música de fábrica")
        songs = find_songs(demo_songs.generate(work / "demo")[0].parent if a.demo else house_song.generate(work / "casa").parent)
    if len(songs) > 98:
        raise SystemExit(f"ERRO: {len(songs)} músicas; o CD aceita no máximo 98 faixas de áudio")

    parsed = []
    for name, cpath, audio, cat, ini in songs:
        try:
            ch = chart.parse(cpath, float(ini.get("delay", 0) or 0), LEADIN_MS)
        except (ValueError, KeyError, IndexError) as e:
            print(f"  AVISO: chart de '{name}' inválido ({e}); pulada")
            continue
        m = ch["meta"]
        title = ini.get("name") or m.get("Name") or name
        artist = ini.get("artist") or m.get("Artist") or ""
        key = "".join(c if c.isalnum() else "_" for c in name)[:60]
        lyr, src = lyrics_baker.find(audio, ch, artist, title, seconds(audio), LEADIN_MS, folder=cpath.parent == audio[0].parent, net=not demo)
        parsed.append((title, artist, ch, audio, work / f"{key}.wav", cat, lyr, src))
    if not parsed:
        raise SystemExit("ERRO: nenhuma música válida")
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(lambda p: convert_audio(p[3], p[4]), parsed))

    # Categorias: nome da pasta sem o número de ordem; no máximo 6 abas
    cats = sorted({p[5] for p in parsed if p[5]})[:6]
    entries, files, tracks, total = [], [], [], 0
    for title, artist, ch, _, wav, cat, lyr, src in parsed:
        i = len(entries)
        with wave.open(str(wav)) as w:
            audio_ms = w.getnframes() * 1000 // w.getframerate()
        if (total + audio_ms + 2000) / 60000 > a.max_min:
            print(f"  AVISO: '{title}' passa de {a.max_min:g} min; ficou de fora")
            continue
        length = min(audio_ms, max(ch["end_ms"] + 2500, audio_ms - 1500))
        blob = chart.pack(ch, length)
        if len(blob) > MAX_CHART_BYTES:
            raise SystemExit(f"ERRO: chart de '{title}' tem {len(blob)} bytes (máx. {MAX_CHART_BYTES})")
        cht = work / f"SONG{i:02d}.CHT"
        cht.write_bytes(blob)
        counts = [len(d) for d in ch["diffs"]]
        entries.append(latin(title, 40) + latin(artist, 32)
                       + struct.pack("<BBHI5HB", i + 2, sum(1 << k for k, c in enumerate(counts) if c), int(any(ch["bass"])), length, *counts,
                                     cats.index(cat) if cat in cats else 255)
                       + b"\0" * 5)
        files.append((cht.name, cht))
        baked = work / f"SONG{i:02d}.PSXLYRIC"
        baked.write_bytes(lyrics_baker.bake(lyr, title))
        files.append((f"SONG{i:02d}.LYR", baked))       # ISO 9660 nível 1: extensão de três letras
        tracks.append(wav)
        total += audio_ms + 2000
        print(f"  faixa {i + 2:02d}  {title} - {artist}  {length // 60000}:{length // 1000 % 60:02d}  notas {counts}{' + baixo' if any(ch['bass']) else ''}{f' + letra ({src})' if lyr else ''}")
    mins = total / 60000
    print(f"  áudio total: {mins:.1f} min")
    if mins > 74:
        print("  AVISO: acima de 74 min; roda no emulador, mas não cabe num CD-R comum")

    (work / "SONGS.BIN").write_bytes(b"GSNG" + struct.pack("<IB7x", len(entries), len(cats)) + latin(a.title, 32)
        + b"".join(latin(re.sub(r"^\d+[ ._-]*", "", c), 32) for c in cats).ljust(192, b"\0") + b"".join(entries))
    (work / "SYSTEM.CNF").write_bytes(b"BOOT=cdrom:\\GUITAR.EXE;1\r\nTCB=4\r\nEVENT=10\r\nSTACK=801FFFF0\r\n")
    q = lambda p: quoteattr(str(p))
    xml = ['<?xml version="1.0" encoding="UTF-8"?>',
           f'<iso_project image_name={q(out.with_suffix(".bin"))} cue_sheet={q(out.with_suffix(".cue"))}>',
           '<track type="data"><identifiers system="PLAYSTATION" application="PLAYSTATION" volume="GUITARRERO"'
           ' volume_set="GUITARRERO" publisher="QUINTAL" data_preparer="MKPSXISO"/><directory_tree>',
           f'<file name="SYSTEM.CNF" type="data" source={q(work / "SYSTEM.CNF")}/>',
           f'<file name="GUITAR.EXE" type="data" source={q(Path(a.exe).resolve())}/>',
           f'<file name="SONGS.BIN" type="data" source={q(work / "SONGS.BIN")}/>',
           f'<file name="TEX.PAK" type="data" source={q(assets / "TEX.PAK")}/>',
           f'<file name="SFX.PAK" type="data" source={q(assets / "SFX.PAK")}/>',
           '<dir name="CHARTS">']
    xml += [f'<file name="{n}" type="data" source={q(p)}/>' for n, p in files]
    xml += ['</dir><dummy sectors="300"/></directory_tree></track>']
    xml += [f'<track type="audio" source={q(w)}/>' for w in tracks] + ["</iso_project>"]
    (work / "iso.xml").write_text("\n".join(xml), encoding="utf-8")
    run([SDK_BIN / "mkpsxiso", "-y", work / "iso.xml"], cwd=work)

    cue = out.with_suffix(".cue")        # caminho relativo, para copiar a pasta livremente
    txt = cue.read_text()
    cue.write_text("\n".join(f'FILE "{out.name}.bin" BINARY' if l.startswith("FILE") else l for l in txt.splitlines()) + "\n")
    if not a.no_chd:
        chd = out.with_suffix(".chd")
        run([shutil.which("chdman") or "chdman", "createcd", "-f", "-i", cue, "-o", chd], cwd=out.parent)
        print(f"  {chd.relative_to(ROOT) if chd.is_relative_to(ROOT) else chd}: {chd.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
