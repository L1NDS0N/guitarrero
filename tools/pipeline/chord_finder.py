"""Acha os acordes de uma gravação, um por batida, sempre o mais simples que explica o som. As contas são as de web/js/harmony.js."""
import numpy as np

SR, WIN, HOP, LO, HI = 11025, 4096, 1024, 20, 600            # 54 a 1615 Hz, com 2,7 Hz por faixa
NAME = "C C# D Eb E F F# G Ab A Bb B".split()
# Tipo, notas acima da raiz com o peso de cada uma, e quanto ele precisa ganhar dos mais simples
KIND = [("", {0: 1, 4: 1, 7: .9}, 0), ("m", {0: 1, 3: 1, 7: .9}, 0), ("7", {0: 1, 4: .9, 7: .7, 10: .8}, .04),
        ("m7", {0: 1, 3: .9, 7: .7, 10: .8}, .04), ("7M", {0: 1, 4: .9, 7: .7, 11: .8}, .07), ("dim", {0: 1, 3: 1, 6: 1}, .01)]


def peaks(x):
    """Picos do espectro: quadro, frequência em Hz e força."""
    x = x[:len(x) // 2 * 2].reshape(-1, 2).mean(1)
    n = max(1, len(x) // HOP)
    x = np.pad(x, (WIN // 2, WIN))
    out = []
    for a in range(0, n, 1024):                   # em blocos, para não estourar a memória
        i = np.arange(a, min(n, a + 1024))[:, None] * HOP + np.arange(WIN)
        m = np.abs(np.fft.rfft(x[i] * np.hanning(WIN), axis=1))[:, LO - 1:HI + 2]
        l, c, r = m[:, :-2], m[:, 1:-1], m[:, 2:]
        t, k = np.nonzero((c > l) & (c >= r) & (c >= m.max(1, keepdims=True) * .04))
        l, c, r = l[t, k], c[t, k], r[t, k]
        out.append((t + a, (k + LO + (r - l) / (2 * (2 * c - l - r) + 1e-9)) * SR / WIN, np.sqrt(c)))
    return n, *(np.concatenate(v) for v in zip(*out))


def harmony(x, ms):
    """x: mono a 22050 Hz; ms: instante de cada batida. Um nome por batida, '' onde não há som."""
    n, frame, hz, force = peaks(np.asarray(x, float))
    semis = 12 * np.log2(hz / 440) + 69
    tune = np.angle((force * np.exp(2j * np.pi * semis)).sum()) / (2 * np.pi)          # afinação da gravação
    semis -= tune
    note = np.floor(semis + .5).astype(int)
    off = np.abs(semis - note)
    ok = off <= .35                               # o resto é batuque ou voz escorregando
    frame, note, w = frame[ok], note[ok], (force * (1 - off))[ok]
    every, bass = np.zeros((n + 1, 12)), np.zeros((n + 1, 12))
    np.add.at(every, (frame + 1, note % 12), w)
    np.add.at(bass, (frame + 1, note % 12), w * np.maximum(0, 55 - note) / 12)
    every, bass = every.cumsum(0), bass.cumsum(0)
    edge = np.clip(np.floor(np.append(ms, ms[-1] + 500) * SR / 1000 / HOP + .5).astype(int), 0, n)
    a, b = edge[:-1], np.minimum(n, np.maximum(edge[:-1] + 1, edge[1:]))
    c, g = every[b] - every[a], bass[b] - bass[a]
    loud, deep = np.linalg.norm(c, axis=1), g.max(1, keepdims=True)
    root = .28 * g / np.where(deep > 0, deep, 1)
    score = []
    for _, tones, price in KIND:
        s = sum(np.roll(c, -d, 1) * v for d, v in tones.items())
        score.append(s / (np.where(loud > 0, loud, 1)[:, None] * np.linalg.norm(list(tones.values()))) - price + root)
    score = np.concatenate(score, 1) * (loud > 0)[:, None]
    best, back = np.zeros(72), []                 # caminho mais provável: trocar custa, e custa menos no começo do compasso
    for i, s in enumerate(score):
        top = int(best.argmax())
        jump = best[top] - (.12 if i % 4 == 0 else .18 if i % 2 == 0 else .27)
        back.append(np.where(best >= jump, np.arange(72), top))
        best = np.maximum(best, jump) + s
    i, out = int(best.argmax()), []
    for k in range(len(score) - 1, -1, -1):
        out.append(NAME[i % 12] + KIND[i // 12][0] if loud[k] > loud.max() * .05 else "")
        i = int(back[k][i])
    return out[::-1]


def changes(names, ticks):
    """Só as trocas: [(tick, nome)]."""
    out = []
    for n, t in zip(names, ticks):
        if n and (not out or out[-1][1] != n):
            out.append((int(t), n))
    return out
