#!/usr/bin/env python3
"""Banco de provas dos gestos (web/js/moves.js): guitarras inventadas com slides, bends, ligadas e vibratos de lugar conhecido. À mão.

  moves_fit.py PASTA            faz 24 músicas com baixo e bateria, separa os instrumentos e mede quantos gestos moves.js reconhece
  moves_fit.py PASTA --ajusta   refaz também os pesos, web/js/moves-fit.js

Os pesos de hoje viram, além destas, gravações de verdade marcadas à mão, que não vão para o repositório. Para usar as suas, ponha em PASTA uma pasta
por música, com mix.f32 (44100 Hz, dois canais) e marcas.json: [[início em s, fim em s, semitons, 1 se é slide ou 0 se é duvidoso], ...].
Slide que não está nas marcas conta como engano. Ajustou, some 1 em GEN (transcribe.js e Transcriber.java) e em VERSION (mp3_transpiler.py). Pede numpy e node.
"""
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

HERE, SR, SONGS, HIDE = Path(__file__).resolve().parent, 44100, 24, 10
hertz = lambda m: 440 * 2 ** ((m - 69) / 12)


def make(folder, seed, secs=62):
    r = np.random.default_rng(seed)
    beat, n, key, lead = 60 / r.uniform(80, 150), secs * SR, r.integers(0, 12), seed % 2 == 0          # as pares são solo; as outras, base
    scale = [0, 3, 5, 7, 10] if r.random() < .6 else [0, 2, 3, 5, 7, 8, 10]
    lo, hi = (59, 84) if lead else (40, 57)
    tones = [m for m in range(lo, hi + 1) if (m - 40 - key) % 12 in scale]
    tall, loud, pick, true = np.zeros(n), np.zeros(n), np.zeros(n), []
    t, now, fade = beat * 2, r.choice(tones), r.uniform(.3, 1.6)
    while t < secs - 2:
        d = r.choice([.5, .5, .25, 1, 1, 1.5, 2]) * beat
        i, j = int(t * SR), int((t + d) * SR)
        now = tones[int(np.clip(tones.index(now) + r.integers(-3, 4), 0, len(tones) - 1))]
        x, m = np.arange(j - i) / SR, np.full(j - i, float(now))
        env = np.exp(-x * fade) * np.minimum(1, x * SR / 200)
        if r.random() < .6:
            env *= np.minimum(1, (d - x) / .012).clip(0)
        way, u = r.choice([1, -1]), r.random()
        if d > .24 and u < .24:                                          # slide: de casa em casa, com o dedo na corda
            by = int(r.choice([1, 2, 2, 2, 3, 4, 5, 5, 7, 12])) * way
            by = by if lo - 3 <= now + by <= hi + 4 else -by
            long = r.uniform(.05, .09) + abs(by) * r.uniform(.005, .02)
            a = r.uniform(.03, max(.04, d - long - .09)) if r.random() < .6 else r.uniform(.02, .09)
            if a + long < d - .05:
                q = np.clip((x - a) / long, 0, 1)
                if r.random() < .7:
                    w = int(.006 * SR)
                    q = np.convolve(np.pad(np.floor(q * abs(by) + 1e-9) / abs(by), w, "edge"), np.ones(2 * w + 1) / (2 * w + 1), "valid")
                m += by * q
                true.append(["anda", t + a, t + a + long, by])
                now = min(tones, key=lambda v: abs(v - now - by))
        elif d > .24 and u < .4:                                         # ligada: a altura muda de uma vez, sem palhetada
            by, a = int(r.choice([1, 2, 2, 3, 4])) * way, r.uniform(.09, d - .08)
            m += by * np.clip((x - a) / .006, 0, 1)
            env[int(a * SR):] *= r.uniform(.65, 1.05)
            true.append(["liga", t + a, t + a + .006, by])
        elif lead and d > .3 and u < .56:                                # bend, que às vezes volta
            by, long, a = int(r.choice([1, 2, 2, 2, 3])), r.uniform(.07, .3), r.uniform(.02, .15)
            if a + long < d - .1:
                ease = lambda s: (lambda q: q * q * (3 - 2 * q))(np.clip((x - s) / long, 0, 1))
                m += by * ease(a)
                true.append(["anda", t + a, t + a + long, by])
                b = a + long + r.uniform(.08, .25)
                if r.random() < .4 and b + long < d - .04:
                    m -= by * ease(b)
                    true.append(["anda", t + b, t + b + long, -by])
        if lead and d > .5 and r.random() < .35:                         # vibrato, que não é gesto nenhum
            m += np.where(x > .25, r.uniform(.15, .5) * np.sin(2 * np.pi * r.uniform(4.5, 6.5) * (x - .25)), 0)
        tall[i:j], loud[i:j] = m, env
        w = int(.012 * SR)
        pick[i:i + w] += r.normal(size=w) * np.linspace(1, 0, w) ** 2 * .35
        t += d + r.choice([0, 0, 0, .25, .5, 1]) * beat
    f, g = np.where(tall > 0, hertz(tall), 0), np.zeros(n)
    phase = 2 * np.pi * np.cumsum(f) / SR
    for k, gain in ((1, 1), (1.4983, .9), (2, .7)) if not lead and r.random() < .75 else ((1, 1),):       # a base quase sempre em quintas
        g += gain * loud * sum(np.where(f * k * h < 9000, np.sin(phase * k * h + h) / h ** .8, 0) for h in range(1, 13))
    g = np.tanh((g * .35 + pick * .5) * r.uniform(2, 9)) * .3 if r.random() < .8 else (g * .35 + pick * .3) * .35
    if r.random() < .5:                                                  # caixa que come os agudos
        k = np.exp(-np.arange(200) / SR * 2 * np.pi * r.uniform(2500, 5000))
        g = np.convolve(g, k / k.sum())[:n]
    bass, drums = np.zeros(n), np.zeros(n)
    for q in range(int((secs - 2) / beat) - 2):
        i = int((q + 2) * beat * SR)
        x = np.arange(min(int(beat * .9 * SR), n - i)) / SR
        note = hertz(28 + key + (0 if q // 8 % 2 == 0 else 5))
        bass[i:i + len(x)] += sum(np.sin(2 * np.pi * note * k * x) / k for k in range(1, 7)) * np.exp(-x * 2) * .22
        for off, what in ((0, "bumbo" if q % 2 == 0 else "caixa"), (0, "chimbal"), (.5, "chimbal")):
            i = int((q + 2 + off) * beat * SR)
            x = np.arange(min(9000, n - i)) / SR
            hiss = r.normal(size=len(x))
            drums[i:i + len(x)] += (.8 * np.sin(2 * np.pi * (50 * x + 6 * (1 - np.exp(-x * 30)))) * np.exp(-x * 18) if what == "bumbo" else
                                    (.25 * hiss + .35 * np.sin(2 * np.pi * 190 * x)) * np.exp(-x * 22) if what == "caixa" else np.diff(hiss, prepend=0) * .08 * np.exp(-x * 80))
    mix = g * r.uniform(.8, 1.3) + bass * r.uniform(.5, 1.1) + drums * r.uniform(.4, 1)
    folder.mkdir(parents=True, exist_ok=True)
    np.repeat(mix / np.abs(mix).max() * .8, 2).astype("<f4").tofile(folder / "mix.f32")
    (folder / "gestos.json").write_text(json.dumps(true, default=float))


def label(folder):
    """As medidas de cada dúvida e a resposta: 1 a altura anda, 0 não anda, 2 é ligada (conta como 0) e -1 não ensina nada."""
    doubts = json.loads((folder / "duvidas.json").read_text())
    x, y = np.array([d["x"] for d in doubts]), np.zeros(len(doubts), int)
    hand = folder / "marcas.json"
    true = [["anda" if sure else "?", a, b, s] for a, b, s, sure in json.loads(hand.read_text())] if hand.exists() else json.loads((folder / "gestos.json").read_text())
    for i, d in enumerate(doubts):
        for what, a, b, s in true:
            if a - .07 <= d["at"] / 1000 <= b + .07:
                y[i] = (1 if what == "anda" else 2 if what == "liga" else -1) if np.sign(d["s"]) == np.sign(s) else y[i] or -1
    return x, y, [t for t in true if t[0] == "anda"]


def train(x, y, w, seed=0, rounds=700):
    r = np.random.default_rng(seed)
    mean, dev = x.mean(0), x.std(0) + 1e-6
    z, w = (x - mean) / dev, w / w.sum()
    p = [r.normal(size=(z.shape[1], HIDE)) * .3, np.zeros(HIDE), r.normal(size=HIDE) * .3, 0.]
    m, v = [0, 0, 0, 0], [0, 0, 0, 0]
    for k in range(1, rounds + 1):
        h = np.tanh(z @ p[0] + p[1])
        d = (1 / (1 + np.exp(-(h @ p[2] + p[3]))) - y) * w
        b = np.outer(d, p[2]) * (1 - h * h)
        for i, g in enumerate((z.T @ b, b.sum(0), h.T @ d, d.sum())):
            g = g + 1e-3 * p[i] * (i != 3)
            m[i], v[i] = .9 * m[i] + .1 * g, .99 * v[i] + .01 * g * g
            p[i] = p[i] - .03 * m[i] / (1 - .9 ** k) / (np.sqrt(v[i] / (1 - .99 ** k)) + 1e-9)
    return mean, dev, p


def guess(fit, x):
    mean, dev, p = fit
    return 1 / (1 + np.exp(-(np.tanh((x - mean) / dev @ p[0] + p[1]) @ p[2] + p[3])))


def main():
    if len(sys.argv) not in (2, 3) or sys.argv[2:] not in ([], ["--ajusta"]):
        raise SystemExit(__doc__)
    folder = Path(sys.argv[1])
    made, hand = [folder / f"gestos{k}" for k in range(SONGS)], sorted(p.parent for p in folder.glob("*/marcas.json"))
    for k, f in enumerate(made):
        if not (f / "mix.f32").exists():
            make(f, k)
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(lambda i: subprocess.run(["node", str(HERE / "moves_bench.mjs"), *map(str, (made + hand)[i::3])], check=True), range(3)))
    sets = [label(f) for f in made + hand]
    x, y = np.concatenate([s[0] for s in sets]), np.concatenate([s[1] for s in sets])
    whose = np.repeat(np.arange(len(sets)), [len(s[1]) for s in sets])
    known, real = y >= 0, whose >= SONGS
    w = np.where(real, (known & ~real).sum() / max(1, (known & real).sum()), 1.)       # as de verdade pesam, juntas, o mesmo que as inventadas
    out = np.zeros(len(y))
    for k in range(5):                                                   # cada música julgada por quem não a ouviu
        t = known & (whose % 5 != k)
        out[whose % 5 == k] = guess(train(x[t], y[t] == 1, w[t]), x[whose % 5 == k])
    for name, some in (("inventadas", ~real), ("de verdade", real)):
        if some.any():
            total = sum(len(s[2]) for s, r in zip(sets, [i >= SONGS for i in range(len(sets))]) if r == (name == "de verdade"))
            for sure in (.5, .7):
                on = some & (out >= sure)
                print(f"  {name}, certeza {sure}: {(on & (y == 1)).sum()} de {total} gestos, {(on & (y == 2)).sum()} ligadas e {(on & (y == 0)).sum()} outros por engano")
    if sys.argv[2:]:
        mean, dev, p = train(x[known], y[known] == 1, w[known])
        row = lambda v: "[" + ", ".join(f"{n:.3g}" for n in v) + "]"
        (HERE.parent.parent / "web/js/moves-fit.js").write_text(
            "// Ajuste de moves.js: média e desvio de cada medida e uma rede de uma camada (hide, bias) com uma saída só (out, base). Feito por tools/pipeline/moves_fit.py.\n"
            f"export const WEIGHTS = {{\n  mean: {row(mean)},\n  dev: {row(dev)},\n  hide: [{(','+chr(10)+'    ').join(row(v) for v in p[0].T)}],\n  bias: {row(p[1])},\n  out: {row(p[2])}, base: {p[3]:.3g},\n}};\n")


if __name__ == "__main__":
    main()
