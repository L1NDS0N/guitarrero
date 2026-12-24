# Cenário do PS1 fora do console

`src/scene.c`, o mesmo arquivo do jogo de PS1, compilado para WebAssembly. O cenário da web é este.

- `gpu.c`: o que a cena usa do GTE e da GPU, feito em C: polígonos com textura sem correção de perspectiva, 15 bits de cor e pontilhado
- `web.c`: as quatro funções que `web/js/yard.js` chama
- `inc/`: cabeçalhos mínimos no lugar dos do PSn00bSDK

A imagem tem 683x240 (16:9 com a densidade de pontos do PS1). `WIDE=1` completa a cerca e o chão nas laterais e afasta os dois músicos da frente.

Mexeu em `src/scene.c` ou aqui? Rode `tools/build_cena.sh` (precisa de clang com `wasm-ld`) e guarde os arquivos `web/assets/cena.*`; os testes da web acusam se ficarem velhos.
