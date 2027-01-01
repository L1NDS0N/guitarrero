# Vozes, efeitos e músicas do filme: de onde vem cada coisa
**As vozes desta cena são feitas por computador.**

Levantado em 30/12/2026 para a issue #81. Licenças lidas na página ou no arquivo de cada projeto. "Livre" aqui quer dizer: pode ir num jogo público e gratuito, e também num pago.

## Vozes que podem ser usadas e rodam aqui
Todas são vozes de computador. Nenhuma foi tirada de alguém conhecido, e nada foi clonado.

| Voz | Programa | Licença da voz | Número na comparação | Cuidado |
|---|---|---|---|---|
| [Supertonic 3](https://huggingface.co/supertone-oss-archive/supertonic-3) (10 vozes) | MIT | OpenRAIL-M | 1, 2, 3, 4, 7, 8 e 9 | A licença deixa publicar o áudio, mas manda dizer que a voz é feita por computador. Põe-se nos créditos. O projeto foi arquivado pela empresa, e os arquivos continuam no ar. |
| [Kokoro 82M](https://huggingface.co/hexgrad/Kokoro-82M) (3 em português) | Apache 2.0 | Apache 2.0 | 5 e 10 | Nenhum. |
| [Piper](https://github.com/OHF-Voice/voice-datasets), voz Cadu | GPL no programa atual; aqui rodou pelo sherpa-onnx, Apache 2.0 | gravação CC0 | 6 | Foi treinada em cima da voz inglesa "lessac", de um acervo de pesquisa. Conferir essa licença antes de publicar. |

Quem fala na cena: Pitoco, o narrador, passa a ser a voz 2 (o som em `som/` ainda está com a 1); Zefinha, a 7; Nenzinha, a 9.
O áudio da comparação não está aqui, porque a licença da voz 6 ainda precisa ser conferida.
Números internos: 1 = sid 6, 2 = sid 9, 3 = sid 7, 4 = sid 5, 5 = pm_alex, 6 = cadu, 7 = sid 1, 8 = sid 2, 9 = sid 4, 10 = pf_dora.

## Melhores no papel, mas presas pela rede daqui
Ficam em huggingface.co, que este ambiente não abre.
- [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2): Apache 2.0, código e pesos. Cria uma voz nova a partir de uma descrição (idade, tom, jeito de falar). Fala português. Pede placa de vídeo; no processador deve ser lento.
- [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS), na versão VoiceDesign: Apache 2.0, português, voz por descrição e emoção.
- [Chatterbox](https://huggingface.co/ResembleAI/chatterbox): MIT, tem versão só para o português do Brasil. Põe uma marca d'água inaudível no som. Precisa de uma gravação de referência, de alguém que autorize.

## Sotaque nordestino
Nenhuma das vozes livres acima tem. Dois caminhos:
- Existe um [modelo com sotaque da Paraíba](https://huggingface.co/acidente/fala_pb_checkpoints), de um mestrado. O acervo de gravações é próprio e a página não diz quem são as pessoas: só com autorização do autor.
- Gente de verdade gravando, com autorização. É o que soaria mais real.

## Não usar
- F5-TTS em português (não comercial), XTTS (licença da Coqui), Fish Speech (não comercial), OmniVoice (pesos não comerciais), Phonon 40M em português (não comercial), Piper Miro e Dii (não comercial).
- Pocket TTS, voz "rafael": o programa é livre, mas a gravação de origem tem nome de vídeo do YouTube, sem autorização à vista.
- Kitsune TTS: imita personagens de anime.

## Gravações de gente
- [LibriVox, contos brasileiros](https://librivox.org/colecao-librivox-de-contos-brasileiros-001/): domínio público, leitores voluntários. Servem para ambiente ou citação de obra livre; não falam o nosso texto.
- Os acervos CC0 de Cadu, Faber e Jeff são frases soltas, também sem o nosso texto.

## Efeitos
| Som | Origem | Licença |
|---|---|---|
| Uivo, grilos, coruja, fogueira | já estavam no jogo: `assets/sfx/ORIGENS.md` | domínio público e CC0 |
| Galho quebrando, passos, roçar de folha | claves, chicote, cajón, cabaça e chocalho do [VCSL](https://github.com/sgossner/VCSL), com chiado sintetizado | CC0 |
| Vento e passagem de ar | sintetizados em `som.py` | da casa |
| Conversa da praça | seis falas do Supertonic e do Kokoro, uma por cima da outra | as das vozes, acima |

## Músicas de transição (pasta `musicas/`)
Composição da casa. Violão de aço e de náilon: [Meta Open Sound](https://github.com/facebookincubator/Meta-open-sound), CC0. Zabumba, triângulo, caneca e gaita: VCSL, CC0.
1. Abre a cortina
2. Noite de lua
3. Morro abaixo
4. Na ponta do pé
5. Fecha a cortina

Na praça toca a trilha do menu (#190), já aprovada.

## Como refazer
Em `feitura/`: `boneco.py` (bonecos do jogo em malha), `cenario.py` e `cena.py` (serra, gruta, mato e a rua de `tools/palcos.py`), `filme.py` (câmera e quadros, no Blender, pacote `bpy`), `falas.py` e `som.py` (vozes e mixagem), `post.py` (cortina, legenda e título). `violao.py` e `gravados.py` são os de `tools/`. Os caminhos são preenchidos por `preparar.sh`.
