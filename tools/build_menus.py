#!/usr/bin/env python3
"""shared/menus.json -> menus_gen.h: a árvore dos menus e a legenda de cada item, comuns ao PS1, à web e ao Android.
Recusa texto que não caiba em 512x240, seja de que versão for: as três usam as medidas do PS1.
Item novo: nome e legenda em "itens" (em "ps1", "web" ou "android", só se lá for diferente) e a chave na tela de cada versão.
Item com o nome de uma tela abre essa tela. Uso: build_menus.py build/gen"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WHERE = ("ps1", "web", "android")
ROWS, NAME, SIDE, LINES = 6, 200, 146, 4         # linhas por tela; largura do nome (sobra lugar para o valor); quadro da legenda


def wrap(s, adv):
    """Linhas da legenda no quadro da direita, ou None se não couber."""
    out, w = [], 0
    for word in s.split():
        k = sum(adv[b] for b in word.encode("latin-1"))
        if k > SIDE:
            return None
        if out and w + adv[32] + k <= SIDE:
            out[-1] += " " + word
            w += adv[32] + k
        else:
            out.append(word)
            w = k
    return out if len(out) <= LINES else None


def check(data, adv):
    bad, screens, items = [], data["telas"], data["itens"]
    for v in WHERE:
        for name, by in screens.items():
            ids = by.get(v, [])
            if len(ids) > ROWS or len(set(ids)) != len(ids):
                bad.append(f"{name} ({v}): até {ROWS} itens, sem repetir")
            bad += [f"{name} ({v}): item sem texto: {i}" for i in ids if i not in items]
            bad += [f"{name} ({v}): {i} não tem itens nesta versão" for i in ids if i in screens and not screens[i].get(v)]
        used = {i for by in screens.values() for i in by.get(v, [])}
        bad += [f"{i} ({v}): texto próprio de item que esta versão não tem" for i in data.get(v, {}) if i not in used]
        bad += [f"{s} ({v}): tela sem caminho até ela" for s, by in screens.items() if v in by and s not in ("principal", "musica") and s not in used]
    known = {i for by in screens.values() for ids in by.values() for i in ids}
    bad += [f"{i}: item fora de todas as telas" for i in items if i not in known]
    for where, k, name, text in [(w, k, *t) for w, d in [("", items)] + [(v, data.get(v, {})) for v in WHERE] for k, t in d.items()]:
        try:
            wide = sum(adv[b] for b in name.encode("latin-1"))
            fits = wrap(text, adv) is not None
        except (UnicodeEncodeError, KeyError) as e:
            bad.append(f"{k} {where}: letra que a fonte do PS1 não tem: {e}")
            continue
        if not re.fullmatch(r"[a-z0-9]+", k) or '"' in name + text or "\\" in name + text:
            bad.append(f"{k} {where}: chave ou texto com sinal proibido")
        if wide > NAME:
            bad.append(f"{k} {where}: nome com {wide} de {NAME} px: {name}")
        if not fits:
            bad.append(f"{k} {where}: legenda não cabe em {LINES} linhas de {SIDE} px: {text}")
    return bad


def quote(s):
    return '"' + "".join(chr(b) if b < 128 else f'\\x{b:02X}" "' for b in s.encode("latin-1")) + '"'


def main():
    gen = Path(sys.argv[1])
    src = (gen / "assets_gen.c").read_text()
    small = src[src.index("glyphs[2][256]"):].split("\n\t},", 1)[0]
    adv = {int(c): int(a) for c, a in re.findall(r"\[(\d+)\] = \{\d+, \d+, \d+, (\d+)\}", small)}
    data = json.loads((ROOT / "shared/menus.json").read_text(encoding="utf-8"))
    bad = check(data, adv)
    if bad:
        raise SystemExit("ERRO nos menus\n  " + "\n  ".join(bad))
    screens = {k: by["ps1"] for k, by in data["telas"].items() if "ps1" in by}
    items = list(dict.fromkeys(i for ids in screens.values() for i in ids))
    texts = {**data["itens"], **data.get("ps1", {})}
    out = ["// Gerado por tools/build_menus.py a partir de shared/menus.json", "#pragma once",
           "enum { " + ", ".join(f"MN_{i.upper()}" for i in items) + ", MN_COUNT };",
           "enum { " + ", ".join(f"SC_{k.upper()}" for k in screens) + ", SC_COUNT };", "#ifdef MENUS_DATA",
           "const MenuItem menu_item[MN_COUNT] = {        // a quebra das linhas já vem pronta"]
    out += [f"\t{{{quote(texts[i][0])}, {quote(chr(10).join(wrap(texts[i][1], adv))).replace(chr(10), chr(92) + 'n')}, {'SC_' + i.upper() if i in screens else -1}}}," for i in items]
    out += ["};", f"static const struct {{ const char *id; int8_t up; uint8_t n, item[{ROWS}]; }} menu_screen[SC_COUNT] = {{      // up: o item que a abre"]
    out += [f"\t{{\"{k}\", {'MN_' + k.upper() if k in items else -1}, {len(ids)}, {{{', '.join('MN_' + i.upper() for i in ids)}}}}}," for k, ids in screens.items()] + ["};", "#endif", ""]
    (gen / "menus_gen.h").write_text("\n".join(out), encoding="utf-8")
    print(f"menus: {', '.join(str(len({i for by in data['telas'].values() for i in by.get(v, [])})) + ' itens no ' + v for v in WHERE)}, todos com legenda dentro da tela")


if __name__ == "__main__":
    main()
