#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <time.h>
#define malloc my_malloc
#undef malloc
#include "nativo.c"
static double now(void){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+t.tv_nsec*1e-9;}
static void *rd(const char*f,int*n){FILE*h=fopen(f,"rb");fseek(h,0,2);*n=ftell(h);rewind(h);void*p=malloc(*n);if(fread(p,1,*n,h)!=(size_t)*n)exit(1);fclose(h);return p;}
// prova pasta-das-redes som.f32 saida
int main(int c,char**v){
	static const char*names[]={"voz","bateria","baixo","guitarra"};
	int n;float*f=rd(v[2],&n);n/=8;float tab[8192];for(int i=0;i<4096;i++){tab[i]=cos(2*M_PI*i/4096);tab[4096+i]=sin(2*M_PI*i/4096);}
	Song*g=song(n,4,tab);float top=1;for(int i=0;i<2*n;i++)if(fabsf(f[i])>top)top=fabsf(f[i]);g->gain=top/32767;for(int i=0;i<2*n;i++)g->pcm[i]=lrintf(f[i]/g->gain);
	double T[5]={0},t=now();Net*nets[4];for(int i=0;i<4;i++){char p[500];int z;snprintf(p,500,"%s/%s.net",v[1],names[i]);u8*b=rd(p,&z);nets[i]=net(b,z);if(!nets[i]){printf("rede ruim\n");return 1;}free(b);}T[0]=now()-t;
	Room*m=room();num*mag=malloc(SEG*sizeof(num)),*x_=0;float*lo[4];for(int i=0;i<4;i++)lo[i]=malloc(SEG*4);float*own=malloc(4*4*OWN);FILE*o=c>3?fopen(v[3],"wb"):0;double best=1e9;int bad=0;
	for(int s=0;s<g->count;s++){t=now();piece(m,g,s,mag);T[1]+=now()-t;for(int i=0;i<4;i++){t=now();if(!run(m,nets[i],mag,lo[i]))bad++;double d=now()-t;T[2]+=d;if(d<best)best=d;}
		t=now();give(m,g,s,lo,own);int k=length(g,s);i16*out=malloc(k*8);pack(g,s,own,out);T[3]+=now()-t;if(o){fwrite(&k,4,1,o);fwrite(out,2,k*4,o);}free(out);}
	if(o)fclose(o);
	printf("nativo %d bits: %d trechos, abrir %.2f, ida %.2f, redes %.2f (uma: %.0f ms, melhor %.0f), volta %.2f s; mesa %.1f MB; estouros %d\n",(int)sizeof(num)*8,g->count,T[0],T[1],T[2],T[2]*1000/g->count/4,best*1000,T[3],((char*)(m->v+32*128*256)-(char*)m)/1e6,bad);
}
