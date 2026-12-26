# Servidor do Guitarrêro

Salas de duas pessoas e ranking, em Node com `ws` e `@libsql/client`. A música nunca passa por aqui: cada aparelho
toca a própria cópia e julga os próprios toques; o servidor combina a largada e repassa placar e feitiços.

```sh
make server          # porta 8787, ranking no arquivo server/guitarrero.db
make test-server     # salas, queda e volta, ranking, entradas inválidas (~4 s)
make test-online     # versão web e aplicativo Android na mesma sala
```

A versão web aberta em `localhost` já procura o servidor em `http://localhost:8787`.

## Colocar no ar, só com o celular

Tudo é feito no navegador, e as chaves ficam só no painel do Render, nunca no Git nem em conversa.

1. **Turso (guarda o ranking).** Entre em `app.turso.tech`, crie um banco chamado `guitarrero` e copie dois textos:
   o endereço, que começa com `libsql://`, e uma chave (token) com permissão de escrita. A tabela é criada sozinha.
2. **Render (roda o servidor).** Entre em `dashboard.render.com` com a conta do GitHub e autorize este repositório. Toque em
   **New > Blueprint** e escolha o repositório; o `render.yaml` já traz o resto. Ele vai pedir quatro valores:
   cole os do Turso em `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`. Os dois `CLOUDFLARE_...` são opcionais: se for usar, veja abaixo.
3. **Conferir.** Quando aparecer *Live*, abra `https://O-SEU-ENDERECO.onrender.com/health`. Deve mostrar `"ok":true`.
4. **Ligar os jogos.** No GitHub, pelo navegador, edite `shared/server.json` e `web/data/server.json` e deixe os dois iguais:
   `{ "url": "https://O-SEU-ENDERECO.onrender.com" }`. A web muda no próximo envio ao site, e o Android, na próxima versão.
   Num computador, `make server-url URL=...` faz o mesmo.

Se faltar valor ou ele estiver errado, corrija no painel do Render em **Environment**; o serviço reinicia sozinho.
Sem endereço nos dois arquivos, a web e o Android escondem os botões on-line. Se usar domínio próprio, inclua-o também no
`connect-src` de `web/vercel.json`.

Sem as variáveis do Turso o ranking vai para um arquivo local, que o plano gratuito do Render apaga a cada reinício.
Esse plano também dorme sem uso: a primeira conexão pode levar um minuto, e o jogo avisa. As salas ficam na memória
de um processo só, então não aumente o número de instâncias.

## Ligação direta e voz

Com duas pessoas na sala, os aparelhos se ligam por WebRTC, sem ninguém aceitar; quem desligou **Voz nas salas** não se anuncia. A voz vai por ali, em Opus, e o placar também,
20 vezes por segundo. O servidor só apresenta um ao outro: não ouve nem guarda nada. Continua recebendo o placar e decidindo
o resultado, e assume sozinho se a ligação cair. Quando entra outra pessoa, o microfone volta fechado.

- **Sem TURN**, os aparelhos falam direto, e cada pessoa pode ver o endereço IP da outra. A sala avisa numa linha. O servidor só
  indica o STUN, que ajuda os aparelhos a se acharem. Em algumas redes, como muitas de celular, isso não basta: o jogo
  avisa, segue pelo servidor e fica sem voz.
- **Com TURN**, tudo passa sempre pela retransmissão, cifrado de ponta a ponta entre os aparelhos. O IP não aparece, e o
  placar vai por ela mesmo com o microfone fechado.

Para ligar o TURN da Cloudflare: no painel dela, abra **Realtime > TURN Server**, crie uma chave e cole o identificador e o
token em `CLOUDFLARE_TURN_KEY_ID` e `CLOUDFLARE_TURN_API_TOKEN`, no Render. Há uma cota mensal gratuita e o excedente é cobrado:
confira os valores no painel. O servidor usa a chave para criar credenciais de 6 horas, uma por sala, só com duas pessoas nela.
`STUN_URLS` troca o STUN, separado por vírgulas.

## Protocolo

Mensagens JSON com o tipo em `t`, até 2 KB e 40 por segundo. A exceção é `rtc`: até 16 KB, com cota própria de 60 mensagens e
96 KB a cada 10 s; o que passa da cota é descartado sem derrubar a partida.

| Do jogo | Para quê |
|---|---|
| `ping {c}` | acertar o relógio, seis vezes ao conectar e a cada 2 s na sala; volta `pong {c, s}`, com `s` em ms desde 1970 |
| `create {name, pic?}`, `join {name, room, key?, pic?}`, `leave` | sala; `name` tem de 2 a 20 letras; `pic` é a chave de um rosto do jogo (`shared/nomes.json`), nunca uma imagem, e volta em cada pessoa de `players`; desconhecida ou ausente, a tela mostra o primeiro; `key` devolve o lugar de quem caiu há menos de 20 s |
| `set {song?, mode?, lanes?, same?}` | só quem criou; `same` deixa a dificuldade igual à dela para os dois; `mode` é `dupla` ou `duelo` |
| `diff {diff}`, `ready {on}`, `loaded` | dificuldade de cada um, pronto, música carregada |
| `state {n, at, score, combo, mult, rock, swing}` | 10 vezes por segundo, ou 5 com a ligação direta; `n` é a ordem, `at` o tempo da música em ms (os dois opcionais) e `swing` é quanto a pessoa puxou o ponteiro até agora |
| `cast {power}` | `breu`, `corda` ou `susto`, só no duelo |
| `end {score, hits, misses, best, failed}` | fim da música |
| `ice` | pede os endereços de STUN e TURN; só com duas pessoas na sala |
| `rtc {k, id, ...}` | sinalização, repassada só à outra pessoa: `oi`, `offer`, `answer`, `ice`, `again`, `bye` (`signal.js`). `oi {on, f}`: `on`, este aparelho ouve; `f`, filtro de voz (0 a 31, opcional) |
| `begin {song, diff, lanes}`, `score {name, ...}` | partida solo para o ranking |
| `top {song, diff, lanes}` | dez primeiros lugares |

| Do servidor | Para quê |
|---|---|
| `room {room, you, key, phase, song, mode, lanes, same, players}` | tudo sobre a sala, a cada mudança |
| `load`, `go {at}` | carregar a música; largada na hora `at` do relógio do servidor |
| `state`, `team {rock}`, `hurt {power}` | placar da outra pessoa, ponteiro da dupla, feitiço recebido |
| `ice {turn, servers}`, `rtc` | endereços para a ligação direta; sinalização da outra pessoa |
| `result`, `left {name}` | resultado, saída |
| `rank {place}`, `top {list}`, `err {code, text}` | ranking e recusas |

Um servidor que não conhece `ice` e `rtc` pode ignorá-los: a sala funciona sem a ligação direta. Por ela, o placar vai num canal sem
ordem nem retransmissão, em uma linha: `n,at,score,combo,mult,rock`.

`node tests/net_sim.mjs` simula atraso, variação e perda e compara a largada e o placar de antes e de agora.

## O que o ranking confere

Só entram músicas do projeto. O placar precisa caber nas notas da música, com o multiplicador que a sequência permite, e a partida
precisa ter durado o tempo da música. Isso barra número inventado, mas não um programa que jogue sozinho: o placar é
calculado no aparelho. Guarda nome e pontos, mais nada (o rosto não vai), e nome não tem senha: outra pessoa pode usar o mesmo.
