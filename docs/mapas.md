# O que faz um bom mapa

O jogo tem dois geradores de mapa. O **de sempre** é o padrão. O **segundo** (`web/js/cura.js`, #159) é para testar: ouve a mesma coisa e escolhe de outro jeito.
Aqui estão as medidas que comparam os dois, as regras do segundo e onde cada um ganha.

## O que se mede

| Medida | O que diz |
|---|---|
| acha | Das notas que a guitarra toca, quantas estão no mapa |
| certas | Das notas do mapa, quantas a guitarra toca mesmo |
| golpes, golpes do fim | Das batidas fortes da banda inteira, quantas têm nota; e só nos últimos 4 segundos |
| acorde em dupla, solta em dupla | Acordes escritos com duas notas, e notas soltas escritas assim por engano |
| rumo | Quando a melodia sobe, a pista sobe; quando desce, desce |
| volta igual | O riff que volta tem o mesmo desenho |
| longa certa | Das notas que a guitarra segura, quantas são longas |
| aperto | Notas em que o mesmo polegar pula de um botão a outro em menos de 170 ms |

Todas em %, em 4 trilhas. `acha`, `certas`, `rumo` e as de dupla só existem quando se sabe o que a guitarra tocou.

## As regras do segundo gerador

1. **O golpe da banda entra no mapa.** Quando a bateria e o baixo batem junto e a guitarra só segura o acorde, a nota não atravessa o trecho cheio sem nada.
2. **O fim é tocado.** Nas últimas 6 batidas todo golpe vira nota. O de sempre copia ali o trecho que o fim repete, e segura uma nota só.
3. **Acorde é dupla**, também onde o de sempre achou solo e escreveu nota solta. No baixo, nunca.
4. **O Difícil aceita semicolcheia** até uns 140 batimentos por minuto, em corridas de até 4 notas. O Expert, em corridas de até 6.
5. **O polegar pesa na escolha da pista.** Nota rápida troca de mão ou fica no botão, em vez de fazer o mesmo polegar pular.

O que se repete continua saindo igual: um golpe só entra se couber em todas as vezes do trecho, e se fizer falta em quase todas.

## Os dois lado a lado

Medido em 29/12/2026. Primeiro o de sempre, depois o segundo.

| | Músicas da casa (6), Difícil | Expert | Bandas inventadas (28), Difícil | Expert |
|---|---|---|---|---|
| acha | 83 → **88** | 96 → 96 | 82 → **87** | 93 → 93 |
| certas | **85** → 84 | 84 → 84 | **94** → 91 | **94** → 91 |
| golpes | 78 → **82** | 86 → 87 | 68 → **74** | 74 → **77** |
| golpes do fim | 63 → **85** | 63 → **85** | 61 → **81** | 68 → **85** |
| acorde em dupla | 7 → **23** | 7 → **22** | 44 → **63** | 43 → **63** |
| solta em dupla | **0** → 2 | **0** → 1 | 3 → 3 | 2 → 2 |
| rumo | **59** → 54 | **61** → 56 | **73** → 65 | **71** → 67 |
| volta igual | | | **97** → 92 | **98** → 92 |
| longa certa | **80** → 76 | **80** → 76 | 76 → 75 | 76 → 75 |
| aperto (menos é melhor) | 8 → **4** | 20 → **6** | 4 → **1** | 8 → **1** |

**O segundo ganha** no Difícil mais cheio, no fim da música, nas duplas e no conforto dos polegares.
**O de sempre ganha** no rumo da melodia, porque não desvia por causa do polegar; em música de acorde muito segurado, onde o segundo põe toques que a guitarra não dá; e no riff que volta idêntico até a última nota.
O tempo de fazer as notas é o mesmo nos dois.

O que as medidas não dizem: qual é mais gostoso de tocar. As bandas inventadas não têm voz nem o som de uma gravação de verdade.

## Medir de novo

`python3 tools/pipeline/mapas.py PASTA` monta as músicas da casa, mede os dois e desenha o fim de cada uma (o som, o que a guitarra tocou, com os acordes em rosa, e os dois mapas).
Com `--pronta`, usa as músicas que já estiverem na pasta, como as de `ear_fit.py`. As bandas da tabela são as de lá, sem voz e com um som mais simples no lugar do banco de sons. Gravação comercial só se mede na máquina de quem a tem.
Teste rápido: `node tests/cura_test.mjs`.
