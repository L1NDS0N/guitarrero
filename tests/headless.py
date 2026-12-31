#!/usr/bin/env python3
"""Frontend libretro mínimo: roda o disco sem janela, aperta botões e tira fotos.

  headless.py jogo.cue --frames 1200 --shot 300,900 --out pasta \
              --press "100:start,200-260:left+x,300:2.x" (2. = controle 2) [--wav audio.wav]
              --stick "500-530:l-1,600-620:l-1+r0.9"    controle de manche no 1: de lado, de -1 a 1
Também mostra o TTY do PS1 (printf do jogo).
"""
import argparse
import ctypes as C
import os
import re
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np
from PIL import Image

BTN = dict(x=0, square=1, select=2, start=3, up=4, down=5, left=6, right=7, circle=8, triangle=9,
           l1=10, r1=11, l2=12, r2=13)

BOOT = 43                                         # quadros antes do 0: os sons ficaram maiores (#187), e o menu abre este tanto depois do que os roteiros esperam


class Var(C.Structure):
    _fields_ = [("key", C.c_char_p), ("value", C.c_char_p)]


class Game(C.Structure):
    _fields_ = [("path", C.c_char_p), ("data", C.c_void_p), ("size", C.c_size_t), ("meta", C.c_char_p)]


def parse_press(s):
    out = []
    for item in filter(None, (s or "").split(",")):
        when, keys = item.split(":")
        a, _, b = when.partition("-")
        out.append((int(a), int(b or int(a) + 4), [(1, BTN[k[2:]]) if k.startswith("2.") else (0, BTN[k]) for k in keys.split("+")]))
    return out


def parse_stick(s):
    out = []
    for item in filter(None, (s or "").split(",")):
        when, moves = item.split(":")
        a, b = when.split("-")
        out.append((int(a), int(b), {"lr".index(m[0]): float(m[1:]) for m in moves.split("+")}))
    return out


def run(cue, frames, shots, out, press=(), wav=None, core=None, opts=None, vram=None, stamp=False, card=None, stick=None):
    core = core or Path(os.environ.get("TOOLCHAINS", Path.home() / "toolchains")) / "cores/pcsx_rearmed_libretro.so"
    os.environ.setdefault("PSX_TTY", "1")
    lib = C.CDLL(str(core))
    tmp = tempfile.mkdtemp().encode()
    values = {b"pcsx_rearmed_bios": b"HLE", b"pcsx_rearmed_show_bios_bootlogo": b"disabled",
              b"pcsx_rearmed_frameskip_type": b"disabled", b"pcsx_rearmed_memcard1": b"libretro", **(opts or {})}
    state = dict(frame=0, fmt=0, img=None, pcm=[])
    keep = []

    def on_log(level, fmt, msg):  # só trata o formato "%s", o que o SysPrintf usa
        if fmt == b"%s" and msg:
            txt = C.string_at(msg).decode("latin-1")
            sys.stdout.write(re.sub(r"(?m)^\[", f"@{state['frame']} [", txt) if stamp else txt)
    logger = C.CFUNCTYPE(None, C.c_int, C.c_char_p, C.c_void_p)(on_log)

    def env(cmd, data):
        cmd &= 0xFFFF
        if cmd == 10:
            state["fmt"] = C.cast(data, C.POINTER(C.c_int))[0]
            return True
        if cmd in (9, 31):
            C.cast(data, C.POINTER(C.c_char_p))[0] = tmp
            return True
        if cmd == 15:
            v = C.cast(data, C.POINTER(Var))
            if v[0].key in values:
                v[0].value = values[v[0].key]
                return True
        if cmd == 27:            # interface de log: por ela chega o TTY do PS1
            C.cast(data, C.POINTER(C.c_void_p))[0] = C.cast(logger, C.c_void_p).value
            return True
        if cmd == 17:
            C.cast(data, C.POINTER(C.c_bool))[0] = False
            return True
        return False

    def video(data, w, h, pitch):
        if data and (state["frame"] in shots):
            raw = np.frombuffer(C.string_at(data, pitch * h), np.uint8).reshape(h, pitch)
            if state["fmt"] == 1:
                state["img"] = raw.view("<u4").reshape(h, -1)[:, :w].copy()
                p = state["img"]
                rgb = np.stack([p >> 16 & 255, p >> 8 & 255, p & 255], -1)
            else:
                p = raw.view("<u2").reshape(h, -1)[:, :w].astype(int)
                rgb = np.stack([(p >> 11) << 3, (p >> 5 & 63) << 2, (p & 31) << 3], -1)
            im = Image.fromarray(rgb.astype(np.uint8))
            # 512x240 numa TV 4:3
            im.resize((w * 5 // 2, h * 4), Image.Resampling.NEAREST).save(Path(out) / f"f{state['frame']:05d}.png")

    def batch(data, n):
        if wav and state["frame"] >= 0:
            state["pcm"].append(C.string_at(data, n * 4))
        return n

    def inp(port, dev, idx, id_):
        if stick is not None and dev & 0xFF == 5 and idx < 2:
            return 0 if port or id_ else int(sum(m.get(idx, 0) for a, b, m in stick if a <= state["frame"] < b) * 32767)
        if port > 1 or dev & 0xFF not in (1, 5) or idx:
            return 0
        f = state["frame"]
        hit = [k for a, b, ks in press if a <= f < b for q, k in ks if q == port]
        if id_ == 256:
            return sum(1 << k for k in set(hit))
        return int(id_ in hit)

    cbs = [("environment", C.CFUNCTYPE(C.c_bool, C.c_uint, C.c_void_p), env),
           ("video_refresh", C.CFUNCTYPE(None, C.c_void_p, C.c_uint, C.c_uint, C.c_size_t), video),
           ("audio_sample", C.CFUNCTYPE(None, C.c_int16, C.c_int16), lambda l, r: None),
           ("audio_sample_batch", C.CFUNCTYPE(C.c_size_t, C.c_void_p, C.c_size_t), batch),
           ("input_poll", C.CFUNCTYPE(None), lambda: None),
           ("input_state", C.CFUNCTYPE(C.c_int16, C.c_uint, C.c_uint, C.c_uint, C.c_uint), inp)]
    for name, typ, fn in cbs:
        cb = typ(fn)
        keep.append(cb)
        getattr(lib, "retro_set_" + name)(cb)
    lib.retro_init()
    g = Game(str(Path(cue).resolve()).encode(), None, 0, None)
    lib.retro_load_game.restype = C.c_bool
    if not lib.retro_load_game(C.byref(g)):
        raise SystemExit("o core recusou o disco")
    if stick is not None:                           # o "analog" do emulador; o DualShock dele começa com a luz apagada
        lib.retro_set_controller_port_device(0, 1 << 8 | 5)
    Path(out).mkdir(parents=True, exist_ok=True)
    lib.retro_get_memory_data.restype = C.c_void_p
    mem, size = lib.retro_get_memory_data(0), 128 * 1024          # Memory Card 1
    if card and Path(card).exists():
        C.memmove(mem, Path(card).read_bytes(), size)
    for f in range(-BOOT, frames):
        state["frame"] = f
        lib.retro_run()
    if card:
        Path(card).write_bytes(C.string_at(mem, size))
    if vram:                     # o save state inclui a VRAM
        n = C.c_size_t(lib.retro_serialize_size()).value
        buf = C.create_string_buffer(n)
        lib.retro_serialize(buf, C.c_size_t(n))
        Path(vram).write_bytes(buf.raw)
    if wav:
        with wave.open(str(wav), "wb") as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(44100)
            w.writeframes(b"".join(state["pcm"]))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cue")
    ap.add_argument("--frames", type=int, default=600)
    ap.add_argument("--shot", default="")
    ap.add_argument("--out", default="build/shots")
    ap.add_argument("--press", default="")
    ap.add_argument("--stick", help="liga um controle de manche no 1 e diz o que ele faz")
    ap.add_argument("--wav")
    ap.add_argument("--state", help="grava o save state final (inclui a VRAM)")
    ap.add_argument("--card", help="arquivo do Memory Card 1 (lido no início, gravado no fim)")
    ap.add_argument("--stamp", action="store_true", help="mostra o quadro (@n) em cada linha do TTY")
    a = ap.parse_args()
    run(a.cue, a.frames, {int(s) for s in a.shot.split(",") if s}, a.out, parse_press(a.press), a.wav, vram=a.state, stamp=a.stamp, card=a.card, stick=None if a.stick is None else parse_stick(a.stick))
    sys.stdout.flush()
    os._exit(0)
