#!/usr/bin/env python3
"""Pesos do Spleeter (Deezer, licença MIT) -> web/assets/ouvido/*.net e redes.json. À mão, só quando o formato mudar.

  spleeter_nets.py 5stems/model web/assets/ouvido

O modelo é o "5stems" da versão 1.4.0 (github.com/deezer/spleeter/releases): um checkpoint do TensorFlow, lido aqui só com numpy.
Cada rede vai de 38 MB para 5,8 MB: as camadas grandes com 4 a 8 bits por peso, as pequenas com 16. Quem lê é web/js/separa.js.
"""
import hashlib
import json
import struct
import sys
from pathlib import Path

import numpy as np

BITS = dict(c3=8, c4=6, c5=4, d0=4, d1=5, d2=8, d3=8)      # as que não estão aqui ficam com 16
NETS = (("voz", 0), ("teclado", 1), ("bateria", 2), ("baixo", 3), ("guitarra", 4))       # lugar de cada uma no checkpoint


def varint(b, i):
    r = s = 0
    while True:
        c, i = b[i], i + 1
        r |= (c & 127) << s
        s += 7
        if c < 128:
            return r, i


def fields(b):
    i = 0
    while i < len(b):
        t, i = varint(b, i)
        if t & 7 == 0:
            v, i = varint(b, i)
        else:
            n, i = varint(b, i) if t & 7 == 2 else ({5: 4, 1: 8}[t & 7], i)
            v, i = b[i:i + n], i + n
        yield t >> 3, v


def block(d, off, n):
    if d[off + n]:
        raise SystemExit("ERRO: índice comprimido")
    b, i, key = d[off:off + n], 0, b""
    end = len(b) - 4 - 4 * struct.unpack("<I", b[-4:])[0]
    while i < end:
        same, i = varint(b, i)
        more, i = varint(b, i)
        size, i = varint(b, i)
        key = key[:same] + b[i:i + more]
        yield key, b[i + more:i + more + size]
        i += more + size


def load(path):
    d = Path(f"{path}.index").read_bytes()
    foot, i, at = d[-48:], 0, []
    for _ in range(4):
        v, i = varint(foot, i)
        at.append(v)
    data, out = np.memmap(f"{path}.data-00000-of-00001", np.uint8, "r"), {}
    for _, h in block(d, at[2], at[3]):
        off, j = varint(h, 0)
        for k, v in block(d, off, varint(h, j)[0]):
            e = dict(fields(v)) if k else {}
            if e.get(1) == 1:                     # só os de ponto flutuante de 32 bits
                shape = [dict(fields(x)).get(1, 0) for f, x in fields(e.get(2, b"")) if f == 2]
                a = e.get(4, 0)
                out[k.decode()] = np.frombuffer(data[a:a + e.get(5, 0)].tobytes(), np.float32).reshape(shape)
    return out


def layer(k, bias, mul, add, bits):
    """k: saída, entrada, altura, largura. mul e add são a normalização, já embutida."""
    o, i, s = k.shape[0], k.shape[1], k.shape[2] * k.shape[3]
    a = k.reshape(o, i * s).astype(np.float32)
    head = struct.pack("<4H", i, o, s, bits) + b"".join(np.asarray(v, "<f4").tobytes() for v in (bias, mul, add))
    if bits == 16:
        d = a.astype("<f2").tobytes()
    else:
        top, best = 2 ** (bits - 1) - 1, None
        for r in (1., .9, .8, .72, .65, .58, .5, .44, .38, .3):       # corta os pesos raros e grandes até o erro parar de cair
            step = np.maximum(np.abs(a).max(1, keepdims=True) * r / top, 1e-12)
            z = np.clip(np.round(a / step), -top, top)
            e = ((z * step - a) ** 2).sum(1, keepdims=True)
            best = [e, z, step] if best is None else [np.where(e < best[0], n, v) for n, v in zip((e, z, step), best)]
        z = (best[1] + top).astype(np.uint8).ravel()
        head += best[2].astype("<f4").tobytes()
        d = np.packbits(((z[:, None] >> np.arange(bits, dtype=np.uint8)) & 1).ravel(), bitorder="little").tobytes()
    return head + d + b"\0" * (-len(d) % 4)


def net(w, s):
    def one(kind, i, norm, bits):
        name = f"{kind}_{i}" if i else kind
        k = w[name + "/kernel"].transpose(3, 2, 0, 1)
        if "transpose" in kind:
            k = k.transpose(1, 0, 2, 3)
        n = len(w[name + "/bias"])
        mul, add = np.ones(n), np.zeros(n)
        if norm is not None:
            p = f"batch_normalization_{norm}" if norm else "batch_normalization"
            mul = w[p + "/gamma"] / np.sqrt(w[p + "/moving_variance"] + 1e-3)
            add = w[p + "/beta"] - w[p + "/moving_mean"] * mul
        return layer(k, w[name + "/bias"], mul, add, bits)

    out = b"OUV1"
    for i in range(6):
        out += one("conv2d", s * 7 + i, s * 12 + i if i < 5 else None, BITS.get(f"c{i}", 16))
    out += one("conv2d", s * 7 + 6, None, 16)
    for i in range(6):
        out += one("conv2d_transpose", s * 6 + i, s * 12 + 6 + i, BITS.get(f"d{i}", 16))
    return out


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    weights, dst, sums = load(sys.argv[1]), Path(sys.argv[2]), {}
    for name, place in NETS:
        b = net(weights, place)
        (dst / f"{name}.net").write_bytes(b)
        sums[name] = {"size": len(b), "sha": hashlib.sha256(b).hexdigest()}
        print(name, len(b))
    (dst / "redes.json").write_text(json.dumps(sums) + "\n")
