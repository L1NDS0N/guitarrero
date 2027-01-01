# Servidor do Guitarrêro

Salas de 2 a 8 pessoas, torneios, jogadores, amigos e chat, ranking e conta sem senha, em Node com `ws` e `@libsql/client`. A música nunca passa por aqui: cada aparelho
toca a própria cópia e julga os próprios toques; o servidor combina a largada e repassa placar e feitiços.

```sh
make server          # porta 8787, ranking no arquivo server/guitarrero.db
make test-server     # salas, queda e volta, ranking, conta e ataques a ela, entradas inválidas (~5 s)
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
`connect-src` de `web/vercel.json`, com `https://` e com `wss://`. O site do jogo em outro endereço precisa entrar em `SITE_ORIGINS`, no Render,
separado por vírgulas; sem isso, a conta sem senha não funciona nele.

Sem as variáveis do Turso o ranking vai para um arquivo local, que o plano gratuito do Render apaga a cada reinício.
Esse plano também dorme sem uso: a primeira conexão pode levar um minuto, e o jogo avisa. As salas ficam na memória
de um processo só, então não aumente o número de instâncias.

## Ligação direta e voz

Com duas pessoas que se encontraram pelo código, os aparelhos se ligam por WebRTC, sem ninguém aceitar; se uma delas entrou pela lista pública, só depois que as duas tocarem em Voz; quem desligou **Voz nas salas** não se anuncia. A voz vai por ali, em Opus, e o placar também,
20 vezes por segundo. O servidor só apresenta um ao outro: não ouve nem guarda nada. Continua recebendo o placar e decidindo
o resultado, e assume sozinho se a ligação cair. Quando entra outra pessoa, o microfone volta fechado.

Na sala de 3 a 8 pessoas há uma ligação para cada par, só com a voz: o placar segue pelo servidor, e não há envio de músicas. Cada pessoa tem um
número na sala (`n`, em `players`), que não muda quando alguém sai; o sinal (`rtc`) vai com `to`, o número de quem recebe, e chega com `from`.
Quem entrou pela lista só se liga a quem também aceitou. Com oito, cada aparelho manda a própria voz sete vezes (uns 20 kbps cada, só enquanto fala);
com TURN, tudo isso passa pela cota dele.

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
| `create {name, pic?, wear?, v?, open?, part?}`, `join {name, room ou id, key?, pic?, wear?, v?, part?}`, `leave` | sala; `v: 2` diz que o jogo conhece 3 trilhas e a lista de salas, e `v: 3`, sala com mais de duas pessoas; `open` abre a sala a qualquer pessoa, e `id`, da lista, entra nela sem o código; `part` é o instrumento (`guitarra`, `baixo`...) ou `auto`, em que quem entra fica com o que sobrou; sem ele, guitarra; `name` tem de 2 a 20 letras; `pic` é a chave de um rosto do jogo (`shared/nomes.json`), nunca uma imagem, e volta em cada pessoa de `players`; desconhecida ou ausente, a tela mostra o primeiro; `wear` são até cinco chaves de adornos do rosto (`shared/vida.json`), voltam em `players` e no resultado, e a desconhecida não se desenha; `key` devolve o lugar de quem caiu há menos de 20 s |
| `rooms` | salas com vaga, no máximo um pedido a cada 0,9 s; volta `rooms` |
| `way {way}` | com o que a pessoa toca agora: `toque`, `manche`, `mao` (câmera, fora do ranking) ou `outro` (teclado, guitarra e MIDI, em que não há seta); aparece em `players` |
| `near {on}` | em sala aberta pela lista: aceito a ligação direta (voz e envio de músicas). Só abre quando as duas pessoas aceitam |
| `set {song?, mode?, lanes?, same?, open?}` | só quem criou; `open` troca entre pública e privada; `lanes` 3 só se os dois jogos têm `v: 2`; `same` deixa a dificuldade igual à dela para os dois; `mode` é `dupla` ou `duelo` |
| `diff {diff}`, `part {part}`, `ready {on, lag?}`, `loaded` | dificuldade e instrumento de cada um, pronto, música carregada. `part` `voz` é cantar no microfone, só em música com melodia (`voz` na ficha: quantos trechos); `lag`, o atraso medido do microfone, em ms. Com `set {hear: true}` a voz vai para todos, pela ligação direta: quem ouve começa 400 ms depois (`LEAD`, `sync.js`), e a voz espera o que sobrar dessa folga. Quem canta não tem plateia, esteira na tela dos outros nem ranking |
| `state {n, at, score, combo, mult, rock, swing}` | 10 vezes por segundo, ou 5 com a ligação direta; `n` é a ordem, `at` o tempo da música em ms (os dois opcionais) e `swing` é quanto a pessoa puxou o ponteiro até agora |
| `cast {power}` | `breu`, `corda` ou `susto`, só no duelo |
| `end {score, hits, misses, best, failed}` | fim da música |
| `me {key, name, pic?, show?, chat?}` | apresenta-se à lista de jogadores com a chave da conta; vai antes de tudo, a cada conexão. `show` e `chat` só valem na primeira vez |
| `me-set {show?, chat?}`, `busy {on}` | aparecer na lista, receber conversa; há música em andamento |
| `people {at?}`, `who {id}`, `friends` | lista, de 40 em 40; perfil; amigos |
| `friend {id, on}`, `block {id, on}`, `report {id}` | pedir ou aceitar amizade, e desfazer; bloquear; denunciar |
| `chat {id}`, `read {id, n}`, `say {id, text, c}` | abrir a conversa com um amigo, marcar como lida, escrever (`c` volta na resposta) |
| `dare {id, song, diff, lanes}`, `dare-back {id, on}`, `dare-off` | desafiar, responder, desistir |
| `papo-on {on}`, `papo {text}`, `papo-report {n}` | chat da sala: liga ou desliga; escreve; denuncia quem mandou a mensagem `n` |
| `yard-in`, `yard-out`, `yard-say {text, c}`, `yard-dots {on}`, `yard-report {id}` | Quintal: entra, sai, fala, está escrevendo, denuncia |
| `stands {on}` | quem joga abre (`true`) ou fecha a plateia; é também como o jogo diz que sabe dela. Sem isso dos dois, ninguém assiste |
| `ev {n, k, e}` | só com plateia, ou com a outra pessoa querendo ver: eventos da partida (`web/js/tape.js`). `n` é o número do primeiro, `e` são três inteiros por evento (hora na música, tipo, valor), até 70 por lote; `k` diz como a tela mudou as notas |
| `view {on, n}` | sala de duas, na partida: quero (ou não) ver a esteira da outra pessoa, a partir do evento `n` dela. Sem esse pedido, e sem plateia, ela não manda `ev`; jogo ou servidor antigo ignora o recado, e fica só o placar |
| `watch {room}` ou `watch {id}` | assistir, sem nome, com o código ou pela lista; a conexão só entra, sai (`leave`) e reage, com cota de 15 mensagens por segundo |
| `cheer {k}` | reação de quem assiste: `palma`, `assobio` ou `fogo`; vale uma a cada 1,5 s por pessoa |
| `ice` | pede os endereços de STUN e TURN; só em sala de duas pessoas, e com as duas nela |
| `rtc {k, id, ...}` | sinalização, repassada só à outra pessoa: `oi`, `offer`, `answer`, `ice`, `again`, `bye` (`signal.js`). `oi {on, f}`: `on`, este aparelho ouve; `f`, filtro de voz (0 a 31, opcional) |
| `meme {f, title}` | meme para a sala (`memes.js`): só o nome de um arquivo da pasta de sons do MyInstants e o título, um a cada 5 s por pessoa; endereço é recusado. Com a ligação direta de pé, vai por ela, conferido por quem recebe |
| `begin {song, diff, lanes, part?}`, `score {name, ...}` | partida solo para o ranking; com `part`, o servidor confirma com `begin {part}`, e sem essa resposta o jogo não manda o placar |
| `top {song, diff, lanes, part?}` | dez primeiros lugares daquele instrumento |
| `cup-new {name, pic?}` | abre um torneio entre amigos |
| `cup-enter {name, pic?, code, key?}`, `cup-out` | entra pelo código; com `key`, volta ao lugar de quem caiu, em qualquer fase; com a chave já andando, só assiste; sair |
| `cup-set {song?, diff?, lanes?}`, `cup-go`, `cup-again` | de quem manda (a primeira pessoa ligada da lista): o que se toca, a largada, e outra vez com quem ficou |
| `week {key?, on?}` | abre a tela do torneio da semana e passa a receber as novidades; `on: false` para de receber |
| `week-go {key, name, pic?, k}` | gasta uma tentativa: `k` é o torneio do dia (0 a 2); no domingo, a fase da pessoa |
| `week-end {id, key, score, hits, misses, best, failed}` | fim da tentativa; o aparelho repete até ter resposta |
| `cup-top {ever?}` | dez primeiros do mês, ou de sempre |
| `turma {l}` | só na sala da Wi-Fi (`LanHost.java`): as melhores marcas de quem entrou, `[impressão, pontos, %, estrelas, a dois, dia]`, para a outra pessoa. Aqui não passa: pela internet ela vai no canal "arquivos" da ligação direta, e este servidor ignora o recado |

| Do servidor | Para quê |
|---|---|
| `room {room, you, key, phase, song, mode, lanes, same, open, met, three, size, sizes, arrows, hands, players}` | tudo sobre a sala, a cada mudança; `met`: alguém entrou pela lista; `three`: todos os jogos conhecem 3 trilhas; `size`: lugares (2, 3, 4, 6 ou 8, por `set {size}`); `sizes`: os que cabem agora; `arrows`: setas, `cada` pessoa com as suas Opções, todas `com` ou todas `sem` (por `set {arrows}`; vai também em `load`); `hands`: no celular, `cada` pessoa escolhe, só os `dedos` ou a `mao` na câmera (`set {hands}`, também em `load`); `part` de cada pessoa é o que ela vai tocar nesta música (`load` e `result` também o trazem) |
| `crowd {list, team?}` | partida com mais de duas pessoas: o placar de todas numa mensagem só, até 5 vezes por segundo, na ordem de `load.players`; cada uma é `[pontos, multiplicador, ponteiro, como está]` (0 tocando, 1 caiu, 2 apagou, 3 terminou, 4 saiu). Toma o lugar de `state` |
| `aimed {power, name}` | partida com mais de duas pessoas: quem o meu feitiço pegou (o adversário que está na frente); `hurt` leva o `name` de quem soltou |
| `meme {f, title, name}` | meme de alguém da sala; jogo antigo ignora |
| `rooms {list, live}` | salas esperando gente; a privada vem sem `id`, e o código nunca vai na lista. `live`: partidas em jogo para assistir (`id, song, mode, lanes, n, players`) |
| `load`, `go {at}` | carregar a música; largada na hora `at` do relógio do servidor |
| `state`, `team {rock}`, `hurt {power}` | placar da outra pessoa, ponteiro da dupla, feitiço recebido |
| `ice {turn, servers}`, `rtc` | endereços para a ligação direta; sinalização da outra pessoa |
| `result`, `left {name}` | resultado, saída |
| `stands {n, open, on, next, view}` | para quem joga: quantos assistem, se está aberta, a escolha desta pessoa, e o próximo evento que a sala espera (depois de uma queda, o jogo recomeça daí); `view`: a outra pessoa da sala quer ver esta esteira, e os lotes passam a sair a cada 100 ms |
| `seat {phase, song, mode, lanes, n, cheer, at?, players}` | para quem assiste: a sala vista de fora, sem código, chave nem endereço; `cheer`: esta sala aceita reações |
| `cheer {n}` | para quem joga e quem assiste: quantas de cada reação (palma, assobio, fogo) chegaram no último meio segundo |
| `tape {at, who, k, n, e}`, `final`, `out {why}` | para quem assiste (e `tape`, da outra pessoa, para quem pediu com `view`): eventos de cada pessoa, na ordem e desde o começo; resultado; a plateia fechou ou a sala acabou |
| `rank {place}`, `top {list}`, `err {code, text}` | ranking e recusas |
| `me {id, show, chat}` | quem este aparelho é na lista; `id` nulo: conta não reconhecida |
| `people {at, total, list}`, `who {...}` | a lista, livres primeiro; e um perfil: `busy`, `online`, `friend` (`no`, `asked`, `asks`, `yes`), `blocked`, `wins`, `games`, `got`, `best`, ou `gone` |
| `friends {list, blocked}`, `friend {id, online}` | amigos e pedidos, com `news` (mensagens novas); um amigo entrou ou saiu |
| `chat {id, name, off, list}`, `said {id, n, me, text, at, c?}` | a conversa particular; mensagem nova. Com `err` e `text`, a que foi recusada |
| `daring {id, name, ms}`, `dared {id, name, pic, friend, song, diff, lanes, ms}`, `dare-end {id, name, why}` | convite saiu, convite chegou, convite acabou (`recusou`, `demora`, `saiu`, `tocando`, `desistiu`, `aceito`). Aceito, vêm `room` e `load`, com `mode: "desafio"` |
| `reported {id}` | denúncia guardada e pessoa bloqueada |
| `papo-on {on, others}`, `papo {n, me, name, pic, text}`, `papo-reported {n, name, kept}` | chat da sala: quantas pessoas recebem o que eu escrever; mensagem, ou `err` e `text`; a denúncia, e se ficou cópia |
| `yard {total, list}`, `yard-said {id, name, pic, text}`, `yard-dots {id, on}`, `yard-reported {id, name}`, `yard-off` | Quintal: quantas pessoas há e as até oito que aparecem, com `me` na própria; fala, ou `err` e `text`; quem escreve; a denúncia; o chat foi desligado e a pessoa saiu |
| `cup {code, phase, next, song, diff, lanes, max, people, rounds, you, boss, key?}` | tudo sobre o torneio entre amigos, a cada mudança; `phase` é `aberto`, `jogando` ou `fim`; `next`, quando começa a próxima fase (0: tocando); `boss`, quem manda. Em `rounds`, uma lista por fase: `a`, `b` e `w` são números em `people` (`b` nulo: passou direto), `s` os pontos dos dois, `on` a partida em andamento |
| `cup-live {s}` | uma vez por segundo, para quem não está tocando: por partida da fase, `[pontos, ponteiro, multiplicador, sequência]` de cada um |
| `cup-top {ever, list}` | ranking dos torneios: nome, pontos e estrelas de campeão |
| `week {now, phase, day, tries, spots, star, end, next, people, you, last, crown?, ...}` | o torneio da semana. `phase` `dias`: `until` (meia-noite) e `list`, um por torneio do dia, com os cinco primeiros, `close` (última hora para começar), `left`, `place` e `score` de quem pede. `final` e `fim`: `rounds`, `limits` (prazo de cada fase), `champion` e `turn`, se é a vez da pessoa. `people` são os classificados; `last`, o último pódio; `crown`, já foi campeã |
| `week-play {id, song, diff, lanes, left, until}`, `week-done {id, ok, score, top, best, left, place, final, text}` | pode tocar; e o que valeu, ou por que não |

Um servidor que não conhece `ice` e `rtc` pode ignorá-los: a sala funciona sem a ligação direta. Por ela, o placar vai num canal sem
ordem nem retransmissão, em uma linha: `n,at,score,combo,mult,rock`.

`node tests/net_sim.mjs` simula atraso, variação e perda e compara a largada e o placar de antes e de agora.

## Memes

`GET /memes?q=palavras` (sem `q`, os em alta) lê a página de busca do MyInstants, que não tem API aberta, e devolve só `{list: [{f, title}]}`. Cache de 10 minutos,
até 10 idas ao site por minuto somando todo mundo, 30 pedidos por minuto por endereço de internet, e só para o site do jogo (`SITE_ORIGINS`). O som nunca passa pelo servidor:
cada aparelho toca direto de `https://www.myinstants.com/media/sounds/`, e o MyInstants vê o endereço de quem ouve. O aplicativo busca direto, sem o servidor.
Fora do ar (502) ou busca demais (429), o jogo avisa e segue. Se o MyInstants recusar o endereço do Render, só a busca da web para: favoritos, recentes e o que chega continuam.

## Plateia

Quem assiste refaz a partida no próprio aparelho, cerca de 2 s depois, a partir dos eventos de quem joga: a música e as notas nunca passam por aqui.
Só anda o que muda (`crowd.js`): sem plateia, quem joga não manda evento nenhum. Cada evento é conferido (tipo, ordem, hora, nota que existe e que só se
resolve uma vez). A entrega sai em lotes a cada 200 ms, depois do placar de quem joga, e quem tem a ligação lenta espera, sem segurar os outros.
Só sala de duas pessoas tem plateia. Limites: 20 pessoas por sala, 300 no servidor inteiro; na sala da Wi-Fi, 6. Depois de 5 códigos errados a conexão fecha.
Só sala pública, com a plateia aberta pelos dois, aparece em `live`; a privada só se assiste com o código. As reações são três fixas, sem texto, somadas pela sala: dizem quantas, nunca de quem.

## Esteira da outra pessoa

Em sala de duas, cada jogo refaz a partida do outro com os mesmos eventos (`web/js/rival.js`). Aqui eles são conferidos do mesmo jeito e saem na hora, sem esperar
os 200 ms da plateia: o atraso na tela fica perto de 200 ms na mesma Wi-Fi e de 300 a 400 ms pela internet (`node tests/rival_test.mjs`). Vale mesmo com a plateia
fechada, porque só quem joga junto recebe. São uns 430 bytes por segundo de cada pessoa que é vista.

## Torneio da semana

De segunda a sábado há três torneios por dia, e cada pessoa toca na hora que quiser, até a meia-noite. Os vencedores ganham vaga na chave de domingo, jogada do
mesmo jeito, com um prazo por fase; o placar final sai às 17h. Horas de Brasília; os aparelhos mostram na hora deles.

**Tudo o que é escolha está em `RULES`, no alto de `week.js`:** torneios do dia, dificuldade e notas, tentativas, vagas, hora do fim, horas por fase, pontos.

- **Do dia:** Fácil, Médio e Difícil, com 4 notas e 3 tentativas em cada; vale a melhor. As músicas são as do catálogo e se revezam; com uma só, é a mesma nos três.
- **Vagas:** três por dia, o primeiro de cada torneio. Quem já tem vaga passa a sua para o seguinte do mesmo torneio.
- **Final:** Médio, 4 notas, 3 tentativas por fase. A última fecha às 17h, a anterior às 15h, e assim para trás. Quem já passou toca a seguinte sem esperar, e o confronto em que os dois gastaram as tentativas se decide na hora.
- **Empate:** mais acertos, depois a maior sequência, depois quem fez primeiro. Quem não toca perde; se nenhum dos dois toca, passa quem se classificou antes.
- **Prazo:** a tentativa só começa se der tempo de terminar, com 90 s de folga. Assim nenhum placar chega depois da hora. Largou, gastou: fechar o jogo ou deixar o fogo apagar não devolve a tentativa.
- **Pontos:** 1 por torneio do dia jogado, 3 por vaga e 3 por vitória na final. O ranking do mês e o de sempre somam as semanas fechadas. Com quatro classificados ou mais, quem vence leva estrela e coroa.
- **Servidor dormindo ou reiniciado:** nada se perde. A tabela `semana` guarda uma linha por tentativa, e vagas, sorteio e chave são contas sobre ela e a hora. A semana que acabou com o servidor dormindo é fechada quando ele acorda.
- **Quem é quem:** o aparelho sorteia uma chave de 128 bits e o servidor guarda o resumo. O nome fica reservado a ela durante a semana.
- **O que o servidor confere:** que a tentativa foi aberta por aquele aparelho, o número de tentativas, o prazo, que passou o tempo da música, e que acertos, erros, sequência e pontos são possíveis naquelas notas; no máximo oito pessoas por endereço de internet em cada torneio.
- **O que ele não confere:** quem apertou os botões. O placar é calculado no aparelho, e um aplicativo modificado pode mandar um placar alto e possível. Também não impede a mesma pessoa de jogar com dois aparelhos. Para isso seria preciso mandar a hora de cada aperto e refazer a partida aqui.

## Código de sala e de torneio

Quatro letras sorteadas (`newCode` em `rooms.js`), o tamanho que os aplicativos já instalados aceitam. Quem erra muitos códigos em pouco tempo recebe `calma` e espera uns minutos;
os limites ficam no começo de `Rooms`. Voltar com a chave e entrar em sala aberta não dependem deles.

## Torneio entre amigos

Quem abre recebe um código de quatro letras e chama até 15 pessoas. A chave é sorteada na largada, cada fase é um duelo ao vivo, e quem não está tocando vê os
placares. Não vale pontos nem prêmios, e não vai ao banco: se o servidor reiniciar, acaba. Na Wi-Fi, `LanCup.java` faz o mesmo dentro do celular de quem abriu.

- **Partida de torneio** é uma sala comum (`match` em `rooms.js`), que já nasce carregando: `room`, `load`, `loaded`, `go`, `state`, `cast`, `end` e `result` são os mesmos, com `cup: true`. Não tem voz nem ligação direta.
- **Uma largada só:** as partidas da fase começam juntas, quando todas carregaram. Quem não carrega a tempo perde a vez, e quem cai tem 20 s para voltar.
- **Empate:** passa quem errou menos; depois, quem fez a maior sequência; depois, sorteio.

## Jogadores, amigos e chat

`people.js`, só para quem tem a conta sem senha. **Tudo o que é escolha está em `RULES`, no alto do arquivo.**

- **Lista:** aparece quem está com o jogo aberto e leu o aviso na tela. Quem não quer, se esconde em Jogadores: some da lista, do perfil e do desafio, e até para os amigos parece fora do jogo.
- **Quem é quem:** para fora vai um número sorteado, nunca o da conta nem a chave. O perfil mostra nome, rosto, conquistas, vitórias em desafios e os recordes nas músicas do jogo que estão no pacote da conta. Não vem do ranking, porque lá o nome não tem dono.
- **Desafio:** convite de 60 s; aceito, vira uma sala comum que já nasce carregando, no modo `desafio`: sem feitiço, mesma dificuldade, ganha quem fizer mais pontos, e fogueira apagada não encerra. Vitórias contam só com música do jogo, em que o placar é conferido.
- **Amigos:** até 100, e a amizade só vale com o sim dos dois. **Bloqueio:** os dois deixam de se ver, em tudo; a outra pessoa não é avisada.
- **Conversa particular:** só entre amigos. Cada mensagem some 7 dias depois de enviada: a leitura já não a mostra, e a limpeza de hora em hora a apaga. Até 300 letras e 200 mensagens por conversa.
- **Chat da sala** (`papo.js`; na Wi-Fi, `LanPapo.java`): para todos da sala, com conta ou sem, antes, durante e depois da música. Fica só na memória, some com a sala, e quem chega não lê o que veio antes. Jogo antigo não recebe, e quem escreve é avisado.
- **Quintal** (`quintal.js`, #251): um lugar só para todo mundo com conta e o chat ligado. O servidor repassa cada fala a quem está lá e a esquece: nada no banco, em registro ou na memória. Quem fala entra na tela dos outros no lugar de quem está calado há mais tempo. A denúncia bloqueia e fica contada, sem texto. As escolhas estão em `RULES`, no começo do arquivo.
- **Denúncia:** bloqueia na hora e guarda por 30 dias uma cópia da conversa (até 50 mensagens). É a única cópia que passa dos 7 dias, e as telas dizem isso antes de a pessoa escrever. Na Wi-Fi não há quem leia: só cala os dois.

Para ler as denúncias, abra `https://O-SEU-ENDERECO.onrender.com/denuncias` e cole a chave `DENUNCIAS_KEY`. O Render a sorteia sozinho pelo `render.yaml`; ela fica no painel dele, em
**Environment**, e não vai para o Git. Sem ela, a página não abre. Dez chaves erradas seguidas fecham a porta por dez minutos para aquele endereço.

| Tabela | Guarda | Até quando |
|---|---|---|
| `gente` | conta, número público, nome, rosto, aparecer, chat, vitórias e desafios | apagar a conta |
| `amigos`, `bloqueios` | pares de contas, quem pediu, até onde cada um leu | desfazer, ou apagar a conta |
| `mensagens` | par, quem escreveu, texto, hora | 7 dias, ou apagar a conta |
| `denuncias` | hora, números públicos, nome, cópia do que foi dito | 30 dias |

As conversas ficam no banco sem cifra: quem tem a chave do Turso consegue ler. O que segura é guardar pouco e por pouco tempo.

## Conta sem senha

Quem escolhe **Guardar meu progresso** tem uma linha na tabela `contas`, sempre regravada no lugar, e uma linha curta em `chaves` para cada aparelho.
Nada de e-mail, telefone, endereço IP ou modelo de aparelho no banco. São pedidos `POST` em `/conta/...`, com JSON e a chave em `Authorization: Bearer`; nunca no endereço.

| Pedido | Corpo | Volta |
|---|---|---|
| `nova` | `{pack}` | cria a conta com a chave do cabeçalho; repetir com a mesma chave devolve a mesma conta |
| `ler` | `{rev?}` | `{rev, now, devices, rescue, pack?}`; sem `pack` se a revisão é a que o aparelho já tem |
| `gravar` | `{rev, pack}` | `{rev}`; se outro aparelho gravou antes, 409 com `{rev, pack}`: o aparelho junta e tenta de novo |
| `codigo` | | `{code, ms}`: código curto para ligar outro aparelho |
| `ligar` | `{code}` | põe a chave do cabeçalho na conta do código, ou na da chave de recuperação |
| `recuperacao` | `{key}` | guarda o resumo da chave de recuperação, e a anterior deixa de valer |
| `desligar`, `outros`, `apagar` | | tira este aparelho; tira todos os outros e a recuperação; apaga a linha e as chaves |

Recusas: `{err}` com `chave`, `codigo`, `revisao`, `aparelhos`, `calma`, `cheio`, `grande`, `pacote`, `pedido`, `origem` ou `erro`.

**O pacote** (`web/js/pack.js` = `Pack.java`, conferidos por `tests/pack_test.mjs`; o servidor confere campo a campo em `pack.js`):

| Seção | Guarda | Ao juntar |
|---|---|---|
| `set` | ajustes, nome e rosto, com a hora da mudança | o mais recente, campo a campo |
| `best` | `música/dificuldade/cordas` -> pontos, estrelas, % | maior placar e mais estrelas |
| `fav`, `car`, `seen`, `got` | favoritos, carreira, dicas vistas, conquistas (`fav` ainda sem uso; em `car`, a campanha: `meu-...` -> estrelas, umas 60 músicas; dali em diante, as mais novas ficam só no aparelho) | mais recente; maior; união; primeira vez |
| `sum` | contadores: `{nome: {aparelho: [números]}}`; `d/20261226` por dia, `s/musica` por música (ainda sem uso) | maior por aparelho; o total é a soma, e nada conta duas vezes |

Cada seção tem um teto próprio, e o pacote inteiro cabe em 34 KB. Se encher, saem os dias mais velhos e os recordes menores das músicas da pessoa.
Contador ou conquista nova não pede mudança aqui; ajuste novo entra em `SETTINGS`, nos três lugares, e o servidor sobe primeiro.

| O que é guardado | Web (`localStorage.guitarrero`) | Android (preferências) | Sobe? |
|---|---|---|---|
| Nome, rosto, filtro de voz | `name`, `pic`, `vfx` | iguais | sim |
| Partida | `diff`, `lanes`, `speed` | iguais, em texto | sim |
| Opções | `bar`, `lyrics`, `chords`, `tint`, `strings`, `silent`, `buzz`, `hum`, `cry`, `wide`, `split`, `slide`, `tie`, `moon`, `arrow`, `pulls`, `vroom`, `vduck`, `vvol` | iguais, `"0"` ou `"1"` | sim |
| Recorde | `best["id/1/5/2"] = {score, stars, pct}`; da regra antiga, `best["id/1/5"]` | `best2/id/1/5` e `best/id/1/5` = `"pontos estrelas"` | sim; da regra antiga, só as estrelas |
| Conquistas, que liberam os adornos | `localStorage.vida`, em `prize.got` | `prize` | sim; números, histórico e fragmentos, não |
| Marcas da música: as minhas, com data, e as da turma | `localStorage['guitarrero-marcas']` | `marcas` | não |
| Dicas e apresentação | `tips` (lista), `intro` | `tips` (texto), `intro` | sim |
| Campanha com as músicas da pessoa | `campanha = {songs, won}` | `campanha`, o mesmo em texto | as vencidas (`won`), em `car`; a lista, não |
| Atraso do som, microfone, "Menos movimento" | `offset`, `vlevel`, `vclean`, `vmute`, `calm` | iguais | não: são do aparelho |
| Controles, nitidez, atualização | | `pad/...`, `midi/...`, `leve`, `update` | não |
| Abas, disco e músicas do Estúdio | `tab`, `disc`, IndexedDB, `letra:...` | `aba`, pasta `estudio` | não |

Recorde de música da pessoa vai com o número sorteado (`meu-...`), nunca com o nome. O servidor descarta qualquer outra música que não seja do jogo.

### Segurança

- **Chave do aparelho:** 256 bits do gerador criptográfico. O servidor guarda só o SHA-256, acha a linha pelo começo do resumo e compara o resumo inteiro em tempo constante.
  Resumo simples basta porque a chave é sorteada, e não escolhida. Na web ela fica no `localStorage`, protegida pela política de segurança do site; no Android, num arquivo fora da cópia automática.
- **Chave de recuperação:** 140 bits, mostrada uma vez. Quem a tem entra na conta. A nova derruba a velha.
- **Código curto:** 8 sinais de um alfabeto de 32, um por conta, 5 minutos, uso único, só o resumo e só na memória (reiniciar o servidor o invalida). Os dois primeiros sinais dizem qual código é,
  e os outros seis são o segredo: 2^30, cerca de 1 bilhão. Cada código morre no 5º erro: a chance de acertar um deles é de 5 em 2^30, **1 em 215 milhões**.
  Somando todos os endereços, passam no máximo 60 erros por minuto. Varrendo o ano inteiro sem parar, com 10 códigos abertos o tempo todo: 60 x 525.600 x 10 / 2^40, **0,03% ao ano**.
  Quem gasta o limite de propósito atrapalha só o código curto, por um minuto de cada vez; a chave de recuperação continua servindo.
- **Limites por endereço**, na memória: 90 pedidos por minuto, 5 contas por hora, 10 tentativas de ligar em 10 minutos. O endereço vem de `cf-connecting-ip`; sem ele, do começo de `x-forwarded-for`,
  que quem chama pode inventar. Por isso o que segura mesmo são os limites que não dependem dele: 300 contas novas por dia, 40 gravações por hora, 10 códigos por hora e 8 aparelhos por conta.
- **Origem:** o navegador só é atendido a partir do site do jogo. Não há cookie, então outro site não consegue usar a conta de ninguém.
- **Limpeza:** conta sem uso por 400 dias é apagada. Desligar o último aparelho sem ter chave de recuperação também apaga, porque ninguém mais entraria.
- **O que isto não protege:** quem pega o aparelho desbloqueado, ou recebe da pessoa o código ou a chave de recuperação, entra na conta. O progresso vem do aparelho e pode ser inventado; por isso não entra no ranking.

## O que o ranking confere

Só entram músicas do projeto. O placar precisa caber nas notas da música, com o multiplicador que a sequência permite, e a partida
precisa ter durado o tempo da música. Isso barra número inventado, mas não um programa que jogue sozinho: o placar é
calculado no aparelho. Guarda nome e pontos, mais nada (o rosto não vai), e nome não tem senha: outra pessoa pode usar o mesmo.
