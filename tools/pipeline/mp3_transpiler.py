#!/usr/bin/env python3
"""Escuta uma gravação e escreve um notes.chart com todas as dificuldades.

  mp3_transpiler.py musica.mp3 [saida.chart]

Só numpy e ffmpeg: fluxo espectral -> ataques, autocorrelação -> andamento, programação dinâmica ->
batidas (o SyncTrack acompanha a banda batida a batida), altura do ataque -> pista.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from pipeline import chart_reducer, chord_finder  # noqa: E402

VERSION = 2                                       # muda quando o resultado muda: refaz os charts em cache
SR, HOP, WIN, RES = 22050, 256, 1024, 192
FPS = SR / HOP


def decode(paths):
    cmd = ["ffmpeg", "-v", "error"]
    for p in paths:
        cmd += ["-i", str(p)]
    if len(paths) > 1:
        cmd += ["-filter_complex", f"amix=inputs={len(paths)}:normalize=0:duration=longest"]
    r = subprocess.run(cmd + ["-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True)
    if r.returncode:
        raise SystemExit(f"ERRO: ffmpeg não leu {paths[0]}: {r.stderr.decode()[-300:]}")
    return np.frombuffer(r.stdout, np.float32)


def spectrum(x):
    x = np.pad(x, (WIN // 2, WIN))
    n = (len(x) - WIN) // HOP
    out = np.empty((n, WIN // 2 + 1), np.float32)
    w = np.hanning(WIN).astype(np.float32)
    for a in range(0, n, 4096):                   # em blocos, para não estourar a memória
        i = np.arange(a, min(n, a + 4096))[:, None] * HOP + np.arange(WIN)
        out[a:a + 4096] = np.abs(np.fft.rfft(x[i] * w, axis=1))
    return out


def smooth(v, n):
    n = min(n, len(v))
    return np.convolve(v, np.ones(n) / n, "same")


def onsets(mag):
    """Curva de ataques e quadros de pico."""
    log = np.log1p(mag * 10)
    flux = np.zeros(len(mag))
    flux[1:] = np.maximum(0, log[1:, 4:190] - log[:-1, 4:190]).sum(1)     # 86 Hz a 4 kHz
    flux = smooth(flux, 3)
    flux /= smooth(flux, int(FPS * 8)) + 1e-3 * flux.max() + 1e-9          # volume da música não importa
    loud = mag.sum(1)
    gate = loud > 0.03 * np.percentile(loud, 95)
    r, floor = 4, smooth(flux, 25)
    wide = np.lib.stride_tricks.sliding_window_view(np.pad(flux, r), 2 * r + 1).max(1)
    return flux, np.flatnonzero((flux == wide) & (flux > floor * 1.25 + 0.25) & gate)


def beats(flux):
    """Batidas em quadros: andamento pela autocorrelação, posição por programação dinâmica."""
    f = flux - flux.mean()
    n = len(f)
    spec = np.fft.rfft(f, 2 * n)
    ac = np.fft.irfft(np.abs(spec) ** 2)[:n] / np.arange(n, 0, -1)
    lag = np.arange(int(FPS * 60 / 200), int(FPS * 60 / 60) + 1)
    comb = sum(np.interp(lag * k, np.arange(n), ac) / k for k in (1, 2, 4))
    period = lag[np.argmax(comb * np.exp(-0.5 * (np.log2(lag / (FPS * 60 / 120)) / 0.7) ** 2))]
    if FPS * 60 / period < 95:                    # balada ou meio tempo: a colcheia vira batida
        period = period / 2
    lo, hi = int(period * 0.75), int(period * 1.33)
    d = np.arange(lo, hi + 1)
    cost = -600 * np.log(d / period) ** 2
    score, back = np.zeros(n), np.full(n, -1)
    for t in range(n):
        score[t] = flux[t]
        if t > hi:
            c = score[t - d] + cost
            k = int(np.argmax(c))
            score[t] += c[k]
            back[t] = t - d[k]
    t = n - hi + int(np.argmax(score[n - hi:]))
    out = []
    while t >= 0:
        out.append(t)
        t = back[t]
    return np.array(out[::-1], float)


def refine(b):
    """Tira o tremor de um quadro das batidas sem perder a variação real de andamento."""
    k = 8
    if len(b) < 2 * k + 1:
        return b
    x, out = np.arange(len(b)), b.copy()
    for i in range(len(b)):
        a = slice(max(0, i - k), i + k + 1)
        out[i] = np.polyval(np.polyfit(x[a] - i, b[a], 1), 0)
    return out


def pitch(mag, t):
    """Altura percebida (log2 Hz) logo depois do ataque: média das parciais fortes que surgiram nele."""
    after = mag[t + 1:t + 6].mean(0) if t + 6 < len(mag) else mag[t]
    new = np.maximum(0, after - mag[max(0, t - 4):max(1, t - 1)].mean(0))[5:120]      # 107 Hz a 2,6 kHz
    hz = np.arange(5, 120) * SR / WIN
    w = new ** 2
    return float((np.log2(hz) * w).sum() / w.sum()) if w.sum() > 0 else 8.0


def to_lanes(p, bars, width):
    """Alturas -> pistas pela posição no trecho de 4 compassos (quanto mais agudo, mais à direita)."""
    out = np.zeros(len(p), int)
    for i in range(len(p)):
        near = np.sort(p[np.abs(bars - bars[i]) <= 2])
        out[i] = min(width - 1, int(np.searchsorted(near, p[i], "left") * width / len(near)))
    return out


class Tempo:
    """A mesma interface que o redutor usa em chart.Tempo."""
    res = RES

    def __init__(self, ticks, ms):
        self.t, self.m = ticks, ms

    def at(self, tick):
        return float(np.interp(tick, self.t, self.m)) + max(0, tick - self.t[-1]) * 500 / RES


def transcribe(paths):
    x = decode(paths)
    if len(x) < SR * 10:
        raise SystemExit(f"ERRO: {paths[0]} tem menos de 10 segundos")
    mag = spectrum(x / (np.abs(x).max() + 1e-9))
    flux, peaks = onsets(mag)
    b = refine(beats(flux))
    per = np.median(np.diff(b))
    b = np.concatenate([np.arange(b[0] - per, -per / 2, -per)[::-1], b])             # batidas até o começo
    ms = np.maximum(b * 1000 / FPS, 0)
    if ms[0] > 1:                                 # a primeira batida do chart fica no instante 0
        ms = np.concatenate([[0.0], ms])
    ticks = np.arange(len(ms)) * RES
    tempo = Tempo(ticks, ms)

    # Ataques -> semicolcheias; dois na mesma casa ficam com o mais forte
    best = {}
    for p in peaks:
        q = int(round(np.interp(p * 1000 / FPS, ms, ticks) / (RES // 4))) * (RES // 4)
        if q >= RES and (q not in best or flux[p] > flux[best[q]]):
            best[q] = p
    at = sorted(best)
    if len(at) < 8:
        raise SystemExit(f"ERRO: quase nenhum ataque em {paths[0]}")
    fr = np.array([best[q] for q in at])
    alt = np.array([pitch(mag, t) for t in fr])
    bars = np.array(at) // (RES * 4)
    strong = flux[fr] > np.percentile(flux[fr], 78)
    env = smooth(mag[:, 5:190].sum(1), 5)

    def track(width):
        lane, out = to_lanes(alt, bars, width), []
        for i, q in enumerate(at):
            gap = (at[i + 1] if i + 1 < len(at) else q + RES * 2) - q
            ln = 0
            if gap >= RES:                        # sustenta enquanto o som não cai à metade
                end = min(len(env) - 1, int(tempo.at(q + gap) * FPS / 1000))
                seg = env[fr[i] + 3:end]
                low = np.flatnonzero(seg < 0.45 * env[fr[i] + 3]) if len(seg) else []
                frac = (low[0] if len(low) else len(seg)) / max(1, end - fr[i])
                ln = int(gap * frac) // 24 * 24 - 24
                ln = ln if ln >= RES // 2 else 0
            mask = 1 << int(lane[i])
            if strong[i] and q % RES == 0:        # ataque forte na cabeça do tempo vira acorde
                mask |= 1 << int(lane[i] + 2 if lane[i] + 2 < width else lane[i] - 2)
            out.append([q, max(0, ln), mask, 0])
        return out

    expert = track(5)
    sets = {d: chart_reducer.reduce(expert, tempo, d) for d in ("Easy", "Medium", "Hard")}
    sets |= {"Expert": expert, "Expert6": track(6)}      # as mais agudas caem direto na sexta corda
    return ticks, ms, sets, chord_finder.changes(chord_finder.harmony(x, ms), ticks)


def write(dst, title, artist, ticks, ms, sets, chords=()):
    rows = [f'[Song]\n{{\n  Name = "{title}"\n  Artist = "{artist}"\n  Offset = 0\n  Resolution = {RES}\n}}\n[SyncTrack]\n{{\n  0 = TS 4']
    clock = 0.0                                   # soma o que o chart de fato marca: arredondar não acumula erro
    for t, a in zip(ticks[:-1], ms[1:]):
        bpm = max(1000, min(999000, round(60e6 / max(60.0, a - clock))))
        rows.append(f"  {t} = B {bpm}")
        clock += 60e6 / bpm
    rows += ["}\n[Events]\n{", *(f'  {t} = E "chord {n}"' for t, n in chords), "}"]
    last = sets["Expert"][-1][0]
    phrases = [(s, RES * 8) for s in range(RES * 32, last - RES * 8, RES * 48)]       # 2 compassos a cada 12
    for d, notes in sets.items():
        lines = [(t, 0, f"N {8 if l == 5 else l} {ln}") for t, ln, mask, _ in notes for l in chart_reducer.lanes(mask)]
        lines += [(t, 1, f"S 2 {ln}") for t, ln in phrases]
        rows.append(f"[{d}Single]\n{{")
        rows += [f"  {t} = {v}" for t, _, v in sorted(lines)]
        rows.append("}")
    dst.write_text("\n".join(rows) + "\n", encoding="utf-8")


def names(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format_tags=artist,title", "-of", "json", str(path)],
                       capture_output=True, text=True)
    t = {k.lower(): v for k, v in json.loads(r.stdout or "{}").get("format", {}).get("tags", {}).items()}
    a, sep, s = path.stem.partition(" - ")
    clean = lambda v: v.replace('"', "'").replace("\n", " ")
    return clean(t.get("title") or (s if sep else path.stem)), clean(t.get("artist") or (a if sep else ""))


def cached(paths, folder):
    """Chart da gravação, refeito só quando o áudio muda."""
    folder.mkdir(parents=True, exist_ok=True)
    p = paths[0]
    dst = folder / f"{p.parent.name}__{p.stem}.v{VERSION}.chart"
    if not dst.exists() or dst.stat().st_mtime < max(q.stat().st_mtime for q in paths):
        print(f"  transpilando '{p.name}'")
        try:
            write(dst, *names(p), *transcribe(paths))
        except SystemExit as e:
            print(f"  AVISO: {e}; pulada")
            return None
    return dst


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        raise SystemExit(__doc__)
    src = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) == 3 else src.with_suffix(".chart")
    write(out, *names(src), *transcribe([src]))
    print(out)
