"""Som da amostra "O dono da serra": vozes, efeitos e música. Grava mix.wav, as músicas de transição soltas e falas.npz (boca das vizinhas)."""
import sys, subprocess, os
sys.path[:0] = ["@REPO@/tools", "@OBRA@/som"]
import numpy as np, gravados as g
from violao import SR, Violao, nasala, conv
g.SR = SR
WEB = "@REPO@/web/assets/"; FAL = "@OBRA@/fal/"
DUR = 45.0; N = int(DUR * SR); r = np.random.default_rng(11)
CORTE, CHEGA, CRAC, UIVO = 10.0, 30.0, 18.9, 5.6
def le(f, sr=SR, c=1):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-f", "f32le", "-ar", str(sr), "-ac", str(c), "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, "<f4").astype(float); return x.reshape(-1, c).T if c > 1 else x
db = lambda v: 10 ** (v / 20)
class Mesa:
    def __init__(s): s.x = np.zeros((2, N + SR * 3))
    def poe(s, y, t, vol=0., pan=0.):
        y = np.asarray(y); y = g.pan(y, pan) if y.ndim == 1 else y; i = int(t * SR)
        if i < 0: y, i = y[:, -i:], 0
        y = y[:, :s.x.shape[1] - i]; s.x[:, i:i + y.shape[1]] += y * db(vol)
def rampa(x, a=.01, b=.05):
    n = x.shape[-1]; i, j = min(int(a * SR), n // 2), min(int(b * SR), n // 2); e = np.ones(n); e[:i] = np.linspace(0, 1, i); e[n - j:] *= np.linspace(1, 0, j); return x * e
def nivel(x, alvo):                                               # volume médio do que soa, em dB
    p = np.abs(x).max(0) if x.ndim == 2 else np.abs(x); on = p > p.max() * .06
    return x * db(alvo) / np.sqrt((x[..., on] ** 2).mean())
env = lambda pts, n=N: np.interp(np.arange(n) / SR, *zip(*pts))
def ruido(n, curva, seed): return g.tone(np.random.default_rng(seed).standard_normal(n), curva)
sala = lambda y, sec=1.6, bright=5200, wet=.35: y + g.room(y, sec, bright, .02)[:, :y.shape[1]] * wet * np.sqrt((y ** 2).mean()) / (np.sqrt((g.room(y, sec, bright, .02) ** 2).mean()) + 1e-9)
cauda = lambda y, s=2.: np.pad(y, ((0, 0), (0, int(s * SR))))
VC = "Idiophones/Struck Idiophones/"; TB = "Membranophones/"
vc = lambda nome: g.sample("vcsl", nome)

# ---------------------------------------------------------------- vozes
def voz(f, alvo=-19, grave=0.):
    x = le(FAL + f + ".wav"); x = g.tone(x, [(60, -30), (95, -3), (180, grave), (700, 0), (2800, 2), (5200, 1), (7500, -2), (14000, 0)])
    x = nivel(rampa(x, .004, .04), alvo); return g.squeeze(np.stack([x, x]), .22, 2.2, .004, .09)
FALAS = {"n1": ("n1_2", 1.3), "n2": ("n2_2", 14.7), "n3": ("n3_0", CRAC + 1.15)}      # as vizinhas saem prontas de so_voz-antes.wav: as bocas de v3 já estão gravadas com aquelas tomadas

# ---------------------------------------------------------------- músicas de transição (composição da casa; violão gravado casa por casa)
S16 = 60 / 102 / 4
def som_violao(v, pos=(2.3, 1.7, 1.), wet=.6): return nasala(g.tone(v.som(), [(60, -8), (110, -2), (250, -3), (800, 1), (3500, 0), (9000, 4)]), pos, wet)
def abre():
    """A cortina abre: viola que sobe, triângulo e zabumba."""
    v = Violao(4.5, "aco", 5); t = .25
    for k, (s, c, f) in enumerate(((5, 0, .7), (4, 0, .6), (3, 2, .55), (2, 3, .6), (1, 2, .62), (1, 5, .7), (1, 10, .8))): v.nota(t + k * S16 * .82, s, c, f)
    v.batida(t + 8 * S16, {5: 0, 4: 0, 3: 2, 2: 3, 1: 2}, .85); y = nivel(som_violao(v), -21); o = Mesa(); o.poe(y, 0)
    x = vc(TB + "Struck Membranophones/Bass Drum 1/BDrumNew_hit_v3_rr2_Sum.wav"); o.poe(nivel(x[:SR], -20), t + 8 * S16, 0)
    x = vc(VC + "Triangles/Triangle3_Hit_v1_rr2_Mid.wav"); o.poe(nivel(x[:SR * 2], -31), t + 8 * S16, 0, .4)
    return o.x[:, :int(4.5 * SR)]
def noite():
    """A lua: violão de aço espaçado e gaita de longe."""
    v = Violao(11, "aco", 8)
    for t, notas in ((.3, ((6, 0, .5), (4, 2, .4), (3, 0, .38), (2, 0, .4), (1, 0, .42))), (3.0, ((6, 3, .5), (4, 0, .4), (3, 0, .36), (2, 3, .42))), (5.6, ((6, 0, .6), (5, 2, .5), (4, 2, .5), (1, 3, .4), (1, 2, .36))), (8.1, ((5, 3, .5), (3, 0, .4), (2, 1, .42), (2, 0, .36)))):
        for k, (s, c, f) in enumerate(notas): v.nota(t + k * .30, s, c, f)
    y = nivel(som_violao(v, wet=1.), -25); o = Mesa(); o.poe(y, 0)
    for t, n, s in ((1.8, 71, 1.5), (3.6, 67, 1.1), (4.75, 69, .9)): o.poe(g.tone(g.blow(n, .8, s, scoop=.9, attack=.12, tail=.3), [(200, -10), (600, 0), (2500, 0), (6000, -10)]) * .22, t, -4, -.35)
    return sala(o.x[:, :int(11 * SR)], 2.6, 4200, .5)
def descida():
    """Morro abaixo: baião abafado que vai crescendo e para de uma vez, no estalo."""
    b = 60 / 116 / 4; n = 48; v = Violao(n * b + .4, "aco", 13); o = Mesa()
    for i in range(n):
        t, f = .1 + i * b, .32 + .5 * i / n; ac = i % 16
        fr = {6: 0, 5: 2, 4: 2, 3: 0, 2: 0, 1: 0} if i < 32 else {6: None, 5: 0, 4: 2, 3: 0, 2: 1, 1: 0} if i < 40 else {6: None, 5: 2, 4: 1, 3: 2, 2: 0, 1: 2}
        if ac in (0, 3, 6, 8, 11, 14): v.nota(t, 6 if i < 32 else 5, fr[6] if i < 32 else fr[5], min(1, f + .2))
        if ac in (3, 6, 7, 11, 14, 15) and i > 7: v.batida(t, {k: q for k, q in fr.items() if q is not None and k < 5}, f, up=i % 2 == 1); v.solta(t + b * .8, (5, 4, 3, 2, 1), .02)
        elif i % 2 == 0: v.batida(t, {4: 0, 3: 0, 2: 0}, f * .7, how="x")
        if ac in (0, 3, 6, 8, 11, 14):
            x = vc(TB + f"Struck Membranophones/Bass Drum 1/BDrumNew_hit_v{2 if i < 24 else 3}_rr{1 + i % 2}_Sum.wav"); x = g.tone(x[:int(.5 * SR)], [(40, 0), (120, 1), (400, -6), (2000, -14)]); o.poe(nivel(rampa(x, .002, .3), -27 + 6 * i / n), t)
        if i % 2 == 0 and i > 15:
            x = vc(VC + f"Triangles/Triangle3_Hit{'' if i % 4 == 2 else 'FM'}_v2_rr{1 + i // 2 % 2}_Mid.wav"); x = x[:int((b * 1.8 if i % 4 == 2 else .07) * SR)]; o.poe(x / abs(x).max() * np.linspace(1, 0, len(x)) ** .7 * .045 * (.5 + i / n), t, 0, .35)
    v.solta(.1 + n * b, fast=.01)
    y = nivel(som_violao(v, wet=.5), -21) * env([(0, .5), (n * b, 1.)], int((n * b + .4) * SR))
    o.poe(y, 0); return o.x[:, :int((n * b + .1) * SR)], n * b + .1
def sorrateiro():
    """Na ponta do pé: náilon beliscado, duas notas de cada vez."""
    v = Violao(4, "nailon", 19)
    for k, (s, c) in enumerate(((5, 0), (4, 2), (5, 3), (4, 2), (5, 2), (4, 1), (5, 0))): t = .05 + k * .36; v.nota(t, s, c, .62); v.solta(t + .13, (6, 5, 4), .02)
    return nivel(som_violao(v, wet=.8), -23)
def fecha():
    """A cortina fecha: a mesma frase da abertura, descendo, e o tcham."""
    v = Violao(5, "aco", 23); t = .1
    for k, (s, c, f) in enumerate(((1, 5, .75), (1, 2, .65), (2, 3, .62), (2, 0, .6), (3, 2, .6), (4, 4, .62))): v.nota(t + k * S16, s, c, f)
    for k, (q, f) in enumerate(((8, .8), (11, .95))): v.batida(t + q * S16, {5: 0, 4: 0, 3: 2, 2: 3, 1: 2}, f); k or v.solta(t + 10 * S16, fast=.02)
    o = Mesa(); o.poe(nivel(som_violao(v), -20), 0)
    for q, f in ((8, -22), (11, -18)): o.poe(nivel(vc(TB + "Struck Membranophones/Bass Drum 1/BDrumNew_hit_v3_rr2_Sum.wav")[:SR], f), t + q * S16)
    x = vc(VC + "Cowbells/Cowbell1_Hit_v3_rr1_Mid.wav"); o.poe(nivel(x[:int(.6 * SR)], -30), t + 11 * S16, 0, -.3); x = vc(VC + "Triangles/Triangle3_Hit_v1_rr2_Mid.wav"); o.poe(nivel(x[:SR * 2], -31), t + 11 * S16, 0, .4)
    return sala(o.x[:, :int(5 * SR)], 1.4, 6000, .25)

# ---------------------------------------------------------------- efeitos
def vento():
    n = N; base = np.stack([ruido(n, [(40, -30), (110, 0), (380, -2), (900, -14), (3000, -34)], s) for s in (1, 2)]); base /= abs(base).max()
    fino = np.stack([ruido(n, [(200, -40), (420, 0), (560, 0), (900, -30)], s) for s in (3, 4)]); fino /= abs(fino).max()
    w = np.interp(np.arange(n) / SR, np.arange(46), .55 + .45 * np.random.default_rng(6).random(46)); return base * w * .5 + fino * w ** 3 * .22
AGITA = ["Shaker, Large/LShaker_Shake1D_rr3_Mid.wav", "Shaker, Small/Mid_ShakerDouble_Down_rr1.wav", "Shaker, Small/Mid_ShakerDouble_Up_rr2.wav"]
def folhas(t0, t1, passo, vol):
    """Roçar de mato: grãos curtos de chiado, juntos a cada passada, com cabaça e chocalho gravados por baixo."""
    o = Mesa(); t = t0
    while t < t1:
        lado = r.choice([-1, 1]) * r.uniform(.2, .8)
        for _ in range(int(r.integers(9, 18))):
            d = r.uniform(.012, .06); x = ruido(int(d * SR), [(400, -30), (1800, -4), (4200, 0), (9000, -3), (15000, -12)], int(r.integers(1e9))); x *= np.hanning(len(x)); o.poe(x / (abs(x).max() + 1e-9) * r.uniform(.03, .16), t + abs(r.normal(0, .11)), vol, np.clip(lado + r.normal(0, .3), -1, 1))
        x = vc(VC + "Cabasa/Cabasa1_Rub_v2_rr1_Mid.wav") if r.random() < .3 else vc(VC + AGITA[int(r.integers(len(AGITA)))]); x = g.tone(x[:int(.3 * SR)], [(300, -30), (1500, -6), (5000, 0), (9000, -6)]); o.poe(nivel(rampa(x, .03, .2), -41), t, vol, lado)
        t += passo * r.uniform(.9, 1.12)
    return o.x
def estalo():
    """Galho seco: três quebradas quase juntas, de claves e chicote gravados, com o chiado da folha."""
    o = Mesa()
    for d, nome, f, v in ((0, "Claves/Claves1_Hit_v2_rr1_Mid.wav", .52, -13), (.028, "Slapstick/slapstick_rr1.wav", .9, -14), (.075, "Claves/Claves2_Hit_v2_rr1_Mid.wav", .40, -18), (.16, "Claves/Claves1_Hit_v2_rr1_Mid.wav", .7, -26)):
        x = vc(VC + nome); x = g.play(x, np.full(int(.22 * SR), f)); x = g.tone(x, [(80, -10), (300, 0), (1500, 2), (4000, 1), (12000, -6)]); o.poe(nivel(rampa(x * np.exp(-np.arange(len(x)) / (.045 * SR)), .0005, .05), v), .02 + d, 0, .1)
    for _ in range(40): d = r.uniform(.002, .02); x = ruido(int(d * SR) + 8, [(900, -20), (3000, 0), (9000, 0)], int(r.integers(1e9))); o.poe(x * np.hanning(len(x)) / abs(x).max() * r.uniform(.05, .3), .02 + abs(r.normal(0, .09)), -4, r.uniform(-.5, .5))
    return sala(o.x[:, :int(1.2 * SR)], .9, 5000, .25)
def zum(sec, sobe=True, vol=-20):
    n = int(sec * SR); x = np.stack([ruido(n, [(80, -30), (300, 0), (1400, 0), (5000, -18)], s) for s in (21, 22)]); e = np.sin(np.linspace(0, math_pi, n)) ** 2.2; return nivel(x * e, vol)
math_pi = np.pi
def povo(sec):
    """Conversa de calçada, sem palavra que se entenda: as mesmas vozes livres, umas por cima das outras."""
    import glob
    o = Mesa(); fs = sorted(glob.glob("@OBRA@/pov/*.wav")); q = np.random.default_rng(2)
    X = [le(f) for f in fs]
    for x in X:
        t = q.uniform(0, 1.5); p = q.uniform(-.9, .9)
        while t < sec: o.poe(g.tone(nivel(x, -30), [(120, -20), (250, 0), (1400, -2), (3000, -14), (6000, -30)]), t, q.uniform(-6, 0), p); t += len(x) / SR + q.uniform(.4, 2.5)
    return o.x[:, :int(sec * SR)]

if __name__ == "__main__":
    M = Mesa(); V = Mesa(); MUS = Mesa(); t0 = lambda t: t
    out = "@OBRA@/som/"
    # vozes
    fa = {"t": np.arange(0, DUR, 1 / 96), "z": 0, "e": 0}
    for k, (f, t) in FALAS.items():
        y = voz(f, -20.5 if k[0] == "n" else -20, 1.5 if k[0] == "n" else 0); y = sala(cauda(y, .8), .5 if k[0] == "n" else .8, 6500, .10 if k[0] == "n" else .16); V.poe(y, t, 0) if k[0] == "n" else V.x.__iadd__(0)
        if k[0] != "n":
            p = -.28 if k[0] == "z" else .28; m = y.mean(0); V.poe(m, t, 0, p)
            e = g.follow(m, .012, .05); e = np.interp(fa["t"] - t, np.arange(len(m)) / SR, e, 0, 0); e = e / e.max(); fa[k[0]] = fa[k[0]] + np.clip(e * 2.4, 0, 1)
    antes = le("som/so_voz-antes.wav", c=2); i = int(30.2 * SR); V.x[:, i:antes.shape[1]] += antes[:, i:]
    # músicas
    pecas = {"1-abre-a-cortina": abre(), "2-noite-de-lua": noite(), "4-na-ponta-do-pe": sorrateiro(), "5-fecha-a-cortina": fecha()}
    d, ds = descida(); pecas["3-morro-abaixo"] = d
    MUS.poe(pecas["1-abre-a-cortina"], .0, -2); MUS.poe(pecas["2-noite-de-lua"] * env([(0, 1), (5.2, 1), (6., .45), (8.5, .5), (11, 0)], pecas["2-noite-de-lua"].shape[1]), 2.6, 0)
    MUS.poe(d, CRAC - ds, -3); MUS.poe(pecas["4-na-ponta-do-pe"], CRAC + 2.0, -1)
    tr = le("@REPO@/web/assets/tema.mp3", c=2)      # a trilha do menu, já aprovada: vem de longe, abafada, e abre na praça
    ini, sec = 9.4, 17.5; tr = tr[:, int(ini * SR):int((ini + sec) * SR)]; longe = g.tone(tr, [(60, -10), (200, 0), (600, -3), (1200, -14), (4000, -34)]); a = env([(0, 0), (2.8, .15), (5.6, 1), (sec, 1)], tr.shape[1])
    tr = nivel(tr, -22); longe = nivel(longe, -28); y = longe * (1 - a) + tr * a; y *= env([(0, 0), (1.2, .7), (4.8, 1), (6.7, 1), (7.6, .30), (16.2, .30), (17.3, 0)], y.shape[1]); MUS.poe(y, 23.2, 0)
    MUS.poe(pecas["5-fecha-a-cortina"], 39.75, -1)
    # efeitos
    w = vento(); M.x[:, :N] += w * env([(0, .5), (4, .8), (9.5, .9), (11, 1.2), (16, .9), (19, .35), (27, .25), (31, .12), (45, .06)]) * db(-13)
    gr = le(WEB + "ambience.mp3", c=2); gr = np.tile(gr, (1, 40))[:, :N]; M.x[:, :N] += nivel(gr, -38) * env([(0, .5), (10, .6), (16, 1.), (CRAC - .02, 1.3), (CRAC + .02, .0), (CRAC + 1.3, .0), (CRAC + 2.1, 1.1), (27, .8), (31, .35), (45, .2)])
    fg = le(WEB + "fogueira.mp3"); fg = np.tile(fg, 60)[:N]; M.x[:, :N] += g.pan(nivel(fg, -36), .1) * env([(0, .3), (3, 1), (6, .8), (9, .2), (10, 0), (45, 0)])
    M.poe(zum(1.5, vol=-33), .1); M.poe(zum(1.9, vol=-30), 9.2); M.poe(zum(2.2, vol=-32), 12.2)
    u = le(WEB + "uivo.mp3", c=2); u = nivel(u, -22.5); M.poe(sala(cauda(u, 3), 3.4, 4200, .55), UIVO - .1, 0)
    M.poe(g.tone(u, [(150, -14), (400, 0), (900, -4), (2000, -20)]), UIVO + 1.15, -17, -.5)      # o eco da serra
    ca = le(WEB + "coruja.mp3"); M.poe(nivel(ca, -30), 16.9, 0, .7)
    F_ = folhas(16.6, CRAC - .1, .36, -5) + folhas(CRAC + 3.2, 26.9, .30, -3); M.x += F_[:, :M.x.shape[1]]
    for a_, b_, p in ((16.8, CRAC - .1, .36), (CRAC + 3.25, 28.2, .30)):                         # passos: palma no cajón, bem surda
        t = a_; i = 0
        while t < b_: x = vc(VC + f"Cajon/Cajon_hit3_mp_rr{1 + i % 2}.wav"); x = g.tone(x[:int(.3 * SR)], [(40, -4), (90, 0), (300, -8), (1500, -26)]); M.poe(nivel(rampa(x, .002, .2), -29), t, 0, .15 * (-1) ** i); t += p; i += 1
    M.poe(estalo(), CRAC - .02, 4)
    pv = povo(17); M.poe(pv * env([(0, 0), (3, .4), (5.5, 1), (7.2, .4), (17, .25)], pv.shape[1]), 24.6, 0)
    # o bicho se ofende: um uivo curto, fino, murchando
    i = int(.55 * SR); c = u.mean(0)[i:i + int(1.6 * SR)]; n = int(1.05 * SR); c = g.play(c, 1.42 - .55 * np.linspace(0, 1, n) ** 1.6); c = rampa(c, .05, .35); M.poe(sala(cauda(np.stack([nivel(c, -23)] * 2), 1.), .8, 5000, .2), 36.05)
    # mesa final: a música abre espaço para a fala
    fala = g.follow(V.x, .03, .35); duck = 1 - .5 * np.clip(fala / .06, 0, 1)
    X = (V.x + M.x * (1 - .25 * np.clip(fala / .06, 0, 1)) + MUS.x * duck)[:, :N]; X *= env([(0, 0), (.05, 1), (43.6, 1), (44.9, 0), (45, 0)])
    X = g.ceiling(X * 1.6, .89)
    import soundfile as sf
    sf.write(out + "mix.wav", X.T, SR); os.makedirs(out + "pecas", exist_ok=True)
    for k, p in pecas.items(): p = rampa(p, .005, .3); sf.write(out + f"pecas/{k}.wav", (p / abs(p).max() * .8).T, SR)
    sf.write(out + "so_voz.wav", V.x[:, :N].T, SR); print("pronto")
