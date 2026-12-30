#!/usr/bin/env python3
"""Banco de provas do ouvido (web/js/ear.js): bandas com a resposta conhecida, para medir as notas e ajustar os pesos. À mão.

  ear_fit.py PASTA            faz 48 músicas (10 estilos, 3 de cada, e 18 pesadas), separa os instrumentos e mede as notas
  ear_fit.py PASTA --ajusta   refaz também os pesos, web/js/ear-fit.js

As pesadas têm guitarra distorcida e um riff que volta igual; em seis há um solo por cima da base, e em outras seis o riff às vezes volta com o fim
trocado. Nelas se mede também o desenho: duplas onde a nota é solta, se a pista vai para onde a melodia vai, se o riff sai igual toda vez, e se o fim trocado é escrito como é.

Pede fluidsynth, um banco de sons General MIDI (SF2, abaixo) e node. As músicas são sorteadas aqui: nada de gravação de ninguém.
Os pesos de hoje viram, além destas, 8 misturas com bateria, baixo e voz de gravação de verdade, que não vão para o repositório:
refazer só com as daqui muda um pouco. Ajustou, some 1 em GEN (transcribe.js e Transcriber.java) e em VERSION (mp3_transpiler.py).
"""
import json
import os
import random
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
SF2 = os.environ.get("SF2", "/usr/share/sounds/sf2/FluidR3_GM.sf2")
TPQ, EIGHTHS = 480, [i / 2 for i in range(8)]
GUITARS = [25, 26, 27, 28, 29, 30, 30, 29]
# estilo: andamento, compassos da guitarra (tempo, duração, tipo), volume da bateria e da voz. p: quinta; r: nota só; c: acorde; a: dedilhado; m: melodia; s e u: o violão batido em todas as cordas, para baixo e para cima
STYLES = {
    "rock": (116, [[(0, 1.5, "p"), (1.5, .5, "p"), (2, 2, "p")], [(0, .5, "p"), (.5, .5, "p"), (1.5, .5, "p"), (2, 1, "p"), (3, 1, "p")]], 1, .8),
    "punk": (168, [[(t, .5, "p") for t in EIGHTHS], [(0, 2, "p"), (2, 2, "p")]], 1, .8),
    "sustenta": (92, [[(0, 4, "p")], [(0, 2, "p"), (2, 2, "p")], [(0, 3, "p"), (3, 1, "p")]], 1.2, .9),
    "dedilha": (84, [[(t, .5, "a") for t in EIGHTHS], [(t, .5, "a") for t in EIGHTHS[:6]], [(0, 4, "c")]], .7, .9),
    "solo": (124, [[(0, 1, "m"), (1, .5, "m"), (1.5, .5, "m"), (2, 2, "m")], [(t / 4, .25, "m") for t in range(8)] + [(2, 2, "m")],
                   [(0, .5, "m"), (.5, .5, "m"), (1, 1, "m"), (2, .5, "m"), (2.5, 1.5, "m")]], 1, 0),
    "riff": (138, [[(0, .25, "r"), (.5, .25, "r"), (.75, .25, "r"), (1.5, .5, "p"), (2, .25, "r"), (2.5, .5, "p"), (3, 1, "p")],
                   [(0, .25, "r"), (.5, .25, "r"), (.75, .25, "r"), (1.5, .5, "p"), (2.5, 1.5, "p")]], 1.1, .7),
    "limpa": (104, [[(t + .5, .25, "c") for t in range(4)], [(0, 1, "c"), (1.5, .5, "c"), (2, 1, "c"), (3, .5, "c")]], .9, 1),
    "batida": (100, [[(0, 1, "s"), (1, .5, "s"), (1.5, .5, "u"), (2.5, .5, "u"), (3, .5, "s"), (3.5, .5, "u")], [(t, .5, "u" if t % 1 else "s") for t in EIGHTHS], [(0, 1.5, "s"), (1.5, .5, "u"), (2, 1, "s"), (3, 1, "s")]], .8, .9),
    "ressoa": (88, [[(t, 4 - t, "a") for t in EIGHTHS], [(t, 2 - t % 2, "a") for t in EIGHTHS]], .6, .9),
    "contra": (120, [[(.5, 1.5, "p"), (2.75, 1.25, "p")], [(.75, .75, "p"), (2.25, 1.75, "p")]], 1.2, .9),
}


def midi(path, notes, program, channel, bpm):
    ev = [(0, 0, b"\xff\x51\x03" + int(6e7 / bpm).to_bytes(3, "big"))]
    if channel != 9:
        ev.append((0, 1, bytes([0xC0 | channel, program])))
    for t, ln, p, v in notes:
        ev += [(round(t * TPQ), 3, bytes([0x90 | channel, p, v])), (round((t + ln) * TPQ) - 5, 2, bytes([0x80 | channel, p, 0]))]

    def size(n):
        b = [n & 127]
        while n := n >> 7:
            b.append(n & 127 | 128)
        return bytes(b[::-1])

    out, last = b"", 0
    for t, _, b in sorted(ev, key=lambda e: e[:2]):
        out, last = out + size(t - last) + b, t
    out += size(TPQ * 4) + b"\xff\x2f\0"
    head = b"MThd" + b"".join(n.to_bytes(k, "big") for n, k in ((6, 4), (0, 2), (1, 2), (TPQ, 2)))
    path.write_bytes(head + b"MTrk" + len(out).to_bytes(4, "big") + out)


def play(path, notes, program, channel, bpm):
    mid, wav = path.with_suffix(".mid"), path.with_suffix(".wav")
    midi(mid, notes, program, channel, bpm)
    subprocess.run(["fluidsynth", "-ni", "-g", "0.6", "-r", "44100", "-F", str(wav), SF2, str(mid)], capture_output=True, check=True)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(wav), "-ac", "2", "-ar", "44100", "-f", "f32le", "-"], capture_output=True, check=True)
    return np.frombuffer(raw.stdout, np.float32).reshape(-1, 2)


def song(folder, style, seed, bars=12):
    bpm, pats, drum, voice = STYLES[style]
    rnd = random.Random(f"{style}{seed}")
    bpm, program = round(bpm * rnd.uniform(.88, 1.14)), rnd.choice(GUITARS)
    if style in ("batida", "ressoa"):
        program = 24 + seed % 2
    drum, voice = drum * rnd.uniform(.7, 1.4), voice and voice * rnd.uniform(.6, 1.2)
    parts = {"guitarra": [], "baixo": [], "bateria": [], "voz": []}
    chords, mel = [rnd.choice([40, 45, 43, 38, 41]) for _ in range(4)], 64
    for k in range(bars):
        r, o = chords[k % 4], k * 4
        for i, (t, ln, kind) in enumerate(pats[k // 2 % len(pats)] if k not in (8, 9) else []):      # dois compassos calada: ali não pode sair nota
            ln *= .55 if kind == "r" else .84 if kind in "pa" and ln <= 1 else .95                    # solta a corda antes de tocar de novo
            if kind == "m":
                mel = min(84, max(59, mel + rnd.choice([-5, -3, -2, 2, 3, 5])))
            tones = {"p": [r, r + 7, r + 12], "r": [r], "c": [r + 12, r + 16, r + 19, r + 24], "a": [r + (12, 19, 24, 28, 31, 28, 24, 19)[i % 8]], "m": [mel],
                     "s": [r, r + 7, r + 12, r + 16, r + 19, r + 24], "u": [r + 24, r + 19, r + 16, r + 12]}[kind]
            vel = rnd.randint(88, 112)
            parts["guitarra"] += [(o + t, ln, p, vel) for p in tones]
        parts["baixo"] += [(o + t, .48, r - 12 if r >= 40 else r, rnd.randint(80, 100)) for t in ([0, 1, 2, 2.5, 3] if k % 2 else [0, 1.5, 2, 3])]
        beat = [(t / 2, 42 if k % 8 < 6 else 46, rnd.randint(60, 90)) for t in range(8)] + [(t, 38, 110) for t in (1, 3)]
        beat += [(t, 36, 110) for t in ([0, 2, 2.5] if k % 2 else [0, 1.5, 2.25])] + [(0, 49, 110)] * (k % 8 == 0)
        if k % 4 == 3:
            beat += [(3 + t / 4, p, 100) for t, p in enumerate((50, 48, 45, 43))]
        parts["bateria"] += [(o + t, .1, p, v) for t, p, v in beat]
        x = .25
        while voice and k % 4 != 3 and x < 3.6:
            ln = rnd.choice([.25, .5, .5, .75, 1])
            parts["voz"].append((o + x, ln * .9, rnd.choice([60, 62, 64, 65, 67, 69]), rnd.randint(85, 110)))
            x += ln + rnd.choice([0, 0, .25])
    folder.mkdir(parents=True, exist_ok=True)
    tone = {"guitarra": (program, 0), "baixo": (33, 1), "bateria": (0, 9), "voz": (rnd.choice([52, 53, 85]), 2)}
    force = {"guitarra": .09, "baixo": .09, "bateria": .1 * drum, "voz": .09 * (voice or 0)}
    parts = {k: v for k, v in parts.items() if v}
    hand = {}                                                     # a mão passa pelas cordas: uma depois da outra
    if style == "batida":
        for i, (t, ln, p, v) in enumerate(parts["guitarra"]):
            hand[t] = hand.get(t, -1) + 1
            parts["guitarra"][i] = (t + hand[t] * .008 * bpm / 60, ln, p, v)
    sound = {k: play(folder / k, v, *tone[k], bpm) for k, v in parts.items()}
    if hand:
        near = sorted(hand)
        parts["guitarra"] = [(max(h for h in near if h <= t + 1e-6), ln, p, v) for t, ln, p, v in parts["guitarra"]]
    mix = np.zeros((max(map(len, sound.values())), 2))
    for k, s in sound.items():
        mix[:len(s)] += s / (np.sqrt((s ** 2).mean()) + 1e-9) * force[k]
    mix = np.tanh(mix * 1.3)
    (folder / "mix.f32").write_bytes((mix / np.abs(mix).max() / 1.05).astype("<f4").tobytes())
    true, ms = {}, 60000 / bpm
    for k, v in parts.items():
        at = {}
        for t, ln, p, _ in v:
            a = at.setdefault(round(t * ms, 1), [0, []])
            a[0] = max(a[0], round(ln * ms, 1))
            a[1].append(p)
        true[k] = [[t, *a] for t, a in sorted(at.items())]
    (folder / "partes.json").write_text(json.dumps(true))


# Músicas pesadas: cada letra são dois compassos. A: riff de notas soltas e quintas; B: quintas longas; S: solo por cima da base de B; a: o A com o fim diferente
FORMS = {"pesado": "AAAABBAABBAA", "solista": "AABBAASSSABA", "variada": "AAaABBAaBBAA"}


def riff(rnd):                                                    # (tempo, duração, meios-tons acima da corda, é quinta?)
    out, t, pool = [], 0, rnd.choice([[0, 3, 5, 6, 7, 10], [0, 1, 3, 5, 8], [0, 2, 3, 5, 7]])
    while t < 8:
        k = rnd.random()
        if k < .55:
            for _ in range(rnd.choice([2, 3, 4])):
                if t < 8:
                    out.append((t, .25, rnd.choice([0, 0] + pool), False))
                    t += .25
        else:
            d = rnd.choice([.5, .5, .75] if k < .85 else [1, 1.5, 2])
            out.append((t, min(d, 8 - t), rnd.choice(pool), True))
            t += d
    return out


def lead(rnd, root):                                              # corridas que mudam de direção, e notas longas entre elas
    steps = [0, 3, 5, 7, 10] if rnd.random() < .6 else [0, 2, 3, 5, 7, 8, 10]
    scale, out, t = [root + 24 + 12 * o + p for o in (0, 1, 2) for p in steps], [], 0
    i = rnd.randrange(4, len(scale) - 6)
    while t < 8:
        if rnd.random() < .6:
            d, way = rnd.choice([.25, .25, .5]), rnd.choice([-1, 1])
            for _ in range(rnd.choice([4, 6, 8])):
                if t >= 8:
                    break
                way = -way if rnd.random() < .25 else way
                way = way if 0 <= i + way < len(scale) else -way
                i += way
                out.append((t, d, scale[i]))
                t += d
        else:
            d, i = rnd.choice([1, 1.5, 2]), min(len(scale) - 1, max(0, i + rnd.choice([-3, -2, 2, 3])))
            out.append((t, d, scale[i]))
            t += d
    return [(a, min(d, 8 - a), p) for a, d, p in out]


def drive(x, gain, cut):                                          # distorção e caixa de som
    y = np.tanh(x / (np.sqrt((x ** 2).mean()) + 1e-9) * .1 * gain)
    f = np.fft.rfftfreq(len(y), 1 / 44100)
    y = np.fft.irfft(np.fft.rfft(y, axis=0) * (1 / (1 + (f / cut) ** 6) * (f ** 2 / (f ** 2 + 80 ** 2)))[:, None], len(y), axis=0)
    return y / (np.sqrt((y ** 2).mean()) + 1e-9)


def heavy(folder, style, seed):
    rnd = random.Random(f"{style}{seed}")
    bpm, root, form = rnd.randint(96, 150), rnd.choice([38, 39, 40, 41, 43]), FORMS[style]
    ms, parts = 60000 / bpm, {"A": riff(rnd), "B": [(0, 2, 0, True), (2, 2, rnd.choice([3, 5]), True), (4, 2, rnd.choice([7, 8]), True), (6, 1, 5, True), (7, 1, 3, True)]}
    cut = rnd.choice([4, 5, 6]) if "a" in form else 8
    parts["a"] = [(t, min(d, cut - t), p, f) for t, d, p, f in parts["A"] if t < cut] + [x for x in (riff(rnd) if cut < 8 else []) if x[0] >= cut]
    base, top, bass, beat, true = [], [], [], [], []
    for n, c in enumerate(form):
        o = n * 8
        for t, d, up, fifth in parts.get(c, parts["B"]):
            sus, tones = d * (.7 if d <= .25 else .9), [root + up] + [root + up + 7, root + up + 12] * fifth
            base += [(o + t, sus, p, rnd.randint(92, 112)) for p in tones]
            bass.append((o + t, sus, root + up - 12, 95))
            if c != "S":
                true.append([round((o + t) * ms, 1), round(sus * ms, 1), tones])
        for t, d, p in lead(rnd, root) if c == "S" else []:
            top.append((o + t, d * .97, p, 105))
            true.append([round((o + t) * ms, 1), round(d * ms, 1), [p]])
        beat += [(o + k / 2, .1, 51 if c == "S" else 42, 75) for k in range(16)] + [(o + t, .1, 38, 112) for t in (1, 3, 5, 7)]
        beat += [(o + t, .1, 36, 110) for t in (0, 1.5, 2, 4, 5.5, 6)] + [(o, .1, 49, 105)]
    folder.mkdir(parents=True, exist_ok=True)
    tone = lambda: (rnd.uniform(12, 45), rnd.uniform(3500, 5500))
    left, right = drive(play(folder / "base", base, 27, 0, bpm), *tone()), drive(play(folder / "base2", [(t + .012, d, p, v - 6) for t, d, p, v in base], 26, 0, bpm), *tone())
    size = min(len(left), len(right))
    guitar = left[:size] * [1, .35] + right[:size] * [.35, 1]     # duas bases, uma de cada lado
    if top:
        solo = drive(play(folder / "solo", top, rnd.choice([26, 27, 28]), 0, bpm), *tone())[:size]
        guitar[:len(solo)] += solo * rnd.uniform(1.3, 2)
    sound = {"guitarra": guitar, "baixo": play(folder / "baixo", bass, 33, 1, bpm), "bateria": play(folder / "bateria", beat, 0, 9, bpm)}
    mix = np.zeros((max(map(len, sound.values())), 2))
    for k, s in sound.items():
        mix[:len(s)] += s / (np.sqrt((s ** 2).mean()) + 1e-9) * {"guitarra": .1, "baixo": .06, "bateria": .09}[k]
    mix = np.tanh(mix * 1.8)
    (folder / "mix.f32").write_bytes((mix / np.abs(mix).max() / 1.05).astype("<f4").tobytes())
    (folder / "forma.json").write_text(json.dumps({"form": form, "ms": 8 * ms, "cut": cut * ms}))
    (folder / "partes.json").write_text(json.dumps({"guitarra": sorted(true)}))


def fit(rows):
    def terms(x, mean, dev):
        z = (x - mean) / dev
        return np.c_[np.ones(len(z)), z, z[:, [0]] * z[:, [5]], z[:, [2]] * z[:, [5]], z[:, [7]] * z[:, [5]], z ** 2]

    def solve(f, y):
        w = np.zeros(f.shape[1])
        for _ in range(30):
            p = 1 / (1 + np.exp(-f @ w))
            w -= np.linalg.solve((f * (p * (1 - p))[:, None]).T @ f + 2 * np.eye(len(w)), f.T @ (p - y) + 2 * w)
        return w

    out = {}
    for part in ("guitarra", "baixo"):
        x, y, style = [], [], []
        for s in (s for s in rows if s["part"] == part):
            c, true = np.array(s["doubts"]), np.array(s["true"])
            right = np.zeros(len(c))
            for g in true:                        # de várias dúvidas perto da nota, a certa é a mais forte; as outras não ensinam nada
                j = np.nonzero(np.abs(c[:, 0] - g) <= 50)[0]
                if len(j):
                    right[j[np.argmax(c[j, 1])]] = 1
            keep = (np.abs(c[:, :1] - true[None]).min(1) > 50) | (right > 0)
            x.append(c[keep, 1:])
            y.append(right[keep])
            style += [s["style"]] * int(keep.sum())
        x, y, style = np.concatenate(x), np.concatenate(y), np.array(style)
        mean, dev = x.mean(0), x.std(0)
        f, guess = terms(x, mean, dev), np.zeros(len(y))
        for k in set(style):                      # cada estilo julgado por quem não o ouviu
            guess[style == k] = f[style == k] @ solve(f[style != k], y[style != k])
        yes = guess > np.log(.28 / .72)
        print(f"  {part}: {100 * y[yes].mean():.0f}% certas, acha {100 * y[yes].sum() / y.sum():.0f}%, com o estilo de fora")
        out[part] = (mean, dev, solve(f, y))
    row = lambda v: "[" + ", ".join(f"{n:.4g}" for n in v) + "]"
    text = "".join(f"  {k}: {{ mean: {row(m)}, dev: {row(d)},\n    w: {row(w)} }},\n" for k, (m, d, w) in out.items())
    (HERE.parent.parent / "web/js/ear-fit.js").write_text(
        "// Ajuste de ear.js por instrumento: média e desvio de cada medida e o peso de cada parcela. Feito por tools/pipeline/ear_fit.py.\n"
        f"export const FIT = {{\n{text}}};\n")


def main():
    if len(sys.argv) not in (2, 3) or sys.argv[2:] not in ([], ["--ajusta"]):
        raise SystemExit(__doc__)
    folder = Path(sys.argv[1])
    jobs = [(folder / f"{s}{n}", s, n) for s in STYLES for n in (1, 2, 3)] + [(folder / f"{s}{n}", s, n) for s in FORMS for n in range(1, 7)]
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(lambda j: (j[0] / "partes.json").exists() or (heavy if j[1] in FORMS else song)(*j), jobs))

    def bench():
        def some(i):
            r = subprocess.run(["node", str(HERE / "ear_bench.mjs"), *(str(j[0]) for j in jobs[i::3])], stdout=subprocess.PIPE, text=True, check=True)
            return [json.loads(line) for line in r.stdout.splitlines()]

        with ThreadPoolExecutor(3) as pool:
            rows = sum(pool.map(some, range(3)), [])
        total = lambda rows, k: sum(s["score"].get(k, 0) for s in rows)
        share = lambda rows, a, b: f"{100 * total(rows, a) / total(rows, b):.0f}%" if total(rows, b) else "não se aplica"
        for name, mine in (("dez estilos", STYLES), ("pesadas", ("pesado", "solista")), ("com o fim do riff trocado", ("variada",))):
            g = [s for s in rows if s["part"] == "guitarra" and s["song"].rstrip("0123456789") in mine]
            print(f"{name}, guitarra: {share(g, 'right', 'notes')} certas, acha {share(g, 'found', 'true')}, duplas em nota solta {share(g, 'double', 'single')}, acorde batido em dupla {share(g, 'wide', 'strums')}, pista no rumo da melodia {share(g, 'way', 'pairs')}, riff igual na volta {share(g, 'same', 'again')}, fim trocado {share(g, 'own', 'end')} certo, acha {share(g, 'got', 'mine')}")
        for part in ("guitarra", "baixo", "bateria"):
            t = {k: sum(s["score"][k] for s in rows if s["part"] == part) for k in ("notes", "true", "right", "found", "long", "cut")}
            print(f"{part}: {100 * t['right'] / t['notes']:.0f}% certas, acha {100 * t['found'] / t['true']:.0f}%, longas sem cauda {100 * t['cut'] / max(1, t['long']):.0f}%")
        return rows

    rows = bench()
    if len(sys.argv) == 3:
        for s in rows:
            s["style"] = s["song"].rstrip("0123456789")
        fit([s for s in rows if s["doubts"]])
        bench()


if __name__ == "__main__":
    main()
