#!/usr/bin/env bash
# Motor que lê a mão (shared/mao/mao.c) -> web/assets/mao/olho.wasm e olho-rapido.wasm, e a soma da fonte, que os testes conferem. Precisa de clang com wasm-ld.
set -euo pipefail
cd "$(dirname "$0")/.."
for v in olho olho-rapido; do      # o rápido pede relaxed SIMD
  clang --target=wasm32 -O3 -msimd128 $([ $v = olho-rapido ] && echo -mrelaxed-simd) -ffp-contract=off -fno-math-errno -ffreestanding -fno-builtin -nostdlib -Wall \
  -Wl,--no-entry,--strip-all,--export-dynamic,-z,stack-size=65536 -o web/assets/mao/$v.wasm shared/mao/mao.c
done
sha256sum <shared/mao/mao.c | cut -c1-64 >web/assets/mao/olho.sum
echo "mão: $(stat -c %s web/assets/mao/olho.wasm) bytes"
