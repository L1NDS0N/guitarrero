# folha de cor (tom e calor) de cada bicho, somada às 8 que já existem
import sys,io,json,numpy as np
sys.path.insert(0,'../caixas/tools')
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
import talha as T
T.W,T.H,T.R=440,760,160; T.YY,T.XX=np.mgrid[0:760,0:440].astype(np.float32); T.XX,T.YY=(T.XX-220)/160,(760*.555-T.YY)/160
import bichos as B
meta=json.load(open('rel/meta.json'))
def um(m):
    n=m['n']; t=T.Talha(5,T.COAL,.85); t.h=np.zeros((760,440),np.float32); B.FIG[n][0](t); c=t.c
    lum=(c@np.array([.3,.59,.11])); x=(c[...,0]-c[...,2])/np.maximum(lum,8)
    p=np.load(f'rel/{n}.npy'); h,w=p.shape[1:]; k=160/110; X=(np.arange(w)-w/2+.5)*k+220+m['cx']*160; Y=(np.arange(h)-h/2+.5)*k+760*.555-m['cy']*160
    iy,ix=np.clip(Y,0,759).astype(int),np.clip(X,0,439).astype(int); pick=lambda a:a[iy][:,ix]
    q=[np.clip(pick(lum)*1.2,0,255),np.clip(pick(x)*125,0,255)]
    on=p[3]>90; out=[]
    for a in q:                                               # fora da figura continua a cor da beira: sem degrau para o webp
        a=np.where(on,a,0).astype(np.float32); m_=on.astype(np.float32)
        for _ in range(24): a,m_=[(np.roll(v,1,0)+np.roll(v,-1,0)+np.roll(v,1,1)+np.roll(v,-1,1)+v) for v in(a,m_)]; s=np.maximum(m_,1e-6); f=a/s; a=np.where(on,q[len(out)],np.where(m_>0,f,0)); m_=((m_>0)*1.).astype(np.float32)
        out.append(a.clip(0,255).astype(np.uint8))
    P=[*p,*out]; o=[0,1,2,3,4,7,5,6,8,9]; W=w+w%2; s=np.zeros((h*5,W*2),np.uint8)
    for i,z in enumerate(o): s[(i>>1)*h:(i>>1)*h+h,(i%2)*W:(i%2)*W+w]=P[z]
    f=io.BytesIO(); Image.fromarray(s).convert('RGB').save(f,'webp',quality=75,method=6); open(f'rel/{n}.webp','wb').write(f.getvalue()); return n,len(f.getvalue())
if __name__=='__main__':
    with ProcessPoolExecutor(4) as e: r=list(e.map(um,meta))
    print(r,sum(b for _,b in r)//1024,'KB')
