# Oficina: as peças que se ganham jogando

Um botão da esteira é a cor da pista, que nunca muda, mais duas peças: o **estilo** (material e jeito do desenho) e o **selo** (o bicho). São 20 de cada, e o aparelho pinta a combinação na hora: nada de uma imagem para cada uma das 400.

## Como se ganha
A mesa está em `shared/oficina.json`, e as contas em `web/js/oficina.js` = `Oficina.java`, conferidas passo a passo por `tests/oficina_test.mjs`.

- Um sorteio por meta do dia cumprida, por música que melhora de estrelas (dois ao chegar às cinco) e por marca de sequência (100, 250 e 500), cada marca uma vez por dia
- A raridade sai em 70, 21, 7 e 2 de cada 100; depois de 19 sorteios sem rara, a próxima é garantida. A tela diz isso à pessoa
- Conquistas difíceis dão uma peça certa (`certas`)
- Quatro repetidas da mesma raridade viram uma da raridade seguinte
- Nada se compra, e nada disso muda pontos, janela de acerto ou ranking
- As estrelas novas ficam no recorde mesmo com menos pontos, e por isso rendem uma vez só
- Numa partida de sala, de torneio ou de bateria, as estrelas não rendem, porque o recorde não é o de sempre; metas e sequência rendem

As peças vão na conta sem senha, em `got` (`e.neon`, `s.boi`); as repetidas ficam em cada aparelho.

## Quem pinta
O motor é C (`shared/oficina/tinta.c` e `estilos.c`); mudou, rode `tools/build_oficina.sh`. Dele saem `tinta.wasm`, com SIMD, e `simples.wasm`, que serve a navegador antigo e que `tools/wasm2java.py` vira `Tinta.java` no build do Android.

1. `Pintor` (`pintor.js` = `Pintor.java`) põe o relevo do bicho no motor e tira o miolo do botão inclinado, o de cima e a onda do acerto. Android e web pintam os mesmos pontos, conferido
2. `atelie.js` = `Atelie.java` busca relevos e aros e pinta fora da linha do desenho: na web, num trabalhador (`oficina-worker.js`); no Android, numa linha de menor prioridade, que solta os 52 MB do motor quando acaba
3. `botoes.js` = `ButtonsScreen.java` é a tela, e entrega os desenhos à esteira em `skins` (`art.js` = `Art.java`), com os nomes da folha: `GEM`, `GEM_SP`, `PAD`, `WAVE` e `WAVE_SP`

Só a esteira de quem joga usa `skins`. Continuam do jogo os que informam algo: a estrela, os alvos e as ligadas. Enquanto a pintura não fica pronta, ou sem internet, aparece o botão do jogo.

No Android, relevos e aros não vão no APK: `Host.piece` os baixa por `Nets.java`, conferindo tamanho e soma pelo `arquivos.json` que o build faz. Endereço com outra versão do desenho não serve, e vale o seguinte; o último é o commit em que o aplicativo foi feito, então trocar um desenho na main não o tira de quem não atualizou. Quem fica nos botões do jogo não baixa nada, nas duas versões.

## Desenhos feitos à mão
- `python3 tools/oficina_relevos.py [bicho]`: o relevo de cada bicho, a partir dos moldes de `tools/bichos.py`. Bicho novo entra também em `bichos`, no `oficina.json`, com a largura e a altura que ele mostra
- `python3 tools/oficina_art.py`: os aros, sem figura, em latão e em chapa (neon e vitral)
- Estilo novo: uma função em `estilos.c`, a linha em `estilos` e o jeito da onda (`onda`)
