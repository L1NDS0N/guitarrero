#!/usr/bin/env bash
# Teste de ponta a ponta: robô que joga sozinho, "mãos" no controle e boot no RetroArch de verdade.
set -uo pipefail
cd "$(dirname "$0")/.."
TC="${TOOLCHAINS:-$HOME/toolchains}"
OUT=build/shots; AUTO=build/auto/guitarrero_auto.cue; GAME=dist/guitarrero.cue
rm -rf "$OUT"; mkdir -p "$OUT/auto" "$OUT/ra"
fail=0; bad() { echo "FALHOU: $*"; fail=1; }

# 1) AUTOPLAY: 100% de acerto, relógio firme, 60 fps
timeout 280 python3 tests/headless.py "$AUTO" --frames 5200 --shot 250,700,1300,2150,2700 \
  --out "$OUT/auto" --wav "$OUT/auto.wav" >"$OUT/auto.log" 2>&1 & p1=$!
# 2) disco final pelo controle
timeout 280 python3 tests/human.py "$GAME" "$(ls build/disc/demo/Bai*/notes.chart)" >"$OUT/human.log" 2>&1 & p2=$!
# 3) RetroArch com o .chd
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
  dist/guitarrero.chd >"$OUT/ra.log" 2>&1 & p3=$!
wait $p1 || bad "autoplay saiu com erro"
wait $p2 || bad "teste pelo controle"
wait $p3 || bad "RetroArch saiu com erro"

echo "== autoplay"; grep '\[FIM\]' "$OUT/auto.log" || bad "autoplay não terminou a música"
grep -q '\[FIM\] fim=0 .*pct=100 ' "$OUT/auto.log" || bad "autoplay errou notas"
grep -E '\[CLK\]|\[ERRO\]' "$OUT/auto.log" && bad "relógio saltou ou houve erro"
awk -F'maxerr=' '/\[FIM\]/ && $2+0 > 25 {exit 1}' "$OUT/auto.log" || bad "erro do relógio acima de 25 ms"
low=$(grep -oE '\] t=[0-9]+ .*fps=[0-9]+' "$OUT/auto.log" | awk '{split($2,t,"="); split($NF,f,"="); if (t[2]>2000 && f[2]<55) n++} END{print n+0}')
[ "$low" = 0 ] || bad "$low segundos abaixo de 55 fps"
echo "== controle"; cat "$OUT/human.log"
echo "== RetroArch"; grep -o '\[BOOT\].*' "$OUT/ra.log" || bad "o jogo não deu boot no RetroArch"
[ -s "$OUT/ra/menu.png" ] || bad "RetroArch não gerou a foto"
python3 tests/mosaic.py "$OUT/mosaico.png" "$OUT"/auto/*.png || bad "mosaico"
[ $fail = 0 ] && echo "E2E OK (fotos em $OUT)"; exit $fail
