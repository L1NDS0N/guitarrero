# Cenário do PS1 fora do console (protótipo, issue #23)

`src/scene.c` compilado sem alterações para WebAssembly. `gpu.c` imita o que ele usa do GTE e da GPU
(textura afim, luz por vértice, 15 bits com granulado) numa tela de 683x240, que é o 16:9 do console.
Ainda não entra no jogo da web nem no `make`. Depois de `make build`:

```sh
clang --target=wasm32 -O3 -w -fwrapv -ffreestanding -fno-builtin -nostdlib -Ishared/cena/inc -Isrc -Ibuild/gen \
  -Wl,--no-entry,--export=pak_at,--export=out_at,--export=init,--export=draw \
  -o build/cena.wasm shared/cena/web.c shared/cena/gpu.c src/scene.c build/gen/assets_gen.c
```
