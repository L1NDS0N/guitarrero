#!/usr/bin/env bash
# Separador nativo do Android (android/nativo/motor.c + shared/ouvido/nativo.c) -> android/nativo/lib/<processador>/libouvido.so e a soma da fonte, que os testes conferem. Precisa de clang e lld, sem NDK.
# tools/build_nativo.sh aqui PASTA: só a deste computador, para os testes.
set -euo pipefail
cd "$(dirname "$0")/.."
FLAGS=(-O2 -ffp-contract=fast -fno-math-errno -fPIC -ffreestanding -fvisibility=hidden -Wall -Wno-psabi)
if [ "${1:-}" = aqui ]; then clang "${FLAGS[@]}" -shared -o "$2/libouvido.so" android/nativo/motor.c; exit; fi
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
echo 'void *malloc(__SIZE_TYPE__ n) { return 0; } void free(void *p) {} void *memcpy(void *a, const void *b, __SIZE_TYPE__ n) { return a; } void *memset(void *a, int c, __SIZE_TYPE__ n) { return a; } void *memmove(void *a, const void *b, __SIZE_TYPE__ n) { return a; }' >"$T/libc.c"
for abi in arm64-v8a x86_64 armeabi-v7a x86; do
  case $abi in arm64-v8a) t=aarch64-linux-android28;; x86_64) t=x86_64-linux-android28;; armeabi-v7a) t=armv7a-linux-androideabi28;; x86) t=i686-linux-android28;; esac
  out=android/nativo/lib/$abi; mkdir -p "$out"
  LINK=(--target=$t -shared -nostdlib -fuse-ld=lld -Wl,--hash-style=gnu,-z,max-page-size=16384,-z,relro,-z,now,--strip-all,--build-id=none)
  if [ ${abi#arm64} != "$abi" ] || [ $abi = x86_64 ]; then      # o libc de verdade é o do aparelho: aqui basta um com os nomes
    clang "${LINK[@]}" -ffreestanding -w -Wl,-soname,libc.so -o "$T/libc.so" "$T/libc.c"
    clang "${LINK[@]}" "${FLAGS[@]}" -Wl,--no-undefined,-soname,libouvido.so -o "$out/libouvido.so" android/nativo/motor.c "$T/libc.so"
  else                                                          # vazia: sem nenhuma para o processador dele, o aparelho de 32 bits recusaria o aplicativo. Lá vale o WebAssembly
    echo 'int none;' >"$T/none.c"; clang "${LINK[@]}" -Wl,-soname,libouvido.so -o "$out/libouvido.so" "$T/none.c"
  fi
  echo "ouvido $abi: $(stat -c %s "$out/libouvido.so") bytes"
done
cat shared/ouvido/nativo.c android/nativo/motor.c | sha256sum | cut -c1-64 >android/nativo/nativo.sum
