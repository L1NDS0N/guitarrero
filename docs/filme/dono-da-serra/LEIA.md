# O dono da serra: amostra de cena do filme (#81)

Rascunho, sem aprovação final. Nada daqui entra no jogo antes do ok do dono do projeto.
Cena de 44,6 s: o lobisomem uiva na serra, a câmera desce pelo mato até a pracinha, e duas vizinhas comentam.
**As vozes são feitas por computador.** Fontes e licenças em `FONTES.md`.

## O que tem
- `quadros/`: imagens já gravadas, em WebP.
  - `v1`: 0 a 10 s, lobisomem na serra, completo (240 quadros).
  - `v2`: 10 a 30 s, descida pelo mato, **98 de 480** (do 240 ao 337).
  - `v3`: 30 a 41,8 s, conversa das vizinhas, completo (142 quadros, um a cada dois).
- `bonecos-e-falas.tar.xz`: bonecos já em malha e o movimento das bocas.
- `som/`: cena mixada (`mix.flac`) e só as vozes (`so_voz.flac`), ainda com o narrador antigo.
- `musicas/`: cinco músicas de transição, da casa.
- `feitura/`: os roteiros em Python.

## Preparar
`docs/filme/dono-da-serra/preparar.sh PASTA_NOVA` monta a pasta de trabalho: abre os quadros em PNG, os bonecos e o som, e
acerta os caminhos dos roteiros. Rode o resto de dentro dela.
Precisa de ffmpeg, xz e, no Python, Pillow, numpy, scipy, scikit-image e soundfile. Para gravar quadros, `bpy` 5.3.1.
Para as vozes, `sherpa-onnx` 1.13.8 e os modelos em `m/` (releases de k2-fsa/sherpa-onnx; nomes em `tts.py`).

## Falta
1. **Descida pelo mato:** `python filme.py v2 960 540 6 1 10 30 borra`. Faz os 382 quadros que faltam e pula os prontos.
   Leva de 35 a 40 min em 4 núcleos.
2. **Narrador:** o dono escolheu a voz 2 (30/12/2026). `falas.py` já está com ela; `povo.py` refaz a conversa de fundo.
   Ouça as tomadas, confira os nomes em `FALAS`, no `som.py`, e rode `som.py` para refazer o `mix.wav`.
   A duração das falas muda: acerte as legendas em `LEG`, no `post.py`.
3. **Montagem:** `python post.py` (cortina, legenda e título), depois
   `ffmpeg -framerate 24 -i final/%05d.jpg -i som/mix.wav -t 44.6 -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart dono-da-serra.mp4`.
4. **Conferir:** emendas em 10 s e 30 s, a passagem pelo mato e o título. Ainda não foram vistos prontos.
5. **Mostrar ao dono** e esperar o ok.

Vozes aprovadas para outras falas: masculinas 3, 4 e 6 (conferir antes a licença da 6); femininas 7, 8 e 9.
