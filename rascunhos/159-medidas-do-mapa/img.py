import json,numpy as np,matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
R=22050; M=[('musica1','Música 1'),('musica2','Música 2'),('musica3','Música 3'),('musica4','Música 4'),('musica5','Música 5')]
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':12,'text.color':'#eee','axes.labelcolor':'#ccc','xtick.color':'#aaa','ytick.color':'#aaa'})
fig=plt.figure(figsize=(11,17),facecolor='#14161c'); gs=fig.add_gridspec(7,1,height_ratios=[1,1,1,1,1,.12,1.5],hspace=.55,left=.07,right=.98,top=.925,bottom=.035)
fig.text(.07,.972,'Notas por segundo no Expert, do começo ao fim de cada música',fontsize=17,weight='bold'); fig.text(.07,.952,'fundo claro: refrão e auge      ',color='#c9b98a',fontsize=12); fig.text(.30,.952,'cinza: antes (v0.42.0)',color='#9aa0ad',fontsize=12); fig.text(.52,.952,'laranja: agora',color='#ff9d42',fontsize=12)
for i,(d,n) in enumerate(M):
  a,b=[json.load(open(f'real/{d}/{f}.json')) for f in('hoje','novo')]; ax=fig.add_subplot(gs[i],facecolor='#1b1e26'); T=len(np.fromfile(f'real/{d}/mono.f32',dtype='<f4'))/R; t=np.arange(0,T,1)
  for s,z in b['climax']: ax.axvspan(s/1000,min(T,z/1000),color='#c9b98a',alpha=.16,lw=0)
  for c,k in((a,'#8d94a3'),(b,'#ff9d42')):
    x=np.array([r[0]/1000 for r in c['notes'][3]]); ax.plot(t,[((x>=u-4)&(x<u+4)).sum()/8 for u in t],color=k,lw=2.2)
  ax.set_xlim(0,T);ax.set_ylim(0,8);ax.set_title(n,loc='left',color='#eee',fontsize=13);ax.set_xticks(range(0,int(T),30));ax.set_xticklabels([f'{s//60}:{s%60:02d}' for s in range(0,int(T),30)])
  for s in ax.spines.values(): s.set_visible(False)
ax=fig.add_subplot(gs[6],facecolor='#1b1e26'); C=['#46c46a','#e25555','#f0c93c','#4d8df0']; A,Z=176,184.2
for row,(f,l) in enumerate((('hoje','antes'),('novo','agora'))):
  c=json.load(open(f'real/musica2/{f}.json')); y0=5*(1-row)
  for lane in range(4): ax.axhline(y0+lane,color='#333845',lw=1,zorder=0)
  for r in c['notes'][2]:
    t=r[0]/1000
    if A<=t<Z:
      L=[k for k in range(4) if r[4]>>k&1]
      if len(L)>1: ax.plot([t,t],[y0+L[0],y0+L[-1]],color='#eee',lw=2,zorder=1)
      for k in L:
        if r[1]: ax.plot([t,t+r[1]/1000],[y0+k]*2,color=C[k],lw=6,alpha=.5,zorder=1)
        ax.scatter(t,y0+k,s=130,color=C[k],zorder=2)
  ax.text(A-.05,y0+3.6,l,color='#eee',fontsize=12,weight='bold')
ax.set_xlim(A-.1,Z);ax.set_ylim(-.8,9.6);ax.set_yticks([]);ax.set_title('Os últimos segundos de Música 2, no Difícil com 4 botões',loc='left',color='#eee',fontsize=13)
ax.set_xticks(range(176,185,2));ax.set_xticklabels([f'3:{s-180:02d}' if s>=180 else f'2:{s-120}' for s in range(176,185,2)])
for s in ax.spines.values(): s.set_visible(False)
import os;o='/mnt/project-files/guitarrero/mapa-forca';os.makedirs(o,exist_ok=True);fig.savefig(o+'/mapa antes e depois.png',dpi=95)
