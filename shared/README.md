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
| `songs[].parts` | opcional: `{ "bass": [n, n, n, n] }`, o total de notas do baixo por dificuldade |

## `charts/<id>.json`: carregado quando a música é escolhida

| Campo | Significado |
|---|---|
| `beats` | tempo de cada batida, em ms |
| `bars` | índices de `beats` que abrem compasso |
| `solos` | trechos `[início, fim]` em ms |
| `chords` | opcional: trocas de acorde, `[ms, nome]`: `C`, `Am`, `G7`, `Am7`, `C7M` ou `Bdim` |
| `lyrics` | opcional: versos `[início, fim, texto]` em ms. Sem ele, o jogo busca a letra no LRCLIB |
| `notes[dificuldade][]` | `[ms, duração, marcas, m2, m4, m5, m6]`: a parte da guitarra |
| `parts` | opcional: as outras partes. Hoje, só `{ "bass": { "notes": [...] } }`, com `notes` igual ao de cima |

- `duração` em ms, 0 para nota curta
- `marcas`: 1 HO-PO, 2 faz parte de uma frase de Star Power, 4 última nota da frase
- `m2`, `m4`, `m5` e `m6`: máscara de trilhas para 2, 4, 5 e 6 trilhas; o bit 0 é a trilha da esquerda

### Partes

- `notes` é sempre a guitarra, no lugar de sempre: quem não conhece `parts` toca como antes. Sem `parts`, a música só tem guitarra
- Batidas, compassos, solos, acordes e letra são da música, e valem para todas as partes
- Quem muda uma parte grava as outras como estavam. Notas que chegam sem `parts` não apagam o baixo que já estava guardado
- `parts` estragado não derruba a música: ela abre só com a guitarra
- Recorde e ranking são de cada parte: os da guitarra seguem na chave de sempre, e os do baixo ganham `/bass` (`best2/<música>/<dificuldade>/<trilhas>/bass` no
  Android, `<música>/<dificuldade>/<trilhas>/2/bass` na web, e `<música>/bass` na coluna `song` do servidor)

## Regras que todas as versões seguem

Janela de ±110 ms, sem palhetada, 50 pontos por nota, multiplicador 2x, 3x e 4x a partir de 10, 20 e 30 acertos
seguidos, dobrado no Star Power. A referência é `src/play.c`; a cópia em JavaScript é `web/js/game.js`.
