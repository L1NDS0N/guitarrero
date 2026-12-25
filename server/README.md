# Servidor do Guitarrêro

Salas de duas pessoas e ranking, em Node com `ws` e `@libsql/client`. A música nunca passa por aqui: cada aparelho
toca a própria cópia e julga os próprios toques; o servidor combina a largada e repassa placar e feitiços.

```sh
make server          # porta 8787, ranking no arquivo server/guitarrero.db
make test-server     # salas, queda e volta, ranking, entradas inválidas (~4 s)
make test-online     # versão web e aplicativo Android na mesma sala
```

A versão web aberta em `localhost` já procura o servidor em `http://localhost:8787`.

## Colocar no ar

1. **Turso:** crie um banco e guarde o endereço (`turso db show --url guitarrero`) e a chave (`turso db tokens create guitarrero`).
   A tabela é criada sozinha na primeira vez (`schema.sql`).
2. **Render:** New > Blueprint, escolha este repositório. O `render.yaml` já descreve o serviço; preencha
   `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` no painel. As chaves nunca entram no Git.
3. **Ligar os jogos:** `make server-url URL=https://o-endereco-que-o-render-deu.onrender.com` e faça o commit.
   Sem endereço, a web e o Android escondem os botões on-line. Se usar domínio próprio, inclua-o também no
   `connect-src` de `web/vercel.json`.

Sem as variáveis do Turso o ranking vai para um arquivo local, que o plano gratuito do Render apaga a cada reinício.
Esse plano também dorme sem uso: a primeira conexão pode levar um minuto, e o jogo avisa. As salas ficam na memória
de um processo só, então não aumente o número de instâncias.

## Protocolo

Mensagens JSON com o tipo em `t`, até 2 KB e 40 por segundo.

| Do jogo | Para quê |
|---|---|
| `ping {c}` | acertar o relógio; volta `pong {c, s}`, com `s` em ms desde 1970 |
| `create {name}`, `join {name, room, key?}`, `leave` | sala; `key` devolve o lugar de quem caiu há menos de 20 s |
| `set {song?, mode?, lanes?}` | só quem criou; `mode` é `dupla` ou `duelo` |
| `diff {diff}`, `ready {on}`, `loaded` | dificuldade de cada um, pronto, música carregada |
| `state {score, combo, mult, rock, swing}` | 5 vezes por segundo; `swing` é quanto a pessoa puxou o ponteiro até agora |
| `cast {power}` | `breu`, `corda` ou `susto`, só no duelo |
| `end {score, hits, misses, best, failed}` | fim da música |
| `begin {song, diff, lanes}`, `score {name, ...}` | partida solo para o ranking |
| `top {song, diff, lanes}` | dez primeiros lugares |

| Do servidor | Para quê |
|---|---|
| `room {room, you, key, phase, song, mode, lanes, players}` | tudo sobre a sala, a cada mudança |
| `load`, `go {at}` | carregar a música; largada na hora `at` do relógio do servidor |
| `state`, `team {rock}`, `hurt {power}` | placar da outra pessoa, ponteiro da dupla, feitiço recebido |
| `result`, `left {name}` | resultado, saída |
| `rank {place}`, `top {list}`, `err {code, text}` | ranking e recusas |

## O que o ranking confere

Só entram músicas do projeto. O placar precisa caber nas notas da música, com o multiplicador que a sequência permite, e a partida
precisa ter durado o tempo da música. Isso barra número inventado, mas não um programa que jogue sozinho: o placar é
calculado no aparelho. Guarda apelido e pontos, mais nada, e apelido não tem senha: outra pessoa pode usar o mesmo.
