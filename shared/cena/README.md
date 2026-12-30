# Cenário do PS1 fora do console

`src/scene.c`, `src/pets.c` e `src/legends.c`, os mesmos arquivos do jogo de PS1, compilado para WebAssembly. O cenário da web é este, e o do Android também: `tools/wasm2java.py` transforma `web/assets/cena.wasm` em `Cena.java` na hora de montar o APK. O resultado é idêntico, vértice por vértice.

- `gpu.c`: o que a cena usa do GTE e da GPU. `list()` entrega as figuras do quadro prontas para o WebGL, com os desenhos em alta (`tools/hd_atlas.py`); `paint()` pinta em C como o console, com 15 bits de cor e pontilhado, para aparelho sem placa de vídeo
- `web.c`: as funções que `web/js/yard.js` chama, e quem está onde na tela, com a silhueta acesa, as reações, a câmera do menu e a da partida (`closeup`, o quanto, e `gaze`, de quê). Inclui `src/scene.c` com três ganchos, para o arquivo do PS1 não mudar
- `feira.c` e `feira_gen.h`: a Feira, o segundo cenário (issue 31), pintada de antemão por `tools/feira.py` em três luzes. `venue(1)` põe a cena nela, e `fair()` diz quantas figuras da lista usam a folha `feira.webp`
- `inc/`: cabeçalhos mínimos no lugar dos do PSn00bSDK

A tela tem 683x240 pontos (16:9 com a densidade do PS1; `width()` alarga para celulares mais compridos), e cada um se divide em 8 (`SUB`): na web o movimento é liso; no disco `SUB` vale 1 e nada muda. `WIDE=1` completa a cerca e o chão nas laterais e afasta os dois músicos da frente.

Mexeu num deles ou aqui? Rode `tools/build_cena.sh` (precisa de clang com `wasm-ld`) e guarde os arquivos `web/assets/cena.*`; os testes da web acusam se ficarem velhos.
