# Guitarrêro: atalhos de build
TOOLCHAINS ?= $(HOME)/toolchains
export TOOLCHAINS
export PATH := $(TOOLCHAINS)/psn00bsdk/bin:$(PATH)
export PSN00BSDK_LIBS := $(TOOLCHAINS)/psn00bsdk/lib/libpsn00b
B := build
PY := python3
VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
ART := $(wildcard tools/generate_assets.py tools/ps1_hud.py tools/hud_art.py tools/wood.py tools/animals.py tools/sculpt.py tools/tim.py tools/common.py assets/raw/*) $(shell find assets/faces -type f)
SND := $(wildcard tools/build_sfx.py tools/common.py) $(shell find assets/sfx web/assets/gritos -type f) web/assets/taca.mp3 web/assets/taca-alma.mp3

.PHONY: all setup assets build disc discs disc-auto import missing web web-serve test-web server server-url test-server test-online apk apk-songs test-android test-cena test-e2e clean
all: disc

setup:
	tools/setup_toolchain.sh

$(B)/gen/assets_gen.h: $(ART)
	$(PY) tools/generate_assets.py $(B)/gen
$(B)/gen/SFX.PAK: $(SND)
	$(PY) tools/build_sfx.py $(B)/gen
$(B)/gen/phrases_gen.h: shared/phrases.json tools/build_phrases.py $(B)/gen/assets_gen.h
	$(PY) tools/build_phrases.py $(B)/gen
assets: $(B)/gen/assets_gen.h $(B)/gen/phrases_gen.h $(B)/gen/SFX.PAK

build: assets
	@echo '#define VERSION "$(VERSION)"' >$(B)/gen/version.new; cmp -s $(B)/gen/version.new $(B)/gen/version.h || cp $(B)/gen/version.new $(B)/gen/version.h
	@test -f $(B)/build.ninja || cmake -S . -B $(B) -G Ninja -DCMAKE_BUILD_TYPE=Release \
		-DCMAKE_TOOLCHAIN_FILE=$(PSN00BSDK_LIBS)/cmake/sdk.cmake -DPSN00BSDK_TC= -DPSN00BSDK_TARGET=mipsel-none-elf >$(B)/cmake.log
	cmake --build $(B)
	@if mipsel-none-elf-nm $(B)/guitar.elf | grep -E ' __(add|sub|mul|div|fix|float|extend|trunc)[a-z]*[sd]f'; then \
		echo "ERRO: ponto flutuante no executável"; exit 1; fi

# make disc            -> dist/guitarrero.* com o que estiver em songs_input (fora dos volumes)
# make disc DISC=Vol2  -> build/discs/GH3_Sertao_Vol2_*.chd    make discs -> todos os volumes com música
SONGS ?= songs_input
VOLUMES = $(notdir $(wildcard $(SONGS)/Vol[0-9]* $(SONGS)/Vol_Extras))
VOL = $(PY) tools/build_disc.py --exe $(B)/guitar.exe --assets $(B)/gen --songs $(SONGS) --disc
disc: build
ifdef DISC
	$(VOL) $(DISC)
else
	$(PY) tools/build_disc.py --exe $(B)/guitar.exe --assets $(B)/gen --work $(B)/disc --out dist/guitarrero
endif

discs: build
	@test -n "$(VOLUMES)" || { echo "Nenhum volume em $(SONGS). Ponha as músicas em raw_downloads e rode: make import"; exit 1; }
	@set -e; for v in $(VOLUMES); do echo "== $$v"; $(VOL) $$v; done

# Organiza raw_downloads/ (ou FROM=pasta) em songs_input/<Disco>/<Categoria>/
FROM ?= raw_downloads
import:
	$(PY) tools/pipeline/import_library.py --from "$(FROM)" --to "$(SONGS)"
missing:
	$(PY) tools/pipeline/import_library.py --to "$(SONGS)" --missing $(DISC)

# Versão web: notas em shared/ e web/data, áudio e arte em web/ (SONGS=pasta troca as músicas próprias pelas suas)
web: assets
	tools/build_cena.sh
	$(PY) tools/hd_atlas.py $(B)/gen web/assets
	$(PY) tools/pipeline/export_web.py $(if $(filter command line,$(origin SONGS)),--songs "$(SONGS)")
web-serve:
	cd web && $(PY) -m http.server 8080
test-web: server/node_modules
	node tests/web_e2e.cjs

# Servidor das salas e do ranking; test-online põe a web e o aplicativo na mesma sala
server/node_modules: server/package-lock.json
	cd server && npm ci --silent && touch node_modules
server: server/node_modules
	cd server && npm start
# make server-url URL=https://xxxx.onrender.com: endereço que a web e o aplicativo usam (vazio esconde o on-line)
server-url:
	@echo '{ "url": "$(URL)" }' > shared/server.json && cp shared/server.json web/data/ && cat shared/server.json
test-server: server/node_modules
	cd server && npm test
test-online: test-android server/node_modules
	node tests/web_e2e.cjs --android

# Android: dist/guitarrero.apk; apk-songs prepara as músicas de songs_input para copiar para o celular
apk:
	android/build_apk.sh
apk-songs:
	$(PY) tools/pipeline/export_web.py --songs "$(SONGS)" --pack $(B)/celular
test-android: apk
	tests/android_test.sh

# Discos dos testes: o robô na música de fábrica e as cinco de demo_songs.py
disc-auto: build
	$(PY) tools/build_disc.py --exe $(B)/guitar_auto.exe --assets $(B)/gen --work $(B)/disc_casa --out $(B)/auto/casa_auto --no-chd
	$(PY) tools/build_disc.py --demo --exe $(B)/guitar.exe --assets $(B)/gen --work $(B)/disc_demo --out $(B)/teste/guitarrero
	$(PY) tools/build_disc.py --demo --exe $(B)/guitar_auto.exe --assets $(B)/gen --work $(B)/disc_auto --out $(B)/auto/guitarrero_auto --no-chd

# Visitas dos bichos e das lendas: quanto duram, de quanto em quanto tempo, e se todo roteiro chega ao fim (na largura do PS1 e na da web)
test-cena: assets
	cc -O1 -w -fwrapv -DWIDE=1 -DSUB=8 -Ishared/cena/inc -Isrc -I$(B)/gen -o $(B)/cena_test_web tests/cena_test.c && $(B)/cena_test_web
	cc -O1 -w -fwrapv -DWIDE=0 -DSUB=1 -Ishared/cena/inc -Isrc -I$(B)/gen -o $(B)/cena_test tests/cena_test.c && $(B)/cena_test
test-e2e: disc disc-auto
	tests/run_e2e.sh

clean:
	rm -rf $(B) dist
