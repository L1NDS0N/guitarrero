"""Alocação de VRAM, quantização e escrita de .TIM."""
import struct

import numpy as np
from PIL import Image

# Framebuffers ocupam x 0..511, y 0..479. Texturas: 16 páginas em x >= 512.
# CLUTs: faixa livre x 0..511, y 480..511.


def rgb555(c):
    r, g, b = (int(v) for v in c[:3])
    return 0x8000 | (r >> 3) | (g >> 3) << 5 | (b >> 3) << 10


class Vram:
    def __init__(self):
        self.pages = [{"x": 512 + 64 * (i % 8), "y": 256 * (i // 8), "bpp": 0, "shelves": [], "top": 0, "busy": np.zeros((256, 64), bool)}
                      for i in range(16)]
        self.clut4 = 0              # 32 CLUTs de 16 cores por linha, linhas 480..487
        self.clut8 = 0              # 2 CLUTs de 256 cores por linha, linhas 488..511
        self.items = []             # (nome, dict)
        self.tims = {}

    def _gap(self, w, h, shapes):
        """Para os miúdos de 4 bits: o primeiro buraco que sirva, até no meio das prateleiras."""
        for ww, rows in sorted(shapes, key=lambda s: s[0] * s[1]):
            for p in reversed(self.pages):
                f = np.pad((~p["busy"][:255]).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
                ys, xs = np.nonzero(f[rows:, ww:] - f[:-rows, ww:] - f[rows:, :-ww] + f[:-rows, :-ww] == ww * rows)
                ok = xs * 4 + w < 256
                if ok.any():
                    p["bpp"] = p["bpp"] or 4
                    return p, int(xs[ok][0]) * 4, int(ys[ok][0]), ww * 4, rows
        raise SystemExit(f"VRAM cheia: não coube {w}x{h}")

    def _alloc(self, w, h, bpp):
        maxw, al = (252, 4) if bpp == 4 else (128, 2)
        aw = (w + al - 1) // al * al
        if aw > maxw or h > 254:
            raise SystemExit(f"sprite {w}x{h} grande demais")
        for p in self.pages:
            if p["bpp"] not in (0, bpp):
                continue
            for s in p["shelves"]:
                if s["h"] >= h and s["h"] <= h * 1.4 + 4 and s["x"] + aw <= maxw:
                    u, s["x"] = s["x"], s["x"] + aw
                    return p, u, s["y"], aw
            if p["top"] + h <= 255:
                p["bpp"] = bpp
                p["shelves"].append({"y": p["top"], "h": h, "x": aw})
                y, p["top"] = p["top"], p["top"] + h
                return p, 0, y, aw
        raise SystemExit(f"VRAM cheia: não coube {w}x{h} de {bpp} bits; páginas: {[(q['bpp'], q['top']) for q in self.pages]}")

    def _clut(self, bpp):
        if bpp == 4:
            i, self.clut4 = self.clut4, self.clut4 + 1
            assert i < 256, "CLUTs de 16 cores esgotadas"
            return (i % 32) * 16, 480 + i // 32
        i, self.clut8 = self.clut8, self.clut8 + 1
        assert i < 48, "CLUTs de 256 cores esgotadas"
        return (i % 2) * 256, 488 + i // 2

    def add_indexed(self, name, idx, pal, bpp, small=False):
        """idx: matriz uint8; pal: lista de u16 (índice 0 = transparente)."""
        h, w = idx.shape
        al = 4 if bpp == 4 else 2
        gw = w + 1 if bpp == 4 and w < 252 else w   # coluna e linha vazias: a vizinha não vaza na borda
        r0, w0, top = min(h + (bpp == 4), 254), (gw + al - 1) // al, 63 if bpp == 4 else 64
        # O DMA do SDK só envia blocos de 32 pixels de 16 bits: procura o retângulo de menor área.
        shapes = [(a, b) for a in range(w0, max(w0, min(w0 + 8, top)) + 1) for b in range(r0, r0 + 32) if a * b % 32 == 0]
        if small:
            p, u, v, aw, rows = self._gap(w, h, shapes)
            ww = aw // al
        else:
            _, ww, rows = min((a * b, a, b) for a, b in shapes)
            p, u, v, aw = self._alloc(ww * al, rows, bpp)
        p["busy"][v:v + rows, u // al:u // al + ww] = True
        cx, cy = self._clut(bpp)
        full = np.zeros((rows, aw), np.uint8)
        full[:h, :w] = idx
        data = (full[:, ::2] | full[:, 1::2] << 4).tobytes() if bpp == 4 else full.tobytes()
        n = 16 if bpp == 4 else 256
        pal = (list(pal) + [0] * n)[:n]
        px = p["x"] + u // (4 if bpp == 4 else 2)
        self.tims[name] = (struct.pack("<II", 0x10, 8 | (bpp == 8))
                           + struct.pack("<I4H", 12 + n * 2, cx, cy, n, 1) + struct.pack(f"<{n}H", *pal)
                           + struct.pack("<I4H", 12 + len(data), px, p["y"] + v, ww, rows) + data)
        it = {"u": u, "v": v, "w": w, "h": h, "clut": cy << 6 | cx >> 4,
              "tpage": (0 if bpp == 4 else 1) << 7 | (p["y"] >> 8) << 4 | p["x"] >> 6}
        self.items.append((name, it))
        return it

    def alias(self, name, base, pal):
        """Mesmos pixels com outra paleta de 16 cores (o TIM repete as primeiras linhas da base)."""
        it = dict(next(i for n, i in self.items if n == base))
        cx, cy = self._clut(4)
        pal = (list(pal) + [0] * 16)[:16]
        src = self.tims[base]
        clen = struct.unpack_from("<I", src, 8)[0]
        x, y, ww = struct.unpack_from("<3H", src, 8 + clen + 4)
        rows = 1
        while ww * rows % 32:
            rows += 1
        self.tims[name] = (struct.pack("<II", 0x10, 8) + struct.pack("<I4H", 44, cx, cy, 16, 1)
                           + struct.pack("<16H", *pal)
                           + struct.pack("<I4H", 12 + ww * rows * 2, x, y, ww, rows)
                           + src[8 + clen + 12:8 + clen + 12 + ww * rows * 2])
        it["clut"] = cy << 6 | cx >> 4
        self.items.append((name, it))

    def add(self, name, img, bpp=4, additive=False, dither=False, small=False):
        """Quantiza uma imagem RGBA. additive: preto vira transparente."""
        a = np.asarray(img.convert("RGBA")).astype(int)
        rgb, al = a[..., :3], a[..., 3]
        if additive:
            rgb = rgb * al[..., None] // 255
            mask = rgb.max(-1) >= 12
        else:
            mask = al >= 128
        n = 15 if bpp == 4 else 255
        idx = np.zeros(mask.shape, np.uint8)
        pal = [0]
        if mask.any():
            px = Image.fromarray(rgb[mask].astype(np.uint8)[None])
            q = px.quantize(n, method=Image.Quantize.MEDIANCUT, kmeans=2, dither=Image.Dither.NONE)
            if dither:                   # difusão de erro: 15 cores parecem muito mais
                full = np.where(mask[..., None], rgb, rgb[mask].mean(0).astype(int)).astype(np.uint8)
                pi = Image.new("P", (1, 1))
                pi.putpalette((q.getpalette()[:n * 3] + q.getpalette()[:3] * n)[:768])
                m = np.asarray(Image.fromarray(full).quantize(palette=pi, dither=Image.Dither.FLOYDSTEINBERG)) % n
                idx[mask] = m[mask] + 1
            else:
                idx[mask] = np.asarray(q)[0] + 1
            p = q.getpalette()
            pal += [rgb555(p[i * 3:i * 3 + 3]) for i in range(min(n, len(p) // 3))]
        return self.add_indexed(name, idx, pal, bpp, small)
