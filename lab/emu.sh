P=br.guitarrero; adb install "$1" >/dev/null; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -G 4M; adb shell nproc
uma() { # nome
  adb shell am force-stop $P; adb shell "su 0 rm -rf /data/data/$P/cache/meio"; adb logcat -c
  adb shell "su 0 sh -c 'while true; do t=0; for p in \$(ps -A -o PID,NAME | grep -E \"guitarrero|sandboxed\" | sed \"s/^ *//;s/ .*//\"); do k=\$(grep ^Pss: /proc/\$p/smaps_rollup 2>/dev/null | tr -dc 0-9); t=\$((t + \${k:-0})); done; echo \$t; sleep 0.3; done'" >/tmp/mem 2>/dev/null & m=$!
  adb shell am start -n $P/.MainActivity --es estudio na-gruta-do-rei-da-montanha >/dev/null
  for i in $(seq 90); do sleep 1; adb logcat -d -v raw -s Guitarrero:I | grep -q '^ESTUDIO ' && break; done
  kill $m; echo "== $1: pico de $(( $(sort -n /tmp/mem | tail -1) / 1024 )) MB, em repouso $(( $(tail -1 /tmp/mem) / 1024 ))"
  adb logcat -d -v time -s Guitarrero:V | grep -aE "OUVIDO|ESTUDIO|lab" | cut -c7-240
}
uma "motor, primeira vez"; uma "motor, de novo"; uma "motor, de novo"
v=$(adb shell dumpsys package $P | grep -m1 lastUpdateTime | sed 's/.*=//' | tr -d '\r'); echo "$v"
# com o arquivo de quedas dizendo três, vale o caminho de hoje. A hora em ms só o jogo sabe: provoca uma marca e troca o número
hoje() { adb shell am force-stop $P; adb shell am start -n $P/.MainActivity --es estudio na-gruta-do-rei-da-montanha >/dev/null; for i in $(seq 60); do sleep 0.3; k=$(adb shell "su 0 cat /data/data/$P/files/motor 2>/dev/null" | tr -d '\r'); [ -n "$k" ] && break; done; echo "marca: $k"; adb shell am force-stop $P; }
hoje
d=$(adb shell "su 0 stat -c %u /data/data/$P" | tr -d '\r')
adb shell "su 0 sh -c 'echo -n ${k% *} 3 > /data/data/$P/files/motor; chown $d:$d /data/data/$P/files/motor; restorecon /data/data/$P/files/motor; cat /data/data/$P/files/motor'"; echo
uma "hoje"; uma "hoje, de novo"
