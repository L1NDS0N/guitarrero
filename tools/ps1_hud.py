"""A HUD e a esteira do PS1: as peças da web e do Android (assets/raw/hud3d.webp e tools/hud_art.py) reduzidas para 512x240 e 15 ou 255 cores.

Vai dentro do GUITAR.EXE (build/gen/hud_gen.c), e não no TEX.PAK: esse é também o cenário da web e do Android, com cada desenho no seu lugar.
Na VRAM, entra nos buracos e por cima da HUD antiga (GONE), que ficou no TEX.PAK só para não mudar o cenário deles.
Os pinos, os alvos e a tábua da esteira (assets/raw/ps1_board.webp, de ps1_board.py) vão do mesmo jeito, por cima dos antigos.
Folha de conferência: build/gen/hud_sheet.png. Quem chama é o generate_assets.py. Mudou aqui, rode tools/build_molde.sh.
"""
import json
import math
import struct

import numpy as np
from PIL import Image, ImageDraw

import hud_art as art
from common import ROOT
from tim import Vram

GONE = ("SIGN", "METER", "BOTTLE", "GLASS", "ROTULO", "BICA", "WOOD", "FRET", "GEM_SP", "HOPO_SP",
        *(f"{n}{i}" for n in ("GEM", "HOPO", "STARGEM", "TARGET", "TARGET_ON") for i in range(6)))
RAW = json.loads((ROOT / "assets/raw/hud3d.json").read_text())
BOARD = json.loads((ROOT / "assets/raw/ps1_board.json").read_text())
BOARD_SHEET = Image.open(ROOT / "assets/raw/ps1_board.webp").convert("RGBA")
PINS = json.loads((ROOT / "assets/raw/ps1_pins.json").read_text())
PINS_SHEET = Image.open(ROOT / "assets/raw/ps1_pins.webp").convert("RGBA")
SHEET = Image.open(ROOT / "assets/raw/hud3d.webp").convert("RGBA")
# Cada conjunto: pontos da tela por ponto da folha (o pixel é estreito: 1,6 na horizontal) e o ponto da folha que é a origem no jogo
SETS = {"S": (.255, .170, (280, 262.1)), "J": (.262, .1637, (220, 155.7)), "Z": (.270, .1688, (290, 460))}
K = art.HD


def shrink(im, w, h, box=None, crisp=.35):
    """Reduz com o alfa pré-multiplicado e devolve um pouco do contorno que a redução come."""
    a = np.asarray(im).astype(np.float32)
    a[..., :3] *= a[..., 3:] / 255
    o = np.stack([np.asarray(Image.fromarray(a[..., i]).resize((w, h), Image.Resampling.HAMMING, box)) for i in range(4)], -1)
    al = o[..., 3:].clip(0, 255)
    rgb = o[..., :3] / np.maximum(al, 1) * 255
    q = np.pad(rgb, ((1, 1), (1, 1), (0, 0)), "edge")
    soft = sum(q[i:i + h, j:j + w] for i in range(3) for j in range(3)) / 9
    rgb = rgb + (rgb - soft) * crisp
    return Image.fromarray(np.concatenate([rgb.clip(0, 255), al], -1).astype(np.uint8), "RGBA")


def layers(kind, *names):
    """Empilha camadas do mesmo conjunto; devolve a imagem reduzida e o canto dela, em pontos da tela, contado da origem."""
    sx, sy, (ox, oy) = SETS[kind]
    rects = [(*RAW["at"][n], *RAW["pos"][n]) for n in names]
    x0, y0 = min(r[0] for r in rects), min(r[1] for r in rects)
    x1, y1 = max(r[0] + r[4] for r in rects), max(r[1] + r[5] for r in rects)
    px0, py0 = math.floor((x0 - ox) * sx), math.floor((y0 - oy) * sy)
    px1, py1 = math.ceil((x1 - ox) * sx), math.ceil((y1 - oy) * sy)
    L, T = px0 / sx + ox, py0 / sy + oy                          # a grade de pontos da tela, medida na folha
    pad = 8
    big = Image.new("RGBA", (int(x1 - x0) + 2 * pad, int(y1 - y0) + 2 * pad))
    for ax, ay, u, v, w, h in rects:
        big.alpha_composite(SHEET.crop((u, v, u + w, v + h)), (ax - x0 + pad, ay - y0 + pad))
    w, h = px1 - px0, py1 - py0
    box = [L - x0 + pad, T - y0 + pad, L - x0 + pad + w / sx, T - y0 + pad + h / sy]
    box = [max(0, box[0]), max(0, box[1]), min(big.width, box[2]), min(big.height, box[3])]
    return shrink(big, w, h, box), (px0, py0)


def mark(kind, name):
    sx, sy, (ox, oy) = SETS[kind]
    x, y = RAW["marks"][kind][name]
    return round((x - ox) * sx), round((y - oy) * sy)


# ---------------------------------------------------------------- madeira talhada, medida em linhas da tela (largura / 1,6)
def base():
    """Pé da balança: o leque de cores é maior que o da web, para se ler de relance."""
    w, h = 60, 34
    body = art.mask(w, h, lambda d, k: d.polygon([(7 * k, 1.5 * k), ((w - 7) * k, 1.5 * k), ((w - 1) * k, (h - 2) * k), (k, (h - 2) * k)], fill=255))
    rails = art.mask(w, h, lambda d, k: [d.rectangle((5 * k, .5 * k, (w - 5) * k, 4 * k), fill=255), d.rectangle((0, (h - 4) * k, w * k, h * k), fill=255)])
    cx, cy = w / 2, h - 4

    def ring(r, a0=180, a1=360):
        return art.mask(w, h, lambda d, k: d.pieslice(((cx - r) * k, (cy - r) * k, (cx + r) * k, (cy + r) * k), a0, a1, fill=255))
    im = art.carve(body, (176, 34, 24), 1.4, [(ring(24), -2, (150, 92, 50)), (ring(22.4), 3, (238, 214, 168))]
                   + [(ring(21.6, a, b), 1, c) for a, b, c in ((180, 238.5, (200, 34, 24)), (241.5, 291, (240, 180, 40)), (294, 360, (40, 150, 60)))]
                   + [(ring(12.6), 1, (238, 214, 168))], 3, True)
    im.alpha_composite(art.carve(rails, (166, 96, 52), 1, (), 7, True))
    return shrink(im, 94, h)


def plate(w, h, seed, text=None):
    """Plaquinha de tábua com filete dourado; text: letreiro entalhado à direita."""
    u = round(w / 1.6)
    gild = art.mask(u, h, lambda d, k: d.rounded_rectangle((2 * k, 2 * k, (u - 2) * k, (h - 2) * k), 1.6 * k, outline=255, width=int(1.1 * k)))
    cuts = [(gild, 3, art.GOLD)]
    if text:
        cuts.append((art.words(u, h, (text, u * .70, h / 2 + .4, "g", 7.8)), 0, art.CREAM))
    return shrink(art.carve(art.plank(u, h, seed, .7), (104, 54, 30), 1.2, cuts, seed + 2, True), w, h)


def _box(name):
    x, y, w, h = RAW["pos"][name]
    return x, y, x + w, y + h


def lever(on):
    x, y, w, h = RAW["pos"]["Z_LEVER"]
    ax, ay = RAW["at"]["Z_LEVER"]
    mx, my = RAW["marks"]["Z"]["lever"]
    big = Image.new("RGBA", (160, 160))
    big.paste(SHEET.crop((x, y, x + w, y + h)), (round(80 + ax - mx), round(80 + ay - my)))
    if on:
        big = big.rotate(math.degrees(2.35), Image.Resampling.BICUBIC, center=(80, 80))
    sx, sy, _ = SETS["Z"]
    im = shrink(big, round(160 * sx), round(160 * sy))
    b = im.getchannel("A").point(lambda v: 255 * (v > 100)).getbbox()
    m = mark("Z", "lever")
    return im.crop(b), (m[0] - round(80 * sx) + b[0], m[1] - round(80 * sy) + b[1])


def bottle():
    """Garrafa vazia: o vidro por cima do escuro. A cachaça é polígono, somado por cima."""
    im, at = layers("Z", "Z_GLASS")
    a = np.asarray(im).astype(float)
    k = a[..., 3:] / 255
    rgb = a[..., :3] * k * 1.25 + np.array([20, 34, 34]) * (1 - k)
    return Image.fromarray(np.dstack([rgb.clip(0, 255), (a[..., 3] > 40) * 255]).astype(np.uint8), "RGBA"), at


def night(name, tint=None):
    """Peça da praça com a luz da noite, como em hud_art.py; a janela acesa não perde a luz e a plateia escurece para baixo."""
    a = np.asarray(SHEET.crop(_box(name))).astype(float)
    if tint:
        hot = ((a[..., 0] - 205) / 40).clip(0, 1)[..., None] if "HOUSE" in name else 0
        a[..., :3] *= np.array(tint) * (1 - hot) + hot
    else:
        a[..., :3] *= (1.12 - .66 * np.linspace(0, 1, a.shape[0]) ** 1.3)[:, None, None]
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def pieces():
    """nome -> (imagem, canto, opções de cor)"""
    big = {"bpp": 8}
    out = {}
    wood = art.pieces()
    # balança
    out["BASE"] = base(), (-47, 3), big
    for i in range(4):
        out[f"COCK{i}"] = *layers("S", f"S_COCK{i}"), {}
    for i in range(4):
        out[f"LOG{i}"] = *layers("S", f"S_LOG{i}"), {}
    out["PLATE0"] = *layers("S", "S_PLATE0"), {}
    out["PLATE1"] = *layers("S", "S_PLATE1"), {}
    out["BEAM"] = *layers("S", "S_BEAM"), {}
    out["STUD"] = shrink(wood["STUD"], 8, 5), (0, 0), {}
    # botija, placas e medalhão
    out["POT"] = *layers("J", "J_POT"), {"dither": True}
    for i in range(1, 6):
        out[f"GOLD{i}"] = *layers("J", f"J_GOLD{i}"), {}
    for i in range(2):
        out[f"COIN{i}"] = shrink(SHEET.crop(_box(f"J_COIN{(0, 2)[i]}")).point(lambda v: min(255, v * 7 // 4)), 12, (8, 6)[i]), (0, 0), {}
    out["SCORE"] = plate(94, 17, 3), (0, 0), {}
    out["ROW"] = plate(94, 17, 8, "SEGUIDAS"), (0, 0), {}
    out["WHEEL"] = shrink(wood["WHEEL"], 58, 36), (0, 0), {}
    # verga e moldura da barra
    out["LINTEL"] = shrink(wood["LINTEL"], 96, 20, (0, 2, 384, 124)), (0, 0), {}
    f = wood["FRAME"]
    out["FRAME"] = shrink(f, 72, 19, (0, 0, f.width, 27 * K)), (0, 0), {}
    out["DALE"] = shrink(wood["DALE"], 52, 17), (0, 0), {}
    # Seu Zé no trapézio
    out["ZE"] = *layers("Z", "Z_STILL", "Z_BODY"), big
    out["LEG"] = *layers("Z", "Z_LEG"), {}
    for i in range(6):
        out[f"HEAD{i}"] = *layers("Z", f"Z_HEAD{i}"), {}
    for i in range(4):
        out[f"ARM{i}"] = *layers("Z", f"Z_ARM{i}"), {}
    for i in range(2):
        out[f"LEVER{i}"] = *lever(i), {}
    out["FLASK"] = *bottle(), {}
    lit, at = layers("Z", "Z_LIT")
    out["LIT"] = lit, at, {"additive": True}
    # cortina
    for n in ("CURTAIN", "HEM"):                                   # duas pregas em 32 pontos e mais dois de cada lado: esticado, o vizinho não vaza
        im = wood[n]
        wide = Image.new("RGBA", (im.width * 2, im.height))
        wide.paste(im, (0, 0)); wide.paste(im, (im.width, 0))
        e = im.width / 16
        out[n] = shrink(wide.crop((round(im.width / 2 - e), 0, round(im.width * 1.5 + e), im.height)), 36, 8), (0, 0), {}
    return out


def board():
    """A esteira. Os pinos têm uma versão menor (_S) para longe: o console não suaviza a redução, e a gravura cintilaria."""
    out = {}
    for n, (x, y, w, h) in BOARD.items():
        im = BOARD_SHEET.crop((x, y, x + w, y + h))
        if n == "DECK":                                            # quatro fileiras de 32 linhas; emenda nela mesma, sem borda vazia
            out[n] = shrink(im, 224, 128, crisp=.5), (0, 0), {"dither": True, "snug": True}
        elif n == "RAIL":
            a = np.asarray(shrink(im, 16, 32, crisp=.2))
            out[n] = Image.fromarray(np.concatenate([a, a])), (0, 0), {"snug": True}
        elif n.startswith("WAVE"):
            out[n] = shrink(im, 47, 23), (0, 0), {"additive": True}
        else:
            out[n] = shrink(im, 47, 23, crisp=.6), (0, 0), {}
            if not n.startswith("TARGET"):
                out[n + "_S"] = shrink(im, 23, 11, crisp=.4), (0, 0), {}
    brass = [(120, 70, 30), (255, 226, 164), (240, 186, 104), (186, 118, 54), (138, 80, 34), (70, 38, 18), (24, 12, 8), (14, 7, 6)]
    fret = np.repeat(np.array(brass, np.uint8)[:, None], 32, 1)    # traste de latão, do fundo para a frente: fio de luz, corpo e sombra
    out["FRET"] = Image.fromarray(fret), (0, 0), {"snug": True}
    return out


def plaza():
    """A praça da entrada: a tolda, a plateia e o casario."""
    out = {}
    tent = night("T_TENT", (.80, .72, .70))
    for i, (w, h, a, b) in enumerate(((176, 48, 0, 9), (128, 38, 9, 20), (128, 50, 20, 32))):       # em partes (32 avos da altura): cabem nos buracos,
        out[f"TENT{i}"] = shrink(tent, w, h, (0, tent.height * a // 32, tent.width, tent.height * b // 32)), (0, 0), {}   # e o console não desenha nada com mais de 511 linhas
    for i in range(3):
        out[f"CROWD{i}"] = shrink(night(f"T_CROWD{i}"), 40, 48), (0, 0), {}
    for i in range(4):
        out[f"HOUSE{i}"] = shrink(night(f"T_HOUSE{i}", (.62, .60, .72)), 64, 38), (0, 0), {}
    return out


# ---------------------------------------------------------------- VRAM
class Hole:
    """Os lugares livres da VRAM depois da arte do jogo, com os da HUD antiga."""

    def __init__(self, V):
        self.V = V
        self.busy = [p["busy"].copy() for p in V.pages]
        for n in GONE:
            t = V.tims[n]
            clen = struct.unpack_from("<I", t, 8)[0]
            x, y, w, h = struct.unpack_from("<4H", t, 8 + clen + 4)
            i = (x - 512) // 64 + y // 256 * 8
            self.busy[i][y % 256:y % 256 + h, x % 64:x % 64 + w] = False
        self.used = 0
        self.free8 = [(i % 2 * 256, 488 + i // 2) for i in range(V.clut8, 48)]
        self.free4 = [(i % 32 * 16, 480 + i // 32) for i in range(V.clut4, 256)]

    def clut(self, bpp):
        if bpp == 8:
            return self.free8.pop(0)
        if not self.free4:                                         # acabaram: uma de 256 cores vira dezesseis de 16
            x, y = self.free8.pop()
            self.free4 = [(x + 16 * i, y) for i in range(16)]
        return self.free4.pop(0)

    def put(self, idx, bpp, snug=False):
        h, w = idx.shape
        al = 4 if bpp == 4 else 2
        w0, r0 = (w + (not snug) + al - 1) // al, h + (not snug)   # coluna e linha vazias: a vizinha não vaza na borda; snug: ladrilho, sem elas
        shapes = sorted(((a, b) for a in range(w0, min(w0 + 8, 64) + 1) for b in range(r0, r0 + 32) if a * b % 32 == 0), key=lambda s: s[0] * s[1])
        for ww, rows in shapes:                                    # o DMA do SDK só envia blocos de 32 pixels de 16 bits
            best = None
            for i, b in enumerate(self.busy):
                f = np.pad((~b[:255]).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
                if rows > 255:
                    continue
                ys, xs = np.nonzero(f[rows:, ww:] - f[:-rows, ww:] - f[rows:, :-ww] + f[:-rows, :-ww] == ww * rows)
                ok = xs * al + w < 256
                if ok.any():                                       # o mais apertado: encosta em mais gente
                    pad = np.pad(b[:255], 1, constant_values=True)
                    for y, x in list(zip(ys[ok], xs[ok]))[::7][:60] + [(ys[ok][0], xs[ok][0])]:
                        touch = pad[y + 1:y + 1 + rows, x].sum() + pad[y + 1:y + 1 + rows, x + ww + 1].sum() + pad[y, x + 1:x + 1 + ww].sum() + pad[y + rows + 1, x + 1:x + 1 + ww].sum()
                        if best is None or touch > best[0]:
                            best = touch, i, int(x), int(y)
            if best:
                _, i, x, y = best
                self.busy[i][y:y + rows, x:x + ww] = True
                self.used += ww * rows * 2
                p = self.V.pages[i]
                full = np.zeros((rows, ww * al), np.uint8)
                full[:h, :w] = idx
                data = (full[:, ::2] | full[:, 1::2] << 4).tobytes() if bpp == 4 else full.tobytes()
                return p, x, y, ww, rows, data
        raise SystemExit(f"VRAM cheia: não coube {w}x{h} da HUD")


def colors(name, im, kw):
    """A peça em cores contadas: (pontos, paleta completa, bits)."""
    q, got = Vram(), {}                                            # só para reduzir as cores do mesmo jeito
    q.add_indexed = lambda n, idx, pal, bpp, small=False: got.update(idx=idx, pal=pal, bpp=bpp)
    q.add(name, im, **kw)
    n = 16 if got["bpp"] == 4 else 256
    return got["idx"], (list(got["pal"]) + [0] * n)[:n], got["bpp"]


def tim(pal, bpp, cx, cy, x, y, ww, hh, data):
    n = len(pal)
    return (struct.pack("<II", 0x10, 8 | (bpp == 8)) + struct.pack("<I4H", 12 + n * 2, cx, cy, n, 1) + struct.pack(f"<{n}H", *pal)
            + struct.pack("<I4H", 12 + len(data), x, y, ww, hh) + data)


def skins(where):
    """Os botões da Barraca do Seu Zé (ps1_pins.py): cada jogo é um pacote que entra no lugar exato dos pinos e das ondas da casa."""
    out = []
    for k in range(len({n.split(".")[0] for n in PINS})):
        tims = []
        for i in range(6):
            for n, src in ((f"GEM{i}", f"GEM{i}"), (f"GEM_SP{i}", f"GEM_SP{i}"), (f"WAVE{i}", f"WAVE{i}"), (f"WAVE_SP{i}", f"WAVE{i}")):
                x, y, w, h = PINS[f"{k}.{src}"]
                im = PINS_SHEET.crop((x, y, x + w, y + h))
                for name, size, kw in ((n, (47, 23, .6), {}), (n + "_S", (23, 11, .4), {})) if n[0] == "G" else ((n, (47, 23, .35), {"additive": True}),):
                    idx, pal, bpp = colors(name, shrink(im, size[0], size[1], crisp=size[2]), kw)
                    px, py, ww, hh, cx, cy = where[name]
                    full = np.zeros((hh, ww * 4), np.uint8)
                    full[:idx.shape[0], :idx.shape[1]] = idx
                    assert bpp == 4
                    tims.append(tim(pal, 4, cx, cy, px, py, ww, hh, (full[:, ::2] | full[:, 1::2] << 4).tobytes()))
        out.append(b"TEXP" + struct.pack("<I", len(tims)) + b"".join(tims))
    print(f"  {len(out)} jogos de botões da Barraca: {sum(map(len, out)) // 1024} KB no executável")
    return out


def pack(V, todo):
    """Encaixa um grupo de peças na VRAM; devolve o pacote de .TIM e a linha de cada peça."""
    hole, tims, rows, sheet, where = Hole(V), [], [], [], {}
    for name, (im, at, kw) in sorted(todo.items(), key=lambda r: -r[1][0].width * r[1][0].height * (2 if r[1][2].get("bpp") == 8 else 1)):
        im, kw = im.convert("RGBA"), dict(kw)
        snug = kw.pop("snug", False)
        idx, pal, bpp = colors(name, im, kw)
        p, x, y, ww, hh, data = hole.put(idx, bpp, snug)
        cx, cy = hole.clut(bpp)
        where[name] = p["x"] + x, p["y"] + y, ww, hh, cx, cy
        tims.append(tim(pal, bpp, cx, cy, *where[name][:4], data))
        rows.append((name, x * (4 if bpp == 4 else 2), y, im.width, im.height, (bpp == 8) << 7 | (p["y"] >> 8) << 4 | p["x"] >> 6, cy << 6 | cx >> 4, *at))
        sheet.append((name, im))
    rows.sort(key=lambda r: list(todo).index(r[0]))
    pak = b"TEXP" + struct.pack("<I", len(tims)) + b"".join(tims)
    assert len(pak) % 4 == 0
    free = sum((~b).sum() for b in hole.busy) * 2 / 1024
    print(f"  {len(tims)} peças, {hole.used / 1024:.1f} KB de VRAM, sobram {free:.1f} KB, {len(hole.free4)} paletas de 16 cores e {len(hole.free8)} de 256; {len(pak) // 1024} KB no executável")
    return pak, rows, sheet, where


def build(V, outdir):
    """Dois pacotes no mesmo lugar da VRAM: a praça só aparece antes da música; com a cortina fechada, a HUD volta por cima."""
    print("  HUD e esteira do PS1, e praça da entrada:")
    pak, rows, sheet, where = pack(V, {**pieces(), **board()})
    pak2, rows2, sheet2, _ = pack(V, plaza())
    sets = skins(where)
    rows, sheet = rows + rows2, sheet + sheet2
    marks = [(f"{k}_{n.upper()}", *mark(k, n)) for k, ns in MARKS.items() for n in ns]
    H = ["// Gerado por tools/ps1_hud.py. Não edite.", "#pragma once", '#include "assets_gen.h"',
         "typedef struct { Sprite s; int8_t x, y; } HudSpr;      // x, y: canto do desenho, contado da origem do conjunto", "enum {"]
    H += [f"\tH_{r[0]}," for r in rows] + ["\tH_COUNT", "};", "extern const HudSpr hud_spr[H_COUNT];", "extern const uint32_t hud_pak[], plaza_pak[];",
          f"#define PIN_SETS {len(sets)}", "extern const uint32_t *const pin_paks[PIN_SETS];"]
    H += [f"#define M_{n}_X {x}\n#define M_{n}_Y {y}" for n, x, y in marks]
    (outdir / "hud_gen.h").write_text("\n".join(H) + "\n")
    C = ['#include "hud_gen.h"', "const HudSpr hud_spr[H_COUNT] = {"]
    C += [f"\t{{{{{u}, {v}, {w}, {h}, 0x{t:x}, 0x{c:x}}}, {ax}, {ay}}}, // {n}" for n, u, v, w, h, t, c, ax, ay in rows]
    for name, p in (("hud_pak", pak), ("plaza_pak", pak2), *((f"pins{i}", p) for i, p in enumerate(sets))):
        words = struct.unpack(f"<{len(p) // 4}I", p)
        C += ["};", f"const uint32_t {name}[] = {{"] + ["\t" + ", ".join(f"0x{w:x}" for w in words[i:i + 16]) + "," for i in range(0, len(words), 16)]
    (outdir / "hud_gen.c").write_text("\n".join(C + ["};", "const uint32_t *const pin_paks[PIN_SETS] = {" + ", ".join(f"pins{i}" for i in range(len(sets))) + "};"]) + "\n")

    im, x, y, row = Image.new("RGBA", (640, 1100), (54, 60, 84, 255)), 0, 0, 0
    for _, s in sheet:
        if x + s.width > 640:
            x, y, row = 0, y + row + 4, 0
        im.alpha_composite(s, (x, y))
        x, row = x + s.width + 4, max(row, s.height)
    im.crop((0, 0, 640, y + row)).resize((1280, (y + row) * 16 // 5), Image.Resampling.NEAREST).save(outdir / "hud_sheet.png")


MARKS = {"S": ["log", "log_x", "log_z", "fire"], "Z": ["rope0", "rope1", "knee", "leg0", "leg1", "neck", "spout", "bottom", "full", "fire", "hand0", "hand1", "hand2", "hand3"]}
