#!/usr/bin/env python3
"""Moldura da câmera dos gestos (#242): um folheto de cordel pendurado num prego, com a cercadura em xilogravura e o meio vazado para a imagem.
À mão: python3 tools/moldura.py [prova.png]  ->  web/assets/moldura.webp. As medidas são as de MOLD em web/js/maos.js e em Quadro.java."""
import math, random, sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops

W, H, EDGE, TOP = 146, 82, 9, 17                             # a imagem, a beirada de papel e o alto, com o prego e o barbante
S, OUT = 15, 3                                              # pontos por medida ao desenhar e no arquivo
INK, RED, PAPER, GOLD = (42, 21, 16), (163, 42, 22), (240, 219, 172), (201, 134, 44)
rnd = random.Random(242)


def shade(size, step, low, high):
    """Mancha suave, para o papel não ser liso."""
    small = Image.new('L', (max(2, size[0] // step), max(2, size[1] // step)))
    small.putdata([rnd.randint(low, high) for _ in range(small.width * small.height)])
    return small.resize(size, Image.BICUBIC)


def main():
    w, h = (W + 2 * EDGE) * S, (H + 2 * EDGE + TOP) * S
    x0, y0, x1, y1 = EDGE * S, (EDGE + TOP) * S, (EDGE + W) * S, (EDGE + TOP + H) * S
    ox0, oy0, ox1, oy1 = 1.2 * S, (TOP + 1.2) * S, w - 1.2 * S, h - 1.2 * S
    full = Image.new('RGBA', (w, h))

    nail = (w / 2, 3.4 * S)

    # papel com a beira picotada
    edge, step = [], 3.2 * S
    def run(ax, ay, bx, by, nx, ny):
        n = max(1, round(math.hypot(bx - ax, by - ay) / step))
        for i in range(n):
            for part, out in ((0, 0), (.5, .75)):
                t = (i + part) / n
                edge.append((ax + (bx - ax) * t + nx * out * S + rnd.uniform(-.1, .1) * S, ay + (by - ay) * t + ny * out * S + rnd.uniform(-.1, .1) * S))
    run(ox0, oy0, ox1, oy0, 0, -1); run(ox1, oy0, ox1, oy1, 1, 0); run(ox1, oy1, ox0, oy1, 0, 1); run(ox0, oy1, ox0, oy0, -1, 0)
    mask = Image.new('L', (w, h)); ImageDraw.Draw(mask).polygon(edge, fill=255)
    dark = Image.new('RGBA', (w, h), INK + (255,)); fat = mask.filter(ImageFilter.MaxFilter(int(.55 * S) * 2 + 1)); full.paste(dark, (0, 0), fat)
    tone = ImageChops.add(shade((w, h), 5 * S, 0, 60), shade((w, h), S, 0, 22), 1, -36)
    paper = Image.composite(Image.new('RGB', (w, h), (252, 236, 200)), Image.new('RGB', (w, h), (222, 192, 138)), tone.point(lambda v: min(255, v * 4 + 60)))
    p = ImageDraw.Draw(paper)

    # cercadura talhada: triângulos em pé e deitados, com um risco entre eles, como a de um folheto
    band0, band1 = 1.9 * S, 6.5 * S
    def teeth(ax, ay, bx, by, nx, ny):
        n = round(math.hypot(bx - ax, by - ay) / (4.6 * S))
        ux, uy = (bx - ax) / n, (by - ay) / n
        for i in range(n):
            px, py = ax + ux * i, ay + uy * i
            def at(t, deep):
                return (px + ux * t + nx * deep + rnd.uniform(-.07, .07) * S, py + uy * t + ny * deep + rnd.uniform(-.07, .07) * S)
            p.polygon([at(.06, 0), at(.94, 0), at(.5, 3.1 * S)], fill=INK)
            p.polygon([at(.34, .7 * S), at(.66, .7 * S), at(.5, 1.8 * S)], fill=(236, 212, 162))
            p.ellipse([at(1, 2.9 * S)[0] - .62 * S, at(1, 2.9 * S)[1] - .62 * S, at(1, 2.9 * S)[0] + .62 * S, at(1, 2.9 * S)[1] + .62 * S], fill=RED)
    c = 8.4 * S                                              # o canto fica para a flor
    teeth(ox0 + c, oy0 + 1.3 * S, ox1 - c, oy0 + 1.3 * S, 0, 1); teeth(ox1 - c, oy1 - 1.3 * S, ox0 + c, oy1 - 1.3 * S, 0, -1)
    teeth(ox0 + 1.3 * S, oy1 - c, ox0 + 1.3 * S, oy0 + c, 1, 0); teeth(ox1 - 1.3 * S, oy0 + c, ox1 - 1.3 * S, oy1 - c, -1, 0)
    for cx, cy in ((ox0 + 4.6 * S, oy0 + 4.6 * S), (ox1 - 4.6 * S, oy0 + 4.6 * S), (ox0 + 4.6 * S, oy1 - 4.6 * S), (ox1 - 4.6 * S, oy1 - 4.6 * S)):      # um sol em cada canto
        for i in range(12):
            a = i * math.pi / 6
            p.polygon([(cx + math.cos(a - .2) * 1.9 * S, cy + math.sin(a - .2) * 1.9 * S), (cx + math.cos(a + .2) * 1.9 * S, cy + math.sin(a + .2) * 1.9 * S), (cx + math.cos(a) * 3.7 * S, cy + math.sin(a) * 3.7 * S)], fill=INK)
        p.ellipse([cx - 1.9 * S, cy - 1.9 * S, cx + 1.9 * S, cy + 1.9 * S], fill=INK)
        p.ellipse([cx - 1.35 * S, cy - 1.35 * S, cx + 1.35 * S, cy + 1.35 * S], fill=RED)
        p.ellipse([cx - .5 * S, cy - .5 * S, cx + .5 * S, cy + .5 * S], fill=PAPER)
    p.rectangle([x0 - 1.5 * S, y0 - 1.5 * S, x1 + 1.5 * S, y1 + 1.5 * S], fill=INK)
    p.rectangle([x0 - .85 * S, y0 - .85 * S, x1 + .85 * S, y1 + .85 * S], fill=GOLD)
    p.rectangle([x0 - .3 * S, y0 - .3 * S, x1 + .3 * S, y1 + .3 * S], fill=INK)
    full.paste(paper, (0, 0), mask)

    # barbante: do prego ao papel, torcido, por cima dele
    d = ImageDraw.Draw(full)
    for ex in (ox0 + 24 * S, ox1 - 24 * S):
        n = 60
        pts = [(nail[0] + (ex - nail[0]) * i / n, nail[1] + (oy0 + 2.4 * S - nail[1]) * i / n + math.sin(math.pi * i / n) * 0.9 * S) for i in range(n + 1)]
        d.line(pts, fill=(38, 20, 12, 255), width=int(1.7 * S), joint='curve')
        d.line(pts, fill=(198, 156, 92, 255), width=int(1.05 * S), joint='curve')
        for i in range(1, n, 1):
            (ax, ay), (bx, by) = pts[i - 1], pts[i]
            d.line([(ax, ay - 0.42 * S), (bx, by + 0.42 * S)], fill=(120, 80, 40, 255), width=int(0.22 * S))

    # os nós e o prego
    for ex in (ox0 + 24 * S, ox1 - 24 * S):
        y = oy0 + 2.6 * S
        d.ellipse([ex - 1.5 * S, y - 1.3 * S, ex + 1.5 * S, y + 1.3 * S], fill=INK + (255,)); d.ellipse([ex - 1.05 * S, y - .9 * S, ex + 1.05 * S, y + .9 * S], fill=(206, 164, 98, 255))
        d.line([(ex - .8 * S, y + .5 * S), (ex + .7 * S, y - .5 * S)], fill=(120, 80, 40, 255), width=int(.3 * S))
    x, y = nail
    d.ellipse([x - 2.3 * S, y - 2.3 * S, x + 2.3 * S, y + 2.3 * S], fill=INK + (255,)); d.ellipse([x - 1.7 * S, y - 1.7 * S, x + 1.7 * S, y + 1.7 * S], fill=(150, 104, 58, 255)); d.ellipse([x - 1.1 * S, y - 1.3 * S, x + .3 * S, y + .1 * S], fill=(236, 196, 128, 255))
    full.paste((0, 0, 0, 0), (int(x0), int(y0), int(x1), int(y1)))
    small = full.resize((w * OUT // S, h * OUT // S), Image.LANCZOS)
    small.save('web/assets/moldura.webp', quality=72, alpha_quality=70, method=6)
    if len(sys.argv) > 1:
        bg = Image.new('RGBA', small.size, (18, 22, 44, 255)); bg.alpha_composite(small); bg.convert('RGB').save(sys.argv[1])


main()
