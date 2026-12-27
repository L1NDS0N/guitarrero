# Guitarrêro: regras do projeto

Jogo de ritmo para PlayStation 1 em C (PSn00bSDK 0.24). Alvo final: PCSX ReARMed num
Game Stick Lite M8. Tema: família em volta da fogueira, folclore brasileiro, cordel.

## Regras inegociáveis
- **Zero ponto flutuante** em `/src`. Só inteiros e ponto fixo (`<< 12`). `make build` falha
  se o ELF tiver rotinas de soft-float.
- **Vídeo:** 512x240 NTSC progressivo, double buffer (`DISPENV`/`DRAWENV`) + Ordering Table.
  O pixel não é quadrado: 1 unidade em Y = 1,6 em X (o fator está na linha 0 das matrizes).
- **Relógio mestre = CD-DA.** Posição lida com `CdlGetlocP` (subcanal Q, 75 setores/s) e
  interpolada pelo VBlank. **NÃO use `CdlGetlocL`**: faixa de áudio não tem cabeçalho de
  setor e o comando devolve erro 0x80, tanto no console quanto no PCSX ReARMed.
- **Nada de ler dados do CD com a música tocando.** Chart vai inteiro para a RAM antes.
- Efeitos curtos ficam na SPU (`.VAG`).
- O áudio de cada faixa ganha `LEADIN_MS` de silêncio no início; os tempos do chart já saem
  deslocados. O valor existe em `tools/common.py` e chega ao C por `assets_gen.h`.
- **Controles (sem palhetada):** L2 verde, L1 vermelho, R1 amarelo, R2 azul, X laranja,
  Quadrado roxo (6ª pista, só na dificuldade 6 CORDAS), Select/Cima = Star Power ou feitiço, Start = pausa.
- **Multiplicador sem teto:** dobra com 10, 30, 70, 150, 310... seguidas (`need`); no Fogo Assombrado (modo azul) vale o dobro e cada nota conta por duas. Mesma conta em `play.c`, `game.js` e `Rules.java`,
  e o limite em `server/songs.js`. Mudou a regra, recorde e ranking ganham chave nova (`/2`, `best2/`, `scores2`): pontos de regras diferentes não se comparam.
- **Velocidade da esteira** só estica a distância Z das notas; janela de ±110 ms e relógio não mudam.
- **Nada de áudio comercial:** o repositório não baixa nem publica gravações de terceiros; `songs_input/` e `raw_downloads/`
  ficam fora do Git, e o site publica só as músicas próprias do projeto. Vale para letras: só as do projeto (`assets/lyrics/`).
- **CPU:** o quadro cabe em 263 linhas; o log `[AP]` do autoplay mostra `cpu=` (hoje até ~247). Acima disso cai para 30 fps.
- **Issue antes de código:** feature nova ou lote de correções começa com uma issue no GitHub com o planejamento
  (ou o levantamento dos defeitos); os commits e o PR citam a issue.
- Commits atômicos ao concluir cada etapa validada.

## Comandos
- `tools/setup_toolchain.sh` instala SDK, core e dependências em `~/toolchains`
- `make import` (organiza `raw_downloads/`) -> `make missing` -> `make discs` ou `make disc DISC=Vol2`: discos temáticos em `build/discs/`
- `make apk` (sem Gradle, < 4 MB) | `make test-android` (JVM) | `tests/android_device.sh` (adb; o CI roda em API 21 e 34)
- `make web` exporta notas, áudio e arte | `make web-serve` | `make test-web` (Chromium, tempo real, ~80 s)
- `make server` | `make test-server` | `make test-online` (web e Android na mesma sala) | `make server-url URL=...` liga os jogos ao servidor
- `make test-cena` (visitas dos bichos e das lendas, no computador) | `make build` | `make disc` | `make test-e2e` | `make clean`
- Saída: `dist/guitarrero.{bin,cue,chd}`

## Mapa
- `tools/generate_assets.py` arte -> `.TIM` + `TEX.PAK` + `assets_gen.h` (`sculpt.py` relevo 2D, `tim.py` VRAM); `troupe.py` (com `render3d.py`) faz a foto da turma, `assets/raw/turma.png`, à mão;
  `hd_atlas.py` roda o mesmo gerador 4x maior para a web (`web/assets/hd.webp`): medida em pixels de textura nova no gerador leva `* HD`
- Arte só da web e do Android (o PS1 fica com a dele): `tools/pins.py` pinos, alvos, flechas, tábua da esteira e moldura do menu, em relevo 3D; `motifs.py` a gravura de cada cor (figuras; padrões no Fogo Assombrado);
  `fire.py` fogo simulado; `icon.py` ícone com a turma, à mão (rode depois de `troupe.py`).
  `wood.py` faz da turma, dos bichos e do quintal mamulengos: rosto esculpido (`face`), o resto com veio e tinta gasta (`WEAR`). Os três primeiros têm folha: `python3 tools/pins.py folha.png`
- HUD do PS1: as mesmas peças reduzidas por `tools/ps1_hud.py`, dentro do executável (`hud_gen.c`) e não no `TEX.PAK`, que é também o cenário da web e do Android. São dois pacotes no mesmo lugar da VRAM, por cima da HUD antiga: `plaza_pak`, a praça de `entrance.c`,
  e `hud_pak`, que volta com a cortina fechada. Desenho em `hud.c`; `g.shut` é a cortina e `g.fall`, as peças descendo. A soma `ps1.sum` não olha `ps1_hud.py`: mudou, rode `tools/build_molde.sh`
- HUD da web e do Android: `tools/hud3d.py`, à mão com Blender (`bpy`), esculpe balança, botija, Seu Zé, tolda, casario e plateia em `assets/raw/hud3d.webp`; `tools/hud_art.py web/assets` junta verga,
  cortina, medalhões, placas e o calçamento e grava `hud.webp` e `hud.json` (peças em `pos`, canto em `at`, eixos em `marks`); o Android recebe a mesma folha pela metade (`export_android.py`)
- `web/js/props.js` = `Props.java` (o que cada peça faz: lenha, galo, ouro, cara e braço de Seu Zé, balanço, cortina; conferido por roteiro), `hud.js` = `Hud.java` (desenho e medidas), `entrance.js` = `Entrance.java`
  (entrada). A entrada corre `pre` ms antes de o som começar, com o relógio negativo: a música e a janela de acerto não mudam. Praça, cortina e contagem acabam em `clear`, o instante em que a primeira nota aparece na esteira, conforme a dificuldade e a velocidade (`tests/entrance_test.mjs`). Na largada o relógio do Android alcança o som devagar (`launch` em `Clock.java`), e `DeviceSound` manda tocar antes, pelo atraso medido na partida anterior. Toque pula e não vale como nota; na sala só pula a imagem. "Menos movimento" (`calm`) tira entrada, cortina
  e balanço. No Android com os botões na tela, as peças de baixo sobem, menores. Na HUD o azul fica só no fogo
- Primeira vez: `web/js/intro.js` = `Intro.java` (boas-vindas, treino com as regras da partida, a música da pessoa, primeira partida no Médio, em 4 trilhas) e dicas em `web/js/tips.js` = `Tips.java` (uma por visita, cada uma uma vez, nunca com a música tocando); textos e notas do treino em `shared/apresenta.json`
  (cópia em `web/data/`, conferida). Guardado em `intro` e `tips` (na web, dentro de `guitarrero`); quem tem recorde ou música própria não a vê. Teste que não é dela grava esse estado (`SEEN` em `web_e2e.cjs`, `Phone` em `Check.java`): nada de desvio no código. O polegar é de `tools/thumb.py`, à mão; no Android ele ocupa, na folha, o lugar da viola, que é só do PS1
- `shared/phrases.json` moldes das frases das três versões, só ASCII (`^` abertura, `*` intensidade, `@` chamamento); `tools/build_phrases.py` gera o C e recusa a que não cabe em 512x240
- `tools/build_sfx.py` `assets/sfx/*` ou síntese -> `.VAG` + `SFX.PAK`; origem e licença de cada som em `assets/sfx/ORIGENS.md` (só da casa, domínio público ou CC0). No modo azul a música se abre: `wide` em `sound.js` e
  `DeviceSound`, e a reverberação da SPU em `audio.c`, que ocupa o fim da memória de som. O som original segue inteiro, para o relógio não mudar. Som de bicho, só no menu
- Música de fábrica: `tools/house_song.py` (Grieg, 1875, arranjo e letra da casa), a única que vai para o site, o APK e o disco. As cinco de `demo_songs.py` são só dos testes: `tests/songs/` na web e no Android, `build_disc.py --demo` no PS1
- `tools/chart.py`, `tools/build_disc.py` músicas -> `.CHT`, `SONGS.BIN`, `iso.xml`, imagem
- `src/`: `main` fluxo, `menu` telas e loja, `game` laço, `play` regras, `board` esteira, `hud`, `entrance` praça antes da música, `scene` cenário, `pets` bichos, `legends` lendas (`scene_int.h` liga os três), `save` Memory Card
- `tools/pipeline/`: `chart_reducer.py` dificuldades, `mp3_transpiler.py` áudio -> chart, `import_library.py` `raw_downloads/` -> `songs_input/<Disco>/<Categoria>/`,
  `lyrics_baker.py` letra (`.lrc`, chart ou LRCLIB) -> `.PSXLYRIC`, no disco `SONGnn.LYR`; a leitura é igual em `web/js/lyrics.js` e `Lyrics.java`,
  `export_web.py` músicas -> `shared/` e `web/`, `catalog_manifest.json` artista -> disco (`more_artists`, `aliases`)
- Estúdio (música da pessoa -> notas, no aparelho): `web/js/transcribe.js` = `Transcriber.java` (resultado idêntico, conferido) = `mp3_transpiler.py` + `chart_reducer.py`; os acordes, em `harmony.js` = `Harmony.java` = `chord_finder.py`;
  mudou um, mude os três. Guardado por `web/js/studio.js` (IndexedDB) e `Studio.java`; nada é enviado
- Instrumentos separados (issue 96): `web/js/band.js` (rede, trabalhadores) -> `separa.js` + `shared/ouvido/ouvido.c` (redes do Spleeter em WebAssembly; mudou o C, rode `tools/build_ouvido.sh`) -> `ear.js` (faixa -> notas de guitarra, baixo, bateria, teclado ou voz; pesos em `ear-fit.js`).
  Um código só: o Android abre o mesmo JS num WebView de um ponto (`WebEar.java`, página em `android/ouvido/`; do Android 8 em diante) e o computador o roda com Node (`tools/pipeline/ouvido.mjs`, em `listen` do `mp3_transpiler.py`). As redes (`web/assets/ouvido/*.net`, 6 MB cada) não vão no APK: `Nets.java` baixa e confere.
  Sem internet, memória ou SIMD, vale o gerador antigo (`transcribe.js` = `Transcriber.java`), que ouve a banda toda junta: a música fica com `gen` 1 e a tela oferece refazer. Pergunta e troca em `parts.js` = `Parts.java`; as notas dos outros ficam em `parts`, com recorde próprio (`id~rev.instrumento`).
  Medir ou ajustar: `python3 tools/pipeline/ear_fit.py pasta`; teste rápido: `node tests/ear_test.mjs`. Voz inventada não serve de teste: as redes só conhecem gente cantando
- Notas do Estúdio: `web/js/edit.js` = `Edit.java` (contas puras, roteiro em `tests/edit_test.mjs`); refazer e voltar em `redo.js` = `Redo.java`, guardados por `studio.js` e `Studio.java`. Mudou o mapa que o gerador faz, some 1 em `GEN` (`transcribe.js` e `Transcriber.java`): as músicas guardadas passam a oferecer refazer.
  A ficha tem `gen`, `rev` (entra na chave do recorde), `hand` e `back`. No Android, quem diz qual arquivo de notas vale é o `catalog.json`: grave o arquivo novo antes e troque o catálogo por último
- `android/src/br/guitarrero/`: `Rules` (igual a `web/js/game.js`, conferido por roteiro), `Game` telas, `Board`, `Yard`, `Library`,
  `Yard` anda o cenário e `GlStage` o pinta com OpenGL ES 2, numa Surface por baixo da tela de notas (abaixo de 40 fps fica mais leve: `SHARP` em `MainActivity`), `Clock` relógio da música, `DeviceMidi` MIDI, `DeviceSound` som, `DeviceDecoder` arquivo -> PCM, `MainActivity`; só esses cinco últimos e `WebVoice`, `WebEar` e `WebHand` usam Android fora de `android.graphics`,
  e `tests/android/stubs` imita esse pacote. Compila com a API 23: o que é mais novo vai por reflexão
- Guitarrinha e MIDI no Android: `Pads.java` (mapa por aparelho em `pad/<descriptor>`; sem mapa é controle comum e segue o caminho antigo da `MainActivity`), `Midi.java` (bytes -> cores, `midi/<id>`), tela em `PadScreen.java`. Os apertos chegam por cor (`color` em `Game`), não por botão.
  Em aparelho com mapa, o direcional é palheta: só vale no menu. Modelo novo em `KNOWN` só com fonte citável. `DeviceMidi.java` é a única que usa `android.media.midi`: o Android 5 não pode carregá-la, e `tests/android_test.sh` confere
- Tocar na tela: `web/js/thumbs.js` = `Thumbs.java`, aplicado às notas ao começar, só para quem toca. De 3 notas em diante são dois botões, um de cada lado, e o resto é arrastar (`pull`: para o meio, para cima, para fora ou para baixo; no Fácil e no Médio, só para o meio), sempre;
  As direções saem de um saquinho (`sack`) com a semente tirada das próprias notas: a mesma música dá as mesmas setas a cada partida, na web e no Android, e a combinação não muda com as opções de cada um. Conferido por `tests/thumbs_test.mjs`. Os arrastos vão a `step` em quatro bits por lado; perto da beira da tela o caminho curto vale.
  Só vale o arrasto do dedo que apertou aquela nota, depois de apertar, em até `HOLD` ms e na direção da flecha; soltar ou ir para o outro lado erra na hora (`slip`: a esteira apaga e a flecha se parte; acerto: o pino voa, `gone`).
  "Só com os polegares" (`split`) vem ligado e, no Difícil e no Expert, põe seta também em nota solta com folga (`soft`: não arrastar não custa nada, e arrastar é só enfeite); "Notas de arrastar" (Fácil e Médio, sem castigo), desligado. Vale o número original de notas (`worth`), então placar e ranking comparam. Teclado, controle e PS1 tocam a combinação inteira
- Tocar com a mão (issue 10): `web/js/camera.js` (câmera, MediaPipe Hand Landmarker em `hand-worker.js`, arquivos em `web/assets/mao/`) -> `hands.js` (21 pontos por mão -> pista; `PRESS` e `FREE` são a distância do polegar ao dedo pelo tamanho da mão) -> `air.js` = `Air.java` (fila com a hora de cada beliscão).
  As regras correm `lag` ms atrás do som, o que a câmera demora, medido na hora: a janela de ±110 ms não muda. Cada mão toca um dedo por vez: acorde vira uma nota de cada lado (`thumbs` com `air`), sem arrastar. Só sozinho; recorde próprio, com `/mao` no fim da chave, e fora do ranking. Telas em `maos.js`.
  No Android é o mesmo JS num WebView (`WebHand.java`, página em `android/mao/`, conversa em `Hand.java`; do Android 7 em diante): tela inteira no ajuste, quadrinho na partida. O motor e o modelo (17 MB) não vão no APK: `Nets.java` baixa e confere por `web/assets/mao/arquivos.json`. Trocou um deles, mude tamanho e soma ali e em `SIZE` de `camera.js`.
  A imagem nunca sai do aparelho nem é gravada. Teste sem câmera: `node tests/hands_test.mjs`, com pontos lidos de mãos sintéticas (`tools/maos_sinteticas.py`, à mão); o E2E da web faz de `tests/maos/gestos.webp` a câmera
- Luas no toque (#115; decisão do dono): com os polegares, no Difícil e no Expert, aperta e dá a volta no botão com o mesmo dedo; **sem a volta, a nota se perde** (diferente do manche, onde só falta o brilho). `orbit` em `moons.js` = `Moons.java` escolhe a nota (uma por frase, com o polegar livre até `till`), `Curl` em `thumbs.js` = `Thumbs.java` mede o quanto o rumo do dedo virou, sem centro nem tamanho,
  e `game.js` = `Rules.java` julga. Os bits das voltas vêm depois dos das setas. Vale os mesmos pontos, então o ranking não ganha chave nova. Quem começa a partida no controle recebe as do manche
- Luas do manche (só com controle de manche em uso; no teclado e na guitarrinha a nota é a de sempre): `web/js/moons.js` = `Moons.java`, conferido por `tests/moons_test.mjs`. Uma por frase de 8 compassos, na última nota solta com folga; depois de três meias, a cheia.
  O giro vale para os dois lados e em qualquer manche; perder a lua só perde o brilho, e o placar não muda, por isso o ranking não ganha chave nova. `busy` impede o manche para cima de soltar o Star Power. Desenho em `moonview.js` = `MoonView.java`, folha `web/assets/luas.webp` de `tools/moons.py`, à mão
- Vibração (ligada; zumbido no fogo azul) e luzes na batida (desligadas): `web/js/feel.js` = `Feel.java`, conferido por roteiro; no PS1, só luz, `draw_silent` em `hud.c`. No máximo 3 pulsos por segundo.
  O clarão no horizonte é `lamp` em `scene.c`, na cor do acorde; discreto, o quintal fica no escuro. Vibração nova: escolha o nível em `tap`, que uma fraca não corte uma forte
- Etiquetas e abas das músicas da pessoa: `web/js/tags.js` = `Tags.java`, conferido por `tests/tags_test.mjs`: lê artista, álbum, gênero e ano do arquivo e diz a aba de cada música (`places`). `cover` acha a capa dentro do arquivo (JPEG ou PNG; a do OGG, não): nada se guarda à parte, e ela aparece no quadro da turma
  `tab` é o que a pessoa escolheu; em "Minhas músicas", a aba do artista ou do gênero (duas ou mais) sai sozinha, em `place` na web e `category` no `catalog.json`. A escolha fica em `order` na web e `ordem` no Android
- Vida de quem joga (resumo da partida, estatísticas, conquistas, suvenires, adornos): contas puras em `web/js/life.js` = `Life.java` e `prize.js` = `Prize.java`, conferidas por `tests/life_test.mjs`; textos, metas e âncoras dos rostos em `shared/vida.json` (cópia em `web/data/`).
  Telas em `vida.js` = `LifeScreen.java`. Guardado em `vida` na web e em `life`, `prize` e `last` no Android; o robô não conta. `off` em `game.js` e `Rules.java` é o quanto cada nota foi adiantada ou atrasada, só para o resumo.
  Conquista nova: linha em `vida.json`, com `stat` que `measure` conheça. Desenhos: `tools/vida_art.py` (à mão), na ordem de `suvenires` e depois `adornos`. O nome sorteado fica em `nick` e só vira `name`, o que sai do aparelho, ao entrar numa sala.
  Sons do fim (`fim.mp3` e `cem.mp3`, só web e Android): `tools/end_sfx.py`, à mão, sem gravação nenhuma
  Na conta (#97) vão só as conquistas (`got`), e com elas os adornos; números, histórico e fragmentos são de cada aparelho. Metas do dia: nunca duas do mesmo `stat`
- Disco de PS1 feito no navegador: `web/js/disc.js` (setores, ISO 9660, `.CHT`, `.LYR`, `SONGS.BIN`, `.cue`; mesmos formatos de `chart.py` e `build_disc.py`), `burn.js` som e `.zip`. O jogo vem pronto em
  `web/assets/ps1.pak`: mudou `src/`, efeitos, arte ou frases, rode `tools/build_molde.sh`, que o teste da web confere. `tests/disc_test.mjs` compara setor a setor com o mkpsxiso e o E2E joga o disco
- Acordes: `chords` no JSON das notas, tirado de `E "chord X"` no `notes.chart` ou achado no som pelo Estúdio; `web/js/chords.js` dá a cor de cada um e os palpites para corrigir na pausa (`guesses`). Android: `Chords.java`. Barra de notas, acordes, cor e cordas ligam e desligam em Opções (`OPTIONS` em `main.js` e em `Game.java`)
- Barra do topo: `web/js/past.js` = `Past.java` (contas por coluna, conferidas por roteiro): a música inteira, só o que já passou, da linha do meio para as pontas; `drawBar` em `hud.js` e `bar` em `Hud.java` pintam cada coluna uma vez, numa imagem guardada
- Luz de fogueira: `web/js/ember.js` = `Ember.java`, com as peças `HALO_*`, `EMBER`, `FAISCA` e `PUFF` da folha da HUD. `fire` é o clarão com faísca e fumaça; `aim`, o fio de fogo com fuligem e o gesto de quem aponta; azul só no Fogo Assombrado, na nota que enche a garrafa e na plaquinha DALE. Brilho novo na esteira sai daqui. `still` (menos movimento ou aparelho fraco) deixa parado
- Cordas da esteira: `web/js/strings.js` (vibra no acerto, engrossa na nota segurada, afrouxa no erro, arrebenta ao perder 30 ou mais seguidas); `Cords.java` é igual
- Sala de 2, 3, 4, 6 ou 8 pessoas (`size`): com três ou mais, o placar vem de todos numa mensagem (`crowd`), o feitiço pega quem está na frente, o fim traz colocação (`place`) e quem sai não para a partida; começa quando todos os presentes estão prontos, sem encher.
  Sem ligação direta (voz e envio de músicas são de um para um: `linked`), e versão antiga (`v` abaixo de 3) só entra em sala de duas. Na tela: `drawCrowd` em `hud.js` = `crowd` em `Hud.java`
- Sala na mesma Wi-Fi (Android ↔ Android, sem servidor): `LanHost.java` é `server/rooms.js` em WebSocket puro dentro do aparelho (mesmo protocolo; o anfitrião entra por `ws://127.0.0.1`) e manda um beacon UDP por segundo na porta `Lan.PORT`; `Lan.Finder` escuta e lista as salas vistas há menos de 3 s. MulticastLock e IP entram por `Lan.Wifi` (MainActivity). Partida de LAN não vai para o ranking; mudou o protocolo, mude `rooms.js`, `LanHost` e `Online`
- Bloco de músicas da sala (na Wi-Fi e na internet): `web/js/block.js` = `Block.java` (lista, sim de quem manda e de quem recebe, telas), `share.js` leva os arquivos pela ligação direta, nunca pelo servidor, e o Android usa o mesmo na página da voz.
  A ficha de cada música (`Card.java` = `card` em `server/songs.js`) diz tamanho, duração e soma; o que chega é conferido e fica guardado no Estúdio, na aba Recebidas (`receive`), sem duplicar; os provisórios somem ao sair da sala. Quem tem a própria gravação recebe só as notas, encaixadas pelo começo (`off`). `share` em `rtc.js` abre a ligação mesmo com a voz desligada. O que falta é perguntado no meio da tela, uma vez por música (`#receber` = `drawTaking`); "Sempre receber" (`take`, só neste aparelho) pula a pergunta, menos com quem veio da lista pública (`met`). O seletor da sala passa também pelas músicas da pessoa (`choose` no Android, `put(id, true)` na web) e troca a da vez; `same` na sala é a mesma dificuldade para os dois
- Atualização do app: `Update.java` procura na última release, baixa e confere a soma; `install` em `MainActivity` entrega ao Android e `Installed` recebe a resposta. Tela Sobre em `Game.drawAbout`.
  Só funciona entre versões com a mesma assinatura: os segredos `ANDROID_KEYSTORE_B64` e `ANDROID_KEYSTORE_PASS` do repositório. Sem eles, cada versão sai com uma chave nova
- `shared/` formato comum das notas (ver README); `web/` site estático da Vercel: `game.js` regras (iguais a `play.c`),
  `view.js` esteira, letra e recados, `yard.js` pinta o cenário e a madeira com WebGL 2 (sem placa de vídeo, o WebAssembly pinta como no console), `art.js` desenhos em alta e nitidez conforme o aparelho, `sound.js` relógio e efeitos, `input.js`, `main.js` telas, `config.js` endereços
- Lendas ao fundo: quadros por ciclo em `GAIT` (`generate_assets.py`); `cycle` em `scene.c` é quanto se anda por ciclo. Mudou o alcance do passo, mude os dois, senão o pé escorrega
- Cordas do mamulengo: `string` em `scene.c`, da cabeça e das mãos (`hold`) até sumir no escuro, bem sutis; no PS1 só nos dois da frente, por causa da CPU. No fim de jogo (`fall`) afrouxam e a turma senta
- Movimento de mamulengo (`scene.c`): quem se mexe é a corda. `tug` troca a senoide por puxão, repique e parada; `pend` é o peso pendurado (cabeça, mãos e, atrasado, o cotovelo: `lift`);
  `hop_at` é o pulinho, que só avança no ar e só troca de quadro ali. Altura e inclinação: `leg[]` nas lendas, `jig[]` nos bichos, `swing` nas aves. `wire` é a cordinha deles, só na web e no Android
- Bichos: desenho e quadros em `tools/animals.py` (tamanho no disco por bicho; a folha sai com `python3 tools/animals.py folha.png`), comportamento em `src/pets.c`: visita pelo chão, visita pelo ar e moradores.
  Toda visita, de bicho ou de lenda (`src/legends.c`), segue um roteiro de passos (`plays`, `Step` em `scene_int.h`): chega, faz algo com o cenário, reage e sai; o último passo é a saída, para onde se corta no susto e no fim de jogo.
  A lenha estala com `fire_crack` (no erro, no fogo azul e nos roteiros) e todos reagem a `boo`. Ordem sorteada por saco (`Bag`), igual para a mesma semente. `make test-cena` mede quanto duram e de quanto em quanto tempo vêm;
  `build/cena_test_web fotos PASTA saci` tira os quadros de uma visita
  Lugar livre na tela é o chão entre a esteira e a banda; o resto fica coberto. `_gap` em `tim.py` encaixa os miúdos nos buracos da VRAM. Os quadros vão sem as bordas vazias: o recorte sai em `crop[]` e `figure`, em `pets.c`, devolve cada um ao lugar. Asa é `wing` (braço e mão, em 3D)
- Menu da web e do Android = menu do PS1, com as medidas de `menu.c` em `--x`/`--y` no CSS e em `mx()` no `Game.java`: `#itens` (principal) e `#lista` (músicas). `?nitido` (só local) força a alta nos testes
- Cenário da web = `src/scene.c`, `pets.c` e `legends.c` em WebAssembly (`shared/cena/`), com posições em 1/8 de ponto (`SUB`; medida fixa de tela em `scene.c` vai em `PX()`); mudou a cena, rode `tools/build_cena.sh`, que o teste da web confere. No Android é a mesma cena: `tools/wasm2java.py` converte `cena.wasm` em `Cena.java` no build, e a largura acompanha a tela (`view_w`). Função de C muito grande vira método que o Java não compila: `javap` acima de 8000 bytes, divida
- Trilhas: 2, 3, 4, 5 e 6 na web e no Android (padrão 4, no Médio, só para quem nunca escolheu); o PS1 tem 5 e 6. A de 3 não vai no arquivo: `masks` em `game.js` = `three` em `Rules.java` a tira da de 5, e `server/songs.js` faz a mesma conta para conferir o placar (tabela `scores3`)
- Lista de salas: `drawLobby` em `main.js` = `Lobby.java`; no servidor, `waiting` e `meet` em `rooms.js`. Sala nasce privada; com quem veio da lista a ligação direta só abre com o sim dos dois (`linked`), porque ela mostra o IP. Jogo antigo entra sem `v` e a sala de 3 trilhas passa a 4
- `server/` salas e ranking (protocolo no README de lá): `index.js` WebSocket, `rooms.js` salas, `songs.js` confere placar, `db.js` Turso.
  Clientes: `web/js/net.js` e `Online.java`; mensagem nova muda os três. Endereço em `shared/server.json`; chaves só no painel do Render
- Nome e rosto: `web/js/perfil.js` = `Names.java`; sorteio e chaves em `shared/nomes.json`, na ordem da folha de `tools/retratos.py` (`web/assets/retratos.webp`, à mão). Só rostos da casa: pela rede vai a chave (`pic`), nunca imagem, e a desconhecida vira o primeiro. Nome de 2 a 20 letras, com o mesmo limite em `server/index.js`; nome repetido ganha " 2" só na tela, e o ranking recebe o puro
- Conta sem senha (`server/accounts.js`, `pack.js`; segurança e correspondência dos campos no README de lá): `web/js/cloud.js` = `Cloud.java` (chave, envio agrupado, só fora de partida), `pack.js` = `Pack.java` (junção, por roteiro em `tests/pack_test.mjs`), telas em `vault.js` = `CloudScreen.java`.
  Uma linha por pessoa, até 32 KB. Ajuste novo que vale em qualquer aparelho entra em `SETTINGS` nos três lugares; número que soma vai em `sum`, por aparelho (`count`). Atraso do som, controles e nitidez não sobem; título de música, nunca. A chave não pode ir para registro, endereço nem para as preferências do Android
- Quem joga pela internet (issue 111): `server/people.js`, com toda escolha em `RULES`; contas e falas em `web/js/folk.js` = `Folk.java`, por roteiro em `tests/folk_test.mjs`, telas em `gente.js` = `FolkScreen.java`. Só com a conta sem senha, e só depois do aviso (`folk`).
  Para fora vai o número público, nunca o da conta; a chave vai em `me`, a primeira mensagem de cada conexão (`hello` em `net.js`, `me` em `Online`). Desafio é uma sala comum no modo `desafio`. No Android, fora da tela a pessoa sai da lista.
  Chat da sala: `server/papo.js` = `LanPapo.java`, contas em `papo.js` = `Papo.java` (mesmo roteiro), telas em `conversa.js` = `PapoScreen.java`; nada vai ao banco. Balões do Android em `Speech.java`. Prazo ou texto do aviso mudou, mude nas telas e no README de lá
- Torneios (issue 109), uma tela com duas abas: `web/js/torneio.js` = `CupScreen.java`, falas em `cup.js` = `Cup.java`, por roteiro em `tests/cup_test.mjs`. O servidor sobe antes dos aplicativos.
  Da semana: `server/week.js`, toda escolha em `RULES`. Vagas, sorteio e chave são contas sobre as tentativas guardadas (`semana`) e a hora: nada de passo gravado à parte. A tentativa é a partida de sempre, sozinha e sem pausa: `trial` em `main.js` e `Game.java`; o fim (`sent`) se repete até ter resposta. Só músicas do jogo.
  Entre amigos: `server/cup.js` = `LanCup.java` (na Wi-Fi, dentro de `LanHost`; mudou um, mude o outro), sobre as salas de duelo (`match`, marca `cup`: sem sala de espera, voz nem ligação direta). Não vale pontos nem prêmios. O que o anfitrião da Wi-Fi manda passa por `Lan.sane`.
  Prêmios são conquistas de `shared/vida.json` com `stat` `cup.*`, que só entram por `award`; adorno novo pede `tools/vida_art.py`
- Voz e ligação direta: `web/js/rtc.js` é um só; o Android o abre num WebView de um ponto (`WebVoice.java`, página em `android/voz/`), e `Talk.java` guarda os ajustes. Menu: `voice.js` = `drawVoice` em `Game.java`.
  Com duas pessoas na sala a ligação abre sozinha; o microfone só abre no toque da pessoa e fecha com gente nova. Sem TURN ela mostra o IP: linha curta na sala, e "Voz nas salas" desliga tudo. O placar vai pelos dois caminhos, vale o de `n` maior. `sync.js` = `Sync.java` (relógio e placar previsto), por roteiro; números em `tests/net_sim.mjs`.
  Filtros em `web/js/filters.js` (AudioWorklet, o mesmo no WebView; `Talk.FILTERS` repete a lista, conferido): a posição vai em `oi.f`, filtro novo só no fim; o atraso do filtro fica em até 14 ms, porque o navegador soma uns 20. Medidas: `node tests/filters_test.mjs [pasta das amostras]`. `tests/antigo/` é a voz da 0.20, para conferir a compatibilidade.
  Na sala da Wi-Fi é igual, sem STUN, sem internet e sem aviso: `LanHost` repassa a sinalização e `Signal.java` = `server/signal.js` confere na ida e na volta. Endereço `.local`, que o WebView às vezes manda, vira o IP da pessoa (`Signal.place`).
  `signal.js` limita a sinalização; `ice.js` faz a credencial do TURN com chaves só no Render
- `tests/run_e2e.sh` autoplay + `human.py` (aperta botões), `card.py` (Memory Card), `pipeline_test.py` + RetroArch; `tests/mosaic.py` junta fotos
- `.github/workflows/build.yml` + `tools/next_version.sh`: release automática na `main` pelos prefixos dos commits
- `tests/headless.py` frontend libretro mínimo: roteiro de botões, screenshots, TTY
- Textos em C usam Latin-1 (`\xEA` = ê), igual à fonte e ao `SONGS.BIN`.
