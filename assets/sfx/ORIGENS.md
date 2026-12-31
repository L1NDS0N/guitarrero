# De onde vem cada som

| Arquivo | O que é | Origem |
|---|---|---|
| `miss.mp3`, `miss2.mp3`, `go.mp3` | Os gritos do erro e o "taca o pau, doido!" (`go.mp3` é a fala e, no fim, o terceiro grito) | Gravação da casa, um áudio só cortado em três. Os filtros de voz são de `tools/gritos.py` |
| `ambience.wav` | Grilos do menu | Mistura de [`barrage_of_crickets_chirping`](http://www.freesound.org/people/ianjuby/sounds/134802/), de ianjuby, e [`Evening_crickets`](http://www.freesound.org/people/adneonlux/sounds/195707/), de adneonlux, as duas CC0 |
| `starpower.wav` | Uivo e garrafa quebrando | Uivo de um lobo do parque Denali, do [National Park Service](https://www.nps.gov/subjects/sound/sounds-wolf.htm), obra do governo dos EUA, em domínio público; vidro de [`Breaking a glass bottle`](http://www.freesound.org/people/dasebr/sounds/212698/), de dasebr, CC0. A cauda aberta é nossa |
| `wrong.wav` | Nota errada: corda batendo nos trastes | Mistura de [`guitar-twang-muted-a`](https://freesound.org/s/340293/), de JoostDev, também meio tom abaixo, e [`Muted Guitar Strum`](https://freesound.org/s/353605/), de chiller345, as duas CC0 |
| `snap.wav` | Corda arrebentando | [`Guitar String Breaking 3`](https://freesound.org/s/677234/), de mealticketalex, com um fundo de `guitar-twang-muted-a` e de [`Superstrat - strum up 3`](https://freesound.org/s/746271/), de Thisisnotmyname12354, as três CC0 |
| `assobio.ogg` | O saci chegando e saindo, no fogo laranja | [Um assobio de gente](https://freesound.org/people/OwlStorm/sounds/320140/), de OwlStorm, CC0, tirado do [talekit](https://github.com/vivekg7/talekit) |
| `ventania.ogg` | O redemoinho do saci e o vento da alma penada | Cinco segundos de [uma nevasca](https://freesound.org/people/DBlover/sounds/505999/), de DBlover, CC0, também do talekit |
| `correntes.ogg` | A corrente da alma penada, no fogo azul | `chain_01`, `chain_02` e `chain_03`, uma por segundo, do pacote "80 CC0 RPG SFX", CC0, tirado de [CC0-Public-Domain-Sounds](https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds) |

O disco voador do fogo verde é o único barulho dos fogos feito por síntese, em `tools/gritos.py`.

A fogueira do menu (`web/assets/fogueira.mp3`) sai de [Fireplace](https://soundbible.com/1543-Fireplace.html), de ezwa, em domínio público, por `tools/night_sfx.py`. A rasga-mortalha e a galinha-d'angola (`coruja.mp3` e `angola.mp3`) são sintetizadas ali.

## Tocados nota a nota

As músicas do fim da partida (`web/assets/fim.mp3` e `cem.mp3`) são composição da casa. Quem toca é `tools/gravados.py`, que baixa os instrumentos do GitHub, sempre na mesma versão; todos são CC0.

| Instrumento | Gravação |
|---|---|
| Guitarra | [Emilyguitar](https://github.com/sfzinstruments/karoryfer.emilyguitar), de D. Smolken (Karoryfer) |
| Contrabaixo | [Sneakybass](https://github.com/sfzinstruments/karoryfer.sneakybass), de D. Smolken (Karoryfer) |
| Palhetas da sanfona (gaita Hohner), zabumba, bacalhau e triângulo | [VCSL](https://github.com/sgossner/VCSL), da Versilian Studios |

A trilha do menu (`web/assets/tema.mp3`) também é composição da casa, tocada por `tools/trilha.py`, com as mãos do violonista em `tools/violao.py`. Além do contrabaixo e do triângulo acima, e do cajón da VCSL:

| Instrumento | Gravação |
|---|---|
| Violão base e viola (cordas de aço) | [Meta Steel Guitar](https://github.com/facebookincubator/Meta-open-sound/tree/main/systems/instruments/meta-steel-guitar), da Meta, CC0 1.0 |
| Segundo violão (cordas de náilon) | [Meta Nylon Guitar](https://github.com/facebookincubator/Meta-open-sound/tree/main/systems/instruments/meta-nylon-guitar), da Meta, CC0 1.0 |
| Batida nas cordas presas | [Shinyguitar](https://github.com/sfzinstruments/karoryfer.shinyguitar), de D. Smolken (Karoryfer), CC0 1.0 |

O rojão é sintetizado em `tools/end_sfx.py`.

O que não está aqui é sintetizado por `tools/build_sfx.py`: a pancada do fim (`gameover`).

Os sons de navegação dos menus (`web/assets/nav/`, só na web e no Android) também são da casa, por `tools/nav_sfx.py`, com instrumentos CC0 que o `gravados.py` baixa: a guitarra é a Emilyguitar, da Karoryfer; o couro, o bumbo e o triângulo são da VCSL, da Versilian Studios.
