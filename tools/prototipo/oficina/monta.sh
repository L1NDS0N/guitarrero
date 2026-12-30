clang --target=wasm32 -O3 -msimd128 -ffast-math -ffreestanding -fno-builtin -nostdlib -Wall -Wl,--no-entry,--strip-all,-z,stack-size=65536 -o tinta.wasm tinta.c && ls -l tinta.wasm
