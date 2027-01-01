#!/usr/bin/env bash
# O que o Android faz em código nativo -> android/nativo/lib/<processador>/ e a soma de cada fonte, que os testes conferem. Precisa de clang e lld, sem NDK.
#   libouvido.so: o separador (android/nativo/motor.c + shared/ouvido/nativo.c); libmao.so: o leitor de mãos (android/nativo/mao.c + shared/mao/nativo.c)
# tools/build_nativo.sh aqui PASTA: só as deste computador, para os testes.
set -euo pipefail
cd "$(dirname "$0")/.."
FLAGS=(-O2 -ffp-contract=fast -fno-math-errno -fPIC -ffreestanding -fvisibility=hidden -Wall -Wno-psabi)
if [ "${1:-}" = aqui ]; then for l in ouvido:motor mao:mao; do clang "${FLAGS[@]}" -shared -o "$2/lib${l%:*}.so" android/nativo/${l#*:}.c; done; exit; fi
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
echo 'void *malloc(__SIZE_TYPE__ n) { return 0; } void free(void *p) {} void *memcpy(void *a, const void *b, __SIZE_TYPE__ n) { return a; } void *memset(void *a, int c, __SIZE_TYPE__ n) { return a; } void *memmove(void *a, const void *b, __SIZE_TYPE__ n) { return a; } unsigned long getauxval(unsigned long n) { return 0; }' >"$T/libc.c"
for abi in arm64-v8a x86_64 armeabi-v7a x86; do
  case $abi in arm64-v8a) t=aarch64-linux-android28;; x86_64) t=x86_64-linux-android28;; armeabi-v7a) t=armv7a-linux-androideabi28;; x86) t=i686-linux-android28;; esac
  out=android/nativo/lib/$abi; mkdir -p "$out"
  LINK=(--target=$t -shared -nostdlib -fuse-ld=lld -Wl,--hash-style=gnu,-z,max-page-size=16384,-z,relro,-z,now,--strip-all,--build-id=none)
  clang "${LINK[@]}" -ffreestanding -w -Wl,-soname,libc.so -o "$T/libc.so" "$T/libc.c"      # o libc de verdade é o do aparelho: aqui basta um com os nomes
  case $abi in armeabi-v7a|x86) libs=mao:mao;; *) libs="ouvido:motor mao:mao";; esac        # em 32 bits, só o leitor de mãos: lá quem separa a banda é o WebAssembly
  for l in $libs; do clang "${LINK[@]}" "${FLAGS[@]}" $([ $abi = armeabi-v7a ] && echo -mfpu=neon -mtune=cortex-a53) -Wl,--no-undefined,-soname,lib${l%:*}.so -o "$out/lib${l%:*}.so" android/nativo/${l#*:}.c "$T/libc.so"; done
  (cd "$out" && stat -c "$abi %n: %s bytes" *.so)
done
cat shared/ouvido/nativo.c android/nativo/motor.c | sha256sum | cut -c1-64 >android/nativo/nativo.sum
cat shared/mao/nativo.c android/nativo/mao.c | sha256sum | cut -c1-64 >android/nativo/mao.sum
