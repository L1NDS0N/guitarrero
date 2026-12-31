#!/usr/bin/env bash
# Motor da Oficina (shared/oficina) -> web/assets/oficina: tinta.wasm, rápido, e simples.wasm, sem SIMD, que o build do Android converte para Java e que serve
# ao navegador antigo. E a soma das fontes, que os testes conferem. Precisa de clang com wasm-ld.
set -euo pipefail
cd "$(dirname "$0")/.."
O=web/assets/oficina; C="clang --target=wasm32 -ffast-math -ffreestanding -fno-builtin -nostdlib -Wall -Wl,--no-entry,--strip-all,-z,stack-size=65536"
$C -O3 -msimd128 -o $O/tinta.wasm shared/oficina/tinta.c
$C -O2 -fno-unroll-loops -fno-vectorize -fno-slp-vectorize -o $O/simples.wasm shared/oficina/tinta.c        # o Java não compila método gigante
cat shared/oficina/tinta.c shared/oficina/estilos.c shared/oficina/letras_gen.h | sha256sum | cut -c1-64 >$O/tinta.sum
echo "oficina: $(stat -c %s $O/tinta.wasm) e $(stat -c %s $O/simples.wasm) bytes"
