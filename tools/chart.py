#!/usr/bin/env python3
"""Lê notes.chart (Clone Hero / Chorus Encore) e gera o binário compacto do jogo.

Formato PSXCHART (.CHT, little-endian):
  0   'PSXC'  u16 versão  u16 0   u32 duração_ms
  12  5 x (u32 offset, u32 qtd)   Easy, Medium, Hard, Expert, 6 Cordas
  52  u32 offset, u32 qtd         batidas (ms; bit 31 = início de compasso)
  60  u32 offset, u32 qtd         solos (u32 início, u32 fim)
  68  5 x (u32 offset, u32 qtd)   baixo/ritmo Easy..6 Cordas (aponta para a guitarra se não houver)
  108 u32 1 se há trilha de baixo própria
  nota = u32 ms, u16 sustain_ms, u8 pistas (bit 0 = verde, bit 5 = roxa), u8 flags

Dificuldades ausentes são derivadas do Expert por pipeline/chart_reducer.py. Uma seção [Expert6Single]
(N 8 = pista roxa) tem precedência sobre a trilha de 6 cordas derivada.
"""
import re
import struct
from bisect import bisect_right

from pipeline import chart_reducer

DIFFS = ["Easy", "Medium", "Hard", "Expert", "Expert6"]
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
            elif lane == 8:            # sexta corda
                n["mask"] |= 32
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
    mark_sp(out, sp)
    return out, solos


def mark_sp(out, sp):
    for a, b in sp:
        inside = [n for n in out if a <= n[0] < max(b, a + 1)]
        for n in inside:
            n[3] |= F_SP
        if inside:
            inside[-1][3] |= F_SP_END


def _widths(notes, tempo):
    """Máscaras das mesmas notas em 2, 4, 5 e 6 pistas (versões web e Android)."""
    five = [n[2] for n in notes]
    return list(zip(chart_reducer.squeeze(five, 2), chart_reducer.squeeze(five, 4, 5), five,
                    (n[2] for n in chart_reducer.six(notes, tempo))))


CHORD = re.compile(r'E "chord ([A-G][b#]?(?:m7|m|7M|7|5|dim)?)"')


def parse(path, extra_delay_ms=0, shift_ms=0):
    """Devolve dict com metadados e trilhas em ms já deslocadas por shift_ms."""
    sec = sections(read_text(path))
    meta = {k: v.strip().strip('"') for k, v in sec.get("Song", [])}
    res = int(float(meta.get("Resolution", 192)))
    tempo = Tempo(sec.get("SyncTrack", []), res)
    base = shift_ms - float(meta.get("Offset", 0) or 0) * 1000 - extra_delay_ms
    ms = lambda t: max(0, int(round(tempo.at(t) + base)))

    chords = [[ms(int(k)), m[1]] for k, v in sec.get("Events", []) if (m := CHORD.match(v))]
    solos, last_tick = [], 0

    def instrument(names, phrases_from=()):
        """Notas em ticks das cinco dificuldades, completando as que faltam, e as linhas de origem."""
        nonlocal solos
        inst = next((i for i in names if any(sec.get(d + i) for d in DIFFS)), None)
        if not inst:
            return [[] for _ in DIFFS], ()
        rows = {d: sec.get(d + inst) for d in DIFFS}
        src = next(rows[d] for d in ("Expert", "Hard", "Medium", "Easy", "Expert6") if rows[d])
        if not any(v.startswith("S 2 ") for _, v in src):       # sem frases próprias: usa as da guitarra
            src = src + [r for r in phrases_from if r[1].startswith("S 2 ")]
        sp = [(int(k), int(k) + int(v.split()[2])) for k, v in src if v.startswith("S 2 ")]
        base, so = parse_track(src, res)
        solos = solos or so
        out = []
        for d in DIFFS:
            if rows[d]:
                trk = parse_track(rows[d], res)[0]
            elif rows["Expert"]:
                trk = chart_reducer.six(base, tempo) if d == "Expert6" else chart_reducer.reduce(base, tempo, d)
            else:
                trk = []
            for n in trk:
                n[3] &= ~(F_SP | F_SP_END)
            mark_sp(trk, sp)
            out.append(trk)
        return out, src

    def convert(trk):
        nonlocal last_tick
        conv = []
        for t, ln, mask, fl in trk:
            a = ms(t)
            s = ms(t + ln) - a if ln else 0
            conv.append((a, min(65535, s if s >= 120 else 0), mask, fl))
            last_tick = max(last_tick, t + ln)
        return conv

    guitar, src = instrument(INSTR)
    diffs = [convert(t) for t in guitar]
    by_lanes = [_widths(t, tempo) for t in guitar[:4]]
    if not any(diffs):
        raise ValueError("nenhuma trilha de guitarra (Easy/Medium/Hard/Expert Single)")
    lead = next(i for i in INSTR if any(sec.get(d + i) for d in DIFFS))
    keep = solos
    low = instrument([i for i in BASS if i != lead], src)[0]
    bass = [convert(t) for t in low]
    solos = keep

    beats, t, measure_beat = [], 0, 0
    ts_ticks = sorted(tempo.ts)
    while t <= last_tick + res * 8:
        num, den = tempo.ts[ts_ticks[bisect_right(ts_ticks, t) - 1]]
        if t in tempo.ts:
            measure_beat = 0
        beats.append(ms(t) | (0x80000000 if measure_beat == 0 else 0))
        measure_beat = (measure_beat + 1) % num
        t += max(1, res * 4 // den)
    events = [(ms(int(k)), v[1:].strip().strip('"').strip()) for k, v in sec.get("Events", []) if v[:1] == "E"]
    return {"chords": chords, "meta": meta, "events": events, "diffs": diffs, "by_lanes": by_lanes, "bass": bass, "bass_lanes": [_widths(t, tempo) for t in low[:4]], "beats": beats,
            "solos": [(ms(a), ms(b)) for a, b in solos], "end_ms": ms(last_tick)}


def pack(ch, length_ms):
    off, blobs, table = 112, [], []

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
    head = b"PSXC" + struct.pack("<HHI", 3, 0, length_ms) + b"".join(struct.pack("<II", *t) for t in table)
    return head + struct.pack("<I", any(ch["bass"])) + b"".join(blobs)
