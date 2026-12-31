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

As peças vão na conta sem senha, em `got` (`e.neon`, `s.boi`, `a.boi`); as repetidas ficam em cada aparelho.

## Adesivos nos pedais e amplificadores
O **adesivo** é a terceira peça, um por bicho (`a.boi`), sorteada como as outras: quem tem o selo de um bicho não ganha com ele o adesivo. O selo não vai para o pedal, nem o adesivo para o botão. O estilo serve aos dois.

- Até três por peça, em qualquer lugar, tamanho e giro. Todos pegam o estilo da caixa onde estão, e os botões de girar, a luz e o pisante ficam sempre por cima
- Cada adesivo está num lugar por vez: para usar em dois, é preciso ter dois. Descolado, volta para a coleção; colado, não entra na junção de repetidas
- Todo mundo começa com o do Boi. Sem nada colado aparece o bicho de fábrica, e trocar só o estilo o conserva
- Guardado em `cola`, dentro de `oficina`, só no aparelho: `{"p.brasa": ["vhs", [["boi", x, y, tamanho, giro]]]}`, com x e y em centésimos de raio, do meio da peça

`cola.js` = `Cola.java` são as contas do dedo (arrastar; dois dedos giram e esticam; o canto também), por 300 gestos em `tests/oficina_test.mjs`. `enfeite.js` = `DecorScreen.java` é a tela, no botão Enfeitar da pedaleira. `piece` em `Pintor` pinta a caixa inteira, e a folha `ferragem.webp` (`python3 tools/pedais_art.py --ferragem`) vai por cima. Com o dedo andando pinta-se em tamanho menor, um pedido de cada vez, sempre o mais novo; parado, inteiro. As medidas da caixa estão em `PIECES` (`pintor.js`) = `Box` (`Pintor.java`), e são as de `pedais_art.py`: mudou uma, mude as três.

## Quem pinta
O motor é C (`shared/oficina/tinta.c`, `estilos.c` e `letras_gen.h`); mudou, rode `tools/build_oficina.sh`. Dele saem `tinta.wasm`, com SIMD, e `simples.wasm`, que serve a navegador antigo e que `tools/wasm2java.py` vira `Tinta.java` no build do Android.

1. `Pintor` (`pintor.js` = `Pintor.java`) põe o relevo do bicho no motor e tira o miolo do botão inclinado, o de cima e a onda do acerto. Android e web pintam os mesmos pontos, conferido
2. `atelie.js` = `Atelie.java` busca relevos e aros e pinta fora da linha do desenho: na web, num trabalhador (`oficina-worker.js`); no Android, numa linha de menor prioridade, que solta os 52 MB do motor quando acaba
3. `botoes.js` = `ButtonsScreen.java` é a tela, e entrega os desenhos à esteira em `skins` (`art.js` = `Art.java`), com os nomes da folha: `GEM`, `GEM_SP`, `PAD`, `WAVE` e `WAVE_SP`

Só a esteira de quem joga usa `skins`. Continuam do jogo os que informam algo: a estrela, os alvos e as ligadas. Enquanto a pintura não fica pronta, ou sem internet, aparece o botão do jogo.

No Android, relevos e aros não vão no APK: `Host.piece` os baixa por `Nets.java`, conferindo tamanho e soma pelo `arquivos.json` que o build faz. Endereço com outra versão do desenho não serve, e vale o seguinte; o último é o commit em que o aplicativo foi feito, então trocar um desenho na main não o tira de quem não atualizou. Quem fica nos botões do jogo não baixa nada, nas duas versões.

## Desenhos feitos à mão
- `python3 tools/oficina_relevos.py [bicho]`: o relevo de cada bicho, a partir dos moldes de `tools/bichos.py`. Bicho novo entra também em `bichos`, no `oficina.json`, com a largura e a altura que ele mostra
- `python3 tools/oficina_art.py`: os aros, sem figura, em latão e em chapa (neon e vitral)
- `python3 tools/oficina_letras.py`: as letras do Cartaz, da Prancha e do VHS (`letras_gen.h`), só nos pedais e amplificadores. O que se escreve está em `bichos`, no `oficina.json`: `grita`, no cartaz, e `latim`, na prancha; vale o do maior adesivo. Letra nova ali pede a ferramenta e, depois, `tools/build_oficina.sh`. As fontes são Noto, da licença SIL OFL 1.1
- Estilo novo: uma função em `estilos.c`, a linha em `estilos` e o jeito da onda (`onda`)
