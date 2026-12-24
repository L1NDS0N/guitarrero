#!/usr/bin/env python3
"""shared/phrases.json -> phrases_gen.h. Recusa frase fora do ASCII ou que não caiba na tela de 512x240, com qualquer abertura, intensidade ou chamamento.
Moldes: ^ abertura (open ou hail), * intensidade (punch), @ chamamento (voc; some se a abertura já chamou).
Uso: build_phrases.py build/gen"""
import itertools
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Onde cada grupo aparece no PS1: (fonte, linhas, largura máxima em pixels). Os mesmos números de text_fit em /src.
PLAY = [("S", 2, 330), ("S", 3, 198)]            # tela inteira e tela dividida
RESULT = [("L", 2, 480)]                         # desenhado a 80%: 384 px
WHERE = {"star": PLAY, "combo": PLAY, "danger": PLAY, "pause": [("L", 2, 400)], "over": [("L", 2, 430)],
         "bad": RESULT, "fair": RESULT, "good": RESULT, "legend": RESULT, "broke": [("S", 2, 258)]}
PARTS = ["open", "hail", "voc", "punch"]
KINDS = list(WHERE) + PARTS                      # a ordem dos grupos é a dos índices PH_*


def spread(t, d):
    """Tudo o que o molde pode virar."""
    starts = [("", 0)] + [(f"{s}, ", 0) for s in d["open"]] + [(f"{s}, ", 1) for s in d["hail"]] if "^" in t else [("", 0)]
    for (a, named), p, v in itertools.product(starts, d["punch"] if "*" in t else [""], [""] + d["voc"] if "@" in t else [""]):
        if not (named and v):
            yield t.replace("^", a).replace("*", p).replace("@", f", {v}" if v else "")


def fits(widths, space, limit, lines):
    n, w = 1, 0
    for x in widths:
        if x > limit:
            return False
        if w and w + space + x > limit:
            n, w = n + 1, x
        else:
            w += (space if w else 0) + x
    return n <= lines


def main():
    gen = Path(sys.argv[1])
    src = (gen / "assets_gen.c").read_text()
    small, large = src[src.index("glyphs[2][256]"):].split("\n\t},", 2)[:2]
    adv = {k: {int(c): int(a) for c, a in re.findall(r"\[(\d+)\] = \{\d+, \d+, \d+, (\d+)\}", t)} for k, t in (("S", small), ("L", large))}
    data = json.loads((ROOT / "shared/phrases.json").read_text(encoding="utf-8"))
    bad = [f"grupos diferentes de {KINDS}"] if set(data) != set(KINDS) else []
    for kind, where in WHERE.items():
        for s in dict.fromkeys(x for t in data.get(kind, []) for x in spread(t, data)):
            if s.count(" ") > 15 or not re.fullmatch(r"[ -~]{1,95}", s) or "??" in s or '"' in s or "\\" in s:
                bad.append(f"{kind}: só ASCII simples, até 95 letras e 16 palavras: {s}")
                continue
            for font, lines, limit in where:
                a = adv[font]
                if not fits([sum(a[ord(c)] for c in w) for w in s.split(" ")], a[32], limit, lines):
                    bad.append(f"{kind}: não cabe em {lines} linhas de {limit} px na fonte {font}: {s}")
    bad += [f"{k}: de 2 a 31 itens" for k in KINDS if not 2 <= len(data[k]) <= 31]
    if bad:
        raise SystemExit("ERRO nas frases\n  " + "\n  ".join(bad))
    out = ["// Gerado por tools/build_phrases.py a partir de shared/phrases.json", "#pragma once",
           "enum { " + ", ".join(f"PH_{k.upper()}" for k in KINDS) + ", PH_COUNT };", "#ifdef PHRASES_DATA"]
    for k in KINDS:
        out += [f"static const char *const ph_{k}[] = {{"] + [f'\t"{s}",' for s in data[k]] + ["};"]
    out += ["static const struct { const char *const *s; int n; } phrases[PH_COUNT] = {"]
    out += [f"\t{{ph_{k}, {len(data[k])}}}," for k in KINDS] + ["};", "#endif", ""]
    (gen / "phrases_gen.h").write_text("\n".join(out))
    print(f"{sum(len(data[k]) for k in WHERE)} moldes, {len({s for k in WHERE for t in data[k] for s in spread(t, data)})} frases, todas dentro da tela")


if __name__ == "__main__":
    main()
