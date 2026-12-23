#!/usr/bin/env python3
"""Junta fotos numa folha: mosaic.py saida.png foto1.png foto2.png ..."""
import sys
from PIL import Image
fs = sys.argv[2:]
im = Image.new("RGB", (1536, 576 * ((len(fs) + 1) // 2)))
for i, f in enumerate(fs):
    im.paste(Image.open(f).resize((768, 576)), (i % 2 * 768, i // 2 * 576))
im.save(sys.argv[1])
