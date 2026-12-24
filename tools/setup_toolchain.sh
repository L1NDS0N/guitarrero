#!/usr/bin/env bash
# Instala tudo que o projeto precisa em ~/toolchains (Ubuntu/Debian). Idempotente.
set -euo pipefail
TC="${TOOLCHAINS:-$HOME/toolchains}"
SUDO=""; [ "$(id -u)" = 0 ] || SUDO=sudo
need=()
command -v retroarch >/dev/null || need+=(retroarch)
command -v chdman    >/dev/null || need+=(mame-tools)
command -v xvfb-run  >/dev/null || need+=(xvfb libgl1-mesa-dri dbus-daemon)
command -v ffmpeg    >/dev/null || need+=(ffmpeg)
command -v cmake     >/dev/null || need+=(cmake)
command -v ninja     >/dev/null || need+=(ninja-build)
command -v unzip     >/dev/null || need+=(unzip)
command -v g++       >/dev/null || need+=(build-essential)
if [ ${#need[@]} -gt 0 ]; then   # sem os recomendados: o RetroArch puxaria o MAME inteiro
  net=(-o Acquire::Retries=3 -o Acquire::http::Timeout=30 -o Acquire::https::Timeout=30)   # espelho mudo não trava a instalação
  $SUDO apt-get "${net[@]}" update -q; $SUDO apt-get "${net[@]}" install -y -q --no-install-recommends "${need[@]}"
fi
python3 -c "import PIL, numpy" 2>/dev/null || python3 -m pip install -q -r "$(dirname "$0")/../requirements.txt" \
  || $SUDO apt-get install -y -q python3-pil python3-numpy

mkdir -p "$TC/dl" "$TC/src" "$TC/cores"
if [ ! -x "$TC/psn00bsdk/bin/mipsel-none-elf-gcc" ]; then
  curl -fsSL --retry 3 --connect-timeout 20 --speed-limit 1000 --speed-time 30 -o "$TC/dl/sdk.zip" \
    https://github.com/Lameguy64/PSn00bSDK/releases/download/v0.24/PSn00bSDK-0.24-Linux.zip
  rm -rf "$TC/dl/sdk"; unzip -q "$TC/dl/sdk.zip" -d "$TC/dl/sdk"
  mv "$TC/dl/sdk/PSn00bSDK-0.24-Linux" "$TC/psn00bsdk"
  rm -rf "$TC/dl/sdk" "$TC/dl/sdk.zip"
fi
if [ ! -f "$TC/cores/pcsx_rearmed_libretro.so" ]; then
  [ -d "$TC/src/pcsx_rearmed" ] || git clone -q --depth 1 --recurse-submodules \
    --shallow-submodules https://github.com/libretro/pcsx_rearmed "$TC/src/pcsx_rearmed"
  # Só para os testes: PSX_TTY=1 liga o printf do PS1, que o core libretro deixa mudo.
  grep -q PSX_TTY "$TC/src/pcsx_rearmed/frontend/libretro.c" || sed -i \
    's/^   ret |= emu_core_init();/&\n   if (getenv("PSX_TTY")) Config.PsxStdOut = 1;/' \
    "$TC/src/pcsx_rearmed/frontend/libretro.c"
  make -C "$TC/src/pcsx_rearmed" -f Makefile.libretro -j"$(nproc)" >"$TC/core.log" 2>&1 \
    || { tail -20 "$TC/core.log"; exit 1; }
  cp "$TC/src/pcsx_rearmed/pcsx_rearmed_libretro.so" "$TC/cores/"
fi
echo "toolchain ok em $TC"
