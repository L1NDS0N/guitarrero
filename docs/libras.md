# Tocar com sinais de Libras

As seis cores da esteira são seis letras do **alfabeto manual de Libras**: a primeira letra livre, e parada, do nome de cada cor.

| Cor | Letra | Como fazer |
|---|---|---|
| Verde | V | Indicador e médio para cima, separados; o polegar segura os outros dois |
| Vermelho | E | Os quatro dedos dobrados, com as pontas perto do polegar |
| Amarelo | A | Mão fechada, com o polegar encostado ao lado do indicador |
| Azul | U | Indicador e médio para cima, juntos; o polegar segura os outros dois |
| Laranja | L | Indicador para cima e polegar aberto para o lado |
| Roxo | O | As pontas dos dedos encontram o polegar e fecham um círculo, com a mão um pouco de lado |

## Falta a revisão de quem usa Libras
**Ninguém que usa Libras revisou estes sinais.** Os desenhos e as descrições foram feitos a partir das fontes abaixo. Antes de publicar, uma pessoa surda ou intérprete precisa conferir:
- os seis desenhos (`web/assets/mao/sinais.webp`) e o texto de cada letra (`SIGNS` em `web/js/libras.js`);
- o E, que as fontes registram mais aberto ou mais fechado, e o O, que aqui é de lado;
- se ensinar letras soltas, uma para cada cor, é respeitoso e útil, ou se é melhor outro conjunto;
- as palavras da tela.

## O que é do jogo, e não de Libras
- **Uma letra em cada mão ao mesmo tempo** (no Difícil e no Expert). Em Libras, soletra-se com uma mão, qualquer uma das duas.
- Ligar uma cor à inicial do nome dela em português. As cores têm sinais próprios em Libras, com movimento, que o jogo ainda não lê.
- O ritmo: um sinal por compasso, ou mais espaçado, e nunca a mesma letra seguida.

## Como o jogo ensina
A pessoa vê o sinal, imita vendo a própria mão, e três acertos põem a letra na música. Com duas letras já dá para tocar; a música só pede as que ela sabe. Na partida, o próximo sinal aparece ao lado da imagem da mão.

## O que se mediu
Só com mãos de computador (`tools/maos_sinteticas.py`), em vários ângulos: V 22 de 24, E 39 de 48, A 22 de 23, U 21 de 24, L 24 de 24, O 21 de 24. O O visto de frente se confunde com o E, e por isso o jogo pede a mão de lado.
O R, o I, o C, o B, o W e a mão aberta quase sempre ficam sem resposta, que é o certo. Com mãos de verdade, ainda não se mediu. `node tests/libras_test.mjs` repete a conta.

## Fontes
- Souza, UFPR, 2023, p. 23: só H, J, K, X, Y e Z têm movimento; U e V diferem pelos dedos juntos ou separados. https://acervodigital.ufpr.br/xmlui/bitstream/handle/1884/82401/R%20-%20D%20-%20CLOVIS%20BATISTA%20DE%20SOUZA.pdf?sequence=1&isAllowed=y
- Diniz, UFRJ, 2020: o E mais aberto ou fechado (p. 456); soletra-se com qualquer uma das mãos (p. 455). https://revistas.ufrj.br/index.php/rl/article/download/37488/22633
- Diniz, tese, UFRJ, 2023. https://ppglinguistica.letras.ufrj.br/wp-content/uploads/2024/08/TESE-em-versao-final.-Heloise-Gripp-Diniz_compressed.pdf
- Xavier e Souza, 2022: soletrar com as duas mãos é raro. https://www.researchgate.net/publication/374472315_O_alfabeto_manual_como_recurso_para_a_incorporacao_de_elementos_do_portugues_na_formacao_de_sinais_em_libras
- Visuoespacial, alfabeto manual: a forma de cada letra e o O de lado. https://visuoespacial.com.br/alfabeto-manual/
- Singlibras, dicionário: E, A, U, V e O. https://www.singlibras.com/dicionario/letra-e

Não foi possível consultar os materiais do INES e do MEC, nem Felipe, Quadros e Karnopp, e Capovilla.
