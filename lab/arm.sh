set -e
export REPO=$PWD; cd lab; A=../web/assets/ouvido
ffmpeg -v error -y -ss 20 -t 24 -i ../tests/songs/songs/rock-da-mula-sem-cabeca.mp3 -f f32le -ac 2 -ar 44100 rock.f32
bash perfil.sh ../shared/ouvido t32 -march=armv8-a; for e in 0 0x8c1 0x9d1; do bash perfil.sh ../shared/ouvido t16_$e -DHALF -DEXACT=$e -march=armv8.2-a+fp16; done
for i in 1 2; do for t in t32 t16_*; do echo $t; ./$t $A rock.f32; done; done
node base.mjs rock.f32 rapido
