#!/usr/bin/env bash
# Molde do disco de PS1 que a web monta no aparelho da pessoa (web/js/disc.js): o jogo compilado e os sons, em web/assets/ps1.pak.
# A arte é a mesma do cenário da web (TEX.PAK). A soma das fontes fica em ps1.sum, e o teste da web confere.
set -euo pipefail
cd "$(dirname "$0")/.."
make -s build VERSION=web >/dev/null
python3 - <<'P'
import struct
from pathlib import Path
files = [("GUITAR.EXE", Path("build/guitar.exe")), ("SFX.PAK", Path("build/gen/SFX.PAK"))]
data = [p.read_bytes() for _, p in files]
Path("web/assets/ps1.pak").write_bytes(struct.pack("<I", len(files)) + b"".join(struct.pack("<16sI", n.encode(), len(d)) for (n, _), d in zip(files, data)) + b"".join(data))
P
cp build/gen/TEX.PAK web/assets/
export LC_ALL=C
cat src/*.c src/*.h CMakeLists.txt shared/phrases.json tools/common.py tools/build_phrases.py tools/build_sfx.py assets/sfx/* web/assets/gritos/* web/assets/taca.mp3 web/assets/taca-alma.mp3 web/assets/TEX.PAK | sha256sum | cut -c1-64 >web/assets/ps1.sum
echo "molde do disco: $(stat -c %s web/assets/ps1.pak) bytes"
