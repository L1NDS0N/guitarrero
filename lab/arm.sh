set -e
export REPO=$PWD; cd lab; A=../web/assets/ouvido
ffmpeg -v error -y -ss 20 -t 24 -i ../tests/songs/songs/rock-da-mula-sem-cabeca.mp3 -f f32le -ac 2 -ar 44100 rock.f32
bash perfil.sh ../shared/ouvido t32 -march=armv8-a; bash perfil.sh ../shared/ouvido t16 -DHALF -march=armv8.2-a+fp16
for i in 1 2; do ./t32 $A rock.f32; ./t16 $A rock.f32; done
