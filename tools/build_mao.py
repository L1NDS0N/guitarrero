#!/usr/bin/env python3
"""Redes do MediaPipe Hands (Google, Apache 2.0) -> web/assets/mao/{mao,fina}.net, no formato que web/js/olho.js lê.

Uso, à mão (pip install tflite numpy; os arquivos vêm do pacote npm @mediapipe/hands 0.4):
  python3 tools/build_mao.py palm_detection_lite.tflite hand_landmark_lite.tflite hand_landmark_full.tflite

A palma é achada pela primeira rede e os 21 pontos, pela segunda; a terceira, que faz o dobro das contas, separa melhor as letras de Libras. palm_detection_lite.tflite mora dentro de hands_solution_packed_assets.data.
Aqui as contas viram passos prontos: abre-filtra-fecha é um só (block), e cada resultado já tem lugar na memória."""
import hashlib
import json
import struct
import sys
from pathlib import Path

import numpy as np
import tflite
from tflite import Model

OUT = Path(__file__).resolve().parent.parent / "web/assets/mao"
NAMES = {v: k for k, v in vars(tflite.BuiltinOperator).items() if not k.startswith("_")}
CLAMP = {0: [-1e30, 1e30], 1: [0, 1e30], 3: [0, 6]}
r8 = lambda n: (n + 7) // 8 * 8
data = []


def keep(a):
    """Guarda pesos em meia precisão; devolve [onde, quantos]."""
    a = np.asarray(a, np.float16).ravel()
    at = sum(len(d) for d in data)
    data.append(a)
    return [at, len(a)]


def panels(w):                                              # [saídas][entradas] -> painéis de 8 saídas
    o, i = w.shape
    full = np.zeros((r8(o), i), np.float32)
    full[:o] = w
    return keep(full.reshape(r8(o) // 8, 8, i).transpose(0, 2, 1))


def pad(b):
    out = np.zeros(r8(len(b)), np.float32)
    out[:len(b)] = b
    return keep(out)


def net(path):
    raw = open(path, "rb").read()
    m = Model.GetRootAsModel(raw, 0)
    g = m.Subgraphs(0)
    shape = lambda t: [int(x) for x in g.Tensors(t).ShapeAsNumpy()] if g.Tensors(t).ShapeLength() else []
    const, alias, ops = {}, {}, []
    for t in range(g.TensorsLength()):
        b = m.Buffers(g.Tensors(t).Buffer())
        if b is not None and b.DataLength():
            const[t] = np.frombuffer(b.DataAsNumpy().tobytes(), {0: np.float32, 1: np.float16, 2: np.int32}[g.Tensors(t).Type()]).reshape(shape(t))
    for i in range(g.OperatorsLength()):
        o = g.Operators(i)
        c = m.OperatorCodes(o.OpcodeIndex())
        n = NAMES[max(c.BuiltinCode(), c.DeprecatedBuiltinCode())]
        x, y = [int(o.Inputs(j)) for j in range(o.InputsLength())], int(o.Outputs(0))
        if n == "DEQUANTIZE":
            const[y] = const[x[0]].astype(np.float32)
            continue
        opt = {"CONV_2D": tflite.Conv2DOptions, "DEPTHWISE_CONV_2D": tflite.DepthwiseConv2DOptions}.get(n)
        s, act = 1, 0
        if opt:
            q = opt()
            q.Init(o.BuiltinOptions().Bytes, o.BuiltinOptions().Pos)
            s, act = q.StrideH(), q.FusedActivationFunction()
        ops.append({"n": n, "x": x, "y": y, "s": s, "act": act})
    uses = {}
    for o in ops:
        for t in o["x"]:
            uses.setdefault(t, []).append(o)
    alone = lambda t: uses.get(t, [None])[0] if len(uses.get(t, [])) == 1 else None
    kind = lambda o: "conv1" if o and o["n"] == "CONV_2D" and const[o["x"][1]].shape[1] == 1 else o and o["n"]
    weights = lambda o: [panels(const[o["x"][1]].reshape(const[o["x"][1]].shape[0], -1)), pad(const[o["x"][2]])]
    done, steps, outs = set(), [], {}
    root = lambda t: root(alias[t]) if t in alias else t

    def emit(op, reads, y, **k):
        steps.append({"op": op, "x": [root(t) for t in reads], "y": y, **k})

    for o in ops:
        if id(o) in done:
            continue
        k, x, y = kind(o), o["x"], o["y"]
        if k in ("conv1", "DEPTHWISE_CONV_2D"):
            d = o if k != "conv1" else alone(y)
            if kind(d) == "DEPTHWISE_CONV_2D":              # abre?, filtra, fecha?
                w = const[d["x"][1]]
                p = alone(d["y"])
                p = p if kind(p) == "conv1" else None
                end = p or d
                emit("block", [x[0]], end["y"], size=shape(d["x"][0])[1] if d is o else shape(x[0])[1], ic=shape(x[0])[3], e=weights(o) if d is not o else None, mc=w.shape[3], k=w.shape[1], s=d["s"],
                     d=[keep(w), pad(const[d["x"][2]])], p=weights(p) if p else None, oc=shape(end["y"])[3], c=CLAMP[d["act"]] + CLAMP[p["act"] if p else 0])
                assert d is o or o["act"] == d["act"]
                done |= {id(d), id(p)}
            else:
                sh = shape(x[0])
                emit("conv1", [x[0]], y, n=sh[1] * sh[2], ic=sh[3], w=weights(o), oc=shape(y)[3], c=CLAMP[o["act"]])
        elif k == "CONV_2D":
            w = const[x[1]]
            emit("first", [x[0]], y, size=shape(x[0])[1], k=w.shape[1], s=o["s"], w=weights(o), oc=w.shape[0], c=CLAMP[o["act"]])
        elif k == "MAX_POOL_2D":
            emit("pool", [x[0]], y, size=shape(x[0])[1], ch=shape(x[0])[3])
        elif k in ("PAD", "RESHAPE"):                       # os canais que faltam o "add" já ignora
            alias[y] = x[0]
        elif k in ("ADD", "PRELU"):
            a, b = (x if k == "ADD" else (None, x[0]))
            alpha = const[x[1]] if k == "PRELU" else None
            if k == "ADD":
                fit = lambda t: alone(t) is o and shape(root(t))[3] == shape(y)[3]      # a soma cai em cima dela: ninguém mais pode lê-la
                if not fit(b):
                    a, b = b, a
                q = alone(y)
                if q and q["n"] == "PRELU":
                    alpha = const[q["x"][1]]
                    done.add(id(q))
                    alias[q["y"]] = y
            assert (k == "PRELU" or fit(b)) and alone(b) is o and root(b) in [s["y"] for s in steps], (path, y)
            sh = shape(b)
            emit("add", ([a] if a is not None else []) + [b], root(b), ac=shape(root(a))[3] if a is not None else 0, ch=sh[3], n=sh[1] * sh[2], alpha=pad(alpha.ravel()) if alpha is not None else None)
            alias[y] = root(b)
        elif k == "RESIZE_BILINEAR":
            assert shape(y)[1] == 2 * shape(x[0])[1]
            emit("twice", [x[0]], y, size=shape(x[0])[1], ch=shape(x[0])[3])
        elif k == "MEAN":
            sh = shape(x[0])
            emit("mean", [x[0]], y, n=sh[1] * sh[2], ch=sh[3])
        elif k == "FULLY_CONNECTED":
            w = const[x[1]]
            emit("conv1", [x[0]], y, n=1, ic=w.shape[1], w=[panels(w), pad(const[x[2]])], oc=w.shape[0], c=CLAMP[o["act"]])
        elif k in ("LOGISTIC", "CONCATENATION"):
            outs[y] = [root(t) for t in x if t not in const]
            alias[y] = root(x[0])
        else:
            raise SystemExit(f"conta desconhecida: {k}")
    want = [int(g.Outputs(i)) for i in range(g.OutputsLength())]
    ends = [outs.get(t, [root(t)]) for t in want]
    # lugar de cada resultado: vivo de quando nasce até a última leitura
    size = lambda t: int(np.prod(shape(t)[1:-1] or [1])) * (3 if t == int(g.Inputs(0)) else r8(shape(t)[-1]))
    born, dies = {int(g.Inputs(0)): -1}, {}
    for i, s in enumerate(steps):
        born.setdefault(s["y"], i)
        for t in s["x"] + [s["y"]]:
            dies[t] = i
    for e in ends:
        for t in e:
            dies[t] = len(steps)
    at = {}
    for t in sorted(born, key=lambda t: -size(t)):
        p = 0
        for q in sorted((q for q in at if born[q] <= dies[t] and born[t] <= dies[q]), key=lambda q: at[q]):
            if p + size(t) <= at[q]:
                break
            p = max(p, at[q] + size(q))
        at[t] = (p + 15) // 16 * 16
    for s in steps:
        s["x"], s["y"] = [at[t] for t in s["x"]], at[s["y"]]
    return {"size": shape(int(g.Inputs(0)))[1], "room": max(at[t] + size(t) for t in at), "x": at[int(g.Inputs(0))], "steps": steps, "out": [[[at[t], shape(t)[1:]] for t in e] for e in ends]}


def write(name, **paths):
    data.clear()
    nets = {k: net(p) for k, p in paths.items()}
    head = json.dumps(nets, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    raw = struct.pack("<4sI", b"MAO1", len(head)) + head + np.concatenate(data).tobytes()
    (OUT / name).write_bytes(raw)
    print(f"{name}: {len(raw)} bytes; memória de trabalho", {k: v["room"] * 4 for k, v in nets.items()})
    return {"size": len(raw), "sha": hashlib.sha256(raw).hexdigest()}


if __name__ == "__main__":
    files = {"mao.net": write("mao.net", palma=sys.argv[1], pontos=sys.argv[2]), "fina.net": write("fina.net", pontos=sys.argv[3])}
    signs = (OUT / "sinais.webp").read_bytes()              # os desenhos de Libras, de maos_sinteticas.py: no Android também são baixados
    files["sinais.webp"] = {"size": len(signs), "sha": hashlib.sha256(signs).hexdigest()}
    (OUT / "arquivos.json").write_text(json.dumps(files, separators=(",", ":")))
