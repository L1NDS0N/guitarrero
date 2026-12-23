<h1 align="center">Guitarrêro</h1>

<p align="center"><b>Jogo de ritmo estilo Guitar Hero para PlayStation 1, com fogueira, sanfona e folclore brasileiro.</b><br>
Feito em C puro, roda no PCSX ReARMed, no RetroArch e em consoles retrô como o Game Stick Lite M8.</p>

<p align="center">
<a href="https://github.com/L1NDS0N/guitarrero/actions/workflows/build.yml"><img alt="build" src="https://github.com/L1NDS0N/guitarrero/actions/workflows/build.yml/badge.svg"></a>
<a href="https://github.com/L1NDS0N/guitarrero/releases/latest"><img alt="Baixar" src="https://img.shields.io/github/v/release/L1NDS0N/guitarrero?label=baixar&color=e8742c"></a>
</p>

<p align="center"><img src="docs/gameplay.png" width="640" alt="Esteira de notas em frente à fogueira, com sanfoneiro, zabumbeira, triângulo e guitarra"></p>

| Menu em papel de cordel | Star Power: a fogueira fica assombrada |
|---|---|
| <img src="docs/menu.png" alt="Menu de músicas do Guitarrêro"> | <img src="docs/star-power.png" alt="Star Power com fogueira azul e lobisomem no fundo"> |

| Co-op | Duelo com o Lobisomem | 6 CORDAS |
|---|---|---|
| <img src="docs/co-op.png" alt="Tela dividida com guitarra e baixo"> | <img src="docs/duelo.png" alt="Batalha contra o Lobisomem"> | <img src="docs/6-cordas.png" alt="Esteira com seis pistas"> |

*English: Guitarrêro is a homebrew Guitar Hero–style rhythm game for the original PlayStation (PS1/PSX), written in C with
PSn00bSDK and themed after Brazilian folklore. It plays Clone Hero `.chart` songs as CD audio.*

## O que tem

- **Carreira** solo ou em dupla: noites com bis e duelo final contra o Lobisomem ou a Mula sem Cabeça
- **Co-op** (guitarra e baixo) e **Duelo de Viola** em tela dividida, contra outra pessoa ou a CPU
- **Feitiços** no duelo: Breu no Quintal, Corda Arrebentada, Feitiço do Saci e Dificuldade Dobrada
- **Barraca do Seu Zé**: instrumentos, chapéus e cor da fogueira, pagos com os contos ganhos tocando
- Quatro dificuldades de 5 pistas e o modo **6 CORDAS**, com uma sexta pista roxa
- Velocidade da esteira: 1.0x, 1.25x e 1.5x
- Notas longas, HO-PO, acordes, solos, Star Power e progresso gravado no Memory Card
- Banda 3D na roda da fogueira: guitarra, baixo, zabumba, sanfona, triângulo, violão, cantora e a vó batendo palma
- Mula sem cabeça, boitatá, lobisomem, curupira e caipora aparecem quando você toca bem
- Sincronia pelo próprio CD de áudio, a 60 quadros por segundo
- Aceita as suas músicas no formato do Clone Hero

## Como jogar

1. Baixe o `.chd` na [página de releases](https://github.com/L1NDS0N/guitarrero/releases/latest).
2. Copie para a pasta de jogos de PS1 do cartão SD. Se o aparelho não abrir `.chd`, use o zip com `.bin` e `.cue`.
3. Abra com o PCSX ReARMed. Não precisa de BIOS.

| Botão | Ação |
|---|---|
| L2, L1, R1, R2, X | verde, vermelho, amarelo, azul, laranja (sem palhetada) |
| Quadrado | roxo, só no modo 6 CORDAS |
| Select ou Cima | Star Power, quando a garrafa de cachaça pega fogo; no duelo, solta o feitiço |
| Start | pausa, com velocidade da esteira e atraso da TV |

No menu: Esquerda e Direita mudam a dificuldade, Quadrado muda a velocidade, L1 e R1 trocam a categoria do disco e
Triângulo escolhe quem é o segundo jogador. No Co-op, os dois apertam Select juntos para o Star Power.

## Suas músicas

Coloque cada pasta de música do Clone Hero (`notes.chart` e o áudio) em `songs_input/` e rode `make disc`.
Um MP3 solto também serve: o build escuta a gravação e cria as notas das cinco dificuldades. Um chart que só tem
Expert ganha as outras. Cabem cerca de 74 minutos por disco.

Para montar os cinco discos temáticos do [catálogo](tools/pipeline/catalog_manifest.json) com a sua coleção:

```sh
make import FROM=/pasta/das/minhas/musicas   # separa o que é do catálogo por disco e categoria
make missing DISC=Vol2                       # mostra o que falta
make disc DISC=Vol2                          # build/discs/GH3_Sertao_Vol2_Grunge_e_Alternativo.chd
make discs                                   # todos os volumes que têm música
```

O projeto não baixa nem distribui músicas comerciais. Detalhes em [songs_input/README.md](songs_input/README.md).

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

## Aviso

Projeto de fã, sem fins lucrativos e sem vínculo com Activision, Sony ou a série Guitar Hero. O disco traz só músicas
próprias; respeite os direitos das músicas que você adicionar. Fontes sob SIL OFL
([créditos](assets/raw/LICENCAS.txt)).
