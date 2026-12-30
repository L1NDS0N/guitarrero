<h1 align="center">Guitarrêro</h1>

<p align="center"><b>Jogo de ritmo brasileiro, estilo Guitar Hero, para Android, navegador e PlayStation 1.</b><br>
Uma banda de mamulengo toca na beira da fogueira, com sanfona, zabumba e guitarra, e o folclore do Nordeste vem escutar.<br>
Gratuito, sem anúncio, e toca <b>as suas músicas</b>.</p>

<p align="center">
<a href="https://github.com/L1NDS0N/guitarrero/releases/latest"><img alt="Baixar a última versão" src="https://img.shields.io/github/v/release/L1NDS0N/guitarrero?label=baixar&color=e8742c"></a>
<a href="https://github.com/L1NDS0N/guitarrero/actions/workflows/build.yml"><img alt="Testes" src="https://github.com/L1NDS0N/guitarrero/actions/workflows/build.yml/badge.svg"></a>
<img alt="Android 9 ou mais novo" src="https://img.shields.io/badge/Android-9%2B-3ddc84">
<img alt="PlayStation 1" src="https://img.shields.io/badge/PlayStation-1-4a5fa5">
</p>

<p align="center"><img src="docs/capa.jpg" width="860" alt="Menu do Guitarrêro no celular: a banda de mamulengo, o lobisomem ao fundo e o cartaz com a turma"></p>

<p align="center"><b><a href="https://github.com/L1NDS0N/guitarrero/releases/latest">Baixar para Android (menos de 8 MB) ou PS1</a></b> · <a href="#como-jogar">Como jogar</a> · <a href="#suas-músicas">Suas músicas</a> · <a href="#jogar-com-alguém">Jogar com alguém</a> · <a href="#english">English</a></p>

| Na beira da fogueira | No Fogo Assombrado, com seis cordas |
|---|---|
| <img src="docs/jogo.jpg" alt="Esteira de notas em frente à fogueira, com letra, acordes e a banda de mamulengo tocando"> | <img src="docs/fogo-assombrado.jpg" alt="Star Power: fogueira azul, boitatá voando e multiplicador de 16 vezes"> |

## A turma é de mamulengo

Bonecos de madeira pendurados em cordinhas, inspirados no mamulengo, o teatro popular de bonecos do Nordeste. Toque bem, e aparecem o lobisomem, a mula sem cabeça, o boitatá, o curupira e a caipora.

<p align="center"><img src="docs/mamulengo.webp" width="400" alt="Animação: o violeiro toca, o sanfoneiro conversa com a cantora, o lobisomem e a mula sem cabeça passam pelo quintal"></p>

## Vem aí: o filme

Piloto das cenas que vão contar a história do jogo. Ainda em produção, fora da versão para baixar.

<p align="center"><img src="docs/filme.webp" width="640" alt="Animação: lobisomem uiva na lua, praça em noite de festa, a cortina do teatro abre e duas vizinhas fofocam na janela"></p>

## O que tem

- **Carreira** solo ou em dupla: noites com bis e duelo final contra o Lobisomem ou a Mula sem Cabeça
- **Co-op** (guitarra e baixo) e **Duelo de Viola** em tela dividida, contra outra pessoa ou a CPU
- **Guitarra ou baixo** nas músicas da casa, na web e no Android: escolha na lista; na sala, cada pessoa fica com um, e cada um tem o seu recorde e o seu ranking
- **Feitiços** no duelo: Breu no Quintal, Corda Arrebentada, Feitiço do Saci e Dificuldade Dobrada
- **Barraca do Seu Zé**: instrumentos, chapéus e cor da fogueira, pagos com os contos ganhos tocando
- Quatro dificuldades de 5 pistas e o modo **6 CORDAS**, com uma sexta pista roxa
- Velocidade da esteira: 1.0x, 1.25x e 1.5x
- Notas longas, HO-PO, acordes, solos, Star Power e progresso gravado no Memory Card
- Multiplicador sem teto: dobra com 10, 30, 70, 150, 310... notas seguidas. No Fogo Assombrado (o Star Power) vale o dobro, e cada nota conta por duas
- Banda 3D na roda da fogueira: guitarra, baixo, zabumba, sanfona, triângulo, violão, cantora e a vó batendo palma
- Mula sem cabeça, boitatá, lobisomem, curupira e caipora aparecem quando você toca bem
- Sincronia pelo próprio CD de áudio, a 60 quadros por segundo
- Aceita as suas músicas no formato do Clone Hero
- **Estúdio** na web e no Android: escolha uma música do aparelho e o jogo separa os instrumentos, cria as notas de guitarra, baixo, bateria, teclado ou voz e acha os acordes. Tudo no próprio aparelho; a separação usa o modelo aberto [Spleeter](https://github.com/deezer/spleeter) (MIT). Na partida, o instrumento escolhido toca 10% mais alto, e 25% com o fogo azul aceso
- **Campanha** com as suas músicas, na web e no Android: escolha quatro ou mais, na ordem que quiser; vencer uma abre a próxima. No fim de toda música, "Tocar a próxima" segue sem voltar ao menu
- **Disco de PS1 com as suas músicas**: na web e no Android, em Minhas Músicas, "Baixar para PS1" monta a imagem no próprio aparelho, sem enviar nada
- **Vibração e luzes:** a batida, o erro e o fogo azul na mão; clarão no horizonte na cor do acorde. Dá para jogar sem ouvir
- **Letra sincronizada** na tela, com o verso atual e o próximo
- Mais de 4 mil frases com fala nordestina, montadas de 67 moldes com abertura, intensidade e chamamento sorteados, para mudar em `shared/phrases.json`

## Como jogar

**No Android:** baixe o `.apk` na [página de releases](https://github.com/L1NDS0N/guitarrero/releases/latest) e abra. O Android pede para permitir a instalação.

**No PlayStation 1** (PCSX ReARMed, RetroArch e consoles retrô como o Game Stick Lite M8):

1. Baixe o `.chd` na [página de releases](https://github.com/L1NDS0N/guitarrero/releases/latest).
2. Copie para a pasta de jogos de PS1 do cartão SD. Se o aparelho não abrir `.chd`, use o zip com `.bin` e `.cue`.
3. Abra com o PCSX ReARMed. Não precisa de BIOS.

<p align="center"><img src="docs/gameplay.png" width="512" alt="Versão de PlayStation 1: esteira de notas em frente à fogueira"></p>

| Co-op | Duelo com o Lobisomem | 6 CORDAS |
|---|---|---|
| <img src="docs/co-op.png" alt="Tela dividida com guitarra e baixo, no PS1"> | <img src="docs/duelo.png" alt="Batalha contra o Lobisomem, no PS1"> | <img src="docs/6-cordas.png" alt="Esteira com seis pistas, no PS1"> |

| Botão | Ação |
|---|---|
| L2, L1, R1, R2, X | verde, vermelho, amarelo, azul, laranja (sem palhetada) |
| Quadrado | roxo, só no modo 6 CORDAS |
| Select ou Cima | Star Power, quando a garrafa de cachaça pega fogo; no duelo, solta o feitiço |
| Start | pausa, com velocidade da esteira, atraso da TV, letras na tela e jogar sem ouvir |

No menu: Esquerda e Direita mudam a dificuldade, Quadrado muda a velocidade, L1 e R1 trocam a categoria do disco e
Triângulo escolhe quem é o segundo jogador e, no Jogo Rápido, se você toca guitarra ou baixo. No Co-op, os dois apertam Select juntos para o Star Power.

**Manobras do manche:** com um controle analógico, no console com a luz vermelha acesa (botão Analog) e no RetroArch com o tipo de dispositivo **analog**, algumas notas pedem o manche: empurre para o lado da seta, vá e volte no ritmo ou abra os dois. Acertar enche um pouco a garrafa; errar não tira nada. Só para quem toca sozinho, e dá para desligar na pausa.

## No navegador

A pasta `web/` é um site estático, com 2, 3, 4, 5 ou 6 trilhas (começa em 4, no Médio), teclado, controle e toque. Cada música só é baixada
quando você a escolhe. O menu, o cenário e a banda são os do PS1, com os desenhos em alta: a placa de vídeo do aparelho
pinta tudo. Em Opções, Gráficos tem quatro perfis, do Alto ao Mínimo, e o Automático, que escolhe pelo ritmo do aparelho.

```sh
make web-serve   # http://localhost:8080
make test-web    # joga no Chromium e confere tudo (precisa do Playwright)
make web         # refaz notas, áudio e arte depois de mudar as músicas ou os sprites
```

Na Vercel, importe o repositório e escolha `web` em Root Directory; não há etapa de build. O endereço dos downloads
da versão de PS1 fica em `web/js/config.js`. O formato das notas está em [shared/README.md](shared/README.md).

## No Android

`dist/guitarrero.apk` tem menos de 8 MB e roda no Android 9 ou mais novo, deitado, com botões nas laterais
(1+1, 2+2, 3+2 ou 3+3) ou controle Bluetooth. Toque na garrafa ou no meio da tela para soltar o Star Power,
ou sacuda o aparelho, ou aperte os dois botões de volume juntos. Numa nota longa, incline o aparelho para os lados (ou use o manche) e a corda ondula.
Dá também para tocar com guitarrinha de videogame e com teclado ou bateria MIDI no USB: em **Opções > Controle > Configurar controle**,
aperte cada cor na ordem pedida, e o jogo guarda o mapa de cada aparelho. As guitarras com fio de Xbox 360 (X-plorer e Rock Band) já vêm prontas. Não precisa palhetar;
incline a guitarra ou aperte Select para o Star Power.
O menu e o quintal são os do PS1, com os desenhos em alta: a turma é de mamulengo, em madeira talhada e pendurada em cordinhas. A música de fábrica, Na Gruta do Rei da Montanha (Grieg, 1875), vai no APK, num arranjo da casa. O app avisa quando sai
versão nova, baixa, confere e pede ao Android para instalar; em **Sobre** ficam a versão e os créditos.
Os ajustes ficam em **Opções**, no menu ou na pausa, por assunto: Jogo, Tela, Som, Salas, Controle e Aparelho. Um toque no valor já muda; no nome, aparece o que ele faz.

**Botões na tela:** com o celular deitado, em **Opções**, **Controle**, os botões ficam em **Fliperama** (o de fábrica), **Lado a lado** ou **Livre**, em que cada um vai para onde você arrastar.
O lugar fica guardado no aparelho, para cada quantidade de notas, e "Voltar ao padrão" desfaz.

**Direto nos pinos:** o jogo abre deitado. Quem liga "Tela em pé", em **Opções**, joga com o celular em pé e sem botões: a esteira enche a tela, e o dedo aperta o próprio pino. Deitado, a opção
"Tocar nos pinos" leva a esteira de uma beira da tela à outra, com os pinos ao alcance dos polegares. Uma nota comprida se segura, e duas juntas pedem dois dedos. Os pontos são os mesmos, então os recordes se comparam.
Na web é igual, com o celular em pé na mão.

### Tocar com gestos
Na web e no Android (do 7 em diante), dá para tocar sem encostar em nada: na lista de músicas ou em **Opções > Controle**, escolha **Tocar com gestos** e ligue a câmera.
Encoste o polegar num dedo. Do meio da esteira para fora, o indicador, o médio e o anelar da mão esquerda tocam amarelo, vermelho e verde; os da direita, azul, laranja e, com seis cordas, roxo.
Quem abre as duas mãos no alto da imagem solta o Star Power. **Acertar o tempo** mede o atraso da câmera em doze batidas. O recorde é separado. As mãos são lidas ao mesmo tempo, no próprio aparelho, com as redes do
[MediaPipe](https://github.com/google-ai-edge/mediapipe) (Google, Apache 2.0), baixadas na primeira vez (4 MB, e mais 5,5 MB em Libras): a imagem não é gravada nem enviada. No canto da imagem aparece quantas vezes por segundo o seu aparelho lê cada mão.

Se a leitura ficar lenta, **Opções > Controle > Câmera dos gestos** tem perfis de fps (Auto, 10, 15, 20, 30, 45 e 60), de resolução e de tamanho na tela, e mostra ali mesmo a velocidade no seu aparelho. O fps é um limite: escolher 60 não faz o aparelho ler 60 vezes. No Auto, o jogo lê o quanto o aparelho aguenta sem pesar na música.

Na aba **Libras**, seis letras do alfabeto manual (V, E, A, U, L e O) são as seis cores. A escolinha ensina uma de cada vez, e a música só pede as que a pessoa já sabe. Quem usa Libras revisou os sinais. Fontes e limites em [docs/libras.md](docs/libras.md).

### Afinar a voz
Em teste, **Opções > Som > Afinar a voz** mostra a nota que você canta, ao vivo, e mede com estalos o atraso do microfone. É o começo do canto. O microfone só liga no seu toque, desliga ao sair, e nada é gravado nem enviado.

| No celular, com os dois polegares | Sala na mesma Wi-Fi |
|---|---|
| <img src="docs/celular.jpg" alt="Jogo no celular, com botões entalhados nas laterais"> | <img src="docs/sala-wifi.jpg" alt="Sala na Wi-Fi com duas pessoas, música, modo, trilhas e dificuldade"> |

```sh
make apk            # monta o APK, sem Gradle; o script diz o que falta instalar
make test-android   # confere regras, telas e toques
make apk-songs      # prepara os discos de songs_input em build/celular
```

Para tocar as suas músicas, copie o conteúdo de `build/celular` por USB para
`Android/data/br.guitarrero/files` no aparelho e abra o jogo de novo.

## Jogar com alguém

**Na mesma Wi-Fi, no Android:** um celular abre a sala, o outro a encontra sozinho. Não precisa de internet.

**Assistir:** quem tem o código da sala toca em **Assistir**; na mesma Wi-Fi, as salas em jogo aparecem sozinhas no Android. Você vê a esteira de quem toca, cerca de 2 segundos depois, e troca de pessoa num toque. O som sai do seu aparelho, só se ele tiver a mesma música.
Quem joga vê quantos assistem e fecha a plateia quando quiser.

**As suas músicas na sala:** as setas da música passam pelas do jogo e, em seguida, pelas suas. Para juntar várias, use o **Bloco**. Quem tem a música aceita enviar, a outra pessoa toca em **Receber**,
e ela vai direto de um aparelho para o outro. Fica guardada em Minhas Músicas, na aba Recebidas. Envie só o que você pode compartilhar.

**Pela internet:** precisa do servidor no ar; veja o fim desta parte.

A web e o Android entram na mesma sala, com um código de quatro letras sorteadas, como KXPR. O nome e o rosto já vêm
sorteados, e dá para trocar: são vinte rostos da turma, das assombrações e dos bichos. Cada pessoa escolhe a própria dificuldade;
com **Iguais**, vale para as duas a de quem criou a sala.

- **Dupla:** os dois dividem o ponteiro ROCHEDA e somam os pontos
- **Duelo:** cada frase de estrela vira feitiço: Breu no Quintal esconde a esteira, Corda Arrebentada mata uma trilha até
  você bater nela cinco vezes, e o Susto do Lobisomem sacode as notas
- **Lista de salas:** quem cria escolhe entre "Só com o código" e "Qualquer pessoa"; em **Ver salas**, a pública se entra num toque e a privada pede as letras. Com quem veio da lista, a voz e o envio de músicas só ligam quando os dois tocam em Voz
- **Memes:** em **Memes**, na sala e na partida, mande um som do [MyInstants](https://www.myinstants.com) para quem está com você. Cada aparelho toca direto do site, por até 8 segundos; na primeira vez o jogo pergunta se você quer receber, e o som para num toque. **Receber memes** e **Mandar memes** ficam em Opções
- **Ranking:** os dez melhores de cada música, dificuldade e número de trilhas
- **Jogadores:** com a conta sem senha, a lista mostra quem está com o jogo aberto agora. Dá para ver o perfil, adicionar como amigo e **desafiar**: a mesma música, a mesma dificuldade, sem feitiço,
  e ganha quem fizer mais pontos. Quem não quer aparecer se esconde ali mesmo. Bloquear e denunciar ficam no perfil
- **Conversa:** entre amigos, cada mensagem some 7 dias depois de enviada. Na sala, também na da mesma Wi-Fi, conversa quem está nela, e some quando a sala fecha. Com a música tocando, a mensagem
  aparece pequena, fora da esteira, e há frases prontas de um toque. Conversa denunciada fica guardada por 30 dias, para quem cuida do jogo ler
- **Torneio da semana:** três por dia, de segunda a sábado. Cada um toca na hora que quiser, com três tentativas, e os vencedores disputam a chave de domingo, com placar final às 17h.
  Quem joga ganha uma medalha para o rosto, e quem vence a semana, a coroa
- **Torneio entre amigos:** de 2 a 16 pessoas, com código ou na mesma Wi-Fi. A chave é sorteada, cada fase é um duelo ao vivo, e quem espera vê os placares

| Dupla | Duelo |
|---|---|
| <img src="docs/online-dupla.jpg" alt="Dupla: os dois no Fogo Assombrado, com o placar de cada um"> | <img src="docs/online-duelo.jpg" alt="Duelo: a esteira no escuro e uma corda arrebentada"> |

Os aparelhos se ligam sozinhos quando a segunda pessoa entra na sala, e já dá para ouvir. O microfone começa desligado e só abre quando você toca nele, em **Voz**:
aperte para falar (`V`, L3 ou o botão da tela) ou deixe no automático. Dá para falar como Lobisomem, Saci, Papagaio, Alma penada, ET de Quixadá, Boitatá ou Rádio de pilha;
"Ouvir como fico" grava 3 segundos e toca só no seu aparelho. Use fone de ouvido. A ligação é direta, então uma pessoa pode ver o endereço de internet da outra; com um servidor de
retransmissão configurado, não. Quem não quiser desliga **Voz nas salas**, em Voz ou em Opções.
Na sala da mesma Wi-Fi a voz funciona sem internet e não sai de casa.

Os botões aparecem quando o jogo sabe o endereço do servidor. Para pôr o seu no ar no Render, com o ranking no Turso,
siga [server/README.md](server/README.md).

```sh
make server        # servidor local; a web em localhost já o encontra
make test-server   # salas, ranking e conta
make test-online   # web e Android na mesma sala
```

## Suas músicas

### No navegador e no Android

Toque em **Minhas Músicas**, escolha um ou vários arquivos e espere. O jogo escuta cada gravação e cria sozinho as
quatro dificuldades, com 2, 4, 5 e 6 trilhas. Depois, mude o nome, o artista, a aba em que a música aparece e a ordem.

| Na web | No Android |
|---|---|
| <img src="docs/estudio-web.png" alt="Estúdio na web, com duas músicas e a aba de cada uma"> | <img src="docs/estudio-android.png" alt="Estúdio no Android, com a lista e os botões de nome, artista, aba e ordem"> |

- A música não sai do aparelho, a não ser que você a ponha no bloco de uma sala. Limpar os dados do navegador ou do app apaga as músicas.
- **Instrumentos:** marque uma vez os que você toca, e o jogo faz as notas deles em toda música que entrar. Quer outro? Peça na lista de instrumentos da música e jogue enquanto ele fica pronto. A voz é para cantar no microfone.
- Música guardada por uma versão antiga do jogo? **Atualizar música** traz o que faltar: notas, acordes e o instrumento mais alto. Nenhum recorde se apaga, e **Voltar às notas de antes** traz tudo como estava, com os recordes delas.
- Acorde errado? Pause a música na hora em que ele toca, abra "Acorde errado?" e escolha o certo.
- **Disco de PS1:** "Baixar para PS1" monta a imagem com as músicas que você marcar, até 98 minutos. Vem um `.zip` com `.bin` e `.cue`; no Android, em Downloads (antes do Android 10, na pasta do jogo). O disco ocupa uns 10 MB por minuto; para os cheios, use um computador.
- "Guardar cópia" põe tudo num arquivo só, e "Abrir cópia" traz de volta, até em outro navegador.
- Aceita MP3, M4A, OGG e WAV, de 15 segundos a 12 minutos e até 100 MB.
<img src="docs/disco-web.png" alt="Tela Baixar para PS1, com o nome do disco e as músicas marcadas" width="600">

- O acerto depende da gravação: batida marcada sai melhor que voz e violão.
- Essas músicas ficam fora das salas e do ranking, porque a outra pessoa não tem o arquivo.

### No PlayStation 1

Coloque cada pasta de música do Clone Hero (`notes.chart` e o áudio) em `songs_input/` e rode `make disc`.
Um MP3 solto também serve: o build escuta a gravação e cria as notas das cinco dificuldades. Um chart que só tem
Expert ganha as outras. Cabem cerca de 74 minutos por disco.

Para montar os discos temáticos do [catálogo](tools/pipeline/catalog_manifest.json) com a sua coleção, ponha os `.zip`,
as pastas ou os áudios em `raw_downloads/` e rode:

```sh
make import                                  # separa por disco e categoria, pelo artista
make missing DISC=Vol2                       # mostra o que falta
make disc DISC=Vol2                          # build/discs/GH3_Sertao_Vol2_Grunge_e_Alternativo.chd
make discs                                   # todos os volumes que têm música
```

Artista fora das regras vai para `Vol_Extras`, que também vira disco. Para mudar um artista de lugar, edite
`more_artists` no catálogo.

O projeto não baixa nem distribui músicas comerciais. Detalhes em [songs_input/README.md](songs_input/README.md).

### Letras

A letra aparece sozinha no alto da tela; a pausa tem a opção de desligar.

<img src="docs/letras.png" width="512" alt="Verso atual em dourado e o próximo em cinza, acima da esteira, no PS1">

No **PS1**, a letra entra no disco durante o build. A ferramenta procura nesta ordem:

1. um `.lrc` na pasta da música;
2. os eventos `lyric` do `notes.chart`;
3. o [LRCLIB](https://lrclib.net), uma base aberta de letras. O que ela achar fica em `lyrics.lrc`, na pasta da música.

Edite o `lyrics.lrc` para corrigir um verso ou o tempo; ele vale mais que as outras fontes e dispensa a internet no
próximo build. Apague-o para procurar de novo. `make disc LYRICS=off` não usa a rede.

```sh
python3 tools/pipeline/lyrics_baker.py songs_input/MinhaMusica    # mostra os versos como vão para o disco
```

Na **web** e no **Android**, o jogo busca no LRCLIB quando a música começa e guarda no aparelho. A busca envia só o
título, o artista e a duração. A letra de Na Gruta do Rei da Montanha é do projeto, em `assets/lyrics/`.

### A primeira vez

Quem abre o jogo pela primeira vez, na web ou no Android, é recebido por quem canta: um treino curto (apertar, segurar e arrastar; no teclado e no controle, só os dois primeiros), o convite para pôr a própria música e a primeira partida, no Médio, com 4 trilhas.
O treino repete cada passo até sair, e ninguém perde. Dá para pular em qualquer tela; em **Opções** há "Rever a apresentação". Enquanto o jogo converte a música, pular não a interrompe: um aviso no menu diz quando ficou pronta.

**Treino dos gestos** (no menu e na pausa): uma lição curta para cada recurso, na ordem que a pessoa quiser: bater sem soltar (hammer-on), soltar sem bater (pull-off), escorregar (slide), setinhas (bend), meia-lua, lua inteira, luas duplas, fogo azul (star power), ondular a nota (whammy), tocar nos pinos e tela em pé; a pinça e o alfabeto de Libras abrem a tela da câmera, que já ensina. Cada lição mostra devagar, com um polegar desenhado; depois a pessoa tenta sem pressa, com a esteira esperando por ela; por fim, no tempo. Quando não sai, uma frase diz por quê ("Soltou cedo"). Não tem ponto, e ninguém perde. No fim dá para ligar ou desligar o gesto nas partidas. Quem erra o mesmo gesto três vezes numa partida recebe, no resultado, um convite para a lição dele, uma vez por gesto.

Depois da apresentação, as dicas aparecem uma por visita, perto da coisa de que falam, e não se repetem. Quem já tem recorde ou música própria não vê a apresentação.

### Tocar na tela, com dois polegares

Combinação de 3, 4 ou 5 notas vira **dois botões, um de cada lado, e uma seta**: aperte os dois e arraste para onde ela aponta.

<img src="docs/arrastar.png" width="640" alt="Dois botões acesos no celular, cada um com uma seta para cima">

| Notas juntas | O que fazer |
|---|---|
| 3 | Os dois botões e um polegar arrasta |
| 4 | Os dois botões e os dois arrastam |
| 5, no fecho | Os dois botões e os dois arrastam, espelhados |

No Difícil e no Expert a seta aponta para **o meio, para cima, para fora ou para baixo**, sem seguir sempre o mesmo desenho; a mesma música, porém, sai igual a cada vez, também para as duas pessoas de um duelo. No Fácil e no Médio, a combinação vai sempre para o meio.

**Slide:** no Difícil e no Expert, uma fita larga às vezes passa de um trilho para o vizinho e acaba num anel. Aperte a primeira nota, segure e arraste o mesmo dedo até o outro botão, sem apertar de novo. Quem solta no meio perde a chegada.

**Hammer-on e pull-off:** nos mesmos dois níveis, uma corda une duas notas, uma para cada polegar. No hammer-on, segure a primeira e bata na segunda. No pull-off, aperte as duas e solte a primeira quando a barra chegar: a outra soa sozinha. Quem solta antes perde a segunda.

**Só com os polegares** vem ligado, põe toda dupla de notas uma de cada lado e, no Difícil e no Expert, traz setas também em notas soltas: quem não arrasta não perde nada. **Notas com seta** diz onde elas aparecem: Desligado, Difícil e Expert (de fábrica) ou
Em todas, que as traz de vez em quando também no Fácil e no Médio, sem castigo para quem não arrastar. Os dois ficam em **Opções**. Com teclado ou controle, a combinação é tocada inteira.

Nesses dois níveis chegam também, com os polegares, as **luas**, na entrada do refrão e nas explosões da música: aperte a nota e, sem soltar, siga a brasa em volta do botão. A **meia-lua** pede meia volta, para o lado que ela mostra; a **lua inteira**, a volta toda, de baixo para cima; as **luas duplas**, os dois polegares ao mesmo tempo, de baixo para cima. Sem a volta, a nota se perde.

As luas mudam a cor da fogueira lá atrás: uma lua a deixa **laranja**; as duplas, **verde**; e o verde junto com a garrafa quebrada vira o **roxo**, o mais forte. O lobisomem uiva quando o fogo pega. É só festa: os pontos são os mesmos.

Com um controle de **manche**, na web e no Android, chegam também a **meia-lua** e a **lua cheia**, uma no fim de cada frase: toque a nota e gire o manche meia volta ou a volta inteira, para qualquer lado.
Valem o mesmo que as outras notas, com um brilho a mais; no manche, quem não gira só perde o brilho.

### Vibração e luzes: também para jogar sem ouvir

Na web e no Android, a **vibração** já vem ligada, no celular ou no controle:

| Momento | O que se sente |
|---|---|
| Batida | toque curto, mais forte no começo do compasso |
| Erro | vibração longa |
| Cachaça ganha ou multiplicador novo | dois toques |
| Combinação de 3 notas ou mais | golpe cheio |
| Fogo azul | zumbido fraco, sem parar, até a cachaça acabar |
| Corda arrebentada, fim de jogo | as mais fortes |

**Luzes na batida** vem desligada. Na cor do acorde que está soando, um clarão discreto acende no horizonte e na borda da tela;
o "IUUUH!" do erro aparece escrito. Pisca no máximo três vezes por segundo. As três ficam em **Opções**, no menu ou na pausa,
junto de **Som aberto no fogo azul**, que desliga o eco da música enquanto a cachaça dura.

<img src="docs/luzes.png" width="640" alt="Clarão avermelhado no horizonte, no acorde de dó, com o erro escrito">

No PS1, **Jogar sem ouvir** fica na pausa: as mesmas luzes, em dourado, sem vibração. O navegador do iPhone não deixa sites vibrarem.

Para pôr o rosto da sua família na banda, veja [assets/faces/README.md](assets/faces/README.md).

## Compilar

Em Ubuntu ou Debian:

```sh
make setup      # instala PSn00bSDK, emulador de teste e dependências em ~/toolchains
make disc       # gera dist/guitarrero.{bin,cue,chd}
make test-e2e   # joga todos os modos sozinho e confere acertos, sincronia, fps e progresso
```

## Versões

Todo push na `main` compila, testa e publica uma release. O número segue os commits: `feat:` sobe o segundo
dígito, `fix:` e os demais sobem o terceiro. Commits só de `docs:`, `ci:`, `test:` ou `chore:` não geram release.

## English

**Guitarrêro** is a free Brazilian rhythm game in the style of Guitar Hero, for **Android**, the **web browser** and the original
**PlayStation** (PS1/PSX homebrew, written in C with PSn00bSDK). A band of wooden puppets, inspired by *mamulengo*, the popular puppet
theatre of Northeastern Brazil, plays around a bonfire while folklore creatures come to listen.

- Turn your own songs into note charts on the device, or load Clone Hero `.chart` songs; nothing is uploaded
- Build a playable PS1 disc image from your songs, right in the browser or on Android
- Co-op and duel on the same Wi-Fi, with voice chat
- Playable without hearing: vibration, lights and synced lyrics

[Download the latest release](https://github.com/L1NDS0N/guitarrero/releases/latest) (`.apk` for Android, `.chd` for PS1 emulators). The game is in Portuguese.

## Aviso

Projeto de fã, sem fins lucrativos e sem vínculo com Activision, Sony ou a série Guitar Hero. O disco traz só músicas
próprias; respeite os direitos das músicas que você adicionar. Fontes sob SIL OFL
([créditos](assets/raw/LICENCAS.txt)).
