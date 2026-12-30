set -e
export REPO=$PWD; cd lab; A=../web/assets/ouvido; nproc
ffmpeg -v error -y -ss 10 -t 60 -i ../tests/songs/songs/rock-da-mula-sem-cabeca.mp3 -f f32le -ac 2 -ar 44100 rock.f32
F="-O2 -ffp-contract=fast -fno-math-errno -w -I../shared/ouvido"
clang $F -march=armv8-a prova.c -lm -lpthread -o p32; for e in 0 0x8c1; do clang $F -DHALF -DEXACT=$e -march=armv8.2-a+fp16 prova.c -lm -lpthread -o p16_$e; done
for p in p32 p16_0 p16_0x8c1; do for l in 1 2 4 8; do ./$p $A rock.f32 - 1 $l; done; ./$p $A rock.f32 $p.bin 4 4; done
node base.mjs rock.f32 rapido
node ../tests/band_test.mjs $PWD/rock.f32 3 || true
node compara.mjs rock.f32 p32.bin p16_0x8c1.bin
