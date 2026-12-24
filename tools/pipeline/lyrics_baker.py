#!/usr/bin/env python3
"""Letra sincronizada: acha, limpa e compila para o PS1.

  lyrics_baker.py PASTA_DA_MUSICA [--out letra.PSXLYRIC]   mostra (e grava) o que vai para o disco

Ordem de busca: .lrc da pasta (o que se edita à mão vale mais), eventos `lyric` do notes.chart e LRCLIB. O que vem
da internet fica em lyrics.lrc, ao lado da música, para corrigir e para os próximos builds não precisarem de rede.
Um lyrics.lrc sem versos quer dizer "sem letra"; apague-o para procurar de novo. LYRICS=off não usa a rede.

PSXLYRIC (little-endian): u16 linhas; linhas x {u32 início_ms, u32 fim_ms, char texto[48]}. No disco vira SONGnn.LYR.
A leitura do .lrc e a quebra dos versos são iguais em web/js/lyrics.js e Lyrics.java.
"""
import argparse
import json
import os
import re
import struct
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from common import AUDIO_EXT, LEADIN_MS            # noqa: E402

API = os.environ.get("LRCLIB_URL", "https://lrclib.net")
ONLINE = os.environ.get("LYRICS", "on") != "off"
AGENT = "rhythm-game-lyrics/1.0"
MAX_CHARS, TEXT, MAX_BYTES = 44, 48, 8192
MAX_LINES = (MAX_BYTES - 2) // (8 + TEXT)
NONE = "[re:LRCLIB nao tem letra sincronizada desta musica. Escreva os versos aqui ou apague este arquivo para procurar de novo]\n"
_down = False                                      # a rede falhou uma vez: não insiste a cada música


# ---------------------------------------------------------------- texto e tempo

def ascii_only(s):
    s = s.translate({0x2018: "'", 0x2019: "'", 0x201C: '"', 0x201D: '"', 0x2013: "-", 0x2014: "-", 0x2026: "...", 0xDF: "ss",
                     0xC6: "AE", 0xE6: "ae", 0xD8: "O", 0xF8: "o", 0x142: "l", 0x141: "L"})
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return " ".join("".join(c for c in s if c.isprintable() or c == " ").split())


def split(s):
    """Versos de até 44 letras, o mais parelhos que der."""
    words = [w[i:i + MAX_CHARS] for w in s.split() for i in range(0, len(w), MAX_CHARS)]
    s = " ".join(words)
    n = -(-len(s) // MAX_CHARS)
    while n > 1:
        for limit in range(-(-len(s) // n), MAX_CHARS + 1):
            out = [""]
            for w in words:
                if out[-1] and len(out[-1]) + 1 + len(w) > limit:
                    out.append(w)
                else:
                    out[-1] += (" " if out[-1] else "") + w
            if len(out) == n and max(map(len, out)) <= limit:
                return out
        n += 1
    return [s] if s else []


def cut(lines):
    """[(início, fim, texto)] -> versos curtos; o tempo é dividido pelo número de letras."""
    out = []
    for a, b, s in lines:
        parts = split(s)
        total, done = sum(map(len, parts)), 0
        for p in parts:
            x = a + (b - a) * done // total
            done += len(p)
            out.append((x, a + (b - a) * done // total, p))
    return [x for x in out if x[1] > x[0]]


def parse_lrc(text, shift=0):
    off = re.search(r"\[offset:\s*([+-]?\d+)\s*\]", text, re.I)
    shift -= int(off[1]) if off else 0
    rows = []
    for line in text.splitlines():
        tags = re.match(r"\s*((?:\[\d+:\d+(?:[.:]\d{1,3})?\]\s*)+)(.*)", line)
        if tags:
            s = " ".join(re.sub(r"<\d+:\d+(?:[.:]\d{1,3})?>", " ", tags[2]).split())
            for m, sec, f in re.findall(r"\[(\d+):(\d+)(?:[.:](\d{1,3}))?\]", tags[1]):
                rows.append((int(m) * 60000 + int(sec) * 1000 + int((f or "0").ljust(3, "0")) + shift, s))
    rows.sort(key=lambda r: r[0])
    out = []
    for i, (a, s) in enumerate(rows):
        b = a + max(4000, 160 * len(s))            # sem outro verso logo depois, não fica na tela para sempre
        if i + 1 < len(rows):
            b = min(b, rows[i + 1][0])
        if s and b > max(a, 0):
            out.append((max(a, 0), b, s))
    return out


def from_events(ch):
    """Sílabas do Clone Hero: `lyric Fo-`, `lyric go`, entre phrase_start e phrase_end."""
    out, cur, start, last, glue = [], "", 0, 0, True

    def close(t):
        nonlocal cur, glue
        if cur.strip():
            out.append((start, max(t, last + 300), " ".join(cur.split())))
        cur, glue = "", True
    for t, e in ch.get("events", []):
        if e in ("phrase_start", "phrase_end"):
            close(t)
        elif e.startswith("lyric "):
            s = re.sub(r"<[^<>]*>", "", e[6:]).strip().rstrip("#^*%")
            if cur and t - last > 3000:
                close(last + 1500)
            if not cur:
                start = t
            last = t
            if not s or s == "+":
                continue
            joined = s.endswith("-")
            s = (s[:-1] if joined else s).replace("=", "-")
            cur += ("" if glue else " ") + s.replace("_", " ")
            glue = joined or s.endswith("-")
    close(last + 2500)
    return [(a, min(b, out[i + 1][0]) if i + 1 < len(out) else b, s) for i, (a, b, s) in enumerate(out)]


# ---------------------------------------------------------------- fontes

def norm(s):
    s = unicodedata.normalize("NFKD", re.sub(r"\(.*?\)|\[.*?\]", " ", s)).encode("ascii", "ignore").decode().lower()
    return "".join(re.findall(r"[a-z0-9]+", s))


def _get(path, **q):
    url = f"{API}{path}?{urllib.parse.urlencode(q)}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENT}), timeout=12) as r:
            return json.loads(r.read(4 << 20))
    except urllib.error.HTTPError as e:
        if e.code in (400, 404):
            return None
        raise


def fetch(artist, title, seconds):
    """syncedLyrics do LRCLIB, "" se não houver, None se a rede falhou."""
    global _down
    if not ONLINE or _down or not norm(artist) or not norm(title):
        return None

    def good(r):
        return (isinstance(r, dict) and isinstance(r.get("syncedLyrics"), str) and parse_lrc(r["syncedLyrics"])
                and norm(str(r.get("trackName"))) == norm(title) and norm(str(r.get("artistName"))) == norm(artist)
                and abs(float(r.get("duration") or 0) - seconds) <= 5)
    try:
        r = _get("/api/get", artist_name=artist, track_name=title, duration=round(seconds))
        if not good(r):
            found = _get("/api/search", artist_name=artist, track_name=title)
            r = min((x for x in found if good(x)), key=lambda x: abs(x["duration"] - seconds), default=None) if isinstance(found, list) else None
        return r["syncedLyrics"] if r else ""
    except (OSError, ValueError) as e:
        _down = True
        print(f"  AVISO: LRCLIB não respondeu ({e}); as músicas sem .lrc ficam sem letra neste disco")
        return None


def local(audio):
    """O .lrc da música: lyrics.lrc ou o único da pasta; para áudio solto, o de mesmo nome."""
    box, own = audio[0].parent, audio[0].with_suffix(".lrc")
    if own.is_file():
        return own
    if len([p for p in box.iterdir() if p.suffix.lower() in AUDIO_EXT]) > len(audio):
        return None                                # pasta de áudios soltos: lyrics.lrc não diz de qual é
    found = sorted(p for p in box.iterdir() if p.suffix.lower() == ".lrc")
    return next((p for p in found if p.name.lower() == "lyrics.lrc"), found[0] if len(found) == 1 else None)


def cache_path(audio, folder):
    return audio[0].parent / "lyrics.lrc" if folder else audio[0].with_suffix(".lrc")


def find(audio, ch, artist, title, seconds, shift, folder=True, net=True):
    """Devolve ([(início, fim, texto)], de onde veio)."""
    import chart
    p = local(audio)
    if p:
        lines = parse_lrc(chart.read_text(p), shift)
        return lines, p.name if lines else ""
    lines = from_events(ch)
    if lines:
        return lines, "notes.chart"
    text = fetch(artist, title, seconds) if net else None
    if text is None:
        return [], ""
    try:
        cache_path(audio, folder).write_text(text.rstrip() + "\n" if text else NONE, encoding="utf-8")
    except OSError as e:
        print(f"  AVISO: a letra de '{title}' não ficou guardada ({e})")
    return parse_lrc(text, shift), "LRCLIB" if text else ""


def bake(lines, name=""):
    rows = cut([(a, b, ascii_only(s)) for a, b, s in lines])
    if len(rows) > MAX_LINES:
        print(f"  AVISO: a letra de '{name}' tem {len(rows)} versos; só os {MAX_LINES} primeiros cabem em {MAX_BYTES // 1024} KB")
        rows = rows[:MAX_LINES]
    return struct.pack("<H", len(rows)) + b"".join(struct.pack(f"<II{TEXT}s", a, b, s.encode("ascii")) for a, b, s in rows)


def unpack(blob):
    n, = struct.unpack_from("<H", blob)
    return [(a, b, s.rstrip(b"\0").decode("ascii")) for a, b, s in struct.iter_unpack(f"<II{TEXT}s", blob[2:2 + n * (8 + TEXT)])]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("song", type=Path)
    ap.add_argument("--out", type=Path)
    a = ap.parse_args()
    import build_disc
    import chart
    folder = a.song.resolve()
    songs = [s for s in build_disc.find_songs(folder.parent) if folder in (s[1].parent, s[2][0].parent)] if folder.is_dir() else []
    if not songs:
        raise SystemExit(f"ERRO: {a.song} não é uma pasta de música com notes.chart")
    name, cpath, audio, _, ini = songs[0]
    ch = chart.parse(cpath, float(ini.get("delay", 0) or 0), LEADIN_MS)
    title, artist = ini.get("name") or ch["meta"].get("Name") or name, ini.get("artist") or ch["meta"].get("Artist") or ""
    lines, src = find(audio, ch, artist, title, build_disc.seconds(audio), LEADIN_MS)
    blob = bake(lines, title)
    if a.out:
        a.out.write_bytes(blob)
    print(f"{artist} - {title}: {len(unpack(blob))} versos, {len(blob)} bytes{f', de {src}' if src else ''}")
    for x, y, s in unpack(blob):
        print(f"  {x / 1000:7.2f} a {y / 1000:7.2f}  {s}")


if __name__ == "__main__":
    main()
