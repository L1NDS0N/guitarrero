#!/usr/bin/env bash
# Monta a pasta de trabalho da cena: docs/filme/dono-da-serra/preparar.sh PASTA_NOVA   (precisa de ffmpeg, xz e Pillow)
set -euo pipefail
aqui=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$aqui/../../.." && pwd); obra=$(realpath -m "${1:?diga a pasta de trabalho}")
[ -e "$obra" ] && { echo "$obra já existe: escolha outra"; exit 1; }
mkdir -p "$obra"/{som,fal,pov,cat}
for f in "$aqui"/feitura/*.py; do sed "s#@REPO@#$repo#g; s#@OBRA@#$obra#g" "$f" > "$obra/$(basename "$f")"; done
tar xJf "$aqui/bonecos-e-falas.tar.xz" -C "$obra"
for f in mix so_voz so_voz-antes; do ffmpeg -v error -i "$aqui/som/$f.flac" "$obra/som/$f.wav"; done
python3 - "$aqui/quadros" "$obra" <<'P'
import glob, os, sys
from multiprocessing import Pool
from PIL import Image
de, para = sys.argv[1:]
def f(p):
    v, n = p.split(os.sep)[-2:]; Image.open(p).save(f"{para}/{v}/{n[:-5]}.png", compress_level=1)
for v in ("v1", "v2", "v3"): os.makedirs(f"{para}/{v}")
with Pool() as p: p.map(f, glob.glob(f"{de}/v*/*.webp"), chunksize=8)
P
echo "pronto: $obra"
