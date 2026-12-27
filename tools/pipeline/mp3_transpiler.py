#!/usr/bin/env python3
"""Escuta uma gravação e escreve um notes.chart com todas as dificuldades.

  mp3_transpiler.py musica.mp3 [saida.chart]

Só numpy e ffmpeg: fluxo espectral -> ataques, autocorrelação -> andamento, programação dinâmica ->
batidas (o SyncTrack acompanha a banda batida a batida), altura do ataque -> pista.
Com o Node instalado, separa os instrumentos antes e segue só a guitarra (ouvido.mjs, igual ao da web).
"""
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from pipeline import chart_reducer, chord_finder  # noqa: E402

VERSION = 8                                       # muda quando o resultado muda: refaz os charts em cache
SR, HOP, WIN, RES = 22050, 256, 1024, 192
FPS = SR / HOP
EDGES = (4, 5, 6, 7, 8, 9, 11, 12, 14, 17, 20, 23, 28, 32, 38, 45, 52, 62, 72, 85, 100, 117, 138, 162, 190)      # limites das faixas, de 86 Hz a 4 kHz
TONE, LEFT, NEAR = 0.08, 0.2, 344                 # nota: parte do ataque que é som afinado, e quanto sobra dele perto do comum em 4 s


def decode(paths, channels=1, rate=SR):
    cmd = ["ffmpeg", "-v", "error"]
    for p in paths:
        cmd += ["-i", str(p)]
    if len(paths) > 1:
        cmd += ["-filter_complex", f"amix=inputs={len(paths)}:normalize=0:duration=longest"]
    r = subprocess.run(cmd + ["-ac", str(channels), "-ar", str(rate), "-f", "f32le", "-"], capture_output=True)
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


def even(flux):
    """Alisa e tira o volume da música da conta."""
    flux = smooth(flux, 3)
    return flux / (smooth(flux, int(FPS * 8)) + 1e-3 * flux.max() + 1e-9)


def held(mag, width=12, new=0.27, least=2):
    """Quadros em que nada novo começa, por dois segundos ou mais: acorde parado ou sumindo. Compara os 140 ms depois com os
    140 ms antes; sem isto, o tremor do próprio acorde vira nota, porque even() se ajusta ao trecho."""
    n = len(mag)
    acc = np.concatenate([np.zeros((1, 115)), np.cumsum(mag[:, 5:120], 0, dtype=float)])
    t = np.arange(n)
    now = acc[np.minimum(n, t + width + 1)] - acc[t + 1]
    was = acc[t] - acc[np.maximum(0, t - width)]
    moves = np.flatnonzero(np.maximum(0, now - was).sum(1) >= new * now.sum(1) + 1e-6)
    out, a, b = np.zeros(n, bool), -1, -1
    for i, j in zip(np.concatenate([[0], moves + 1]), np.append(moves, n)):
        if j - i >= FPS * least:
            a = i if a < 0 or i - b >= FPS else a                           # um solavanco no meio não divide o trecho
            b = j
            out[a:b] = True
    return out


def onsets(mag):
    """Curva do andamento, força de cada quadro e quadros de ataque.

    Frequência por frequência ouve a nota delicada, mas ensurdece quando o som enche. Somado em faixas, o chiado e a
    base sustentada se anulam, e aparecem os ataques que faltavam; a faixa vizinha entra na conta por causa do vibrato."""
    log = np.log1p(mag[:, 4:190] * 10)                                     # 86 Hz a 4 kHz
    fine = np.zeros(len(mag))
    fine[1:] = np.maximum(0, log[1:] - log[:-1]).sum(1)
    log = np.log1p(10 * np.stack([mag[:, a:b].sum(1) for a, b in zip(EDGES, EDGES[1:])], 1))
    near = np.pad(log, ((0, 0), (1, 1)))
    near = np.maximum(np.maximum(near[:, :-2], near[:, 2:]), log)
    wide = np.zeros(len(mag))
    wide[2:] = np.maximum(0, log[2:] - near[:-2]).sum(1)
    fine, wide = even(fine), even(wide)
    # Silêncio se mede pelo volume do trecho: parte baixa também tem nota
    loud = mag.sum(1)
    still = held(mag)
    gate = (loud > np.maximum(0.03 * smooth(loud, int(FPS * 8)), 0.004 * np.percentile(loud, 95))) & ~still

    def tops(f, r=4):
        top = np.lib.stride_tricks.sliding_window_view(np.pad(f, r), 2 * r + 1).max(1)
        return np.flatnonzero((f == top) & (f > smooth(f, 25) * 1.25 + 0.25) & gate)

    first = tops(fine)
    more = [t for t in tops(wide) if not len(first) or np.abs(first - t).min() > 5]
    return fine, fine + wide, np.sort(np.concatenate([first, np.array(more, int)])), still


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


def attack(mag, high, t):
    """O que surgiu no ataque, de 107 Hz a 2,6 kHz: peso de cada parcial, som que sobra e que parte ele é.

    Nota continua soando 100 ms depois; batida de bateria some logo e espalha chiado pelos agudos.
    A nota que cai junto com a batida fica: o que sobra depois dela é som de nota."""
    a, b = max(0, t - 4), max(1, t - 1)
    c, d = (t + 1, t + 6) if t + 6 < len(mag) else (t, t + 1)
    e, f = (t + 6, t + 13) if t + 13 < len(mag) else (c, d)
    low = mag[:, 5:120]
    old = low[a:b].mean(0)
    new = np.maximum(0, low[c:d].mean(0) - old)
    kept = np.minimum(new, np.maximum(0, low[e:f].mean(0) - old)).sum()
    return new ** 2, kept, kept / (new.sum() + max(0, high[c:d].mean() - high[a:b].mean()) + 1e-9)


def notes_only(at, fr, left, tone):
    """Tira a bateria. Acima de dois tempos vazios voltam as notas fracas; a batida, só na cabeça do tempo e acima de um compasso."""
    fr, left = np.array(fr), np.array(left)
    keep = [i for i in range(len(at)) if tone[i] > TONE and left[i] > LEFT * np.median(left[np.abs(fr - fr[i]) <= NEAR])]
    for room, fits in ((2, lambda i: tone[i] > TONE), (4, lambda i: at[i] % RES == 0)):
        ends = [-1, *keep, len(at)]
        for a, b in zip(ends, ends[1:]):
            if at[min(b, len(at) - 1)] - at[max(a, 0)] > RES * room:
                keep += [i for i in range(a + 1, b) if fits(i)]
        keep.sort()
    return keep


def big_chords(at, force, spread):
    """Quantas notas juntas em cada ataque: 3 nos fortes e cheios, 4 nos mais fortes da cabeça do compasso, 5 no fecho.
    Zero: a regra comum. Depois de 4 compassos, no máximo uma por compasso."""
    third, fourth, half, wide = np.percentile(force, 90), np.percentile(force, 97), np.percentile(force, 50), np.percentile(spread, 50)
    out, was = [], 0
    for i, q in enumerate(at):
        last = i == len(at) - 1
        free = q >= RES * 16 and q - was >= RES * 4
        if last and force[i] >= half:
            out.append(5)
        elif free and q % RES == 0 and spread[i] > wide and force[i] > third:
            out.append(4 if force[i] > fourth and q % (RES * 4) == 0 else 3)
            was = q
        else:
            out.append(0)
    return out


def pitch(w):
    """Altura percebida (log2 Hz): média das parciais fortes."""
    return float((np.log2(np.arange(5, 120) * SR / WIN) * w).sum() / w.sum()) if w.sum() > 0 else 8.0


def ring(mag, w, a, end):
    """Quadros, a partir de a, em que as parciais do ataque continuam soando: o resto da banda não segura a nota."""
    if end <= a:
        return 0
    own = mag[a:end, 5:120] @ w
    first = own[:3].mean()
    own = np.array([own[max(0, i - 2):i + 3].mean() for i in range(len(own))])
    low = np.flatnonzero(own < 0.45 * first)
    return int(low[0]) if len(low) else len(own)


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
    flux, hit, peaks, still = onsets(mag)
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
        if q >= RES and (q not in best or hit[p] > hit[best[q]]):
            best[q] = p
    at = sorted(best)
    if len(at) < 8:
        raise SystemExit(f"ERRO: quase nenhum ataque em {paths[0]}")
    high = mag[:, 190:].sum(1)
    born, left, tone = zip(*(attack(mag, high, best[q]) for q in at))
    keep = notes_only(at, [best[q] for q in at], left, tone)
    if len(keep) < 8:                             # só percussão: melhor a batida do que nada
        keep = range(len(at))
    at, born = [at[i] for i in keep], [born[i] for i in keep]
    fr = np.array([best[q] for q in at])
    alt = np.array([pitch(w) for w in born])
    big = big_chords(at, hit[fr], [w.sum() ** 2 / ((w ** 2).sum() + 1e-12) for w in born])
    strong = hit[fr] > np.percentile(hit[fr], 78)
    # 300 ms livres em volta da combinação: é o tempo de armar a mão
    when = np.array([tempo.at(q) for q in at])
    clear = [i for i in range(len(at)) if big[i] or not any(big[j] and abs(when[j] - when[i]) < 300 for j in range(max(0, i - 4), min(len(at), i + 5)))]
    at, born, big = ([v[i] for i in clear] for v in (at, born, big))
    fr, alt, strong = fr[clear], alt[clear], strong[clear]
    bars = np.array(at) // (RES * 4)

    def track(width):
        lane, out = to_lanes(alt, bars, width), []
        for i, q in enumerate(at):
            alone = still[min(len(mag) - 1, fr[i] + 24)]
            gap = (at[i + 1] if i + 1 < len(at) else q + RES * (16 if alone else 2)) - q
            ln = 0
            if gap >= RES:                        # sustenta enquanto a própria nota soa, no máximo um compasso; sozinha, quatro
                span = min(gap, RES * (16 if alone else 4))
                end = min(len(mag) - 1, int(tempo.at(q + span) * FPS / 1000))
                frac = ring(mag, born[i], fr[i] + 3, end) / max(1, end - fr[i])
                ln = int(span * frac) // 24 * 24 - 24
                ln = ln if ln >= RES // 2 else 0
            mask = 1 << int(lane[i])
            if strong[i] and q % RES == 0:        # ataque forte na cabeça do tempo vira acorde
                mask |= 1 << int(lane[i] + 2 if lane[i] + 2 < width else lane[i] - 2)
            if big[i]:                            # seguidas, a partir da pista da nota
                mask = (1 << big[i]) - 1 << min(int(lane[i]), width - big[i])
            out.append([q, max(0, ln), mask, 0])
        return out

    expert = track(5)
    sets = {d: chart_reducer.reduce(expert, tempo, d) for d in ("Easy", "Medium", "Hard")}
    sets |= {"Expert": expert, "Expert6": track(6)}      # as mais agudas caem direto na sexta corda
    return ticks, ms, sets, chord_finder.changes(chord_finder.harmony(x, ms), ticks)


def listen(paths, part="guitarra"):
    """Notas de um instrumento, com a banda separada antes. Sem Node, ou se ele quase não toca, segue a banda inteira."""
    node = shutil.which("node")
    if not node:
        print("  AVISO: sem o Node não dá para separar os instrumentos; as notas seguem a banda inteira", file=sys.stderr)
        return transcribe(paths)
    with tempfile.NamedTemporaryFile(suffix=".f32") as f:
        f.write(decode(paths, 2, 44100).tobytes())
        f.flush()
        r = subprocess.run([node, str(Path(__file__).with_name("ouvido.mjs")), f.name, part], capture_output=True, text=True)
    if r.returncode:
        print(f"  AVISO: não separei os instrumentos ({r.stderr.strip()[-300:]}); as notas seguem a banda inteira", file=sys.stderr)
        return transcribe(paths)
    c = json.loads(r.stdout)
    if c.get("nada"):
        return transcribe(paths)
    ms = np.array(c["ms"], float)
    ticks = np.arange(len(ms)) * RES
    chords = [(int(round(float(np.interp(t, ms, ticks)) / 12)) * 12, n) for t, n in c["chords"]]
    return ticks, ms, {d: c[d] for d in ("Easy", "Medium", "Hard", "Expert", "Expert6")}, chords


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
            write(dst, *names(p), *listen(paths))
        except SystemExit as e:
            print(f"  AVISO: {e}; pulada")
            return None
    return dst


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        raise SystemExit(__doc__)
    src = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) == 3 else src.with_suffix(".chart")
    write(out, *names(src), *listen([src]))
    print(out)
