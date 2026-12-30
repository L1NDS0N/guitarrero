"""Instrumentos gravados, tocados nota a nota: a base das músicas do fim da partida (end_sfx.py).

Todas as gravações são CC0, baixadas uma vez do GitHub, sempre na mesma versão, para build/gravados/ (origem em assets/sfx/ORIGENS.md).
Nada disso vai no jogo: só o resultado. Precisa de ffmpeg e de rede na primeira vez.
"""
import re
import subprocess
import urllib.parse
import urllib.request
from functools import lru_cache

import numpy as np

from common import ROOT

SR = 44100
PACKS = {
    "emily": "sfzinstruments/karoryfer.emilyguitar/b4920dc662fd9cad6dcaccdeecffdd91c8725d8c/notes",      # guitarra maciça, ligada direto na mesa
    "baixo": "sfzinstruments/karoryfer.sneakybass/cc1a67e5c913678b85eaad1a3b5cb180d3be3e2d/Samples/finger",
    "vcsl": "sgossner/VCSL/7f9e4b50cf48d03092cbcb8091c77bc67cd81409",
}
rng = np.random.default_rng(190)


# ---- gravações ----

@lru_cache(None)
def sample(pack, name):
    """A gravação em mono, a 44,1 kHz, sem o silêncio do começo."""
    dst = ROOT / "build/gravados" / pack / name
    if not dst.exists():
        dst.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen("https://raw.githubusercontent.com/" + urllib.parse.quote(f"{PACKS[pack]}/{name}"), timeout=60) as r:
            data = r.read()
        dst.write_bytes(data)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(dst), "-f", "f32le", "-ar", str(SR), "-ac", "1", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, "<f4").astype(np.float64)
    on = int(np.argmax(np.abs(x) > .06 * np.abs(x).max()))
    x = x[max(0, on - 60):].copy()
    x[:40] *= np.linspace(0, 1, 40)
    return x


def level(x, sec=.35):
    return np.sqrt((x[:int(sec * SR)] ** 2).mean()) + 1e-9


NOTE = {"c": 0, "db": 1, "c#": 1, "d": 2, "eb": 3, "d#": 3, "e": 4, "f": 5, "gb": 6, "f#": 6, "g": 7, "ab": 8, "g#": 8, "a": 9, "bb": 10, "a#": 10, "b": 11}


def midi(name, shift=0):
    n, o = re.fullmatch(r"([a-gA-G][b#]?)(\d)", name).groups()
    return NOTE[n.lower()] + 12 * (int(o) + 1) + shift


def near(names, note, shift=0):
    """Dos nomes gravados, o mais perto da nota; no empate, o de cima, que descendo soa mais encorpado."""
    return min(names, key=lambda n: (abs(midi(n, shift) - note), -midi(n, shift)))


GUITARRA = "db2 e2 gb2 a2 c3 eb3 gb3 a3 c4 eb4 gb4 a4 c5 eb5 gb5 a5 c6".split()
turn = {}


def take(key, n):
    """Qual das repetições gravadas toca agora: nunca a mesma duas vezes seguidas."""
    turn[key] = (turn.get(key, int(rng.integers(n))) + 1 + int(rng.integers(max(1, n - 1)))) % n
    return turn[key] + 1


def emily(note, vel):
    """Guitarra elétrica sem efeito nenhum: a pedaleira vem depois."""
    n, v = near(GUITARRA, note), ("p", "mp", "mf", "f")[int(np.searchsorted((.35, .55, .8), vel))]
    return sample("emily", f"{n}_{v}_rr{take(('emily', n, v), 3)}.wav"), midi(n)


def baixo(note, vel):
    names = "c2 d2 e2 f2 g2 a2 b2 c3 d3 e3 f3 g3 a3 b3 c4 d4 e4".split()
    n = near(names, note, -12)
    return sample("baixo", f"sneakybass_{n}_finger_rr{take(n, 4)}.wav"), midi(n, -12)


def gaita(note, how="Vib"):
    """Gaita diatônica. O nome do arquivo está uma oitava abaixo do que soa."""
    names = "F3 A3 C4 F4 A4 C5 F5".split()
    n = near(names, note, 12)
    return sample("vcsl", f"Aerophones/Free Aerophones/Harmonica-Hohner-Special20-F/Sustains/{how}/Hohner-Special20-F_{how}_{n}.wav"), midi(n, 12)


# ---- tocar ----

def play(x, ratio):
    """Toca x na velocidade ratio, um número por amostra de saída, com interpolação cúbica."""
    pos = np.cumsum(ratio) - ratio[0] + 1
    pos = pos[pos < len(x) - 3]
    i = pos.astype(int)
    f = pos - i
    a, b, c, d = x[i - 1], x[i], x[i + 1], x[i + 2]
    return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))


def pluck(src, note, vel, sec, bends=(), fade=.06):
    """Uma corda tocada. bends: [(segundos, semitons a partir da nota, quanto dura a passagem)], para ligado e arraste, sem palhetar de novo."""
    x, base = src
    n = int((sec + fade) * SR)
    t = np.arange(n) / SR
    pitch = np.full(n, note - base + rng.normal(0, .02))
    at = 0.
    for when, to, glide in bends:
        pitch += (to - at) * np.clip((t - when) / max(glide, .004), 0, 1)
        at = to
    y = play(x, 2 ** (pitch / 12))
    out = np.zeros(n)
    out[:len(y)] = y / level(x) * .1
    out *= vel ** 1.5 * np.clip((sec + fade - t) / fade, 0, 1) ** 1.5
    for when, to, glide in bends:                                  # o dedo que bate no traste devolve um pouco de força à corda
        if glide < .03:
            out *= 1 + .3 * np.clip((t - when) / .004, 0, 1) * np.exp(-np.maximum(0, t - when) / .12)
    return out


def blow(note, vel, sec, how="Vib", scoop=0., attack=.05, tail=.12):
    """Nota de gaita: entra por baixo (scoop, em semitons), cresce e morre com o fôlego."""
    x, base = gaita(note, how)
    n = int((sec + tail) * SR)
    t = np.arange(n) / SR
    y = play(x[1200:], 2 ** ((note - base - scoop * np.exp(-t / .07)) / 12))
    out = np.zeros(n)
    out[:len(y)] = y / level(x[6000:], 1.) * .1
    return out * vel * np.clip(t / attack, 0, 1) * np.clip((sec + tail - t) / tail, 0, 1) * (.8 + .2 * np.sin(np.pi * np.clip(t / sec, 0, 1)))


# ---- pedaleira ----

def drive(x, gain, bias=.12):
    """Válvula e caixa: satura quatro vezes mais rápido que o som, para não chiar, e o alto-falante corta o agudo."""
    x = tone(x, [(60, -30), (110, -4), (250, 0), (800, 3), (2500, 4), (6000, 0), (12000, -20)])
    n = len(x)
    f = np.fft.rfft(x, n)
    up = np.fft.irfft(np.concatenate([f, np.zeros(2 * n + 1 - len(f))]), 4 * n) * 4
    up = np.tanh(up * gain + bias) - np.tanh(bias)
    y = np.fft.irfft(np.fft.rfft(up)[:len(f)], n) / 4
    return tone(y, [(50, -40), (90, -3), (130, 1), (400, -2), (900, 0), (2400, 5), (3800, 4), (5200, -4), (7000, -20), (10000, -48)])


def chorus(x, rate=.8, depth=.0022, base=.011, blend=.6):
    """Um canal vira dois: em cada lado, a mesma guitarra com o tom ondulando ao contrário."""
    t = np.arange(len(x)) / SR
    out = []
    for s in (1, -1):
        pos = np.arange(len(x)) - (base + s * depth * np.sin(2 * np.pi * rate * t + 1)) * SR
        out.append(x + blend * np.interp(pos, np.arange(len(x)), x, left=0))
    return np.stack(out) / (1 + blend ** 2) ** .5


def echo(x, sec, back=.35, times=4):
    """Eco que pula de um lado para o outro, cada vez mais abafado."""
    out, y = np.zeros_like(x), x
    for k in range(1, times + 1):
        y = tone(y, [(120, -12), (300, 0), (2800, 0), (6000, -9)])[::-1]
        out += np.stack([delayed(c, sec * k) for c in y]) * back ** k
    return out


# ---- mesa ----

class Track:
    """Um canal em mono, com lugar no estéreo e correção de timbre."""

    def __init__(self, sec):
        self.x = np.zeros(int(sec * SR))

    def put(self, y, at, g=1.):
        i = max(0, int(at * SR))
        y = y[:max(0, len(self.x) - i)]
        self.x[i:i + len(y)] += y * g


def tone(x, curve):
    """Correção de timbre: pontos (Hz, dB), sem mexer na fase."""
    n = 1 << int(np.ceil(np.log2(x.shape[-1] + SR // 4)))
    hz = np.fft.rfftfreq(n, 1 / SR)
    f, db = zip(*curve)
    g = 10 ** (np.interp(np.log2(np.maximum(hz, 10)), np.log2(f), db) / 20)
    return np.fft.irfft(np.fft.rfft(x, n) * g, n)[..., :x.shape[-1]]


def pan(x, p):
    """p de -1 (esquerda) a 1, com a mesma força somada em qualquer lugar."""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)]) * 2 ** .5


def delayed(x, sec):
    d = int(sec * SR)
    return np.concatenate([np.zeros(d), x[:len(x) - d]]) if d else x


def wide(x, ms=11., g=.5):
    """Abre um canal mono: cada lado ganha um reflexo próprio. Somados os dois lados, sobra o original."""
    side = delayed(tone(x, [(150, -40), (300, 0), (9000, 0), (14000, -12)]), ms / 1000) * g
    return np.stack([x + side, x - side])


@lru_cache(None)
def hall(sec, bright, pre):
    """Sala: reflexos soltos e uma cauda de ruído, outra em cada ouvido, com o agudo morrendo antes do grave."""
    r = np.random.default_rng(51)
    n = int(sec * 1.4 * SR)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for c in range(2):
        w = r.standard_normal(n)
        for lo, hi, k in ((120, 700, 1.), (700, 2600, .82), (2600, bright, .5)):
            band = tone(w, [(lo * .7, -48), (lo, 0), (hi, 0), (hi * 1.4, -48)])
            out[c] += band * np.exp(-6.9 * t / (sec * k)) * (1 - np.exp(-t / .012))
        for _ in range(9):
            out[c, int(r.uniform(.006, .045) * SR)] += r.choice((-1, 1)) * r.uniform(2, 5)
    out = np.concatenate([np.zeros((2, int(pre * SR))), out], 1)
    return out / np.sqrt((out ** 2).sum(1, keepdims=True))


def room(x, sec=1.2, bright=6500, pre=.012):
    """x estéreo -> só o som da sala."""
    ir = hall(sec, bright, pre)
    n = 1 << int(np.ceil(np.log2(x.shape[1] + ir.shape[1])))
    return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[:, :x.shape[1]]


def follow(x, up, down):
    """Volume ao longo do tempo, em passos de 2 ms: sobe em up e desce em down segundos."""
    k = SR // 500
    p = np.abs(x).max(0) if x.ndim == 2 else np.abs(x)
    p = np.pad(p, (0, -len(p) % k)).reshape(-1, k).max(1)
    a, b, e = np.exp(-.002 / up), np.exp(-.002 / down), 0.
    out = np.empty(len(p))
    for i, v in enumerate(p):
        e = v + (e - v) * (a if v > e else b)
        out[i] = e
    n = x.shape[-1]
    return np.interp(np.arange(n), np.arange(len(out)) * k + k / 2, out)


def squeeze(x, over, ratio=3., up=.008, down=.16):
    """Compressor: o que passa de over (0 a 1) cresce ratio vezes menos."""
    e = follow(x, up, down)
    return x * np.minimum(1, (np.maximum(e, 1e-6) / over) ** (1 / ratio - 1))


def ceiling(x, top=.89):
    """Teto: nenhuma amostra passa dele, e o volume abaixa antes do pico em vez de cortar."""
    k = SR // 1000
    p = np.abs(x).max(0)
    p = np.pad(p, (0, -len(p) % k)).reshape(-1, k).max(1)
    need = np.minimum(1, top / np.maximum(p, 1e-9))
    w = 12
    m = np.min(np.lib.stride_tricks.sliding_window_view(np.pad(need, w, constant_values=1), 2 * w + 1), 1)
    m = np.convolve(np.pad(m, w // 2, mode="edge"), np.ones(w + 1) / (w + 1), "valid")
    return x * np.interp(np.arange(x.shape[1]), np.arange(len(m)) * k + k / 2, m)


def save(x, dst, rate=SR, kbps=96, more=()):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(len(x)), "-i", "-", "-ar", str(rate), "-b:a", f"{kbps}k", *more, "-map_metadata", "-1", str(dst)],
                   input=x.T.astype("<f4").tobytes(), check=True)
