# monta uma versão com relógio em cada etapa: perfil.sh pasta-do-nativo saida [opções do clang]
S=$1; O=$2; shift 2; D=$(mktemp -d); cp $S/nativo.c $S/camada.h $D; python3 - $D <<'P'
import sys,re
d=sys.argv[1]; b=open(d+'/camada.h').read()
b=b.replace("	for (int t0 = 0; t0 < th; t0 += many) {\n","	for (int t0 = 0; t0 < th; t0 += many) {\n TIC;\n",1).replace("		for (int r0 = 0; r0 < rows; r0 += all) {\n","		TOC(0);\n		for (int r0 = 0; r0 < rows; r0 += all) {\n",1)
b=b.replace("			for (int f = 0; f < 36; f++)\n","			TOC(1);\n			for (int f = 0; f < 36; f++)\n",1).replace("		for (int o = 0; o < l->out; o++) {\n			X bias","		TOC(2);\n		for (int o = 0; o < l->out; o++) {\n			X bias",1)
i=b.rindex("	}\n}"); b=b[:i]+"	TOC(3);}\n}"+b[i+4:]
open(d+'/camada.h','w').write(b)
s=open(d+'/nativo.c').read(); s=s.replace("typedef unsigned char u8;","#include <time.h>\nstatic double CL[8],c0_; static double nw(void){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+t.tv_nsec*1e-9;}\n#define TIC c0_=nw()\n#define TOC(i) do{double t_=nw();CL[i]+=t_-c0_;c0_=t_;}while(0)\ntypedef unsigned char u8;",1)
s=s.replace("static Net","static Net")
open(d+'/nativo.c','w').write(s)
P
sed 's/estouros %d\\n",/estouros %d | ladrilhos %.2f pesos %.2f produtos %.2f saida %.2f\\n",/; s/,bad);/,bad,CL[0],CL[1],CL[2],CL[3]);/' prova.c > $D/prova.c; clang -O2 -ffp-contract=fast -fno-math-errno -w -I$D "$@" $D/prova.c -lm -o $O
