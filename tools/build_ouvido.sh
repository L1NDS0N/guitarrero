#!/usr/bin/env bash
# Motor que separa os instrumentos (shared/ouvido/ouvido.c) -> web/assets/ouvido/motor.wasm e a soma da fonte, que os testes conferem. Precisa de clang com wasm-ld.
set -euo pipefail
cd "$(dirname "$0")/.."
for v in motor rapido; do      # rapido.wasm pede relaxed SIMD
  clang --target=wasm32 -O3 -msimd128 $([ $v = rapido ] && echo -mrelaxed-simd) -ffp-contract=off -fno-math-errno -ffreestanding -fno-builtin -nostdlib -Wall \
  -Wl,--no-entry,--strip-all,--export-dynamic,-z,stack-size=65536 -o web/assets/ouvido/$v.wasm shared/ouvido/ouvido.c
done
sha256sum <shared/ouvido/ouvido.c | cut -c1-64 >web/assets/ouvido/motor.sum
echo "ouvido: $(stat -c %s web/assets/ouvido/motor.wasm) bytes"
