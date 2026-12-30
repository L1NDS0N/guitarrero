#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <time.h>
#include <pthread.h>
#include <sched.h>
#include <unistd.h>
#include "nativo.c"
static double now(void){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+t.tv_nsec*1e-9;}
static void *rd(const char*f,int*n){FILE*h=fopen(f,"rb");fseek(h,0,2);*n=ftell(h);rewind(h);void*p=malloc(*n);if(fread(p,1,*n,h)!=(size_t)*n)exit(1);fclose(h);return p;}
static long mem(const char*k){char l[200];long r=0;FILE*h=fopen("/proc/self/status","r");while(fgets(l,200,h))if(!strncmp(l,k,strlen(k)))sscanf(l+strlen(k),"%ld",&r);fclose(h);return r/1024;}
static long Top;static void*spy(void*a){for(;;){long r=mem("VmRSS:");if(r>Top)Top=r;usleep(10000);}return 0;}
static Job*J;static int NT=1,bad,Next[4096];static pthread_barrier_t bar;static double CLK[4],GF;static int stop_;
static void*work(void*a){int id=(int)(long)a;Desk*m=desk();
	for(;;){pthread_barrier_wait(&bar);if(stop_)break;
		for(int f=0;;f++){int n=phase(J,f);if(n<0)break;double t=now();for(int k;(k=__atomic_fetch_add(&Next[f],1,__ATOMIC_RELAXED))<n;)if(!chunk(J,m,f,k))bad++;pthread_barrier_wait(&bar);
			if(!id){int e=1+J->g->nets*STAGES;CLK[f==0?0:f==e?3:1]+=now()-t;}}
		pthread_barrier_wait(&bar);}
	free(m);return 0;}
// prova pasta-das-redes som.f32 saida [núcleos] [lote]
int main(int c,char**v){
	static const char*names[]={"voz","bateria","baixo","guitarra"};
	int n;float*f=rd(v[2],&n);n/=8;static float tab[8192];for(int i=0;i<4096;i++){tab[i]=cos(2*M_PI*i/4096);tab[4096+i]=sin(2*M_PI*i/4096);}
	Song*g=song(n,4,tab);float top=1;for(int i=0;i<2*n;i++)if(fabsf(f[i])>top)top=fabsf(f[i]);g->gain=top/32767;for(int i=0;i<2*n;i++)g->pcm[i]=lrintf(f[i]/g->gain);
	free(f);long rss=mem("VmRSS:");double t=now();pthread_t sp;pthread_create(&sp,0,spy,0);int most=c>5?atoi(v[5]):4;NT=c>4?atoi(v[4]):1;J=job(g,most);for(int i=0;i<4;i++){char p[500];int z;snprintf(p,500,"%s/%s.net",v[1],names[i]);u8*b=rd(p,&z);Net*q=net(b,z);if(!q){printf("rede ruim\n");return 1;}place(J,i,q);free(b);}double open=now()-t;
	FILE*o=c>3&&*v[3]!='-'?fopen(v[3],"wb"):0;pthread_barrier_init(&bar,0,NT);pthread_t th[64];for(long i=1;i<NT;i++)pthread_create(&th[i],0,work,(void*)i);
	t=now();Desk*m=desk();
	for(int s=0;s<g->count;){int have=next(J,s);memset(Next,0,sizeof Next);pthread_barrier_wait(&bar);
		for(int f=0;;f++){int k,q=phase(J,f);if(q<0)break;double t=now();for(;(k=__atomic_fetch_add(&Next[f],1,__ATOMIC_RELAXED))<q;)if(!chunk(J,m,f,k))bad++;pthread_barrier_wait(&bar);int e=1+J->g->nets*STAGES;CLK[f==0?0:f==e?3:1]+=now()-t;}
		pthread_barrier_wait(&bar);
		for(int i=0;i<have;i++){int k=length(g,s+i);float*out=malloc(k*16);pack(J,i,out,0);if(o){fwrite(&k,4,1,o);fwrite(out,4,k*4,o);}free(out);}s+=have;}
	printf("memoria a mais no pico, MB: %ld (com o som em 16 bits: %d)\n",Top-rss+n*4/1048576,n*4/1048576);stop_=1;pthread_barrier_wait(&bar);t=now()-t;if(o)fclose(o);
	printf("nativo %d bits, %d nucleos, lote %d: %d trechos em %.2f s (abrir %.2f), ida %.2f, redes %.2f (uma: %.0f ms), volta %.2f; estouros %d\n",32,NT,most,g->count,t,open,CLK[0],CLK[1],CLK[1]*1000/g->count/4,CLK[3],bad);
}
