#!/usr/bin/env bash
# Teste de ponta a ponta: robô nos modos Carreira, Co-op, Duelo e Loja, "mãos" em um e dois controles
# e boot no RetroArch de verdade. Os casos não dependem uns dos outros e rodam em paralelo.
set -uo pipefail
cd "$(dirname "$0")/.."
TC="${TOOLCHAINS:-$HOME/toolchains}"
OUT=build/shots; AUTO=build/auto/guitarrero_auto.cue; GAME=build/teste/guitarrero.cue; SONGS=build/disc_demo/demo
export LYRICS=off                              # o teste não depende da internet
rm -rf "$OUT"; mkdir -p "$OUT/ra"
fail=0; bad() { echo "FALHOU: $*"; fail=1; }

node tests/tricks_test.mjs || bad "manobras do manche"
make -s test-cena >"$OUT/cena.log" 2>&1 || bad "visitas dos bichos e das lendas"; grep -E "visitas|FALHOU" "$OUT/cena.log"

JOBS="${E2E_JOBS:-$(nproc)}"; declare -A pid
spawn() {   # spawn nome comando...: no máximo $JOBS ao mesmo tempo
  while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n; done
  local n=$1; shift; timeout 280 "$@" >"$OUT/$n.log" 2>&1 & pid[$n]=$!
}
robo() { local n=$1; shift; spawn "$n" python3 tests/headless.py "$@" --stamp --out "$OUT/$n"; }
has() { local n=$1 re; shift; for re in "$@"; do grep -qE -- "$re" "$OUT/$n.log" || bad "$n: faltou /$re/"; done; }

# 1) RetroArch com o .chd
cat >"$OUT/ra.cfg" <<CFG
video_driver = "gl"
audio_driver = "null"
input_driver = "x"
menu_driver = "null"
video_vsync = "false"
fastforward_ratio = "0.0"
gamemode_enable = "false"
suspend_screensaver_enable = "false"
config_save_on_exit = "false"
system_directory = "$PWD/$OUT/ra"
savefile_directory = "$PWD/$OUT/ra"
savestate_directory = "$PWD/$OUT/ra"
CFG
PSX_TTY=1 LIBGL_ALWAYS_SOFTWARE=1 timeout 200 dbus-run-session -- xvfb-run -a -s "-screen 0 1024x768x24" retroarch -v --config "$OUT/ra.cfg" \
  -L "$TC/cores/pcsx_rearmed_libretro.so" --max-frames=400 --max-frames-ss --max-frames-ss-path="$OUT/ra/menu.png" \
  dist/guitarrero.chd >"$OUT/ra.log" 2>&1 & ra=$!

# Discos temáticos com som sintetizado: o Vol2 com charts; Vol5 e Vol6 a partir de áudio solto com nomes do
# catálogo, que o importador separa e o transpilador e o redutor completam
T="$OUT/songs"; mkdir -p "$T/Vol2"/{"1 Headliners","2 Outras"} "$OUT/colecao"
cp -r "$SONGS"/{Bai,Coco}* "$T/Vol2/1 Headliners/"; cp -r "$SONGS"/{Frevo,Rock,Xote}* "$T/Vol2/2 Outras/"
while read -r demo nome; do cp "$SONGS"/$demo*/song.wav "$OUT/colecao/$nome.wav"; done <<LISTA
Coco Oficina G3 - Humanos
Frevo Oficina G3 - O Tempo
Xote Resgate - Ele Vem
Bai Rodolfo Abrantes - Pisaduras
Coco Skillet - Hero
Frevo August Burns Red - Composure
Xote POD - Alive
Bai Banda Qualquer - Inédita
LISTA
make -s import FROM="$OUT/colecao" SONGS="$T" >"$OUT/import.log" 2>&1 || bad "make import"
has import '^8 músicas importadas' 'Vol5: 4 músicas' 'Vol6: 3 músicas' 'Vol_Extras: 1 músicas'
spawn letras python3 tests/lyrics_test.py "$SONGS" "$OUT/letras"
spawn discoweb sh -c 'node tests/disc_test.mjs build/guitar_auto.exe build/disc_demo build/teste/guitarrero.bin "$0/web" && python3 tests/headless.py "$0/web.cue" --frames 5300 --shot 380,1500 --press 300:x,400:x --out "$0/discoweb" --stamp' "$OUT"
spawn pipeline python3 tests/pipeline_test.py "$SONGS" "$OUT/pipeline"
make -s discs SONGS="$T" >"$OUT/discs.log" 2>&1 || { bad "make discs"; tail -5 "$OUT/discs.log"; }

# Cartão de teste: o próprio jogo cria o arquivo; o script libera a carreira e enche o bolso
python3 tests/headless.py "$GAME" --frames 420 --card "$OUT/base.mcr" --out "$OUT" \
  --press "270:down,280:down,290:down,300:x,330:x" >"$OUT/cartao.log" 2>&1
has cartao '\[SAVE\] gravado'
python3 tests/card.py "$OUT/base.mcr" --songs "$SONGS" --contos 5000 || bad "cartão de teste"
cp "$OUT/base.mcr" "$OUT/loja.mcr"; cp "$OUT/base.mcr" "$OUT/lobo.mcr"; cp "$OUT/base.mcr" "$OUT/mula.mcr"

# Robô (AUTOPLAY) e disco final pelo controle
robo carreira "$AUTO" --frames 6000 --shot 350,1000,1700,1890,2150,3300,4850,5250,5700 --card "$OUT/novo.mcr" --press "270:up,280:up,300:x,400:x"
spawn solo python3 tests/human.py solo "$GAME" "$SONGS"
spawn baixo python3 tests/human.py baixo "$GAME" "$SONGS"
spawn dupla python3 tests/human.py dupla "$GAME" "$SONGS"
robo coop "$AUTO" --frames 5300 --shot 1100,1500,3000 --press "270:down,300:x,400:x"
robo lobo "$AUTO" --frames 4700 --shot 370,1500,2200,3000,4250 --card "$OUT/lobo.mcr" --press "270:up,280:up,300:x,350:up,400:x"
robo mula "$AUTO" --frames 4700 --shot 370,1500,2500,3300 --card "$OUT/mula.mcr" --press "270:up,300:x,350:up,400:x"
spawn manche python3 tests/human.py manche "$GAME" "$SONGS"
spawn morte python3 tests/human.py morte "$GAME" "$SONGS"
robo casa build/auto/casa_auto.cue --frames 10500 --shot 380,1300,4000,8000 --card "$OUT/casa.mcr" --press "270:up,280:up,300:x,400:x"      # o disco publicado, com uma música só, pela carreira
robo loja "$GAME" --frames 1000 --shot 480,570,585,800 --card "$OUT/loja.mcr" \
  --press "270:down,280:down,290:down,300:x,350:right,370:x,390:down,400:left,420:x,440:down,450:left,470:x,490:down,505:right,520:right,535:x,555:right,600:circle,660:up,680:x"
robo liso "$GAME" --frames 620 --shot 480 --card "$OUT/liso.mcr" --press "270:down,280:down,290:down,300:x,350:right,440:x"
robo pausa "$GAME" --frames 1100 --shot 790,834 --press "300:x,400:x,700:start,720:down,730:down,750:right,760:down,770:right,800:start"
robo parado "$GAME" --frames 3000 --shot 1500,1700,2900 --press "300:x,400:x"
spawn grito python3 tests/human.py grito "$GAME" "$SONGS"
for v in 2 5 6; do
  robo vol$v build/discs/GH3_Sertao_Vol${v}_*.cue --frames 900 --shot 380 --press "300:x,340:r1,360:r1,400:x"
done
robo extras build/discs/GH3_Sertao_Extras.cue --frames 900 --shot 380 --press "300:x,400:x"
robo cordas "$AUTO" --frames 5300 --shot 390,1300,1900 --press "300:x,340:square,350:square,360:right,400:x"
robo cordas2 "$AUTO" --frames 2600 --shot 1300,2200 --press "270:down,300:x,340:square,350:square,360:right,370:2.right,400:x"
wait "$ra" || bad "RetroArch saiu com erro"
for n in "${!pid[@]}"; do wait "${pid[$n]}" || { bad "$n saiu com erro"; tail -5 "$OUT/$n.log"; }; done

echo "== robô"; grep -hE '\[FIM2?\]' "$OUT"/{carreira,coop,lobo,mula}.log
has carreira 'TELA\] carreira solo' '\[FIM\] fim=0 .*pct=100 ' 'SAVE\] gravado' 'TELA\] aviso'
has casa 'BOOT\] 1 musicas' 'TELA\] carreira solo' '\[FIM\] fim=0 .*pct=100 ' 'SAVE\] gravado'
has coop 'TELA\] coop' '\[FIM\] fim=0 .*pct=100 ' 'FIM2\] modo=1' 'SP\] J1' 'SP\] J2'
has lobo 'TELA\] carreira solo' 'FIM2\] modo=2 .*vencedor=0' 'SAVE\] gravado' 'TELA\] aviso'
has mula 'TELA\] carreira dupla' 'FIM2\] modo=2 .*vencedor=0' 'SAVE\] gravado'
has cordas 'inicio .*dif=4 .*vel=1.5x' '\[FIM\] fim=0 .*pct=100 '
has cordas2 'inicio .*dif=4 modo=1 vel=1.5x' '\[P2\]'
grep -E '\] t=.* miss=[1-9]' "$OUT/cordas2.log" && bad "cordas2: errou notas"
has discoweb 'setores e notas iguais' '5 musicas, 2 categorias' '\[LETRA\] versos=17' '\[FIM\] fim=0 .*pct=100 '
for n in casa carreira coop lobo mula cordas cordas2 discoweb; do
  grep -E '\[CLK\]|\[ERRO\]' "$OUT/$n.log" && bad "$n: relógio saltou ou houve erro"
  awk -F'maxerr=' '/\[FIM\]/ && $2+0 > 25 {exit 1}' "$OUT/$n.log" || bad "$n: erro do relógio acima de 25 ms"
  low=$(grep -oE '\] t=[0-9]+ .*fps=[0-9]+' "$OUT/$n.log" | awk '{split($2,t,"="); split($NF,f,"="); if (t[2]>2000 && f[2]<55) n++} END{print n+0}')
  [ "$low" = 0 ] || bad "$n: $low segundos abaixo de 55 fps"
done
python3 tests/card.py "$OUT/novo.mcr" | tee "$OUT/novo.log"; has novo 'estrelas=\[\[5, 0\]'
python3 tests/card.py "$OUT/lobo.mcr" | tee "$OUT/lobo_cartao.log"; has lobo_cartao 'chefes=\[1, 0\]'
python3 tests/card.py "$OUT/mula.mcr" | tee "$OUT/mula_cartao.log"; has mula_cartao 'chefes=\[0, 1\]'
echo "== frases"; grep -hoE '\[FRASE\].*' "$OUT"/*.log | sort -u | cut -c1-70 | head -20
has carreira '\[FRASE\] 0 ' '\[FRASE\] 1 ' '\[FRASE\] 8 '   # fogo, combo e resultado de lenda
has parado '\[FRASE\] 2 ' '\[FRASE\] 4 '                     # vermelho e fim de jogo
has pausa '\[FRASE\] 3 '
has liso '\[FRASE\] 9 '                                       # loja sem dinheiro
echo "== letras"; cat "$OUT/letras.log"
has carreira '\[LETRA\] versos=17' 'Vo botou lenha|chamou o povo pra perto' 'sobra cafe no fogao'
has pausa '\[LETRA\] ligada=0' '\[SEMOUVIR\] ligado=1' '\[PULSO\].*forte=0' '\[PULSO\].*forte=1'
awk '/\[LETRA\] t=/ {split($3,t,"="); split($4,i,"="); if (t[2]-i[2] > 60) bad=1} END {exit bad}' "$OUT/carreira.log" || bad "carreira: verso atrasado"
echo "== loja"; grep -h 'LOJA' "$OUT/loja.log"
has loja 'SAVE\] lido contos=5000' 'comprou 0/1 por 300' 'comprou 1/4 por 900' 'comprou 2/2 por 700' 'comprou 3/2 por 500' 'TELA\] duelo'
python3 tests/card.py "$OUT/loja.mcr" | tee "$OUT/loja_cartao.log"; has loja_cartao 'contos=2600 itens=\[3, 17, 5\] uso=\[1, 4, 2\] botoes=\[5, 2\]'
echo "== discos temáticos"; cat "$OUT/pipeline.log"; grep -h '\[ABA\]' "$OUT"/vol{2,5,6}.log
has vol2 'BOOT\] 5 musicas, 2 categorias' '\[ABA\] 1 musicas=2' '\[ABA\] 2 musicas=3' '\[SOM\] t='
has vol5 'BOOT\] 4 musicas, 3 categorias' '\[ABA\] 1 musicas=2' '\[ABA\] 2 musicas=1' '\[SOM\] t='
has vol6 'BOOT\] 3 musicas, 3 categorias' '\[ABA\] 1 musicas=1' '\[ABA\] 2 musicas=1' '\[SOM\] t='
echo "== controle"; cat "$OUT"/{solo,baixo,dupla,manche,morte,grito}.log
echo "== RetroArch"; grep -o '\[BOOT\].*' "$OUT/ra.log" || bad "o jogo não deu boot no RetroArch"
[ -s "$OUT/ra/menu.png" ] || bad "RetroArch não gerou a foto"
python3 tests/mosaic.py "$OUT/mosaico.png" "$OUT"/{carreira,coop,lobo,mula,loja,dupla,morte,cordas,cordas2,vol2,vol5,vol6}/*.png || bad "mosaico"
[ $fail = 0 ] && echo "E2E OK (fotos em $OUT)"; exit $fail
