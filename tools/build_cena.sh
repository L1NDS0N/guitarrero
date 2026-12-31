#!/usr/bin/env bash
# Cenário do PS1 (src/scene.c, src/pets.c e src/legends.c) para a web: web/assets/cena.wasm, TEX.PAK e a soma das fontes, que os testes conferem.
# Precisa de clang com wasm-ld e de `make assets`.
set -euo pipefail
cd "$(dirname "$0")/.."
# Sem juntar funções: o Android converte esta mesma cena para Java, que não compila método gigante
clang --target=wasm32 -O2 -fno-inline -w -Werror=implicit-function-declaration -fwrapv -ffreestanding -fno-builtin -nostdlib -DWIDE=1 -DSUB=8 -Ishared/cena/inc -Isrc -Ibuild/gen \
  -Wl,--no-entry,--strip-all,--export=pak_at,--export=out_at,--export=init,--export=width,--export=draw,--export=list,--export=paint,--export=vtx_at,--export=rect_at,--export=box_at,--export=who_at,--export=glow,--export=poke,--export=lead,--export=pair,--export=mood,--export=cast,--export=tag_at,--export=closeup,--export=gaze,--export=fair,--export=jaw,--export=venue,--export=flame,--export=ring,--export=guest,--export=showing,--export=crowns \
  -o web/assets/cena.wasm shared/cena/web.c src/pets.c src/legends.c build/gen/assets_gen.c
cp build/gen/TEX.PAK web/assets/
cat src/scene.c src/pets.c src/legends.c src/scene_int.h src/scene.h shared/cena/gpu.c shared/cena/web.c shared/cena/numeros.c shared/cena/roda.c shared/cena/feira.c shared/cena/feira_gen.h shared/cena/encruzilhada.c shared/cena/encruzilhada_gen.h | sha256sum | cut -c1-64 >web/assets/cena.sum
echo "cenário: $(stat -c %s web/assets/cena.wasm) bytes"
