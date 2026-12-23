#!/usr/bin/env python3
"""Varre songs_input, converte áudio/charts e monta dist/guitarrero.{bin,cue,chd}."""
import argparse
import configparser
import shutil
import struct
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from xml.sax.saxutils import quoteattr

import chart
import demo_songs
from common import AUDIO_EXT, LEADIN_MS, MAX_CHART_BYTES, ROOT, SDK_BIN, run

SKIP_STEMS = ("preview", "crowd")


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


def find_songs(src):
    ok = []
    for f in sorted(p for p in src.rglob("*") if p.is_dir()):
        names = {p.name.lower(): p for p in f.iterdir()}
        audio = [p for n, p in sorted(names.items())
                 if p.suffix.lower() in AUDIO_EXT and not n.startswith(SKIP_STEMS)]
        if "notes.chart" not in names:
            if "notes.mid" in names:
                print(f"  AVISO: '{f.name}' só tem notes.mid (sem suporte); pulada")
            continue
        if not audio:
            print(f"  AVISO: '{f.name}' não tem áudio; pulada")
            continue
        ok.append((f, names["notes.chart"], audio))
    for p in src.rglob("*.sng"):
        print(f"  AVISO: '{p.name}' é .sng (sem suporte); baixe como pasta/zip")
    return ok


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
    ap.add_argument("--work", required=True)
    ap.add_argument("--out", required=True, help="caminho sem extensão")
    ap.add_argument("--songs", default=ROOT / "songs_input")
    ap.add_argument("--no-chd", action="store_true")
    a = ap.parse_args()
    work, out, assets = Path(a.work).resolve(), Path(a.out).resolve(), Path(a.assets).resolve()
    work.mkdir(parents=True, exist_ok=True)
    out.parent.mkdir(parents=True, exist_ok=True)

    songs = find_songs(Path(a.songs))
    if not songs:
        print("  songs_input vazia: usando as músicas de demonstração")
        songs = find_songs(demo_songs.generate(work / "demo")[0].parent)
    if len(songs) > 98:
        raise SystemExit(f"ERRO: {len(songs)} músicas; o CD aceita no máximo 98 faixas de áudio")

    parsed = []
    for folder, cpath, audio in songs:
        ini = read_ini(folder)
        try:
            ch = chart.parse(cpath, float(ini.get("delay", 0) or 0), LEADIN_MS)
        except (ValueError, KeyError, IndexError) as e:
            print(f"  AVISO: chart de '{folder.name}' inválido ({e}); pulada")
            continue
        m = ch["meta"]
        title = ini.get("name") or m.get("Name") or folder.name
        artist = ini.get("artist") or m.get("Artist") or ""
        key = "".join(c if c.isalnum() else "_" for c in folder.name)[:60]
        parsed.append((title, artist, ch, audio, work / f"{key}.wav"))
    if not parsed:
        raise SystemExit("ERRO: nenhuma música válida")
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(lambda p: convert_audio(p[3], p[4]), parsed))

    entries, files, tracks, total = [], [], [], 0
    for i, (title, artist, ch, _, wav) in enumerate(parsed):
        with wave.open(str(wav)) as w:
            audio_ms = w.getnframes() * 1000 // w.getframerate()
        length = min(audio_ms, max(ch["end_ms"] + 2500, audio_ms - 1500))
        blob = chart.pack(ch, length)
        if len(blob) > MAX_CHART_BYTES:
            raise SystemExit(f"ERRO: chart de '{title}' tem {len(blob)} bytes (máx. {MAX_CHART_BYTES})")
        cht = work / f"SONG{i:02d}.CHT"
        cht.write_bytes(blob)
        counts = [len(d) for d in ch["diffs"]]
        entries.append(latin(title, 40) + latin(artist, 32)
                       + struct.pack("<BBHI4H", i + 2, sum(1 << k for k, c in enumerate(counts) if c), int(any(ch["bass"])), length, *counts)
                       + b"\0" * 8)
        files.append((cht.name, cht))
        tracks.append(wav)
        total += audio_ms + 2000
        print(f"  faixa {i + 2:02d}  {title} - {artist}  {length // 60000}:{length // 1000 % 60:02d}  notas {counts}{' + baixo' if any(ch['bass']) else ''}")
    mins = total / 60000
    print(f"  áudio total: {mins:.1f} min")
    if mins > 98:
        raise SystemExit("ERRO: passa do limite de endereçamento do CD (99 min). Tire músicas.")
    if mins > 74:
        print("  AVISO: acima de 74 min; roda no emulador, mas não cabe num CD-R comum")

    (work / "SONGS.BIN").write_bytes(b"GSNG" + struct.pack("<I", len(entries)) + b"\0" * 8 + b"".join(entries))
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
