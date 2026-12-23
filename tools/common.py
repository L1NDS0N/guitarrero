"""Constantes e utilidades compartilhadas pelos scripts de build."""
import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TC = Path(os.environ.get("TOOLCHAINS", Path.home() / "toolchains"))
SDK_BIN = TC / "psn00bsdk" / "bin"

LEADIN_MS = 3000        # silêncio no início de cada faixa CD-DA
MAX_CHART_BYTES = 384 * 1024
AUDIO_EXT = {".ogg", ".opus", ".mp3", ".wav", ".flac", ".m4a"}


def run(cmd, **kw):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **kw)
    if r.returncode:
        raise SystemExit(f"ERRO em {cmd[0]}:\n{r.stdout[-2000:]}{r.stderr[-2000:]}")
    return r


def find_audio(folder, stem):
    """Acha assets/sfx/<stem>.* em qualquer formato aceito."""
    for p in sorted(Path(folder).glob(stem + ".*")):
        if p.suffix.lower() in AUDIO_EXT:
            return p
    return None
