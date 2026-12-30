#!/usr/bin/env bash
# Monta dist/guitarrero.apk sem Gradle: aapt2 -> javac -> R8 -> zipalign -> apksigner.
# Usa o SDK de ANDROID_HOME; sem ele, os pacotes do Ubuntu (aapt apksigner zipalign libandroid-23-java) e o R8 oficial.
# Assinatura: ANDROID_KEYSTORE_B64 e ANDROID_KEYSTORE_PASS. Sem elas, uma chave de teste criada na hora.
set -euo pipefail
cd "$(dirname "$0")/.."
export LC_ALL=C.UTF-8
B=build/android; OUT=dist/guitarrero.apk; MAX=8000000; MIN=28        # Android 9: decisão do dono (#180)
VERSION=${VERSION:-$(git describe --tags --always 2>/dev/null || echo dev)}
rm -rf "$B/classes" "$B/dex" "$B/res" "$B/gen"; mkdir -p "$B"/{classes,stubs,dex,res/drawable-nodpi,gen} dist

bt=$(ls -d "${ANDROID_HOME:-/nada}"/build-tools/* 2>/dev/null | sort -V | tail -1 || true)
[ -n "$bt" ] && PATH="$bt:$PATH"
JAR=$(ls "${ANDROID_HOME:-/nada}"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1 || true)
JAR=${JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
for t in aapt2 zipalign apksigner javac keytool; do command -v $t >/dev/null || { echo "Falta $t: apt-get install aapt apksigner zipalign libandroid-23-java default-jdk-headless"; exit 1; }; done
[ -f "$JAR" ] || { echo "Falta android.jar: apt-get install libandroid-23-java"; exit 1; }
R8=$bt/lib/d8.jar                                                       # o R8 vem no mesmo pacote do D8
if [ ! -f "$R8" ]; then
  R8="${TOOLCHAINS:-$HOME/toolchains}/r8-8.5.35.jar"
  if [ ! -f "$R8" ]; then
    mkdir -p "$(dirname "$R8")"
    curl -fsSL --retry 6 --retry-max-time 180 --connect-timeout 20 --speed-limit 1000 --speed-time 30 -o "$R8.new" https://storage.googleapis.com/r8-releases/raw/8.5.35/r8.jar
    echo "cb112407ef132dfcb1e5e1a9d4e6fefa89807822e65a9ffbdbb68ee442985405  $R8.new" | sha256sum -c --quiet
    mv "$R8.new" "$R8"
  fi
fi

python3 tools/pipeline/export_android.py "$B"

# v1.2.3 -> 10203; fora de uma versão marcada, vale a última
n=$(grep -oE '^v?[0-9]+\.[0-9]+\.[0-9]+' <<<"$VERSION" | tr -d v || true); IFS=. read -r a b c <<<"${n:-0.0.1}"
cp -r android/res/. "$B/res"
aapt2 compile --dir "$B/res" -o "$B/res.zip"
M=$B/AndroidManifest.xml; cp android/AndroidManifest.xml "$M"
api=$(basename "$(dirname "$JAR")" | sed -nE 's/^android-([0-9]+).*/\1/p')        # o tipo do serviço nasceu na API 29; sem ele, o Android 14 recusa o trabalho fora da tela
[ "${api:-0}" -ge 29 ] || { sed -i 's/ android:foregroundServiceType="[^"]*"//' "$M"; echo "${GITHUB_ACTIONS:+::warning::}Plataforma ${api:-?}: APK sem o tipo do serviço, não serve para publicar"; }
aapt2 link -o "$B/base.apk" -I "$JAR" --manifest "$M" --java "$B/gen" -A "$B/assets" -0 ogg \
  --min-sdk-version $MIN --target-sdk-version 34 --version-code $((a * 10000 + b * 100 + c)) --version-name "${VERSION#v}" "$B/res.zip"
javac -nowarn -Xlint:-options -encoding UTF-8 --release 8 -cp "$JAR" -d "$B/stubs" $(find android/stubs -name "*.java")       # só para compilar: não vão no APK
javac -nowarn -Xlint:-options -encoding UTF-8 --release 8 -cp "$JAR:$B/stubs" -d "$B/classes" android/src/br/guitarrero/*.java "$B"/gen/br/guitarrero/{Cena,Tinta}.java
# O R8 tira o que ninguém chama e encurta os nomes (#213); android/r8.pro diz o que é chamado de fora. Nome curto num erro: build/android/mapping.txt
classes=$(find "$B/classes" -name '*.class')
java -cp "$R8" com.android.tools.r8.D8 --release --min-api $MIN --lib "$JAR" --classpath "$B/stubs" --output "$B/dex" $classes; before=$(stat -c %s "$B/dex/classes.dex")
java -cp "$R8" com.android.tools.r8.R8 --release --min-api $MIN --lib "$JAR" --classpath "$B/stubs" --pg-conf android/r8.pro --pg-map-output "$B/mapping.txt" --output "$B/dex" $classes
echo "código: $before bytes, encolhido para $(stat -c %s "$B/dex/classes.dex")"
# O separador e o leitor de mãos nativos (tools/build_nativo.sh) vão prontos, uma biblioteca por processador; o Android tira do APK a dele, ao instalar
python3 - "$B/base.apk" "$B/dex/classes.dex" android/nativo/lib/*/*.so <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'a', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    z.write(sys.argv[2], 'classes.dex')
    for f in sys.argv[3:]: z.write(f, f.removeprefix('android/nativo/'))
PY
zipalign -f -p 4 "$B/base.apk" "$B/aligned.apk"

if [ -n "${ANDROID_KEYSTORE_B64:-}" ]; then
  KEY=$(mktemp); trap 'rm -f "$KEY"' EXIT; base64 -d <<<"$ANDROID_KEYSTORE_B64" >"$KEY"; export KEY_PASS=$ANDROID_KEYSTORE_PASS
else
  KEY=$B/teste.keystore; export KEY_PASS=guitarrero
  [ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -storepass "$KEY_PASS" -alias guitarrero -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Guitarrero teste" 2>/dev/null
  echo "${GITHUB_ACTIONS:+::warning::}Assinado com chave de teste: para atualizar o app, vai ser preciso desinstalar antes"
fi
apksigner sign --ks "$KEY" --ks-pass env:KEY_PASS --min-sdk-version $MIN --out "$OUT" "$B/aligned.apk"
rm -f "$OUT.idsig"
apksigner verify --min-sdk-version $MIN "$OUT"
size=$(stat -c %s "$OUT")
echo "$OUT: $size bytes, versão $VERSION"
[ "$size" -lt $MAX ] || { echo "ERRO: passou de 8 MB"; exit 1; }
