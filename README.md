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

*English: Guitarrêro is a homebrew Guitar Hero–style rhythm game for the original PlayStation (PS1/PSX), written in C with
PSn00bSDK and themed after Brazilian folklore. It plays Clone Hero `.chart` songs as CD audio.*

## O que tem

- 5 trastes, notas longas, HO-PO, acordes, solos, Star Power e quatro dificuldades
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
| Select ou Cima | Star Power, quando a garrafa de cachaça pega fogo |
| Start | pausa |
| L1 / R1 no menu | ajusta o atraso da TV |

## Suas músicas

Coloque cada pasta de música do Clone Hero (`notes.chart` e o áudio) em `songs_input/` e rode `make disc`.
Cabem cerca de 74 minutos por disco. Detalhes em [songs_input/README.md](songs_input/README.md).

Para pôr o rosto da sua família na banda, veja [assets/faces/README.md](assets/faces/README.md).

## Compilar

Em Ubuntu ou Debian:

```sh
make setup      # instala PSn00bSDK, emulador de teste e dependências em ~/toolchains
make disc       # gera dist/guitarrero.{bin,cue,chd}
make test-e2e   # joga uma música inteira sozinho e confere acertos, sincronia e fps
```

## Versões

Todo push na `main` compila, testa e publica uma release. O número segue os commits: `feat:` sobe o segundo
dígito, `fix:` e os demais sobem o terceiro. Commits só de `docs:`, `ci:`, `test:` ou `chore:` não geram release.

## Aviso

Projeto de fã, sem fins lucrativos e sem vínculo com Activision, Sony ou a série Guitar Hero. O disco traz só músicas
próprias; respeite os direitos das músicas que você adicionar. Fontes sob SIL OFL
([créditos](assets/raw/LICENCAS.txt)).
