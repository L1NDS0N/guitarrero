"""Violão tocado por gente, para a trilha do menu (menu_song.py): seis cordas gravadas casa por casa, e as duas mãos de quem toca.

Aço e náilon: Meta Open Sound, CC0 (origem em assets/sfx/ORIGENS.md). Nenhuma nota muda de tom além de um semitom, nenhum volume é igualado:
o que faz soar como violão é cada corda ter a gravação dela, morrer sozinha, e a mão errar um pouco para o mesmo lado por alguns compassos.
"""
import subprocess
import urllib.parse
import urllib.request
from functools import lru_cache

import numpy as np

from common import ROOT

SR = 48000
BASE = "https://raw.githubusercontent.com/facebookincubator/Meta-open-sound/a35af6ccc89efbb119778d41d12db03ecafb3889/systems/instruments/"
KIND = {"aco": ("aco2", "meta-steel-guitar/ogg/INSGuitarSteel", ("Vel01", "Vel02", "Vel03")), "nailon": ("nailon2", "meta-nylon-guitar/ogg/INSGuitarNylon", ("Vel01Finger", "Vel02Pick", "Vel03Pick"))}
MUTE = "https://raw.githubusercontent.com/sfzinstruments/karoryfer.shinyguitar/57243cca85277dbcc120ce17c6178032f93c80f3/Samples/acoustic/"
STRING = {6: ("LowE", 40), 5: ("A", 45), 4: ("D", 50), 3: ("G", 55), 2: ("B", 59), 1: ("HighE", 64)}
NAMES = "C Cs D Ds E F Fs G Gs A As B".split()


def fetch(folder, url):
    dst = ROOT / "build/gravados" / folder / urllib.parse.unquote(url.rsplit("/", 1)[1])
    if not dst.exists():
        dst.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(url, timeout=60) as r:
            data = r.read()
        dst.write_bytes(data)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(dst), "-f", "f32le", "-ar", str(SR), "-ac", "1", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4").astype(np.float64)


@lru_cache(None)
def corda(kind, s, fret, layer):
    """A gravação de uma casa, com o ruído da palheta antes da nota: o ataque fica em ATTACK segundos. None: essa casa não foi gravada."""
    folder, path, names = KIND[kind]
    name, low = STRING[s]
    m = low + fret
    try:
        x = fetch(folder, f"{BASE}{path}_String{name}_{names[layer]}_{NAMES[m % 12]}{m // 12 - 1}_01.ogg")
    except (OSError, subprocess.CalledProcessError):
        return None
    x = x - x[-2000:].mean()
    e = np.sqrt(np.convolve(x ** 2, np.ones(96) / 96, "same"))
    on = int(np.argmax(e > .22 * e[:SR // 2].max()))
    pre = int(ATTACK * SR)
    x = np.concatenate([np.zeros(max(0, pre - on)), x[max(0, on - pre):]])
    x[:240] *= np.linspace(0, 1, 240)
    return x


ATTACK = .012
rms = lambda x, a, b: np.sqrt((x[int(a * SR):int(b * SR)] ** 2).mean()) + 1e-9


@lru_cache(None)
def desvio(kind, s, fret, layer):
    """Quantos centésimos de semitom a gravação está fora do tom: o náilon chega a 25 nas casas altas."""
    x = corda(kind, s, fret, layer)[int(.15 * SR):][:int(.9 * SR)]
    n = 1 << 18
    amp = np.log(1e-6 + np.abs(np.fft.rfft(x * np.hanning(len(x)), n)))
    f0 = 440 * 2 ** ((STRING[s][1] + fret - 69) / 12) * n / SR
    return max(range(-40, 41), key=lambda c: sum(amp[round(f0 * 2 ** (c / 1200) * k)] for k in (1, 2, 3)))


@lru_cache(None)
def usual(kind, s, layer):
    """O volume de costume da corda naquela força: as gravações variam uns 6 dB entre casas vizinhas."""
    v = [rms(x, ATTACK, ATTACK + .3) for f in range(0, 13) if (x := corda(kind, s, f, layer)) is not None]
    return float(np.median(v))


def play(x, ratio):
    pos = np.arange(int((len(x) - 4) / ratio)) * ratio + 1
    i = pos.astype(int)
    f = pos - i
    a, b, c, d = x[i - 1], x[i], x[i + 1], x[i + 2]
    return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))


@lru_cache(None)
def abafada(s, k):
    """Batida nas cordas presas pela mão esquerda, sem nota: o "tchac". k de 1 a 5."""
    x = fetch("aco/acoustic", f"{MUTE}mute_string{s}_rr{k}_1.wav")
    on = int(np.argmax(np.abs(x) > .2 * np.abs(x).max()))
    x = x[max(0, on - int(ATTACK * SR)):][:int(.35 * SR)]
    return x / np.abs(x).max()


class Violao:
    """Guarda o que as mãos fazem e depois toca: cada corda só soa uma coisa por vez."""

    def __init__(self, sec, kind="aco", seed=1, loop=0.):
        """loop: de quantos em quantos segundos a música volta ao começo; a primeira nota de cada corda cala a última."""
        self.sec, self.kind, self.r, self.ev, self.last, self.loop = sec, kind, np.random.default_rng(seed), [], {}, loop
        n = int(sec * 8) + 8                                       # a mão adianta e atrasa devagar, não nota a nota
        w = self.r.standard_normal((2, n + 40))
        k = np.exp(-np.arange(40) / 9)
        self.push, self.mood = (np.convolve(v, k, "valid")[:n] / np.sqrt((k ** 2).sum()) for v in w)

    def lean(self, t):
        return .0045 * np.interp(t * 8, np.arange(len(self.push)), self.push)

    def feel(self, t):
        return .05 * np.interp(t * 8, np.arange(len(self.mood)), self.mood)

    def nota(self, t, s, fret, v, how=""):
        """how: '' palheta ou dedo; 'l' ligado, sem a mão direita; 'x' corda presa."""
        self.ev.append((t, s, fret, float(np.clip(v, .05, 1)), how))

    def solta(self, t, strings=(6, 5, 4, 3, 2, 1), fast=.05):
        """A mão pousa e cala as cordas."""
        for s in strings:
            self.ev.append((t, s, None, fast, "calar"))

    def batida(self, t, chord, v, up=False, strings=None, how="", spread=None):
        """Uma passada da mão direita. chord: {corda: casa}. O meio da passada é que cai no tempo."""
        r = self.r
        on = [s for s in (6, 5, 4, 3, 2, 1) if chord.get(s) is not None and (strings is None or s in strings)]
        if up:
            on = on[::-1]
        v = v + self.feel(t) + r.normal(0, .03)
        gap = (spread or np.interp(v, (.2, 1), (.0115, .0065))) * r.uniform(.85, 1.2)
        t = t + self.lean(t) - gap * (len(on) - 1) * .4
        for k, s in enumerate(on):
            if len(on) > 3 and k and r.random() < (.12 if up else .05):               # a palheta passa por cima de uma corda
                continue
            w = v * (1 - (.06 if up else .035) * k) + r.normal(0, .045)
            self.nota(t + gap * k + r.normal(0, .0011), s, chord[s], w, how)

    def pega(self, s, fret, v):
        """Escolhe a gravação: a da casa ou a da vizinha, um semitom ao lado, para a mesma nota nunca soar igual duas vezes."""
        layer = 0 if v < .36 else 1 if v < .68 else 2
        near = [d for d in (0, 1, -1) if fret + d >= 0 and (fret > 0 or d == 0 or self.r.random() < .5) and corda(self.kind, s, fret + d, layer) is not None]
        k = self.last[s, fret] = (self.last.get((s, fret), int(self.r.integers(3))) + 1) % max(1, len(near))
        x = corda(self.kind, s, fret + near[k], layer)
        off = usual(self.kind, s, layer) / rms(x, ATTACK, ATTACK + .3)
        y = play(x, 2 ** ((-near[k] - .008 * desvio(self.kind, s, fret + near[k], layer) + self.r.normal(0, .02)) / 12))
        mid = (.26, .52, .82)[layer]
        return y * off ** .75 * 10 ** (np.clip((v - mid) * 19, -5, 4) / 20)

    def som(self):
        n = int(self.sec * SR)
        out = np.zeros(n)
        for s in range(1, 7):
            ev = sorted((e for e in self.ev if e[1] == s), key=lambda e: e[0])
            if ev and self.loop:
                ev.append((ev[0][0] + self.loop, s, None, .012, "calar"))
            for i, (t, _, fret, v, how) in enumerate(ev):
                if how == "calar":
                    continue
                if how == "x":
                    y = abafada(s, 1 + int(self.r.integers(5))) * v * .3
                    fade = .03
                else:
                    y = self.pega(s, fret, v * (.8 if how == "l" else 1)).copy()
                    fade = .012
                    if how == "l":                                 # o dedo bate no traste: sem o estalo da palheta
                        k = int((ATTACK + .004) * SR)
                        y[:k] *= np.linspace(0, 1, k) ** 3
                a = int((t - ATTACK) * SR)
                if a < 0:
                    y, a = y[-a:], 0
                if i + 1 < len(ev):
                    nxt = ev[i + 1]
                    fade = nxt[3] if nxt[4] == "calar" else fade
                    k = int((nxt[0] - (.004 if nxt[4] != "calar" else 0) - t + ATTACK) * SR)
                    if k < len(y):
                        y = y[:k + int(6 * fade * SR)].copy()
                        y[k:] *= np.exp(-np.arange(len(y) - k) / (fade * SR))
                y = y[:n - a]
                out[a:a + len(y)] += y
        return out


# ---- a sala ----

@lru_cache(None)
def sala(pos, size=(5.2, 4.1, 2.7), mics=((2.45, 2.9, 1.2), (2.85, 2.9, 1.2)), keep=.74, order=9, tail=.5, seed=4):
    """Resposta de uma sala pequena, por espelhos das paredes, em dois microfones: a madeira segura o agudo a cada batida. Devolve (2, n), sem o som direto."""
    n = int((tail + .1) * SR)
    out = np.zeros((2, n))
    r = np.random.default_rng(seed)
    sizes, src = np.array(size), np.array(pos)
    k = np.arange(-order, order + 1)
    g = np.stack(np.meshgrid(k, k, k, indexing="ij"), -1).reshape(-1, 3)
    bounce = np.abs(g).sum(1)
    g, bounce = g[(bounce > 0) & (bounce <= order)], bounce[(bounce > 0) & (bounce <= order)]
    img = g * sizes + np.where(g % 2 == 0, src, sizes - src) + r.normal(0, .04, g.shape)
    layers = {}
    for c, m in enumerate(mics):
        d = np.linalg.norm(img - np.array(m), axis=1)
        at = d / 343 * SR
        i, f = at.astype(int), at % 1
        amp = keep ** bounce / d
        for b in range(1, order + 1):
            q = (bounce == b) & (i < n - 1)
            lay = layers.setdefault(b, np.zeros((2, n)))
            np.add.at(lay[c], i[q], amp[q] * (1 - f[q]))
            np.add.at(lay[c], i[q] + 1, amp[q] * f[q])
    hz = np.fft.rfftfreq(2 * n, 1 / SR)
    for b, lay in layers.items():
        out += np.fft.irfft(np.fft.rfft(lay, 2 * n) * (1 / np.sqrt(1 + (hz / 5200) ** 2)) ** (b * .7) * (hz / (hz + 90)), 2 * n)[:, :n]
    return out * np.exp(-np.arange(n) / SR * 6.9 / tail)


def conv(x, ir):
    n = 1 << int(np.ceil(np.log2(x.shape[-1] + ir.shape[-1])))
    return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[..., :x.shape[-1]]


def nasala(x, pos, wet=1., mics=((2.45, 2.9, 1.2), (2.85, 2.9, 1.2))):
    """Um instrumento mono num lugar da sala: o direto chega a cada microfone na sua hora, e a sala em volta."""
    d = [np.linalg.norm(np.array(pos) - np.array(m)) for m in mics]
    out = []
    for c in range(2):
        lag, vol = (d[c] - min(d)) / 343 * SR, min(d) / d[c]
        k = int(lag)
        y = np.concatenate([np.zeros(k), x[:len(x) - k]]) if k else x
        out.append(y * vol)
    return np.stack(out) + conv(np.broadcast_to(x, (2, len(x))), sala(tuple(pos))) * min(d) * wet
