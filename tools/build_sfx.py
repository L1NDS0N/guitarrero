#!/usr/bin/env python3
"""assets/sfx/* (ou síntese) -> .VAG 22.050 Hz mono + SFX.PAK.

SFX.PAK: u32 qtd, u32[3] 0, qtd x (u32 offset, u32 bytes, u32 hz, u32 0), blocos ADPCM
alinhados a 64 bytes. A ordem é a de NAMES (enum em src/audio.h).
Os gritos com filtro e as falas vêm prontos de tools/gritos.py, os mesmos da web e do Android.
"""
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np

from common import ROOT, find_audio

SR = 22050
VOICES = ["lobisomem", "saci", "papagaio", "alma", "et", "boitata", "radio"]
CRIES = [c + v for c in ("miss", "miss2", "miss3") for v in ("", *("-" + v for v in VOICES))]
NAMES = ["ambience", "starpower", "gameover", "taca", "taca-alma", "snap", "wrong"] + CRIES
LOW, LONG = SR // 2, 1.3                                     # os com filtro: quase nada deles passa de 5 kHz, e o jogo solta cada um antes de 1,3 s
FILT = np.array([(0, 0), (60, 0), (115, -52), (98, -55), (122, -60)])


def load(path, hz=SR):
    """Decodifica e corta o silêncio inicial."""
    r = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-af",
         "highpass=f=70,silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.01,"
         "acompressor=threshold=-24dB:ratio=3:attack=5:release=80",
         "-ac", "1", "-ar", str(hz), "-f", "f32le", "-"], capture_output=True)
    a = np.frombuffer(r.stdout, "<f4").astype(float)
    if r.returncode or len(a) < 100:
        raise SystemExit(f"ERRO: não consegui ler {path}: {r.stderr.decode()[-300:]}")
    return a


def adpcm(x, loop):
    """Codificador SPU-ADPCM: testa os 5 filtros x 13 shifts de cada bloco em paralelo."""
    x = np.round(x.clip(-1, 1) * 30000).astype(np.int64)
    x = np.pad(x, (0, -len(x) % 28)).reshape(-1, 28)
    fi, sh = (v.ravel() for v in np.meshgrid(np.arange(5), np.arange(13), indexing="ij"))
    c0, c1 = FILT[fi].T
    step = 1 << (12 - sh)
    p1 = p2 = 0
    out = bytearray()
    for bi, blk in enumerate(x):
        s1, s2 = np.full(65, p1), np.full(65, p2)
        err = np.zeros(65)
        nib = np.zeros((28, 65), np.int64)
        for i, v in enumerate(blk):
            pred = (s1 * c0 + s2 * c1 + 32) >> 6
            q = np.floor_divide(v - pred + step // 2, step).clip(-8, 7)
            nib[i] = q
            s = (pred + q * step).clip(-32768, 32767)
            err += (s - v).astype(float) ** 2
            s2, s1 = s1, s
        k = int(err.argmin())
        p1, p2 = int(s1[k]), int(s2[k])
        n = nib[:, k] & 15
        last = bi == len(x) - 1
        flag = ((4 | 2 if bi == 0 else 2) | (1 if last else 0)) if loop else (1 if last else 0)
        out += bytes([sh[k] | fi[k] << 4, flag]) + bytes((n[::2] | n[1::2] << 4).astype(np.uint8))
    return bytes(out)


def t_(sec):
    return np.arange(int(sec * SR)) / SR


def lowpass(x, n):
    return np.convolve(x, np.hanning(n + 2)[1:-1] / np.hanning(n + 2).sum(), "same")


def syn_ambience(rng):
    t = t_(8.0)
    out = lowpass(rng.standard_normal(len(t)), 60) * .05
    for f, rate, amp, ph in ((4300, 2.0, .10, 0), (4750, 1.5, .06, .3), (3900, 2.5, .05, .7)):
        chirp = (np.sin(2 * np.pi * 30 * t) > 0) * (((t * rate + ph) % 1) < .45)
        out += np.sin(2 * np.pi * f * t) * lowpass(chirp.astype(float), 40) * amp
    for at, dur in ((2.6, .28), (3.05, .22), (3.4, .75)):      # coruja ao longe
        u = t_(dur)
        h = np.sin(2 * np.pi * (395 * u - 25 * u * u)) * np.sin(np.pi * u / dur) ** .7
        i = int(at * SR)
        out[i:i + len(u)] += h * .16
        out[i + 4000:i + 4000 + len(u)] += h * .05
    f = 1200                                                    # emenda do loop
    w = np.linspace(0, 1, f)
    out[:f] = out[:f] * w + out[-f:] * (1 - w)
    return out[:-f] * .7


def syn_starpower(rng):
    t = t_(2.6)
    k = np.array([0, .25, .6, 1.4, 2.0, 2.6])
    f = np.interp(t, k, [230, 330, 560, 600, 520, 300]) * (1 + .012 * np.sin(2 * np.pi * 5.2 * t) * (t > .5))
    ph = 2 * np.pi * np.cumsum(f) / SR
    howl = sum(np.sin(ph * n) * a for n, a in ((1, 1), (2, .5), (3, .22), (4, .1)))
    howl = (howl + lowpass(rng.standard_normal(len(t)), 5) * .15) * np.interp(t, k, [0, .6, 1, .95, .5, 0]) * .42
    out = howl.copy()
    d = int(.19 * SR)
    out[d:] += howl[:-d] * .35
    for i in range(46):                                         # estalos da fogueira
        at = 0 if i == 0 else rng.random() ** 2 * 1.8
        n = int(rng.uniform(.004, .03) * SR) if i else 2600
        c = rng.standard_normal(n) * np.exp(-np.arange(n) / (n / 5))
        j = int(at * SR)
        out[j:j + n] += c * (.9 if i == 0 else rng.uniform(.1, .5))
    return out


def syn_gameover(rng):
    t = t_(1.9)
    out = np.zeros(len(t))
    boom = np.sin(2 * np.pi * (62 * t + 5 * (1 - np.exp(-t * 30)))) * np.exp(-t * 9)
    wood = lowpass(rng.standard_normal(len(t)), 9) * np.exp(-t * 26) * 2.2
    ring = np.sin(2 * np.pi * 171 * t) * np.exp(-t * 17) * .5 + np.sin(2 * np.pi * 263 * t) * np.exp(-t * 22) * .3
    out += boom + wood + ring
    for at, g in ((.62, .5), (.86, .9)):                        # tranca de ferro
        u = t_(.16)
        c = (sum(np.sin(2 * np.pi * f * u) for f in (1130, 1790, 2570)) * .25 * np.exp(-u * 38)
             + rng.standard_normal(len(u)) * np.exp(-u * 160) * .8 + np.sin(2 * np.pi * 120 * u) * np.exp(-u * 40) * .6)
        i = int(at * SR)
        out[i:i + len(u)] += c * g
    for d, g in ((1300, .3), (2900, .16)):
        out[d:] += out[:-d] * g
    return out


def main(outdir):
    outdir.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(1)
    entries, blobs, off = [], [], 0
    base = 16 + 16 * len(NAMES)
    base += -base % 64
    for name in NAMES:
        src = find_audio(ROOT / "assets/sfx", name)
        if not src and (name in CRIES or name.startswith("taca")):
            src = ROOT / "web/assets" / ("gritos" if name in CRIES else "") / f"{name}.mp3"
        hz = LOW if name in CRIES and "-" in name else SR
        if src:
            pcm = load(src, hz)
        elif name == "miss":        # sem arquivo do usuário: um "iuuuh" sintetizado
            t = t_(.9)
            ph = 2 * np.pi * np.cumsum(np.interp(t, [0, .2, .9], [420, 880, 620])) / SR
            pcm = (np.sin(ph) + .5 * np.sin(2 * ph) + .3 * np.sin(3 * ph)) * np.sin(np.pi * t / .9) ** .5
        else:
            pcm = globals()["syn_" + name](rng)
        if hz == LOW:
            pcm = pcm[:int(LONG * LOW)]
            pcm *= np.clip((len(pcm) - np.arange(len(pcm))) / (.1 * LOW), 0, 1)
        pcm = pcm[:SR * 9]
        pcm = pcm / max(1e-6, np.abs(pcm).max()) * (.5 if name == "ambience" else .95)
        data = adpcm(pcm, loop=name == "ambience")
        vag = struct.pack(">4sIIII", b"VAGp", 32, 0, len(data), hz).ljust(32, b"\0") + name.encode().ljust(16, b"\0") + data
        (outdir / f"{name.upper()}.VAG").write_bytes(vag)
        entries.append((base + off, len(data), hz, 0))
        data += b"\0" * (-len(data) % 64)
        blobs.append(data)
        off += len(data)
        print(f"  sfx {name:16s} {len(pcm) / hz:5.2f}s {len(data) // 1024:4d} KB  <- {src.name if src else 'síntese'}")
    if off > 460 * 1024:                                         # o fim da memória é da reverberação (audio.c)
        raise SystemExit(f"ERRO: efeitos somam {off // 1024} KB e não cabem na SPU, com a reverberação")
    head = struct.pack("<4I", len(NAMES), 0, 0, 0) + b"".join(struct.pack("<4I", *e) for e in entries)
    (outdir / "SFX.PAK").write_bytes(head.ljust(base, b"\0") + b"".join(blobs))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
