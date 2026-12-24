#!/usr/bin/env python3
"""Deriva dificuldades do Expert (Hard, Medium, Easy) e versões de 2, 4 e 6 pistas.

As notas são listas [tick, duração, máscara, flags]. O espaçamento mínimo é medido em ms pelo
SyncTrack, então uma música rápida perde mais notas que uma lenta na mesma dificuldade.
"""
# dificuldade -> (ms entre notas, pistas, notas por acorde)
RULES = {"Hard": (170, 5, 3), "Medium": (340, 4, 2), "Easy": (650, 3, 1)}


def lanes(mask):
    return [l for l in range(6) if mask >> l & 1]


def _gap(tempo, tick, min_ms):
    """Menor figura musical (semicolcheia a semibreve) que dura pelo menos min_ms neste andamento."""
    for div in (4, 2, 1):
        g = tempo.res // div
        if tempo.at(tick + g) - tempo.at(tick) >= min_ms:
            return g
    g = tempo.res * 2
    return g if tempo.at(tick + g) - tempo.at(tick) >= min_ms else g * 2


def _thin(notes, tempo, min_ms):
    out, last, tol = [], None, tempo.res // 12
    for i, n in enumerate(notes):
        gap = _gap(tempo, n[0], min_ms)
        if last is not None and n[0] - last < gap - tol:
            continue
        off = min(n[0] % gap, gap - n[0] % gap) > tol
        if off and any(m[0] % gap <= tol for m in notes[i + 1:i + 9] if m[0] - n[0] < gap - tol):
            continue                             # logo adiante há uma nota na cabeça do tempo: ela fica
        out.append(n)
        last = n[0]
    return out


def reduce(expert, tempo, diff):
    min_ms, width, chord = RULES[diff]
    kept, out = _thin(expert, tempo, min_ms), []
    masks, last = [n[2] for n in kept], -tempo.res * 16
    for i, n in enumerate(kept):                 # no Difícil, combinação de 3 é rara: uma a cada 4 compassos, e a do fecho
        ls = lanes(n[2])
        if chord > 2 and len(ls) > 2:
            if n[0] - last >= tempo.res * 16 or i == len(kept) - 1:
                last = n[0]
            else:
                masks[i] = 1 << ls[0] | 1 << ls[-1]
    dst = squeeze(masks, width, chord)
    for i, (t, ln, _, fl) in enumerate(kept):
        if i + 1 < len(kept):
            ln = min(ln, max(0, kept[i + 1][0] - t - tempo.res // 8))
        out.append([t, ln, dst[i], fl if diff == "Hard" else 0])
    return out


def squeeze(masks, width, chord=2):
    """Leva cinco pistas para width pistas mantendo o desenho da melodia: o grave fica à esquerda, o agudo
    à direita, e notas vizinhas diferentes continuam diferentes. Com 2 ou 4 pistas o resultado se divide
    igual entre as duas mãos (controles nas laterais da tela)."""
    out, prev_src, prev_dst = [], None, None
    for mask in masks:
        ls = lanes(mask)
        if chord > 2 and len(ls) > 2:            # combinação grande: seguidas, quantas couberem
            n = min(len(ls), chord, width)
            out.append((1 << n) - 1 << min(ls[0], width - n))
            prev_src, prev_dst = ls, None
            continue
        ls = [ls[0]] if chord == 1 or len(ls) == 1 else [ls[0], ls[-1]]
        dst = [(l * (width - 1) * 2 + 4) // 8 for l in ls]
        if len(dst) == 2 and dst[0] == dst[1]:
            dst[0 if dst[1] else 1] += -1 if dst[1] else 1
        if len(dst) == 1 and prev_src is not None and len(prev_src) == 1 and ls != prev_src and dst == prev_dst:
            up = 1 if ls[0] > prev_src[0] else -1
            dst = [dst[0] + up if 0 <= dst[0] + up < width else dst[0] - up]
        out.append(sum(1 << l for l in set(dst)))
        prev_src, prev_dst = ls, dst
    return out


def six(expert, tempo):
    """Abre o Expert para seis pistas: o laranja (picos e acordes altos) sobe para a roxa e o azul
    vizinho de um pico sobe para o laranja, mantendo o desenho da frase."""
    out = []
    for i, (t, ln, mask, fl) in enumerate(expert):
        near = mask >> 4 & 1
        for step in (-1, 1):                     # vizinho diferente mais próximo, até um tempo de distância
            j = i + step
            while 0 <= j < len(expert) and expert[j][2] == mask and abs(expert[j][0] - expert[j - step][0]) <= tempo.res:
                j += step
            if 0 <= j < len(expert) and abs(expert[j][0] - expert[j - step][0]) <= tempo.res:
                near |= expert[j][2] >> 4 & 1
        new = mask & 7
        if mask & 8:
            new |= 16 if near else 8
        if mask & 16:
            new |= 32
        out.append([t, ln, new, fl])
    return out
