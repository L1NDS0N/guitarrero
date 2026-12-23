#!/usr/bin/env python3
"""Lê notes.chart (Clone Hero / Chorus Encore) e gera o binário compacto do jogo.

Formato PSXCHART (.CHT, little-endian):
  0   'PSXC'  u16 versão  u16 0   u32 duração_ms
  12  4 x (u32 offset, u32 qtd)   Easy, Medium, Hard, Expert
  44  u32 offset, u32 qtd         batidas (ms; bit 31 = início de compasso)
  52  u32 offset, u32 qtd         solos (u32 início, u32 fim)
  60  4 x (u32 offset, u32 qtd)   baixo/ritmo Easy..Expert (aponta para a guitarra se não houver)
  92  u32 1 se há trilha de baixo própria
  nota = u32 ms, u16 sustain_ms, u8 pistas (bit 0 = verde), u8 flags
"""
import re
import struct
from bisect import bisect_right

DIFFS = ["Easy", "Medium", "Hard", "Expert"]
INSTR = ["Single", "DoubleGuitar", "DoubleRhythm", "DoubleBass", "Keyboard"]
BASS = ["DoubleBass", "DoubleRhythm"]
F_HOPO, F_SP, F_SP_END = 1, 2, 4


def read_text(path):
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "utf-16" if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8", "cp1252"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            pass
    return raw.decode("latin-1")


def sections(text):
    out = {}
    for m in re.finditer(r"\[([^\]\n]+)\]\s*\{(.*?)^\s*\}", text, re.S | re.M):
        rows = []
        for line in m.group(2).splitlines():
            k, eq, v = line.partition("=")
            if eq:
                rows.append((k.strip(), v.strip()))
        out[m.group(1).strip()] = rows
    return out


class Tempo:
    def __init__(self, rows, res):
        self.res = res
        bpm = {0: 120000}
        self.ts = {0: (4, 4)}
        for k, v in rows:
            p = v.split()
            if p[0] == "B" and int(p[1]) > 0:
                bpm[int(k)] = int(p[1])
            elif p[0] == "TS":
                self.ts[int(k)] = (max(1, int(p[1])), 2 ** int(p[2]) if len(p) > 2 else 4)
        self.ticks = sorted(bpm)
        self.bpm = [bpm[t] for t in self.ticks]
        self.ms = [0.0]
        for i in range(1, len(self.ticks)):
            self.ms.append(self.ms[-1] + self._d(self.ticks[i] - self.ticks[i - 1], self.bpm[i - 1]))

    def _d(self, ticks, bpm):
        return ticks * 60000000.0 / (self.res * bpm)

    def at(self, tick):
        i = bisect_right(self.ticks, tick) - 1
        return self.ms[i] + self._d(tick - self.ticks[i], self.bpm[i])


def parse_track(rows, res):
    notes, sp, solos, solo_on = {}, [], [], None
    for k, v in rows:
        t, p = int(k), v.split()
        if p[0] == "N":
            lane, ln = int(p[1]), int(p[2])
            n = notes.setdefault(t, {"mask": 0, "len": 0, "flip": False, "tap": False})
            if lane == 7:              # nota solta: sem palhetada, vira verde
                n["mask"] |= 1
                n["len"] = max(n["len"], ln)
            elif lane < 5:
                n["mask"] |= 1 << lane
                n["len"] = max(n["len"], ln)
            elif lane == 5:
                n["flip"] = True
            elif lane == 6:
                n["tap"] = True
        elif p[0] == "S" and p[1] == "2":
            sp.append((t, t + int(p[2])))
        elif p[0] == "E":
            if p[1] == "solo":
                solo_on = t
            elif p[1] == "soloend" and solo_on is not None:
                solos.append((solo_on, t))
                solo_on = None
    out, prev_t, prev_mask = [], None, 0
    for t in sorted(notes):
        n = notes[t]
        if not n["mask"]:
            continue
        hopo = (prev_t is not None and t - prev_t <= res * 65 // 192
                and n["mask"] != prev_mask and bin(n["mask"]).count("1") == 1)
        if n["flip"]:
            hopo = not hopo
        out.append([t, n["len"], n["mask"], F_HOPO if hopo or n["tap"] else 0])
        prev_t, prev_mask = t, n["mask"]
    for a, b in sp:
        inside = [n for n in out if a <= n[0] < max(b, a + 1)]
        for n in inside:
            n[3] |= F_SP
        if inside:
            inside[-1][3] |= F_SP_END
    return out, solos


def parse(path, extra_delay_ms=0, shift_ms=0):
    """Devolve dict com metadados e trilhas em ms já deslocadas por shift_ms."""
    sec = sections(read_text(path))
    meta = {k: v.strip().strip('"') for k, v in sec.get("Song", [])}
    res = int(float(meta.get("Resolution", 192)))
    tempo = Tempo(sec.get("SyncTrack", []), res)
    base = shift_ms - float(meta.get("Offset", 0) or 0) * 1000 - extra_delay_ms
    ms = lambda t: max(0, int(round(tempo.at(t) + base)))

    solos, last_tick = [], 0

    def convert(rows, phrases_from=()):
        nonlocal last_tick
        trk, so = parse_track(rows, res) if rows else ([], [])
        if trk and not any(n[3] & F_SP for n in trk):     # sem frases próprias: usa as da guitarra
            extra = [r for r in phrases_from if r[1].startswith("S 2 ")]
            trk, so = parse_track(rows + extra, res)
        conv = []
        for t, ln, mask, fl in trk:
            a = ms(t)
            s = ms(t + ln) - a if ln else 0
            conv.append((a, min(65535, s if s >= 120 else 0), mask, fl))
            last_tick = max(last_tick, t + ln)
        return conv, so

    diffs, bass = [], []
    for d in DIFFS:
        rows = next((sec[d + i] for i in INSTR if sec.get(d + i)), None)
        conv, so = convert(rows)
        diffs.append(conv)
        solos = so or solos
        low = next((sec[d + i] for i in BASS if sec.get(d + i)), None)
        bass.append(convert(low, rows or ())[0] if low and low is not rows else [])
    if not any(diffs):
        raise ValueError("nenhuma trilha de guitarra (Easy/Medium/Hard/Expert Single)")

    beats, t, measure_beat = [], 0, 0
    ts_ticks = sorted(tempo.ts)
    while t <= last_tick + res * 8:
        num, den = tempo.ts[ts_ticks[bisect_right(ts_ticks, t) - 1]]
        if t in tempo.ts:
            measure_beat = 0
        beats.append(ms(t) | (0x80000000 if measure_beat == 0 else 0))
        measure_beat = (measure_beat + 1) % num
        t += max(1, res * 4 // den)
    return {"meta": meta, "diffs": diffs, "bass": bass, "beats": beats,
            "solos": [(ms(a), ms(b)) for a, b in solos], "end_ms": ms(last_tick)}


def pack(ch, length_ms):
    off, blobs, table = 96, [], []

    def add(blob, n):
        nonlocal off
        table.append((off, n))
        blobs.append(blob)
        off += len(blob)
    for d in ch["diffs"]:
        add(b"".join(struct.pack("<IHBB", *n) for n in d), len(d))
    add(struct.pack(f"<{len(ch['beats'])}I", *ch["beats"]), len(ch["beats"]))
    add(b"".join(struct.pack("<II", *s) for s in ch["solos"]), len(ch["solos"]))
    for i, d in enumerate(ch["bass"]):
        if d:
            add(b"".join(struct.pack("<IHBB", *n) for n in d), len(d))
        else:
            table.append(table[i])
    head = b"PSXC" + struct.pack("<HHI", 2, 0, length_ms) + b"".join(struct.pack("<II", *t) for t in table)
    return head + struct.pack("<I", any(ch["bass"])) + b"".join(blobs)
