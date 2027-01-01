# O dono da serra: amostra de cena do filme (#81)

Rascunho, sem aprovação final. Nada daqui entra no jogo antes do ok do dono do projeto.
Cena de 44,6 s: o lobisomem uiva na serra, a câmera desce pelo mato até a pracinha, e duas vizinhas comentam.
**As vozes são feitas por computador.** Fontes e licenças em `FONTES.md`.

## O que tem
- `quadros/`: imagens já gravadas, em WebP.
  - `v1`: 0 a 10 s, lobisomem na serra, completo (240 quadros).
  - `v2`: 10 a 30 s, descida pelo mato, completo (480 quadros).
  - `v3`: 30 a 41,8 s, conversa das vizinhas, completo (142 quadros, um a cada dois).
- `bonecos-e-falas.tar.xz`: bonecos já em malha e o movimento das bocas.
- `som/`: cena mixada (`mix.flac`) e só as vozes (`so_voz.flac`), com o narrador de voz 2; as três tomadas usadas estão em `narrador/`. `so_voz-antes.flac` é a mistura anterior: dela saem as falas das vizinhas, porque as bocas de `v3` foram gravadas com aquelas tomadas.
- `musicas/`: cinco músicas de transição, da casa.
- `feitura/`: os roteiros em Python.

## Preparar
`docs/filme/dono-da-serra/preparar.sh PASTA_NOVA` monta a pasta de trabalho: abre os quadros em PNG, os bonecos e o som, e
acerta os caminhos dos roteiros. Rode o resto de dentro dela.
Precisa de ffmpeg, xz e, no Python, Pillow, numpy, scipy, scikit-image e soundfile. Para gravar quadros, `bpy` 5.3.1.
Para as vozes, `sherpa-onnx` 1.13.8 e os modelos em `m/` (releases de k2-fsa/sherpa-onnx; nomes em `tts.py`).

## Como está
Vídeo montado e conferido em 01/01/2027: quadros, narrador, legendas, emendas em 10 s e 30 s e título. Falta só o ok do dono.
Na descida foram corrigidos dois trancos de câmera (18,8 s e 27 s) e tiradas as folhas de copa coladas na lente, na parada do estalo.

Para refazer o vídeo, de dentro da pasta de trabalho: `python post.py` e depois
`ffmpeg -framerate 24 -i final/%05d.jpg -i som/mix.wav -t 44.6 -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart dono-da-serra.mp4`.
Regravar quadros: apague-os de `v2` e rode `python filme.py v2 960 540 6 1 10 30 borra` (uns 12 s cada, em 4 núcleos).
Refazer o som: `som.py` lê as tomadas de `fal/` (passe as de `som/narrador/` para WAV) e a conversa de fundo de `pov/`, que `povo.py` faz.
No narrador, "Cáuzo" é só grafia para a voz: sai "Causo" com a última vogal mais clara.

Vozes aprovadas para outras falas: masculinas 3, 4 e 6 (conferir antes a licença da 6); femininas 7, 8 e 9.
