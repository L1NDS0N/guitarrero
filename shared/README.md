# Formato comum das notas

Lido pela versão web e, depois, pelas versões Android e servidor. Gerado por `make web`; não edite à mão.
`web/data/` é uma cópia desta pasta, porque o site publica só o que está em `web/`.

## `catalog.json`: carregado na abertura

| Campo | Significado |
|---|---|
| `v` | versão do formato (1) |
| `lead_ms` | silêncio no começo de cada áudio; os tempos das notas já contam com ele |
| `difficulties`, `lanes` | nomes das dificuldades e números de trilhas, na ordem usada nas notas |
| `silence_ms` | opcional: silêncio que o jogo faz antes da música, quando o áudio não o traz (estúdio do Android) |
| `categories[]` | `id` e `name`; só entram as que têm música |
| `songs[]` | `id`, `title`, `artist`, `category`, `length_ms`, `notes` (total por dificuldade), `chart`, `audio` |
| `songs[].parts` | opcional: os outros instrumentos da música, `{ "baixo": { "notes": [n, n, n, n] } }`, com o total por dificuldade |
| `songs[].melody` | opcional: quantos trechos tem a melodia da voz; com ele a música se canta |

## `charts/<id>.json`: carregado quando a música é escolhida

| Campo | Significado |
|---|---|
| `beats` | tempo de cada batida, em ms |
| `bars` | índices de `beats` que abrem compasso |
| `solos` | trechos `[início, fim]` em ms |
| `mouth` | opcional: a boca de quem canta, `[início em ms, "0123…"]`: o volume da voz a cada 50 ms, de 0 (fechada) a 9. Sem ele, valem as sílabas de `melody` e, sem elas, o compasso |
| `vocals` | opcional: solos vocais, trechos `[início, fim]` em ms, para a turma da fogueira. Sem ele, o jogo procura verso cantado num vazio das notas |
| `climax` | opcional: refrão, ápice e explosão, trechos `[início, fim]` em ms, para quem quiser saber onde a música está mais cheia (luas, fogos, turma). O começo de cada trecho é a hora em que ela explode, e onde entra a lua do toque |
| `voice` | opcional: onde há voz, trechos `[início, fim]` em ms. Sem ele, vale o tempo de cantar cada verso da letra |
| `melody` | opcional: a melodia da voz, para cantar (`web/js/sing.js`): `[ms, duração, altura]` de cada sílaba, com a altura em semitons (69 é o lá de 440 Hz, como no MIDI) e 0 no trecho falado. É da música, não do instrumento. Sem ele, o Estúdio oferece escutar a voz; as notas e os recordes ficam |
| `chords` | opcional: trocas de acorde, `[ms, nome]`: `C`, `Am`, `G7`, `Am7`, `C7M`, `Bdim` ou `G5` (só a quinta) |
| `cifra`, `mended` | opcionais, nas músicas do Estúdio: número de quem achou os acordes (`web/js/cifra.js`) e a hora de cada um que a pessoa corrigiu |
| `moves` | opcional: o que a mão do guitarrista faz, `[saída, chegada, gesto, semitons]`, com os tempos das próprias notas em ms. Gesto: 1 slide, 2 bend (saída igual à chegada), 3 ligada (hammer-on para cima, pull-off para baixo). Com ele, slides, setas em nota solta e ligadas só vêm onde a música os tem; sem ele, são sorteados |
| `lyrics` | opcional: versos `[início, fim, texto]` em ms. Sem ele, o jogo busca a letra no LRCLIB; vazio, a música fica sem letra |
| `tuned` | opcional: `1` quando a pessoa acertou as batidas no editor |
| `notes[dificuldade][]` | `[ms, duração, marcas, m2, m4, m5, m6]`: a guitarra |
| `parts` | opcional: as notas dos outros instrumentos, `{ "baixo": { "notes": [...] } }`, com `notes` igual ao de cima |

- `duração` em ms, 0 para nota curta
- `marcas`: 1 HO-PO, 2 faz parte de uma frase de Star Power, 4 última nota da frase
- `m2`, `m4`, `m5` e `m6`: máscara de trilhas para 2, 4, 5 e 6 trilhas; o bit 0 é a trilha da esquerda
- na bateria, `m5` diz a peça: 1 bumbo, 2 caixa, 4 chimbal, 8 tambor e 16 prato; a esteira dela usa a do Expert (`kit.js`)
- a de 3 trilhas não é guardada: sai da de 5 na hora de tocar, com o mesmo desenho da melodia (`masks` em `game.js`, `three` em `Rules.java`)

### Instrumentos

Os nomes são os do Estúdio: `guitarra`, `baixo`, `bateria`, `teclado` e `voz`. Nas músicas da casa, `notes` é sempre a guitarra, no lugar de
sempre: quem não conhece `parts` toca como antes. Batidas, solos, acordes e letra são da música e valem para todos. Recorde e ranking são de cada
instrumento: os da guitarra seguem na chave de sempre, e os do baixo ficam em `<id>~0.baixo/...` no aparelho, como no Estúdio, e em `<id>/baixo` na
coluna `song` do servidor. Na sala, mensagem sem `part` é guitarra.

## Regras que todas as versões seguem

Janela de ±110 ms, sem palhetada, 50 pontos por nota, multiplicador 2x, 3x e 4x a partir de 10, 20 e 30 acertos
seguidos, dobrado no Star Power. A referência é `src/play.c`; a cópia em JavaScript é `web/js/game.js`.
