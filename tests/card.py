#!/usr/bin/env python3
"""Mexe no progresso gravado num Memory Card de teste (struct Save de src/save.h).

  card.py cartao.mcr --songs build/disc/demo --contos 5000 [--stars 5]   libera tudo
  card.py cartao.mcr                                                     mostra o que está gravado
"""
import argparse
import struct
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import chart                                      # noqa: E402


def fnv(data):
    h = 2166136261
    for b in data:
        h = (h ^ b) * 16777619 & 0xFFFFFFFF
    return h


ap = argparse.ArgumentParser()
ap.add_argument("card", type=Path)
ap.add_argument("--songs", type=Path)
ap.add_argument("--contos", type=int)
ap.add_argument("--stars", type=int, default=5)
a = ap.parse_args()

raw = bytearray(a.card.read_bytes())
at = raw.index(b"GSRT", 8192)                     # depois do índice do cartão
s = raw[at:at + 512]
assert struct.unpack_from("<I", s, 508)[0] == fnv(s[:508]), "soma de verificação não bate"
if a.songs:
    recs = []
    for f in sorted(a.songs.glob("*/notes.chart")):
        m = dict(chart.sections(chart.read_text(f))["Song"])
        title, artist = m["Name"].strip('"'), m["Artist"].strip('"')
        h = fnv(title.encode("latin-1")[:39] + artist.encode("latin-1")[:31])
        recs.append((h ^ h >> 16) & 0xFFFF)
    assert recs, f"nenhuma música em {a.songs}"
    struct.pack_into("<H", s, 6, len(recs))
    for i, h in enumerate(recs):
        struct.pack_into("<HBB", s, 24 + 4 * i, h, a.stars, a.stars)
if a.contos is not None:
    struct.pack_into("<I", s, 8, a.contos)
if a.songs or a.contos is not None:
    struct.pack_into("<I", s, 508, fnv(s[:508]))
    raw[at:at + 512] = s
    a.card.write_bytes(raw)
n, contos = struct.unpack_from("<HI", s, 6)
print(f"contos={contos} itens={list(s[12:15])} uso={list(s[15:18])} botoes={list(s[442:444])} chefes={list(s[20:22])} musicas={n} "
      f"estrelas={[list(s[26 + 4 * i:28 + 4 * i]) for i in range(n)]}")
