#!/usr/bin/env bash
# APK num aparelho ou emulador ligado ao adb: toca a música de fábrica sozinho, em 6 e 4 trilhas, abre pelo menu,
# sai para a tela inicial e volta. tests/android_device.sh [apk] [pasta das fotos]
set -uo pipefail
APK=${1:-dist/guitarrero.apk}; OUT=${2:-build/shots/android-aparelho}; P=br.guitarrero; bad=0
mkdir -p "$OUT"
ok() { echo "  ok   $*"; }
no() { echo "  FALHOU $*"; bad=1; }
log() { timeout 20 adb logcat -d -v raw -s Guitarrero:I | tr -d '\r' | awk -v m="${MARCA:-.}" '$0 ~ m { on = 1 } on'; }      # só depois da marca: no Android 5 o -c nem sempre limpa
espera() { for _ in $(seq "$2"); do log | grep -qE "$1" && return 0; sleep 1; done; return 1; }
foto() { timeout 30 adb exec-out screencap -p >"$OUT/$1.png"; }
echo "Android $(adb shell getprop ro.build.version.sdk | tr -d '\r'), tela $(adb shell wm size | tail -1 | tr -d '\r')"
adb uninstall $P >/dev/null 2>&1
adb install "$APK" >/dev/null || { no "instalar"; exit 1; }
adb shell settings put secure immersive_mode_confirmations confirmed
adb logcat -G 4M 2>/dev/null
vira() { # deita ou põe em pé o emulador, pelo sensor, como a mão faria; num aparelho de verdade, quem vira é a pessoa
  adb emu sensor set acceleration "$([ "$1" = deitado ] && echo 9.81:0:0 || echo 0:9.81:0)" >/dev/null 2>&1
}
posta() { # a última medida da tela do jogo é a de quem está deitado, ou em pé?
  for _ in $(seq 12); do
    [ "$(log | grep '^TELA ' | tail -1 | sed -E 's/TELA ([0-9]+)x([0-9]+).*/\1 \2/' | awk '{ print ($1 > $2 ? "deitado" : "em-pe") }')" = "$1" ] && return 0
    vira "$1"; sleep 1
  done
  no "o jogo não ficou $1: $(log | grep '^TELA ' | tail -1)"; return 1
}
vira deitado

# Primeira abertura: a apresentação recebe a pessoa. Toca em Vamos tocar, Pular treino e Pular, como gente, e daqui em diante ela não volta
read -r W H < <(adb shell wm size | tail -1 | tr -d '\r' | sed -E 's/.*: ([0-9]+)x([0-9]+)/\1 \2/')
[ "$W" -lt "$H" ] && { t=$W; W=$H; H=$t; }
canto() { # distância do meio (ou da direita, com "d") e altura, na medida do jogo (360 de alto) -> tela
  adb shell input tap $(awk -v w="$W" -v h="$H" -v x="$1" -v y="$2" -v d="${3:-}" 'BEGIN { s = w / 640 < h / 360 ? w / 640 : h / 360; print int((d ? w : w / 2) + x * s), int(h / 2 + (y - 180) * s) }')
}
adb shell am start -n $P/.MainActivity >/dev/null; sleep 8; MARCA=. posta deitado; foto apresenta
canto 94 310; sleep 3; foto treino
canto -66 30 d; sleep 2; foto apresenta-musica
canto -66 30 d; sleep 2; foto apresenta-pulada

nosso() { # a queda desta linha é do jogo? No Android 5, o próprio comando am às vezes cai ao se encerrar
  local n; n=$(echo "$1" | sed -nE 's/^[^(]*\( *([0-9]+)\):.*/\1/p')
  [ -z "$n" ] || adb logcat -d -v time | tr -d '\r' | grep -E "Start proc $n:$P/|Start proc $P .*pid=$n |Process $P \(pid $n\)|Guitarrero *\( *$n\)|pid $n \($P\)|pid: $n, .*>>> $P <<<|\( *$n\): Process: $P," >/dev/null
}
caiu() { # o aplicativo fechou com erro? Mostra onde, antes que o próximo passo limpe o registro
  adb logcat -d -v time -s Guitarrero:E | tr -d '\r' | grep -a -m1 -A12 'ERRO contornado' && no "$1: um erro que o jogo contornou (#283)"
  local e; e=$(adb logcat -d -v time | tr -d '\r' | grep -E 'AndroidRuntime.*(FATAL|Process|Exception|Error|Caused|at )|Fatal signal|/DEBUG|/libc|Force finishing|has died' | grep -vE 'AndroidRuntime START|Calling main' | cut -c7-240)
  local q= l; while IFS= read -r l; do [ -z "$l" ] || { nosso "$l" && q=$l || echo "       queda de outro processo: $l"; }; done < <(echo "$e" | grep -E "FATAL EXCEPTION|Fatal signal")
  [ -n "$q" ] && [ "$q" != "${visto:-}" ] || return 0        # no Android 5 o registro antigo volta: conta uma vez só
  visto=$q
  no "$1: o aplicativo fechou com erro"; echo "$e" | head -60 | sed 's/^/       /'
  adb logcat -d -v time | tr -d '\r' | grep -E 'Guitarrero|EGL|eglCodec|GLES' | cut -c7-200 | tail -30 | sed 's/^/       /'
}
cena() { # o quintal tem de ser pintado pela placa de vídeo em toda partida, e não só na última
  adb logcat -d -v time -s Guitarrero:V | tr -d '\r' | grep -E 'placa de v|perfil [0-9]' | cut -c7-200 | sed 's/^/       /' | tail -12
  log | grep '^FPS.*PLAY' | tail -1 | grep -q 'leve [0-9]' || no "$1: a placa de vídeo não pintou o quintal"
}
robo() { # música, trilhas, segundos até a foto
  MARCA="^PLAY $1 "
  adb logcat -c; adb shell am force-stop $P
  adb shell am start -n $P/.MainActivity --es song "$1" --ez auto true --ei lanes "$2" >/dev/null
  espera '^PLAY ' 40 || { no "$1 não começou"; caiu "$1"; adb logcat -d -v time -s Guitarrero:V | cut -c7-200 | tail -15; adb logcat -d -v raw -s Guitarrero:I | grep ERRO | tail -3; return; }
  sleep "$3"; foto "$2-trilhas"
  cena "$1"; caiu "$1"
  espera "^END $1 " 90 || { no "$1 não terminou"; return; }
  log | grep -E "^END $1 ([0-9]+)/\\1 misses 0 " >/dev/null && ok "$1 em $2 trilhas: $(log | grep ^END)" || no "$(log | grep ^END)"
  log | grep '^FPS.*PLAY' | sed 's/^/       /'
  log | grep -E '^(LARGADA|SOM)' | sed 's/^/       /'
  adb logcat -d -v raw -s Guitarrero:E | grep -a 'ERRO som' && no "$1: efeito que o aparelho não abriu"
  d=$(log | grep '^FPS.*PLAY' | sed -E 's/.*fora ([0-9]+).*/\1/' | sort -n | tail -1)
  # O som do emulador engasga; o que não pode é o relógio demorar a acompanhar. O maior desvio fica no log, em drift
  [ "${d:-9999}" -le 300 ] && ok "relógio da música: no máximo ${d} ms seguidos a mais de 40 ms do som" || no "relógio da música: ${d:-?} ms seguidos a mais de 40 ms do som"
}
robo na-gruta-do-rei-da-montanha 6 14
robo na-gruta-do-rei-da-montanha 4 14

# Perfis gráficos: a mesma partida em cada um, sempre o que foi pedido, e o Mínimo mais rápido que o Alto. O emulador pinta sem placa de vídeo: serve de aparelho lento
quadros=()
for g in 0 1 2 3; do
  MARCA='^PLAY '; adb logcat -c; adb shell am force-stop $P
  adb shell am start -n $P/.MainActivity --es song na-gruta-do-rei-da-montanha --ez auto true --ei lanes 4 --ei diff 2 --ei graficos $g >/dev/null
  espera '^PLAY ' 40; sleep 14; foto "perfil-$g"; sleep 7
  f=$(log | grep '^FPS.*PLAY' | tail -3 | sed -E 's/^FPS ([0-9]+) .* leve ([^ ]+) .*/\1 \2/' | awk -v g="$g" '$2 == g { s += $1; n++ } $2 != g { x = 1 } END { print x || !n ? -1 : int(s * 10 / n) }')      # só as três últimas: no Android 5 o registro antigo volta
  log | grep '^FPS.*PLAY' | tail -3 | sed "s/^/       perfil $g: /"
  quadros+=("$f"); caiu "perfil $g"
done
echo "       quadros por segundo vezes dez, do Alto ao Mínimo: ${quadros[*]}"
[[ " ${quadros[*]} " != *" -1 "* ]] && [ "${quadros[3]}" -gt "${quadros[0]}" ] && ok "perfis gráficos: cada um fica no que foi escolhido, e o Mínimo é o mais rápido" || no "perfis gráficos: ${quadros[*]}"

# Estúdio: uma música do APK entra como arquivo da pessoa, passa pelo decodificador do aparelho e é tocada
MARCA=.
# Com internet e o WebView em dia, os instrumentos são separados no próprio aparelho: no emulador demora, e conta como falha se cair no jeito antigo
rede=$(sed -nE 's/.*"(https:\/\/raw[^"]*)".*/\1/p' android/src/br/guitarrero/Nets.java)ouvido/guitarra.net; separa=1; limite=60
# O emulador do Android 9 traz o WebView de 2018, que não abre a página: lá tem de valer o jeito antigo, sem ficar esperando
web=$(adb shell dumpsys webviewupdate | tr -d '\r' | sed -nE 's/.*Current WebView package.*, ([0-9]+)\..*/\1/p' | head -1); echo "       WebView ${web:-?}, $(adb shell cat /proc/meminfo | awk '/MemTotal/ { print int($2 / 1000) }') MB de memória"
velho=0; [ -n "$web" ] && [ "$web" -lt 91 ] && velho=1
[ $velho = 1 ] || { limite=480; curl -sfIL -m 20 --retry 4 --retry-all-errors -o /dev/null "$rede" && separa=2; }
sdk=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
painel() { adb shell cmd statusbar "$1" >/dev/null; sleep 2; }
aperta() { # toca no meio do que tem este texto ou nome na tela
  local n; for _ in 1 2 3; do adb shell uiautomator dump /sdcard/tela.xml >/dev/null 2>&1; n=$(adb exec-out cat /sdcard/tela.xml 2>/dev/null | tr '>' '\n' | grep -aiE "(text|resource-id|content-desc)=\"[^\"]*($1)" | tail -1 | sed -nE 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/p'); [ -n "$n" ] && break; sleep 1; done
  [ -n "$n" ] || { echo "       não achei '$1' na tela: $(adb exec-out cat /sdcard/tela.xml 2>/dev/null | tr '>' '\n' | grep -aoE ' text="[^"]+"' | head -12 | tr '\n' ' ')"; return 1; }
  adb shell input tap $(echo "$n" | awk '{ print int(($1 + $3) / 2), int(($2 + $4) / 2) }')
}
servico() { adb shell dumpsys activity services $P | tr -d '\r' | grep -E 'isForeground=true'; }
# A conversão inteira com o jogo fora da tela (#123): o serviço segura o processo, a notificação mostra o andamento e o aviso conta o fim
adb logcat -c; adb shell am force-stop $P; adb shell am start -n $P/.MainActivity --es estudio na-gruta-do-rei-da-montanha >/dev/null; ini=$SECONDS
if [ "$sdk" -ge 33 ]; then sleep 6; foto permissao; aperta permission_allow_button && ok "avisar: a permissão é pedida ao começar" || no "a permissão de avisar não foi pedida"; sleep 1; fi
# Aparelho rápido converte em menos de um segundo: o estado é anotado sem parar desde antes de sair da tela, e não uma vez só, talvez tarde
sombra=$(mktemp); adb shell "for i in \$(seq 300); do dumpsys activity services $P; dumpsys power; sleep 0.05; done" >"$sombra" 2>/dev/null & vigia=$!
adb shell input keyevent HOME
espera '^FORA fila' 15; sleep 2; kill $vigia 2>/dev/null; wait $vigia 2>/dev/null; s=$(tr -d '\r' <"$sombra" | grep -aE 'isForeground=true' | tail -1)
[ -n "$s" ] && ok "fora da tela: serviço em primeiro plano" || { no "fora da tela: sem serviço"; adb shell dumpsys activity services $P | head -40; adb logcat -d -v time | grep -aE 'segundo plano|ForegroundService|ActivityManager.*guitarrero' | tail; }
[ "$sdk" -lt 34 ] || { echo "$s" | grep -qE 'types=(0x)?0*1\b' && ok "tipo do serviço declarado" || no "tipo do serviço: $s"; }
grep -a 'guitarrero:trabalho' "$sombra" >/dev/null && ok "fora da tela: o processador fica acordado" || no "fora da tela: o processador pode dormir"
adb logcat -d -v time -s Guitarrero:V | grep -aE 'FORA|AVISO|ESTUDIO|segundo plano' | cut -c7-160 | sed 's/^/       /'
painel expand-notifications; foto notificacao; painel collapse
if espera '^ESTUDIO ' $limite; then
  espera '^FORA fim' 10; sleep 2
  log | grep -q '^AVISO Música pronta para tocar' && [ -z "$(servico)" ] && ok "fora da tela: acabou, avisou e soltou o serviço" || { no "fora da tela: fim sem aviso, ou serviço preso"; log | grep -aE '^(FORA|AVISO|ERRO)'; }
  painel expand-notifications; foto notificacao-pronta
  aperta 'sica pronta para tocar' && espera '^FPS .*STUDIO' 25 && foto notificacao-toque && ok "o toque no aviso abre o Estúdio" || { no "o toque no aviso não abriu o Estúdio"; log | grep -a '^FPS' | tail -2; }
  caiu 'fora da tela'
  echo "       converteu em $((SECONDS - ini)) s"; log | grep -a '^OUVIDO\|^ouvido' | sed 's/^/       /'
  read -r _ id facil _ _ expert ms gen < <(log | grep '^ESTUDIO ' | tail -1)
  [ "$expert" -ge 260 ] && [ "$expert" -le 330 ] && [ "$facil" -ge 30 ] && [ "$ms" -ge 70000 ] && [ "$ms" -le 78000 ] && ok "estúdio: $facil notas no Fácil e $expert no Expert" || no "estúdio: notas $facil a $expert, $ms ms"
  [ $velho = 0 ] || { adb logcat -d -v raw -s Guitarrero:V | grep -a 'ouvido: WebView velho' >/dev/null && [ "$gen" = 1 ] && ok "WebView velho: vale o jeito antigo, na hora" || no "WebView velho: gerador $gen"; }
  [ "$gen" -ge $separa ] && ok "estúdio: $([ "$gen" -ge 2 ] && echo "instrumentos separados no aparelho" || echo "banda toda junta")" || no "estúdio: caiu no gerador antigo"
  if [ $separa = 2 ]; then                                  # as redes no motor nativo, sem cair no de reserva (#172)
    log | grep -q '^OUVIDO motor nativo' && ! log | grep -q 'sem o motor nativo' && ok "separação no motor nativo" || { no "a separação não usou o motor nativo"; adb logcat -d -v time | grep -aE 'ouvido|UnsatisfiedLink|libouvido|FATAL' | cut -c7-240 | tail; }
  fi
  if [ $separa = 2 ]; then                                  # a faixa do instrumento foi guardada e encaixada; adiante, Parar, e fechar o jogo no meio
    fx=$(adb logcat -d -v raw -s System.out:I System.err:W | tr -d '\r' | grep -a 'Guitarrero: faixa guitarra' | tail -1); echo "       $fx"
    echo "$fx" | grep -qE 'faixa guitarra, [0-9]{6} bytes, desvio -?[0-9.]+ ms' && ok "instrumento mais alto: faixa guardada em Opus" || no "a faixa do instrumento não foi guardada"
    # No cartão, Fazer bateria e, embaixo, a confirmação. O trabalho leva poucos segundos (as faixas já estão guardadas), menos do que abrir o painel e tocar nele: com o jogo fora da tela, o processo dela fica congelado (STOP) até o CONT
    ouvido() { adb shell "su 0 kill -$1 \$(ps -A -o PID,NAME | grep sandboxed_process | awk '{ print \$1 }')" || echo "       não consegui congelar a separação"; }
    MARCA=.; fazer() { adb logcat -c; adb shell am force-stop $P; adb shell am start -n $P/.MainActivity --es ir "'instrumento $id'" >/dev/null; sleep 7; canto -100 166; sleep 1; canto 102 292; sleep 1; adb shell input keyevent HOME; espera '^FORA fila' 10 || no "fazer outro instrumento fora da tela"; ouvido STOP; }
    fazer; painel expand-notifications; foto notificacao-parar; aperta Parar; ouvido CONT; espera '^FORA fim' 40 && log | grep -q '^PARAR fila' && ! log | grep -q '^AVISO' && ok "Parar na notificação para o trabalho" || { no "Parar na notificação"; log | grep -aE '^(FORA|AVISO|PARAR|OUVIDO)' | tail -5; }
    painel collapse
    fazer; t=$(adb shell am stack list | tr -d '\r' | grep -oE "taskId=[0-9]+: $P/" | grep -oE '[0-9]+' | head -1)
    # Como quem abre a lista e joga o jogo fora. Enquanto o Android ainda o conta como o que está na tela (0), ele encerra tudo sem avisar o jogo: espera o serviço valer
    for _ in $(seq 20); do sleep 1; [ -n "$(servico)" ] && [ "$(adb shell "su 0 cat /proc/\$(pidof $P)/oom_score_adj" | tr -d '\r')" -gt 0 ] 2>/dev/null && break; done
    ouvido CONT; adb shell am stack remove "$t"
    espera '^AVISO O jogo foi fechado antes de acabar' 15 && sleep 1 && [ -z "$(servico)" ] && ok "fechar o jogo para o trabalho e avisa" || { no "fechar o jogo no meio (tarefa $t)"; log | grep -aE '^(FORA|AVISO|ERRO)' | tail -5; servico; adb logcat -d -v time | tr -d '\r' | grep -a 'Activity.*guitarrero' | cut -c7-240 | tail; }
    # Aberto de novo, a fila continua sozinha de onde parou (#156), com o jogo na tela
    painel collapse; adb logcat -c; adb shell am force-stop $P; adb shell am start -n $P/.MainActivity --es ir fila >/dev/null
    espera '^FILA continua: 1' 25 && espera "^INSTRUMENTO $id" $limite && sleep 2 && foto fila && ok "aberto de novo, a fila continua" || { no "a fila não continuou"; log | grep -aE '^(FILA|INSTRUMENTO|ERRO|AVISO|OUVIDO)' | tail; }
    caiu 'parar e fechar'
  fi
  robo "$id" 5 14
  [ $separa = 1 ] || { adb logcat -d -v raw -s Guitarrero:V | grep -a -E 'SOM com a faixa|sem a faixa|misturador' | sed 's/^/       /'; adb logcat -d -v raw -s Guitarrero:I | grep -aq 'SOM com a faixa' && ok "instrumento mais alto: a partida toca com a faixa somada" || no "a partida tocou sem a faixa"; }
else no "estúdio não converteu em $limite s"; adb logcat -d -v time -s Guitarrero:V | grep -av 'FPS' | cut -c7-240 | tail -30; adb logcat -d -v time | grep -ai 'chromium\|cr_\|lowmemory' | cut -c7-240 | tail -20; foto estudio-parado; fi

tabua() { # tábua do Início, de cima para baixo (0 é Jogo Rápido), com as sete à vista: as medidas de Home.java
  canto $(awk -v w="$W" -v h="$H" -v i="$1" 'BEGIN { s = w / 640 < h / 360 ? w / 640 : h / 360; v = w / s; v = (v > 860 ? 860 : v) - 20; print -v / 2 + 66 * (v - 28) / 604, 34.5 + 48.5 * i }')
}
# Disco de PS1 com essa música: Minhas Músicas (a quarta tábua), Mais, Baixar para PS1, Montar. O .zip fica em Downloads (Android 10+) ou na pasta do jogo, e abre num computador
MARCA=.
adb logcat -c; adb shell am force-stop $P; adb shell am start -n $P/.MainActivity >/dev/null; sleep 6
tabua 3; sleep 2; foto estudio; canto 142 27; sleep 1; canto 142 85; sleep 2; foto disco; canto 152 308
if espera '^DISCO 1 ' 120; then
  rm -rf build/disco; mkdir -p build/disco; foto disco-pronto
  adb pull /sdcard/Download/Guitarrero/Meu_Guitarrero.zip build/disco/ >/dev/null 2>&1 || adb pull /sdcard/Android/data/$P/files/discos/Meu_Guitarrero.zip build/disco/ >/dev/null 2>&1
  python3 -c "import zipfile; z = zipfile.ZipFile('build/disco/Meu_Guitarrero.zip'); assert z.testzip() is None; n = z.namelist(); assert [x[-4:] for x in n] == ['.bin', '.cue'] and z.getinfo(n[0]).file_size % 2352 == 0 and z.getinfo(n[0]).file_size > 12e6" && ok "disco de PS1: $(stat -c %s build/disco/*.zip) bytes, inteiro" || no "disco de PS1 estragado ou fora do lugar"
else no "o disco de PS1 não ficou pronto"; foto disco-pronto; adb logcat -d -v raw -s Guitarrero:V | tail -5; fi
caiu 'disco de PS1'

# A placa de vídeo já falhou numa abertura e não na outra: abre várias vezes seguidas
abriu=0
for i in 1 2 3 4 5 6; do
  caiu "abertura $i"; adb shell am force-stop $P; adb logcat -c; sleep 1; adb shell am start -n $P/.MainActivity >/dev/null
  pid=; for _ in $(seq 20); do pid=$(adb shell ps | tr -d '\r' | awk -v p=$P '$NF == p { print $2 }'); [ -n "$pid" ] && break; sleep 0.5; done
  [ -n "$pid" ] || pid=$(adb shell pidof $P | tr -d '\r')
  for _ in $(seq 15); do adb logcat -d -v threadtime | tr -d '\r' | grep -E "^[^ ]+ +[^ ]+ +$pid .*FPS.*leve [0-9]" >/dev/null && { abriu=$((abriu + 1)); break; }; sleep 1; done
done
[ $abriu = 6 ] && ok "quintal pintado nas 6 aberturas seguidas" || { no "quintal pintado em $abriu de 6 aberturas"; adb logcat -d -v time -s Guitarrero:V | tail -20; }

# O jogo instala uma cópia de si mesmo: o Android tem de chegar à janela de confirmação
MARCA=.
adb logcat -c; adb shell am force-stop $P; adb shell am start -n $P/.MainActivity --ez reinstalar true >/dev/null
espera '^INSTALAR -1 ' 30 && log | grep -q '^REINSTALAR null' && ok "atualização: o Android pede a confirmação" || { no "a atualização não chegou ao Android"; adb logcat -d -v raw -s Guitarrero:V | grep -E 'INSTALAR|instalar|ERRO' | tail -5; }
sleep 3; foto instalar; caiu 'atualização'
adb shell input keyevent BACK; sleep 1
# Com o jogo fora da tela o Android não abre janela: vem um aviso, e a janela espera a pessoa voltar
adb logcat -c; adb shell am force-stop $P; adb shell am start -n $P/.MainActivity --ez reinstalar true --ei espera 6000 >/dev/null; sleep 4; adb shell input keyevent HOME
if espera '^AVISO Versão nova baixada' 40; then
  painel expand-notifications; foto instalar-aviso; aperta 'nova baixada'; sleep 5; foto instalar-volta
  adb shell dumpsys activity activities | tr -d '\r' | grep -iE 'resumed.*packageinstaller|resumed.*InstallStart|Focused.*packageinstaller' >/dev/null && ok "atualização fora da tela: o toque no aviso abre a confirmação" || { no "atualização fora da tela: sem confirmação"; adb shell dumpsys activity activities | grep -i resumed | head -5; }
else no "atualização fora da tela: sem aviso"; adb logcat -d -v raw -s Guitarrero:V | grep -E 'INSTALAR|AVISO|ERRO' | tail -5; fi
painel collapse; adb shell input keyevent BACK; sleep 1; caiu 'atualização fora da tela'

# Aviso com o jogo fechado (#172): a hora marcada acorda o jogo, que avisa, e o toque leva à tela certa. De noite ele se cala: o aparelho passa a um fuso em que é meio-dia
adb logcat -c; adb shell am force-stop $P; FUSO=$(adb shell getprop persist.sys.timezone | tr -d '\r'); h=$((10#$(date -u +%H) - 12))
adb shell service call alarm 3 s16 "$([ $h = 0 ] && echo Etc/GMT || printf 'Etc/GMT%+d' $h)" >/dev/null; sleep 2
adb shell am start -n $P/.MainActivity --ei sino 12 >/dev/null; sleep 5; adb shell input keyevent HOME; sleep 1
adb shell dumpsys alarm | tr -d '\r' | grep -E "$P/.Bell|$P.*Bell" >/dev/null && ok "avisos: hora marcada no Android" || { no "avisos: nenhuma hora marcada"; adb shell dumpsys alarm | grep -i guitarrero | head -5; }
adb shell am kill $P                                      # sai da memória, e a hora marcada continua valendo
if espera '^AVISO Teste do sino' 90; then
  painel expand-notifications; foto avisos; aperta 'Teste do sino'; sleep 6; foto avisos-volta
  adb shell dumpsys activity activities | tr -d '\r' | grep -iE "resumed.*$P" >/dev/null && ok "avisos: tocou com o jogo fechado, e o toque abre o jogo" || no "avisos: o toque não abriu o jogo"
else no "avisos: a hora passou e nada tocou"; adb logcat -d -v time | grep -E 'SINO|AVISO|Bell' | tail -8; fi
painel collapse; caiu 'avisos'; adb shell service call alarm 3 s16 "${FUSO:-GMT}" >/dev/null

MARCA='^PLAY na-gruta'
adb logcat -c; adb shell am force-stop $P; adb shell am start -n $P/.MainActivity >/dev/null; sleep 6; foto menu
read -r W H < <(adb shell wm size | tail -1 | tr -d '\r' | sed -E 's/.*: ([0-9]+)x([0-9]+)/\1 \2/')
[ "$W" -lt "$H" ] && { t=$W; W=$H; H=$t; }
passo() { # escolha da música (Steps.java): distância da beira direita da coluna, que tem no máximo 860, e altura
  canto $(awk -v w="$W" -v h="$H" -v x="$1" -v y="$2" 'BEGIN { s = w / 640 < h / 360 ? w / 640 : h / 360; v = w / s; v = v > 860 ? 860 : v; print v / 2 - 10 - x, y }')
}
tocar() { passo 73 332; }                                 # o botão Tocar, em qualquer passo
gestos() { # da capa do meio ao cartão Com gestos: o perfil, Avançar, a fileira arrastada até o fim
  canto 25 150; sleep 1; passo 53 253; sleep 1
  adb shell input swipe $((W * 80 / 100)) $((H / 2)) $((W * 45 / 100)) $((H / 2)) 300; sleep 1; foto mao-cartoes; passo 55 176
}
tabua 0; sleep 2; foto musicas                            # Jogo Rápido
tocar
espera '^PLAY ' 15 && ok "menu: Tocar começa a partida" || no "o toque em Tocar não abriu a partida"
sleep 2; adb shell input keyevent HOME; sleep 2
adb shell am start -n $P/.MainActivity >/dev/null; sleep 3; foto volta
adb shell pidof $P >/dev/null 2>&1 || adb shell ps | grep -q $P && ok "sair e voltar" || no "o app fechou"
# A noite do menu se cala fora da tela e volta com o jogo (#51)
adb logcat -c; adb shell am force-stop $P; adb shell am start -n $P/.MainActivity --es arquivos "https://raw.githubusercontent.com/L1NDS0N/guitarrero/${SHA:-main}/web/assets/" >/dev/null
if MARCA=. espera '^NOITE ligada' 20; then
  MARCA=. espera '^TRILHA ligada' 40 && ok "a trilha do menu baixa e toca" || no "a trilha do menu não tocou"
  adb shell input keyevent HOME; MARCA=. espera '^TRILHA calada' 10 && ok "fora da tela: a trilha se cala" || no "a trilha do menu continua fora da tela"
  MARCA=. espera '^NOITE calada' 10 && ok "fora da tela: a noite do menu se cala" || no "a noite do menu continua fora da tela"
  adb logcat -c; adb shell am start -n $P/.MainActivity >/dev/null; MARCA=. espera '^NOITE ligada' 10 && ok "de volta ao menu: a noite volta" || no "de volta ao menu, a noite ficou muda"
else no "a noite do menu não ligou"; fi
adb logcat -d -v raw -s Guitarrero:V | grep -E 'ERRO cen' && no "a placa de vídeo não pintou o quintal"
caiu 'sair e voltar'
# Procurar (#192): o campo é do Android, por cima do jogo, e responde a cada letra. Vai pelas setas: capa, grupo, Procurar; uma a mais, porque o Android pode gastar a primeira para sair do modo de toque
MARCA=.
adb logcat -c; adb shell am force-stop $P; adb shell am start -n $P/.MainActivity >/dev/null; sleep 6
tabua 0; sleep 2; for k in DPAD_UP DPAD_UP DPAD_UP DPAD_LEFT ENTER; do adb shell input keyevent $k; sleep 1; done; sleep 1; foto procurar-aberto
[ $(adb shell dumpsys input_method | grep -c 'mInputShown=true') -gt 0 ] && ok "procurar: o teclado do aparelho abre" || echo "       procurar: teclado não apareceu (aparelho com teclado de verdade)"
adb shell input text gruta; espera '^PROCURAR 5 letras: [1-9]' 10 && ok "procurar: acha enquanto se escreve" || { no "procurar não achou"; log | grep PROCURAR | tail -3; }
foto procurar; adb shell input keyevent DPAD_DOWN; sleep 1; adb shell input keyevent ENTER; sleep 2; foto procurar-perfil
caiu 'procurar'
# A janela de escrever (#192): o papel é do jogo e o campo, do Android. Pronto entrega, Voltar desiste, e o jogo continua embaixo
escreve() { adb logcat -c; adb shell am force-stop $P; adb shell am start -n $P/.MainActivity --ei escrever "$1" >/dev/null; sleep 9; }
escreve 4; adb shell input text saci; sleep 1; foto escrever
aperta 'Pronto'; espera '^ESCREVEU saci' 10 && ok "escrever: Pronto entrega o texto" || { no "a janela de escrever não entregou o texto"; log | tail -5; }
escreve 20; adb shell input text nada; sleep 1; aperta 'Voltar'; sleep 1; adb shell pidof $P >/dev/null || no "Voltar na janela de escrever fechou o jogo"
log | grep -iq '^ESCREVEU nada' && { no "Voltar entregou o texto"; log | grep ESCREVEU; } || ok "escrever: Voltar desiste"       # pelo texto: o registro nem sempre se limpa, e o do passo de antes fica
escreve -1; adb shell input text verso; sleep 1; foto escrever-comprido
caiu 'escrever'
# Tela "Configurar controle", só para a foto. Opções é a sétima tábua (Game.optionsLine)
adb shell am force-stop $P; adb shell am start -n $P/.MainActivity >/dev/null; sleep 6
read -r assunto ajuste < <(awk -v w="$W" -v h="$H" 'BEGIN { s = w / 640 < h / 360 ? w / 640 : h / 360; v = w / s; v = v > 800 ? 800 : v; k = (v - 640) / 160; print 53 + 12 * k - v / 2, 346 + 94 * k - v / 2 }')      # as medidas de OptionsScreen
tabua 6; sleep 2; foto opcoes; canto "$assunto" 276; sleep 1; canto "$ajuste" 124; sleep 2; foto controle
caiu 'configurar controle'

# Câmera dos gestos (#242), em Opções: a câmera e o leitor nativo de verdade, sem WebView. Na do emulador não há mão nenhuma
MARCA=.
adb logcat -c; adb shell am force-stop $P; adb shell pm grant $P android.permission.CAMERA
adb shell am start -n $P/.MainActivity --es arquivos "https://raw.githubusercontent.com/L1NDS0N/guitarrero/${SHA:-main}/web/assets/" >/dev/null; sleep 6
tabua 6; sleep 2; canto "$assunto" 276; sleep 1; canto "$ajuste" 317; sleep 2; foto olhar; canto -170 151
if espera '^MAO câmera' 60 && espera '^FPS.*EYE mão .*câmera [1-9]' 20; then ok "câmera dos gestos: $(log | grep '^MAO câmera' | tail -1);$(log | grep '^FPS.*EYE mão' | tail -1 | sed 's/.*EYE//')"; else no "a câmera dos gestos não abriu"; adb logcat -d -v brief | grep -iE 'MAO |mão|ERRO |camera' | cut -c1-240 | tail -40; fi
foto olhar-ligada; canto 176 285; sleep 4; foto olhar-pequena
caiu 'câmera dos gestos'

# Tocar com gestos (#278), com a câmera de mentira do emulador: não há mão nenhuma nela, mas a permissão, o leitor nativo, a tela, a rede de Libras e a partida são os de verdade
MARCA=.
adb logcat -c; adb shell am force-stop $P; adb shell pm grant $P android.permission.CAMERA
adb shell am start -n $P/.MainActivity --es arquivos "https://raw.githubusercontent.com/L1NDS0N/guitarrero/${SHA:-main}/web/assets/" >/dev/null; sleep 6
tabua 0; sleep 2; gestos; sleep 4; foto mao-convite
canto 137 320                                             # Ligar a câmera
if espera '^MAO câmera' 90 && espera '^FPS.*HANDS mão .*câmera [1-9]' 20; then
  ok "mão: $(log | grep '^MAO câmera' | tail -1);$(log | grep '^FPS.*HANDS mão' | tail -1 | sed 's/.*HANDS//')"; foto mao-ajuste
  adb logcat -c; canto 91 35; sleep 8                     # Libras: a rede mais fina chega com a câmera ligada
  adb logcat -c; espera '^FPS.*HANDS mão .*câmera [1-9]' 20 && ! log | grep -q '^MAO sem' && ok "Libras:$(log | grep '^FPS.*HANDS mão' | tail -1 | sed 's/.*HANDS//')" || no "em Libras a câmera parou, ou a rede não veio"; foto mao-libras
  canto 1 35; sleep 3                                      # de volta à pinça
  adb shell input keyevent BACK; sleep 2; foto mao-musicas
  tocar
  espera '^PLAY ' 40 && log | grep -q '^MAO nativa' && ok "mão: $(log | grep '^MAO nativa' | tail -1)" || no "com a mão, a partida não começou pelo leitor nativo"
  sleep 9; foto mao-partida; log | grep '^FPS.*PLAY' | sed 's/^/       /'
else no "o leitor de mãos não abriu"; foto mao-falhou; adb logcat -d -v brief | grep -iE 'MAO |mão|ERRO |camera' | cut -c1-240 | tail -40; fi
caiu 'tocar com gestos'

# Meus botões e a Feira: os desenhos vêm da internet na primeira vez, e o aparelho pinta
if [ $velho = 0 ]; then
  MARCA=.; adb logcat -c; adb shell am force-stop $P
  adb shell am start -n $P/.MainActivity --es arquivos "https://raw.githubusercontent.com/L1NDS0N/guitarrero/${SHA:-main}/web/assets/" >/dev/null; sleep 6
  tabua 6; sleep 2; canto "$assunto" 324; sleep 1; canto "$ajuste" 123; sleep 1      # Opções, Aparelho, Cenário
  espera '^FOLHA aberta: feira' 60 && ok "Feira baixada e aberta" || no "a Feira não chegou"
  sleep 3; foto feira
  adb shell input keyevent BACK; sleep 2; canto -66 30 d; sleep 2; canto 238 97; sleep 1; foto personalizar; canto 145 231; sleep 2; foto botoes-abertos        # o rosto, Personalizar, Meus botões
  canto -207 281; sleep 1; canto 61 150                     # Estilo na fileira toda, e a primeira peça
  for _ in $(seq 60); do [ "$(log | grep -c '^OFICINA')" -ge 6 ] && break; sleep 1; done
  [ "$(log | grep -c '^OFICINA')" -ge 6 ] && ok "seis botões pintados" || no "botões: $(log | grep -c '^OFICINA') de 6"
  log | grep '^OFICINA' | sed 's/^/       /'; sleep 2; foto botoes
  adb logcat -d -v raw -s Guitarrero:V | grep -aE 'ERRO (oficina|feira)' && no "Oficina ou Feira com erro"
  adb shell am force-stop $P; adb shell am start -n $P/.MainActivity --es song na-gruta-do-rei-da-montanha --ez auto true --ei lanes 5 >/dev/null
  espera '^PLAY ' 40 && sleep 14; foto botoes-partida; cena 'Meus botões'
  caiu 'Meus botões'
fi
# Ir e voltar de outro aplicativo sem parar (#283), no menu e no meio da música, pela tela inicial e pela lista dos recentes, cada vez num ponto do quadro: o processo tem de ser sempre o mesmo
vaivem() { # nome e como abrir
  local n=$1 was now k; shift
  adb shell am force-stop $P; adb logcat -c; MARCA=.
  adb shell am start -n $P/.MainActivity "$@" >/dev/null; was=
  for _ in $(seq 40); do was=$(adb shell pidof $P | tr -d '\r'); [ -n "$was" ] && break; sleep 1; done      # no Android 9 o registro de antes às vezes volta, e a linha FPS dele não diz que este abriu
  espera '^FPS' 40; sleep 2
  for k in $(seq 14); do
    adb shell "input keyevent $([ $((k % 2)) = 0 ] && echo HOME || echo APP_SWITCH); sleep 0.$((k * 3 % 10)); am start -n $P/.MainActivity >/dev/null; sleep $((k % 3)).$((k * 7 % 10))"
  done
  sleep 3; now=$(adb shell pidof $P | tr -d '\r')
  [ -n "$was" ] && [ "$was" = "$now" ] && espera '^FPS' 15 && ok "vai e vem $n: 14 trocas de aplicativo, e o jogo de pé" || no "vai e vem $n: o jogo fechou ($was, $now)"
  caiu "vai e vem $n"
}
vaivem 'no menu'
vaivem 'na música' --es song na-gruta-do-rei-da-montanha --ez auto true --ei lanes 4
# Uma queda de verdade (#283): o Android derruba o jogo, que abre de novo, tem o motivo anotado uma vez só e convida a ver
adb shell am force-stop $P; adb logcat -c; adb shell am start -n $P/.MainActivity >/dev/null; espera '^FPS.*MENU' 30
adb shell am crash $P; sleep 4; adb shell am force-stop $P; adb logcat -c; MARCA=.
adb shell am start -n $P/.MainActivity >/dev/null
if espera '^QUEDAS Erro no jogo, tela MENU' 30 && sleep 3 && [ "$(log | grep -c '^QUEDAS Erro no jogo')" = 1 ]; then ok "queda anotada: $(log | grep -m1 '^QUEDAS')"; foto queda-convite
else no "a queda não ficou anotada"; log | grep -aE '^QUEDAS|quedas' | head; adb logcat -d -v raw -s Guitarrero:W | grep quedas | head -5; fi
# Em pé, só para quem escolhe: o jogo abre deitado, e a opção vira a tela. Por último, num aparelho sem nada guardado
MARCA=.
adb logcat -c; adb shell am force-stop $P; adb shell pm clear $P >/dev/null; vira em-pe; sleep 2      # o Android ainda fecha o que sobrou do jogo depois de limpar
adb shell am start -n $P/.MainActivity >/dev/null
espera '^TELA ' 30 && sleep 4 || { foto em-pe-parado; adb logcat -d -v time | tr -d '\r' | grep -E "$P" | cut -c7-220 | tail -30; }      # parou na abertura: diz o que o sistema fez
[ "$(log | grep '^TELA ' | tail -1 | sed -E 's/TELA ([0-9]+)x([0-9]+).*/\1 \2/' | awk '{ print ($1 > $2) }')" = 1 ] && ok "celular em pé, e o jogo abre deitado" || no "abriu em pé sem ninguém escolher"
vira deitado; sleep 2
canto 94 310; sleep 3; canto -66 30 d; sleep 2; canto -66 30 d; sleep 2
tabua 6; sleep 2; canto 0 248; sleep 1; foto em-pe-opcoes; vira em-pe; canto "$assunto" 132; sleep 1; canto "$ajuste" 316; sleep 3      # Opções, Entendi (a dica da primeira vez) e, em Tela, Tela em pé
posta em-pe && ok "menu em pé: $(log | grep '^TELA ' | tail -1)"; foto em-pe-menu
adb logcat -c; adb shell am force-stop $P
adb shell am start -n $P/.MainActivity --es song na-gruta-do-rei-da-montanha --ez auto true --ei lanes 5 >/dev/null
if espera '^PLAY ' 40; then
  posta em-pe; sleep 14; foto em-pe-partida; cena 'em pé'
  adb emu sensor set acceleration 9.81:0:0 >/dev/null 2>&1; sleep 5
  log | grep -E '^(TELA|PLAY|FPS)' | tail -8 | sed 's/^/       /'
  log | grep -qE '^FPS.*PAUSE' && no "deitar o celular mexeu na partida em pé" || ok "deitar o celular não mexe na partida em pé"
  foto em-pe-deitado
else no "a música não começou em pé"; fi
caiu 'em pé'
vira deitado
# Fechado de repente no meio da separação, e aberto de novo: continua do trecho em que parou, com as mesmas notas (#172)
log | grep -a '^RITMO' | tail -1 | sed 's/^/       /'
if [ $separa = 2 ] && [ -n "${expert:-}" ]; then
  MARCA=.; adb logcat -c; adb shell am force-stop $P; adb shell pm clear $P >/dev/null
  adb shell am start -n $P/.MainActivity --es estudio na-gruta-do-rei-da-montanha >/dev/null
  if [ "$sdk" -ge 33 ]; then sleep 6; aperta permission_allow_button; fi
  espera '^OUVIDO [56]0%' $limite || no "a separação não chegou à metade"
  adb shell am force-stop $P; adb logcat -c; adb shell am start -n $P/.MainActivity --es ir fila >/dev/null
  espera '^ESTUDIO ' $limite; read -r _ _ f2 _ _ e2 _ < <(log | grep '^ESTUDIO ' | tail -1); log | grep -a 'ouvido: ' | sed 's/^/       /'
  log | grep -qE 'ouvido: continua do trecho [1-9]' && [ "$f2 $e2" = "$facil $expert" ] && ok "fechado no meio, continuou do trecho, com as mesmas notas" || { no "continuar do meio: $f2 e $e2 notas, eram $facil e $expert"; log | grep -aE '^(FILA|OUVIDO|ERRO)' | tail; }
  log | grep -q '^OUVIDO rede .*: guardada' && ! log | grep -qE '^OUVIDO rede .*: baixada|Baixando o separador' && ok "aberto de novo, o separador vem do aparelho, sem baixar" || { no "o separador baixou de novo"; log | grep -aE '^OUVIDO' | head; }
  caiu 'continuar do meio'
fi
[ $bad = 0 ] && echo "APARELHO OK" || { adb logcat -d | tail -60; exit 1; }
