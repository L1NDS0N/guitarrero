set -e
export REPO=$PWD; cd lab; A=../web/assets/ouvido
ffmpeg -v error -y -ss 20 -t 60 -i ../tests/songs/songs/rock-da-mula-sem-cabeca.mp3 -f f32le -ac 2 -ar 44100 rock.f32
F="-O2 -ffp-contract=fast -fno-math-errno -w -I../shared/ouvido"
clang $F -march=armv8-a prova.c -lm -o p32; clang $F -DHALF -march=armv8.2-a+fp16 prova.c -lm -o p16; clang $F -DHALF -march=armv8.2-a+fp16 -mcpu=cortex-a55 prova.c -lm -o p16a
for i in 1 2; do node base.mjs rock.f32 rapido; node base.mjs rock.f32 motor; ./p32 $A rock.f32 o32.bin; ./p16 $A rock.f32 o16.bin; ./p16a $A rock.f32 o16a.bin; done
node compara.mjs rock.f32 o32.bin o16.bin
