#!/usr/bin/env python3
"""Converte o cenário em WebAssembly (web/assets/cena.wasm) numa classe Java, para o Android usar a mesma cena.

Uso: wasm2java.py entrada.wasm Saida.java pacote [solta]
solta: a memória só existe entre data() e free(), para quem trabalha de vez em quando (o motor da Oficina).
Cobre só o que o clang gera para shared/cena e shared/oficina; instrução desconhecida para com erro. Cada posição da pilha vira uma variável.
"""
import re
import struct
import sys
from pathlib import Path

T = {0x7f: "int", 0x7e: "long", 0x7d: "float", 0x7c: "double"}
P = {"int": "i", "long": "l", "float": "f", "double": "d"}
I, L, F, D = "int", "long", "float", "double"

BIN = {}                                                          # código -> (tipo dos operandos, resultado, expressão)
def ops(first, kind, res, exprs):
    for i, e in enumerate(exprs):
        BIN[first + i] = (kind, res, e)
U = "(a ^ MIN) {} (b ^ MIN)"
ops(0x46, I, I, ["a == b", "a != b", "a < b", U.format("<"), "a > b", U.format(">"), "a <= b", U.format("<="), "a >= b", U.format(">=")])
UL = "(a ^ LMIN) {} (b ^ LMIN)"
ops(0x51, L, I, ["a == b", "a != b", "a < b", UL.format("<"), "a > b", UL.format(">"), "a <= b", UL.format("<="), "a >= b", UL.format(">=")])
ops(0x5b, F, I, ["a == b", "a != b", "a < b", "a > b", "a <= b", "a >= b"])
ops(0x61, D, I, ["a == b", "a != b", "a < b", "a > b", "a <= b", "a >= b"])
ops(0x6a, I, I, ["a + b", "a - b", "a * b", "a / b", "(int) ((a & 0xffffffffL) / (b & 0xffffffffL))", "a % b", "(int) ((a & 0xffffffffL) % (b & 0xffffffffL))",
                 "a & b", "a | b", "a ^ b", "a << b", "a >> b", "a >>> b", "Integer.rotateLeft(a, b)", "Integer.rotateRight(a, b)"])
ops(0x7c, L, L, ["a + b", "a - b", "a * b", "a / b", None, "a % b", None, "a & b", "a | b", "a ^ b", "a << (int) b", "a >> (int) b", "a >>> (int) b"])
ops(0x92, F, F, ["a + b", "a - b", "a * b", "a / b", "Math.min(a, b)", "Math.max(a, b)", "Math.copySign(a, b)"])
ops(0xa0, D, D, ["a + b", "a - b", "a * b", "a / b", "Math.min(a, b)", "Math.max(a, b)", "Math.copySign(a, b)"])
UN = {0x45: (I, I, "a == 0 ? 1 : 0"), 0x50: (L, I, "a == 0 ? 1 : 0"), 0x67: (I, I, "Integer.numberOfLeadingZeros(a)"), 0x68: (I, I, "Integer.numberOfTrailingZeros(a)"),
      0x8b: (F, F, "Math.abs(a)"), 0x8c: (F, F, "-a"), 0x8d: (F, F, "(float) Math.ceil(a)"), 0x8e: (F, F, "(float) Math.floor(a)"), 0x8f: (F, F, "(float) (a < 0 ? Math.ceil(a) : Math.floor(a))"), 0x91: (F, F, "(float) Math.sqrt(a)"),
      0x99: (D, D, "Math.abs(a)"), 0x9a: (D, D, "-a"), 0x9c: (D, D, "Math.floor(a)"), 0x9d: (D, D, "a < 0 ? Math.ceil(a) : Math.floor(a)"), 0x9f: (D, D, "Math.sqrt(a)"),
      0xa7: (L, I, "(int) a"), 0xa8: (F, I, "(int) a"), 0xa9: (F, I, "(int) (long) a"), 0xaa: (D, I, "(int) a"), 0xab: (D, I, "(int) (long) a"), 0xac: (I, L, "(long) a"), 0xad: (I, L, "a & 0xffffffffL"),
      0xb2: (I, F, "(float) a"), 0xb3: (I, F, "(float) (a & 0xffffffffL)"), 0xb6: (D, F, "(float) a"), 0xb7: (I, D, "(double) a"), 0xb8: (I, D, "(double) (a & 0xffffffffL)"), 0xb9: (L, D, "(double) a"), 0xbb: (F, D, "(double) a"),
      0xbc: (F, I, "Float.floatToRawIntBits(a)"), 0xbe: (I, F, "Float.intBitsToFloat(a)"), 0xc0: (I, I, "(int) (byte) a"), 0xc1: (I, I, "(int) (short) a")}
SAT = {0: (F, I, "(int) a"), 2: (D, I, "(int) a")}
LOAD = {0x28: (I, "m.getInt({})"), 0x29: (L, "m.getLong({})"), 0x2a: (F, "m.getFloat({})"), 0x2b: (D, "m.getDouble({})"), 0x2c: (I, "m.get({})"), 0x2d: (I, "m.get({}) & 255"), 0x2e: (I, "m.getShort({})"), 0x2f: (I, "m.getShort({}) & 65535"),
        0x34: (L, "m.getInt({})"), 0x35: (L, "m.getInt({}) & 0xffffffffL")}
STORE = {0x36: (I, "m.putInt({}, {})"), 0x37: (L, "m.putLong({}, {})"), 0x38: (F, "m.putFloat({}, {})"), 0x39: (D, "m.putDouble({}, {})"), 0x3a: (I, "m.put({}, (byte) {})"), 0x3b: (I, "m.putShort({}, (short) {})"), 0x3e: (L, "m.putInt({}, (int) {})")}


class Reader:
    def __init__(self, b): self.b, self.i = b, 0
    def u8(self): self.i += 1; return self.b[self.i - 1]
    def leb(self, signed=False):
        r = s = 0
        while True:
            c = self.u8(); r |= (c & 127) << s; s += 7
            if c < 128: return r - (1 << s) if signed and c & 64 else r
    def take(self, n): self.i += n; return self.b[self.i - n:self.i]
    def name(self): return self.take(self.leb()).decode()
    def many(self, f): return [f() for _ in range(self.leb())]


def lit(t, v):
    n = str((v + 2**31) % 2**32 - 2**31) if t is I else f"{(v + 2**63) % 2**64 - 2**63}L" if t is L else repr(v) + ("f" if t is F else "")
    return f"({n})" if n[0] == "-" else n


class Func:
    """Traduz o corpo de uma função."""
    def __init__(self, mod, idx, r, end):
        self.mod, self.r, self.end = mod, r, end
        self.args, self.res = mod.types[mod.ftype[idx]]
        self.vars = list(self.args)
        for n, t in r.many(lambda: (r.leb(), T[r.u8()])):
            self.vars += [t] * n
        self.st, self.late, self.used, self.out, self.labels, self.dead, self.n = [], {}, set(), [], [], 0, 0
        self.labels.append(("F", self.res, 0, False))
        self.body()
        head = f"\tstatic {self.res[0] if self.res else 'void'} f{idx}({', '.join(f'{t} v{i}' for i, t in enumerate(self.args))}) {{"
        decl = [f"\t\t{t} v{i} = 0;" for i, t in enumerate(self.vars) if i >= len(self.args)] + [f"\t\t{t} {v} = 0;" for v, t in sorted(self.used)]
        self.java = "\n".join([head, "\t\tfinal ByteBuffer m = M;"] + decl + self.out + ["\t}"])

    def emit(self, s): self.out.append("\t" * (1 + len(self.labels)) + s)
    def push(self, t):
        v = f"{P[t]}{len(self.st)}"; self.st.append(t); self.used.add((v, t)); return v
    def pop(self): t = self.st.pop(); return self.late.pop(len(self.st), (f"{P[t]}{len(self.st)}",))[0]
    def set(self, t, e): self.emit(f"{self.push(t)} = {e};")
    # Constante, variável e conta só com elas ficam por escrever até serem usadas: métodos menores, que o Java e o Android compilam
    def wait(self, t, e, uses=frozenset()): self.late[len(self.st)] = (e, uses); self.st.append(t)
    def pure(self, n): return [self.late.get(len(self.st) - k) for k in range(n, 0, -1)]
    def flush(self, var=None):
        for h in [h for h, (e, uses) in self.late.items() if var is None or var in uses]:
            e, _ = self.late.pop(h); t = self.st[h]; self.used.add((f"{P[t]}{h}", t)); self.emit(f"{P[t]}{h} = {e};")
    def calc(self, res, e, ops):
        """Resultado de uma conta; ops é o que pure() disse dos operandos antes de saírem da pilha."""
        if all(ops) and len(e) < 90: self.wait(res, f"({e})", frozenset().union(*(o[1] for o in ops)))
        else: self.set(res, e)

    def jump(self, depth):
        """Linhas que levam o resultado ao lugar do rótulo e saltam."""
        name, res, h, loop = self.labels[-1 - depth]
        move = ""
        if res and not loop:
            t = self.st[-1]; src = f"{P[t]}{len(self.st) - 1}"
            if name == "F": return f"return {src};"
            dst = f"{P[t]}{h}"; self.used.add((dst, t))
            if dst != src: move = f"{dst} = {src}; "
        return move + ("return;" if name == "F" else f"{'continue' if loop else 'break'} {name};")

    def body(self):
        r, skip = self.r, 0
        while r.i < self.end:
            op = r.u8()
            if self.dead:                                         # depois de um salto nada roda até o fim do bloco
                if op in (2, 3, 4): r.leb(True); skip += 1; continue
                if op == 0x0b and skip: skip -= 1; continue
                if op == 5 and skip: continue
                if op not in (5, 0x0b): self.skip(op); continue
            if op in (2, 3, 4):
                bt = r.leb(True)
                res = [] if bt == -64 else [T[bt & 127]]
                assert bt < 0, "bloco com vários valores"
                cond = self.pop() if op == 4 else None
                self.flush()
                name = f"L{self.n}"; self.n += 1
                self.emit(f"{name}: " + ("{" if op == 2 else "while (true) {" if op == 3 else f"if ({cond} != 0) {{"))
                self.labels.append((name, res, len(self.st), op == 3))
            elif op == 5:
                self.flush(); self.dead = 0
                name, res, h, loop = self.labels.pop(); self.emit("} else {"); self.labels.append((name, res, h, loop)); self.st = self.st[:h]
            elif op == 0x0b:
                self.flush(); live = not self.dead; self.dead = 0
                name, res, h, loop = self.labels[-1]
                if name == "F":
                    if live and self.res: self.emit(f"return {P[self.res[0]]}{0};")
                    elif self.res: self.emit("return 0;")
                    self.labels.pop(); return
                if loop: self.emit("break;")
                self.labels.pop(); self.emit("}"); self.st = self.st[:h] + res
                for t in res: self.used.add((f"{P[t]}{h}", t))
            elif op == 0x0c: self.flush(); self.emit(f"if (T) {{ {self.jump(r.leb())} }}"); self.dead = 1
            elif op == 0x0d: c = self.pop(); self.flush(); self.emit(f"if ({c} != 0) {{ {self.jump(r.leb())} }}")
            elif op == 0x0e:
                to, other, c = r.many(r.leb), r.leb(), self.pop()
                self.flush()
                self.emit(f"switch ({c}) {{")
                for i, d in enumerate(to): self.emit(f"\tcase {i}: {self.jump(d)}")
                self.emit(f"\tdefault: if (T) {{ {self.jump(other)} }}"); self.emit("}"); self.dead = 1
            elif op == 0x0f: self.flush(); self.emit(f"if (T) {{ {self.jump(len(self.labels) - 1)} }}"); self.dead = 1
            elif op == 0: self.emit("if (T) throw new IllegalStateException();"); self.dead = 1
            elif op == 1: pass
            elif op == 0x10:
                f = r.leb(); args, res = self.mod.types[self.mod.ftype[f]]
                a = [self.pop() for _ in args][::-1]; e = f"f{f}({', '.join(a)})"
                self.set(res[0], e) if res else self.emit(e + ";")
            elif op == 0x1a: self.pop()
            elif op == 0x1b: t = self.st[-2]; c, b, a = self.pop(), self.pop(), self.pop(); self.set(t, f"{c} != 0 ? {a} : {b}")
            elif op == 0x20: i = r.leb(); self.wait(self.vars[i], f"v{i}", frozenset([i]))
            elif op == 0x21: i = r.leb(); a = self.pop(); self.flush(i); self.emit(f"v{i} = {a};")
            elif op == 0x22: i = r.leb(); a = self.pop(); self.flush(i); self.emit(f"v{i} = {a};"); self.wait(self.vars[i], f"v{i}", frozenset([i]))
            elif op == 0x23: i = r.leb(); self.set(self.mod.globals[i][0], f"g{i}")
            elif op == 0x24: i = r.leb(); self.emit(f"g{i} = {self.pop()};")
            elif op in LOAD: r.leb(); o = r.leb(); t, e = LOAD[op]; a = self.pop(); self.set(t, e.format(f"{a} + {o}" if o else a))
            elif op in STORE: r.leb(); o = r.leb(); v, a = self.pop(), self.pop(); self.emit(STORE[op][1].format(f"{a} + {o}" if o else a, v) + ";")
            elif op == 0x41: self.wait(I, lit(I, r.leb(True)))
            elif op == 0x42: self.wait(L, lit(L, r.leb(True)))
            elif op == 0x43: self.wait(F, lit(F, struct.unpack("<f", r.take(4))[0]))
            elif op == 0x44: self.wait(D, lit(D, struct.unpack("<d", r.take(8))[0]))
            elif op in BIN and BIN[op][2]:
                _, res, e = BIN[op]; both = self.pure(2); b, a = self.pop(), self.pop()
                if op in (0x6d, 0x6e, 0x6f, 0x70): both = [None]          # divisão por zero tem hora certa para falhar
                if any(f" {c} " in e for c in ("==", "!=", "<", ">", "<=", ">=")): e += " ? 1 : 0"
                self.calc(res, re.sub(r"\b[ab]\b", lambda w: a if w[0] == "a" else b, e), both)
            elif op in UN or op == 0xfc:
                _, res, e = UN[op] if op != 0xfc else SAT[r.leb()]
                one = self.pure(1); a = self.pop(); self.calc(res, re.sub(r"\ba\b", lambda _: a, e), one)
            else: raise SystemExit(f"instrução {op:#x} sem tradução")

    def skip(self, op):
        r = self.r
        if op in (0x0c, 0x0d, 0x10, 0x20, 0x21, 0x22, 0x23, 0x24): r.leb()
        elif op == 0x0e: r.many(r.leb); r.leb()
        elif 0x28 <= op <= 0x3e: r.leb(); r.leb()
        elif op in (0x41, 0x42): r.leb(True)
        elif op == 0x43: r.take(4)
        elif op == 0x44: r.take(8)
        elif op == 0xfc: r.leb()


class Module:
    def __init__(self, raw):
        assert raw[:8] == b"\0asm\1\0\0\0"
        r = Reader(raw); r.i = 8
        self.types, self.ftype, self.globals, self.exports, self.data, self.code, self.pages = [], [], [], [], [], [], 0
        while r.i < len(raw):
            sec, size = r.u8(), r.leb(); end = r.i + size
            if sec == 1: self.types = r.many(lambda: (r.u8(), r.many(lambda: T[r.u8()]), r.many(lambda: T[r.u8()]))[1:])
            elif sec == 2: raise SystemExit("o cenário não pode importar nada")
            elif sec == 3: self.ftype = r.many(r.leb)
            elif sec == 5: r.leb(); f = r.leb(); self.pages = r.leb(); f and r.leb()
            elif sec == 6: self.globals = r.many(lambda: (T[r.u8()], r.u8(), r.u8(), r.leb(True), r.u8()))
            elif sec == 7: self.exports = r.many(lambda: (r.name(), r.u8(), r.leb()))
            elif sec == 10: self.code = r.many(lambda: self.one(r))
            elif sec == 11: self.data = r.many(lambda: (r.leb(), r.u8(), r.leb(True), r.u8(), r.take(r.leb()))[2::2])
            r.i = end

    def one(self, r):
        n = r.leb(); end = r.i + n; b = Reader(r.b); b.i = r.i; r.i = end
        return b, end


def main(src, dst, package, loose=""):
    m = Module(Path(src).read_bytes())
    funcs = [Func(m, i, r, end).java for i, (r, end) in enumerate(m.code)]
    api = []
    for name, kind, i in m.exports:
        if kind: continue
        a, res = m.types[m.ftype[i]]
        sig = ", ".join(f"{t} a{k}" for k, t in enumerate(a))
        api.append(f"\tstatic {res[0] if res else 'void'} {name}({sig}) {{ {'return ' if res else ''}f{i}({', '.join(f'a{k}' for k in range(len(a)))}); }}")
    room = f"ByteBuffer.allocateDirect({m.pages} << 16).order(ByteOrder.nativeOrder())"
    reset = " ".join(f"g{i} = {g[3]};" for i, g in enumerate(m.globals))
    blob = b"".join(struct.pack("<ii", at, len(d)) + d for at, d in m.data)
    Path(dst).with_suffix(".bin").write_bytes(blob)
    Path(dst).write_text(f"""package {package};

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Gerado por tools/wasm2java.py a partir de {Path(src).name}. Não edite. Uso de uma linha de execução só. */
final class {Path(dst).stem} {{
	private static final int MIN = Integer.MIN_VALUE; private static final long LMIN = Long.MIN_VALUE;
	private static final boolean T = true;
	static {"" if loose else "final "}ByteBuffer M{"" if loose else f" = {room}"};
{chr(10).join(f"	private static {g[0]} g{i} = {g[3]};" for i, g in enumerate(m.globals))}
	/** Põe os dados iniciais ({Path(dst).stem}.bin) na memória. */
	static void data(byte[] b) {{
{f"		M = {room}; {reset}" if loose else ""}
		ByteBuffer d = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);
		while (d.hasRemaining()) {{ int at = d.getInt(), n = d.getInt(); for (int i = 0; i < n; i++) M.put(at + i, d.get()); }}
	}}
{"	static void free() { M = null; }" if loose else ""}
{chr(10).join(api)}
{chr(10).join(funcs)}
}}
""")
    print(f"  {Path(dst).name}: {len(funcs)} funções, {m.pages * 64} KB de memória, {len(blob)} bytes de dados")


if __name__ == "__main__":
    main(*sys.argv[1:5])
